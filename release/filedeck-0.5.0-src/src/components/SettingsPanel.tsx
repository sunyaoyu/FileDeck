import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import {
  ACCENTS, EN_FONTS, FILE_COLORS, FONT_WEIGHTS, LEVEL_COLORS, ZH_FONTS,
  hasLocalFont, resolveFileColor, resolveLevelColor,
} from '../theme';
import { CloseIcon } from './Icons';

interface Props {
  open: boolean;
  onClose: () => void;
  theme: 'dark' | 'light';
  setTheme: (t: 'dark' | 'light') => void;
  accent: string;
  setAccent: (id: string) => void;
  enFont: string;
  setEnFont: (id: string) => void;
  zhFont: string;
  setZhFont: (id: string) => void;
  weight: number;
  setWeight: (v: number) => void;
  fontScale: number;
  setFontScale: (v: number) => void;
  colorize: boolean;
  setColorize: (v: boolean) => void;
  fileColors: Record<string, string>;
  setFileColor: (kind: string, color: string) => void;
  resetFileColors: () => void;
  levelColors: Record<string, string>;
  setLevelColor: (level: number, color: string) => void;
  resetLevelColors: () => void;
  bgUrl: string;
  setBgUrl: (url: string) => void;
  bgMode: 'custom' | 'bing';
  setBgMode: (mode: 'custom' | 'bing') => void;
  bgCustomId: string | null;
  setBgCustomId: (id: string | null) => void;
  bgBingDate: string | null;
  setBgBingDate: (date: string | null) => void;
  bgOpacity: number;
  setBgOpacity: (v: number) => void;
  onOpenLayout: () => void;
}

