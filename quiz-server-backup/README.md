# Friend Quiz

"How well do you know [name]?" quiz with a Friendboard, ads, and a secure admin panel.

## Folder layout
```
quiz-server/
  server.js  store.js  mailer.js  env.js      <- backend
  package.json  .env.example  .gitignore
  public/   index.html  player.js  style.css  <- what players see
  views/    auth.html   admin.html            <- admin login pages + admin panel (panel needs login)
  scripts/  list-admin-emails.js  support-recovery.js
  docs/     ADMIN-ACCESS.md                   <- read this
```

## Run
1. Install Node.js (nodejs.org). Check: `node -v`
2. In this folder: `npm install`
3. (Optional) copy `.env.example` to `.env` and edit it.
4. `npm start`
5. Quiz: http://localhost:3000

## First admin
The terminal prints a **setup code**. Open http://localhost:3000/admin/setup, enter the code and choose a
username, email and password. After that setup is closed. Log in later via the small **Admin Login** link
on the first quiz screen (or /admin/login).

Without SMTP settings, recovery emails are printed in the terminal (development only).

## Upgrading from the earlier "localhost admin" version
Keep your `data.json`: questions, ads and scores are preserved. The old admin marker is ignored; create the admin through setup.

Details, recovery steps and privacy policy: `docs/ADMIN-ACCESS.md`.
