const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); };
const api = async (url, body) => {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
};

let Q = null, R = null;
let currentSlug = '';
let revealTimer = null;
let rotOffset = 0;
const nameHTML = t => esc(t).replace(/\{name\}/g, `<span class="nm">${esc(Q ? Q.owner : 'Friend')}</span>`);
function show(id) {
  ['sList', 'sStart', 'sQuiz', 'sCount', 'sRes'].forEach(x => $('#' + x)?.classList.toggle('hidden', x !== id));
  $('#foot').classList.toggle('hidden', id === 'sStart' || id === 'sList');
  if (id !== 'sQuiz') document.body.dataset.cat = '';
  window.scrollTo(0, 0);
}

function resolveAd(choice, step) {
  if (!Q.adLib || !Q.adLib.length) return null;
  if (choice === 'rotate') {
    const idx = (rotOffset + step) % Q.adLib.length;
    return Q.adLib[idx] || null;
  }
  if (choice === 'default_top') {
    return Q.adSlots.top === 'rotate' ? resolveAd('rotate', step) : (Q.adLib.find(a => a.id === Q.adSlots.top) || null);
  }
  if (choice === 'default_bottom') {
    return Q.adSlots.bottom === 'rotate' ? resolveAd('rotate', step) : (Q.adLib.find(a => a.id === Q.adSlots.bottom) || null);
  }
  if (choice) {
    return Q.adLib.find(a => a.id === choice) || null;
  }
  return null;
}

function renderAdMedia(ad) {
  if (!ad || !ad.src) return '';
  const media = ad.type === 'video'
    ? `<video src="${esc(ad.src)}" autoplay muted loop playsinline preload="auto"></video>`
    : `<img src="${esc(ad.src)}" alt="${esc(ad.name || 'Advertisement')}">`;
  if (ad.link) {
    return `<a href="${esc(ad.link)}" target="_blank" rel="noopener noreferrer sponsored">${media}</a>`;
  }
  return media;
}

function updateAds(screen, qIndex = 0) {
  if (!Q.adsOn) {
    $('#adTop').innerHTML = '';
    $('#adBottom').innerHTML = '';
    ['#adTop', '#adBottom', '.adlabel'].forEach(s => $(s).classList.add('hidden'));
    return;
  }

  let topAd = null;
  let bottomAd = null;
  let hideTop = false;
  let hideBottom = false;

  if (screen === 'quiz' && Q.questions[qIndex]) {
    const q = Q.questions[qIndex];
    const adIds = Array.isArray(q.adIds) && q.adIds.length ? q.adIds : (q.adId ? [q.adId] : ['']);

    if (adIds.includes('none')) {
      hideTop = true;
      hideBottom = true;
    } else {
      // Slot 1: Top banner ad
      const choice1 = adIds[0] || '';
      if (choice1 === 'default_bottom') {
        topAd = resolveAd('default_bottom', qIndex);
      } else if (choice1 === 'default_top' || choice1 === '') {
        topAd = resolveAd('default_top', qIndex);
      } else {
        topAd = resolveAd(choice1, qIndex);
      }

      // Slot 2: Bottom banner ad
      if (adIds.length >= 2) {
        const choice2 = adIds[1];
        if (choice2 === 'default_top') {
          bottomAd = resolveAd('default_top', qIndex);
        } else if (choice2 === 'default_bottom' || choice2 === '') {
          bottomAd = resolveAd('default_bottom', qIndex);
        } else {
          bottomAd = resolveAd(choice2, qIndex);
        }
      } else {
        // Only 1 ad selected: Bottom slot uses default bottom banner
        bottomAd = resolveAd('default_bottom', qIndex);
      }
    }
  } else {
    topAd = resolveAd('default_top', 0);
    bottomAd = resolveAd('default_bottom', 0);
  }

  const topEl = $('#adTop'), botEl = $('#adBottom');
  topEl.innerHTML = hideTop ? '' : renderAdMedia(topAd);
  botEl.innerHTML = hideBottom ? '' : renderAdMedia(bottomAd);

  document.querySelectorAll('.ad video').forEach(v => {
    v.muted = true;
    v.play().catch(() => {});
    v.onerror = () => {
      const parentAd = v.closest('.ad');
      if (parentAd) parentAd.classList.add('hidden');
    };
  });

  const showTop = !hideTop && (topAd !== null || (screen !== 'quiz' && Q.adSlots.top !== '' && Q.adSlots.top !== 'none'));
  const showBot = !hideBottom && (bottomAd !== null || (screen !== 'quiz' && Q.adSlots.bottom !== '' && Q.adSlots.bottom !== 'none'));
  topEl.classList.toggle('hidden', hideTop || (!showTop && !topAd));
  botEl.classList.toggle('hidden', hideBottom || (!showBot && !bottomAd));
  $('.adlabel').classList.toggle('hidden', hideBottom || (!showBot && !bottomAd));
}

