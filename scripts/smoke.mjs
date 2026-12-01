
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const cached = process.env.HOME + '/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const exe = fs.existsSync(cached) ? cached : '/usr/bin/google-chrome';
const shots = '/tmp/shots2';
fs.mkdirSync(shots, { recursive: true });
const checks = [];
const check = (name, ok, extra = '') => { checks.push({ name, ok, extra }); };
const alphaOf = (color) => Number((color.match(/rgba?\([^)]*,\s*([\d.]+)\)$/) || [])[1] || 0);

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

await page.goto('http://127.0.0.1:8090', { waitUntil: 'networkidle' });
check('登录页出现', await page.locator('.login-card').isVisible());
await page.screenshot({ path: shots + '/01-login.png' });

await page.fill('input[type=password]', 'beijing2008');
await page.click('button[type=submit]');
await page.waitForSelector('.filelist, .empty', { timeout: 15000 });
check('登录成功进入文件列表', await page.locator('.topbar').isVisible());

await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/tmp/fd-samples'), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });
const rows = await page.locator('.row').count();
check('样本目录列出文件', rows >= 20, 'rows=' + rows);
const noHScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
check('桌面无横向溢出', noHScroll);
const sideBox = await page.locator('.sidebar').boundingBox();
check('侧边栏宽度约 258', !!sideBox && Math.abs(sideBox.width - 258) < 2, JSON.stringify(sideBox));
await page.screenshot({ path: shots + '/02-list.png' });

