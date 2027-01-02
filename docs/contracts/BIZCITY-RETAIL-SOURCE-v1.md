# `bizcity_retail_source@1` — Nguồn bán hàng nối vào Kế toán
<!-- [2026-12-31 04:56 PM Johnny Chu - Chu Hoàng Anh] NGUON-BAN-HANG — hợp đồng đề xuất cho mọi ứng dụng bán hàng (chủ chốt 2026-12-31: chuẩn hoá contract và API cho ứng dụng tương lai) -->

<!-- [2027-01-01 10:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — 1.1.0-draft: nguồn không quầy (Open CRM), bảng kê theo kênh, hỏi trạng thái phễu; đề xuất, chưa có mã -->
> **Phiên bản:** 1.1.0-draft · 2027-01-01 · **Trạng thái:** Đề xuất; **đã có mã: cổng, bật / tắt và hỏi phễu cho `cake`** (§7.1), chỉ bật được ở bản thử; phần còn lại chưa có mã <!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã --> · [Khuôn máy kiểm](BIZCITY-RETAIL-SOURCE-v1.schema.json)
> **Bên dùng:** Kiot, OpenPOS, Open CRM, POS khác, web bán hàng, sàn. Open CRM và CRM khác xem §7.
> **Phân tích và thứ tự làm:** [06 · Nguồn bán hàng](../framework/06-NGUON-BAN-HANG.md)

## 1. Phạm vi

Hợp đồng này thêm phần **bán lẻ** (quầy, ca, kênh, ngày) lên trên [cửa nạp sổ](BIZCITY-LEDGER-INTAKE-v1.md). Khuôn chứng từ, định khoản, chống ghi trùng và huỷ giữ nguyên ở cửa nạp. Đăng ký app, khoá và webhook giữ nguyên ở [app ngoài](../api/ung-dung.md).

## 2. Ba mức

| Mức | Bắt buộc | Có ở Kế toán |
|---|---|---|
| 1 · Chứng từ | Chứng từ theo cửa nạp | ACC14, sổ, đối chiếu; Store Day chỉ có số đơn và tiền |
| 2 · Bán lẻ | Mức 1 + `extra.retail` + biên bản ca nếu có quầy | Đơn bán, Sổ ca, Kênh; Store Day chế độ theo dõi |
| 3 · Store Day | Mức 2 + bảng kê ngày; có quầy thì thêm danh sách quầy và ca | Store Day đủ hai chế độ |

Mức 3 nghĩa là **đủ để đóng ngày**. Nguồn có quầy chứng minh bằng quầy, ca và bảng kê. Nguồn không quầy khai `capabilities: ["channel", "day_manifest"]` và chứng minh bằng bảng kê theo kênh.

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

**Bảng kê ngày của nguồn không quầy** dùng `groups` và `receipts` thay cho `counters`:

```json
{
  "kind": "day_manifest",
  "factKey": "cake.day:CN01-2027-01-05",
  "version": 1,
  "branchCode": "CN01",
  "businessDate": "2027-01-05",
  "data": {
    "generatedAt": "2027-01-05T22:05:00+07:00",
    "groups": [
      {
        "by": "channel",
        "code": "ZALO",
        "sales": { "count": 2, "total": 565000, "docKeys": ["cake.order:A", "cake.order:B"] },
        "returns": { "count": 0, "total": 0, "docKeys": [] }
      }
    ],
    "receipts": [
      { "channel": "ZALO", "method": "CK", "count": 1, "total": 320000, "docKeys": ["cake.receipt:C"] }
    ],
    "docVersions": { "cake.order:A": 1, "cake.order:B": 2, "cake.receipt:C": 1 }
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
| RS-13 | Nguồn không quầy: mọi `docKeys` có mặt trong `docVersions`. Tiền thu nằm ở `receipts`, không nằm trong nhóm đơn bán, vì tiền hôm nay thường của đơn hôm trước |
| RS-14 | Ngày không bán: `groups` và `receipts` rỗng kèm `noSaleReason`. Không gửi bảng kê nghĩa là chưa biết, không phải 0 |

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
| `GET /api/v1/retail/sources/:source` | Hỏi phễu đang áp cho nguồn nào, giữ loại nào, chi nhánh nào, từ ngày nào (§7.1) | Có |
| `GET` trên đường `retail/days` | Trạng thái ngày của cửa hàng | Đề xuất |
| `bizcity.ledger.entry.posted`, `.reversed` | Biết đã ghi sổ, đã đảo | Có |
| `bizcity.ledger.event.failed` | Biết định khoản lỗi | Đã đặt tên, chưa phát |
| `bizcity.retail.day.closed`, `.reopened` | Biết ngày đã đóng, mở lại | Đề xuất |

## 7. Open CRM và nguồn không bán

### 7.1. Open CRM là nguồn bán không quầy

Chủ dự án quyết 2027-01-01; thay câu cũ "CRM không đăng ký hợp đồng này". **Kernel đã nhận ra nguồn và từ chối khi chưa bật (409, `details.retailSource.code = RETAIL_SOURCE_NOT_ACTIVE`); có API bật / tắt theo chi nhánh và API trạng thái; chưa có bảng kê. Sổ thật chưa bật được tới khi có bước xác định khách.** <!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1 có mã --> <!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã --> [Chốt thiết kế](../dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md).

| | |
|---|---|
| Mã nguồn | `sourceSystem = "cake"` |
| Mức | 3, không quầy |
| Chứng từ | `cake.order:<id>` → `sale` · `cake.receipt:<id>` → `customer_payment` · `cake.return:<id>` → `sale_return`. Loại khác bị từ chối |
| `docDate` | Ngày bàn giao · ngày tiền về · ngày nhận lại hàng |
| `sale.payments` | Để trống; mỗi khoản tiền là một `customer_payment` có `collectionId` |
| `partner.code` | Bắt buộc trên cả ba loại |
| `extra.retail` | Bắt buộc có `channel`; `counter`, `shift`, `cashier` là `null` |

| Luật | |
|---|---|
| RS-15 | Nguồn không quầy chỉ gửi khi phễu trả `active` và giữ đủ ba loại. Không hỏi được thì coi là chưa bật |
| RS-16 | Kế toán tự kiểm lại lúc nhận. Nguồn chưa bật, sai chi nhánh, ngoài khoảng ngày ⇒ `409`, `error.details.retailSource.code = RETAIL_SOURCE_NOT_ACTIVE`, **không lưu**, không bao giờ ghi thẳng |
| RS-17 | Chứng từ được giữ trả `status: pending` kèm `error.code`: `SD-HOLD` chờ đóng ngày · `SD-LATE` ngày đã đóng, chờ kiểm lại · `KH-HOLD` chưa rõ khách. Cả ba là **đã nhận**, không gửi lại |
| RS-18 | `extra.customer` (tuỳ chọn) chỉ là dấu vết về hồ sơ ở CRM; Kế toán không dùng làm khoá khách |

Trả lời của phễu:

```json
{
  "source": "cake",
  "funnel": "active",
  "holds": ["sale", "sale_return", "customer_payment"],
  "branches": ["CN01"],
  "since": "2027-01-05",
  "windows": [{ "branchCode": "CN01", "from": "2027-01-05", "until": null }],
  "reason": null,
  "reasonDetail": null
}
```

`funnel`: `active` · `closing` (đã hẹn ngày tắt, còn ngày phải đóng) · `off`. Chỉ `active` mới gửi chứng từ mới. Ngoài `active`, `reason` là mã (`RETAIL_SOURCE_CLOSING` · `_OFF` · `_CONFIG_BROKEN` · `_TRIAL_ONLY` · `_UNKNOWN`), `reasonDetail` có `message`, `hint`, `help_code`.

| Luật | |
|---|---|
| RS-19 | Chứng từ có ngày nằm trong một khoảng đã bật vẫn được nhận và giữ chờ sau khi nguồn tắt. Bên gửi dùng `windows` để biết, kể cả khi `funnel` là `closing` hay `off` |
| RS-20 | Chuyển nguồn sang sổ khác áp từ ngày hôm sau: sổ cũ có ngày cuối, sổ mới bắt đầu sau ngày đó. Bên gửi chọn sổ theo `docDate`, không theo lúc gửi |

### 7.2. CRM khác, và đơn giao cho nơi khác thực hiện

CRM không đăng ký nguồn thì không gửi chứng từ `sale`. Đơn Open CRM chuyển cho Kiot giao và thu tiền cũng vậy. Khi đó CRM tạo yêu cầu đơn; ứng dụng giao hàng và thu tiền gửi chứng từ, đặt `origin` là đơn CRM:

```text
"origin": { "app": "crm", "ref": "crm.order:123" }
```

RS-12: hai chứng từ `sale` còn hiệu lực cùng một `origin.ref` thì Kế toán báo phát hiện "nghi ghi trùng"; không tự huỷ bên nào, vì một đơn có thể giao nhiều lần.

## 8. Điều kiện bật

Bộ kiểm theo mức ở [06 · Nguồn bán hàng §7](../framework/06-NGUON-BAN-HANG.md). Chưa đạt thì nguồn chạy ở mức thấp hơn.

## 9. Lịch sử

- **1.1.0-draft, bổ sung 2027-01-02:** đường hỏi phễu có mã; thêm `reasonDetail`, mã `reason`, RS-19, RS-20. Chỉ thêm trường, bên đã đọc khuôn cũ không phải sửa.
- **1.1.0-draft (2027-01-01):** đề xuất. Nguồn không quầy ở mức 3; bảng kê theo kênh; RS-13…18; Open CRM là nguồn bán (§7.1). Nguồn có quầy không phải sửa gì.
- **1.0.0-draft (2026-12-31):** bản đề xuất đầu.
