# Chuẩn bị cập nhật site vimay — chưa deploy

## Trạng thái
Chỉ chuẩn bị cấu hình build Production riêng, không dùng artifact staging và không deploy. Thiếu production-public-config.local nên chưa build ZIP Production. Không đọc .env,không lấy key từ bundle/web để tự cấu hình.

## Cấu hình public do người quản trị xác minh
Trong repo tạo production-public-config.local (gitignore *.local đã có), JSON gồm projectRef,url,publishableKey. Không gửi nội dung vào chat; chỉ publishable key, không secret/service-role/JWT.

Mẫu không chứa key thật:
```json
{
 "projectRef":"tlqbvckkwfecxonofbot",
 "url":"URL_PUBLIC_PRODUCTION_DA_XAC_MINH",
 "publishableKey":"sb_publishable_THAY_TREN_MAY"
}
```
URL phải là đúng gateway/key pair Production đã xác minh trong Lovable: reference Supabase tlqb... không chứng minh direct supabase.co URL dùng được với publishable key gateway. Hai origin lịch sử có trong allowlist config nhưng người quản trị vẫn phải xác nhận active pair. Không dùng staging dpmhs... hoặc key staging.

## Trước build và đưa gói cho deploy
1. Xác minh auth singleton/callback/session compatibility với app đang online. Không tự coi build pass là đủ migration auth.
2. Test/typecheck/safe build và build review Production với envDefine:false/envDir:false,không login hoặc API writes.
3. Đóng gói index/assets/root fallback cùng build version, kiểm tra ZIP paths và public config markers. Không dùng staging packager vì nó gắn noindex thử nghiệm, không lẫn source/config/localStorage.
4. Production SQL overnight chưa sửa: frontend mới vẫn có thể gửi ca qua đêm bịPT422. Cần review/duyệt backend riêng; không tự áp dụng SQL vì đã duyệt chuẩn bị frontend.
5. Duyệt update site vimay.netlify.app riêng. Không tạo mới site,không upload staging artifact; giữ deployment trước để rollback frontend nếu cần.
6. Rollback frontend không rollback cloud/local data; không xóa cache để né lỗi. Auto25k/35k chỉ ca mới;multi-tab patch cần staging E2E.

## Dữ liệu thử
Chưa xóa snapshot staging vì chưa xác định tài khoản. Không xóa dữ liệu nào trong build/deploy workflow. Production data giữ nguyên.
