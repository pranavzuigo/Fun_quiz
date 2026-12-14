'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const BACKUP_ROOT = path.resolve(process.env.FRIEND_QUIZ_BACKUP_DIR || path.join(PROJECT_ROOT, '..', 'database-backups'));
const EXPECTED_TABLES = [
  'app_settings', 'categories', 'category_overrides', 'question_bank', 'question_options',
  'ad_assets', 'question_bank_ad_assignments', 'quizzes', 'quiz_questions',
  'quiz_question_options', 'quiz_question_ad_assignments', 'quiz_skipped_questions',
  'ad_slots', 'quiz_ad_slots', 'admins', 'auth_tokens', 'submissions',
  'submission_answers', 'pending_submissions', 'audit_logs'
];

function runId() {
  return process.env.FRIEND_QUIZ_BACKUP_ID || new Date().toISOString().replace(/[:.]/g, '-');
}

function assertBackupRoot() {
  const relative = path.relative(PROJECT_ROOT, BACKUP_ROOT);
  if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
    throw new Error('Backup directory must be outside the application directory.');
  }
}

function escapeOption(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r/g, '\\r').replace(/\n/g, '\\n');
}

function createClientOptionFile(config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'friend-quiz-mysql-'));
  const file = path.join(dir, 'client.cnf');
  const contents = [
    '[client]',
    `host="${escapeOption(config.MYSQL_HOST)}"`,
    `port=${Number(config.MYSQL_PORT || 3306)}`,
    `user="${escapeOption(config.MYSQL_USER)}"`,
    `password="${escapeOption(config.MYSQL_PASSWORD)}"`,
    'default-character-set=utf8mb4',
    ''
  ].join('\n');
  fs.writeFileSync(file, contents, { mode: 0o600, flag: 'wx' });
  return { dir, file };
}

function utilityPath(envName, binaryName, knownPaths = []) {
  const configured = process.env[envName];
  if (configured) {
    if (!fs.existsSync(configured)) throw new Error(`${envName} does not point to an existing executable.`);
    return configured;
  }
  for (const candidate of knownPaths) if (fs.existsSync(candidate)) return candidate;
  return binaryName;
}

function childEnvironment() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(MYSQL|DB)_.*(PASSWORD|PASS|SECRET|TOKEN)$/i.test(key)) delete env[key];
  }
  return env;
}

function isInside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return !!relative && !relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative);
}

module.exports = {
  PROJECT_ROOT,
  BACKUP_ROOT,
  EXPECTED_TABLES,
  runId,
  assertBackupRoot,
  createClientOptionFile,
  utilityPath,
  childEnvironment,
  isInside
};