export default function SettingsPanel({
  open, onClose, theme, setTheme, accent, setAccent,
  enFont, setEnFont, zhFont, setZhFont, weight, setWeight,
  fontScale, setFontScale, colorize, setColorize,
  fileColors, setFileColor, resetFileColors,
  levelColors, setLevelColor, resetLevelColors,
  bgUrl, setBgUrl, bgMode, setBgMode, bgCustomId, setBgCustomId, bgBingDate, setBgBingDate, bgOpacity, setBgOpacity, onOpenLayout,
}: Props) {
  const [uploading, setUploading] = useState(false);
  const [bingBusy, setBingBusy] = useState(false);
  const [bingInfo, setBingInfo] = useState('');
  const [bgError, setBgError] = useState('');
  const [history, setHistory] = useState<{ custom: any[]; bing: any[] }>({ custom: [], bing: [] });
  const [historyBusy, setHistoryBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [monaco, setMonaco] = useState(true);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    if (open) setMonaco(hasLocalFont('Monaco'));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setHistoryBusy(true);
    api.backgroundHistory()
      .then((h) => { if (alive) setHistory({ custom: h.custom || [], bing: h.bing || [] }); })
      .catch(() => {})
      .finally(() => { if (alive) setHistoryBusy(false); });
    return () => { alive = false; };
  }, [open, bgMode, bgUrl]);

  if (!open) return null;

  const recentBackgrounds = [
    ...history.custom.map((item) => ({ ...item, mode: 'custom' as const })),
    ...history.bing.map((item) => ({ ...item, mode: 'bing' as const })),
  ].sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0)).slice(0, 6);

  async function upload(file: File) {
    if (file.size > 8 * 1024 * 1024) { setBgError('图片不能超过 8MB'); return; }
    setUploading(true);
    setBgError('');
    try {
      const res = await api.uploadBackground(file);
      setBgMode('custom');
      setBgCustomId(res.id);
      setBgBingDate(null);
      setBgUrl(res.url);
      setBingInfo('');
      if (bgOpacity < 0.15) setBgOpacity(0.45);
    } catch (e) {
      setBgError(e instanceof Error ? e.message : '上传失败');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeBg() {
    try { await api.deleteBackground(); } catch {}
    setBgMode('custom');
    setBgCustomId(null);
    setBgBingDate(null);
    setBgUrl('');
    setBingInfo('');
  }

  async function useBing() {
    setBingBusy(true);
    setBgError('');
    try {
      const res = await api.bingWallpaper();
      setBgMode('bing');
      setBgCustomId(null);
      setBgBingDate(res.date);
      setBgUrl(res.url + '&v=' + Date.now());
      setBingInfo([res.date, res.title, res.copyright].filter(Boolean).join(' · '));
      if (bgOpacity < 0.15) setBgOpacity(0.45);
    } catch (e) {
      setBgError(e instanceof Error ? e.message : '获取 Bing 壁纸失败');
    } finally {
      setBingBusy(false);
    }
  }

  async function chooseBackground(mode: 'custom' | 'bing', item: any) {
    setBgError('');
    try {
      const res = mode === 'custom'
        ? await api.selectBackground({ mode: 'custom', id: String(item.id) })
        : await api.selectBackground({ mode: 'bing', date: String(item.date) });
      setBgMode(mode);
      setBgCustomId(res.bgCustomId || null);
      setBgBingDate(res.bgBingDate || null);
      setBgUrl(res.bgUrl ? res.bgUrl + (res.bgUrl.includes('?') ? '&' : '?') + 'v=' + Date.now() : '');
      if (Number.isFinite(Number(res.bgOpacity))) setBgOpacity(Number(res.bgOpacity));
      setBingInfo(mode === 'bing' ? 'Bing 每日壁纸 · ' + item.date : '');
    } catch (e) {
      setBgError(e instanceof Error ? e.message : '切换背景失败');
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwBusy) return;
    if (next.length < 6) { setPwMsg({ ok: false, text: '新密码至少 6 个字符' }); return; }
    if (next !== confirm) { setPwMsg({ ok: false, text: '两次输入的新密码不一致' }); return; }
    setPwBusy(true);
    setPwMsg(null);
    try {
      await api.changePassword(current, next);
      setPwMsg({ ok: true, text: '密码已更新，其他设备的登录已失效' });
      setCurrent(''); setNext(''); setConfirm('');
    } catch (err) {
      setPwMsg({ ok: false, text: err instanceof Error ? err.message : '修改失败' });
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <>
      <div className="settings-scrim" onClick={onClose} />
      <aside className="settings-sheet" role="dialog" aria-label="设置">
        <header className="settings-head">
          <div>
            <div className="settings-title">设置</div>
            <div className="settings-sub">外观、字体、文件名配色与安全</div>
          </div>
          <button className="icon-btn" onClick={onClose} title="关闭"><CloseIcon size={18} /></button>
        </header>

        <div className="settings-body">
          <section className="settings-section">
            <h3>外观</h3>
            <div className="segmented">
              <button className={theme === 'dark' ? 'active' : ''} onClick={() => setTheme('dark')}>深色</button>
              <button className={theme === 'light' ? 'active' : ''} onClick={() => setTheme('light')}>浅色</button>
            </div>
            <div className="swatches">
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  className={'swatch' + (accent === a.id ? ' active' : '')}
                  onClick={() => setAccent(a.id)}
                  title={a.name}
                >
                  <span className="swatch-dot" style={{ background: theme === 'dark' ? a.dark : a.light }} />
                  <span className="swatch-name">{a.name}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="settings-section">
            <h3>字体与字号</h3>
            <div className="field-row">
              <label>英文字体</label>
              <select className="select" value={enFont} onChange={(e) => setEnFont(e.target.value)}>
                {EN_FONTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div className="field-row">
              <label>中文字体</label>
              <select className="select" value={zhFont} onChange={(e) => setZhFont(e.target.value)}>
                {ZH_FONTS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div className="field-row">
              <label>字重</label>
              <select className="select" value={weight} onChange={(e) => setWeight(Number(e.target.value))}>
                {FONT_WEIGHTS.map((w) => <option key={w.value} value={w.value}>{w.name} {w.value}</option>)}
              </select>
            </div>
            {enFont === 'monaco' && !monaco && (
              <p className="hint font-fallback-hint">当前设备未安装 Monaco，会自动回退到 Menlo / Consolas；在 macOS / iPadOS 上可直接使用。</p>
            )}
            <label className="range-row">
              <span>字号</span>
              <input
                type="range" min={0.85} max={1.3} step={0.05}
                value={fontScale}
                onChange={(e) => setFontScale(Number(e.target.value))}
              />
              <b>{Math.round(fontScale * 100)}%</b>
            </label>
            <p className="hint">英文与中文字体分别设置，CSS 会按字符自动选择；字重影响整个界面。</p>
          </section>

          <section className="settings-section">
            <h3>窗口布局</h3>
            <p className="hint">组合左侧目录树、文件区、终端和预览的位置；切换布局不会丢失当前路径和终端会话。</p>
            <button className="btn small" onClick={onOpenLayout}>打开布局方案…</button>
          </section>

          <section className="settings-section">
            <h3>文件名配色</h3>
            <label className="toggle-row">
              <input type="checkbox" checked={colorize} onChange={(e) => setColorize(e.target.checked)} />
              <span>按文件类型给文件名着色</span>
            </label>
            <div className="color-grid">
              {FILE_COLORS.map((c) => (
                <label className="color-row" key={c.kind} title={c.label}>
                  <input
                    type="color"
                    value={resolveFileColor(c.kind, theme, fileColors)}
                    onChange={(e) => setFileColor(c.kind, e.target.value)}
                  />
                  <span>{c.label}</span>
                </label>
              ))}
            </div>
            <button className="btn small reset-colors" onClick={resetFileColors}>一键恢复默认 CNS 配色</button>
            <p className="hint">默认配色按色相区分类型，并根据深/浅色模式自动调整明度；自定义颜色也会自动保证可读性。</p>
          </section>

          <section className="settings-section">
            <h3>目录层级颜色</h3>
            <div className="color-grid">
              {LEVEL_COLORS.map((l) => (
                <label className="color-row" key={l.level} title={l.level + ' 级目录'}>
                  <input
                    type="color"
                    value={resolveLevelColor(l.level, theme, levelColors)}
                    onChange={(e) => setLevelColor(l.level, e.target.value)}
                  />
                  <span>{l.level} 级目录</span>
                </label>
              ))}
            </div>
            <button className="btn small reset-colors" onClick={resetLevelColors}>恢复默认层级配色</button>
            <p className="hint">左侧目录树每个文件夹前的数字就是实际层级（0 级为根），颜色按 0~7 级循环：8 级用回 0 级颜色，9 级用 1 级颜色，依次类推。</p>
          </section>

          <section className="settings-section">
            <h3>背景图片</h3>
            <div className="bg-source">
              <button
                type="button"
                className={'btn tiny' + (bgMode === 'custom' ? ' active' : '')}
                onClick={() => fileRef.current?.click()}
              >
                自定义图片
              </button>
              <button
                type="button"
                className={'btn tiny' + (bgMode === 'bing' ? ' active' : '')}
                onClick={useBing}
                disabled={bingBusy}
              >
                {bingBusy ? '获取中…' : 'Bing 每日壁纸'}
              </button>
            </div>
            {recentBackgrounds.length > 0 && (
              <div className="bg-recent">
                <div className="bg-recent-head">最近使用 <span>最多 6 张</span></div>
                <div className="bg-recent-grid">
                  {recentBackgrounds.map((item) => {
                    const active = item.mode === 'custom'
                      ? bgMode === 'custom' && bgCustomId === item.id
                      : bgMode === 'bing' && bgBingDate === item.date;
                    const label = item.mode === 'bing'
                      ? item.date
                      : '自定义';
                    return (
                      <button
                        key={item.mode + '-' + (item.id || item.date)}
                        type="button"
                        className={'bg-recent-item' + (active ? ' active' : '')}
                        title={label}
                        onClick={() => chooseBackground(item.mode, item)}
                      >
                        <img src={item.url} alt={label} loading="lazy" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {bgUrl ? (
              <div className="bg-preview">
                <img src={bgUrl} alt="背景预览" />
                <div className="bg-preview-actions">
                  <button className="btn tiny" onClick={() => fileRef.current?.click()}>更换</button>
                  <button className="btn tiny danger" onClick={removeBg}>移除</button>
                </div>
              </div>
            ) : (
              <button className="upload-box" onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? '上传中…' : '选择一张图片作为网页背景'}
                <span className="hint">PNG / JPEG / WebP / GIF · 最大 8MB</span>
              </button>
            )}
            <input
              ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }}
            />
            <label className="range-row">
              <span>透明度</span>
              <input
                type="range" min={0} max={100} step={1}
                value={Math.round(bgOpacity * 100)}
                onChange={(e) => setBgOpacity(Number(e.target.value) / 100)}
              />
              <b>{Math.round(bgOpacity * 100)}%</b>
            </label>
            {bgMode === 'bing' && <p className="hint">Bing 每日壁纸：每次打开页面会自动获取当天最新壁纸，服务器会缓存最近一张，断网时仍可使用。</p>}
            {bingInfo && <p className="hint">{bingInfo}</p>}
            {bgError && <div className="form-error">{bgError}</div>}
            <p className="hint">透明度越高，背景越清晰、面板毛玻璃越薄；100% 时几乎完全透出原图。</p>
          </section>

          <section className="settings-section">
            <h3>修改密码</h3>
            <form className="pw-form" onSubmit={changePassword}>
              <input
                type="password" placeholder="当前密码" autoComplete="current-password"
                value={current} onChange={(e) => setCurrent(e.target.value)}
              />
              <input
                type="password" placeholder="新密码（至少 6 位）" autoComplete="new-password"
                value={next} onChange={(e) => setNext(e.target.value)}
              />
              <input
                type="password" placeholder="确认新密码" autoComplete="new-password"
                value={confirm} onChange={(e) => setConfirm(e.target.value)}
              />
              {pwMsg && <div className={pwMsg.ok ? 'form-ok' : 'form-error'}>{pwMsg.text}</div>}
              <button className="btn primary" type="submit" disabled={pwBusy || !current || !next}>
                {pwBusy ? '提交中…' : '更新密码'}
              </button>
            </form>
            <p className="hint">修改后当前浏览器自动续签，其他设备需要重新登录。</p>
          </section>

          <div className="settings-about">
            FileDeck v0.4 · 可读写浏览，支持回收站与文件操作
          </div>
        </div>
      </aside>
    </>
  );
}