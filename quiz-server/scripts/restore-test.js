'use strict';

// Isolated restore verification. This module intentionally does not load ../env,
// database/mysql, the store, or any production connection configuration.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const { EXPECTED_TABLES } = require('./mysql-backup-common');
const { verifyBackupFile } = require('./verify-mysql-backup');

const TEST_DATABASE = 'friend_quiz_restore_test';
const TEST_USER = 'friend_quiz_restore_test_app';
const SOURCE_ORDER_TABLES = [
  'categories', 'question_bank', 'ad_assets', 'quizzes', 'admins',
  'auth_tokens', 'submissions', 'pending_submissions', 'audit_logs'
];
const MEDIA_TABLES = ['question_bank', 'quiz_questions', 'question_options', 'quiz_question_options', 'ad_assets', 'quizzes'];

function quoteId(value) {
  return `\`${String(value).replace(/`/g, '``')}\``;
}

function grantIdentifier(text, allowSingleQuoted = false) {
  const quoted = text.match(/^`((?:``|[^`])+)`(.*)$/s);
  if (quoted) return { value: quoted[1].replace(/``/g, '`'), rest: quoted[2] };
  if (allowSingleQuoted) {
    const singleQuoted = text.match(/^'((?:''|[^'])+)'(.*)$/s);
    if (singleQuoted) return { value: singleQuoted[1].replace(/''/g, "'"), rest: singleQuoted[2] };
  }
  const bare = text.match(/^([A-Za-z0-9_$]+)(.*)$/s);
  if (bare) return { value: bare[1], rest: bare[2] };
  return null;
}

function grantSchemaScope(scope) {
  let rest = scope.trim();
  const routine = rest.match(/^(PROCEDURE|FUNCTION)\s+/i);
  if (routine) rest = rest.slice(routine[0].length);
  const database = grantIdentifier(rest);
  if (!database || !database.rest.startsWith('.')) return null;
  rest = database.rest.slice(1);
  if (rest === '*') return routine ? null : database.value;
  const object = grantIdentifier(rest);
  if (!object || object.rest !== '') return null;
  return database.value;
}

function parseGrantStatement(rawGrant) {
  const grant = String(rawGrant);
  const match = grant.match(/^GRANT\s+(.+?)\s+ON\s+(.+?)\s+TO\s+(.+)$/i);
  if (!match) throw new Error('Unrecognized grant or role assignment; refusing to continue.');
  let recipient = match[3].trim();
  let grantOption = false;
  if (/\s+WITH\s+GRANT\s+OPTION$/i.test(recipient)) {
    recipient = recipient.replace(/\s+WITH\s+GRANT\s+OPTION$/i, '').trim();
    grantOption = true;
  }
  const user = grantIdentifier(recipient, true);
  if (!user || !user.rest.startsWith('@')) throw new Error('Malformed grant recipient; refusing to continue.');
  const host = grantIdentifier(user.rest.slice(1), true);
  if (!host || host.rest !== '' || user.value !== TEST_USER || host.value !== 'localhost') {
    throw new Error('Grant recipient does not match the restore-test account.');
  }
  return {
    privileges: match[1].trim().toUpperCase(),
    scope: match[2].trim(),
    grantOption
  };
}

function assertPrivilegeScope(globalRows, grantStatements) {
  if (!Array.isArray(globalRows) || globalRows.length === 0) {
    throw new Error('Could not verify baseline global USAGE privilege.');
  }
  for (const row of globalRows) {
    const privilege = String(row.privilege_type ?? row.PRIVILEGE_TYPE ?? '').toUpperCase();
    const grantable = String(row.is_grantable ?? row.IS_GRANTABLE ?? '').toUpperCase();
    if (privilege !== 'USAGE' || grantable !== 'NO') {
      throw new Error('Restore-test account has global privileges; refusing to continue.');
    }
  }
  if (!Array.isArray(grantStatements) || grantStatements.length === 0) {
    throw new Error('Could not verify the restore-test account grants.');
  }
  for (const rawGrant of grantStatements) {
    const { privileges, scope, grantOption } = parseGrantStatement(rawGrant);
    if (grantOption) throw new Error('Grant option is not permitted for the restore-test account.');
    if (scope === '*.*') {
      if (privileges !== 'USAGE') {
        throw new Error('Restore-test account has global privileges; refusing to continue.');
      }
      continue;
    }
    if (grantSchemaScope(scope) !== TEST_DATABASE) {
      throw new Error('Restore-test account has grants outside its dedicated database.');
    }
  }
}

