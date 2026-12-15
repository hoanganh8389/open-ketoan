# 16 — Thuật ngữ và giao diện theo chuẩn phần mềm kế toán phổ biến

<!-- [2026-12-07 Nguyễn Văn Thủy] VD — đợt chuẩn hoá chữ + giao diện cho chuyên nghiệp, dùng được cho nhiều doanh nghiệp (đóng góp) -->

**Mục tiêu.** Kế toán ở bất kỳ doanh nghiệp nào mở lên cũng thấy quen: cùng tên màn, tên phiếu, tên cột, cùng bố cục form chứng từ như phần mềm kế toán phổ biến ở Việt Nam (theo Thông tư 200 / 133). Đặc thù riêng (hợp đồng, chính sách mua, phân kho, lô hạn dùng, chi nhánh nhiều cấp) giữ nguyên, chỉ đổi cách gọi cho chuẩn.

**Cách làm.**
1. Bảng dưới đây được duyệt.
2. Đổi đồng bộ toàn hệ thống trong một đợt: chỉ đổi chữ hiển thị. Không đổi CSDL, mã màn, API, mã trạng thái.
3. Cập nhật `docs/ERP_GLOSSARY.md`.

Không ghi tên phần mềm tham khảo ở giao diện.

## Đã chốt (07/12/2026)

Đổi các mục là thuật ngữ kế toán / ngân hàng chuẩn. Giữ 3 nguyên tắc riêng:

- **A1:** giữ **Ghi / Ghi và thêm**, vì "Cất" là chữ riêng của một hãng, không phải thuật ngữ.
- **A10:** giữ kỳ mặc định **đầu tháng**, vì kế toán khoá sổ theo tháng.
- **Không có Bỏ ghi**, vì sửa chứng từ đã ghi sổ bằng điều chỉnh / đảo, theo chuẩn kiểm toán.
- **A6:** giữ **Phân kho**, vì đây là khái niệm của cơ cấu tổ chức (đơn vị kho), không chỉ là cột.

**Đợt 1 đã đổi** (chỉ chữ hiển thị trên web, không đổi dữ liệu, API, mã màn):

| Mục | Đã đổi |
|---|---|
| B1, B2, B3 | Mua hàng nhập kho · Mua dịch vụ · Trả lại hàng mua |
| B7 | Thanh toán ngay — tiền mặt / uỷ nhiệm chi |
| C1, C2, C5–C7, C9 | Thu tiền gửi · Uỷ nhiệm chi · nút Thu tiền ▾ / Chi tiền ▾ ở cả tiền mặt và tiền gửi · Chuyển tiền nội bộ |
| D1, D2, D5 | Ghi tăng / Ghi giảm tài sản cố định · nút Ghi tăng |
| D6, D7 (một phần) | Ngày bắt đầu tính khấu hao · Thời gian sử dụng (tháng) / Số kỳ phân bổ · Giá trị đã phân bổ · Giá trị còn lại |
| A3, A4, A5, A7 | Ngày chứng từ / Ngày hạch toán · Số chứng từ · Mã / Tên nhà cung cấp · Tổng tiền thanh toán |
| Dấu | Thống nhất "Uỷ", "hoá đơn" |

Bỏ tên đơn vị cố định ("TGS tự mua" → "Đơn vị tự mua").

Sổ chứng từ (HT18) hiện tên chuẩn theo loại chứng từ, qua `tenLoai()` ở lớp hiển thị.

**Làm cùng các bước sau:**
- A8 (chữ cam chưa ghi sổ), B6, B8 → bước 8 GĐ2–3.
- A9, C3, C4, C10, C11 (lý do thu chi đánh số, người nộp / nhận, tài khoản chi / nhận) → bước 10.
- D4, D8 → bước 9.
- Phần E (form toàn trang) → làm dần, bắt đầu từ form chứng từ mua.

Cột **Duyệt** dưới đây giữ để đối chiếu.

---

## A. Chữ dùng chung

