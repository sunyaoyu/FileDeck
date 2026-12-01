export type TerminalPlacement = 'bottom' | 'wide' | 'right';
export type PreviewPlacement = 'right' | 'bottom' | 'hidden';
export type TermSplitDirection = 'row' | 'column';

export interface LayoutConfig {
  id: string;
  sidebar: boolean;
  terminal: TerminalPlacement;
  preview: PreviewPlacement;
  termSplit: TermSplitDirection;
}

export const CLASSIC_LAYOUT: LayoutConfig = {
  id: 'classic',
  sidebar: true,
  terminal: 'bottom',
  preview: 'right',
  termSplit: 'row',
};

export const LAYOUT_PRESETS: { id: string; name: string; desc: string; config: LayoutConfig }[] = [
  {
    id: 'classic', name: '经典（当前）', desc: '左目录树 + 中间文件 + 底部终端 + 右侧预览',
    config: { ...CLASSIC_LAYOUT },
  },
  {
    id: 'swap', name: '终端/预览互换', desc: '终端在右侧并纵向拆分，预览移到底部',
    config: { id: 'swap', sidebar: true, terminal: 'right', preview: 'bottom', termSplit: 'column' },
  },
  {
    id: 'wide', name: '终端通栏', desc: '终端横跨底部，文件与预览在上一行',
    config: { id: 'wide', sidebar: true, terminal: 'wide', preview: 'right', termSplit: 'row' },
  },
  {
    id: 'terminal-focus', name: '专注终端', desc: '终端独占右侧全高，隐藏预览',
    config: { id: 'terminal-focus', sidebar: true, terminal: 'right', preview: 'hidden', termSplit: 'column' },
  },
  {
    id: 'files-focus', name: '专注文件', desc: '隐藏预览，终端仍在底部，文件区更大',
    config: { id: 'files-focus', sidebar: true, terminal: 'bottom', preview: 'hidden', termSplit: 'row' },
  },
  {
    id: 'zen', name: '极简预览', desc: '隐藏左侧目录树，文件 + 右侧预览 + 底部终端',
    config: { id: 'zen', sidebar: false, terminal: 'bottom', preview: 'right', termSplit: 'row' },
  },
  {
    id: 'zen-wide', name: '极简通栏', desc: '隐藏目录树，终端横跨底部，右侧保留预览',
    config: { id: 'zen-wide', sidebar: false, terminal: 'wide', preview: 'right', termSplit: 'row' },
  },
];

export function layoutError(layout: LayoutConfig): string | null {
  if (layout.terminal === 'right' && layout.preview === 'right') return '终端和预览不能同时放在右侧';
  if ((layout.terminal === 'bottom' || layout.terminal === 'wide') && layout.preview === 'bottom') {
    return '终端和预览不能同时放在底部；需要通栏终端时请把预览放在右侧';
  }
  return null;
}

export function normalizeLayout(raw: any): LayoutConfig {
  const base: LayoutConfig = { ...CLASSIC_LAYOUT };
  if (!raw || typeof raw !== 'object') return base;
  if (typeof raw.id === 'string') base.id = raw.id;
  if (typeof raw.sidebar === 'boolean') base.sidebar = raw.sidebar;
  if (raw.terminal === 'bottom' || raw.terminal === 'wide' || raw.terminal === 'right') base.terminal = raw.terminal;
  if (raw.preview === 'right' || raw.preview === 'bottom' || raw.preview === 'hidden') base.preview = raw.preview;
  if (raw.termSplit === 'row' || raw.termSplit === 'column') base.termSplit = raw.termSplit;
  return layoutError(base) ? { ...CLASSIC_LAYOUT } : base;
}

export function loadLayout(): LayoutConfig {
  try {
    return normalizeLayout(JSON.parse(localStorage.getItem('fd-layout') || 'null'));
  } catch {
    return { ...CLASSIC_LAYOUT };
  }
}

export function saveLayout(layout: LayoutConfig) {
  localStorage.setItem('fd-layout', JSON.stringify(layout));
}
