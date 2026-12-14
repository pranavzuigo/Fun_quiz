# MySQL migration guide

## Current state

The application has a MySQL runtime store. Before final cutover, run preflight, migration,
reconciliation, and the database/HTTP regression tests. The original `data.json` and `uploads`
directory remain as immutable migration backups.

## Configure locally

Install the driver in this project directory; this updates `package.json` and `package-lock.json` locally:

```powershell
npm install mysql2
```

Add these keys to the local `quiz-server/.env` (the password stays local and must not be committed):

```dotenv
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=friend_quiz
MYSQL_USER=friend_quiz_app
MYSQL_PASSWORD=your-local-password
```

The database must already exist, and the application user needs permission to create tables, select, and insert. The importer does not update existing rows. Keep the existing JSON store and uploads directory unchanged.

## Before import

1. Make a fresh copy of the project, `data.json`, and `uploads`.
2. If `friend_quiz` already contains tables or data, make and verify a MySQL backup and inspect the existing schema and records. The importer rejects destination count mismatches or rows with different payloads; do not clear tables to make it pass.
3. Run the source-only preflight:

```powershell
node scripts/migrate-json-to-mysql.js --preflight
```

Preflight checks source shape, IDs, duplicate slugs, relationships, option indexes, media references and file hashes. It writes a report under `migration_reports/` and does not connect to MySQL.

## Import and reconciliation

After reviewing the backup and preflight report, run:

```powershell
node scripts/migrate-json-to-mysql.js
```

The importer creates missing tables, imports records in a transaction, preserves the full JSON payload for each record, rejects conflicting existing rows, checks destination counts and compares stored payloads against source payloads. On failure it rolls back data inserts and writes a failure report. DDL table creation itself is not transactional in MySQL and may leave empty tables after an import failure; it never removes existing tables or data.

An exact repeat is intended to be safe. Existing rows must match their source payloads and expected destination counts. Do not treat an importer exit code of zero as a runtime cutover: this step only imports and verifies.

## Recovery

If preflight or import fails, keep the original JSON, uploads, backup, and generated report. Do not delete or rewrite destination data. Review the exact failure and resolve it without overwriting conflicting records; then rerun preflight and reconciliation. The app continues using JSON until runtime MySQL integration is implemented and verified separately.
