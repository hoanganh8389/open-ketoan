# 31. Hợp đồng mua hàng — giao diện gọn theo bản mẫu (GĐ14)

Áp bản mẫu luồng hợp đồng (Công ty → đơn vị) vào hệ thống thật. Mục tiêu: ít chữ, mỗi thứ một chỗ, chạy được với hợp đồng lớn
(trên 1.000 mã, nhiều đợt giá, nhiều chính sách), giữ nguyên quy trình phê duyệt và phân quyền.

## 1. Vấn đề hiện tại

| # | Màn | Vấn đề |
|---|-----|--------|
| 1 | Hợp đồng › Giá và chính sách | Ba khối xếp chồng (Hàng hoá theo hợp đồng · Giá mua · Chính sách mua), mỗi khối một danh sách mã riêng → rối, dài. |
| 2 | Như trên | Hợp đồng 1.000+ mã, một nhãn nhiều đợt giá: bảng giá hiện mọi dòng, mọi đợt → không đọc được. |
| 3 | Như trên | Chính sách nhiều loại, nhiều đợt: một bảng dài, không lọc theo loại / tình trạng. |
| 4 | MH37 Hợp đồng theo đơn vị | Chọn đơn vị bằng danh sách phẳng, trong khi Phạm vi áp dụng dùng dạng cây → hai kiểu khác nhau. |
| 5 | MH37 | Khối chi tiết dưới bảng gồm 5 danh sách chính sách + đăng ký → không thấy phải làm gì tiếp. |
| 6 | Đăng ký thực hiện | Mở form ra trống (Đơn vị "— chọn đơn vị —"), người dùng không biết điền gì. |
| 7 | Phạm vi theo cây | Đơn vị cấp trên (vd Chi nhánh Phú Thọ) đã đăng ký thì cửa hàng con vẫn bị báo "chưa đăng ký". |

## 2. Thiết kế

### 2.1. Thẻ Giá và chính sách

- **Dải tóm tắt hàng hoá** (một dòng): `Hàng hoá: 3 nhãn · 1.250 mã` + nút **Danh sách hàng hoá** (mở hộp thoại thiết lập nhãn / mã; có ô tìm, chỉ vẽ 200 dòng đầu).
- **Một bảng một lúc**, chọn bằng hai nút: `Giá mua (n)` | `Chính sách (n)`.
- **Giá mua**: ô tìm luôn hiện · lọc **Nhãn** · lọc **Đợt giá: Đang áp dụng / Tất cả đợt** (mặc định Đang áp dụng = mỗi mã × ĐVT chỉ hiện đợt có hiệu lực hôm nay) · hiện 200 dòng, nút **Hiện thêm**.
- **Chính sách**: lọc theo **loại** (nút loại kèm số lượng) và **Tình trạng: Đang áp dụng / Tất cả** (mặc định Đang áp dụng).

### 2.2. MH37 Hợp đồng theo đơn vị

- **Chọn đơn vị dạng cây** (cùng cây cơ cấu tổ chức, có ô tìm; người bị giới hạn chỉ chọn được đơn vị của mình).
- Bảng hợp đồng giữ nguyên cột; chọn một dòng → **Sơ đồ thực hiện** 5 bước thay cho khối chữ:

```
① Công ty thiết lập → ② Phạm vi áp dụng → ③ Đăng ký thực hiện → ④ Chính sách của đơn vị → ⑤ Thực hiện
```

  Mỗi bước: số thứ tự, tên, trạng thái (màu: xong / đang chờ / chưa làm), tối đa hai dòng số liệu, **một nút** đúng việc tiếp theo
  (Xem hợp đồng · Đăng ký thực hiện · Gửi duyệt · Phê duyệt / Từ chối · Thiết lập chính sách · Lập đơn đặt hàng). Nút chỉ hiện khi có quyền
  và đúng bước; bước sau chưa mở khi bước trước chưa xong.
- Danh sách chính sách (chung / riêng / đơn vị khác) chuyển vào hộp thoại của bước ④.

### 2.3. Thừa hưởng theo cây đơn vị

- Hợp đồng ghi phạm vi là đơn vị cấp trên → mọi đơn vị con thuộc phạm vi.
- Đơn vị con chưa có đăng ký riêng → **thừa hưởng** đăng ký đã duyệt của đơn vị cấp trên gần nhất (hạn mức, thời hạn thanh toán, thời gian áp dụng).
  Hạn mức công nợ / mua hàng / đặt hàng của đăng ký thừa hưởng tính chung cho cả nhánh cây.
- Đơn vị con có đăng ký riêng (đã duyệt) thì dùng của riêng mình.
- Áp dụng cho: kiểm soát phạm vi và đăng ký khi lập chứng từ, hạn mức theo đăng ký, thời hạn thanh toán theo đăng ký, rà soát MH36, MH37.
- MH37 bước ③ hiện **Thừa hưởng từ {đơn vị}**.

### 2.4. Điền sẵn

- Đăng ký thực hiện: Đơn vị = đơn vị đang xem / đang làm việc; Áp dụng từ = max(hôm nay, ngày hiệu lực hợp đồng); Áp dụng đến = hết hiệu lực hợp đồng;
  thời hạn thanh toán và hạn mức hiện gợi ý theo hợp đồng.
- Chính sách riêng của đơn vị: phạm vi đơn vị, hiệu lực theo hợp đồng (đã có).

## 3. Không đổi

Database, API hiện có, mã màn, mã trạng thái, quy trình Nháp → Chờ duyệt → Đã duyệt, phân quyền theo thao tác màn (xem / sửa / duyệt), giới hạn đơn vị.

## 4. Thứ tự làm

1. API: cây đơn vị (cấp trên / cấp dưới), thừa hưởng phạm vi và đăng ký (2.3) + test.
2. MH37: chọn đơn vị dạng cây, sơ đồ 5 bước, hộp thoại chính sách (2.2).
3. Đăng ký thực hiện điền sẵn (2.4).
4. Thẻ Giá và chính sách (2.1).
5. Hướng dẫn `docs/huong-dan`, kiểm tra kiểu, test, build, chụp màn.
