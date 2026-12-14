require('./env');
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const store = require('./store');
const { QUESTIONS_BANK } = require('./bank');
const { sendMail } = require('./mailer');

const PORT = process.env.PORT || 3005;
const PROD = process.env.NODE_ENV === 'production';
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const COOKIE_SECURE = process.env.COOKIE_SECURE === 'true' || PROD; // use HTTPS in production
const MAXQ = 500, MAX_QUIZ_NUM = 20, MINO = 2, MAXO = 8;
const TOKEN_MIN = 30;           // recovery / email links last 30 minutes
const SESSION_MS = 8 * 3600 * 1000;
const MAX_VIDEO_MB = Math.max(1, Math.min(100, parseInt(process.env.MAX_VIDEO_MB) || 25));
const MAX_VIDEO_BYTES = MAX_VIDEO_MB * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB limit for images
const db = () => store.get();
const uid = store.uid;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/* ================= helpers ================= */
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const USER_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const normEmail = e => String(e || '').trim().toLowerCase();
function passwordProblem(pw, username) {
  pw = String(pw || '');
  if (pw.length < 10) return 'Password must be at least 10 characters';
  if (pw.length > 72) return 'Password must be 72 characters or fewer';
  if (username && pw.toLowerCase().includes(String(username).toLowerCase())) return 'Password must not contain the username';
  return null;
}
const hashPw = pw => bcrypt.hash(pw, 12);
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12); // so unknown users cost the same time as real ones
const maskEmail = e => { const [u, d] = String(e).split('@'); return (u[0] || '') + '***@' + (d || ''); };

function limiter(max, windowMs) {
  const m = new Map();
  const live = k => { const a = (m.get(k) || []).filter(t => t > Date.now() - windowMs); m.set(k, a); return a; };
  return { blocked: k => live(k).length >= max, hit: k => { const a = live(k); a.push(Date.now()); m.set(k, a); }, clear: k => m.delete(k) };
}
const loginIp = limiter(10, 15 * 60e3), loginId = limiter(5, 15 * 60e3);
const forgotIp = limiter(5, 15 * 60e3), forgotMail = limiter(3, 60 * 60e3);
const tokenIp = limiter(30, 15 * 60e3), setupIp = limiter(5, 15 * 60e3), reauth = limiter(5, 15 * 60e3);
const normalizePhone = value => {
  const raw = String(value || '').replace(/[\s()-]/g, '');
  const digits = raw.replace(/^\+/, '');
  if (/^\+?91[6-9]\d{9}$/.test(raw)) return `+${digits}`;
  if (/^[6-9]\d{9}$/.test(raw)) return `+91${raw}`;
  return raw;
};
const validPhone = value => /^\+91[6-9]\d{9}$/.test(normalizePhone(value));

function cookie(req, name) {
  const m = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}

/* ---------- sessions (kept in memory; admins must log in again after a server restart) ---------- */
const sessions = new Map(); // sha(token) -> { adminId, csrf, exp }
function startSession(res, adminId) {
  const t = crypto.randomBytes(32).toString('hex');
  sessions.set(sha(t), { adminId, csrf: crypto.randomBytes(24).toString('hex'), exp: Date.now() + SESSION_MS });
  res.cookie('fq_sid', t, { httpOnly: true, sameSite: 'strict', secure: COOKIE_SECURE, maxAge: SESSION_MS, path: '/' });
}
function endSessions(adminId, exceptHash) {
  for (const [k, s] of sessions) if (s.adminId === adminId && k !== exceptHash) sessions.delete(k);
}
function sessionOf(req) {
  const t = cookie(req, 'fq_sid'); if (!t) return null;
  const key = sha(t), s = sessions.get(key);
  if (!s) return null;
  if (s.exp < Date.now()) { sessions.delete(key); return null; }
  // role + status are re-checked on the SERVER on every request
  const admin = db().admins.find(a => a.id === s.adminId && a.role === 'admin' && a.status === 'active');
  if (!admin) { sessions.delete(key); return null; }
  return { key, s, admin };
}
function requireAdmin(req, res, next) {
  const x = sessionOf(req);
  if (!x) return res.status(401).json({ error: 'Admin login required' });
  if (req.method !== 'GET') {
    // CSRF: same-origin check + secret token that only our own admin page knows
    const o = req.headers.origin;
    if (o && new URL(o).host !== req.headers.host) return res.status(403).json({ error: 'Blocked (origin)' });
    if (!safeEq(req.headers['x-csrf-token'] || '', x.s.csrf)) return res.status(403).json({ error: 'Blocked (CSRF)' });
  }
  req.admin = x.admin; req.sess = x; next();
}

/* ---------- one-time tokens (only the HASH is stored; single use; 30 minutes) ---------- */
function purgeTokens() { const d = db(); d.tokens = d.tokens.filter(t => !t.used && t.exp > Date.now()); }
async function makeToken(type, adminId, payload = {}) {
  const d = db(); purgeTokens();
  d.tokens = d.tokens.filter(t => !(t.type === type && t.adminId === adminId)); // newest link replaces older ones
  const raw = crypto.randomBytes(32).toString('hex');
  d.tokens.push({ id: uid(), type, adminId, hash: sha(raw), payload, exp: Date.now() + TOKEN_MIN * 60e3, used: false });
  await store.save();
  return raw;
}
function findToken(raw, types) {
  if (!/^[a-f0-9]{64}$/.test(String(raw || ''))) return null;
  const h = sha(raw);
  return db().tokens.find(t => safeEq(t.hash, h) && !t.used && t.exp > Date.now() && types.includes(t.type)) || null;
}
const useToken = async t => { t.used = true; purgeTokens(); await store.save(); };
const mail = (to, subject, text) => sendMail({ to, subject, text }).catch(e => console.error('[mail] failed:', e.message));

/* ---------- first admin: setup code known only to whoever runs the server ---------- */
let SETUP_CODE = null;
function prepareSetup() {
  if (db().admins.length) { SETUP_CODE = null; return; }
  SETUP_CODE = process.env.ADMIN_SETUP_CODE || crypto.randomBytes(6).toString('hex'); // 12 chars
  if (SETUP_CODE.length < 12) { console.error('ADMIN_SETUP_CODE must be at least 12 characters.'); process.exit(1); }
  console.log('\n==========================================================');
  console.log(' FIRST-TIME ADMIN SETUP');
  console.log(` 1. Open  ${APP_URL}/admin/setup`);
  console.log(process.env.ADMIN_SETUP_CODE ? ' 2. Use the ADMIN_SETUP_CODE from your .env file' : ` 2. Setup code (shown only here): ${SETUP_CODE}`);
  console.log(' This closes for good once the first admin exists.');
  console.log('==========================================================\n');
}

