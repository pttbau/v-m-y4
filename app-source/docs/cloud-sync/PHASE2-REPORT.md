# Giai đoạn 2 — phục hồi Cloud Sync và chuẩn bị overnight validation

## An toàn và nguồn
- Branch local: fix/cloud-sync-overnight; main giữ 9890ba54cc667c4cb272eb806ddcc96e31451851.
- Recovery source: mã local còn lại ngày26/11/2026, không phải commit lịch sử. Bộ build cũ đã đối chiếu52/52 JS/CSS với Production ở bước điều tra. recovery-manifest.json ghi SHA256 nguồn trước điều chỉnh.
- Chỉ phục hồi closure cần thiết: cloud core/provider/settings, account storage/backup/locks, các dependency overnight/split pay/Google/date controls để không bỏ tính năng mới. Không ghi đè toàn bộ src.
- Giữ runtime/start/server/CSRF và generated Supabase integration, version pins/package.json của repo. Cloud client là facade singleton của repo, không mang client hardcoded hoặc secret từ recovery vào.
- Không đọc .env; không gọi live Supabase; không commit/push/merge/deploy hoặc migration Production. Không thay dữ liệu browser người dùng.

## File thay đổi
- Cloud: src/lib/{cloudClient,cloudTransport,financeSync,financeStorage,installAccountSnapshot}.ts và test; src/features/settings/CloudAccount{Provider,Settings}.tsx/provider test.
- Integration: src/routes/__root.tsx, SettingsPage, walletStorage/useWallet, appBackup/storageConcurrency.
- Compatibility: shiftTime/shiftPay/shiftOverlap/shiftStorage/useShifts/AddShiftModal/ShiftCalendarPage, GoogleCalendarImportModal, features/google-calendar/*, GoogleCalendarSettings và tests; DateInput/Calendar/Popover/TimePicker24/Modal.
- New proposal: docs/cloud-sync/overnight-validation-proposal.sql. Không thay drizzle/migrations hoặc supabase/migrations.
- New regression: src/lib/overnightSnapshot.test.ts; financeSync.test thêm pending/PT422/network/offline.
- Safe local build config: vite.safe.config.ts: envDefine:false, envDir:false, URL .invalid và key test công khai giả định. Đây KHÔNG là build deployable đăng nhập thật.
- npm install tạo package-lock.json; package.json version pins được giữ nguyên. Cần chọn lockfile policy trước commit tương lai, không tự loại bun.lock.

## SQL đề xuất
Chỉ CREATE OR REPLACE validator trong bản đề xuất (không thực thi): duration=end-start; duration<0 thì cộng1440, duration=0 vẫn từ chối. break vẫn được snapshot_fields kiểm tra integer/nonnegative, sau đó <duration. Giữ các check ví/reference/category, không thay auth/CAS/RLS hoặc financial rows. Toàn bộ function dựa trên migration và definition người dùng cung cấp khớp logic.

## Phân loại lỗi
- PT422 => FinanceValidationError/status validation-error, giữ pending, flush không gửi lại tự động cùng trạng thái. Provider giữ dirty marker bị reject và không stage lại nếu không có edit mới.
- PT409 => FinanceRevisionConflict, chặn ghi; không tự overwrite cloud.
- Network/transient => error, pending giữ nguyên và có thể retry.
- Không đưa backend details/hint có thể nhạy cảm ra UI. Test không thay thế SQL acceptance.

## Kiểm thử
Lượt đầu có1 test overlap lỗi do test nhập ISO vào UI dd/MM/yyyy đã phục hồi; sửa test input cho đúng UI, vẫn giữ assert overlap/storage.
Lượt kế:249 tests/29 files PASS; safe build PASS. Typecheck phát hiện DateInput.test exact-option, Promise Google và narrowing appBackup; đã sửa. Lượt cuối: TypeScript noEmit PASS,249 tests/29 files PASS và safe production build PASS (chuỗi lệnh exit0).
Không có PostgreSQL/Docker/staging được cấp nên KHÔNG chạy SQL integration hoặc migration. Test overnightSnapshot kiểm tra parser/snapshot TypeScript, không giả là SQL test.
Preview local safe5178: Settings hiển thị tài khoản/Calendar; browser console không có lỗi. Server log có aborted requests lúc điều hướng, không coi đó là bằng chứng backend hoạt động. Không login Google/API thật.

## Phần chưa hoàn tất và rủi ro
- SQL proposal chưa áp dụng; Production vẫn lỗi overnight cho đến khi backend được duyệt sửa riêng.
- Không chứng minh tái tạo byte-identical build lịch sử: original root package/vite không còn, repo versions/runtime khác; build mới là compatibility adaptation.
- Chưa có test thật2 thiết bị/RLS/SQL/callback, không xác nhận production safe chỉ từ mocked unit tests.
- Giữ các hạn chế recovery: offline startup cần reload để xác minh cloud, conflict UI chưa có merge/export recovery, lost-ack có thể conflict. Không mở rộng sửa những luồng đó trong patch overnight.
- Phân loại validation dừng retry trong phiên, chưa persisted loại lỗi qua reload; edit mới cho phép thử lại. Khi backend được sửa nhưng payload không đổi, cần reload/luồng retry rõ ràng ở bước tiếp theo.
- Singleton repo OAuth config khác recovery PKCE eager client; cần staging test callback trước deploy.
- Các UI ngoài dependency closure không tuyên bố đã phục hồi toàn bộ Production. Manifest nguồn và diff review là cơ sở, không phải lịch sử commit.

## Trước triển khai
Review diff/lockfile và SQL đề xuất; thiết lập staging PostgreSQL/Supabase riêng với synthetic data; chạy matrix day/overnight/midnight/equal/break boundaries/mixed snapshots và CAS2 sessions/RLS2 users. Kiểm tra pending rollback/offline/reload. Sau đó mới xin duyệt áp dụng backend, và duyệt riêng frontend deployment. Giữ bản phục hồi pending/JSON theo người dùng xác nhận, không reset dữ liệu để né lỗi.

## Cập nhật sau khi duyệt Test SQL riêng
Đã chạy PostgreSQL nhúng PGlite0.6.1 in-memory:24/24 test PASS, exit0. Đã tái hiện lỗi SQL cũ và kiểm tra proposal overnight/CAS/grants với synthetic fixtures. Xem SQL-TEST-RESULTS.md; phần ghi chưa có SQL engine ở trên phản ánh thời điểm báo cáo trước. Vẫn chưa chạy Supabase staging/live hoặc concurrent multi-device thật.
