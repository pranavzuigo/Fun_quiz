# MySQL migration report

Audit date: 2026-12-12

Source SHA-256: `72b56efdfc22bf9e505d1457e3c0c951663d5ace3a8da344f4023a1bbc4982df`

## Verification

| Category | Source Count | MySQL Count | Status |
|---|---:|---:|---|
| app_settings | 1 | Not imported | NOT TESTED |
| categories | 7 | Not imported | NOT TESTED |
| category_overrides | 0 | Not imported | NOT TESTED |
| question_bank | 81 | Not imported | NOT TESTED |
| question_options | 365 | Not imported | NOT TESTED |
| quizzes | 9 | Not imported | NOT TESTED |
| quiz_questions | 53 | Not imported | NOT TESTED |
| quiz_question_options | 246 | Not imported | NOT TESTED |
| question_bank_ad_assignments | 162 | Not imported | NOT TESTED |
| quiz_question_ad_assignments | 106 | Not imported | NOT TESTED |
| quiz_skipped_questions | 0 | Not imported | NOT TESTED |
| ad_assets | 6 | Not imported | NOT TESTED |
| ad_slots | 2 | Not imported | NOT TESTED |
| quiz_ad_slots | 18 | Not imported | NOT TESTED |
| admins | 1 | Not imported | NOT TESTED |
| auth_tokens | 1 | Not imported | NOT TESTED |
| submissions | 15 | Not imported | NOT TESTED |
| submission_answers | 53 | Not imported | NOT TESTED |
| pending_submissions | 0 | Not imported | NOT TESTED |
| audit_logs | 94 | Not imported | NOT TESTED |

## Completed

- Created a separate full-project backup:
  `C:\Users\tpran\Downloads\quiz-server-mysql-backup-20261212-212438`
- Confirmed the backup `data.json` SHA-256 matched the source.
- Added and syntax-checked the MySQL runtime store.
- Added non-destructive DDL for 20 tables.
- Added a transactional, rerunnable JSON-to-MySQL importer.
- Ran source preflight successfully; all 8 upload files and referenced media paths were
  found and hashed.
- Ran the existing test suite: 83 passed, 0 failed.

## Blocked

MySQL import and cutover are blocked because the local database has no configured application
account/password in this workspace. The preflight did not connect or write to MySQL.

No MySQL migration success or data-loss-free cutover is claimed.
