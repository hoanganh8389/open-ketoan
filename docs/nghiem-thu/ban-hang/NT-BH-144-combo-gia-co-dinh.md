# NT-BH-144 · Loại chương trình mới "Combo giá cố định" (nhiều bộ, mỗi bộ một giá trọn)
<!-- [2026-12-23 11:04 PM Võ Hoàng] NGHIEM-THU — NT-BH-142: tạo phiếu theo chốt 23/12 mục 10 phần combo giá cố định (10b-A, 10c-A); khuôn sale.promo.combo@2 dựa trên combo@1 có sẵn, theo R-COMBO (đóng góp) -->
<!-- [2026-12-24 02:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-142: đổi số từ NT-BH-139 (trùng phiếu POS-SETTINGS-READ); chốt 24/12 câu 3 — hàng cân phải đủ SL tối thiểu mới được giá combo, không dung sai; câu 4 — SL quy về đơn vị nhỏ nhất (đóng góp) -->
<!-- [2026-12-24 04:04 PM Võ Hoàng] NGHIEM-THU — NT-BH-144: đổi số từ NT-BH-142 (NT-BH-142 đã giữ chỗ cho BH10-LEDGER-VERSION trên main) (đóng góp) -->
<!-- [2026-12-26 10:56 AM Võ Hoàng] NGHIEM-THU — NT-BH-144: ghi chốt 25/12 B2–B4 và chốt 26/12 B6, bản chụp đơn `lines[].combo` là mảng `{ key, code, name, times, qty?, amount? }`, `detail` của khuôn có `amount`, `cappedFrom`, `capPct`, `reasons` (đóng góp) -->
<!-- [2026-12-26 11:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-144: B5 trần theo cả bộ chỉ áp khi chương trình có nhập trần (chốt 25/12) (đóng góp) -->
<!-- [2026-12-26 11:02 AM Võ Hoàng] NGHIEM-THU — NT-BH-144: bill máy bán chốt 26/12 — gom nhóm theo bộ, hàng in giá gốc, "Giá lẻ X - giảm Y", thuế theo từng thuế suất trên TỔNG THANH TOÁN (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chính sách bán hàng (module `pos`), khuôn luật khuyến mại ở Core, máy bán POS (hiển thị), BH10 Phiếu bán (dùng chung khuôn) |
| Màn hình | BH18 › Thêm chương trình › loại mới **Combo giá cố định** |
| Bộ phận yêu cầu | Kế toán / bán hàng — Võ Hoàng, chốt 23/12/2026 mục 10 (vd Ớt Chuông "1 bí đỏ + 500 g thịt = 200.000đ"), chốt lại 24/12/2026 câu 3, câu 4; chốt 25/12/2026 B2–B5; chốt 26/12/2026 B6, bản chụp đơn |
| Ngày tạo | 23/12/2026 |
| Trạng thái | **Đã chốt (Võ Hoàng chốt 24/12, 25/12, 26/12/2026)** — đã code (nhánh `feat/nt-bh-144-bill-combo`, chưa vào dev), chờ nghiệm thu |
| Phạm vi nhánh | open-ketoan một dòng code (loại chương trình, không công tắc). Máy bán main + ot-chuong: không đổi cách tính |
| Liên quan | [NT-BH-143](NT-BH-143-combo-bo-san-pham-bang-nhieu-muc-giam-tien.md) (pool), [NT-BH-063](NT-BH-063-form-theo-buoc-nhieu-combo.md) (nhiều combo mua – tặng), [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) (hạn mức), [NT-BH-133](NT-BH-133-ctkm-chi-mot-cach-khach-bat-buoc-hach-toan.md) (hạch toán thủ công, bắt buộc khách), [NT-DM-033](../danh-muc/NT-DM-033-ban-so-le-theo-don-vi-tinh.md) (số lẻ — ví dụ 500 g thịt cần phiếu này), luật [R-COMBO](../../rules/RULE-COMBO.md) |
| Trụ cột / tiêu chí | Không migration, không quyền mới, không mặt hàng mới. Khuôn luật mới `sale.promo.combo@2`; `combo@1` giữ nguyên |

## 1. Hiện trạng

| # | Chỗ | Đang làm | Dẫn |
|---|---|---|---|
| 1 | Khuôn `sale.promo.combo@1` (Core) | **Một** bộ: `items: [{ sku, qty }]` + `comboPrice` / `discountPct` / `discountAmount`, `maxCombos`. Số bộ = `min(floor(SL mã / SL trong bộ))`; tiền giảm = giá lẻ của bộ − giá bộ, **chia về các dòng theo tiền** (`distribute`); chỉ phần hàng thuộc bộ được tính, phần dư giá thường | `apps/api/src/modules/system/rule-contracts/sale-promo.ts:297-337`, đăng ký `:476` |
| 2 | BH18 | Chỉ hiện các loại cũ (`OLD_TYPES`); `combo@1` không có trên form. "Combo bộ sản phẩm" ở BH18 là **pool** (giảm %), không phải giá trọn bộ | `modules/pos/web/screens/khuyen-mai/old-types.ts:19-31` |
| 3 | Khuôn mở cho bản nháp | `PROMO_CONTRACTS` có `combo@1`; `skusOf('sale.promo.combo@1')` lấy mã các thành phần | `modules/pos/api/domain/promo.ts:12-18`, `:49` |
| 4 | Mẫu nhiều bộ trên form | Mua X tặng Y có "+ Thêm combo mua – tặng" (tối đa 20), mỗi combo một `BangDong` | `modules/pos/web/screens/khuyen-mai/PolicyForm.tsx:493-527` |
| 5 | Máy bán | Core tính ở `POST /policies/evaluate`; máy chỉ hiện dòng giảm | `react/src/features/promotions/corePromotions.ts:10` |

## 2. Chốt 23/12/2026

| Câu | Chốt |
|---|---|
| 10b | **A** — loại chương trình **mới** "Combo giá cố định", nhiều bộ trong một chương trình (không nhét vào pool) |
| 10c | **A** — mỗi bộ = thành phần **cố định từng mã** + số lượng + **giá trọn bộ**; có **Import Excel** thành phần (như mọi bảng khác) |
| — | Máy bán tự nhận bộ; giá bộ phân bổ về từng dòng theo tỷ lệ giá bán; theo R-COMBO: combo không phải mặt hàng, dòng hàng thật, phân bổ |

**Chốt 24/12/2026 (Võ Hoàng):**

| Câu | Chốt |
|---|---|
| 3 | Hàng cân: phải đạt **đủ** số lượng tối thiểu của từng thành phần mới được giá combo, **không dung sai**. Bộ "0,5 kg thịt" thì 0,48 kg **không** thành bộ (V3) |
| 4 | Số lượng thành phần và mọi phép so / chia bộ tính trên **đơn vị nhỏ nhất** của mã (0,5 Kg = 500 Gam; 1 Thùng 24 hộp = 24 Hộp) |

**Chốt 25/12/2026 (Võ Hoàng)** — sau lần thử trên máy local:

| Câu | Chốt |
|---|---|
| B2 | Hạn mức "SL hàng được giảm" (NT-BH-088) đếm **phần hàng thuộc bộ đã áp**, không đếm cả dòng: 3 khoai + 3 miến, tối đa 1 bộ → đếm 1 + 1 = 2; 0,52 kg thịt → 500 g. Khuôn trả `discounts[].qty` = SL đó (đơn vị nhỏ nhất). Máy bán gửi `promoQty`; máy cũ không gửi mà dòng có `combo` của chính chương trình thì máy chủ đếm Σ `combo[].qty`; không có cả hai thì đếm cả dòng như cũ. Gần hết hạn mức: máy bán bỏ **trọn bộ**, không giảm nửa bộ |
| B3 | Lý do bộ chưa thành ghi **tên + ĐVT gốc** của mã tra ở danh mục: "Thiếu 0,02 kg Thịt ba chỉ để thành bộ Bí đỏ + thịt 500 g"; không có tên thì in mã; hàng đã vào bộ trước ghi "(đã vào bộ …)" |
| B4 | Đã có bộ áp, diễn giải vẫn nối lý do các bộ chưa thành: "Bí đỏ + thịt 500 g × 1: −40.000 · Thiếu 1 …" |
| B5 | `combo@2` mặc định **áp riêng** (`exclusive: true`). Trần khuyến mại (NĐ81) xét trên **cả bộ** trong khuôn (`selfCapped`, Core không kẹp thêm theo dòng) — **chỉ khi chương trình có nhập trần**: ô "Trần khuyến mại (%)" để trống (`legalCapPct: null`) thì không kẹp, khách trả đúng giá bộ (chốt 25/12, cùng NT-BH-012 / NT-BH-016). Có trần: giảm ≤ trần % × giá lẻ phần thuộc bộ thì khách trả đúng giá bộ; vượt thì kẹp ở mức bộ, diễn giải nêu "trần khuyến mại 50 % giá lẻ …" |

**Chốt 26/12/2026 (Võ Hoàng):**

| Câu | Chốt |
|---|---|
| B6 | Chia tiền giảm của bộ về dòng theo tỉ lệ tiền: đồng lẻ sau làm tròn dồn vào **dòng có tiền lớn nhất** (không phải dòng cuối) — `distribute` có sẵn |
| Bản chụp | Bản chụp đơn máy bán ghi `lines[].combo` là **mảng** `{ key, code, name, times, qty?, amount? }` — một dòng có thể góp vào nhiều bộ (§3.1) |
| Diễn giải | Diễn giải in **tên bộ đúng như khai**, không tự thêm chữ "Combo" phía trước: "Bí đỏ + thịt 500 g × 1: −40.000" |

## 3. Cách làm

### 3.1 Khuôn mới `sale.promo.combo@2`

```ts
{
  ...common,                       // ngày, giờ, điều kiện, kênh, ưu tiên, độc quyền… như các khuôn @2
  bundles: {
    code: string(1..32),           // mã bộ, duy nhất trong chương trình (vd "BO-BI-THIT")
    name: string(1..120),          // tên in trên bill (vd "Bí đỏ + thịt 500 g")
    items: { sku: string; qty: number>0; unit?: { name: string; ratio: number>0 } }[1..20],
    price: money,                  // giá trọn bộ, gồm thuế
    maxTimes?: int≥1,              // tối đa số bộ / đơn (vắng = không giới hạn)
  }[1..50],
}
```

- `qty` theo ĐVT khai ở `unit` (vắng = đơn vị nhỏ nhất); số lẻ được khi ĐVT cho bán số lẻ (NT-DM-033), vd `{ sku: 'THIT-BA-CHI', qty: 0.5, unit: { name: 'Kg', ratio: 1000 } }`. Khi tính, `qty` và SL giỏ đều quy về **đơn vị nhỏ nhất** (`qty × ratio`, `r4`) — chốt 24/12 câu 4.
- **Nhận bộ:** xét bộ theo thứ tự khai. Mỗi bộ: số bộ = `min(floor(SL còn lại của mã / qty + EPS))`, chặn bởi `maxTimes`. EPS chỉ khử sai số dấu phẩy động, **không phải dung sai**: thiếu dù 0,02 kg là không thành bộ (chốt 24/12 câu 3). Hàng đã vào bộ trước **không dùng lại** cho bộ sau. Phần dư bán giá thường (R-COMBO-10).
- **Phân bổ:** giá lẻ một bộ = Σ `qty × đơn giá` của phần hàng thuộc bộ. Tiền giảm của bộ = số bộ × (giá lẻ − `price`). Chia về từng dòng **theo tỷ lệ giá bán** bằng `distribute` có sẵn (`sale-promo.ts:335`), làm tròn đồng, đồng lẻ dồn vào **dòng có tiền lớn nhất** (chốt 26/12 B6), tổng khớp.
- **Trần khuyến mại (B5):** chỉ áp khi chương trình có nhập trần (`legalCapPct` là số). Khi đó tiền giảm của bộ ≤ `floor(giá lẻ phần thuộc bộ × legalCapPct / 100)`, vượt thì kẹp ở mức bộ và ghi `cappedFrom` / `capPct`; `legalCapPct: null` (ô trần để trống) thì không kẹp.
- `price` ≥ giá lẻ thì bộ đó không áp (`blocked: "giá bộ 260.000 không thấp hơn giá lẻ 240.000"`).
- `detail` trả `{ bundles: [{ code, name, times, discount, cappedFrom?, capPct?, retail?, price?, lines: [{ lineKey, qty, amount }] }], reasons? }` — là `combo_instance` của R-COMBO (bộ nào, lần nào, dòng nào):
  - `lines[].qty`: SL của dòng thuộc bộ (đơn vị nhỏ nhất, mọi lần của bộ) — dùng đếm hạn mức (B2);
  - `lines[].amount`: tiền giảm của bộ chia vào dòng đó (đồng) — máy bán kẹp trọn bộ khi gần hết hạn mức (B2) và in bill gom theo bộ;
  - `discount`: tiền giảm cả bộ (mọi lần); `cappedFrom`, `capPct`, `retail`, `price`: chỉ có khi bộ bị kẹp trần — `cappedFrom` = tiền giảm theo giá bộ trước khi kẹp, `capPct` = trần % đã áp, `retail` = giá lẻ phần thuộc bộ, `price` = giá bộ × số bộ;
  - `reasons`: lý do các bộ chưa thành / không áp (B3, B4), cũng nối vào diễn giải.
- **Kiểm phát hành:** `code` không trùng; một bộ không khai một mã hai lần; `qty` có số chữ số lẻ ≤ cờ của ĐVT; `price > 0`.
- Hạch toán, hoá đơn, hạn mức, bắt buộc khách: dùng chung với khuyến mại giảm giá hiện có (`treatment: treat`, `lineAccounts` NT-BH-133, hạn mức NT-BH-088). Dòng hàng lên hoá đơn với giá bán thường + chiết khấu dòng như khuyến mại giảm giá.

**Theo R-COMBO:** không tạo mặt hàng combo (R-COMBO-1, SC-COMBO-1); định danh combo = mã chương trình + `code` bộ, phiên bản = bản chương trình trên Policy Registry + băm (R-COMBO-2); dòng bán là hàng thật với `item_id` của nó, tồn trừ từng mã (R-COMBO-3); bộ nào / lần nào lưu ở bản chụp đơn `snapshot.lines[].combo = [{ key, code, name, times, qty?, amount? }]` (R-COMBO-4; chốt 26/12: mảng — `key` mã chương trình, `code` mã bộ, `name` tên bộ, `times` số bộ, `qty` SL của dòng thuộc bộ, `amount` tiền giảm chia vào dòng cho bộ; chỉ hiển thị / truy vết, không vào tiền, không vào chứng từ sale; đơn cũ không có); mã khuyến mại không viết số tài khoản (R-COMBO-5).

### 3.2 Form BH18

- `OLD_TYPES` thêm `{ id: 'combo_fixed', label: 'Combo giá cố định', contract: 'sale.promo.combo@2', hint: 'Mỗi bộ: các mã + số lượng cố định, một giá trọn bộ' }`.
- Mục "Hàng & quà": danh sách **bộ**, mỗi bộ một khối (mẫu "+ Thêm combo mua – tặng" của NT-BH-063):

```
Bộ 1  Mã bộ [BO-BI-THIT]  Tên [Bí đỏ + thịt 500 g]  Giá trọn bộ [200.000]  Tối đa / đơn [  ]
      [BangDong: STT | Mã SKU | Tên | ĐVT | Số lượng]   + Thêm mã · Import Excel
      Giá lẻ hiện tại: 240.000 → khách được giảm 40.000          [Xoá bộ]
+ Thêm bộ                                       Import Excel (cả chương trình)
```

- Bảng thành phần dùng **`BangDong` có sẵn**, ô mã dùng `skuCol` (gợi ý tên mặt hàng), ô ĐVT chọn trong ĐVT của mã.
- Dòng "Giá lẻ hiện tại" đọc giá bán mặc định của cửa hàng đầu tiên được chọn — chỉ để nhắc, không lưu.
- **Import Excel cả chương trình** (`PASTE_COLS.combo_fixed`): `Mã bộ | Tên bộ | Giá bộ | Mã SKU | ĐVT | Số lượng`; các dòng cùng "Mã bộ" gộp thành một bộ, "Tên bộ" / "Giá bộ" lấy ở dòng đầu của bộ. Import trong một bộ: `Mã SKU | ĐVT | Số lượng`.
- `PROMO_CONTRACTS` và `skusOf` thêm `combo@2` (mã của mọi bộ) để kiểm trùng.

### 3.3 Máy bán

- Không tính bộ ở máy: Core trả dòng giảm. Bảng khuyến mại hiện "Bí đỏ + thịt 500 g × 1: −40.000".
- Bill (chốt 26/12, Hoàng): hàng của mỗi bộ **gom thành một nhóm** (đọc `lines[].combo` của bản chụp đơn — in lại / đơn dự phòng cũng in được). Không in mã bộ như một mặt hàng.
  - **Dòng đầu nhóm** = tên bộ đúng như khai, **một dòng**, dài thì cắt và thêm "…"; thêm " × n" **chỉ khi** bộ lặp n > 1 lần. Không cột SL / giá, không thêm chữ "Combo".
  - **Dòng hàng trong nhóm**: tên hàng (kèm dòng "mã · ĐVT"), **SL** thuộc bộ và **thành tiền giá gốc** (giá lẻ = đơn giá × SL) — không in giá sau giảm, không in cột đơn giá / CK. Một dòng góp vào hai bộ thì in dưới **mỗi** bộ theo phần của bộ đó.
  - **Dòng cuối nhóm**: "Giá lẻ X - giảm Y" (X = giá lẻ cả nhóm, Y = tiền giảm cả nhóm).
  - Phần hàng ngoài bộ in dòng thường như trước. Đơn cũ / combo thiếu `amount`: in từng dòng như cũ.
- Khối thuế của bill (chốt 26/12, Hoàng): bỏ dòng "Trong đó thuế GTGT"; in **mỗi thuế suất một dòng** "Thuế GTGT 5%", "Thuế GTGT 8%" … (tăng dần, thuế suất 0 % không in; cộng các dòng = tổng thuế) **ở trên** dòng **TỔNG THANH TOÁN**; TỔNG THANH TOÁN là dòng cuối, in đậm.
- Chỉ đổi cách in (LUẬT I-0 của máy bán): tổng tiền hàng, tổng giảm giá, thuế, tổng thanh toán, dòng gửi sổ không đổi.

```
Bí đỏ + thịt 500 g
  Bí đỏ                         1        60.000
  BI-DO · Quả
  Thịt ba chỉ                 500       180.000
  THIT · Gam
  Giá lẻ 240.000 - giảm 40.000
...
Thuế GTGT 8%                             14.815
TỔNG THANH TOÁN                         200.000
```

## 4. Ví dụ số liệu (giả)

Giá bán: Bí đỏ 60.000 / quả; Thịt ba chỉ 360.000 / kg (đơn vị nhỏ nhất Gam, Kg tỉ lệ 1000, Kg cho 3 chữ số lẻ). Bộ `BO-BI-THIT`: 1 quả bí đỏ + 0,5 kg thịt = **200.000**.

| Ca | Giỏ | Số bộ | Giá lẻ phần trong bộ | Giảm | Phân bổ | Khách trả |
|---|---|---|---|---|---|---|
| V1 | 1 bí + 0,5 kg thịt | 1 | 60.000 + 180.000 = 240.000 | 40.000 | bí 10.000 · thịt 30.000 | **200.000** |
| V2 | 1 bí + 0,52 kg thịt | 1 | 240.000 (0,02 kg thịt giá thường) | 40.000 | bí 10.000 · thịt 30.000 | 200.000 + 7.200 = **207.200** |
| V3 | 1 bí + 0,48 kg thịt | 0 (thiếu 20 g, không dung sai — chốt 24/12 câu 3) | — | 0 | — | 60.000 + 172.800 = **232.800** |
| V4 | 2 bí + 1,1 kg thịt | 2 | 480.000 | 80.000 | bí 20.000 · thịt 60.000 | 400.000 + 36.000 = **436.000** |
| V5 | V4 với `maxTimes = 1` | 1 | 240.000 | 40.000 | bí 10.000 · thịt 30.000 | **476.000** |
| V6 | Hai bộ: bộ 1 (bí + 0,5 kg thịt = 200.000), bộ 2 (bí + hành 0,2 kg = 65.000; hành 50.000 / kg); giỏ 2 bí + 0,5 kg thịt + 0,2 kg hành | bộ 1: 1, bộ 2: 1 | bộ 1 240.000; bộ 2 70.000 | 40.000 + 5.000 | bộ 2: bí 4.286 · hành 714 | 200.000 + 65.000 = **265.000** |
| V7 | Giá bộ 260.000 (cao hơn giá lẻ) | 0 | — | 0 | không áp, báo lý do | 240.000 |

(V6 bộ 2: 5.000 × 60.000 / 70.000 = 4.285,7 → 4.286; hành nhận phần còn lại 714.)

## 5. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả mong đợi |
|---|---|---|
| T1 | Vector khuôn V1–V7 (`apps/api/test/sale-promo-combo-v2.test.ts` — đề xuất, chưa có) | Đúng số ở §4; tổng giảm = Σ dòng |
| T2 | Kiểm phát hành: trùng mã bộ, một mã hai lần trong bộ, `qty` 0,5 với ĐVT không cho lẻ, `price` = 0 | Báo lỗi đúng chỗ |
| T3 | BH18: tạo 2 bộ, Import Excel 6 dòng (2 bộ × 3 mã), ghi, gửi duyệt, duyệt | Bản phát hành `combo@2` có 2 bộ, đúng thành phần |
| T4 | Máy bán (nối kế toán), giỏ V1 | Bảng khuyến mại hiện "Bí đỏ + thịt 500 g × 1: −40.000"; bill gom nhóm "Bí đỏ + thịt 500 g" (không " × 1"), hai dòng hàng giá gốc 60.000 / 180.000, dòng "Giá lẻ 240.000 - giảm 40.000"; "Thuế GTGT 8%" trên TỔNG THANH TOÁN 200.000; khách trả 200.000 |
| T5 | Phiếu bán của V1 | Hai dòng hàng thật (bí, thịt) với `policyRef`; không có dòng mã combo; tồn trừ 1 quả + 500 g |
| T6 | Trả 1 bí của V1 | Hoàn 50.000 (giá đã phân bổ), theo luật trả hàng có khuyến mại hiện hành |
| T7 | Hạn mức "mỗi cửa hàng 10 lượt" (NT-BH-088) | Lượt thứ 11 bán giá thường |
| T8 | Kiểm trùng mã với một chương trình pool có bí đỏ | `skusOf` thấy bí đỏ ở `combo@2` |
| T9 | `combo@1` cũ (nếu có dữ liệu) | Tính như trước |

## 6. Chốt thiết kế (R-FLOW §3)

| Thứ dùng chung bị đổi | Bản | Tương thích ngược | Ai duyệt |
|---|---|---|---|
| Khuôn luật Policy Registry `sale.promo.combo` (`RULE_CONTRACTS`, `bizcity_policy@1`) | **`@2` mới**; `@1` giữ, vẫn đăng ký | Không đụng dữ liệu `@1`; máy bán không đổi khuôn gọi | Võ Hoàng; báo người phụ trách Core khuyến mại |
| Hợp đồng combo `bizcity_combo@1` (0.2.0-draft, R-COMBO) | Không đổi khuôn: phiếu này là **mặt bán do công ty tự đặt**, không có dòng quà nên không cần nguồn quà; định danh bằng mã chương trình + mã bộ | Khi PHASE-037 có `combo_id` thật thì ánh xạ một-một (mã chương trình + mã bộ) | Võ Hoàng; ghi chú cho chủ PHASE-037 |
| `PROMO_CONTRACTS`, `skusOf`, `OLD_TYPES`, `PASTE_COLS` (module `pos`) | thêm mục | thêm, không bỏ | Võ Hoàng |
| Bản chụp đơn máy bán `snapshot.lines[].combo?` | trường tuỳ chọn, mảng `{ key, code, name, times, qty?, amount? }` (tối đa 20; chốt 26/12) | đơn cũ không có; sai khuôn → `VALIDATION_ERROR` chuẩn | Võ Hoàng |
| `bizcity_ledger_intake@1` | **Không đổi** | — | — |

## 7. Rủi ro

| # | Rủi ro | Cách xử lý |
|---|---|---|
| R1 | Hàng cân thiếu một chút (0,48 kg so với 0,5 kg) không thành bộ, thu ngân / khách thắc mắc | **Đã chốt 24/12 câu 3:** đủ mới áp, không dung sai (V3). Máy bán hiện "Thiếu 0,02 kg Thịt ba chỉ để thành bộ" để thu ngân cân thêm |
| R2 | Nhiều bộ dùng chung mã: thứ tự khai quyết định bộ nào ăn hàng trước | Ghi rõ trên form "Bộ xét theo thứ tự từ trên xuống"; cho kéo đổi thứ tự |
| R3 | Chồng với chương trình khác trên cùng mã (pool, chiết khấu) | Theo luật ưu tiên / độc quyền có sẵn của Core; BH18 cảnh báo trùng mã như các loại khác |
| R4 | Trả một phần bộ | Hoàn theo giá đã phân bổ của dòng (không đòi lại phần giảm của dòng còn giữ) — luật trả hàng có khuyến mại hiện hành |

## 8. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 23/12/2026 | Tạo phiếu theo chốt 23/12 mục 10 (10b-A, 10c-A), số cũ NT-BH-139 |
| 24/12/2026 | Đổi số NT-BH-139 → NT-BH-142 (NT-BH-138, 139, 140 đã dùng cho phiếu khác). Chốt 24/12 câu 3 (đủ SL tối thiểu mới được giá combo, không dung sai; R1 hết là câu hỏi mở) và câu 4 (tính trên đơn vị nhỏ nhất). Trạng thái Đã chốt (Võ Hoàng chốt 24/12/2026) |
| 24/12/2026 (chiều) | Đổi số NT-BH-142 → NT-BH-144 (NT-BH-142 đã giữ chỗ cho phiếu BH10 trả ledgerVersion; NT-BH-143 là phiếu combo pool) |
| 25/12/2026 | Chốt 25/12 (Võ Hoàng) B2–B5 sau lần thử trên máy local: hạn mức đếm phần hàng thuộc bộ, lý do tên + ĐVT, giữ lý do bộ chưa thành, áp riêng + trần theo cả bộ. Trạng thái: đã code, chờ nghiệm thu |
| 26/12/2026 | Chốt 26/12, Hoàng: B6 đồng lẻ dồn dòng tiền lớn nhất; bản chụp đơn `lines[].combo` là mảng `{ key, code, name, times, qty?, amount? }`; ghi rõ các trường `detail` (`amount`, `cappedFrom`, `capPct`, `reasons`); diễn giải không thêm chữ "Combo" |
| 26/12/2026 | B5 ghi rõ (chốt 25/12): trần theo cả bộ chỉ áp khi chương trình có nhập trần; ô trần để trống = không giới hạn |
| 26/12/2026 | Bill chốt 26/12, Hoàng: nhóm theo bộ — dòng đầu chỉ tên bộ (một dòng, "…", " × n" khi n > 1), hàng trong nhóm in tên + SL + giá gốc, dòng cuối "Giá lẻ X - giảm Y"; thuế mỗi thuế suất một dòng "Thuế GTGT 5% / 8% …" trên TỔNG THANH TOÁN, bỏ "Trong đó thuế GTGT". T4 sửa theo |
