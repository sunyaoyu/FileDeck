
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const BASE = 'http://127.0.0.1:8090';
const DIR = '/tmp/fd-samples';
const MARQUEE_DIR = '/tmp/fd-select-marquee';
fs.rmSync(MARQUEE_DIR, { recursive: true, force: true });
fs.mkdirSync(MARQUEE_DIR, { recursive: true });
for (const n of ['a.txt', 'b.txt', 'c.txt', 'd.txt']) fs.writeFileSync(MARQUEE_DIR + '/' + n, n);
const checks = [];
const check = (name, ok, extra = '') => checks.push({ name, ok, extra });

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.name + ': ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('input[type=password]', 'beijing2008');
await page.click('button[type=submit]');
await page.waitForSelector('.filelist, .empty', { timeout: 15000 });
await page.goto(BASE + '/?path=' + encodeURIComponent(DIR), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });

const rows = page.locator('.row');
const rowCount = await rows.count();
const headCheck = page.locator('.list-head .row-check');
check('文件列表显示复选框', (await page.locator('.row-check').count()) === rowCount + 1, 'rows=' + rowCount);

await headCheck.click();
check('表头全选当前目录', (await page.locator('.row.selected').count()) === rowCount && (await page.locator('.status-selected').innerText()).includes(String(rowCount)));
await headCheck.click();
check('再次点击取消全选', (await page.locator('.row.selected').count()) === 0 && (await page.locator('.status-selected').count()) === 0);

await rows.nth(0).locator('.row-check').click();
await rows.nth(2).click({ modifiers: ['Control'] });
check('Ctrl 点击追加多选', (await page.locator('.row.selected').count()) === 2, await page.locator('.status-selected').innerText());
await rows.nth(4).click({ modifiers: ['Shift'] });
check('Shift 点击范围选择', (await page.locator('.row.selected').count()) === 4, await page.locator('.status-selected').innerText());

await rows.nth(2).click({ button: 'right' });
await page.waitForSelector('.menu.context-menu');
const menuText = (await page.locator('.menu.context-menu').innerText()).replace(/\n/g, ' | ');
check('多选右键显示打包下载', menuText.includes('已选 4 项') && menuText.includes('打包下载（ZIP）'), menuText);

const downloadPromise = page.waitForEvent('download', { timeout: 15000 });
await page.locator('.menu.context-menu button', { hasText: '打包下载' }).click();
const download = await downloadPromise;
const out = '/tmp/fd-select-test.zip';
await download.saveAs(out);
const entries = execFileSync('unzip', ['-Z1', out], { encoding: 'utf8' }).split('\n').filter(Boolean);
check('打包 ZIP 包含所选文件和文件夹内容', ['debian-logo.png', 'fish.png', 'gbk.txt', 'sub/note.txt'].every((n) => entries.includes(n)), entries.join(', '));

// 清除选择并测试单文件夹下载
await headCheck.click();
await headCheck.click();
await rows.nth(0).click({ button: 'right' });
await page.waitForSelector('.menu.context-menu');
const folderMenu = (await page.locator('.menu.context-menu').innerText()).replace(/\n/g, ' | ');
check('单文件夹右键有 ZIP 下载', folderMenu.includes('下载文件夹（ZIP）'), folderMenu);
await page.locator('.menu-scrim').click().catch(() => {});
await headCheck.click();
await headCheck.click();

await page.locator('.toolbar .icon-btn').first().click();
await page.waitForTimeout(300);
const cards = page.locator('.card');
check('网格视图显示复选框', (await page.locator('.card-check').count()) === (await cards.count()));
await cards.nth(1).locator('.card-check').click();
await cards.nth(2).locator('.card-check').click();
check('网格视图可多选', (await page.locator('.card.selected').count()) === 2, await page.locator('.status-selected').innerText());

// 鼠标划选（在列表空白处按下，向上框住多行）
await page.locator('.toolbar .icon-btn').first().click();
await page.waitForTimeout(250);
await page.goto(BASE + '/?path=' + encodeURIComponent(MARQUEE_DIR), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });
const mRows = page.locator('.row');
const contentBox = await page.locator('.content').boundingBox();
const firstRow = await mRows.nth(0).boundingBox();
const lastRow = await mRows.nth(3).boundingBox();
const startY = Math.min(contentBox.y + contentBox.height - 20, lastRow.y + lastRow.height + 50);
await page.mouse.move(contentBox.x + contentBox.width / 2, startY);
await page.mouse.down();
await page.mouse.move(contentBox.x + contentBox.width / 2, firstRow.y + 5, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(150);
check('鼠标划选多个文件', (await page.locator('.row.selected').count()) >= 2, await page.locator('.status-selected').innerText());
fs.rmSync(MARQUEE_DIR, { recursive: true, force: true });

check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
