'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.STORAGE_BACKEND = 'json';
process.env.LISTEN = 'true';
process.env.PORT = '3205';
process.env.DATA_FILE = path.join(__dirname, '.tmp-admin-auth-data.json');
process.env.UPLOAD_DIR = path.join(__dirname, '.tmp-admin-auth-uploads');
process.env.ADMIN_SETUP_CODE = 'isolated-auth-test-setup-code';
process.env.COOKIE_SECURE = 'false';

for (const target of [process.env.DATA_FILE, process.env.DATA_FILE + '.tmp']) {
  if (fs.existsSync(target)) fs.unlinkSync(target);
}
if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });

const store = require('../store');
const testDb = store.get();
testDb.admins = [{
  id: 'auth-test-admin',
  username: 'auth_test_admin',
  email: 'auth-test@example.invalid',
  passwordHash: bcrypt.hashSync('correct-test-password-123', 10),
  role: 'admin',
  status: 'active',
  createdAt: new Date().toISOString()
}];
store.save();
require('../server');

const request = (method, route, headers = {}, body) => new Promise((resolve, reject) => {
  const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
  const req = http.request({
    hostname: '127.0.0.1',
    port: Number(process.env.PORT),
    method,
    path: route,
    headers: {
      ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}),
      ...headers
    }
  }, res => {
    const chunks = [];
    res.on('data', chunk => chunks.push(chunk));
    res.on('end', () => resolve({
      status: res.statusCode,
      headers: res.headers,
      body: Buffer.concat(chunks).toString('utf8')
    }));
  });
  req.on('error', reject);
  if (payload) req.write(payload);
  req.end();
});

async function run() {
  let passed = 0;
  const check = (condition, label) => {
    assert(condition, label);
    passed++;
    console.log(`[PASS] ${label}`);
  };

  const dashboard = await request('GET', '/admin');
  check(dashboard.status === 302 && dashboard.headers.location === '/admin/login', 'Unauthenticated /admin redirects to login');
  check(dashboard.headers['cache-control']?.includes('no-store'), 'Admin route response is not cacheable');
  check(!dashboard.body.includes('Admin panel'), 'Unauthenticated response does not contain dashboard HTML');

  const privateDashboard = await request('GET', '/admin', { Cookie: '' });
  check(privateDashboard.status === 302, 'Private-session request to /admin redirects to login');

  const protectedRequests = [
    ['GET', '/api/admin/me'],
    ['GET', '/api/admin/data'],
    ['GET', '/api/admin/quizzes/missing/results'],
    ['POST', '/api/admin/logout'],
    ['POST', '/api/admin/ads/upload'],
    ['DELETE', '/api/admin/ads/missing'],
    ['PUT', '/api/admin/ad-placement'],
    ['PUT', '/api/admin/quizzes/missing/ad-slots'],
    ['PUT', '/api/admin/question-ad-slots'],
    ['PUT', '/api/admin/quizzes/missing/company-name'],
    ['POST', '/api/admin/quizzes/missing/company-logo'],
    ['DELETE', '/api/admin/quizzes/missing/company-logo'],
    ['PUT', '/api/admin/data'],
    ['DELETE', '/api/admin/board/missing'],
    ['DELETE', '/api/admin/board'],
    ['POST', '/api/admin/password'],
    ['POST', '/api/admin/email/request'],
    ['DELETE', '/api/admin/quizzes/missing/results/missing']
  ];
  for (const [method, route] of protectedRequests) {
    const result = await request(method, route, {}, {});
    check(result.status === 401, `Unauthenticated ${method} ${route} is rejected`);
  }

  const badLogin = await request('POST', '/api/admin/login', {}, {
    identifier: 'auth_test_admin', password: 'incorrect-test-password'
  });
  check(badLogin.status === 401 && !badLogin.headers['set-cookie'], 'Incorrect credentials do not create a session');

  const login = await request('POST', '/api/admin/login', {}, {
    identifier: 'auth_test_admin', password: 'correct-test-password-123'
  });
  const cookie = login.headers['set-cookie']?.[0]?.split(';')[0] || '';
  check(login.status === 200 && cookie.startsWith('fq_sid='), 'Valid credentials create an HTTP-only session cookie');
  check(login.headers['set-cookie'][0].toLowerCase().includes('httponly'), 'Session cookie is HTTP-only');

  const me = await request('GET', '/api/admin/me', { Cookie: cookie });
  const csrf = JSON.parse(me.body).csrf;
  check(me.status === 200 && !!csrf, 'Authenticated admin API request succeeds and returns CSRF token');
  const authedHeaders = { Cookie: cookie, 'X-CSRF-Token': csrf };
  const data = await request('GET', '/api/admin/data', authedHeaders);
  check(data.status === 200 && JSON.parse(data.body).admins === undefined, 'Authenticated admin data API succeeds without exposing password records');

  const refresh = await request('GET', '/admin', { Cookie: cookie });
  check(refresh.status === 200 && refresh.body.includes('Admin panel'), 'Authenticated dashboard opens by direct navigation and refresh');

  const realNow = Date.now;
  Date.now = () => realNow() + 8 * 60 * 60 * 1000 + 1;
  try {
    const expiredDashboard = await request('GET', '/admin', { Cookie: cookie });
    const expiredApi = await request('GET', '/api/admin/data', { Cookie: cookie });
    check(expiredDashboard.status === 302 && expiredDashboard.headers.location === '/admin/login', 'Expired session redirects dashboard to login');
    check(expiredApi.status === 401, 'Expired session cannot access admin APIs');
  } finally {
    Date.now = realNow;
  }

  const logoutLogin = await request('POST', '/api/admin/login', {}, {
    identifier: 'auth_test_admin', password: 'correct-test-password-123'
  });
  const logoutCookie = logoutLogin.headers['set-cookie'][0].split(';')[0];
  const logoutMe = await request('GET', '/api/admin/me', { Cookie: logoutCookie });
  const logoutCsrf = JSON.parse(logoutMe.body).csrf;
  const logout = await request('POST', '/api/admin/logout', {
    Cookie: logoutCookie,
    'X-CSRF-Token': logoutCsrf
  }, {});
  check(logout.status === 200 && logout.headers['set-cookie']?.[0]?.toLowerCase().includes('expires='), 'Logout invalidates the session and clears its cookie');
  const afterLogoutPage = await request('GET', '/admin', { Cookie: logoutCookie });
  const afterLogoutApi = await request('GET', '/api/admin/data', { Cookie: logoutCookie });
  check(afterLogoutPage.status === 302 && afterLogoutPage.headers.location === '/admin/login', 'Direct /admin revisit after logout requires login');
  check(afterLogoutApi.status === 401, 'Admin APIs reject the logged-out session');

  console.log(`\nADMIN AUTH SUMMARY: ${passed} checks passed`);
  return 0;
}

function cleanup() {
  for (const target of [process.env.DATA_FILE, process.env.DATA_FILE + '.tmp']) {
    try { if (fs.existsSync(target)) fs.unlinkSync(target); } catch {}
  }
  try { if (fs.existsSync(process.env.UPLOAD_DIR)) fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true }); } catch {}
}

setTimeout(() => {
  run().then(code => {
    cleanup();
    process.exit(code);
  }).catch(error => {
    console.error('[FAIL]', error);
    cleanup();
    process.exit(1);
  });
}, 500);
