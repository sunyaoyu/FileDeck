import { useEffect, useMemo, useState } from 'react';
import MarkdownIt from 'markdown-it';
import type { Entry } from '../types';
import { api } from '../api';
import { escapeHtml, formatBytes } from '../utils';
import { useAsync } from './hooks';
import MarkdownBody from './MarkdownBody';

function splitFrontMatter(text: string): { front: string | null; body: string } {
  if (!/^---\r?\n/.test(text)) return { front: null, body: text };
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { front: null, body: text };
  return { front: m[1], body: text.slice(m[0].length) };
}

function frontMatterRows(front: string): [string, string][] {
  const rows: [string, string][] = [];
  let data: unknown = null;
  try {
    // js-yaml 是动态加载的，这里只在解析成功时使用
    data = (window as any).__fdYaml.load(front);
  } catch {
    data = null;
  }
  if (!data || typeof data !== 'object') {
    for (const line of front.split('\n')) {
      const i = line.indexOf(':');
      if (i > 0) rows.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    }
    return rows;
  }
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    let text: string;
    if (v == null) text = '';
    else if (typeof v === 'string') text = v;
    else if (Array.isArray(v)) text = v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('；');
    else text = JSON.stringify(v, null, 2);
    rows.push([k, text]);
  }
  return rows;
}

export default function RmdPreview({ entry }: { entry: Entry }) {
  const { data, error, loading } = useAsync(() => api.text(entry.path), [entry.path]);
  const [html, setHtml] = useState('');
  const [frontRows, setFrontRows] = useState<[string, string][]>([]);
  const [showFront, setShowFront] = useState(true);

  const parsed = useMemo(() => (data ? splitFrontMatter(data.text) : null), [data]);

  useEffect(() => {
    if (!parsed) return;
    let alive = true;
    (async () => {
      const [hljsMod, yamlMod]: any[] = await Promise.all([
        import('highlight.js/lib/common'),
        import('js-yaml'),
      ]);
      const hljs = hljsMod.default ?? hljsMod;
      const yaml = yamlMod.default ?? yamlMod;
      (window as any).__fdYaml = yaml;

      const md = new MarkdownIt({ linkify: true, typographer: true });
      md.renderer.rules.fence = (tokens, idx) => {
        const token = tokens[idx];
        const info = (token.info || '').trim();
        const m = /^\{\s*([\w+-]+)\s*([^}]*)\}/.exec(info);
        let lang = '';
        let label = '';
        if (m) {
          lang = m[1].toLowerCase();
          label = m[2].trim().replace(/^,\s*/, '');
        } else {
          const parts = info.split(/\s+/);
          lang = (parts.shift() || '').toLowerCase();
          label = parts.join(' ');
        }
        const lines = token.content.split('\n');
        const opts: string[] = [];
        while (lines.length && /^#\|/.test(lines[0])) {
          opts.push(lines.shift()!.replace(/^#\|\s?/, '').trim());
        }
        const code = lines.join('\n').replace(/\n$/, '');
        let highlighted: string;
        if (lang && hljs.getLanguage(lang)) {
          highlighted = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
        } else {
          highlighted = escapeHtml(code);
        }
        const headLabel = label || opts.join(' · ') || '代码块';
        return '<div class="code-chunk"><div class="code-chunk-head">' +
          '<span class="chunk-lang">' + escapeHtml(lang ? lang.toUpperCase() : 'CODE') + '</span>' +
          '<span class="chunk-label">' + escapeHtml(headLabel) + '</span>' +
          '</div><pre><code class="hljs">' + highlighted + '</code></pre></div>';
      };

      if (!alive) return;
      setFrontRows(parsed.front ? frontMatterRows(parsed.front) : []);
      setHtml(md.render(parsed.body));
    })();
    return () => { alive = false; };
  }, [parsed]);

  if (loading) return <div className="empty"><span className="spinner" /> 正在解析 R Markdown…</div>;
  if (error) return <div className="empty error">{error}</div>;
  if (!data || !parsed) return null;

  return (
    <div className="md-view">
      <div className="preview-subbar">
        <span className="chip">R Markdown</span>
        <span className="chip">{formatBytes(data.size)}</span>
        {frontRows.length > 0 && (
          <button className="btn tiny ghost" onClick={() => setShowFront((v) => !v)}>
            {showFront ? '隐藏文档头' : '显示文档头'}
          </button>
        )}
        <span className="flex-1" />
      </div>
      {data.truncated && <div className="banner">文件较大，仅渲染前 512 KB。</div>}
      <div className="rmd-scroll">
        {showFront && frontRows.length > 0 && (
          <div className="rmd-front">
            <div className="rmd-front-title">文档信息</div>
            <div className="rmd-front-grid">
              {frontRows.map(([k, v]) => (
                <div key={k} className="rmd-front-row">
                  <span className="rmd-key">{k}</span>
                  <span className="rmd-val">{v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <MarkdownBody html={html} basePath={entry.path} className="rmd-body" />
      </div>
    </div>
  );
}
