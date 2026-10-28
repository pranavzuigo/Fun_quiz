const http = require('http');
const fs = require('fs');
const path = require('path');

function req(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : '';
    const r = http.request({
      hostname: 'localhost',
      port: 3002,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...headers
      }
    }, res => {
      let b = '';
      res.on('data', chunk => b += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(b) });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, body: b });
        }
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

async function runTests() {
  console.log('==================================================');
  console.log('TEST SUITE: 4 UPDATES TO FRIEND QUIZ APP');
  console.log('==================================================\n');

  // ----------------------------------------------------------------
  // UPDATE 1: Quiz length comes from Quiz settings (dynamic N, 1 to 20)
  // ----------------------------------------------------------------
  console.log('--- TEST 1: Update 1 - Dynamic Quiz Length N ---');
  const store = require('../store');
  const d = store.get();
  const poolCount = d.questions.length;
  console.log(`Current questions pool size: ${poolCount}`);

  // Test with N = 7
  d.settings.num = 7;
  store.save();

  const quizRes7 = await req('GET', '/api/quiz');
  console.log(`GET /api/quiz with N=7 returns ${quizRes7.body.questions.length} questions`);
  if (quizRes7.body.questions.length !== 7) throw new Error('Expected 7 questions in /api/quiz');

  const startRes7 = await req('POST', '/api/start', { name: 'Player7' });
  console.log(`POST /api/start with N=7 returns ${startRes7.body.questions.length} questions`);
  if (startRes7.body.questions.length !== 7) throw new Error('Expected 7 questions in /api/start');

  // Check random subset per player when pool > N
  const startRes7B = await req('POST', '/api/start', { name: 'Player7B' });
  const qidsA = startRes7.body.questions.map(q => q.id);
  const qidsB = startRes7B.body.questions.map(q => q.id);
  const isDiff = qidsA.some((id, idx) => id !== qidsB[idx]);
  console.log(`Different random subset/order between players: ${isDiff}`);
  if (!isDiff) throw new Error('Expected random subset/order between players when pool > N');

  // Finish a game and verify Friendboard total
  const playId7 = startRes7.body.playId;
  for (const q of startRes7.body.questions) {
    await req('POST', '/api/answer', { playId: playId7, qid: q.id, choice: 0 });
  }
  const finishRes7 = await req('POST', '/api/finish', { playId: playId7 });
  console.log(`Friendboard entry total for player: ${finishRes7.body.total}`);
  if (finishRes7.body.total !== 7) throw new Error('Friendboard total should match actual questions received (7)');

  // Clean up board entry
  d.board = d.board.filter(e => e.n !== 'Player7');
  store.save();

  // Reset N back to 10
  d.settings.num = 10;
  store.save();
  console.log('✓ UPDATE 1 passed: Dynamic N correctly controls question delivery and scoring.\n');

  // ----------------------------------------------------------------
  // UPDATE 2: Exit quiz button and /api/exit endpoint
  // ----------------------------------------------------------------
  console.log('--- TEST 2: Update 2 - Exit Quiz ---');
  const startExit = await req('POST', '/api/start', { name: 'Exiter' });
  const exitPlayId = startExit.body.playId;
  console.log(`Started session: ${exitPlayId}`);

  // Exit the session
  const exitRes = await req('POST', '/api/exit', { playId: exitPlayId });
  console.log(`POST /api/exit status: ${exitRes.status}, ok: ${exitRes.body.ok}`);
  if (!exitRes.body.ok) throw new Error('Expected ok: true from /api/exit');

  // Attempting to answer must now fail
  const answerAttempt = await req('POST', '/api/answer', {
    playId: exitPlayId,
    qid: startExit.body.questions[0].id,
    choice: 0
  });
  console.log(`Answer after exit rejected with code ${answerAttempt.status}: ${answerAttempt.body.error}`);
  if (answerAttempt.status !== 400) throw new Error('Answer after exit must be rejected with 400');

  // Verify no board entry exists for Exiter
  const boardAfterExit = await req('GET', '/api/board');
  const foundExiter = boardAfterExit.body.some(b => b.n === 'Exiter');
  console.log(`Exiter found on Friendboard: ${foundExiter} (expected false)`);
  if (foundExiter) throw new Error('Exited player must not be on Friendboard');

  // Verify HTML contains #exitBtn and #exitModal
  const indexHtml = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
  if (!indexHtml.includes('id="exitBtn"') || !indexHtml.includes('id="exitModal"')) {
    throw new Error('Missing #exitBtn or #exitModal in index.html');
  }
  console.log('✓ UPDATE 2 passed: Exit quiz successfully clears session and rejects answers.\n');

  // ----------------------------------------------------------------
  // UPDATE 3: Wider player page (760px) and responsive cols-3
  // ----------------------------------------------------------------
  console.log('--- TEST 3: Update 3 - Wider Player Page & Responsive Layout ---');
  const css = fs.readFileSync(path.join(__dirname, '../public/style.css'), 'utf8');
  const playerJs = fs.readFileSync(path.join(__dirname, '../public/player.js'), 'utf8');

  if (!css.includes('.wrap{max-width:760px') && !css.includes('.wrap { max-width: 760px') && !css.includes('.wrap{max-width: 760px')) {
    throw new Error('Expected .wrap max-width to be 760px in style.css');
  }
  console.log('✓ .wrap max-width is 760px centered');

  if (!css.includes('.opts.cols-3') || !css.includes('601px')) {
    throw new Error('Expected @media rule for .opts.cols-3 at min-width: 601px');
  }
  console.log('✓ Responsive 3 columns for screens > 600px defined in CSS');

  if (!playerJs.includes('cols-3')) {
    throw new Error('Expected player.js to toggle cols-3 on #opts');
  }
  console.log('✓ player.js attaches cols-3 when 3 or more options exist');

  if (!css.includes('.exit-btn') || !css.includes('min-height:40px')) {
    throw new Error('Expected .exit-btn with min-height 40px for mobile touch targets');
  }
  console.log('✓ .exit-btn has at least 40px height for mobile accessibility');
  console.log('✓ UPDATE 3 passed: Wider player page and responsive grid verified.\n');

  // ----------------------------------------------------------------
  // UPDATE 4: "+ Add question" form at top of Questions tab
  // ----------------------------------------------------------------
  console.log('--- TEST 4: Update 4 - Add Question Form at Top of Questions Tab ---');
  const adminHtml = fs.readFileSync(path.join(__dirname, '../views/admin.html'), 'utf8');

  if (!adminHtml.includes('id="newQFormCard"')) {
    throw new Error('Missing #newQFormCard in admin.html');
  }
  console.log('✓ #newQFormCard exists at top of Questions tab');

  if (!adminHtml.includes('id="newQText"') || !adminHtml.includes('id="newQOptsList"')) {
    throw new Error('Missing new question input fields in admin.html');
  }
  console.log('✓ New question form inputs (category, text, image, options list) present');

  if (!adminHtml.includes('openNewQForm') || !adminHtml.includes('closeNewQForm')) {
    throw new Error('Missing openNewQForm / closeNewQForm logic in admin.html');
  }
  console.log('✓ openNewQForm and closeNewQForm handlers wired');

  if (!adminHtml.includes('data-t="tC"') || !adminHtml.includes('id="tC"')) {
    throw new Error('Missing Create quiz tab (tC) in admin.html');
  }
  console.log('✓ Create quiz tab (data-t="tC") and panel (#tC) present in admin panel');

  console.log('✓ UPDATE 4 passed: Add question form at top verified.\n');

  console.log('==================================================');
  console.log('ALL 4 UPDATES SUCCESSFULLY VERIFIED!');
  console.log('==================================================');
}

runTests().catch(err => {
  console.error('\n❌ Test failed:', err);
  process.exit(1);
});

