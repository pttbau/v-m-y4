# Overnight validator + rollback — kết quả cập nhật 03/12/2026

## Thay đổi trong lượt này
- Giữ nguyên SQL fix trong overnight-validation-proposal.sql: duration<0 cộng1440, duration=0 invalid, break integer>=0 và <duration. Không xử lý timestamp hoặc sửa date.
- Thêm overnight-validation-rollback.sql: khôi phục validator gốc từ main9890ba54; chỉ CREATE OR REPLACE validator trong transaction. Đây là baseline rollback cho review/local test, KHÔNG là bản catalog backup sát thời điểm triển khai, chưa được áp dụng Production.
- Mở rộng test-sql-isolated.mjs: thuộc tính bảo mật/definition write RPC, date boundary và timezone, apply→rollback round-trip.

## Kết quả thực chạy
31/31 PASS, exit0, PGlite0.6.1 in-memory. Bao gồm24 trường hợp cũ và7 kiểm tra bổ sung:
- Proposal giữ owner/ACL/security/volatility/strict/leakproof/parallel/settings của validator baseline và nguyên definition write RPC.
- Ba timezone UTC,Asia/Ho_Chi_Minh,America/Los_Angeles: snapshot chứa ca22→02 ngày31/12,30/11,29/02/2024 được lưu nguyên date bắt đầu, clocks và payload. Không tự đổi ngày kết thúc.
- Rollback khôi phục đúng pg_get_functiondef baseline và metadata, không đổi write RPC.
- Rollback không đổi snapshot/revision đã ghi trong database thử.
- Sau rollback, ca ban ngày hợp lệ, ca qua đêm lại PT422 (rủi ro cần hiểu trước rollback).

Ma trận cũ vẫn pass:ca thường/qua đêm/00:00/1phút;start=end;break âm/lẻ/bằng/lớn hơn duration;mixed snapshot/duplicate IDs;PT422 không ghi;PT409 và revision tăng;synthetic2users/RLS/direct INSERT/auth guards.

## Phạm vi và giới hạn
Không có Supabase staging riêng hoặc JWT/PostgREST/multi-session concurrent thật. Auth dùng fixture giả. Không chạy migration hoặc SQL trên backend mạng;không đọc .env;không sửa managed migration directories,main hoặc dữ liệu thật;không commit/push/merge/deploy.
Timezone test là database session trong PostgreSQL nhúng, chưa browser/timezone end-to-end. Không chạy lại frontend test/build vì lượt này chỉ đổi SQL test/docs;249 tests/typecheck/safe build trước đó là kết quả lịch sử.

## Trước áp dụng
Cần staging được xác minh và kiểm thử quyền/concurrency qua Supabase thật. Lưu definition+metadata live mới để tạo rollback chuẩn; không dùng baseline rollback mà chưa đối chiếu drift. Thay đổi database qua quy trình Lovable-managed theo AGENTS. Rollback hàm không rollback financial data. Production hiện vẫn chưa được áp dụng fix.
