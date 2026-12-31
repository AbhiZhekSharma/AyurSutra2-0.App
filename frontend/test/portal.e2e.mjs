import mailbox from '../../backend/test/read-test-mail.cjs';
import { checkReset, checkVerification } from './account-links.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { createApp } = require('../../backend/dist/main');
const { Database, hashPassword } = require('../../backend/dist/auth/auth');
const frontend = fileURLToPath(new URL('../', import.meta.url));
const configuredUrl = process.env.TEST_DATABASE_URL ??
  parseEnv(readFileSync(new URL('../../backend/.env', import.meta.url), 'utf8')).DATABASE_URL;
const databaseUrl = new URL(configuredUrl);
assert.ok(['postgresql:', 'postgres:'].includes(databaseUrl.protocol) && databaseUrl.hostname === '127.0.0.1' &&
  (process.env.TEST_DATABASE_URL ? databaseUrl.pathname === '/ayursutra_test' : databaseUrl.port === '5432' && databaseUrl.pathname === '/ayursutra') &&
  !databaseUrl.search && !databaseUrl.hash, 'Browser tests require the dedicated local PostgreSQL database');
databaseUrl.pathname = '/ayursutra_test';
process.env.DATABASE_URL = databaseUrl.href;
process.env.NODE_ENV = 'test';
process.env.ACCOUNT_MAIL_MODE = 'inbox';
const origin = 'http://127.0.0.1:8180';
process.env.APP_ORIGIN = origin;
const password = randomUUID();
const runId = randomUUID();
const learningReviewer = randomUUID();
const screenshots = fileURLToPath(new URL(`../test-results/${runId}/`, import.meta.url));
await mkdir(screenshots, { recursive: true });
const bundle = `${screenshots}bundle/`;
await cp(new URL('../dist/', import.meta.url), bundle, { recursive: true });
const issues = [];
let app, web, browser;

function observe(page, role) {
  page.on('pageerror', () => issues.push({ role, kind: 'page-error' }));
  page.on('console', (message) => {
    const expectedUnauthorized = message.type() === 'error' && /Failed to load resource.*401/.test(message.text());
    if (message.type() === 'error' && !expectedUnauthorized) issues.push({ role, kind: 'console-error' });
    if (message.type() === 'warning') issues.push({ role, kind: 'console-warning', text: message.text().split('\n')[0].slice(0, 240) });
  });
  page.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.startsWith('/api/') && response.status() >= 400 &&
        !(response.status() === 401 && pathname.endsWith('/auth/me'))) {
      issues.push({ role, kind: 'unexpected-response', path: pathname.replace(/[a-f0-9-]{36}/gi, ':id'), status: response.status() });
    }
  });
  page.on('requestfailed', (request) => {
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') issues.push({ role, kind: 'failed-request' });
  });
}

async function action(page, button, path, status = 201) {
  const response = page.waitForResponse((entry) => entry.request().method() === 'POST' && new URL(entry.url()).pathname.endsWith(path));
  await button.click();
  const result = await response;
  assert.equal(result.status(), status, path);
  return status === 204 ? undefined : result.json();
}

async function login(page, email, role, signInPassword = password) {
  await page.goto(`${origin}/portal`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: role, exact: true }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(signInPassword);
  await action(page, page.getByRole('button', { name: 'Sign in', exact: true }), '/auth/login', 200);
  await page.getByRole('heading', { name: `${role} portal`, exact: true }).waitFor();
}

async function screenshot(page, name) {
  await page.screenshot({ path: `${screenshots}${name}.png`, fullPage: true, animations: 'disabled' });
}

async function checkAccessibility(page, role) {
  await page.evaluate(async () => {
    const dialog = document.querySelector('dialog[open]');
    const animations = dialog ? dialog.getAnimations({ subtree: true }) : document.getAnimations();
    const transitions = animations.filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime));
    await Promise.race([
      Promise.allSettled(transitions.map(animation => animation.finished)),
      new Promise(resolve => setTimeout(resolve, 400)),
    ]);
  });
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
  const violations = await page.evaluate(async () => {
    const report = await window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return report.violations.map(({ id, impact, nodes }) => ({ rule: id, impact, targets: nodes.map(({ target }) => target) }));
  });
  for (const violation of violations) issues.push({ role, kind: 'accessibility-violation', ...violation });
}

function interval(hour, minute = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
}

async function verifyPatientAcceptance(page, scenario, displayName, visit) {
  const originalViewport = page.viewportSize();
  const navigation = page.getByRole('navigation', { name: 'Portal navigation' });
  const home = page.locator('#portal-overview');
  const sosTrigger = page.getByRole('button', { name: 'SOS · Emergency help' });
  const launcher = page.getByRole('button', { name: 'Open AyurAI' });
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const assertWidth = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), scenario + ' ' + width + ' overflow');
    assert.deepEqual(await navigation.getByRole('link').allTextContents(), ['Home', 'My Care', 'Records', 'Profile', ...(width > 900 ? ['AyurGyan'] : [])]);
    for (const [name, target] of [['My Care', 'portal-journey'], ['Records', 'portal-records'], ['Profile', 'portal-account'], ['Home', 'portal-overview']]) {
      const link = navigation.getByRole('link', { name, exact: true });
      await link.press('Enter');
      assert.equal(new URL(page.url()).hash, '#' + target, `${scenario} ${width}px ${name} keyboard navigation`);
      await link.and(navigation.locator('[aria-current="location"]')).waitFor();
      await assertWidth();
    }
    const greeting = await home.locator('.patient-greeting h3').innerText();
    assert.match(greeting, /^Good (morning|afternoon|evening|night), /);
    assert.ok(greeting.endsWith(displayName + '!'));
    await home.locator('.patient-local-clock[data-timezone]').waitFor();
    if (visit) {
      await home.locator(`time[datetime="${visit.startsAt.toISOString()}"]`).waitFor();
      await home.getByText('Synthetic daily activity',{exact:true}).waitFor();
      await home.getByRole('progressbar',{name:'Milestones completed'}).waitFor();
    } else {
      await home.getByText('No upcoming appointments.',{exact:true}).waitFor();
      await home.getByText('No activities assigned for today.',{exact:true}).waitFor();
      await home.getByText('No milestones recorded yet.',{exact:true}).waitFor();
    }
    await home.getByRole('button',{name:'Good',pressed:true,exact:true}).waitFor();
    await home.getByText('230 mL',{exact:true}).waitFor();
    const navBounds = await navigation.boundingBox();
    const assistantBounds = await launcher.boundingBox();
    const headerBounds = await sosTrigger.boundingBox();
    assert.ok(headerBounds.y + headerBounds.height < assistantBounds.y);
    if (width < 900) assert.ok(navBounds.y > 800 && assistantBounds.y + assistantBounds.height <= navBounds.y);
    else assert.ok(navBounds.x < 260 && navBounds.y < 300);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (visit && width === 390) {
      const statusBounds = await home.locator('.patient-home-visits .patient-status').boundingBox();
      const overlapsLauncher = statusBounds.x < assistantBounds.x + assistantBounds.width &&
        statusBounds.x + statusBounds.width > assistantBounds.x &&
        statusBounds.y < assistantBounds.y + assistantBounds.height &&
        statusBounds.y + statusBounds.height > assistantBounds.y;
      assert.equal(overlapsLauncher, false, 'AyurAI must not cover the appointment status');
    }
    await page.screenshot({ path: `${screenshots}acceptance-${scenario}-${width}.png` });
    await sosTrigger.click();
    const sos = page.getByRole('dialog',{name:'Emergency help'});
    assert.equal(await sos.getByRole('link',{name:'Call 112 in India'}).getAttribute('href'),'tel:112');
    await sos.getByText(/AyurSutra does not dispatch alerts/).waitFor();
    await page.keyboard.press('Escape');
    await sosTrigger.and(page.locator(':focus')).waitFor();
    await launcher.click();
    const chat = page.getByRole('dialog', { name: 'AyurAI care assistant' });
    await chat.getByRole('button', { name: 'Close AyurAI' }).waitFor();
    const question = chat.getByLabel('Your question');
    await question.fill('Upcoming appointments');
    await question.press('Enter');
    const log = chat.getByRole('log');
    if (visit) {
      await log.getByText(`Source · Appointment · ${visit.id}`, { exact: true }).waitFor();
      assert.equal(await log.getByText(/Source · Appointment/).count(), 1);
    } else {
      await log.getByText(/No matching saved records/).waitFor();
    }
    await assertWidth();
    await chat.getByRole('button', { name: 'Clear conversation' }).click();
    await page.keyboard.press('Escape');
    await launcher.and(page.locator(':focus')).waitFor();
  }
  await page.setViewportSize(originalViewport);
}

