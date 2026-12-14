# Friend Quiz MySQL schema

The initial DDL is in `migrations/001_friend_quiz_mysql.sql`. It uses InnoDB, utf8mb4, explicit foreign keys, ordered child rows, and `raw_payload` JSON columns to retain source fields not modeled as relational columns. It creates the 19 tables in the supplied design plus `question_bank_ad_assignments`, because the live JSON also stores ad assignments on master bank questions.

Quiz question IDs are scoped by quiz in the source data: repeated IDs occur across different quizzes. Accordingly, quiz snapshots and their option/ad-assignment children use `(quiz_id, quiz_question_id)` keys and preserve the original question ID without collisions.

The schema covers settings, categories and overrides, bank questions and options, bank and quiz question ad assignments, quizzes and snapshots, skipped question order, ad assets and slots, admins and auth tokens, submissions and ordered answers, pending submissions, and audit events. Timestamps and less common source properties remain in `raw_payload` even where a relational timestamp column is null or a source value has a different representation.

The DDL uses `CREATE TABLE IF NOT EXISTS`; it contains no `DROP`, `TRUNCATE`, or destructive alteration. Existing tables are not automatically migrated or modified. Inspect any existing `friend_quiz` tables and back them up before import. If their schema conflicts with this DDL, stop and review that difference first.
