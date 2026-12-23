# HT12 · Chuẩn hoá khai báo quyền — bảng theo dõi tiến độ

[2026-12-21 09:30 PM Nguyễn Văn Thủy] HT12-CHUAN — mở bảng theo dõi nhiệm vụ chuẩn hoá phân quyền, khai báo chức năng, HT12 kiểu bảng (đóng góp)

Nhánh: `feat/ht12-chuan-quyen` (từ `origin/main`). Đầu vào: gói HT12-KhoiDong (BAT-DAU.md, Workspace.md, KhaoSat64.md = tài liệu 64, 5 ảnh), khảo sát Taxnet (tài liệu 65).
Đọc tệp này đầu tiên khi tiếp tục sau khi làm mới ngữ cảnh.

## 1. Quyết định kiến trúc (đã chốt khi làm)

| # | Quyết định | Lý do |
|---|---|---|
| K1 | **Không dựng hệ quyền mới.** Nguồn quyết định vẫn là lõi `@bizcity/platform` (Cho / Cấm, vai trò nền, `user_role_assignments`, `quyen-chi-nhanh.ts`). | BAT-DAU 01, ADR-0027 |
| K2 | **Một định dạng khai báo chức năng**: mục `extensions.screens[]` trong `bizcity.module.json` (đã là chuẩn H13 của module mới). Mở rộng thêm trường `kind` (chứng từ / báo cáo / danh mục / tiện ích / thiết lập), `parent` (cây báo cáo), `inherit` (kéo theo quyền Core để không ai mất quyền). Phân hệ cũ `phan-he/` khai **tại chỗ** trong manifest của nó (không chuyển phân hệ — ADR-0024). | khai một lần, xuất JSON được, cùng một dạng cho Kế toán, Nhân sự, Lương… |
| K3 | `dangKyManHinh` (TS) giữ chạy cho màn cũ đã đăng ký; mọi chức năng **mới** khai bằng JSON. Lõi nạp cả hai vào cùng sổ màn → `GET /api/v1/permissions`. | tương thích, không phá route đang gác |
| K4 | **Cột thao tác chuẩn** (dùng chung HT12, ma trận, nút): Xem · Thêm · Sửa · Xoá/Huỷ · Duyệt · In · Nhập · Xuất. Thao tác ngoài cột = **quyền riêng**, hiện ngay dưới dòng (như Taxnet "Phát hành", "Gửi mail"). Ô chức năng không có thao tác đó để trống. | ảnh 02, Taxnet |
| K5 | Cây HT12 = cây menu (`/erp-menu.json`) ghép sổ màn theo đường dẫn; màn của module mới không có trên menu lõi xếp theo module. | một nơi đặt tên, menu và HT12 không lệch |
| K6 | Xuất / nhập **JSON** `bizcity_quyen@1`: nhóm quyền (mã, tên, loại, vai nền, luật Cho/Cấm) + danh mục chức năng. Nhập luôn **xem trước** rồi mới ghi qua API vai trò có sẵn (lý do, mật khẩu khi quyền rủi ro cao). | yêu cầu chủ nhiệm vụ 21/12 |
| K7 | Kiểm tự động: mục menu có đường dẫn mà không có khai báo → test đỏ (trừ danh sách ngoại lệ có lý do). | BAT-DAU 07 |

## 2. Kiểm kê ban đầu (đo 21/12 trên `origin/main` d195f26a6)

Lệnh tái tạo: `node modules/phan-quyen/test/kiem-ke-quyen.mjs` (từ 22/12 đối chiếu với Sổ chức năng; `kiem-ke.json` đã bỏ).