async function runPatientAcceptance(browser, db) {
  const passwordHash = await hashPassword(password);
  const makeUser = (role, fixture) => db.user.create({
    data: { email: `ux03-${fixture}-${runId}@example.test`, role, passwordHash },
  });
  const doctor = await makeUser('DOCTOR', 'doctor');
  const activePatient = await makeUser('PATIENT', 'active');
  await db.doctorProfile.create({ data: { userId: doctor.id, displayName: 'Synthetic Acceptance Doctor' } });
  const localDate = new Date(new Date().toISOString().slice(0, 10));
  const startsAt = new Date(localDate.getTime() + 36 * 60 * 60 * 1000);
  const book = (minutes) => db.appointment.create({
    data: {
      patientId: activePatient.id, doctorId: doctor.id, status: 'CONFIRMED',
      startsAt: new Date(startsAt.getTime() + minutes * 60000),
      endsAt: new Date(startsAt.getTime() + (minutes + 30) * 60000),
    },
  });
  const visit = await book(0);
  const plan = await db.treatmentPlan.create({
    data: {
      appointmentId: visit.id, title: 'Synthetic Panchakarma plan',
      activities: { create: { title: 'Synthetic daily activity', localDate } },
      milestones: { create: [
        { phase: 'PURVAKARMA', title: 'Synthetic preparation', completedAt: new Date() },
        { phase: 'PRADHANAKARMA', title: 'Synthetic treatment' },
      ] },
    },
  });
  const therapyType = await db.therapyType.create({
    data: { name: `Synthetic acceptance therapy ${runId.slice(0, 8)}`, phase: 'PRADHANAKARMA', durationMinutes: 30 },
  });
  const reservation = await book(60);
  await db.therapySession.create({
    data: { planId: plan.id, reservationId: reservation.id, therapyTypeId: therapyType.id, phase: therapyType.phase, therapyName: therapyType.name },
  });
  for (const scenario of ['new', 'active']) {
    const patient = scenario === 'active' ? activePatient : await makeUser('PATIENT', scenario);
    const displayName = scenario === 'active' ? 'Synthetic Acceptance Active' : 'Synthetic Acceptance New';
    const page = await browser.newPage({ locale: 'en-US', timezoneId: 'UTC' });
    page.setDefaultTimeout(25000);
    observe(page, 'Patient acceptance ' + scenario);
    try {
      await login(page, patient.email, 'Patient');
      await page.getByRole('navigation', { name: 'Portal navigation' }).getByRole('link', { name: 'Profile', exact: true }).click();
      const profileDetails = page.locator('#portal-profile details').filter({ has: page.locator('input[name="displayName"]') });
      if (await profileDetails.getAttribute('open') === null) await profileDetails.locator('summary').click();
      const profile = profileDetails.locator('form');
      await profile.locator('input[name="displayName"]').fill(displayName);
      await profile.locator('input[name="timeZone"]').fill('UTC');
      await profile.getByLabel('Date of birth').fill('2000-01-02');
      const save = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/profiles/patient'));
      await profile.getByRole('button', { name: 'Save profile', exact: true }).click();
      assert.equal((await save).status(), 200);
      await profile.getByText('Profile saved.', { exact: true }).waitFor();
      await page.reload();
      await profile.locator('input[name="displayName"]').waitFor({ state: 'attached' });
      assert.equal(await profile.locator('input[name="displayName"]').inputValue(), displayName);
      assert.equal(await profile.getByLabel('Date of birth').inputValue(), '2000-01-02');
      await page.getByRole('navigation', { name: 'Portal navigation' }).getByRole('link', { name: 'Home', exact: true }).click();
      const daily = page.getByRole('region', { name: 'Daily wellness' });
      await daily.getByRole('button', { name: 'Good', exact: true }).click();
      await daily.getByText('Check-in saved.', { exact: true }).waitFor();
      await daily.getByLabel('Water consumed (mL)').fill('230');
      await daily.getByRole('button', { name: 'Log water' }).click();
      await daily.getByText('Water entry saved.', { exact: true }).waitFor();
      await page.reload();
      await verifyPatientAcceptance(page, scenario, displayName, scenario === 'active' ? visit : undefined);
    } finally {
      await page.context().close();
    }
  }
}

async function runAccountAcceptance(browser, db) {
  const passwordHash = await hashPassword(password);
  const patient = await db.user.create({data:{email:`account-patient-${runId}@example.test`,role:'PATIENT',passwordHash,patientProfile:{create:{displayName:'Synthetic Account Patient',timeZone:'UTC'}}}});
  const admin = await db.user.create({data:{email:`account-admin-${runId}@example.test`,role:'ADMIN',passwordHash}});
  const doctorEmail = `account-doctor-${runId}@example.test`;
  const context=await browser.newContext({viewport:{width:390,height:900}});
  try {
    const page=await context.newPage();
    observe(page,'Role sign-in');
    await page.goto(origin+'/portal');
    const create=page.getByRole('button',{name:'Create patient account',exact:true});
    const invite=page.getByRole('button',{name:'Accept doctor invitation',exact:true});
    const forgot=page.getByRole('link',{name:'Forgot password?',exact:true});
    const verify=page.getByRole('link',{name:'Get a verification link',exact:true});
    await create.waitFor();
    await verify.waitFor();
    await page.getByRole('button',{name:'Doctor',exact:true}).click();
    await invite.waitFor();
    assert.equal(await create.count(),0);
    assert.equal(await verify.count(),0);
    await forgot.waitFor();
    await page.getByRole('button',{name:'Admin',exact:true}).click();
    assert.equal(await create.count(),0);
    assert.equal(await invite.count(),0);
    await forgot.waitFor();
    await login(page,admin.email,'Admin');
    await page.getByRole('navigation',{name:'Portal navigation'}).getByRole('link',{name:'Patients',exact:true}).click();
    const card=page.locator('article').filter({hasText:patient.email});
    await card.getByRole('button',{name:'Edit display name'}).click();
    await card.getByLabel('Display name').fill('Synthetic Edited Patient');
    await card.getByRole('button',{name:'Save display name'}).click();
    await card.getByText('Synthetic Edited Patient',{exact:true}).waitFor();
    page.on('dialog',dialog=>dialog.accept());
    await action(page,card.getByRole('button',{name:'Request password reset'}),'/password-reset',204);
    await page.getByText('Password reset requested.',{exact:true}).waitFor();
    await action(page,card.getByRole('button',{name:'Suspend account'}),'/suspend');
    await action(page,card.getByRole('button',{name:'Reactivate account'}),'/reactivate');
    const invitations = page.locator('#portal-invitations');
    await invitations.getByLabel('Role').selectOption('ADMIN');
    assert.equal(await invitations.getByLabel('Email the doctor invitation').count(), 0);
    await invitations.getByLabel('Role').selectOption('DOCTOR');
    await invitations.getByLabel('Recipient email').fill(doctorEmail);
    await invitations.getByLabel('Email the doctor invitation').check();
    await action(page, invitations.getByRole('button', { name: 'Create invitation' }), '/admin/invitations');
    await invitations.getByText('The email service accepted the invitation.').waitFor();
    const token = await mailbox.takeDoctorInvitation(doctorEmail);
    const clinicianContext=await browser.newContext();
    try {
      const clinician=await clinicianContext.newPage();
      await clinician.goto(origin+'/portal');
      await clinician.getByRole('button',{name:'Doctor',exact:true}).click();
      await clinician.getByRole('button',{name:'Accept doctor invitation',exact:true}).click();
      await clinician.getByLabel('Invitation code').fill(token);
      await clinician.getByLabel('Password',{exact:true}).fill(password);
      await action(clinician,clinician.getByRole('button',{name:'Accept invitation',exact:true}),'/auth/invitations/accept');
      await login(clinician,doctorEmail,'Doctor');
      await clinician.getByText('Appointment and availability tools unlock after an admin verifies your credentials.',{exact:true}).waitFor();
    } finally { await clinicianContext.close(); }
  } finally { await context.close(); }
}

async function runEmergencyAcceptance(browser, db) {
  const patient = await db.user.create({ data: {
    email: `sos-${runId}@example.test`, role: 'PATIENT', passwordHash: await hashPassword(password),
  } });
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  try {
    const page = await context.newPage();
    observe(page, 'SOS acceptance');
    await page.addInitScript(() => {
      window.qaGeoError = 1;
      window.qaLocationLookups = 0;
      window.qaShared = 0;
      window.qaCopied = 0;
      window.qaShareError = true;
      Object.defineProperty(navigator, 'geolocation', { value: {
        getCurrentPosition(success, fail) {
          window.qaLocationLookups++;
          if (window.qaGeoError) fail({ code: window.qaGeoError });
          else success({ coords: { latitude: 0, longitude: 0 } });
        },
      } });
      Object.defineProperty(navigator, 'share', { value: async ({ text }) => {
        assertSyntheticLocation(text);
        if (window.qaShareError) throw new DOMException('Unavailable', 'NotAllowedError');
        window.qaShared++;
      } });
      Object.defineProperty(navigator, 'clipboard', { value: {
        async writeText(text) { assertSyntheticLocation(text); window.qaCopied++; },
      } });
      function assertSyntheticLocation(text) {
        if (!text.includes('0.00000, 0.00000')) throw new Error('Unexpected synthetic coordinates');
      }
    });
    await login(page, patient.email, 'Patient');
    const nav = page.getByRole('navigation', { name: 'Portal navigation' });
    const trigger = page.getByRole('button', { name: 'SOS · Emergency help' });
    const dialog = page.getByRole('dialog', { name: 'Emergency help' });
    for (const target of ['Home', 'My Care', 'Records', 'Profile', 'Notifications', 'AyurGyan']) {
      if (target === 'Notifications') await page.getByRole('link', { name: 'Notifications', exact: true }).click();
      else if (target === 'AyurGyan') {
        await nav.getByRole('link', { name: 'Home', exact: true }).click();
        await page.getByRole('link', { name: 'Explore AyurGyan', exact: true }).click();
      } else await nav.getByRole('link', { name: target, exact: true }).click();
      await trigger.focus();
      await page.keyboard.press('Enter');
      assert.equal(await dialog.getByRole('link', { name: 'Call 112 in India' }).getAttribute('href'), 'tel:112');
      await page.keyboard.press('Escape');
      await trigger.and(page.locator(':focus')).waitFor();
    }
    await trigger.click();
    await dialog.getByRole('button', { name: 'Add emergency contacts' }).click();
    await dialog.getByLabel('Name', { exact: true }).fill('Synthetic Emergency Contact');
    await dialog.getByLabel('Phone with country code').fill('+1 (202) 555-0119');
    await dialog.getByRole('button', { name: 'Save contacts' }).click();
    const contactLink = dialog.getByRole('link', { name: 'Call Synthetic Emergency Contact' });
    assert.equal(await contactLink.getAttribute('href'), 'tel:+12025550119');
    await page.keyboard.press('Escape');
    await page.reload();
    await trigger.click();
    await contactLink.waitFor();
    const show = dialog.getByRole('button', { name: 'Show my location' });
    const confirm = dialog.getByRole('button', { name: 'Confirm location lookup' });
    await show.click();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await page.evaluate(() => window.qaLocationLookups), 0);
    for (const [code, message] of [[1, 'Location permission was denied'], [3, 'Location lookup timed out']]) {
      await page.evaluate(value => { window.qaGeoError = value; }, code);
      await show.click();
      await confirm.click();
      await dialog.getByRole('alert').filter({ hasText: message }).waitFor();
    }
    await page.evaluate(() => { window.qaGeoError = 0; });
    await show.click();
    await confirm.click();
    await dialog.getByText('0.00000, 0.00000', { exact: true }).waitFor();
    const share = dialog.getByRole('button', { name: 'Share or copy location' });
    const openShare = dialog.getByRole('button', { name: 'Open device sharing' });
    await share.click();
    await dialog.getByRole('button', { name: 'Cancel sharing' }).click();
    assert.equal(await page.evaluate(() => window.qaShared), 0);
    await share.click();
    await openShare.click();
    await dialog.getByRole('alert').filter({ hasText: 'Your device could not share' }).waitFor();
    await page.evaluate(() => { window.qaShareError = false; });
    await share.click();
    await openShare.click();
    await dialog.getByText('Check your chosen app to confirm delivery.').waitFor();
    assert.equal(await page.evaluate(() => window.qaShared), 1);
    await share.click();
    await dialog.getByRole('button', { name: 'Copy coordinates' }).click();
    await dialog.getByText(/Coordinates copied/).waitFor();
    assert.equal(await page.evaluate(() => window.qaCopied), 1);
    await checkAccessibility(page, 'Emergency help');
    await page.screenshot({ path: `${screenshots}sos-390.png` });
    await page.keyboard.press('Escape');
    await trigger.click();
    assert.equal(await dialog.getByText('0.00000, 0.00000', { exact: true }).count(), 0);
  } finally {
    await context.close();
  }
}

