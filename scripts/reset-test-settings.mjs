// 测试前重置服务端设置，避免上一个测试套件留下的主题 / 配色 / 背景影响下一个套件
const BASE = process.env.FILEDECK_BASE || 'http://127.0.0.1:8090';
const password = process.env.FILEDECK_TEST_PASSWORD || 'beijing2008';

const login = await fetch(BASE + '/api/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ password }),
});
if (!login.ok) {
  console.error('测试设置重置失败：无法登录，密码可能不是默认值');
  process.exit(1);
}
const setCookie = login.headers.get('set-cookie') || '';
const cookie = setCookie.split(';')[0];
if (!cookie) {
  console.error('测试设置重置失败：没有拿到登录 Cookie');
  process.exit(1);
}
const headers = { 'Content-Type': 'application/json', Cookie: cookie };
const defaults = {
  theme: 'dark', accent: 'aurora', enFont: 'system', zhFont: 'system',
  weight: 400, fontScale: 1, colorize: true, fileColors: {}, levelColors: {},
  layout: null, bgMode: 'custom', bgOpacity: 0.45, bgCustomId: null, bgBingDate: null, favorites: [],
};
await fetch(BASE + '/api/appearance', { method: 'POST', headers, body: JSON.stringify(defaults) });

// 清空自定义背景历史，避免影响 has-bg / 玻璃透明度断言
for (let i = 0; i < 20; i += 1) {
  const history = await fetch(BASE + '/api/background/history', { headers }).then((r) => r.json()).catch(() => null);
  const item = history?.custom?.[0];
  if (!item) break;
  await fetch(BASE + '/api/background/select', {
    method: 'POST', headers, body: JSON.stringify({ mode: 'custom', id: item.id }),
  });
  await fetch(BASE + '/api/background', { method: 'DELETE', headers });
}
await fetch(BASE + '/api/appearance', { method: 'POST', headers, body: JSON.stringify(defaults) });
