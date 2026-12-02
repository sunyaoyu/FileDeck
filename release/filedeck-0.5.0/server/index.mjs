import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import qrcode from 'qrcode-terminal';
import { loadConfig, ensureDirs, saveConfig, DIST_DIR, CONFIG_PATH, DATA_DIR, CACHE_DIR } from './config.mjs';
import { createResolver, HttpError } from './paths.mjs';
import {
  listDir, readText, kindOf, mimeFor, modeString,
  officeToPdf, thumbOf, listArchive, inspectArchive, searchFiles,
} from './preview.mjs';

const cfg = loadConfig();
ensureDirs();
const resolveSafe = createResolver(cfg.roots);

const COOKIE = 'fd_auth';
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SYSTEM_DIRS = new Set([
  '/', '/bin', '/boot', '/dev', '/etc', '/home', '/lib', '/lib32', '/lib64',
  '/media', '/mnt', '/opt', '/proc', '/root', '/run', '/sbin', '/srv',
  '/sys', '/tmp', '/usr', '/var', PROJECT_ROOT, os.homedir(),
]);
const hasCmd = (cmd) => spawnSync('which', [cmd]).status === 0;
const HAS_ZIP = hasCmd('zip');
const CAPS = {
  office: hasCmd('soffice'),
  ffmpeg: hasCmd('ffmpeg'),
  archive: hasCmd('7z'),
  pdf: hasCmd('pdftoppm'),
  zip: HAS_ZIP,
};
const START = Date.now();
const loginAttempts = new Map();

/* -------------------------------- helpers -------------------------------- */

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, err) {
  const status = err instanceof HttpError ? err.status : 500;
  if (status >= 500) console.error('[error]', err);
  sendJson(res, status, { error: err.message || '服务器错误' });
}

async function readBodyJsonOrForm(req, limit = 64 * 1024) {
  const raw = await readBody(req, limit);
  const ct = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (ct === 'application/x-www-form-urlencoded') {
    return Object.fromEntries(new URLSearchParams(raw));
  }
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, '请求格式错误');
  }
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, '请求体过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function assertWritable() {
  if (cfg.readOnly) throw new HttpError(403, '当前是只读模式，请把 config.json 的 readOnly 改为 false');
}

function checkName(name) {
  if (typeof name !== 'string') throw new HttpError(400, '缺少名称');
  const clean = name.trim();
  if (!clean) throw new HttpError(400, '名称不能为空');
  if (clean.length > 255) throw new HttpError(400, '名称过长');
  if (clean.includes('/') || clean.includes('\0') || clean === '.' || clean === '..') {
    throw new HttpError(400, '名称不能包含斜杠，也不能是 . 或 ..');
  }
  return clean;
}

function isProtectedTarget(target) {
  if (SYSTEM_DIRS.has(target)) return true;
  return cfg.roots.some((r) => path.resolve(r) === target);
}

function fsError(err) {
  if (err instanceof HttpError) return err;
  if (err && (err.code === 'EACCES' || err.code === 'EPERM')) return new HttpError(403, '没有权限执行该操作');
  if (err && err.code === 'ENOSPC') return new HttpError(507, '磁盘空间不足');
  if (err && err.code === 'EEXIST') return new HttpError(409, '已存在同名文件或文件夹');
  if (err && err.code === 'ENOTEMPTY') return new HttpError(409, '目录不为空');
  return err;
}

function resolveLexical(input) {
  if (typeof input !== 'string' || !path.isAbsolute(input)) throw new HttpError(400, '需要绝对路径');
  const lexical = path.resolve(input);
  if (lexical === '/') throw new HttpError(403, '根目录受保护');
  const parent = resolveSafe(path.dirname(lexical));
  const name = checkName(path.basename(lexical));
  return path.join(parent, name);
}

function isInsideRoots(p) {
  const abs = path.resolve(p);
  return cfg.roots.some((r) => {
    const root = path.resolve(r);
    return root === '/' || abs === root || abs.startsWith(root + '/');
  });
}

// 目标目录可能还不存在：找到最近的已存在祖先做 realpath 校验，再拼回不存在的部分
function resolveTargetDir(input) {
  if (typeof input !== 'string' || !input || input.includes('\0') || !path.isAbsolute(input)) {
    throw new HttpError(400, '需要绝对路径');
  }
  const lexical = path.resolve(input);
  let probe = lexical;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  let real;
  try { real = fs.realpathSync(probe); } catch { throw new HttpError(403, '没有权限访问目标目录'); }
  const full = path.join(real, path.relative(probe, lexical));
  if (!isInsideRoots(full)) throw new HttpError(403, '该路径不在允许浏览的范围内');
  return full;
}

function runTool(cmd, args, { timeout = 10 * 60 * 1000, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    let settled = false;
    const finish = (fn) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      finish(() => reject(new HttpError(504, cmd + ' 处理超时')));
    }, timeout);
    child.stdout.on('data', (d) => { out += d.toString(); if (out.length > 12000) out = out.slice(-12000); });
    child.stderr.on('data', (d) => { err += d.toString(); if (err.length > 12000) err = err.slice(-12000); });
    child.on('error', (e) => {
      finish(() => reject(e && e.code === 'ENOENT'
        ? new HttpError(503, '本机未安装 ' + cmd + '，无法完成该操作')
        : e));
    });
    child.on('close', (code) => {
      finish(() => {
        if (code === 0) resolve({ out, err });
        else reject(new HttpError(500, (err || out || cmd + ' 失败').trim().slice(0, 500)));
      });
    });
  });
}

function availableName(dir, name) {
  const ext = path.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  for (let i = 1; i < 2000; i++) {
    const candidate = stem + ' (' + i + ')' + ext;
    try {
      fs.lstatSync(path.join(dir, candidate));
    } catch {
      return candidate;
    }
  }
  throw new HttpError(409, '同名文件过多');
}

async function movePath(src, dest) {
  try {
    await fsp.rename(src, dest);
  } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    await fsp.cp(src, dest, { recursive: true, preserveTimestamps: true, errorOnExist: true, force: false });
    await fsp.rm(src, { recursive: true, force: false });
  }
}

async function exists(p) {
  try { await fsp.lstat(p); return true; } catch { return false; }
}

async function folderUsage(root) {
  let size = 0;
  let files = 0;
  let dirs = 0;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      let st;
      try { st = await fsp.lstat(full); } catch { continue; }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) {
        dirs += 1;
        stack.push(full);
      } else if (st.isFile()) {
        size += st.size;
        files += 1;
      }
    }
  }
  return { size, files, dirs };
}

function readRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, '图片过大（上限 8MB）')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

const BING_API = 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN';
let bingCache = null;
let bingCacheAt = 0;
let bingPromise = null;

async function fetchBingBytes(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) FileDeck/0.4' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1024) throw new Error('图片为空');
  return buf;
}

