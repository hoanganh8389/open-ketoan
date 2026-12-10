# Phiếu nhập kho (KHO08)
<!-- [2026-12-07 05:00 PM Nguyễn Văn Thủy] VD — hướng dẫn màn phiếu nhập kho chuẩn (docs/nghiep-vu/44) -->

Một nơi xem **mọi lần hàng vào kho**: nhập mua, nhận hàng chuyển kho, hàng bán trả lại, thừa kiểm kê, nhập khác.
Phiếu sinh từ chứng từ nào thì cột **Chứng từ nguồn** ghi chứng từ đó; trống là phiếu lập thẳng ở Kho.

## Xem
- Bấm một phiếu: thẻ **Hàng** liệt kê số thực nhập, kho, lô / hạn dùng đọc thẳng từ sổ kho; thẻ **Hành trình** là cây chứng từ (như Sổ chứng từ HT18).
- **Truy vết** ở từng dòng: lô của dòng đã vào / ra những kho nào, theo chứng từ nào. Lô không số không chỉ ra được nguồn cụ thể.

## Lập phiếu nhập kho khác (không qua mua hàng)
1. Bấm **+ Phiếu nhập kho**. Mũi tên ▾ cạnh nút mở các lối khác: Mua hàng nhập kho, Nhận hàng chuyển kho, Thừa kiểm kê.
2. Chọn **Lý do nhập** — danh mục *Mục đích nhập xuất* (tài khoản đối ứng khai ở Quy tắc hạch toán). Chưa có lý do phù hợp: **+ Thêm lý do**.
3. Ngày, đơn vị, kho nhập; dòng hàng: mã, số lượng, đơn giá (để 0 thì tính giá vốn định giá), số lô, hạn dùng.
4. **Ghi**: tăng tồn kho, hạch toán Nợ TK kho / Có TK của lý do. Bấm Ghi hai lần không ghi trùng.
5. Lập nhầm: chọn phiếu → **Huỷ phiếu** (nhập lý do): đảo bút toán, gỡ tồn. Phiếu sinh từ mua, bán, chuyển kho… huỷ ở chứng từ gốc.

<!-- [2026-12-07 Nguyễn Văn Thủy] VD — nhập trước, mua sau (đóng góp) -->
## Hàng về trước, chứng từ mua sau
1. Kho lập phiếu nhập lý do **Nhập mua chưa có chứng từ**: bắt buộc chọn nhà cung cấp, đơn giá tạm tính (giá dự kiến). Hàng vào tồn ngay; đối ứng TK phải trả tạm.
2. Khi có hoá đơn: mở phiếu → **Lập chứng từ mua** (hoặc ở chứng từ mua: *Lấy từ → Phiếu nhập kho đã nhập trước…*). Dòng hàng, lô, phân kho đổ sẵn; gõ giá thực + hoá đơn.
3. Duyệt chứng từ mua: phiếu nhập được cập nhật giá thực, chứng từ mua chỉ ghi công nợ + thuế — **không nhập kho lần hai**. SL chứng từ mua phải bằng SL phiếu nhập.
4. Phiếu đã có chứng từ mua thì không huỷ được; bỏ duyệt chứng từ mua thì phiếu về giá tạm tính.
Phiếu đang chờ chứng từ mua xem ở *Chờ nhập / chờ xuất* (KHO10).
