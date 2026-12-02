import { chromium } from 'playwright-core';
import fs from 'node:fs';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const BASE = 'http://127.0.0.1:8090';
const checks = [];
const check = (name, ok, extra = '') => checks.push({ name, ok, extra });

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('input[type=password]', 'beijing2008');
await page.click('button[type=submit]');
await page.waitForSelector('.filelist, .empty');
await page.waitForSelector('.favorites-panel');

async function addFavorite(label, path) {
  await page.locator('.fav-add').click();
  await page.locator('.fav-input').nth(0).fill(label);
  await page.locator('.fav-input').nth(1).fill(path);
  await page.locator('.fav-form button', { hasText: '添加' }).click();
  await page.waitForTimeout(350);
}

await addFavorite('Samples', '/tmp/fd-samples');
await addFavorite('Tmp', '/tmp');
check('收藏夹可添加路径和标签', await page.locator('.fav-row').count() === 2, (await page.locator('.fav-name').allTextContents()).join(' / '));
check('收藏序号从 1 开始', (await page.locator('.fav-index').allTextContents()).join(',') === '1,2');
const colors = [];
for (let i = 0; i < 2; i += 1) {
  colors.push(await page.locator('.fav-index').nth(i).evaluate((el) => getComputedStyle(el).color));
}
check('相邻收藏颜色不同', colors[0] !== colors[1], colors.join(' / '));

const beforeHeight = await page.locator('.favorites-panel').evaluate((el) => Math.round(el.getBoundingClientRect().height));
const box = await page.locator('.fav-resizer').boundingBox();
await page.mouse.move(box.x + 60, box.y + 3);
await page.mouse.down();
await page.mouse.move(box.x + 60, box.y - 46, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(200);
const afterHeight = await page.locator('.favorites-panel').evaluate((el) => Math.round(el.getBoundingClientRect().height));
check('收藏夹高度可拖动', afterHeight > beforeHeight, beforeHeight + ' -> ' + afterHeight);
check('收藏夹高度持久化', Number(await page.evaluate(() => localStorage.getItem('fd-fav-h'))) === afterHeight);

await page.locator('.fav-row').first().click();
await page.waitForTimeout(350);
check('点击收藏跳转路径', page.url().includes('path=%2Ftmp%2Ffd-samples'), page.url());

await page.locator('.fav-row').first().click({ button: 'right' });
await page.waitForSelector('.context-menu');
const menuText = await page.locator('.context-menu').innerText();
check('右键收藏有编辑 / 复制 / 删除', menuText.includes('编辑') && menuText.includes('复制路径') && menuText.includes('删除'));
await page.locator('.context-menu button', { hasText: '编辑' }).click();
await page.waitForSelector('.fav-form');
await page.locator('.fav-input').nth(0).fill('SamplesEdited');
await page.locator('.fav-form button', { hasText: '保存' }).click();
await page.waitForTimeout(300);
check('收藏可编辑标签', (await page.locator('.fav-name').first().innerText()) === 'SamplesEdited');
await page.locator('.fav-row').first().click({ button: 'right' });
await page.waitForSelector('.context-menu');
await page.locator('.context-menu button', { hasText: '复制路径' }).click();
await page.waitForTimeout(200);
const copiedPath = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('收藏可复制路径', copiedPath === '/tmp/fd-samples', copiedPath);

await page.locator('.fav-row').nth(1).click({ button: 'right' });
await page.waitForSelector('.context-menu');
await page.locator('.context-menu button', { hasText: '删除' }).click();
await page.waitForTimeout(250);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.favorites-panel');
check('删除后刷新不恢复', await page.locator('.fav-row').count() === 1);
check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
