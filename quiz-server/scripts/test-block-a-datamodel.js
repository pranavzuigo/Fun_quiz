const assert = require('assert');
const store = require('../store');

function testBlockA() {
  console.log('--- TESTING BLOCK (a): DATA MODEL, MIGRATION, SLUGS, VALIDATION ---');

  // 1. Test slugify and makeUniqueSlug
  console.log('Testing slug generation...');
  assert.strictEqual(store.slugify('Friends Edition!'), 'friends-edition');
  assert.strictEqual(store.slugify('Hello   World'), 'hello-world');
  assert.strictEqual(store.slugify('admin'), 'admin-quiz', 'Reserved slug "admin" must be prefixed/suffixed');
  assert.strictEqual(store.slugify('api'), 'api-quiz');
  assert.strictEqual(store.slugify('???'), 'quiz');

  const existingQuizzes = [
    { id: '1', slug: 'friends-edition' },
    { id: '2', slug: 'friends-edition-2' }
  ];
  const uniqueSlug = store.makeUniqueSlug('Friends Edition!', '3', existingQuizzes);
  assert.strictEqual(uniqueSlug, 'friends-edition-3', 'Duplicate slug should get -3');
  console.log('[PASS] Slug generation and uniqueness verified.');

  // 2. Test store.get() loads and migrates current data
  const d = store.get();
  assert(Array.isArray(d.quizzes), 'd.quizzes must be an array');
  assert(d.quizzes.length >= 1, 'At least one quiz must exist');
  assert(d.quizzes[0].title, 'First quiz must have a title');
  assert(d.quizzes[0].slug, 'First quiz must have a slug');
  console.log(`[PASS] Store loaded successfully. Quizzes count: ${d.quizzes.length}. First quiz title: "${d.quizzes[0].title}" (slug: /${d.quizzes[0].slug})`);

  // 3. Test categories
  assert(Array.isArray(d.categories), 'd.categories must be an array');
  const catNames = d.categories.map(c => c.name);
  assert(catNames.includes('Uncategorized'), 'Uncategorized category must exist');
  assert(catNames.includes('Friends'), 'Default Friends category must exist');
  console.log(`[PASS] Categories present: ${catNames.join(', ')}`);

  // 4. Test zero-question quiz cannot be available
  const emptyQuiz = {
    id: 'test_empty',
    title: 'Empty Quiz',
    slug: 'empty-quiz',
    num: 10,
    available: true,
    questions: [],
    skipped: []
  };
  d.quizzes.push(emptyQuiz);
  store.save();

  const reloaded = store.get();
  const foundEmpty = reloaded.quizzes.find(q => q.id === 'test_empty');
  assert(foundEmpty, 'Empty quiz should exist');
  assert.strictEqual(foundEmpty.available, false, '0-question quiz cannot be available');
  console.log('[PASS] 0-question quiz automatically set available = false.');

  // Clean up test quiz
  d.quizzes = d.quizzes.filter(q => q.id !== 'test_empty');
  store.save();

  console.log('\n=========================================');
  console.log('ALL BLOCK (a) DATA MODEL TESTS PASSED!');
  console.log('=========================================\n');
}

testBlockA();

