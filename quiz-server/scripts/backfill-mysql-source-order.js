'use strict';

// One-time, resumable order backfill for an already migrated friend_quiz DB.
// This utility is intentionally separate from the original JSON importer.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createMysqlPool } = require('../database/mysql');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_FILE = path.resolve(process.env.DATA_FILE || path.join(ROOT, 'data.json'));
const REPORT_DIR = path.join(ROOT, 'migration_reports');
const EXPECTED_SOURCE_SHA256 = '72b56efdfc22bf9e505d1457e3c0c951663d5ace3a8da344f4023a1bbc4982df';

const COLLECTIONS = Object.freeze([
  { source: 'categories', table: 'categories', key: 'category_id', sourceId: item => item.id },
  { source: 'questions', table: 'question_bank', key: 'bank_question_id', sourceId: item => item.id },
  { source: 'adLib', table: 'ad_assets', key: 'ad_asset_id', sourceId: item => item.id },
  { source: 'quizzes', table: 'quizzes', key: 'quiz_id', sourceId: item => item.id },
  { source: 'board', table: 'submissions', key: 'submission_id', sourceId: item => item.id },
  { source: 'pendingSubmissions', table: 'pending_submissions', key: 'pending_id', sourceId: (item, index) => item.id || item.submissionId || `source-index-${index}` },
  { source: 'admins', table: 'admins', key: 'admin_id', sourceId: item => item.id },
  { source: 'tokens', table: 'auth_tokens', key: 'token_id', sourceId: item => item.id },
  { source: 'audit', table: 'audit_logs', key: 'audit_id', sourceId: (_item, index) => `source-index-${index}` }
]);

const identifier = value => String(value);
const normalizeDbField = (row, field) => row[field] ?? row[field.toUpperCase()] ?? row[field.toLowerCase()];
const stable = value => {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  }
  return value;
};
const digest = value => crypto.createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');

function buildExpected(collection, raw) {
  const items = raw[collection.source];
  if (!Array.isArray(items)) throw new Error(`Source collection ${collection.source} must be an array`);
  const ids = items.map((item, index) => identifier(collection.sourceId(item, index)));
  const seen = new Set();
  for (const id of ids) {
    if (!id || id === 'undefined' || id === 'null') throw new Error(`${collection.source} contains a missing ID`);
    if (seen.has(id)) throw new Error(`${collection.source} contains duplicate ID ${id}`);
    seen.add(id);
  }
  return ids;
}

function validateIdEquality(collection, expectedIds, rows) {
  const actualIds = rows.map(row => identifier(normalizeDbField(row, collection.key)));
  const expectedSet = new Set(expectedIds);
  const actualSet = new Set(actualIds);
  const missing = expectedIds.filter(id => !actualSet.has(id));
  const unexpected = actualIds.filter(id => !expectedSet.has(id));
  const duplicateIds = actualIds.filter((id, index) => actualIds.indexOf(id) !== index);
  if (missing.length || unexpected.length || duplicateIds.length || actualIds.length !== expectedIds.length) {
    throw new Error(`${collection.source} ID mismatch: missing=${JSON.stringify(missing)}, unexpected=${JSON.stringify(unexpected)}, duplicates=${JSON.stringify([...new Set(duplicateIds)])}, sourceCount=${expectedIds.length}, databaseCount=${actualIds.length}`);
  }
}

function validateExistingSequence(collection, expectedIds, rows) {
  const expectedOrder = new Map(expectedIds.map((id, index) => [id, index]));
  const values = new Set();
  for (const row of rows) {
    const id = identifier(normalizeDbField(row, collection.key));
    const existing = normalizeDbField(row, 'source_order');
    if (existing === null || existing === undefined) continue;
    const numeric = Number(existing);
    if (!Number.isInteger(numeric) || numeric < 0) throw new Error(`${collection.table}.${id} has invalid existing source_order ${existing}`);
    if (numeric !== expectedOrder.get(id)) {
      throw new Error(`${collection.table}.${id} has source_order ${numeric}; expected ${expectedOrder.get(id)}. Existing values were not overwritten.`);
    }
    if (values.has(numeric)) throw new Error(`${collection.table} has duplicate existing source_order ${numeric}; values were not overwritten.`);
    values.add(numeric);
  }
}

function orderedIds(rows, collection) {
  return rows.slice().sort((left, right) => Number(normalizeDbField(left, 'source_order')) - Number(normalizeDbField(right, 'source_order')))
    .map(row => identifier(normalizeDbField(row, collection.key)));
}

