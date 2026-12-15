'use strict';

const assert = require('assert');
const {
  runDataTransaction,
  writeMigrationReport,
  migrationOutcomeMessage
} = require('../database/migration-safety');
const { ensureSubmissionAnswerQuestionForeignKey } = require('./migrate-json-to-mysql');

async function testRollbackFailureIsUncertain() {
  const outcome = {};
  const calls = [];
  const connection = {
    async beginTransaction() { calls.push('begin'); },
    async rollback() { calls.push('rollback'); throw new Error('rollback connection lost'); },
    async commit() { calls.push('commit'); }
  };

  await assert.rejects(
    runDataTransaction(connection, async () => { throw new Error('payload mismatch'); }, outcome),
    /rollback also failed.*database state is uncertain: rollback connection lost/
  );
  assert.deepStrictEqual(calls, ['begin', 'rollback']);
  assert.strictEqual(outcome.databaseCommitStatus, 'uncertain');
  assert.strictEqual(outcome.rollbackError, 'rollback connection lost');
}

async function testSuccessfulRollbackIsReported() {
  const outcome = {};
  const connection = {
    async beginTransaction() {},
    async rollback() {},
    async commit() { throw new Error('commit must not be called'); }
  };
  await assert.rejects(runDataTransaction(connection, async () => { throw new Error('insert failed'); }, outcome), /insert failed/);
  assert.strictEqual(outcome.databaseCommitStatus, 'rolled_back');
}

async function testCommitFailureIsUncertain() {
  const outcome = {};
  const connection = {
    async beginTransaction() {},
    async rollback() { throw new Error('rollback must not be called after commit failure'); },
    async commit() { throw new Error('connection lost during commit'); }
  };
  await assert.rejects(runDataTransaction(connection, async () => {}, outcome), /Commit request failed; database state is uncertain/);
  assert.strictEqual(outcome.databaseCommitStatus, 'uncertain');
}

async function testReportFailureDoesNotChangeCommitStatusAfterCommit() {
  const outcome = {};
  let commits = 0;
  await runDataTransaction({
    async beginTransaction() {},
    async commit() { commits++; },
    async rollback() { throw new Error('rollback must not be called after commit'); }
  }, async () => {}, outcome);
  assert.strictEqual(commits, 1);
  const report = { databaseCommitStatus: outcome.databaseCommitStatus, reportWriteStatus: 'not_attempted' };
  const failingFileSystem = {
    mkdirSync() {},
    writeFileSync() { throw new Error('disk is full'); },
    renameSync() { throw new Error('rename must not be called'); }
  };
  const result = writeMigrationReport('C:\\reports\\migration.json', report, failingFileSystem);
  assert.strictEqual(result.status, 'failed');
  assert.strictEqual(report.reportWriteStatus, 'failed');
  assert.strictEqual(report.databaseCommitStatus, 'committed');
  const message = migrationOutcomeMessage(report, result.error);
  assert.match(message, /databaseCommitStatus=committed/);
  assert.match(message, /reportWriteStatus=failed/);
  assert.doesNotMatch(message, /rolled_back/);
}

async function testEmptyLegacyAnswerTableGetsNullableCompositeForeignKey() {
  const state = { hasQuizId: false, hasQuestionForeignKey: false, count: 0, statements: [] };
  const connection = {
    async execute(sql) {
      state.statements.push(sql);
      if (sql.includes('information_schema.columns')) {
        const names = ['submission_id', 'answer_order', 'question_id', 'raw_payload'];
        if (state.hasQuizId) names.push('quiz_id');
        return [names.map(COLUMN_NAME => ({ COLUMN_NAME, IS_NULLABLE: 'YES' })), []];
      }
      if (sql.includes('information_schema.key_column_usage')) {
        return [state.hasQuestionForeignKey ? [
          { CONSTRAINT_NAME: 'fk_submission_answers_question', COLUMN_NAME: 'quiz_id', REFERENCED_COLUMN_NAME: 'quiz_id', UPDATE_RULE: 'CASCADE', DELETE_RULE: 'SET NULL' },
          { CONSTRAINT_NAME: 'fk_submission_answers_question', COLUMN_NAME: 'question_id', REFERENCED_COLUMN_NAME: 'quiz_question_id', UPDATE_RULE: 'CASCADE', DELETE_RULE: 'SET NULL' }
        ] : [], []];
      }
      if (sql.includes('LEFT JOIN quiz_questions')) return [[], []];
      throw new Error(`Unexpected fake execute query: ${sql}`);
    },
    async query(sql) {
      state.statements.push(sql);
      if (sql === 'SELECT COUNT(*) AS n FROM submission_answers') return [[{ n: state.count }], []];
      if (sql.includes('ADD COLUMN quiz_id')) { state.hasQuizId = true; return [{}, []]; }
      if (sql.includes('ADD CONSTRAINT fk_submission_answers_question')) { state.hasQuestionForeignKey = true; return [{}, []]; }
      throw new Error(`Unexpected fake query: ${sql}`);
    }
  };
  await ensureSubmissionAnswerQuestionForeignKey(connection);
  assert.strictEqual(state.hasQuizId, true);
  assert.strictEqual(state.hasQuestionForeignKey, true);
  assert(state.statements.some(sql => sql.includes('ON DELETE SET NULL')));
}

async function testNonemptyLegacyAnswerTableIsNotRewritten() {
  const state = { statements: [] };
  const connection = {
    async execute(sql) {
      state.statements.push(sql);
      if (sql.includes('information_schema.columns')) return [[
        { COLUMN_NAME: 'submission_id' }, { COLUMN_NAME: 'answer_order' },
        { COLUMN_NAME: 'question_id', IS_NULLABLE: 'YES' }, { COLUMN_NAME: 'raw_payload', IS_NULLABLE: 'NO' }
      ], []];
      throw new Error(`Unexpected fake execute query: ${sql}`);
    },
    async query(sql) {
      state.statements.push(sql);
      if (sql === 'SELECT COUNT(*) AS n FROM submission_answers') return [[{ n: 1 }], []];
      throw new Error(`Unexpected fake query: ${sql}`);
    }
  };
  await assert.rejects(ensureSubmissionAnswerQuestionForeignKey(connection), /existing rows but no quiz_id column; refusing an automatic row rewrite/);
  assert.strictEqual(state.statements.some(sql => sql.startsWith('ALTER TABLE')), false);
}

(async () => {
  await testRollbackFailureIsUncertain();
  await testSuccessfulRollbackIsReported();
  await testCommitFailureIsUncertain();
  await testReportFailureDoesNotChangeCommitStatusAfterCommit();
  await testEmptyLegacyAnswerTableGetsNullableCompositeForeignKey();
  await testNonemptyLegacyAnswerTableIsNotRewritten();
  console.log('Migration transaction/report/schema safety checks passed (6 cases).');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
