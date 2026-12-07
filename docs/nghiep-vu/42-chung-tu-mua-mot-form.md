# 42 — Chứng từ mua: một form, đầu phiếu quyết định chứng từ con

<!-- [2026-12-07 Nguyễn Văn Thủy] VD bước 8 lộ trình (07-RA-SOAT): một phiếu mua sinh các chứng từ con thay vì lập rời từng phiếu (đóng góp) -->

## 1. Vấn đề

Một lần mua hàng trả tiền ngay đang phải lập hai phiếu ở hai chỗ: phiếu nhập (MH11) rồi phiếu trả tiền. Người lập phải nhớ bước sau. Liên kết giữa hai phiếu dựa vào việc người lập chọn đúng phiếu nhập.

Mẫu tham khảo: đầu chứng từ mua có 3 lựa chọn (loại nghiệp vụ, thanh toán, hoá đơn). Chọn xong thì phiếu tự sinh các chứng từ con, mỗi chứng từ một số riêng.

## 2. Quyết định

| Lựa chọn trên đầu phiếu | Mẫu | Mình |
|---|---|---|
| Loại nghiệp vụ | Nhập kho / không qua kho / nhập khẩu | **Mục đích mua** (ACC41) — đã có, giữ |
| Thanh toán | Chưa thanh toán / Thanh toán ngay | **Chưa thanh toán / Trả ngay — tiền mặt / Trả ngay — chuyển khoản** |
| Hoá đơn | Nhận kèm / Không kèm / Không có | **Nhận kèm / Chờ hoá đơn / Chứng từ thay thế** (tài liệu 38: hàng chính luôn có hoá đơn; "không hoá đơn" chỉ phiếu quà) |

Không làm: nhập khẩu, ngoại tệ, tỷ giá, Bỏ ghi.

## 3. Trả ngay (GĐ1 — đã làm)

- Ô **Thanh toán** trên phiếu nhập; chọn Trả ngay thì chọn thêm quỹ / tài khoản ngân hàng, trống thì dùng tài khoản mặc định.
- **Duyệt phiếu nhập** trong cùng giao dịch:
  1. ghi sổ phiếu nhập: Nợ 156 (hoặc theo mục đích) + 1331 / Có 331;
  2. tính số còn nợ của chính phiếu nhập, sau đối trừ ứng trước;
  3. lập và duyệt **phiếu trả tiền con**: Nợ 331 / Có 111 hoặc 112.
- Phiếu con có `refIds` trỏ về phiếu nhập, nên trừ đúng khoản nợ của phiếu đó. Sổ chứng từ (HT18) thấy phiếu con trong cây "Chứng từ liên quan".
- Không duyệt hai lần: phiếu con đi theo phiếu nhập.
- Không tự sinh khi:
  - phiếu đã có phiếu trả tiền theo nó;
  - đang duyệt bản điều chỉnh;
  - số còn nợ bằng 0.
- Đi qua 331, không ghi thẳng Nợ 156 / Có 111, để sổ công nợ NCC thấy đủ lần mua và lần trả.
- Lưu ở `purchase_documents.data.payNow = { method, moneyAccount? }`. Không thêm bảng, không migration.
- Test: `apps/api/test/tra-ngay.test.ts`.

## 4. Các giai đoạn tiếp

| GĐ | Việc | Ghi chú |
|---|---|---|
| 2 ✅ | Form toàn trang; dải 3 lựa chọn dưới tiêu đề: **Mục đích · Thanh toán (Chưa thanh toán / Thanh toán ngay + Tiền mặt / Uỷ nhiệm chi) · Hoá đơn (Nhận kèm hoá đơn / Nhận hoá đơn sau + ngày nhận / Không có hoá đơn)**; thẻ con **Phiếu chi / Uỷ nhiệm chi** (số, ngày, số tiền, tài khoản, lý do chi, mở phiếu con); góc phải **Tổng tiền thanh toán** | Hoá đơn lưu ở `invoicePlan` + `receivedDate` (có sẵn), bỏ ô Ngày nhận hoá đơn ở lưới đầu phiếu |
| 2b ✅ | Form gọn như mẫu: thẻ trên chỉ là chứng từ (**Phiếu nhập · Phiếu chi / Uỷ nhiệm chi · Hoá đơn**; Hạn trả tiền nằm trong thẻ Hoá đơn). Thẻ nhỏ của phiếu: Hàng tiền · Hạch toán · Giá vốn · Đính kèm (gồm tệp của NCC) · Lịch sử. Thanh lưới: + Thêm hàng (F3) · Lấy từ (hợp đồng / mặt hàng NCC / phiếu trước / Excel) · + Quà ngoài chương trình; ô **Chiết khấu** (Theo mặt hàng / Theo % hoá đơn / Theo số tiền trên tổng hoá đơn) thay nút Phân bổ chiết khấu; bánh răng cột (ẩn hiện, sắp xếp, xuất Excel); mũi tên thu gọn đầu phiếu | Đơn đặt, phiếu quà, phiếu tiền giữ khung cũ |
| 2c ✅ | Mọi phiếu mua cùng khuôn: Đơn đặt hàng · Trả lại hàng mua · Mua dịch vụ · Trả tiền / Ứng trước NCC · phiếu quà | — |
| 3a ✅ | **Trả lại hàng mua — Chọn phiếu nhập gốc**: tự điền phần còn trả được (SL nhập − SL các phiếu trả lại khác theo phiếu đó), giữ giá, thuế, chiết khấu, kho, lô; phiếu đã trả hết tự rời danh sách chọn | Chỉ ở giao diện |
| 3b ✅ | **Mua dịch vụ / giảm giá sau mua — Chọn phiếu nhập** bằng hộp Chọn chứng từ (tìm, lọc ngày, tích nhiều, cột tiền hàng) thay danh sách ô tích dài | Chỉ ở giao diện |
| 3 | **Chọn chứng từ** cho hoá đơn về sau, trả hàng, phân bổ chi phí: chọn phiếu gốc, tự điền; phiếu đã dùng hết tự rời danh sách chờ | Dùng hộp ChonChungTu có sẵn |
| 4 | Rà gộp `supplier_items` / `supplier_products` / `supplier_item_aliases` | Kỹ thuật, không đổi màn |

