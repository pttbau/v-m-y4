# Link Preview riêng — staging, không website chính

Chỉ upload gói ViMay-STAGING-Preview-v2.zip vào một site Netlify MỚI, ví dụ vimay-staging-review nếu tên còn trống. Không chọn project/site vimay.netlify.app, không upload New deploy vào Production, không thay DNS/custom domain.

Netlify Dashboard → Add new project/site → Deploy manually (hoặc Netlify Drop khi đăng nhập) → giải nén ZIP → kéo thư mục chứa index.html và assets trực tiếp. Chờ link HTTPS *.netlify.app rồi gửi link thật để kiểm tra. Chưa có link công khai cho đến khi upload thành công.

Artifact đã build bằng staging URL dpmhsfctqkllyplrdiad.supabase.co, không file nguồn/localStorage/env/private config. Publishable key là cấu hình browser công khai; không có quyền admin. Noindex/robots không phải password protection; chỉ dùng dữ liệu giả, giới hạn truy cập site nếu tài khoản hỗ trợ, không import dữ liệu thật.

Sau có URL Preview: chỉ staging Auth → URL Configuration thêm đúng origin/ vào Redirect URLs; không thay Site URL/allowlist Production. Google callback giữ callback staging dpmhs.../auth/v1/callback. Chưa bật Calendar cho lịch thật; app login và Calendar độc lập.

Dữ liệu thử chưa được xóa: chưa xác định tài khoản cần xóa. Không xóa bảng/tài khoản/snapshot khi deploy. Chỉ cấp link web không tự migrate dữ liệu local; đăng nhập test để đọc snapshot staging đã tạo.

Thanh Netlify Toolbar nếu được dashboard tự chèn thì quản lý trên site Preview theo tính năng tài khoản; gói này không thêm logo/footer Netlify. Không hứa bỏ được mọi dấu toolbar nếu chưa xem UI/runtime host.

Không push/commit/merge hoặc deploy Production ở bước đóng gói. Backend Production overnight fix chưa áp dụng; Preview là môi trường tách biệt.
