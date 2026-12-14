# MySQL backup and restore

This project stores quiz data in MySQL and uploaded media in the configured `UPLOAD_DIR` (normally `uploads/`). A database backup alone is incomplete: restore the matching media backup too.

## Create a complete backup

From the `quiz-server` directory, run:

```powershell
npm run db:backup
```

The command creates a timestamped SQL dump and a timestamped media copy under `../database-backups/`, outside the app's served `public/` directory. The folder is excluded from Git. The SQL dump uses `mysqldump --single-transaction` and refuses to run unless the configured database is `friend_quiz`, all 20 expected tables exist, and all base tables use InnoDB. It includes views, triggers, routines, and events when present. The script does not run schema changes or write to MySQL.

The SQL manifest records the database name, UTC creation time, file size, SHA-256 checksum, table list, row counts observed during verification, and programmable-object inventory. The media manifest records each copied relative path, byte size, SHA-256 checksum, and whether all MySQL-referenced `/uploads/` files existed.

If `mysqldump` is not on `PATH`, set `MYSQLDUMP_PATH` to its executable path for the command. The scripts use a temporary client option file and do not print credentials.

## Verify a SQL backup

```powershell
npm run db:verify-backup -- "C:\path\to\friend-quiz-backup-YYYY-MM-DD-HH-MM-SS.sql"
```

Without a path, the command verifies the newest SQL backup under `database-backups/mysql/`. It checks the manifest, non-zero file size, SHA-256 checksum, all 20 table definitions, and absence of statements selecting or creating the production database. This verifies the file and structure; only an isolated restore verifies that it can be loaded.

## Provision a separate restore-test database

The restore test never creates or empties a database. An administrator must first create a new, empty database and a separate account with privileges only on that test database. Use a unique password that differs from the production application password. Do not use `friend_quiz_app` for restore testing.

Run the following once in MySQL Workbench as a separate database administrator, substituting a newly generated test-only password:

```sql
CREATE DATABASE friend_quiz_restore_test
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'friend_quiz_restore_test_app'@'localhost'
  IDENTIFIED BY 'REPLACE_WITH_A_UNIQUE_TEST_ONLY_PASSWORD';
GRANT ALL PRIVILEGES ON friend_quiz_restore_test.*
  TO 'friend_quiz_restore_test_app'@'localhost';
```

Do not grant this account access to `friend_quiz`. The restore command checks its current account, global/schema grants, destination database name, and that the destination is empty. It refuses to restore into any database other than `friend_quiz_restore_test`.

Supply the test credentials only in the process environment for the restore command; do not add them to the production `.env`:

```powershell
$env:MYSQL_RESTORE_TEST_HOST = "localhost"
$env:MYSQL_RESTORE_TEST_PORT = "3306"
$env:MYSQL_RESTORE_TEST_DATABASE = "friend_quiz_restore_test"
$env:MYSQL_RESTORE_TEST_USER = "friend_quiz_restore_test_app"
$env:MYSQL_RESTORE_TEST_PASSWORD = "<test-only password>"
npm run db:restore-test -- "C:\path\to\friend-quiz-backup-YYYY-MM-DD-HH-MM-SS.sql"
```

Clear those variables from the shell when finished. `mysql.exe` must be on `PATH` or configured through `MYSQL_PATH`.

## What the restore test verifies

The script imports the SQL dump into the empty test database, then compares it with the live source using read-only queries. It requires the expected 20 tables, compares each table's normalized `SHOW CREATE TABLE` fingerprint and SHA-256 digest of every ordered row, compares foreign-key definitions, and checks the inventory of views, triggers, routines, and events. It also compares the live row counts to the backup manifest, so application writes made since the dump cause the test to stop instead of falsely reporting a match. The restored database is left in place for review; the script never drops or clears it.

This test requires a test account that can create the dump's tables and records in `friend_quiz_restore_test` only. The production connection is used only for read-only comparison queries, never for restore writes.

## Restore uploaded media

The media backup is under `database-backups/media/<backup-id>/uploads/`, with original names and directory structure. Review `media-manifest.json`; its file list includes sizes and SHA-256 checksums. The backup command also checks local upload paths referenced by the MySQL question, quiz, ad, and logo payloads.

For a test restore, copy that matching `uploads/` directory to a separate test upload directory and point only the test instance at it. For actual recovery, restore the matching media directory to the configured persistent upload volume, preserving paths. Restore the SQL and its matching media backup as a pair.

## Emergency recovery precautions

1. Put the site into maintenance mode and stop application writes before a production recovery.
2. Preserve the current database and uploads as a separate recovery point before changing anything.
3. Verify the selected SQL and media manifests and rehearse the restore into the isolated test database first.
4. Confirm table/row digests, foreign keys, upload checksums, and a manual application smoke check on the restored test copy.
5. Plan production recovery separately. These scripts never restore into production; production recovery requires an explicit, reviewed operator procedure and a maintenance window.

The default backup location is on the same machine as the workspace. Copy verified backups to an access-controlled, encrypted off-site location and establish a retention schedule. A local copy alone does not protect against machine or disk loss.
