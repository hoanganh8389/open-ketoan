# NT-KHO-009 · Giao diện khung chung cho các màn Nghiệp vụ kho
<!-- [2026-12-08 kiennt] NGHIEM-THU — tạo phiếu; người dùng chốt 08/12/2026, làm xong chuyển Chờ nghiệm thu. -->

| | |
|---|---|
| Phân hệ | Kho |
| Màn hình | KHO08 Phiếu nhập kho · KHO09 Phiếu xuất kho · KHO01 Phiếu chuyển kho · KHO02 Kiểm kê kho |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 08/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
Các màn Nghiệp vụ kho nhìn và thao tác giống các màn mua hàng đã làm lại (NT-MH-039 … NT-MH-048): cùng thanh nút, cùng bảng, cùng hộp thoại.
Người dùng không phải học lại cách thao tác ở từng màn. Chỉ đổi giao diện; nghiệp vụ, API và số liệu giữ nguyên.

Phạm vi: chỉ 4 màn ở nhóm *Nghiệp vụ kho*. Báo cáo kho (ACC83, ACC82, KHO05–07, KHO10…), danh mục dùng chung và phân hệ bán hàng **không** đổi trong phiếu này.

## 2. Khai báo trước
- Bộ component chung `apps/web/src/components/khung/` (BangDong, ThanhDanhSach, ChipTrangThai, HopThoaiChung, DauPhieu, HopXacNhan, LocCot, LocGon…) đưa lên nhánh này từ nhánh giao diện mua hàng.
- `DataGrid` thêm kiểu `gon` (mặc định tắt: màn khác không đổi).
- Không mang theo thay đổi vỏ app (thanh chức năng, dock, theme chung) và các màn mua hàng.

## 3. Các bước thao tác (thay đổi theo từng màn)

**Danh sách (cả 4 màn)**
1. Bỏ dòng mô tả dưới tên màn và khung lọc bên trái. Thay bằng một hàng `ThanhDanhSach`:
   - trái: Chi nhánh (ô cây), Kỳ (một lịch từ–đến), chip Trạng thái có số đếm;
   - phải: nút chính · Làm mới · Xuất Excel · Bộ lọc · Thiết lập cột · Hướng dẫn. Nút chỉ biểu tượng, tên hiện khi rê chuột.
2. Bỏ ô "Tìm" chung; tìm theo từng cột ở bảng (phễu + ô tìm mọi cột).
3. Bảng DataGrid kiểu `gon`: chân "Tổng số", dòng Cộng, cột Chức năng (Xem / Sửa ▾), dòng 30px, chỉ bảng cuộn dọc.
4. Tên cột theo chuẩn: Ngày hạch toán, Số chứng từ, Chi nhánh…; tiêu đề dài xuống 2 dòng; số màu đen.

**KHO08 / KHO09**
5. Chi tiết phiếu (đang hiện bên dưới danh sách) chuyển sang hộp `HopThoaiChung` toàn màn, chế độ xem.
   Các phần xếp dọc ▼ Thông tin phiếu · ▼ Hàng hoá (n) · ▼ Hành trình; nút Huỷ phiếu / Lập chứng từ mua ở thanh nút của hộp.
6. Form lập phiếu nhập / xuất khác: dùng `HopThoaiChung` + `DauPhieu`; bảng dòng dùng `BangDong`, ô số dùng `NumInput`.
7. Huỷ phiếu: nhập lý do bằng `hoiNhap`.

**KHO01 Chuyển kho**
8. Phiếu chuyển kho và Nhận hàng: `HopThoaiChung` toàn màn; bảng dòng `BangDong`.
9. Bỏ toàn bộ `window.confirm / prompt / alert` → `hoiXacNhan` / `hoiNhap` / `thongBao`.

**KHO02 Kiểm kê**
10. Biên bản kiểm kê: `HopThoaiChung` toàn màn; các thẻ Biên bản / Xác minh / Quyết định thành các phần ▼ xếp dọc; bảng dòng `BangDong`.
11. Bỏ `window.confirm` → `hoiXacNhan`.

**Mở rộng 08/12/2026 — báo cáo kho dùng bảng chung (người dùng yêu cầu)**
12. KHO10 Chờ nhập / chờ xuất: 4 thẻ kiểu xem (TheDanhSach) + ThanhDanhSach (Chi nhánh dạng cây); mỗi thẻ một DataGrid gọn; mở chứng từ / Lập chứng từ mua ở cột Chức năng.
13. ACC95 Hành trình mặt hàng: 6 bảng tự dựng → BangDong (thẻ đang dùng, lịch sử, dòng thời gian, giá vốn tháng, phiếu góp vào giá vốn, bút toán).
14. KHO05 Tồn theo lô: bảng thẻ lô và bảng lô theo phiếu → BangDong.
15. ACC83, ACC82 / KHO06, HH01, KHO07 đã dùng DataGrid + khung tham số báo cáo chung (FilterLayout) — giữ nguyên.

