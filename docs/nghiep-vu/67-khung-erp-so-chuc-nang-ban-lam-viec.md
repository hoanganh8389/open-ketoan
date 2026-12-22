# 67 — Khung ERP: Sổ chức năng + Bàn làm việc

> **Cập nhật 22/12 (tối) — đã đổi kiến trúc, mục 2–7 dưới đây là lịch sử.** "Sổ chức năng" (một JSON gộp cả màn, menu, quyền, vòng đời) đã bỏ vì trộn hai việc. Nay:
> - **Quyền** khai ở `modules/phan-quyen/permissions/<module>.json` — chỉ quyền + vòng đời, mã tiếng Anh `<module>:<resource>-<action>`, nhãn tiếng Việt (601 mã cũ đã đổi, migration 0264, bảng `_renames.json`).
> - **Màn, menu** là code giao diện: `apps/web/src/screens/<nhóm menu>.ts` (`actions` → mã quyền); **route API** ghi thẳng `perm('<mã>')`; lệnh lõi dùng chung ở `route-guards.ts`.
> - **Cổng** `npm run kiem:quyen` quét route + màn: mã chưa khai, quyền mồ côi, mã tiếng Việt → chặn.
> - API: `/api/v1/permissions`, `/api/v1/permissions/workflows`, `/api/v1/permissions/access[/:userId]`; bàn làm việc là của lõi (`/api/v1/workspace`, khai ở `desks.ts`). HT12 thẻ **Danh mục quyền**.
> Hướng dẫn: [DANG-KY-CHUC-NANG.md](../standard/phan-quyen/DANG-KY-CHUC-NANG.md).

> Nhánh `feat/erp-khung-viec` (local, chưa đẩy). Ngày 22/12/2026.

## 1. Hướng đi

- ERP xoay quanh **chứng từ** (`business_documents`): mỗi nghiệp vụ là một chứng từ có vòng đời, cha–con, người làm. Kế toán chỉ là bước ghi sổ cuối.
- **Phân quyền là trung tâm**: mọi chức năng phải khai ở *Sổ chức năng* trước, rồi mới code. Menu, việc cần làm, quyền đều đọc từ sổ.
- Người dùng vào ERP mỗi ngày thấy ngay **việc cần làm** của mình, theo đúng chi nhánh đang làm việc trên cây tổ chức.

## 2. Sổ chức năng (đã làm)

- Nơi khai: `modules/phan-quyen/so-chuc-nang/<phân-hệ>.json`, mỗi phân hệ một tệp. **Phân hệ của sổ = nhóm trên menu trái** (17 nhóm, đúng thứ tự menu): Tra cứu, Tiền mặt, Tiền gửi, Mua hàng, Bán hàng, Kho, Công cụ dụng cụ, Tài sản cố định, Nhân sự, Thuế, Tổng hợp, Ngân sách, Phân tích tài chính, Danh mục, Số dư ban đầu, Phần riêng, Hệ thống.
- **Một nguồn cho cả giao diện** (từ 22/12, đã bỏ bảng bố trí viết tay `GON_DEFS`):
  - menu trái và mục bung ra;
  - trang chủ phân hệ `/nhom/<phân hệ>`, nút **Chức năng** xếp theo loại, có số việc chờ;
  - bảng sửa nhóm quyền HT12 (khối = phân hệ, dòng = chức năng), tab So sánh;
  - trang Đang phát triển (`sapCo`).
  Giao diện nhập thẳng tệp sổ lúc dựng (cùng nguồn với máy chủ); máy chủ trả bố cục ở `GET /api/v1/so-chuc-nang/bo-cuc`. Màn hiện với ai vẫn do quyền.
- Lần nạp đầu lấy 286 chức năng có sẵn từ menu và kiểm kê quyền. Từ nay **sửa tay**, không sinh lại.
- Mỗi chức năng khai các trường sau:
  - mã;
  - tên;
  - loại (chứng từ / báo cáo / danh mục / tiện ích / thiết lập / biểu đồ);
  - chỗ hiện: `phanHe` (nhóm menu), `nhom` (mục trong nhóm), `thuTu`, `khu: "bao-cao"` (nằm ở mục Báo cáo của nhóm);
  - hiện thêm ở nhóm khác: `hienO: [{ phanHe, nhom, thuTu, khu? }]`; mở được mà không liệt kê: `anMenu: true`;
  - đường dẫn;
  - thao tác → khoá quyền;
  - phạm vi;
  - trạng thái.
