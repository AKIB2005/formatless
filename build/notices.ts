import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, parse } from 'node:path';
import type { Plugin } from 'vite';

/** Keep the actual license texts alongside the third-party code we distribute. */
export function bundledNotices(aggregate = false): Plugin {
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
      const coreVersion = JSON.parse(readFileSync('node_modules/tesseract.js-core/package.json', 'utf8')).version;
      if ([...modules].some(id => id.includes('/tesseract.js/') || id.includes('\\tesseract.js\\'))) {
        packages.set('tesseract.js-core and English data', [
          `tesseract.js-core@${coreVersion}: Apache-2.0`, apache,
          'Upstream OCR core build and modification information:', readFileSync('node_modules/tesseract.js-core/README.md', 'utf8'),
          'English trained data: the shipped bytes match the Apache-2.0 licensed naptha/tessdata 4.0.0_best_int English model (SHA-256 45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91). https://github.com/naptha/tessdata', apache,
          'Prebuilt Tesseract worker license banners:', readFileSync('node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt', 'utf8'),
          readFileSync('THIRD_PARTY_ENGINE_NOTICES.txt', 'utf8'),
        ].join('\n\n'));
      }
      if ([...modules].some(id => id.includes('qpdf-wasm'))) {
        packages.set('qpdf-wasm and QPDF', [
          readFileSync('THIRD_PARTY_ENGINE_NOTICES.txt', 'utf8'),
          'QPDF 12.2.0: Copyright (c) 2005-2021 Jay Berkenbilt; Copyright (c) 2022-2025 Jay Berkenbilt and Manfred Holger. Apache-2.0.', apache,
        ].join('\n\n'));
      }
      if (packages.size) this.emitFile({
        type: 'asset', name: 'third-party-notices.txt',
        source: [...packages.values()].sort().join('\n\n----------------------------------------\n\n'),
      });
    },
    writeBundle(options) {
      if (!aggregate || !options.dir) return;
      const assets = join(options.dir, 'assets');
      const notices = readdirSync(assets).filter(name => /^third-party-notices-.*\.txt$/.test(name)).sort();
      writeFileSync(join(options.dir, 'THIRD_PARTY_NOTICES.txt'), notices.map(name => readFileSync(join(assets, name), 'utf8')).join('\n\n----------------------------------------\n\n'));
    },
  };
}
