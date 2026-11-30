<!-- [2026-11-30 02:22 PM Võ Hoàng] NGHIEM-THU — NT-BH-074: hoàn điểm khi trả hàng không tính dòng phí ship của đơn giao (đóng góp) -->
# NT-BH-074 · Hoàn điểm khi trả hàng không tính dòng phí ship

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos` (phiếu trả máy bán, sự kiện `pos.return.recorded`), module `loyalty` (sổ điểm: dòng hoàn khi trả hàng) |
| Mục được giao | Làm nốt "còn lệch nhỏ đã biết" ở NT-BH-073 §7 câu 3 |
| Ngày tạo | 30/11/2026 |
| Trạng thái | **Chờ nghiệm thu** (Đã chốt — theo chốt 30/11/2026 câu 3 của NT-BH-073 (Võ Hoàng: LOẠI dòng phí ship khỏi khuyến mại / voucher / tích điểm). Phiếu này không có câu hỏi mới: chỉ áp cùng luật cho lúc hoàn điểm) |
| Căn cứ | NT-BH-073 §7 câu 3 (sổ điểm bỏ phí ship khi tích: `meta.shipFee`, `meta.earnBase`); NT-BH-020 bước 1 (hoàn điểm = điểm đã tích × tiền trả / tổng đơn, cộng dồn các phiếu trả, làm tròn xuống) |

## 1. Hiện trạng

- Đơn giao có dòng phí ship: sổ điểm đã tích trên **tiền hàng** (bỏ phí ship), ghi `earnBase` = tiền hàng (NT-BH-073).
- Khi khách trả hàng, module pos gửi `pos.return.recorded` chỉ kèm **tổng tiền trả** của phiếu. Module loyalty không biết trong đó có bao nhiêu là phí ship, nên tính tỉ lệ hoàn trên cả tiền phí ship:
  - Đơn SUA400 × 2 (648.000) + ship 30.000, tích 64 điểm. Trả **riêng dòng phí ship** 30.000 → hoàn 2 điểm (64 × 30.000 / 648.000). **Sai** — dòng phí ship không mang điểm.
  - Trả SUA400 × 1 + dòng phí ship (354.000) → hoàn 34 điểm. **Sai** — đúng là 32 (nửa số hàng).
  - Trả cả đơn (hàng + ship 678.000) → hoàn 64 (đúng, vì tỉ lệ bị chặn ở 100 %).

## 2. Cách làm

1. **Module pos — phiếu trả ghi kèm tiền dòng phí ship.** Đơn gốc là đơn giao có mã phí ship (`delivery.feeSku` trong bản chụp đơn, NT-BH-073): bản chụp phiếu trả (lưu `mod_pos.returns.snapshot`, gửi trong `pos.return.recorded`) thêm `shipFeeRefund` = tổng tiền trả (gồm thuế) của các dòng mang mã phí ship trong phiếu, làm tròn `roundMoney`. Không có dòng phí ship → không có trường này. **Tổng tiền trả `refundTotal`, chứng từ `sale_return`, bút toán, tiền hoàn cho khách không đổi.**
2. **Module loyalty — hoàn điểm trên tiền hàng.** Dòng tích của đơn có `earnBase` (đơn giao đã bỏ phí ship khi tích): tiền dùng để hoàn điểm = `refundTotal − shipFeeRefund` (không âm). Tỉ lệ hoàn và cộng dồn các phiếu trả như cũ (NT-BH-020), cộng dồn theo tiền hàng đã trả (ghi ở `meta.refundTotal` của dòng hoàn); dòng hoàn ghi thêm `meta.shipFeeRefund` khi có.
   - Phiếu trả chỉ có dòng phí ship → tiền hàng 0 → **không hoàn điểm, không ghi dòng hoàn**.
   - Dòng tích **không** có `earnBase` (đơn không giao, hoặc đơn tích trước NT-BH-073 — lúc đó phí ship đã được tính điểm) → như cũ, tính trên cả tổng tiền trả.
3. Không đổi màn hình, không thêm mã lỗi, không migration.

## 3. Các bước nghiệm thu (thử trên máy local)

Phiếu chỉ đổi máy chủ (module pos + loyalty), không đổi màn: bằng chứng là test API chạy trên CSDL test (Docker), không cần thử giao diện.

1. Chương trình điểm 1 điểm / 10.000đ. Khách KH có điểm. BH17 khai mã phí ship PHISHIP.
2. Máy bán CN01 bán đơn giao A: SUA400 × 2 + ship 30.000 = 678.000 cho khách KH → sổ điểm tích 64.
3. Trả riêng dòng phí ship của đơn A → phiếu trả 30.000; sổ điểm **không** có dòng hoàn.
4. Trả tiếp SUA400 × 1 của đơn A → hoàn 32; trả nốt SUA400 × 1 → hoàn 32 (tổng 64 = điểm đã tích).
5. Đơn giao B như A, trả cả đơn (2 hàng + ship, 678.000) → hoàn 64.
6. Đơn giao C như A, trả SUA400 × 1 + dòng phí ship (354.000) → hoàn 32.

## 4. Số liệu mong đợi (test)

Cửa hàng CN01. SUA400 Hộp 324.000 (R08). PHISHIP dịch vụ, R08. Chương trình 1 điểm / 10.000đ (TICH10K), hạng Thành viên × 1.

| Ca | Mong đợi | Test |
|---|---|---|
| Đơn giao A 648.000 + ship 30.000 | tích 64, `meta.earnBase = 648.000`, `meta.shipFee = 30.000` | `apps/api/test/nt-bh-074-hoan-diem-bo-phi-ship.test.ts` | (đề xuất — tệp ở nhánh code)
| A: trả riêng dòng phí ship | phiếu trả 30.000, snapshot `shipFeeRefund = 30.000`; **không** dòng hoàn điểm (trước sửa: hoàn 2) | như trên |
| A: trả SUA400 × 1, rồi SUA400 × 1 | hoàn 32, rồi 32 (cộng 64); snapshot không có `shipFeeRefund` | như trên |
| B: trả cả đơn 678.000 | hoàn 64, `meta.refundTotal = 648.000`, `meta.shipFeeRefund = 30.000` | như trên |
| C: trả SUA400 × 1 + ship (354.000) | hoàn 32 (trước sửa: 34) | như trên |
| Hàm `shipFeeRefundOf`: dòng phí ship + dòng hàng, dòng quà mang mã phí ship, đơn không giao | đúng tiền dòng phí ship (gồm thuế), bỏ dòng quà, không giao → không trường | `modules/pos/test/hoan-bo-phi-ship.test.ts` | (đề xuất — tệp ở nhánh code)
| Hàm `refundForPoints` + `planReverse`: đơn có `earnBase` / không có | trừ phí ship chỉ khi có `earnBase`; không âm | `modules/loyalty/test/hoan-diem-bo-phi-ship.test.ts` | (đề xuất — tệp ở nhánh code)

## 5. Kết quả chạy

Nhánh `feat/nt-bh-074-hoan-diem-bo-ship`, thử trên máy local (CSDL test Docker). Không đổi màn → không thử giao diện; bằng chứng là test API.

| Ca | Mong đợi | Phần mềm |
|---|---|---|
| A: tích | 64, `earnBase` 648.000, `shipFee` 30.000 | 64, đúng |
| A: trả riêng dòng phí ship | phiếu 30.000, `shipFeeRefund` 30.000, không dòng hoàn | đúng (trước sửa: hoàn 2) |
| A: trả SUA400 × 1 rồi × 1 | 32 + 32 | 32 + 32 |
| B: trả cả đơn 678.000 | 64, `meta.refundTotal` 648.000, `meta.shipFeeRefund` 30.000 | đúng |
| C: trả SUA400 × 1 + ship 354.000 | 32 | 32 (trước sửa: 34) |

- `apps/api/test/nt-bh-074-hoan-diem-bo-phi-ship.test.ts` 3/3 đạt; bỏ phần sửa ở loyalty thì 3/3 đỏ (−2, −34 điểm), đúng lệch đã nêu ở §1. (đề xuất — tệp ở nhánh code)
- `modules/pos/test/hoan-bo-phi-ship.test.ts` 2/2, `modules/loyalty/test/hoan-diem-bo-phi-ship.test.ts` 5/5; toàn bộ test module pos + loyalty đạt. (đề xuất — tệp ở nhánh code)
- Chạy lại test API NT-BH-073, NT-BH-020 (3 tệp), NT-BH-024, NT-BH-060: đạt.
