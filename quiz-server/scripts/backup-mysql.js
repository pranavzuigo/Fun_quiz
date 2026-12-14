'use strict';

require('../env');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { assertMysqlConfig, createMysqlPool } = require('../database/mysql');
const {
  BACKUP_ROOT, EXPECTED_TABLES, runId, assertBackupRoot,
  createClientOptionFile, utilityPath, childEnvironment
} = require('./mysql-backup-common');

const sha256File = file => new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(file);
  stream.on('data', chunk => hash.update(chunk));
  stream.on('error', reject);
  stream.on('end', () => resolve(hash.digest('hex')));
});

async function main() {
  const config = assertMysqlConfig();
  if (config.MYSQL_DATABASE !== 'friend_quiz') throw new Error('Backup refuses any database except friend_quiz.');
  assertBackupRoot();

  const id = runId();
  const dir = path.join(BACKUP_ROOT, 'mysql');
  const dumpPath = path.join(dir, `friend-quiz-backup-${id}.sql`);
  const partialPath = `${dumpPath}.partial`;
  const manifestPath = `${dumpPath}.manifest.json`;
  fs.mkdirSync(dir, { recursive: true });
  for (const file of [dumpPath, partialPath, manifestPath]) {
    if (fs.existsSync(file)) throw new Error(`Refusing to overwrite existing backup file: ${path.basename(file)}`);
  }

  const pool = createMysqlPool({ connectionLimit: 1, dateStrings: true });
  let optionFile;
  let outputFd;
  try {
    const [tableRows] = await pool.query(
      `SELECT table_name, engine FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name`
    );
    const tableNames = tableRows.map(row => row.TABLE_NAME).sort();
    const missingTables = EXPECTED_TABLES.filter(table => !tableNames.includes(table));
    const unexpectedTables = tableNames.filter(table => !EXPECTED_TABLES.includes(table));
    if (missingTables.length || unexpectedTables.length) {
      throw new Error(`Database table inventory differs from the expected 20-table schema (missing ${missingTables.length}, unexpected ${unexpectedTables.length}).`);
    }
    const nonTransactional = tableRows.filter(row => String(row.ENGINE).toLowerCase() !== 'innodb');
    if (nonTransactional.length) throw new Error('Consistent single-transaction backup requires every base table to use InnoDB.');

    const [[objects]] = await pool.query(
      `SELECT
        (SELECT COUNT(*) FROM information_schema.views WHERE table_schema = DATABASE()) AS views,
        (SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema = DATABASE()) AS triggers,
        (SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema = DATABASE()) AS routines,
        (SELECT COUNT(*) FROM information_schema.events WHERE event_schema = DATABASE()) AS events`
    );
    const counts = {};
    for (const table of EXPECTED_TABLES) {
      const [[row]] = await pool.query(`SELECT COUNT(*) AS rows_count FROM \`${table}\``);
      counts[table] = Number(row.rows_count);
    }

    optionFile = createClientOptionFile(config);
    const dumpExe = utilityPath('MYSQLDUMP_PATH', 'mysqldump.exe', [
      'C:\\Program Files\\MySQL\\MySQL Server 9.6\\bin\\mysqldump.exe',
      'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe'
    ]);
    const args = [
      `--defaults-extra-file=${optionFile.file}`,
      '--single-transaction', '--quick', '--skip-lock-tables', '--no-tablespaces',
      '--hex-blob', '--default-character-set=utf8mb4', '--set-gtid-purged=OFF'
    ];
    if (Number(objects.routines)) args.push('--routines');
    if (Number(objects.events)) args.push('--events');
    if (!Number(objects.triggers)) args.push('--skip-triggers');
    args.push('friend_quiz');

    outputFd = fs.openSync(partialPath, 'wx', 0o600);
    const result = spawnSync(dumpExe, args, {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['ignore', outputFd, 'pipe'],
      env: childEnvironment()
    });
    fs.closeSync(outputFd);
    outputFd = null;
    if (result.error) throw new Error(`mysqldump could not run (${result.error.code || 'execution error'}).`);
    if (result.status !== 0) {
      const detail = String(result.stderr || '').replace(config.MYSQL_PASSWORD, '[redacted]').trim().slice(-1000);
      throw new Error(`mysqldump failed with exit code ${result.status}${detail ? `: ${detail}` : '.'}`);
    }

    const stat = fs.statSync(partialPath);
    if (!stat.size) throw new Error('The SQL dump is empty.');
    const dump = fs.readFileSync(partialPath, 'utf8');
    const dumpedTables = [...dump.matchAll(/CREATE TABLE\s+`([^`]+)`/g)].map(match => match[1]).sort();
    const absent = EXPECTED_TABLES.filter(table => !dumpedTables.includes(table));
    if (absent.length) throw new Error(`SQL dump is missing ${absent.length} expected table definitions.`);
    if (/^\s*(?:CREATE\s+DATABASE|DROP\s+DATABASE|USE\s+`?friend_quiz`?)\b/im.test(dump)) {
      throw new Error('Dump contains production database selection/creation statements; refusing this backup format.');
    }

    const checksum = await sha256File(partialPath);
    fs.renameSync(partialPath, dumpPath);
    const manifest = {
      createdAt: new Date().toISOString(),
      database: 'friend_quiz',
      backupFile: path.basename(dumpPath),
      sizeBytes: stat.size,
      sha256: checksum,
      expectedTableCount: EXPECTED_TABLES.length,
      tables: EXPECTED_TABLES,
      rowCountsAtVerification: counts,
      programmableObjectsAtVerification: {
        views: Number(objects.views), triggers: Number(objects.triggers),
        routines: Number(objects.routines), events: Number(objects.events)
      },
      consistency: 'mysqldump --single-transaction; requires all tables to be InnoDB'
    };
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ status: 'PASS', database: 'friend_quiz', file: dumpPath, sizeBytes: stat.size, sha256: checksum, tables: dumpedTables.length, manifest: manifestPath }));
  } finally {
    if (outputFd !== null && outputFd !== undefined) { try { fs.closeSync(outputFd); } catch {} }
    if (optionFile) { try { fs.rmSync(optionFile.dir, { recursive: true, force: true }); } catch {} }
    await pool.end();
  }
}

main().catch(error => {
  console.error(`[backup failed] ${error.message}`);
  process.exitCode = 1;
});
