// Lossless, repeatable importer for the existing Friend Quiz JSON store.
// It refuses conflicting target rows, missing source data, broken references,
// and missing referenced upload files. It never deletes source files or rows.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createMysqlPool } = require('../database/mysql');
const { submissionAnswerReference } = require('../database/submission-answer-reference');
const { runDataTransaction, writeMigrationReport, migrationOutcomeMessage } = require('../database/migration-safety');

const root = path.resolve(__dirname, '..');
const dataFile = path.resolve(process.env.DATA_FILE || path.join(root, 'data.json'));
const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(root, 'uploads'));
const schemaFile = path.join(root, 'migrations', '001_friend_quiz_mysql.sql');
const reportFile = path.join(root, 'migration_reports', `mysql-reconciliation-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
const stringify = value => JSON.stringify(value === undefined ? null : value);
const requiredId = (value, where) => {
  if (value === undefined || value === null || String(value) === '') throw new Error(`Missing required identifier at ${where}`);
  return String(value);
};
const stable = value => {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, stable(value[k])]));
  return value;
};
const digest = value => crypto.createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
const mysqlJsonMatches = (stored, source) => digest(stored) === digest(source);

async function ensureSubmissionAnswerQuestionForeignKey(conn) {
  const [columns] = await conn.execute(
    `SELECT column_name, is_nullable FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'submission_answers'`
  );
  let hasQuizId = columns.some(column => column.COLUMN_NAME === 'quiz_id');
  const [counts] = await conn.query('SELECT COUNT(*) AS n FROM submission_answers');
  if (!hasQuizId && Number(counts[0].n) > 0) {
    throw new Error('submission_answers has existing rows but no quiz_id column; refusing an automatic row rewrite');
  }
  if (!hasQuizId) {
    await conn.query('ALTER TABLE submission_answers ADD COLUMN quiz_id VARCHAR(191) NULL AFTER submission_id');
  }
  for (const requiredNullableColumn of ['quiz_id', 'question_id']) {
    const column = columns.find(item => item.COLUMN_NAME === requiredNullableColumn);
    if (column && column.IS_NULLABLE !== 'YES') {
      throw new Error(`submission_answers.${requiredNullableColumn} must allow NULL for historical and deleted-snapshot answers`);
    }
  }

  const [foreignKeys] = await conn.execute(
    `SELECT k.constraint_name, k.column_name, k.referenced_column_name, k.ordinal_position,
            r.update_rule, r.delete_rule
     FROM information_schema.key_column_usage k
     JOIN information_schema.referential_constraints r
       ON r.constraint_schema = k.constraint_schema AND r.constraint_name = k.constraint_name
     WHERE k.table_schema = DATABASE() AND k.table_name = 'submission_answers'
       AND k.referenced_table_name = 'quiz_questions'
     ORDER BY k.constraint_name, k.ordinal_position`
  );
  const byConstraint = new Map();
  for (const row of foreignKeys) {
    if (!byConstraint.has(row.CONSTRAINT_NAME)) byConstraint.set(row.CONSTRAINT_NAME, { columns: [], updateRule: row.UPDATE_RULE, deleteRule: row.DELETE_RULE });
    byConstraint.get(row.CONSTRAINT_NAME).columns.push([row.COLUMN_NAME, row.REFERENCED_COLUMN_NAME]);
  }
  const expected = [['quiz_id', 'quiz_id'], ['question_id', 'quiz_question_id']];
  const sameColumnsForeignKey = [...byConstraint.values()].find(foreignKey =>
    foreignKey.columns.length === expected.length &&
    foreignKey.columns.every((pair, i) => pair[0] === expected[i][0] && pair[1] === expected[i][1])
  );
  if (sameColumnsForeignKey) {
    if (sameColumnsForeignKey.updateRule === 'CASCADE' && sameColumnsForeignKey.deleteRule === 'SET NULL') return;
    throw new Error('Existing submission answer question foreign key has incompatible update/delete behavior');
  }

  const [orphans] = await conn.execute(
    `SELECT sa.submission_id, sa.quiz_id, sa.question_id
     FROM submission_answers sa
     LEFT JOIN quiz_questions qq
       ON qq.quiz_id = sa.quiz_id AND qq.quiz_question_id = sa.question_id
     WHERE sa.quiz_id IS NOT NULL AND sa.question_id IS NOT NULL AND qq.quiz_question_id IS NULL
     LIMIT 1`
  );
  if (orphans.length) {
    throw new Error(`Cannot add answer-to-snapshot foreign key; existing answer ${orphans[0].submission_id} has no matching quiz question`);
  }
  await conn.query(
    `ALTER TABLE submission_answers
     ADD CONSTRAINT fk_submission_answers_question
     FOREIGN KEY (quiz_id, question_id)
     REFERENCES quiz_questions (quiz_id, quiz_question_id)
     ON UPDATE CASCADE ON DELETE SET NULL`
  );
}

async function main() {
  if (!fs.existsSync(dataFile)) throw new Error(`Source data file not found: ${dataFile}`);
  const raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  const topKeys = ['settings', 'questions', 'board', 'admins', 'tokens', 'audit', 'adLib', 'adSlots', 'categories', 'categoryOverrides', 'quizzes', 'pendingSubmissions'];
  for (const key of topKeys) if (!(key in raw)) throw new Error(`Required source collection missing: ${key}`);
  const extraTopKeys = Object.keys(raw).filter(key => !topKeys.includes(key));
  if (extraTopKeys.length) throw new Error(`Unmapped top-level source properties (refusing to skip): ${extraTopKeys.join(', ')}`);
  for (const key of ['questions', 'board', 'admins', 'tokens', 'audit', 'adLib', 'categories', 'quizzes', 'pendingSubmissions']) {
    if (!Array.isArray(raw[key])) throw new Error(`Expected ${key} to be an array`);
  }

  const counts = {
    app_settings: 1, categories: raw.categories.length, category_overrides: Object.keys(raw.categoryOverrides).length,
    question_bank: raw.questions.length, question_options: raw.questions.reduce((n, q) => n + (q.opts || []).length, 0),
    quizzes: raw.quizzes.length, quiz_questions: raw.quizzes.reduce((n, q) => n + (q.questions || []).length, 0),
    quiz_question_options: raw.quizzes.reduce((n, q) => n + (q.questions || []).reduce((m, x) => m + (x.opts || []).length, 0), 0),
    question_bank_ad_assignments: raw.questions.reduce((n, q) => n + (Array.isArray(q.adIds) && q.adIds.length ? q.adIds.length : (q.adId ? 1 : 0)), 0),
    quiz_question_ad_assignments: raw.quizzes.reduce((n, q) => n + (q.questions || []).reduce((m, x) => m + (Array.isArray(x.adIds) && x.adIds.length ? x.adIds.length : (x.adId ? 1 : 0)), 0), 0),
    quiz_skipped_questions: raw.quizzes.reduce((n, q) => n + (q.skipped || []).length, 0),
    ad_assets: raw.adLib.length, ad_slots: Object.keys(raw.adSlots).length,
    quiz_ad_slots: raw.quizzes.reduce((n, q) => n + Object.keys(q.adSlots || {}).length, 0),
    admins: raw.admins.length, auth_tokens: raw.tokens.length, submissions: raw.board.length,
    submission_answers: raw.board.reduce((n, x) => n + (x.answers || []).length, 0),
    pending_submissions: raw.pendingSubmissions.length, audit_logs: raw.audit.length
  };

  const bankIds = new Set(raw.questions.map(q => requiredId(q.id, 'questions[].id')));
  const categoryIds = new Set(raw.categories.map(x => requiredId(x.id, 'categories[].id')));
  const quizIds = new Set(raw.quizzes.map(q => requiredId(q.id, 'quizzes[].id')));
  const adIds = new Set(raw.adLib.map(x => requiredId(x.id, 'adLib[].id')));
  const adminIds = new Set(raw.admins.map(x => requiredId(x.id, 'admins[].id')));
  const quizQuestionIds = new Set();
  const slugs = new Set();
  for (const q of raw.questions) {
    if (q.categoryId && !categoryIds.has(String(q.categoryId))) throw new Error(`Broken bank category reference: question ${q.id} -> ${q.categoryId}`);
    if (!Array.isArray(q.opts)) throw new Error(`Question options are not an array: ${q.id}`);
    if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.opts.length) throw new Error(`Invalid correct option index at questions.${q.id}.correct`);
    const ads = Array.isArray(q.adIds) && q.adIds.length ? q.adIds : (q.adId ? [q.adId] : []);
    for (const aid of ads) if (!['none', 'rotate', 'default_top', 'default_bottom', ''].includes(aid) && !adIds.has(String(aid))) throw new Error(`Broken bank question ad reference: ${q.id} -> ${aid}`);
  }
  for (const [slot, value] of Object.entries(raw.adSlots)) if (value && value !== 'rotate' && !adIds.has(String(value))) throw new Error(`Broken global ad slot reference: ${slot} -> ${value}`);
  for (const [qid, cid] of Object.entries(raw.categoryOverrides)) {
    if (!bankIds.has(String(qid)) || !categoryIds.has(String(cid))) throw new Error(`Broken category override ${qid} -> ${cid}`);
  }
  const questionIdsByQuiz = new Map(raw.quizzes.map(quiz => [
    String(quiz.id), new Set((quiz.questions || []).map(question => String(question.id)))
  ]));
  for (const quiz of raw.quizzes) {
    if (slugs.has(quiz.slug)) throw new Error(`Duplicate public quiz slug: ${quiz.slug}`);
    slugs.add(quiz.slug);
    for (const q of quiz.questions || []) {
      const id = requiredId(q.id, `quiz ${quiz.id}.questions[].id`);
      const scopedId = `${quiz.id}\0${id}`;
      if (quizQuestionIds.has(scopedId)) throw new Error(`Duplicate quiz question ID within quiz ${quiz.id}: ${id}`);
      quizQuestionIds.add(scopedId);
      if (q.bankId && !bankIds.has(String(q.bankId))) throw new Error(`Broken bank snapshot reference: ${id} -> ${q.bankId}`);
      if (q.categoryId && !categoryIds.has(String(q.categoryId))) throw new Error(`Broken snapshot category reference: ${id} -> ${q.categoryId}`);
      if (!Array.isArray(q.opts)) throw new Error(`Snapshot options are not an array: quiz ${quiz.id}, question ${id}`);
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.opts.length) throw new Error(`Invalid correct option index at quiz ${quiz.id}, question ${id}`);
      const ads = Array.isArray(q.adIds) ? q.adIds : (q.adId ? [q.adId] : []);
      for (const aid of ads) if (!['none', 'rotate', 'default_top', 'default_bottom', ''].includes(aid) && !adIds.has(String(aid))) throw new Error(`Broken question ad reference: ${id} -> ${aid}`);
    }
    for (const [slot, value] of Object.entries(quiz.adSlots || {})) if (value && !['inherit', 'none', 'rotate'].includes(value) && !adIds.has(String(value))) throw new Error(`Broken quiz ad slot reference: quiz ${quiz.id} ${slot} -> ${value}`);
  }
  for (const entry of raw.board) {
    if (entry.quizId && !quizIds.has(String(entry.quizId))) throw new Error(`Broken submission quiz reference: ${entry.id} -> ${entry.quizId}`);
    for (const answer of entry.answers || []) {
      const reference = submissionAnswerReference(entry, answer, questionIdsByQuiz);
      if (answer && answer.qid && reference.quizId && !reference.questionId) {
        throw new Error(`Broken submission answer question reference: submission ${entry.id} -> quiz ${reference.quizId}, question ${answer.qid}`);
      }
    }
  }
  for (const token of raw.tokens) if (token.adminId && !adminIds.has(String(token.adminId))) throw new Error(`Broken token admin reference: ${token.id} -> ${token.adminId}`);

  const media = [];
  const collectMedia = (src, where) => {
    if (typeof src !== 'string') return;
    const match = src.match(/^\/uploads\/([^?#]+)$/);
    if (!match) return;
    const filename = path.basename(decodeURIComponent(match[1]));
    if (filename !== match[1].replace(/\\/g, '/')) throw new Error(`Unsafe media path at ${where}`);
    const filenamePath = path.join(uploadDir, filename);
    if (!fs.existsSync(filenamePath) || !fs.statSync(filenamePath).isFile()) throw new Error(`Missing media file at ${where}: ${filename}`);
    const hash = crypto.createHash('sha256').update(fs.readFileSync(filenamePath)).digest('hex');
    media.push({ where, filename, bytes: fs.statSync(filenamePath).size, sha256: hash });
  };
  raw.adLib.forEach(a => collectMedia(a.src, `adLib.${a.id}.src`));
  raw.quizzes.forEach(q => collectMedia(q.companyLogo, `quizzes.${q.id}.companyLogo`));
  raw.questions.forEach(q => { collectMedia(q.img, `questions.${q.id}.img`); (q.opts || []).forEach((o, i) => collectMedia(typeof o === 'string' ? '' : o.img, `questions.${q.id}.opts[${i}].img`)); });
  raw.quizzes.forEach(q => (q.questions || []).forEach(x => { collectMedia(x.img, `quizzes.${q.id}.questions.${x.id}.img`); (x.opts || []).forEach((o, i) => collectMedia(typeof o === 'string' ? '' : o.img, `quizzes.${q.id}.questions.${x.id}.opts[${i}].img`)); }));
  const uploadInventory = [];
  if (fs.existsSync(uploadDir)) for (const entry of fs.readdirSync(uploadDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const filename = entry.name;
    const bytes = fs.readFileSync(path.join(uploadDir, filename));
    uploadInventory.push({ filename, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
  }

  if (process.argv.includes('--preflight')) {
    const preflight = { source: path.basename(dataFile), sourceSha256: crypto.createHash('sha256').update(fs.readFileSync(dataFile)).digest('hex'), sourceCounts: counts, mediaReferencesVerified: media, uploadFilesInventory: uploadInventory, preflightPassed: true, databaseImportPerformed: false };
    fs.mkdirSync(path.dirname(reportFile), { recursive: true });
    fs.writeFileSync(reportFile, JSON.stringify(preflight, null, 2), { mode: 0o600 });
    console.log(JSON.stringify(preflight, null, 2));
    console.log(`Preflight report: ${reportFile}`);
    return;
  }

  const pool = createMysqlPool({ connectionLimit: 4, multipleStatements: true });
  const outcome = { databaseCommitStatus: 'not_started', rollbackError: null };
  const report = { source: path.basename(dataFile), sourceSha256: crypto.createHash('sha256').update(fs.readFileSync(dataFile)).digest('hex'), sourceCounts: counts, destinationCounts: {}, mediaReferencesVerified: media, uploadFilesInventory: uploadInventory, failures: [], completed: false, schemaStatus: 'not_started', ...outcome, reportWriteStatus: 'not_attempted' };
  const manifest = new Map();
  let conn;
  let failure = null;
  const cleanupErrors = [];
  try {
    conn = await pool.getConnection();
    await conn.ping();
    const [dbRows] = await conn.query('SELECT DATABASE() AS db');
    if (dbRows[0].db !== 'friend_quiz') throw new Error(`Connected to unexpected database: ${dbRows[0].db}`);
    report.schemaStatus = 'applying';
    try {
      await conn.query(fs.readFileSync(schemaFile, 'utf8'));
      await ensureSubmissionAnswerQuestionForeignKey(conn);
      report.schemaStatus = 'applied';
    } catch (schemaError) {
      report.schemaStatus = 'uncertain';
      throw new Error(`Schema preparation failed; some non-transactional DDL may have applied: ${schemaError.message}`, { cause: schemaError });
    }
    await runDataTransaction(conn, async () => {
    const put = async (table, columns, values, keyColumns, payload) => {
      const keyWhere = keyColumns.map(k => `\`${k}\` <=> ?`).join(' AND ');
      const keyValues = keyColumns.map(k => values[columns.indexOf(k)]);
      const manifestKey = JSON.stringify(keyValues);
      if (!manifest.has(table)) manifest.set(table, new Map());
      manifest.get(table).set(manifestKey, { keyColumns, keyValues, payload });
      const [found] = await conn.execute(`SELECT raw_payload FROM \`${table}\` WHERE ${keyWhere} FOR UPDATE`, keyValues);
      if (found.length) {
        const stored = found.length === 1 ? found[0].raw_payload : null;
        if (found.length !== 1 || !mysqlJsonMatches(stored, payload)) throw new Error(`Conflicting existing row in ${table} for ${keyColumns.join(',')}`);
        return;
      }
      await conn.execute(`INSERT INTO \`${table}\` (${columns.map(c => `\`${c}\``).join(',')}) VALUES (${columns.map(() => '?').join(',')})`, values.map(v => v === undefined ? null : v));
    };
    const j = stringify;
    for (const c of raw.categories) await put('categories', ['category_id','name','raw_payload'], [String(c.id),c.name,j(c)], ['category_id'], c);
    const setting = raw.settings;
    await put('app_settings', ['settings_id','owner_name','default_question_count','ads_enabled','ads_on_quiz_list','raw_payload'], [1,setting.owner,setting.num,setting.adsOn,setting.adsOnQuizList,j(setting)], ['settings_id'], setting);
    for (const q of raw.questions) await put('question_bank', ['bank_question_id','source_bank_id','category_id','category_name_snapshot','question_text','image_path_or_url','correct_option_index','legacy_ad_id','raw_payload'], [String(q.id),q.bankId,q.categoryId,q.category,q.text,q.img,q.correct,q.adId,j(q)], ['bank_question_id'], q);
    for (const [qid,cid] of Object.entries(raw.categoryOverrides)) await put('category_overrides',['bank_question_id','category_id','raw_payload'],[String(qid),String(cid),j({questionId:qid,categoryId:cid})],['bank_question_id'],{questionId:qid,categoryId:cid});
    for (const q of raw.questions) for (let i=0;i<(q.opts||[]).length;i++) { const o=q.opts[i]; await put('question_options',['bank_question_id','option_order','option_text','image_path_or_url','raw_payload'],[String(q.id),i,typeof o==='string'?o:o.t,typeof o==='string'?null:o.img,j(o)],['bank_question_id','option_order'],o); }
    for (const a of raw.adLib) await put('ad_assets',['ad_asset_id','media_type','src','name','link','file_size','raw_payload'],[String(a.id),a.type,a.src,a.name,a.link,a.size,j(a)],['ad_asset_id'],a);
    for (const q of raw.questions) {
      const ads = Array.isArray(q.adIds) && q.adIds.length ? q.adIds : (q.adId ? [q.adId] : []);
      for(let i=0;i<ads.length;i++){const ad=String(ads[i]);const special=['none','rotate','default_top','default_bottom',''].includes(ad);const payload={value:ads[i]};await put('question_bank_ad_assignments',['bank_question_id','assignment_order','ad_asset_id','special_ad_code','raw_payload'],[String(q.id),i,special?null:ad,special?ad:null,j(payload)],['bank_question_id','assignment_order'],payload);}
    }
    for (const q of raw.quizzes) await put('quizzes',['quiz_id','title','slug','question_count','is_available','company_name','company_logo_path','raw_payload'],[String(q.id),q.title,q.slug,q.num,q.available,q.companyName,q.companyLogo,j(q)],['quiz_id'],q);
    for (const q of raw.quizzes) for(let i=0;i<(q.questions||[]).length;i++) { const x=q.questions[i]; await put('quiz_questions',['quiz_question_id','quiz_id','source_bank_question_id','category_id','category_name_snapshot','question_text','image_path_or_url','correct_option_index','display_order','raw_payload'],[String(x.id),String(q.id),x.bankId||null,x.categoryId||null,x.category||null,x.text,x.img,x.correct,i,j(x)],['quiz_id','quiz_question_id'],x); }
    for (const q of raw.quizzes) for(const x of q.questions||[]) {
      for(let i=0;i<(x.opts||[]).length;i++){const o=x.opts[i];await put('quiz_question_options',['quiz_id','quiz_question_id','option_order','option_text','image_path_or_url','raw_payload'],[String(q.id),String(x.id),i,typeof o==='string'?o:o.t,typeof o==='string'?null:o.img,j(o)],['quiz_id','quiz_question_id','option_order'],o);}
      const ads=Array.isArray(x.adIds)&&x.adIds.length?x.adIds:(x.adId?[x.adId]:[]);
      for(let i=0;i<ads.length;i++){const ad=String(ads[i]);const special=['none','rotate','default_top','default_bottom',''].includes(ad);const payload={value:ads[i]};await put('quiz_question_ad_assignments',['quiz_id','quiz_question_id','assignment_order','ad_asset_id','special_ad_code','raw_payload'],[String(q.id),String(x.id),i,special?null:ad,special?ad:null,j(payload)],['quiz_id','quiz_question_id','assignment_order'],payload);}
    }
    for(const q of raw.quizzes){for(let i=0;i<(q.skipped||[]).length;i++)await put('quiz_skipped_questions',['quiz_id','display_order','question_id','raw_payload'],[String(q.id),i,String(q.skipped[i]),j(q.skipped[i])],['quiz_id','display_order'],q.skipped[i]);for(const [slot,val] of Object.entries(q.adSlots||{}))await put('quiz_ad_slots',['quiz_id','slot_name','slot_value','raw_payload'],[String(q.id),slot,String(val),j(val)],['quiz_id','slot_name'],val);}
    for(const [slot,val] of Object.entries(raw.adSlots)) await put('ad_slots',['slot_name','slot_value','raw_payload'],[slot,String(val),j(val)],['slot_name'],val);
    for(const a of raw.admins) await put('admins',['admin_id','username','email','password_hash','role','status','created_at','password_changed_at','last_login_at','raw_payload'],[String(a.id),a.username,a.email,a.passwordHash,a.role,a.status,a.createdAt,a.passwordChangedAt,a.lastLoginAt,j(a)],['admin_id'],a);
    for(const t of raw.tokens) await put('auth_tokens',['token_id','token_type','admin_id','token_hash','payload','expires_at','used','raw_payload'],[String(t.id),t.type,t.adminId||null,t.hash,t.payload===undefined?null:j(t.payload),t.exp,t.used,j(t)],['token_id'],t);
    for(const s of raw.board) {
      await put('submissions',['submission_id','quiz_id','player_name','score','total_questions','submitted_at','raw_payload'],[requiredId(s.id,'board[].id'),s.quizId||null,s.n,s.s===undefined?null:String(s.s),s.t===undefined?null:String(s.t),s.submittedAt,j(s)],['submission_id'],s);
      for(let i=0;i<(s.answers||[]).length;i++){
        const a=s.answers[i];
        const reference=submissionAnswerReference(s,a,questionIdsByQuiz);
        await put('submission_answers',['submission_id','quiz_id','answer_order','question_id','raw_payload'],[String(s.id),reference.quizId,i,reference.questionId,j(a)],['submission_id','answer_order'],a);
      }
    }
    for(let i=0;i<raw.pendingSubmissions.length;i++){const x=raw.pendingSubmissions[i];const id=requiredId(x.id||x.submissionId||`source-index-${i}`,'pendingSubmissions[]');await put('pending_submissions',['pending_id','raw_payload'],[id,j(x)],['pending_id'],x);}
    for(let i=0;i<raw.audit.length;i++){const a=raw.audit[i];const id=`source-index-${i}`;await put('audit_logs',['audit_id','event_time','event','admin_id','note','raw_payload'],[id,a.t,a.event,a.adminId||null,a.note,j(a)],['audit_id'],a);}

    for(const [table,expected] of Object.entries(counts)) {
      const [rows]=await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
      report.destinationCounts[table]=Number(rows[0].n);
      if(report.destinationCounts[table]!==expected) throw new Error(`Reconciliation mismatch in ${table}: expected ${expected}, found ${report.destinationCounts[table]}`);
      for (const entry of manifest.get(table)?.values() || []) {
        const where = entry.keyColumns.map(k => `\`${k}\` <=> ?`).join(' AND ');
        const [storedRows] = await conn.execute(`SELECT raw_payload FROM \`${table}\` WHERE ${where}`, entry.keyValues);
        const stored = storedRows.length === 1 ? storedRows[0].raw_payload : null;
        if (storedRows.length !== 1 || !mysqlJsonMatches(stored, entry.payload)) throw new Error(`Field/payload reconciliation mismatch in ${table} for ${JSON.stringify(entry.keyValues)}`);
      }
    }
    }, outcome);
    report.completed = outcome.databaseCommitStatus === 'committed';
  } catch(error) {
    failure = error;
    if (error.message) report.failures.push(error.message);
  } finally {
    if (conn) {
      try { conn.release(); } catch (error) { cleanupErrors.push(`Connection release failed: ${error.message}`); }
    }
    try { await pool.end(); } catch (error) { cleanupErrors.push(`Pool close failed: ${error.message}`); }
  }

  report.databaseCommitStatus = outcome.databaseCommitStatus;
  report.rollbackError = outcome.rollbackError;
  report.cleanupErrors = cleanupErrors;
  report.completed = outcome.databaseCommitStatus === 'committed' && !failure;
  if (cleanupErrors.length) report.failures.push(...cleanupErrors);

  const reportResult = writeMigrationReport(reportFile, report);
  report.reportWriteStatus = reportResult.status;
  if (reportResult.status !== 'written') {
    console.error(`${migrationOutcomeMessage(report, failure || reportResult.error)}; report could not be written to ${reportFile}: ${reportResult.error.message}`);
    if (outcome.databaseCommitStatus === 'committed') {
      console.error('Database transaction committed; do not interpret this report-writing failure as a rollback.');
    }
    process.exitCode = 1;
    return;
  }
  console.log(`Reconciliation report: ${reportFile}`);
  if (failure || cleanupErrors.length) {
    console.error(migrationOutcomeMessage(report, failure || new Error(cleanupErrors.join('; '))));
    process.exitCode = 1;
    return;
  }
  console.log(migrationOutcomeMessage(report));
}

if (require.main === module) {
  main().catch(error=>{console.error(`Migration did not complete: ${error.message}`);process.exitCode=1;});
}

module.exports = { mysqlJsonMatches, ensureSubmissionAnswerQuestionForeignKey };
