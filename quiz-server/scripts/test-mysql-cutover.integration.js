'use strict';

// Destructive integration suite. It will only connect to the isolated
// friend_quiz_test database using dedicated MYSQL_TEST_* credentials.
process.env.NODE_ENV = 'test';
process.env.STORAGE_BACKEND = 'mysql';
process.env.LISTEN = 'false';
require('../env');

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { COLLECTIONS } = require('./backfill-mysql-source-order');

const missing = ['MYSQL_TEST_HOST', 'MYSQL_TEST_DATABASE', 'MYSQL_TEST_USER', 'MYSQL_TEST_PASSWORD']
  .filter(key => !process.env[key]);
if (missing.length) {
  console.error(`MySQL integration suite not run: isolated test settings are missing (${missing.join(', ')}).`);
  process.exit(2);
}
if (process.env.MYSQL_TEST_DATABASE !== 'friend_quiz_test' || !process.env.MYSQL_TEST_USER.startsWith('friend_quiz_test')) {
  console.error('Refusing destructive test: target must be friend_quiz_test with a dedicated friend_quiz_test account.');
  process.exit(2);
}
if ((process.env.MYSQL_USER && process.env.MYSQL_TEST_USER === process.env.MYSQL_USER) ||
    (process.env.MYSQL_PASSWORD && process.env.MYSQL_TEST_PASSWORD === process.env.MYSQL_PASSWORD)) {
  console.error('Refusing test: production application credentials must not be used.');
  process.exit(2);
}

const mysql = require('mysql2/promise');
const { assertMysqlConfig, createMysqlPool } = require('../database/mysql');
const { runDataTransaction } = require('../database/migration-safety');
const testUploadDir = path.join(__dirname, '.tmp-mysql-cutover-uploads');
process.env.UPLOAD_DIR = testUploadDir;

const TABLES = [
  'submission_answers','auth_tokens','quiz_question_ad_assignments','quiz_question_options',
  'quiz_skipped_questions','quiz_ad_slots','quiz_questions','question_bank_ad_assignments',
  'question_options','category_overrides','submissions','pending_submissions','audit_logs',
  'ad_slots','ad_assets','quizzes','question_bank','categories','admins','app_settings'
];
const token = 'a'.repeat(64);
const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
const appPool = createMysqlPool({ connectionLimit: 2, multipleStatements: false });
let store;
let appServer;
let app;
let fixtureIds;
let testSchemaOwned = false;

const json = value => JSON.stringify(value);
async function insertJson(conn, table, columns, values) {
  await conn.execute(`INSERT INTO \`${table}\` (${columns.map(c => `\`${c}\``).join(',')}) VALUES (${columns.map(() => '?').join(',')})`, values.map(value => value === undefined ? null : value));
}
async function insertPayload(conn, table, keyColumn, key, order, payload, relational = {}) {
  const columns = [keyColumn, 'source_order', ...Object.keys(relational), 'raw_payload'];
  const values = [key, order, ...Object.values(relational), json(payload)];
  await insertJson(conn, table, columns, values);
}
async function orderedIds(conn, table, keyColumn) {
  const [rows] = await conn.query(`SELECT \`${keyColumn}\` AS id FROM \`${table}\` FORCE INDEX (\`uq_${table}_source_order\`) ORDER BY source_order`);
  return rows.map(row => String(row.id));
}
async function readOrderedIds(table, keyColumn) {
  const conn = await appPool.getConnection();
  try { return await orderedIds(conn, table, keyColumn); }
  finally { conn.release(); }
}
async function call(base, route, options = {}) {
  const response = await fetch(`${base}${route}`, options);
  const body = response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text();
  return { response, body };
}

async function assertTestAccountCannotAccessProduction() {
  const config = assertMysqlConfig();
  let connection;
  try {
    connection = await mysql.createConnection({
      host: config.MYSQL_HOST, port: Number(config.MYSQL_PORT),
      user: config.MYSQL_USER, password: config.MYSQL_PASSWORD,
      database: 'friend_quiz', connectTimeout: 3000
    });
    await connection.query('SELECT DATABASE()');
    throw new Error('Isolated test account can access friend_quiz; refusing destructive integration tests.');
  } catch (error) {
    if (error.message.includes('Isolated test account can access')) throw error;
    if (error.code !== 'ER_DBACCESS_DENIED_ERROR') {
      throw new Error(`Could not verify test-account isolation from friend_quiz (${error.code || error.message}).`);
    }
  } finally {
    if (connection) await connection.end();
  }
}

