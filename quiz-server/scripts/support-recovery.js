// Support recovery when an admin has LOST ACCESS to their registered email.  Run on the server:  npm run support-recovery
// There is no bypass password. This tool cannot read or set the admin's password. It only:
//   1. records who verified the client and how,
//   2. sends a verification link to the NEW email the client proves they own,
//   3. (after the admin clicks it) the registered email changes, the old address is notified, and the admin
//      then uses "Forgot username or password?" with the new email to choose a new password.
require('../env');
const readline = require('readline');
const os = require('os');
const store = require('../store');
const crypto = require('crypto');
const { sendMail } = require('../mailer');
const rl = readline.createInterface({ input: process.stdin });
const queue = [], waiting = [];
rl.on('line', l => waiting.length ? waiting.shift()(l.trim()) : queue.push(l.trim()));
rl.on('close', () => { while (waiting.length) waiting.shift()(''); });
const ask = q => { process.stdout.write(q); return new Promise(r => queue.length ? r(queue.shift()) : waiting.push(r)); };
const quit = async () => { rl.close(); await store.close(); };
const PORT = process.env.PORT || 3000;
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/$/, '');

(async () => {
  await store.init();
  const d = store.get();
  console.log('\n=== Admin email recovery (support) ===');
  console.log('Do NOT continue until ownership has been verified using the agreed procedure (docs/ADMIN-ACCESS.md).\n');
  if (!d.admins.length) { console.log('No admin account exists. Use first-time setup instead.'); return quit(); }
  const operator = await ask('Your name (support person): ');
  const ref = await ask('Verification reference (ticket / contract / call record id): ');
  if (!operator || !ref) { console.log('Name and reference are required. Cancelled.'); return quit(); }
  console.log('\nVerification checklist (all must be true):');
  console.log(' - You confirmed the requester is authorised to manage this quiz for the client');
  console.log(' - You confirmed it through a channel other than the lost email (contract contact, call-back, ID, hosting-account ownership)');
  if ((await ask('Type YES to confirm: ')) !== 'YES') { console.log('Cancelled.'); return quit(); }
  let a = d.admins[0];
  if (d.admins.length > 1) { const u = await ask('Admin username: '); a = d.admins.find(x => x.username === u); if (!a) { console.log('Not found.'); return quit(); } }
  const ne = (await ask('NEW email the admin controls: ')).toLowerCase();
  if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(ne)) { console.log('Invalid email.'); return quit(); }
  if (d.admins.some(x => x.id !== a.id && x.email === ne)) { console.log('That email cannot be used.'); return quit(); }
  d.tokens = d.tokens.filter(t => !(t.type === 'email_new' && t.adminId === a.id));
  const raw = crypto.randomBytes(32).toString('hex');
  d.tokens.push({ id: store.uid(), type: 'email_new', adminId: a.id, hash: crypto.createHash('sha256').update(raw).digest('hex'),
    payload: { newEmail: ne, oldEmail: a.email }, exp: Date.now() + 30 * 60e3, used: false });
  await store.save();
  await sendMail({ to: ne, subject: 'Confirm your new quiz admin email',
    text: `Support has started an email recovery for your quiz admin account.\nConfirm that this address should become the admin email (valid 30 minutes, works once):\n${APP_URL}/admin/confirm-email?token=${raw}\n` });
  let who = 'unknown'; try { who = os.userInfo().username; } catch {}
  await store.audit('support_recovery_started', a.id, `operator=${operator}; ref=${ref}; os=${who}`);
  console.log('\nDone. A verification link was sent to the new email. After the admin confirms it:');
  console.log(' - the old address is notified automatically (if it still exists)');
  console.log(' - the admin uses "Forgot username or password?" with the NEW email to set a new password');
  console.log(' - tell the client through a verified channel that this recovery took place (required by policy)\n');
  rl.close();
  await store.close();
})().catch(async error => { console.error('Support recovery failed:', error.message); rl.close(); await store.close().catch(() => {}); process.exitCode = 1; });
