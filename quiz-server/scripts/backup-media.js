'use strict';

require('../env');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('../store');
const { createMysqlPool } = require('../database/mysql');
const { BACKUP_ROOT, runId, assertBackupRoot, isInside } = require('./mysql-backup-common');

function walkFiles(root, dir = root) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Uploads directory contains a symbolic link; refusing to follow it.');
    if (entry.isDirectory()) files.push(...walkFiles(root, full));
    else if (entry.isFile()) files.push({ full, relative: path.relative(root, full).split(path.sep).join('/') });
  }
  return files;
}

function collectUploadReferences(value, refs) {
  if (typeof value === 'string') {
    for (const match of value.matchAll(/\/uploads\/([^\s"'<>?#]+)/g)) {
      let rel;
      try { rel = decodeURIComponent(match[1]); } catch { rel = match[1]; }
      if (rel && !rel.includes('..') && !path.isAbsolute(rel)) refs.add(rel.replace(/\\/g, '/'));
    }
  } else if (Array.isArray(value)) value.forEach(item => collectUploadReferences(item, refs));
  else if (value && typeof value === 'object') Object.values(value).forEach(item => collectUploadReferences(item, refs));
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

async function main() {
  assertBackupRoot();
  const source = path.resolve(store.UPLOAD_DIR);
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error('Uploads directory does not exist.');
  const id = runId();
  const target = path.join(BACKUP_ROOT, 'media', id);
  if (!isInside(BACKUP_ROOT, target) || fs.existsSync(target)) throw new Error('Refusing an invalid or pre-existing media backup destination.');

  const pool = createMysqlPool({ connectionLimit: 1 });
  let completed = false;
  try {
    const referenced = new Set();
    for (const table of ['question_bank', 'quiz_questions', 'question_options', 'quiz_question_options', 'ad_assets', 'quizzes']) {
      const [rows] = await pool.query(`SELECT raw_payload FROM \`${table}\``);
      for (const row of rows) {
        const payload = typeof row.raw_payload === 'string' ? JSON.parse(row.raw_payload) : row.raw_payload;
        collectUploadReferences(payload, referenced);
      }
    }

    const missing = [...referenced].filter(rel => !fs.existsSync(path.join(source, rel)));
    if (missing.length) throw new Error(`${missing.length} media file(s) referenced by MySQL are missing from uploads.`);

    fs.mkdirSync(path.dirname(target), { recursive: true });
    const mediaTarget = path.join(target, 'uploads');
    fs.cpSync(source, mediaTarget, { recursive: true, errorOnExist: true, force: false, dereference: false });
    const originals = walkFiles(source);
    const copies = walkFiles(mediaTarget);
    if (originals.length !== copies.length) throw new Error('Copied media file count does not match uploads.');

    const copyByName = new Map(copies.map(file => [file.relative, file.full]));
    const manifestFiles = [];
    for (const file of originals) {
      const copy = copyByName.get(file.relative);
      if (!copy || await sha256File(file.full) !== await sha256File(copy)) throw new Error(`Media checksum mismatch for ${file.relative}.`);
      manifestFiles.push({ path: file.relative, sizeBytes: fs.statSync(file.full).size, sha256: await sha256File(file.full) });
    }

    const manifest = {
      createdAt: new Date().toISOString(),
      sourceDirectory: 'uploads',
      backupDirectory: mediaTarget,
      files: manifestFiles,
      referencedLocalFiles: referenced.size,
      referencedFilesMissing: missing.length,
      checksumStatus: 'PASS'
    };
    fs.writeFileSync(path.join(target, 'media-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    completed = true;
    console.log(JSON.stringify({ status: 'PASS', directory: mediaTarget, files: copies.length, referencedFiles: referenced.size, missingReferences: 0, manifest: path.join(target, 'media-manifest.json') }));
  } finally {
    await pool.end();
    if (!completed && fs.existsSync(target)) {
      // This target is created exclusively by this run and was verified absent above.
      try { fs.rmSync(target, { recursive: true, force: true }); } catch {}
    }
  }
}

main().catch(error => {
  console.error(`[media backup failed] ${error.message}`);
  process.exitCode = 1;
});
