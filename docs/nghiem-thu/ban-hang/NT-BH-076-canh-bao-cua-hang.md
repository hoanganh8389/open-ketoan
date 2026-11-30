<!-- [2026-11-30 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: phiếu cảnh báo cửa hàng bất thường (đợt 4 của đề xuất 102, checklist dòng 51) (đóng góp) -->
# NT-BH-076 · Cảnh báo cửa hàng bất thường (đợt 4)

| | |
|---|---|
| Phân hệ | Bán hàng — màn mới **BH26 Cảnh báo cửa hàng** (module `pos`), khối ⑥ **Ngưỡng cảnh báo cửa hàng** ở BH17 Cài đặt bán hàng |
| Màn hình | open-ketoan: BH26 (menu **Bán hàng → Báo cáo → Bán hàng**), BH17. Máy bán: **không có** (CB5) |
| Mục được giao | Checklist 28/11 tab Banhang-CTKM **dòng 51** (báo cáo cảnh báo cửa hàng bất thường: doanh thu giảm, tồn âm, tồn cao, hàng chậm bán, chi phí phát sinh cao…) |
| Ngày tạo | 30/11/2026 |
| Trạng thái | **Chờ nghiệm thu — theo chốt 30/11/2026** (Hoàng: CB1–CB7 "chốt đợt 4"; chốt thêm 30/11: vượt tồn max đọc qua API Mua hàng trên màn, bỏ ô hoá đơn chưa gửi thuế, giữ mặc định ngưỡng — §5b). Các chỗ **"chọn tạm, chờ Hoàng chốt"** ở §5, phần **chờ chủ repo** ở §6 |
| Căn cứ | Đề xuất `docs123/docs/module-pos/102-DE-XUAT-BAO-CAO-KHACH-NHOM-KENH-CANH-BAO.md` §4, §7 (chốt 30/11 đợt 4); NT-BH-007 / 014 (ca, chênh lệch két); NT-BH-057 (đơn QR chưa nhận tiền); NT-BH-055 (phạm vi shop); NT-BH-068 (chi phí khuyến mại); MH08 lô / hạn dùng | (đề xuất — tệp ở nhánh code)

## 1. Vì sao cần

Các mảnh cảnh báo đang nằm rải rác: doanh thu theo cửa hàng ở BH16 / KQ01 không so kỳ; tồn âm, tồn cao, chậm bán, cận date ở Mua hàng theo mặt hàng (không gom theo cửa hàng); chi phí 641 / 642 theo chi nhánh ở KQ01 không có ngưỡng; đơn QR chờ tiền, ca chưa chốt, lệch két ở từng màn máy POS. Quản lý vùng không có **một bảng** "shop nào đáng lo, lo vì cái gì". Plugin cũ cũng không có.

## 2. Làm (chỉ trong module, không sửa Core)

| # | Việc | Chỗ |
|---|---|---|
| A1 | Màn **BH26 Cảnh báo cửa hàng** (`/app/pos/canh-bao`, quyền `pos:report`): lọc kỳ (mặc định **30 ngày gần nhất**, tối đa 92 ngày — CB7), cửa hàng, mức (đỏ / vàng), loại. **Mỗi cửa hàng một dòng, mỗi loại một ô** tô **đỏ / vàng / xanh**; cột cuối **Điểm rủi ro** = số ô đỏ × 2 + số ô vàng, xếp shop đáng lo lên đầu. Tính khi mở màn (không chạy nền) | `web/screens/CanhBaoPage.tsx`, action `pos.report.store-alerts` (`GET /reports/store-alerts`) | (đề xuất — tệp ở nhánh code)
| A2 | **Doanh thu giảm**: doanh thu thuần (bán − trả, gồm thuế; đơn máy bán hoàn tất + phiếu BH10 / BH11 đã duyệt) kỳ này so **cùng kỳ tháng trước**; giảm ≥ 15 % vàng, ≥ 30 % đỏ. Kỳ so = 0 → xanh, ghi "chưa có kỳ so". Chi tiết: **theo kênh** và **theo nhóm hàng** (kỳ này, kỳ so, % thay đổi) | `store-alerts.ts`, `domain/store-alerts.ts` | (đề xuất — tệp ở nhánh code)
| A3 | **Tồn âm**: mặt hàng có tồn < 0 ở bất kỳ kho nào của cửa hàng (sổ kho Core, `bizcity_read.stock_on_hand`) → đỏ. Chi tiết: mã, tên, kho, SL âm | như trên |
| A4 | **Tồn cao** (CB3, chốt 30/11 câu 1): mã **có tồn max** (MH16, ghi khi duyệt phiếu đăng ký MH17) xét **vượt max**: % vượt = (tồn − max) ÷ max, **> 0 %** vàng, **> 100 %** (tồn hơn gấp đôi max) đỏ — màn đọc tồn + max theo kho qua API Mua hàng có sẵn `GET /api/v1/purchase/stock-on-hand` (cùng bảng `stock_levels` với MH16 `GET /api/v1/stock/levels`), người thiếu quyền xem Tồn kho thấy "—" và ô chỉ xét số ngày. Mã **chưa có max**: mặt hàng có bán trong kỳ, **số ngày bán đủ** = tồn ÷ bán bình quân / ngày **> 60** vàng, **> 120** đỏ. Ô ghi "N mã · vượt max M". Chi tiết: bảng **Vượt tồn max** (mã, kho, tồn, max, vượt N, % vượt) + bảng mã chưa có max (tồn, đã bán, bán / ngày, đủ bán, giá trị theo **giá bán**) | `store-alerts.ts` (`highItems`), `CanhBaoPage.tsx` |
| A5 | **Chậm bán**: tồn > 0 mà **không bán** ≥ 30 ngày (vàng) / ≥ 60 ngày (đỏ) tính tới cuối kỳ (máy bán + BH10). Chi tiết: mã, tồn, ngày bán cuối (trống = chưa bán trong 60 ngày gần nhất), số ngày, giá trị theo giá bán | như trên |
| A6 | **Chi phí cao** (CB4): chi phí **641 + 642 có ghi chi nhánh** của cửa hàng (sổ cái, `ctx.ledger.query`, Nợ − Có trong kỳ) ÷ doanh thu thuần: ≥ 10 % vàng, ≥ 15 % đỏ; **HOẶC** tăng so cùng kỳ tháng trước ≥ 30 % vàng, ≥ 50 % đỏ (lấy mức nặng hơn). Màn ghi rõ **"chỉ tính chi phí có ghi chi nhánh"**. Chi tiết: **theo tài khoản** và **theo đối tượng** (nhà cung cấp / người nhận lớn nhất), kỳ này / kỳ so. Nối sang **BH24 Chi phí khuyến mại** | như trên |
| A7 | **Lô cận date**: lô còn tồn ở cửa hàng, hạn dùng còn ≤ 60 ngày vàng, ≤ 30 ngày (hoặc đã hết hạn) đỏ. Lấy từ **Tồn theo lô / hạn dùng** của Mua hàng (MH08, `GET /api/v1/purchase/lots`) ngay trên màn; người xem thiếu quyền xem lô / hạn dùng → ô "—" kèm lời nhắc. Chi tiết: mã, lô, HSD, còn (ngày), SL | `CanhBaoPage.tsx` |
| A8 | **Trả hàng nhiều**: tiền trả ÷ tiền bán (gồm thuế) ≥ 5 % vàng, ≥ 10 % đỏ. Chi tiết: từng phiếu trả (máy bán / BH11) — ngày, số, đơn gốc, tiền, lý do | `store-alerts.ts` |
| A9 | **Nhóm vận hành** (CB1): **Lệch két** — tổng chênh lệch tuyệt đối của các ca chốt trong kỳ có lệch vượt mức nhắc của Sổ ca (BH17 ①): có ca lệch vàng, tổng ≥ 500.000 đỏ; chi tiết từng ca. **Đơn QR chưa nhận tiền** (NT-BH-057): đơn máy bán còn chờ tiền QR tới cuối kỳ: ≥ 1 vàng, ≥ 3 đỏ. **Ca chưa chốt**: ca mở từ hôm trước chưa chốt → đỏ | như trên |
| A10 | **Ngưỡng** (CB2): khối ⑥ ở BH17 — **một bộ chung** + **sửa riêng từng cửa hàng** (ô để trống = theo chung). Khoá `bizcity.pos.alert_thresholds` (mảng `"<chỉ tiêu>=<số>"` chung, `"<cửa hàng>:<chỉ tiêu>=<số>"` riêng); ngưỡng 0 = tắt mức đó; ghi qua đường cấu hình chung (`settings:write`, có lịch sử). Ngưỡng đang dùng của từng cửa hàng hiện trong ô chú thích ở BH26 | `settings.registry.json`, `web/screens/CanhBaoCaiDat.tsx`, `CaiDatPage.tsx` | (đề xuất — tệp ở nhánh code)
| A11 | Người được gán vai trò theo **chi nhánh** chỉ thấy cửa hàng trong phạm vi (NT-BH-055). Không có `pos:report` → 403 | action |

**Không làm (đợt này):**
- **Máy bán** không có cảnh báo (CB5 chốt).
- Gửi Zalo / email hằng ngày, bảng tổng hợp đêm (CB6, CB7 — để sau).
- **Đẩy số đỏ vào "Việc cần làm"** (CB6): module **không có** cơ chế góp việc vào khung "Việc cần làm" — khung do trang Core `QuyTrinhBanHang.tsx` tự gọi từng nguồn (Core `/api/v1/ban-hang/viec-can-lam` + hai đường của module pos). Không sửa Core → §6.
- **Chứng từ chi phí lớn nhất** → §6. **Hoá đơn chưa gửi thuế**: bỏ khỏi đợt này (chốt 30/11 câu 2) — làm khi website đẩy trạng thái phát hành hoá đơn về.

## 3. Các bước nghiệm thu (thử trên máy local)

1. Ba cửa hàng CN01, CN02, CN03 (test: CN01 / CN02 / CN03 của đơn vị test). Kỳ xem: **30 ngày tới hôm nay** (D − 29 … D); kỳ so: cùng kỳ tháng trước.
2. **CN01**: kỳ so bán 1.000.000; kỳ này bán 600.000 (giảm 40 %) và có phiếu trả 60.000 (trả 10 %) → doanh thu thuần 540.000. Mã **AM076** tồn −2. Phiếu chi 64211 có ghi CN01 **90.000** trong kỳ, kỳ so 50.000. Một ca chốt lệch −300.000. Hai đơn QR còn chờ tiền.
3. **CN02**: kỳ so 1.000.000, kỳ này 900.000 (giảm 10 %). Mã **CHAM076** tồn 10, bán lần cuối D − 45. Mã **CAO076** tồn 100, kỳ này bán 30 (1 / ngày → đủ bán 100 ngày).
4. **CN03**: không phát sinh gì → không hiện dòng.
5. BH17 ⑥: chung giữ mặc định; riêng **CN02** đặt `revenue_drop_yellow = 5`.
6. Mở BH26, bấm từng ô xem chi tiết; đổi lọc mức "Chỉ đỏ".

## 4. Số liệu mong đợi (test `apps/api/test/nt-bh-076-canh-bao-cua-hang.test.ts`, `modules/pos/test/canh-bao-cua-hang.test.ts`) (đề xuất — tệp ở nhánh code)

| Ca | Kết quả |
|---|---|
| CN01 doanh thu giảm | kỳ này 540.000, kỳ so 1.000.000 → **−46 %**, **đỏ** |
| CN01 trả hàng | 60.000 ÷ 600.000 = **10 %**, **đỏ** |
| CN01 tồn âm | **1 mã** (AM076, −2), **đỏ** |
| CN01 chi phí | 90.000 ÷ 540.000 = **16,7 %** (đỏ theo tỉ lệ); tăng 80 % so 50.000 (đỏ) → **đỏ**; chi tiết TK 64211 90.000 |
| CN01 lệch két | 1 ca, **300.000** → **vàng** (dưới 500.000) |
| CN01 đơn QR chờ tiền | **2 đơn** → **vàng** (dưới 3) |
| CN02 doanh thu giảm | **−10 %**: ngưỡng chung (15 %) → xanh; ngưỡng riêng CN02 = 5 % → **vàng** |
| CN02 chậm bán | CHAM076: 45 ngày không bán → **vàng** (chưa tới 60) |
| CN02 tồn cao | CAO076: đủ bán **100 ngày** (> 60, ≤ 120) → **vàng** |
| Điểm rủi ro | CN01 = đỏ × 2 + vàng; CN01 xếp trên CN02 |
| Kỳ 93 ngày | 400, báo "tối đa 92 ngày" |
| Người thiếu `pos:report` | 403 |
| Ngưỡng sai (chữ, số âm, chỉ tiêu lạ) | bỏ qua dòng sai, dùng mặc định (domain test) |

## 5. Chọn tạm, chờ Hoàng chốt (rà khi nghiệm thu)

| Mã | Đã chọn | Phương án khác | Lý do |
|---|---|---|---|
| T1 | Doanh thu **gồm thuế** (như BH16, BH23); chi phí 641 / 642 lấy **Nợ − Có** chưa thuế | (b) doanh thu chưa thuế | Một số doanh thu cho mọi ô; % chi phí lệch ≈ thuế suất — tham khảo |
| T2 | Mỗi loại có **hai ngưỡng vàng / đỏ**; loại theo mặt hàng (tồn cao, chậm bán, cận date) ô lấy **mức nặng nhất** của các mã, số trong ô = số mã | (b) ngưỡng theo số mã | Dễ hiểu: có mã đỏ là ô đỏ |
| T3 | Tồn cao: chỉ xét mã **có bán trong kỳ** (mã không bán thuộc **chậm bán**); đỏ khi đủ bán > 120 ngày | (b) mã không bán cũng là tồn cao | Không đếm trùng một mã ở hai ô |
| T4 | Tồn xét **kho bán** của cửa hàng: bỏ kho quà KKM, kho hàng lỗi KTL đã khai ở BH17 | (b) mọi kho | Hàng lỗi / quà không "bán chậm" |
| T5 | Đơn QR chờ tiền: mọi đơn còn chờ **tới cuối kỳ** (kể cả lập trước kỳ) | (b) chỉ đơn lập trong kỳ | Là việc tồn đọng phải xử lý |
| T6 | Mặc định ngưỡng: doanh thu giảm 15 / 30 %; tồn âm đỏ từ 1 mã; tồn cao 60 / 120 ngày; chậm bán 30 / 60 ngày; cận date 60 / 30 ngày; chi phí 10 / 15 % hoặc tăng 30 / 50 %; trả hàng 5 / 10 %; lệch két có lệch / 500.000; QR chờ 1 / 3 đơn; ca chưa chốt đỏ từ 1 ca | — | Theo đề xuất 102 §4.2; phần đề xuất chưa ghi (mức đỏ) chọn tạm |

## 5b. Hoàng chốt 30/11/2026 (sau bản đầu)
<!-- [2026-11-30 04:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: ghi chốt 30/11 — vượt tồn max qua API Mua hàng, bỏ ô hoá đơn chưa gửi thuế, giữ mặc định ngưỡng (đóng góp) -->

| Câu | Chốt | Đã làm |
|---|---|---|
| 1. Tồn vượt max | Màn BH26 đọc tồn max qua API Mua hàng có sẵn trên trình duyệt (như ô lô cận date); thiếu quyền thấy "—"; báo "vượt max N" | A4: nguồn max = bảng `stock_levels` (MH16, ghi khi duyệt MH17), đọc kèm tồn theo kho qua `GET /api/v1/purchase/stock-on-hand`. Ngưỡng mới ở BH17: `over_max_pct_yellow` (mặc định 0 = mọi mã vượt), `over_max_pct_red` (mặc định 100 %) |
| 2. Hoá đơn chưa gửi thuế | Bỏ khỏi đợt này; làm khi website đẩy trạng thái về | Không có ô; ghi ở §6 |
| 2. Mặc định ngưỡng (T6) | Giữ: tồn cao đỏ > 120 / vàng > 60 ngày, lệch két đỏ ≥ 500.000, QR chờ tiền đỏ từ 3 đơn, cận date đỏ ≤ 30 ngày | Không đổi |

## 6. Chờ chủ repo / chờ nối (ghi phiếu, không sửa Core)

| Phần | Vì sao chưa làm | Cần gì |
|---|---|---|
| **Chứng từ chi phí lớn nhất** (CB4) | `ctx.ledger.query` chỉ gộp theo tài khoản / đối tượng / chi nhánh; khung nhìn `bizcity_read.ledger_lines` / `ledger_entries` chỉ có `branch_id` (không có mã chi nhánh, `bizcity_read.branches` không có id) → không lọc được theo cửa hàng | Mở `branch_code` ở khung nhìn sổ (ADR-0026) hoặc `groupBy: ['document']` cho `ledger.query`. Đợt này chi tiết theo **tài khoản + đối tượng** |
| **Hoá đơn chưa gửi thuế** | Bỏ khỏi đợt này (chốt 30/11): hoá đơn điện tử phát hành ở website (Viettel), open-ketoan chưa nhận trạng thái phát hành (module `hoa-don-dien-tu` chỉ có cài đặt) | Làm khi website đẩy trạng thái hoá đơn về |
| **Đẩy số đỏ vào "Việc cần làm"** (CB6) | Khung "Việc cần làm" do trang Core `apps/web/src/phan-he/ban-hang/quy-trinh/QuyTrinhBanHang.tsx` gọi từng nguồn; module không có cơ chế góp | Chủ repo thêm một dòng gọi `GET /api/v1/m/pos/reports/store-alerts?view=summary` (đếm cửa hàng có ô đỏ) như dòng `pos_qr` hiện có |

## 7. Kết quả chạy (30/11/2026, máy local)

| Lệnh / thử | Kết quả |
|---|---|
| `modules/pos` `npx vitest run` | 267/267 (thêm `canh-bao-cua-hang.test.ts` 14 ca) |
| `apps/api` `npx vitest run` 076, 068, 014 | 17/17 (076: 5/5 — đủ số ở §4) |
| `bash scripts/kiem-chuan.sh` | ĐẠT |
| `node scripts/moi-truong-dev.mjs --truoc-khi-day` (selfcheck so `origin/main`) | 0 đỏ mới do nhánh; còn R-FLOW-1 (dòng giữ chỗ CLAIMS — PR tài liệu riêng) |
| Typecheck tệp của nhánh (`modules/pos` api + web, `apps/api`) | không lỗi (web còn 1 lỗi có sẵn ở `PolicyForm.tsx`, không do nhánh) |

Thử bằng giao diện (docker local, kỳ mặc định 01–30/11, kỳ so 01–31/10): báo cáo `docs123/docs/module-pos/108-KET-QUA-THU-076.md`, ảnh `scratchpad/e2e-076`. (đề xuất — tệp ở nhánh code)

| Ca | Phần mềm | Tính tay |
|---|---|---|
| CN01 trả hàng | 37,6 % đỏ | trả 5.525.000 ÷ bán 14.678.000 = 37,6 % |
| CN01 lệch két | 6 ca · 6.553.000 đỏ | 6 ca "E2E dọn ca cũ" lệch 1.000.000 + 1.014.000 + 975.000 + 1.300.000 + 1.250.000 + 1.014.000 |
| CN02 lô cận date | 1 lô đỏ (L76-CAN, HSD 20/12/2026, còn 20 ngày) | còn 20 ≤ 30 ngày |
| CN02 tồn cao | 9 mã, đỏ (R1Q2 tồn 200, bán 3 trong 30 ngày → đủ bán 2.000 ngày) | 200 ÷ (3 ÷ 30) = 2.000 |
| Ngưỡng riêng CN02 tồn cao đỏ = 5.000 ngày | ô Tồn cao CN02 đỏ → vàng, điểm rủi ro 10 → 8 (cùng lúc chung trả hàng đỏ 40 %) | — |
| Kỳ 01/08 → 30/11 | báo "Khoảng ngày tối đa 92 ngày" | — |
| Vượt tồn max CN02 (chốt 30/11, máy đọc tồn + max của Mua hàng) | ô Tồn cao "9 mã · vượt max 3" đỏ; bảng Vượt tồn max: 160219002 tồn 100 / max 4 → vượt 96 (2.400 %), 100021001 179 / 20 → 159 (795 %), R1A 152 / 40 → 112 (280 %), đều đỏ; 6 mã chưa có max xét theo số ngày ("chưa có max") | (100 − 4) ÷ 4 = 2.400 % > 100 % |
