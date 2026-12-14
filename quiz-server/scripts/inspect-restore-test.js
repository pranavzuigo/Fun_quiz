'use strict';

// Read-only diagnostics for the isolated restore-test database. This script
// intentionally does not load ../env, production database settings, or store.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const { BACKUP_ROOT, EXPECTED_TABLES } = require('./mysql-backup-common');
const { verifyBackupFile } = require('./verify-mysql-backup');
const { normalizeCreateSql } = require('./restore-test');

const TEST_DATABASE = 'friend_quiz_restore_test';
const TEST_USER = 'friend_quiz_restore_test_app';
const MEDIA_TABLES = ['question_bank', 'quiz_questions', 'question_options', 'quiz_question_options', 'ad_assets', 'quizzes'];

function buildTestConfig(env) {
  const required = ['MYSQL_RESTORE_TEST_HOST', 'MYSQL_RESTORE_TEST_DATABASE', 'MYSQL_RESTORE_TEST_USER', 'MYSQL_RESTORE_TEST_PASSWORD'];
  const missing = required.filter(key => !env[key]);
  if (missing.length) throw new Error(`Test-only connection variables are missing: ${missing.join(', ')}.`);
  if (env.MYSQL_RESTORE_TEST_HOST !== 'localhost') throw new Error('Test host must be exactly localhost.');
  if (env.MYSQL_RESTORE_TEST_DATABASE !== TEST_DATABASE) throw new Error(`Database must be exactly ${TEST_DATABASE}.`);
  if (env.MYSQL_RESTORE_TEST_USER !== TEST_USER) throw new Error(`Account must be exactly ${TEST_USER}.`);
  const port = Number(env.MYSQL_RESTORE_TEST_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Test port must be a valid TCP port.');
  return {
    host: 'localhost', port, database: TEST_DATABASE, user: TEST_USER,
    password: env.MYSQL_RESTORE_TEST_PASSWORD,
    charset: 'utf8mb4', dateStrings: true, timezone: 'Z', multipleStatements: false,
    allowPublicKeyRetrieval: true
  };
}

function value(row, key) {
  return row[key] ?? row[key.toUpperCase()] ?? row[Object.keys(row).find(name => name.toLowerCase() === key.toLowerCase())];
}

function quoteId(identifier) {
  return `\`${String(identifier).replace(/`/g, '``')}\``;
}

