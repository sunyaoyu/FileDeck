
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const BASE = 'http://127.0.0.1:8090';
const DIR = '/tmp/fd-keyboard';
const checks = [];
const check = (name, ok, extra = '') => checks.push({ name, ok, extra });

fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(DIR + '/z.txt', 'z');
fs.writeFileSync(DIR + '/a.png', 'a');
fs.writeFileSync(DIR + '/m.pdf', 'm');
fs.writeFileSync(DIR + '/b.txt', 'b');

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => localStorage.setItem('fd-group', 'type'));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.name + ': ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const activeName = () => page.evaluate(() => document.querySelector('.row[data-active="true"] .col-name')?.textContent?.trim() || '');

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('input[type=password]', 'beijing2008');
  await page.click('button[type=submit]');
  await page.waitForSelector('.filelist, .empty', { timeout: 15000 });
  await page.goto(BASE + '/?path=' + encodeURIComponent(DIR), { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const order = await page.evaluate(() => [...document.querySelectorAll('.row .col-name')].map((e) => (e.textContent || '').replace(/[.…⋯]+$/, '').trim()));
  check('按分组后的顺序显示', JSON.stringify(order) === JSON.stringify(['a.png', 'm.pdf', 'b.txt', 'z.txt']), JSON.stringify(order));

  await page.locator('.row').first().hover();
  await page.waitForTimeout(150);
  const hoverGlass = await page.evaluate(() => ({
    row: getComputedStyle(document.querySelector('.row:hover')).backgroundColor,
    glass: getComputedStyle(document.documentElement).getPropertyValue('--glass-alpha').trim(),
  }));
  const alphaOf = (color) => Number((color.match(/rgba?\([^)]*,\s*([\d.]+)\)$/) || [])[1] || 0);
  check('文件悬停不透明度高5%', Math.abs(alphaOf(hoverGlass.row) - Number(hoverGlass.glass) - 0.05) < 0.015, JSON.stringify(hoverGlass));

  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(100);
  const first = await activeName();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(100);
  const second = await activeName();
  check('方向键按可见顺序向下选择', first.startsWith('a.png') && second.startsWith('m.pdf'), first + ' -> ' + second);

  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(100);
  const back = await activeName();
  check('方向键按可见顺序向上选择', back.startsWith('a.png'), back);
  const activeGlass = await page.evaluate(() => ({
    row: getComputedStyle(document.querySelector('.row.active')).backgroundColor,
    glass: getComputedStyle(document.documentElement).getPropertyValue('--glass-alpha').trim(),
  }));
  check('键盘选中行不透明度高5%', Math.abs(alphaOf(activeGlass.row) - Number(activeGlass.glass) - 0.05) < 0.015, JSON.stringify(activeGlass));
  check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  fs.rmSync(DIR, { recursive: true, force: true });
}

for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
