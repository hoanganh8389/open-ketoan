# 67 — Khung ERP: Sổ chức năng + Bàn làm việc

> Nhánh `feat/erp-khung-viec` (local, chưa đẩy). Ngày 22/12/2026.

## 1. Hướng đi

- ERP xoay quanh **chứng từ** (`business_documents`): mỗi nghiệp vụ là một chứng từ có vòng đời, cha–con, người làm. Kế toán chỉ là bước ghi sổ cuối.
- **Phân quyền là trung tâm**: mọi chức năng phải khai ở *Sổ chức năng* trước, rồi mới code. Menu, việc cần làm, quyền đều đọc từ sổ.
- Người dùng vào ERP mỗi ngày thấy ngay **việc cần làm** của mình, theo đúng chi nhánh đang làm việc trên cây tổ chức.

## 2. Sổ chức năng (đã làm)

- Nơi khai: `apps/api/src/modules/access/so-chuc-nang/<phân-hệ>.json`, mỗi phân hệ một tệp. Có 14 phân hệ: Bán hàng, Cửa hàng, Khách hàng, Mua hàng, Kho, Quỹ, Nhân sự, Tài sản, Kế toán, Thuế, Kế hoạch, Kiểm soát, Danh mục, Hệ thống.
- Lần nạp đầu lấy 286 chức năng có sẵn từ menu và kiểm kê quyền. Từ nay **sửa tay**, không sinh lại.
- Mỗi chức năng khai các trường sau:
  - mã;
  - tên;
  - loại (chứng từ / báo cáo / danh mục / tiện ích / thiết lập / biểu đồ);
  - đường dẫn;
  - thao tác → khoá quyền;
  - phạm vi;
  - trạng thái.
- Khoá quyền **giữ nguyên khoá cũ**, nên không ai mất quyền.
- **Luật việc** (`viec`) khai ở cùng tệp, ví dụ: *Đơn mua chờ duyệt* = loại chứng từ + trạng thái + quyền cần có + nơi mở.
- Nguồn việc tính bằng code (ví dụ việc Mua hàng) đăng ký qua `registerWorkSource`.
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
| 2 | Menu và thanh mép phải dựng từ `/khong-gian`. Gộp `useViec`, `queue/mine`, `purchase/todo` về sổ. Bỏ khai trùng ở `man-hinh.ts` và `modules/*/web` (sổ là gốc) | refactor quyền toàn dự án |
| 3 | Đưa đơn POS, trả hàng, tích điểm, voucher, lương vào `business_documents`. Sửa `created_by` về mã người dùng (`user:<id>`) | truy vết đủ |
| 4 | Chốt ngày cửa hàng: kiểm lỗi, giao trách nhiệm, rồi mới ghi sổ | **đã làm** — tài liệu 68, màn BH31 |
| 5 | Báo cáo theo phân hệ (mỗi phân hệ một cây báo cáo) | |

## 5. Đã chốt (22/12/2026)

1. POS ghi sổ **sau khi chốt ngày**, có cài đặt ở BH17 (tài liệu 68).
2. Sổ chức năng **thay hẳn** `kiem-ke.json`. Tệp cũ đã xoá. `kiem-ke-quyen.mjs --kiem` nay đối chiếu menu với sổ: thiếu là đỏ.
3. Còn chờ: tên 14 phân hệ và thứ tự trên menu.

## 6. Thêm báo cáo theo phân hệ (kiểu HTsoft)

Mỗi phân hệ có một nhóm báo cáo riêng: Bán hàng, Mua hàng, Kho, Quỹ, Công nợ, Khách hàng, Kế toán… Thêm một báo cáo theo các bước:

1. Viết MD nghiệp vụ: mẫu báo cáo, cột, lọc, nguồn số liệu (chứng từ nào, trạng thái nào).
2. Khai vào sổ của phân hệ sở hữu:
   - `loai: "bao-cao"`;
   - `nhom`: tên nhóm báo cáo, ví dụ "Doanh thu", "Công nợ";
   - `thaoTac: { xem, in, xuat }`;
   - `taiLieu`: trỏ về MD ở bước 1.
   - Báo cáo cần hiện cả ở phân hệ khác thì ghi thêm `hienO`.
3. Code màn, đọc số từ `business_documents` (chứng từ) hoặc sổ. Phạm vi chi nhánh lấy từ phiên người dùng.
4. Chạy `node modules/phan-quyen/test/kiem-ke-quyen.mjs --kiem` và bài kiểm `test/so-chuc-nang.test.ts`.

Bàn làm việc và HT12 › Sổ chức năng tự thấy báo cáo mới, theo quyền của từng người.
