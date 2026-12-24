# NT-BH-143 · Combo bộ sản phẩm (pool): hai mục cùng dạng bảng nhiều mức, giảm % hoặc giảm tiền
<!-- [2026-12-23 11:04 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: tạo phiếu theo chốt 23/12 mục 10 phần pool (10a-A); khuôn mới sale.promo.pool_combo@3, giữ @2 đọc được (đóng góp) -->
<!-- [2026-12-24 02:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-141: đổi số từ NT-BH-138 (trùng phiếu SEC-08); chốt 24/12 câu 3 (đủ SL tối thiểu, không dung sai) + câu 4 (giảm tiền mỗi SP tính trên đơn vị nhỏ nhất); R1 đổi khuôn @2→@3 cần xác minh với chủ lõi (đóng góp) -->
<!-- [2026-12-24 03:49 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: đổi số từ NT-BH-141 (NT-BH-141 đã dùng cho phiếu Store Day realtime trên main) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chính sách bán hàng (module `pos`), khuôn luật khuyến mại ở Core (`apps/api/src/modules/system/rule-contracts`), máy bán POS (chỉ hiển thị) |
| Màn hình | BH18 › Thêm / sửa chương trình › loại **Combo bộ sản phẩm** |
| Bộ phận yêu cầu | Kế toán / bán hàng — Võ Hoàng, chốt 23/12/2026 mục 10, chốt lại 24/12/2026 câu 3, câu 4 |
| Ngày tạo | 23/12/2026 |
| Trạng thái | **Đã chốt (Võ Hoàng chốt 24/12/2026)** — chưa code. Còn một điểm **cần xác minh với chủ lõi** trước khi code (§7 R1), đã có phương án dự phòng |
| Phạm vi nhánh | open-ketoan (một dòng code). Máy bán main + ot-chuong: không đổi cách tính (Core tính), chỉ đổi chữ hiển thị nếu cần |
| Liên quan | [NT-BH-049](NT-BH-049-khuyen-mai-du-nhu-plugin-cu.md) (khuôn `pool_combo@2`), [NT-BH-133](NT-BH-133-ctkm-chi-mot-cach-khach-bat-buoc-hach-toan.md) (`only`), [NT-BH-144](NT-BH-144-combo-gia-co-dinh.md) (combo giá cố định — loại riêng), [NT-DM-033](../danh-muc/NT-DM-033-ban-so-le-theo-don-vi-tinh.md) (số lẻ) |
| Trụ cột / tiêu chí | Không migration, không quyền mới. Khuôn luật mới `sale.promo.pool_combo@3`; chương trình `@2` đã phát hành vẫn tính như cũ |

## 1. Hiện trạng

| # | Chỗ | Đang làm | Dẫn |
|---|---|---|---|
| 1 | Form BH18, khối `f.type === 'pool'` | Bảng mã pool dùng `BangDong` (có **Import Excel**). Mục "Mức giảm theo số lượng (mua cùng SKU)" là **bảng tay** (`<table>` + "+ Thêm mức"), chỉ có cột "Từ SL · % giảm". Mục "Quy tắc combo (mua khác nhau)" chỉ **một** ô "Số SP khác nhau tối thiểu" + **một** ô "% Giảm combo" — không thêm được mức, không giảm tiền | `modules/pos/web/screens/khuyen-mai/PolicyForm.tsx:555-590` |
| 2 | `BangDong` | Thành phần bảng nhiều dòng khai ở ngoài form (NT-BH-104): thêm / xoá dòng, nút Import Excel (`moPaste` → hộp dán), đếm mã. Kiểu dòng buộc có `sku` | `PolicyForm.tsx:45-75`, hộp dán `:600-615` |
| 3 | Form → tham số | `qtyTiers: [{ min, pct }]`, `combo: { minDistinct, pct }`, `only` | `modules/pos/web/screens/khuyen-mai/old-types.ts:274-290`, đọc ngược `:443-448`; `OLD_TYPES` dòng `pool` → `sale.promo.pool_combo@2` `:27` |
| 4 | Khuôn Core | `pool_combo@2`: `qtyTiers[].pct` bắt buộc, `combo` một mức `{ minDistinct, pct }`. Giảm % theo `Math.round(qty × price)` từng dòng | `apps/api/src/modules/system/rule-contracts/sale-promo-v2.ts:735-830` |
| 5 | Cách "giảm tiền / đơn vị" đã có ở khuôn khác | `price_lines@2` có `way = { pct, amountPerUnit, unitPrice }` (đúng một cách) và hàm tính tiền giảm có trần = tiền dòng | `sale-promo-v2.ts:138`, `:193-199` |
| 6 | Máy bán | Gửi giỏ lên `POST /api/v1/policies/evaluate`, Core tính. Engine cũ trong pos-core (`evaluatePoolCombo` đọc `pool_skus`) **không dùng** khi nối kế toán | `react/src/features/promotions/corePromotions.ts:10`, `offlinePromo.ts:10`; `react/packages/pos-core/src/promo/engine.ts:1047-1093` |
| 7 | Danh sách khuôn mở cho bản nháp | `PROMO_CONTRACTS` có `pool_combo@2`; `skusOf` lấy mã để kiểm trùng | `modules/pos/api/domain/promo.ts:12-18`, `:45` |

## 2. Chốt 23/12/2026 (10a-A)

1. Hai mục **cùng một dạng bảng nhiều dòng** (`BangDong` có sẵn, có Import Excel), mỗi mục **thêm được nhiều mức**.
2. Mỗi dòng chọn cách giảm: **%** hoặc **số tiền cố định trên mỗi sản phẩm**.
3. Mục combo có nhiều mức: "Từ N SP khác nhau → giảm".
4. Giữ ô "Chỉ áp một cách tính" của NT-BH-133.

**Chốt 24/12/2026 (Võ Hoàng):**

| Câu | Chốt |
|---|---|
| 3 | Hàng cân (số lẻ): phải đạt **đủ** số lượng tối thiểu của bậc mới được áp, **không dung sai** (bậc "từ 0,5 kg" thì 0,48 kg không áp) |
| 4 | "Giảm tiền mỗi sản phẩm" tính trên **đơn vị nhỏ nhất** của mã: giảm 5.000 đ / hộp, khách mua 1 thùng 24 hộp → giảm 5.000 × 24 = **120.000** |

## 3. Cách làm

### 3.1 Khuôn mới `sale.promo.pool_combo@3`

```ts
// tham số (zod, .strict())
{
  ...common,                                    // ngày, giờ, điều kiện, ưu tiên… như @2
  skus: string[1..500],
  only?: 'qty' | 'combo',
  qtyTiers:   { min: number>0;      pct?: number(0,100]; amountPerUnit?: number>0 }[0..20],
  comboTiers: { minDistinct: int≥1; pct?: number(0,100]; amountPerUnit?: number>0 }[0..20],
}
```

- Mỗi dòng **đúng một** trong `pct` / `amountPerUnit` (dùng lại `wayCount` / hàm tính tiền giảm của `price_lines@2`). Kiểm phát hành: hai cột cùng điền hoặc cùng trống → lỗi ở đúng dòng.
- `amountPerUnit` = số đồng giảm trên **mỗi đơn vị nhỏ nhất** của mã (chốt 24/12 câu 4; như `price_lines@2` khi không khai ĐVT). Tiền giảm dòng = `min(tiền dòng, round(SL quy về đơn vị nhỏ nhất × amountPerUnit))`. Vd 5.000 đ / hộp, bán 1 thùng (tỉ lệ 24) → 24 × 5.000 = 120.000.
- **Combo:** lấy mức có `minDistinct` lớn nhất mà số mã khác nhau trong giỏ đạt; áp cho **mọi dòng pool**.
- **Số lượng:** mỗi mã lấy bậc `min` lớn nhất mà tổng SL của mã đạt (so `≥ min − EPS`, EPS chỉ để khử sai số dấu phẩy động, **không phải dung sai** — chốt 24/12 câu 3; số lẻ được — NT-DM-033).
- `only` vắng = như @2: đủ combo thì combo, chưa đủ thì bậc số lượng.
- Kiểm phát hành giữ các kiểm của @2 và thêm: `comboTiers` tăng dần theo `minDistinct`, không trùng; `minDistinct` lớn nhất ≤ số mã pool; `only = 'combo'` phải có ít nhất một dòng combo.
- `detail` trả `{ distinct, combo: boolean, comboTier?: minDistinct, tiers: [{ sku, min }] }` để BH18 / máy bán giải thích.

### 3.2 Bản cũ `@2`

- Giữ `pool_combo@2` trong `RULE_CONTRACTS`: chương trình đã phát hành tính như cũ, không chuyển đổi dữ liệu.
- Form đọc được cả hai: mở bản `@2` thì đổi sang dạng bảng (`combo` một mức → `comboTiers` một dòng; `qtyTiers[].pct` giữ). **Lưu** thì luôn ghi `@3` (bản mới của chương trình, R-COMBO-2 / Policy Registry: bản đã phát hành không sửa, đổi = bản mới).
- `PROMO_CONTRACTS` và `skusOf` thêm `pool_combo@3`.

### 3.3 Form BH18

```
┌ Combo bộ sản phẩm ─────────────────────────────────────────────────────┐
│ Mã trong pool        [BangDong: STT | Mã SKU | Tên]   + Thêm · Import Excel │
│ ☐ Chỉ áp một cách tính  ( ) Theo số lượng  ( ) Theo combo                │
│ Mức giảm theo số lượng (mua cùng SKU)                                    │
│   [BangDong: STT | Từ SL | Cách giảm (% / đ mỗi SP) | Mức giảm]          │
│   + Thêm mức · Import Excel                                              │
│ Quy tắc combo (mua khác nhau)                                            │
│   [BangDong: STT | Từ số SP khác nhau | Cách giảm (% / đ mỗi SP) | Mức giảm] │
│   + Thêm mức · Import Excel                                              │
└───────────────────────────────────────────────────────────────────────────┘
```

- Hai bảng mức dùng **`BangDong` có sẵn**, không viết bảng mới. Nới kiểu dòng của `BangDong` (`R extends { sku: string }` → dòng có khoá đếm tuỳ chọn) để dùng được cho dòng mức; ô đếm hiện "n mức" thay "n mã".
- Ô "Cách giảm" là ô chọn `%` / `đ mỗi SP`; ô "Mức giảm" một số.
- Import Excel: `PASTE_COLS` theo đích dán: `poolTiers` = `Từ SL | % giảm | Giảm đ mỗi SP`, `poolComboTiers` = `Từ số SP khác nhau | % giảm | Giảm đ mỗi SP`. Bỏ dòng tiêu đề theo "cột 1 không phải số" (khác bảng mã: "cột 1 không phải mã").
- Mục không áp (theo "Chỉ áp một cách tính") mờ đi như NT-BH-133.
- Câu "Cách tính" (`GoiY`) đổi theo dữ liệu: "Đủ 3 mã khác nhau giảm 15 %; đủ 2 mã giảm 10 %; chưa đủ thì từ 2 cái giảm 5.000 đ mỗi cái".

### 3.4 Máy bán

Không đổi cách tính (Core trả `discounts[]` theo dòng). Bảng khuyến mại / thẻ chương trình đọc `detail.comboTier` để hiện "Combo 3 mã: −15 %". Engine cũ pos-core không sửa.

## 4. Ví dụ số liệu (giả)

Pool: A (100.000 / cái), B (50.000 / cái), C (40.000 / cái).
`qtyTiers`: từ 2 cái giảm 10 %; từ 5 cái giảm 8.000 đ mỗi cái.
`comboTiers`: từ 2 mã giảm 5 %; từ 3 mã giảm 6.000 đ mỗi SP.

| Ca | Giỏ | Cách áp | Giảm |
|---|---|---|---|
| V1 | 1 A + 1 B | combo mức 2 mã, 5 % | A 5.000 + B 2.500 = **7.500** |
| V2 | 1 A + 1 B + 2 C | combo mức 3 mã, 6.000 đ / SP | A 6.000 + B 6.000 + C 12.000 = **24.000** |
| V3 | 3 A | chưa đủ combo; A đạt bậc 2 cái 10 % | **30.000** |
| V4 | 6 B | bậc 5 cái, 8.000 đ / cái | **48.000** |
| V5 | 1 C (40.000) với mức "giảm 50.000 đ / SP" | trần = tiền dòng | **40.000** |
| V6 | 3 A + 1 B, `only = 'qty'` | không xét combo; A bậc 2 cái 10 % | **30.000** |
| V7 | Chương trình `@2` cũ (combo 2 mã 20 %, bậc 2 cái 10 %), 1 A + 1 B | như cũ | **30.000** |
| V8 | Mã D (hộp 12.000; Thùng tỉ lệ 24), bậc "từ 1 giảm 5.000 đ mỗi SP"; giỏ 1 Thùng D | 24 hộp × 5.000 (đơn vị nhỏ nhất) | **120.000** |
| V9 | Mã E bán theo Kg (đơn vị nhỏ nhất Gam), bậc "từ 0,5 kg giảm 10 %"; giỏ 0,48 kg | chưa đủ 0,5 kg, không dung sai | **0** |

## 5. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả mong đợi |
|---|---|---|
| T1 | Vector khuôn V1–V6, V8, V9 (`apps/api/test/sale-promo-v2.test.ts` thêm bộ `pool_combo@3`) | Đúng số ở §4 |
| T2 | Kiểm phát hành: dòng có cả % và đ; `comboTiers` không tăng dần; `minDistinct` > số mã | Báo lỗi đúng dòng (`path` = `comboTiers.1` …) |
| T3 | Chương trình `@2` đã phát hành (V7) | Kết quả như trước phiếu này |
| T4 | Mở `@2` trên form, sửa ngày, lưu | Bản mới ghi `@3`, nội dung tương đương (combo một mức) |
| T5 | Import Excel vào bảng mức (3 dòng, có tiêu đề) | Thêm 3 dòng, bỏ dòng tiêu đề |
| T6 | BH18 kiểm trùng mã giữa hai chương trình pool `@3` | `skusOf` thấy mã của `@3` |
| T7 | Máy bán (nối kế toán), giỏ V2 | Bảng khuyến mại hiện "Combo 3 mã", giảm 24.000 |
| T8 | Số lẻ: A bán theo Kg, bậc "từ 1,5 kg 10 %", giỏ 1,6 kg; rồi giỏ 1,49 kg | 1,6 kg áp bậc; 1,49 kg không áp |

## 6. Chốt thiết kế (R-FLOW §3)

| Thứ dùng chung bị đổi | Bản | Tương thích ngược | Ai duyệt |
|---|---|---|---|
| Khuôn luật Policy Registry `sale.promo.pool_combo` (`RULE_CONTRACTS`, `bizcity_policy@1` — `docs/contracts/BIZCITY-POLICY-v1.md`) | **`@3` mới**; `@2` giữ nguyên, vẫn đăng ký | Chương trình `@2` tính như cũ; máy bán không đổi khuôn gọi (`/policies/evaluate`) | Võ Hoàng; báo người phụ trách Core khuyến mại vì đổi `RULE_CONTRACTS` |
| Danh sách khuôn mở cho bản nháp `PROMO_CONTRACTS`, `skusOf` (module `pos`) | thêm `@3` | thêm, không bỏ | Võ Hoàng |
| Thành phần `BangDong` (nội bộ `PolicyForm.tsx`) | nới kiểu dòng | các bảng mã đang dùng không đổi | Võ Hoàng |

## 7. Rủi ro

| # | Rủi ro | Cách xử lý |
|---|---|---|
| R1 | **Cần xác minh với chủ lõi.** Policy Registry có thể không cho một chương trình đổi khuôn giữa hai bản (`pool_combo@2` → `@3`) | Hỏi chủ lõi (người phụ trách Core khuyến mại / Policy Registry) trước khi code, rồi kiểm bằng T4. **Dự phòng** nếu không cho: sửa chương trình `@2` vẫn lưu `@2` khi nội dung còn biểu diễn được bằng `@2` (một mức combo, chỉ %), chỉ lưu `@3` khi có mức mới hoặc giảm tiền; ghi rõ trên form |
| R2 | "đ mỗi SP" khi mã có nhiều ĐVT (Lốc 4 hộp, Thùng 24 hộp) | **Đã chốt 24/12 câu 4:** tính trên đơn vị nhỏ nhất (Hộp), V8. Nhãn cột ghi "đ / ĐVT nhỏ nhất" |
| R3 | Bậc % và bậc tiền trộn trong cùng mục | Cho phép; mỗi dòng một cách |

## 8. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 23/12/2026 | Tạo phiếu theo chốt 23/12 mục 10 (10a-A), số cũ NT-BH-138 |
| 24/12/2026 | Đổi số NT-BH-138 → NT-BH-141 (NT-BH-138, 139, 140 đã dùng cho phiếu khác). Chốt 24/12 câu 3 (đủ SL tối thiểu, không dung sai — V9) và câu 4 (giảm tiền mỗi SP trên đơn vị nhỏ nhất — V8). R1 ghi rõ cần xác minh với chủ lõi, giữ dự phòng. Trạng thái Đã chốt (Võ Hoàng chốt 24/12/2026) |
| 24/12/2026 (chiều) | Đổi số NT-BH-141 → NT-BH-143 (NT-BH-141 đã dùng cho phiếu Store Day realtime; NT-BH-144 là phiếu combo giá cố định) |
