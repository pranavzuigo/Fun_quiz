'use strict';

const assert = require('assert');
const fs = require('fs');
const {
  buildTestConfig, expectedForeignKeys, collectUploadReferences
} = require('./inspect-restore-test');

const goodEnv = {
  MYSQL_RESTORE_TEST_HOST: 'localhost',
  MYSQL_RESTORE_TEST_PORT: '3307',
  MYSQL_RESTORE_TEST_DATABASE: 'friend_quiz_restore_test',
  MYSQL_RESTORE_TEST_USER: 'friend_quiz_restore_test_app',
  MYSQL_RESTORE_TEST_PASSWORD: 'test-only-placeholder'
};

const config = buildTestConfig(goodEnv);
assert.strictEqual(config.host, 'localhost');
assert.strictEqual(config.database, 'friend_quiz_restore_test');
assert.strictEqual(config.user, 'friend_quiz_restore_test_app');
assert.strictEqual(config.port, 3307);
assert.strictEqual(config.allowPublicKeyRetrieval, true);
assert.strictEqual(config.multipleStatements, false);
assert.throws(() => buildTestConfig({ ...goodEnv, MYSQL_RESTORE_TEST_HOST: 'remote' }));
assert.throws(() => buildTestConfig({ ...goodEnv, MYSQL_RESTORE_TEST_DATABASE: 'friend_quiz' }));
assert.throws(() => buildTestConfig({ ...goodEnv, MYSQL_RESTORE_TEST_USER: 'friend_quiz_app' }));
assert.throws(() => buildTestConfig({ ...goodEnv, MYSQL_RESTORE_TEST_PASSWORD: '' }));
assert.throws(() => buildTestConfig({ ...goodEnv, MYSQL_RESTORE_TEST_PORT: '0' }));

const fkDefinition = (name, actions) => `CREATE TABLE \`child\` (
  \`parent_id\` int NOT NULL,
  CONSTRAINT \`${name}\` FOREIGN KEY (\`parent_id\`) REFERENCES \`parent\` (\`id\`)${actions}
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;
const fkCases = [
  ['fk_delete_then_update', ' ON DELETE CASCADE ON UPDATE SET NULL', 'SET NULL', 'CASCADE'],
  ['fk_update_then_delete', ' ON UPDATE CASCADE ON DELETE RESTRICT', 'CASCADE', 'RESTRICT'],
  ['fk_without_update', ' ON DELETE SET NULL', 'RESTRICT', 'SET NULL'],
  ['fk_without_delete', ' ON UPDATE NO ACTION', 'NO ACTION', 'RESTRICT'],
  ['fk_without_actions', '', 'RESTRICT', 'RESTRICT']
];
for (const [name, actions, updateRule, deleteRule] of fkCases) {
  const foreignKeys = expectedForeignKeys(new Map([['child', fkDefinition(name, actions)]]));
  assert.strictEqual(foreignKeys.length, 1, `${name} should parse one constraint`);
  assert.deepStrictEqual(foreignKeys[0], {
    table: 'child', name, columns: ['parent_id'], referencedTable: 'parent',
    referencedColumns: ['id'], updateRule, deleteRule
  });
}

const references = new Set();
collectUploadReferences({ logo: '/uploads/logo.png', nested: ['/uploads/ad.mp4'] }, references);
assert.deepStrictEqual([...references].sort(), ['ad.mp4', 'logo.png']);
assert.throws(() => collectUploadReferences('/uploads/../outside.txt', new Set()));

const source = fs.readFileSync(require.resolve('./inspect-restore-test'), 'utf8');
assert.doesNotMatch(source, /require\(['"]\.\.\/env['"]\)/);
assert.doesNotMatch(source, /require\(['"]\.\.\/database\/mysql['"]\)/);
assert.doesNotMatch(source, /conn\.query\(\s*[`'\"]\s*(?:INSERT\s+INTO|UPDATE\b|DELETE\s+FROM|DROP\b|ALTER\b|TRUNCATE\b|CREATE\s+TABLE)\b/i);
assert.match(source, /SELECT DATABASE\(\) AS database_name, CURRENT_USER\(\) AS account_name/);

console.log('Restore-test diagnostic unit tests passed.');
