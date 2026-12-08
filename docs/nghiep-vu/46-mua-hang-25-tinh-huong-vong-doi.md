<!-- [2026-12-07 11:00 PM Nguyễn Văn Thủy] VD — đối chiếu 25 tình huống mua hàng (motamuahang) với màn hình, chuỗi chứng từ HT18, kiểm thử (đóng góp) -->
# 46. Mua hàng — 25 tình huống đi qua vòng đời chứng từ

Mục đích: mỗi tình huống là một **chuỗi chứng từ có cha – con**. Mở **Sổ chứng từ (HT18) → Hành trình** là thấy cả chuỗi thụt lề.

## Chuẩn chung

- **Giá chuẩn = đơn giá trước VAT, trước chiết khấu.**
  - Chiết khấu là dòng / ô riêng, trừ sau.
  - Giá gồm thuế và giá sau chiết khấu chỉ là cột quy đổi.
  - Công nợ, hạn mức, chiết khấu thanh toán tính theo tiền thực trả (gồm thuế).
- **Một phiếu nhập – một hoá đơn gốc.** Hoá đơn là chứng từ con của phiếu nhập.
- **Đơn đặt có một chi nhánh nhận.**
- **Tài khoản Nợ / Có** gợi ý từ ACC41. Kế toán xem và sửa trên tab Hạch toán (từng dòng).

## Chuỗi chứng từ chuẩn (Hành trình HT18)

```
Hợp đồng mua
├─ Áp dụng   Chính sách mua / Bảng giá
├─ Áp dụng   Đơn đặt hàng
│  ├─ Lập từ   Ứng trước NCC
│  └─ Lập từ   Phiếu nhập mua
│     ├─ Đính vào        Hoá đơn NCC (MH22)
│     ├─ Thanh toán cho  Trả tiền NCC
│     ├─ Lập từ          Trả hàng / Đổi hàng NCC
│     ├─ Lập từ          Chi phí mua hàng (phân bổ)
│     └─ Lập từ          Thưởng / CK sau mua
└─ Áp dụng   Thưởng cuối kỳ (theo chính sách)
```

Mới làm 07/12/2026:

- **Trả tiền NCC** nối "Thanh toán cho" đúng phiếu được trừ nợ, kể cả khi chọn "trừ theo hạn sớm trước" (migration 0221, posting.ts). Trước đó phiếu trả tiền không chọn phiếu thì đứng riêng.
- **Nhận hàng tặng không hoá đơn (TH2)** có ô "Đi kèm phiếu nhập" → thụt dưới phiếu nhập.
- **Trả tiền NCC** có lại ở MH11 (thẻ riêng) và nút lập nhanh trên Bàn làm việc.

## Bảng đối chiếu 25 tình huống

Cột "Kiểm thử" là tên phép thử trong `apps/api/test/mua-hang-25-tinh-huong.test.ts`. Tệp chạy 2 lượt: không hợp đồng và có hợp đồng. Ngày 07/12/2026 đạt 72/72.

