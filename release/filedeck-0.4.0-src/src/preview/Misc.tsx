import { useMemo, useState } from 'react';
import { api } from '../api';
import type { Entry } from '../types';
import { formatBytes, formatDate } from '../utils';
import { useAsync } from './hooks';
import { DownloadIcon, ExternalIcon, FileIcon } from '../components/Icons';

export function ArchivePreview({ entry }: { entry: Entry }) {
  const { data, error, loading } = useAsync(() => api.archive(entry.path), [entry.path]);

  if (loading) return <div className="empty"><span className="spinner" /> 正在读取压缩包目录…</div>;
  if (error) return <div className="empty error">{error}</div>;
  if (!data) return null;

  return (
    <div className="archive-view">
      <div className="preview-subbar">
        <span className="chip">压缩包</span>
        <span className="chip">{data.entries.length} 个条目</span>
        <span className="chip">{formatBytes(entry.size)}</span>
        <span className="flex-1" />
        <a className="btn tiny ghost" href={api.raw(entry.path, true)}><DownloadIcon size={13} /> 下载</a>
      </div>
      {data.truncated && <div className="banner">条目过多，仅显示前 5000 条。</div>}
      <div className="archive-list">
        <div className="archive-head">
          <span>名称</span><span>大小</span><span>修改时间</span>
        </div>
        {data.entries.map((e, i) => (
          <div key={i} className={`archive-row${e.isDir ? ' dir' : ''}`}>
            <span className="archive-name">{e.path}</span>
            <span>{e.isDir ? '—' : formatBytes(e.size)}</span>
            <span>{e.modified || '—'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function UnsupportedPreview({ entry, note }: { entry: Entry; note?: string }) {
  const [hex, setHex] = useState(false);
  const { data } = useAsync(() => api.meta(entry.path), [entry.path]);

  return (
    <div className="unsupported">
      <div className="unsupported-icon"><FileIcon size={42} /></div>
      <div className="unsupported-title">{entry.name}</div>
      <div className="muted">{note || '这个格式暂时没有内置预览'}</div>
      {data && (
        <div className="meta-grid compact">
          <span>大小</span><span>{formatBytes(data.size)}</span>
          <span>类型</span><span>{data.mime}</span>
          <span>修改</span><span>{formatDate(data.mtime)}</span>
        </div>
      )}
      <div className="unsupported-actions">
        <a className="btn primary" href={api.raw(entry.path, true)}><DownloadIcon size={15} /> 下载文件</a>
        <a className="btn" href={api.raw(entry.path)} target="_blank" rel="noreferrer"><ExternalIcon size={15} /> 浏览器打开</a>
        <button className="btn" onClick={() => setHex((v) => !v)}>{hex ? '隐藏' : '查看'}十六进制</button>
      </div>
      {hex && <HexView path={entry.path} />}
    </div>
  );
}

export function HexView({ path }: { path: string }) {
  const { data, error, loading } = useAsync(async () => {
    const res = await fetch(api.raw(path), { headers: { Range: 'bytes=0-4095' } });
    if (!res.ok && res.status !== 206) throw new Error('读取失败');
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf;
  }, [path]);

  const rows = useMemo(() => {
    if (!data) return [];
    const out: { offset: string; hex: string; ascii: string }[] = [];
    for (let i = 0; i < data.length; i += 16) {
      const chunk = data.subarray(i, i + 16);
      out.push({
        offset: i.toString(16).padStart(8, '0'),
        hex: Array.from(chunk).map((b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(47, ' '),
        ascii: Array.from(chunk).map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join(''),
      });
    }
    return out;
  }, [data]);

  if (loading) return <div className="empty"><span className="spinner" /> 读取中…</div>;
  if (error) return <div className="empty error">{error}</div>;

  return (
    <div className="hex-view">
      <div className="muted small">前 4 KB</div>
      <pre className="hex-block">
        {rows.map((r) => (
          <div key={r.offset}>
            <span className="hex-offset">{r.offset}</span>
            <span className="hex-bytes">{r.hex}</span>
            <span className="hex-ascii">{r.ascii}</span>
          </div>
        ))}
      </pre>
    </div>
  );
}
