import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './api';
import type { Config, Entry } from './types';
import { basename, dirname, joinPath, splitPath } from './utils';
import Sidebar from './components/Sidebar';
import FileList, { type SortKey } from './components/FileList';
import PreviewPane from './components/PreviewPane';
import Login from './components/Login';
import SearchResults from './components/SearchResults';
import SettingsPanel from './components/SettingsPanel';
import TrashPanel from './components/TrashPanel';
import TerminalPanel from './components/TerminalPanel';
const PdfStandalone = lazy(() => import('./preview/PdfViewer').then((m) => ({ default: m.PdfStandalone })));
import UploadToasts, { type UploadTask } from './components/UploadToasts';
import { CreateDialog, DeleteDialog, CompressDialog, RenameDialog, ExtractDialog, PropertiesDialog, LayoutDialog } from './components/Dialogs';
import { CLASSIC_LAYOUT, layoutError, loadLayout, normalizeLayout, saveLayout, type LayoutConfig } from './layout';
import {
  ChevronRight, CloseIcon, EditIcon, EyeIcon, GridIcon, ListIcon, MenuIcon, MoonIcon,
  PanelLeftIcon, PlusIcon, RefreshIcon, SearchIcon, SettingsIcon, SunIcon, TerminalIcon, TrashIcon, UploadIcon,
} from './components/Icons';
import {
  applyAccent, applyBackground, applyFonts, applyLevelColors, applyNameColors, applyScale,
} from './theme';

type Phase = 'loading' | 'login' | 'ready';

type GroupMode = 'none' | 'type' | 'mtime' | 'size';

interface EntryGroup { key: string; label: string; entries: Entry[] }

const TYPE_GROUPS: { key: string; label: string }[] = [
  { key: 'dir', label: '文件夹' },
  { key: 'image', label: '图片' },
  { key: 'video', label: '视频' },
  { key: 'audio', label: '音频' },
  { key: 'pdf', label: 'PDF' },
  { key: 'docx', label: 'Word / 文档' },
  { key: 'xlsx', label: '表格' },
  { key: 'pptx', label: '演示文稿' },
  { key: 'archive', label: '压缩包' },
  { key: 'code', label: '代码' },
  { key: 'web', label: '网页' },
  { key: 'markdown', label: 'Markdown' },
  { key: 'text', label: '文本 / 其他' },
  { key: 'broken', label: '失效链接' },
];

function typeGroupKey(e: Entry): string {
  if (e.type === 'broken') return 'broken';
  if (e.type === 'dir') return 'dir';
  if (e.kind === 'csv') return 'xlsx';
  if (e.kind === 'html') return 'web';
  if (e.kind === 'rmd') return 'markdown';
  if (['image', 'video', 'audio', 'pdf', 'docx', 'xlsx', 'pptx', 'archive', 'code', 'web', 'markdown', 'text'].includes(e.kind)) return e.kind;
  if (e.kind === 'notebook') return 'pptx';
  if (e.kind === 'font') return 'text';
  return 'text';
}

function groupEntries(entries: Entry[], mode: GroupMode): EntryGroup[] {
  if (!mode || mode === 'none') return [{ key: 'all', label: '', entries }];
  if (!entries.length) return [];
  if (mode === 'type') {
    const buckets = new Map<string, Entry[]>();
    for (const e of entries) {
      const k = typeGroupKey(e);
      const list = buckets.get(k) || [];
      list.push(e);
      buckets.set(k, list);
    }
    return TYPE_GROUPS.filter((g) => buckets.has(g.key)).map((g) => ({ ...g, entries: buckets.get(g.key)! }));
  }
  if (mode === 'mtime') {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const t0 = today.getTime();
    const buckets: EntryGroup[] = [
      { key: 'today', label: '今天', entries: [] },
      { key: 'yesterday', label: '昨天', entries: [] },
      { key: 'week', label: '最近 7 天', entries: [] },
      { key: 'month', label: '最近 30 天', entries: [] },
      { key: 'older', label: '更早', entries: [] },
    ];
    for (const e of entries) {
      const t = e.mtime;
      if (t >= t0) buckets[0].entries.push(e);
      else if (t >= t0 - 86400000) buckets[1].entries.push(e);
      else if (t >= t0 - 7 * 86400000) buckets[2].entries.push(e);
      else if (t >= t0 - 30 * 86400000) buckets[3].entries.push(e);
      else buckets[4].entries.push(e);
    }
    return buckets.filter((g) => g.entries.length);
  }
  const buckets: EntryGroup[] = [
    { key: 'dir', label: '文件夹', entries: [] },
    { key: 'empty', label: '空文件', entries: [] },
    { key: 'small', label: '小于 1 MB', entries: [] },
    { key: 'medium', label: '1–100 MB', entries: [] },
    { key: 'large', label: '100 MB–1 GB', entries: [] },
    { key: 'huge', label: '大于 1 GB', entries: [] },
  ];
  for (const e of entries) {
    if (e.type === 'dir') buckets[0].entries.push(e);
    else if (!e.size) buckets[1].entries.push(e);
    else if (e.size < 1024 * 1024) buckets[2].entries.push(e);
    else if (e.size < 100 * 1024 * 1024) buckets[3].entries.push(e);
    else if (e.size < 1024 * 1024 * 1024) buckets[4].entries.push(e);
    else buckets[5].entries.push(e);
  }
  return buckets.filter((g) => g.entries.length);
}

interface ClipItem { path: string; name: string }

interface SearchState {
  q: string;
  root: string;
  results: Entry[];
  loading: boolean;
  error?: string;
  truncated?: boolean;
}

interface CreateState { kind: 'file' | 'dir'; parent: string }

const LEGACY_ZH: Record<string, string> = { serif: 'song', kai: 'kai', mono: 'mono', sans: 'hei' };

