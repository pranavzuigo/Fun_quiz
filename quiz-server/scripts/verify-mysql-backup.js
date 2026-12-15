'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { BACKUP_ROOT, EXPECTED_TABLES } = require('./mysql-backup-common');

async function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function stripComments(sql) {
  let out = '';
  for (let i = 0; i < sql.length;) {
    const c = sql[i];
    if (c === "'" || c === '"' || c === '`') {
      const quote = c;
      const start = i++;
      let closed = false;
      while (i < sql.length) {
        if (sql[i] === '\\') { i += 2; continue; }
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) { i += 2; continue; }
          i++;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) throw new Error('Unterminated quote in SQL dump.');
      out += sql.slice(start, i);
      continue;
    }
    if (c === '#' || (c === '-' && sql[i + 1] === '-' && /[\s\x00-\x20]/.test(sql[i + 2] || ' '))) {
      const end = sql.indexOf('\n', i);
      out += '\n';
      i = end < 0 ? sql.length : end + 1;
      continue;
    }
    if (c === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      if (end < 0) throw new Error('Unterminated block comment in SQL dump.');
      let body = sql.slice(i + 2, end);
      if (body.startsWith('!') || body.startsWith('M!')) {
        body = body.startsWith('M!') ? body.slice(2) : body.slice(1);
        body = body.replace(/^\s*\d{5,6}\s*/, '');
        out += `\n${stripComments(body)}\n`;
      }
      i = end + 2;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

function splitStatements(sql) {
  const statements = [];
  let start = 0;
  let quote = null;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) {
        if (sql[i + 1] === quote) { i++; continue; }
        quote = null;
      }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === ';') {
      const statement = sql.slice(start, i).trim();
      if (statement) statements.push(statement);
      start = i + 1;
    }
  }
  if (quote) throw new Error('Unterminated quoted value in SQL dump.');
  const tail = sql.slice(start).trim();
  if (tail) statements.push(tail);
  return statements;
}

function tokenize(statement) {
  const tokens = [];
  for (let i = 0; i < statement.length;) {
    const c = statement[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '`' || c === "'" || c === '"') {
      const quote = c;
      const start = i++;
      let value = '';
      let closed = false;
      while (i < statement.length) {
        if (statement[i] === '\\' && quote !== '`') {
          value += statement[i + 1] || '';
          i += 2;
          continue;
        }
        if (statement[i] === quote) {
          if (statement[i + 1] === quote) { value += quote; i += 2; continue; }
          i++;
          closed = true;
          break;
        }
        value += statement[i++];
      }
      if (!closed) throw new Error('Unterminated quoted token in SQL dump.');
      tokens.push({ type: quote === '`' ? 'id' : 'string', value, raw: statement.slice(start, i) });
      continue;
    }
    const hex = statement.slice(i).match(/^0x[0-9a-f]+/i);
    if (hex) { tokens.push({ type: 'number', value: hex[0].toLowerCase() }); i += hex[0].length; continue; }
    const number = statement.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i);
    if (number) { tokens.push({ type: 'number', value: number[0] }); i += number[0].length; continue; }
    const word = statement.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
    if (word) { tokens.push({ type: 'word', value: word[0].toUpperCase() }); i += word[0].length; continue; }
    if (statement.startsWith('@@', i)) { tokens.push({ type: 'symbol', value: '@@' }); i += 2; continue; }
    tokens.push({ type: 'symbol', value: c });
    i++;
  }
  return tokens;
}

function tokenIs(token, value) {
  return !!token && token.value === value;
}

function tokenIdentifier(token) {
  return !!token && (token.type === 'id' || token.type === 'word');
}

function rejectQualifiedIdentifiers(tokens, isSet) {
  if (isSet) return;
  for (let i = 0; i + 2 < tokens.length; i++) {
    if (tokenIdentifier(tokens[i]) && tokenIs(tokens[i + 1], '.') && tokenIdentifier(tokens[i + 2])) {
      throw new Error('SQL dump contains a schema-qualified identifier; refusing to import.');
    }
  }
}

function assertExpectedTable(token, expectedTables) {
  if (!tokenIdentifier(token) || !expectedTables.includes(token.value.toLowerCase())) {
    throw new Error('SQL dump references an unexpected table; refusing to import.');
  }
}

