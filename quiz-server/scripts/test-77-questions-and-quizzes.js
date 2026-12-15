const assert = require('assert');
const store = require('../store');
const { QUESTIONS_BANK } = require('../bank');

async function runTests() {
  console.log('--- STARTING VERIFICATION TESTS ---');

  // Test 1: Verify 77 Authentic Questions in QUESTIONS_BANK and store.js
  console.log('1. Checking Question Bank count and option images...');
  assert.strictEqual(QUESTIONS_BANK.length, 77, 'QUESTIONS_BANK must contain exactly 77 questions');
  const bankOptImgCount = QUESTIONS_BANK.filter(q => q.opts.some(o => o.img)).length;
  console.log(`[PASS] QUESTIONS_BANK has 77 questions, ${bankOptImgCount} with option images.`);

  const d = store.get();
  assert(Array.isArray(d.questions), 'd.questions must be an array');
  assert.strictEqual(d.questions.length, 77, `d.questions should contain 77 questions, got ${d.questions.length}`);
  const storeOptImgCount = d.questions.filter(q => q.opts.some(o => o.img)).length;
  assert.strictEqual(storeOptImgCount, bankOptImgCount, 'd.questions should preserve all option images');
  console.log(`[PASS] store.get().questions contains ${d.questions.length} questions, ${storeOptImgCount} with option images.`);

  // Test 2: Categories presence
  console.log('2. Checking Categories...');
  assert(Array.isArray(d.categories), 'd.categories must be an array');
  const catNames = d.categories.map(c => c.name);
  ['Friends', 'Trust', 'Couples', 'Family', 'Fun', 'Uncategorized'].forEach(cat => {
    assert(catNames.includes(cat), `Category "${cat}" must be present`);
  });
  console.log(`[PASS] Default categories present: ${catNames.join(', ')}`);

  // Test 3: Multiple quizzes support
  console.log('3. Checking multiple saved quizzes...');
  assert(Array.isArray(d.quizzes), 'd.quizzes must be an array');
  assert(d.quizzes.length >= 1, 'At least one quiz must exist');
  
  // Add a second quiz
  const q2Title = 'Couples Special';
  const q2Slug = store.makeUniqueSlug(q2Title, 'q2_id', d.quizzes);
  const q2 = {
    id: 'q2_id',
    title: q2Title,
    slug: q2Slug,
    num: 15,
    available: true,
    questions: d.questions.slice(0, 15),
    skipped: []
  };
  d.quizzes.push(q2);
  store.save();

  const refreshed = store.get();
  assert.strictEqual(refreshed.quizzes.length, 2, 'Should now have 2 saved quizzes');
  assert.strictEqual(refreshed.quizzes[1].title, 'Couples Special');
  assert.strictEqual(refreshed.quizzes[1].slug, 'couples-special');
  assert.strictEqual(refreshed.questions.length, 77, 'd.questions must remain 77 questions');
  console.log('[PASS] Multiple quizzes saved and verified.');

  // Test 4: Adding a 78th question to the bank
  console.log('4. Testing adding a new question to the Question Bank...');
  const newQ = {
    id: store.uid(),
    categoryId: 'cat_fun',
    category: 'Fun',
    text: 'What is {name}\'s favorite board game?',
    img: '',
    correct: 1,
    opts: [{ t: 'Monopoly', img: '' }, { t: 'Catan', img: '' }, { t: 'Chess', img: '' }, { t: 'Scrabble', img: '' }],
    adId: 'default_top',
    adIds: ['default_top', 'default_bottom']
  };
  refreshed.questions.push(newQ);
  store.save();

  const dAfterAdd = store.get();
  assert.strictEqual(dAfterAdd.questions.length, 78, 'd.questions should now have 78 questions');
  const foundNewQ = dAfterAdd.questions.find(q => q.text.includes('board game'));
  assert(foundNewQ, 'Newly added question must be found in d.questions');
  console.log('[PASS] Added 78th question successfully.');

  // Clean up: reset to authentic 77
  refreshed.questions = refreshed.questions.filter(q => q.id !== newQ.id);
  refreshed.quizzes = refreshed.quizzes.slice(0, 1); // keep primary quiz
  store.save();

  const cleanD = store.get();
  assert.strictEqual(cleanD.questions.length, 77, 'Reset back to authentic 77 questions');
  console.log('[PASS] Question Bank reset back to 77 authentic questions.');

  console.log('\n=========================================');
  console.log('ALL VERIFICATION TESTS PASSED!');
  console.log('=========================================');
}

runTests().catch(err => {
  console.error('[FAIL]', err);
  process.exit(1);
});

