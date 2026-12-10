# NT-BH-109 · Đơn online: cổng API cho bot + tab Đơn online trên máy bán (Ớt Chuông)
<!-- [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: tạo phiếu theo chốt 08/12 mục 2 + 09/12 đợt 2 mục 3; mở rộng đủ luồng bot theo chốt 10/12 (docs123/ot-chuong/04-CHOT-10-12-BOT-ONLINE.md), code local chờ thử (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`), tab ghim "Đơn online" trên máy bán; khoá API cho bot |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 08/12/2026 mục 2, 09/12/2026 đợt 2 mục 3, 10/12/2026 (Q1–Q9) |
| Ngày tạo | 10/12/2026 |
| Trạng thái | **Chờ chốt**. Máy chủ code và test xong trên máy local ngày 10/12/2026; chờ Hoàng thử. Định dạng API sẽ chỉnh khi bên làm bot trả lời |
| Liên quan | Tính năng đơn giao NT-BH-073 **bỏ ở máy bán** (chốt 10/12 Q1, cả Ớt Chuông và TGS) |
| Trụ cột / tiêu chí | Hai migration module (`0021`, `0022`). Quyền `pos:online`; phạm vi khoá API cùng tên (kèm `catalog:read` để tính CTKM, `voucher:use` để kiểm voucher, không phát hành). Không đổi lõi. Đơn online **không phải chứng từ**: chỉ ghi sổ khi nhân viên Hoàn tất (thanh toán đơn máy bán) |

## 1. Hiện trạng

- Đơn khách đặt qua Facebook / Zalo được nhân viên gõ lại tay, dễ sai hàng, sai SĐT; không lưu đoạn hội thoại làm căn cứ.
- Khách đặt rồi không nhận (bom hàng), khiếu nại, đổi địa chỉ: không có chỗ ghi lại, bot không biết shop đã làm gì.

## 2. Cách làm

Ví dụ: chị Hoa nhắn page đặt 2 hộp sữa 400g, giao về 5 Trần Phú.

### 2.0. Công tắc BH17

open-ketoan dùng một nhánh cho mọi đơn vị, nên đơn online nằm sau công tắc **BH17 khối ⑦ "Đơn online (bot / lập tay) chờ ở máy bán"** (`bizcity.pos.feature_online_orders`, mặc định tắt). Tắt: mọi cổng `pos.online.*` (màn shop + khoá bot) và đơn máy bán mang `onlineOrderId` bị từ chối `POS_ONLINE_OFF`; bootstrap báo `features.onlineOrders = false`, máy bán ẩn tab Đơn online.

### 2.1. Vòng đời đơn

| Trạng thái | Ai đổi | Bot sửa / huỷ | Ghi sổ |
|---|---|---|---|
| Mới | bot chốt / nhân viên lập tay | áp ngay | không |
| Đã xác nhận | nhân viên | áp ngay | không |
| Đang giao | nhân viên (đã đặt ship ngoài) | thành **yêu cầu** chờ nhân viên duyệt | không |
| Hoàn tất | nhân viên thanh toán đơn máy bán mang `onlineOrderId` | không; chỉ gửi khiếu nại | **có** (đơn máy bán) |
| Huỷ | khách huỷ / khách bom / shop huỷ | — | không |

- Khách huỷ trước khi giao: không tính bom. Đang giao mà khách không nhận: **khách bom** (Q3). Shop không được ghi "bom" cho đơn còn Mới.
- Duyệt yêu cầu huỷ lúc đang giao = khách bom; trước đó = khách huỷ.

### 2.2. Cổng API cho bot (`/api/v1/m/pos/online/bot/...`, khoá phạm vi `pos:online`)

Khoá bot **không bán được, không vào màn máy bán** (403). Lệnh ghi mang `eventId`: gửi lại cùng `eventId` trả `replayed: true`, không làm lại.

| Cổng | Việc |
|---|---|
| `GET shops` | danh sách shop (bot tự chọn shop theo bản đồ của bot — Q5) |
| `GET products?branch&q` | tìm hàng: giá bảng giá shop, tồn bán được |
| `GET catalog?branch&channel&skus` | hàng + giá + tồn + CTKM đang chạy |
| `POST quote` | tính thử đơn: giá, CTKM, quà, voucher (nếu gửi), thiếu tồn / sai mã — `estimate: true` |
| `POST vouchers/check` | kiểm voucher, không phát hành (Q9) |
| `GET customers/:phone` | khách có chưa, số đơn online, số lần bom |
| `POST orders` | chốt đơn kèm **hội thoại** (chữ + ảnh base64 / URL, ≤ 3 MB một tệp); `externalRef` gửi lại trả đơn cũ |
| `GET orders?phone`, `GET orders/:ref` | đơn theo SĐT / mã đơn / mã bot |
| `GET orders/:ref/actions` | các nút được bấm theo trạng thái |
| `POST orders/:ref/update` | sửa tên, SĐT, địa chỉ, ghi chú, hàng |
| `POST orders/:ref/cancel` | huỷ |
| `POST orders/:ref/complaints` | khiếu nại (sai hàng, thiếu, hỏng, trễ, thái độ, khác) kèm ảnh |
| `POST orders/:ref/notes`, `messages` | ghi chú, thêm tin nhắn |
| `POST orders/:ref/payment` | báo khách đã chuyển khoản (nhân viên đối chiếu lúc Hoàn tất, không tự ghi sổ — Q7) |
| `GET updates?since&limit` | việc phía shop từ mốc X (xác nhận, giao, hoàn tất, huỷ, báo hết hàng, duyệt yêu cầu, xử lý khiếu nại) — Q4; webhook ký sẽ thêm khi bên bot có URL |

### 2.3. Màn của shop (`/api/v1/m/pos/online-orders...`, quyền `pos:sell`)

- Danh sách theo trạng thái; mặc định "đang mở" (Mới / Đã xác nhận / Đang giao); lọc "cần xử lý" (có yêu cầu hoặc khiếu nại mở). Số trên tab = Mới + yêu cầu + khiếu nại mở.
- Chi tiết: hội thoại (xem ảnh), nhật ký, khiếu nại, yêu cầu, báo chuyển khoản, nhãn **"Đã bom n lần"**.
- Xác nhận / Giao đi / Huỷ (chọn loại + lý do) / sửa / báo bot (hết hàng, trễ, thông tin) / xử lý khiếu nại (xong phải ghi kết quả; trả / đổi hàng theo luồng trả hàng sẵn có — Q8) / duyệt yêu cầu.
- `GET online-orders/bom`: báo cáo khách bom theo SĐT (chỉ đếm huỷ loại "khách bom").
- Lập tay (nguồn `tay`) để thử khi bot chưa nối; bot không dùng nguồn `tay`.

## 3. Kiểm thử nghiệm thu

Test tích hợp `apps/api/test/nt-bh-109-don-online.test.ts` có 7 ca, chạy qua ngày 10/12:

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Bot đọc shop, tìm hàng, catalog, tính thử 5 hộp khi tồn 3 + mã lạ (báo `POS_STOCK_SHORT`, `POS_UNKNOWN_SKU` trong `problems`), khách mới. Khoá bot lập đơn bán / xem màn shop bị 403 | Qua |
| T2 | Bot chốt đơn kèm 3 tin (1 ảnh); gửi lại cùng mã bot không tạo đơn thứ hai; tab đếm 1; shop đọc lại hội thoại, tải ảnh; bot thêm tin | Qua |
| T3 | Shop ghi bom đơn Mới bị chặn. Khách huỷ trước giao: "khách huỷ", không bút toán, không tính bom; gửi lại eventId không làm lại | Qua |
| T4 | Đã xác nhận: bot sửa địa chỉ áp ngay. Đang giao: bot sửa + huỷ thành 2 yêu cầu, lọc "cần xử lý" thấy đơn; duyệt → "khách bom", đếm bom 1; duyệt lần hai 409 | Qua |
| T5 | Báo chuyển khoản; thanh toán đơn máy bán mang `onlineOrderId` → Hoàn tất, nối số phiếu, lúc này mới có bút toán. Hoàn tất lần hai / huỷ / bot sửa sau đó 409. Khiếu nại kèm ảnh; xong không kết quả bị chặn | Qua |
| T7 | BH17 tắt "Đơn online": khoá bot, màn shop, đơn máy bán mang `onlineOrderId` bị từ chối `POS_ONLINE_OFF`; bootstrap báo tắt; bật lại chạy tiếp | Qua |
| T6 | "Có gì mới từ mốc X": chỉ việc phía shop, có trang sau, hết thì rỗng; shop báo hết hàng; lập tay; bot dùng nguồn `tay` / SĐT sai bị chặn | Qua |

Đã chạy lại không lỗi: NT-BH-004, NT-BH-073, NT-BH-074, NT-BH-077, access, pos-installation, authz-manifest và test module `pos` (434).

Thử trên máy local:
1. Lập đơn tay trên tab Đơn online (hoặc lập khoá `pos:online` và gọi API bot).
2. Xác nhận → Giao đi → Hoàn tất (mở màn bán, thanh toán).
3. Lập đơn khác, Giao đi rồi Huỷ "khách bom"; lập lại cùng SĐT, kiểm tra nhãn "Đã bom".

## 4. Chờ chốt

- Hoàng thử trên máy local. OK thì mở PR: open-ketoan vào dev, open-pos vào nhánh ot-chuong.
- Định dạng API bot và webhook sẽ chỉnh theo bên làm bot.
- Báo Khánh: bot dùng `voucher.order.quote` (chỉ kiểm, không phát hành).