function assertOrderedIds(collection, expectedIds, rows) {
  const actual = orderedIds(rows, collection);
  if (JSON.stringify(actual) !== JSON.stringify(expectedIds)) {
    let mismatchAt = 0;
    while (mismatchAt < expectedIds.length && expectedIds[mismatchAt] === actual[mismatchAt]) mismatchAt++;
    throw new Error(`${collection.source} ordered IDs differ at index ${mismatchAt}: expected=${expectedIds[mismatchAt]}, actual=${actual[mismatchAt]}`);
  }
}

function withoutSequence(rows) {
  return rows.map(row => Object.fromEntries(Object.keys(row).filter(key => key.toLowerCase() !== 'source_order').sort()
    .map(key => [key, row[key]])));
}

function assertUnchanged(collection, beforeRows, afterRows) {
  if (digest(withoutSequence(beforeRows)) !== digest(withoutSequence(afterRows))) {
    throw new Error(`${collection.table} non-sequence columns changed during backfill`);
  }
}

async function readColumns(conn, table) {
  const [rows] = await conn.execute(
    `SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?`, [table]
  );
  return new Set(rows.map(row => String(normalizeDbField(row, 'column_name')).toLowerCase()));
}

async function readRows(conn, collection, forUpdate = false) {
  const suffix = forUpdate ? ' FOR UPDATE' : '';
  const [rows] = await conn.query(`SELECT * FROM \`${collection.table}\`${suffix}`);
  return rows;
}

async function ensureSequenceColumn(conn, collection, reportEntry) {
  let columns = await readColumns(conn, collection.table);
  if (!columns.has('source_order')) {
    // Each ALTER implicitly commits in MySQL. DDL is deliberately completed and
    // recorded before the transactional value backfill begins; reruns inspect and resume.
    await conn.query(`ALTER TABLE \`${collection.table}\` ADD COLUMN source_order INT UNSIGNED NULL`);
    reportEntry.columnAdded = true;
    columns = await readColumns(conn, collection.table);
  }
  if (!columns.has('source_order')) throw new Error(`${collection.table}.source_order was not created`);

  const [indexes] = await conn.execute(
    `SELECT index_name, non_unique, column_name, seq_in_index FROM information_schema.statistics
     WHERE table_schema = DATABASE() AND table_name = ? ORDER BY index_name, seq_in_index`, [collection.table]
  );
  const indexColumns = new Map();
  for (const row of indexes) {
    const name = String(normalizeDbField(row, 'index_name'));
    if (!indexColumns.has(name)) indexColumns.set(name, { unique: Number(normalizeDbField(row, 'non_unique')) === 0, columns: [] });
    indexColumns.get(name).columns.push(String(normalizeDbField(row, 'column_name')).toLowerCase());
  }
  const hasSingleColumnUniqueIndex = [...indexColumns.values()].some(index =>
    index.unique && index.columns.length === 1 && index.columns[0] === 'source_order'
  );
  if (!hasSingleColumnUniqueIndex) {
    // NULL values are allowed during an interrupted/resumable backfill; populated
    // duplicates were checked before reaching this DDL.
    const indexName = `uq_${collection.table}_source_order`;
    await conn.query(`ALTER TABLE \`${collection.table}\` ADD UNIQUE KEY \`${indexName}\` (source_order)`);
    reportEntry.uniqueIndexAdded = true;
  }
}

