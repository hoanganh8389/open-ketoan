# NT-BH-120 · Chuyển quà sang bill Z sau bán ghi lại cờ sổ kho (lưu chứng từ bán của đơn máy bán)
<!-- [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-120: W-14 — chuyển Z sau bán gửi phiên bản mới của chứng từ bán để dòng sổ kho mang cờ không hoá đơn (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`); sổ kho (`inventory_movements.hoa_don`, tài liệu 53 / 54) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 12/12/2026 (W-14: "Lưu chứng từ bán từ nay") |
| Ngày tạo | 12/12/2026 |
| Trạng thái | **Chờ thử** — code + test xong trên máy local 12/12/2026 |
| Liên quan | NT-BH-019 bước 2 (nút "Chuyển sang bill Z"), [NT-BH-121](NT-BH-121-qua-z-chuong-trinh.md) (quà Z theo chương trình), migration lõi 0233 (cờ không hoá đơn theo `extra.zLines`) |
| Trụ cột / tiêu chí | Migration module pos `0025_orders_sale_doc.sql` (một cột, schema `mod_pos`, không chạm bảng Core — Võ Hoàng đóng dấu thay). Không quyền mới, không đổi bút toán tiền |

## 1. Hiện trạng

- "Chuyển sang bill Z" sau bán (`POST /api/v1/m/pos/orders/:id/lines/:lineId/move-to-z`) chỉ sửa bản chụp đơn + phát lại bản sao website; chứng từ bán không đổi.
- Từ 11/12 sổ kho ghi cờ hoá đơn theo dòng (`extra.zLines`, 0233) và từ 12/12 tồn Z dùng để kiểm xuất theo loại (TACHZ). Dòng chuyển sang Z sau bán vẫn mang cờ `co_hoa_don` → tồn có hoá đơn / tồn Z lệch.
- Đơn máy bán không lưu chứng từ đã gửi sổ (chỉ hàng chờ BH27 có `einvoice_holds.sale_doc`), nên không gửi lại được phiên bản mới.

## 2. Cách làm

Ví dụ: đơn `CN01BT10050` bán 1 Biomil tặng 1 bình nước (quà lên hoá đơn). Sau đó thu ngân bấm "Chuyển sang bill Z" cho bình nước.

1. **Lưu chứng từ**: đơn mới ghi chứng từ bán đã gửi sổ vào `mod_pos.orders.sale_doc` (migration module 0025).
2. **Chuyển Z**: lấy bản mới nhất — `einvoice_holds.sale_doc` nếu đơn nằm trong hàng chờ BH27, không thì `orders.sale_doc` — thêm `lineId` vào `extra.zLines`, tăng phiên bản, gửi sổ. Lõi đảo bút toán cũ rồi ghi lại: **số phát sinh không đổi** (dòng quà 0đ), dòng sổ kho của bình nước mang cờ **`khong_hoa_don`**. Lưu lại chứng từ mới (và `ledger_version` của hàng chờ nếu có). Lỗi sổ → huỷ cả lần chuyển.
3. **Đơn trước NT-BH-120** (`sale_doc` trống): chỉ đổi bản chụp như cũ, trả `ledgerSynced: false` để máy bán nhắc báo kế toán (sổ kho dòng đó vẫn có hoá đơn).
4. Chặn như cũ: dòng có tiền (409), đơn chưa hoàn tất / đã huỷ, dòng không có (404). Gọi lại khi dòng đã ở bill Z → trả đơn như đã chuyển.

## 3. Kiểm thử nghiệm thu

Test tích hợp `apps/api/test/nt-bh-120-qua-z-may-chu.test.ts`, qua 12/12:

| Ca | Nội dung | Kết quả |
|---|---|---|
| §3 | Đơn mới lưu `sale_doc` phiên bản 1 đúng `docKey` | Qua |
| §4 | Chuyển quà 0đ sang Z → `sale_doc` phiên bản 2 có `extra.zLines = [l2]`; sổ kho dòng quà `co_hoa_don` → `khong_hoa_don`; số phát sinh theo tài khoản không đổi; `ledgerSynced: true` | Qua |
| §5 | Đơn không có `sale_doc` (trước NT-BH-120) → chỉ đổi bản chụp, `ledgerSynced: false`, sổ kho giữ nguyên | Qua |

Chạy lại kèm: NT-BH-019 (kiểm 4 chuyển Z, HOADONZ), NT-BH-110 (hàng chờ BH27), NT-BH-100, `tach-z-ban`; test module `modules/pos`.

Thử trên máy local: bán đơn có quà (chương trình không tích Z) → Đơn hàng → mở đơn → "Chuyển sang bill Z" ở dòng quà → KHO11 tồn Z của mã quà tăng phần xuất không hoá đơn.
