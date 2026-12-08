# 49 — Lập chứng từ mua từ hoá đơn đầu vào theo video mẫu (09/12/2026)

<!-- [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — phân tích video mẫu xử lý hoá đơn đầu vào + việc đã làm / còn lại (đóng góp) -->

Nguồn: video quay màn hình kế toán xử lý hoá đơn đầu vào (~21 phút, không tiếng), 160 khung cảnh cắt theo thay đổi màn hình.
Yêu cầu: luồng hạch toán giống mẫu; tài khoản nằm ngay trên lưới hàng; ít bước.

## 1. Luồng trong video

1. **Danh sách hoá đơn đầu vào** (Mua hàng › Xử lý hoá đơn đầu vào): mỗi dòng một hoá đơn (trạng thái kiểm tra, mẫu số, ngày, số, NCC, MST,
   tiền hàng, thuế, tổng), cột **Chức năng** = nút `Lập chứng từ mua hàng ▾` (chưa lập) hoặc `Xem ▾` (đã lập). Dưới lưới: khung Chi tiết dòng hàng.
   Đầu lưới có liên kết **Tuỳ chọn lập chứng từ**.
2. Bấm số hoá đơn → **Chi tiết hoá đơn đầu vào**: trái là bản hoá đơn (mẫu người bán / mẫu mặc định), phải là kết quả kiểm tra (người mua,
   người bán, hàng hoá, thanh toán, chữ ký, thuế suất). Chân: Đóng · Tải xuống · `Lập chứng từ mua hàng ▾`.
3. Bấm Lập → mở **Chứng từ mua hàng** (Mua hàng trong nước nhập kho), điền sẵn:
   - đầu: Chưa thanh toán / Thanh toán ngay (Tiền mặt…), Nhận kèm hoá đơn; thẻ Phiếu nhập · Hoá đơn;
   - NCC, địa chỉ, **Diễn giải "Mua hàng của <NCC> theo hoá đơn số <số>"**, ngày hạch toán / chứng từ, số phiếu nhập, Tham chiếu = số hoá đơn;
   - Điều khoản thanh toán · Số ngày được nợ · Hạn thanh toán;
   - lưới **Hàng tiền**: Mã hàng · Tên hàng · Kho · **TK kho** · **TK công nợ** · ĐVT · SL · Đơn giá · Thành tiền · % thuế GTGT · Tiền thuế GTGT ·
     **TK thuế GTGT**; công tắc "Hiển thị tài khoản" ở chân; tổng: tiền hàng, thuế, tổng thanh toán, chi phí mua hàng, giá trị nhập kho.
   - Kế toán chỉ soát rồi bấm **Cất** (Cất và Đóng). Có cảnh báo khi chứng từ làm thay đổi giá xuất của phiếu xuất sau ngày đó.
4. Hoá đơn dịch vụ (giấy in, quảng cáo, bảo hiểm…) → **Chứng từ mua dịch vụ** (lưới Mã dịch vụ · Tên · TK chi phí · TK công nợ · Đối tượng…,
   thẻ Hạch toán / Thuế). Giấy in dùng nhiều kỳ → TK 242, sau đó khai **Chi phí trả trước** (số kỳ phân bổ, TK chờ phân bổ 242) và
   **Tập hợp chứng từ** (chọn chứng từ mua vừa lập) → bảng phân bổ hằng tháng.
5. Lặp lại cho từng hoá đơn; hoá đơn đã lập chuyển nút thành `Xem ▾`.

## 2. Đối chiếu với ERP và việc đã làm (09/12)

| Mẫu | ERP | Trạng thái |
|---|---|---|
| TK kho / TK công nợ / TK thuế GTGT là cột của lưới, sửa trên dòng | 3 cột TK luôn hiện (không ẩn được) trên phiếu mua / trả hàng; gợi ý theo ACC41, sửa từng dòng; ghi sổ theo TK đã chọn (lõi: `extra.lineAccounts`, phiếu kế toán: `taxAccount`) | Xong |
| Không qua kho: TK chi phí | Cột "TK chi phí" khi mục đích không qua kho / dịch vụ (gợi ý TK của mục đích) | Xong |
| TK trên dòng | Để thả (chốt 09/12): chọn mọi TK chi tiết đang dùng, không khoá nhóm, không chặn duyệt; sai kế toán chịu, phân quyền sửa tính sau | Xong |
| Thẻ Hạch toán | Giữ lại để đối chiếu (chỉ xem); sửa TK ở lưới | Xong |
| Tuỳ chọn lập chứng từ: tên hàng theo hoá đơn / danh mục | Đã có; luồng MH22 nay dùng đúng lựa chọn (trước gõ cứng "danh mục") | Xong |
| Cộng gộp mặt hàng: tổng tiền hàng / từng dòng | Chỉ gộp dòng giống hệt (mã, tên trên HĐ, ĐVT, đơn giá, thuế suất); khác ĐVT vẫn tách | Xong |
| Hạch toán thuế GTGT theo hoá đơn / theo danh mục | Thêm lựa chọn, mặc định theo hoá đơn | Xong |
| Phương thức thanh toán, mặc định Chưa thanh toán | Trả lại vào hộp; Thanh toán ngay → phiếu mua có Phiếu chi / UNC con | Xong |
| Hỏi lại mỗi khi lập chứng từ | Bật thì hiện hộp trước khi mở chứng từ | Xong |
| Nút `Lập chứng từ mua hàng ▾` | MH22: "Lập chứng từ mua hàng" / "Lập chứng từ mua dịch vụ" (hoá đơn dịch vụ tự gợi ý); menu: mua hàng · mua dịch vụ · CCDC, TSCĐ, chi phí trả trước · nhận hoá đơn · đánh dấu. Không lập phiếu chi / UNC ở đây | Xong |
| Tiêu đề "Chứng từ mua dịch vụ" | Phiếu mua mục đích dịch vụ hiện tiêu đề "Chứng từ mua dịch vụ" | Xong |
| Dòng chưa có mã: + tạo nhanh | Ô "Ghép mã…" trên dòng có nút + tạo mã mới (điền sẵn tên, ĐVT của NCC) | Có sẵn |
| Chi phí trả trước / CCDC sau mua | Khai thẻ ngay trên dòng (tài liệu 48), chặn duyệt khi thiếu | Có sẵn |
| Diễn giải "Mua hàng của <NCC> theo hoá đơn số <số>" | Ô Diễn giải (trước là Ghi chú) tự điền theo mẫu ở Tuỳ chọn lập chứng từ; dịch vụ: "Mua dịch vụ của …" | Xong |
| Trả lại hàng mua | Cột TK sửa được như phiếu mua (Nợ TK công nợ / Có TK kho, Có TK thuế theo dòng) | Xong |
| Chứng từ mua dịch vụ (lưới dịch vụ) | Thêm cột TK công nợ, TK thuế GTGT; TK chi phí chọn từ danh mục, bỏ chặn đầu số | Xong |
| Thanh toán ngay | Phiếu chi trừ nợ theo đúng TK của khoản công nợ (mọi 331…), khớp TK công nợ chọn trên dòng | Kiểm, đúng sẵn |

## 3. Rà ACC41 và sổ chứng từ

- ACC41 đã theo nghiệp vụ, mỗi mục một cặp TK Nợ / TK Có (Mua nhập kho, không qua kho, dịch vụ, quà NCC, trả ngay, trả hàng, chiết khấu) —
  giữ, chỉ sửa nút thêm trùng tên.
- Sổ chứng từ (business_documents): phiếu mua (nhập, trả / đổi, chi phí, hoá đơn, trả tiền, ứng trước, đơn đặt), kho, quỹ, tài sản, kế toán,
  hợp đồng đều đăng ký trước khi ghi sổ.

## 3b. CCDC / TSCĐ luôn định danh duy nhất (chốt 09/12)

<!-- [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — mỗi cái một thẻ, không tự sinh mã hàng (đóng góp) -->

- Mua N cái CCDC / TSCĐ cùng tên → **N thẻ, N mã**, mỗi thẻ số lượng 1. Số lượng lẻ, hay khai một thẻ số lượng N → chặn duyệt.
- Khai từ dòng phiếu mua: hộp thẻ đầy đủ, phần đầu là **bảng N dòng** (mã · tên · nguyên giá) điền sẵn — mã liên tiếp theo tiền tố CC / TS / TT,
  tên theo dòng mua, nguyên giá chia đều (phần lẻ dồn dòng cuối); sửa được từng dòng. Bỏ ô số lượng và ô tích "Mỗi chiếc một thẻ".
- Thẻ **không tự sinh mã hàng** ở danh mục; item_id không bắt buộc. Định danh là `seri_item_id` (tài liệu 48); sau này hàng hoá cần theo dõi
  từng chiếc dùng chung cách này.
- Danh sách CCDC / TSCĐ có nút **Gom theo tên**: mỗi tên một nhóm, bấm tên mở / thu các thẻ.

## 4. Việc còn lại (treo, làm sau khi người dùng test xong — chốt 09/12)

1. Chi phí trả trước: nút **Tập hợp chứng từ** — chọn chứng từ mua đã ghi Nợ 242 để lập thẻ / bảng phân bổ (như cuối video).
2. **Cảnh báo giá xuất**: duyệt phiếu mua có ngày trước các phiếu xuất đã ghi → báo phải tính lại giá xuất kho (hộp Cảnh báo trong video).
3. **Lập hàng loạt** nhiều hoá đơn một lúc (tuỳ chọn "Mỗi hoá đơn 1 chứng từ / Gộp") — kiểm luồng chọn nhiều hoá đơn ở MH22.
4. Phân quyền ai được sửa TK trên chứng từ — người dùng làm sau.
5. Dev: dựng lại khi máy chủ kết nối được; chạy lệnh xoá dữ liệu tài sản cũ trên dev.

Phiếu nhập / xuất kho khác đã có cột TK đối ứng (07/12); chuyển kho không cần.
