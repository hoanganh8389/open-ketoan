# Nhật ký thay đổi

Mọi thay đổi đáng kể của Bizcity Core (open-ketoan) ghi ở đây. Khuôn theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/), số phiên bản theo [SemVer](https://semver.org/lang/vi/). Luật: [docs/rules/RULE-RELEASE.md](docs/rules/RULE-RELEASE.md).

Mỗi bản ghi đủ sáu mục:
- **Thêm**
- **Đổi**
- **Sửa**
- **Thay đổi định khoản**: K2 trở lên, áp cho chứng từ ghi sau khi cập nhật
- **Nâng cấp cần làm**
- **Bảo mật**

## [Chưa phát hành]

- 2027-01-02 — <!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1: cổng Store Day theo nguồn (ADR-0041) --> **Cổng ghi sổ Store Day theo nguồn bán, nguồn Open CRM khai sẵn và tắt ở mọi sổ** (K2, [ADR-0041](docs/adr/ADR-0041-giu-so-theo-nguon-ban.md)).
  - **Thêm:** Kernel giữ danh sách nguồn phải chờ đóng ngày. Chứng từ của Open CRM (`cake.order:`, `cake.receipt:`, `cake.return:`) bị từ chối khi nguồn chưa bật: 409, `details.retailSource.code = RETAIL_SOURCE_NOT_ACTIVE`, kèm lý do và cách xử lý. Sai mã, sai loại, sai nguồn thì 400. Chưa có cách bật trên giao diện hay qua API.
  - **Đổi:** `store_days` có thêm phần ngày. Phần ngày rỗng là ngày của quầy như trước.
  - **Thay đổi định khoản:** K2, cổng theo nguồn: không đổi bút toán của nguồn đang chạy (POS, Kiot, nhập tay, ứng dụng khác). Chứng từ mang mã `cake.` hoặc `sourceSystem = cake` trước đây được ghi như chứng từ thường, nay bị từ chối tới khi nguồn được bật. Chứng từ đã ghi giữ nguyên.
  - **Nâng cấp cần làm:** Migration 0283 chạy ở bước `db-migrate` như mọi lần; dòng đã có không đổi. Bản mã cũ không chạy được trên lược đồ mới: lùi mã thì lùi cả migration theo các bước ghi ở đầu tệp 0283. Sổ nào đang nhận chứng từ của Open CRM qua khoá API thì **dừng gửi trước khi nâng**.
- 2027-01-01 — <!-- [2027-01-01 10:07 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19 L-347 --> **Chuẩn bị cho lõi Open Backend 0.9.19** (chưa đổi bản ghim: vẫn 0.9.18). Ba migration lõi mới 0040, 0042, 0043 khai "chạy" trong `migrate-hooks.ts` ⇒ áp sau migration app (0040 cần bảng `module_registry` của app 0052; 0043 đổi `user_role_assignments.scope_id` và `entity_tasks.seat_scope_id` từ `bigint` sang `text`). SQL tự viết so mã phạm vi ép hai vế về `::text` (quyen-chi-nhanh, anh-huong-doi-cap, role-assignment.service), chạy được trên cả 0.9.18 lẫn 0.9.19. Migration app **0282** thay hàm trigger `bizcity_branches_assignment_guard` (so `scope_id::text = OLD.id::text`), thân hàm giống hệt 0174 trừ dòng so sánh; hàm của `org_units` đã bỏ ở 0174 nên không dựng lại.
- 2026-12-30 — <!-- [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-151 (đóng góp) --> Bán hàng: `GET /api/v1/m/pos/promo/quota` thêm tham số tuỳ chọn cho website shop local — `phone` trả lượt theo khách (hạn mức `@khach`) tra theo SĐT (khách chính như máy bán tra SĐT, mọi mã cùng SĐT), `lots=1` trả lô còn tồn ở kho mặc định của chi nhánh, hạn sớm trước (cùng kho / thứ tự Core dự phân lô). Máy bán tra SĐT trùng nhiều khách lấy mã nhỏ nhất (thứ tự cố định). Sổ kho theo chứng từ thêm nguồn tuỳ chọn `ghep-ma`. Không quyền mới (`catalog:read`), không migration, không ghi sổ; không gửi tham số mới thì kết quả như cũ.
- 2026-12-30 — <!-- [2026-12-30 08:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-150 (đóng góp) --> Mua hàng: `GET /api/v1/purchase/stock-ledger/docs` — sổ kho theo chứng từ (chi tiết MH24, quyền `mua-hang:stock-ledger-read`, chỉ số lượng): chứng từ kho lập ở kế toán của chi nhánh (phiếu nhập / xuất kho khác, kiểm kê, xuất điều chỉnh, mua / trả NCC), dòng theo kho, số lượng có dấu theo ĐVT nhỏ nhất — website shop local chép về đúng kho. Không quyền mới, không migration, không ghi sổ.
- 2026-12-30 — <!-- [2026-12-30 09:03 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 --> **Nâng lõi Open Backend 0.9.17 → 0.9.18** (thẻ v0.9.18 → `61c9c79c`, có chữ ký; `bizcity upgrade plan / apply`). Ghim đổi sang địa chỉ `open-backend` vì các gói lõi 0.9.18 trỏ nhau bằng địa chỉ đó.

### Đổi

- <!-- [2027-01-01 12:03 AM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST --> README viết lại cho chủ doanh nghiệp (tự chủ, ba dòng tầm nhìn và thư chủ, cách chọn và bắt đầu); phần chi tiết chuyển sang docs/GIOI-THIEU-CHI-TIET.md và docs/DETAILS.en.md; bỏ FAQ, bảng chỉ số, khối chiến dịch và khối liên hệ cuối.
- RLS của lõi đóng khi thiếu đơn vị (lõi 0039). Các đường chạy ngoài yêu cầu đã gắn đơn vị hoặc khai lý do phạm vi hệ thống: khoá cài đặt POS, số đo ghi sổ và sổ cái, đăng nhập và SSO, tạo đơn vị, lệnh đối chiếu, tra vị trí người lập khi xét số cấp duyệt. Không đổi định khoản, không đổi số trên sổ.
- Trợ lý AI không tự xác nhận được lệnh ghi qua MCP. Một người duyệt ở phiên đăng nhập khác bằng `POST /api/v1/mcp/approve`; **app chưa có nút duyệt trên màn hình**.

### Nâng cấp cần làm
- Ba migration lõi 0037, 0038, 0039 chạy ở bước `db-migrate` như mọi lần; 0038 và 0039 áp sau migration app 0041 (khai trong `migrate-hooks.ts`).
- **Lùi về 0.9.17:** khôi phục bản sao lưu trước nâng cấp, đặt lại múi giờ CSDL (`ALTER DATABASE <tên> SET timezone = 'Asia/Ho_Chi_Minh'`, bản sao lưu không mang theo), rồi chạy lại `db-migrate` với `APP_RUNTIME_ROLE`. Diễn tập trên dữ liệu test 201 bảng: khớp cả 201 bảng.

- 2026-12-28…29 — <!-- [2026-12-29 09:36 PM Johnny Chu - Chu Hoàng Anh] NO-LANE2 --> Lane 2 (làm thay H-Joyy theo chủ chốt). Phần cần lõi mới chạy theo phát hiện tính năng trên dist lõi đang ghim (0.9.17 chưa có ⇒ giữ hành vi cũ); nợ ghi ở [THEO-DOI › Nợ chờ phát hành lõi](docs/dac-ta-nghiep-vu/chia-viec/THEO-DOI.md#nợ-chờ-phát-hành-lõi-lane-2).

### Thêm
- BH10 Phiếu bán hàng có **Ngày chứng từ** tách khỏi **Ngày hạch toán** (NT-BH-136 Q1, chủ chốt 29/12): giá, khuyến mại, chính sách không VAT và voucher xét theo ngày chứng từ; bút toán mang ngày hạch toán. Ngày chứng từ sau ngày hạch toán bị chặn; lùi quá 30 ngày thì nhắc (#2961).
- HT12 Sửa tài khoản: ô **Ký duyệt** cạnh từng vai trò — ghi thêm lần gán ký duyệt (purpose `approve`) cùng vai, cùng nơi (BA-G3-1 phương án (a), #2934).
- Bộ lọc của tôi: chia sẻ bộ lọc cho **vị trí** (vd Kế toán tổng hợp) qua `GET /api/v1/views/share-roles`, nhãn tiếng Việt và tiếng Anh (BL-28, #2940). UAT80 đạt khi ghim lõi có open-backend #1095.
- BH31 Chốt ngày mở được bằng quyền chốt ngày (`pos:close-day`) cho Cửa hàng trưởng, không cần quyền quản trị bán lẻ (L2-02 phương án (b), #2957). Phần xem nghĩa vụ đóng ngày chờ lõi có #1176.

### Đổi
- BH10: **Nộp vào TK** chỉ hiển thị, lấy theo hình thức thanh toán (Q2); MH11: tài khoản trên dòng mua chỉ hiển thị (Q6). Sổ không đổi: phép thử sổ trước / sau giữ nguyên số dư, ngày bút toán và kỳ (#2961).
- CSS hộp thoại / ô nhập: bản chép `form-kit-bz.css` gộp vào `theme.css`, CSS dựng ra giống hệt từng byte (S047-48, #2950). `NgayInput` / `NumInput` tự dùng ô của lõi khi lõi đang ghim có open-backend #1183 (#2955).
- Bảng phân công quyền chỉ trả lần gán thao tác (`operate`) kèm mã lần gán ký duyệt; ký duyệt cấp toàn đơn vị không mở xem mọi chi nhánh (#2934).

### Sửa
- Quyền theo chi nhánh đọc cả giờ phút hiệu lực của lần gán (`valid_from_at` / `valid_until`): ghế uỷ quyền hết giờ trong ngày thì rời đúng giờ, UAT63 không còn đỏ khi chạy 22–24 giờ (YC-L1-L201-1, #2931).

### Nâng cấp cần làm
- Ghim lõi bản có open-backend #1095, #1160, #1175, #1176, #1183 (đợt phát hành chung) rồi làm các bước ở THEO-DOI › Nợ chờ phát hành lõi. Chưa ghim thì app chạy như trước. <!-- [2026-12-30 09:03 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — 0.9.18 mới có #1095 --> Lõi 0.9.18 mới có #1095; bốn PR còn lại chờ bản sau.

- 2026-12-27 — <!-- [2026-12-27 11:32 PM Johnny Chu - Chu Hoàng Anh] OBM-3 --> Tài liệu: repo lõi đổi tên thành `hoanganh8389/open-backend`; khối README sinh lại để link trỏ tên mới. Ghim lõi giữ URL cũ (vẫn chuyển hướng) tới bản phát hành kế tiếp.

- 2026-12-27 — <!-- [2026-12-27 11:10 PM Johnny Chu - Chu Hoàng Anh] OBM-1 --> Tài liệu: tên hiển thị OpenSilk → **Open Backend** (trước đây là OpenSilk) trong README và AGENTS; khối README sinh lại từ opensilk-growth. Định danh, URL ghim lõi và lịch sử không đổi.
<!-- [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: bán số lẻ theo đơn vị tính (đóng góp) -->

### Thêm
<!-- [2026-12-30 08:55 AM kiennt] NT-KHO-020 (đóng góp) -->
- **Kiểm kê và kiểm soát nội bộ** (NT-KHO-020, module `kiem-ke-ksnb`): giao nhiệm vụ kiểm kê, đếm trên điện thoại không thấy tồn sổ, đếm lần hai dòng vượt ngưỡng, chốt và gửi biên bản kiểm kê nháp sang KHO02; bảng chỉ số kiểm soát nội bộ KSNB01, xử lý cảnh báo KSNB05, cửa hàng giải trình KSNB06. Module thêm 6 quyền, cấp sẵn theo vị trí. Người đang đếm không thấy tồn sổ kể cả khi là người lập; huỷ nhiệm vụ đã đếm lệch sinh cảnh báo; biên bản KHO02 được đối chiếu trước khi nhiệm vụ Hoàn thành. KSNB01 có tab Phiếu kiểm kê để xem lại và xuất số đếm của mọi cửa hàng, lọc được theo khu vực và nhóm hàng. Migration của module: `0002_canh_bao_huy_kiem_ke.sql`.
- **Bán số lẻ theo đơn vị tính** (NT-DM-033): cột tích **Cho bán số lẻ** ở DM15 Đơn vị tính (`unit_names.allow_decimal`, migration 0273 — tích sẵn Kg, Lít, Mét, Gam và tên tương đương; nhập Excel cột "Cho bán số lẻ" Có / Không) và công tắc BH17 ⑦ **Bán số lượng lẻ (hàng cân, đong, đo)** (`bizcity.pos.feature_decimal_qty`, mặc định tắt). Bật: ĐVT có tích bán được tới 3 chữ số lẻ (0,3 Kg; 0,155 Kg), ĐVT không tích chỉ số nguyên — máy chủ từ chối dòng sai (`VALIDATION_ERROR`, `details.field = lines.unitQty`). Máy bán nhận `units[].allowDecimal` ở danh mục và `features.decimalQty` ở bootstrap; khung nhìn `bizcity_read.unit_names` thêm `allow_decimal`, `updated_at` (đổi tích là máy bán tải lại danh mục).

### Sửa
<!-- [2026-12-27 10:36 PM Johnny Chu - Chu Hoàng Anh] OBM-G5 — ghim lõi nhận cả open-backend -->
- Kiểm ghim lõi nhận cả tên repo mới (OBM-G5, chủ quyết 2026-12-27 đổi `hoanganh8389/open-silk` thành `open-backend`): `scripts/kiem-ghim-loi.mjs` và nhãn nguồn của scoreboard (`banLoiCua`) nhận URL / nhãn `open-silk` lẫn `open-backend`, cùng luật bản kê và sha256; repo khác vẫn bị từ chối. Ghim, lock, sha256 hiện có không đổi. `scripts/kiem-ghim-loi.test.mjs` gãy lúc nạp từ G0 (#2571 ghi đè tệp, mất ba hàm NT-UAR-4 mà test import) nay chạy lại: 8/8 đạt.
<!-- [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — (đóng góp) -->
- Bảo mật máy bán (SEC-08): phiên đổi từ vé máy bán chỉ làm việc ở chi nhánh ghi trong vé (`branch_code`). Trước đây phiên nhân viên cửa hàng này đọc và bán được trên chi nhánh khác. Vé quản trị (`pos:report`) và vé không ghi chi nhánh giữ như cũ.

## [0.7.0-rc.1] - 2026-12-22
<!-- [2026-12-22 01:57 PM Johnny Chu - Chu Hoàng Anh] REL-0.7.0 — bản thử đầu của 0.7.0 -->

Bản thử đầu của 0.7.0; nội dung ở mục [0.7.0] ngay dưới. Chưa dùng cho sổ thật.

## [0.7.0] - chưa phát hành
<!-- [2026-12-22 01:57 PM Johnny Chu - Chu Hoàng Anh] REL-0.7.0 — tóm tắt sáu mục; ngày gắn khi phát hành stable -->

Bản minor đầu tiên sau 0.6.1. Sáu mục dưới đây tóm tắt từ các dòng đã ghi trong CHANGELOG; chi tiết từng thay đổi ở phần "Chi tiết" phía sau. Một số việc đã vào `main` nhưng chưa ghi dòng CHANGELOG riêng.

### Thêm
- Lõi open-silk **0.9.11** (đã ký; thay 0.9.9 — 0.9.10 không phát hành): phiếu làm dở trên máy chủ (`core.draft.*`), tuỳ chọn cá nhân (`core.me.meta.*`), bộ lọc dùng chung (`core.views.shared.*`). Màn hình chưa đổi theo các khả năng này.
- Kho: KHO13 Phân tích chuyển kho và lịch chuyển kho theo cửa hàng.
- Bán hàng: khối Kết nối bot ở BH17 (khoá API cho bot đơn online).
- Nhân sự – lương: lệnh chi lương duyệt hai cấp, đổi số tài khoản nhận lương có duyệt, tạm ứng nhiều người, nộp BH theo đơn vị BHXH (NSU17), in 02-LĐTL và phiếu lương, tờ khai 05/KK-TNCN theo quý.
- Cửa nạp: loại chứng từ `payroll` (bảng lương) và 11 khoá tài khoản `payroll_*`.
- Danh mục: Hạng shop và trọng số phân bổ chi phí chung (DM21).
- Bộ kiểm: SC-UI-4, SC-UI-5; OpenSilk Lint chỉ báo ở hook trước khi đẩy.

### Đổi
- Giao diện: Mua hàng, Bán hàng, Kho, Danh mục và các module dùng chung bố cục và bảng chung (PHASE-047).
- Duyệt chính sách mua hàng (MH04) chỉ theo quyền *Duyệt*: vai riêng chỉ có `documents:write` nay bị từ chối (403).
- Nhân sự: duyệt / ghi sổ bảng lương, bảng công, đơn từ đi qua Workflow của lõi; bỏ action chi lương trực tiếp `nhan-su.chi-luong.chi` (lương chỉ chi qua lệnh chi); miễn thuế tiền làm thêm chỉ phần chênh (mặc định `premium`).
- Hệ thống tài khoản mẫu bật theo dõi nhân viên cho 334 / 3341 / 33411 (đơn vị mới).

### Sửa
- BH15: cửa hàng im lặng quá 30 ngày vẫn được báo chưa gửi (BL-08).
- Yêu cầu thanh toán (CN05) thao tác được ngay, không phải bấm Sửa trước.
- SC-MOD-1 không còn báo nhầm `@ketoan/ui-kit`, `@ketoan/ledger-port`.

### Thay đổi định khoản
- K2: loại chứng từ mới `payroll` (bảng lương); các loại chứng từ cũ không đổi.

### Nâng cấp cần làm
- Sao lưu, rồi nâng bằng `scripts/nang-len.sh v0.7.0-rc.1` (bản cài từ mã nguồn) hoặc `./nang-cap.sh` (bản cài từ gói). Migration chạy tự động: lõi 0243–0263; module nhan-su 0012–0014, phieu-ban 0005–0006, pos 0026; migration của lõi 0.9.9 (bảng `document_drafts`, `user_meta_values`, ba cột ở `user_role_assignments`); lõi 0.9.11 thêm 0034 (cột chuyển tiếp ở `entity_tasks`), hoãn cùng 0010 nên không chạy trên CSDL kế toán.
- Vai trò đã tuỳ biến: gán quyền duyệt lệnh chi lương cấp 2 cho chủ đơn vị; gán `mua-hang:chinh-sach-duyet` cho vai cần duyệt chính sách mua.
- Đơn vị tạm ứng lương qua phần mềm phải lập bảng công kỳ đó (NSU06). Muốn số dư 334 theo nhân viên thì bật "theo dõi nhân viên" cho 334x.

### Bảo mật
- Lõi 0.9.8: quên mật khẩu và tự đăng ký trả lời trước khi xử lý tài khoản xong (L-221, L-223).

### Chi tiết

- **Kế toán:** <!-- [2026-12-25 07:31 PM Johnny Chu - Chu Hoàng Anh] L1-13 — phí ngân hàng trên phiếu chuyển tiền --> phiếu chuyển tiền có `fee` (phí ngân hàng giữ lại khi tiền về, lõi 0.9.14) ghi Nợ tài khoản của khoá **Phí ngân hàng** (`bank_fee`, gợi ý 64275) / Có tài khoản tiền phía chuyển; nơi chuyển giảm đủ tiền về + phí, tiền đang chuyển về 0. Chưa đặt tài khoản phí thì phiếu có phí không ghi sổ và câu lỗi nêu tài khoản còn thiếu. Phiếu không có phí không đổi. Gỡ lỗ (b) của BL-18 / UAT43; `doi-soat-qr` gửi phí sang là bước kế tiếp của lane 3.
- **Hạ tầng:** <!-- [2026-12-25 07:31 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.14 — nâng lõi open-silk 0.9.14 --> lõi open-silk **0.9.14** (thay 0.9.13, đã ký). Thêm `cash_transfer.fee` tuỳ chọn (L1-13); không migration lõi mới, không đổi API; chỉ đổi ghim `@bizcity/*` trong `package.json` và `package-lock.json`.
- **Phân quyền:** <!-- [2026-12-24 07:15 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-D7 --> cùng Idempotency-Key mà khác ghế (`x-bizcity-seat`) là yêu cầu khác cả ở route riêng của app (tạo / sửa người dùng, đổi mật khẩu, tạo / sửa / gán vai trò qua `runCoreAction`; nạp gói mẫu): ghế sau nhận 409 `IDEMPOTENCY_CONFLICT`, không nhận lại kết quả của ghế trước.
- **Phân quyền:** <!-- [2026-12-24 10:36 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-D8 — bánh cóc khai ghế --> action ghi mới phải khai `seat: 'required'` hoặc `'optional'` (STD-ACT-11, hợp đồng action 1.7.0-draft). Bộ kiểm SC-ACT-3 cho qua 554 action ghi có sẵn (ghi nợ ở `tests/conformance/baseline.json`, hook `quyen-chi-nhanh` vẫn giữ nơi ghi của chúng) và chặn action ghi mới không khai ghế.
- **Phân quyền:** <!-- [2026-12-24 04:25 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — một ghế cho mỗi lần ghi --> lệnh ghi mang header `x-bizcity-seat` chỉ dùng quyền của ghế đó và chỉ ghi được ở chi nhánh của ghế (`WS-OUT-OF-SCOPE`); ghế của người khác, bị thu hồi, chưa tới ngày bị từ chối bằng mã của lõi. Cờ đơn vị `bizcity.phan_quyen.ghe_bat_buoc_khi_ghi` (tắt mặc định) buộc lệnh ghi của người dùng mang ghế (`WS-SEAT-REQUIRED`), kể cả Chủ đơn vị. `GET /api/v1/quyen-chi-nhanh/ghe-cua-toi` thêm trường `ghe` = id ghế của lõi. Thiết kế: `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/YC-L1-BL23-1-MOT-GHE-MOI-LAN-GHI.md`.
- **Hạ tầng:** <!-- [2026-12-24 10:19 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.13 — nâng lõi open-silk 0.9.13 --> lõi open-silk **0.9.13** (thay 0.9.12, đã ký). Lõi khai công khai `@bizcity/web-shell` và 10 tên `@bizcity/platform` / `@bizcity/contracts` app đang dùng (VFER-024, L1-15), nên bản lõi sau đổi các tên này sẽ bị cổng bề mặt công khai chặn. Không migration lõi mới, không đổi API; chỉ đổi ghim `@bizcity/*` trong `package.json` và `package-lock.json`.
- **Hạ tầng:** <!-- [2026-12-24 11:28 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.12 — nâng lõi open-silk 0.9.12 --> lõi open-silk **0.9.12** (thay 0.9.11, đã ký). `core.duty.sync` ghi việc theo lô 500 nơi một lượt (10.000 nơi: lần đầu 27,7 s → 2,1 s, lần hai 41,8 s → 1,1 s, đo ở lõi); không có migration lõi mới; `trust-scoreboard --run` dừng trước khi đo khi thiếu biến môi trường.
- **Hạ tầng:** <!-- [2026-12-22 11:10 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.11 — nâng lõi open-silk 0.9.11 --> lõi open-silk **0.9.11** (thay 0.9.9, đã ký; 0.9.10 bị rút vì làm hỏng seed của kế toán ở 0034). Lõi mới khai `after` cho migration: 0034 cần 0010, mà kế toán hoãn 0010, nên lõi tự hoãn 0034; `migrate-hooks.ts` vẫn ghi rõ 0034 là "chờ" cho đủ một quyết định mỗi tệp. Cổng migration app của lõi chạy `db:migrate` của nhánh dev trên gói 0.9.11: đạt 270 tệp. Có thêm `core.workspace.day` và mã xác nhận khi ký (cần cho Store Day BL-30).
- **Hạ tầng:** <!-- [2026-12-21 11:22 PM Johnny Chu - Chu Hoàng Anh] L1-17 — nâng lõi open-silk 0.9.9 --> lõi open-silk **0.9.9** (thay cho 0.9.8, đã ký) và **phiếu làm dở trên máy chủ** (`core.draft.*`): mỗi người lưu, đọc, xoá phiếu đang nhập dở của mình, không vào sổ. Màn hình chưa đổi; bàn làm việc của lõi chưa bật. Không đổi định khoản. **Nâng cấp cần làm:** sao lưu, `npm install`, chạy migration như thường lệ rồi khởi động lại. Migration lõi thêm bảng `document_drafts` và ba cột vào `user_role_assignments` (hạn gán vai theo giờ phút, hạn mức duyệt); không đổi dữ liệu cũ.
- **Thêm:** <!-- [2026-12-21 07:50 PM Johnny Chu - Chu Hoàng Anh] L1-12 --> máy chủ có **tuỳ chọn cá nhân** (`core.me.meta.*`) và **bộ lọc dùng chung** (`core.views.shared.*`) của lõi. Mọi vai đọc và lưu tuỳ chọn của chính mình; lưu bộ lọc dùng chung cần quyền sửa cài đặt. Màn hình chưa đổi. **Nâng cấp cần làm:** chạy migration như thường lệ; thêm một bảng `user_meta_values` (lõi 0017), không đổi dữ liệu cũ.
- **Hạ tầng:** <!-- [2026-12-21 10:17 PM Johnny Chu - Chu Hoàng Anh] TEST-NHANH --> test API trên Windows gộp gói tin tới Postgres trong Docker: mỗi truy vấn có tham số từ khoảng 44 ms còn khoảng 1 ms. Tự bật khi chạy vitest trên Windows, tắt bằng `TEST_GOP_GOI=0`. Không ảnh hưởng bản chạy thật.
- **Sửa:** <!-- [2026-12-21 10:00 PM Johnny Chu - Chu Hoàng Anh] BL-08 --> Dải độ đủ dữ liệu ở BH15: cửa hàng còn hoạt động nhưng im lặng quá 30 ngày vẫn bị báo chưa gửi, kèm lần gửi cuối. Trước đây nơi đó rời danh sách nên bảng vẫn báo đã nhận đủ. Cửa hàng đã đóng thì ngừng hoạt động đơn vị ở danh mục chi nhánh để thôi nhắc.
- **Sửa:** <!-- [2026-12-20 07:20 PM Johnny Chu - Chu Hoàng Anh] ATR-05b — Duyệt chính sách mua hàng không còn kéo theo từ documents:write --> Duyệt / bỏ duyệt / ngừng chính sách mua hàng (MH04) giờ chỉ theo vai được cho quyền *Duyệt* (chủ đơn vị, kế toán trưởng, kế toán viên, hoặc vai riêng được Cho `mua-hang:chinh-sach-duyet`). **Đổi hành vi:** vai riêng chỉ được `documents:write` trước đây duyệt được, nay bị 403. Kèm sửa test sửa đầu bút toán lấy dòng không sắp thứ tự. Không migration, không đổi định khoản.
- **Hạ tầng:** <!-- [2026-12-20 07:07 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.8 — nâng lõi open-silk 0.9.8 --> lõi open-silk **0.9.8** (thay cho 0.9.7 ở dòng dưới; chỉ thêm, đã ký). Khuôn cửa nạp nhận thêm `sourceRef.version` tuỳ chọn (dùng ở PHASE-048 S048-8). **Bảo mật:** quên mật khẩu và tự đăng ký trả lời trước khi xử lý tài khoản xong (L-221, L-223). Nâng cấp: `npm install` rồi khởi động lại, không có migration mới phải làm tay.
- **Hạ tầng:** <!-- [2026-12-20 03:02 PM Johnny Chu - Chu Hoàng Anh] ATR-05 — bizcity-test tự chọn cho apps/api --> thêm `bizcity.test.json` để chạy bộ test API theo mẻ bằng `bizcity-test` của lõi (tự chọn; `npm test` và CI không đổi). Đo đủ 613 tệp: một luồng cho cùng kết quả từng ca với `vitest run`. Cách dùng ở `docs/phat-trien.md`, số đo ở `docs/audits/ATR-05-BIZCITY-TEST.md`. Không migration, không đổi định khoản.
- **Hạ tầng:** <!-- [2026-12-19 07:49 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.7 — (open-silk PHASE-009) nâng lõi 0.9.7 --> lõi open-silk **0.9.7** (thay cho 0.9.6 ở dòng dưới; 0.9.7 chỉ thêm, đã ký). Mang các sửa cờ của `bizcity tool run` để chạy trọn Silk Completion Gate (`silk.new --contributor/--from` lặp được, `silk.gate --pr-body`, `intake.start --assets`, `silk.shadow --business-path`), bảng chỉ số Silk trong `phase scoreboard` với `silk.kpi`, và phần i18n của web-shell. Không đổi migration của app.
- **Hạ tầng:** <!-- [2026-12-18 09:10 PM Johnny Chu - Chu Hoàng Anh] open-silk PHASE-009 UIU-05c SCG-5 --> lõi open-silk **0.9.6** (thay cho 0.9.5 ở dòng dưới; 0.9.6 chỉ thêm). Bước Silk ở hook trước khi đẩy giờ chạy `bizcity tool run silk.gate`, tức công cụ ở commit Platform đã ghim (`d4570b76`), không còn gọi bản `../bizcity-platform` đặt cạnh. Bước này **chỉ nhắc, không chặn** (chủ chốt 18/12): MISSING / INVALID / UNKNOWN in là CHƯA ĐẠT; không chạy được công cụ in là BỎ QUA, không phải đạt. `docs/silk/gate.json` khai đường nghiệp vụ `apps/api/src/phan-he/**`. Gate đọc tệp này ở base nên PR không tự nới cổng của mình. `AGENTS.md` và mẫu PR được đồng bộ bằng `agents-block.write`, mẫu PR có dòng `**Silk:**`.
- **Hạ tầng:** lõi open-silk **0.9.5** (chỉ thêm so với 0.9.4). Mỗi thư mục migration có `migrations.meta.json` (`bizcity migrate meta`): bản đầu tiên mang tệp (`since`), đảo được hay không, dấu vân lúc phát hành. Tệp chưa phát hành ghi `since: 0.7.0` (bản kế tiếp — chủ dự án chốt số). Bảy tệp đã phát hành có thêm một dòng chú thích dấu duyệt (03/12, b9e7afa16) được ghi vào `accepted_changes` kèm lý do. Hook trước khi đẩy có bước **Migration theo bản** (chỉ báo, không chặn); chạy tay: `npm run kiem:migration`. `modules/nhan-su` thêm sau khi dòng giữ chỗ PHASE-044 trả chỗ. <!-- [2026-12-17 12:57 PM Johnny Chu - Chu Hoàng Anh] UIU-07b -->

- **Thêm:** KHO13 **Phân tích chuyển kho** (Kho → Nghiệp vụ kho): cửa hàng thiếu bao nhiêu so với tồn max, phiếu chuyển đang xử lý, tích mặt hàng lập phiếu chuyển kho nháp; **lịch chuyển kho** theo thứ của từng cửa hàng và danh sách đến lịch hôm nay. · **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** — <!-- [2026-12-17 11:00 PM Nguyễn Văn Thủy] KHO13 (đóng góp) -->
- **Thêm:** Cài đặt bán hàng (BH17) — bật *Đơn online* thì hiện khối **Kết nối bot**: tạo / thu hồi khoá API của bot, chép thông tin kết nối, tải tài liệu API để gửi bên triển khai bot (NT-BH-126). Không migration, không đổi định khoản. <!-- [2026-12-16 12:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-126 (đóng góp) -->

### Nhân sự – lương: tờ khai 05/KK-TNCN theo quý (PHASE-044 G08) <!-- [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (đóng góp) -->

- NSU11 thẻ **Tờ khai 05/KK**: chỉ tiêu [15]–[45] (mẫu TT 89/2026) tính từ bảng lương / đợt thưởng đã ghi sổ của quý, tách cư trú / không cư trú; kiểm [16] ≤ [15], [23] ≤ [20], [42] < [29] / [32] (chặn), nộp 3335 thiếu (cảnh báo); hạn nộp cuối tháng đầu quý sau.
- **Ghi nhận đã nộp** lần đầu / bổ sung lần n (bản chụp số chỉ tiêu, migration nhan-su `0014`), huỷ ghi nhận lần mới nhất. Quý đã nộp: bảng lương / đợt thưởng trong quý không bỏ ghi sổ được (`NS_TK_DA_NOP`).
- Chưa có: tệp XML (chờ XSD), [04]–[10] người nộp thuế (module chưa đọc được hồ sơ sổ, obs-0007), [25]–[28] chia theo loại, [14] phân bổ chi nhánh (G09), 01/KHBS (G10).

### Nhân sự – lương: in 02-LĐTL và phiếu lương (PHASE-044 G06) <!-- [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06 (đóng góp) -->

- NSU04: nút **In 02-LĐTL** (Bảng thanh toán tiền lương có cột ký nhận, chỗ ký người lập biểu / kế toán trưởng / giám đốc) và **In phiếu lương** (mỗi người một trang, lưu PDF để gửi). Bảng chưa duyệt in kèm "BẢN TÍNH THỬ"; dòng lương bảo mật không in.

### Nhân sự – lương: nộp BH theo đơn vị BHXH, D02-LT (PHASE-044 G04, G05) <!-- [2026-12-16 03:45 PM khanhtd] PHASE-044 — G04 / G05 (đóng góp) -->

- **Thêm:** đơn vị BHXH ở NSU09 (mã đơn vị mỗi tỉnh, cơ quan nhận, các chi nhánh nộp chung; quyền `nhan-su:don-vi-bhxh-sua`). Màn NSU17 Nộp BH theo đơn vị BHXH: số phải nộp theo đơn vị × kỳ, hạn nộp cuối tháng (tô vàng / đỏ), một phiếu nộp gộp BHXH + BHYT + BHTN (mỗi chi nhánh một chứng từ trong sổ), huỷ cả phiếu; thẻ D02-LT (tăng / giảm / điều chỉnh mức đóng, xuất Excel cột chung).
- **Đổi:** chi nhánh đã thuộc đơn vị BHXH thì không nộp BH lẻ theo bảng ở NSU05 (`NS_BH_USE_UNIT`); dòng của phiếu nộp gộp không huỷ lẻ (`NS_BH_GROUPED`).
- **Nâng cấp cần làm:** migration nhan-su `0013`. Khai đơn vị BHXH ở NSU09 để dùng NSU17; chưa khai thì nộp BH như cũ ở NSU05.

### Nhân sự – lương: lệnh chi lương duyệt hai cấp (PHASE-044 G02) <!-- [2026-12-16 02:09 PM khanhtd] PHASE-044 — G02 (đóng góp) -->

- **Thêm:** lệnh chi lương (NSU05 Lập lệnh chi, NSU16 Duyệt lệnh chi lương): kế toán trưởng duyệt cấp 1, chủ đơn vị duyệt cấp 2, người lập không duyệt, một người không duyệt cả hai cấp (Workflow lõi, quyền `nhan-su:lenh-chi-duyet`, `nhan-su:lenh-chi-duyet-2`). Dòng tiền mặt bắt buộc lý do. Ghi sổ khi bấm Ghi đã chuyển, tạm mỗi người một chứng từ.
- **Bỏ:** chi lương trực tiếp (`nhan-su.chi-luong.chi`): lương chỉ chi qua lệnh chi.
- **Nâng cấp cần làm:** migration nhan-su `0012`; gán quyền duyệt cấp 2 cho chủ đơn vị nếu vai trò đã tuỳ biến.

### Nhân sự – lương: duyệt đổi số tài khoản, tạm ứng nhiều người (PHASE-044 G03, G07) <!-- [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07 (đóng góp) -->

- **Thêm:** yêu cầu đổi số tài khoản nhận lương (NSU02): sửa số ở hồ sơ đã có thành yêu cầu chờ duyệt, người gửi không tự duyệt (Workflow lõi, quyền `nhan-su:so-tai-khoan-duyet`); action `nhan-su.so-tai-khoan.{list,duyet,tu-choi,huy}`; bảng `mod_nhan_su.employee_bank_changes` (migration module `0011`).
- **Thêm:** tạm ứng nhiều người một lần (`nhan-su.chi-luong.tam-ung-nhieu`); một dòng sai thì không lập phiếu nào.
- **Đổi:** tạm ứng bị chặn khi vượt công đã làm tới ngày chi × lương ngày (cần bảng công kỳ đó), khi người có hồ sơ nghỉ việc đã duyệt. Tạm ứng / chi lương có cách chi (`method`: chuyển khoản mặc định, tiền mặt); chuyển khoản cần số tài khoản trên hồ sơ và bị chặn trong số ngày sau khi đổi số (cài đặt `bizcity.nhan_su.bank_change_hold_days`, mặc định 3).
- **Nâng cấp cần làm:** đơn vị tạm ứng qua phần mềm phải lập bảng công kỳ đó (NSU06). Nhân viên chưa có số tài khoản: nhập số (chờ duyệt) hoặc chi tiền mặt. Phiếu cũ ghi `method = bank`.

### Nhân sự – lương: miễn thuế tiền làm thêm chỉ phần chênh (PHASE-044 Q044-6) <!-- [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 (đóng góp) -->

- **Đổi:** bảng lương, đợt thưởng, quyết toán nghỉ việc mặc định chỉ miễn thuế TNCN phần tiền làm thêm trả cao hơn giờ thường (kế toán trưởng chốt 2026-12-16), không theo cờ `TNCN_MIEN_LAM_THEM_BAN_DEM = 1` của thư viện nữa. Ví dụ §8: thuế 274.260 (trước 236.260).
- **Thêm:** cài đặt `bizcity.nhan_su.pit_ot_exempt` (`premium` mặc định · `library`) ở NSU09; bảng lưu cách đã dùng ở `params.otExempt`.
- **Nâng cấp cần làm:** bảng lương nháp đã tính trước bản này giữ cách cũ tới khi bấm Tính lại; bảng đã ghi sổ không đổi.

### Nhân sự – lương theo Framework-First (PHASE-044) <!-- [2026-12-14 04:30 PM khanhtd] PHASE-044 — duyệt đi Workflow lõi, bản đồ năng lực (đóng góp) -->

- **Đổi:** duyệt / trả lại / ghi sổ / bỏ ghi sổ / huỷ bảng lương, đợt thưởng, quyết toán nghỉ việc; chốt / mở lại / huỷ bảng công; duyệt / từ chối / huỷ đơn từ do Workflow của lõi quyết (`modules/nhan-su/api/documents/*.workflow.yaml`), bỏ máy trạng thái viết tay. Không đổi CSDL, không đổi mã lỗi (`NS_BL_SOD`, `NS_DT_SOD`). Câu báo sai trạng thái thống nhất: "<chủ thể> đang ở trạng thái "<nhãn>" — không <việc> được".
- **Thêm:** mục nhân sự – bảo hiểm – lương ở `docs/CAPABILITY-MAP.md`; quan sát học `docs/learning/obs-0003…0005.json`.
- **Đổi số:** migration `0228_khoa_tai_khoan_luong` → `0250` (main đã có `0228`).
- **Chưa xong:** ghi sổ bảng lương trên lõi 0.8.0 bị chặn — khuôn `docType: payroll` chưa vào `@bizcity/contracts` (obs-0003). · **Thay đổi định khoản:** — · **Bảo mật:** —

### Kernel nhận bảng lương `payroll` (PHASE-044 B3) <!-- [2026-12-09 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3 -->

- **Thêm:** `docType` `payroll` ở cửa nạp (`bizcity_ledger_intake@1` 1.7.0): bảng lương một chi nhánh × một kỳ, khuôn đóng; mã `IN-SUM-007` (thực lĩnh dòng sai); một bảng lương còn hiệu lực mỗi chi nhánh × kỳ (`CONFLICT`). Hướng dẫn `docs/api/18-bang-luong.md`.
- **Thêm:** 11 khoá tài khoản `payroll_*` ở Quy tắc hạch toán (nghiệp vụ "Bảng lương"); gói nền `vn-tt99-nen` 1.2.0 có sẵn.
- **Đổi:** hệ thống tài khoản mẫu bật theo dõi nhân viên cho 334 / 3341 / 33411 (đơn vị mới) — Q044-5.
- **Thay đổi định khoản:** K2 — loại chứng từ mới, các loại cũ không đổi. Bút toán bảng lương: chi phí theo nhóm / 334 theo nhân viên; BH, KPCĐ, TNCN, tạm ứng theo khoá; dòng Có phải nộp mang đối tượng `remitTo`.
- **Nâng cấp cần làm:** migration `0250` chép khoá `payroll_*` cho đơn vị đang có (chỉ khi có tài khoản, không ghi đè). Đơn vị đang có muốn số dư 334 theo nhân viên thì tự bật "theo dõi nhân viên" cho 334x ở Danh mục tài khoản. · **Bảo mật:** —
<!-- [2026-12-11 08:00 AM kiennt] NT-DM-023 — hạng shop và trọng số phân bổ chi phí chung (đóng góp) -->
- **Hạng shop (DM21, NT-DM-023):** màn mới Danh mục › Tổ chức › Hạng shop.
  - Tự khai hạng (không tạo sẵn) và **trọng số phân bổ chi phí chung**. Shop không chọn hạng có trọng số 1 (chia đều).
  - Chọn hạng ngay ở hộp đơn vị loại Cửa hàng trong Cơ cấu tổ chức, kèm ô **Không nhận phân bổ chi phí chung** (vd bộ phận online).
  - Thẻ **Hạng của shop**: tích chọn nhiều cửa hàng để đổi hạng cùng lúc.
  - Báo cáo **Shop theo hạng**: mỗi đơn vị cấp trên có số shop từng hạng, không hạng và tổng trọng số.
  - Nhật ký mọi lần đổi.
  - Chỉ kế toán trưởng (và chủ đơn vị) xem / sửa: quyền `ke-toan:hang-shop-xem` / `-sua`.
  - Migration 0248: bảng `shop_tiers`; thêm cột `branches.shop_tier_id` và `branches.no_cost_allocation`.

- Sửa — Yêu cầu thanh toán (CN05): mở yêu cầu đang chờ duyệt / đã duyệt là thấy ngay nút Duyệt, Từ chối, Lập phiếu chi và nhập được ngày chi, tài khoản tiền, bộ phận. Trước đây phải bấm Sửa trước dù không sửa gì. Không đổi nghiệp vụ, định khoản. <!-- [2026-12-15 11:30 AM kiennt] CN05 (đóng góp) -->
- Bán hàng cùng bố cục với Chứng từ mua hàng (S047-35): đơn bán POS (BH13), trả hàng (BH14), sổ ca (BH15), khuyến mại (BH18, danh sách chương trình), tích điểm (BH19: thành viên, điều chỉnh, chương trình), đơn đặt hàng (BH20), voucher (BH21), kênh bán (BH22), khách hàng (BH23), cảnh báo (BH26), hoá đơn chờ (BH27), điều chuyển đơn tạm (BH28), xuất điều chỉnh (BH06): một thẻ, một thanh (Chi nhánh · Kỳ bên trái, lọc ngay; nút chính, Thêm, Làm mới, Excel, In, Bộ lọc, Cột bên phải); lọc khác vào ngăn Bộ lọc, áp khi bấm Lọc. Bộ tham số đã lưu của các màn POS cũ không còn. Báo cáo giữ bảng lọc bên trái. Không đổi nghiệp vụ, số liệu.
- Giao diện chung (S047-34): Bán hàng, Kho, Danh mục và màn của các module dùng cùng giao diện chuẩn của Mua hàng (chữ 13px, ô và nút 28px). Bảng giá mua (MH38), Hợp đồng (MH29), Chính sách mua (MH04), So sánh chính sách (MH39), Đến hạn thanh toán (MH05), Hoá đơn bị thay thế (MH40), danh sách phiếu (phiếu bán BH10, phiếu kho), Lịch thanh toán hợp đồng cùng bố cục MH11: một thẻ, một thanh (Chi nhánh · Kỳ · trạng thái bên trái; nút chính, Thêm, Làm mới, Excel, In, Bộ lọc, Cột bên phải); lọc phụ (nhà cung cấp, hợp đồng, loại) chuyển vào ngăn Bộ lọc, áp khi bấm Lọc. Loại hợp đồng, Nhóm hàng, Loại thuế dùng thanh nút chung của Danh mục. Module (Bán hàng) dùng được thanh này qua `@ketoan/ui-kit` (BIZCITY-EXTENSION §3f). Không đổi nghiệp vụ, số liệu.
- Kho: Tồn theo lô (KHO05, cả ba thẻ Tồn theo lô · Hạn dùng · Lô theo phiếu) và Hành trình mặt hàng (ACC95) cùng bố cục với Chứng từ mua hàng: một thẻ, một thanh lọc và nút (chi nhánh + kho chung một ô, kỳ, ô tìm; lọc phụ ở nút Bộ lọc; Xuất Excel, Cột ở hàng nút), bảng gọn (S047-33). <!-- [2026-12-15 02:55 AM Võ Hoàng] PHASE-047 — S047-33 (đóng góp) -->
- Mua hàng: 10 màn danh sách / làm việc cùng bố cục với Chứng từ mua hàng (MH11): một thẻ, một thanh lọc và nút (Chi nhánh · Kỳ · trạng thái bên trái; nút chính, Thêm, Làm mới, Nhập / Xuất Excel, Bộ lọc, Cột bên phải), bảng gọn. Gồm Định mức tồn (MH16), Xử lý hoá đơn đầu vào (MH22), Phân tích đặt hàng (MH02), Phiếu đăng ký định mức (MH17), Điều chuyển về cửa hàng (MH19), Nhận hoá đơn (MH31), Đối chiếu đơn đặt (MH21), Chi tiết chính sách (MH14), Nhật ký mua hàng (MH10), Lô và hạn (MH08). Lọc phụ (nhóm hàng, NCC…) vào nút Bộ lọc; nút chuyển dạng đoạn thành hàng thẻ. Không đổi nghiệp vụ, API (S047-32). <!-- [2026-12-15 02:25 AM Võ Hoàng] PHASE-047 — S047-32 (đóng góp) -->
- Bộ kiểm có thêm SC-UI-5 (không thêm nợ đa ngôn ngữ): chữ mới viết thẳng trong màn, điều kiện so bằng chữ hiển thị, hoặc định dạng số / ngày riêng thì báo đỏ. Nợ cũ (22 601 mục) ghi ở `tools/i18n/no.json`, chỉ được giảm (S047-22). <!-- [2026-12-15 12:45 AM Võ Hoàng] PHASE-047 — S047-22 (đóng góp) -->
- Mọi màn Mua hàng dùng chung giao diện chuẩn của màn Chứng từ mua hàng (MH11): chữ 13px, ô nhập và nút cao 28px, đầu bảng nền màu chính pha nhạt, dòng rê chuột / đang chọn cùng màu. Trước đây mỗi màn một kiểu (S047-31). <!-- [2026-12-15 12:45 AM Võ Hoàng] PHASE-047 — S047-31 (đóng góp) -->
- Hộp xác nhận và thông báo chung (`hoiXacNhan`, `thongBao`) vẽ bằng hộp thoại của lõi: con trỏ ở lại trong hộp và quay về nút đã bấm khi đóng; hộp nổi trên mọi phiếu đang mở. Thao tác nguy hiểm (Xoá, Huỷ…) không còn chạy khi lỡ bấm Enter, phải bấm nút. Bảng chọn loại kho của nghiệp vụ (DM18) dùng lưới dòng của lõi; khung "Tiền từ chứng từ khác" dưới ACC51 / ACC54 lọc chi nhánh bằng cây chi nhánh, chỉ lọc khi bấm Áp dụng (S047-30). <!-- [2026-12-15 12:05 AM Võ Hoàng] PHASE-047 — S047-30 (đóng góp) -->
- Danh mục Loại kho (DM18) và màn thuế / thuyết minh (B09, B01D, bảng kê thuế GTGT): 7 bảng chỉ đọc đổi sang bảng chung (S047-29): Thùng rác và Nghiệp vụ của loại kho; bảng kê hoá đơn theo nhóm (dòng nhóm, dòng Tổng nhóm, tiêu đề hai tầng "Hoá đơn, chứng từ"), giải trình khai bổ sung, bảng số liệu thuyết minh, bảng tài khoản khai được của phần dài hạn. Bảng có ô nhập trong hai màn giữ nguyên, chờ lưới dòng của lõi. <!-- [2026-12-14 11:45 PM Võ Hoàng] PHASE-047 (đóng góp) -->

- LINT-14: OpenSilk Lint tự chạy ở hook pre-push (quét tệp đổi so với `origin/main`, hoặc `origin/dev` khi chỉ đẩy dev); chỉ báo, không chặn đẩy. Quét cả repo: `npm run lint:opensilk`. Không đổi mã sản phẩm, không định khoản, không cần làm gì khi nâng cấp. <!-- [2026-12-15 05:58 PM Johnny Chu - Chu Hoàng Anh] LINT-14 -->
- LINT-07: thêm OpenSilk Lint (`bizcity.lint.json`, sổ nợ `tools/lint/no.json`), năm luật chỉ cảnh báo. Chạy trước PR: `node ../bizcity-platform/tools/lint.mjs check --repo . --changed origin/main`. Không đổi mã sản phẩm, không định khoản, không cần làm gì khi nâng cấp. <!-- [2026-12-14 10:31 PM Johnny Chu - Chu Hoàng Anh] LINT-07 -->
- PHASE-047 S047-28: `DataGrid` của `@ketoan/ui-kit` có dòng nhóm (`rowKind`, `groupLabel` tuỳ chọn, kiểu `GridRowKind`) như `DataGrid` của app — hợp đồng BIZCITY-EXTENSION §3b "Dòng nhóm". Màn Phân quyền → Vai trò về lại một bảng hai nhóm. <!-- [2026-12-14 10:05 PM Võ Hoàng] PHASE-047 (đóng góp) -->

<!-- [2026-12-14 08:50 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện kế toán, kho, tra mã lỗi, phân quyền, khuyến mãi (S047-16, lượt 3): 14 bảng nữa đổi sang bảng chung. Gồm: nhật ký tra mã (cột Trace chỉ hiện khi cần), chi tiết lỗi (`BangO`), bước kết chuyển và kết quả chuyển lãi lỗ, yêu cầu, tính thử giá vốn hàng trả, xem nhanh phiếu kho, nhật ký sửa hạn mức. Danh sách vai trò tách hai bảng: vai trò của đơn vị và vai trò mặc định. 17 bảng giữ khung riêng có ghi lý do (mẫu in biên bản đối chiếu công nợ, thẻ tài sản, báo cáo thuế, phiếu xuất 02-VT; mẫu bảng cân đối kế toán; dòng mở rộng; gộp ô dọc; bảng nhập; thẻ bảng điều khiển bán hàng). **Hết phạm vi S047-16.**
- Giao diện hệ thống, danh mục, quy tắc hạch toán (S047-16, lượt 2): 38 bảng nữa đổi sang bảng chung `BangNho`. Gồm: đơn vị con và lịch sử MST / tên / địa chỉ, lịch sử cơ cấu, theo dõi chính sách, dòng bút toán, bảng động cơ, cổng kiểm và trụ cột (dòng nhóm của bảng chung), ma trận nền móng, xu hướng tự kiểm, bảng của trang kiến trúc, quy tắc hạch toán (dòng nhóm, danh sách nguồn, xem thử bút toán có dòng tổng Cân / Lệch). Chữ ô, nút Đổi, dòng đang chọn giữ nguyên. Tiến độ hợp đồng mua lấy lại khoảng cách trên bảng. 16 bảng giữ khung riêng có ghi lý do (bảng cây, dòng mở rộng, bảng tài liệu tĩnh, bảng nhập, mẫu in, chuỗi HTML của trình soạn).
- Giao diện Mua hàng (S047-16, lượt 1): 33 bảng nữa đổi sang bảng chung `BangNho`. Chữ ô, nút, dòng đang chọn, dòng tổng và tô đỏ khi lệch giữ nguyên; dòng "chưa có dữ liệu" chuyển thành chữ trống của bảng. Gồm: chính sách, lịch sử bảng giá, giá mua, hoá đơn NCC, hoá đơn liên quan, thay thế / điều chỉnh, đối chiếu hoá đơn – phiếu, tình trạng cầu nối, hợp đồng, lô hạn, quà tặng, thưởng, tệp đính kèm, trang CSDL. Chi tiết nhật ký dùng `BangO`. 15 bảng giữ khung riêng có ghi lý do (mẫu in, so sánh hai dòng cố định, lưới nhập, danh sách chọn bằng bàn phím, dòng mở rộng, xem tệp Excel).

<!-- [2026-12-14 07:35 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện module Phân quyền, Thư viện (P6, lượt 3): 11 bảng đổi sang `DataGrid` chung của `@ketoan/ui-kit` — giới hạn chi nhánh, lịch sử gán vai trò (dòng hết hiệu lực vẫn mờ), xác nhận căn cứ, đề xuất, mục / lịch sử bản / luật của thư viện, tổng quan thư viện (4 bảng), thư viện theo module. Ma trận quyền và hai bộ sửa quyền giữ lưới riêng (ô bấm bật / tắt — chờ lưới sửa được VFER-005); trình xem hoá đơn đầu vào giữ khung riêng (chia đôi kéo giãn, phím ← / →). Hết phạm vi S047-15.

<!-- [2026-12-14 07:05 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện Nhà phát triển, Kế toán, Kho (P6, lượt 2): 10 màn / khối đổi bảng thô sang bảng chung `BangNho` — ghi sổ (nhật ký, chứng từ kẹt), lỗi theo module, sự kiện, toàn vẹn sổ (giữ tô dòng và cuộn tới mã kiểm), tổng quan DEV, vận hành, chọn chứng từ nguồn (bấm dòng để chọn), sửa đầu bút toán, kiểm soát chứng từ / hoá đơn (5 bảng), lịch sử công thức giá vốn (thêm tiêu đề cột). Báo cáo kết quả kinh doanh và mẫu in kiểm soát giữ bảng riêng (mẫu theo chế độ / mẫu in — ngoại lệ có lý do).

<!-- [2026-12-14 06:45 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện hệ thống, danh mục, chứng từ, sổ, chính sách (P6, lượt 1): 23 màn / khối đổi bảng thô sang bảng chung (`BangNho`, danh sách khoá API dùng `DataGrid` nhớ cột) — khoá API, lãi thực theo mặt hàng, chi nhánh, đối tượng (hợp đồng có thêm tiêu đề cột), kho, chi tiết chứng từ, điểm nạp, xem trước định khoản, phiếu bán, sổ chứng từ, dữ liệu mặc định, bút toán, chính sách (nguồn gốc, đăng ký, rà soát), hồ sơ kế toán, add-in, cấu hình AI, khoá thu hôm nay, nhật ký kiểm, bảng công cụ nhà phát triển, lỗi hệ thống, ứng dụng kết nối. Chữ từng ô và nút giữ nguyên. Danh sách khoá ở Trung tâm cấu hình giữ bảng riêng (chọn dòng bằng bàn phím — ngoại lệ có lý do).

<!-- [2026-12-14 06:15 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện máy bán (P5): cài đặt cảnh báo cửa hàng (ngưỡng chung, ngưỡng riêng) và lịch sử xử lý cảnh báo khuyến mãi vẽ bằng `DataGrid` chung; ô nhập ngưỡng giữ nguyên. Bản đồ nhiệt kênh × cửa hàng, khối nhãn · giá trị của chi tiết CTKM, hai lưới nhập dòng của form chính sách ghi ngoại lệ có lý do (lưới nhập chờ VFER-005). Nợ SC-UI-4 186 → 181 — S047-15.

<!-- [2026-12-14 06:05 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện Mua hàng (P4): 14 màn / khối đổi bảng thô sang bảng chung `BangNho` — có lọc theo cột, sắp xếp, ẩn hiện cột, giãn cột; chữ từng ô giữ nguyên: hiểu giá vốn (MH28), loại chính sách, phiên bản chính sách, phiếu lưu lỗi, phiếu nhập chờ chứng từ, chỉ tiêu cung ứng, đối soát hoá đơn, kết quả nhập XML, hướng dẫn cột Excel, xem trước nhập Excel, đề nghị chuyển shop, phiếu theo dòng tổng hợp, ví dụ / tình huống tổng quan, phân bổ chi phí / thưởng / giá thực tế (dòng Cộng tính như cũ). Hai bảng không phải danh sách (giải thích phép tính SL cần nhập, trình xem JSON nhận diện lồng) ghi ngoại lệ có lý do. Nợ SC-UI-4 202 → 186 — S047-15.

<!-- [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện (trợ năng): hàng thẻ đếm `TheDem` báo thẻ đang chọn cho trình đọc màn hình (`aria-selected`); ô tìm nhỏ của hộp thoại chung có tên đọc được (theo chữ gợi ý, mặc định "Tìm"); mục đang chọn của ô lọc trạng thái báo `aria-pressed`. Không đổi giao diện. Bộ khung chung có test đơn vị + trợ năng (`components/khung/khung.test.tsx`), cầu nối token lõi ↔ app có test chặn khi lõi nâng bản thêm biến chưa nối (`styles/bz-cau-noi.test.ts`) — S047-14.

<!-- [2026-12-14 02:19 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện: MH01 (xem nhanh phiếu mua / phiếu trả tiền) và phiếu mua (phân bổ theo mã hàng, các lần bỏ ghi sổ, các lần điều chỉnh) vẽ bằng bảng nhỏ chung `BangNho` — có lọc / sắp / chọn cột; dòng tổng vẫn là tổng của chứng từ (S047-4).

<!-- [2026-12-14 02:05 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện (người viết màn): một cửa import `@/components/khung` cho bộ khung chung của màn (bảng nhỏ `BangNho`, bảng dòng `BangDong`, khối nhãn / giá trị `BangO`, hàng thẻ đếm `TheDem`, hộp xác nhận `hoiXacNhan`…); danh mục chọn thành phần `docs/phases/PHASE-047-VIEW-FRAMEWORK/80-BO-KHUNG-CHUNG.md`; `Drawer` không dùng cho màn mới (dùng `NganTruot`). Không đổi màn nào (S047-7).

<!-- [2026-12-14 12:02 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Bộ kiểm: SC-UI-4 chỉ nhận ngoại lệ `vf-ngoai-le:` có lý do bằng chữ (trước đây ghi chú trống vẫn qua) — S047-13.

<!-- [2026-12-14 12:00 PM Võ Hoàng] PHASE-047 (đóng góp) -->
- Giao diện: BH20 Đơn đặt hàng — bảng kho giữ hàng, hộp lập chuyển kho (chọn kho xuất, số lượng chuyển), chuyến giao và lịch sử vẽ bằng `DataGrid` chung (lọc / sắp / giãn cột, xuất Excel); hành vi chọn / nhập không đổi (S047-5). Công cụ đo View Framework nhận ngoại lệ `vf-ngoai-le:` như SC-UI-4.

<!-- [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 (đóng góp) -->
- Bộ kiểm: thêm **SC-UI-4** (ratchet, R-VF-1/2) — màn mới không tự dựng hộp thoại, không `<table>` thô; ngoại lệ ghi `vf-ngoai-le: <lý do>`; 206 mục nợ cũ ở baseline (S047-8). SC-MOD-1 chế độ module nhận thêm `@ketoan/contracts` (S047-12).

<!-- [2026-12-14 11:32 AM Võ Hoàng] PHASE-047 (đóng góp) -->
- Sửa: SC-MOD-1 (chế độ `--module`) nhận `@ketoan/ui-kit` và `@ketoan/ledger-port` — trước đó báo nhầm 52 dòng ở 12 module (S047-11); CONF-STATIC-1 ở `docs/standard/CONFORMANCE.md` ghi cùng danh sách.

<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 (đóng góp) -->
- Tài liệu + công cụ: mở PHASE-047 View Framework — kiểm toán nguồn giao diện (P0), đối chiếu chuẩn v0.9 với `@bizcity/web-shell` 0.8.0, bảng điểm gốc 27/100, quy trình VFER, ma trận Mua / Bán; công cụ đo chỉ báo `scripts/view-framework/do-view-framework.mjs` (không chặn, không đổi màn).

<!-- [2026-12-13 07:45 PM Johnny Chu - Chu Hoàng Anh] MAT-11 -->
- Tài liệu: Silk Thread Native — `AGENTS.md` nhận mục 6 của khối chung (agent tra `docs/silk/` trước khi lập kế hoạch nghiệp vụ); README có bảng nghiệp vụ; sợi KHO04, KHO01, định danh mặt hàng, chọn lô FIFO thêm loại quy tắc; dấu bản đồ khuôn đổi sang `bizcity:skeleton@1`. Không đổi mã.

<!-- [2026-12-13 05:12 PM Johnny Chu - Chu Hoàng Anh] MAT-11 -->
- Tài liệu: `docs/silk/` — mười Silk Thread **nháp** trích từ tài liệu và mã hiện có (bizcity-platform MAT-11); chưa người nghiệp vụ duyệt, không đổi mã.

## [0.6.1-rc.1] - 2026-12-13
<!-- [2026-12-14 01:37 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.1 -->

Bản thử của 0.6.1; nội dung ở mục [0.6.1] ngay dưới.

## [0.6.1] - 2026-12-14
<!-- [2026-12-14 01:37 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.1 — bản vá tách từ thẻ v0.6.0 -->

Bản vá cho việc nâng, lùi và khôi phục, nhất là bản cài nhiều site. Tách từ thẻ `v0.6.0`, không kèm tính năng khác đang có trên `main`.

### Thêm
- `scripts/nang-len.sh <thẻ>`: nâng bản cài lên đúng một bản phát hành, một site hoặc nhiều site, và in lệnh lùi.
- `site restore --discard-newer`; Provisioning API `restore` nhận `discardNewer` (tuỳ chọn, mặc định `false`): xác nhận bỏ dữ liệu ghi sau bản sao lưu.
### Đổi
- Không có.
### Sửa
- Lệnh lùi từng site do `cap-nhat.sh` in ra chạy được (trước đây `site restore` từ chối sau khi đã nâng lược đồ).
- Provisioning API khôi phục được site đã thay đổi sau bản sao lưu, khi phía gọi xác nhận.
- Git Bash trên Windows: `cap-nhat.sh` không còn làm mất bản sao lưu từng site.
- `scripts/kiem-nang-cap.sh` kiểm được nâng cấp từ 0.6.0 (bản đã bỏ runtime cũ).
### Thay đổi định khoản
- Không có.
### Nâng cấp cần làm
- Không có migration mới. Từ 0.6.0: `git fetch --tags && git show v0.6.1:scripts/nang-len.sh > /tmp/nang-len.sh && bash /tmp/nang-len.sh v0.6.1`.
### Bảo mật
- Người giữ khoá Provisioning gửi `discardNewer: true` thì dữ liệu ghi sau bản sao lưu bị thay bằng bản sao lưu; database trước đó được giữ 7 ngày.

## [0.6.0-rc.6] - 2026-12-13
<!-- [2026-12-13 05:25 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — cài mới kèm công ty mẫu -->

Bản thử thứ sáu của 0.6.0; nội dung ở mục [0.6.0] ngay dưới. Khác rc.5: sửa lỗi cài mới — job `db-migrate` sập `Called end on pool more than once` sau khi nạp công ty mẫu, API không khởi động. Thêm bài test chạy job này trên CSDL trống.

## [0.6.0-rc.5] - 2026-12-13
<!-- [2026-12-13 01:25 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — lõi 0.8.0 chính thức -->

Bản thử thứ năm của 0.6.0; nội dung ở mục [0.6.0] ngay dưới. Khác rc.4: ghim lõi open-silk 0.8.0 (bản chính thức) thay 0.8.0-beta.21, sinh lại `package-lock.json`. Migration không đổi.

## [0.6.0-rc.4] - 2026-12-13
<!-- [2026-12-13 10:53 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — chặn nhân đôi -->

Bản thử thứ tư của 0.6.0; nội dung ở mục [0.6.0] ngay dưới. Khác rc.3: bản sao lưu tự từ chối nạp đè lên CSDL đang có dữ liệu; `--khoi-phuc` cứu được cả CSDL đã bị nhân đôi. Chỉ `scripts/sao-luu.sh` và tài liệu; mã ứng dụng và migration không đổi.

## [0.6.0-rc.3] - 2026-12-13
<!-- [2026-12-13 08:34 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — đường lùi -->

Bản thử thứ ba của 0.6.0; nội dung ở mục [0.6.0] ngay dưới. Khác rc.2: chỉ sửa đường khôi phục / lùi phiên bản (`sao-luu.sh --khoi-phuc`, `cap-nhat.sh`, `nang-cap.sh`, sổ tay). Mã ứng dụng và migration không đổi.

## [0.6.0-rc.2] - 2026-12-13
<!-- [2026-12-13 04:58 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — sửa cổng đỏ của rc.1 -->

Bản thử thứ hai của 0.6.0; nội dung ở mục [0.6.0] ngay dưới. Khác rc.1: khai hai action mua hàng còn thiếu trong manifest (`mua-hang.purchase.ton-sau-ghi`, `mua-hang.invoice.xu-ly-thay-the`); bài NT-BH-088 cài đủ migration module `voucher`; bài T030-QUEUE-7 nới hạn dựng dữ liệu (ngân sách summary giữ nguyên).

## [0.6.0-rc.1] - 2026-12-13

Bản thử của 0.6.0; nội dung ở mục [0.6.0] ngay dưới.

## [0.6.0] - 2026-12-13
<!-- [2026-12-13 01:48 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — tóm tắt bản phát hành -->

Cắt từ `dev` (gộp `main`). Bỏ qua theo quyết định của chủ dự án, **không phải đã đạt**: chạy thử bản rc ≥ 3 ngày làm việc; diagnostics trên bản sao ẩn danh dữ liệu thật. Cổng G4 mới đạt phần runtime; phần nghiệp vụ là nợ ghi ở `docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B4-PARITY.md` §9.

### Thêm
- <!-- [2026-12-13 02:51 AM Johnny Chu - Chu Hoàng Anh] BAS-12 — khuôn tài liệu --> Khuôn tài liệu chung `bizcity:khung@1`: bảng ánh xạ ở `docs/architecture/README.md`, bản đồ năng lực lõi ở `docs/CAPABILITY-MAP.md`; liên kết canon chung trỏ về bizcity-platform. Không đổi mã.
- Máy bán: thu nợ từng đơn, hàng chờ hoá đơn (BH27), đơn online hẹn lại, thẻ kho, quà Z theo chương trình. Mua hàng: bảng giá mua MH38, đổi trả theo hợp đồng, Ghi sổ / Bỏ ghi sổ chứng từ mua, hoá đơn thay thế / điều chỉnh, cột Z trên dòng phiếu. Bảng giá bán tự động theo tỷ lệ lãi; biểu đồ bán hàng BH29; bảng lương tính thử.
### Đổi
- Máy chủ chỉ còn chạy trên Universal App Runner (lõi open-silk 0.8.0, bản chính thức — đổi từ beta.21 sau rc.4, chủ dự án quyết 13/12; bốn thư viện fastify, kysely, zod, pg là peerDependencies, app cài một bản mỗi thứ). <!-- [2026-12-13 11:30 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — lõi 0.8.0 --> `bizcity` là CLI của lõi, lệnh kế toán trùng tên chuyển thành `bizcity ketoan …`. Gói của app đổi sang `@ketoan/*`.
### Sửa
- Khôi phục và lùi phiên bản: cách cũ (`gunzip | psql` đè lên CSDL đang có) làm **nhân đôi dữ liệu** khi lùi từ bản mới hơn mà vẫn báo thành công, và làm mất chủ sở hữu của bảng module. Thay bằng `./scripts/sao-luu.sh --khoi-phuc <tệp>`. Bản sao lưu tạo từ 0.6.0 tự từ chối bị nạp đè; CSDL đã lỡ nhân đôi thì `--khoi-phuc` đưa về đúng.
- Cài mới từ bộ phát hành kèm công ty mẫu: job `db-migrate` không còn sập sau khi nạp dữ liệu mẫu (lỗi phát sinh khi chuyển sang Universal App Runner, chưa có trong bản nào đã phát hành).
- Xem thêm chi tiết theo tính năng bên dưới.
### Thay đổi định khoản
- Bản này **chưa rà riêng khác biệt tình huống mẫu** cho các tính năng mua hàng / bill Z mới. Bút toán đã ghi không đổi. Đối chiếu số trên bản sao trước khi dùng cho sổ thật.
### Nâng cấp cần làm
- Sao lưu trước (`./scripts/sao-luu.sh`), chạy job `db-migrate` (migration app 0229–0242 và migration module `pos`, `nhan-su`).
- **Nâng từ 0.5.0: đừng làm theo lệnh lùi mà `cap-nhat.sh` in ra** (vẫn là script 0.5.0, in cách nạp đè). Cần lùi thì: `docker compose stop api`, `./scripts/sao-luu.sh --khoi-phuc <tệp vừa sao lưu>` (trước khi đổi mã), rồi mới `git checkout` bản cũ và `docker compose up -d --build`.
- Bỏ `KETOAN_RUNTIME=cu` nếu còn trong `.env`. Lùi: cài lại 0.5.0 **và** khôi phục bản sao lưu trước nâng cấp.
### Bảo mật
- Ép `unzipper` 0.12.5 (GHSA-2756-j7rr-9464, kéo theo từ `exceljs` ở web).

### Chi tiết theo tính năng

<!-- [2026-12-13 01:32 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-4: gỡ runtime cũ -->
### Đổi
- **Máy chủ chỉ còn một đường chạy: Universal App Runner** (`dist/main-uar.js`). Đã gỡ `main.ts`, `npm run start:cu` / `dev:cu` và đường lùi `KETOAN_RUNTIME=cu`.
- `/api/v1/system/health` và `/health/ready` do lõi trả (`data.status`, `data.state`); thông tin bản cài (chế độ sổ, nhãn môi trường, phiên bản) đọc ở `GET /api/v1/system/info`.

### Nâng cấp cần làm
- Nếu `.env` có `KETOAN_RUNTIME=cu`: bỏ dòng đó, nếu không container API dừng và báo lý do. Cần lùi thì cài lại bản phát hành trước và khôi phục bản sao lưu.
- Giám sát nào đọc `bookMode` / `envLabel` từ route health: chuyển sang `GET /api/v1/system/info`.

### Lệnh `bizcity` là CLI của lõi; lệnh kế toán cắm vào (PHASE-046 · S046-7) <!-- [2026-12-13 01:19 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7 -->

- **Đổi:** `bizcity module new | check | list`, `bizcity migrate`, `bizcity doctor` của open-ketoan chuyển thành `bizcity ketoan …`; lệnh kế toán khác giữ nguyên tên. Lệnh không có `ketoan` nay là lệnh của lõi.
- **Thêm:** các lệnh lõi (`status`, `repair`, `instance`, `template`…) · **Sửa:** — · **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci`; sửa script riêng đang gọi năm lệnh đã đổi tên · **Bảo mật:** —

<!-- [2026-12-12 11:45 AM kiennt] NT-KHO-014 — hộp Nhận hàng chuyển kho: không xô bảng khi gõ (đóng góp) -->
### Sửa
- **Nhận hàng chuyển kho (KHO01):** gõ Thực nhận ở dòng đầu không còn chèn dải cảnh báo đẩy bảng xuống (cú bấm kế tiếp từng rơi nhầm dòng trên). Dải báo luôn có sẵn, đổi chữ theo nhận đủ / nhận thiếu / nhận thừa; nhận thừa báo đỏ ngay; số thiếu viết kiểu Việt (9,75).

<!-- [2026-12-12 11:00 AM kiennt] TAI-LAI — tải lại trang nhảy về Tổng quan (đóng góp) -->
### Sửa
- **Tải lại trang không còn nhảy về Tổng quan:** thẻ đã mở được nhớ lại sau khi tải trang; thẻ trỏ tới đường dẫn không còn màn (màn đổi tên / xoá) trước đây kéo cả ứng dụng về Tổng quan. Nay thẻ như vậy được bỏ khi khôi phục; đường dẫn cũ `/kho/van-hanh` chuyển sang `/kho/kiem-soat-noi-bo` (KHO12).
<!-- [2026-12-10 kiennt] NT-KHO-015 — KHO12 Kiểm soát nội bộ (đóng góp) -->
### Thêm
- **KHO12 Kiểm soát nội bộ** (NT-KHO-015), menu Báo cáo kho, chỉ xem:
  - **Cận date**: lô còn tồn theo chi nhánh · phân kho, hạn ≤ 30 / 15 / 7 ngày hoặc đã hết hạn;
  - **Điều chuyển trong kỳ** (mặc định hôm nay): từng dòng kèm lô / hạn dùng đã xuất, SL xuất / nhận, trạng thái;
  - **Lệch điều chuyển**: nhận thiếu (kèm phiếu trả), từ chối nhận, hàng đi đường quá N ngày.
  - API chỉ đọc `GET /api/v1/kho/van-hanh/dieu-chuyen`, `/lech`. Không migration.

<!-- [2026-12-11 08:00 AM kiennt] NT-MH-059 — cột Đơn giá theo hợp đồng trên đơn đặt / phiếu nhập (đóng góp) -->
- **Đơn đặt hàng / phiếu nhập mua theo hợp đồng (NT-MH-059):** cột **Đơn giá theo hợp đồng** ngay sau Đơn giá chưa thuế — giá của đúng hợp đồng đang chọn (giá đơn vị → đơn vị cấp trên → giá Công ty), quy ĐVT và loại giá của dòng; lệch đơn giá thì ô đổi màu, di chuột thấy chênh lệch; hợp đồng chưa khai giá thì "—". Phiếu không theo hợp đồng không hiện cột.

### Đổi
<!-- [2026-12-11 08:00 AM kiennt] MH29 — thứ tự khai báo hợp đồng (đóng góp) -->
- **Hợp đồng mua hàng (MH29):** thứ tự phần khai báo đổi thành 1 Thông tin hợp đồng → 2 **Phạm vi áp dụng** → 3 **Giá và chính sách** (chọn đơn vị thực hiện trước rồi mới khai giá / chính sách cho đơn vị). Hợp đồng mới: nút "Ghi hợp đồng" ở phần Phạm vi áp dụng, khai giá sau khi ghi.

### Gói của app đổi sang `@ketoan/*`: `ui-kit`, `kernel`, `vn-rulepacks`, `cli` (PHASE-046 · S046-17, Q046-2) <!-- [2026-12-09 12:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-17 -->

- **Đổi:** bốn gói cục bộ đổi tên `@bizcity/ui-kit` → `@ketoan/ui-kit`, `@bizcity/kernel` → `@ketoan/kernel`, `@bizcity/vn-rulepacks` → `@ketoan/vn-rulepacks`, `@bizcity/cli` → `@ketoan/cli` — scope `@bizcity/*` để cho gói lõi open-silk, tránh va tên khi lõi phát hành `@bizcity/cli` / gói UI. Chỉ đổi tên (import, `package.json`, `npm -w`, Dockerfile, CI, khung `templates/starter-module`), không đổi mã chạy. Bằng chứng kiểm chuẩn (Conformance Engine, `selfcheck --certify`) ghi `target.package: "@ketoan/kernel"`. Lệnh `bizcity` giữ tên. `@bizcity/mua-hang-domain` đổi sau (S045-7). Module nhân sự (`modules/nhan-su`, PHASE-044 đang làm) chưa đổi: tạm dùng gói chuyển tiếp `packages/ui-kit-chuyen-tiep` (tên `@bizcity/ui-kit`, chỉ `export *` từ `@ketoan/ui-kit`), xoá khi nhân sự đổi tên.
- **Thêm:** — · **Sửa:** — · **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci`; module ngoài repo import `@bizcity/ui-kit` / `@bizcity/kernel` đổi sang `@ketoan/*` · **Bảo mật:** —
- **Đổi (13/12):** xoá gói chuyển tiếp `@bizcity/ui-kit` (tạm cho module nhân sự, nay đã đổi tên). Module ngoài repo còn import `@bizcity/ui-kit` phải đổi sang `@ketoan/ui-kit`. <!-- [2026-12-13 01:02 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-17 -->

## [0.5.0] - 2026-12-10
<!-- [2026-12-10 07:27 PM Johnny Chu - Chu Hoàng Anh] CAT-0.5.0 — chuyển [Chưa phát hành] thành 0.5.0 (chủ dự án 2026-12-10, bước 5: cắt ngay, không chờ #1223); tóm theo PR / commit từ v0.4.1 -->
Bản ổn định 0.5.0, cắt từ `dev` (gộp `main`) ngày 2026-12-10, **không qua bản thử rc** và **chưa gồm** đợt đổi tên bốn gói app sang `@ketoan/*` (#1223, còn mở). Ứng dụng chạy trên lõi open-silk **0.8.0-beta.16** (0.4.1: beta.13).

### Thêm · Đổi · Sửa
- Mục chi tiết của người đóng góp ở phần **Chi tiết theo tính năng** bên dưới. Nhiều thay đổi máy bán / kho / lõi vào `dev` bằng commit thẳng; phần tóm ghi theo PR, commit và migration. Các nhóm chính:
  - **Máy bán (module `pos`):** nhân viên lập đơn — chứng từ bán / trả gửi sổ kèm nhân viên (NT-BH-105); BH17 khối Tính năng máy bán — sửa khách, xem tồn cửa hàng cùng chi nhánh / vùng, quà tay / giảm tay (NT-BH-106); shop nhận duyệt / từ chối đề nghị điều chuyển trên máy bán (NT-BH-107); **bán ghi nợ tại máy bán** — công tắc BH17, thu nợ tại quầy, chốt ca tách Ghi nợ / Thu nợ (NT-BH-108, `pos` `0020`); **đơn online** — cổng API cho bot (khoá `pos:online`), vòng đời Mới → Đã xác nhận → Đang giao → Hoàn tất / Huỷ, hội thoại, khiếu nại (NT-BH-109, `pos` `0021`, `0022`); bill có logo + website / Facebook (NT-BH-113) — #1267.
  - **Kho:** KHO04 Đề nghị điều chuyển theo khung chung, Duyệt tách khỏi lập phiếu chuyển kho, phiếu lập nháp, ô Kho nhập (NT-KHO-012, NT-KHO-013, `de-nghi-dieu-chuyen` `0002`, #1237); chuyển kho nhận thiếu — phiếu chuyển trả nháp đúng lô / hạn dùng (NT-KHO-014, `0228`, #1238).
  - **Mua hàng:** sửa tay Thành tiền / Tiền thuế của dòng cho khớp hoá đơn GTGT (NT-MH-055, #1240); ô chọn đơn vị giới hạn theo Phạm vi áp dụng của hợp đồng (NT-MH-056, #1289).
  - **Đăng nhập, người dùng, vai trò qua lõi (PHASE-046 S046-5d-2):** `/auth/*` chạy `core.auth.*` — phiên 30 phút + vé làm mới trong cookie HttpOnly khi trình duyệt ở ngữ cảnh an toàn (https / localhost), http qua LAN giữ khuôn cũ (#1195); `/users` chạy `core.users.*` — mật khẩu tạm một lần, khoá / mở khoá có lý do (#1203); `/roles` và gán vai chạy `core.roles.*`, bộ kiểm phạm vi cho gán vai (#1210, #1231). Khuôn cũ giữ một bản, trả header `Deprecation`.
  - **Giao diện lõi:** chuông thông báo của lõi trên thanh trên cùng, bỏ mục Thông báo ở thanh mép phải (S046-5e-1, #1270); Loading / ErrorBox / Empty vẽ bằng gói UI lõi, nối token `bz-*` với màu của app (S046-9a, #1257).
  - **UIF:** nạp bảy loại vật phẩm lúc khởi động, đường vàng qua cổng ghi lõi (UIF-KT-2, #1279); khai `ketoan.nguyen_lieu` (raw_material) ở tầng UIF (UIF-U4, #1297).
  - **Lõi:** open-silk beta.13 → beta.16 — beta.14 (L-200: `last_used_at` khoá API không còn unhandled rejection, #1208), beta.15 (Item Serial, migration lõi `0025` áp sau migration app, #1239), beta.16 (L-202, #1232).
  - **Công cụ:** bảng việc, `ky-dau`, `tien-do-phase` dùng bản chung của bizcity-platform (S046-9h-1, 9h-2, 9h-2b — #1280, #1292, #1301); hook trước khi đẩy chặn sổ nợ UIF tăng; đo nợ chuẩn theo PR / phần mã / người (PHASE-040 B14, #615).
  - **Test:** tiêm lỗi P12 lúc khởi động và giữa giao dịch ghi sổ, hai đường (B4c-1, B4c-2 — #1218, #1232); fixture số dư tháng 10 và digest tác động CSDL, hai đường cùng digest (S045-4, B4b — #1295, #1300); `uar-events` hết chập chờn (#1284).

### Thay đổi định khoản (K2+) — áp cho chứng từ ghi sau khi cập nhật; bút toán cũ không đổi
- **Bán ghi nợ tại máy bán (NT-BH-108, khi bật công tắc BH17):** phần khách chưa trả để Nợ 131 mở theo khách thay vì thu đủ tại quầy; thu nợ tại quầy là một phiếu thu tiền khách đối trừ các phiếu bán còn nợ, cũ trước.
- **Đơn online (NT-BH-109):** ghi sổ lúc đơn **Hoàn tất**; đơn Mới / Đã xác nhận / Đang giao / Huỷ không lên sổ.
- **Phiếu mua sửa tay Thành tiền / Tiền thuế dòng (NT-MH-055):** bút toán và công nợ theo số sau sửa.
- **Chuyển kho nhận thiếu (NT-KHO-014):** bên nhận nhập đủ số xuất, phần lệch đi bằng phiếu chuyển trả về bên chuyển; hàng đang chuyển (1579 / 13681) không còn treo phần lệch.

### Nâng cấp cần làm
- **Chung:** sao lưu rồi chạy `scripts/cap-nhat.sh`; `npm ci` (gói lõi beta.16); dựng lại ảnh api + web.
- **Migration của app:** `0228_chuyen_kho_tra_nhan_thieu.sql` (thêm cột `stock_transfer_docs.return_of_id`).
- **Migration của module:** `pos` `0020_debt_collections.sql`, `0021_online_orders.sql`, `0022_online_orders_flow.sql`; `de-nghi-dieu-chuyen` `0002_kho_nhap_va_da_duyet.sql` (đề nghị trạng thái "approved" nay đọc là **Đã duyệt**, chưa lập phiếu chuyển kho).
- **Migration của lõi:** `0025_platform_item_serials.sql` (beta.15), áp sau migration của app.
- **Đăng nhập:** trình duyệt ở https / localhost chuyển sang phiên lõi (vé làm mới trong cookie `bizcity_rt`). Ứng dụng gọi API theo khuôn cũ vẫn chạy, nhận header `Deprecation`.
- **Máy bán:** "Bán ghi nợ tại máy bán" mặc định tắt (`bizcity.pos.feature_sell_on_credit`); đơn online nằm sau công tắc BH17 khối ⑦; bật ở BH17. Bot đơn online dùng khoá API quyền `pos:online`.

### Bảo mật
- **Phiên đăng nhập của lõi:** vé truy cập 30 phút, vé làm mới trong cookie HttpOnly, đăng xuất thu hồi phiên; người dùng tạo mới nhận mật khẩu tạm một lần và phải đổi khi đăng nhập lần đầu (#1195, #1203).
- **Gán vai:** bộ kiểm phạm vi — chi nhánh / kho / vùng được gán phải thuộc đơn vị (#1231).
- **Đơn online:** cổng API cho bot cần khoá riêng quyền `pos:online`.

### Lỗi đã biết
- **Migration `0228` đổi dấu vân sau khi đã chạy ở CSDL dev:** dấu duyệt của chủ dự án thêm vào đầu tệp ở `b658b046` (chỉ chú thích, câu lệnh SQL không đổi). CSDL nào đã áp `0228` trước commit đó (chỉ CSDL dev / thử; `0228` chưa từng có trong bản phát hành) dừng khi khởi động: "Migration đã áp bị sửa nội dung: 0228_chuyen_kho_tra_nhan_thieu.sql". Cách xử lý: dựng lại CSDL đó. Bản cài từ 0.4.1 không bị.
- **Không qua bản thử rc** (`docs/ops/RELEASE.md` §3 bước 4); chủ dự án chọn ngày 2026-12-10.
- **Chưa gồm đổi tên bốn gói app sang `@ketoan/*`** (#1223, S046-17).
- **Như 0.4.x:** chưa chạy diagnostics trên bản sao ẩn danh dữ liệu thật (cổng 2); `unzipper` qua `exceljs` ở gói web (không khai thác được, xem 0.4.0); CI GitHub không chạy (tài khoản khoá vì thanh toán) — mọi cổng đo trên máy cục bộ, kết quả trong `evidence.txt`.
- **Đường khởi động UAR** (chưa mặc định): Bàn soi trên đường UAR vẫn ẩn lượt bị từ chối ở bước kiểm dữ liệu (open-silk#561).
- **Bộ test đầy đủ:** "Worker exited unexpectedly" (4 lần) khi chạy cả bộ trên máy nặng, không gắn với tệp test đỏ nào; nguyên nhân chưa rõ.
- **Commit có dòng attribution AI:** một số commit máy bán vào `dev` bằng commit thẳng có dòng `Co-Authored-By` của trợ lý AI, trái R-NO-AI-ATTRIBUTION (#709); không viết lại lịch sử nhánh chung.

### Chi tiết theo tính năng
<!-- [2026-12-10 kiennt] NT-MH-056 — ô chọn đơn vị giới hạn theo phạm vi hợp đồng mua (đóng góp) -->
#### Đổi
- **Hợp đồng mua hàng: ô chọn đơn vị chỉ hiện đơn vị trong Phạm vi áp dụng** (NT-MH-056).
  - Áp ở Giá và chính sách, ô Chi nhánh áp dụng của form chính sách, ô chi nhánh lập / nhận của phiếu đặt hàng chọn hợp đồng.
  - Cấp cha ngoài phạm vi hiện mờ; đơn vị đã chọn từ trước vẫn hiện để bỏ chọn.
  - Đổi phạm vi mà giá / chính sách đã khai cho đơn vị ngoài phạm vi: cảnh báo, vẫn ghi. Không migration, không đổi API.
<!-- [2026-12-10 kiennt] NT-MH-055 — sửa thành tiền / thuế dòng mua theo hoá đơn (đóng góp) -->
#### Thêm
- **Phiếu mua: sửa tay Thành tiền chưa thuế và Tiền thuế của dòng** cho khớp hoá đơn GTGT khi lệch làm tròn (NT-MH-055).
  - Đổi SL / giá / CK / thuế suất thì về số tính. Lệch quá SL của dòng chỉ cảnh báo.
  - Không migration; bút toán, công nợ theo số sau sửa.
<!-- [2026-12-10 kiennt] NT-KHO-012, NT-KHO-013 — KHO04 theo khung giao diện chung; Duyệt tách khỏi lập phiếu chuyển kho, phiếu lập nháp, kho nhập (đóng góp) -->
#### Đổi
- **KHO04 Đề nghị điều chuyển theo khung giao diện chung** (NT-KHO-012): thanh nút một hàng, bảng gọn, phiếu toàn màn mở ở chế độ xem như KHO01. Cùng đường dẫn, cùng quyền.
- **Đề nghị điều chuyển: Duyệt tách khỏi lập phiếu chuyển kho** (NT-KHO-013):
  - Trạng thái mới **Đã duyệt**.
  - Nút Duyệt · Duyệt kiêm tạo phiếu chuyển kho · Tạo phiếu chuyển kho.
  - Phiếu KHO01 lập từ đề nghị là **nháp**, mở ở Chuyển kho để sửa rồi mới duyệt xuất.
  - Đề nghị có thêm ô **Kho nhập**; module có migration `0002`.
<!-- [2026-12-10 kiennt] NT-KHO-014 — chuyển kho nhận thiếu: phiếu trả nháp đúng lô (đóng góp) -->
- **Chuyển kho nhận thiếu (NT-KHO-014):**
  - Bên nhận nhập đủ số xuất. Phần lệch tự thành **phiếu chuyển trả nháp** về bên chuyển, đúng mã, số lượng, lô và hạn dùng (lô xuất sau cùng trả trước).
  - Hàng đang chuyển (1579 / 13681) không còn treo phần lệch.
  - Migration `0228` thêm cột `stock_transfer_docs.return_of_id`.

## [0.4.1] - 2026-12-10
<!-- [2026-12-10 12:56 AM Johnny Chu - Chu Hoàng Anh] CAT-0.4.1 — bản vá từ v0.4.0: sửa đỏ của bộ test đầy đủ chạy xong sau khi gắn thẻ 0.4.0; cắt từ main, không lấy việc mới trên dev -->
Bản vá của 0.4.0, cắt từ `main` (không gồm việc mới trên `dev` sau 0.4.0). Sửa các lỗi mà bộ test đầy đủ tìm ra sau khi gắn thẻ 0.4.0 (`evidence.txt` của 0.4.0). Lõi open-silk vẫn **0.8.0-beta.13**.

### Thêm · Đổi · Sửa
- **Sửa — bật riêng phân hệ Mua hàng thì API không khởi động:** kiểm kê (KHO02) và phiếu nhập / xuất kho lập ở Kho (KHO08 / KHO09) lắp ở phần hàng hoá dùng chung (GOODS), nhưng quyền `kho:kiem-ke-*`, `kho:dieu-chinh-*` chỉ có khi bật Kho (NT-KHO-010, NT-KHO-011) ⇒ khởi động báo "Action khai quyền chưa đăng ký". Hai nhóm route dời về phân hệ Kho. Cài bật mọi phân hệ (mặc định) không bị ảnh hưởng.
- **Sửa — manifest Mua hàng khai thiếu action `mua-hang.purchase.settings.simple-receipt`** (bật / tắt nhập mua trực tiếp).
- **Test:** `uar-assemble` dựng đường UAR như `createServer` của lõi (lõi gắn action đọc Bàn soi; đường UAR thật đã có route, chỉ test thiếu); hai test mua hàng khai phân kho theo luật hàng hoá bắt buộc phân kho; `phan-he` kiểm tắt Kho thì không có route phiếu kho.
- **Đính chính ghi chú 0.4.0:** "đường UAR thiếu route Bàn soi" là sai — `createServer` của lõi gắn sẵn; lỗi nằm ở test.

### Thay đổi định khoản (K2+) — áp cho chứng từ ghi sau khi cập nhật; bút toán cũ không đổi
- Không có.

### Nâng cấp cần làm
- Không có migration. Từ 0.4.0: `npm ci` (chỉ đổi số bản) và dựng lại ảnh api.

### Bảo mật
- Không có.

### Lỗi đã biết
- Như 0.4.0 (không qua rc, chưa chạy diagnostics bản sao ẩn danh, `unzipper` qua `exceljs`, CI GitHub không chạy).
- **Test chập chờn:** `uar-events` (đường UAR, S045-22) đôi khi đỏ khi chạy cả bộ lúc máy nặng (sự kiện còn `pending`); chạy riêng đạt.
- **Cổng đo trên máy cục bộ:** typecheck đạt; 44 tệp test liên quan (6 tệp đỏ của 0.4.0 + kho / phân quyền / màn hình) đạt, trừ `uar-events` chập chờn ở trên; kết quả trong `evidence.txt`.

## [0.4.0] - 2026-12-09
<!-- [2026-12-09 11:35 PM Johnny Chu - Chu Hoàng Anh] CAT-0.4.0 — chuyển [Chưa phát hành] thành 0.4.0 (chủ dự án 2026-12-09: "merge dev vào main và phát hành", chọn ổn định ngay, không qua rc); phần tóm gom từ v0.3.0..main sau #1192, gồm cả commit đẩy thẳng vào dev chưa có mục -->
Bản ổn định 0.4.0, cắt từ `main` sau #1192 (dev → main, 2026-12-09). Chủ dự án chọn phát hành ổn định ngay, **không qua bản thử rc** (xem Lỗi đã biết). Ứng dụng chạy trên lõi open-silk **0.8.0-beta.13** (0.3.0: beta.7).

### Thêm · Đổi · Sửa
- Mục đủ sáu nhãn ở phần **Chi tiết theo tính năng** bên dưới. Nhiều thay đổi kho / mua hàng / tài sản vào `dev` bằng commit thẳng (không qua PR) và chưa có mục chi tiết; phần tóm dưới đây ghi theo commit và migration, người giữ mã rà lại được. Các nhóm chính:
  - **Kho:** phiếu nhập / xuất kho vào sổ chứng từ chung, dải số riêng NK / XK (`0214`, `0215`); nhập trước – mua sau (`0217`); bỏ "xuất trước lập bán sau" — hàng chưa hoá đơn chuyển xuống cửa hàng bằng phiếu chuyển kho lý do KHONG-HD (`0219`); thanh lý CCDC / tài sản bằng phiếu xuất lý do THANH-LY (`0218`); chứng từ nghiệp vụ tự kiêm nhập / xuất kho, bỏ phiếu kho con trong sổ chứng từ (`0227`, tài liệu nghiệp vụ 52); phiếu lập ở Kho phải duyệt (NT-KHO-010); vai Nhân viên làm thủ kho (NT-KHO-011, #1141); khung chung KHO01 / KHO02 / KHO08 / KHO09 (#1115, #1142).
  - **Mua hàng, danh mục, tài sản:** mục đích mua còn 4 — Hàng hoá · CCDC · TSCĐ · Chi phí (`0224`); hạch toán từng dòng trên phiếu mua, cột TK kho / TK công nợ / TK thuế GTGT trên lưới (ACC41, MH22); thưởng / chiết khấu sau mua có Loại khoản (tài liệu nghiệp vụ 46); trả tiền NCC nối "Thanh toán cho" phiếu được trả (`0221`); nhóm hàng cấp 1 cố định, mã linh động, thôi dùng Loại hàng DM20 (`0222`); định danh `seri_item_id` cho mỗi thẻ CCDC / TSCĐ, mua N cái = N thẻ (`0223`, `0225`); phương pháp phân bổ theo ngày / đều theo tháng (`0226`); mua TSCĐ / CCDC "Chờ ghi tăng" (NT-MH-053, #1144); "chi phí trả trước" đổi tên hiển thị "chi phí chờ phân bổ" (`0216`); mua hàng theo khung chung (#1143, #1163, #1165).
  - **Bán hàng / máy bán:** BH18 ba thẻ Tổng quan · CTKM · Báo cáo, chi nhánh dạng cây theo quyền (NT-BH-096, 097, 099 — #1027, #1029, #1035, #1041, #1048); chặn tặng thừa, cảnh báo tặng thừa / dòng giá 0, Nhật ký thay đổi CTKM (NT-BH-100, #1083); bấm phiếu mở chứng từ kế toán (NT-BH-104, #1087); ngày / giờ dd/mm/yyyy, 24 giờ trên toàn app (NT-BH-098, NT-BH-103, O-NGAY — #1032, #1051).
  - **Nhân sự (module mới `nhan-su`):** hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động, bảng lương tính thử chưa ghi sổ (PHASE-044 B1–B2, #1138).
  - **Lõi, app mỏng, UAR, Bàn soi:** lõi 0.8.0-beta.7 → beta.13 (#1074, #1122, #1159); chỉ `package.json` gốc ghim lõi (#1127, #1140); app mỏng PHASE-046 — bỏ mã chết, thư viện / MCP / ứng dụng / trợ giúp / mẫu in / hồ sơ in dùng bản của lõi, khoá API và thông báo qua action của lõi, migration lõi 0021 – 0024 (#1061, #1126, #1134, #1155, #1171, #1172, #1183); UAR PHASE-045 — khối runner + `bizcity.lock.json`, lock ở bước build / chạy, `/api/v1/system/info`, sự kiện chạy thật, health theo khuôn, bộ test hai đường (#1071, #1078, #1095, #1103, #1136, #1159); gói phát hành độc lập (#1116); Bàn soi bước 2 – 4: thanh soi trong app, nút "Mở Bàn soi" ở khay mã tra cứu (#1146, #1189).
  - **Công cụ:** script ẩn danh bản sao CSDL (#1037); cổng đo app mỏng (#1079).
  - **Sửa:** react-router-dom 6.30.6 → 7.18.7 (#1042); lượt bị từ chối ở bước kiểm dữ liệu soi được ở Bàn soi (#1189).

### Thay đổi định khoản (K2+) — áp cho chứng từ ghi sau khi cập nhật; bút toán cũ không đổi
- **Thanh lý CCDC / tài sản bằng phiếu xuất kho lý do THANH-LY (`0218`):** Nợ 8111 / Có TK kho theo giá vốn.
- **Ghi giảm tài sản (tài liệu nghiệp vụ 50):** loại Thông thường / Bất thường (8111); thu thanh lý mặc định Nợ 1111; gợi ý ghi giảm cộng phần trích của tháng ghi giảm vào luỹ kế (trước đây trích trùng, 214 / 242 không về 0).
- **Thưởng / chiết khấu sau mua (tài liệu nghiệp vụ 46):** Loại khoản "Giảm giá hàng mua" ghi Có 156, phần hàng đã bán tự chia sang 632; "Hỗ trợ không gắn hàng" ghi Nợ 331 / Có 711.
- **Mua TSCĐ / CCDC "Chờ ghi tăng" (NT-MH-053):** lúc mua Nợ 2411; lập thẻ sau Nợ 211 / 242 / Có 2411.
- **Phiếu mua hạch toán theo dòng (ACC41, MH22):** mỗi dòng ghi sổ theo TK kho / TK công nợ / TK thuế GTGT đã chọn trên lưới; mục đích Hàng hoá chọn TK kho trên dòng (nhóm TK kho `15`, trước `156`, `0224`).
- **Phiếu nhập / xuất kho lập ở Kho (NT-KHO-010):** ghi sổ lúc Duyệt thay vì lúc Ghi; định khoản không đổi.
- **Không đổi bút toán:** `0227` chỉ gỡ phiếu kho con trong sổ chứng từ — tồn, thẻ kho, giá vốn, lô vẫn đọc `inventory_movements`; `0216`, `0220` chỉ đổi tên.

### Nâng cấp cần làm
- **Chung:** sao lưu rồi chạy `scripts/cap-nhat.sh`; `npm ci` (gói lõi beta.13); dựng lại ảnh api + web.
- **Migration của app (14 tệp, tới `0227`):** `0214_phieu_nhap_xuat_kho_vao_so_chung_tu.sql`, `0215_so_rieng_phieu_kho.sql`, `0216_doi_ten_chi_phi_cho_phan_bo.sql`, `0217_kho_nhap_truoc_xuat_truoc.sql`, `0218_kho_ly_do_thanh_ly.sql`, `0219_kho_bo_xuat_cho_ban.sql`, `0220_mua_ccdc_su_dung_ngay.sql`, `0221_tra_tien_ncc_thanh_toan_cho.sql`, `0222_nhom_hang_co_dinh_ma_linh_dong.sql`, `0223_seri_item_id_doi_tuong.sql`, `0224_muc_dich_mua_4_loai.sql`, `0225_seri_item_id_so_chung_tu_tai_san.sql`, `0226_phuong_phap_phan_bo.sql`, `0227_chung_tu_kiem_nhap_xuat.sql`.
- **Migration của module:** `pos` `0019_promo_alerts_qua_vuot.sql` (#1083); `nhan-su` `0001_mod_nhan_su.sql` (module mới, #1138).
- **Migration của lõi:** 0021 – 0024 (beta.12 / beta.13; app tự chạy 0021 + 0022 — #1171; 0024 ghi "đã có" trên CSDL kế toán — #1126).
- **Dữ liệu bị đổi:** `0227` **xoá** các phiếu nhập / xuất kho con đã sinh từ mua, bán, trả, chuyển kho, điều chỉnh trong sổ chứng từ (HT18) cùng liên kết của chúng — sổ kho không đổi; `0223` gán `seri_item_id` cho thẻ cũ và chuyển thẻ chế độ `unit` có số lượng > 1 sang `quantity`; `0224` ngừng dùng (không xoá) mục đích mua thừa và đổi mục đích của loại hàng; `0219` tắt lý do xuất "Xuất bán chưa có chứng từ". **Sao lưu trước khi cập nhật.**
- **Quyền:** xem mục NT-KHO-010 và NT-KHO-011 bên dưới (cấp quyền kho cho vai đang dùng; muốn Kế toán tiếp tục quyết định xử lý kiểm kê thì cho đích danh ở HT12).

### Bảo mật
- **Phụ thuộc:** `react-router-dom` 7.18.7 (#1042) — vá lỗ hổng mức cao còn mở ở 0.3.0.
- **Quyền kiểm kê** nâng lên rủi ro cao (NT-KHO-011).
- **Khoá API** kiểm qua `API_KEY_ACTIONS` của lõi (#1155).
- **Bàn soi** chỉ chạy khi bật, cần quyền `devtools:read`, che mã đơn vị.

### Lỗi đã biết
- **Cổng đo trên máy cục bộ (không phải CI):** `npm ci`, build, typecheck đạt; selfcheck `--self-test` và `--strict` ĐẠT (bỏ 32 mục nợ đã hết khỏi baseline); kiểm nâng cấp `v0.3.0` → bản này ĐẠT (16 migration áp lên dữ liệu 0.3.0, diagnostics 50 đạt · 9 cảnh báo · 0 không đạt); khoá migration `0214`–`0227`; bộ test PostgreSQL chạy đủ — kết quả trong `evidence.txt` của bản phát hành.
- **Không qua bản thử rc:** `docs/ops/RELEASE.md` §3 bước 4 đòi bản minor chạy rc ít nhất 3 ngày làm việc ở một bản cài thử trước khi gắn ổn định. Chủ dự án chọn ngày 2026-12-09 bỏ bước này.
- **Chưa chạy diagnostics trên bản sao ẩn danh dữ liệu thật** (cổng 2). Script có sẵn (#1037).
- **npm audit (mức cao, 2 mục cùng một gốc):** `unzipper` ≤ 0.12.3 (Zip Slip, ghi tệp ra ngoài thư mục khi giải nén) qua `exceljs` 4.4.0, chỉ ở gói web. Ứng dụng chỉ đọc tệp Excel trong trình duyệt bằng bộ đọc luồng của `exceljs`, không giải nén ra đĩa, nên không khai thác được. Bản vá là `unzipper` 0.12.x, đổi API dưới `exceljs`; chưa nâng ở bản này.
- **CI GitHub không chạy** (tài khoản GitHub khoá vì thanh toán); mọi cổng đo trên máy cục bộ.
- **Đường khởi động UAR** (chưa mặc định): Bàn soi trên đường UAR vẫn ẩn lượt bị từ chối ở bước kiểm dữ liệu — lỗi ở lõi (open-silk#561); đường mặc định đã sửa (#1189).
- **Nhiều thay đổi kho / mua hàng / tài sản chưa có mục chi tiết sáu nhãn** (vào `dev` bằng commit thẳng); phần tóm ở trên ghi theo commit và migration.

### Chi tiết theo tính năng

### Mua TSCĐ / CCDC cách "Chờ ghi tăng": Nợ 2411, lập thẻ sau (NT-MH-053) <!-- [2026-12-09 kiennt] NT-MH-053 -->

- **Thêm:** phiếu mua mục đích TSCĐ / CCDC / chờ phân bổ có ô **Cách ghi tăng** (Ghi tăng ngay / Chờ ghi tăng). Chờ ghi tăng: dòng Nợ TK chi tiết đầu 2411, duyệt không cần thẻ. Phân hệ Tài sản lập thẻ dần từ dòng 2411 (cột Cách, Còn lại), mỗi thẻ một phiếu kế toán ghi tăng; nút **Chờ ghi tăng (n)** ở ACC28 / ACC22 / ACC23 xem số dư chờ ghi tăng đến ngày, đối chiếu số dư 2411 trên Sổ cái (`GET /api/v1/assets/pending-increase`).
- **Đổi:** xoá thẻ lập từ dòng 2411 thì huỷ (đảo) phiếu ghi tăng của thẻ; bỏ duyệt phiếu mua Chờ ghi tăng đã có thẻ bị chặn.
- **Sửa:** — · **Thay đổi định khoản:** thẻ lập từ dòng Nợ 2411 sinh bút toán Nợ TK nguyên giá / chờ phân bổ của thẻ / Có 2411 (thẻ từ dòng 211 / 242 như cũ, không sinh bút toán). CCDC / chờ phân bổ Chờ ghi tăng giữ thuế đầu vào thường.
- **Nâng cấp cần làm:** — (không migration; cần TK chi tiết 2411 trong hệ thống tài khoản, có sẵn trong bộ mẫu).

### Quyền thủ kho cho vai Nhân viên; quyết định kiểm kê theo đúng vai (NT-KHO-011) <!-- [2026-12-09 kiennt] NT-KHO-011 -->

- **Thêm:** vai Nhân viên có quyền xem / lập phiếu nhập, xuất kho (chờ duyệt), lập + nhận phiếu chuyển kho, lập / sửa biên bản kiểm kê nháp; ô chọn hàng (`GET /api/v1/inventory/items`, chỉ số lượng) mở cho người có quyền xem nghiệp vụ kho.
- **Đổi:** KHO02 thôi kéo theo từ `documents:read` / `documents:write` — quyền kiểm kê theo `roles` của manifest Kho: Kế toán **không còn** quyết định / huỷ quyết định / bỏ ghi nhận kiểm kê (chỉ Kế toán trưởng). Danh sách / chi tiết KHO08, KHO09 kiểm `kho:dieu-chinh-xem` (documents:read vẫn kéo theo).
- **Sửa:** — · **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** đơn vị muốn Kế toán tiếp tục quyết định xử lý kiểm kê: HT12 Cho đích danh `kho:kiem-ke-quyet-dinh` (và huỷ quyết định / bỏ ghi nhận nếu cần).
- **Bảo mật:** `kho:kiem-ke-ghi-nhan`, `kho:kiem-ke-bo-ghi-nhan`, `kho:kiem-ke-quyet-dinh`, `kho:kiem-ke-huy-quyet-dinh` nâng lên rủi ro cao (Cho thêm cần nhập lại mật khẩu; không cấp cho khoá API / trợ lý).

### Chỉ gốc repo ghim bản lõi open-silk (PHASE-045 · S045-17, NT-UAR-4) <!-- [2026-12-08 06:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-17 -->

- **Đổi:** `package.json` gốc là nơi duy nhất ghim bốn gói lõi `@bizcity/platform`, `server`, `module-sdk`, `contracts` (URL phát hành 0.8.0-beta.12). 17 `package.json` của `apps/api`, `apps/web`, 11 module, `packages/kernel`, `ketoan-legacy`, `ledger-port`, `accounting-contracts` khai các gói đó là `peerDependencies: "*"`. Khoá vẫn một bản mỗi gói. Nâng lõi từ nay chỉ sửa `package.json` gốc + `package-lock.json`.
- **Thêm:** `scripts/kiem-ghim-loi.mjs` (chỉ đọc): báo lỗi khi URL lõi nằm ngoài gốc hoặc peer `@bizcity/*` không có ghim ở gốc; `--so-voi <ref>` đếm tệp nghiệp vụ (`modules/`, `phan-he/`, `packages/kernel/`) bị chạm trong PR nâng lõi, phải bằng 0. `templates/**` được miễn. Kèm `scripts/kiem-ghim-loi.test.mjs` (5 ca).
- **Sửa:** — · **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Kho: phiếu nhập / xuất kho lập ở Kho phải duyệt; giao diện khung chung KHO08 / KHO09 / KHO01 / KHO02 (NT-KHO-010, NT-KHO-009) <!-- [2026-12-08 kiennt] NT-KHO-010 -->

- **Đổi:** phiếu nhập / xuất kho lập thẳng ở Kho bấm Ghi = **Chờ duyệt** (chưa đổi tồn, chưa bút toán); **Duyệt** mới ghi sổ — quyền mới `kho:dieu-chinh-duyet` (chủ sở hữu, kế toán trưởng, kế toán). Đã ghi sổ thì **Bỏ duyệt** (đảo bút toán, gỡ tồn) rồi mới sửa / huỷ; huỷ chỉ khi chờ duyệt. Phiếu nhập "Nhập mua chưa có chứng từ" chỉ lập được chứng từ mua khi đã duyệt.
- **Thêm:** KHO08 / KHO09 lập, sửa, xem cùng một form; chứng từ nguồn mở thẳng form gốc; cột Chức năng ghim mép phải; mã / tên hàng dùng ô chọn hàng chung (hết nháy TK).
- **Thay đổi định khoản:** không (chỉ dời thời điểm ghi sang lúc Duyệt) · **Nâng cấp cần làm:** cấp quyền `kho:dieu-chinh-duyet` cho vai trò tuỳ biến cần duyệt · **Bảo mật:** —

### Nhận diện giấy phép trên GitHub và mục Câu hỏi thường gặp (GEO) <!-- [2026-12-08 08:04 PM Johnny Chu - Chu Hoàng Anh] GEO-2 -->

- **Đổi:** `LICENSE` chỉ còn đúng văn bản GPL-2.0 để GitHub nhận ra giấy phép (trước hiện "Other / NOASSERTION"). Phần mở đầu (SPDX GPL-2.0-or-later, ghi nhận tác giả, phạm vi, nhãn hiệu, liên hệ) chuyển nguyên văn sang `NOTICE`; điều khoản giấy phép không đổi.
- **Thêm:** mục "Câu hỏi thường gặp" sinh tự động trong README.md (tiếng Việt) và README.en.md (opensilk-growth `brand/messaging.json › faq`). Các khối sinh tự động trong README.md nay bằng tiếng Việt, README.en.md có đủ khối tiếng Anh (thay mục Contact viết tay).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Cổng đo app mỏng — đếm dòng theo nhóm N / L / L? / C / T / G (PHASE-046 · S046-11) <!-- [2026-12-08 12:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-11 mục CHANGELOG -->

- **Thêm:** `docs/phases/PHASE-046-APP-MONG/phan-loai.json` — bảng máy đọc đường dẫn → nhóm, dựng từ ba bảng PHAN-LOAI của W0; quy tắc khớp đầu tiên thắng, đánh dấu `chac: false` chỗ chưa chắc. `node scripts/do-app-mong.mjs` (chỉ đọc, không cần `npm install`) in bảng khu × nhóm so với số W0; `--json`, `--chi-tiet <nhóm>`. Test thuần `scripts/do-app-mong.test.mjs` (6 ca).
- **Số đo đầu (dev b14f0e7a):** 120 063 dòng trong ba khu; không phải nghiệp vụ 67 580 (L 2 934 · L? 3 194 · C 32 096 · T 19 927 · G 9 429); N 52 483; chưa phân loại 0; phân loại "chưa chắc" 18 068.

### Chặn tặng thừa ở máy bán, cảnh báo tặng thừa / dòng giá 0, Nhật ký thay đổi CTKM (NT-BH-100) <!-- [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: mục CHANGELOG (đóng góp) -->

- **Đổi:** máy chủ nhận đơn máy bán có mạng tự tính lại quà theo đúng bản chương trình (Core `core.policy.evaluate`; "khách chọn N" lấy mã quà trên đơn làm lựa chọn) — quà vượt → `VALIDATION_ERROR` `field: giftQty`; đơn mất mạng nhận như cũ.
- **Thêm:** action đọc `pos.promo.gift-check` (`GET /api/v1/m/pos/promo/gift-check`) — form BH10 cảnh báo tặng thừa / dòng giá 0, module phieu-ban gửi kết quả kèm sự kiện duyệt; BH18 Tổng quan mục "Tặng thừa", "Dòng giá 0 không có CT" (cảnh báo `gift-over`, `zero-price`, migration module pos `0019`, module 0.11.0); BH18 › Báo cáo "Nhật ký thay đổi CTKM" (`GET /api/v1/m/pos/reports/promo-changes`, đọc sổ đăng ký chính sách + nhật ký hạn mức — không thêm bảng).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** chạy migration module pos 0019, dựng lại ảnh api + web · **Bảo mật:** —

### Lên lõi open-silk 0.8.0-beta.11 — CORS preflight trên đường UAR (PHASE-045 · S045-19) <!-- [2026-12-07 10:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-19 mục CHANGELOG -->

- **Đổi:** `@bizcity/platform`, `server`, `module-sdk`, `contracts` từ 0.8.0-beta.7 lên 0.8.0-beta.11 (một dòng URL ở 18 `package.json` + khoá; mỗi gói lõi một bản trong `node_modules`).
- **Sửa:** đường UAR (`npm run start:uar`) trả 204 cho CORS preflight như đường cũ, không còn 401 (lõi V4, open-silk #465). Test `apps/api/test/uar-main.test.ts` bỏ `it.fails`.
- **NT-UAR-4:** PR chạm 12 tệp nghiệp vụ, đều là dòng ghim lõi trong `package.json`; 0 tệp mã.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` (gói lõi mới) · **Bảo mật:** —

### App mỏng đợt 0 — bỏ mã chết web và bộ đếm số chứng từ chép của lõi (PHASE-046 · S046-2) <!-- [2026-12-07 08:56 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-2 mục CHANGELOG -->

- **Bỏ:** `apps/web/src/components/ExcelImport.tsx`, `ChonNhieuTaiKhoan.tsx` (0 nơi import, 258 dòng). Nhập Excel đi qua `NhapExcelWizard` / `NhapExcelChung` như trước.
- **Đổi:** `documentNumbers.next` của Kernel nay là `defaultNumberer` của lõi open-silk (`@bizcity/platform/core/documents`): cùng câu upsert `document_sequences`, cùng khoá dãy, cùng kiểm năm 2000–2100 ⇒ số chứng từ không đổi. `numbering.ts` chỉ còn lớp keo giữ tên.
- **Giữ:** `BlockedHint` — chưa nơi nào import nhưng là thành phần chuẩn của R-BLOCK-2 / SC-UI-1; thay bằng `Locked` của lõi khi web lên gói UI lõi (S046-9).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Ô nhập ngày / giờ dd/mm/yyyy, 24 giờ trên toàn app (O-NGAY, tiếp NT-BH-098) <!-- [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — mục CHANGELOG (đóng góp) -->

- **Thêm:** `NgayInput` · `GioInput` · `NgayGioInput` (`apps/web/src/components/NgayInput.tsx`, hàm thuần `lib/ngayNhap.ts`), có ở `@bizcity/ui-kit` cho module (BIZCITY-EXTENSION 1.6.0-draft §3d). Hiện / gõ dd/mm/yyyy, HH:mm 24 giờ không theo ngôn ngữ trình duyệt; tự chèn dấu; lịch tiếng Việt T2 … CN, tuần bắt đầu thứ Hai; ngày sai / ngoài min–max viền đỏ, không gửi.
- **Đổi:** mọi ô gốc `type="date|time|datetime-local"` ở `apps/web/src`, `modules/*/web` thay bằng ô mới (giá trị gửi API giữ nguyên `yyyy-mm-dd`, `HH:mm`). Test rào `o-ngay-goc.test.ts` chặn ô gốc mới.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** dựng lại ảnh web · **Bảo mật:** —

## [0.3.0] - 2026-12-07
<!-- [2026-12-07 10:45 PM Johnny Chu - Chu Hoàng Anh] CAT-0.3.0 — nâng v0.3.0-rc.1 lên 0.3.0, không đổi mã; chủ dự án bỏ qua cổng 2 (B-6) và #1028 -->

Bản chính thức 0.3.0 có **đúng mã của `v0.3.0-rc.1`** (7d3a22e): chỉ đổi số phiên bản. Phần Thêm · Đổi · Sửa, Thay đổi định khoản (K2+), Nâng cấp cần làm và Bảo mật giữ như mục [0.3.0-rc.1] bên dưới.

### Thêm · Đổi · Sửa
- Như [0.3.0-rc.1]. Không có thay đổi mã sau rc.1.

### Thay đổi định khoản (K2+) — áp cho chứng từ ghi sau khi cập nhật; bút toán cũ không đổi
- Như [0.3.0-rc.1].

### Nâng cấp cần làm
- Như [0.3.0-rc.1]: từ `v0.2.0` chạy 13 migration app (tới `0213`) và 3 migration module `pos`. Từ `v0.3.0-rc.1`: chỉ `npm ci` và dựng lại ảnh, không có migration mới.

### Bảo mật
- Như [0.3.0-rc.1]. **Chưa vá** `react-router` (xem Lỗi đã biết).

### Lỗi đã biết
Chủ dự án chọn ngày 2026-12-07 phát hành 0.3.0 mà **bỏ qua hai việc** trước đây đặt là điều kiện của bản ổn định:
- **Chưa chạy diagnostics trên bản sao ẩn danh dữ liệu thật** (cổng 2, B-6). Diagnostics mới chỉ chạy trên CSDL nâng cấp từ dữ liệu mẫu `v0.2.0`: 50 đạt, 0 lỗi. Script ẩn danh có sẵn trên `dev` (`scripts/an-danh-csdl.mjs`, #1037).
- **Phiếu ghép mã hàng NCC: người đề nghị vẫn tự duyệt được phiếu của mình** (#1028). Nên giao việc duyệt cho kế toán trưởng / thủ kho và rà các phiếu đã duyệt ở màn ghép mã.

Các lỗi đã biết khác giữ như [0.3.0-rc.1]:
- `react-router` mức cao chưa vá (đã vá trên `dev`, #1042);
- hai test phụ thuộc thứ tự chạy;
- các lỗi của đường UAR (chưa phải mặc định).

## [0.3.0-rc.1] - 2026-12-07
<!-- [2026-12-07 06:31 PM Johnny Chu - Chu Hoàng Anh] CAT-RC1 — chuyển [Chưa phát hành] thành 0.3.0-rc.1, cắt từ dev 0114072; phần tóm gom từ 74 PR v0.2.0..0114072; hồ sơ cổng docs/ops/PHAT-HANH-0.3.0.md -->
Bản thử đầu tiên của 0.3.0. Ứng dụng chạy trên lõi open-silk **0.8.0-beta.7** (`@bizcity/platform`, `@bizcity/module-sdk`, `@bizcity/server` từ GitHub Release), cùng `zod` 4 (#915, #931, #959, #964, #967). Lần tách lõi đợt A / B / C đã xong: sổ đi qua cổng `ctx.port(LEDGER)` của gói `@ketoan/ledger-port` (#922, #937, #941, #967); preset vai và móc migration kế toán nằm ở `@ketoan/legacy` (#942, #960). Bản này có thêm **đường khởi động thứ hai qua Universal App Runner**: `npm run start:uar -w @ketoan/api` (`main-uar.ts`, #946, #974). **Đường cũ (`npm start`, `main.ts`) vẫn là mặc định.** Các phân hệ, add-in và màn nghiệm thu mới ghi ở từng mục tính năng bên dưới.

### Thêm · Đổi · Sửa
- Ghi theo từng tính năng ở phần **Chi tiết theo tính năng** bên dưới, mỗi mục đủ sáu nhãn. Các nhóm chính:
  - **Lõi và khởi động:** lõi 0.7.8 → 0.8.0-beta.7, zod 4 (#852, #915, #931, #959, #964, #967); cổng sổ `LEDGER` (#922, #937, #941); bản sao preset vai / móc migration (#942, #960); `assembleApp` + `main-uar.ts` (#946, #974); ảnh Docker API (#970).
  - **Mua hàng, hàng NCC, tài sản, quỹ:** mục đích mua và nhóm TK kho, hàng NCC chưa ghép mã và phiếu ghép mã, thẻ CCDC / TSCĐ lập từ chứng từ mua, thu – chi – chuyển tiền – phiếu kế toán – tài sản vào sổ chứng từ chung, chứng từ mua một khuôn (#918, #977, #984, #1003).
  - **Bán hàng / máy bán:** kiểm soát chương trình khuyến mại đợt B – E (NT-BH-085, 087, 088, 092 — #890, #897, #902, #912), câu báo voucher (#895), tồn kho xuất điều chỉnh / đề nghị điều chuyển (#910, #1007), sửa lỗi kiểm thử POS (#999).
  - **Sửa và cổng phát hành:** dọn lỗi đã biết của 0.2.0 (#936), sửa số dư đầu kỳ cũ thành lệnh bảo trì (#945), Công ty Mẫu nạp đúng đơn vị (#1014), chặn của rc.1 (#982, #1002, #1010, #1015, #1016, #1019).

### Thay đổi định khoản (K2+) — áp cho chứng từ ghi sau khi cập nhật; bút toán cũ không đổi
- **Mua hàng theo mục đích (#918, #977, #984, #1003):** phiếu mua chọn hình thức / mục đích **không qua kho** ghi Nợ tài khoản theo mục đích hoặc theo dòng (CCDC dùng ngay 242, TSCĐ 211, dịch vụ 641 / 642…; từ 71539ddf: TK ở từng dòng 6xx, 8xx, 154, 211, 213, 241, 242), thay cho Nợ TK kho. Mục đích **nhập kho** vẫn Nợ TK theo loại kho của kho nhập, như phiếu nhập mua ở 0.2.0 (`0201`, `0203`, `0210`).
- **Xuất kho theo mục đích "Xuất dùng làm CCDC" (Nợ 242) và "Chuyển hàng thành TSCĐ" (Nợ 211) (#918):** mục đích xuất mới; dòng xuất đã ghi sổ lập thẻ cùng giá trị.
- **Phiếu nhập "Trả ngay" (#1003):** duyệt phiếu nhập thì trong cùng giao dịch lập và duyệt phiếu trả tiền con đúng số còn nợ, Nợ 331 / Có 111 hoặc 112.
- **Trả lại hàng mua → Thu tiền (#1003):** chọn "Thu tiền" thì lập phiếu thu / báo có Nợ 111, 112 / Có 331 cho khoản hàng trả; chọn "Giảm trừ công nợ" như trước.
- **Máy bán: quà tay / giảm tay (NT-BH-087, #897):** đơn có giảm tay hoặc quà tay của nhân viên trong danh sách được nhận vào sổ (trước bị từ chối theo NT-BH-022). Giảm tay trừ vào giá dòng như khuyến mại; quà tay là dòng 0 đ, xuất kho KKM, dùng chung TK giá vốn quà.
- **Không đổi bút toán** (đã kiểm): đổi TK loại kho 156 → 1561 (`0202`: bút toán vẫn 1561); duyệt ghép mã hàng NCC (sổ cái không đổi); lập thẻ tài sản từ chứng từ mua (không ghi sổ lại, `0205`); cấp phát / thu hồi (không bút toán, `0206`); voucher hãng Nợ 13881 / Có 1311 (#906 chỉ thêm test và tài liệu); các bước LOI-0.8 (hành vi không đổi).

### Nâng cấp cần làm
- **Chung:** sao lưu rồi chạy `scripts/cap-nhat.sh`; `npm ci`; dựng lại ảnh (`docker compose build`). Máy dựng ảnh phải tải được `https://cdn.sheetjs.com` (#989).
- **Migration của app (13 tệp, tới `0213`):**
  - `0201_muc_dich_mua_vao_loai_hang.sql`, `0202_tk_loai_kho_chi_tiet.sql`, `0203_muc_dich_nhap_kho_tk_loai_kho.sql`, `0204_hang_ncc_chua_ghep.sql`, `0205_the_tai_san_chung_tu_nguon.sql`, `0206_the_nguoi_giu_cap_phat_thu_hoi.sql`, `0207_phieu_ghep_ma_hang_ncc.sql`, `0208_phieu_ghep_ma_so_chung_tu.sql` (#918)
  - `0209_loai_hang_chi_phi_tra_truoc.sql`, `0210_muc_dich_nhom_tk_kho.sql` (#977, #984)
  - `0211_supplier_items_rls.sql` (#936)
  - `0212_quy_ke_toan_vao_so_chung_tu.sql`, `0213_tai_san_vao_so_chung_tu.sql` (#977, #984)
- **Migration của module `pos` (3 tệp):** `0016_manual_promo_staff.sql` (#897), `0017_promo_limits.sql` (#902), `0018_promo_alerts.sql` (#912).
- **Migration của lõi 0.8:** 0016 – 0020, chỉ thêm (#915).
- **Đổi tên migration VD:** bản cài đã chạy từ `main` cũ có hai tệp tên `0211_quy_ke_toan_vao_so_chung_tu.sql` và `0212_tai_san_vao_so_chung_tu.sql`. Trên bản này hai tệp mang số `0212_quy_…` và `0213_tai_san_…`, có trong bảng `RENAMED` (`packages/ketoan-legacy/src/migrate-hooks.ts`), nên không chạy lại; `0211_supplier_items_rls.sql` vẫn áp. Test chạy trên CSDL thật chứng minh điều này (#1015).
- **`0212` / `0213` bỏ hai bảng sau khi chuyển dữ liệu:** `cash_transfer_confirmations` → cột `accounting_events.receipt_confirmation`; `asset_depreciation_overrides` → các cột `override_*` của `asset_depreciations` (#977, #984). Sao lưu trước khi nâng cấp.
- **`0202` / `0210` đổi danh mục loại kho:** loại kho đang ghi `156` đổi sang `1561` khi đơn vị có TK 1561 chi tiết. Thêm loại kho `KCCDC` (1531) và `KVT` (1532) khi đơn vị có các TK đó (#918, #977, #984).
- **Tự dựng ảnh API từ thẻ `v0.2.0`:** phải ghim `FROM node:22-alpine3.22`, vì Alpine 3.25 (từ 04/12/2026) không còn gói `postgresql16-client` nên `apk add` hỏng. Có thể nâng thẳng lên 0.3.0: `docker/api.Dockerfile` của bản này đã ghim sẵn.
- **Số dư đầu kỳ cũ (S045-12, #945):** API không còn tự sửa phiếu số dư đầu kỳ cũ lúc khởi động. CSDL còn phiếu lệch ghi vào tài khoản thật thì chạy lệnh bảo trì `opening-repair` một lần theo [docs/ops/NANG-CAP-SO-DU-DAU-KY.md](docs/ops/NANG-CAP-SO-DU-DAU-KY.md) (xem trước → người duyệt → `--apply` từng đơn vị).
- **Đường UAR (#974):** chỉ để chạy thử. Đường này không tự migrate và không chạy sửa số dư đầu kỳ cũ.
- **App `tgs-wp` 0.2.1 (#999):** môi trường đặt `APP_WEBHOOK_URL_TGS_WP` = `https://<website>/wp-json/tgs-pos/v1/ketoan-events` phải đổi sang `…/wp-json/tgs-acc/v1/ketoan-events`.
- **Tạo site (nhiều site, #852):** `PROVISION_DATABASE_URL` phải cùng máy chủ PostgreSQL với `DATABASE_URL`.
- **Quyền mới cần gán:** `pos:manual-promo-grant` (#897), `pos:promo-alert-handle` (#912).

### Bảo mật
- **Phụ thuộc (#989):** `@fastify/swagger-ui` 5.2.6 → **6.1.5**, kéo theo `@fastify/static` 10.1.12 (vá vượt quyền qua đường dẫn); `xlsx` 0.18.5 → **0.20.3** cài từ `cdn.sheetjs.com`, vá CVE-2023-30533 và CVE-2024-22363. `npm audit --omit=dev` mức cao: 3 → 1.
- **Phụ thuộc (#915):** `zod` 4 vá GHSA-mrhx-c7xc-m3w5; `kysely` 0.28.20 vá lỗ hổng SQL qua đường dẫn JSON (#809).
- **RLS cho `supplier_items` (`0211_supplier_items_rls.sql`, #936):** bật và ép RLS, chính sách `tenant_isolation`; trước đó chẩn đoán `TENANT_ISOLATION` đỏ. Bảng khai trong danh mục lược đồ (#1019).
- **Phân quyền (#936):** khoá API phạm vi `documents:write` không còn được kéo theo quyền `mua-hang:ai-cau-hinh` (đặt khoá API AI).
- **HT20 và khoá kết nối (#977, #984):** từ chối không đăng nhập chỉ lưu mã lỗi và đường dẫn mẫu; chữ máy tự khai cắt ngắn và in là dữ liệu. IP người gọi lấy mục cuối `X-Forwarded-For` sau khi bỏ IP nội bộ, nên không giả được. HT13 có thêm ô "IP được dùng khoá" (trống = mọi IP).

### Lỗi đã biết
Kết quả cổng: [docs/ops/PHAT-HANH-0.3.0.md](docs/ops/PHAT-HANH-0.3.0.md). Bản này cắt từ `dev` 0114072 (chủ dự án chọn 2026-12-07). Các thay đổi vào `dev` / `main` sau mốc đó (migration kho 0214 trở đi, NT-BH-099, react-router 7, script ẩn danh) không thuộc rc.1.
- **npm audit (mức cao):** `react-router-dom` 6.30.6 (`react-router` 6.0.0 – 7.18.2) chưa vá ở bản này. Đã nâng lên 7.18.7 trên `dev` (#1042), vào bản rc sau.
- **Chưa chạy:** diagnostics trên bản sao ẩn danh dữ liệu thật (cổng 2). Chủ dự án chốt ngày 2026-12-06: cắt rc.1 trước, nhưng **phải** qua cổng này trước `0.3.0` ổn định.
- **Hai test phụ thuộc thứ tự chạy** (nợ test, không chặn): `db-rules` S004-12 `allow_ledger_purge` đỏ khi chạy riêng trên CSDL có `accounting_event_versions` rỗng, chạy cả bộ thì đạt (#1019). `nt-bh-094-sua-loi-kiem-thu-pos` đỏ khi chạy cả bộ, chạy riêng thì đạt (#999).
- **Phiếu ghép mã hàng NCC chưa phân quyền duyệt riêng:** ở bản này người đề nghị ghép mã duyệt được phiếu của chính mình (giới hạn tạm của tính năng, #918; việc sửa: #1028). Trước `0.3.0` ổn định sẽ tách quyền: người khác người đề nghị mới duyệt được. Trong lúc chờ, đơn vị nên giao việc duyệt cho kế toán trưởng / thủ kho và rà phiếu đã duyệt ở màn ghép mã.
- **Đường khởi động UAR (`npm run start:uar -w @ketoan/api`, chưa phải mặc định):** CORS preflight trả 401 (đường cũ trả 204), cần sửa ở lõi open-silk; thân `/api/v1/system/health` chưa có `bookMode`, `envLabel`, `bugReportUrl`. Đường mặc định (`npm start`, Docker) không bị ảnh hưởng.

### Chi tiết theo tính năng
<!-- [2026-12-07 06:31 PM Johnny Chu - Chu Hoàng Anh] CAT-RC1 — thêm mục cho 20 PR đổi mã chưa có mục; người giữ mã rà lại được -->

### Mua hàng theo mục đích, loại hàng mang mục đích mặc định, nhóm TK kho (HD — #918, #977, #984)

- **Thêm:** mục đích **mua vào** (`stock_purposes` chiều `purchase`, cờ vào kho / bước sau / bắt mã hàng / bắt khoản mục). Loại hàng (DM20) có tính chất và mục đích mặc định, không mang tài khoản. Có loại hàng "Chi phí trả trước" (`0209`). Mục đích nhập kho mang nhóm TK kho (156 / 152,1532 / 1531). Thêm loại kho KCCDC (1531) và KVT (1532) (`0210`). Màn ACC41 Quy tắc hạch toán làm lại theo cây nghiệp vụ.
- **Đổi:** mặt hàng (DM10) bỏ hẳn nhóm hạch toán; TK của dòng hàng lấy theo ACC41 và loại kho (ghi sổ đã không đọc nhóm này từ trước). TK kho của loại kho dùng TK chi tiết 1561 thay 156 (`0202`). Mục đích nhập kho không mang TK, Nợ theo loại kho (`0203`). Phiếu không hoá đơn đánh số đuôi Z, dải riêng.
- **Thay đổi định khoản:** có — mua không qua kho Nợ TK theo mục đích (xem phần K2+) · **Nâng cấp cần làm:** chạy migration `0201` – `0203`, `0209`, `0210` · **Bảo mật:** —

### Hàng NCC chưa ghép mã, phiếu ghép mã có duyệt (HD tài liệu 39 — #918, #936, #1019)

- **Thêm:** dòng hoá đơn / phiếu nhập chưa biết mã bên mình vẫn nhập kho được, bằng mã tạm `~NNNNNN` (định danh `items`, không tạo dòng DM10) (`0204`). Phiếu ghép mã: đề nghị → duyệt → chuyển tồn mã tạm sang mã mình theo tỉ lệ ĐVT, bằng phiếu điều chỉnh kho hai chiều cùng giá trị (`0207`). Phiếu ghép mã vào sổ chứng từ chung (`0208`). KHO01 chặn chuyển mã tạm xuống cửa hàng.
- **Sửa:** RLS cho `supplier_items` (`0211`, #936); khai bảng trong danh mục lược đồ (#1019).
- **Thay đổi định khoản:** — (sổ cái không đổi khi ghép) · **Nâng cấp cần làm:** chạy migration `0204`, `0207`, `0208`, `0211` · **Bảo mật:** RLS như trên. Hiện người đề nghị tự duyệt được: chưa phân quyền (edb0b117).

### Thẻ CCDC / TSCĐ lập từ chứng từ mua, người giữ, cấp phát / thu hồi (HD tài liệu 40 — #918, #977, #984)

- **Thêm:** ghi tăng thẻ CCDC / TSCĐ / chi phí chờ phân bổ từ dòng sổ cái Nợ 211 / 213 / 242 của chứng từ mua đã ghi sổ; một dòng chỉ lập một thẻ; thẻ có mã mặt hàng (`0205`). Người giữ, bộ phận, vị trí; sự kiện cấp phát / thu hồi không phát sinh bút toán (`0206`). Mục đích xuất "Xuất dùng làm CCDC" / "Chuyển hàng thành TSCĐ". Thẻ so nguyên giá với sổ của dòng nguồn (lọc "Lệch sổ", nút "Lấy theo sổ").
- **Thay đổi định khoản:** có — mục đích xuất mới (xem phần K2+) · **Nâng cấp cần làm:** chạy migration `0205`, `0206` · **Bảo mật:** —

### Thu, chi, chuyển tiền, phiếu kế toán, tài sản vào sổ chứng từ chung; hành trình chứng từ cha – con (VD — #977, #984, #1015)

- **Đổi:** phiếu thu / chi / báo có / báo nợ, thu tiền khách từ máy bán, chuyển tiền nội bộ, phiếu kế toán, số dư đầu kỳ, khấu hao có dòng ở sổ chứng từ chung, kèm vòng đời và liên kết (`0212`). Mỗi phiếu tài sản (ghi tăng, ghi giảm, điều chuyển, đánh giá lại, kiểm kê, cấp phát, thu hồi) là một chứng từ (`0213`). HT18 có hành trình chứng từ cha – con. Chi tiết chứng từ có cây "Chứng từ liên quan" và nút "Bước tiếp".
- **Đổi (CSDL):** bỏ `cash_transfer_confirmations` (sang cột `accounting_events.receipt_confirmation`), thêm `accounting_events.approved_by`. Bỏ `asset_depreciation_overrides` (sang các cột `override_*` của `asset_depreciations`).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** chạy migration `0212`, `0213`. Bản cài từng chạy tên cũ 0211 / 0212 từ `main` được `RENAMED` bỏ qua (#1015) · **Bảo mật:** —

### Chứng từ mua một khuôn; Trả ngay; Mua dịch vụ; trả lại hàng mua Thu tiền; menu Quỹ (VD bước 8, MH tài liệu 43 — #1003)

- **Thêm:** phiếu nhập "Thanh toán": Chưa thanh toán / Trả ngay tiền mặt / Trả ngay chuyển khoản, tự sinh phiếu trả tiền con. Mua dịch vụ là một loại chứng từ mua: lưới dòng dịch vụ, TK chi phí từng dòng, ô "Là chi phí mua hàng". Phiếu trả lại hàng mua có dải Xử lý: Giảm trừ công nợ / Thu tiền. Đầu phiếu có Điều khoản TT, Số ngày được nợ, Hạn thanh toán. Nút "Chi phí mua hàng" trên phiếu nhập. MH22 thêm việc "Nhận hoá đơn cho phiếu nhập đã có".
- **Đổi:** mọi phiếu mua cùng một khuôn form (thẻ chứng từ, liên kết Hạch toán / Giá vốn / Đính kèm / Lịch sử). Chỗ lập chỉ còn 5 loại chứng từ mua: Đơn đặt hàng, Mua hàng, Mua dịch vụ, Trả lại hàng mua, Giảm giá hàng mua (chứng từ cũ vẫn xem được). Một menu Quỹ thay Tiền mặt + Tiền gửi. Thuật ngữ chuẩn hoá theo chuẩn kế toán, đợt 1. Tiền theo TK chi phí làm tròn bằng `roundMoney`.
- **Đổi (71539ddf, 0886374c — chưa qua PR vào `main`):** ô Hình thức mua (nhập kho / không qua kho / dịch vụ, chi phí) thay ô Mục đích; MH22 lập chứng từ theo 3 hình thức.
- **Thay đổi định khoản:** có — Trả ngay, Thu tiền khi trả lại hàng mua (xem phần K2+) · **Nâng cấp cần làm:** — · **Bảo mật:** —

### MH22 Hoá đơn đầu vào: lập chứng từ theo mục đích, học theo NCC (#918, #977, #984)

- **Thêm:** hộp "Tuỳ chọn lập chứng từ" (mục đích, ngày, chi nhánh, kho / khoản mục, thuế khấu trừ / không khấu trừ, bút toán xem trước). Nhập kho ra phiếu nhập MH11; chi phí ra chứng từ ghi sổ ngay. Chứng từ chi phí từ hoá đơn học theo lần trước của cùng NCC (US-PBCP-06). MH02 mở đơn đặt điền sẵn, chưa ghi.
- **Đổi:** bảng hoá đơn lúc mở cao vừa; cột Chức năng kéo giãn được.
- **Thay đổi định khoản:** theo mục đích (xem mục mua theo mục đích) · **Nâng cấp cần làm:** — · **Bảo mật:** —

### An toàn HT20 sổ lỗi và IP khoá kết nối (AN-TOAN — #977, #984)

- **Sửa:** HT20 không lưu nội dung tự do của người chưa đăng nhập; chữ máy tự khai cắt 80 ký tự và in là dữ liệu. IP người gọi lấy mục cuối `X-Forwarded-For` và bỏ IP nội bộ khi qua hai lớp nginx.
- **Thêm:** HT13 có ô "IP được dùng khoá" (trống = mọi IP). Có test `khoa-ket-noi-an-toan`.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** muốn giới hạn IP thì khai ở HT13 · **Bảo mật:** như trên.

### BH18 thẻ Kiểm soát — đợt B kiểm soát CTKM (NT-BH-085, #890)

- **Thêm:** thẻ Kiểm soát (chỉ xem, không có giá vốn) với các mục: chương trình đang chạy / sắp hết hạn / hết hạn, hạn mức lượt sắp hết / đã hết, dòng lệch phạm vi, đơn tặng thiếu quà, dòng chiết khấu tay, đơn mất mạng lệch khuyến mại chờ duyệt. Cài đặt `bizcity.pos.promo_expiry_days` (0 – 60, mặc định 3).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Voucher: câu báo rõ nghĩa (NT-BH-086, #895)

- **Sửa:** câu báo khi giảm % quá 100 hoặc thiếu %, và khi nhập hai mã cùng đợt trong một đơn. Luật chặn và mã lỗi giữ nguyên.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Máy bán: quà tay / giảm tay — đợt C kiểm soát CTKM (NT-BH-087, #897)

- **Thêm:** danh sách nhân viên máy bán được tặng quà / giảm ngoài chương trình (`mod_pos.manual_promo_staff`, migration module `0016`), khai ở BH18 thẻ Kiểm soát. Máy bán gửi giảm tay / quà tay kèm lý do; người không có trong danh sách bị từ chối `POS_MANUAL_DISCOUNT`, đơn mất mạng thì chờ duyệt ở BH13. Trả hết hàng mua thì phải trả kèm quà tay. BH24 có nhóm "Quà ngoài chương trình".
- **Thay đổi định khoản:** có (xem phần K2+) · **Nâng cấp cần làm:** chạy migration module `pos`; gán quyền `pos:manual-promo-grant` · **Bảo mật:** quyền mới `pos:manual-promo-grant` (owner, kế toán trưởng).

### Ngân sách chương trình và hạn mức số lượng quà / hàng được giảm — đợt D (NT-BH-088, #902)

- **Thêm:** hạn mức số lượng tổng và theo từng shop (`promo_limits`, `promo_limit_log`, migration module `0017`); hết mức thì chặn `POS_PROMO_QUOTA`. BH10 cũng chặn khi hết hạn mức số lượng. BH18 có thẻ Hạn mức.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** chạy migration module `pos` · **Bảo mật:** —

### Voucher hãng ghi Nợ 13881 theo hãng / Có 1311 — tài liệu và test (NT-BH-089, #906)

- **Thêm (test, tài liệu):** kiểm dòng 13881 gắn đúng đối tượng hãng. Không sửa mã: phần mềm đã ghi đúng từ NT-BH-026.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Xử lý cảnh báo khuyến mại ở BH18 thẻ Kiểm soát — đợt E (NT-BH-092, #912)

- **Thêm:** cảnh báo có trạng thái Mới → Đã xem → Đã xử lý / Bỏ qua, kèm lịch sử (`mod_pos.promo_alerts`, migration module `0018`). Thêm bảng "Vượt hạn mức khi mất mạng".
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** chạy migration module `pos`; gán quyền `pos:promo-alert-handle` · **Bảo mật:** quyền mới `pos:promo-alert-handle`; người giới hạn cửa hàng chỉ xử lý cảnh báo của cửa hàng mình.

### Xuất điều chỉnh kiểm tồn như màn bán; đề nghị điều chuyển không trả tồn shop gửi (NT-BH-093, #910; NT-BH-095, #1007)

- **Sửa:** xuất điều chỉnh cộng cả dòng sổ kho không mã kho vào tồn kho bán, khi tìm hàng và khi kiểm vượt tồn. Đề nghị điều chuyển bỏ tồn lúc tạo khi người xem không thuộc chi nhánh gửi. Ô kho mở form gợi ý theo quy tắc kho bán, không tự chọn kho quà (#1007).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** người bị giới hạn chi nhánh không còn thấy tồn của shop gửi.

### Sửa lỗi kiểm thử luồng POS (NT-BH-094, #999)

- **Sửa:** webhook mặc định của app `tgs-wp` về `…/tgs-acc/v1/ketoan-events` (app 0.2.1). Thẻ Kiểm soát đọc cả chương trình quà BH12. "Giảm KM" ở bảng điều hành máy bán cộng cùng cách thẻ Kiểm soát.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** đổi `APP_WEBHOOK_URL_TGS_WP` (xem Nâng cấp cần làm) · **Bảo mật:** —

### Móc migration nhận cả nhãn nguồn `platform` và `core` (PHASE-045 S045-16, #942)

- **Sửa:** `ketoanMigrationHooks` cho `runLast` của `0012_platform_giao_ban_cai_khac.sql` nhận cả nhãn `core` của `createServer`. Thiếu bản sửa này thì cài mới qua đường UAR áp 0012 sai thứ tự.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Sửa số dư đầu kỳ cũ thành lệnh bảo trì (PHASE-045 S045-12, #945)

- **Đổi:** API bỏ việc ghi sổ lúc khởi động. Có lệnh `opening-repair`: xem trước (dry-run) kèm chữ ký kế hoạch → chủ đơn vị / kế toán trưởng duyệt → `--apply` từng đơn vị, kèm dòng audit `maintenance.opening_repair`.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** xem [docs/ops/NANG-CAP-SO-DU-DAU-KY.md](docs/ops/NANG-CAP-SO-DU-DAU-KY.md) · **Bảo mật:** chỉ người duyệt đúng đơn vị được áp dụng.

### Tách `buildApp` → `assembleApp` (PHASE-045 B3a, #946)

- **Đổi:** phần lắp ráp của app tách thành `assembleApp(app, { modulesDir, withAuth })`; đường cũ chạy như trước (cây route, action, manifest băm giống hệt trước và sau).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Công ty Mẫu nạp trong ngữ cảnh đơn vị được nạp (PHAT-HANH-0.3.0 B-13, #1014)

- **Sửa:** tạo Công ty Mẫu chạy việc nền dưới đơn vị của người bấm, nên sổ chứng từ chung chặn 8 bản ghi mà lượt nạp vẫn báo xong. Nay `executeRun` chạy trong ngữ cảnh của đơn vị được nạp.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Cổng phát hành rc.1: typecheck, baseline, múi giờ CSDL test, DG-CONF-1, hook so đỏ (#982, #1002, #1010, #1015, #1016)

- **Sửa (công cụ, test):** kiểu `method` trong test NT-BH-093 (B-4). `baseline.json` bỏ 168 dấu vân tay nợ đã hết (B-11), nên `selfcheck --strict` đạt. CSDL test đặt `Asia/Ho_Chi_Minh` (B-12). DG-CONF-1 đọc lượt Kiểm chuẩn từ nhật ký JSONL (B-9). Test đổi tên migration VD (B-10). Hook trước khi đẩy so đỏ mới với bản `main` tạm trong repo (#982). Lúc cắt rc (CAT-RC1): bỏ thêm 1 nợ SC-UI-1 đã hết (như #1024); test NT-BH-062 không ghi cứng số bản manifest `tgs-wp`; `scripts/kiem-nang-cap.sh` build cả repo bản trước (B-14: thiếu `@ketoan/legacy` thì API v0.2.0 không khởi động).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Khai báo và kiểm không đổi mã chạy (#953, #961, #998)

- **Thêm:** `bizcity.item-lifecycle.json`, sổ nợ `bizcity.uif-no.json`, luật UIF trong `AGENTS.md` (#953). Test FL-04: gửi lại sau khi mất ACK không nhân bút toán, oracle đo trên sổ cái (#961). `README.en.md`, `docs/geo.json`, `CITATION.cff`, trang Dual Trust (#998).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** —

### Vá lỗ hổng phụ thuộc: `@fastify/swagger-ui` 6, `xlsx` 0.20.3 (VA-PHU-THUOC-0.3) <!-- [2026-12-06 10:18 PM Johnny Chu - Chu Hoàng Anh] VA-PHU-THUOC-0.3 — mục CHANGELOG -->

- **Bảo mật:** `@fastify/swagger-ui` 5.2.6 → **6.1.5**, kéo `@fastify/static` 10.1.12 (vá lỗi vượt quyền qua đường dẫn không chuẩn và vượt chốt route qua đường dẫn — `@fastify/static` ≤ 10.1.1). Trang `/api/docs` giữ nguyên.
- **Bảo mật:** `xlsx` 0.18.5 → **0.20.3** cài từ `cdn.sheetjs.com` (SheetJS không còn phát hành lên npm). Vá CVE-2023-30533 (prototype pollution khi đọc tệp được dựng sẵn, ≤ 0.19.2) và CVE-2024-22363 (ReDoS, ≤ 0.20.1). API không đổi; lockfile ghim `integrity`. Thư viện đã gói sẵn các gói phụ (`cfb`, `ssf`, `codepage`, …) nên các gói này rời lockfile.
- **Còn lại:** `react-router` 6.0.0 – 7.18.2 (mức cao) — nâng `react-router-dom` 7 ở dòng riêng; chưa xong thì `v0.3.0-rc.1` ghi ở Lỗi đã biết. `npm audit --omit=dev`: 15 → 11 lỗ hổng, mức cao 3 → 1.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci`; dựng lại ảnh (`docker compose build`) — máy dựng phải tải được `https://cdn.sheetjs.com` (ngoài npm registry; mạng chặn thì thêm vào danh sách cho phép) · **Bảo mật:** như trên

### Đường khởi động thứ hai qua Universal App Runner — `main-uar.ts` (PHASE-045 S045-11 B3b phần 2) <!-- [2026-12-06 07:48 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — mục CHANGELOG -->

- **Thêm:** `apps/api/src/main-uar.ts` lắp open-ketoan lên `createServer` của `@bizcity/server` (lõi 0.8.0-beta.7). App góp phần của mình bằng `assembleApp`, cùng hàm đường cũ dùng. Kiểm L1 kế toán chạy trong readiness của lõi (`app:ketoan.l1`). App giữ `core.module.*` (`moduleActions: false`) và `/metrics` (`observability.metricsRoute: false`) của mình. Chạy thử: `npm run start:uar -w @ketoan/api`. **Đường mặc định vẫn là `main.ts` (`npm start`)**; đường UAR không tự migrate và không chạy sửa số dư đầu kỳ cũ lúc khởi động (S045-12 đã chuyển thành thao tác bảo trì).
- **Thêm (test):** `uar-main.test.ts`: đường UAR giữ mọi route của đường cũ; kiểm L1 nằm trong readiness của lõi; health của lõi trả 200; route của app chưa đăng nhập trả 401.
- **Chưa:** (1) V4 — CORS preflight `OPTIONS` trả 401 trên đường UAR (đường cũ 204), vì xác thực của lõi chạy trước CORS mà app gắn trong `extend`. Giao diện khác origin (dev Vite) bị chặn; bản Docker cùng origin qua nginx thì không. Phải gỡ ở lõi. (2) Thân `/api/v1/system/health` của lõi không có `bookMode`, `envLabel`, `bugReportUrl`, nên giao diện mất dải nhãn môi trường và nút báo lỗi trên đường này. Cả hai làm trước khi đổi mặc định (B6).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** đường UAR dùng xác thực của lõi; route của app chưa đăng nhập vẫn trả 401.

### Sửa ảnh Docker API — dựng gói `@ketoan/ledger-port` (LOI-0.8) <!-- [2026-12-06 07:15 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Sửa:** `docker/api.Dockerfile` chép và dựng `@ketoan/ledger-port` (sau `@ketoan/contracts`, trước kernel), thêm gói vào `npm ci` và ảnh chạy. Từ đợt B bước 1 (05/12), `apps/api`, kernel và module pos / phieu-ban / xuat-dieu-chinh import gói này, nên dựng ảnh từ `dev` dừng ở bước dựng kernel với lỗi `TS2307 Cannot find module '@ketoan/ledger-port'`. Test và typecheck không chạy Dockerfile nên không bắt được lỗi.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** dựng lại ảnh (`docker compose build`) · **Bảo mật:** —

### Lõi open-silk 0.8.0-beta.7 — bỏ ba lời gọi `registerLedger*` (LOI-0.8, đợt B bước 3b) <!-- [2026-12-06 07:22 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** `apps/api/src/app.ts` bỏ dòng import và ba lời gọi `registerLedgerReader` / `registerLedgerSubmitter` / `registerLedgerCancelGate` (no-op từ lõi beta.5). Sổ chỉ đi qua cổng `ctx.port(LEDGER)` mà `provideLedgerPort` cấp, cùng các hàm Kernel như trước, nên hành vi không đổi. URL `@bizcity/*` ở 18 `package.json` và khoá: beta.6 → [beta.7](https://github.com/hoanganh8389/open-silk/releases/tag/v0.8.0-beta.7). Lõi beta.7 xoá ba hàm này, và sổ nợ ranh giới lõi về 0.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Lõi open-silk 0.8.0-beta.6 — lõi xoá preset vai và hook migration kế toán (LOI-0.8, đợt C bước 2) <!-- [2026-12-06 03:52 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** URL `@bizcity/*` ở 18 `package.json` và khoá: beta.5 → [beta.6](https://github.com/hoanganh8389/open-silk/releases/tag/v0.8.0-beta.6). Lõi xoá `@bizcity/platform/core/authz-ketoan-legacy` và `/db/migrate-ketoan-legacy`; open-ketoan dùng bản sao ở `@ketoan/legacy` từ đợt C bước 1, nên hành vi không đổi. Hai phép so "bản sao giống hệt bản gốc" ở `ketoan-legacy-ban-sao.test.ts` tự bỏ qua vì lõi không còn tệp gốc. Phép kiểm "mỗi migration lõi có đúng một quyết định" vẫn đạt: beta.6 không thêm migration lõi.
- **Chưa:** bước 3b — bỏ ba lời gọi `registerLedger*` ở `apps/api/src/app.ts` (dòng PHASE-045 B3a/B3b); lõi giữ chúng là no-op tới 0.8.0-beta.7. <!-- [2026-12-06 07:22 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đã làm ở mục beta.7 -->
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Đợt C bước 1 — open-ketoan tự giữ preset vai và hook migration kế toán (LOI-0.8) <!-- [2026-12-06 02:12 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** `ketoanAuthzPreset` (vai / quyền / phạm vi khoá kế toán) và `ketoanLegacyHooks`, `CORE_COVERED_BY_KETOAN` (hook migration cũ: gộp file gốc, đổi tên, coveredBy, hoãn, runLast 0012) nay ở `@ketoan/legacy` (`packages/ketoan-legacy/src/authz-ke-toan.ts`, `migrate-hooks.ts`): bản sao NGUYÊN của lõi v0.8.0-beta.5, chỉ đổi import sang API công khai của `@bizcity/platform`. Hành vi không đổi. Công cụ `scripts/phan-quyen/tgs-anh-xa.mjs` và phép kiểm `authz.check.mjs` đọc bản sao. Test riêng kế toán chuyển từ lõi sang `apps/api/test/ketoan-legacy-ban-sao.test.ts` (kèm phép so bản sao với bản gốc khi lõi còn tệp gốc).
- **Sau đó:** lõi 0.8.0-beta.6 xoá `core/authz-ketoan-legacy.ts`, `db/migrate-ketoan-legacy.ts` (sổ nợ ranh giới R-VAI 22 + R-TEP 2 → 0).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** — · **Bảo mật:** — (cùng bảng vai / quyền)

### Lõi open-silk 0.8.0-beta.5 — lõi xoá `ctx.ledger` và kiểu sổ (LOI-0.8, đợt B bước 3) <!-- [2026-12-06 11:09 AM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** URL `@bizcity/*` ở 18 `package.json` và khoá: beta.3 → [beta.5](https://github.com/hoanganh8389/open-silk/releases/tag/v0.8.0-beta.5) (gồm UAR R2 của beta.4). Lõi bỏ `ctx.ledger`, `LedgerQuery*` và `IngestResult` khỏi `@bizcity/contracts`. `IngestResult` nay ở `@ketoan/contracts` (`packages/accounting-contracts/src/ingest-result.ts`, nguồn duy nhất; `@ketoan/ledger-port` xuất lại). Thêm `@bizcity/server` beta.5 vào `apps/api` (chưa dùng; để B3b phần 2 — `main-uar.ts` gọi `createServer` — không phải chạm khoá; phụ thuộc trùng bản đang dùng: fastify 5.12.8, kysely 0.28.20, platform beta.5). Ba test (`manual-journal`, `module-permissions`, `module-sdk`) gọi `ctx.port(LEDGER)` thay `ctx.ledger`.
- **Chưa:** bước 3b — bỏ ba lời gọi `registerLedger*` ở `apps/api/src/app.ts`: giao dòng PHASE-045 B3a/B3b (đang giữ `app.ts`), làm cùng khi lắp `createServer`; lõi giữ chúng là no-op tới 0.8.0-beta.6. <!-- [2026-12-06 03:52 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — lõi dời việc xoá no-op sang 0.8.0-beta.7 (xem mục beta.6) -->
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Kiểu sổ của Kernel lấy từ `@ketoan/ledger-port` — đợt B bước 3a (LOI-0.8) <!-- [2026-12-06 01:31 AM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** `packages/kernel/src/modules/ledger/ledger-query.ts` lấy `ledgerQuerySchema`, `LedgerQuery`, `LedgerQueryGroup`, `LedgerQueryRow` từ `@ketoan/ledger-port` (trước: `@ketoan/contracts`, vốn xuất lại `@bizcity/contracts` — lõi open-silk 0.8.0-beta.4 bỏ các kiểu này khỏi gói chung). `@ketoan/ledger-port` thêm `ledgerQueryGroupSchema` / `LedgerQueryGroup`; Kernel khai phụ thuộc `@ketoan/ledger-port`. Hành vi không đổi.
- **Chưa:** bước 3b — bỏ ba lời gọi `registerLedger*` ở `apps/api/src/app.ts` (dòng PHASE-045 B3a đang giữ tệp).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Module dùng cổng sổ `ctx.port(LEDGER)` — đợt B bước 2 (LOI-0.8) <!-- [2026-12-06 01:13 AM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** `pos`, `phieu-ban`, `xuat-dieu-chinh` gọi sổ qua `ctx.port(LEDGER).submit / query / cancel / get` (gói `@ketoan/ledger-port`) thay cho `ctx.ledger.*` — 35 lời gọi ở 15 tệp, cộng 4 test. Hành vi không đổi (cổng của app dùng đúng các hàm Kernel và luật cũ: chỉ action ghi nộp / huỷ, docKey tiền tố module). `package.json` ba module khai `@ketoan/ledger-port`.
- **Đổi (công cụ):** `bizcity module accounting-check` nhận cả `ctx.port(LEDGER).submit` và `ctx.ledger.submit` (trước: module dùng cổng mới bị coi là không gửi chứng từ ⇒ N/A, bỏ qua kiểm docType / giá vốn). Khuôn module `templates/starter-module` hướng dẫn dạng cổng.
- **Còn lại:** lõi open-silk xoá bí danh `ctx.ledger` ở 0.8.0-beta.4. Chú thích / tài liệu nhắc `ctx.ledger` ở README, AGENTS của module và `docs/` sẽ đổi ở lượt tài liệu riêng.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Dọn lỗi đã biết của v0.2.0 (DON-LOI-804, #804 / #924) <!-- [2026-12-05 10:35 PM Johnny Chu - Chu Hoàng Anh] DON-LOI-804 — mục CHANGELOG -->

- **Sửa:** migration `0211_supplier_items_rls.sql` — bảng `supplier_items` (0204) có `tenant_id` nhưng thiếu RLS ⇒ chẩn đoán `TENANT_ISOLATION` đỏ, `/health/ready` NOT_READY; nay bật + ép RLS, chính sách `tenant_isolation`, quyền cho `ketoan_app` (#924).
- **Sửa:** manifest `mua-hang` khai đúng action: bỏ `mua-hang.invoice.scan` (chưa từng có action), thêm 11 action đã đăng ký (ghép mã hàng NCC, tuỳ chọn lập chứng từ, đọc hoá đơn bằng AI).
- **Sửa (phân quyền):** màn HT21 Cấu hình AI `khongKeoTheo` — quyền `mua-hang:ai-cau-hinh` (đặt khoá API, rủi ro cao) không còn kéo theo từ `documents:write` ⇒ khoá API phạm vi `documents:write` không có quyền đổi cấu hình AI. Ba quyền AI chỉ theo vai trò ở manifest. `bizcity.authz.json` sinh lại (thêm các quyền module đã đăng ký từ trước).
- **Đổi (test lệch thiết kế, đổi có chủ đích):** `costing` (báo cáo nhập xuất tồn bỏ trùng chuyển kho nội bộ — NT-KHO-005), `nt-bh-035` (CTKM mua 2 tặng 1 tự áp thêm dòng quà), `phu-luc-hop-dong` (mô tả hợp đồng sau duyệt cũng chỉ sửa qua phụ lục — GĐ4), `sinh-ma-hang` (mã biến thể mới chỉ thêm chữ ở cuối — NT-DM-018), `san-pham-con` (mã đã dạy nhưng tên hoá đơn khác xa tên mặt hàng cần xác nhận, trừ mã đã xác nhận — MH22).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** chạy migration · **Bảo mật:** vá quyền rủi ro cao kéo theo qua khoá API (ở trên).

### Lõi open-silk 0.8.0-beta.3 — đợt A xoá xong ở lõi (LOI-0.8) <!-- [2026-12-05 10:05 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** gói lõi trỏ Release open-silk [v0.8.0-beta.3](https://github.com/hoanganh8389/open-silk/releases/tag/v0.8.0-beta.3) (pre-release): lõi đã xoá khu `ketoan-legacy`, 5 tệp trỏ đường cũ, gói `@bizcity/accounting-contracts` — open-ketoan dùng bản riêng (`@ketoan/legacy`, `@ketoan/contracts`, `@ketoan/ledger-port`), không đổi mã ứng dụng.
- **Đổi (kiểm chuẩn):** SC-AUTH-04 đọc `KETOAN_PERMISSIONS` từ `@ketoan/legacy` (lõi không còn). `BIZCITY-ERRORS` §4c thêm 13 reason của lõi 0.8 (`AUTH_*`, `USER_EMAIL_TAKEN`, `EMAIL_CHANNEL_MISSING` — SC-ERR-2).
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Cổng sổ LEDGER của kế toán — đợt B bước 1 (LOI-0.8) <!-- [2026-12-05 12:23 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Thêm:** gói `@ketoan/ledger-port` (`packages/ledger-port`, lớp P): khoá `LEDGER` cho `ctx.port(LEDGER)`, kiểu `LedgerQuery` / `LedgerQueryRow` / `IngestResult` / `LedgerDocStatus` (chép từ `@bizcity/contracts` — lõi 0.8 bỏ khỏi gói chung), `provideLedgerPort` mang luật cũ của lõi: chỉ action ghi được nộp / huỷ / đối trừ, docKey phải mang tiền tố `<module>:`.
- **Đổi:** `app.ts` cấp cổng `ledger` bằng đúng các hàm của Kernel ⇒ lõi chuyển mọi `ctx.ledger.*` của module sang cổng của app (cầu nối có sẵn ở lõi). Chưa đổi chữ `ctx.ledger` trong module — bước 2. Hành vi không đổi.
- **Thay đổi định khoản:** — · **Nâng cấp cần làm:** `npm ci` · **Bảo mật:** —

### Lõi open-silk 0.8.0-beta.2 + zod 4 (LOI-0.8) <!-- [2026-12-04 07:39 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — mục CHANGELOG -->

- **Đổi:** gói lõi trỏ Release open-silk [v0.8.0-beta.2](https://github.com/hoanganh8389/open-silk/releases/tag/v0.8.0-beta.2) (pre-release); `zod` 3.25 → **4.6.7**, `fastify-type-provider-zod` 4 → **7.0.0**, `kysely` 0.27 → **0.28.20**, `@fastify/swagger` 9.4 → 9.9.5 (bản 7 đòi ≥ 9.5.1).
- **Đổi (máy móc, giữ nghĩa zod 3):** `z.record(x)` một đối số → `z.record(z.string(), x)` (≈ 200 chỗ); `.default({…})` của object → `.prefault({…})` (zod 4 không chạy khuôn con cho giá trị mặc định); `z.record(z.enum(…), v)` → `z.partialRecord` (zod 4 bắt đủ khoá); `errorMap` → `error`; bỏ `AnyZodObject` / `ZodTypeDef` / `.innerType()` / `.valueSchema`.
- **Sửa:** khuôn PATCH tài khoản / kho dùng `patchSchema()` mới (`@ketoan/contracts`) — zod 4 `.partial()` vẫn áp mặc định ⇒ sửa một trường sẽ ghi đè các cờ khác. Công cụ MCP / bảng năng lực: `zodToJson` dùng `z.toJSONSchema` (bản cũ đọc nội bộ zod 3 ⇒ mọi schema ra `{}`). Cửa nạp: mã IN-SHAPE theo issue zod 4 (`invalid_union`, `invalid_value`, `invalid_format`). Input action `core.connection.save` không kèm `superRefine` ở gốc (`mountActions` gọi `.omit()`).
- **Đổi (test):** `site-migrate` không sửa tệp migration đã áp (lõi 0.8 TE-1 cấm) — lỗi cố ý bật / tắt bằng bảng đánh dấu; `phase-031-approval-levels` đọc khuôn mảng zod 4; `cong-kiem.json` gắn trụ cột ba mã chẩn đoán mới của lõi.
- **Thay đổi định khoản:** — (đổi lõi / hạ tầng, không đổi bút toán) <!-- [2026-12-07 06:31 PM Johnny Chu - Chu Hoàng Anh] CAT-RC1 — bổ sung dòng thiếu (hồ sơ cổng §1 dòng 8) -->
- **Nâng cấp cần làm:** `npm ci`. Không migration mới của app; lõi 0.8 có migration 0016 – 0020 (chỉ thêm).
- **Bảo mật:** vá GHSA-mrhx-c7xc-m3w5 (`zod`) và lỗ hổng SQL đường dẫn JSON của `kysely` (#809).

### Tài liệu (CLL-06 — sổ học năng lực)

- 2026-12-06 — **Sổ học năng lực: quan sát đầu tiên `open-ketoan:obs-0001`** (dev.cli; <!-- [2026-12-06 09:24 PM Johnny Chu - Chu Hoàng Anh] CLL-06 -->): gói `@bizcity/cli` (`packages/cli`) trộn lệnh chung với lệnh kế toán; lõi chưa có CLI, hai bên trùng tên gói. Chủ dự án duyệt ca `cll:0002` (CAP-3) ở bizcity-platform; hướng xử lý: ADR-0014 của open-silk: lõi rút phần chung lên `@bizcity/cli`; open-ketoan đổi tên gói, giữ lệnh kế toán và cắm vào CLI lõi (việc sau, theo CLAIMS). Chép khối "Lõi trước" + ô "Lõi hay app?" bản `bizcity_core_first@1` 1.3 (thêm dòng CLL; tra lõi bằng `open-silk/tools/tim-loi.mjs`). Chỉ tài liệu, không đổi mã.

### Lõi open-silk 0.7.8 — tạo site kiểm đường ứng dụng trước khi bật (DOI-NGUON-0.7.8) <!-- [2026-12-02 10:57 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.8 — mục CHANGELOG -->

- **Thêm:** —
- **Đổi:** gói lõi `@bizcity/*` và `@ketoan/contracts` trỏ Release open-silk [v0.7.8](https://github.com/hoanganh8389/open-silk/releases/tag/v0.7.8) (trước 0.7.7). Không đổi API.
- **Sửa:** tạo site (nhiều site): trước khi bật, vai trò của site nối thử database mới theo `DATABASE_URL`; `PROVISION_DATABASE_URL` trỏ máy chủ khác ⇒ `SITE_PROVISION_FAILED` và dọn ngược, thay vì site `active` mà ứng dụng không vào được. Ba dòng dấu `[STAMP]` sót ở `docker/*.Dockerfile` (đổi nguồn 0.7.7) điền đúng giờ.
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** `npm ci` (lock trỏ 0.7.8). Bản cài nhiều site: `PROVISION_DATABASE_URL` phải cùng máy chủ PostgreSQL với `DATABASE_URL`.
- **Bảo mật:** —

## [0.2.0] - 2026-12-03
<!-- [2026-12-03 09:40 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 — chuyển [Chưa phát hành] thành 0.2.0; phần tóm theo mục gom từ 226 mục tính năng bên dưới (giữ nguyên); chủ dự án chọn phát hành kèm lỗi đã biết 2026-12-03 -->

Bản minor đầu tiên sau `v0.1.0`: chạy trên lõi open-silk 0.7.7 (`@bizcity/platform`, `@bizcity/contracts`, `@bizcity/module-sdk` từ GitHub Release), thêm các phân hệ / add-in và màn nghiệm thu ghi ở từng mục tính năng bên dưới.

### Thêm · Đổi · Sửa
- Ghi theo từng tính năng ở phần **Chi tiết theo tính năng** bên dưới (226 mục), mỗi mục đủ sáu nhãn.

### Thay đổi định khoản (K2+) — áp cho chứng từ ghi sau khi cập nhật; bút toán cũ không đổi
- **Phiếu nghiệp vụ không chọn tài khoản:** phiếu mua / trả NCC ghi TK kho theo loại kho → TK kho của quy tắc, công nợ và thuế theo Quy tắc hạch toán; không còn tài khoản ghi tay trên dòng. Chứng từ kế toán tự lập (phiếu thu, chi, phiếu kế toán, đề nghị chi, chứng từ công nợ) vẫn chọn tài khoản.
- **Quy tắc hạch toán: một màn, năm nguồn tài khoản, mục đích xuất thay lý do:** lý do trên chứng từ không đổi tài khoản (chỉ là nhãn). `PUT /api/v1/posting/defaults` chặn tài khoản ngoài phạm vi / tổng hợp. Loại phiếu thu chi, phiếu kế toán dùng mẫu cố định trong code.
- **Máy bán POS: chuyển dòng 0đ sang bill Z; phiếu trả mang cờ quà — phiếu NT-BH-019 bước 2:** giá vốn tháng của quà khách trả lại đảo theo luật hàng khuyến mãi (cùng tài khoản lúc tặng) thay vì luật hàng bán thường; áp cho phiếu trả lập sau khi cập nhật.
- **Phiếu bán / trả hàng nhập tay vào sổ thật — module `phieu-ban` (phiếu NT-BH-015 bước 1, chữ chốt nghiep-vu/21):** có — phiếu nhập tay đã duyệt sinh bút toán bán / trả như chứng từ bán hiện có (cùng luật định khoản, không số tài khoản trong module).
- **Cài đặt bán hàng một màn; phiếu kế toán chênh lệch két khi chốt ca (phiếu NT-BH-014, chữ chốt nghiep-vu/20):** có — ca lệch két sinh bút toán 1381 / 1111 hoặc 1111 / 3381 (từ lúc cập nhật; ca đã chốt không lập bù trừ khi bấm Lập lại phiếu). Phiếu theo chế độ ghi sổ của loại "phiếu kế toán" (mặc định chờ duyệt ở ACC14).
- **Khách trả hàng lấy đúng giá vốn lúc bán (PHASE-032 B3, S032-17):** K2 — số tiền dòng *Nợ TK kho / Có TK giá vốn* của phiếu khách trả khác tháng bán (và đơn giá bình quân tháng trả) đổi khi **tính lại giá vốn** từ bản này. Tháng đã tính trước không tự đổi; tháng chưa khoá muốn áp thì bấm tính lại giá vốn.

### Nâng cấp cần làm
- **Chung:** sao lưu rồi chạy `scripts/cap-nhat.sh` (migration tới `0200`; migration module theo từng mục dưới đây).
- **Đề nghị điều chuyển: chi nhánh nhận theo cơ cấu tổ chức — NT-BH-080:** chạy migration; khởi động lại API để module nhận quyền cột mới (`ensureModuleDb`).
- **Nhóm an toàn của #807 — action ghi, mật khẩu công cụ, câu SQL, bộ thử sao lưu site (AN-TOAN-807):** quay về dữ liệu gốc (chạy thật) cần mật khẩu khai ở HT13 → Công cụ & giám sát (mật khẩu xoá hết) hoặc biến `RESTORE_DEFAULT_PASSWORD` / `CATALOG_WIPE_PASSWORD`; **chưa khai thì tính năng tắt** (trước: nhận mật khẩu mặc định viết trong mã). Máy khách gọi thẳng API ghi BCTC / tờ khai GTGT phải gửi `Idempotency-Key`.
- **BH06 Phiếu xuất điều chỉnh lập ở kế toán — module xuat-dieu-chinh (NT-BH-044):** chạy migration module (`npm run module -w @ketoan/api -- migrate xuat-dieu-chinh`); `npm install` để liên kết gói `@bizcity-module/xuat-dieu-chinh` (cập nhật `package-lock.json` ở PR riêng). Đơn vị cần khai mục đích xuất (Quy tắc hạch toán) cho các lý do dùng ở phiếu 0 đ.
- **Bí mật mã hoá theo đơn vị — platform.secrets (BIZCITY-SECRETS-v1):** chạy migration (`npm run db:migrate` / `scripts/cap-nhat.sh`). Muốn dùng bí mật: đặt `BIZCITY_SECRETS_KEY` (`openssl rand -base64 32`) trong `.env`, giữ bản sao an toàn ngoài máy — mất khoá là phải nhập lại bí mật. Không đặt thì ứng dụng chạy như cũ.
- **Đăng nhập WordPress có sub + aud (SPINE-5, C-9-13):** chạy migration (`npm run db:migrate` / `scripts/cap-nhat.sh`). Plugin phát vé bên WordPress cần gửi thêm `sub` và `aud`; 90 ngày sau khi cập nhật thì đặt `WP_SSO_REQUIRE_SUB=1`.
- **Changefeed danh mục cho đồng bộ xuyên app (SPINE-3, Q-SPINE-3):** chạy migration (`npm run db:migrate` / `scripts/cap-nhat.sh`). open-ketoan-bridge (bộ kéo C8) và open-cake có thể chuyển sang kéo theo con trỏ thay vì kéo cả bảng.
- **nginx chuyển Provisioning API `/_sites/` tới api (PHASE-039 B8b):** dựng lại ảnh `web` (`./scripts/cap-nhat.sh` tự làm).
- **Mật khẩu tính năng nguy hiểm không còn viết sẵn trong mã (PHASE-040 B10b):** bản cài nào cần dùng *Xoá hết* hoặc *Đổi công thức giá vốn* thì đặt `CATALOG_WIPE_PASSWORD` và / hoặc `COSTING_FORMULA_PASSWORD` trong `.env` (xem `.env.example`), rồi khởi động lại API.
- **Provisioning API cho trang dùng thử bizcity-web (PHASE-039 B8):** migration điều khiển `0007_owner_reset.sql` tự chạy ở lần gọi Provisioning API đầu tiên (chỉ nới danh sách loại việc). Hợp đồng `bizcity_site_provisioning@1` chỉ thêm, không đổi cái cũ.
- **Hoá đơn điện tử tại quầy (người mua) + báo cáo khách hàng (phiếu NT-BH-034):** dựng lại `dist` của module pos / phieu-ban / voucher / loyalty (action mới). Máy bán gửi người mua có MST thiếu địa chỉ (máy bán React cũ) sẽ bị từ chối — cập nhật máy bán React (tgs_pos NT-BH-034).
- **Chứng từ bán vào sổ chứng từ chung + module ghi được sổ (phiếu NT-BH-033):** chạy migration lõi 0167 rồi migration module pos / phieu-ban / voucher / loyalty (nạp lại dữ liệu cũ một lần bằng `SELECT` gọi hàm ghi — bảng đơn lớn chạy lâu tương ứng số dòng).
- **Giao hàng cho đơn đặt hàng (thông tin giao, chuyến giao qua kho KHG, phí ship, COD) và copy đơn (phiếu NT-BH-032):** chạy migration module phieu-ban; dựng lại `dist` của module pos (action `pos.order.lines`); kế toán khai kho loại KHG cho từng cửa hàng (tick "Xuất bán" ở DM18), mặt hàng dịch vụ phí ship, hình thức thanh toán "COD — <hãng>" (tài khoản phải thu + đối tượng hãng) rồi chọn ở BH17 khối ⑤. Lõi chưa có mặt hàng dịch vụ không theo dõi tồn: dòng phí ship vẫn sinh dòng kho số lượng 1 (giá vốn 0) ở KHG.
- **Tính giá vốn theo chi nhánh trên Cơ cấu tổ chức; lưu từng lần tính:** migration `0151`–`0157` (đổi từ 0149–0155 khi gộp main 19/11); tính lại giá vốn các tháng đã tính (giá cũ đang gom một rổ chung).
- **Kênh bán hàng: danh mục kênh, đơn / phiếu bán mang kênh, báo cáo bán theo kênh (phiếu NT-BH-031):** chạy migration module pos; máy bán React bản NT-BH-031 (ô Nguồn bán theo danh mục, gửi mã kênh); kế toán rà loại online / offline của 14 kênh nạp sẵn. Ô Kênh trên giao diện BH10 cần sửa khung giao diện phiếu hàng (`apps/web`) — việc tiếp.
- **Trả lại hàng bán đợt 3: trả ở cửa hàng khác cùng MST, trả quá hạn có duyệt, hạn trả theo shop, BH11 trả lượt khuyến mại (phiếu NT-BH-030):** chạy migration module pos; khai MST chi nhánh ở DM02 cho các cửa hàng được trả chéo; gán quyền *Duyệt trả quá hạn* nếu cần thêm người; máy bán React cập nhật bản gửi yêu cầu trả quá hạn (bỏ ô gõ tên người duyệt).
- **Kiểm soát tại quầy: số bill theo dạng shop, quà trừ kho khuyến mại, kiểm khách mới trên máy bán (phiếu NT-BH-027, NT-BH-028, NT-BH-029):** chạy migration module pos; khai số kế thừa từng shop (một lần, lấy từ bộ đếm website) và kho quà KKM ở BH17; máy bán React cập nhật bản đọc `codeFormat` / `warehouses`, gửi `deviceId` khi xin dải. Tạo khách rời vào danh mục khi chưa có đơn chờ năng lực lõi (module gọi được `core.partner.create`).
- **Voucher 3 loại: module voucher (đợt phát, mã gắn khách, dùng một lần), máy bán + BH10 trừ voucher TGS / hãng, voucher lần mua sau tự phát (phiếu NT-BH-026):** chạy migration module voucher, pos; kế toán khai hình thức thanh toán cho từng hãng phát voucher (tài khoản phải thu + đối tượng hãng); vé thu ngân (WP SSO) thêm quyền `voucher:use`; máy bán cập nhật bản nhập mã / in voucher lần mua sau (tgs_pos_react). Máy bán ↔ BH10 cùng một mã trong cửa sổ trước khi module voucher nhận sự kiện: ghi "dùng trùng" ở nhật ký mã.
- **Chương trình khuyến mại: nháp → duyệt, cảnh báo trùng, hạn mức lượt theo cửa hàng, báo cáo khuyến mại đã dùng, chuyển chương trình cũ (phiếu NT-BH-025):** chạy migration module pos; gán quyền *Duyệt khuyến mại* cho người duyệt; máy bán cập nhật bản báo hết lượt (tgs_pos_react). Lượt dùng tính từ ngày cài bản (đơn cũ không đếm). Phiếu trả BH11 chưa trả lượt; giá trị quà theo giá vốn chưa có ở báo cáo.
- **Trả lại hàng bán đợt 2: chặn trả đơn có hoá đơn MST, không trả quà đổi điểm, hàng lỗi vào kho trả lại (phiếu NT-BH-024):** khai kho loại KTL "Kho hàng trả lại" cho từng cửa hàng (DM18) rồi chọn ở BH17; máy bán cập nhật bản có chọn tình trạng (tgs_pos_react). Tỷ lệ trả tối đa (bán buôn) chưa giới hạn — chờ kế toán (K3).
- **Đơn đặt hàng: báo giá có hạn → kiểm hạn mức → giữ hàng ở kho KCB → giao nhiều lần thành phiếu bán nháp (phiếu NT-BH-023):** chạy migration module `phieu-ban`; khai kho loại KCB cho từng cửa hàng (DM18), tick KCB vào nghiệp vụ "Xuất bán" của Loại kho, chọn kho giữ hàng ở thẻ Cài đặt của BH20. Loại chứng từ chuyển kho đang "chờ duyệt" thì phiếu giữ hàng nằm ở ACC14 tới khi kế toán duyệt.
- **Máy bán bán đúng bảng giá: không giảm tay, chưa có giá thì không bán (phiếu NT-BH-022):** mọi mã bán ở máy bán phải có giá ở bảng giá cửa hàng / công ty (không có giá thì không bán được).
- **Chặn bán quá tồn: máy bán chặn cứng, phiếu bán nhập tay theo công tắc (phiếu NT-BH-021):** tồn đầu của mọi cửa hàng phải có trong phần mềm kế toán trước khi dùng máy bán (không có tồn thì không bán được).
- **Thùng rác chung cho danh mục: Xoá / Thùng rác / Xoá hết:** migration `0146_thung_rac_danh_muc.sql` (bảng `catalog_trash`, cờ phiên `bizcity.catalog_purge` cho chốt bất biến mặt hàng). API `/api/v1/catalog-trash` (action `core.catalog-trash.trash` / `.restore` / `.purge`).
- **Module mới `loyalty` — sổ điểm thành viên (phiếu NT-BH-020 bước 1):** chạy migration module `loyalty` và đồng bộ module (`module sync`); website (Cổng kế toán) đẩy chính sách từng cửa hàng; vé thu ngân cấp thêm `loyalty:read`.
- **Phiếu bán nhập tay: giá theo cửa hàng, cảnh báo tồn; ghi kết quả chạy thật về website (NT-BH-015 bước 2, NT-BH-017):** đơn vị đã kết nối app `tgs-wp` đồng ý phạm vi sự kiện mới (Tiện ích → Ứng dụng) để phiếu kế toán lập về website.
- **Phiếu bán / trả hàng nhập tay vào sổ thật — module `phieu-ban` (phiếu NT-BH-015 bước 1, chữ chốt nghiep-vu/21):** `npm install` (module mới trong workspace); chạy migration module `phieu-ban`. Chưa có (bước 2): giá theo cửa hàng, khuyến mại, cảnh báo tồn trên màn.
- **Cài đặt bán hàng một màn; phiếu kế toán chênh lệch két khi chốt ca (phiếu NT-BH-014, chữ chốt nghiep-vu/20):** kế toán mở BH17 kiểm tài khoản thiếu / thừa rồi bấm **Ghi** để tạo hai lý do (chưa tạo thì phiếu "chưa lập").
- **Mục thu/chi theo danh mục chuẩn:** migration 0105_muc_thu_chi_chuan (mã cũ của 0104 không có trong danh mục chuẩn: chưa dùng thì xoá, đã dùng thì ngừng theo dõi).
- **Mục thu / chi và báo cáo Dòng tiền:** chạy migration 0104_muc_thu_chi (mở loại `cash_item` của dimensions, thêm cột `accounts.track_cash_item`, nạp danh mục mặc định cho mọi đơn vị).
- **Module `pos` — thanh toán QR, người mua hoá đơn điện tử, bắt buộc mở ca, tồn cả cửa hàng (NT-BH-009, NT-BH-010, NT-BH-011):** `module migrate pos` (migration module 0006).
- **Module `pos` — màn quản trị bán lẻ: Đơn bán máy POS, Phiếu trả hàng, Sổ ca bán, Tổng quan bán lẻ, Cài đặt bán hàng (NT-BH-008):** `module migrate pos` (0005); cấp quyền `pos:report` cho vai trò kế toán / quản lý.
- **Module `pos` — danh mục, giá theo chi nhánh, tồn của chi nhánh; ca bán và báo cáo (NT-BH-006, NT-BH-007):** `module migrate pos` (migration module 0004, cấp quyền đọc 2 khung nhìn mới khai ở `data.reads`).
- **Module `pos` — sự kiện cho bản sao sổ ở website; app `tgs-wp`:** đặt `APP_WEBHOOK_URL_TGS_WP` = `https://<website>/wp-json/tgs-pos/v1/ketoan-events`; kết nối app `tgs-wp` ở từng đơn vị, chép bí mật webhook (chỉ hiện một lần) vào `TGS_KETOAN_WEBHOOK_SECRET` của website.
- **Khung nhìn giá bán theo chi nhánh và tồn theo chi nhánh; mã lỗi ca bán (module pos, phiếu NT-BH-006 / 007):** chạy migration 0109. Module đọc hai khung nhìn mới phải khai ở `data.reads` của manifest (quyền cột được cấp lúc `module migrate`).
- **Khung nhìn mặt hàng có ô Biến thể / Gửi lên thuế; họ mã lỗi `POS_*` (đề xuất P-MP-5, P-MP-6 của module pos):** chạy migration 0102 (số lấy lúc gộp).
- **Module `pos` W2 — hoàn hàng, đổi hàng, huỷ đơn, tra đơn, khách hàng (NT-BH-005):** `module migrate pos` (0003) → `module sync`.
- **Module `pos` W1 — đơn bán tại quầy từ máy bán POS vào sổ:** cần mục Core ở trên (0102); `module migrate pos` (0001, 0002) → `module sync` → `module activate pos`.
- **Bảng tham số báo cáo dạng ngăn kéo bên phải:** kéo ảnh web mới.
- **Nhập Excel dùng chung 4 bước (TI14):** kéo ảnh api và web mới.
- **Giao diện Xanh, thêm nhanh danh mục ngay trên chứng từ (cập nhật trải nghiệm đợt 1):** kéo ảnh api và web mới.
- **Bản cài biết kết quả bộ kiểm của chính nó (PHASE-034 S034-11):** kéo ảnh api mới. Dựng ảnh lâu hơn vài giây (chép cả repo vào giai đoạn `conformance`).
- **Bỏ màn Thiết kế hạch toán (ACC92): tài khoản khai một nơi ở Tài khoản ngầm định (ACC41) (PHASE-026):** kéo ảnh api, web mới.
- **Thẻ Cổng & bộ kiểm đủ: trụ cột, test của từng mã; trigger CSDL và bộ kiểm CI có sổ (PHASE-034 B3b, S034-6):** kéo ảnh api mới (ảnh chép thêm `docs/standard/cong-kiem.json`).
- **Thẻ Nhà phát triển ở HT10: tiến độ chín công cụ dev theo sáu tiêu chí sinh từ mã (PHASE-034 B5a, S034-8):** kéo ảnh api mới (ảnh chép thêm `docs/standard/cong-cu-dev.json`).
- **Thẻ Bộ máy ở HT10: 13 engine của Core, mức đo từ mốc việc (PHASE-034 B4, S034-7):** kéo ảnh api mới (ảnh chép thêm `docs/standard/bo-may.json`, `docs/phases/bang-viec.json`).
- **Thẻ Nền móng ở HT10 chạy trên bản cài Docker (PHASE-034 B1, S034-3):** kéo ảnh api mới (`scripts/cap-nhat.sh`).
- **Thiết kế hạch toán: lý do theo màn, sơ đồ dây chuyền định khoản (PHASE-026):** chạy migration 0095 (gán sẵn lý do mặc định cho từng màn).
- **Form mặt hàng gọn hơn, tên không trùng, biến thể Cận date (PHASE-026):** chạy migration 0094.
- **Ô Gửi lên thuế trên mặt hàng (PHASE-026):** chạy migration 0093 (thêm cột, tắt gửi thuế cho hàng Nội bộ). Hệ thống bán hàng tự kéo lại danh mục một lượt.
- **Sản phẩm con và ô Biến thể, giai đoạn 1 chuyển mã số (PHASE-026):** chạy migration 0092. Khoảng 9 giây trên 42.016 dòng; không đổi `updated_at`. Hệ thống bán hàng (tgs_accounting_bridge) tự kéo lại danh mục một lượt để nhận `itemId` và `variantCode`.
- **E1 (điền giá vốn) qua hàm SECURITY DEFINER; ứng dụng không còn sửa trực tiếp số tiền sổ cái (PHASE-004 S004-17, D004-15):** người cài đặt cần quyền tạo vai trò `ketoan_ledger_cost`; nếu không migration dừng và in lệnh `CREATE ROLE` để quản trị CSDL chạy trước. Giá trị tiền không đổi; hiệu năng giữ nguyên (cùng `unnest` theo lô 10.000).
- **Sổ nhật ký hiện tên đối tượng lúc ghi; khung nhìn bizcity_read thêm partner_name (PHASE-029 S029-19 đợt 2b):** chạy migration 0090 (đã có 0087 của đợt 1).
- **Dấu vết ở CSDL cho mọi thay đổi đầu bút toán, kể cả UPDATE viết thẳng (PHASE-004 S004-14, review R1 RV-R1-14):** chạy `npm run db:migrate`. Mỗi lần định khoản lại đổi thông tin đầu sinh thêm một dòng `audit_logs` (sự kiện hiếm). Cảnh báo "sửa ngoài ứng dụng" và bảng theo dõi là S004-15 / S004-16 (chưa có).
- **Thuộc tính có hiệu lực của đối tượng / chi nhánh / kho và tên đối tượng lúc ghi trên sổ cái (PHASE-029 S029-19 đợt 1):** chạy migration 0087 (tự điền phiên bản 1 cho dữ liệu có sẵn, chạy lại an toàn).
- **Gỡ cờ thoát allow_ledger_purge khỏi trigger sổ cái, thu quyền xoá của ketoan_app (PHASE-004 S004-12, review R1 RV-R1-01):** chạy `npm run db:migrate`. Script hay SQL tự viết dùng cờ `allow_ledger_purge` để dọn sổ sẽ không còn hiệu lực: dùng đường E3 (`scripts/xoa-chung-tu.sh`, superuser, có sao lưu). TRUNCATE chưa từng được cấp cho `ketoan_app`; thu thêm cho chắc. Bản cài chưa chạy API bằng `ketoan_app` (PHASE-001 mục 0.7) thì chỉ lớp trigger có tác dụng; chủ bảng / superuser vẫn tắt được trigger (`DISABLE TRIGGER`) — chẩn đoán `LEDGER_TRIGGERS` phát hiện sau đó.
- **Hàng việc "Chờ kế toán xem" và nút Đánh dấu đã xem (PHASE-031 W2c, ADR-0031):** chạy `npm run db:migrate`. Sự việc cũ có `policy_check` mang phát hiện sẽ hiện ở hàng việc cho tới khi được đánh dấu đã xem.
- **Mã có phiên bản cho đối tượng / chi nhánh / kho: entity_codes và resolveEntity (PHASE-026 S026-4 đợt 1):** chạy migration 0085 (tự điền mã cho dữ liệu có sẵn, chạy lại an toàn). Đợt này chưa có đơn vị tính, lý do.
- **Lỗi trigger sổ cái ra đúng mã hợp đồng: không cân, khoá kỳ, sổ chỉ thêm (PHASE-029 S029-33, review R1 RV-R1-02):** bên tích hợp đang rẽ nhánh theo `POSTING_FAILED` cho lỗi khoá kỳ / sửa sổ cần xử lý thêm `PERIOD_LOCKED` và `CONFLICT` + `LEDGER_APPEND_ONLY` (HTTP 422 → 409). Chưa có tag phát hành nào dùng hành vi cũ.
- **Sửa trùng số migration 0080: gói K3 đổi sang 0081 / 0082 (PHASE-029):** chạy `npm run db:migrate` như thường. Bản cài đã kéo `main` trong khoảng 2026-11-08 và đã áp tên cũ sẽ tự ghi nhận tên mới.
- **Gói K3 đợt 1: người tạo sự việc bắt buộc, khoá kỳ ở CSDL (PHASE-029 S029-17, PHASE-030 S030-42 / D030-16):** chạy migration 0081, 0082. 0081 điền dòng rỗng bằng `system:<doc_type>`; gặp người tạo là chuỗi trắng thì **dừng** bằng câu tiếng Việt, không tự sửa — xem và ghi đúng người tạo rồi chạy lại. Đường lui: `DROP NOT NULL` + bỏ ràng buộc (0081), `DROP TRIGGER` (0082).
- **Không còn mật khẩu viết sẵn trong mã: SC-SEC-5, mật khẩu công cụ, mật khẩu quản trị ban đầu (PHASE-027, CK-3 + Q027-5):** cài bằng docker / `scripts/cai-nhanh.sh` không đổi (`.env` vẫn đặt `SEED_ADMIN_PASSWORD`). Muốn dùng công cụ dữ liệu mẫu thì đặt `PURCHASE_SEED_PASSWORD` trong `.env` rồi khởi động lại API; bản thật nên để trống ([DEPLOY D-10](docs/ops/DEPLOY.md)).
- **Căn cứ của khoá cấu hình: setting_values.basis, basis / usedBy ở registry (PHASE-030, S030-43):** chạy migration 0078 (chỉ thêm cột, không đổi dòng nào). Căn cứ pháp lý (luật, thông tư) chưa điền: chờ kế toán trưởng xác nhận (S030-12 / S030-35).
- **Mọi bút toán có chứng từ gốc: event_id bắt buộc ở CSDL (PHASE-030, S030-41):** chạy migration 0077. Nếu bản cài có bút toán rỗng `event_id`, migration **dừng** với câu tiếng Việt nêu số dòng và số bút toán đầu, không tự sửa sổ: báo nhóm Lõi (PHASE-030 · 25 §2 D030-15b). Chưa gặp bản cài nào như vậy (0 / 89.547 và 0 / 123 ở hai CSDL test).
- **Hàng việc: đếm chứng từ theo trạng thái và thanh "Việc cần làm" (PHASE-030, S030-31):** chạy migration 0076 (chỉ tạo view, không đụng dữ liệu).
- **Thư viện tiền: làm tròn nửa xa số 0, chia dư lớn nhất, lịch đều (PHASE-030, S030-19):** `npm run build -w @ketoan/contracts` trước khi build gói mua hàng. Chưa có migration.
- **Xương cá: định danh xuyên suốt (PHASE-026, S024-11, S026-19..23):** chạy migration 0067–0072. Bản nội bộ có phiếu trả XTR1 thì tính lại giá vốn các tháng chưa khoá để áp công thức mới. CSDL cần có sẵn gói `pg_trgm` (ảnh `postgres:16-alpine` đã có). `meta.total` của `GET /api/v1/products` đếm tới 100.001 thì dừng. Thử trên 42.016 mặt hàng hết khoảng 23 giây; số đo 21 triệu dòng ở `docs/core/06-xuong-ca-dinh-danh.md`.

### Bảo mật
- **Nhóm an toàn của #807 — action ghi, mật khẩu công cụ, câu SQL, bộ thử sao lưu site (AN-TOAN-807):** bỏ mật khẩu mặc định công khai trong mã nguồn (SC-SEC-5), so mật khẩu bằng `timingSafeEqual`; danh sách cột sao lưu danh mục là mảnh `sql` cố định thay cho `sql.raw` (SC-SEC-2).
- **Bí mật mã hoá theo đơn vị — platform.secrets (BIZCITY-SECRETS-v1):** giá trị không bao giờ vào log, nhật ký, bằng chứng, thông báo lỗi; nhật ký chỉ ghi "đã đổi" / "đã đọc". Bản sao lưu chỉ mang bản mã. Bản mã gắn đơn vị + tên + phạm vi (chép sang dòng khác không giải được). Sai khoá gốc báo `SECRETS_KEY_MISMATCH`, không giải ra rác. Phiên người dùng (kể cả chủ đơn vị) không đọc được giá trị; chỉ khoá app được chủ đơn vị đồng ý quyền `secrets:read:<module>`.
- **Người tạo đối tượng qua core.partner.upsert (NT-BH-035):** `createdBy` chỉ là nhãn hiển thị, luôn kèm tên khoá / người gọi thật; không dùng cho quyền.
- **Đăng nhập WordPress có sub + aud (SPINE-5, C-9-13):** vé vẫn ký HMAC-SHA256, hạn ≤ 5 phút. Thêm: `aud` chặn dùng vé của app khác; `sub` ổn định thay email làm khoá danh tính; chặn chiếm tài khoản qua email trùng. `is_active = false` vẫn chặn.
- **Changefeed danh mục cho đồng bộ xuyên app (SPINE-3, Q-SPINE-3):** route chỉ đọc, quyền `catalog:read`, cô lập theo đơn vị như mọi route danh mục; `data` của partners / branches không gồm cột ngân hàng, hạn mức.
- **Provisioning API cho trang dùng thử bizcity-web (PHASE-039 B8):** mật khẩu mới chỉ ở `site_jobs.result_enc` (mã hoá) tới lần đọc đầu; không ghi nhật ký.
- **Khối bằng chứng trong mẫu PR, danh tính người đóng góp (PHASE-040 B3):** gộp danh tính bằng tài khoản GitHub thay cho `.mailmap`, để không công khai thêm email của người đóng góp.
- **Bộ chấm tiến độ theo PR (PHASE-040 B2):** điểm theo người không commit vào repo, vì repo công khai (Q040-5). Thư mục `docs/reviews/tien-do/.local/` được bỏ qua khi commit.
- **Nhật ký lỗi cố định của bản cài (PHASE-038, luật R-LOG):** log không chứa mật khẩu, token, thân yêu cầu, MST / SĐT / email cá nhân, số tài khoản (R-LOG-4); gói `lay-log.sh` không chứa giá trị `.env`; route lỗi giao diện công khai nhưng khuôn chặt, che dữ liệu, giới hạn nhịp.
- **Chính sách: ngưỡng duyệt vào sổ đăng ký (`approval.levels@1`, `store = settings`) + DG-POLICY-6 (PHASE-031 S031-7, S031-32 phần đo):** action mới cần `settings:write`; không mở cho MCP / AI.
- **Chính sách: rulepack `policy` + làn `policy` của truy vết (PHASE-031 S031-17, S031-23):** `GET /api/v1/lineage/policy` quyền `ledger:read`, lọc `tenant_id` như các route truy vết khác.
- **Module `pos` — thanh toán QR, người mua hoá đơn điện tử, bắt buộc mở ca, tồn cả cửa hàng (NT-BH-009, NT-BH-010, NT-BH-011):** website chưa gọi thẳng module được (khoá app chỉ xin quyền Core) — xác nhận QR do máy bán của thu ngân chuyển tiếp, ghi rõ nguồn.
- **Module `pos` — danh mục, giá theo chi nhánh, tồn của chi nhánh; ca bán và báo cáo (NT-BH-006, NT-BH-007):** phạm vi chi nhánh của người dùng chưa thi hành ở Core (PHASE-028 W3) — module lọc theo chi nhánh của yêu cầu; không có đường đọc tồn chi nhánh khác.
- **Module `pos` — sự kiện cho bản sao sổ ở website; app `tgs-wp`:** chữ ký `Bizcity-Signature` (HMAC-SHA256, bí mật riêng từng đơn vị × app), website từ chối lệch giờ > 5 phút; `Idempotency-Key` = id sự kiện.
- **Khung nhìn giá bán theo chi nhánh và tồn theo chi nhánh; mã lỗi ca bán (module pos, phiếu NT-BH-006 / 007):** `security_invoker` (RLS bảng gốc), trigger chặn ghi. Phạm vi chi nhánh của người dùng chưa thi hành ở Core (PHASE-028 W3): module lọc theo chi nhánh của yêu cầu.
- **Khung nhìn mặt hàng có ô Biến thể / Gửi lên thuế; họ mã lỗi `POS_*` (đề xuất P-MP-5, P-MP-6 của module pos):** khung nhìn giữ `security_invoker` (RLS bảng gốc) và trigger chặn ghi. Vé WP vẫn bỏ quyền lạ (không có trong Core, không thuộc module đang bật).
- **Module `pos` W2 — hoàn hàng, đổi hàng, huỷ đơn, tra đơn, khách hàng (NT-BH-005):** quyền riêng `pos:return` / `pos:cancel`; tìm khách chỉ đọc `bizcity_read.partners` (RLS theo đơn vị).
- **Module `pos` W1 — đơn bán tại quầy từ máy bán POS vào sổ:** module chỉ đọc `bizcity_read.*` (RLS theo đơn vị); mọi action dùng quyền riêng `pos:sell` (manifest) — phiên thu ngân không cần `documents:write`, gọi chứng từ của Core bị 403. Số điện thoại khách mới nằm trong `input` của bằng chứng: Core chưa che dữ liệu cá nhân trong bằng chứng (STD-DATA-10, đề xuất P-MP-9).
- **Lỗi Kernel mang ngữ cảnh chứng từ và phương án khắc phục (PHASE-022 S022-17, RV-R1-06):** `context` chỉ có khoá trong danh sách đóng, không SQL, bảng, đường dẫn, dữ liệu cá nhân.
- **Màn "Sửa đầu bút toán" (SC02) và xác nhận của kế toán trưởng (PHASE-004 S004-16, D004-14, D004-16):** đọc nhật ký theo đơn vị; xác nhận không sửa / xoá dấu vết cũ; khoá API không xác nhận được.
- **E1 (điền giá vốn) qua hàm SECURITY DEFINER; ứng dụng không còn sửa trực tiếp số tiền sổ cái (PHASE-004 S004-17, D004-15):** thu hẹp từ "mọi dòng sổ cái, không dấu vết" xuống "chỉ dòng giá vốn chờ, có dấu vết"; hàm là bề mặt mới (không SQL động, kiểm tham số). Chưa được: `ketoan_app` vẫn gọi hàm với số tiền tuỳ ý cho dòng giá vốn chờ (bản chất của việc điền giá vốn).
- **Cảnh báo sửa đầu bút toán ngoài ứng dụng (PHASE-004 S004-15a, D004-13):** chỉ đọc `audit_logs` theo đơn vị.
- **Thực hiện chương trình khuyến mại: `program[]` ở theo dõi chính sách (PHASE-031 W4c, ADR-0031):** chỉ đọc, lọc `tenant_id`; cần `catalog:read`.
- **Cửa nạp tính lại quà theo chính sách: `IN-POL-004` (PHASE-031 W2b, ADR-0031):** chỉ đọc; cảnh báo không lộ nội dung chính sách ngoài số lượng quà.
- **Màn Chính sách ở Hệ thống (HT15): một trang bốn tab (PHASE-031 W4b, ADR-0031):** màn chỉ đọc; nút *Đánh dấu đã xem* cần `documents:write` và đi qua action có bằng chứng (W2c).
- **Dấu vết ở CSDL cho mọi thay đổi đầu bút toán, kể cả UPDATE viết thẳng (PHASE-004 S004-14, review R1 RV-R1-14):** đóng kẽ hở sửa đầu bút toán không để lại dấu vết. Giới hạn: chủ bảng / superuser vẫn tắt được trigger (chẩn đoán `LEDGER_TRIGGERS` phát hiện sau).
- **API đọc chính sách: sổ đăng ký, theo dõi thực hiện, truy vết ngược (PHASE-031 W4a, ADR-0031):** chỉ đọc, lọc `tenant_id`; khoá API cần `catalog:read`.
- **Cập nhật thông tin đầu bút toán (E2) có nhật ký trước / sau (PHASE-004 S004-13, review R1 RV-R1-14):** nhật ký chỉ phủ đường của ứng dụng (`posting.service`). Một câu `UPDATE ledger_entries` viết thẳng bằng vai trò `ketoan_app` vào bảy cột này vẫn được trigger cho phép và **không để lại nhật ký**; chặn hoặc kiểm bằng trigger là câu hỏi Q004-5 của chủ dự án.
- **Thuộc tính có hiệu lực của đối tượng / chi nhánh / kho và tên đối tượng lúc ghi trên sổ cái (PHASE-029 S029-19 đợt 1):** `entity_attributes` có RLS cô lập theo đơn vị như `entity_codes`.
- **Sự kiện chính sách qua outbox: `bizcity.policy.published` / `.retired` (PHASE-031 W3b, ADR-0031):** `data` không chứa nội dung chính sách; người nhận phải có quyền `catalog:read` để tải nội dung.
- **Gỡ cờ thoát allow_ledger_purge khỏi trigger sổ cái, thu quyền xoá của ketoan_app (PHASE-004 S004-12, review R1 RV-R1-01):** đóng cửa sau cho phép bất kỳ phiên nào xoá hoặc sửa bút toán chỉ bằng một câu `set_config`.
- **Hàng việc "Chờ kế toán xem" và nút Đánh dấu đã xem (PHASE-031 W2c, ADR-0031):** hành động ghi cần `documents:write`; bảng bằng chứng có RLS theo đơn vị và trigger chặn sửa / xoá.
- **Mã có phiên bản cho đối tượng / chi nhánh / kho: entity_codes và resolveEntity (PHASE-026 S026-4 đợt 1):** `entity_codes` có RLS cô lập theo đơn vị như `item_codes`.
- **Bộ review theo nhịp và bản đồ phase → phiên bản (docs/reviews/, R1 nền móng):** biên bản R1 ghi nhận RV-R1-01 (vai trò ứng dụng có `DELETE` trên `ledger_*` và cờ thoát trigger là biến phiên) là việc chặn trước khi đóng v0.1.0 — chưa sửa trong PR này.
- **Gói K3 đợt 1: người tạo sự việc bắt buộc, khoá kỳ ở CSDL (PHASE-029 S029-17, PHASE-030 S030-42 / D030-16):** 0081 tắt riêng trigger `accounting_events_no_delete` trong chính giao dịch migration (khoá độc quyền bảng) chỉ để điền dòng rỗng; người lập đã có giá trị vẫn không đổi được.
- **Không còn mật khẩu viết sẵn trong mã: SC-SEC-5, mật khẩu công cụ, mật khẩu quản trị ban đầu (PHASE-027, CK-3 + Q027-5):** hai mật khẩu đã công bố trong git (`Admin@123`, mật khẩu công cụ cũ) không còn mở được gì nếu chưa đặt biến; bản cài đang dùng mật khẩu công cụ cũ nên đặt `PURCHASE_SEED_PASSWORD` mới.
- **Căn cứ của khoá cấu hình: setting_values.basis, basis / usedBy ở registry (PHASE-030, S030-43):** `url` trong căn cứ chỉ nhận `https://`; trường lạ bị từ chối; không đổi quyền ghi (`settings:write`).
- **Màn Cấu hình hệ thống (HT13) bản chỉ đọc (PHASE-030, S030-39):** chỉ đọc; không bao giờ trả giá trị của khoá bí mật hoặc khoá chưa có phiên bản (D030-13); mọi truy vấn lọc theo đơn vị.
- **Hàng việc: đếm chứng từ theo trạng thái và thanh "Việc cần làm" (PHASE-030, S030-31):** view `security_invoker`, chặn ghi bằng trigger; mọi truy vấn lọc `tenant_id`.

### Lỗi đã biết
Chủ dự án chọn phát hành kèm danh sách này (2026-12-03). Kết quả cổng [RELEASE.md §2](docs/ops/RELEASE.md) trên `dev` 62278bf, chạy trên máy cục bộ (GitHub Actions đang khoá):
- **Test (7 tệp đỏ / 438):** `costing` — báo cáo nhập xuất tồn gom theo phân loại lệch số nhập / xuất sau khi tách chuyển kho (NT-KHO-005); `nt-bh-035` — dòng `G1` của đơn BH20 được giữ hàng; `phu-luc-hop-dong` — hợp đồng đã duyệt chặn cả sửa mô tả; `sinh-ma-hang` — mã biến thể có chữ đầu bị từ chối; `san-pham-con` — tự nhận mặt hàng theo mã NCC khi NCC đổi tên (NT-MH-002); `module-manifests` — manifest `mua-hang` khai `mua-hang.invoice.scan` chưa đăng ký; `authz-manifest` — `bizcity.authz.json` chưa sinh lại. Mỗi lỗi cần người giữ mã chốt sửa mã hay sửa test (#804). `ap-rieng`, `mua-hang-ncc` chỉ hỏng khi chạy cả bộ (tiến trình test thoát giữa chừng), chạy riêng đạt.
- **selfcheck --strict:** SC-FLOW-1 (các dòng CLAIMS đang làm chồng phạm vi), SC-LOG-2 (3 chỗ nuốt lỗi ở `PhieuMuaForm.tsx`). Các nợ khác đã nhận vào `baseline.json` kèm lý do, trả trước 0.3.0 (#807).
- **npm audit (mức cao):** cần nâng major hoặc chưa có bản vá — `zod` 4 / `fastify-type-provider-zod` 7 (đi cùng lõi open-silk 0.8), `react-router-dom` 7, `@fastify/swagger-ui` 6 (kéo `@fastify/static` đã vá; hoặc tắt Swagger UI ở bản chạy thật), `kysely` (chưa có bản vá — không dùng `Kysely<any>` với khoá đường dẫn JSON từ người dùng), `xlsx` (chưa có bản vá — chỉ đọc tệp tin cậy). `@xmldom/xmldom` đã vá lên 0.9.12 trong bản này (#809).
- **Chưa chạy:** diagnostics trên bản sao ẩn danh dữ liệu thật và thử nâng cấp `v0.1.0` → 0.2.0 trên bản sao dữ liệu thật (cổng 2, 3); đo hiệu năng (cổng 5); thời gian chạy thử rc ≥ 3 ngày (RELEASE.md §3.4). Đơn vị đang dùng nên sao lưu và nâng cấp thử trên bản sao trước.
- **Mục `[0.1.0]`** bên dưới ghi ngày 2026-10-29, còn tag `v0.1.0` gắn ngày 2026-11-29 trên commit 062a80d (#808).

### Chi tiết theo tính năng

### selfcheck --strict: nhận nợ tích luỹ vào baseline có lý do (PHAT-HANH-0.2.0 đợt 3, #807) <!-- [2026-12-03 06:48 PM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 — mục CHANGELOG -->

- **Đổi:** `tests/conformance/baseline.json` — 151 nợ mới của 16 kiểm (SC-UI-1, SC-SIG-1/2, SC-DOC-4/5/6/7, SC-API-2, SC-CON-7, SC-DEV-1, SC-ERR-2, SC-EVD-1, SC-EVT-1, SC-LAYER-2, SC-MOD-2, SC-STD-5) ghi kèm `why` và `ref: "#807 · trả trước 0.3.0"`, theo quyết định của chủ dự án 2026-12-01; bánh cóc bỏ 183 nợ đã hết. Không nới luật kiểm nào.
- **Còn lại:** selfcheck --strict còn 3 kiểm không đạt: SC-FLOW-1 (các dòng CLAIMS đang chồng phạm vi thật), SC-FLOW-3 (bảng việc sinh lại lúc phát hành), SC-LOG-2 (3 chỗ nuốt lỗi ở `PhieuMuaForm.tsx` — người giữ dòng NT-MH sửa).

### Test trôi máy móc của #804 — manifest, sổ cổng kiểm, test theo nền cũ (PHAT-HANH-0.2.0 đợt 2a) <!-- [2026-12-03 12:40 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 — mục CHANGELOG -->

- **Sửa:** manifest nói thật về action (STD-MOD-2): `ke-toan` thêm `ke-toan.financial-statement.save/delete`, `thue` thêm `thue.vat-return.delete/accept` (đã thành action ở AN-TOAN-807), `mua-hang` thêm 28 action đã đăng ký mà chưa khai (AI đọc hợp đồng, hợp đồng / phụ lục / đơn áp dụng gửi duyệt – duyệt – từ chối – huỷ, chia chính sách theo chi nhánh…), `ban-hang` khai `ban-hang.cash-movement.list`, `ban-hang.cash-fund.get`.
- **Sửa:** quyền `mua-hang:doi-chieu-hoa-don-xem` (màn MH31 Đối chiếu hoá đơn) khai ở manifest `mua-hang` — vai như `mua-hang:doi-chieu-xem`.
- **Sửa:** sổ cổng kiểm `docs/standard/cong-kiem.json` sinh lại: `scripts/cong-kiem.mjs` dùng chung bộ đọc repo với selfcheck nên đọc được mã chẩn đoán và mã phát hiện của gói lõi đã cài; SC-GATE-2 hết lỗi `r.coreText is not a function`. Gắn trụ cột: `PARTNER_TAX_MISMATCH` → 0, `SC-LOG-*` → VI.
- **Sửa:** test theo nền riêng trước đổi nguồn lõi: quét mật khẩu đã công bố trên mã của repo (`apps/api/src`, `packages/kernel`, `packages/ketoan-legacy`, `modules`); câu báo "đang tắt" không còn nêu tên biến môi trường; danh sách `PART-HINT-*` có 005; vai `staff` chỉ có `catalog:read` trong quyền lõi (phân hệ được giao thêm quyền riêng).
- **Sửa:** `site-lifecycle` — bước dọn site đã xoá mềm chạy theo cùng mốc `now` cố định của test (gọi theo giờ thật thì từ 2026-11-27 bản `_cu_` mới cũng bị dọn).
- **Còn lại:** `authz-manifest` đỏ đến khi `bizcity.authz.json` được sinh lại (`UPDATE_AUTHZ=1`) — tệp do NT-BH-079 giữ.

### Đề nghị điều chuyển: chi nhánh nhận theo cơ cấu tổ chức — NT-BH-080 <!-- [2026-12-02 05:18 PM Võ Hoàng] NGHIEM-THU — NT-BH-080: mục CHANGELOG (đóng góp) -->

- **Thêm:** migration `0199_doc_chi_nhanh_cap_tren_co_cau.sql` — khung nhìn `bizcity_read.branches` thêm cột cuối `unit_parent_code` (mã đơn vị cấp trên theo cơ cấu tổ chức DM16, `branches.unit_parent_id`). Cột cũ giữ nguyên thứ tự và nghĩa (`parent_code` vẫn theo phân cấp kho tổng `parent_id`).
- **Sửa:** KHO04 Đề nghị điều chuyển (module `de-nghi-dieu-chuyen`): ô "Gửi tới chi nhánh" lấy cấp trên theo cơ cấu DM16 — cửa hàng cùng cấp trên ở DM16 thấy nhau dù phân cấp kho tổng lệch (trước: chỉ thấy cấp trên).
- **Nâng cấp cần làm:** chạy migration; khởi động lại API để module nhận quyền cột mới (`ensureModuleDb`).

### Nhóm an toàn của #807 — action ghi, mật khẩu công cụ, câu SQL, bộ thử sao lưu site (AN-TOAN-807) <!-- [2026-12-02 07:12 PM Johnny Chu - Chu Hoàng Anh] AN-TOAN-807 — mục CHANGELOG -->

- **Thêm:** `apps/api/test/an-toan-807.test.ts` — quay về dữ liệu gốc khi chưa khai mật khẩu bị tắt; bốn lệnh ghi mới là action bắt buộc Idempotency-Key.
- **Đổi:** ghi / xoá bộ BCTC đã lập (`PUT /api/v1/financial-statements`, `DELETE …/:id`) và xoá / chấp nhận tờ khai GTGT (`DELETE /api/v1/vat-returns`, `POST …/accept`) chạy qua `defineAction` (SC-ACT-1): cùng đường dẫn, cùng quyền theo thao tác; thêm bằng chứng `audit_logs` và **bắt buộc header `Idempotency-Key`** (giao diện đã gửi sẵn). 8 route sổ lỗi HT20 / `ket-noi` khai `@bizcity-route` và vào `route-giu.json`; 6 route `ket-noi` khai thẳng `config: { public: true }` (SC-API-3) — vẫn xác thực bằng khoá kết nối như cũ. Action `kho.transfer.ship` khai thêm `ledger` (SC-ACT-2); `lapBctcService.save` đổi tên `ghiBo` (không sinh bút toán — tên trùng làm kiểm báo nhầm).
- **Sửa:** bộ thử `site-backup` / `site-provisioning-lifecycle` (#804) không còn mặc định chạy `pg_dump` trong container `ketoan-db-1` — trên máy dev tên đó thường là máy chủ database khác, nên ca kiểm hỏng ở bước sao lưu. Nay: đặt `KETOAN_DB_CONTAINER` → chạy trong container đó; không đặt → `pg_dump` của máy; không có cả hai → bỏ qua, in lý do. Lõi không có lỗi host / cổng ở đường này.
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** quay về dữ liệu gốc (chạy thật) cần mật khẩu khai ở HT13 → Công cụ & giám sát (mật khẩu xoá hết) hoặc biến `RESTORE_DEFAULT_PASSWORD` / `CATALOG_WIPE_PASSWORD`; **chưa khai thì tính năng tắt** (trước: nhận mật khẩu mặc định viết trong mã). Máy khách gọi thẳng API ghi BCTC / tờ khai GTGT phải gửi `Idempotency-Key`.
- **Bảo mật:** bỏ mật khẩu mặc định công khai trong mã nguồn (SC-SEC-5), so mật khẩu bằng `timingSafeEqual`; danh sách cột sao lưu danh mục là mảnh `sql` cố định thay cho `sql.raw` (SC-SEC-2).

### Mã mặt hàng không cấp lại ngoài chuỗi gộp — MD-2, ADR-0001 sửa đổi 1 (#833) <!-- [2026-12-02 09:30 AM Johnny Chu - Chu Hoàng Anh] MD2-MA-KHONG-CAP-LAI — mục CHANGELOG -->

- **Đổi:** migration `0196_ma_khong_cap_lai.sql` — (1) xoá mặt hàng (chưa nhập xuất) rồi tạo lại **cùng mã** ⇒ **gắn lại định danh cũ** (`item_id` cũ bật lại; trước: định danh mới nhận mã cũ); (2) ràng buộc `item_codes_khong_cap_lai` (kiểm lúc commit): một (đơn vị, loại mã, mã) chỉ thuộc **một chuỗi gộp** — mã đã đóng cũng không cấp lại cho mặt hàng khác; **gộp mã vẫn chuyển mã sang mặt hàng đích** như cũ. Mã vạch không áp (đã có ghi nhận `barcodeConflict`).
- **Nâng cấp cần làm:** không. Dữ liệu cũ không sửa; nếu bản cài đã có mã cấp lại cho mặt hàng khác (ngoài gộp), bộ đo M-2.tai của open-silk báo — xử lý bằng gộp mã có dấu vết.

### Bảo toàn số cho kế toán — R-MONEY-7…13 (tài liệu) <!-- [2026-11-29 10:05 PM Johnny Chu - Chu Hoàng Anh] R-MONEY-7…13 — mục CHANGELOG -->

- **Thêm:** [PHASE-030 · 18 §9](docs/phases/PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/18-THU-VIEN-TIEN.md) — bảy luật bảo toàn số do chủ chốt 2026-11-29 (số đã ghi sổ là nguồn duy nhất; không tính tiền bằng số thực; làm tròn một lần; chênh lệch làm tròn nhìn thấy được; bất biến kiểm ngay khi ghi; báo cáo cộng từ số đã ghi sổ; Excel / CSV không đoán định dạng). Bản gốc ở open-silk `docs/R-MONEY.md`; R-MONEY-1…6 giữ ở §1. Kèm phần việc của open-ketoan (chưa nhận, giữ chỗ theo R-FLOW trước khi làm).
- **Đổi:** —
- **Sửa:** —
- **Thay đổi định khoản:** — (chỉ tài liệu)
- **Nâng cấp cần làm:** —
- **Bảo mật:** —

### BH06 Phiếu xuất điều chỉnh lập ở kế toán — module xuat-dieu-chinh (NT-BH-044) <!-- [2026-11-26 03:10 PM Võ Hoàng] NGHIEM-THU — mục CHANGELOG NT-BH-044 (đóng góp) -->

- **Thêm:** module `xuat-dieu-chinh` (màn BH06 `/app/xuat-dieu-chinh`): danh sách đủ phiếu 0 đ và có giá (kèm phiếu cũ của cầu nối), lập / Lưu nháp / Lưu = ghi sổ và trừ kho, Huỷ (bút toán đảo, lý do bắt buộc), Chép thành phiếu mới, In 02-VT. Quyền `xuat-dieu-chinh:phieu-xem`, `phieu-lap` (gồm `staff` theo chi nhánh được gán), `phieu-huy`. Bản đồ lỗi `PhieuXuatForm.failure-map.json`.
- **Đổi:** đường cũ `/ban-hang/xuat-dieu-chinh` chuyển hướng sang màn mới; menu Bán hàng bỏ mục BH06 cũ (mục mới lên từ manifest module); lối tắt menu gọn, sơ đồ nhóm Kho, quy trình bán hàng trỏ đường mới.
- **Sửa:** danh sách BH06 cũ không hiện phiếu 0 đ (`stock_adjustment`) — màn mới hiện đủ.
- **Thay đổi định khoản:** — (module nộp docType có sẵn `stock_adjustment` / `sale` qua `ctx.ledger.submit`; phiếu 0 đ gửi `purposeCode` theo bảng lý do → mục đích như cầu nối).
- **Nâng cấp cần làm:** chạy migration module (`npm run module -w @ketoan/api -- migrate xuat-dieu-chinh`); `npm install` để liên kết gói `@bizcity-module/xuat-dieu-chinh` (cập nhật `package-lock.json` ở PR riêng). Đơn vị cần khai mục đích xuất (Quy tắc hạch toán) cho các lý do dùng ở phiếu 0 đ.
- **Bảo mật:** —

### Bí mật mã hoá theo đơn vị — platform.secrets (BIZCITY-SECRETS-v1) <!-- [2026-11-25 09:05 PM Võ Hoàng] FLOW — mục CHANGELOG platform.secrets (đóng góp) --> <!-- [2026-11-25 11:32 PM Võ Hoàng] FLOW — mục CHANGELOG cập nhật: nối ctx.secrets, quyền khoá app, lệnh đổi khoá (đóng góp) -->

- **Thêm:** năng lực `platform.secrets` (available). Module dùng `ctx.secrets.set / get / has / delete` trong action: tên `<module>.<tên>` khai ở manifest `secrets[]` (lược đồ `BIZCITY-MODULE-v1.schema.json` có trường `secrets`), phạm vi tenant / book / branch; `get` chỉ phía máy chủ, giao diện chỉ thấy "đã đặt lúc … bởi …"; set / delete chỉ trong action ghi. Module khai bí mật thì có sẵn action `<key>.secrets.read` (`/api/v1/m/<key>/secrets/read`, GET) cho khoá app có quyền `secrets:read:<key>` (manifest app xin ở `app.scopes`), mỗi lần đọc một dòng nhật ký. Lệnh `scripts/doi-khoa-bi-mat.mjs` đổi khoá gốc (có `--dry-run`). Mã `packages/platform/src/core/secrets.ts`; test `apps/api/test/secrets.test.ts` (13 ca, có ca đầu-cuối với khoá app thật).
- **Đổi:** migration 0184 — bảng `tenant_secret_keys`, `tenant_secrets` (RLS theo đơn vị, không cột bản rõ). Cấu hình mới `BIZCITY_SECRETS_KEY` (`config/env.ts`, `docker-compose.yml`). `ERROR_REASONS` thêm `SECRETS_KEY_MISSING`, `SECRETS_KEY_INVALID`, `SECRETS_KEY_MISMATCH`, `SECRETS_KEY_CREATE`, `SECRETS_CORRUPT`. `ActionContext` có thêm `secrets`.
- **Sửa:** —
- **Thay đổi định khoản:** — (không chạm bảng sổ)
- **Nâng cấp cần làm:** chạy migration (`npm run db:migrate` / `scripts/cap-nhat.sh`). Muốn dùng bí mật: đặt `BIZCITY_SECRETS_KEY` (`openssl rand -base64 32`) trong `.env`, giữ bản sao an toàn ngoài máy — mất khoá là phải nhập lại bí mật. Không đặt thì ứng dụng chạy như cũ.
- **Bảo mật:** giá trị không bao giờ vào log, nhật ký, bằng chứng, thông báo lỗi; nhật ký chỉ ghi "đã đổi" / "đã đọc". Bản sao lưu chỉ mang bản mã. Bản mã gắn đơn vị + tên + phạm vi (chép sang dòng khác không giải được). Sai khoá gốc báo `SECRETS_KEY_MISMATCH`, không giải ra rác. Phiên người dùng (kể cả chủ đơn vị) không đọc được giá trị; chỉ khoá app được chủ đơn vị đồng ý quyền `secrets:read:<module>`.

### Người tạo đối tượng qua core.partner.upsert (NT-BH-035) <!-- [2026-11-25 04:45 PM Võ Hoàng] NT-BH-035 — mục CHANGELOG (đóng góp) -->

- **Thêm:** `core.partner.upsert` (`POST /api/v1/partners/upsert`) nhận trường tuỳ chọn `createdBy` — tên người tạo ở hệ thống gửi sang (vd tài khoản website); chỉ dùng khi tạo mới.
- **Đổi:** —
- **Sửa:** đối tượng tạo qua action này (cầu nối website "Thêm khách" trên máy bán, khách tạo kèm đơn) nay có `created_by` = tên người gọi, hoặc `createdBy · người gọi`; trước để rỗng nên màn Khách hàng / Nhà cung cấp hiện "Tạo bởi —". Cập nhật đối tượng đã có không đổi người tạo. Test `apps/api/test/partner-upsert-created-by.test.ts` (3 ca).
- **Thay đổi định khoản:** — (danh mục, không chạm sổ)
- **Nâng cấp cần làm:** — (trường thêm không bắt buộc; bên gửi cũ không đổi gì)
- **Bảo mật:** `createdBy` chỉ là nhãn hiển thị, luôn kèm tên khoá / người gọi thật; không dùng cho quyền.

### Đăng nhập WordPress có sub + aud (SPINE-5, C-9-13) <!-- [2026-11-24 10:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-5 — mục CHANGELOG; chủ duyệt bizcity_identity@1 1.0.0 ngày 2026-11-24 -->

- **Thêm:** `POST /api/v1/auth/wp-sso` nhận `sub` (`wp:<id>` | `biz:<id>`) và `aud` trong vé, theo `bizcity_identity@1` (bizcity-platform). Khớp người dùng theo `sub` **trước**, email sau; người dùng cũ chưa có `sub` được gắn ở lần đăng nhập đầu có `sub`; **email đã gắn `sub` khác bị từ chối** (không để vé WordPress khác chiếm tài khoản qua email trùng). `aud` khác `WP_SSO_AUD` (mặc định `open-ketoan`) bị từ chối; `sub` sai khuôn bị từ chối. Cấu hình mới `WP_SSO_AUD`, `WP_SSO_REQUIRE_SUB` (mặc định 0: vé thiếu `sub` vẫn vào trong giai đoạn chuyển 90 ngày; bật 1 để bắt buộc). Test `apps/api/test/wp-sso-sub-aud.test.ts` (9 ca). Chữ chốt: BIZCITY-API-v1 §5.2.
- **Đổi:** migration 0183 — `users.external_sub text NULL` (CHECK khuôn `wp:<số>` | `biz:<mã>`, chỉ mục duy nhất `(tenant_id, external_sub)` khi khác NULL). Không UPDATE dữ liệu sẵn có. Kiểu cột khai bằng khai báo gộp `UsersTable` ở cuối `packages/platform/src/db/types.ts` (chèn giữa tệp làm lệch số dòng của ba dấu cũ mà SC-SIG-2 chặn theo số dòng).
- **Sửa:** —
- **Thay đổi định khoản:** — (không chạm bảng sổ, không đổi quyền / vai)
- **Nâng cấp cần làm:** chạy migration (`npm run db:migrate` / `scripts/cap-nhat.sh`). Plugin phát vé bên WordPress cần gửi thêm `sub` và `aud`; 90 ngày sau khi cập nhật thì đặt `WP_SSO_REQUIRE_SUB=1`.
- **Bảo mật:** vé vẫn ký HMAC-SHA256, hạn ≤ 5 phút. Thêm: `aud` chặn dùng vé của app khác; `sub` ổn định thay email làm khoá danh tính; chặn chiếm tài khoản qua email trùng. `is_active = false` vẫn chặn.

### Changefeed danh mục cho đồng bộ xuyên app (SPINE-3, Q-SPINE-3) <!-- [2026-11-24 07:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-3 — mục CHANGELOG; chủ duyệt chuẩn bizcity_spine@1 2026-11-24 -->

- **Thêm:** `GET /api/v1/sync/:axis` (`items` kèm `codes` + `units` · `partners` · `branches`) và `GET /api/v1/sync/:axis/digest` theo `bizcity_sync@1` — chuẩn xương sống `bizcity_spine@1` ở bizcity-platform: app khác (bridge, cake) kéo bản sao theo con trỏ `(updated_at, id)` và đối chiếu bằng băm; dòng ngừng vẫn có mặt (`deleted`). Mã `apps/api/src/modules/sync/`; test `apps/api/test/spine-changefeed.test.ts` (4 ca); hợp đồng MASTER-DATA §3.1, ITEM-MASTER §5.
- **Đổi:** migration 0182 — `branches.updated_at` có mặc định, dòng trống điền bằng `created_at`, NOT NULL; trigger BEFORE UPDATE giữ `updated_at` trên items / partners / branches khi câu UPDATE không tự đặt; trigger AFTER trên `item_codes`, `product_units` chạm `items.updated_at` (đổi mã / ĐVT làm mặt hàng xuất hiện lại trong feed); chỉ mục `(tenant_id, updated_at, id)`. Bảng lớp khai `modules/sync/` (M data/masterdata).
- **Sửa:** <!-- [2026-11-24 08:40 PM Johnny Chu - Chu Hoàng Anh] SPINE-4 --> danh mục trống và chưa có con trỏ thì `meta.cursor` từng là chuỗi rỗng (trái `bizcity_sync@1`); nay trả `1970-01-01T00:00:00Z|` (con trỏ "từ đầu"). Do bộ kiểm hộp đen `spine-contract` (bizcity-platform, SC-SPINE-5) bắt được khi chạy vào bản thử.
- **Thay đổi định khoản:** — (chỉ đọc, không chạm bảng sổ)
- **Nâng cấp cần làm:** chạy migration (`npm run db:migrate` / `scripts/cap-nhat.sh`). open-ketoan-bridge (bộ kéo C8) và open-cake có thể chuyển sang kéo theo con trỏ thay vì kéo cả bảng.
- **Bảo mật:** route chỉ đọc, quyền `catalog:read`, cô lập theo đơn vị như mọi route danh mục; `data` của partners / branches không gồm cột ngân hàng, hạn mức.

### nginx chuyển Provisioning API `/_sites/` tới api (PHASE-039 B8b) <!-- [2026-11-23 01:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B8b: mục CHANGELOG -->

- **Thêm:** —
- **Đổi:** —
- **Sửa:** `docker/nginx.conf` thiếu `location /_sites/` → ở bản cài Docker, mọi lệnh Provisioning API (`/_sites/v1/…`) nhận về `index.html` của giao diện thay vì JSON; Site Manager không tạo được site. Gặp khi dựng `openketoan.com` (SITE_MODE=multi) trên VPS.
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** dựng lại ảnh `web` (`./scripts/cap-nhat.sh` tự làm).
- **Bảo mật:** không đổi — Provisioning API vẫn chỉ trả lời trên `SITE_ADMIN_HOST` và cần khoá `prov_…`.

### Mật khẩu tính năng nguy hiểm không còn viết sẵn trong mã (PHASE-040 B10b) <!-- [2026-11-22 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10b: mục CHANGELOG (S040-23) -->

- **Bảo mật:**
  - Hai thao tác *Xoá hết* (cả danh mục / cả thùng rác) và *Đổi công thức giá vốn* không còn mật khẩu mặc định viết trong mã. Mật khẩu cũ đã công bố trong repo công khai và không còn mở được.
  - Chưa đặt biến `CATALOG_WIPE_PASSWORD` / `COSTING_FORMULA_PASSWORD` thì tính năng đó **tắt**. API trả 403 kèm câu chỉ rõ biến cần đặt.
  - `POST /api/v1/validation-log/form` khai rõ chỉ người dùng đăng nhập mới gọi được; khoá API bị từ chối.
- **Sửa:** kiểm cơ cấu tổ chức đọc sổ qua khung nhìn chỉ đọc `bizcity_read.ledger_entries`.
- **Nâng cấp cần làm:** bản cài nào cần dùng *Xoá hết* hoặc *Đổi công thức giá vốn* thì đặt `CATALOG_WIPE_PASSWORD` và / hoặc `COSTING_FORMULA_PASSWORD` trong `.env` (xem `.env.example`), rồi khởi động lại API.
- **Thêm:** —
- **Đổi:** —
- **Thay đổi định khoản:** —

### Chữ ký kiến trúc cho tệp framework do người đóng góp tạo (PHASE-040 B10f) <!-- [2026-11-23 09:02 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10f: mục CHANGELOG (S040-26) -->

- **Đổi:** 26 tệp framework do người đóng góp tạo được chủ dự án đóng dấu duyệt (R-SIG-1, R-SIG-7). Mỗi tệp chỉ thêm một dòng chú thích, không đổi mã.
- **Không sửa:**
  - Migration đã chạy ở các bản cài, kể cả chỉ để thêm dấu.
  - Dấu cũ sai khuôn của người đóng góp (R-SIG-3).
  - Hai loại này được ghi vào baseline kèm lý do. Dấu mới thì in bằng `node scripts/ky-dau.mjs`.
- **Thêm:** —
- **Sửa:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có.
- **Bảo mật:** —

### Bộ kiểm hướng dẫn theo đúng nút Hướng dẫn của màn (PHASE-040 B10e) <!-- [2026-11-23 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10e: mục CHANGELOG (S040-25) -->

- **Thêm:** trang hướng dẫn cho ba màn mà nút Hướng dẫn còn báo "Chưa có hướng dẫn": Thẻ hướng dẫn (HT17), Phiếu xuất điều chỉnh (BH06), Trợ lý (TI12).
- **Sửa:**
  - Bộ kiểm SC-DOC-6 kiểm đúng trang mà nút Hướng dẫn của màn sẽ mở (`helpKey`), không còn đòi trang theo khoá menu. Trước đây 26 màn bị báo thiếu nhầm, dù màn đã trỏ vào trang có sẵn.
  - Bộ tự kiểm chấp nhận mã chẩn đoán có chữ số, giống khuôn mã lỗi đang dùng.
- **Đổi:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có.
- **Bảo mật:** —

### Hồ sơ in qua action; ngoại lệ nhật ký JSONL; công cụ đối chiếu định khoản là của Kernel (PHASE-040 B10c-2) <!-- [2026-11-23 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10c-2: mục CHANGELOG (S040-24) -->

- **Đổi:**
  - Ghi / bỏ hồ sơ in (`PUT` / `DELETE /api/v1/print-profile`) chạy qua action `core.print-profile.save` / `core.print-profile.delete`. Đường, đầu vào và kết quả giữ nguyên; mỗi lần ghi có thêm biên nhận bằng chứng.
  - `cli/doi-chieu-dinh-khoan.ts` được xếp là công cụ của Kernel (lớp K), theo quyết định của chủ dự án.
  - Nhật ký kiểm HT19 và nhật ký vận hành tiếp tục ghi ra tệp JSONL (`core/run-log.ts`), theo quyết định của chủ dự án. Đây là ngoại lệ hẹp của STD-EVD-4, ghi ở `BIZCITY-EVIDENCE-v1`. Bằng chứng nghiệp vụ vẫn nằm ở bảng.
- **Thêm:** —
- **Sửa:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có.
- **Bảo mật:** —

### Ranh giới phần của Lõi (PHASE-040 B10c-lõi) <!-- [2026-11-23 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10c-lõi: mục CHANGELOG (S040-24) -->

- **Sửa:**
  - Phiên bản bộ bút toán kết chuyển mẫu ghi qua `documents.saveVersion`: một chỗ ghi lịch sử chứng từ, băm nội dung giống mọi chứng từ khác. Lưu lại y hệt thì không thêm phiên bản.
  - Bốn route POST chỉ đọc hoặc tự phục vụ (xem trước gói hướng dẫn, kiểm tệp giá vốn, xem thử bút toán, ghi lỗi form) được khai rõ trong danh sách route giữ.
  - Bảng lớp và nhãn lớp phủ đủ mọi tệp.
- **Thêm:** —
- **Đổi:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có.
- **Bảo mật:** —

### Chú thích cột còn thiếu (PHASE-040 B10d-a) <!-- [2026-11-23 01:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10d-a: mục CHANGELOG (S040-25) -->

- **Thêm:** migration `0181_chu_thich_cot_con_thieu.sql`. Migration chỉ thêm `COMMENT ON` tiếng Việt cho 102 cột còn thiếu chú thích: chứng từ mang định danh đơn vị / phân kho / bộ phận, phiên bản mã số thuế và cơ cấu, loại kho, mục đích xuất, thùng rác danh mục, lần tính và công thức giá vốn.
- **Sửa:** bộ kiểm chuẩn đọc migration hiểu được `DROP TABLE` / `DROP COLUMN`, theo đúng thứ tự lệnh. Trước đây bảng và cột đã xoá vẫn bị đòi chú thích.
- **Đổi:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có. Migration tự chạy khi nâng cấp: chỉ ghi chú thích, không đổi dữ liệu hay cấu trúc.
- **Bảo mật:** —

### Bộ kiểm chuẩn đọc đúng thư viện mã và bảng giữ chỗ (PHASE-040 B10a) <!-- [2026-11-22 11:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10a: mục CHANGELOG (S040-22) -->

- **Sửa:**
  - SC-FIND-1 báo nhầm 93 mã "thư viện không có". Nguyên nhân: `CATALOG_HINTS` nay là phép gộp các bộ luật nhắc (`BASE_HINTS`, `quy-tac/*.ts`) mà check chỉ đọc phần viết thẳng; thêm nữa, `FINDING_BASIS` ghi nhiều mục trên một dòng mà check chỉ đọc mục đầu. Nay check đọc đủ cả hai. Không có mã nào thật sự thiếu căn cứ.
  - SC-FLOW-1 và `nhan-viec.mjs` đọc trọn bảng giữ chỗ `CLAIMS.md`. Trước đây, một dòng chú thích nằm giữa bảng làm cả hai dừng đọc, nên các dòng phía sau không được kiểm.
  - So khớp phạm vi giữ chỗ:
    - Mẫu tên tệp như `mua-hang-*.test.ts` không còn bị hiểu thành cả thư mục.
    - Sổ dùng chung (`CHANGELOG.md`, bảng việc, `baseline.json`) ghi ở nhiều dòng không bị tính là chồng.
  - Đường dẫn, route và màn trong tài liệu được cập nhật theo việc gộp màn *Quy tắc hạch toán* (04980b5e) và bỏ màn MH27 (e40481c1). Phương án khắc phục dẫn tới đúng màn đang có trong menu.
- **Thêm:** —
- **Đổi:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có.
- **Bảo mật:** —

### Provisioning API cho trang dùng thử bizcity-web (PHASE-039 B8) <!-- [2026-11-22 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B8: mục CHANGELOG (S039-21, S039-22) -->

- **Thêm:**
  - Lệnh `POST /_sites/v1/sites/{siteId}/owner/reset-password` (việc `reset_owner_password`): mật khẩu ban đầu mới cho email chủ site ở mọi đơn vị của site, thu mọi phiên đang mở (`session_version + 1`). Mật khẩu trả một lần ở `GET /jobs/{jobId}` như lúc tạo site. Site phải đang chạy.
  - Tạo site với `sample: true` có thêm Công ty mẫu (PHASE-036) trong site mới, cùng email và mật khẩu ban đầu với chủ site; bước `load_sample`.
- **Đổi:** việc `provision` báo bước thật khi chạy (trước đây cả bốn bước cùng "đang chạy" rồi cùng "xong"), phía gọi hiện được tiến trình.
- **Sửa:** `externalRef` của lệnh tạo site giờ được lưu vào site (trước đây nhận rồi bỏ, `GET /sites` trả `null`); `sample` trước đây nhận rồi bỏ.
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** migration điều khiển `0007_owner_reset.sql` tự chạy ở lần gọi Provisioning API đầu tiên (chỉ nới danh sách loại việc). Hợp đồng `bizcity_site_provisioning@1` chỉ thêm, không đổi cái cũ.
- **Bảo mật:** mật khẩu mới chỉ ở `site_jobs.result_enc` (mã hoá) tới lần đọc đầu; không ghi nhật ký.

### Khối bằng chứng trong mẫu PR, danh tính người đóng góp (PHASE-040 B3) <!-- [2026-11-22 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B3: mục CHANGELOG (S040-8, 9) -->

- **Thêm:**
  - Mẫu PR có mục **Bằng chứng chạy máy**, cùng khuôn mà bộ chấm đọc. Lệnh `node scripts/cham-pr.mjs --mau-bang-chung` in sẵn khối này, đã điền SHA.
  - `node scripts/nhan-viec.mjs kiem` nhắc (▲) khi PR của nhánh chưa có khối, hoặc khối còn để trống. Lệnh chỉ nhắc, không chặn.
  - `docs/reviews/tien-do/danh-tinh.json` gộp các tên commit khác nhau của cùng một người về một tài khoản GitHub, không ghi email.
  - `node scripts/cham-pr.mjs --nguoi` tính điểm theo người. Kết quả chỉ nằm trên máy, trong `.local/`, không commit.
- **Đổi:** mục *Bằng chứng* cũ của mẫu PR được thay bằng mục *Bằng chứng chạy máy*. Bộ chấm vẫn đọc được khuôn cũ `== BẰNG CHỨNG ==`.
- **Sửa:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có.
- **Bảo mật:** gộp danh tính bằng tài khoản GitHub thay cho `.mailmap`, để không công khai thêm email của người đóng góp.

### Bộ chấm tiến độ theo PR (PHASE-040 B2) <!-- [2026-11-22 08:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B2: mục CHANGELOG (S040-6, 7) -->

- **Thêm:**
  - `node scripts/cham-pr.mjs`: chấm một PR đã merge, hoặc chạy lùi bằng `--last` / `--since`. Lệnh chỉ đọc repo và GitHub. Mỗi PR được chấm:
    - Ba mặt tiến độ trước và sau merge: nền móng, trụ cột, ma trận chứng từ. Thêm `--selfcheck` thì có cả ma trận tuân thủ C-*.
    - Các tiêu chí đổi mức, kèm cảnh báo khi một tiêu chí bị hạ mức.
    - Mười hai trục gợi ý, lấy từ luật dò H-* của `ra-soat-dong-gop.mjs`.
    - CI, người duyệt và khối *Bằng chứng chạy máy*, từ đó ra trạng thái phát hành `VERIFIED` / `UNVERIFIED` / `BLOCKED`.
  - Kết quả ghi ở `docs/reviews/tien-do/PR-<n>.json` (`bizcity_pr_progress@1`). Bảng tổng hợp sinh ra ở `docs/reviews/TIEN-DO-PR.md`, kèm đường tiến độ theo tuần của từng trụ cột.
  - `ra-soat-dong-gop.mjs --json`. Luật dò không đổi.
- **Đổi:** —
- **Sửa:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có. Lệnh này là công cụ cho người làm dự án, không chạy trong bản cài.
- **Bảo mật:** điểm theo người không commit vào repo, vì repo công khai (Q040-5). Thư mục `docs/reviews/tien-do/.local/` được bỏ qua khi commit.

### Liên tục chứng từ — trụ cột X (PHASE-040 B1, luật R-DOC-CONT) <!-- [2026-11-22 06:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B1: mục CHANGELOG (S040-3..5) -->

- **Thêm:**
  - Trụ cột X *Liên tục chứng từ* ở màn **HT10 Trụ cột & mức đạt**, gồm 11 tiêu chí DC-1..DC-11. Mức đạt đi theo bằng chứng: 1 đạt, 6 một phần, 2 mới có tài liệu, 2 chưa có — 41 %.
  - Luật R-DOC-CONT-0..9 ([docs/rules/RULE-DOCUMENT-CONTINUITY.md](docs/rules/RULE-DOCUMENT-CONTINUITY.md)), ADR-0038, CANON §0.14.
- **Đổi:**
  - `bizcity_document@1` lên 1.5.0-draft: chuẩn có **sáu** nhóm trạng thái, khớp với mã đang chạy; bước trình duyệt bỏ qua được; thêm phần *ba chiều trạng thái* (hoàn tất không có nghĩa là đã ghi sổ); thêm STD-DOC-9 *hợp đồng xuyên suốt chuỗi mua* (thiếu số hợp đồng thì mặc định nhắc).
  - Trụ cột IX: mã tiêu chí đổi `L-1..L-8` thành `TV-1..TV-8`, để không trùng mã tiêu chí của trụ cột I.
- **Sửa:** —
- **Thay đổi định khoản:** —
- **Nâng cấp cần làm:** không có. Bản này không có migration và không đổi mã chạy.
- **Bảo mật:** —

### Nhật ký lỗi cố định của bản cài (PHASE-038, luật R-LOG) <!-- [2026-11-22 10:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B5: mục CHANGELOG của cả phase (S038-10) -->

- **Thêm:**
  - Thư mục `logs/` trong thư mục cài: `logs/api/`, `logs/db-migrate/`, `logs/web/`, `logs/web-client/`, mỗi ngày một tệp `<YYYY-MM-DD>.log` (giờ Việt Nam), giữ 30 ngày, cả thư mục ≤ 200 MB.
  - Lỗi khởi động ghi một dòng có `reason` (`MIGRATION_PENDING`, `DB_UNREACHABLE`, …) và cách sửa.
  - `./scripts/lay-log.sh` gom một gói gửi người sửa (che giá trị bí mật của `.env`).
  - Cổng vào trả JSON `GATEWAY_UNAVAILABLE` khi api không trả lời; giao diện hiện một khay "Không kết nối được máy chủ phần mềm" và tự thử lại.
  - Màn gặp lỗi lập trình hiện khung báo lỗi có mã tra cứu thay màn trắng; lỗi giao diện gửi về `logs/web-client/`.
  - Bộ kiểm SC-LOG-1..3, SC-OBS-3.
- **Đổi:**
  - Log có `version` / `commit`, dấu vân lỗi `errFp`, che 19 loại trường nhạy cảm.
  - Lỗi subscriber vào log có stack và `traceId`.
  - nginx phân giải tên api lúc chạy.
- **Sửa:** api chết sau cổng vào không còn để lại "INTERNAL_ERROR không mã" và không còn trống log (sự cố go-live 2026-11-21).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không bắt buộc — `./scripts/cap-nhat.sh` dựng lại là có (tự đặt `BIZCITY_GIT_SHA`). Muốn để log chỗ khác: đặt `LOG_HOST_DIR` trong `.env`. Tệp kiểu cũ ở gốc `logs/` (nếu có) tự xoá sau 30 ngày.
- **Bảo mật:** log không chứa mật khẩu, token, thân yêu cầu, MST / SĐT / email cá nhân, số tài khoản (R-LOG-4); gói `lay-log.sh` không chứa giá trị `.env`; route lỗi giao diện công khai nhưng khuôn chặt, che dữ liệu, giới hạn nhịp.

### Vận hành: cập nhật trên máy hay lỗi Docker overlay2 busy (DEPLOY) <!-- [2026-11-21 01:55 PM Johnny Chu - Chu Hoàng Anh] DEPLOY — scripts/cap-nhat-cpanel.sh + docs/ops/DEPLOY.md mục 5 -->

- **Thêm:** `scripts/cap-nhat-cpanel.sh`: cập nhật không để Compose xoá/tạo lại `web` (container web chạy ngoài Compose, tên theo thời điểm; gỡ bản cũ theo kiểu cố gắng). `docs/ops/DEPLOY.md` mục 5: triệu chứng, nguyên nhân, cách dùng.
- **Đổi:** không.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không. Chỉ dùng trên máy từng gặp lỗi `overlay2 ... device or resource busy`; máy khác vẫn dùng `scripts/cap-nhat.sh`.
- **Bảo mật:** không.

### Chính sách: ngưỡng duyệt vào sổ đăng ký (`approval.levels@1`, `store = settings`) + DG-POLICY-6 (PHASE-031 S031-7, S031-32 phần đo) <!-- [2026-11-21 06:15 PM Võ Hoàng] PHASE-031 — S031-7 / S031-32 -->

- **Thêm:** Rule Contract `approval.levels@1` (`apps/api/src/modules/system/rule-contracts/approval-levels.ts`, miền `approval`): dải tiền nửa mở → các cấp duyệt (quyền); `thresholdToBands` chuyển khoá `bizcity.payment.approval_thresholds` thành dải, cùng số cấp với luồng yêu cầu thanh toán.
- **Thêm:** `POST /api/v1/policies/sync-settings` (`core.policy.sync-settings`, `settings:write`): đánh chỉ mục khoá ngưỡng ở `setting_values` vào `policy_registry` (`store = settings`, `store_ref` = khoá, băm theo giá trị, ngày áp = ngày hiệu lực), chỉ nối thêm, chạy lại không trùng, ghi lùi báo `drift`. `GET /api/v1/policies` đọc được nội dung bản `store = settings` (khớp băm). `bizcity_policy@1` 1.5.0-draft.
- **Thêm:** DG-POLICY-6 `POLICY_RETIRED_OPEN` trong rulepack `policy` (chỉ đọc, info): bản `retired` còn `effective_to` NULL theo đơn vị, kèm số sự việc tham chiếu — số đo để quyết định S031-32, không tự đóng.
- **Đổi:** `RuleContract.domain` nhận thêm `'approval'` (thêm giá trị, không phá); `POST /api/v1/policies` từ chối miền `approval` (400). Trụ cột V: P-5 lên một phần, P-7 lên đạt (`docs/standard/tru-cot.json`).
- **Sửa:** không.
- **Thay đổi định khoản:** không. Luồng duyệt yêu cầu thanh toán không đổi.
- **Nâng cấp cần làm:** không migration. Muốn khoá ngưỡng có phong bì trong sổ chính sách: quản trị gọi `POST /api/v1/policies/sync-settings` (sau mỗi lần đổi ngưỡng).
- **Bảo mật:** action mới cần `settings:write`; không mở cho MCP / AI.

### Chính sách: Rule Contract mua hàng `purchase.*@1` + tín hiệu nửa Policy của trụ cột 05 (PHASE-031 S031-11, S031-19) <!-- [2026-11-21 09:35 AM Võ Hoàng] PHASE-031 — S031-11 / S031-19 -->

- **Thêm:** mười ba Rule Contract `purchase.<loại>@1` (mỗi loại chính sách mua hàng một khuôn, `apps/api/src/modules/system/rule-contracts/purchase.ts`) bọc bộ máy mua hàng `@bizcity/mua-hang-domain` — `evaluate` gọi lại `computeDoc` / `giftPlan` / `rebateFor` (tính trên phiếu, thưởng), `creditStatus` / `dueDateFor` (hạn mức, điều khoản), chỉ mô tả cho `supply_target`, `lot_tracking`, `gift_budget`. `GET /api/v1/rule-contracts` liệt kê thêm `purchase.*`. `bizcity_policy@1` 1.4.0-draft.
- **Thêm:** `docs/standard/nen-mong.json` trụ cột 05 có `halves` (cấu hình / Policy) và 14 tín hiệu nửa Policy chạy được (test chính sách, cửa nạp, Rule Contract, truy vết; DG-POLICY-1..4). Mức trụ cột 05 không đổi (một phần).
- **Đổi:** `RuleContract.domain` nhận thêm `'purchase'` (thêm giá trị, không phá). `POST /api/v1/policies` từ chối Rule Contract miền `purchase` (400): chính sách mua hàng vẫn do module mua hàng làm chủ.
- **Sửa:** không.
- **Thay đổi định khoản:** không. Kết quả tính của mua hàng không đổi (test hồi quy so trọn kết quả với bộ máy gốc).
- **Nâng cấp cần làm:** không migration. Dựng lại `@bizcity/mua-hang-domain` nếu dist cũ.
- **Bảo mật:** không đổi quyền (đọc `catalog:read`, phát hành `settings:write` như cũ).

### Chính sách: rulepack `policy` + làn `policy` của truy vết (PHASE-031 S031-17, S031-23) <!-- [2026-11-21 10:40 AM Võ Hoàng] PHASE-031 — S031-17 / S031-23 -->

- **Thêm:** rulepack `policy` của Conformance Engine ở lane diagnostics (`tests/conformance/diagnostics/policy.diag.mjs`, mức info, chỉ đọc): DG-POLICY-1 `POLICY_L4B_WARN` (cảnh báo L4b theo kỳ × nguồn × chi nhánh × chính sách, kèm tỷ lệ), DG-POLICY-2 `POLICY_REASON_MISSING` (chính sách có quà mà lý do XTA1.4 tắt / không có), DG-POLICY-3 `POLICY_REFS_MISSING` (nguồn ngoài không gửi `policyRefs` khi có chính sách bán hiệu lực), DG-POLICY-4 `POLICY_EXPIRING_IN_USE` (bản hết hạn trong 30 ngày còn sự việc tham chiếu), DG-POLICY-5 `POLICY_PROMO_NOTICE` (thông báo Sở Công Thương, NĐ81 Điều 17 — chưa đủ căn cứ, bỏ qua). Lọc một đơn vị bằng `args.tenant`.
- **Thêm:** `bizcity_lineage@1` 0.4.0-draft — làn `policy`: `events[].policy` (chính sách của dòng / của phiếu, kết quả L4b), `policies[]` (bản đã áp + phong bì sổ đăng ký), `GET /api/v1/lineage/policy?eventId=&docKey=&entryNo=&lineKey=` (truy ngược dòng sổ → sự việc → chính sách@bản → người phát hành, căn cứ, L4b). Hành trình mặt hàng thêm làn *Chính sách* và nút *Chính sách căn cứ*; tab *Truy vết* của màn Chính sách hiện chuỗi đầy đủ (người chỉ có `catalog:read` vẫn thấy bản rút gọn).
- **Đổi:** không đổi trường cũ (chỉ thêm).
- **Sửa:** không.
- **Thay đổi định khoản:** không. Chỉ đọc; không ghi sổ, không chặn giao dịch.
- **Nâng cấp cần làm:** không migration. Dựng lại `@ketoan/contracts` (kiểu mới ở `lineage.ts`).
- **Bảo mật:** `GET /api/v1/lineage/policy` quyền `ledger:read`, lọc `tenant_id` như các route truy vết khác.

### Hoá đơn điện tử tại quầy (người mua) + báo cáo khách hàng (phiếu NT-BH-034) <!-- [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034 (đóng góp) -->

- **Thêm:** báo cáo khách hàng BH23 (module `pos`, màn `/app/pos/bao-cao-khach`, quyền `pos:report`): `GET /api/v1/m/pos/reports/customers` (`pos.report.customers` — khách × kỳ × cửa hàng: số đơn, tiền hàng, giảm giá, thực trả, trả hàng, voucher, điểm tích / đổi, quà số lượng + giá trị theo giá bán, cửa hàng đã mua; lọc `branchCodes`, `channels`, `groupBy=month`; tôn trọng phạm vi chi nhánh người xem) và `GET /api/v1/m/pos/reports/customer-detail` (`pos.report.customer-detail` — từng lần mua / trả). Gộp đơn máy bán + phiếu bán BH10; số liệu module khác qua action đọc mới `phieu-ban.customer.docs` (`GET /api/v1/m/phieu-ban/reports/customer-docs`), `voucher.usage.list` (`GET /api/v1/m/voucher/reports/usage`), `loyalty.order.points` (`GET /api/v1/m/loyalty/reports/order-points`). Xuất Excel từ bảng. Hướng dẫn `docs/huong-dan/pos-bao-cao-khach.md`.
- **Đổi:** `pos.order.invoice-buyer` nhận mã số thuế 10 / 12 (căn cước công dân) / 13 số; luật bắt buộc như POS cũ — có mã thì tên người mua không phải "Khách lẻ" (thiếu tên chỉ nhận khi có tên công ty) và phải có địa chỉ, căn cước 12 số phải có email, email đã gõ phải đúng định dạng → 400 `POS_INVOICE_BUYER` kèm `field`. `bizcity_errors@1` 1.22.0-draft.
- **Đổi:** đơn máy bán nhận tuỳ chọn `customer.email` / `address` / `companyName` / `taxCode` (hồ sơ khách thu ngân sửa lúc bán), lưu ở bản chụp đơn `customer` để màn hoá đơn điền sẵn. Máy bán cũ không gửi: như cũ. Không đổi danh mục khách.
- **Thay đổi định khoản:** không. Báo cáo chỉ đọc; không lên sổ.
- **Nâng cấp cần làm:** dựng lại `dist` của module pos / phieu-ban / voucher / loyalty (action mới). Máy bán gửi người mua có MST thiếu địa chỉ (máy bán React cũ) sẽ bị từ chối — cập nhật máy bán React (tgs_pos NT-BH-034).

### Chứng từ bán vào sổ chứng từ chung + module ghi được sổ (phiếu NT-BH-033) <!-- [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-033 (đóng góp) -->

- **Thêm:** trigger trong migration module đưa chứng từ bán vào sổ chứng từ chung (HT18), nạp lại dữ liệu cũ: `pos.order:<id>` `sales.order` (chờ QR = Đang thực hiện, hoàn tất = Hoàn tất, huỷ = Huỷ) và `pos.return:<id>` `sales.return` (module `pos` 0.4.1, `0012_so_chung_tu.sql`); `phieu-ban.order:<id>` `sales.order` (nháp / chờ duyệt / mở chưa giao = Đã duyệt / giao một phần = Đang thực hiện / đóng = Hoàn tất) và `phieu-ban.doc:<id>` `sales.invoice` / `sales.return` (xoá nháp = Huỷ, giữ dòng) (module `phieu-ban` 0.5.1, `0004_so_chung_tu.sql`); `voucher.campaign:<id>` `pricing.voucher` (module `voucher` 0.1.1, `0002_so_chung_tu.sql`); `loyalty.program:<chi nhánh>:<bản>` `pricing.loyalty` (module `loyalty` 0.2.1, `0003_so_chung_tu.sql`). Liên kết `ledger` tới sự việc kế toán (`doc_key`), `source` phiếu trả → đơn / phiếu gốc, phiếu bán của lần giao / chuyến giao → đơn đặt hàng, đơn copy → đơn / phiếu gốc. Đổi trạng thái không sinh phiên bản; đổi nội dung thì sinh.
- **Thêm:** HT18 lọc loại `sales.*`, `pricing.voucher`, `pricing.loyalty`, tên tiếng Việt cho thông tin thêm của chứng từ bán; tên dễ đọc cho liên kết tới chứng từ bán chưa có trong sổ.
- **Thay đổi lõi:** migration `0167_so_chung_tu_quyen_module.sql` — `bizcity_doc_put`, `bizcity_doc_link` chạy `SECURITY DEFINER`, `search_path = pg_catalog, public, pg_temp`, kiểm `p_tenant` = `bizcity.tenant_id` của phiên (hàm mới `bizcity_doc_assert_tenant`; phiên chưa gắn đơn vị như migration / việc nền thì cho qua, giống RLS). Trước: vai trò `mod_<key>_rw` gọi hàm báo `permission denied for table document_versions`; sau: ghi được qua hàm, tenant khác phiên bị chặn (42501), vẫn không có quyền ghi thẳng bảng lõi. Chữ ký hàm không đổi, không đổi dữ liệu.
- **Thay đổi định khoản:** không. `accounting_events`, sổ, kho không đổi.
- **Nâng cấp cần làm:** chạy migration lõi 0167 rồi migration module pos / phieu-ban / voucher / loyalty (nạp lại dữ liệu cũ một lần bằng `SELECT` gọi hàm ghi — bảng đơn lớn chạy lâu tương ứng số dòng).

### Giao hàng cho đơn đặt hàng (thông tin giao, chuyến giao qua kho KHG, phí ship, COD) và copy đơn (phiếu NT-BH-032) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032 (đóng góp) -->

- **Thêm:** module `phieu-ban` 0.5.0 (migration module `0003_giao_hang.sql`: cột thông tin giao + `copied_from` ở `orders`, bảng `order_shipments`; quyền `phieu-ban:giao-hang-lap`, `phieu-ban:giao-hang-sua` — chủ đơn vị, kế toán trưởng, kế toán; rủi ro thấp). Đơn đặt hàng BH20 nhận `shipping` (người nhận, SĐT, địa chỉ, phí ship thu khách, hãng `SELF` / mã hãng, mã vận đơn, COD) — hiện trên đơn, phiếu in, lịch sử. Chuyến giao: `POST /api/v1/m/phieu-ban/orders/:id/shipments` (Chờ lấy hàng, mỗi dòng ≤ số còn lại), `POST /orders/:id/shipments/:shipmentId/status` — Đang giao = chứng từ chuyển kho KCB → kho KHG "Kho hàng gửi bán" (chưa doanh thu); Đã giao = phiếu bán BH10 nháp xuất từ KHG + dòng phí ship + thanh toán "COD — <hãng>"; Hoàn = chuyển kho KHG → KCB, đơn vẫn mở; nhật ký người / lúc ở chuyến và lịch sử đơn. `GET /orders/:id` kèm `shipments`.
- **Thêm:** copy đơn `POST /api/v1/m/phieu-ban/orders/copy` (`from`: `order` / `sale` — phiếu BH10 đã duyệt / `pos` — đơn máy bán qua action đọc mới `pos.order.lines`, `GET /api/v1/m/pos/order-lines`): đơn nháp mới cùng khách, hàng, SL, thông tin giao; giá cửa hàng hôm nay + khuyến mại Core tính lại (`core.policy.evaluate`); ghi "Copy từ <số gốc>".
- **Thêm:** khoá `bizcity.phieu_ban.ship_warehouses` (kho KHG theo cửa hàng), `bizcity.phieu_ban.ship_fee_sku` (mã dịch vụ phí ship), `bizcity.phieu_ban.cod_methods` (hãng → hình thức thanh toán COD) — khối ⑤ của BH17. `bizcity_errors@1` 1.21.0-draft: `PHIEU_BAN_NO_SHIP_WAREHOUSE`, `PHIEU_BAN_NO_SHIP_FEE_ITEM`, `PHIEU_BAN_NO_COD_METHOD`, `PHIEU_BAN_SHIPMENT_STATE`, `PHIEU_BAN_COPY_SOURCE`.
- **Đổi:** nút "Giao" của BH20 thành **Giao tại quầy** (như cũ: phiếu bán nháp xuất thẳng từ KCB). Đóng / huỷ đơn còn chuyến Chờ lấy / Đang giao → 409 `PHIEU_BAN_ORDER_STATE` (`cause: shipping`). Phiếu bán nháp của chuyến không đổi số lượng hàng (`PHIEU_BAN_SHIPMENT_STATE`); xoá phiếu → chuyến về Đang giao. Duyệt BH10 khi bật chặn bán quá tồn bỏ qua dòng phí ship.
- **Thay đổi định khoản:** không đổi luật — dùng chứng từ chuyển kho (`transfer`) và phiếu bán (`sale`) sẵn có; tài khoản kho theo loại kho (KHG), phải thu hãng theo hình thức thanh toán; module không viết số tài khoản.
- **Nâng cấp cần làm:** chạy migration module phieu-ban; dựng lại `dist` của module pos (action `pos.order.lines`); kế toán khai kho loại KHG cho từng cửa hàng (tick "Xuất bán" ở DM18), mặt hàng dịch vụ phí ship, hình thức thanh toán "COD — <hãng>" (tài khoản phải thu + đối tượng hãng) rồi chọn ở BH17 khối ⑤. Lõi chưa có mặt hàng dịch vụ không theo dõi tồn: dòng phí ship vẫn sinh dòng kho số lượng 1 (giá vốn 0) ở KHG.
### Sổ chứng từ chung: tên loại theo chứng từ, vòng đời Thực hiện / Hoàn tất, chính sách giá vào sổ (0166) <!-- [2026-11-19 Nguyễn Văn Thủy] (đóng góp) -->
- **Đổi** `doc_type` thành `<nghiệp vụ>.<loại>` theo chứng từ là gì: `purchase.contract`, `purchase.order`, `inventory.receipt` (nhập mua, nhận tặng), `inventory.issue` (trả NCC, xuất tặng), `inventory.exchange`, `finance.payment`, `pricing.policy`; hợp đồng khác giữ `contract.<loại>`. Phân hệ sinh ra ở cột `module`, loại phiếu mua ở `meta.kind`.
- **Thêm** nhóm trạng thái `in_progress` (Đang thực hiện): đơn đặt nhập dở, chuyển kho đang đi đường, hợp đồng / chính sách đang hiệu lực. Đơn đặt nhập đủ mọi mã, phiếu nhập / xuất đã duyệt, chuyển kho đã nhận = `done`. Tiến độ đơn đặt tính lại mỗi khi phiếu nhập lập từ đơn đổi.
- **Thêm** chính sách mua vào sổ chứng từ (`mua-hang.policy:<id>`, `pricing.policy`; ngừng / xoá = huỷ, giữ dòng); số bản lấy từ phân hệ, trigger không ghi thêm bản.
- **Thêm** tài liệu quy chuẩn và cách đưa chứng từ mới vào sổ: [docs/nghiep-vu/26](docs/nghiep-vu/26-so-chung-tu-quy-chuan.md) (việc tiếp theo: phần bán).
- **Đổi** TI10 Cấu trúc dữ liệu xếp nhóm theo Document Kernel → chứng từ phân hệ → sự kiện kế toán; MH13 thêm hợp đồng là gốc, sổ chứng từ chung, bước 1b Hợp đồng mua, lớp bảng Sổ chứng từ chung.
- Không đổi `accounting_events`, sổ, kho.

### Hợp đồng mua xuyên suốt + nhãn hàng theo cây nhóm hàng (0165, trước là 0163) <!-- [2026-11-18 Nguyễn Văn Thủy] (đóng góp) -->

Theo quy trình mua hàng của kế toán: khai báo → **ký hợp đồng** → giá mua, chính sách theo hợp đồng → đơn đặt kế thừa hợp đồng → nhập kho → hoá đơn → công nợ theo hợp đồng → thanh toán → quyết toán, thanh lý. Không bảng mới.

- **Hợp đồng mua = Danh mục hợp đồng** (dimensions kind `contract`, loại `goods_supplier`), mã = số hợp đồng. Màn mới **MH29 Hợp đồng mua hàng**: số hợp đồng ở đầu form (một ô), NCC, ngày ký, hiệu lực, trạng thái Nháp / Đang hiệu lực / Đã thanh lý, chi nhánh áp dụng (nhiều), **nhiều nhãn, nhiều mã** (nút lấy mọi mã của nhãn), thẻ Giá mua · Chính sách · Chứng từ · Công nợ · Bản scan. Bỏ "Loại chương trình", bỏ ô "Mã (tự đặt)" trùng nghĩa. Hồ sơ NCC thẻ Hợp đồng & điều khoản liệt kê hợp đồng thật.
- Hợp đồng vào **Sổ chứng từ** `hop-dong.contract:<số>` (phiên bản = phụ lục, đính kèm = bản scan). Chính sách loại `contract` cũ chuyển thành hợp đồng trong danh mục rồi bỏ loại này.
- **Thuộc hợp đồng**: `supplier_products.contract_code`, `purchase_policies.scope.contractCode`, `purchase_documents.data.contractCode`. Đơn đặt / phiếu nhập mới tự gợi ý hợp đồng đang hiệu lực (đúng ngày, chi nhánh); phiếu lập từ đơn, trả hàng / chi phí / trả tiền gắn phiếu nhập kế thừa (máy chủ cũng tự kế thừa); hợp đồng đã thanh lý hoặc của NCC khác thì từ chối. Giá so với giá của đúng hợp đồng trước, câu cảnh báo ghi "lệch giá hợp đồng — cần cấp trên duyệt".
- **Bút toán mang mã hợp đồng**: cửa nạp nhận `contract` ở đầu chứng từ → mọi dòng sổ `dims.contract`; phiếu chi / phiếu kế toán của mua hàng cũng mang. Màn mới **MH30 Công nợ theo hợp đồng** (sổ tổng hợp đầu kỳ / phát sinh / cuối kỳ Nợ – Có; sổ chi tiết số dư luỹ kế). API `GET /api/v1/purchase/contracts`, `/contracts/detail`, `PUT /contracts`, `GET /contract-debts`.
- **Lỗi chọn mã không ra nhãn**: nút cấp 1 / 2 của cây nhóm hàng tự có ngành / nhãn cùng mã (trigger `item_classes_mirror`), mặt hàng có nhóm mà thiếu nhãn / ngành tự lấy theo cây (`products_class_from_group`), nạp lại dữ liệu cũ. Form chính sách: chọn mã → nhãn tự điền, hiện "Nhãn của mã".
- Màn **Quy trình mua hàng** sắp lại 8 bước theo tài liệu của kế toán. Bảng giá NCC có cột "Thuộc hợp đồng"; MH11 có cột Hợp đồng; HT18 lọc "Hợp đồng".
- Quyền `mua-hang:hop-dong-xem`, `mua-hang:hop-dong-sua`. Test `hop-dong-mua.test.ts` (6).
- **Ghi mọi lỗi + xem nguyên nhân cho dev** (19/11): lỗi form tự chặn cũng ghi JSONL (`POST /api/v1/validation-log/form`, nguồn `form`; `lib/kiemForm.ts`), form mặt hàng báo bằng **mã chi tiết** (thêm `ITEM-BLOCK-010/019…023`, 108 mã); tuỳ chọn theo máy "Kiểm ở form" (tắt = gửi thẳng, máy chủ tự kiểm); thẻ Lịch sử lỗi / HT19 có **Lỗi hay gặp**, cột Nguồn, nút **Xem** → chi tiết (`ChiTietLoi.tsx`: API, mã HTTP, câu gốc, vì sao / cách sửa, **Log máy chủ (Grafana)** theo mã tra cứu, Chép đủ thông tin); nhật ký máy chủ ghi thêm method / path / status / message. DM10 cột Tình trạng mặc định ẩn (khoá cột `dm10-v5`).
- **Nút "Mã lỗi" ở từng danh mục** (19/11): thay hai nút sang HT09 / HT19 bằng một nút mở hộp thoại 3 thẻ **Mã lỗi · Cài đặt · Lịch sử lỗi** (`QuyTacDanhMuc.tsx`, `NutQuyTac`) — gắn ở DM10, DM11, đối tượng, DM08, DM15, DM09, DM02.
- **Quy tắc + mã lỗi — tầng chung và các danh mục** (19/11, docs/nghiep-vu/25 §6): mọi lần GHI bị từ chối (400/404/409/422) tự vào nhật ký HT19 (bộ xử lý lỗi chung `packages/platform/src/core/http.ts`); mọi hộp thoại hiện mã lỗi + mã tra cứu + nút **Chép** (useKiemLoi). Hàm dùng chung `quyTac / ruleFinding / ruleError` (`packages/platform/src/core/quy-tac.ts`); quy tắc mỗi danh mục một tệp `packages/contracts/src/quy-tac/*.ts`. Đã đổi sang mã: Đối tượng KH/NCC/NV/nhóm `PART-BLOCK-001…008`, ĐVT `UNIT-BLOCK-001…002`, TK ngân hàng `BANK-BLOCK-001…003`, chi nhánh `BR-BLOCK-001…004`, nhóm hàng / phân loại `GRP-BLOCK-001…008`. Còn lại + công thức làm tiếp cho dev: docs/nghiep-vu/25 §6.
- **Quy tắc + mã lỗi khai báo — làm thử DM10** (19/11, docs/nghiep-vu/25): 17 quy tắc mặt hàng có mã (`ITEM-BLOCK-003…018`, `ITEM-HINT-004/005`, câu "đã qua" `okText`, ô `field`); `saveProduct` kiểm **hết một lượt** rồi báo (`ruleError`, `details.findings`, 409 khi trùng mã / tên); bộ xử lý lỗi chung trả `error.fields` từ `findings` để tô đỏ đúng ô; thành phần `KetQuaKiem` (N chưa đạt, ✗ / ✓, mã tra cứu + **Chép**) và `TinhTrang` (cột Tình trạng DM10); nhật ký JSONL luồng `kiem-khai-bao` (`GET /api/v1/validation-log`, màn **HT19 Nhật ký kiểm khai báo**); nút ⚙ Cài đặt nhanh (→ HT09) + Nhật ký lỗi ở DM10; form thêm mặt hàng giữ bản dở trên máy, thoát hỏi lưu Nháp. Trang tra mã lỗi sinh lại (77 mã).
- **Chọn nhiều chi nhánh theo cây cơ cấu** (19/11): ô chọn nhiều chi nhánh dùng chung (`BranchMultiSelect`) có thẻ **Cây** (CayDonVi, tích vùng / chi nhánh cấp trên = mọi shop bên dưới, không tới kho) và **Danh sách**. Chính sách mua áp **nhiều chi nhánh**: `scope.branchCodes` (domain `scopeBranches()`; `branchCode` cũ vẫn áp), form chính sách dùng ô cây. MH11: cột **Hợp đồng** hiện sẵn ở mọi thẻ (đổi khoá lưu cột `mh-ct-v5-*`).
- **Mọi phiếu thuộc hợp đồng mang số hợp đồng** (19/11): phiếu mới (trừ xuất quà) tự gợi ý hợp đồng đang hiệu lực của NCC — thêm ứng trước, trả tiền, chi phí, thưởng, trả hàng; phiếu gắn chứng từ (refIds) kế thừa hợp đồng, gắn chứng từ của **nhiều hợp đồng** thì báo tách phiếu, chọn hợp đồng khác với chứng từ gắn kèm thì báo; phiếu thưởng lấy hợp đồng của chính sách. Ràng buộc chặn (trả tiền khi chưa khớp, nhập vượt đơn, điều kiện thanh lý) để đợt sau.
- **Hợp đồng là thẻ của MH11** (19/11): `/mua-hang/hop-dong` chuyển sang `/mua-hang/tong-hop?loai=hop-dong` (thẻ Hợp đồng, không ghi sổ; "+ Thêm chứng từ… › Hợp đồng mua hàng"); bỏ hàng thẻ trạng thái (đã có cột Trạng thái). **Nhân bản** hợp đồng (`?moi=1&nhan-ban=<số>`, chép thông tin / hàng hoá / điều khoản). Hợp đồng ghi `createdAt / updatedAt / updatedBy`; cột người tạo, thời gian tạo, người sửa, sửa lần cuối ở danh sách hợp đồng, bảng giá mua (thêm cột Người tạo), chính sách (thêm cột Sửa lần cuối). Nhật ký JSONL `contract_saved` kèm `changes` (đổi gì); `/purchase/logs?contractCode=` gom ghi hợp đồng, giá mua, chính sách, tệp của một hợp đồng. Bước 5 = "Tệp, thanh lý và nhật ký" (TepDinhKem `simple`: chỉ kéo thả / Chọn tệp, gửi được không cần bấm Sửa).
- **Khoanh vùng theo hàng hoá của hợp đồng** (19/11): giá mua / chính sách thuộc hợp đồng chỉ được mã ở bước 2 (không ghi mã thì theo nhãn, trống thì không khoanh). API chặn ở `saveSupplierProducts` và `savePolicy` (`pham-vi-hop-dong.ts`, 400 "không thuộc hàng hoá của hợp đồng"); `/api/v1/products` và `/api/v1/inventory/items` nhận `skus=`; ItemPicker / ChonMatHang nhận `skus`; nút **Điền N mã của hợp đồng** ở bảng giá mua, bảng chiết khấu theo mã, bảng mua – tặng. Sơ đồ quy trình: ô "Ký hợp đồng" chỉ còn Hợp đồng mua hàng.
- **Bố cục theo bản thiết kế** (19/11): hợp đồng thành **trang riêng** `/mua-hang/hop-dong/chi-tiet?so=` với menu 6 bước (Thông tin · Hàng hoá · Điều khoản · Giá mua và chính sách · Bản scan và thanh lý · Chứng từ và công nợ), dấu ✓ bước đã khai, dòng "bước tiếp", Sửa → Ghi một lần cho bước 1-3-5; bỏ hộp thoại hợp đồng. Bước 4 = **GiaVaChinhSach** (bảng giá BangGiaMua + PolicyBlock một ô "+ Thêm chính sách" chọn loại) — dùng lại cho thẻ **Không theo hợp đồng** của hồ sơ NCC (tách thẻ riêng). Hồ sơ NCC: 4 ô số (hợp đồng đang hiệu lực · công nợ · giá mua đã khai · chính sách đã khai), cột Giá mua / Chính sách "Đã khai – Chưa khai", dòng nhắc bước tiếp. MH29: ô tìm, cột Giá mua "đã có giá / số mã" (`pricedItems`). Đơn đặt: **Lấy từ hợp đồng** (DienMatHang `theoHopDong`, giá theo hợp đồng) + hiện hạn thanh toán theo hợp đồng.
- **Chọn nhãn rồi thì chỉ chọn được mã của nhãn đó** (19/11): `ItemPicker brands`, `ChonMatHang brands`, API `/inventory/items?brands=`, `/products?brands=`. Áp ở form hợp đồng (mã khác nhãn đánh đỏ, khoá Ghi; máy chủ từ chối), form chính sách (mã, bảng chiết khấu theo mã, bảng mua X tặng Y theo nhãn của chính sách / hợp đồng; đổi nhãn thì bỏ mã khác nhãn), bảng giá trong hợp đồng (dán / nhập Excel mã khác nhãn bị bỏ qua, có báo).
- **Gọn một đường khai** (19/11): hồ sơ NCC còn 4 thẻ — Tổng quan · **Hợp đồng & giá** · Hoá đơn NCC · Tệp & nhật ký. Thẻ Hợp đồng & giá = các hợp đồng + dòng **Không theo hợp đồng**; mở dòng nào cũng là **một khung** (HopDongForm) với thẻ Thông tin · Mặt hàng & giá · Chiết khấu, khuyến mại · Thưởng · Hạn mức, hạn thanh toán · Chứng từ & công nợ · Bản scan. Dùng lại BangGiaMua (lọc theo hợp đồng), PolicyBlock (tách ra `chinh-sach/PolicyBlock.tsx`), PolicyForm (`lockContract`, ẩn Loại chương trình), TepDinhKem, LichSu; bỏ MatHangNcc. Thông tin hợp đồng thêm người ký hai bên, địa điểm giao, chi phí vận chuyển, đổi trả, phạt vi phạm (chặn > 8%, Điều 301 LTM), lãi chậm trả, ngày / ghi chú thanh lý. MH04 có cột Hợp đồng; chính sách mới tự chọn hợp đồng đang hiệu lực.

### Sổ chứng từ chung: người duyệt + liên kết áp chính sách, dùng lô, trả kỳ hợp đồng (0162) <!-- [2026-11-18 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** `business_documents.approved_by / approved_at` (phiếu mua: người duyệt; đề nghị thanh toán: cấp cuối); vai liên kết `applies` (áp chính sách / chương trình — từ vết tính, chương trình trên dòng, phiếu thưởng) và `uses` (dùng lô — số lô + HSD trên dòng khớp `item_lots`); đề nghị thanh toán `settles` kỳ hợp đồng, `ledger` phiếu chi đã lập. Không bảng mới (tham khảo đầu phiếu `local_ledger` của website: người duyệt, chính sách, hợp đồng, lô).
- **Đổi:** HT18 — cột Người duyệt; chứng từ liên quan hiện tên dễ đọc (loại + số, mã + tên chính sách, lô · mã hàng · HSD, số chứng từ kế toán).

### Gom bảng về lõi, đợt 4: bộ đếm, hàng đợi sự kiện, nhật ký vận hành — bỏ 5 bảng (0161) <!-- [2026-11-18 Nguyễn Văn Thủy] (đóng góp) -->

- **Luật mới:** lịch sử / lượt chạy (thứ "đã xảy ra, để xem lại", không cần cùng giao dịch với sổ) ghi **nhật ký JSONL** qua `packages/platform/src/core/run-log.ts` (`DATA_DIR/nhat-ky/<luồng>/<đơn vị>/<yyyy-mm>.jsonl`), **không tạo bảng**. Bảng chỉ cho thứ phải cùng giao dịch: chứng từ, sổ, chống gửi trùng, hàng đợi sự kiện, bằng chứng có chuỗi băm.
- **Đổi:** `diagnostic_runs` → JSONL `chan-doan` (giữ 4 tháng); `conformance_runs` → JSONL `kiem-chuan`; `library_usage_daily` → JSONL `thu-vien` (đọc thì cộng dồn). API, màn, số đo giữ nguyên. Job `db-migrate` gắn ổ `appdata` và tự ghi dòng cũ ra JSONL sau khi áp migration.
- **Đổi:** `ledger_entry_sequences` → bộ đếm chung `document_sequences` (loại `ledger:entry`, giữ đúng số); `event_consumptions` → cột `event_deliveries.consumed_at` (dấu đã xử lý trên chính dòng giao đang khoá; phát lại thì xoá dấu).
- **Giữ:** `audit_logs` (chuỗi băm), `posting_log`, `event_outbox`, `action_requests`, `period_lock_events` — cần cùng giao dịch hoặc bị tra ở mỗi lần nạp chứng từ.

### Gom bảng về lõi, đợt 3: bỏ catalog_tombstones, default_data_backups (0160) <!-- [2026-11-18 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** `catalog_trash` thành chỗ chung giữ mọi "dòng đã bỏ đi": dấu xoá cho luồng danh mục (`tombstone.<loại>`, kèm `replacedByItemId` khi đổi / gộp mã — luồng `catalog/feed` trả như cũ) và ảnh chụp trước khi quay về dữ liệu gốc (`backup.default-data`, giữ 10 bản; API `/api/v1/default-data/backups` như cũ).
- **Sửa:** hàm `bizcity_reset_catalog_sample` (0124) còn ghi / xoá `item_class_history` đã bỏ ở 0157 → nay ghi lịch sử vào `document_versions`, không xoá lịch sử.

### Gom bảng về lõi, đợt 2: bỏ purchase_policy_versions, payment_request_settings (0158, 0159) <!-- [2026-11-18 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** nội dung từng bản chính sách mua về `document_versions` (`mua-hang.policy:<id>`, băm giữ nguyên); ngày áp, lý do, người phát hành đọc từ phong bì `policy_registry` (đã kiểm khớp 57/57 bản trước khi bỏ bảng).
- **Đổi:** ngưỡng cần duyệt cấp 2 của yêu cầu thanh toán thành khoá cấu hình `bizcity.payment.approval_thresholds` trên `setting_values` (có phiên bản, ngày hiệu lực); API `/api/v1/payment-request-settings` giữ nguyên.
- **Giữ:** `posting_policy_versions` — chính sách kế toán tra theo ngày hiệu lực ở mỗi lần định khoản, cần cột ngày thật.

### Gom bảng về lõi, đợt 1: bỏ 4 bảng riêng (0157) <!-- [2026-11-18 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** `item_class_history` → `document_versions` (`danh-muc.item_class:<loại>:<mã>`); `closing_rule_versions` → `document_versions` (`ket-chuyen.rules:mau`); `accounts_name_en_luu` → `catalog_trash` (`accounts.name_en`). Chuyển đủ dòng rồi mới bỏ bảng (thiếu thì migration dừng). API lịch sử nhóm hàng, lịch sử kết chuyển mẫu giữ nguyên khuôn trả về.
- **Bỏ:** `purchase_attachments` — tệp đã ở `document_attachments` từ 0046 (kiểm `legacy_ref` từng dòng trước khi bỏ).

### Sổ chứng từ chung: một đầu phiếu cho mọi chứng từ nghiệp vụ (HT18) <!-- [2026-11-18 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** bảng `business_documents` (0156) — Document Kernel: định danh (`doc_ref`), loại chuẩn (`purchase.order`, `purchase.receipt`, `inventory.transfer`, `finance.payment_request`…), số, ngày, chi nhánh, đối tượng, tổng tiền, trạng thái riêng + **nhóm chuẩn** (draft / pending / approved / done / cancelled), phiên bản, `meta` JSON. Một bảng mới duy nhất; dòng chi tiết vẫn ở bảng phân hệ, sự việc kế toán vẫn ở `accounting_events` (không đổi).
- **Thêm:** trigger đồng bộ từ `purchase_documents`, `stock_transfer_docs`, `payment_requests` — mọi đường ghi đều vào sổ. Nội dung đổi (bỏ qua trạng thái, người duyệt, mốc giờ) → ảnh chụp `document_versions`; phiếu lập từ phiếu khác (`ref_ids`, `source_ref`) → `document_links` vai `source`; sự việc kế toán đã sinh → vai `ledger`. Hai bảng chung có từ 0045 nhưng chưa ai ghi nay đã dùng. Nạp sẵn chứng từ đang có.
- **Thêm:** API `GET /api/v1/business-documents` (lọc loại / tiền tố loại, trạng thái chuẩn, chi nhánh, ngày, số / đối tượng; đếm theo nhóm) và `/detail?docRef=` (đầu phiếu + phiên bản + liên kết + đính kèm); màn **HT18 Sổ chứng từ** + thẻ hướng dẫn.

### Tính giá vốn theo chi nhánh trên Cơ cấu tổ chức; lưu từng lần tính <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** giá vốn bình quân gia quyền tháng tính **riêng từng chi nhánh cấp 2** trên Cơ cấu tổ chức (nơi mua hàng đại diện rồi phát xuống shop các tỉnh; cấp tỉnh chỉ lấy MST). Đơn vị hạch toán của shop **tự suy** theo cây: `org_units.is_cost_center` (mặc định nút cấp 2) sinh `accounting_units` (`org_unit_id`), shop lấy điểm tính giá vốn gần nhất phía trên; dời nút / đổi điểm tính thì tự gắn lại. Engine giá vốn, lãi gộp, chuyển kho cùng / khác đơn vị dùng luôn.
- **Đổi:** ACC49 đổi tên **Tính giá vốn** (menu, sơ đồ). Màn theo trình tự: chọn **Chi nhánh (cơ cấu)** → **Các lần tính giá vốn** (lọc ngày tính) → bấm một lần: **bảng giá vốn các mã hàng** của lần đó. Bấm Tính khi đã chọn chi nhánh: đơn giá tính chung một lượt (chuyển hàng giữa chi nhánh khớp giá), chỉ ra phiếu "Giá vốn hàng xuất" cho shop của chi nhánh đó; giá vốn không lưu vào từng chứng từ.
- **Thêm:** mỗi lần tính lưu `costing_runs` (mốc cơ cấu: id + uid nút, kỳ, khoảng ngày, số mã, tổng, phiếu, người tính) và `costing_run_lines` (bảng đơn giá lúc tính). API `GET /api/v1/inventory/cost-centers`, `/costing-runs`, `/costing-runs/:id/lines`; `POST /api/v1/inventory/costing` nhận `costCenter`.
- **Thêm:** **phạm vi tính chọn tuỳ ý trên cây cơ cấu** (nút Chọn… mở cây): bấm nút bất kỳ (miền, chi nhánh, tỉnh) hoặc một shop rồi Tính giá vốn — mọi shop bên dưới chung một giá bình quân (điểm tính giá vốn bên dưới bỏ), shop chọn riêng thì tính riêng (`branches.own_cost_center`). Mỗi shop một tháng chỉ một giá vốn (phân hoạch). Hàm `bizcity_set_cost_scope`; `POST /api/v1/inventory/costing` nhận `scope { kind: node|shop, code }`.
- **Đổi:** **Nhập Excel = ĐGBQ đầu kỳ** (cột Mã hàng, ĐGBQ đầu kỳ): giá trị tồn đầu = SL tồn đầu × giá nhập, rồi bình quân với chứng từ nhập trong tháng ra **ĐGBQ cuối kỳ** (dùng tính giá vốn hàng xuất và làm đầu kỳ tháng sau). Trước: giá Excel thay luôn giá cả tháng. Không có SL (không tồn đầu, không nhập) thì dùng giá nhập. Test `costing.test.ts` cập nhật theo cách tính mới.
- **Thêm:** bảng giá vốn đủ cột theo dòng chảy, rê chuột lên tiêu đề có giải thích: Tồn đầu (SL, $) · ĐGBQ đầu kỳ · Nhập mua (SL, $) · ĐGBQ trong kỳ · Xuất trả NCC · Nhập / Xuất nội bộ · Xuất bán · Nhập trả · Tồn cuối · **ĐGBQ cuối kỳ** · Giá nhập lần cuối · Chênh lệch (= ĐGBQ cuối kỳ − giá nhập lần cuối) · Nguồn ĐGBQ đầu kỳ; ẩn sẵn Nhập / Xuất điều chỉnh, Quà giá 0 (bật ở Cột). Lưu ở `inventory_costs.detail`, `costing_run_lines.detail` (0152).
- **Thêm:** **chi phí mua hàng phân bổ** (vận chuyển… — tăng giá vốn) và **thưởng, chiết khấu nhãn hàng phân bổ** (giảm giá vốn) tách thành cột riêng trong bảng giá vốn (dòng 0 số lượng của phiếu Chi phí mua hàng / Giảm giá, Tính thưởng); trước gộp lẫn vào Nhập mua $ / Trả NCC $. Công thức không đổi.
- **Đổi:** bảng giá vốn gọn 11 cột chính (Mã · Tên · Tồn đầu SL · ĐGBQ đầu kỳ · Nhập trong kỳ SL, $ · Xuất · Tồn cuối SL, $ · ĐGBQ cuối kỳ · Chênh lệch); chi tiết dòng chảy ẩn sẵn, bật ở nút Cột. Bảng các lần tính còn Ngày tính · Phạm vi · Kỳ · Số mã · Giá vốn ghi sổ · Người tính.
- **Đổi:** bảng giá vốn hiện đủ thành phần cộng ra giá vốn cuối kỳ: Tồn đầu (SL, $) · Giá vốn BQ đầu kỳ · Nhập mua (SL, $) · **Chi phí (+)** · **Thưởng, CK (−)** · Nhập khác (SL, $: trả NCC, điều chỉnh, nhận từ chi nhánh khác) · **Giá vốn BQ cuối kỳ** · Xuất · Tồn cuối (SL, $); chữ "ĐGBQ" / "đơn giá" đổi thành **giá vốn bình quân** trên toàn màn, mẫu in và hướng dẫn `docs/huong-dan/tinh-gia-von.md` (thêm phần Dùng màn này, bảng ý nghĩa cột, nhập giá vốn bình quân đầu kỳ).
- **Đổi:** bảng các lần tính bỏ cột Giá vốn ghi sổ (bật lại ở Cột nếu cần), dòng thông báo sau khi tính không ghi số tiền.
- **Đổi:** các lần tính thành khung **Lịch sử tính** bên trái (gom theo ngày, mỗi lần một thẻ: giờ · phạm vi · kỳ · số mã · người tính; lọc ngày tính ở đầu khung), bảng giá vốn của lần đang chọn bên phải.
- **Thêm:** **Công thức giá vốn cố định, đổi thì áp dụng từ một tháng** (bảng `costing_formulas`, cột `apply_from`): ACC49 hiện công thức đang áp dụng cho tháng, bấm vào xem **dạng phân số** (Giá vốn BQ cuối kỳ = tổng giá trị ÷ tổng SL, các khoản đổi theo lựa chọn). Khi tính không chọn công thức — tự lấy công thức có "áp dụng từ" gần nhất ≤ tháng. **Đổi công thức…**: giá nhập Net / trước chiết khấu / gồm VAT, bật tắt chi phí / thưởng phân bổ, hàng trả NCC (giá trên phiếu / giá vốn đầu tháng), nhập điều chỉnh, nhận chi nhánh khác; chọn tháng áp dụng + mật khẩu (`COSTING_FORMULA_PASSWORD`, mặc định như mật khẩu xoá danh mục); không áp vào tháng đã khoá sổ, tháng trước giữ công thức cũ. Mỗi lần tính lưu công thức đã dùng (`costing_runs.formula_*`), Lịch sử tính hiện tên. Giá vốn **không còn đọc cờ trên lý do** (`returnAtOpeningCost`, `excludeFromCost` của danh mục lý do — lý do chỉ là nhãn): trả NCC, nhập điều chỉnh theo công thức; công thức cũ "theo lý do" đổi thành "theo phiếu" (ở sổ nội bộ vốn đã như nhau). Dòng kho lưu thêm `tax_amount`, `discount_amount` (điền ngược từ chứng từ đã ghi). API `GET /api/v1/inventory/costing-formulas`, `POST /api/v1/inventory/costing-formulas` (action `core.inventory.costing-formula-save`).
- **Sửa:** đơn vị chưa gắn cơ cấu vẫn ghi lần tính (dòng "Chưa gắn cơ cấu") — trước không ghi vào lịch sử.
- **Sửa:** **Nhập giá vốn bình quân đầu kỳ từ Excel** (ACC49) dùng trình nhập 4 bước chung: Tải tệp mẫu (Mã hàng, Tên hàng, Giá vốn bình quân đầu kỳ + sheet Hướng dẫn) → ghép cột (tự nhận các tên cột hay gặp) → **kiểm tra trên máy chủ, chưa ghi** (`POST /api/v1/inventory/costing/import-check`: mã không có trong danh mục, giá không phải số / âm, mã lặp) → nhập dòng hợp lệ rồi tính giá vốn tháng ngay; tải tệp lỗi / tệp kết quả.
- **Sửa:** **Công thức giá vốn hai sổ không theo lý do** (ACC49A, `@ketoan/contracts` COST_FORMULAS / COST_BASIS): `BOOK_MODE` chọn sổ — nội bộ: hàng mua trả lại lấy thành tiền − thuế trên phiếu; thuế: mọi phiếu trả **định giá theo tồn đầu**. Bỏ danh sách lý do và `returnsAtOpening`; màn hiện bảng **Căn cứ tính theo nghiệp vụ** cho hai sổ. Công thức giá vốn không ghi "hàng trả NCC" thì theo sổ của bản cài (công thức MD mặc định không ghi). Nhập điều chỉnh không còn bị loại theo cờ lý do.
- **Thêm:** **Chênh lệch hàng trả nhà cung cấp**: sổ nội bộ trả NCC theo phiếu **có trần** giá trị đang có (tồn đầu + nhập trong kỳ; trả hết thì lấy hết giá trị); chênh lệch = tiền trên phiếu − giá trị trừ khỏi công thức (cả sổ thuế định giá theo tồn đầu) ghi ở phiếu giá vốn tháng của chi nhánh có phiếu trả: Nợ kho / Có TK chênh lệch (hoặc ngược lại), khoá mới `purchase_return_diff` ở Quy tắc hạch toán (mặc định TK giá vốn). Bảng giá vốn có cột ẩn **Chênh lệch trả NCC**. Trước đây sổ thuế giảm kho theo tiền phiếu nhưng công thức trừ theo tồn đầu, số dư kho lệch bảng giá vốn.
- **Sửa:** hướng dẫn **Tính giá vốn** viết lại theo cách tính / ghi sổ hiện tại (một phiếu giá vốn tháng, không ghi đè dòng 0 trên từng phiếu; tài khoản từ Quy tắc hạch toán, không theo lý do); thẻ hướng dẫn chép từ tài liệu cũ tự thay.
- **Thêm:** **Giá vốn tách theo loại kho** (ACC49 ô **Loại kho tính chung**, mặc định tất cả): bỏ chọn loại kho nào thì hàng ở loại kho đó tính giá vốn riêng (nhóm tính giá = đơn vị hạch toán × loại kho; `inventory_costs.wh_type`, khoá duy nhất thêm `wh_type`). Kết hợp được với mã con (mỗi mã một giá). Chuyển sang loại kho tính riêng mang giá vốn bên gửi, cùng đơn vị hạch toán vẫn qua hàng đang chuyển. Lịch sử tính ghi `costing_runs.separate_types`, bảng giá vốn có cột Loại kho. Báo cáo kho, lãi gộp, kiểm kê, chẩn đoán đọc đúng dòng giá của loại kho (không có thì dòng tính chung). `POST /api/v1/inventory/costing` nhận `separateTypes`.
- **Nâng cấp cần làm:** migration `0151`–`0157` (đổi từ 0149–0155 khi gộp main 19/11); tính lại giá vốn các tháng đã tính (giá cũ đang gom một rổ chung).

### Kênh bán hàng: danh mục kênh, đơn / phiếu bán mang kênh, báo cáo bán theo kênh (phiếu NT-BH-031) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031 (đóng góp) -->

- **Thêm:** module `pos` (migration module `0011_sale_channels.sql`: `sale_channels`; quyền `pos:kenh-ban-lap`, `pos:kenh-ban-sua` — chủ đơn vị, kế toán trưởng, kế toán; `pos:kenh-ban-xoa` — chủ đơn vị, kế toán trưởng; rủi ro thấp). Màn **Kênh bán hàng** (`/app/pos/kenh-ban`, xem bằng `catalog:read`): mã, tên, loại online / offline, thứ tự, đang dùng; lần đọc đầu của đơn vị nạp sẵn 14 nguồn bán của POS cũ (Gần shop … TMĐT-Lazada). API `GET /api/v1/m/pos/channels` (action `pos.channel.list`, module khác gọi qua `ctx.actions.call`), `POST /channels`, `PUT /channels/:code`, `POST /channels/:code/stop` (ngừng dùng — không có xoá, ECP-13), `POST /channels/:code/resume`.
- **Đổi:** bootstrap máy bán trả `saleSources` từ danh mục (kênh đang dùng, đúng thứ tự, kèm `kind`) thay danh sách viết cứng `tai_quay`. Đơn máy bán: mã kênh lạ / đã ngừng → 400 `POS_SALE_SOURCE`; không gửi (hoặc `tai_quay`) → Gần shop; máy cũ gửi tên kênh → nhận theo tên; đơn mất mạng gửi bù với kênh đã ngừng vẫn nhận. Đơn lưu `saleSource` (mã) + `saleSourceName` (tên lúc bán). Tổng quan BH16 / máy bán dùng tên kênh của danh mục.
- **Thêm:** BH13 lọc theo kênh (`saleSource`), cột Kênh. Báo cáo **Bán hàng theo kênh** (thẻ của màn Kênh bán hàng, `GET /api/v1/m/pos/reports/channels?from&to&branchCodes`, quyền `pos:report`): kênh × cửa hàng — số đơn, doanh thu, khuyến mại, trả hàng, thực thu; tổng online / offline; gộp đơn máy bán và phiếu BH10 (action đọc mới `phieu-ban.channel.summary`, `GET /api/v1/m/phieu-ban/reports/channels`); Excel.
- **Thêm:** module `phieu-ban`: phiếu bán / trả nhập tay nhận `saleChannel` (mã hoặc tên kênh đang dùng — kiểm qua `pos.channel.list`), lưu `saleChannel` + `saleChannelName` trên phiếu; `GET /docs?saleChannel=` lọc theo kênh (phiếu không chọn kênh = Gần shop).
- **Thêm:** `bizcity_errors@1` 1.20.0-draft: `POS_SALE_SOURCE`, `POS_SALE_SOURCE_EXISTS`.
- **Thay đổi định khoản:** không — kênh là thông tin nội bộ của module bán hàng, không lên sổ.
- **Nâng cấp cần làm:** chạy migration module pos; máy bán React bản NT-BH-031 (ô Nguồn bán theo danh mục, gửi mã kênh); kế toán rà loại online / offline của 14 kênh nạp sẵn. Ô Kênh trên giao diện BH10 cần sửa khung giao diện phiếu hàng (`apps/web`) — việc tiếp.

### Trả lại hàng bán đợt 3: trả ở cửa hàng khác cùng MST, trả quá hạn có duyệt, hạn trả theo shop, BH11 trả lượt khuyến mại (phiếu NT-BH-030) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030 (đóng góp) -->

- **Thêm:** module `pos` (manifest 0.4.0, migration module `0010_return_approvals.sql`: `return_approvals`, `return_approval_log`; quyền `pos:return-approve`, mặc định chủ đơn vị + kế toán trưởng, rủi ro cao). Quá hạn trả: máy bán gửi `POST /api/v1/m/pos/return-approvals` (đủ dòng, SL, tình trạng, lý do; đơn còn hạn / đã có yêu cầu mở → `POS_RETURN_APPROVAL_STATE`), xem `GET /return-approvals/:id` (trạng thái, lý do từ chối, nhật ký); người có quyền duyệt `POST /return-approvals/:id/approve` / từ chối `…/reject` (bắt buộc lý do); người gửi không tự duyệt (403). Phiếu trả quá hạn gửi `approvalId`: yêu cầu phải đã duyệt và khớp đơn, cửa hàng nhận, dòng / SL / tình trạng (`POS_RETURN_APPROVAL_MISMATCH`), lập xong yêu cầu thành "đã dùng". BH14 thêm thẻ *Yêu cầu trả quá hạn* (`GET /admin/return-approvals`) và cột *Cửa hàng bán*.
- **Thêm:** khoá `bizcity.pos.return_days_by_shop` (BH17, dạng `CN02=7`): hạn trả riêng của cửa hàng; chưa khai lấy `bizcity.pos.return_days`. Hạn tính theo cửa hàng nhận; `GET /orders/:id/returnable` thêm `days`, `orderBranchCode`, `approvals`; bootstrap `returnPolicy` = hạn của cửa hàng, `crossShop: 'same_tax_code'`.
- **Đổi:** trả ở cửa hàng khác nay được khi hai cửa hàng **cùng MST chi nhánh** (danh mục chi nhánh); khác MST / chưa khai → `POS_RETURN_OTHER_SHOP` kèm `cause` (`TAX_CODE_DIFFERENT` / `TAX_CODE_MISSING`). Phiếu trả ở cửa hàng nhận, `originalDocKey` trỏ đơn của cửa hàng bán. Tra đơn theo mã phiếu (`/orders/lookup?branch=`, `/orders/:code/returnable?branch=`) tìm cả ở cửa hàng cùng MST; `GET /customers/:id/orders?sameTaxAs=` lọc đơn của khách theo cửa hàng cùng MST.
- **Đổi:** bỏ `approval { by, note }` gõ tay ở phiếu trả (`POS_RETURN_EXPIRED` nay đòi yêu cầu đã duyệt). Đổi hàng quá hạn đi cùng đường (phiếu trả của đổi hàng gửi `approvalId`).
- **Thêm:** module `phieu-ban`: sự kiện `phieu-ban.doc.recorded` của phiếu trả mang `originalDocId`, `originalFullyReturned`; `phieu-ban.doc.cancelled` của phiếu trả mang `originalDocId`. Module `pos` nghe: phiếu trả BH11 trả hết hàng bán của phiếu gốc → trả lượt khuyến mại có hạn mức (lý do `return`), bỏ duyệt phiếu trả → lấy lại lượt; trả một phần không trả lượt.
- **Thêm:** `bizcity_errors@1` 1.19.0-draft: `POS_RETURN_APPROVAL_STATE`, `POS_RETURN_APPROVAL_MISMATCH`; đổi nghĩa `POS_RETURN_EXPIRED`, `POS_RETURN_OTHER_SHOP`.
- **Thay đổi định khoản:** không đổi luật. Phiếu trả khác cửa hàng là chứng từ `sale_return` của cửa hàng nhận (hàng nhập kho, tiền chi, giảm doanh thu ở cửa hàng nhận) nối chứng từ bán của cửa hàng bán qua `originalDocKey`; Kernel nhận như chứng từ trả thường.
- **Nâng cấp cần làm:** chạy migration module pos; khai MST chi nhánh ở DM02 cho các cửa hàng được trả chéo; gán quyền *Duyệt trả quá hạn* nếu cần thêm người; máy bán React cập nhật bản gửi yêu cầu trả quá hạn (bỏ ô gõ tên người duyệt).

### Kiểm soát tại quầy: số bill theo dạng shop, quà trừ kho khuyến mại, kiểm khách mới trên máy bán (phiếu NT-BH-027, NT-BH-028, NT-BH-029) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027..029 (đóng góp) -->

- **Thêm:** module `pos` (migration module `0009_code_reservations.sql`): số bill máy bán **mặc định** dạng shop (anh chốt 18/11, không có khoá bật / tắt) — phiếu bán `{mã shop}BT{5 số}` một bộ đếm liên tục (không đặt lại theo ngày / tháng, tràn 99999 sang `BU00001`…, đúng luật chế độ "bt" của tgs_pos), bill Z = mã + `Z`, phiếu hoàn `{mã shop}.B{5 số}`. Số bắt đầu do website tự báo: máy bán gửi `lastSale` / `lastReturn` (số cuối bộ đếm "bt" của shop, trang vỏ React đưa) kèm `GET /bootstrap` và `POST /sequences/reserve` — module chỉ nâng bộ đếm lên ≥ số đó (không hạ; số không phải nguyên 1…99 999 999 → `VALIDATION_ERROR`); shop mới bán từ 10000, hoàn từ 00001. Mã chi nhánh không dựng được mã 12 ký tự (vd `CN-NA`) giữ `HD` / `TH` theo tháng; mã cũ vẫn tra cứu, trả hàng được. Dải số máy xin trước được ghi lại (`mod_pos.code_reservations`, `deviceId` mới ở `POST /sequences/reserve`); báo cáo `GET /api/v1/m/pos/reports/missing-codes?branch&date` (BH16 → *Số bill bị thiếu*): số đã cấp chưa dùng kèm lý do (máy … xin chưa dùng / dải hết hạn). Bootstrap thêm `codeFormat`.
- **Thêm:** khoá `bizcity.pos.gift_warehouses` (BH17, `CN01=KHO01-KM`, kho loại KKM): dòng quà (`isGift`) của máy bán và phiếu bán BH10 gửi `warehouseCode` = kho quà, dòng bán = kho bán; kiểm tồn theo mặt hàng × kho, không cộng chung (`POS_GIFT_STOCK_SHORT` khi hết quà). Bootstrap thêm `warehouses { sale, gift, giftIssue }`; `GET /stock?scope=gift` đọc tồn kho quà; action đọc `pos.gift-warehouse.get` cho module `phieu-ban`. Cửa hàng chưa khai kho quà: như cũ.
- **Thêm:** `GET /api/v1/m/pos/customers/check?phone&name` (nút "Tạo khách" của máy bán): kiểm SĐT dạng Việt Nam + tên bắt buộc; SĐT đã có → trả khách cũ + "SĐT … đã thuộc khách …"; SĐT mới → khách (mã = SĐT) chọn ngay, vào danh mục đối tượng cùng đơn đầu tiên (đường khách kèm đơn).
- **Thêm:** `bizcity_errors@1` 1.18.0-draft: `POS_GIFT_WAREHOUSE`, `POS_GIFT_STOCK_SHORT`.
- **Thay đổi định khoản:** không đổi luật. Dòng quà mang `warehouseCode` của kho KKM (tài khoản kho theo loại kho DM18 do Kernel chọn); thuế, bill Z, giá vốn không suy từ kho (R-COMBO) — vẫn theo mã cho tới chính sách PHASE-037.
- **Nâng cấp cần làm:** chạy migration module pos; khai số kế thừa từng shop (một lần, lấy từ bộ đếm website) và kho quà KKM ở BH17; máy bán React cập nhật bản đọc `codeFormat` / `warehouses`, gửi `deviceId` khi xin dải. Tạo khách rời vào danh mục khi chưa có đơn chờ năng lực lõi (module gọi được `core.partner.create`).

### Voucher 3 loại: module voucher (đợt phát, mã gắn khách, dùng một lần), máy bán + BH10 trừ voucher TGS / hãng, voucher lần mua sau tự phát (phiếu NT-BH-026) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026 (đóng góp) -->

- **Thêm:** module mới `voucher` (màn BH21 *Voucher*, migration module `0001_mod_voucher.sql`: `campaigns`, `codes`, `code_log`; quyền `voucher:read`, `voucher:write`, `voucher:use`). Đợt phát: tương đương tiền / lần mua sau sản phẩm – nhãn (lưu `item_id`), người phát TGS / hãng – NCC (kèm hình thức thanh toán kế toán khai), mệnh giá, hạn, đơn tối thiểu, phát thủ công hoặc tự động. Sinh mã cho danh sách SĐT, nạp mã có sẵn kèm SĐT; mã luôn gắn khách, dùng một lần (phần dư mất); tra cứu mã: đã dùng ở đơn / phiếu nào, ngày, cửa hàng, nhật ký; thu hồi tay; báo cáo theo đợt / người phát / cửa hàng (Excel). Voucher đổi điểm giữ ở module `loyalty`.
- **Thêm:** module `pos` (manifest 0.3.0, migration module `0008_voucher_uses.sql`): đơn máy bán nhận `vouchers: [mã]` (nhiều mã / đơn) — khoá theo mã (`pg_advisory_xact_lock(hashtext('voucher:'||mã))`), mã đang dùng duy nhất trong `mod_pos.voucher_uses`, hỏi action đọc `voucher.order.quote`; trừ sau khuyến mại; voucher TGS = chiết khấu chia vào dòng, voucher hãng = dòng thanh toán theo hình thức của đợt, khách trả phần còn lại. Đơn đủ điều kiện "lần mua sau" trả `order.issuedVouchers` (mã định theo đơn) cho máy bán in bill. Huỷ đơn chờ thanh toán trả mã; sự kiện `pos.return.recorded` thêm `orderFullyReturned`.
- **Thêm:** module `phieu-ban` (manifest 0.4.0): phiếu bán BH10 nhận `vouchers`, áp lúc duyệt (cùng khoá theo mã, cùng `voucher.order.quote`); bỏ duyệt gỡ phần voucher, mã về "còn".
- **Thêm:** `bizcity_errors@1` 1.17.0-draft: `VOUCHER_NOT_FOUND`, `VOUCHER_NOT_OWNER`, `VOUCHER_USED`, `VOUCHER_REVOKED`, `VOUCHER_EXPIRED`, `VOUCHER_MIN_ORDER`, `VOUCHER_NOT_APPLICABLE`, `VOUCHER_NO_ROOM`, `VOUCHER_NEED_CUSTOMER`, `VOUCHER_UNAVAILABLE`, `VOUCHER_PAYMENT_METHOD`, `VOUCHER_CAMPAIGN_STATE`.
- **Thay đổi định khoản:** không đổi luật. Voucher TGS đi như chiết khấu trên dòng chứng từ bán (giảm doanh thu + thuế, như voucher đổi điểm); voucher hãng là dòng thanh toán theo hình thức kế toán khai (tài khoản phải thu hãng ở hình thức). Không gửi reasonCode riêng, không số tài khoản trong module.
- **Nâng cấp cần làm:** chạy migration module voucher, pos; kế toán khai hình thức thanh toán cho từng hãng phát voucher (tài khoản phải thu + đối tượng hãng); vé thu ngân (WP SSO) thêm quyền `voucher:use`; máy bán cập nhật bản nhập mã / in voucher lần mua sau (tgs_pos_react). Máy bán ↔ BH10 cùng một mã trong cửa sổ trước khi module voucher nhận sự kiện: ghi "dùng trùng" ở nhật ký mã.

### Chương trình khuyến mại: nháp → duyệt, cảnh báo trùng, hạn mức lượt theo cửa hàng, báo cáo khuyến mại đã dùng, chuyển chương trình cũ (phiếu NT-BH-025) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025 (đóng góp) -->

- **Thêm:** module `pos` (manifest 0.2.0, migration module `0007_promo_drafts_quotas.sql`: bảng `promo_drafts`, `promo_draft_log`, `promo_quotas`, `promo_uses`). Màn BH18 Thêm / Sửa khuyến mại 6 loại lưu **bản nháp** (`POST|PUT /api/v1/m/pos/promo/drafts…`), chưa áp ở máy bán; quyền mới `pos:promo-approve` (chủ đơn vị, kế toán trưởng) **Duyệt** → màn phát hành `POST /api/v1/policies` bằng quyền người duyệt → ghi bản đã phát hành; **Từ chối** kèm lý do; người lập không tự duyệt; nhật ký lập / sửa / gửi duyệt / duyệt / phát hành / từ chối / ngừng. Thẻ mới *Nháp / chờ duyệt*, *Báo cáo khuyến mại*.
- **Thêm:** cảnh báo trùng khi lưu và khi duyệt (`GET …/promo/drafts/:id/overlaps`): khuyến mại đang áp (đọc `core.policy.list`) / chờ duyệt cùng mã hàng, cùng cửa hàng, giao thời gian — không chặn.
- **Thêm:** hạn mức lượt (số đơn) theo cửa hàng cho 6 loại `sale.promo.*`, khai ở nháp, có hiệu lực khi duyệt. Máy bán nhận đơn khoá cửa hàng × chương trình (advisory lock) và đếm lượt chưa trả (đơn máy bán + phiếu bán BH10) — hết → `POS_PROMO_QUOTA`; đơn mất mạng gửi bù vẫn nhận, đánh dấu `promoQuotaOffline`. Trả cả đơn / huỷ đơn chờ thanh toán / bỏ duyệt phiếu bán → trả lượt. `GET …/promo/quota` cho máy bán báo trước khi thanh toán.
- **Thêm:** module `phieu-ban` duyệt phiếu bán có chương trình hạn mức hỏi lượt còn qua `ctx.actions.call('pos.promo.quota')` — hết → `PHIEU_BAN_PROMO_QUOTA`; lượt của phiếu bán được module `pos` ghi khi nhận sự kiện `phieu-ban.doc.recorded` (bỏ duyệt: `phieu-ban.doc.cancelled` trả lượt).
- **Thêm:** báo cáo khuyến mại đã dùng `GET …/promo/report`, `…/promo/report/orders` (chương trình × cửa hàng × kỳ: số đơn, tiền giảm, số quà, lượt / hạn mức; bấm xem đơn; Excel). Nhận nháp hàng loạt `POST …/promo/drafts/import` cho lệnh website `wp tgs-pos promo-migrate` (chuyển chương trình còn hiệu lực của plugin tgs_selling_policy thành nháp).
- **Thêm:** `bizcity_errors@1` 1.16.0-draft: `POS_PROMO_QUOTA`, `PHIEU_BAN_PROMO_QUOTA`, `POS_PROMO_DRAFT_STATE`.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration module pos; gán quyền *Duyệt khuyến mại* cho người duyệt; máy bán cập nhật bản báo hết lượt (tgs_pos_react). Lượt dùng tính từ ngày cài bản (đơn cũ không đếm). Phiếu trả BH11 chưa trả lượt; giá trị quà theo giá vốn chưa có ở báo cáo.

### Trả lại hàng bán đợt 2: chặn trả đơn có hoá đơn MST, không trả quà đổi điểm, hàng lỗi vào kho trả lại (phiếu NT-BH-024) <!-- [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-024 (đóng góp) -->

- **Đổi:** module `pos` — trả / đổi tại máy bán đơn có người mua hoá đơn kèm MST (`invoiceBuyer.taxCode`, kể cả MST ghi sau khi bán) bị từ chối `POS_RETURN_TAX_INVOICE` (409): kế toán lập phiếu trả BH11 kèm hoá đơn điều chỉnh. `GET …/orders/:id/returnable` trả thêm `taxInvoice` (blockers có `TAX_INVOICE`) để máy bán báo sớm.
- **Đổi:** dòng quà đổi bằng điểm (`giftKey` `lp:…`, NT-BH-020) không trả được — `POS_RETURN_LOYALTY_GIFT`; còn trả được đánh dấu `notReturnable: 'LOYALTY_GIFT'` (`returnableQty` 0); không tính vào "thu lại quà vượt suất".
- **Thêm:** mỗi dòng trả có `condition: 'good' | 'bad'` (mặc định good). Nguyên vẹn → dòng `sale_return` không ghi kho (kho mặc định); lỗi / hết hạn → `warehouseCode` = kho loại KTL của cửa hàng khai ở khoá mới `bizcity.pos.return_bad_warehouses` (BH17, khuôn `"<cửa hàng>=<kho>"`); chưa khai / kho không dùng được → `POS_RETURN_NO_BAD_WAREHOUSE`. Cùng dòng hai tình trạng trên một phiếu → `POS_RETURN_CONDITION`. Phiếu trả lưu tình trạng / kho nhận; BH14 thêm cột Tình trạng, Kho nhận, Hàng lỗi → kho.
- **Thêm:** `bizcity_errors@1` 1.15.0-draft: `POS_RETURN_TAX_INVOICE`, `POS_RETURN_LOYALTY_GIFT`, `POS_RETURN_NO_BAD_WAREHOUSE`, `POS_RETURN_CONDITION`.
- **Thay đổi định khoản:** không đổi cách định khoản; hàng trả lỗi ghi vào tài khoản kho của loại KTL (theo DM18) thay vì kho bán.
- **Nâng cấp cần làm:** khai kho loại KTL "Kho hàng trả lại" cho từng cửa hàng (DM18) rồi chọn ở BH17; máy bán cập nhật bản có chọn tình trạng (tgs_pos_react). Tỷ lệ trả tối đa (bán buôn) chưa giới hạn — chờ kế toán (K3).

### Đơn đặt hàng: báo giá có hạn → kiểm hạn mức → giữ hàng ở kho KCB → giao nhiều lần thành phiếu bán nháp (phiếu NT-BH-023) <!-- [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-023 (đóng góp) -->

- **Thêm:** module `phieu-ban` (manifest 0.3.0, migration module `0002_don_dat_hang.sql`: bảng `orders`, `order_events`) — màn **BH20 Đơn đặt hàng** (`/app/phieu-ban/don-dat-hang`, hướng dẫn `docs/huong-dan/don-dat-hang.md`) và API `/api/v1/m/phieu-ban/orders…` (lập / sửa / gửi / duyệt / từ chối / giao / đóng / huỷ / lịch sử / nạp livestream). Số đơn `DH<yymm><6 số>` theo cửa hàng.
- **Thêm:** gửi đơn kiểm hạn mức nợ (`credit_limit` của khách: nợ hiện tại + đơn đang mở chưa giao + đơn này) và nợ quá hạn (quá `payment_term_days`, trống = 30 ngày) qua action đọc `accounting.debts.partner-balances` → vướng thì **Chờ duyệt** kèm lý do; quyền mới `phieu-ban:order-approve` (chủ đơn vị, kế toán trưởng), người lập không tự duyệt.
- **Thêm:** giữ hàng = chứng từ `transfer` cùng chi nhánh (một chứng từ cả cặp, `amount` 0, docKey `phieu-ban:dh:<đơn>:<lần>`) từ kho bán sang kho KCB khai ở khoá mới `bizcity.phieu_ban.hold_warehouses` (thẻ Cài đặt của màn); sửa số lượng → chuyển bù; đóng / huỷ → chuyển phần còn giữ về kho bán.
- **Thêm:** giao nhiều lần (khoá theo đơn, không vượt số còn lại) → phiếu bán BH10 **nháp** xuất từ kho KCB, nối số đơn (`order` trong phiếu); sửa / xoá phiếu nháp đó thì đơn cập nhật số đã giao. Đơn livestream: nhập tay hoặc dán bảng Excel, trùng SĐT + mã hàng trong 24 giờ → báo, gộp hoặc giữ riêng. Mọi thao tác ghi lịch sử người / lúc / cũ → mới.
- **Đổi:** module `pos` kiểm tồn và hiện tồn theo **kho mặc định** của cửa hàng (NT-BH-023 Q11, sửa Q5 của NT-BH-021); chi nhánh chưa khai kho giữ như cũ (cả chi nhánh). Manifest `pos` đọc thêm `bizcity_read.warehouses`.
- **Thêm:** `bizcity_errors@1` 1.14.0-draft: `PHIEU_BAN_ORDER_EXPIRED`, `PHIEU_BAN_NO_HOLD_WAREHOUSE`, `PHIEU_BAN_OVER_REMAINING`, `PHIEU_BAN_ORDER_STATE`.
- **Thay đổi định khoản:** không (chuyển kho cùng tài khoản kho không phát sinh bút toán; doanh thu / giá vốn khi duyệt phiếu bán như BH10).
- **Nâng cấp cần làm:** chạy migration module `phieu-ban`; khai kho loại KCB cho từng cửa hàng (DM18), tick KCB vào nghiệp vụ "Xuất bán" của Loại kho, chọn kho giữ hàng ở thẻ Cài đặt của BH20. Loại chứng từ chuyển kho đang "chờ duyệt" thì phiếu giữ hàng nằm ở ACC14 tới khi kế toán duyệt.
### Máy bán bán đúng bảng giá: không giảm tay, chưa có giá thì không bán (phiếu NT-BH-022) <!-- [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-022 (đóng góp) -->

- **Đổi:** module `pos` đối chiếu giá dòng (gồm thuế, trước giảm) và hệ số ĐVT với `bizcity_read.branch_prices` của cửa hàng; lệch → `POS_PRICE_CHANGED` (`items: [{ sku, unit, price, ratio, clientPrice, clientRatio }]`); chưa có giá → `POS_NO_PRICE` (trừ quà, hàng Nội bộ, bill Z 0đ).
- **Đổi:** thu ngân không giảm tay — dòng có `manualDiscount` → `POS_MANUAL_DISCOUNT`; giảm chỉ theo chương trình khuyến mại.
- **Thêm:** đơn bán lúc mất mạng gửi bù giá cũ / chưa có giá vẫn nhận, mang `priceChangedOffline`; BH13 lọc chung "đơn mất mạng bị lệch (tồn / giá)".
- **Thêm:** `bizcity_errors@1` 1.13.0-draft: `POS_MANUAL_DISCOUNT`, `POS_NO_PRICE`.
- **Đổi:** test bán hàng cũ khai giá trước khi bán (`khaiGia` ở `apps/api/test/pos-nhap-ton.ts`); kịch bản giảm tay cũ tính lại hoặc đổi thành bị chặn.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** mọi mã bán ở máy bán phải có giá ở bảng giá cửa hàng / công ty (không có giá thì không bán được).

### Bỏ tên tiếng Anh của tài khoản (phiếu NT-DM-001, D023-9) <!-- [2026-11-17 10:20 AM kiennt] NGHIEM-THU — NT-DM-001 (đóng góp) -->

- **Bỏ:** cột `accounts.name_en` (migration `0147`): giá trị khác rỗng chép sang bảng mới `accounts_name_en_luu` (chỉ đọc) rồi xoá cột. ACC1 bỏ khung *Tên tài khoản theo ngôn ngữ*, cột lưới, cột Excel xuất / nhập (tệp cũ còn cột *Tên tiếng Anh* thì bỏ qua); dữ liệu mẫu `db/seeds/tai-khoan.csv` bỏ cột `name_en`.
- **Đổi API (Kernel K1):** `GET /api/v1/accounts` không còn trường `nameEn`; tạo / sửa tài khoản gửi `nameEn` thì bị bỏ qua, không lỗi. Không đổi định khoản, không đụng sổ.

### Chặn bán quá tồn: máy bán chặn cứng, phiếu bán nhập tay theo công tắc (phiếu NT-BH-021) <!-- [2026-11-16 08:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-021 (đóng góp) -->

- **Thêm:** module `pos` kiểm tồn khi nhận đơn bán / đơn đổi: cộng số xuất theo mã (quy ĐVT nhỏ nhất, gồm quà / bill Z), so với tồn cửa hàng (`bizcity_read.stock_on_hand`, mỗi shop một kho); thiếu → `VALIDATION_ERROR` lý do `POS_STOCK_SHORT` kèm `items: [{ sku, need, have }]`, không ghi đơn, không chứng từ. Khoá chi nhánh × mã tới hết giao dịch: hai máy cùng bán một mã chạy nối tiếp.
- **Thêm:** đơn bán dự phòng lúc mất mạng (`offlineCreatedAt`) gửi bù mà thiếu tồn vẫn nhận (hàng đã giao), đơn mang `stockShortOffline`; BH13 Đơn bán máy POS có cột "Quá tồn (mất mạng)" và ô lọc (`GET /api/v1/m/pos/admin/orders?stockShort=1`).
- **Thêm:** module `phieu-ban` (manifest 0.2.0) khoá cấu hình `bizcity.phieu_ban.block_negative_stock` (mặc định tắt = chỉ cảnh báo như trước), đổi ở BH17 Cài đặt bán hàng; bật thì duyệt phiếu bán xuất quá tồn của kho trên phiếu (tồn hiện tại) bị chặn `PHIEU_BAN_STOCK_SHORT`.
- **Thêm:** `bizcity_errors@1` 1.12.0-draft: `POS_STOCK_SHORT`, `PHIEU_BAN_STOCK_SHORT`.
- **Đổi:** test bán hàng cũ (NT-BH-003 … 020) nhập tồn trước khi bán (`apps/api/test/pos-nhap-ton.ts`).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** tồn đầu của mọi cửa hàng phải có trong phần mềm kế toán trước khi dùng máy bán (không có tồn thì không bán được).

### Mã màn ở mọi menu <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** mã màn (MH11, DM10, ACC41…) hiện nhỏ cạnh tên ở hàng thẻ của nhóm (dưới thanh thẻ), menu điện thoại và bảng Thêm nhanh — cùng với menu xổ bên trái.

### Hay dùng lên thanh trên; bỏ Tài khoản ngầm định khỏi Bán hàng <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** mục **Hay dùng** chuyển từ menu trái lên thanh trên (cạnh Tổng quan / Báo cáo): rê chuột xổ danh sách màn đã ghim + màn mở nhiều (12 mục), có "Hay dùng trang này" / "Bỏ ghim trang này". Menu trái chỉ còn Thêm nhanh và Phân hệ (điện thoại giữ như cũ).
- **Đổi:** bỏ Tài khoản ngầm định khỏi menu Bán hàng (Cài đặt) và sơ đồ Bán hàng v2 — chỉ ở Danh mục.

### Tạm ẩn menu Hoá đơn từ cơ quan thuế <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** tạm ẩn **THUE01 Hoá đơn từ cơ quan thuế** khỏi menu Thuế, menu Mua hàng (nhóm Hoá đơn đầu vào) và sơ đồ Mua hàng v2 — đã có Xử lý hoá đơn đầu vào (MH22). Màn vẫn mở được bằng đường dẫn `/thue/hoa-don-co-quan-thue`.

### DM10 Quản lý mặt hàng: khung Nhóm hàng co giãn, thu gọn <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** khung lọc Nhóm hàng bên trái kéo mép phải để giãn / co (160–700px), nút « thu gọn thành dải dọc "» Nhóm hàng" (tô màu khi đang lọc nhóm), bấm để mở lại; nhớ theo trình duyệt.

### Mua hàng / Bán hàng: sơ đồ rút gọn v2 mặc định <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** vào Quy trình Mua hàng / Bán hàng mở **sơ đồ rút gọn v2** (thẻ theo bước như Danh mục: bước làm lần lượt, cuối rẽ ra việc làm song song; mỗi thẻ liệt kê màn, lọc theo quyền). Bán hàng bổ sung đủ: khai báo, giá & khuyến mại, bán hàng / máy POS / ca bán, thu tiền & công nợ, trả lại, doanh số, công nợ phải thu, thuế đầu ra. Luồng chi tiết vẫn mở bằng nút.
- **Thêm:** Mua hàng giữ **sơ đồ rút gọn v1** (icon cũ) — nút "Sơ đồ rút gọn v1" / `?xem=rut-gon-v1`. `SoDoNhomBuoc.items` cho thẻ khai màn thẳng.

### Danh mục: bỏ Luồng chi tiết <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Bỏ:** trang Quy trình Danh mục không còn nút / màn **Luồng chi tiết** (gỡ `phan-he/danh-muc/QuyTrinhDanhMuc.tsx`); chỉ còn sơ đồ khai báo theo thứ tự. `?xem=chi-tiet` cũ về sơ đồ.

### ACC41 Tài khoản ngầm định: chế độ Gọn <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** màn ACC41 đổi tên "Quy tắc hạch toán" → **Tài khoản ngầm định** ở menu, sơ đồ, tiêu đề. ACC41 mở ở chế độ **Gọn**: chọn Loại chứng từ, tìm kiếm, bảng Loại · TK Nợ · TK Có · Sửa; Sửa mở hộp Tên cột · Lọc tài khoản (đầu số được chọn) · TK ngầm định. Nút **Chi tiết** chuyển sang màn khung Nợ / Có, nguồn tài khoản, xem thử bút toán như cũ (nhớ theo trình duyệt).

### Quay về dữ liệu gốc phải nhập mật khẩu <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** mọi nút **Quay về dữ liệu gốc** (từng danh mục, toàn bộ, sơ đồ / cơ cấu tổ chức) hỏi mật khẩu trước khi chạy thật; máy chủ kiểm (`RESTORE_DEFAULT_PASSWORD`, không đặt thì dùng `CATALOG_WIPE_PASSWORD`). Xem trước vẫn không cần mật khẩu. API `default-data/*/restore` và `org-units/restore-defaults` nhận thêm `password`.

### Thùng rác chung cho danh mục: Xoá / Thùng rác / Xoá hết <!-- [2026-11-17 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** mọi màn danh mục (Biểu thuế, Đơn vị tính, Hình thức thanh toán, Tài khoản ngân hàng, Hệ thống tài khoản, Khoản mục chi phí, Mục thu/chi, Hợp đồng, Vụ việc, Công trình, Nhân viên, Nguồn vốn, Mục đích sử dụng, Nhóm CCDC, Khách hàng, NCC, Nhóm KH/NCC, Loại tài sản, Bảng giá, Mặt hàng, Nhóm hàng) có nút **Xoá** (vào thùng rác, lưu nguyên dòng kể cả item_id), **Thùng rác** (Khôi phục / Xoá vĩnh viễn từng dòng, Khôi phục hết, Xoá hết vĩnh viễn) và **Xoá hết** cả danh mục. Xoá hết / Xoá hết vĩnh viễn cần mật khẩu (`CATALOG_WIPE_PASSWORD`). Dòng đang được chứng từ / sổ dùng thì không xoá được, báo lại.
- **Thêm:** mặt hàng khôi phục giữ đúng item_id (mở lại mã); xoá vĩnh viễn gỡ cả item_id, mã, phân loại nếu chưa có chứng từ dùng (có chứng từ thì giữ định danh ở trạng thái ngừng dùng).
- **Nâng cấp cần làm:** migration `0146_thung_rac_danh_muc.sql` (bảng `catalog_trash`, cờ phiên `bizcity.catalog_purge` cho chốt bất biến mặt hàng). API `/api/v1/catalog-trash` (action `core.catalog-trash.trash` / `.restore` / `.purge`).

### Danh mục gọn: Quy trình theo nhóm, thanh nút chung, cột mặc định (UX đợt 15) <!-- [2026-11-16 kiennt] (đóng góp) -->

- **Đổi:** trang Quy trình của Danh mục vẽ theo nhóm chức năng của menu (Tổ chức → Đối tượng → Tài khoản, ngân hàng → Chi phí · Mặt hàng · Tài sản · Thuế suất); Biểu thuế tách thành nhóm menu Thuế suất.
- **Đổi:** các màn danh mục: nút chức năng lề phải, cao 28px, In cạnh Xuất, bỏ nút Sửa (bấm đúp mở chi tiết) và dòng "Đã nạp lúc"; bỏ thanh lọc trên, lọc ở từng cột; cột mặc định gọn ở DM04, DM12, DM13, DM15; "Trả về mặc định" lên đầu danh sách cột.
- **Đổi:** Nhóm hàng (DM11): kiểu cây – chi tiết (cây bên trái; bên phải đường dẫn, số liệu, cấu trúc mã hàng, nhóm con bấm để đi xuống).
- **Đổi:** Mặt hàng (DM10): In tem gom vào một bảng (phạm vi, mẫu tem, số tem); cột Nhóm hàng hiện tên nhóm cuối, cột mặc định gọn.
- **Đổi:** Khách hàng / NCC: Thuộc đơn vị cha chỉ chọn trong cùng nhóm; Mobile + Telephone gộp ô Di động (Nhân viên cũng vậy). Loại kho: một danh sách, Nghiệp vụ dùng loại kho vào ngăn Hướng dẫn, hộp thoại mở ở chế độ xem, TK kho phải là tài khoản cấp cuối.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (không đổi API, không migration). Loại kho đang để TK tổng hợp (⚠) phải chọn lại TK chi tiết mới Ghi được.

### Điểm thành viên: hết hạn hằng ngày, nạp số dư cũ, màn BH19 (phiếu NT-BH-020 bước 3) <!-- [2026-11-16 12:00 PM Võ Hoàng] LOYALTY — NT-BH-020 bước 3 (đóng góp) -->

- **Thêm:** module `loyalty` nghe `bizcity.clock.daily` — lô điểm quá hạn còn điểm ghi dòng hết hạn (mỗi lô một lần).
- **Thêm:** `POST /api/v1/m/loyalty/opening` (quyền `catalog:write`) — nạp số dư điểm cũ từ website một lần theo khách: lô tích = tổng đã tích + dòng đổi = phần đã dùng (giữ đúng số dư và hạng); khách đã nạp bỏ qua; dòng sai trả lý do.
- **Thêm:** `GET /api/v1/m/loyalty/report` và màn **BH19 Điểm thành viên** (Phần riêng, chỉ xem, quyền `loyalty:read`): phát sinh trong kỳ theo cửa hàng × loại, số dư theo hạng, danh sách khách; hướng dẫn `docs/huong-dan/loyalty-diem.md`.
- **Thay đổi định khoản:** không — điểm không hạch toán lúc tích / hết hạn.

### Máy bán POS: đổi điểm lấy quà / voucher, dùng voucher (phiếu NT-BH-020 bước 2) <!-- [2026-11-16 09:00 AM Võ Hoàng] LOYALTY — NT-BH-020 bước 2 (đóng góp) -->

- **Thêm:** module `loyalty` (manifest 0.2.0) — bảng `vouchers` (migration module 0002), action đọc `loyalty.redeem.quote` (module `pos` gọi chéo), `GET /api/v1/m/loyalty/vouchers/:code`; khi nhận `pos.order.recorded`: trừ điểm đổi theo lô, phát voucher, đánh dấu voucher đã dùng.
- **Đổi:** module `pos` nhận đơn có `loyalty.redeem` (đổi điểm, cần khách) và mã voucher đổi điểm trong `promotionSelections` (một mã / đơn); quà đổi điểm (`giftKey lp:…`) là dòng quà 0đ; tiền giảm voucher chia vào dòng theo thành tiền; đơn trả máy có `loyalty` (điểm tích / đổi / còn, voucher phát) và `usedVouchers`. Khuyến mại kiểu plugin website (chọn dòng, hạ số quà) vẫn chặn.
- **Thay đổi định khoản:** không đổi luật — voucher là tiền giảm trên dòng chứng từ bán (doanh thu ghi sau giảm, như mọi khoản giảm dòng); quà đổi điểm là dòng quà 0đ (giá vốn hàng tặng).

### Không bật hộp "Từ chối đúng luật" vì số liệu phụ <!-- [2026-11-16 Nguyễn Văn Thủy] (đóng góp) -->

- **Sửa:** màn Quy trình Bán hàng gọi số liệu máy POS (đơn chờ QR, ca chưa đóng) và thanh Việc cần làm gọi việc mua hàng / cảnh báo / hàng đợi: tài khoản không có quyền nguồn đó thì bỏ qua im lặng, không bật hộp Mã tra cứu FORBIDDEN. Thêm `api.getQuiet` cho lời gọi phụ.

### Module mới `loyalty` — sổ điểm thành viên (phiếu NT-BH-020 bước 1) <!-- [2026-11-15 04:30 PM Võ Hoàng] LOYALTY — NT-BH-020 bước 1 (đóng góp) -->

- **Thêm:** module `modules/loyalty` (schema `mod_loyalty`): sổ điểm chỉ thêm theo lô có hạn; chính sách tích điểm do website đẩy sang `POST /api/v1/m/loyalty/program` (quyền `catalog:write`, giữ mọi phiên bản); tự tích khi đơn máy bán hoàn tất (nghe `pos.order.recorded`), tự hoàn khi trả hàng (nghe `pos.return.recorded`); máy bán đọc `GET /program?branch=`, `GET /customers/:id` (quyền mới `loyalty:read`).
- **Thay đổi định khoản:** không — điểm chỉ hạch toán lúc đổi (bước 2, trên chứng từ bán).
- **Nâng cấp cần làm:** chạy migration module `loyalty` và đồng bộ module (`module sync`); website (Cổng kế toán) đẩy chính sách từng cửa hàng; vé thu ngân cấp thêm `loyalty:read`.

### HT17 thẻ hướng dẫn: xuất / nhập JSON; menu Mua hàng; thuế % ở giá mua <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** HT17 Thẻ hướng dẫn có **Xuất JSON** (mọi thẻ, ảnh trong nội dung, nơi gắn màn / hộp thoại) và **Nhập JSON** — xem trước thẻ nào thêm mới / ghi đè / không đổi và nơi gắn nào đổi thẻ, bấm Nhập thì ghi đè. Khớp thẻ theo mã nguồn → nơi đang gắn → tiêu đề; thẻ không có trong tệp giữ nguyên. API `GET /api/v1/help/export`, `POST /api/v1/help/package/preview`, `POST /api/v1/help/package/import` (action `core.help.package-import`). Test `help-package.test.ts`.
- **Đổi:** menu Mua hàng thêm nhóm **Sổ kho, tồn kho** (MH24 Sổ kho theo mặt hàng, MH25 Tồn kho theo mặt hàng); **MH26 Tách / gộp mã con** chuyển sang Thiết lập › Cấu hình, bỏ khỏi menu và sơ đồ quy trình Mua hàng.
- **Đổi:** thêm mặt hàng theo bước: bước đã từng tới thì bấm qua lại tự do (quay lại xem rồi nhảy thẳng về bước đang làm, các bước giữa vẫn kiểm bắt buộc); bước chưa tới thì khoá.
- **Đổi:** nút Thiết lập (bánh răng) ở thanh trên: đang mở Thiết lập thì bấm lại để đóng thẻ đó, nút sáng lên khi đang mở.
- **Thêm:** thêm mặt hàng bước Khai báo giá mua hiện cột **Thuế %** (thuế suất chọn ở bước 1) cạnh giá chưa / gồm thuế.

### Bỏ màn MH27 ĐVT Thùng đặt hàng <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Bỏ:** màn **ĐVT Thùng đặt hàng (MH27)**, mục menu, ô trên luồng chi tiết Mua hàng; API `/api/v1/purchase/units/thung/*` (action `mua-hang.unit.thung-preview`, `-apply`, `-empty-rows-delete`). Mua theo thùng thì khai ĐVT Thùng ở Danh mục mặt hàng như mọi ĐVT khác. ĐVT Thùng và dòng giá NCC đã có giữ nguyên. Đường dẫn cũ `/mua-hang/dvt-thung` chuyển sang Danh mục mặt hàng.

### Mặt hàng: mã biến thể chỉ cần chữ đầu hoặc chữ cuối; giá mua chưa thuế / gồm thuế; ảnh dán link hoặc tải lên <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Sửa:** thêm mã biến thể — ô chữ đầu / chữ cuối đều không bắt buộc, chỉ cần một trong hai (trước đây ô chữ đầu trống bị báo "Mã hàng không được để trống").
- **Đổi:** hộp thoại thêm / sửa mặt hàng cao cố định (88% màn hình), các bước ít nội dung không bị chụm.
- **Đổi:** bước Khai báo giá mua có hai ô **Giá mua chưa thuế** và **Giá mua gồm thuế** (theo thuế suất của mặt hàng), nhập ô nào ô kia tự tính; lưu đúng kiểu đã nhập (`priceIncludesVat`). Ẩn cột Mã bên NCC khi thêm.
- **Thêm:** ô **Ảnh** (thêm và sửa): dán đường dẫn hoặc **Tải ảnh lên** (≤ 5 MB, lưu ở tệp đính kèm `danh-muc.product-image:<mã>`); nhận ra ảnh thì hiện xem trước. Cầu nối website tải ảnh nội bộ về uploads/tgs-erp-images khi kéo danh mục.

### Chứng từ: bỏ dải "Cảnh báo kiểm chuẩn" trên form <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** form chứng từ không còn dải "Cảnh báo kiểm chuẩn … chỉ thông tin, vẫn lưu được" (chiếm chỗ, không chặn). Kiểm chuẩn vẫn chạy, xem ở màn Kiểm chuẩn; cảnh báo khi khoá kỳ giữ nguyên.

### Chuyển kho: nháp → duyệt xuất; sửa sau duyệt bằng điều chỉnh (khoá nhận); hai đầu cần bên nhận xác nhận; phiếu điện tử <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** migration 0145 — `stock_transfer_docs.status` thêm `draft`; cột `adjust`, `adjustments`, `einvoice`. API `POST /api/v1/kho/transfers/:id/{ship,adjust,adjust-confirm,adjust-approve,adjust-cancel}`, `PUT /api/v1/kho/transfers/:id/einvoice`; lập phiếu có `mode: draft | ship` (mặc định ship như cũ).
- **Đổi:** phiếu đã duyệt xuất không sửa thẳng (409): **Lập điều chỉnh** (lý do bắt buộc) → đầu nhận **bị khoá nhận**, sổ giữ bản cũ → **Duyệt điều chỉnh** đảo đầu xuất cũ, ghi đầu xuất mới. Phiếu đã nhận: **đề nghị điều chỉnh hai đầu**, bên nhận **xác nhận** rồi mới duyệt (đảo và ghi lại cả hai đầu). Nhận lại phiếu đã nhận = **biên bản chênh lệch** (bắt buộc lý do). Phiếu XK-VCNB điện tử đã ghi số thì duyệt điều chỉnh phải ghi số phiếu thay thế / điều chỉnh. Lịch sử điều chỉnh / chênh lệch trên phiếu; nhật ký thao tác `stock_transfer.*`.
- **Đổi:** danh sách KHO01: cột Xuất từ / Nhập vào (chi nhánh · kho), trạng thái riêng **Đầu xuất** (Nháp / Đã duyệt xuất / Đang điều chỉnh / Đã huỷ / Trả lại tồn) và **Đầu nhận** (Chờ nhận / Khoá nhận / Chờ xác nhận điều chỉnh / Đã nhận / Nhận thiếu / Từ chối), cột Phiếu điện tử; Số dòng, trạng thái chung ẩn mặc định.
- **Đổi:** màn KHO01: nút Ghi nháp / Ghi và duyệt xuất; Lập điều chỉnh / Đề nghị điều chỉnh hai đầu / Bên nhận xác nhận / Duyệt điều chỉnh / Huỷ điều chỉnh / Biên bản chênh lệch / Ghi số phiếu điện tử; lọc trạng thái Nháp; nhận đủ hàng loạt bỏ qua phiếu đang điều chỉnh.
- **Sửa:** manifest phân hệ Mua hàng khai action điều chỉnh (`documents-adjust`, `documents-adjust-cancel`).

### Mua hàng: sửa phiếu đã ghi sổ bằng bản điều chỉnh; đơn đặt "Mở lại đơn"; tách trạng thái phiếu / sổ <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** `POST /api/v1/purchase/documents/:id/adjust` (bắt buộc `reason` ≥ 5 ký tự) và `/adjust-cancel`. Lập điều chỉnh: phiếu về nháp để sửa, **bút toán bản đã duyệt giữ nguyên trong sổ**; duyệt bản điều chỉnh = gửi phiên bản mới cùng chứng từ kế toán → đảo bút toán cũ (số âm) + ghi bút toán mới; chứng từ kế toán bản cũ có mà bản mới không còn thì huỷ (đảo). Huỷ điều chỉnh: phiếu về đúng bản đã duyệt, sổ không đổi. Lịch sử phiếu lưu từng lần điều chỉnh (lý do, người lập / duyệt, thay đổi); nhật ký mua hàng thêm sự kiện lập / huỷ điều chỉnh.
- **Đổi:** nút trên phiếu theo loại: đơn đặt (không ghi sổ) → "Mở lại đơn" (bắt buộc lý do; đơn đã có phiếu nhập thì không mở được); phiếu ghi sổ qua cổng chờ → "Lập điều chỉnh"; phiếu tiền → "Huỷ ghi sổ". Phiếu đang điều chỉnh không huỷ được (409) — huỷ điều chỉnh trước.
- **Đổi:** danh sách chứng từ mua: cột Phiếu (có "Đang điều chỉnh") và cột Sổ (Không ghi sổ / Chưa vào sổ / Chờ định khoản / Đã ghi sổ / Lỗi / Đã đảo); cột mặc định theo loại phiếu. ACC14 đổi tên **Chứng từ chờ vào sổ**, vào nhóm Tổng hợp.

### Mua hàng, Bán hàng: vào là mở Luồng chi tiết; menu Mua hàng đủ theo sơ đồ; tồn max rõ tác nhân <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Đổi:** `/nhom/mua-hang`, `/nhom/ban-hang` mở thẳng Luồng chi tiết; sơ đồ rút gọn là nút phụ (`?xem=rut-gon`). Sơ đồ rút gọn Mua hàng theo đúng các bước của luồng (tồn max → phân tích đặt hàng → đơn mua → nhận hàng → hoá đơn đầu vào → trả tiền; chuyển hàng xuống shop, trả lại / đổi, giảm giá / thưởng, công nợ đến hạn, giá vốn thực tế); bỏ ô chưa dùng (Hợp đồng mua hàng, Đơn đặt hàng / Giảm giá hàng bán ở Bán hàng).
- **Đổi:** Luồng chi tiết Mua hàng: bước 5 là Hoá đơn đầu vào & đối chiếu (MH22, đối chiếu đơn đặt MH21 treo dưới); thêm khai báo Tách / gộp mã con (MH26), ĐVT Thùng (MH27), Nhật ký mua hàng (MH10).
- **Đổi:** menu Mua hàng chia 5 nhóm theo sơ đồ (chứng từ; hoá đơn đầu vào; tồn max, đặt hàng; công nợ, thưởng, giá vốn; danh mục, cài đặt) — thêm lối vào đổi hàng, quà, chi phí mua hàng, trả tiền, ứng trước NCC và Cài đặt mua hàng; nhóm Phần riêng bỏ phần trùng.
- **Đổi:** tồn max ghi rõ hai cách: ① shop lập phiếu đăng ký (MH17) → kế toán mua hàng duyệt; ② kế toán mua hàng sửa thẳng ở bảng tồn max (MH16).

### Phiếu nghiệp vụ không chọn tài khoản <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Bỏ:** cột TK Kho / TK Công nợ / TK thuế và ô "Hiển thị tài khoản" trên phiếu nhập mua, trả NCC, đổi hàng; mục "Tài khoản riêng (cũ)" ở Cài đặt mua hàng (chỉ còn xem tài khoản đang dùng); trường `lines[].accounts` của chứng từ `purchase` / `purchase_return` (cổng bỏ qua nếu máy khách cũ còn gửi) và `accounts` của `PUT /api/v1/purchase/settings`.
- **Thêm:** khoá `payment_discount_income` (chiết khấu thanh toán được hưởng, phạm vi 515, migration 0144 chép theo tài khoản đang tự chọn). Mục đích NQUA / XQUA (quà không hoá đơn / xuất quà) chỉ tạo lần đầu — sửa tài khoản ở bảng mục đích xuất, phiếu quà sau không ghi đè. Mục đích gốc NQUA (71153 / 7118) và XQUA (64184) nạp sẵn khi mở màn Quy tắc hạch toán (đơn vị đã có mục đích cũng được nạp mã còn thiếu); nghiệp vụ Mua hàng hiện nhóm "Nhận quà không hoá đơn".
- **Thay đổi định khoản:** phiếu mua / trả NCC ghi TK kho theo loại kho → TK kho của quy tắc, công nợ và thuế theo Quy tắc hạch toán; không còn tài khoản ghi tay trên dòng. Chứng từ kế toán tự lập (phiếu thu, chi, phiếu kế toán, đề nghị chi, chứng từ công nợ) vẫn chọn tài khoản.

### Quy tắc hạch toán: một màn, năm nguồn tài khoản, mục đích xuất thay lý do <!-- [2026-11-15 Nguyễn Văn Thủy] (đóng góp) -->

- **Thêm:** màn **Quy tắc hạch toán (ACC41)** `/cau-hinh/quy-tac-hach-toan`: mỗi nghiệp vụ (bán, trả lại, mua, trả NCC, thu, chi, chuyển kho, xuất / nhập kho khác, chuyển tiền) hiện khung Nợ / Có cố định và tài khoản lấy từ đâu; đổi tài khoản của quy tắc chỉ trong phạm vi đầu số, chỉ tài khoản chi tiết; xem thử bút toán một phiếu (không lưu).
- **Thêm:** **Mục đích xuất** (bảng `stock_purposes`, migration 0140) — phiếu `stock_adjustment` gửi `purposeCode` (`HUY`, `DUNG-BH`, `TANG-KH`…) quyết tài khoản đối ứng; không gửi thì thừa / thiếu chờ xử lý. Nhận / xuất quà ở Mua hàng dùng mục đích `NQUA` / `XQUA`.
- **Thêm API:** `GET /api/v1/posting/scheme`, `PUT /api/v1/posting/scheme/accounts/:key`, `GET /api/v1/posting/purposes`, `PUT /api/v1/posting/purposes/:code`, `POST /api/v1/posting/scheme/preview` — tài liệu [docs/api/17](docs/api/17-quy-tac-hach-toan.md); chuẩn nghiệp vụ [docs/nghiep-vu/24](docs/nghiep-vu/24-quy-tac-hach-toan.md).
- **Thêm:** khoá `gift_cogs` (giá vốn hàng tặng kèm, phạm vi 632 / 641 / 642, mặc định như giá vốn).
- **Bỏ:** Tài khoản ngầm định theo loại chứng từ (133 dòng, bảng `account_default_types`), bảng quy tắc định khoản có điều kiện (`posting_rules`, `posting_businesses`), công tắc `bizcity.posting.use_reasons`, tài khoản trên lý do, tài khoản theo mặt hàng / nhóm hạch toán trong bộ định khoản, các màn Lý do – Tài khoản, Mặt hàng – Tài khoản, API `/api/v1/account-default-types`, `/api/v1/posting-rules`, `/api/v1/posting-flow`. Khoá không dùng: `cash`, `internal_payable_goods`, `internal_cogs`, `commission_*`.
- **Thay đổi định khoản:** lý do trên chứng từ không đổi tài khoản (chỉ là nhãn). `PUT /api/v1/posting/defaults` chặn tài khoản ngoài phạm vi / tổng hợp. Loại phiếu thu chi, phiếu kế toán dùng mẫu cố định trong code.

### Máy bán POS: chuyển dòng 0đ sang bill Z; phiếu trả mang cờ quà — phiếu NT-BH-019 bước 2 <!-- [2026-11-15 02:10 PM Võ Hoàng] POS-BILLZ — NT-BH-019 bước 2 (đóng góp) -->

- **Thêm:** `POST /api/v1/m/pos/orders/:id/lines/:lineId/move-to-z` (action `pos.order.move-to-z`, quyền `pos:sell`): chuyển một dòng 0đ của đơn đã hoàn tất sang bill Z (mã đơn + `Z`) — đơn phiên bản mới, bản sao website ghi lại (`zsale` / `zexport`). Dòng có tiền → `CONFLICT`; đơn chờ thanh toán / đã huỷ → `CONFLICT`; gọi lại khi dòng đã ở bill Z → trả đơn, không tăng phiên bản. Chứng từ bán và sổ không đổi (dòng 0đ).
- **Đổi:** phiếu trả (`sale_return`) mang `isGift` cho dòng quà (quà theo chương trình và dòng bill Z), như chứng từ bán.
- **Thay đổi định khoản:** giá vốn tháng của quà khách trả lại đảo theo luật hàng khuyến mãi (cùng tài khoản lúc tặng) thay vì luật hàng bán thường; áp cho phiếu trả lập sau khi cập nhật.

### Máy bán POS nhận bill Z (hàng 0đ không gửi thuế) — phiếu NT-BH-019 bước 1 <!-- [2026-11-15 11:20 AM Võ Hoàng] POS-BILLZ — NT-BH-019 bước 1 (đóng góp) -->

- **Đổi:** đơn máy bán có dòng 0đ của mã không gửi thuế (hàng Nội bộ, quà mã Z không theo chương trình) không còn bị chặn (`POS_NOT_SUPPORTED_YET`): dòng đó vào chứng từ bán dạng dòng quà 0đ (`isGift`), đơn trả máy tách các dòng đó sang `zBill` (mã đơn + `Z`, chỉ khi mọi dòng không gửi thuế cộng lại 0đ — cùng luật máy bán và POS cũ) để máy bán in bill Z riêng, hoá đơn điện tử bỏ dòng, bản sao website ghi phiếu `zsale` / `zexport`. Trả hàng và màn quản trị đơn đọc cả dòng bill Z.
- **Không đổi:** khách mới tại quầy vẫn đi kèm đơn (cửa nạp tự thêm đối tượng theo `partner` của chứng từ bán); dòng không gửi thuế mà thu tiền vẫn bán như dòng thường.
- **Thay đổi định khoản:** không — dòng 0đ không sinh doanh thu / thuế; giá vốn tháng ghi theo luật hàng khuyến mãi đang có (lý do / chính sách hạch toán do kế toán đặt).

### Kế toán xem được các màn quản trị máy bán (quyền `pos:report`) <!-- [2026-11-15 12:30 PM Võ Hoàng] NGHIEM-THU — anh Hoàng đồng ý 15/11 (đóng góp) -->

- **Đổi:** quyền *Xem quản trị bán lẻ máy POS* (`pos:report`, chỉ đọc) mặc định cấp cho kế toán trưởng, kế toán, người xem (trước chỉ chủ đơn vị) — thấy Đơn bán, Phiếu trả, Sổ ca, Tổng quan, Cài đặt bán hàng (BH13–BH17). Thu ngân vẫn không có.
- **Thay đổi định khoản:** không.

### Một màn Chương trình khuyến mại: gộp Chương trình bán (BH12) vào Khuyến mại (BH18) (phiếu NT-BH-018) <!-- [2026-11-15 10:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-018 (đóng góp) -->

- **Đổi:** màn BH18 thành **Chương trình khuyến mại** (module `pos`): thẻ *Khuyến mại* (6 loại), *Có hạn mức* (tặng hàng / giảm giá trên một mặt hàng, hạn mức từng cửa hàng — trước là BH12), *Báo cáo hạn mức*; **+ Thêm** có 8 loại; **Thử tính** chung mọi chương trình.
- **Đổi:** menu Bán hàng → Chính sách bán, Phần riêng, ô *Giá & chính sách* ở Luồng chi tiết mở BH18; bỏ mục *Chương trình bán*. Đường cũ `/ban-hang/chuong-trinh` chuyển sang thẻ *Có hạn mức*.
- **Không đổi:** API `/api/v1/sale-programs`, dữ liệu, khuôn `sale.program.*@1`, tự trừ / trả hạn mức khi ghi sổ / huỷ.
- **Thay đổi định khoản:** không.

### Phiếu bán nhập tay: khuyến mại cùng bộ tính máy bán (NT-BH-015 §5 dòng 4) <!-- [2026-11-14 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 §5 dòng 4: khuyến mại trên phiếu bán nhập tay (đóng góp) -->

- **Thêm:** khối **Khuyến mại** ở phiếu bán (BH10): *Áp khuyến mại* gọi `POST /api/v1/policies/evaluate` (chương trình BH12 + khuyến mại BH18 đang chạy ở cửa hàng), ô mã giảm giá, bỏ chọn từng chương trình, nhắc áp lại khi đổi giỏ.
- **Đổi:** module `phieu-ban` nhận `lines[].policyRef` + `policyRefs` (kiểm căn cứ như máy bán), nộp sổ kèm căn cứ; tiền giảm gồm thuế quy về chiết khấu trước thuế.
- **Thay đổi định khoản:** không.

### Phiếu bán nhập tay: giá theo cửa hàng, cảnh báo tồn; ghi kết quả chạy thật về website (NT-BH-015 bước 2, NT-BH-017) <!-- [2026-11-14 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 bước 2 (đóng góp) -->

- **Thêm:** `GET /api/v1/m/phieu-ban/quote` — giá theo bảng giá cửa hàng (như máy bán) và tồn theo sổ của kho.
- **Đổi:** form phiếu bán / trả (BH10, BH11) điền đơn giá theo cửa hàng; dòng bán vượt tồn sổ hiện "tồn sổ còn X" (không chặn).
- **Nâng cấp cần làm:** đơn vị đã kết nối app `tgs-wp` đồng ý phạm vi sự kiện mới (Tiện ích → Ứng dụng) để phiếu kế toán lập về website.
- **Thay đổi định khoản:** không.

### Màn Khuyến mại BH18 — khai báo, thử tính, sửa, ngừng 6 loại khuyến mại (phiếu NT-BH-016, chữ chốt nghiep-vu/22) <!-- [2026-11-14 01:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-016 đợt 4a (đóng góp) -->

- **Thêm:** màn **Khuyến mại** (`/app/pos/khuyen-mai`, module `pos`):
  - danh sách khuyến mại `sale.promo.*` (trạng thái sắp chạy / đang chạy / đã hết / đã ngừng, số chứng từ đã áp);
  - form 6 loại: bậc, tổng đơn / mã giảm giá, quà theo tổng đơn, combo, món rẻ nhất, mua X tặng Y — kèm điều kiện thứ / giờ / sinh nhật / hạng, ưu tiên, áp riêng, trần NĐ81;
  - **Sửa** = bản mới từ ngày chọn; **Ngừng** từ ngày; **Thử tính** trên giỏ hàng.
  - Chỉ gọi API chính sách có sẵn của Core.
- **Đổi:** menu Bán hàng → Chính sách bán: *Khuyến mại* hết mờ; ô Khuyến mại ở Luồng chi tiết mở BH18.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- **Phủ kín bộ định danh** (0138): 19 bảng cũ có cột chi nhánh / kho / đối tượng thêm `branch_uid` cn_ / `warehouse_uid` kho_ / `partner_uid` dt_ (bút toán, số dư ngày, sự việc kế toán, hoá đơn thuế, công nợ, tài sản, phân bổ, kế hoạch tiền, định mức, lô hàng, tồn kho, kiểm kê, khoá kỳ, đề nghị thanh toán, chứng từ tham chiếu, số dư dài hạn, kho). Ba trigger dùng chung điền khi ghi / đổi chi nhánh, kho, đối tượng; dữ liệu cũ điền trong migration (bút toán tạm mở khoá chỉ-ghi-thêm lúc điền). Test canh cửa: danh sách nợ cũ rỗng.
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Bút toán gộp theo tài khoản mang đủ bộ định danh như dòng sổ (0136): `branch_uid` cn_, `partner_uid` dt_, `warehouse_uid` kho_ + mã kho, `department_uid` pb_, `tax_id` MST tại ngày; khác kho / phòng ban / MST thì tách dòng gộp (sổ gộp lọc, cộng được theo MST, theo kho). Test canh cửa `dinh-danh-canh-cua`: bảng có cột chi nhánh / kho / đối tượng phải có cn_ / kho_ / dt_; 19 bảng cũ còn thiếu ghi thành nợ cũ, danh sách chỉ được ngắn đi.
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Sổ chế độ Cộng gộp: dòng gộp chỉ một mã hàng thì hiện Mã / Tên hàng, nhiều mã thì cột Mã hàng ghi *n mã hàng* (0135: bảng gộp thêm sku_count, product_sku, product_name, item_id). Thanh tóm tắt tham số báo cáo hiện thêm các ô tích đang bật (vd *Cộng gộp các bút toán giống nhau*).
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- **Bút toán gộp theo tài khoản** (0134, lớp trung gian giữa sổ chi tiết và sổ sách): sổ vẫn lưu từng dòng mã hàng; bảng `ledger_entry_accounts` giữ sẵn mỗi bút toán × TK × TK đối ứng × đối tượng × bên một dòng, trigger trên `ledger_lines` cập nhật khi ghi sổ, khi điền giá vốn tháng và khi dọn dữ liệu (dựng lại theo bút toán, dữ liệu cũ dựng trong migration). Nhật ký chung (ACC89) và Sổ chi tiết TK / Sổ cái / sổ quỹ / sổ công nợ chế độ *Cộng gộp các bút toán giống nhau* đọc bảng này (Nhật ký chung gộp + phân trang trong CSDL), không quét dòng mã hàng; cột **Số dòng** (số dòng mã hàng đã gộp), bấm dòng mở bút toán xem từng mã. Mặc định: ACC89, ACC88 gộp; ACC12 từng dòng; máy nhớ lựa chọn. Tổng khớp sổ chi tiết (test but-toan-gop).
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- **TK kho theo loại kho**: mọi bút toán có hàng vào / ra kho (nhập mua, trả NCC, giá vốn bán và giá vốn tháng, khách trả, chuyển kho từng đầu, nhập / xuất khác, kiểm kê) ghi vào TK kho của loại kho của kho trên dòng (dòng không ghi kho = kho mặc định chi nhánh), ưu tiên hơn Tài khoản ngầm định và bảng quy tắc định khoản. Loại kho khai TK tổng hợp (156) hoặc trống → như cũ; cột TK kho ở DM18 báo đỏ TK tổng hợp; khai mới / đổi TK kho phải là TK chi tiết (ô chọn tài khoản). KHO07 và bảng kiểm sổ kho ↔ sổ cái tính thêm TK kho của các loại.
  - **Thay đổi định khoản**: chứng từ ghi từ nay ở kho thuộc loại có TK chi tiết sẽ vào TK đó; chứng từ đã ghi giữ nguyên.
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Loại kho (DM18) gọn lại: bỏ cột Được bán / Thuộc sở hữu / Theo dõi hạn dùng / Theo dõi; nút **Xoá** chuyển vào **Thùng rác** (0133, vẫn lưu trong CSDL; khôi phục / xoá vĩnh viễn ở thùng rác, xoá vĩnh viễn cần quyền quản trị). Thẻ Nghiệp vụ hiện bằng chữ (Tự chọn · Dùng được thêm), sửa trong hộp thoại tích chọn. Ô Loại kho ở form kho có nút + thêm nhanh; đổi loại nút mà Thuộc không hợp thì tự chuyển sang nút cùng mã hợp loại.
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Báo cáo **xem theo nhóm mẹ – chi nhánh** (không nút bấm, hai cấp như sổ sách: đơn vị mẹ → chi nhánh thụt vào → dòng *Cộng nhóm*): MH01, ACC38 tổng hợp công nợ (số dư bù trừ cả nhóm), ACC40 chi tiết công nợ (khối theo nhóm, cột *Đơn vị*; chọn đơn vị mẹ lấy cả chi nhánh), BH02 thẻ Theo khách hàng. API `GET /api/v1/partners/families`.
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Cha – con đợt 2: chính sách mua khai ở đơn vị mẹ có ô *Áp cho cả đơn vị con* (chính sách riêng của đơn vị con cùng loại được ưu tiên); hạn mức khai ở mẹ thì cả nhóm dùng chung (kiểm khi lập phiếu, MH01 hiện "chung nhóm").
  MH01 có cột *Thuộc đơn vị cha* và ô *Xem theo nhóm mẹ – chi nhánh*; nhập Excel đối tượng có cột *Mã đơn vị cha* (để trống mã thì cấp mã cha-00x).

### Phiếu bán / trả hàng nhập tay vào sổ thật — module `phieu-ban` (phiếu NT-BH-015 bước 1, chữ chốt nghiep-vu/21) <!-- [2026-11-13 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 bước 1 (đóng góp) -->

- **Thêm:** module `phieu-ban` — phiếu bán (BH10) / hàng bán trả lại (BH11) nhập tay lưu ở máy chủ (`/api/v1/m/phieu-ban/docs`):
  - nháp → duyệt nộp `sale` / `sale_return` qua cửa nạp → bỏ duyệt đảo bút toán, duyệt lại phiên bản mới;
  - số `BH` / `TL` + năm tháng + 6 số theo cửa hàng, chặn trùng;
  - tiền / thuế tính lại ở máy chủ;
  - trả hàng nối phiếu gốc, không trả quá số đã bán.
- **Đổi:** BH10 / BH11 thôi chạy dữ liệu giả (`lib/tradeDocs.ts` trỏ API module). Phiếu thử cũ trên trình duyệt không chuyển sang sổ — màn báo một lần. `docs/api/13`: phiếu bán / trả đã có API thật; loại còn lại viết thành module (ADR-0024).
- **Thay đổi định khoản:** có — phiếu nhập tay đã duyệt sinh bút toán bán / trả như chứng từ bán hiện có (cùng luật định khoản, không số tài khoản trong module).
- **Nâng cấp cần làm:** `npm install` (module mới trong workspace); chạy migration module `phieu-ban`. Chưa có (bước 2): giá theo cửa hàng, khuyến mại, cảnh báo tồn trên màn.

### Cài đặt bán hàng một màn; phiếu kế toán chênh lệch két khi chốt ca (phiếu NT-BH-014, chữ chốt nghiep-vu/20) <!-- [2026-11-13 10:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-014 đợt 3 Bán hàng (đóng góp) -->

- **Thêm:** chốt ca máy POS có chênh lệch két → module `pos` nộp một phiếu kế toán `manual_journal` theo lý do `POS-THIEU-KET` (mặc định Nợ 1381 / Có 1111) hoặc `POS-THUA-KET` (Nợ 1111 / Có 3381), đối tượng chi nhánh `CN-<mã>`, khoá `pos:shift:<ca>:cash-diff`. Core từ chối phiếu (chưa khai lý do…) không làm hỏng chốt ca: biên bản ghi "chưa lập", kế toán bấm **Lập lại phiếu kế toán** ở Sổ ca (`POST /api/v1/m/pos/admin/shifts/:id/journal`, quyền `documents:write`).
- **Thêm:** khoá `bizcity.pos.cash_diff_journal` (mặc định bật), `bizcity.pos.cash_short_reason`, `bizcity.pos.cash_over_reason`; manifest `pos` nộp thêm `manual_journal`.
- **Đổi:** BH17 *Cài đặt bán hàng* gom 4 khối — máy bán tại quầy; ghi sổ phiếu bán / trả (ghi ngay / chờ duyệt); chênh lệch két (tài khoản sửa tại chỗ, tạo lý do khi Ghi); tài khoản hạch toán bán hàng (chỉ đọc ACC41). Sổ ca BH15 thêm cột *Phiếu kế toán*. Bỏ mục mờ "Định khoản bán hàng" ở menu; ô cùng tên ở Luồng chi tiết mở BH17.
- **Thay đổi định khoản:** có — ca lệch két sinh bút toán 1381 / 1111 hoặc 1111 / 3381 (từ lúc cập nhật; ca đã chốt không lập bù trừ khi bấm Lập lại phiếu). Phiếu theo chế độ ghi sổ của loại "phiếu kế toán" (mặc định chờ duyệt ở ACC14).
- **Nâng cấp cần làm:** kế toán mở BH17 kiểm tài khoản thiếu / thừa rồi bấm **Ghi** để tạo hai lý do (chưa tạo thì phiếu "chưa lập").
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Nhà cung cấp / khách hàng **cha – con** (0132): định danh bất biến `dt_…` cho mọi đối tượng, lưu cả vào sổ cái (`ledger_lines.partner_uid`) và chứng từ mua (`purchase_documents.partner_uid`) — ghi theo đơn vị nhỏ nhất, báo cáo gom lên cha.
  Ô *Thuộc đơn vị cha*, nút *+ Thêm đơn vị con* (mã tự cấp mã cha-001, MST chi nhánh lấy đúng đuôi), gợi ý gắn cha khi gõ MST chi nhánh, xem *Cây cha – con*, mục *Đơn vị con* + *Lịch sử thay đổi* trong hồ sơ, nút Quay lại khi đi sâu;
  chặn tự trỏ / vòng lặp / chuyển đơn vị con theo mã sang cha khác; trong một nhóm dùng chung MST được. Ô chọn đối tượng trên phiếu hiện "thuộc …".
- Chính sách thưởng (MH04) có *Các bên*: ký với, tính doanh số trên đơn vị ký hoặc **cả nhóm**, bên trả thưởng, chi nhánh mình nhận; MH06 cộng doanh số cả nhóm, hiện doanh số từng đơn vị giao hàng, lập phiếu thưởng đúng bên trả + chi nhánh nhận.
<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Menu điện thoại / màn hẹp (nút ☰) dùng đúng bố trí menu trái của máy tính: Hay dùng, nhóm Tiền mặt … Phần riêng, mục con theo tiêu đề, Báo cáo — không còn bộ phân hệ cũ (Kế toán, Quỹ, Nghiệp vụ mua hàng…).

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- **Cơ cấu tổ chức một màn (DM16)**: công ty, cơ cấu các cấp, cửa hàng, kho, phòng ban chung khai ở một bảng cây + một hộp thoại chọn loại
  (ô riêng theo loại, ô Thuộc chỉ cho nút cha hợp lệ). Được nhiều công ty cha (migration 0131: bỏ ràng buộc một gốc, cột `org_units.kind`).
  Phòng ban riêng của cửa hàng là một ô của cửa hàng, không thành dòng. Kiểu xem Sơ đồ, bấm khối mở hộp thoại.
  Lịch sử thay đổi từng nút (`GET /api/v1/co-cau/history`, đọc nhật ký bằng chứng; phòng ban ghi đủ trước / sau).
  Menu bỏ Chi nhánh (DM02), Danh mục kho (DM12), Bộ phận (ACC26) — đường dẫn cũ vẫn mở được.
  Xem kiểu Excel theo loại (Cơ cấu / Cửa hàng / Kho / Phòng ban / Tất cả: lọc từng cột, sắp xếp, xuất); Xuất / Nhập Excel cùng mẫu 4 sheet
  (xem trước thêm / sửa / lỗi, chỉ ghi dòng đổi). Bấm một dòng ở cây là mở / đóng nhánh; hộp thoại có nút Quay lại khi đi sâu.
  Bấm một nút (bảng hoặc sơ đồ) thấy ngay **Bên trong**: danh sách cơ cấu / cửa hàng / kho theo loại, bấm đúp đi tiếp, nút Thêm vào đây.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Chi nhánh: lỗi lấy danh sách website của hệ thống bán hàng hiện bằng dấu ! nhỏ (rê chuột xem chi tiết) thay dòng chữ đỏ.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
### Định danh bất biến phòng ban trên sổ
- Mỗi mục chiều phân tích có định danh bất biến (phòng ban pb_…, mục khác dm_…), không sửa được. Dòng sổ cái lưu thêm department_uid (lấy theo mã phòng ban lúc ghi), như branch_uid / warehouse_uid; dòng cũ đã điền. Đổi tên / mã / ngừng phòng ban sau này sổ vẫn bám đúng. Migration 0130.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
### Giao diện gọn
- Giải thích của ô nhập (hint / tip) thành dấu ? nhỏ cạnh nhãn, rê chuột mới hiện (thay dòng chữ xám dưới ô). Kho mặc định: giải thích vào dấu ?.
- Menu xổ trái chừa chỗ thanh cửa sổ dưới đáy, dài thì cuộn (mục Bảng giá không còn bị che).
- Chi nhánh: đổi Thuộc cơ cấu thì hiện ô "Cơ cấu mới áp dụng từ ngày" (phiên bản theo ngày, trước chỉ ngầm lấy hôm nay).

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
### Phòng ban theo chi nhánh / shop
- Mỗi chi nhánh, cửa hàng một phòng ban riêng trên sơ đồ phòng ban (BH + số mã shop, dùng lại mã cũ BH00001… nên sổ cũ khớp): shop dưới Cửa hàng (CN-CH), chi nhánh dưới Giám đốc chi nhánh. Chi nhánh mới tự sinh phòng ban (trigger). Migration 0129.
- Danh mục chi nhánh có lại cột / ô Phòng ban (ánh xạ); Danh mục phòng ban có cột Chi nhánh (ánh xạ ngược). Quay về dữ liệu gốc giữ phòng ban riêng.
- Chứng từ ghi vào tài khoản theo dõi phòng ban mà chi nhánh chưa ánh xạ phòng ban → báo lỗi, nhắc vào Danh mục chi nhánh gắn. Sơ đồ Danh mục: Phòng ban chuyển lên bước Cơ cấu tổ chức.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
### Loại kho (DM18)
- Danh mục Loại kho: 12 loại gốc (KHH, KKM, KHG, KTL, KCL, KLO, KHHAN, KHHSD, KDC, KNB, KCB, KCC), thêm được loại mới; công tắc Được bán / Thuộc sở hữu / Theo dõi hạn dùng, đầu số TK kho. Luật: không sở hữu thì không bán; ngừng loại khi còn kho thì chặn.
- Nghiệp vụ dùng loại kho theo thứ tự ưu tiên (nhập mua, trả NCC, quà, bán, khách trả, gửi bán, chuyển kho, nhập/xuất khác): ô chọn kho chỉ hiện kho đúng loại và tự chọn loại đứng đầu; máy chủ chặn phiếu mua dùng kho sai loại.
- Danh mục kho: ô Loại kho thay ô Kho khuyến mại (kho khuyến mại cũ thành KKM); nút Tạo nhanh bộ kho cho chi nhánh. Sơ đồ Danh mục thêm bước Loại kho. Migration 0128.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Tài khoản trên dòng chứng từ: dòng chứng từ của lõi nhận `accounts` (TK kho / TK công nợ / TK thuế), bộ hạch toán nhập mua / trả NCC dùng nếu có, không thì theo tài khoản ngầm định. Phiếu nhập mua / trả NCC / đổi hàng có cột TK Kho, TK Công nợ, TK thuế — điền sẵn theo Tài khoản ngầm định của loại, bấm chỉ xổ tài khoản trong lọc, công tắc Hiển thị tài khoản; máy chủ chặn duyệt nếu tài khoản ngoài lọc hoặc là tài khoản tổng hợp.
- Tài khoản ngầm định: ô Lọc tài khoản chọn bằng ô tích trên toàn bộ hệ thống tài khoản (tìm theo số / tên; tích tài khoản tổng hợp là gồm mọi tài khoản con), không phải gõ "a; b; c".
- Bộ phận thành cây theo sơ đồ phòng ban (0127): công ty (Giám đốc điều hành → BP Tài chính kế toán / Kế hoạch kinh doanh / Truyền thông / Hành chính pháp chế → phòng → tổ) và chi nhánh (mã CN-…: Kế toán + Logistic, Marketing, Kinh doanh + Cửa hàng + Mua hàng, HCNS). Chi nhánh / cửa hàng gắn Cửa hàng (CN-CH) thay Bán hàng (BH); BH, MH, MKT, VP, IT, KHO ngừng dùng. Màn danh mục có cha – con hiện dạng cây (tên thụt theo cấp).
- Bộ phận = phòng ban chức năng (Ban giám đốc, Kinh doanh, Bán hàng, Mua hàng, Marketing, Văn phòng, Kế toán, HCNS, Công nghệ, Kho vận). Bỏ bộ phận theo từng cửa hàng: chi nhánh gắn BH (0123), bộ phận BH<mã shop> ngừng dùng; chi nhánh chưa có bộ phận và chi nhánh mới → BH (0125). Cửa hàng / kho trả lời "ở đâu", bộ phận trả lời "phòng nào", 641 / 642 trả lời bán hàng hay quản lý.
- Quay về dữ liệu gốc cho Nhóm hàng + mặt hàng (nút ở DM10, DM11): xoá vĩnh viễn nhóm hàng, mặt hàng chưa phát sinh (kèm ĐVT, giá, khai báo NCC), giữ mặt hàng đã có trên sổ / phiếu kho / chứng từ mua / hoá đơn cùng nhóm của chúng, nạp bộ mẫu 2 cây nhóm (Sữa bột → Vinamilk, Bỉm tã → Merries) và 8 mặt hàng theo quy định mã 9 số. Hàm bizcity_reset_catalog_sample (0124), chạy lại được; không chạy trong "Quay về toàn bộ". Thêm chỉ mục cho khoá ngoại trỏ về items còn thiếu.
- Trang Quy trình phân hệ Danh mục: sơ đồ khai báo theo thứ tự (cơ cấu → chi nhánh → kho → nhóm hàng → mặt hàng → đối tượng → cấu hình hạch toán → phân quyền (đang phát triển) → báo cáo tổng hợp), báo cáo nhiều chi nhánh bên phải; "Luồng chi tiết" có khai báo kèm và số bản ghi. Hướng dẫn danh-muc-quy-trinh.
- Gọn màn Chi nhánh: bỏ ô Fax, Bộ phận, Mã tham chiếu nguồn; Mô tả → Tên chi nhánh; C1/C2/C3 → một cột Thuộc cơ cấu. Màn Kho: bỏ ô Tài khoản kho (không dùng khi hạch toán); MST chỉ xem (theo chi nhánh / cơ cấu), ô sửa chỉ khi kho đã có MST riêng; bảng phiên bản MST chỉ hiện khi đã đổi.
- Tài khoản ngầm định (ACC41) làm lại theo LOẠI chứng từ (0126): 133 loại (bán, mua, kho, tiền mặt, tiền gửi, tổng hợp, tài sản), mỗi loại có các cột tài khoản với danh sách lọc theo đầu số + tài khoản mặc định; mặc định phải là tài khoản chi tiết trong lọc. Cột chứng từ tự hạch toán dùng (phải thu, doanh thu, kho, giá vốn, phải trả, thuế…) đồng bộ khoá hạch toán — một nơi khai. Bỏ các loại Séc; "Ủy nhiệm chi" gọi là Chuyển khoản. Nút Quay về dữ liệu gốc.
- Phiếu thu / chi, thu / chi tiền gửi: ô Loại lấy từ Tài khoản ngầm định (kế toán sửa được), ô tài khoản của dòng chỉ chọn trong lọc của loại; nút Cột → ẩn / hiện TK Nợ / TK Có (vẫn ghi theo loại).
- Bỏ hẳn màn Lý do – Tài khoản (ACC18) và Mặt hàng – Tài khoản (ACC17) khỏi menu; đường dẫn cũ về Tài khoản ngầm định. Mua hàng lấy tài khoản theo Tài khoản ngầm định; MH12 chỉ hiện "đang dùng" (tài khoản riêng cũ còn thì vẫn hiện để xoá).
- MH12: công tắc "Không cho nhập vượt số lượng đơn đặt" (bật = chặn duyệt phiếu nhập nhận thừa / mã ngoài đơn; mặc định chỉ cảnh báo). Tài liệu đối chiếu yêu cầu mua hàng docs/nghiep-vu/19.
- Chứng từ nghiệp vụ khác: ô Loại (nhóm Tổng hợp / Tài sản – công cụ của Tài khoản ngầm định) — chọn loại điền sẵn TK dòng chính (Nợ) và đối ứng (Có), ô tài khoản chỉ chọn trong lọc; để "(Tự khai)" như cũ.
- Chi nhánh: bỏ ô Đơn vị hạch toán (chưa chi nhánh nào dùng, dữ liệu cũ giữ). Dữ liệu gốc: ẩn các bộ chạy ngầm (lý do, nhóm hạch toán, khoá ngầm định cũ) — khai ở Tài khoản ngầm định.
- Màn Bộ phận (và các danh mục cùng khuôn): mặc định chỉ hiện mục đang dùng, tích "Hiện cả mục đã ẩn" khi cần.
- Nhập Excel chi nhánh, cửa hàng (mã, tên, thuộc cơ cấu, MST, thông tin in, theo dõi) ở màn Chi nhánh và trang Nhập Excel. Nhập / xuất cơ cấu tổ chức kèm cột MST (kiểm MST ngay khi chọn tệp); mẫu nhập kho bỏ cột Tài khoản kho.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Sửa guard sổ cái (0122): bản trong 0121 lỡ mở lại lối điền giá vốn bằng cờ phiên mà 0091 đã khoá; nay giá vốn chỉ điền qua hàm như 0091, vẫn giữ ngoại lệ điền kho / MST còn trống.
- Chú thích trigger và bảng mới (0113–0121, stock_counts) trong trang cấu trúc dữ liệu; test cập nhật theo luật mã / nhóm hàng / bỏ nhóm hạch toán.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Sửa nhập Excel mặt hàng: dòng trùng mã trong cùng tệp lại không bị bắt (lỗi từ đợt luật mã mới).
- Gỡ tiếp nút xoá dữ liệu đã lưu: thẻ tài sản, dòng kế hoạch, danh sách rủi ro hoá đơn; khoá sổ: Xóa → Huỷ kết chuyển. Gợi ý mã không gửi thuế chỉ sang Mã biến thể; trang CSDL mua hàng ghi luật mã mới.
- Cập nhật test theo luật mã / nhóm hàng mới (catalog-import, xuong-ca-dinh-danh, product-accounts, mua-hang-duong-thue, mua-hang-loi-30-10).

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Mọi dòng sổ cái / phiếu kho ghi đơn vị nhỏ nhất: định danh bất biến chi nhánh cn_…, kho kho_… (+ mã kho chụp), MST tại ngày chứng từ (0121). Không chọn kho = kho mặc định của chi nhánh. MST đặt ở kho / chi nhánh / nút cơ cấu (thường ở tỉnh), cấp gần nhất thắng; phiên bản theo ngày hiệu lực (tax_id_versions) và phiên bản cơ cấu (org_link_versions) — đổi MST tỉnh hoặc chuyển shop sang tỉnh khác: dòng cũ giữ MST cũ, chứng từ nhập lùi ngày lấy MST đúng ngày. Định danh nút cơ cấu cc_…. Màn Kho / Cơ cấu tổ chức: ô MST kê khai + ngày áp dụng, bảng phiên bản MST. Hàm bizcity_fill_missing_wh_tax() điền dòng cũ theo lô.
- Luật mã hàng (mã chính / biến thể) chỉ áp cho mặt hàng có nhóm hàng; đường đồng bộ không có nhóm giữ mã nguồn.

<!-- [2026-11-13 Nguyễn Văn Thủy] (đóng góp) -->
- Bỏ mọi nút Xoá dữ liệu đã lưu trên giao diện: cơ cấu tổ chức, chứng từ (danh sách / hộp thoại), phiếu hàng, bộ tham số, thẻ hướng dẫn, khai báo ngầm định, mẫu phiếu, chính sách mua, giá NCC, ánh xạ hoá đơn NCC, báo cáo tài chính, tờ khai thuế, tệp đính kèm mua hàng, sự kiện tài sản, dòng giá NCC đã lưu. Giữ nút bỏ dòng nháp chưa ghi. "Xoá" ở danh sách định khoản đổi tên đúng việc: Bỏ định khoản; Trợ lý: Làm mới.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
- Đổi tên màn: DM10 "Quản lý mặt hàng", DM11 "Danh mục nhóm hàng", nhóm menu "Mặt hàng".
- Mặt hàng: tối đa 10 đơn vị tính (đếm x/10, đủ thì ẩn nút thêm, vượt báo đỏ, máy chủ chặn); tên hàng tối đa 50 ký tự (bộ đếm, báo đỏ; thêm mới / đổi tên, cả Excel và máy chủ); cột Người sửa / Lúc sửa (products.updated_by, 0120).
- Nhóm hàng: bỏ chuyển nhóm (nút Đổi…), máy chủ chặn đổi nhóm cha.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
- Nhóm hàng DM11: bấm cả dòng để mở / thu; cột STT, Ghi chú (0119); nút Cột ẩn / hiện Tên nhóm hàng, Ghi chú, Người tạo, Người sửa; nhóm cấp 3 có nút + Mặt hàng (mở form thêm mặt hàng, nhóm điền sẵn, mã tự sinh); mã nhóm hàng không trùng nhóm khác (màn hình, Excel, máy chủ); thêm mới điền sẵn tên gợi ý kèm số ngẫu nhiên; nhóm cũ chưa có mã ngắn điền sẵn gợi ý, nhập mã lần đầu được kể cả đã có mặt hàng; ô không sửa được hiện dạng chữ nền xám; cột nút luôn ở mép phải.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
- Nhóm hàng DM11: một bảng cây (nút Sửa / Nhóm con / Lịch sử trên từng dòng, tìm, lọc cấp, kẻ ô); ba ô Mã nhóm hàng / Mã ngắn / Tên nhóm hàng (0118, tên đầy đủ tự ghép); Số mặt hàng cộng cả nhánh; nhóm đã có mặt hàng (kể cả nhóm con) khoá mã ngắn và chuyển nhóm (màn hình + máy chủ); nhập Excel theo cột Nhóm cha (đường dẫn) / Mã nhóm hàng / Mã ngắn / Tên nhóm hàng / Đang dùng, không cần mã nội bộ.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
- Nhóm hàng (DM11) tối giản: một ô Mã nhóm hàng (ghép vào mã hàng; cấp 1 = 2 chữ số không bắt đầu bằng 0, cấp 2 = 3 ký tự, cấp 3 = 1 ký tự, gợi ý luôn hiện, sai báo đỏ, máy chủ chặn), mã nội bộ tự cấp; bỏ Xoá, Đầu mã hàng, Điền mã ngắn; thêm Người tạo / Lúc tạo / Người sửa / Lúc sửa và thẻ Lịch sử (0116). Người tạo ghi họ tên thay cho mã người dùng (0117).

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
- Thuế suất GTGT ở mặt hàng lấy từ danh mục Biểu thuế (thuế đầu ra), 5 mã chuẩn xếp đầu, báo khi Biểu thuế thiếu mã chuẩn; nút + thêm loại thuế ngay tại chỗ.
- Nhập Excel mặt hàng theo quy tắc mới: mã chính không chữ đầu / cuối, nhóm cấp 3 bắt buộc khi thêm mới; mã biến thể cần mã cha (đã có hoặc trong tệp, ghi mã cha trước), tối đa 2 chữ, nhóm theo mã cha; cột Thuế suất GTGT (%) kiểm theo Biểu thuế; cột Trạng thái; bỏ cột Ngành / Nhãn / Nhóm hạch toán / Mã VAT / Ghi chú khỏi tệp mẫu.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
- Thêm mặt hàng: chọn Mã mới hoặc Mã biến thể. Mã mới không được có chữ ở đầu / cuối; mã biến thể chọn mã cha (chỉ mã chính), phần mã cha khoá cứng, chỉ thêm chữ ở đầu / cuối, tổng tối đa 2 chữ (mặc định Z), tên điền sẵn theo tên mã cha, nhóm hàng theo mã cha không đổi được. Số thứ tự mã tự sinh chỉ chạy theo mã chính. Chọn nhóm chưa tới cấp 3 báo đỏ ngay (migration 0115).

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
- Thêm mặt hàng: bước 1 bắt buộc chọn nhóm hàng cấp 3 (cây chọn ngay trong hộp thoại), bước "Khai báo giá mua" trước bước Bán hàng; giá mua ghi cùng mặt hàng.
- Danh sách mặt hàng: nút lọc "Thêm hôm nay", cột Người tạo và Lúc tạo để truy vết (cột `products.created_by`, migration 0114).

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Thêm mặt hàng theo từng bước
- **Thêm mặt hàng** thành 5 bước có thanh tiến trình: 1 Thông tin chung (bắt buộc nhóm hàng, mã, tên, thuế suất) → 2 Đơn vị tính (bắt buộc ĐVT nhỏ nhất) → 3 Bán hàng & giá (không bắt buộc) → 4 Xem lại & ghi → 5 Nhà cung cấp (khai giá mua sau khi ghi, không bắt buộc) → Hoàn tất.
- Mỗi bước bấm **Tiếp tục** mới kiểm, thiếu gì báo ngay; quay lại bước trước bằng **Quay lại** hoặc bấm vào bước đã xong. Sửa mặt hàng đã có vẫn dùng các thẻ như cũ.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Danh sách mặt hàng gọn, bảng không sắp xếp khi bấm tiêu đề
- Mọi bảng: bỏ bấm tiêu đề cột để sắp xếp (hết mũi tên, hết nhảy bảng); rê chuột tiêu đề hiện chú thích cột.
- Mọi màn danh mục: bỏ nút **Xoá** (và phím Delete).
- Danh sách mặt hàng: bỏ khối thống kê trên cùng, nút Hành trình, Kích hoạt hàng loạt, lọc nhóm hạch toán, cột Ngành / Nhãn; cột Mã VAT ra / vào, TTĐB gộp thành **Thuế GTGT (%)**; cột **Trạng thái** (Đang hoạt động / Chờ duyệt / Ngừng hoạt động) thay ô Theo dõi.
- Form mặt hàng: ô **Trạng thái** ở thẻ Thông tin (mặc định Đang hoạt động); tab Lịch sử dạng dòng thời gian theo ngày, cũ → mới.
- Bỏ hộp bắt gõ lý do khi lưu có cảnh báo mềm (mọi form): bấm Ghi là lưu, cảnh báo tự ghi nhận.
- Bỏ mọi nhắc / chặn **nhóm hạch toán** của mặt hàng (không dùng nữa).
- Form mặt hàng: nút Ghi luôn bấm được, thiếu mã / tên / ĐVT hay trùng tên thì báo đỏ ngay đầu form (thiếu ĐVT tự mở thẻ Đơn vị tính); bỏ khung "Vì sao" ở cuối form.
- Ô **Nhóm hàng** chọn theo cây cha – con, có ô tìm, nút **✕ Đóng**; danh sách mặt hàng bỏ cột Ghi chú. Thuế suất GTGT thêm **0%**.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Thẻ hướng dẫn sử dụng (HT17)
- Hướng dẫn sử dụng thành **thẻ** lưu trong hệ thống (migration 0113): soạn tự do ở màn **Thẻ hướng dẫn (HT17)** — kiểu đoạn, cỡ chữ, đậm / nghiêng, màu chữ, tô nền, danh sách, căn lề, bảng, ảnh (link, từ máy, dán), liên kết; dán từ Word giữ định dạng.
- Mỗi màn / hộp thoại có một định danh; nút **Hướng dẫn** hiện thẻ đang gắn, đổi thẻ ngay trong ngăn, **+ Thẻ mới**, **Sửa thẻ** (mở trang soạn ở thẻ trình duyệt mới). Mọi hộp thoại có nút **? Hướng dẫn** ở đầu.
- Lần đầu mở, tài liệu hướng dẫn có sẵn tự chép thành thẻ; nút **Chép tài liệu có sẵn** chép hết một lần. Tạm thời ai đăng nhập cũng sửa được.
- Form mặt hàng: bỏ thẻ **Kế toán**, thêm ô **Thuế suất GTGT (%)** (KCT, 5%, 8%, 10%) ở thẻ Thông tin.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Form mặt hàng tối giản
- **Thông tin**: chỉ Nhóm hàng, Mã, Tên, Barcode, Xuất xứ, Ảnh, Mô tả (ngành / nhãn tự theo nhóm). Bỏ Khối lượng, Ghi chú, ô Tài khoản kế toán.
- **Kế toán**: Thuế suất bán ra (bán hàng dùng) và Thuế suất mua vào (tham khảo) — KCT, 5%, 8%, 10%. Bỏ mã thuế chi tiết, thuế TTĐB.
- **Đơn vị tính**: bỏ cột KL (kg) và dòng ghi chú dưới bảng. **Mua hàng**: bỏ khối Giá mua riêng của sản phẩm.
- Xoá hẳn Thêm sản phẩm con, Quét cha – con (giao diện + API); mã cha tự suy theo mã.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Mặt hàng → Mua hàng: giá theo nhà cung cấp dễ dùng hơn
- Bỏ khối **Tồn max theo chi nhánh – kho** (cấu hình ở màn Tồn max).
- Giá mua theo từng nhà cung cấp: mỗi NCC một khối, hiện 3 đợt giá gần nhất (xem thêm đợt cũ), nút **Giá mới** cho từng NCC, bấm dòng để sửa / xoá trong hộp nhỏ; **Thêm nhà cung cấp** chọn NCC ngay trong hộp.
- **Lịch sử** ở từng khối NCC: mọi lần thêm / sửa / xoá giá của NCC đó cho mã này (ai, lúc nào, trước → sau).
- Thêm sản phẩm con bỏ ô "Mã cha chỉ để gom, không bán trực tiếp". Mặt hàng tích **Hàng chính**: thẻ Giá bán chỉ khai bảng giá công ty.
- Thẻ Giá bán: ô chọn bảng giá chi nhánh có **＋ Thêm bảng giá mới…** (tên, mã, chọn luôn chi nhánh áp dụng) để thêm nhanh rồi khai giá ngay.
- Thẻ Giá bán chỉ khai giá **ĐVT bán chính** (không gợi ý quy đổi). Thẻ Đơn vị tính bỏ cột **Mua mặc định (mọi NCC)**: ĐVT mua theo dòng giá NCC ở thẻ Mua hàng.
- Bỏ khai báo cha – con: bỏ ô **Mã hàng cha**, nút **Thêm sản phẩm con**, nút **Quét cha – con theo mã**. Mã cha tự suy theo mã hàng (migration 0112).

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Mặt hàng con: chỉ gõ mã, phần mềm tự xử lý
- Form mặt hàng, danh sách mặt hàng, hộp **Thêm sản phẩm con** bỏ ô **Biến thể** và **Gửi lên thuế**. Thêm sản phẩm con chỉ gõ **mã con** (bắt đầu bằng mã cha) và tên.
- Biến thể và gửi lên thuế do phần mềm tự suy theo mã mỗi lần thêm / đổi mã (migration 0111); dữ liệu đang có không đổi.
- Sổ thuế: dòng hàng là mã con thì ghi theo mã cha.
- Mã hàng mới được gồm cả chữ cái; mã cha có chữ cũng thêm được mã con.
- Bỏ nút **Đổi mã** và **Gộp mã** trên form mặt hàng: sửa thẳng ô **Mã hàng** rồi Ghi (phần mềm đổi mã ngầm, giữ lịch sử).

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Mặt hàng bỏ ô Loại hàng
- Form thêm / sửa mặt hàng, danh sách mặt hàng và mẫu nhập Excel không còn ô **Loại hàng**: phân loại theo **Nhóm hàng**, bớt khai báo. Giá trị cũ trên mặt hàng giữ nguyên (báo cáo theo loại hàng vẫn đọc được).
- Tài khoản ngầm định (ACC41): bỏ nút **Thêm tài khoản ngầm định** và hai ô **Áp cho loại hàng / Áp cho biến thể**; chỉ còn **Sửa** TK Nợ / TK Có của từng dòng.

<!-- [2026-11-12 Nguyễn Văn Thủy] (đóng góp) -->
### Giao diện sáng làm mặc định
- Menu trái nền trắng, chữ đậm; mục đang chọn nền xanh nhạt, có vạch trái màu chính. Màu chính #235DA7 theo website công ty.
- Các bộ màu tối (Xanh dương, Xanh lá, Tím than) vẫn chọn được ở menu tài khoản. Lựa chọn màu đã lưu trước đây được bỏ để mọi máy về giao diện sáng.
- Ô chọn (mã đối tượng, chi nhánh, mặt hàng…): dòng đang chọn / rê chuột nền xanh nhạt chữ đậm — trước đây nền xanh đậm mà cột Tên vẫn chữ đen, khó đọc.
- Menu xổ ra từ menu trái: rê chuột không còn làm chữ xuống dòng hay nhảy chỗ (nút ghim luôn giữ chỗ, tên một dòng, cột rộng hơn).

### Logo đơn vị hiện ở đầu trang; nút thứ hai trên thanh chứng từ rê chuột không mất chữ <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Logo cài ở Thông tin đơn vị (HT03) nay hiện ở góc trên trái (trước chỉ in trên chứng từ, đầu trang luôn là ô chữ viết tắt); chưa cài logo thì vẫn ô chữ viết tắt mã đơn vị.
- Sửa: rê chuột vào nút thứ hai (vd **Chi tiền gửi**, **Chi tiền**) và nút ▾ trên danh sách chứng từ thành nền nhạt chữ trắng, không đọc được — nay sẫm màu hơn, chữ vẫn trắng. Nút ▾ cạnh nút chính cùng màu nút chính.

### Bộ tham số thông minh dùng chung (thay "Chọn nhanh" chi nhánh); menu không sáng trùng <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Khối **Bộ tham số đã lưu** đầu bảng tham số hiện ở MỌI màn có ô chi nhánh, không cần màn nối tay: ô chi nhánh tự đăng ký với khối này. Lưu một bộ ở màn bất kỳ thì phần chi nhánh của bộ dùng lại ở mọi màn khác (mục "Bộ chi nhánh (dùng mọi màn)"); màn đã nối bộ tham số riêng vẫn lưu / áp nguyên bộ (kỳ, kho, tài khoản…) và bộ mặc định. Bỏ nút "Chọn nhanh" trong ô chi nhánh; các bộ chi nhánh đã lưu bằng Chọn nhanh vẫn còn trong danh sách.
- Sửa: Đơn mua hàng / Mua hàng / Trả lại / Giảm giá / Chứng từ mua hàng (cùng màn, khác `?loai=`) sáng cùng lúc ở menu và thanh thẻ — nay khớp cả tham số trên địa chỉ (`matchHere`).

### Xuất Excel định dạng chuẩn ở mọi nơi (kẻ ô, tiêu đề cột nền xám, số có phân cách) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Hàm chung `lib/excelChuan.ts` (exceljs): phông Times New Roman; tiêu đề đậm cỡ 14 gộp ngang; tiêu đề cột đậm nền xám, căn giữa, xuống dòng (hai tầng gộp ô); kẻ ô mảnh toàn bảng; dòng nhóm gộp ngang đậm, dòng Tổng / Cộng đậm; số #,##0 (âm trong ngoặc), số lượng / đơn giá giữ số lẻ; độ rộng cột theo nội dung; cố định dòng tiêu đề cột. Không dời dòng / cột nên tệp mẫu nhập liệu nạp lại vẫn đúng.
- Áp cho: nút Xuất Excel của mọi bảng (DataGrid — các màn báo cáo, danh sách), tờ khai 01/GTGT + bảng kê + phụ lục, 01/KHBS, 03/TNDN, thuyết minh B09, tệp mẫu Nhập Excel (kèm sheet Hướng dẫn), mẫu nhập tài sản, sơ đồ tổ chức, yêu cầu tài chính kế toán, chiết khấu theo mã, quy cách thùng, đề nghị chuyển hàng, đăng ký tồn max, các tệp xuất của Mua hàng. Trước đây các tệp xuất không kẻ ô, số dài hiện dạng 2.48E+09.
- Bỏ màn tờ khai GTGT cũ không còn dùng (VatReturnPage).

### Khai thuế (ACC66) làm lại theo mẫu chuẩn, gọn như phần mềm mẫu <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Màn **Khai thuế**: danh sách tờ khai tháng / quý (Kỳ kê khai, Loại tờ khai, Thông tư áp dụng, Trạng thái, Chức năng Xem ▾ Đánh dấu TCT chấp nhận / Xóa), khung "Tờ khai cần lập tháng này / năm nay", thanh Thiết lập thông tin cơ quan thuế · Tải lại · Khai bổ sung ▾ · Lập tờ khai ▾. Bỏ bảng tham số và các đoạn giải thích trên màn.
- **Chọn kỳ tính thuế**: tháng / quý, năm, ngành nghề, chọn phụ lục (BKBR_01-1, BKMV_01-2, PL NQ 204), Lấy lên HHDV mua vào nhóm 4.
- Hộp **Tờ khai thuế GTGT khấu trừ (01/GTGT)**: thẻ Tờ khai + phụ lục đã chọn (+ Phụ lục); **Chọn CT không tính thuế** (hoá đơn bán ra lên [32a], không lên bảng kê); Lấy lại dữ liệu; Người ký, Ngày ký bắt buộc; Hủy · Ghi · Ghi và In; xem: In ▾ · Tiện ích ▾ (Xuất Excel, hoá đơn mua vào từ 5 triệu, chi tiết theo thuế suất, đối chiếu sổ cái) · Sửa.
- In: bỏ mẫu "in màn hình"; thêm mẫu in bảng kê 01-1, 01-2; tờ khai in tên người ký, ngày ký.
- Migration **0107** cột `vat_returns.info` (ngành nghề, phụ lục, nhóm 4, chứng từ không tính thuế, người ký…); API xoá / đánh dấu chấp nhận một lần khai.
- **0108**: bảng `print_profiles` (0103) thiếu RLS làm kiểm tra sẵn sàng báo TENANT_ISOLATION: bật RLS + FORCE + chính sách.

### Tờ khai thuế GTGT (ACC66) theo mẫu chuẩn: bảng kê 01-1, 01-2, phụ lục giảm thuế NQ 204 đủ ba phần <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Thẻ như mẫu: **Tờ khai** (thêm đầu tờ khai [01a]–[07]) · **BKBR_01-1/GTGT** bảng kê bán ra theo từng hoá đơn, 4 nhóm (không chịu thuế, 0%, 5%, 10% gồm hàng giảm còn 8%), Tổng nhóm · **BKMV_01-2/GTGT** bảng kê mua vào, nhóm 1–3, ô "Lấy lên HHDV mua vào thuộc nhóm 4" · **PL 204/2025/QH15** đủ I mua vào 8% ([06]), II bán ra ([08]), III chênh lệch [09] = [08] − [06]. Thẻ quản trị giữ: hoá đơn mua vào từ 5 triệu, chi tiết theo thuế suất, đối chiếu sổ cái.
- Quản trị nhiều chi nhánh: cột Chi nhánh ở hai bảng kê; Xuất Excel một tệp bốn sheet (Tờ khai, BKBR 01-1, BKMV 01-2, Giảm thuế NQ 204) kèm cột Chi nhánh.
- Sửa: dòng tóm tắt tham số của các màn báo cáo không đổi khi tham số đổi bằng mã (vd bấm tờ khai đã lưu): nay đọc lại mỗi khi bảng tham số vẽ lại.

### Chặn tài khoản ngoài bảng (loại 0) trên bút toán Nợ / Có; sửa Lập BCTC sau khi thử đủ <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- **Sửa**: B01 năm 2026 lệch 666 đồng (Tổng tài sản ≠ Tổng nguồn vốn) do phiếu thu PT26-000001 ghi Nợ 1111 / Có 0011 (tài khoản ngoài bảng). Sổ cái nay từ chối mọi bút toán có tài khoản loại 0 (trừ bút toán đảo để huỷ được chứng từ đã lỡ ghi); ô chọn tài khoản ghi sổ không còn hiện tài khoản loại 0. Phiếu PT26-000001 trên dữ liệu thử đã huỷ: B01 cân.
- Lập BCTC: bấm Xem mở đúng chế độ xem (trước mở thẳng chế độ sửa); "Lấy lại dữ liệu" chỉ bấm được khi Sửa; bản in ghi ngày lập ở dòng "Ngày … tháng … năm …"; số âm ghi trong ngoặc đơn theo mẫu.

### Lập báo cáo tài chính (ACC99) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Màn **Tổng hợp → Lập báo cáo tài chính** (`/tong-hop/lap-bctc`): chọn tham số (kỳ Năm / 6 tháng / Quý / Tùy chọn, giả định hoạt động liên tục, chọn B01-DN, B02-DN, B03-DN), hộp lập mỗi mẫu một thẻ, số lấy từ sổ, sửa tay ô chi tiết (dòng tổng tự tính lại), Lấy lại dữ liệu, đã kiểm toán / ý kiến kiểm toán, Người lập / Người đại diện theo pháp luật / Ngày lập bắt buộc (điền sẵn theo Hồ sơ in), **Kiểm tra báo cáo** (280 = 440, B03 [70] = B01 [110], B03 [60] = đầu năm [110], B02 [60] với B01 [420b]), Hủy · Ghi · Ghi và In; danh sách BCTC đã lập (Xem, Xoá). B03-DN gián tiếp: đang phát triển.
- Bảng mới `financial_statements` (migration 0106), API `/api/v1/financial-statements` (danh sách, lập số, xem, ghi, xoá). Hướng dẫn `docs/huong-dan/lap-bao-cao-tai-chinh.md`.

### Mua hàng: trả lại Nhà cung cấp mua hàng (MH01), lồng phần đặc thù vào khung chuẩn <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Thẻ **Nhà cung cấp mua hàng** (`/mua-hang/nha-cung-cap`, MH01) mở lại danh sách NCC đang giao dịch → hồ sơ NCC (chính sách, hợp đồng, giá mua, hạn mức), thay cho danh mục DM13; hồ sơ NCC "quay lại" về MH01.
- Thẻ Mua hàng thêm **Phân tích đặt hàng**, **Tồn max**, **Chính sách mua hàng**, **Hạn mức & công nợ đến hạn**. Lưu đồ Quy trình: Phân tích đặt hàng → Đơn mua hàng → Nhận hàng → Xử lý hóa đơn đầu vào → Trả tiền theo hóa đơn; hàng dưới thêm Công nợ đến hạn; Tiện ích thêm Chính sách mua, Tồn max, Cài đặt mua hàng.

### Tên chứng từ tiền gửi thống nhất: Thu tiền gửi / Chi tiền gửi <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Menu, nút Yêu cầu thanh toán, thông báo kiểm tài khoản, tài liệu hướng dẫn đổi "Phiếu báo có / báo nợ" thành **Thu tiền gửi / Chi tiền gửi** (giấy báo có / báo nợ là giấy của ngân hàng). Viết lại hướng dẫn Thu, chi tiền và Thu, chi tiền gửi theo màn mới (lọc Loại phiếu, Thu tiền ▾ / Chi tiền ▾, Hủy · Ghi · Ghi và thêm).

### Ô Loại phiếu thu / chi luôn có sẵn như mẫu chuẩn <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Phiếu mới mặc định "Thu khác" / "Chi khác" (không còn dòng "— Chọn loại —"); phiếu đã lập không khớp loại nào cũng hiện "… khác". Phiếu thu / trả tiền theo hóa đơn không có ô Loại (tài khoản theo từng hóa đơn chọn).

### Thu, chi tiền gọn như mẫu chuẩn <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Màn **Thu, chi tiền** (`/quy/thu-chi`) và **Thu, chi tiền gửi** (`/quy/thu-chi-tien-gui`): một danh sách phiếu thu + phiếu chi, ô lọc Loại phiếu, cột Loại chứng từ, ô Tổng thu / Tổng chi / Tồn quỹ; nút **Thu tiền ▾** (Phiếu thu · Thu tiền theo hóa đơn) và **Chi tiền ▾** (Phiếu chi · Trả tiền theo hóa đơn). Theo hóa đơn: chọn đối tượng xong tự mở bảng chứng từ còn nợ. Màn Phiếu thu / Phiếu chi / Báo có / Báo nợ cũ vẫn mở được theo đường dẫn.
- Form chứng từ: bỏ dải "Cảnh báo kiểm chuẩn" của ngày chứng từ (vẫn ghi bằng chứng khi ghi phiếu); chân phiếu **Hủy · Ghi · Ghi và thêm**; ghi phiếu thu / chi, phiếu kế toán không hỏi xác nhận nữa.
- Khung danh sách: nút có menu con (▾).

### Phiếu thu / chi: lưới mặc định 6 cột như mẫu chuẩn; tên đối tượng theo dòng <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Lưới Hạch toán mặc định: Diễn giải · TK Nợ · TK Có · Số tiền · Đối tượng · Tên đối tượng; Khoản mục CP, Mục thu/chi… ẩn sẵn (nút Cột), cột có dữ liệu tự hiện.
- Chọn đối tượng riêng ở dòng thì cột Tên đối tượng hiện đúng tên của dòng đó.

### Mục thu/chi theo danh mục chuẩn <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Danh mục Mục thu/chi (DM17): cột Mã · Tên · **Loại** (Mục thu / Mục chi) · **Phát sinh định kỳ** · Diễn giải; form Loại · Mã · Tên · Diễn giải · Thuộc · "Là khoản phát sinh định kỳ hàng tháng". Bỏ hai gốc THU / CHI tự đặt ở 0104.
- Danh mục mặc định thay bằng 42 mục chuẩn: 100–111 mục thu, 200–229 mục chi (đúng mã, tên, cờ định kỳ).
- Form phiếu thu / chi lọc mục theo Loại; báo cáo Dòng tiền gom theo Loại (mục cha "Thuộc" cộng mục con).
- **Nâng cấp cần làm**: migration 0105_muc_thu_chi_chuan (mã cũ của 0104 không có trong danh mục chuẩn: chưa dùng thì xoá, đã dùng thì ngừng theo dõi).

### Mục thu / chi và báo cáo Dòng tiền <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Chiều phân tích mới **Mục thu/chi** (`cash_item`, trường dòng `cashItem`, ghi ở `ledger_lines.dims.cashItem`) theo đúng khuôn các chiều sẵn có; danh mục DM17 (Danh mục → Chi phí) dạng cây hai gốc THU / CHI, có sẵn 23 mục thường dùng; cờ "Mục thu/chi" trên tài khoản (bắt buộc chọn khi bật). Không bắt buộc với phiếu.
- Form phiếu thu / chi: cột **Mục thu/chi** ẩn sẵn, bật ở nút Cột (phiếu thu chỉ mục thu, phiếu chi chỉ mục chi); ô Mục thu/chi, Khoản mục CP hiện cả tên cạnh mã.
- Báo cáo **Dòng tiền** (ACC98, Tiền mặt → Báo cáo): A Tiền tồn đầu kỳ · B Thực thu theo mục thu · C Thực chi theo mục chi · D Tiền tồn cuối kỳ; Kỳ trước / Kỳ này; dòng tiền chưa gán mục hiện ở "(Chưa gán mục …)". API mới GET /api/v1/reports/cash-items.
- **Nâng cấp cần làm**: chạy migration 0104_muc_thu_chi (mở loại `cash_item` của dimensions, thêm cột `accounts.track_cash_item`, nạp danh mục mặc định cho mọi đơn vị).

### Danh sách phiếu thu / chi: cột theo mẫu chuẩn <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Cột chính: Ngày hạch toán · Số chứng từ · Diễn giải · Số tiền · Đối tượng · Tên đối tượng · Người nộp / nhận · Nhân viên · (tiền gửi: Tài khoản ngân hàng) · Trạng thái; Chi nhánh chỉ khi có từ 2 chi nhánh. Tiền tệ, Tỷ giá, Địa chỉ, Điện thoại, ngày / người tạo, sửa… ẩn sẵn (nút Cột).

### Form Phiếu thu / Phiếu chi / Thu, chi tiền gửi làm lại theo mẫu chuẩn <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Ô **Loại** cạnh tiêu đề (mẫu định khoản): Thu tiền khách hàng, Thu hoàn ứng, Rút tiền gửi về quỹ…; Trả tiền NCC, Tạm ứng, Chi mua ngoài có hoá đơn, Trả lương, Gửi tiền vào ngân hàng, Chuyển tiền chi nhánh… — chọn thì điền tài khoản tiền + tài khoản đối ứng (lấy tài khoản chi tiết đầu tiên theo đầu số). Phiếu đã lập tự nhận loại theo tài khoản.
- Đầu phiếu nhãn trên ô: Mã / Tên đối tượng · Người nộp / nhận · Địa chỉ · Lý do (tự gợi "Chi tiền cho …") · Nhân viên · Kèm theo … chứng từ gốc; bên phải Ngày hạch toán · Số phiếu · Chi nhánh (chỉ khi có từ 2 chi nhánh). Tiền gửi: Nộp vào tài khoản / Tài khoản chi. Bỏ ô Tài khoản tiền, Tiền tệ, Số tiền đầu phiếu (tổng tự tính).
- Thẻ Hạch toán: # · Diễn giải · TK Nợ · TK Có · Số tiền · Đối tượng · Tên đối tượng; nút **Cột** bật Khoản mục CP (mặc định), Đơn vị, Hợp đồng, Nhân viên, Mã lưu chuyển tiền tệ, Thuế / hoá đơn, Chứng từ thanh toán (cột có dữ liệu luôn hiện). Thêm dòng · Xóa hết dòng · Tìm chứng từ. Dán từ Excel theo cột đang hiện.
- Dữ liệu gửi đi và cách ghi sổ giữ nguyên. Ghi / Xoá phiếu làm mới các ô số tổng đầu trang (tồn quỹ, số dư tiền gửi). Tên phiếu ở thanh cửa sổ dưới không lẫn chữ ô Loại.

### Menu: Biên bản đối chiếu công nợ <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Mua hàng / Bán hàng → Báo cáo trỏ thẳng màn Biên bản đối chiếu công nợ (CN07) thay dòng "đang phát triển".

### Tổng hợp bán hàng (BH02): thẻ Theo nhân viên <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Cách nhóm mới `employee` (API /sales-report, lãi gộp dùng chung): theo nhân viên bán hàng ghi trên phiếu (mã, tên); phiếu không ghi nhân viên gom vào "(không có)".

### Báo cáo đối chiếu kho và sổ cái (KHO07) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Màn mới ở Kho → Báo cáo: theo từng ngày / tháng so Phát sinh Nợ, Có, Số dư tài khoản kho (mặc định 156) trên sổ cái với Nhập, Xuất, Tồn trên sổ kho; ba cột chênh lệch. Giảm giá / trả lại hàng mua (nhập âm trên sổ kho) tính sang cột xuất cho khớp cách ghi sổ cái.

### Thẻ kho (KHO06) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Màn mới ở Kho → Báo cáo, theo mẫu S12-DN: Ngày · Số hiệu chứng từ (Nhập, Xuất) · Diễn giải · Số lượng Nhập / Xuất / Tồn · Ký xác nhận của kế toán; chỉ dòng có số lượng; in mặc định mẫu S12-DN.

### Báo cáo theo nhiều chi nhánh <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- ACC9N Kết quả hoạt động kinh doanh theo nhiều chi nhánh: chỉ tiêu B02, Kỳ này / Kỳ trước, mỗi dải cột Tổng + từng chi nhánh.
- ACC10N Bảng cân đối tài khoản theo nhiều chi nhánh: chọn chỉ tiêu hiển thị (Nợ / Có đầu kỳ, phát sinh, cuối kỳ), bậc tài khoản, nhánh tài khoản.
- ACC83N Tổng hợp tồn trên nhiều kho (bảng chéo): tồn đến ngày, mỗi kho một cột, xem số lượng hoặc giá trị.
- Không chọn chi nhánh thì chỉ lấy chi nhánh có phát sinh; cột chi nhánh không có số được ẩn. Menu Phân tích tài chính → Theo nhiều chi nhánh; Kho → Báo cáo.

### Báo cáo lưu chuyển tiền tệ (ACC13): cột Kỳ trước <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Thêm cột Kỳ trước (cùng khoảng ngày năm trước) như mẫu B03-DN; tiêu đề + kỳ trên màn.

### Sổ chi tiết vật tư hàng hóa (ACC82) theo mẫu sổ <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Tiêu đề + kỳ; dòng Số tồn đầu kỳ, từng lần nhập / xuất (Ngày hạch toán · Số chứng từ · Diễn giải · Đơn giá · Nhập / Xuất / Tồn), Cộng, Số tồn cuối kỳ; cột Kho.

### Tổng hợp tồn kho (ACC83) theo mẫu quản trị <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Đổi tên "Báo cáo nhập xuất tồn hàng hoá" → "Tổng hợp tồn kho"; cột Mã hàng · Tên hàng · ĐVT · Đầu kỳ / Nhập kho / Xuất kho / Cuối kỳ (Số lượng, Giá trị).
- Nhiều kho (chi nhánh): nhóm "Kho: …" + Cộng nhóm; ô "Cộng gộp các kho" để xem một dòng mỗi mã. Dòng thiếu tên hàng lấy tên ở kho khác.

### Tổng hợp mua hàng theo mặt hàng (MH23A) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Mục mới ở Mua hàng → Báo cáo: mở sẵn kiểu cộng dồn theo mã hàng, mọi loại phiếu. Cột chuẩn: Mã hàng · Tên hàng · ĐVT · Số lượng mua · Giá trị mua · Chiết khấu · Số lượng trả lại · Giá trị trả lại · Tổng giá trị mua; cột thêm (nhóm hàng, SL đặt, hàng tặng, thuế, giá bình quân…) ẩn sẵn, bật ở nút Cột.

### Báo cáo công nợ theo mẫu quản trị <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Tổng hợp công nợ (ACC38 theo đối tượng, ACC38A phải thu khách hàng, ACC38B phải trả nhà cung cấp, ACC61 nội bộ): Mã · Tên · TK công nợ · Số dư đầu kỳ / Phát sinh / Số dư cuối kỳ (Nợ, Có); bỏ Kiểu báo cáo 4 lựa chọn, thay bằng "Tách theo chi nhánh" khi có nhiều chi nhánh.
- Chi tiết công nợ (ACC40, ACC40A, ACC81, ACC62) màn mới: nhóm từng đối tượng — Số dư đầu kỳ, phát sinh (số dư chạy theo đối tượng), Cộng nhóm; cuối Tổng cộng. Bấm dòng tổng hợp mở thẳng chi tiết của đối tượng.
- Menu Mua hàng / Bán hàng trỏ tới bản phải trả / phải thu riêng.

### Bảng cân đối tài khoản (ACC10) theo mẫu quản trị <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Tham số: kỳ, Bậc tài khoản, Hiển thị số dư hai bên (tắt = bù trừ một bên), nhánh tài khoản, chi nhánh khi có nhiều chi nhánh.
- Cột: Đầu kỳ (Nợ / Có) · Phát sinh (Nợ / Có / Nợ lũy kế / Có lũy kế từ đầu năm) · Cuối kỳ (Nợ / Có); tài khoản tổng hợp in đậm, Tổng cộng chỉ cộng tài khoản chi tiết. Bản in: mẫu quản trị (có lũy kế) và S06-DN.

### Sổ cái S03b-DN (ACC88) nhiều tài khoản <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Dùng chung khung với Sổ chi tiết các tài khoản: chọn nhiều tài khoản; mỗi tài khoản: Số dư đầu kỳ, phát sinh (Ngày ghi sổ, Chứng từ số hiệu / ngày, Diễn giải, TK đối ứng, Số tiền Nợ / Có), Cộng số phát sinh, Số dư cuối kỳ. Bản in S03b-DN.

### Sổ nhật ký chung (S03a-DN), Sổ chi tiết các tài khoản theo mẫu <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- ACC89: Ngày hạch toán · Ngày chứng từ · Số chứng từ · Diễn giải · Tài khoản · TK đối ứng · Phát sinh Nợ / Có; tham số kỳ + Cộng gộp các bút toán giống nhau; cột thêm (loại chứng từ, đối tượng, mã hàng…) ẩn sẵn; bỏ dải kéo nhóm.
- ACC12: chọn nhiều tài khoản; mỗi tài khoản một nhóm "Tài khoản: …" (Số dư đầu kỳ, phát sinh, Dư Nợ / Dư Có chạy, Cộng), cuối bảng Tổng cộng. Bản in cùng bố cục.

### Bảng kê số dư ngân hàng (ACC96), Sổ chi tiết chuyển tiền nội bộ (ACC97) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- ACC96: STT · Tài khoản ngân hàng · Tên ngân hàng · Chi nhánh · Số dư đầu kỳ · Phát sinh Nợ / Có · Số dư cuối kỳ (ghép danh mục tài khoản ngân hàng theo tài khoản kế toán).
- ACC97: chứng từ chuyển tiền nội bộ — tài khoản đi / đến (số, tên ngân hàng), lý do, diễn giải, TK Nợ, TK Có, số tiền.
- API voucher-listing trả thêm docDate, entryDescription. Không thêm bảng.

### Sổ kế toán chi tiết quỹ tiền mặt (ACC76) theo mẫu <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Cột Ngày hạch toán · Ngày chứng từ · Số phiếu thu · Số phiếu chi · Diễn giải · Tài khoản · TK đối ứng · Số phát sinh (Nợ, Có) · Số tồn · Người nhận/Người nộp; tuỳ chọn Cộng gộp các bút toán giống nhau / Cộng gộp theo chứng từ. Bản in cùng cột.

### Sổ nhật ký thu tiền / chi tiền theo mẫu S03a1-DN, S03a2-DN; kỳ in theo tháng / quý / năm <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- ACC72, ACC73: mỗi chứng từ một dòng; cột Chứng từ (Số hiệu, Ngày tháng); cột "Ghi có (nợ) các TK" tự lấy tối đa 4 tài khoản đối ứng lớn nhất trong kỳ, còn lại vào Tài khoản khác (Số tiền, Số hiệu); bỏ ô gõ danh sách cột. Bản in có dòng ký hiệu cột A…E.
- Khung in sổ (LedgerForm): kỳ ghi "Tháng 10 năm 2026" / "Quý 4 năm 2026" / "Năm 2026" khi trọn kỳ; ký hiệu cột theo mẫu; "Sổ này có … trang" và "Ngày mở sổ" hai dòng. Hàm kyText dùng chung (lib/format).
- API cash-journal: không truyền columns thì tự chọn cột; trả thêm docDate; gộp theo chứng từ.

### Bảng kê số dư tiền theo ngày (ACC80) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Tham số Đến ngày, So sánh với N ngày trước (mỗi ngày một cột). Dòng: Chi nhánh hạch toán → Tiền mặt / Tiền gửi ngân hàng / Tiền đang chuyển → từng tài khoản; Cộng nhóm; Tổng cộng khi nhiều chi nhánh. Bản in A4 cùng bố cục.

### Sổ quỹ tiền mặt, sổ tiền gửi theo mẫu S07a-DN / S08-DN; tên loại chứng từ thống nhất <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- ACC55, ACC56: cột Ngày ghi sổ · Ngày chứng từ · Số hiệu chứng từ (Thu, Chi) · Diễn giải · Số tiền (Thu, Chi, Tồn) · Người nhận/Người nộp · Loại chứng từ · Ghi chú; tiêu đề và kỳ căn giữa; mặc định tháng này; bỏ các cột thu chi tách loại. Bản in cùng bộ cột, ký Người lập biểu / Kế toán trưởng / Giám đốc.
- API sổ tài khoản trả thêm `docDate`, `counterparty` (người nộp / nhận ghi trên phiếu).
- Tên loại chứng từ: Thu tiền gửi, Chi tiền gửi, Chứng từ nghiệp vụ khác, Chuyển tiền nội bộ (form, bản in, nhập Excel). Dòng ghi chú mẫu số in theo Thông tư 99/2025.

### Khung menu theo phân hệ kế toán chuẩn, trang Quy trình, Phần riêng <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/13 (đóng góp) -->
- Menu trái: Tiền mặt · Tiền gửi · Mua hàng · Bán hàng · Kho · Công cụ dụng cụ · Tài sản cố định · Thuế · Tổng hợp · Ngân sách · Phân tích tài chính · Danh mục · Số dư ban đầu · Phần riêng. Việc chưa có màn ghi "đang phát triển".
- Trang Quy trình mỗi phân hệ: lưu đồ nghiệp vụ, 5 báo cáo chính, danh mục liên quan.
- Thiết lập ra khỏi menu trái, mở bằng nút bánh răng. Phần riêng (lớp chuỗi cửa hàng) bật / tắt bằng khoá mới `bizcity.ui.phan_rieng` (mặc định on).
- Tên màn đặt một nơi (`layout/ten-man.ts`): Thu tiền, Chi tiền, Thu / Chi tiền gửi, Chứng từ nghiệp vụ khác, Tính giá xuất kho, Khóa sổ kỳ kế toán, Sổ chi tiết mua / bán hàng, Tổng hợp tồn kho, Sổ chi tiết vật tư hàng hóa, Cơ cấu tổ chức… Danh mục kho đổi mã DM12 → DM17 (trùng Khách hàng).
- Bỏ màn trùng: danh sách NCC riêng MH01 (dùng DM13, hồ sơ NCC giữ), Đối tượng DM03, Chứng từ kế toán ACC3; liên kết cũ tự chuyển.

### Bảng kê hoá đơn, chứng từ HHDV bán ra / mua vào theo mẫu quản trị (ACC65, ACC64) <!-- [2026-11-11 Nguyễn Văn Thủy] (đóng góp) -->
- Mỗi dòng một mặt hàng; nhóm HHDV theo phụ lục 01-1/01-2 GTGT, Cộng nhóm, Tổng cộng; cột Mặt hàng, Tài khoản thuế (theo danh mục mã thuế).
- Tham số: Cộng gộp theo từng hoá đơn (`merge=1`), Lấy ĐVT / số lượng / đơn giá; nhiều chi nhánh: chọn chi nhánh, Tách theo chi nhánh (chỉ hiện khi có từ 2 chi nhánh).
- In: Bảng kê (mẫu quản trị) + Phụ lục 01-1/GTGT, 01-2/GTGT. API `/api/v1/reports/sales-invoices` trả từng dòng mặt hàng (thêm itemName, unit, qty, price, taxAccount).

### Bộ màu gốc, Tổng quan theo bản thiết kế <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/12 (đóng góp) -->
- Giao diện chỉ còn hai màu gốc (`--base` màu chính, `--nav` menu trái); mọi sắc độ tự tính. Mặc định theo bản thiết kế (Blue Zodiac `#0F223D`, xanh dương `#2457B3`); chọn màu ở menu tài khoản. Bỏ giao diện cổ điển.
- Góc trên trái: ô chữ mã đơn vị thay ảnh logo. Tổng quan: Truy cập nhanh một tông màu, Tình hình tài chính hai nhóm (Tiền & công nợ / Kết quả kinh doanh, nhãn Âm), thẻ giới thiệu chữ thay ảnh quảng cáo.

### Trang Quy trình: khuôn Luồng chi tiết dùng chung; Luồng chi tiết phân hệ Bán hàng (phiếu NT-BH-013, chữ chốt cap-nhat-ux/14) <!-- [2026-11-13 04:30 PM Võ Hoàng] UX-14 — luồng chi tiết dùng chung (đóng góp) -->

- **Thêm:** component `components/quy-trinh/LuongChiTiet` (tầng Khai báo / Luồng chính / Phát sinh, việc cần làm có thử lại khi lỗi, ô chưa có màn hiện mờ "đang phát triển") — trang của phân hệ chỉ khai dữ liệu.
- **Thêm:** Luồng chi tiết **Bán hàng** (`/nhom/ban-hang?xem=chi-tiet`): 7 bước từ giá & chính sách tới đối chiếu; việc cần làm từ `GET /api/v1/ban-hang/viec-can-lam` (chứng từ bán / trả lỗi, chờ định khoản; chương trình bán ≥ 90 % hạn mức; khách nợ quá hạn) và module `pos` (đơn chờ tiền QR, ca chưa chốt) — module tắt thì ẩn ô máy POS. Hướng dẫn `docs/huong-dan/ban-hang-quy-trinh.md`.
- **Đổi:** Mua hàng, Danh mục vẽ bằng khuôn chung (giao diện không đổi); luồng chi tiết khoá theo **nhóm menu** (`GROUP_FLOWS`), không theo module; Danh mục thôi import CSS của Mua hàng. Bỏ khuôn cũ `components/quy-trinh/QuyTrinh.tsx` (không màn nào dùng).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.

### Menu nhóm Bán hàng theo mẫu Mua hàng (phiếu NT-BH-013 §5 dòng 5) <!-- [2026-11-13 04:40 PM Võ Hoàng] UX-14 — menu Bán hàng (đóng góp) -->

- **Đổi:** nhóm **Bán hàng** có thêm các mục: Bán lẻ máy POS (BH13–BH16), Chính sách bán (chương trình bán BH12, bảng giá; *khuyến mại*, *hạn mức nợ khách* đang phát triển), Danh mục (khách hàng, mặt hàng, hình thức thanh toán), Cài đặt (Cài đặt bán hàng BH17, tài khoản ngầm định; *định khoản bán hàng* đang phát triển); thu tiền theo hình thức thanh toán vào mục chứng từ. Phần riêng giữ lối tắt cũ.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.

### Khuyến mại mở rộng do Core tính: bậc, tổng đơn / mã giảm giá, quà tổng đơn, combo, món rẻ nhất; áp riêng; trần NĐ81; trả hạn mức khi khách trả hàng (phiếu NT-BH-012, S031-15 đợt 2) <!-- [2026-11-13 11:30 AM Võ Hoàng] POS-KM2 — khuyến mại mở rộng (đóng góp) -->

- **Thêm:** 5 Rule Contract nội dung nội tuyến (phát hành qua `POST /api/v1/policies`): `sale.promo.tiered@1`, `sale.promo.order_discount@1`, `sale.promo.order_gift@1`, `sale.promo.combo@1`, `sale.promo.cheapest_free@1` — điều kiện chung (thứ, khung giờ, tổng đơn tối thiểu, mã giảm giá, tháng sinh nhật, hạng thành viên), ưu tiên, áp riêng, trần NĐ81 (`legalCapPct`, mặc định 50 %, null = miễn; món rẻ nhất tính trần theo cả nhóm). Vectors qua hàm thuần + endpoint.
- **Thêm:** `POST /api/v1/policies/evaluate` nhận ngữ cảnh `at { time, weekday }`, `customer { birthday, memberLevel }`, `coupons[]`; tính theo ưu tiên, áp riêng giữ dòng; kết quả thêm `capped[]` khi kẹp trần.
- **Đổi:** cửa nạp (IN-POL-004) tính lại với điều kiện không biết được coi như đạt; khuôn cần tiền mà chứng từ không có giá → không so.
- **Đổi:** người nghe `ban-hang.sale-program-usage` đối chiếu lượt dùng hạn mức BH12 theo cả phiếu trả: phiếu trả ghi sổ → giảm đúng số trả; huỷ phiếu trả → dùng lại.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (không migration).

### Chương trình bán (BH12) tính được ở Core: khuôn luật tặng hàng / giảm giá, hạn mức tự trừ, thẻ Thử tính (phiếu NT-BH-003, S031-15 phần chương trình bán) <!-- [2026-11-13 09:00 AM Võ Hoàng] POS-KM — phần Core cho khuyến mại máy bán (đóng góp) -->

- **Thêm:** Rule Contract `sale.program.gift@1` (mua X tặng Y, tặng lặp lại, trần quà) và `sale.program.discount@1` (giảm %, giảm tiền / đơn vị, giá chương trình) — trước đây BH12 đã ghi tên khuôn ở sổ đăng ký nhưng khuôn chưa có nên `POST /api/v1/policies/evaluate` và `IN-POL-004` bỏ qua chương trình BH12. Vectors chạy qua hàm thuần và endpoint.
- **Thêm:** `rule-contracts` có `registerPolicyContentReader` / `registerPolicyAvailability`: bản `store = module` đọc được qua module chủ (BH12 trả nội dung chỉ khi băm khớp bản); chương trình BH12 chỉ áp khi chi nhánh còn hạn mức (hết / chưa giao → `skipped` kèm lý do; `applied[].quota`).
- **Thêm:** `evaluate` nhận `lines[].price` (đơn giá trọn trên một đơn vị nhỏ nhất), trả `discounts[]` kèm `policyRef { line: 'discount' }` cạnh `gifts[]`.
- **Thêm:** người nghe `ban-hang.sale-program-usage`: phiếu bán ghi sổ (`bizcity.ledger.entry.posted`) có dòng mang mã chương trình → ghi lượt dùng, trừ hạn mức (giao lại không trừ thêm; vượt vẫn ghi — đã bán thật); huỷ (`.reversed`) → trả lại. `consume` thêm chế độ `force` cho đường này.
- **Thêm:** BH12 thẻ **Thử tính** (giỏ hàng mẫu → quà, tiền giảm, chương trình bị bỏ qua kèm lý do) và cột **Bản**; hướng dẫn `docs/huong-dan/bh-chuong-trinh.md`.
- **Thêm:** `ERROR_REASONS` thêm `POS_GIFT_WITHOUT_POLICY` (BIZCITY-ERRORS 1.11.0-draft §4c).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (không migration).

### Module `pos` — dòng quà / dòng giảm theo Chương trình bán do Core tính (NT-BH-003, S031-16) <!-- [2026-11-13 09:00 AM Võ Hoàng] POS-KM — module pos đợt khuyến mại (đóng góp) -->

- **Thêm:** dòng đơn nhận `policyRef { key, version, line }` và `promoDiscount` (tiền giảm theo chương trình, gồm thuế); dòng quà 0đ (`isGift`). Dòng quà / dòng giảm phải nêu chương trình có trong `policyRefs` của đơn kèm băm — thiếu → `POS_GIFT_WITHOUT_POLICY`. Phiếu bán mang `policyRefs` của chương trình có dòng, dòng mang `policyRef` — cửa nạp kiểm lại (`IN-POL-001..004`).
- **Đổi:** quà là hàng không gửi thuế (mã Z) nhận được khi có căn cứ chương trình — đi chung phiếu, không lên hoá đơn điện tử. Dòng quà theo chương trình gửi kèm mã hàng, không kèm `itemId` (khuôn BH12 chỉ biết mã; `IN-POL-004` so theo `itemId ?? sku` — đề xuất ở PHASE-031 · 00 §17).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.

### Mã lỗi QR / ca bắt buộc cho module pos (phiếu NT-BH-009, NT-BH-011) <!-- [2026-11-12 08:30 PM Võ Hoàng] POS-QR — phần Core cho module pos (đóng góp) -->

- **Thêm:** `ERROR_REASONS` thêm `POS_QR_EXPIRED`, `POS_PAYMENT_MISMATCH`, `POS_ORDER_CANCELLED`, `POS_SHIFT_REQUIRED` (BIZCITY-ERRORS 1.10.0-draft §4c).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.

### Module `pos` — thanh toán QR, người mua hoá đơn điện tử, bắt buộc mở ca, tồn cả cửa hàng (NT-BH-009, NT-BH-010, NT-BH-011) <!-- [2026-11-12 08:30 PM Võ Hoàng] POS-QR — module pos đợt QR / hoá đơn / ca (đóng góp) -->

- **Thêm:** đơn trả QR (toàn bộ hoặc một phần) lưu ở trạng thái **chờ trả tiền**, có phần `qr` (số tiền, hạn 5 phút); chứng từ bán nộp ngay theo hình thức QR. `POST /orders/:id/qr/confirm` — tiền về (ngân hàng báo hoặc thu ngân xác nhận tay, ghi người + ghi chú); `POST /orders/:id/qr/renew` — gia hạn trong ngày bán. Tiền lệch `POS_PAYMENT_MISMATCH`, quá ngày bán `POS_QR_EXPIRED` (ngân hàng báo có vẫn nhận), đơn đã huỷ `POS_ORDER_CANCELLED`.
- **Thêm:** `POST /orders/:id/invoice-buyer` — người mua trên hoá đơn điện tử (MST 10 / 13 số, công ty, địa chỉ, email) và dòng quà dưới 24 tháng không đưa lên hoá đơn; gửi lại cùng nội dung không đổi gì. `GET /stock/all` — tồn cả cửa hàng cho Excel cuối ca.
- **Đổi:** đơn có số phiên bản (migration module 0006); mỗi lần đổi (xác nhận QR, người mua hoá đơn, huỷ) phát lại sự kiện kèm phiên bản để bản sao ở website đè đúng bản mới nhất. Đơn QR chỉ phát `pos.order.recorded` khi đã thu tiền.
- **Đổi:** khoá `bizcity.pos.require_open_shift` bật thì chưa mở ca không bán được (`POS_SHIFT_REQUIRED`), trừ đơn bán lúc mất mạng gửi bù; bootstrap trả `requireOpenShift`.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** `module migrate pos` (migration module 0006).
- **Bảo mật:** website chưa gọi thẳng module được (khoá app chỉ xin quyền Core) — xác nhận QR do máy bán của thu ngân chuyển tiếp, ghi rõ nguồn.

### Module `pos` — màn quản trị bán lẻ: Đơn bán máy POS, Phiếu trả hàng, Sổ ca bán, Tổng quan bán lẻ, Cài đặt bán hàng (NT-BH-008) <!-- [2026-11-12 11:30 PM Võ Hoàng] POS-ADMIN — module pos màn quản trị bán lẻ (đóng góp) -->

- **Thêm:** năm màn ở *Phần riêng → Bán lẻ máy POS* (`/app/pos/…`): BH13 Đơn bán máy POS (danh sách trên – dưới, thẻ chỉ số của cả kết quả lọc), BH14 Phiếu trả hàng máy POS (nối đơn gốc), BH15 Sổ ca bán (phải có / đếm được / chênh lệch két, lọc ca có chênh lệch), BH16 Tổng quan bán lẻ (theo chi nhánh, hình thức, giờ, mặt hàng), BH17 Cài đặt bán hàng. Giao diện dùng bảng lưới / bộ tham số của Core qua `@bizcity/ui-kit`. Hướng dẫn: `docs/huong-dan/pos-*.md`.
- **Thêm:** action đọc nhiều chi nhánh `GET /api/v1/m/pos/admin/{orders,returns,shifts,dashboard,settings}` với quyền module mới `pos:report` (thu ngân không có). Khoá cấu hình `bizcity.pos.return_days`, `require_open_shift`, `shift_scope`, `cash_diff_alert` (`modules/pos/settings.registry.json`); ghi qua `PUT /api/v1/settings/values/:key`.
- **Đổi:** hạn trả hàng đọc từ `bizcity.pos.return_days` (trước viết cứng 3 ngày; mặc định vẫn 3). Đơn / phiếu trả lưu tên thu ngân (`cashier_name`, migration module 0005).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** `module migrate pos` (0005); cấp quyền `pos:report` cho vai trò kế toán / quản lý.

### `@bizcity/ui-kit` thêm bảng lưới, thẻ chỉ số, bộ tham số kỳ / chi nhánh, ô chọn; mục Bán lẻ máy POS ở nhóm Phần riêng <!-- [2026-11-12 10:20 PM Võ Hoàng] POS-UIKIT — phần Core giao diện cho module pos (đóng góp) -->

- **Thêm:** `@bizcity/ui-kit` 1.4.0-draft (BIZCITY-EXTENSION §3b): `DataGrid`, `KpiCards`, `FilterLayout`, `PeriodField`, `BranchCheckList`, `ItemPicker`, `BranchPicker` — mặt tiền trỏ tới đúng thành phần của màn Core qua `provideUiKit`; màn module nhìn và dùng như màn Mua hàng (lọc, sắp xếp, tổng cột, Xuất Excel chuẩn, bộ tham số đã lưu). Chỉ thêm, phần cũ giữ nguyên.
- **Đổi:** nhóm *Phần riêng* có mục **Bán lẻ máy POS**: Chương trình bán (BH12, chuyển từ mục "Bán lẻ, giá vốn") và các màn quản trị bán lẻ của module `pos` (`/app/pos/…`, hiện khi module có màn).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.

### Module `pos` — danh mục, giá theo chi nhánh, tồn của chi nhánh; ca bán và báo cáo (NT-BH-006, NT-BH-007) <!-- [2026-11-12 07:20 PM Võ Hoàng] POS-CATALOG — module pos đợt danh mục / ca bán (đóng góp) -->

- **Thêm:** `GET /api/v1/m/pos/catalog/snapshot | /catalog/search | /catalog/barcode/:code` — danh mục bán của chi nhánh, giá trọn từng ĐVT đọc từ `bizcity_read.branch_prices` (luật DM14 ở Core), thuế suất, Biến thể, Gửi lên thuế, mã vạch; `GET /stock` — tồn của chính chi nhánh (`bizcity_read.stock_on_hand`). Bootstrap trả `catalogVersion` để máy biết khi nào kéo lại.
- **Thêm:** ca bán `GET /shifts/current`, `POST /shifts/open`, `POST /shifts/close` (bảng `mod_pos.shifts`, migration module 0004; một ca mở mỗi chi nhánh; chốt ca: tiền phải có, đếm được, chênh lệch, biên bản; còn đơn chờ trả tiền thì phải chốt bất chấp + lý do). Bootstrap trả ca đang mở. `GET /reports/orders` (danh sách đơn, tổng của cả kết quả lọc), `GET /reports/dashboard` (đơn, doanh thu, trả, thuần; theo hình thức, nguồn bán, giờ; mặt hàng bán chạy).
- **Thay đổi định khoản:** không — chốt ca không lập chứng từ (NT-BH-007 Q1 chờ phòng kế toán).
- **Nâng cấp cần làm:** `module migrate pos` (migration module 0004, cấp quyền đọc 2 khung nhìn mới khai ở `data.reads`).
- **Bảo mật:** phạm vi chi nhánh của người dùng chưa thi hành ở Core (PHASE-028 W3) — module lọc theo chi nhánh của yêu cầu; không có đường đọc tồn chi nhánh khác.

### Module `pos` — sự kiện cho bản sao sổ ở website; app `tgs-wp` <!-- [2026-11-12 06:45 PM Võ Hoàng] POS-MIRROR — module pos đợt bản sao sổ (đóng góp) -->

- **Thêm:** module `pos` phát `pos.order.recorded`, `pos.return.recorded`, `pos.order.cancelled` (outbox, cùng giao dịch với chứng từ; kèm bản chụp đơn / phiếu và tên thu ngân). Manifest `events.emits`, năng lực `events.outbox`.
- **Thêm:** app Core `tgs-wp` (`apps/api/src/ung-dung/tgs-wp`, ADR-0011 mức 2) nhận ba sự kiện trên qua webhook ký HMAC — website TGS ghi bản sao một chiều vào `local_ledger` (sổ chính chỉ ghi ở kế toán). Đơn vị phải kết nối app (Ứng dụng → Kết nối) để có việc giao.
- **Đổi:** địa chỉ webhook của app đặt được theo môi trường: biến `APP_WEBHOOK_URL_<KHOÁ>` (khoá viết hoa, `-` → `_`) đè `app.webhook.url` của manifest; vẫn qua kiểm https / localhost của `appManifestProblems`.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** đặt `APP_WEBHOOK_URL_TGS_WP` = `https://<website>/wp-json/tgs-pos/v1/ketoan-events`; kết nối app `tgs-wp` ở từng đơn vị, chép bí mật webhook (chỉ hiện một lần) vào `TGS_KETOAN_WEBHOOK_SECRET` của website.
- **Bảo mật:** chữ ký `Bizcity-Signature` (HMAC-SHA256, bí mật riêng từng đơn vị × app), website từ chối lệch giờ > 5 phút; `Idempotency-Key` = id sự kiện.

### Khung nhìn giá bán theo chi nhánh và tồn theo chi nhánh; mã lỗi ca bán (module pos, phiếu NT-BH-006 / 007) <!-- [2026-11-12 06:30 PM Võ Hoàng] POS-CATALOG — phần Core cho module pos (đóng góp) -->

- **Thêm:** khung nhìn `bizcity_read.branch_prices` — giá trọn một ĐVT theo chi nhánh đã áp luật DM14 (hàng chính: bảng giá công ty; hàng thường: bảng giá gán cho chi nhánh, ô trống lấy công ty; chi nhánh chưa gán / bảng giá ngừng dùng: công ty), `price_source` = `branch` / `company`; và `bizcity_read.stock_on_hand` — tồn theo chi nhánh × kho × `item_id` (ĐVT nhỏ nhất). Migration 0109, chữ chốt BIZCITY-DATA §8 bổ sung 2026-11-12.
- **Thêm:** `ERROR_REASONS` thêm `POS_SHIFT_ALREADY_OPEN`, `POS_SHIFT_CLOSED`, `POS_SHIFT_BLOCKED` (BIZCITY-ERRORS 1.9.0-draft §4c).
- **Sửa:** dòng chú thích họ mã W2 trong `errors.ts` đúng khuôn dấu (SC-SIG-2).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0109. Module đọc hai khung nhìn mới phải khai ở `data.reads` của manifest (quyền cột được cấp lúc `module migrate`).
- **Bảo mật:** `security_invoker` (RLS bảng gốc), trigger chặn ghi. Phạm vi chi nhánh của người dùng chưa thi hành ở Core (PHASE-028 W3): module lọc theo chi nhánh của yêu cầu.
### Khung nhìn mặt hàng có ô Biến thể / Gửi lên thuế; họ mã lỗi `POS_*` (đề xuất P-MP-5, P-MP-6 của module pos) <!-- [2026-11-10 04:10 PM Võ Hoàng] POS-W1 — phần Core cho module pos (đóng góp) -->

- **Thêm:** `ERROR_REASONS` thêm 28 mã `POS_*` của module `pos` — 17 mã đợt W1 (BIZCITY-ERRORS 1.7.0-draft §4c) và 11 mã hoàn / đổi / huỷ đợt W2 (1.8.0-draft) (R-ERR-6 / R-ERR-11): dữ liệu kèm lỗi đặt cạnh `reason`, danh sách ở `items`.
- **Đổi:** `POST /api/v1/auth/wp-sso` nhận cả quyền do module khai trong vé (manifest `permissions[]`, vd `pos:sell`), lọc bằng `isKnownPermission` như lúc đọc phiên; trước đây chỉ giữ quyền Core nên module không có quyền riêng qua đăng nhập WP (đề xuất P-MP-7). Test `wp-sso-quyen-module.test.ts`.
- **Đổi:** khung nhìn `bizcity_read.products` thêm `variant_code`, `send_to_tax` (migration 0102, thêm cột cuối, cùng khuôn 0044 / 0070; ADR-0026) — module biết hàng Nội bộ / không gửi thuế mà không đọc chữ cuối mã. Kiểu ở `packages/platform/src/db/types.ts`; test `read-views.test.ts`.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0102 (số lấy lúc gộp).
- **Bảo mật:** khung nhìn giữ `security_invoker` (RLS bảng gốc) và trigger chặn ghi. Vé WP vẫn bỏ quyền lạ (không có trong Core, không thuộc module đang bật).

### Module `pos` W2 — hoàn hàng, đổi hàng, huỷ đơn, tra đơn, khách hàng (NT-BH-005) <!-- [2026-11-11 03:30 PM Võ Hoàng] POS-W2 — module pos đợt W2 (đóng góp) -->

- **Thêm:** `POST /api/v1/m/pos/returns` (phiếu trả → chứng từ `sale_return` nối đơn gốc, trả tiền mặt / chuyển khoản), `POST /exchanges` (`sale_return` không trả tiền + `sale` mới có `offsets` đối trừ, cùng giao dịch), `GET /returns`, `GET /orders/:id/returnable`, `GET /orders/lookup`, `POST /orders/:id/cancel` (đơn chờ thanh toán; đơn hoàn tất → `POS_CANCEL_COMPLETED`), `GET /customers`, `/customers/lookup`, `/customers/:id/orders`. Quyền mới `pos:return`, `pos:cancel`. Migration module `0003` (`returns`, `return_lines`, cột huỷ của `orders`). Họ 11 mã `POS_*` (BIZCITY-ERRORS 1.8.0-draft). Chứng từ mẫu `examples/sale-return-tien-mat.json`.
- **Đổi:** phần tính đơn nhận đổi hàng (phần `doi_tru` không phải tiền thu, thành `offsets`; đơn mới không rẻ hơn hàng trả); thân "nhận đơn" tách ra `api/order-service.ts` dùng chung cho đơn thường và đơn đổi hàng.
- **Sửa:** không.
- **Thay đổi định khoản:** không (`sale_return` theo gói định khoản mặc định: hàng bán bị trả lại 52131, thuế 33311, trả tiền một bút toán riêng; giá vốn hoàn do Kernel tính theo đơn giá tháng bán gốc).
- **Nâng cấp cần làm:** `module migrate pos` (0003) → `module sync`.
- **Bảo mật:** quyền riêng `pos:return` / `pos:cancel`; tìm khách chỉ đọc `bizcity_read.partners` (RLS theo đơn vị).

### Module `pos` W1 — đơn bán tại quầy từ máy bán POS vào sổ <!-- [2026-11-10 02:30 PM Võ Hoàng] module pos W1 (đóng góp) -->

- **Thêm:** module `modules/pos` (ADR-0024): `GET /api/v1/m/pos/bootstrap`, `POST /api/v1/m/pos/sequences/reserve`, `POST /api/v1/m/pos/orders` (đơn → chứng từ `sale` qua `ctx.ledger.submit`, cùng giao dịch với đơn), `GET /api/v1/m/pos/orders/:id` (id đơn, hoặc mã phiếu kèm `branch`). Đợt W1 nhận tiền mặt, chia tiền, giảm tay; khuyến mại, quà, điểm, QR, ghi nợ, hàng 0đ không gửi thuế (bill Z) chặn rõ `POS_NOT_SUPPORTED_YET`. Dòng chứng từ mang `itemId`, đơn giá chưa thuế trước giảm và `discount` tách riêng; dòng đơn lưu ở `mod_pos.order_lines` theo `item_id`. Gửi lại cùng id đơn mà khác nội dung → `POS_ORDER_ID_REUSED`; hai máy gửi đồng thời không ra lỗi CSDL thô. Chứng từ mẫu `modules/pos/examples/` (AC-6). Phiếu nghiệm thu [NT-BH-004](docs/nghiem-thu/ban-hang/NT-BH-004-pos-don-ban-tai-quay.md).
- **Đổi:** không.
- **Sửa:** không.
- **Thay đổi định khoản:** không (chứng từ `sale` theo gói định khoản mặc định, không `reasonCode` riêng).
- **Nâng cấp cần làm:** cần mục Core ở trên (0102); `module migrate pos` (0001, 0002) → `module sync` → `module activate pos`.
- **Bảo mật:** module chỉ đọc `bizcity_read.*` (RLS theo đơn vị); mọi action dùng quyền riêng `pos:sell` (manifest) — phiên thu ngân không cần `documents:write`, gọi chứng từ của Core bị 403. Số điện thoại khách mới nằm trong `input` của bằng chứng: Core chưa che dữ liệu cá nhân trong bằng chứng (STD-DATA-10, đề xuất P-MP-9).
### Hồ sơ in: thông tin đơn vị, người ký, ngày ký (HT16) <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/11 (đóng góp) -->
- Màn **Hệ thống → Báo cáo, chứng từ (HT16)**: thông tin đơn vị in lên mọi báo cáo, chứng từ (tên, địa chỉ, MST, điện thoại, email, website, tài khoản ngân hàng, logo — từng dòng ẩn / hiện, căn lề), người ký theo chức danh (tiêu đề + tên), ngày ký theo cuối kỳ / ngày chứng từ; đơn vị nhiều chi nhánh đặt riêng được từng chi nhánh.
- Bảng `print_profiles` (migration 0103), API `/api/v1/print-profile`, khai báo một nơi ở `packages/contracts/src/print-profile.ts`.

### Thêm nhanh chi nhánh, phân kho ngay trên phiếu <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/10 (đóng góp) -->

- **Thêm:** ô chọn chi nhánh trên form có + / F9 thêm nhanh chi nhánh (tự chọn sau khi ghi); phiếu mua (MH11) ô Phân kho và Kho nhận hàng chọn theo chi nhánh đang chọn, có + thêm phân kho.
- **Thay đổi định khoản:** không.

### Hệ thống tài khoản theo chuẩn; báo lỗi tại ô cho mọi hộp thoại <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/08, 09 (đóng góp) -->

- **Thêm:** ACC1 làm lại: danh sách 6 cột (Số TK, Tên, Tính chất, Tên tiếng Anh, Diễn giải, Trạng thái), cây ⊞ / ⊟, Nhân bản, Ngừng / Dùng lại, Xuất Excel đúng mẫu "DANH SÁCH HỆ THỐNG TÀI KHOẢN", Nhập Excel cùng bộ cột. Tài khoản có Diễn giải (migration 0101).
- **Thêm:** mọi hộp thoại (danh mục, chứng từ): bấm Ghi / Ctrl + S hoặc bấm nút Ghi đang mờ mà ô bắt buộc còn trống → ô viền đỏ, chữ đỏ dưới ô, chân hộp thoại liệt kê ô thiếu.
- **Thêm:** lỗi máy chủ trả về gắn vào đúng ô (máy chủ trả thêm `error.fields` cho lỗi kiểm dữ liệu); màn phiếu mua (MH11) cũng tô đỏ ô đầu phiếu và ô dòng hàng lỗi khi bấm Ghi / Gửi duyệt / Duyệt.
- **Thay đổi:** form tài khoản bỏ các ô tích không có tác dụng (TK ngoại tệ, thuế GTGT, vay, tài sản, sổ cái, giá thành, công nợ nội bộ) — dữ liệu giữ nguyên; "Đối tượng" gộp theo dõi đối tượng + ghi nhận công nợ (cùng tác dụng).
- **Thay đổi định khoản:** không.

### Lưu bộ tham số báo cáo <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/07 (đóng góp) -->

- **Thêm:** đầu bảng tham số 34 báo cáo: chọn bộ đã lưu, lưu bộ có tên, đặt bộ mặc định khi mở báo cáo; kỳ chọn nhanh (Tháng này…) lưu theo kỳ, tự đổi theo ngày mở.
- **Thay đổi định khoản:** không.

### Dán từ Excel (Ctrl + V) vào lưới chứng từ <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/06 (đóng góp) -->

- **Thêm:** dán nhiều ô từ Excel vào lưới phiếu thu / chi / báo có / báo nợ, phiếu kế toán (TK Nợ – TK Có – Số tiền thành dòng + đối ứng), chứng từ mua (qua bộ kiểm Nhập Excel dòng hàng), mẫu phiếu.
- **Sửa:** ô chọn mã — Esc khi danh sách gợi ý đang mở không còn thoát cả phiếu / xoá mã đang chọn; gõ nhanh hay quét mã rồi Enter không lấy nhầm dòng gợi ý đầu.
- **Thay đổi định khoản:** không.

### Nhập Excel: nhóm hàng (cây cha – con) <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/03 §6 (đóng góp) -->

- **Thêm:** TI14 / DM11 nhập nhóm hàng: nhóm cha theo mã hoặc tên, kiểm vòng lặp, mã ngắn theo cấp, ghi cha trước con.
- **Thay đổi định khoản:** không.

### Nhập Excel: tồn kho đầu kỳ, tồn max <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/03 §5 (đóng góp) -->

- **Thêm:** TI14 thêm loại *Tồn kho đầu kỳ (số lượng)* (Kho × Mã hàng × SL, so với tồn sổ → phiếu điều chỉnh mỗi kho) và *Tồn max*, dùng API khởi đầu có sẵn.
- **Thay đổi định khoản:** không (phiếu điều chỉnh kho như cân tồn MH20).

### Chuyển kho: chi tiết dòng hàng bên dưới, nhận đủ hàng loạt <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/05 (đóng góp) -->

- **Thêm:** KHO01: nửa dưới hiện dòng hàng của phiếu đang chọn; cột Chọn và nút **Nhận đủ … phiếu đã tích** cho thủ kho nhập.
- **Thay đổi định khoản:** không.

### Nhập Excel phiếu thu / chi / báo có / báo nợ / phiếu kế toán + ghi sổ hàng loạt <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/03 §4 (đóng góp) -->

- **Thêm:** trình nhập Excel 5 loại phiếu: dòng cùng số chứng từ là một phiếu; bước kiểm ghi sổ thử rồi huỷ; phiếu nhập vào ở trạng thái chờ duyệt (chưa có bút toán).
- **Thêm:** API `POST /api/v1/vouchers/import` (dryRun).
- **Đổi:** danh sách phiếu tiền hiện cả phiếu chờ duyệt (chữ cam, cột Trạng thái); nút **Ghi sổ** ghi hàng loạt phiếu đã tích; nút Nhập Excel trên thanh nút.
- **Thay đổi định khoản:** không (bút toán như lập phiếu tay, ghi khi duyệt).

### Nhập Excel số dư tài khoản đầu kỳ <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/03 §3 (đóng góp) -->

- **Thêm:** trình nhập Excel loại *Số dư tài khoản đầu kỳ* (TI14, nút Nhập từ Excel ở ACC15): mỗi chi nhánh một phiếu số dư; kiểm trước tài khoản, đối tượng, cân Nợ – Có, chi nhánh đã có phiếu.
- **Thêm:** API `POST /api/v1/partners/exists` (mã đối tượng chưa có, chỉ đọc).
- **Thay đổi định khoản:** không.

### Danh sách phiếu tiền dạng trên – dưới <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/05 (đóng góp) -->

- **Thêm:** thẻ chỉ số trên danh sách phiếu tiền: tổng tiền trong kỳ, số phiếu, tồn quỹ tiền mặt / số dư tiền gửi đến hôm nay.
- **Đổi:** Phiếu thu / chi / báo có / báo nợ / phiếu kế toán: bấm một lần chọn phiếu và xem dòng hạch toán ở nửa dưới; bấm đúp để mở phiếu (trước: bấm một lần là mở).
- **Thay đổi định khoản:** không.

### Bảng tham số báo cáo dạng ngăn kéo bên phải <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/04 (đóng góp) -->

- **Đổi:** ở giao diện Xanh, bảng lọc của sổ / báo cáo / danh sách chứng từ thành ngăn kéo bên phải (nút **Chọn tham số**), báo cáo rộng trọn màn, có dòng tóm tắt tham số; bấm Tìm kiếm thì ngăn tự đóng. Nút **Ghim bên trái** / **Bỏ ghim** để đổi (nhớ theo máy).
- **Đổi:** bảng bấm dòng để mở chứng từ hiện ô Số chứng từ như liên kết.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** kéo ảnh web mới.

### Nhập Excel dùng chung 4 bước (TI14) <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/03 (đóng góp) -->

- **Thêm:** màn **TI14 Nhập dữ liệu từ Excel** và trình nhập 4 bước dùng chung (chọn tệp + tải mẫu, ghép cột tự động + ngầm định, kiểm tra từng dòng trước khi ghi + tải tệp lỗi, kết quả) cho Khách hàng, Nhà cung cấp, Mặt hàng, Kho; nút **Nhập Excel** ở các danh mục đó.
- **Thêm:** API `POST /api/v1/partners/import` (`dryRun`, `mode` create / update / both): mã trống tự cấp theo dãy của nhóm, MST không trùng, mỗi dòng một savepoint.
- **Đổi:** danh mục Mặt hàng dùng trình nhập mới thay hộp nhập cũ.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** kéo ảnh api và web mới.

### Giao diện Xanh, thêm nhanh danh mục ngay trên chứng từ (cập nhật trải nghiệm đợt 1) <!-- [2026-11-11 Nguyễn Văn Thủy] docs/cap-nhat-ux/01 (đóng góp) -->

- **Thêm:** giao diện Xanh (mặc định; avatar → Dùng giao diện cổ điển để quay lại): thanh trên trắng, menu trái nền tối, tiêu đề bảng xanh xám.
- **Thêm:** nút **Thêm nhanh** và mục **Hay dùng** đầu menu trái; màn danh sách nhận `?them=1` để mở sẵn form thêm mới.
- **Thêm:** ô chọn khách hàng / NCC / mặt hàng trên chứng từ có nút **+** và **F9** thêm ngay, ghi xong tự điền mã; danh sách xổ dạng bảng (MST, địa chỉ, điện thoại / ĐVT, **Tồn**); ô kho có nút + thêm kho cho chi nhánh.
- **Thêm:** thẻ chỉ số trên danh mục Đối tượng (nợ quá hạn, tổng nợ) và Mặt hàng (còn hàng, hết hàng, âm kho); cột **Chức năng** (Lập phiếu bán / Lập phiếu nhập) ở danh mục Đối tượng.
- **Thêm:** phiếu bán / trả lại: **Chưa thu tiền / Thu tiền ngay** ở đầu phiếu.
- **Thêm:** API `GET /api/v1/inventory/stock-counts`; `GET /api/v1/inventory/items` nhận `branchCode`, trả `stock`.
- **Đổi:** form chứng từ gần toàn màn, tổng tiền chữ lớn góc phải, chân Thoát · Ghi và thêm mới · Ghi, **Ctrl + S = Ghi**; phiếu chưa duyệt chữ **cam** (trước: mờ); nút Thêm của danh sách là nút chính; ô **Kỳ** có thêm Hôm qua, Tuần này, Cả tháng / quý / năm; danh sách trống có nút Thêm; trang Quy trình của nhóm có cột Báo cáo.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** kéo ảnh api và web mới.

### Bản cài biết kết quả bộ kiểm của chính nó (PHASE-034 S034-11) <!-- [2026-11-11 04:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — S034-11 -->

- **Thêm:** dựng ảnh api tự chạy bộ kiểm tĩnh (lane selfcheck) trên mã của commit và đóng gói kết quả vào ảnh (`build/scoreboard.json`); check đỏ không chặn dựng ảnh.
- **Thêm:** thẻ *Cổng & bộ kiểm* hiện kết quả từng check CI của bản dựng; `GET /api/v1/system/gates` trả `ciRun`.
- **Nâng cấp cần làm:** kéo ảnh api mới. Dựng ảnh lâu hơn vài giây (chép cả repo vào giai đoạn `conformance`).

### HT10: chạy công cụ nhà phát triển ngay trong thẻ, In cả năm thẻ (PHASE-034 B5b · S034-12) <!-- [2026-11-11 03:55 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B5b, S034-12 -->

- **Thêm:** thẻ *Nhà phát triển* có nút **Chạy ở đây**: mở đúng màn của công cụ (Toàn vẹn, Sự kiện, Ghi sổ…) ngay dưới bảng; cần quyền Nhà phát triển.
- **Thêm:** nút **In cả năm thẻ** ở Hệ thống → Trụ cột & mức đạt: in năm thẻ nối nhau, mỗi thẻ một trang.
### Bỏ màn Thiết kế hạch toán (ACC92): tài khoản khai một nơi ở Tài khoản ngầm định (ACC41) (PHASE-026) <!-- [2026-11-11 Nguyễn Văn Thủy] PHASE-026 — bỏ ACC92 (đóng góp) -->

- **Đổi:** ACC41 là nơi duy nhất khai tài khoản: dòng có sẵn theo loại chứng từ; dòng thêm theo **Loại hàng** / **Biến thể**, một hộp Thêm / Sửa (dựa trên dòng gốc, TK Nợ / Có điền sẵn). Dòng khớp nhiều điều kiện hơn thắng.
- **Đổi:** nhận / xuất quà ở Mua hàng: dòng định khoản luôn theo tài khoản ở Cài đặt Mua hàng (đổi cài đặt thì đổi theo).
- **Gỡ:** màn ACC92 (đề xuất / duyệt / ngừng quy tắc, chạy thử, sơ đồ dây chuyền, đổi nhóm hạch toán hàng loạt, lịch sử); API `/api/v1/posting-rules` (trừ `options`, `defaults`), `/api/v1/posting-flow/*` (trừ `screens/:key/reasons`); `simulatePosting` của lõi; thư viện `@xyflow/react`.
- **Thay đổi định khoản:** không đổi bút toán: quy tắc đang áp trong CSDL vẫn được lõi đọc.
- **Nâng cấp cần làm:** kéo ảnh api, web mới.

### Thẻ Cổng & bộ kiểm đủ: trụ cột, test của từng mã; trigger CSDL và bộ kiểm CI có sổ (PHASE-034 B3b, S034-6) <!-- [2026-11-11 02:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B3b -->

- **Thêm:** `docs/standard/cong-kiem.json` (`bizcity_gates@1`): họ mã → trụ cột (sửa tay) và phần sinh từ repo bằng `scripts/cong-kiem.mjs` (test của mã, mọi check SC-* / DG-*, mọi trigger CSDL); phép kiểm SC-GATE-1.
- **Đổi:** `GET /api/v1/system/gates` trả thêm `pillars`, `tests`, `score` cho từng mã; cổng *Trigger CSDL* và *Bộ kiểm CI* có dữ liệu. Thẻ Cổng & bộ kiểm có cột Test, Trụ cột; mức mỗi mã đủ bốn ý.
- **Nâng cấp cần làm:** kéo ảnh api mới (ảnh chép thêm `docs/standard/cong-kiem.json`).

### HT10 có dòng tổng: năm con số nhìn cả Core (PHASE-034 B6, S034-10) <!-- [2026-11-11 01:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B6 -->

- **Thêm:** đầu màn Hệ thống → Trụ cột & mức đạt có dòng tổng: Tiêu chí · Nền móng · Cổng & bộ kiểm · Bộ máy · Công cụ dev; bấm số để mở thẻ. Không đổi API.

### Thẻ Nhà phát triển ở HT10: tiến độ chín công cụ dev theo sáu tiêu chí sinh từ mã (PHASE-034 B5a, S034-8) <!-- [2026-11-11 12:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B5a -->

- **Thêm:** `docs/standard/cong-cu-dev.json` (`bizcity_devtools@1`), `scripts/cong-cu-dev.mjs` sinh tiêu chí T1..T6 từ repo, phép kiểm SC-DEV-2, `GET /api/v1/system/dev-tools` (chỉ đọc).
- **Thêm:** thẻ *Nhà phát triển* ở Hệ thống → Trụ cột & mức đạt: bảng công cụ × tiêu chí, nút Mở công cụ.
- **Nâng cấp cần làm:** kéo ảnh api mới (ảnh chép thêm `docs/standard/cong-cu-dev.json`).

### Khách trả hàng lấy đúng giá vốn lúc bán (PHASE-032 B3, S032-17) <!-- [2026-11-11 12:15 AM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B3: khách trả hàng lấy đúng giá vốn lúc bán -->

- **Đổi:** phiếu khách trả hàng của lần bán **tháng trước** hoàn giá vốn theo đơn giá bình quân **tháng bán gốc** (chứng từ gốc qua `originalDocKey`), và vào công thức đơn giá tháng trả như một dòng nhập. Phiếu trả **không có gốc** hoàn theo đơn giá bình quân tồn đầu kỳ trả (mặc định tạm Q032-5). Trả trong cùng tháng bán: như cũ.
- **Thay đổi định khoản:** K2 — số tiền dòng *Nợ TK kho / Có TK giá vốn* của phiếu khách trả khác tháng bán (và đơn giá bình quân tháng trả) đổi khi **tính lại giá vốn** từ bản này. Tháng đã tính trước không tự đổi; tháng chưa khoá muốn áp thì bấm tính lại giá vốn.
- **Thêm:** test `apps/api/test/tra-hang-gia-von-goc.test.ts` (G1: hoàn 500.000; giá trị tồn = số dư TK 156).
- **Sửa:** không. **Nâng cấp cần làm:** không (không migration). **Bảo mật:** không.

### Thẻ Bộ máy ở HT10: 13 engine của Core, mức đo từ mốc việc (PHASE-034 B4, S034-7) <!-- [2026-11-10 11:58 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B4 -->

- **Thêm:** `docs/standard/bo-may.json` (`bizcity_engines@1`) và `GET /api/v1/system/engines` (chỉ đọc): mỗi bộ máy có lớp, hợp đồng, mã, test, mã kiểm phát ra, và mốc việc — trạng thái mốc đọc từ bảng việc, không gõ tay.
- **Thêm:** thẻ *Bộ máy* ở Hệ thống → Trụ cột & mức đạt; phép kiểm SC-ENG-1 giữ sổ bộ máy khớp repo.
- **Nâng cấp cần làm:** kéo ảnh api mới (ảnh chép thêm `docs/standard/bo-may.json`, `docs/phases/bang-viec.json`).

### Thẻ Cổng & bộ kiểm ở HT10 có dữ liệu thật (PHASE-034 B3a, S034-5) <!-- [2026-11-10 11:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B3a -->

- **Thêm:** `GET /api/v1/system/gates` (chỉ đọc, `bizcity_gates@1`): mã kiểm của Core theo cổng (A · B · Commit Guard · L · tự chẩn đoán L1/L3/L5), mỗi mã có cách sửa / phương án chưa, điều kiện khoá sổ, kết quả lượt chẩn đoán gần nhất của đơn vị; Cổng C, khoá kỳ, trigger CSDL, bộ kiểm CI hiện dòng giữ chỗ.
- **Thêm:** thẻ *Cổng & bộ kiểm* ở Hệ thống → Trụ cột & mức đạt đọc API này.

### HT10 có năm thẻ: Tiêu chí · Nền móng · Cổng & bộ kiểm · Bộ máy · Nhà phát triển (PHASE-034 B2, S034-4) <!-- [2026-11-10 10:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B2 -->

- **Thêm:** Hệ thống → Trụ cột & mức đạt có thêm ba thẻ *Cổng & bộ kiểm*, *Bộ máy*, *Nhà phát triển* (hiện "sắp có", nói rõ nguồn dữ liệu và bước làm). Năm thẻ dùng chung một thanh mức đạt.
- **Đổi:** bản cài thiếu tệp nguồn của bảng (`tru-cot.json`, `nen-mong.json`) thì màn nói cách sửa (cập nhật bản cài) thay cho câu lỗi "Không tìm thấy".

### Thẻ Nền móng ở HT10 chạy trên bản cài Docker (PHASE-034 B1, S034-3) <!-- [2026-11-10 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B1 -->

- **Sửa:** ảnh api chép `docs/standard/nen-mong.json`. Trước đây thẻ *Nền móng* ở Hệ thống → Trụ cột & mức đạt (HT10) báo "Không tìm thấy bản đồ nền móng" trên bản cài Docker (chạy dev thì đúng).
- **Thêm:** luật R-REL-11 và phép kiểm SC-REL-3: tệp `docs/` mà mã đọc lúc chạy phải có trong repo và có `COPY` trong giai đoạn chạy của `docker/api.Dockerfile`.
- **Nâng cấp cần làm:** kéo ảnh api mới (`scripts/cap-nhat.sh`).

### PHASE-032 W0 — Inventory Engine: kho · lô · giá vốn liên tục (ADR-0033 chấp nhận) <!-- [2026-11-09 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — W0 tài liệu -->

- **Thêm:** [PHASE-032](docs/phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/README.md) (master plan, kiến trúc tổng thể, mã hàng ≠ mã tài khoản, FIFO / FEFO, chín tình huống vàng, checklist, kế hoạch kiểm thử / PR, bản mẫu `inventory-engine.html`); [ADR-0033](docs/adr/ADR-0033-inventory-engine-gia-von-kho.md) **chấp nhận** 2026-11-09, làm theo chín bước thắng nhỏ B1..B9; quyết định D032-11 (chặn cứng hẹp), D032-12 (R-DIAG-10..16, mở rộng không thêm hợp đồng), D032-13 (HT08 thành Bàn làm việc kế toán); luật [R-INV](docs/rules/RULE-INVENTORY.md) và R-ITEM-10 (mã hàng ≠ mã tài khoản); hợp đồng [`bizcity_inventory@1`](docs/contracts/BIZCITY-INVENTORY-v1.md) 0.1.0-draft; hướng dẫn tính giá vốn và nghiệp vụ 11 thêm mục *Kiến trúc tổng thể*.
- **Đổi:** CANON §3 thêm dòng R-INV; chỉ mục ADR, phases README.
- **Sửa:** không.
- **Thay đổi định khoản:** không (tài liệu thuần; chưa có mã).
- **Nâng cấp cần làm:** không.
- **Bảo mật:** không.

### Chia nhỏ để chốt — lõi chặt chẽ, cách dùng dễ (CANON v1.6, R-FLOW-9) <!-- [2026-11-09 10:30 PM Johnny Chu - Chu Hoàng Anh] CANON — §0.10, LEAN-8, R-FLOW-9 -->

- **Thêm:** CANON §0.10 và LEAN-8 *Small Wins*; luật [R-FLOW-9](docs/rules/RULE-FLOW.md): master plan mỗi phase có bảng bước thắng nhỏ, mỗi bước một PR và người dùng dùng được ngay; câu hỏi mở dùng mặc định tạm ghi rõ trên màn.
- **Đổi:** phase đang mở bổ sung bảng bước trước khi giữ chỗ đợt kế tiếp. Lõi không nới: chữ chốt, K3, danh sách chặn giữ nguyên.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
- **Bảo mật:** không đổi.

### Lỗi Kernel mang ngữ cảnh chứng từ và phương án khắc phục (PHASE-022 S022-17, RV-R1-06) <!-- [2026-11-10 12:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — S022-17 -->

- **Thêm:** `details.context` (`docKey`, `docType`, `docNo`, `eventId`, `version`, `entryNo`, `period`, `branchCode`, `postingDate`, `step`) và `details.remedy` (`bizcity_remedy@1`, bảng `ERROR_REMEDY`) cho `UNBALANCED_ENTRY`, `PERIOD_LOCKED`, `POSTING_FAILED` và lỗi trigger CSDL (`step = db-trigger`, kể cả `LEDGER_APPEND_ONLY`); `UNBALANCED_ENTRY` thêm `difference`, `PERIOD_LOCKED` thêm `scope` (`period` / `branch` / `doc-type`, `periodRepository.lockScope`). `withErrorContext` (Platform) bổ sung khoá còn thiếu, `postDocumentIn` bọc ngữ cảnh chứng từ. Chữ chốt BIZCITY-ERRORS-v1 §4b (1.4.0-draft). Test `error-context` (6 ca).
- **Đổi:** không đổi mã, HTTP hay `reason`; khuôn cũ giữ (`debit`, `credit`). Lỗi có `details` dạng mảng câu và kết quả nạp theo lô (`IngestResult.error`) chưa mang `context` / `remedy` (§4b mục 6).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
- **Bảo mật:** `context` chỉ có khoá trong danh sách đóng, không SQL, bảng, đường dẫn, dữ liệu cá nhân.

### Tuổi nợ, sổ công nợ theo hạn, lãi lỗ theo hợp đồng và ghi chú dài hạn hiện tên đối tượng đúng ngày (PHASE-029 S029-19 đợt 2e) <!-- [2026-11-09 07:36 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — đợt 2e -->

- **Thêm:** không (dùng `bizcity_entity_attr_at` và `partnerNamesAt` của đợt 1 / 2a). Golden T029-CTL-1..5.
- **Đổi:** tên đối tượng hiện đúng ngày theo chỗ hiện:
  - **tuổi nợ** (`aging`, `aging-due`): tên tại **ngày xem**;
  - **sổ công nợ theo hạn** (`debt-by-term`): dòng đối tượng = tên **cuối kỳ**; dòng từng chứng từ và dòng thanh toán = tên tại **ngày chứng từ** (chứng từ nhập muộn vẫn mang tên đúng tại ngày phát sinh);
  - **lãi lỗ theo hợp đồng** (`profit-by-contract`): tên đối tượng của hợp đồng = tên **cuối kỳ**;
  - **ghi chú chuyển dài hạn** ở bảng cân đối: tên tại **ngày lập bảng**.
  Số tiền và mã đối tượng không đổi.
- **Sửa:** không.
- **Thay đổi định khoản:** không. Không đổi bảng, trigger hay dữ liệu.
- **Nâng cấp cần làm:** không (cần migration 0087 đã chạy).
- **Bảo mật:** không đổi.

### Ngừng chính sách đóng hiệu lực (PHASE-031 S031-31, RV-R1-04) <!-- [2026-11-10 10:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-031 — S031-31 -->

- **Đổi:** `retirePolicy` (Platform) đóng `effective_to` của bản còn mở bằng **ngày ngừng** (tham số `effectiveTo`, mặc định hôm nay; không sớm hơn `effective_from − 1`) cùng lúc chuyển `retired`. Chứng từ có ngày ≤ ngày ngừng vẫn hợp lệ; **sau** ngày ngừng cửa nạp báo **IN-POL-002** (trước đây chứng từ mới trỏ bản đã ngừng không bị báo). Sự kiện `bizcity.policy.retired` thêm `data.effectiveTo`. Chữ chốt: PHASE-031 · 00 §16.
- **Thêm:** test `policy-retire` (6 ca).
- **Sửa:** không.
- **Thay đổi định khoản:** không đổi cách tính; chứng từ gửi sau ngày ngừng của một chính sách đã ngừng nay nhận cảnh báo IN-POL-002 (advice: vẫn ghi sổ; strict: chờ duyệt).
- **Nâng cấp cần làm:** không. Bản đã `retired` trước đây vẫn có `effective_to = NULL` (không có ngày ngừng đáng tin) — việc gỡ nợ là S031-32.
- **Bảo mật:** không đổi.

### Thiết kế hạch toán: lý do theo màn, sơ đồ dây chuyền định khoản (PHASE-026) <!-- [2026-11-10 09:00 PM Nguyễn Văn Thủy] PHASE-026 — thiết kế hạch toán (đóng góp) -->

- **Thêm:** màn **ACC92 Thiết kế hạch toán**: (1) mỗi màn nghiệp vụ gán vài lý do (bảng `screen_reasons`, migration 0095), lý do chọn sẵn; Phiếu thu / chi chỉ hiện lý do đã gán; (2) sơ đồ dây chuyền Chứng từ → Nguồn tài khoản (lý do, nhóm hạch toán, thuế, hình thức, ngầm định) → Bút toán → Sổ cái, đường liền = nguồn đang dùng, nét đứt = nguồn trống / dự phòng, kiểm Nợ = Có, bấm ô để sửa tài khoản qua API cấu hình có sẵn, hiện ảnh hưởng (số mặt hàng, màn, bút toán); (3) đổi nhóm hạch toán hàng loạt theo nhóm hàng có xem trước. (4) thẻ **Lịch sử thay đổi**: mỗi lần lưu lý do, nhóm hạch toán, ngầm định, loại thuế, hình thức, lý do theo màn, đổi nhóm hàng loạt — ai, lúc nào, từng ô trước → sau (`GET /api/v1/posting-flow/history`, đọc nhật ký thao tác, không thêm bảng). API `/api/v1/posting-flow/*`; thư viện sơ đồ `@xyflow/react` 12.10.1.
- **Đổi:** không đổi bộ định khoản: sơ đồ đọc đúng thứ tự tra tài khoản của lõi; test đối chiếu với bút toán thật.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0095 (gán sẵn lý do mặc định cho từng màn).

### Form mặt hàng gọn hơn, tên không trùng, biến thể Cận date (PHASE-026) <!-- [2026-11-10 04:30 PM Nguyễn Văn Thủy] PHASE-026 — rà form mặt hàng (đóng góp) -->

- **Thêm:** tên mặt hàng không được trùng (gộp khoảng trắng, không phân biệt hoa thường, kể cả mặt hàng đã ngừng): `sameNameProduct`, kiểm ở form, Excel, thêm sản phẩm con khi thêm mới / đổi tên; `GET /api/v1/catalog/name-check` để form báo khi gõ. Dữ liệu cũ đã trùng vẫn sửa được ô khác. Biến thể **Cận date** (`expiry`, mã B cũ): hàng sắp hết hạn, giá bán riêng, gửi thuế theo mã cha; migration 0094 chuyển mã B đang có từ `legacy` sang.
- **Đổi:** form DM10: Nhóm → Mã → Tên lên đầu; thêm mới là mã cha (không còn ô Mã hàng cha), mã mới chỉ chữ số; Biến thể có câu giải thích, không chọn được Nội bộ khi đã có nhập xuất và đang gửi thuế; nút Thêm sản phẩm con hiện mờ kèm lý do ở mã còn chữ. Hướng dẫn `mat-hang.md` viết lại phần sinh mã, sản phẩm con.
- **Sửa:** sản phẩm con trước chỉ chặn trùng tên trong cùng họ.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0094.

### Mua hàng đi đúng đường thuế theo mã (PHASE-026) <!-- [2026-11-10 10:30 AM Nguyễn Văn Thủy] PHASE-026 — đường thuế mua hàng (đóng góp) -->

- **Thêm:** `taxPathChecks` (mua-hang-domain): hàng mua có hoá đơn vào mã không gửi thuế → chặn `tax_path_invoice`; hàng / quà không hoá đơn vào mã gửi thuế → chặn `tax_path_gift` (chỉ mã quà cùng họ, chưa có thì báo khai báo danh mục); quà có hoá đơn / xuất quà bằng mã gửi thuế → nhắc `tax_path_invoiced_gift`. `noTaxFamily` gợi ý mã. Kịch bản NT-MH-003, test `mua-hang-duong-thue`.
- **Đổi:** `autoLineType` suy loại dòng theo Biến thể / Loại hàng / Gửi lên thuế của mặt hàng, không theo chữ cuối mã (mã M không còn tự thành quà). Dữ liệu mẫu 25 tình huống: mã quà không hoá đơn khai không gửi thuế.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.

### Khoá ô Gửi lên thuế khi mặt hàng đã có nhập xuất (PHASE-026) <!-- [2026-11-10 09:00 AM Nguyễn Văn Thủy] PHASE-026 — khoá gửi thuế (đóng góp) -->

- **Đổi:** lưu mặt hàng mà làm đổi `send_to_tax` (trực tiếp, hoặc qua đổi biến thể sang / khỏi Nội bộ) khi đã có `inventory_movements` (theo mã hoặc định danh) → 409. `GET /api/v1/catalog/products/:sku` trả `hasMovements`; DM10 khoá ô.
- **Thêm:** `hasMovements()` ở catalog.service. Quy tắc thuế theo mã: tài liệu 14.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.

### Ô Gửi lên thuế trên mặt hàng (PHASE-026) <!-- [2026-11-09 07:30 PM Nguyễn Văn Thủy] PHASE-026 — 0093 (đóng góp) -->

- **Thêm:** cột `products.send_to_tax` (migration 0093), mặc định bật; trigger ép tắt với biến thể không sang thuế (Nội bộ). `sendToTax` ở `PUT /api/v1/catalog/products/:sku`, `POST /api/v1/items/add-child`, danh sách và luồng `/api/v1/catalog/feed/products`. Ô *Gửi lên thuế* ở DM10 (mọi mặt hàng, cả mã cha) và form Thêm sản phẩm con; cột *Gửi thuế* ở danh sách.
- **Đổi:** mã cha không có Biến thể (máy chủ từ chối). Hệ thống bán hàng tách khỏi thuế theo ô này, không theo biến thể.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0093 (thêm cột, tắt gửi thuế cho hàng Nội bộ). Hệ thống bán hàng tự kéo lại danh mục một lượt.

### Sản phẩm con và ô Biến thể, giai đoạn 1 chuyển mã số (PHASE-026) <!-- [2026-11-07 06:20 PM Nguyễn Văn Thủy] PHASE-026 — mã số cha – con GĐ 1 (đóng góp) --> <!-- [2026-11-09 10:00 AM Nguyễn Văn Thủy] PHASE-026 — bỏ khoá tạm, migration 0092 (đóng góp) -->

- **Thêm:** bảng `item_variant_kinds`, cột `products.variant_code` tự điền theo đuôi mã (migration 0092); `POST /api/v1/items/add-child`, `GET /api/v1/items/variant-kinds`; nút Thêm sản phẩm con (tên + Biến thể, chọn được mọi biến thể) và cột Biến thể ở DM10; ô Biến thể sửa được (`variantCode` ở `PUT /api/v1/catalog/products/:sku`); luồng `/api/v1/catalog/feed/products` gửi `variantCode`; bảng Biến thể ở MH26; loại hàng chuẩn. Phương án: `docs/nghiep-vu/12-phuong-an-bo-chu-khoi-ma-hang.md`; xuyên suốt với WordPress: `docs/nghiep-vu/14-ma-so-bien-the-xuyen-suot.md`.
- **Đổi:** MH22 không tự nhận khi NCC dùng lại mã cho hàng khác hẳn, đưa về gợi ý. Đổi mã không làm đổi biến thể (biến thể đi theo mặt hàng). Không gộp hàng Nội bộ với hàng có sang thuế. Bỏ cách tạo mã có đuôi ở DM10 (chọn đuôi, nút Tạo mã có đuôi).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0092. Khoảng 9 giây trên 42.016 dòng; không đổi `updated_at`. Hệ thống bán hàng (tgs_accounting_bridge) tự kéo lại danh mục một lượt để nhận `itemId` và `variantCode`.
### Màn "Sửa đầu bút toán" (SC02) và xác nhận của kế toán trưởng (PHASE-004 S004-16, D004-14, D004-16) <!-- [2026-11-10 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-16 -->

- **Thêm:** `GET /api/v1/ledger/entry-edits` (quyền `ledger:read`) — mọi lần đổi đầu bút toán từ nhật ký của trigger 0089, nguồn **Ứng dụng** / **Ngoài ứng dụng** (ghép `_txid`), cột trước → sau, vai trò / đăng nhập / ứng dụng / máy, trạng thái xác nhận, tóm tắt; lọc ngày hạch toán, nguồn, cột, số bút toán, trạng thái. Action `core.ledger.header-edit-ack` (`POST …/entry-edits/ack`, quyền `periods:lock`, chỉ người dùng, lý do ≥ 10 ký tự): bằng chứng của action là bản ghi xác nhận, chỉ thêm. Màn **SC02** ở menu Kế toán › Định khoản (bộ lọc trên địa chỉ, cột `content_hash` ẩn mặc định). Hướng dẫn `docs/huong-dan/sua-dau-but-toan.md`. Test `entry-edits` (5 ca).
- **Đổi:** chẩn đoán `LEDGER_HEADER_EDIT_UNATTRIBUTED` (và lane DG-LEDGER-5) bỏ lần sửa đã được xác nhận — khoá kỳ hết chặn sau khi kế toán trưởng xem. Màn đặt ở menu Kế toán thay vì Bàn điều tra (D004-14 đổi: kế toán trưởng không có `devtools:read`).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (cần 0089).
- **Bảo mật:** đọc nhật ký theo đơn vị; xác nhận không sửa / xoá dấu vết cũ; khoá API không xác nhận được.

### Nhật ký chi tiền theo khoản mục hiện tên đối tượng lúc ghi (PHASE-029 S029-19 đợt 2d) <!-- [2026-11-09 11:55 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — đợt 2d -->

- **Thêm:** không (dùng cột `partner_name` của migration 0087 / 0090). Golden T029-DIM-1..2.
- **Đổi:** **sổ nhật ký chi tiền theo khoản mục** (ACC75) hiện tên đối tượng **lúc ghi** (tên của dòng Nợ nếu dòng có đối tượng, rồi của đầu bút toán, rồi tên hiện tại): đổi tên đối tượng thì chứng từ cũ, kể cả chứng từ nhập muộn có ngày chứng từ trước ngày đổi tên, vẫn hiện tên cũ. Số tiền và cột khoản mục không đổi.
- **Sửa:** không.
- **Thay đổi định khoản:** không. Không đổi bảng, trigger hay dữ liệu.
- **Nâng cấp cần làm:** không (cần migration 0090 đã chạy).
- **Bảo mật:** không đổi.

### Sổ chi tiết tài khoản và nhật ký chung hiện tên đối tượng lúc ghi (PHASE-029 S029-19 đợt 2c) <!-- [2026-11-09 11:29 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — đợt 2c -->

- **Thêm:** không (dùng cột `partner_name` của migration 0087 / 0090). Golden T029-LED-1..3.
- **Đổi:** **sổ chi tiết tài khoản** và **sổ nhật ký chung** hiện tên đối tượng **lúc ghi** (tên của dòng nếu dòng có đối tượng, rồi của đầu bút toán, rồi tên hiện tại): đổi tên đối tượng thì chứng từ cũ, kể cả chứng từ nhập muộn có ngày chứng từ trước ngày đổi tên, vẫn hiện tên cũ. Mã đối tượng và số tiền không đổi.
- **Sửa:** không.
- **Thay đổi định khoản:** không. Không đổi bảng, trigger hay dữ liệu.
- **Nâng cấp cần làm:** không (cần migration 0090 đã chạy).
- **Bảo mật:** không đổi.

### E1 (điền giá vốn) qua hàm SECURITY DEFINER; ứng dụng không còn sửa trực tiếp số tiền sổ cái (PHASE-004 S004-17, D004-15) <!-- [2026-11-09 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-17 -->

- **Đổi:** migration `0091` — vai trò `ketoan_ledger_cost` (NOLOGIN) sở hữu hai hàm `ledger_fill_cost_lines` / `ledger_fill_entry_totals` (SECURITY DEFINER, `search_path` cố định, `EXECUTE` chỉ cho `ketoan_app`), tự kiểm dòng `cost_fill`, bút toán `posted` không đảo, số ≥ 0, ghi `audit_logs` `ledger.cost_fill`. Trigger sổ cái chỉ cho đổi số tiền khi `current_user = 'ketoan_ledger_cost'` (cờ phiên `ketoan.cost_overwrite` hết tác dụng). `ketoan_app` mất `UPDATE` số tiền: `ledger_lines` chỉ còn cột `item_id`; `ledger_entries` không còn cột `total` (cột mới thêm về sau mặc nhiên không sửa được). `overwriteCostPairs` gọi hai hàm.
- **Thêm:** test `e1-cost-fill` (7 ca: cờ cũ vô tác dụng, qua hàm đổi được và có dấu vết, hàm từ chối dữ liệu sai, không thay / sửa hàm, cân Nợ = Có, đường thật `overwriteCostPairs`).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** người cài đặt cần quyền tạo vai trò `ketoan_ledger_cost`; nếu không migration dừng và in lệnh `CREATE ROLE` để quản trị CSDL chạy trước. Giá trị tiền không đổi; hiệu năng giữ nguyên (cùng `unnest` theo lô 10.000).
- **Bảo mật:** thu hẹp từ "mọi dòng sổ cái, không dấu vết" xuống "chỉ dòng giá vốn chờ, có dấu vết"; hàm là bề mặt mới (không SQL động, kiểm tham số). Chưa được: `ketoan_app` vẫn gọi hàm với số tiền tuỳ ý cho dòng giá vốn chờ (bản chất của việc điền giá vốn).

### Sổ nhật ký hiện tên đối tượng lúc ghi; khung nhìn bizcity_read thêm partner_name (PHASE-029 S029-19 đợt 2b) <!-- [2026-11-09 11:13 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — đợt 2b -->

- **Thêm:** migration `0090_khung_nhin_ten_doi_tuong.sql` — `bizcity_read.ledger_lines` và `bizcity_read.ledger_entries` thêm `partner_name` + `partner_attr_id` ở cuối (`CREATE OR REPLACE VIEW` chỉ thêm cột, giữ thứ tự cột cũ, giữ `security_invoker` và quyền). Báo cáo đọc sổ qua khung nhìn nên đây là điều kiện để đọc được tên lúc ghi của 0087. Golden T029-JNL-1..4.
- **Đổi:** sổ nhật ký **thu / chi tiền** (`cash-journal`), **bán hàng** (`sales-journal`) và **mua hàng** (`purchase-journal`) hiện tên đối tượng **lúc ghi** (tên của dòng nếu dòng có đối tượng, rồi của đầu bút toán, rồi tên hiện tại): đổi tên đối tượng thì chứng từ cũ — kể cả chứng từ nhập muộn có ngày chứng từ trước ngày đổi tên — vẫn hiện tên cũ. Dòng sổ ghi trước 0087 (chưa có tên lúc ghi) vẫn hiện tên hiện tại. Mã đối tượng và số tiền không đổi.
- **Sửa:** không.
- **Thay đổi định khoản:** không. Không đổi bảng, trigger hay dữ liệu.
- **Nâng cấp cần làm:** chạy migration 0090 (đã có 0087 của đợt 1).
- **Bảo mật:** không đổi (khung nhìn giữ `security_invoker`).

### Cảnh báo sửa đầu bút toán ngoài ứng dụng (PHASE-004 S004-15a, D004-13) <!-- [2026-11-09 08:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-15a -->

- **Thêm:** chẩn đoán L3 `LEDGER_HEADER_EDIT_UNATTRIBUTED` (mức **error**, có phạm vi kỳ / chi nhánh): liệt kê bút toán có lần sửa đầu **ngoài ứng dụng** = dòng nhật ký của trigger 0089 (`_source = db`) không có dòng của ứng dụng (`_source = app`) cùng `_txid`. Vì là lỗi L3 mức error nên khoá kỳ chặn như mọi lỗi L3 (kế toán trưởng ghi lý do thì khoá được). Lane DG-LEDGER-5 cùng bộ mã (R-DIAG-9). Test `e2-unattributed-warning`.
- **Đổi:** không. Số đo `bizcity_ledger_header_edit_unattributed_total` và luật cảnh báo là S004-15b (chờ PHASE-018 W6).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (cần migration 0089 đã chạy). Lần sửa trực tiếp trước đây vẫn hiện nếu đã có dòng nhật ký của trigger.
- **Bảo mật:** chỉ đọc `audit_logs` theo đơn vị.

### Báo cáo công nợ hiện tên đối tượng tại ngày kết thúc kỳ (PHASE-029 S029-19 đợt 2a) <!-- [2026-11-09 09:42 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — đợt 2a -->

- **Đổi:** báo cáo **công nợ theo nhân viên** (`GET /api/v1/reports/debt-by-employee`) và **công nợ theo mặt hàng** (`debt-by-item`) hiện tên đối tượng ở tiêu đề theo **tên hiệu lực tại ngày kết thúc kỳ** (`to`), không phải tên hiện tại: đổi tên đối tượng rồi xem báo cáo của kỳ kết thúc trước ngày đổi tên vẫn ra tên cũ, kỳ kết thúc từ ngày đổi tên trở đi ra tên mới. Số liệu và mã đối tượng không đổi. Hàm dùng chung `partnerNamesAt` (`reports/ten-doi-tuong.ts`) cho các báo cáo sau. Golden T029-RPT-1..4.
- **Thêm:** không migration.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (cần migration 0087 của đợt 1 đã chạy).
- **Bảo mật:** không đổi; tra tên lọc theo đơn vị.

### Thực hiện chương trình khuyến mại: `program[]` ở theo dõi chính sách (PHASE-031 W4c, ADR-0031) <!-- [2026-11-09 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W4c -->

- **Thêm:** khoá `program[]` ở `GET /api/v1/policy-tracking` — mỗi *(chính sách, bản)* có chứng từ trong kỳ: số chứng từ áp, **số lượng quà đã tặng theo mặt hàng** (từ các dòng quà nguồn đã gửi trong chứng từ đã ghi sổ), số chứng từ có quà lệch (`IN-POL-004`) và tỉ lệ. Khối *Thực hiện chương trình* ở tab *Theo dõi thực hiện* của màn Chính sách. `bizcity_policy@1` 1.3.0-draft; test T031-PRG-1..5.
- **Đổi:** không. Thêm khoá, không đổi khoá cũ; không migration.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
- **Bảo mật:** chỉ đọc, lọc `tenant_id`; cần `catalog:read`.

### Cửa nạp tính lại quà theo chính sách: `IN-POL-004` (PHASE-031 W2b, ADR-0031) <!-- [2026-11-09 07:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W2b -->

- **Thêm:** mã `IN-POL-004` (L4, cảnh báo, 10 điểm) — tính lại quà theo **đúng bản chính sách nguồn nêu** trên các dòng không phải quà, so với dòng quà nguồn gửi (thiếu / thừa / lệch số lượng), kèm cặp nguồn ↔ tính lại; chỉ khi bản có thật và băm khớp; im lặng khi không tính được. `getPolicyVersion` (đọc một bản kèm nội dung inline) và điểm mở rộng `registerPolicyRecompute` ở `@bizcity/platform/core/policies` — `apps/api` đăng ký hàm tính (`rule-contracts/recompute.ts`) cùng luật với `POST /policies/evaluate`. `bizcity_intake_findings@1` (§3 thêm mã; số phiên bản nâng sau); trang `loi-dau-vao/IN-POL-004.md`; test `intake-policy-recompute.test.ts` (T031-INT-10..14).
- **Đổi:** `policy_check.findings`, khung nhìn `policy_application.codes` và ô *Lệch theo mã* mang thêm mã mới (không đổi mã nào). Chế độ `strict` coi `IN-POL-004` như mọi `IN-POL-*` (chờ duyệt). Mặc định vẫn chỉ cảnh báo.
- **Sửa:** không. Không migration.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
- **Bảo mật:** chỉ đọc; cảnh báo không lộ nội dung chính sách ngoài số lượng quà.

### Màn Chính sách ở Hệ thống (HT15): một trang bốn tab (PHASE-031 W4b, ADR-0031) <!-- [2026-11-09 03:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W4b -->

- **Thêm:** màn *Hệ thống → Chính sách* (HT15, quyền `catalog:read`, `/he-thong/chinh-sach`) với bốn tab: *Chính sách* (các bản, hiệu lực, băm, chứng từ đã áp, khoảng trống), *Chờ kế toán xem* (hàng việc `policy_review` + nút *Đánh dấu đã xem*, ẩn khi thiếu `documents:write`), *Truy vết* (chứng từ → chính sách@bản, băm khớp / lệch, ngày ngoài hiệu lực), *Theo dõi thực hiện* (đạt chính sách, lệch theo mã, độ phủ, độ trễ phiên bản, dòng thời gian, sức khoẻ). Đường dẫn sâu `?xem=truy-vet&chung-tu=<docKey>` để màn khác mở thẳng chuỗi chính sách căn cứ.
- **Đổi:** không. Chỉ dùng API đã có (W2c, W4a); không API mới, không migration. Tỉ lệ `null` hiện "—".
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
- **Bảo mật:** màn chỉ đọc; nút *Đánh dấu đã xem* cần `documents:write` và đi qua action có bằng chứng (W2c).

### Dấu vết ở CSDL cho mọi thay đổi đầu bút toán, kể cả UPDATE viết thẳng (PHASE-004 S004-14, review R1 RV-R1-14) <!-- [2026-11-09 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-14 -->

- **Thêm:** migration `0089_vet_dau_but_toan.sql` — trigger `ledger_entries_header_audit` (`AFTER UPDATE`, chỉ chạy khi cột đổi) ghi một dòng `audit_logs` `ledger.entry.header_update` cho **mọi** thay đổi chín cột `doc_no`, `invoice_no`, `reason_code`, `partner_id`, `description`, `content_hash`, `event_version`, `partner_name`, `partner_attr_id` của bút toán, từ mọi đường kể cả `UPDATE` viết thẳng bằng `ketoan_app`. `before_data` / `after_data` chỉ gồm cột thật sự đổi; `after_data` thêm `_source = db`, `_txid`, `_role`, `_login`, `_app`, `_client`. Nhật ký mức ứng dụng của S004-13 thêm `_source = app` và cùng `_txid` để đối chiếu. Hằng `E2_DB_COLUMNS`; test `e2-db-audit.test.ts` (T004-DB-1…5, phá thử dưới `ketoan_app`: không tắt / gỡ trigger, không xoá / sửa nhật ký) và `e2-header-audit.test.ts` (T004-E2-3 buộc danh sách cột và trigger dấu vết khớp trigger bất biến).
- **Đổi:** nhật ký E2 mức ứng dụng nay mang `_source` và `_txid` trong `after`. Mỗi lần E2 qua ứng dụng có **hai** dòng cùng `_txid` (ứng dụng và CSDL).
- **Sửa:** trước đây `UPDATE ledger_entries SET event_version = NULL` (hay đổi `description`, `partner_id`…) bằng `ketoan_app` được trigger cho phép và không để lại dấu vết. Phát hiện kèm: `partner_name` và `partner_attr_id` (0087) ghi chú "không đổi về sau" nhưng trigger bất biến không ép nên đổi được; chưa đóng băng (chờ chủ S029-19, Q004-9), nay có dấu vết.
- **Thay đổi định khoản:** không (K3 thêm chặt; không đổi dữ liệu, không đổi hành vi ghi sổ).
- **Nâng cấp cần làm:** chạy `npm run db:migrate`. Mỗi lần định khoản lại đổi thông tin đầu sinh thêm một dòng `audit_logs` (sự kiện hiếm). Cảnh báo "sửa ngoài ứng dụng" và bảng theo dõi là S004-15 / S004-16 (chưa có).
- **Bảo mật:** đóng kẽ hở sửa đầu bút toán không để lại dấu vết. Giới hạn: chủ bảng / superuser vẫn tắt được trigger (chẩn đoán `LEDGER_TRIGGERS` phát hiện sau).

### API đọc chính sách: sổ đăng ký, theo dõi thực hiện, truy vết ngược (PHASE-031 W4a, ADR-0031) <!-- [2026-11-09 11:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W4a -->

- **Thêm:** bốn action đọc `catalog:read` — `GET /api/v1/policy-registry` (+ `/:policyId/applications`), `/policy-tracking`, `/policy-lineage` — đọc `policy_registry` và `bizcity_read.policy_application`; hợp đồng `bizcity_policy@1` 1.2.0-draft mục 11. Test `policy-insight.test.ts` (T031-INS-1..6).
- **Đổi:** không. Không migration, không bảng tổng hợp.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
- **Bảo mật:** chỉ đọc, lọc `tenant_id`; khoá API cần `catalog:read`.

### Cập nhật thông tin đầu bút toán (E2) có nhật ký trước / sau (PHASE-004 S004-13, review R1 RV-R1-14) <!-- [2026-11-08 05:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-13 -->

- **Thêm:** `posting.service.ts` ghi nhật ký `ledger.entry.header_update` mỗi khi định khoản lại chỉ đổi thông tin đầu của một bút toán đã ghi (đường E2): `before` / `after` chỉ gồm các cột **thật sự đổi** trong bảy cột `doc_no`, `invoice_no`, `reason_code`, `partner_id`, `description`, `content_hash`, `event_version`; `objectType = ledger_entry`, `objectId` = id bút toán. Hằng `E2_COLUMNS` dùng chung và test `e2-header-audit.test.ts` (T004-E2-1…3) so danh sách đó với trigger `guard_ledger_entry_mutation` trong CSDL.
- **Đổi:** không đổi hành vi ghi sổ, không đổi bút toán, không migration. Trong action nhật ký nằm ở `notes.audit[]` của bằng chứng (ACTION §4.4, phương án C); ngoài action là dòng `audit_logs`.
- **Sửa:** trước đây dấu vết duy nhất của E2 là một con số trong `posting_log` ("cập nhật thông tin đầu M"), không biết cột nào của bút toán nào đã đổi từ giá trị nào.
- **Thay đổi định khoản:** không (K1).
- **Nâng cấp cần làm:** không.
- **Bảo mật:** nhật ký chỉ phủ đường của ứng dụng (`posting.service`). Một câu `UPDATE ledger_entries` viết thẳng bằng vai trò `ketoan_app` vào bảy cột này vẫn được trigger cho phép và **không để lại nhật ký**; chặn hoặc kiểm bằng trigger là câu hỏi Q004-5 của chủ dự án.

### Thuộc tính có hiệu lực của đối tượng / chi nhánh / kho và tên đối tượng lúc ghi trên sổ cái (PHASE-029 S029-19 đợt 1) <!-- [2026-11-08 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — đợt 1 entity_attributes -->

- **Thêm:** migration `0087_thuoc_tinh_thuc_the.sql` — bảng `entity_attributes` (tên, MST, địa chỉ có `version` và hiệu lực; chỉ thêm; nguồn sự thật tại một ngày), trigger đồng bộ ở `partners` / `branches` / `warehouses` (cột trên bảng thực thể vẫn là ảnh chụp hiện hành), hàm `bizcity_entity_attr_at`. `ledger_entries` và `ledger_lines` thêm `partner_name` + `partner_attr_id`: trigger BEFORE INSERT điền tên đối tượng **theo ngày chứng từ** (chứng từ nhập muộn vẫn mang tên đúng tại ngày phát sinh) và bản thuộc tính đã dùng; bút toán đảo mang tên của bút toán gốc. `resolveEntity` trả thêm `attributes` (`attributeId`, `version`, `validFrom`, `validTo`). Golden T029-ECP-P001 và T029-EA-1..8.
- **Đổi:** không đổi báo cáo nào (đợt 2). Dòng sổ đã ghi giữ nguyên, hai cột mới để trống.
- **Sửa:** không.
- **Thay đổi định khoản:** không. Mức K3 (thêm cột + trigger trên `ledger_*`, một người duyệt): cột nullable chỉ thêm, trigger chỉ điền khi INSERT và khi cột rỗng, tên không vào dấu vân tay bút toán. Đường lui: bỏ hai trigger, hai cột mỗi bảng, rồi `DROP TABLE entity_attributes`.
- **Nâng cấp cần làm:** chạy migration 0087 (tự điền phiên bản 1 cho dữ liệu có sẵn, chạy lại an toàn).
- **Bảo mật:** `entity_attributes` có RLS cô lập theo đơn vị như `entity_codes`.

### Sự kiện chính sách qua outbox: `bizcity.policy.published` / `.retired` (PHASE-031 W3b, ADR-0031) <!-- [2026-11-08 11:59 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W3b -->

- **Thêm:** `registerPolicyVersion` phát `bizcity.policy.published` và `retirePolicy` phát `bizcity.policy.retired` qua outbox, cùng giao dịch với việc ghi sổ đăng ký (`data` chỉ định danh + băm + `closes`, không nội dung; `dedupeKey` chống phát đôi). Hợp đồng: `bizcity_event@1` 1.3.0-draft §7, `bizcity_policy@1` 1.1.0-draft §10; test `policy-events.test.ts` (T031-EV-1..5). App ngoài nhận bằng webhook sẵn có (§7a).
- **Đổi:** `retirePolicy` thêm tham số `actor` tuỳ chọn (chữ ký cũ vẫn chạy; thiếu thì tác nhân `system`).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (không migration). POS / sàn muốn nghe sự kiện thì khai `events.subscribes` hai loại mới.
- **Bảo mật:** `data` không chứa nội dung chính sách; người nhận phải có quyền `catalog:read` để tải nội dung.

### Gỡ cờ thoát allow_ledger_purge khỏi trigger sổ cái, thu quyền xoá của ketoan_app (PHASE-004 S004-12, review R1 RV-R1-01) <!-- [2026-11-08 04:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-12 -->

- **Thêm:** migration `0086_go_co_thoat_so_cai.sql` — tạo lại chín trigger bảo vệ sổ (`ledger_entries`, `ledger_lines`, `ledger_links`, `accounting_events`, `accounting_event_versions`) **không còn mệnh đề `WHEN`** theo cờ `ketoan.allow_ledger_purge`; tên trigger và hàm trigger giữ nguyên; `REVOKE DELETE, TRUNCATE` khỏi `ketoan_app` trên sáu bảng sổ (kể cả `posting_log`); tự kiểm cuối dừng migration nếu còn trigger nhắc cờ. Ca phá thử: `app-role.test.ts` (quyền) và `db-rules.test.ts` (đặt cờ rồi DELETE / UPDATE / TRUNCATE đều bị từ chối). Chẩn đoán `LEDGER_TRIGGERS` (DG-DB-2) báo thêm trigger còn nhắc cờ (`cờ thoát:…`).
- **Đổi:** nhóm ngoại lệ E4 của RULE-LEDGER gỡ; SC-KERNEL-4 và `scripts/kiem-chuan.sh` chỉ cho tên cờ ở hai ca phá thử và chẩn đoán. Test cần dọn dòng thử dùng đường của E3 (`SET LOCAL session_replication_role = replica`). `lich-su-chung-tu.test.ts` bỏ ba lần đặt cờ vì `event_version` nằm trong bảy cột E2, đổi được không cần vượt trigger.
- **Sửa:** trước đây cờ là biến của phiên: phiên nào cũng `set_config` được rồi xoá / sửa sổ, và `ketoan_app` có `DELETE` trên các bảng này (0032). Cờ chỉ test dùng.
- **Thay đổi định khoản:** không (K3 **thêm chặt** nên minor; không đổi dữ liệu, không đổi bút toán).
- **Nâng cấp cần làm:** chạy `npm run db:migrate`. Script hay SQL tự viết dùng cờ `allow_ledger_purge` để dọn sổ sẽ không còn hiệu lực: dùng đường E3 (`scripts/xoa-chung-tu.sh`, superuser, có sao lưu). TRUNCATE chưa từng được cấp cho `ketoan_app`; thu thêm cho chắc. Bản cài chưa chạy API bằng `ketoan_app` (PHASE-001 mục 0.7) thì chỉ lớp trigger có tác dụng; chủ bảng / superuser vẫn tắt được trigger (`DISABLE TRIGGER`) — chẩn đoán `LEDGER_TRIGGERS` phát hiện sau đó.
- **Bảo mật:** đóng cửa sau cho phép bất kỳ phiên nào xoá hoặc sửa bút toán chỉ bằng một câu `set_config`.

### SC-PILLAR-1: tiêu chí "đạt" của bảng trụ cột phải có bằng chứng có thật (PHASE-026 S026-15 đợt 1) <!-- [2026-11-08 04:43 PM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-15 -->

- **Thêm:** bộ kiểm **SC-PILLAR-1** (chặn, `tests/conformance/checks/pillar/`): mỗi tiêu chí `status: "dat"` ở `docs/standard/tru-cot.json` phải dẫn tới ít nhất một thứ có thật trong repo (migration, test, mã check, tuyến API, đường dẫn, tên tệp, định danh trong mã) và không dẫn tới thứ đã mất. Tiêu chí có mã check có thật ghi `source = check`, còn lại `manual` (đếm ở ghi chú). Ca mẫu `repo-bad/docs/standard/tru-cot.json`. Dòng SC-PILLAR-1 ở `RULE-QUALITY-GATE`.
- **Đổi:** không. Trên dữ liệu thật 0 phát hiện (27 tiêu chí đạt: 2 `source = check`, 25 `manual`), không thêm nợ baseline.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không.
- **Bảo mật:** không.

### Hàng việc "Chờ kế toán xem" và nút Đánh dấu đã xem (PHASE-031 W2c, ADR-0031) <!-- [2026-11-08 10:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W2c -->

- **Thêm:** migration `0084_xem_lai_chinh_sach`: bảng `policy_review_acks` (bằng chứng đã xem, chỉ thêm, RLS) và nhánh `policy_review` của `bizcity_read.document_queue` — sự việc đã ghi sổ có phát hiện chính sách (IN-POL-*) mà bản kiểm hiện hành chưa ai xem, cờ `policy`, nhóm `pending`. Action `core.queue.policy-review.ack` (`POST /api/v1/queue/policy-review/:eventId/ack`, quyền `documents:write`, `Idempotency-Key`) ghi một dòng bằng chứng; gọi lặp trả kết quả cũ; bản kiểm mới (`checkedAt` đổi) mở lại việc. Test `policy-review.test.ts` (T031-Q-1..5).
- **Đổi:** `QUEUE_SOURCES` thêm `policy_review`, `QUEUE_FLAGS` thêm `policy`; `core.queue.mine` thêm phần `policy` cho người có quyền ghi chứng từ; `core.queue.summary` đếm `policy` theo từng nguồn (`bySource[].policy`), `byFlag` giữ ba khoá cũ.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy `npm run db:migrate`. Sự việc cũ có `policy_check` mang phát hiện sẽ hiện ở hàng việc cho tới khi được đánh dấu đã xem.
- **Bảo mật:** hành động ghi cần `documents:write`; bảng bằng chứng có RLS theo đơn vị và trigger chặn sửa / xoá.

### Xem trước tác động cấu hình nhận scopeId số (PHASE-030, review R1 RV-R1-05) <!-- [2026-11-08 04:07 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — RV-R1-05 -->

- **Thêm:** ca hồi quy T030-CFG-IMP-4 (`apps/api/test/cau-hinh-doi-khoa-a.test.ts`): phạm vi `branch` / `user` với `scopeId` là số được xem trước (200); `scopeId` không phải số vẫn 400.
- **Sửa:** `settingImpact` kiểm `scopeId` bằng `/^d+$/` (thiếu dấu gạch chéo ngược trước chữ d), nên `GET /api/v1/settings/values/:key/impact?scope=branch&scopeId=12` luôn trả 400 "cần scopeId là định danh số". Hàm ghi `setSetting` đã dùng đúng mẫu số; chỉ phần xem trước bị lỗi.
- **Đổi:** không.
- **Thay đổi định khoản:** không (K0, một dòng, không đổi dữ liệu).
- **Nâng cấp cần làm:** không.
- **Bảo mật:** không.

### Mã có phiên bản cho đối tượng / chi nhánh / kho: entity_codes và resolveEntity (PHASE-026 S026-4 đợt 1) <!-- [2026-11-08 04:07 PM Johnny Chu - Chu Hoàng Anh] PHASE-026 — đợt 1 entity_codes -->

- **Thêm:** migration `0085_ma_thuc_the.sql` — bảng `entity_codes` (mã có phiên bản cho partner / branch / warehouse): chỉ thêm, đổi mã = đóng `valid_to` + thêm mã mới, chặn chồng hiệu lực, RLS theo đơn vị. Trigger giữ cột `code` của `partners` / `branches` / `warehouses` khớp ở mọi đường ghi; điền ban đầu từ cột `code` hiện có. `resolveEntity` / `resolveEntities` (mã chính, bí danh, mã ngoài, tra theo ngày), kiểu `EntityRef` / `EntityResolveResult` ở `@ketoan/contracts`. Golden T026-EC-1..9.
- **Đổi:** `id` và `tenant_id` của đối tượng / chi nhánh / kho không đổi được (guard ở CSDL). Xoá thực thể vẫn được, chỉ đóng mã. Kiểu Kysely `LedgerEntriesTable.event_id` thành `string` (S030-41b).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0085 (tự điền mã cho dữ liệu có sẵn, chạy lại an toàn). Đợt này chưa có đơn vị tính, lý do.
- **Bảo mật:** `entity_codes` có RLS cô lập theo đơn vị như `item_codes`.

### Lỗi trigger sổ cái ra đúng mã hợp đồng: không cân, khoá kỳ, sổ chỉ thêm (PHASE-029 S029-33, review R1 RV-R1-02) <!-- [2026-11-08 02:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-33 -->

- **Thêm:** `classifyLedgerTriggerError` (`packages/platform/src/core/errors.ts`) — một nơi nhận ra lỗi trigger sổ cái theo SQLSTATE + câu chữ; `core/http.ts` và `errorCodeOf` (trace) cùng gọi. Golden T029-ERR-1…5 (`apps/api/test/db-error-mapping.test.ts`) dùng lỗi sinh từ trigger thật trên PostgreSQL.
- **Đổi:** theo [BIZCITY-ERRORS-v1](docs/contracts/BIZCITY-ERRORS-v1.md) 1.3.0-draft §5: `23514` + "không cân" → `UNBALANCED_ENTRY` (422); `23514` + `PERIOD_LOCKED:` → `PERIOD_LOCKED` (**409**); `42501` + "chỉ được thêm" → `CONFLICT` (**409**) + `details.reason = LEDGER_APPEND_ONLY`. CHECK / quyền khác vẫn `POSTING_FAILED` (422).
- **Sửa:** trước đây mọi lỗi cân, khoá kỳ và sửa sổ ở tầng CSDL đều ra `POSTING_FAILED` vì trigger ném `23514` / `42501` chứ không phải `P0001` như bảng §5 cũ giả định; bên gọi rẽ nhánh theo `code` không phân biệt được ba trường hợp này.
- **Thay đổi định khoản:** không (K0 cho mã; không đổi migration, không đổi bút toán).
- **Nâng cấp cần làm:** bên tích hợp đang rẽ nhánh theo `POSTING_FAILED` cho lỗi khoá kỳ / sửa sổ cần xử lý thêm `PERIOD_LOCKED` và `CONFLICT` + `LEDGER_APPEND_ONLY` (HTTP 422 → 409). Chưa có tag phát hành nào dùng hành vi cũ.

### Sửa trùng số migration 0080: gói K3 đổi sang 0081 / 0082 (PHASE-029) <!-- [2026-11-08 11:33 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — sửa trùng số 0080 -->

- **Sửa:** PHASE-031 W2a (#159) và gói K3 (#165) cùng merge với số 0080, `main` đỏ `SC-DATA-1`. K3 merge sau nên đổi: `0080_nguoi_tao_su_viec_bat_buoc.sql` → `0081_…`, `0081_khoa_ky_o_csdl.sql` → `0082_…`. `0080_kiem_chinh_sach_su_viec.sql` (W2a) giữ nguyên.
- **Đổi:** `RENAMED` ở `migrate.ts` thêm hai cặp tên: bản cài đã áp tên cũ chỉ ghi nhận tên mới, **không chạy lại** (chạy lại sẽ lỗi vì hàm và trigger đã có). Nội dung hai migration không đổi.
- **Thêm:** hai ca ở `migrate-rename.test.ts` (đã áp tên cũ thì không chạy lại; thư mục không còn số trùng).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy `npm run db:migrate` như thường. Bản cài đã kéo `main` trong khoảng 2026-11-08 và đã áp tên cũ sẽ tự ghi nhận tên mới.
- **Bảo mật:** không.

### Bộ review theo nhịp và bản đồ phase → phiên bản (docs/reviews/, R1 nền móng) <!-- [2026-11-08 12:40 PM Johnny Chu - Chu Hoàng Anh] REVIEW — R1 -->

- **Thêm:** thư mục `docs/reviews/` — tiêu chí 12 trục (thang 0–4, trục cổng A2 · A7 · A12), bảng điểm matrix, bản đồ 31 phase vào sáu phiên bản v0.1.0 → v1.0.0 (đề xuất), bản máy đọc `review-board.json`; biên bản R1 (`main` @ 886f4f95): **ĐẠT có điều kiện 27/48**, 18 phát hiện RV-R1-01…18, trong đó 3 chặn (cờ thoát `allow_ledger_purge` tự bật được; SQLSTATE của trigger bị gộp thành `POSTING_FAILED`; trùng số migration 0080). Nhịp: 3 phase mở mới ⇒ 1 review, trước khi đóng phiên bản.
- **Đổi:** `docs/README.md`, `docs/phases/README.md` trỏ tới `docs/reviews/`.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (chỉ tài liệu).
- **Bảo mật:** biên bản R1 ghi nhận RV-R1-01 (vai trò ứng dụng có `DELETE` trên `ledger_*` và cờ thoát trigger là biến phiên) là việc chặn trước khi đóng v0.1.0 — chưa sửa trong PR này.

### API chính sách cho nguồn ngoài: lấy, tính, phát hành inline (PHASE-031 W3a, ADR-0031) <!-- [2026-11-08 04:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W3a -->

- **Thêm:** hợp đồng [`bizcity_policy@1`](docs/contracts/BIZCITY-POLICY-v1.md) — `GET /api/v1/policies` (bản đang hiệu lực tại `at`, lọc `domain` / `branch` / `channel`, có `etag`), `GET /api/v1/rule-contracts[/:id]` (tham số, `spec` để plugin viết lại, `vectors` để tự kiểm), `POST /api/v1/policies/evaluate` (tính theo chính sách, trả `applied` / `skipped` kèm lý do / `gifts` / `policyRefs`), `POST /api/v1/policies` (phát hành bản inline). Rule Contract đầu tiên `sale.promo.buy_x_get_y@1` (mua X tặng Y; `itemId`, `repeat`, `maxGiftQty`, dung sai số lẻ). `core/policies.ts`: `listPublishedPolicies`, `publishInlinePolicy`, `inlinePolicyId`.
- **Đổi:** không.
- **Sửa:** không.
- **Thay đổi định khoản:** không. Quyền đọc và tính là `catalog:read` (khoá `documents:write`, `reports:read`, `catalog:write` đều có); **không thêm scope**. Chưa kiểm trần pháp lý hàng khuyến mại (NĐ81); nhiều chính sách áp độc lập, cộng dồn.

### Cửa nạp nhận tham chiếu chính sách (PHASE-031 W2a, ADR-0031) <!-- [2026-11-08 04:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W2a (mục CHANGELOG còn thiếu khi merge #159) -->

- **Thêm:** `policyRefs[]` ở phiếu và `lines[].policyRef` ở dòng hàng (`bizcity_ledger_intake@1` 1.6.0, tuỳ chọn, lưu nguyên văn trong `payload`); `IN-POL-001..003` (L4, cảnh báo, chấp nhận được); `policy_check` ở `accounting_events` / `accounting_event_versions`; khung nhìn `bizcity_read.policy_application`; khoá `bizcity.intake.policy_check` (`advice` mặc định | `strict` → chờ duyệt bằng `hold` sẵn có); Commit Guard băm phong bì chính sách được trỏ tới; phiếu mua hàng nộp kèm `policyRefs` từ `policyTrace`.
- **Đổi:** không.
- **Sửa:** không.
- **Thay đổi định khoản:** không.

### Gói K3 đợt 1: người tạo sự việc bắt buộc, khoá kỳ ở CSDL (PHASE-029 S029-17, PHASE-030 S030-42 / D030-16) <!-- [2026-11-08 10:31 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — gói K3 đợt 1 -->

- **Thêm:** migration `0082_khoa_ky_o_csdl.sql` — trigger `ledger_entries_period_lock` (BEFORE INSERT) chặn bút toán vào kỳ đã khoá kể cả khi bỏ qua ứng dụng, cùng điều kiện `periodRepository.isLocked`; câu lỗi `PERIOD_LOCKED: kỳ MM/YYYY đã khoá…`. Golden T029-K3-1..5.
- **Đổi:** migration `0081_nguoi_tao_su_viec_bat_buoc.sql` — `accounting_events.created_by` NOT NULL và không rỗng. `eventStore.saveVersion` (khấu hao, giá vốn, khoá sổ…) ghi `auth.actor` khi không truyền người tạo.
- **Sửa:** sự việc do Kernel tự lập không còn rỗng người tạo (trước: 1.484 / 68.923 dòng trên `ketoan_test`, toàn bộ khấu hao và giá vốn).
- **Thay đổi định khoản:** không. Không đổi bút toán nào.
- **Nâng cấp cần làm:** chạy migration 0081, 0082. 0081 điền dòng rỗng bằng `system:<doc_type>`; gặp người tạo là chuỗi trắng thì **dừng** bằng câu tiếng Việt, không tự sửa — xem và ghi đúng người tạo rồi chạy lại. Đường lui: `DROP NOT NULL` + bỏ ràng buộc (0081), `DROP TRIGGER` (0082).
- **Bảo mật:** 0081 tắt riêng trigger `accounting_events_no_delete` trong chính giao dịch migration (khoá độc quyền bảng) chỉ để điền dòng rỗng; người lập đã có giá trị vẫn không đổi được.

### Không còn mật khẩu viết sẵn trong mã: SC-SEC-5, mật khẩu công cụ, mật khẩu quản trị ban đầu (PHASE-027, CK-3 + Q027-5) <!-- [2026-11-07 03:34 PM Johnny Chu - Chu Hoàng Anh] PHASE-027 — CK-3 -->

- **Thêm:** bộ kiểm **SC-SEC-5** (chặn) — biến bí mật (`PASSWORD`, `SECRET`, `TOKEN`, `API_KEY`, `PRIVATE_KEY`) có giá trị mặc định viết trong mã các lớp (`process.env.X || "…"`, `?? "…"`); không in giá trị, chỉ tên biến và độ dài. `core/security/tool-password.ts` (`checkToolPassword`, so sánh thời gian hằng). Golden T027-SEC-1..4.
- **Đổi:** công cụ dữ liệu mẫu (nạp / xoá dữ liệu tình huống mua hàng, quét cha – con cả danh mục) đọc mật khẩu từ `PURCHASE_SEED_PASSWORD`, **không còn mặc định trong mã**: chưa đặt biến thì công cụ tắt và báo cách bật. `npm run db:seed` khi bỏ trống `SEED_ADMIN_PASSWORD` tự sinh mật khẩu quản trị 16 ký tự và in một lần (trước: mặc định `Admin@123`).
- **Sửa:** gỡ mục nợ SC-CON-7 `PURCHASE_SEED_PASSWORD` đã hết khỏi `baseline.json` (biến nay khai ở [DEPLOY D-10](docs/ops/DEPLOY.md)).
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** cài bằng docker / `scripts/cai-nhanh.sh` không đổi (`.env` vẫn đặt `SEED_ADMIN_PASSWORD`). Muốn dùng công cụ dữ liệu mẫu thì đặt `PURCHASE_SEED_PASSWORD` trong `.env` rồi khởi động lại API; bản thật nên để trống ([DEPLOY D-10](docs/ops/DEPLOY.md)).
- **Bảo mật:** hai mật khẩu đã công bố trong git (`Admin@123`, mật khẩu công cụ cũ) không còn mở được gì nếu chưa đặt biến; bản cài đang dùng mật khẩu công cụ cũ nên đặt `PURCHASE_SEED_PASSWORD` mới.

### Sổ đăng ký chính sách và phiên bản chính sách mua hàng (PHASE-031 W1, ADR-0031) <!-- [2026-11-07 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W1 -->

- **Thêm:** migration `0079_so_dang_ky_chinh_sach.sql` — bảng `policy_registry` (phong bì từng bản chính sách: khoá, bản, phạm vi, hiệu lực của bản theo ngày chứng từ, băm, Rule Contract, người phát hành; bản đã phát hành không sửa, chỉ ngừng hoặc đóng hiệu lực một lần) và `purchase_policy_versions` (chỉ thêm); mỗi chính sách mua hàng đang có được nạp ngược thành bản 1. `packages/platform/src/core/policies.ts`: `registerPolicyVersion`, `resolvePolicy`, `listPolicyVersions`, `retirePolicy`. Route `GET /api/v1/purchase/policies/:id/versions`. Form chính sách có ô *áp cho chứng từ từ ngày*, *lý do đổi*, khối *Phiên bản*.
- **Đổi:** lưu chính sách mua hàng mà nội dung đổi → bản mới (áp lùi về trước hôm nay cần lý do). Engine chọn bản theo **ngày chứng từ** (`policyAt` trong `policiesFor`): phiếu ngày cũ tính lại ra số cũ. Vết chính sách trên phiếu (`policyTrace`) ghi thêm `version`, `hash`. Xoá chính sách chưa áp → các bản chuyển `retired` ở sổ đăng ký.
- **Sửa:** không.
- **Thay đổi định khoản:** không.

### Căn cứ của khoá cấu hình: setting_values.basis, basis / usedBy ở registry (PHASE-030, S030-43) <!-- [2026-11-06 04:35 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-43 -->

- **Thêm:** migration `0078_setting_values_can_cu.sql` — cột `setting_values.basis` (căn cứ của một phiên bản: văn bản, điều, khoản, điểm, đường dẫn, ngày hiệu lực). `core.settings.set` nhận `basis?` (khuôn kiểm, không bắt buộc kể cả khoá loại A — D030-12); lịch sử phiên bản trả căn cứ. Registry `bizcity_settings@1` 1.2.0-draft: `basis` (căn cứ mặc định của khoá) và `usedBy` (nơi đọc khoá). `GET /api/v1/settings/overview` trả `basis`, `basisFrom`, `usedBy`; màn HT13 hiện thẻ Căn cứ và nơi dùng. Golden T030-CFG-BASIS-1..6. Chữ chốt `docs/contracts/BIZCITY-SETTINGS-MATRIX-v1.md` 1.2.0-draft.
- **Đổi:** `getSetting` trả thêm `basis` (căn cứ của phiên bản đang áp), kể cả khoá còn đường lưu cũ ở `tenants.settings`. 10 khoá loại A có căn cứ mặc định là quy tắc nội bộ kiểm được trong repo (không phải điều luật).
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0078 (chỉ thêm cột, không đổi dòng nào). Căn cứ pháp lý (luật, thông tư) chưa điền: chờ kế toán trưởng xác nhận (S030-12 / S030-35).
- **Bảo mật:** `url` trong căn cứ chỉ nhận `https://`; trường lạ bị từ chối; không đổi quyền ghi (`settings:write`).

### Mọi bút toán có chứng từ gốc: event_id bắt buộc ở CSDL (PHASE-030, S030-41) <!-- [2026-11-06 03:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-41 -->

- **Thêm:** migration `0077_event_id_but_toan_bat_buoc.sql` — `ledger_entries.event_id` NOT NULL (R-LEDGER-12, chữ chốt `docs/phases/PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/25-BUT-TOAN-LUON-CO-CHUNG-TU.md`). Golden T030-EVT-1..5, trong đó EVT-5 chạy migration trên CSDL tạm có sẵn dòng rỗng.
- **Đổi:** `DraftEntry.sourceDocumentId` bắt buộc (không còn `?` / `null`); `ledgerService.post()` từ chối ngay đầu hàm khi thiếu chứng từ gốc (`POSTING_FAILED`); `reverse()` không đảo bút toán có `event_id` rỗng.
- **Sửa:** không.
- **Thay đổi định khoản:** không đổi luật định khoản. Mọi đường ghi sổ hiện có đã truyền chứng từ gốc nên không đổi hành vi.
- **Nâng cấp cần làm:** chạy migration 0077. Nếu bản cài có bút toán rỗng `event_id`, migration **dừng** với câu tiếng Việt nêu số dòng và số bút toán đầu, không tự sửa sổ: báo nhóm Lõi (PHASE-030 · 25 §2 D030-15b). Chưa gặp bản cài nào như vậy (0 / 89.547 và 0 / 123 ở hai CSDL test).
- **Bảo mật:** không.

### Màn Cấu hình hệ thống (HT13) bản chỉ đọc (PHASE-030, S030-39) <!-- [2026-11-06 02:41 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-39 -->

- **Thêm:** `GET /api/v1/settings/overview` — mọi khoá registry `bizcity_settings@1`: nhóm, lớp A / B / C, phạm vi, nơi lưu, giá trị hiện hành (chỉ khoá có phiên bản và không phải bí mật), số phiên bản, thay đổi gần nhất, bản sắp hiệu lực, căn cứ, sức khoẻ cấu hình (thiếu căn cứ, đổi 30 ngày, sắp hiệu lực, ngày chưa niêm phong). Màn web **Hệ thống → Cấu hình hệ thống (HT13)**, hướng dẫn `docs/huong-dan/cau-hinh-he-thong.md`. Golden T030-CFG-VIEW-1..6. Chữ chốt `docs/phases/PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/24-CAU-HINH-HE-THONG.md`.
- **Đổi:** không.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** không (không migration). Hôm nay mọi khoá hiện "thiếu căn cứ" vì registry chưa có trường căn cứ (S030-38).
- **Bảo mật:** chỉ đọc; không bao giờ trả giá trị của khoá bí mật hoặc khoá chưa có phiên bản (D030-13); mọi truy vấn lọc theo đơn vị.

### Hàng việc: đếm chứng từ theo trạng thái và thanh "Việc cần làm" (PHASE-030, S030-31) <!-- [2026-11-06 08:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-31 -->

- **Thêm:** view chỉ đọc `bizcity_read.document_queue` (migration 0076) gộp `payment_requests`, `purchase_documents`, `accounting_events`, `intake_inbox` về năm nhóm trạng thái chuẩn + cờ; ba action `core.queue.summary`, `core.queue.items`, `core.queue.mine` (quyền `documents:read`). Chữ chốt `docs/phases/PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/23-HANG-VIEC.md`.
- **Đổi:** thanh "Việc cần làm" lấy thêm nguồn `/api/v1/queue/mine`; bỏ dòng "chứng từ lỗi" lấy từ dashboard vì trùng với hàng việc.
- **Sửa:** không.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0076 (chỉ tạo view, không đụng dữ liệu).
- **Bảo mật:** view `security_invoker`, chặn ghi bằng trigger; mọi truy vấn lọc `tenant_id`.

### Thư viện tiền: làm tròn nửa xa số 0, chia dư lớn nhất, lịch đều (PHASE-030, S030-19) <!-- [2026-11-06 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-19 -->

- **Thêm:** `roundMoney`, `allocate`, `schedule` ở `@ketoan/contracts`, xuất lại ở `@bizcity/module-sdk` (R-MONEY-1..6, `docs/phases/PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/18-THU-VIEN-TIEN.md`). Phép kiểm `SC-STD-5`: tự viết hàm chia tiền hoặc làm tròn tiền bằng `Math.round` trong `modules/**`. Golden `T030-CORE-6`.
- **Đổi:** `allocate` của phân hệ Mua hàng là lớp bọc mỏng quanh bản chung (giữ tên, chữ ký và quy ước "không có cơ sở phân bổ thì không chia"); gói `@bizcity/mua-hang-domain` khai phụ thuộc `@ketoan/contracts`. `splitByDays`, `splitByPercent` của Tài sản chia bằng `allocate` (dư lớn nhất, bước 100 xu). `roundDong` đánh dấu `@deprecated`, giữ hành vi.
- **Sửa:** chia số trích khấu hao theo tỷ lệ phần trăm có thể ra phần âm hoặc mất trắng một phần (vd 200 xu theo 30/30/30/10 % ra 100/100/100/−100); nay Σ = tổng, không phần nào âm.
- **Thay đổi định khoản:** không đổi luật định khoản. Số trích khấu hao chia theo tỷ lệ phần trăm có thể khác ở các ca làm tròn từng phần từng sai; chứng từ đã ghi giữ nguyên (R-POST-8).
- **Nâng cấp cần làm:** `npm run build -w @ketoan/contracts` trước khi build gói mua hàng. Chưa có migration.
- **Bảo mật:** không.

### Xương cá: định danh xuyên suốt (PHASE-026, S024-11, S026-19..23) <!-- [2026-11-05 02:40 PM Nguyễn Văn Thủy] PHASE-026 (đóng góp) -->

- **Thêm:** `item_id` trên `products` và dòng JSON phiếu mua, đề nghị chuyển hàng, đăng ký tồn max; cửa nạp nhận `itemId`; `core.item.retire-code`, `classify`, `upsert`; `bizcity_read.items`, `item_codes`; tài liệu nghiệp vụ mục 10, mục Định danh ở TI10. Đổi mã, thêm mã (mã vạch, bí danh, `external:<nguồn>`), xem trước gộp, gộp mã nhiều lần; đọc mặt hàng theo định danh cho hệ ngoài; thẻ Lịch sử, nút Đổi mã, Gộp mã trên form mặt hàng; `item_id` trên giá NCC, bí danh NCC, dòng hoá đơn NCC, tồn max, cài đặt theo mã, dòng hoá đơn thuế; khung nhìn `inventory_movements_cur`.
- **Đổi:** bảng cấu hình tự theo mã mới khi đổi mã. Báo cáo mua hàng, kho, bán hàng theo mặt hàng gom một dòng theo mã hiện hành. Mã của hàng còn sống hoặc đã gộp không dùng lại được; mã cũ gửi vào cửa nạp vẫn ghi đúng mặt hàng, không tạo mặt hàng mới.
- **Sửa:** sổ chi tiết, sổ nhật ký, sổ bán hàng, đối chiếu kho, đọc sổ của Kernel lọc bằng mã mới mất phần ghi dưới mã cũ. Thẻ Lịch sử không đọc được thao tác ghi trong action. Tìm mặt hàng và lọc theo nhóm quét toàn bảng; DM10 tải cả danh mục về trình duyệt. Đổi mã làm đứt giá NCC, ĐVT, tồn max theo mã cũ. Lãi gộp tra giá vốn theo định danh nên mã cũ vẫn ra đơn giá.
- **Thêm (giao diện):** màn Khối ảnh HT11: thay ảnh theo khối, riêng máy tính và điện thoại, chưa cài thì dùng ảnh mặc định.
- **Đổi (giao diện):** Tổng quan thành bảng điều hành: truy cập nhanh, tình hình tài chính lấy từ báo cáo, banner, lịch công việc; thanh trên có mục cố định Tổng quan, Báo cáo.
- **Thêm (giao diện):** thanh mép phải gồm Việc cần làm, Trợ lý, Thông báo; nội dung đổi theo nhóm đang làm; bỏ hỏi đáp và dữ liệu huấn luyện ở Trợ lý.
- **Đổi (giao diện):** trang chủ nhóm dạng sơ đồ ít chữ, Tổng quan chỉ còn biểu tượng và tên, mô tả dưới tiêu đề thành chú thích rê chuột.
- **Đổi (giao diện):** menu trái gọn theo nhóm việc, bấm mới bung danh sách màn; thẻ màn chính của nhóm ở đầu trang; trang Báo cáo chung `/bao-cao`. Màn, mã, quyền, ghim, tìm Ctrl + K giữ nguyên.
- **Thêm (đọc nghiệp vụ):** trang Hiểu hàng hoá và giá vốn MH28 ở mục Nghiệp vụ IT (riêng), tài liệu `docs/nghiep-vu/11-hang-hoa-gia-von-tu-goc.md`.
- **Thêm (công thức giá vốn):** màn Công thức giá vốn ACC49A, `GET /api/v1/inventory/costing/formula`.
- **Đổi (giá vốn):** công thức theo `BOOK_MODE`. Bản nội bộ lấy thành tiền − thuế cho mọi lý do trả nhà cung cấp; bản thuế định giá XTR1, XTR9 theo tồn đầu.
- **Thêm (tên lúc ghi):** dòng sổ cái lưu `product_name`. Báo cáo theo dòng hiện tên lúc ghi, báo cáo gom theo mặt hàng hiện tên hiện tại. Dòng đã ghi giữ nguyên.
- **Thay đổi định khoản:** không.
- **Nâng cấp cần làm:** chạy migration 0067–0072. Bản nội bộ có phiếu trả XTR1 thì tính lại giá vốn các tháng chưa khoá để áp công thức mới. CSDL cần có sẵn gói `pg_trgm` (ảnh `postgres:16-alpine` đã có). `meta.total` của `GET /api/v1/products` đếm tới 100.001 thì dừng. Thử trên 42.016 mặt hàng hết khoảng 23 giây; số đo 21 triệu dòng ở `docs/core/06-xuong-ca-dinh-danh.md`.
- **Bảo mật:** không đổi. `inventory_movements_cur` dùng `security_invoker`, giữ cô lập đơn vị.

### Đổi
<!-- [2026-11-03 11:45 PM Johnny Chu - Chu Hoàng Anh] ADR-0024 -->
- **Yêu cầu kiến trúc: phân hệ nghiệp vụ nằm ở `modules/<key>/`, `phan-he/` đóng băng** (chủ dự án, [ADR-0024](docs/adr/ADR-0024-phan-he-nam-o-modules-phan-he-dong-bang.md)): không thêm phân hệ mới vào `apps/*/src/phan-he/`; phân hệ cũ sửa lỗi tại chỗ và chuyển sang chuẩn module theo 6 đợt (đề xuất: `quy`, `tai-san`/`kho`/`ban-hang`, `thue`, `ke-toan`, `mua-hang`, giao diện lõi). Mỗi đợt giữ chỗ và chốt thiết kế trước khi code (R-FLOW). `AGENTS.md`, `CONTRIBUTING.md`, `docs/framework/03-MO-RONG.md` sửa cho khớp; hướng dẫn và lời nhắn riêng cho người đóng góp ở [docs/standard/CHUYEN-PHAN-HE-SANG-MODULES.md](docs/standard/CHUYEN-PHAN-HE-SANG-MODULES.md). Chưa đổi mã: việc chuyển và phép kiểm SC-MOD-4 làm theo từng đợt.

### Thêm
<!-- [2026-11-04 05:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — P0 đợt 4 -->
- **Golden Tests đổi mã** (PHASE-026 S026-2, [ca chứng minh](docs/phases/PHASE-026-MASTER-DATA-GOVERNANCE/00-MASTER-PLAN.md)): hai ca kế toán chạy qua API thật — **trả hàng sau khi đổi mã** (hoàn đúng đơn giá của lần bán gốc, giá vốn thuần đúng, hành trình một định danh) và **chuyển kho giữa hai nhóm tính giá khi mã đổi ở giữa** (nhóm nhận định giá theo nhóm gửi, hàng đang chuyển / phải thu nội bộ về 0, mọi dòng sổ cùng định danh). Cùng ca đổi nhóm hạch toán từ ngày D, đây là bộ ca bảo vệ "đổi mã, đổi nhóm không phá giá vốn và sổ cái".
<!-- [2026-11-04 01:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 W6 đợt 8b -->
- **Nhật ký nghiệp vụ trong action vào bằng chứng** (PHASE-014 W6 đợt 8b, ACTION 1.3.0 §4.4): `writeAudit` gọi trong action ghi vào `changes.notes.audit[]` của bằng chứng thay vì chèn dòng `audit_logs` thứ hai, trừ ba tên trong `AUDIT_KEEP` (`costing.fill`, `*.update` của chứng từ nguồn, `settings.item-auto-create`); ghi chú của mục lô bị huỷ bỏ theo mục, lớn hơn 64 KB thì lược; phép kiểm SC-AUDIT-1 chặn chỗ đọc `audit_logs` theo tên ngoài sổ.
<!-- [2026-11-03 11:20 PM Johnny Chu - Chu Hoàng Anh] DANH-GIA -->
- **Bản đánh giá mức đáp ứng của code so với tài liệu `main`** ([docs/audits/DANH-GIA-DAP-UNG-2026-11-03.md](docs/audits/DANH-GIA-DAP-UNG-2026-11-03.md)): bảng điểm tĩnh, test sản phẩm (1205 đạt, 0 hỏng), nạp 25 trường hợp mua hàng và đối chiếu sổ (116/119 và 113/119, Nợ = Có = 4.774.840.842), mức đáp ứng theo 14 nhóm tài liệu, lộ trình, checklist 27 phase, độ phủ luật (42/100), nợ cũ, độ lệch tài liệu ↔ code và việc mở theo ưu tiên.

### Sửa
<!-- [2026-11-03 11:20 PM Johnny Chu - Chu Hoàng Anh] DANH-GIA -->
- **Đồng bộ PHASE-013 với mã**: checklist S013-1 (`@bizcity/ui-kit` và slot) ✅, S013-2 giữ 🟡; dòng PHASE-013 ở bảng lộ trình cập nhật trạng thái.

### Đổi
<!-- [2026-11-03 11:58 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — chốt phương án C nhật ký trong action -->
- **Chốt thiết kế nhật ký nghiệp vụ trong action** (chủ dự án đồng ý, `bizcity_action` 1.3.0-draft, `bizcity_evidence` 1.1.0-draft): `writeAudit` chạy trong action không chèn dòng `audit_logs` thứ hai mà ghi vào `changes.notes.audit[]` của bằng chứng, trừ sổ `AUDIT_KEEP` (ba tên có chỗ đọc: `costing.fill`, `<loại>.update` của chứng từ, `settings.item-auto-create`); phép kiểm SC-AUDIT-1. Chưa đổi mã — làm ở đợt 8b sau đợt 8a.
<!-- [2026-11-03 10:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — chốt thiết kế hợp đồng ACTION 1.2.0 -->
- **Hợp đồng `bizcity_action` 1.2.0-draft** (chốt trước khi chuẩn hoá mã, R-FLOW-2): `ctx.meta(key, value)` — dạng hàm, khoá của runtime bị cấm, chạy thử giữ meta, gửi lặp không phát lại meta; action theo lô `ctx.data.item`; che bí mật và lược `input` lớn trong bằng chứng; `expose.http.query` / `bodyLimit` và thân tuỳ chọn. Mục §4.4 (nhật ký nghiệp vụ trong action, phương án C) là **đề xuất chờ chốt** — không đổi mã `writeAudit` cho tới khi được chốt.
<!-- [2026-11-03 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 -->
- **Ghi danh mục chi nhánh, kho, tên đơn vị tính, tài khoản ngân hàng đi qua action** (PHASE-014 W6 đợt 3, SC-ACT-1): cùng đường dẫn, quyền, mã trả về như cũ (201 khi thêm); `Idempotency-Key` không bắt buộc (thao tác đặt trạng thái tuyệt đối, gửi lại không tạo thêm). Khác biệt người dùng thấy: nhật ký bằng chứng ghi tên hành động mới `core.branch.*`, `core.warehouse.*`, `core.unit-name.*`, `core.bank-account.*` thay cho `branch.create`… và có biên nhận `meta.receipt`; kiểm và ghi nằm trong một giao dịch với bằng chứng. Hàm `branchService.create`… cũ giữ nguyên cho nơi khác gọi. SC-ACT-1: 56,7% → 66,9%.

### Thêm
<!-- [2026-11-03 10:55 PM Johnny Chu - Chu Hoàng Anh] FLOW — công cụ nhận việc -->
- **Công cụ nhận việc R-FLOW**: `node scripts/nhan-viec.mjs` (`list`: bảng giữ chỗ trên origin/main và các nhánh còn mở; `kiem`: nhánh hiện tại đã giữ chỗ chưa, tệp đổi có nằm trong phạm vi không, đổi thứ dùng chung đã có chữ chốt vào main chưa, nhánh ngắn không, đã gộp main và không xung đột) và phép kiểm **SC-FLOW-1** (bảng CLAIMS.md đúng khuôn, các dòng không chồng phạm vi, mỗi nhánh một dòng; mức chặn). 11 ca thử ở `tests/conformance/checks/flow/flow.test.mjs`.
<!-- [2026-11-03 09:55 PM Johnny Chu - Chu Hoàng Anh] FLOW — R-FLOW -->
- **Luật nhận việc [R-FLOW](docs/rules/RULE-FLOW.md)** (chủ dự án đồng ý): giữ chỗ vào `main` trước khi code ([CLAIMS.md](docs/phases/CLAIMS.md)), chốt thiết kế thứ dùng chung bằng tài liệu trước, nhánh ngắn, gộp `main` và bộ kiểm xanh trước khi đẩy; Bước 0 trong AGENTS.md. Sinh ra từ việc hai phiên làm trùng W6 đợt 3 và đợt 4 ngày 2026-11-03. Phép kiểm tự động (SC-FLOW-1/2, `nhan-viec.mjs`) là đợt kế tiếp.
<!-- [2026-11-04 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-11 -->
- **Tác động mặt hàng** (PHASE-026 S026-11): nút **Tác động** ở Hành trình mặt hàng — mã này đang ở bao nhiêu chứng từ (theo loại, từ ngày nào), còn tồn ở chi nhánh nào, có dòng sổ ở tài khoản nào, bảng giá / quy đổi nào, kỳ đã khoá nào — kèm câu nói rõ đổi mã, đổi nhóm, đổi đơn vị tính hay ngừng dùng sẽ ảnh hưởng gì. Đọc trước khi sửa danh mục. API `GET /api/v1/lineage/items/:sku/impact`.
<!-- [2026-11-04 03:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-10 -->
- **Lịch sử mặt hàng** (PHASE-026 S026-10): nút **Lịch sử mặt hàng** ở Hành trình mặt hàng — mỗi lần đổi mã (mã cũ → mới, hiệu lực từ ngày nào), đổi phân loại hạch toán (từ ngày nào, chứng từ trước giữ phân loại cũ), sửa khai báo, kích hoạt, lưu dù có cảnh báo (kèm lý do đã ghi) — ai làm, lúc nào; gõ mã cũ vẫn ra đúng lịch sử. API `GET /api/v1/lineage/items/:sku/history` (quyền xem danh mục).
<!-- [2026-11-04 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-3 -->
- **Họ mặt hàng theo định danh** (migration `0067_bien_the_dinh_danh`, R-ITEM-3): biến thể (mã con) trỏ về mặt hàng cha bằng **định danh**, không bằng chuỗi mã — đổi mã cha hay mã con không làm đứt họ; khai mặt hàng cha sau mã con thì các con tự nhận cha. Hành trình mặt hàng hiện **cha / biến thể / cùng cha** (bấm để mở hành trình biến thể — mỗi biến thể có tồn và giá vốn riêng). Khung Vì sao nhắc **ITEM-HINT-003** khi đổi đơn vị tính gốc của mặt hàng đã có nhập xuất: quy cách khác (hộp ↔ thùng, 400g ↔ 900g) nên là mặt hàng mới cùng mã cha; vẫn lưu được, ghi lý do.
<!-- [2026-11-04 02:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — ADR-0022, HT10 -->
- **Trụ cột & mức đạt (HT10)** và thẻ **Trụ cột** ở trang chủ mỗi phân hệ ([hướng dẫn](docs/huong-dan/tru-cot-muc-dat.md), [ADR-0022](docs/adr/ADR-0022-quan-tri-du-lieu-goc-nen-mong.md), [PHASE-026](docs/phases/PHASE-026-MASTER-DATA-GOVERNANCE/README.md)): Core bảo đảm điều gì (nền móng Quản trị dữ liệu gốc + tám trụ cột) và hôm nay đạt tới đâu — mỗi tiêu chí có mức, bằng chứng, khoảng cách, việc tiếp; mức đạt đi theo bằng chứng, không tích tay. Nguồn `docs/standard/tru-cot.json` (`bizcity_pillars@1`), API `GET /api/v1/system/pillars`; tài liệu [10-DANH-GIA-ADAPT](docs/phases/PHASE-026-MASTER-DATA-GOVERNANCE/10-DANH-GIA-ADAPT.md) sinh từ cùng tệp (`scripts/tru-cot-md.mjs`). Đề xuất Enterprise Master Data Center, bốn khả năng Lịch sử · Tác động · Kiểm chuẩn · Truy vết trên mỗi màn danh mục, nhóm đơn vị HO / kho / cửa hàng ([bản mẫu](docs/phases/PHASE-026-MASTER-DATA-GOVERNANCE/mockups/master-data-center.html)). Chỉ HT10 có code; phần còn lại là tài liệu.
<!-- [2026-11-04 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — G2 -->
- **Giá vốn và báo cáo kho theo định danh mặt hàng** (G2 của PHASE-024 · 70 §3.2.1): tính giá vốn tháng, nhập xuất tồn, sổ chi tiết hàng hoá gom theo `item_id` — đổi mã giữa tháng không còn tách thành hai dòng giá vốn / hai dòng NXT; dòng giá vốn mang mã hiện hành, phiếu giá vốn ghi mã tại ngày; tra sổ chi tiết bằng mã cũ vẫn ra đủ; giá vốn nhập từ Excel theo mã cũ vẫn nhận ra mặt hàng. Hành trình mặt hàng mở được bằng mã cũ.
<!-- [2026-11-04 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2b -->
- **Định danh mặt hàng trên sổ và kho** (migration `0066_item_id_so_kho`, [bizcity_item_master@1](docs/contracts/BIZCITY-ITEM-MASTER-v1.md) 0.2.0): mọi dòng sổ cái, dòng nhập xuất kho, giá vốn tháng, đơn vị quy đổi, bảng giá mang `item_id` của mặt hàng; mã hàng trên dòng giữ nguyên làm ảnh chụp tại ngày. **Hành trình mặt hàng** truy theo định danh: sau khi đổi mã, mã cũ và mã mới là **một** hành trình, có lịch sử mã, nhãn "mã cũ" trên sự kiện cũ; gõ mã cũ vẫn tìm ra mặt hàng. Sổ cái vẫn chỉ thêm.
<!-- [2026-11-03 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2a -->
- **Item Master — định danh mặt hàng bất biến** ([bizcity_item_master@1](docs/contracts/BIZCITY-ITEM-MASTER-v1.md), migration `0065_mat_hang_dinh_danh`, bước B2a, ADR-0017): mỗi mặt hàng có một `item_id` (ULID) không đổi, không xoá, không dùng lại; mã hàng có **phiên bản và ngày hiệu lực** (đổi mã = đóng mã cũ + thêm mã mới); phân loại hạch toán theo ngày. **Bất biến ở CSDL**: không sửa / xoá định danh, mã chỉ thêm, một mã tại một ngày chỉ trỏ một mặt hàng, lịch sử phân loại không bị sửa. Chạy **song song** với danh mục mặt hàng hiện có (đồng bộ tự động ở mọi đường ghi, chưa ảnh hưởng ai); kèm **Item Resolver** (mã hoặc itemId tại một ngày → item_id + phân loại hiệu lực). Chi phí đồng bộ 2.000 mặt hàng qua API: gửi lại y nguyên không đổi, thêm mới +40%.
<!-- [2026-11-03 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — W1 -->
- **Hành trình mặt hàng (ACC95)** — truy vết vòng đời một mặt hàng, chỉ đọc ([hướng dẫn](docs/huong-dan/hanh-trinh-mat-hang.md), [bizcity_lineage@1](docs/contracts/BIZCITY-LINEAGE-v1.md), migration `0064_truy_vet_mat_hang`): mua → nhập → bán → trả → chuyển kho, bút toán mang mã hàng, giá vốn từng tháng; phân biệt sự kiện **kế toán** (đổi sổ) với **vận hành**; bấm một sự kiện để thấy chuỗi nối với nó; **"Vì sao giá vốn này?"** giải thích đơn giá bình quân tháng bằng số thật và các phiếu góp vào; nói rõ phần chưa truy được. Nút **Truy vết** ở Báo cáo nhập xuất tồn, Sổ chi tiết hàng hoá, Danh mục mặt hàng. API: `GET /api/v1/lineage/search`, `/lineage/items/:sku`, `/lineage/items/:sku/cost`.
<!-- [2026-11-03 06:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-025 — ADR-0021 Accounting Continuity -->
- **Đề xuất trụ cột Accounting Continuity** ([ADR-0021](docs/adr/ADR-0021-accounting-continuity-lien-tuc-ke-toan.md), luật [R-CONT](docs/rules/RULE-CONTINUITY.md), [PHASE-025](docs/phases/PHASE-025-ACCOUNTING-CONTINUITY/README.md)): mọi con số trên sổ đi ngược được về nghiệp vụ gốc qua mua → kho → bán → giá vốn → lãi lỗ, qua mọi lần đổi mã / chế độ; lineage giá vốn (lớp + phân bổ, mọi phương pháp tính giá); kiểm chuẩn vòng đời (Gate C, mã `CT-*`); màn Hành trình mặt hàng và Sẵn sàng khoá kỳ ([bản mẫu](docs/phases/PHASE-025-ACCOUNTING-CONTINUITY/mockups/continuity.html)). Chỉ tài liệu, chưa code.
<!-- [2026-11-03 02:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — ADR-0020 -->
- **Tôn chỉ Core** ([ADR-0020](docs/adr/ADR-0020-ton-chi-core-nguoi-dung-quyet-dinh-mot-ngon-ngu-ma.md), [CANON §0](docs/00-CANON.md)): người dùng quyết định và thao tác; Core làm vấn đề nhìn thấy được và chỉ đúng chỗ sửa (gate, check, sổ tay, debug, bể chờ, nháp), bằng **một ngôn ngữ là thư viện mã**. Hệ quả: mỗi mã có **căn cứ** (văn bản trong danh mục căn cứ pháp lý, hoặc "quy ước phần mềm") — hiện ở khung Vì sao, trang tra mã, thông báo; thông báo của Core dựng từ mã (`notifyFinding`, check SC-FIND-2); bỏ nhãn "nội dung nháp, chờ kế toán trưởng duyệt" — luật chạy ngay, ai chỉnh được là việc của phân quyền.
<!-- [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — HT09 / D024-3 -->
- **Quy định dữ liệu danh mục (HT09)** — màn của kế toán trưởng ([hướng dẫn](docs/huong-dan/quy-dinh-du-lieu-danh-muc.md), migration `0063_quy_dinh_danh_muc`):
  - **Luật nhắc** của khung Vì sao tại đơn vị: xem luật đúng như trong form kèm căn cứ, Sửa câu chữ, Hạ cảnh báo mềm xuống nhắc (bắt buộc lý do, D023-8), Về mặc định. Luật đổi ở bản phát hành sau thì phần chỉnh cũ hết hiệu lực.
  - **Tắt / bật tự thêm mặt hàng từ chứng từ** (`bizcity.item.auto_create`): tắt thì mã hàng lạ thành mặt hàng nháp và chứng từ chờ ở Trạm kiểm tra với mã mới [`IN-ITEM-001`](docs/huong-dan/loi-dau-vao/IN-ITEM-001.md). Mặc định **bật** cho mọi đơn vị (luật chung R-GATE-9: mặc định cho phép, nhắc khi sai): mặt hàng tự thêm được nhắc bằng thông báo "Chứng từ … đã tự thêm n mặt hàng — cần kiểm" cho người có quyền sửa danh mục.
- Danh sách mặt hàng: dải nhắc "N ngày qua chứng từ đã tự thêm … mặt hàng" và nút **Kích hoạt hàng loạt** mặt hàng nháp (`POST /api/v1/products/activate`).
- Lưu tài khoản / đối tượng / mặt hàng còn cảnh báo mềm (hoặc lưu nháp): dòng nhắc ngắn ở góc màn sau khi lưu.
<!-- [2026-11-03 03:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — S021-25 / PHASE-022 S022-8 -->
- **Cảnh báo thuế và hoá đơn ngay lúc nhập** (PHASE-021 S021-25): Kiểm thử và sửa tại bể nay nhắc thêm bốn điểm mà tự chẩn đoán thuế vốn chỉ quét theo kỳ — `IN-VAT-001` thuế suất giảm dùng ngoài khoảng ngày được giảm (khoảng ngày lấy từ rulepack), `IN-INV-001` hoá đơn mua thiếu ký hiệu / tên / mã số thuế người bán, `IN-INV-002` hoá đơn bán lập sau ngày chứng từ, `IN-CFG-001` chưa khai hồ sơ kế toán (không trừ điểm người lập). Đều là cảnh báo: cửa nạp vẫn nhận, kế toán trưởng chấp nhận được kèm lý do. Cùng một bộ hàm kiểm theo một chứng từ với tự chẩn đoán (`tax.findings.ts`, PHASE-022 S022-8) nên hai nơi không thể lệch luật.
<!-- [2026-11-03 01:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W5 -->
- **Định khoản thử trong Kiểm thử** (PHASE-021 W5, L5): khi chứng từ hết lỗi chặn, Kiểm thử và sửa tại bể chạy thử đường ghi sổ thật rồi hoàn tác hết — báo trước lỗi cấu hình mà trước đây chỉ lộ lúc định khoản: `IN-POST-001` (lý do), `IN-POST-002` (tài khoản), `IN-POST-003` (nhóm hạch toán), `IN-POST-004` (bút toán không cân: lỗi luật, dừng ghi sổ báo nhóm Lõi), `IN-POST-005` (khác), `IN-BIZ-001` (kỳ đã khoá). Giới hạn 3 giây và 20 lần mỗi người mỗi phút. **Gợi ý cấu hình**: lỗi cấu hình lặp từ 3 chứng từ trở lên hiện thành dải gợi ý cho kế toán trưởng (`GET /api/v1/intake/suggestions`), không tự sửa. Trợ lý AI đọc được bể chờ qua `core.intake.list / get / explain` (không có nguyên văn hay giá trị đã gửi).
<!-- [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W4 -->
- **Bảng điểm đầu vào** (ACC94, PHASE-021 W4): mọi kế toán xem tỷ lệ chứng từ đạt ngay lần đầu, điểm trung bình, mục đang mở (lâu nhất bao lâu), thời gian xử lý, số mục sửa tại bể; theo nguồn / người lập / loại chứng từ; mười mã lỗi hay gặp (mở bài học); xu hướng theo tuần. Không có nội dung chứng từ. API `GET /api/v1/intake/score`. Tự chẩn đoán thêm kiểm **INTAKE_OPEN_AGE** (chứng từ ở bể chờ quá 3 ngày, đổi bằng `bizcity.intake.open_alert_days`), bộ kiểm thêm **DG-INTAKE-1**. Sự kiện lõi mới `bizcity.intake.rejected` / `bizcity.intake.resolved` (chỉ mã và số) — app kết nối nhận qua webhook.
<!-- [2026-11-03 10:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W3 -->
- **Trạm kiểm tra đầu vào** (PHASE-021 W3, [bizcity_intake_findings@1 §6](docs/contracts/BIZCITY-INTAKE-FINDINGS-v1.md)): màn Định khoản tự động (ACC14) có thêm thẻ **Cần sửa** (chứng từ cửa nạp đã từ chối), **Đã xử lý**, **Thử của tôi**. Bấm một mục: câu kết luận, lỗi theo lớp kèm Vì sao / Sửa ở nguồn / Bài học, sửa ô ngay tại bể (bắt buộc lý do, bản gốc giữ nguyên), Kiểm thử, **Nộp lại** qua đúng cửa nạp, lịch sử lần thử và so hai lần. Chủ đơn vị / kế toán trưởng chấp nhận được cảnh báo (không bao giờ lỗi chặn) kèm lý do; kế toán trưởng bỏ được mục. API mới: `POST /api/v1/intake/:id/patch | resubmit | accept | dismiss` (action `core.intake.*`, không mở cho AI); `GET /api/v1/intake` lọc `closed`, `closedDays`, `mine`; chi tiết kèm `current`. Chứng từ nộp lại từ bể mang `extra.intake`. Khoá cấu hình mới `bizcity.intake.accept_roles`.
<!-- [2026-11-03 09:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-29 -->
- **Commit Guard — `IN-GUARD-001`** (PHASE-024, R-GATE-8): Kiểm thử chứng từ (`POST /api/v1/intake/preflight`) trả thêm `guard` — dấu của phần cấu hình chứng từ dựa vào (mặt hàng trên dòng, chi nhánh, đối tượng, phiên bản chính sách kế toán, khoá kỳ). Nộp kèm dấu đó (header `X-Preflight-Guard` ở `POST /api/v1/documents`, trường `guard` ở `core.document.submit`): nếu cấu hình đã đổi, cửa nạp chạy lại tiền kiểm; còn lỗi chặn thì từ chối với `IN-GUARD-001` kèm lỗi cụ thể và giữ ở Trạm kiểm tra; vẫn đạt thì nhận. Không gửi dấu: như cũ. [Bài học](docs/huong-dan/loi-dau-vao/IN-GUARD-001.md).
<!-- [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28 / 29 -->
- **Mặt hàng nháp** (PHASE-024, [ADR-0019](docs/adr/ADR-0019-hai-cong-kiem-chuan-nhap-va-be-cho.md), migration `0061_mat_hang_nhap`): khai báo mặt hàng còn lỗi chặn — thiếu đơn vị tính gốc, hoặc thiếu nhóm hạch toán khi đơn vị không có nhóm mặc định — được **lưu nháp** thay vì báo lỗi (không mất bản khai). Mặt hàng nháp không có ở ô chọn của phiếu; chứng từ dùng nó bị cửa nạp giữ ở Trạm kiểm tra với mã **IN-ITEM-009**. Sửa xong → mặt hàng tự kích hoạt và các chứng từ đang chờ vì nó được **kiểm lại tự động**. Áp cho mọi đường lưu (form, nhập Excel, đồng bộ từ POS, `core.product.upsert`). Danh sách mặt hàng có nhãn và bộ lọc "Nháp"; `POST /api/v1/products/validate`.
<!-- [2026-11-02 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-27 -->
- **Thư viện mã phát hiện của hai cổng kiểm chuẩn** ([ADR-0019](docs/adr/ADR-0019-hai-cong-kiem-chuan-nhap-va-be-cho.md), [`bizcity_findings@1`](docs/contracts/BIZCITY-FINDINGS-v1.md)): mọi mã của Gate A (khai báo danh mục) và Gate B (trạm tiền kiểm) một khuôn — mức, bước, vì sao, cách sửa, luật gốc. Tra: trang [Tra mã phát hiện](docs/huong-dan/ma-loi/README.md), `GET /api/v1/findings[/:code]`, công cụ MCP `core.findings.explain` cho trợ lý AI. Check SC-FIND-1: mã không trùng, cảnh báo / chặn phải có cách sửa.
<!-- [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-023 — S023-14 / 15 -->
- **Khung "Vì sao" trong form danh mục** (PHASE-023, `bizcity_catalog_hint@1`): form **Tài khoản** và **Đối tượng** nhắc (ℹ), hướng dẫn (▶), cảnh báo mềm (⚠) và chặn (✘) ngay khi khai báo — tài khoản trái bản chất tài khoản cha / hệ thống chuẩn, tài khoản nhóm công nợ không vào sổ phụ công nợ, ngừng dùng tài khoản còn số dư, NCC thiếu MST, MST sai định dạng, trùng tên. Cảnh báo mềm **lưu được nhưng bắt buộc ghi lý do** (≥ 5 ký tự, nhật ký `catalog.warn.ack`; người lưu tự chịu trách nhiệm vì đã được cảnh báo); lưu qua API không lý do ghi `catalog.warn.unacked`. API mới `POST /api/v1/accounts/validate`, `POST /api/v1/partners/validate`; thêm / sửa trả `meta.findings`.
<!-- [2026-11-02 11:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — S021-26 -->
- **Phương án khắc phục cho mã tiền kiểm `IN-*`** (`INTAKE_REMEDIES`, bizcity_remedy@1): mọi mã `block` / `warn` có bước sửa ở nguồn, màn danh mục khi thiếu mã, việc cấm; phát hiện trả `remedy`; SC-FIX-1 kiểm (ca tự kiểm `repo-bad`). Sổ màn thêm DM02 / DM03 / DM10.
<!-- [2026-11-02 11:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 lần 0 -->
- **Bộ kịch bản nghiệm thu ca chuẩn Hợp đồng** `apps/api/test/golden-hop-dong.test.ts` (GC-1..GC-12, PHASES 4.5): chấm module `modules/hop-dong` do Claude sinh ra chỉ qua HTTP / MCP; chưa có module thì bỏ qua.
<!-- [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 -->
- **Năng lực cho module SDK theo ca chuẩn Hợp đồng** (PHASE-014 W4): workflow YAML dùng được cho chứng từ của module (`@bizcity/module-sdk` xuất `loadWorkflow`; quyền `<module>:<việc>`; mã dời sang `@bizcity/platform/core/workflow`, `apps/api/src/core/workflow.ts` chuyển tiếp); khoá cấu hình module tự khai (`modules/<key>/settings.registry.json`); hook `masterdata.referenceCheck` (xoá đối tượng còn được module dùng → `CONFLICT`); subscriber có `ctx.module`, `ctx.settings`, `ctx.notify`.
- **Thông báo trong ứng dụng** (`notify.inapp`, migration `0060_thong_bao`): `ctx.notify.send` cho module, chuông trên thanh trên cùng, `GET /api/v1/notifications`, `POST /api/v1/notifications/read`.
- **Slot giao diện** (`ui.slots`): `partner.detail.tab` (thẻ trong hồ sơ khách), `dashboard.widget` (ô trên Tổng quan).
<!-- [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W2/W3 -->
- **Lệnh `bizcity`** (gói `@bizcity/cli`, PHASES 4.1): `npx bizcity module new <key>` sinh module từ `templates/starter-module`; `module check <key>` chạy luật module, typecheck, test hợp đồng module trên CSDL test; `migrate`, `ledger verify`, `doctor`. [docs/ops/CLI.md](docs/ops/CLI.md) §1b.
- **Template module** `templates/starter-module/` (PHASES 4.2) kèm AGENTS.md riêng; **`@bizcity/ui-kit`** (PHASES 3.8, năng lực `ui.kit` → available): màn của module dùng thành phần và client API của Core qua gói này, không import `apps/web`.
- **Web nạp phần giao diện của module SDK** (`modules/<key>/web/index.tsx`): mục Tổng quan, menu, route dưới `/app/<key>/` chặn theo quyền. Chưa có slot.
- Test hợp đồng cho mọi module trong `modules/` (`apps/api/test/sdk-modules.contract.test.ts`): bảng có RLS + COMMENT, action manifest = code, quyền mang tiền tố module, GET trả 200, viewer không ghi được.
<!-- [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W1 -->
- **Nạp module viết bằng `@bizcity/module-sdk`** (PHASE-014 W1, [BIZCITY-EXTENSION](docs/contracts/BIZCITY-EXTENSION-v1.md) §3): thư mục `modules/<key>/` có `bizcity.module.json` + `api/index.ts` (`export default defineModule(...)`) được API tìm và nạp như phân hệ — registry, băm thư mục, bật / tắt theo đơn vị; route sinh từ action nằm dưới `/api/v1/m/<key>/`; quyền khai trong manifest vào registry quyền; subscriber vào bộ sự kiện. Mã module lỗi hoặc khoá trùng phân hệ của Core thì dừng khởi động. Biến mới `BIZCITY_MODULES_DIR` (mặc định `<gốc repo>/modules`). SDK xuất thêm `sql` cho bảng của chính module.
<!-- [2026-11-02 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.15 manual_journal (K2); PHASE-010 2.8 gói mua-hang-domain -->
- **Phiếu kế toán module lập — `docType: manual_journal`** (PHASES 3.15, [ADR-0015](docs/adr/ADR-0015-chot-sdk-v1-moi-thu-qua-be-su-kien.md) Q1, `bizcity_ledger_intake@1` 1.3.0, năng lực `ledger.manual-journal` → available): module nộp qua `ctx.ledger.submit` dòng `{ reasonCode, amount, partnerCode? }`, **không** số tài khoản, không thuế, không hoá đơn (khuôn đóng). Lý do có loại mới **`journal`** với tài khoản Nợ / Có (migration `0058_ly_do_phieu_ke_toan`; màn Lý do – tài khoản ACC18; gói định khoản `debitAccount` / `creditAccount`, SC-TPL-1 kiểm). Chưa có lý do journal nào trong gói nền — kế toán trưởng chốt danh sách (đặc tả K2).
<!-- [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W1–W4 -->
- **Mọi cảnh báo kèm phương án khắc phục có cấu trúc** (PHASE-022 W1, [bizcity_remedy@1](docs/contracts/BIZCITY-REMEDY-v1.md)): mỗi kiểm tự chẩn đoán và mỗi mục bảng kiểm khoá kỳ có `remedy` — các bước (màn cần mở, ai làm), mã kiểm lại, `stopTheLine` cho lỗi toàn vẹn sổ, việc không được làm. Check **SC-FIX-1** (chặn) bắt kiểm thiếu remedy hoặc trỏ màn không có trong menu. Dải cảnh báo ở màn lập chứng từ hiện từng bước kèm nút mở màn.
- **8 kiểm mới cho khoảng trống** (PHASE-022 W2, chỉ đọc, mức warn): `CASH_NEGATIVE`, `ACCOUNT_WRONG_SIDE`, `TRANSIT_NONZERO`, `DEBT_MATCH_LEDGER`, `COGS_STALE`, `STOCK_ADJUST_NO_REASON`, `DEPRECIATION_OPEN`, `CONFORMANCE_STALE` (L3). Tài khoản đọc từ tài khoản ngầm định / công nợ / quy tắc kết chuyển của đơn vị, không viết cứng.
- **Danh mục giả định lỗi F22 + bộ chạy** (PHASE-022 W3): 92 ca trong 10 nhóm (môi trường, chứng từ, thuế, kho, cuối kỳ, sổ, công nợ, tiền, tài sản, phân quyền), mỗi ca có bằng chứng (test, lane, công thức gây lỗi) hoặc lý do chưa làm; bảng điểm `scenario-board.json`.
- **Bàn đánh giá theo vai** (PHASE-022 W4, menu Hệ thống → Bàn đánh giá HT08): checklist giả định lỗi theo ba vai — kế toán trưởng, kiểm soát / ban kiểm soát, thanh tra thuế (tự rà trước, không phải kết luận của cơ quan thuế); trạng thái Đạt / Cảnh báo / Lỗi / Chặn đúng / Chưa kiểm được / Kiểm ở màn khác, không điểm %; mỗi ca bốn khối Hiện tượng · Vì sao · Cách khắc phục · Kiểm lại; in biên bản. API `GET /api/v1/system/review-board?persona=` (`core.review.board`), `GET …/review-board/recheck?code=` (`core.review.recheck`, chạy lại đúng một mã), quyền mới `review:read`. Không có nút sửa sổ, tắt kiểm hay bỏ qua.
- **Vai trò `auditor` (Kiểm soát / ban kiểm soát)** (migration `0057_vai_tro_kiem_soat`): chỉ xem như `viewer` + Bàn đánh giá; không ghi, không cấu hình.
<!-- [2026-11-02 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W2 bể chờ -->
- **Bể chờ đầu vào — W2** (PHASE-021, PHASES 2.18, năng lực `intake.inbox` → available): chứng từ cửa nạp từ chối (đơn, lô, `submit`, khoá app) được giữ nguyên văn + mọi phát hiện + điểm ở bảng `intake_inbox` (migration `0059_be_cho_dau_vao`), phản hồi lỗi thêm `error.intake` (lô: `intakeId`); gửi trùng gộp một mục; nguồn gửi lại đúng thì mục tự đóng; `GET /api/v1/intake`, `/intake/:id`, `POST /intake/preflight` (Kiểm thử, lưu mục thử); hạn giữ 90 / 7 ngày. Chưa có màn (W3).
<!-- [2026-11-02 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W1 tiền kiểm -->
- **Tiền kiểm chứng từ — W1** (PHASE-021, PHASES 2.17, ADR-0014, năng lực `intake.findings` → available): danh mục 20 mã lỗi đầu vào `IN-*` (khuôn, số học, danh mục, nghiệp vụ) viết cho người mới — vì sao kế toán cần, sửa ở nguồn thế nào, trang bài học `docs/huong-dan/loi-dau-vao/`; bộ tiền kiểm gom **mọi** lỗi của một chứng từ trong một lần bằng chính luật cửa nạp, chấm điểm 0–100. Chưa lưu bể chờ / chưa có màn (W2, W3).
<!-- [2026-11-02 06:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-11 -->
- **Rulepack nháp thuế GTGT (C03 `vat-vn`) và hoá đơn (C04 `einvoice-vn`)**, phạm vi hẹp (S020-11): bốn kiểm tự chẩn đoán L3 mới, chỉ đọc, mức warn — `VAT_REDUCED_RATE` (8% ngoài thời gian giảm; thời gian là tham số của ca trong rulepack), `VAT_INPUT_NONCASH` và `INVOICE_FIELDS` (dùng lại `taxIssues` của màn Bổ sung thông tin thuế), `INVOICE_ISSUE_DATE`. Schema ca `bizcity_vn_case` 1.1.0 thêm `scenario.params`. Gói `@bizcity/vn-rulepacks` 0.3.0. Mọi căn cứ còn chờ rà; bản cài tự duyệt được (cần người duyệt thuế).
<!-- [2026-11-02 05:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — ADR-0016 -->
- **Duyệt rulepack tại bản cài** ([ADR-0016](docs/adr/ADR-0016-duyet-rulepack-tai-ban-cai.md), migration `0056_duyet_rulepack`): bản cài tự chủ tự duyệt rulepack còn nháp cho đơn vị mình (quyền mới `conformance:approve`: chủ đơn vị, kế toán trưởng). `GET /api/v1/conformance/rulepacks`, `POST …/rulepacks/approve`, `…/revoke`. Lượt duyệt gắn phiên bản + băm nội dung, cập nhật gói rulepack thì phải duyệt lại. Kết quả dựa trên duyệt này mang nhãn "Đạt theo duyệt của đơn vị", không mang nhãn Bizcity; báo cáo có `approval_basis`. Màn Kiểm chuẩn có khối "Rulepack và duyệt tại đơn vị".
<!-- [2026-11-02 03:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-20 / S020-21 / lịch đêm -->
- **Màn Hệ thống → Kiểm chuẩn (HT06) và Hồ sơ kế toán (HT07)** (S020-20): ba thẻ Module / Cấu hình / Doanh nghiệp, mỗi thẻ một kết quả và số ca theo 6 trạng thái (không điểm %); ma trận ca có căn cứ điều khoản + trạng thái rà, "Vì sao", "Việc cần làm" (link sang màn sẵn có); xu hướng các lượt gần đây (`GET /api/v1/conformance/runs`, `core.conformance.list`). Màn hồ sơ: xem hồ sơ áp cho hôm nay, lịch sử, phát hành bản mới.
- **Cảnh báo kiểm chuẩn ở màn lập chứng từ và trước khoá kỳ** (S020-21, ADR-0012 T3 / T4): `GET /api/v1/conformance/advisories` (`?date` cho chứng từ, `?year&month` cho kỳ), tính ngoài giao dịch ghi sổ, chỉ thông tin. Lưu phiếu khi còn cảnh báo, hoặc khoá kỳ khi còn cảnh báo (kèm lý do ≥ 10 ký tự), thì ghi một dòng bằng chứng qua `POST /api/v1/conformance/advisories/ack` (`core.conformance.acknowledge`); khoá API / AI không xác nhận thay. Khoá kỳ vẫn chỉ bị chặn bởi lỗi mức error như cũ. Gắn ở phiếu kế toán, phiếu thu chi, khoá kỳ, ACC14 (định khoản hàng loạt: một dòng bằng chứng cho cả lô, ngữ cảnh `documents`) và phiếu hàng <!-- [2026-11-02 04:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-21b -->.
- **Kiểm chuẩn mỗi đêm**: subscriber `core.conformance-nightly` nghe `bizcity.clock.daily` (01:00 giờ VN), mỗi đơn vị một lượt, actor `system:nightly`.
<!-- [2026-11-02 10:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-19: lớp Doanh nghiệp của Conformance Engine -->
- **Lớp Doanh nghiệp của Conformance Engine** (S020-19, Q020-6): hai kiểm tự chẩn đoán L3 mới, chỉ đọc, mức warn, không chặn khoá kỳ: `INVENTORY_NEGATIVE` (tồn kho âm cuối ngày theo mặt hàng × kho) và `PERIOD_CLOSE_OPEN` (tháng qua quá 30 ngày còn thiếu giá vốn, kết chuyển, khoá sổ, hoặc giá vốn tính lại sau kết chuyển). Bản lane DG-INV-1, DG-CLOSE-1. Lượt Kiểm chuẩn trên bản cài nay đánh giá ba lớp; báo cáo `bizcity_vn_conformance_report` 1.1.0 thêm `cases[].layer` và `layer_results` (kết quả riêng cho Module, Cấu hình, Doanh nghiệp). Gói `@bizcity/vn-rulepacks` 0.2.0.
<!-- [2026-11-02 03:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — Conformance Engine trên bản cài (S020-18) -->
- **Conformance Engine chạy trên bản cài** ([ADR-0012](docs/adr/ADR-0012-conformance-engine-tru-cot-kernel.md), S020-18, mức Kernel K1, migration `0055_kiem_chuan`): `POST /api/v1/conformance/runs` (`core.conformance.run`, quyền mới `conformance:run`) đánh giá đơn vị theo rulepack có hiệu lực, lớp Module + Cấu hình, bằng chứng từ tự chẩn đoán của chính đơn vị; lưu ảnh chụp chỉ thêm ở `conformance_runs`. `GET /api/v1/conformance/runs/latest` (`core.conformance.latest`, quyền `conformance:read`, AI đọc được). Hai kiểm tầng L5 mới `PROFILE_DECLARED`, `PROFILE_PACK_REGIME` (mức warn). Dữ liệu luật chuyển thành gói `packages/vn-rulepacks` (`@bizcity/vn-rulepacks`) kèm bộ đánh giá thuần `engine.mjs` dùng chung với `--certify`. `bizcity_action@1` 1.1.0-draft thêm `sideEffects: analysis`. Chỉ đọc sổ, không chặn ghi sổ.
<!-- [2026-11-02 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — hồ sơ kế toán của đơn vị (ADR-0013, migration 0049) -->
- **Hồ sơ kế toán của đơn vị có phiên bản** ([ADR-0013](docs/adr/ADR-0013-ho-so-ke-toan-co-phien-ban.md), mức Kernel K1, migration `0054_ho_so_ke_toan`): năm tài chính (tháng bắt đầu), chế độ kế toán (TT200 / TT99 / TT133 / TT152), loại pháp nhân; hiệu lực từ ngày đầu một năm tài chính, không phát hành vào năm đã có kỳ khoá, chỉ thêm, có bằng chứng. `GET /api/v1/accounting/profile` (`accounting.profile.get`, AI đọc được), `POST /api/v1/accounting/profile/publish` (`accounting.profile.publish`, `settings:write`). Chưa khai thì trả `current: null` — Core không đoán chế độ. Báo cáo năm, kết chuyển cuối năm vẫn theo năm dương lịch (chưa đổi).
<!-- [2026-11-01 11:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — bộ kiểm chuẩn pháp lý Việt Nam: kho nguồn pháp lý, 4 schema, 3 rulepack nháp, check SC-VNC-1/2, luật R-VNC, audit nền VNCONF-001 -->
<!-- [2026-11-02 12:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — Conformance Engine (ADR-0012 đề xuất) + lệnh --certify -->
<!-- [2026-11-02 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — ADR-0012 chấp nhận + T1–T8, R-VNC-10, rulepack C09 -->
- **ADR-0012 chấp nhận** (02/11/2026) kèm tinh chỉnh T1–T8 và nguyên tắc: Core đơn giản, lean, chặt chẽ; phân tích, cảnh báo, đánh giá chỉ để người dùng ra quyết định ([R-VNC-10](docs/rules/RULE-VN-CONFORMANCE.md)). Schema rulepack thêm `layer` và miền `internal`; rulepack nháp **C09 `enterprise-period-vn`** (lớp Doanh nghiệp, 4 ca); `--certify` coi phát hiện của check mức info ở lớp Doanh nghiệp là ca không đạt.
- **Conformance Engine — kiến trúc trụ cột Kernel** ([ADR-0012](docs/adr/ADR-0012-conformance-engine-tru-cot-kernel.md), [20-KIEN-TRUC](docs/phases/PHASE-020-KIEM-CHUAN-PHAP-LY-VN/20-KIEN-TRUC-CONFORMANCE-ENGINE.md)): trong Core, bật mặc định, menu Hệ thống → Kiểm chuẩn; ba lớp Module · Cấu hình · Doanh nghiệp; Registry hiệu lực cấp điều khoản (thêm TT152/2025, provision chuyển tiếp TT200); ba cổng — Build chặn, **Posting chỉ thông tin (người dùng quyết định ghi sổ)**, Compliance Report; bảng điểm theo ma trận BizCity. Chưa đổi mã chạy app.
- **Một lệnh chứng nhận** `node tests/conformance/selfcheck.mjs --certify [--module] [--profile] [--runtime]`: ba cổng (tĩnh · CSDL · runtime vitest các tệp ca dẫn) + tuân thủ VN theo rulepack chọn theo hồ sơ `bizcity_vn_profile@1`, phiên bản, ngày hiệu lực (R-VNC-4, fail closed); ra `vn-conformance-report.json`, `vn-junit.xml`, `CERTIFICATE.md`; kết luận CERTIFIED / COMPATIBLE / FAIL.
- **Bộ kiểm chuẩn pháp lý Việt Nam — nền** ([PHASE-020](docs/phases/PHASE-020-KIEM-CHUAN-PHAP-LY-VN/README.md), VNCONF-001/002; chưa đổi mã chạy, chưa chứng nhận gì): kho nguồn pháp lý máy đọc `packages/vn-rulepacks/registry/legal-sources.json` (17 văn bản, tất cả `pending`), 4 schema (`bizcity_vn_legal_registry@1`, `bizcity_vn_rulepack@1`, `bizcity_vn_case@1`, `bizcity_vn_conformance_report@1`), catalog C01–C08, 3 rulepack nháp (toàn vẹn kế toán 8 ca, chế độ kế toán 5 ca, ranh giới plugin 6 ca) ánh xạ sang kiểm tự động đang có kèm khoảng trống; check **SC-VNC-1** (schema) và **SC-VNC-2** (cổng phê duyệt fail-closed: approved đòi căn cứ đã rà, hai người duyệt, golden hash; REVIEW_REQUIRED / NOT_TESTED không tính PASS) có ca tự kiểm; luật [R-VNC-1..9](docs/rules/RULE-VN-CONFORMANCE.md); quy trình [docs/compliance/](docs/compliance/README.md); audit nền [VN-CONFORMANCE-BASELINE-2026-11-01](docs/audits/VN-CONFORMANCE-BASELINE-2026-11-01.md).
<!-- [2026-11-02 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — giai đoạn 2: allocateDebt, core.*.upsert + seed, module-sdk/web -->
- **SDK 1.0.0 — giai đoạn 2** (PHASES 3.16–3.18): `ctx.ledger.allocateDebt` (đối trừ công nợ cùng tài khoản giữa hai chứng từ của module); action `core.partner.upsert` / `core.product.upsert` (`POST /api/v1/partners/upsert`, `/products/upsert`) và `seed[]` trong manifest (`POST /api/v1/system/modules/:key/seed`, chạy thử được); `@bizcity/module-sdk/web` (`defineWebModule`). Phiếu kế toán từ module (`manual_journal`, 3.15): đặc tả định khoản chờ kế toán trưởng ký.
<!-- [2026-11-02 05:55 PM Johnny Chu - Chu Hoàng Anh] ADR-0015 — chốt SDK v1 -->
- **SDK v1 chốt** ([ADR-0015](docs/adr/ADR-0015-chot-sdk-v1-moi-thu-qua-be-su-kien.md), chủ duyệt): phiếu kế toán từ module là `manual_journal` theo lý do (chỉ Kế toán tự chọn tài khoản), `ctx.ledger.allocateDebt` cho đối trừ cùng tài khoản, `seed[]` trong manifest, `@bizcity/module-sdk/web`. Nguyên tắc: **mọi thứ chạm sổ qua bể sự kiện** (R-EVENT-14). Bốn năng lực này có kiểu, đang ở lộ trình 3.15–3.18.
<!-- [2026-11-02 05:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.3 quyền module + ctx.ledger.cancel / get -->
- **Quyền theo module** (PHASES 3.3, năng lực `permissions.module` → available): module khai quyền mới trong `permissions[]` của manifest; vai trò nhận theo `roles`; quyền rủi ro cao không cho trợ lý AI làm thay; action khai quyền lạ thì API dừng khởi động; `GET /api/v1/system/permissions` liệt kê theo module.
- **`ctx.ledger.cancel` / `ctx.ledger.get`** (SDK v0.2): module báo huỷ / xem trạng thái chứng từ của chính mình, đi cổng Kernel.
<!-- [2026-11-02 04:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — PR-4: CSDL theo module (3.10) -->
- **CSDL riêng cho module** (PHASES 3.10, ADR-0011 D4, năng lực `data.migrations.module` → available): `npm run module -w @ketoan/api -- migrate <key>` chạy migration của module bằng vai trò `mod_<key>_owner` — chỉ sở hữu schema `mod_<key>`, PostgreSQL từ chối mọi lệnh chạm bảng sổ / Kernel; bảng module thiếu `tenant_id` / RLS / FORCE / chính sách thì huỷ. Lúc chạy, `ctx.data.module(fn)` đọc ghi bảng của module bằng `mod_<key>_rw`.
<!-- [2026-11-02 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — PR-3: registry module + vòng đời (3.13) -->
- **Registry module và bật / tắt theo đơn vị** (PHASES 3.13, ADR-0011 D1, D2, năng lực `modules.lifecycle` → available):
  - Bản cài: bảng `module_registry` ghi phiên bản, hash thư mục, trạng thái mỗi phân hệ / add-in. Job cài đặt tự đồng bộ; lệnh `npm run module -w @ketoan/api -- list / sync / activate / deactivate / verify`. Bản thật chỉ nạp module `active` đúng hash; lệch → bỏ riêng module đó, chẩn đoán DG-MOD-1 đỏ.
  - Đơn vị: chủ đơn vị bật / tắt phân hệ (`POST /api/v1/system/modules/disable` / `enable`, có chạy thử báo ảnh hưởng, bằng chứng). Phân hệ tắt: route trả `MODULE_DISABLED`, giao diện ẩn phân hệ, sự kiện tới phân hệ đó ghi `skipped`. Dữ liệu, chứng từ, bút toán giữ nguyên; Kế toán và Hệ thống không tắt được.
<!-- [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — PR-2b: app ngoài tiến trình (3.14, ADR-0011 mức 2) -->
- **App ngoài tiến trình** (PHASES 3.14, ADR-0011 mức 2, năng lực `apps.external` → available; [docs/api/ung-dung.md](docs/api/ung-dung.md)): dịch vụ riêng, ngôn ngữ bất kỳ, chỉ nói chuyện qua API công khai.
  - Manifest `kind: "app"` (`bizcity_module` 1.2.0-draft): `app.scopes` (quyền Core app xin, chỉ đọc / nộp chứng từ / danh mục), `events.subscribes` + `app.webhook.url`, `ui.origin` + `ui.entry`. Cài vào bản cài bằng manifest trong `apps/api/src/ung-dung/<key>/` + `APP_KEYS`, không quét thư mục.
  - Màn **Tiện ích → Ứng dụng kết nối** (TI13): chủ đơn vị kết nối (đồng ý phạm vi), tắt / bật, đồng ý phạm vi mới, xoay khoá; khoá API và bí mật webhook hiện một lần. App có giao diện hiện ở nhóm Tiện ích, mở trong khung nhúng `/ung-dung/<key>`.
  - Khoá app: quyền đúng phạm vi đã đồng ý; nộp chứng từ chỉ `docKey` `<app>:…`, nguồn = app, ở mọi cửa nạp; bằng chứng ghi `via app:<key>`.
  - Webhook trên outbox có sẵn (`bizcity_event` 1.1.0-draft §7a): subscriber `<app>.webhook`, chỉ đơn vị đã kết nối có việc giao, ký `Bizcity-Signature` HMAC-SHA256, `Idempotency-Key` = id sự kiện, thử lại 10 lần rồi `dead`.
  - Khung nhúng (`bizcity_extension` 1.1.0-draft §3a): iframe sandbox không điều hướng trang chủ, vé ≤ 5 phút qua `postMessage`, app đổi vé bằng khoá của nó (`POST /api/v1/apps/ticket/exchange`); giao thức đóng `bizcity.ready` / `context` / `navigate` / `toast` / `resize`, kiểm origin hai chiều.
<!-- [2026-11-02 01:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — PR-2: @bizcity/module-sdk v0.1, ctx.ledger.submit, core.document.submit, ctx.settings.get -->
- **`@bizcity/module-sdk` v0.1** (PHASES 3.1, ADR-0011 D6): gói `packages/module-sdk` — mặt tiền duy nhất module import từ Bizcity: `defineModule` (kiểm action / subscriber khớp manifest), `defineAction`, `defineSubscriber`, kiểu `ctx`, `Errors`, `z`, tiền, `docRef`. Không mở `db`, bảng Kernel, `postDocumentIn`, `eventStore`.
- **`ctx.ledger.submit(doc)`** (năng lực `ledger.submit`, ADR-0011 D5): module nộp chứng từ `bizcity_ledger_intake@1` trong giao dịch của action — dữ liệu module và sổ cùng commit hoặc cùng huỷ, dry-run huỷ được. `docKey` phải mang tiền tố `<module>:`, `sourceSystem` = mã module; chỉ action ghi được nộp.
- **Action `core.document.submit`** (`POST /api/v1/documents/submit`, `bizcity_ledger_intake` 1.2.0): nộp chứng từ qua runtime action — `Idempotency-Key`, biên nhận bằng chứng `meta.receipt`, `?dryRun=1` trả bút toán dựng thử. Lỗi định khoản trả mã lỗi, không lưu chứng từ trạng thái lỗi. Cửa cho app ngoài tiến trình (ADR-0011 mức 2); `POST /api/v1/documents` giữ nguyên.
- **`ctx.settings.get(key)`** (năng lực `settings.registry` → available, PHASES 3.6): đọc cấu hình đơn vị theo `bizcity-settings.registry.json` — khoá lạ là lỗi, module chỉ đọc khoá mình sở hữu, chưa đặt thì trả mặc định. Image API chép kèm tệp registry.
<!-- [2026-11-01 11:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — PR-1 manifest 12 gói, SC-MOD-3 block, waiver có hạn, GET /system/modules?detail=true -->
- **Manifest `bizcity.module.json` cho 9 phân hệ + 3 add-in** (PHASES 3.2, PHASE-011 S011-3): khai năng lực cần, action, docType nộp sổ, bảng sở hữu, khung nhìn đọc, workflow, giao diện. API nạp lúc khởi động, lệch `key` / `label` / `kind` / `version` với mã thì dừng; bản dựng chép manifest sang `dist`. `GET /api/v1/system/modules?detail=true` trả manifest tóm tắt của phân hệ + add-in đang bật (mặc định giữ mảng mã). Bộ kiểm: SC-MOD-3 lên **block** (thiếu manifest, `key` lệch thư mục, `kind` sai chỗ, `owners` lệch CODEOWNERS); SC-CON-2 nhận `waivers` có hạn (bắt buộc `expires`, miễn đúng luật, in ra bảng điểm). Waiver hiện có: STD-MOD-2 (Quỹ, Mua hàng, Thuế — A-17) và STD-ACT-6 (Kế toán: action `accounting.*` là tên công cụ MCP), hạn 2027-03-31.
- **Bản mẫu tĩnh Phân hệ và app** ([phan-he.html](docs/phases/PHASE-011-MODULE-SDK/mockups/phan-he.html)): launcher "＋ Thêm phân hệ", trang Phân hệ theo đơn vị / bản cài / app ngoài, chi tiết và tắt module, app ngoài trong iframe; checklist code CK-1…CK-20 cho 3.13, 3.14.
<!-- [2026-11-01 10:16 PM Johnny Chu - Chu Hoàng Anh] ADR-0011 — plugin ba mức tin cậy, không drop-in; lộ trình 3.13, 3.14; năng lực modules.lifecycle, apps.external (planned) -->
- **Quyết định kiến trúc plugin** ([ADR-0011](docs/adr/ADR-0011-plugin-ba-muc-tin-cay.md), chủ dự án duyệt 01/11/2026; chưa đổi mã chạy): ba mức tin cậy — module trong mã nguồn bản cài (tự host, trong tiến trình, bộ kiểm bắt buộc) · app ngoài tiến trình (khoá API có phạm vi, webhook sự kiện ký HMAC, nhúng iframe) · gói ký (Phase 5). Không drop-in (chép thư mục là chạy). Hai mức bật (bản cài × đơn vị), chỉ nạp module đúng hash bản build, migration module chạy bằng vai trò `mod_<key>_owner`, ghi sổ chỉ qua `submit`. Lộ trình thêm 3.13 (registry + vòng đời), 3.14 (app ngoài tiến trình); năng lực `modules.lifecycle`, `apps.external` (planned).
- **Ký theo vai trên mọi chứng từ** (năng lực `documents.signatures`, migration `0048`, PHASES 2.7): `ctx.documents.sign / signatures / unsign` — chữ ký gắn phiên bản hiện tại (phiên bản mới thì chữ ký cũ hết hiệu lực), chỉ người dùng đăng nhập ký (khoá API, AI không ký thay người), huỷ: người đã ký hoặc chủ đơn vị; `GET /api/v1/document-signatures`. Phiếu kế toán giữ luồng ký 4 vai cũ.
<!-- [2026-11-01 04:13 PM Johnny Chu - Chu Hoàng Anh] ADR-0010 — OpenTelemetry từ lõi (PHASE-018 W5): span ở khớp nối Platform + cổng Kernel, lọc thuộc tính, traceparent qua outbox -->
- **Truy vết OpenTelemetry từ lõi** (PHASE-018 W5, ADR-0010; mức Kernel K1 — chỉ bọc cổng `kernel/public.ts`, hành vi ghi sổ không đổi):
  - `packages/platform/src/core/tracing.ts` (tệp duy nhất import `@opentelemetry/*`): span ở mọi khớp nối — HTTP, MCP, `runAction`, cổng Kernel, câu CSDL (chỉ loại câu + bảng), phát / giao sự kiện outbox, gọi ra ngoài bằng `fetch`. Mọi span mang `bizcity.module` và `bizcity.outcome` (`ok` · `rejected` = từ chối đúng luật, không phải sự cố · `error`).
  - Thuộc tính đi qua danh sách cho phép ngay ở bộ xuất: không số tiền, tên, MST, câu SQL, token rời tiến trình.
  - `traceId` trong log, trong phản hồi lỗi (`error.traceId`, `bizcity_errors` 1.1.0-draft) và trong bằng chứng (`audit_logs.trace_id`); sự kiện outbox lưu `trace_parent` để span giao nối (link) về yêu cầu gốc — migration `0047` chỉ thêm hai cột cho phép NULL.
  - `ctx.trace.step(name, fn)` cho module tự chia bước; check SC-OBS-2 chặn module import thẳng SDK truy vết và thuộc tính ngoài danh sách.
  - Bộ giám sát thêm OTel Collector (lấy mẫu đuôi: mọi trace lỗi / chậm > 1 s + `TRACE_SAMPLE_PERCENT`%) và Tempo (7 ngày); Grafana nối trace ↔ log ↔ số đo. Không bật bộ giám sát: không gửi trace đi đâu.
- **Thiết kế OpenTelemetry từ lõi kiến trúc** ([ADR-0010](docs/adr/ADR-0010-opentelemetry-tu-loi.md), chủ dự án quyết 01/11/2026):
  - Sáu lớp bảo đảm: Accounting Kernel (ghi sổ đúng) · PostgreSQL + Audit Ledger (bằng chứng) · OpenTelemetry (hành trình thực thi) · Prometheus (sức khoẻ, hiệu năng) · Grafana + Tempo + Loki (điều tra) · Alertmanager (thông báo).
  - Span chỉ đặt ở khớp nối Platform (HTTP, MCP, `runAction`, outbox, CSDL, gọi ra ngoài), cộng một lần bọc cổng `kernel/public.ts` (K1). Mọi span mang `bizcity.module`, nên module cộng đồng tự có trace và lỗi được khoanh tới module / bước mà không sửa Kernel.
  - Thuộc tính theo danh sách cho phép; luật R-OBS-7 / R-OBS-8.
  - Ghi vào [kiến trúc §7–§8](docs/architecture/README.md) và [OBSERVABILITY §1.1](docs/ops/OBSERVABILITY.md). PHASE-018 W5 nâng P1.
- **Chứng từ dùng chung** (năng lực `documents.numbering`, `documents.versions`, `documents.links`, `documents.attachments`; PHASES 2.7, PHASE-010 S010-2): `ctx.documents.nextNumber / saveVersion / versions / link / links / attach / attachments` trong action (ghi chỉ trên docRef của chính module); migration `0045` thêm `document_versions` (chỉ thêm, băm nội dung), `document_links`, `document_attachments` (tệp trên `DATA_DIR/attachments`, sha256, gỡ = `archived_at`), có RLS. HTTP cho giao diện: `/api/v1/document-versions`, `/api/v1/document-links`, `/api/v1/document-attachments` (gửi, gỡ, tải tệp).
- **Giám sát ghi sổ, sự kiện, đối soát** (PHASE-018 W1–W4, mức Kernel K0): số đo `bizcity_postings_total` / `bizcity_posting_failures_total` đọc từ `posting_log` (chỉ phần đã commit; tách **từ chối nghiệp vụ** — kỳ khoá, không cân, thiếu cấu hình — khỏi **lỗi kỹ thuật**), outbox (`bizcity_outbox_*`), gửi lặp (`bizcity_idempotency_requests_total`), mốc + kết quả tự chẩn đoán, số đơn vị theo dải hoạt động (không lộ đơn vị), trần pool, lỗi bộ thu. Bộ thu chạy giao dịch chỉ đọc có `statement_timeout` 5 s. Dashboard mới 07 Đường sự kiện, 08 Đa đơn vị, 09 Toàn vẹn sổ; 6 cảnh báo mới (`OutboxDeadLetter`, `OutboxBacklog`, `ReconciliationStale`, `DbPoolSaturation`, `MetricsCollectorFailing`, `PostingRejectionSpike` → kênh kế toán) có test `promtool`; sổ tay xử lý [docs/ops/RUNBOOK-CANH-BAO.md](docs/ops/RUNBOOK-CANH-BAO.md); luật dò `H-METRIC-LABEL`. Đường ghi sổ không đổi.
- **Cài nhanh 3 bước** `bash scripts/cai-nhanh.sh [--giam-sat]`: tạo `.env` với `JWT_SECRET` / mật khẩu Grafana ngẫu nhiên (không ghi đè `.env` đã có), tự ghép `infrastructure/monitoring/docker-compose.desktop.yml` trên Docker Desktop, chờ `/health/ready`, in địa chỉ đăng nhập. README thêm ảnh kiến trúc Core, mục giám sát Prometheus / Grafana / Loki, mục kết nối REST API + MCP cho trợ lý AI (17 công cụ).
- **Giám sát — hoàn thiện P1** (PHASE-018): CI chạy job `monitoring` (`promtool check config` / `test rules`, `amtool check-config`); check SC-OBS-1 chặn dashboard / luật cảnh báo dùng số đo `bizcity_*` không có trong mã; dashboard 01 / 03 / 04 thêm hàng sổ & sự kiện, bão hoà pool, ghi sổ theo hành động; `LOKI_LABELDROP=tenant` bỏ nhãn đơn vị khỏi Loki cho bản cài nhiều đơn vị (promtail `-config.expand-env`); job `db-migrate` tạo vai trò `ketoan_monitor` (chỉ `pg_monitor`) cho postgres-exporter khi có `PG_EXPORTER_PASSWORD`, `cai-nhanh.sh --giam-sat` tự sinh.
- **Danh mục chuẩn đọc qua `bizcity_read`** (năng lực `data.read-views`, PHASES 2.4, PHASE-007 S007-4): migration `0044` tạo 8 khung nhìn chỉ đọc `partners`, `products`, `branches`, `warehouses`, `unit_names`, `tax_codes`, `payment_methods`, `dimensions` — theo mã (kho trả `branch_code`, cửa hàng trả `parent_code`), RLS bảng gốc vẫn áp, chặn ghi, không có tài khoản / nhóm hạch toán của Kernel, không có tài khoản ngân hàng / ngày sinh / giới tính. SC-CON-2 kiểm manifest `data.reads` trỏ khung nhìn có thật.
- **Gọi action của module khác** (năng lực `actions.call`, PHASE-012 D012-16): `ctx.actions.call(id, input)` trong action, `callAction(id, input, auth)` cho service cũ — chỉ action đọc, quyền của người gọi, mã chưa đăng ký → `NOT_FOUND`. Action mới `accounting.report.income-statement` (B02, công cụ MCP `accounting.report.income_statement`) và `accounting.report.term-rules` (nhóm tài khoản ngắn / dài hạn B01).
- **Đọc sổ qua Kernel** (PHASE-012 S012-2, PHASES 3.7, năng lực `ledger.query`): schema `bizcity_read` với ba khung nhìn chỉ đọc `ledger_entries`, `ledger_lines`, `ledger_balances_daily` (migration 0043; RLS bảng gốc vẫn áp, ghi qua khung nhìn bị chặn); `ledgerQuery.query` hỏi số dư / phát sinh theo mã tài khoản, đối tượng, chi nhánh, chiều phân tích, mã hàng; `ctx.ledger.query` trong action. Mọi báo cáo, phân hệ, add-in, danh mục chuyển sang đọc khung nhìn; bộ kiểm SC-KERNEL-7 chặn đọc thẳng bảng `ledger_*` ngoài Kernel. `bizcity_ledger_intake` 1.1.0 (§7.1). Số liệu báo cáo không đổi.
- **Workflow khai báo** (PHASE-012 S012-1, PHASES 3.5, năng lực `documents.workflow`): luồng duyệt chứng từ khai bằng tệp `<loại>.workflow.yaml` (trạng thái thuộc 5 nhóm chuẩn, chuyển, quyền, duyệt nhiều cấp theo ngưỡng, tách nhiệm, chỉ người lập, bắt buộc lý do). Yêu cầu thanh toán và chứng từ mua hàng chạy theo YAML; hành vi, thông báo, đường dẫn giữ nguyên. `bizcity_document` 1.1.0-draft (§5.1).
- **Gợi ý lý do định khoản** (PHASE-012 S012-4, PHASES 3.12): `GET /api/v1/posting/reasons/suggest` (công cụ MCP `accounting.posting.reason_suggest`, AI đọc được) xếp hạng lý do tất định từ từ khoá / ví dụ của gói, tên lý do, lịch sử của chính đơn vị; `GET /api/v1/posting/reasons/readiness`. Manifest module khai `ledger.submits[].reasons` (`bizcity_module` 1.1.0-draft), bộ kiểm SC-CON-2 kiểm.
- **Gói định khoản nền** `db/packs/vn-tt99-nen.posting-pack.json` (S012-3b): cấu hình định khoản mặc định của đơn vị mới chuyển từ `seed.ts` sang gói; đơn vị mới nhận đúng dữ liệu như trước (đã so 49 dòng). `bizcity_posting_template` 1.1.0-draft: `paymentMethods[].receivable`.
- **Gói định khoản cài / xem trước / gỡ** (PHASE-012 S012-3, PHASES 3.11, `bizcity_posting_template@1` §5): `GET /api/v1/posting/packs`, `POST /api/v1/posting/packs/install` (`?dryRun=1` xem trước từng mục thêm / ghi đè / giữ / xung đột), `POST /api/v1/posting/packs/uninstall`; quyền `settings:write`. Mục đang khác cấu hình của đơn vị được giữ, trừ khi chọn ghi đè. Cài / gỡ phát hành một bản chính sách kế toán (ADR-0009 Q-5) — chứng từ trước ngày hiệu lực vẫn định khoản theo bản cũ. Năng lực `templates.posting` → available.
- **MCP `accounting.journal.post`** (PHASE-009 S009-2, Q009-1 a): trợ lý AI đề xuất phiếu kế toán / thu / chi **nháp** — sự việc `pending`, 0 bút toán, xem trước là bút toán dựng thử; người có quyền duyệt `POST /api/v1/vouchers/:id/approve` (action `accounting.journal.approve`, `ai: deny`) mới ghi qua eventStore. G2-04 đủ 3 công cụ ghi.
- **Chữ ký kiến trúc và dấu thay đổi (R-SIG)**: [docs/rules/RULE-SIGNATURE.md](docs/rules/RULE-SIGNATURE.md), bộ kiểm SC-SIG-1 (mọi tệp framework có chữ ký Johnny Chu – Chu Hoàng Anh) và SC-SIG-2 (đúng khuôn, không tên agent), công cụ `scripts/ky-dau.mjs`, `.github/copilot-instructions.md`. Ký bù 694 dấu lên 333 tệp framework theo giờ commit thật của từng phase (biên bản `docs/audits/AUDIT-2026-10-30-CHU-KY.md`).
- **Cô lập đơn vị ở tầng CSDL (RLS)** (PHASE-007, migration `0041`): mọi bảng có `tenant_id` (84 bảng) bật Row Level Security + FORCE + chính sách `tenant_isolation`; kết nối của một yêu cầu tự gắn đơn vị đã xác thực, nên một truy vấn quên lọc `tenant_id` cũng không đọc / ghi được dữ liệu đơn vị khác. Việc nền (migration, seed, dispatcher, đăng nhập) chạy như cũ. Tự chẩn đoán `TENANT_ISOLATION`. Migration chạy bằng kết nối riêng, không mượn pool của API.
- **Chính sách kế toán có phiên bản và ngày hiệu lực** (PHASE-005, ADR-0009, migration `0040`): mỗi bút toán định khoản theo luật và mỗi dòng nhật ký định khoản ghi phiên bản chính sách đã dùng; lịch sử ở `GET /api/v1/posting/policy/versions`; đổi chế độ bằng `POST /api/v1/posting/policy/publish` (ngày hiệu lực, ghi chú, không vào kỳ đã khoá). Tự chẩn đoán `POLICY_VERSION`.
- **Khôi phục tới một thời điểm (PITR)** (PHASE-008): `infrastructure/backup/docker-compose.pitr.yml` bật lưu WAL liên tục (chỉ cần PostgreSQL), `scripts/sao-luu-goc.sh` sao lưu gốc + dọn WAL cũ, `scripts/dien-tap-pitr.sh` diễn tập trên container tạm (khôi phục tới mốc T, kiểm sổ, đo RTO / RPO). Máy dev: RTO 8 giây, RPO ≤ 60 giây với 13.428 bút toán.
- **Trợ lý AI lập chứng từ nháp và đề xuất huỷ qua MCP** (PHASE-009): `accounting.document.create_draft` (bán, mua, thu, chi… theo khuôn nạp sổ) và `accounting.entry.reverse`. Luôn xem trước bút toán rồi người dùng xác nhận; kết quả luôn chờ kế toán duyệt ở ACC14, kể cả khi loại chứng từ đặt chế độ "Tự động". AI không duyệt, không khoá kỳ, không đổi cấu hình.
- **Sự kiện miền — transactional outbox** (PHASE-006, PHASES 3.4, migration `0039`): sự kiện ghi cùng giao dịch với dữ liệu, dispatcher trong tiến trình API giao ít nhất một lần, chống xử lý trùng, thử lại giãn nhịp, hết lượt → `dead` (tự chẩn đoán `EVENT_DEAD`), phát lại có bằng chứng (`POST /api/v1/system/events/replay`), xem tình trạng (`GET /api/v1/system/events`). Kernel phát `bizcity.ledger.entry.posted` / `.reversed`, `bizcity.period.locked` / `.unlocked`; đồng hồ `bizcity.clock.daily` / `.hourly`. Header `X-Correlation-Id` (mặc định mã yêu cầu) được ghi vào bằng chứng và sự kiện.
- Báo hệ thống bán hàng "danh mục đổi" nay đi qua outbox: không mất khi khởi động lại, tự thử lại khi bên kia lỗi, gửi kèm `Idempotency-Key`.
- **Một cửa ghi sổ cho sự việc Kernel tự lập** (PHASE-004, PHASES 2.1): phiếu kế toán tay, số dư đầu kỳ, kết chuyển, khấu hao / phân bổ, giá vốn ghi sổ qua `eventStore` (`modules/documents/event-store.ts`), không gọi thẳng `ledgerService`. Sổ không đổi (so 194 ô sổ cái trước / sau: trùng). Kết chuyển và giá vốn nay có `posted_version` và nhật ký định khoản như chứng từ khác; migration `0038` điền `posted_version` cho dữ liệu cũ. Tự chẩn đoán "sự việc đã ghi sổ có bút toán" không còn báo nhầm phiếu chuyển / điều chỉnh kho tổng tiền 0.
- Thư mục phase `docs/phases/PHASE-001…017`: mỗi việc lộ trình và mã checklist G thuộc đúng một phase (check SC-PHASE-1). Đánh giá codebase so với kiến trúc: `docs/audits/AUDIT-2026-10-30-KIEN-TRUC.md`. Lộ trình thêm việc 2.14 (chính sách có phiên bản), 2.15 (PITR), 2.16 (MCP ghi).
- Giấy phép **GPL-2.0-or-later** (`LICENSE`, cùng giấy phép với `bizcity-twin-ai`) và chính sách nhãn hiệu `TRADEMARK.md`. Trước đó repository chưa có giấy phép.
- Bộ chuẩn framework: CANON, luật `R-*`, hợp đồng `bizcity_*@N`, Bizcity Framework Standard v1 (7 hợp đồng module), ADR-0001..0006.
- Bộ kiểm chuẩn `tests/conformance/` gồm hai lane chạy song song:
  - selfcheck: tĩnh, không cần CSDL;
  - diagnostics: CSDL thật, chỉ đọc.

  Kèm theo: bảng điểm, danh sách nợ bánh cóc, tự kiểm trên dữ liệu mẫu, chế độ `--module`.
- Hợp đồng đề xuất:
  - `bizcity_posting_template@1` (gói định khoản theo ngành);
  - `bizcity_mcp@1` (công cụ MCP cho Cell / chatbot).
- Tài liệu: kết nối Cell bằng khoá 1API, port channel-gateway.
- Luật mới:
  - R-KER: thay đổi Kernel;
  - R-SEC: bảo mật;
  - R-REL: phát hành;
  - R-DIAG: tự chẩn đoán.
- `SECURITY.md`, `CHANGELOG.md`.
- Tra cứu mã số thuế: `DOANHNGHIEP_API_KEY`, `TAX_LOOKUP`.
- Đọc hoá đơn nhà cung cấp bằng dịch vụ AI: `INVOICE_AI_URL`, `INVOICE_AI_KEY`, `INVOICE_AI_TIMEOUT_MS`.
- `GET /api/v1/system/health` trả thêm `version`, `kernel`, `standard` (R-REL-1).
- Guard `requireUser()`, `requireAuthenticated()` cho route tự phục vụ (R-API-6).
- Migration `0030_hoa_don_ncc.sql`: bảng `supplier_invoices`, `supplier_invoice_lines`, `supplier_item_aliases` mà code Hoá đơn NCC đã dùng nhưng chưa có migration (khuôn theo `db/types.ts`).
- Migration `0032_vai_tro_ung_dung.sql`: vai trò CSDL `ketoan_app` cho API (không superuser, không sở hữu bảng); biến `DB_APP_USER`, `DB_APP_PASSWORD` (R-SEC-6).
- Phase 1:
  - nhãn lớp `// @bizcity-layer` ở mọi tệp `apps/api/src` (R-BOUND-10, `scripts/gan-nhan-lop.mjs`, SC-LAYER-1);
  - đồ thị phụ thuộc theo lớp, mốc `docs/audits/deps-2026-10-30.*` (`scripts/do-thi-phu-thuoc.mjs`, SC-LAYER-2);
  - bản nháp API `packages/module-sdk/API.md`.
- Tự chẩn đoán trong app (PHASES 2.10, RULE-SELF-DIAGNOSTICS):
  - `GET /api/v1/system/health/ready` (L1: migration, trigger bảo vệ sổ, CSDL ghi được); Docker healthcheck của `api` dùng điểm này;
  - `GET /api/v1/system/diagnostics` (L3 toàn vẹn sổ, quyền `reports:read`) và lịch sử `…/diagnostics/runs`;
  - bảng chỉ thêm `diagnostic_runs` (migration `0034_chan_doan.sql`);
  - mã lỗi mới `NOT_READY` (503).
- `GET /api/v1/system/capabilities`: bảng năng lực Bizcity Standard của bản đang chạy (PHASES 2.9).
- Test: `assertLedgerInvariants()` chạy sau mọi tệp test (PHASES 2.2).
- Runtime action `defineAction` (PHASES 2.5, `bizcity_action@1`):
  - quyền, kiểm input, giao dịch, bằng chứng tự động;
  - **chống gửi lặp** bằng header `Idempotency-Key` (bảng `action_requests`, migration `0035_action_requests.sql`);
  - chạy thử `?dryRun=1`;
  - mã lỗi mới `IDEMPOTENCY_CONFLICT`, `CAPABILITY_MISSING`, `MODULE_DISABLED`, `RATE_LIMITED`;
  - `GET /system/capabilities` liệt kê action.
- Bằng chứng chỉ thêm, có chuỗi băm (PHASES 2.6, `bizcity_evidence@1`):
  - migration `0036_bang_chung.sql`: `audit_logs` thêm cột bằng chứng; mọi dòng mới (kể cả nhật ký cũ do service ghi) vào chuỗi băm theo đơn vị;
  - **không sửa, xoá, TRUNCATE** được nhật ký thao tác;
  - action ghi trả biên nhận `meta.receipt`, ghi bằng chứng cả khi bị từ chối; `GET /api/v1/evidence/:id` kiểm lại;
  - tự chẩn đoán `EVIDENCE_CHAIN` phát hiện dòng bị sửa ngầm.
- **MCP cho trợ lý AI** (PHASES 2.11, 2.12, `bizcity_mcp@1`):
  - `POST /mcp`: Claude, ChatGPT hoặc agent khác đọc cân đối phát sinh, số dư tiền, công nợ theo đối tượng của đơn vị;
  - công cụ sinh tự động từ action, chỉ hiện công cụ người gọi có quyền;
  - ghi qua AI **luôn phải xem trước rồi người dùng xác nhận** (`confirm_token` một lần, 15 phút; migration `0037_mcp_xac_nhan.sql`);
  - bằng chứng ghi rõ "AI làm thay người dùng nào, qua kênh nào".
- **Tuyên bố tối thượng và 7 nguyên tắc kiến trúc** (Johnny Chu – Chu Hoàng Anh):
  - tuyên bố: SQL minh bạch, Accounting Core ổn định, cộng đồng tự do phát triển module nhưng không được thay đổi sự thật kế toán;
  - nguyên tắc AP-1..AP-7 khoá trong `bizcity-standard.json#principles`. Mỗi nguyên tắc trỏ tới check thực thi (SC-CMP-2). AP-6 là nợ đã biết, chờ outbox.
- **Ba lớp kiểm soát** Domain / Event / Compliance:
  - hợp đồng mới `bizcity_compliance@1`: 9 yêu cầu STD-CMP + ma trận pháp lý Việt Nam;
  - **ma trận tuân thủ tính tự động** trên bảng điểm từ `docs/standard/compliance-matrix.json` (SC-CMP-1). Ngày 2026-10-30: 59% (3 đạt, 4 một phần, 2 thiếu).
- **ADR-0007 chấp nhận: không dùng Prisma.** ADR-0008 chốt cây thư mục lean: `packages/kernel` một gói, `contracts/` theo ba lớp kiểm soát, sự kiện là gói Platform.
- **Migration** (R-DB-14..19):
  - SQL là nguồn sự thật;
  - migration đã phát hành bất biến (checksum);
  - `scripts/kiem-nang-cap.sh` + job CI `migrate-upgrade`: thử migration trên CSDL có dữ liệu sổ của bản phát hành trước;
  - migration do AI sinh không chạy production khi chưa kiểm + duyệt.
- **Bản công bố kiến trúc** (`docs/CONG-BO-KIEN-TRUC.md`, thiết kế: Johnny Chu – Chu Hoàng Anh):
  - 4 lớp hợp đồng: Domain, Capability, MCP Tool, Extension;
  - trình tự một lệnh ghi; đối chiếu mô hình 10 bước; mức ưu tiên P0–P3;
  - luật bắt buộc và checklist nhận việc 3 giai đoạn (G1–G3), kèm mẫu issue "Nhận việc".
- **Domain Contract** `bizcity_domain@1`: 22 bất biến kế toán (STD-DOM), mỗi bất biến ghi cách được bảo vệ; đổi = K3 + ADR.
- **Capability Contract**:
  - action ghi phải khai `sideEffects`;
  - `GET /api/v1/system/capabilities` công bố input / output schema, quyền, tác dụng phụ, idempotency, loại bằng chứng của từng action (STD-ACT-9).
- **MCP**:
  - công cụ của Core kế toán đổi miền `ketoan.*` → `accounting.*`;
  - thêm `accounting.balance.get` (số dư tài khoản tại một ngày, đọc thẳng sổ).
- **RULE-INFRASTRUCTURE**:
  - R-CACHE: không cache dữ liệu sổ, đọc nhất quán sau khi ghi;
  - R-OUTBOX: sự kiện cùng giao dịch, consumer idempotent;
  - R-BAK: sao lưu, PITR, kiểm khôi phục.
- `scripts/kiem-khoi-phuc.sh`: khôi phục bản sao lưu vào CSDL tạm, chạy kiểm toàn vẹn, so số dòng, ghi nhật ký (R-BAK-3).
- **Chuẩn hoá theo ADR-0007** (học từ bộ 27 gói tham chiếu, giữ sổ cái làm lõi, PostgreSQL là hạ tầng bắt buộc duy nhất):
  - **mã lỗi** `bizcity_errors@1`: danh mục máy đọc `ERROR_CATALOG` (HTTP, thử lại, thông báo, gợi ý), luật R-ERR, `details.reason`. Phản hồi lỗi có `error.requestId`;
  - **quan sát**:
    - mọi phản hồi có `X-Request-Id`; đọc `traceparent`;
    - log JSON một dòng mỗi yêu cầu (`tenant`, `actor`, `route`, `ms`, `errCode`);
    - `GET /metrics` Prometheus (HTTP, CSDL, action, MCP, sổ cái, tự chẩn đoán), có `METRICS_TOKEN` tuỳ chọn;
  - **bộ giám sát tuỳ chọn** `infrastructure/monitoring/`: Prometheus, Alertmanager, Grafana (6 dashboard), Loki + Promtail, exporter; 8 cảnh báo, trong đó có `LedgerIntegrityError`, `PostingBacklog`;
  - **cài nhanh** `bizcity_preset@1`: preset `thuong-mai-ban-le` + `scripts/cai-preset.mjs` (dữ liệu mẫu hư cấu, nạp qua API);
  - **tài liệu**: sơ đồ kiến trúc `docs/architecture/`, `CONTRIBUTING.md`, mẫu báo lỗi `.github/ISSUE_TEMPLATE/bao-loi.yml`, README mới, LAYOUT-7 / LAYOUT-8;
  - **bộ kiểm**: SC-ERR-1, SC-PRESET-1.

### Đổi
<!-- [2026-11-03 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 gộp main -->
- **Action trả thêm khoá vào `meta` của phản hồi** (`ctx.meta`): cổng danh mục (`gate`, `findings`, `held`) vẫn trả như trước sau khi lưu mặt hàng / đối tượng / mặt hàng catalog qua action. Khoá lõi (`requestId`, `receipt`, `idempotency`, `dryRun`) không bị đè. Gửi lặp cùng `Idempotency-Key` chỉ nhận lại dữ liệu và biên nhận, không nhận lại `gate / findings / held`.
- Sơ đồ tổ chức (thêm / sửa / xoá nút, gắn chi nhánh, khôi phục dữ liệu gốc, nhập Excel) và các "Khung Vì sao" kiểm thử khai báo mặt hàng / đối tượng / tài khoản đi qua `defineAction`; kiểm thử là action đọc.
<!-- [2026-11-03 01:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 7 -->
- **Mọi thao tác ghi qua `defineAction`** (SC-ACT-1 nay **chặn**): route ghi mới phải là action, hoặc khai `// @bizcity-route: <lý do>` ngay dòng trên (17 route cố ý giữ: đăng nhập, SSO, đổi mật khẩu, vé ứng dụng, nhịp online, MCP, mẫu in cá nhân, cửa nạp chứng từ, kéo kết nối, nạp mẫu module, dữ liệu mẫu Mua hàng). Thêm mục huấn luyện / chính sách / tệp đính kèm Mua hàng **bắt buộc `Idempotency-Key`** (giao diện đã gửi sẵn).
<!-- [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 6 -->
- **Thao tác theo lô chạy trong một giao dịch, mỗi mục một SAVEPOINT** (`ctx.data.item`, `inSavepoint` ở `@bizcity/platform/core/actions`): trạm định khoản, xác nhận nhận tiền, kết chuyển (cả dây chuyền tháng sau), kết chuyển năm, tính giá vốn, bỏ định khoản hàng loạt, sinh phiếu định kỳ, nhập Excel mặt hàng. Mục lỗi vẫn được báo trong kết quả và không chặn mục khác; khác trước: các mục đúng được lưu **cùng lúc khi cả lô xong** (trước: lưu dần), và lỗi ngoài từng mục huỷ cả lô thay vì để lại phần đã chạy. Kết chuyển năm và tính giá vốn nay không còn để lại nửa chừng khi một chi nhánh lỗi.
- Cửa nạp chứng từ (`POST /api/v1/documents`, `/batch`) và kéo chứng từ từ kết nối giữ nguyên cách cũ (có lý do ghi ở route: bể chờ dùng giao dịch riêng; nguồn được báo "đã nhận" sau mỗi trang).
<!-- [2026-11-03 09:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 5 -->
- **Thêm 16 route qua `defineAction`**: mặt hàng / loại hàng, bảng giá, nạp danh mục, quét hoá đơn NCC, khoá dữ liệu, thông tin đơn vị, bút toán tài sản, kế hoạch tiền, lịch bút toán lặp, tờ khai GTGT / bổ sung / TNDN, cấu hình kết nối. Lập bút toán tài sản, dòng kế hoạch tiền, lịch bút toán lặp **bắt buộc `Idempotency-Key`**.
- Runtime action: `expose.http.query` (trường lấy từ query của POST/PUT/PATCH), `expose.http.bodyLimit`; bằng chứng không chép `input` lớn hơn 64 KB (giữ cỡ; `inputHash` vẫn đối chiếu được thân gốc).
- `PUT /api/v1/catalog/products/:sku?new=false` nay hiểu đúng là `false` (trước: `z.coerce.boolean` coi chuỗi "false" là đúng).
<!-- [2026-11-03 07:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 4 -->
- **Mua hàng qua `defineAction`** (tồn max, hoá đơn NCC, chứng từ, chính sách, ĐVT): lập phiếu mua, hoá đơn NCC, yêu cầu điều chuyển / tồn max **bắt buộc `Idempotency-Key`** (giao diện đã gửi sẵn); route xem trước / tra cứu là action đọc. **Bỏ duyệt phiếu mua chạy trong một giao dịch**: lỗi giữa chừng không còn để lại phiếu "đã duyệt" mà chứng từ kế toán đã huỷ.
- Action có thân mà mọi trường đều tuỳ chọn: gửi thiếu thân (hoặc `null`) được nhận như `{}`.
<!-- [2026-11-03 06:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 -->
- **Thêm 86 route ghi qua `defineAction`** (danh mục, tài sản, người dùng / khoá API, ứng dụng, thiết lập, kế hoạch tiền, thuế, mua hàng, chữ ký): đường dẫn, quyền, thân yêu cầu, mã 201 không đổi; mỗi lần ghi có bằng chứng. Action mới của phân hệ khai trong `bizcity.module.json`. Route dạng lô (mỗi mục một giao dịch, bắt lỗi từng mục) và cửa nạp chứng từ chưa chuyển.
- **Bằng chứng và bản phản hồi gửi lặp không còn chứa bí mật**: runtime che trường `password`, `secret`, `token`, `apiKey`, `key`… (`***`). Khoá API chỉ trả về một lần; gửi lặp cùng `Idempotency-Key` nhận bản đã che.
- Chỉ số SC-ACT-1 tính lại: action ghi / (action ghi + route ghi thô còn lại); cách cũ đếm cả action đọc nên vượt 100%.
<!-- [2026-11-03 03:25 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 2 -->
- **Route ghi của Kernel qua `defineAction`** (SC-ACT-1 35% → 54%): công nợ, phiếu nhập tay, số dư đầu kỳ, bổ sung thông tin thuế, dữ liệu gốc, kiểm thử bể chờ, kỳ kế toán / khoá kỳ, bút toán kết chuyển mẫu, cấu hình hạch toán, huỷ chứng từ. Đường dẫn, quyền, thân yêu cầu, mã 201 không đổi; mỗi lần ghi có bằng chứng của runtime. Lập phiếu, nhập số dư đầu kỳ, đối trừ tay **bắt buộc `Idempotency-Key`** (gửi lặp không lập / đối trừ hai lần — giao diện đã gửi sẵn); các thao tác còn lại chạy lại vô hại. Bổ sung thông tin thuế nay chạy trong một giao dịch (trước: hai giao dịch nối nhau).
<!-- [2026-11-03 01:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W5 -->
- **Phân hệ không còn ghi thẳng bảng của lõi** (SC-MOD-2 → 0, C-7): danh mục qua `@bizcity/platform/masterdata/catalog-ensure` (chỉ thêm mục thiếu), lý do định khoản qua Kernel `ensurePostingReason` (có bằng chứng), kỳ hợp đồng "đã chi" qua sự kiện `quy.payment-request.paid` (bên lịch hợp đồng tự cập nhật — chậm vài giây sau khi chi), chứng từ tham chiếu / cấu hình mua hàng qua hàm của bên sở hữu bảng.
- **Import giữa các lớp đúng chiều** (SC-LAYER-2 → 0): Platform / danh mục gọi Kernel và adapter qua cổng `corePort` (gắn ở `app.ts`); Kế toán, Thuế, Mua hàng dùng Tài sản / Kho qua cổng do chính phân hệ khai (`phan-he/<x>/ports.ts`); add-in Xuất Excel đọc báo cáo qua route HTTP của lõi (đầu ra CSV không đổi, có test cả 17 tệp); `readPostingModes` sang `@ketoan/contracts`.
- **Bộ máy tính Mua hàng thành gói riêng `@bizcity/mua-hang-domain`** (`modules/mua-hang/domain`, PHASES 2.8, A-06): `@ketoan/contracts/mua-hang` không còn. Code ngoài repo nhập `@ketoan/contracts/mua-hang` đổi sang `@bizcity/mua-hang-domain`; build thêm `npm run build -w @bizcity/mua-hang-domain` sau contracts.
<!-- [2026-11-01 09:52 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — gộp main (ADR-0010 OTel) vào gói: tracing / version sang @bizcity/platform, cổng @bizcity/kernel bọc trace; migration ký theo vai đổi số 0047 → 0048; 7 tín hiệu lộ trình / tuân thủ trỏ đường dẫn gói; AUDIT-2026-11-01-PLUGIN-MVP -->
- **Truy vết OpenTelemetry theo gói** (PHASE-010 + ADR-0010): `core/tracing.ts`, `core/version.ts` thuộc `@bizcity/platform` (`packages/platform/src/core/`), phụ thuộc `@opentelemetry/*` chuyển sang gói Platform; cổng `@bizcity/kernel` (`packages/kernel/src/index.ts`) bọc `traceKernelApi / traceKernelFn` như `kernel/public.ts` của main. Check SC-OBS-2 quét cả `packages/platform`, `packages/kernel`.
- **Migration ký theo vai đổi số `0047` → `0048_ky_chung_tu_chung.sql`** (số `0047` đã phát hành trên `main` cho `0047_truy_vet.sql`). Nội dung không đổi; CSDL đã chạy nhánh này trước khi gộp xem "Nâng cấp cần làm".
- **Tín hiệu máy của lộ trình / ma trận tuân thủ trỏ đường dẫn gói**: 7 tín hiệu `fileContains` (C-4 ×2, C-8 ×2, C-9, 2.10, 2.13, 2.14) còn trỏ `apps/api/src/...` sau tách gói nên báo ✘ giả — trỏ sang `packages/kernel`, `packages/platform`; C-4 / C-8 / C-9 về đạt, Phase 2 13/16.
- **Biên bản [AUDIT-2026-11-01-PLUGIN-MVP](docs/audits/AUDIT-2026-11-01-PLUGIN-MVP.md)**: Kernel ổn định ~85%, plugin runtime ~15%; phản biện "drop-in kiểu WordPress"; P0-1..P0-3, P1-1..P1-5; lộ trình PR-P0, PR-0…PR-8 theo phase 011 / 013 / 014; mockup launcher "＋ Thêm phân hệ".
- **Gói `@bizcity/kernel`** (`packages/kernel`, PHASES 2.3, PHASE-010 D010-9): toàn bộ Accounting Kernel (60 tệp: cửa nạp, định khoản, sổ cái, kỳ, sổ phụ, thuế, kết chuyển, dữ liệu gốc) dời khỏi `apps/api/src`; gốc gói là cổng công khai (trước là `apps/api/src/kernel/public.ts`, nay là tệp chuyển tiếp). Phân hệ, add-in không phải đổi import. Kernel không còn import adapter kết nối / báo cáo kho (bộ chuẩn hoá chứng từ đẩy vào đăng ký ở `app.ts`; route báo cáo kho tách sang module kho, đường dẫn API như cũ).
- **Gói `@bizcity/platform`** (`packages/platform`, PHASE-010 D010-8, bước của PHASES 2.3): 22 tệp Platform Kernel cần (lỗi chuẩn, HTTP, quyền, bằng chứng, runtime action, sự kiện, số đo, kết nối / migration / kiểu CSDL, cấu hình, chẩn đoán, ký, hai hàm danh mục) dời khỏi `apps/api/src`; đường cũ là tệp chuyển tiếp nên mã của phân hệ / nhánh đang mở không phải đổi. Dev / test chạy thẳng mã nguồn của gói (điều kiện `development`); bản chạy thật build `dist`.
- **Đính kèm Mua hàng chạy trên đính kèm chung** (migration `0046`, PHASES 2.7, A-19): dòng `purchase_attachments` chép sang `document_attachments` (docRef `mua-hang.<loại chủ>:<mã>`, `legacy_ref` đối chiếu), tệp giữ nguyên chỗ trên ổ (`DATA_DIR/dinh-kem`), băm sha256 ở lần tải đầu. API `/api/v1/purchase/attachments` giữ khuôn; xoá tệp nay là gỡ (lưu trữ, không xoá cứng). Bảng `purchase_attachments` khoá thêm / sửa, giữ để đối chiếu.
- **Một chỗ cấp số chứng từ**: phiếu kế toán tay, đề nghị thanh toán (`quy`), phiếu mua hàng lấy số từ `documentNumbers.next` của Kernel thay vì tự ghi `document_sequences`. Khoá dãy và khuôn số giữ nguyên — không nhảy số.
- **Báo cáo về phân hệ Kế toán** (PHASE-012 Q012-2): `apps/api/src/modules/reports` → `apps/api/src/phan-he/ke-toan/reports`. `documentChecks` (kiểm trước khoá kỳ) về Kernel `modules/periods/document-checks.ts`. Thuế đọc B02 / bảng dài hạn qua action, add-in Bảng tính AI qua `accounting.report.trial-balance`; báo cáo hàng hoá tách: lãi gộp → `phan-he/ban-hang/gross-profit.ts`, chuyển kho → `phan-he/kho/stock-transfers.ts`, kết quả theo cửa hàng ở lại `ke-toan/reports`; `kho`, `mua-hang` lấy route qua `GOODS` (`phan-he/loi.ts`). Đường dẫn API, số liệu báo cáo không đổi. Chi phí theo chiều phân tích gom theo bí danh cột, bỏ `sql.raw`.
- **Cổng công khai của Kernel** (PHASE-010 W1): ngoài Kernel chỉ import Kernel qua `apps/api/src/kernel/public.ts`; 21 tệp đã chuyển; bộ kiểm SC-KERNEL-6 chặn import thẳng mới. Chuẩn bị tách gói `packages/kernel` mà không sửa nơi gọi.
- Yêu cầu thanh toán chạy trên runtime action (mẫu đầu tiên). Đường dẫn và khuôn phản hồi giữ nguyên, nhưng:
  - `POST /api/v1/payment-requests` và `…/:id/pay` **bắt buộc** header `Idempotency-Key`. Giao diện tự gửi: bấm đúp "Ghi" / "Chi" không còn tạo yêu cầu hay phiếu chi trùng;
  - `…/:id/pay?dryRun=1` xem trước phiếu chi rồi huỷ;
  - nhật ký thao tác ghi theo mã action (`quy.payment-request.create`…), thay cho `payment_request.create`.
- **Khoá kỳ bị chặn khi sổ trong kỳ có lỗi toàn vẹn** (R-DIAG-4):
  - lỗi gồm Nợ ≠ Có, số dư ngày lệch, đảo sai, bút toán mồ côi, sự việc lệch phiên bản;
  - muốn vẫn khoá: ghi lý do chấp nhận (ít nhất 10 ký tự), lý do lưu vào nhật ký khoá;
  - bảng kiểm trước khi khoá có thêm mục "Lỗi toàn vẹn sổ".
- `POST /api/v1/auth/logout-others` khai `requireUser()` (khoá API → `403 FORBIDDEN`, như service vốn kiểm). `/api/v1/presence*` khai `requireAuthenticated()` — hành vi không đổi.
- Mua hàng → dữ liệu mẫu tạo kho mặc định qua dịch vụ danh mục kho của lõi (có ghi nhật ký), thôi ghi thẳng bảng `warehouses`.
- `0028_thue_kkkn.sql` đổi số thành `0031_thue_kkkn.sql` (sửa trùng số, A-03); `migrate.ts` ghi nhận tên mới cho bản cài đã áp tên cũ, không chạy lại.
- Khuôn nạp sổ đổi tên từ `bizcity_event@1` thành `bizcity_ledger_intake@1`. Tên `bizcity_event@1` từ nay dành cho sự kiện miền.

### Sửa
<!-- [2026-11-03 09:07 AM Johnny Chu - Chu Hoàng Anh] PHASE-022 — DG-PLAN-1 -->
- **DG-PLAN-1 báo công nợ lệch sổ giả trên mọi đơn vị cài mới**: câu lấy phát hiện lọc tài khoản theo `accounts.is_debt` (hệ thống tài khoản seed để `false` cho 131 / 331), khác câu đếm và kiểm `DEBT_MATCH_LEDGER` trong ứng dụng (lọc theo tài khoản có `debt_items`); nay cùng một định nghĩa. Phát hiện khi chạy bộ 25 trường hợp mua hàng trên đơn vị sạch: đối chiếu 331 lệch 0, lane báo 5 NCC lệch.
<!-- [2026-11-02 11:50 PM Johnny Chu - Chu Hoàng Anh] R-ERR -->
- **Lỗi sai khuôn không nói trường nào sai**: năm chỗ (nộp chứng từ trong giao dịch, gói định khoản, phiếu nháp, phân hệ mua hàng ×2) trả `details` dạng object `flatten()` nên giao diện chỉ hiện "không đúng khuôn"; nay là mảng câu `<trường>: <vì sao>` qua `zodIssueTexts` (BIZCITY-ERRORS 1.2.1-draft).
<!-- [2026-11-02 11:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 lần 0 -->
- **Module đọc danh mục qua `data.reads`** (khung nhìn `bizcity_read.*`, `security_invoker`): trước đây báo "permission denied for table …" vì vai trò `mod_<key>_rw` chỉ có quyền trên khung nhìn. Nay trình cài cấp SELECT đúng các cột khung nhìn dùng trên bảng gốc (RLS vẫn lọc theo đơn vị). Chạy lại `module migrate <key>` cho module đã cài.
- **Template module**: `npm run build` chép tệp không phải `.ts` của `api/` (workflow YAML) sang `dist/api`.
- `GET /api/v1/documents?voucherInfo=false` trước vẫn kèm thông tin phiếu (`z.coerce.boolean()` coi chuỗi "false" là true); nay dùng `queryBool`.
- Đính tệp vào hoá đơn NCC (`ownerType: invoice`) báo lỗi CSDL: bảng `purchase_attachments` chỉ nhận partner / document / policy. Hết lỗi khi chuyển sang đính kèm chung (0046).
- Kiểm nâng cấp (`scripts/kiem-nang-cap.sh`) xác nhận:
  - mọi bản trước commit `ccfc341` (gồm `main` 23a834c) **không cài mới được trên CSDL sạch**: code dùng `users.session_version`, `products.parent_manual` khi chưa có migration;
  - nhánh này sửa bằng migration 0029, 0033 và chặn tái phát bằng SC-DATA-7;
  - bản phát hành đầu tiên từ nhánh này là mốc nâng cấp đầu tiên dùng được.
- Lỗi do trigger bảo vệ sổ / bằng chứng ném ra (sửa, xoá bút toán; bút toán không cân) trước đây trả **500 Lỗi hệ thống**; nay trả `CONFLICT` (reason `LEDGER_APPEND_ONLY`) hoặc `UNBALANCED_ENTRY` kèm câu tiếng Việt của trigger (R-ERR-8).
- Migration `0033_ma_hang_cha_sua_tay.sql`: cột `products.parent_manual` code đã dùng nhưng chưa có migration — thêm / sửa mặt hàng (và Mua hàng, ĐVT, tồn max dùng tới) báo "column parent_manual does not exist".
- Vé đăng nhập cấp trước khi có cơ chế thu hồi phiên (không ghi `sv`) bị từ chối ngay: code coi thiếu `sv` = 1 trong khi `users.session_version` mặc định 0 (migration 0029). Nay thiếu `sv` = 0, dùng được tới lần thu hồi đầu như thiết kế.
- Bộ kiểm thêm SC-DATA-7 (`db/types.ts` ↔ migration) để lỗi "khai kiểu mà quên migration" bị chặn ở CI.

### Thay đổi định khoản
<!-- [2026-11-04 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-8 (R-ITEM-7), PHASE-026 T026-G2 -->
- **Định khoản theo phân loại hạch toán CỦA NGÀY chứng từ (mức K3, R-ITEM-7, PHASE-024 S024-8):** nhóm hạch toán và thuế bán ra của mặt hàng nay lấy từ bản phân loại có hiệu lực **tại ngày hạch toán** của chứng từ (qua định danh, nên mã cũ đã đổi vẫn tra ra), không còn lấy giá trị hiện tại ở danh mục. Trước đây đổi nhóm hạch toán của một mặt hàng rồi **định khoản lại** chứng từ cũ thì chứng từ cũ ra theo nhóm MỚI (tài khoản doanh thu, giá vốn đổi theo). Nay: chứng từ trước ngày đổi định khoản — kể cả định khoản lại — theo nhóm cũ, từ ngày đổi theo nhóm mới; sổ đã ghi vẫn không đổi (chỉ thêm). Mặt hàng chưa từng đổi nhóm, mặt hàng nháp và mã chưa có định danh: như cũ. Áp cả ở tính giá vốn (theo ngày cuối tháng). Ca chứng minh T026-G2: `dinh-khoan-phan-loai-theo-ngay.test.ts` (đã bỏ ở 04980b5e cùng bộ định khoản cũ) (bỏ bản sửa thì ca đỏ: chứng từ cũ ra 51112 thay vì 51111).
- **Luật định khoản mới `manual_journal` (mức K2, PHASES 3.15; đặc tả [50-DAC-TA-MANUAL-JOURNAL](docs/phases/PHASE-011-MODULE-SDK/50-DAC-TA-MANUAL-JOURNAL.md) phương án A, chủ dự án duyệt K1 / K3 / K4 theo ý kiến kế toán trưởng 02/11/2026):** mỗi dòng Nợ `debit_account` / Có `credit_account` của lý do journal, cả phiếu một bút toán; đối tượng theo dòng hoặc theo phiếu, tài khoản theo dõi đối tượng thiếu đối tượng → chặn; chế độ mặc định **chờ duyệt** ở ACC14. Chỉ áp cho loại chứng từ mới này — sổ và chứng từ đã có không đổi.
- **Định khoản theo chính sách của ngày hạch toán (mức K3, ADR-0009):** chứng từ (cả khi định khoản lại) dùng phiên bản cấu hình định khoản có hiệu lực ở ngày hạch toán của nó.
  - Sửa cấu hình như trước vẫn có tác dụng ngay (hệ thống tự chụp bản bổ sung của chế độ đang áp).
  - Chỉ khi **phát hành** chế độ mới kèm ngày hiệu lực thì chứng từ trước ngày đó mới tiếp tục theo chế độ cũ.
  - Bản đầu = cấu hình đang dùng: sổ đã có không đổi (đã so 128 ô sổ cái trước / sau: trùng).
- Luật định khoản, tài khoản, giá vốn: không đổi.
- **Khoá kỳ (mức K2, RULE-KERNEL):** khoá kỳ bị chặn khi tự chẩn đoán L3 có lỗi trong kỳ (R-DIAG-4).
  - Không đổi bút toán đã ghi, không đổi khoá đã có.
  - Bản cài có sổ lệch sẽ thấy lỗi khi khoá tháng tới: xem `GET /api/v1/system/diagnostics?from&to`. Chấp nhận thì ghi lý do.

### Nâng cấp cần làm
<!-- [2026-11-04 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2b -->
- Migration `0066` điền `item_id` cho toàn bộ dòng sổ / kho / giá vốn (theo mã có hiệu lực tại ngày của dòng). Mã có trong sổ / kho mà không có trong danh mục mặt hàng được tạo thành **mặt hàng mồ côi** (ngừng dùng, `attributes.orphan`) — khai lại mã đó thì nhận lại đúng định danh. Sổ lớn: chạy thử trên bản sao trước (PHASE-024 · 70 §3.2.1 G6). <!-- [2026-11-04 05:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — G6 (chủ chọn B: không viết lại 0065) --> **Thời gian điền định danh** (migration 0065 điền từ danh mục mặt hàng, ~0,8 ms một mặt hàng): 20.985 mặt hàng ≈ 17 giây · 100.000 ≈ 80 giây · 1.000.000 ≈ 13 phút. Bản cài có hơn vài trăm nghìn mặt hàng: lên lịch cửa sổ bảo trì và chạy thử trên bản sao; migration chạy trong một giao dịch, dừng giữa chừng thì quay lại như chưa chạy. Ước lượng: `SELECT count(*) FROM products` × 0,8 ms.
<!-- [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 -->
- Chạy migration `0060_thong_bao` (chỉ thêm hai bảng `notifications`, `notification_reads`). Hợp đồng `bizcity_extension` 1.3.0-draft: hook `document.beforeTransition` bỏ (chưa module nào dùng).
<!-- [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W3 -->
- Workspace npm thêm `modules/*` (mỗi module SDK là một gói) và hai gói `packages/ui-kit`, `packages/cli`: chạy `npm install`. Image API / web nay chép thư mục `modules/`; job cài đặt (`db-migrate`) tự chạy migration của từng module SDK trước khi ghi registry. Bản cài không có module SDK: không đổi gì.
<!-- [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W1–W4 -->
- Chạy migration `0057_vai_tro_kiem_soat` (chỉ nới ràng buộc `users_role_check` thêm `auditor`). Kế toán trưởng, kế toán có thêm quyền `review:read` (Bàn đánh giá); `viewer` không có.
<!-- [2026-11-02 05:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — ADR-0016 -->
- Chạy migration `0056_duyet_rulepack` (chỉ thêm bảng `rulepack_approvals`). Muốn có kết luận PASS / FAIL thay vì "Chờ duyệt" thì chủ đơn vị / kế toán trưởng duyệt rulepack ở Hệ thống → Kiểm chuẩn.
<!-- [2026-11-02 02:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — đổi số khi gộp main: hồ sơ kế toán 0051, kiểm chuẩn 0052 (0050 là vai trò developer của PHASE-019). -->
<!-- [2026-11-02 03:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — migration 0051, image có gói vn-rulepacks -->
- Chạy migration `0055_kiem_chuan` (chỉ thêm bảng `conformance_runs`). Dựng lại image API: image nay chép `packages/vn-rulepacks` (kho rulepack cho Kiểm chuẩn). Vai trò `chief_accountant`, `accountant` có thêm `conformance:read` + `conformance:run`, `viewer` có `conformance:read`; khoá API phạm vi `reports:read` đọc được kết quả Kiểm chuẩn.
<!-- [2026-11-02 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — migration 0049 -->
- Chạy migration `0054_ho_so_ke_toan` (chỉ thêm bảng `accounting_profiles`, không đổi dữ liệu cũ). Sau cập nhật, mỗi đơn vị khai hồ sơ kế toán một lần (`accounting.profile.publish`); chưa khai thì mọi việc ghi sổ vẫn như cũ, chỉ Conformance báo "chưa khai".
- Migration `0052_registry_module.sql` (`module_registry`, `tenant_modules`, trạng thái giao `skipped`): job `db-migrate` tự áp và tự ghi registry. Bản thật sửa tay tệp trong thư mục phân hệ mà không dựng lại → API bỏ phân hệ đó; chạy `npm run module -w @ketoan/api -- sync` sau khi dựng.
- Migration `0051_ung_dung_ngoai.sql` (bảng `app_installations`, cột `api_keys.app_key`): chạy tự động khi cập nhật. Đổi `JWT_SECRET` từ nay đổi luôn bí mật webhook và vé iframe của app: sau khi đổi, xoay khoá từng app đã kết nối.
- **Bắt buộc `DB_APP_PASSWORD` trong `.env`** (P0-3): `docker compose` dừng nếu thiếu. `bash scripts/cap-nhat.sh` / `bash scripts/cai-nhanh.sh` tự sinh cho bản cài cũ; tự cập nhật bằng tay thì thêm `DB_APP_PASSWORD=<openssl rand -hex 24>`. API chuyển từ vai trò sở hữu sang `ketoan_app` — tích hợp tự viết đang dựa vào quyền superuser của API (tắt trigger, TRUNCATE) sẽ bị từ chối.
- Migration `0049` chặn mọi `UPDATE` / `DELETE` trực tiếp vào `ledger_entries`, `accounting_events` ngoài các lối của Kernel. Script vận hành tự viết sửa thẳng hai bảng này sẽ lỗi `insufficient_privilege` — dùng bút toán đảo / cửa nạp (xoá sạch một đơn vị vẫn qua `scripts/xoa-chung-tu.sh`).
- CSDL đã chạy nhánh `feat/phase-0-tiep` **trước** khi gộp `main` (có dòng `0047_ky_chung_tu_chung.sql` trong `schema_migrations`): đổi tên dòng đó thành `0048_ky_chung_tu_chung.sql` rồi `npm run db:migrate` (áp `0047_truy_vet.sql`). Bản cài từ `main` không bị ảnh hưởng.
- Dựng từ mã nguồn: `npm install` (liên kết gói mới `@bizcity/platform`, `@bizcity/kernel`), rồi `npm run build` (đã gồm build gói). Image Docker tự làm.
- Bản dựng API chép thêm tệp `*.workflow.yaml` vào `dist` (`npm run build -w @ketoan/api` tự làm; image Docker dựng như cũ). Tự dựng không qua `npm run build` thì phải chép tệp này, thiếu thì API không khởi động.
- Migration `0036` cập nhật cột `actor_kind` cho toàn bộ `audit_logs` cũ một lần: bảng lớn thì job `db-migrate` chạy lâu hơn thường. Sau đó nhật ký thao tác **chỉ thêm**: không xoá được đơn vị đã có nhật ký (như sổ cái).
- Migration `0042` thêm bảng `config_packs` (gói định khoản đã cài, có RLS). Không đổi dữ liệu cũ.
- Image API chép thêm `db/packs` (gói nền). Lần chạy job `db-migrate` đầu sau khi nâng cấp: đơn vị seed ghi nhận "đã cài gói nền" (mọi mục giữ nguyên, không đổi cấu hình). Triển khai tự dựng: nhớ chép thư mục `db/packs` (hoặc đặt `PACKS_DIR`).
- Migration `0047` thêm `event_outbox.trace_parent`, `audit_logs.trace_id` (cho phép NULL, chỉ đổi catalog — chạy tức thì; không vào chuỗi băm bằng chứng). Bộ giám sát có thêm hai dịch vụ `otel-collector`, `tempo` (+ `tempo-init` chạy một lần): `docker compose … up -d` như cũ (ADR-0010).
- **Bắt buộc trên bản cài thật từ migration `0041` (RLS):** đặt `DB_APP_USER=ketoan_app` + `DB_APP_PASSWORD` (≥ 16 ký tự) trong `.env` rồi `docker compose up -d` (DEPLOY D-9, R-SEC-6). Không đặt thì API chạy bằng vai trò sở hữu mặc định của Docker — superuser, luôn vượt RLS: cô lập đơn vị ở tầng CSDL không có hiệu lực.

### Bảo mật
- **Khoá app chỉ ghi qua cửa nạp** (PR-2b, cổng `APP_WRITE_ROUTES`): khoá app gọi mọi route đọc theo quyền nhưng chỉ ghi được `POST /documents`, `/documents/batch`, `/documents/submit`, `/documents/cancel` (chứng từ của app) và đổi vé; phiếu tay, số dư đầu kỳ, tài khoản, thuế, MCP và route ghi thêm sau này đều trả 403. App không xin được `catalog:write`.
- **Khoá app có phạm vi** (PR-2b): khoá của app ngoài tiến trình không bao giờ có quyền quản trị, duyệt chi, khoá kỳ, sửa phiếu người khác; kết nối tắt hoặc bản cài gỡ app → khoá bị từ chối. Vé iframe ký bằng khoá dẫn xuất riêng, không dùng làm phiên đăng nhập được. Bí mật webhook không lưu ở CSDL.
<!-- [2026-11-01 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 / PHASE-006 / PHASE-001 — PR-P0 (AUDIT-2026-11-01): 0049 khoá đầu bút toán + sự việc, subscriber gắn đơn vị, API mặc định ketoan_app; bản mẫu Phân hệ -->
- **Đầu bút toán và sự việc kế toán khoá ở tầng CSDL** (P0-1, migration `0049_khoa_dau_but_toan.sql`): `ledger_entries` không xoá được; sửa chỉ ba lối của Kernel (đảo `posted` → `reversed`, cập nhật thông tin đầu E2, điền giá vốn E1). `accounting_events` không xoá, không đổi `doc_key` / nguồn / người lập, không lùi phiên bản; `accounting_event_versions` chỉ thêm. Trước đây chỉ chặn TRUNCATE (A-07).
- **Subscriber chạy gắn đơn vị của sự kiện** (P0-2): trước đây giao sự kiện với `bizcity.tenant_id` rỗng → RLS mở, subscriber đọc được dữ liệu mọi đơn vị (thử thật: 33.896 sự việc của đơn vị khác). Nay pool đặt đơn vị cho cả giao dịch giao.
- **API mặc định chạy bằng vai trò `ketoan_app`** (P0-3, R-SEC-6): không superuser, RLS có hiệu lực, không tắt được trigger sổ. CI chạy toàn bộ test dưới `DB_SET_ROLE=ketoan_app`.
- Bộ giám sát: `GRAFANA_ADMIN_PASSWORD` thành biến **bắt buộc** — thiếu thì `docker compose` dừng và báo, không còn mật khẩu mặc định `doi-mat-khau-ngay` (PHASE-018). Bản cài đã bật giám sát mà chưa đặt biến: thêm vào `.env` trước khi `up`.
- Trace (ADR-0010): thuộc tính span qua danh sách cho phép trước khi rời tiến trình (không số tiền, tên, MST, câu / tham số SQL, header xác thực, token); Collector xoá thêm `url.full`, `db.statement`, `exception.message`; Collector, Tempo không mở cổng ra máy chủ. Check SC-OBS-2 chặn module import thẳng `@opentelemetry/*`.
- nginx (container `web`) gửi header bảo mật: `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP `object-src 'none'; base-uri 'self'` (R-SEC-11).
- API có thể chạy bằng vai trò CSDL thường `ketoan_app`: không tắt được trigger bảo vệ sổ, không TRUNCATE (R-SEC-6, R-KER-3). Bật bằng biến môi trường (xem Nâng cấp cần làm).

## [0.1.0] - 2026-10-29

### Thêm
- **Gợi ý lý do định khoản** (PHASE-012 S012-4, PHASES 3.12): `GET /api/v1/posting/reasons/suggest` (công cụ MCP `accounting.posting.reason_suggest`, AI đọc được) xếp hạng lý do tất định từ từ khoá / ví dụ của gói, tên lý do, lịch sử của chính đơn vị; `GET /api/v1/posting/reasons/readiness`. Manifest module khai `ledger.submits[].reasons` (`bizcity_module` 1.1.0-draft), bộ kiểm SC-CON-2 kiểm.
- **Gói định khoản nền** `db/packs/vn-tt99-nen.posting-pack.json` (S012-3b): cấu hình định khoản mặc định của đơn vị mới chuyển từ `seed.ts` sang gói; đơn vị mới nhận đúng dữ liệu như trước (đã so 49 dòng). `bizcity_posting_template` 1.1.0-draft: `paymentMethods[].receivable`.
- Mã nguồn đầu tiên đưa lên GitHub:
  - sổ cái chỉ thêm, một cửa nạp chứng từ, luật định khoản, báo cáo;
  - các phân hệ kế toán, quỹ, mua hàng, bán hàng, kho, tài sản, thuế;
  - add-in.
