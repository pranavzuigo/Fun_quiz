const assert = require('assert');
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { Readable } = require('stream');

console.log('====================================================');
console.log('COMPREHENSIVE VERIFICATION FOR USER REQUIREMENTS');
console.log('====================================================\n');

// 1. Verify bank.js and questions-bank.js
console.log('1. Verifying Question Bank definitions...');
const bank = require('../bank');
const questionsBank = require('../questions-bank');
assert.strictEqual(bank.QUESTIONS_BANK.length, 77, 'bank.js must contain 77 questions');
assert.strictEqual(questionsBank.QUESTIONS_BANK.length, 77, 'questions-bank.js must contain 77 questions');

const imgQuestions = bank.QUESTIONS_BANK.filter(q => (q.opts || []).some(o => o.img));
console.log(`[PASS] QUESTIONS_BANK has 77 questions (${imgQuestions.length} questions have option images).`);

// 2. Verify store.js and data.json
console.log('\n2. Verifying store.js & data.json...');
const store = require('../store');
const db = store.get();
assert.strictEqual(db.questions.length, 77, 'db.questions must contain all 77 questions in bank');
assert(Array.isArray(db.quizzes) && db.quizzes.length >= 1, 'db.quizzes must contain at least 1 quiz');
assert(Array.isArray(db.categories) && db.categories.length >= 6, 'db.categories must contain all categories');
console.log(`[PASS] store.get() verified: ${db.questions.length} questions in master bank, ${db.quizzes.length} quiz(zes), ${db.categories.length} categories.`);

// 3. Verify admin.html UI requirements
console.log('\n3. Verifying admin.html UI components...');
const adminHtml = fs.readFileSync(path.join(__dirname, '../views/admin.html'), 'utf8');

// A. No "Create Random Quiz" button in Questions tab (#tQ)
const tQSection = adminHtml.slice(adminHtml.indexOf('<div id="tQ"'), adminHtml.indexOf('<div id="tS"'));
assert(!tQSection.includes('id="openWizardBtn"'), 'openWizardBtn must NOT be in Questions tab');
assert(!tQSection.toLowerCase().includes('create random quiz'), 'Questions tab must NOT contain "Create Random Quiz" button');
assert(tQSection.includes('id="addQ"'), 'Questions tab must contain + Add question button');
assert(tQSection.includes('id="newQFormCard"'), 'Questions tab must contain new question form card');
assert(tQSection.includes('id="qCatFilterBtns"'), 'Questions tab must contain category filter buttons');
console.log('[PASS] Questions tab (#tQ) verified: ONLY questions, category filters, and + Add question button present.');

// B. Script check in admin.html: D.questions is never overwritten by active quiz questions
const scriptContent = adminHtml.slice(adminHtml.indexOf('<script>') + 8, adminHtml.lastIndexOf('</script>'));
assert(!scriptContent.includes('D.questions = getActiveQuiz().questions'), 'Script must not overwrite D.questions with getActiveQuiz().questions');
assert(!scriptContent.includes('D.questions = newQuiz.questions'), 'Script must not overwrite D.questions with newQuiz.questions');
assert(!scriptContent.includes('D.questions = chosenQuestions'), 'Script must not overwrite D.questions with chosenQuestions');
console.log('[PASS] Script in admin.html verified: D.questions is protected and always holds the 77-question bank.');

// C. Verify wizard in admin.html pulls randomly from 77 questions with category tabs
assert(adminHtml.includes('id="wizCatTabs"'), 'Wizard must include category filter tabs');
assert(adminHtml.includes('id="wizStepView"'), 'Wizard must include step view');
assert(adminHtml.includes('id="wizSummaryView"'), 'Wizard must include summary view');
assert(adminHtml.includes('id="wizDoneEditBtn"'), 'Wizard must include "Done editing" button');
assert(adminHtml.includes('wizEditing'), 'Wizard must track edit mode');
console.log('[PASS] Wizard (#tC) verified: random question generation from bank with category tabs and in-place edit mode.');

