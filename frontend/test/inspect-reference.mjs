import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
const directory = new URL('../test-results/design-reference/', import.meta.url);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto('https://reply-point-94997374.figma.site', { waitUntil: 'networkidle', timeout: 45000 });
  await page.getByText('Loading...', { exact: true }).waitFor({ state: 'hidden', timeout: 45000 });
  await page.getByText('Welcome Back', { exact: true }).waitFor();
  await page.waitForTimeout(2000);
  console.log((await page.locator('body').innerText()).slice(0, 13000));
  await page.screenshot({ path: new URL('reference.png', directory).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: true });
  await writeFile(new URL('text.txt', directory), await page.locator('body').innerText());
} finally { await browser.close(); }
