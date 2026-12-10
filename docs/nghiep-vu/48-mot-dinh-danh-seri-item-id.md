# 48. Một định danh xuyên suốt: item_id + seri_item_id (rà soát `assets` và phương án chuyển đổi)

<!-- [2026-12-08 Nguyễn Văn Thủy] rà soát assets + quan hệ, phương án hợp nhất sang seri_item_id, không đổi số liệu đã phát sinh (đóng góp) -->

Tiếp theo tài liệu 47. Số liệu đếm từ DB chạy thử ngày 08/12/2026.

## 1. Nguyên tắc đã chốt

| # | Nguyên tắc |
|---|---|
| 1 | `item_id` là định danh **mặt hàng** gốc (đã có, xuyên suốt). |
| 2 | `seri_item_id` là định danh **từng đối tượng** cần quản lý riêng. Một đối tượng chỉ có một mã, giữ nguyên suốt vòng đời. |
| 3 | Thẻ CCDC, thẻ TSCĐ, thẻ thông tin hàng hoá chỉ là **giao diện** trên cùng `seri_item_id`. Không sinh mã khác cho cùng đối tượng. |
| 4 | Kho, CCDC, TSCĐ là **góc nhìn nghiệp vụ** trên cùng đối tượng. Điều chuyển hay đổi mục đích sử dụng vẫn giữ `seri_item_id`. |
| 5 | Không bắt buộc mặt hàng nào cũng theo dõi từng cái. Chi phí trả trước và đối tượng quản lý theo số lượng **không sinh serial giả**. |
| 6 | Mọi nghiệp vụ đi qua Document, truy vết ở HT18. |
| 7 | Khấu hao, phân bổ, biến động hiện có **chuyển khoá** sang mô hình mới. Không chạy song song hai hệ thống. |
| 8 | Không xoá bảng cũ, không đổi nguyên giá, khấu hao, lịch sử kế toán đã phát sinh. |

## 2. Rà soát `assets` và quan hệ hiện tại

### 2.1. Dữ liệu

| Nội dung | Số liệu | Ý nghĩa cho chuyển đổi |
|---|---|---|
| Thẻ | 784: 783 TSCĐ (557 đang dùng, 226 đã thanh lý), 1 CCDC, 0 trả trước | |
| `quantity` | **toàn bộ = 1** | mỗi thẻ đúng một cái, đổi 1:1 sang `seri_item_id` không phải tách |
| Có `sku` / `item_id` | 0 / 0 | tài sản cũ chưa gắn mặt hàng → cho phép `item_id` trống với dữ liệu cũ |
| Có chứng từ mua nguồn (`source_event_id`) | 2 | |
| `asset_events` | 2 (1 ghi tăng, 1 kiểm kê) | |
| `asset_depreciations` | 365 dòng, `event_id` đều trống | bút toán khấu hao gộp theo tháng (48 phiếu `depreciation`), không theo từng thẻ |
| `asset_allocations` | 27 | |
| `asset_categories` | 31 TSCĐ, 8 CCDC, 4 trả trước | |

### 2.2. Ràng buộc và trigger

| Đối tượng | Hiện trạng |
|---|---|
| Khoá ngoài vào `assets(id)` | `asset_events`, `asset_depreciations`, `asset_allocations` (đều ON DELETE CASCADE). Ngoài ba bảng này **không bảng nào** trỏ `assets` |
| Duy nhất | `(tenant_id, code)`; `(tenant_id, source_event_id, source_line_no)` (một dòng mua một thẻ) |
| Trigger `assets` | `assets_branch_uid` (đồng bộ chi nhánh) |
| Trigger `asset_events` | `bizcity_asset_event_ref` (sinh `doc_ref` dạng `tai-san.<loại>:<số>`) và `bizcity_doc_sync_asset` → `bizcity_doc_put_asset` (đưa phiếu vào HT18 `business_documents`, nối bút toán cùng số) |
| Sổ cái | `ledger_lines` **không** mang mã tài sản. Chỉ có `item_id` và các chiều phân tích (bộ phận, khoản mục, hợp đồng…) |

### 2.3. Code dùng `assets` và các bảng con

