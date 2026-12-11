# Checklist duyệt, áp dụng và hoàn tác — SQL ca qua đêm

**Trạng thái: CHỈ CHUẨN BỊ. Chưa được duyệt áp dụng Production. Lần rà soát này chỉ cập nhật tài liệu, không xin duyệt hoặc thực hiện áp dụng.**

Phạm vi: chỉ validator `public.validate_financial_snapshot(jsonb)` để hỗ trợ ca dưới 24 giờ qua nửa đêm. Không tự sửa snapshot, revision, quyền/RLS hoặc dữ liệu tài chính. SQL đề xuất: `overnight-validation-proposal.sql`. Không chạy lại migration 0000 để áp dụng bản sửa.

## A. Điều kiện trước khi làm
- [ ] Xác định người thực hiện, người duyệt, thời gian và đúng project/database. Không suy project chỉ từ tên web.
- [ ] Xác nhận văn bản duyệt riêng: môi trường nào, hàm nào, SQL phiên bản/hash nào; duyệt test local không có nghĩa duyệt Production.
- [ ] Theo AGENTS.md, thay đổi database được quản lý qua Lovable/người quản trị được phép; tài liệu này không cho phép sửa managed migrations bằng tay. Nếu thiếu quyền/công cụ, dừng.
- [ ] Có staging tách Production, dùng dữ liệu giả. Nếu chưa có, ghi nhận thiếu và chưa chuyển sang áp dụng Production.
- [ ] Người dùng giữ các bản local/pending chưa gửi được ở từng thiết bị. Có bản xuất an toàn khi UI cho phép, lưu riêng tư và kiểm tra có thể đọc; không đăng lên Git/chat.
- [ ] Xác nhận có phương án backup/restore database phù hợp với gói backend. Nếu chưa có thì ghi rõ, không giả định có PITR.
- [ ] Không xóa cache, reset tài khoản, đổi giờ hoặc loại bỏ ca thật để né validation.

## B. Lưu bằng chứng và bản hoàn tác (chỉ đọc)
- [ ] Đọc lại định nghĩa hàm từ database NGAY TRƯỚC thay đổi, không dựa vào ảnh/SQL cũ.
- [ ] Lưu `pg_get_functiondef('public.validate_financial_snapshot(jsonb)'::regprocedure)` thành file rollback riêng có timestamp và môi trường. Kiểm tra file chứa đầy đủ một CREATE OR REPLACE FUNCTION và đúng signature, không lẫn dữ liệu người dùng.
- [ ] Lưu metadata owner, ACL/grants và các thuộc tính hàm, cùng định nghĩa write RPC để đối chiếu. Không đổi owner, grants, security mode hoặc search_path như một phần patch.
- [ ] So sánh định nghĩa hiện tại với bản nguồn của proposal. Nếu có khác biệt mới ngoài format, dừng và review lại; không chép đè validator mới bằng proposal cũ.
- [ ] Ghi hash SHA-256 của SQL đề xuất và rollback, lưu biên bản; không ghi token/secret.
- [ ] Xác minh proposal/rollback chỉ có transaction wrapper và `CREATE OR REPLACE FUNCTION public.validate_financial_snapshot(jsonb) RETURNS void`; không `DROP`, `ALTER OWNER`, `GRANT/REVOKE`, thay RPC, bảng, policy, trigger hoặc DML financial rows. Proposal chỉ thêm rollover khi duration âm và sửa thông báo lỗi; rollback phục hồi đúng validator trước thay đổi.
- [ ] **Chưa có file rollback lấy từ catalog sát thời điểm triển khai.** Migration gốc không tự trở thành rollback Production; phải lưu definition/metadata thật trước khi áp dụng. Chưa thể xác nhận rollback khớp live hiện tại.
- [ ] Bảo toàn signature, return type, language, `SECURITY INVOKER/DEFINER`, `search_path`, volatility, strict/null-call behavior, leakproof, parallel safety và function-level settings (kể cả timezone nếu có); so sánh cả cost/rows/support khi áp dụng. Không dựa vào thuộc tính mặc định của CREATE OR REPLACE để kết luận mọi thuộc tính được giữ.
- [ ] `CREATE OR REPLACE` giữ owner/ACL khi thay đúng hàm hiện hữu, nhưng vẫn phải kiểm tra trước/sau; pg_get_functiondef không bao gồm đầy đủ owner/grants. Nếu hàm không tồn tại hoặc signature khác, dừng: không vô tình tạo hàm mới với quyền mặc định.
- [ ] Giữ validator theo security mode đã xác nhận (definition người dùng cung cấp hiện không có SECURITY DEFINER); write RPC vẫn SECURITY DEFINER, search_path rỗng, lấy caller từ auth.uid() và kiểm tra revision. Không chuyển validator thành SECURITY DEFINER để vượt lỗi quyền.