function storedEnFont(): string {
  const explicit = localStorage.getItem('fd-font-en');
  if (explicit) return explicit;
  return localStorage.getItem('fd-font') === 'mono' ? 'monaco' : 'system';
}
function storedZhFont(): string {
  const explicit = localStorage.getItem('fd-font-zh');
  if (explicit) return explicit;
  return LEGACY_ZH[localStorage.getItem('fd-font') || ''] || 'system';
}
function storedFileColors(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem('fd-file-colors') || '{}'); } catch { return {}; }
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [config, setConfig] = useState<Config | null>(null);
  const [path, setPath] = useState('/');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const selectionAnchor = useRef<string | null>(null);
  const marqueeBase = useRef<Set<string>>(new Set());
  const marqueeActive = useRef(false);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  const [groupBy, setGroupBy] = useState<GroupMode>(() => {
    const v = localStorage.getItem('fd-group');
    return v === 'type' || v === 'mtime' || v === 'size' ? v : 'none';
  });
  const [view, setView] = useState<'list' | 'grid'>(
    (localStorage.getItem('fd-view') as 'list' | 'grid') || 'list'
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(
    (localStorage.getItem('fd-theme') as 'dark' | 'light') || 'dark'
  );
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<SearchState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [layout, setLayout] = useState<LayoutConfig>(loadLayout);
  const [termSideWidth, setTermSideWidth] = useState(() => {
    const v = Number(localStorage.getItem('fd-term-side-w'));
    return Number.isFinite(v) && v >= 280 ? v : 490;
  });
  const [previewBottomHeight, setPreviewBottomHeight] = useState(() => {
    const v = Number(localStorage.getItem('fd-preview-bottom-h'));
    return Number.isFinite(v) && v >= 140 ? v : 306;
  });
  const [trashOpen, setTrashOpen] = useState(false);
  const [termOpen, setTermOpen] = useState(localStorage.getItem('fd-term-open') === 'on');
  const [sidebarVisible, setSidebarVisible] = useState(() => {
    const saved = localStorage.getItem('fd-sidebar-visible');
    return saved ? saved !== 'off' : layout.sidebar;
  });
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 820px)').matches);
  const [addrEditing, setAddrEditing] = useState(false);
  const [addrValue, setAddrValue] = useState('');
  const [clipboard, setClipboard] = useState<{ items: ClipItem[]; mode: 'copy' | 'cut' } | null>(null);
  const [levelColors, setLevelColors] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('fd-level-colors') || '{}'); } catch { return {}; }
  });
  const [accent, setAccent] = useState(localStorage.getItem('fd-accent') || 'aurora');
  const [enFont, setEnFont] = useState(storedEnFont);
  const [zhFont, setZhFont] = useState(storedZhFont);
  const [weight, setWeight] = useState(Number(localStorage.getItem('fd-weight')) || 400);
  const [fontScale, setFontScale] = useState(Number(localStorage.getItem('fd-fontscale')) || 1);
  const [colorize, setColorize] = useState(localStorage.getItem('fd-colorize') !== 'off');
  const [fileColors, setFileColors] = useState<Record<string, string>>(storedFileColors);
  const [appearanceReady, setAppearanceReady] = useState(false);
  const [bgMode, setBgMode] = useState<'custom' | 'bing'>(() => {
    const saved = localStorage.getItem('fd-bgmode');
    if (saved === 'bing') return 'bing';
    if (!saved && (localStorage.getItem('fd-bgurl') || '').startsWith('/api/bing/image')) return 'bing';
    return 'custom';
  });
  const [bgUrl, setBgUrl] = useState(localStorage.getItem('fd-bgurl') || '');
  const [bgOpacity, setBgOpacity] = useState(() => {
    const raw = localStorage.getItem('fd-bgopacity');
    const v = raw === null ? 0.45 : Number(raw);
    return Number.isFinite(v) ? v : 0.45;
  });
  const [bgCustomId, setBgCustomId] = useState<string | null>(localStorage.getItem('fd-bg-custom-id') || null);
  const [bgBingDate, setBgBingDate] = useState<string | null>(localStorage.getItem('fd-bg-bing-date') || null);
  const [create, setCreate] = useState<CreateState | null>(null);
  const [compress, setCompress] = useState<{ entries: Entry[]; parent: string } | null>(null);
  const [renameEntry, setRenameEntry] = useState<Entry | null>(null);
  const [extractEntry, setExtractEntry] = useState<Entry | null>(null);
  const [toDelete, setToDelete] = useState<Entry[] | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; entry: Entry } | null>(null);
  const [newMenu, setNewMenu] = useState<{ x: number; y: number } | null>(null);
  const [bgMenu, setBgMenu] = useState<{ x: number; y: number } | null>(null);
  const [propsPaths, setPropsPaths] = useState<string[] | null>(null);
  const [uploads, setUploads] = useState<UploadTask[]>([]);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const addrRef = useRef<HTMLInputElement>(null);

  const writable = !!config && !config.readOnly;
  const previewEntry = previewPath ? entries.find((e) => e.path === previewPath) || null : null;

  const loadDir = useCallback(async (
    dir: string,
    opts?: { push?: boolean; select?: string; keepPreview?: boolean }
  ) => {
    setLoading(true);
    setError('');
    setSelected(new Set());
    selectionAnchor.current = null;
    try {
      const res = await api.list(dir);
      setEntries(res.entries);
      setPath(res.path);
      if (opts?.select) {
        setCursor(opts.select);
        setPreviewPath(opts.select);
        setPreviewOpen(true);
      } else if (!opts?.keepPreview) {
        setCursor(null);
        setPreviewPath(null);
        setPreviewOpen(false);
      }
      setSearch(null);
      const url = new URL(window.location.href);
      url.searchParams.set('path', res.path);
      if (opts?.select) url.searchParams.set('file', opts.select);
      else if (!opts?.keepPreview) url.searchParams.delete('file');
      const method = opts?.push === false ? 'replaceState' : 'pushState';
      window.history[method]({}, '', url);
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setPhase('login');
        return false;
      }
      setError(e instanceof Error ? e.message : '加载失败');
      return false;
    } finally {
      setLoading(false);
      setSidebarOpen(false);
    }
  }, []);

  const init = useCallback(async () => {
    setPhase('loading');
    try {
      const cfg = await api.config();
      setConfig(cfg);
      const pdfParams = new URLSearchParams(window.location.search);
      if (pdfParams.get('pdf') === '1' && pdfParams.get('path')) {
        setPhase('ready');
        return;
      }
      const url = new URL(window.location.href);
      const wanted = url.searchParams.get('path');
      const file = url.searchParams.get('file') || undefined;
      const allowed = (p: string) =>
        cfg.roots.some((r) => r.path === '/' || p === r.path || p.startsWith(r.path + '/'));
      const start = wanted && allowed(wanted)
        ? wanted
        : allowed(cfg.home) ? cfg.home : cfg.roots[0].path;
      setPhase('ready');
      await loadDir(start, { push: false, select: file });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setPhase('login');
      else setPhase('login');
    }
  }, [loadDir]);

  useEffect(() => {
    api.session()
      .then((s) => (s.authed ? init() : setPhase('login')))
      .catch(() => setPhase('login'));
  }, [init]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('fd-theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('fd-view', view);
  }, [view]);

  useEffect(() => {
    localStorage.setItem('fd-term-open', termOpen ? 'on' : 'off');
  }, [termOpen]);

  useEffect(() => {
    localStorage.setItem('fd-sidebar-visible', sidebarVisible ? 'on' : 'off');
  }, [sidebarVisible]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 820px)');
    const fn = () => setIsMobile(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.mobile = isMobile ? '1' : '0';
  }, [isMobile]);

  useEffect(() => {
    applyAccent(accent, theme);
    localStorage.setItem('fd-accent', accent);
  }, [accent, theme]);

  useEffect(() => {
    applyFonts(enFont, zhFont, weight);
    localStorage.setItem('fd-font-en', enFont);
    localStorage.setItem('fd-font-zh', zhFont);
    localStorage.setItem('fd-weight', String(weight));
  }, [enFont, zhFont, weight]);

  useEffect(() => {
    applyScale(fontScale);
    localStorage.setItem('fd-fontscale', String(fontScale));
  }, [fontScale]);

  useEffect(() => {
    applyNameColors(theme, fileColors, colorize);
    localStorage.setItem('fd-file-colors', JSON.stringify(fileColors));
    localStorage.setItem('fd-colorize', colorize ? 'on' : 'off');
  }, [theme, fileColors, colorize]);

  useEffect(() => {
    applyLevelColors(theme, levelColors);
    localStorage.setItem('fd-level-colors', JSON.stringify(levelColors));
  }, [theme, levelColors]);

  useEffect(() => {
    applyBackground(bgUrl, bgOpacity, theme);
    localStorage.setItem('fd-bgurl', bgUrl);
    localStorage.setItem('fd-bgopacity', String(bgOpacity));
    localStorage.setItem('fd-bgmode', bgMode);
    localStorage.setItem('fd-bg-custom-id', bgCustomId || '');
    localStorage.setItem('fd-bg-bing-date', bgBingDate || '');
  }, [bgUrl, bgOpacity, theme, bgMode, bgCustomId, bgBingDate]);

  useEffect(() => {
    if (phase !== 'ready' || appearanceReady) return;
    let alive = true;
    (async () => {
      try {
        const ap = await api.appearance();
        if (!alive) return;
        if (ap.configured) {
          setTheme(ap.theme === 'light' ? 'light' : 'dark');
          setAccent(ap.accent || 'aurora');
          setEnFont(ap.enFont || 'system');
          setZhFont(ap.zhFont || 'system');
          setWeight(Number.isFinite(Number(ap.weight)) ? Number(ap.weight) : 400);
          setFontScale(Number.isFinite(Number(ap.fontScale)) ? Number(ap.fontScale) : 1);
          setColorize(ap.colorize !== false);
          setFileColors(ap.fileColors || {});
          setLevelColors(ap.levelColors || {});
          if (ap.layout) {
            const loadedLayout = normalizeLayout(ap.layout);
            setLayout(loadedLayout);
            saveLayout(loadedLayout);
            setSidebarVisible(loadedLayout.sidebar);
            localStorage.setItem('fd-sidebar-visible', loadedLayout.sidebar ? 'on' : 'off');
          }
          setBgMode(ap.bgMode === 'bing' ? 'bing' : 'custom');
          setBgOpacity(Math.max(0, Math.min(1, Number(ap.bgOpacity))));
          setBgCustomId(ap.bgCustomId || null);
          setBgBingDate(ap.bgBingDate || null);
          if (ap.bgUrl) setBgUrl(ap.bgUrl + (ap.bgUrl.includes('?') ? '&' : '?') + 'v=' + Date.now());
          else setBgUrl('');
        } else {
          // 首次升级：把当前浏览器的本地设置写回服务器，供其他浏览器共享
          await api.saveAppearance({
            theme, accent, enFont, zhFont, weight, fontScale, colorize, fileColors, levelColors,
            layout, bgMode, bgOpacity, bgCustomId, bgBingDate,
          });
        }
      } catch {}
      if (alive) setAppearanceReady(true);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, appearanceReady]);

  useEffect(() => {
    if (!appearanceReady) return;
    const timer = window.setTimeout(() => {
      api.saveAppearance({
        theme, accent, enFont, zhFont, weight, fontScale, colorize, fileColors, levelColors,
        layout, bgMode, bgOpacity, bgCustomId, bgBingDate,
      }).catch(() => {});
    }, 300);
    return () => window.clearTimeout(timer);
  }, [appearanceReady, theme, accent, enFont, zhFont, weight, fontScale, colorize, fileColors, levelColors, layout, bgMode, bgOpacity, bgCustomId, bgBingDate]);

  useEffect(() => {
    if (bgMode !== 'bing' || phase !== 'ready' || bgBingDate) return;
    let alive = true;
    const sync = async () => {
      try {
        const res = await api.bingWallpaper();
        if (alive) {
          setBgBingDate(res.date);
          setBgUrl(res.url + '&v=' + Date.now());
        }
      } catch {}
    };
    sync();
    const timer = window.setInterval(sync, 60 * 60 * 1000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [bgMode, phase, bgBingDate]);

  useEffect(() => {
    localStorage.setItem('fd-term-side-w', String(Math.round(termSideWidth)));
  }, [termSideWidth]);

  useEffect(() => {
    localStorage.setItem('fd-preview-bottom-h', String(Math.round(previewBottomHeight)));
  }, [previewBottomHeight]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(''), 2200);
    return () => clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    const onPop = () => {
      const url = new URL(window.location.href);
      const p = url.searchParams.get('path');
      if (p) loadDir(p, { push: false, select: url.searchParams.get('file') || undefined });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [loadDir]);

  useEffect(() => {
    const prevent = (e: DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  const openEntry = useCallback((entry: Entry) => {
    if (entry.type === 'dir') {
      loadDir(entry.path);
      return;
    }
    setCursor(entry.path);
    setPreviewPath(entry.path);
    setPreviewOpen(true);
    const url = new URL(window.location.href);
    if (url.searchParams.get('file') !== entry.path) {
      url.searchParams.set('file', entry.path);
      window.history.pushState({}, '', url);
    }
  }, [loadDir]);

  const closePreview = useCallback(() => {
    setPreviewOpen(false);
    setPreviewPath(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('file')) {
      url.searchParams.delete('file');
      window.history.replaceState({}, '', url);
    }
  }, []);

  const copyPath = useCallback(async (p: string) => {
    try {
      await navigator.clipboard.writeText(p);
      setFlash('已复制路径');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = p;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); setFlash('已复制路径'); } catch {}
      ta.remove();
    }
  }, []);

  const startAddress = useCallback(() => {
    setAddrValue(path);
    setAddrEditing(true);
    setTimeout(() => { addrRef.current?.focus(); addrRef.current?.select(); }, 0);
  }, [path]);

  const submitAddress = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    let p = addrValue.trim();
    if (!p) return;
    if (p === '~') p = config?.home || '/';
    else if (p.startsWith('~/')) p = (config?.home || '') + p.slice(1);
    if (!p.startsWith('/')) {
      setError('请输入绝对路径，例如 /home/sunyaoyu');
      return;
    }
    const ok = await loadDir(p);
    if (ok) setAddrEditing(false);
  }, [addrValue, config, loadDir]);

  const copyEntries = useCallback((items: Entry[], mode: 'copy' | 'cut') => {
    const seen = new Set<string>();
    const list: ClipItem[] = [];
    for (const item of items) {
      if (seen.has(item.path)) continue;
      seen.add(item.path);
      list.push({ path: item.path, name: item.name });
    }
    if (!list.length) return;
    setClipboard({ items: list, mode });
    setFlash((mode === 'cut' ? '已剪切 ' : '已复制 ') + list.length + ' 项');
  }, []);

  const copyEntry = useCallback((entry: Entry, mode: 'copy' | 'cut') => {
    copyEntries([entry], mode);
  }, [copyEntries]);

  const pasteClipboard = useCallback(async () => {
    if (!clipboard || !writable) return;
    let ok = 0;
    let firstError: unknown = null;
    for (const item of clipboard.items) {
      try {
        await api.transfer(item.path, path, clipboard.mode);
        ok++;
      } catch (e) {
        if (!firstError) firstError = e;
      }
    }
    const affected = clipboard.items.some((item) => !!previewPath &&
      (previewPath === item.path || previewPath.startsWith(item.path + '/')));
    if (clipboard.mode === 'cut') {
      if (affected) closePreview();
      setClipboard(null);
    }
    await loadDir(path, { push: false, keepPreview: !affected });
    if (firstError) setError(firstError instanceof Error ? firstError.message : '部分项目粘贴失败');
    else setFlash(ok > 1 ? '已粘贴 ' + ok + ' 项' : '已粘贴');
  }, [clipboard, writable, path, previewPath, closePreview, loadDir]);

  const trashEntries = useCallback(async (items: Entry[]) => {
    if (!items.length) return;
    let ok = 0;
    let firstError: unknown = null;
    for (const item of items) {
      try {
        await api.trash(item.path);
        ok++;
      } catch (e) {
        if (!firstError) firstError = e;
      }
    }
    const affected = items.some((item) => !!previewPath &&
      (previewPath === item.path || previewPath.startsWith(item.path + '/')));
    if (affected) closePreview();
    await loadDir(path, { push: false, keepPreview: !affected });
    if (firstError) setError(firstError instanceof Error ? firstError.message : '部分项目移到回收站失败');
    else setFlash(ok > 1 ? '已移到回收站 ' + ok + ' 项' : '已移到回收站：' + items[0].name);
  }, [path, previewPath, closePreview, loadDir]);

  const trashEntry = useCallback((entry: Entry) => {
    trashEntries([entry]);
  }, [trashEntries]);

  const uploadFiles = useCallback(async (files: File[]) => {
    if (!writable) { setError('当前是只读模式，无法上传'); return; }
    const list = Array.from(files);
    if (!list.length) return;
    let any = false;
    for (const file of list) {
      const id = (crypto as any).randomUUID?.() ||
        Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      setUploads((prev) => [...prev, { id, name: file.name, progress: 0, status: 'uploading' }]);
      const patch = (data: Partial<UploadTask>) =>
        setUploads((prev) => prev.map((t) => (t.id === id ? { ...t, ...data } : t)));
      try {
        try {
          await api.uploadFile(path, file, false, (p) => patch({ progress: p }));
        } catch (e) {
          if (e instanceof ApiError && e.status === 409 && window.confirm('“' + file.name + '”已存在，覆盖吗？')) {
            await api.uploadFile(path, file, true, (p) => patch({ progress: p }));
          } else {
            throw e;
          }
        }
        patch({ progress: 1, status: 'done' });
        any = true;
        setTimeout(() => setUploads((prev) => prev.filter((t) => t.id !== id)), 3500);
      } catch (e) {
        patch({ status: 'error', error: e instanceof Error ? e.message : '上传失败' });
      }
    }
    if (any) await loadDir(path, { push: false, keepPreview: true });
  }, [writable, path, loadDir]);

  const sorted = useMemo(() => {
    const arr = [...entries];
    arr.sort((a, b) => {
      if ((a.type === 'dir') !== (b.type === 'dir')) return a.type === 'dir' ? -1 : 1;
      let r = 0;
      if (sort.key === 'name') r = a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
      else if (sort.key === 'size') r = a.size - b.size;
      else r = a.mtime - b.mtime;
      return r * sort.dir;
    });
    return arr;
  }, [entries, sort]);

  const visible = (query && !search
    ? sorted.filter((e) => e.name.toLowerCase().includes(query.toLowerCase()))
    : sorted).filter((e) => showHidden || !e.name.startsWith('.'));

  const groups = useMemo(() => groupEntries(visible, groupBy), [visible, groupBy]);
  const displayEntries = useMemo(() => groups.flatMap((g) => g.entries), [groups]);

  useEffect(() => {
    localStorage.setItem('fd-group', groupBy);
  }, [groupBy]);

  const move = useCallback((delta: number) => {
    if (!displayEntries.length) return;
    const idx = displayEntries.findIndex((e) => e.path === cursor);
    const next = idx < 0 ? (delta > 0 ? 0 : displayEntries.length - 1)
      : Math.max(0, Math.min(displayEntries.length - 1, idx + delta));
    setCursor(displayEntries[next].path);
    requestAnimationFrame(() => {
      document.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
    });
  }, [displayEntries, cursor]);

  const selectedEntries = useMemo(
    () => entries.filter((e) => selected.has(e.path)),
    [entries, selected],
  );

  const clearSelection = useCallback(() => {
    setSelected(new Set());
    selectionAnchor.current = null;
  }, []);

  function startMarquee(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || e.pointerType !== 'mouse') return;
    const target = e.target as HTMLElement;
    if (target.closest('.row, .card, .list-head, button, a, input, label, select, textarea, .error-bar, .empty, .search-list, .settings-sheet, .modal')) return;
    const additive = e.ctrlKey || e.metaKey || e.shiftKey;
    const startX = e.clientX;
    const startY = e.clientY;
    marqueeBase.current = new Set(selected);
    marqueeActive.current = false;
    let lastKey = '';
    e.preventDefault();

    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!marqueeActive.current && Math.abs(dx) + Math.abs(dy) < 4) return;
      if (!marqueeActive.current) {
        marqueeActive.current = true;
        document.body.classList.add('fd-marquee-selecting');
      }
      const x = Math.min(startX, ev.clientX);
      const y = Math.min(startY, ev.clientY);
      const w = Math.abs(dx);
      const h = Math.abs(dy);
      setMarquee({ x, y, w, h });
      const hits: string[] = [];
      document.querySelectorAll<HTMLElement>('[data-entry-path]').forEach((el) => {
        const b = el.getBoundingClientRect();
        if (!b.width && !b.height) return;
        if (b.right >= x && b.left <= x + w && b.bottom >= y && b.top <= y + h) {
          const p = el.getAttribute('data-entry-path');
          if (p) hits.push(p);
        }
      });
      const key = hits.join('\n');
      if (key === lastKey) return;
      lastKey = key;
      const base = marqueeBase.current;
      setSelected(additive ? new Set([...base, ...hits]) : new Set(hits));
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      document.body.classList.remove('fd-marquee-selecting');
      if (!marqueeActive.current && !additive) clearSelection();
      marqueeActive.current = false;
      setMarquee(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  const toggleSelect = useCallback((entry: Entry, shiftKey = false) => {
    setCursor(entry.path);
    const anchor = selectionAnchor.current;
    if (shiftKey && anchor) {
      const a = visible.findIndex((e) => e.path === anchor);
      const b = visible.findIndex((e) => e.path === entry.path);
      if (a >= 0 && b >= 0) {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        setSelected((prev) => {
          const next = new Set(prev);
          for (let i = lo; i <= hi; i++) next.add(visible[i].path);
          return next;
        });
        return;
      }
    }
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(entry.path)) next.delete(entry.path);
      else next.add(entry.path);
      return next;
    });
    selectionAnchor.current = entry.path;
  }, [visible]);

  const toggleSelectAll = useCallback((checked: boolean) => {
    setSelected(checked ? new Set(visible.map((e) => e.path)) : new Set());
    selectionAnchor.current = null;
  }, [visible]);

  const openContextMenu = useCallback((entry: Entry, x: number, y: number) => {
    if (!selected.has(entry.path)) {
      setSelected(new Set([entry.path]));
      selectionAnchor.current = entry.path;
    }
    setBgMenu(null);
    setNewMenu(null);
    setMenu({ entry, x, y });
  }, [selected]);

  function openBgMenu(e: React.MouseEvent<HTMLDivElement>) {
    e.preventDefault();
    const target = e.target as HTMLElement;
    if (target.closest('.row, .card, .list-head, .search-list, .search-row, .modal')) return;
    setMenu(null);
    setNewMenu(null);
    setBgMenu({ x: e.clientX, y: e.clientY });
  }

  const downloadEntries = useCallback((items: Entry[]) => {
    const usable = items.filter((e) => e.type !== 'broken');
    if (!usable.length) {
      setFlash('失效链接无法下载');
      setMenu(null);
      return;
    }
    if (usable.length === 1 && usable[0].type === 'file') {
      window.location.href = api.raw(usable[0].path, true);
      setFlash('正在下载 ' + usable[0].name);
    } else {
      if (!config?.capabilities.zip) {
        setFlash('本机未安装 zip，无法打包下载');
        setMenu(null);
        return;
      }
      api.downloadZip(usable.map((e) => e.path));
      setFlash(usable.length > 1 ? '正在打包下载 ' + usable.length + ' 项…' : '正在打包下载…');
    }
    setMenu(null);
  }, [config]);

  const goUp = useCallback(() => {
    if (path !== '/') loadDir(dirname(path));
  }, [path, loadDir]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (create || toDelete || compress || renameEntry || extractEntry || propsPaths || layoutOpen) return;
      const target = e.target as HTMLElement | null;
      const typing = target && (
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' || target.isContentEditable
      );
      if ((e.metaKey || e.ctrlKey) && e.key === String.fromCharCode(96)) {
        e.preventDefault();
        setTermOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        startAddress();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (typing) {
        if (e.key === 'Escape') {
          (target as HTMLInputElement).blur();
          setSearch(null);
        }
        return;
      }
      const selectedText = window.getSelection()?.toString() || '';
      if ((e.metaKey || e.ctrlKey) && (e.key === 'c' || e.key === 'x') && selectedText.trim()) {
        // 预览窗口 / PDF / 文本中的原生文字选择：交给浏览器复制，不要复制文件条目
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === 'c' || e.key === 'x' || e.key === 'v')) {
        if (e.key === 'v') {
          if (clipboard) { e.preventDefault(); pasteClipboard(); }
        } else {
          const targets = selectedEntries.length
            ? selectedEntries
            : cursor ? entries.filter((x) => x.path === cursor) : [];
          if (targets.length) {
            e.preventDefault();
            copyEntries(targets, e.key === 'c' ? 'copy' : 'cut');
          }
        }
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter' && cursor) {
        const entry = entries.find((x) => x.path === cursor);
        if (entry) openEntry(entry);
      } else if (e.key === 'Delete' && cursor && writable) {
        const entry = entries.find((x) => x.path === cursor);
        if (entry) {
          if (e.shiftKey) setToDelete([entry]);
          else trashEntry(entry);
        }
      } else if (e.key === 'Backspace') { e.preventDefault(); goUp(); }
      else if (e.key === 'Escape') {
        if (addrEditing) setAddrEditing(false);
        else if (menu) setMenu(null);
        else if (newMenu) setNewMenu(null);
        else if (bgMenu) setBgMenu(null);
        else if (trashOpen) setTrashOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (search) setSearch(null);
        else if (previewOpen) setPreviewOpen(false);
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cursor, entries, selectedEntries, move, openEntry, goUp, search, previewOpen, settingsOpen, trashOpen, menu, newMenu, bgMenu, create, compress, renameEntry, extractEntry, propsPaths, layoutOpen, toDelete, writable, clipboard, startAddress, pasteClipboard, copyEntries, trashEntry, addrEditing]);

  const runSearch = useCallback(async (q: string) => {
    const term = q.trim();
    if (term.length < 2) return;
    setSearch({ q: term, root: path, results: [], loading: true });
    try {
      const res = await api.search(path, term);
      setSearch({ q: term, root: path, results: res.results, loading: false, truncated: res.truncated });
    } catch (e) {
      setSearch({
        q: term, root: path, results: [], loading: false,
        error: e instanceof Error ? e.message : '搜索失败',
      });
    }
  }, [path]);

  const clearSearch = useCallback(() => {
    setSearch(null);
    setQuery('');
  }, []);

  const workspaceTerminal = termOpen ? layout.terminal : 'hidden';
  const workspacePreview = previewEntry && layout.preview !== 'hidden' ? layout.preview : 'hidden';

  const applyLayout = useCallback((next: LayoutConfig) => {
    const config = normalizeLayout(next);
    if (layoutError(config)) return;
    config.id = next.id || 'custom';
    setLayout(config);
    saveLayout(config);
    setSidebarVisible(config.sidebar);
    localStorage.setItem('fd-sidebar-visible', config.sidebar ? 'on' : 'off');
    setTermOpen(true);
    localStorage.setItem('fd-term-open', 'on');
    setLayoutOpen(false);
    setSettingsOpen(false);
  }, []);

  function startTermSideResize(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const grid = e.currentTarget.parentElement as HTMLElement | null;
    if (!grid) return;
    const startX = e.clientX;
    const startW = termSideWidth;
    const maxW = Math.max(280, grid.clientWidth - 300);
    let latest = startW;
    let raf = 0;
    document.body.classList.add('fd-workspace-resizing-h');
    const paint = () => {
      raf = 0;
      grid.style.setProperty('--term-side-w', latest + 'px');
    };
    const move = (ev: PointerEvent) => {
      latest = Math.max(280, Math.min(maxW, startW + (startX - ev.clientX)));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-workspace-resizing-h');
      grid.style.setProperty('--term-side-w', latest + 'px');
      setTermSideWidth(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function startPreviewBottomResize(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const grid = e.currentTarget.parentElement as HTMLElement | null;
    if (!grid) return;
    const startY = e.clientY;
    const startH = previewBottomHeight;
    const maxH = Math.max(140, grid.clientHeight - 220);
    let latest = startH;
    let raf = 0;
    document.body.classList.add('fd-workspace-resizing-v');
    const paint = () => {
      raf = 0;
      grid.style.setProperty('--preview-bottom-h', latest + 'px');
    };
    const move = (ev: PointerEvent) => {
      latest = Math.max(140, Math.min(maxH, startH + (startY - ev.clientY)));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-workspace-resizing-v');
      grid.style.setProperty('--preview-bottom-h', latest + 'px');
      setPreviewBottomHeight(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  const crumbs = splitPath(path);

  if (phase === 'loading') {
    return (
      <div className="splash">
        <div className="splash-logo">FD</div>
        <div className="splash-text">正在连接…</div>
      </div>
    );
  }

  if (phase === 'login') {
    return <Login appName={config?.appName || 'FileDeck'} onSuccess={init} />;
  }

  const pdfParams = new URLSearchParams(window.location.search);
  const pdfPath = pdfParams.get('path');
  if (pdfParams.get('pdf') === '1' && pdfPath) {
    return (
      <Suspense fallback={<div className="splash"><div className="splash-logo">FD</div><div className="splash-text">正在加载 PDF 阅读器…</div></div>}>
        <PdfStandalone
          path={pdfPath}
          convert={pdfParams.get('convert') === '1'}
          appName={config?.appName || 'FileDeck'}
        />
      </Suspense>
    );
  }

  return (
    <div className={`app${previewEntry ? ' has-preview' : ''}${sidebarOpen ? ' sidebar-open' : ''}${sidebarVisible ? '' : ' no-sidebar'}`}>
      <Sidebar
        config={config!}
        currentPath={path}
        open={sidebarOpen}
        onNavigate={(p) => loadDir(p)}
        onClose={() => setSidebarOpen(false)}
        showHidden={showHidden}
        onLogout={async () => {
          await api.logout().catch(() => {});
          setPhase('login');
        }}
      />

      <div
        className="workspace"
        data-terminal={workspaceTerminal}
        data-preview={workspacePreview}
        style={{ ['--term-side-w' as any]: termSideWidth + 'px', ['--preview-bottom-h' as any]: previewBottomHeight + 'px' }}
      >
      <main
        className="main"
        onDragEnter={(e) => {
          if (!writable || !e.dataTransfer?.types?.includes('Files')) return;
          e.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(e) => {
          if (!writable) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          if (e.dataTransfer?.files?.length) uploadFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <header className="topbar">
          <button className="icon-btn mobile-only" onClick={() => setSidebarOpen(true)} title="目录">
            <MenuIcon />
          </button>
          {addrEditing ? (
            <form className="addr-form" onSubmit={submitAddress}>
              <input
                ref={addrRef}
                className="addr-input"
                value={addrValue}
                spellCheck={false}
                onChange={(e) => setAddrValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAddrEditing(false); } }}
                placeholder="输入绝对路径，Enter 跳转（支持 ~）"
              />
              <button className="btn tiny" type="submit">跳转</button>
              <button className="icon-btn tiny" type="button" title="取消" onClick={() => setAddrEditing(false)}>
                <CloseIcon size={14} />
              </button>
            </form>
          ) : (
            <div className="crumbs" title={path}>
              {crumbs.map((c, i) => (
                <span key={c.path} className="crumb">
                  {i > 0 && <ChevronRight size={12} className="crumb-sep" />}
                  <button
                    className={i === crumbs.length - 1 ? 'crumb-btn active' : 'crumb-btn'}
                    onClick={() => loadDir(c.path)}
                    disabled={i === crumbs.length - 1}
                  >
                    {c.name}
                  </button>
                </span>
              ))}
              <button className="crumb-edit" title="输入路径（Ctrl+L）" onClick={startAddress}>
                <EditIcon size={13} />
              </button>
            </div>
          )}

          <div className="search-box" onClick={() => searchRef.current?.focus()}>
            <SearchIcon size={15} className="search-icon" />
            <input
              ref={searchRef}
              value={query}
              placeholder="筛选当前目录，回车递归搜索"
              onChange={(e) => { setQuery(e.target.value); setSearch(null); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') runSearch(query);
                if (e.key === 'Escape') { clearSearch(); (e.target as HTMLInputElement).blur(); }
              }}
            />
            {query && (
              <button className="icon-btn tiny" onClick={clearSearch} title="清除">
                <CloseIcon size={13} />
              </button>
            )}
          </div>

          <div className="toolbar">
            <button
              className="icon-btn"
              title={view === 'list' ? '切换为网格' : '切换为列表'}
              onClick={() => setView(view === 'list' ? 'grid' : 'list')}
            >
              {view === 'list' ? <GridIcon /> : <ListIcon />}
            </button>
            {writable && (
              <div className="menu-wrap">
                <button
                  className={`icon-btn${newMenu ? ' active' : ''}`}
                  title="新建 / 上传"
                  onClick={(e) => {
                    if (newMenu) { setNewMenu(null); return; }
                    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    setNewMenu({ x: Math.max(8, r.right - 176), y: r.bottom + 6 });
                  }}
                >
                  <PlusIcon />
                </button>
              </div>
            )}
            <button className="icon-btn" title="刷新" onClick={() => loadDir(path, { push: false, keepPreview: true })}>
              <RefreshIcon />
            </button>
            <button
              className={`icon-btn${showHidden ? ' active' : ''}`}
              title={showHidden ? '隐藏点文件' : '显示隐藏文件'}
              onClick={() => setShowHidden((v) => !v)}
            >
              <EyeIcon size={17} />
            </button>
            <button
              className="icon-btn"
              title={theme === 'dark' ? '浅色模式' : '深色模式'}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
            {writable && (
              <button className="icon-btn" title="回收站" onClick={() => setTrashOpen(true)}>
                <TrashIcon size={17} />
              </button>
            )}
            {writable && (
              <button
                className={'icon-btn' + (termOpen ? ' active' : '')}
                title="终端（Ctrl+反引号）"
                onClick={() => setTermOpen((v) => !v)}
              >
                <TerminalIcon size={17} />
              </button>
            )}
            <button
              className={'icon-btn desktop-only' + (sidebarVisible ? ' active' : '')}
              title={sidebarVisible ? '隐藏目录树' : '显示目录树'}
              onClick={() => setSidebarVisible((v) => !v)}
            >
              <PanelLeftIcon size={17} />
            </button>
            <button className="icon-btn" title="设置" onClick={() => setSettingsOpen(true)}>
              <SettingsIcon />
            </button>
          </div>
        </header>

        <div className="content" onPointerDown={startMarquee} onContextMenu={openBgMenu}>
          {error && (
            <div className="error-bar">
              <span>{error}</span>
              <button className="btn small" onClick={() => loadDir(path, { push: false })}>重试</button>
            </div>
          )}

          {search ? (
            <SearchResults
              state={search}
              onOpen={(entry) => {
                if (entry.type === 'dir') loadDir(entry.path);
                else loadDir(dirname(entry.path), { select: entry.path });
              }}
              onClose={clearSearch}
            />
          ) : (
            <FileList
              entries={visible}
              loading={loading}
              cursor={cursor}
              view={view}
              query={query}
              dirPath={path}
              sort={sort}
              onSort={(key) => setSort((s) => s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 })}
              selected={selected}
              groups={groups}
              onOpen={openEntry}
              onSelect={setCursor}
              onCheck={toggleSelect}
              onCheckAll={toggleSelectAll}
              onClearSelection={clearSelection}
              onMenu={openContextMenu}
            />
          )}
        </div>

        {dragging && (
          <div className="drop-overlay">
            <UploadIcon size={34} />
            <div>松开鼠标，上传到</div>
            <b>{path}</b>
          </div>
        )}

        <input
          ref={uploadInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            if (files.length) uploadFiles(files);
            e.target.value = '';
          }}
        />
      </main>

      <TerminalPanel
        open={termOpen}
        onClose={() => setTermOpen(false)}
        theme={theme}
        placement={layout.terminal}
        orientation={layout.termSplit}
        onOrientationChange={(dir) => {
          const next = { ...layout, termSplit: dir, id: layout.id === 'custom' ? 'custom' : layout.id };
          setLayout(next);
          saveLayout(next);
        }}
      />

      <footer className="statusbar">
        <span className="status-path" title={path}>{path}</span>
        {selected.size > 0 && <span className="status-selected">已选 {selected.size} 项</span>}
        {flash && <span className="status-flash">{flash}</span>}
        <span className="status-count">{visible.length} 项{query ? ` / ${entries.length}` : ''}</span>
      </footer>

      {previewEntry && layout.preview !== 'hidden' && (
        <PreviewPane
          entry={previewEntry}
          open={previewOpen}
          onClose={closePreview}
          onNavigate={(p) => loadDir(p, { select: p })}
        />
      )}

      {workspaceTerminal === 'right' && (
        <div
          className="workspace-splitter ws-term-splitter"
          title="拖动调整终端窗口宽度"
          onPointerDown={startTermSideResize}
        />
      )}
      {workspacePreview === 'bottom' && (
        <div
          className="workspace-splitter ws-preview-splitter"
          title="拖动调整预览窗口高度"
          onPointerDown={startPreviewBottomResize}
        />
      )}
      </div>

      <TrashPanel
        open={trashOpen}
        onClose={() => setTrashOpen(false)}
        onChanged={() => loadDir(path, { push: false, keepPreview: true })}
      />

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        setTheme={setTheme}
        accent={accent}
        setAccent={setAccent}
        enFont={enFont}
        setEnFont={setEnFont}
        zhFont={zhFont}
        setZhFont={setZhFont}
        weight={weight}
        setWeight={setWeight}
        fontScale={fontScale}
        setFontScale={setFontScale}
        colorize={colorize}
        setColorize={setColorize}
        fileColors={fileColors}
        setFileColor={(kind, color) => setFileColors((prev) => ({ ...prev, [kind]: color }))}
        resetFileColors={() => setFileColors({})}
        levelColors={levelColors}
        setLevelColor={(level, color) => setLevelColors((prev) => ({ ...prev, [String(level)]: color }))}
        resetLevelColors={() => setLevelColors({})}
        bgUrl={bgUrl}
        setBgUrl={setBgUrl}
        bgMode={bgMode}
        setBgMode={setBgMode}
        bgCustomId={bgCustomId}
        setBgCustomId={setBgCustomId}
        bgBingDate={bgBingDate}
        setBgBingDate={setBgBingDate}
        bgOpacity={bgOpacity}
        setBgOpacity={setBgOpacity}
        onOpenLayout={() => setLayoutOpen(true)}
      />

      {layoutOpen && (
        <LayoutDialog
          current={layout}
          onClose={() => setLayoutOpen(false)}
          onApply={applyLayout}
        />
      )}

      {create && (
        <CreateDialog
          kind={create.kind}
          parent={create.parent}
          onClose={() => setCreate(null)}
          onCreated={async (full) => {
            const kind = create.kind;
            setCreate(null);
            await loadDir(path, { push: false, keepPreview: true });
            setCursor(full);
            if (kind === 'dir') {
              await loadDir(full);
            } else {
              setPreviewPath(full);
              setPreviewOpen(true);
              setFlash('已创建 ' + full);
            }
          }}
        />
      )}

      {toDelete && (
        <DeleteDialog
          entries={toDelete}
          onClose={() => setToDelete(null)}
          onDeleted={async () => {
            const items = toDelete;
            setToDelete(null);
            const affected = items.some((entry) => !!previewPath &&
              (previewPath === entry.path || previewPath.startsWith(entry.path + '/')));
            if (affected) closePreview();
            await loadDir(path, { push: false, keepPreview: !affected });
            setFlash(items.length > 1 ? '已永久删除 ' + items.length + ' 项' : '已删除 ' + items[0].name);
          }}
        />
      )}

      {compress && (
        <CompressDialog
          entries={compress.entries}
          parent={compress.parent}
          onClose={() => setCompress(null)}
          onCreated={async (created) => {
            setCompress(null);
            await loadDir(path, { push: false, keepPreview: true });
            setCursor(created);
            setSelected(new Set([created]));
            setFlash('已创建压缩文件 ' + basename(created));
          }}
        />
      )}

      {renameEntry && (
        <RenameDialog
          entry={renameEntry}
          onClose={() => setRenameEntry(null)}
          onRenamed={async (next) => {
            const old = renameEntry.path;
            setRenameEntry(null);
            await loadDir(path, { push: false, keepPreview: true });
            setCursor(next);
            setSelected(new Set([next]));
            if (previewPath === old) setPreviewPath(next);
            else if (previewPath && previewPath.startsWith(old + '/')) {
              setPreviewPath(next + previewPath.slice(old.length));
            }
            setFlash('已重命名为 ' + basename(next));
          }}
        />
      )}

      {extractEntry && (
        <ExtractDialog
          entry={extractEntry}
          parent={path}
          onClose={() => setExtractEntry(null)}
          onExtracted={async (target) => {
            setExtractEntry(null);
            await loadDir(path, { push: false, keepPreview: true });
            if (dirname(target) === path) {
              setCursor(target);
              setSelected(new Set([target]));
            }
            setFlash('已解压到 ' + target);
          }}
        />
      )}

      {propsPaths && (
        <PropertiesDialog paths={propsPaths} onClose={() => setPropsPaths(null)} />
      )}

      {newMenu && (
        <>
          <div className="menu-scrim" onClick={() => setNewMenu(null)} />
          <div
            className="menu context-menu"
            style={{ left: newMenu.x, top: newMenu.y }}
          >
            <button onClick={() => { setNewMenu(null); setCreate({ kind: 'file', parent: path }); }}>
              新建文件
            </button>
            <button onClick={() => { setNewMenu(null); setCreate({ kind: 'dir', parent: path }); }}>
              新建文件夹
            </button>
            <div className="menu-sep" />
            <button onClick={() => { setNewMenu(null); uploadInputRef.current?.click(); }}>
              <UploadIcon size={14} /> 上传文件…
            </button>
          </div>
        </>
      )}

      {bgMenu && (
        <>
          <div className="menu-scrim" onClick={() => setBgMenu(null)} onContextMenu={(e) => { e.preventDefault(); setBgMenu(null); }} />
          <div
            className={'menu context-menu bg-menu' + (bgMenu.x > window.innerWidth - 430 ? ' flip-sub' : '')}
            style={{
              left: Math.min(bgMenu.x, window.innerWidth - 230),
              top: Math.min(bgMenu.y, Math.max(8, window.innerHeight - 380)),
            }}
          >
            <button disabled={!writable || !clipboard} onClick={() => { setBgMenu(null); pasteClipboard(); }}>
              粘贴
            </button>
            <div className="menu-sep" />
            <div className="menu-sub-wrap">
              <button className="submenu-trigger">新建<span className="menu-caret">›</span></button>
              <div className="menu menu-sub">
                <button onClick={() => { setBgMenu(null); setCreate({ kind: 'file', parent: path }); }}>新建文件</button>
                <button onClick={() => { setBgMenu(null); setCreate({ kind: 'dir', parent: path }); }}>新建文件夹</button>
              </div>
            </div>
            <button onClick={() => { setBgMenu(null); loadDir(path, { push: false, keepPreview: true }); }}>
              刷新
            </button>
            <div className="menu-sep" />
            <div className="menu-sub-wrap">
              <button className="submenu-trigger">排序方式<span className="menu-caret">›</span></button>
              <div className="menu menu-sub">
                <button onClick={() => { setSort({ key: 'name', dir: 1 }); setBgMenu(null); }}>{sort.key === 'name' ? '✓ ' : ''}名称</button>
                <button onClick={() => { setSort({ key: 'size', dir: 1 }); setBgMenu(null); }}>{sort.key === 'size' ? '✓ ' : ''}大小</button>
                <button onClick={() => { setSort({ key: 'mtime', dir: -1 }); setBgMenu(null); }}>{sort.key === 'mtime' ? '✓ ' : ''}修改时间</button>
                <div className="menu-sep" />
                <button onClick={() => { setSort((s) => ({ ...s, dir: 1 })); setBgMenu(null); }}>{sort.dir === 1 ? '✓ ' : ''}升序</button>
                <button onClick={() => { setSort((s) => ({ ...s, dir: -1 })); setBgMenu(null); }}>{sort.dir === -1 ? '✓ ' : ''}降序</button>
              </div>
            </div>
            <div className="menu-sub-wrap">
              <button className="submenu-trigger">分组依据<span className="menu-caret">›</span></button>
              <div className="menu menu-sub">
                <button onClick={() => { setGroupBy('none'); setBgMenu(null); }}>{groupBy === 'none' ? '✓ ' : ''}无</button>
                <button onClick={() => { setGroupBy('type'); setBgMenu(null); }}>{groupBy === 'type' ? '✓ ' : ''}类型</button>
                <button onClick={() => { setGroupBy('mtime'); setBgMenu(null); }}>{groupBy === 'mtime' ? '✓ ' : ''}修改时间</button>
                <button onClick={() => { setGroupBy('size'); setBgMenu(null); }}>{groupBy === 'size' ? '✓ ' : ''}大小</button>
              </div>
            </div>
            <div className="menu-sub-wrap">
              <button className="submenu-trigger">查看<span className="menu-caret">›</span></button>
              <div className="menu menu-sub">
                <button onClick={() => { setView('list'); localStorage.setItem('fd-view', 'list'); setBgMenu(null); }}>{view === 'list' ? '✓ ' : ''}列表</button>
                <button onClick={() => { setView('grid'); localStorage.setItem('fd-view', 'grid'); setBgMenu(null); }}>{view === 'grid' ? '✓ ' : ''}网格</button>
                <div className="menu-sep" />
                <button onClick={() => { setShowHidden((v) => !v); setBgMenu(null); }}>{showHidden ? '✓ ' : ''}显示隐藏文件</button>
              </div>
            </div>
            <div className="menu-sep" />
            <button onClick={() => { setPropsPaths([path]); setBgMenu(null); }}>属性</button>
          </div>
        </>
      )}

      {menu && (
        <>
          <div className="menu-scrim" onClick={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} />
          <div
            className="menu context-menu"
            style={{
              left: Math.min(menu.x, window.innerWidth - 190),
              top: Math.min(menu.y, Math.max(8, window.innerHeight - 420)),
            }}
          >
            {selectedEntries.length > 1 ? (
              <>
                <div className="menu-label">已选 {selectedEntries.length} 项</div>
                <button onClick={() => { copyEntries(selectedEntries, 'copy'); setMenu(null); }} disabled={!writable}>复制</button>
                <button onClick={() => { copyEntries(selectedEntries, 'cut'); setMenu(null); }} disabled={!writable}>剪切</button>
                <button onClick={() => { setMenu(null); pasteClipboard(); }} disabled={!writable || !clipboard}>
                  粘贴到当前目录
                </button>
                <div className="menu-sep" />
                <button
                  disabled={!writable || !config?.capabilities.zip}
                  title={config?.capabilities.zip ? '' : '本机未安装 zip'}
                  onClick={() => { setCompress({ entries: selectedEntries, parent: path }); setMenu(null); }}
                >
                  创建压缩文件…
                </button>
                <button
                  disabled={!config?.capabilities.zip}
                  title={config?.capabilities.zip ? '' : '本机未安装 zip'}
                  onClick={() => downloadEntries(selectedEntries)}
                >
                  打包下载（ZIP）
                </button>
                <button onClick={() => { setPropsPaths(selectedEntries.map((e) => e.path)); setMenu(null); }}>
                  属性
                </button>
                <div className="menu-sep" />
                <button onClick={() => { setMenu(null); trashEntries(selectedEntries); }} disabled={!writable}>
                  移到回收站
                </button>
                <button
                  className="danger"
                  onClick={() => { setMenu(null); setToDelete(selectedEntries); }}
                  disabled={!writable}
                >
                  永久删除
                </button>
                <div className="menu-sep" />
                <button onClick={() => { setMenu(null); clearSelection(); }}>
                  取消选择
                </button>
              </>
            ) : (
              <>
                <button onClick={() => { setMenu(null); openEntry(menu.entry); }}>
                  {menu.entry.type === 'dir' ? '打开文件夹' : '预览'}
                </button>
                <button
                  disabled={!writable || !config?.capabilities.zip}
                  title={config?.capabilities.zip ? '' : '本机未安装 zip'}
                  onClick={() => { setCompress({ entries: [menu.entry], parent: path }); setMenu(null); }}
                >
                  压缩为 ZIP…
                </button>
                {menu.entry.kind === 'archive' && (
                  <button
                    disabled={!writable || !config?.capabilities.archive}
                    title={config?.capabilities.archive ? '' : '本机未安装 7z'}
                    onClick={() => { setExtractEntry(menu.entry); setMenu(null); }}
                  >
                    解压到…
                  </button>
                )}
                <button
                  disabled={menu.entry.type === 'broken' || (menu.entry.type === 'dir' && !config?.capabilities.zip)}
                  title={menu.entry.type === 'dir' && !config?.capabilities.zip ? '本机未安装 zip' : ''}
                  onClick={() => downloadEntries([menu.entry])}
                >
                  {menu.entry.type === 'dir' ? '下载文件夹（ZIP）' : '下载'}
                </button>
                <div className="menu-sep" />
                <button onClick={() => { copyEntry(menu.entry, 'copy'); setMenu(null); }} disabled={!writable}>复制</button>
                <button onClick={() => { copyEntry(menu.entry, 'cut'); setMenu(null); }} disabled={!writable}>剪切</button>
                <button onClick={() => { setMenu(null); pasteClipboard(); }} disabled={!writable || !clipboard}>
                  粘贴到当前目录
                </button>
                <button onClick={() => { copyPath(menu.entry.path); setMenu(null); }}>复制路径</button>
                <button onClick={() => { setPropsPaths([menu.entry.path]); setMenu(null); }}>属性</button>
                <button disabled={!writable} onClick={() => { setRenameEntry(menu.entry); setMenu(null); }}>重命名…</button>
                <div className="menu-sep" />
                <button
                  onClick={() => { setMenu(null); trashEntry(menu.entry); }}
                  disabled={!writable}
                >
                  移到回收站
                </button>
                <button
                  className="danger"
                  onClick={() => { setMenu(null); setToDelete([menu.entry]); }}
                  disabled={!writable}
                >
                  永久删除
                </button>
              </>
            )}
          </div>
        </>
      )}

      {marquee && (
        <div
          className="marquee-box"
          style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }}
        />
      )}

      <UploadToasts tasks={uploads} onDismiss={(id) => setUploads((prev) => prev.filter((t) => t.id !== id))} />
    </div>
  );
}