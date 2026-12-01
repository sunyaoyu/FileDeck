import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';
import type { Entry } from '../types';
import { api } from '../api';
import { dirname, escapeHtml, formatBytes, resolveRelative } from '../utils';
import { useAsync } from './hooks';

const ANSI = /\u001b\[[0-9;]*[A-Za-z]/g;
const stripAnsi = (s: string) => s.replace(ANSI, '');
const joinSource = (v: unknown): string => (Array.isArray(v) ? v.join('') : String(v ?? ''));

export default function NotebookPreview({ entry }: { entry: Entry }) {
  const { data, error, loading } = useAsync(async () => {
    const res = await fetch(api.raw(entry.path));
    if (!res.ok) throw new Error('读取失败');
    const text = await res.text();
    if (text.length > 40 * 1024 * 1024) throw new Error('Notebook 过大（超过 40MB），请下载查看');
    return JSON.parse(text);
  }, [entry.path]);

  const [hljs, setHljs] = useState<any>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    import('highlight.js/lib/common').then((m: any) => {
      if (alive) setHljs(m.default ?? m);
    });
    return () => { alive = false; };
  }, []);

  const info = useMemo(() => {
    if (!data) return { cells: [], lang: 'python', total: 0 };
    const cells = data.cells || data.worksheets?.[0]?.cells || [];
    const lang = data.metadata?.language_info?.name
      || data.metadata?.kernelspec?.language
      || 'python';
    return { cells, lang, total: cells.length };
  }, [data]);

  const html = useMemo(() => {
    if (!data || !hljs) return '';
    const md = new MarkdownIt({ linkify: true, typographer: true });
    const parts: string[] = [];
    for (const cell of info.cells.slice(0, 400)) {
      const source = joinSource(cell.source ?? cell.input);
      if (cell.cell_type === 'markdown') {
        const raw = md.render(source);
        parts.push('<div class="nb-cell nb-md"><div class="markdown-body nb-md-body">' +
          DOMPurify.sanitize(raw, { FORBID_TAGS: ['style'] }) + '</div></div>');
        continue;
      }
      if (cell.cell_type === 'raw') {
        parts.push('<div class="nb-cell nb-raw"><pre>' + escapeHtml(source) + '</pre></div>');
        continue;
      }
      if (cell.cell_type !== 'code') continue;
      const count = cell.execution_count ?? cell.prompt_number;
      let codeHtml: string;
      try {
        codeHtml = hljs.highlight(source, { language: info.lang, ignoreIllegals: true }).value;
      } catch {
        codeHtml = escapeHtml(source);
      }
      parts.push(
        '<div class="nb-cell nb-code">' +
        '<div class="nb-prompt">In [' + (count ?? ' ') + ']</div>' +
        '<pre class="nb-code-pre"><code class="hljs">' + codeHtml + '</code></pre>' +
        '</div>'
      );
      for (const out of cell.outputs || []) parts.push(renderOutput(out));
    }
    return parts.join('');
  }, [data, info, hljs]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const baseDir = dirname(entry.path);
    el.querySelectorAll('img[src]').forEach((node) => {
      const img = node as HTMLImageElement;
      const src = img.getAttribute('src') || '';
      if (/^(https?:|data:|blob:|\/\/)/i.test(src)) return;
      img.src = api.raw(resolveRelative(baseDir, src));
    });
  }, [html, entry.path]);

  if (loading) return <div className="empty"><span className="spinner" /> 正在解析 Notebook…</div>;
  if (error) return <div className="empty error">{error}</div>;
  if (!data) return null;
  if (!hljs) return <div className="empty"><span className="spinner" /> 正在准备高亮…</div>;

  return (
    <div className="nb-view">
      <div className="preview-subbar">
        <span className="chip">Jupyter Notebook</span>
        <span className="chip">{info.total} 个单元</span>
        <span className="chip">{info.lang}</span>
        <span className="chip">{formatBytes(entry.size)}</span>
        <span className="flex-1" />
        <a className="btn tiny ghost" href={api.raw(entry.path, true)}>下载 .ipynb</a>
      </div>
      {info.total > 400 && <div className="banner">Notebook 较大，仅显示前 400 个单元。</div>}
      <div ref={ref} className="nb-scroll" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

function outputText(t: unknown): string {
  const s = Array.isArray(t) ? t.join('') : String(t ?? '');
  return stripAnsi(s).slice(0, 200_000);
}

function renderOutput(out: any): string {
  const type = out.output_type;
  if (type === 'stream') {
    return '<div class="nb-output"><pre>' + escapeHtml(outputText(out.text)) + '</pre></div>';
  }
  if (type === 'error') {
    const tb = (out.traceback || []).join('\n') || (out.ename || '') + ': ' + (out.evalue || '');
    return '<div class="nb-output nb-error"><pre>' + escapeHtml(outputText(tb)) + '</pre></div>';
  }
  if (type !== 'execute_result' && type !== 'display_data') return '';

  const data = out.data || {};
  const prompt = out.execution_count != null
    ? '<div class="nb-prompt out">Out [' + out.execution_count + ']</div>'
    : '';

  const png = data['image/png'];
  if (png) {
    const b64 = (Array.isArray(png) ? png.join('') : String(png)).replace(/\s+/g, '');
    if (b64.length < 12 * 1024 * 1024) {
      return '<div class="nb-output nb-image">' +
        (prompt ? prompt : '') +
        '<img src="data:image/png;base64,' + b64 + '" alt="输出图片" />' +
        '</div>';
    }
  }
  const jpg = data['image/jpeg'];
  if (jpg) {
    const b64 = (Array.isArray(jpg) ? jpg.join('') : String(jpg)).replace(/\s+/g, '');
    return '<div class="nb-output nb-image">' + prompt +
      '<img src="data:image/jpeg;base64,' + b64 + '" alt="输出图片" /></div>';
  }
  const svg = data['image/svg+xml'];
  if (svg) {
    const raw = Array.isArray(svg) ? svg.join('') : String(svg);
    const clean = DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true } });
    return '<div class="nb-output nb-html">' + prompt + clean + '</div>';
  }
  const html = data['text/html'];
  if (html) {
    const raw = Array.isArray(html) ? html.join('') : String(html);
    const clean = DOMPurify.sanitize(raw, {
      FORBID_TAGS: ['style', 'script'],
      ADD_ATTR: ['target'],
    });
    return '<div class="nb-output nb-html">' + prompt + clean + '</div>';
  }
  const json = data['application/json'];
  if (json) {
    const text = typeof json === 'string' ? json : JSON.stringify(json, null, 2);
    return '<div class="nb-output"><pre>' + escapeHtml(text.slice(0, 200_000)) + '</pre></div>';
  }
  const text = data['text/plain'];
  if (text) {
    return '<div class="nb-output"><pre>' + escapeHtml(outputText(text)) + '</pre></div>';
  }
  return '';
}