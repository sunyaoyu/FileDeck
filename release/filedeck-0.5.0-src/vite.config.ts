import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const PDF_WORKER_POLYFILL = `
if (!Promise.withResolvers) {
  Promise.withResolvers = function () {
    let resolve, reject;
    const promise = new Promise(function (res, rej) { resolve = res; reject = rej; });
    return { promise: promise, resolve: resolve, reject: reject };
  };
}
if (!Map.prototype.getOrInsert) {
  Map.prototype.getOrInsert = function (key, value) {
    if (this.has(key)) return this.get(key);
    this.set(key, value);
    return value;
  };
}
if (!Map.prototype.getOrInsertComputed) {
  Map.prototype.getOrInsertComputed = function (key, fn) {
    if (this.has(key)) return this.get(key);
    const value = fn(key);
    this.set(key, value);
    return value;
  };
}
`;

function pdfWorkerPolyfill() {
  return {
    name: 'filedeck-pdf-worker-polyfill',
    apply: 'build',
    writeBundle(_options, bundle) {
      for (const name of Object.keys(bundle)) {
        if (!name.endsWith('.mjs') || !name.includes('pdf.worker')) continue;
        const file = path.resolve('dist', name);
        const src = fs.readFileSync(file, 'utf8');
        if (src.includes('filedeck-pdf-worker-polyfill')) continue;
        fs.writeFileSync(file, '/* filedeck-pdf-worker-polyfill */\n' + PDF_WORKER_POLYFILL + '\n' + src);
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), pdfWorkerPolyfill()],
  server: {
    port: 5199,
    host: '127.0.0.1',
    proxy: {
      '/api': 'http://127.0.0.1:8090',
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1500,
  },
});
