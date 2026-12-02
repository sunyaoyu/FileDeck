import { Fragment, forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '@xterm/xterm/css/xterm.css';
import { CloseIcon, TerminalIcon, ExpandIcon, CompressIcon, SettingsIcon } from './Icons';

const AUTO_DARK_CONFIG: TermThemeConfig = {
  background: '#0b0d10',
  opacity: 0,
  foreground: '#f8fafc',
  cursor: '#7dd3fc',
  selection: '#2563eb',
  selectionOpacity: 45,
  black: '#1e293b',
  red: '#ff8a8a',
  green: '#6ee7b7',
  yellow: '#fde68a',
  blue: '#93c5fd',
  magenta: '#d8b4fe',
  cyan: '#67e8f9',
  white: '#f8fafc',
};
const AUTO_LIGHT_CONFIG: TermThemeConfig = {
  background: '#f8fafc',
  opacity: 0,
  foreground: '#0f172a',
  cursor: '#1d4ed8',
  selection: '#2563eb',
  selectionOpacity: 25,
  black: '#1f2937',
  red: '#b91c1c',
  green: '#047857',
  yellow: '#92400e',
  blue: '#1d4ed8',
  magenta: '#7e22ce',
  cyan: '#0e7490',
  white: '#0f172a',
};
const DARK_THEME: XtermTheme = configToXterm(AUTO_DARK_CONFIG);
const LIGHT_THEME: XtermTheme = configToXterm(AUTO_LIGHT_CONFIG);


interface TermThemeConfig {
  background: string;
  opacity: number;
  foreground: string;
  cursor: string;
  selection: string;
  selectionOpacity: number;
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
}

interface XtermTheme {
  background: string;
  foreground: string;
  cursor: string;
  cursorAccent: string;
  selectionBackground: string;
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
  brightBlack: string;
  brightRed: string;
  brightGreen: string;
  brightYellow: string;
  brightBlue: string;
  brightMagenta: string;
  brightCyan: string;
  brightWhite: string;
}

const DEFAULT_CUSTOM: TermThemeConfig = {
  background: '#282a36',
  opacity: 100,
  foreground: '#f8f8f2',
  cursor: '#f8f8f2',
  selection: '#44475a',
  selectionOpacity: 80,
  black: '#21222c',
  red: '#ff5555',
  green: '#50fa7b',
  yellow: '#f1fa8c',
  blue: '#bd93f9',
  magenta: '#ff79c6',
  cyan: '#8be9fd',
  white: '#f8f8f2',
};

const TERM_PRESETS: { id: string; name: string; config: TermThemeConfig }[] = [
  {
    id: 'dracula', name: 'Dracula', config: { ...DEFAULT_CUSTOM },
  },
  {
    id: 'nord', name: 'Nord', config: {
      background: '#2e3440', opacity: 100, foreground: '#d8dee9', cursor: '#d8dee9', selection: '#4c566a', selectionOpacity: 80,
      black: '#3b4252', red: '#bf616a', green: '#a3be8c', yellow: '#ebcb8b', blue: '#81a1c1', magenta: '#b48ead', cyan: '#88c0d0', white: '#e5e9f0',
    },
  },
  {
    id: 'tokyo-night', name: 'Tokyo Night', config: {
      background: '#1a1b26', opacity: 100, foreground: '#c0caf5', cursor: '#c0caf5', selection: '#33467c', selectionOpacity: 85,
      black: '#15161e', red: '#f7768e', green: '#9ece6a', yellow: '#e0af68', blue: '#7aa2f7', magenta: '#bb9af7', cyan: '#7dcfff', white: '#a9b1d6',
    },
  },
  {
    id: 'one-dark', name: 'One Dark', config: {
      background: '#282c34', opacity: 100, foreground: '#abb2bf', cursor: '#528bff', selection: '#3e4451', selectionOpacity: 85,
      black: '#1e2127', red: '#e06c75', green: '#98c379', yellow: '#e5c07b', blue: '#61afef', magenta: '#c678dd', cyan: '#56b6c2', white: '#abb2bf',
    },
  },
  {
    id: 'gruvbox', name: 'Gruvbox Dark', config: {
      background: '#282828', opacity: 100, foreground: '#ebdbb2', cursor: '#ebdbb2', selection: '#504945', selectionOpacity: 85,
      black: '#282828', red: '#cc241d', green: '#98971a', yellow: '#d79921', blue: '#458588', magenta: '#b16286', cyan: '#689d6a', white: '#a89984',
    },
  },
  {
    id: 'solarized-dark', name: 'Solarized Dark', config: {
      background: '#002b36', opacity: 100, foreground: '#839496', cursor: '#93a1a1', selection: '#073642', selectionOpacity: 90,
      black: '#073642', red: '#dc322f', green: '#859900', yellow: '#b58900', blue: '#268bd2', magenta: '#d33682', cyan: '#2aa198', white: '#eee8d5',
    },
  },
  {
    id: 'solarized-light', name: 'Solarized Light', config: {
      background: '#fdf6e3', opacity: 100, foreground: '#657b83', cursor: '#586e75', selection: '#eee8d5', selectionOpacity: 90,
      black: '#073642', red: '#dc322f', green: '#859900', yellow: '#b58900', blue: '#268bd2', magenta: '#d33682', cyan: '#2aa198', white: '#eee8d5',
    },
  },
  {
    id: 'monokai', name: 'Monokai', config: {
      background: '#272822', opacity: 100, foreground: '#f8f8f2', cursor: '#f8f8f0', selection: '#49483e', selectionOpacity: 85,
      black: '#272822', red: '#f92672', green: '#a6e22e', yellow: '#f4bf75', blue: '#66d9ef', magenta: '#ae81ff', cyan: '#a1efe4', white: '#f8f8f2',
    },
  },
  {
    id: 'github-dark', name: 'GitHub Dark', config: {
      background: '#0d1117', opacity: 100, foreground: '#c9d1d9', cursor: '#58a6ff', selection: '#264f78', selectionOpacity: 85,
      black: '#484f58', red: '#ff7b72', green: '#3fb950', yellow: '#d29922', blue: '#58a6ff', magenta: '#bc8cff', cyan: '#39c5cf', white: '#b1bac4',
    },
  },
  {
    id: 'github-light', name: 'GitHub Light', config: {
      background: '#ffffff', opacity: 100, foreground: '#24292f', cursor: '#0969da', selection: '#b6d7ff', selectionOpacity: 85,
      black: '#24292f', red: '#cf222e', green: '#116329', yellow: '#4d2d00', blue: '#0969da', magenta: '#8250df', cyan: '#1b7c83', white: '#6e7781',
    },
  },
  {
    id: 'catppuccin', name: 'Catppuccin Mocha', config: {
      background: '#1e1e2e', opacity: 100, foreground: '#cdd6f4', cursor: '#f5e0dc', selection: '#585b70', selectionOpacity: 85,
      black: '#45475a', red: '#f38ba8', green: '#a6e3a1', yellow: '#f9e2af', blue: '#89b4fa', magenta: '#f5c2e7', cyan: '#94e2d5', white: '#bac2de',
    },
  },
  {
    id: 'abyss', name: '深海玻璃', config: {
      background: '#0b1220', opacity: 72, foreground: '#cfe3ff', cursor: '#7dd3fc', selection: '#1e3a5f', selectionOpacity: 55,
      black: '#0b1220', red: '#fb7185', green: '#4ade80', yellow: '#facc15', blue: '#38bdf8', magenta: '#c084fc', cyan: '#22d3ee', white: '#e2e8f0',
    },
  },
];

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex: string, opacity: number): string {
  const [r, g, b] = hexRgb(hex);
  return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + Math.max(0, Math.min(1, opacity / 100)).toFixed(2) + ')';
}

