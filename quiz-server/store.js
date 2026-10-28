// Data storage in one JSON file (data.json). Shared by the server and the support scripts.
// - Re-reads the file if it was changed on disk (so a support script's change is never overwritten).
// - Writes atomically (temp file + rename) so a crash cannot leave a half-written file.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { QUESTIONS_BANK } = require('./bank');

const FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'uploads');
const uid = () => crypto.randomBytes(5).toString('hex');
const mkq = (text, correct, opts, category = 'Friends') => ({ id: uid(), category, text, img: '', correct, opts: opts.map(t => (typeof t === 'string' ? { t, img: '' } : t)), adId: 'default_top', adIds: ['default_top', 'default_bottom'] });

const DEFAULT_CATEGORIES = [
  { id: 'cat_friends', name: 'Friends' },
  { id: 'cat_trust', name: 'Trust' },
  { id: 'cat_couples', name: 'Couples' },
  { id: 'cat_family', name: 'Family' },
  { id: 'cat_fun', name: 'Fun' },
  { id: 'cat_uncategorized', name: 'Uncategorized' }
];

const RESERVED_SLUGS = new Set([
  'admin', 'api', 'uploads', 'style.css', 'player.js', 'index.html',
  'favicon.ico', 'zuigo-logo.png', 'zuigo-logo.svg', 'assets', 'static',
  'public', 'auth', 'login', 'logout', 'setup', 'recover', 'forgot',
  'confirm-email', 'docs'
]);

function slugify(title) {
  let s = String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!s) s = 'quiz';
  if (RESERVED_SLUGS.has(s)) s = `${s}-quiz`;
  return s;
}

function makeUniqueSlug(title, quizId, existingQuizzes) {
  const base = slugify(title);
  let candidate = base;
  let counter = 2;
  const taken = new Set(
    (existingQuizzes || [])
      .filter(q => q && q.id !== quizId)
      .map(q => q.slug)
  );
  while (taken.has(candidate) || RESERVED_SLUGS.has(candidate)) {
    candidate = `${base}-${counter}`;
    counter++;
  }
  return candidate;
}