/* ================= app ================= */
const app = express();
// Express 4 does not forward rejected async route promises unless wrapped.
for (const method of ['get','post','put','patch','delete']) {
  const register = app[method].bind(app);
  app[method] = (...args) => register(...args.map(handler => {
    if (typeof handler !== 'function' || handler.constructor.name !== 'AsyncFunction') return handler;
    return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
  }));
}
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : process.env.TRUST_PROXY);
app.use(express.json({ limit: '30mb' }));
app.use((req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  if (COOKIE_SECURE) res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

/* ----- static uploads serving (locked-down CSP, nosniff, no directory listing) ----- */
const uploadDir = store.UPLOAD_DIR;
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
app.use('/uploads', (req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Security-Policy', "default-src 'none'; media-src 'self'; img-src 'self'");
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  next();
}, express.static(uploadDir, { dotfiles: 'deny', index: false }));

/* ----- admin pages (public login pages; the panel itself needs a session) ----- */
const view = f => (req, res) => res.sendFile(path.join(__dirname, 'views', f));
app.get(['/admin/login', '/admin/forgot', '/admin/recover', '/admin/confirm-email'], view('auth.html'));
app.get('/admin/setup', (req, res) => db().admins.length ? res.redirect('/admin/login') : view('auth.html')(req, res));
app.get('/admin', (req, res) => sessionOf(req) ? view('admin.html')(req, res) : res.redirect('/admin/login'));

/* ================= public quiz API (no password, username only) ================= */
app.get('/api/quiz', (req, res) => {
  const d = db();
  const slug = typeof req.query.slug === 'string' ? req.query.slug.trim().toLowerCase() : '';
  const availableQuizzes = (d.quizzes || []).filter(q => q.available && Array.isArray(q.questions) && q.questions.length > 0);

  let targetQuiz = null;
  if (slug) {
    targetQuiz = availableQuizzes.find(q => q.slug === slug);
    if (!targetQuiz) return res.status(404).json({ error: 'Quiz not found or not currently available' });
  } else {
    if (availableQuizzes.length === 0) return res.status(404).json({ error: 'No quiz is available right now' });
    if (availableQuizzes.length > 1) {
      const adsOnQuizList = d.settings.adsOnQuizList !== false;
      const showListAds = !!d.settings.adsOn && adsOnQuizList;
      return res.json({
        multiple: true,
        owner: d.settings.owner,
        adsOn: showListAds,
        adLib: showListAds
          ? d.adLib.map(a => ({ id: a.id, type: a.type, src: a.src, link: a.link, name: a.name }))
          : [],
        adSlots: showListAds ? d.adSlots : { top: '', bottom: '' },
        quizzes: availableQuizzes.map(q => ({
          id: q.id,
          title: q.title,
          slug: q.slug,
          num: Math.min(q.num || 20, q.questions.length),
          count: q.questions.length
        }))
      });
    }
    targetQuiz = availableQuizzes[0];
  }

  const n = Math.max(1, Math.min(MAX_QUIZ_NUM, parseInt(targetQuiz.num) || 20));
  const pool = targetQuiz.questions || [];
  const count = Math.min(n, pool.length);
  const adsOn = !!d.settings.adsOn;
  const quizAdSlots = targetQuiz.adSlots || {};
  const adSlots = {
    top: quizAdSlots.top === undefined || quizAdSlots.top === 'inherit' ? d.adSlots.top : quizAdSlots.top,
    bottom: quizAdSlots.bottom === undefined || quizAdSlots.bottom === 'inherit' ? d.adSlots.bottom : quizAdSlots.bottom
  };
  const catMap = new Map((d.categories || []).map(c => [c.id, c.name]));

  res.json({
    quizId: targetQuiz.id,
    title: targetQuiz.title,
    slug: targetQuiz.slug,
    owner: d.settings.owner,
    companyName: str(targetQuiz.companyName, 60).trim(),
    companyLogo: companyLogoPath(targetQuiz.companyLogo),
    adsOn,
    adLib: adsOn ? d.adLib.map(a => ({ id: a.id, type: a.type, src: a.src, link: a.link, name: a.name })) : [],
    adSlots: adsOn ? adSlots : { top: '', bottom: '' },
    questions: pool.slice(0, count).map(q => ({
      id: q.id,
      category: (q.categoryId && catMap.get(q.categoryId)) || q.category || 'Friends',
      text: q.text,
      img: q.img,
      opts: q.opts,
      adId: adsOn ? (q.adId || '') : '',
      adIds: adsOn ? (Array.isArray(q.adIds) && q.adIds.length ? q.adIds : (q.adId ? [q.adId] : [])) : []
    })) // correct answers never sent
  });
});
// A username is just a label, NOT proof of identity. Two people can use the same name, so each
// result has its own id and same names are shown as "Name", "Name (2)" ...
function boardOut(quizId = null, includePhone = false) {
  const d = db();
  const entries = quizId === null
    ? d.board
    : d.board.filter(e => e.quizId === quizId);
  const sorted = [...entries].sort((a, b) => b.s / b.t - a.s / a.t || b.s - a.s);
  const seen = {};
  return sorted.map(e => {
    const k = (e.n || '').toLowerCase();
    seen[k] = (seen[k] || 0) + 1;
    return {
      id: e.id,
      submissionId: e.submissionId || null,
      quizId: e.quizId || null,
      n: seen[k] > 1 ? `${e.n} (${seen[k]})` : e.n,
      ...(includePhone ? { phone: e.phone || null } : {}),
      s: e.s,
      t: e.t,
      submittedAt: e.submittedAt || null,
      answers: e.answers || []
    };
  });
}
app.get('/api/board', (req, res) => {
  const slug = typeof req.query.slug === 'string' ? req.query.slug.trim().toLowerCase() : '';
  const quiz = slug ? (db().quizzes || []).find(q => q.slug === slug && q.available) : null;
  if (slug && !quiz) return res.status(404).json({ error: 'Quiz not found or not currently available' });
  res.json(quiz ? boardOut(quiz.id) : boardOut());
});

app.get('/api/admin/quizzes/:id/results', requireAdmin, (req, res) => {
  const d = db();
  const quiz = (d.quizzes || []).find(q => q.id === req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
  const questionMap = new Map((quiz.questions || []).map(q => [q.id, q]));
  const submissions = d.board
    .filter(e => e.quizId === quiz.id)
    .map(e => ({
      id: e.id,
      submissionId: e.submissionId || null,
      participant: e.n,
      phone: e.phone || null,
      score: e.s,
      total: e.t,
      submittedAt: e.submittedAt || null,
      answers: (e.answers || []).map(a => {
        const q = questionMap.get(a.qid);
        return {
          qid: a.qid,
          question: a.question || (q ? q.text : a.qid),
          answer: a.answer || '',
          correctAnswer: a.correctAnswer || (q?.opts?.[q.correct]?.t || ''),
          correct: !!a.correct
        };
      })
    }))
    .reverse();
  res.json({ quizId: quiz.id, quizTitle: quiz.title, participants: submissions.length, submissions });
});

app.delete('/api/admin/quizzes/:id/results/:subId', requireAdmin, async (req, res) => {
  const d = db();
  d.board = d.board.filter(e => !(e.id === req.params.subId || e.submissionId === req.params.subId));
  await store.save();
  res.json({ ok: true });
});

const plays = new Map();
setInterval(() => { const cut = Date.now() - 3600000; for (const [k, p] of plays) if (p.t < cut) plays.delete(k); }, 600000).unref();
const submissionRetries = new Map();
const retryWaits = new Map();

let submissionLock = Promise.resolve();
async function persistSubmission(entry) {
  let unlock;
  const prior = submissionLock;
  submissionLock = new Promise(resolve => { unlock = resolve; });
  await prior;
  try {
  const d = db();
  const alreadySaved = d.board.find(item => (entry.submissionId && item.submissionId === entry.submissionId) || (entry.playId && item.playId === entry.playId));
  if (alreadySaved) return alreadySaved;

  let pendingIndex = d.pendingSubmissions.findIndex(item => item.submissionId === entry.submissionId);
  if (pendingIndex < 0) {
    d.pendingSubmissions.push(entry);
    try { await store.save(); }
    catch (error) {
      d.pendingSubmissions.pop();
      console.error('[submission journal write failed]', error.message);
      return null;
    }
    pendingIndex = d.pendingSubmissions.findIndex(item => item.submissionId === entry.submissionId);
  }

  const pendingEntry = d.pendingSubmissions[pendingIndex];
  d.board.push(pendingEntry);
  const evicted = d.board.length > 1000 ? d.board.shift() : null;
  d.pendingSubmissions.splice(pendingIndex, 1);
  try { await store.save(); }
  catch (error) {
    d.board.pop();
    if (evicted) d.board.unshift(evicted);
    d.pendingSubmissions.splice(pendingIndex, 0, pendingEntry);
    console.error('[submission commit failed]', error.message);
    return null;
  }
  return pendingEntry;
  } finally {
    unlock();
  }
}

function submissionResult(entry) {
  return {
    saved: true,
    submissionId: entry.submissionId,
    quizId: entry.quizId,
    me: entry.id,
    score: entry.s,
    total: entry.t,
    board: boardOut(entry.quizId)
  };
}

function scheduleSubmissionRetry(entry, delay = 1000) {
  if (submissionRetries.has(entry.submissionId)) return;
  const timer = setTimeout(async () => {
    submissionRetries.delete(entry.submissionId);
    const saved = await persistSubmission(entry);
    if (saved) {
      retryWaits.delete(entry.submissionId);
      const play = plays.get(entry.playId);
      if (play) { play.done = true; play.result = submissionResult(saved); }
      console.info(`[submission saved] id=${saved.submissionId} quizId=${saved.quizId} file=${store.FILE}`);
      return;
    }
    const nextDelay = Math.min((retryWaits.get(entry.submissionId) || delay) * 2, 30000);
    retryWaits.set(entry.submissionId, nextDelay);
    scheduleSubmissionRetry(entry, nextDelay);
  }, delay);
  timer.unref();
  submissionRetries.set(entry.submissionId, timer);
}

function recoverPendingSubmissions() {
  for (const entry of db().pendingSubmissions) scheduleSubmissionRetry(entry, 100);
}
app.post('/api/start', (req, res) => {
  const name = String(req.body.name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!name) return res.status(400).json({ error: 'Username required' });
  const quizId = typeof req.body.quizId === 'string' ? req.body.quizId.trim() : '';
  if (!quizId) return res.status(400).json({ error: 'Quiz ID required' });

  const d = db();
  const targetQuiz = (d.quizzes || []).find(q => q.id === quizId && q.available && Array.isArray(q.questions) && q.questions.length > 0);
  if (!targetQuiz) return res.status(404).json({ error: 'Quiz not found or not currently available' });

  const n = Math.max(1, Math.min(MAX_QUIZ_NUM, parseInt(targetQuiz.num) || 20));
  const pool = targetQuiz.questions || [];
  if (pool.length === 0) return res.status(400).json({ error: 'This quiz has no questions' });

  const phone = normalizePhone(req.body.phone);
  if (!validPhone(phone)) return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number, with or without +91.' });

  const playId = crypto.randomBytes(12).toString('hex');
  const submissionId = crypto.randomBytes(24).toString('hex');
  const adsOn = !!d.settings.adsOn;
  const catMap = new Map((d.categories || []).map(c => [c.id, c.name]));

  let baseQuestions;
  if (pool.length === n) {
    // Exactly N: all in saved order
    baseQuestions = [...pool];
  } else if (pool.length > n) {
    // MORE than N: each player gets a random set of N of them (different random set and order per player)
    const shuffledPool = [...pool];
    for (let i = shuffledPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
    }
    baseQuestions = shuffledPool.slice(0, n);
  } else {
    // Fewer than N: give all of them
    baseQuestions = [...pool];
  }

  const correctMap = {};
  const playerQuestions = baseQuestions.map(q => {
    // Map options with their original index
    const indexed = (q.opts || []).map((opt, origIdx) => ({ opt, origIdx }));
    // Shuffle options randomly for every new player entry
    for (let i = indexed.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indexed[i], indexed[j]] = [indexed[j], indexed[i]];
    }
    // Track where the original correct answer landed in the shuffled options
    const shuffledCorrect = indexed.findIndex(x => x.origIdx === q.correct);
    correctMap[q.id] = shuffledCorrect >= 0 ? shuffledCorrect : (q.correct || 0);

    const catName = (q.categoryId && catMap.get(q.categoryId)) || q.category || 'Friends';

    return {
      id: q.id,
      category: catName,
      text: q.text,
      img: q.img,
      opts: indexed.map(x => x.opt),
      adId: adsOn ? (q.adId || '') : '',
      adIds: adsOn ? (Array.isArray(q.adIds) && q.adIds.length ? q.adIds : (q.adId ? [q.adId] : [])) : []
    };
  });

  plays.set(playId, {
    name,
    phone,
    quizId: targetQuiz.id,
    submissionId,
    qids: baseQuestions.map(q => q.id),
    correctMap,
    optionsByQid: Object.fromEntries(playerQuestions.map(q => [q.id, q.opts.map(o => o.t)])),
    answers: [],
    answered: new Set(),
    score: 0,
    done: false,
    t: Date.now()
  });
  res.json({ playId, submissionId, quizId: targetQuiz.id, title: targetQuiz.title, questions: playerQuestions });
});

app.post('/api/exit', (req, res) => {
  const playId = req.body && req.body.playId;
  if (playId && plays.has(playId)) {
    plays.delete(playId);
  }
  res.json({ ok: true });
});
app.post('/api/skip', (req, res) => {
  res.status(400).json({ error: 'Skipping questions is disabled for this quiz.' });
});
app.post('/api/answer', (req, res) => {
  const p = plays.get(req.body.playId);
  if (!p || p.done) return res.status(400).json({ error: 'Invalid play' });
  const d = db();
  const quiz = (d.quizzes || []).find(qz => qz.id === p.quizId);
  if (!quiz) return res.status(400).json({ error: 'Quiz no longer exists' });
  const q = (quiz.questions || []).find(x => x.id === req.body.qid);
  if (!q || !p.qids.includes(q.id) || p.answered.has(q.id)) return res.status(400).json({ error: 'Invalid question' });
  const expectedCorrect = (p.correctMap && p.correctMap[q.id] !== undefined) ? p.correctMap[q.id] : q.correct;
  const choice = Number(req.body.choice);
  if (!Number.isInteger(choice) || choice < 0 || choice >= (p.optionsByQid[q.id] || []).length) return res.status(400).json({ error: 'Invalid answer' });
  p.answered.add(q.id);
  const correct = choice === expectedCorrect;
  if (correct) p.score++;
  p.answers.push({ qid: q.id, choice, correct });
  res.json({ correctIndex: expectedCorrect });
});
app.post('/api/finish', async (req, res) => {
  const body = req.body || {};
  const d = db();
  const quizId = typeof body.quizId === 'string' ? body.quizId.trim() : '';
  const suppliedId = typeof body.submissionId === 'string' ? body.submissionId : '';
  if (!quizId) return res.status(400).json({ error: 'Quiz ID required' });
  if (!suppliedId) return res.status(400).json({ error: 'Submission ID required' });
  const savedEntry = suppliedId && d.board.find(entry => entry.submissionId === suppliedId);
  if (savedEntry) {
    if (savedEntry.quizId !== quizId) return res.status(400).json({ error: 'Submission belongs to a different quiz' });
    return res.json(submissionResult(savedEntry));
  }

  const pendingEntry = suppliedId && d.pendingSubmissions.find(entry => entry.submissionId === suppliedId);
  if (pendingEntry) {
    if (pendingEntry.quizId !== quizId) return res.status(400).json({ error: 'Submission belongs to a different quiz' });
    const committed = await persistSubmission(pendingEntry);
    if (committed) return res.json(submissionResult(committed));
    scheduleSubmissionRetry(pendingEntry);
    return res.status(503).json({ error: 'Result is still saving. Automatic retry is in progress.' });
  }

  const p = plays.get(body.playId);
  if (!p) return res.status(400).json({ error: 'Invalid play' });
  if (suppliedId !== p.submissionId) return res.status(400).json({ error: 'Invalid submission ID' });
  if (quizId !== p.quizId) return res.status(400).json({ error: 'Submission belongs to a different quiz' });
  if (p.done && p.result) return res.json(p.result);
  if (p.done || p.answered.size !== p.qids.length) return res.status(400).json({ error: 'Answer every question before submitting' });
  const quiz = (d.quizzes || []).find(q => q.id === p.quizId);
  if (!quiz) { plays.delete(body.playId); return res.status(400).json({ error: 'Quiz no longer exists' }); }
  const questions = new Map((quiz.questions || []).map(q => [q.id, q]));
  const entry = {
    id: uid(),
    submissionId: p.submissionId || uid(),
    playId: body.playId,
    quizId: quiz.id,
    n: p.name,
    phone: p.phone || null,
    s: p.score,
    t: p.qids.length,
    submittedAt: new Date().toISOString(),
    answers: (p.answers || []).map(a => {
      const question = questions.get(a.qid);
      return {
        qid: a.qid,
        question: question ? question.text : a.qid,
        answer: (p.optionsByQid[a.qid] || [])[a.choice] || '',
        correctAnswer: question?.opts?.[question.correct]?.t || '',
        correct: !!a.correct
      };
    })
  };
  const committed = await persistSubmission(entry);
  if (!committed) {
    scheduleSubmissionRetry(entry);
    return res.status(503).json({ error: 'Result is still saving. Automatic retry is in progress.' });
  }
  p.done = true;
  p.result = submissionResult(committed);
  console.info(`[submission saved] id=${entry.submissionId} quizId=${quiz.id} name=${entry.n} score=${entry.s}/${entry.t}`);
  res.json(p.result);
});

/* ================= admin accounts ================= */
const ip = req => req.ip || (req.socket && req.socket.remoteAddress) || (req.connection && req.connection.remoteAddress) || 'x';
const GENERIC_BAD = 'Invalid username/email or password';

app.get('/api/admin/setup-status', (req, res) => res.json({ needed: db().admins.length === 0 }));

app.post('/api/admin/setup', async (req, res) => {
  const d = db();
  if (d.admins.length || !SETUP_CODE) return res.status(403).json({ error: 'Setup is closed' });
  if (setupIp.blocked(ip(req))) return res.status(429).json({ error: 'Too many attempts. Try later.' });
  setupIp.hit(ip(req));
  const { code, username, email, password } = req.body || {};
  if (!safeEq(String(code || ''), SETUP_CODE)) return res.status(403).json({ error: 'Wrong setup code' });
  if (!USER_RE.test(username || '')) return res.status(400).json({ error: 'Username: 3-30 letters, numbers, . _ -' });
  if (!EMAIL_RE.test(normEmail(email))) return res.status(400).json({ error: 'Enter a valid email' });
  const pp = passwordProblem(password, username); if (pp) return res.status(400).json({ error: pp });
  const admin = { id: uid(), username: String(username), email: normEmail(email), passwordHash: await hashPw(password),
    role: 'admin', status: 'active', createdAt: new Date().toISOString(), passwordChangedAt: null, lastLoginAt: null };
  if (d.admins.length || !SETUP_CODE) return res.status(403).json({ error: 'Setup is closed' });
  d.admins.push(admin); await store.save(); await store.audit('admin_created', admin.id);
  SETUP_CODE = null; // first-admin setup is now closed for good
  startSession(res, admin.id); res.json({ ok: true });
});

app.post('/api/admin/login', async (req, res) => {
  const id = String(req.body.identifier || '').trim().toLowerCase().slice(0, 100), pw = String(req.body.password || '').slice(0, 200);
  if (PROD && (loginIp.blocked(ip(req)) || loginId.blocked(id))) return res.status(429).json({ error: 'Too many attempts. Wait 15 minutes.' });
  if (PROD) { loginIp.hit(ip(req)); loginId.hit(id); }
  const a = db().admins.find(x => x.username.toLowerCase() === id || x.email === id);
  const ok = await bcrypt.compare(pw, a ? a.passwordHash : DUMMY_HASH);
  if (!a || !ok || a.status !== 'active' || a.role !== 'admin') { if (a) await store.audit('login_failed', a.id); return res.status(401).json({ error: GENERIC_BAD }); }
  if (PROD) { loginIp.clear(ip(req)); loginId.clear(id); }
  a.lastLoginAt = new Date().toISOString();
  const d = db();
  d.audit.push({ t: new Date().toISOString(), event: 'login', adminId: a.id, note: '' });
  if (d.audit.length > 500) d.audit.splice(0, d.audit.length - 500);
  await store.save();
  startSession(res, a.id); res.json({ ok: true });
});
app.post('/api/admin/logout', requireAdmin, async (req, res) => {
  sessions.delete(req.sess.key); res.clearCookie('fq_sid', { path: '/' }); await store.audit('logout', req.admin.id); res.json({ ok: true });
});
app.get('/api/admin/me', requireAdmin, (req, res) =>
  res.json({ username: req.admin.username, email: maskEmail(req.admin.email), csrf: req.sess.s.csrf }));

/* ----- forgot username / password (never reveals whether an email has an account) ----- */
app.post('/api/admin/forgot', async (req, res) => {
  const reply = () => res.json({ ok: true, message: 'If that email belongs to an admin account, a recovery link has been sent.' });
  if (forgotIp.blocked(ip(req))) return reply();
  forgotIp.hit(ip(req));
  const email = normEmail(req.body.email);
  if (!EMAIL_RE.test(email) || forgotMail.blocked(email)) return reply();
  forgotMail.hit(email);
  const a = db().admins.find(x => x.email === email && x.status === 'active');
  if (a) {
    const raw = await makeToken('recover', a.id);
    await store.audit('recovery_requested', a.id);
    mail(a.email, 'Quiz admin account recovery',
      `Someone asked to recover the admin account for this quiz.\n\nOpen this link within ${TOKEN_MIN} minutes to see your username and set a new password:\n${APP_URL}/admin/recover?token=${raw}\n\nThe link works once. If this was not you, ignore this email: nothing has changed.`);
  }
  reply();
});
// Opening the link does not use it up (mail scanners open links); resetting the password does.
app.get('/api/admin/recover/check', (req, res) => {
  if (tokenIp.blocked(ip(req))) return res.status(429).json({ error: 'Too many attempts' });
  tokenIp.hit(ip(req));
  const t = findToken(req.query.token, ['recover']);
  const a = t && db().admins.find(x => x.id === t.adminId && x.status === 'active');
  if (!a) return res.status(400).json({ error: 'This link is invalid or has expired' });
  res.json({ ok: true, username: a.username });
});
app.post('/api/admin/recover/reset', async (req, res) => {
  if (tokenIp.blocked(ip(req))) return res.status(429).json({ error: 'Too many attempts' });
  tokenIp.hit(ip(req));
  const t = findToken(req.body.token, ['recover']);
  const a = t && db().admins.find(x => x.id === t.adminId && x.status === 'active');
  if (!a) return res.status(400).json({ error: 'This link is invalid or has expired' });
  const pp = passwordProblem(req.body.password, a.username); if (pp) return res.status(400).json({ error: pp });
  const nextHash = await hashPw(req.body.password);
  // A second reset may have consumed the same token while bcrypt was running.
  if (t.used || t.exp <= Date.now()) return res.status(400).json({ error: 'This link is invalid or has expired' });
  a.passwordHash = nextHash; a.passwordChangedAt = new Date().toISOString();
  await useToken(t); endSessions(a.id); await store.audit('password_reset', a.id);
  mail(a.email, 'Your quiz admin password was changed', 'Your admin password was just changed using a recovery link. If this was not you, contact your support team immediately.');
  res.json({ ok: true });
});
app.post('/api/admin/recover/done', async (req, res) => { // "I only needed my username"
  const t = findToken(req.body.token, ['recover']); if (t) await useToken(t); res.json({ ok: true });
});

/* ----- change password / email (admin must be logged in) ----- */
app.post('/api/admin/password', requireAdmin, async (req, res) => {
  const a = req.admin;
  if (reauth.blocked(a.id)) return res.status(429).json({ error: 'Too many attempts. Wait 15 minutes.' });
  reauth.hit(a.id);
  if (!await bcrypt.compare(String(req.body.current || ''), a.passwordHash)) return res.status(401).json({ error: 'Current password is wrong' });
  const pp = passwordProblem(req.body.next, a.username); if (pp) return res.status(400).json({ error: pp });
  a.passwordHash = await hashPw(req.body.next); a.passwordChangedAt = new Date().toISOString();
  await store.save(); endSessions(a.id, req.sess.key); await store.audit('password_changed', a.id); reauth.clear(a.id);
  mail(a.email, 'Your quiz admin password was changed', 'Your admin password was just changed from the settings page. If this was not you, contact your support team immediately.');
  res.json({ ok: true });
});
// Step 1: logged in + password re-entered -> approval link goes to the CURRENT email.
app.post('/api/admin/email/request', requireAdmin, async (req, res) => {
  const a = req.admin;
  if (reauth.blocked(a.id)) return res.status(429).json({ error: 'Too many attempts. Wait 15 minutes.' });
  reauth.hit(a.id);
  if (!await bcrypt.compare(String(req.body.password || ''), a.passwordHash)) return res.status(401).json({ error: 'Password is wrong' });
  reauth.clear(a.id);
  const ne = normEmail(req.body.newEmail);
  if (!EMAIL_RE.test(ne)) return res.status(400).json({ error: 'Enter a valid email' });
  if (ne === a.email) return res.status(400).json({ error: 'That is already your email' });
  if (db().admins.some(x => x.id !== a.id && x.email === ne)) return res.status(400).json({ error: 'That email cannot be used' });
  const raw = await makeToken('email_old', a.id, { newEmail: ne });
  await store.audit('email_change_requested', a.id);
  mail(a.email, 'Approve changing your quiz admin email',
    `A request was made to change the admin email on this quiz.\n\nIf it was you, approve it within ${TOKEN_MIN} minutes:\n${APP_URL}/admin/confirm-email?token=${raw}\n\nWe will then send a second link to the NEW address. If it was not you, ignore this email and change your password.`);
  res.json({ ok: true, message: 'Check your current email and approve the change.' });
});
// Step 2 (link from the old email) and step 3 (link from the new email).
app.post('/api/admin/email/confirm', async (req, res) => {
  if (tokenIp.blocked(ip(req))) return res.status(429).json({ error: 'Too many attempts' });
  tokenIp.hit(ip(req));
  const t = findToken(req.body.token, ['email_old', 'email_new']);
  const a = t && db().admins.find(x => x.id === t.adminId && x.status === 'active');
  if (!a) return res.status(400).json({ error: 'This link is invalid or has expired' });
  const ne = t.payload.newEmail;
  if (db().admins.some(x => x.id !== a.id && x.email === ne)) { await useToken(t); return res.status(400).json({ error: 'That email cannot be used' }); }
  if (t.type === 'email_old') {
    await useToken(t);
    const raw = await makeToken('email_new', a.id, { newEmail: ne, oldEmail: a.email });
    mail(ne, 'Confirm your new quiz admin email',
      `Confirm that this address should become the admin email for the quiz:\n${APP_URL}/admin/confirm-email?token=${raw}\n\nThe link works once and expires in ${TOKEN_MIN} minutes.`);
    return res.json({ ok: true, step: 'old', message: 'Approved. Now open the link we sent to your NEW email to finish.' });
  }
  const oldEmail = a.email;
  a.email = ne; await useToken(t); await store.save(); await store.audit('email_changed', a.id);
  mail(oldEmail, 'Your quiz admin email was changed', 'The admin email for this quiz was changed to a new address. If this was not you, contact your support team immediately.');
  res.json({ ok: true, step: 'new', message: 'Your admin email has been updated.' });
});

/* ================= protected admin settings & ad library ================= */
function detectFileType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 8) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf.length >= 8 &&
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
    return { mime: 'image/png', ext: '.png', type: 'image' };
  }
  // JPEG: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg', type: 'image' };
  }
  // GIF: GIF87a or GIF89a
  if (buf.length >= 6 &&
      buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38 &&
      (buf[4] === 0x37 || buf[4] === 0x39) && buf[5] === 0x61) {
    return { mime: 'image/gif', ext: '.gif', type: 'image' };
  }
  // BMP: 42 4D ('BM')
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) {
    return { mime: 'image/bmp', ext: '.bmp', type: 'image' };
  }
  // WEBP: RIFF....WEBP
  if (buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mime: 'image/webp', ext: '.webp', type: 'image' };
  }
  // AVIF: ....ftyp and avif / avis
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis') {
      return { mime: 'image/avif', ext: '.avif', type: 'image' };
    }
    // MP4, MOV, M4V
    return { mime: 'video/mp4', ext: '.mp4', type: 'video' };
  }
  // QuickTime MOV without ftyp (moov, mdat, wide)
  if (buf.length >= 8) {
    const atom = buf.subarray(4, 8).toString('ascii');
    if (['moov', 'mdat', 'wide'].includes(atom)) {
      return { mime: 'video/mp4', ext: '.mov', type: 'video' };
    }
  }
  // WEBM / Matroska: 1A 45 DF A3
  if (buf.length >= 12 &&
      buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    const head = buf.subarray(0, Math.min(buf.length, 256)).toString('binary');
    if (head.includes('webm') || head.includes('matroska')) {
      return { mime: 'video/webm', ext: '.webm', type: 'video' };
    }
  }
  // OGG: 4F 67 67 53 ('OggS')
  if (buf.length >= 4 &&
      buf[0] === 0x4f && buf[1] === 0x67 && buf[2] === 0x67 && buf[3] === 0x53) {
    return { mime: 'video/ogg', ext: '.ogv', type: 'video' };
  }
  return null;
}