function normalizeCreateSql(value) {
  let sql = String(value);
  const tableOptions = sql.match(/\)\s*ENGINE\s*=\s*[A-Z0-9_]+([\s\S]*?)(?:;\s*)?$/i)?.[1] || '';
  const defaultCharset = tableOptions.match(/\bDEFAULT\s+(?:CHARACTER\s+SET|CHARSET)\s*=\s*([A-Z0-9_]+)/i)?.[1];
  const defaultCollation = tableOptions.match(/\bCOLLATE\s*=\s*([A-Z0-9_]+)/i)?.[1];
  if (defaultCharset && defaultCollation) {
    const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const redundantCharset = new RegExp(
      `\\bCHARACTER\\s+SET\\s+${escapeRegex(defaultCharset)}(?=\\s+COLLATE\\s+${escapeRegex(defaultCollation)}\\b)`,
      'gi'
    );
    sql = sql.split(/\r?\n/).map(line =>
      /^\s+`(?:``|[^`])+`\s+/.test(line) ? line.replace(redundantCharset, '') : line
    ).join('\n');
  }
  return sql
    .replace(/\sAUTO_INCREMENT\s*=\s*\d+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/;$/, '')
    .toLowerCase();
}

function expectedPrimaryKeys(definitions) {
  const result = {};
  for (const [table, ddl] of definitions) {
    const match = ddl.match(/^CREATE TABLE\s+`[^`]+`\s*\(([\s\S]*?)\)\s*ENGINE=/i);
    const primary = match && match[1].match(/^\s*PRIMARY KEY\s*\(([^)]+)\)/im);
    if (!primary) throw new Error(`Backup table ${table} has no primary key definition.`);
    result[table] = [...primary[1].matchAll(/`([^`]+)`/g)].map(item => item[1]);
  }
  return result;
}

function expectedForeignKeys(definitions) {
  const result = [];
  const re = /CONSTRAINT\s+`([^`]+)`\s+FOREIGN KEY\s*\(([^)]+)\)\s+REFERENCES\s+`([^`]+)`\s*\(([^)]+)\)(?:\s+ON UPDATE\s+(CASCADE|RESTRICT|SET NULL|NO ACTION|SET DEFAULT))?(?:\s+ON DELETE\s+(CASCADE|RESTRICT|SET NULL|NO ACTION|SET DEFAULT))?/gi;
  for (const [table, ddl] of definitions) {
    for (const m of ddl.matchAll(re)) {
      const cols = s => [...s.matchAll(/`([^`]+)`/g)].map(x => x[1]);
      result.push({
        table, name: m[1], columns: cols(m[2]), refTable: m[3], refColumns: cols(m[4]),
        updateRule: (m[5] || 'RESTRICT').toUpperCase(), deleteRule: (m[6] || 'RESTRICT').toUpperCase()
      });
    }
  }
  return result.sort((a, b) => `${a.table}.${a.name}`.localeCompare(`${b.table}.${b.name}`));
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

function findMediaReferences(value, references) {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\/uploads\/([^\s"'<>?#]+)/g)) {
      let rel;
      try { rel = decodeURIComponent(match[1]); } catch { rel = match[1]; }
      rel = rel.replace(/\\/g, '/');
      if (!rel || rel.split('/').some(part => part === '..') || path.posix.isAbsolute(rel)) {
        throw new Error('Restored payload contains an unsafe upload path.');
      }
      references.add(rel);
    }
  } else if (Array.isArray(value)) value.forEach(item => findMediaReferences(item, references));
  else if (value && typeof value === 'object') Object.values(value).forEach(item => findMediaReferences(item, references));
}

