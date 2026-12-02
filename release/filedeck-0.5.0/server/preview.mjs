import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { CACHE_DIR } from './config.mjs';
import { HttpError } from './paths.mjs';

/* ---------------------------------- mime --------------------------------- */

const MIME = {
  txt: 'text/plain; charset=utf-8', log: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8', markdown: 'text/markdown; charset=utf-8', rmd: 'text/markdown; charset=utf-8',
  json: 'application/json; charset=utf-8', jsonc: 'application/json; charset=utf-8',
  js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', cjs: 'text/javascript; charset=utf-8',
  ts: 'text/typescript; charset=utf-8', tsx: 'text/typescript; charset=utf-8', jsx: 'text/javascript; charset=utf-8',
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8', scss: 'text/x-scss; charset=utf-8', less: 'text/x-less; charset=utf-8',
  xml: 'application/xml; charset=utf-8', svg: 'image/svg+xml',
  yml: 'text/yaml; charset=utf-8', yaml: 'text/yaml; charset=utf-8', toml: 'text/toml; charset=utf-8',
  ini: 'text/plain; charset=utf-8', conf: 'text/plain; charset=utf-8', cfg: 'text/plain; charset=utf-8',
  sh: 'text/x-shellscript; charset=utf-8', bash: 'text/x-shellscript; charset=utf-8', zsh: 'text/x-shellscript; charset=utf-8',
  py: 'text/x-python; charset=utf-8', rb: 'text/x-ruby; charset=utf-8', go: 'text/x-go; charset=utf-8',
  rs: 'text/x-rust; charset=utf-8', java: 'text/x-java; charset=utf-8', c: 'text/x-c; charset=utf-8',
  h: 'text/x-c; charset=utf-8', cpp: 'text/x-c++; charset=utf-8', hpp: 'text/x-c++; charset=utf-8',
  sql: 'text/x-sql; charset=utf-8', php: 'text/x-php; charset=utf-8', vue: 'text/plain; charset=utf-8',
  csv: 'text/csv; charset=utf-8', tsv: 'text/tab-separated-values; charset=utf-8',
  pdf: 'application/pdf',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif',
  tif: 'image/tiff', tiff: 'image/tiff',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska',
  mov: 'video/quicktime', avi: 'video/x-msvideo', ogv: 'video/ogg', ts: 'video/mp2t',
  mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', oga: 'audio/ogg',
  m4a: 'audio/mp4', aac: 'audio/aac', opus: 'audio/ogg', wma: 'audio/x-ms-wma',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
  zip: 'application/zip', gz: 'application/gzip', tgz: 'application/gzip', bz2: 'application/x-bzip2',
  xz: 'application/x-xz', zst: 'application/zstd', '7z': 'application/x-7z-compressed', rar: 'application/vnd.rar',
  tar: 'application/x-tar',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation', rtf: 'application/rtf',
  epub: 'application/epub+zip', ipynb: 'application/x-ipynb+json',
  apk: 'application/vnd.android.package-archive', deb: 'application/vnd.debian.binary-package',
  iso: 'application/x-iso9660-image', bin: 'application/octet-stream', exe: 'application/octet-stream',
};

export function mimeFor(name) {
  const ext = path.extname(name).slice(1).toLowerCase();
  if (ext) return MIME[ext] || 'application/octet-stream';
  return 'application/octet-stream';
}
export function extOf(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.tar.gz')) return 'tar.gz';
  if (lower.endsWith('.tar.bz2')) return 'tar.bz2';
  if (lower.endsWith('.tar.xz')) return 'tar.xz';
  return path.extname(lower).slice(1);
}

/* --------------------------------- kinds --------------------------------- */

