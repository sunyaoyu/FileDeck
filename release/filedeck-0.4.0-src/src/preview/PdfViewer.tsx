import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { api } from '../api';
import { basename, dirname } from '../utils';
import {
  BookOpenIcon, ChevronLeft, ChevronRight, ColumnsIcon, DownloadIcon, ListIcon,
  ExternalIcon, MoonIcon, SearchIcon, ExpandIcon, CompressIcon,
} from '../components/Icons';

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc + (workerSrc.includes('?') ? '&' : '?') + 'v=5';

interface OutlineNode {
  title: string;
  page: number | null;
  children: OutlineNode[];
}

interface Props {
  src: string;
  title: string;
  downloadHref: string;
  newTabHref?: string;
}

async function buildOutline(items: any[], doc: any): Promise<OutlineNode[]> {
  const out: OutlineNode[] = [];
  for (const item of items) {
    let page: number | null = null;
    try {
      let dest = item.dest;
      if (typeof dest === 'string') dest = await doc.getDestination(dest);
      if (Array.isArray(dest) && dest[0]) {
        const idx = await doc.getPageIndex(dest[0]);
        page = idx + 1;
      }
    } catch {}
    const children = item.items && item.items.length ? await buildOutline(item.items, doc) : [];
    out.push({ title: item.title || '(无标题)', page, children });
  }
  return out;
}

