# NT-BH-108 · Bán ghi nợ và thu nợ khách ngay trên máy bán (Ớt Chuông)
<!-- [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: tạo phiếu theo chốt 09/12 đợt 2 mục 8 (docs123/ot-chuong/03-CHOT-09-12-DOT-2.md), code local chờ thử (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`), BH17 Cài đặt POS; sổ 131 theo khách |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 09/12/2026 (đợt 2 mục 8) |
| Ngày tạo | 10/12/2026 |
| Trạng thái | **Chờ chốt** — code + test xong trên máy local 10/12/2026; chờ Hoàng thử |
| Liên quan | [NT-BH-057](NT-BH-057-don-qr-chua-nhan-tien.md) (đơn QR chưa thu để 131 mở), [NT-BH-106](NT-BH-106-tinh-nang-may-ban.md) (công tắc tính năng BH17) |
| Trụ cột / tiêu chí | Một công tắc mới ở BH17, **mặc định tắt** (TGS giữ luật "máy bán không nợ, không dư"; Ớt Chuông bật). Một migration module (`mod_pos.debt_collections`). Không đổi lõi. Phần nợ để 131 mở theo khách như đơn QR chưa thu; thu nợ = phiếu thu tiền khách (`customer_payment`) đối trừ đơn |

## 1. Hiện trạng

- Hộp tiền mặt chặn xác nhận khi khách đưa thiếu ("Còn thiếu …").
- Máy bán không có chỗ xem khách đang nợ bao nhiêu, không thu nợ được — khách quen trả sau phải nhờ kế toán.

## 2. Cách làm

Ví dụ: chị Lan mua 500.000đ, đưa 115.000đ, hẹn tuần sau trả.

1. **Công tắc** BH17 "Bán ghi nợ tại máy bán" (`bizcity.pos.feature_sell_on_credit`, mặc định tắt). Tắt → máy chủ từ chối mọi đơn có phần nợ (`POS_DEBT_OFF`).
2. **Ghi nợ khi bán** (hộp tiền mặt): thiếu tiền → nút **Ghi nợ phần còn thiếu 385.000**. Khách đã gắn thì ghi nợ cho khách đó; khách lẻ phải nhập **tên + SĐT** ngay trong hộp (máy chủ tìm / tạo khách theo SĐT). Đơn gửi `payment: { mode: 'cash', cashGiven: 115000, debt: 385000 }`.
   - Máy chủ kiểm: tiền đưa + nợ = phải trả (`POS_DEBT_MISMATCH`), có khách (`POS_DEBT_NEED_CUSTOMER`), không ghi nợ khi đổi hàng; hộp chia tiền cũng nhận `debt`.
   - Không cho ghi nợ ở: đơn giao hàng, đổi hàng, chế độ dự phòng (mất mạng).
   - Đơn vẫn "Hoàn tất"; phần thu ghi hình thức tiền mặt 115.000, phần nợ để 131 mở theo khách. Bill in "Còn nợ 385.000", không in tiền thối.
3. **Xem nợ**: gắn khách vào hoá đơn → chân màn bán hiện chip **Đang nợ 385.000 · Thu nợ** (số dư 131 của khách trên sổ — kế toán thu ở chỗ khác cũng trừ). `GET /api/v1/m/pos/customers/:id/debt` trả số dư + các đơn máy bán còn nợ.
4. **Thu nợ tại quầy**: bấm chip → hộp Thu nợ: số tiền (≤ số đang nợ), hình thức tiền mặt / chuyển khoản / thẻ. `POST /api/v1/m/pos/customers/:id/debt/collect` lập một phiếu thu tiền khách đối trừ đơn còn nợ, **cũ trước**; `collectionId` do máy sinh — gửi lại không ghi hai lần (khách không còn nợ → từ chối CONFLICT; thu quá số nợ → `POS_PAYMENT_MISMATCH` kèm `expected` = số đang nợ).
5. **Chốt ca**: tách **Ghi nợ (n đơn)** và **Thu nợ** theo hình thức; thu nợ tiền mặt cộng vào "Két phải có". Phiếu chốt ca in cả hai.

## 3. Kiểm thử nghiệm thu

Test tích hợp `apps/api/test/nt-bh-108-cong-no-may-ban.test.ts` (5 ca) + test module `modules/pos/test/nt-bh-108-cong-no.test.ts`, qua 10/12:

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt: đơn có phần nợ bị từ chối `POS_DEBT_OFF`; bootstrap báo `sellOnCredit: false` | Qua |
| T2 | Bật công tắc: khách lẻ không tên + SĐT không ghi nợ được; tiền + nợ phải bằng số phải trả | Qua |
| T3 | Trả 200.000, nợ 460.000 → đơn hoàn tất, 111 = 200.000, 131 = 460.000; xem nợ của khách theo sổ | Qua |
| T4 | Nhiều hình thức + ghi nợ: tiền mặt 100.000 + nợ 230.000 | Qua |
| T5 | Thu nợ 500.000 tại quầy → một phiếu thu đối trừ đơn cũ trước; gửi lại không ghi hai lần; thu quá số nợ bị chặn | Qua |
| Chốt ca | Test module: Ghi nợ / Thu nợ tách riêng, thu nợ tiền mặt cộng vào két phải có | Qua |
| Máy bán | Hộp tiền mặt (3 ca: tắt công tắc, khách đã gắn, khách lẻ nhập tên + SĐT), bill "Còn nợ" | Qua (1133 test) |

Thử trên máy local: bật công tắc ở BH17 → bán thiếu tiền ghi nợ → gắn lại khách thấy chip Đang nợ → thu nợ → chốt ca.

## 4. Chờ chốt

- Hoàng thử trên máy local; OK thì mở PR (open-ketoan vào dev, open-pos nhánh ot-chuong).
- Chỉ Ớt Chuông bật công tắc; TGS giữ tắt.