const GROUPS = {
  text: ['txt', 'log', 'text', 'out', 'err', 'nfo', 'rst', 'adoc'],
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'heic', 'heif', 'tif', 'tiff'],
  video: ['mp4', 'm4v', 'webm', 'mkv', 'mov', 'avi', 'ogv', 'mpg', 'mpeg', 'ts', 'flv', 'wmv'],
  audio: ['mp3', 'wav', 'flac', 'ogg', 'oga', 'm4a', 'aac', 'opus', 'wma'],
  code: ['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs', 'java', 'c', 'h', 'cpp', 'hpp', 'cc', 'cs', 'php', 'swift', 'kt', 'scala', 'lua', 'pl', 'r', 'jl', 'dart', 'ex', 'exs', 'clj', 'hs', 'zig', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'sql', 'vue', 'svelte', 'css', 'scss', 'less', 'html', 'htm', 'xml', 'json', 'jsonc', 'yml', 'yaml', 'toml', 'ini', 'conf', 'env', 'gitignore', 'dockerfile', 'makefile', 'cmake', 'gradle', 'tex'],
  docx: ['docx', 'doc', 'odt', 'rtf'],
  xlsx: ['xlsx', 'xls', 'ods'],
  pptx: ['pptx', 'ppt', 'odp'],
  archive: ['zip', 'tar', 'tar.gz', 'tgz', 'tar.bz2', 'tbz2', 'tar.xz', 'txz', 'gz', 'bz2', 'xz', 'zst', '7z', 'rar'],
  font: ['ttf', 'otf', 'woff', 'woff2'],
};

const KIND_BY_EXT = new Map();
for (const [kind, exts] of Object.entries(GROUPS)) for (const e of exts) KIND_BY_EXT.set(e, kind);

const TEXT_NAMES = new Set([
  'readme', 'license', 'licence', 'changelog', 'authors', 'contributors', 'copying',
  'makefile', 'dockerfile', 'rakefile', 'gemfile', 'procfile', 'cmakelists.txt',
  '.env', '.gitignore', '.gitattributes', '.dockerignore', '.editorconfig', '.npmrc',
  '.bashrc', '.zshrc', '.profile', '.vimrc', '.bash_profile', '.inputrc',
]);

export function kindOf(name, isDir = false) {
  if (isDir) return 'dir';
  const lower = name.toLowerCase();
  const ext = extOf(lower);
  if (!ext && TEXT_NAMES.has(lower)) return 'text';
  if (ext === 'md' || ext === 'markdown' || ext === 'mdx') return 'markdown';
  if (ext === 'rmd') return 'rmd';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'epub') return 'epub';
  if (ext === 'csv' || ext === 'tsv') return 'csv';
  if (ext === 'ipynb') return 'notebook';
  if (ext === 'svg') return 'image';
  if (ext === 'html' || ext === 'htm') return 'html';
  return KIND_BY_EXT.get(ext) || 'binary';
}

/* --------------------------------- stat ---------------------------------- */

export function modeString(mode) {
  const t = mode & 0o170000;
  const type = t === 0o040000 ? 'd' : t === 0o120000 ? 'l' : t === 0o010000 ? 'p' : t === 0o020000 ? 'c' : '-';
  const bits = ['r', 'w', 'x'];
  let s = type;
  for (let i = 8; i >= 0; i--) s += mode & (1 << i) ? bits[(8 - i) % 3] : '-';
  return s;
}

/* ---------------------------------- text --------------------------------- */

function trimIncompleteUtf8(buf) {
  let end = buf.length;
  let i = 0;
  while (i < 4 && end > 0) {
    const b = buf[end - 1];
    if ((b & 0xc0) === 0x80) { end--; i++; continue; }
    const need = b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1;
    if (end - 1 + need > buf.length) { end -= 1; break; }
    break;
  }
  return buf.subarray(0, end);
}

export function looksBinary(buf) {
  const n = Math.min(buf.length, 8192);
  let nul = 0;
  for (let i = 0; i < n; i++) if (buf[i] === 0) nul++;
  return n > 0 && nul / n > 0.01;
}

export function decode(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(buf.subarray(3)), encoding: 'utf-8' };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(buf.subarray(2)), encoding: 'utf-16le' };
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(buf.subarray(2)), encoding: 'utf-16be' };
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buf), encoding: 'utf-8' };
  } catch {}
  try {
    return { text: new TextDecoder('gb18030', { fatal: true }).decode(buf), encoding: 'gb18030' };
  } catch {}
  return { text: new TextDecoder('latin1').decode(buf), encoding: 'latin1' };
}

