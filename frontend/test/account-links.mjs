import assert from 'node:assert/strict';
import mailbox from '../../backend/test/read-test-mail.cjs';

export async function checkReset(browser, origin, user, password) {
  const page = await browser.newPage();
  try {
    await page.goto(origin + '/portal');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await page.getByLabel('Email').fill(user.email);
    await page.getByRole('button', { name: 'Send link' }).click();
    await page.getByText(/check your email for a new link/i).waitFor();
    const url = await mailbox.takeLink(user.email, 'reset');
    await page.goto(url);
    await page.getByLabel(/New password/).waitFor();
    assert.equal(new URL(page.url()).hash, '');
    await page.goto(url);
    await page.getByLabel(/New password/).fill(password);
    await page.getByRole('button', { name: 'Change password' }).click();
    await page.getByText(/Your password has changed/).waitFor();
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await page.getByLabel('Email').fill(user.email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Patient portal' }).waitFor();
  } finally { await page.close(); }
}
