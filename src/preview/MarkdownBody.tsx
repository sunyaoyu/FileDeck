import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import DOMPurify from 'dompurify';
import { api } from '../api';
import { dirname, resolveRelative } from '../utils';

export default function MarkdownBody({
  html, basePath, className = '',
}: {
  html: string;
  basePath: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const clean = useMemo(
    () => DOMPurify.sanitize(html, { ADD_ATTR: ['target'], FORBID_TAGS: ['style'] }),
    [html]
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const baseDir = dirname(basePath);
    el.querySelectorAll('img[src]').forEach((node) => {
      const img = node as HTMLImageElement;
      const src = img.getAttribute('src') || '';
      if (/^(https?:|data:|blob:|\/\/)/i.test(src)) return;
      img.src = api.raw(resolveRelative(baseDir, src));
      img.loading = 'lazy';
    });
    el.querySelectorAll('a[href]').forEach((node) => {
      const a = node as HTMLAnchorElement;
      const href = a.getAttribute('href') || '';
      if (/^(https?:|mailto:|#)/i.test(href)) {
        if (!href.startsWith('#')) { a.target = '_blank'; a.rel = 'noreferrer'; }
        return;
      }
      a.setAttribute('data-path', resolveRelative(baseDir, href));
    });
  }, [clean, basePath]);

  async function onClick(e: MouseEvent) {
    const a = (e.target as HTMLElement).closest('a[data-path]') as HTMLAnchorElement | null;
    if (!a) return;
    e.preventDefault();
    const target = a.getAttribute('data-path')!;
    try {
      const meta = await api.meta(target);
      if (meta.isDir) window.location.href = '/?path=' + encodeURIComponent(meta.path);
      else window.location.href = '/?path=' + encodeURIComponent(dirname(meta.path)) + '&file=' + encodeURIComponent(meta.path);
    } catch {}
  }

  return (
    <div
      ref={ref}
      className={`markdown-body ${className}`.trim()}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
