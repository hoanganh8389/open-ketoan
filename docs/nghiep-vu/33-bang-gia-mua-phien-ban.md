# 33 — Bảng giá mua là chứng từ có phiên bản

<!-- [2026-12-02 07:30 PM Nguyễn Văn Thủy] HD — tài liệu 33 (đóng góp) -->

## 1. Vì sao

Trước đây giá mua là các dòng ở `supplier_products`. Sửa thì ghi đè, xoá thì mất hẳn, không biết giá ngày trước là bao nhiêu, ai đổi, đổi lúc nào. Hợp đồng, phụ lục, chính sách giá đều đã đi sổ chứng từ và có phiên bản; giá mua là chỗ còn hở.

## 2. Mô hình

| | Chính sách giá (có từ trước) | Bảng giá mua (mới) |
|---|---|---|
| Loại chứng từ | `pricing.policy` | `pricing.price_list` |
| doc_ref | `mua-hang.policy:<id>` | `mua-hang.price-list:<NCC \| chung>~<số hợp đồng \| ->` |
| Bản hiện hành cho bộ máy tính | `purchase_policies` | `supplier_products` (giữ nguyên) |
| Phiên bản | `document_versions`, chỉ thêm, có băm | như vậy |
| Liên kết | `applies` → hợp đồng | `applies` → hợp đồng |

- Một **bảng giá** = một NCC × một hợp đồng. Giá ngoài hợp đồng của NCC là bảng `~-`. Giá chung (không NCC) là bảng `chung~-`.
- Đơn vị khai giá là **cột** trong bảng (một hợp đồng có giá riêng từng chi nhánh vẫn là một bảng).
- Nội dung một bản: mọi dòng của bảng, chỉ trường nghiệp vụ (mã, ĐVT, đơn vị khai, hiệu lực, giá, gồm thuế, thuế suất, mã / tên bên NCC, áp dụng, ĐVT đặt hàng, ngưỡng cảnh báo, ghi chú). Không có người sửa / giờ sửa, nên ghi lại y nguyên không sinh bản.
- Trạng thái chứng từ: còn dòng áp dụng → Đang thực hiện; không còn → Huỷ.

## 3. Ghi bản ở đâu

Trigger **hoãn tới lúc commit** trên `supplier_products` (0198): mỗi bảng giá bị chạm ghi **một lần mỗi giao dịch**, qua `bizcity_doc_put` (đầu chứng từ + bản mới khi băm đổi).

- Bắt mọi đường ghi: form giá, nhập Excel, lập bảng giá từ bản scan, đưa giá vào hợp đồng, xoá dòng, form mặt hàng, khởi tạo dữ liệu.
- Một lần lưu 50 dòng = một bản, không phải 50 bản.
- Đổi NCC / hợp đồng của dòng (đưa giá vào hợp đồng) ghi bản ở cả bảng cũ và bảng mới.
- Người tạo bản: `bizcity.actor` do phân hệ đặt trong giao dịch (`datNguoiGhiGia`); không có thì người sửa dòng mới nhất.
- Dữ liệu có sẵn: migration nạp mỗi bảng giá một đầu chứng từ + bản 1.

## 4. Đọc

- `GET /api/v1/purchase/price-lists/versions?partnerCode=&contractCode=` — các bản (mới trước), số dòng thêm / bỏ / đổi so với bản trước.
- `GET /api/v1/purchase/price-lists/version?…&version=N` — mọi dòng của bản N và dòng đổi so với bản N−1 (khoá dòng: mã × ĐVT × đơn vị khai × hiệu lực từ).
- Giao diện: khung Giá mua của hợp đồng → **Lịch sử bảng giá · bản N**.

## 5. Chưa làm (đợt sau)

- Phiếu mua ghi liên kết `uses` tới đúng bản bảng giá đã lấy đơn giá (hiện phiếu giữ đơn giá riêng, đủ để tra; liên kết giúp truy ngược).
- MH34 Đối chiếu giá theo hợp đồng: so với bản bảng giá hiệu lực tại ngày phiếu thay vì bảng hiện hành.

Test: `apps/api/test/bang-gia-phien-ban.test.ts`.
