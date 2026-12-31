# `bizcity_retail_source@1` — Nguồn bán hàng nối vào Kế toán
<!-- [2026-12-31 04:56 PM Johnny Chu - Chu Hoàng Anh] NGUON-BAN-HANG — hợp đồng đề xuất cho mọi ứng dụng bán hàng (chủ chốt 2026-12-31: chuẩn hoá contract và API cho ứng dụng tương lai) -->

> **Phiên bản:** 1.0.0-draft · 2026-12-31 · **Trạng thái:** Đề xuất, **chưa có mã** · [Khuôn máy kiểm](BIZCITY-RETAIL-SOURCE-v1.schema.json)
> **Bên dùng:** Kiot, OpenPOS, POS khác, web bán hàng, sàn. CRM xem §7.
> **Phân tích và thứ tự làm:** [06 · Nguồn bán hàng](../framework/06-NGUON-BAN-HANG.md)

## 1. Phạm vi

Hợp đồng này thêm phần **bán lẻ** (quầy, ca, kênh, ngày) lên trên [cửa nạp sổ](BIZCITY-LEDGER-INTAKE-v1.md). Khuôn chứng từ, định khoản, chống ghi trùng và huỷ giữ nguyên ở cửa nạp. Đăng ký app, khoá và webhook giữ nguyên ở [app ngoài](../api/ung-dung.md).

## 2. Ba mức

| Mức | Bắt buộc | Có ở Kế toán |
|---|---|---|
| 1 · Chứng từ | Chứng từ theo cửa nạp | ACC14, sổ, đối chiếu; Store Day chỉ có số đơn và tiền |
| 2 · Bán lẻ | Mức 1 + `extra.retail` + biên bản ca nếu có quầy | Đơn bán, Sổ ca, Kênh; Store Day chế độ theo dõi |
| 3 · Store Day | Mức 2 + quầy + bảng kê ngày | Store Day đủ hai chế độ |

## 3. Đăng ký nguồn

Khối `retail` trong manifest của app hoặc module:

```json
{
  "contract": "bizcity_retail_source@1",
  "level": 3,
  "label": "Kiot",
  "docPrefixes": ["kiot.sale:", "kiot.return:", "kiot.shift_cash:"],
  "capabilities": ["counter", "shift", "channel", "day_manifest"],
  "deepLink": "https://kiot.example.vn/don/{id}"
}
```

- Mã chứng từ nhận hai dạng: `<app>:<phần còn lại>` và `<app>.<loại>:<id>`. Chủ là đoạn đứng trước dấu chấm hoặc dấu hai chấm đầu tiên.
- `docPrefixes` phải thuộc app đăng ký. Hai nguồn không được khai tiền tố chồng nhau.
- Tiền tố chỉ liệt kê chứng từ **thuộc ngày bán**. Phiếu kho không khai ở đây.

## 4. Ngữ cảnh trên chứng từ: `extra.retail`

```json
{
  "v": 1,
  "counter": { "code": "LONGBIEN1", "name": "Quầy 1 Long Biên" },
  "shift": "kiot.shift:2",
  "cashier": { "code": "NV02", "name": "Thu ngân 2" },
  "channel": { "code": "GAN_SHOP", "name": "Gần shop" },
  "soldAt": "2026-12-31T15:59:00+07:00",
  "offline": false,
  "origin": null
}
```

| Luật | |
|---|---|
| RS-1 | `docDate` của chứng từ là ngày kinh doanh theo mốc cắt cửa hàng; `soldAt` là giờ bán thật, múi giờ +07:00 |
| RS-2 | Bán tại quầy phải có `counter`. `shift: null` nghĩa là bán ngoài ca, không phải "không biết" |
| RS-3 | Bán online: `counter`, `shift`, `cashier` là `null` |
| RS-4 | Thiếu hoặc sai khuôn `extra.retail` thì **vẫn nhận chứng từ**, gắn cờ "chưa rõ quầy / ca" |
| RS-5 | Không gửi số điện thoại, địa chỉ hay dữ liệu cá nhân của khách trong khối này |

## 5. Dữ liệu không ghi sổ

Đường đề xuất, chưa có mã: `POST /api/v1/retail/facts`, thân `{ "facts": [ … ] }`, tối đa 200 dòng, khoá app của nguồn.

**Biên bản ca:** gửi lúc mở và lúc chốt, kể cả ca không lệch.