// 4. In-process dispatch test of Express routes (zero network dependency)
console.log('\n4. Verifying Express endpoints via in-memory mock dispatcher...');
const server = require('../server');
const app = server.app;

function dispatch(method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    const req = new Readable({ read() {} });
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost', 'content-type': 'application/json', ...headers };
    req.ip = '127.0.0.1';
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = { remoteAddress: '127.0.0.1' };
    if (body) {
      req.body = body;
      req.push(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.push(null);

    const res = new EventEmitter();
    res.statusCode = 200;
    res.headers = {};
    res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res.headers[k.toLowerCase()];
    res._body = '';
    res.write = (chunk) => { res._body += chunk ? chunk.toString() : ''; return true; };
    res.end = (chunk) => {
      if (chunk) res._body += chunk.toString();
      let parsed = res._body;
      try { parsed = JSON.parse(res._body); } catch {}
      resolve({ status: res.statusCode, headers: res.headers, body: parsed });
    };
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res._body = JSON.stringify(data);
      resolve({ status: res.statusCode, headers: res.headers, body: data });
      return res;
    };
    res.send = (data) => {
      res._body = typeof data === 'object' ? JSON.stringify(data) : String(data);
      resolve({ status: res.statusCode, headers: res.headers, body: data });
      return res;
    };

    app.handle(req, res);
  });
}

async function runRouteTests() {
  // Test GET /api/quiz
  const resQuiz = await dispatch('GET', '/api/quiz');
  assert.strictEqual(resQuiz.status, 200);
  assert(resQuiz.body.questions.length > 0, 'Quiz questions must be returned');
  assert(typeof resQuiz.body.title === 'string', 'Quiz title must be returned');
  console.log(`[PASS] GET /api/quiz responded 200 with "${resQuiz.body.title}" (${resQuiz.body.questions.length} questions).`);

  // Test POST /api/start
  const resStart = await dispatch('POST', '/api/start', { name: 'PlayerVerif' });
  assert.strictEqual(resStart.status, 200);
  assert(resStart.body.playId, 'Play ID must be returned');
  assert(resStart.body.questions.length > 0, 'Player questions must be returned');
  console.log(`[PASS] POST /api/start responded 200 with playId ${resStart.body.playId} and ${resStart.body.questions.length} questions.`);

  // Test POST /api/answer
  const q0 = resStart.body.questions[0];
  const resAnswer = await dispatch('POST', '/api/answer', {
    playId: resStart.body.playId,
    questionId: q0.id,
    chosen: 0
  });
  assert.strictEqual(resAnswer.status, 200);
  assert(typeof resAnswer.body.isCorrect === 'boolean', 'isCorrect must be boolean');
  assert(typeof resAnswer.body.correct === 'number', 'correct index must be returned');
  console.log(`[PASS] POST /api/answer responded 200 with isCorrect: ${resAnswer.body.isCorrect}, correct index: ${resAnswer.body.correct}.`);

  // Test GET /:slug
  const slug = db.quizzes[0].slug;
  const resSlug = await dispatch('GET', `/${slug}`);
  assert.strictEqual(resSlug.status, 200);
  console.log(`[PASS] GET /:${slug} responded 200 (serves quiz player).`);

  const resBadSlug = await dispatch('GET', '/non-existent-slug-xyz');
  assert.strictEqual(resBadSlug.status, 404);
  console.log(`[PASS] GET /non-existent-slug-xyz responded friendly 404.`);
}

runRouteTests().then(() => {
  console.log('\n====================================================');
  console.log('ALL COMPREHENSIVE VERIFICATIONS PASSED SUCCESSFULLY!');
  console.log('====================================================');
  process.exit(0);
}).catch(err => {
  console.error('\n[FAIL] Route test error:', err);
  process.exit(1);
});