async function init() {
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (path && !['admin', 'index.html', 'auth'].includes(path)) {
    try {
      currentSlug = decodeURIComponent(path).trim().toLowerCase();
    } catch {
      currentSlug = path.trim().toLowerCase();
    }
  }

  try {
    const url = currentSlug ? `/api/quiz?slug=${encodeURIComponent(currentSlug)}` : '/api/quiz';
    const data = await api(url);

    if (data.multiple) {
      renderQuizList(data);
      return;
    }

    Q = data;
    setupQuizStart();
  } catch (err) {
    if (currentSlug) {
      $('#sStart').innerHTML = `
        <div class="hero">
          <div style="font-size:42px;margin-bottom:12px">🔍</div>
          <h1>Quiz Not Available</h1>
          <p>This quiz is not available right now.</p>
          <a href="/" class="cta" style="display:inline-block;padding:12px 28px;text-decoration:none;border-radius:12px;margin-top:12px">Browse Quizzes</a>
        </div>
      `;
      show('sStart');
    } else {
      $('#sStart').innerHTML = `
        <div class="hero">
          <div style="font-size:42px;margin-bottom:12px">😴</div>
          <h1>No Quiz Available</h1>
          <p>There are no quizzes available to play right now. Check back later!</p>
          <a id="adminLogin" class="admin-login-link" href="/admin/login">Admin Login</a>
        </div>
      `;
      show('sStart');
    }
  }
}

function renderQuizList(data) {
  Q = data;
  Q.adLib = Array.isArray(Q.adLib) ? Q.adLib : [];
  Q.adSlots = Q.adSlots || { top: '', bottom: '' };
  rotOffset = Math.floor(Math.random() * (Q.adLib.length || 1));
  updateAds('start');
  $$('.owner').forEach(e => e.textContent = data.owner);
  document.title = `Quizzes - ${data.owner}`;
  const container = $('#quizListCards');
  container.innerHTML = (data.quizzes || []).map(qz => `
    <div class="quiz-select-card" data-slug="${esc(qz.slug)}">
      <div>
        <h3 class="quiz-select-title">${esc(qz.title)}</h3>
        <span class="quiz-select-meta">${qz.num} questions</span>
      </div>
      <div>
        <button type="button" class="btn-play-quiz" data-slug="${esc(qz.slug)}">Play</button>
      </div>
    </div>
  `).join('');

  $$('.btn-play-quiz').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      window.location.href = `/${btn.dataset.slug}`;
    };
  });

  $$('.quiz-select-card').forEach(card => {
    card.onclick = () => {
      window.location.href = `/${card.dataset.slug}`;
    };
  });

  show('sList');
}

function setupQuizStart() {
  Q.adLib = Array.isArray(Q.adLib) ? Q.adLib : [];
  Q.adSlots = Q.adSlots || { top: '', bottom: '' };
  rotOffset = Math.floor(Math.random() * (Q.adLib.length || 1));
  $$('.owner').forEach(e => e.textContent = Q.owner);
  const companyBrand = $('#companyBrand');
  const companyBrandLogo = $('#companyBrandLogo');
  const companyName = String(Q.companyName || '').trim();
  const companyLogo = typeof Q.companyLogo === 'string' ? Q.companyLogo : '';
  $('#companyBrandName').textContent = companyName;
  companyBrandLogo.classList.toggle('hidden', !companyLogo);
  if (companyLogo) companyBrandLogo.src = companyLogo;
  companyBrand.classList.toggle('hidden', !companyName && !companyLogo);
  document.body.classList.toggle('has-company-brand', !!(companyName || companyLogo));

  if (Q.title) {
    document.title = `${Q.title} - How well do you know ${Q.owner}?`;
    const sub = $('#quizSubtitle');
    if (sub) {
      sub.textContent = Q.title;
      sub.classList.remove('hidden');
    }
  } else {
    document.title = `How well do you know ${Q.owner}?`;
  }

  $('#nQ').textContent = Q.questions.length;
  updateAds('start');
  show('sStart');
}

