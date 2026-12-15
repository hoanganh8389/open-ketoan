# 47. Hiện trạng: mặt hàng – CCDC – tài sản – mã định danh (để nhờ phân tích)

<!-- [2026-12-08 Nguyễn Văn Thủy] rà hiện trạng bảng + luồng, chuẩn bị thiết kế bảng định danh riêng (seri_item_id) (đóng góp) -->

Hệ thống: ERP kế toán (Postgres + Fastify + React), đa đơn vị (tenant), nhiều chi nhánh. Số liệu đếm lấy từ DB chạy thử ngày 08/12/2026.

## 1. Vấn đề người dùng gặp

1. Đã khai các loại (dịch vụ, CCDC, TSCĐ, chi phí trả trước) thành **nhóm cố định trong Danh mục hàng hoá, dịch vụ**, rồi khai mã hàng thuộc nhóm đó.
2. Sang phân hệ **Tài sản / CCDC**, lập thẻ lại **bắt chọn mặt hàng** (ô "Mặt hàng" bắt buộc khi thêm mới) → người dùng thấy **khai báo hai lần**.
3. Kế toán không muốn vào danh sách sản phẩm để tra mã CCDC / tài sản. Mong muốn: cái gì là CCDC thì thấy và quản ở module CCDC; tài sản ở module Tài sản.

## 2. Yêu cầu mới (cần phân tích)

Khi khai báo một sản phẩm (mã hàng) có thêm hai lựa chọn:

- **Nhập mua có tồn kho không?** (có qua kho hay không). Không tồn (dịch vụ, chi phí…) → chỉ hạch toán / phân bổ.
- Nếu có tồn → **có theo dõi riêng từng cái (định danh duy nhất) không?**

Nếu có theo dõi riêng:

- Mỗi lần mua / nhập (từ hoá đơn, phiếu mua…) sinh ra **mã riêng cho từng cái** (seri, mã tài sản).
- Mã riêng gắn **chi nhánh** (chi nhánh đang làm việc / chi nhánh lập) và các thông tin của module tương ứng (người giữ, bộ phận, tình trạng…).
- Mã riêng hiện ở **module CCDC / Tài sản** để khai bổ sung. Không hiện như mã hàng trong danh mục sản phẩm.
- Dùng **một bảng duy nhất** (tạm gọi `seri_item_id`) cho mọi loại cần theo dõi riêng: CCDC, TSCĐ, và sau này cả hàng hoá (ví dụ một hộp sữa bột cần truy riêng). Bảng có cột đánh dấu loại: hàng hoá / CCDC / tài sản.
- Join càng đơn giản càng tốt. Bảng này **tham chiếu về sản phẩm** (`item_id`).
- Danh mục sản phẩm chỉ giữ **mã cha** (một mã cho cả loại). Các mã con / từng cái **không nhét vào bảng sản phẩm**.

Mọi chứng từ có dòng hàng (mua, nhập, chuyển kho, xuất dùng, đánh giá lại tài sản, thanh lý…):

- Dòng nào cũng có `item_id` (xuyên suốt, đã có).
- Thêm `seri_item_id` để thống kê, tìm kiếm, thanh lý theo từng cái.
- Tìm theo mã riêng phải ra được ở cả phiếu nhập mua, chuyển kho, thanh lý…

## 3. Bảng hiện có liên quan

### 3.1. Mặt hàng: đang là HAI tầng

