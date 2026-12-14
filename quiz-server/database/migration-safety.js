'use strict';

const fs = require('fs');
const path = require('path');

async function runDataTransaction(connection, work, outcome) {
  outcome.databaseCommitStatus = 'not_started';
  outcome.rollbackError = null;

  await connection.beginTransaction();
  outcome.databaseCommitStatus = 'active';

  try {
    await work();
  } catch (workError) {
    try {
      await connection.rollback();
      outcome.databaseCommitStatus = 'rolled_back';
    } catch (rollbackError) {
      outcome.databaseCommitStatus = 'uncertain';
      outcome.rollbackError = rollbackError.message;
      throw new Error(
        `Data transaction failed: ${workError.message}; rollback also failed, database state is uncertain: ${rollbackError.message}`,
        { cause: workError }
      );
    }
    throw workError;
  }

  try {
    await connection.commit();
    outcome.databaseCommitStatus = 'committed';
  } catch (commitError) {
    outcome.databaseCommitStatus = 'uncertain';
    throw new Error(
      `Commit request failed; database state is uncertain: ${commitError.message}`,
      { cause: commitError }
    );
  }
}

function writeMigrationReport(reportFile, report, fileSystem = fs) {
  const temporaryFile = `${reportFile}.tmp`;
  report.reportWriteStatus = 'written';
  try {
    fileSystem.mkdirSync(path.dirname(reportFile), { recursive: true });
    fileSystem.writeFileSync(temporaryFile, JSON.stringify(report, null, 2), { mode: 0o600 });
    fileSystem.renameSync(temporaryFile, reportFile);
    return { status: 'written', reportFile };
  } catch (error) {
    report.reportWriteStatus = 'failed';
    return { status: 'failed', reportFile, error };
  }
}

function migrationOutcomeMessage(report, error = null) {
  const details = [
    `databaseCommitStatus=${report.databaseCommitStatus || 'not_started'}`,
    `reportWriteStatus=${report.reportWriteStatus || 'not_attempted'}`
  ];
  if (error) details.push(`error=${error.message}`);
  if (report.rollbackError) details.push(`rollbackError=${report.rollbackError}`);
  return `Migration outcome: ${details.join('; ')}`;
}

module.exports = { runDataTransaction, writeMigrationReport, migrationOutcomeMessage };
