# NT-KHO-014 · Chuyển kho nhận thiếu: tự lập phiếu chuyển trả nháp về bên chuyển
<!-- [2026-12-10 kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng 10/12/2026; chốt qua câu trả lời 10/12: bên nhận nhập đủ rồi xuất trả; phiếu trả lập ở trạng thái Nháp. -->

| | |
|---|---|
| Phân hệ | Kho |
| Màn hình | KHO01 Chuyển kho (`/kho/chuyen-kho`) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 10/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
Phiếu chuyển kho A → B, B nhận ít hơn số xuất. Trước đây phần lệch nằm lại trên tài khoản hàng đang chuyển (1579 / 13681), không vào kho nào, phải xử lý tay.
Từ nay phần lệch trả về A bằng một **phiếu chuyển kho ngược B → A**:
- phiếu trả lập tự động ở trạng thái nháp;
- đúng mã, số lượng lệch, **số lô và hạn dùng** của hàng đã xuất;
- tài khoản hàng đang chuyển không còn treo số dư.

## 2. Khai báo trước
- Cách ghi sổ (người dùng chọn 10/12/2026): **B nhập đủ số xuất**, rồi phiếu trả B → A xuất lại phần lệch.
  - Phiếu gốc: đầu nhận ghi đủ số xuất, vào đúng các lô bên xuất đã xuất.
  - Phiếu trả: một phiếu chuyển kho thường, chi nhánh và phân kho đảo chiều (xuất = kho nhập của phiếu gốc, nhập = kho xuất của phiếu gốc).
- Phiếu trả lập **Nháp**: chưa trừ tồn B, chưa vào sổ. Người dùng mở ra xem / sửa rồi **Duyệt xuất**. Thủ kho A **Nhận hàng** như mọi phiếu chuyển kho.
- Lô của phần lệch:
  - dòng phiếu gốc có số lô thì trả đúng lô đó;
  - dòng không ghi lô thì lấy theo các lô đầu xuất đã xuất, **lô xuất sau cùng trả trước**;
  - một dòng lệch nhiều lô thì tách nhiều dòng, mỗi dòng một lô kèm hạn dùng.
- Migration mới `0228`: cột `stock_transfer_docs.return_of_id` (phiếu trả → phiếu gốc). Không đụng migration cũ, không đụng Kernel.

## 3. Các bước thao tác
1. Thủ kho B mở phiếu A → B đã xuất, bấm **Nhận hàng**, nhập số nhận ít hơn số xuất ở dòng lệch rồi xác nhận.
2. Phần mềm:
   - ghi đầu nhận của phiếu gốc theo **đủ số xuất**;
   - lập phiếu chuyển kho **nháp** B → A gồm các dòng lệch (mã, số lượng lệch, lô, hạn dùng), diễn giải "Trả phần nhận thiếu của phiếu <số gốc>";
   - báo số phiếu trả.
3. Phiếu gốc:
   - cột **Số lượng nhận** hiện số B giữ lại (số xuất − số đang trả, không tính phiếu trả đã huỷ);
   - có nút **Mở phiếu trả <số>**;
   - Lịch sử ghi lần nhận thiếu.
4. Phiếu trả hiện dòng "Trả phần nhận thiếu của phiếu <số gốc>", có nút mở phiếu gốc.
5. Sửa số nhận sau đó (biên bản chênh lệch):
   - nhận ít hơn nữa → lập thêm phiếu trả nháp cho phần lệch thêm;
   - nhận nhiều hơn số đang giữ → chặn, báo huỷ phiếu trả nháp trước.
6. Bỏ xác nhận nhận hoặc huỷ phiếu gốc:
   - phiếu trả còn nháp thì tự huỷ theo;
   - phiếu trả đã duyệt xuất thì chặn, báo xử lý phiếu trả trước.
7. Điều chỉnh phiếu gốc khi còn phiếu trả (chưa huỷ): chặn, báo huỷ phiếu trả trước. Nếu không chặn, phiếu trả sẽ lệch với số đã điều chỉnh.

## 4. Kết quả mong đợi
- Ví dụ: xuất 8 lon (lô L1 hạn 2027-03-01: 5, lô L2 hạn 2027-06-01: 3), B nhận 7.
  - Đầu nhận phiếu gốc nhập 8 vào B (L1 5, L2 3).
  - Phiếu trả nháp B → A: 1 lon, lô L2, hạn 2027-06-01.
  - Số lượng nhận của phiếu gốc hiện 7.
- Phiếu trả nháp: tồn B chưa đổi (vẫn 8).
- Duyệt xuất phiếu trả rồi A nhận: tồn B 7, tồn A trả lại 1 đúng lô L2; tài khoản hàng đang chuyển về 0.
- Nhận đủ thì không lập phiếu trả nào.

## 5. Kết quả chạy
- `npm run typecheck` → 0 lỗi. `bash scripts/kiem-chuan.sh` → ĐẠT.
- `selfcheck` → bằng nhánh dev (8 không đạt, 22 nợ cũ). Riêng SC-SIG-1 ghi migration `0228` chưa có dấu duyệt của người chỉ đạo: chờ Johnny Chu đóng dấu.
- Test máy chủ:
  - `nt-kho-014-tra-phan-nhan-thieu` 3/3 (mới):
    - lệch 2 lô: trả L2 3 + L1 1, đúng hạn dùng;
    - duyệt xuất và nhận phiếu trả: tồn lô hai bên đúng;
    - nhận lại thiếu thêm: lập thêm phiếu trả lấy phần lô còn lại;
    - bỏ nhận khi phiếu trả đã xuất: bị chặn.
  - `phieu-chuyen-kho` 9/9. Sửa ca nhận thiếu theo luồng mới; điều chỉnh khi còn phiếu trả bị chặn; danh sách tách phiếu trả.
  - Đạt: `chuyen-kho-so-chung-tu`, `quyen-thu-kho`, `costing`, `lo-hang`, `ck-dong`, `golden-chuyen-kho-doi-ma`, `phan-kho`, `inventory`, `nt-bh-056`, `db-migration-k3` (tổng 93/93).
- Thử tay trên bản sao dữ liệu (ketoan_test_gv12), API + web dev:
  - CK2600007 (07000 → 07001) 3 lon, Ghi và duyệt xuất;
  - Nhận hàng: thực nhận 2. Hộp nhận hiện câu báo nhận thiếu;
  - phiếu gốc: "Số lượng nhập" 2, dòng báo phiếu trả "CK2600008 · Nháp";
  - mở CK2600008: 07001-KHH → 07000-KHH, 1 lon, Nháp, tồn bên trả 3 (đã nhập đủ), diễn giải "Trả phần nhận thiếu của phiếu CK2600007", có nút Mở phiếu gốc.

<!-- [2026-12-12 11:45 AM kiennt] NT-KHO-014 — kiểm thử lại trên màn hình 12/12 (đóng góp) -->
## Kiểm thử lại 12/12/2026
- Phiếu 4 dòng (có lô 112, hạn 30/12/2026, số lẻ 12,5): nhận 20 / 15 / 10,25 / 10 → phiếu trả nháp 5 (hạn 30/12/2026) + 2,25; duyệt xuất, nhận đủ ở bên chuyển; sổ kho, lô khớp; KHO12 thẻ Lệch điều chuyển hiện phiếu trả kèm trạng thái.
- Sửa giao diện hộp Nhận hàng: dải báo không còn chèn thêm khi gõ (trước đẩy bảng xuống, bấm nhầm dòng); nhận thừa báo đỏ; số thiếu dạng 9,75.
