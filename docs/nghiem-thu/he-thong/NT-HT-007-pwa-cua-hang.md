# NT-HT-007 · App cửa hàng trên điện thoại (PWA): đăng nhập + 5 màn
<!-- [2026-12-24 09:40 AM kiennt] NGHIEM-THU — tạo phiếu: giao diện điện thoại /m cho cửa hàng (xem tồn, nhập mua, điều chuyển, giá bán, CTKM), dùng chung API và quyền với bản máy tính (đóng góp) -->

| | |
|---|---|
| Phân hệ | Hệ thống (khung giao diện điện thoại) · màn của Kho, Mua hàng, Danh mục, Bán hàng (POS) |
| Màn hình | Mới: /m (đăng nhập, chọn chi nhánh, trang chủ) và 5 màn điện thoại. Lấy theo: ACC83 / ACC83N / KHO05 (xem tồn), MH11 (nhập mua), KHO01 / KHO04 (điều chuyển), DM14 (giá bán), BH18 (CTKM) |
| Bộ phận yêu cầu | Vận hành cửa hàng: nhân viên cửa hàng, thủ kho, quản lý cửa hàng |
| Ngày tạo | 24/12/2026 |
| Trạng thái | Chờ nghiệm thu — GĐ1 (#2572), GĐ2 (#2578), GĐ3 gộp GĐ3–7 (#2593), sửa nút Gửi duyệt CTKM (#2598), bổ sung trang chủ (#2607), danh sách và chi tiết phiếu (#2617), hướng dẫn cài trên iPhone (#2625), theo bản vẽ mới (#2654), sát bản vẽ đợt 1 Điều chuyển (#2990), đợt 2 Nhập mua và hỏi trước khi thoát (#2991) đều vào dev, mã chưa lên main <!-- [2026-12-31 08:50 AM kiennt] NT-HT-007 — hai đợt sát bản vẽ vào dev (đóng góp) --> <!-- [2026-12-24 05:29 PM kiennt] NT-HT-007 — sửa theo bản vẽ mới vào dev (đóng góp) --> <!-- [2026-12-24 03:48 PM kiennt] NT-HT-007 — hướng dẫn cài trên iPhone vào dev (đóng góp) --> <!-- [2026-12-24 03:13 PM kiennt] NT-HT-007 — danh sách và chi tiết phiếu vào dev (đóng góp) --> <!-- [2026-12-24 02:19 PM kiennt] NT-HT-007 — bổ sung trang chủ vào dev (đóng góp) --> <!-- [2026-12-24 12:02 PM kiennt] NT-HT-007 — GĐ3 vào dev, hết giai đoạn (đóng góp) --> <!-- [2026-12-24 10:24 AM kiennt] NT-HT-007 — GĐ1 vào dev (đóng góp) --> <!-- [2026-12-24 10:05 AM kiennt] NT-HT-007 — bộ phận yêu cầu chốt phiếu (đóng góp) --> |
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
| Bổ sung (sau GĐ3) | So lại bản vẽ: trang chủ có "Việc cần làm hôm nay" (phiếu chuyển kho chờ nhận, hàng sắp hết hạn), số chờ nhận trên ô Điều chuyển, thanh dưới Trang chủ · Tồn · Phiếu · Tôi · chọn chi nhánh có "Bạn sẽ dùng được" theo quyền · Xem tồn có nút "Xin điều chuyển về shop" (mở đề nghị điền sẵn) · bỏ các dòng chữ giải thích thừa trên mọi màn /m để rộng chỗ hiện số liệu; chỉ gọi API sẵn có, không đổi API / CSDL <!-- [2026-12-24 02:03 PM kiennt] NT-HT-007 — người dùng chọn làm bổ sung sau khi so app với bản vẽ, yêu cầu bỏ chữ giải thích không cần thiết; nhập mua khung camera sẵn và nhập theo đơn đặt hàng chưa làm (đóng góp) --> | `apps/web/src/features/di-dong/**` |
| Danh sách và chi tiết | Nhập mua mở ra danh sách phiếu trong tháng (lọc Nháp / Chờ duyệt / Đã ghi sổ / Đã huỷ, "+ Phiếu nhập" mở màn nhập), bấm phiếu xem chi tiết, phiếu nháp có "Sửa tiếp" · Điều chuyển: phiếu đã xuất xem chi tiết (xuất / đã nhận / còn chờ, các lần nhận), đề nghị xem chi tiết · CTKM mở ra danh sách chương trình (Đang chạy / Sắp chạy / Nháp / Đã hết), xem chi tiết, nháp "Sửa tiếp" · so lại mọi màn /m đã làm với bản vẽ và sửa cho khớp; chỉ gọi API sẵn có (MH11, KHO01, KHO04, BH18), không đổi API / CSDL <!-- [2026-12-24 02:29 PM kiennt] NT-HT-007 — người dùng duyệt bản vẽ màn 6–8b và yêu cầu làm giao diện đúng bản vẽ 100% (đóng góp) --> | `apps/web/src/features/di-dong/**` |
| Hướng dẫn cài trên iPhone | iPhone không cho trang web có nút cài như Android, phải tự thêm từ menu Chia sẻ → trang /m/cai-dat hướng dẫn từng bước có hình nút cần bấm (nút Chia sẻ, nút ⋯ của Safari iOS 26, "Thêm vào MH chính", "Thêm"), đúng vị trí theo phiên bản iOS và trình duyệt đang mở; không đổi API / CSDL <!-- [2026-12-24 03:33 PM kiennt] NT-HT-007 — người dùng yêu cầu có hướng dẫn chỗ bấm cho máy iPhone (đóng góp) --> | `apps/web/src/features/di-dong/**` và trang hướng dẫn điện thoại |
| Theo bản vẽ mới | Góp ý của Phương trên bản vẽ 24/12: (1) màn chọn người dùng trước đăng nhập (Kế toán, Nhân viên cửa hàng, Kiểm soát nội bộ) — chỉ để ghi nhớ trên máy, quyền vẫn theo tài khoản; (2) trang chủ: bỏ ô tìm, chỉ hiện tên chi nhánh, đổi chi nhánh ngay tại đó, "Chờ bạn xử lý" (phiếu nhập chờ ghi sổ, đã ghi sổ thiếu hoá đơn, phiếu chuyển nhận lệch, CTKM chờ duyệt, lô sắp hết hạn), thanh dưới Trang chủ · Nhập mua · Điều chuyển · Tồn kho · Tôi; (3) Tồn kho mở ra tổng quan giá trị + danh sách lọc Sắp hết hạn / Hết hàng, chạm mở chi tiết; (4) chi tiết tồn: tích nơi khác để lập đề nghị chuyển hàng về, mỗi nơi một đề nghị, cần quyền lập đề nghị ở nơi xuất; (5) CTKM một màn cuộn, bỏ thanh bước và nút Tiếp, cách tính mở màn riêng; (6) ô tìm / quét mã ở các bảng CTKM; (7) phiếu nhập và CTKM chờ duyệt có nút Ghi sổ / Duyệt / Từ chối theo quyền; (8) bỏ tên shop và chữ giải thích lặp ở các màn; chỉ gọi API sẵn có, không đổi API / CSDL <!-- [2026-12-24 04:53 PM kiennt] NT-HT-007 — người dùng yêu cầu sửa theo góp ý của Phương (đóng góp) --> | `apps/web/src/features/di-dong/**` |
| Sát bản vẽ — đợt 1: Điều chuyển | (1) "+ Tạo phiếu" mở màn 3a: Chuyển hàng đi (phiếu chuyển kho KHO01) hoặc Xin hàng về (đề nghị KHO04), thay "+ Đề nghị"; (2) danh sách còn 2 tab Phiếu chuyển · Đề nghị. Tab Phiếu chuyển gồm cả phiếu đi và phiếu đến, đủ trạng thái, 3 tháng gần đây; phiếu chưa nhận xong luôn hiện dù cũ hơn, phiếu chờ mình nhận xếp trên cùng, phiếu nhận thiếu ghi "thiếu n"; (3) phiếu chờ mình nhận mở màn kiểm hàng, phiếu khác mở chi tiết chỉ xem; phiếu nháp duyệt xuất ở máy tính; (4) trang chủ: "Phiếu chuyển nhận lệch" báo cho cả bên gửi. Chỉ gọi API sẵn có, không đổi API / CSDL <!-- [2026-12-30 04:30 PM kiennt] NT-HT-007 — người dùng duyệt kế hoạch sau khi so app với bản vẽ (đóng góp) --> | `apps/web/src/features/di-dong/**` |
| Sát bản vẽ — đợt 2: Nhập mua | (1) phiếu nhập một màn cuộn, bỏ màn con Chứng từ, hoá đơn; (2) nút cuối chỉ Ghi nháp · Gửi duyệt cho mọi người, Ghi sổ nằm ở phiếu chờ duyệt (đổi so với GĐ3 và mục 6 dòng 5); (3) ký hiệu hoá đơn bắt buộc khi không tích Nhận sau; số lô, hạn dùng chỉ bắt buộc với mặt hàng có chính sách "Theo dõi lô / hạn dùng" như bản máy tính; (4) chi tiết phiếu có thuế % từng dòng và giờ lập; (5) thoát phiếu nhập, CTKM, phiếu điều chuyển khi chưa lưu thì hỏi Ghi nháp / Bỏ / Ở lại (đề nghị không có nháp: Bỏ / Ở lại), kể cả vuốt lùi. Chỉ gọi API sẵn có, không đổi API / CSDL <!-- [2026-12-30 04:30 PM kiennt] NT-HT-007 — người dùng chốt: bỏ nút Ghi sổ ở phiếu mới, lô theo chính sách mặt hàng (đóng góp) --> | `apps/web/src/features/di-dong/**` |
| Đếm kiểm kê có chia khu vực | Theo bản vẽ 10–10k. (1) Trang chủ có ô Kiểm kê cho người có quyền đếm (KK03) và dòng "Phiếu kiểm kê cần đếm". (2) /m/kiem-ke: việc giao cho tôi và việc giao chung cho cửa hàng, lần đầu / lần hai. (3) Lần đầu đếm theo khu vực: khu vực có sẵn hoặc gõ tên; một mặt hàng ở nhiều khu vực thì cộng lại; đếm lại chỉ thay số khu vực đó; hai người đếm trùng mặt hàng ở cùng khu vực thì chỉ nhận người gửi trước và báo người sau. (4) Quét mã bằng bộ quét của app, hoặc nhập mã / 6 số cuối. (5) Mất mạng vẫn đếm, số chờ gửi giữ trên máy. (6) Còn mặt hàng chưa đếm thì không nộp được. (7) Lần hai không chia khu vực, bắt buộc ảnh. (8) KK03 trên web giữ nguyên, số đếm từ web không ghi khu vực. Có đổi API và CSDL của module kiem-ke-ksnb (bảng số đếm theo khu vực, migration chỉ thêm); không đổi quyền. Ngoài phần này: mở nhiệm vụ từ đầu khi đang mất mạng, đếm theo lô, ghi hàng không đủ chất lượng, giao người theo khu vực <!-- [2026-12-31 11:28 AM kiennt] NT-HT-007 — người dùng chốt giữ chia khu vực (đóng góp) --> | `apps/web/src/features/di-dong/**`, `modules/kiem-ke-ksnb/**` |
| Kiểm kê theo bản vẽ mới | Thay phần chia khu vực ở dòng trên. (1) Không chia khu vực: bấm Bắt đầu đếm vào thẳng danh sách mặt hàng, tìm hoặc quét ở ô tìm, nhập số, nộp; mỗi mặt hàng một số. (2) Mặt hàng đã đếm thì hỏi cộng thêm hay đếm lại. (3) Nhập số có hai nút Lưu, Lưu và quét tiếp. (4) Mất mạng xem được các mặt hàng chưa gửi. (5) Thẻ Đã kiểm và chi tiết phiếu đã nộp trong 90 ngày, chỉ xem, không có tồn sổ; phiếu chờ đếm lần hai chỉ người đếm lần đầu xem được. (6) Ai đã góp số lần đầu, kể cả bị người khác cộng thêm sau đó, không được đếm lần hai. Thêm hai lệnh đọc của module kiem-ke-ksnb, cùng quyền đếm KK03; không đổi CSDL. Số đã ghi theo khu vực trước đó vẫn giữ và được cộng. Chưa làm: nộp khi còn mặt hàng chưa đếm, đếm theo lô, hàng không đủ chất lượng <!-- [2026-12-31 02:39 PM kiennt] NT-HT-007 — người dùng yêu cầu sửa theo bản vẽ mới (đóng góp) --> | `apps/web/src/features/di-dong/**`, `modules/kiem-ke-ksnb/**` |

Mỗi giai đoạn một dòng giữ chỗ + một PR code vào `dev`. GĐ3 (gộp 3–7) là giai đoạn cuối; phần bổ sung sau GĐ3, phần danh sách / chi tiết, phần hướng dẫn cài trên iPhone và phần theo bản vẽ mới giữ chỗ riêng. Hai đợt sát bản vẽ chung tệp nên giữ một dòng, một nhánh, mỗi đợt một PR. <!-- [2026-12-30 04:30 PM kiennt] NT-HT-007 — hai đợt sát bản vẽ (đóng góp) -->

## 4. Các bước thao tác và số liệu
| # | Màn | Thao tác | Phải thấy |
|---|---|---|---|
| 1 | /m đăng nhập | mã đơn vị otchuong, email, mật khẩu | vào màn chọn chi nhánh; sai mật khẩu báo như bản máy tính |
| 2 | Chọn chi nhánh | chọn 07001 | chỉ liệt kê chi nhánh được gán; trang chủ ghi 07001 Shop Hà Nội 1 |
| 3 | Trang chủ | — | chỉ các ô có quyền; không có quyền sửa giá thì không có ô Giá bán |
| 4 | Xem tồn | quét / gõ 110011001 | tồn tại chi nhánh đang làm, tồn chi nhánh khác, "Đang chuyển đến" — cùng số với ACC83 / ACC83N cùng ngày |
| 5 | Nhập mua | NCC Tân Bảo Minh, quét 2 mã, Ghi nháp | phiếu nháp hiện ở MH11 với đúng NCC, kho, dòng, số lượng, đơn giá |
| 6 | Nhập mua | Gửi duyệt, rồi Ghi sổ ở phiếu chờ duyệt (có quyền duyệt) | phiếu đã duyệt ở MH11; bút toán và tồn như ghi sổ từ MH11 |
| 7 | Điều chuyển | phiếu chờ nhận vào 07001, nhận thiếu 1 dòng + ghi chú | trạng thái "Nhận thiếu", tồn tăng đúng số thực nhận — như hộp Nhận hàng KHO01 |
| 8 | Giá bán | BG Bắc Giang, 110011001 → giá mới | DM14 thấy giá mới ngay; máy bán chi nhánh dùng bảng giá này áp giá mới |
| 9 | CTKM | Mua X tặng Y, 4 bước, Gửi duyệt | BH18 thấy chương trình "chờ duyệt" đủ các ô đã nhập |
| 10 | Kiểm kê lần đầu | nhiệm vụ giao cho cửa hàng, đếm một mặt hàng từ danh sách, quét lại rồi Cộng thêm số mới, đếm hết, Nộp kết quả | số đếm ở KK06 bằng tổng các lần cộng; màn đếm không hiện tồn sổ; phiếu nằm ở thẻ Đã kiểm |
| 11 | Kiểm kê lần hai | người khác đếm mặt hàng lệch, chụp ảnh, nộp | KK06 có số lần hai và ảnh |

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
| 9 | Chuyển hàng đi: số lượng lớn hơn tồn kho xuất | dòng tô đỏ "Vượt tồn n", nút chính thành "Số lượng vượt tồn" và khoá |
| 10 | Chuyển hàng đi, không có quyền duyệt xuất | không có nút Xuất kho, chỉ Ghi nháp; gọi thẳng API xuất bị máy chủ chặn như KHO01 |
| 11 | Xin hàng về: nơi xin không chuyển được về chi nhánh đang làm | báo ngay dưới ô "Xin hàng từ", khoá Gửi đề nghị |
| 12 | Nơi khác lập phiếu nháp chuyển tới chi nhánh đang làm | không hiện ở tab Phiếu chuyển cho tới khi xuất kho |
| 13 | Phiếu nhập không tích Nhận sau, thiếu ký hiệu / số / ngày hoá đơn | khoá Gửi duyệt, nêu lý do; Ghi nháp vẫn được |
| 14 | Hàng theo chính sách theo dõi lô chưa có số lô hoặc hạn dùng | dòng tô màu, khoá Gửi duyệt; hàng khác không đòi |
| 15 | Đang nhập dở mà bấm nút về, vuốt lùi | hỏi Ghi nháp / Bỏ / Ở lại; Ở lại rồi vuốt lần nữa vẫn hỏi; chưa sửa gì thì thoát thẳng |
| 16 | Ghi nháp từ tấm hỏi mà máy chủ báo lỗi | ở lại màn, hiện lỗi, giữ nguyên phần đang nhập |
| 17 | Phiếu nhập đã gửi duyệt, đơn vị bật khâu nhận hàng, kiểm hoá đơn | chưa tới khâu cuối: nút Ghi sổ khoá, ghi rõ đang chờ khâu nào; tới khâu cuối mới bấm được; phiếu vẫn nằm trong lọc Chờ duyệt |
| 18 | Nhập mua, tài khoản thiếu quyền lập, sửa, gửi duyệt hoặc ghi sổ | nút vẫn hiện nhưng khoá, trên màn ghi quyền còn thiếu |
| 19 | Kiểm kê: hai người cùng đếm mới một mặt hàng | nhận người gửi trước; người sau thấy "Có số đếm chưa được ghi" kèm tên hàng và số |
| 20 | Kiểm kê: đếm khi mất mạng rồi tắt app | mở lại có mạng thì số tự gửi, không mất, không ghi hai lần |
| 21 | Kiểm kê: còn mặt hàng chưa đếm mà bấm Nộp kết quả | hiện danh sách còn thiếu, không nộp được |
| 22 | Kiểm kê lần hai chưa chụp ảnh | nút ghi "Chụp ảnh để lưu" và khoá |
| 23 | Kiểm kê: hai người cùng góp số một mặt hàng, mặt hàng lệch nhiều | cả hai không nhận được việc đếm lần hai |
| 24 | Kiểm kê: người chưa đếm lần đầu mở phiếu đang chờ đếm lần hai ở Đã kiểm | không thấy trong danh sách, mở bằng đường dẫn cũng bị từ chối |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 24/12/2026 (cả ba giai đoạn và các phần bổ sung) |
| Bản code (commit) | a76a6715 (#2654 vào dev, gồm GĐ1–3 và các phần bổ sung) |
| Test tự động | 106/106 ở apps/web/src/features/di-dong (tệp ở dev, chưa lên main) |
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

<!-- [2026-12-24 12:02 PM kiennt] NT-HT-007 — kết quả chạy GĐ3 (đóng góp) -->
**GĐ3 (gộp GĐ3–7)** — chạy 24/12/2026 trên máy (CSDL ketoan_otchuong, chi nhánh 07001), mã e1ee6d68 (#2593 vào dev). Test tự động: nt-ht-007-quet-ma 9/9, nt-ht-007-dieu-chuyen 10/10, nt-ht-007-gia-ban 6/6, nt-ht-007-nhap-mua 9/9, nt-ht-007-ctkm 7/7, nt-ht-007-tu-chuyen 3/3 (tệp ở dev, chưa lên main).

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Bước 5 — Nhập mua, Ghi nháp | phiếu nháp đúng NCC, kho, dòng, số lượng, đơn giá | NM26120001Z: NCC 300AA000003, kho 07001-KHH, 2 dòng (quét lại cùng mã cộng 1), đơn giá theo giá NCC quy về giá gồm thuế (10.000 + 5% = 10.500), hoá đơn nhận sau | 0 | thử với NCC có giá trong dữ liệu local thay Tân Bảo Minh; kiểm trong CSDL, chưa mở MH11 xem |
| Bước 6 — Ghi sổ | phiếu đã duyệt, bút toán và tồn như MH11 | trạng thái đã duyệt, tổng 42.600 = tổng trên màn; lô, hạn dùng lưu đúng; lý do nhập ngoài đơn do máy chủ ghi | 0 | cùng lệnh approve của MH11; bút toán / tồn chưa đối chiếu riêng. Phiếu thử đã Huỷ (đảo bút toán) |
| Bước 7 — Nhận thiếu + ghi chú | trạng thái nhận thiếu, tồn tăng đúng số nhận | CK2600001 nhận 18/20: chênh -2, khoá nút đến khi có ghi chú; ghi nhận xong trạng thái "đang nhận" (receiving), ghi chú lưu | 0 | cùng lệnh nhận của KHO01; đã bỏ nhận để trả dữ liệu |
| Bước 8 — Giá bán | DM14 thấy giá mới | BG Bắc Giang, 110011001: 900.000 → 912.000 → 900.000, có lịch sử giá | 0 | cùng lệnh ghi giá DM14 (kèm giá cũ để báo người khác vừa sửa) |
| Bước 9 — CTKM Mua X tặng Y | BH18 thấy chương trình đủ ô | 4 bước, bước còn lỗi khoá Tiếp; lưu nháp TGS_1226_01 đúng khuôn buy_x_get_y@2 (mua 2 tặng 1, đến 31/12, 07001) | 0 | thử bằng Ghi nháp; Gửi duyệt / Duyệt và phát hành cùng lệnh, chỉ thử bằng test (không phát hành thật trên local). Bản thử đã xoá |
| Lệch 4 | nhận thiếu để trống ghi chú bị chặn | chặn, nút ghi báo thiếu ghi chú | 0 | |
| Lệch 5 | không quyền Ghi sổ thì nút Gửi duyệt | nút theo quyền approve / submit của MH11 | — | chưa thử bằng tài khoản ít quyền |
| Lệch 8 | số lượng 0 / âm, giá âm bị chặn | chặn (test) | 0 | đơn giá 0 chỉ cảnh báo, như bản máy tính |
| Thêm — dòng mua chưa có thuế | | chặn, chọn thuế ngay trên dòng | thêm | máy chủ chặn ở bước phân tích (line_no_tax) |
| Quét camera | quét mã trên điện thoại | bộ đọc EAN-13 / EAN-8 / UPC-A / Code 128 tự viết khớp BarcodeDetector của trình duyệt trên 6 mẫu; tra theo mã hàng | — | chưa thử bằng camera điện thoại thật (cần https); nginx đổi camera=(self) |
| Thêm — tự chuyển /m | | điện thoại mở / hoặc /dang-nhap sang /m; iPad, link màn máy tính giữ nguyên; "Bản máy tính" nhớ trên máy | thêm | thử trên Chrome máy tính (không chuyển) + test; điện thoại thật chưa thử |
| Lệch 1–3 | | chưa chạy | — | cần tài khoản ít quyền / ngắt mạng |
| CTKM — ô nâng cao | | hạng thẻ, nhóm hàng, khách bắt buộc, hạch toán thủ công, ưu tiên, trần, ĐVT khác, nhiều combo, chọn kênh cụ thể sửa trên máy tính | thiếu | màn điện thoại ghi rõ |
| Thêm — nút CTKM người có quyền duyệt | ba nút như BH18 | chạy thử trực tiếp sau GĐ3 thấy chỉ có Ghi nháp + Duyệt và phát hành, thiếu Gửi duyệt → sửa: Duyệt và phát hành hàng trên, Ghi nháp · Gửi duyệt hàng dưới; người không có quyền duyệt giữ Ghi nháp · Gửi duyệt | sửa | #2598 vào dev |
| Bổ sung — trang chủ theo bản vẽ | Việc cần làm hôm nay, số chờ nhận, thanh dưới | 07002: chấm số 1 trên ô Điều chuyển + thanh dưới, việc "Nhận hàng CK2600001 từ 07000 · Chưa nhận" mở màn nhận; 07001: "Hàng sắp hết hạn (≤ 30 ngày) · 1 lô" mở danh sách (110011002 còn 6 ngày, tồn 25); thanh dưới Trang chủ · Tồn · Quét · Phiếu · Tôi, màn Tôi | đạt | #2607 vào dev; chỉ API sẵn có (chuyển kho, /api/v1/lots) |
| Bổ sung — Bạn sẽ dùng được | ô được giao / chưa được giao | chọn chi nhánh hiện đủ 5 ô theo quyền ở chi nhánh đang làm | đạt | |
| Bổ sung — Xin điều chuyển về shop | nút ở Xem tồn | chưa làm: đề nghị KHO04 chỉ cho shop đang làm là bên xuất; xin hàng về shop cần API mới | thiếu | phiếu khác nếu cần |
| Bổ sung — bỏ chữ giải thích thừa | | bỏ: ghi chú đăng nhập, mô tả chọn chi nhánh, tên người + đơn vị ở trang chủ (chuyển sang Tôi), mô tả thẻ cài app, gợi ý quét + chú thích ACC83 ở Xem tồn, mô tả đề nghị, mô tả Nhập mua / CTKM, gợi ý loại và chi nhánh ở CTKM, "chạm một dòng để sửa" ở Giá bán; rút gọn mô tả 5 ô, câu áp giá, câu ô nâng cao CTKM | đạt | |

<!-- [2026-12-24 03:13 PM kiennt] NT-HT-007 — kết quả chạy phần danh sách và chi tiết phiếu (đóng góp) -->
**Danh sách và chi tiết phiếu, giao diện theo bản vẽ** — chạy 24/12/2026 trên máy (CSDL ketoan_otchuong), mã b162790f (#2617 vào dev). Test tự động: apps/web/src/features/di-dong 92/92 (tệp ở dev, chưa lên main). Chỉ gọi API sẵn có, không đổi API / CSDL.

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Nhập mua — danh sách, chi tiết | mở ra danh sách, lọc trạng thái, xem chi tiết, nháp sửa tiếp | danh sách phiếu trong tháng, lọc trạng thái, "+ Phiếu nhập"; chi tiết chỉ xem; phiếu nháp có "Sửa tiếp" | 0 | phiếu thử NM26120002Z đã xoá |
| Nhập mua — quét | theo bản vẽ | camera ngay đầu màn lập phiếu, quét liên tục | — | chưa thử bằng camera điện thoại thật (cần https) |
| Điều chuyển — chi tiết | phiếu đã xuất: xuất / đã nhận / còn chờ, các lần nhận; đề nghị xem chi tiết | có cả hai màn; phiếu cũ đã nhận mà không có lần nhận vẫn hiện đủ số đã nhận | 0 | chi tiết đề nghị chưa xem với dữ liệu thật |
| CTKM — danh sách, chi tiết | lọc Đang chạy / Sắp chạy / Nháp / Đã hết, xem chi tiết, nháp sửa tiếp | đúng; chi tiết chỉ xem | 0 | bản thử TGS_1226_01 đã xoá |
| CTKM — ô nâng cao | các ô GĐ3 còn thiếu | thêm hạng thẻ, khách bắt buộc, hạch toán, lọc lô, nhiều combo, nhiều mức giảm | thêm | chưa có nhóm khách hàng, hạn mức / ngân sách (bản vẽ có, chưa làm được với API hiện tại) |
| Giao diện /m theo bản vẽ | mọi màn khớp bản vẽ | so cạnh bản vẽ và sửa trang chủ, xem tồn, nhập mua, điều chuyển, giá bán, CTKM | 0 | chưa xem trên trình duyệt: màn đăng nhập, bảng Giá cố định của CTKM |
| Ô có trong bản vẽ, chưa làm | | "Giữ đăng nhập", nhập mua theo đơn đặt / hợp đồng / thanh toán, Xin điều chuyển về shop | thiếu | cần phiếu khác nếu muốn làm |
| Lỗi tìm thấy — CTKM chọn Chủ nhật | lưu được | điện thoại ghi thứ 0, máy chủ nhận 1–7 → sửa ghi 7 | sửa | có từ GĐ3 |
| Lỗi tìm thấy — mở lại nháp có số lẻ | 2,5% giữ 2,5% | đọc thành 25 → sửa trên điện thoại | sửa | form BH18 trên máy tính có thể cùng lỗi (mới đọc mã, chưa chạy thử), chưa sửa |

<!-- [2026-12-24 03:48 PM kiennt] NT-HT-007 — kết quả chạy phần hướng dẫn cài trên iPhone (đóng góp) -->
**Hướng dẫn cài trên iPhone** — chạy 24/12/2026 trên máy, mã 680f56e5 (#2625 vào dev). Test tự động: nt-ht-007-cai-app 9/9 (tệp ở dev, chưa lên main). Xem trên trình duyệt máy tính khổ điện thoại, giả lập loại máy; **chưa thử trên iPhone và Android thật**.

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Safari iOS 26 trở lên | chỉ đúng chỗ bấm | ⋯ ở góc dưới bên phải → Chia sẻ → Thêm vào MH chính → Thêm; mũi tên ở góc dưới bên phải | — | chờ thử máy thật: vị trí mũi tên, tên nút khớp menu |
| Safari iOS cũ hơn | chỉ đúng chỗ bấm | Chia sẻ ở thanh dưới → Thêm vào MH chính → Thêm; mũi tên ở giữa đáy trang | — | chờ thử máy thật |
| iPad, không rõ phiên bản | không bị kẹt | chỉ cả hai cách tìm nút Chia sẻ, không có mũi tên | 0 | |
| Chrome trên iPhone | mở bằng Safari | nhắc mở bằng Safari, có nút Chép đường dẫn | 0 | |
| Tên nút, hình nút | máy tiếng Anh vẫn hiểu | tên tiếng Việt kèm tiếng Anh, hình nút ở bước 1 và 2 | thêm | người dùng yêu cầu 24/12 |
| Android | như cũ | nút Cài app không đổi; câu hướng dẫn thêm tên tiếng Anh | 0 | chưa bấm lại nút trên máy thật |

<!-- [2026-12-24 05:29 PM kiennt] NT-HT-007 — kết quả chạy phần theo bản vẽ mới (đóng góp) -->
**Theo bản vẽ mới** — chạy 24/12/2026 trên máy, CSDL demo ketoan_otchuong, chi nhánh 07001, mã a76a6715 (#2654 vào dev). Test tự động 106/106 ở apps/web/src/features/di-dong. Xem trên trình duyệt máy tính khổ 390px; **chưa thử trên điện thoại thật và camera**. Phiếu ghi thử đã huỷ / xoá.

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Chọn hồ sơ, Lưu đăng nhập | chọn hồ sơ rồi mới đăng nhập, quyền vẫn theo tài khoản | chọn hồ sơ mở form đăng nhập đúng tên; nhớ / quên email và hết phiên khi đóng app có test tự động | — | chưa đăng nhập thật bằng form mới |
| Trang chủ | đổi chi nhánh tại chỗ, "Chờ bạn xử lý" | danh sách chi nhánh mở ngay ở đầu trang; hiện đúng 1 khuyến mại chờ duyệt, 1 lô sắp hết hạn | thêm | có thêm dòng "Phiếu chuyển chờ nhận" ngoài bản vẽ để không mất việc nhận hàng |
| Tồn kho | tổng quan giá trị, danh sách, lọc | giá trị tồn 126.893.318; 35 mặt hàng, sắp hết hạn 1, hết hàng 0 | — | cùng API với ACC83; lần này chưa mở ACC83 để đối chiếu |
| Chi tiết tồn OCK-008 | đủ đầu kỳ, nhập, xuất, cuối kỳ | 0 + 94 − 0 = 94 Gói, 2.632.000 đ | 0 | |
| Đề nghị chuyển hàng về | mỗi nơi một đề nghị, vượt tồn thì chặn | tích 2 nơi: 07002 gửi được DNDC-07002-2612-0002; OC01 báo không chuyển thẳng tới 07001 được; gõ 100 khi còn 75 thì khoá nút gửi | 0 | cần quyền lập đề nghị ở nơi xuất |
| Phiếu nhập | số ngày nợ ra hạn thanh toán | NM26120003Z nháp, 10.500 đ, 30 ngày từ 24/12/2026 → hạn 25/01/2027 | 0 | 23/01/2027 là thứ Bảy, sang ngày làm việc kế tiếp như bản máy tính |
| Phiếu nhập chờ duyệt | có Ghi sổ / Sửa phiếu theo quyền | đã có nút | — | chưa bấm Ghi sổ trên phiếu chờ duyệt |
| Kiểm nhận hàng | dòng đã kiểm lên đầu, đánh dấu đủ phần còn lại | đúng; còn dòng chưa kiểm thì chưa hiện nút Ghi nhận hàng | — | chỉ xem hiển thị với phiếu giả lập trên trình duyệt, chưa ghi nhận thật |
| CTKM một màn | bỏ 4 bước, thiếu thì báo đúng chỗ | TGS_1226_01 Mua X tặng Y gửi duyệt được, hạn mức 50 quà và 2.000.000 đ lưu đúng | 0 | chưa thử Duyệt và phát hành trong lần này |
| Lỗi tìm thấy — máy quét bắn mã nhanh | mã được thêm vào bảng | Enter tới trước kết quả tìm thì mã bị bỏ qua → đã sửa | sửa | thử lại bằng gõ mã rồi Enter ngay |
| Lỗi tìm thấy — nút Từ chối CTKM | người lập không thấy nút | hiện cả với người lập (máy chủ vẫn chặn) → đã sửa | sửa | |

<!-- [2026-12-30 04:31 PM kiennt] NT-HT-007 — kết quả chạy sát bản vẽ đợt 1 (đóng góp) -->
**Sát bản vẽ — đợt 1: Điều chuyển** — chạy 30/12/2026 trên máy, máy chủ và CSDL thử riêng, đơn vị thử 3 chi nhánh (CN01 kho tổng, CH02, CH03), nhánh feat/nt-ht-007-sat-thiet-ke. Test tự động 115/115 ở apps/web/src/features/di-dong. Bấm trên trình duyệt máy tính khổ 390px; **chưa thử trên điện thoại thật và camera**; mới chạy bằng tài khoản chủ đơn vị.

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Tab Phiếu chuyển tại CH02 | phiếu đi và đến, chờ mình nhận trước | CK2600002 (15/08, chờ nhận, ngoài 3 tháng), 003 (đang nhận, thiếu 2 Quả), 001 (chờ nhận), rồi nháp, đang nhận thiếu 2 Lon, đã nhận | 0 | |
| Nháp của nơi khác | không hiện ở nơi nhận | nháp CH03 → CH02 chỉ thấy ở CH03 | 0 | |
| Trang chủ — nhận lệch | cả hai bên thấy | phiếu CH02 → CH03 thiếu 2 Lon: CH02 và CH03 đều có dòng "Phiếu chuyển nhận lệch" | 0 | nhiều phiếu khác đơn vị tính thì chỉ hiện tổng số |
| Chi tiết phiếu đã gửi | xuất / đã nhận / còn chờ, lần nhận | 10 / 8 / 2, một lần nhận kèm ghi chú | 0 | |
| Chuyển hàng đi — vượt tồn | khoá nút | tồn 92, gõ 500: "Vượt tồn 92", nút "Số lượng vượt tồn" | 0 | số sau "Vượt tồn" là lượng còn |
| Chuyển hàng đi — Ghi nháp, Xuất kho | phiếu hiện ngay ở danh sách | CK2600008 Nháp, CK2600009 Đã xuất | 0 | |
| Xin hàng về | đề nghị có bên xuất là nơi xin | DNDC-CH03-2612-0001 từ CH03 về CH02, 7 Quả, chờ duyệt | 0 | |
| Nhận thiếu tại CH03 | bắt ghi chú, rồi thành đang nhận | nhận 1/2: khoá nút tới khi có ghi chú; ghi xong "Đang nhận · thiếu 1 Quả", trang chủ CH02 tăng từ 2 lên 3 phiếu lệch | 0 | |

<!-- [2026-12-30 04:41 PM kiennt] NT-HT-007 — kết quả chạy sát bản vẽ đợt 2 (đóng góp) -->
**Sát bản vẽ — đợt 2: Nhập mua, hỏi trước khi thoát** — chạy 30/12/2026 trên máy, máy chủ và CSDL thử riêng, nhánh feat/nt-ht-007-sat-thiet-ke. Test tự động 124/124 ở apps/web/src/features/di-dong. Bấm trên trình duyệt máy tính khổ 390px bằng tài khoản chủ đơn vị; **chưa thử trên điện thoại thật, camera và cử chỉ vuốt lùi thật** (vuốt lùi thử bằng lệnh lùi của trình duyệt).

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Một màn cuộn | nhà cung cấp, chứng từ, hoá đơn, hàng, thanh toán, giá, diễn giải trên một màn | đủ, theo thứ tự bản vẽ | 0 | |
| Quét tiếp khi đang gõ lô | không mất lô đang gõ | gõ lô L2612A, thêm TRUNG rồi thêm lại 110011002: dòng cũ giữ lô, mã lặp thành dòng mới | 0 | dòng chưa ghi lô thì cộng 1 |
| Bắt buộc lô | chỉ hàng có chính sách | chính sách cho 110011002: dòng này có dấu * và khoá Gửi duyệt, TRUNG không đòi | 0 | |
| Gửi duyệt rồi Ghi sổ | phiếu chờ duyệt, rồi đã ghi sổ | NM26120001: 280.635 + 22.365 = 303.000, chờ duyệt, ghi sổ được | 0 | bút toán, tồn chưa đối chiếu riêng, cùng lệnh của MH11 |
| Chi tiết phiếu | thuế % từng dòng, giờ lập | "thuế 5%", "thuế 8%", "Quản trị · 30/12/2026 16:40" | 0 | |
| Thoát phiếu nhập | hỏi, không mất phần đang nhập | vuốt lùi hỏi, Ở lại rồi vuốt lại vẫn hỏi, Ghi nháp ra NM26120002Z; Bỏ thì phiếu cũ giữ nguyên 2 Quả | 0 | |
| Thoát CTKM, phiếu điều chuyển | như trên; đề nghị chỉ Bỏ / Ở lại | đúng, kể cả khi đang mở bảng cách tính của CTKM; phiếu chuyển Ghi nháp ra CK2600001 | 0 | |

Chưa làm so với bản vẽ, ngoài hai đợt sát bản vẽ ở mục 3: phiếu nhập — đơn đặt hàng, hợp đồng, chi phí mua hàng, thanh toán ngay, chiết khấu, bộ phận, khoản mục; CTKM — nhóm khách hàng; voucher — cửa hàng / chi nhánh áp dụng ngay trên màn mã giảm giá, "Giảm giá cho cả combo"; giữ phiếu đang nhập khi mất mạng rồi thoát app. <!-- [2026-12-30 04:30 PM kiennt] NT-HT-007 — ghi đủ các chỗ thiếu sau khi so mã với 31 bảng vẽ (đóng góp) -->

Lưu ý: cài ra màn hình chính chỉ được khi chạy https (bản thật ketoan.otchuong.com); máy local http mở được /m nhưng không cài.

<!-- [2026-12-31 08:50 AM kiennt] NT-HT-007 — phần chưa thử của hai đợt sát bản vẽ (đóng góp) -->
Hai đợt sát bản vẽ còn phải thử khi nghiệm thu: điện thoại thật, camera, cử chỉ vuốt lùi thật, tài khoản bị giới hạn quyền (mới chạy bằng tài khoản chủ đơn vị). Nút khoá theo quyền và nút Ghi sổ theo khâu duyệt mới có test tự động, chưa bấm trên trình duyệt. Duyệt từng khâu phiếu nhập ngay trên điện thoại chưa có, làm ở máy tính.

<!-- [2026-12-31 11:30 AM kiennt] NT-HT-007 — kết quả chạy phần Đếm kiểm kê có chia khu vực (đóng góp) -->
**Đếm kiểm kê có chia khu vực** — chạy 31/12/2026 trên máy, máy chủ và CSDL thử riêng, nhánh feat/nt-ht-007-kiem-ke. Test tự động: 140/140 ở apps/web/src/features/di-dong, 37/37 ở ba tệp test API kiểm kê. Bấm trên trình duyệt khổ 390px: lần đầu bằng tài khoản nhân viên bán hàng của một cửa hàng, lần hai bằng tài khoản chủ đơn vị.

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Nhập thùng và lẻ | quy ra đơn vị nhỏ | 2 Thùng × 24 + 3 = 51 Lon | 0 | |
| Cộng thêm ở cùng khu vực | cộng vào số cũ | 51 + 5 = 56 Lon | 0 | |
| Một mặt hàng ở hai khu vực, hai người đếm | cộng lại | Kho sau 5 + Quầy sữa 9 = 14 Gói | 0 | |
| Đếm trùng cùng khu vực | giữ số người gửi trước, báo người sau | máy chủ giữ 30, máy sau báo 7 Lon chưa được ghi | 0 | |
| Mất mạng, tắt app, mở lại | tự gửi | số chờ gửi lên máy chủ đúng một lần | 0 | |
| Hàng ngoài danh sách | ghi riêng, kèm khu vực | Yakult 6, ghi chú Quầy sữa | 0 | |
| Nộp lần đầu | lệch nhiều thì có lần hai | đủ 4/4, ba mặt hàng lệch chuyển lần hai | 0 | |
| Nộp lần hai | bắt buộc ảnh | chưa có ảnh thì khoá; 3/3 có ảnh, nộp được | 0 | |

<!-- [2026-12-31 02:39 PM kiennt] NT-HT-007 — kết quả chạy phần kiểm kê theo bản vẽ mới (đóng góp) -->
**Kiểm kê theo bản vẽ mới (bỏ chia khu vực)** — chạy 31/12/2026 trên máy, máy chủ và CSDL thử riêng, nhánh feat/nt-ht-007-kiem-ke-khong-khu-vuc. Test tự động: 140/140 ở apps/web/src/features/di-dong, 43/43 ở bốn tệp test API kiểm kê. Bấm trên trình duyệt khổ 390px.

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Cộng thêm từ thẻ Đã đếm | cộng vào số cũ | 30 + 5 = 35 Lon | 0 | số cũ ghi theo khu vực từ bản trước |
| Đếm lại sau khi quét | thay số cũ | 35 thành 8 Lon | 0 | |
| Mất mạng, đếm, có mạng lại | tự gửi | 1 lần đếm chờ gửi, có mạng thì hết | 0 | |
| Còn mặt hàng chưa đếm | không nộp được | liệt kê 2 mặt hàng, đếm và ghi 0 xong mới nộp được | 0 | |
| Đếm lần hai rồi xem ở Đã kiểm | hiện số lần hai | 9 Lon, trạng thái Chờ duyệt | 0 | |

Đếm kiểm kê còn phải thử khi nghiệm thu: quét mã thật bằng camera trên điện thoại (Android và iPhone), chụp ảnh thật, xem số ở KK06 trên màn máy tính, nhiệm vụ bị trả lại đếm lại.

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
| 24/12/2026 | GĐ3 (gộp GĐ3–7) vào dev (#2593): quét camera, Điều chuyển, Giá bán, Nhập mua, CTKM 4 bước, điện thoại tự chuyển /m; hết giai đoạn, chờ nghiệm thu |
| 24/12/2026 | Sửa sau GĐ3 (#2598 vào dev): CTKM trên điện thoại — người có quyền duyệt thấy đủ Ghi nháp · Gửi duyệt · Duyệt và phát hành như BH18 |
| 24/12/2026 | Thêm phần bổ sung sau GĐ3: trang chủ theo bản vẽ, "Bạn sẽ dùng được", "Xin điều chuyển về shop", bỏ chữ giải thích thừa |
| 24/12/2026 | Bổ sung sau GĐ3 (#2607 vào dev): trang chủ theo bản vẽ (việc cần làm, số chờ nhận, thanh dưới, màn Tôi, Hàng sắp hết hạn), Bạn sẽ dùng được, bỏ chữ giải thích thừa; Xin điều chuyển về shop chưa làm (cần API) |
| 24/12/2026 | Thêm phần danh sách và chi tiết phiếu (Nhập mua, Điều chuyển, CTKM) và làm các màn /m đúng bản vẽ |
| 24/12/2026 | Danh sách và chi tiết phiếu vào dev (#2617): Nhập mua và CTKM mở ra danh sách, xem chi tiết, nháp sửa tiếp; Điều chuyển xem chi tiết phiếu đã xuất và đề nghị; chỉnh các màn /m theo bản vẽ; sửa lỗi CTKM chọn Chủ nhật và số lẻ khi mở lại nháp |
| 24/12/2026 | Thêm phần hướng dẫn cài app trên iPhone: chỉ chỗ bấm theo phiên bản iOS |
| 24/12/2026 | Hướng dẫn cài trên iPhone vào dev (#2625): các bước theo bản Safari, hình nút, tên nút Việt và Anh; chờ thử trên máy thật |
| 24/12/2026 | Thêm phần sửa theo bản vẽ mới (góp ý của Phương): chọn người dùng, trang chủ, tổng quan tồn kho, CTKM một màn |
| 24/12/2026 | Sửa theo bản vẽ mới vào dev (#2654): chọn hồ sơ, trang chủ Chờ bạn xử lý, tổng quan tồn kho, đề nghị chuyển hàng từ nhiều nơi, CTKM một màn; sửa lỗi máy quét bắn mã nhanh và nút Từ chối CTKM; chờ thử trên điện thoại thật |
| 30/12/2026 | Thêm hai đợt sửa cho sát bản vẽ: đợt 1 Điều chuyển, đợt 2 Nhập mua và hỏi trước khi thoát; ghi đủ các chỗ chưa làm so với bản vẽ |
| 30/12/2026 | Làm xong đợt 1 sát bản vẽ (Điều chuyển): lập phiếu, danh sách 2 tab, báo nhận lệch cho bên gửi; chờ vào dev |
| 30/12/2026 | Làm xong đợt 2 sát bản vẽ (Nhập mua một màn cuộn, điều kiện gửi duyệt, hỏi trước khi thoát); chờ vào dev |
| 31/12/2026 | Nhập mua theo quy trình duyệt phiếu nhập nhiều khâu (dev bật sẵn): nút Ghi sổ khoá tới khâu cuối, thiếu quyền thì nút khoá kèm lý do thay vì ẩn, tên trạng thái Đã nhận hàng, Đã kiểm hoá đơn; làm từng khâu ngay trên điện thoại chưa có, làm ở máy tính |
| 31/12/2026 | Thêm phần Đếm kiểm kê có chia khu vực trong app /m (KK03–KK05 của NT-KHO-020) |
| 31/12/2026 | Đếm kiểm kê có chia khu vực vào dev (#2995); chờ thử trên điện thoại thật: quét mã, chụp ảnh, nhiệm vụ bị trả lại, số ở KK06 |
| 31/12/2026 | Kiểm kê theo bản vẽ mới: bỏ chia khu vực, thêm thẻ Đã kiểm và chi tiết phiếu đã nộp; người đã góp số lần đầu không được đếm lần hai |