async function prepareSchema(conn) {
  await conn.query('SET FOREIGN_KEY_CHECKS=0');
  for (const table of TABLES) await conn.query(`DROP TABLE IF EXISTS \`${table}\``);
  await conn.query('SET FOREIGN_KEY_CHECKS=1');
  const schema = fs.readFileSync(path.join(__dirname, '..', 'migrations', '001_friend_quiz_mysql.sql'), 'utf8');
  for (const statement of schema.split(';').map(item => item.trim()).filter(Boolean)) await conn.query(statement);
}

async function seedFixture(conn) {
  const categories = [
    { id: 'cat_test_b', name: 'Test B' },
    { id: 'cat_test_a', name: 'Test A' },
    { id: 'cat_uncategorized', name: 'Uncategorized' }
  ];
  for (let i = 0; i < categories.length; i++) {
    const item = categories[i];
    await insertPayload(conn, 'categories', 'category_id', item.id, i, item, { name: item.name });
  }

  const questions = Array.from({ length: 80 }, (_, i) => ({
    id: `${(i % 15).toString(16)}${i.toString(16).padStart(9, '0')}`.slice(-10), bankId: '',
    categoryId: 'cat_test_a', category: 'Test A', text: `Fixture bank question ${i}`,
    img: '', correct: i % 2, opts: [{ t: `Answer ${i}-0`, img: '' }, { t: `Answer ${i}-1`, img: '' }],
    adId: '', adIds: []
  }));
  fixtureIds = { questions: questions.map(q => q.id), quizQuestions: ['b000000001', 'b000000002'] };
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    await insertPayload(conn, 'question_bank', 'bank_question_id', q.id, i, q, {
      source_bank_id: q.bankId || null, category_id: q.categoryId, category_name_snapshot: q.category,
      question_text: q.text, image_path_or_url: q.img, correct_option_index: q.correct, legacy_ad_id: q.adId
    });
  }

  const adPath = '/uploads/ad-111111111111111111111111.png';
  const logoPath = '/uploads/company-222222222222222222222222.png';
  const videoPath = '/uploads/ad-333333333333333333333333.mp4';
  const ad = { id: 'ad_fixture', type: 'image', src: adPath, name: 'Fixture ad', link: '', size: 8 };
  await insertPayload(conn, 'ad_assets', 'ad_asset_id', ad.id, 0, ad, { media_type: ad.type, src: ad.src, name: ad.name, link: ad.link, file_size: ad.size });
  const video = { id: 'video_fixture', type: 'video', src: videoPath, name: 'Fixture video', link: '', size: 13 };
  await insertPayload(conn, 'ad_assets', 'ad_asset_id', video.id, 1, video, { media_type: video.type, src: video.src, name: video.name, link: video.link, file_size: video.size });
  const snapshotQuestions = fixtureIds.quizQuestions.map((id, i) => ({
    id, bankId: questions[i].id, categoryId: 'cat_test_a', category: 'Test A',
    text: `Snapshot question ${i}`, img: '', correct: i, opts: [{ t: `Correct ${i}`, img: '' }, { t: `Wrong ${i}`, img: '' }],
    adId: ad.id, adIds: [ad.id, video.id]
  }));
  const quiz = {
    id: 'quiz_fixture', title: 'Fixture quiz', slug: 'fixture-quiz', num: 2, available: true,
    questions: snapshotQuestions, skipped: [], companyName: 'Fixture company', companyLogo: logoPath,
    adSlots: { top: ad.id, bottom: 'none' }
  };
  await insertPayload(conn, 'quizzes', 'quiz_id', quiz.id, 0, quiz, {
    title: quiz.title, slug: quiz.slug, question_count: quiz.num, is_available: 1,
    company_name: quiz.companyName, company_logo_path: quiz.companyLogo
  });
  for (let qi = 0; qi < snapshotQuestions.length; qi++) {
    const q = snapshotQuestions[qi];
    await insertJson(conn, 'quiz_questions', [
      'quiz_question_id','quiz_id','source_bank_question_id','category_id','category_name_snapshot',
      'question_text','image_path_or_url','correct_option_index','display_order','raw_payload'
    ], [q.id, quiz.id, q.bankId, q.categoryId, q.category, q.text, q.img, q.correct, qi, json(q)]);
    for (let oi = 0; oi < q.opts.length; oi++) {
      await insertJson(conn, 'quiz_question_options', ['quiz_id','quiz_question_id','option_order','option_text','image_path_or_url','raw_payload'],
        [quiz.id, q.id, oi, q.opts[oi].t, q.opts[oi].img, json(q.opts[oi])]);
    }
    for (let ai = 0; ai < q.adIds.length; ai++) {
      await insertJson(conn, 'quiz_question_ad_assignments', ['quiz_id','quiz_question_id','assignment_order','ad_asset_id','special_ad_code','raw_payload'],
        [quiz.id, q.id, ai, q.adIds[ai], null, json({ value: q.adIds[ai] })]);
    }
  }
  await insertJson(conn, 'app_settings', ['settings_id','owner_name','default_question_count','ads_enabled','ads_on_quiz_list','raw_payload'],
    [1, 'Fixture owner', 2, 1, 1, json({ owner: 'Fixture owner', num: 2, adsOn: true, adsOnQuizList: true })]);
  for (const [slot, value] of [['top', ad.id], ['bottom', 'rotate']]) {
    await insertJson(conn, 'ad_slots', ['slot_name','slot_value','raw_payload'], [slot, value, json(value)]);
  }
  for (const [slot, value] of Object.entries(quiz.adSlots)) {
    await insertJson(conn, 'quiz_ad_slots', ['quiz_id','slot_name','slot_value','raw_payload'], [quiz.id, slot, value, json(value)]);
  }
  const passwordHash = bcrypt.hashSync('Fixture-Password-927!', 4);
  const admin = { id: 'admin_fixture', username: 'fixtureadmin', email: 'fixture@example.test', passwordHash,
    role: 'admin', status: 'active', createdAt: new Date().toISOString(), passwordChangedAt: null, lastLoginAt: null };
  await insertPayload(conn, 'admins', 'admin_id', admin.id, 0, admin, {
    username: admin.username, email: admin.email, password_hash: admin.passwordHash, role: admin.role,
    status: admin.status, created_at: admin.createdAt, password_changed_at: null, last_login_at: null
  });
  const recover = { id: 'token_fixture', type: 'recover', adminId: admin.id, hash: tokenHash,
    payload: {}, exp: Date.now() + 20 * 60 * 1000, used: false };
  await insertPayload(conn, 'auth_tokens', 'token_id', recover.id, 0, recover, {
    token_type: recover.type, admin_id: recover.adminId, token_hash: recover.hash, payload: json(recover.payload), expires_at: String(recover.exp), used: 0
  });
  const expired = { id: 'token_expired', type: 'recover', adminId: admin.id, hash: 'b'.repeat(64), payload: {}, exp: Date.now() - 1000, used: false };
  await insertPayload(conn, 'auth_tokens', 'token_id', expired.id, 1, expired, {
    token_type: expired.type, admin_id: expired.adminId, token_hash: expired.hash, payload: json(expired.payload), expires_at: String(expired.exp), used: 0
  });
  const legacySubmission = { id:'legacy_submission', quizId:null, n:'Legacy player', phone:null, s:1, t:1,
    submittedAt:new Date().toISOString(), answers:[] };
  await insertPayload(conn, 'submissions', 'submission_id', legacySubmission.id, 0, legacySubmission, {
    quiz_id:null, player_name:legacySubmission.n, score:'1', total_questions:'1', submitted_at:legacySubmission.submittedAt
  });
  await insertPayload(conn, 'pending_submissions', 'pending_id', 'pending_fixture', 0,
    { id:'pending_fixture', quizId:quiz.id, submissionId:'pending_fixture', answers:[] });
  const auditEntry={ t:new Date().toISOString(), event:'fixture_seeded', adminId:admin.id, note:'isolated test' };
  await insertPayload(conn, 'audit_logs', 'audit_id', 'source-index-0', 0, auditEntry,
    { event_time:auditEntry.t, event:auditEntry.event, admin_id:admin.id, note:auditEntry.note });
  return { quiz, admin, ad, adPath, videoPath, logoPath, legacySubmission };
}