export default function PdfViewer({ src, title, downloadHref, newTabHref }: Props) {
  const [doc, setDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(1.2);
  const [fit, setFit] = useState(true);
  const [spread, setSpread] = useState(false);
  const [continuous, setContinuous] = useState(false);
  const [visiblePage, setVisiblePage] = useState(1);
  const [night, setNight] = useState(false);
  const [outline, setOutline] = useState<OutlineNode[] | null>(null);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [outlineWidth, setOutlineWidth] = useState(() => {
    const saved = Number(localStorage.getItem('fd-pdf-outline-w'));
    if (Number.isFinite(saved) && saved >= 200 && saved <= 760) return saved;
    return 290;
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ page: number; count: number; snippet: string }[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [containerWidth, setContainerWidth] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [fauxFullscreen, setFauxFullscreen] = useState(false);

  const viewerRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const outlineRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const task = pdfjs.getDocument({ url: src, withCredentials: true } as any);
    setLoading(true);
    setError('');
    setDoc(null);
    setPage(1);
    setOutline(null);
    setResults([]);
    setQuery('');
    task.promise.then(async (d: any) => {
      if (cancelled) { d.destroy(); return; }
      setDoc(d);
      setNumPages(d.numPages);
      setLoading(false);
      try {
        const raw = await d.getOutline();
        if (raw && raw.length) setOutline(await buildOutline(raw, d));
        else setOutline([]);
      } catch { setOutline([]); }
    }).catch((e: any) => {
      if (!cancelled) {
        setError(e?.message || 'PDF 加载失败');
        setLoading(false);
      }
    });
    return () => { cancelled = true; try { task.destroy(); } catch {} };
  }, [src]);

  useEffect(() => {
    if (loading) return;
    const el = scrollRef.current;
    if (!el) return;
    let last = -1;
    const update = () => {
      const w = el.clientWidth;
      if (w === last) return;
      last = w;
      setContainerWidth(w);
    };
    const ro = new ResizeObserver(update);
    ro.observe(el);
    update();
    return () => ro.disconnect();
  }, [loading, doc]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const active = document.fullscreenElement === viewerRef.current;
      setFullscreen(active);
      if (active) setFauxFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    const tasks: any[] = [];
    const textLayers: any[] = [];
    const host = pagesRef.current;
    if (!host) return;
    host.innerHTML = '';
    const maxContinuous = 300;
    const nums = continuous
      ? Array.from({ length: Math.min(numPages, maxContinuous) }, (_, i) => i + 1)
      : spread ? [page, page + 1].filter((n) => n <= numPages) : [page];

    (async () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const available = containerWidth || scrollRef.current?.clientWidth || 0;
      const items: { p: any; viewport: any; wrap: HTMLDivElement; effective: number }[] = [];

      // 第一遍：先把所有页的尺寸占位建好，连续模式下页面总高度立即稳定，避免边渲染边撑高导致滚动抖动
      for (const n of nums) {
        if (cancelled) return;
        const p = await doc.getPage(n);
        if (cancelled) return;
        const base = p.getViewport({ scale: 1 });
        const gap = spread ? 12 : 0;
        let effective = scale;
        if (fit && available > 0) {
          const totalBase = spread ? base.width * 2 : base.width;
          const usable = Math.max(80, available - 32 - gap);
          effective = Math.max(0.2, Math.min(3, usable / totalBase));
        }
        const viewport = p.getViewport({ scale: effective });
        const wrap = document.createElement('div');
        wrap.className = 'pdf-page' + (night ? ' night' : '');
        wrap.dataset.page = String(n);
        wrap.style.width = viewport.width + 'px';
        wrap.style.height = viewport.height + 'px';
        wrap.style.setProperty('--scale-factor', String(effective));
        if (continuous) {
          const placeholder = document.createElement('div');
          placeholder.className = 'pdf-page-placeholder';
          placeholder.textContent = '第 ' + n + ' 页';
          wrap.appendChild(placeholder);
        }
        host.appendChild(wrap);
        items.push({ p, viewport, wrap, effective });
      }

      // 第二遍：画布和文字层并行准备。文字层是透明文字，覆盖在 canvas 上，
      // 用于选中 / 复制 / 搜索；没有它的话 PDF 看起来正常，但文字完全选不中。
      for (const item of items) {
        if (cancelled) return;
        const { p, viewport, wrap, effective } = item;
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = viewport.width + 'px';
        canvas.style.height = viewport.height + 'px';
        const ph = wrap.querySelector('.pdf-page-placeholder');
        if (ph) ph.remove();
        wrap.appendChild(canvas);

        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        const task = p.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        } as any);
        tasks.push(task);
        // 先挂上 catch，避免在等待文字层时取消渲染产生未处理的 RenderingCancelledException
        const taskDone = task.promise.catch(() => {});

        let textContent: any = null;
        try { textContent = await p.getTextContent(); } catch {}
        if (cancelled) { wrap.remove(); try { task.cancel(); } catch {} return; }

        if (textContent) {
          const layerDiv = document.createElement('div');
          layerDiv.className = 'textLayer';
          wrap.appendChild(layerDiv);
          try {
            const layer = new (pdfjs as any).TextLayer({
              textContentSource: textContent,
              container: layerDiv,
              viewport,
            });
            textLayers.push(layer);
            await layer.render();
          } catch {}
        }

        const q = query.trim().toLowerCase();
        if (q.length >= 2 && textContent) {
          for (const textItem of textContent.items as any[]) {
            const str = textItem.str || '';
            if (!str || !str.toLowerCase().includes(q)) continue;
            const tx = pdfjs.Util.transform(viewport.transform, textItem.transform);
            const h = Math.hypot(tx[2], tx[3]) || 12;
            const w = (textItem.width || 0) * effective;
            const hit = document.createElement('div');
            hit.className = 'pdf-hit';
            hit.style.left = tx[4] + 'px';
            hit.style.top = (tx[5] - h) + 'px';
            hit.style.width = Math.max(8, w) + 'px';
            hit.style.height = Math.max(8, h * 1.2) + 'px';
            wrap.appendChild(hit);
          }
        }

        await taskDone;
        if (cancelled) { wrap.remove(); return; }
      }
    })();

    return () => {
      cancelled = true;
      for (const t of tasks) { try { t.cancel(); } catch {} }
      for (const layer of textLayers) { try { layer.cancel(); } catch {} }
    };
  }, [doc, page, scale, fit, spread, containerWidth, query, continuous]);

  useEffect(() => {
    const host = pagesRef.current;
    if (!host) return;
    host.querySelectorAll('.pdf-page').forEach((el) => el.classList.toggle('night', night));
  }, [night]);

  useEffect(() => {
    if (!continuous) return;
    const scroll = scrollRef.current;
    const host = pagesRef.current;
    if (!scroll || !host) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const pages = [...host.querySelectorAll('.pdf-page')];
        if (!pages.length) return;
        const top = scroll.scrollTop + 40;
        let current = 1;
        for (const el of pages) {
          const p = Number((el as HTMLElement).dataset.page || 1);
          if ((el as HTMLElement).offsetTop <= top) current = p;
          else break;
        }
        setVisiblePage(current);
      });
    };
    scroll.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      cancelAnimationFrame(raf);
      scroll.removeEventListener('scroll', onScroll);
    };
  }, [continuous, numPages, scale, fit, spread, containerWidth, query]);

  useEffect(() => {
    if (!continuous) return;
    const timer = setTimeout(() => scrollToPage(page), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continuous]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          setSearchOpen(true);
          setTimeout(() => searchInputRef.current?.focus(), 0);
        }
        return;
      }
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'Escape') { setOutlineOpen(false); setSearchOpen(false); setFauxFullscreen(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, spread, numPages]);

  function scrollToPage(n: number) {
    const target = Math.max(1, Math.min(numPages || 1, n));
    setVisiblePage(target);
    const scroll = scrollRef.current;
    const host = pagesRef.current;
    if (scroll && host) {
      const el = host.querySelector('.pdf-page[data-page="' + target + '"]') as HTMLElement | null;
      if (el) {
        const top = el.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop;
        scroll.scrollTo({ top: Math.max(0, top - 8), behavior: 'auto' });
        return;
      }
    }
    scroll?.scrollTo({ top: 0 });
  }

  function go(delta: number) {
    if (!numPages) return;
    const current = continuous ? visiblePage : page;
    const target = Math.max(1, Math.min(numPages, current + delta * (spread ? 2 : 1)));
    if (continuous) scrollToPage(target);
    else {
      setPage(target);
      scrollRef.current?.scrollTo({ top: 0 });
    }
  }

  function jumpTo(n: number) {
    if (continuous) { scrollToPage(n); return; }
    setPage(Math.max(1, Math.min(numPages, n)));
    scrollRef.current?.scrollTo({ top: 0 });
  }

  function startOutlineResize(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = outlineRef.current?.getBoundingClientRect().width || outlineWidth;
    const maxW = Math.min(760, window.innerWidth * 0.82);
    let latest = startW;
    let raf = 0;
    document.body.classList.add('fd-resizing-h');
    const paint = () => {
      raf = 0;
      if (outlineRef.current) outlineRef.current.style.width = latest + 'px';
    };
    const move = (ev: PointerEvent) => {
      latest = Math.max(200, Math.min(maxW, startW + ev.clientX - startX));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-resizing-h');
      if (outlineRef.current) outlineRef.current.style.width = latest + 'px';
      localStorage.setItem('fd-pdf-outline-w', String(Math.round(latest)));
      setOutlineWidth(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function toggleContinuous() {
    setContinuous((v) => {
      const next = !v;
      if (next) {
        setVisiblePage(page);
        scrollRef.current?.scrollTo({ top: 0 });
      } else {
        setPage(visiblePage);
        scrollRef.current?.scrollTo({ top: 0 });
      }
      return next;
    });
  }

  function toggleSpread() {
    setSpread((s) => {
      const next = !s;
      if (next) setPage((p) => (p % 2 === 0 ? p - 1 : p));
      return next;
    });
  }

  async function toggleFullscreen() {
    const el = viewerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch {}
      return;
    }
    if (fauxFullscreen) { setFauxFullscreen(false); return; }
    const request = (el as any).requestFullscreen || (el as any).webkitRequestFullscreen;
    if (typeof request === 'function') {
      try {
        await request.call(el, { navigationUI: 'hide' });
        return;
      } catch {}
    }
    // iPhone Safari / 不支持 Element Fullscreen 的浏览器：用固定定位铺满视口
    setFauxFullscreen(true);
  }

  async function runSearch() {
    const q = searchText.trim();
    if (!doc || q.length < 2) return;
    setSearching(true);
    setResults([]);
    setQuery(q);
    const found: { page: number; count: number; snippet: string }[] = [];
    const max = Math.min(numPages, 1000);
    try {
      for (let i = 1; i <= max; i++) {
        const p = await doc.getPage(i);
        const tc = await p.getTextContent();
        const text = (tc.items as any[]).map((it) => it.str || '').join(' ').replace(/\s+/g, ' ');
        const lower = text.toLowerCase();
        const ql = q.toLowerCase();
        let count = 0;
        let idx = lower.indexOf(ql);
        const first = idx;
        while (idx >= 0) { count++; idx = lower.indexOf(ql, idx + ql.length); }
        if (count > 0) {
          found.push({
            page: i,
            count,
            snippet: text.slice(Math.max(0, first - 28), first + q.length + 48),
          });
        }
        if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      setResults(found);
      if (found.length) jumpTo(found[0].page);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  if (loading) {
    return <div className="empty"><span className="spinner" /> 正在解析 PDF…</div>;
  }
  if (error) {
    return (
      <div className="empty error">
        <div>PDF 解析失败：{error}</div>
        <div className="muted small">文件可能不是 PDF、已损坏、需要密码，或浏览器缓存了旧的解析器；可以先用浏览器原生方式打开。</div>
        <div className="unsupported-actions">
          <a className="btn small" href={src} target="_blank" rel="noreferrer">浏览器打开</a>
          <a className="btn small" href={downloadHref}>下载原文件</a>
        </div>
      </div>
    );
  }

  const total = results.reduce((s, r) => s + r.count, 0);
  const displayPage = continuous ? visiblePage : page;
  const isFullscreen = fullscreen || fauxFullscreen;

  return (
    <div className={'pdf-viewer' + (fauxFullscreen ? ' pdf-faux-fullscreen' : '')} ref={viewerRef}>
      <div className="pdf-toolbar">
        <div className="pdf-group">
          <button className="icon-btn" onClick={() => go(-1)} disabled={displayPage <= 1} title="上一页"><ChevronLeft size={16} /></button>
          <input
            className="pdf-page-input"
            value={displayPage}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (!Number.isFinite(n)) return;
              const target = Math.max(1, Math.min(numPages || 1, Math.floor(n)));
              if (continuous) scrollToPage(target);
              else setPage(target);
            }}
          />
          <span className="pdf-total">/ {numPages}</span>
          <button className="icon-btn" onClick={() => go(1)} disabled={displayPage >= numPages} title="下一页"><ChevronRight size={16} /></button>
          <button
            className={'icon-btn mobile-only' + (isFullscreen ? ' active' : '')}
            onClick={toggleFullscreen}
            title={isFullscreen ? '退出全屏' : '全屏'}
          >
            {isFullscreen ? <CompressIcon size={16} /> : <ExpandIcon size={16} />}
          </button>
        </div>

        <div className="pdf-group">
          <button className="icon-btn" onClick={() => { setFit(false); setScale((s) => Math.max(0.25, s - 0.15)); }} title="缩小">−</button>
          <span className="pdf-zoom">{fit ? '适应宽度' : Math.round(scale * 100) + '%'}</span>
          <button className="icon-btn" onClick={() => { setFit(false); setScale((s) => Math.min(4, s + 0.15)); }} title="放大">＋</button>
          <button className={'btn tiny' + (fit ? ' primary' : '')} onClick={() => { setFit(true); scrollRef.current?.scrollTo({ top: 0 }); }}>适应</button>
        </div>

        <div className="pdf-group">
          <button className={'btn tiny' + (continuous ? ' primary' : '')} onClick={toggleContinuous} title="连续滚动模式">
            <ListIcon size={13} /> 连续
          </button>
          <button className={'btn tiny' + (spread ? ' primary' : '')} onClick={toggleSpread} title="双页视图">
            <ColumnsIcon size={13} /> 双页
          </button>
          <button className={'btn tiny' + (night ? ' primary' : '')} onClick={() => setNight((v) => !v)} title="夜间模式">
            <MoonIcon size={13} /> 夜间
          </button>
          <button className={'btn tiny' + (outlineOpen ? ' primary' : '')} onClick={() => setOutlineOpen((v) => !v)} title="目录">
            <BookOpenIcon size={13} /> 目录
          </button>
          <button className={'btn tiny' + (searchOpen ? ' primary' : '')} onClick={() => {
            setSearchOpen((v) => !v);
            setTimeout(() => searchInputRef.current?.focus(), 0);
          }} title="查找文字">
            <SearchIcon size={13} /> 查找
          </button>
        </div>

        <div className="pdf-group pdf-right">
          <button
            className={'icon-btn desktop-only' + (isFullscreen ? ' active' : '')}
            onClick={toggleFullscreen}
            title={isFullscreen ? '退出全屏' : '全屏'}
          >
            {isFullscreen ? <CompressIcon size={16} /> : <ExpandIcon size={16} />}
          </button>
          <a className="icon-btn" href={downloadHref} title="下载"><DownloadIcon size={16} /></a>
          {newTabHref && <a className="icon-btn" href={newTabHref} target="_blank" rel="noreferrer" title="在新标签页打开"><ExternalIcon size={16} /></a>}
        </div>
      </div>

      <div className="pdf-main">
        <div className="pdf-scroll" ref={scrollRef}>
          <div className={'pdf-pages' + (continuous ? ' continuous' : '') + (spread ? ' spread' : '')} ref={pagesRef} />
          {continuous && numPages > 300 && <div className="pdf-note">连续模式仅渲染前 300 页</div>}
        </div>

        {outlineOpen && (
          <aside className="pdf-outline" ref={outlineRef} style={{ width: outlineWidth }}>
            <div className="pdf-panel-head">
              <span>目录</span>
              <button className="link-btn" onClick={() => setOutlineOpen(false)}>关闭</button>
            </div>
            {outline && outline.length > 0 ? (
              <OutlineList items={outline} onGo={(n) => { jumpTo(n); setOutlineOpen(false); }} />
            ) : (
              <div className="pdf-panel-empty">这个 PDF 没有书签目录</div>
            )}
            <div
              className="pdf-outline-resizer"
              title="拖动调整目录宽度"
              onPointerDown={startOutlineResize}
            />
          </aside>
        )}

        {searchOpen && (
          <div className="pdf-search">
            <div className="pdf-panel-head">
              <span>查找文字</span>
              <button className="link-btn" onClick={() => setSearchOpen(false)}>关闭</button>
            </div>
            <form className="pdf-search-form" onSubmit={(e) => { e.preventDefault(); runSearch(); }}>
              <input
                ref={searchInputRef}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="输入关键词，回车查找"
              />
              <button className="btn tiny primary" type="submit" disabled={searching || searchText.trim().length < 2}>
                {searching ? '查找中…' : '查找'}
              </button>
            </form>
            {query && (
              <div className="pdf-search-summary">
                “{query}” · {total} 处 / {results.length} 页
              </div>
            )}
            {searching && <div className="pdf-panel-empty"><span className="spinner" /> 正在扫描…</div>}
            {!searching && query && results.length === 0 && <div className="pdf-panel-empty">没有找到匹配文字</div>}
            <div className="pdf-search-results">
              {results.map((r) => (
                <button key={r.page} className="pdf-search-row" onClick={() => jumpTo(r.page)}>
                  <span className="pdf-search-page">第 {r.page} 页</span>
                  <span className="pdf-search-count">{r.count} 处</span>
                  <span className="pdf-search-snippet">{r.snippet}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function OutlineList({ items, onGo, depth = 0 }: { items: OutlineNode[]; onGo: (n: number) => void; depth?: number }) {
  return (
    <ul className="pdf-outline-list" style={{ paddingLeft: depth ? 10 : 0 }}>
      {items.map((item, i) => (
        <li key={i}>
          <button
            className="pdf-outline-item"
            onClick={() => item.page && onGo(item.page)}
            disabled={!item.page}
          >
            {item.title}
          </button>
          {item.children.length > 0 && <OutlineList items={item.children} onGo={onGo} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}

export function PdfStandalone({ path, convert, appName }: { path: string; convert: boolean; appName: string }) {
  const src = convert ? api.convert(path) : api.raw(path);
  const name = basename(path);
  const back = () => {
    window.location.href = '/?path=' + encodeURIComponent(dirname(path)) + '&file=' + encodeURIComponent(path);
  };
  return (
    <div className="pdf-standalone">
      <header className="pdf-standalone-head">
        <button className="icon-btn" onClick={back} title="返回文件列表"><ChevronLeft size={18} /></button>
        <div className="pdf-standalone-title">{name}</div>
        <span className="chip">{convert ? 'PPT → PDF' : 'PDF'}</span>
        <span className="pdf-standalone-app">{appName}</span>
      </header>
      <PdfViewer
        src={src}
        title={name}
        downloadHref={convert ? src : api.raw(path, true)}
      />
    </div>
  );
}