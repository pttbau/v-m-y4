# Multi-tab local/staging patch

## Phạm vi
Bỏ lifetime vi-may-account-tab lock. AccountSyncCoordinator dùng account-sync lock cho từng open/choose/flush, data-write lock chỉ phase đọc/ghi đồng bộ, không giữ data lock khi network. CloudAccountProvider dùng coordinator và nghe storage events. appBackup thêm sync helper không khóa; public async API giữ nguyên.

## Safeguards
- Đọc shared cache/dirty dưới data lock, generation từ cache shared.
- Hydration đọc lại dirty trước install; pending không bị cloud cũ overwrite.
- ACK tiến base revision nhưng giữ edits/dirty mới khi network đang chờ.
- Marker PT409/PT422 shared; không tab-local refs để gửi lại sai. Không bỏ CAS backend.
- Account cancel/epoch guard; không có WebLocks thì giữ cloud fail-closed.
- Chỉ local/staging. Không SQL,Production,env/key access,commit/push/deploy.

## Kiểm tra thực hiện
Lượt cuối265 tests/33 files PASS,typecheck PASS,safe build PASS. Test harness sửa overload WebLock request để đúng API.8 test coordinator gồm2tab/shared ACK,hydrate-vs-edit,ACK-vs-edit,shared422/409,network retry/cancel,lostACK và giữ nguyên pending timestamp. Rà soát độc lập phát hiện lostACK tạo lại timestamp và stale onboarding catch; đã sửa. Safe preview5178 hiện Settings/login không lỗi console. Không tự đăng nhập tài khoản staging hoặc ghi dữ liệu người dùng.

## Giới hạn cần báo
Test hai coordinator và storage chung là mô hình2tab, không phải2browser auth thật. Cần người dùng reload tab staging5180 và mở2tab để xác minh. Database conflict recovery UI vẫn hạn chế; patch không tự merge hoặc reset dữ liệu. Account lock operation network có thể chờ request chậm; chưa có hard request cancellation/timeout contract trong transport, không khẳng định mọi lock wait hữu hạn.

Production và tab/bundle cũ chưa đổi; đóng/reload tab staging code cũ một lần để giải phóng lifetime lock cũ khi thử, không xóa localStorage.