| # | Hiện tại | Đề xuất | Ghi chú | Duyệt |
|---|---|---|---|---|
| A1 | Ghi / Ghi và thêm | **Cất / Cất và thêm** — hoặc giữ **Ghi** | 11/11 đã chọn "Ghi". Cần chốt lại | |
| A2 | Duyệt (ghi sổ) | **Ghi sổ** | Chứng từ có duyệt nhiều cấp thì giữ Gửi duyệt → Duyệt | |
| A3 | Ngày (cột danh sách) | **Ngày hạch toán** | Cột thứ hai: **Ngày chứng từ** | |
| A4 | Số phiếu | **Số chứng từ** | | |
| A5 | Tên NCC, NCC | **Nhà cung cấp**, Mã / Tên nhà cung cấp | Không viết tắt ở tiêu đề cột | |
| A6 | Phân kho | **Kho** | | |
| A7 | Tổng thanh toán (gồm thuế) | **Tổng tiền thanh toán** | Hiện chữ lớn góc phải trên của form | |
| A8 | Chưa ghi sổ (nhãn xám) | Dòng **chữ cam** trên danh sách + nhãn "Chưa ghi sổ" | Đã có ở MH11, áp cho mọi danh sách | |
| A9 | Lý do (phiếu thu / chi) | **Lý do thu / Lý do chi** — danh sách đánh số đầu phiếu | Xem C3 | |
| A10 | Kỳ mặc định: đầu tháng | **Đầu năm đến hiện tại** — hoặc giữ đầu tháng | Kế toán nội bộ hay xem theo tháng | |

## B. Mua hàng

| # | Hiện tại | Đề xuất | Duyệt |
|---|---|---|---|
| B1 | Nhập mua (loại phiếu) | **Mua hàng nhập kho** | |
| B2 | Phiếu chi phí mua hàng | **Mua dịch vụ** (tích "Là chi phí mua hàng" để phân bổ vào giá) | |
| B3 | Trả lại hàng / Trả hàng NCC | **Trả lại hàng mua** | |
| B4 | Trả tiền nhà cung cấp | **Trả tiền theo hoá đơn** (trên menu Chi tiền) | |
| B5 | Ứng trước cho nhà cung cấp | giữ | |
| B6 | Xử lý hoá đơn đầu vào (MH22) | **Hoá đơn đầu vào** — nút **Nhận hoá đơn** | |
| B7 | Ô Thanh toán: Chưa thanh toán / Trả ngay — … | **Chưa thanh toán / Thanh toán ngay** + ô hình thức (Tiền mặt / Uỷ nhiệm chi) | |
| B8 | Ngày nhận hoá đơn | Ô **Hoá đơn**: Nhận kèm hoá đơn / Nhận hoá đơn sau / Chứng từ thay thế | |

## C. Tiền mặt, tiền gửi

| # | Hiện tại | Đề xuất | Duyệt |
|---|---|---|---|
| C1 | Giấy báo có | **Thu tiền gửi** | |
| C2 | Giấy báo nợ | **Chi tiền gửi**, hình thức: **Uỷ nhiệm chi** / Séc chuyển khoản / Séc tiền mặt | |
| C3 | Lý do thu tiền mặt | 1. Thu tiền khách hàng (không theo hoá đơn) · 2. Thu hoàn ứng nhân viên · 3. Rút tiền gửi về nhập quỹ · 4. Thu hồi các khoản cho vay · 5. Thu khác | |
| C4 | Lý do chi tiền mặt | 1. Trả tiền nhà cung cấp (không theo hoá đơn) · 2. Tạm ứng cho nhân viên · 3. Chi mua ngoài có hoá đơn · 4. Trả lương nhân viên · 5. Gửi tiền vào ngân hàng · 6. Chi khác | |
| C5 | Nút + Thu tiền ▾ | **Thu tiền ▾**: Phiếu thu · Thu tiền theo hoá đơn | |
| C6 | Nút + Chi tiền ▾ | **Chi tiền ▾**: Phiếu chi · Trả tiền theo hoá đơn | |
| C7 | Nút + Giấy báo có ▾ / + Giấy báo nợ ▾ | **Thu tiền ▾ / Chi tiền ▾** (như tiền mặt) | |
| C8 | Thẻ số: Tổng thu (kỳ) | **Tổng thu** · **Tổng chi** · **Tồn quỹ đến ngày** / **Số dư tiền gửi đến ngày** | |
| C9 | Phiếu chuyển tiền | **Chuyển tiền nội bộ** | |
| C10 | Người nộp / người nhận, Diễn giải | **Người nộp / Người nhận**, **Lý do nộp / Lý do chi** (tự sinh "Thu tiền của …" / "Chi tiền cho …") | |
| C11 | Tài khoản ngân hàng (phiếu chi tiền gửi) | **Tài khoản chi** · **Tài khoản nhận** | |

