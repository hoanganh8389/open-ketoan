# 44. Kiến trúc Document – Item – Sổ kho: phiếu nhập / xuất kho chuẩn

<!-- [2026-12-07 Nguyễn Văn Thủy] rà soát + chốt kiến trúc kho một nguồn dữ liệu (đóng góp) -->

**Nguyên tắc:** nghiệp vụ có nhiều lối đi, dữ liệu gốc chỉ một nơi.

| Thành phần | Nơi quản lý | Ghi chú |
|---|---|---|
| Chứng từ, hành trình, trạng thái | `business_documents` + `document_links` (HT18) | mọi phân hệ đổ vào bằng trigger |
| Hàng **thực nhập / thực xuất** | `inventory_movements` (sổ kho) | một cơ chế duy nhất: cửa ghi sổ của lõi trải dòng từ chứng từ đang hiệu lực |
| Lô, hạn dùng của từng lần vào / ra | `inventory_lot_moves` + `item_lots` | phân lô tự động (hạn sớm trước), trả hàng về đúng lô |
| Giá mua, chiết khấu, thuế, công nợ | chứng từ cha (mua, bán…) | dữ liệu thương mại, không phải số thực nhập |
| Giá trị, hạch toán | `ledger_entries` / `ledger_lines` | |
| Nguyên giá, khấu hao | sổ tài sản (`assets`, `asset_events`) | |

## 1. Rà soát hiện trạng (07/12/2026)

| Nội dung | Hiện trạng | Việc làm |
|---|---|---|
| Cơ chế ghi biến động tồn | **Đã có, dùng chung**: `inventory_movements` ghi từ chứng từ hiệu lực (mua, trả NCC, bán, trả lại, chuyển kho hai đầu, điều chỉnh). Sửa = xoá dòng cũ rồi ghi theo phiên bản mới; huỷ = gỡ dòng; khoá `doc_key` nên gửi lại không ghi trùng | giữ nguyên |
| Item thực nhập / xuất là chứng từ riêng | **Thiếu**: chứng từ mua (`inventory.receipt`) vừa là chứng từ mua vừa là "phiếu nhập"; HT18 không có phiếu nhập / xuất kho riêng | **0214**: phiếu nhập kho `kho.nhap:<docKey>` (`stock.receipt`) / phiếu xuất kho `kho.xuat:<docKey>` (`stock.issue`) tự sinh theo dòng sổ kho, nối `source` → chứng từ cha, `ledger` → bút toán. Không bảng dòng thứ hai |
| Liên kết cấp Item | Dòng sổ kho mang `event_id + line_no`; dòng phiếu lưu tham chiếu `lineNo + lineKey` dòng chứng từ cha + `movementId` | dùng sẵn, không nhân bản |
| Truy vết hàng xuyên kho | **Có dữ liệu** (lô đi theo chuyển kho, bán, trả) nhưng chưa có lối xem | `GET /api/v1/kho/truy-vet`: một dòng → các lô → mọi lần lô vào / ra mọi đơn vị. Lô không số: báo "không xác định được nguồn", **không gán nguồn giả định** |
| Màn Nhập kho / Xuất kho | **Thiếu**: nút Nhập kho mở Mua hàng; Xuất kho mở BH06 | **KHO08 / KHO09** một màn hai hướng: mọi phiếu (lập ở Kho + sinh từ phân hệ khác), xem dòng / lô / nguồn / hành trình / truy vết |
| Nhập kho độc lập có lý do | **Thiếu** | Phiếu nhập kho khác: lý do = danh mục **Mục đích nhập xuất** (`stock_purposes`, tài khoản khai ở Quy tắc hạch toán, không fix cứng); chống trùng bằng khoá form |
| Xuất kho độc lập có lý do | **Có**: BH06 (module xuat-dieu-chinh) | KHO09 lập phiếu xuất khác → mở BH06 (một khung, khác lý do) |
| Chuyển kho hai đầu | **Có** (KHO01): xuất trước, bên nhận xác nhận số thực nhận, nhận thiếu nhập đủ + phiếu chuyển trả nháp đúng lô (NT-KHO-014), biên bản chênh lệch, từ chối nhận, điều chỉnh | mỗi đầu nay là phiếu xuất / phiếu nhập riêng trong HT18 |
| Kiểm kê | **Có** (KHO02): chênh lệch → chứng từ điều chỉnh `mixed` | sinh phiếu nhập (thừa) / phiếu xuất (thiếu) ở HT18. **Còn thiếu**: biên bản kiểm kê chưa vào HT18 nên phiếu chưa có cha → việc tiếp |
| Bán hàng POS (cầu nối) | Chứng từ bán từ website không có đầu phiếu ở HT18 | phiếu xuất kho nối `ledger` về bút toán; cha nối khi module bán đưa phiếu vào HT18 |
| Ghi tăng tài sản từ chứng từ mua | Thẻ lập được nhưng không có phiếu ghi tăng ở HT18 | đã sửa (asset_events increase theo chứng từ nguồn) |

## 2. Trạng thái tách bạch

- **Trạng thái chứng từ** ở HT18 (`status`): nháp / chờ duyệt / hoàn tất / huỷ.
- **Trạng thái hạch toán** là trạng thái sự việc kế toán (`accounting_events.status`), giữ ở `status_raw` của phiếu kho.
- **Trạng thái thực hiện nhập / xuất** suy từ có hay không dòng sổ kho (phiếu kho chỉ tồn tại khi đã có hàng vào / ra).
- Trạng thái hoá đơn và trạng thái tài sản giữ ở phân hệ của chúng.