Truy vấn định nghĩa (chỉ đọc, người có quyền thực hiện):
```sql
SELECT pg_get_functiondef('public.validate_financial_snapshot(jsonb)'::regprocedure);
```

Metadata (chỉ đọc):
```sql
SELECT p.oid::regprocedure AS signature,
       pg_get_userbyid(p.proowner) AS owner,
       p.proacl, p.prosecdef, p.provolatile, p.proconfig,
       l.lanname AS language, p.proisstrict, p.proleakproof,
       p.proparallel, p.procost, p.prorows, p.prosupport,
       pg_get_function_result(p.oid) AS result_type
FROM pg_proc AS p
JOIN pg_language AS l ON l.oid = p.prolang
WHERE p.oid = 'public.validate_financial_snapshot(jsonb)'::regprocedure;
```

## C. Kiểm thử staging bắt buộc
- [ ] Áp dụng proposal trong staging theo quy trình quản lý database, không Production; chỉ thay validator và giữ migration lịch sử.
- [ ] Ca ban ngày 08:00–17:00 nghỉ60: nhận.
- [ ] Ca qua đêm 22:00–02:00 nghỉ30: nhận, duration240.
- [ ] Ca 19:00–00:00 nghỉ0: nhận, duration300.
- [ ] Ca 23:59–00:00 nghỉ0: nhận; nghỉ1: từ chối.
- [ ] Start=end: từ chối (không diễn giải thành24h).
- [ ] Break âm/lẻ/bằng hoặc lớn hơn duration: từ chối.
- [ ] Snapshot giả có nhiều ca hợp lệ: nhận; một ca sai hoặc ID trùng: từ chối cả snapshot.
- [ ] Gọi RPC bằng tài khoản test thật: lần đầu revision0→1; lần tiếp tăng1; PT422 không thay payload/revision.
- [ ] Hai phiên test cùng revision: chỉ một ghi thành công, phiên còn lại PT409. Không dùng hai ghi tuần tự để tuyên bố đã kiểm thử concurrency thật.
- [ ] Hai tài khoản staging không đọc/ghi chéo; direct write không bypass RPC. Kiểm tra PostgREST/JWT thực tế, không chỉ auth fixtures.
- [ ] Frontend staging giữ pending khi PT422/PT409/lỗi mạng; không báo đã lưu giả. Thử offline→online, reload và lost response, ghi rõ hạn chế chưa được sửa.
- [ ] Đánh giá segments/source Google riêng: patch này không tự bổ sung mọi validation còn thiếu của server.

Bằng chứng hiện có: PGlite0.6.1 in-memory24/24 pass; frontend249 tests/typecheck/safe build pass. **Không thay thế checklist staging này.**

