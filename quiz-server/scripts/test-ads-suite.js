const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Set test environment
process.env.NODE_ENV = 'test'; // Use isolated temporary data and upload paths.
process.env.LISTEN = 'true';
const TEST_PORT = 3199;
process.env.PORT = String(TEST_PORT);
process.env.DATA_FILE = path.join(__dirname, '.tmp-ads-suite-data.json');
process.env.UPLOAD_DIR = path.join(__dirname, '.tmp-ads-suite-uploads');
process.env.ADMIN_SETUP_CODE = 'testsetupcode123';
process.env.COOKIE_SECURE = 'false';
process.env.MAX_VIDEO_MB = '25';

// Clean test directories if leftover
try { if (fs.existsSync(process.env.DATA_FILE)) fs.unlinkSync(process.env.DATA_FILE); } catch {}
try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}

// Start server
delete require.cache[require.resolve('../store')];
const store = require('../store');

// Populate test data with admin and questions
const bcrypt = require('bcryptjs');
const testDb = store.get();
testDb.settings = { owner: 'Tester', num: 3, adsOn: true };
testDb.admins = [{
  id: 'admin1',
  username: 'adminuser',
  email: 'admin@example.com',
  passwordHash: bcrypt.hashSync('correctpassword123', 10),
  role: 'admin',
  status: 'active',
  createdAt: new Date().toISOString()
}];
const testQuestions = [
  { id: 'a111111111', bankId: '', categoryId: 'cat_friends', category: 'Friends', text: 'Q1', img: '', correct: 0, opts: [{ t: 'A', img: '' }, { t: 'B', img: '' }], adId: '' },
  { id: 'a222222222', bankId: '', categoryId: 'cat_friends', category: 'Friends', text: 'Q2', img: '', correct: 1, opts: [{ t: 'A', img: '' }, { t: 'B', img: '' }], adId: '' },
  { id: 'a333333333', bankId: '', categoryId: 'cat_friends', category: 'Friends', text: 'Q3', img: '', correct: 0, opts: [{ t: 'A', img: '' }, { t: 'B', img: '' }], adId: '' }
];
testDb.questions = testQuestions;
testDb.quizzes = [{ id:'testquiz', title:'Test quiz', slug:'test-quiz', num:3, available:true, questions:testQuestions.map(q=>({...q})), skipped:[], companyName:'', companyLogo:'', adSlots:{top:'inherit',bottom:'inherit'} }];
store.save();

// Now require server to start listening
delete require.cache[require.resolve('../server')];
require('../server');

// Helper to make HTTP requests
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

// Sample binary file generators with valid magic bytes
function makeSamplePng() {
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG signature
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, // IHDR
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89
  ]);
}
function makeSampleJpg() {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00
  ]);
}
function makeSampleGif() {
  return Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;', 'binary');
}
function makeSampleBmp() {
  const b = Buffer.alloc(14);
  b[0] = 0x42; b[1] = 0x4d; // BM
  b.writeUInt32LE(14, 2);
  return b;
}
function makeSampleWebp() {
  const b = Buffer.alloc(16);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(8, 4);
  b.write('WEBP', 8, 'ascii');
  b.write('VP8 ', 12, 'ascii');
  return b;
}
function makeSampleAvif() {
  const b = Buffer.alloc(16);
  b.writeUInt32BE(16, 0);
  b.write('ftyp', 4, 'ascii');
  b.write('avif', 8, 'ascii');
  return b;
}
function makeSampleMp4() {
  const b = Buffer.alloc(16);
  b.writeUInt32BE(16, 0);
  b.write('ftyp', 4, 'ascii');
  b.write('isom', 8, 'ascii');
  b.writeUInt32BE(512, 12);
  return b;
}
function makeSampleMov() {
  const b = Buffer.alloc(16);
  b.writeUInt32BE(16, 0);
  b.write('moov', 4, 'ascii');
  return b;
}
function makeSampleWebm() {
  const head = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
  const rest = Buffer.from('.....webm.....');
  return Buffer.concat([head, rest]);
}
function makeSampleOgg() {
  const b = Buffer.alloc(16);
  b.write('OggS', 0, 'ascii');
  return b;
}