function validLink(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  if (!s || s.length > 300) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') return s;
  } catch {}
  return '';
}

const companyLogoPath = value => typeof value === 'string' && /^\/uploads\/company-[a-f0-9]{24}\.(png|jpg|webp|gif|bmp|avif)$/.test(value) ? value : '';

function removeUnusedCompanyLogo(src) {
  const logo = companyLogoPath(src);
  if (!logo || db().quizzes.some(q => q.companyLogo === logo)) return;
  try { fs.unlinkSync(path.join(store.UPLOAD_DIR, path.basename(logo))); }
  catch (error) { if (error.code !== 'ENOENT') console.error('[company logo] failed to remove old file:', error.message); }
}

const img = v => (typeof v === 'string' && (v === '' || /^data:image\/(png|jpe?g|webp|gif);base64,/.test(v))) ? v : '';
const str = (v, n) => String(v ?? '').slice(0, n);

/* ----- Ad library upload & delete (accepts any Content-Type as raw bytes, identifies by real signature) ----- */
app.post(
  '/api/admin/ads/upload',
  requireAdmin,
  express.raw({ type: () => true, limit: '100mb' }),
  async (req, res) => {
    const d = db();
    if (d.adLib.length >= 100) {
      return res.status(400).json({ error: 'Library limit reached (maximum 100 ads)' });
    }

    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      return res.status(400).json({ error: 'Empty file body received' });
    }

    const detected = detectFileType(buf);
    const declaredMime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();

    if (!detected) {
      return res.status(400).json({
        error: `Unsupported file type (declared: "${declaredMime || 'none'}"). Upload a PNG, JPG, WEBP, GIF, BMP, AVIF, MP4, MOV, WEBM, or OGG.`
      });
    }

    if (detected.type === 'image' && buf.length > MAX_IMAGE_BYTES) {
      const actMb = (buf.length / (1024 * 1024)).toFixed(1);
      return res.status(400).json({ error: `Image is ${actMb} MB (exceeds maximum 8 MB limit)` });
    }
    if (detected.type === 'video' && buf.length > MAX_VIDEO_BYTES) {
      const actMb = (buf.length / (1024 * 1024)).toFixed(1);
      return res.status(400).json({ error: `Video is ${actMb} MB (exceeds maximum ${MAX_VIDEO_MB} MB limit)` });
    }

    if (declaredMime && declaredMime !== 'application/octet-stream' && !declaredMime.startsWith('application/x-')) {
      const declaredIsVideo = declaredMime.startsWith('video/');
      const declaredIsImage = declaredMime.startsWith('image/');
      if ((declaredIsVideo && detected.type !== 'video') || (declaredIsImage && detected.type !== 'image')) {
        return res.status(400).json({
          error: `Declared Content-Type (${declaredMime}) does not match detected file content (${detected.mime})`
        });
      }
    }

    const fname = `ad-${crypto.randomBytes(12).toString('hex')}${detected.ext}`;
    const fpath = path.join(store.UPLOAD_DIR, fname);

    try {
      if (!fs.existsSync(store.UPLOAD_DIR)) fs.mkdirSync(store.UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(fpath, buf);
    } catch (e) {
      console.error('[ads] failed to save file:', e.message);
      return res.status(500).json({ error: 'Could not write file to disk' });
    }

    let name = String(req.query.name || '').trim().replace(/[<>"/\\?*%:|]/g, '').slice(0, 40);
    if (!name) name = detected.type === 'video' ? 'Video ad' : 'Image ad';

    const ad = {
      id: uid(),
      type: detected.type,
      src: `/uploads/${fname}`,
      name,
      link: '',
      size: buf.length
    };
    d.adLib.push(ad);
    try { await store.save(); }
    catch (error) {
      d.adLib = d.adLib.filter(item => item.id !== ad.id);
      try { fs.unlinkSync(fpath); } catch {}
      console.error('[ads] failed to persist ad metadata:', error.message);
      return res.status(500).json({ error: 'Could not save ad details' });
    }
    res.json({ ok: true, ad });
  }
);

app.delete('/api/admin/ads/:id', requireAdmin, async (req, res) => {
  const d = db();
  const id = String(req.params.id || '');
  const idx = d.adLib.findIndex(a => a.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Ad not found' });
  const [ad] = d.adLib.splice(idx, 1);

  if (d.adSlots.top === id) d.adSlots.top = '';
  if (d.adSlots.bottom === id) d.adSlots.bottom = '';

  for (const q of d.questions) {
    if (Array.isArray(q.adIds)) {
      q.adIds = q.adIds.filter(x => x !== id);
    }
    if (q.adId === id) q.adId = q.adIds ? (q.adIds[0] || '') : '';
  }

  await store.save();
  if (ad.src && ad.src.startsWith('/uploads/')) {
    const filename = path.basename(ad.src);
    const filepath = path.join(store.UPLOAD_DIR, filename);
    try { if (fs.existsSync(filepath)) fs.unlinkSync(filepath); }
    catch (e) { console.error('[ads] failed to delete file:', e.message); }
  }
  res.json({ ok: true });
});

app.put('/api/admin/ad-placement', requireAdmin, async (req, res) => {
  const d = db();
  const validAdIds = new Set(d.adLib.map(ad => ad.id));
  const normalizeSlot = value => {
    const slot = value === undefined ? '' : String(value);
    return slot === '' || slot === 'rotate' || validAdIds.has(slot) ? slot : null;
  };
  const top = normalizeSlot(req.body?.top);
  const bottom = normalizeSlot(req.body?.bottom);
  if (top === null || bottom === null || typeof req.body?.adsOn !== 'boolean' || typeof req.body?.adsOnQuizList !== 'boolean') {
    return res.status(400).json({ error: 'Choose valid banner settings.' });
  }

  const previous = {
    adsOn: d.settings.adsOn,
    adsOnQuizList: d.settings.adsOnQuizList,
    adSlots: { ...(d.adSlots || {}) }
  };
  d.settings.adsOn = req.body.adsOn;
  d.settings.adsOnQuizList = req.body.adsOnQuizList;
  d.adSlots = { top, bottom };
  try { await store.save(); }
  catch (error) {
    d.settings.adsOn = previous.adsOn;
    d.settings.adsOnQuizList = previous.adsOnQuizList;
    d.adSlots = previous.adSlots;
    console.error('[ad placement] failed to save:', error.message);
    return res.status(500).json({ error: 'Could not save ad placement settings.' });
  }
  res.json({ ok: true, settings: { adsOn: d.settings.adsOn, adsOnQuizList: d.settings.adsOnQuizList }, adSlots: d.adSlots });
});

app.put('/api/admin/quizzes/:id/ad-slots', requireAdmin, async (req, res) => {
  const d = db();
  const quiz = (d.quizzes || []).find(q => q.id === req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
  const validAdIds = new Set(d.adLib.map(ad => ad.id));
  const normalizeSlot = value => {
    const slot = value === undefined ? 'inherit' : String(value);
    return slot === 'inherit' || slot === 'none' || slot === 'rotate' || validAdIds.has(slot) ? slot : null;
  };
  const top = normalizeSlot(req.body?.top);
  const bottom = normalizeSlot(req.body?.bottom);
  if (top === null || bottom === null) return res.status(400).json({ error: 'Choose a valid banner ad' });

  const previousSlots = quiz.adSlots;
  quiz.adSlots = { top, bottom };
  try { await store.save(); }
  catch (error) {
    quiz.adSlots = previousSlots;
    console.error('[quiz ad slots] failed to save:', error.message);
    return res.status(500).json({ error: 'Could not save quiz banner settings' });
  }
  res.json({ ok: true, adSlots: quiz.adSlots });
});

app.put('/api/admin/question-ad-slots', requireAdmin, async (req, res) => {
  const d = db();
  const requested = req.body?.questions;
  if (!Array.isArray(requested) || requested.length < 1 || requested.length > MAXQ) {
    return res.status(400).json({ error: 'Choose at least one question ad change to apply.' });
  }
  const validSelectors = new Set(['', 'none', 'rotate', 'default_top', 'default_bottom', ...d.adLib.map(ad => ad.id)]);
  const updates = new Map();
  for (const item of requested) {
    if (!item || typeof item.id !== 'string' || updates.has(item.id) || !Array.isArray(item.adIds) || item.adIds.length !== 2) {
      return res.status(400).json({ error: 'Invalid question ad settings.' });
    }
    if (!item.adIds.every(selector => typeof selector === 'string' && validSelectors.has(selector))) {
      return res.status(400).json({ error: 'Choose valid ads for each question.' });
    }
    if (!d.questions.some(question => question.id === item.id)) {
      return res.status(400).json({ error: 'Save new questions before applying their ad settings.' });
    }
    updates.set(item.id, item.adIds);
  }

  const changedQuestions = d.questions.filter(question => updates.has(question.id));
  const previous = changedQuestions.map(question => ({ id: question.id, adIds: [...(question.adIds || [])], adId: question.adId }));
  for (const question of changedQuestions) {
    question.adIds = [...updates.get(question.id)];
    question.adId = question.adIds[0] || '';
  }
  try { await store.save(); }
  catch (error) {
    const prior = new Map(previous.map(question => [question.id, question]));
    for (const question of changedQuestions) {
      const saved = prior.get(question.id);
      question.adIds = saved.adIds;
      question.adId = saved.adId;
    }
    console.error('[question ads] failed to save:', error.message);
    return res.status(500).json({ error: 'Could not save question ad settings.' });
  }
  res.json({ ok: true });
});

app.put('/api/admin/quizzes/:id/company-name', requireAdmin, async (req, res) => {
  const quiz = db().quizzes.find(q => q.id === req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
  if (typeof req.body?.companyName !== 'string' || req.body.companyName.length > 60) {
    return res.status(400).json({ error: 'Company name must be 60 characters or fewer' });
  }
  quiz.companyName = req.body.companyName.trim();
  try { await store.save(); }
  catch (error) {
    console.error('[company name] failed to save:', error.message);
    return res.status(500).json({ error: 'Could not save company name' });
  }
  res.json({ ok: true, companyName: quiz.companyName });
});

app.post('/api/admin/quizzes/:id/company-logo', requireAdmin, express.raw({ type: () => true, limit: MAX_IMAGE_BYTES + 1 }), async (req, res) => {
  const quiz = db().quizzes.find(q => q.id === req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length === 0) return res.status(400).json({ error: 'Choose a logo image to upload' });
  const detected = detectFileType(buf);
  if (!detected || detected.type !== 'image') return res.status(400).json({ error: 'Unsupported logo image type' });
  if (buf.length > MAX_IMAGE_BYTES) return res.status(400).json({ error: 'Company logo exceeds the 8 MB limit' });
  const declaredMime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (declaredMime && declaredMime !== 'application/octet-stream' && declaredMime !== detected.mime) {
    return res.status(400).json({ error: 'Logo content does not match its declared image type' });
  }

  const filename = `company-${crypto.randomBytes(12).toString('hex')}${detected.ext}`;
  const filepath = path.join(store.UPLOAD_DIR, filename);
  try {
    if (!fs.existsSync(store.UPLOAD_DIR)) fs.mkdirSync(store.UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(filepath, buf, { flag: 'wx' });
    const previousLogo = quiz.companyLogo;
    quiz.companyLogo = `/uploads/${filename}`;
    try { await store.save(); }
    catch (error) {
      quiz.companyLogo = previousLogo;
      throw error;
    }
    removeUnusedCompanyLogo(previousLogo);
    res.json({ ok: true, companyLogo: quiz.companyLogo });
  } catch (error) {
    try { fs.unlinkSync(filepath); } catch {}
    console.error('[company logo] failed to save:', error.message);
    res.status(500).json({ error: 'Could not save company logo' });
  }
});

app.delete('/api/admin/quizzes/:id/company-logo', requireAdmin, async (req, res) => {
  const quiz = db().quizzes.find(q => q.id === req.params.id);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
  const previousLogo = quiz.companyLogo;
  quiz.companyLogo = '';
  try { await store.save(); }
  catch (error) {
    quiz.companyLogo = previousLogo;
    console.error('[company logo] failed to remove:', error.message);
    return res.status(500).json({ error: 'Could not remove company logo' });
  }
  removeUnusedCompanyLogo(previousLogo);
  res.json({ ok: true });
});

app.get('/api/admin/data', requireAdmin, (req, res) => {
  const d = db();
  res.json({
    settings: d.settings,
    categories: d.categories,
    categoryOverrides: d.categoryOverrides || {},
    quizzes: d.quizzes,
    questions: d.questions,
    adLib: d.adLib,
    adSlots: d.adSlots,
    board: boardOut(null, true),
    bank: QUESTIONS_BANK
  });
});

app.put('/api/admin/data', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const d = db();
  const validAdIds = new Set(d.adLib.map(a => a.id));
  const validSpecial = new Set(['', 'none', 'rotate', 'default_top', 'default_bottom']);

  // 1. Categories validation
  if (Array.isArray(b.categories)) {
    const rawCats = b.categories;
    const catList = [];
    const seenNames = new Set();
    let hasUncat = false;

    for (const c of rawCats) {
      if (!c || typeof c !== 'object') continue;
      const cId = String(c.id || '').trim();
      let cName = String(c.name || '').trim().slice(0, 24);
      if (!cName) continue;
      if (cId === 'cat_uncategorized') {
        cName = 'Uncategorized';
        hasUncat = true;
      }
      const lower = cName.toLowerCase();
      if (seenNames.has(lower)) continue;
      seenNames.add(lower);
      catList.push({ id: cId || `cat_${uid()}`, name: cName });
      if (catList.length >= 15) break;
    }
    if (!hasUncat) {
      catList.push({ id: 'cat_uncategorized', name: 'Uncategorized' });
    }
    d.categories = catList;
  }

  const validCategoryIds = new Set(d.categories.map(c => c.id));
  const catNameMap = new Map(d.categories.map(c => [c.id, c.name]));

  // 2. Category overrides
  if (b.categoryOverrides && typeof b.categoryOverrides === 'object') {
    const cleanOverrides = {};
    for (const [k, v] of Object.entries(b.categoryOverrides)) {
      if (typeof k === 'string' && validCategoryIds.has(v)) {
        cleanOverrides[k] = v;
      }
    }
    d.categoryOverrides = cleanOverrides;
  }

  // Helper to validate a question object
  const validateQuestion = (q) => {
    if (!q || !Array.isArray(q.opts) || q.opts.length < MINO || q.opts.length > MAXO) return null;
    const correct = Number(q.correct);
    if (!Number.isInteger(correct) || correct < 0 || correct >= q.opts.length) return null;

    let qAdIds = [];
    if (Array.isArray(q.adIds)) {
      qAdIds = q.adIds.filter(id => typeof id === 'string' && (validSpecial.has(id) || validAdIds.has(id)));
    }
    if (typeof q.adId === 'string' && (validSpecial.has(q.adId) || validAdIds.has(q.adId))) {
      qAdIds[0] = q.adId;
    }
    const qAdId = qAdIds[0] || (typeof q.adId === 'string' && (validSpecial.has(q.adId) || validAdIds.has(q.adId)) ? q.adId : '');

    let catId = q.categoryId;
    if (!validCategoryIds.has(catId)) {
      const matched = d.categories.find(c => c.name.toLowerCase() === String(q.category || '').toLowerCase());
      catId = matched ? matched.id : 'cat_uncategorized';
    }
    const catName = catNameMap.get(catId) || 'Uncategorized';

    return {
      id: /^[a-f0-9]{6,20}$/.test(q.id || '') ? q.id : uid(),
      bankId: typeof q.bankId === 'string' ? q.bankId : '',
      categoryId: catId,
      category: catName,
      text: str(q.text, 300),
      img: img(q.img),
      correct,
      opts: q.opts.map(o => ({ t: str(o.t, 80), img: img(o.img) })),
      adId: qAdId,
      adIds: qAdIds
    };
  };

  // 3. Questions Bank validation (all 77+ questions)
  if (Array.isArray(b.questions)) {
    const validBank = [];
    for (const q of b.questions) {
      const validQ = validateQuestion(q);
      if (validQ) validBank.push(validQ);
      if (validBank.length >= MAXQ) break;
    }
    if (validBank.length >= 1) {
      d.questions = validBank;
      if (Array.isArray(d.quizzes)) {
        const qMap = new Map(validBank.map(q => [q.id, q]));
        for (const qz of d.quizzes) {
          if (Array.isArray(qz.questions)) {
            qz.questions = qz.questions.map(q => qMap.get(q.id) || q);
          }
        }
      }
    }
  }

  // 4. Quizzes validation
  if (Array.isArray(b.quizzes)) {
    if (b.quizzes.length < 1) return res.status(400).json({ error: 'At least one quiz must exist' });
    const newQuizzes = [];
    const usedQuizIds = new Set();
    for (const qz of b.quizzes) {
      if (!qz || typeof qz !== 'object') continue;
      const title = str(qz.title, 60).trim() || 'Untitled quiz';
      let qzId = String(qz.id || uid());
      while (usedQuizIds.has(qzId)) qzId = uid();
      usedQuizIds.add(qzId);
      const num = Math.max(1, Math.min(MAX_QUIZ_NUM, parseInt(qz.num) || 20));
      const questions = [];
      if (Array.isArray(qz.questions)) {
        for (const rawQ of qz.questions) {
          const validQ = validateQuestion(rawQ);
          if (validQ) questions.push(validQ);
          if (questions.length >= 20) break;
        }
      }
      const available = !!qz.available && questions.length > 0;
      const skipped = Array.isArray(qz.skipped) ? qz.skipped.filter(s => typeof s === 'string').slice(0, 200) : [];
      const priorQuiz = (d.quizzes || []).find(q => q.id === qzId);
      const requestedSlug = String(priorQuiz?.slug || qz.slug || '').trim().toLowerCase();
      const slug = requestedSlug && !store.RESERVED_SLUGS.has(requestedSlug)
        ? requestedSlug
        : store.makeUniqueSlug(title, qzId, [...(d.quizzes || []), ...newQuizzes]);
      const companyName = typeof qz.companyName === 'string'
        ? str(qz.companyName, 60).trim()
        : str(priorQuiz?.companyName, 60).trim();
      const logoInput = typeof qz.companyLogo === 'string' ? qz.companyLogo : priorQuiz?.companyLogo;
      const companyLogo = companyLogoPath(logoInput);
      const requestedAdSlots = qz.adSlots && typeof qz.adSlots === 'object' ? qz.adSlots : priorQuiz?.adSlots || {};
      const normalizeQuizAdSlot = value => {
        const slot = value === undefined ? 'inherit' : String(value);
        return slot === 'inherit' || slot === 'none' || slot === 'rotate' || validAdIds.has(slot) ? slot : 'inherit';
      };

      newQuizzes.push({
        id: qzId,
        title,
        slug,
        num,
        available,
        questions,
        skipped,
        companyName,
        companyLogo,
        adSlots: {
          top: normalizeQuizAdSlot(requestedAdSlots.top),
          bottom: normalizeQuizAdSlot(requestedAdSlots.bottom)
        }
      });
    }

    if (newQuizzes.length === 0) return res.status(400).json({ error: 'At least one valid quiz is required' });
    d.quizzes = newQuizzes;
  } else if (Array.isArray(b.questions) && (!d.quizzes || !d.quizzes.length)) {
    // Backwards compatibility for single-quiz legacy calls if quizzes not set
    d.quizzes = [{
      id: uid(),
      title: 'My quiz',
      slug: 'my-quiz',
      num: Math.max(1, Math.min(MAX_QUIZ_NUM, parseInt(s.num) || 20)),
      available: d.questions.length > 0,
      questions: d.questions.slice(0, 20),
      skipped: []
    }];
  }

  // 4. Ads library
  if (Array.isArray(b.adLib)) {
    const inputById = new Map();
    for (const item of b.adLib) {
      if (item && item.id) inputById.set(item.id, item);
    }
    for (const ad of d.adLib) {
      const input = inputById.get(ad.id);
      if (input) {
        if (typeof input.name === 'string') ad.name = str(input.name, 40).trim() || (ad.type === 'video' ? 'Video ad' : 'Image ad');
        ad.link = validLink(input.link);
      }
    }
  }

  // 5. Ad slots
  const rawSlots = b.adSlots || {};
  d.adSlots = {
    top: (rawSlots.top === 'rotate' || validAdIds.has(rawSlots.top)) ? rawSlots.top : '',
    bottom: (rawSlots.bottom === 'rotate' || validAdIds.has(rawSlots.bottom)) ? rawSlots.bottom : ''
  };

  // 6. Settings
  const s = b.settings || {};
  d.settings = {
    owner: str(s.owner, 30).trim() || 'Friend',
    num: Math.max(1, Math.min(MAX_QUIZ_NUM, parseInt(s.num) || 20)),
    adsOn: !!s.adsOn,
    adsOnQuizList: s.adsOnQuizList === undefined ? true : !!s.adsOnQuizList
  };

  await store.save();
  res.json({
    ok: true,
    settings: d.settings,
    quizzes: d.quizzes,
    categories: d.categories,
    categoryOverrides: d.categoryOverrides,
    adLib: d.adLib,
    adSlots: d.adSlots,
    board: boardOut(null, true)
  });
});
app.delete('/api/admin/board/:id', requireAdmin, async (req, res) => { const d = db(); d.board = d.board.filter(e => e.id !== req.params.id && e.submissionId !== req.params.id); await store.save(); res.json({ ok: true }); });
app.delete('/api/admin/board', requireAdmin, async (req, res) => { db().board = []; await store.save(); res.json({ ok: true }); });

app.get('/:slug', (req, res, next) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  if (store.RESERVED_SLUGS.has(slug)) return next();
  const d = db();
  const quiz = (d.quizzes || []).find(q => q.slug === slug);
  if (quiz && quiz.available && quiz.questions && quiz.questions.length > 0) {
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
  res.status(404).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Quiz Not Available - ${d.settings.owner || 'Friend'}'s Quiz</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body class="player" style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;text-align:center;">
  <div style="max-width:440px;background:#fff;border-radius:24px;padding:36px 28px;box-shadow:0 12px 36px rgba(0,0,0,0.08);margin:auto;">
    <div style="font-size:48px;margin-bottom:12px">🔍</div>
    <h2 style="font-family:'Fredoka',sans-serif;font-size:24px;margin-bottom:12px;color:#222;">Quiz Not Available</h2>
    <p style="color:#666;font-size:14px;line-height:1.6;margin-bottom:24px;">
      ${quiz ? 'This quiz is not currently available for players.' : "The quiz you are looking for doesn't exist or may have been removed."}
    </p>
    <a href="/" class="cta" style="display:inline-block;padding:12px 28px;text-decoration:none;border-radius:12px;">Go to Home</a>
  </div>
</body>
</html>`);
});

app.use('/api/admin', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => res.status(err.type === 'entity.too.large' ? 400 : (err.status || 500)).json({ error: err.type === 'entity.too.large' ? `File exceeds maximum allowed size of ${MAX_VIDEO_MB} MB` : 'Server error' }));

async function bootstrap() {
  await store.init();
  prepareSetup();
  recoverPendingSubmissions();
  if (require.main === module || process.env.LISTEN === 'true') {
    app.listen(PORT, () => console.log(`Friend Quiz running at http://localhost:${PORT}   (admin: ${APP_URL}/admin/login)`));
  }
}
if (require.main === module || process.env.LISTEN === 'true') bootstrap().catch(error => { console.error('[startup] Application initialization failed:', error.message); process.exit(1); });
module.exports = { app };
