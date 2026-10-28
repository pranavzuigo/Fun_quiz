// Data storage in one JSON file (data.json). Shared by the server and the support scripts.
// - Re-reads the file if it was changed on disk (so a support script's change is never overwritten).
// - Writes atomically (temp file + rename) so a crash cannot leave a half-written file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { QUESTIONS_BANK } = require('./questions-bank');

const FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
const uid = () => crypto.randomBytes(5).toString('hex');
const mkq = (text, correct, opts, category = 'Friends') => ({ id: uid(), category, text, img: '', correct, opts: opts.map(t => (typeof t === 'string' ? { t, img: '' } : t)), adId: 'default_top', adIds: ['default_top', 'default_bottom'] });

const CATEGORIES = ['Friends', 'Trust', 'Couples', 'Family', 'Fun'];

function defaults() {
  return {
    settings: { owner: 'Prashant', num: 20, adsOn: true },
    questions: QUESTIONS_BANK.map(q => ({
      id: uid(),
      category: q.category || 'Friends',
      text: q.text,
      img: q.img || '',
      correct: q.correct ?? 0,
      opts: (q.opts || []).map(o => ({ t: o.t, img: o.img || '' })),
      adId: 'default_top',
      adIds: ['default_top', 'default_bottom']
    })),
    adLib: [],
    adSlots: { top: '', bottom: '' },
    board: []
  };
}

function migrateOldAds(d) {
  if (!Array.isArray(d.ads)) return;
  for (let i = 0; i < d.ads.length && i < 2; i++) {
    const raw = d.ads[i] && d.ads[i].img;
    if (typeof raw === 'string' && raw.trim()) {
      const match = raw.match(/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/i);
      const adId = uid();
      let src = '';
      if (match) {
        try {
          if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
          const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
          const fname = `migrated-${adId}.${ext}`;
          fs.writeFileSync(path.join(UPLOAD_DIR, fname), Buffer.from(match[2], 'base64'));
          src = `/uploads/${fname}`;
        } catch (e) {
          console.error('[store] failed to migrate old ad image:', e.message);
        }
      } else if (raw.startsWith('/') || raw.startsWith('http')) {
        src = raw;
      }
      if (src) {
        const slotKey = i === 0 ? 'top' : 'bottom';
        const name = i === 0 ? 'Top banner (migrated)' : 'Bottom banner (migrated)';
        d.adLib.push({ id: adId, type: 'image', src, name, link: '' });
        if (!d.adSlots[slotKey]) d.adSlots[slotKey] = adId;
      }
    }
  }
  delete d.ads;
}

// Fill in anything missing so older data.json files keep working (existing data is preserved).
function normalize(d) {
  const base = defaults();
  d = d && typeof d === 'object' ? d : {};
  delete d.admin; // old single-password format from the previous version; replaced by d.admins
  d.settings = { ...base.settings, ...(d.settings || {}) };
  if (!Array.isArray(d.questions) || !d.questions.length) {
    d.questions = base.questions;
  } else if (d.questions.length < 50) {
    // Enrich with the curated 75 questions bank while keeping all user's custom questions
    const existingTexts = new Set(d.questions.map(q => (q.text || '').toLowerCase().trim()));
    for (const bq of QUESTIONS_BANK) {
      if (!existingTexts.has(bq.text.toLowerCase().trim())) {
        d.questions.push({
          id: uid(),
          category: bq.category || 'Friends',
          text: bq.text,
          img: bq.img || '',
          correct: bq.correct ?? 0,
          opts: (bq.opts || []).map(o => ({ t: o.t, img: o.img || '' })),
          adId: 'default_top',
          adIds: ['default_top', 'default_bottom']
        });
      }
    }
  }

  // Ensure num is bounded between 1 and 20 (quiz max 20 questions)
  d.settings.num = Math.max(1, Math.min(20, d.questions.length, parseInt(d.settings.num) || 20));

  if (!Array.isArray(d.adLib)) d.adLib = [];
  if (!d.adSlots || typeof d.adSlots !== 'object') d.adSlots = { top: '', bottom: '' };
  d.adSlots = { top: String(d.adSlots.top || ''), bottom: String(d.adSlots.bottom || '') };

  migrateOldAds(d);

  // Filter valid ads in adLib
  d.adLib = d.adLib.filter(a => a && typeof a === 'object' && a.id && a.src && (a.type === 'image' || a.type === 'video'));

  const validAdIds = new Set(d.adLib.map(a => a.id));
  const validSpecial = new Set(['', 'none', 'rotate', 'default_top', 'default_bottom']);
  const validCats = new Set(['Friends', 'Trust', 'Couples', 'Family', 'Fun']);

  // Validate questions, categories, and adId / adIds
  for (const q of d.questions) {
    if (!q.category || !validCats.has(q.category)) {
      // Infer category from bank or default to Friends
      const matched = QUESTIONS_BANK.find(bq => bq.text.toLowerCase().trim() === (q.text || '').toLowerCase().trim());
      q.category = matched ? matched.category : 'Friends';
    }
    if (!Array.isArray(q.opts)) q.opts = [];
    q.opts = q.opts.map(o => (typeof o === 'string' ? { t: o, img: '' } : { t: String(o.t || ''), img: String(o.img || '') }));
    if (!Array.isArray(q.adIds)) {
      q.adIds = typeof q.adId === 'string' && q.adId ? [q.adId] : [];
    }
    q.adIds = q.adIds.filter(id => typeof id === 'string' && (validSpecial.has(id) || validAdIds.has(id)));
    if (!q.adIds.length && typeof q.adId === 'string' && (validSpecial.has(q.adId) || validAdIds.has(q.adId))) {
      q.adIds = [q.adId];
    }
    q.adId = q.adIds[0] || '';
  }

  // Validate slots
  for (const k of ['top', 'bottom']) {
    const val = d.adSlots[k];
    if (val !== '' && val !== 'rotate' && !validAdIds.has(val)) {
      d.adSlots[k] = '';
    }
  }

  if (!Array.isArray(d.board)) d.board = [];
  if (!Array.isArray(d.admins)) d.admins = [];   // admin accounts (password HASH only, never the password)
  if (!Array.isArray(d.tokens)) d.tokens = [];   // recovery / email-change tokens (stored as hashes)
  if (!Array.isArray(d.audit)) d.audit = [];     // security log (no passwords, no tokens)
  return d;
}

let cache = null, mtime = 0;
function get() {
  let m = 0;
  try { m = fs.statSync(FILE).mtimeMs; } catch (e) {
    if (cache) return cache;               // file vanished while running: keep working from memory
    cache = normalize(null); save(); return cache; // first run: create it
  }
  if (!cache || m !== mtime) {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(FILE, 'utf8')); }
    catch (e) { // never overwrite a damaged file silently
      console.error('\nERROR: data.json is not valid JSON. Fix or restore it, then start again.\n' + e.message);
      process.exit(1);
    }
    cache = normalize(raw); mtime = m;
  }
  return cache;
}
function save() {
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  mtime = fs.statSync(FILE).mtimeMs;
}
// Security audit log: event name + admin id + time only. No passwords, tokens or emails.
function audit(event, adminId = null, note = '') {
  const d = get();
  d.audit.push({ t: new Date().toISOString(), event, adminId, note: String(note).slice(0, 200) });
  if (d.audit.length > 500) d.audit.splice(0, d.audit.length - 500);
  save();
}
module.exports = { get, save, audit, uid, FILE, UPLOAD_DIR };