- `apps/api/src/modules/assets/`: `asset.service.ts`, `asset-plan.ts`, `asset.routes.ts`, `asset.diagnostics.ts`
- `apps/api/src/phan-he/tai-san/index.ts`, `apps/api/src/modules/system/schema-catalog.ts`, `setup-run.ts` (nạp mẫu)
- `packages/kernel/.../default-data.service.ts`, `packages/ketoan-legacy/src/db-types.ts`
- Web: `apps/web/src/phan-he/tai-san/assets/*`
- Hàm SQL: `bizcity_doc_put_asset`, `bizcity_asset_event_ref`, `bizcity_asset_doc_kind`

**Kết luận rà soát:** `assets` thực chất đã là bảng "một đối tượng – một dòng – một mã", có chi nhánh, người giữ, ảnh, thông số. Chỉ thiếu ba thứ:

1. Định danh chung không phụ thuộc phân hệ. Hiện `id` là bigint nội bộ, `code` là mã thẻ.
2. Liên kết bắt buộc về `item_id`.
3. Hàng hoá trong kho dùng được cùng bảng.

Vì vậy **không cần bảng mới song song**: nâng cấp chính `assets` thành bảng định danh.

## 3. Phương án đề xuất: nâng `assets` thành bảng định danh duy nhất

### 3.1. Bảng định danh: `item_serials` (đổi tên dần từ `assets`)

| Cột | Từ đâu | Ghi chú |
|---|---|---|
| `seri_item_id` text PK (ULID) | **mới**, sinh cho cả 784 thẻ cũ | định danh duy nhất, không đổi |
| `item_id` | đã có | bắt buộc với đối tượng mới. Dữ liệu cũ được trống, có lọc "chưa gắn mặt hàng" để gắn dần |
| `role` | thay `kind`: `goods` / `tool` / `fixed_asset` / `prepaid` | **góc nhìn hiện tại**, đổi được, vẫn giữ `seri_item_id`. Lịch sử đổi ghi ở biến động |
| `track_mode` | **mới**: `unit` (một cái) / `quantity` (theo số lượng, phân bổ) | `quantity` dùng cho CCDC rẻ mua nhiều, chi phí trả trước: một dòng có `quantity` > 1, **không in serial** |
| `serial_no` | **mới**, nullable | seri / số khung của nhà sản xuất, nếu có. Khác `seri_item_id` |
| `code` | đã có (mã thẻ) | **mã hiển thị** cho người dùng, sinh theo chi nhánh. Là nhãn của `seri_item_id`, không phải định danh thứ hai |
| `branch_uid`, `warehouse_uid` (**mới**), `holder_*`, `department_code`, `status`, `photo`, `specs` | đã có | chi nhánh, phân kho, người giữ, tình trạng |
| `original_cost`, `useful_life_months`, các TK, `opening_*` | đã có | chỉ dùng khi `role` là `tool` / `fixed_asset` / `prepaid`; hàng hoá để trống |
| `source_event_id`, `source_line_no`, `source_doc_no` | đã có | chứng từ sinh ra đối tượng |

`code` và `seri_item_id` **không phải hai định danh**: `seri_item_id` là khoá máy, không đổi; `code` là số thẻ in trên tem, được sửa (ví dụ đổi tiền tố khi điều chuyển chi nhánh). Mọi bảng khác chỉ trỏ `seri_item_id`.

### 3.2. Bảng con chuyển khoá (không thêm bảng)

| Bảng hiện tại | Sau chuyển đổi | Thay đổi |
|---|---|---|
| `asset_events` | `item_serial_events`: **nhật ký mọi chứng từ chạm vào đối tượng** | thêm `seri_item_id`, `line_key`, `branch_uid`, `warehouse_uid`. Ngoài ghi tăng / giảm / điều chuyển / kiểm kê, nay ghi cả dòng mua, chuyển kho, xuất dùng, đánh giá lại, thanh lý. Mỗi dòng mang `doc_ref` → HT18 |
| `asset_depreciations` | giữ tên | thêm `seri_item_id`, khoá duy nhất `(seri_item_id, year, month)`. Số tiền không đổi |
| `asset_allocations` | giữ tên | thêm `seri_item_id` |
| `asset_categories` | giữ | loại TSCĐ / nhóm CCDC (TK, thời gian dùng). Sau có thể gộp vào `item_classes`, **không làm ở đợt này** |

**Dòng chứng từ ↔ nhiều đối tượng:** một dòng mua SL 10 không nhét 10 mã vào một cột. Mỗi đối tượng là một dòng `item_serial_events` với `(doc_ref, line_key, seri_item_id)`.

