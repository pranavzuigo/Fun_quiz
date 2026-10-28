const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const TEST_PORT = 3196;
process.env.PORT = String(TEST_PORT);
process.env.DATA_FILE = path.join(__dirname, 'test-save-data.json');
process.env.UPLOAD_DIR = path.join(__dirname, 'test-save-uploads');
process.env.ADMIN_SETUP_CODE = 'savecode123456';
process.env.COOKIE_SECURE = 'false';

// Clean test files
try { if (fs.existsSync(process.env.DATA_FILE)) fs.unlinkSync(process.env.DATA_FILE); } catch {}
try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}

delete require.cache[require.resolve('../store')];
const store = require('../store');
const bcrypt = require('bcryptjs');

const testDb = store.get();
testDb.settings = { owner: 'InitialOwner', num: 10, adsOn: true };
testDb.admins = [{
  id: 'admin1',
  username: 'adminuser',
  email: 'admin@example.com',
  passwordHash: bcrypt.hashSync('testpass1234', 10),
  role: 'admin',
  status: 'active',
  createdAt: new Date().toISOString()
}];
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
  console.log('--- TESTING SAVE CHANGES BUTTON AND SETTINGS API ---');

  // 1. Login
  const loginRes = await req('POST', '/api/admin/login', {}, { identifier: 'adminuser', password: 'testpass1234' });
  assert.strictEqual(loginRes.status, 200, 'Login failed');
  const setCookie = loginRes.headers['set-cookie'][0];
  const cookie = setCookie.split(';')[0];
  console.log('[PASS] Logged in successfully');

  // 2. Get CSRF token
  const meRes = await req('GET', '/api/admin/me', { Cookie: cookie });
  assert.strictEqual(meRes.status, 200);
  const csrf = meRes.json.csrf;
  assert(csrf, 'CSRF token missing');
  console.log('[PASS] Received CSRF token');

  // 3. Fetch admin data
  const dataRes = await req('GET', '/api/admin/data', { Cookie: cookie });
  assert.strictEqual(dataRes.status, 200);
  const D = dataRes.json;
  assert.strictEqual(D.settings.owner, 'InitialOwner');
  assert.strictEqual(D.settings.num, 10);
  console.log('[PASS] GET /api/admin/data returned initial settings');

  // 4. Update Settings: change owner to "Prashant" and num to 15
  D.settings.owner = 'Prashant';
  D.settings.num = 15;

  const saveRes = await req('PUT', '/api/admin/data', {
    'Cookie': cookie,
    'X-CSRF-Token': csrf
  }, {
    settings: D.settings,
    questions: D.questions,
    adLib: D.adLib,
    adSlots: D.adSlots
  });

  assert.strictEqual(saveRes.status, 200, 'PUT /api/admin/data failed');
  assert.strictEqual(saveRes.json.ok, true, 'Save response ok');
  assert.strictEqual(saveRes.json.settings.owner, 'Prashant', 'Returned owner is Prashant');
  assert.strictEqual(saveRes.json.settings.num, 15, 'Returned num is 15');
  console.log('[PASS] PUT /api/admin/data saved settings successfully');

  // 5. Verify file on disk (data.json) was actually updated atomically
  const diskRaw = JSON.parse(fs.readFileSync(process.env.DATA_FILE, 'utf8'));
  assert.strictEqual(diskRaw.settings.owner, 'Prashant', 'data.json on disk updated owner');
  assert.strictEqual(diskRaw.settings.num, 15, 'data.json on disk updated num');
  console.log('[PASS] data.json on disk contains updated settings');

  // 6. Verify public quiz reflects the updated settings immediately
  const publicQuiz = await req('GET', '/api/quiz');
  assert.strictEqual(publicQuiz.status, 200);
  assert.strictEqual(publicQuiz.json.owner, 'Prashant', 'Public quiz has new owner');
  assert.strictEqual(publicQuiz.json.questions.length, 15, 'Public quiz delivers 15 questions');
  console.log('[PASS] Public quiz immediately reflects new settings (owner Prashant, 15 questions)');

  // 7. Verify edge case: sNum capped at MAX_QUIZ_NUM (20)
  D.settings.num = 999;
  const saveCapped = await req('PUT', '/api/admin/data', {
    'Cookie': cookie,
    'X-CSRF-Token': csrf
  }, {
    settings: D.settings,
    questions: D.questions,
    adLib: D.adLib,
    adSlots: D.adSlots
  });
  assert.strictEqual(saveCapped.status, 200);
  assert.strictEqual(saveCapped.json.settings.num, 20, 'sNum properly capped at max 20');
  console.log('[PASS] Number of questions is properly bounded at 20');

  // Clean test files
  try { if (fs.existsSync(process.env.DATA_FILE)) fs.unlinkSync(process.env.DATA_FILE); } catch {}
  try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}

  console.log('\n========================================');
  console.log('ALL SETTINGS & SAVE BUTTON TESTS PASSED!');
  console.log('========================================\n');
  process.exit(0);
}

run().catch(err => {
  console.error('[FAIL]', err);
  process.exit(1);
});

