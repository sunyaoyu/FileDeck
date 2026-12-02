
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const DEEP = '/tmp/fd-f3/deep/a/b/c/d';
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

// 准备测试目录
await ctx.request.post('http://127.0.0.1:8090/api/delete', { data: { path: '/tmp/fd-f3' } }).catch(() => {});
await page.evaluate(async () => {
  const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  await post('/api/trash/purge', { all: true }).catch(() => {});
  await post('/api/create', { path: '/tmp/fd-f3', type: 'dir' });
  await post('/api/create', { path: '/tmp/fd-f3/src', type: 'dir' });
  await post('/api/create', { path: '/tmp/fd-f3/dst', type: 'dir' });
  await post('/api/create', { path: '/tmp/fd-f3/src/a.txt', type: 'file', content: 'aaa' });
  await post('/api/create', { path: '/tmp/fd-f3/src/b.txt', type: 'file', content: 'bbb' });
  for (const p of ['/tmp/fd-f3/deep', '/tmp/fd-f3/deep/a', '/tmp/fd-f3/deep/a/b', '/tmp/fd-f3/deep/a/b/c', '/tmp/fd-f3/deep/a/b/c/d']) {
    await post('/api/create', { path: p, type: 'dir' });
  }
  await post('/api/create', { path: '/tmp/fd-f3/table.csv', type: 'file', content: 'a,b\n1,2\n' });
});
const go = async (p) => {
  await page.keyboard.press('Control+l');
  await page.waitForSelector('.addr-input');
  await page.fill('.addr-input', p);
  await page.press('.addr-input', 'Enter');
  await page.waitForSelector('.row, .empty', { timeout: 10000 });
  await page.waitForTimeout(250);
};

// 复制粘贴
await go('/tmp/fd-f3/src');
await page.locator('.row', { hasText: 'a.txt' }).click({ button: 'right' });
await page.getByRole('button', { name: '复制', exact: true }).click();
await go('/tmp/fd-f3/dst');
await page.keyboard.press('Control+v');
await page.waitForSelector('.row:has-text("a.txt")', { timeout: 10000 });
check('复制 + 粘贴', await page.locator('.row', { hasText: 'a.txt' }).count() === 1);
await page.keyboard.press('Control+v');
await page.waitForSelector('.row:has-text("a (1).txt")', { timeout: 10000 });
check('同名粘贴自动重命名', await page.locator('.row', { hasText: 'a (1).txt' }).count() === 1);

// 剪切粘贴
await go('/tmp/fd-f3/src');
await page.locator('.row', { hasText: 'b.txt' }).click({ button: 'right' });
await page.getByRole('button', { name: '剪切', exact: true }).click();
await go('/tmp/fd-f3/dst');
await page.keyboard.press('Control+v');
await page.waitForSelector('.row:has-text("b.txt")', { timeout: 10000 });
const srcList = await page.evaluate(async () => (await (await fetch('/api/list?path=/tmp/fd-f3/src')).json()).entries.map(e => e.name));
check('剪切后源文件消失', !srcList.includes('b.txt'), JSON.stringify(srcList));

// 回收站
await page.locator('.row', { hasText: 'a.txt' }).click({ button: 'right' });
await page.getByRole('button', { name: '移到回收站' }).click();
await page.waitForTimeout(700);
check('移到回收站后列表消失', await page.locator('.row', { hasText: 'a.txt' }).count() === 0);
await page.getByTitle('回收站').click();
await page.waitForSelector('.trash-row');
check('回收站显示条目', (await page.locator('.trash-row').count()) >= 1);
const trashName = await page.locator('.trash-row').first().innerText();
check('回收站记录原路径', trashName.includes('/tmp/fd-f3/dst'), trashName.replace(/\n/g, ' | '));
await page.getByRole('button', { name: '还原', exact: true }).first().click();
await page.waitForTimeout(900);
check('从回收站还原', (await page.locator('.trash-row').count()) === 0);
await page.locator('.trash-sheet .icon-btn').click();
await page.waitForTimeout(500);
check('还原后文件回到列表', await page.locator('.row', { hasText: 'a.txt' }).count() === 1);

