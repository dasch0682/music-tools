import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';
import { buildManifest } from './manifest';
import { buildServiceWorkerSource } from './sw-source';

export const MANIFEST_FILE = 'manifest.webmanifest';
export const SW_FILE = 'sw.js';

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * Build step: writes the manifest and a service worker that precaches every file of the build.
 * Runs after all other plugins (including the copy of `public/`) so the file list is complete.
 */
export function pwaPlugin(): Plugin {
  let outDir = 'dist';
  let root = process.cwd();
  return {
    name: 'mustrain-pwa',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = config.build.outDir;
      root = config.root;
    },
    closeBundle() {
      const dir = join(root, outDir);
      writeFileSync(join(dir, MANIFEST_FILE), JSON.stringify(buildManifest(), null, 2));
      const files = listFiles(dir)
        .map((f) => relative(dir, f).split(sep).join('/'))
        .filter((f) => f !== SW_FILE)
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(dir, f)));
      const version = hash.digest('hex').slice(0, 16);
      writeFileSync(join(dir, SW_FILE), buildServiceWorkerSource({ version, files }));
    },
  };
}
