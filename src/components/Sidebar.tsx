import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';
import type { Config, Entry } from '../types';
import type { FavoriteItem } from '../api';
import { ChevronDown, ChevronRight, CloseIcon, CollapseIcon, CopyIcon, EditIcon, FolderIcon, FolderOpenIcon, PlusIcon, TrashIcon } from './Icons';

interface Props {
  config: Config;
  currentPath: string;
  open: boolean;
  onNavigate: (path: string) => void;
  onClose: () => void;
  onLogout: () => void;
  showHidden: boolean;
}

function ancestorsOf(p: string): string[] {
  const out = ['/'];
  let cur = '';
  for (const part of p.split('/').filter(Boolean)) {
    cur += '/' + part;
    out.push(cur);
  }
  return out;
}

function isInside(child: string, parent: string) {
  if (parent === '/') return child.startsWith('/');
  return child === parent || child.startsWith(parent + '/');
}

export default function Sidebar({ config, currentPath, open, onNavigate, onClose, onLogout, showHidden }: Props) {
  const [width, setWidth] = useState(() => {
    const v = Number(localStorage.getItem('fd-sidebar-w'));
    return Number.isFinite(v) && v >= 200 && v <= 480 ? v : 258;
  });
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const set = new Set(ancestorsOf(currentPath));
    for (const root of config.roots) set.add(root.path);
    return set;
  });
  const widthRef = useRef(width);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [favHeight, setFavHeight] = useState(() => {
    const v = Number(localStorage.getItem('fd-fav-h'));
    return Number.isFinite(v) && v >= 80 && v <= 420 ? v : 172;
  });
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newPath, setNewPath] = useState('');
  const [favError, setFavError] = useState('');
  const [favSaving, setFavSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [favNotice, setFavNotice] = useState('');
  const noticeTimer = useRef<number | null>(null);
  const [favMenu, setFavMenu] = useState<{ x: number; y: number; id: string } | null>(null);

  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-w', width + 'px');
    localStorage.setItem('fd-sidebar-w', String(Math.round(width)));
    widthRef.current = width;
  }, [width]);

  useEffect(() => {
    let alive = true;
    api.favorites()
      .then((r) => { if (alive) setFavorites(r.favorites || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    localStorage.setItem('fd-fav-h', String(Math.round(favHeight)));
  }, [favHeight]);

  useEffect(() => {
    if (!favMenu) return;
    const close = () => setFavMenu(null);
    window.addEventListener('pointerdown', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [favMenu]);

  useEffect(() => {
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const a of ancestorsOf(currentPath)) next.add(a);
      return next;
    });
  }, [currentPath]);

  function toggle(path: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function startResize(e: React.PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = widthRef.current;
    let latest = startW;
    let raf = 0;
    document.body.classList.add('fd-resizing');
    const paint = () => {
      raf = 0;
      document.documentElement.style.setProperty('--sidebar-w', latest + 'px');
    };
    const move = (ev: PointerEvent) => {
      latest = Math.max(200, Math.min(480, startW + ev.clientX - startX));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-resizing');
      document.documentElement.style.setProperty('--sidebar-w', latest + 'px');
      setWidth(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function resetWidth() {
    setWidth(258);
  }

  function startFavResize(e: React.PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    const body = document.querySelector('.sidebar-body') as HTMLElement | null;
    const max = Math.max(100, (body?.clientHeight || 500) - 110);
    const startY = e.clientY;
    const startH = favHeight;
    let latest = startH;
    let raf = 0;
    document.body.classList.add('fd-resizing-v');
    const paint = () => {
      raf = 0;
      const panel = document.querySelector('.favorites-panel') as HTMLElement | null;
      if (panel) panel.style.height = latest + 'px';
    };
    const move = (ev: PointerEvent) => {
      latest = Math.max(80, Math.min(max, startH - (ev.clientY - startY)));
      if (!raf) raf = requestAnimationFrame(paint);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (raf) cancelAnimationFrame(raf);
      document.body.classList.remove('fd-resizing-v');
      const panel = document.querySelector('.favorites-panel') as HTMLElement | null;
      if (panel) panel.style.height = latest + 'px';
      setFavHeight(latest);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function flashNotice(text: string) {
    setFavNotice(text);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setFavNotice(''), 1600);
  }

  async function writeClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch { return false; }
    }
  }

  function openAddFavorite() {
    setEditingId(null);
    setAdding(true);
    setFavError('');
    setNewPath(currentPath);
    const base = currentPath.split('/').filter(Boolean).pop() || '/';
    setNewLabel(base);
  }

  function openEditFavorite(item: FavoriteItem) {
    setFavMenu(null);
    setEditingId(item.id);
    setAdding(true);
    setFavError('');
    setNewLabel(item.label);
    setNewPath(item.path);
  }

  async function submitFavorite(e: React.FormEvent) {
    e.preventDefault();
    if (favSaving) return;
    const target = newPath.trim();
    const label = newLabel.trim() || target.split('/').filter(Boolean).pop() || '/';
    if (!target) { setFavError('请输入收藏路径'); return; }
    setFavSaving(true);
    setFavError('');
    try {
      const r = editingId
        ? await api.updateFavorite(editingId, target, label.slice(0, 40))
        : await api.addFavorite(target, label.slice(0, 40));
      setFavorites(r.favorites || []);
      setAdding(false);
      setEditingId(null);
      setNewLabel('');
      setNewPath('');
    } catch (err) {
      setFavError(err instanceof Error ? err.message : '保存收藏失败');
    } finally {
      setFavSaving(false);
    }
  }

  async function removeFavorite(id: string) {
    setFavMenu(null);
    try {
      const r = await api.deleteFavorite(id);
      setFavorites(r.favorites || []);
    } catch {}
  }

  async function copyFavoritePath(item: FavoriteItem) {
    setFavMenu(null);
    const ok = await writeClipboard(item.path);
    flashNotice(ok ? '路径已复制' : '复制失败');
  }

  function resetFavHeight() {
    setFavHeight(172);
  }

  const menuFavorite = favMenu ? favorites.find((f) => f.id === favMenu.id) || null : null;


  return (
    <>
      {open && <div className="scrim" onClick={onClose} />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">FD</div>
          <div className="brand-text">
            <div className="brand-name">{config.appName}</div>
            <div className="brand-sub">本机文件预览</div>
          </div>
          <button className="icon-btn mobile-only" onClick={onClose} title="关闭">
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="sidebar-body">
        <div className="tree-scroll">
          <div className="tree-section">
            <span>位置</span>
            <button
              className="tree-collapse"
              title="折叠全部文件夹"
              onClick={() => setExpanded(new Set())}
            >
              <CollapseIcon size={13} />
              <span>折叠</span>
            </button>
          </div>
          {config.roots.map((root) => (
            <TreeNode
              key={root.path}
              node={{ name: root.label, path: root.path, kind: 'dir' }}
              depth={0}
              currentPath={currentPath}
              onNavigate={onNavigate}
              showHidden={showHidden}
              expanded={expanded}
              onToggle={toggle}
            />
          ))}
        </div>

        <div
          className="fav-resizer"
          onPointerDown={startFavResize}
          onDoubleClick={resetFavHeight}
          title="拖动调整收藏夹高度，双击复位"
        />

        <section className="favorites-panel" style={{ height: favHeight }}>
          <div className="tree-section favorites-head">
            <span>收藏夹</span>
            <button
              type="button"
              className="fav-add"
              onClick={openAddFavorite}
              title="添加收藏"
            >
              <PlusIcon size={12} />
              <span>添加</span>
            </button>
          </div>

          {favNotice && <div className="fav-notice">{favNotice}</div>}

          {adding && (
            <form className="fav-form" onSubmit={submitFavorite}>
              <div className="fav-form-title">{editingId ? '编辑收藏' : '添加收藏'}</div>
              <input
                className="fav-input"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="标签"
                maxLength={40}
              />
              <input
                className="fav-input mono"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
                placeholder="/绝对路径"
                spellCheck={false}
              />
              {favError && <div className="fav-error">{favError}</div>}
              <div className="fav-form-actions">
                <button type="button" className="btn tiny" onClick={() => { setAdding(false); setEditingId(null); }}>取消</button>
                <button type="submit" className="btn tiny primary" disabled={favSaving}>
                  {favSaving ? '保存中…' : editingId ? '保存' : '添加'}
                </button>
              </div>
            </form>
          )}

          <div className="favorites-scroll">
            {favorites.length === 0 && !adding && (
              <div className="fav-empty">点右上角「添加」收藏路径</div>
            )}
            {favorites.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={'fav-row' + (currentPath === item.path ? ' active' : '')}
                title={item.path + '（右键编辑 / 复制路径 / 删除）'}
                onClick={() => onNavigate(item.path)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setFavMenu({
                    x: Math.min(e.clientX, window.innerWidth - 170),
                    y: Math.min(e.clientY, window.innerHeight - 52),
                    id: item.id,
                  });
                }}
              >
                <span className="fav-index" data-color={index % 8}>{index + 1}</span>
                <span className="fav-name">{item.label}</span>
              </button>
            ))}
          </div>
        </section>
        </div>

        <div className="sidebar-foot">
          <span className="foot-hint">文件浏览 / 管理</span>
          <button className="link-btn" onClick={onLogout}>退出登录</button>
        </div>

        <div
          className="sidebar-resizer"
          onPointerDown={startResize}
          onDoubleClick={resetWidth}
          title="拖动调整宽度，双击恢复默认"
        />
      </aside>
      {favMenu && createPortal(
        <>
          <div className="menu-scrim" onClick={() => setFavMenu(null)} />
          <div
            className="menu context-menu"
            style={{ left: favMenu.x, top: favMenu.y, position: 'fixed' }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button disabled={!menuFavorite} onClick={() => { if (menuFavorite) openEditFavorite(menuFavorite); }}>
              <EditIcon size={13} /> 编辑
            </button>
            <button disabled={!menuFavorite} onClick={() => { if (menuFavorite) void copyFavoritePath(menuFavorite); }}>
              <CopyIcon size={13} /> 复制路径
            </button>
            <button className="danger" onClick={() => removeFavorite(favMenu.id)}>
              <TrashIcon size={13} /> 删除
            </button>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

function TreeNode({
  node, depth, currentPath, onNavigate, showHidden, expanded, onToggle,
}: {
  node: { name: string; path: string; kind: string };
  depth: number;
  currentPath: string;
  onNavigate: (p: string) => void;
  showHidden: boolean;
  expanded: Set<string>;
  onToggle: (p: string) => void;
}) {
  const isOpen = expanded.has(node.path);
  const inside = isInside(currentPath, node.path);
  const [children, setChildren] = useState<Entry[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || children) return;
    let alive = true;
    setLoading(true);
    api.list(node.path)
      .then((r) => {
        if (alive) {
          setChildren(r.entries.filter((e) => e.type === 'dir' && (showHidden || !e.name.startsWith('.'))));
        }
      })
      .catch(() => { if (alive) setChildren([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [isOpen, node.path, children, showHidden]);

  const active = currentPath === node.path;
  const level = ((depth % 8) + 8) % 8;

  return (
    <div className="tree-node">
      <div
        className={`tree-row${active ? ' active' : ''}${inside ? ' in-path' : ''}`}
        style={{ paddingLeft: 6 + depth * 11 }}
        onClick={() => onNavigate(node.path)}
        title={node.path + '（第 ' + depth + ' 级）'}
      >
        <button
          className="tree-toggle"
          onClick={(e) => { e.stopPropagation(); onToggle(node.path); }}
          aria-label={isOpen ? '折叠' : '展开'}
        >
          {loading ? <span className="mini-spinner" />
            : isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
        <span className="level-badge" data-level={level} title={'第 ' + depth + ' 级'}>{depth}</span>
        {isOpen ? <FolderOpenIcon size={14} className="tree-icon" /> : <FolderIcon size={14} className="tree-icon" />}
        <span className="tree-name">{node.name}</span>
      </div>
      {isOpen && children && children.length > 0 && (
        <div className="tree-children">
          {children.map((c) => (
            <TreeNode
              key={c.path}
              node={{ name: c.name, path: c.path, kind: c.kind }}
              depth={depth + 1}
              currentPath={currentPath}
              onNavigate={onNavigate}
              showHidden={showHidden}
              expanded={expanded}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}