function expectedForeignKeys(definitions) {
  const result = [];
  const pattern = /CONSTRAINT\s+`([^`]+)`\s+FOREIGN KEY\s*\(([^)]+)\)\s+REFERENCES\s+`([^`]+)`\s*\(([^)]+)\)/gi;
  const updatePattern = /\bON UPDATE\s+(CASCADE|RESTRICT|SET NULL|NO ACTION|SET DEFAULT)\b/i;
  const deletePattern = /\bON DELETE\s+(CASCADE|RESTRICT|SET NULL|NO ACTION|SET DEFAULT)\b/i;
  const columns = text => [...text.matchAll(/`([^`]+)`/g)].map(match => match[1]);
  for (const [table, ddl] of definitions) {
    for (const match of ddl.matchAll(pattern)) {
      // Referential actions may appear in either order. Limit the search to
      // this constraint's clause so a following constraint cannot supply one.
      const clauseEnd = ddl.indexOf(',', match.index + match[0].length);
      const clause = ddl.slice(match.index + match[0].length, clauseEnd === -1 ? undefined : clauseEnd);
      const updateMatch = clause.match(updatePattern);
      const deleteMatch = clause.match(deletePattern);
      result.push({
        table, name: match[1], columns: columns(match[2]), referencedTable: match[3],
        referencedColumns: columns(match[4]), updateRule: (updateMatch?.[1] || 'RESTRICT').toUpperCase(),
        deleteRule: (deleteMatch?.[1] || 'RESTRICT').toUpperCase()
      });
    }
  }
  return result.sort((a, b) => `${a.table}.${a.name}`.localeCompare(`${b.table}.${b.name}`));
}

function collectUploadReferences(payload, refs) {
  if (typeof payload === 'string') {
    for (const match of payload.matchAll(/\/uploads\/([^\s"'<>?#]+)/g)) {
      let rel;
      try { rel = decodeURIComponent(match[1]); } catch { rel = match[1]; }
      rel = rel.replace(/\\/g, '/');
      if (!rel || rel.split('/').some(part => part === '..') || path.posix.isAbsolute(rel) || rel.includes(':')) {
        throw new Error('Unsafe media reference in restored data.');
      }
      refs.add(rel);
    }
  } else if (Array.isArray(payload)) {
    payload.forEach(item => collectUploadReferences(item, refs));
  } else if (payload && typeof payload === 'object') {
    Object.values(payload).forEach(item => collectUploadReferences(item, refs));
  }
}

function assertPathNoSymlinks(target) {
  const absolute = path.resolve(target);
  const root = path.parse(absolute).root;
  let current = root;
  for (const part of absolute.slice(root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    if (fs.lstatSync(current).isSymbolicLink()) throw new Error('Media backup contains a symbolic link.');
  }
}

function assertTreeNoSymlinks(root) {
  const info = fs.lstatSync(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Media uploads backup is not a plain directory.');
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const item = path.join(root, entry.name);
    const itemInfo = fs.lstatSync(item);
    if (itemInfo.isSymbolicLink()) throw new Error('Media backup contains a symbolic link.');
    if (itemInfo.isDirectory()) assertTreeNoSymlinks(item);
    else if (!itemInfo.isFile()) throw new Error('Media backup contains a non-regular file.');
  }
}

async function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function mediaPathsForDump(dumpPath) {
  const name = path.basename(dumpPath);
  const match = name.match(/^friend-quiz-backup-([0-9TZ.-]+)\.sql$/);
  if (!match) throw new Error('SQL backup filename is not a recognized timestamped backup.');
  const directory = path.join(BACKUP_ROOT, 'media', match[1]);
  return { directory, manifest: path.join(directory, 'media-manifest.json'), uploads: path.join(directory, 'uploads') };
}

async function inspectMedia(dumpPath, conn, presentTables) {
  const paths = mediaPathsForDump(dumpPath);
  assertPathNoSymlinks(paths.directory);
  assertPathNoSymlinks(paths.manifest);
  assertTreeNoSymlinks(paths.uploads);
  const manifest = JSON.parse(fs.readFileSync(paths.manifest, 'utf8'));
  if (manifest.checksumStatus !== 'PASS' || !Array.isArray(manifest.files)) throw new Error('Media manifest is malformed or unverified.');

  const expectedPaths = new Set();
  const fileResults = [];
  for (const entry of manifest.files) {
    const rel = String(entry.path || '').replace(/\\/g, '/');
    if (!rel || rel.includes(':') || path.posix.isAbsolute(rel) || rel.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('Media manifest contains an unsafe file path.');
    }
    if (expectedPaths.has(rel)) throw new Error('Media manifest contains duplicate file paths.');
    expectedPaths.add(rel);
    const file = path.join(paths.uploads, ...rel.split('/'));
    assertPathNoSymlinks(file);
    if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) {
      fileResults.push({ path: rel, status: 'MISSING' });
      continue;
    }
    const stat = fs.statSync(file);
    const hash = await sha256File(file);
    fileResults.push({
      path: rel,
      expectedSizeBytes: Number(entry.sizeBytes), actualSizeBytes: stat.size,
      expectedSha256: entry.sha256, actualSha256: hash,
      status: stat.size === Number(entry.sizeBytes) && hash === entry.sha256 ? 'PASS' : 'FAIL'
    });
  }

  const references = new Set();
  const referenceErrors = [];
  for (const table of MEDIA_TABLES) {
    if (!presentTables.has(table)) continue;
    const [rows] = await conn.query(`SELECT raw_payload FROM ${quoteId(table)}`);
    for (const row of rows) {
      try {
        const payload = typeof row.raw_payload === 'string' ? JSON.parse(row.raw_payload) : row.raw_payload;
        collectUploadReferences(payload, references);
      } catch (error) {
        referenceErrors.push(`${table}: ${error.message}`);
      }
    }
  }
  const unresolvedReferences = [...references].filter(rel => !expectedPaths.has(rel) || !fileResults.some(file => file.path === rel && file.status === 'PASS'));
  return {
    directory: paths.directory, manifestCreatedAt: manifest.createdAt,
    expectedFiles: manifest.files.length, referencedLocalFiles: manifest.referencedLocalFiles,
    fileResults, databaseReferenceCount: references.size,
    referenceCountMatchesManifest: references.size === Number(manifest.referencedLocalFiles),
    unresolvedReferences, referenceErrors
  };
}

async function inspectDatabase(conn, expectedManifest, definitions) {
  const [objectRows] = await conn.query(
    `SELECT table_name, table_type, engine, table_collation
     FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name`
  );
  const actualObjects = objectRows.map(row => ({
    name: value(row, 'table_name'), type: value(row, 'table_type'),
    engine: value(row, 'engine'), collation: value(row, 'table_collation')
  }));
  const presentTables = new Set(actualObjects.filter(item => item.type === 'BASE TABLE').map(item => item.name));
  const unexpectedObjects = actualObjects.filter(item => !EXPECTED_TABLES.includes(item.name));
  const missingTables = EXPECTED_TABLES.filter(table => !presentTables.has(table));
  const tableResults = [];
  const sourceOrderTables = new Set(['categories', 'question_bank', 'ad_assets', 'quizzes', 'admins', 'auth_tokens', 'submissions', 'pending_submissions', 'audit_logs']);

  for (const tableName of EXPECTED_TABLES) {
    const actualObject = actualObjects.find(item => item.name === tableName && item.type === 'BASE TABLE');
    if (!actualObject) {
      tableResults.push({ name: tableName, status: 'MISSING', expectedRows: Number(expectedManifest.rowCountsAtVerification[tableName]) });
      continue;
    }
    const table = quoteId(tableName);
    const [[countRow]] = await conn.query(`SELECT COUNT(*) AS row_count FROM ${table}`);
    const actualRows = Number(value(countRow, 'row_count'));
    const [[createRow]] = await conn.query(`SHOW CREATE TABLE ${table}`);
    const actualDdl = value(createRow, 'Create Table');
    const expectedDdl = definitions.get(tableName);
    const [columns] = await conn.query(`SHOW FULL COLUMNS FROM ${table}`);
    const [indexes] = await conn.query(`SHOW INDEX FROM ${table}`);
    const expectedRows = Number(expectedManifest.rowCountsAtVerification[tableName]);
    const result = {
      name: tableName,
      rowCount: { expected: expectedRows, actual: actualRows, status: actualRows === expectedRows ? 'PASS' : 'FAIL' },
      structure: { status: normalizeCreateSql(actualDdl) === normalizeCreateSql(expectedDdl) ? 'PASS' : 'FAIL', expectedDdl, actualDdl },
      engine: { expected: (expectedDdl.match(/\)\s*ENGINE\s*=\s*([A-Za-z0-9_]+)/i) || [])[1] || null, actual: actualObject.engine },
      tableCollation: actualObject.collation,
      columns: columns.map(column => ({
        name: value(column, 'Field'), type: value(column, 'Type'), nullable: value(column, 'Null'),
        key: value(column, 'Key'), default: value(column, 'Default'), extra: value(column, 'Extra'),
        collation: value(column, 'Collation')
      })),
      indexes: indexes.map(index => ({
        name: value(index, 'Key_name'), sequence: value(index, 'Seq_in_index'),
        column: value(index, 'Column_name'), nonUnique: value(index, 'Non_unique'), type: value(index, 'Index_type')
      }))
    };
    if (sourceOrderTables.has(tableName) && columns.some(column => value(column, 'Field') === 'source_order')) {
      const [[order]] = await conn.query(
        `SELECT COUNT(source_order) AS populated, COUNT(DISTINCT source_order) AS distinct_values,
                MIN(source_order) AS minimum, MAX(source_order) AS maximum FROM ${table}`
      );
      result.sourceOrder = {
        populated: Number(value(order, 'populated')), distinct: Number(value(order, 'distinct_values')),
        minimum: value(order, 'minimum'), maximum: value(order, 'maximum')
      };
    }
    tableResults.push(result);
  }

  const [constraintRows] = await conn.query(
    `SELECT tc.table_name, tc.constraint_name, tc.constraint_type,
            kcu.column_name, kcu.ordinal_position, kcu.referenced_table_name, kcu.referenced_column_name,
            rc.update_rule, rc.delete_rule
     FROM information_schema.table_constraints tc
     LEFT JOIN information_schema.key_column_usage kcu
       ON kcu.constraint_schema = tc.constraint_schema AND kcu.table_name = tc.table_name
      AND kcu.constraint_name = tc.constraint_name
     LEFT JOIN information_schema.referential_constraints rc
       ON rc.constraint_schema = tc.constraint_schema AND rc.table_name = tc.table_name
      AND rc.constraint_name = tc.constraint_name
     WHERE tc.constraint_schema = DATABASE()
     ORDER BY tc.table_name, tc.constraint_name, kcu.ordinal_position`
  );
  const constraints = constraintRows.map(row => ({
    table: value(row, 'table_name'), name: value(row, 'constraint_name'), type: value(row, 'constraint_type'),
    column: value(row, 'column_name'), sequence: value(row, 'ordinal_position'),
    referencedTable: value(row, 'referenced_table_name'), referencedColumn: value(row, 'referenced_column_name'),
    updateRule: value(row, 'update_rule'), deleteRule: value(row, 'delete_rule')
  }));
  const foreignKeys = expectedForeignKeys(definitions);
  const foreignKeyGroups = new Map();
  for (const item of constraints.filter(constraint => constraint.type === 'FOREIGN KEY')) {
    const key = `${item.table}.${item.name}`;
    if (!foreignKeyGroups.has(key)) {
      foreignKeyGroups.set(key, {
        table: item.table, name: item.name, columns: [], referencedTable: item.referencedTable,
        referencedColumns: [], updateRule: item.updateRule, deleteRule: item.deleteRule
      });
    }
    const group = foreignKeyGroups.get(key);
    group.columns.push(item.column);
    group.referencedColumns.push(item.referencedColumn);
  }
  const actualForeignKeys = [...foreignKeyGroups.values()].sort((a, b) => `${a.table}.${a.name}`.localeCompare(`${b.table}.${b.name}`));
  const foreignKeyChecks = [];
  for (const fk of actualForeignKeys) {
    const join = fk.columns.map((column, index) => `c.${quoteId(column)} = p.${quoteId(fk.referencedColumns[index])}`).join(' AND ');
    const present = fk.columns.map(column => `c.${quoteId(column)} IS NOT NULL`).join(' AND ');
    const [[orphanRow]] = await conn.query(
      `SELECT COUNT(*) AS orphan_count FROM ${quoteId(fk.table)} c
       LEFT JOIN ${quoteId(fk.referencedTable)} p ON ${join}
       WHERE ${present} AND p.${quoteId(fk.referencedColumns[0])} IS NULL`
    );
    foreignKeyChecks.push({
      name: fk.name, table: fk.table, referencedTable: fk.referencedTable,
      orphanRows: Number(value(orphanRow, 'orphan_count'))
    });
  }

  return {
    actualObjects, unexpectedObjects, missingTables, presentTables, tableResults,
    constraints, expectedForeignKeys: foreignKeys, actualForeignKeys,
    foreignKeyDefinitionsMatch: JSON.stringify(actualForeignKeys) === JSON.stringify(foreignKeys), foreignKeyChecks
  };
}

function markdownReport(data) {
  const lines = [
    '# Restore-test database read-only diagnostic', '',
    `Created: ${new Date().toISOString()}`, '',
    '## Connection identity', '',
    `- Database: ${data.identity.database}`, `- Account: ${data.identity.account}`,
    '- Host: localhost', '- Access: read-only queries only', '',
    '## Backup', '',
    `- SQL file: ${data.backup.file}`, `- SHA-256: ${data.backup.sha256}`,
    `- Expected base tables: ${EXPECTED_TABLES.length}`, '',
    '## Object inventory', '',
    `- Actual objects: ${data.database.actualObjects.length}`,
    `- Missing expected tables: ${data.database.missingTables.join(', ') || 'none'}`,
    `- Unexpected objects: ${data.database.unexpectedObjects.map(item => `${item.name} (${item.type})`).join(', ') || 'none'}`,
    '', '## Tables', ''
  ];
  for (const table of data.database.tableResults) {
    lines.push(`### ${table.name}`, '');
    if (table.status === 'MISSING') {
      lines.push(`- Status: MISSING; expected rows ${table.expectedRows}.`, '');
      continue;
    }
    lines.push(
      `- Row count: ${table.rowCount.actual} actual / ${table.rowCount.expected} expected — ${table.rowCount.status}`,
      `- Schema comparison: ${table.structure.status}`,
      `- Engine: ${table.engine.actual} (backup: ${table.engine.expected})`,
      `- Table collation: ${table.tableCollation}`
    );
    if (table.sourceOrder) lines.push(`- source_order: ${JSON.stringify(table.sourceOrder)}`);
    lines.push('', 'Columns:', '', '| Name | Type | Null | Key | Default | Extra | Collation |', '|---|---|---|---|---|---|---|');
    for (const col of table.columns) lines.push(`| ${col.name} | ${col.type} | ${col.nullable} | ${col.key} | ${String(col.default ?? 'NULL')} | ${col.extra} | ${col.collation ?? ''} |`);
    lines.push('', 'Indexes:', '', '```json', JSON.stringify(table.indexes, null, 2), '```', '');
    if (table.structure.status === 'FAIL') {
      lines.push('Backup SQL definition:', '', '```sql', table.structure.expectedDdl, '```', '', 'Actual SHOW CREATE TABLE:', '', '```sql', table.structure.actualDdl, '```', '');
    }
  }
  lines.push('## Constraints and foreign keys', '', `- Definitions match backup SQL: ${data.database.foreignKeyDefinitionsMatch ? 'PASS' : 'FAIL'}`, '', '```json', JSON.stringify({ constraints: data.database.constraints, expectedForeignKeys: data.database.expectedForeignKeys, actualForeignKeys: data.database.actualForeignKeys, integrityChecks: data.database.foreignKeyChecks }, null, 2), '```', '');
  lines.push('## Media backup', '', `- Backup directory: ${data.media.directory}`, `- Manifest files: ${data.media.expectedFiles}`, `- Database upload references: ${data.media.databaseReferenceCount}`, `- Reference count vs manifest: ${data.media.referenceCountMatchesManifest ? 'PASS' : 'FAIL'}`, `- Unresolved references: ${data.media.unresolvedReferences.join(', ') || 'none'}`, `- Reference parse errors: ${data.media.referenceErrors.join('; ') || 'none'}`, '', '| File | Size check | SHA-256 check | Status |', '|---|---|---|---|');
  for (const file of data.media.fileResults) {
    lines.push(`| ${file.path} | ${file.status === 'PASS' ? 'PASS' : 'FAIL'} | ${file.status === 'PASS' ? 'PASS' : 'FAIL'} | ${file.status} |`);
  }
  lines.push('');
  return lines.join('\n');
}

