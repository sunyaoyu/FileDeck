import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Entry } from '../types';
import { escapeHtml, formatBytes, langFor } from '../utils';
import { useAsync } from './hooks';
import { CopyIcon, FileIcon } from '../components/Icons';

export default function TextPreview({ entry, forceLang }: { entry: Entry; forceLang?: string }) {
  const { data, error, loading } = useAsync(() => api.text(entry.path), [entry.path]);
  const [html, setHtml] = useState('');
  const [lang, setLang] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!data) return;
    let alive = true;
    let text = data.text;
    if (forceLang === 'json' || /\.jsonc?$/i.test(entry.name)) {
      try { text = JSON.stringify(JSON.parse(text), null, 2); } catch {}
    }
    (async () => {
      try {
        const mod: any = await import('highlight.js/lib/common');
        const hljs = mod.default ?? mod;
        const language = forceLang ?? langFor(entry.name);
        let out: string;
        if (language && hljs.getLanguage(language) && text.length < 1024 * 1024) {
          out = hljs.highlight(text, { language, ignoreIllegals: true }).value;
        } else if (text.length <= 150 * 1024) {
          out = hljs.highlightAuto(text).value;
        } else {
          out = escapeHtml(text);
        }
        if (alive) { setHtml(out); setLang(language || '自动识别'); }
      } catch {
        if (alive) { setHtml(escapeHtml(text)); setLang('纯文本'); }
      }
    })();
    return () => { alive = false; };
  }, [data, entry.name, forceLang]);

  if (loading) return <div className="empty"><span className="spinner" /> 正在读取…</div>;
  if (error) return <div className="empty error">{error}</div>;
  if (!data) return null;

  const lines = data.text.split('\n').length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(data!.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <div className="text-view">
      <div className="preview-subbar">
        <span className="chip">{lang || '文本'}</span>
        {data.encoding !== 'utf-8' && <span className="chip warn">{data.encoding}</span>}
        <span className="chip">{lines.toLocaleString()} 行</span>
        <span className="chip">{formatBytes(data.size)}</span>
        <span className="flex-1" />
        <button className="btn tiny ghost" onClick={copy}>
          <CopyIcon size={13} /> {copied ? '已复制' : '复制内容'}
        </button>
      </div>
      {data.truncated && (
        <div className="banner">文件较大，仅显示前 {formatBytes(512 * 1024)}，完整内容请下载查看。</div>
      )}
      <pre className="code-block"><code dangerouslySetInnerHTML={{ __html: html }} /></pre>
    </div>
  );
}