// 永久删除
await page.locator('.row', { hasText: 'a (1).txt' }).click({ button: 'right' });
await page.getByRole('button', { name: '永久删除' }).click();
await page.waitForSelector('.modal');
await page.locator('.danger-solid').click();
await page.waitForTimeout(700);
check('永久删除', await page.locator('.row', { hasText: 'a (1).txt' }).count() === 0);

// 地址栏
await page.keyboard.press('Control+l');
await page.waitForSelector('.addr-input');
check('Ctrl+L 打开地址栏', (await page.locator('.addr-input').inputValue()) === '/tmp/fd-f3/dst');
await page.fill('.addr-input', '/tmp/fd-f3/src');
await page.press('.addr-input', 'Enter');
await page.waitForFunction((p) => new URL(location.href).searchParams.get('path') === p, '/tmp/fd-f3/src', { timeout: 10000 });
check('地址栏跳转', (new URL(page.url()).searchParams.get('path')) === '/tmp/fd-f3/src');
await page.keyboard.press('Control+l');
await page.fill('.addr-input', '~');
await page.press('.addr-input', 'Enter');
await page.waitForFunction(() => new URL(location.href).searchParams.get('path') === '/home/sunyaoyu', { timeout: 10000 });
check('地址栏支持 ~', (new URL(page.url()).searchParams.get('path')) === '/home/sunyaoyu');

// 侧栏层级与宽度
await go(DEEP);
const levels = await page.evaluate(() => {
  const badges = [...document.querySelectorAll('.level-badge')];
  const colors = [0, 1, 2].map((l) => {
    const b = document.querySelector('.level-badge[data-level="' + l + '"]');
    return b ? getComputedStyle(b).color : '';
  });
  return {
    texts: badges.map(b => b.textContent),
    colors: [...new Set(colors)],
    count: badges.length,
  };
});
check('层级标记显示数字', levels.texts.includes('0') && levels.texts.includes('1') && levels.texts.includes('2'), levels.texts.join(','));
check('不同层级颜色不同', levels.colors.length >= 3, JSON.stringify(levels.colors));

const before = (await page.locator('.sidebar').boundingBox()).width;
const handle = await page.locator('.sidebar-resizer').boundingBox();
await page.mouse.move(handle.x + 3, handle.y + 200);
await page.mouse.down();
await page.mouse.move(handle.x + 83, handle.y + 200, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(300);
const after = (await page.locator('.sidebar').boundingBox()).width;
check('拖动调整侧栏宽度', Math.abs(after - before - 80) < 3, before + ' -> ' + after);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.sidebar');
check('侧栏宽度持久化', Math.abs((await page.locator('.sidebar').boundingBox()).width - after) < 2);

// 折叠全部
await page.locator('.tree-collapse').click();
await page.waitForTimeout(400);
check('一键折叠全部', (await page.locator('.tree-row').count()) === 1, 'rows=' + await page.locator('.tree-row').count());
await page.locator('.sidebar .tree-toggle').first().click();
await page.waitForTimeout(500);
check('折叠后可重新展开', (await page.locator('.tree-row').count()) > 1);

// CSV/TSV 配色
await go('/tmp/fd-f3');
const csvColor = await page.evaluate(() => {
  const row = document.querySelector('.row-name[data-color="xlsx"]');
  return row ? { color: getComputedStyle(row).color, attr: row.getAttribute('data-color') } : null;
});
check('CSV 使用表格配色', !!csvColor && csvColor.attr === 'xlsx', JSON.stringify(csvColor));

// 层级颜色自定义
await page.locator('.toolbar .icon-btn').last().click();
await page.waitForSelector('.settings-sheet');
const levelInput = page.locator('.color-row', { hasText: '0 级目录' }).locator('input[type=color]');
const beforeLv = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--lv-0').trim());
await levelInput.evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '#123456');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForTimeout(300);
const afterLv = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--lv-0').trim());
check('自定义层级颜色', afterLv !== beforeLv, beforeLv + ' -> ' + afterLv);
await page.getByRole('button', { name: '恢复默认层级配色' }).click();
await page.waitForTimeout(300);
const resetLv = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--lv-0').trim());
check('恢复默认层级配色', resetLv === beforeLv, resetLv);

check('无 JS 报错', errors.length === 0, errors.slice(0, 3).join(' | '));

await ctx.request.post('http://127.0.0.1:8090/api/delete', { data: { path: '/tmp/fd-f3' } }).catch(() => {});
await browser.close();