async function getBingWallpaper() {
  const now = Date.now();
  if (bingCache && now - bingCacheAt < 30 * 60 * 1000 && fs.existsSync(bingCache.file)) return bingCache;
  if (bingPromise) return bingPromise;
  bingPromise = (async () => {
    try {
      const res = await fetch(BING_API, {
        headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) FileDeck/0.4' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const img = (data.images || [])[0];
      if (!img || !img.urlbase) throw new Error('Bing 返回为空');
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const fallbackDate = '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
      const date = String(img.enddate || fallbackDate).replace(/[^0-9]/g, '') || fallbackDate;
      const file = path.join(CACHE_DIR, 'bing-' + date + '.jpg');
      let ready = false;
      try { ready = fs.existsSync(file) && fs.statSync(file).size > 1024; } catch {}
      if (!ready) {
        const candidates = [
          'https://www.bing.com' + img.urlbase + '_UHD.jpg',
          'https://www.bing.com' + img.urlbase + '_1920x1080.jpg',
          img.url ? (img.url.startsWith('http') ? img.url : 'https://www.bing.com' + img.url) : '',
        ].filter(Boolean);
        let lastErr = null;
        let buf = null;
        for (const url of candidates) {
          try { buf = await fetchBingBytes(url); break; } catch (e) { lastErr = e; }
        }
        if (!buf) throw lastErr || new Error('下载壁纸失败');
        await fsp.writeFile(file, buf);
      }
      bingCache = {
        date,
        file,
        title: img.title || '',
        copyright: img.copyright || '',
        url: '/api/bing/image?d=' + date,
      };
      bingCacheAt = now;
      await fsp.writeFile(path.join(CACHE_DIR, 'bing.json'), JSON.stringify(bingCache, null, 2)).catch(() => {});
      return bingCache;
    } catch (error) {
      // 网络失败时尽量使用磁盘上最近一次成功的 Bing 壁纸
      try {
        if (bingCache && fs.existsSync(bingCache.file)) {
          bingCacheAt = now;
          return bingCache;
        }
        const meta = JSON.parse(await fsp.readFile(path.join(CACHE_DIR, 'bing.json'), 'utf8'));
        if (meta?.file && fs.existsSync(meta.file)) {
          bingCache = meta;
          bingCacheAt = now;
          return meta;
        }
        const files = (await fsp.readdir(CACHE_DIR)).filter((f) => /^bing-[0-9]+\.jpg$/.test(f)).sort().reverse();
        if (files.length) {
          const file = path.join(CACHE_DIR, files[0]);
          bingCache = {
            date: (files[0].match(/bing-([0-9]+)\.jpg/) || [])[1] || '',
            file,
            title: 'Bing 每日壁纸',
            copyright: '',
            url: '/api/bing/image',
          };
          bingCacheAt = now;
          return bingCache;
        }
      } catch {}
      console.warn('[bing] ' + (error && error.message ? error.message : error));
      throw new HttpError(503, '无法获取 Bing 每日壁纸，请检查服务器外网连接');
    } finally {
      bingPromise = null;
    }
  })();
  return bingPromise;
}

const TRASH_DIR = path.join(DATA_DIR, 'trash');
const BACKGROUND_FILE = path.join(DATA_DIR, 'background.bin');
const BACKGROUND_META = path.join(DATA_DIR, 'background.json');
const BACKGROUND_DIR = path.join(DATA_DIR, 'backgrounds');
const BACKGROUND_INDEX = path.join(BACKGROUND_DIR, 'index.json');
const APPEARANCE_FILE = path.join(DATA_DIR, 'appearance.json');

const DEFAULT_SETTINGS = {
  theme: 'dark',
  accent: 'aurora',
  enFont: 'system',
  zhFont: 'system',
  weight: 400,
  fontScale: 1,
  colorize: true,
  fileColors: {},
  levelColors: {},
  layout: null,
  bgMode: 'custom',
  bgOpacity: 0.45,
  bgCustomId: null,
  bgBingDate: null,
  favorites: [],
};

function readSettings() {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(APPEARANCE_FILE, 'utf8')); } catch {}
  const opacity = Number(raw.bgOpacity);
  const scale = Number(raw.fontScale);
  const weight = Number(raw.weight);
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    theme: raw.theme === 'light' ? 'light' : 'dark',
    accent: typeof raw.accent === 'string' ? raw.accent : DEFAULT_SETTINGS.accent,
    enFont: typeof raw.enFont === 'string' ? raw.enFont : DEFAULT_SETTINGS.enFont,
    zhFont: typeof raw.zhFont === 'string' ? raw.zhFont : DEFAULT_SETTINGS.zhFont,
    weight: Number.isFinite(weight) ? Math.max(100, Math.min(900, weight)) : 400,
    fontScale: Number.isFinite(scale) ? Math.max(0.5, Math.min(2, scale)) : 1,
    colorize: raw.colorize !== false,
    fileColors: raw.fileColors && typeof raw.fileColors === 'object' ? raw.fileColors : {},
    levelColors: raw.levelColors && typeof raw.levelColors === 'object' ? raw.levelColors : {},
    layout: raw.layout && typeof raw.layout === 'object' ? raw.layout : null,
    bgMode: raw.bgMode === 'bing' ? 'bing' : 'custom',
    bgOpacity: Number.isFinite(opacity) ? Math.max(0, Math.min(1, opacity)) : 0.45,
    bgCustomId: typeof raw.bgCustomId === 'string' ? raw.bgCustomId : null,
    bgBingDate: /^[0-9]{8}$/.test(String(raw.bgBingDate || '')) ? String(raw.bgBingDate) : null,
    favorites: Array.isArray(raw.favorites)
      ? raw.favorites.filter((f) => f && typeof f.id === 'string' && typeof f.path === 'string' && typeof f.label === 'string').slice(0, 60)
      : [],
  };
}

function writeSettings(patch = {}) {
  const current = readSettings();
  const next = { ...current, ...patch };
  const opacity = Number(next.bgOpacity);
  const scale = Number(next.fontScale);
  const weight = Number(next.weight);
  const out = {
    ...current,
    ...next,
    theme: next.theme === 'light' ? 'light' : 'dark',
    weight: Number.isFinite(weight) ? Math.max(100, Math.min(900, weight)) : current.weight,
    fontScale: Number.isFinite(scale) ? Math.max(0.5, Math.min(2, scale)) : current.fontScale,
    colorize: next.colorize !== false,
    bgMode: next.bgMode === 'bing' ? 'bing' : 'custom',
    bgOpacity: Number.isFinite(opacity) ? Math.max(0, Math.min(1, opacity)) : current.bgOpacity,
    bgCustomId: typeof next.bgCustomId === 'string' ? next.bgCustomId : null,
    bgBingDate: /^[0-9]{8}$/.test(String(next.bgBingDate || '')) ? String(next.bgBingDate) : null,
    favorites: Array.isArray(next.favorites)
      ? next.favorites.filter((f) => f && typeof f.id === 'string' && typeof f.path === 'string' && typeof f.label === 'string').slice(0, 60)
      : [],
    updatedAt: Date.now(),
  };
  const tmp = APPEARANCE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(out, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, APPEARANCE_FILE);
  return out;
}

function ensureBackgroundDir() {
  fs.mkdirSync(BACKGROUND_DIR, { recursive: true });
}

function readBackgroundIndex() {
  try {
    const data = JSON.parse(fs.readFileSync(BACKGROUND_INDEX, 'utf8'));
    if (Array.isArray(data)) return data;
  } catch {}
  return [];
}

