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
3. Optionally copy `.env.example` to `.env` and configure the app.
4. Configure `friend_quiz` MySQL credentials in `.env` using `DATABASE_SETUP.md`.
5. Run `npm run db:test`.
6. Run `npm run db:preflight`, then `npm run db:migrate`.
7. `npm start`
8. Open the address configured by `APP_URL` (the sample `.env.example` uses http://localhost:3000).

Quiz and admin data use MySQL after migration and cutover. Original `data.json` and `uploads/`
are retained as backups. Uploaded media remains stored in `uploads/`.

## First admin
The terminal prints a **setup code**. Open http://localhost:3000/admin/setup, enter the code and choose a
username, email and password. After that setup is closed. Log in later via the small **Admin Login** link
on the first quiz screen (or /admin/login).

Without SMTP settings, recovery emails are printed in the terminal (development only).

## Participant details
Participants enter a username and a 10-digit Indian mobile number before starting a quiz. The number may include the `+91` country code; it is normalized to `+91…`, validated, and not added to quiz results.

## Advertisements (v2)
The app features a dynamic ad management system with automatic client-side screenshot optimization, drag-and-drop, clipboard pasting, streaming disk uploads, video playability testing, and dedicated per-question ad controls.
- **Supported Formats:**
  - **Images:** Any image displayable by the browser: screenshots, PNG, JPG/JPEG, WEBP, GIF (animated GIFs preserved), BMP, AVIF.
    - Large screen captures (2K/4K) and pasted screenshots are automatically normalized and downscaled to max 1600 px in the browser before upload, avoiding oversized errors.
    - Opaque images are compressed as JPEG (0.85 quality); images with transparency are saved as PNG.
  - **Videos:** MP4, WEBM, QuickTime MOV, M4V, OGG/OGV (up to `MAX_VIDEO_MB`, default 25 MB; configurable up to 100 MB).
    - Uploaded via streaming directly to disk with a strict size cap to protect server RAM.
    - Real-time upload progress bar and playability check.
  - Strict server-side magic byte inspection rejects spoofed extensions, SVGs, HTML, PDFs, and executable files.
- **Library & Placement:**
  - Up to 30 ads in the library.
  - Drag-and-drop file upload and Ctrl+V clipboard paste support in the Ads tab.
  - Banner slots (Top & Bottom) can be set to **None**, a specific library ad, or **Rotate through all ads**.
  - **Ads per question:** Dedicated table in the Ads tab allowing each question to be set to **No ad** (`none`), **Default top banner** (`""`), **Rotate through all ads** (`rotate`), or an individual library ad with live thumbnail preview.
  - Quick action buttons to "Apply to all questions" or "Clear all (use default)".
  - Video ads autoplay muted and loop seamlessly on mobile and desktop (`width: 100%`, max height 180px, `object-fit: cover`, no sideways scroll at 360 px).
  - Click-through links (`http://` or `https://` only) open securely in a new tab with `rel="noopener noreferrer sponsored"`.
- **Storage & Backup:**
  - Quiz settings, questions, admin accounts, and results are stored in the local `data.json` file.
  - Ad media files are stored on disk in the `uploads/` directory (or the path set in `UPLOAD_DIR`).
  - `data.json` and `uploads/` are gitignored. On a live server (VPS, Docker, Render, Railway), mount both to persistent storage and include them in regular backups.

## Upgrading from the earlier "localhost admin" version
Keep your `data.json`: questions, ads and scores are preserved. The old admin marker is ignored; create the admin through setup.

Details, recovery steps and privacy policy: `docs/ADMIN-ACCESS.md`.
