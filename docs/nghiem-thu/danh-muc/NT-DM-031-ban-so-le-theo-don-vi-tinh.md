# NT-DM-031 · Bán số lẻ theo đơn vị tính (0,3 kg rau, 0,15 kg ớt)
<!-- [2026-12-23 11:04 PM Võ Hoàng] NGHIEM-THU — NT-DM-031: tạo phiếu theo chốt 23/12 mục 8 (8a-A cờ ở DM15, 8b-B tem cân để đợt sau) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục › Đơn vị tính (DM15); Bán hàng — máy bán POS (module `pos`), khuyến mại BH18, trả hàng |
| Màn hình | **DM15 Đơn vị tính** (`apps/web/src/screens/kho.ts:100`, id `he-thong.don-vi-tinh`, trang `apps/web/src/features/catalog/UnitNamesPage.tsx`); máy bán: ô số lượng, bill, hộp trả hàng |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 23/12/2026 mục 8 (Ớt Chuông bán rau củ quả theo cân) |
| Ngày tạo | 23/12/2026 |
| Trạng thái | **Đã chốt 23/12 — Võ Hoàng** (chưa code; phần ô số lượng máy bán đã có commit `01afff18` trên nhánh `feat/pos-dot-23-12` của open-pos) |
| Phạm vi nhánh | open-ketoan một dòng code (không công tắc: ĐVT không tích thì như cũ). Máy bán: **main + ot-chuong** |
| Trụ cột / tiêu chí | Một migration lõi (cột mới ở `unit_names` + khung nhìn `bizcity_read.unit_names`). Thêm trường tuỳ chọn ở `SaleUnit` của hợp đồng máy bán |

## 1. Mục đích

Hàng bán theo cân (rau, củ, quả, thịt, ớt, hành, tỏi) phải bán được số lẻ: 0,3 kg cải, 0,15 kg ớt, 1,25 kg thịt. Hàng bán theo cái / hộp / lon vẫn chỉ bán số nguyên để thu ngân không gõ nhầm "0,5 hộp".

Câu hỏi của người dùng "khai theo từng mặt hàng thì mất thời gian, tự đoán thì ai đoán": chốt **khai một lần theo tên ĐVT** ở DM15 (8a-A). Mọi mặt hàng bán bằng ĐVT "Kg" tự cho số lẻ, không phải khai từng mã.

## 2. Hiện trạng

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

## 3. Cách làm

### 3.1 DM15 — cờ "Cho bán số lẻ"

- Bảng `unit_names` thêm cột `decimal_places smallint NOT NULL DEFAULT 0 CHECK (decimal_places BETWEEN 0 AND 3)`. `0` = không cho lẻ.
- Màn DM15 (component có sẵn: `DataGrid`, `Field`, `Modal` trong `UnitNamesPage.tsx`):
  - Lưới thêm cột **Bán số lẻ** (`type: 'check'`, tích khi `decimal_places > 0`) và **Số chữ số lẻ** (số, 1–3).
  - Hộp sửa thêm ô tích "Cho bán số lẻ" + ô "Số chữ số lẻ (tối đa 3)", gợi ý: *"Kg 3 chữ số = bán tới 0,001 kg (1 gam)"*.
  - Nhập Excel DM15 (`NhapExcelWizard`, NT-DM-004) thêm cột "Số chữ số lẻ" (trống = 0).
- Migration đặt sẵn cho **mọi đơn vị** (chỉ dòng đang 0, không ghi đè): `Kg` = 3, `Lít` = 3, `Mét` = 2. `Gam`, `Ml` để 0. Kế toán đổi được ở DM15.
- Khung nhìn `bizcity_read.unit_names` thêm cột `decimal_places`.
- Đổi cờ ghi nhật ký như sửa ĐVT hiện tại (`writeAudit`), quyền `he-thong:unit-update` có sẵn.

### 3.2 Danh mục gửi máy bán

- `catalog.ts` nối thêm `LEFT JOIN bizcity_read.unit_names un ON lower(un.name) = lower(bp.unit)`; `CatalogRow` thêm `decimal_places`.
- `SaleUnit` thêm `decimals?: 0 | 1 | 2 | 3` (vắng = 0). Ví dụ mặt hàng ớt:

```json
{ "sku": "RAU-OT-01", "name": "Ớt tươi", "unitName": "Gam",
  "units": [ { "unit": "Gam", "ratio": 1, "price": 120, "isDefault": false, "decimals": 0 },
             { "unit": "Kg", "ratio": 1000, "price": 120000, "isDefault": true, "decimals": 3 } ] }
```

- Phiên bản danh mục (`catalogVersion`) tính thêm `max(updated_at)` của `unit_names`, để đổi cờ là máy bán tải lại.