| Chỉ số | Trước |
|---|---|
| Mục menu có đường dẫn | 273 (236 đường dẫn khác nhau) |
| Mục menu khai `permission` trực tiếp | 29 |
| Màn đăng ký bằng `dangKyManHinh` (phân hệ cũ) | 74 màn · 221 thao tác |
| Màn khai ở `extensions.screens[]` (module mới) | 23 màn · 86 thao tác |
| Quyền khai ở manifest | 290 (bizcity.authz.json) |
| Action của module mới (tệp) | 369 |
| Đường dẫn menu **chưa có khai báo quyền** | **144** → sau: **0** (209 khai báo, 21 quyền menu, 6 ngoại lệ) · 237 chức năng · 612 thao tác |

## 3. Bảng việc

Trạng thái: ⬜ chưa làm · 🟨 đang làm · ✅ xong (có bằng chứng) · ⛔ chờ quyết định

### P0 — Chuẩn khai báo và HT12

| Việc | Trạng thái | Bằng chứng / ghi chú |
|---|---|---|
| P0-1 Mở rộng hợp đồng màn: `kind`, `parent`, `inherit`, cột chuẩn của thao tác | ✅ | schema BIZCITY-MODULE-v1, `access/man-hinh.ts` (`LoaiChucNang`, `cha`, `module`) |
| P0-2 Lõi nạp `extensions.screens[]` của phân hệ cũ | ✅ | `app.ts` gọi `dangKyManHinhModule`; trùng khoá khác chủ → lỗi; authz-manifest 2/2 |
| P0-3 Khai báo bổ sung 144 chức năng menu còn thiếu | ✅ | 138 màn vào 8 manifest; 6 trang công khai ở `ngoai-le.json` → 0 thiếu |
| P0-4 Công cụ kiểm kê + test CI "menu thiếu khai báo" | ✅ | `modules/phan-quyen/test/kiem-ke-quyen.mjs --ghi/--kiem`; test phan-quyen-khai-bao-chuc-nang 2/2 |
| P0-5 HT12 thẻ Phân quyền kiểu bảng (ảnh 02, Taxnet) | ✅ | `RoleEditor.tsx` + `lib/bang-quyen.ts`; chụp màn 1366×768 |
| P0-6 Xuất / nhập JSON nhóm quyền + danh mục chức năng | ✅ | `lib/json-quyen.ts`, `NhapJsonDialog.tsx`, Nhân bản; module 41/41 |
| P0-7 Tài liệu chuẩn một tệp cho đội: `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/CHUAN-KHAI-BAO-CHUC-NANG.md` | ✅ | §1–§10 |
| P0-8 Phạm vi 4 trạng thái (toàn bộ rõ / tập / rỗng / không xác định) ở `quyen-chi-nhanh.ts` | ✅ | Chỉ đạo 22/12 "mỗi user gắn cấp branch được giao, dữ liệu luôn trong phạm vi". Công tắc thêm mức **chat**: toàn bộ rõ = Chủ đơn vị / danh sách `bizcity.phan_quyen.toan_don_vi`; tập = lần gán tại chi nhánh / vùng; rỗng = chưa giao nơi → 403 NO_WORKPLACE khi chạm chi nhánh, bỏ quyền đọc số liệu (mã giả RONG để lớp lọc sau không hiểu nhầm [] = tất cả); không xác định = lỗi tính phạm vi → yêu cầu hỏng (đóng). Mô phỏng: bảng rà trả `chuaGiao`. Mức on giữ nguyên (test cũ 136/136); test mới phan-quyen-gioi-han-chat 7/7; chụp 1920 |
| P0-9 Thống nhất hai nhánh đếm `queue/mine` | ✅ | `entries` / `viec` gom thêm theo chi nhánh, cùng lọc `branchCodes`, quyền xét TẠI chi nhánh của dòng qua cùng ghế (`seatOf`) với `tasks` / `counts` — một tập dòng. Không thêm hàm mới (sửa `buildMine`). Test hàng việc + BL-17 35/35. Chưa: điều kiện kho (hai kho cùng chi nhánh, ca 03) — hàng việc chưa có mã kho |
| P0-10 Gắn `lenh` cho báo cáo mới khai để máy chủ chặn khi bị Cấm | ✅ | trường `routes` của thao tác → lệnh gác; gắn 10 báo cáo có API riêng; test phan-quyen-bao-cao-lenh 3/3. 72 báo cáo còn lại dùng API chung nhiều báo cáo → cần tách API hoặc lọc theo tham số (chưa làm) |

