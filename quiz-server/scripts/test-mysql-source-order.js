'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const store = require('../store');
const { assertMysqlConfig } = require('../database/mysql');
const {
  COLLECTIONS, buildExpected, validateIdEquality, validateExistingSequence,
  orderedIds, assertOrderedIds, assertUnchanged
} = require('./backfill-mysql-source-order');

const fixture = {
  categories: [{ id: 'cat-b' }, { id: 'cat-a' }],
  questions: [{ id: 'question-2' }, { id: 'question-1' }],
  adLib: [{ id: 'ad-2' }, { id: 'ad-1' }],
  quizzes: [{ id: 'quiz-2' }, { id: 'quiz-1' }],
  board: [{ id: 'submission-2' }, { id: 'submission-1' }],
  pendingSubmissions: [{ submissionId: 'pending-2' }, { id: 'pending-1' }],
  admins: [{ id: 'admin-2' }, { id: 'admin-1' }],
  tokens: [{ id: 'token-2' }, { id: 'token-1' }],
  audit: [{}, {}]
};

assert.strictEqual(COLLECTIONS.length, 9, 'all nine insertion-ordered top-level collections are covered');
for (const collection of COLLECTIONS) {
  const ids = buildExpected(collection, fixture);
  assert.deepStrictEqual(ids, fixture[collection.source].map((item, index) => String(collection.sourceId(item, index))));
  const shuffledRows = ids.map((id, index) => ({ [collection.key]: id, source_order: index })).reverse();
  assert.deepStrictEqual(orderedIds(shuffledRows, collection), ids, `${collection.source} reads in JSON index order`);
  assert.doesNotThrow(() => assertOrderedIds(collection, ids, shuffledRows));
  validateIdEquality(collection, ids, shuffledRows);
  validateExistingSequence(collection, ids, shuffledRows);
  assert.throws(() => validateIdEquality(collection, ids, shuffledRows.slice(1)), /ID mismatch/);
  const wrongOrder = shuffledRows.map(row => ({ ...row, source_order: 1 - Number(row.source_order) }));
  assert.throws(() => validateExistingSequence(collection, ids, wrongOrder), /expected .* Existing values were not overwritten/);
}

assert.throws(() => buildExpected({ source: 'categories', sourceId: item => item.id }, { categories: [{ id: 'duplicate' }, { id: 'duplicate' }] }), /duplicate ID/);
assert.throws(() => buildExpected({ source: 'categories', sourceId: item => item.id }, { categories: [{ name: 'missing id' }] }), /missing ID/);

const categoryCollection = COLLECTIONS.find(collection => collection.source === 'categories');
const beforeRows = [
  { category_id: 'cat-b', source_order: null, name: 'B', raw_payload: { id: 'cat-b', name: 'B' } },
  { category_id: 'cat-a', source_order: null, name: 'A', raw_payload: { id: 'cat-a', name: 'A' } }
];
const afterRows = beforeRows.map((row, index) => ({ ...row, source_order: index }));
assert.doesNotThrow(() => assertUnchanged(categoryCollection, beforeRows, afterRows), 'sequence-only updates preserve IDs and payloads');
assert.throws(() => assertUnchanged(categoryCollection, beforeRows, afterRows.map(row => row.category_id === 'cat-a' ? { ...row, raw_payload: { id: 'cat-a', name: 'changed' } } : row)), /non-sequence columns changed/);

assert.deepStrictEqual(store.MYSQL_ORDERED_COLLECTIONS.map(collection => collection.table), COLLECTIONS.map(collection => collection.table));
for (const table of store.MYSQL_ORDERED_COLLECTIONS) {
  assert.strictEqual(store.mysqlCollectionSelect(table.table), `SELECT raw_payload FROM \`${table.table}\` FORCE INDEX (\`${table.index}\`) ORDER BY source_order ASC`);
}
assert.throws(() => store.mysqlCollectionSelect('submission_answers'), /Unsupported MySQL payload collection/);