async function run() {
  const conn = await appPool.getConnection();
  let fixture;
  try {
    const [[db]] = await conn.query('SELECT DATABASE() AS db');
    assert.strictEqual(db.db, 'friend_quiz_test');
    await assertTestAccountCannotAccessProduction();
    testSchemaOwned = true;
    const [[tableCount]] = await conn.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()');
    assert.strictEqual(Number(tableCount.n), 20, 'isolated test schema has all 20 expected tables');
    await prepareSchema(conn);
    fixture = await seedFixture(conn);
    fs.rmSync(testUploadDir, { recursive: true, force: true });
    fs.mkdirSync(testUploadDir, { recursive: true });
    const png = Buffer.from([137,80,78,71,13,10,26,10]);
    fs.writeFileSync(path.join(testUploadDir, path.basename(fixture.adPath)), png);
    fs.writeFileSync(path.join(testUploadDir, path.basename(fixture.logoPath)), png);
    fs.writeFileSync(path.join(testUploadDir, path.basename(fixture.videoPath)), Buffer.from('fixture-video'));
  } finally { conn.release(); }

  store = require('../store');
  await store.init();
  let data = store.get();
  assert.strictEqual(data.questions.length, 80);
  for (const c of COLLECTIONS) {
    const [plan] = await appPool.query(`EXPLAIN SELECT raw_payload FROM \`${c.table}\` FORCE INDEX (\`uq_${c.table}_source_order\`) ORDER BY source_order`);
    assert(plan.length > 0, `${c.table} has an EXPLAIN plan`);
    const planText = JSON.stringify(plan);
    assert(planText.includes(`uq_${c.table}_source_order`), `${c.table} EXPLAIN uses its source_order index`);
    assert(!/Using filesort|Sort:/i.test(planText), `${c.table} plan avoids a filesort`);
    const expectedBySource = {
      categories: ['cat_test_b','cat_test_a','cat_uncategorized'],
      questions: fixtureIds.questions,
      adLib: ['ad_fixture','video_fixture'], quizzes: ['quiz_fixture'], board: ['legacy_submission'],
      pendingSubmissions: ['pending_fixture'], admins: ['admin_fixture'], tokens: ['token_fixture','token_expired'], audit: ['source-index-0']
    };
    const expected = expectedBySource[c.source];
    assert(expected, `fixture has expected IDs for ${c.source}`);
    assert.deepStrictEqual(data[c.source].map((item,index)=>String(c.sourceId(item,index))), expected, `${c.source} loader order matches fixture`);
    const actual = await readOrderedIds(c.table, c.key);
    assert.deepStrictEqual(actual, expected, `${c.table} database read matches source_order`);
  }
  assert.strictEqual(data.board.find(row=>row.id==='legacy_submission').quizId, null);
  assert.deepStrictEqual(data.board.find(row=>row.id==='legacy_submission').answers, []);
  assert.deepStrictEqual(data.quizzes[0].questions[0].opts.map(o=>o.t), ['Correct 0','Wrong 0']);
  assert.deepStrictEqual(data.quizzes[0].questions[0].adIds, ['ad_fixture','video_fixture']);
  assert.strictEqual(data.settings.owner,'Fixture owner');
  assert.deepStrictEqual(data.adSlots,{top:'ad_fixture',bottom:'rotate'});
  assert.strictEqual(data.admins[0].username,'fixtureadmin');
  assert.strictEqual(data.admins[0].passwordHash,fixture.admin.passwordHash);
  assert.strictEqual(data.audit[0].event,'fixture_seeded');
  assert.strictEqual(data.pendingSubmissions[0].submissionId,'pending_fixture');
  console.log('PASS MySQL store initialization, nine EXPLAIN plans, exact ordering');

  data.categories.reverse();
  data.questions.reverse();
  const firstSave = store.save();
  data.categories.unshift({ id: 'cat_runtime_added', name: 'Runtime added' });
  const secondSave = store.save();
  await Promise.all([firstSave, secondSave]);
  const c = await appPool.getConnection();
  try {
    assert.deepStrictEqual(await orderedIds(c, 'categories', 'category_id'), data.categories.map(x => x.id));
    assert.deepStrictEqual(await orderedIds(c, 'question_bank', 'bank_question_id'), data.questions.map(x => x.id));
  } finally { c.release(); }
  assert.deepStrictEqual(await readOrderedIds('categories','category_id'), data.categories.map(x=>x.id), 'inserted category is persisted in requested order');
  data.categories = data.categories.filter(item => item.id !== 'cat_runtime_added');
  data.quizzes.push({ ...data.quizzes[0], id: 'quiz_runtime_added', slug: 'runtime-added', title: 'Runtime added quiz' });
  data.quizzes.reverse();
  await store.save();
  assert.deepStrictEqual(await readOrderedIds('quizzes', 'quiz_id'), ['quiz_runtime_added', 'quiz_fixture']);
  data.quizzes = data.quizzes.filter(item => item.id !== 'quiz_runtime_added');
  await store.save();
  assert.deepStrictEqual(await readOrderedIds('quizzes', 'quiz_id'), ['quiz_fixture']);
  console.log('PASS collision-safe reordering, concurrent in-process saves, insert/delete, empty collections');

  await store.close();
  await store.init();
  data = store.get();
  assert.deepStrictEqual(data.quizzes.map(q => q.id), ['quiz_fixture']);
  for (const c of COLLECTIONS) {
    const expectedBySource = {
      categories: ['cat_test_b','cat_test_a','cat_uncategorized'], questions: fixtureIds.questions,
      adLib: ['ad_fixture','video_fixture'], quizzes: ['quiz_fixture'], board: ['legacy_submission'], pendingSubmissions: ['pending_fixture'],
      admins: ['admin_fixture'], tokens: ['token_fixture','token_expired'], audit: ['source-index-0']
    };
    assert.deepStrictEqual(data[c.source].map((item,index)=>String(c.sourceId(item,index))), expectedBySource[c.source], `${c.source} reload order`);
  }
  assert.strictEqual(data.adLib[0].src, fixture.adPath);
  assert.strictEqual(data.quizzes[0].companyLogo, fixture.logoPath);
  console.log('PASS save and reload all collections; media references retained');

  // Keep recovery-flow coverage offline; never send mail from integration tests.
  require.cache[require.resolve('../mailer')] = { id: require.resolve('../mailer'), filename: require.resolve('../mailer'), loaded: true, exports: async () => {} };
  const { app: serverApp } = require('../server');
  app = serverApp;
  appServer = app.listen(0, '127.0.0.1');
  await new Promise(resolve => appServer.once('listening', resolve));
  const base = `http://127.0.0.1:${appServer.address().port}`;
  let login = await call(base, '/api/admin/login', { method: 'POST', headers: { 'content-type':'application/json' }, body: json({ identifier:'fixtureadmin', password:'Fixture-Password-927!' }) });
  assert.strictEqual(login.response.status, 200);
  const cookie = login.response.headers.get('set-cookie').split(';')[0];
  let me = await call(base, '/api/admin/me', { headers: { cookie } });
  assert.strictEqual(me.response.status, 200);
  const csrf = me.body.csrf;
  const adminHeaders = { cookie, 'x-csrf-token':csrf, origin:base, 'content-type':'application/json' };
  const adminData = await call(base, '/api/admin/data', { headers: { cookie } });
  assert.strictEqual(adminData.response.status, 200);
  const recoveryCheck = await call(base, `/api/admin/recover/check?token=${token}`);
  assert.strictEqual(recoveryCheck.response.status, 200);
  assert.strictEqual(recoveryCheck.body.username, 'fixtureadmin');
  assert.strictEqual((await call(base, `/api/admin/recover/check?token=${'b'.repeat(64)}`)).response.status, 400, 'expired token is rejected');
  const recoveryReset = await call(base, '/api/admin/recover/reset', { method:'POST', headers:{'content-type':'application/json'}, body:json({token,password:'Fixture-Recovered-928!'}) });
  assert.strictEqual(recoveryReset.response.status, 200);
  assert.strictEqual((await call(base, `/api/admin/recover/check?token=${token}`)).response.status, 400);
  login = await call(base, '/api/admin/login', { method:'POST', headers:{'content-type':'application/json'}, body:json({identifier:'fixtureadmin',password:'Fixture-Recovered-928!'}) });
  assert.strictEqual(login.response.status, 200);
  const cookie2=login.response.headers.get('set-cookie').split(';')[0];
  me=await call(base,'/api/admin/me',{headers:{cookie:cookie2}});
  const headers2={cookie:cookie2,'x-csrf-token':me.body.csrf,origin:base,'content-type':'application/json'};
  const forgot = await call(base,'/api/admin/forgot',{method:'POST',headers:{'content-type':'application/json'},body:json({email:'fixture@example.test'})});
  assert.strictEqual(forgot.response.status,200);
  const [newRecoveryTokens]=await appPool.query("SELECT token_id,token_hash,raw_payload FROM auth_tokens WHERE token_type='recover'");
  assert(newRecoveryTokens.length>=1,'forgot flow creates a persisted recovery token');
  assert(newRecoveryTokens.every(row=>!String(row.raw_payload).includes('a'.repeat(64))),'recovery payload stores no raw token secret');
  console.log('PASS admin login, auth session, one-time recovery token/reset');

  const content = await call(base, '/api/quiz?slug=fixture-quiz');
  assert.strictEqual(content.response.status, 200);
  assert.strictEqual(content.body.questions.length, 2);
  const share = await call(base, '/fixture-quiz');
  assert.strictEqual(share.response.status, 200);
  const logo = await call(base, fixture.logoPath);
  const ad = await call(base, fixture.adPath);
  const video = await call(base, fixture.videoPath);
  assert.strictEqual(logo.response.status, 200);
  assert.strictEqual(ad.response.status, 200);
  assert.strictEqual(video.response.status, 200);

  const current = (await call(base,'/api/admin/data',{headers:{cookie:cookie2}})).body;
  current.quizzes[0].questions.reverse();
  current.quizzes[0].questions[0].opts.reverse();
  current.quizzes.push({ ...current.quizzes[0], id:'quiz_created', slug:'quiz-created', title:'Created quiz' });
  let update = await call(base,'/api/admin/data',{method:'PUT',headers:headers2,body:json(current)});
  assert.strictEqual(update.response.status,200);
  const createdShare = await call(base,'/quiz-created');
  assert.strictEqual(createdShare.response.status,200);
  update.body.quizzes = update.body.quizzes.filter(q=>q.id!=='quiz_created');
  const edit = await call(base,'/api/admin/quizzes/quiz_fixture/company-name',{method:'PUT',headers:headers2,body:json({companyName:'Edited company'})});
  assert.strictEqual(edit.response.status,200);
  const editedQuiz = await call(base,'/api/quiz?slug=fixture-quiz');
  assert.deepStrictEqual(editedQuiz.body.questions.map(q=>q.id),fixtureIds.quizQuestions.slice().reverse());
  assert.deepStrictEqual(editedQuiz.body.questions[0].opts.map(o=>o.t),['Wrong 1','Correct 1']);

  const start = await call(base,'/api/start',{method:'POST',headers:{'content-type':'application/json'},body:json({name:'Player',phone:'9876543210',quizId:'quiz_fixture'})});
  assert.strictEqual(start.response.status,200);
  let expectedScore=0;
  for (const question of start.body.questions) {
    const answer=await call(base,'/api/answer',{method:'POST',headers:{'content-type':'application/json'},body:json({playId:start.body.playId,qid:question.id,choice:0})});
    assert.strictEqual(answer.response.status,200);
    if(answer.body.correctIndex===0) expectedScore++;
  }
  const finishBody={playId:start.body.playId,submissionId:start.body.submissionId,quizId:'quiz_fixture'};
  const [finish,duplicateFinish]=await Promise.all([
    call(base,'/api/finish',{method:'POST',headers:{'content-type':'application/json'},body:json(finishBody)}),
    call(base,'/api/finish',{method:'POST',headers:{'content-type':'application/json'},body:json(finishBody)})
  ]);
  assert.strictEqual(finish.response.status,200);
  assert.strictEqual(duplicateFinish.response.status,200);
  assert.strictEqual(duplicateFinish.body.me,finish.body.me,'submission journal lock deduplicates concurrent finish requests');
  assert.strictEqual(finish.body.score,expectedScore);
  assert.strictEqual(finish.body.total,2);
  const result=await call(base,'/api/admin/quizzes/quiz_fixture/results',{headers:{cookie:cookie2}});
  assert.strictEqual(result.response.status,200);
  assert.strictEqual(result.body.participants,1);
  const answerConn=await appPool.getConnection();
  try {
    const [answers]=await answerConn.execute('SELECT quiz_id,question_id,answer_order FROM submission_answers WHERE submission_id = ? ORDER BY answer_order',[finish.body.me]);
    assert.strictEqual(answers.length,2);
    assert(answers.every(row=>row.quiz_id==='quiz_fixture' && fixtureIds.quizQuestions.includes(row.question_id)));
    const [legacyAnswers]=await answerConn.execute('SELECT question_id FROM submission_answers WHERE submission_id = ?',['legacy_submission']);
    assert.strictEqual(legacyAnswers.length,0,'legacy submission without quiz ID remains answer-free');
  } finally { answerConn.release(); }
  const logout=await call(base,'/api/admin/logout',{method:'POST',headers:headers2,body:'{}'});
  assert.strictEqual(logout.response.status,200);
  assert.strictEqual((await call(base,'/api/admin/me',{headers:{cookie:cookie2}})).response.status,401);
  console.log('PASS quiz creation/edit/share, submissions, answer refs, result calculation, media delivery');

  const rollbackBefore = await readOrderedIds('categories','category_id');
  const quizBeforeFailedSave = JSON.stringify(store.get().quizzes[0]);
  const brokenSnapshot = store.get().quizzes[0].questions[0];
  const validBankId = brokenSnapshot.bankId;
  brokenSnapshot.bankId = 'missing_bank_for_rollback';
  const failedSave = store.save();
  brokenSnapshot.bankId = validBankId;
  await assert.rejects(failedSave,/foreign key|constraint/i);
  await store.close();
  await store.init();
  assert.deepStrictEqual(await readOrderedIds('categories','category_id'),rollbackBefore);
  assert.strictEqual(JSON.stringify(store.get().quizzes[0]),quizBeforeFailedSave,'failed save leaves quiz payload and relationships unchanged');
  assert.strictEqual(store.get().quizzes[0].questions[0].bankId,validBankId);
  const rollbackConn=await appPool.getConnection();
  const outcome={};
  await assert.rejects(runDataTransaction(rollbackConn,async()=>{
    await rollbackConn.execute('UPDATE categories SET source_order = 999 WHERE category_id = ?',[rollbackBefore[0]]);
    throw new Error('intentional isolated-test failure');
  },outcome),/intentional isolated-test failure/);
  assert.strictEqual(outcome.databaseCommitStatus,'rolled_back');
  assert.deepStrictEqual(await orderedIds(rollbackConn,'categories','category_id'),rollbackBefore);
  rollbackConn.release();
  console.log('PASS store-save rollback and transaction rollback after intentional isolated-test failures');
}

(async () => {
  let failed;
  try { await run(); }
  catch (error) { failed=error; console.error(error.stack || error); }
  finally {
    if(appServer) await new Promise(resolve=>appServer.close(resolve));
    if(store) await store.close().catch(()=>{});
    if(testSchemaOwned) {
      try {
        const cleanup=await appPool.getConnection();
        try { await cleanup.query('SET FOREIGN_KEY_CHECKS=0'); for(const table of TABLES) await cleanup.query(`DROP TABLE IF EXISTS \`${table}\``); await cleanup.query('SET FOREIGN_KEY_CHECKS=1'); }
        finally { cleanup.release(); }
      } catch(error) { console.error(`Test database cleanup warning: ${error.message}`); failed=failed||error; }
    }
    await appPool.end();
    fs.rmSync(testUploadDir,{recursive:true,force:true});
  }
  if(failed) process.exitCode=1;
  else console.log('MySQL cutover integration suite passed; only friend_quiz_test was used.');
})();
