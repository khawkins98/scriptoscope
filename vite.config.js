// Vite handles two distinct jobs in this repo:
//
//   1. `npm run dev`   — serve the demo from demo/ on port 5173, with HMR.
//   2. `npm run build` — build the Scriptoscope library bundle from src/index.ts
//                        as an ESM module with type declarations.
//
// Switched by Vite's `command` argument: 'serve' = dev, 'build' = library bundle.
// `npm run preview` previews the built library bundle (rarely useful) — use
// `npm run dev` for the demo preview.

import { defineConfig } from 'vite';
import { resolve, sep } from 'node:path';
import { existsSync, statSync, createReadStream, readFileSync } from 'node:fs';
import { pickerIconFork, PICKER_ICON_FILE } from './tools/theme-author/picker-icon.js';
import { firstPartySchemesPlugin } from './scripts/lib/first-party-schemes.mjs';

// Tiny middleware to serve canonical theme bundles from `themes/<slug>/` at
// `/themes/<slug>/...` during dev. Phase 4 runtime (`loadTheme()`) fetches
// bundles by URL; this makes the repo-root `themes/` dir reachable from the
// demo's dev server (where Vite's root is `demo/`). `/authoring/` is served the
// same way so the dev-only authoring preview (demo/authoring-preview.html) can
// fetch freshly built `authoring/schemes/<slug>/scheme.rsrc` files. So is the
// desktop example, which runs unbundled and needs `npm run build` for `/dist/`.
const serveThemesPlugin = () => ({
  name: 'serve-themes-dir',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      // The example's links assume the checkout root. Vite's root is already demo/.
      if (req.url?.startsWith('/demo/')) req.url = req.url.slice('/demo'.length);
      if (!req.url || !/^\/(?:themes|authoring|examples|dist)\//.test(req.url)) return next();
      let url;
      try {
        url = decodeURIComponent(req.url.split('?')[0]);
      } catch {
        res.statusCode = 400;
        res.end('Bad Request');
        return;
      }
      const filepath = resolve(import.meta.dirname, '.' + url + (url.endsWith('/') ? 'index.html' : ''));
      // Stay inside the served directories (no `/themes/../package.json`).
      const allowed = ['themes', 'authoring', 'examples', 'dist'].map((d) => resolve(import.meta.dirname, d) + sep);
      if (!allowed.some((root) => filepath.startsWith(root))) { res.statusCode = 404; res.end(); return; }
      // A first-party scheme's icon on its own, cut from the current scheme.rsrc
      // (the demo build writes the same file: scripts/copy-demo-assets.mjs).
      const scheme = resolve(filepath, '../scheme.rsrc');
      if (url.startsWith('/authoring/schemes/') && filepath === resolve(filepath, '..', PICKER_ICON_FILE) && existsSync(scheme)) {
        let icon;
        try { icon = pickerIconFork(readFileSync(scheme)); } catch { res.statusCode = 404; res.end(); return; }
        res.setHeader('Content-Type', 'application/octet-stream');
        res.end(req.method === 'HEAD' ? undefined : icon);
        return;
      }
      // Return a real 404 for missing files INSIDE /themes/ (and /authoring/) — falling through to
      // next() would let Vite serve the demo HTML for `/themes/<slug>/missing.json`,
      // which then 200s with HTML bytes and breaks `loadTheme`'s scheme.sit ←→
      // scheme.rsrc fallback (it would decode the HTML as a fork and explode).
      if (!existsSync(filepath) || !statSync(filepath).isFile()) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const ext = (filepath.split('.').pop() ?? '').toLowerCase();
      const mime = ext === 'json' ? 'application/json'
                 : ext === 'png'  ? 'image/png'
                 : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
                 : ext === 'html' ? 'text/html; charset=utf-8'
                 : ext === 'md'   ? 'text/markdown; charset=utf-8'
                 : ext === 'js'   ? 'text/javascript'
                 : ext === 'css'  ? 'text/css'
                 : ext === 'wasm' ? 'application/wasm'
                 : 'application/octet-stream';
      res.setHeader('Content-Type', mime);
      if (req.method === 'HEAD') { res.end(); return; }
      createReadStream(filepath).pipe(res);
    });
  },
});

