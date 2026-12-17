# Payroll preview increment

Source: pttbau/v-m-y4 refs/heads/codex/restore-editable-vimay-source @ b57361f11a9c634d1a8f12c1c3de8ad63321f7c6, app-source subtree. Working copy prepared 2026-12-17, no branch switch or upstream writes.

## Implemented scope
Route /doi-soat-luong, pure monthly preview, eligible completed unpaid shifts (Vietnam time, start-date period), existing segmented salary rounding, append-only session correction history with reasons/fingerprint checks, signed separate adjustments, actual/expected comparison and existing receiving account selector. No wallet write, no paid markers, no confirmation RPC. Drafts and their audit are memory-only and lost on navigation/reload/month/account change; they are NOT official persisted audit records. The interface states these limitations explicitly. No history is fabricated.

Existing shifts, receipts, wallet schema/version, backup and cloud sync are unchanged. Claim adapter input exists but the preview currently has no server claims; interface warns about this. Confirmation remains disabled unconditionally.

Design: preserve existing cream/ink/sage/butter tokens, Vietnamese typography and Card/form spacing, left-aligned ledger rows and numeric comparison as a definition list (not new dashboard/chart). No new font, decorative graphics or global styles.

## Backend work still required — via Lovable, not manual migrations
- Add server-owned runs/items/claims/correction_events/adjustments/payments; per-user RLS, composite user FKs, unique primary month, unique claimed shift and one payment per run. Server-generated audit actor/timestamps; immutable confirmed records.
- Extend wallet source parser and SQL source discrimination explicitly for payroll; proposed wallet v5 / snapshot+backup v3 with compatible legacy import. Gate older clients for activated accounts, prevent downgrade/ledger erasure through snapshot writes or restore.
- Confirm RPC must acquire SAME per-user advisory and row lock as snapshot writer, check idempotency key+request hash, revision, eligibility/legacy receipt/claims, correction fingerprint/version and totals recomputed server-side; atomically create ledger/claims/payment and ONE actual-positive income movement in existing wallet snapshot then revision increment. Zero actual: payment 0 and no wallet movement.
- Protect claimed shifts and linked movements from every ordinary snapshot/restore/edit/delete/Google-import/undo path. Snapshot CAS alone does not protect against old clients dropping new fields at the current revision.
- Supplementary runs refer to original confirmed run; claim new late shifts only; supplementary money for original shifts must not claim/count their work again. No reopening original snapshots.
- Match SQL overnight+segments validators to frontend; repository baseline differs, deployment unknown. No production schema assumptions.
- Cache ledger scoped by authenticated user; bounded/paginated history (snapshot SQL has 5 MiB limit). Backup export includes ledger, restore reconciles against server truth without recreating money.

## Verification boundary
Vitest and browser results must be recorded from actual execution. No DB, staging, auth credentials, RLS or production equivalence verified by this increment. Atomic rollback, idempotency, simultaneous devices, supplementary and exactly-once credits remain pending backend tests. No deploy/push/merge/migrations authorized.
