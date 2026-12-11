# SQL test riêng — kết quả thực chạy

## Môi trường
PGlite 0.6.1, PostgreSQL nhúng in-memory, cài ngoài repo trong sql-sandbox riêng. Test runner: docs/cloud-sync/test-sql-isolated.mjs. Không URL/database network, không đọc env, không Supabase client hoặc credential. Migration gốc được nạp chỉ vào database bộ nhớ, sau đó SQL proposal được áp dụng trong database test đó; database đóng sau test.

## Kết quả: 24/24 PASS, exit 0
1. Migration gốc tái hiện đúng PT422 detail với ca qua đêm.
2–6. Proposal chấp nhận 08–17 nghỉ60;22–02 nghỉ30;19–00 nghỉ0;23:59–00 nghỉ0;00–23:59 nghỉ1438.
7–13. Từ chối start=end; nghỉ bằng/lớn hơn duration; nghỉ âm/lẻ;19–00 nghỉ300; ca1 phút nghỉ1.
14–16. Mixed snapshot hợp lệ được nhận;1 ca sai làm snapshot bị từ chối; ID trùng vẫn bị từ chối.
17–20. Lần ghi đầu0→1, ghi sai không đổi payload/revision, revision cũ PT409, ghi hợp lệ1→2.
21–24. User giả thứ2 có revision riêng; RLS SELECT với role authenticated chỉ thấy own row; direct INSERT bị42501; thiếu auth identity bịPT401.

## Giới hạn
- Auth functions auth.uid()/auth.role() là fixture giả định đọc session setting; không phải JWT/Supabase Auth thật.
- Không có hai connection Supabase concurrent, PostgREST HTTP, browser offline hoặc network real.
- RLS/grants kiểm tra theo migration được nạp, không xác minh policy/owner/grants backend Production hiện tại.
- Không tuyên bố test này chứng minh mọi quy tắc split segments/source Google đã có trong server validator (ngoài scope sửa overnight).
- Chưa áp dụng SQL lên Supabase; Production không thay đổi.

## An toàn Git
Branch fix/cloud-sync-overnight. drizzle/, supabase/migrations/, generated integration, .env, runtime/start/server, package.json không đổi so với base trong kiểm tra cuối. Không commit/push/merge/deploy. Cần duyệt và staging trước mọi thay đổi Production.
