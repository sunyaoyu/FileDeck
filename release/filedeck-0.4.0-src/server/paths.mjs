import fs from 'node:fs';
import path from 'node:path';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createResolver(roots) {
  const realRoots = roots.map((r) => {
    const abs = path.resolve(r);
    try { return fs.realpathSync(abs); } catch { return abs; }
  });

  function isInside(target, root) {
    if (root === '/') return target.startsWith('/');
    return target === root || target.startsWith(root + '/');
  }

  return function resolveSafe(input) {
    if (typeof input !== 'string' || input.length === 0) throw new HttpError(400, '缺少 path 参数');
    if (input.includes('\0')) throw new HttpError(400, '非法路径');
    if (!path.isAbsolute(input)) throw new HttpError(400, '只接受绝对路径');
    let real;
    try {
      real = fs.realpathSync(path.resolve(input));
    } catch (err) {
      if (err.code === 'ENOENT' || err.code === 'ENOTDIR') throw new HttpError(404, '路径不存在');
      if (err.code === 'EACCES') throw new HttpError(403, '没有权限访问该路径');
      throw new HttpError(500, '无法解析路径');
    }
    if (!realRoots.some((root) => isInside(real, root))) {
      throw new HttpError(403, '该路径不在允许浏览的范围内');
    }
    return real;
  };
}
