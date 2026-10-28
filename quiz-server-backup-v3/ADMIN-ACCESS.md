# Admin access, recovery and privacy

Plain-language guide for the developer and the client.

## 1. The two kinds of access

| Who | How they enter | What they can do |
|---|---|---|
| Normal quiz user | Types a **username**, presses **Start Test**. No password. | Take the quiz, appear on the Friendboard. |
| Administrator | Small **Admin Login** link on the first screen (it disappears once the test starts). Username or email + password. | Edit questions, options, images, number of questions, ads, Friendboard, and their own account. |

The server checks the admin role on **every** admin request. Hiding a button is never the protection.

### Limits of username-only entry
A username is only a label. It does **not** prove who someone is: anyone can type any name,
including someone else's. That is why:
- two players can use the same name; each result is kept separately and shown as `Sam`, `Sam (2)`;
- nobody can open another person's records by typing their name (the app keeps no private
  per-user records; the only thing stored is the public Friendboard line: name + score);
- no email or other personal data is collected from players.

## 2. First admin account
1. Start the server. While no admin exists it prints a **setup code** in the terminal
   (or uses `ADMIN_SETUP_CODE` from `.env`).
2. Open `/admin/setup`, enter the code, username, email and password (min. 10 characters).
3. Setup then closes permanently. There is no default password and nothing is stored in frontend code.

Only the person who can see the server terminal / `.env` can create the first admin. A public visitor cannot.

## 3. Passwords
- Stored only as a **bcrypt hash** (cost 12). The original password is never stored, logged or returned,
  and cannot be recovered by anyone, developers included.
- Login failures are rate-limited (per IP and per account name). Responses never say which part was wrong.
- Sessions use an HttpOnly, SameSite=Strict cookie (Secure in production). Admin changes also need a
  per-session CSRF token and a same-origin check. Logging out or changing/resetting the password ends sessions.

## 4. Forgot username or password
1. `/admin/forgot` -> admin enters the registered email.
2. The page always gives the same answer, whether or not an account exists.
3. If it matches, a link is emailed (valid 30 minutes, works once; only its hash is stored).
4. Opening the link shows the **username** and lets the admin choose a **new password**. A new password
   or "I only needed my username" uses the link up. The old password is never shown or emailed.
5. A "your password was changed" notice goes to the registered email.

## 5. Change registered email (Admin -> Account)
1. Logged in **and** password re-entered.
2. Approval link -> the **current** email.
3. Confirmation link -> the **new** email.
4. Only after both are clicked does the email change. The old address is told, and the event is written to the audit log.
   The new address is not shown anywhere before then. Duplicate emails are refused.

## 6. If the admin loses access to their email
There is no backdoor and no master password. The controlled procedure:
1. The client contacts the authorised support person.
2. Support verifies **ownership and authority** through a channel other than the lost mailbox. Agree this
   list with the client in advance, for example: a call-back to the contract contact, a signed request on
   company letterhead, proof of control of the domain or hosting account, ID of the person.
3. Support, with access to the server, runs `npm run support-recovery`. It asks for the support person's name,
   a verification reference and a typed `YES`, then sends a confirmation link to the **new** email the client controls.
4. When the client clicks it, the registered email changes, the old address is notified, and the
   admin uses "Forgot username or password?" to set a new password.
5. Support tells the client through a verified channel that the recovery happened. It is recorded in the audit log.

**If the client has no recovery method left** (no mailbox, no access to the server): nothing can be
done from inside the website, by design. The person who controls the hosting account / server can run the
support tool or restore from a backup. If nobody can prove control of the server, you must settle
ownership first (contract, domain registrar, hosting account holder) before touching the server.

## 7. Developer access to admin emails
- Only **admin** emails exist in the system. Players have none.
- There is **no web page or API** that shows emails. The only way is `npm run admin-emails` on the server,
  so it works for whoever already has server or file access, and each run is audit-logged.
- If the app runs on the client's infrastructure, developers do **not** automatically have that access.
  Agree it in writing: who may view, why, and for how long. Tell the client that the developer can see the admin email.
- Passwords cannot be retrieved by anyone, only reset by the admin through the steps above.

## 8. Email (SMTP) and secrets
Put credentials in `.env` (see `.env.example`); never in code or Git. Without SMTP:
- development: emails are printed in the terminal so you can test links
- production: nothing is sent (a warning is logged). **Set SMTP before going live**, or recovery cannot work.

## 9. Before going live
- Use **HTTPS** and set `NODE_ENV=production`, `APP_URL=https://your-domain`, `TRUST_PROXY=true` if behind a proxy.
- `data.json` holds all data: keep it out of Git and **back it up**.
- Sessions and rate-limit counters live in memory, so a restart logs admins out and clears the counters.
- Run **one** server instance (the data file is not designed for several at once). For heavy use, move to a database.
- Work on a Git branch or keep a copy of the old folder before upgrading.

## 10. What was tested
Automated checks cover: first-admin setup and its closing, login (wrong/right, by name or email), unknown-user
response, brute-force limit, protected routes and APIs without login, CSRF and foreign-origin blocking, password
reset (single use, expiry, reuse, sessions ended), change password, two-step email change, duplicate email,
no plaintext passwords or raw tokens in `data.json`, no hashes in API responses, support tools, and that the quiz
still works. **Not tested:** delivery through a real SMTP provider, HTTPS deployment, and heavy traffic.