const normalizePhone = value => {
  const raw = String(value || '').replace(/[\s()-]/g, '');
  const digits = raw.replace(/^\+/, '');
  if (/^\+?91[6-9]\d{9}$/.test(raw)) return `+${digits}`;
  if (/^[6-9]\d{9}$/.test(raw)) return `+91${raw}`;
  return raw;
};
const validPhone = value => /^\+91[6-9]\d{9}$/.test(normalizePhone(value));
function updateStartButton() {
  const nameOk = !!$('#pName').value.trim();
  $('#goBtn').disabled = !nameOk || !validPhone($('#pPhone').value);
}
$('#pName').oninput = updateStartButton;
$('#pPhone').oninput = updateStartButton;
$('#pName').onkeydown = $('#pPhone').onkeydown = event => {
  if (event.key === 'Enter' && !$('#goBtn').disabled) $('#goBtn').click();
};
$('#goBtn').onclick = async () => {
  if ($('#goBtn').disabled) return;
  try {
    const res = await api('/api/start', {
      name: $('#pName').value.trim(),
      quizId: Q && Q.quizId,
      phone: normalizePhone($('#pPhone').value)
    });
    R = { playId: res.playId, submissionId: res.submissionId, quizId: res.quizId, i: 0, score: 0, name: $('#pName').value.trim(), lock: false };
    if (Array.isArray(res.questions) && res.questions.length) {
      Q.questions = res.questions;
    }
    show('sQuiz'); renderQ();
  } catch (e) { toast(e.message); }
};

function renderQ() {
  const q = Q.questions[R.i]; R.lock = false;
  document.body.dataset.cat = q.category || '';
  updateAds('quiz', R.i);

  const badge = $('#catBadge');
  if (badge) badge.textContent = q.category || 'Friends';

  $('#qMeta').textContent = `Question ${R.i + 1} of ${Q.questions.length}`;
  $('#bar').style.width = ((R.i + 1) / Q.questions.length * 100) + '%';

  // If options have images, don't show header image; if options don't have images and question has an image, show it
  const hasOptImg = (q.opts || []).some(o => o.img);
  const h = $('#qHead');
  const showHead = !hasOptImg && !!q.img;
  h.classList.toggle('hidden', !showHead);
  if (showHead) h.src = q.img;

  $('#qText').innerHTML = nameHTML(q.text);

  // Render option cards in 2 columns (3 columns on >600px if >=3 options; 1 column if 2 text options)
  const isSingle = !hasOptImg && q.opts.length <= 2;
  const isCols3 = q.opts.length >= 3;
  $('#opts').className = 'opts' + (isSingle ? ' single' : '') + (isCols3 ? ' cols-3' : '');
  $('#opts').innerHTML = q.opts.map((o, i) => `
    <button class="opt" data-i="${i}" type="button">
      ${o.img ? `<img src="${o.img}" class="opt-img" alt="${esc(o.t)}">` : ''}
      <span class="opt-label">${esc(o.t)}</span>
    </button>
  `).join('');

  $$('#opts .opt').forEach(b => b.onclick = () => pick(+b.dataset.i));

  // Trigger smooth slide-in animation for next question
  const qText = $('#qText'), opts = $('#opts');
  qText.classList.remove('slide-in');
  opts.classList.remove('slide-in');
  void qText.offsetWidth; // trigger reflow
  qText.classList.add('slide-in');
  opts.classList.add('slide-in');
}
async function pick(i) {
  if (R.lock) return; R.lock = true;
  const q = Q.questions[R.i];
  let correctIndex;
  try { ({ correctIndex } = await api('/api/answer', { playId: R.playId, qid: q.id, choice: i })); }
  catch (e) { R.lock = false; return toast(e.message); }
  if (i === correctIndex) R.score++;
  $$('#opts .opt').forEach(b => {
    const k = +b.dataset.i; b.disabled = true;
    if (k === correctIndex) {
      b.classList.add('ok');
      if (k === i) {
        b.classList.add('pop-correct');
        burstConfetti(b);
      }
    } else if (k === i) {
      b.classList.add('bad', 'shake');
    } else {
      b.classList.add('dim');
    }
  });
  revealTimer = setTimeout(() => {
    revealTimer = null;
    R.i < Q.questions.length - 1 ? (R.i++, renderQ()) : finish();
  }, 1100);
}

