
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const BASE = 'http://127.0.0.1:8090';
const DIR = '/tmp/fd-bg-menu-e2e';
const checks = [];
const check = (name, ok, extra = '') => checks.push({ name, ok, extra });
const alphaOf = (color) => Number((color.match(/rgba?\([^)]*,\s*([\d.]+)\)$/) || [])[1] || 0);

fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR + '/sub', { recursive: true });
for (const n of ['a.txt', 'b.txt', 'c.txt']) fs.writeFileSync(DIR + '/' + n, n);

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
  const content = await page.locator('.content').boundingBox();
  const blankX = content.x + content.width - 30;
  const blankY = content.y + content.height - 20;

  // 多选右键
  await rows.nth(0).locator('.row-check').click();
  await rows.nth(1).locator('.row-check').click();
  await rows.nth(0).click({ button: 'right' });
  await page.waitForSelector('.menu.context-menu');
  const multi = (await page.locator('.menu.context-menu').innerText()).replace(/\n/g, ' | ');
  check('多选右键有复制剪切删除', ['复制', '剪切', '移到回收站', '永久删除'].every((t) => multi.includes(t)), multi);
  const menuGlass = await page.evaluate(() => ({
    menu: getComputedStyle(document.querySelector('.menu.context-menu')).backgroundColor,
    glass: getComputedStyle(document.documentElement).getPropertyValue('--glass-alpha').trim(),
  }));
  check('右键菜单不透明度高5%', Math.abs(alphaOf(menuGlass.menu) - Number(menuGlass.glass) - 0.05) < 0.015, JSON.stringify(menuGlass));
  await page.locator('.menu-scrim').click();

  // 空白右键
  await page.mouse.click(blankX, blankY, { button: 'right' });
  await page.waitForSelector('.menu.bg-menu');
  const bg = (await page.locator('.menu.bg-menu').innerText()).replace(/\n/g, ' | ');
  check('空白右键菜单完整', ['粘贴', '新建', '刷新', '排序方式', '分组依据', '查看', '属性'].every((t) => bg.includes(t)), bg);

  // 新建子菜单
  await page.locator('.bg-menu .submenu-trigger', { hasText: '新建' }).hover();
  await page.waitForTimeout(150);
  check('新建子菜单', await page.locator('.bg-menu .menu-sub', { hasText: '新建文件夹' }).isVisible());
  await page.locator('.menu-scrim').click();

  // 分组依据 -> 类型
  await page.mouse.click(blankX, blankY, { button: 'right' });
  await page.locator('.bg-menu .submenu-trigger', { hasText: '分组依据' }).hover();
  await page.locator('.bg-menu .menu-sub button', { hasText: '类型' }).click();
  await page.waitForTimeout(300);
  check('按类型分组', (await page.locator('.group-head').count()) >= 2, (await page.locator('.group-head').allInnerTexts()).join(' / '));

  // 查看 -> 网格
  await page.mouse.click(blankX, blankY, { button: 'right' });
  await page.locator('.bg-menu .submenu-trigger', { hasText: '查看' }).hover();
  await page.locator('.bg-menu .menu-sub button', { hasText: '网格' }).click();
  await page.waitForTimeout(300);
  check('查看切换网格', (await page.locator('.card').count()) >= 3, 'cards=' + await page.locator('.card').count());

  // 属性
  await page.mouse.click(blankX, blankY, { button: 'right' });
  await page.locator('.bg-menu button', { hasText: '属性' }).click();
  await page.waitForTimeout(700);
  const props = (await page.locator('.modal').innerText()).replace(/\n/g, ' | ');
  check('目录属性对话框', props.includes('包含') && props.includes('类型'), props.slice(0, 160));
  await page.locator('.modal button', { hasText: '关闭' }).click();

  check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  fs.rmSync(DIR, { recursive: true, force: true });
}

for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
