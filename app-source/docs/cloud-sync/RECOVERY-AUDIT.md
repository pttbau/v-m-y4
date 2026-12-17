# Recovery audit — trước thay đổi

Branch fix/cloud-sync-overnight; main9890ba54. Bằng chứng52/52 asset match chỉ xác nhận build artifacts, KHÔNG chứng minh current recovery source nguyên vẹn Production. Mọi dòng dưới dựa vào diff source (S); kiểm thử mới sẽ được ghi riêng (T). Không đọc.env. Existing working tree được lưu hashes để bảo toàn; không reset/stash/checkout.

|File|Trạng thái|Diff với recovery|Quyết định|Lý do|Test|
|---|---|---|---|---|---|
|`src/components/common/TimePicker24.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/components/ui/popover.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/settings/SettingsPage.tsx`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/AddShiftModal.test.tsx`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/AddShiftModal.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/ShiftCalendarPage.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/shiftOverlap.test.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/shiftOverlap.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/shiftPay.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/shiftStorage.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/useShifts.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/wallet/Modal.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/wallet/useWallet.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/wallet/walletStorage.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/appBackup.ts`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/storageConcurrency.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/routes/__root.tsx`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/APPLY-ROLLBACK-CHECKLIST.md`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/PHASE2-REPORT.md`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/SQL-ROUNDTRIP-RESULTS.md`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/SQL-TEST-RESULTS.md`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/overnight-validation-proposal.sql`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/overnight-validation-rollback.sql`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/recovery-manifest.json`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`docs/cloud-sync/test-sql-isolated.mjs`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`package-lock.json`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/components/common/DateInput.test.tsx`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/components/common/DateInput.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/GoogleCalendarProvider.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/googleCalendarApi.test.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/googleCalendarApi.ts`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/googleEventMapping.test.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/googleEventMapping.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/googleShiftSync.test.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/googleShiftSync.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/google-calendar/useGoogleShiftSync.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/settings/CloudAccountProvider.test.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/settings/CloudAccountProvider.tsx`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/settings/CloudAccountSettings.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/settings/GoogleCalendarSettings.test.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/settings/GoogleCalendarSettings.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/GoogleCalendarImportModal.tsx`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/shiftPay.test.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/shifts/shiftTime.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/cloudClient.ts`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/cloudTransport.test.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/cloudTransport.ts`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/financeStorage.test.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/financeStorage.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/financeSync.test.ts`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/financeSync.ts`|working change trước lượt này|khác nguồn (S)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/installAccountSnapshot.test.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/installAccountSnapshot.ts`|working change trước lượt này|trùng nguồn (chuẩn hóa EOL)|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/lib/overnightSnapshot.test.ts`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`vite.safe.config.ts`|working change trước lượt này|không có nguồn cũ|giữ nguyên|giữ thay đổi đã chuẩn bị; không ghi đè PT422/SQL/integration|test/build đã có|
|`src/features/dashboard/DashboardPage.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|mount form theo điều kiện|QuickActions + preview|
|`src/features/dashboard/QuickActions.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|reset form bằng unmount|QuickActions.test|
|`src/features/dashboard/QuickActions.test.tsx`|thiếu|khác nguồn (S)|phục hồi|bổ sung test3 lần tạo ca|Vitest|
|`src/features/income/IncomePage.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|hiển thị segmented pay|income tests/preview|
|`src/features/settings/BackupRestorePage.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|file input sr-only, không đổi restore|accessibility test|
|`src/lib/format.ts`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|overnight helper; giữ guards; defer full-date cột nhỏ|format.test|
|`src/lib/vietnamTime.ts`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|numeric full timestamp, giữ timezone|vietnamTime.test|
|`src/test/crossTabConcurrency.test.tsx`|tracked unchanged|khác nguồn (S)|giữ nguyên|giữ this:Storage an toàn hơn|concurrency suite|
|`src/start.ts`|tracked unchanged|khác nguồn (S)|giữ nguyên|runtime/auth/CSRF của repo|typecheck/build|
|`src/test/storageValidation.test.ts`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|thêm segment cases, giữ invalid fixtures|storageValidation|
|`src/features/expenses/ExpensesPage.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|DateInput chung; giữ ISO và validation|date inputs + transaction tests|
|`src/features/reports/ReportsPage.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|DateInput chung; giữ ISO và validation|date inputs + transaction tests|
|`src/features/income/IncomeFormModal.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|DateInput chung; giữ ISO và validation|date inputs + transaction tests|
|`src/features/income/ReceiveIncomeModal.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|DateInput chung; giữ ISO và validation|date inputs + transaction tests|
|`src/features/wallet/ExpenseModal.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|DateInput chung; giữ ISO và validation|date inputs + transaction tests|
|`src/features/wallet/TransferModal.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|DateInput chung; giữ ISO và validation|date inputs + transaction tests|
|`src/features/income/incomeLogic.test.ts`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|chỉ thêm test recovery, không bỏ assertion|Vitest|
|`src/features/reports/reportLogic.test.ts`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|chỉ thêm test recovery, không bỏ assertion|Vitest|
|`src/lib/format.test.ts`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|chỉ thêm test recovery, không bỏ assertion|Vitest|
|`src/test/storagePersistence.test.tsx`|tracked unchanged|khác nguồn (S)|ghép chọn lọc|chỉ thêm test recovery, không bỏ assertion|Vitest|
|`src/lib/vietnamTime.test.ts`|tracked unchanged|trùng nguồn (chuẩn hóa EOL)|ghép chọn lọc|bổ sung exact timestamp contract|Vitest|

## Chưa đủ bằng chứng
- Không có historical source commit cho Production; source recovery chỉ là ứng viên.
- Short date dashboard giữ nguyên vì chưa có visual evidence để đổi cột compact.
- Runtime/start/server/generated integrations giữ repo; không coi khác recovery là phải thay.
- .env, backend, managed migrations không mở/sửa; package-lock policy chưa chốt.

## Kết quả thực hiện
Ghép11 UI/helper files đã audit, thêm QuickActions.test; format.ts dùng shiftDurationMinutes giữ regex guards và short date. Thêm test income/report/storage/format và exact Vietnam timestamp; giữ invalid enum assertions/crossTab this:Storage.
Kiểm tra cuối:255 tests/30 files PASS;tsc --noEmit PASS;safe build PASS (env loading disabled/.invalid backend). Không SQL hoặc backend thật.
Hash55 thay đổi có sẵn không bị thay trong lượt này (xác minh riêng bằng baseline); runtime/generated/migration giữ nguyên.
Phần chưa xác minh:full-date dashboard defer,accessibility keyboard chọn file chưa test đầy đủ,rendered income split row chưa có test UI riêng,staging/live auth/RLS chưa có.
Source restoration không tuyên bố byte-reproducibility historical build.