| TH | Yêu cầu | Màn hình | Chuỗi chứng từ | Kiểm thử | Cần kế toán xác nhận |
|---|---|---|---|---|---|
| 1 | CK thẳng 7%, hạn 10 ngày làm việc | MH04 chính sách → MH11 đơn đặt, phiếu nhập | HĐ → Đơn đặt → Phiếu nhập → Hoá đơn → Trả tiền | TH1 + "TH1 đi trọn chuỗi" | — |
| 2 | CK tiền trên tổng đơn; quà 5 thùng không hoá đơn | MH11 phiếu nhập + Nhận hàng tặng | Phiếu nhập → Nhận hàng tặng (Lập từ) | TH2 | Quà không hoá đơn ghi Có 711 theo giá trị hợp lý |
| 3 | Hạn mức nợ 600 triệu: gần hết cảnh báo, vượt chặn | MH01 / hợp đồng; MH05 | Đơn đặt bị chặn duyệt | TH3 | — |
| 4 | CK 7% + CK thanh toán 2% khi trả đúng hạn | MH11 Trả tiền NCC | Phiếu nhập → Trả tiền (Thanh toán cho) | TH4 | Nợ 331 / Có 515 |
| 5 | Ứng trước 100% theo đơn, nhận hàng tự đối trừ | MH11 Ứng trước | Đơn đặt → Ứng trước; Đơn đặt → Phiếu nhập | TH5 | — |
| 6, 7, 9, 10 | Phía bán | Bán hàng | — | phép thử công thức 24/24 | — |
| 8 | Thưởng doanh số tháng 3% | MH04 → MH06 | Chính sách → Thưởng (Áp dụng) | TH8 | Hàng đã bán giảm 632 hay 156 |
| 11 | Một hoá đơn trả 3 đợt, mỗi đợt có hạn | Phiếu nhập (lịch trả), MH05 | Phiếu nhập → nhiều Trả tiền | TH11 | — |
| 12, 13 | Hạn mức: còn đủ thì duyệt; vượt thì chặn hoặc duyệt ngoại lệ có lý do | Phiếu nhập, MH05 | Phiếu nhập (dấu duyệt ngoại lệ) | TH12, TH13 | — |
| 14 | KM người bán chia giá, KM NTD không chia | Phiếu nhập (dòng KM) | Phiếu nhập → lô hàng | TH14 + TH19: 1.200 + 120 + 240 = 1.560 nhập; chia giá trên 1.320 | — |
| 15, 16, 22 | Thưởng tháng / quý / năm / giai đoạn, không trùng; phân bổ theo mã | MH04 → MH06 | Chính sách → Thưởng | TH15, TH16, TH22 + TH25 | Tách CK thương mại / thưởng / hỗ trợ |
| 17 | Hạn mức theo nhãn, phân bổ chi nhánh, điều chuyển có vết | Hợp đồng / chính sách | Hợp đồng → phân bổ | TH17 | — |
| 18 | Hạn theo ngày làm việc trừ lễ; tuổi nợ 6 nhóm; cảnh báo nợ quá hạn | MH05 | — | TH18 | — |
| 19 | Lô / HSD, cảnh báo cận date | Phiếu nhập, MH08 | Phiếu nhập → Lô hàng (Dùng lô) | TH14 + TH19 | — |
| 20 | Quà NCC tặng, quà tự mua có / không VAT; xuất vượt tồn bị chặn | MH09 | Nhận hàng tặng → Xuất hàng tặng | TH20 | — |
| 21 | Cước 10 triệu phân bổ theo giá trị cho nhiều phiếu nhập | MH11 Mua dịch vụ "là chi phí mua hàng" | Phiếu nhập → Chi phí mua hàng | TH21 | — |
| 23 | Đổi cùng mã / khác mã; trả gắn phiếu gốc, không trả quá số nhận | MH11 Trả hàng, Đổi hàng | Phiếu nhập → Trả hàng / Đổi hàng | TH23 | — |
| 24 | Tổng hợp theo ngành / nhóm / mã / NCC / chi nhánh kèm công nợ | Báo cáo mua hàng | — | TH24 | — |
| 25 | CK bổ sung sau nhập giảm giá thực từng mã | MH11 Thưởng / CK sau mua | Phiếu nhập → Thưởng / CK | TH22 + TH25 | — |

Kiểm thêm ở `mua-hang-25-tinh-huong.test.ts` (phần "Sổ chứng từ HT18"):

- Mọi chứng từ mua (trừ huỷ) đều nằm trong sổ chứng từ và có trạng thái vòng đời.
- Lượt có hợp đồng: không chứng từ nào đứng riêng.
- Lượt không hợp đồng: phiếu nhập, trả hàng, đổi hàng, thưởng, chi phí và trả tiền theo phiếu đều có cha hoặc con.

Kiểm vai liên kết của Trả tiền NCC: `so-chung-tu-tra-tien-ncc.test.ts`.

## Còn lại (thứ tự ưu tiên)

1. **P0 — Hoá đơn đầu vào chưa xử lý** (MH22): hoá đơn tải từ cơ quan thuế chưa lập phiếu thì còn đứng riêng. Đây là việc cần làm, không phải lỗi. Bàn làm việc mua hàng đã đếm số này.
2. **P2 — Đã chốt theo tài liệu kế toán (07/12/2026):**

| Việc | Chốt | Phần mềm |
|---|---|---|
| CK thương mại / thưởng sau mua với hàng đã bán | Hàng còn tồn giảm 156, hàng đã bán giảm 632 (TT200 Điều 27) | Phiếu "Thưởng / CK sau mua" → **Loại khoản: Giảm giá hàng mua**. Ghi Nợ 331 / Có 156. Tính giá vốn bình quân tháng tự chia: phần đã bán trong tháng giảm giá vốn hàng bán; hàng đã bán hết từ trước thì vào 632 ở phiếu giá vốn (chênh lệch). NCC hỗ trợ cước gắn phiếu nhập cũng dùng loại này. |
| Hỗ trợ trưng bày / marketing | Có làm dịch vụ, xuất hoá đơn cho NCC → doanh thu 5113 (hoặc 711); hỗ trợ thuần tiền, không hoá đơn → 711 | Không xuất hoá đơn: phiếu "Thưởng / CK sau mua" → **Loại khoản: Hỗ trợ không gắn hàng**. Ghi Nợ 331 / Có 711, không cần phiếu nhập. Có xuất hoá đơn: lập ở Bán hàng (bán dịch vụ cho NCC). |
| Vật tư, CCDC (152 / 153) | 152: tiêu hao một lần, bao bì; 153: dùng nhiều lần, dưới 30 triệu; dùng ngay không qua kho → 242 (nhỏ thì thẳng 641 / 642) | Đã có ở mục đích mua: MUA-VT (152), MUA-CCDC-KHO (153), MUA-CCDC dùng ngay (242), MUA-DV-BH / QL (641 / 642). Loại hàng VẬT-TƯ, CCDC, TRƯNG-BÀY trỏ sẵn. |

Kiểm: `so-chung-tu-tra-tien-ncc.test.ts` — "hỗ trợ NCC không gắn hàng → Nợ 331 / Có 711".
