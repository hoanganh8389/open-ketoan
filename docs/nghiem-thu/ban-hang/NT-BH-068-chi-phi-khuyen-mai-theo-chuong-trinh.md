<!-- [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068: phiếu chi phí khuyến mại theo chương trình (checklist dòng 8 + dòng 47) — màn BH24 ở open-ketoan, giá vốn quà bình quân tháng / tạm tính, đối chiếu tổng với sổ (đóng góp) -->
# NT-BH-068 · Chi phí khuyến mại theo chương trình

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` (màn mới **BH24 Chi phí khuyến mại**, chỉ ở open-ketoan); đọc thêm module `phieu-ban` (phiếu bán BH10), `voucher` (BH21) qua action đọc; sổ cái qua `ctx.ledger.query` |
| Mục được giao | Checklist "danh gia lai 28-11" tab Banhang-CTKM **dòng 8** (theo dõi chi phí tương ứng cho từng chương trình) + **dòng 47** (thống kê chương trình × giai đoạn × shop) |
| Ngày tạo | 29/11/2026 |
| Trạng thái | **Chờ nghiệm thu** — đã chốt 29/11/2026 (Hoàng chốt C1–C7 theo đề xuất). Các chỗ **"chọn tạm, chờ Hoàng chốt"** ở §5 |
| Căn cứ | Đề xuất `docs123/docs/module-pos/100-DE-XUAT-CHI-PHI-THEO-CHUONG-TRINH.md` §5 "Hoàng chốt 29/11/2026"; bảng lượt dùng `mod_pos.promo_uses` (NT-BH-025, 049); báo cáo BH18 `pos.promo.report`; giá vốn bình quân tháng `bizcity_read.monthly_unit_costs` (0186); báo cáo khách BH23 (NT-BH-034) | (đề xuất — tệp ở nhánh code)

## 1. Vì sao cần

- BH18 (tab Báo cáo) chỉ có số đơn, tiền giảm, số quà của từng chương trình. Kế toán / quản lý chưa xem được **tổng chi phí** một chương trình (tiền giảm + giá vốn quà + voucher + đổi điểm) so với **doanh thu** nó mang lại.
- Chưa có báo cáo nào nhân số quà với giá vốn. Voucher (BH21) và đổi điểm (BH19) xem riêng từng màn.
- Dòng 47: chưa so được chương trình giữa các tháng / quý, giữa các shop.

## 2. Làm

| # | Việc | Chỗ |
|---|---|---|
| A1 | Action đọc `pos.report.promo-cost` (`GET /api/v1/m/pos/reports/promo-cost`, quyền `pos:report`): mỗi dòng **một chương trình khuyến mại** (mã ở BH18), **một đợt voucher** (BH21), hoặc dòng **Đổi điểm — quà** / **Đổi điểm — voucher**. Cột: số đơn, doanh thu đơn có áp, tiền giảm, số quà, giá vốn quà, voucher đã dùng, giá trị đổi điểm, **tổng chi phí**, **chi phí / doanh thu (%)**. Lọc kỳ, cửa hàng (nhiều), loại (khuyến mại / voucher / đổi điểm), chương trình (mã / tên, gõ một phần) | `modules/pos/api/actions/report-promo-cost.ts`, `modules/pos/api/promo-cost.ts`, `modules/pos/api/domain/promo-cost.ts` | (đề xuất — tệp ở nhánh code)
| A2 | Bấm dòng → **theo cửa hàng** (`level=shop&key=`) → bấm cửa hàng → **theo chứng từ** (`level=doc&key=&branch=`): số đơn / phiếu, ngày, loại (bán / trả), từng khoản | như trên |
| A3 | Giá vốn quà = **số quà (ĐVT nhỏ nhất) × giá vốn bình quân tháng bán** của cửa hàng (`bizcity_read.monthly_unit_costs`, lần tính mới nhất). Tháng / mã chưa có giá → lấy **tháng gần nhất có giá** của cửa hàng đó, cột ghi **"tạm tính"** (số dòng tạm tính); không có tháng nào → "chưa có giá vốn" (tính 0, đếm số dòng) | `domain/promo-cost.ts` (`costLookup`) | (đề xuất — tệp ở nhánh code)
| A4 | Đổi điểm (C4): **đổi quà** = giá vốn dòng quà `lp:` trên đơn máy bán; **đổi voucher** = số tiền voucher đổi điểm đã trừ trên đơn (tổng `voucherDiscount` của dòng − tiền voucher TGS của module voucher trên cùng đơn) | `domain/promo-cost.ts` (`pointVoucherAmount`) | (đề xuất — tệp ở nhánh code)
| A5 | Voucher (C3): mỗi **đợt** một dòng, đọc `voucher.usage.list` (mã đã dùng, tiền thực trừ, đợt, TGS / hãng). Module voucher chưa bật / người xem thiếu quyền → lấy bảng `mod_pos.voucher_uses` của đơn máy bán, ghi chú dưới bảng | `promo-cost.ts` |
| A6 | **Theo giai đoạn** (dòng 47, `view=period&period=month|quarter&metric=`): dòng = chương trình × cửa hàng, cột = từng tháng / quý trong kỳ + cộng; chọn chỉ tiêu (tổng chi phí, số đơn, doanh thu, tiền giảm, số quà, giá vốn quà, voucher, đổi điểm) | `domain/promo-cost.ts` (`promoCostPivot`) | (đề xuất — tệp ở nhánh code)
| A7 | **So hai giai đoạn** (`view=compare&from2=&to2=`): dòng = chương trình; cột kỳ 1, kỳ 2, chênh lệch, % thay đổi của số đơn, doanh thu, tổng chi phí, chi phí / doanh thu | `domain/promo-cost.ts` (`promoCostCompare`) | (đề xuất — tệp ở nhánh code)
| A8 | **Đối chiếu sổ (tham khảo)** dưới bảng: người dùng gõ đầu số TK chi phí quà và TK chiết khấu (C5, xem T6) → phát sinh Nợ / Có trong kỳ của các TK đó (cùng cửa hàng đã lọc, `ctx.ledger.query`) đặt cạnh tổng giá vốn quà (+ đổi quà) và tổng tiền giảm (+ voucher TGS + đổi voucher) của báo cáo. Chỉ tham khảo, không khoá số | `report-promo-cost.ts` |
| W1 | Màn **BH24 Chi phí khuyến mại** `/app/pos/chi-phi-km` (menu Bán hàng → Chính sách bán, cạnh BH18), ba kiểu xem: Theo chương trình / Theo giai đoạn / So hai giai đoạn; KPI tổng; bảng kéo giãn, chú thích rê chuột từng cột; Xuất Excel từ bảng. **Không có trên máy bán POS** (POS không hiện giá vốn; vé POS không mang `pos:report`) | `modules/pos/web/screens/ChiPhiKmPage.tsx`, `modules/pos/web/index.tsx`, `apps/web/src/layout/menu-gon.ts` | (đề xuất — tệp ở nhánh code)
| H1 | Hướng dẫn màn | `docs/huong-dan/pos-chi-phi-km.md` | (đề xuất — tệp ở nhánh code)

**Không làm (đợt này, theo C5):** chiều "chương trình" trên dòng bút toán để đối chiếu **từng chương trình** với từng tài khoản (đợt 2, sau NT-BH-061 và khi chủ repo đồng ý — đụng lớp kế toán Core). Không lưu giá vốn lúc bán (C2). Không thêm bảng / migration.

## 3. Các bước nghiệm thu (thử trên máy local)

1. Có sẵn các đơn máy bán / phiếu bán BH10 có khuyến mại tiền giảm, có quà, có voucher, có đổi điểm trong tháng 11.
2. Chạy **Tính giá vốn** tháng 11 cho cửa hàng (ACC — Tính giá xuất kho) → BH24 kỳ 01/11–30/11: cột Giá vốn quà = số quà × đơn giá vốn tháng 11, không có chữ "tạm tính".
3. Bán thêm một đơn có quà ngày tháng 12 (tháng chưa tính) → kỳ có tháng 12: dòng chương trình đó ghi "tạm tính 1", giá vốn lấy đơn giá tháng 11.
4. Bấm một chương trình → bảng theo cửa hàng; bấm cửa hàng → từng đơn / phiếu, số khớp dòng trên.
5. Kiểu **Theo giai đoạn** → Tháng → mỗi chương trình × cửa hàng một dòng, cột 2026-11, 2026-12, Cộng. Đổi sang Quý → cột 2026-Q4.
6. Kiểu **So hai giai đoạn**: kỳ 1 = 11/2026, kỳ 2 = 12/2026 → chênh lệch và % từng chương trình.
7. Ô **Đối chiếu sổ**: gõ TK chi phí quà, TK chiết khấu → bảng phát sinh trong kỳ hiện cạnh tổng của báo cáo, có ghi chú "tham khảo".
8. Đăng nhập tài khoản thiếu quyền `pos:report` → máy chủ trả 403, không thấy menu.

## 4. Số liệu mong đợi (test)

Dữ liệu mẫu (cửa hàng CN01; giá vốn tháng 11 của quà QUA1 = 20.000 / hộp; tháng 12 chưa tính; QUA1 lốc = 4 hộp):

| Chứng từ | Ngày | Khách phải trả | Nội dung |
|---|---|---|---|
| D1 (máy bán) | 05/11 | 270.000 | KM-A giảm 30.000; voucher đợt V1 (TGS) 50.000 |
| D2 (máy bán) | 06/11 | 200.000 | KM-B tặng QUA1 × 2 hộp; voucher đợt V2 (hãng) 100.000 |
| R1 (phiếu trả máy bán) | 10/11 | — | trả 1 hộp QUA1 của D2 |
| P1 (phiếu bán BH10) | 08/11 | 180.000 | KM-B tặng QUA1 × 1 lốc |
| D4 (máy bán) | 07/11 | 150.000 | đổi điểm lấy quà QUA1 × 1 hộp |
| D5 (máy bán) | 09/11 | 300.000 | dùng voucher đổi điểm 30.000 |
| D3 (máy bán) | 02/12 | 100.000 | KM-B tặng QUA1 × 1 hộp (tháng 12 chưa tính giá vốn) |

| Ca | Kết quả | Test |
|---|---|---|
| Kỳ 01/11–30/11, dòng KM-A | 1 đơn · doanh thu 270.000 · tiền giảm 30.000 · chi phí 30.000 · 11,1 % | `modules/pos/test/chi-phi-km.test.ts` | (đề xuất — tệp ở nhánh code)
| Dòng KM-B | 2 đơn (D2, P1) · doanh thu 380.000 · số quà 2 − 1 + 4 = **5** · giá vốn 40.000 − 20.000 + 80.000 = **100.000** · chi phí 100.000 · 26,3 % | như trên |
| Dòng voucher V1 (TGS) | 1 đơn · 270.000 · 1 mã · 50.000 · chi phí 50.000 · 18,5 % | như trên |
| Dòng voucher V2 (hãng) | 1 đơn · 200.000 · 1 mã · 100.000 · **chi phí 0** (hãng trả, T1) | như trên |
| Dòng Đổi điểm — quà | 1 đơn · 150.000 · 1 quà · đổi điểm 20.000 · 13,3 % | như trên |
| Dòng Đổi điểm — voucher | 1 đơn · 300.000 · đổi điểm 30.000 · 10,0 % | như trên |
| Tổng kỳ 11 | 5 chứng từ có áp (D1, D2, P1, D4, D5) · doanh thu 1.100.000 (không đếm trùng đơn nhiều chương trình) · chi phí 230.000 · 20,9 % | như trên |
| Kỳ 01/11–31/12, KM-B | 3 đơn · 480.000 · 6 quà · giá vốn 120.000 · **tạm tính 1** (D3 lấy giá tháng 11) | như trên |
| Theo cửa hàng / chứng từ KM-B | CN01: 2 đơn; chứng từ D2 (+2, 40.000), R1 (−1, −20.000), P1 (+4, 80.000) | như trên |
| Theo giai đoạn (tháng, chỉ tiêu tổng chi phí) KM-B × CN01 | 2026-11: 100.000 · 2026-12: 20.000 · cộng 120.000; theo quý: 2026-Q4 120.000 | như trên |
| So hai giai đoạn 11/2026 ↔ 12/2026, KM-B | đơn 2 → 1; chi phí 100.000 → 20.000; chênh −80.000 (−80 %) | như trên |
| Mã chưa có giá vốn tháng nào | giá vốn 0, đếm "chưa có giá vốn 1" | như trên |
| Đơn trả cả đơn (lượt đã trả) | không tính đơn, doanh thu, tiền giảm; quà trả về trừ ở ngày trả | như trên |
| Qua API (máy chủ thật): đơn máy bán có quà theo chương trình + giá vốn tháng đã tính | đúng số đơn, số quà, giá vốn; tháng chưa tính → tạm tính; theo cửa hàng / chứng từ; theo tháng; so hai kỳ; đối chiếu sổ trả phát sinh của TK gõ vào; thiếu `pos:report` → 403 | `apps/api/test/nt-bh-068-chi-phi-km.test.ts` | (đề xuất — tệp ở nhánh code)

## 5. Chọn tạm, chờ Hoàng chốt

| Mã | Chọn tạm | Phương án khác | Lý do chọn |
|---|---|---|---|
| T1 | **Voucher hãng** (đợt BH21 "hãng / NCC phát"): hiện số tiền ở cột Voucher, **không cộng vào tổng chi phí** (hãng trả lại cho công ty — kế toán ghi phải thu hãng). Ví dụ: voucher Abbott 100.000 dùng ở đơn → dòng đợt Abbott: voucher 100.000, chi phí 0 | (b) cộng cả voucher hãng vào chi phí | Voucher hãng là hình thức thanh toán, không phải tiền công ty bỏ ra |
| T2 | Đổi điểm gộp **hai dòng**: "Đổi điểm — quà" và "Đổi điểm — voucher" (không tách từng phần thưởng) | (b) mỗi phần thưởng (BH19) một dòng | Đơn dùng voucher đổi điểm không ghi lại phần thưởng gốc (voucher đổi ở đơn trước, dùng ở đơn sau) |
| T3 | **Số quà** tính theo **ĐVT nhỏ nhất** (hộp / lon). Ví dụ: tặng 1 lốc 4 hộp → 4 | (b) theo ĐVT trên chứng từ như BH18 | Cộng được quà bán khác ĐVT; giá vốn tháng tính theo ĐVT nhỏ nhất |
| T4 | **Quà trả lại** (phiếu trả máy bán / BH11) trừ ở **ngày trả**, giá vốn theo **tháng trả** | (b) trừ vào kỳ / giá vốn tháng của đơn gốc | Báo cáo theo ngày chứng từ như BH23; phiếu trả BH11 không mang ngày đơn gốc |
| T5 | **Tạm tính**: lấy tháng gần nhất **trước** tháng bán có giá của **cùng cửa hàng**; không có thì tháng gần nhất **sau** | (b) lấy giá của cửa hàng khác cùng tháng | Giá vốn tính theo điểm tính giá của cửa hàng |
| T6 | **Đối chiếu sổ**: người dùng **gõ đầu số TK** (chi phí quà, chiết khấu), phần mềm nhớ ở máy; để trống thì không đối chiếu. Module chưa đọc được TK của lý do quà XTA1.4 / chiết khấu ở quy tắc hạch toán (Core chưa có action đọc cho module) — không viết số TK trong code | (b) xin Core mở action đọc quy tắc hạch toán theo lý do rồi tự điền | Không viết cứng số TK (CANON §1.4). Tiền giảm của báo cáo **gồm thuế**, sổ **chưa thuế**; tiền giảm khuyến mại hiện trừ thẳng doanh thu (chưa ghi TK chiết khấu) → chỉ tham khảo |
| T7 | **Doanh thu đơn có áp** = tiền khách phải trả **cả chứng từ** (gồm thuế, có cả dòng không thuộc chương trình). Một đơn áp hai chương trình → đếm ở cả hai dòng, dòng tổng không đếm trùng | (b) chỉ tiền các dòng hàng thuộc chương trình | Đơn giản, khớp số trên bill; dòng tổng vẫn đúng |
| T8 | Dòng 0đ / quà **không mang mã chương trình** (quà thêm tay, đơn cũ) gộp một dòng **"Quà không gắn chương trình"** (loại khuyến mại) | (b) bỏ, không tính | Vẫn là hàng tặng đã xuất kho |
| T9 | **Đơn trả cả đơn** (lượt khuyến mại đã trả, như BH18): không tính số đơn / doanh thu / tiền giảm. Trả **một phần**: vẫn tính đủ tiền giảm của đơn; quà trả lại trừ theo T4 | (b) trừ tiền giảm theo tỉ lệ hàng trả | Như báo cáo BH18 hiện nay (lượt chỉ trả khi trả cả đơn) |

## 6. Mặc định đã áp (rà khi nghiệm thu)

| Mã | Mặc định | Lý do |
|---|---|---|
| D1 | Kỳ theo **ngày bán** (đơn máy bán), **ngày phiếu** (BH10), **ngày dùng mã** (voucher), **ngày trả** (phiếu trả) | Như BH18, BH23 |
| D2 | Chỉ đơn máy bán **hoàn tất** và phiếu BH10 / BH11 **đã duyệt** | Đơn chờ thanh toán / huỷ chưa phát sinh chi phí |
| D3 | Tiền giảm lấy ở bảng lượt dùng (`promo_uses`, gồm thuế) — cùng số với BH18 | Một nguồn số |
| D4 | Phân quyền chi nhánh: người có vai trò theo chi nhánh chỉ thấy cửa hàng trong phạm vi | Như BH23 (NT-BH-055) |
| D5 | Module phiếu bán chưa bật / thiếu quyền đọc → chưa gồm BH10, ghi chú dưới bảng | Như BH23 |

## 7. Kết quả chạy (29/11/2026, máy local)

| Lệnh / thử | Kết quả |
|---|---|
| `modules/pos` `npx vitest run` | 221/221 (thêm `chi-phi-km.test.ts` 17 ca, `quyet-toan-qua.test.ts` 7 ca) |
| `apps/api` `npx vitest run` 068, 069, 034, 043 | 26/26 (068: 6/6, 069: 4/4) |
| `bash scripts/kiem-chuan.sh` | ĐẠT |
| `npx bizcity module check pos` | ĐẠT; `accounting-check pos`: SKIP (AC-6 cần máy chủ + khoá), không FAIL |
| `node scripts/moi-truong-dev.mjs --truoc-khi-day` (selfcheck so `origin/main`, như hook) | không thêm đỏ mới (còn R-FLOW-1 giữ chỗ, R-FLOW-5 đứng sau main — việc của dòng giữ chỗ / gộp) |
| `npm run typecheck` | 4 lỗi có sẵn trên main (TraChinhSachPage, nt-bh-054, nt-bh-057, xuat-dieu-chinh), không lỗi mới |

Thử bằng giao diện (docker local, kỳ 01/11–29/11, sau khi Tính giá vốn tháng 11 ở ACC49): báo cáo `docs123/docs/module-pos/101-KET-QUA-THU-068-069.md`. (đề xuất — tệp ở nhánh code)

| Ca | Phần mềm | Tính tay |
|---|---|---|
| KM-THU-QUA-CN02 (CN02) | 8 đơn · 5.265.000 · 5 quà · giá vốn 1.178.570 · 22,4 % | lượt còn tính 8, tổng tiền 8 đơn 5.265.000 (bảng lượt dùng); quà 10 nhận − 5 trả = 5 × 235.714 = 1.178.570 |
| Theo chứng từ KM-THU-QUA-CN02 / CN02 | mỗi đơn +1 quà 235.714; phiếu trả −1 (−235.714) kèm đơn gốc | đơn giá vốn tháng 11 mã 100021001 = 235.714,2857 |
| KPI | 34 đơn · 14.929.000 · chi phí 2.941.926 · giá vốn quà 1.895.712 | 1.895.712 + tiền giảm 620.500 + voucher 40.000 + đổi điểm 385.714 = 2.941.926 |
| So hai giai đoạn 01–24/11 ↔ 25–29/11, KM-THU-QUA-CN02 | đơn 1 → 7; chi phí 235.714 → 942.856 (+300 %) | — |
| Đối chiếu sổ (TK 632; 511, 5211) | 632 chưa phát sinh (giá vốn chưa ghi sổ), 51111 Có 41.636.119; báo cáo 2.131.426 / 810.500 — tham khảo | — |
| Tạm tính | chưa thử được trên giao diện (dữ liệu docker chỉ có tháng 11); đã khoá ở test máy chủ thật (`nt-bh-068`, `nt-bh-069`) | — |
