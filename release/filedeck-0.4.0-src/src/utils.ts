export function formatBytes(n: number): string {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  const v = n / Math.pow(1024, i);
  return (v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)) + ' ' + units[i];
}

export function formatDate(ms: number): string {
  if (!ms) return '—';
  const d = new Date(ms);
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  const pad = (x: number) => String(x).padStart(2, '0');
  const time = pad(d.getHours()) + ':' + pad(d.getMinutes());
  if (sameYear) return d.getMonth() + 1 + '月' + d.getDate() + '日 ' + time;
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + time;
}

export function dirname(p: string): string {
  if (p === '/') return '/';
  const i = p.lastIndexOf('/');
  return i <= 0 ? '/' : p.slice(0, i);
}

export function basename(p: string): string {
  if (p === '/') return '/';
  return p.slice(p.lastIndexOf('/') + 1) || '/';
}

export function joinPath(dir: string, name: string): string {
  return dir === '/' ? '/' + name : dir + '/' + name;
}

export function splitPath(p: string): { name: string; path: string }[] {
  const parts = p.split('/').filter(Boolean);
  const out: { name: string; path: string }[] = [{ name: '根目录', path: '/' }];
  let cur = '';
  for (const part of parts) {
    cur += '/' + part;
    out.push({ name: part, path: cur });
  }
  return out;
}

export function fileUrl(p: string, download = false): string {
  return '/api/file?path=' + encodeURIComponent(p) + (download ? '&download=1' : '');
}

export const LANG_BY_EXT: Record<string, string> = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
  ts: 'typescript', tsx: 'typescript', json: 'json', jsonc: 'json',
  py: 'python', rb: 'ruby', go: 'go', rs: 'rust', java: 'java',
  c: 'c', h: 'c', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', cs: 'csharp',
  php: 'php', swift: 'swift', kt: 'kotlin', scala: 'scala', lua: 'lua',
  sh: 'bash', bash: 'bash', zsh: 'bash', fish: 'bash', ps1: 'powershell',
  sql: 'sql', html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml',
  css: 'css', scss: 'scss', less: 'less', vue: 'xml', svelte: 'xml',
  yml: 'yaml', yaml: 'yaml', toml: 'ini', ini: 'ini', conf: 'ini',
  md: 'markdown', markdown: 'markdown', dockerfile: 'dockerfile',
  makefile: 'makefile', cmake: 'cmake', r: 'r', pl: 'perl', dart: 'dart',
  ex: 'elixir', exs: 'elixir', clj: 'clojure', hs: 'haskell', zig: 'zig',
};

export function langFor(name: string): string | undefined {
  const lower = name.toLowerCase();
  if (lower === 'dockerfile') return 'dockerfile';
  if (lower === 'makefile') return 'makefile';
  if (lower === 'cmakelists.txt') return 'cmake';
  const ext = lower.split('.').pop() || '';
  return LANG_BY_EXT[ext];
}

export function kindLabel(kind: string): string {
  const map: Record<string, string> = {
    dir: '文件夹', image: '图片', video: '视频', audio: '音频', pdf: 'PDF', text: '文本',
    markdown: 'Markdown', code: '代码', csv: '表格', docx: '文档', xlsx: '表格',
    pptx: '演示文稿', archive: '压缩包', font: '字体', html: '网页', web: '网页',
    notebook: 'Jupyter', rmd: 'R Markdown', epub: '电子书', binary: '文件', broken: '链接失效',
  };
  return map[kind] || kind;
}
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

export function resolveRelative(dir: string, rel: string): string {
  let clean = rel.split('#')[0].split('?')[0];
  try { clean = decodeURIComponent(clean); } catch {}
  if (clean.startsWith('/')) return clean;
  const parts = (dir + '/' + clean).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return '/' + out.join('/');
}
export function pdfHref(path: string, convert = false): string {
  return '/?pdf=1&path=' + encodeURIComponent(path) + (convert ? '&convert=1' : '');
}
