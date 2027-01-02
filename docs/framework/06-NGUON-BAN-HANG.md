# 06 · Nguồn bán hàng: nối OpenPOS, Kiot, CRM và ứng dụng khác vào Kế toán
<!-- [2026-12-31 04:26 PM Johnny Chu - Chu Hoàng Anh] NGUON-BAN-HANG — phân tích hiện trạng và đề xuất hợp đồng chung cho mọi ứng dụng bán hàng -->
<!-- [2026-12-31 04:58 PM Johnny Chu - Chu Hoàng Anh] NGUON-BAN-HANG — ghi ba quyết định của chủ 31/12: lõi nhận <app>.<loại>:, đổi tên menu, màn Store Day luôn có -->

> **Trạng thái:** ba câu ở §9 chủ dự án đã chốt 31/12/2026; phần còn lại là đề xuất. Phần "Hiện trạng" đọc từ mã trên `main` ngày 31/12/2026; phần "Đề xuất" chưa có mã.
> **Dành cho:** người làm open-ketoan, open-kiot, open-pos và ứng dụng muốn gửi bán hàng sang Kế toán.
> **Hợp đồng chuẩn cho người nối ứng dụng:** [`bizcity_retail_source@1`](../contracts/BIZCITY-RETAIL-SOURCE-v1.md)
> **Dựa trên:** [cửa nạp](../contracts/BIZCITY-LEDGER-INTAKE-v1.md) · [app ngoài](../api/ung-dung.md) · [sự kiện](../contracts/BIZCITY-EVENT-v1.md) · [Store Day](../dac-ta-nghiep-vu/van-hanh-chuoi/STORE-DAY.md) · [ADR-0011](../adr/ADR-0011-plugin-ba-muc-tin-cay.md)

## 1. Trả lời ngắn

| Câu hỏi | Trả lời |
|---|---|
| Kiot đẩy về có tự vào Store Day và các màn bán lẻ như OpenPOS không? | **Không.** Kiot chỉ dùng chung cửa nhận chứng từ và phần ghi sổ. Quầy, ca, chốt ngày, kênh thì chưa |
| Vì sao? | Menu "Bán lẻ máy POS" đọc bảng riêng `mod_pos`, không đọc chứng từ. Máy bán OpenPOS ghi thẳng vào các bảng đó; Kiot có cơ sở dữ liệu riêng nên không ghi vào |
| Ứng dụng thứ ba thì sao? | Hiện giống Kiot: ghi được sổ, không có màn bán lẻ. Đề xuất: một hợp đồng chung, ba mức, đạt mức nào mở phần đó |
| Có cần menu riêng cho từng ứng dụng? | Không. Dùng chung màn, thêm cột và bộ lọc **Nguồn** |

## 2. Hiện trạng: bốn đường vào

| Đường | Đang dùng | Dữ liệu vào đâu | Quầy, ca, chốt ngày |
|---|---|---|---|
| **A. Module trong Kế toán** | Máy bán React của OpenPOS gọi `/api/v1/m/pos/*` | `mod_pos` (đơn, ca, hàng chờ), rồi nộp chứng từ `pos:…` | Có |
| **B. Cầu nối WordPress** | Plugin `tgs_accounting_bridge`, chứng từ `btsoft:…` | Thẳng vào `accounting_events` | Không |
| **C. Khoá API thường** | Kiot, chứng từ `kiot.sale:…` | Thẳng vào `accounting_events` | Không |
| **D. App ngoài có đăng ký** | Mới có `tgs-wp`, chỉ để nhận sự kiện | Cửa nạp, khoá chứng từ `<app>:…` | Không |

```mermaid
flowchart LR
  P[Máy bán OpenPOS] -->|/m/pos| M[(mod_pos)]
  M --> S[Menu Bán lẻ máy POS]
  M -->|chứng từ pos:| E[(accounting_events)]
  W[Cầu nối WordPress] -->|btsoft:| E
  K[Kiot] -->|kiot.sale:| E
  E --> G[ACC14 và sổ cái]
```

### So OpenPOS (đường A) với Kiot (đường C)

