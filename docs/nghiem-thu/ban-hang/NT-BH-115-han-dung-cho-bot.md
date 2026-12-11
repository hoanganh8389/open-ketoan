# NT-BH-115 · Hạn dùng cho bot (theo % thời hạn còn lại + danh sách lô)
<!-- [2026-12-11 01:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-115: phiếu theo chốt C4 rà soát bot 09/12 (docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md §3) (đóng góp) -->
<!-- [2026-12-11 02:12 PM Võ Hoàng] NGHIEM-THU — NT-BH-115: ô % đẩy bán ở BH17 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — API bot (module `pos`); lõi: view đọc tồn theo lô |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt C4 ngày 09/12/2026 |
| Ngày tạo | 11/12/2026 |
| Trạng thái | **Đang làm** (chưa đẩy, chờ gộp PR giữ chỗ) |
| Liên quan | [NT-BH-109](NT-BH-109-don-online.md) |
| Trụ cột / tiêu chí | Sau công tắc đơn online. Migration lõi `0231_doc_ton_theo_lo.sql`: view `bizcity_read.lot_on_hand` (security_invoker, chặn ghi). Một cài đặt mới `bizcity.pos.expiry_push_pct` (1–99, mặc định 30). Hai action đọc (quyền `pos:online`). Không thêm quyền |

## 1. Hiện trạng

Bot không biết hạn dùng nên không tư vấn được "hàng còn hạn bao lâu" hay "lô nào cần đẩy bán".

## 2. Cách làm (chốt C4: làm cả hai)

1. **Tóm tắt** `GET /api/v1/m/pos/online/bot/expiry?branch=CH01&skus=A,B` (bỏ `skus` → mọi mã có lô, tối đa 500). Mỗi mã: tổng tồn, số lượng **còn tốt / cần đẩy / hết hạn / không hạn**, hạn gần nhất, số ngày còn lại. Mã lạ → `problems` `POS_UNKNOWN_SKU`.
2. **Danh sách lô** `GET /online/bot/expiry/:sku?branch=`: từng lô (số lô, hạn, số lượng, % còn lại, trạng thái).
3. **Luật**: % còn lại = ngày còn lại ÷ thời hạn sử dụng của mặt hàng (danh mục: ngày / tháng = 30 ngày / năm = 365 ngày). Dưới `expiry_push_pct` % → **cần đẩy**; quá hạn → **hết hạn**; lô không có hạn → **không hạn**; mặt hàng chưa khai thời hạn → **chưa rõ** (chỉ báo số ngày còn lại).
4. Tồn lô chỉ lấy kho bán của chi nhánh (cùng luật tồn bán của bot).

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt → 403; thiếu `branch` → 400 | ✅ 11/12 |
| T2 | Nhập 3 lô có hạn khác nhau (thời hạn 4 ngày và 12 tháng): tóm tắt đúng số còn tốt / cần đẩy / hết hạn, hạn gần nhất; mã lạ vào `problems` | ✅ 11/12 |
| T3 | Danh sách lô sắp theo hạn; đổi `expiry_push_pct` lên 60 → lô đổi sang cần đẩy | ✅ 11/12 |

Test `apps/api/test/nt-bh-115-han-dung-cho-bot.test.ts` 3/3; `modules/pos/test/nt-bh-115-han-dung.test.ts` 4/4 (thử trên máy local).

## 4. Chờ chốt / còn lại

- Ô **"% thời hạn còn lại để đẩy bán"** ở BH17 khối ⑦, ngay dưới công tắc Đơn online (Hoàng chốt 11/12).
