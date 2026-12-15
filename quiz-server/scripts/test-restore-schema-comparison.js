'use strict';

const assert = require('assert');
const { normalizeCreateSql } = require('./restore-test');

const backupDefinition = `CREATE TABLE \`app_settings\` (
  \`settings_id\` tinyint unsigned NOT NULL,
  \`owner_name\` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  \`default_question_count\` int DEFAULT NULL,
  \`ads_enabled\` tinyint(1) DEFAULT NULL,
  \`ads_on_quiz_list\` tinyint(1) DEFAULT NULL,
  \`updated_at\` datetime(3) DEFAULT NULL,
  \`raw_payload\` json NOT NULL,
  PRIMARY KEY (\`settings_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

const workbenchDefinition = `CREATE TABLE \`app_settings\` (
  \`settings_id\` tinyint unsigned NOT NULL,
  \`owner_name\` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  \`default_question_count\` int DEFAULT NULL,
  \`ads_enabled\` tinyint(1) DEFAULT NULL,
  \`ads_on_quiz_list\` tinyint(1) DEFAULT NULL,
  \`updated_at\` datetime(3) DEFAULT NULL,
  \`raw_payload\` json NOT NULL,
  PRIMARY KEY (\`settings_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

const normalizedBackup = normalizeCreateSql(backupDefinition);
assert.strictEqual(normalizeCreateSql(workbenchDefinition), normalizedBackup,
  'explicit column charset matching table defaults is equivalent');

const mismatches = [
  ['column order', backupDefinition.replace(
    '  `owner_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,\n  `default_question_count` int DEFAULT NULL,',
    '  `default_question_count` int DEFAULT NULL,\n  `owner_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,')],
  ['column type', backupDefinition.replace('varchar(255)', 'varchar(256)')],
  ['nullability', backupDefinition.replace('varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL', 'varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL')],
  ['default', backupDefinition.replace('varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL', "varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT 'unknown'")],
  ['primary key', backupDefinition.replace('PRIMARY KEY (`settings_id`)', 'PRIMARY KEY (`owner_name`)')],
  ['index', backupDefinition.replace('  PRIMARY KEY (`settings_id`)', '  KEY `ix_owner_name` (`owner_name`),\n  PRIMARY KEY (`settings_id`)')],
  ['engine', backupDefinition.replace('ENGINE=InnoDB', 'ENGINE=MyISAM')],
  ['table character set', backupDefinition.replace('DEFAULT CHARSET=utf8mb4', 'DEFAULT CHARSET=latin1')],
  ['table collation', backupDefinition.replace('COLLATE=utf8mb4_unicode_ci;', 'COLLATE=utf8mb4_bin;')],
  ['column character set', workbenchDefinition.replace('CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', 'CHARACTER SET latin1 COLLATE latin1_swedish_ci')],
  ['column collation', workbenchDefinition.replace('COLLATE utf8mb4_unicode_ci DEFAULT NULL', 'COLLATE utf8mb4_bin DEFAULT NULL')]
];

for (const [label, alteredDefinition] of mismatches) {
  assert.notStrictEqual(normalizeCreateSql(alteredDefinition), normalizedBackup,
    `${label} mismatch must remain detectable`);
}

console.log(`Restore schema comparison tests passed (${mismatches.length + 1} assertions).`);
