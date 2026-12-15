# 53. Ô Hoá đơn của phiếu nhập: Bảng kê, Z và cờ hoá đơn trên dòng kho
<!-- [2026-12-11 Nguyễn Văn Thủy] HOADONZ — chốt với người dùng 11/12/2026 (đóng góp) -->

Nhánh `hoadonz`. Liên quan: [38](38-chung-tu-khong-hoa-don.md), [44](44-kien-truc-document-item-kho.md).

## 1. Bốn lựa chọn ở ô Hoá đơn

| Lựa chọn | Số phiếu | Thẻ Hoá đơn | Duyệt | Cờ dòng kho |
|---|---|---|---|---|
| Nhận kèm hoá đơn | dải chính | có | như cũ | `co_hoa_don` |
| Nhận hoá đơn sau | **đuôi Z** (dải riêng) tới khi có hoá đơn | có | như cũ | `cho_hoa_don` |
| **Kèm bảng kê** | dải chính (tương đương có hoá đơn) | **không** — không theo dõi hoá đơn | **bắt buộc có tệp đính kèm** | `bang_ke` |
| **Z — không hoá đơn** | **đuôi Z** (dải riêng) | không | như cũ | `khong_hoa_don` |

- Dải riêng: bộ đếm `mh:receipt:z`, số `NM<yy><mm><4 số>Z`. Đồng bộ lên website thuế loại phiếu theo cả **trạng thái** (ô Hoá đơn) và **đuôi Z**.
- Bảng kê và có hoá đơn cùng là chứng từ hợp lệ: đối chiếu với website thuế gồm phiếu có hoá đơn + phiếu kèm bảng kê.

## 2. Đánh dấu lại

- Phiếu Z / chờ hoá đơn đã ghi sổ: nút **Đã nhận hoá đơn** hoặc **Đã có bảng kê** cạnh ô Hoá đơn (API `POST /api/v1/purchase/documents/:id/mark-invoice { mode }`).
  Phần mềm lập điều chỉnh → lưu → duyệt lại ngay. **Số phiếu cấp lại ở dải chính, chạy nối tiếp phiếu nhập kế tiếp.** Số Z cũ ghi ở nhật ký (`doc_renumbered`, `invoice_marked`).
- Gắn hoá đơn MH22 vào phiếu Z / chờ hoá đơn: phiếu thành Nhận kèm hoá đơn, số cấp lại ở dải chính.
- Phiếu nháp đổi ô Hoá đơn: số tự cấp lệch dải thì cấp lại (số gõ tay giữ nguyên).

## 3. Chuyển kho Z

- Phiếu chuyển kho có ô **Chuyển kho Z (không hoá đơn)** (lý do `KHONG-HD`). Hàng chưa có chứng từ mua thì phần mềm tự tích.
- Số `CK<yy><5 số>Z`, bộ đếm `kho:transfer:z`. Bỏ tích ở phiếu nháp / điều chỉnh: số cấp lại dải chính.

## 4. Cờ hoá đơn trên dòng sổ kho (0231)

- `inventory_movements.hoa_don`: `co_hoa_don` · `bang_ke` · `cho_hoa_don` · `khong_hoa_don`. Trigger tự ghi khi dòng vào sổ, theo chứng từ nguồn:
  phiếu mua → ô Hoá đơn; phiếu nhập "Nhập mua chưa có chứng từ" → chờ hoá đơn tới khi chứng từ mua duyệt; chuyển kho Z hoặc số đuôi Z (bill / phiếu dải riêng) → không hoá đơn; còn lại có hoá đơn.
- Đánh dấu lại phiếu = duyệt lại → dòng sổ ghi lại → cờ cập nhật theo.
- **Tồn có hoá đơn** = `co_hoa_don` + `bang_ke`; **tồn Z** = `cho_hoa_don` + `khong_hoa_don`. API `GET /api/v1/kho/ton-theo-hoa-don?date&branchCodes&skus&chiZ=1`.

## 5. Còn mở

1. Bill bán ở cửa hàng chung hàng có / không hoá đơn: hiện cờ theo số bill (đuôi Z). Tách theo dòng khi POS ghi cờ từng dòng.
2. Quy tắc chọn nguồn khi xuất (xuất hàng Z trước hay có hoá đơn trước) — chờ kế toán; hiện cờ dòng xuất theo phiếu xuất.
3. Màn báo cáo tồn có hoá đơn / tồn Z (đang có API).

## 6. Cài đặt theo đơn vị (Mua hàng › Cài đặt — MH12)

<!-- [2026-12-11 Nguyễn Văn Thủy] HOADONZ — đơn vị triển khai khác nhau: có / không chờ hoá đơn, có / không bảng kê (đóng góp) -->

| Ô tích | Mặc định | Tắt thì |
|---|---|---|
| Có chờ hoá đơn đầu vào nhận sau | bật | Hoá đơn xác định ngay lúc nhập (có hoá đơn hoặc Z): phiếu nhập không còn "Nhận hoá đơn sau", phiếu đang chọn bị chặn duyệt. Bật thì chọn "Nhận hoá đơn sau" hiện ô **hạn sau N ngày** (mặc định 7) |
| Có dùng bảng kê thay hoá đơn | bật | Ẩn "Kèm bảng kê", phiếu đang chọn bị chặn duyệt |
| Xuất kho kiêm phiếu xuất kho kiêm vận chuyển nội bộ điện tử | tắt | Khai trước; phần gửi thuế xử lý sau |

Phiếu chuyển kho: ô **Hàng chuyển** ở đầu phiếu (Hàng có hoá đơn / Hàng Z — không hoá đơn). Hàng Z = phiếu số đuôi Z, dải riêng.
