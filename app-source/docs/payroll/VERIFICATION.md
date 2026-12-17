# Actual verification — 2026-12-17

- `npm ci --ignore-scripts`: FAILED, supplied lockfile out of sync (ajv, emnapi, esbuild and other dependency entries).
- `npm install --ignore-scripts --package-lock=false`: FAILED npm edgesOut null.
- `npm install --ignore-scripts --package-lock=false --legacy-peer-deps --no-audit --no-fund`: PASSED. Manifest and lockfile not intentionally changed. This fallback is not proof of lockfile-reproducible installation; resolved semver dependency environment differs from npm ci.
- Payroll Vitest: 2 files, 13 tests passed.
- Full Vitest: 36 files, 288 tests passed.
- Initial tsc before route generation failed on new route absent from generated route tree. Started Vite/TanStack generator (no hand editing generated file), then `npx tsc --noEmit` passed.
- `npx vite build --config vite.safe.config.ts`: passed. Uses .invalid synthetic backend, no .env or production connection. Not a production/Netlify credentials build verification.
- Browser preview on port 5182: /doi-soat-luong rendered; empty state, month input, draft warning, adjustment form and disabled confirmation verified. Added synthetic bonus 50000 on empty draft: expected 50000, actual 0, difference -50000/Thiếu. Console errors: none. Existing Be Vietnam Pro and ink styling inspected.
- Mobile 375x812: document scrollWidth=375, no horizontal overflow. Reset desktop afterwards. Screenshot captured with browser tool.
- Correction flow tested by Testing Library; real-browser correction with seeded shifts not exercised in this run. No user finance data seeded or modified.
- No DB tests or official persistent audit/confirmation implemented. RLS, atomic rollback, cross-device idempotency, supplementary and actual-credit exactly once remain pending backend integration via Lovable/staging.
- No push, merge, deploy, production migrations or commits.
