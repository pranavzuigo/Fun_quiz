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
const nameHTML = t => esc(t).replace(/\{name\}/g, `<span class="nm">${esc(Q.owner)}</span>`);
function show(id) {
  ['sStart', 'sQuiz', 'sCount', 'sRes'].forEach(x => $('#' + x).classList.toggle('hidden', x !== id));
  $('#foot').classList.toggle('hidden', id === 'sStart');
  window.scrollTo(0, 0);
}

async function init() {
  try { Q = await api('/api/quiz'); } catch { return toast('Could not load the quiz'); }
  $$('.owner').forEach(e => e.textContent = Q.owner);
  document.title = `How well do you know ${Q.owner}?`;
  $('#nQ').textContent = Q.questions.length;
  const on = !!Q.ads;
  $('#adTop').innerHTML = on && Q.ads[0] ? `<img src="${Q.ads[0]}" alt="Advertisement">` : '';
  $('#adBottom').innerHTML = on && Q.ads[1] ? `<img src="${Q.ads[1]}" alt="Advertisement">` : '';
  ['#adTop', '#adBottom', '.adlabel'].forEach(s => $(s).classList.toggle('hidden', !on));
  show('sStart');
}
$('#pName').oninput = () => $('#goBtn').disabled = !$('#pName').value.trim();
$('#pName').onkeydown = e => { if (e.key === 'Enter' && !$('#goBtn').disabled) $('#goBtn').click(); };
$('#goBtn').onclick = async () => {
  try {
    const { playId } = await api('/api/start', { name: $('#pName').value.trim() });
    R = { playId, i: 0, score: 0, name: $('#pName').value.trim(), lock: false };
    show('sQuiz'); renderQ();
  } catch (e) { toast(e.message); }
};

function renderQ() {
  const q = Q.questions[R.i]; R.lock = false;
  $('#qMeta').textContent = `Question ${R.i + 1} of ${Q.questions.length}`;
  $('#bar').style.width = ((R.i + 1) / Q.questions.length * 100) + '%';
  const h = $('#qHead'); h.classList.toggle('hidden', !q.img); if (q.img) h.src = q.img;
  $('#qText').innerHTML = nameHTML(q.text);
  const hasImg = q.opts.some(o => o.img);
  $('#opts').className = 'opts' + (!hasImg && q.opts.length < 3 && q.opts.length % 2 ? ' single' : '');
  $('#opts').innerHTML = q.opts.map((o, i) => `<button class="opt" data-i="${i}">${o.img ? `<img src="${o.img}" alt="">` : ''}<span>${esc(o.t)}</span></button>`).join('');
  $$('#opts .opt').forEach(b => b.onclick = () => pick(+b.dataset.i));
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
    if (k === correctIndex) b.classList.add('ok'); else if (k === i) b.classList.add('bad'); else b.classList.add('dim');
  });
  setTimeout(() => { R.i < Q.questions.length - 1 ? (R.i++, renderQ()) : finish(); }, 1100);
}
async function finish() {
  show('sCount');
  const [res] = await Promise.all([api('/api/finish', { playId: R.playId }), new Promise(r => setTimeout(r, 1600))]);
  $('#rN').textContent = res.score; $('#rT').textContent = res.total;
  $('#rTitle').textContent = `You scored ${res.score}/${res.total}!`;
  const p = res.score / res.total;
  $('#rMsg').textContent = p >= .8 ? `Wow ${R.name}, you really know ${Q.owner}!` : p >= .5 ? `Nice, ${R.name}! You know ${Q.owner} well.` : `Good try, ${R.name}! Time to catch up with ${Q.owner}.`;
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
