import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Config, Entry } from '../types';
import { ChevronDown, ChevronRight, CloseIcon, CollapseIcon, FolderIcon, FolderOpenIcon } from './Icons';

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

  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-w', width + 'px');
    localStorage.setItem('fd-sidebar-w', String(Math.round(width)));
    widthRef.current = width;
  }, [width]);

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