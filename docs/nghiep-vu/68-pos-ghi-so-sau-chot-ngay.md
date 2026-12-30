# 68 — Máy bán POS ghi sổ sau khi chốt ngày

> Nhánh `feat/erp-khung-viec` (local). Ngày 22/12/2026. Chủ dự án chốt: POS đổi sang ghi sổ sau khi chốt ngày, có cài đặt.

## 1. Vì sao

- Bán hàng là nghiệp vụ cửa hàng. Kế toán chỉ ghi sổ khi số liệu trong ngày đã đúng.
- Lỗi trong ngày (đơn mất mạng, hoá đơn chưa phát hành, ca chưa đóng) phải được xử lý trước, không để sinh bút toán rồi mới đảo.
- Mỗi đơn vẫn là một chứng từ trên sổ, nên truy vết đơn → bút toán không đổi.

## 2. Cài đặt (BH17 › ② Ghi sổ chứng từ bán)

| Ô | Giá trị | Mặc định |
|---|---|---|
| Máy bán POS ghi sổ | Sau khi chốt ngày / Ngay khi bán | Sau khi chốt ngày |
| Cửa hàng vẫn ghi ngay | tích từng cửa hàng (chạy thử dần) | trống |
| Lên sổ — Phiếu bán hàng / Phiếu trả hàng | Ghi ngay / Chờ duyệt (ACC14) | như cũ |

Khoá cài đặt: `bizcity.pos.posting_mode`, `bizcity.pos.posting_now_shops`.

Luật cố định, không có ô cài:
- **Đơn ghi nợ** và **thu nợ tại quầy** luôn ghi ngay, để công nợ 131 đúng khi khách quay lại trả.
- **Ngày đã chốt**: chứng từ đến muộn (đơn mất mạng gửi bù) ghi ngay.
- **Tồn bán hàng** luôn trừ ngay: máy bán, chốt ca, kiểm tồn và gợi ý điều chuyển BH28 đều trừ cả đơn đang chờ.
- **Huỷ khi còn chờ** chỉ đánh dấu huỷ, không phát sinh bút toán đảo.

## 3. Luồng

1. Máy bán lập chứng từ (bán, trả, QR, voucher điểm, ship thu hộ, chênh két). Chứng từ vào hàng chờ `mod_pos.cho_ghi_so` theo cửa hàng × ngày, trạng thái **Chờ chốt ngày**.
2. Màn **BH31 Chốt ngày** liệt kê các ngày chưa chốt, kèm số chứng từ chờ, lỗi, huỷ và doanh thu.
3. Chọn một ngày, xem kết quả kiểm:
   - **Chặn** (phải xử lý trước): còn ca chưa đóng; còn ngày trước chưa chốt.
   - **Cảnh báo** (vẫn chốt được, ghi vào biên bản): đơn mất mạng chờ duyệt; hoá đơn chưa phát hành; chứng từ lỗi lần chốt trước.
4. Bấm **Chốt ngày**: nộp sổ từng chứng từ theo thứ tự lập (đơn trước, trả sau).
   - Chứng từ lỗi được giữ lại kèm **người lập**, chịu trách nhiệm sửa, rồi chốt lại.
   - Chỉ khi Kernel trả **đã ghi** (`posted`) thì chứng từ mới là **Đã ghi sổ** (`da-ghi`). Kernel để chờ duyệt (mặc định, `pending`) thì chứng từ là **Đã chuyển kế toán, chờ ghi sổ** (`da-chuyen`): đã nằm ở ACC14, chưa có bút toán. Kernel trả `unchanged` thì POS hỏi lại trạng thái thật (`LEDGER.get`). `pending` / `unchanged` không bao giờ được hiểu là đã ghi (BL-30 §3, D-SDRT-7). <!-- [2026-12-24 05:05 PM Võ Hoàng] STORE-DAY-RT — bước 1 (D-SDRT-7): trạng thái "Đã chuyển kế toán, chờ ghi sổ", tách số đã ghi / chờ ghi, huỷ khi chứng từ chờ ở kế toán (đóng góp) -->
   - Chứng từ `da-chuyen` không chặn "ngày trước chưa chốt", không bị nộp lại khi chốt lại. Tồn máy bán vẫn trừ nó tới khi kế toán ghi sổ (có dòng sổ kho), rồi thôi trừ — không trừ hai lần. Huỷ bill khi chứng từ còn chờ ở kế toán: Kernel nhận huỷ, dòng hàng chờ thành **Huỷ**, tồn trả lại.
   - Biên bản chốt lưu ở `mod_pos.chot_ngay`: ai chốt, lúc nào, số chứng từ **đã ghi sổ** (`so_chung_tu`), số **chờ kế toán ghi** (`so_cho_ghi`), còn lỗi gì. Ngày còn chứng từ chờ kế toán có trạng thái **Chờ kế toán ghi sổ** (`cho-ghi-so`), không báo như đã ghi đủ.
5. Bàn làm việc hiện việc **Ngày bán chưa chốt** cho người có quyền chốt, trong phạm vi chi nhánh của họ.

## 4. Quyền

- `pos:close-day` — Chốt ngày cửa hàng. Mặc định cho owner, kế toán trưởng, kế toán; cấp thêm cho cửa hàng trưởng ở HT12.
- Xem bảng chốt dùng `pos:report`.
- Phạm vi chi nhánh theo phân công (`ctx.branchScope`).

## 5. Kỹ thuật

- Mọi chỗ POS nộp / huỷ chứng từ đi qua `soPos(ctx)` ở `modules/pos/api/ghi-so.ts`. **Không gọi thẳng `ctx.port(LEDGER).submit / cancel`.**
- Migration `modules/pos/migrations/0027_chot_ngay_ghi_so.sql` chỉ tạo bảng trong schema `mod_pos`, không chạm bảng sổ.
- Bài kiểm: `apps/api/test/pos-chot-ngay.test.ts`. Các phép thử POS cũ chạy chế độ "ngay" (đặt ở `test/helpers.ts`).

## 6. Chưa làm (đợt sau)

- Tự chốt theo giờ (ví dụ 23:30) khi không có lỗi chặn.
- Mở lại ngày đã chốt, qua phiếu điều chỉnh: không bỏ ghi sổ, theo quy tắc chung.
- Màn Kho và báo cáo kho đọc tồn từ sổ, nên trong ngày chưa chốt sẽ chưa trừ phần bán lẻ. Đã trừ: các màn của POS, nhiệm vụ kiểm kê và nút Lấy số tồn của biên bản kiểm kê (KHO02). <!-- [2026-12-23 02:23 PM kiennt] NT-KHO-020 (đóng góp) -->