### 3.3 Máy chủ nhận đơn

- Kiểm SL theo ĐVT bán: số chữ số lẻ của `unitQty` vượt `decimals` của ĐVT → từ chối `POS_QTY_DECIMALS` ("Kg chỉ bán tới 3 chữ số lẻ" / "Hộp không bán số lẻ") ở đúng dòng. Đơn mất mạng gửi bù: nhận, đánh dấu chờ duyệt như lệch khác (không chặn hàng đã giao).
- **Làm tròn:** SL lưu tới 4 chữ số (`numeric(18,4)`); SL quy đổi = `r4(unitQty × unitRatio)`. Tiền dòng = `roundMoney(giá × SL)` tới **đồng** (như hiện tại). Đơn giá trên phiếu bán là số suy ra (`roundMoney(thành tiền / SL)`), thành tiền là số gốc.
- Sửa so sánh số thực ở `order.ts:264` thành so theo `r4`.

### 3.4 Máy bán

- Ô SL truyền `decimals` của ĐVT đang chọn vào `NumberCell` (đã có prop). Đổi ĐVT sang loại không lẻ mà SL đang lẻ → làm tròn xuống, báo "Đổi sang Hộp: số lượng 1,5 → 1".
- Nút − / +: bước 1 như cũ; SL < 1 thì nút − tắt (gõ số ở ô).
- Kẹp theo tồn: `maxSaleQty` với ĐVT cho lẻ = làm tròn xuống theo `decimals` (không `floor` về số nguyên); câu báo in đúng số lẻ.
- Định dạng số lượng: hàm mới `formatQty(qty, decimals)` trong pos-core (vi-VN, tối đa `decimals` chữ số, bỏ số 0 thừa: "0,3", "1,25"). Dùng ở giỏ, bill, Đơn hàng, chốt ca, hộp trả hàng. Bill **không** dùng `formatVnd` cho số lượng nữa.

### 3.5 Khuyến mại theo số lượng

- Bậc số lượng (`qtyTiers`, `price_lines` `basis: 'qty'`) so `SL ≥ min` theo số lẻ: 0,9 kg không đạt bậc "từ 1 kg"; 1,2 kg đạt.
- Mua X tặng Y: số lần = `floor(SL / X)` như hiện tại (1,8 kg với X = 1 kg → 1 lần).
- Ô "Từ SL" ở BH18 cho nhập số lẻ (tối đa 3 chữ số) — khuôn đã là số thực dương.
- Không sửa engine cũ pos-core (không dùng khi nối kế toán).

### 3.6 Trả hàng

- Hộp trả hàng dùng `decimals` của ĐVT dòng đã bán; trả tối đa SL còn trả được (đã bán − đã trả), so theo `r4`.
- Tiền hoàn chia theo tỷ lệ SL như hiện tại, làm tròn đồng; lần trả cuối lấy phần còn lại để tổng hoàn = tiền dòng.

### 3.7 Để đợt sau (8b-B)

Tem cân điện tử (mã vạch in sẵn khối lượng / tiền, tiền tố 2x). Phiếu này không đọc tem cân.

## 4. Ví dụ số liệu (giả)

| Ca | Mặt hàng | ĐVT (số lẻ) | Giá / ĐVT | SL gõ | SL lưu | Thành tiền | Bill in |
|---|---|---|---|---|---|---|---|
| V1 | Cải ngọt | Kg (3) | 25.000 | 0,3 | 0,3000 | 7.500 | 0,3 Kg · 7.500 |
| V2 | Ớt tươi | Kg (3) | 120.000 | 0,155 | 0,1550 | 18.600 | 0,155 Kg · 18.600 |
| V3 | Hành lá | Kg (3) | 33.333 | 0,333 | 0,3330 | 11.100 (11.099,889 làm tròn) | 0,333 Kg · 11.100 |
| V4 | Sữa hộp | Hộp (0) | 30.000 | 0,5 | — | — | ô giữ số cũ (máy); máy chủ từ chối `POS_QTY_DECIMALS` |
| V5 | Thịt ba chỉ | Kg (3) | 150.000 | 1,2 | 1,2000 | 180.000; bậc "từ 1 kg giảm 10 %" → −18.000 | 1,2 Kg · 162.000 |
| V6 | Trả 0,1 kg của V1 | | | 0,1 | 0,1000 | hoàn 2.500 | |

