// Data storage in one JSON file (data.json). Shared by the server and the support scripts.
// - Re-reads the file if it was changed on disk (so a support script's change is never overwritten).
// - Writes atomically (temp file + rename) so a crash cannot leave a half-written file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { QUESTIONS_BANK } = require('./bank');

const FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
const MYSQL_ORDERED_COLLECTIONS = Object.freeze([
  { table: 'categories', index: 'uq_categories_source_order' },
  { table: 'question_bank', index: 'uq_question_bank_source_order' },
  { table: 'ad_assets', index: 'uq_ad_assets_source_order' },
  { table: 'quizzes', index: 'uq_quizzes_source_order' },
  { table: 'submissions', index: 'uq_submissions_source_order' },
  { table: 'pending_submissions', index: 'uq_pending_submissions_source_order' },
  { table: 'admins', index: 'uq_admins_source_order' },
  { table: 'auth_tokens', index: 'uq_auth_tokens_source_order' },
  { table: 'audit_logs', index: 'uq_audit_logs_source_order' }
]);
function mysqlCollectionSelect(table) {
  const ordered = MYSQL_ORDERED_COLLECTIONS.find(item => item.table === table);
  if (!ordered) throw new Error(`Unsupported MySQL payload collection: ${table}`);
  // Force the table-specific source_order index. For small tables, MySQL may
  // otherwise choose a table scan + filesort over the large raw_payload JSON.
  return `SELECT raw_payload FROM \`${ordered.table}\` FORCE INDEX (\`${ordered.index}\`) ORDER BY source_order ASC`;
}
const uid = () => crypto.randomBytes(5).toString('hex');
const mkq = (text, correct, opts, category = 'Friends') => ({ id: uid(), category, text, img: '', correct, opts: opts.map(t => (typeof t === 'string' ? { t, img: '' } : t)), adId: 'default_top', adIds: ['default_top', 'default_bottom'] });

const DEFAULT_CATEGORIES = [
  { id: 'cat_friends', name: 'Friends' },
  { id: 'cat_trust', name: 'Trust' },
  { id: 'cat_couples', name: 'Couples' },
  { id: 'cat_family', name: 'Family' },
  { id: 'cat_fun', name: 'Fun' },
  { id: 'cat_uncategorized', name: 'Uncategorized' }
];

const RESERVED_SLUGS = new Set([
  'admin', 'api', 'uploads', 'style.css', 'player.js', 'index.html',
  'favicon.ico', 'zuigo-logo.png', 'zuigo-logo.svg', 'assets', 'static',
  'public', 'auth', 'login', 'logout', 'setup', 'recover', 'forgot',
  'confirm-email', 'docs'
]);

function slugify(title) {
  let s = String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!s) s = 'quiz';
  if (RESERVED_SLUGS.has(s)) s = `${s}-quiz`;
  return s;
}

function makeUniqueSlug(title, quizId, existingQuizzes) {
  const base = slugify(title);
  let candidate = base;
  let counter = 2;
  const taken = new Set(
    (existingQuizzes || [])
      .filter(q => q && q.id !== quizId)
      .map(q => q.slug)
  );
  while (taken.has(candidate) || RESERVED_SLUGS.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter++;
  }
  return candidate;
}

function defaults() {
  const initialQuizzes = [{
    id: uid(),
    title: 'My quiz',
    slug: 'my-quiz',
    num: 20,
    available: true,
    questions: QUESTIONS_BANK.slice(0, 20).map(q => ({
      id: uid(),
      bankId: q.id || '',
      categoryId: 'cat_' + (q.category || 'Friends').toLowerCase(),
      category: q.category || 'Friends',
      text: q.text,
      img: q.img || '',
      correct: q.correct ?? 0,
      opts: (q.opts || []).map(o => ({ t: o.t, img: o.img || '' })),
      adId: 'default_top',
      adIds: ['default_top', 'default_bottom']
    })),
    skipped: []
  }];

  return {
    settings: { owner: 'Prashant', num: 20, adsOn: true, adsOnQuizList: true },
    categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    categoryOverrides: {},
    quizzes: initialQuizzes,
    questions: QUESTIONS_BANK.map(q => ({
      id: q.id || uid(),
      bankId: q.id || '',
      categoryId: 'cat_' + (q.category || 'Friends').toLowerCase(),
      category: q.category || 'Friends',
      text: q.text,
      img: q.img || '',
      correct: q.correct ?? 0,
      opts: (q.opts || []).map(o => ({ t: o.t, img: o.img || '' })),
      adId: 'default_top',
      adIds: ['default_top', 'default_bottom']
    })),
    adLib: [],
    adSlots: { top: '', bottom: '' },
    board: [],
    pendingSubmissions: []
  };
}

