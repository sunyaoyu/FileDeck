import type { Entry } from '../types';
import { api } from '../api';
import TextPreview from './Text';
import MarkdownPreview from './Markdown';
import { FontPreview, HtmlPreview, ImagePreview, MediaPreview, PdfPreview } from './Media';
import { DocxPreview, SheetPreview } from './Office';
import { ArchivePreview, UnsupportedPreview } from './Misc';
import RmdPreview from './Rmd';
import NotebookPreview from './Notebook';

export default function PreviewBody({ entry }: { entry: Entry }) {
  switch (entry.kind) {
    case 'markdown':
      return <MarkdownPreview entry={entry} />;
    case 'rmd':
      return <RmdPreview entry={entry} />;
    case 'code':
    case 'text':
      return <TextPreview entry={entry} />;
    case 'notebook':
      return <NotebookPreview entry={entry} />;
    case 'image':
      return <ImagePreview entry={entry} />;
    case 'video':
    case 'audio':
      return <MediaPreview entry={entry} />;
    case 'pdf':
      return <PdfPreview entry={entry} src={api.raw(entry.path)} />;
    case 'docx':
      return <DocxPreview entry={entry} />;
    case 'xlsx':
    case 'csv':
      return <SheetPreview entry={entry} />;
    case 'pptx':
      return <PdfPreview entry={entry} src={api.convert(entry.path)} converting />;
    case 'archive':
      return <ArchivePreview entry={entry} />;
    case 'html':
      return <HtmlPreview entry={entry} />;
    case 'font':
      return <FontPreview entry={entry} />;
    case 'epub':
      return <UnsupportedPreview entry={entry} note="EPUB 暂不支持在线阅读，可下载后用阅读器打开" />;
    default:
      return <UnsupportedPreview entry={entry} />;
  }
}