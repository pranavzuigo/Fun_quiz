const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const TEST_PORT = 3197;
process.env.PORT = String(TEST_PORT);
process.env.DATA_FILE = path.join(__dirname, 'test-wizard-data.json');
process.env.UPLOAD_DIR = path.join(__dirname, 'test-wizard-uploads');
process.env.ADMIN_SETUP_CODE = 'wizardcode12345';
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
  console.log('--- STARTING CREATE RANDOM QUIZ & OPTION RANDOMIZATION TESTS ---');

  // 1. Check pool has 70+ questions
  const d = store.get();
  assert(d.questions.length >= 70, `Expected at least 70 questions in pool, got ${d.questions.length}`);
  console.log(`[PASS] Total questions in pool: ${d.questions.length}`);

  // 2. Start session for Player A
  const resA = await req('POST', '/api/start', {}, { name: 'PlayerA' });
  assert.strictEqual(resA.status, 200);
  assert(resA.json.playId, 'PlayId returned for Player A');
  assert.strictEqual(resA.json.questions.length, 20, 'Player A receives exactly 20 questions');
  console.log('[PASS] Player A receives exactly 20 questions');

  // 3. Start session for Player B
  const resB = await req('POST', '/api/start', {}, { name: 'PlayerB' });
  assert.strictEqual(resB.status, 200);
  assert(resB.json.playId, 'PlayId returned for Player B');
  assert.strictEqual(resB.json.questions.length, 20, 'Player B receives exactly 20 questions');

  // 4. Verify options are randomized per entry
  // Across the 20 questions, verify that option order is shuffled between the two sessions
  let shuffledDiffFound = false;
  for (let i = 0; i < 20; i++) {
    const qA = resA.json.questions[i];
    const qB = resB.json.questions[i];
    assert.strictEqual(qA.id, qB.id, `Question ${i + 1} has same question ID`);
    const optsA = qA.opts.map(o => o.t).join('|');
    const optsB = qB.opts.map(o => o.t).join('|');
    if (optsA !== optsB) {
      shuffledDiffFound = true;
      break;
    }
  }
  assert(shuffledDiffFound, 'Option orders should differ between player sessions due to randomization');
  console.log('[PASS] Option orders randomly change for each new player entry');

  // 5. Test scoring with shuffled options
  // Answer question 0 for Player A
  const q0A = resA.json.questions[0];
  // Player A answers option 0
  const ansA0 = await req('POST', '/api/answer', {}, { playId: resA.json.playId, qid: q0A.id, choice: 0 });
  assert.strictEqual(ansA0.status, 200);
  assert(typeof ansA0.json.correctIndex === 'number', 'correctIndex returned for Player A');
  console.log(`[PASS] Player A answered question 0 (server verified against shuffled correctIndex: ${ansA0.json.correctIndex})`);

  // Answer question 0 for Player B with Player B's correct option
  const q0B = resB.json.questions[0];
  // Fetch correct option text by finding what Player A's correct option was
  const origQ0 = d.questions.find(q => q.id === q0A.id);
  const correctOptText = origQ0.opts[origQ0.correct].t;
  const correctIndexForB = q0B.opts.findIndex(o => o.t === correctOptText);
  assert(correctIndexForB >= 0, 'Found correct option in Player B options');

  const ansB0 = await req('POST', '/api/answer', {}, { playId: resB.json.playId, qid: q0B.id, choice: correctIndexForB });
  assert.strictEqual(ansB0.status, 200);
  assert.strictEqual(ansB0.json.correctIndex, correctIndexForB, 'Server correctly identified Player B shuffled correct index');
  console.log('[PASS] Accurate scoring on randomized options for Player B');

  // 6. Verify player skipping is disabled
  const skipRes = await req('POST', '/api/skip', {}, { playId: resA.json.playId, qid: q0A.id });
  assert.strictEqual(skipRes.status, 400);
  console.log('[PASS] Skipping is disabled for players');

  // 7. Verify index.html does NOT contain skipBtn
  const indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  assert(!indexHtml.includes('id="skipBtn"'), 'Player index.html has no skip button');
  console.log('[PASS] Player index.html has no skip button');

  // 8. Verify admin.html has Create Random Quiz button and Wizard modal
  const adminHtml = fs.readFileSync(path.join(__dirname, '../views/admin.html'), 'utf8');
  assert(adminHtml.includes('id="openWizardBtn"'), 'admin.html contains openWizardBtn');
  assert(adminHtml.includes('id="wizardModal"'), 'admin.html contains wizardModal');
  assert(adminHtml.includes('id="wizSkipBtn"'), 'admin.html contains wizard in-place skip button');
  assert(adminHtml.includes('id="wizSaveBtn"'), 'admin.html contains wizard save button');
  console.log('[PASS] Admin panel contains Create Random Quiz button, modal wizard, in-place skip, and save controls');

  // Clean test files
  try { if (fs.existsSync(process.env.DATA_FILE)) fs.unlinkSync(process.env.DATA_FILE); } catch {}
  try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}

  console.log('\n======================================================');
  console.log('ALL RANDOM QUIZ & OPTION RANDOMIZATION TESTS PASSED!');
  console.log('======================================================\n');
  process.exit(0);
}

run().catch(err => {
  console.error('[FAIL]', err);
  process.exit(1);
});

