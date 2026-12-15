# Mục đích mua và Xuất dùng từ phiếu nhập

Mọi chứng từ mua dùng **một form mua hàng** (có thẻ Hoá đơn để so sánh). **Mục đích mua** chọn **một lần ở đầu phiếu**, không chọn từng dòng. Mục đích gợi ý tài khoản ngầm định (ACC41):

| Nhóm mục đích | Phân kho | Hạch toán |
|---|---|---|
| Mua nhập kho (hàng hoá, NVL, CCDC nhập kho) | Bắt buộc, theo dõi tồn | Nợ TK kho / Có 331 |
| Mua không qua kho (CCDC dùng ngay, TSCĐ, chờ phân bổ) | Không cần | Nợ TK của mục đích (242, 211…) / Có 331 |
| Mua dịch vụ, chi phí | Không cần | Nợ TK của mục đích (641, 642…) / Có 331 |

TK Nợ gợi ý theo mục đích; kế toán **sửa trực tiếp từng dòng** ở thẻ **Hạch toán**. Phiếu không qua kho vẫn lọc theo chi nhánh ở danh sách chứng từ.

Mua nhập kho rồi dùng ngay thì lập **phiếu xuất kho** từ chính phiếu nhập. Phiếu nhập là **chứng từ cha** trên sổ chứng từ.

## Cách làm

1. Mở phiếu nhập mua (mục đích nhập kho) đã ghi sổ.
2. Bấm **Xuất dùng**, cạnh ô Mục đích mua.
3. Chọn **mục đích xuất**. TK Nợ theo mục đích, ví dụ:

   | Mục đích xuất | TK Nợ |
   |---|---|
   | Xuất dùng làm CCDC | 242 |
   | Chuyển hàng thành TSCĐ | 211 |
   | Dùng cho bộ phận quản lý | 642 |

4. Sửa SL xuất từng dòng. SL bằng 0 thì bỏ dòng đó.
5. Bấm **Ghi phiếu xuất kho**.

## Lưu ý

- Dòng hàng lấy từ sổ kho của phiếu nhập, đúng ĐVT gốc, phân kho và lô.
- Giá trị xuất là giá vốn bình quân, tính khi chạy giá vốn cuối kỳ.
- Muốn thêm hoặc sửa mục đích: vào **Tài khoản ngầm định (ACC41) → Kho → Xuất kho khác**.
