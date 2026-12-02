import type { ArchiveEntry, Config, Entry, ListResponse, Meta } from './types';
import type { LayoutConfig } from './layout';

export interface FavoriteItem {
  id: string;
  label: string;
  path: string;
}

export interface BackgroundHistoryItem {
  id?: string;
  date?: string;
  url: string;
  mime?: string;
  created: number;
}

export interface AppearanceSettings {
  configured: boolean;
  theme: 'dark' | 'light';
  accent: string;
  enFont: string;
  zhFont: string;
  weight: number;
  fontScale: number;
  colorize: boolean;
  fileColors: Record<string, string>;
  levelColors: Record<string, string>;
  layout: LayoutConfig | null;
  bgMode: 'custom' | 'bing';
  bgOpacity: number;
  bgCustomId: string | null;
  bgBingDate: string | null;
  bgUrl: string;
  hasCustomBackground: boolean;
  customBackgrounds: BackgroundHistoryItem[];
  bingBackgrounds: BackgroundHistoryItem[];
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin', ...init });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {}
    throw new ApiError(res.status, message);
  }
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  session: () => request<{ authed: boolean; appName: string }>('/api/session'),
  login: (password: string) =>
    request<{ ok: boolean }>('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/logout', { method: 'POST' }),
  config: () => request<Config>('/api/config'),
  list: (path: string) => request<ListResponse>('/api/list?path=' + encodeURIComponent(path)),
  meta: (path: string) => request<Meta>('/api/meta?path=' + encodeURIComponent(path)),
  usage: (path: string) => request<{ size: number; files: number; dirs: number }>('/api/usage?path=' + encodeURIComponent(path)),
  favorites: () => request<{ favorites: FavoriteItem[] }>('/api/favorites'),
  addFavorite: (path: string, label: string) =>
    request<{ ok: boolean; favorites: FavoriteItem[] }>('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, label }),
    }),
  updateFavorite: (id: string, path: string, label: string) =>
    request<{ ok: boolean; favorites: FavoriteItem[] }>('/api/favorites', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, path, label }),
    }),
  deleteFavorite: (id: string) =>
    request<{ ok: boolean; favorites: FavoriteItem[] }>('/api/favorites?id=' + encodeURIComponent(id), { method: 'DELETE' }),
  text: (path: string) => request<{ text: string; encoding: string; truncated: boolean; size: number }>(
    '/api/text?path=' + encodeURIComponent(path)
  ),
  archive: (path: string) => request<{ entries: ArchiveEntry[]; truncated: boolean }>(
    '/api/archive?path=' + encodeURIComponent(path)
  ),
  create: (path: string, type: 'file' | 'dir', content = '') =>
    request<{ ok: boolean; path: string; type: string }>('/api/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, type, content }),
    }),
  remove: (path: string) =>
    request<{ ok: boolean; path: string }>('/api/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    }),
  uploadFile: (dir: string, file: File, overwrite: boolean, onProgress?: (p: number) => void) =>
    new Promise<{ ok: boolean; path: string; name: string; size: number }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload?path=' + encodeURIComponent(dir) +
        '&name=' + encodeURIComponent(file.name) + (overwrite ? '&overwrite=1' : ''));
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
      };
      xhr.onload = () => {
        let data: any = {};
        try { data = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else reject(new ApiError(xhr.status, data.error || '上传失败'));
      };
      xhr.onerror = () => reject(new ApiError(0, '网络错误，上传中断'));
      xhr.send(file);
    }),
  compress: (paths: string[], name: string) =>
    request<{ ok: boolean; path: string; name: string }>('/api/compress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths, name }),
    }),
  rename: (path: string, name: string) =>
    request<{ ok: boolean; path: string; name: string }>('/api/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, name }),
    }),
  extract: (path: string, targetDir: string) =>
    request<{ ok: boolean; target: string; extracted: number }>('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, targetDir }),
    }),
  transfer: (source: string, targetDir: string, mode: 'copy' | 'cut') =>
    request<{ ok: boolean; path: string; name: string; renamed: boolean; mode: string }>('/api/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, targetDir, mode }),
    }),
  trash: (path: string) =>
    request<{ ok: boolean; item: import('./types').TrashItem }>('/api/trash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    }),
  trashList: () => request<{ items: import('./types').TrashItem[] }>('/api/trash'),
  trashRestore: (id: string) =>
    request<{ ok: boolean; path: string; renamed: boolean }>('/api/trash/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    }),
  trashPurge: (id?: string) =>
    request<{ ok: boolean }>('/api/trash/purge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(id ? { id } : { all: true }),
    }),
  changePassword: (current: string, next: string) =>
    request<{ ok: boolean }>('/api/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ current, next }),
    }),
  appearance: () => request<AppearanceSettings>('/api/appearance'),
  saveAppearance: (settings: Partial<AppearanceSettings>) =>
    request<{ ok: boolean } & AppearanceSettings>('/api/appearance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    }),
  backgroundHistory: () => request<{ custom: BackgroundHistoryItem[]; bing: BackgroundHistoryItem[]; active: { mode: 'custom' | 'bing'; customId: string | null; bingDate: string | null }; bgUrl: string }>('/api/background/history'),
  selectBackground: (payload: { mode: 'custom'; id: string } | { mode: 'bing'; date: string }) =>
    request<{ ok: boolean } & AppearanceSettings>('/api/background/select', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  bingWallpaper: () => request<{ ok: boolean; url: string; date: string; title: string; copyright: string }>('/api/bing'),
  uploadBackground: (file: File) =>
    fetch('/api/background', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(res.status, data.error || '上传失败');
      return data as { ok: boolean; id: string; url: string; size: number };
    }),
  deleteBackground: () => request<{ ok: boolean }>('/api/background', { method: 'DELETE' }),
  search: (path: string, q: string) => request<{ results: Entry[]; truncated: boolean }>(
    '/api/search?path=' + encodeURIComponent(path) + '&q=' + encodeURIComponent(q)
  ),
  rawPath: (path: string) => '/raw' + path.split('/').map(encodeURIComponent).join('/'),
  raw: (path: string, download = false) =>
    '/api/file?path=' + encodeURIComponent(path) + (download ? '&download=1' : ''),
  downloadZip: (paths: string[]) => {
    const frameName = 'fd-zip-frame-' + Date.now();
    const frame = document.createElement('iframe');
    frame.name = frameName;
    frame.style.display = 'none';
    document.body.appendChild(frame);
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/api/download-zip';
    form.target = frameName;
    form.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'paths';
    input.value = JSON.stringify(paths);
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
    window.setTimeout(() => { form.remove(); frame.remove(); }, 30 * 60 * 1000);
  },
  convert: (path: string) => '/api/convert?path=' + encodeURIComponent(path),
  thumb: (path: string, w = 420) =>
    '/api/thumb?path=' + encodeURIComponent(path) + '&w=' + w,
};