- Khoá quyền **giữ nguyên khoá cũ**, nên không ai mất quyền.
- **Luật việc** (`viec`) khai ở cùng tệp, ví dụ: *Đơn mua chờ duyệt* = loại chứng từ + trạng thái + quyền cần có + nơi mở.
- Nguồn việc tính bằng code (ví dụ việc Mua hàng) khai bằng `defineWorkspaceSource` của lõi (xem DANG-KY-CHUC-NANG.md mục 12).
- Có hai API:
  - `GET /api/v1/so-chuc-nang`: cả sổ, kèm kết quả tự kiểm.
  - `GET /api/v1/khong-gian?cn=`: không gian của người đang đăng nhập. Trả về phân hệ và chức năng được phép, việc cần làm đếm trong phạm vi chi nhánh, và chứng từ đang làm dở.
- Có hai lớp kiểm:
  - bài kiểm `apps/api/test/so-chuc-nang.test.ts`;
  - tab **HT12 › Sổ chức năng**.
- Bài kiểm báo **đỏ** khi:
  - thêm màn mà quên khai sổ;
  - trùng mã;
  - luật việc trỏ sai quyền.

### Quy tắc thêm tính năng mới

1. Viết MD nghiệp vụ.
2. Khai chức năng (và luật việc nếu có) vào tệp phân hệ. Người làm tự đặt mã theo `<phân-hệ>.<tên>` và dùng lại khoá quyền có sẵn nếu hợp.
3. Code màn hoặc API, kiểm quyền bằng đúng khoá đã khai.
4. Chạy bài kiểm sổ, phải xanh.

## 3. Bàn làm việc (đã làm)

- Trang `/` là **Bàn làm việc**. Tổng quan cũ chuyển sang `/tong-quan`.
- Bàn làm việc có bốn khối:
  - **Việc cần làm**: gom theo phân hệ, có số lượng, số ngày tồn lâu nhất và mức độ. Bấm vào thì mở đúng màn đã lọc.
  - **Chứng từ chờ tôi**: cần làm / chờ tôi duyệt / bị trả lại / quá hạn / chờ người khác.
  - **Đang làm dở**: nháp và chờ duyệt do tôi lập.
  - **Phân hệ của tôi**: lối vào nhanh.
- Mọi số liệu lọc theo chi nhánh đang làm việc. Chọn "Cả đơn vị" thì lấy mọi chi nhánh được giao.

## 4. Lộ trình tiếp

| Đợt | Việc | Ghi chú |
|---|---|---|
| 2 | **Đã làm 22/12:** menu, trang phân hệ, HT12 dựng từ sổ. Còn: thanh mép phải dựng từ `/khong-gian`. Gộp `useViec`, `queue/mine`, `purchase/todo` về sổ. Bỏ khai trùng ở `man-hinh.ts` và `modules/*/web` (sổ là gốc) | refactor quyền toàn dự án |
| 3 | Đưa đơn POS, trả hàng, tích điểm, voucher, lương vào `business_documents`. Sửa `created_by` về mã người dùng (`user:<id>`) | truy vết đủ |
| 4 | Chốt ngày cửa hàng: kiểm lỗi, giao trách nhiệm, rồi mới ghi sổ | **đã làm** — tài liệu 68, màn BH31 |
| 5 | Báo cáo theo phân hệ (mỗi phân hệ một cây báo cáo) | |

## 5. Đã chốt (22/12/2026)

1. POS ghi sổ **sau khi chốt ngày**, có cài đặt ở BH17 (tài liệu 68).
2. Sổ chức năng **thay hẳn** `kiem-ke.json`. Tệp cũ đã xoá.
4. **Sổ là nơi khai duy nhất** (22/12): bỏ `dangKyManHinh` trong mã, `extensions.screens` trong manifest, `menu.ts` của từng phân hệ, `ten-man.ts`. Máy chủ nạp sổ đăng ký màn từ sổ; giao diện dựng menu, tên màn, quyền Xem từ sổ. Cổng quyền `npm run kiem:quyen` (hook trước khi đẩy chặn khi đỏ). Hướng dẫn: [DANG-KY-CHUC-NANG.md](../standard/phan-quyen/DANG-KY-CHUC-NANG.md).
3. Phân hệ của sổ lấy đúng 17 nhóm menu đang dùng; đổi tên / thứ tự nhóm: sửa `phanHe` trong tệp sổ.