// Serve `src/scriptoscope.css` at `/scriptoscope.css` in dev. In production
// the build copies the file into `dist/demo/` (via copy-demo-assets.mjs); the
// demo's `<link rel='stylesheet' href='scriptoscope.css'>` then resolves
// trivially. In dev mode without this plugin, the link 404s and EVERY rule
// in scriptoscope.css fails silently — boot affordance, focus rings,
// .scriptoscope-slot's scrollbar-hide, drop-shadow on hosts. That was the
// 2026-05-31 user-reported 'native scrollbars on scroll' regression: the
// hide-rule was committed in scriptoscope.css but only loaded in prod.
const serveScriptoscopeCssPlugin = () => ({
  name: 'serve-scriptoscope-css',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      // Tight match: exact path or path with a query (e.g. ?v=12345 for
      // cache-busting). Avoids accidentally serving src/scriptoscope.css
      // for hypothetical `/scriptoscope.css.map` or `/scriptoscope.css.backup`
      // requests that happen to share the prefix.
      if (!req.url) return next();
      const path = req.url.split('?')[0];
      if (path !== '/scriptoscope.css') return next();
      const filepath = resolve(import.meta.dirname, 'src/scriptoscope.css');
      if (!existsSync(filepath)) { res.statusCode = 404; res.end(); return; }
      res.setHeader('Content-Type', 'text/css');
      if (req.method === 'HEAD') { res.end(); return; }
      // No HMR (consumer stylesheet, not a JS module); a manual reload picks
      // up changes. Fast-feedback dev tweaks the file directly anyway.
      createReadStream(filepath).pipe(res);
    });
  },
});

// The library build embeds munbox.wasm as a data: URL. The decoder's Node branch would
// import node:module, which a browser build replaces with an empty module, and then open
// that URL as a file. Its web branch reads the URL with fetch, which Node has too, so the
// package always takes that one. tools/sit-wasm itself keeps both branches.
const NODE_BRANCH = [
  ['globalThis.process?.versions?.node&&"renderer"!=globalThis.process?.type', '!1'],
  ['if(q){const {createRequire:a}=await import("node:module");var require=a(import.meta.url)}', ''],
];
const packagedDecoderPlugin = () => ({
  name: 'packaged-decoder',
  enforce: 'pre',
  transform(code, id) {
    if (!id.split('?')[0].replaceAll('\\', '/').endsWith('/tools/sit-wasm/dist/munbox.mjs')) return;
    for (const [from, to] of NODE_BRANCH) {
      if (code.split(from).length !== 2) this.error('munbox.mjs has changed: update NODE_BRANCH in vite.config.js');
      code = code.replace(from, to);
    }
    return { code, map: null };
  },
});

export default defineConfig(({ command }) => {
  if (command === 'serve') {
    return {
      root: 'demo',
      publicDir: false, // demo/assets/ is already under root
      plugins: [serveThemesPlugin(), serveScriptoscopeCssPlugin(), firstPartySchemesPlugin()],
      server: {
        port: 5173,
        open: '/',
        fs: { allow: ['..'] }, // allow imports from src/, themes/, etc.
      },
      // Make `import x from '@khawkins98/scriptoscope'` resolve to the in-tree source.
      // The landing should be a faithful CONSUMER example — using the same
      // bare specifier the install snippet (and any third-party consumer)
      // would type. Without this alias, the landing's `from '../src/...'`
      // teaches a relative-path pattern nobody outside this repo can write.
      resolve: {
        alias: {
          '@khawkins98/scriptoscope/declarative': resolve(import.meta.dirname, 'src/declarative/index.ts'),
          '@khawkins98/scriptoscope/renderer': resolve(import.meta.dirname, 'src/renderer.ts'),
          '@khawkins98/scriptoscope': resolve(import.meta.dirname, 'src/index.ts'),
        },
      },
    };
  }
  // Library entries share rendering implementations and preparation registries.
  return {
    plugins: [packagedDecoderPlugin()],
    build: {
      // Preserve the Vite 5 library target when upgrading the build tooling.
      // Consumers should not inherit Vite 7's newer default browser floor.
      target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: true,
      lib: {
        entry: {
          'scriptoscope': resolve(import.meta.dirname, 'src/index.ts'),
          'renderer': resolve(import.meta.dirname, 'src/renderer.ts'),
          'declarative': resolve(import.meta.dirname, 'src/declarative/index.ts'),
        },
        formats: ['es'],
        fileName: (_format, entryName) => `${entryName}.js`,
      },
      // No JS dependencies per PRD §Architecture — everything bundles in.
      rollupOptions: {
        external: [],
      },
    },
  };
});
