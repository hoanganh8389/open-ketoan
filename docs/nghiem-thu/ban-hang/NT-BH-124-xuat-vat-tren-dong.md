# NT-BH-124 · Cột "Xuất VAT" trên dòng mặt hàng (đơn mua, chính sách mua, đơn bán, chính sách bán) + Báo cáo hàng không xuất VAT
<!-- [2026-12-15 01:23 AM Võ Hoàng] NGHIEM-THU — phiếu theo đặc tả kế toán "Cột Xuất VAT trên dòng mặt hàng" (11/12/2026, @Phuong); Hoàng giao làm trọn đêm 14/12, chốt theo đề xuất (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng · Bán hàng · Kho (chuyển kho) · Thuế |
| Màn hình | MH11 Đơn mua hàng / Mua hàng; chính sách mua (CK theo mã, mua X tặng Y); BH20 Đơn đặt hàng; BH10 Phiếu bán; BH18 Chương trình khuyến mại; KHO01 Chuyển kho; **THUE05 Báo cáo hàng không xuất VAT** (mới) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 15/12/2026 |
| Trạng thái | Chờ nghiệm thu (chốt 14/12/2026 — Hoàng giao chọn theo đề xuất) |
| Liên quan | [NT-DM-026](../danh-muc/NT-DM-026-khai-thue-mat-hang.md) ô Khai thuế của mặt hàng = mặc định của dòng |

## 1. Yêu cầu (đặc tả)

Tại dòng khai báo mã hàng của **Đơn mua hàng, Chính sách mua, Đơn bán hàng, Chính sách bán** thêm cột **"Xuất VAT"**. Mặc định có tích (có hoá đơn, kê khai GTGT); bỏ tích = không xuất hoá đơn, không kê khai GTGT, vẫn ghi doanh thu, giá vốn, tồn kho. Đơn kế thừa từ chính sách; quyền "Bỏ tích Xuất VAT" theo vai trò; khoá khi đã xuất hoá đơn / kê khai; báo cáo hàng không xuất VAT theo chi nhánh / thời gian. US-HANG0-01…06, BR-01…09.

## 2. Chốt (14/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| 1 | Cột Z (nhánh TACHZ) và cột Xuất VAT | **Gộp thành một trường `xuatVat` trên dòng** (thiếu / true = có hoá đơn; false = không). Bỏ hẳn trường `z` của dòng, không còn logic ngược. Dữ liệu cũ `z: true` → `xuatVat: false` (migration lõi 0247, module phieu-ban 0005) |
| 2 | Loại dòng không xuất VAT ra khỏi hoá đơn thế nào | Giữ cơ chế kế toán đang chạy: dòng bỏ tích **tách sang phiếu số + "Z"** (không hoá đơn) khi Ghi / Duyệt; hoá đơn và bảng kê của phiếu chính chỉ còn dòng có Xuất VAT (tờ khai lấy từ sổ hoá đơn); sổ kho phiếu Z cờ không hoá đơn |
| 3 | Mặc định của dòng mới | Chính sách (nếu dòng / chứng từ áp chính sách có ô) → ô Khai thuế của mặt hàng (NT-DM-026) → có tích. Phía mua: mã đuôi Z (hàng nội bộ) vẫn mặc định có tích (hàng mua về có hoá đơn đầu vào); phía bán: mã Z mặc định bỏ tích (như máy bán) |
| 4 | Quyền | Một quyền chung **`thue:bo-tich-xuat-vat`** ("Bỏ tích Xuất VAT"), mặc định chủ đơn vị, kế toán trưởng, kế toán; gán thêm / thu hồi ở màn Phân quyền. Máy chủ kiểm ở đơn / phiếu mua, đơn / phiếu bán, chính sách mua, chính sách bán (BH18) |
| 5 | Khoá (BR-07) | Phiếu đã có hoá đơn và đã ghi sổ / duyệt (bỏ duyệt vẫn khoá), hoặc (phía mua) ngày phiếu / hoá đơn thuộc kỳ đã lưu tờ khai GTGT chính thức → không đổi được ô |
| 6 | BH17 "Bill Z nhận = chỉ quà 0đ" | Không còn áp cho phiếu bán BH10 (đặc tả cho mọi dòng có tiền); chỉ còn áp quà Z ở máy bán |
| 7 | Chuyển kho | Cùng trường `xuatVat`, cùng tên cột (tích = hàng có hoá đơn); không kiểm quyền (BR-06 chỉ nói Mua / Bán) |
| 8 | Báo cáo | Màn mới THUE05 (phân hệ Thuế), quyền xem `thue:bao-cao-khong-xuat-vat-xem`; chỉ chứng từ thực tế đã duyệt / ghi sổ (phiếu bán, đơn máy bán, phiếu mua), không chính sách, không chứng từ huỷ |

## 3. Câu báo (đúng chữ đặc tả)

- "Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống."
- "Không thể thay đổi Xuất VAT do chứng từ đã xuất hóa đơn/kê khai thuế."
- "Đơn hàng không có mặt hàng cần xuất hóa đơn."
- "Không có dữ liệu hàng không xuất VAT trong kỳ đã chọn."
- "Từ ngày không được lớn hơn Đến ngày."

## 4. Kiểm thử tự động

| Tệp | Kết quả |
|---|---|
| `apps/api/test/nt-bh-124-xuat-vat-ban.test.ts` | 16/16 |
| `apps/api/test/nt-bh-124-xuat-vat-mua.test.ts` | 15/15 |
| `apps/api/test/nt-bh-124-bao-cao-khong-xuat-vat.test.ts` | 19/19 |
| `modules/phieu-ban/test/xuat-vat.test.ts`, module pos (quà Z theo Xuất VAT) | Đạt |
| 303 tệp API liên quan (mua, bán, kho, chính sách, máy bán, danh mục) | Đạt; `module-manifests` lỗi sẵn trên dev; `nt-bh-050` chập chờn khi chạy chung, chạy riêng 5/5 |

## 5. Thử tay trên giao diện (máy local, 15/12)

| # | Thao tác | Kết quả |
|---|---|---|
| 1 | BH10 thêm dòng | Ô Xuất VAT tích sẵn (AC1) |
| 2 | BH10 bỏ tích 1 dòng → Ghi | Hỏi "Tách hàng không xuất VAT (phiếu số + Z)"; Tách ngay → BH…09 (có hoá đơn) + BH…09Z |
| 3 | BH10 bỏ tích → Duyệt thẳng | "Tách và duyệt" → phiếu chính chỉ còn dòng có VAT, cả hai đã duyệt |
| 4 | BH10 bỏ tích mọi dòng → thẻ Hoá đơn | Báo "Đơn hàng không có mặt hàng cần xuất hóa đơn.", khoá ô số hoá đơn (AC5) |
| 5 | Mua hàng MH11 bỏ tích 1 dòng → Ghi → Ghi sổ / Ghi sổ thẳng | Tách NM…Z; phiếu chính ghi sổ chỉ dòng có VAT (thuế 10% chỉ trên dòng đó) |
| 6 | BH18 sửa chương trình | Cột Xuất VAT ở dòng hàng mua và dòng quà, mặc định tích |
| 7 | KHO01 chuyển kho | Cột Xuất VAT |
| 8 | THUE05 | Bộ lọc mặc định đầu tháng → hôm nay, theo ngày hạch toán; chỉ phiếu đã duyệt; chọn dòng hiện chi tiết chứng từ + dòng cộng |
| 9 | Không có quyền | Bấm ô → báo đúng câu, ô giữ nguyên |

**Sửa sau khi thử tay:**
- Phiếu bán mới: Ghi → Tách ngay → Đóng đã **đóng form** (phải mở lại phiếu mới Duyệt được) → nay giữ form ở phiếu chính.
- Ghi rồi tách, sau đó Duyệt / Ghi sổ phiếu chính: phiếu số + Z **bị bỏ quên ở nháp** (kho, công nợ, doanh thu thiếu phần hàng không xuất VAT) → nay hỏi "Duyệt / Ghi sổ luôn phiếu hàng không xuất VAT" và duyệt cả phiếu Z.

**Ghi nhận, chưa đổi:**
- Phiếu mua: dòng bỏ tích Xuất VAT vẫn bắt chọn thuế suất khi mặt hàng chưa khai thuế ở DM10 (luật NT-DM-021; mặt hàng thật có thuế thì tự điền).
- BH18 chế độ xem (chưa bấm Sửa) chưa hiện trạng thái Xuất VAT của quà.
- Phiếu bán: chưa khoá theo "kỳ đã lưu tờ khai" (module bán chưa đọc được tờ khai); phía mua đã khoá.
- Báo cáo chưa trừ hàng bán trả lại (đặc tả chỉ nêu đơn bán / đơn mua); "Ngày giao hàng" = ngày chứng từ khi chứng từ không có ngày giao riêng.

## 6. Tệp chính

Lõi: `apps/api/src/phan-he/thue/{xuat-vat.ts, bao-cao-khong-xuat-vat.ts, bizcity.module.json, man-hinh-thue.ts, index.ts}`, `apps/api/src/phan-he/mua-hang/{xuat-vat-mua.ts, service.ts, store.ts, routes.ts, analysis.ts}`, `modules/mua-hang/domain/src/engine.ts`, `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`, `apps/api/src/modules/system/{policy.routes.ts, rule-contracts/*}`, `db/migrations/0247_xuat_vat_dong.sql`, `bizcity.authz.json`. Module: `modules/phieu-ban/**` (migration 0005), `modules/pos/api/domain/gift-check.ts`, `modules/pos/web/screens/khuyen-mai/**`. Web: `apps/web/src/components/{XuatVatO.tsx, phieu-hang/*}`, `apps/web/src/lib/tradeDocs.ts`, `apps/web/src/phan-he/{mua-hang, kho/chuyen-kho, thue}/**`, menu.

## 7. Biên bản nghiệm thu

| Người kiểm | Ngày | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |
