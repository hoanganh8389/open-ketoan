# NT-BH-111 · Tiền ship thu hộ trên máy bán (công tắc BH17)
<!-- [2026-12-11 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-111: tạo phiếu theo chốt 09/12 đợt 2 mục 4 + chốt 11/12 (docs123/ot-chuong/05-CHOT-11-12-HOA-DON-CHO-SHIP.md) (đóng góp) -->
<!-- [2026-12-11 02:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-111: hạch toán hai bước (thu theo lý do mặc định + phiếu kế toán Nợ 1311 / Có 33888), điền kết quả T1–T6 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`), BH17 Cài đặt POS; quy tắc hạch toán ACC41 |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 09/12/2026 (đợt 2 mục 4) và 11/12/2026 |
| Ngày tạo | 11/12/2026 |
| Trạng thái | **Đang làm** |
| Liên quan | [NT-BH-106](NT-BH-106-tinh-nang-may-ban.md) (khối công tắc BH17), [NT-BH-108](NT-BH-108-cong-no-may-ban.md) (phiếu thu tiền khách), [NT-BH-073](NT-BH-073-don-giao-may-ban.md) (phí ship là doanh thu — luồng TGS, giữ nguyên) |
| Trụ cột / tiêu chí | Một công tắc mới ở BH17, **mặc định tắt**. Một migration lõi thêm lý do hạch toán `POS-SHIP-THU-HO` (chỉ thêm khi đơn vị chưa có). Tiền ship không vào doanh thu, không vào hoá đơn, không vào tổng đơn tính khuyến mại / điểm |

## 1. Hiện trạng

- Phí ship chỉ có ở đơn giao (NT-BH-073): một dòng dịch vụ `PHISHIP`, là **doanh thu**, lên hoá đơn — đúng với TGS.
- Ớt Chuông đặt ship ngoài (app / shipper): tiền ship khách trả là **tiền giữ hộ** để trả bên ship, không phải doanh thu.

## 2. Cách làm

1. **Công tắc** BH17 khối ⑦ "Tiền ship thu hộ" (`bizcity.pos.feature_ship_collect`, mặc định tắt). Bootstrap trả `features.shipCollect`. Tắt mà đơn gửi tiền ship → máy chủ từ chối (`POS_SHIP_COLLECT_OFF` trong câu báo).
2. **Hai trường hợp ở quầy** — ô Tiền ship ở chân màn bán, kèm chọn **Khách trả ship / Shop trả ship**:

| Trường hợp | Ví dụ | Đơn gửi lên | Sổ |
|---|---|---|---|
| Khách trả ship | Đơn 300.000 + ship 30.000, khách đưa 330.000 | `shipCollect: { amount: 30000 }`; phần thu (tiền mặt / chia tiền) cộng cả 30.000 | Phiếu bán 300.000 như cũ (Nợ 131 / Có 511, 3331 · thu Nợ 111 / Có 131 300.000) + **phiếu thu tiền ship** `<mã đơn>-SH` Nợ 111 (hoặc 112 theo hình thức) / Có 1311 30.000 + **phiếu kế toán** `<mã đơn>-SHK` lý do `POS-SHIP-THU-HO` Nợ 1311 / **Có 33888** 30.000 → cộng lại Nợ 111 / Có 33888, 131 của khách về 0 |
| Shop trả ship (miễn ship) | Khách đưa 300.000, shop tự trả bên ship 30.000 | Không có `shipCollect` | Chỉ phiếu bán. Trả bên ship: kế toán lập phiếu chi phí bán hàng Nợ 6421 / Có 111 |

   - Trả tiền giữ hộ cho bên ship: kế toán lập phiếu chi thường, Nợ 33888 / Có 111.
   - Tiền ship phải thu đủ ngay (tiền mặt / chuyển khoản / thẻ): không ghi nợ, không trả bằng QR chờ tiền, không trả bằng voucher. Thiếu → từ chối.
   - Tiền ship không vào `total` của đơn → không lên hoá đơn, không tính khuyến mại, không tích điểm.
   - Vì sao hai phiếu: lõi lấy tài khoản đối ứng của phiếu thu tiền khách theo "phải thu" mặc định (131), không theo lý do — nên thu thẳng vào 33888 không được; phiếu kế toán chuyển ngay 1311 → 33888 (cùng mẫu voucher đổi điểm). Đối tượng hai phiếu: khách của đơn, không chọn khách thì `KHACH-LE`.
   - Các phiếu tiền ship nộp sau phiếu bán, trong cùng giao dịch; sổ từ chối (lý do chưa khai / thiếu tài khoản) thì **không chặn bán**: trạng thái từng phiếu ghi vào đơn (`shipCollect.docs[].status`, kèm câu lỗi), kế toán khai lý do ở ACC41.
   - Huỷ đơn → huỷ cả phiếu thu tiền ship. Trả hàng **không hoàn** tiền ship.
3. **Chốt ca**: tiền ship thu bằng tiền mặt cộng vào "Két phải có"; phiếu chốt ca có dòng **Tiền ship thu hộ** riêng (không cộng vào doanh thu ca).
4. **Lý do hạch toán** `POS-SHIP-THU-HO` "Tiền ship thu hộ (máy bán POS)", loại phiếu kế toán (journal), **Nợ 1311 / Có 33888** (đơn vị không có 33888 thì 3388). Migration lõi 0230 chỉ thêm cho đơn vị đã có đủ hai tài khoản; đơn vị mới lấy từ gói nền `vn-tt99-nen` (1.2.0); kế toán đổi ở ACC41.

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt: đơn có `shipCollect` bị từ chối; bootstrap `shipCollect: false` | ✅ 11/12 |
| T2 | Bật: đơn 300.000 + ship 30.000 tiền mặt → tổng đơn 300.000; 511 + 3331 = 300.000; 33888 = 30.000; 111 = 330.000; 131 = 0; hai phiếu `-SH` / `-SHK` đã ghi sổ | ✅ 11/12 |
| T3 | Chia tiền TM 10.000 + CK 320.000: ship lấy tiền mặt trước (10.000) rồi chuyển khoản (20.000) → 112 +320.000, 33888 −30.000 | ✅ 11/12 |
| T4 | Ship trả bằng QR / ghi nợ phần ship → từ chối `POS_SPLIT_MISMATCH` | ✅ 11/12 |
| T5 | Đơn QR chờ tiền (ship trả tiền mặt) bị huỷ → phiếu tiền ship đảo theo, 33888 về như trước | ✅ 11/12 |
| T6 | Chốt ca: két phải có cộng tiền ship tiền mặt; dòng Tiền ship thu hộ riêng (`shipCollected`); doanh thu ca không gồm ship | ✅ 11/12 |

## 4. Chờ chốt

- Hoàng thử trên máy local; OK thì mở PR (open-ketoan vào dev, open-pos nhánh ot-chuong).
- Chỉ Ớt Chuông bật công tắc; TGS giữ tắt.

Test: `apps/api/test/nt-bh-111-tien-ship-thu-ho.test.ts` 6/6 (thử trên máy local). Màn bán (ô Tiền ship, Khách trả / Shop trả) làm ở open-pos nhánh ot-chuong.