function validateSet(tokens) {
  if (tokenIs(tokens[1], 'NAMES')) {
    if (tokens.length !== 3 || tokens[2]?.value !== 'UTF8MB4') throw new Error('Unsupported SET NAMES statement.');
    return;
  }
  let i = 1;
  while (i < tokens.length) {
    let leftName;
    let userVariable = false;
    if (tokenIs(tokens[i], '@') || tokenIs(tokens[i], '@@')) {
      const marker = tokens[i++].value;
      userVariable = marker === '@';
      if (marker === '@@' && tokenIs(tokens[i], 'GLOBAL')) throw new Error('Global SET statements are forbidden.');
      if (marker === '@@' && tokenIs(tokens[i], 'SESSION')) i++;
      if (marker === '@@' && tokenIs(tokens[i], '.')) i++;
      if (!tokenIdentifier(tokens[i])) throw new Error('Unsupported SET variable.');
      leftName = tokens[i++].value;
    } else {
      if (!tokenIdentifier(tokens[i])) throw new Error('Unsupported SET assignment.');
      leftName = tokens[i++].value;
    }
    if (!userVariable && !['TIME_ZONE', 'UNIQUE_CHECKS', 'FOREIGN_KEY_CHECKS', 'SQL_MODE', 'SQL_NOTES', 'CHARACTER_SET_CLIENT', 'CHARACTER_SET_RESULTS', 'COLLATION_CONNECTION'].includes(leftName)) {
      throw new Error('SET attempts to change an unapproved session variable.');
    }
    if (!tokenIs(tokens[i++], '=')) throw new Error('Unsupported SET assignment.');
    if (tokenIs(tokens[i], '+') || tokenIs(tokens[i], '-')) i++;
    if (tokenIs(tokens[i], '@') || tokenIs(tokens[i], '@@')) {
      const marker = tokens[i++].value;
      if (marker === '@@' && tokenIs(tokens[i], 'GLOBAL')) throw new Error('Global SET statements are forbidden.');
      if (marker === '@@' && tokenIs(tokens[i], 'SESSION')) i++;
      if (marker === '@@' && tokenIs(tokens[i], '.')) i++;
      if (!tokenIdentifier(tokens[i++])) throw new Error('Unsupported SET value.');
    } else if (tokens[i]?.type === 'string' || tokens[i]?.type === 'number' ||
               (tokens[i]?.type === 'word' && (
                 ['ON', 'OFF', 'NULL', 'TRUE', 'FALSE'].includes(tokens[i].value) ||
                 (leftName.startsWith('CHARACTER_SET_') && tokens[i].value === 'UTF8MB4')
               ))) {
      const rhs = tokens[i];
      if (leftName === 'SQL_MODE' && !(rhs.type === 'string' && rhs.value === 'NO_AUTO_VALUE_ON_ZERO')) {
        throw new Error('Only the backup’s safe SQL_MODE value is permitted.');
      }
      if (leftName === 'TIME_ZONE' && !(rhs.type === 'string' && rhs.value === '+00:00')) {
        throw new Error('Only the backup’s UTC time zone is permitted.');
      }
      if (leftName.startsWith('CHARACTER_SET_') && !(rhs.type === 'word' && rhs.value === 'UTF8MB4')) {
        throw new Error('Only utf8mb4 character-set changes are permitted.');
      }
      i++;
    } else {
      throw new Error('SET value is not a safe literal or session variable.');
    }
    if (i === tokens.length) return;
    if (!tokenIs(tokens[i++], ',')) throw new Error('Unsupported SET syntax.');
  }
  throw new Error('Empty SET statement.');
}