function assertPathHasNoSymlink(targetPath) {
  const absolute = path.resolve(targetPath);
  const parsed = path.parse(absolute);
  let current = parsed.root;
  const segments = absolute.slice(parsed.root.length).split(path.sep).filter(Boolean);
  for (const segment of segments) {
    current = path.join(current, segment);
    const info = fs.lstatSync(current);
    if (info.isSymbolicLink()) throw new Error('Backup media tree contains a symbolic link; refusing to read it.');
  }
}

function assertTreeHasNoSymlinks(root) {
  const rootInfo = fs.lstatSync(root);
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error('Backup uploads path is not a plain directory.');
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const fullPath = path.join(root, entry.name);
    const info = fs.lstatSync(fullPath);
    if (info.isSymbolicLink()) throw new Error('Backup media tree contains a symbolic link; refusing to read it.');
    if (info.isDirectory()) assertTreeHasNoSymlinks(fullPath);
    else if (!info.isFile()) throw new Error('Backup media tree contains a non-regular file.');
  }
}

async function prepareMediaCopy(dumpPath) {
  const backupName = path.basename(dumpPath);
  const backupNameMatch = backupName.match(/^friend-quiz-backup-([0-9TZ.-]+)\.sql$/);
  if (!backupNameMatch) throw new Error('SQL backup filename is not a recognized timestamped backup.');
  const backupId = backupNameMatch[1];
  const backupDir = path.resolve(__dirname, '..', '..', 'database-backups', 'media', backupId);
  const manifestPath = path.join(backupDir, 'media-manifest.json');
  const sourceDir = path.join(backupDir, 'uploads');
  assertPathHasNoSymlink(backupDir);
  assertPathHasNoSymlink(manifestPath);
  assertTreeHasNoSymlinks(sourceDir);
  if (!fs.existsSync(manifestPath) || !fs.existsSync(sourceDir)) throw new Error('Matching media backup or manifest is missing.');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.checksumStatus !== 'PASS' || manifest.referencedFilesMissing !== 0 || !Array.isArray(manifest.files)) {
    throw new Error('Media manifest does not report a complete verified backup.');
  }
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'friend-quiz-restore-media-'));
  try {
    const mediaRoot = path.join(tempRoot, 'uploads');
    fs.mkdirSync(mediaRoot);
    const copiedPaths = new Set();
    for (const entry of manifest.files) {
      const rel = String(entry.path || '').replace(/\\/g, '/');
      if (!rel || rel.includes(':') || rel.split('/').some(part => !part || part === '.' || part === '..') || path.posix.isAbsolute(rel)) {
        throw new Error('Media manifest contains an unsafe relative path.');
      }
      if (copiedPaths.has(rel)) throw new Error('Media manifest contains duplicate paths.');
      copiedPaths.add(rel);
      const source = path.join(sourceDir, ...rel.split('/'));
      const destination = path.join(mediaRoot, ...rel.split('/'));
      assertPathHasNoSymlink(source);
      const sourceInfo = fs.lstatSync(source);
      if (!sourceInfo.isFile()) throw new Error(`Backup media file is not a regular file: ${rel}`);
      if (sourceInfo.size !== Number(entry.sizeBytes) || await sha256File(source) !== entry.sha256) {
        throw new Error(`Backup media checksum/size mismatch: ${rel}`);
      }
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
      if (await sha256File(destination) !== entry.sha256) throw new Error(`Temporary media copy checksum mismatch: ${rel}`);
    }
    return { mediaRoot, tempRoot, manifest };
  } catch (error) {
    try { fs.rmSync(tempRoot, { recursive: true, force: true }); } catch {}
    throw error;
  }
}

