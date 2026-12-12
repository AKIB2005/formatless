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
      const apache = readFileSync('node_modules/tesseract.js-core/LICENSE', 'utf8');
      if ([...modules].some(id => id.includes('/tesseract.js/') || id.includes('\\tesseract.js\\'))) {
        packages.set('tesseract.js-core and English data', [
          'tesseract.js-core@6.1.2: Apache-2.0', apache,
          '@tesseract.js-data/eng@1.0.0: npm metadata declares MIT; the published package does not include a license text. https://github.com/naptha/tessdata',
        ].join('\n\n'));
      }
      if ([...modules].some(id => id.includes('qpdf-wasm'))) {
        packages.set('qpdf-wasm and QPDF', [
          '@neslinesli93/qpdf-wasm@0.3.1: npm metadata declares ISC; the published package does not include a license text. https://github.com/neslinesli93/qpdf-wasm',
          'QPDF 12.2.0: Copyright (c) 2005-2021 Jay Berkenbilt; Copyright (c) 2022-2025 Jay Berkenbilt and Manfred Holger. Apache-2.0.', apache,
        ].join('\n\n'));
      }
      if (packages.size) this.emitFile({
        type: 'asset', name: 'third-party-notices.txt',
        source: [...packages.values()].sort().join('\n\n----------------------------------------\n\n'),
      });
    },
  };
}