function defaults() {
  const initialQuizzes = [{
    id: uid(),
    title: 'My quiz',
    slug: 'my-quiz',
    num: 20,
    available: true,
    questions: QUESTIONS_BANK.slice(0, 20).map(q => ({
      id: uid(),
      bankId: q.id || '',
      categoryId: 'cat_' + (q.category || 'Friends').toLowerCase(),
      category: q.category || 'Friends',
      text: q.text,
      img: q.img || '',
      correct: q.correct ?? 0,
      opts: (q.opts || []).map(o => ({ t: o.t, img: o.img || '' })),
      adId: 'default_top',
      adIds: ['default_top', 'default_bottom']
    })),
    skipped: []
  }];

  return {
    settings: { owner: 'Prashant', num: 20, adsOn: true },
    categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    categoryOverrides: {},
    quizzes: initialQuizzes,
    questions: initialQuizzes[0].questions,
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
  d.settings.num = Math.max(1, Math.min(20, parseInt(d.settings.num) || 20));

  if (!Array.isArray(d.adLib)) d.adLib = [];
  if (!d.adSlots || typeof d.adSlots !== 'object') d.adSlots = { top: '', bottom: '' };
  d.adSlots = { top: String(d.adSlots.top || ''), bottom: String(d.adSlots.bottom || '') };

  migrateOldAds(d);

  // Filter valid ads in adLib
  d.adLib = d.adLib.filter(a => a && typeof a === 'object' && a.id && a.src && (a.type === 'image' || a.type === 'video'));

  const validAdIds = new Set(d.adLib.map(a => a.id));
  const validSpecial = new Set(['', 'none', 'rotate', 'default_top', 'default_bottom']);

  // Validate slots
  for (const k of ['top', 'bottom']) {
    const val = d.adSlots[k];
    if (val !== '' && val !== 'rotate' && !validAdIds.has(val)) {
      d.adSlots[k] = '';
    }
  }

  // 1. Categories
  if (!Array.isArray(d.categories) || !d.categories.length) {
    d.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  }
  // Ensure Uncategorized exists and is immutable in name
  let uncat = d.categories.find(c => c.id === 'cat_uncategorized');
  if (!uncat) {
    uncat = { id: 'cat_uncategorized', name: 'Uncategorized' };
    d.categories.push(uncat);
  }
  uncat.name = 'Uncategorized';

  // Sanitize category names & enforce max 15 categories
  const seenCatIds = new Set();
  const seenCatNames = new Set();
  d.categories = d.categories.filter(c => {
    if (!c || typeof c !== 'object') return false;
    c.id = String(c.id || uid()).trim();
    c.name = String(c.name || 'Category').trim().slice(0, 24);
    if (!c.name) c.name = 'Category';
    const lowerName = c.name.toLowerCase();
    if (seenCatIds.has(c.id) || seenCatNames.has(lowerName)) return false;
    seenCatIds.add(c.id);
    seenCatNames.add(lowerName);
    return true;
  });
  if (d.categories.length > 15) {
    d.categories = d.categories.slice(0, 15);
    if (!d.categories.some(c => c.id === 'cat_uncategorized')) {
      d.categories[14] = uncat;
    }
  }

  const categoryMap = new Map(d.categories.map(c => [c.id, c.name]));
  const categoryByName = new Map(d.categories.map(c => [c.name.toLowerCase(), c.id]));

  // 2. Category Overrides for bank questions
  if (!d.categoryOverrides || typeof d.categoryOverrides !== 'object') {
    d.categoryOverrides = {};
  }
  for (const [k, v] of Object.entries(d.categoryOverrides)) {
    if (!categoryMap.has(v)) {
      d.categoryOverrides[k] = 'cat_uncategorized';
    }
  }

  // Question normalizer function
  const normalizeQuestion = (q) => {
    if (!q || typeof q !== 'object') return null;
    q.id = String(q.id || uid());
    // Resolve categoryId
    if (q.categoryId && categoryMap.has(q.categoryId)) {
      q.category = categoryMap.get(q.categoryId);
    } else if (q.category && categoryByName.has(String(q.category).toLowerCase())) {
      q.categoryId = categoryByName.get(String(q.category).toLowerCase());
      q.category = categoryMap.get(q.categoryId);
    } else {
      q.categoryId = 'cat_friends';
      q.category = categoryMap.get('cat_friends') || 'Friends';
    }
    q.text = String(q.text || '').slice(0, 300);
    q.img = String(q.img || '');
    if (!Array.isArray(q.opts)) q.opts = [];
    q.opts = q.opts.map(o => (typeof o === 'string' ? { t: o, img: '' } : { t: String(o.t || ''), img: String(o.img || '') })).slice(0, 8);
    while (q.opts.length < 2) q.opts.push({ t: `Option ${q.opts.length + 1}`, img: '' });
    q.correct = Math.max(0, Math.min(q.opts.length - 1, parseInt(q.correct) || 0));

    if (!Array.isArray(q.adIds)) q.adIds = typeof q.adId === 'string' && q.adId ? [q.adId] : [];
    q.adIds = q.adIds.filter(id => typeof id === 'string' && (validSpecial.has(id) || validAdIds.has(id)));
    if (!q.adIds.length && typeof q.adId === 'string' && (validSpecial.has(q.adId) || validAdIds.has(q.adId))) {
      q.adIds = [q.adId];
    }
    q.adId = q.adIds[0] || '';
    return q;
  };

  // 3. Quizzes & Migration of old data.json
  if (!Array.isArray(d.quizzes) || !d.quizzes.length) {
    // Migrate old single-quiz data.json into one saved quiz called "My quiz"
    const legacyQuestions = (Array.isArray(d.questions) && d.questions.length)
      ? d.questions.slice(0, 20)
      : base.quizzes[0].questions;

    const migratedQuiz = {
      id: uid(),
      title: 'My quiz',
      slug: 'my-quiz',
      num: Math.max(1, Math.min(20, parseInt(d.settings?.num) || 20)),
      available: legacyQuestions.length > 0,
      questions: legacyQuestions.map(normalizeQuestion).filter(Boolean),
      skipped: []
    };
    d.quizzes = [migratedQuiz];
  }

  // Enforce max 30 quizzes and at least 1 quiz
  if (d.quizzes.length > 30) d.quizzes = d.quizzes.slice(0, 30);
  if (!d.quizzes.length) {
    d.quizzes = [base.quizzes[0]];
  }

  // Normalize each quiz in d.quizzes
  for (const qz of d.quizzes) {
    qz.id = String(qz.id || uid());
    qz.title = String(qz.title || 'Untitled quiz').trim().slice(0, 60) || 'Untitled quiz';
    qz.slug = makeUniqueSlug(qz.title, qz.id, d.quizzes);
    qz.num = Math.max(1, Math.min(20, parseInt(qz.num) || 20));
    if (!Array.isArray(qz.questions)) qz.questions = [];
    qz.questions = qz.questions.map(normalizeQuestion).filter(Boolean).slice(0, 20);
    // Rule: "A quiz with 0 questions cannot be made available."
    qz.available = !!qz.available && qz.questions.length > 0;
    if (!Array.isArray(qz.skipped)) qz.skipped = [];
  }

  // Normalize d.questions as the master Question Bank (all 77 authentic questions plus custom added questions)
  if (!Array.isArray(d.questions) || d.questions.length < QUESTIONS_BANK.length) {
    const existingById = new Map((d.questions || []).map(q => [q.id, q]));
    const bankQuestions = QUESTIONS_BANK.map(q => {
      const existing = existingById.get(q.id);
      return existing || {
        id: q.id || uid(),
        categoryId: 'cat_' + (q.category || 'Friends').toLowerCase(),
        category: q.category || 'Friends',
        text: q.text,
        img: q.img || '',
        correct: q.correct ?? 0,
        opts: (q.opts || []).map(o => ({ t: o.t, img: o.img || '' })),
        adId: 'default_top',
        adIds: ['default_top', 'default_bottom']
      };
    });
    const bankIds = new Set(QUESTIONS_BANK.map(q => q.id));
    const extraCustom = (d.questions || []).filter(q => !bankIds.has(q.id));
    d.questions = [...bankQuestions, ...extraCustom];
  }
  d.questions = d.questions.map(normalizeQuestion).filter(Boolean);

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
  if (cache) cache = normalize(cache);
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
module.exports = { get, save, audit, uid, FILE, UPLOAD_DIR, DEFAULT_CATEGORIES, RESERVED_SLUGS, slugify, makeUniqueSlug };