## 3. Chống trùng

1. Dòng sổ kho theo `event_id` (một `doc_key`): ghi lại là thay, không cộng.
2. Phiếu kho định danh theo `doc_key` (`kho.nhap:<doc_key>`): sinh lại là cập nhật, `document_versions` chỉ thêm khi nội dung đổi.
3. Phiếu nhập kho lập ở Kho mang khoá của form (`kho:nk:<key>`): bấm Ghi hai lần / gọi lại API thì trả phiếu đã ghi.
4. Liên kết `document_links` duy nhất theo (from, to, role).

## 4. Việc tiếp

<!-- [2026-12-07 Nguyễn Văn Thủy] VD — cập nhật tiến độ nhập trước / xuất trước / KHO10 (đóng góp) -->
**Đã làm (07/12/2026, local + dev):**
- **Nhập trước, mua sau**: lý do NHAP-CHO-MUA (đối ứng 33888, bắt NCC); chứng từ mua *Lấy từ → Phiếu nhập kho đã nhập trước* (`stockReceiptKey`). Duyệt: ghi lại phiếu nhập cùng ngày, cùng lô, giá thực (chia theo SL); chứng từ mua chỉ ghi Nợ 33888 + 133 / Có 331. Không ghi kho lần hai; SL lệch chặn; một phiếu nhập một chứng từ mua; bỏ duyệt trả giá tạm tính; phiếu đã có chứng từ mua không huỷ được (test `phieu-kho`).
- **KHO09 lập phiếu xuất khác tại Kho** (`POST /api/v1/kho/phieu-xuat`, số XK<yy><số>): phân kho từng dòng, chặn xuất quá tồn theo mã + phân kho, giá vốn khi tính giá vốn cuối kỳ.
- **Chuyển kho không hoá đơn**: phiếu chuyển kho KHO01 lý do KHONG-HD (hàng nhập trước chưa hoá đơn xuống cửa hàng); đầu nhận ghi *Nhận kho không hoá đơn*. Hạch toán như chuyển kho thường. Bỏ hẳn "xuất trước, lập bán sau" (0219 tắt XUAT-CHO-BAN): người dùng chốt 07/12 — Kho không bán thẳng, chỉ cửa hàng nhận hàng rồi mới bán.
- **KHO10 Chờ nhập / chờ xuất**: đơn mua chưa nhận đủ, nhập chờ chứng từ mua, chuyển kho không hoá đơn (còn chờ hoá đơn), đơn bán chưa giao đủ.
- Dòng phiếu kho hiện chi nhánh + phân kho, item_id ở chú thích; sổ chứng từ (0217) ghi chi nhánh trên từng dòng.

**Còn:**
- Biên bản kiểm kê vào HT18 (`inventory.count`) để phiếu chênh lệch có cha.
- Đổi tên loại chứng từ cha `inventory.receipt` → `purchase.receipt` (migration + test).
- Thu hồi CCDC về kho (tài liệu 40 B5 hiện chỉ đổi người giữ, không phiếu nhập) — chờ câu hỏi 8.

## 5. Cần kế toán xác nhận (không tự áp)

1. **Lý do nhập khác** và TK đối ứng: nhập lại hàng đã xuất dùng (Có 6x / 242?), nhập hàng thu hồi, nhập hàng biếu tặng (Có 711?), nhập từ nguồn khác. Hiện chỉ có NQUA (711), THUA-TN (7118); danh mục mở để kế toán tự khai.
2. Nhập kho khác **không có đơn giá**: để 0 cho tính giá vốn định giá theo bình quân, hay bắt buộc nhập giá?
3. Chuyển kho giữa **hai pháp nhân / đơn vị hạch toán khác nhau**: có coi là bán – mua nội bộ (hoá đơn, 136/336) hay chỉ xuất – nhập chuyển kho (hàng đang đi đường)?
4. Hàng **hư hỏng trong vận chuyển**: phần chênh trên TK hàng đang chuyển xử lý vào đâu (1381 chờ xử lý, 632, cá nhân bồi thường)?
5. Phiếu nhập / xuất kho có dùng **số riêng** (NK…, XK…) khác số chứng từ mua / bán không? Hiện phiếu sinh từ chứng từ cha dùng chung số của chứng từ cha; phiếu lập ở Kho dùng NK<yy><số>.
6. **Nhập mua chưa có chứng từ** (hàng về trước): đối ứng tạm **33888** (phải trả khác, theo dõi NCC) đến khi có hoá đơn — đúng ý kế toán chưa? Cuối tháng còn số dư 33888 = hàng đã nhập chưa có hoá đơn.
7. ~~Xuất bán chưa có chứng từ: 13888 hay 157?~~ **Không áp dụng** (07/12/2026): Kho không bán thẳng — hàng chuyển xuống cửa hàng (chuyển kho không hoá đơn nếu chưa có hoá đơn), cửa hàng nhận rồi mới bán.
8. **Thu hồi CCDC về kho** (đã xuất dùng, còn giá trị chưa phân bổ trên 242): nhập lại kho theo giá trị còn lại (Nợ 153 / Có 242) hay chỉ theo dõi người giữ, không nhập kho?
9. ~~Thanh lý CCDC / TSCĐ có cần phiếu xuất kho?~~ **Kế toán chốt 07/12/2026: CÓ** — lập phiếu xuất kho KHO09, chọn lý do **Thanh lý CCDC / tài sản** (THANH-LY, Nợ 8111; 0218). Đã làm.