function writeBackgroundIndex(items) {
  ensureBackgroundDir();
  const tmp = BACKGROUND_INDEX + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, BACKGROUND_INDEX);
}

function listCustomBackgrounds() {
  const items = readBackgroundIndex().filter((it) => it && typeof it.id === 'string' && typeof it.file === 'string' && fs.existsSync(path.join(BACKGROUND_DIR, it.file)));
  if (!items.length && fs.existsSync(BACKGROUND_FILE) && fs.existsSync(BACKGROUND_META)) {
    try {
      const meta = JSON.parse(fs.readFileSync(BACKGROUND_META, 'utf8'));
      return [{ id: 'legacy', file: null, mime: meta.mime || 'image/jpeg', created: Number(meta.updated) || 0, url: '/api/background' }];
    } catch {}
  }
  return items.sort((a, b) => (b.created || 0) - (a.created || 0)).map((it) => ({
    id: it.id,
    mime: it.mime || 'image/jpeg',
    created: it.created || 0,
    url: '/api/background/image?id=' + encodeURIComponent(it.id),
  }));
}

function getCustomBackground(id) {
  if (!id) return null;
  if (id === 'legacy') {
    return fs.existsSync(BACKGROUND_FILE) && fs.existsSync(BACKGROUND_META)
      ? { id: 'legacy', file: BACKGROUND_FILE, mime: JSON.parse(fs.readFileSync(BACKGROUND_META, 'utf8')).mime || 'image/jpeg', legacy: true }
      : null;
  }
  const item = readBackgroundIndex().find((it) => it.id === id);
  if (!item) return null;
  const file = path.join(BACKGROUND_DIR, item.file);
  return fs.existsSync(file) ? { ...item, file } : null;
}

function addCustomBackground(buf, info) {
  ensureBackgroundDir();
  const id = Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
  const file = 'bg-' + id + info.ext;
  fs.writeFileSync(path.join(BACKGROUND_DIR, file), buf);
  const items = readBackgroundIndex();
  items.unshift({ id, file, mime: info.mime, ext: info.ext, size: buf.length, created: Date.now() });
  const keep = items.slice(0, 6);
  for (const old of items.slice(6)) {
    try { fs.rmSync(path.join(BACKGROUND_DIR, old.file), { force: true }); } catch {}
  }
  writeBackgroundIndex(keep);
  // 兼容旧接口 / 旧客户端
  fs.writeFileSync(BACKGROUND_FILE, buf);
  fs.writeFileSync(BACKGROUND_META, JSON.stringify({ mime: info.mime, ext: info.ext, size: buf.length, updated: Date.now() }, null, 2));
  return id;
}

