# Open CRM là nguồn bán: giữ sổ tới khi đóng ngày
<!-- [2027-01-01 10:40 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chốt thiết kế trước mã (RULE-FLOW §3: chạm cổng ghi sổ của Kernel, hợp đồng nguồn bán, migration) -->

<!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1 có mã -->
<!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã -->
> **Trạng thái:** thiết kế đã vào `main`. **Đợt 1, 2 có mã, tắt ở mọi sổ**: cổng theo nguồn, phần ngày, API bật / tắt và hỏi phễu. Chỉ bật được ở bản thử tới khi xong đợt 4. Đợt 3 tới 6 chưa có mã.
> **Chủ dự án đã quyết (2027-01-01):** đơn của Open CRM là đơn độc lập, song song với Open Kiot, đi thẳng Open CRM → Open-Kế toán. Kế toán nhận qua phễu Store Day như với Open Kiot, theo chuẩn chứng từ và chuẩn định danh khách, **trước khi ghi sổ**.
> **Đọc mã tại:** `main` `8f2340d44`. Chỉ đọc mã, chưa chạy thử ca nào.
> **Quyết định kiến trúc:** [ADR-0041](../../adr/ADR-0041-giu-so-theo-nguon-ban.md) · **Chính sách ngày:** [STORE-DAY §7](STORE-DAY.md) · **Cổng hiện có:** [BL-30-CONG-GHI-SO](BL-30-CONG-GHI-SO.md) · **Hợp đồng:** [`bizcity_retail_source@1`](../../contracts/BIZCITY-RETAIL-SOURCE-v1.md) · **Phiếu:** [NT-BH-153](../../nghiem-thu/ban-hang/NT-BH-153-don-open-crm-cho-dong-ngay.md)

"Nguồn CRM" ở đây là Open CRM, mã nguồn `cake`.

## 1. Kết luận

1. **Hôm nay cổng Store Day không giữ chứng từ của nguồn nào.** Không riêng Open CRM: POS và Open Kiot cũng vậy (§2). Gửi đơn CRM lúc này thì đơn nằm chờ chỉ nhờ chế độ duyệt; loại chứng từ đặt "tự động" là vào sổ ngay.
2. **Không dựng phễu thứ hai.** Dùng đúng cổng, bảng ngày, lần chuyển sổ đang có. Mở cổng từ "một phạm vi" thành "mỗi nguồn một phạm vi".
3. **Nguồn `cake` giữ cả ba loại** `sale`, `customer_payment`, `sale_return`, kể cả đơn chưa thu đủ, tới khi người có quyền đóng ngày. Mặc định **tắt**, bật theo từng chi nhánh của từng đơn vị.
4. **Chưa bật thì không nhận, không phải cho qua.** Chứng từ `cake.` tới khi phễu chưa áp bị từ chối bằng mã riêng. Nhờ vậy không có khe nào để đơn CRM vào sổ thẳng.
5. **Mỗi nguồn không quầy có phần ngày riêng.** Ngày của Open CRM đóng riêng, không đụng ngày của quầy, dù cùng cửa hàng.
6. **Khách chưa khớp chắc thì chờ** (`KH-HOLD`), không tự gộp, không tự tạo khách trùng.
7. **POS và Open Kiot không đổi.** Việc này không đăng ký phạm vi `pos:`, không khai phạm vi `kiot.`.

## 2. Hiện trạng đã kiểm lại

Tám chỗ phía CRM nêu là đang chặn đều **đúng** với mã và tài liệu hiện tại. Thêm năm chỗ hở do lượt đọc này tìm ra (dòng 9–13).

| # | Chỗ | Hiện tại | Xử lý ở |
|---|---|---|---|
| 1 | Hợp đồng nguồn bán §7 | Cấm CRM gửi `sale` | §13 |
| 2 | [06 §3.2](../../framework/06-NGUON-BAN-HANG.md) | "CRM: không gửi đơn bán" | §13 |
| 3 | Mức 3 của hợp đồng | Bắt buộc có quầy và ca | §13 |
| 4 | `packages/kernel/src/modules/store-day/gate.ts`, `postsNowByPolicy` | Mọi phiếu thu và đơn thu thiếu đi vòng qua cổng. Đơn CRM phần lớn là COD nên gần như đơn nào cũng lọt | Đ1 |
| 5 | [STORE-DAY §7](STORE-DAY.md) dòng 3, 4 | Đơn nợ, thu nợ, đơn muộn ghi ngay | STORE-DAY §7, mục Open CRM |
| 6 | `apps/api/src/phan-he/ke-toan/dong-ngay/pham-vi.ts` | Chỉ khai `pos:` | Đ2, ở tệp riêng `nguon-ban/khoang-ngay.ts` |
| 7 | `registerStoreDayScope`, `registerStoreDaySource` | Mỗi hàm giữ **một** bản đăng ký, gọi sau đè gọi trước | Đ1, Đ3 |
| 8 | 06 §3.2 | Mỗi chi nhánh một nguồn bán tại quầy | Không đổi: CRM không có quầy nên luật này không áp |
| 9 | `postDocumentInner` | Xét chế độ duyệt **trước** cổng. Đơn chờ duyệt không có `SD-HOLD`; đơn muộn không làm ngày bị kiểm lại | Đ1, chỉ cho `cake` |
| 10 | Trả lời của cửa nạp khi cổng giữ | Chỉ có `status: pending`, không có mã lý do. Gửi lại thì nhận `unchanged`, cũng không có mã | Đ1, chỉ cho `cake` |
| 11 | `documentPartnerId` | Tạo hoặc **ghi đè** tên, số máy, địa chỉ đối tượng ngay lúc nhận, trước cổng | Đ4, chỉ cho `cake` |
| 12 | `requestCancelIn` ở chế độ tự động | Huỷ chứng từ đã ghi thì đảo bút toán ngay, không qua ngày | Đ1, chỉ cho `cake` |
| 13 | Khoá API thường có `documents:write` | Gửi được chứng từ mang tiền tố của nguồn khác; chỉ khoá gắn app mới bị kiểm chủ | Đ1 kiểm cặp nguồn và tiền tố cho `cake`; khoá app chờ lõi 0.9.19 |

### Hai hàm đăng ký chỉ được gọi trong bộ thử

Đã tìm trong `packages`, `apps`, `modules`: ngoài `apps/api/test` không nơi nào gọi `registerStoreDayScope` hay `registerStoreDaySource`. Hệ quả:

| Nguồn | Hôm nay thực sự xảy ra |
|---|---|
| POS | Chờ ở hàng riêng của module POS (`cho_ghi_so`), chốt ngày thì nộp. Cổng Kernel không tham gia |
| Open Kiot | Nằm chờ nhờ **chế độ duyệt**. Kế toán bấm ghi thì vào sổ ngay, dù chưa chốt ngày |
| Open CRM | Sẽ giống Open Kiot nếu gửi bây giờ |
| Đóng ngày qua API | Không có nguồn số liệu ⇒ luôn "thiếu nguồn" ⇒ không đóng được |

**Không được bật cổng bằng cách đăng ký hàm phạm vi POS có sẵn.** `chotNgay` của POS vẫn nộp từng chứng từ và sẽ bị cổng từ chối (BL-30-CONG-GHI-SO §8). Bật cho `cake` phải không kéo theo `pos:`. Đó là lý do đợt 1 tách phạm vi theo nguồn trước khi bật bất cứ gì.

## 3. Luồng

```text
Open CRM                         Open-Kế toán
  hỏi phễu  ───────────────────▶ đang áp? giữ đủ ba loại? chi nhánh nào, từ ngày nào
  gửi đơn, phiếu thu, phiếu trả ▶ 1. nguồn, tiền tố, loại, chi nhánh, ngày  → sai: từ chối, không lưu
                                  2. phiên bản, nội dung (luật sẵn có)        → trùng: unchanged · lùi: 409
                                  3. khách                                    → chưa chắc: chờ, KH-HOLD
                                  4. ngày                                     → chưa đóng: chờ, SD-HOLD
                                                                                đã đóng: chờ, SD-LATE, ngày phải kiểm lại
  gửi bảng kê ngày ────────────▶ 5. so bảng kê với chứng từ đã nhận
                                  6. người có quyền đóng phần ngày Open CRM
                                  7. chuyển sổ: đơn → trả → thu; sổ cái, công nợ, kho đổi ở bước này
  hỏi lại kết quả ◀───────────── posted / lỗi kèm lý do
```

Bước 3 đứng trước bước 4 vì sai khách là lỗi nặng nhất với đơn ghi nợ. Một chứng từ có thể vướng cả hai; khi đó trả mã khách, vì đó là việc phải làm trước.

## 4. Phạm vi theo nguồn

Kernel giữ một danh sách. Mỗi nguồn một mục, khai sau không đè mục khác:

```ts
// packages/kernel/src/modules/store-day/sources.ts (bản thiết kế; khác mã ở đoạn dưới khối này)
interface HeldSource {
  source: string;                     // 'cake'
  prefixes: Record<string, DocType>;  // 'cake.order:' → sale, 'cake.receipt:' → customer_payment, 'cake.return:' → sale_return
  dayPart: string;                    // phần ngày: 'cake'; '' = ngày của quầy (POS, Kiot)
  hold: 'all' | 'counter-policy';     // 'all' = giữ cả đơn nợ, phiếu thu, đơn muộn; 'counter-policy' = luật quầy hôm nay
  windows(trx, tenantId): Promise<{ branchCode: string; from: string; until: string | null }[] | null>; // null = chưa bật
}
```

<!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1: chỗ mã khác bản thiết kế -->
Mã đợt 1 khác khối trên ba chỗ. `windows` không nằm trong mục khai: ứng dụng đăng ký hàm đọc riêng bằng `registerHeldSourceWindows(source, fn)`. Danh sách chỉ nhận `hold: 'all'`; quầy vẫn đi đường `registerStoreDayScope`, Kiot thêm vào sau. `sourceSystem` phải đúng `cake`, bỏ trống cũng bị từ chối.

| Luật | |
|---|---|
| Một chứng từ thuộc đúng một nguồn | Tiền tố chồng nhau ⇒ ứng dụng không khởi động |
| Kernel biết sẵn `cake` là nguồn phải giữ | Quên đăng ký hàm đọc cấu hình ⇒ coi như chưa bật ⇒ **từ chối**, không cho qua |
| Đã bật mà cấu hình đọc lỗi | **Giữ chờ và báo**, theo STORE-DAY §7 dòng 16 |
| Mọi hàm của ngày nhận thêm `dayPart` | khoá ngày, gom chứng từ, mốc dữ liệu, cấp lần chuyển, huỷ |
| Cách gọi cũ | `registerStoreDayScope(fn)` giữ nguyên, tương đương `dayPart: ''`, `hold: 'counter-policy'` |

**Vì sao không suy luật giữ từ nội dung chứng từ:** với quầy, "trả thiếu" nghĩa là bán nợ, ghi ngay là đúng. Với CRM, trả thiếu là chuyện thường của đơn COD. Cùng một dấu hiệu, hai nghĩa, nên phải theo nguồn.

**Kiot sau này** vào cùng danh sách với `dayPart: ''`, `hold: 'counter-policy'` và thêm các việc KT-MOI-D-3, 4, 6 của Kiot. Tài liệu này không làm thay các việc đó.

## 5. Phần ngày riêng

Khoá ngày hôm nay là sổ × chi nhánh × ngày. Thêm một cột **phần ngày** vào khoá.

| | Chung một dòng ngày | **Phần ngày riêng (chọn)** | Bắt CRM dùng chi nhánh riêng |
|---|---|---|---|
| Cửa hàng trưởng ký ngày quầy | Kéo cả đơn CRM vào sổ dù chưa ai kiểm | Không đụng CRM | Không đụng |
| Đơn CRM tới muộn | Dừng chuyển sổ của quầy | Chỉ ngày CRM phải kiểm lại | Không đụng |
| Thiếu bảng kê CRM | Quầy không đóng được | Quầy đóng bình thường | Không đụng |
| Kho | Chung | Chung | Tách kho, mỗi đơn online phải chuyển kho |
| Giá phải trả | Không migration | Một cột, một chỉ mục | Không migration, nhưng cửa hàng phải đổi cách làm |

Ví dụ: ngày 05/01 chi nhánh A bán quầy 10.000.000đ và CRM 1.500.000đ. 21:00 cửa hàng trưởng đóng ngày quầy ⇒ sổ nhận 10.000.000đ. CRM còn một đơn chưa rõ khách ⇒ 1.500.000đ vẫn chờ. Hôm sau sửa xong, đóng phần CRM ⇒ sổ nhận thêm 1.500.000đ, đề ngày 05/01.

"Ngày của chi nhánh đã xong" trên màn = **mọi** phần ngày có chứng từ đã đóng và ghi đủ. Đây là phép đọc, không lưu thêm trạng thái. Điểm này thay câu "gộp theo cửa hàng × ngày" của 06 §5.2 đối với nguồn không quầy.

**Migration** (`db/migrations/0283_store_day_phan_ngay.sql`): bảng `store_days` thêm `phan_ngay text NOT NULL DEFAULT ''` và `bang_ke jsonb NOT NULL DEFAULT '[]'`; chỉ mục duy nhất thành (`tenant_id`, `branch_id`, `business_date`, `phan_ngay`). Không đổi bảng sổ cái, không đổi dòng đã có, không thêm bảng. RLS của bảng giữ nguyên.

## 6. Ngày không có quầy, không có ca

**Ngày kinh doanh** = phần ngày của `docDate` do nguồn gửi: ngày bàn giao (đơn), ngày tiền về (phiếu thu), ngày nhận lại hàng (phiếu trả). Kế toán không tự tính lại theo giờ máy chủ.

**Bảng kê ngày** thay cho danh sách ca. Nguồn gửi lên đường `retail/facts` của hợp đồng (đề xuất, chưa có mã):

```json
{
  "kind": "day_manifest", "factKey": "cake.day:CN01-2027-01-05", "version": 1,
  "branchCode": "CN01", "businessDate": "2027-01-05",
  "data": {
    "generatedAt": "2027-01-05T22:05:00+07:00",
    "groups": [ { "by": "channel", "code": "ZALO",
      "sales":   { "count": 2, "total": 565000, "docKeys": ["cake.order:A", "cake.order:B"] },
      "returns": { "count": 0, "total": 0, "docKeys": [] } } ],
    "receipts": [ { "channel": "ZALO", "method": "CK",
      "count": 1, "total": 320000, "docKeys": ["cake.receipt:C"] } ],
    "docVersions": { "cake.order:A": 1, "cake.order:B": 2, "cake.receipt:C": 1 }
  }
}
```

- Tiền thu để nhóm riêng, vì tiền thu hôm nay thường của đơn hôm trước.
- `docVersions` là bắt buộc: thiếu nó thì Kế toán giữ bản cũ mà vẫn đếm đủ.
- Lưu ở cột `bang_ke` của phần ngày; bản mới thêm vào, bản cũ giữ lại. Chưa cần bảng riêng.

**So khớp.** Mỗi lệch là một phát hiện chặn, sai số cho phép bằng 0, không bù trừ:

| Lệch | Ví dụ | Người dùng thấy |
|---|---|---|
| Chưa có bảng kê | — | "Open CRM chưa gửi bảng kê ngày 05/01" |
| Thiếu chứng từ | kê 3 đơn 885.000đ, nhận 2 đơn 565.000đ | nêu đúng mã đơn thiếu, 320.000đ |
| Khác phiên bản | kê B bản 2, nhận B bản 1 | "đơn B cần gửi lại bản 2" |
| Thừa chứng từ | nhận D, bảng kê không có | "bảng kê cũ hơn chứng từ, chờ bản mới" |
| Khác tổng tiền | cùng số đơn, lệch 1.000đ | nêu hai con số |
| Chưa rõ khách | một đơn `KH-HOLD` | mở đơn đó để chọn khách |
| Phiếu trả mà đơn gốc chưa ghi sổ | đơn gốc ở ngày trước chưa đóng | "đóng ngày 04/01 trước" |
| Nghi trùng lần thu | `IN-BIZ-010` sẵn có | xác minh trước khi đóng |

Thiếu so với bảng kê thì **không ai được vượt** (STORE-DAY §7 dòng 18). Ngày không bán: bảng kê 0 đơn kèm `noSaleReason`. Không gửi gì là "chưa biết", không phải 0. Ngày không có chứng từ và không có bảng kê thì hiện "chưa biết", không có gì để chuyển sổ, không chặn ngày khác.

**Ai đóng.** Người, không phải máy, và không phải Open CRM:

| Việc | Quyền (dùng lại, không thêm) |
|---|---|
| Xem ngày, phát hiện | `documents:read` |
| Đóng phần ngày Open CRM | `pos:close-day` tại chi nhánh đó |
| Mở lại | `pos:close-day-reopen`, bắt buộc lý do |
| Chọn khách cho `KH-HOLD` | quyền sửa đối tượng đang có |
| Bật, tắt nguồn | `settings:write`, có lý do, vào nhật ký |
| Gửi chứng từ, bảng kê, hỏi phễu | khoá của nguồn, `documents:write` |

Nghĩa vụ `pos.close-day` chỉ sinh cho chi nhánh từng mở ca, nên chi nhánh chỉ bán qua CRM không có việc để ký. Đợt 3 dùng API đóng ngày đang có, thêm tham số phần ngày. Đợt 5 thêm nghĩa vụ riêng cho nguồn không quầy để có nhắc việc; khai ở phân hệ Kế toán, tắt tới khi có nguồn bật. Người nghe `core.duty.signed` của POS chỉ làm việc với `phan_ngay = ''`.

## 7. Khách

Áp cho `cake` trước. Kiot và POS giữ cách nhận khách hiện nay.

Hàm thuần `decidePartner` (đề xuất, chưa có mã) dùng chung cho tiền kiểm và cửa nạp. Dừng ở dòng khớp đầu tiên:

| # | Điều kiện | Kết quả | Mã |
|---|---|---|---|
| 1 | Không có `partner.code` | Từ chối, nêu trường `partner.code` | `IN-MD-007` (đã đặt tên sẵn: bán nợ không có đối tượng) |
| 2 | Kế toán đã từng chọn cho cặp (nguồn, mã gửi) | Dùng lựa chọn đó | — |
| 3 | Mã đang dùng, là khách, số máy và MST không trái | Khớp | — |
| 4 | Mã cũ còn hiệu lực ở ngày chứng từ | Khớp vào đối tượng hiện hành | — |
| 5 | Mã là nhà cung cấp, đã ngừng, hoặc số / MST trái nhau | **Chờ** | `IN-MD-008` |
| 6 | Mã chưa có; số hoặc MST trùng đúng một đối tượng | **Chờ**, gợi ý đối tượng đó | `IN-MD-009` |
| 7 | Mã chưa có; trùng từ hai đối tượng | **Chờ**, liệt kê | `IN-MD-010` |
| 8 | Mã chưa có, không trùng gì | Khách mới; tạo lúc ghi sổ | — |

- Trùng **tên** không bao giờ là căn cứ.
- Chứng từ đang chờ **không tạo, không sửa** đối tượng nào. Lúc ghi sổ chỉ điền chỗ trống, không ghi đè.
- Lúc chuyển sổ xét lại một lần: danh mục có thể đã đổi trong khi chờ.
- **Người xử lý:** kế toán công nợ, hoặc người có quyền sửa đối tượng ở chi nhánh. Chọn *đúng khách này*, *khách mới*, hoặc *sai mã, trả về nguồn*. Lựa chọn lưu ở `entity_codes` loại `external:cake`, đơn sau tự qua.
- `extra.customer` (`basis`, `contact.id`) chỉ là dấu vết để mở lại hồ sơ ở CRM. Kế toán không dùng làm khoá.
- Khách ghép hay tách ở CRM không đổi chứng từ đã gửi. Gán nhầm người thì CRM gửi phiên bản mới, có người bấm, có lý do.

Ví dụ: danh mục có `KH0007`, số 0900000001. CRM gửi mã `CAKE-01X`, cùng số đó, đơn 324.000đ ⇒ dòng 6, chờ, gợi ý `KH0007`. Kế toán chọn ⇒ đơn hết `KH-HOLD`, còn `SD-HOLD`. Đơn sau mang `CAKE-01X` tự khớp.

## 8. Hỏi trạng thái phễu

<!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã: reason, reasonDetail, nguồn đã tắt -->
`GET /api/v1/retail/sources/:source` (với Open CRM là `cake`), chỉ đọc, quyền `documents:write`, không có dữ liệu bán hàng:

```json
{ "source": "cake", "funnel": "active",
  "holds": ["sale", "sale_return", "customer_payment"],
  "branches": ["CN01"], "since": "2027-01-05",
  "windows": [ { "branchCode": "CN01", "from": "2027-01-05", "until": null } ],
  "reason": null, "reasonDetail": null }
```

Sổ được hỏi là sổ của khoá gọi; tham số không chọn được sổ khác.

- `funnel`: `active` · `closing` (đã hẹn ngày tắt, còn ngày phải đóng) · `off`. Chỉ `active` mới gửi chứng từ mới.
- `holds` lấy từ **chính phạm vi cổng đang dùng**, không phải từ cấu hình chép lại. Đọc cấu hình lỗi ⇒ không bao giờ `active`.
- `since` là ngày sớm nhất trong `windows`; bên gửi phải xét theo từng chi nhánh.
- Nguồn lạ ⇒ `off`, không phải 404, để bên gọi không phải đoán.
- Không `active` thì `reason` là mã, `reasonDetail` có `message`, `hint`, `help_code`:

| `reason` | Khi nào | `windows` |
|---|---|---|
| `RETAIL_SOURCE_CLOSING` | Mọi khoảng đã có ngày cuối, và ngày cuối chưa qua hoặc còn chứng từ chưa ghi sổ | Có |
| `RETAIL_SOURCE_OFF` | Chưa bật, hoặc đã tắt và hết việc | Khoảng cũ, nếu có |
| `RETAIL_SOURCE_CONFIG_BROKEN` | Cấu hình sai khuôn hoặc đọc lỗi | Rỗng |
| `RETAIL_SOURCE_TRIAL_ONLY` | Sổ thật, khi chưa có đợt 4 (§14) | Rỗng |
| `RETAIL_SOURCE_UNKNOWN` | Kế toán không giữ sổ theo nguồn này | Rỗng |

- `active` kể cả khi khoảng bắt đầu từ ngày mai: bên gửi so ngày chứng từ với `windows` của đúng chi nhánh.
- **Nguồn đã tắt vẫn nhận chứng từ có ngày nằm trong khoảng đã bật** (chủ dự án chốt 2027-01-02). Chứng từ đó được giữ chờ và phễu trở lại `closing` tới khi ngày đó được đóng và chuyển sổ.

**Hỏi rồi mới gửi vẫn có khe:** phễu tắt đúng lúc giữa hai lời gọi. Vì vậy cửa nạp luôn tự kiểm lại (§9). Câu hỏi chỉ giúp CRM hiện đúng trạng thái và khỏi gửi vô ích.

## 9. Trả lời và mã lỗi

| Tình huống | HTTP · `status` | Mã | Lưu? | CRM nên làm |
|---|---|---|---|---|
| Nhận, chờ đóng ngày | 200 · `pending` | `data.error.code = SD-HOLD` | Có | Hiện "Chờ đóng ngày" |
| Nhận, chưa rõ khách | 200 · `pending` | `KH-HOLD` | Có | Hiện "Kế toán đang xác định khách", không gửi lại |
| Nhận, ngày đã đóng | 200 · `pending` | `SD-LATE` | Có | Hiện "Ngày đã đóng, chờ kế toán kiểm lại"; gửi bảng kê bản mới |
| Gửi lại đúng bản đang chờ | 200 · `unchanged` | kèm mã đang chờ như trên | Không thêm | Không làm gì |
| Nguồn chưa bật, sai chi nhánh, ngoài khoảng ngày | 409 | `RETAIL_SOURCE_NOT_ACTIVE`, `reason`: `off` · `branch` · `before` · `after` | **Không** | Dừng gửi, hỏi lại phễu |
| Nguồn, tiền tố, loại không khớp nhau | 400 | `VALIDATION_ERROR`, nêu trường | Không | Sửa dữ liệu |
| Phiên bản thấp hơn | 409 `CONFLICT` (sẵn có) | — | Không | Bỏ bản cũ |
| Cùng phiên bản, khác nội dung | 409 `IN-BIZ-005` (sẵn có) | — | Không | Tăng phiên bản |
| Kế toán bấm ghi lẻ | 409 `STORE_DAY_TRANSFER_REQUIRED` (sẵn có) | — | Không đổi | — |

Mã riêng của lỗi 409 nằm ở `error.details`, cùng cách `storeDay` đang dùng, và đủ `code`, `message`, `hint`, `help_code`. Hai lỗi 409 phải phân biệt bằng mã, không bằng số HTTP. Trường `data.error` là thêm cho `cake`; trả lời cho POS và Kiot giữ nguyên.

Tiền kiểm (`preflight`) dùng cùng hàm với cửa nạp (R-INTAKE-4).

## 10. Muộn, sửa, huỷ, trả

| Việc | Ngày chưa đóng | Ngày đã đóng |
|---|---|---|
| Chứng từ mới | `SD-HOLD` | `SD-LATE`; phần ngày CRM cần kiểm lại; đóng lại ⇒ lần chuyển mới lấy đúng chứng từ này |
| Phiên bản mới | Thay bản chờ | Như trên. Sổ vẫn theo bản cũ tới lần chuyển mới, lúc đó đảo bản cũ và ghi bản mới trong một giao dịch |
| Phiên bản mới **đổi ngày** | Chuyển sang ngày mới | Cả ngày cũ lẫn ngày mới đều phải kiểm lại |
| Huỷ, chưa từng ghi sổ | Huỷ luôn, không bút toán | Huỷ luôn; ngày kiểm lại |
| Huỷ, đã ghi sổ | — | Vào "Chờ huỷ" của ACC14 dù loại chứng từ đặt tự động; kế toán quyết |
| Trả hàng | Phiếu trả ở ngày nhận lại hàng | Không mở lại ngày của đơn gốc |
| Thu trước khi giao | Chờ ở ngày thu; ghi sổ thành khách trả trước; đơn vào sổ thì tự ghép | Như chứng từ mới |
| Kỳ đã khoá | Lần chuyển báo lỗi từng chứng từ, không tự mở kỳ | Như bên trái |

Khác quầy ở một điểm: đơn muộn của quầy được **ghi ngay** rồi kiểm lại (dòng 4). Đơn muộn của CRM **chờ**. Ví dụ ngày 05/01 đã đóng với 1.500.000đ, 9:00 hôm sau tới thêm đơn 400.000đ đề ngày 05/01: theo luật quầy sổ nhảy lên 1.900.000đ ngay lúc 9:00 khi chưa ai kiểm; theo luật này sổ giữ 1.500.000đ tới khi đóng lại. Chọn vậy vì chủ dự án đã quyết "trước khi ghi sổ".

**Thứ tự ghi trong một lần chuyển:** đơn bán, phiếu trả, phiếu thu; cùng loại thì theo thứ tự nhận. Nếu phiếu trả ghi trước đơn gốc thì liên kết bút toán với đơn gốc bị mất.

## 11. Quyền dữ liệu và pháp nhân

- **Sổ là pháp nhân** (P-0, [ADR-0039](../../adr/ADR-0039-moi-so-la-mot-phap-nhan.md)). `tenant_id` chỉ là khoá kỹ thuật. Chứng từ vào sổ nào do **khoá API** quyết, không do trường nào trong thân. Trường lạ trong thân như mã đơn vị bị bỏ qua.
- Mỗi sổ cấp cho Open CRM một khoá riêng. Hai pháp nhân dùng chung một Open CRM thì hai khoá, hai phễu, hai lịch đóng ngày.
- `phan_ngay`, mã nguồn, mã chi nhánh không được dùng để suy ra pháp nhân.
- RLS `FORCE` của ba bảng Store Day áp cho cột mới không cần đổi luật. Ca thử: khoá của sổ 2 không thấy, không đóng, không ghi đè ngày và bảng kê của sổ 1.
- Trả lời phễu không lộ số đơn, tiền hay tên khách.

## 12. Ảnh hưởng báo cáo

| | Trước khi đóng ngày | Sau khi chuyển sổ |
|---|---|---|
| Doanh thu, thuế, giá vốn | Chưa có | Có, đề ngày chứng từ |
| Công nợ 131 | Chưa có đơn CRM | Có |
| Tồn kho ở sổ | **Chưa trừ** hàng đã giao | Trừ |
| ACC14 | Thấy chứng từ, mã chờ | Đã ghi |

Ví dụ một đơn COD 324.000đ (giá trước thuế 300.000đ, thuế 8 % là 24.000đ, giá vốn 200.000đ), giao 05/01, tiền về tài khoản 06/01. Số tài khoản là minh hoạ, theo cấu hình của sổ:

| Lúc | Sổ cái |
|---|---|
| 05/01, nhận đơn | Không có bút toán |
| Đóng ngày 05/01 | Nợ 131 324.000 / Có 511 300.000, Có 3331 24.000; Nợ 632 200.000 / Có 156 200.000 |
| 06/01, nhận phiếu thu | Không có bút toán; nợ khách vẫn 324.000 |
| Đóng ngày 06/01 | Nợ 112 324.000 / Có 131 324.000; nợ khách 0 |

Ba việc phải báo cho người dùng:
1. Báo cáo ở Kế toán trong ngày ghi rõ "chưa gồm 2 đơn, 565.000đ của Open CRM đang chờ đóng ngày" và dẫn tới danh sách.
2. Ai bán dựa vào tồn của Kế toán phải trừ thêm hàng CRM đã giao chưa ghi sổ. Open CRM tự làm phép trừ này ở màn của mình.
3. Trước khi khoá kỳ phải thấy còn bao nhiêu chứng từ CRM chờ trong kỳ. Chưa kiểm màn khoá kỳ hiện có làm việc này chưa; kiểm ở đợt 3.

## 13. Bật, tắt giữa chừng, lùi

<!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã: API bật / tắt, nơi lưu, hai cửa đua -->
**Bật.** `POST /api/v1/ke-toan/retail-sources/:source/enable` với `branchCode`, `reason`, `from` (tuỳ chọn). Khoá cấu hình `bizcity.ke_toan.retail_sources` <!-- [2027-01-02 06:54 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đổi gạch ngang thành gạch dưới: khoá cấu hình của lõi không nhận gạch ngang -->, lưu ở `tenants.settings.retail_sources`, ghi cho từng nguồn, từng chi nhánh một hoặc nhiều khoảng ngày. Không có khoá = tắt. Ngày bắt đầu sớm nhất là hôm nay, mặc định ngày mai; không kéo dữ liệu cũ.

Khoảng mới phải sau ngày cuối của khoảng trước ở cùng chi nhánh. Gọi bật khi đang bật thì không đổi gì.

**Tắt.** `POST /api/v1/ke-toan/retail-sources/:source/disable` với `branchCode`, `reason`, `until` (tuỳ chọn, trống = sớm nhất được phép). Đặt ngày cuối, không xoá dòng:

1. Ngày cuối không được sớm hơn hôm nay hoặc ngày chứng từ lớn nhất đã nhận, lấy ngày muộn hơn.
2. Phễu chuyển `closing`: chứng từ có ngày trong khoảng vẫn nhận, vẫn giữ. Ngày sau khoảng bị từ chối.
3. Đóng và chuyển sổ nốt các ngày còn chờ theo luật cũ.
4. Hết ngày chờ thì phễu thành `off`.

Tắt **không bao giờ** nhả chứng từ đang chờ ra chế độ tự động. Ví dụ tắt ngày 10/01 khi còn 7 đơn 2.100.000đ chờ: bảy đơn giữ nguyên, sổ không đổi; đơn đề ngày 11/01 nhận `RETAIL_SOURCE_NOT_ACTIVE`.

Tắt trước ngày bắt đầu khi chưa nhận gì: khoảng đó không nhận ngày nào, dòng vẫn còn để tra.

**Đua.** Cửa nạp đọc cấu hình dưới khoá chia sẻ của đơn vị tới hết giao dịch, bật / tắt lấy khoá độc quyền. Lệnh tắt vì vậy chờ chứng từ đã qua cửa và tính cả ngày của nó; chứng từ tới sau lệnh tắt thấy ngày cuối mới.

**Đổi sang sổ khác** (chủ dự án chốt 2027-01-02) chỉ áp từ ngày hôm sau: sổ cũ đặt ngày cuối là hôm nay, sổ mới bật từ ngày mai (mặc định). Hai sổ không nhìn thấy nhau nên máy chủ không tự chặn được việc sổ mới bật từ hôm nay; bên đổi kết nối ở Open CRM phải giữ luật này.

**Vết.** Mỗi lần đổi ghi vào nhật ký: người, lúc, lý do, khoảng trước và sau. Cấu hình sai khuôn thì không bật, không tắt, không ghi đè.

**Lùi mã.** Đợt 1, 2 chưa bật cho ai nên lùi không mất gì. Đã có chứng từ `SD-HOLD` của `cake` thì **không lùi về bản không biết nguồn `cake`**: bản cũ sẽ cho kế toán ghi lẻ. Muốn lùi phải tắt theo bốn bước trên rồi đóng hết ngày. Bản cũ cũng cần chỉ mục duy nhất ba cột; đưa chỉ mục này về chỉ được khi không còn dòng `phan_ngay` khác rỗng.

**Hợp đồng và tài liệu** sửa cùng PR này, ở mức đề xuất: [hợp đồng nguồn bán](../../contracts/BIZCITY-RETAIL-SOURCE-v1.md) 1.1.0-draft (§2, §5, §6, §7), [06](../../framework/06-NGUON-BAN-HANG.md) §3.2 và §5.2, [STORE-DAY §7](STORE-DAY.md) mục Open CRM.

## 14. Chia đợt

Mỗi đợt một PR, test đỏ trước, ở `apps/api/test/nguon-crm-*.test.ts`.

| Đợt | Người dùng có gì | Tệp sửa (tệp mới ghi rõ "chưa có") | Mức Kernel |
|---|---|---|---|
| **Đ1 — cổng theo nguồn, tắt** | Chưa đổi gì; chứng từ `cake.` bị từ chối có lý do thay vì lọt vào sổ | `packages/kernel/src/modules/store-day/{gate,day,transfer}.ts`, `sources.ts` (chưa có); `packages/kernel/src/modules/documents/document.service.ts` (xin nhường: một lời gọi trước khi tìm khách, thứ tự cổng / duyệt cho `cake`, mã chờ trong trả lời, nhánh huỷ); `packages/kernel/src/modules/intake/preflight.ts`; migration phần ngày | K2 |
| **Đ2 — bật được, hỏi được** | Quản trị bật cho một chi nhánh; CRM hỏi được phễu; đơn giữ ở ACC14 với mã rõ | `apps/api/src/phan-he/ke-toan/nguon-ban/{khoang-ngay,routes}.ts`; `docs/contracts/bizcity-settings.registry.json` (xin nhường); `apps/api/src/phan-he/ke-toan/index.ts`; `packages/kernel/src/modules/store-day/{gate,sources}.ts` (hỏi phạm vi của nguồn) <!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 --> | K1 |
| **Đ3 — bảng kê, đóng ngày, chuyển sổ** | Đóng phần ngày Open CRM qua API, thấy đúng đơn thiếu; sổ nhận đủ | `apps/api/src/phan-he/ke-toan/dong-ngay/{routes,nguon,contract,theo-nghia-vu}.ts`; `nguon-ban/bang-ke.ts` (chưa có) | K1 |
| **Đ4 — khách** | Đơn chưa rõ khách chờ riêng; chọn một lần, lần sau tự qua | `packages/kernel/src/modules/documents/partner-decision.ts` (chưa có); một lời gọi ở `document.service.ts`; hàm "chỉ điền chỗ trống" ở `partner.repository.ts` | K2 |
| **Đ5 — màn và nhắc việc** | BH31 có bộ lọc Nguồn, ô bảng kê, danh sách đơn thiếu; ACC14 chọn khách; nghĩa vụ đóng ngày | `modules/pos/web/screens/ChotNgayPage.tsx`, `apps/web/src/features/documents/**` (của dòng khác, cần thoả thuận); mockup được duyệt trước | không đụng Kernel |
| **Đ6 — thử thật** | Một chi nhánh chạy thử | Chỉ cấu hình và bằng chứng | — |

Đ4 phải xong **trước khi bật thật** (Đ6), dù Đ2 đã có nút bật: thiếu Đ4 thì khách mơ hồ vẫn bị tạo trùng. Tới lúc đó phễu trả `off` cho mọi sổ ngoài môi trường thử. <!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — rào bản thử --> **Bản thử** là bản cài có `ENV_LABEL` (bản thật để trống, [DEPLOY](../../ops/DEPLOY.md) §2) hoặc đang chạy bộ thử. Ở sổ thật: phễu `off` với lý do `RETAIL_SOURCE_TRIAL_ONLY`, không bật được, chứng từ mới bị từ chối; tắt vẫn được và chứng từ đang chờ vẫn chờ. Rào nằm ở một hàm, `laBanThu` trong `nguon-ban/khoang-ngay.ts`; gỡ khi đợt 4 xong.

<!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1: hai việc để lại -->
**Đợt 1 để lại hai việc.** (1) ~~Lời gọi ở `preflight.ts`~~ <!-- [2027-01-02 06:43 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 nối tiền kiểm --> xong ở đợt 2: nút Kiểm thử báo cùng lý do với cửa nạp. (2) Mã riêng trong danh mục IN-* cho "nguồn chưa bật": danh mục là tệp của dòng khác, hàm trên tạm dùng `IN-BIZ-003`.

### Thứ tự bật

1. Đ1 và Đ2 vào `main`, không sổ nào bật. Chạy lại toàn bộ bộ thử Store Day và chốt ngày của POS: **không sửa dòng test cũ nào**.
2. Đ3, Đ4. Chạy sáu ca chung với hai bản cài thật, dữ liệu giả.
3. Một chi nhánh thử, từ ngày mai. Tối thiểu năm ngày liền đóng đủ.
4. Mới bật gửi ở Open CRM cho chi nhánh đó.

Không bước nào đăng ký phạm vi `pos:` hay `kiot.`.

### Test đỏ trước

| Mã | Ca | Mong đợi | Đợt |
|---|---|---|---|
| CRM-01 | Đơn COD 324.000đ, chế độ tự động **và** chế độ duyệt | `SD-HOLD`; 0 bút toán, 0 dòng kho; đóng ngày ⇒ đúng bút toán ở §12 | Đ1, Đ3 |
| CRM-02 | Phiếu thu ngày hôm sau | Chờ ở phần ngày 06/01; nợ khách vẫn 324.000đ tới khi đóng 06/01 | Đ1, Đ3 |
| CRM-03 | Phiếu thu tới trước đơn | Không lỗi, không ghi trùng; đơn vào sổ thì nợ về 0 | Đ3 |
| CRM-04 | Đăng ký `cake` cạnh phạm vi `pos:` và chứng từ `kiot.` | Cùng kết quả từng byte như khi không có `cake`: trạng thái, mã, bút toán, dòng ngày, trả lời API | Đ1 |
| CRM-05 | Tắt phễu khi còn đơn chờ | API trả `closing` rồi `off`; đơn ngày sau bị từ chối, không lưu; đơn cũ không tự ghi | Đ2 |
| CRM-06 | Gửi lại 100 lần, tuần tự và song song, trước và sau khi ghi | Một chứng từ, một bộ bút toán; `unchanged` kèm đúng mã chờ | Đ1, Đ3 |
| CRM-07 | Mọi đường ghi G1–G8 của BL-30-CONG-GHI-SO §1 | Không đường nào ghi được đơn `cake` chưa đóng ngày | Đ1 |
| CRM-08 | Chưa đăng ký hàm đọc cấu hình / cấu hình hỏng | Từ chối / giữ chờ và báo; không bao giờ ghi | Đ1 |
| CRM-09 | Đóng ngày quầy cùng chi nhánh, cùng ngày | Không chứng từ `cake` nào vào lần chuyển; đơn CRM muộn không đổi ngày quầy | Đ1, Đ3 |
| CRM-10 | Đơn muộn, sửa, đổi ngày, huỷ, trả | Từng dòng của §10 | Đ3 |
| CRM-11 | Từng dòng lệch của §6 | Không đóng được, nêu đúng mã chứng từ | Đ3 |
| CRM-12 | Tám dòng của §7 | Đúng kết quả; chứng từ chờ không đổi bảng đối tượng | Đ4 |
| CRM-13 | Hai sổ, hai khoá | Không thấy, không đóng, không ghi chéo | Đ2, Đ3 |
| CRM-14 | Sai tiền tố, sai nguồn, `cake.quote:` | 400, nêu trường, không lưu | Đ1 |

CRM-01…06 là sáu ca chung với Open CRM.

**Hồi quy bắt buộc, chạy nguyên bản:** `bl-30-cong-ghi-so`, `bl-30-cong-ghi-so-lon`, `bl-30-hoi-tu`, `bl-30-hop-dong`, `bl-30-cua-hang-truong`, `bl-30-mo-hinh-dong-ngay`, `bh31-store-day-rt-b1`, `bh31-store-day-rt-b3`, `pos-chot-ngay`, `l1-c18`, `l1-c20`, `l1-c22`, `l1-c26` trong `apps/api/test/`.

### Xong khi

1. CRM-01…14 đạt trên PostgreSQL thật; không `skip`.
2. Bộ hồi quy đạt, không sửa test cũ; bút toán của POS và Kiot không khác (R-KER-5).
3. Sáu ca chung chạy với Open CRM thật, đọc số từ bảng chứng từ và sổ cái, không tính "trả 200".
4. Phiếu NT-BH-153 được bộ phận Kế toán đánh Đạt.

## 15. Việc chạm người khác

| Tệp | Ai giữ (`CLAIMS.md`) | Cách chia |
|---|---|---|
| `document.service.ts` | HT12-CHUAN + KHUNG-ERP | Xin nhường tạm ở PR giữ chỗ của Đ1 và Đ4; chỉ bốn điểm gọi, luật nằm ở tệp riêng |
| `bizcity-settings.registry.json` | NT-KHO-018 | Xin nhường tạm ở Đ2, thêm một khoá |
| BH31, ACC14 thẻ Chờ Store Day, sợi Store Day | STORE-DAY-RT · BH31 | Đ5 do người giữ làm, hoặc nhường từng tệp; Đ1–Đ4 không chạm màn |
| Việc KT-MOI-D-1…7 của Kiot | Chưa ai giữ | Đ1 làm phần chung của KT-MOI-D-1 (danh sách nguồn × loại). Phần riêng của Kiot không làm ở đây |
| `ownDocument` nhận `<app>.<loại>:` | Lõi, đã có ở bản thử 0.9.19 | Không viết lại. Tới khi ghim bản đó, Open CRM dùng khoá thường |

## 16. Chủ dự án đã trả lời (2027-01-02)
<!-- [2027-01-02 12:45 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chủ dự án trả lời Q-CRM-1, Q-CRM-2 -->

| # | Câu | Chốt | Phương án không chọn | Dùng ở |
|---|---|---|---|---|
| Q-CRM-1 | Cửa hàng có cả quầy và Open CRM: đóng hai phần riêng, hay ký chung một lần? | **Riêng** (§5). Ngày 05/01: quầy 10.000.000đ vào sổ tối nay dù 1.500.000đ của CRM còn chờ khách | Ký chung: bớt một lần bấm, nhưng một đơn CRM lỗi giữ cả 11.500.000đ, và quầy không còn "không đổi" | Đ1 (migration) |
| Q-CRM-2 | Khách chưa từng có ở Kế toán, không trùng số hay MST với ai: tự tạo, hay cũng chờ người xem? | **Tự tạo** lúc ghi sổ. Ngày 50 đơn, 30 khách mới ⇒ 0 việc tay; chỉ đơn có dấu trùng mới chờ | Chờ hết: 30 lần bấm mỗi ngày, ngày không đóng được tới khi bấm xong | Đ4 |

**Không hỏi lại**, vì suy ra từ quyết định đã có; gộp tài liệu này là đồng ý: giữ cả đơn nợ và phiếu thu; đơn muộn chờ thay vì ghi ngay; không ai vượt khi thiếu đơn; mặc định tắt; chưa bật thì từ chối; dùng lại quyền đang có.

**Ngoài phạm vi, chờ bên CRM chốt:** phí giao hàng khách trả, tiền thu hộ hãng giữ. Khuôn hiện có không mất dữ liệu: phí chưa chốt thì CRM chưa gửi đơn có phí.