### P1 — Phân công theo cây, bàn làm việc

| Việc | Trạng thái | Ghi chú |
|---|---|---|
| P1-1 Thẻ Danh sách tài khoản | ✅ (làm gọn 22/12) | Theo mẫu tham khảo: một bảng Tên / Email / Phân quyền / Chi nhánh làm việc / Trạng thái, bấm Sửa mở hộp Tài khoản (nhóm quyền + cây chi nhánh, Toàn đơn vị). Đã bỏ lọc nhiều ô, chọn nhiều, thao tác hàng loạt, Xem như, khung giới hạn chi nhánh, khung việc không ai làm (người dùng chê rối). Mức Chặt chỉnh ở Thiết lập (khoá bizcity.authz.branch_scope). API `GET /api/v1/quyen-chi-nhanh/phan-cong` giữ |
| P1-2 Ảnh 03 Phân công: nhóm trái, cây nơi phải, "Gồm shop mới" / "Chọn lẻ" / loại trừ / khôi phục / thời hạn | ✅ (một phần) | `PhanCongCay.tsx` + `lib/cay-phan-cong.ts` (test 6/6); nút cha = gán theo vùng (gồm shop mới), lá = theo chi nhánh; lưu qua API gán / thu hồi có sẵn; chụp 1920 (lệnh phân công giả lập vì API docker cũ). **Loại trừ thật chưa có**: bảng gán không có cột loại trừ → loại trừ = tách cha thành các con còn lại (cha mất "gồm shop mới" ở cấp đó, màn báo). Muốn giữ "gồm shop mới" + loại trừ cần migration thêm bảng loại trừ và sửa `quyen-chi-nhanh.ts` |
| P1-3 So sánh quyền | ✅ tiện ích | Nút "So sánh quyền" ở thẻ Phân quyền (không còn là thẻ riêng); người dùng ưng kiểu mới 22/12 |
| P1-4 Nhật ký thay đổi quyền tách nhật ký truy cập | ✅ | `NhatKyTab.tsx` đọc `/api/v1/roles/history` |
| P1-5 Luồng H.O mở shop 6 bước, W01 theo trách nhiệm | ⬜ | Workspace §4–5 |

### P2 — Chốt bán hàng và kho · P3 — Nghiệm thu 15 ca + đo tải

Chưa bắt đầu. Danh sách ca: Workspace.md §7, BAT-DAU.md §07.

## 4. Câu hỏi chờ chủ nghiệp vụ

- Q1. ✅ CHỐT 22/12: báo cáo **tách riêng** Xem · In · Xuất Excel (như Taxnet); kéo theo `reports:read` nên không ai mất quyền.

## 5. Nhật ký phiên

