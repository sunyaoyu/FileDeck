
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const check = (n, ok, x='') => console.log((ok?'PASS ':'FAIL ')+n+(x?' ['+x+']':''));

await page.goto('http://127.0.0.1:8090', { waitUntil: 'networkidle' });
await page.fill('input[type=password]', 'beijing2008');
await page.click('button[type=submit]');
await page.waitForSelector('.row');

// 准备空目录
await ctx.request.post('http://127.0.0.1:8090/api/delete', { data: { path: '/tmp/fd-ui-test' } }).catch(() => {});
await page.evaluate(async () => {
  await fetch('/api/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: '/tmp/fd-ui-test', type: 'dir' }) });
});
await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/tmp/fd-ui-test'), { waitUntil: 'networkidle' });
await page.waitForSelector('.empty, .row');

// 新建文件夹
await page.locator('.menu-wrap .icon-btn').click();
await page.getByRole('button', { name: '新建文件夹', exact: true }).click();
await page.fill('.modal-form input', 'docs');
await page.click('.modal-form .btn.primary');
await page.waitForFunction(() => {
  const c = document.querySelector('.crumb-btn.active');
  return c && c.textContent === 'docs';
}, { timeout: 8000 });
check('新建文件夹并进入', (await page.locator('.crumb-btn').last().innerText()) === 'docs');

// 新建文件
await page.locator('.menu-wrap .icon-btn').click();
await page.getByRole('button', { name: '新建文件', exact: true }).click();
await page.fill('.modal-form input', 'note.md');
await page.click('.modal-form .btn.primary');
await page.waitForSelector('.preview-name', { timeout: 5000 });
check('新建文件并预览', (await page.locator('.preview-name').innerText()) === 'note.md');

// 上传
await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/tmp/fd-ui-test/docs'), { waitUntil: 'networkidle' });
await page.setInputFiles('.main input[type=file]', '/tmp/fd-samples/sample.png');
await page.waitForSelector('.toast', { timeout: 15000 });
await page.waitForFunction(() => document.querySelector('.toast .toast-meta.ok'), { timeout: 20000 });
await page.waitForTimeout(400);
check('上传图片出现在列表', await page.locator('.row', { hasText: 'sample.png' }).count() === 1);
const colorImage = await page.evaluate(() => getComputedStyle(document.querySelector('.row-name[data-color="image"]')).color);
check('图片文件名着色', colorImage !== 'rgb(232, 236, 243)' && colorImage !== 'rgb(154, 165, 182)', colorImage);

// 删除文件（右键菜单）
await page.locator('.row', { hasText: 'sample.png' }).click({ button: 'right' });
await page.waitForSelector('.context-menu');
await page.getByRole('button', { name: '删除' }).click();
await page.waitForSelector('.modal');
await page.click('.danger-solid');
await page.waitForTimeout(600);
check('右键删除文件', await page.locator('.row', { hasText: 'sample.png' }).count() === 0);

// 返回上级删除文件夹
await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/tmp/fd-ui-test'), { waitUntil: 'networkidle' });
await page.locator('.row', { hasText: 'docs' }).click({ button: 'right' });
await page.getByRole('button', { name: '删除' }).click();
await page.click('.danger-solid');
await page.waitForTimeout(600);
check('递归删除文件夹', await page.locator('.row', { hasText: 'docs' }).count() === 0);

// 颜色区分
await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/tmp/fd-samples'), { waitUntil: 'networkidle' });
const colors = await page.evaluate(() => {
  const q = (k) => getComputedStyle(document.querySelector('.row-name[data-color="' + k + '"]')).color;
  return { pdf: q('pdf'), docx: q('docx'), image: q('image'), code: q('code'), markdown: q('markdown') };
});
const uniq = new Set(Object.values(colors));
check('不同类型文件名颜色不同', uniq.size === 5, JSON.stringify(colors));

// 关闭着色
await page.locator('.toolbar .icon-btn').last().click();
await page.locator('.toggle-row input').click();
await page.waitForTimeout(300);
const offColor = await page.evaluate(() => getComputedStyle(document.querySelector('.row-name[data-color="pdf"]')).color);
check('关闭着色恢复默认', offColor === 'rgb(232, 236, 243)', offColor);
await page.locator('.toggle-row input').click();
await page.waitForTimeout(200);

// 文件名配色重置
await page.locator('.color-row input[type=color]').first().evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '#123456');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForTimeout(200);
const custom = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fn-dir').trim());
check('自定义文件名颜色', custom !== '' && custom !== '#a5b4fc', custom);
await page.getByRole('button', { name: '一键恢复默认 CNS 配色' }).click();
await page.waitForTimeout(200);
const reset = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fn-dir').trim());
check('一键恢复默认配色', reset.toLowerCase() === '#a5b4fc', reset);

// 字体
await page.locator('.field-row select').nth(0).selectOption('monaco');
await page.locator('.field-row select').nth(1).selectOption('song');
await page.locator('.field-row select').nth(2).selectOption('700');
await page.waitForTimeout(300);
const fonts = await page.evaluate(() => ({
  sans: getComputedStyle(document.documentElement).getPropertyValue('--sans'),
  weight: getComputedStyle(document.body).fontWeight,
}));
check('Monaco 英文字体', fonts.sans.includes('Monaco'), fonts.sans.slice(0, 50));
check('中文宋体', fonts.sans.includes('Songti') || fonts.sans.includes('UMing'), fonts.sans.slice(0, 90));
check('字重加粗', fonts.weight === '700', fonts.weight);

// 背景 + 100% 透明度
await page.setInputFiles('.settings-sheet input[type=file]', '/tmp/fd-samples/sample.png');
await page.waitForSelector('.bg-preview img', { timeout: 20000 });
await page.evaluate(() => {
  const el = document.querySelectorAll('.settings-sheet .range-row input[type=range]')[1];
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '100');
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(400);
const glass = await page.evaluate(() => ({
  alpha: getComputedStyle(document.documentElement).getPropertyValue('--glass-alpha').trim(),
  blur: getComputedStyle(document.documentElement).getPropertyValue('--glass-blur').trim(),
  has: document.documentElement.classList.contains('has-bg'),
}));
check('背景 100% 时玻璃更透明', Number(glass.alpha) <= 0.47 && parseFloat(glass.blur) <= 1, JSON.stringify(glass));
await page.getByRole('button', { name: '移除' }).click();
await page.waitForTimeout(400);
check('移除背景', !(await page.evaluate(() => document.documentElement.classList.contains('has-bg'))));

check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

// 清理
await ctx.request.post('http://127.0.0.1:8090/api/delete', { data: { path: '/tmp/fd-ui-test' } }).catch(() => {});
await browser.close();