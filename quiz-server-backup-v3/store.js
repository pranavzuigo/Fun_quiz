// Data storage in one JSON file (data.json). Shared by the server and the support scripts.
// - Re-reads the file if it was changed on disk (so a support script's change is never overwritten).
// - Writes atomically (temp file + rename) so a crash cannot leave a half-written file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
const uid = () => crypto.randomBytes(5).toString('hex');
const mkq = (text, correct, opts) => ({ id: uid(), text, img: '', correct, opts: opts.map(t => ({ t, img: '' })), adId: '' });

function defaults() {
  return {
    settings: { owner: 'Prashant', num: 8, adsOn: true },
    questions: [
      mkq('Does {name} prefer cats, dogs, or neither?', 2, ['Cat', 'Neither', 'Dog']),
      mkq('Can {name} keep a secret?', 1, ['No', 'Yes']),
      mkq('What does {name} look forward to after retiring?', 1, ['Volunteering', 'Travel', 'Family time', 'Hobbies']),
      mkq('Love marriage or arranged: what would {name} pick?', 0, ['Love marriage', 'Arranged', 'Love-cum-arranged', 'Not marrying']),
      mkq('Which cuisine does {name} love most?', 3, ['Bengali', 'Chinese', 'Street food', 'Punjabi', 'Gujarati', 'Italian']),
      mkq('Is {name} veg or non-veg?', 2, ['Non-veg', 'Eggetarian', 'Veg']),
      mkq('Which relationship status fits {name} right now?', 2, ["It's complicated", 'Married', 'Single', 'Committed', 'Ready to mingle']),
      mkq('What is the money habit of {name}?', 1, ['Spender', 'Saver', 'Impulse buyer', 'Investor'])
    ],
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
  if (!Array.isArray(d.questions) || !d.questions.length) d.questions = base.questions;
  if (!Array.isArray(d.adLib)) d.adLib = [];
  if (!d.adSlots || typeof d.adSlots !== 'object') d.adSlots = { top: '', bottom: '' };
  d.adSlots = { top: String(d.adSlots.top || ''), bottom: String(d.adSlots.bottom || '') };

  migrateOldAds(d);

  // Filter valid ads in adLib
  d.adLib = d.adLib.filter(a => a && typeof a === 'object' && a.id && a.src && (a.type === 'image' || a.type === 'video'));

  const validAdIds = new Set(d.adLib.map(a => a.id));

  // Validate questions and adId ('', 'none', 'rotate', or valid ad id)
  for (const q of d.questions) {
    if (typeof q.adId !== 'string') q.adId = '';
    if (q.adId !== '' && q.adId !== 'none' && q.adId !== 'rotate' && !validAdIds.has(q.adId)) {
      q.adId = '';
    }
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
