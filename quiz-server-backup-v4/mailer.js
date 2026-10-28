// Sends email through SMTP. Credentials come from environment variables (.env), never from code.
// If SMTP is not configured:
//   - development: the email is printed in the server console so you can test the links
//   - production:  nothing is sent and a warning is logged (tokens are never written to logs in production)
let transport = null;
const configured = () => !!process.env.SMTP_HOST;

async function sendMail({ to, subject, text }) {
  if (configured()) {
    if (!transport) {
      const port = Number(process.env.SMTP_PORT || 587);
      transport = require('nodemailer').createTransport({
        host: process.env.SMTP_HOST, port, secure: port === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
      });
    }
    await transport.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to, subject, text });
    return;
  }
  if (process.env.NODE_ENV === 'production') { console.error('[mail] SMTP is not configured, email was NOT sent.'); return; }
  console.log(`\n[DEV MAIL - SMTP not configured, printed here for testing only]\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`);
}
module.exports = { sendMail, configured };