## C1. Timezone và ngày ghi nhận ca qua đêm
- [ ] Xác nhận quy ước: `date` là ngày BẮT ĐẦU ca theo ngày lịch nghiệp vụ; `start/end` là giờ địa phương HH:mm, không phải UTC timestamp. Ví dụ date=2026-11-26,start22:00,end02:00 nghĩa là kết thúc27/11; snapshot vẫn giữ date26/11, không tự đổi thành ngày kết thúc.
- [ ] Ca26/11 19:00→00:00 kết thúc đúng đầu27/11; ca31/12→01/01 và ngày cuối tháng/nhuận giữ đúng ngày bắt đầu, không tạo ca thứ hai hoặc tự chia thu nhập sang ngày khác.
- [ ] Kiểm tra hiển thị/lịch/thu nhập/báo cáo theo quy ước ngày bắt đầu hiện có; nếu muốn phân bổ giờ theo từng ngày đó là yêu cầu riêng, không nằm trong patch validator.
- [ ] Đối chiếu frontend/SQL về duration theo phút địa phương, bỏ qua timezone của session khi trừ HH:mm; không dùng timestamp cast để vô tình dịch ngày. Date.UTC trong shiftTime chỉ là trục so sánh lịch, không chứng minh giờ nhập là UTC.
- [ ] Google import hiện chuyển event timestamp về Asia/Ho_Chi_Minh và giữ ngày bắt đầu tại Việt Nam (googleEventMapping.ts:28–43,69–85). Kiểm thử cùng instant có offset khác nhau và event sát00:00; không lấy ngày UTC/toISOString().slice(0,10) thay ngày nghiệp vụ.
- [ ] Thử browser timezone Asia/Ho_Chi_Minh, UTC và một múi giờ phía tây UTC; date-only đã lưu phải giữ nguyên. Thử database session timezone UTC và Asia/Ho_Chi_Minh: kết quả duration/validation phải giống nhau.
- [ ] createdAt/updatedAt là thời điểm, không phải ngày ca; không sửa chúng để chữa overnight. Vẫn giữ định dạng timestamp theo validator hiện có.
- [ ] Mô hình ca dưới24h và múi giờ nghiệp vụ Việt Nam không biểu diễn DST hoặc ca nhiều ngày tùy ý. Không hứa hỗ trợ mọi timezone/DST; nếu dữ liệu thực có endDate/timezone bổ sung thì đánh giá riêng trước khi áp dụng.

## C2. Tương thích frontend/backend và snapshot thực tế
- [ ] Ghi rõ bộ phiên bản dùng cùng nhau: URL/deploy ID/frontend asset hashes, commit phục hồi, hash live validator/proposal, snapshot version2/wallet version4 và RPC envelope/revision. Commit main9890ba54 thiếu frontend Cloud Sync, không dùng nó như bằng chứng frontend Production hiện tại.
- [ ] Gửi cùng fixture qua parser frontend, backup serializer, transport và SQL staging; kết quả accept/reject, duration và break thống nhất. Không chỉ test công thức độc lập hoặc JSON trống.
- [ ] Giữ JSON date yyyy-MM-dd và clock HH:mm; UI dd/MM/yyyy không được gửi trực tiếp vào RPC. Không đổi schema/API, source IDs hoặc dấu vết Google để né lỗi.
- [ ] Kiểm tra inbound cloud snapshot chứa overnight/segments có hydrate được trên frontend mới; không ghi đè/đưa bản repo cũ lên vì parser cũ sẽ từ chối. Review các segment/source checks còn thiếu riêng, không mở rộng âm thầm patch SQL.
- [ ] Snapshot thực tế bị lỗi CHƯA được đọc trong cuộc điều tra. Chỉ khi người dùng cho phép mới lấy bản pending đúng request trên đúng thiết bị/origin; không yêu cầu toàn bộ lịch sử tài chính nếu không cần.
- [ ] Trước hết dùng phép thống kê chỉ đọc tại máy người dùng: số ca, ca có end<start/end=start, break sai và version; kết quả phải cho biết đã kiểm tra toàn bộ shifts hay chỉ mẫu. Không tự upload snapshot lên chat/Git/dịch vụ bên ngoài.
- [ ] Nếu cần dữ liệu để tái hiện, tạo bản khử định danh/synthetic giữ date/start/end/break/segments và cấu trúc liên kết cần thiết, thay tên/ID/số tiền phù hợp. Ghi hash bản gốc riêng tư để đối chiếu nếu được phép; không sửa bản gốc hoặc chụp token/Authorization headers.
- [ ] Chứng minh chính xác ca/điều kiện gây PT422 trước khi tuyên bố mọi lỗi snapshot đã được giải quyết. Một ca khác không hợp lệ vẫn phải chặn toàn snapshot. Không suy tất cả ca qua đêm là nguyên nhân duy nhất từ error detail.
- [ ] So sánh bản local/pending và cloud ở cùng revision có sự đồng ý, không merge/restore/reset tự động. Bảo toàn receipt links, deletedShiftIds, tổng nghỉ, segment pay và source metadata; sau đồng bộ không thêm ca trùng hoặc đổi ngày/số tiền.