async function runLearningAcceptance(browser, db) {
  const passwordHash = await hashPassword(password);
  const makeUser = (role, id) => db.user.create({
    data: { id, role, email: `learning-${role.toLowerCase()}-${runId}@example.test`, passwordHash, verifiedAt: id ? new Date() : null },
  });
  const startPage = async (label) => {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(25000);
    observe(page, label);
    return page;
  };
  const title = 'Synthetic library article ' + runId.slice(0, 8);
  const hindiTitle = 'परीक्षण पुस्तकालय लेख ' + runId.slice(0, 8);
  const admin = await startPage('AyurGyan admin');
  await login(admin, (await makeUser('ADMIN')).email, 'Admin');
  await admin.getByRole('link', { name: 'AyurGyan editorial' }).click();
  await admin.getByRole('button', { name: 'New article draft' }).click();
  const form = admin.getByRole('form', { name: 'Article draft' });
  for (const [name, text] of Object.entries({
    titleEn: title, titleHi: hindiTitle, summaryEn: 'Synthetic article summary', summaryHi: 'परीक्षण सारांश',
    traditionEn: 'Synthetic tradition section', traditionHi: 'परंपरा परीक्षण पाठ',
    evidenceEn: 'Synthetic evidence section', evidenceHi: 'साक्ष्य परीक्षण पाठ', sources: 'https://example.com/',
  })) {
    await form.locator(`[name="${name}"]`).fill(text);
  }
  const draft = await action(admin, form.getByRole('button', { name: 'Save draft' }), '/learning/editor');
  await admin.getByText('Draft saved for review.', { exact: true }).waitFor();
  const patient = await startPage('AyurGyan patient');
  await login(patient, (await makeUser('PATIENT')).email, 'Patient');
  assert.equal((await patient.request.get(origin + '/api/v1/learning/articles/' + draft.id)).status(), 404);
  const doctor = await startPage('AyurGyan reviewer');
  await login(doctor, (await makeUser('DOCTOR', learningReviewer)).email, 'Doctor');
  const editorial = doctor.getByRole('region', { name: 'AyurGyan editorial' });
  await doctor.getByRole('link', { name: 'AyurGyan editorial' }).click();
  const row = editorial.getByRole('listitem').filter({ hasText: title });
  await row.getByRole('button', { name: 'Review article' }).click();
  const review = editorial.getByRole('region', { name: 'Review selected article' });
  await review.getByText(hindiTitle, { exact: true }).waitFor();
  const publish = review.getByRole('button', { name: 'Approve and publish' });
  assert.equal(await publish.isEnabled(), false);
  await review.getByRole('checkbox').check();
  await action(doctor, publish, '/approve');
  await editorial.getByText('Publication status updated.', { exact: true }).waitFor();
  await row.getByText('Published', { exact: true }).waitFor();
  const nav = patient.getByRole('navigation', { name: 'Portal navigation' });
  const library = patient.getByRole('region', { name: 'AyurGyan library' });
  for (const width of [390, 768, 1440]) {
    await patient.setViewportSize({ width, height: 900 });
    await nav.getByRole('link', { name: 'Home', exact: true }).click();
    assert.equal(await nav.getByRole('link').count(), width > 900 ? 5 : 4);
    if (width > 900) await nav.getByRole('link', { name: 'AyurGyan', exact: true }).press('Enter');
    else await patient.getByRole('link', { name: 'Explore AyurGyan', exact: true }).click();
    await library.getByRole('heading', { name: 'AyurGyan', exact: true }).waitFor();
    await library.getByRole('searchbox').fill(title);
    await library.getByRole('button', { name: 'Search', exact: true }).click();
    const article = library.getByRole('button', { name: new RegExp(title) });
    await article.waitFor();
    await library.getByRole('button', { name: 'Herbal encyclopedia' }).click();
    await library.getByText('No reviewed articles match this view.').waitFor();
    const activeTopic = library.getByRole('button', { name: 'Ayurveda fundamentals' });
    await activeTopic.click();
    await article.waitFor();
    assert.equal(await activeTopic.getAttribute('aria-pressed'), 'true');
    await activeTopic.hover();
    await patient.waitForFunction(element => getComputedStyle(element).backgroundColor === 'rgb(27, 67, 50)', await activeTopic.elementHandle());
    assert.ok(await patient.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await patient.evaluate(() => window.scrollTo(0, 0));
    await patient.screenshot({ path: `${screenshots}ayurgyan-${width}.png` });
  }
  await library.getByRole('button', { name: new RegExp(title) }).click();
  await library.getByText(/Clinically reviewed/).waitFor();
  await library.getByRole('link', { name: 'https://example.com/' }).waitFor();
  await library.getByRole('button', { name: 'Bookmark', exact: true }).click();
  await library.getByRole('button', { name: 'Bookmarked', pressed: true }).waitFor();
  await library.getByRole('button', { name: 'Save as in progress' }).click();
  await library.getByText('In progress', { exact: true }).waitFor();
  await library.getByRole('button', { name: 'Mark as read' }).click();
  await library.getByText('Read', { exact: true }).waitFor();
  await patient.reload();
  await library.getByRole('button', { name: 'Bookmarks', exact: true }).click();
  await library.getByRole('button', { name: new RegExp(title + '.*Read') }).waitFor();
  await nav.getByRole('link', { name: 'Profile', exact: true }).click();
  await patient.getByLabel('Language').selectOption('hi');
  await patient.getByText('भाषा सहेजी गई।', { exact: true }).waitFor();
  await patient.goto(origin + '/portal#portal-learning');
  await patient.getByRole('heading', { name: 'समीक्षित लेख', exact: true }).waitFor();
  await patient.getByRole('button', { name: new RegExp(hindiTitle) }).click();
  await patient.getByRole('heading', { name: hindiTitle, exact: true }).waitFor();
  await patient.getByRole('heading', { name: 'नैदानिक साक्ष्य और उनकी सीमाएँ', exact: true }).waitFor();
  await patient.getByRole('button', { name: 'बुकमार्क किया गया', pressed: true }).waitFor();
  await screenshot(patient, 'ayurgyan-article-hindi');
}

try {
  if (process.env.PATIENT_UX_CAPTURE === 'ayurgyan') process.env.AYURGYAN_REVIEWER_IDS = learningReviewer;
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  const db = app.get(Database);
  await db.$queryRaw`SELECT 1 FROM "Notification" LIMIT 1`;
  web = await preview({ root: frontend, build: { outDir: bundle }, preview: {
    host: '127.0.0.1', port: 8180, strictPort: true, proxy: { '/api': await app.getUrl() },
  } });
  const executablePath = process.env.E2E_BROWSER_PATH ?? [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    chromium.executablePath(),
  ].find(existsSync);
  assert.ok(executablePath, 'Install Playwright Chromium or set E2E_BROWSER_PATH to Chrome or Edge');
  browser = await chromium.launch({ executablePath, timeout: 30000 });
  if (process.env.PATIENT_UX_CAPTURE === 'ux03-acceptance') {
    await runPatientAcceptance(browser, db);
  } else if (process.env.PATIENT_UX_CAPTURE === 'ayurgyan') {
    await runLearningAcceptance(browser, db);
  } else if (process.env.PATIENT_UX_CAPTURE === 'sos') {
    await runEmergencyAcceptance(browser, db);
  } else if (process.env.PATIENT_UX_CAPTURE === 'accounts') {
    await runAccountAcceptance(browser, db);
  } else {
    await runPortalRegression(db);
  }
  assert.deepEqual(issues.filter(({ kind }) => kind !== 'console-warning'), []);
  console.log(basename(executablePath) + ' portal workflow passed. Screenshots and sanitized browser diagnostics:', screenshots);
} finally {
  await writeFile(`${screenshots}diagnostics.json`, JSON.stringify(issues, null, 2));
  await browser?.close();
  if (web) await new Promise((resolve) => {
    web.httpServer.close(resolve);
    web.httpServer.closeAllConnections();
  });
  await app?.close();
}

async function runPortalRegression(db) {
  const pages = {};
  for (const role of ['Patient', 'Doctor', 'Admin', 'Mobile']) {
    const context = await browser.newContext({
      locale: 'en-US', timezoneId: 'UTC', viewport: role === 'Mobile' ? { width: 390, height: 844 } : { width: 1360, height: 960 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    observe(page, role);
    pages[role] = page;
  }
  const { Patient: patient, Doctor: doctor, Admin: admin, Mobile: mobile } = pages;
  const passwordHash = await hashPassword(password);
  const makeUser = (role) => db.user.create({ data: { email: `browser-${role.toLowerCase()}-${runId}@example.test`, role, passwordHash } });
  const mailboxUser = await makeUser('PATIENT');
  const resetPassword = randomUUID();
  await checkReset(browser, origin, mailboxUser, password, resetPassword);
  await checkVerification(browser, origin, mailboxUser, resetPassword);
  const incompleteContext = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const incomplete = await incompleteContext.newPage();
  try {
    await login(incomplete, mailboxUser.email, 'Patient', resetPassword);
    await incomplete.getByText('Complete your profile', { exact: true }).waitFor();
    if (process.env.PATIENT_UX_CAPTURE) await screenshot(incomplete, 'patient-stitch-incomplete-390');
    await incomplete.getByRole('link', { name: 'Manage appointments', exact: true }).click();
    const booking = incomplete.locator('#portal-appointments');
    await booking.getByText('Complete your profile before booking.').waitFor();
    assert.equal(await booking.getByLabel('Verified practitioner').count(), 0);
    await booking.getByRole('link', { name: 'My profile', exact: true }).click();
    const profileForm = incomplete.locator('#portal-profile details[open] form');
    await profileForm.locator('input[name="displayName"]').fill('Synthetic Profile Save');
    await profileForm.locator('input[name="timeZone"]').fill('Asia/Calcutta');
    await profileForm.getByLabel('Date of birth').fill('2000-01-02');
    await profileForm.locator('input[name="phone"]').fill('+1 (202) 555-0119');
    const saved = incomplete.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/profiles/patient'));
    await profileForm.getByRole('button',{name:'Save profile',exact:true}).click();
    assert.equal((await saved).status(),200);
    await profileForm.getByText('Profile saved.',{exact:true}).waitFor();
    await incomplete.reload();
    await profileForm.locator('input[name="phone"]').waitFor();
    assert.equal(await profileForm.locator('input[name="phone"]').inputValue(),'+12025550119');
    const savePreference = incomplete.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/profiles/patient/language'));
    await incomplete.locator('.patient-preferences select').selectOption('hi');
    assert.equal((await savePreference).status(),200);
    await incomplete.getByText('भाषा सहेजी गई।',{exact:true}).waitFor();
    await incomplete.context().clearCookies();
    await incomplete.goto(origin + '/portal');
    await incomplete.locator('.wellness-brandbar select').selectOption('en');
    await incomplete.getByLabel('Email',{exact:true}).fill(mailboxUser.email);
    await incomplete.getByLabel('Password',{exact:true}).fill(resetPassword);
    await action(incomplete,incomplete.getByRole('button',{name:'Sign in',exact:true}),'/auth/login',200);
    await incomplete.getByRole('heading',{name:'रोगी पोर्टल'}).waitFor();
    await incomplete.getByRole('heading',{name:'दैनिक कुशलक्षेम'}).waitFor();
    assert.equal(await incomplete.locator('html').getAttribute('lang'),'hi');
    const sosTrigger = incomplete.getByRole('button',{name:'SOS · आपातकालीन सहायता',exact:true});
    await sosTrigger.click();
    const sos = incomplete.getByRole('dialog',{name:'आपातकालीन सहायता'});
    await sos.getByText(/अपनी स्थानीय आपातकालीन सेवा/).waitFor();
    assert.equal(await sos.getByRole('link',{name:'भारत में 112 पर कॉल करें'}).getAttribute('href'),'tel:112');
    await sos.getByText(/आयुर्सूत्र अलर्ट नहीं भेजता/).waitFor();
    await checkAccessibility(incomplete, 'Patient SOS');
    if (process.env.PATIENT_UX_CAPTURE) await screenshot(incomplete,'patient-sos-390');
    const askLocation = sos.getByRole('button',{name:'मेरा स्थान दिखाएँ'});
    await askLocation.click();
    await sos.getByRole('button',{name:'रद्द करें',exact:true}).click();
    assert.equal(await sos.getByRole('status').count(),0);
    await incompleteContext.grantPermissions(['geolocation']);
    await incompleteContext.setGeolocation({latitude:0,longitude:0,accuracy:20});
    await askLocation.click();
    await sos.getByRole('button',{name:'स्थान खोजने की पुष्टि करें'}).click();
    await sos.getByText('0.00000, 0.00000',{exact:true}).waitFor();
    await incomplete.keyboard.press('Escape');
    await sosTrigger.and(incomplete.locator(':focus')).waitFor();
    await incompleteContext.setGeolocation(null);
    await sosTrigger.click();
    await askLocation.click();
    await sos.getByRole('button',{name:'स्थान खोजने की पुष्टि करें'}).click();
    await sos.getByRole('alert').waitFor({timeout:12000});
    await sos.getByRole('link',{name:'भारत में 112 पर कॉल करें'}).waitFor();
    await incomplete.keyboard.press('Escape');
    const clockPage = await incomplete.context().newPage();
    await clockPage.clock.install({ time: new Date() });
    await clockPage.goto(origin + '/portal');
    await clockPage.locator('.patient-local-clock[data-timezone="Asia/Calcutta"]').waitFor();
    const updateClock = async (utc, greeting) => {
      await clockPage.clock.setSystemTime(new Date(utc));
      await clockPage.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await clockPage.getByRole('heading',{name:greeting + ', Synthetic Profile Save!'}).waitFor();
    };
    await updateClock('2030-04-12T06:29:45Z', 'सुप्रभात');
    await clockPage.clock.fastForward(16_000);
    await clockPage.getByRole('heading',{name:'शुभ दोपहर, Synthetic Profile Save!'}).waitFor();
    await updateClock('2030-04-12T11:30:00Z', 'शुभ संध्या');
    await updateClock('2030-04-12T15:30:00Z', 'शुभ रात्रि');
    const thought = await clockPage.locator('.patient-welcome p').textContent();
    await updateClock('2030-04-13T15:30:00Z', 'शुभ रात्रि');
    assert.notEqual(await clockPage.locator('.patient-welcome p').textContent(), thought);
  } finally {
    await incomplete.context().close();
  }
  const adminRecord = await makeUser('ADMIN');
  const doctorRecord = await makeUser('DOCTOR');
  const patientEmail = `browser-registration-${runId}@example.test`;
  const therapy = await db.therapyType.create({ data: {
    name: `Synthetic therapy ${runId.slice(0, 8)}`, phase: 'PRADHANAKARMA', durationMinutes: 30,
  } });
  await login(doctor, doctorRecord.email, 'Doctor');
  await doctor.getByRole('link', { name: 'Review your profile' }).click();
  assert.ok(await doctor.locator('#portal-profile').evaluate(element => element === document.activeElement));
  await action(doctor, doctor.getByRole('button', { name: 'Sign out', exact: true }), '/auth/logout', 204);
  await login(admin, adminRecord.email, 'Admin');
  await admin.getByRole('link', { name: 'Invite a staff member' }).click();
  assert.equal(await admin.evaluate(() => document.activeElement?.id), 'portal-invitations');
  await admin.getByLabel('Recipient email').fill(`browser-invited-${runId}@example.test`);
  await action(admin, admin.getByRole('button', { name: 'Create invitation' }), '/admin/invitations');
  await admin.getByRole('button', { name: 'Hide code' }).click();
  await admin.getByRole('link', { name: 'Review security events' }).click();
  assert.ok(await admin.locator('#portal-audit details').evaluate(details => details.open));
  admin.on('dialog', (dialog) => dialog.accept());
  const doctorCard = admin.locator('article').filter({ hasText: doctorRecord.email });
  await action(admin, doctorCard.getByRole('button', { name: 'Verify doctor' }), '/verify');
  await doctorCard.getByText('Verified', { exact: true }).waitFor();
  await action(admin, doctorCard.getByRole('button', { name: 'Suspend account' }), '/suspend');
  await doctorCard.getByText('Suspended', { exact: true }).waitFor();
  await action(admin, doctorCard.getByRole('button', { name: 'Reactivate account' }), '/reactivate');
  await doctorCard.getByText('Verified', { exact: true }).waitFor();
  assert.equal((await admin.request.get(`${origin}/api/v1/care`)).status(), 403);
  await admin.getByRole('button', { name: 'Refresh audit log' }).click();
  await admin.getByText('Doctor verified', { exact: true }).first().waitFor();
  await checkAccessibility(admin, 'Admin');
  await screenshot(admin, 'admin-verification');
  await admin.getByRole('button',{name:'Check reminder queue'}).click();
  await admin.getByText(/Due now: \d+ · Failed: \d+/).waitFor();

  await login(doctor, doctorRecord.email, 'Doctor');
  await doctor.getByRole('link', { name: 'Set availability' }).click();
  assert.equal(await doctor.evaluate(() => document.activeElement?.id), 'portal-availability');
  await doctor.getByLabel('Start', { exact: true }).fill(interval(8).slice(0, 16));
  await doctor.getByLabel('End', { exact: true }).fill(interval(16).slice(0, 16));
  await action(doctor, doctor.getByRole('button', { name: 'Add availability' }), '/availability');

  await patient.goto(`${origin}/portal`);
  await patient.getByRole('button', { name: 'Create patient account' }).click();
  await patient.getByRole('button', { name: 'Create patient account' }).click();
  await patient.getByText('Enter your full name, up to 100 characters.').waitFor();
  await patient.getByLabel('Full name', { exact: true }).fill('Synthetic browser patient');
  await patient.getByLabel('Email', { exact: true }).fill(patientEmail);
  await patient.getByLabel('Password', { exact: true }).fill(password);
  await patient.getByLabel('Confirm password', { exact: true }).fill('wrong confirmation');
  await patient.getByRole('button', { name: 'Show passwords' }).click();
  assert.equal(await patient.getByLabel('Confirm password', { exact: true }).getAttribute('type'), 'text');
  await patient.getByRole('button', { name: 'Hide passwords' }).click();
  await patient.getByRole('button', { name: 'Create patient account' }).click();
  await patient.getByText('Enter the same password again.').waitFor();
  await patient.getByLabel('Confirm password', { exact: true }).fill(password);
  await patient.getByRole('checkbox', { name: /uses my name and email/ }).check();
  const registration = await action(patient, patient.getByRole('button', { name: 'Create patient account' }), '/auth/register', 202);
  assert.deepEqual(registration, { status: 'accepted' });
  assert.equal(new URL(await mailbox.takeLink(patientEmail, 'verify')).pathname, '/account/verify');
  const enrolled = await db.user.findUniqueOrThrow({ where: { email: patientEmail }, include: { patientProfile: true } });
  await db.patientProfile.update({ where: { userId: enrolled.id }, data: { dateOfBirth: new Date('2000-01-02') } });
  assert.equal(enrolled.role, 'PATIENT');
  assert.equal(enrolled.patientProfile.displayName, 'Synthetic browser patient');
  await login(patient, patientEmail, 'Patient');
  await patient.getByRole('heading', { name: /Good (morning|afternoon|evening|night), Synthetic browser patient!/ }).waitFor();
  const wellness = patient.getByRole('region', { name: 'Daily wellness' });
  await wellness.getByText('No water entries today.',{exact:true}).waitFor();
  assert.equal(await wellness.getByText(/Saved history/).count(),0);
  await wellness.getByRole('button',{name:'Skip',exact:true}).click();
  await wellness.getByRole('button',{name:'Open check-in'}).click();
  const checkIn = patient.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/wellness/mood'));
  await wellness.getByRole('button',{name:'Good',exact:true}).click();
  assert.equal((await checkIn).status(),200);
  await wellness.getByText('Check-in saved.',{exact:true}).waitFor();
  await wellness.getByLabel('Water consumed (mL)').fill('230');
  const waterLog = patient.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/wellness/hydration'));
  await wellness.getByRole('button',{name:'Log water'}).click();
  assert.equal((await waterLog).status(),201);
  await wellness.getByText('Water entry saved.',{exact:true}).waitFor();
  await patient.reload();
  await wellness.getByRole('button',{name:'Good',exact:true,pressed:true}).waitFor();
  await wellness.getByText('230 mL',{exact:true}).waitFor();
  await wellness.getByText('Saved history · last 7 days',{exact:true}).click();
  await wellness.getByText('Good · 230 mL',{exact:true}).waitFor();
  await patient.getByText('No upcoming appointments.', { exact: true }).waitFor();
  await patient.getByText('Book a consultation', { exact: true }).waitFor();
  if (process.env.PATIENT_UX_CAPTURE) {
    const viewport = patient.viewportSize();
    await patient.setViewportSize({ width: 390, height: 900 });
    await screenshot(patient, 'patient-stitch-new-390');
    await patient.setViewportSize(viewport);
  }
  const patientNav = patient.getByRole('navigation', { name: 'Portal navigation' });
  const openPatientView = async (id) => {
    await patient.evaluate(section => { location.hash = section; }, id);
    await patient.locator('#' + id).waitFor();
  };
  await patientNav.getByRole('link', { name: 'Profile' }).click();
  await patient.getByText('Verify email with a code', { exact: true }).click();
  await action(patient, patient.getByRole('button', { name: 'Send code', exact: true }), '/verify/code/request', 204);
  await patient.getByLabel('Eight-digit code').fill(await mailbox.takeCode(patientEmail));
  await action(patient, patient.getByRole('button', { name: 'Verify code', exact: true }), '/verify/code/confirm', 204);
  await patient.getByText('Email verified', { exact: true }).waitFor();
  await screenshot(patient, 'patient-email-code-verified');
  assert.equal((await patient.request.get(`${origin}/api/v1/admin/doctors`)).status(), 403);
  await openPatientView('portal-appointments');
  await patient.getByLabel('Verified practitioner').selectOption(doctorRecord.id);
  const book = async (time) => {
    await patient.getByLabel('Available times').selectOption(time);
    return action(patient, patient.getByRole('button', { name: 'Request appointment' }), '/appointments');
  };
  const visit = await book(interval(8));
  await doctor.reload();
  const doctorSlotsResponse = doctor.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/doctors/${doctorRecord.id}/slots`));
  await doctor.getByRole('button', { name: 'Reschedule', exact: true }).click();
  const doctorSlots = await doctorSlotsResponse;
  assert.equal(doctorSlots.status(), 200, 'Assigned practitioner slots');
  assert.ok((await doctorSlots.json()).slots.some(slot => slot.startsAt === interval(8, 30)), 'Practitioner rescheduling option');
  await doctor.getByLabel('Available times', { exact: true }).selectOption(interval(8, 30));
  await action(doctor, doctor.getByRole('button', { name: 'Request new time' }), '/reschedule');
  await action(doctor, doctor.getByRole('button', { name: 'Approve' }), '/status');
  await doctor.getByRole('button', { name: 'Refresh treatment journey' }).click();
  await doctor.locator('select[name="appointmentId"]').selectOption(visit.id);
  await doctor.getByLabel('Plan title').fill('Synthetic intake plan');
  const plan = await action(doctor, doctor.getByRole('button', { name: 'Create plan' }), '/care');
  const intake = doctor.locator('article').filter({ has: doctor.getByRole('heading', { name: 'Synthetic intake plan' }) });
  await intake.getByText(/Synthetic browser patient · \d+ yrs?/).waitFor();
  await intake.getByText('Rename treatment plan', { exact: true }).click();
  await intake.getByLabel('Plan title').fill('Synthetic care journey');
  const renamed = doctor.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/title'));
  await intake.getByRole('button', { name: 'Save title' }).click();
  assert.equal((await renamed).status(), 200);
  const journey = doctor.locator('article').filter({ has: doctor.getByRole('heading', { name: 'Synthetic care journey' }) });
  const editor = journey.locator('section').filter({ has: doctor.getByRole('heading', { name: /Pradhanakarma/i }) }).locator('details').first();
  await editor.locator('summary').click();
  for (const text of ['Synthetic instructions', 'Updated synthetic instructions']) {
    await editor.locator('textarea').fill(text);
    await action(doctor, editor.getByRole('button', { name: 'Save instructions' }), '/instructions');
    await journey.getByText(text, { exact: true }).first().waitFor();
  }
  await journey.getByLabel('Milestone', { exact: true }).fill('Synthetic milestone');
  await journey.getByLabel('Activity', { exact: true }).fill('Synthetic daily activity');
  await journey.getByLabel('Patient-local date').fill(interval(9).slice(0, 10));
  await action(doctor, journey.getByRole('button', { name: 'Assign activity' }), '/activities');
  await action(doctor, journey.getByRole('button', { name: 'Add milestone' }), '/milestones');
  await action(doctor, journey.getByRole('button', { name: 'Mark complete' }), '/complete');
  await journey.getByLabel('Therapy').selectOption(therapy.id);
  await journey.getByRole('button', { name: 'Find available times' }).click();
  await journey.getByLabel('Session time').selectOption(interval(9));
  await action(doctor, journey.getByRole('button', { name: 'Schedule session' }), '/sessions');
  await journey.getByText(`${therapy.name} ·`, { exact: false }).waitFor();
  await doctor.getByLabel('Therapy date').fill(interval(9).slice(0, 10));
  await doctor.getByRole('region', { name: 'Therapy calendar' }).getByText(therapy.name, { exact: true }).waitFor();
  await journey.getByText('Shared clinical records and prescriptions', { exact: true }).click();
  await journey.getByLabel('Medication', { exact: true }).fill('Synthetic test item');
  await journey.getByLabel('Course start (optional)').fill('2020-01-01T08:00');
  await journey.getByLabel('Course end (optional)').fill('2099-01-01T08:00');
  await journey.getByLabel('Dose', { exact: true }).fill('Test placeholder');
  await journey.getByLabel('Instructions', { exact: true }).fill('Synthetic fixture only');
  await action(doctor, journey.getByRole('button', { name: 'Record prescription' }), '/prescriptions');
  await checkAccessibility(doctor, 'Doctor');
  await screenshot(doctor, 'doctor-treatment-journey');

  await patient.reload();
  await openPatientView('portal-journey');
  await patient.getByLabel('Therapy date').fill(interval(9).slice(0, 10));
  await patient.getByRole('region', { name: 'Therapy calendar' }).getByText(therapy.name, { exact: true }).waitFor();
  const patientJourney = patient.locator('article').filter({ hasText: 'Synthetic care journey' });
  await openPatientView('portal-notices');
  await patient.getByText('My daily care reminders',{exact:true}).click();
  await patient.getByRole('checkbox',{name:'Assigned activity',exact:true}).check();
  await action(patient,patient.getByRole('button',{name:'Save preferences'}),'/preferences');
  await patient.getByText('My daily care reminders',{exact:true}).click();
  await doctor.getByText('Plan reminders',{exact:true}).click();
  await openPatientView('portal-journey');
  const reminders=journey.locator('details').filter({has:doctor.getByRole('button',{name:'Schedule reminder'})});
  await reminders.getByLabel('Approved care record').selectOption({label:'Synthetic daily activity'});
  await reminders.getByLabel('First reminder (device time)').fill(interval(11).slice(0,16));
  await action(doctor,reminders.getByRole('button',{name:'Schedule reminder'}),'/notifications/care');
  await reminders.getByLabel('Patient reminder instructions').fill('Synthetic reminder note');
  await action(doctor,reminders.getByRole('button',{name:'Save reminder instructions'}),'/instructions');
  await doctor.getByText('Plan reminders',{exact:true}).click();
  await patientJourney.getByText('Updated synthetic instructions', { exact: true }).waitFor();
  await patient.getByRole('region', { name: 'Therapy calendar' }).getByText('Updated synthetic instructions').waitFor();
  await patientJourney.getByLabel('Report symptoms').fill('Synthetic symptom report');
  await action(patient, patientJourney.getByRole('button', { name: 'Mark complete' }), '/complete');
  await doctor.getByRole('button', { name: 'Refresh treatment journey' }).click();
  await journey.getByText(/Synthetic daily activity · Completed/).waitFor();
  await action(patient, patientJourney.getByRole('button', { name: 'Submit report' }), '/symptoms');
  await patientJourney.getByText('Synthetic symptom report', { exact: true }).waitFor();
  await patientJourney.getByText('Shared clinical records and prescriptions', { exact: true }).click();
  await patientJourney.getByText('Synthetic test item', { exact: true }).waitFor();
  await patientJourney.getByLabel('In-app reminder time').fill(interval(11).slice(0, 16));
  await openPatientView('portal-notices');
  await patient.getByText('My daily care reminders',{exact:true}).click();
  const daily=patient.locator('details').filter({has:patient.getByRole('button',{name:'Save preferences'})});
  await daily.getByLabel('Morning greeting',{exact:true}).check();
  await daily.getByLabel('Reminder language').selectOption('hi');
  await daily.getByLabel('Quiet from').fill('00:00');
  await daily.getByLabel('Quiet until').fill('00:00');
  await action(patient,daily.getByRole('button',{name:'Save preferences'}),'/preferences');
  await daily.getByLabel('First reminder (device time)').fill(interval(10).slice(0,16));
  await action(patient,daily.getByRole('button',{name:'Schedule reminder'}),'/notifications/care');
  const greeting=daily.getByRole('listitem').filter({hasText:'Morning greeting'});
  await action(patient,greeting.getByRole('button',{name:'Postpone 30 minutes'}),'/adjust');
  await action(patient,greeting.getByRole('button',{name:'Cancel scheduled message'}),'/adjust');
  await daily.getByLabel('First reminder (device time)').fill(interval(12).slice(0,16));
  await action(patient,daily.getByRole('button',{name:'Schedule reminder'}),'/notifications/care');
  await db.careReminder.updateMany({where:{userId:enrolled.id,category:'MORNING',status:'PENDING'},data:{dueAt:new Date('1999-01-01')}});
  const { CareWorker }=require('../../backend/dist/notifications/care-worker');
  await new CareWorker(db).deliverOne();
  await patient.getByText('My daily care reminders',{exact:true}).click();
  await openPatientView('portal-journey');
  await action(patient, patientJourney.getByRole('button', { name: 'Set reminder' }), '/medication-reminders');
  await openPatientView('portal-notices');
  await patient.getByRole('button', { name: 'Refresh notifications' }).click();
  await patient.getByText('A prescription is available in your treatment journey').waitFor();
  await patient.getByText('सुप्रभात! आपका दिन स्वस्थ, सुरक्षित और खुशियों से भरा रहे।',{exact:true}).waitFor();
  await patient.getByText('Upcoming reminders').waitFor();
  await checkAccessibility(patient, 'Patient');
  await screenshot(patient, 'patient-journey');
  if (process.env.PATIENT_UX_CAPTURE) {
    const viewport = patient.viewportSize();
    await patientNav.getByRole('link', {name:'Home',exact:true}).click();
    await patient.getByRole('heading',{name:'Upcoming appointments'}).waitFor();
    await patient.locator('.patient-next-step').getByText(therapy.name,{exact:true}).waitFor();
    await patient.getByRole('progressbar',{name:'Milestones completed'}).waitFor();
    for (const width of [1440, 768, 430, 390, 320]) {
      await patient.setViewportSize({ width, height: 900 });
      await patient.screenshot({ path: `${screenshots}patient-${process.env.PATIENT_UX_CAPTURE}-${width}.png`, animations: 'disabled' });
      const dimensions = await patient.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
      assert.equal(dimensions.document, dimensions.viewport, 'patient overview width '+width);
      const targets = await patientNav.getByRole('link').evaluateAll(links => links.map(link=>[link.offsetWidth,link.offsetHeight]));
      assert.equal(targets.length, width <= 900 ? 4 : 5);
      assert.ok(targets.every(([w,h])=>w>=44&&h>=44));
      const sosBounds = await patient.getByRole('button',{name:'SOS · Emergency help'}).boundingBox();
      const ayuraiBounds = await patient.getByRole('button',{name:'Open AyurAI'}).boundingBox();
      assert.ok(sosBounds.width>=44 && sosBounds.height>=44 && sosBounds.y+sosBounds.height < ayuraiBounds.y);
      if (width <= 900) {
        const navigationBounds = await patientNav.boundingBox();
        assert.ok(ayuraiBounds.y + ayuraiBounds.height <= navigationBounds.y);
      }
      const layout = await patient.locator('.patient-card-grid .patient-card, .patient-next-step').evaluateAll(cards=>cards.map(card=>{
        const { x,y,width } = card.getBoundingClientRect();
        return {x,y,width};
      }));
      assert.equal(layout.length,5);
      if (width <= 560) assert.ok(layout.every(card=>card.x===layout[0].x && card.width===layout[0].width));
      else {
        assert.equal(layout[0].y,layout[2].y);
        assert.equal(layout[1].y,layout[3].y);
        assert.equal(layout[0].x,layout[1].x);
        assert.equal(layout[2].x,layout[3].x);
      }
      await checkAccessibility(patient, 'Stitch Patient Home ' + width);
    }
    await patient.setViewportSize(viewport);
  }
  const launcher=patient.getByRole('button',{name:'Open AyurAI'});
  await patient.setViewportSize({width:390,height:844});
  await launcher.focus();
  await patient.keyboard.press('Enter');
  const chat=patient.locator('#portal-ayurai');
  await chat.getByRole('button',{name:'Close AyurAI'}).and(patient.locator(':focus')).waitFor();
  await patient.keyboard.press('Escape');
  await launcher.and(patient.locator(':focus')).waitFor();
  await launcher.click();
  await chat.getByRole('button',{name:'My active prescriptions'}).click();
  await chat.getByRole('log').getByText(/Synthetic test item/).waitFor();
  await chat.getByRole('log').getByText(/Source · Prescription/).waitFor();
  assert.ok(await chat.evaluate(el=>el.scrollWidth<=el.clientWidth));
  const mobileChat = await chat.boundingBox();
  assert.equal(mobileChat.width,390);
  assert.equal(mobileChat.height,844);
  await checkAccessibility(patient, 'Patient AyurAI');
  if(process.env.PATIENT_UX_CAPTURE) await patient.screenshot({path:`${screenshots}patient-chat-390.png`,animations:'disabled'});
  await patient.setViewportSize({width:1440,height:900});
  const desktopChat = await chat.boundingBox();
  assert.equal(desktopChat.x + desktopChat.width,1440);
  assert.ok(desktopChat.width < 600);
  if(process.env.PATIENT_UX_CAPTURE) await patient.screenshot({path:`${screenshots}patient-chat-1440.png`,animations:'disabled'});
  const composer = chat.getByLabel('Your question');
  await composer.fill('Up');
  await composer.press('Shift+Enter');
  assert.equal(await composer.inputValue(),'Up\n');
  let releaseReply;
  const replyGate = new Promise(resolve=>{releaseReply=resolve;});
  await patient.route('**/api/v1/ayurai/ask',async route=>{
    await replyGate;
    await route.fulfill({status:200,contentType:'application/json',body:'invalid JSON'});
  },{times:1});
  await composer.fill('Namaste');
  await composer.press('Enter');
  try { await chat.getByRole('status').filter({hasText:'AyurAI is replying…'}).waitFor(); }
  finally { releaseReply(); }
  await chat.getByRole('alert').getByRole('button',{name:'Retry'}).click();
  await chat.getByText(/Synthetic browser patient! How can I help/).waitFor();
  assert.equal(await chat.getByText('Namaste',{exact:true}).count(),1);
  await composer.fill('Upcoming appointments');
  await composer.press('Enter');
  await chat.getByText('Upcoming visits',{exact:true}).waitFor();
  await composer.fill('Kab hai?');
  await composer.press('Enter');
  await chat.getByText('Aapki agli appointments',{exact:true}).waitFor();
  await composer.fill("I can't breathe");
  await composer.press('Enter');
  const emergency = chat.getByRole('link', { name: 'Call 112 in India' });
  await emergency.waitFor();
  assert.equal(await emergency.getAttribute('href'), 'tel:112');
  await chat.getByLabel('Your question').fill('Change appointment');
  await chat.getByRole('button',{name:'Ask AyurAI'}).click();
  await chat.getByRole('link',{name:'Review and confirm in the portal'}).click();
  await patient.locator('#portal-appointments:focus').waitFor();
  await launcher.click();
  await chat.getByRole('button',{name:'Clear conversation'}).click();
  await chat.getByLabel('Your question').fill('Set reminder');
  await chat.getByRole('button',{name:'Ask AyurAI'}).click();
  await chat.getByRole('link',{name:'Review and confirm in the portal'}).click();
  await patient.locator('#portal-care-reminders details[open]').waitFor();
  await patient.getByText('My daily care reminders',{exact:true}).click();
  await launcher.click();
  await chat.getByRole('button',{name:'Clear conversation'}).click();
  await chat.getByRole('button',{name:'Close AyurAI'}).click();
  await patient.setViewportSize({width:1360,height:960});

  await patientNav.getByRole('link',{name:'Records',exact:true}).click();
  await patientJourney.getByText('Synthetic test item',{exact:true}).waitFor();
  await patientNav.getByRole('link',{name:'My Care',exact:true}).click();
  await patient.getByRole('navigation',{name:'Care views'}).getByRole('link',{name:'Appointments'}).click();
  await patient.getByLabel('Verified practitioner').selectOption(doctorRecord.id);
  const extra = await book(interval(12));
  const extraCard = patient.locator('article').filter({ has: patient.getByText('requested', { exact: true }) });
  await extraCard.getByRole('button', { name: 'Reschedule' }).click();
  await extraCard.getByLabel('Available times').selectOption(interval(13));
  await action(patient, extraCard.getByRole('button', { name: 'Request new time' }), '/reschedule');
  await extraCard.getByRole('button', { name: 'Cancel appointment' }).click();
  await action(patient, extraCard.getByRole('button', { name: 'Confirm cancellation' }), '/status');
  assert.equal((await db.appointment.findUniqueOrThrow({ where: { id: extra.id } })).status, 'CANCELLED');
  const appointments = patient.locator('#portal-appointments');
  await appointments.getByRole('button', { name: 'Upcoming', exact: true }).click();
  await appointments.getByText('cancelled', { exact: true }).waitFor({ state: 'hidden' });
  await appointments.getByRole('button', { name: 'History', exact: true }).click();
  await appointments.getByText('cancelled', { exact: true }).waitFor();
  await appointments.getByRole('button', { name: 'All visits', exact: true }).click();
  await patient.goto(origin + '/portal#portal-notices');
  await patient.locator('#portal-notices details[open]').waitFor();
  assert.equal((await db.therapySession.count({ where: { planId: plan.id } })), 1);

  for (const role of ['Patient', 'Doctor', 'Admin']) {
    const page = pages[role];
    await page.bringToFront();
    for (const width of [320, 390, 430, 768]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), role + ' width ' + width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const metrics = page.locator('.summary-stats[tabindex="0"]');
    const overview = page.getByRole('region', { name: 'Overview' });
    if (role !== 'Patient') {
      await overview.and(page.locator('[aria-busy="false"]')).waitFor();
      await metrics.waitFor();
      await overview.getByRole('button', { name: 'Refresh overview' }).focus();
      await page.keyboard.press('Tab');
      await metrics.and(page.locator(':focus')).waitFor();
    }
    const account = page.getByRole('navigation', { name: 'Portal navigation' }).getByRole('link', { name: role === 'Patient' ? 'Profile' : 'Account' });
    await account.focus();
    await page.keyboard.press('Enter');
    await page.locator('#portal-account:focus').waitFor();
    await checkAccessibility(page, role + ' mobile');
    await page.setViewportSize({ width: 1360, height: 960 });
  }

  await action(patient, patient.getByRole('button', { name: 'Sign out', exact: true }), '/auth/logout', 204);
  await patient.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
  await login(patient, patientEmail, 'Patient');
  await wellness.getByRole('button',{name:'Good',exact:true,pressed:true}).waitFor();
  await wellness.getByText('230 mL',{exact:true}).waitFor();
  await patient.getByRole('heading', { name: /Good (morning|afternoon|evening|night), Synthetic browser patient!/ }).waitFor();
  await db.treatmentPlan.update({where:{id:plan.id},data:{restrictions:'Synthetic fluid restriction'}});
  await patient.reload();
  await wellness.getByText('Hydration logging is paused while your care plan has a restriction.',{exact:true}).waitFor();
  assert.equal(await wellness.getByRole('button',{name:'Log water'}).count(),0);
  await wellness.getByText('230 mL',{exact:true}).waitFor();
  await db.session.updateMany({ where: { user: { email: patientEmail } }, data: { expiresAt: new Date(0) } });
  await patient.reload();
  await patient.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();

  await mobile.goto(origin);
  await mobile.getByLabel('Language').selectOption('hi');
  await mobile.getByRole('heading', { name: 'पंचकर्म अपॉइंटमेंट' }).waitFor();
  await mobile.keyboard.press('Tab');
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const phases = mobile.locator('.phase-cards');
  await phases.focus();
  assert.ok(await phases.evaluate(element => element === document.activeElement && element.tabIndex === 0));
  await screenshot(mobile, 'hindi-mobile-landing');
  await mobile.getByRole('link', { name: 'पोर्टल खोलें' }).click();
  await mobile.getByRole('heading', { name: 'साइन इन करें' }).waitFor();
  await mobile.getByLabel('ईमेल').focus();
  await mobile.keyboard.press('Tab');
  assert.ok(await mobile.getByLabel('पासवर्ड').evaluate((input) => input === document.activeElement));
  await checkAccessibility(mobile, 'Mobile');
  await screenshot(mobile, 'hindi-mobile-sign-in');
  await mobile.getByRole('button', { name: 'रोगी खाता बनाएँ', exact: true }).click();
  await mobile.getByRole('heading', { name: 'रोगी खाता बनाएँ', exact: true }).waitFor();
  await mobile.locator('#auth-form select').selectOption('en');
  await mobile.getByRole('heading',{name:'Create patient account',exact:true}).waitFor();
  await mobile.locator('#auth-form select').selectOption('hi');
  await mobile.locator('.signup-submit').hover();
  await checkAccessibility(mobile, 'Hindi registration');
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.getByRole('button', { name: 'साइन इन पर लौटें' }).click();
  await mobile.getByRole('link', { name: 'पासवर्ड भूल गए?' }).click();
  await mobile.getByRole('heading', { name: 'पासवर्ड रीसेट करें' }).waitFor();
  await checkAccessibility(mobile, 'Hindi recovery');
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await mobile.goto(origin + '/an-unknown-page');
  await mobile.getByRole('heading', { name: 'पृष्ठ नहीं मिला' }).waitFor();
  await mobile.getByRole('link', { name: 'मुख्य पृष्ठ पर लौटें' }).click();
  await mobile.getByRole('heading', { name: 'पंचकर्म अपॉइंटमेंट' }).waitFor();
}