async function assertTargetOnlyIdentity(conn) {
  const [[identity]] = await conn.query('SELECT DATABASE() AS db_name, CURRENT_USER() AS account');
  if (identity.db_name !== TEST_DATABASE || identity.account !== `${TEST_USER}@localhost`) {
    throw new Error('Connected account/database identity does not match the dedicated restore-test target.');
  }
  const [roles] = await conn.query('SELECT CURRENT_ROLE() AS active_roles');
  if (roles[0].active_roles && roles[0].active_roles !== 'NONE') {
    throw new Error('Restore-test account has active roles; refusing a potentially broader privilege set.');
  }
  const [[granteeRow]] = await conn.query('SELECT CURRENT_USER() AS account');
  const accountParts = String(granteeRow.account).split('@');
  const grantee = `'${accountParts[0].replace(/'/g, "''")}'@'${accountParts.slice(1).join('@').replace(/'/g, "''")}'`;
  const [global] = await conn.query(
    'SELECT UPPER(privilege_type) AS privilege_type, UPPER(is_grantable) AS is_grantable FROM information_schema.user_privileges WHERE grantee = ?',
    [grantee]
  );
  const [grantRows] = await conn.query('SHOW GRANTS');
  const grantStatements = grantRows.map(row => Object.values(row)[0]);
  assertPrivilegeScope(global, grantStatements);
}

async function verifyForeignKeys(conn, expectedForeign) {
  const [rows] = await conn.query(
    `SELECT kcu.table_name, kcu.constraint_name, kcu.column_name, kcu.referenced_table_name,
            kcu.referenced_column_name, kcu.ordinal_position, rc.update_rule, rc.delete_rule
     FROM information_schema.key_column_usage kcu
     JOIN information_schema.referential_constraints rc
       ON rc.constraint_schema = kcu.constraint_schema AND rc.constraint_name = kcu.constraint_name
      AND rc.table_name = kcu.table_name
     WHERE kcu.table_schema = DATABASE() AND kcu.referenced_table_name IS NOT NULL
     ORDER BY kcu.table_name, kcu.constraint_name, kcu.ordinal_position`
  );
  const grouped = new Map();
  for (const row of rows) {
    const key = `${row.table_name}.${row.constraint_name}`;
    if (!grouped.has(key)) grouped.set(key, { table: row.table_name, name: row.constraint_name, columns: [], refTable: row.referenced_table_name, refColumns: [], updateRule: String(row.update_rule).toUpperCase(), deleteRule: String(row.delete_rule).toUpperCase() });
    grouped.get(key).columns.push(row.column_name);
    grouped.get(key).refColumns.push(row.referenced_column_name);
  }
  const actual = [...grouped.values()].sort((a, b) => `${a.table}.${a.name}`.localeCompare(`${b.table}.${b.name}`));
  if (JSON.stringify(actual) !== JSON.stringify(expectedForeign)) throw new Error('Restored foreign-key definitions differ from the SQL dump.');

  for (const fk of actual) {
    const join = fk.columns.map((col, i) => `c.${quoteId(col)} = p.${quoteId(fk.refColumns[i])}`).join(' AND ');
    const childPresent = fk.columns.map(col => `c.${quoteId(col)} IS NOT NULL`).join(' AND ');
    const [[orphan]] = await conn.query(
      `SELECT COUNT(*) AS n FROM ${quoteId(fk.table)} c LEFT JOIN ${quoteId(fk.refTable)} p ON ${join}
       WHERE ${childPresent} AND p.${quoteId(fk.refColumns[0])} IS NULL`
    );
    if (Number(orphan.n)) throw new Error(`Foreign-key integrity check failed for ${fk.table}.${fk.name}.`);
  }
  return actual.length;
}

