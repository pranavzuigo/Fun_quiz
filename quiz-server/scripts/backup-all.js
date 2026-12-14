'use strict';

const { spawnSync } = require('child_process');
const path = require('path');
require('../env');

const id = new Date().toISOString().replace(/[:.]/g, '-');
const env = { ...process.env, FRIEND_QUIZ_BACKUP_ID: id };
for (const script of ['backup-mysql.js', 'backup-media.js']) {
  const result = spawnSync(process.execPath, [path.join(__dirname, script)], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.status !== 0) {
    if (result.stderr) process.stderr.write(result.stderr);
    process.exit(result.status || 1);
  }
  if (result.stderr) process.stderr.write(result.stderr);
}