function listBingBackgrounds() {
  let files = [];
  try { files = fs.readdirSync(CACHE_DIR).filter((f) => /^bing-[0-9]{8}\.jpg$/.test(f)); } catch {}
  return files
    .map((f) => {
      const date = (f.match(/bing-([0-9]{8})\.jpg/) || [])[1] || '';
      const full = path.join(CACHE_DIR, f);
      let mtime = 0;
      try { mtime = fs.statSync(full).mtimeMs; } catch {}
      return { date, created: mtime, url: '/api/bing/image?d=' + date };
    })
    .filter((x) => x.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
}

function bingBackgroundUrl(date) {
  return date ? '/api/bing/image?d=' + encodeURIComponent(date) : '/api/bing/image';
}

function appearancePayload() {
  const settings = readSettings();
  const custom = listCustomBackgrounds();
  const bing = listBingBackgrounds();
  let activeCustom = getCustomBackground(settings.bgCustomId);
  if (!activeCustom && custom.length) {
    activeCustom = getCustomBackground(custom[0].id);
  }
  const activeCustomId = settings.bgMode === 'custom' ? (activeCustom?.id || null) : settings.bgCustomId;
  const activeBingDate = settings.bgMode === 'bing' ? (settings.bgBingDate || bing[0]?.date || null) : settings.bgBingDate;
  const bgUrl = settings.bgMode === 'bing'
    ? bingBackgroundUrl(activeBingDate)
    : (activeCustom ? (activeCustom.legacy ? '/api/background?v=' + Date.now() : '/api/background/image?id=' + encodeURIComponent(activeCustom.id)) : '');
  return {
    configured: fs.existsSync(APPEARANCE_FILE),
    ...settings,
    bgCustomId: activeCustomId,
    bgBingDate: activeBingDate,
    hasCustomBackground: custom.length > 0,
    bgUrl,
    customBackgrounds: custom,
    bingBackgrounds: bing,
  };
}




function sniffImage(buf) {
  if (buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { mime: 'image/png', ext: '.png' };
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) return { mime: 'image/jpeg', ext: '.jpg' };
  if (buf.length > 6 && buf.subarray(0, 4).toString('latin1') === 'GIF8') return { mime: 'image/gif', ext: '.gif' };
  if (buf.length > 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: '.webp' };
  if (buf.length > 12 && buf.subarray(4, 8).toString('latin1') === 'ftyp' && buf.subarray(8, 12).toString('latin1').includes('avif')) return { mime: 'image/avif', ext: '.avif' };
  return null;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function sign(exp) {
  return crypto.createHmac('sha256', cfg.secret).update(String(exp)).digest('base64url');
}

function makeToken() {
  const exp = Date.now() + 30 * 24 * 3600 * 1000;
  return exp + '.' + sign(exp);
}

function validToken(token) {
  if (!token) return false;
  const i = token.lastIndexOf('.');
  if (i < 0) return false;
  const exp = Number(token.slice(0, i));
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = sign(exp);
  const given = token.slice(i + 1);
  if (given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

function authed(req) {
  return validToken(parseCookies(req.headers.cookie)[COOKIE]);
}

function clientIp(req) {
  return req.socket.remoteAddress || '';
}

function requireAuth(req) {
  if (!authed(req)) throw new HttpError(401, '请先登录');
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function setCookie(res, value) {
  const parts = [
    COOKIE + '=' + value,
    'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=' + 30 * 24 * 3600,
  ];
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearCookie(res) {
  res.setHeader('Set-Cookie', COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

const STATIC_TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.map': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/* --------------------------------- static -------------------------------- */

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.resolve(DIST_DIR, '.' + rel);
  if (!file.startsWith(DIST_DIR + path.sep) && file !== DIST_DIR) {
    throw new HttpError(403, '禁止访问');
  }
  const exists = await fsp.stat(file).then((s) => s.isFile()).catch(() => false);
  if (!exists) {
    if (path.extname(rel)) throw new HttpError(404, '资源不存在');
    return serveIndex(res);
  }
  const ext = path.extname(file).toLowerCase();
  const immutable = rel.startsWith('/assets/');
  res.writeHead(200, {
    'Content-Type': STATIC_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

function serveIndex(res) {
  const file = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(file)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('前端尚未构建：请先运行 npm run build');
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self'; frame-src 'self' blob:; frame-ancestors 'self'",
  });
  fs.createReadStream(file).pipe(res);
}

/* ---------------------------------- file --------------------------------- */

async function serveFile(req, res, url) {
  const file = resolveSafe(url.searchParams.get('path'));
  const st = await fsp.stat(file);
  if (st.isDirectory()) throw new HttpError(400, '这是一个目录');
  const download = url.searchParams.get('download') === '1';
  const name = path.basename(file);
  const mime = mimeFor(name);
  const range = req.headers.range;
  const headers = {
    'Content-Type': mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=60',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': (download ? 'attachment' : 'inline') +
      "; filename*=UTF-8''" + encodeURIComponent(name),
  };
  if (mime.startsWith('text/html') || mime === 'image/svg+xml') {
    headers['Content-Security-Policy'] = "sandbox; default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'";
  }
  let start = 0;
  let end = st.size - 1;
  let status = 200;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (m[1] === '' && m[2] === '')) {
      res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + st.size });
      return res.end();
    }
    if (m[1] === '') {
      const suffix = Number(m[2]);
      start = Math.max(0, st.size - suffix);
    } else {
      start = Number(m[1]);
      if (m[2] !== '') end = Math.min(Number(m[2]), st.size - 1);
    }
    if (start > end || start >= st.size) {
      res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + st.size });
      return res.end();
    }
    status = 206;
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + st.size;
  }
  headers['Content-Length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || st.size === 0) return res.end();
  const stream = fs.createReadStream(file, { start, end });
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

/* ---------------------------------- api ---------------------------------- */

async function handleApi(req, res, url) {
  const { pathname } = url;
  const p = url.searchParams.get('path');

  if (pathname === '/api/healthz') return sendJson(res, 200, { ok: true, uptime: Date.now() - START });

  if (pathname === '/api/login' && req.method === 'POST') {
    const ip = clientIp(req);
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (rec && rec.until > now) throw new HttpError(429, '尝试过于频繁，请稍后再试');
    if (rec && rec.until <= now) loginAttempts.delete(ip);
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
    if (!body || typeof body.password !== 'string' || !safeEqual(body.password, cfg.password)) {
      const cur = loginAttempts.get(ip) || { count: 0, until: 0 };
      cur.count += 1;
      if (cur.count >= 8) { cur.until = now + 5 * 60 * 1000; cur.count = 0; }
      loginAttempts.set(ip, cur);
      throw new HttpError(401, '密码不正确');
    }
    loginAttempts.delete(ip);
    setCookie(res, makeToken());
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/logout' && req.method === 'POST') {
    clearCookie(res);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/session') {
    return sendJson(res, 200, { authed: authed(req), appName: cfg.appName });
  }

  requireAuth(req);

  switch (pathname) {
    case '/api/config':
      return sendJson(res, 200, {
        appName: cfg.appName,
        roots: cfg.roots.map((r) => ({ path: r, label: r === '/' ? '根目录' : path.basename(r) || r })),
        readOnly: cfg.readOnly,
        maxUploadMB: Number(cfg.maxUploadMB) || 2048,
        capabilities: CAPS,
        home: os.homedir(),
      });

    case '/api/list': {
      const dir = resolveSafe(p);
      const st = await fsp.stat(dir);
      if (!st.isDirectory()) throw new HttpError(400, '不是目录');
      const entries = await listDir(dir);
      return sendJson(res, 200, {
        path: dir,
        parent: dir === '/' ? null : path.dirname(dir),
        entries,
        truncated: entries.length > 20000,
      });
    }

    case '/api/meta': {
      const file = resolveSafe(p);
      const st = await fsp.stat(file);
      const l = await fsp.lstat(file);
      return sendJson(res, 200, {
        path: file, name: path.basename(file),
        size: st.size, mtime: st.mtimeMs, ctime: st.ctimeMs, atime: st.atimeMs,
        isDir: st.isDirectory(), mode: modeString(st.mode), modeOctal: '0o' + (st.mode & 0o7777).toString(8),
        uid: st.uid, gid: st.gid, ino: st.ino, nlink: st.nlink,
        isSymlink: l.isSymbolicLink(), mime: mimeFor(file), kind: kindOf(file, st.isDirectory()),
      });
    }

    case '/api/usage': {
      const file = resolveSafe(p);
      const st = await fsp.stat(file);
      if (!st.isDirectory()) return sendJson(res, 200, { size: st.size, files: 1, dirs: 0 });
      return sendJson(res, 200, await folderUsage(file));
    }

    case '/api/favorites': {
      if (req.method === 'GET') {
        return sendJson(res, 200, { favorites: readSettings().favorites });
      }
      if (req.method === 'POST') {
        let body;
        try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
        const target = resolveSafe(String(body?.path || ''));
        const st = await fsp.stat(target);
        if (!st.isDirectory()) throw new HttpError(400, '收藏路径必须是文件夹');
        const label = String(body?.label || '').trim() || path.basename(target) || target;
        if (label.length > 40) throw new HttpError(400, '标签不能超过 40 个字符');
        const favorites = readSettings().favorites;
        if (favorites.some((f) => f.path === target)) throw new HttpError(400, '这个路径已经收藏过了');
        if (favorites.length >= 60) throw new HttpError(400, '收藏夹最多 60 项');
        const item = { id: crypto.randomUUID(), label, path: target };
        writeSettings({ favorites: [...favorites, item] });
        return sendJson(res, 200, { ok: true, favorites: [...favorites, item] });
      }
      if (req.method === 'PUT') {
        let body;
        try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
        const id = String(body?.id || '');
        const favorites = readSettings().favorites;
        const index = favorites.findIndex((f) => f.id === id);
        if (index < 0) throw new HttpError(404, '收藏不存在');
        const target = resolveSafe(String(body?.path || ''));
        const st = await fsp.stat(target);
        if (!st.isDirectory()) throw new HttpError(400, '收藏路径必须是文件夹');
        const label = String(body?.label || '').trim() || path.basename(target) || target;
        if (label.length > 40) throw new HttpError(400, '标签不能超过 40 个字符');
        if (favorites.some((f) => f.id !== id && f.path === target)) throw new HttpError(400, '这个路径已经收藏过了');
        const next = favorites.map((f) => f.id === id ? { ...f, label, path: target } : f);
        writeSettings({ favorites: next });
        return sendJson(res, 200, { ok: true, favorites: next });
      }
      if (req.method === 'DELETE') {
        const id = String(url.searchParams.get('id') || '');
        const favorites = readSettings().favorites;
        const next = favorites.filter((f) => f.id !== id);
        if (next.length === favorites.length) throw new HttpError(404, '收藏不存在');
        writeSettings({ favorites: next });
        return sendJson(res, 200, { ok: true, favorites: next });
      }
      throw new HttpError(405, '不支持的请求方法');
    }

    case '/api/text': {
      const file = resolveSafe(p);
      const st = await fsp.stat(file);
      if (st.isDirectory()) throw new HttpError(400, '这是一个目录');
      const max = Math.min(Number(url.searchParams.get('max')) || 512 * 1024, 4 * 1024 * 1024);
      const result = await readText(file, max);
      return sendJson(res, 200, { path: file, ...result });
    }

    case '/api/thumb': {
      const file = resolveSafe(p);
      const st = await fsp.stat(file);
      const width = Math.min(Math.max(Number(url.searchParams.get('w')) || 420, 80), 1200);
      const thumb = await thumbOf(file, st, width);
      res.writeHead(200, {
        'Content-Type': thumb.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
        'Cache-Control': 'public, max-age=604800, immutable',
      });
      return fs.createReadStream(thumb).pipe(res);
    }

    case '/api/convert': {
      const file = resolveSafe(p);
      const st = await fsp.stat(file);
      const pdf = await officeToPdf(file, st);
      const name = path.basename(file) + '.pdf';
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': "inline; filename*=UTF-8''" + encodeURIComponent(name),
        'Cache-Control': 'private, max-age=3600',
      });
      return fs.createReadStream(pdf).pipe(res);
    }

    case '/api/archive': {
      const file = resolveSafe(p);
      const entries = await listArchive(file);
      return sendJson(res, 200, { entries, truncated: entries.length >= 5000 });
    }

    case '/api/search': {
      const dir = resolveSafe(p || '/');
      const q = (url.searchParams.get('q') || '').trim();
      if (q.length < 2) throw new HttpError(400, '至少输入 2 个字符');
      const limit = Math.min(Number(url.searchParams.get('limit')) || 200, 500);
      const results = await searchFiles(dir, q, limit);
      return sendJson(res, 200, { root: dir, query: q, results, truncated: results.length >= limit });
    }

    case '/api/password': {
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      if (!safeEqual(body?.current || '', cfg.password)) throw new HttpError(401, '当前密码不正确');
      const next = typeof body?.next === 'string' ? body.next.trim() : '';
      if (next.length < 6) throw new HttpError(400, '新密码至少 6 个字符');
      if (next.length > 128) throw new HttpError(400, '新密码过长');
      cfg.password = next;
      // 轮换签名密钥：其他设备上的登录态立即失效
      cfg.secret = crypto.randomBytes(32).toString('hex');
      saveConfig(cfg);
      setCookie(res, makeToken());
      return sendJson(res, 200, { ok: true });
    }

    case '/api/appearance': {
      if (req.method === 'GET') {
        return sendJson(res, 200, appearancePayload());
      }
      if (req.method === 'POST') {
        let body;
        try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
        if (!body || typeof body !== 'object') throw new HttpError(400, '请求格式错误');
        writeSettings(body);
        return sendJson(res, 200, { ok: true, ...appearancePayload() });
      }
      throw new HttpError(405, '不支持的请求方法');
    }

    case '/api/bing': {
      const bing = await getBingWallpaper();
      return sendJson(res, 200, {
        ok: true,
        url: bing.url,
        date: bing.date,
        title: bing.title,
        copyright: bing.copyright,
      });
    }

    case '/api/bing/image': {
      const date = String(url.searchParams.get('d') || '');
      let file = '';
      if (/^[0-9]{8}$/.test(date)) {
        const candidate = path.join(CACHE_DIR, 'bing-' + date + '.jpg');
        if (fs.existsSync(candidate)) file = candidate;
      }
      if (!file) {
        const bing = await getBingWallpaper();
        file = bing.file;
      }
      const st = await fsp.stat(file);
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': st.size,
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      return fs.createReadStream(file).pipe(res);
    }

    case '/api/background/image': {
      const id = String(url.searchParams.get('id') || '');
      const item = getCustomBackground(id);
      if (!item || item.legacy) throw new HttpError(404, '背景图片不存在');
      const st = await fsp.stat(item.file);
      res.writeHead(200, {
        'Content-Type': item.mime || 'image/jpeg',
        'Content-Length': st.size,
        'Cache-Control': 'no-cache',
      });
      return fs.createReadStream(item.file).pipe(res);
    }

    case '/api/background/history': {
      const settings = readSettings();
      return sendJson(res, 200, {
        custom: listCustomBackgrounds(),
        bing: listBingBackgrounds(),
        active: { mode: settings.bgMode, customId: settings.bgCustomId, bingDate: settings.bgBingDate },
        bgUrl: appearancePayload().bgUrl,
      });
    }

    case '/api/background/select': {
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      if (body?.mode === 'custom') {
        const item = getCustomBackground(String(body?.id || ''));
        if (!item) throw new HttpError(404, '背景图片不存在');
        writeSettings({ bgMode: 'custom', bgCustomId: item.id, bgBingDate: null });
      } else if (body?.mode === 'bing') {
        const date = String(body?.date || '');
        if (date && !/^[0-9]{8}$/.test(date)) throw new HttpError(400, '日期格式错误');
        writeSettings({ bgMode: 'bing', bgBingDate: date || null, bgCustomId: null });
      } else {
        throw new HttpError(400, '无效的背景类型');
      }
      return sendJson(res, 200, { ok: true, ...appearancePayload() });
    }

    case '/api/background': {
      if (req.method === 'GET') {
        const settings = readSettings();
        const item = getCustomBackground(settings.bgCustomId) || getCustomBackground(listCustomBackgrounds()[0]?.id);
        const file = item?.file || (fs.existsSync(BACKGROUND_FILE) ? BACKGROUND_FILE : '');
        if (!file) throw new HttpError(404, '还没有设置背景图片');
        let mime = item?.mime || 'image/jpeg';
        if (!item && fs.existsSync(BACKGROUND_META)) {
          try { mime = JSON.parse(fs.readFileSync(BACKGROUND_META, 'utf8')).mime || mime; } catch {}
        }
        res.writeHead(200, {
          'Content-Type': mime,
          'Cache-Control': 'no-cache',
          'Content-Length': fs.statSync(file).size,
        });
        return fs.createReadStream(file).pipe(res);
      }
      if (req.method === 'POST') {
        const declared = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        if (!declared.startsWith('image/')) throw new HttpError(415, '请上传图片文件');
        const buf = await readRawBody(req, 8 * 1024 * 1024);
        const info = sniffImage(buf);
        if (!info) throw new HttpError(415, '无法识别的图片格式（支持 PNG / JPEG / WebP / GIF / AVIF）');
        const id = addCustomBackground(buf, info);
        writeSettings({ bgMode: 'custom', bgCustomId: id, bgBingDate: null });
        return sendJson(res, 200, { ok: true, id, url: '/api/background/image?id=' + encodeURIComponent(id), size: buf.length });
      }
      if (req.method === 'DELETE') {
        const settings = readSettings();
        const item = getCustomBackground(settings.bgCustomId);
        if (item && !item.legacy) {
          try { fs.rmSync(item.file, { force: true }); } catch {}
          writeBackgroundIndex(readBackgroundIndex().filter((it) => it.id !== item.id));
        }
        if (item?.legacy || (!item && fs.existsSync(BACKGROUND_FILE))) {
          fs.rmSync(BACKGROUND_FILE, { force: true });
          fs.rmSync(BACKGROUND_META, { force: true });
        }
        const next = listCustomBackgrounds()[0] || null;
        writeSettings({ bgMode: 'custom', bgCustomId: next?.id || null, bgBingDate: null });
        return sendJson(res, 200, { ok: true });
      }
      throw new HttpError(405, '不支持的请求方法');
    }

    case '/api/transfer': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      const source = resolveLexical(body?.source);
      const targetDir = resolveSafe(body?.targetDir);
      const tstat = await fsp.stat(targetDir);
      if (!tstat.isDirectory()) throw new HttpError(400, '目标不是目录');
      const sstat = await fsp.lstat(source);
      if (sstat.isDirectory() && (targetDir === source || targetDir.startsWith(source + path.sep))) {
        throw new HttpError(400, '不能把文件夹复制或移动到它自己里面');
      }
      const mode = body?.mode === 'cut' ? 'cut' : 'copy';
      if (mode === 'cut' && isProtectedTarget(source)) throw new HttpError(403, '这个路径受保护，不能移动');
      const name = path.basename(source);
      let target = path.join(targetDir, name);
      let renamed = false;
      if (await exists(target)) {
        const next = availableName(targetDir, name);
        target = path.join(targetDir, next);
        renamed = true;
      }
      try {
        if (mode === 'cut') await movePath(source, target);
        else await fsp.cp(source, target, { recursive: true, preserveTimestamps: true, errorOnExist: true, force: false });
      } catch (e) {
        throw fsError(e);
      }
      return sendJson(res, 200, { ok: true, path: target, name: path.basename(target), renamed, mode });
    }

    case '/api/trash': {
      if (req.method === 'GET') {
        await fsp.mkdir(TRASH_DIR, { recursive: true });
        const dirs = await fsp.readdir(TRASH_DIR, { withFileTypes: true });
        const items = [];
        for (const d of dirs) {
          if (!d.isDirectory()) continue;
          try {
            const meta = JSON.parse(await fsp.readFile(path.join(TRASH_DIR, d.name, 'meta.json'), 'utf8'));
            items.push(meta);
          } catch {}
        }
        items.sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
        return sendJson(res, 200, { items });
      }
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      const source = resolveLexical(body?.path);
      if (isProtectedTarget(source)) throw new HttpError(403, '这个路径受保护，不能删除');
      if (source === TRASH_DIR || source.startsWith(TRASH_DIR + path.sep)) throw new HttpError(403, '不能把回收站移入回收站');
      let st;
      try { st = await fsp.lstat(source); } catch { throw new HttpError(404, '路径不存在'); }
      const id = Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex');
      const dir = path.join(TRASH_DIR, id);
      await fsp.mkdir(dir, { recursive: true });
      const meta = {
        id,
        name: path.basename(source),
        originalPath: source,
        deletedAt: Date.now(),
        type: st.isDirectory() && !st.isSymbolicLink() ? 'dir' : 'file',
        size: st.isDirectory() ? 0 : st.size,
      };
      try {
        await movePath(source, path.join(dir, 'item'));
        await fsp.writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2));
      } catch (e) {
        await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
        throw fsError(e);
      }
      return sendJson(res, 200, { ok: true, item: meta });
    }

    case '/api/trash/restore': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      const id = String(body?.id || '');
      if (!/^[a-z0-9-]+$/.test(id)) throw new HttpError(400, '无效的回收站条目');
      const dir = path.join(TRASH_DIR, id);
      let meta;
      try { meta = JSON.parse(await fsp.readFile(path.join(dir, 'meta.json'), 'utf8')); } catch { throw new HttpError(404, '回收站条目不存在'); }
      if (!isInsideRoots(meta.originalPath)) throw new HttpError(403, '原路径不在允许的范围内');
      const parent = path.dirname(meta.originalPath);
      await fsp.mkdir(parent, { recursive: true });
      let target = meta.originalPath;
      let renamed = false;
      if (await exists(target)) {
        target = path.join(parent, availableName(parent, path.basename(target)));
        renamed = true;
      }
      try {
        await movePath(path.join(dir, 'item'), target);
        await fsp.rm(dir, { recursive: true, force: true });
      } catch (e) {
        throw fsError(e);
      }
      return sendJson(res, 200, { ok: true, path: target, renamed });
    }

    case '/api/trash/purge': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      if (body?.all === true) {
        await fsp.rm(TRASH_DIR, { recursive: true, force: true });
        await fsp.mkdir(TRASH_DIR, { recursive: true });
        return sendJson(res, 200, { ok: true });
      }
      const id = String(body?.id || '');
      if (!/^[a-z0-9-]+$/.test(id)) throw new HttpError(400, '无效的回收站条目');
      await fsp.rm(path.join(TRASH_DIR, id), { recursive: true, force: true });
      return sendJson(res, 200, { ok: true });
    }

    case '/api/create': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      if (typeof body?.path !== 'string' || !path.isAbsolute(body.path)) throw new HttpError(400, '需要绝对路径');
      const type = body.type === 'dir' ? 'dir' : 'file';
      const target = path.resolve(body.path);
      const base = resolveSafe(path.dirname(target));
      const name = checkName(path.basename(target));
      const full = path.join(base, name);
      if (fs.existsSync(full)) throw new HttpError(409, '已存在同名文件或文件夹');
      try {
        if (type === 'dir') await fsp.mkdir(full, { mode: 0o755 });
        else await fsp.writeFile(full, typeof body.content === 'string' ? body.content : '', { flag: 'wx', mode: 0o644 });
      } catch (e) {
        throw fsError(e);
      }
      return sendJson(res, 200, { ok: true, path: full, type });
    }

    case '/api/delete': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      if (typeof body?.path !== 'string' || !path.isAbsolute(body.path)) throw new HttpError(400, '需要绝对路径');
      const lexical = path.resolve(body.path);
      const parent = resolveSafe(path.dirname(lexical));
      const name = checkName(path.basename(lexical));
      const target = path.join(parent, name);
      if (isProtectedTarget(target)) throw new HttpError(403, '这个目录受保护，不能删除');
      let st;
      try { st = await fsp.lstat(target); } catch { throw new HttpError(404, '路径不存在'); }
      try {
        if (st.isDirectory() && !st.isSymbolicLink()) await fsp.rm(target, { recursive: true, force: false });
        else await fsp.unlink(target);
      } catch (e) {
        throw fsError(e);
      }
      return sendJson(res, 200, { ok: true, path: target });
    }

    case '/api/upload': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      const dir = resolveSafe(p);
      const dirStat = await fsp.stat(dir);
      if (!dirStat.isDirectory()) throw new HttpError(400, '上传目标不是目录');
      const name = checkName(url.searchParams.get('name'));
      const overwrite = url.searchParams.get('overwrite') === '1';
      const target = path.join(dir, name);
      let existing = null;
      try { existing = await fsp.lstat(target); } catch {}
      if (existing && !overwrite) throw new HttpError(409, '已存在同名文件，是否覆盖？');
      if (existing && existing.isDirectory()) throw new HttpError(409, '同名路径是一个文件夹');

      const maxBytes = Math.max(1, Number(cfg.maxUploadMB) || 2048) * 1024 * 1024;
      const declared = Number(req.headers['content-length'] || 0);
      if (declared && declared > maxBytes) throw new HttpError(413, '文件超过上传上限 ' + Math.round(maxBytes / 1024 / 1024) + 'MB');

      const tmp = path.join(dir, '.filedeck-upload-' + crypto.randomBytes(8).toString('hex'));
      let written = 0;
      try {
        written = await new Promise((resolve, reject) => {
          const ws = fs.createWriteStream(tmp, { flags: 'wx', mode: 0o644 });
          let failed = false;
          const fail = (err) => {
            if (failed) return;
            failed = true;
            req.unpipe(ws);
            ws.destroy();
            fsp.rm(tmp, { force: true }).catch(() => {});
            reject(err instanceof HttpError ? err : fsError(err));
          };
          req.on('data', (chunk) => {
            written += chunk.length;
            if (written > maxBytes) fail(new HttpError(413, '文件超过上传上限 ' + Math.round(maxBytes / 1024 / 1024) + 'MB'));
          });
          req.on('aborted', () => fail(new HttpError(400, '上传中断')));
          ws.on('error', fail);
          ws.on('finish', () => { if (!failed) resolve(written); });
          req.pipe(ws);
        });
        await fsp.rename(tmp, target);
      } catch (e) {
        await fsp.rm(tmp, { force: true }).catch(() => {});
        throw e;
      }
      try { await fsp.chmod(target, 0o644); } catch {}
      return sendJson(res, 200, { ok: true, path: target, name, size: written });
    }

    case '/api/download-zip': {
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      if (!HAS_ZIP) throw new HttpError(503, '本机未安装 zip，无法打包下载（sudo apt install zip）');
      let body;
      try {
        body = await readBodyJsonOrForm(req, 1024 * 1024);
      } catch (e) {
        throw e instanceof HttpError ? e : new HttpError(400, '请求格式错误');
      }
      let raw = body?.paths;
      if (typeof raw === 'string') {
        try { raw = JSON.parse(raw); } catch { throw new HttpError(400, 'paths 格式错误'); }
      }
      if (!Array.isArray(raw) || raw.length === 0) throw new HttpError(400, '请选择要下载的文件或文件夹');
      if (raw.length > 1000) throw new HttpError(400, '一次最多打包 1000 项');
      const files = [];
      for (const item of raw) {
        if (typeof item !== 'string') throw new HttpError(400, 'paths 格式错误');
        // 先用 realpath 校验软链接目标在白名单内；再用词法路径保留用户看到的文件名。
        // 不能同时用 zip -y：-y 不支持把归档写到管道（stdout）。
        resolveSafe(item);
        files.push(resolveLexical(item));
      }
      const parents = new Set(files.map((f) => path.dirname(f)));
      if (parents.size !== 1) throw new HttpError(400, '请选择同一目录下的项目');
      const root = [...parents][0];
      if (!isInsideRoots(root)) throw new HttpError(403, '该路径不在允许浏览的范围内');

      const names = files.map((f) => './' + path.basename(f));
      const now = new Date();
      const pad2 = (n) => String(n).padStart(2, '0');
      const stamp = '' + now.getFullYear() + pad2(now.getMonth() + 1) + pad2(now.getDate()) + '-' + pad2(now.getHours()) + pad2(now.getMinutes());
      const base = files.length === 1 ? path.basename(files[0]) : 'FileDeck-selection';
      const zipName = base.replace(/\.zip$/i, '') + (files.length === 1 ? '' : '-' + stamp) + '.zip';

      // zip -y 把软链接按链接本身写入，不跟随到 roots 白名单之外；
      // -y 不支持写到 stdout 管道，所以先写缓存临时文件，完成后再流给浏览器。
      const tmpZip = path.join(CACHE_DIR, 'download-' + crypto.randomBytes(12).toString('hex') + '.zip');
      let zipErr = '';
      let zipDone = false;
      const zip = spawn('zip', ['-r', '-q', '-y', tmpZip, ...names], { cwd: root });
      res.on('close', () => {
        if (!res.writableEnded) {
          if (!zipDone) { try { zip.kill('SIGKILL'); } catch {} }
          fsp.rm(tmpZip, { force: true }).catch(() => {});
        }
      });
      const code = await new Promise((resolve) => {
        zip.stderr.on('data', (d) => {
          zipErr += d.toString();
          if (zipErr.length > 4000) zipErr = zipErr.slice(-4000);
        });
        zip.on('error', (err) => {
          console.error('[zip]', err);
          zipDone = true;
          resolve(-1);
        });
        zip.on('close', (exitCode) => {
          zipDone = true;
          resolve(exitCode);
        });
      });
      if (code !== 0) {
        await fsp.rm(tmpZip, { force: true }).catch(() => {});
        console.warn('[zip] exit ' + code + ': ' + zipErr.trim().slice(0, 500));
        throw new HttpError(500, '打包失败：' + (zipErr.trim().slice(0, 300) || ('zip exit ' + code)));
      }
      const zipStat = await fsp.stat(tmpZip);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Length': zipStat.size,
        'Content-Disposition': 'attachment; filename="FileDeck.zip"; filename*=UTF-8\'\'' + encodeURIComponent(zipName),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      const zipStream = fs.createReadStream(tmpZip);
      zipStream.on('error', () => {
        try { res.destroy(); } catch {}
        fsp.rm(tmpZip, { force: true }).catch(() => {});
      });
      res.on('close', () => { fsp.rm(tmpZip, { force: true }).catch(() => {}); });
      zipStream.pipe(res);
      return;
    }

    case '/api/compress': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      if (!HAS_ZIP) throw new HttpError(503, '本机未安装 zip，无法创建压缩文件（sudo apt install zip）');
      let body;
      try { body = JSON.parse(await readBody(req, 1024 * 1024)); } catch { throw new HttpError(400, '请求格式错误'); }
      if (!Array.isArray(body?.paths) || body.paths.length === 0) throw new HttpError(400, '请选择要压缩的文件或文件夹');
      if (body.paths.length > 1000) throw new HttpError(400, '一次最多压缩 1000 项');
      const files = [];
      for (const item of body.paths) {
        if (typeof item !== 'string') throw new HttpError(400, 'paths 格式错误');
        resolveSafe(item);
        files.push(resolveLexical(item));
      }
      const parents = new Set(files.map((f) => path.dirname(f)));
      if (parents.size !== 1) throw new HttpError(400, '请选择同一目录下的项目');
      const root = [...parents][0];
      if (!isInsideRoots(root)) throw new HttpError(403, '该路径不在允许浏览的范围内');
      const name = checkName(body?.name);
      const finalName = /\.zip$/i.test(name) ? name : name + '.zip';
      if (finalName.length > 255) throw new HttpError(400, '压缩文件名过长');
      const target = path.join(root, finalName);
      if (fs.existsSync(target)) throw new HttpError(409, '已存在同名文件：' + finalName);
      const names = files.map((f) => './' + path.basename(f));
      try {
        await runTool('zip', ['-r', '-q', '-y', target, ...names], { cwd: root });
      } catch (e) {
        await fsp.rm(target, { force: true }).catch(() => {});
        throw e;
      }
      return sendJson(res, 200, { ok: true, path: target, name: finalName });
    }

    case '/api/rename': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      const source = resolveLexical(body?.path);
      if (isProtectedTarget(source)) throw new HttpError(403, '这个路径受保护，不能重命名');
      const name = checkName(body?.name);
      const target = path.join(path.dirname(source), name);
      if (target === source) return sendJson(res, 200, { ok: true, path: source, name });
      let st;
      try { st = await fsp.lstat(source); } catch { throw new HttpError(404, '路径不存在'); }
      if (fs.existsSync(target)) throw new HttpError(409, '已存在同名文件或文件夹');
      try {
        await fsp.rename(source, target);
      } catch (e) {
        throw fsError(e);
      }
      return sendJson(res, 200, { ok: true, path: target, name });
    }

    case '/api/extract': {
      assertWritable();
      if (req.method !== 'POST') throw new HttpError(405, '不支持的请求方法');
      if (!CAPS.archive) throw new HttpError(503, '本机未安装 7z，无法解压（sudo apt install p7zip-full）');
      let body;
      try { body = JSON.parse(await readBody(req)); } catch { throw new HttpError(400, '请求格式错误'); }
      const archive = resolveSafe(body?.path);
      const st = await fsp.stat(archive);
      if (st.isDirectory()) throw new HttpError(400, '这是一个目录，不是压缩文件');
      const target = resolveTargetDir(body?.targetDir);
      const entries = await inspectArchive(archive);
      for (const entry of entries) {
        const p = String(entry.path || '').replace(/\\/g, '/');
        if (!p) continue;
        if (p.startsWith('/') || /^[a-zA-Z]:/.test(p) || p.split('/').includes('..')) {
          throw new HttpError(400, '压缩包包含非法路径，已拒绝解压：' + p.slice(0, 120));
        }
        if (entry.symbolic) {
          throw new HttpError(400, '压缩包包含软链接，出于安全考虑暂不支持解压');
        }
      }
      try {
        await fsp.mkdir(target, { recursive: true });
      } catch (e) {
        throw fsError(e);
      }
      await runTool('7z', ['x', '-y', '-bd', '-o' + target, '--', archive], { timeout: 10 * 60 * 1000 });
      return sendJson(res, 200, { ok: true, target, extracted: entries.length });
    }

    case '/api/file':
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, '不支持的请求方法');
      return serveFile(req, res, url);

    default:
      throw new HttpError(404, '接口不存在');
  }
}

