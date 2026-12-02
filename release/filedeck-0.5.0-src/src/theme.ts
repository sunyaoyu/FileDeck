export interface Accent {
  id: string;
  name: string;
  dark: string;
  light: string;
}

// 配色参考 Nature / Science / Cell / NEJM / JAMA / Lancet / NPG 等期刊常用色系
export const ACCENTS: Accent[] = [
  { id: 'aurora', name: '极光蓝', dark: '#7aa7ff', light: '#2f6fed' },
  { id: 'nature', name: 'Nature 红', dark: '#ff8069', light: '#c0392b' },
  { id: 'science', name: 'Science 蓝', dark: '#8b9cff', light: '#3b4992' },
  { id: 'cell', name: 'Cell 青', dark: '#3ad2b3', light: '#00806e' },
  { id: 'nejm', name: 'NEJM 橙红', dark: '#ff8b7a', light: '#bc3c29' },
  { id: 'jama', name: 'JAMA 紫', dark: '#c894ea', light: '#631879' },
  { id: 'lancet', name: 'Lancet 蓝绿', dark: '#45c9df', light: '#007a8f' },
  { id: 'npg', name: 'NPG 天蓝', dark: '#6fd3e8', light: '#1f8fa8' },
  { id: 'forest', name: '森林绿', dark: '#56d39c', light: '#1e7a52' },
  { id: 'amber', name: '琥珀金', dark: '#f0c05a', light: '#a86b00' },
];

export interface FontOption { id: string; name: string; stack: string }

// 英文字体（不含通用族，组合时统一补 sans-serif）
export const EN_FONTS: FontOption[] = [
  { id: 'system', name: '系统英文', stack: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial' },
  { id: 'monaco', name: 'Monaco（推荐）', stack: 'Monaco, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono"' },
  { id: 'menlo', name: 'Menlo', stack: 'Menlo, Monaco, Consolas, "DejaVu Sans Mono"' },
  { id: 'consolas', name: 'Consolas', stack: 'Consolas, Monaco, "DejaVu Sans Mono"' },
  { id: 'helvetica', name: 'Helvetica', stack: '"Helvetica Neue", Helvetica, Arial, "Liberation Sans"' },
  { id: 'georgia', name: 'Georgia（衬线）', stack: 'Georgia, "Times New Roman", Times, "Liberation Serif"' },
];

// 中文字体
export const ZH_FONTS: FontOption[] = [
  { id: 'system', name: '系统中文', stack: '"PingFang SC", "Noto Sans SC", "Microsoft YaHei", "WenQuanYi Micro Hei"' },
  { id: 'hei', name: '黑体', stack: '"Noto Sans CJK SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei"' },
  { id: 'song', name: '宋体 / 衬线', stack: '"Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", "AR PL UMing CN", SimSun' },
  { id: 'kai', name: '楷体', stack: '"Kaiti SC", "STKaiti", "KaiTi", "AR PL UKai CN", "Noto Serif CJK SC"' },
  { id: 'mono', name: '等宽中文', stack: '"Noto Sans Mono CJK SC", "Sarasa Mono SC", "WenQuanYi Micro Hei Mono"' },
];

export const FONT_WEIGHTS = [
  { value: 400, name: '常规' },
  { value: 500, name: '中等' },
  { value: 600, name: '半粗' },
  { value: 700, name: '加粗' },
];

/* ----------------------------- 文件名配色 ----------------------------- */

export interface FileColorDef { kind: string; label: string; dark: string; light: string }

// 按文件类型区分；同一色系只用于语义相近的类型
export const FILE_COLORS: FileColorDef[] = [
  { kind: 'dir', label: '文件夹', dark: '#a5b4fc', light: '#4338ca' },
  { kind: 'image', label: '图片', dark: '#6ee7b7', light: '#047857' },
  { kind: 'video', label: '视频', dark: '#c4b5fd', light: '#6d28d9' },
  { kind: 'audio', label: '音频', dark: '#fcd34d', light: '#b45309' },
  { kind: 'pdf', label: 'PDF', dark: '#fca5a5', light: '#b91c1c' },
  { kind: 'docx', label: 'Word 文档', dark: '#93c5fd', light: '#1d4ed8' },
  { kind: 'xlsx', label: '表格', dark: '#5eead4', light: '#0f766e' },
  { kind: 'pptx', label: '演示文稿', dark: '#c084fc', light: '#7e22ce' },
  { kind: 'archive', label: '压缩包', dark: '#d9c58a', light: '#8a6d1f' },
  { kind: 'code', label: '代码', dark: '#a3e635', light: '#4d7c0f' },
  { kind: 'web', label: '网页', dark: '#fb923c', light: '#c2410c' },
  { kind: 'markdown', label: 'Markdown / Rmd', dark: '#f9a8d4', light: '#be185d' },
  { kind: 'text', label: '文本 / 其他', dark: '#cbd5e1', light: '#475569' },
  { kind: 'broken', label: '失效链接', dark: '#9ca3af', light: '#6b7280' },
];

const COLOR_ALIAS: Record<string, string> = {
  rmd: 'markdown',
  html: 'web',
  web: 'web',
  notebook: 'pptx',
  font: 'video',
  binary: 'text',
  csv: 'xlsx',
  tsv: 'xlsx',
  epub: 'docx',
};

export function colorKey(kind: string): string {
  const key = COLOR_ALIAS[kind] || kind;
  return FILE_COLORS.some((c) => c.kind === key) ? key : 'text';
}

export function fileColorDef(kind: string): FileColorDef {
  return FILE_COLORS.find((c) => c.kind === colorKey(kind)) || FILE_COLORS[FILE_COLORS.length - 1];
}

/* ------------------------------- 颜色工具 ------------------------------ */

export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
}