## 5. Việc còn để ý

- Phiếu nhập đã ghi sổ không có "bỏ duyệt", chỉ có **Lập điều chỉnh** (đảo bút toán cũ, ghi bút toán mới) → phiếu chi con vẫn đúng với lần trả đã diễn ra; chênh lệch sau điều chỉnh là công nợ còn lại, trả bằng phiếu trả tiền thường. Không cần tự huỷ phiếu con.

## 6. Mua dịch vụ theo mẫu (07/12/2026)

<!-- [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ làm lại theo mẫu (video 6): cùng khuôn chứng từ mua, lưới dòng dịch vụ, "Là chi phí mua hàng" (đóng góp) -->

**Mẫu** (nghiên cứu `06-mua-dich-vu`): Mua dịch vụ là một loại trong nhóm chứng từ mua, cùng khuôn với mua hàng hoá. Dùng cho điện, nước, internet, cước vận chuyển, thuê văn phòng…

**Bỏ hẳn** (cách làm cũ, sai hướng):
- Phiếu một ô "Số tiền chưa thuế" + "Loại chi phí" + "Thuế GTGT dịch vụ".
- Bắt buộc chọn phiếu nhập để phân bổ: Mua dịch vụ cũ thực chất chỉ là "chi phí mua hàng".

**Làm mới:**

| Phần | Nội dung |
|---|---|
| Dải đầu phiếu | Thanh toán (Chưa thanh toán + hạn trả / Thanh toán ngay + Tiền mặt / Uỷ nhiệm chi) · Hoá đơn (Nhận kèm / Nhận sau / Không có) · ☐ **Là chi phí mua hàng** |
| Lưới dòng dịch vụ | Tên dịch vụ · **TK chi phí** (mặc định 6427, sửa được từng dòng) · ĐVT · SL · Đơn giá · Thuế suất · Thành tiền · Tiền thuế · Khoản mục |
| Là chi phí mua hàng | Tích thì hiện ô **Phân bổ vào phiếu nhập** (Chọn chứng từ, nhiều phiếu) + Phân bổ theo giá trị / số lượng; TK chi phí không dùng |
| Thẻ chứng từ con | Thanh toán ngay → Phiếu chi / Uỷ nhiệm chi, tự lập khi ghi sổ (như phiếu nhập) |

**Hạch toán:**
- Không tích: Nợ TK chi phí từng dòng (gộp theo tài khoản) + Nợ 1331 / Có 3312 (theo nhà cung cấp → sinh khoản nợ phải trả).
- Tích "Là chi phí mua hàng": như cũ, Nợ 1561 phân bổ theo mã hàng của các phiếu nhập + Nợ 1331 / Có 3312.
- Thanh toán ngay: phiếu chi con Nợ 3312 / Có 111, 112 đúng số còn nợ.

**Dữ liệu:**
- Dòng dịch vụ lưu ở `lines` (thêm `account` cho TK chi phí); `purchaseCost` = Là chi phí mua hàng.
- Số tiền của phiếu (`amount`) máy chủ tính lại từ dòng khi lưu, để báo cáo, phân bổ cũ đọc như trước.
- Phiếu cũ (chỉ có `amount`, không dòng): mở ra tự đổi thành một dòng dịch vụ, tích sẵn "Là chi phí mua hàng".
- Không thêm bảng, không migration.

**Sau đó:** MH22 hoá đơn dịch vụ → "Lập chứng từ" mở đúng form Mua dịch vụ, điền sẵn dòng từ hoá đơn.