function migrateOldAds(d) {
  if (!Array.isArray(d.ads)) return;
  for (let i = 0; i < d.ads.length && i < 2; i++) {
    const raw = d.ads[i] && d.ads[i].img;
    if (typeof raw === 'string' && raw.trim()) {
      const match = raw.match(/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/i);
      const adId = uid();
      let src = '';
      if (match) {
        try {
          if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
          const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
          const fname = `migrated-${adId}.${ext}`;
          fs.writeFileSync(path.join(UPLOAD_DIR, fname), Buffer.from(match[2], 'base64'));
          src = `/uploads/${fname}`;
        } catch (e) {
          console.error('[store] failed to migrate old ad image:', e.message);
        }
      } else if (raw.startsWith('/') || raw.startsWith('http')) {
        src = raw;
      }
      if (src) {
        const slotKey = i === 0 ? 'top' : 'bottom';
        const name = i === 0 ? 'Top banner (migrated)' : 'Bottom banner (migrated)';
        d.adLib.push({ id: adId, type: 'image', src, name, link: '' });
        if (!d.adSlots[slotKey]) d.adSlots[slotKey] = adId;
      }
    }
  }
  delete d.ads;
}

// Fill in anything missing so older data.json files keep working (existing data is preserved).
function normalize(d) {
  const base = defaults();
  d = d && typeof d === 'object' ? d : {};
  delete d.admin; // old single-password format from the previous version; replaced by d.admins
  d.settings = { ...base.settings, ...(d.settings || {}) };
  d.settings.num = Math.max(1, Math.min(20, parseInt(d.settings.num) || 20));
  d.settings.adsOnQuizList = d.settings.adsOnQuizList !== false;

  if (!Array.isArray(d.adLib)) d.adLib = [];
  if (!d.adSlots || typeof d.adSlots !== 'object') d.adSlots = { top: '', bottom: '' };
  d.adSlots = { top: String(d.adSlots.top || ''), bottom: String(d.adSlots.bottom || '') };

  migrateOldAds(d);

  // Filter valid ads in adLib
  d.adLib = d.adLib.filter(a => a && typeof a === 'object' && a.id && a.src && (a.type === 'image' || a.type === 'video'));

  const validAdIds = new Set(d.adLib.map(a => a.id));
  const validSpecial = new Set(['', 'none', 'rotate', 'default_top', 'default_bottom']);

  // Validate slots
  for (const k of ['top', 'bottom']) {
    const val = d.adSlots[k];
    if (val !== '' && val !== 'rotate' && !validAdIds.has(val)) {
      d.adSlots[k] = '';
    }
  }

  // 1. Categories
  if (!Array.isArray(d.categories) || !d.categories.length) {
    d.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  }
  // Ensure Uncategorized exists and is immutable in name
  let uncat = d.categories.find(c => c.id === 'cat_uncategorized');
  if (!uncat) {
    uncat = { id: 'cat_uncategorized', name: 'Uncategorized' };
    d.categories.push(uncat);
  }
  uncat.name = 'Uncategorized';

  // Sanitize category names & enforce max 15 categories
  const seenCatIds = new Set();
  const seenCatNames = new Set();
  d.categories = d.categories.filter(c => {
    if (!c || typeof c !== 'object') return false;
    c.id = String(c.id || uid()).trim();
    c.name = String(c.name || 'Category').trim().slice(0, 24);
    if (!c.name) c.name = 'Category';
    const lowerName = c.name.toLowerCase();
    if (seenCatIds.has(c.id) || seenCatNames.has(lowerName)) return false;
    seenCatIds.add(c.id);
    seenCatNames.add(lowerName);
    return true;
  });
  if (d.categories.length > 15) {
    d.categories = d.categories.slice(0, 15);
    if (!d.categories.some(c => c.id === 'cat_uncategorized')) {
      d.categories[14] = uncat;
    }
  }

  const categoryMap = new Map(d.categories.map(c => [c.id, c.name]));
  const categoryByName = new Map(d.categories.map(c => [c.name.toLowerCase(), c.id]));

  // 2. Category Overrides for bank questions
  if (!d.categoryOverrides || typeof d.categoryOverrides !== 'object') {
    d.categoryOverrides = {};
  }
  for (const [k, v] of Object.entries(d.categoryOverrides)) {
    if (!categoryMap.has(v)) {
      d.categoryOverrides[k] = 'cat_uncategorized';
    }
  }

  // Question normalizer function
  const normalizeQuestion = (q) => {
    if (!q || typeof q !== 'object') return null;
    q.id = String(q.id || uid());
    // Resolve categoryId
    if (q.categoryId && categoryMap.has(q.categoryId)) {
      q.category = categoryMap.get(q.categoryId);
    } else if (q.category && categoryByName.has(String(q.category).toLowerCase())) {
      q.categoryId = categoryByName.get(String(q.category).toLowerCase());
      q.category = categoryMap.get(q.categoryId);
    } else {
      q.categoryId = 'cat_friends';
      q.category = categoryMap.get('cat_friends') || 'Friends';
    }
    q.text = String(q.text || '').slice(0, 300);
    q.img = String(q.img || '');
    if (!Array.isArray(q.opts)) q.opts = [];
    q.opts = q.opts.map(o => (typeof o === 'string' ? { t: o, img: '' } : { t: String(o.t || ''), img: String(o.img || '') })).slice(0, 8);
    while (q.opts.length < 2) q.opts.push({ t: `Option ${q.opts.length + 1}`, img: '' });
    q.correct = Math.max(0, Math.min(q.opts.length - 1, parseInt(q.correct) || 0));

    if (!Array.isArray(q.adIds)) q.adIds = typeof q.adId === 'string' && q.adId ? [q.adId] : [];
    q.adIds = q.adIds.filter(id => typeof id === 'string' && (validSpecial.has(id) || validAdIds.has(id)));
    if (!q.adIds.length && typeof q.adId === 'string' && (validSpecial.has(q.adId) || validAdIds.has(q.adId))) {
      q.adIds = [q.adId];
    }
    q.adId = q.adIds[0] || '';
    return q;
  };

  // 3. Quizzes & Migration of old data.json
  if (!Array.isArray(d.quizzes) || !d.quizzes.length) {
    // Migrate old single-quiz data.json into one saved quiz called "My quiz"
    const legacyQuestions = (Array.isArray(d.questions) && d.questions.length)
      ? d.questions.slice(0, 20)
      : base.quizzes[0].questions;

    const migratedQuiz = {
      id: uid(),
      title: 'My quiz',
      slug: 'my-quiz',
      num: Math.max(1, Math.min(20, parseInt(d.settings?.num) || 20)),
      available: legacyQuestions.length > 0,
      questions: legacyQuestions.map(normalizeQuestion).filter(Boolean),
      skipped: []
    };
    d.quizzes = [migratedQuiz];
  }

  // Keep every saved quiz; quiz sets are not capped.
  if (!d.quizzes.length) {
    d.quizzes = [base.quizzes[0]];
  }

  // Normalize each quiz in d.quizzes
  let hasAvailableQuiz = false;
  const seenQuizIds = new Set();
  const seenSlugs = new Set();
  for (const qz of d.quizzes) {
    qz.id = String(qz.id || uid());
    if (seenQuizIds.has(qz.id)) qz.id = uid();
    seenQuizIds.add(qz.id);
    qz.title = String(qz.title || 'Untitled quiz').trim().slice(0, 60) || 'Untitled quiz';
    const originalSlug = String(qz.slug || '').trim().toLowerCase();
    qz.slug = originalSlug && !seenSlugs.has(originalSlug) && !RESERVED_SLUGS.has(originalSlug)
      ? originalSlug
      : makeUniqueSlug(qz.title, qz.id, d.quizzes);
    while (seenSlugs.has(qz.slug)) qz.slug = makeUniqueSlug(`${qz.title}-${uid()}`, qz.id, d.quizzes);
    seenSlugs.add(qz.slug);
    qz.num = Math.max(1, Math.min(20, parseInt(qz === d.quizzes[0] && d.settings?.num ? d.settings.num : qz.num) || 20));
    if (!Array.isArray(qz.questions)) qz.questions = [];
    qz.questions = qz.questions.map(normalizeQuestion).filter(Boolean).slice(0, 20);
    // Rule: "A quiz with 0 questions cannot be made available."
    qz.available = !!qz.available && qz.questions.length > 0;
    if (qz.available) hasAvailableQuiz = true;
    if (!Array.isArray(qz.skipped)) qz.skipped = [];
    const quizSlots = qz.adSlots && typeof qz.adSlots === 'object' ? qz.adSlots : {};
    qz.adSlots = {};
    for (const slot of ['top', 'bottom']) {
      const value = quizSlots[slot] === undefined ? 'inherit' : String(quizSlots[slot]);
      qz.adSlots[slot] = value === 'inherit' || value === 'none' || value === 'rotate' || validAdIds.has(value) ? value : 'inherit';
    }
  }

  // Normalize d.questions as the master Question Bank (all 77 authentic questions plus custom added questions)
  if (!Array.isArray(d.questions) || d.questions.length < QUESTIONS_BANK.length) {
    const existingById = new Map((d.questions || []).map(q => [q.id, q]));
    const bankQuestions = QUESTIONS_BANK.map(q => {
      const existing = existingById.get(q.id);
      return existing || {
        id: q.id || uid(),
        categoryId: 'cat_' + (q.category || 'Friends').toLowerCase(),
        category: q.category || 'Friends',
        text: q.text,
        img: q.img || '',
        correct: q.correct ?? 0,
        opts: (q.opts || []).map(o => ({ t: o.t, img: o.img || '' })),
        adId: 'default_top',
        adIds: ['default_top', 'default_bottom']
      };
    });
    const bankIds = new Set(QUESTIONS_BANK.map(q => q.id));
    const extraCustom = (d.questions || []).filter(q => !bankIds.has(q.id));
    d.questions = [...bankQuestions, ...extraCustom];
  }
  d.questions = d.questions.map(normalizeQuestion).filter(Boolean);

  if (!Array.isArray(d.board)) d.board = [];
  if (!Array.isArray(d.pendingSubmissions)) d.pendingSubmissions = [];
  for (const entry of d.board) {
    // Older records without quiz ownership remain unassigned rather than being mixed into a quiz.
    if (!entry.quizId) entry.quizId = null;
    if (!Array.isArray(entry.answers)) entry.answers = [];
    if (!entry.submittedAt) entry.submittedAt = new Date().toISOString();
  }
  if (!Array.isArray(d.admins)) d.admins = [];   // admin accounts (password HASH only, never the password)
  if (!Array.isArray(d.tokens)) d.tokens = [];   // recovery / email-change tokens (stored as hashes)
  if (!Array.isArray(d.audit)) d.audit = [];     // security log (no passwords, no tokens)
  return d;
}