function mix(hex: string, target: string, ratio: number): string {
  const parse = (h: string) => {
    const n = parseInt(h.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = parse(hex);
  const b = parse(target);
  const out = a.map((v, i) => Math.round(v + (b[i] - v) * ratio));
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const conv = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const r = Math.round(conv(hue + 1 / 3) * 255);
  const g = Math.round(conv(hue) * 255);
  const b = Math.round(conv(hue - 1 / 3) * 255);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// 让自定义颜色在深/浅背景下都足够清晰
export function ensureContrast(hex: string, theme: 'dark' | 'light'): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const [h, s, l] = hexToHsl(hex);
  const sat = Math.max(0.32, Math.min(1, s));
  const light = theme === 'dark'
    ? Math.min(0.82, Math.max(0.58, l))
    : Math.min(0.48, Math.max(0.26, l));
  return hslToHex(h, sat, light);
}

export function resolveFileColor(kind: string, theme: 'dark' | 'light', overrides: Record<string, string>): string {
  const def = fileColorDef(kind);
  const custom = overrides[def.kind];
  if (custom) return ensureContrast(custom, theme);
  return theme === 'dark' ? def.dark : def.light;
}

/* ------------------------------- 应用样式 ------------------------------ */

export function accentById(id: string | null): Accent {
  return ACCENTS.find((a) => a.id === id) || ACCENTS[0];
}

export function fontById(list: FontOption[], id: string | null): FontOption {
  return list.find((f) => f.id === id) || list[0];
}

const root = () => document.documentElement;

export function applyAccent(id: string, mode: 'dark' | 'light') {
  const accent = accentById(id);
  const color = mode === 'dark' ? accent.dark : accent.light;
  const strong = mode === 'dark' ? mix(color, '#ffffff', 0.18) : mix(color, '#000000', 0.12);
  root().style.setProperty('--accent', color);
  root().style.setProperty('--accent-strong', strong);
  root().style.setProperty('--accent-soft', hexToRgba(color, mode === 'dark' ? 0.16 : 0.11));
}

export function applyFonts(enId: string, zhId: string, weight: number) {
  const en = fontById(EN_FONTS, enId);
  const zh = fontById(ZH_FONTS, zhId);
  root().style.setProperty('--sans', en.stack + ', ' + zh.stack + ', sans-serif');
  root().style.setProperty('--font-weight', String(weight));
}

export function applyScale(scale: number) {
  root().style.setProperty('--text-scale', String(scale));
}

export function applyNameColors(theme: 'dark' | 'light', overrides: Record<string, string>, enabled: boolean) {
  for (const def of FILE_COLORS) {
    root().style.setProperty('--fn-' + def.kind, enabled ? resolveFileColor(def.kind, theme, overrides) : 'var(--text)');
  }
  root().dataset.kindColors = enabled ? 'on' : 'off';
}

export function applyBackground(url: string, opacity: number, theme: 'dark' | 'light') {
  const el = root();
  el.classList.toggle('has-bg', Boolean(url));
  el.style.setProperty('--bg-image', url ? 'url("' + url + '")' : 'none');
  el.style.setProperty('--bg-opacity', String(opacity));
  // 透明度越高，毛玻璃越薄、底色越透，避免 100% 仍显得朦胧
  const alpha = 0.90 - 0.62 * opacity;
  const alpha2 = 0.82 - 0.60 * opacity;
  const blur = 22 - 22 * opacity;
  el.style.setProperty('--glass-alpha', alpha.toFixed(3));
  el.style.setProperty('--glass-alpha2', alpha2.toFixed(3));
  el.style.setProperty('--glass-blur', blur.toFixed(1) + 'px');
  el.style.setProperty('--glass-rgb', theme === 'dark' ? '16, 20, 26' : '255, 255, 255');
  el.style.setProperty('--glass-rgb2', theme === 'dark' ? '11, 13, 16' : '246, 247, 249');
}

/* ----------------------------- 目录层级配色 ----------------------------- */

export interface LevelColorDef { level: number; dark: string; light: string }

export const LEVEL_COLORS: LevelColorDef[] = [
  { level: 0, dark: '#7aa7ff', light: '#2f6fed' },
  { level: 1, dark: '#ff8069', light: '#c0392b' },
  { level: 2, dark: '#f0c05a', light: '#a86b00' },
  { level: 3, dark: '#56d39c', light: '#1e7a52' },
  { level: 4, dark: '#c894ea', light: '#631879' },
  { level: 5, dark: '#45c9df', light: '#007a8f' },
  { level: 6, dark: '#f9a8d4', light: '#be185d' },
  { level: 7, dark: '#a3e635', light: '#4d7c0f' },
];

export function resolveLevelColor(level: number, theme: 'dark' | 'light', overrides: Record<string, string>): string {
  const len = LEVEL_COLORS.length;
  const idx = ((Math.trunc(level) % len) + len) % len;
  const def = LEVEL_COLORS[idx];
  const custom = overrides[String(idx)];
  if (custom) return ensureContrast(custom, theme);
  return theme === 'dark' ? def.dark : def.light;
}

export function applyLevelColors(theme: 'dark' | 'light', overrides: Record<string, string>) {
  for (const def of LEVEL_COLORS) {
    root().style.setProperty('--lv-' + def.level, resolveLevelColor(def.level, theme, overrides));
  }
}

export function hasLocalFont(family: string): boolean {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return true;
    const sample = 'mmmmmmmmmmlliWWWW';
    ctx.font = '72px monospace';
    const base = ctx.measureText(sample).width;
    ctx.font = '72px ' + family + ', monospace';
    return Math.abs(ctx.measureText(sample).width - base) > 0.5;
  } catch {
    return true;
  }
}

const LEGACY_ZH: Record<string, string> = { serif: 'song', kai: 'kai', mono: 'mono', sans: 'hei' };

export function applyStoredAppearance() {
  const theme = (localStorage.getItem('fd-theme') === 'light' ? 'light' : 'dark') as 'dark' | 'light';
  const legacy = localStorage.getItem('fd-font') || '';
  const en = localStorage.getItem('fd-font-en') || (legacy === 'mono' ? 'monaco' : 'system');
  const zh = localStorage.getItem('fd-font-zh') || LEGACY_ZH[legacy] || 'system';
  const weight = Number(localStorage.getItem('fd-weight')) || 400;
  const scale = Number(localStorage.getItem('fd-fontscale')) || 1;
  let overrides: Record<string, string> = {};
  try { overrides = JSON.parse(localStorage.getItem('fd-file-colors') || '{}'); } catch {}
  const colorize = localStorage.getItem('fd-colorize') !== 'off';
  applyAccent(localStorage.getItem('fd-accent') || 'aurora', theme);
  applyFonts(en, zh, weight);
  applyScale(scale);
  applyNameColors(theme, overrides, colorize);
  let levelOverrides: Record<string, string> = {};
  try { levelOverrides = JSON.parse(localStorage.getItem('fd-level-colors') || '{}'); } catch {}
  applyLevelColors(theme, levelOverrides);
  const url = localStorage.getItem('fd-bgurl') || '';
  const opacityRaw = localStorage.getItem('fd-bgopacity');
  const opacity = opacityRaw === null ? 0.45 : Number(opacityRaw);
  applyBackground(url, Number.isFinite(opacity) ? opacity : 0.45, theme);
}