function validateInsert(tokens, expectedTables) {
  let i = 0;
  if (!tokenIs(tokens[i++], 'INSERT') || !tokenIs(tokens[i++], 'INTO')) throw new Error('Unsupported INSERT statement.');
  assertExpectedTable(tokens[i++], expectedTables);
  if (tokenIs(tokens[i], '(')) {
    i++;
    if (!tokenIdentifier(tokens[i++])) throw new Error('Invalid INSERT column list.');
    while (tokenIs(tokens[i], ',')) {
      i++;
      if (!tokenIdentifier(tokens[i++])) throw new Error('Invalid INSERT column list.');
    }
    if (!tokenIs(tokens[i++], ')')) throw new Error('Invalid INSERT column list.');
  }
  if (!tokenIs(tokens[i++], 'VALUES')) throw new Error('Only literal INSERT ... VALUES statements are permitted.');
  const parseValue = () => {
    if (tokenIs(tokens[i], '+') || tokenIs(tokens[i], '-')) i++;
    const token = tokens[i++];
    if (!token) throw new Error('Incomplete INSERT value.');
    if (token.type === 'string' || token.type === 'number') return;
    if (token.type === 'word' && ['NULL', 'TRUE', 'FALSE'].includes(token.value)) return;
    if (token.type === 'word' && (/^_[A-Z0-9]+$/.test(token.value) || ['X', 'B'].includes(token.value)) && tokens[i]?.type === 'string') { i++; return; }
    throw new Error('Non-literal or unsupported INSERT value; refusing to import.');
  };
  let rows = 0;
  while (i < tokens.length) {
    if (!tokenIs(tokens[i++], '(')) throw new Error('Invalid INSERT row.');
    parseValue();
    while (tokenIs(tokens[i], ',')) { i++; parseValue(); }
    if (!tokenIs(tokens[i++], ')')) throw new Error('Invalid INSERT row.');
    rows++;
    if (i === tokens.length) break;
    if (!tokenIs(tokens[i++], ',')) throw new Error('Unexpected token after INSERT row.');
  }
  if (!rows) throw new Error('INSERT contains no rows.');
}

function validateStatements(statements, expectedTables = EXPECTED_TABLES) {
  const seenCreates = new Set();
  for (const statement of statements) {
    const tokens = tokenize(statement);
    const head = tokens[0]?.value;
    rejectQualifiedIdentifiers(tokens, head === 'SET');
    if (head === 'USE' || ['CREATE DATABASE', 'ALTER DATABASE', 'DROP DATABASE', 'CREATE SCHEMA', 'ALTER SCHEMA', 'DROP SCHEMA'].includes(`${head} ${tokens[1]?.value}`)) {
      throw new Error('Database selection or database-level DDL is forbidden in the SQL dump.');
    }
    if (head === 'SET') {
      validateSet(tokens);
      continue;
    }
    if (head === 'DROP' && tokenIs(tokens[1], 'TABLE')) {
      let i = 2;
      if (tokenIs(tokens[i], 'IF')) {
        if (!tokenIs(tokens[i + 1], 'EXISTS')) throw new Error('Unsupported DROP TABLE syntax.');
        i += 2;
      }
      assertExpectedTable(tokens[i++], expectedTables);
      while (i < tokens.length) {
        if (!tokenIs(tokens[i++], ',')) throw new Error('Unsupported DROP TABLE syntax.');
        assertExpectedTable(tokens[i++], expectedTables);
      }
      continue;
    }
    if (head === 'CREATE' && tokenIs(tokens[1], 'TABLE')) {
      assertExpectedTable(tokens[2], expectedTables);
      if (!tokenIs(tokens[3], '(')) throw new Error('Only ordinary CREATE TABLE statements are permitted.');
      const engineAt = tokens.findIndex((token, index) => index > 3 && tokenIs(token, 'ENGINE'));
      if (engineAt < 0 || !tokenIs(tokens[engineAt + 1], '=') || !tokenIs(tokens[engineAt + 2], 'INNODB')) {
        throw new Error('Only InnoDB table definitions are permitted.');
      }
      if (tokens.some(token => ['CONNECTION', 'TABLESPACE', 'DIRECTORY', 'ENCRYPTION'].includes(token.value))) {
        throw new Error('External storage or tablespace options are forbidden in table definitions.');
      }
      if (seenCreates.has(tokens[2].value.toLowerCase())) throw new Error('Duplicate table definition in SQL dump.');
      seenCreates.add(tokens[2].value.toLowerCase());
      continue;
    }
    if (head === 'LOCK' && tokenIs(tokens[1], 'TABLES')) {
      let i = 2;
      while (i < tokens.length) {
        assertExpectedTable(tokens[i++], expectedTables);
        if (!['WRITE', 'READ'].includes(tokens[i++]?.value)) throw new Error('Unsupported LOCK TABLES clause.');
        if (i === tokens.length) break;
        if (!tokenIs(tokens[i++], ',')) throw new Error('Unsupported LOCK TABLES syntax.');
      }
      continue;
    }
    if (head === 'UNLOCK' && tokenIs(tokens[1], 'TABLES') && tokens.length === 2) continue;
    if (head === 'ALTER' && tokenIs(tokens[1], 'TABLE')) {
      assertExpectedTable(tokens[2], expectedTables);
      if (tokens.length === 5 && ['ENABLE', 'DISABLE'].includes(tokens[3]?.value) && tokenIs(tokens[4], 'KEYS')) continue;
      throw new Error('Only mysqldump ENABLE/DISABLE KEYS statements are permitted.');
    }
    if (head === 'INSERT') { validateInsert(tokens, expectedTables); continue; }
    if ((head === 'START' && tokenIs(tokens[1], 'TRANSACTION') && tokens.length === 2) || (head === 'COMMIT' && tokens.length === 1)) continue;
    throw new Error(`Unsupported SQL statement in backup (${head || 'empty'}); refusing to import.`);
  }
  if (seenCreates.size !== expectedTables.length || expectedTables.some(table => !seenCreates.has(table))) {
    throw new Error('SQL dump does not define exactly the expected tables.');
  }
  return statements;
}

