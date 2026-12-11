# NT-BH-110 · Hoá đơn POS chờ kế toán phát hành (công tắc BH17)
<!-- [2026-12-11 10:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-110: tạo phiếu theo chốt 08/12 mục 3 + chốt 11/12 (docs123/ot-chuong/05-CHOT-11-12-HOA-DON-CHO-SHIP.md) (đóng góp) -->
<!-- [2026-12-11 06:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: Hoàng chốt 3 câu sửa đơn (tăng tổng có thu thêm, sửa tự do, khoá đổi hàng / QR chờ tiền); cách làm + kết quả T1–T6 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`), BH17 Cài đặt POS, màn mới **BH27 Hoá đơn chờ phát hành**; website (plugin hoá đơn Viettel qua cầu nối) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 08/12/2026 (mục 3) và 11/12/2026 |
| Ngày tạo | 11/12/2026 |
| Trạng thái | **Đang làm** |
| Liên quan | [NT-BH-010](NT-BH-010-pos-hoa-don-dien-tu.md) (máy bán phát hành tại quầy — luồng TGS, giữ nguyên), [NT-BH-106](NT-BH-106-tinh-nang-may-ban.md) (khối công tắc BH17), [NT-BH-111](NT-BH-111-tien-ship-thu-ho.md) |
| Trụ cột / tiêu chí | Một công tắc mới ở BH17, **mặc định tắt** (TGS giữ luật "hoá đơn phát hành ngay tại quầy" và "POS không nợ, không dư" — hai luật này là của TGS, Ớt Chuông bật công tắc). Một migration module (`mod_pos.einvoice_holds`, 0023). Sửa đơn = gửi lại chứng từ bán phiên bản mới (lõi đảo + ghi lại). Một sự kiện mới `pos.einvoice.requested` sang website. Hai quyền mới `pos:einvoice-issue` (chủ đơn vị, kế toán trưởng, kế toán) và `pos:einvoice-result` (khoá website, phạm vi `documents:write`) |

## 1. Hiện trạng

- Máy bán phát hành hoá đơn ngay sau khi thu tiền (plugin hoá đơn Viettel ở website, NT-BH-010).
- Ớt Chuông muốn kế toán xem lại, sửa sai rồi mới phát hành — **trong ngày bán** (ND254 Điều 9: lập hoá đơn lúc giao hàng; đã báo rủi ro).

## 2. Cách làm

1. **Công tắc** BH17 khối ⑦ "Hoá đơn POS chờ kế toán phát hành" (`bizcity.pos.feature_invoice_hold`, mặc định tắt). Bootstrap trả `features.invoiceHold`.
2. **Máy bán khi bật**: thu tiền, in bill như thường nhưng **không gọi phát hành**, bill không in mã tra cứu. Máy chủ ghi đơn vào hàng chờ (`mod_pos.einvoice_holds`, trạng thái **Chờ phát hành**). Mọi đơn đều chờ; khách không cho thông tin thì người mua "Người mua không lấy hoá đơn".
3. **Màn BH27 "Hoá đơn chờ phát hành"** (open-ketoan, menu Bán hàng): lọc ngày bán (mặc định hôm nay), cửa hàng, trạng thái (Chờ phát hành · Đang phát hành · Đã phát hành · Lỗi). Mỗi dòng: mã đơn, giờ, cửa hàng, khách, tổng tiền.
4. **Sửa đơn trước khi phát hành** (ngay trên màn: Xem → Sửa, chỉ đơn Chờ phát hành / Lỗi). **Sửa tự do** (Hoàng chốt 11/12 — Ớt Chuông coi đơn chờ là "đơn nháp về kế toán"): số lượng, đơn giá, **đổi mặt hàng**, thêm / bỏ dòng, **dòng quà, dòng bill Z**; người mua trên hoá đơn; bắt **lý do sửa**.
   - **Sổ sửa theo**: máy chủ gửi lại chứng từ bán **phiên bản mới** cùng mã chứng từ — lõi đảo bút toán cũ, ghi lại theo số mới (doanh thu, thuế, kho). Dòng không đổi giữ nguyên dòng phiếu cũ (lô, chương trình); dòng đổi dựng lại theo danh mục (thuế suất mặt hàng, tỉ lệ ĐVT theo bảng giá cửa hàng; quà 0đ, kho quà nếu có).
   - Hàng chờ lưu bản chứng từ bán đã nộp (sổ không trả lại nội dung chứng từ) làm gốc để sửa.
   - Tổng giảm (ví dụ 2 × 300.000 → 2 × 270.000): phần chênh 60.000 ghi **phiếu chi trả lại khách** (Nợ 131 / Có 111 hoặc 112) ngày sửa, hình thức kế toán chọn.
   - **Tổng tăng được** (Hoàng chốt 11/12): bắt chọn hình thức **thu thêm** → phiếu thu Nợ 111 / 112 / Có 131 ngày sửa. Tăng số lượng phải còn tồn (chỉ kiểm phần tăng).
   - **Khoá**: đơn đổi hàng (gắn phiếu trả — chỉ phát hành); đơn QR còn chờ tiền (tiền về rồi mới sửa / phát hành); đơn đã / đang phát hành.
   - Khuyến mại, lượt / hạn mức chương trình, điểm tích giữ như lúc bán (sửa không tính lại).
   - Lưu nhật ký sửa (ai, lúc nào, lý do, trước → sau, phiếu chênh lệch); bản chụp đơn + dòng đơn ghi theo chứng từ mới, phát lại `pos.order.recorded` phiên bản mới để bản sao website ghi đè.
5. **Phát hành**: chọn một hoặc nhiều đơn → **Phát hành** → trạng thái Đang phát hành, open-ketoan gửi sự kiện `pos.einvoice.requested` (mã đơn, phiên bản, người mua) sang website; website phát hành bằng plugin hoá đơn Viettel từ bản sao đơn **đúng phiên bản**, rồi báo kết quả về (`POST /api/v1/m/pos/einvoice-holds/:orderId/result`): Đã phát hành (số hoá đơn) hoặc Lỗi (câu lỗi, bấm phát hành lại được).
6. **Cuối ngày chỉ cảnh báo**: còn đơn Chờ / Lỗi của ngày trước → dòng đỏ đầu màn BH27 (`meta.late`); chốt ca có `warnings: [{kind: einvoice_waiting, count}]` (không chặn). Không tự phát hành. *(Ô riêng ở BH26 chưa làm — bảng ma trận rủi ro, làm sau nếu cần.)*

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt: đơn không vào hàng chờ, bootstrap `invoiceHold: false`; màn BH27 báo công tắc đang tắt | ✅ 11/12 |
| T2 | Bật: bán 2 đơn → 2 dòng Chờ phát hành ở BH27; đơn mang `einvoiceHold.status = waiting` (máy bán bỏ phát hành) | ✅ 11/12 |
| T3 | Sửa 2 × 300.000 → 2 × 270.000 có lý do → chứng từ bán phiên bản 2 (doanh thu + thuế giảm 60.000); thiếu hình thức → từ chối; phiếu chi trả khách 60.000 (111 −60.000, 131 không đổi); nhật ký sửa | ✅ 11/12 |
| T4 | Sửa tự do: giữ dòng cũ + thêm hàng khác + dòng quà → tổng tăng 100.000, thu thêm chuyển khoản (112 +100.000, 131 không đổi) | ✅ 11/12 |
| T5 | Phát hành → Đang phát hành, sự kiện `pos.einvoice.requested` mang phiên bản bản sao (2); báo sai phiên bản → từ chối; báo lỗi → Lỗi, phát hành lại được; báo thành công → Đã phát hành + số HĐ; đơn đã phát hành không sửa; khoá không có `documents:write` không báo được | ✅ 11/12 |
| T6 | Đơn QR chờ tiền không sửa được; chốt ca cảnh báo số đơn còn chờ phát hành (không chặn) | ✅ 11/12 |

## 4. Chờ chốt

- Đã chốt 11/12 các điểm §2 mục 4. Test `apps/api/test/nt-bh-110-hoa-don-cho-phat-hanh.test.ts` 6/6 (thử trên máy local).
- Còn phía website: tgs_pos nhận `pos.einvoice.requested` (cầu nối đã chuyển `pos.*` cho tgs_pos), phát hành bằng plugin hoá đơn Viettel từ bản sao đúng phiên bản, gọi `POST /api/v1/m/pos/einvoice-holds/:orderId/result`; máy bán (ot-chuong) bỏ phát hành khi `features.invoiceHold`.
- Ớt Chuông phải tắt tự phát hành ở plugin hoá đơn Viettel (nếu đang bật) để không phát hành trùng.
