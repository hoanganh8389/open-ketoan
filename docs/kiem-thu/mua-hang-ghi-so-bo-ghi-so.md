# Kịch bản kiểm thử — Chứng từ mua: Ghi sổ / Bỏ ghi sổ, tồn âm, hoá đơn thay thế / điều chỉnh

<!-- [2026-12-12 Nguyễn Văn Thủy] kịch bản cho tester theo luồng mới (đóng góp) -->

Dữ liệu: nạp bộ 25 tình huống (`scripts/mua-hang/nap-25-truong-hop.mjs`). Mỗi bước ghi **Đạt / Không đạt** + ảnh màn hình khi không đạt.

## A. Nháp → Ghi sổ → Bỏ ghi sổ → Sửa → Ghi sổ lại

| # | Thao tác | Mong đợi |
|---|---|---|
| A1 | MH11 → Thêm phiếu nhập mua, điền đủ, bấm **Ghi** | Phiếu *Nháp*, ô vẫn sửa được. Nút: Ghi · Ghi và đóng · Ghi sổ · Huỷ phiếu. **Không có** Gửi duyệt, Duyệt ngoại lệ, Rà soát, Lập điều chỉnh |
| A2 | Bấm **Ghi sổ** | Trạng thái *Đã ghi sổ*; tab Hạch toán có bút toán; tồn kho tăng; phiếu ở chế độ xem |
| A3 | Bấm **Bỏ ghi sổ** → xác nhận | Phiếu về *Nháp*, ô **khoá**; bút toán đảo (số âm) ở ACC14; tồn kho trừ lại; đầu phiếu có nhãn *Đã bỏ ghi sổ 1 lần* |
| A4 | Thử gõ vào ô số lượng | Không gõ được; nhắc bấm **Sửa** |
| A5 | Bấm **Sửa**, đổi số lượng + ngày hạch toán, **Ghi sổ** | Bút toán + kho theo **ngày hạch toán mới**, số mới; cùng số chứng từ kế toán |
| A6 | Tab **Lịch sử** | Bảng *Các lần bỏ ghi sổ*: lý do, người, giờ, số tiền bản trước |
| A7 | Phiếu nhập có phiếu trả tiền / trả lại đã ghi sổ → Bỏ ghi sổ | Báo *Phiếu … đang dựa trên phiếu này — Bỏ ghi sổ (hoặc huỷ) các phiếu đó trước* |
| A8 | Bill Z (quà không hoá đơn, số đuôi Z): Bỏ ghi sổ → Sửa → Ghi sổ | Như A3–A5; sổ Có 711 đảo rồi ghi lại đúng |
| A9 | Phiếu nháp sau bỏ ghi sổ → **Huỷ phiếu** | *Đã huỷ*, sổ và kho không còn gì |

## B. Cảnh báo — chỉ báo, kế toán quyết

| # | Thao tác | Mong đợi |
|---|---|---|
| B1 | Phiếu vượt hạn mức công nợ NCC → Ghi sổ | Trợ lý báo vượt (đỏ), **vẫn ghi sổ được** |
| B2 | Phiếu nhập lệch SL với hoá đơn → Ghi sổ | Báo lệch, vẫn ghi sổ được |
| B3 | Phiếu nhập ngoài đơn có lý do → Ghi sổ | Nhãn vàng, ghi sổ được |

## C. Tồn kho âm

| # | Thao tác | Mong đợi |
|---|---|---|
| C1 | Mở phiếu, xem cột **Tồn kho** trên dòng | Hiện *tồn hiện tại → tồn sau ghi*; đổi số lượng thì số sau thay đổi theo |
| C2 | Bỏ ghi sổ một phiếu nhập mà hàng đã bán hết (tồn sẽ âm) rồi giảm số lượng, Ghi sổ | Bảng đỏ *hàng âm kho* (mã, kho, trước, phiếu, sau, thấp nhất, ngày); nút *Vẫn ghi sổ* / *Quay lại sửa* |
| C3 | Chọn **Quay lại sửa** | Không ghi sổ, phiếu vẫn nháp |
| C4 | Chọn **Vẫn ghi sổ** | Ghi sổ, tồn âm đúng như bảng báo |

## D. Danh sách MH11

| # | Thao tác | Mong đợi |
|---|---|---|
| D1 | Sửa một phiếu ngày hạch toán tháng trước, rồi xem MH11 kỳ tháng này | Phiếu vẫn hiện, cột trạng thái có nhãn *Sửa dd/mm* |

## E. Hoá đơn thay thế / điều chỉnh (MH22, MH40)

| # | Thao tác | Mong đợi |
|---|---|---|
| E1 | Có hoá đơn gốc đã vào phiếu nhập đã ghi sổ; nhập XML hoá đơn **thay thế** | MH22 hiện băng vàng *1 hoá đơn thay thế / điều chỉnh chưa xử lý*, nhãn tím **Thay thế** |
| E2 | Bấm hoá đơn trên băng | Hộp: hoá đơn gốc (số, ngày, tiền, phiếu nhập + trạng thái) và hoá đơn mới; bảng **Gợi ý thay đổi** (mặt hàng lệch SL / giá / thuế) |
| E3 | Bấm **Xử lý và mở phiếu** | Mở phiếu nhập: đã *Nháp* (bỏ ghi sổ), tab Hoá đơn có hoá đơn mới nhãn tím *Thay thế*, ghi chú *Thay thế cho HĐ …*; ngày hạch toán **giữ ngày cũ**; ngày hoá đơn = ngày hoá đơn mới; dòng hàng **chưa** tự đổi |
| E4 | Bấm Sửa, sửa dòng theo gợi ý, Ghi sổ | Ghi sổ theo số mới; MH40 dòng này *Đã xử lý* |
| E5 | Lặp E1–E4 với hoá đơn **điều chỉnh** | Nhãn cam *Điều chỉnh*; phiếu giữ hoá đơn gốc và thêm hoá đơn điều chỉnh (cột *Điều chỉnh cho HĐ*) |
| E6 | Mở **MH40** | Lọc theo trạng thái (Chưa xử lý / Đã xử lý / HĐ gốc chưa lập phiếu / Không thấy HĐ gốc), bấm dòng mở hộp xử lý |
| E7 | Bàn làm việc Mua hàng | Việc *Hoá đơn thay thế / điều chỉnh chưa đưa vào phiếu nhập* (đếm đúng); hoá đơn đã xử lý không còn trong *Hoá đơn NCC chưa có phiếu nhập* |
| E8 | Nhật ký (MH10) | Có dòng *bỏ ghi sổ* và *thay hoá đơn* với người, giờ |

## F. Chạy tự động

```
cd apps/api
DATABASE_URL=postgres://ketoan:ketoan@localhost:5434/ketoan_test npx vitest run test/mua-hang-25-tinh-huong.test.ts test/bo-ghi-so-mua-hang.test.ts test/hoa-don-thay-the-xu-ly.test.ts test/mua-hang-dieu-chinh.test.ts
```
Khối *Luồng mới: Bỏ ghi sổ → Ghi sổ lại* bỏ ghi sổ rồi ghi lại từng phiếu của 25 tình huống (cả bill Z), kiểm sổ cái theo tài khoản và tồn kho theo mã / kho không đổi.
