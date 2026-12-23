# NT-KHO-013 · Đề nghị điều chuyển: Duyệt tách khỏi lập phiếu, phiếu chuyển kho lập nháp, thêm kho nhập
<!-- [2026-12-10 kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng 10/12/2026; chốt qua câu trả lời 10/12: "Duyệt kiêm" lập nháp rồi mở ra; "Tạo phiếu chuyển kho" lập nháp KHO01, mở để sửa. -->

| | |
|---|---|
| Phân hệ | Kho |
| Màn hình | KHO04 Đề nghị điều chuyển (`/app/de-nghi-dieu-chuyen`) · KHO01 Chuyển kho |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 10/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
- Người duyệt được **duyệt** đề nghị mà chưa phải lập phiếu chuyển kho ngay; người lập phiếu chuyển kho làm sau.
- Phiếu chuyển kho lập từ đề nghị luôn là **nháp**: chưa trừ tồn, chưa vào sổ. Người lập sửa số lượng, lô, kho rồi mới **Duyệt xuất** ở KHO01.
- Đề nghị ghi rõ hàng về **kho nào** của chi nhánh nhận.

## 2. Khai báo trước
- Đổi nghiệp vụ module `de-nghi-dieu-chuyen` (NT-BH-056). Module có migration mới `0002` trong schema của chính module (thêm cột kho nhập). Không đụng bảng Core, `packages/*`, migration cũ.
- Trạng thái đề nghị:
  - **Chờ duyệt**;
  - **Đã duyệt** (`approved`, trước đây là "Đang lập chuyển kho" tạm thời);
  - **Đã lập chuyển kho**;
  - **Từ chối**;
  - **Đã huỷ**.
- Chỗ "đang lập" (chống hai người lập trùng) vẫn giữ 2 phút, nhưng không đổi trạng thái nữa.
- Quyền:
  - Duyệt / Từ chối cần `de-nghi-dieu-chuyen:request-approve`.
  - Lập phiếu chuyển kho cần thêm `kho:transfer-create`.
- Máy bán không gửi kho nhập: máy chủ lấy kho mặc định của chi nhánh nhận, như trước.

## 3. Các bước thao tác
**Đề nghị Chờ duyệt** (chân phiếu khi xem và menu ▾ của dòng)
1. **Duyệt**: đề nghị chuyển sang Đã duyệt. Chưa lập phiếu chuyển kho.
2. **Duyệt kiêm tạo phiếu chuyển kho**:
   - đề nghị chuyển sang Đã duyệt;
   - lập phiếu KHO01 **nháp** (kho xuất của đề nghị → kho nhập của đề nghị, đủ dòng, lô, hạn dùng);
   - đề nghị chuyển sang Đã lập chuyển kho và mở phiếu nháp ở KHO01, sửa được ngay.
3. **Từ chối** và **Huỷ đề nghị** như cũ.

**Đề nghị Đã duyệt**
4. **Tạo phiếu chuyển kho**: lập KHO01 nháp, gắn số vào đề nghị, rồi mở phiếu ở KHO01 để sửa.
5. Lập KHO01 lỗi (kỳ khoá, thiếu kho…): đề nghị vẫn Đã duyệt, bấm lại được.

**Đề nghị Đã lập chuyển kho**
6. **Mở phiếu chuyển kho <số>**: mở phiếu ở KHO01. Phiếu còn nháp thì mở ở chế độ sửa; đã xuất thì mở ở chế độ xem.

**Phiếu chuyển kho nháp ở KHO01**
7. Sửa tự do. **Lưu nháp** để lưu tiếp. **Duyệt xuất** mới trừ tồn bên chuyển, chờ chi nhánh nhận xác nhận như mọi phiếu chuyển kho.

**Kho nhập**
8. Form đề nghị có ô **Kho nhập** cạnh Chi nhánh nhận:
   - chỉ liệt kê các kho đang dùng của chi nhánh nhận;
   - mặc định là kho mặc định của chi nhánh nhận;
   - đổi chi nhánh nhận thì kho nhập chọn lại.
9. Danh sách KHO04 có cột Kho nhập.

## 4. Kết quả mong đợi
- Duyệt → Đã duyệt, cột Phiếu chuyển kho trống, chưa có phiếu KHO01 nào.
- Tạo phiếu chuyển kho → KHO01 có phiếu **Nháp** (tồn bên chuyển chưa đổi); đề nghị Đã lập chuyển kho, có số phiếu.
- Duyệt kiêm tạo phiếu → như hai bước trên gộp lại; KHO01 mở phiếu nháp ở chế độ sửa.
- Kho nhập khác kho của chi nhánh nhận → lưu bị chặn, báo rõ.
- Phiếu KHO01 lập từ đề nghị có kho nhập đúng như đề nghị.
- Không có quyền Lập phiếu chuyển kho: nút Tạo phiếu / Duyệt kiêm khoá, rê chuột thấy lý do; Duyệt vẫn dùng được.

## 5. Kết quả chạy
- `npm run typecheck` → 0 lỗi. `bash scripts/kiem-chuan.sh` → ĐẠT. `selfcheck` → bằng nhánh dev (8 không đạt, 22 nợ cũ; không thêm mục mới).
- Test máy chủ:
  - `nt-bh-056-de-nghi-dieu-chuyen`: 8/8. Đã sửa ca 5–6 theo luồng mới, thêm ca 8 (kho nhập, Duyệt rồi Từ chối).
  - `nt-bh-093` 8/8, `phieu-chuyen-kho` 9/9, `sdk-modules.contract` 60/60, `module-db` / `module-manifests` / `phan-quyen-module` / `module-web` đạt, `modules/de-nghi-dieu-chuyen/test/rules.test.ts` 8/8.
- Thử tay trên bản sao dữ liệu (ketoan_test_gv12), API + web dev:
  - lập DNDC-07000-2612-0003 (07000 → 07001, 110011003 × 1); ô Kho nhập tự chọn 07001-KHH (mặc định);
  - Chờ duyệt: chân phiếu có Duyệt · Duyệt kiêm tạo phiếu chuyển kho · Từ chối · Huỷ đề nghị;
  - Duyệt → Đã duyệt, Kết quả "Đã duyệt, chưa lập phiếu chuyển kho", chân phiếu có Tạo phiếu chuyển kho · Từ chối;
  - Tạo phiếu chuyển kho → KHO01 mở CK2600007 trạng thái Nháp, chế độ sửa (Lưu nháp · Ghi và duyệt xuất), kho nhập 07001-KHH, tồn bên chuyển chưa đổi (47).