let cache = null;
let pool = null;
let jsonMtime = 0;
let mysqlSaveQueue = Promise.resolve();

function usesJsonStore() {
  return process.env.STORAGE_BACKEND === 'json' ||
    (process.env.NODE_ENV === 'test' && process.env.STORAGE_BACKEND !== 'mysql');
}

function loadFromJson() {
  let mtime = 0;
  try { mtime = fs.statSync(FILE).mtimeMs; }
  catch (_) {
    cache = normalize(null);
    saveJsonSync();
    return cache;
  }
  if (!cache || mtime !== jsonMtime) {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(FILE, 'utf8')); }
    catch (error) {
      throw new Error(`data.json is not valid JSON: ${error.message}`);
    }
    cache = normalize(raw);
    jsonMtime = mtime;
  }
  return cache;
}

function saveJsonSync() {
  if (!cache) return;
  cache = normalize(cache);
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  jsonMtime = fs.statSync(FILE).mtimeMs;
}

const { assertMysqlConfig, configuredDatabaseName, createMysqlPool } = require('./database/mysql');
const { submissionAnswerReference } = require('./database/submission-answer-reference');
const { runDataTransaction } = require('./database/migration-safety');

function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch (_) { return fallback; }
  }
  return value;
}

async function loadFromMySql() {
  pool = createMysqlPool({ connectionLimit: 4, multipleStatements: false });
  try {
    const conn = await pool.getConnection();
    try {
      await conn.ping();
      const [databaseRows] = await conn.execute('SELECT DATABASE() AS db');
      if (!databaseRows.length || databaseRows[0].db !== configuredDatabaseName()) {
        throw new Error('MySQL connected to an unexpected database');
      }
    } finally {
      conn.release();
    }

    const payloadRows = async table => {
      const [rows] = await pool.execute(mysqlCollectionSelect(table));
      return rows.map(row => parseJson(row.raw_payload, null)).filter(Boolean);
    };

    const [settingsRows] = await pool.execute('SELECT raw_payload FROM app_settings WHERE settings_id = 1');
    const settings = settingsRows.length ? parseJson(settingsRows[0].raw_payload, null) : null;
    const categories = await payloadRows('categories');
    const questions = await payloadRows('question_bank');
    const adLib = await payloadRows('ad_assets');
    const quizzes = await payloadRows('quizzes');
    const board = await payloadRows('submissions');
    const pendingSubmissions = await payloadRows('pending_submissions');
    const admins = await payloadRows('admins');
    const tokens = await payloadRows('auth_tokens');
    const audit = await payloadRows('audit_logs');

    const [overrideRows] = await pool.execute('SELECT bank_question_id, category_id FROM category_overrides ORDER BY bank_question_id');
    const categoryOverrides = {};
    for (const row of overrideRows) categoryOverrides[String(row.bank_question_id)] = String(row.category_id);

    const [slotRows] = await pool.execute("SELECT slot_name, slot_value FROM ad_slots ORDER BY FIELD(slot_name, 'top', 'bottom'), slot_name");
    const adSlots = { top: '', bottom: '' };
    for (const row of slotRows) adSlots[String(row.slot_name)] = row.slot_value === null ? '' : String(row.slot_value);

    if (!settings) throw new Error('MySQL app_settings row is missing; run the JSON migration first');
    if (!categories.length) throw new Error('MySQL categories are missing; run the JSON migration first');
    if (!Array.isArray(quizzes) || quizzes.length === 0) throw new Error('MySQL quizzes are missing; run the JSON migration first');

    cache = normalize({
      settings,
      categories,
      categoryOverrides,
      questions,
      adLib,
      adSlots,
      quizzes,
      board,
      pendingSubmissions,
      admins,
      tokens,
      audit
    });
    return cache;
  } catch (error) {
    const failedPool = pool;
    pool = null;
    cache = null;
    if (failedPool) await failedPool.end().catch(() => {});
    throw error;
  }
}

