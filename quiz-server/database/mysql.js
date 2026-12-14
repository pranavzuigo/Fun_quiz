'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('../env');

function selectedMysqlConfig() {
  const useIsolatedTestDatabase = process.env.NODE_ENV === 'test' && process.env.STORAGE_BACKEND === 'mysql';
  if (useIsolatedTestDatabase) {
    const keys = {
      MYSQL_HOST: process.env.MYSQL_TEST_HOST,
      MYSQL_PORT: process.env.MYSQL_TEST_PORT || '3306',
      MYSQL_DATABASE: process.env.MYSQL_TEST_DATABASE,
      MYSQL_USER: process.env.MYSQL_TEST_USER,
      MYSQL_PASSWORD: process.env.MYSQL_TEST_PASSWORD
    };
    const missing = ['MYSQL_HOST', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD']
      .filter(key => !keys[key]);
    if (missing.length) throw new Error(`Missing isolated MySQL test configuration: ${missing.map(key => key.replace('MYSQL_', 'MYSQL_TEST_')).join(', ')}`);
    if (keys.MYSQL_DATABASE !== 'friend_quiz_test') {
      throw new Error('MySQL integration tests require MYSQL_TEST_DATABASE=friend_quiz_test');
    }
    if (!process.env.MYSQL_TEST_USER.startsWith('friend_quiz_test')) {
      throw new Error('MySQL integration tests require a dedicated friend_quiz_test account');
    }
    if ((process.env.MYSQL_USER && process.env.MYSQL_TEST_USER === process.env.MYSQL_USER) ||
        (process.env.MYSQL_PASSWORD && process.env.MYSQL_TEST_PASSWORD === process.env.MYSQL_PASSWORD)) {
      throw new Error('MySQL integration tests must not use the application account or password');
    }
    return keys;
  }
  return {
    MYSQL_HOST: process.env.MYSQL_HOST,
    MYSQL_PORT: process.env.MYSQL_PORT || '3306',
    MYSQL_DATABASE: process.env.MYSQL_DATABASE,
    MYSQL_USER: process.env.MYSQL_USER,
    MYSQL_PASSWORD: process.env.MYSQL_PASSWORD
  };
}

function assertMysqlConfig() {
  const config = selectedMysqlConfig();
  const testMode = process.env.NODE_ENV === 'test' && process.env.STORAGE_BACKEND === 'mysql';
  const required = ['MYSQL_HOST', 'MYSQL_PORT', 'MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD'];
  const missing = required.filter(key => !config[key]);
  if (missing.length) throw new Error(`Missing MySQL configuration: ${missing.join(', ')}`);
  if (testMode && config.MYSQL_DATABASE !== 'friend_quiz_test') throw new Error('MYSQL_TEST_DATABASE must be friend_quiz_test');
  if (!testMode && config.MYSQL_DATABASE !== 'friend_quiz') throw new Error('MYSQL_DATABASE must be friend_quiz');
  return config;
}

function configuredDatabaseName() {
  return assertMysqlConfig().MYSQL_DATABASE;
}

function createMysqlPool(poolOptions = {}) {
  const config = assertMysqlConfig();
  const host = config.MYSQL_HOST;
  const isLocalhost = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host.toLowerCase());
  const isProduction = process.env.NODE_ENV === 'production';
  const ssl = isProduction
    ? {
        rejectUnauthorized: true,
        ...(process.env.MYSQL_SSL_CA
          ? { ca: fs.readFileSync(path.resolve(process.env.MYSQL_SSL_CA), 'utf8') }
          : {})
      }
    : undefined;

  return mysql.createPool({
    ...poolOptions,
    host,
    port: Number(config.MYSQL_PORT || 3306),
    database: config.MYSQL_DATABASE,
    user: config.MYSQL_USER,
    password: config.MYSQL_PASSWORD,
    charset: 'utf8mb4',
    ...(ssl ? { ssl } : {}),
    allowPublicKeyRetrieval: isLocalhost && !isProduction
  });
}

module.exports = { assertMysqlConfig, configuredDatabaseName, createMysqlPool };
