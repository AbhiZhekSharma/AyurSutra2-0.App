import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const fixture = JSON.parse(readFileSync(new URL('../../.ayursutra-local/demo-accounts.json', import.meta.url), 'utf8'));
assert.equal(fixture.synthetic, true);
const output = new URL('../test-results/demo/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', timeout: 30000 });
const issues = [];
const network = [];
let activePage;
try {
  for (const role of (process.argv.includes('--admin-only') ? ['ADMIN'] : ['PATIENT','DOCTOR','ADMIN'])) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    activePage = page;
    page.setDefaultTimeout(30000);
    page.on('pageerror', () => issues.push({role,kind:'render-error'}));
    page.on('response', response => { const url = new URL(response.url()); if (url.pathname.startsWith('/api/')) network.push({role,path:url.pathname.replace(/[a-f0-9-]{36}/gi,':id'),status:response.status()}); });
    page.on('requestfailed', request => network.push({role,path:new URL(request.url()).pathname.replace(/[a-f0-9-]{36}/gi,':id'),failed:request.failure()?.errorText}));
    page.on('response', response => { const url = new URL(response.url()); if (response.status() >= 400 && !(response.status() === 401 && url.pathname.endsWith('/auth/me'))) issues.push({role,kind:'response-error',path:url.pathname.replace(/[a-f0-9-]{36}/gi,':id'),status:response.status()}); });
    await page.goto('http://localhost:8080/portal', {waitUntil:'domcontentloaded',timeout:45000});
    await page.getByLabel('Email', {exact:true}).fill(fixture.accounts[role].email);
    await page.getByLabel('Password', {exact:true}).fill(fixture.password);
    await page.getByRole('button',{name:'Reveal characters'}).click();
    assert.equal(await page.getByLabel('Password',{exact:true}).getAttribute('type'),'text');
    await page.getByRole('button',{name:'Conceal characters'}).click();
    const response = page.waitForResponse(response => response.url().endsWith('/auth/login') && response.request().method()==='POST');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    assert.equal((await response).status(),200,role+' login');
    await page.getByRole('heading',{name:role[0]+role.slice(1).toLowerCase()+' portal',exact:true}).waitFor();
    await page.getByRole('button',{name:'Refresh overview'}).waitFor();
    await page.locator('#portal-overview dd').first().waitFor();
    for (const link of await page.locator('.portal-menu a').all()) {
      const href = await link.getAttribute('href');
      assert.equal(await page.locator(href).count(),1,'Navigation target exists');
      await link.click();
    }
    await page.locator('.portal-menu a').first().click();
    await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
    await page.screenshot({path:new URL(role.toLowerCase()+'-desktop.png',output).pathname.replace(/^\/([A-Z]:)/,'$1'),animations:'disabled'});
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:new URL(role.toLowerCase()+'-mobile.png',output).pathname.replace(/^\/([A-Z]:)/,'$1'),animations:'disabled'});
    if (!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)) {
      console.log(JSON.stringify(await page.evaluate(()=>Array.from(document.querySelectorAll('main *')).filter(element=>element.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(element=>({tag:element.tagName,classes:element.className,width:Math.round(element.getBoundingClientRect().width)})))));
      assert.fail(role+' mobile overflow');
    }
    const loggedOut = page.waitForResponse(response => response.url().endsWith('/auth/logout') && response.request().method() === 'POST');
    await page.getByRole('button',{name:'Sign out',exact:true}).click();
    assert.equal((await loggedOut).status(),204,role+' logout');
    await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
    await context.close();
    console.log(role+' synthetic login, navigation, responsive dashboard and logout passed.');
  }
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5555',{waitUntil:'domcontentloaded',timeout:45000});
  await page.getByText('User',{exact:true}).first().waitFor();
  console.log('Managed Prisma Studio renders its model browser.');
  assert.deepEqual(issues,[]);
} catch (error) {
  console.log(JSON.stringify(network.slice(-20)));
  if (activePage && !activePage.isClosed()) {
    console.log(JSON.stringify({status:await activePage.locator('[role="status"], [role="alert"]').allTextContents(), invalidFields:await activePage.locator('input:invalid').count()}));
    await activePage.screenshot({path:new URL('failure.png',output).pathname.replace(/^\/([A-Z]:)/,'$1'),animations:'disabled'});
  }
  throw error;
} finally { await writeFile(new URL('diagnostics.json',output),JSON.stringify(issues,null,2)); await browser.close(); }
