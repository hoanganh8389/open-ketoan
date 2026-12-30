# NT-DM-033 · Bán số lẻ theo đơn vị tính (0,3 kg rau, 0,15 kg ớt)
<!-- [2026-12-23 11:04 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: tạo phiếu theo chốt 23/12 mục 8 (8a-A cờ ở DM15, 8b-B tem cân để đợt sau) (đóng góp) -->
<!-- [2026-12-24 02:46 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: đổi số từ NT-DM-031 (trùng phiếu khác); chốt 24/12: một luật chung (tối đa 3 chữ số lẻ), cờ "Cho bán số lẻ" ở DM15, bật bằng công tắc BH17 ⑦ mặc định tắt; bỏ số chữ số lẻ theo từng ĐVT (đóng góp) -->
<!-- [2026-12-24 03:49 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: khớp phiếu với code nhánh feat/nt-dm-033-ban-so-le (migration 0269, lỗi VALIDATION_ERROR field lines.unitQty thay mã POS_QTY_DECIMALS, đơn gửi bù không kiểm) (đóng góp) -->
<!-- [2026-12-25 10:06 AM Võ Hoàng] NGHIEM-THU — NT-DM-033: đổi số migration 0269 → 0273 (dev đã dùng 0269, Võ Hoàng chốt 25/12) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục › Đơn vị tính (DM15); Bán hàng — máy bán POS (module `pos`), BH17 Cài đặt POS, khuyến mại BH18, trả hàng |
| Màn hình | **DM15 Đơn vị tính** (`apps/web/src/screens/kho.ts:100`, id `he-thong.don-vi-tinh`, trang `apps/web/src/features/catalog/UnitNamesPage.tsx`); **BH17 › ⑦ Tính năng máy bán** (công tắc mới); máy bán: ô số lượng, bill, hộp trả hàng |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 23/12/2026 mục 8 (bán rau củ quả theo cân), chốt lại 24/12/2026 câu 1 |
| Ngày tạo | 23/12/2026 |
| Trạng thái | **Đã chốt (Võ Hoàng chốt 24/12/2026)** — phía kế toán đã code ở nhánh `feat/nt-dm-033-ban-so-le` (migration lõi `0273_dvt_ban_so_le.sql`); phần ô số lượng máy bán có commit `01afff18` trên nhánh `feat/pos-dot-23-12` của open-pos |
| Phạm vi nhánh | open-ketoan một dòng code, bật bằng **công tắc BH17 ⑦ "Bán số lẻ"** (mặc định tắt; tắt thì như hôm nay). Máy bán: **main + ot-chuong** |
| Trụ cột / tiêu chí | Một migration lõi (cột mới ở `unit_names` + khung nhìn `bizcity_read.unit_names`). Một công tắc mới ở khối ⑦. Thêm trường tuỳ chọn ở `SaleUnit` của hợp đồng máy bán |

## 1. Mục đích

Hàng bán theo cân (rau, củ, quả, thịt, ớt, hành, tỏi) phải bán được số lẻ: 0,3 kg cải, 0,15 kg ớt, 1,25 kg thịt. Hàng bán theo cái / hộp / lon / thùng vẫn chỉ bán số nguyên để thu ngân không gõ nhầm "0,5 hộp".

Câu hỏi của người dùng "khai theo từng mặt hàng thì mất thời gian, tự đoán thì ai đoán": chốt **khai một lần theo tên ĐVT** ở DM15 (8a-A). Mọi mặt hàng bán bằng ĐVT "Kg" tự cho số lẻ, không phải khai từng mã.

## 2. Chốt 24/12/2026 (Võ Hoàng)

| Câu | Chốt |
|---|---|
| 1 | **Một luật chung**, không khai số chữ số lẻ theo từng ĐVT. Khi công tắc BH17 ⑦ "Bán số lẻ" bật: ĐVT có tích **"Cho bán số lẻ"** ở DM15 nhận số lượng lẻ **tối đa 3 chữ số** sau dấu phẩy (0,001). ĐVT không tích (Hộp, Thùng, Lon, Cái…) vẫn **chỉ số nguyên**: gõ 0,3 → bị từ chối |
| 1a | Công tắc ở khối ⑦ Tính năng máy bán, **mặc định tắt**, tên ghi theo tính năng (không ghi tên đơn vị / hãng). Tắt: máy bán và máy chủ chạy như hôm nay |
| 1b | Cờ "Cho bán số lẻ" là cột tích mới ở DM15. Migration **tích sẵn** cho Kg, Lít, Mét, Gam (gram / g); các ĐVT khác bỏ tích. Kế toán đổi được ở DM15 |
| 1c | Bill phải in đúng số lượng lẻ. Lỗi hiện tại: 0,3 in thành "0" (§3 dòng 9) — sửa trong phiếu này |
| 8b | **B** — tem cân điện tử để đợt sau (§4.7) |

## 3. Hiện trạng

| # | Chỗ | Đang làm | Dẫn |
|---|---|---|---|
| 1 | DM15 | Bảng `unit_names`: chỉ tên, ghi chú, nguồn, đang dùng. Không có tỉ lệ (tỉ lệ ở `product_units` từng mặt hàng), không có cờ số lẻ | `db/migrations/0014_danh_muc_dvt.sql:11-27`; khung nhìn `bizcity_read.unit_names` (tenant_id, name, is_active, note) `db/migrations/0044_doc_danh_muc.sql:93-97` |
| 2 | Danh sách ĐVT có sẵn | Có `Kg`, `Gam`, `Lít`, `Ml`, `Mét` trong danh sách khởi tạo | `0014_danh_muc_dvt.sql:30-33` |
| 3 | Danh mục gửi máy bán | `catalog-snapshot` đọc `bizcity_read.products` × `branch_prices` (cột `unit`, `ratio`, `price`, `is_default_unit`) → `SaleUnit { unit, ratio, price, isDefault }`. Không đọc `unit_names` | `modules/pos/api/catalog.ts:28-32`; `modules/pos/api/domain/catalog.ts:13-49`; `react/openapi/pos.yaml:2386-2395` |
| 4 | Máy chủ nhận đơn | `unitQty: z.number().gt(0)` — **đã nhận số lẻ**; tiền dòng `roundMoney(giá × SL)`; `mod_pos.order_lines.unit_qty`, `return_lines.unit_qty` là `numeric(18,4)` | `modules/pos/api/domain/schema.ts:21`; `domain/order.ts:55-58`, `:250`; `modules/pos/migrations/0002_order_lines.sql:14`, `0003_returns.sql:66` |
| 5 | Sổ kho | Lượng `numeric(18,4)` | (đã có) |
| 6 | Ô số lượng máy bán | `NumberCell` có `decimals` (mặc định 0) và `parseQty(text, decimals)`: gõ "0,3" ở ô không cho lẻ thì giữ số cũ, không đổi thành 3 | `react/src/shared/ui/NumberCell.tsx:9-39` (commit `01afff18`) |
| 7 | Nút − / + | Bước 1; nút − tắt khi SL ≤ 1 | `react/src/features/sale/legacy/LegacyCartTable.tsx:100-113` |
| 8 | Kẹp theo tồn | `maxSaleQty = floor(tồn / tỉ lệ)`; câu báo dùng `Math.floor(line.qty)` | `react/packages/pos-core/src/units.ts:96-98`; `verify.ts:107-112` |
| 9 | Bill | Số lượng in bằng `formatVnd(l.unitQty)` (`maximumFractionDigits: 0`) → **0,3 in thành "0"** | `react/src/core/receipt.ts:68`; `react/packages/pos-core/src/money.ts:10` |
| 10 | Khuyến mại ở kế toán | Khuôn `sale.promo.*@2` cộng SL kiểu `r4` (4 chữ số) và so bậc `q >= min − EPS` — đã đúng với số lẻ. Mua X tặng Y lấy `floor(SL / X + EPS)` | `apps/api/src/modules/system/rule-contracts/sale-promo-v2.ts:105-106`, `:337-339`, `:761-763` |
| 11 | Engine khuyến mại cũ trong pos-core | Có `intval(qty)` ở pool. **Không dùng** khi máy nối kế toán (Core tính `POST /policies/evaluate`) | `react/packages/pos-core/src/promo/engine.ts:1073`; `react/src/features/promotions/offlinePromo.ts:10` |
| 12 | So quà đổi điểm | `r.quantity !== unitQty * unitRatio` so bằng số thực | `modules/pos/api/domain/order.ts:264` |
| 13 | Công tắc khối ⑦ | Các khoá `bizcity.pos.feature_*` (vd `feature_sell_on_credit`, `feature_ship_collect`), mặc định tắt, bootstrap gửi máy bán | `modules/pos/settings.registry.json`; `modules/pos/web/screens/CaiDatPage.tsx:371` |

## 4. Cách làm

### 4.1 Công tắc BH17 ⑦ "Bán số lẻ"

- Khoá mới `bizcity.pos.feature_decimal_qty` (boolean, mặc định `false`) trong `modules/pos/settings.registry.json`, hiện ở khối ⑦ với nhãn **"Bán số lượng lẻ (hàng cân, đong, đo)"**, câu bật: *"Bật: đơn vị tính có tích 'Cho bán số lẻ' ở DM15 được gõ tới 3 chữ số lẻ (0,001); ĐVT không tích vẫn chỉ số nguyên"*, câu tắt: *"Tắt: chỉ số nguyên"*. Đọc ở `modules/pos/api/settings.ts` (`POS_SETTING_KEYS.featureDecimalQty`, giá trị lạ = tắt).
- Bootstrap máy bán thêm `features.decimalQty` (`posFeatures` + `bootstrap-get`).
- Công tắc tắt: máy bán chỉ nhận số nguyên như hôm nay; máy chủ không kiểm thêm (như hôm nay). Riêng sửa in bill (§4.4 `formatQty`) chạy luôn, không phụ thuộc công tắc.

### 4.2 DM15 — cờ "Cho bán số lẻ"

- Migration lõi **0273** (`db/migrations/0273_dvt_ban_so_le.sql` — đề xuất, đang ở nhánh `feat/nt-dm-033-ban-so-le`, chưa vào main): bảng `unit_names` thêm cột `allow_decimal boolean NOT NULL DEFAULT false`. **Không** có cột số chữ số lẻ: số chữ số tối đa là hằng chung **3** (`MAX_QTY_DECIMALS` ở `modules/pos/api/domain/qty-decimals.ts`).
- Hàm `unit_names_decimal_default(name)` (cùng danh sách tên đo lường bên dưới): danh sách khởi tạo của đơn vị mới và ĐVT tự thêm khi khai mặt hàng lấy mặc định theo tên; thêm ĐVT ở DM15 không gửi cờ thì cũng theo tên (`decimalDefault` ở `unit-name.routes.ts`).
- Màn DM15 (component có sẵn: `DataGrid`, `Field`, `Modal` trong `UnitNamesPage.tsx`):
  - Lưới thêm cột tích **Cho bán số lẻ** (`type: 'check'`).
  - Hộp sửa thêm ô tích "Cho bán số lẻ", gợi ý: *"Bán tới 3 chữ số lẻ, vd 0,155 Kg. Chỉ có tác dụng khi bật 'Bán số lượng lẻ' ở BH17 ⑦."*
  - Nhập Excel DM15 (`NhapExcelWizard`, NT-DM-004) thêm cột "Cho bán số lẻ" (Có / Không, trống = Không).
- Migration tích sẵn (chỉ đặt `true`, không ghi đè dòng kế toán đã sửa sau đó — migration chạy một lần): mọi ĐVT có tên (không phân biệt hoa thường, bỏ dấu cách) thuộc `Kg`, `Kilogam`, `Lít`, `Lit`, `L`, `Mét`, `Met`, `M`, `Gam`, `Gram`, `G`. Các ĐVT khác (`Ml`, `Hộp`, `Thùng`, `Lon`, `Cái`…) để `false`.
- Khung nhìn `bizcity_read.unit_names` thêm hai cột cuối `allow_decimal`, `updated_at` (giữ thứ tự cột cũ, `security_invoker`); `updated_at` để máy bán tính phiên bản danh mục.
- Nhập Excel: cả cột trống thì ĐVT mới = Không, ĐVT đã có giữ nguyên; nhận Có / Không / x / 1 / 0, giá trị khác báo đúng dòng.
- Cờ đổi được cả khi ĐVT đã có mặt hàng dùng (tên thì không đổi được).
- Đổi cờ ghi nhật ký như sửa ĐVT hiện tại (`writeAudit`), quyền `he-thong:unit-update` có sẵn.

### 4.3 Danh mục gửi máy bán

- `catalog.ts` nối thêm `LEFT JOIN bizcity_read.unit_names un ON lower(un.name) = lower(bp.unit)`; `CatalogRow` thêm `allow_decimal`. Core chưa có 0273 hoặc module chưa được cấp quyền đọc khung nhìn (`canReadUnitFlags`) → như cũ: mọi ĐVT `allowDecimal = false`.
- `SaleUnit` thêm `allowDecimal: boolean` (máy chủ luôn gửi; máy bán đọc vắng = `false`). Đây là cờ DM15; máy bán chỉ dùng khi `features.decimalQty` bật. Ví dụ mặt hàng ớt:

```json
{ "sku": "RAU-OT-01", "name": "Ớt tươi", "unitName": "Gam",
  "units": [ { "unit": "Gam", "ratio": 1, "price": 120, "isDefault": false, "allowDecimal": true },
             { "unit": "Kg", "ratio": 1000, "price": 120000, "isDefault": true, "allowDecimal": true } ] }
```

- Phiên bản danh mục (`catalogVersionOf`) tính thêm `max(updated_at)` của `bizcity_read.unit_names`, để đổi cờ là máy bán tải lại.

### 4.4 Máy chủ nhận đơn

- Chỉ khi công tắc bật **và** đơn gửi trực tuyến: kiểm SL theo ĐVT bán (`order-service.ts`, hàm thuần `qtyDecimalIssues` / `qtyDecimalMessage` ở `domain/qty-decimals.ts`, tên ĐVT có tích đọc bằng `decimalUnitsOf` ở `read.ts`). ĐVT chưa có ở DM15 coi như không tích.
  - ĐVT **không tích** mà `unitQty` không nguyên, hoặc ĐVT **có tích** mà `unitQty` quá 3 chữ số lẻ → từ chối cả đơn: HTTP 400 `VALIDATION_ERROR`, `details: { field: 'lines.unitQty', items: [{ lineId, sku, unitName, unitQty, allowDecimal }] }` — mỗi dòng sai một phần tử. **Không** có `details.reason` (bảng mã `ERROR_REASONS` nằm ở lõi, SC-ERR-2; không thêm mã mới).
  - Câu báo (nhiều dòng nối bằng "; "): ĐVT không tích — *"Hộp không bán số lẻ (mã 100021001: 0,3)"*; ĐVT có tích quá 3 chữ số — *"Số lượng tối đa 3 chữ số lẻ (mã RAU-OT-01: 0,1555 Kg)"*.
  - Đơn mất mạng gửi bù (`offlineCreatedAt`): **nhận, không chặn** (hàng đã giao, tiền đã thu), ghi sổ theo tiền đã thu; sai luật số lẻ (ĐVT đã bỏ tích / công tắc vừa bật) thì vào **chờ duyệt BH13** (`pending_approval`, lý do `QTY_DECIMAL`, tên dễ hiểu "Số lượng lẻ không hợp lệ", chi tiết "Số lượng lẻ không còn hợp lệ: Hộp không bán số lẻ (mã …: 0,5)") — cơ chế NT-BH-077, không thêm mã lỗi (§8 R6, Võ Hoàng chốt 25/12 cách B). Công tắc đang tắt lúc gửi bù: nhận như hôm nay, không đánh dấu.
- **Làm tròn:** SL lưu tới 4 chữ số (`numeric(18,4)`); SL quy đổi = `r4(unitQty × unitRatio)`. Tiền dòng = `roundMoney(giá × SL)` tới **đồng** (như hiện tại). Đơn giá trên phiếu bán là số suy ra (`roundMoney(thành tiền / SL)`), thành tiền là số gốc.
- Sửa so sánh số thực ở `order.ts:264` thành so theo `r4` (luôn, không phụ thuộc công tắc).

### 4.5 Máy bán

- Ô SL truyền `decimals = (features.decimalQty && unit.allowDecimal) ? 3 : 0` vào `NumberCell` (đã có prop). Đổi ĐVT sang loại không lẻ mà SL đang lẻ → làm tròn xuống, báo "Đổi sang Hộp: số lượng 1,5 → 1".
- Nút − / +: bước 1 như cũ; SL < 1 thì nút − tắt (gõ số ở ô).
- Kẹp theo tồn: `maxSaleQty` với ĐVT cho lẻ = làm tròn xuống tới 3 chữ số (không `floor` về số nguyên); câu báo in đúng số lẻ.
- Định dạng số lượng: hàm mới `formatQty(qty)` trong pos-core (vi-VN, tối đa 3 chữ số lẻ, bỏ số 0 thừa: "0,3", "1,25", "2"). Dùng ở giỏ, bill, Đơn hàng, chốt ca, hộp trả hàng. Bill **không** dùng `formatVnd` cho số lượng nữa (sửa lỗi "0,3 in thành 0").

### 4.6 Khuyến mại theo số lượng

- Bậc số lượng (`qtyTiers`, `price_lines` `basis: 'qty'`) so `SL ≥ min` theo số lẻ: 0,9 kg không đạt bậc "từ 1 kg"; 1,2 kg đạt.
- Mua X tặng Y: số lần = `floor(SL / X)` như hiện tại (1,8 kg với X = 1 kg → 1 lần).
- Combo giá cố định / pool: phải đạt **đủ** số lượng tối thiểu mới được giá combo, không dung sai (0,48 kg ≠ 0,5 kg) — xem [NT-BH-144](../ban-hang/NT-BH-144-combo-gia-co-dinh.md).
- Ô "Từ SL" ở BH18 cho nhập số lẻ (tối đa 3 chữ số) — khuôn đã là số thực dương.
- Không sửa engine cũ pos-core (không dùng khi nối kế toán).

### 4.7 Trả hàng

- Hộp trả hàng dùng cờ số lẻ của ĐVT dòng đã bán; trả tối đa SL còn trả được (đã bán − đã trả), so theo `r4`.
- Tiền hoàn chia theo tỷ lệ SL như hiện tại, làm tròn đồng; lần trả cuối lấy phần còn lại để tổng hoàn = tiền dòng.

### 4.8 Để đợt sau (8b-B)

Tem cân điện tử (mã vạch in sẵn khối lượng / tiền, tiền tố 2x). Phiếu này không đọc tem cân.

## 5. Ví dụ số liệu (giả) — công tắc bật

| Ca | Mặt hàng | ĐVT (cho lẻ?) | Giá / ĐVT | SL gõ | SL lưu | Thành tiền | Bill in |
|---|---|---|---|---|---|---|---|
| V1 | Cải ngọt | Kg (có) | 25.000 | 0,3 | 0,3000 | 7.500 | 0,3 Kg · 7.500 |
| V2 | Ớt tươi | Kg (có) | 120.000 | 0,155 | 0,1550 | 18.600 | 0,155 Kg · 18.600 |
| V3 | Hành lá | Kg (có) | 33.333 | 0,333 | 0,3330 | 11.100 (11.099,889 làm tròn) | 0,333 Kg · 11.100 |
| V4 | Sữa hộp | Hộp (không) | 30.000 | 0,3 | — | — | ô giữ số cũ (máy); máy chủ từ chối 400 `VALIDATION_ERROR` "Hộp không bán số lẻ (mã …: 0,3)" |
| V5 | Thịt ba chỉ | Kg (có) | 150.000 | 1,2 | 1,2000 | 180.000; bậc "từ 1 kg giảm 10 %" → −18.000 | 1,2 Kg · 162.000 |
| V6 | Trả 0,1 kg của V1 | | | 0,1 | 0,1000 | hoàn 2.500 | |
| V7 | Ớt tươi | Kg (có) | 120.000 | 0,1555 | — | — | ô không nhận chữ số thứ 4; máy chủ từ chối 400 `VALIDATION_ERROR` "Số lượng tối đa 3 chữ số lẻ (mã …: 0,1555 Kg)" |
| V8 | Cải ngọt, **công tắc tắt** | Kg (có) | 25.000 | 0,3 | — | — | ô chỉ nhận số nguyên như hôm nay |

## 6. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả mong đợi |
|---|---|---|
| T1 | DM15: tích / bỏ tích "Cho bán số lẻ"; nhập Excel cột "Cho bán số lẻ" | Lưu được; nhật ký có dòng; Excel nhận Có / Không / trống, giá trị khác báo đúng dòng |
| T2 | Sau migration | Kg, Lít, Mét, Gam (và tên tương đương) có tích; Ml, Hộp, Thùng… không tích |
| T3 | `catalog-snapshot` | `units[].allowDecimal` đúng theo DM15; đổi cờ → `version` đổi |
| T4 | BH17 ⑦ | Có công tắc "Bán số lượng lẻ", mặc định tắt; bootstrap có `features.decimalQty` |
| T5 | Bật công tắc, bán V1, V2, V3 (máy bán + máy chủ) | SL, thành tiền như bảng §5; tồn trừ 300 g / 155 g / 333 g; phiếu bán qty 0,3 / 0,155 / 0,333 |
| T6 | V4, V7 gửi thẳng API (công tắc bật) | 400 `VALIDATION_ERROR`, `details.field = 'lines.unitQty'`, `details.items` chỉ đúng dòng đó (`allowDecimal` false / true), không có `details.reason`; gửi lại cùng đơn dạng mất mạng gửi bù thì nhận |
| T7 | V8 (công tắc tắt) | Máy bán như hôm nay; máy chủ không thêm lỗi mới |
| T8 | V5 | Bậc số lượng áp đúng; 0,9 kg không áp |
| T9 | Kẹp tồn: tồn 250 g, gõ 0,3 Kg | Kẹp về 0,25 Kg, câu báo "0,3 → 0,25 Kg" |
| T10 | Bill V1–V3 (cả bill in lại ở Đơn hàng) | In số lẻ đúng ("0,3", "0,155", "0,333"), không in "0" |
| T11 | Trả V6, rồi trả tiếp 0,2 kg | Lần 1 hoàn 2.500; lần 2 hoàn 5.000; tổng = 7.500 |
| T12 | Hàng bán bằng Hộp, Lon, Thùng (ĐVT không tích), công tắc bật | Ô số lượng chỉ nhận số nguyên |

Test dự kiến: `apps/api/test/nt-dm-033-ban-so-le.test.ts` (T2–T8, T11 phía máy chủ); máy bán `NumberCell.test.tsx` (đã có), `receipt.test.ts`, `verify.test.ts`, `ReturnDialog` (T9–T12).

## 7. Chốt thiết kế (R-FLOW §3)

| Thứ dùng chung bị đổi | Bản | Tương thích ngược | Ai duyệt |
|---|---|---|---|
| Lược đồ lõi: `unit_names.allow_decimal` + khung nhìn `bizcity_read.unit_names` thêm `allow_decimal`, `updated_at` (danh sách khung nhìn ở `docs/contracts/BIZCITY-DATA-v1.md` §Phase 2) | Migration lõi **0273** `0273_dvt_ban_so_le.sql`; **thêm cột**, không đổi cột cũ | Cột có mặc định `false`; khung nhìn chỉ thêm cột cuối; Core cũ / chưa cấp quyền đọc thì module đọc như cũ (`canReadUnitFlags`) | Dấu duyệt migration lõi: Võ Hoàng đóng dấu thay theo giao quyền 03/12, ghi quyết định ở mô tả PR |
| Cài đặt `bizcity.pos.feature_decimal_qty` (BH17 ⑦) | Khoá mới, mặc định tắt | Tắt = như cũ | Võ Hoàng (chủ module `pos`) |
| Hợp đồng máy bán `SaleUnit` (`react/openapi/pos.yaml`) thêm `allowDecimal`; bootstrap thêm `features.decimalQty` | openapi máy bán 0.1.x, trường tuỳ chọn | Máy bán cũ bỏ qua → vẫn chỉ cho số nguyên ở máy (an toàn) | Võ Hoàng (chủ module `pos` + open-pos) |
| Luật kiểm đơn máy bán: từ chối dòng sai số lẻ (chỉ khi công tắc bật, đơn trực tuyến) | Dùng lỗi có sẵn `VALIDATION_ERROR` với `details.field = 'lines.unitQty'` + `details.items`; **không** thêm mã reason (bảng `ERROR_REASONS` ở lõi, SC-ERR-2) | Đơn cũ không bị kiểm lại; đơn gửi bù không kiểm | Võ Hoàng |
| pos-core: `formatQty`, `maxSaleQty(available, ratio, allowDecimal?)` | Hàm mới / tham số tuỳ chọn | Không truyền = như cũ | Võ Hoàng |

## 8. Rủi ro

| # | Rủi ro | Cách xử lý |
|---|---|---|
| R1 | Hoá đơn điện tử: số lượng lẻ quá số chữ số nhà cung cấp hoá đơn nhận | Kiểm trên bản thử với 3 chữ số trước khi bật công tắc ở đơn vị chạy thật; nhà cung cấp chỉ nhận ít hơn 3 thì báo lại trước khi bật |
| R2 | Sai số dấu phẩy động (0,1 + 0,2) | Mọi phép cộng SL dùng `r4`; tiền luôn `roundMoney` |
| R3 | ĐVT nhỏ nhất là Gam (tỉ lệ Kg 1000): bán 0,155 Kg = 155 Gam — tồn nguyên | Không vấn đề; tồn quy về đơn vị nhỏ nhất |
| R4 | ĐVT nhỏ nhất là Kg (tỉ lệ 1): tồn là số lẻ | Sổ kho `numeric(18,4)` đã chịu được; báo cáo tồn hiện tới 3 chữ số lẻ |
| R5 | Đổi cờ / công tắc khi máy bán đang mở giỏ | Danh mục tải lại theo `version`, bootstrap tải lại; máy chủ kiểm theo cờ + công tắc lúc nhận đơn |
| R6 | Đơn mất mạng gửi bù có số lẻ sai luật | **Đã chốt 25/12 (cách B):** nhận + ghi sổ theo tiền đã thu, không trùng; chờ duyệt BH13 lý do `QTY_DECIMAL` (lý do trong dữ liệu đơn, không phải mã lỗi); duyệt như các lý do mất mạng khác |

## 9. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 10. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 25/12/2026 | Đổi số migration lõi 0269 → **0273** (`0273_dvt_ban_so_le.sql`): dev đã dùng 0269; Võ Hoàng chốt 25/12, dấu duyệt migration đóng lại |
| 25/12/2026 | R6 cách B (Võ Hoàng chốt 25/12): đơn mất mạng gửi bù sai luật số lẻ → chờ duyệt BH13 lý do `QTY_DECIMAL`; test T8 khoá thêm chờ duyệt + duyệt được, đơn số lẻ hợp lệ không bị đánh dấu |
| 23/12/2026 | Tạo phiếu theo chốt 23/12 mục 8 (8a-A, 8b-B), số cũ NT-DM-031 |
| 24/12/2026 (chiều) | Khớp với code nhánh `feat/nt-dm-033-ban-so-le`: migration 0269 (cột `allow_decimal`, khung nhìn thêm `allow_decimal` / `updated_at`); lỗi máy chủ là 400 `VALIDATION_ERROR` `details.field = 'lines.unitQty'` + `details.items` (bỏ mã `POS_QTY_DECIMALS`); đơn gửi bù nhận không kiểm, chưa đánh dấu (R6 còn mở) |
| 24/12/2026 | Đổi số NT-DM-031 → NT-DM-033 (NT-DM-031, NT-DM-032 đã dùng cho phiếu khác). Chốt 24/12 câu 1: một luật chung tối đa 3 chữ số lẻ, cột tích "Cho bán số lẻ" ở DM15 (tích sẵn Kg, Lít, Mét, Gam), bỏ số chữ số lẻ theo ĐVT; thêm công tắc BH17 ⑦ mặc định tắt; ghi rõ sửa lỗi bill in "0"; trạng thái Đã chốt (Võ Hoàng chốt 24/12/2026) |
