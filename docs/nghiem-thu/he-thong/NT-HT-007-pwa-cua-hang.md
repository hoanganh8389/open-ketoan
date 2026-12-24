# NT-HT-007 · App cửa hàng trên điện thoại (PWA): đăng nhập + 5 màn
<!-- [2026-12-24 09:40 AM kiennt] NGHIEM-THU — tạo phiếu: giao diện điện thoại /m cho cửa hàng (xem tồn, nhập mua, điều chuyển, giá bán, CTKM), dùng chung API và quyền với bản máy tính (đóng góp) -->

| | |
|---|---|
| Phân hệ | Hệ thống (khung giao diện điện thoại) · màn của Kho, Mua hàng, Danh mục, Bán hàng (POS) |
| Màn hình | Mới: /m (đăng nhập, chọn chi nhánh, trang chủ) và 5 màn điện thoại. Lấy theo: ACC83 / ACC83N / KHO05 (xem tồn), MH11 (nhập mua), KHO01 / KHO04 (điều chuyển), DM14 (giá bán), BH18 (CTKM) |
| Bộ phận yêu cầu | Vận hành cửa hàng: nhân viên cửa hàng, thủ kho, quản lý cửa hàng |
| Ngày tạo | 24/12/2026 |
| Trạng thái | Đã chốt 24/12/2026 — GĐ1 xong (#2572), GĐ2 xong (#2578) — vào dev, mã chưa lên main; đang làm GĐ3 (gộp GĐ3–7) <!-- [2026-12-24 10:24 AM kiennt] NT-HT-007 — GĐ1 vào dev (đóng góp) --> <!-- [2026-12-24 10:05 AM kiennt] NT-HT-007 — bộ phận yêu cầu chốt phiếu (đóng góp) --> |
| Trụ cột / tiêu chí | không |
| Thiết kế | Canvas "PWA kho – mua – giá: 5 màn trên điện thoại": 19 bảng vẽ (đăng nhập, chọn chi nhánh, trang chủ, 5 màn, thông tin phiếu nhập mua, CTKM 4 bước × 8 loại) |

## 0. Quyết định chỗ đặt
- PWA là **giao diện điện thoại của chính web kế toán**: cùng repo, cùng bản triển khai, cùng đăng nhập, cùng API. Không phải plugin ngoài tầng T4 (dòng T4 ở HUONG-DAN §1 dành cho phần mềm có vòng đời riêng gọi API qua hợp đồng có phiên bản).
- Người giữ kiến trúc và người đang giữ chỗ các tệp khung đã đồng ý trước khi mở phiếu (kiennt xin, 24/12/2026).
- Không thêm API, không đổi CSDL, không có bút toán mới. Màn điện thoại gọi đúng API của màn máy tính tương ứng; máy chủ vẫn kiểm quyền và chi nhánh từng lệnh.
- Ranh giới phân hệ (R-BOUND-1): khung /m và các màn điện thoại đặt ở web lõi apps/web/src/features/di-dong (ADR-0024: không thêm chức năng mới vào phan-he), gọi API / hàm khách của màn máy tính; không phân hệ nào import phân hệ khác. <!-- [2026-12-24 11:02 AM kiennt] NT-HT-007 — chỗ đặt màn điện thoại theo GĐ2 (đóng góp) -->

## 1. Mục đích quản trị
Nhân viên cửa hàng làm 5 việc hằng ngày ngay trên điện thoại, không cần máy tính: tra tồn (kể cả hàng đang chuyển đến), nhập hàng mua theo mã vạch, nhận hàng điều chuyển, sửa giá bán, lập CTKM. Bản máy tính co lại trên màn 390px hiện không dùng được (bảng tràn ngang, nút nhỏ hơn 44px, ô ngày bị cắt, không quét mã bằng camera).

## 2. Khai báo trước
- Người dùng có vai trò tại chi nhánh (HT12) — quyền nào thì thấy ô màn đó trên trang chủ /m.
- Chi nhánh 07001 Shop Hà Nội 1 (kho 07001-KHH), chi nhánh CN01; mặt hàng 110011001 VNM Sữa bầu Optimum Mama Gold (Lon), 110011002 VNM Dielac Mama Gold hương Vani (Lon); NCC Công ty TNHH Tân Bảo Minh; bảng giá BG Bắc Giang.
- Trang chạy HTTPS (điều kiện để cài app và chạy service worker).

## 3. Phạm vi theo giai đoạn
| GĐ | Nội dung | Tệp chính |
|---|---|---|
| 1 | Khung /m: manifest + biểu tượng, service worker (chỉ lưu đệm vỏ giao diện, **không** lưu số liệu kế toán), đăng nhập (dùng lại đăng nhập hiện có), chọn chi nhánh làm việc, trang chủ 5 ô theo quyền, thanh dưới + nút Quét, nút "Cài ứng dụng" / hướng dẫn iPhone, "Màn này dùng trên máy tính" | `apps/web/src/features/di-dong/**`, `apps/web/src/App.tsx`, `apps/web/index.html`, `apps/web/public/m/**` |
| 2 | Xem tồn: ô gõ / dán mã hàng (quét camera sau khi mở camera ở nginx; tra theo mã vạch cần API mới — chưa có, ngoài GĐ2), tồn tại chi nhánh làm việc, đầu tháng, nhập chuyển, đang chuyển đến, lô gần hết hạn, tồn nơi khác, cùng nhóm tại shop; chỉ gọi API sẵn có | `apps/web/src/features/di-dong/**` <!-- [2026-12-24 10:31 AM kiennt] NT-HT-007 — GĐ2 đặt màn ở features/di-dong thay vì phân hệ kho: ADR-0024 không thêm chức năng mới vào phan-he; số liệu vẫn lấy từ API kho / báo cáo như ACC83 (đóng góp) --> |
| 3 (gộp 3–7) | Nhập mua: thông tin phiếu, quét / gõ mã thêm dòng, Ghi nháp, Ghi sổ (có quyền duyệt) hoặc Gửi duyệt · Điều chuyển: nhận hàng (đủ / thiếu + ghi chú), đề nghị · Giá bán: sửa giá theo bảng giá · CTKM 4 bước × 8 loại, Gửi duyệt · quét mã bằng camera (tra theo mã hàng; mã vạch khác mã hàng báo không thấy, gõ tay) · điện thoại mở bản máy tính tự chuyển /m, có lối "Xem bản máy tính" | `apps/web/src/features/di-dong/**`, `apps/web/src/App.tsx`, `apps/web/public/m/**`, `docker/nginx.conf` (camera=(self)) <!-- [2026-12-24 11:02 AM kiennt] NT-HT-007 — người dùng chọn gộp GĐ3–7 thành một giai đoạn; camera + tra theo mã hàng, chưa làm API tra mã vạch (đóng góp) --> |

Mỗi giai đoạn một dòng giữ chỗ + một PR code vào `dev`. GĐ3 (gộp 3–7) là giai đoạn cuối.

## 4. Các bước thao tác và số liệu
| # | Màn | Thao tác | Phải thấy |
|---|---|---|---|
| 1 | /m đăng nhập | mã đơn vị otchuong, email, mật khẩu | vào màn chọn chi nhánh; sai mật khẩu báo như bản máy tính |
| 2 | Chọn chi nhánh | chọn 07001 | chỉ liệt kê chi nhánh được gán; trang chủ ghi 07001 Shop Hà Nội 1 |
| 3 | Trang chủ | — | chỉ các ô có quyền; không có quyền sửa giá thì không có ô Giá bán |
| 4 | Xem tồn | quét / gõ 110011001 | tồn tại chi nhánh đang làm, tồn chi nhánh khác, "Đang chuyển đến" — cùng số với ACC83 / ACC83N cùng ngày |
| 5 | Nhập mua | NCC Tân Bảo Minh, quét 2 mã, Ghi nháp | phiếu nháp hiện ở MH11 với đúng NCC, kho, dòng, số lượng, đơn giá |
| 6 | Nhập mua | Ghi sổ (có quyền duyệt) | phiếu đã duyệt ở MH11; bút toán và tồn như ghi sổ từ MH11 |
| 7 | Điều chuyển | phiếu chờ nhận vào 07001, nhận thiếu 1 dòng + ghi chú | trạng thái "Nhận thiếu", tồn tăng đúng số thực nhận — như hộp Nhận hàng KHO01 |
| 8 | Giá bán | BG Bắc Giang, 110011001 → giá mới | DM14 thấy giá mới ngay; máy bán chi nhánh dùng bảng giá này áp giá mới |
| 9 | CTKM | Mua X tặng Y, 4 bước, Gửi duyệt | BH18 thấy chương trình "chờ duyệt" đủ các ô đã nhập |

## 5. Kết quả mong đợi
**Trên chứng từ / màn hình:** mọi phiếu, giá, chương trình lập từ điện thoại giống hệt lập ở màn máy tính tương ứng (cùng API, cùng kiểm tra, cùng lời báo lỗi).

**Bút toán:** không có bút toán mới. Ghi sổ phiếu nhập mua và nhận chuyển kho sinh đúng bút toán như làm ở MH11 / KHO01.

**Báo cáo phải thấy:** ACC83 / ACC83N sau bước 6–7 khớp số trên màn Xem tồn điện thoại.

## 6. Trường hợp lệch chuẩn
| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Người không có quyền giá bán gọi thẳng API sửa giá từ /m | máy chủ chặn như bản máy tính (ẩn ô chỉ để gọn, không thay kiểm quyền) |
| 2 | Chọn chi nhánh không được gán | không có trong danh sách; gọi API với chi nhánh đó bị chặn |
| 3 | Mất mạng khi đang lập phiếu | báo mất mạng, không mất dữ liệu đang nhập trên màn; không hiện số tồn / giá cũ từ bộ đệm |
| 4 | Nhận thiếu mà để trống ghi chú | chặn, báo ô ghi chú (như KHO01) |
| 5 | Không có quyền Ghi sổ phiếu mua | nút thành Gửi duyệt |
| 6 | Mở trên điện thoại một đường dẫn màn khác (vd báo cáo) | "Màn này dùng trên máy tính" |
| 7 | Đăng xuất trên /m | xoá phiên như bản máy tính; service worker không giữ dữ liệu người dùng |
| 8 | Số âm, để trống số lượng / giá | chặn như màn máy tính |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | |
| Bản code (commit) | |
| Test tự động | |
| Tiêu chí lên mức | không đổi mức — giao diện, không đổi nghiệp vụ |

<!-- [2026-12-24 10:24 AM kiennt] NT-HT-007 — kết quả chạy GĐ1 (đóng góp) -->
**GĐ1** — chạy 24/12/2026 trên máy (CSDL ketoan_otchuong), mã `bf4840f3` (#2572 vào dev). Test tự động: apps/web/src/features/di-dong/nt-ht-007-khung.test.ts 14/14, nt-ht-007-cai-app.test.ts 7/7 (tệp ở dev, chưa lên main).

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Bước 1 | /m đăng nhập vào màn chọn chi nhánh | màn đăng nhập riêng, dùng lại đăng nhập hiện có | 0 | |
| Bước 2 | chỉ chi nhánh được gán | danh sách lọc theo chi nhánh được gán, đang hoạt động | 0 | |
| Bước 3 | chỉ ô có quyền | 5 ô hiện theo quyền màn × nút, cùng mã quyền bản máy tính (test) | 0 | |
| Lệch 6 | đường dẫn màn khác → "Màn này dùng trên máy tính" | đúng, có nút mở bản máy tính | 0 | |
| Lệch 7 | service worker không giữ dữ liệu người dùng | chỉ lưu vỏ giao diện phạm vi /m/, bỏ qua /api/ (test + xem bộ đệm trình duyệt) | 0 | |
| Cài app | hướng dẫn đưa biểu tượng ra màn hình chính | menu tài khoản → "Cài app điện thoại" (QR + đường dẫn + nút chép); /m/cai-dat hướng dẫn theo máy: iPhone 3 bước, Android nút cài, trong Zalo / Messenger báo mở bằng trình duyệt | thêm | người dùng yêu cầu thêm 24/12 |
| Thanh dưới + nút Quét | có ở GĐ1 | **chưa làm** | thiếu | chuyển sang GĐ2 / GĐ3: quét cần camera, nginx đang chặn (`Permissions-Policy camera=()`), phải đổi `camera=(self)` trước |
| Bước 4–9, lệch 1–5, 8 | | chưa chạy | — | thuộc GĐ2–6 |

<!-- [2026-12-24 10:53 AM kiennt] NT-HT-007 — kết quả chạy GĐ2 (đóng góp) -->
**GĐ2 · Xem tồn** — chạy 24/12/2026 trên máy (CSDL ketoan_otchuong), mã 7d77b4eb (#2578 vào dev). Test tự động: apps/web/src/features/di-dong/nt-ht-007-xem-ton.test.ts 10/10 (tệp ở dev, chưa lên main).

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Bước 4 — tồn tại chi nhánh | 110011001 @ 07001 cùng số ACC83 | 36 (đầu tháng 12, nhập chuyển +24) = stock-movement cách ACC83 gọi | 0 | |
| Bước 4 — tồn chi nhánh khác | cùng số ACC83N | CN01 121, HL-HH 96, 07002 6, 07000 5 = stock-movement từ = đến = hôm nay (cách ACC83N gọi) | 0 | |
| Bước 4 — đang chuyển đến | phiếu chuyển kho chờ nhận | 110011003 @ 07002: 20 · 1 phiếu = CK2600001 (07000 → 07002, chưa nhận) | 0 | |
| Bước 4 — gõ mã | gõ 110011001 | gõ / dán mã; sai mã thì gợi ý mã gần giống | 0 | |
| Bước 4 — quét mã | quét | **chưa làm** | thiếu | quét camera chờ nginx mở camera; tìm theo mã vạch chưa có API (ngoài phạm vi "không đổi API") |
| Lô gần hết hạn | lô còn hàng hạn gần nhất | lấy từ gợi ý lô của chi nhánh | — | số lô lấy từ sổ lô, có thể lệch nhẹ tổng ACC83 |
| Xin điều chuyển về shop (bản vẽ) | | chưa làm | — | thuộc GĐ4 |

Lưu ý: cài ra màn hình chính chỉ được khi chạy https (bản thật ketoan.otchuong.com); máy local http mở được /m nhưng không cài.

## 8. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 24/12/2026 | Tạo phiếu |
| 24/12/2026 | Chốt phiếu, bắt đầu GĐ1 |
| 24/12/2026 | GĐ1 vào dev (#2572); thêm "Cài app điện thoại" ở menu tài khoản + trang /m/cai-dat; thanh dưới + nút Quét chuyển sang GĐ2 / GĐ3 |
| 24/12/2026 | GĐ2 Xem tồn vào dev (#2578): /m/xem-ton chỉ gọi API sẵn có; quét camera và tìm mã vạch để sau |