async function runBackfill(options = {}) {
  const report = {
    generatedAt: new Date().toISOString(), source: SOURCE_FILE, database: null,
    sourceSha256: null, ddl: [], databaseCommitStatus: 'not_started',
    collections: [], mismatches: [], reportWriteStatus: 'not_attempted'
  };
  const rawBytes = fs.readFileSync(SOURCE_FILE);
  report.sourceSha256 = crypto.createHash('sha256').update(rawBytes).digest('hex');
  if (report.sourceSha256 !== EXPECTED_SOURCE_SHA256) {
    throw new Error(`Source data.json SHA-256 changed; refusing order backfill (expected ${EXPECTED_SOURCE_SHA256}, got ${report.sourceSha256})`);
  }
  const raw = JSON.parse(rawBytes.toString('utf8'));
  const expected = new Map(COLLECTIONS.map(collection => [collection.table, buildExpected(collection, raw)]));
  const pool = options.pool || createMysqlPool({ connectionLimit: 2, multipleStatements: false });
  const conn = await pool.getConnection();
  let inTransaction = false;
  try {
    const [dbRows] = await conn.query('SELECT DATABASE() AS db');
    report.database = dbRows[0]?.db || null;
    if (report.database !== 'friend_quiz') throw new Error(`Unexpected MySQL database ${report.database}`);

    // Verify ID sets and inspect every existing source_order before any DDL.
    for (const collection of COLLECTIONS) {
      const ids = expected.get(collection.table);
      const columns = await readColumns(conn, collection.table);
      if (!columns.size) throw new Error(`Expected table ${collection.table} does not exist`);
      const rows = await readRows(conn, collection);
      validateIdEquality(collection, ids, rows);
      const existingSourceOrderValues = columns.has('source_order')
        ? rows.filter(row => normalizeDbField(row, 'source_order') !== null && normalizeDbField(row, 'source_order') !== undefined)
          .map(row => ({ id: identifier(normalizeDbField(row, collection.key)), source_order: Number(normalizeDbField(row, 'source_order')) }))
        : [];
      report.collections.push({
        table: collection.table, sourceCount: ids.length, databaseCount: rows.length,
        sourceOrderColumnExisted: columns.has('source_order'), existingSourceOrderValues
      });
      if (columns.has('source_order')) validateExistingSequence(collection, ids, rows);
    }

    for (const collection of COLLECTIONS) {
      const entry = { table: collection.table, columnAdded: false, uniqueIndexAdded: false };
      report.ddl.push(entry);
      await ensureSequenceColumn(conn, collection, entry);
    }

    await conn.beginTransaction();
    inTransaction = true;
    const before = new Map();
    for (const collection of COLLECTIONS) {
      const ids = expected.get(collection.table);
      const rows = await readRows(conn, collection, true);
      validateIdEquality(collection, ids, rows);
      validateExistingSequence(collection, ids, rows);
      before.set(collection.table, rows);
      const orderById = new Map(ids.map((id, index) => [id, index]));
      for (const row of rows) {
        const id = identifier(normalizeDbField(row, collection.key));
        const current = normalizeDbField(row, 'source_order');
        if (current !== null && current !== undefined) continue;
        const [result] = await conn.execute(
          `UPDATE \`${collection.table}\` SET source_order = ? WHERE \`${collection.key}\` = ? AND source_order IS NULL`,
          [orderById.get(id), id]
        );
        if (Number(result.affectedRows) !== 1) throw new Error(`${collection.table}.${id} was not assigned exactly one source_order`);
      }
    }

    for (const collection of COLLECTIONS) {
      const afterRows = await readRows(conn, collection);
      validateIdEquality(collection, expected.get(collection.table), afterRows);
      validateExistingSequence(collection, expected.get(collection.table), afterRows);
      assertOrderedIds(collection, expected.get(collection.table), afterRows);
      assertUnchanged(collection, before.get(collection.table), afterRows);
    }
    await conn.commit();
    inTransaction = false;
    report.databaseCommitStatus = 'committed';

    // Independent post-commit ordered-ID check.
    for (const collection of COLLECTIONS) {
      const rows = await readRows(conn, collection);
      assertOrderedIds(collection, expected.get(collection.table), rows);
    }
    report.orderedIdEqualityPassed = true;
  } catch (error) {
    report.error = error.message;
    if (inTransaction) {
      try {
        await conn.rollback();
        report.databaseCommitStatus = 'rolled_back';
      } catch (rollbackError) {
        report.databaseCommitStatus = 'uncertain';
        report.rollbackError = rollbackError.message;
        error.message += `; rollback failed and database state is uncertain: ${rollbackError.message}`;
      }
    } else if (report.databaseCommitStatus === 'not_started') {
      report.databaseCommitStatus = 'not_committed';
    }
    throw error;
  } finally {
    conn.release();
    if (!options.pool) await pool.end();
    report.ddlRecoveryNote = 'DDL may have implicitly committed. Any added nullable columns/indexes remain safe to inspect and reuse on retry; existing source_order values are never overwritten.';
    if (options.onReport) options.onReport(report);
  }
  return report;
}

async function main() {
  let finalReport;
  let failure;
  try {
    finalReport = await runBackfill({ onReport: report => { finalReport = report; } });
  } catch (error) {
    failure = error;
  }
  if (!finalReport) finalReport = { generatedAt: new Date().toISOString(), databaseCommitStatus: 'unknown', error: failure?.message };
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const reportPath = path.join(REPORT_DIR, `mysql-source-order-backfill-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  try {
    fs.writeFileSync(reportPath, `${JSON.stringify(finalReport, null, 2)}\n`, { flag: 'wx' });
    finalReport.reportPath = reportPath;
    finalReport.reportWriteStatus = 'written';
  } catch (error) {
    finalReport.reportWriteStatus = 'failed';
    finalReport.reportWriteError = error.message;
  }
  console.log(JSON.stringify(finalReport, null, 2));
  if (failure) {
    console.error(failure.message);
    process.exitCode = 1;
  } else if (!finalReport.orderedIdEqualityPassed) {
    process.exitCode = 1;
  }
}

module.exports = {
  COLLECTIONS, buildExpected, validateIdEquality, validateExistingSequence,
  orderedIds, assertOrderedIds, withoutSequence, assertUnchanged, runBackfill
};

if (require.main === module) main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
