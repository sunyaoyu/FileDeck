import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';
import type { Entry, Meta } from '../types';
import { formatBytes, formatDate, joinPath } from '../utils';
import { KindIcon } from './Icons';
import { LAYOUT_PRESETS, layoutError, type LayoutConfig } from '../layout';

function Shell({ title, sub, onClose, children, className }: {
  title: string;
  sub?: string;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector('input')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <div className="modal-scrim" onClick={onClose} />
      <div className={'modal' + (className ? ' ' + className : '')} ref={ref} role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {sub && <p className="modal-sub">{sub}</p>}
        {children}
      </div>
    </>
  );
}

export function CreateDialog({ kind, parent, onClose, onCreated }: {
  kind: 'file' | 'dir';
  parent: string;
  onClose: () => void;
  onCreated: (path: string) => void;
}) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) { setError('请输入名称'); return; }
    if (clean.includes('/') || clean === '.' || clean === '..') { setError('名称不能包含 /'); return; }
    setBusy(true);
    setError('');
    try {
      const target = joinPath(parent, clean);
      await api.create(target, kind);
      onCreated(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
      setBusy(false);
    }
  }

  return (
    <Shell
      title={kind === 'dir' ? '新建文件夹' : '新建文件'}
      sub={'位置：' + parent}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={submit}>
        <input
          value={name}
          placeholder={kind === 'dir' ? '文件夹名称' : '文件名，例如 notes.md'}
          onChange={(e) => { setName(e.target.value); setError(''); }}
        />
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? '创建中…' : '创建'}</button>
        </div>
      </form>
    </Shell>
  );
}


function stemName(name: string): string {
  const m = name.match(/^(.*?)(\.(tar\.(gz|bz2|xz)|tgz|tbz2|txz|zip|7z|rar|gz|bz2|xz))$/i);
  if (m && m[1]) return m[1];
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

export function CompressDialog({ entries, parent, onClose, onCreated }: {
  entries: Entry[];
  parent: string;
  onClose: () => void;
  onCreated: (path: string) => void;
}) {
  const base = entries.length > 1
    ? '压缩文件.zip'
    : (entries[0].type === 'dir' ? entries[0].name : stemName(entries[0].name)) + '.zip';
  const [name, setName] = useState(base);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) { setError('请输入压缩文件名'); return; }
    if (clean.includes('/')) { setError('文件名不能包含 /'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await api.compress(entries.map((x) => x.path), clean);
      onCreated(res.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : '压缩失败');
      setBusy(false);
    }
  }

  return (
    <Shell
      title={entries.length > 1 ? '创建压缩文件' : '压缩为 ZIP'}
      sub={'位置：' + parent + ' · ' + entries.length + ' 项'}
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={submit}>
        <label className="modal-label">压缩文件名</label>
        <input
          value={name}
          placeholder="例如 备份.zip"
          onChange={(e) => { setName(e.target.value); setError(''); }}
        />
        <p className="hint">不写 .zip 会自动补上；创建后可在文件列表右键「重命名」修改。</p>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? '压缩中…' : '创建'}</button>
        </div>
      </form>
    </Shell>
  );
}

export function RenameDialog({ entry, onClose, onRenamed }: {
  entry: Entry;
  onClose: () => void;
  onRenamed: (path: string) => void;
}) {
  const [name, setName] = useState(entry.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) { setError('请输入新名称'); return; }
    if (clean.includes('/')) { setError('名称不能包含 /'); return; }
    if (clean === entry.name) { onClose(); return; }
    setBusy(true);
    setError('');
    try {
      const res = await api.rename(entry.path, clean);
      onRenamed(res.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : '重命名失败');
      setBusy(false);
    }
  }

  return (
    <Shell title="重命名" sub={'位置：' + entry.path} onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <label className="modal-label">新名称</label>
        <input
          value={name}
          onChange={(e) => { setName(e.target.value); setError(''); }}
        />
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? '保存中…' : '保存'}</button>
        </div>
      </form>
    </Shell>
  );
}

