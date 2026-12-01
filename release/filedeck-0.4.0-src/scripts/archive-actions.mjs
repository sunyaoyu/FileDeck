
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const BASE = 'http://127.0.0.1:8090';
const DIR = '/tmp/fd-archive-e2e';
const OUT = '/tmp/fd-archive-e2e-out';
const checks = [];
const check = (name, ok, extra = '') => checks.push({ name, ok, extra });

fs.rmSync(DIR, { recursive: true, force: true });
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(DIR + '/sub', { recursive: true });
fs.writeFileSync(DIR + '/a.txt', 'one\n');
fs.writeFileSync(DIR + '/sub/b.txt', 'two\n');

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.name + ': ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('input[type=password]', 'beijing2008');
  await page.click('button[type=submit]');
  await page.waitForSelector('.filelist, .empty', { timeout: 15000 });
  await page.goto(BASE + '/?path=' + encodeURIComponent(DIR), { waitUntil: 'networkidle' });
  await page.waitForSelector('.row', { timeout: 15000 });

  const rows = page.locator('.row');
  await rows.nth(0).locator('.row-check').click();
  await rows.nth(1).locator('.row-check').click();
  await rows.nth(1).click({ button: 'right' });
  await page.waitForSelector('.menu.context-menu');
  const menu = (await page.locator('.menu.context-menu').innerText()).replace(/\n/g, ' | ');
  check('多选右键有创建压缩文件', menu.includes('创建压缩文件'), menu);

  await page.locator('.menu.context-menu button', { hasText: '创建压缩文件' }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal input').first().fill('e2e-archive');
  await page.locator('.modal button', { hasText: '创建' }).click();
  await page.waitForSelector('.modal', { state: 'detached', timeout: 10000 });
  await page.waitForTimeout(500);
  check('自定义文件名创建 ZIP', fs.existsSync(DIR + '/e2e-archive.zip'));

  await page.locator('.row', { hasText: 'e2e-archive.zip' }).first().click({ button: 'right' });
  await page.waitForSelector('.menu.context-menu');
  await page.locator('.menu.context-menu button', { hasText: '重命名' }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal input').first().fill('e2e-renamed.zip');
  await page.locator('.modal button', { hasText: '保存' }).click();
  await page.waitForSelector('.modal', { state: 'detached', timeout: 10000 });
  await page.waitForTimeout(500);
  check('压缩文件可重命名', fs.existsSync(DIR + '/e2e-renamed.zip') && !fs.existsSync(DIR + '/e2e-archive.zip'));

  await page.locator('.row', { hasText: 'e2e-renamed.zip' }).first().click({ button: 'right' });
  await page.waitForSelector('.menu.context-menu');
  const arcMenu = (await page.locator('.menu.context-menu').innerText()).replace(/\n/g, ' | ');
  check('压缩文件右键有解压到', arcMenu.includes('解压到'), arcMenu);
  await page.locator('.menu.context-menu button', { hasText: '解压到' }).click();
  await page.waitForSelector('.modal');
  await page.locator('.modal input').first().fill(OUT);
  await page.locator('.modal button', { hasText: '解压' }).click();
  await page.waitForSelector('.modal', { state: 'detached', timeout: 15000 });
  await page.waitForTimeout(500);
  check('解压到指定文件夹', fs.existsSync(OUT + '/a.txt') && fs.existsSync(OUT + '/sub/b.txt'));
  check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.rmSync(OUT, { recursive: true, force: true });
}

for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
