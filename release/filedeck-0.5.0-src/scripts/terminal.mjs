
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
await page.keyboard.press('Control+`');
await page.waitForSelector('.terminal-panel', { timeout: 15000 });
await page.waitForTimeout(600);
await page.locator('.xterm-helper-textarea').click();
await page.keyboard.type('echo FD_TERM_HOTKEY');
await page.keyboard.press('Enter');
await page.waitForTimeout(450);
await page.evaluate(() => navigator.clipboard.writeText(''));
const termBox = await page.locator('.xterm-screen').boundingBox();
await page.mouse.move(termBox.x + 4, termBox.y + 16);
await page.mouse.down();
await page.mouse.move(termBox.x + 320, termBox.y + 16, { steps: 8 });
await page.mouse.up();
await page.keyboard.press('Control+C');
await page.waitForTimeout(200);
const copiedTerm = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('终端 Ctrl+C 复制选中文字', copiedTerm.includes('FD_TERM_HOTKEY'), copiedTerm.slice(0, 50));
await page.evaluate(() => navigator.clipboard.writeText('echo FD_TERM_PASTE'));
await page.locator('.xterm-helper-textarea').click();
await page.keyboard.press('Control+V');
await page.waitForTimeout(250);
await page.keyboard.press('Enter');
await page.waitForTimeout(350);
await page.locator('.terminal-panel button', { hasText: '复制文本' }).click();
await page.waitForSelector('.term-copy-modal');
const pastedTerm = await page.locator('.term-copy-text').inputValue();
check('终端 Ctrl+V 粘贴剪贴板', pastedTerm.includes('FD_TERM_PASTE'), pastedTerm.slice(-80));
await page.locator('.term-copy-modal button', { hasText: '关闭' }).click();
const read = () => page.evaluate(() => Math.round(document.querySelector('.terminal-panel').getBoundingClientRect().height));
const paneInfo = () => page.evaluate(() => ({
  panes: document.querySelectorAll('.terminal-pane').length,
  tabs: [...document.querySelectorAll('.terminal-pane')].map((p) => p.querySelectorAll('.terminal-tab').length),
  active: [...document.querySelectorAll('.terminal-pane')].map((p) => p.querySelectorAll('.terminal-tab.active').length),
}));
check('终端可以打开', await page.locator('.terminal-panel').isVisible());
const autoTransparency = await page.evaluate(() => ({
  terminal: getComputedStyle(document.querySelector('.terminal-panel')).backgroundColor,
  main: getComputedStyle(document.querySelector('.main')).backgroundColor,
  mode: localStorage.getItem('fd-term-theme'),
}));
check('跟随应用终端透明度与文件窗口一致', autoTransparency.terminal === autoTransparency.main, JSON.stringify(autoTransparency));
const initial = await read();

const split = page.locator('.term-split .term-select-btn');
await split.click();
await page.locator('.term-select-menu button', { hasText: '2' }).click();
await page.waitForTimeout(700);
let info = await paneInfo();
check('横向拆分为 2 个窗格', info.panes === 2 && info.tabs.every((n) => n === 1), JSON.stringify(info));