function mixColor(hex: string, target: string, ratio: number): string {
  const a = hexRgb(hex);
  const b = hexRgb(target);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * ratio).toString(16).padStart(2, '0')).join('');
}

function configToXterm(c: TermThemeConfig): XtermTheme {
  return {
    background: rgba(c.background, c.opacity),
    foreground: c.foreground,
    cursor: c.cursor,
    cursorAccent: c.background,
    selectionBackground: rgba(c.selection, c.selectionOpacity),
    black: c.black,
    red: c.red,
    green: c.green,
    yellow: c.yellow,
    blue: c.blue,
    magenta: c.magenta,
    cyan: c.cyan,
    white: c.white,
    brightBlack: mixColor(c.black, '#ffffff', 0.22),
    brightRed: mixColor(c.red, '#ffffff', 0.20),
    brightGreen: mixColor(c.green, '#ffffff', 0.20),
    brightYellow: mixColor(c.yellow, '#ffffff', 0.20),
    brightBlue: mixColor(c.blue, '#ffffff', 0.20),
    brightMagenta: mixColor(c.magenta, '#ffffff', 0.20),
    brightCyan: mixColor(c.cyan, '#ffffff', 0.20),
    brightWhite: mixColor(c.white, '#ffffff', 0.18),
  };
}

function normalizeThemeConfig(raw: any): TermThemeConfig {
  const out = { ...DEFAULT_CUSTOM };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of Object.keys(out) as (keyof TermThemeConfig)[]) {
    if (key === 'opacity' || key === 'selectionOpacity') {
      const n = Number(raw[key]);
      if (Number.isFinite(n)) out[key] = Math.max(0, Math.min(100, n));
    } else if (typeof raw[key] === 'string' && /^#[0-9a-f]{6}$/i.test(raw[key])) {
      out[key] = raw[key];
    }
  }
  return out;
}

interface StoredDefaultTheme {
  id: string;
  custom: TermThemeConfig;
}

function readDefaultTheme(): StoredDefaultTheme | null {
  try {
    const raw = JSON.parse(localStorage.getItem('fd-term-default') || 'null');
    if (!raw || typeof raw !== 'object') return null;
    const id = raw.id === 'auto' || raw.id === 'custom' || TERM_PRESETS.some((p) => p.id === raw.id)
      ? raw.id
      : null;
    if (!id) return null;
    return { id, custom: normalizeThemeConfig(raw.custom) };
  } catch {
    return null;
  }
}

function resolveTermTheme(id: string, appTheme: 'dark' | 'light', custom: TermThemeConfig): XtermTheme {
  if (id === 'custom') return configToXterm(custom);
  if (id === 'auto' || !TERM_PRESETS.some((p) => p.id === id)) {
    return appTheme === 'dark' ? DARK_THEME : LIGHT_THEME;
  }
  const preset = TERM_PRESETS.find((p) => p.id === id)!;
  return configToXterm(preset.config);
}



async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

type TermStatus = 'connecting' | 'ready' | 'closed' | 'error';

interface TabState {
  id: string;
  title: string;
  nonce: number;
  status: TermStatus;
  notice: string;
}

interface PaneState {
  id: string;
  tabs: TabState[];
  active: string;
  flex: number;
}