- Tìm theo `seri_item_id` ra mọi chứng từ: mua, chuyển kho, thanh lý…
- Từ dòng chứng từ ra danh sách mã.
- Cách làm giống `inventory_lot_moves` cho lô. **Không cần thêm cột vào jsonb dòng phiếu.**

### 3.3. Cờ ở mặt hàng (thay `products.track_identifier`)

| Cột ở `products` | Giá trị | Dùng cho |
|---|---|---|
| `stock_mode` | `stock` / `none` | **mặc định** mặt hàng có qua kho không. Gợi ý mục đích mua. Mục đích ở đầu phiếu vẫn là thứ quyết định khi ghi sổ; lệch thì Trợ lý nhắc |
| `track_mode` | `none` / `lot` / `unit` | `lot` = như `track_identifier` hiện nay (lô + HSD). `unit` = sinh `seri_item_id` từng cái |

Nhóm cố định gợi ý sẵn:

| Nhóm | `stock_mode` | `track_mode` |
|---|---|---|
| TSCĐ | `none` | `unit` |
| CCDC | `stock` | `unit` hoặc `none`, tuỳ khai |
| Dịch vụ, CPTT | `none` | `none` |

## 4. Luồng sau chuyển đổi

1. **Khai ở đúng phân hệ** (CCDC ở CCDC, TSCĐ ở TSCĐ, hàng hoá ở Danh mục hàng hoá). Mặt hàng tham chiếu phần mềm tự tạo / tự lấy; kế toán không phải vào danh mục.
2. **Mua** (từ hoá đơn hay lập tay): **ghi sổ** phiếu có dòng mặt hàng `track_mode = unit` thì tự sinh SL dòng `item_serials`, mỗi dòng có:
   - `item_id` của dòng mua;
   - `role` theo mục đích mua (MUA-TSCD → `fixed_asset`, MUA-CCDC / CCDC-KHO → `tool`, MUA-HH → `goods`);
   - chi nhánh, kho của phiếu;
   - nguyên giá từng cái (từ dòng);
   - trạng thái **"chờ khai bổ sung"**;
   - một dòng `item_serial_events` loại `purchase` trỏ dòng phiếu.
3. **Phân hệ CCDC / TSCĐ** có danh sách "chờ khai bổ sung". Kế toán bổ sung người giữ, bộ phận, thời gian dùng, ảnh, rồi ghi tăng. **Không chọn lại mặt hàng.** Màn này thay danh sách "ứng viên ghi tăng" quét sổ cái hiện nay; giữ màn cũ cho bút toán không qua phiếu mua.
4. **Chuyển kho, xuất dùng, thanh lý, đánh giá lại:** dòng phiếu chọn mã đối tượng. Mỗi mã thêm một dòng `item_serial_events`; chi nhánh / kho / người giữ hiện tại cập nhật trên `item_serials`.
5. **Đổi mục đích** (ví dụ hàng trong kho đem dùng làm CCDC): cập nhật `role`, ghi biến động loại `reclass`, cùng `seri_item_id`.
6. **Chi phí trả trước và CCDC theo số lượng:** một dòng `track_mode = quantity`, `quantity` = SL, phân bổ như hiện nay. Không sinh mã từng cái.

## 5. Các bước chuyển đổi an toàn

| Bước | Việc | Đổi dữ liệu kế toán? | Lùi lại được? |
|---|---|---|---|
| **1. Thêm cột** (migration) | `assets`: `seri_item_id` (sinh ULID cho 784 thẻ), `role` (= `kind`), `track_mode` (= `unit`), `serial_no`, `warehouse_uid`. Ba bảng con: thêm `seri_item_id`, điền theo `asset_id`. `products`: `stock_mode`, `track_mode` (điền `lot` nơi `track_identifier` = true) | Không | Có (chỉ thêm cột) |
| **2. Đối soát** | Kiểm trước / sau: số thẻ, tổng nguyên giá, tổng khấu hao từng kỳ, số dòng phân bổ, số phiếu HT18 `tai-san.*` **khớp tuyệt đối** | | |
| **3. Code ghi cả hai khoá** | API, màn tài sản đọc / ghi theo `seri_item_id`, vẫn điền `asset_id`. Bỏ ô bắt chọn mặt hàng ở thẻ khi thẻ sinh từ phiếu mua | Không | Có |
| **4. Sinh đối tượng từ phiếu mua** | Ghi sổ phiếu mua → `item_serials` + `item_serial_events`. Màn "chờ khai bổ sung" ở CCDC / TSCĐ | Không (ghi tăng không hạch toán lại, như hiện nay) | |
| **5. Chứng từ kho mang mã đối tượng** | Chuyển kho, xuất dùng, thanh lý chọn mã. Tìm kiếm theo mã ở mọi phiếu | | |
| **6. Đổi tên** | `assets` → `item_serials`, `asset_events` → `item_serial_events`; giữ view tên cũ một bản phát hành; trigger HT18 đổi theo. **Chỉ làm sau khi khoá sổ trọn một kỳ chạy khoá mới** | Không | Có (view) |
| **7. Gỡ khoá cũ** | Bỏ `asset_id` bigint ở bảng con khi không còn code dùng | | |

