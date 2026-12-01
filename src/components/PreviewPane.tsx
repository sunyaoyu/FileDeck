import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import type { Entry, Meta } from '../types';
import { basename, formatBytes, formatDate, kindLabel, pdfHref } from '../utils';
import PreviewBody from '../preview';
import { colorKey } from '../theme';
import {
  CloseIcon, CopyIcon, DownloadIcon, ExternalIcon, InfoIcon, KindIcon, ExpandIcon, CompressIcon,
} from './Icons';

type WindowRect = { x: number; y: number; w: number; h: number };

const clampNum = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

function initialWindowRect(): WindowRect {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.max(240, Math.min(1100, Math.round(vw * 0.78), vw - 16));
  const h = Math.max(220, Math.min(860, Math.round(vh * 0.80), vh - 16));
  return { x: Math.round((vw - w) / 2), y: Math.round((vh - h) / 2), w, h };
}

class Boundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : '预览出错' };
  }
  componentDidCatch() {}
  render() {
    if (this.state.error) {
      return <div className="empty error">预览失败：{this.state.error}</div>;
    }
    return this.props.children;
  }
}

export default function PreviewPane({
  entry, open, onClose, onNavigate,
}: {
  entry: Entry;
  open: boolean;
  onClose: () => void;
  onNavigate: (p: string) => void;
}) {
  const [showInfo, setShowInfo] = useState(false);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyNotice, setCopyNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const copyTimer = useRef<number | null>(null);
  const [windowed, setWindowed] = useState(false);
  const [windowMax, setWindowMax] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [rect, setRect] = useState<WindowRect>(initialWindowRect);
  const savedRect = useRef<WindowRect | null>(null);
  const [width, setWidth] = useState(() => {
    const v = Number(localStorage.getItem('fd-preview-w'));
    return Number.isFinite(v) && v >= 340 ? v : 0;
  });
  const paneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (width) localStorage.setItem('fd-preview-w', String(Math.round(width)));
  }, [width]);

  useEffect(() => () => {
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
  }, []);

  useEffect(() => {
    if (!windowed) return;
    const onResize = () => {
      if (windowMax) {
        setRect({ x: 8, y: 8, w: Math.max(240, window.innerWidth - 16), h: Math.max(220, window.innerHeight - 16) });
        return;
      }
      setRect((r) => {
        const w = Math.min(r.w, Math.max(240, window.innerWidth - 16));
        const h = Math.min(r.h, Math.max(220, window.innerHeight - 16));
        return { w, h, x: clampNum(r.x, 0, Math.max(0, window.innerWidth - w)), y: clampNum(r.y, 0, Math.max(0, window.innerHeight - h)) };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [windowed, windowMax]);

  useEffect(() => {
    setShowInfo(false);
    setMeta(null);
  }, [entry.path]);

  useEffect(() => {
    if (showInfo && !meta) {
      api.meta(entry.path).then(setMeta).catch(() => {});
    }
  }, [showInfo, meta, entry.path]);

  function startResize(e: React.PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = paneRef.current?.getBoundingClientRect().width || 600;
    const sidebarW = document.querySelector('.sidebar')?.getBoundingClientRect().width || 0;
    let latest = startW;
    let raf = 0;
    document.body.classList.add('fd-resizing-h');
    const paint = () => {
      raf = 0;
      paneRef.current?.style.setProperty('--preview-w', latest + 'px');
    };
    const move = (ev: PointerEvent) => {
      const max = Math.max(340, window.innerWidth - sidebarW - 320);
      latest = Math.max(340, Math.min(max, startW + (startX - ev.clientX)));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-resizing-h');
      paneRef.current?.style.setProperty('--preview-w', latest + 'px');
      setWidth(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function resetWidth() {
    setWidth(0);
    localStorage.removeItem('fd-preview-w');
  }

  function openWindow() {
    savedRect.current = null;
    setRect(initialWindowRect());
    setWindowMax(false);
    setMinimized(false);
    setWindowed(true);
  }

  function closeWindow() {
    setWindowed(false);
    setWindowMax(false);
    setMinimized(false);
    savedRect.current = null;
  }

  function toggleWindowMax() {
    if (!windowed) return;
    if (windowMax) {
      setWindowMax(false);
      if (savedRect.current) setRect(savedRect.current);
      return;
    }
    savedRect.current = rect;
    setRect({ x: 8, y: 8, w: Math.max(240, window.innerWidth - 16), h: Math.max(220, window.innerHeight - 16) });
    setWindowMax(true);
  }

  function restoreWindow() {
    setMinimized(false);
  }

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    if (!windowed || windowMax || minimized || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea')) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = rect;
    const move = (ev: PointerEvent) => {
      setRect({
        ...orig,
        x: clampNum(orig.x + ev.clientX - startX, 0, Math.max(0, window.innerWidth - orig.w)),
        y: clampNum(orig.y + ev.clientY - startY, 0, Math.max(0, window.innerHeight - orig.h)),
      });
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      document.body.classList.remove('fd-window-dragging');
    };
    document.body.classList.add('fd-window-dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function startWindowResize(e: React.PointerEvent<HTMLDivElement>, dir: string) {
    if (!windowed || windowMax || minimized || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = rect;
    const minW = Math.min(360, Math.max(240, window.innerWidth - 16));
    const minH = Math.min(260, Math.max(180, window.innerHeight - 16));
    const move = (ev: PointerEvent) => {
      let { x, y, w, h } = orig;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (dir.includes('e')) w = clampNum(orig.w + dx, minW, Math.max(minW, window.innerWidth - orig.x));
      if (dir.includes('s')) h = clampNum(orig.h + dy, minH, Math.max(minH, window.innerHeight - orig.y));
      if (dir.includes('w')) {
        x = clampNum(orig.x + dx, 0, Math.max(0, orig.x + orig.w - minW));
        w = orig.w + (orig.x - x);
      }
      if (dir.includes('n')) {
        y = clampNum(orig.y + dy, 0, Math.max(0, orig.y + orig.h - minH));
        h = orig.h + (orig.y - y);
      }
      setRect({ x, y, w, h });
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      document.body.classList.remove('fd-window-resizing');
    };
    document.body.classList.add('fd-window-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function showCopyNotice(text: string, ok: boolean) {
    setCopyNotice({ text, ok });
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyNotice(null), 1800);
  }

  function markCopied() {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function copyPath() {
    try {
      await navigator.clipboard.writeText(entry.path);
      markCopied();
      showCopyNotice('路径已复制', true);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = entry.path;
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
      if (ok) {
        markCopied();
        showCopyNotice('路径已复制', true);
      } else {
        showCopyNotice('复制失败，请手动复制', false);
      }
    }
  }

  const tabHref = entry.kind === 'pdf' || entry.kind === 'pptx'
    ? pdfHref(entry.path, entry.kind === 'pptx')
    : api.raw(entry.path);

  return (
    <>
      {windowed && minimized && (
        <button type="button" className="preview-dock" onClick={restoreWindow} title="还原预览窗口">
          <span className="preview-dock-icon"><KindIcon kind={entry.kind} size={18} /></span>
          <span className="preview-dock-name">{entry.name}</span>
          <span className="preview-dock-action">还原</span>
        </button>
      )}
      <aside
        ref={paneRef}
        className={`preview-pane${open ? ' open' : ''}${windowed ? ' preview-window' : ''}${windowMax ? ' window-maximized' : ''}${minimized ? ' window-minimized' : ''}`}
        style={windowed
          ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h }
          : { ['--preview-w' as any]: width ? width + 'px' : undefined }}
      >
        {!windowed && (
          <div
            className="preview-resizer"
            onPointerDown={startResize}
            onDoubleClick={resetWidth}
            title="拖动调整预览宽度，双击恢复默认"
          />
        )}

        {windowed ? (
          <div
            className="preview-window-bar"
            onPointerDown={startDrag}
            onDoubleClick={(e) => {
              if (!(e.target as HTMLElement).closest('button, a')) toggleWindowMax();
            }}
          >
            <div className="mac-dots" role="group" aria-label="窗口控制">
              <button type="button" className="mac-dot close" onClick={closeWindow} title="关闭弹窗" aria-label="关闭弹窗" />
              <button type="button" className="mac-dot min" onClick={() => setMinimized(true)} title="最小化" aria-label="最小化" />
              <button type="button" className="mac-dot max" onClick={toggleWindowMax} title={windowMax ? '还原' : '最大化'} aria-label={windowMax ? '还原' : '最大化'} />
            </div>
            <span className={`preview-window-icon kind-${entry.kind}`}><KindIcon kind={entry.kind} size={17} /></span>
            <div className="preview-window-title" title={entry.path}>{entry.name}</div>
            <span className="preview-window-kind">{kindLabel(entry.kind)}</span>
            <div className="preview-window-actions">
              <button className="icon-btn" title={copied ? '已复制' : '复制路径'} onClick={copyPath}>
                <CopyIcon size={15} />
              </button>
              <a className="icon-btn" title="下载" href={api.raw(entry.path, true)}><DownloadIcon size={15} /></a>
              <a className="icon-btn" title="新标签打开" href={tabHref} target="_blank" rel="noreferrer">
                <ExternalIcon size={15} />
              </a>
              <button className="icon-btn" title="文件信息" onClick={() => setShowInfo((v) => !v)}>
                <InfoIcon size={15} />
              </button>
              <button
                className="btn tiny ghost preview-window-restore"
                onClick={closeWindow}
                title="还原到侧栏预览（关闭弹窗）"
              >
                <CompressIcon size={13} /> 还原
              </button>
            </div>
          </div>
        ) : (
          <div className="preview-head">
            <button className="icon-btn mobile-only" onClick={onClose} title="返回"><CloseIcon size={18} /></button>
            <span className={`preview-icon kind-${entry.kind}`}><KindIcon kind={entry.kind} size={19} /></span>
            <div className="preview-title">
              <div className="preview-name" data-color={colorKey(entry.kind)} title={entry.name}>{entry.name}</div>
              <div className="preview-sub">{kindLabel(entry.kind)} · {formatBytes(entry.size)}</div>
            </div>
            <div className="preview-actions">
              <button className="icon-btn" title={copied ? '已复制' : '复制路径'} onClick={copyPath}>
                <CopyIcon size={16} />
              </button>
              <a className="icon-btn" title="下载" href={api.raw(entry.path, true)}><DownloadIcon size={16} /></a>
              <a className="icon-btn" title="新标签打开" href={tabHref} target="_blank" rel="noreferrer">
                <ExternalIcon size={16} />
              </a>
              <button className="icon-btn" title="文件信息" onClick={() => setShowInfo((v) => !v)}>
                <InfoIcon size={16} />
              </button>
              <button className="icon-btn desktop-only" title="打开预览弹窗" aria-label="打开预览弹窗" onClick={openWindow}><ExpandIcon size={16} /></button>
              <button className="icon-btn desktop-only" title="关闭" onClick={onClose}><CloseIcon size={16} /></button>
            </div>
          </div>
        )}

      {copyNotice && (
        <div
          className={'preview-copy-toast' + (copyNotice.ok ? '' : ' error')}
          role="status"
          aria-live="polite"
        >
          {copyNotice.text}
        </div>
      )}

      {showInfo && (
        <div className="info-panel">
          {meta ? (
            <div className="meta-grid">
              <span>路径</span><span className="mono wrap">{meta.path}</span>
              <span>大小</span><span>{formatBytes(meta.size)} ({meta.size.toLocaleString()} 字节)</span>
              <span>类型</span><span>{meta.mime}</span>
              <span>权限</span><span className="mono">{meta.mode} · {meta.modeOctal}</span>
              <span>所有者</span><span>{meta.uid}:{meta.gid}</span>
              <span>修改时间</span><span>{formatDate(meta.mtime)}</span>
              <span>创建时间</span><span>{formatDate(meta.ctime)}</span>
              <span>inode</span><span className="mono">{meta.ino} · {meta.nlink} 个链接</span>
            </div>
          ) : <div className="muted small">读取中…</div>}
        </div>
      )}

      <div className="preview-body">
        <Boundary key={entry.path}>
          <PreviewBody entry={entry} />
        </Boundary>
      </div>

      {windowed && !windowMax && !minimized && (
        <>
          {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((dir) => (
            <div
              key={dir}
              className={'preview-window-handle ' + dir}
              onPointerDown={(e) => startWindowResize(e, dir)}
            />
          ))}
        </>
      )}
    </aside>
    </>
  );
}