## D. Cửa duyệt Production (tham khảo, chưa kích hoạt ở lần rà soát này)
- [ ] Tổng hợp staging result, diff SQL, rollback đã kiểm tra và rủi ro còn lại.
- [ ] Người dùng/quản trị duyệt riêng việc thay validator Production. Chưa duyệt frontend deploy/merge/push nếu không ghi rõ.
- [ ] Chọn cửa sổ ít hoạt động, thông báo người dùng tạm tránh thao tác lưu trong thời điểm thay đổi. Không hứa có maintenance lock tự động.
- [ ] Đọc lại live function lần cuối; dừng nếu drift.
- [ ] Chỉ chạy đúng proposal đã review qua công cụ được phép; nó có BEGIN/COMMIT sẵn. Không chạy migration tạo bảng/role, test fixture hoặc runner local trên Production.
- [ ] Không đưa thông tin login, secret hoặc snapshot thật vào log chia sẻ.

## E. Xác minh sau áp dụng
- [ ] Đọc lại định nghĩa hàm, đối chiếu công thức: duration<0 cộng1440, duration=0 vẫn từ chối; break<duration.
- [ ] Owner/grants/security/search_path không đổi. Write RPC/CAS/RLS không đổi.
- [ ] Trước hết kiểm tra validator bằng fixture giả nếu người quản trị cho phép. Không gọi write RPC bằng tài khoản thật chỉ để smoke-test nếu chưa được cho phép ghi dữ liệu test.
- [ ] Người dùng tự xác nhận cho đồng bộ pending thật. **Sửa hàm có thể khiến request đang pending/retry của browser bắt đầu thành công**, dù script DDL không trực tiếp cập nhật snapshot; cần thông báo và có bản phục hồi trước.
- [ ] Phiên frontend đang dừng do PT422 có thể cần reload hoặc thao tác retry đã review sau backend fix. Không xóa cache/pending. Không sửa payload để ép gửi.
- [ ] Đối chiếu trạng thái đã lưu, revision và dữ liệu giữa các thiết bị bằng thao tác được người dùng chấp thuận; không chỉ nhìn HTTP200.
- [ ] Theo dõi lỗi trong khoảng thời gian được thống nhất. Ghi kết quả thật, không tự nói mọi thiết bị đã đồng bộ.

## F. Khi nào dừng/hoàn tác
Dừng nếu SQL không khớp bản duyệt, mất quyền, xuất hiện lỗi mới hoặc ca hợp lệ bị chặn ngoài dự kiến. Nếu chưa COMMIT và có lỗi thì ROLLBACK transaction; không tiếp tục thử tùy tiện.

