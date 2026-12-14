-- Friend Quiz initial MySQL schema. Non-destructive: creates missing tables only.
-- Keep raw_payload on every entity so source fields beyond the relational columns survive.
CREATE TABLE IF NOT EXISTS app_settings (
  settings_id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  owner_name VARCHAR(255) NULL,
  default_question_count INT NULL,
  ads_enabled BOOLEAN NULL,
  ads_on_quiz_list BOOLEAN NULL,
  updated_at DATETIME(3) NULL,
  raw_payload JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  category_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  name VARCHAR(255) NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_categories_source_order (source_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS question_bank (
  bank_question_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  source_bank_id VARCHAR(191) NULL,
  category_id VARCHAR(191) NULL,
  category_name_snapshot VARCHAR(255) NULL,
  question_text TEXT NULL,
  image_path_or_url LONGTEXT NULL,
  correct_option_index INT NULL,
  legacy_ad_id VARCHAR(191) NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_question_bank_source_order (source_order),
  KEY ix_question_bank_category (category_id),
  CONSTRAINT fk_question_bank_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS category_overrides (
  bank_question_id VARCHAR(191) NOT NULL PRIMARY KEY,
  category_id VARCHAR(191) NOT NULL,
  raw_payload JSON NOT NULL,
  CONSTRAINT fk_category_overrides_question FOREIGN KEY (bank_question_id) REFERENCES question_bank(bank_question_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_category_overrides_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS question_options (
  bank_question_id VARCHAR(191) NOT NULL,
  option_order INT UNSIGNED NOT NULL,
  option_text LONGTEXT NULL,
  image_path_or_url LONGTEXT NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (bank_question_id, option_order),
  CONSTRAINT fk_question_options_question FOREIGN KEY (bank_question_id) REFERENCES question_bank(bank_question_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ad_assets (
  ad_asset_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  media_type VARCHAR(32) NULL,
  src LONGTEXT NULL,
  name VARCHAR(512) NULL,
  link LONGTEXT NULL,
  file_size BIGINT UNSIGNED NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_ad_assets_source_order (source_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS question_bank_ad_assignments (
  bank_question_id VARCHAR(191) NOT NULL,
  assignment_order INT UNSIGNED NOT NULL,
  ad_asset_id VARCHAR(191) NULL,
  special_ad_code VARCHAR(64) NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (bank_question_id, assignment_order),
  CONSTRAINT fk_bank_question_ad_question FOREIGN KEY (bank_question_id) REFERENCES question_bank(bank_question_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_bank_question_ad_asset FOREIGN KEY (ad_asset_id) REFERENCES ad_assets(ad_asset_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quizzes (
  quiz_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  title VARCHAR(512) NULL,
  slug VARCHAR(512) NULL,
  question_count INT NULL,
  is_available BOOLEAN NULL,
  company_name VARCHAR(512) NULL,
  company_logo_path LONGTEXT NULL,
  created_at DATETIME(3) NULL,
  updated_at DATETIME(3) NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_quizzes_slug (slug),
  UNIQUE KEY uq_quizzes_source_order (source_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_questions (
  quiz_question_id VARCHAR(191) NOT NULL,
  quiz_id VARCHAR(191) NOT NULL,
  source_bank_question_id VARCHAR(191) NULL,
  category_id VARCHAR(191) NULL,
  category_name_snapshot VARCHAR(255) NULL,
  question_text TEXT NULL,
  image_path_or_url LONGTEXT NULL,
  correct_option_index INT NULL,
  display_order INT UNSIGNED NOT NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (quiz_id, quiz_question_id),
  UNIQUE KEY uq_quiz_question_order (quiz_id, display_order),
  KEY ix_quiz_questions_source (source_bank_question_id),
  CONSTRAINT fk_quiz_questions_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_quiz_questions_bank FOREIGN KEY (source_bank_question_id) REFERENCES question_bank(bank_question_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_quiz_questions_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_question_options (
  quiz_id VARCHAR(191) NOT NULL,
  quiz_question_id VARCHAR(191) NOT NULL,
  option_order INT UNSIGNED NOT NULL,
  option_text LONGTEXT NULL,
  image_path_or_url LONGTEXT NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (quiz_id, quiz_question_id, option_order),
  CONSTRAINT fk_quiz_question_options_question FOREIGN KEY (quiz_id, quiz_question_id) REFERENCES quiz_questions(quiz_id, quiz_question_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_question_ad_assignments (
  quiz_id VARCHAR(191) NOT NULL,
  quiz_question_id VARCHAR(191) NOT NULL,
  assignment_order INT UNSIGNED NOT NULL,
  ad_asset_id VARCHAR(191) NULL,
  special_ad_code VARCHAR(64) NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (quiz_id, quiz_question_id, assignment_order),
  CONSTRAINT fk_question_ad_question FOREIGN KEY (quiz_id, quiz_question_id) REFERENCES quiz_questions(quiz_id, quiz_question_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_question_ad_asset FOREIGN KEY (ad_asset_id) REFERENCES ad_assets(ad_asset_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_skipped_questions (
  quiz_id VARCHAR(191) NOT NULL,
  display_order INT UNSIGNED NOT NULL,
  question_id VARCHAR(191) NOT NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (quiz_id, display_order),
  CONSTRAINT fk_skipped_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ad_slots (
  slot_name VARCHAR(32) NOT NULL PRIMARY KEY,
  slot_value VARCHAR(191) NULL,
  raw_payload JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quiz_ad_slots (
  quiz_id VARCHAR(191) NOT NULL,
  slot_name VARCHAR(32) NOT NULL,
  slot_value VARCHAR(191) NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (quiz_id, slot_name),
  CONSTRAINT fk_quiz_ad_slots_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admins (
  admin_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  username VARCHAR(255) NULL,
  email VARCHAR(512) NULL,
  password_hash VARCHAR(512) NULL,
  role VARCHAR(64) NULL,
  status VARCHAR(64) NULL,
  created_at VARCHAR(64) NULL,
  password_changed_at VARCHAR(64) NULL,
  last_login_at VARCHAR(64) NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_admins_source_order (source_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_tokens (
  token_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  token_type VARCHAR(64) NULL,
  admin_id VARCHAR(191) NULL,
  token_hash VARCHAR(512) NULL,
  payload JSON NULL,
  expires_at VARCHAR(64) NULL,
  used BOOLEAN NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_auth_tokens_source_order (source_order),
  KEY ix_auth_tokens_admin (admin_id),
  CONSTRAINT fk_auth_tokens_admin FOREIGN KEY (admin_id) REFERENCES admins(admin_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
  submission_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  quiz_id VARCHAR(191) NULL,
  player_name VARCHAR(512) NULL,
  score VARCHAR(64) NULL,
  total_questions VARCHAR(64) NULL,
  submitted_at VARCHAR(64) NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_submissions_source_order (source_order),
  KEY ix_submissions_quiz (quiz_id),
  CONSTRAINT fk_submissions_quiz FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submission_answers (
  submission_id VARCHAR(191) NOT NULL,
  quiz_id VARCHAR(191) NULL,
  answer_order INT UNSIGNED NOT NULL,
  question_id VARCHAR(191) NULL,
  raw_payload JSON NOT NULL,
  PRIMARY KEY (submission_id, answer_order),
  CONSTRAINT fk_submission_answers_submission FOREIGN KEY (submission_id) REFERENCES submissions(submission_id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_submission_answers_question FOREIGN KEY (quiz_id, question_id) REFERENCES quiz_questions(quiz_id, quiz_question_id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pending_submissions (
  pending_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_pending_submissions_source_order (source_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  audit_id VARCHAR(191) NOT NULL PRIMARY KEY,
  source_order INT UNSIGNED NULL,
  event_time VARCHAR(64) NULL,
  event VARCHAR(255) NULL,
  admin_id VARCHAR(191) NULL,
  note TEXT NULL,
  raw_payload JSON NOT NULL,
  UNIQUE KEY uq_audit_logs_source_order (source_order),
  KEY ix_audit_logs_admin (admin_id),
  KEY ix_audit_logs_time (event_time),
  CONSTRAINT fk_audit_logs_admin FOREIGN KEY (admin_id) REFERENCES admins(admin_id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
