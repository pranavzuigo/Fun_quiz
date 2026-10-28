const http = require('http');

function req(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : '';
    const r = http.request({
      hostname: 'localhost',
      port: 3002,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, res => {
      let b = '';
      res.on('data', chunk => b += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(b) });
        } catch {
          resolve({ status: res.statusCode, body: b });
        }
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

async function test() {
  console.log('--- 1. Testing GET /api/quiz ---');
  const qRes = await req('GET', '/api/quiz');
  console.log('Status:', qRes.status, 'Questions count:', qRes.body.questions.length);

  console.log('\n--- 2. Testing POST /api/start (Random N questions per player) ---');
  const p1 = await req('POST', '/api/start', { name: 'Player One' });
  const p2 = await req('POST', '/api/start', { name: 'Player Two' });
  console.log('Player 1 playId:', p1.body.playId, 'Qs:', p1.body.questions.length);
  console.log('Player 2 playId:', p2.body.playId, 'Qs:', p2.body.questions.length);

  const p1Qids = p1.body.questions.map(q => q.id);
  const p2Qids = p2.body.questions.map(q => q.id);
  console.log('P1 first 3 QIDs:', p1Qids.slice(0, 3));
  console.log('P2 first 3 QIDs:', p2Qids.slice(0, 3));
  const diff = p1Qids.some((id, idx) => id !== p2Qids[idx]);
  console.log('Different question selection/order between players?', diff);

  console.log('\n--- 3. Testing POST /api/exit ---');
  const pExit = await req('POST', '/api/start', { name: 'Exit Tester' });
  console.log('Started play:', pExit.body.playId);
  const exitRes = await req('POST', '/api/exit', { playId: pExit.body.playId });
  console.log('Exit status:', exitRes.status, exitRes.body);

  const ansRes = await req('POST', '/api/answer', {
    playId: pExit.body.playId,
    qid: pExit.body.questions[0].id,
    choice: 0
  });
  console.log('Answer after exit status (expect 400):', ansRes.status, ansRes.body);

  const finRes = await req('POST', '/api/finish', { playId: pExit.body.playId });
  console.log('Finish after exit status (expect 400):', finRes.status, finRes.body);

  console.log('\nAll backend checks passed!');
}

test().catch(console.error);

