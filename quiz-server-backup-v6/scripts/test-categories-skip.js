const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const TEST_PORT = 3198;
process.env.PORT = String(TEST_PORT);
process.env.DATA_FILE = path.join(__dirname, 'test-cat-data.json');
process.env.UPLOAD_DIR = path.join(__dirname, 'test-cat-uploads');
process.env.ADMIN_SETUP_CODE = 'catsetup123456';
process.env.COOKIE_SECURE = 'false';

// Clean test files
try { if (fs.existsSync(process.env.DATA_FILE)) fs.unlinkSync(process.env.DATA_FILE); } catch {}
try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}

delete require.cache[require.resolve('../store')];
const store = require('../store');

const testDb = store.get();
testDb.settings = { owner: 'Jay', num: 20, adsOn: true };
store.save();

delete require.cache[require.resolve('../server')];
require('../server');

function req(method, urlPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: urlPath,
      method,
      headers: { ...headers }
    };
    if (body && !Buffer.isBuffer(body) && typeof body === 'object') {
      body = Buffer.from(JSON.stringify(body));
      opts.headers['Content-Type'] = 'application/json';
    } else if (typeof body === 'string') {
      body = Buffer.from(body);
    }
    if (body) opts.headers['Content-Length'] = body.length;

    const r = http.request(opts, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        let json = null;
        try { json = JSON.parse(raw.toString('utf8')); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, raw, json });
      });
    });
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}

async function run() {
  console.log('--- STARTING CATEGORIES & SKIP SUITE TESTS ---');

  // 1. Check questions pool size (between 60 and 80)
  const d = store.get();
  assert(d.questions.length >= 60 && d.questions.length <= 80, `Expected 60-80 questions in pool, got ${d.questions.length}`);
  console.log(`[PASS] Question pool contains ${d.questions.length} questions (between 60 and 80)`);

  // 2. Public quiz delivers maximum 20 questions
  const quizRes = await req('GET', '/api/quiz');
  assert.strictEqual(quizRes.status, 200);
  assert(quizRes.json.questions.length <= 20, `Quiz should have max 20 questions, got ${quizRes.json.questions.length}`);
  console.log(`[PASS] Public quiz delivers ${quizRes.json.questions.length} questions (max 20)`);

  // 3. First question is comfort food and has 8 options with images
  const q0 = quizRes.json.questions[0];
  assert(q0.text.toLowerCase().includes('comfort food'), `Question 1 should be comfort food, got: ${q0.text}`);
  assert.strictEqual(q0.category, 'Family');
  assert.strictEqual(q0.opts.length, 8);
  const optsWithImgs = q0.opts.filter(o => o.img && o.img.startsWith('data:image/svg'));
  assert.strictEqual(optsWithImgs.length, 8, 'All 8 options should have SVG images');
  console.log('[PASS] Question 1 has 8 food options with images matching screenshot');

  // 4. Start play session
  const startRes = await req('POST', '/api/start', {}, { name: 'Player1' });
  assert.strictEqual(startRes.status, 200);
  const playId = startRes.json.playId;
  assert(playId, 'PlayId returned');
  console.log('[PASS] Player started quiz');

  // 5. Test Skip question in-place (without advancing counter)
  const skipRes = await req('POST', '/api/skip', {}, { playId, qid: q0.id });
  assert.strictEqual(skipRes.status, 200);
  assert.strictEqual(skipRes.json.ok, true);
  assert(skipRes.json.question, 'Replacement question returned');
  assert.notStrictEqual(skipRes.json.question.id, q0.id, 'Question swapped to a different question');
  console.log(`[PASS] In-place question skip succeeded (swapped "${q0.text}" -> "${skipRes.json.question.text}")`);

  // 6. Test Category-filtered skip
  const catSkipRes = await req('POST', '/api/skip', {}, { playId, qid: skipRes.json.question.id, category: 'Couples' });
  assert.strictEqual(catSkipRes.status, 200);
  assert.strictEqual(catSkipRes.json.ok, true);
  assert.strictEqual(catSkipRes.json.question.category, 'Couples', 'Replacement question is in Couples category');
  console.log(`[PASS] Category-specific question switch succeeded (switched to category: ${catSkipRes.json.question.category})`);

  // 7. Verify UI files have circular logo and branding
  const indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  assert(indexHtml.includes('cat-bar') && indexHtml.includes('skip-btn'), 'index.html contains category bar and skip button');
  assert(indexHtml.includes('zuigo-logo-circle'), 'index.html contains zuigo-logo-circle');
  assert(indexHtml.includes('Design &amp; Developed by ZuiGO'), 'index.html contains branding');
  console.log('[PASS] index.html contains category tabs, skip button, and circular ZuiGO branding');

  const adminHtml = fs.readFileSync(path.join(__dirname, '../views/admin.html'), 'utf8');
  assert(adminHtml.includes('zuigo-logo-circle'), 'admin.html contains zuigo-logo-circle');
  assert(adminHtml.includes('q-cat-btn'), 'admin.html contains category filter');
  console.log('[PASS] admin.html contains circular ZuiGO branding and category filter');

  const authHtml = fs.readFileSync(path.join(__dirname, '../views/auth.html'), 'utf8');
  assert(authHtml.includes('zuigo-logo-circle'), 'auth.html contains zuigo-logo-circle');
  console.log('[PASS] auth.html contains circular ZuiGO branding');

  // Clean test files
  try { if (fs.existsSync(process.env.DATA_FILE)) fs.unlinkSync(process.env.DATA_FILE); } catch {}
  try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}

  console.log('\n========================================');
  console.log('ALL CATEGORY & SKIP TESTS PASSED!');
  console.log('========================================\n');
  process.exit(0);
}

run().catch(err => {
  console.error('[FAIL]', err);
  process.exit(1);
});