## D. Tài sản cố định, công cụ dụng cụ

| # | Hiện tại | Đề xuất | Duyệt |
|---|---|---|---|
| D1 | Tăng tài sản cố định | **Ghi tăng TSCĐ** | |
| D2 | Giảm tài sản cố định | **Ghi giảm TSCĐ** | |
| D3 | Tính khấu hao, phân bổ | **Tính khấu hao TSCĐ** (TSCĐ) · **Phân bổ chi phí** (CCDC) | |
| D4 | Quản lý công cụ dụng cụ | giữ; thẻ: **Ghi tăng · Phân bổ · Điều chuyển · Ghi giảm · Kiểm kê** | |
| D5 | Lập từ chứng từ | **Ghi tăng** (chọn chứng từ mua / xuất kho) | |
| D6 | Bắt đầu trích / Số tháng | **Ngày bắt đầu tính khấu hao** · **Thời gian sử dụng (tháng)**; CCDC: **Ngày ghi tăng** · **Số kỳ phân bổ** | |
| D7 | Hao mòn luỹ kế / Đã phân bổ / Còn lại | **Hao mòn luỹ kế** · **Giá trị còn lại**; CCDC: **Giá trị đã phân bổ** · **Giá trị còn lại** | |
| D8 | Sổ tài sản | **Sổ tài sản cố định** · **Sổ theo dõi công cụ dụng cụ** | |

## E. Giao diện

| # | Việc | Mô tả | Duyệt |
|---|---|---|---|
| E1 | Form chứng từ toàn trang | Tiêu đề: tên chứng từ + số + ô loại nghiệp vụ. Dòng 2: thanh toán, hoá đơn. Trái: đối tượng; phải: Ngày hạch toán · Ngày chứng từ · Số chứng từ. **Tổng tiền thanh toán** chữ lớn góc phải. | |
| E2 | Thẻ chứng từ con trong form | Thanh toán ngay → thẻ Phiếu chi / Uỷ nhiệm chi; nhận kèm hoá đơn → thẻ Hoá đơn. Mỗi thẻ một số chứng từ. | |
| E3 | Lưới dòng | Tiêu đề cột chữ in hoa nhỏ; cột TK chỉ hiện khi bật **Hiển thị tài khoản** ở chân form. | |
| E4 | Chân form cố định | Trái: Huỷ · công tắc Hiển thị tài khoản. Phải: nút lưu chính + ▾. Sau khi ghi sổ: In ▾ · nghiệp vụ nối tiếp (Bước tiếp) · Sửa. | |
| E5 | Danh sách trên – dưới | Thẻ số đầu trang · thanh công cụ · bảng · **Chi tiết** phiếu đang chọn ở nửa dưới. Đã có ở Thu chi, áp cho Mua hàng, Tài sản. | |
| E6 | Dòng gợi ý phím tắt | F3 Tìm nhanh · F9 Thêm nhanh · Ctrl+V dán từ Excel, ở đáy form | |

## Không đổi

- Không có nút **Bỏ ghi** (ngày 13/11 đã chốt: sửa chứng từ đã ghi sổ bằng điều chỉnh / đảo).
- Không xoá chứng từ.
- Không phân trang.
- Các màn đặc thù giữ nguyên: hợp đồng, chính sách mua, phân tích đặt hàng, tồn max, lô hạn dùng.