**Bổ sung 08/12/2026 — lập và xem phiếu nhập / xuất cùng một mẫu (người dùng yêu cầu)**
16. KHO08 / KHO09: hộp lập phiếu và hộp xem phiếu là MỘT form (hộp toàn màn, cùng ô đầu phiếu, cùng bảng dòng). Xem = ô khoá, dòng đọc từ sổ kho;
    thêm cột Chức năng (Truy vết lô / Chứng từ mặt hàng), phần Hành trình chứng từ, nút Huỷ phiếu / Lập chứng từ mua. Phiếu kho không có sửa (sai thì huỷ, lập lại).
17. Đầu phiếu có thêm Số chứng từ (lập: "Tự cấp khi ghi"), Trạng thái (lập: "Mới"), Chứng từ nguồn (lập: "Lập ở Kho").
    Phiếu sinh từ chứng từ khác (không có mục đích nhập xuất): Lý do hiện dạng chữ, ẩn TK đối ứng và cột TK Nợ / Có.
18. Nhà cung cấp / khách hàng hiện kèm ô Tên (chỉ đọc, tự điền theo mã) ở cả lập và xem.

19. Chứng từ nguồn bấm được (danh sách KHO08 / KHO09 và trong phiếu): mỗi chứng từ cha là liên kết mở hộp xem chứng từ của Sổ chứng từ (HT18); bấm dòng ở Hành trình chứng từ cũng mở hộp này.

20. Bấm chứng từ nguồn / dòng Hành trình mở THẲNG form gốc: chứng từ mua → MH11 (`?mo=<id>`), phiếu chuyển kho → KHO01, biên bản kiểm kê → KHO02, phiếu nhập / xuất kho → KHO08 / KHO09 (`?mo=<mã chứng từ>`). KHO01 / KHO02 thêm mở phiếu theo `?mo=`. Loại chưa có màn mở theo đường dẫn → hộp xem của Sổ chứng từ.

21. [09/12] Form KHO08 / KHO09: thân hộp nền trắng không viền, không còn vùng xám trống (cùng kiểu KHO01 / KHO02); bảng dòng có đầu mục "Hàng hoá (n)".
    Bảng nhập liệu co theo bề rộng hộp (ô nhập / ô chọn Phân kho không đẩy bảng tràn; Hạn dùng, TK Nợ / Có luôn thấy ở khổ 1170px); tiêu đề cột không xuống dòng.
    Dòng Cộng và số dòng chỉ tính dòng đã có mã hàng (dòng trống chưa nhập không cộng số lượng).

## 4. Số liệu đầu vào
Dùng dữ liệu sẵn có ở CSDL local; không thêm dữ liệu.

## 5. Kết quả mong đợi

**Trên màn hình:**

| Mục | Mong đợi |
|---|---|
| Thanh nút 4 màn | Một hàng, cùng thứ tự với MH11; không ô tìm chung |
| Bảng danh sách | Lọc / tìm theo cột, chân "Tổng số", dòng Cộng không tính phiếu đã huỷ |
| Xem / lập / sửa phiếu | Hộp toàn màn; phiếu nhập / xuất: lập và xem cùng một mẫu. Tiêu đề chỉ loại phiếu + số phiếu |
| Hộp hỏi | Không còn hộp confirm / prompt / alert của trình duyệt |
| Màn hẹp ~1170×640 | Không vỡ hàng, trang không có thanh cuộn thứ hai |
| Màn mua hàng, bán hàng, báo cáo | Không đổi |

**Bút toán:** không đổi (chỉ sửa giao diện).

## 6. Kết quả chạy
08/12/2026, nhánh `feat/giao-dien-kho` (từ origin/dev):

| Lệnh | Kết quả |
|---|---|
| `npx tsc -p apps/web/tsconfig.json --noEmit` | Đạt |
| `bash scripts/kiem-chuan.sh` | Đạt |
| `node tests/conformance/selfcheck.mjs` | 65 đạt · 8 không đạt — bằng đúng origin/dev trước khi sửa (nợ cũ, không mục mới) |
| Chạy thử trên trình duyệt | Chưa — cần người nghiệm thu mở 4 màn |

Ghi chú khi làm:
- KHO01: thao tác theo phiếu (Nhận hàng, Bỏ nhận, Từ chối, Huỷ phiếu, In) chuyển vào menu ▾ cột Chức năng; bỏ bảng chi tiết dưới danh sách và lối tắt HH01 (mở phiếu để xem dòng).
- KHO01 / KHO02: lọc chi nhánh, trạng thái làm ở trình duyệt trên danh sách của kỳ; bỏ ô tìm chung (tìm theo cột).
- KHO08 / KHO09: form lập thêm nút ✕ xoá dòng.
- CSS bảng gọn / bảng dòng để trong `components/khung/khung.css` (không đổi theme chung).