| Bảng | Vai trò | Số dòng | Cột chính |
|---|---|---|---|
| `items` | **Gốc định danh hàng** (item_id dạng ULID, bất biến), gồm cả mã nháp, hàng NCC chưa ghép | 287 | `item_id` (PK), `tenant_id`, `name`, `unit_base`, `status`, `draft_codes[]`, `parent_item_id`, `root_item_id`, `attributes` jsonb, `source_system`, `retired_at`, `merged_into_item_id` |
| `products` | **Danh mục mặt hàng theo mã SKU** (màn Danh mục hàng hoá). Mỗi dòng trỏ `items` | 109 (100% có item_id) | `sku`, `item_id`, `name`, `unit`, `group_code` (nhóm), `type_code`, `brand_code`, `industry_code`, `posting_group_code`, `tax_in_code`, `tax_out_code`, **`track_identifier`** (theo dõi lô / định danh), `parent_sku`, `variant_code`, `is_draft`, `no_sale`, `barcode`, `shelf_life_*`… |
| `item_codes` | Các mã của một item theo thời gian | 287 sku, 42 barcode, 175 mã NCC | `item_id`, `kind` (sku / barcode / external:ncc), `code`, `valid_from`, `valid_to` |
| `item_classification` | Phân loại item theo hiệu lực (thuế, nhóm hạch toán, theo dõi) | | `item_id`, `kind`, `posting_group_code`, `tax_in_code`, `tax_out_code`, `track[]`, `valid_from/to` |
| `product_units` | ĐVT quy đổi | | `sku`, `item_id`, `unit`, `ratio`, `is_default`, `is_purchase_default` |
| `item_lots` | **Lô hàng** (số lô + HSD), đã chạy thật | | `item_id`, `sku`, `lot_no`, `exp_date`, `mfg_date`, `partner_id`, `first_event_id`, `first_doc_no` |
| `supplier_items` / `supplier_item_aliases` | Hàng NCC ↔ mã mình (ghép mã từ hoá đơn) | | `partner_code`, `ncc_sku`, `ncc_name`, `item_id`, `sku`, `ratio` |

### 3.2. Phân loại (nhóm / loại)

| Bảng | Vai trò | Cột chính |
|---|---|---|
| `item_classes` | Một bảng chung cho nhóm, loại, nhãn hiệu, ngành (`kind` = group 150 / type 22 / brand 921 / industry 87) | `kind`, `code`, `name`, `parent_code`, **`group_role`**, **`track_identifier`**, **`purchase_purpose_code`**, `issue_purpose_code`, `nature` (goods / service), `is_fixed`, `flexible_code` |

Nhóm cố định đã có (`kind=group`, `is_fixed=true`, 0222):

| Mã nhóm | Tên | group_role | Mục đích mua gợi ý |
|---|---|---|---|
| 14 | Dịch vụ | service | MUA-DV-QL |
| CCDC | Công cụ dụng cụ | tool | MUA-CCDC-KHO |
| CPTT | Chi phí trả trước | prepaid | MUA-CPTT |
| TSCD | TSCĐ | fixed_asset | MUA-TSCD |
| TSCD-VH | TSCĐ vô hình | intangible_asset | MUA-TSCD-VH |

Các nhóm hàng hoá thường (Sữa bột, Bỉm…) không có group_role.

**Cờ theo dõi đang nằm ở hai chỗ:**

- `item_classes.track_identifier`: ở **loại** (kind=type). Tạo mã mới thuộc loại có cờ thì tự bật cờ cho sản phẩm.
- `products.track_identifier`: ở **sản phẩm**.

Hiện cờ chỉ dùng cho **lô / HSD**. Chưa có định danh từng cái.

### 3.3. Mục đích mua (quyết định có qua kho hay không)

`stock_purposes` (direction = purchase):

| code | Tên | to_stock | follow_up | Ghi chú |
|---|---|---|---|---|
| MUA-HH | Hàng hóa | ✔ | none | nhập kho |
| MUA-VT | NVL, bao bì | ✔ | none | nhập kho |
| MUA-CCDC-KHO | CCDC nhập kho | ✔ | none | nhập kho 1531 |
| MUA-CCDC | CCDC sử dụng ngay | ✘ | tool | Nợ 24218 |
| MUA-TSCD | TSCĐ | ✘ | fixed_asset | Nợ 2112 |
| MUA-TSCD-VH | TSCĐ vô hình | ✘ | fixed_asset | Nợ 2135 |
| MUA-CPTT | Chi phí chờ phân bổ | ✘ | prepaid | Nợ 24218 |
| MUA-DV-BH / MUA-DV-QL | Chi phí bán hàng / quản lý | ✘ | none | Nợ 641x / 642x |

**"Có tồn hay không" hiện quyết định theo MỤC ĐÍCH MUA ở đầu phiếu, không theo sản phẩm.** Một mục đích cho cả phiếu, đã bỏ mục đích từng dòng.

### 3.4. Tài sản / CCDC