export async function readText(file, maxBytes = 512 * 1024) {
  const st = await fsp.stat(file);
  const readLen = Math.min(st.size, maxBytes + 4);
  const fh = await fsp.open(file, 'r');
  let buf;
  try {
    buf = Buffer.alloc(readLen);
    const { bytesRead } = await fh.read(buf, 0, readLen, 0);
    buf = buf.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
  if (looksBinary(buf)) {
    const err = new HttpError(415, '二进制文件，无法作为文本预览');
    err.binary = true;
    throw err;
  }
  const truncated = buf.length > maxBytes;
  if (truncated) buf = trimIncompleteUtf8(buf.subarray(0, maxBytes));
  const { text, encoding } = decode(buf);
  return { text, encoding, truncated, size: st.size, maxBytes };
}

/* -------------------------------- children ------------------------------- */

const cache = {
  key(file, st) {
    return crypto.createHash('sha1')
      .update(file + '|' + st.size + '|' + Math.floor(st.mtimeMs) + '|' + st.ino)
      .digest('hex').slice(0, 24);
  },
  path(name) { return path.join(CACHE_DIR, name); },
};

/* ------------------------------ conversion ------------------------------- */

function run(cmd, args, { timeout = 60000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(cmd + ' 超时')); }, timeout);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => {
      clearTimeout(timer);
      if (e && e.code === 'ENOENT') reject(new HttpError(503, '本机未安装 ' + cmd + '，无法处理该格式'));
      else reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ out, err });
      else reject(new Error((err || out || cmd + ' 失败').slice(0, 500)));
    });
  });
}

const LO_PROFILE = pathToFileURL(path.join(CACHE_DIR, 'lo-profile')).href;
let loChain = Promise.resolve();

export async function officeToPdf(file, st) {
  const key = cache.key(file, st) + '-' + extOf(file).replace(/[^a-z0-9]/g, '');
  const out = cache.path(key + '.pdf');
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return out;

  let release;
  const prev = loChain;
  loChain = new Promise((r) => { release = r; });
  try {
    await prev;
    if (fs.existsSync(out) && fs.statSync(out).size > 0) return out;
    const tmpDir = await fsp.mkdtemp(path.join(CACHE_DIR, 'conv-'));
    try {
      await run('soffice', [
        '--headless', '--norestore', '--nolockcheck', '--nodefault', '--nologo',
        '-env:UserInstallation=' + LO_PROFILE,
        '--convert-to', 'pdf', '--outdir', tmpDir, file,
      ], { timeout: 120000 });
      const produced = path.join(tmpDir, path.basename(file).replace(/\.[^.]+$/, '') + '.pdf');
      if (!fs.existsSync(produced)) {
        const files = (await fsp.readdir(tmpDir)).filter((f) => f.toLowerCase().endsWith('.pdf'));
        if (!files.length) throw new Error('转换失败：没有生成 PDF');
        await fsp.rename(path.join(tmpDir, files[0]), out);
      } else {
        await fsp.rename(produced, out);
      }
      return out;
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  } finally {
    release();
  }
}

export async function thumbOf(file, st, width = 420) {
  const kind = kindOf(path.basename(file));
  const ext = kind === 'pdf' ? '.png' : '.jpg';
  const key = cache.key(file, st) + '-' + width + ext;
  const out = cache.path('thumb-' + key);
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return out;

  if (kind === 'image') {
    await run('ffmpeg', ['-y', '-v', 'error', '-i', file,
      '-vf', "scale=w='min(iw," + width + ")':h=-2", '-frames:v', '1', '-q:v', '4', out], { timeout: 30000 });
  } else if (kind === 'video') {
    await run('ffmpeg', ['-y', '-v', 'error', '-ss', '1', '-i', file,
      '-vf', "scale=w='min(iw," + width + ")':h=-2", '-frames:v', '1', '-q:v', '4', out], { timeout: 40000 });
  } else if (kind === 'pdf') {
    await run('pdftoppm', ['-png', '-f', '1', '-l', '1', '-singlefile',
      '-scale-to-x', String(width), '-scale-to-y', '-1', file, out.replace(/\.png$/, '')], { timeout: 30000 });
  } else {
    throw new HttpError(404, '该类型没有缩略图');
  }
  return out;
}

/* -------------------------------- archive -------------------------------- */

export async function listArchive(file) {
  const { out } = await run('7z', ['l', '-slt', '-bd', '--', file], { timeout: 60000 });
  const blocks = out.split(/\r?\n\s*\r?\n/);
  const entries = [];
  for (const block of blocks) {
    const kv = {};
    for (const line of block.split(/\r?\n/)) {
      const i = line.indexOf(' = ');
      if (i > 0) kv[line.slice(0, i)] = line.slice(i + 3);
    }
    if (!kv.Path) continue;
    if (kv.Type === 'zip' || kv.Type === '7z' || kv.Type === 'tar' || kv.Type === 'gzip' || kv.Type === 'Rar' || kv.Type === 'xz' || kv.Type === 'bzip2') continue;
    const isDir = kv.Folder === '+';
    entries.push({
      path: kv.Path,
      size: Number(kv.Size || 0),
      packed: Number(kv['Packed Size'] || 0),
      modified: kv.Modified || '',
      isDir,
    });
    if (entries.length >= 5000) break;
  }
  return entries;
}

/* --------------------------------- search -------------------------------- */

export async function inspectArchive(file) {
  const { out } = await run('7z', ['l', '-slt', '-bd', '--', file], { timeout: 60000 });
  const blocks = out.split(/\r?\n\s*\r?\n/);
  const entries = [];
  for (const block of blocks) {
    const kv = {};
    for (const line of block.split(/\r?\n/)) {
      const i = line.indexOf(' = ');
      if (i > 0) kv[line.slice(0, i)] = line.slice(i + 3);
    }
    if (!kv.Path || kv.Type) continue;
    entries.push({
      path: kv.Path,
      folder: kv.Folder === '+',
      size: Number(kv.Size || 0),
      attributes: kv.Attributes || '',
      symbolic: /^l/i.test((kv.Attributes || '').trim()) || Boolean(kv['Symbolic Link']),
    });
  }
  return entries;
}

export async function searchFiles(root, query, limit = 200) {
  const q = query.toLowerCase();
  const results = [];
  const stack = [{ dir: root, depth: 0 }];
  let visited = 0;
  while (stack.length && results.length < limit && visited < 30000) {
    const { dir, depth } = stack.pop();
    let d;
    try { d = await fsp.opendir(dir); } catch { continue; }
    for await (const ent of d) {
      visited++;
      if (visited > 30000) break;
      if (ent.name.startsWith('.')) continue;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (depth < 8) stack.push({ dir: p, depth: depth + 1 });
      } else if (ent.name.toLowerCase().includes(q)) {
        let st;
        try { st = await fsp.lstat(p); } catch { continue; }
        results.push({
          name: ent.name, path: p, type: 'file', size: st.size, mtime: st.mtimeMs,
          kind: kindOf(ent.name, false),
        });
        if (results.length >= limit) break;
      }
    }
  }
  return results;
}

