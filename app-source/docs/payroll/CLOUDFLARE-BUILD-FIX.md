# Cloudflare Pages static build fix

User-supplied Cloudflare log for commit 7ffdea6: dependencies installed and client/SSR compilation succeeded. Nitro auto-detected cloudflare-pages preset and emitted dist/_worker.js. The pinned Lovable/TanStack prerender preview expects index.mjs for Node and failed with ERR_MODULE_NOT_FOUND dist/server/server.js. This is a build-target mismatch, not missing public backend values or failed dependency installation.

Fix: explicitly set nitro.preset=cloudflare-module and pin output dir/serverDir/publicDir to .output/.output/server/.output/public in vite.drop.config.ts. This preset exposes fetch required by the prerender adapter; the node-server experiment failed (server.fetch is not a function) and was not released. The fetch server is only build-time prerender support; upload ONLY .output/public to Cloudflare Pages. Keep build command npm run build:drop, root app-source, output .output/public and existing backend public variables unchanged. No Worker deployment, migration or DB changes.

Regression suite after change: 38 files / 296 tests passed. A Cloudflare-detection-enabled local build (CF_PAGES=1 CI=true with synthetic public config) and TypeScript check are run separately; deployment itself still requires Cloudflare to complete. No logged-in account flows or DB writes tested.