/* --------------------------------- server -------------------------------- */

const serverSockets = new Set();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else if (url.pathname.startsWith('/raw/')) {
      if (!authed(req)) throw new HttpError(401, '请先登录');
      const rawPath = decodeURIComponent(url.pathname.slice(4));
      const u = new URL('http://localhost/?path=' + encodeURIComponent(rawPath));
      await serveFile(req, res, u);
    } else if (url.pathname === '/healthz') {
      sendJson(res, 200, { ok: true });
    } else {
      await serveStatic(req, res, url.pathname);
    }
  } catch (err) {
    if (res.headersSent) { res.destroy(); return; }
    sendError(res, err);
  }
});

server.on('connection', (socket) => {
  serverSockets.add(socket);
  socket.on('close', () => serverSockets.delete(socket));
});

/* -------------------------------- terminal -------------------------------- */

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
const terminalSessions = new Map();

server.on('upgrade', (req, socket, head) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { socket.destroy(); return; }
  if (url.pathname !== '/term') { socket.destroy(); return; }
  if (!authed(req)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  if (cfg.readOnly) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) { socket.destroy(); return; }
    } catch { socket.destroy(); return; }
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
});

wss.on('connection', async (ws) => {
  const shell = process.env.SHELL || '/bin/bash';
  let term = null;
  let alive = true;
  const heartbeat = setInterval(() => {
    if (ws.readyState !== 1) return;
    if (!alive) {
      try { ws.terminate(); } catch {}
      return;
    }
    alive = false;
    try { ws.ping(); } catch {}
  }, 25000);
  ws.on('pong', () => { alive = true; });
  terminalSessions.set(ws, () => { try { term?.kill(); } catch {} });
  const send = (data) => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'data', data }));
  };

  try {
    const mod = await import('node-pty');
    const pty = mod.default || mod;
    term = pty.spawn(shell, [], {
      name: 'xterm-256color',
      cols: 100,
      rows: 30,
      cwd: os.homedir(),
      env: { ...process.env, TERM: 'xterm-256color' },
    });
    term.onData(send);
    term.onExit(() => { try { ws.close(); } catch {} });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (msg.type === 'input' && typeof msg.data === 'string') term.write(msg.data);
      else if (msg.type === 'resize') {
        const cols = Math.max(20, Math.min(300, Number(msg.cols) || 100));
        const rows = Math.max(5, Math.min(120, Number(msg.rows) || 30));
        term.resize(cols, rows);
      } else if (msg.type === 'ping' && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    });
  } catch (err) {
    console.warn('[term] node-pty 不可用，使用 script 回退：' + err.message);
    term = spawn('script', ['-qfc', shell, '/dev/null'], {
      cwd: os.homedir(),
      env: { ...process.env, TERM: 'xterm-256color' },
    });
    term.stdout.on('data', (b) => send(b.toString('utf8')));
    term.stderr.on('data', (b) => send(b.toString('utf8')));
    term.on('error', () => { try { ws.close(); } catch {} });
    term.on('exit', () => { try { ws.close(); } catch {} });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (msg.type === 'input' && typeof msg.data === 'string') term.stdin.write(msg.data);
      else if (msg.type === 'ping' && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    });
  }

  const cleanup = () => {
    clearInterval(heartbeat);
    terminalSessions.delete(ws);
    try { term?.kill(); } catch {}
  };
  ws.on('close', cleanup);
  ws.on('error', cleanup);
  ws.send(JSON.stringify({ type: 'ready', shell }));
});