| Phần | OpenPOS | Kiot |
|---|---|---|
| Khuôn chứng từ, định khoản, chống ghi trùng, huỷ | Có | **Có, cùng khuôn** |
| Đơn theo quầy, ca, thu ngân, kênh | Có | Không gửi |
| Mở ca, chốt ca | Có | Chỉ gửi phiếu khi két lệch |
| Chốt ngày BH31 | Có, qua hàng chờ `mod_pos.cho_ghi_so` | Không |
| Cổng Store Day ở lõi sổ | Mã đã có, **chưa bật**, phạm vi chỉ khai `pos:` | Ngoài phạm vi |

### Bốn chỗ đang chặn

1. **Phạm vi Store Day chỉ có `pos:`** (`apps/api/src/phan-he/ke-toan/dong-ngay/pham-vi.ts`). Hàm đăng ký phạm vi chỉ được gọi trong test. Lõi chỉ giữ **một** hàm phạm vi và **một** nguồn dữ liệu, nên nguồn thứ hai đăng ký sẽ đè nguồn thứ nhất.
2. **Cổng lọc theo tiền tố và chi nhánh, chưa lọc theo loại chứng từ.** Nếu chỉ thêm `kiot.` thì phiếu kho của Kiot cũng bị giữ, trái Store Day §7 dòng 12.
3. **Khoá app không nhận mã chứng từ của Kiot.** Khoá app đòi `kiot:…`, Kiot dùng `kiot.sale:…`. Vì vậy Kiot phải dùng khoá thường và không đăng ký nhận sự kiện được.
4. **Không có cửa nhận dữ liệu không ghi sổ**, như mở ca, chốt ca không lệch, danh sách quầy. Cho những thứ này vào `accounting_events` là sai: chúng không phải sự việc kế toán.

## 3. Đề xuất: hợp đồng `bizcity_retail_source@1`

Nguyên tắc: **ứng dụng bán gửi sự việc; Kế toán giữ quyền đóng ngày và ghi sổ.** Ứng dụng không gửi tài khoản Nợ, Có và không tự đóng ngày kế toán. Chốt ca ở quầy khác với đóng ngày ở Kế toán.

### 3.1. Ba mức tham gia

| Mức | Ứng dụng gửi | Kế toán mở phần nào |
|---|---|---|
| **1. Chứng từ** | Đơn bán, trả hàng, thu nợ theo cửa nạp hiện có | ACC14, sổ cái, đối chiếu số đơn và tiền; Store Day theo dõi số đơn và tiền |
| **2. Bán lẻ** | Mức 1 + quầy, ca, thu ngân, kênh trên từng đơn + biên bản ca | Đơn bán, sổ ca, kênh bán; Store Day chế độ theo dõi |
| **3. Store Day** | Mức 2 + danh sách quầy + bảng kê ngày | Store Day đủ hai chế độ, gồm giữ sổ tới khi ký (§5.1) |

Ứng dụng khai mức mình muốn. Kế toán chỉ bật mức đó cho đơn vị sau khi bộ kiểm ở §7 đạt.

### 3.2. Từng loại ứng dụng