## 6. Thêm báo cáo theo phân hệ (kiểu HTsoft)

Mỗi phân hệ có một nhóm báo cáo riêng: Bán hàng, Mua hàng, Kho, Quỹ, Công nợ, Khách hàng, Kế toán… Thêm một báo cáo theo các bước:

1. Viết MD nghiệp vụ: mẫu báo cáo, cột, lọc, nguồn số liệu (chứng từ nào, trạng thái nào).
2. Khai vào sổ của phân hệ sở hữu:
   - `loai: "bao-cao"`;
   - `khu: "bao-cao"`, `nhom`: tên nhóm báo cáo, ví dụ "Doanh thu", "Công nợ"; `thuTu` để xếp chỗ;
   - `thaoTac: { xem, in, xuat }`;
   - `taiLieu`: trỏ về MD ở bước 1.
   - Báo cáo cần hiện cả ở phân hệ khác thì ghi thêm `hienO`.
3. Code màn, đọc số từ `business_documents` (chứng từ) hoặc sổ. Phạm vi chi nhánh lấy từ phiên người dùng.
4. Chạy `npm run kiem:quyen` (cổng quyền) và bài kiểm `test/cong-quyen.test.ts`.

Menu trái, trang /bao-cao, trang phân hệ (nút Chức năng), HT12 và Bàn làm việc tự thấy báo cáo mới, theo quyền của từng người.

## 7. Vòng đời chứng từ (22/12/2026)

Mọi chứng từ có trạng thái đi theo **workflow của lõi**, khai ngay ở chức năng trong sổ (`"vongDoi"`): trạng thái, bước, khoá quyền từng bước, bắt lý do, duyệt nhiều cấp, tách người lập / duyệt, bước chạm sổ. Cổng quyền (Q10) kiểm. Khoá quyền cũng khai ở sổ (thao tác: `moTa`, `ruiRo`, `vaiTro`), manifest chỉ là bản sinh (Q11) — một nơi khai duy nhất. Cách khai: [DANG-KY-CHUC-NANG.md](../standard/phan-quyen/DANG-KY-CHUC-NANG.md) mục 2b. Xem: HT12 › Sổ chức năng cột Vòng đời, `GET /api/v1/so-chuc-nang/vong-doi`.

**Đã nối (10):** chứng từ mua hàng (MH11), đề nghị thanh toán, bảng công, bảng lương, chi cộng tác viên, đổi số tài khoản, đơn từ, đợt thưởng, lệnh chi, quyết toán nghỉ việc.

**Còn việc chuyển dần** (mỗi lần một loại, chạy ổn mới làm loại sau):
1. Chứng từ mua và đề nghị thanh toán: bước còn gác bằng quyền chung (`documents:write`, `payments:approve`) → đổi sang khoá của thao tác (cổng đang nhắc 12 chỗ). Đổi kèm test phân quyền Mua / Quỹ.
2. Chứng từ đang viết tay luồng trạng thái trong mã, ưu tiên theo mức dùng: Chuyển kho (KHO01), Thu / Chi tiền, Thu tiền gửi, Uỷ nhiệm chi (ACC51–54), Bán hàng / Trả lại (BH10, BH11), Phiếu điều chỉnh kế toán (ACC16), Kiểm kê kho (KHO02), Đơn đặt hàng (BH20), Đề nghị điều chuyển (KHO04), Xuất kho điều chỉnh (BH06), Ghi tăng TSCĐ (ACC28), rồi các chứng từ Nhân sự còn lại (NSU03, 05, 08, 11, 13, 15, 17), định mức tồn (MH17), điều chuyển về cửa hàng (MH19).
   Mỗi loại: thêm thao tác cho từng bước + `"vongDoi"` trong sổ (giữ đúng trạng thái đang có trong CSDL) → mã chuyển trạng thái gọi `vongDoiTuSo(...).plan()` → chạy cổng + test của màn.