const widths = () => page.evaluate(() => [...document.querySelectorAll('.terminal-pane')].map((p) => Math.round(p.getBoundingClientRect().width)));
const beforeWidths = await widths();
const splitter = await page.locator('.terminal-splitter').first().boundingBox();
await page.mouse.move(splitter.x + splitter.width / 2, splitter.y + 80);
await page.mouse.down();
await page.mouse.move(splitter.x + splitter.width / 2 + 90, splitter.y + 80, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(250);
const afterWidths = await widths();
check('拆分窗格可拖动调宽', afterWidths[0] > beforeWidths[0] && afterWidths[1] < beforeWidths[1], beforeWidths + ' -> ' + afterWidths);

await page.locator('.terminal-pane').first().locator('.terminal-tab-add').click();
await page.waitForTimeout(350);
info = await paneInfo();
check('每个窗格支持添加标签页', info.tabs[0] === 2 && info.tabs[1] === 1 && info.active.every((n) => n === 1), JSON.stringify(info));
await split.click();
await page.locator('.term-select-menu button', { hasText: '4' }).click();
await page.waitForTimeout(700);
info = await paneInfo();
check('横向拆分为 4 个窗格', info.panes === 4 && info.tabs.length === 4, JSON.stringify(info));

const sizes = () => page.evaluate(() => [...document.querySelectorAll('.terminal-pane')].map((p) => {
  const r = p.getBoundingClientRect();
  return [Math.round(r.width), Math.round(r.height)];
}));
const firstSplitter = await page.locator('.terminal-splitter').first().boundingBox();
await page.mouse.move(firstSplitter.x + firstSplitter.width / 2, firstSplitter.y + 80);
await page.mouse.down();
await page.mouse.move(firstSplitter.x + firstSplitter.width / 2 + 160, firstSplitter.y + 80, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(250);
await page.locator('.terminal-panel button[title*="拆分方向"]').click();
await page.waitForTimeout(500);
const verticalSizes = await sizes();
const heights = verticalSizes.map((s) => s[1]);
check('切换拆分方向后均匀分配', heights.every((h) => h > 0) && Math.max(...heights) - Math.min(...heights) <= 2, JSON.stringify(verticalSizes));
await page.locator('.terminal-panel button[title*="拆分方向"]').click();
await page.waitForTimeout(500);

await page.locator('.terminal-panel button[title="最大化终端"]').click();
await page.waitForTimeout(300);
const maxed = await read();
check('最大化到手动拖动上限', Math.abs(maxed - Math.round(900 * 0.78)) <= 1, maxed + 'px');
await page.locator('.terminal-panel button[title="还原终端高度"]').click();
await page.waitForTimeout(300);
const restored = await read();
check('还原终端原高度', Math.abs(restored - initial) <= 1, initial + ' -> ' + restored);
await page.locator('.terminal-pane').last().locator('.terminal-pane-close').click();
await page.waitForTimeout(400);
info = await paneInfo();
check('关闭窗格', info.panes === 3, JSON.stringify(info));

await page.locator('.terminal-panel button[title="终端配色"]').click();
await page.waitForSelector('.term-theme-modal');
const autoLock = await page.evaluate(() => ({
  colors: document.querySelectorAll('.term-theme-color input:disabled').length,
  ranges: document.querySelectorAll('.term-theme-range input:disabled').length,
  note: !!document.querySelector('.term-theme-auto-note'),
  modal: getComputedStyle(document.querySelector('.term-theme-modal')).backgroundColor,
  tab: getComputedStyle(document.querySelector('.terminal-tab.active')).backgroundColor,
}));
check('跟随应用锁定自定义', autoLock.colors >= 10 && autoLock.ranges === 2 && autoLock.note, JSON.stringify(autoLock));
check('配色弹窗磨砂跟随系统', autoLock.modal === autoLock.tab, autoLock.modal + ' / ' + autoLock.tab);
const presetSel = page.locator('.term-theme-preset-select');
await presetSel.click();
await page.waitForSelector('.term-select-menu');
const themes = await page.locator('.term-select-menu button').allInnerTexts();
check('预置配色主题可选', themes.length >= 10, themes.length + ' 个主题');
const menuGlass = await page.evaluate(() => ({
  menu: getComputedStyle(document.querySelector('.term-select-menu')).backgroundColor,
  modal: getComputedStyle(document.querySelector('.term-theme-modal')).backgroundColor,
}));
const alphaOf = (color) => Number((color.match(/rgba?\([^)]*,\s*([\d.]+)\)$/) || [])[1] || 0);
check('配色下拉不透明度高10%', Math.abs((alphaOf(menuGlass.menu) - alphaOf(menuGlass.modal)) - 0.10) < 0.015, menuGlass.menu + ' / ' + menuGlass.modal);
const themeMenu = page.locator('.term-select-menu');
const themeMenuBox = await themeMenu.boundingBox();
await page.mouse.move(themeMenuBox.x + themeMenuBox.width / 2, themeMenuBox.y + 50);
await page.mouse.wheel(0, 400);
await page.waitForTimeout(200);
check('配色下拉滚轮不关闭', await themeMenu.isVisible());
await page.locator('.term-select-menu button', { hasText: 'Dracula' }).click();
await page.locator('.term-theme-modal button', { hasText: '保存并应用' }).click();
await page.waitForTimeout(250);
check('切换终端配色主题', await page.evaluate(() => localStorage.getItem('fd-term-theme')) === 'dracula');
await page.locator('.terminal-panel button[title="终端配色"]').click();
await page.waitForSelector('.term-theme-modal');
await page.locator('.term-theme-color input[type=color]').first().evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '#112233');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.locator('.term-theme-range input[type=range]').first().evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '55');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.locator('.term-theme-modal button', { hasText: '保存并应用' }).click();
await page.waitForTimeout(300);
const custom = await page.evaluate(() => localStorage.getItem('fd-term-custom') || '');
check('自定义配色和透明度可保存', custom.includes('#112233') && custom.includes('"opacity":45') && await page.evaluate(() => localStorage.getItem('fd-term-theme')) === 'custom', custom.slice(0, 90));
await page.locator('.terminal-panel button[title="终端配色"]').click();
await page.waitForSelector('.term-theme-modal');
await page.locator('.term-theme-modal button', { hasText: '设为默认' }).click();
const defaultTheme = await page.evaluate(() => {
  try { return JSON.parse(localStorage.getItem('fd-term-default') || 'null'); } catch { return null; }
});
check('设为默认保存当前配色', defaultTheme?.id === 'custom' && defaultTheme?.custom?.background === '#112233' && defaultTheme?.custom?.opacity === 45, JSON.stringify(defaultTheme));
await page.locator('.term-theme-modal button', { hasText: '取消' }).click();
await page.locator('.terminal-panel button', { hasText: '复制文本' }).click();
await page.waitForSelector('.term-copy-modal');
const termCopy = await page.evaluate(() => ({
  tag: document.querySelector('.term-copy-text')?.tagName,
  length: (document.querySelector('.term-copy-text')?.value || '').length,
  selectable: getComputedStyle(document.querySelector('.term-copy-text')).userSelect,
}));
check('终端文本可选择复制', termCopy.tag === 'TEXTAREA' && termCopy.length > 0 && termCopy.selectable !== 'none', JSON.stringify(termCopy));
await page.locator('.term-copy-modal button', { hasText: '关闭' }).click();
check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);
