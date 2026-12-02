import type { Entry } from '../types';
import { formatBytes, formatDate } from '../utils';
import { KindIcon, SearchIcon } from './Icons';
import { colorKey } from '../theme';

interface Props {
  state: {
    q: string;
    root: string;
    results: Entry[];
    loading: boolean;
    error?: string;
    truncated?: boolean;
  };
  onOpen: (entry: Entry) => void;
  onClose: () => void;
}

export default function SearchResults({ state, onOpen, onClose }: Props) {
  return (
    <div className="search-results">
      <div className="search-head">
        <div>
          <strong>“{state.q}”</strong> 的搜索结果
          <span className="muted"> · {state.root}</span>
        </div>
        <button className="btn small" onClick={onClose}>返回目录</button>
      </div>
      {state.loading && <div className="empty"><span className="spinner" /> 正在搜索…</div>}
      {state.error && <div className="empty error">{state.error}</div>}
      {!state.loading && !state.error && state.results.length === 0 && (
        <div className="empty"><SearchIcon size={28} /> 没有找到匹配的文件</div>
      )}
      <div className="search-list">
        {state.results.map((r) => (
          <button key={r.path} className="search-row" data-color={colorKey(r.kind)} onClick={() => onOpen(r)}>
            <KindIcon kind={r.kind} size={17} />
            <span className="search-name" data-color={colorKey(r.kind)}>{r.name}</span>
            <span className="search-path">{r.path}</span>
            <span className="muted">{formatBytes(r.size)}</span>
            <span className="muted search-date">{formatDate(r.mtime)}</span>
          </button>
        ))}
      </div>
      {state.truncated && <div className="search-more">结果较多，仅显示前 200 条，请输入更精确的关键词</div>}
    </div>
  );
}