function writeUniqueReport(reportDirectory, contents) {
  fs.mkdirSync(reportDirectory, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  for (let attempt = 0; attempt < 10; attempt++) {
    const reportPath = path.join(reportDirectory, `restore-test-diagnostic-${timestamp}-${crypto.randomBytes(4).toString('hex')}.md`);
    try {
      fs.writeFileSync(reportPath, contents, { flag: 'wx', mode: 0o600 });
      return reportPath;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  throw new Error('Could not allocate a unique diagnostic report filename.');
}

async function main() {
  const config = buildTestConfig(process.env);
  const dumpPath = process.argv[2] ? path.resolve(process.argv[2]) : null;
  if (!dumpPath) throw new Error('Usage: npm run db:inspect-restore-test -- <path-to-backup.sql>');
  const backup = await verifyBackupFile(dumpPath);
  const conn = await mysql.createConnection(config);
  try {
    const [[identityRow]] = await conn.query('SELECT DATABASE() AS database_name, CURRENT_USER() AS account_name');
    const identity = { database: value(identityRow, 'database_name'), account: value(identityRow, 'account_name') };
    if (identity.database !== TEST_DATABASE || identity.account !== `${TEST_USER}@localhost`) {
      throw new Error('Connected identity is not the exact restore-test database/account. Stopping before inspection.');
    }
    const database = await inspectDatabase(conn, backup.manifest, backup.definitions);
    const media = await inspectMedia(dumpPath, conn, database.presentTables);
    const report = markdownReport({ identity, backup, database, media });
    const reportPath = writeUniqueReport(path.resolve(__dirname, '..', '..', 'migration_reports'), report);
    console.log(JSON.stringify({ status: 'COMPLETE', database: TEST_DATABASE, account: TEST_USER, report: reportPath }));
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(`[restore-test inspection not completed] ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { buildTestConfig, expectedForeignKeys, collectUploadReferences, markdownReport, writeUniqueReport };
