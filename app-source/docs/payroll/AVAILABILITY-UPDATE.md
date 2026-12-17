# Payroll and availability update — 2026-12-17

Implemented: Receive all shifts label/confirmation reuses existing per-shift wallet receipts. Fingerprint of reviewed unpaid shifts (IDs/date/times/pay/break/place/segments) is submitted and checked against current eligible receipts under the wallet write lock, rejecting stale confirmation. No aggregate actual receipt or schema change.

Payroll preview: actual-adjust focus button, explicit matched/short/excess amount, optional discrepancy note memory-only; resets with draft. Official expected-vs-actual immutable payroll history still NOT implemented; confirmation remains disabled by chosen scope.

Availability: freeSlots.ts pure interval union/complement (00:00–24:00), Monday–Sunday week, cross-day/month/year shifts, touching/overlapping merged, edited original excluded and live draft included. Break time inside shift remains busy. FreeSlotsPanel day/week integrated into shift calendar and add/edit modal, uses existing shift events; storage errors do not display false availability.

Verification: final full suite 38 files / 296 tests passed; tsc passed. Safe build passed in preceding combined run (that shell sequence did not stop on a then-failing old button-label test; label test subsequently fixed and all tests rerun green). New tests: interval edge cases/panel rerender+week/error and stale bulk receipt/duplicate payment rejection. Browser: calendar and add modal show live draft availability for08:00–17:00 =>00:00–08:00 and17:00–24:00; console errors none; mobile375 no document/form overflow, reset desktop, screenshot taken. Browser real receipt writing and saved edit flow not exercised; unit/component tests cover underlying behavior. No DB or production writes, migrations, push/deploy/commit.
