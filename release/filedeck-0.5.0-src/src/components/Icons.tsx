import type { ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const FolderIcon = (p: P) => (
  <Svg {...p}><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l2 2.2h7.8A2.5 2.5 0 0 1 21 9.7v7.8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-10Z" /></Svg>
);
export const FolderOpenIcon = (p: P) => (
  <Svg {...p}><path d="M3 8V6.5A2.5 2.5 0 0 1 5.5 4h3l2 2.2h7A2.5 2.5 0 0 1 20 8.7V10" /><path d="M3.5 10h17l-2.2 8.2a2 2 0 0 1-1.9 1.5H5.4a2 2 0 0 1-1.9-2.4L3.5 10Z" /></Svg>
);
export const FileIcon = (p: P) => (
  <Svg {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5" /></Svg>
);
export const ImageIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9.5" r="1.6" /><path d="m4 17 4.5-4.5 3.5 3.5 2.5-2.5L20 19" /></Svg>
);
export const VideoIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="5" width="13" height="14" rx="2" /><path d="m16 10 5-3v10l-5-3" /></Svg>
);
export const AudioIcon = (p: P) => (
  <Svg {...p}><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></Svg>
);
export const PdfIcon = (p: P) => (
  <Svg {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5" /><path d="M8.5 15.5c1.5-.8 3-3.2 3.8-5.4.5 2.3.5 4.6 2.2 5.4" /></Svg>
);
export const CodeIcon = (p: P) => (
  <Svg {...p}><path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" /></Svg>
);
export const MarkdownIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M6.5 15V9.5l2.4 3 2.4-3V15M16 9.5V15M16 15l-1.6-1.6M16 15l1.6-1.6" /></Svg>
);
export const DocIcon = (p: P) => (
  <Svg {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5M8.5 13h7M8.5 16.5h5" /></Svg>
);
export const SheetIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9.5h18M3 15h18M9 4v16M15 4v16" /></Svg>
);
export const SlideIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4M8 20h8" /></Svg>
);
export const ArchiveIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" /></Svg>
);
export const FontIcon = (p: P) => (
  <Svg {...p}><path d="M5 19 11 5h2l6 14M7.5 14h9" /></Svg>
);
export const GlobeIcon = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18" /></Svg>
);
export const SearchIcon = (p: P) => (
  <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>
);
export const CloseIcon = (p: P) => (
  <Svg {...p}><path d="m6 6 12 12M18 6 6 18" /></Svg>
);
export const DownloadIcon = (p: P) => (
  <Svg {...p}><path d="M12 4v11M8 11l4 4 4-4M5 20h14" /></Svg>
);
export const CopyIcon = (p: P) => (
  <Svg {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></Svg>
);
export const SunIcon = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Svg>
);
export const MoonIcon = (p: P) => (
  <Svg {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></Svg>
);
export const MenuIcon = (p: P) => (
  <Svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>
);
export const RefreshIcon = (p: P) => (
  <Svg {...p}><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6" /></Svg>
);
export const ExternalIcon = (p: P) => (
  <Svg {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Svg>
);
export const ExpandIcon = (p: P) => (
  <Svg {...p}><path d="M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5" /></Svg>
);
export const CompressIcon = (p: P) => (
  <Svg {...p}><path d="M4 9h5V4M20 9h-5V4M15 20v-5h5M9 20v-5H4" /></Svg>
);
export const InfoIcon = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Svg>
);
export const ChevronRight = (p: P) => (
  <Svg {...p}><path d="m9 6 6 6-6 6" /></Svg>
);
export const ChevronDown = (p: P) => (
  <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>
);
export const ChevronLeft = (p: P) => (
  <Svg {...p}><path d="m15 6-6 6 6 6" /></Svg>
);
export const GridIcon = (p: P) => (
  <Svg {...p}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></Svg>
);
export const ListIcon = (p: P) => (
  <Svg {...p}><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></Svg>
);
export const LockIcon = (p: P) => (
  <Svg {...p}><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></Svg>
);
export const BookOpenIcon = (p: P) => (
  <Svg {...p}><path d="M12 6.5C10.4 5.4 8.4 5 5.5 5H4v13h2c2.4 0 4.4.4 6 1.5 1.6-1.1 3.6-1.5 6-1.5h2V5h-1.5c-2.9 0-4.9.4-6.5 1.5Z" /><path d="M12 6.5V20" /></Svg>
);
export const ColumnsIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="8" height="16" rx="1.5" /><rect x="13" y="4" width="8" height="16" rx="1.5" /></Svg>
);
export const PanelLeftIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></Svg>
);
export const TerminalIcon = (p: P) => (
  <Svg {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 9 3 3-3 3M13 15h4" /></Svg>
);
export const EditIcon = (p: P) => (
  <Svg {...p}><path d="M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></Svg>
);
export const CollapseIcon = (p: P) => (
  <Svg {...p}><path d="m7 14 5-5 5 5M7 20l5-5 5 5" /></Svg>
);
export const PlusIcon = (p: P) => (
  <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
);
export const UploadIcon = (p: P) => (
  <Svg {...p}><path d="M12 20V9M8 13l4-4 4 4M5 4h14" /></Svg>
);
export const TrashIcon = (p: P) => (
  <Svg {...p}><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" /></Svg>
);
export const SettingsIcon = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.98 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.62 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.98a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.62 1.7 1.7 0 0 0 10.03 3.06V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.38 9v.09A1.7 1.7 0 0 0 20.94 10.03H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z" /></Svg>
);
export const EyeIcon = (p: P) => (
  <Svg {...p}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></Svg>
);

export function KindIcon({ kind, size = 18, className }: { kind: string; size?: number; className?: string }) {
  const p = { size, className };
  switch (kind) {
    case 'dir': return <FolderIcon {...p} />;
    case 'image': return <ImageIcon {...p} />;
    case 'video': return <VideoIcon {...p} />;
    case 'audio': return <AudioIcon {...p} />;
    case 'pdf': return <PdfIcon {...p} />;
    case 'markdown': return <MarkdownIcon {...p} />;
    case 'rmd': return <MarkdownIcon {...p} />;
    case 'notebook': return <CodeIcon {...p} />;
    case 'code': return <CodeIcon {...p} />;
    case 'docx': return <DocIcon {...p} />;
    case 'xlsx': case 'csv': return <SheetIcon {...p} />;
    case 'pptx': return <SlideIcon {...p} />;
    case 'archive': return <ArchiveIcon {...p} />;
    case 'font': return <FontIcon {...p} />;
    case 'html': return <GlobeIcon {...p} />;
    case 'epub': return <DocIcon {...p} />;
    default: return <FileIcon {...p} />;
  }
}