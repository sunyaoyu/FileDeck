
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const BASE = 'http://127.0.0.1:8090';
const DEEP = '/tmp/fd-layout-deep/l1/l2/l3/l4/l5/l6/l7/l8';
const checks = [];
const check = (name, ok, extra = '') => checks.push({ name, ok, extra });

fs.rmSync('/tmp/fd-layout-deep', { recursive: true, force: true });
fs.mkdirSync(DEEP, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.name + ': ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const state = () => page.evaluate(() => {
  const ws = document.querySelector('.workspace');
  const term = document.querySelector('.terminal-panel');
  const prev = document.querySelector('.preview-pane');
  return {
    terminal: ws.dataset.terminal,
    preview: ws.dataset.preview,
    grid: document.querySelector('.terminal-grid').className,
    termBox: term ? [Math.round(term.getBoundingClientRect().x), Math.round(term.getBoundingClientRect().width), Math.round(term.getBoundingClientRect().height)] : null,
    prevBox: prev ? [Math.round(prev.getBoundingClientRect().y), Math.round(prev.getBoundingClientRect().height)] : null,
    sidebar: getComputedStyle(document.querySelector('.sidebar')).display,
    settings: document.querySelector('.settings-sheet') ? 'open' : 'closed',
  };
});

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('input[type=password]', 'beijing2008');
  await page.click('button[type=submit]');
  await page.waitForSelector('.filelist, .empty', { timeout: 15000 });
  await page.goto(BASE + '/?path=' + encodeURIComponent('/tmp/fd-samples'), { waitUntil: 'networkidle' });
  await page.waitForSelector('.row', { timeout: 15000 });
  await page.locator('.row', { hasText: 'sample.md' }).first().click();
  await page.waitForSelector('.markdown-body h1');
  await page.keyboard.press('Control+`');
  await page.waitForSelector('.terminal-panel');
  await page.waitForTimeout(500);

  await page.locator('.topbar button[title="设置"]').click();
  await page.waitForSelector('.settings-sheet');
  await page.locator('.settings-sheet button', { hasText: '打开布局方案' }).click();
  await page.waitForSelector('.layout-dialog');
  check('设置中打开窗口布局弹窗', (await page.locator('.layout-card').count()) >= 6);
  const layoutGlass = await page.evaluate(() => ({
    modal: getComputedStyle(document.querySelector('.layout-dialog')).backgroundColor,
    card: getComputedStyle(document.querySelector('.layout-card')).backgroundColor,
    select: getComputedStyle(document.querySelector('.layout-select-btn')).backgroundColor,
    summary: getComputedStyle(document.querySelector('.layout-preview-line')).backgroundColor,
  }));
  const alphaOf = (color) => Number((color.match(/rgba?\([^)]*,\s*([\d.]+)\)$/) || [])[1] || 0);
  const modalAlpha = alphaOf(layoutGlass.modal);
  const surfacesSame = [layoutGlass.card, layoutGlass.select, layoutGlass.summary]
    .every((color) => Math.abs(alphaOf(color) - modalAlpha) < 0.01);
  check('布局内容透明度与系统一致', surfacesSame, JSON.stringify(layoutGlass));

  await page.locator('.layout-card', { hasText: '终端/预览互换' }).click();
  await page.waitForTimeout(150);
  const activeName = await page.evaluate(() => {
    const el = document.querySelector('.layout-card.active .layout-card-text b');
    const probe = document.createElement('span');
    probe.style.color = 'var(--accent-strong)';
    document.body.appendChild(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    return { color: el ? getComputedStyle(el).color : '', accent };
  });
  check('选中方案名称使用主题色', activeName.color === activeName.accent, JSON.stringify(activeName));
  await page.locator('.layout-dialog button', { hasText: '应用布局' }).click();
  await page.waitForTimeout(500);
  let s = await state();
  check('终端/预览互换布局', s.terminal === 'right' && s.preview === 'bottom' && s.grid.includes('column') && s.settings === 'closed', JSON.stringify(s));

  const termBefore = s.termBox[1];
  const ts = await page.locator('.ws-term-splitter').boundingBox();
  await page.mouse.move(ts.x + ts.width / 2, ts.y + 200);
  await page.mouse.down();
  await page.mouse.move(ts.x + ts.width / 2 - 80, ts.y + 200, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  s = await state();
  check('右侧终端可拖动调宽', s.termBox[1] > termBefore && Number(await page.evaluate(() => localStorage.getItem('fd-term-side-w'))) > 490, JSON.stringify(s));

  const previewBefore = s.prevBox[1];
  const ps = await page.locator('.ws-preview-splitter').boundingBox();
  await page.mouse.move(ps.x + 320, ps.y + ps.height / 2);
  await page.mouse.down();
  await page.mouse.move(ps.x + 320, ps.y + ps.height / 2 - 50, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  s = await state();
  check('底部预览可拖动调高', s.prevBox[1] > previewBefore && Number(await page.evaluate(() => localStorage.getItem('fd-preview-bottom-h'))) > 306, JSON.stringify(s));

  await page.locator('.terminal-panel button[title*="拆分方向"]').click();
  await page.waitForTimeout(300);
  s = await state();
  const saved = await page.evaluate(() => localStorage.getItem('fd-layout') || '');
  check('终端拆分方向可切换', !s.grid.includes('column') && saved.includes('"termSplit":"row"'), JSON.stringify(s));

  // 层级颜色循环
  await page.goto(BASE + '/?path=' + encodeURIComponent(DEEP), { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  const badges = await page.evaluate(() => [...document.querySelectorAll('.level-badge')].map((el) => ({ depth: el.textContent, level: el.dataset.level, color: getComputedStyle(el).color })));
  const d0 = badges.find((b) => b.depth === '0');
  const d8 = badges.find((b) => b.depth === '8');
  check('层级颜色 8 级循环回 0 级', !!d0 && !!d8 && d0.color === d8.color && d8.level === '0', JSON.stringify({ d0, d8 }));

  // 自定义布局
  await page.goto(BASE + '/?path=' + encodeURIComponent('/tmp/fd-samples'), { waitUntil: 'networkidle' });
  await page.waitForSelector('.row');
  await page.locator('.row', { hasText: 'sample.md' }).first().click();
  await page.waitForSelector('.markdown-body h1');
  await page.locator('.topbar button[title="设置"]').click();
  await page.locator('.settings-sheet button', { hasText: '打开布局方案' }).click();
  await page.waitForSelector('.layout-dialog');
  const layoutSelects = page.locator('.layout-custom .layout-select-btn');
  await layoutSelects.nth(0).click();
  await page.waitForSelector('.layout-select-menu');
  const menuGlass = await page.evaluate(() => ({
    menu: getComputedStyle(document.querySelector('.layout-select-menu')).backgroundColor,
    modal: getComputedStyle(document.querySelector('.layout-dialog')).backgroundColor,
  }));
  check('布局下拉菜单不透明度高10%', Math.abs(alphaOf(menuGlass.menu) - alphaOf(menuGlass.modal) - 0.10) < 0.015, JSON.stringify(menuGlass));
  await page.locator('.layout-select-menu button', { hasText: '隐藏' }).click();
  await layoutSelects.nth(1).click();
  await page.locator('.layout-select-menu button', { hasText: '右侧全高' }).click();
  await layoutSelects.nth(2).click();
  await page.locator('.layout-select-menu button', { hasText: '隐藏' }).click();
  await page.locator('.layout-dialog button', { hasText: '应用布局' }).click();
  await page.waitForTimeout(500);
  s = await state();
  check('自定义布局保存并生效', s.terminal === 'right' && s.preview === 'hidden' && s.sidebar === 'none' && s.settings === 'closed', JSON.stringify(s));
  check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
  fs.rmSync('/tmp/fd-layout-deep', { recursive: true, force: true });
}

for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