| Ứng dụng | Mức | Cách nối |
|---|---|---|
| OpenPOS (máy bán React) | 3 | Giữ module `pos`; module là một nguồn đăng ký như mọi nguồn khác |
| OpenPOS cũ qua cầu nối | 1 | Giữ nguyên, không bắt sửa |
| Kiot | 3 | App ngoài, đủ ba mức |
| POS của bên khác | 1 → 3 | App ngoài, lên mức dần |
| Web bán hàng, sàn | 1 hoặc 2 | Không có quầy, ca: `counter` và `shift` để trống, bắt buộc có kênh. Đối chiếu tiền theo cổng thanh toán, Store Day chỉ theo dõi |
| Open CRM (`cake`) <!-- [2027-01-01 10:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chủ quyết 2027-01-01: đơn Open CRM là nguồn bán độc lập; thay câu "CRM không gửi đơn bán" --> | 3, không quầy | **Đang làm.** Nguồn bán độc lập, song song với Kiot. Gửi `sale`, `customer_payment`, `sale_return` của chính mình; tất cả chờ đóng ngày. Mặc định tắt. <!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1 có mã --> <!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã --> Đợt 1, 2 có mã: từ chối khi chưa bật, bật / tắt theo chi nhánh, hỏi phễu; sổ thật chưa bật được tới khi có bước xác định khách. [Chốt thiết kế](../dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md) |
| CRM khác, hoặc đơn Open CRM giao cho Kiot thực hiện | Không gửi đơn bán | CRM tạo **yêu cầu đơn**; nơi giao hàng và thu tiền mới lập chứng từ bán. Theo `bizcity_order_flow@1`, phần đọc tồn ở PR #655 |

**Một lần bán chỉ có một nguồn ghi sổ.** Đơn CRM chuyển sang Kiot thì Kiot gửi chứng từ và ghi mã đơn CRM ở `origin`. Mỗi chi nhánh khai một nguồn bán tại quầy theo khoảng ngày; nguồn khác gửi đơn quầy cho chi nhánh đó thì bị từ chối kèm lý do.

## 4. Khuôn dữ liệu

### 4.1. Chứng từ: thêm `extra.retail`

Cửa nạp đã lưu nguyên `extra`, nên bước này **không đổi khuôn lõi và không đổi định khoản**.

```json
{
  "docType": "sale",
  "docKey": "kiot.sale:01MB5NFKHQ634F5K6BBCBREE7E",
  "sourceSystem": "kiot",
  "branchCode": "14053",
  "docDate": "2026-12-31",
  "extra": {
    "retail": {
      "v": 1,
      "counter": { "code": "LONGBIEN1", "name": "Quầy 1 Long Biên" },
      "shift": null,
      "cashier": { "code": "NV01", "name": "Thu ngân 1" },
      "channel": { "code": "GAN_SHOP", "name": "Gần shop" },
      "soldAt": "2026-12-31T16:04:20+07:00",
      "offline": false,
      "origin": null
    }
  }
}
```

- `docDate` là **ngày kinh doanh** theo mốc cắt của cửa hàng; `soldAt` là giờ bán thật.
- `shift` là mã biên bản ca (`kiot.shift:…`). `null` nghĩa là bán ngoài ca và sẽ thành việc phải xử lý khi đóng ngày.
- `origin` là đơn gốc ở ứng dụng khác, ví dụ `{ "app": "crm", "ref": "crm.order:123" }`.
- Trường thiếu hoặc sai không làm hỏng việc ghi sổ. Đơn vẫn được nhận, hiện "Chưa rõ quầy / ca" và chặn đóng ngày.

### 4.2. Dữ liệu không ghi sổ: `POST /api/v1/retail/facts` (đề xuất, chưa có trong mã)

Một cửa cho ba loại. Khoá chống trùng là `factKey` + `version`, gửi lại an toàn.

| `kind` | Khi gửi | Nội dung chính |
|---|---|---|
| `counter` | Thêm, đổi, ngừng quầy | Mã, tên, chi nhánh, ngày hiệu lực |
| `shift` | Mở ca, chốt ca (**kể cả không lệch**) | Quầy, người mở, giờ, đầu ca, tiền mặt bán, phải có, đếm được, chênh lệch |
| `day_manifest` | Cửa hàng bán xong ngày, gửi lại khi có đơn muộn | Từng quầy: số đơn, tổng tiền, tiền theo hình thức, danh sách ca |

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

Biên bản ca **không** sinh bút toán. Tiền lệch vẫn đi bằng phiếu `manual_journal` như hiện nay; `differenceDocKey` chỉ để nối hai bên.

## 5. Store Day với nhiều nguồn

### 5.1. Màn Store Day luôn có, hai chế độ

Chủ dự án chốt 31/12/2026: đơn vị chưa muốn Store Day thì không bắt buộc, nhưng **vẫn phải có màn Store Day để quản trị**. Màn BH31 vì vậy hiện cho mọi đơn vị có ít nhất một nguồn bán, ở một trong hai chế độ:

| | **Giữ sổ tới khi ký** | **Chỉ theo dõi** |
|---|---|---|
| Đơn vào sổ | Sau khi cửa hàng trưởng ký | Ngay khi nhận |
| Cờ (đã có, không thêm cờ mới) | `posting_mode` không đặt hoặc `chot-ngay` | `posting_mode = ngay`, hoặc cửa hàng nằm trong `posting_now_shops` |
| Bảng ngày × cửa hàng, quầy, ca, lệch két, đơn thiếu | Có | Có |
| Ký đóng ngày | Có, ký xong thì chuyển sổ | Có, chỉ xác nhận đã kiểm; **không chuyển sổ, không đổi bút toán** |
| Còn việc chưa xử lý | Chặn ký | Chặn ký, nhưng sổ không bị ảnh hưởng |
| Mở lại ngày | Kế toán trưởng, có lý do | Như bên trái |
| Nguồn cần đạt | Mức 3 | Mức 1 trở lên; thiếu dữ liệu nào ghi rõ "nguồn chưa gửi quầy / ca" |

Chế độ theo dõi mở rộng Store Day §7 dòng 10 (cửa hàng ghi ngay vẫn đóng ngày) ra cả đơn vị. Hiện `pham-vi.ts` trả về "không áp" khi `posting_mode = ngay`; phải tách thành hai câu hỏi: **cửa hàng này có ngày để quản không** và **có giữ sổ không**.

Đổi chế độ chỉ áp cho ngày kinh doanh sau đó. Ngày đang giữ sổ phải ký và chuyển xong theo chế độ cũ, để không có đơn kẹt ở trạng thái chờ.

Nguồn mức 1 không có bảng kê, nên màn chỉ báo "đã nhận 24 đơn", **không** được báo "đủ đơn".

### 5.2. Luồng giữ sổ

Theo Store Day §7 dòng 15, áp cho mọi nguồn mức 3 ở chế độ giữ sổ:

1. Ứng dụng gửi chứng từ ngay lúc bán. Lõi sổ nhận và giữ ở trạng thái chờ.
2. Ứng dụng gửi biên bản ca và bảng kê ngày.
3. Kế toán so ba thứ: quầy đã khai, bảng kê, chứng từ đã nhận.
4. Cửa hàng trưởng xử lý việc chặn rồi ký đóng ngày.
5. Lõi tự chuyển sổ. Đóng ngày và chuyển sổ vẫn là **hai trạng thái riêng**, để thấy được trường hợp đã đóng nhưng ghi sổ còn lỗi.

| Trường hợp | Xử lý |
|---|---|
| Đơn ghi nợ, thu nợ | Ghi sổ ngay, vẫn tính vào kiểm đủ của ngày |
| Phiếu kho, chuyển kho | Ngoài cổng; lệch kho là phát hiện khi kiểm ngày |
| Ca chưa chốt, đơn ngoài ca | Chặn cho tới khi chốt ca hoặc cửa hàng trưởng lập biên bản |
| Két lệch | Mỗi ca một phát hiện, không bù trừ thừa với thiếu |
| Đơn đến sau khi đóng | Ghi ngay, đánh dấu phải kiểm lại, không tự mở ngày |
| Bảng kê nói 24 đơn, Kế toán nhận 23 | Chưa đủ nguồn; nêu đúng mã đơn thiếu |
| Cửa hàng không gửi gì | Chưa đủ nguồn, không coi là doanh số 0 |

**Phải đổi ở lõi sổ:**
- Phạm vi thành **danh sách**, mỗi nguồn khai tiền tố, loại chứng từ và chi nhánh.
- Cổng lọc thêm theo loại chứng từ. Cho mức 3 ban đầu: `sale`, `sale_return` và phiếu chênh lệch két.
- Nguồn dữ liệu thành danh sách và gộp theo cửa hàng × ngày. Một nguồn lỗi thì ngày đó "chưa đủ nguồn", không bỏ qua.
- <!-- [2027-01-01 10:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — luật giữ và phần ngày theo nguồn --> **Đề xuất ([ADR-0041](../adr/ADR-0041-giu-so-theo-nguon-ban.md), có mã ở Kernel, chưa bật):** luật giữ thuộc về nguồn. Bảng "đơn ghi nợ, thu nợ ghi ngay" và "đơn đến sau khi đóng ghi ngay" ở trên chỉ áp cho nguồn có quầy. Nguồn không quầy có phần ngày riêng; câu "gộp theo cửa hàng × ngày" khi đó là phép đọc trên màn, không phải một chữ ký chung.

## 6. Menu và hook

### 6.1. Đăng ký nguồn và menu

| Lớp | Đăng ký ở đâu | Hiện ở đâu |
|---|---|---|
| Màn bán lẻ dùng chung | Module `pos`, `apps/web/src/screens` | Bán hàng → **Bán lẻ tại quầy** (chủ chốt 31/12, đổi từ "Bán lẻ máy POS") |
| Nguồn bán | Khối `retail` trong manifest của app hoặc module | Bộ lọc và cột **Nguồn**; màn Kiểm dữ liệu nguồn |
| Màn riêng của app ngoài | `ui.origin`, `ui.entry` | Tiện ích → tên ứng dụng (khung nhúng đã có) |
| Tính năng riêng cần nằm trong Kế toán | Module ở `modules/<key>/`, `defineWebModule` | `/app/<key>/…` |

```json
"retail": {
  "contract": "bizcity_retail_source@1",
  "level": 3,
  "label": "Kiot",
  "docPrefixes": ["kiot.sale:", "kiot.return:", "kiot.shift_cash:"],
  "capabilities": ["counter", "shift", "channel", "day_manifest"],
  "deepLink": "https://kiot.example.vn/don/{id}"
}
```

Luật menu:
1. App ngoài **không** tự chèn mục vào nhóm Bán hàng.
2. Có ít nhất một nguồn mức 2 đang kết nối thì nhóm Bán lẻ tại quầy hiện, dù đơn vị không dùng máy POS cũ.
3. Màn chỉ hiện khi có nguồn hỗ trợ: không nguồn nào có ca thì ẩn Sổ ca. Riêng màn Store Day luôn hiện (§5.1).
4. Quyền xem theo người dùng và chi nhánh của Kế toán, không theo quyền ở ứng dụng nguồn.

Giới hạn hiện nay: cài một app mới phải thêm manifest vào mã nguồn Kế toán rồi dựng lại (ADR-0011 D3). Đề xuất giữ nguyên, vì đó là chốt kiểm soát ai được gửi dữ liệu.

### 6.2. Hook

| Chiều | Cơ chế | Tình trạng |
|---|---|---|
| App → Kế toán: chứng từ | `POST /documents/batch`, `/submit`, `/cancel` | Có |
| App → Kế toán: quầy, ca, bảng kê | `POST /retail/facts` | **Chưa có** |
| App hỏi trạng thái | `GET /documents?sourceSystem=…` | Có |
| Kế toán → app: đã ghi sổ, đã đảo | Webhook `bizcity.ledger.entry.posted`, `.reversed` | Có cho app đăng ký; Kiot chưa dùng được (§2, chỗ 3) |
| Kế toán → app: định khoản lỗi | Webhook `bizcity.ledger.event.failed` | Đã đặt tên, **chưa phát** |
| Kế toán → app: ngày đã đóng, mở lại | Webhook `bizcity.retail.day.closed`, `.reopened` | **Chưa có** |
| Trong Kế toán: module nghe việc bán | `defineSubscriber` | Có cơ chế; sự kiện chung cho mọi nguồn `bizcity.retail.sale.received` **chưa có** |
| Cắm vào màn chứng từ | Slot `document.detail.panel` | Có trong hợp đồng; khung nhúng của app ngoài tại slot chưa có |

Webhook có chữ ký HMAC và có thể giao lặp, nên app chống trùng theo mã sự kiện. App vẫn phải tự đối chiếu mỗi ngày; webhook chỉ giúp biết sớm.

## 7. Bộ kiểm trước khi bật

| # | Kiểm | Mức |
|---|---|---|
| 1 | Gửi lại cùng chứng từ: không sinh thêm bút toán | 1 |
| 2 | Mất kết nối giữa chừng: hỏi lại trạng thái, không ghi đôi | 1 |
| 3 | Đổi hàng, trả hàng, huỷ: tiền và kho về đúng | 1 |
| 4 | Số đơn và tổng tiền hai bên khớp từng ngày × cửa hàng | 1 |
| 5 | Mọi đơn tại quầy có quầy, thu ngân, kênh; ca có hoặc ghi rõ ngoài ca | 2 |
| 6 | Chốt ca khớp và lệch đều hiện ở Sổ ca; chỉ ca lệch có bút toán | 2 |
| 7 | Thiếu một đơn: không đóng được ngày, nêu đúng mã đơn | 3 |
| 8 | Đơn muộn: ghi ngay và yêu cầu kiểm lại | 3 |
| 9 | Hai nguồn cùng chạy: nguồn này lỗi không làm mất hay che nguồn kia | 3 |
| 10 | Phiếu kho không bị cổng giữ | 3 |
| 11 | Chế độ theo dõi: đơn ghi sổ ngay; ký và mở lại ngày không đổi bút toán nào | 1 |
| 12 | Đổi chế độ giữa kỳ: ngày cũ chuyển xong theo chế độ cũ, không đơn nào kẹt | 3 |

## 8. Thứ tự làm

| Bước | Việc | Repo | Phụ thuộc |
|---|---|---|---|
| 1 | Kiot thêm `extra.retail` vào chứng từ mới; đơn cũ giữ nguyên | open-kiot | Tài liệu này được duyệt |
| 2 | Đăng ký Kiot thành app, lõi nhận `<app>.<loại>:…` và cho app ghi vào cửa do ứng dụng khai (§9.1) | open-backend, rồi open-ketoan | PR lõi được gộp và phát hành |
| 3 | Cửa `retail/facts`, bảng lưu và danh sách nguồn | open-ketoan | 2 |
| 4 | Kiot gửi quầy, biên bản ca, bảng kê ngày | open-kiot | 3 |
| 5 | BH10, BH15, BH22 đọc mọi nguồn; màn Kiểm dữ liệu nguồn | open-ketoan | 1, 3 |
| 6 | Store Day nhiều nguồn; BH31 dùng chung, hai chế độ (§5.1) | open-ketoan | 3, 4 |
| 7 | Bật cổng cho một cửa hàng thử, chạy đủ bộ kiểm mức 3 | vận hành | 5, 6 |

Bước 5 và 6 chạm các tệp `modules/pos` đang có người giữ ở [CLAIMS.md](../phases/CLAIMS.md) (dòng STORE-DAY-RT · BH31 và các dòng POS), nên phải thoả thuận phạm vi trước khi viết mã. Bước 6 chờ POS bỏ hàng chờ `cho_ghi_so` theo Store Day §7 dòng 15.

## 9. Chủ dự án đã chốt (31/12/2026)

| # | Điểm | Quyết định |
|---|---|---|
| 1 | Mã chứng từ với khoá app | **Sửa lõi Open Backend** để nhận `<app>.<loại>:…`; đồng thời chuẩn hoá hợp đồng và API cho mọi ứng dụng sau này |
| 2 | Tên nhóm menu | Đổi thành **"Bán lẻ tại quầy"** |
| 3 | Đơn vị chưa muốn Store Day | Không bắt buộc giữ sổ, nhưng **vẫn có màn Store Day để quản trị** (§5.1) |

### 9.1. Việc ở lõi Open Backend

| Việc | Vì sao thuộc lõi |
|---|---|
| `ownDocument` nhận thêm `<app>.<loại>:…`; chủ là đoạn trước dấu chấm đầu tiên | Lõi đã quy ước `<module>.<type>:<id>` cho mã tham chiếu, chỉ phép kiểm khoá app chưa theo |
| Ứng dụng chủ (như Kế toán) khai được đường ghi dành cho app ngoài | Hiện danh sách đường app được ghi nằm cứng trong lõi, nên mỗi hợp đồng mới lại phải sửa lõi |

Lõi không biết "quầy" hay "ca": khuôn bán lẻ thuộc Kế toán. Đường ghi khai thêm vẫn phải kiểm chủ sở hữu của từng dòng, và app chỉ ghi được dữ liệu của mình.

## 10. Không làm

- Không cho ứng dụng ngoài ghi vào `mod_pos` hay đọc thẳng cơ sở dữ liệu Kế toán.
- Không dựng cơ chế đóng ngày thứ hai ở Kiot hay ở ứng dụng khác.
- Không tạo một nhóm menu bán lẻ cho mỗi ứng dụng.
- Không sửa chứng từ đã ghi sổ để bổ sung quầy, ca cho đơn cũ.
