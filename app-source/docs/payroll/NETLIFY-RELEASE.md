# Đưa bản cập nhật Ví Mây lên Netlify

## Trạng thái kiểm tra 2026-12-17
- Chạy lại full suite: 296 tests đạt, TypeScript đạt, safe build đạt.
- Thêm build:drop, build SPA tĩnh với cấu hình public giả: đạt, có `.output/public/index.html` và assets. Không coi đây là kiểm thử đăng nhập/cloud production.
- Không commit/PR/push: môi trường chưa có gh CLI và git author identity được cấu hình. Không tự đặt danh tính, lấy token hay push thẳng main.
- Nguồn Preview chứa Lịch rảnh, nhận tất cả theo từng ca và đối soát nháp. Chốt tổng/historical expected+actual bất biến chưa có backend, UI vẫn khóa rõ ràng.

## Chuẩn bị nguồn trên GitHub
Repository https://github.com/pttbau/v-m-y4, main hiện tại đã có app-source (a6fd506 tại lúc kiểm tra). Subtree app-source baseline trùng branch b57361f dùng để xây preview trước các thay đổi này. Root main mới có netlify.toml dùng npm run build:netlify, publish dist; build:netlify là preset server Netlify, KHÔNG đồng nghĩa thư mục dist đủ để Drop.

Gói vimay-source-updates.tar.gz chỉ chứa các file cập nhật theo đường dẫn tương đối bên trong app-source (không có .env, .local, node_modules, .git, artifacts). Giải nén khi thư mục hiện tại là app-source của clone mới, giữ các file gốc; xem git diff trước commit. Dùng `tar -xzf PATH-TO/vimay-source-updates.tar.gz` trong app-source. Gói này không chứa toàn bộ baseline; phải có clone repo trước. Không thay AGENTS, drizzle hoặc supabase. Branch/commit của bạn nên chỉ gồm cập nhật frontend và hướng dẫn/build config. Không upload ZIP nguồn vào Netlify Drop.

## Build tĩnh để Drop
Mở PowerShell trong app-source đã cập nhật:

```powershell
npm install --ignore-scripts --package-lock=false --legacy-peer-deps --no-audit --no-fund
```

Lưu ý: npm ci ở nguồn hiện thất bại vì lockfile không đồng bộ. Lệnh trên không sửa lockfile nhưng resolve theo semver, chưa là reproducible ci; không đổi pinned TanStack versions. Máy build cần Node22 tương thích Vite, npm trong PATH. Nếu native dependency yêu cầu postinstall và báo lỗi thì dừng xử lý chính xác lỗi, không chạy lifecycle script không kiểm tra.

Cấu hình hai biến PUBLIC bằng thông tin đã xác minh từ đúng backend production trong dashboard. Giá trị dưới đây là placeholder, phải thay trên máy bạn; không gửi .env, token, mật khẩu, secret hoặc service-role qua chat:

```powershell
$env:VITE_SUPABASE_URL = 'https://YOUR-PRODUCTION-PROJECT.supabase.co'
```

```powershell
$env:VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_YOUR_PUBLIC_KEY'
```

```powershell
npm test
```

```powershell
npx tsc --noEmit
```

```powershell
npm run build:drop
```

Build thành công tạo **.output/public**, không phải dist/build. Thư mục này phải có index.html, assets/, _redirects. public/_redirects khai báo SPA fallback `/* /index.html 200` cho reload sâu /lich-lam và /doi-soat-luong. Build config không đọc .env, không gọi migration/deploy và không dùng key staging cũ trong repository.

```powershell
Compress-Archive -Path .output/public/* -DestinationPath vimay-netlify-drop.zip -Force
```

Chỉ tạo ZIP khi file cùng tên không chứa bản cần giữ; nếu đã có hãy đổi tên để tránh ghi đè. Có thể dùng thẳng folder .output/public thay ZIP.

## Deploy đúng site
1. Sao lưu dữ liệu quan trọng bằng chức năng backup trước release; ghi lại deploy production cũ để rollback.
2. Netlify dashboard → chọn site **vimays.netlify.app** → Deploys → upload deploy thủ công (vùng drag/drop). Tải folder .output/public hoặc ZIP chứa index.html ở cấp đầu; không tạo site mới qua trang Drop chung nếu muốn giữ domain.
3. Nếu Netlify project/site bị pause toàn bộ vì credits hoặc chính sách, manual deploy cũng có thể bị chặn. Phải resume/khắc phục giới hạn trong dashboard; Drop không vượt được việc pause site.
4. Sau deploy kiểm tra trang chủ, reload /lich-lam và /doi-soat-luong, account login/callback, read snapshot, ví, backup. Dùng tài khoản test đã được phép; không thử nhận tiền trên dữ liệu thật chỉ để kiểm UI.
5. Không chạy SQL. Nếu auth hoặc snapshot lỗi, rollback deploy cũ trong dashboard; không reset dữ liệu để ép hoạt động.

## Auto deploy (khác Drop)
Main hiện có root netlify.toml: base app-source, build npm run build:netlify, publish dist. Preset Nitro tạo server artifacts và có thể cần Netlify function deployment/build integration; đừng chỉ đổi publish rồi bỏ server functions. Phương án Drop được kiểm tra ở đây là build:drop SPA + .output/public. Chưa xác minh Netlify auto-deploy/full production build do chưa có cấu hình production được xác nhận.

## Giới hạn
Bản `.output/public` trong máy hiện tại đã build bằng URL .invalid, không upload nó lên production. Hãy build lại với cặp public URL/key production đã xác minh. Chưa kiểm thử live Supabase, RLS, transaction payroll, OAuth production hoặc deploy online. Không có backend payroll chính thức được thêm.