await page.locator('.row', { hasText: 'sample.md' }).first().click();
await page.waitForSelector('.markdown-body h1', { timeout: 15000 });
check('Markdown 标题渲染', (await page.locator('.markdown-body h1').innerText()).includes('FileDeck'));
check('Markdown 表格渲染', await page.locator('.markdown-body table').isVisible());
check('Markdown 代码块渲染', await page.locator('.markdown-body pre code').isVisible());
const mdImg = await page.locator('.markdown-body img').count();
check('Markdown 无图（样本无图）', mdImg === 0, 'imgs=' + mdImg);
const mdPara = page.locator('.markdown-body p').first();
await mdPara.selectText();
await page.keyboard.press('Control+c');
await page.waitForTimeout(200);
const copiedText = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
const copyFlash = await page.evaluate(() => document.querySelector('.status-flash')?.textContent || '');
check('预览文字可复制', copiedText.includes('这是一段 Markdown') && !copyFlash.includes('已复制'), JSON.stringify({ copiedText: copiedText.slice(0, 30), copyFlash }));
await page.evaluate(() => window.getSelection()?.removeAllRanges());
await page.locator('.preview-subbar button', { hasText: '大纲' }).click();
await page.waitForSelector('.md-outline');
const outlineItems = await page.locator('.md-outline nav button').allInnerTexts();
check('Markdown 大纲显示', outlineItems.length >= 2 && outlineItems.some((t) => t.includes('列表')), outlineItems.join(' / '));
const mdOutlineGlass = await page.evaluate(() => ({
  outline: getComputedStyle(document.querySelector('.md-outline')).backgroundColor,
  glass: getComputedStyle(document.documentElement).getPropertyValue('--glass-alpha').trim(),
}));
check('Markdown 大纲透明度低10%', Math.abs(alphaOf(mdOutlineGlass.outline) - (Number(mdOutlineGlass.glass) - 0.10)) < 0.015, JSON.stringify(mdOutlineGlass));
const outlineBefore = await page.locator('.md-outline').evaluate((el) => Math.round(el.getBoundingClientRect().width));
const outlineBox = await page.locator('.md-outline-resizer').boundingBox();
await page.mouse.move(outlineBox.x + outlineBox.width / 2, outlineBox.y + 80);
await page.mouse.down();
await page.mouse.move(outlineBox.x + outlineBox.width / 2 + 45, outlineBox.y + 80, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(200);
const outlineAfter = await page.locator('.md-outline').evaluate((el) => Math.round(el.getBoundingClientRect().width));
const outlineSaved = await page.evaluate(() => Number(localStorage.getItem('fd-md-outline-w')));
check('Markdown 大纲宽度可调', outlineAfter > outlineBefore && outlineSaved > outlineBefore, outlineBefore + ' -> ' + outlineAfter);
await page.locator('.md-outline nav button').first().click();
check('Markdown 大纲可跳转', await page.locator('.md-outline nav button.active').count() === 1);
await page.locator('.preview-subbar button', { hasText: '大纲' }).click();
await page.waitForTimeout(150);
await page.screenshot({ path: shots + '/03-markdown.png' });

await page.locator('.row', { hasText: 'sample.csv' }).first().click();
await page.waitForSelector('.sheet-table', { timeout: 20000 });
const cells = await page.locator('.sheet-table tbody tr').count();
check('CSV 表格行数 >= 4', cells >= 4, 'rows=' + cells);
await page.screenshot({ path: shots + '/04-sheet.png' });

await page.locator('.row', { hasText: 'sample.png' }).first().click();
await page.waitForSelector('.image-stage img', { timeout: 15000 });
const dims = await page.evaluate(() => {
  const img = document.querySelector('.image-stage img');
  return img ? { w: img.naturalWidth, h: img.naturalHeight, shown: img.getBoundingClientRect().width } : null;
});
check('图片加载成功', !!dims && dims.w > 0, JSON.stringify(dims));
await page.screenshot({ path: shots + '/05-image.png' });

await page.locator('.row', { hasText: 'sample.docx' }).first().click();
await page.waitForSelector('.docx-host .docx-wrapper', { timeout: 25000 }).catch(() => {});
const docxPages = await page.locator('.docx-host section.docx').count();
check('DOCX 渲染页面', docxPages >= 1, 'pages=' + docxPages);
await page.screenshot({ path: shots + '/06-docx.png' });

await page.locator('.row', { hasText: 'sample.py' }).first().click();
await page.waitForSelector('.code-block code', { timeout: 15000 });
const kw = await page.locator('.code-block .hljs-keyword').count();
check('代码高亮生效', kw > 0, 'keywords=' + kw);
await page.screenshot({ path: shots + '/07-code.png' });

await page.locator('.row', { hasText: 'report.Rmd' }).first().click();
await page.waitForSelector('.rmd-front', { timeout: 20000 });
check('Rmd 文档头解析', (await page.locator('.rmd-front-row').count()) >= 3);
check('Rmd 代码块高亮', (await page.locator('.code-chunk .hljs-literal, .code-chunk .hljs-operator').count()) > 0);
await page.screenshot({ path: shots + '/09a-rmd.png' });

await page.locator('.row', { hasText: 'notebook.ipynb' }).first().click();
await page.waitForSelector('.nb-cell', { timeout: 20000 });
await page.waitForTimeout(500);
check('Notebook 单元渲染', (await page.locator('.nb-cell').count()) === 5);
check('Notebook 表格与错误输出', await page.locator('.nb-output table').isVisible() && await page.locator('.nb-output.nb-error').isVisible());
await page.screenshot({ path: shots + '/09b-notebook.png' });

await page.locator('.row', { hasText: 'sample.zip' }).first().click();
await page.waitForSelector('.archive-row', { timeout: 15000 });
check('压缩包目录列出', (await page.locator('.archive-row').count()) >= 3);
await page.screenshot({ path: shots + '/08-archive.png' });

await page.locator('.row', { hasText: 'sample.pdf' }).first().click();
await page.waitForSelector('.pdf-page canvas', { timeout: 30000 });
check('PDF 阅读器渲染', await page.locator('.pdf-page canvas').first().isVisible());
await page.screenshot({ path: shots + '/09-pdf.png' });

// grid
await page.locator('.toolbar .icon-btn').first().click();
await page.waitForTimeout(600);
check('网格视图卡片', (await page.locator('.card').count()) === rows, 'cards=' + (await page.locator('.card').count()));
await page.screenshot({ path: shots + '/10-grid.png' });
await page.locator('.toolbar .icon-btn').first().click();

// settings
await page.locator('.toolbar .icon-btn').last().click();
await page.waitForSelector('.settings-sheet', { timeout: 5000 });
check('设置面板', await page.locator('.settings-sheet').isVisible());
await page.locator('.swatch').nth(2).click();
await page.waitForTimeout(250);
const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
check('切换 Science 配色', accent.toLowerCase() === '#8b9cff', accent);
await page.screenshot({ path: shots + '/11a-settings.png' });
await page.locator('.settings-head .icon-btn').click();
await page.waitForTimeout(300);

// hidden files
await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/home/sunyaoyu'), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });
const visibleRows = await page.locator('.row').count();
await page.locator('.toolbar .icon-btn').nth(3).click();
await page.waitForTimeout(300);
const allRows = await page.locator('.row').count();
check('隐藏文件开关生效', allRows > visibleRows, visibleRows + ' -> ' + allRows);
await page.locator('.toolbar .icon-btn').nth(3).click();
await page.waitForTimeout(200);

// theme
await page.locator('.toolbar .icon-btn').nth(4).click();
await page.waitForTimeout(300);
const theme = await page.evaluate(() => document.documentElement.dataset.theme);
check('主题切换为浅色', theme === 'light', theme);
await page.screenshot({ path: shots + '/11-light.png' });
await page.locator('.toolbar .icon-btn').nth(4).click();
await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/tmp/fd-samples'), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });
await page.locator('.row', { hasText: 'sample.py' }).first().click();
await page.waitForSelector('.code-block code', { timeout: 15000 });

// info panel
await page.locator('.preview-actions .icon-btn').nth(3).click();
await page.waitForSelector('.info-panel .meta-grid', { timeout: 5000 }).catch(() => {});
check('文件信息面板', await page.locator('.info-panel').isVisible());

// mobile
await page.setViewportSize({ width: 390, height: 844 });
await page.evaluate(() => localStorage.setItem('fd-view', 'list'));
await page.goto('http://127.0.0.1:8090/?path=' + encodeURIComponent('/tmp/fd-samples'), { waitUntil: 'networkidle' });
await page.waitForSelector('.row', { timeout: 15000 });
const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
check('移动端无横向溢出', mobileOverflow);
const sideHidden = await page.evaluate(() => {
  const el = document.querySelector('.sidebar');
  return el ? el.getBoundingClientRect().right <= 1 : false;
});
check('移动端侧边栏默认收起', sideHidden);
await page.screenshot({ path: shots + '/12-mobile-list.png' });

await page.locator('.topbar .mobile-only').click();
await page.waitForTimeout(400);
check('移动端抽屉打开', await page.locator('.sidebar.open').isVisible());
await page.screenshot({ path: shots + '/13-mobile-drawer.png' });
await page.locator('.scrim').click({ position: { x: 350, y: 400 } });
await page.waitForTimeout(400);

await page.locator('.row', { hasText: 'sample.md' }).first().click();
await page.waitForSelector('.markdown-body h1', { timeout: 15000 });
const paneOpen = await page.evaluate(() => {
  const el = document.querySelector('.preview-pane');
  return el ? el.getBoundingClientRect().left < 2 && el.getBoundingClientRect().width > 300 : false;
});
check('移动端预览全屏打开', paneOpen);
await page.screenshot({ path: shots + '/14-mobile-preview.png' });
await page.locator('.preview-head .mobile-only').click();
await page.waitForTimeout(400);
check('移动端预览可关闭', await page.locator('.preview-pane').count() === 0);

check('无 JS 报错', errors.length === 0, errors.slice(0, 5).join(' | '));

await browser.close();
for (const c of checks) console.log((c.ok ? 'PASS ' : 'FAIL ') + c.name + (c.extra ? '  [' + c.extra + ']' : ''));
const failed = checks.filter((c) => !c.ok).length;
console.log('\n' + (checks.length - failed) + '/' + checks.length + ' passed');
process.exit(failed ? 1 : 0);