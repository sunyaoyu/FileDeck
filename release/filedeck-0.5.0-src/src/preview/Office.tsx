import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Entry } from '../types';
import { formatBytes } from '../utils';
import { DownloadIcon, ExternalIcon } from '../components/Icons';
import { useAsync } from './hooks';

export function DocxPreview({ entry }: { entry: Entry }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'err'>('loading');

  useEffect(() => {
    let alive = true;
    setState('loading');
    (async () => {
      try {
        const res = await fetch(api.raw(entry.path));
        if (!res.ok) throw new Error('读取失败');
        const buf = await res.arrayBuffer();
        const mod: any = await import('docx-preview');
        if (!alive || !ref.current) return;
        ref.current.innerHTML = '';
        await mod.renderAsync(buf, ref.current, undefined, {
          inWrapper: true,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          renderHeaders: true,
          renderFooters: true,
        });
        if (alive) setState('ok');
      } catch {
        if (alive) setState('err');
      }
    })();
    return () => { alive = false; };
  }, [entry.path]);

  return (
    <div className="docx-view">
      <div className="preview-subbar">
        <span className="chip">Word 文档</span>
        <span className="chip">{formatBytes(entry.size)}</span>
        <span className="flex-1" />
        <a className="btn tiny ghost" href={api.convert(entry.path)} target="_blank" rel="noreferrer">
          <ExternalIcon size={13} /> 转成 PDF
        </a>
        <a className="btn tiny ghost" href={api.raw(entry.path, true)}><DownloadIcon size={13} /> 下载</a>
      </div>
      {state === 'loading' && <div className="empty"><span className="spinner" /> 正在渲染文档…</div>}
      {state === 'err' && (
        <div className="empty error">
          文档渲染失败。
          <a className="btn small" href={api.convert(entry.path)} target="_blank" rel="noreferrer">用 LibreOffice 转 PDF 查看</a>
        </div>
      )}
      <div ref={ref} className="docx-host" />
    </div>
  );
}

interface SheetData {
  name: string;
  rows: string[][];
  truncated: boolean;
}

export function SheetPreview({ entry }: { entry: Entry }) {
  const [active, setActive] = useState(0);
  const { data, error, loading } = useAsync<SheetData[]>(async () => {
    const res = await fetch(api.raw(entry.path));
    if (!res.ok) throw new Error('读取失败');
    const buf = await res.arrayBuffer();
    const mod: any = await import('xlsx');
    const XLSX = mod.default ?? mod;
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    const out: SheetData[] = [];
    for (const name of wb.SheetNames.slice(0, 20)) {
      const ws = wb.Sheets[name];
      let truncated = false;
      if (ws['!ref']) {
        const r = XLSX.utils.decode_range(ws['!ref']);
        if (r.e.r - r.s.r > 199) { r.e.r = r.s.r + 199; truncated = true; }
        if (r.e.c - r.s.c > 39) { r.e.c = r.s.c + 39; truncated = true; }
        ws['!ref'] = XLSX.utils.encode_range(r);
      }
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }) as string[][];
      out.push({ name, rows, truncated });
    }
    return out;
  }, [entry.path]);

  if (loading) return <div className="empty"><span className="spinner" /> 正在解析表格…</div>;
  if (error) return <div className="empty error">{error}</div>;
  if (!data || data.length === 0) return <div className="empty">没有可显示的工作表</div>;

  const sheet = data[Math.min(active, data.length - 1)];
  const cols = Math.max(0, ...sheet.rows.map((r) => r.length));

  return (
    <div className="sheet-view">
      <div className="sheet-tabs">
        {data.map((s, i) => (
          <button key={s.name} className={`sheet-tab${i === active ? ' active' : ''}`} onClick={() => setActive(i)}>
            {s.name}
          </button>
        ))}
        <span className="flex-1" />
        <a className="btn tiny ghost" href={api.raw(entry.path, true)}><DownloadIcon size={13} /> 下载</a>
      </div>
      {sheet.truncated && <div className="banner">表格较大，仅显示前 200 行 × 40 列。</div>}
      <div className="sheet-scroll">
        <table className="sheet-table">
          <thead>
            <tr>
              <th className="rownum" />
              {Array.from({ length: cols }).map((_, c) => (
                <th key={c}>{colName(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, r) => (
              <tr key={r}>
                <td className="rownum">{r + 1}</td>
                {Array.from({ length: cols }).map((_, c) => (
                  <td key={c}>{row[c] == null ? '' : String(row[c])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function colName(i: number): string {
  let s = '';
  let n = i;
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}
