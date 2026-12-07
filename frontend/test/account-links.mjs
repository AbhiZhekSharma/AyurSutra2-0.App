import assert from 'node:assert/strict';
import mailbox from '../../backend/test/read-test-mail.cjs';

export async function checkReset(browser, origin, user, oldPassword, password) {
  const page = await browser.newPage();
  const previous = await browser.newPage();
  try {
    await previous.goto(origin + '/portal');
    await previous.getByLabel('Email', { exact: true }).fill(user.email);
    await previous.getByLabel('Password', { exact: true }).fill(oldPassword);
    await previous.getByRole('button', { name: 'Sign in', exact: true }).click();
    await previous.getByRole('heading', { name: 'Patient portal' }).waitFor();
    await page.goto(origin + '/portal');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email', { exact: true }).fill(user.email);
    await page.getByRole('button', { name: 'Send link' }).click();
    await page.getByText(/check your email for a new link/i).waitFor();
    const url = await mailbox.takeLink(user.email, 'reset');
    await page.goto(url);
    await page.getByLabel(/New password/).waitFor();
    assert.equal(new URL(page.url()).hash, '');
    await page.goto(url);
    await page.getByLabel(/New password/).fill(password);
    const confirmation = page.getByLabel('Confirm password', { exact: true });
    await confirmation.fill('Synthetic mismatched password');
    await page.getByRole('button', { name: 'Show passwords' }).click();
    assert.equal(await confirmation.getAttribute('type'), 'text');
    await page.getByRole('button', { name: 'Hide passwords' }).click();
    let submissions = 0;
    page.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/auth/reset/confirm')) submissions++;
    });
    await page.getByRole('button', { name: 'Change password' }).click();
    await page.getByRole('alert').filter({ hasText: 'Enter the same password again.' }).waitFor();
    assert.equal(submissions, 0);
    await confirmation.fill(password);
    await page.getByRole('button', { name: 'Change password' }).click();
    await page.getByText(/Your password has changed/).waitFor();
    await previous.reload();
    await previous.getByRole('heading', { name: 'Sign in', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await page.getByLabel('Email', { exact: true }).fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(oldPassword);
    const rejected = page.waitForResponse(response => response.url().endsWith('/auth/login'));
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    assert.equal((await rejected).status(), 401);
    await page.getByLabel('Email', { exact: true }).fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Patient portal' }).waitFor();
  } finally { await previous.context().close(); await page.context().close(); }
}

export async function checkVerification(browser, origin, user, password) {
  const page = await browser.newPage();
  try {
    await page.goto(origin + '/portal#portal-account');
    await page.getByLabel('Email', { exact: true }).fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('link', { name: 'Verify email' }).click();
    async function issue() {
      await page.getByLabel('Email', { exact: true }).fill(user.email);
      await page.getByRole('button', { name: 'Send link' }).click();
      await page.getByText(/check your email for a new link/i).waitFor();
      return mailbox.takeLink(user.email, 'verify');
    }
    const stale = await issue();
    await page.getByRole('button', { name: 'Request another link' }).click();
    const fresh = await issue();
    await page.goto(stale);
    await page.getByRole('button', { name: 'Verify email' }).click();
    await page.getByRole('alert').filter({ hasText: 'invalid or has expired' }).waitFor();
    await page.getByRole('button', { name: 'Request another link' }).click();
    await page.getByLabel('Email', { exact: true }).waitFor();
    await page.goto(fresh);
    await page.getByRole('button', { name: 'Verify email' }).waitFor();
    await page.goto(origin + '/portal#portal-account');
    await page.getByRole('link', { name: 'Verify email' }).waitFor();
    await page.goto(fresh);
    await page.getByLabel('Language').selectOption('hi');
    await page.getByRole('button', { name: 'ईमेल सत्यापित करें' }).click();
    await page.getByText('आपका ईमेल सत्यापित हो गया है।').waitFor();
    await page.getByLabel('भाषा').selectOption('en');
    await page.goto(origin + '/portal#portal-account');
    await page.getByText('Email verified', { exact: true }).waitFor();
  } finally { await page.close(); }
}