- 21/12 tối: đọc gói HT12-KhoiDong, khảo sát mã, đo kiểm kê, mở nhánh, ghi quyết định K1–K7.
- 21/12 đêm: xong P0-1..P0-7, P1-4 (commit 02862e6d2). Test: api phan-quyen*/authz* 193/194 (1 đỏ có sẵn: `phan-quyen-ke-toan.test.ts:69` chờ chữ "Phiếu kế toán", màn đổi tên 16/12); module phan-quyen 41/41; tsc sạch. Màn chụp qua API docker cũ nên chưa thấy 138 màn mới.
- Tiếp theo: P0-10 (gắn `lenh` báo cáo) → P1-1, P1-2, P1-3 → P0-8/P0-9 (cần mô phỏng dữ liệu cũ).
- 22/12: P0-10 (routes → máy chủ chặn, 10 báo cáo), P1-3 So sánh quyền, P1-1 bảng Tài khoản + thao tác hàng loạt, P1-2 Phân công theo cây; AGENTS.md + DANG-KY-QUYEN.md trỏ chuẩn mới. Test: api phan-quyen*/authz 119/120 (1 đỏ cũ), module 52/52, kiểm kê 0 thiếu. Còn: P0-8, P0-9, P1-5, P2, P3; loại trừ thật (migration); so sánh theo chi nhánh/ngày; khai màn POS vào extensions.screens[]; 72 báo cáo dùng API chung chưa chặn riêng.
- 22/12 sáng: P0-8 theo chỉ đạo mới (mức Chặt, Toàn đơn vị, chưa giao nơi = rỗng, thanh trên cùng báo "Chưa giao nơi làm việc"). Test: 7/7 mới, phạm vi cũ 136/136, cấu hình 44/44. Chưa bật mức Chặt ở máy chủ nào (không cấp quyền thật trong nhiệm vụ này).
- 22/12 chiều: LÀM GỌN theo mẫu tham khảo (người dùng: phân quyền phức tạp thì không ai dùng). 3 thẻ; bảng tài khoản + cột Chi nhánh làm việc + hộp Sửa (cây chi nhánh); bảng quyền khối thu gọn mặc định; bỏ dải Ghế ở khung ứng dụng (hộp Đổi nơi làm việc vẫn mở từ nút chi nhánh trên đầu). Test module 47/47, tsc sạch.
- 22/12 cuối chiều: Thêm phân quyền = trang Mã + Tên + bảng quyền, Lưu ghi thẳng (bỏ popup Loại / Vai trò nền / Lý do; có sẵn quyền thì Nhân bản); nhóm báo cáo +/− bấm được, nút Mở rộng / Thu gọn toàn bộ; gộp HT01 vào Danh sách tài khoản (+ Thêm, Khoá, Đặt lại mật khẩu; /cau-hinh/nguoi-dung chuyển về HT12); menu trái có Hệ thống (Thông tin công ty · Quản lý người dùng · Thiết lập). Test module 52/52.
- 22/12 18:00 — Phân quyền theo mẫu: trang Thêm / Sửa có Mã + Tên trên cùng (sửa tên tại chỗ, bỏ nút Đổi tên); Nhân bản và Dùng mẫu mở trang Thêm điền sẵn quyền, bỏ hộp Lý do / bất thường. Tài khoản: tick nhiều nhóm quyền, Quyền riêng (nhóm ẩn `r-rieng-*`, không thuộc nhóm nào), dòng Quyền thực tế = hợp các nhóm trừ Cấm, Xem chi tiết rê chuột thấy nguồn từng quyền.
- 22/12 tối — Theo góp ý trực tiếp: hộp tài khoản hai cột (vai trò mỗi dòng + nút Xem nhanh + thêm nhanh vai trò; cây chi nhánh), Quyền riêng = hộp chọn quyền ngay tại chỗ (tô vàng, chỉ dùng cho ngoại lệ), Quyền thực tế tính theo ô đang tick. Danh sách tài khoản: lọc chi nhánh kèm số tài khoản, Nhân bản tài khoản, cột Ngày tạo / Người tạo / Ngày sửa / Người sửa ẩn sẵn (bật ở nút Cột của bảng). Danh sách phân quyền: Thêm ▾ (Dùng mẫu, Nhập / Xuất JSON), cột Chức năng hàng biểu tượng ghim phải, nhóm mặc định nền chìm. Trang / hộp sửa quyền: thanh trên và tiêu đề khối dính khi lăn, nút mũi tên kép mở / thu phần con. Nhật ký viết thành câu, gộp luật cùng lúc. Ba thẻ dạng nút rõ; nút làm mới biểu tượng. Chữ thẻ khoá bỏ từ "ghế". Test module 52/52.
- 22/12 21:30 — Thêm "Quyền của tôi" ở menu tài khoản (GET /api/v1/roles/catalog cho mọi người đăng nhập, dùng lại hộp XemQuyen); build lại api + db-migrate để menu HT12 hiện lại ở trang Hệ thống.