// Exit quiz handlers
$('#exitBtn').onclick = () => {
  $('#exitModal').classList.remove('hidden');
};
$('#exitKeepBtn').onclick = () => {
  $('#exitModal').classList.add('hidden');
};
$('#exitConfirmBtn').onclick = async () => {
  $('#exitModal').classList.add('hidden');
  if (revealTimer) {
    clearTimeout(revealTimer);
    revealTimer = null;
  }
  const pid = R ? R.playId : null;
  R = null;
  if (pid) {
    api('/api/exit', { playId: pid }).catch(() => {});
  }
  // Return to start page; username is preserved in #pName
  show('sStart');
  updateAds('start');
};

function burstConfetti(card) {
  if (!card || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rect = card.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const colors = ['#1f9d55', '#34d399', '#f59e0b', '#ec4899', '#6366f1', '#3b82f6', '#ffd166'];
  const container = document.createElement('div');
  container.className = 'confetti-burst';
  document.body.appendChild(container);

  for (let i = 0; i < 16; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    const angle = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const dist = 45 + Math.random() * 55;
    const tx = Math.cos(angle) * dist;
    const ty = Math.sin(angle) * dist - 20;
    const rot = (Math.random() - 0.5) * 720;
    const color = colors[i % colors.length];
    const size = 6 + Math.random() * 4;
    const isCircle = Math.random() > 0.5;

    p.style.setProperty('--tx', `${tx}px`);
    p.style.setProperty('--ty', `${ty}px`);
    p.style.setProperty('--rot', `${rot}deg`);
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.width = `${size}px`;
    p.style.height = `${size}px`;
    p.style.background = color;
    p.style.borderRadius = isCircle ? '50%' : '2px';

    container.appendChild(p);
  }

  setTimeout(() => container.remove(), 700);
}
async function finish() {
  if (!R || R.submitting) return;
  const submitStartedAt = Date.now();
  R.submitting = true;
  if (!R.savePending) show('sCount');
  let res = null;
  const delays = [0, 500, 1000, 2000, 4000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) await new Promise(resolve => setTimeout(resolve, delays[attempt]));
    try {
      res = await api('/api/finish', { playId: R.playId, submissionId: R.submissionId, quizId: R.quizId });
      if (!res.saved || res.submissionId !== R.submissionId || res.quizId !== R.quizId) {
        throw new Error('Server has not confirmed this result yet');
      }
      break;
    } catch (error) {
      console.warn('Automatic quiz result save will retry:', error.message);
    }
  }
  if (!res || !res.saved) {
    R.submitting = false;
    R.savePending = true;
    show('sRes');
    $('#rTitle').textContent = 'Saving your result';
    $('#rMsg').textContent = "We're having trouble saving your result. Please wait while we try again.";
    $('#rN').textContent = '';
    $('#rT').textContent = '';
    $('#bCount').textContent = '';
    $('#bList').textContent = '';
    setTimeout(() => { if (R && R.savePending) finish(); }, 5000);
    return;
  }
  R.savePending = false;
  const remainingDisplayDelay = Math.max(0, 1600 - (Date.now() - submitStartedAt));
  if (remainingDisplayDelay) await new Promise(resolve => setTimeout(resolve, remainingDisplayDelay));
  R.submitting = false;
  $('#rN').textContent = res.score; $('#rT').textContent = res.total;
  $('#rTitle').textContent = `You scored ${res.score}/${res.total}!`;
  const p = res.score / res.total;
  $('#rMsg').textContent = p >= .8 ? 'Excellent work! Keep it up!' : p >= .5 ? 'Nice try! Keep it up!' : 'Good effort! Keep practicing!';
  updateAds('res');
  show('sRes');
  const COL = ['#fde08a', '#7dd3f5', '#f9b4c8', '#b6e8b0', '#d4c2f7', '#ffc9a3'];
  $('#bCount').textContent = `${res.board.length} played`;
  $('#bList').innerHTML = res.board.map((e, i) => {
    const mine = e.id === res.me;
    return `<div class="row ${mine ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="av" style="background:${COL[(e.n.charCodeAt(0) || 0) % COL.length]}">${esc((e.n[0] || '?').toUpperCase())}</span><span class="nmx">${esc(e.n)}${mine ? "<small>That's you!</small>" : ''}</span><span class="sc">${e.s}/${e.t}</span></div>`;
  }).join('');
  $('#arc').style.strokeDashoffset = 226; setTimeout(() => $('#arc').style.strokeDashoffset = 226 * (1 - p), 60);
}
init();