export interface TerminalSessionHandle {
  clear: () => void;
  fit: () => void;
  getText: () => string;
}

const statusLabel = (status: TermStatus) =>
  status === 'ready' ? '已连接' : status === 'connecting' ? '连接中…' : status === 'closed' ? '已断开' : '错误';

const TerminalSession = forwardRef<TerminalSessionHandle, {
  nonce: number;
  active: boolean;
  fontSize: number;
  theme: XtermTheme;
  onStatus: (status: TermStatus, notice: string) => void;
}>(function TerminalSession({ nonce, active, fontSize, theme, onStatus }, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<any>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const fitRef = useRef<any>(null);

  useImperativeHandle(ref, () => ({
    clear: () => { try { termRef.current?.clear(); } catch {} },
    fit: () => { try { fitRef.current?.fit(); } catch {} },
    getText: () => {
      const term = termRef.current;
      if (!term) return '';
      try {
        const buffer = term.buffer.active;
        const lines: string[] = [];
        for (let i = 0; i < buffer.length; i += 1) {
          const line = buffer.getLine(i);
          lines.push(line ? line.translateToString(true) : '');
        }
        return lines.join('\n').replace(/\s+$/, '');
      } catch {
        return '';
      }
    },
  }), []);

  useEffect(() => {
    let disposed = false;
    let ro: ResizeObserver | null = null;
    let keepalive: any = null;
    let fitTimer: any = null;
    onStatus('connecting', '');

    (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
      ]);
      if (disposed || !hostRef.current) return;

      const term = new Terminal({
        cursorBlink: true,
        fontSize,
        fontFamily: 'Monaco, Menlo, Consolas, "DejaVu Sans Mono", monospace',
        scrollback: 6000,
        allowTransparency: true,
        theme,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      fitRef.current = fit;
      term.open(hostRef.current);
      termRef.current = term;
      const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
      term.attachCustomKeyEventHandler((e: KeyboardEvent) => {
        if (e.type !== 'keydown') return true;
        const key = e.key.toLowerCase();
        const copyMod = isMac ? e.metaKey : e.ctrlKey;
        if (copyMod && key === 'c') {
          const selected = term.getSelection();
          if (selected) {
            e.preventDefault();
            e.stopPropagation();
            void copyToClipboard(selected);
            return false;
          }
          if (isMac) {
            e.preventDefault();
            e.stopPropagation();
            return false;
          }
          return true;
        }
        if (copyMod && key === 'v') {
          // HTTP 局域网环境下 Clipboard API 不是安全上下文；交给 xterm 的原生 paste 事件
          if (!navigator.clipboard?.readText || !window.isSecureContext) return true;
          e.preventDefault();
          e.stopPropagation();
          navigator.clipboard.readText().then((text) => {
            if (text) term.paste(text);
          }).catch(() => {});
          return false;
        }
        return true;
      });


      const socketUrl = (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host + '/term';
      const ws = new WebSocket(socketUrl);
      wsRef.current = ws;
      keepalive = setInterval(() => {
        if (ws.readyState === 1) {
          try { ws.send(JSON.stringify({ type: 'ping' })); } catch {}
        }
      }, 20000);

      term.onData((data) => {
        if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'input', data }));
      });

      ws.onopen = () => {
        onStatus('ready', '');
        setTimeout(() => {
          try {
            fit.fit();
            if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
          } catch {}
        }, 40);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'data') term.write(msg.data);
        } catch {}
      };
      ws.onclose = () => {
        clearInterval(keepalive);
        keepalive = null;
        if (disposed) return;
        onStatus('closed', '连接已断开，点“重连”重新打开');
        term.write('\r\n\x1b[33m[连接已断开，点“重连”重新打开]\x1b[0m\r\n');
      };
      ws.onerror = () => {
        if (!disposed) onStatus('error', '终端连接失败，请检查登录状态');
      };

      ro = new ResizeObserver(() => {
        if (disposed || fitTimer) return;
        // 拖动窗口时合并连续 fit，避免每一帧都重排 xterm
        fitTimer = setTimeout(() => {
          fitTimer = null;
          if (disposed) return;
          try {
            fit.fit();
            if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
          } catch {}
        }, 70);
      });
      ro.observe(hostRef.current);
    })().catch((e) => {
      if (!disposed) onStatus('error', String(e).slice(0, 120));
    });

    return () => {
      disposed = true;
      if (keepalive) clearInterval(keepalive);
      if (fitTimer) clearTimeout(fitTimer);
      ro?.disconnect();
      try { wsRef.current?.close(); } catch {}
      try { termRef.current?.dispose(); } catch {}
      termRef.current = null;
      fitRef.current = null;
      wsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  useEffect(() => {
    if (termRef.current) termRef.current.options.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!termRef.current) return;
    try {
      termRef.current.options.fontSize = fontSize;
      fitRef.current?.fit();
      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        ws.send(JSON.stringify({ type: 'resize', cols: termRef.current.cols, rows: termRef.current.rows }));
      }
    } catch {}
  }, [fontSize]);

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      try { fitRef.current?.fit(); termRef.current?.focus(); } catch {}
    }, 60);
    return () => clearTimeout(timer);
  }, [active]);

  return <div className="terminal-host" ref={hostRef} />;
});

type TermSelectOption = { value: string; label: string };

