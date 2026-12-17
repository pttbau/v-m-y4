# Preview local nối staging — chưa bật khi thiếu cấu hình

Đích cố định: https://dpmhsfctqkllyplrdiad.supabase.co. Port mới5180, origin http://127.0.0.1:5180/, không chia localStorage với app5174/5178/Netlify. Không sửa vite.config.ts hoặc generated Supabase client. envDefine:false/envDir:false không nạp .env; URL hardcoded staging, không fallback Production.

## Người dùng cấp cấu hình trên máy, KHÔNG gửi key vào chat
1. Supabase Dashboard đúng project dpmhsfctqkllyplrdiad → Settings → API Keys (hoặc Connect) → Publishable key.
2. Trong thư mục repository, tạo file `staging-public-config.local` bằng Notepad. File chỉ chứa publishable key staging dạng `sb_publishable_...`, một dòng. Không đặt tên .env; không dùng secret/service-role/legacy JWT. File *.local đã được gitignore; Claude không cần mở nội dung.
3. Không gửi ảnh/key hoặc nội dung file vào chat. Publishable key là public browser config, không cấp quyền admin, nhưng vẫn không cần đưa vào transcript/source. Kiểm tra đúng project khi sao chép; prefix không chứng minh key thuộc project nào.
4. Báo đã lưu file; khi đó mới khởi động preview `Vi May staging preview` qua preview tool. Config fail-closed nếu thiếu/sai loại key; không thay bằng key Production.

## Đăng nhập staging
Chỉ khi được duyệt cấu hình staging: bật provider Google của staging và allowlist http://127.0.0.1:5180/; lấy callback của staging trực tiếp từ dashboard, không tái sử dụng callback Production tlqbvckkwfecxonofbot. Không hướng web online đang dùng sang staging. Secret Google nhập dashboard staging, không chat/source.

Chưa có Google provider thì chưa test đăng nhập thật. Không tạo tài khoản/token giả trong app để báo thành công. Cấu hình singleton repo dùng Auth theo tích hợp hiện tại; cần xác minh callback thực tế.

## Thử dữ liệu giả khi preview hoạt động
- Mở riêng origin5180, chỉ tài khoản test và dữ liệu giả, không import JSON tài chính thật. Origin mới không đồng nghĩa được bảo đảm không có dữ liệu: kiểm tra trước chọn migration.
- Xem request host là dpmhsfctqkllyplrdiad.supabase.co trong Network (không chụp Authorization/token).
- Không bấm Kết nối Calendar để lấy lịch thật; không dùng dữ liệu lịch tài chính thật trong staging.
- Hai browser profile/tài khoản test để kiểm tra RLS; cùng tài khoản ở hai thiết bị/phiên để kiểm tra revision conflict. Web Locks có thể chặn2tab cùng origin/browser nên dùng2profile khi cần.
- Theo dõi pending/offline/reload/lost ack; ghi rõ các hạn chế recovery sẵn có, không coi SQL simulation là E2E.

## Trạng thái chuẩn bị
Đã tạo config/launch chỉ local; chưa có file public config được người dùng cung cấp nên chưa khởi động preview staging, chưa kết nối hoặc ghi Supabase. Không commit/push/deploy/SQL Production.
