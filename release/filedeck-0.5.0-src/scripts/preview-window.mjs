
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
page.on('pageerror', (e) => errors.push(e.name + ': ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('input[type=password]', 'beijing2008');
await page.click('button[type=submit]');
await page.waitForSelector('.filelist, .empty', { timeout: 15000 });
await page.goto(BASE + '/?path=' + encodeURIComponent('/tmp/fd-samples'), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });
await page.locator('.row', { hasText: 'sample.md' }).first().click();
await page.waitForSelector('.markdown-body h1', { timeout: 15000 });

await page.locator('button[title="打开预览弹窗"]').click();
await page.waitForSelector('.preview-pane.preview-window', { timeout: 5000 });
await page.waitForTimeout(250);
check('最大化按钮打开预览弹窗', await page.locator('.preview-pane.preview-window').isVisible());
check('弹窗左上角有 3 个控制按钮', (await page.locator('.mac-dot').count()) === 3);
check('弹窗内预览内容可见', await page.locator('.markdown-body h1').isVisible());

const read = () => page.evaluate(() => {
  const el = document.querySelector('.preview-pane.preview-window');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), minimized: el.classList.contains('window-minimized') };
});
const start = await read();

const bar = await page.locator('.preview-window-bar').boundingBox();
await page.mouse.move(bar.x + 220, bar.y + 20);
await page.mouse.down();
await page.mouse.move(bar.x + 300, bar.y + 60, { steps: 4 });
await page.mouse.up();
await page.waitForTimeout(200);
const moved = await read();
check('拖动标题栏移动窗口', moved.x - start.x === 80 && moved.y - start.y === 40, JSON.stringify(moved));

const se = await page.locator('.preview-window-handle.se').boundingBox();
await page.mouse.move(se.x + se.width / 2, se.y + se.height / 2);
await page.mouse.down();
await page.mouse.move(se.x + se.width / 2 + 70, se.y + se.height / 2 + 50, { steps: 4 });
await page.mouse.up();
await page.waitForTimeout(200);
const resized = await read();
check('拖拽右下角拉伸窗口', resized.w > moved.w && resized.h > moved.h, moved.w + 'x' + moved.h + ' -> ' + resized.w + 'x' + resized.h);

await page.locator('.mac-dot.max').click();
await page.waitForTimeout(200);
const maxed = await read();
check('绿色按钮最大化到视口', maxed.w === 1424 && maxed.h === 884, JSON.stringify(maxed));
await page.locator('.mac-dot.max').click();
await page.waitForTimeout(200);
const restored = await read();
check('绿色按钮还原窗口大小', restored.w === resized.w && restored.h === resized.h, JSON.stringify(restored));

await page.locator('.mac-dot.min').click();
await page.waitForTimeout(200);
check('黄色按钮最小化并显示浮标', (await read()).minimized && (await page.locator('.preview-dock').count()) === 1);
await page.locator('.preview-dock').click();
await page.waitForTimeout(200);
check('点击浮标还原窗口', !(await read()).minimized);

const copyBtn = page.locator('.preview-window-actions button').first();
await copyBtn.click();
await page.waitForSelector('.preview-copy-toast', { timeout: 3000 });
const toastText = await page.locator('.preview-copy-toast').innerText();
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('复制路径成功有提示', toastText.includes('已复制') && clip.endsWith('sample.md'), toastText + ' / ' + clip);

await page.locator('.preview-window-restore').click();
await page.waitForTimeout(250);
check('右上角还原按钮关闭弹窗', (await page.locator('.preview-window').count()) === 0 && await page.locator('.preview-head').isVisible());

await page.locator('button[title="打开预览弹窗"]').click();
await page.waitForTimeout(250);
await page.locator('.mac-dot.close').click();
await page.waitForTimeout(250);
check('红色按钮关闭弹窗并回到侧栏', (await page.locator('.preview-window').count()) === 0 && await page.locator('.preview-head').isVisible());
check('关闭弹窗后预览内容仍在', await page.locator('.markdown-body h1').isVisible());

check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
