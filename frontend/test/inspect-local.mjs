import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
const output = new URL('../test-results/local-inspection/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', timeout: 30000 });
const issues = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(25000);
  page.on('pageerror', error => issues.push({ kind: 'render', message: error.message.slice(0, 450) }));
  page.on('requestfailed', request => issues.push({ kind: 'network', path: new URL(request.url()).pathname, error: request.failure()?.errorText }));
  page.on('response', response => { const path = new URL(response.url()).pathname; if (response.status() >= 400 && !(response.status() === 401 && path.endsWith('/auth/me'))) issues.push({ kind: 'response', path, status: response.status() }); });
  for (const path of ['/', '/portal']) {
    await page.goto(`http://localhost:8080${path}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.getByRole('heading', { name: path === '/' ? /Rooted in nature/ : 'Sign in' }).waitFor();
    console.log(JSON.stringify({ path, title: await page.title(), text: (await page.locator('body').innerText()).slice(0, 700) }));
    await page.screenshot({ path: new URL(path === '/' ? 'landing.png' : 'portal.png', output).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: true });
  }
  await page.getByRole('button', { name: 'Create patient account', exact: true }).click();
  await page.getByRole('heading', { name: 'Create patient account', exact: true }).waitFor();
  console.log('Patient registration screen renders.');
  await page.screenshot({ path: new URL('registration.png', output).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: true });
  console.log(JSON.stringify(issues));
  await writeFile(new URL('diagnostics.json', output), JSON.stringify(issues, null, 2));
} finally { await browser.close(); }