```json
{
  "kind": "shift",
  "factKey": "kiot.shift:2",
  "version": 2,
  "branchCode": "14053",
  "businessDate": "2026-12-31",
  "data": {
    "counter": "LONGBIEN1",
    "status": "closed",
    "openedBy": { "code": "NV02", "name": "Thu ngân 2" },
    "closedBy": { "code": "NV02", "name": "Thu ngân 2" },
    "openedAt": "2026-12-31T15:59:00+07:00",
    "closedAt": "2026-12-31T15:59:07+07:00",
    "openingCash": 500000,
    "cashSales": 140000,
    "expectedCash": 640000,
    "countedCash": 630000,
    "difference": -10000,
    "differenceDocKey": "kiot.shift_cash:2"
  }
}
```

**Quầy:**

```json
{
  "kind": "counter",
  "factKey": "kiot.counter:3",
  "version": 1,
  "branchCode": "14053",
  "data": { "code": "LONGBIEN1", "name": "Quầy 1 Long Biên", "activeFrom": "2026-12-31", "activeTo": null }
}
```

**Bảng kê ngày:** danh sách để Kế toán chỉ đúng đơn thiếu.

```json
{
  "kind": "day_manifest",
  "factKey": "kiot.day:14053-2026-12-31",
  "version": 1,
  "branchCode": "14053",
  "businessDate": "2026-12-31",
  "data": {
    "generatedAt": "2026-12-31T22:05:00+07:00",
    "counters": [
      {
        "counter": "LONGBIEN1",
        "sales": { "count": 2, "total": 565000, "docKeys": ["kiot.sale:A", "kiot.sale:B"] },
        "returns": { "count": 0, "total": 0, "docKeys": [] },
        "shifts": ["kiot.shift:2"],
        "byMethod": { "TM": 565000 }
      }
    ]
  }
}
```

| Luật | |
|---|---|
| RS-6 | Trùng `factKey` + `version`, cùng nội dung: trả `unchanged`. Khác nội dung: `409 CONFLICT` |
| RS-7 | Phiên bản nhỏ hơn bản đang có: `409`. Phiên bản lớn hơn: thay bản hiện hành, giữ lịch sử |
| RS-8 | Không sinh bút toán. Tiền lệch két đi bằng chứng từ riêng, nối qua `differenceDocKey` |
| RS-9 | `count` phải bằng số phần tử `docKeys`; `difference` phải bằng `countedCash − expectedCash` |
| RS-10 | Quầy không bán trong ngày vẫn có dòng trong bảng kê, kèm `noSaleReason` |
| RS-11 | Dữ liệu tới sau khi ngày đã đóng: vẫn nhận, đánh dấu phải kiểm lại, không tự mở ngày |

Trả về theo từng dòng, dòng sai không chặn dòng khác:

```text
{ "ok": true, "data": [ { "factKey": "kiot.shift:2", "version": 2, "status": "received" } ] }
```

## 6. API và sự kiện

| Lời gọi / sự kiện | Dùng để | Tình trạng |
|---|---|---|
| `POST /api/v1/documents/batch`, `/documents/submit`, `/documents/cancel` | Gửi, huỷ chứng từ | Có |
| `GET /api/v1/documents?sourceSystem=<app>&from=&to=` | Đối chiếu | Có |
| `POST` lên đường `retail/facts` | Gửi quầy, ca, bảng kê | Đề xuất |
| `GET` trên đường `retail/sources` | Danh sách nguồn, mức, tính năng cho bộ lọc | Đề xuất |
| `GET` trên đường `retail/days` | Trạng thái ngày của cửa hàng | Đề xuất |
| `bizcity.ledger.entry.posted`, `.reversed` | Biết đã ghi sổ, đã đảo | Có |
| `bizcity.ledger.event.failed` | Biết định khoản lỗi | Đã đặt tên, chưa phát |
| `bizcity.retail.day.closed`, `.reopened` | Biết ngày đã đóng, mở lại | Đề xuất |

## 7. CRM và nguồn không bán

CRM **không** đăng ký hợp đồng này và không gửi chứng từ `sale`. CRM tạo yêu cầu đơn; ứng dụng giao hàng và thu tiền gửi chứng từ, đặt `origin` là đơn CRM:

```text
"origin": { "app": "crm", "ref": "crm.order:123" }
```

RS-12: hai chứng từ `sale` còn hiệu lực cùng một `origin.ref` thì Kế toán báo phát hiện "nghi ghi trùng"; không tự huỷ bên nào, vì một đơn có thể giao nhiều lần.

## 8. Điều kiện bật

Bộ kiểm theo mức ở [06 · Nguồn bán hàng §7](../framework/06-NGUON-BAN-HANG.md). Chưa đạt thì nguồn chạy ở mức thấp hơn.

## 9. Lịch sử

- **1.0.0-draft (2026-12-31):** bản đề xuất đầu.