server.requestTimeout = 10 * 60 * 1000;
server.headersTimeout = 60 * 1000;

server.listen(cfg.port, cfg.host, () => {
  const urls = ['http://127.0.0.1:' + cfg.port];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) urls.push('http://' + ni.address + ':' + cfg.port);
    }
  }
  console.log('\n  ' + cfg.appName + ' 已启动');
  console.log('  ' + '─'.repeat(46));
  console.log('  本机:   ' + urls[0]);
  for (const u of urls.slice(1)) console.log('  局域网: ' + u);
  console.log('  密码:   ' + cfg.password + '   （config.json 可改）');
  console.log('  配置:   ' + CONFIG_PATH);
  console.log('  ' + '─'.repeat(46));
  if (urls[1] && process.stdout.isTTY) {
    console.log('\n  手机扫码打开（同一局域网）：\n');
    qrcode.generate(urls[1], { small: true });
  }
  console.log('');
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error('\n  ✗ 端口 ' + cfg.port + ' 已被占用，请修改 config.json 的 port，或先停掉占用它的进程。');
  } else {
    console.error('\n  ✗ HTTP 服务启动失败：', err);
  }
  process.exit(1);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\n  收到 ' + signal + '，正在关闭 FileDeck…');
  for (const kill of terminalSessions.values()) kill();
  terminalSessions.clear();
  try { wss.close(); } catch {}
  for (const ws of wss.clients) { try { ws.terminate(); } catch {} }
  const force = setTimeout(() => process.exit(0), 3000);
  force.unref();
  try {
    server.close(() => process.exit(0));
  } catch {
    process.exit(0);
  }
  if (typeof server.closeAllConnections === 'function') {
    try { server.closeAllConnections(); } catch {}
  }
  for (const socket of serverSockets) { try { socket.destroy(); } catch {} }
  serverSockets.clear();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGHUP', () => shutdown('SIGHUP'));
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
  shutdown('uncaughtException');
});