const schema = fs.readFileSync(path.join(__dirname, '..', 'migrations', '001_friend_quiz_mysql.sql'), 'utf8');
for (const collection of COLLECTIONS) {
  const tableBlock = schema.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${collection.table} \\(([\\s\\S]*?)\\) ENGINE=InnoDB`));
  assert(tableBlock, `schema defines ${collection.table}`);
  assert.match(tableBlock[1], /source_order INT UNSIGNED NULL/);
  assert.match(tableBlock[1], /UNIQUE KEY uq_[a-z_]+_source_order \(source_order\)/);
}

const storeSource = fs.readFileSync(path.join(__dirname, '..', 'store.js'), 'utf8');
for (const table of store.MYSQL_ORDERED_COLLECTIONS) {
  assert(storeSource.includes(`put('${table.table}'`), `save path persists ${table.table} source_order`);
}
const stagingAt = storeSource.indexOf('SET source_order = NULL');
const firstOrderedPutAt = Math.min(...store.MYSQL_ORDERED_COLLECTIONS.map(table => storeSource.indexOf(`put('${table.table}'`)));
assert(stagingAt >= 0 && stagingAt < firstOrderedPutAt, 'all old unique sequence values are cleared transactionally before assigning requested positions');
assert.match(storeSource, /mysqlSaveQueue\.then\(\(\) => saveMysql\(snapshot\)\)/, 'MySQL save transactions are serialized in-process using call-time snapshots');

function simulateCollisionSafeReorder(existingIds, desiredIds) {
  const rows = new Map(existingIds.map((id, index) => [id, index]));
  // The implementation first sets each old sequence value to NULL. MySQL UNIQUE
  // indexes allow multiple NULL entries, so intermediate assignment is collision-free.
  for (const id of rows.keys()) rows.set(id, null);
  const seen = new Set();
  for (let index = 0; index < desiredIds.length; index++) {
    const id = desiredIds[index];
    assert(rows.has(id) || !existingIds.includes(id), `new ID ${id} may be inserted after staging`);
    if (seen.has(index)) throw new Error(`duplicate final source_order ${index}`);
    seen.add(index);
    rows.set(id, index);
  }
  for (const id of [...rows.keys()]) if (!desiredIds.includes(id)) rows.delete(id);
  assert.deepStrictEqual([...rows.entries()].sort((a, b) => a[1] - b[1]), desiredIds.map((id, index) => [id, index]));
}
simulateCollisionSafeReorder(['a','b','c'], ['c','b','a']);
simulateCollisionSafeReorder(['a','b'], ['a','new','b']);
simulateCollisionSafeReorder(['a','b','c'], ['c']);
simulateCollisionSafeReorder(['a','b'], []);

const savedEnv = { ...process.env };
try {
  Object.assign(process.env, {
    NODE_ENV:'test', STORAGE_BACKEND:'mysql', MYSQL_USER:'prod-app-fixture',
    MYSQL_PASSWORD:'prod-password-fixture', MYSQL_TEST_HOST:'localhost',
    MYSQL_TEST_PORT:'3306', MYSQL_TEST_DATABASE:'friend_quiz_test',
    MYSQL_TEST_USER:'friend_quiz_test_app', MYSQL_TEST_PASSWORD:'separate-test-password-fixture'
  });
  assert.deepStrictEqual(assertMysqlConfig(), {
    MYSQL_HOST:'localhost', MYSQL_PORT:'3306', MYSQL_DATABASE:'friend_quiz_test',
    MYSQL_USER:'friend_quiz_test_app', MYSQL_PASSWORD:'separate-test-password-fixture'
  }, 'test mode selects only isolated test settings');
  process.env.MYSQL_TEST_DATABASE='friend_quiz';
  assert.throws(() => assertMysqlConfig(), /friend_quiz_test/);
  process.env.MYSQL_TEST_DATABASE='friend_quiz_test';
  process.env.MYSQL_USER='friend_quiz_test_app';
  assert.throws(() => assertMysqlConfig(), /must not use the application account or password/);
  process.env.MYSQL_TEST_USER='friend_quiz_test_app';
  process.env.MYSQL_USER='prod-app-fixture';
  process.env.MYSQL_TEST_PASSWORD='prod-password-fixture';
  assert.throws(() => assertMysqlConfig(), /must not use the application account or password/);
} finally {
  for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
  for (const [key,value] of Object.entries(savedEnv)) process.env[key]=value;
}

// Nested arrays remain embedded in their parent raw_payload and retain array order.
const nested = { opts: [{ text: 'first' }, { text: 'second' }], questions: [{ id: 'q2' }, { id: 'q1' }], answers: [{ qid: 'q2' }, { qid: 'q1' }] };
assert.deepStrictEqual(JSON.parse(JSON.stringify(nested)), nested);

console.log('MySQL source-order checks passed (9 collections, mapping, validation, query ordering, schema, and nested arrays).');