async function main() {
  const required = ['MYSQL_RESTORE_TEST_HOST', 'MYSQL_RESTORE_TEST_DATABASE', 'MYSQL_RESTORE_TEST_USER', 'MYSQL_RESTORE_TEST_PASSWORD'];
  const missing = required.filter(key => !process.env[key]);
  if (missing.length) throw new Error(`Configure the test-only connection variables first (${missing.join(', ')} missing).`);
  if (process.env.MYSQL_RESTORE_TEST_HOST !== 'localhost') throw new Error('Restore-test host must be exactly localhost.');
  if (process.env.MYSQL_RESTORE_TEST_DATABASE !== TEST_DATABASE) throw new Error(`Restore destination must be exactly ${TEST_DATABASE}.`);
  if (process.env.MYSQL_RESTORE_TEST_USER !== TEST_USER) throw new Error(`Restore must use ${TEST_USER}.`);
  const port = Number(process.env.MYSQL_RESTORE_TEST_PORT || 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Restore-test port must be a valid TCP port.');

  const dumpPath = process.argv[2] ? path.resolve(process.argv[2]) : null;
  if (!dumpPath) throw new Error('Usage: npm run db:restore-test -- <path-to-verified-backup.sql>');
  const { manifest, definitions, statements } = await verifyBackupFile(dumpPath);
  if (manifest.database !== 'friend_quiz' || manifest.expectedTableCount !== EXPECTED_TABLES.length) {
    throw new Error('Backup manifest does not match the expected Friend Quiz snapshot.');
  }
  const objectCounts = manifest.programmableObjectsAtVerification || {};
  if (['views', 'triggers', 'routines', 'events'].some(name => Number(objectCounts[name]) !== 0)) {
    throw new Error('Backup manifest reports programmable database objects; refusing an unreviewed restore.');
  }
  for (const table of EXPECTED_TABLES) {
    if (!Number.isSafeInteger(Number(manifest.rowCountsAtVerification?.[table])) || Number(manifest.rowCountsAtVerification[table]) < 0) {
      throw new Error(`Backup manifest has no valid row count for ${table}.`);
    }
  }
  const expectedPks = expectedPrimaryKeys(definitions);
  const expectedFks = expectedForeignKeys(definitions);

  const config = {
    host: 'localhost', port, database: TEST_DATABASE, user: TEST_USER,
    password: process.env.MYSQL_RESTORE_TEST_PASSWORD,
    charset: 'utf8mb4', dateStrings: true, timezone: 'Z', multipleStatements: false,
    allowPublicKeyRetrieval: true
  };
  let conn;
  let media;
  let completed = false;
  try {
    conn = await mysql.createConnection(config);
    await assertTargetOnlyIdentity(conn);
    const [[emptyCheck]] = await conn.query(
      `SELECT
         (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()) AS tables_and_views,
         (SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema = DATABASE()) AS routines,
         (SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema = DATABASE()) AS triggers,
         (SELECT COUNT(*) FROM information_schema.events WHERE event_schema = DATABASE()) AS events`
    );
    if (Object.values(emptyCheck).some(value => Number(value) !== 0)) {
      throw new Error('Restore destination contains database objects; refusing to import.');
    }

    media = await prepareMediaCopy(dumpPath);
    for (const statement of statements) await conn.query(statement);

    const [tableRows] = await conn.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name`
    );
    const names = tableRows.map(row => row.TABLE_NAME).sort();
    if (JSON.stringify(names) !== JSON.stringify([...EXPECTED_TABLES].sort())) throw new Error('Restored table list differs from the expected 20 tables.');

    const counts = {};
    const sourceOrder = {};
    for (const tableName of EXPECTED_TABLES) {
      const table = quoteId(tableName);
      const [[count]] = await conn.query(`SELECT COUNT(*) AS n FROM ${table}`);
      counts[tableName] = Number(count.n);
      if (counts[tableName] !== Number(manifest.rowCountsAtVerification[tableName])) {
        throw new Error(`Restored row count differs from backup manifest for ${tableName}.`);
      }
      const [[create]] = await conn.query(`SHOW CREATE TABLE ${table}`);
      if (normalizeCreateSql(create['Create Table']) !== normalizeCreateSql(definitions.get(tableName))) {
        throw new Error(`Restored table structure differs from backup SQL for ${tableName}.`);
      }
      const [pkRows] = await conn.query(`SHOW KEYS FROM ${table} WHERE Key_name = 'PRIMARY' ORDER BY Seq_in_index`);
      const actualPk = pkRows.map(row => row.Column_name);
      if (JSON.stringify(actualPk) !== JSON.stringify(expectedPks[tableName])) throw new Error(`Primary-key definition differs for ${tableName}.`);

      if (SOURCE_ORDER_TABLES.includes(tableName)) {
        const [columns] = await conn.query(`SHOW COLUMNS FROM ${table} LIKE 'source_order'`);
        if (columns.length !== 1) throw new Error(`Expected source_order column is missing from ${tableName}.`);
        const [[order]] = await conn.query(
          `SELECT COUNT(source_order) AS populated, COUNT(DISTINCT source_order) AS distinct_values,
                  MIN(source_order) AS minimum, MAX(source_order) AS maximum FROM ${table}`
        );
        if (Number(order.populated) !== Number(order.distinct_values)) throw new Error(`Duplicate source_order values found in ${tableName}.`);
        sourceOrder[tableName] = { populated: Number(order.populated), minimum: order.minimum, maximum: order.maximum };
      }
    }

    const foreignKeyCount = await verifyForeignKeys(conn, expectedFks);
    const [[answerRefs]] = await conn.query(
      `SELECT COUNT(*) AS n FROM submission_answers a
       LEFT JOIN submissions s ON s.submission_id = a.submission_id
       WHERE s.submission_id IS NULL`
    );
    if (Number(answerRefs.n)) throw new Error('Submission-answer rows contain missing submission references.');
    const [[questionRefs]] = await conn.query(
      `SELECT COUNT(*) AS n FROM submission_answers a
       LEFT JOIN quiz_questions q ON q.quiz_id = a.quiz_id AND q.quiz_question_id = a.question_id
       WHERE a.quiz_id IS NOT NULL AND a.question_id IS NOT NULL AND q.quiz_question_id IS NULL`
    );
    if (Number(questionRefs.n)) throw new Error('Submission-answer rows contain missing question references.');

    const [jsonColumns] = await conn.query(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema = DATABASE() AND data_type = 'json' ORDER BY table_name, ordinal_position`
    );
    for (const column of jsonColumns) {
      const [[invalid]] = await conn.query(
        `SELECT COUNT(*) AS n FROM ${quoteId(column.TABLE_NAME)}
         WHERE ${quoteId(column.COLUMN_NAME)} IS NOT NULL AND JSON_VALID(${quoteId(column.COLUMN_NAME)}) = 0`
      );
      if (Number(invalid.n)) throw new Error(`Invalid nested JSON payloads found in ${column.TABLE_NAME}.${column.COLUMN_NAME}.`);
    }

    const references = new Set();
    for (const tableName of MEDIA_TABLES) {
      const [payloadRows] = await conn.query(`SELECT raw_payload FROM ${quoteId(tableName)}`);
      for (const row of payloadRows) {
        const payload = typeof row.raw_payload === 'string' ? JSON.parse(row.raw_payload) : row.raw_payload;
        findMediaReferences(payload, references);
      }
    }
    for (const rel of references) {
      const absolute = path.resolve(media.mediaRoot, ...rel.split('/'));
      if (!absolute.startsWith(`${path.resolve(media.mediaRoot)}${path.sep}`) || !fs.existsSync(absolute)) {
        throw new Error(`Restored database upload reference is missing from the temporary media copy: ${rel}`);
      }
    }
    if (references.size !== Number(media.manifest.referencedLocalFiles)) {
      throw new Error('Restored upload-reference count differs from the media backup manifest.');
    }

    completed = true;
    console.log(JSON.stringify({
      status: 'PASS', database: TEST_DATABASE, account: TEST_USER, tables: names.length,
      rowCounts: counts, primaryKeys: Object.keys(expectedPks).length, foreignKeys: foreignKeyCount,
      submissionReferences: 'PASS', sourceOrder, mediaFiles: media.manifest.files.length,
      jsonColumnsValidated: jsonColumns.length, mediaReferences: references.size, mediaTempDirectory: media.tempRoot
    }));
  } finally {
    if (!completed && media) { try { fs.rmSync(media.tempRoot, { recursive: true, force: true }); } catch {} }
    if (conn) await conn.end();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(`[restore test not completed] ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { assertPrivilegeScope, normalizeCreateSql };