function GlassSelect({ value, options, onChange, title, className, menuClassName, ariaLabel }: {
  value: string;
  options: TermSelectOption[];
  onChange: (value: string) => void;
  title?: string;
  className?: string;
  menuClassName?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, minWidth: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) || options[0];

  const openMenu = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(rect.width, 132);
    const estimated = Math.min(options.length, 11) * 27 + 10;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    let top = rect.bottom + 4;
    if (top + estimated > window.innerHeight - 8) top = Math.max(8, rect.top - estimated - 4);
    setPos({ left, top, minWidth: width });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (menuRef.current?.contains(e.target as Node) || btnRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const closeOnResize = () => setOpen(false);
    const closeOnScroll = (e: Event) => {
      // 滚轮在菜单内部滚动时不要关闭菜单；只有页面/外层滚动才关闭
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', closeOnResize);
    window.addEventListener('scroll', closeOnScroll, true);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', closeOnResize);
      window.removeEventListener('scroll', closeOnScroll, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={'term-select-btn' + (className ? ' ' + className : '')}
        title={title}
        aria-label={ariaLabel || title}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
      >
        <span className="term-select-label">{current?.label}</span>
        <span className="term-select-caret">▾</span>
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className={'term-select-menu' + (menuClassName ? ' ' + menuClassName : '')}
          role="listbox"
          style={{ left: pos.left, top: pos.top, minWidth: pos.minWidth }}
          onWheel={(e) => e.stopPropagation()}
        >
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className={o.value === value ? 'selected' : ''}
              onClick={() => { onChange(o.value); setOpen(false); }}
            >
              {o.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}

export default function TerminalPanel({ open, onClose, theme, placement = 'bottom', orientation = 'row', onOrientationChange }: {
  open: boolean;
  onClose: () => void;
  theme: 'dark' | 'light';
  placement?: 'bottom' | 'wide' | 'right';
  orientation?: 'row' | 'column';
  onOrientationChange?: (dir: 'row' | 'column') => void;
}) {
  const idRef = useRef(0);
  const makeTab = useCallback((): TabState => {
    const n = ++idRef.current;
    return { id: 'term-tab-' + n, title: '终端 ' + n, nonce: 0, status: 'connecting', notice: '' };
  }, []);
  const makePane = useCallback((): PaneState => {
    const tab = makeTab();
    return { id: 'term-pane-' + (++idRef.current), tabs: [tab], active: tab.id, flex: 1 };
  }, [makeTab]);

  const [panes, setPanes] = useState<PaneState[]>(() => {
    const raw = Number(localStorage.getItem('fd-term-split'));
    const count = Number.isFinite(raw) ? Math.max(1, Math.min(4, Math.round(raw))) : 1;
    return Array.from({ length: count }, () => {
      const tab = makeTab();
      return { id: 'term-pane-' + (++idRef.current), tabs: [tab], active: tab.id, flex: 1 };
    });
  });
  const [focusedPaneId, setFocusedPaneId] = useState(() => panes[0].id);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyText, setCopyText] = useState('');
  const [copyDone, setCopyDone] = useState(false);
  const copyRef = useRef<HTMLTextAreaElement>(null);
  const prevHeight = useRef<number | null>(null);
  const sessionRefs = useRef(new Map<string, TerminalSessionHandle | null>());
  const gridRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [fontSize, setFontSize] = useState(() => {
    const v = Number(localStorage.getItem('fd-term-font'));
    return Number.isFinite(v) && v >= 9 && v <= 22 ? v : 12;
  });
  const [height, setHeight] = useState(() => {
    const raw = localStorage.getItem('fd-term-height');
    const v = Number(raw);
    return Number.isFinite(v) && v >= 120 && v <= window.innerHeight * 0.8 ? v : 264;
  });
  const [termThemeId, setTermThemeId] = useState(() => {
    const fallback = readDefaultTheme();
    if (fallback) return fallback.id;
    const saved = localStorage.getItem('fd-term-theme') || 'auto';
    return saved === 'auto' || saved === 'custom' || TERM_PRESETS.some((p) => p.id === saved) ? saved : 'auto';
  });
  const [customTheme, setCustomTheme] = useState<TermThemeConfig>(() => {
    const fallback = readDefaultTheme();
    if (fallback?.id === 'custom') return fallback.custom;
    try { return normalizeThemeConfig(JSON.parse(localStorage.getItem('fd-term-custom') || 'null')); }
    catch { return { ...DEFAULT_CUSTOM }; }
  });
  const [themeEditorOpen, setThemeEditorOpen] = useState(false);
  const [themeEditorPreset, setThemeEditorPreset] = useState('auto');
  const [themeDraft, setThemeDraft] = useState<TermThemeConfig>(() => ({ ...DEFAULT_CUSTOM }));
  const termTheme = useMemo(
    () => resolveTermTheme(termThemeId, theme, customTheme),
    [termThemeId, theme, customTheme],
  );

  useEffect(() => {
    localStorage.setItem('fd-term-height', String(Math.round(height)));
  }, [height]);

  useEffect(() => {
    localStorage.setItem('fd-term-split', String(panes.length));
    if (!panes.some((p) => p.id === focusedPaneId) && panes[0]) setFocusedPaneId(panes[0].id);
  }, [panes, focusedPaneId]);

  useEffect(() => {
    if (!maximized) return;
    const onResize = () => setHeight(Math.max(120, window.innerHeight * 0.78));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [maximized]);

  useEffect(() => {
    // 切换横向 / 纵向拆分时，按新的方向重新均分，避免沿用另一方向的宽度比例
    setPanes((ps) => ps.map((p) => ({ ...p, flex: 1 })));
  }, [orientation]);

  useEffect(() => {
    localStorage.setItem('fd-term-font', String(fontSize));
  }, [fontSize]);

  useEffect(() => {
    localStorage.setItem('fd-term-theme', termThemeId);
  }, [termThemeId]);

  useEffect(() => {
    localStorage.setItem('fd-term-custom', JSON.stringify(customTheme));
  }, [customTheme]);

  useEffect(() => {
    if (minimized) return;
    const timer = setTimeout(() => {
      sessionRefs.current.forEach((h) => { try { h?.fit(); } catch {} });
    }, 80);
    return () => clearTimeout(timer);
  }, [minimized, height, panes.length]);

  const updateTab = useCallback((paneId: string, tabId: string, patch: Partial<TabState>) => {
    setPanes((ps) => ps.map((p) => p.id !== paneId ? p : {
      ...p,
      tabs: p.tabs.map((t) => t.id === tabId ? { ...t, ...patch } : t),
    }));
  }, []);

  const reportStatus = useCallback((paneId: string, tabId: string, status: TermStatus, notice: string) => {
    updateTab(paneId, tabId, { status, notice });
  }, [updateTab]);

  const activateTab = useCallback((paneId: string, tabId: string) => {
    setFocusedPaneId(paneId);
    setPanes((ps) => ps.map((p) => p.id === paneId ? { ...p, active: tabId } : p));
  }, []);

  const addTab = useCallback((paneId: string) => {
    const tab = makeTab();
    setFocusedPaneId(paneId);
    setPanes((ps) => ps.map((p) => p.id === paneId ? { ...p, tabs: [...p.tabs, tab], active: tab.id } : p));
  }, [makeTab]);

  const closeTab = useCallback((paneId: string, tabId: string) => {
    setPanes((ps) => {
      const pane = ps.find((p) => p.id === paneId);
      if (!pane) return ps;
      if (pane.tabs.length <= 1) {
        if (ps.length <= 1) return ps;
        return ps.filter((p) => p.id !== paneId);
      }
      const tabs = pane.tabs.filter((t) => t.id !== tabId);
      let active = pane.active;
      if (active === tabId) {
        const idx = pane.tabs.findIndex((t) => t.id === tabId);
        active = tabs[Math.min(idx, tabs.length - 1)].id;
      }
      return ps.map((p) => p.id === paneId ? { ...p, tabs, active } : p);
    });
  }, []);

  const closePane = useCallback((paneId: string) => {
    setPanes((ps) => ps.length <= 1 ? ps : ps.filter((p) => p.id !== paneId));
  }, []);

  const setSplitCount = useCallback((next: number) => {
    const count = Math.max(1, Math.min(4, Math.round(next)));
    setPanes((ps) => {
      if (count === ps.length) return ps;
      let out;
      if (count < ps.length) out = ps.slice(0, count);
      else {
        out = [...ps];
        while (out.length < count) out.push(makePane());
      }
      return out.map((p) => ({ ...p, flex: 1 }));
    });
  }, [makePane]);

  function openThemeEditor() {
    const preset = TERM_PRESETS.find((p) => p.id === termThemeId);
    const base = termThemeId === 'custom'
      ? customTheme
      : termThemeId === 'auto'
        ? (theme === 'dark' ? AUTO_DARK_CONFIG : AUTO_LIGHT_CONFIG)
        : preset?.config || (theme === 'dark' ? TERM_PRESETS[0].config : TERM_PRESETS.find((p) => p.id === 'github-light')!.config);
    setThemeDraft({ ...base });
    setThemeEditorPreset(termThemeId === 'custom' || termThemeId === 'auto' || preset ? termThemeId : 'auto');
    setThemeEditorOpen(true);
  }

  function selectEditorPreset(id: string) {
    setThemeEditorPreset(id);
    if (id === 'custom') {
      setThemeDraft({ ...customTheme });
      return;
    }
    if (id === 'auto') {
      setThemeDraft({ ...(theme === 'dark' ? AUTO_DARK_CONFIG : AUTO_LIGHT_CONFIG) });
      return;
    }
    const preset = TERM_PRESETS.find((p) => p.id === id);
    if (preset) setThemeDraft({ ...preset.config });
  }

  function saveCustomTheme() {
    if (themeEditorPreset !== 'custom') {
      setTermThemeId(themeEditorPreset);
      setThemeEditorOpen(false);
      return;
    }
    setCustomTheme({ ...themeDraft });
    setTermThemeId('custom');
    setThemeEditorOpen(false);
  }

  function saveAsDefaultTheme() {
    const id = themeEditorPreset;
    const custom = id === 'custom' ? { ...themeDraft } : customTheme;
    localStorage.setItem('fd-term-default', JSON.stringify({ id, custom }));
    if (id === 'custom') setCustomTheme({ ...themeDraft });
    setTermThemeId(id);
    localStorage.setItem('fd-term-theme', id);
  }

  function restoreDefaultTheme() {
    const def = readDefaultTheme();
    if (!def) {
      setThemeEditorPreset('custom');
      setThemeDraft({ ...DEFAULT_CUSTOM });
      return;
    }
    setThemeEditorPreset(def.id);
    if (def.id === 'custom') {
      setThemeDraft({ ...def.custom });
    } else if (def.id === 'auto') {
      setThemeDraft({ ...(theme === 'dark' ? AUTO_DARK_CONFIG : AUTO_LIGHT_CONFIG) });
    } else {
      const preset = TERM_PRESETS.find((p) => p.id === def.id);
      setThemeDraft({ ...(preset?.config || DEFAULT_CUSTOM) });
    }
  }

  function equalizePanes() {
    setPanes((ps) => ps.map((p) => ({ ...p, flex: 1 })));
  }

  function startPaneResize(e: React.PointerEvent<HTMLDivElement>, index: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const grid = gridRef.current;
    const left = panes[index];
    const right = panes[index + 1];
    if (!grid || !left || !right) return;
    const vertical = orientation === 'column';
    const totalPx = vertical ? grid.clientHeight : grid.clientWidth;
    const totalFlex = panes.reduce((sum, p) => sum + p.flex, 0);
    if (!totalPx || !totalFlex) return;
    const pxPerFlex = totalPx / totalFlex;
    const minFlex = 110 / pxPerFlex;
    const startX = e.clientX;
    const startY = e.clientY;
    const paneEls = Array.from(grid.querySelectorAll<HTMLElement>('[data-pane-id]'));
    const leftEl = paneEls[index];
    const rightEl = paneEls[index + 1];
    let latestA = left.flex;
    let latestB = right.flex;
    let raf = 0;
    const paint = () => {
      raf = 0;
      if (leftEl) leftEl.style.flexGrow = String(latestA);
      if (rightEl) rightEl.style.flexGrow = String(latestB);
    };
    const move = (ev: PointerEvent) => {
      const delta = (vertical ? ev.clientY - startY : ev.clientX - startX) / pxPerFlex;
      let a = left.flex + delta;
      let b = right.flex - delta;
      if (a < minFlex) { b -= minFlex - a; a = minFlex; }
      if (b < minFlex) { a -= minFlex - b; b = minFlex; }
      latestA = Math.max(minFlex, a);
      latestB = Math.max(minFlex, b);
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-term-pane-resizing', 'fd-term-pane-resizing-v');
      setPanes((ps) => ps.map((p, i) => (
        i === index ? { ...p, flex: latestA } : i === index + 1 ? { ...p, flex: latestB } : p
      )));
    };
    document.body.classList.add(vertical ? 'fd-term-pane-resizing-v' : 'fd-term-pane-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function terminalMaxHeight() {
    return Math.max(120, window.innerHeight * 0.78);
  }

  function toggleMaximize() {
    if (minimized) {
      setMinimized(false);
      prevHeight.current = height;
      setHeight(terminalMaxHeight());
      setMaximized(true);
      return;
    }
    if (maximized) {
      const restore = prevHeight.current;
      setHeight(restore && restore >= 120 ? restore : 264);
      prevHeight.current = null;
      setMaximized(false);
      return;
    }
    prevHeight.current = height;
    setHeight(terminalMaxHeight());
    setMaximized(true);
  }

  function startResize(e: React.PointerEvent) {
    if (minimized || e.button !== 0) return;
    e.preventDefault();
    setMaximized(false);
    prevHeight.current = null;
    const startY = e.clientY;
    const startH = height;
    let latest = startH;
    let raf = 0;
    document.body.classList.add('fd-resizing-v');
    const paint = () => {
      raf = 0;
      if (panelRef.current) panelRef.current.style.height = latest + 'px';
    };
    const move = (ev: PointerEvent) => {
      latest = Math.max(120, Math.min(window.innerHeight * 0.78, startH + (startY - ev.clientY)));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-resizing-v');
      if (panelRef.current) panelRef.current.style.height = latest + 'px';
      setHeight(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  const focusedPane = panes.find((p) => p.id === focusedPaneId) || panes[0];
  const focusedTab = focusedPane?.tabs.find((t) => t.id === focusedPane.active) || focusedPane?.tabs[0];

  function openCopy() {
    const text = focusedTab ? sessionRefs.current.get(focusedTab.id)?.getText() || '' : '';
    setCopyText(text || '（终端暂无输出）');
    setCopyDone(false);
    setCopyOpen(true);
    setTimeout(() => copyRef.current?.focus(), 50);
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(copyText);
    } catch {
      copyRef.current?.select();
      try { document.execCommand('copy'); } catch {}
    }
    setCopyDone(true);
    setTimeout(() => setCopyDone(false), 1500);
  }

  if (!open) return null;
  const isMinimized = minimized && placement !== 'right';

  return (
    <>
    <section
      ref={panelRef}
      className={'terminal-panel' + (isMinimized ? ' minimized' : '') + (placement === 'right' ? ' side' : '')}
      style={{ height: placement === 'right' ? '100%' : (isMinimized ? 30 : height) }}
    >
      {placement !== 'right' && (
        <div className="terminal-resizer" onPointerDown={startResize} title="拖动调整终端高度" />
      )}
      <header className="terminal-head">
        <TerminalIcon size={14} />
        <span>终端</span>
        <span className={'term-status ' + (focusedTab?.status || 'connecting')} />
        <span className="term-state">{focusedTab?.notice || statusLabel(focusedTab?.status || 'connecting')}</span>
        <span className="flex-1" />
        <button className="icon-btn" title="终端配色" aria-label="终端配色" onClick={openThemeEditor}>
          <SettingsIcon size={14} />
        </button>
        <div className="term-split" title="窗口拆分">
          <GlassSelect
            className="term-split-select"
            value={String(panes.length)}
            title="窗口拆分数量"
            ariaLabel="窗口拆分数量"
            options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) => setSplitCount(Number(v))}
          />
        </div>
        <button
          className="icon-btn"
          title={orientation === 'row' ? '拆分方向：横向（左右），点击切换纵向' : '拆分方向：纵向（上下），点击切换横向'}
          aria-label="切换终端拆分方向"
          onClick={() => onOrientationChange?.(orientation === 'row' ? 'column' : 'row')}
        >
          <span className="term-dir-icon">{orientation === 'row' ? '⇄' : '⇅'}</span>
        </button>
        <GlassSelect
          className="term-font-select"
          value={String(fontSize)}
          title="终端字号"
          ariaLabel="终端字号"
          options={[9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22].map((n) => ({ value: String(n), label: n + 'px' }))}
          onChange={(v) => setFontSize(Number(v))}
        />
        <button className="btn tiny ghost" onClick={() => {
          if (focusedTab) sessionRefs.current.get(focusedTab.id)?.clear();
        }}>清屏</button>
        <button className="btn tiny ghost" onClick={() => {
          if (!focusedTab || !focusedPane) return;
          updateTab(focusedPane.id, focusedTab.id, { nonce: focusedTab.nonce + 1, status: 'connecting', notice: '' });
        }}>重连</button>
        <button className="btn tiny ghost" onClick={openCopy} title="选择或复制终端文本">复制文本</button>
        {placement !== 'right' && (
          <>
            <button
              className="icon-btn"
              onClick={toggleMaximize}
              title={minimized ? '还原并最大化终端' : maximized ? '还原终端高度' : '最大化终端'}
              aria-label={minimized ? '还原并最大化终端' : maximized ? '还原终端高度' : '最大化终端'}
            >
              {maximized && !minimized ? <CompressIcon size={14} /> : <ExpandIcon size={14} />}
            </button>
            <button
              className="icon-btn"
              onClick={() => setMinimized((v) => !v)}
              title={minimized ? '恢复终端' : '最小化终端'}
            >
              {minimized ? '▢' : '—'}
            </button>
          </>
        )}
        <button className="icon-btn" onClick={onClose} title="隐藏终端"><CloseIcon size={14} /></button>
      </header>

      <div className={'terminal-grid' + (orientation === 'column' ? ' column' : '')} ref={gridRef}>
        {panes.map((pane, index) => (
          <Fragment key={pane.id}>
            {index > 0 && (
              <div
                className="terminal-splitter"
                title="拖动调整窗格宽度，双击平均分配"
                onPointerDown={(e) => startPaneResize(e, index - 1)}
                onDoubleClick={equalizePanes}
              />
            )}
            <section
              data-pane-id={pane.id}
              className={'terminal-pane' + (pane.id === focusedPaneId ? ' focused' : '')}
              style={{ flexGrow: pane.flex, flexBasis: 0 }}
              onPointerDown={() => setFocusedPaneId(pane.id)}
            >
            <div className="terminal-pane-head">
              <div className="terminal-tabs" role="tablist">
                {pane.tabs.map((tab) => (
                  <div
                    key={tab.id}
                    className={'terminal-tab' + (tab.id === pane.active ? ' active' : '')}
                    role="tab"
                    aria-selected={tab.id === pane.active}
                    tabIndex={0}
                    title={tab.notice || tab.title}
                    onClick={() => activateTab(pane.id, tab.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        activateTab(pane.id, tab.id);
                      }
                    }}
                  >
                    <span className={'term-status ' + tab.status} />
                    <span className="terminal-tab-name">{tab.title}</span>
                    {(pane.tabs.length > 1 || panes.length > 1) && (
                      <button
                        type="button"
                        className="terminal-tab-close"
                        title="关闭标签"
                        onClick={(e) => { e.stopPropagation(); closeTab(pane.id, tab.id); }}
                      >×</button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="terminal-tab-add"
                  title="新建终端标签"
                  onClick={(e) => { e.stopPropagation(); addTab(pane.id); }}
                >+</button>
              </div>
              {panes.length > 1 && (
                <button
                  type="button"
                  className="terminal-pane-close"
                  title="关闭此窗格"
                  onClick={(e) => { e.stopPropagation(); closePane(pane.id); }}
                >×</button>
              )}
            </div>
            <div className="terminal-pane-body">
              {pane.tabs.map((tab) => (
                <div
                  key={tab.id}
                  className={'terminal-session' + (tab.id === pane.active ? ' active' : '')}
                >
                  <TerminalSession
                    ref={(handle) => {
                      if (handle) sessionRefs.current.set(tab.id, handle);
                      else sessionRefs.current.delete(tab.id);
                    }}
                    nonce={tab.nonce}
                    active={tab.id === pane.active}
                    fontSize={fontSize}
                    theme={termTheme}
                    onStatus={(status, notice) => reportStatus(pane.id, tab.id, status, notice)}
                  />
                </div>
              ))}
            </div>
            </section>
          </Fragment>
        ))}
      </div>
    </section>
    {copyOpen && createPortal(
      <>
        <div className="modal-scrim" onClick={() => setCopyOpen(false)} />
        <div className="modal term-copy-modal" role="dialog" aria-label="终端文本">
          <h2>终端文本</h2>
          <p className="modal-sub">长按或拖动选择需要的文字；也可以直接点“复制全部”。</p>
          <textarea
            ref={copyRef}
            className="term-copy-text"
            readOnly
            spellCheck={false}
            value={copyText}
            onKeyDown={(e) => { if (e.key === 'Escape') setCopyOpen(false); }}
          />
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => copyRef.current?.select()}>全选</button>
            <span className="flex-1" />
            <button type="button" className="btn" onClick={() => setCopyOpen(false)}>关闭</button>
            <button type="button" className="btn primary" onClick={copyAll}>{copyDone ? '已复制' : '复制全部'}</button>
          </div>
        </div>
      </>,
      document.body,
    )}
    {themeEditorOpen && (
      <TermThemeEditor
        draft={themeDraft}
        selectedPreset={themeEditorPreset}
        onSelectPreset={selectEditorPreset}
        onChange={(next) => { setThemeDraft(next); setThemeEditorPreset('custom'); }}
        onClose={() => setThemeEditorOpen(false)}
        onSave={saveCustomTheme}
        onSetDefault={saveAsDefaultTheme}
        onResetDefault={restoreDefaultTheme}
      />
    )}
    </>
  );
}

const THEME_FIELDS: { key: keyof TermThemeConfig; label: string }[] = [
  { key: 'background', label: '背景' },
  { key: 'foreground', label: '前景' },
  { key: 'cursor', label: '光标' },
  { key: 'selection', label: '选区' },
  { key: 'black', label: '黑' },
  { key: 'red', label: '红' },
  { key: 'green', label: '绿' },
  { key: 'yellow', label: '黄' },
  { key: 'blue', label: '蓝' },
  { key: 'magenta', label: '品红' },
  { key: 'cyan', label: '青' },
  { key: 'white', label: '白' },
];

function TermThemeEditor({ draft, selectedPreset, onSelectPreset, onChange, onClose, onSave, onSetDefault, onResetDefault }: {
  draft: TermThemeConfig;
  selectedPreset: string;
  onSelectPreset: (id: string) => void;
  onChange: (next: TermThemeConfig) => void;
  onClose: () => void;
  onSave: () => void;
  onSetDefault: () => void;
  onResetDefault: () => void;
}) {
  const [savedAsDefault, setSavedAsDefault] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    const onWheel = (e: WheelEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('.term-theme-modal, .term-select-menu')) return;
      e.preventDefault();
    };
    document.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('wheel', onWheel);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [onClose]);

  useEffect(() => { setSavedAsDefault(false); }, [selectedPreset]);

  const set = (key: keyof TermThemeConfig, value: string | number) => onChange({ ...draft, [key]: value });
  const locked = selectedPreset === 'auto';

  return (
    <>
      <div className="modal-scrim" onClick={onClose} />
      <div className="modal term-theme-modal" ref={modalRef} role="dialog" aria-label="终端配色">
        <h2>终端配色</h2>
        <p className="modal-sub">选择内置配色方案，或调整下方颜色自定义背景、前景、光标、选区、8 种 ANSI 颜色和透明度。</p>
        <div className="term-theme-preset-row">
          <span>配色方案</span>
          <GlassSelect
            className="term-theme-preset-select"
            menuClassName="term-theme-menu"
            value={selectedPreset}
            title="终端配色方案"
            ariaLabel="终端配色方案"
            options={[
              { value: 'auto', label: '跟随应用' },
              ...TERM_PRESETS.map((p) => ({ value: p.id, label: p.name })),
              { value: 'custom', label: '自定义…' },
            ]}
            onChange={onSelectPreset}
          />
        </div>
        {locked && (
          <p className="term-theme-auto-note">跟随应用模式会自动匹配系统深色 / 浅色主题，并使用内置高对比配色；此模式下不能自定义颜色或透明度，切换到其他方案后可调整。</p>
        )}
        <div
          className="term-theme-preview"
          style={{ background: rgba(draft.background, draft.opacity), color: draft.foreground }}
        >
          <div>
            <span style={{ color: draft.green }}>user@filedeck</span>
            <span style={{ color: draft.white }}>:</span>
            <span style={{ color: draft.blue }}>~</span>
            <span>$ echo "主题预览"</span>
          </div>
          <div className="term-theme-swatches">
            {(['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const).map((k) => (
              <span key={k} style={{ background: draft[k] }} />
            ))}
          </div>
        </div>
        <div className="term-theme-grid">
          {THEME_FIELDS.map((f) => (
            <label key={f.key} className="term-theme-color">
              <span>{f.label}</span>
              <input
                type="color"
                value={String(draft[f.key])}
                disabled={locked}
                onChange={(e) => set(f.key, e.target.value)}
              />
            </label>
          ))}
        </div>
        <label className="term-theme-range">
          <span>背景透明度</span>
          <input
            type="range" min={0} max={100} step={1}
            value={100 - draft.opacity}
            disabled={locked}
            onChange={(e) => set('opacity', 100 - Number(e.target.value))}
          />
          <b>{100 - draft.opacity}%</b>
        </label>
        <label className="term-theme-range">
          <span>选区透明度</span>
          <input
            type="range" min={0} max={100} step={1}
            value={100 - draft.selectionOpacity}
            disabled={locked}
            onChange={(e) => set('selectionOpacity', 100 - Number(e.target.value))}
          />
          <b>{100 - draft.selectionOpacity}%</b>
        </label>
        <p className="term-theme-hint">透明度 100% = 完全透明，0% = 完全不透明。</p>
        <div className="modal-actions">
          <button type="button" className="btn" disabled={locked} onClick={onResetDefault}>恢复默认</button>
          <button type="button" className="btn" onClick={() => { onSetDefault(); setSavedAsDefault(true); }}>{savedAsDefault ? '已设为默认' : '设为默认'}</button>
          <span className="flex-1" />
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="button" className="btn primary" onClick={onSave}>保存并应用</button>
        </div>
      </div>
    </>
  );
}
