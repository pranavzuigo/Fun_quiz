const fs = require('fs');
const path = require('path');

let QUESTIONS_BANK = [];
try {
  QUESTIONS_BANK = JSON.parse(fs.readFileSync(path.join(__dirname, 'original-questions-bank.json'), 'utf8'));
} catch (e) {
  console.error('[questions-bank] could not load original-questions-bank.json:', e.message);
}

module.exports = { QUESTIONS_BANK };
