<!-- [2026-12-02 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: bán buôn đợt 1 — ô Loại bán trên BH10 / BH20, gửi loại đơn sang tính khuyến mại, lý do xuất bán buôn, ký hiệu hoá đơn bán buôn ở THUE03, quyền Lập phiếu bán buôn (đóng góp) -->
# NT-BH-079 · Bán buôn đợt 1 (Loại bán, khuyến mại theo loại đơn, doanh thu bán buôn, ký hiệu hoá đơn bán buôn)

| | |
|---|---|
| Phân hệ | Bán hàng — module `phieu-ban` (BH10 Phiếu bán, BH20 Đơn đặt hàng), module `hoa-don-dien-tu` (THUE03 Hoá đơn điện tử) |
| Mục được giao | Checklist dòng 42 "Hoá đơn bán buôn riêng", dòng 43 "Giá sỉ riêng / quyền bán buôn" — phần làm được trong module, không chờ Core |
| Ngày tạo | 02/12/2026 |
| Trạng thái | **Chờ nghiệm thu** (phần làm được; §7 chờ chủ repo) — Võ Hoàng chốt 02/12/2026 (đề xuất `docs123/docs/module-pos/111-DE-XUAT-BANG-GIA-KENH-VUNG-BAN-BUON.md`, mục "Hoàng chốt 02/12/2026": B3 đủ 4 thứ; P1, P2, B1, B2 theo đề xuất). Chỗ chọn tạm khi làm ở §6 |
| Căn cứ | Đề xuất 111 §1.3, §3.4, §3.5, §4 (Đợt 1); khuôn khuyến mại Core có điều kiện `orderTypes` (lẻ / sỉ / đặt hàng — BH18 ô "Loại đơn"); luật định khoản phiếu bán chọn tài khoản doanh thu theo **lý do** của chứng từ (`reasonCode`, Cấu hình hạch toán DM18 / ACC41) — không viết số tài khoản trong code; NT-BH-048 (THUE03); NT-BH-067 (máy chủ kiểm lại điều kiện khuyến mại trên phiếu) |

## 1. Hiện trạng

| # | Thấy | Gốc |
|---|---|---|
| H1 | Chương trình khuyến mại tick "Loại đơn = bán sỉ" ở BH18 **không bao giờ áp** cho BH10 / BH20 | BH10 (nút Áp khuyến mại) và BH20 (máy chủ áp khi Ghi / Copy) gọi tính khuyến mại **không gửi loại đơn** → Core coi mọi đơn là bán lẻ |
| H2 | Chương trình tick "Đơn đặt hàng" không áp cho BH20; chương trình "chỉ bán lẻ (máy bán)" lại áp cho BH20 | Cùng gốc H1 |
| H3 | BH10 / BH20 không phân biệt lẻ / buôn | Chưa có ô Loại bán |
| H4 | Doanh thu bán buôn vẫn vào tài khoản của lý do mặc định XBA | Phiếu bán không mang lý do xuất |
| H5 | Hoá đơn điện tử bán buôn dùng chung ký hiệu bán lẻ | THUE03 chỉ có một ký hiệu (theo sổ / chi nhánh) |

## 2. Cách làm

### 2.1. Ô "Loại bán" (Bán lẻ / Bán buôn) — BH10, BH20

1. Phiếu bán BH10 và đơn đặt hàng BH20 có ô **Loại bán**: Bán lẻ (mặc định) / Bán buôn. Lưu trong chứng từ (`saleType`: `retail` / `wholesale`; phiếu cũ không có ô = Bán lẻ).
2. Phiếu bán sinh từ BH20 (Giao tại quầy, chuyến giao Đã giao) **kế thừa** Loại bán của đơn. Copy đơn / Copy từ phiếu BH10 giữ Loại bán của nguồn.
3. Danh sách: API `GET …/docs?saleType=` và `GET …/orders?saleType=` lọc theo loại bán. Danh sách BH20 có cột + ô lọc Loại bán.
4. BH20 đơn **Đã gửi** (đang giữ hàng) không đổi Loại bán (như không đổi khách): đóng đơn rồi lập đơn mới.

### 2.2. Gửi loại đơn sang tính khuyến mại (sửa H1, H2)

| Chứng từ | Loại bán | Loại đơn gửi Core (`orderType`) |
|---|---|---|
| BH10 Phiếu bán | Bán lẻ | `retail` (bán lẻ) |
| BH10 Phiếu bán | Bán buôn | `wholesale` (bán sỉ) |
| BH20 Đơn đặt hàng | Bán lẻ | `so` (đơn đặt hàng) |
| BH20 Đơn đặt hàng | Bán buôn | `wholesale` (bán sỉ) |

- BH10: nút **Áp khuyến mại** gửi `orderType`; đổi Loại bán sau khi áp → nhắc áp lại (như đổi kênh).
- BH20: máy chủ áp khuyến mại khi Ghi / Copy đơn gửi `orderType`.
- **Máy chủ kiểm lại** (như kênh, NT-BH-067): phiếu bán / đơn mang dòng khuyến mại của chương trình có điều kiện Loại đơn không khớp Loại bán → không ghi, không duyệt, báo ô Loại bán ("chỉ áp đơn bán sỉ — đổi Loại bán hoặc bấm Áp khuyến mại lại"). Không thêm mã lỗi mới.
- Chỉ sửa phía module gửi đúng tham số. Core (`sale-promo.ts`) đã nhận `orderType`, không sửa.

### 2.3. Doanh thu bán buôn qua lý do xuất "Xuất bán buôn" (sửa H4)

- **Đã kiểm (02/12, chạy thật trong test):**
  - Phiếu BH10 **mang được** lý do khác XBA: khuôn nộp sổ có `reasonCode` ở đầu chứng từ; luật định khoản `sale` nhận lý do đó, bút toán hàng ghi `reason_code` = lý do (sổ chi tiết lọc theo lý do được).
  - **Nhưng** bộ định khoản của lõi chọn tài khoản doanh thu / đối ứng / giá vốn theo **Quy tắc hạch toán (ACC41)**, không theo lý do (`packages/kernel/src/modules/posting/account-resolver.ts` — `revenueAccount`, `counterAccount`, `cogsAccount` bỏ qua lý do; ghi chú 15/11 "lý do không đổi tài khoản"). Lý do XBBUON khai doanh thu 51112 thì sổ **vẫn ghi 51111**.
  - → Phần **doanh thu riêng 51112 theo lý do: DỪNG, cần chủ repo mở** (§7). Không sửa Core.
- Phần làm trong module (dùng ngay, đúng khi lõi mở): cài đặt **Lý do xuất bán buôn** (`bizcity.phieu_ban.wholesale_reason`, mã lý do ở DM18) — khai ở BH20 thẻ **Cài đặt**. Duyệt phiếu bán **Bán buôn**: chứng từ nộp sổ mang `reasonCode` = lý do đã khai → bút toán hàng ghi lý do bán buôn. Code không có số tài khoản.
- Chưa khai lý do → phiếu bán buôn vẫn duyệt được với lý do mặc định (như hôm nay), thẻ Cài đặt BH20 hiện "— lý do mặc định của phiếu bán —"; ô Loại bán của BH10 ghi "ghi sổ mang Lý do xuất bán buôn (BH20 › Cài đặt)". Lý do khai sai (không có ở DM18) → cửa nạp báo "Lý do … chưa khai báo trong Cấu hình hạch toán" như mọi chứng từ.
- Phiếu bán **Bán lẻ** không đổi (không gửi `reasonCode`).
- Thêm lý do "Xuất bán buôn" ở DM18 là **việc cài đặt của kế toán** (Đợt 0), không phải code.

### 2.4. Ký hiệu hoá đơn bán buôn ở THUE03 (sửa H5)

- THUE03 thêm ô **Ký hiệu bán buôn** ở thẻ Sổ (mặc định) và ở từng chi nhánh (riêng). Vẫn **mẫu số 1** (cùng ô Mẫu số).
- Hiệu lực của chi nhánh: ký hiệu bán buôn của chi nhánh → của sổ → **trống cả hai thì dùng ký hiệu chung** (bán lẻ). Ví dụ: sổ C26TLE / C26TBB; CN05 khai riêng C26TBN → CN05 bán buôn ra C26TBN, CN01 ra C26TBB.
- Cầu nối đọc (`GET …/hoa-don-dien-tu/cai-dat/export`) trả thêm `invoiceSeriesWholesale` + `wholesaleSeriesFrom` (`chi-nhanh` / `so` / `chung`).
- Migration module `0002_ky_hieu_ban_buon.sql` (thêm cột, COMMENT tiếng Việt). Module `hoa-don-dien-tu` lên 0.2.0.
- **Website phát hành:** website đọc cài đặt qua cầu nối; phát hành hoá đơn cho phiếu **Bán buôn** dùng ký hiệu bán buôn. Phần website ở hai repo khác, làm ở nhánh riêng (chỉ commit, chưa đẩy):
  - `open-ketoan-bridge` nhánh `feat/nt-bh-079-loai-ban`: bản sao phiếu bán kế toán lập (sự kiện `phieu-ban.doc.recorded`) ghi meta `sale_type = wholesale` khi phiếu Bán buôn.
  - `tgs-viettel-invoice` nhánh `feat/nt-bh-079-ky-hieu-ban-buon`: kéo ô `invoiceSeriesWholesale` về `wholesale_invoice_series`; phát hành phiếu có meta `sale_type = wholesale` bằng ký hiệu bán buôn, chưa khai thì ký hiệu chung (`invoice_series_for`).

### 2.5. Quyền (dòng 43)

- Quyền mới **`phieu-ban:wholesale`** "Lập / sửa phiếu bán và đơn đặt hàng **Bán buôn**" (mặc định: chủ đơn vị, kế toán trưởng, kế toán — Hoàng chốt 02/12; bỏ / gán ở HT12).
- Máy chủ kiểm: Ghi phiếu / đơn có Loại bán = Bán buôn, hoặc đổi phiếu / đơn đang Bán buôn về Bán lẻ, mà không có quyền → 403 "Cần quyền Lập phiếu bán buôn". Màn khoá lựa chọn Bán buôn khi không có quyền (rê chuột thấy lý do).
- Phiếu sinh tự động từ đơn Bán buôn (Giao / chuyến Đã giao) không kiểm lại quyền (người lập đơn đã có quyền lúc lập).

### 2.6. Mẫu in A4 "Hoá đơn bán hàng (bán buôn)"

- Mẫu in BH10 nằm ở `apps/web/src/components/phieu-hang/printTemplates.tsx` — **dùng chung** với BH11, KHO01 (khung giao diện). **Không sửa ở phiếu này — cần chủ repo** (xem §7).
- Trong module: phiếu "In báo giá" của BH20 ghi tiêu đề "BÁO GIÁ / ĐƠN ĐẶT HÀNG (BÁN BUÔN)" khi đơn là Bán buôn.

## 3. Các bước nghiệm thu (thử trên máy local)

1. BH18: chương trình `KM79-SI` "Chỉ đơn bán sỉ" giảm 10 % SUA79 (Loại đơn: chỉ tick bán sỉ).
2. BH10: lập phiếu Bán buôn, khách KH079, SUA79 × 2 → bấm Áp khuyến mại → dòng giảm 10 % (KM79-SI). Đổi sang Bán lẻ → nhắc áp lại; áp lại → không còn KM79-SI. Ghi phiếu Bán lẻ còn dòng KM79-SI (sửa tay) → máy chủ báo ở ô Loại bán.
3. BH20: lập đơn Bán buôn SUA79 × 2 → Ghi → đơn có giảm KM79-SI; đơn Bán lẻ → không giảm. Danh sách lọc "Bán buôn" chỉ ra đơn bán buôn.
4. BH20 thẻ Cài đặt: chọn Lý do xuất bán buôn (mã đã khai ở DM18). Duyệt phiếu bán buôn → bút toán hàng mang lý do bán buôn; phiếu bán lẻ → lý do XBA. (Doanh thu 51112 riêng: chờ chủ repo, §7.)
5. Người dùng bị bỏ quyền bán buôn ở HT12: ô Loại bán khoá ở Bán lẻ; gửi thẳng API Bán buôn → 403. Vai trò Kế toán mặc định có quyền.
6. THUE03: sổ khai Ký hiệu bán buôn C26TBB; chi nhánh CN05 khai C26TBN; xuất cài đặt cho cầu nối thấy đúng ký hiệu bán buôn hiệu lực của từng chi nhánh.

## 4. Đã chốt (02/12/2026, Võ Hoàng — đề xuất 111)

| # | Câu hỏi | Chốt |
|---|---|---|
| B3 | Hoá đơn bán buôn riêng cần đến mức nào | Đủ 4 thứ: ô Loại bán trên BH10 / BH20; doanh thu bán buôn 51112 qua lý do xuất; mẫu in A4 bán buôn; ký hiệu hoá đơn bán buôn riêng ở THUE03 (vẫn mẫu số 1; kế toán đăng ký ký hiệu với thuế / Viettel) |
| B1 | Máy bán có bán giá sỉ không | Không: máy bán chỉ bán giá lẻ / giá kênh; bán sỉ luôn lập BH10 / BH20 ở kế toán |
| B2 | Giá sỉ | Bảng giá gán nhóm khách / khách (đợt 2, Core); bậc số lượng làm bằng khuyến mại "chỉ đơn bán sỉ" — chạy được từ phiếu này |

## 5. Số liệu mong đợi (test)

Cửa hàng CN01. SUA79 Hộp, thuế R08, giá cửa hàng 100.000 (trước thuế). Khách KH079. Chương trình `KM79-SI` (`sale.promo.price_lines@2`, `conditions.orderTypes = ['wholesale']`, giảm 10 % SUA79); `KM79-SO` (`orderTypes = ['so']`, giảm 5 % SUA79). Lý do `XBBUON` "Xuất bán buôn": doanh thu 51112, đối ứng 1311.

| Ca | Mong đợi | Test |
|---|---|---|
| BH20 đơn Bán buôn SUA79 × 2 | Lưu `saleType = wholesale`; dòng giảm theo `KM79-SI` (giảm 10 % trên giá gồm thuế 2 × 108.000 = 21.600 → trước thuế 20.000); không áp `KM79-SO` | `apps/api/test/nt-bh-079-ban-buon-dot-1.test.ts` (đề xuất — tệp ở nhánh code) |
| BH20 đơn Bán lẻ SUA79 × 2 | Không `saleType`; áp `KM79-SO` (loại đơn `so`, giảm 10.000 trước thuế), không áp `KM79-SI` | như trên |
| Danh sách BH20 `saleType=wholesale` | Chỉ đơn bán buôn | như trên |
| Copy đơn Bán buôn | Đơn mới `saleType = wholesale`, áp `KM79-SI` | như trên |
| BH10 phiếu Bán buôn mang dòng `KM79-SI` | Ghi được, `saleType = wholesale` | như trên |
| BH10 phiếu Bán lẻ mang dòng `KM79-SI` | 400, `details.field = saleType`, câu có "chỉ áp đơn bán sỉ" | như trên |
| Duyệt phiếu Bán buôn khi đã khai lý do `XBBUON` | Chứng từ sổ `reasonCode = XBBUON`; bút toán hàng `reason_code = XBBUON`; Có 51111 = 200.000 (lõi chưa chọn doanh thu theo lý do — khi chủ repo mở thì thành Có 51112, đổi test) | như trên |
| Duyệt phiếu Bán lẻ | Không `reasonCode`; bút toán `reason_code = XBA`; Có 51111 = 200.000 | như trên |
| Duyệt phiếu Bán buôn khi chưa khai lý do | Duyệt được, không `reasonCode` (lý do mặc định) | như trên |
| Người dùng vai trò `accountant` ghi phiếu / đơn Bán buôn | Được (mặc định có quyền, chốt 02/12) | như trên |
| Người dùng thiếu `phieu-ban:wholesale` lập / sửa / đổi khỏi Bán buôn | 403 FORBIDDEN "Cần quyền Lập phiếu bán buôn"; Bán lẻ qua | `modules/phieu-ban/test/ban-buon.test.ts` (`checkWholesale`) (đề xuất — tệp ở nhánh code) |
| THUE03 sổ ký hiệu bán buôn C26TBB, CN05 riêng C26TBN, CN01 không khai | Xuất: CN01 `invoiceSeriesWholesale = C26TBB` (`so`), CN05 `C26TBN` (`chi-nhanh`); sổ trống → bằng ký hiệu chung (`chung`) | `apps/api/test/nt-bh-079-ban-buon-dot-1.test.ts` (đề xuất — tệp ở nhánh code) + `modules/hoa-don-dien-tu` (hàm `effectiveFor`) |
| Hàm: loại đơn gửi Core theo chứng từ × loại bán; kiểm điều kiện loại đơn của chương trình trên phiếu | | `modules/phieu-ban/test/ban-buon.test.ts` (đề xuất — tệp ở nhánh code) |

## 6. Chọn tạm khi làm (chờ Hoàng xem)

| Mã | Chọn tạm | Phương án khác | Lý do |
|---|---|---|---|
| S1 | BH20 Bán lẻ gửi loại đơn `so` (đơn đặt hàng); BH20 Bán buôn gửi `wholesale` | (b) BH20 Bán lẻ vẫn gửi `retail` | BH18 ghi "bán lẻ (máy bán)" / "đơn đặt hàng" — chương trình "chỉ đơn đặt hàng" mới áp được cho BH20. Hệ quả: chương trình chỉ tick "bán lẻ" thôi không áp cho BH20 (trước đây áp nhầm) |
| S2 | ~~Quyền `phieu-ban:wholesale` mặc định chủ đơn vị + kế toán trưởng~~ → chốt §9: thêm kế toán | (b) thêm kế toán | Bán buôn có giá / chiết khấu riêng, giao quyền có chủ đích ở HT12 |
| S3 | Chưa khai Lý do xuất bán buôn → vẫn duyệt, dùng lý do mặc định | (b) chặn duyệt tới khi khai | "Mặc định cho phép, nhắc khi sai" (R-GATE-9); Đợt 0 kế toán khai lý do trước khi dùng |
| S4 | Quyền "Bán dưới giá bảng giá" để **đợt 3** | Làm ngay | Đợt 1 giá tự điền vẫn là giá lẻ của cửa hàng (bảng giá sỉ theo nhóm khách là đợt 2, Core) → mọi phiếu bán buôn đều "dưới giá"; kiểm bây giờ chặn nhầm |
| S5 | Chưa tự chọn Bán buôn theo nhóm khách | Tự chọn khi khách thuộc nhóm có bảng giá sỉ | Bảng giá gán nhóm khách là đợt 2 (Core) |
| S6 | Phiếu trả BH11 của phiếu bán buôn dùng lý do trả mặc định (không đổi) | Thêm "Lý do trả hàng bán buôn" (52112…) | Ngoài phạm vi dòng 42 / 43; làm khi kế toán cần tách hàng bán bị trả lại theo loại |

## 7. Phần chờ chủ repo / tệp đụng của dòng giữ chỗ khác

| Việc | Tệp | Vì sao |
|---|---|---|
| **Doanh thu bán buôn 51112 theo lý do xuất** (B3 ý 2) | `packages/kernel/src/modules/posting/account-resolver.ts` (`revenueAccount` / `cogsAccount` / `counterAccount` dùng tài khoản của lý do khi lý do có khai) | Lõi (Kernel) — **cần chủ repo mở**. Module đã gửi `reasonCode` bán buôn, lõi mở là chạy |
| Mẫu in A4 "Hoá đơn bán hàng (bán buôn)" cho BH10 (tên / MST / địa chỉ khách, hạn thanh toán, công nợ trước – sau, chữ ký) và nút In chọn mẫu theo Loại bán | `apps/web/src/components/phieu-hang/printTemplates.tsx` | Mẫu in dùng chung BH10 / BH11 / KHO01 (khung giao diện) — **cần chủ repo** |
| Ô Loại bán + loại đơn khi Áp khuyến mại ở BH10 | `apps/web/src/components/phieu-hang/PhieuHangForm.tsx` | Form BH10 ở khung giao diện (không có màn riêng trong module); sửa tối thiểu cạnh ô Kênh bán (như NT-BH-067). Dòng NT-DM-021 **đã nhường** (kiennt đồng ý, Hoàng xác nhận 02/12) |
| Áp khuyến mại BH20 gửi loại đơn, kế thừa Loại bán khi giao / copy | `modules/phieu-ban/api/order-service.ts` | Dòng NT-DM-021 **đã nhường** (kiennt đồng ý, Hoàng xác nhận 02/12) (sửa tối thiểu) |
| Kiểu `TradeDoc` có `saleType` | `apps/web/src/lib/tradeDocs.ts` | Dòng NT-BH-045 (của mình, quá hạn) |
| Bảng giá gán kênh / nhóm khách (giá sỉ thật) | Core `db/migrations`, `catalog.service.ts`, DM14 | Đợt 2 — **cần chủ repo / nhóm Lõi** (K2) |

<!-- [2026-12-02 12:06 PM Võ Hoàng] NGHIEM-THU — NT-BH-079: kết quả chạy (test + thử thật trên máy local); chuyển Chờ nghiệm thu phần làm được (đóng góp) -->
## 8. Kết quả chạy (02/12/2026)

Nhánh `feat/nt-bh-079-ban-buon-dot-1` (gộp `origin/main` 0b97f440 + `origin/dev` f4d8de71). Trạng thái: **Chờ nghiệm thu** phần làm được; phần §7 chờ chủ repo.

| Kiểm | Kết quả |
|---|---|
| `apps/api/test/nt-bh-079-ban-buon-dot-1.test.ts` (đề xuất — tệp ở nhánh code) | 9 / 9 đạt (số liệu §5: giảm 20.000 / 10.000, tổng 194.400, 403, ký hiệu C26TBB / C26TBN) |
| Test API cũ của phiếu bán / đơn đặt hàng / THUE03 (015, 017, 023, 025, 026, 028, 030, 031, 032, 035, 041, 045, 046, 047, 048, 067) | 130 / 132 đạt; 2 đỏ **không do nhánh**: NT-BH-035 ca BH20 dòng dịch vụ (đỏ cả trên bản gốc chưa có thay đổi của nhánh — đơn sinh thêm dòng quà G1), NT-BH-026 ca voucher 50K (chập chờn: chạy riêng 2 lần đều đạt) |
| vitest module | phieu-ban 36 / 36, hoa-don-dien-tu 2 / 2, pos 291 / 291 |
| `npx bizcity module check phieu-ban` / `hoa-don-dien-tu` | ĐẠT / ĐẠT |
| `bash scripts/kiem-chuan.sh` | ĐẠT |
| `npm run typecheck` | 0 lỗi |
| `node scripts/moi-truong-dev.mjs --truoc-khi-day` | 0 đỏ mới do nhánh; SC-ERR-2 báo 5 mã có sẵn trên main (INVOICE_REPLACED ×2, MUA_HANG_LINE_NO_TAX, PHIEU_BAN_SHIP_FEE_NO_TAX, PHIEU_BAN_PROMO_NO_TAX) |

Thử thật trên giao diện (Docker local, bản gộp `origin/main` + nhánh; ảnh `scratchpad/e2e-079`, báo cáo `docs123/docs/module-pos/114-KET-QUA-THU-079.md`):

| Bước | Thấy |
|---|---|
| BH18 tạo "Bán sỉ thử 079 giảm 10%" (TGS_1226_01), Áp dụng cho: chỉ Hóa đơn bán buôn | Duyệt phát hành được |
| BH10 Bán buôn, 910011001 × 2 → Áp khuyến mại | Gửi `orderType = wholesale`; dòng giảm theo TGS_1226_01; Ghi BH2612000001 (Bán buôn) |
| BH10 Bán lẻ, cùng hàng → Áp | Gửi `retail`; không có TGS_1226_01 (áp chương trình bán lẻ TGS_1126_07 + quà TGS_1126_15) |
| BH10 Bán buôn → Áp → đổi Bán lẻ → Ghi | Nhắc "bấm Áp khuyến mại lại"; máy chủ từ chối, lỗi đỏ ngay dưới ô Loại bán |
| BH20 Bán buôn → Ghi | DH2612000001 lưu Bán buôn, giảm 50.000 theo TGS_1226_01; danh sách lọc "Bán buôn" chỉ ra đơn này |
| BH20 Bán lẻ → Ghi | DH2612000002 không giảm (loại đơn "đặt hàng" — không chương trình nào tick SO) |
| THUE03 | Sổ ký hiệu bán buôn C26TBB, CN02 riêng C26TBN; cột "Ký hiệu bán buôn" ghi (theo sổ) / riêng; xuất cho cầu nối đúng từng chi nhánh |
| BH20 › Cài đặt | Ô Lý do xuất bán buôn liệt kê lý do loại Xuất |

Nhánh repo khác (chỉ commit, chưa đẩy): `open-ketoan-bridge` `feat/nt-bh-079-loai-ban` 039b0fe; `tgs-viettel-invoice` `feat/nt-bh-079-ky-hieu-ban-buon` 91a9ee0 (php -l đạt; hàm chọn ký hiệu chạy thử đạt; tệp test-ketoan-settings.php của plugin cần chạy trên máy có WordPress sau khi chuyển nhánh). Dòng giữ chỗ: nhánh docs/claim-nt-bh-079 (nhánh, chưa đẩy) 7d18659a (chưa vào main).

<!-- [2026-12-02 01:54 PM Võ Hoàng] NGHIEM-THU — NT-BH-079: Hoàng chốt 02/12 hai chỗ chọn tạm S1, S2; NT-DM-021 nhường hai tệp (đóng góp) -->
## 9. Hoàng chốt 02/12/2026 (sau thử thật, báo cáo 114)

| # | Câu hỏi | Chốt | Cách làm |
|---|---|---|---|
| S1 | BH20 Bán lẻ gửi loại đơn gì | Giữ **"đơn đặt hàng" (`so`)** — chương trình chỉ tick "Hóa đơn bán lẻ" không áp cho BH20 | Không đổi code |
| S2 | Quyền `phieu-ban:wholesale` mặc định | **Thêm vai trò Kế toán** (chủ đơn vị, kế toán trưởng, kế toán) | Manifest `modules/phieu-ban/bizcity.module.json` + `bizcity.authz.json`; test API ca §2.5 đổi thành "Kế toán được"; ca 403 khoá ở `modules/phieu-ban/test/ban-buon.test.ts` (đề xuất — tệp ở nhánh code) |
| Giữ chỗ | `PhieuHangForm.tsx`, `modules/phieu-ban/api/order-service.ts` (dòng NT-DM-021) | kiennt đồng ý nhường, Hoàng xác nhận 02/12 | Ghi ở nhánh giữ chỗ docs/claim-nt-bh-079 (nhánh, chưa đẩy) |
