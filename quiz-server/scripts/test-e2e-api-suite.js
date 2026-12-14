const http = require('http');
const assert = require('assert');
const fs = require('fs');
const store = require('../store');

// Test client-side files
function testHtmlFiles() {
  console.log('1. Checking HTML files for requested structure...');
  const adminHtml = fs.readFileSync('views/admin.html', 'utf8');

  // Verify "Create Random Quiz" button is removed from Questions tab
  assert(!adminHtml.includes('id="openWizardBtn"'), 'Button "Create Random Quiz" (openWizardBtn) must be removed from Questions tab');
  console.log('[PASS] "Create Random Quiz" button removed from Questions tab.');

  // Verify "+ Add question" button is present in Questions tab
  assert(adminHtml.includes('id="addQ"'), '+ Add question button must be present');
  console.log('[PASS] "+ Add question" button present in Questions tab.');

  // Verify "My quizzes" tab exists
  assert(adminHtml.includes('data-t="tQuizzes"'), 'My quizzes tab must be present');
  assert(adminHtml.includes('id="newQuizBtn"'), '+ New quiz button must be present');
  assert(adminHtml.includes('id="newQuizModal"'), 'New quiz modal must be present');
  console.log('[PASS] "My quizzes" tab and "+ New quiz" modal present.');

  // Verify Wizard has edit mode banner and Done Editing button
  assert(adminHtml.includes('id="wizEditModeBanner"'), 'Wizard edit mode banner must be present');
  assert(adminHtml.includes('id="wizDoneEditBtn"'), 'Wizard Done editing button must be present');
  console.log('[PASS] Wizard in-place edit mode controls verified.');

  // Verify index.html has #sList for quiz selection
  const indexHtml = fs.readFileSync('public/index.html', 'utf8');
  assert(indexHtml.includes('id="sList"'), 'Player index.html must have #sList');
  console.log('[PASS] Player index.html verified with #sList.');
}

async function run() {
  testHtmlFiles();

  // Test data store
  const d = store.get();
  assert.strictEqual(d.questions.length, 77, 'Must have 77 questions in bank');
  assert(d.quizzes.length >= 1, 'At least 1 quiz must exist');
  console.log(`[PASS] Store verified with ${d.questions.length} questions in bank and ${d.quizzes.length} quiz(zes).`);

  console.log('\n=========================================');
  console.log('ALL SUITE TESTS PASSED SUCCESSFULLY!');
  console.log('=========================================');
}

run().catch(err => {
  console.error('[FAIL]', err);
  process.exit(1);
});