function parseDefinitions(sql) {
  const definitions = new Map();
  const expression = /^CREATE TABLE\s+`([^`]+)`\s*\(([\s\S]*?)\)\s*ENGINE=[^;]+;/gim;
  for (const match of sql.matchAll(expression)) definitions.set(match[1], match[0]);
  if (definitions.size !== EXPECTED_TABLES.length) throw new Error('Could not parse every table definition from the SQL dump.');
  return definitions;
}

async function verifyBackupFile(inputFile) {
  let file = inputFile ? path.resolve(inputFile) : null;
  if (!file) {
    const dir = path.join(BACKUP_ROOT, 'mysql');
    const candidates = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter(name => /^friend-quiz-backup-.*\.sql$/.test(name)).sort().reverse()
      : [];
    file = candidates.length ? path.join(dir, candidates[0]) : null;
  }
  if (!file || !fs.existsSync(file)) throw new Error('Provide an existing SQL backup path or create a backup first.');
  const manifestPath = `${file}.manifest.json`;
  if (!fs.existsSync(manifestPath)) throw new Error('Backup manifest is missing.');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.database !== 'friend_quiz' || manifest.backupFile !== path.basename(file)) throw new Error('Manifest does not identify this Friend Quiz backup.');
  if (manifest.expectedTableCount !== EXPECTED_TABLES.length ||
      !Array.isArray(manifest.tables) || JSON.stringify([...manifest.tables].sort()) !== JSON.stringify([...EXPECTED_TABLES].sort())) {
    throw new Error('Backup manifest table inventory does not match the expected schema.');
  }
  for (const table of EXPECTED_TABLES) {
    if (!Number.isSafeInteger(Number(manifest.rowCountsAtVerification?.[table])) || Number(manifest.rowCountsAtVerification[table]) < 0) {
      throw new Error(`Backup manifest has no valid row count for ${table}.`);
    }
  }

  const stat = fs.statSync(file);
  if (!stat.size || stat.size !== Number(manifest.sizeBytes)) throw new Error('Backup is empty or its file size differs from the manifest.');
  const checksum = await sha256File(file);
  if (checksum !== manifest.sha256) throw new Error('SHA-256 checksum mismatch.');
  const rawSql = fs.readFileSync(file, 'utf8');
  const executableSql = stripComments(rawSql);
  const statements = validateStatements(splitStatements(executableSql));
  const definitions = parseDefinitions(rawSql);
  return { manifest, file, definitions, statements, sizeBytes: stat.size, sha256: checksum, tables: definitions.size };
}

async function main() {
  const result = await verifyBackupFile(process.argv[2]);
  console.log(JSON.stringify({
    status: 'PASS', database: result.manifest.database, file: result.file,
    sizeBytes: result.sizeBytes, sha256: result.sha256, tables: result.tables,
    executableStatements: result.statements.length, createdAt: result.manifest.createdAt
  }));
}

if (require.main === module) {
  main().catch(error => {
    console.error(`[backup verification failed] ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { verifyBackupFile, parseDefinitions, stripComments, splitStatements, tokenize, validateStatements };