| Bảng | Vai trò | Cột chính |
|---|---|---|
| `assets` | **Thẻ** TSCĐ / CCDC / chi phí trả trước. Mỗi thẻ một mã riêng. 784 thẻ (783 TSCĐ, 1 CCDC) | `code` (mã thẻ, unique theo tenant), `name`, `kind` (fixed_asset / tool / prepaid), `category_id`, **`branch_id` / `branch_uid`**, `unit`, **`quantity`** (một thẻ có thể nhiều cái), `original_cost`, `useful_life_months`, các TK, `department_code`, `holder_employee_code`, `holder_department_code`, `holder_location`, `status`, `specs` jsonb, `photo`, **`sku`, `item_id`** (tham chiếu mặt hàng, hiện 0 thẻ có item_id), **`source_event_id`, `source_line_no`, `source_doc_no`** (chứng từ mua nguồn) |
| `asset_categories` | Loại tài sản / nhóm CCDC (31 TSCĐ, 8 CCDC, 4 trả trước) | `code`, `name`, `kind`, các TK, `useful_life_months`, `parent_code` |
| `asset_events` | Biến động thẻ: ghi tăng, điều chuyển, ghi giảm, kiểm kê… | `asset_id`, `kind`, `event_date`, `doc_no`, `doc_ref`, `payload` jsonb |
| `asset_allocations` | Phân bổ chi phí theo chi nhánh / bộ phận | `asset_id`, `percent`, `expense_account`, `branch_id`, `department_code` |
| `asset_depreciations` | Khấu hao / phân bổ theo tháng | `asset_id`, `year`, `month`, `amount` |

### 3.5. Chứng từ và dòng (nơi cần `seri_item_id`)

| Bảng | Dòng hàng lưu ở đâu | Đã có item_id? |
|---|---|---|
| `purchase_documents` (đơn đặt, phiếu mua / nhập, trả NCC…) | `data` jsonb → `lines[]`: `lineKey`, `sku`, `name`, `unit`, `qty`, giá, `lotNo`, `expDate`, `warehouseCode`, `account` (TK Nợ sửa tay) | qua sku → products.item_id |
| `supplier_invoices` / `supplier_invoice_lines` (hoá đơn NCC) | bảng dòng riêng | ✔ `item_id` |
| `inventory_movements` (**sổ kho**, một nguồn cho mọi nhập / xuất) | mỗi dòng một biến động | ✔ `item_id` |
| `inventory_lot_moves` | lô của từng biến động | ✔ `item_id`, `lot_id` |
| `stock_transfer_docs` (chuyển kho) | `lines` jsonb | qua sku |
| `sales_lines` (bán) | bảng dòng | ✔ `item_id` |
| `ledger_lines` (bút toán, schema đọc) | dòng hạch toán | ✔ `item_id`, `product_sku` |
| `business_documents` + `document_links` | **sổ chứng từ chung** (đầu phiếu, trạng thái, cha – con), mọi phân hệ đổ vào | không có dòng hàng |
| `asset_events` | biến động thẻ | qua `asset_id` |

## 4. Luồng hiện tại

### 4.1. Khai báo

1. **Danh mục hàng hoá, dịch vụ** (`products` + `items`): chọn nhóm (có 5 nhóm cố định DV / CCDC / CPTT / TSCD / TSCD-VH), ĐVT, thuế, cờ "theo dõi lô / mã định danh".
2. **Tài sản / CCDC** (`assets`): lập thẻ. **Thêm mới bắt chọn mặt hàng** (`sku`), có nút + thêm nhanh mặt hàng. Lưu thẻ mà mặt hàng chưa có nhóm thì tự gán mặt hàng vào nhóm cố định cùng vai trò (tool → CCDC, 213 → TSCĐ vô hình…). **Đây là chỗ khai trùng.**

### 4.2. Mua

1. Hoá đơn NCC (MH22) → ghép mã hàng NCC ↔ mã mình → chọn **một mục đích mua** → Lập phiếu mua.
2. Phiếu mua:
   - Mục đích **nhập kho**: phải có phân kho → ghi sổ kho (`inventory_movements`), tự sinh phiếu nhập kho ở sổ chứng từ.
   - Mục đích **không qua kho** (CCDC dùng ngay, TSCĐ, chờ phân bổ, dịch vụ): không phân kho, không ghi sổ kho, chỉ bút toán Nợ TK mục đích (sửa được từng dòng) / Có 331.
