import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, parse } from 'node:path';
import type { Plugin } from 'vite';

/** Keep the actual license texts alongside the third-party code we distribute. */
export function bundledNotices(): Plugin {
  return {
    name: 'formatless-third-party-notices',
    generateBundle(_, bundle) {
      const packages = new Map<string, string>();
      const modules = new Set<string>();
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk') {
          for (const id of Object.keys(output.modules)) modules.add(id);
        }
      }
      for (const id of modules) {
        const path = id.replaceAll('\\', '/').split('?')[0];
        if (!path.includes('/node_modules/') || path.includes('\0')) continue;
        let dir = dirname(path);
        while (dir !== parse(dir).root && dir.includes('node_modules')) {
          const manifest = join(dir, 'package.json');
          if (existsSync(manifest)) {
            const meta = JSON.parse(readFileSync(manifest, 'utf8'));
            if (meta.name && meta.version) {
              const name = meta.name + '@' + meta.version;
              if (!packages.has(name)) {
                const files = readdirSync(dir).filter(f => /^(licen[cs]e|notice|copying|third[_-]party[_-]notices?)([.-]|$)/i.test(basename(f)));
                packages.set(name, [name, ...files.map(f => readFileSync(join(dir, f), 'utf8'))].join('\n\n'));
              }
              break;
            }
          }
          dir = dirname(dir);
        }
      }
      if (packages.size) this.emitFile({
        type: 'asset', name: 'third-party-notices.txt',
        source: [...packages.values()].sort().join('\n\n----------------------------------------\n\n'),
      });
    },
  };
}
