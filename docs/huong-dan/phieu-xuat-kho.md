# Phiếu xuất kho (KHO09)
<!-- [2026-12-07 05:00 PM Nguyễn Văn Thủy] VD — hướng dẫn màn phiếu xuất kho chuẩn (docs/nghiep-vu/44) -->

Một nơi xem **mọi lần hàng ra kho**: xuất bán, xuất chuyển kho, trả nhà cung cấp, thiếu kiểm kê, xuất dùng, huỷ hàng, xuất khác.
Cột **Chứng từ nguồn** ghi chứng từ sinh ra phiếu.

## Xem
- Bấm một phiếu: thẻ **Hàng** (số thực xuất, kho, lô đã xuất), thẻ **Hành trình** (cây chứng từ).
- **Truy vết** từng dòng: lô xuất ra đã nhập từ đâu (nhập mua, nhận chuyển kho…), đi qua những kho nào.

## Lập
<!-- [2026-12-07 Nguyễn Văn Thủy] VD — KHO09 lập phiếu xuất khác ngay tại Kho (đóng góp) -->
- **+ Phiếu xuất kho**: xuất dùng nội bộ, huỷ hàng, tặng, xuất khác — chọn **Lý do xuất**, chi nhánh, từng dòng: mã hàng, số lượng, **phân kho** (mặc định kho của chi nhánh). Không nhập giá: giá vốn lấy khi tính giá vốn cuối kỳ (ACC49).
  Xuất quá tồn của phân kho bị chặn. Phiếu số XK…; huỷ phiếu: chọn phiếu → **Huỷ phiếu**.
- Kho **không bán thẳng** cho khách: hàng chuyển xuống cửa hàng (KHO01), cửa hàng nhận rồi mới bán. Hàng chưa có hoá đơn mua: phiếu chuyển kho chọn lý do *Chuyển kho không hoá đơn*.
- **Thanh lý CCDC / tài sản**: lập phiếu xuất kho, chọn lý do *Thanh lý CCDC / tài sản* (Nợ 8111 / Có TK kho theo giá vốn).
- Xuất có giá (bán nội bộ): mũi tên ▾ → *Xuất kho có giá (BH06)*.
- Mũi tên ▾: Xuất chuyển kho (KHO01), Trả hàng nhà cung cấp, Thiếu kiểm kê (KHO02).
