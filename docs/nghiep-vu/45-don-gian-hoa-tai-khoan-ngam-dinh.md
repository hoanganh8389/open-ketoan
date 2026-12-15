<!-- [2026-12-07 Nguyễn Văn Thủy] HT — kế toán thống nhất 07/12/2026: kho chỉ để hàng, ACC41 một nơi gợi ý, kế toán thấy và chọn Nợ / Có trên phiếu (đóng góp) -->
# 45. Đơn giản hoá tài khoản ngầm định

## Chốt (07/12/2026)

| Thành phần | Chỉ phụ trách |
|---|---|
| Mặt hàng | Hàng gì — **không khai tài khoản** |
| Loại hàng (DM20) | Tính chất gì — mục đích mua / xuất chỉ là **gợi ý**, không khoá |
| Kho / phân kho | Hàng nằm ở đâu — **không quyết định tài khoản** |
| Lý do / mục đích | Tại sao phát sinh |
| ACC41 | Gợi ý hạch toán — **nơi duy nhất** khai tài khoản ngầm định |
| Chứng từ (Document – Item) | Thực tế phát sinh gì, Nợ / Có thực tế — kế toán **thấy và chọn được** |
| HT18 | Nguồn gốc, hành trình chứng từ |

## Đã làm

1. **Lõi:** loại kho không còn quyết định TK kho. Mọi luật (mua, bán, kho, chuyển kho, giá vốn tháng) lấy TK kho của Quy tắc hạch toán.
   - Dữ liệu thật hôm 07/12: 864 phân kho chỉ có loại KHH / KKM, cả hai đều 1561, nên sổ không lệch.
   - Hàng giữ hộ vẫn theo loại kho "không sở hữu": không ghi tiền.
2. **Phiếu nhập / xuất kho (KHO08 / KHO09)** có ô **TK đối ứng**. Để trống thì theo mục đích. Kế toán chọn thì ghi sổ và tính giá vốn tháng theo TK đã chọn (`extra.counterAccount`).
3. **Dòng phiếu kho hiện cột TK Nợ / TK Có.** Đổi lý do, mã hàng hoặc TK đối ứng thì tính lại ngay.
   - API: `POST /api/v1/posting/goi-y-tai-khoan`, không lưu gì.
4. **Mua nhập kho:** mục đích đòi nhóm TK kho khác TK kho của ACC41 (ví dụ CCDC nhập kho 153) thì bị **chặn rõ** (`purpose_stock_account`). Không để sổ ghi 156 rồi lệch giá vốn khi xuất.
5. **Chuyển kho không chọn lý do.**
   - Hàng còn chờ hoá đơn mua thì phần mềm tự ghi "Chuyển / Nhận kho không hoá đơn".
   - KHO10 tự theo dõi theo chứng từ thực tế.

6. **ACC41 (chốt giao diện 07/12):** nhóm theo nghiệp vụ, mở / thu gọn; màn Gọn chỉ Nghiệp vụ · TK Nợ · TK Có · Trạng thái (Đang dùng / Chưa thiết lập / Chờ xác nhận / Ngừng dùng) · Sửa.
   - Một hộp Thêm / Xem / Sửa: Tên cột · Lọc tài khoản · TK ngầm định. Lọc TK chỉ ở hộp.
   - Chuyển kho ghi rõ Kho gửi / Kho nhận; chuyển tiền ghi rõ Nơi chuyển tiền / Nơi nhận tiền.
   - TK tiền hiện "Theo HTTT", hộp xem liệt kê từng hình thức → TK.
   - Bỏ dòng "Hàng nhập kho" trùng bản chất với từng mục đích mua nhập kho; "Công cụ dụng cụ xuất dùng" (MUA-CCDC) đổi tên "Mua CCDC sử dụng ngay" (migration 0220, chỉ đổi tên).
   - Thẻ **CCDC, TSCĐ** đọc và sửa thẳng nhóm / loại tài sản ACC37: TSCĐ có TK nguyên giá + TK khấu hao (214); CCDC, chi phí chờ phân bổ có TK chờ phân bổ (242). Không cấu hình trùng.
7. **Phiếu mua — tab Hạch toán từng dòng:** mỗi mã hàng một cặp Nợ / Có tiền hàng và một cặp thuế; cộng các dòng = bảng tổng hợp.

## Không làm

- Không khai TK ở mặt hàng, nhóm hàng, loại hàng. Lý do: thêm nguồn cấu hình thứ hai thì lại phải trả lời "ưu tiên bên nào".
- Không tạo thêm loại kho, loại hàng hay mục đích chỉ vì khác tài khoản.
- Không đổi dữ liệu cũ: mã hàng coi như chưa khai.

## Chờ kế toán chốt

- **CCDC / vật tư nhập kho (153 / 152)** cùng lúc với hàng hoá 156. Cùng một lý do xuất dùng, TK Có có thể là 1561, 1532 hay 1531 tuỳ tính chất. Hướng đề xuất: ACC41 gợi ý TK kho theo **tính chất mặt hàng**, và TK kho khi xuất bám **nguồn tồn**.
- **Chiết khấu, thưởng, hỗ trợ NCC:** tách chiết khấu thương mại / thanh toán / thưởng doanh số / hỗ trợ trưng bày, marketing. Hàng còn tồn hay đã bán thì hạch toán khác nhau, không mặc định ghi giảm kho.
