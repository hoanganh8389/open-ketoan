# Store Day realtime · S0: bản đồ đường ghi sổ và lệch so với mã
<!-- [2026-12-24 12:48 PM Võ Hoàng] STORE-DAY-RT — thêm bản đồ S0: các đường ghi sổ phải chặn ở Kernel trước khi bật "nhận chứng từ ngay, ghi sổ sau chốt Store Day"; đã đúng / lệch / ai sửa (đóng góp) -->

**Trạng thái:** Đề xuất · kiểm tĩnh trên mã, chưa nghiệm thu · lane 2 (Võ Hoàng / H-Joyy) gửi Lane 1. Phạm vi và ngoại lệ đã chốt ở [§4](#4-quyết-định-đã-chốt-d-sdrt-18) (D-SDRT-1…8), phiếu nghiệm thu [NT-BH-141](../../nghiem-thu/ban-hang/NT-BH-141-store-day-realtime.md).
<!-- [2026-12-24 03:25 PM Võ Hoàng] STORE-DAY-RT — ghi quyết định D-SDRT-1…6 (Võ Hoàng tự quyết, sếp hoanganh8389 giao xử lý Store Day realtime); đánh dấu đường trong / ngoài cổng; câu "cần sếp chốt" trỏ về quyết định (đóng góp) -->

> Trang này dành cho Lane 1 (hoanganh8389) và agent của Lane 1. Trước khi bật luồng Store Day realtime, mọi đường dưới đây phải đi qua **một cổng ghi sổ ở Kernel**. Chưa chốt ngày thì không đường nào ghi được Nợ/Có.

## 0. Mốc

| Mục | Giá trị |
|---|---|
| Mã đã đọc | `origin/main` @ `98771ed9f` (sau PR #2599; 22 commit kéo về không chạm các tệp dẫn ở đây) |
| Lõi ghim | `@bizcity/*` v0.9.11 (`package.json`) |
| Ngày | 24/12/2026 |
| Cách kiểm | đọc mã + grep `ledgerService.post`, `postingService.post`, `postDocumentIn`, `submitDocumentIn`, `LEDGER).submit`, `soPos(`. Không chạy test, không dùng dữ liệu khách |
| Nguồn nghiệp vụ | handoff Store Day realtime ACC14 lane 2 của chủ dự án 24/12 (gửi riêng, không nằm trong repo); [Store Day và quyền chuyển sổ POS](store-day-lane-2.md) |

## 1. Luồng đích (chủ dự án chốt 24/12)

1. POS bán xong: chứng từ vào kế toán **ngay**, nằm ở ACC14 "Chứng từ chờ vào sổ", trạng thái chờ.
2. Kho, doanh thu, công nợ **quản trị** cập nhật ngay.
3. Cuối ngày, Store Day kiểm khớp: đủ nguồn, chứng từ ↔ kho ↔ tiền ↔ doanh thu.
4. Khớp: cửa hàng trưởng đóng ngày, khoá đúng tập docKey + version, cho phép chuyển. Kernel kiểm lại cổng rồi ghi Nợ/Có hàng loạt.
5. Không khớp: xử lý sai lệch, kiểm lại.

Bất biến: đóng ngày ≠ đã ghi sổ. Kho không trừ hai lần. Chưa chốt thì không đường nào ghi được.

Kế hoạch: S0 kiểm kê (trang này) · S1 giao diện chỉ đọc (lane 2) · S2 nhận trước + cổng ghi (Lane 1 + cầu POS) · S3 tồn / doanh thu / công nợ đọc chung · S4 Store Day Audit + Workspace + quyền · S5 thử nghiệm ERP 10.000 cửa hàng.

Mã ca SD-RT-01…18 là **đề xuất**, chưa đăng ký UAT, chưa có test.

## 2. Các đường ghi sổ phải chặn ở Kernel

Mọi đường cuối cùng đều vào `postDocumentIn` (`packages/kernel/src/modules/documents/document.service.ts:453`). Hiện chỉ có một chỗ giữ chờ: `document.service.ts:545`. Điều kiện giữ là `!opts.post && (hold || policyOnHold || suspectOnHold || needsApproval(docType))`. `needsApproval` (`packages/kernel/src/core/posting-modes.ts:25`) đọc chế độ theo **loại chứng từ của cả đơn vị**, không biết cửa hàng, ngày hay Store Day. Gọi với `post: true` thì bỏ qua mọi giữ chờ.

Đề xuất chung cho Lane 1: thêm một phép kiểm "cửa hàng × ngày kinh doanh đã được phép chuyển, đúng docKey + version" **ngay trước** `postingService.post` (`document.service.ts:595`), chạy cả khi `post: true`. Đặt ở đó thì mọi đường dưới đây cùng bị chặn, không phải vá từng route.

| # | Đường | Tệp:dòng | Hiện trạng | Đề xuất chặn | Ca đề xuất | Chủ |
|---|---|---|---|---|---|---|
| ĐG-01 | ACC14 định khoản lẻ / hàng loạt (`core.document.post-many`, POST /api/v1/documents/post) | `packages/kernel/src/modules/documents/document.routes.ts:264`, `document.service.ts:750`, gọi `post: true, force: true` ở `document.service.ts:777` | Kế toán chọn chứng từ chờ và ghi được **bất cứ lúc nào**. Chỉ kiểm ngày lập (`assertDateRules`) | Từ chối chứng từ Store Day khi ngày chưa được phép chuyển, hoặc version khác version đã khoá. Trả mã lỗi + bước tiếp theo | SD-RT-07, SD-RT-12 | Lane 1 |
| ĐG-02 | ACC14 định khoản lại (`repost = true`, cùng action) | như ĐG-01 | Ghi lại theo payload mới nhất, không so version đã khoá | Như ĐG-01, thêm so version | SD-RT-13 | Lane 1 |
| ĐG-03 | Cửa nạp HTTP một chứng từ (POST /api/v1/documents) | `document.routes.ts:83` → `document.service.ts:708` | Ghi ngay nếu docType ở chế độ `auto` | Chứng từ Store Day luôn giữ chờ, không phụ thuộc chế độ docType | SD-RT-01 | Lane 1 |
| ĐG-04 | Cửa nạp theo lô (POST /api/v1/documents/batch) | `document.routes.ts:102` → `document.service.ts:721` | Như ĐG-03, từng chứng từ | Như ĐG-03 | SD-RT-02 | Lane 1 |
| ĐG-05 | Nộp có biên nhận (`core.document.submit`, POST /api/v1/documents/submit) | `packages/kernel/src/modules/documents/document.actions.ts:119`, `:138` | Như ĐG-03 | Như ĐG-03 | SD-RT-03 | Lane 1 |
| ĐG-06 | Module nộp qua cổng LEDGER (`ctx.port(LEDGER).submit`) | `apps/api/src/app.ts:185` → `submitDocumentIn` (`document.service.ts:412`) | Như ĐG-03. POS, phiếu bán, đối soát QR, nhân sự… đều qua đây | Như ĐG-03 | SD-RT-03 | Lane 1 |
| ĐG-07 | POS nộp chứng từ (`soPos(ctx).submit`) | `modules/pos/api/ghi-so.ts:37`, `:46`, `:61` | Chế độ `chot-ngay`: giữ ở `mod_pos.cho_ghi_so`, **kế toán không thấy ở ACC14**. Ngoại lệ ghi ngay: xem §3 lệch 7 | Cầu POS gửi sang Kernel ở trạng thái chờ ngay khi bán; Kernel giữ theo ĐG-03 | SD-RT-01, SD-RT-04 | Hoàng (cầu) + Lane 1 (cổng) |
| ĐG-08 | POS chốt ngày (`pos.chot-ngay.close` → `chotNgay`) | `modules/pos/api/actions/chot-ngay.ts:52`, `modules/pos/api/ghi-so.ts:94`, `:113` | Chốt và nộp sổ trong **một lệnh**. Không có bước duyệt, khoá version, cho phép chuyển | Tách: cửa hàng trưởng ký nghĩa vụ lõi `pos.close-day` (lõi khoá dấu `docKey@version` của nguồn) → Kernel nghe `core.duty.signed` tự cấp và chạy lần chuyển → Kernel ghi. **POS không gọi API đóng / chuyển sổ** (sửa 25/12 theo [BL-30-HOI-TU-LANE-2](../van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md) §2) <!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) --> | SD-RT-08, SD-RT-09 | Lane 1 (subscriber, lần chuyển) + Hoàng (nghĩa vụ L2-H3, màn L2-H5) |
| ĐG-09 | Tự định khoản theo chế độ `auto` (khoá API đẩy tức thời) | `document.service.ts:545`; ca thử `apps/api/test/auto-push.test.ts` | docType `auto` ghi ngay khi nhận | Store Day thắng chế độ `auto` cho chứng từ thuộc cửa hàng áp dụng | SD-RT-05 | Lane 1 |
| ĐG-10 | Kéo dữ liệu từ kết nối | `apps/api/src/modules/connections/connection.service.ts:174` | `hold: true`, luôn chờ. Ghi sau đó đi ĐG-01 | Không cần chặn thêm ở đây. Chặn ở ĐG-01 | SD-RT-06 | Lane 1 |
| ĐG-11 | Bể chờ cửa nạp: nộp lại / chấp nhận (POST /api/v1/intake/:id/accept) | `packages/kernel/src/modules/intake/intake.routes.ts:154`, `packages/kernel/src/modules/intake/repair.ts:121` | Đi `submitDocumentIn`, theo chế độ docType | Như ĐG-03 | SD-RT-06 | Lane 1 |
| ĐG-12 | Xác nhận nhận tiền phiếu chuyển tiền (POST /api/v1/documents/:id/confirm-receipt, confirm-receipts, bỏ xác nhận) | `document.routes.ts:275`, `:286`, `:294` → `document.service.ts:822`, `:839` gọi `postManyIn(..., true)` | Định khoản lại ngay. Đối soát QR nộp `cash_transfer` (`modules/doi-soat-qr/api/actions/batch-save.ts:69`) | **Ngoài cổng** (D-SDRT-4, sửa 24/12/2026 theo chốt của chủ dự án: cổng không đọc QR). Tiền QR chưa báo có xử lý ở bước kiểm cuối ngày (STORE-DAY §7 dòng 6) | SD-RT-10 | — (giữ nguyên) |
| ĐG-13 | Huỷ chứng từ (POST /api/v1/documents/cancel) | `document.routes.ts:241` | Đã ghi: đảo bút toán. Chờ huỷ đi ĐG-01 | Còn chờ: huỷ không sinh bút toán. Đã ghi: đảo có duyệt, theo phiên bản ngày | SD-RT-11 | Lane 1 |
| ĐG-14 | POS huỷ (`soPos(ctx).cancel`) | `modules/pos/api/ghi-so.ts:62` | Còn ở hàng chờ POS: chỉ đánh dấu huỷ, không đảo sổ. Đúng | Khi cầu POS gửi sang Kernel: huỷ chứng từ chờ ở Kernel, không đảo | SD-RT-11 | Hoàng |
| ĐG-15 | Phân hệ kho ghi thẳng `post: true` (duyệt phiếu kho, chuyển kho, kiểm kê) | `apps/api/src/phan-he/kho/phieu-kho.ts:494`, `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts:340`, `apps/api/src/phan-he/kho/kiem-ke.ts:211` | Bỏ qua chế độ chờ | **Ngoài cổng** (D-SDRT-4): phiếu kho, chuyển kho (dính hai cửa hàng), kiểm kê (có quy trình duyệt riêng) giữ như cũ. Xuất kho do POS sinh khi bán đi theo chứng từ bán, không đi đường này | SD-RT-14 | — (giữ nguyên) |
| ĐG-16 | Mua hàng ghi thẳng `post: true` | `apps/api/src/phan-he/mua-hang/posting.ts:128`, `nhap-truoc.ts:85`, `ghep-ma.ts:156`, `khoi-dau.ts:262` | Bỏ qua chế độ chờ | **Ngoài cổng** (D-SDRT-4). Không chặn | — | — (giữ nguyên) |
| ĐG-17 | Phiếu bán nhập tay, voucher điểm phiếu bán, giữ hàng | `modules/phieu-ban/api/service.ts:641`, `modules/phieu-ban/api/diem.ts:138`, `modules/phieu-ban/api/order-service.ts:138` | Đi ĐG-06, không qua `soPos` | **Ngoài cổng giai đoạn đầu** (D-SDRT-4): phần lớn bán buôn / văn phòng, không có ca / két | SD-RT-15 | — (giữ nguyên) |
| ĐG-18 | Sự việc Kernel tự lập (phiếu tay, kết chuyển, khấu hao, giá vốn) | `packages/kernel/src/modules/documents/event-store.ts:92` | Ghi qua `ledgerService.post`, không qua cửa nạp | Ngoài Store Day. Giá vốn tháng tách trạng thái riêng (store-day-lane-2 §5 ca 10) | SD-RT-16 | Lane 1 |

Không tính là đường ghi (chạy trong giao dịch rồi huỷ): xem trước ACC14 (`document.service.ts:944`), xem thử cửa nạp (`:987`), định khoản thử L5 (`packages/kernel/src/modules/intake/trial-posting.ts:58`), phiếu mẫu trợ lý (`apps/api/src/addins/tro-ly/index.ts:197`), CLI đối chiếu định khoản (`apps/api/src/cli/doi-chieu-dinh-khoan.ts:37`). Chưa thấy worker / job nền nào tự nộp chứng từ bán: chưa rà hết hàng đợi của lõi, ghi "chưa kiểm".

Tổng: **18 đường**. 9 đường Lane 1 chặn được bằng một phép kiểm ở `postDocumentIn` (ĐG-01…06, 09, 11, 13). Bốn đường trước đây chờ chốt phạm vi (ĐG-12, 15, 16, 17) đã chốt ở D-SDRT-4: cả bốn **ngoài cổng**.

**Trong / ngoài cổng theo D-SDRT-4.** Cổng chỉ chặn chứng từ **nguồn POS** (`pos:`), ở cửa hàng **đã bật Store Day** (D-SDRT-3); tiền QR không chặn ở cổng, theo cửa hàng × ngày kinh doanh (D-SDRT-5). Các đường ĐG-01…06, 09, 11, 13 là chỗ đặt phép kiểm; phép kiểm chỉ tác động lên chứng từ thuộc phạm vi đó.

| Nhóm chứng từ | Đường | Cổng |
|---|---|---|
| Bán, trả hàng, xuất kho do POS sinh khi bán (nộp qua `soPos`) | ĐG-07, ĐG-08, ĐG-14 | **Trong** |
| Xác nhận tiền QR của ngày bán (`cash_transfer`, đối soát QR) | ĐG-12 | **Ngoài**: cổng không đọc QR; QR chưa báo có xử lý ở bước kiểm cuối ngày (D-SDRT-4) |
| Đơn ghi nợ, thu nợ tại quầy (`opt.ngay`) | ĐG-07 | **Ngoài**: luôn ghi ngay, vẫn là nguồn của ngày khi kiểm (D-SDRT-1) |
| Bill đến sau khi ngày đã chốt (`ngayDaChot`), kể cả đơn mất mạng gửi bù | ĐG-07 | **Ngoài**: ghi ngay; ngày đó thêm lần kiểm mới và bắt đánh giá lại (D-SDRT-2, BL-30 §3) |
| Cửa hàng trong `bizcity.pos.posting_now_shops` | ĐG-07 | **Ngoài** lần chuyển: ghi ngay, nhưng **vẫn đóng ngày để kiểm**; không vào pilot (D-SDRT-3) |
| Đơn vị để `bizcity.pos.posting_mode = ngay` | ĐG-07 | **Ngoài** phạm vi (một cờ, D-SDRT-8) |
| Phiếu kho, chuyển kho, kiểm kê | ĐG-15 | **Ngoài** |
| Mua hàng | ĐG-16 | **Ngoài** |
| Phiếu bán nhập tay, voucher điểm phiếu bán, giữ hàng | ĐG-17 | **Ngoài giai đoạn đầu** |
| Sự việc Kernel tự lập | ĐG-18 | **Ngoài** |

## 3. Đối chiếu: đã đúng, lệch, ai sửa

### Đã đúng, giữ lại

| Điểm | Bằng chứng | Ghi chú |
|---|---|---|
| POS chế độ `chot-ngay` (mặc định) giữ chứng từ ở hàng chờ, chốt ngày mới nộp | `modules/pos/api/ghi-so.ts:25`, `:46`, `:113` | Hàng chờ nằm bên POS, không phải ACC14 |
| Tồn POS cộng phần đang chờ | `luongCho` `modules/pos/api/ghi-so.ts:181`, `luongChoMoiCuaHang` `:196`; dùng ở `modules/pos/api/catalog.ts:103`, `modules/pos/api/actions/stock-all.ts:26`, `modules/pos/api/transfer-suggest.ts:74` | Chỉ màn POS |
| Huỷ khi còn chờ không đảo sổ | `modules/pos/api/ghi-so.ts:62` | |
| Bản mới thay bản cũ khi chưa ghi | `modules/pos/api/ghi-so.ts:50` | Giữ version cuối |
| Kernel có chế độ chờ duyệt theo docType | `packages/kernel/src/core/posting-modes.ts:25`; danh sách loại lấy từ lõi `@bizcity/contracts` 0.9.11: sale, sale_return, purchase, purchase_return, transfer, stock_adjustment, cash_transfer, customer_payment, supplier_payment, manual_journal, payroll | Mặc định **mọi loại = approve** (`docs/contracts/bizcity-settings.registry.json` khoá postingModes) |
| ACC14 có ghi hàng loạt | `core.document.post-many` `document.routes.ts:264` | ACC14 = `apps/web/src/screens/tong-hop.ts:16` (`ke-toan.cn-chung-tu`, đường `/chung-tu`) |

### Lệch

| # | Lệch | Bằng chứng | Ai sửa |
|---|---|---|---|
| 1 | Chứng từ chờ nằm bên POS. Kế toán không thấy ở ACC14 trong ngày | `modules/pos/api/ghi-so.ts:57` chỉ INSERT vào `mod_pos.cho_ghi_so` | Hoàng (cầu POS) + Lane 1 (cửa nạp chỉ nhận, không ghi) |
| 2 | Chế độ chờ duyệt áp cả đơn vị theo docType, không biết Store Day. ACC14 ghi được lúc nào cũng được | `posting-modes.ts:25`, `document.service.ts:545`, `:777` | Lane 1 |
| 3 | `chotNgay` gộp chốt = ghi trong một lệnh. Không có duyệt, khoá version, watermark | `modules/pos/api/ghi-so.ts:94`–`:146` | Lane 1 (BL-30) + Hoàng (POS) |
| 4 | **Lỗi:** `const ok = status !== 'error'` coi `pending` / `unchanged` là `da-ghi` | `modules/pos/api/ghi-so.ts:123`, `:126` | Hoàng |
| 5 | `kiemChotNgay` chỉ chặn ca mở / ngày trước chưa chốt. Đơn mất mạng, hoá đơn chờ, chứng từ lỗi chỉ cảnh báo. Không đối chiếu chứng từ ↔ kho ↔ tiền ↔ doanh thu, không đủ quầy / ca (BL-08), không QR (BL-18) | `modules/pos/api/ghi-so.ts:77`–`:90` | Lane 1 / Lane 4 / Lane 3 |
| 6 | BL-30 chưa nơi nào dùng ngoài test | `apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts`, `apps/api/src/phan-he/ke-toan/dong-ngay/contract.ts`; chỉ `apps/api/test/bl-30-hop-dong.test.ts`, `apps/api/test/bl-30-mo-hinh-dong-ngay.test.ts` import | Lane 1 |
| 7 | Ngoại lệ ghi ngay chưa có ma trận | đơn ghi nợ `modules/pos/api/order-service.ts:418` (`ngay: debt > 0`); thu nợ `modules/pos/api/debt.ts:155`; ngày đã chốt `modules/pos/api/ghi-so.ts:55` (`ngayDaChot`); cửa hàng ghi ngay `posting_now_shops` `:17`, `:46`; chế độ `ngay` `:25` | Đã chốt: D-SDRT-1, 2, 3 (§4) |
| 8 | Màn Kho và báo cáo kho đọc tồn sổ, chưa trừ hàng chờ | `docs/nghiep-vu/68-pos-ghi-so-sau-chot-ngay.md` §6. Kiểm tĩnh: ngoài `modules/pos/` không tệp nào đọc `cho_ghi_so` (grep toàn repo). Báo cáo doanh thu, công nợ đọc sổ cũng vậy | Lane 1 + Hoàng (S3) |

**Sửa so với bản đối chiếu trên `dev` (2b3d64cf4):**

- Lệch 4 nặng hơn đã ghi. Mặc định mọi docType là `approve`, nên ở đơn vị chưa đổi cài đặt, `L.submit` ở `chotNgay` trả `pending`. POS ghi `da-ghi` và đếm vào "đã ghi" của biên bản chốt, trong khi Kernel chỉ đưa chứng từ vào ACC14 chờ. Đồng thời `mod_pos.orders.doc_status` nhận `pending` (`:129`). Hai nơi nói hai trạng thái.
- Danh sách loại có chế độ chờ duyệt có thêm `payroll` (lõi 0.9.11). Danh sách nằm ở lõi, không ở `packages/accounting-contracts`.
- Thêm đường ĐG-12, ĐG-15, ĐG-16, ĐG-17 mà bản trước chưa ghi.
- `chotNgay` kiểm và lấy danh sách chứng từ trong khoá `pg_advisory_xact_lock` (`:97`), nhưng nộp sổ sau đó qua nhiều lần `ctx.data.module`. Chưa kiểm hai lần chốt song song có lấy trùng chứng từ không. Ghi "chưa kiểm".

## 4. Quyết định đã chốt (D-SDRT-1…8)
<!-- [2026-12-24 03:25 PM Võ Hoàng] STORE-DAY-RT — ghi quyết định D-SDRT-1…6 (Võ Hoàng tự quyết, sếp hoanganh8389 giao xử lý Store Day realtime); đánh dấu đường trong / ngoài cổng; câu "cần sếp chốt" trỏ về quyết định (đóng góp) -->

**Người quyết định:** Võ Hoàng (H-Joyy, lane 2) tự quyết định ngày 24/12/2026 (sếp hoanganh8389 giao xử lý Store Day realtime). Đây không phải duyệt của sếp hay kế toán trưởng. Bốn câu "cần sếp chốt" ở bản trước được trả lời như sau: câu 1 → D-SDRT-1, 2, 3; câu 2 → D-SDRT-5; câu 3 → D-SDRT-6 (sửa lỗi; tên trạng thái cụ thể để PR code); câu 4 → D-SDRT-4.
<!-- [2026-12-24 04:41 PM Võ Hoàng] STORE-DAY-RT — sửa D-SDRT-1 (ghi nợ / thu nợ luôn ghi ngay), D-SDRT-3 (cửa hàng ngoại lệ vẫn đóng ngày để kiểm), D-SDRT-4 (QR không chặn ở cổng); Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 (đóng góp) -->
<!-- [2026-12-24 04:33 PM Võ Hoàng] STORE-DAY-RT — sửa D-SDRT-2 (bill đến muộn ghi ngay + kiểm lại), thêm D-SDRT-8 (một cờ, bước 2 chờ API đăng ký phạm vi BL-30), sửa D-SDRT-6; Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 (đóng góp) -->

| Mã | Quyết định | Lý do |
|---|---|---|
| D-SDRT-1 | **Đơn ghi nợ (tổng thanh toán nhỏ hơn tổng tiền), thu nợ tại quầy (`opt.ngay`)**: **luôn ghi ngay**, không có kế hoạch chuyển sang chờ; vẫn tính là nguồn của ngày khi kiểm đủ và khi đối soát két / phiếu nộp. Bỏ câu cũ "chuyển sang chờ khi tới S3". *Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.* | Công nợ 131 đúng tức thời. Chủ dự án chốt: `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 3 (dòng 78), `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 dòng 53 và bảng cổng dòng 65 |
| D-SDRT-2 | **Bill đến sau khi ngày đã chốt (`ngayDaChot`), kể cả đơn mất mạng gửi bù**: **ghi ngay**, đồng thời thêm lần kiểm mới và bắt đánh giá lại ngày đó (U30-05); giữ lần kiểm cũ, không tự mở lại ngày. Phần "ghi ngay" mã POS đã làm đúng (`modules/pos/api/ghi-so.ts` `ngayDaChot` → `L.submit`), không sửa mã; phần "thêm lần kiểm, bắt đánh giá lại" thuộc cổng BL-30 của Lane 1. *Sửa ngày 24/12/2026: lần đầu chốt "không ghi ngay, vào ACC14 chờ", trái chốt của chủ dự án; đã sửa cùng ngày cho khớp, chốt của chủ dự án đứng trên. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026.* | Chủ dự án chốt: [BL-30-CONG-GHI-SO §3](../van-hanh-chuoi/BL-30-CONG-GHI-SO.md#3-cổng-kernel-posting-gate) (ngoại lệ ghi ngay, dòng "Ngày đã đóng…" của bảng cổng), [STORE-DAY §7](../van-hanh-chuoi/STORE-DAY.md#7-chính-sách-store-day-chốt-24122026) dòng 4 và dòng 7 |
| D-SDRT-3 | **Cửa hàng ngoại lệ ghi ngay (`bizcity.pos.posting_now_shops`)**: chứng từ ghi ngay, không qua lần chuyển sổ, nhưng **vẫn phải đóng ngày để kiểm**; không vào pilot. **Đơn vị để `bizcity.pos.posting_mode = ngay`**: nằm ngoài phạm vi cổng (một cờ, D-SDRT-8). Bỏ ý cũ "coi như chưa bật Store Day". *Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.* | Chủ dự án chốt: `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 dòng 55 và G6 (dòng 23), `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 10 (dòng 85) |
| D-SDRT-4 | **Phạm vi cổng**: chỉ chặn chứng từ **nguồn POS** (`pos:`) ở cửa hàng đã bật Store Day. **Tiền QR không chặn ở cổng** (cổng không đọc QR): xác nhận tiền QR (`cash_transfer` của đối soát QR) ghi như hiện hành; tiền QR chưa báo có xử lý ở **bước kiểm cuối ngày** (cho đóng, gắn cờ "chờ", quá hạn thành phát hiện chặn). **Ngoài cổng:** phiếu kho, chuyển kho, kiểm kê (xuất kho do POS sinh khi bán đi theo chứng từ bán); mua hàng; phiếu bán nhập tay (giai đoạn đầu). *Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026; lần đầu chốt khác, đã sửa cùng ngày.* | Chủ dự án chốt: `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md` §3 dòng 51 (phạm vi `pos:`), dòng 122 ("cổng không đọc QR"); `docs/dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md` §7 dòng 6 (dòng 81). Chuyển kho dính hai cửa hàng; kiểm kê có duyệt riêng; phiếu bán nhập tay phần lớn bán buôn / văn phòng |
| D-SDRT-5 | **Đơn vị chặn**: theo cửa hàng × ngày kinh doanh (`StoreDayRef`, `apps/api/src/phan-he/ke-toan/dong-ngay/contract.ts`), không theo cả đơn vị | Nguyên tắc 5 của handoff: một Store Day lỗi không khoá toàn chuỗi; khớp hợp đồng BL-30 |
| D-SDRT-6 | **Thứ tự làm**: lane 2 làm trước giao diện chỉ đọc ACC14 (lọc "Chờ Store Day", ba trục trạng thái), sửa lỗi `chotNgay` coi `pending` là `da-ghi`, cầu POS gửi chứng từ sang ACC14 ở trạng thái chờ. Luồng mới chỉ bật (theo cửa hàng) sau khi Lane 1 có cổng ở Kernel. **Cổng ở Kernel vẫn do Lane 1 làm**; quyết định này chỉ chốt phạm vi cổng. *Bổ sung 24/12/2026 (theo D-SDRT-8):* bước 1 (sửa `chotNgay`, D-SDRT-7) làm ngay; **bước 2 (cầu POS gửi ACC14 ngay) chờ API đăng ký phạm vi của cổng BL-30 (Lane 1)**, bật cùng lúc POS đăng ký. Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 | Không bật luồng khi chưa có chặn ở Kernel (bất biến "chưa chốt thì không đường nào ghi được") |

### D-SDRT-7 · Chữ chốt thiết kế: trạng thái "Đã chuyển kế toán, chờ ghi sổ" (migration pos `0028`)
<!-- [2026-12-24 03:59 PM Võ Hoàng] STORE-DAY-RT — chữ chốt thiết kế bước 1 (D-SDRT-6): trạng thái da-chuyen, hai số trên biên bản chốt, tồn POS, migration pos 0028; Võ Hoàng tự quyết định (sếp giao) (đóng góp) -->

**Người quyết định:** Võ Hoàng tự quyết định ngày 24/12/2026 (sếp hoanganh8389 giao xử lý Store Day realtime). Trả lời phần còn mở của Q03 trong sợi Silk.

Kernel mặc định để chứng từ ở chế độ chờ duyệt, nên `LEDGER.submit` trong `chotNgay` trả `pending`. POS chỉ được báo "đã ghi" khi Kernel trả đã ghi.

| Kết quả Kernel | `mod_pos.cho_ghi_so.trang_thai` | Ghi chú |
|---|---|---|
| `posted` | `da-ghi` (Đã ghi sổ) | như cũ, đặt `ghi_luc` |
| `pending` | **`da-chuyen` (Đã chuyển kế toán, chờ ghi sổ)** — mới | Kernel đã nhận, chứng từ ở ACC14 chờ, chưa có bút toán. Không đặt `ghi_luc` |
| `unchanged` | hỏi lại Kernel bằng `LEDGER.get(docKey)` (cổng có sẵn): đã ghi đúng phiên bản → `da-ghi`; còn lại → `da-chuyen` | không tự coi là đã ghi |
| `error` | `loi` | như cũ |

- Chứng từ `da-chuyen` **không** chặn "ngày trước chưa chốt", **không** bị nộp lại khi chốt lại. Phiên bản mới của chứng từ `da-chuyen` nộp thẳng cổng sổ (như `da-ghi`), dòng hàng chờ giữ phiên bản mới nhất.
- Biên bản `mod_pos.chot_ngay`: `so_chung_tu` chỉ đếm **đã ghi sổ**; thêm cột `so_cho_ghi` = số chứng từ **đã chuyển, chờ ghi**. `trang_thai` thêm `cho-ghi-so` = đã chốt, còn chứng từ chờ kế toán ghi sổ (không báo như đã ghi đủ).
- Tồn POS (`luongCho`): chứng từ `da-chuyen` **vẫn trừ** tồn quản trị cho tới khi Kernel có dòng sổ kho của chứng từ đó (`bizcity_read.stock_moves` theo `doc_key`); có rồi thì thôi trừ. Tồn không đổi khi chuyển, không trừ hai lần khi kế toán ghi (NT-BH-141 §3 mục 2, ca SD-RT-03 phía POS).
- **Vì sao cần migration:** CHECK của `0027_chot_ngay_ghi_so.sql` chỉ cho `cho / da-ghi / loi / huy` và `da-chot / chot-loi`. Không sửa `0027`; thêm `modules/pos/migrations/0028_cho_ghi_so_da_chuyen.sql` (đề xuất, tạo ở PR code): đổi hai CHECK, thêm `so_cho_ghi`, có `COMMENT ON`. Không chạm bảng Core, không chạm sổ.
- Ngoài bước này: đồng bộ `da-chuyen` → `da-ghi` khi kế toán ghi ở ACC14 (bước 3), cầu POS gửi chứng từ sang ACC14 ngay khi bán (bước 2).

### D-SDRT-8 · Bật / tắt bước 2: một cờ, chờ cổng BL-30
<!-- [2026-12-24 04:33 PM Võ Hoàng] STORE-DAY-RT — sửa D-SDRT-2 (bill đến muộn ghi ngay + kiểm lại), thêm D-SDRT-8 (một cờ, bước 2 chờ API đăng ký phạm vi BL-30), sửa D-SDRT-6; Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026 (đóng góp) -->

**Người quyết định:** Võ Hoàng quyết định theo chốt của chủ dự án, ngày 24/12/2026. Nguồn: [BL-30-CONG-GHI-SO §3](../van-hanh-chuoi/BL-30-CONG-GHI-SO.md#3-cổng-kernel-posting-gate) ("Một cờ"), [STORE-DAY §7](../van-hanh-chuoi/STORE-DAY.md#7-chính-sách-store-day-chốt-24122026) dòng 1. (Mã D-SDRT-7 đã dùng cho chữ chốt trạng thái `da-chuyen` ở trên, nên quyết định này mang mã D-SDRT-8.)

- **Một cờ:** `bizcity.pos.posting_mode` = chốt ngày (mặc định bật). **Không thêm khoá cài đặt thứ hai** để bật cầu POS → ACC14.
- **Bước 2 (cầu POS gửi chứng từ sang ACC14 ngay khi bán) bật cùng lúc POS đăng ký phạm vi với cổng BL-30 của Lane 1.** Khi đã đăng ký, Kernel giữ chứng từ trong phạm vi ở `pending`, `error_code = SD-HOLD` (bảng cổng BL-30 §3). Chưa đăng ký thì cổng không làm gì, POS chạy như hiện hành (hàng chờ `mod_pos.cho_ghi_so`).
- **Bước 2 chờ API đăng ký phạm vi của Lane 1.** Lane 2 không tự vá Kernel, không tự giữ chờ bằng đường khác.
- **Phát hiện khi đọc mã (gửi Lane 1):**
  - `LedgerPort.submit` (`ctx.port(LEDGER).submit` → `submitDocumentIn`) hiện **không có tuỳ chọn "chỉ nhận, không ghi"**. Tuỳ chọn `hold` của `postDocumentIn` (`packages/kernel/src/modules/documents/document.service.ts`) chỉ dùng cho đường kéo dữ liệu từ kết nối và phiếu nháp trợ lý, module không gọi được.
  - Module POS **không đọc được** `bizcity.posting.modes` (khoá owner core), nên không tự biết docType đang `auto` hay `approve`.
  - Đề xuất Lane 1 cân nhắc một trong hai: `submit(doc, { hold: true })` ở cổng LEDGER, hoặc để hàm đăng ký phạm vi của cổng BL-30 làm luôn việc giữ chờ (Kernel tự nhận ra chứng từ trong phạm vi, không tin cờ do nguồn khai). Lane 1 quyết.

### Bổ sung 25/12/2026 · Hội tụ đóng ngày (chủ dự án chốt 24/12)
<!-- [2026-12-25 04:44 PM Võ Hoàng] BH31 — L2-H7: theo hội tụ đóng ngày của chủ dự án (BL-30-HOI-TU-LANE-2.md, STORE-DAY §7 dòng 15) (đóng góp) -->

Tài liệu của chủ dự án ([BL-30-HOI-TU-LANE-2](../van-hanh-chuoi/BL-30-HOI-TU-LANE-2.md), [STORE-DAY §7](../van-hanh-chuoi/STORE-DAY.md) dòng 15) đứng trên các quyết định ở trên. Sửa cho khớp:

- **D-SDRT-6:** đóng ngày = cửa hàng trưởng ký nghĩa vụ lõi `pos.close-day` (L2-H3, dòng BA-G3-1); Kernel nghe `core.duty.signed` rồi tự chuyển sổ, `core.duty.reopened` thì dừng (L1-H1, đã xong). POS không gọi API đóng / chuyển sổ của BL-30.
- **D-SDRT-7:** hàng chờ `mod_pos.cho_ghi_so` và `da-chuyen` là trạng thái tạm; bỏ ở L2-H6 (sau L1-H4 và một bản chạy thật). Luật chỉ `posted` là đã ghi giữ nguyên.
- **D-SDRT-8:** thời điểm bật L2-H2 **chờ sếp trả lời** (đề xuất gộp cùng L1-H4). Chưa viết mã L2-H2.
- **D-SDRT-9:** cảnh báo `ke-toan-huy` giữ nguyên; chặn huỷ ở ACC14 chứng từ POS của ngày chưa đóng là câu mở hỏi Lane 1 (NT-BH-141 §8 Q-SDRT-10).

## 5. Việc tiếp theo của Hoàng (dòng STORE-DAY-RT · BH31)

1. **Sửa lệch 4** trước, có test đỏ trước: `apps/api/test/pos-chot-ngay.test.ts` thêm ca chế độ `approve` → POS không được báo đã ghi.
2. **Viết ca SD-RT trước khi code** cho phần của lane 2 và cầu POS (SD-RT-01, 04, 08, 11), để Lane 1 dùng lại cho cổng.
3. **S1 giao diện chỉ đọc ACC14** (D-SDRT-6): bộ lọc "Chờ Store Day". Ba trục trạng thái tách riêng: nguồn / kiểm khớp, đóng ngày, ghi sổ. Không có nút ghi cho chứng từ Store Day khi Kernel chưa cho phép.
4. **Cầu POS ↔ ACC14** (D-SDRT-6, D-SDRT-8): gửi chứng từ sang ACC14 ở trạng thái chờ; **chờ API đăng ký phạm vi của cổng BL-30 (Lane 1)**, bật cùng lúc POS đăng ký, không thêm cờ thứ hai. Không tự vá Kernel.

## 6. Giới hạn

- Đây là kiểm tĩnh trên mã, không phải nghiệm thu. Không chạy test, không có dữ liệu khách thật.
- Mã ca SD-RT là đề xuất, chưa có trong scoreboard.
- Số dòng đúng tại `98771ed9f`. Mã đổi sau đó thì đọc lại.
