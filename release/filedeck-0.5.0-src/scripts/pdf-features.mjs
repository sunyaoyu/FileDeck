
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const BASE = 'http://127.0.0.1:8090';
const PDF_DIR = '/tmp/fd-samples';
const checks = [];
const check = (name, ok, extra = '') => checks.push({ name, ok, extra });
const alphaOf = (color) => Number((color.match(/rgba?\([^)]*,\s*([\d.]+)\)$/) || [])[1] || 0);

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.name + ': ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('input[type=password]', 'beijing2008');
await page.click('button[type=submit]');
await page.waitForSelector('.filelist, .empty', { timeout: 15000 });
await page.goto(BASE + '/?path=' + encodeURIComponent(PDF_DIR), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });
await page.locator('.row', { hasText: 'sample.pdf' }).first().click();
await page.waitForSelector('.pdf-page canvas', { timeout: 30000 });
await page.waitForSelector('.pdf-page .textLayer span', { timeout: 20000 });

const layer = await page.evaluate(() => {
  const layer = document.querySelector('.pdf-page .textLayer');
  const spans = layer ? [...layer.querySelectorAll('span')] : [];
  let selected = '';
  if (spans.length) {
    const r = document.createRange();
    r.setStartBefore(spans[0]);
    r.setEndAfter(spans[Math.min(spans.length - 1, 6)]);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    selected = s.toString();
  }
  return { layers: document.querySelectorAll('.pdf-page .textLayer').length, spans: spans.length, selected };
});
check('PDF 文字层存在', layer.layers > 0 && layer.spans > 0, 'spans=' + layer.spans);
check('PDF 文字可选中', layer.selected.trim().length > 0, layer.selected.slice(0, 40));

await page.keyboard.press('Control+C');
await page.waitForTimeout(200);
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('PDF 文字可复制到剪贴板', clip.trim().length > 0, clip.slice(0, 40));

const fsBtn = page.locator('.pdf-toolbar button[title="全屏"]:visible').first();
await fsBtn.click();
await page.waitForTimeout(400);
const fsState = await page.evaluate(() => ({
  native: !!document.fullscreenElement,
  faux: !!document.querySelector('.pdf-viewer.pdf-faux-fullscreen'),
  exitTitle: !!document.querySelector('.pdf-toolbar button[title="退出全屏"]'),
}));
check('PDF 可进入全屏', (fsState.native || fsState.faux) && fsState.exitTitle, JSON.stringify(fsState));

if (fsState.native) await page.evaluate(() => document.exitFullscreen().catch(() => {}));
else if (fsState.faux) await page.locator('.pdf-toolbar button[title="退出全屏"]:visible').first().click();
await page.waitForTimeout(300);
const exited = await page.evaluate(() => !document.fullscreenElement && !document.querySelector('.pdf-viewer.pdf-faux-fullscreen'));
check('PDF 可退出全屏', exited);

await page.locator('.pdf-toolbar button', { hasText: '目录' }).click();
await page.waitForSelector('.pdf-outline');
const pdfOutline = await page.evaluate(() => ({
  bg: getComputedStyle(document.querySelector('.pdf-outline')).backgroundColor,
  glass: getComputedStyle(document.documentElement).getPropertyValue('--glass-alpha').trim(),
  width: Math.round(document.querySelector('.pdf-outline').getBoundingClientRect().width),
}));
check('PDF 目录透明度低10%', Math.abs(alphaOf(pdfOutline.bg) - (Number(pdfOutline.glass) - 0.10)) < 0.015, JSON.stringify(pdfOutline));
const pdfResizer = await page.locator('.pdf-outline-resizer').boundingBox();
await page.mouse.move(pdfResizer.x + pdfResizer.width / 2, pdfResizer.y + 80);
await page.mouse.down();
await page.mouse.move(pdfResizer.x + pdfResizer.width / 2 + 45, pdfResizer.y + 80, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(250);
const pdfOutlineAfter = await page.locator('.pdf-outline').evaluate((el) => Math.round(el.getBoundingClientRect().width));
check('PDF 目录宽度可调', pdfOutlineAfter > pdfOutline.width, pdfOutline.width + ' -> ' + pdfOutlineAfter);
await page.locator('.pdf-toolbar button', { hasText: '目录' }).click();
check('PDF 目录可隐藏', await page.locator('.pdf-outline').count() === 0);

check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