/* ---------------------------------- list --------------------------------- */

export async function listDir(dir) {
  let d;
  try { d = await fsp.opendir(dir); } catch (e) {
    if (e.code === 'EACCES') throw new HttpError(403, '没有权限读取该目录');
    throw new HttpError(500, '无法读取目录');
  }
  const raw = [];
  for await (const ent of d) {
    raw.push(ent);
    if (raw.length > 20000) break;
  }
  const entries = [];
  const CONCURRENCY = 32;
  for (let i = 0; i < raw.length; i += CONCURRENCY) {
    const slice = raw.slice(i, i + CONCURRENCY);
    const stats = await Promise.all(slice.map(async (ent) => {
      const p = path.join(dir, ent.name);
      try { return await fsp.stat(p); } catch { return null; }
    }));
    slice.forEach((ent, j) => {
      const st = stats[j];
      const broken = !st && ent.isSymbolicLink();
      const isDir = st ? st.isDirectory() : false;
      entries.push({
        name: ent.name,
        path: path.join(dir, ent.name),
        type: broken ? 'broken' : isDir ? 'dir' : 'file',
        isSymlink: ent.isSymbolicLink(),
        size: st ? st.size : 0,
        mtime: st ? st.mtimeMs : 0,
        kind: broken ? 'broken' : kindOf(ent.name, isDir),
      });
    });
  }
  entries.sort((a, b) => {
    const da = a.type === 'dir' ? 0 : 1;
    const db = b.type === 'dir' ? 0 : 1;
    if (da !== db) return da - db;
    return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
  });
  return entries;
}