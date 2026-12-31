import assert from 'node:assert/strict';
import { createHash, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { request } from 'node:https';
import { connect } from 'node:tls';
import { parseEnv } from 'node:util';
import { chromium } from 'playwright-core';

const origin = 'https://localhost:8443';
const { REHEARSAL_SYNTHETIC_PASSWORD: password } = parseEnv(readFileSync(new URL('../../.ayursutra-local/rehearsal.env', import.meta.url), 'utf8'));
const ca = readFileSync(new URL('../../.ayursutra-local/rehearsal-root.crt', import.meta.url));
const profileName = 'Synthetic rehearsal patient';
const email = (role) => role.toLowerCase() + '@example.test';
let step = 'TLS';
let browser;

try {
  const pin = await new Promise((resolve, reject) => {
    const socket = connect({ host: '127.0.0.1', servername: 'localhost', port: 8443, ca }, () => {
      const cert = new X509Certificate(socket.getPeerCertificate().raw);
      resolve(createHash('sha256').update(cert.publicKey.export({ format: 'der', type: 'spki' })).digest('base64'));
      socket.end();
    });
    socket.setTimeout(5000, () => socket.destroy(new Error('TLS timeout')));
    socket.on('error', reject);
  });
  browser = await chromium.launch({ channel: process.env.E2E_CHROMIUM_CHANNEL ?? 'chrome', timeout: 20000,
    args: ['--ignore-certificate-errors-spki-list=' + pin] });
  async function page() {
    const result = await browser.newPage();
    result.setDefaultTimeout(15000);
    await result.goto(origin + '/portal');
    await result.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
    return result;
  }
  async function call(page, route, expected, body, method = 'POST', protection = 'valid') {
    const status = await page.evaluate(async ({ route, body, method, protection }) => {
      const headers = {};
      if (body) {
        headers['Content-Type'] = 'application/json';
        const { token } = await (await fetch('/api/v1/auth/csrf')).json();
        if (protection !== 'missing') headers['X-CSRF-Token'] = protection === 'valid' ? token : 'invalid';
      }
      const response = await fetch('/api/v1' + route, { headers, method: body ? method : 'GET', body: JSON.stringify(body) });
      return { status: response.status, data: await response.json().catch(() => null) };
    }, { route, body, method, protection });
    assert.equal(status.status, expected);
    return status.data;
  }
  async function login(page, role) {
    await page.getByLabel('Email', { exact: true }).fill(email(role));
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: role + ' portal', exact: true }).waitFor();
    const cookies = await page.context().cookies();
    for (const name of ['ayursutra_session', '__Host-ayursutra_csrf']) {
      const cookie = cookies.find(entry => entry.name === name);
      assert.ok(cookie?.secure && cookie.httpOnly && cookie.sameSite === 'Strict' && cookie.path === '/');
    }
  }
  const patient = await page();
  step = 'database readiness';
  assert.equal((await call(patient, '/health', 200)).database, 'up');
  if (process.argv[2] !== 'restored') {
    step = 'request protection';
    const credentials = { email: email('Patient'), password, displayName: profileName, privacyAcknowledged: true };
    await call(patient, '/auth/register', 403, credentials, 'POST', 'missing');
    await call(patient, '/auth/register', 403, credentials, 'POST', 'invalid');
    const { token: csrf } = await call(patient, '/auth/csrf', 200);
    const csrfCookie = (await patient.context().cookies()).find(cookie => cookie.name === '__Host-ayursutra_csrf');
    assert.ok(csrfCookie);
    const wrongOriginStatus = await new Promise((resolve, reject) => {
      const req = request(origin + '/api/v1/auth/register', {
        ca, method: 'POST', timeout: 5000, headers: {
          Origin: 'https://example.test', 'Content-Type': 'application/json',
          Cookie: csrfCookie.name + '=' + csrfCookie.value, 'X-CSRF-Token': csrf,
        },
      }, response => { response.resume(); resolve(response.statusCode); });
      req.on('timeout', () => req.destroy(new Error('Origin check timed out')));
      req.on('error', reject);
      req.end(JSON.stringify(credentials));
    });
    assert.equal(wrongOriginStatus, 403);
    step = 'patient registration';
    await call(patient, '/auth/register', 202, credentials);
    step = 'administrator and doctor onboarding';
    const admin = await page();
    await login(admin, 'Admin');
    const doctor = await page();
    const { token } = await call(admin, '/admin/invitations', 201, { email: email('Doctor'), role: 'DOCTOR' });
    const newDoctor = await call(doctor, '/auth/invitations/accept', 201, { token, password });
    await call(admin, '/admin/doctors/' + newDoctor.id + '/verify', 201, {});
    await login(doctor, 'Doctor');
    step = 'patient profile write';
    await login(patient, 'Patient');
    await call(patient, '/profiles/patient', 200, { displayName: profileName, timeZone: 'UTC', dateOfBirth: '2000-01-02' }, 'PUT');
  } else {
    step = 'restored patient sign-in';
    await login(patient, 'Patient');
  }
  step = 'patient profile read';
  assert.equal((await call(patient, '/profiles/patient', 200)).profile.displayName, profileName);
  console.log(process.argv[2] === 'restored' ? 'Chrome restored sign-in and profile passed' :
    'Chrome TLS, direct portal, readiness, CSRF, secure cookies and three dashboards passed');
} catch (error) {
  console.error('Browser rehearsal failed during ' + step, typeof error.actual === 'number' ? 'HTTP ' + error.actual : error.name);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
