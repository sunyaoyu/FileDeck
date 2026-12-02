import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_PATH = process.env.FILEDECK_CONFIG || path.join(PROJECT_ROOT, 'config.json');
export const CACHE_DIR = process.env.FILEDECK_CACHE || path.join(os.homedir(), '.cache', 'filedeck');
export const DATA_DIR = process.env.FILEDECK_DATA || path.join(PROJECT_ROOT, 'data');
export const DIST_DIR = path.join(PROJECT_ROOT, 'dist');

const ADJ = ['amber', 'brisk', 'calm', 'coral', 'dusty', 'eager', 'fuzzy', 'gentle', 'hollow', 'ivory', 'jolly', 'keen', 'lunar', 'mellow', 'noble', 'olive', 'polar', 'quiet', 'rapid', 'silver', 'tidy', 'urban', 'vivid', 'warm', 'young', 'zesty'];
const NOUN = ['otter', 'panda', 'heron', 'maple', 'comet', 'raven', 'willow', 'ember', 'harbor', 'meadow', 'cactus', 'falcon', 'poppy', 'quartz', 'ripple', 'summit', 'tiger', 'viola', 'walnut', 'yarrow'];

function generatePassword() {
  const pick = (arr) => arr[crypto.randomInt(arr.length)];
  return `${pick(ADJ)}-${pick(NOUN)}-${crypto.randomInt(1000, 9999)}`;
}

export function loadConfig() {
  let cfg;
  if (fs.existsSync(CONFIG_PATH)) {
    cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } else {
    cfg = {
      host: '0.0.0.0',
      port: 8090,
      roots: ['/'],
      password: generatePassword(),
      secret: crypto.randomBytes(32).toString('hex'),
      readOnly: false,
      maxUploadMB: 2048,
      appName: 'FileDeck',
    };
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
    console.log('\n  已生成配置文件 config.json（权限 600）');
  }
  if (process.env.FILEDECK_PORT) cfg.port = Number(process.env.FILEDECK_PORT);
  if (process.env.FILEDECK_HOST) cfg.host = process.env.FILEDECK_HOST;
  if (!cfg.secret) {
    cfg.secret = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  }
  if (!Array.isArray(cfg.roots) || cfg.roots.length === 0) cfg.roots = ['/'];
  cfg.appName ||= 'FileDeck';
  cfg.readOnly = cfg.readOnly === true;
  return cfg;
}

export function ensureDirs() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(path.join(DATA_DIR, 'trash'), { recursive: true });
}

export function saveConfig(cfg) {
  const tmp = CONFIG_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, CONFIG_PATH);
}