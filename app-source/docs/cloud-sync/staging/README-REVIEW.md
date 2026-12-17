# Gói chuẩn bị Supabase staging — CHƯA CHẠY

## Đích đã nhận diện
- Project staging do người dùng cung cấp: dpmhsfctqkllyplrdiad, URL https://dpmhsfctqkllyplrdiad.supabase.co.
- Người dùng xác nhận mới tạo, không dữ liệu thật. Ảnh SQL Editor có đúng ref, PostgreSQL17.12, role postgres, timezoneUTC; snapshot table và3 RPC đềuNULL.
- Backend app thật: tlqbvckkwfecxonofbot. Không chạy các file này ở backend đó.
- Nhãn main/PRODUCTION trong dashboard staging là branch chính của project mới, không xác nhận đây là app Production.
- Chưa có kết nối database được cấp cho Claude; không cần gửi password/key/token.

## Nội dung để review
1. 01-bootstrap-staging-REVIEW.sql: tạo bảng snapshot, helper validator (đã có overnight fix), read/write RPC, RLS và quyền. Có transaction và dừng nếu snapshot objects đã tồn tại. Không tạo Auth user, không chèn snapshot và không có reset/drop/delete dữ liệu.
2. 02-check-schema-READONLY.sql: truy vấn catalog/schema/policies/grants/function definitions, không sửa dữ liệu. Lưu ý definition và grants là bằng chứng cần kiểm tra, chưa có kết quả thật.
3. 03-fixtures-SYNTHETIC.json: snapshot giả cùng ca trong ngày/qua đêm/00:00, các variant invalid, matrix timezone và kế hoạch hai user. File JSON bao fixture+metadata; payload RPC chỉ dùng trường snapshot, không gửi cả wrapper.

Bootstrap dùng migration đã review làm nền, thay riêng thân validator bằng proposal. Bổ sung REVOKE quyền bảng từ PUBLIC/anon/authenticated trước GRANT SELECT authenticated vì Supabase project mới có thể có default privileges; chỉ tác động bảng mới do script tạo. Không đổi default privileges toàn schema. service_role nhận quyền theo migration gốc; không đưa key đó cho browser. Cần review security metadata sau khi tạo.

## CHƯA cấp phép thực thi
Việc tạo gói này không phải đồng ý chạy SQL. Không nhấn Run hoặc copy bootstrap vào project thật. Dừng để review nội dung và xin duyệt rõ phạm vi staging bootstrap trước khi thực hiện.

Sau khi người dùng duyệt riêng, người có quyền SQL Editor sẽ:
- Kiểm tra URL dashboard project chính xác bằng mắt; database name postgres không chứng minh project ID.
- Chạy lại preflight chỉ đọc đã dùng để đảm bảo snapshot objects còn trống. Nếu khác, dừng.
- Có thể xác nhận phiên bằng câu lệnh sau TRONG CÙNG SQL Editor batch với bootstrap, chỉ sau khi đã kiểm tra đúng URL và được duyệt:
  SET vimay.staging_confirmation = 'dpmhsfctqkllyplrdiad';
- Chạy toàn bộ01 bằng một batch. Guard là xác nhận thủ công, KHÔNG phải cơ chế tự nhận diện Supabase project; ai đặt sai setting trên Production vẫn có thể vượt guard. Không chạy nếu không chắc môi trường.
- Chạy02 và trả kết quả cấu trúc/security, không gửi secret hoặc dữ liệu người dùng.

Lúc đó mới chuẩn bị/duyệt bước chạy fixture validator và RPC. Không dùng auth fixture mock của PGlite thay Supabase JWT. SQL Editor postgres có quyền cao nên việc admin gọi thành công không chứng minh user authenticated có quyền đúng. Hai user Auth test phải được tạo và đăng nhập riêng ở staging với sự đồng ý; không dùng tài khoản/ngữ cảnh Production. Chưa đổi callback/provider/web Production.

## Rủi ro/giới hạn
- Gói mới chỉ được chuẩn bị và kiểm tra nội dung tĩnh, CHƯA chạy ở staging hoặc PGlite trong lượt này.
- Kết quả31/31 PGlite trước đó là của baseline migration+proposal, KHÔNG tự động là kết quả của gói bootstrap mới có guard/grants bổ sung.
- Chưa xác minh default privileges/owner/extensions/API exposure live staging ngoài preflight ảnh.
- Chưa có hai tài khoản, JWT/PostgREST/RLS thực tế, concurrency/network/timezone staging test.
- Bootstrap tạo objects trong staging là thay đổi schema: cần quyền/duyệt riêng; không phải lệnh chỉ đọc.
- Nếu chạy lỗi trong transaction: không thử DROP/reset để chạy lại. Gửi thông báo lỗi không kèm secrets và kiểm tra trạng thái rollback trước.
- Giữ nguyên main/managed migrations; không commit/push/deploy hoặc sửa frontend trong bước này.