Bước 1–2 làm được ngay, không ảnh hưởng người dùng.

## 6. Đã chốt (08/12/2026 tối)

| Điểm | Chốt |
|---|---|
| Khai báo | Kế toán **không vào danh mục hàng hoá**. Khai CCDC ở phân hệ CCDC, TSCĐ ở phân hệ TSCĐ. Mặt hàng tham chiếu (`item_id`) phần mềm **tự lấy**: cùng tên thì dùng lại, chưa có thì tự tạo trong nhóm cố định cùng vai trò, không bán. Mỗi phân hệ là một module độc lập về giao diện |
| Dữ liệu tài sản cũ | **Xoá hết, làm lại từ đầu**. Không chuyển 784 thẻ cũ |
| Mã thẻ in tem (`code`) | **Giữ cố định suốt đời**. Điều chuyển chỉ đổi chi nhánh / người giữ, không đổi mã |
| Hàng hoá theo dõi từng cái | Sinh mã **ngay khi nhập kho**. Phải khai đủ mã từng cái thì **mới duyệt được** phiếu nhập mua |
| Xử lý hoá đơn đầu vào | **Bỏ màn rà soát**. Nút Lập chứng từ xổ sẵn các mục đích. Bấm là mở thẳng phiếu mua (nhập kho, dịch vụ) hoặc thẻ CCDC / TSCĐ / chờ phân bổ (khai nhanh ở phân hệ đó) |
| Ghép mã (huấn luyện) | Ghép ngay trên dòng phiếu: ô **Ghép mã**, nút **+** tạo mã mới. **Tự duyệt**, kiểm lại sau ở Hàng NCC chưa ghép mã |
| Ngôn ngữ | Tích **"Quản lý từng chiếc"** (không dùng chữ seri / định danh trên giao diện) |

### Tiến độ

| Bước | Trạng thái |
|---|---|
| 0223: thêm `seri_item_id`, `track_mode` cho thẻ và ba bảng con (trigger tự điền) | ✔ local |
| Thẻ CCDC / TSCĐ không bắt chọn mặt hàng, tự tham chiếu mặt hàng | ✔ local |
| MH22: nút Lập chứng từ xổ mục đích, mở thẳng phiếu; ghép mã trên dòng phiếu, tự duyệt | ✔ local |
| Xoá dữ liệu tài sản cũ | local; dev chờ xác nhận |
| Phiếu mua sinh đối tượng từng chiếc khi ghi sổ, bắt khai đủ mới duyệt | việc tiếp |
| Màn "chờ khai bổ sung" ở CCDC / TSCĐ | việc tiếp |
| Chứng từ kho (chuyển kho, xuất dùng, thanh lý) chọn mã từng chiếc, tìm theo mã | việc tiếp |

## 7. Câu hỏi cũ (đã trả lời ở mục 6)

1. **Tài sản cũ chưa gắn mặt hàng (784 thẻ):** để `item_id` trống, gắn dần (đề xuất); hay tự tạo một mặt hàng cho mỗi loại tài sản rồi gắn hàng loạt?
2. **Hàng hoá theo dõi từng cái** (ví dụ sữa bột): sinh mã ngay khi nhập kho (đề xuất, giống TSCĐ), hay chỉ sinh khi quét mã lúc bán?
3. **Mã thẻ hiển thị (`code`)** theo chi nhánh: giữ cố định từ lúc sinh (đề xuất, in tem không phải in lại), hay đổi tiền tố khi điều chuyển?