## 5. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả mong đợi |
|---|---|---|
| T1 | DM15: tích "Cho bán số lẻ" cho Kg, 3 chữ số; lưu; nhập Excel cột "Số chữ số lẻ" | Lưu được; nhật ký có dòng; Excel nhận 0–3, ngoài khoảng báo đúng dòng |
| T2 | Sau migration | Kg = 3, Lít = 3, Mét = 2 ở mọi đơn vị; ĐVT đã khai khác 0 không bị ghi đè |
| T3 | `catalog-snapshot` | `units[].decimals` đúng theo DM15; đổi cờ → `version` đổi |
| T4 | Bán V1, V2, V3 (máy bán + máy chủ) | SL, thành tiền như bảng §4; tồn trừ 300 g / 155 g / 333 g; phiếu bán qty 0,3 / 0,155 / 0,333 |
| T5 | V4 gửi thẳng API | `POS_QTY_DECIMALS` ở dòng đó |
| T6 | V5 | Bậc số lượng áp đúng; 0,9 kg không áp |
| T7 | Kẹp tồn: tồn 250 g, gõ 0,3 Kg | Kẹp về 0,25 Kg, câu báo "0,3 → 0,25 Kg" |
| T8 | Bill V1–V3 | In số lẻ đúng, không in "0" |
| T9 | Trả V6, rồi trả tiếp 0,2 kg | Lần 1 hoàn 2.500; lần 2 hoàn 5.000; tổng = 7.500 |
| T10 | Hàng bán bằng Hộp, Lon (ĐVT không tích) | Như cũ, ô số lượng chỉ nhận số nguyên |

Test dự kiến: `apps/api/test/nt-dm-031-ban-so-le.test.ts` (T2–T6, T9 phía máy chủ); máy bán `NumberCell.test.tsx` (đã có), `receipt.test.ts`, `verify.test.ts`, `ReturnDialog` (T7–T10).

## 6. Chốt thiết kế (R-FLOW §3)

| Thứ dùng chung bị đổi | Bản | Tương thích ngược | Ai duyệt |
|---|---|---|---|
| Lược đồ lõi: `unit_names.decimal_places` + khung nhìn `bizcity_read.unit_names` (danh sách khung nhìn ở `docs/contracts/BIZCITY-DATA-v1.md` §Phase 2) | Migration lõi mới, số lấy bằng `scripts/so-tiep-theo.mjs` lúc code; **thêm cột**, không đổi cột cũ | Cột có mặc định 0 → mọi ĐVT cũ như trước; khung nhìn chỉ thêm cột cuối | Dấu duyệt migration lõi: Võ Hoàng đóng dấu thay theo giao quyền 03/12, ghi quyết định ở mô tả PR |
| Hợp đồng máy bán `SaleUnit` (`react/openapi/pos.yaml`) thêm `decimals?` | openapi máy bán 0.1.x, trường tuỳ chọn | Máy bán cũ bỏ qua → vẫn chỉ cho số nguyên ở máy (an toàn); máy chủ vẫn nhận số lẻ như hôm nay | Võ Hoàng (chủ module `pos` + open-pos) |
| Luật kiểm đơn máy bán: lỗi mới `POS_QTY_DECIMALS` | Mã lỗi mới trong bản đồ lỗi màn bán | Đơn cũ không bị kiểm lại | Võ Hoàng |
| pos-core: `formatQty`, `maxSaleQty(available, ratio, decimals?)` | Hàm mới / tham số tuỳ chọn | Không truyền `decimals` = như cũ | Võ Hoàng |

## 7. Rủi ro

| # | Rủi ro | Cách xử lý |
|---|---|---|
| R1 | Hoá đơn điện tử: số lượng lẻ quá số chữ số nhà cung cấp hoá đơn nhận | Kiểm trên bản thử với 3 chữ số trước khi bật cho Ớt Chuông; nếu nhà cung cấp chỉ nhận 2 chữ số thì giới hạn tối đa 2 cho ĐVT có hàng lên hoá đơn |
| R2 | Sai số dấu phẩy động (0,1 + 0,2) | Mọi phép cộng SL dùng `r4`; tiền luôn `roundMoney` |
| R3 | ĐVT nhỏ nhất là Gam (tỉ lệ Kg 1000): bán 0,155 Kg = 155 Gam — tồn nguyên | Không vấn đề; tồn quy về đơn vị nhỏ nhất |
| R4 | ĐVT nhỏ nhất là Kg (tỉ lệ 1): tồn là số lẻ | Sổ kho `numeric(18,4)` đã chịu được; báo cáo tồn hiện số lẻ theo `decimals` |
| R5 | Đổi cờ khi máy bán đang mở giỏ | Danh mục tải lại theo `version`; máy chủ kiểm theo cờ lúc nhận đơn |

## 8. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 23/12/2026 | Tạo phiếu theo chốt 23/12 mục 8 (8a-A, 8b-B) |
