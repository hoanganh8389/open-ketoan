# Thiết kế NT-KHO-018 · Quy tắc mã hàng theo đơn vị: giữ mã nguồn cho đơn vị không dùng mã ngành / nhãn / nhóm (đề xuất ADR)
<!-- [2026-12-21 03:45 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: đề xuất khoá cài đặt bizcity.item.code_rule (segmented | free) để đơn vị bán lẻ giữ mã nguồn khi nhập dữ liệu khởi đầu; bản thiết kế chờ chủ dự án duyệt rồi nâng thành ADR (đóng góp) -->
<!-- [2026-12-21 05:15 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: Võ Hoàng báo chủ dự án đã duyệt hướng này 21/12; chốt Q-MA-1 (bịt lỗ hổng cùng PR code), Q-MA-2 (giữ segmented / free); khoá đã khai ở registry; chờ chủ dự án nâng thành ADR kèm dấu (đóng góp) -->

> © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity — kiến trúc Bizcity Core Framework.

- **Trạng thái:** Đề xuất ADR, chờ chủ dự án Johnny Chu – Chu Hoàng Anh duyệt. Khi duyệt, chủ dự án (hoặc người được giao) nâng bản này thành ADR mang số kế tiếp (`node scripts/so-tiep-theo.mjs adr`) kèm dấu R-SIG. Chưa có mã; phần danh mục mặt hàng chưa làm trước khi có ADR trên `main` (R-FLOW-2). **Cập nhật 21/12/2026:** Võ Hoàng báo chủ dự án đã duyệt hướng này; khoá `bizcity.item.code_rule` đã khai ở registry, mã làm theo bản này. Việc nâng thành ADR có dấu vẫn chờ chủ dự án.
- **Ngày:** 2026-12-21 · **Người đề xuất:** Võ Hoàng · **Mức Kernel:** không chạm Kernel. Phần sửa nằm ở danh mục mặt hàng (`apps/api/src/modules/catalog/`) và form mặt hàng.
- **Đầu vào:** phiếu [NT-KHO-018](../../nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md). Một đơn vị bán lẻ rau củ quả gửi tệp tồn để nhập lên UAT. Tệp có 8 cột, xuất từ phần mềm bán hàng cũ, và dùng mã nguồn của phần mềm đó.
- **Nền:**
  - [ADR-0017](../../adr/ADR-0017-dinh-danh-hang-hoa-bat-bien.md) / [RULE-ITEM](../../rules/RULE-ITEM.md): định danh ≠ mã ≠ phân loại; sổ trỏ `item_id`, không trỏ mã.
  - Quy tắc mã `SKU_RULE` ở `apps/api/src/modules/catalog/sku-rule.ts`.
  - Migration 0222: nhóm cố định, mã linh động.
  - Sổ khoá cài đặt [bizcity-settings.registry.json](../../contracts/bizcity-settings.registry.json).

## Bối cảnh

Luật mã hàng hiện tại là luật chung của **mọi** đơn vị: mã 9 số = ngành 2 + nhãn 3 + nhóm 1 + số thứ tự 3. Luật được thi hành ở ba chỗ:

| Chỗ | Luật đang áp khi tạo mặt hàng mới |
|---|---|
| `saveProduct` (`catalog.service.ts`, khi có nhóm) | Mã có chữ ở đầu / cuối → `ITEM-BLOCK-007`. Mã giống "mã cha + đuôi" (vd mã vạch 12 số = 9 số + 3) → coi là mã biến thể, chưa có mã cha thì `ITEM-BLOCK-008` |
| Nhập Excel mặt hàng (`catalog-import.ts`) | Như trên. Thêm: nhóm phải tới cấp 3; mã 9 số phải khớp đoạn mã của nhóm |
| Form mặt hàng / gợi ý mã (`sku-rule.ts` `nextSku`) | Sinh mã theo ba cấp nhóm |

Đơn vị bán lẻ đang chuyển từ phần mềm bán hàng khác có mã kiểu `SP002521`, mã vạch EAN-13 / UPC-12, `OC0000019`, `VTTH-000005`, và cây nhóm chỉ 2 cấp. Đối chiếu tệp mẫu 339 dòng:

- 13 mã bị `ITEM-BLOCK-007`.
- 4 mã vạch 12 số bị hiểu nhầm là mã biến thể → `ITEM-BLOCK-008`.
- 159 mã `SP` + 6 số lọt qua chỉ vì trùng dáng **mã linh động** (`laMaTienTo`, 0222). Hàm này không kiểm nhóm của dòng có phải nhóm mã linh động hay không. Đây là lỗ hổng, xem quyết định D-MA-3.
- Nhập Excel bắt nhóm cấp 3 nên cả 339 dòng đều không qua.

Bắt đơn vị này cấp lại mã theo luật 9 số thì:
- mã trên kệ, mã vạch, thói quen thu ngân đều mất;
- luật 9 số mang nghĩa ngành / nhãn hàng sữa, không mang nghĩa gì với rau củ.

Theo ADR-0017, mã chỉ là thuộc tính hiển thị, không phải khoá sổ. Vì vậy giữ mã nguồn **không** ảnh hưởng tính toàn vẹn kế toán.

## Quyết định (đề xuất)

**D-MA-1 · Thêm khoá cài đặt `bizcity.item.code_rule` theo đơn vị.**

| Thuộc tính | Giá trị |
|---|---|
| class / owner | C / core |
| scopes | `tenant` |
| storage | `setting_values` (đọc bằng `getSetting()`, ghi bằng `core.settings.set`, **không migration**) |
| schema | `enum segmented \| free` |
| default | `segmented`, tức hành vi hiện nay, không đổi gì cho đơn vị đang chạy |
| permission / audit | `settings:write` / `settings.set` |
| affectsPosting | `false`: sổ trỏ `item_id` (ADR-0017) |

**D-MA-2 · Nghĩa của `free` (giữ mã nguồn).**

Khi tạo mặt hàng mới, ở cả `saveProduct`, nhập Excel và form, luật được áp như sau:

| Luật | `segmented` (như nay) | `free` |
|---|---|---|
| Không khoảng trắng, ≤ 64 ký tự, không trùng mã đang có / mã đã đổi / mã đã gộp | áp | áp |
| Chữ ở đầu / cuối mã (`ITEM-BLOCK-007`) | áp | **bỏ** |
| Suy mã cha từ dáng mã (`parentFromSku`) | áp | **bỏ**: chỉ là mã biến thể khi người dùng chọn mã cha |
| Nhóm phải tới cấp 3 | áp (Excel) | **bỏ**: nhóm cấp nào cũng được, mặt hàng mới vẫn bắt buộc có nhóm |
| Mã 9 số khớp đoạn mã nhóm | áp | **bỏ** |
| Gợi ý mã mới (`nextSku`) | ba cấp nhóm | ghép tiền tố nhóm mã linh động như 0222 nếu có, không có thì để người dùng tự gõ |
| Nhóm cố định (DV, CCDC, CPTT, TSCD, TSVH) và mã linh động | áp | áp (không đổi) |

Chỉ **tạo mới** chịu ảnh hưởng. Mặt hàng đã có giữ nguyên mã. Đổi `free` → `segmented` không sửa mã cũ: mã cũ coi như "có từ trước" giống mã có chữ đầu đang được giữ ở NT-DM-018.

**D-MA-3 · Bịt lỗ hổng mã linh động (cả hai chế độ).**

`laMaTienTo(sku)` chỉ được miễn luật 9 số khi nhóm của dòng (hoặc tổ tiên của nhóm) có `flexible_code` và tiền tố khớp `tienToNhom()`. Ở `segmented`, mã `SP002521` dưới nhóm hàng hoá thường sẽ bị `ITEM-BLOCK-007`, như mọi mã có chữ đầu khác.

**D-MA-4 · Đổi chế độ chỉ ở màn Cài đặt hệ thống**, quyền `settings:write`. Lý do ghi vào nhật ký `settings.set`. Màn nhập dữ liệu khởi đầu (NT-KHO-018) **không** tự bật `free`. Nó đọc khoá này, và báo "Đơn vị đang dùng luật mã 9 số" kèm liên kết tới màn Cài đặt nếu chưa bật.

## Lựa chọn đã cân nhắc

| Lựa chọn | Lý do loại |
|---|---|
| A. Cấp lại mã 9 số, mã cũ làm mã vạch | Mất mã trên kệ. Luật 9 số vô nghĩa với ngành hàng này. Phải dựng thêm nhãn / nhóm giả |
| B. Đi cửa đồng bộ `core.item.upsert` (không ép luật) | Cửa này chỉ nhận mã / tên / ĐVT. Không gửi được nhóm, mã vạch, giá. Và vẫn mở lối né luật mà không ai cố ý chọn |
| C. Module nhập tự bỏ qua luật bằng cờ riêng | Mỗi module tự quyết luật mã của đơn vị, trái R-REV-15 (chọn bậc thấp nhất, luật ở một chỗ) |
| **D. Khoá cài đặt theo đơn vị (chọn)** | Một chỗ quyết, có nhật ký, mặc định không đổi gì |

## Ảnh hưởng

- **Tệp sửa (PR code, sau khi duyệt):**
  - `apps/api/src/modules/catalog/sku-rule.ts` (hàm `codeRuleOf(trx, tenantId)`, D-MA-3);
  - `catalog.service.ts`, `catalog-import.ts`;
  - form mặt hàng (`apps/web/src/features/catalog/`);
  - `docs/contracts/bizcity-settings.registry.json`;
  - `docs/nghiep-vu/danh-muc-hang.md`;
  - test mới ở `apps/api/test/`.
- **Không:** migration, Kernel, `packages/*`, cửa nạp, luật định khoản.
- **Đơn vị đang chạy:** không đổi, vì mặc định là `segmented`. Riêng D-MA-3 có thể chặn mã `XX` + 6 số mới dưới nhóm thường. Mã đã có không bị ảnh hưởng.

## Kiểm bằng gì

Test `apps/api/test/nt-kho-018-quy-tac-ma.test.ts` (đề xuất, chưa tạo) trên CSDL test:

1. `segmented`: `SP002521` dưới nhóm thường → `ITEM-BLOCK-007` (D-MA-3); mã 9 số không khớp đoạn nhóm → lỗi như cũ.
2. `free`: `SP002521`, `OC0000019`, `VTTH-000005`, `033200016700` (12 số), `4909411086299-1` tạo được dưới nhóm cấp 2. `033200016700` không bị coi là mã biến thể.
3. `free`: trùng mã, có khoảng trắng, mã đã gộp → vẫn chặn.
4. `free`: nhóm cố định CCDC để trống mã → vẫn cấp `CCDC000001`.
5. Đổi `free` → `segmented`: mặt hàng cũ sửa tên được, không bị chặn vì mã.

Thêm: `selfcheck`, `npm run typecheck`, `cd apps/api && npx vitest run test/phan-quyen`.

## Câu hỏi đã chốt (Võ Hoàng, 21/12/2026)

- **Q-MA-1:** D-MA-3 (bịt lỗ hổng) đi cùng PR code của NT-KHO-018, có test ở mục 1.
- **Q-MA-2:** giữ tên giá trị `segmented | free`.