function get() {
  if (usesJsonStore()) return loadFromJson();
  if (!cache) throw new Error('MySQL store is not initialized');
  return cache;
}

async function init() {
  if (usesJsonStore()) return loadFromJson();
  assertMysqlConfig();
  return loadFromMySql();
}

async function close() {
  if (usesJsonStore()) return;
  await mysqlSaveQueue;
  if (pool) await pool.end();
  pool = null;
  cache = null;
}

async function save() {
  if (usesJsonStore()) {
    saveJsonSync();
    return Promise.resolve();
  }
  if (!pool) throw new Error('MySQL store is not initialized');
  cache = normalize(cache);
  // Snapshot synchronously at call time. This keeps a later request's cache
  // mutation from changing an earlier queued write while preserving call order.
  const snapshot = JSON.parse(JSON.stringify(cache));
  const queuedSave = mysqlSaveQueue.then(() => saveMysql(snapshot));
  mysqlSaveQueue = queuedSave.catch(() => {});
  return queuedSave;
}

async function saveMysql(d) {
  if (!pool) throw new Error('MySQL store is not initialized');
  const conn = await pool.getConnection();
  const manifest = new Map();
  try {
    await runDataTransaction(conn, async () => {
    const j = value => JSON.stringify(value === undefined ? null : value);
    const put = async (table, columns, values, keyColumns, payload) => {
      const keyValues = keyColumns.map(key => values[columns.indexOf(key)]);
      const keyWhere = keyColumns.map(key => `\`${key}\` <=> ?`).join(' AND ');
      if (!manifest.has(table)) manifest.set(table, new Map());
      manifest.get(table).set(JSON.stringify(keyValues), { keyColumns, keyValues });
      const [found] = await conn.execute(`SELECT 1 FROM \`${table}\` WHERE ${keyWhere}`, keyValues);
      if (found.length) {
        const assignments = columns.filter(column => column !== 'raw_payload')
          .map(column => `\`${column}\` = ?`).join(', ');
        await conn.execute(
          `UPDATE \`${table}\` SET ${assignments}, \`raw_payload\` = CAST(? AS JSON) WHERE ${keyWhere}`,
          [...values.filter((_, index) => columns[index] !== 'raw_payload'), j(payload), ...keyValues]
        );
      } else {
        await conn.execute(
          `INSERT INTO \`${table}\` (${columns.map(column => `\`${column}\``).join(',')}) VALUES (${columns.map(() => '?').join(',')})`,
          values.map(value => value === undefined ? null : value)
        );
      }
    };

    // Unique source_order indexes are retained. Temporarily set only these
    // columns to NULL so arbitrary swaps/reorders cannot collide while put()
    // assigns the requested final indexes. Multiple NULLs are valid in MySQL
    // unique indexes. This is inside the same transaction, so failure restores
    // every prior sequence value.
    for (const { table } of MYSQL_ORDERED_COLLECTIONS) {
      await conn.execute(`UPDATE \`${table}\` SET source_order = NULL`);
    }
    const questionIdsByQuiz = new Map(d.quizzes.map(quiz => [
      String(quiz.id), new Set((quiz.questions || []).map(question => String(question.id)))
    ]));
    for (let i=0;i<d.categories.length;i++) { const c=d.categories[i]; await put('categories', ['category_id','source_order','name','raw_payload'], [String(c.id),i,c.name,j(c)], ['category_id'], c); }
    await put('app_settings', ['settings_id','owner_name','default_question_count','ads_enabled','ads_on_quiz_list','raw_payload'], [1,d.settings.owner,d.settings.num,d.settings.adsOn,d.settings.adsOnQuizList,j(d.settings)], ['settings_id'], d.settings);
    for (let i=0;i<d.questions.length;i++) { const q=d.questions[i]; await put('question_bank', ['bank_question_id','source_order','source_bank_id','category_id','category_name_snapshot','question_text','image_path_or_url','correct_option_index','legacy_ad_id','raw_payload'], [String(q.id),i,q.bankId,q.categoryId,q.category,q.text,q.img,q.correct,q.adId,j(q)], ['bank_question_id'], q); }
    for (const [qid,cid] of Object.entries(d.categoryOverrides || {})) await put('category_overrides',['bank_question_id','category_id','raw_payload'],[String(qid),String(cid),j({questionId:qid,categoryId:cid})],['bank_question_id'],{questionId:qid,categoryId:cid});
    for (const q of d.questions) for (let i=0;i<(q.opts||[]).length;i++) { const o=q.opts[i]; await put('question_options',['bank_question_id','option_order','option_text','image_path_or_url','raw_payload'],[String(q.id),i,typeof o==='string'?o:o.t,typeof o==='string'?null:o.img,j(o)],['bank_question_id','option_order'],o); }
    for (let i=0;i<d.adLib.length;i++) { const a=d.adLib[i]; await put('ad_assets',['ad_asset_id','source_order','media_type','src','name','link','file_size','raw_payload'],[String(a.id),i,a.type,a.src,a.name,a.link,a.size,j(a)],['ad_asset_id'],a); }
    for (const q of d.questions) {
      const ads = Array.isArray(q.adIds) && q.adIds.length ? q.adIds : (q.adId ? [q.adId] : []);
      for (let i=0;i<ads.length;i++) { const ad=String(ads[i]); const special=['none','rotate','default_top','default_bottom',''].includes(ad); await put('question_bank_ad_assignments',['bank_question_id','assignment_order','ad_asset_id','special_ad_code','raw_payload'],[String(q.id),i,special?null:ad,special?ad:null,j({value:ads[i]})],['bank_question_id','assignment_order'],{value:ads[i]}); }
    }
    for (let i=0;i<d.quizzes.length;i++) { const q=d.quizzes[i]; await put('quizzes',['quiz_id','source_order','title','slug','question_count','is_available','company_name','company_logo_path','raw_payload'],[String(q.id),i,q.title,q.slug,q.num,q.available,q.companyName,q.companyLogo,j(q)],['quiz_id'],q); }
    for (const q of d.quizzes) for (let i=0;i<(q.questions||[]).length;i++) { const x=q.questions[i]; await put('quiz_questions',['quiz_question_id','quiz_id','source_bank_question_id','category_id','category_name_snapshot','question_text','image_path_or_url','correct_option_index','display_order','raw_payload'],[String(x.id),String(q.id),x.bankId||null,x.categoryId||null,x.category||null,x.text,x.img,x.correct,i,j(x)],['quiz_id','quiz_question_id'],x); }
    for (const q of d.quizzes) for (const x of q.questions||[]) {
      for (let i=0;i<(x.opts||[]).length;i++) { const o=x.opts[i]; await put('quiz_question_options',['quiz_id','quiz_question_id','option_order','option_text','image_path_or_url','raw_payload'],[String(q.id),String(x.id),i,typeof o==='string'?o:o.t,typeof o==='string'?null:o.img,j(o)],['quiz_id','quiz_question_id','option_order'],o); }
      const ads=Array.isArray(x.adIds)&&x.adIds.length?x.adIds:(x.adId?[x.adId]:[]);
      for (let i=0;i<ads.length;i++) { const ad=String(ads[i]); const special=['none','rotate','default_top','default_bottom',''].includes(ad); await put('quiz_question_ad_assignments',['quiz_id','quiz_question_id','assignment_order','ad_asset_id','special_ad_code','raw_payload'],[String(q.id),String(x.id),i,special?null:ad,special?ad:null,j({value:ads[i]})],['quiz_id','quiz_question_id','assignment_order'],{value:ads[i]}); }
    }
    for (const q of d.quizzes) {
      for (let i=0;i<(q.skipped||[]).length;i++) await put('quiz_skipped_questions',['quiz_id','display_order','question_id','raw_payload'],[String(q.id),i,String(q.skipped[i]),j(q.skipped[i])],['quiz_id','display_order'],q.skipped[i]);
      for (const [slot,val] of Object.entries(q.adSlots||{})) await put('quiz_ad_slots',['quiz_id','slot_name','slot_value','raw_payload'],[String(q.id),slot,String(val),j(val)],['quiz_id','slot_name'],val);
    }
    for (const [slot,val] of Object.entries(d.adSlots)) await put('ad_slots',['slot_name','slot_value','raw_payload'],[slot,String(val),j(val)],['slot_name'],val);
    for (let i=0;i<d.admins.length;i++) { const a=d.admins[i]; await put('admins',['admin_id','source_order','username','email','password_hash','role','status','created_at','password_changed_at','last_login_at','raw_payload'],[String(a.id),i,a.username,a.email,a.passwordHash,a.role,a.status,a.createdAt,a.passwordChangedAt,a.lastLoginAt,j(a)],['admin_id'],a); }
    for (let i=0;i<d.tokens.length;i++) { const t=d.tokens[i]; await put('auth_tokens',['token_id','source_order','token_type','admin_id','token_hash','payload','expires_at','used','raw_payload'],[String(t.id),i,t.type,t.adminId||null,t.hash,t.payload===undefined?null:j(t.payload),t.exp,t.used,j(t)],['token_id'],t); }
    for (let i=0;i<d.board.length;i++) {
      const s=d.board[i];
      await put('submissions',['submission_id','source_order','quiz_id','player_name','score','total_questions','submitted_at','raw_payload'],[String(s.id),i,s.quizId||null,s.n,s.s===undefined?null:String(s.s),s.t===undefined?null:String(s.t),s.submittedAt,j(s)],['submission_id'],s);
      for (let i=0;i<(s.answers||[]).length;i++) {
        const a=s.answers[i];
        const reference=submissionAnswerReference(s,a,questionIdsByQuiz);
        await put('submission_answers',['submission_id','quiz_id','answer_order','question_id','raw_payload'],[String(s.id),reference.quizId,i,reference.questionId,j(a)],['submission_id','answer_order'],a);
      }
    }
    for (let i=0;i<d.pendingSubmissions.length;i++) { const x=d.pendingSubmissions[i]; const id=String(x.id||x.submissionId||`source-index-${i}`); await put('pending_submissions',['pending_id','source_order','raw_payload'],[id,i,j(x)],['pending_id'],x); }
    for (let i=0;i<d.audit.length;i++) { const a=d.audit[i]; await put('audit_logs',['audit_id','source_order','event_time','event','admin_id','note','raw_payload'],[`source-index-${i}`,i,a.t,a.event,a.adminId||null,a.note,j(a)],['audit_id'],a); }

    const reconcileTable = async (table, keyColumns) => {
      const expected = manifest.get(table) || new Map();
      const [rows] = await conn.query(`SELECT ${keyColumns.map(k=>`\`${k}\``).join(',')} FROM \`${table}\``);
      for (const row of rows) {
        const keyValues = keyColumns.map(k => row[k]);
        const key = JSON.stringify(keyValues);
        if (!expected.has(key)) {
          const where = keyColumns.map(k => `\`${k}\` <=> ?`).join(' AND ');
          await conn.execute(`DELETE FROM \`${table}\` WHERE ${where}`, keyValues);
        }
      }
    };

    await reconcileTable('submission_answers',['submission_id','answer_order']);
    await reconcileTable('auth_tokens',['token_id']);
    await reconcileTable('quiz_question_ad_assignments',['quiz_id','quiz_question_id','assignment_order']);
    await reconcileTable('quiz_question_options',['quiz_id','quiz_question_id','option_order']);
    await reconcileTable('quiz_skipped_questions',['quiz_id','display_order']);
    await reconcileTable('quiz_ad_slots',['quiz_id','slot_name']);
    await reconcileTable('quiz_questions',['quiz_id','quiz_question_id']);
    await reconcileTable('question_bank_ad_assignments',['bank_question_id','assignment_order']);
    await reconcileTable('question_options',['bank_question_id','option_order']);
    await reconcileTable('category_overrides',['bank_question_id']);
    await reconcileTable('submissions',['submission_id']);
    await reconcileTable('pending_submissions',['pending_id']);
    await reconcileTable('audit_logs',['audit_id']);
    await reconcileTable('ad_slots',['slot_name']);
    await reconcileTable('ad_assets',['ad_asset_id']);
    await reconcileTable('quizzes',['quiz_id']);
    await reconcileTable('question_bank',['bank_question_id']);
    await reconcileTable('categories',['category_id']);
    await reconcileTable('admins',['admin_id']);
    await reconcileTable('app_settings',['settings_id']);

    }, {});
  } finally {
    conn.release();
  }
}

// Security audit log: event name + admin id + time only. No passwords, tokens or emails.
async function audit(event, adminId = null, note = '') {
  const d = get();
  d.audit.push({ t: new Date().toISOString(), event, adminId, note: String(note).slice(0, 200) });
  if (d.audit.length > 500) d.audit.splice(0, d.audit.length - 500);
  await save();
}

module.exports = { get, save, audit, init, close, uid, FILE, UPLOAD_DIR, DEFAULT_CATEGORIES, RESERVED_SLUGS, slugify, makeUniqueSlug, MYSQL_ORDERED_COLLECTIONS, mysqlCollectionSelect };