async function runTests() {
  console.log('--- STARTING AD V2 SUITE TESTS ---');
  let passed = 0, failed = 0;
  function assert(cond, msg) {
    if (cond) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
      failed++;
    }
  }

  // 1. Admin Login & Session
  const loginRes = await req('POST', '/api/admin/login', {}, { identifier: 'adminuser', password: 'correctpassword123' });
  assert(loginRes.status === 200 && loginRes.json.ok, 'Admin login succeeded');
  const cookieHeader = loginRes.headers['set-cookie'] ? loginRes.headers['set-cookie'][0].split(';')[0] : '';
  assert(cookieHeader.startsWith('fq_sid='), 'Session cookie returned');

  // Get CSRF
  const meRes = await req('GET', '/api/admin/me', { Cookie: cookieHeader });
  assert(meRes.status === 200 && meRes.json.csrf, 'Admin me returned CSRF token');
  const csrf = meRes.json.csrf;
  const adminHeaders = { Cookie: cookieHeader, 'X-CSRF-Token': csrf };

  // 2. Auth & CSRF protection
  const noAuthUpload = await req('POST', '/api/admin/ads/upload', { 'Content-Type': 'image/png' }, makeSamplePng());
  assert(noAuthUpload.status === 401, 'Upload without login rejected with 401');

  const noCsrfUpload = await req('POST', '/api/admin/ads/upload', { Cookie: cookieHeader, 'Content-Type': 'image/png' }, makeSamplePng());
  assert(noCsrfUpload.status === 403, 'Upload without CSRF rejected with 403');

  // 3. Upload all supported image & video types (PNG, JPG, WEBP, GIF, BMP, AVIF, MP4, MOV, WEBM, OGG)
  const uploads = [
    { name: 'PNG Image', mime: 'image/png', buf: makeSamplePng(), expectedType: 'image' },
    { name: 'JPEG Image', mime: 'image/jpeg', buf: makeSampleJpg(), expectedType: 'image' },
    { name: 'WEBP Image', mime: 'image/webp', buf: makeSampleWebp(), expectedType: 'image' },
    { name: 'GIF Image', mime: 'image/gif', buf: makeSampleGif(), expectedType: 'image' },
    { name: 'BMP Image', mime: 'image/bmp', buf: makeSampleBmp(), expectedType: 'image' },
    { name: 'AVIF Image', mime: 'image/avif', buf: makeSampleAvif(), expectedType: 'image' },
    { name: 'MP4 Video', mime: 'video/mp4', buf: makeSampleMp4(), expectedType: 'video' },
    { name: 'MOV Video', mime: 'video/quicktime', buf: makeSampleMov(), expectedType: 'video' },
    { name: 'WEBM Video', mime: 'video/webm', buf: makeSampleWebm(), expectedType: 'video' },
    { name: 'OGG Video', mime: 'video/ogg', buf: makeSampleOgg(), expectedType: 'video' }
  ];

  const uploadedAds = [];
  for (const item of uploads) {
    const upRes = await req('POST', `/api/admin/ads/upload?name=${encodeURIComponent(item.name)}`,
      { ...adminHeaders, 'Content-Type': item.mime }, item.buf);
    assert(upRes.status === 200 && upRes.json.ok, `Uploaded ${item.name} successfully (status 200)`);
    assert(upRes.json.ad && upRes.json.ad.type === item.expectedType, `${item.name} has type ${item.expectedType}`);
    assert(upRes.json.ad && upRes.json.ad.name === item.name, `${item.name} preserved custom name`);
    uploadedAds.push(upRes.json.ad);
  }

  // 4. File with empty MIME type / no extension (e.g. pasted screenshot)
  const emptyMimeUpload = await req('POST', '/api/admin/ads/upload?name=clipboard_screenshot',
    { ...adminHeaders }, makeSamplePng());
  assert(emptyMimeUpload.status === 200 && emptyMimeUpload.json.ok, 'Image with empty MIME type / no extension uploaded via magic bytes');

  // 5. Reject invalid files & magic bytes spoofing
  const fakePng = await req('POST', '/api/admin/ads/upload?name=fake.png',
    { ...adminHeaders, 'Content-Type': 'image/png' }, Buffer.from('Not a real png file content at all'));
  assert(fakePng.status === 400 && fakePng.json.error.includes('Unsupported file type'), 'Fake .png rejected via magic bytes');

  const pdfFile = await req('POST', '/api/admin/ads/upload?name=document.pdf',
    { ...adminHeaders, 'Content-Type': 'application/pdf' }, Buffer.from('%PDF-1.4 Fake PDF body here'));
  assert(pdfFile.status === 400, 'PDF upload rejected');

  const svgFile = await req('POST', '/api/admin/ads/upload?name=vector.svg',
    { ...adminHeaders, 'Content-Type': 'image/svg+xml' }, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
  assert(svgFile.status === 400, 'SVG upload rejected');

  const mimeMismatch = await req('POST', '/api/admin/ads/upload?name=mismatch',
    { ...adminHeaders, 'Content-Type': 'video/mp4' }, makeSamplePng());
  assert(mimeMismatch.status === 400 && mimeMismatch.json.error.includes('Content-Type'), 'Mismatched declared video vs detected image rejected');

  // 6. Oversized file stream abort and cleanup
  const oversizedVideo = Buffer.concat([makeSampleMp4(), Buffer.alloc(32 * 1024 * 1024)]);
  const overRes = await req('POST', '/api/admin/ads/upload?name=bigvideo',
    { ...adminHeaders, 'Content-Type': 'video/mp4' }, oversizedVideo);
  assert(overRes.status === 400 && overRes.json.error.includes('maximum'), 'Oversized file rejected by stream size cap');

  // Ensure no tmp- file was left on disk
  const filesOnDisk = fs.readdirSync(process.env.UPLOAD_DIR);
  assert(!filesOnDisk.some(f => f.startsWith('tmp-')), 'No partial temp files left on disk after rejection');

  // 7. Check serving uploaded files with security headers
  const sampleAd = uploadedAds[0];
  const fileFetch = await req('GET', sampleAd.src);
  assert(fileFetch.status === 200, `Fetched uploaded file directly from ${sampleAd.src}`);
  assert(fileFetch.headers['x-content-type-options'] === 'nosniff', 'Headers contain nosniff');
  assert(fileFetch.headers['content-security-policy'].includes("default-src 'none'"), 'Headers contain locked-down CSP');

  // Path traversal test
  const traversal = await req('GET', '/uploads/..%2f..%2fpackage.json');
  assert(traversal.status === 403 || traversal.status === 400 || traversal.status === 404, `Path traversal blocked (status ${traversal.status})`);

  // 8. PUT /api/admin/data: saving slots, names, links, per-question adId with 'none'
  const testData = (await req('GET', '/api/admin/data', adminHeaders)).json;
  testData.adSlots = { top: uploadedAds[0].id, bottom: 'rotate' };
  testData.questions.find(q => q.id === 'a111111111').adId = uploadedAds[6].id; // MP4 video ad on question 1
  testData.questions.find(q => q.id === 'a222222222').adId = 'none';            // No ad on question 2
  testData.questions.find(q => q.id === 'a333333333').adId = 'rotate';          // Rotate on question 3
  testData.quizzes[0].questions = ['a111111111','a222222222','a333333333'].map(id => testData.questions.find(q => q.id === id));
  testData.adLib[0].name = 'Renamed Banner';
  testData.adLib[0].link = 'https://example.com/promo';
  testData.adLib[1].link = 'javascript:alert("hacked")'; // dangerous link, should be dropped

  const putRes = await req('PUT', '/api/admin/data', adminHeaders, testData);
  assert(putRes.status === 200 && putRes.json.ok, 'PUT /api/admin/data saved successfully');

  // Verify saved values
  const refreshed = (await req('GET', '/api/admin/data', adminHeaders)).json;
  assert(refreshed.adSlots.top === uploadedAds[0].id, 'Top slot saved ad ID');
  assert(refreshed.adSlots.bottom === 'rotate', 'Bottom slot saved rotate');
  assert(refreshed.questions.find(q => q.id === 'a111111111').adId === uploadedAds[6].id, 'Question 1 saved video ad ID');
  assert(refreshed.questions.find(q => q.id === 'a222222222').adId === 'none', 'Question 2 saved "none" (No ad)');
  assert(refreshed.questions.find(q => q.id === 'a333333333').adId === 'rotate', 'Question 3 saved rotate');
  assert(refreshed.adLib[0].name === 'Renamed Banner', 'Ad name updated');
  assert(refreshed.adLib[0].link === 'https://example.com/promo', 'Valid click-through link saved');
  assert(refreshed.adLib[1].link === '', 'Dangerous javascript: link was sanitized to empty string');

  // 9. Public API /api/quiz checks
  const publicQuiz = (await req('GET', '/api/quiz')).json;
  assert(publicQuiz.adsOn === true, 'Public quiz reports adsOn true');
  assert(Array.isArray(publicQuiz.adLib) && publicQuiz.adLib.length >= 10, 'Public quiz includes adLib array');
  assert(publicQuiz.questions[0].adId === uploadedAds[6].id, 'Public question 1 has adId');
  assert(publicQuiz.questions[1].adId === 'none', 'Public question 2 has adId "none"');
  assert(publicQuiz.questions[0].correct === undefined, 'Public questions DO NOT include correct answer');
  assert(publicQuiz.admins === undefined && publicQuiz.tokens === undefined, 'No admin credentials leaked in public quiz');

  // 10. Player End-to-end quiz flow test
  const startRes = (await req('POST', '/api/start', {}, { name: 'PlayerOne', phone: '9876543210', quizId: publicQuiz.quizId })).json;
  assert(startRes.playId, 'Player started quiz and received playId');

  const quizQids = publicQuiz.questions.map(q => q.id);

  // Answer question 1 (correct choice for 'A')
  const q0Correct = startRes.questions ? startRes.questions[0].opts.findIndex(o => o.t === 'A') : 0;
  const a1 = (await req('POST', '/api/answer', {}, { playId: startRes.playId, qid: quizQids[0], choice: q0Correct })).json;
  assert(a1.correctIndex === q0Correct, 'Question 1 answered correctly');

  // Answer question 2 (wrong choice, correct is 'B')
  const q1Correct = startRes.questions ? startRes.questions[1].opts.findIndex(o => o.t === 'B') : 1;
  const q1Wrong = q1Correct === 0 ? 1 : 0;
  const a2 = (await req('POST', '/api/answer', {}, { playId: startRes.playId, qid: quizQids[1], choice: q1Wrong })).json;
  assert(a2.correctIndex === q1Correct, 'Question 2 answered (revealed correct answer)');

  // Answer question 3 (correct choice for 'A')
  const q2Correct = startRes.questions ? startRes.questions[2].opts.findIndex(o => o.t === 'A') : 0;
  const a3 = (await req('POST', '/api/answer', {}, { playId: startRes.playId, qid: quizQids[2], choice: q2Correct })).json;
  assert(a3.correctIndex === q2Correct, 'Question 3 answered');

  // Finish quiz
  const finishRes = (await req('POST', '/api/finish', {}, { playId: startRes.playId, quizId: publicQuiz.quizId, submissionId: startRes.submissionId })).json;
  assert(finishRes.score === 2 && finishRes.total === 3, 'Quiz finished with correct score 2/3');
  assert(finishRes.board.some(b => b.n === 'PlayerOne'), 'Player appeared on Friendboard');

  // 11. Deleting an ad: cleans file on disk and resets slots & questions
  const adToDelete = uploadedAds[0];
  const diskPath = path.join(process.env.UPLOAD_DIR, path.basename(adToDelete.src));
  assert(fs.existsSync(diskPath), 'Ad file exists on disk before delete');

  const delRes = await req('DELETE', `/api/admin/ads/${adToDelete.id}`, adminHeaders);
  assert(delRes.status === 200 && delRes.json.ok, 'Ad deleted via DELETE /api/admin/ads/:id');
  assert(!fs.existsSync(diskPath), 'Ad file was removed from disk');

  const afterDel = (await req('GET', '/api/admin/data', adminHeaders)).json;
  assert(!afterDel.adLib.some(a => a.id === adToDelete.id), 'Ad removed from adLib');
  assert(afterDel.adSlots.top === '', 'Top slot using deleted ad was reset to None ("")');

  // 12. Turning off ads
  testData.settings.adsOn = false;
  await req('PUT', '/api/admin/data', adminHeaders, testData);
  const quizOff = (await req('GET', '/api/quiz')).json;
  assert(quizOff.adsOn === false, 'Quiz adsOn is false');
  assert(quizOff.adLib.length === 0, 'When ads are off, public adLib is empty');
  assert(quizOff.adSlots.top === '' && quizOff.adSlots.bottom === '', 'When ads are off, adSlots are empty');

  // 13. Multiple ads per question and "Default bottom banner"
  testData.settings.adsOn = true;
  testData.questions.find(q => q.id === 'a111111111').adIds = [uploadedAds[1].id, uploadedAds[2].id]; // 2 ads on Q1!
  testData.questions.find(q => q.id === 'a222222222').adIds = ['default_bottom', 'default_top'];       // Default bottom banner on Q2!
  testData.questions.find(q => q.id === 'a333333333').adIds = ['default_top', uploadedAds[3].id];      // Top default + specific bottom ad
  testData.questions.find(q => q.id === 'a111111111').adId = uploadedAds[1].id;
  testData.questions.find(q => q.id === 'a222222222').adId = 'default_bottom';
  testData.questions.find(q => q.id === 'a333333333').adId = 'default_top';
  testData.quizzes[0].questions = ['a111111111','a222222222','a333333333'].map(id => testData.questions.find(q => q.id === id));
  const multiSave = await req('PUT', '/api/admin/data', adminHeaders, testData);
  assert(multiSave.status === 200, 'Saved multiple ads per question');

  const multiData = (await req('GET', '/api/admin/data', adminHeaders)).json;
  assert(Array.isArray(multiData.questions.find(q => q.id === 'a111111111').adIds) && multiData.questions.find(q => q.id === 'a111111111').adIds.length === 2, 'Question 1 has 2 adIds');
  assert(multiData.questions.find(q => q.id === 'a111111111').adIds[0] === uploadedAds[1].id, 'Question 1 top ad is ad 1');
  assert(multiData.questions.find(q => q.id === 'a111111111').adIds[1] === uploadedAds[2].id, 'Question 1 bottom ad is ad 2');
  assert(multiData.questions.find(q => q.id === 'a222222222').adIds[0] === 'default_bottom', 'Question 2 has default_bottom banner');
  assert(multiData.questions.find(q => q.id === 'a222222222').adIds[1] === 'default_top', 'Question 2 has default_top banner');

  const multiQuiz = (await req('GET', '/api/quiz')).json;
  assert(Array.isArray(multiQuiz.questions[0].adIds) && multiQuiz.questions[0].adIds.length === 2, 'Public quiz delivers multiple adIds for question');
  assert(multiQuiz.questions[1].adIds[0] === 'default_bottom', 'Public quiz question 1 has default_bottom');

  console.log(`\n========================================`);
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log(`========================================\n`);

  // Cleanup test files
  try { if (fs.existsSync(process.env.DATA_FILE)) fs.unlinkSync(process.env.DATA_FILE); } catch {}
  try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}

  process.exit(failed > 0 ? 1 : 0);
}

// Give server time to listen
setTimeout(() => {
  runTests().catch(e => {
    console.error('Test run failed with error:', e);
    process.exit(1);
  });
}, 800);
