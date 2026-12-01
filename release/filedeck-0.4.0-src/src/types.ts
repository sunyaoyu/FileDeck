export interface Entry {
  name: string;
  path: string;
  type: 'dir' | 'file' | 'broken';
  isSymlink?: boolean;
  size: number;
  mtime: number;
  kind: string;
}

export interface ListResponse {
  path: string;
  parent: string | null;
  entries: Entry[];
  truncated: boolean;
}

export interface Meta {
  path: string;
  name: string;
  size: number;
  mtime: number;
  ctime: number;
  atime: number;
  isDir: boolean;
  mode: string;
  modeOctal: string;
  uid: number;
  gid: number;
  ino: number;
  nlink: number;
  isSymlink: boolean;
  mime: string;
  kind: string;
}

export interface Config {
  appName: string;
  roots: { path: string; label: string }[];
  readOnly: boolean;
  maxUploadMB: number;
  capabilities: { office: boolean; ffmpeg: boolean; archive: boolean; pdf: boolean; zip: boolean };
  home: string;
}

export interface ArchiveEntry {
  path: string;
  size: number;
  packed: number;
  modified: string;
  isDir: boolean;
}
export interface TrashItem {
  id: string;
  name: string;
  originalPath: string;
  deletedAt: number;
  type: 'dir' | 'file';
  size: number;
}