Sau COMMIT:
- [ ] Dừng hoặc thông báo các thao tác tự đồng bộ theo khả năng quản trị, không tự reset ứng dụng/dữ liệu.
- [ ] Xin duyệt hoàn tác về đúng validator đã lưu ở B, xác minh không có thay đổi hợp lệ mới cần giữ. Không chạy lại migration0000 hoặc DROP FUNCTION.
- [ ] Chạy CREATE OR REPLACE FUNCTION từ bản rollback chính xác trong transaction theo công cụ được phép; không đổi bảng hoặc financial rows.
- [ ] Đọc lại định nghĩa và metadata để xác nhận hoàn tác; kiểm tra RPC/revision vẫn nguyên trạng.
- [ ] **Rollback hàm không hoàn tác các snapshot đã được ghi sau khi patch được áp dụng.** Nếu đã có ca qua đêm được lưu, validator cũ sẽ chặn các lần gửi sau đó; phải đánh giá riêng trước rollback.
- [ ] Không khôi phục toàn bộ database, giảm revision, xóa hoặc đổi ca tự động. Bất kỳ phục hồi dữ liệu nào cần kế hoạch/duyệt riêng vì có thể ghi đè thay đổi hợp lệ từ thiết bị khác.

## F1. Đánh giá phạm vi proposal/rollback ở lần review tài liệu
- Proposal hiện tại: chỉ transaction BEGIN/COMMIT bao một CREATE OR REPLACE validator, không DML, không thay write RPC/RLS/grants; diff thân hàm với migration chỉ rollover duration âm, chú thích và error detail. Đây là bằng chứng từ file đã review, không phải đã kiểm tra live drift lần cuối.
- Rollback: mới có quy trình lưu definition, CHƯA có artifact rollback từ database trước áp dụng. Vì vậy chưa đánh dấu rollback đã sẵn sàng/chạy thử. Khi tạo phải bảo toàn metadata ở B, kiểm thử round-trip apply→rollback trên staging và so sánh function/ACL/owner; ghi rõ validator cũ lại từ chối overnight.
- Proposal dùng các thuộc tính hàm mặc định có thể không giữ một thuộc tính live mới được thêm. Nếu metadata live khác baseline thì phải chuẩn bị lại SQL sau review riêng; không coi việc chỉ thay một function là đủ để bảo đảm toàn bộ security attributes.

## F2. Bằng chứng đã có và còn thiếu
| Nội dung | Đã có | Còn thiếu |
|---|---|---|
| Frontend Production |52/52 JS/CSS đã khớp hash build local ở điều tra trước; code overnight/Google đã đọc|Commit lịch sử của build; kiểm tra deploy hiện tại và staging callback/live sync|
| SQL nguồn |Migration và definition hai hàm do người dùng cung cấp khớp điều kiện lỗi|Catalog/metadata/grants/owner/timezone live sát thời điểm áp dụng, không suy từ migration journal|
| Logic SQL |PGlite0.6.1,24/24 synthetic tests; tái hiện PT422 và kiểm tra overnight/CAS/grants cơ bản|Supabase staging/PostgREST/JWT, concurrent sessions và timezone matrix thật|
| Frontend test |249 unit/integration mocked tests,typecheck,safe build pass ở lượt đã báo|Multi-device/offline/lost-ack end-to-end; phân biệt status UI với payload đã commit thật|
| Ngày/timezone |Code quy ước date bắt đầu, clock local, Google về Asia/Ho_Chi_Minh|Boundary end-month/year/leap và browser/database timezone matrix chưa chạy|
| Snapshot thật |Chỉ có thông báo lỗi; đã chứng minh mismatch tổng quát|Payload bị từ chối và ca gây lỗi cụ thể chưa được đọc/khử định danh/đối chiếu|
| Rollback |Đã mô tả quy trình, không reset data|File definition+metadata được lưu trước áp dụng, hash và test hoàn tác staging|

Không đánh dấu các mục thiếu là đã đạt; lần này không chạy thêm SQL/test hoặc truy cập Production.

## G. Biên bản cần điền
- Môi trường/project: …
- Người duyệt/người thực hiện: …
- SQL proposal hash / rollback hash: …
- Live definition trước thay đổi khớp: có/không …
- Staging: đạt/chưa đạt, bằng chứng …
- Thời điểm áp dụng / kết quả: …
- Kiểm tra sau áp dụng / còn thiếu: …
- Có request pending nào đã ghi thành công: …
- Quyết định giữ/hoàn tác và phạm vi cho phép: …

**Việc tạo checklist này không thực hiện bất cứ bước áp dụng nào.**
