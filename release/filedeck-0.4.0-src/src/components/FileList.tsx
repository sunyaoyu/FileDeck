import { Fragment, useEffect, useRef, useState } from 'react';
import type { Entry } from '../types';
import { api } from '../api';
import { formatBytes, formatDate, kindLabel } from '../utils';
import { FileIcon, KindIcon } from './Icons';
import { colorKey } from '../theme';

export type SortKey = 'name' | 'size' | 'mtime';

interface Props {
  entries: Entry[];
  loading: boolean;
  cursor: string | null;
  view: 'list' | 'grid';
  query: string;
  dirPath: string;
  sort: { key: SortKey; dir: 1 | -1 };
  selected: Set<string>;
  groups: { key: string; label: string; entries: Entry[] }[];
  onSort: (key: SortKey) => void;
  onOpen: (entry: Entry) => void;
  onSelect: (path: string) => void;
  onCheck: (entry: Entry, shiftKey: boolean) => void;
  onCheckAll: (checked: boolean) => void;
  onClearSelection: () => void;
  onMenu: (entry: Entry, x: number, y: number) => void;
}

export default function FileList({
  entries, loading, cursor, view, query, dirPath, sort, selected, groups,
  onSort, onOpen, onSelect, onCheck, onCheckAll, onClearSelection, onMenu,
}: Props) {
  const allRef = useRef<HTMLInputElement>(null);
  const allSelected = entries.length > 0 && entries.every((e) => selected.has(e.path));
  const someSelected = entries.some((e) => selected.has(e.path));

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = someSelected && !allSelected;
  }, [someSelected, allSelected]);

  if (loading && entries.length === 0) {
    return <div className="empty"><span className="spinner" /> 加载中…</div>;
  }
  if (!loading && entries.length === 0) {
    return (
      <div className="empty">
        <FileIcon size={34} />
        <div>{query ? '没有匹配的文件' : '这个文件夹是空的'}</div>
        <div className="muted small">{dirPath}</div>
      </div>
    );
  }

  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir === 1 ? ' ↑' : ' ↓') : '');
  const sections = groups.length ? groups : [{ key: 'all', label: '', entries }];

  const activate = (entry: Entry, ev: React.MouseEvent) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey) {
      ev.preventDefault();
      onCheck(entry, ev.shiftKey);
      return;
    }
    if (selected.size) onClearSelection();
    onSelect(entry.path);
    onOpen(entry);
  };

  if (view === 'grid') {
    return (
      <div className={`grid${loading ? ' dim' : ''}`}>
        {sections.map((g) => (
          <Fragment key={g.key}>
            {g.label && (
              <div className="group-head grid-group-head">
                <span>{g.label}</span>
                <span className="group-count">{g.entries.length}</span>
              </div>
            )}
            {g.entries.map((e) => (
          <div
            key={e.path}
            className={`card${cursor === e.path ? ' active' : ''}${selected.has(e.path) ? ' selected' : ''}`}
            data-active={cursor === e.path}
            data-entry-path={e.path}
            data-color={colorKey(e.kind)}
            onClick={(ev) => activate(e, ev)}
            onContextMenu={(ev) => { ev.preventDefault(); onMenu(e, ev.clientX, ev.clientY); }}
          >
            <input
              className="card-check"
              type="checkbox"
              checked={selected.has(e.path)}
              onChange={() => {}}
              onClick={(ev) => { ev.stopPropagation(); onCheck(e, ev.shiftKey); }}
              aria-label={'选择 ' + e.name}
            />
            <button
              className="card-more"
              title="更多"
              onClick={(ev) => {
                ev.stopPropagation();
                const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
                onMenu(e, r.right - 4, r.bottom + 2);
              }}
            >⋯</button>
            <div className="card-thumb">
              <Thumb entry={e} />
            </div>
            <div className="card-name" data-color={colorKey(e.kind)} title={e.name}>{e.name}</div>
            <div className="card-meta">
              {e.type === 'dir' ? '文件夹' : formatBytes(e.size)}
            </div>
          </div>
            ))}
          </Fragment>
        ))}
      </div>
    );
  }

  return (
    <div className={`filelist${loading ? ' dim' : ''}`}>
      <div className="list-head">
        <div className="col-check">
          <input
            ref={allRef}
            className="row-check"
            type="checkbox"
            checked={allSelected}
            onChange={(ev) => onCheckAll(ev.target.checked)}
            aria-label="全选当前目录"
          />
        </div>
        <button className="col col-name" onClick={() => onSort('name')}>名称{arrow('name')}</button>
        <button className="col col-size" onClick={() => onSort('size')}>大小{arrow('size')}</button>
        <button className="col col-date" onClick={() => onSort('mtime')}>修改时间{arrow('mtime')}</button>
        <span className="col col-kind">类型</span>
      </div>
      <div className="rows">
        {sections.map((g) => (
          <Fragment key={g.key}>
            {g.label && (
              <div className="group-head">
                <span>{g.label}</span>
                <span className="group-count">{g.entries.length}</span>
              </div>
            )}
            {g.entries.map((e) => (
          <div
            key={e.path}
            className={`row${cursor === e.path ? ' active' : ''}${selected.has(e.path) ? ' selected' : ''}${e.type === 'broken' ? ' broken' : ''}`}
            data-active={cursor === e.path}
            data-entry-path={e.path}
            data-color={colorKey(e.kind)}
            onClick={(ev) => activate(e, ev)}
            onContextMenu={(ev) => { ev.preventDefault(); onMenu(e, ev.clientX, ev.clientY); }}
            title={e.path}
            role="button"
            tabIndex={-1}
          >
            <div className="col-check">
              <input
                className="row-check"
                type="checkbox"
                checked={selected.has(e.path)}
                onChange={() => {}}
                onClick={(ev) => { ev.stopPropagation(); onCheck(e, ev.shiftKey); }}
                aria-label={'选择 ' + e.name}
              />
            </div>
            <div className="col col-name">
              <span className={`row-icon kind-${e.kind}`}><KindIcon kind={e.kind} size={18} /></span>
              <span className="row-name" data-color={colorKey(e.kind)}>{e.name}</span>
              {e.isSymlink && <span className="badge">链接</span>}
              <button
                className="row-more"
                title="更多"
                onClick={(ev) => {
                  ev.stopPropagation();
                  const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
                  onMenu(e, r.right - 4, r.bottom + 2);
                }}
              >⋯</button>
            </div>
            <div className="col col-size">{e.type === 'dir' ? '—' : formatBytes(e.size)}</div>
            <div className="col col-date">{formatDate(e.mtime)}</div>
            <div className="col col-kind"><span className="kind-pill">{kindLabel(e.kind)}</span></div>
          </div>
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function Thumb({ entry }: { entry: Entry }) {
  const [failed, setFailed] = useState(false);
  const usable = (entry.kind === 'image' && !entry.name.toLowerCase().endsWith('.svg'))
    || entry.kind === 'video' || entry.kind === 'pdf';
  if (!usable || failed || entry.type !== 'file') {
    return <span className="thumb-fallback"><KindIcon kind={entry.kind} size={34} /></span>;
  }
  return (
    <img
      className="thumb-img"
      src={api.thumb(entry.path, 420)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}