export function ExtractDialog({ entry, parent, onClose, onExtracted }: {
  entry: Entry;
  parent: string;
  onClose: () => void;
  onExtracted: (target: string) => void;
}) {
  const [target, setTarget] = useState(joinPath(parent, stemName(entry.name) || '解压'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = target.trim();
    if (!clean) { setError('请输入解压目标文件夹'); return; }
    if (!clean.startsWith('/')) { setError('请输入绝对路径，例如 /tmp/解压目录'); return; }
    setBusy(true);
    setError('');
    try {
      const res = await api.extract(entry.path, clean);
      onExtracted(res.target);
    } catch (err) {
      setError(err instanceof Error ? err.message : '解压失败');
      setBusy(false);
    }
  }

  return (
    <Shell title="解压到指定文件夹" sub={entry.path} onClose={onClose}>
      <form className="modal-form" onSubmit={submit}>
        <label className="modal-label">目标文件夹（绝对路径）</label>
        <input
          value={target}
          onChange={(e) => { setTarget(e.target.value); setError(''); }}
        />
        <p className="hint">目标目录不存在会自动创建；解压会覆盖同名文件。默认解压到以压缩包命名的文件夹。</p>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? '解压中…' : '解压'}</button>
        </div>
      </form>
    </Shell>
  );
}

function LayoutTags({ layout }: { layout: LayoutConfig }) {
  return (
    <div className="layout-mini">
      <span className={layout.sidebar ? 'on' : 'off'}>树</span>
      <span className="on">文件</span>
      <span className="on">{layout.terminal === 'right' ? '终端↔' : layout.terminal === 'wide' ? '终端通栏' : '终端'}</span>
      <span className={layout.preview !== 'hidden' ? 'on' : 'off'}>{layout.preview === 'bottom' ? '预览↕' : '预览'}</span>
    </div>
  );
}

type LayoutOption = { value: string; label: string };

function LayoutSelect({ value, options, onChange, ariaLabel }: {
  value: string;
  options: LayoutOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0, minWidth: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) || options[0];

  const openMenu = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(rect.width, 150);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const estimated = options.length * 29 + 10;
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
        className="layout-select-btn"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openMenu())}
      >
        <span className="layout-select-label">{current?.label}</span>
        <span className="layout-select-caret">▾</span>
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="layout-select-menu"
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

export function LayoutDialog({ current, onClose, onApply }: {
  current: LayoutConfig;
  onClose: () => void;
  onApply: (layout: LayoutConfig) => void;
}) {
  const [draft, setDraft] = useState<LayoutConfig>({ ...current });
  const error = layoutError(draft);

  const patch = (next: Partial<LayoutConfig>) => setDraft((d) => ({ ...d, ...next, id: 'custom' }));

  return (
    <Shell title="窗口布局" sub="选择预设方案，或组合四个区域的位置" onClose={onClose} className="layout-dialog">
      <div className="layout-presets">
        {LAYOUT_PRESETS.map((p) => (
          <button
            type="button"
            key={p.id}
            className={'layout-card' + (draft.id === p.id ? ' active' : '')}
            onClick={() => setDraft({ ...p.config })}
          >
            <LayoutTags layout={p.config} />
            <span className="layout-card-text">
              <b>{p.name}</b>
              <small>{p.desc}</small>
            </span>
          </button>
        ))}
      </div>

      <div className="layout-custom">
        <div className="layout-field">
          <span>左侧目录树</span>
          <LayoutSelect
            value={draft.sidebar ? 'show' : 'hide'}
            ariaLabel="左侧目录树"
            options={[{ value: 'show', label: '显示' }, { value: 'hide', label: '隐藏' }]}
            onChange={(v) => patch({ sidebar: v === 'show' })}
          />
        </div>
        <div className="layout-field">
          <span>终端窗口</span>
          <LayoutSelect
            value={draft.terminal}
            ariaLabel="终端窗口位置"
            options={[
              { value: 'bottom', label: '底部（文件下方）' },
              { value: 'wide', label: '底部通栏' },
              { value: 'right', label: '右侧全高' },
            ]}
            onChange={(v) => patch({ terminal: v as any })}
          />
        </div>
        <div className="layout-field">
          <span>文件预览</span>
          <LayoutSelect
            value={draft.preview}
            ariaLabel="文件预览位置"
            options={[
              { value: 'right', label: '右侧' },
              { value: 'bottom', label: '底部' },
              { value: 'hidden', label: '隐藏' },
            ]}
            onChange={(v) => patch({ preview: v as any })}
          />
        </div>
        <div className="layout-preview-line">
          <LayoutTags layout={draft} />
          <span>当前自定义：{draft.sidebar ? '显示目录树' : '隐藏目录树'} · 终端{draft.terminal === 'bottom' ? '在底部' : draft.terminal === 'wide' ? '底部通栏' : '在右侧'} · 预览{draft.preview === 'right' ? '在右侧' : draft.preview === 'bottom' ? '在底部' : '隐藏'} · 拆分方向在终端标题栏切换</span>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>取消</button>
        <button type="button" className="btn primary" disabled={!!error} onClick={() => onApply(draft)}>应用布局</button>
      </div>
    </Shell>
  );
}

