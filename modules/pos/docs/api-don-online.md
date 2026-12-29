# Tài liệu kết nối bot với phần mềm bán hàng
<!-- [2026-12-16 12:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-126: tài liệu API gửi bên triển khai bot; màn BH17 tải về, thay DIA_CHI bằng địa chỉ máy chủ và bỏ dòng này (đóng góp) -->

Bot dùng các API dưới đây để đọc cửa hàng, hàng, giá, tồn, khuyến mại, hạn dùng; đẩy đơn khách chốt vào máy bán của cửa hàng; và biết cửa hàng đã xử lý đơn tới đâu.

## 1. Thông tin kết nối

| Mục | Giá trị |
|---|---|
| Địa chỉ gốc | `{{DIA_CHI}}/api/v1/m/pos/online/bot` |
| Khoá API | Gửi riêng. Dạng `kt_…` |
| Cách xác thực | Gửi khoá ở header `X-Api-Key` trong mọi lần gọi |
| Kiểu dữ liệu | JSON, UTF-8. Lệnh `POST` thêm header `Content-Type: application/json` |

Không có bước đổi khoá lấy token. Chỉ gọi từ máy chủ của bot, không đặt khoá ở trình duyệt hay ứng dụng của khách. Nếu lộ khoá, báo ngay để thu hồi và cấp khoá mới.

Gọi thử:

```bash
curl -H "X-Api-Key: kt_..." "{{DIA_CHI}}/api/v1/m/pos/online/bot/shops"
```

Trả về danh sách cửa hàng là kết nối được:

```json
{ "ok": true, "data": [ { "code": "CN01", "name": "Cửa hàng 1", "address": "..." } ] }
```

Kết quả nằm trong `data`. Khi lỗi:

```json
{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "SĐT dạng 0xxxxxxxxx", "requestId": "req-..." } }
```

| Mã HTTP | Nghĩa | Bot nên làm |
|---|---|---|
| 400 | Dữ liệu gửi sai | Sửa theo `message`, không gửi lại y nguyên |
| 401 | Thiếu khoá, khoá sai hoặc đã thu hồi | Kiểm tra khoá |
| 403 | Khoá không có quyền, hoặc cửa hàng đang tắt nhận đơn online | Báo chúng tôi |
| 404 | Không có đơn này | Kiểm tra mã đơn |
| 409 | Trạng thái đơn không cho làm việc này (ví dụ đơn đã hoàn tất) | Đọc lại đơn |
| 5xx hoặc quá thời gian chờ | Lỗi tạm thời | Gửi lại, giữ nguyên `externalRef` / `eventId` |

Khi báo lỗi cho chúng tôi, gửi kèm `requestId`.

## 2. Luồng một đơn

1. `GET /shops`: lấy mã cửa hàng. Bot tự chọn cửa hàng cho khách.
2. `GET /products` hoặc `GET /catalog`: tìm hàng, giá, tồn.
3. `POST /quote`: tính thử để báo khách tổng tiền sau khuyến mại.
4. Khách chốt: `POST /orders`, kèm đoạn hội thoại.
5. `GET /updates`: hỏi định kỳ, ví dụ 30–60 giây một lần, để nhắn khách khi cửa hàng xác nhận, giao, hẹn lại, báo hết hàng hoặc huỷ.

| `status` | Nghĩa | Bot sửa / huỷ |
|---|---|---|
| `new` | Mới | Áp dụng ngay |
| `confirmed` | Cửa hàng đã xác nhận | Áp dụng ngay |
| `shipping` | Đang giao | Thành yêu cầu, chờ cửa hàng duyệt |
| `done` | Hoàn tất | Không được, chỉ gửi khiếu nại |
| `cancelled` | Đã huỷ | Không được |

## 3. API đọc

| API | Tham số | Trả về |
|---|---|---|
| `GET /shops` | không có | `code`, `name`, `address` |
| `GET /products` | `branch`, `q` (tên / mã / mã vạch), `limit` (1–50, mặc định 20) | `sku`, `name`, `barcode`, `unitName`, `price`, `available`, `units` |
| `GET /catalog` | `branch`, `channel` (tuỳ chọn), `skus` (tuỳ chọn, cách nhau dấu phẩy; trống là cả danh mục) | `items` (như trên, không có `barcode`) và `promotions` đang chạy |
| `GET /expiry` | `branch`, `skus` (tuỳ chọn) | Mỗi mã: `qty`, `good` (còn tốt), `push` (cần đẩy bán), `expired`, `noExpiry`, `nearestExp`, `daysLeft` |
| `GET /expiry/{sku}` | `branch` | Như trên, thêm `lots` là từng lô |
| `GET /customers/{phone}` | không có | `exists`, `name`, `onlineOrders`, `onlineDone`, `lastOnlineAt`, `bomCount` (số lần không nhận hàng) |
| `GET /orders` | `phone`, `limit` (1–50, mặc định 10) | Các đơn online của SĐT, mới nhất trước |
| `GET /orders/{ref}` | không có | Một đơn, kèm hội thoại, nhật ký, yêu cầu, khiếu nại |
| `GET /orders/{ref}/actions` | không có | Các việc bot được làm với đơn lúc này |
| `GET /updates` | `since`, `limit` (1–500, mặc định 100) | Việc mới từ phía cửa hàng (mục 6) |

- `branch` là `code` lấy từ `/shops`.
- `{ref}` là mã đơn `OL…` do phần mềm cấp (nên dùng) hoặc `externalRef` của bot.
- Tiền là đồng, số nguyên. `price` và `available` tính theo `unitName`, là đơn vị nhỏ nhất. Giá đơn vị khác nằm trong `units`; `ratio` là số đơn vị nhỏ nhất trong một đơn vị đó; `price` là `null` nếu chưa có giá.
- Tồn được đọc tại lúc gọi. Không nên lưu lại lâu ở phía bot.

## 4. Tính thử và kiểm voucher

`POST /quote` không ghi gì vào phần mềm.

```json
{
  "branch": "CN01",
  "phone": "0912345678",
  "lines": [ { "sku": "SUA400", "unitName": "Hộp", "qty": 2 } ],
  "vouchers": []
}
```

- Không gửi `unitName` thì tính theo đơn vị nhỏ nhất.
- Trả về: `lines` (`unitPrice`, `amount`, `discount`, `total`), `gifts`, `promotions`, `pendingChoices` (quà khách cần chọn), `subtotal`, `discount`, `voucher`, `total`, `problems`.
- **Luôn đọc `problems` trước khi báo giá.** `POS_UNKNOWN_SKU`: cửa hàng không bán mã này. `POS_NO_PRICE`: chưa có giá cho đơn vị đó. `POS_STOCK_SHORT`: không đủ tồn. Dòng không có mã hoặc không có giá bị bỏ khỏi `total`.
- Đây là số tạm tính. Tiền cuối cùng tính lúc cửa hàng hoàn tất đơn.

`POST /vouchers/check` kiểm mã voucher, không dùng mất mã:

```json
{ "branch": "CN01", "phone": "0912345678", "codes": ["ABC123"], "total": 648000,
  "lines": [ { "sku": "SUA400", "qty": 2, "amount": 648000 } ] }
```

## 5. API gửi

### 5.1 Chốt đơn: `POST /orders`

```json
{
  "branch": "CN01",
  "externalRef": "FB-1001",
  "source": "FB",
  "customerName": "Chị Hoa",
  "phone": "0912345678",
  "address": "5 Trần Phú, Hà Nội",
  "note": "Giao giờ hành chính",
  "shipFee": 25000,
  "lines": [
    { "sku": "SUA400", "name": "Sữa bột 400g", "unitName": "Hộp", "qty": 2, "price": 324000 }
  ],
  "messages": [
    { "id": "m1", "at": "2026-12-15T09:00:00+07:00", "sender": "customer", "text": "Lấy 2 hộp sữa 400g" },
    { "id": "m2", "at": "2026-12-15T09:01:00+07:00", "sender": "bot", "text": "Dạ 648.000đ ạ" }
  ]
}
```

| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| `branch` | Có, trừ khi gửi `dispatch: true` | Mã cửa hàng. Khi gửi `dispatch: true` thì là cửa hàng bot đã dùng để báo giá (không bắt buộc) |
| `dispatch` | Không | `true` → đơn vào hàng đợi **Chờ chia**: người điều phối bên cửa hàng chọn cửa hàng giao. Giá trên dòng giữ nguyên khi chia |
| `pageName`, `agentName` | Không | Tên / mã fanpage và tên nhân viên trực page đã chốt đơn với khách (tối đa 100 ký tự) |
| `externalRef` | Có | Mã đơn bên bot, không trùng giữa các đơn |
| `phone` | Có | Bắt đầu bằng 0, 10–11 số |
| `lines` | Có | 1–200 dòng; `sku` và `qty` bắt buộc. `price` là giá bot đã báo khách |
| `source` | Không | Nguồn đơn, mặc định `BOT`. Không dùng `tay` |
| `customerName`, `address`, `note`, `shipFee` | Không | Nên gửi tên và địa chỉ nếu khách cần giao |
| `messages` | Không, nên gửi | Tối đa 300 tin. `id` và `at` (có múi giờ) bắt buộc; `sender` là `customer`, `bot` hoặc `staff` |

- Trả về đơn với `code` (mã `OL…`), `status`, `actions` và `created`. Hãy lưu `code`.
- Gửi lại cùng `source` và `externalRef` thì nhận lại đơn cũ với `created: false`, không tạo đơn thứ hai. Muốn đổi nội dung thì dùng lệnh sửa.
- Đơn vượt tồn vẫn được nhận, cửa hàng sẽ xử lý.
- Đơn gửi `dispatch: true` trả về `waiting: true` và `branchCode` rỗng. Khi được chia, `/updates` có việc `assigned` mang mã cửa hàng nhận; sau đó đơn chạy như đơn thường. Trong lúc chờ chia, khách vẫn sửa / huỷ / nhắn được như đơn Mới.
- Nếu người điều phối bật **Tự động chia theo bot** ở kế toán: đơn `dispatch: true` kèm `branch` hợp lệ vào thẳng cửa hàng `branch` (trả `waiting: false`, `assignedAuto: true`), `/updates` có việc `assigned` (`auto: true`). Bot vẫn nên gửi `branch` là cửa hàng tối ưu theo bản đồ. `branch` thiếu / không có / đã ngừng → vẫn nhận đơn, vào Chờ chia (`noBranch: true`), không trả lỗi.

**Ảnh** gửi trong `file` của một tin nhắn: `{ "fileName": "anh.jpg", "contentType": "image/jpeg", "dataBase64": "..." }`, tối đa 3 MB. Có thể gửi `url` thay cho `dataBase64`, nhưng nên gửi `dataBase64` vì link ảnh Facebook sẽ hết hạn.

### 5.2 Các lệnh trên đơn đã có

Mọi lệnh dưới đây bắt buộc có `eventId`: mã riêng cho từng lệnh, không trùng trên toàn hệ thống bot. Gửi lại cùng `eventId` thì không làm lại và trả `replayed: true`.

| API | Nội dung gửi, ngoài `eventId` |
|---|---|
| `POST /orders/{ref}/update` | `patch`: một hoặc nhiều trường `customerName`, `phone`, `address`, `note`, `shipFee`, `lines`. `lines` thay toàn bộ danh sách hàng cũ |
| `POST /orders/{ref}/cancel` | `reason` |
| `POST /orders/{ref}/notes` | `text`: khách nhắn thêm cho cửa hàng |
| `POST /orders/{ref}/messages` | `messages`: thêm đoạn hội thoại |
| `POST /orders/{ref}/payment` | `amount` (bắt buộc), `transactionRef`, `paidAt`, `note`, `file` (ảnh chuyển khoản). Cửa hàng đối chiếu lại |
| `POST /orders/{ref}/complaints` | `content` (bắt buộc), `kind`, `files` (tối đa 10 ảnh). `kind`: `wrong_item`, `missing`, `damaged`, `late`, `attitude`, `other` |

```json
{ "eventId": "evt-20261215-0001", "patch": { "address": "9 Hàng Bài, Hà Nội" } }
```

Trả về `applied`, `message` và `order`. Với sửa / huỷ, `applied: false` kèm `requestId` nghĩa là đơn đang giao, yêu cầu đã chuyển cho cửa hàng duyệt. **Khi đó chưa được báo khách là đã sửa hay đã huỷ**, hãy chờ kết quả ở `/updates`.

## 6. Biết cửa hàng đã làm gì: `GET /updates`

Lần đầu gọi `since=0`. Lưu `cursor` trả về và gửi vào `since` ở lần sau. `hasMore: true` thì gọi tiếp ngay.

```json
{ "ok": true, "data": {
  "items": [ { "eventId": 125, "at": "2026-12-15T02:10:00.000Z", "kind": "confirmed", "side": "shop",
    "data": { "from": "new" },
    "order": { "id": "...", "code": "OL2612150001", "externalRef": "FB-1001", "status": "confirmed", "statusLabel": "Đã xác nhận" } } ],
  "cursor": 125, "hasMore": false } }
```

| `kind` | Nghĩa | Dữ liệu trong `data` |
|---|---|---|
| `confirmed` | Đã xác nhận | `from`, `note` |
| `shipping` | Đang giao | `from`, `note` |
| `done` | Hoàn tất | `orderCode` |
| `cancelled` | Đã huỷ | `kind`: `customer` (khách huỷ), `bom` (khách không nhận), `shop` (cửa hàng huỷ); `reason` |
| `rescheduled` | Hẹn lại với khách | `at`, `note`, `previousAt` |
| `shop_notice` | Cửa hàng nhắn khách | `text`; `topic`: `info`, `out_of_stock`, `delay` |
| `updated`, `lines_changed` | Cửa hàng sửa thông tin / hàng | `changes` |
| `request_resolved` | Đã duyệt hoặc từ chối yêu cầu sửa / huỷ | `kind`, `accepted`, `note` |
| `complaint_updated` | Khiếu nại có cập nhật | `status`: `new`, `processing`, `resolved`; `result` |
| `assigned` | Đơn được chia cho cửa hàng / chuyển sang cửa hàng khác | `from` (rỗng khi đơn đang chờ chia), `to`, `note` |

Có thể có thêm `kind` mới; gặp loại chưa biết thì bỏ qua. `order.status` là trạng thái lúc gọi, không phải lúc sự việc xảy ra. Giờ trả về theo UTC.

## 7. Bên bot gửi lại giúp

1. Bot có nhận webhook không? Nếu có, gửi địa chỉ `https://…`. Hiện tại bot dùng `/updates`; webhook chưa bật.
2. Tên `source` bot sẽ dùng cho từng kênh hoặc fanpage.
3. Ai phụ trách kỹ thuật, và ngày có thể thử.

## 8. Thử trước khi chạy thật

1. Lấy được `/shops`.
2. Tìm một mã hàng, giá và tồn khớp với máy bán.
3. Tính thử một đơn có khuyến mại, số tiền khớp với máy bán.
4. Đẩy một đơn thử, gửi lại lần hai, máy bán chỉ có một đơn.
5. Cửa hàng xác nhận, bot thấy ở `/updates`.
6. Cửa hàng chuyển sang Đang giao, bot xin huỷ và nhận `applied: false`.
