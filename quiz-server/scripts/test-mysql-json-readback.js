'use strict';

const assert = require('assert');
const { mysqlJsonMatches } = require('./migrate-json-to-mysql');

const values = [
  { label: 'object', source: { nested: { b: 2, a: 1 } }, mysql: { nested: { a: 1, b: 2 } }, expected: true },
  { label: 'array', source: [1, { value: 'x' }, false], mysql: [1, { value: 'x' }, false], expected: true },
  { label: 'number', source: 42, mysql: 42, expected: true },
  { label: 'boolean', source: false, mysql: false, expected: true },
  { label: 'null', source: null, mysql: null, expected: true },
  { label: 'string scalar', source: '42a7263b5e', mysql: '42a7263b5e', expected: true }
];

for (const test of values) {
  assert.strictEqual(mysqlJsonMatches(test.mysql, test.source), test.expected, `${test.label} value should match`);
}

assert.strictEqual(mysqlJsonMatches('42a7263b5e', '42a7263b5e'), true, 'numeric-leading JSON string scalar should be compared as a string');
assert.strictEqual(mysqlJsonMatches('42', 42), false, 'JSON string and number must remain distinct types');
assert.strictEqual(mysqlJsonMatches([1, 2], [2, 1]), false, 'array order must remain significant');
assert.strictEqual(mysqlJsonMatches({ value: true }, { value: false }), false, 'different object payloads must not match');

console.log(`MySQL JSON readback checks passed (${values.length + 4} assertions).`);