export function PropertiesDialog({ paths, onClose }: { paths: string[]; onClose: () => void }) {
  type PropItem = { meta: Meta; usage: { size: number; files: number; dirs: number } | null };
  const [items, setItems] = useState<PropItem[] | null>(null);
  const [error, setError] = useState('');
  const multiple = paths.length > 1;
  const pathsKey = paths.join('\u0000');

  useEffect(() => {
    let alive = true;
    setItems(null);
    setError('');
    Promise.all(paths.map(async (p) => {
      const meta = await api.meta(p);
      const usage = meta.isDir ? await api.usage(p).catch(() => null) : null;
      return { meta, usage };
    }))
      .then((list) => { if (alive) setItems(list); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : '读取属性失败'); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathsKey]);

  const parentOf = (p: string) => {
    const i = p.lastIndexOf('/');
    return i <= 0 ? '/' : p.slice(0, i);
  };
  const rows = items || [];
  const list = rows.map((it) => it.meta);
  const first = list[0];
  const parents = Array.from(new Set(paths.map(parentOf)));
  const commonParent = parents.length === 1 ? parents[0] : '';
  const totalSize = rows.reduce((sum, it) => (
    sum + (it.meta.isDir ? (it.usage?.size ?? it.meta.size) : it.meta.size)
  ), 0);
  const totalFiles = rows.reduce((sum, it) => (
    sum + (it.meta.isDir ? (it.usage?.files || 0) : 1)
  ), 0);
  const totalDirs = rows.reduce((sum, it) => (
    sum + (it.meta.isDir ? (it.usage?.dirs || 0) : 0)
  ), 0);
  const folders = list.filter((m) => m.isDir).length;
  const files = list.length - folders;
  const modes = Array.from(new Set(list.map((m) => m.modeOctal)));
  const owners = Array.from(new Set(list.map((m) => m.uid + ':' + m.gid)));
  const mtimes = list.map((m) => m.mtime).filter(Boolean);
  const typeText = multiple
    ? '多个项目'
    : first ? (first.isDir ? '文件夹' : first.mime) : '—';
  const iconKind = multiple ? 'dir' : (first?.kind || 'text');
  const title = multiple ? paths.length + ' 个项目' : (first?.name || paths[0]);
  const subtitle = multiple
    ? folders + ' 个文件夹，' + files + ' 个文件'
    : (first ? (first.isDir ? '文件夹' : first.mime) : '');
  const range = (values: number[]) => {
    if (!values.length) return '—';
    const min = Math.min(...values);
    const max = Math.max(...values);
    return min === max ? formatDate(min) : formatDate(min) + ' 至 ' + formatDate(max);
  };

  return (
    <Shell title="属性" sub={multiple ? undefined : paths[0]} onClose={onClose} className="props-dialog">
      {error && <div className="form-error">{error}</div>}
      {items ? (
        <>
          <div className="props-hero">
            <div className="props-icon"><KindIcon kind={iconKind} size={28} /></div>
            <div className="props-hero-text">
              <h3 title={title}>{title}</h3>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="props-section-title">常规</div>
          <div className="props-grid">
            <span>类型</span><span>{typeText}{multiple ? '（' + folders + ' 个文件夹，' + files + ' 个文件）' : ''}</span>
            <span>位置</span><span className="mono wrap">{multiple ? (commonParent || '多个位置') : parentOf(paths[0])}</span>
            <span>大小</span>
            <span>{formatBytes(totalSize)}（{totalSize.toLocaleString()} 字节）{list.some((m) => m.isDir) ? '（含文件夹内容）' : ''}</span>
            {list.some((m) => m.isDir) && (
              <><span>包含</span><span>{totalFiles} 个文件，{totalDirs} 个文件夹</span></>
            )}
            <span>修改时间</span><span>{multiple ? range(mtimes) : formatDate(first?.mtime || 0)}</span>
            <span>创建时间</span><span>{multiple ? range(list.map((m) => m.ctime).filter(Boolean)) : formatDate(first?.ctime || 0)}</span>
            <span>访问时间</span><span>{multiple ? range(list.map((m) => m.atime).filter(Boolean)) : formatDate(first?.atime || 0)}</span>
            <span>权限</span><span className="mono">{modes.length > 1 ? '多个值' : (modes[0] || '—')}</span>
            <span>所有者</span><span>{owners.length > 1 ? '多个值' : (owners[0] || '—')}</span>
            {!multiple && first && (
              <>
                <span>inode</span><span className="mono">{first.ino} · {first.nlink} 个链接</span>
                {first.isSymlink && <><span>软链接</span><span>是</span></>}
              </>
            )}
          </div>

          {multiple && (
            <>
              <div className="props-section-title props-items-title">项目</div>
              <div className="props-list">
                {list.slice(0, 8).map((m) => <div key={m.path} title={m.path}>{m.name}</div>)}
                {list.length > 8 && <div className="props-more">… 以及另外 {list.length - 8} 项</div>}
              </div>
            </>
          )}
        </>
      ) : !error ? <div className="muted small">读取中…</div> : null}
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>关闭</button>
      </div>
    </Shell>
  );
}

export function DeleteDialog({ entries, onClose, onDeleted }: {
  entries: Entry[];
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const count = entries.length;
  const isDir = count === 1 && entries[0].type === 'dir';

  async function submit() {
    setBusy(true);
    setError('');
    try {
      for (const entry of entries) await api.remove(entry.path);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
      setBusy(false);
    }
  }

  return (
    <Shell
      title={count > 1 ? '永久删除 ' + count + ' 项' : (isDir ? '永久删除文件夹' : '永久删除文件')}
      onClose={onClose}
    >
      <p className="modal-warn">
        {count > 1
          ? <>确定永久删除以下 <b>{count}</b> 项吗？文件夹内的所有内容都会被递归删除，此操作不会进入回收站，无法撤销。</>
          : <>确定永久删除 <b>{entries[0].name}</b> 吗？{isDir ? '文件夹内的所有内容都会被递归删除，' : ''}此操作不会进入回收站，无法撤销。</>}
      </p>
      <div className="modal-path">
        {entries.slice(0, 6).map((e) => <div key={e.path}>{e.name}</div>)}
        {count > 6 && <div>… 以及另外 {count - 6} 项</div>}
      </div>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button className="btn" onClick={onClose} disabled={busy}>取消</button>
        <button className="btn danger-solid" onClick={submit} disabled={busy}>
          {busy ? '删除中…' : '永久删除'}
        </button>
      </div>
    </Shell>
  );
}