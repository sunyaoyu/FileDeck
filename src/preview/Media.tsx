import { lazy, Suspense, useEffect, useState } from 'react';
import { api } from '../api';
import type { Entry } from '../types';
import { formatBytes } from '../utils';
import { AudioIcon, DownloadIcon, ExternalIcon } from '../components/Icons';
import TextPreview from './Text';
const PdfViewer = lazy(() => import('./PdfViewer'));
import { pdfHref } from '../utils';

export function ImagePreview({ entry }: { entry: Entry }) {
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(true);
  const [rotate, setRotate] = useState(0);
  const src = api.raw(entry.path);

  const change = (next: number) => {
    setFit(false);
    setZoom(Math.min(8, Math.max(0.05, next)));
  };

  return (
    <div className="image-view">
      <div className="preview-subbar">
        {dims && <span className="chip">{dims.w} × {dims.h}</span>}
        <span className="chip">{formatBytes(entry.size)}</span>
        <span className="flex-1" />
        <button className="btn tiny ghost" onClick={() => change(zoom / 1.25)}>−</button>
        <span className="zoom-label">{fit ? '适应' : Math.round(zoom * 100) + '%'}</span>
        <button className="btn tiny ghost" onClick={() => change(zoom * 1.25)}>＋</button>
        <button className="btn tiny ghost" onClick={() => { setFit(true); setZoom(1); }}>适应</button>
        <button className="btn tiny ghost" onClick={() => { setFit(false); setZoom(1); }}>1:1</button>
        <button className="btn tiny ghost" onClick={() => setRotate((r) => (r + 90) % 360)}>旋转</button>
      </div>
      <div
        className="image-stage"
        onWheel={(e) => {
          if (!e.ctrlKey && !e.metaKey) return;
          e.preventDefault();
          change(zoom * (e.deltaY > 0 ? 0.9 : 1.1));
        }}
        onDoubleClick={() => { setFit((f) => !f); setZoom(1); }}
      >
        <img
          src={src}
          alt={entry.name}
          draggable={false}
          onLoad={(e) => setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={{
            maxWidth: fit ? '100%' : 'none',
            maxHeight: fit ? '100%' : 'none',
            width: fit ? 'auto' : dims ? Math.round(dims.w * zoom) : undefined,
            transform: rotate ? `rotate(${rotate}deg)` : undefined,
          }}
        />
      </div>
    </div>
  );
}

export function MediaPreview({ entry }: { entry: Entry }) {
  const src = api.raw(entry.path);
  return (
    <div className="media-view">
      <div className="preview-subbar">
        <span className="chip">{entry.kind === 'video' ? '视频' : '音频'}</span>
        <span className="chip">{formatBytes(entry.size)}</span>
        <span className="flex-1" />
        <a className="btn tiny ghost" href={src} target="_blank" rel="noreferrer"><ExternalIcon size={13} /> 新标签</a>
        <a className="btn tiny ghost" href={api.raw(entry.path, true)}><DownloadIcon size={13} /> 下载</a>
      </div>
      <div className="media-stage">
        {entry.kind === 'video' ? (
          <video className="media-player" src={src} controls playsInline preload="metadata" />
        ) : (
          <div className="audio-card">
            <div className="audio-art"><AudioIcon size={44} /></div>
            <div className="audio-name">{entry.name}</div>
            <audio src={src} controls preload="metadata" />
          </div>
        )}
      </div>
    </div>
  );
}

export function PdfPreview({ entry, src, converting }: { entry: Entry; src: string; converting?: boolean }) {
  return (
    <Suspense fallback={<div className="empty"><span className="spinner" /> 正在加载 PDF 阅读器…</div>}>
      <PdfViewer
        src={src}
        title={entry.name}
        downloadHref={api.raw(entry.path, true)}
        newTabHref={pdfHref(entry.path, !!converting)}
      />
    </Suspense>
  );
}

export function HtmlPreview({ entry }: { entry: Entry }) {
  const [mode, setMode] = useState<'page' | 'source'>('page');
  return (
    <div className="pdf-view">
      <div className="preview-subbar">
        <button className={`sheet-tab${mode === 'page' ? ' active' : ''}`} onClick={() => setMode('page')}>预览</button>
        <button className={`sheet-tab${mode === 'source' ? ' active' : ''}`} onClick={() => setMode('source')}>源码</button>
        <span className="chip warn">脚本已禁用</span>
        <span className="flex-1" />
        <a className="btn tiny ghost" href={api.rawPath(entry.path)} target="_blank" rel="noreferrer"><ExternalIcon size={13} /> 新标签</a>
      </div>
      {mode === 'page' ? (
        <div className="pdf-stage">
          <iframe src={api.rawPath(entry.path)} title={entry.name} sandbox="" />
        </div>
      ) : (
        <TextPreview entry={entry} />
      )}
    </div>
  );
}

export function FontPreview({ entry }: { entry: Entry }) {
  const [status, setStatus] = useState<'loading' | 'ok' | 'err'>('loading');
  const [size, setSize] = useState(32);
  const [text, setText] = useState('永远相信美好的事情即将发生\nThe quick brown fox jumps over the lazy dog\n0123456789');

  useEffect(() => {
    let alive = true;
    setStatus('loading');
    const family = 'fd-font-' + Math.random().toString(36).slice(2);
    const face = new FontFace(family, `url(${api.raw(entry.path)})`);
    face.load()
      .then((loaded) => {
        if (!alive) return;
        document.fonts.add(loaded);
        (window as any).__fdFontFamily = family;
        setStatus('ok');
      })
      .catch(() => { if (alive) setStatus('err'); });
    return () => { alive = false; };
  }, [entry.path]);

  return (
    <div className="font-view">
      <div className="preview-subbar">
        <span className="chip">{status === 'loading' ? '正在加载字体…' : status === 'ok' ? '已加载' : '加载失败'}</span>
        <span className="flex-1" />
        <label className="size-label">
          {size}px
          <input type="range" min={12} max={120} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
      </div>
      {status === 'err' ? (
        <div className="empty error">无法解析该字体文件</div>
      ) : (
        <div className="font-sample" style={{ fontFamily: (window as any).__fdFontFamily, fontSize: size }}>
          {text.split('\n').map((line, i) => <div key={i}>{line}</div>)}
        </div>
      )}
    </div>
  );
}