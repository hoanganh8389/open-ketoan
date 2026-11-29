<!-- [2026-11-29 11:48 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: phiếu báo cáo khách hàng tổng hợp + lọc nhóm / loại khách (đợt 1 của đề xuất 102, phần trong module pos) (đóng góp) -->
# NT-BH-071 · Báo cáo khách hàng tổng hợp + lọc nhóm / loại khách (đợt 1)

| | |
|---|---|
| Phân hệ | Bán hàng — BH23 Báo cáo khách hàng, BH22 Kênh bán hàng (thẻ Bán hàng theo kênh), thẻ Lịch sử mua trong hồ sơ khách (module `pos`); action đọc nhỏ ở `voucher`, `loyalty`, `phieu-ban` |
| Màn hình | open-ketoan: BH23 (thẻ **Theo khách**, thẻ mới **Khách × mặt hàng**, bảng **Từng lần mua**), BH22. Máy bán: **không đổi** (KH5) |
| Mục được giao | Checklist 28/11 tab Banhang-CTKM **dòng 48** (báo cáo khách chi tiết: sản phẩm / đơn giá / SL, voucher, tích điểm, đổi quà, địa điểm mua) và **phần module pos của dòng 45** (phân tích theo nhóm / loại khách) |
| Ngày tạo | 29/11/2026 |
| Trạng thái | **Chờ nghiệm thu — theo chốt 29/11/2026** (Hoàng: KH1–KH6, NK1–NK4 "chốt đợt 1 theo đề xuất, xem lại khi nghiệm thu"). Các chỗ **"chọn tạm, chờ Hoàng chốt"** ở §6 |
| Căn cứ | Đề xuất `docs123/docs/module-pos/102-DE-XUAT-BAO-CAO-KHACH-NHOM-KENH-CANH-BAO.md` §1, §2, §6 đợt 1, §7; NT-BH-034 (BH23 hiện có); NT-BH-031 (kênh); NT-BH-019 (bill Z); NT-BH-020 (quà / voucher đổi điểm); NT-BH-026 / 050 (voucher); NT-BH-055 (phạm vi shop) | (đề xuất — tệp ở nhánh code)

## 1. Vì sao cần

BH23 đã gộp đơn máy bán + phiếu BH10, voucher đã dùng, điểm, quà, cửa hàng (NT-BH-034) nhưng còn thiếu (đề xuất 102 §1.1 G1–G7):

- Quà gộp một cột — không tách quà khuyến mại / quà **đổi điểm** / hàng 0đ bill Z, nên không đối chiếu được với chi phí khuyến mại (NT-BH-068) và quyết toán quà (NT-BH-069).
- Voucher chỉ có mã **đã dùng**; không biết khách được phát bao nhiêu mã, còn giữ bao nhiêu, mã nào hết hạn chưa dùng. Voucher đổi điểm đã dùng chưa được tính.
- Không có số dư điểm cuối kỳ, hạng; không có khách mới / cũ, đơn trung bình, mua lần đầu, mua gần nhất, số ngày chưa mua (báo cáo cũ `tgs_rollup_analytics` có).
- "Địa điểm mua" chỉ là mã cửa hàng; không biết cửa hàng / kênh khách mua nhiều nhất.
- Muốn biết "khách nào mua mặt hàng X" phải bấm từng khách.
- Không lọc / cắt được theo **nhóm khách** (DM08) và **loại khách** (thành viên / vãng lai, hạng, cá nhân / doanh nghiệp, mới / cũ).

## 2. Làm (đợt 1 — chỉ trong module, không sửa Core)

| # | Việc | Chỗ |
|---|---|---|
| A1 | **Quà tách 3 loại** (KH1), mỗi loại SL + giá trị theo giá bán: **Quà khuyến mại** (dòng quà có chương trình `policyRef`), **Quà đổi điểm** (dòng quà `giftKey` `lp:…`), **Hàng 0đ khác** (dòng 0đ không chương trình: bill Z, hàng nội bộ). Cột "Quà (SL)", "Giá trị quà" tổng giữ nguyên. Phiếu BH10: dòng quà có chương trình = KM, còn lại = hàng 0đ | `modules/pos/api/domain/customer-report.ts` (`giftKindOf`), `customer-report.ts` |
| A2 | **Khách mới / cũ** (KH2): Mới = **lần mua đầu tiên của khách trên toàn hệ thống** (mọi cửa hàng, mọi kênh, đơn máy bán + phiếu BH10, không theo bộ lọc) rơi vào kỳ của dòng. Cột **Mới / Cũ**, **Mua lần đầu**, **Mua gần nhất** (lần mua cuối tới hết kỳ, toàn hệ thống), **Số ngày chưa mua** (tính tới cuối kỳ, kỳ chưa hết thì tới hôm nay), **Đơn trung bình** (= thực trả ÷ số đơn) | như trên; action đọc mới `phieu-ban.customer.first-last` |
| A3 | **Voucher 4 cột** (KH3): **Được phát** (số mã + mệnh giá, phát trong kỳ), **Đã dùng** (như cũ, thêm voucher đổi điểm), **Còn hạn chưa dùng** (tới cuối kỳ), **Hết hạn chưa dùng** (hạn rơi vào kỳ, chưa dùng). Gồm mã của module Voucher (gắn mã khách hoặc SĐT khách) và voucher đổi điểm (module Điểm thành viên). Lọc **"Còn voucher sắp hết hạn trong N ngày"** | action đọc mới `voucher.customer.codes`, `loyalty.customer.summary` |
| A4 | **Điểm**: thêm **Số dư điểm cuối kỳ** và **Hạng (cuối kỳ)** theo sổ điểm + bảng hạng chính sách mới nhất | `loyalty.customer.summary` |
| A5 | **Địa điểm** (KH4): **Cửa hàng đã mua** ghi **tên (mã)**; **Cửa hàng mua nhiều nhất** ("Tên (n đơn)"); **Kênh mua nhiều nhất** ("Tên kênh (n đơn)") — trong kỳ và bộ lọc đang xem | `customer-report.ts` |
| A6 | Tuỳ chọn **Gộp mọi cửa hàng** (một dòng mỗi khách × kỳ) bên cạnh cách cũ (khách × kỳ × cửa hàng) | `pos.report.customers` (`byBranch`) |
| A7 | Thẻ mới **Khách × mặt hàng** (KH6): mỗi dòng = khách × mặt hàng (× ĐVT) trong kỳ — SL, tiền hàng, giảm, thành tiền, **đơn giá bình quân** (thành tiền ÷ SL), **đơn giá thấp nhất / cao nhất** (thành tiền dòng ÷ SL dòng), **số lần mua**, mua gần nhất, cửa hàng. Lọc **mã hàng**, **nhóm hàng**, **tìm tên hàng**. Kỳ tối đa **92 ngày**. Xuất Excel | action mới `pos.report.customer-items`, `actions/report-customer-items.ts` | (đề xuất — tệp ở nhánh code)
| A8 | Bảng **Từng lần mua** (dưới BH23 và thẻ Lịch sử mua): thêm cột **tên cửa hàng**, **kênh**, **loại quà** (KM / Đổi điểm / Hàng 0đ) | `pos.report.customer-detail`, `web/screens/lich-su-mua.tsx` | (đề xuất — tệp ở nhánh code)
| N1 | **Lọc nhóm / loại khách** (NK1, NK3, NK4) ở BH23 (cả hai thẻ) và BH22: **Nhóm khách** (DM08, mã nhóm; "-" = chưa phân nhóm), **Thành viên / Vãng lai** (đơn có / không chọn khách), **Cá nhân / Doanh nghiệp** (ô Loại khách của hồ sơ; trống thì có MST = doanh nghiệp), **Mới / Cũ** (A2), **Hạng lúc mua** (đơn máy bán: hạng ghi trên đơn; phiếu BH10 / đơn không ghi hạng: hạng hiện tại). BH23 thêm **Tìm khách** (tên / SĐT / mã), **Số ngày chưa mua ≥ N**. Lọc là cắt từng lần mua rồi mới cộng (vd "Hạng Vàng" chỉ cộng các đơn lúc khách là Vàng) | `domain/customer-report.ts` (`purchaseMatches`), `actions/report-channels.ts`, `KenhBanPage.tsx` | (đề xuất — tệp ở nhánh code)
| L1 | Nút nối **"Giá vốn quà theo khách → Quyết toán quà (BH25, NT-BH-069)"** — BH23 chỉ có giá trị theo giá bán, giá vốn không làm lại ở đây | `KhachHangPage.tsx` |

**Không làm (đợt này):**
- Phần Core của dòng 45 — **đợt 3, cần chủ repo**: nhóm mặc định cho khách tạo từ máy bán / website + gán hàng loạt (NK2, danh mục đối tượng / cửa nạp Core), BH02 / BH04 thêm cách xem hạng / loại khách và ô lọc nhóm khách (`apps/api/src/modules/sales/**`, `apps/web/src/phan-he/**`), tên nhóm khách trong khung nhìn đọc (module chỉ có `group_code`; màn tra tên qua `GET /api/v1/partner-groups` nếu người xem có `catalog:read`).
- Báo cáo khách trên máy bán (KH5 chốt: chỉ ở open-ketoan). Máy bán giữ Danh sách khách + Tra cứu lịch sử.
- BH16 Tổng quan bán lẻ: lọc nhóm / loại khách để **đợt 2** (BH16 được làm lại thành bảng điều hành theo kênh, KB1).
- Khu vực / tỉnh của cửa hàng (KH4 b), địa chỉ giao hàng (KH4 c).
- Giá vốn quà theo khách — ở NT-BH-069 (BH25).

## 3. Các bước nghiệm thu (thử trên máy local)

1. Khách **Chị Lan** (SĐT 0909071071, nhóm DM08 `KLE`, không MST), CN01, ngày D:
   - Đơn 1 (Zalo): 2 lon sữa SUA071 × 300.000 + **quà KM** 1 hộp QKM071 (chương trình "Mua 2 tặng 1", giá bán quà 150.000) + **túi 0đ** TUI071Z (hàng nội bộ, giá bán 5.000) → bill Z.
   - Đơn 2 (Gần shop): đổi 50 điểm lấy **quà đổi điểm** 1 bình QDD071 (giá bán 90.000) + mua 1 lon SUA071.
2. Voucher của Chị Lan: phát 3 mã — 1 mã Tri ân 30.000 hạn **D + 30**, 1 mã Tri ân 30.000 hạn **D − 1** (đã quá hạn, phát hôm trước), 1 mã 50.000 hạn D + 30 đem dùng ở đơn 3 (CN02, 1 lon).
3. Khách **Anh Minh** (SĐT 0909071072, có MST, nhóm `KBUON`) mua ở CN01 **trước kỳ** (ngày D − 40), mua lại trong kỳ ở CN02.
4. Một đơn khách lẻ (không chọn khách) ở CN01.
5. BH23 kỳ D − 1 … D, Gộp mọi cửa hàng: đọc số của Chị Lan, Anh Minh, Khách lẻ (§4). Lọc Nhóm `KLE`, Vãng lai, Doanh nghiệp, Mới, Cũ, Hạng; Còn voucher sắp hết hạn 30 ngày.
6. Thẻ Khách × mặt hàng, lọc mã SUA071: Chị Lan 4 lon, 3 lần mua, đơn giá thấp nhất / cao nhất / bình quân.
7. BH22 thẻ Bán hàng theo kênh, lọc Vãng lai → chỉ đơn khách lẻ; Thành viên + Vãng lai cộng lại = không lọc.

## 4. Số liệu mong đợi (test `apps/api/test/nt-bh-071-bao-cao-khach-tong-hop.test.ts`, `modules/pos/test/bao-cao-khach-tong-hop.test.ts`) (đề xuất — tệp ở nhánh code)

| Ca | Kết quả |
|---|---|
| Chị Lan — quà (KH1) | Quà KM **1 — 150.000**; Quà đổi điểm **1 — 90.000**; Hàng 0đ **1 — 5.000**; Quà (SL) tổng **3 — 245.000** |
| Chị Lan — mới / cũ (KH2) | Lần mua đầu = D → **Mới**; Mua gần nhất = D; Số ngày chưa mua = 0 (kỳ tới hôm nay) |
| Chị Lan — voucher (KH3) | Được phát **3 — 110.000** (trong kỳ); Đã dùng **1 — 50.000**; Còn hạn chưa dùng **1 — 30.000**; Hết hạn chưa dùng **1 — 30.000** |
| Chị Lan — địa điểm (KH4) | Cửa hàng đã mua "Cửa hàng 071 Lê Lợi (CN01), Cửa hàng 071 Hà Đông (CN02)"; Mua nhiều nhất "Cửa hàng 071 Lê Lợi (2 đơn)"; Kênh nhiều nhất theo số đơn (hoà → kênh có thực trả lớn hơn) |
| Chị Lan — đơn trung bình | Thực trả ÷ số đơn (3 đơn) |
| Anh Minh | Lần mua đầu D − 40 → **Cũ** ở mọi cửa hàng; Cá nhân / DN = **Doanh nghiệp**; Số ngày chưa mua 0 |
| Khách lẻ | Loại **Vãng lai**; không có cột mới / cũ, hạng, voucher |
| Lọc Nhóm `KLE` | chỉ Chị Lan; Lọc Vãng lai → chỉ Khách lẻ; Lọc Doanh nghiệp → chỉ Anh Minh; Lọc Mới → Chị Lan; Lọc Cũ → Anh Minh |
| Lọc voucher sắp hết hạn 30 ngày | Chị Lan (mã còn hạn tới D + 30); 10 ngày → không ai |
| Khách × mặt hàng, mã SUA071 | Chị Lan: SL 4, 3 lần mua, đơn giá thấp nhất 250.000 (đơn có voucher 50.000), cao nhất 300.000; bình quân = thành tiền ÷ 4 |
| Khách × mặt hàng kỳ 93 ngày | 400, báo "tối đa 92 ngày" (`field: to`) |
| BH22 lọc Thành viên + Vãng lai | Cộng hai lần lọc = số không lọc (số đơn, doanh thu, khuyến mại, trả hàng) |
| Người không có `pos:report` | 403 ở `reports/customers`, `reports/customer-items` |
| Báo cáo cũ (NT-BH-034) | Số cũ không đổi khi không chọn lọc mới (test NT-BH-034 vẫn đạt) |

## 5. Mặc định đã áp (rà khi nghiệm thu)

| Mã | Mặc định | Lý do |
|---|---|---|
| D1 | Cột mức **khách** (mới / cũ, lần đầu, gần nhất, số ngày chưa mua, hạng, số dư điểm, 3 cột voucher phát / còn / hết, cửa hàng / kênh nhiều nhất) **không cộng** ở dòng tổng khi tách theo cửa hàng (một khách có nhiều dòng). Thẻ số: số khách mới / cũ đếm khách không trùng | Tránh cộng trùng |
| D2 | Voucher của khách tìm theo **mã khách** hoặc **SĐT khách** (hồ sơ khách / SĐT trên đơn). Mã không gắn khách (lô in sẵn) không vào dòng khách. Voucher không theo bộ lọc cửa hàng / kênh (là của khách, dùng được nhiều nơi) | Như đề xuất KH3 |
| D3 | Mệnh giá voucher giảm %: lấy **trần giảm**; không có trần thì chỉ đếm số mã, tiền = 0 | Không đoán giá trị mã % |
| D4 | Mua lần đầu / gần nhất tính trên **toàn hệ thống** cả với người chỉ xem được một số chi nhánh (chỉ lộ ngày, không lộ nơi mua) | KH2 (a): "lần mua đầu trên toàn hệ thống" |
| D5 | Hạng lúc mua: đơn máy bán lấy hạng ghi trên đơn; phiếu BH10 và đơn không ghi hạng (lúc đó chưa bật điểm) lấy **hạng hiện tại** | NK3 (a) |
| D6 | Khách × mặt hàng chỉ tính **dòng hàng có tiền** (quà xem ở thẻ Theo khách), chưa trừ hàng trả | Đơn giá thấp / cao chỉ có nghĩa với hàng bán |
| D7 | Lọc nhóm khách nhận mã nhóm (DM08), cách nhau dấu phẩy; danh sách gợi ý đọc `GET /api/v1/partner-groups` (cần `catalog:read`, không có thì gõ mã) | Module không đọc được bảng nhóm Core (đợt 3) |

## 6. Chọn tạm, chờ Hoàng chốt

| Mã | Chọn tạm | Phương án khác | Lý do chọn |
|---|---|---|---|
| T1 | **Mặc định vẫn tách theo cửa hàng** như NT-BH-034; tuỳ chọn "Gộp mọi cửa hàng" | (b) mặc định gộp — một dòng mỗi khách, hợp với cột mức khách | Giữ số người dùng đang quen, không đổi test 034 |
| T2 | Voucher "Được phát" và "Hết hạn chưa dùng" chỉ hiện cho khách **có mua trong kỳ** (báo cáo là báo cáo mua hàng) | (b) thêm khách chỉ được phát / giữ voucher mà không mua | Khách không mua cả kỳ xem ở BH21 Voucher; giữ báo cáo gọn |
| T3 | Dòng 0đ **không chương trình** (bill Z, hàng nội bộ, quà tặng tay nếu có) gom vào "Hàng 0đ khác"; quà có chương trình mà mã không gửi thuế (nằm ở bill Z) vẫn là **Quà KM** | (b) mọi dòng ở bill Z là "Hàng 0đ" | Quà KM quyết toán theo chương trình, không theo cách in bill |

## 7. Kết quả chạy
<!-- [2026-11-30 12:23 AM Võ Hoàng] NGHIEM-THU — NT-BH-071: kết quả chạy (đóng góp) -->

| Lệnh / thử | Kết quả (30/11/2026, máy local) |
|---|---|
| `apps/api` `npx vitest run test/nt-bh-071-bao-cao-khach-tong-hop.test.ts` | **6/6** — khoá đúng các số §4 (quà 150.000 / 90.000 / 5.000; voucher 3 — 110.000, đã dùng 1 — 50.000, còn hạn 1 — 30.000, hết hạn 1 — 30.000; Mới / Cũ; lọc; khách × mặt hàng 4 lon, 3 lần, 250.000 / 300.000 / 287.500; kỳ 93 ngày → 400; BH22 thành viên + vãng lai = không lọc; 403) |
| `apps/api` NT-BH-034, 031, 020 đổi điểm, 026, 050, 065, 067 | đạt; NT-BH-026 có một ca hỏng khi chạy chung lô, chạy riêng 10/10 — không liên quan (không đụng luồng bán) |
| `modules/pos` `npx vitest run` | 210/210 (thêm `test/bao-cao-khach-tong-hop.test.ts` 13 ca) | (đề xuất — tệp ở nhánh code)
| `modules/voucher`, `loyalty`, `phieu-ban` `npx vitest run` | 16/16, 35/35, 31/31 |
| `bash scripts/kiem-chuan.sh` | ĐẠT |
| `npm run typecheck` | chỉ các lỗi có sẵn (không ở tệp của phiếu này) |
| `node scripts/moi-truong-dev.mjs --truoc-khi-day` | selfcheck đỏ mới do nhánh: **0**; còn R-FLOW-1 (dòng giữ chỗ) và R-FLOW-5 (đứng sau main) — việc của bước giữ chỗ / đẩy |
| Thử giao diện (Docker local, bản gộp thử 068 + 070 + 071, Edge) | Số trên màn khớp số tính tay — xem `docs123/docs/module-pos/105-KET-QUA-THU-071.md` | (đề xuất — tệp ở nhánh code)

## 8. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 29/11/2026 | Tạo phiếu theo chốt đề xuất 102 §7 (KH1–KH6, NK1–NK4 theo phương án đề xuất), phạm vi đợt 1 trong module |
| 30/11/2026 | Code xong, test + thử giao diện; điền §7; chuyển **Chờ nghiệm thu** |
