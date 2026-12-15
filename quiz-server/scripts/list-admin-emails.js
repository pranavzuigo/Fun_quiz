// Lists registered admin emails. Run on the server only:  npm run admin-emails
// Works only for someone who can already read this server's files (server/hosting access).
// It never shows passwords or password hashes (those cannot be read back anyway), and every run is audit-logged.
require('../env');
const os = require('os');
const store = require('../store');
async function main() {
await store.init();
const d = store.get();
console.log('\nRegistered admin emails (admin accounts only; quiz players have no email stored)\n');
if (!d.admins.length) console.log('  (no admin account yet)');
for (const a of d.admins) console.log(`  ${a.username.padEnd(20)} ${a.email.padEnd(32)} status=${a.status}  created=${String(a.createdAt || '').slice(0, 10)}`);
console.log('\nPolicy: view emails only for support or maintenance the client has agreed to. This access was logged.\n');
let who = 'unknown'; try { who = os.userInfo().username; } catch {}
await store.audit('emails_viewed_by_cli', null, 'os user: ' + who);
await store.close();
}
main().catch(async error => { console.error('Could not read admin records:', error.message); await store.close().catch(() => {}); process.exitCode = 1; });