3. Hàng nhập kho mà dùng ngay → nút **Xuất dùng** (phiếu xuất con).

### 4.3. Ghi tăng tài sản / CCDC

- Màn tài sản có danh sách **ứng viên ghi tăng**: quét `ledger_lines` đã ghi sổ, Nợ đầu TK theo loại (211/213, 242, 153…), Có 331 / 111 / 112…, **chưa có thẻ nào trỏ** (`source_event_id` + `source_line_no`).
- Chọn ứng viên → lập thẻ: điền sẵn số chứng từ nguồn, mã hàng, nguyên giá. Sinh `asset_events` loại increase ở sổ chứng từ (không hạch toán lại).
- **Một dòng mua = một thẻ.** Mua 5 cái cùng dòng thì ra 1 thẻ số lượng 5. Chưa tách từng cái, chưa có seri.

### 4.4. Theo dõi riêng hiện có

| Mức | Có chưa | Ở đâu |
|---|---|---|
| Theo mã hàng | ✔ | `item_id` / `sku` trên mọi dòng |
| Theo lô + HSD | ✔ | `item_lots`, `inventory_lot_moves`; dòng mua mang `lotNo`, `expDate` |
| Theo từng cái (seri / mã định danh duy nhất) | ✘ | chưa có bảng. Chỉ có `assets.code` cho thẻ tài sản, nhưng thẻ không đi qua chứng từ kho (chuyển kho, xuất dùng không mang mã thẻ) |

## 5. Điểm vướng cần phân tích

1. **Hai cờ chồng nhau:** "có tồn không" đang ở **mục đích mua** (theo phiếu). Yêu cầu mới đặt ở **sản phẩm**. Cần chốt:
   - Sản phẩm quyết định, hay mục đích quyết định?
   - Hay sản phẩm gợi ý mục đích (đã có `item_classes.purchase_purpose_code`)?
2. **`assets` và bảng định danh mới:** `assets` đã là "một mã riêng / cái, có chi nhánh, người giữ". Cần chọn:
   - `seri_item_id` thay `assets`.
   - `assets` là phần mở rộng (thông tin kế toán: nguyên giá, khấu hao) của một `seri_item_id`.
   - Hay giữ song song.

   Lưu ý `assets.quantity` cho phép một thẻ nhiều cái (CCDC rẻ), trái với "một mã một cái".
3. **Sinh mã riêng khi nào:**
   - Lúc lập phiếu mua? Lúc ghi sổ? Hay lúc ghi tăng ở module CCDC?
   - Mua 10 cái thì sinh 10 mã ngay, hay sinh dần khi khai?
4. **Chứng từ lưu dòng bằng jsonb** (`purchase_documents.data.lines`, `stock_transfer_docs.lines`): thêm `seri_item_id` vào JSON thì tìm kiếm phải dùng chỉ mục jsonb. Sổ kho `inventory_movements` là bảng dòng: thêm cột được.
5. **Một dòng chứng từ nhiều cái:** dòng mua SL 10 thì `seri_item_id` một cột không đủ. Cần bảng con kiểu (dòng ↔ danh sách mã), giống `inventory_lot_moves` cho lô.
6. **Chi nhánh của mã riêng:** sinh theo chi nhánh lập phiếu. Chuyển kho thì mã riêng đổi chi nhánh: cập nhật tại chỗ hay suy từ biến động cuối?
7. **Không trùng với lô:** hàng hoá theo lô (sữa) và theo từng cái (sữa bột truy riêng) có cần cả hai? Lô vẫn ở `item_lots`.

## 6. Ràng buộc đã chốt trước (giữ)

- `item_id` xuyên suốt mọi dòng. Danh mục sản phẩm chỉ chứa mã cha. Không sinh nhiều mã sản phẩm cho từng cái.
- Sổ kho một nguồn (`inventory_movements`); chứng từ, cha – con ở `business_documents` + `document_links`.
- Ít bảng, được gộp. Không thêm nhiều bảng seri theo từng loại.
- Mục đích mua một nơi ở đầu phiếu. TK chỉ gợi ý, sửa được.
- Không có nút xoá cứng. Chứng từ đã ghi sổ không sửa lùi.
