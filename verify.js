import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEST_PORT = 3001;
const BASE_URL = `http://localhost:${TEST_PORT}`;

// Configure temp .env for test run to use a custom port and test database
const originalEnvPath = path.join(__dirname, '.env');
const testDbPath = 'auth_test.db';

// Clean test db if exists
if (fs.existsSync(testDbPath)) {
  fs.unlinkSync(testDbPath);
}

console.log('Starting integration test runner...');

// Spawning the server process
const serverProcess = spawn('node', ['server.js'], {
  env: {
    ...process.env,
    PORT: TEST_PORT.toString(),
    DB_PATH: testDbPath,
    JWT_SECRET: 'test-environment-super-secret-key-1234567890'
  }
});

// Capture process outputs
serverProcess.stdout.on('data', (data) => {
  const output = data.toString();
  if (output.includes('running')) {
    console.log(`[Server] ${output.trim()}`);
    runTests();
  }
});

serverProcess.stderr.on('data', (data) => {
  console.error(`[Server Error] ${data.toString().trim()}`);
});

let failed = false;

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    failed = true;
  } else {
    console.log(`✅ PASSED: ${message}`);
  }
}

// Helper to parse cookies from Set-Cookie header
function parseCookie(headers) {
  const setCookie = headers.get('set-cookie');
  if (!setCookie) return null;
  // Extract token part
  const match = setCookie.match(/token=([^;]+)/);
  return match ? match[1] : null;
}

async function runTests() {
  try {
    console.log('\n--- Running Automated Authentication & RBAC Tests ---\n');

    // 1. Verify DB is seeded by logging in with default seed user
    console.log('Testing default User seed account login...');
    const userLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'user', password: 'UserPass123!' })
    });
    assert(userLoginRes.status === 200, 'User seed login should return 200 OK');
    const userCookie = parseCookie(userLoginRes.headers);
    assert(userCookie !== null, 'Login response should set token cookie');

    // 2. Verify DB is seeded by logging in with default admin account
    console.log('Testing default Admin seed account login...');
    const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin', password: 'AdminPass123!' })
    });
    assert(adminLoginRes.status === 200, 'Admin seed login should return 200 OK');
    const adminCookie = parseCookie(adminLoginRes.headers);
    assert(adminCookie !== null, 'Admin login response should set token cookie');

    // 3. Register a new user
    console.log('Testing new user registration...');
    const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'test_dev',
        email: 'testdev@secureauth.com',
        password: 'SecurePassword777!'
      })
    });
    assert(regRes.status === 201, 'Registration should return 201 Created');
    const regData = await regRes.json();
    assert(regData.user.username === 'test_dev', 'Response user should match requested username');
    const devCookie = parseCookie(regRes.headers);
    assert(devCookie !== null, 'Register should automatically set session token cookie');

    // 4. Verify user can query their own session
    console.log('Testing session check (/api/auth/me) with valid cookie...');
    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { 'Cookie': `token=${devCookie}` }
    });
    assert(meRes.status === 200, 'Profile check should return 200 OK');
    const meData = await meRes.json();
    assert(meData.user.username === 'test_dev' && meData.user.role === 'user', 'Session should return correct username and default role');

    // 5. Test Role-Based Access Control (RBAC) - User attempting admin action
    console.log('Testing RBAC: Non-admin trying to fetch user list (Should be 403)...');
    const listUsersBadRes = await fetch(`${BASE_URL}/api/admin/users`, {
      headers: { 'Cookie': `token=${devCookie}` }
    });
    assert(listUsersBadRes.status === 403, 'User querying admin user directory should receive 403 Forbidden');

    // 6. Test Admin Role accessing protected admin route
    console.log('Testing RBAC: Admin accessing user list (Should be 200)...');
    const listUsersGoodRes = await fetch(`${BASE_URL}/api/admin/users`, {
      headers: { 'Cookie': `token=${adminCookie}` }
    });
    assert(listUsersGoodRes.status === 200, 'Admin querying user list should receive 200 OK');
    const listData = await listUsersGoodRes.json();
    assert(listData.users.length >= 3, 'User list should contain admin, user, and test_dev');

    // Find dev user ID in list
    const testDevUser = listData.users.find(u => u.username === 'test_dev');
    const testDevId = testDevUser.id;

    // 7. Test Admin changing a user's role
    console.log(`Testing role escalation: Admin updating role of test_dev (ID: ${testDevId}) to admin...`);
    const updateRoleRes = await fetch(`${BASE_URL}/api/admin/users/${testDevId}/role`, {
      method: 'PUT',
      headers: { 
        'Content-Type': 'application/json',
        'Cookie': `token=${adminCookie}` 
      },
      body: JSON.stringify({ role: 'admin' })
    });
    assert(updateRoleRes.status === 200, 'Role update should return 200 OK');

    // 8. Verify test_dev is now admin by querying session
    console.log('Verifying upgraded session properties for test_dev...');
    const meEscalatedRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { 'Cookie': `token=${devCookie}` }
    });
    const meEscalatedData = await meEscalatedRes.json();
    assert(meEscalatedData.user.role === 'admin', 'test_dev user should now hold role "admin"');

    // 9. Test Admin attempting self-demotion lockout (Should fail)
    console.log('Testing safety locks: Admin attempting self-demotion...');
    const selfDemoteRes = await fetch(`${BASE_URL}/api/admin/users/${testDevId}/role`, {
      method: 'PUT',
      headers: { 
        'Content-Type': 'application/json',
        'Cookie': `token=${devCookie}` // using test_dev's token who is now admin
      },
      body: JSON.stringify({ role: 'user' })
    });
    assert(selfDemoteRes.status === 400, 'Self-demotion attempt should return 400 Bad Request');

    // 10. Test Admin deleting another user
    console.log(`Testing account deletion: Admin deleting test_dev (ID: ${testDevId})...`);
    const deleteRes = await fetch(`${BASE_URL}/api/admin/users/${testDevId}`, {
      method: 'DELETE',
      headers: { 'Cookie': `token=${adminCookie}` }
    });
    assert(deleteRes.status === 200, 'User deletion should return 200 OK');

    // 11. Verify deleted user is logged out & cannot query session
    console.log('Testing session check of deleted user...');
    const meDeletedRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { 'Cookie': `token=${devCookie}` }
    });
    assert(meDeletedRes.status === 401, 'Deleted user query should return 401 Unauthorized');

    console.log('\n--- Integration Testing Complete ---');
    if (failed) {
      console.error('\nSome integration tests FAILED.');
      cleanup(1);
    } else {
      console.log('\nAll integration tests PASSED successfully!');
      cleanup(0);
    }

  } catch (err) {
    console.error('Test runner encountered error:', err);
    cleanup(1);
  }
}

function cleanup(exitCode) {
  console.log('Shutting down server and cleaning test resources...');
  serverProcess.kill('SIGINT');

  // Delete test db file
  try {
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    const walFile = `${testDbPath}-wal`;
    const shmFile = `${testDbPath}-shm`;
    if (fs.existsSync(walFile)) fs.unlinkSync(walFile);
    if (fs.existsSync(shmFile)) fs.unlinkSync(shmFile);
  } catch (e) {
    console.warn('DB cleanup warning:', e.message);
  }

  process.exit(exitCode);
}
