import { useEffect, useState } from 'react';
import { api } from '../api';
import type { TrashItem } from '../types';
import { formatBytes, formatDate } from '../utils';
import { CloseIcon, KindIcon } from './Icons';

interface Props {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export default function TrashPanel({ open, onClose, onChanged }: Props) {
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    setItems(null);
    setError('');
    try {
      const res = await api.trashList();
      setItems(res.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : '读取回收站失败');
      setItems([]);
    }
  }

  useEffect(() => {
    if (open) load();
    else { setItems(null); setError(''); setNotice(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function restore(item: TrashItem) {
    setBusy(item.id);
    setNotice('');
    try {
      const res = await api.trashRestore(item.id);
      setItems((prev) => (prev || []).filter((x) => x.id !== item.id));
      setNotice(res.renamed ? '原位置已有同名项，已还原为 ' + res.path : '已还原到 ' + res.path);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : '还原失败');
    } finally {
      setBusy(null);
    }
  }

  async function purge(item: TrashItem) {
    if (!window.confirm('永久删除“' + item.name + '”？此操作无法撤销。')) return;
    setBusy(item.id);
    setError('');
    try {
      await api.trashPurge(item.id);
      setItems((prev) => (prev || []).filter((x) => x.id !== item.id));
      setNotice('已永久删除 ' + item.name);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : '删除失败');
    } finally {
      setBusy(null);
    }
  }

  async function empty() {
    if (!window.confirm('清空回收站？所有条目都会被永久删除，无法恢复。')) return;
    setBusy('all');
    setError('');
    try {
      await api.trashPurge();
      setItems([]);
      setNotice('回收站已清空');
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : '清空失败');
    } finally {
      setBusy(null);
    }
  }

  if (!open) return null;

  return (
    <>
      <div className="settings-scrim" onClick={onClose} />
      <aside className="trash-sheet" role="dialog" aria-label="回收站">
        <header className="settings-head">
          <div>
            <div className="settings-title">回收站</div>
            <div className="settings-sub">
              {items ? items.length + ' 个条目' : '读取中…'} · 删除的文件会先放在这里
            </div>
          </div>
          <div className="trash-head-actions">
            <button className="btn tiny" onClick={load} disabled={busy !== null}>刷新</button>
            <button className="btn tiny danger" onClick={empty} disabled={busy !== null || !items?.length}>清空</button>
            <button className="icon-btn" onClick={onClose} title="关闭"><CloseIcon size={18} /></button>
          </div>
        </header>

        <div className="trash-body">
          {error && <div className="form-error trash-msg">{error}</div>}
          {notice && <div className="form-ok trash-msg">{notice}</div>}
          {items === null && <div className="empty"><span className="spinner" /> 正在读取回收站…</div>}
          {items && items.length === 0 && (
            <div className="empty">
              <KindIcon kind="dir" size={32} />
              <div>回收站是空的</div>
            </div>
          )}
          {items && items.map((item) => (
            <div className="trash-row" key={item.id}>
              <span className="trash-icon"><KindIcon kind={item.type === 'dir' ? 'dir' : 'text'} size={18} /></span>
              <div className="trash-info">
                <div className="trash-name" title={item.name}>{item.name}</div>
                <div className="trash-path" title={item.originalPath}>{item.originalPath}</div>
                <div className="trash-meta">
                  {formatDate(item.deletedAt)} · {item.type === 'dir' ? '文件夹' : formatBytes(item.size)}
                </div>
              </div>
              <div className="trash-actions">
                <button className="btn tiny" onClick={() => restore(item)} disabled={busy !== null}>
                  {busy === item.id ? '处理中…' : '还原'}
                </button>
                <button className="btn tiny danger" onClick={() => purge(item)} disabled={busy !== null}>永久删除</button>
              </div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}
