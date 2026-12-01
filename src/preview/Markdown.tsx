import { useMemo, useRef, useState } from 'react';
import MarkdownIt from 'markdown-it';
import { api } from '../api';
import type { Entry } from '../types';
import { formatBytes } from '../utils';
import { useAsync } from './hooks';
import MarkdownBody from './MarkdownBody';

interface Heading {
  id: string;
  text: string;
  level: number;
}

function headingText(token: any): string {
  const children = token?.children || [];
  const text = children
    .filter((c: any) => c.type === 'text' || c.type === 'code_inline')
    .map((c: any) => c.content)
    .join('')
    .trim();
  return text || String(token?.content || '').replace(/[*_`~]/g, '').trim();
}

function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'section';
}

function renderMarkdown(md: any, source: string): { html: string; headings: Heading[] } {
  const tokens = md.parse(source, {});
  const headings: Heading[] = [];
  const used = new Map<string, number>();
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (token.type !== 'heading_open') continue;
    const text = headingText(tokens[i + 1]);
    const base = slugify(text);
    const n = used.get(base) || 0;
    used.set(base, n + 1);
    const id = n ? base + '-' + n : base;
    token.attrSet('id', id);
    headings.push({ id, text, level: Number(token.tag.slice(1)) || 1 });
  }
  return { html: md.renderer.render(tokens, md.options, {}), headings };
}

export default function MarkdownPreview({ entry }: { entry: Entry }) {
  const { data, error, loading } = useAsync(() => api.text(entry.path), [entry.path]);
  const [copied, setCopied] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [activeId, setActiveId] = useState('');
  const [outlineWidth, setOutlineWidth] = useState(() => {
    const saved = Number(localStorage.getItem('fd-md-outline-w'));
    if (Number.isFinite(saved) && saved >= 140 && saved <= 460) return saved;
    return window.innerWidth <= 700 ? 165 : 210;
  });
  const outlineRef = useRef<HTMLElement>(null);

  const md = useMemo(() => new MarkdownIt({ linkify: true, typographer: true }), []);
  const rendered = useMemo(
    () => (data ? renderMarkdown(md, data.text) : { html: '', headings: [] as Heading[] }),
    [data, md],
  );

  const jumpTo = (id: string) => {
    setActiveId(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  function startOutlineResize(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = outlineRef.current?.getBoundingClientRect().width || outlineWidth;
    const maxW = Math.min(460, window.innerWidth * 0.56);
    let latest = startW;
    let raf = 0;
    document.body.classList.add('fd-resizing-h');
    const paint = () => {
      raf = 0;
      if (outlineRef.current) {
        outlineRef.current.style.width = latest + 'px';
        outlineRef.current.style.flexBasis = latest + 'px';
      }
    };
    const move = (ev: PointerEvent) => {
      latest = Math.max(140, Math.min(maxW, startW + ev.clientX - startX));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-resizing-h');
      if (outlineRef.current) {
        outlineRef.current.style.width = latest + 'px';
        outlineRef.current.style.flexBasis = latest + 'px';
      }
      localStorage.setItem('fd-md-outline-w', String(Math.round(latest)));
      setOutlineWidth(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  if (loading) return <div className="empty"><span className="spinner" /> 正在读取…</div>;
  if (error) return <div className="empty error">{error}</div>;
  if (!data) return null;

  return (
    <div className="md-view">
      <div className="preview-subbar">
        <span className="chip">Markdown</span>
        <span className="chip">{formatBytes(data.size)}</span>
        <span className="flex-1" />
        <button
          className={'btn tiny' + (outlineOpen ? ' primary' : '')}
          onClick={() => setOutlineOpen((v) => !v)}
          title={outlineOpen ? '隐藏大纲' : '显示大纲'}
          aria-pressed={outlineOpen}
        >
          大纲
        </button>
        <button
          className="btn tiny ghost"
          onClick={async () => {
            await navigator.clipboard.writeText(data.text).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? '已复制' : '复制原文'}
        </button>
      </div>
      {data.truncated && <div className="banner">文件较大，仅渲染前 512 KB。</div>}
      <div className={'md-layout' + (outlineOpen ? ' with-outline' : '')}>
        {outlineOpen && (
          <aside
            className="md-outline"
            ref={outlineRef}
            style={{ width: outlineWidth, flexBasis: outlineWidth }}
            aria-label="Markdown 大纲"
          >
            <div className="md-outline-head">大纲</div>
            {rendered.headings.length ? (
              <nav>
                {rendered.headings.map((h) => (
                  <button
                    key={h.id}
                    className={activeId === h.id ? 'active' : ''}
                    style={{ paddingLeft: 7 + (h.level - 1) * 11 }}
                    onClick={() => jumpTo(h.id)}
                    title={h.text}
                  >
                    {h.text}
                  </button>
                ))}
              </nav>
            ) : <div className="md-outline-empty">没有可用的标题</div>}
          </aside>
        )}
        {outlineOpen && (
          <div
            className="md-outline-resizer"
            title="拖动调整大纲宽度"
            onPointerDown={startOutlineResize}
          />
        )}
        <MarkdownBody html={rendered.html} basePath={entry.path} />
      </div>
    </div>
  );
}
