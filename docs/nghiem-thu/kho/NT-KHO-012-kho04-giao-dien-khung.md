# NT-KHO-012 · KHO04 Đề nghị điều chuyển theo giao diện khung chung
<!-- [2026-12-10 kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng 10/12/2026 ("sửa màn KHO04 cho đồng bộ giao diện"); hướng làm người dùng chọn: dựng lại màn trong apps/web. -->

| | |
|---|---|
| Phân hệ | Kho |
| Màn hình | KHO04 Đề nghị điều chuyển (`/app/de-nghi-dieu-chuyen`) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 10/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
KHO04 nhìn và thao tác giống các màn Nghiệp vụ kho đã làm lại ở NT-KHO-009 (KHO08, KHO09, KHO01, KHO02): cùng thanh nút, cùng bảng, cùng hộp thoại.
Chỉ đổi giao diện. Nghiệp vụ, API, quyền, số đề nghị, đường dẫn màn giữ nguyên.

## 2. Khai báo trước
- KHO04 là màn của module `de-nghi-dieu-chuyen` (NT-BH-056). Phần web của module chỉ được import `@bizcity/ui-kit`, mà bộ khung chung (`ThanhDanhSach`, `ChipTrangThai`, `HopThoaiChung`, `DauPhieu`, `BangDong`…) chưa có trong ui-kit.
- Cách làm (người dùng chọn 10/12/2026): dựng lại màn ở `apps/web/src/phan-he/kho/de-nghi/` bằng khung chung. `sdk-routes.tsx` thay component của module tại **cùng đường dẫn**, vẫn chặn theo quyền khai ở module. Module giữ nguyên máy chủ, mục menu, khai báo màn / thao tác.
- Không đụng `packages/*` (ui-kit), không migration, không đổi API.

## 3. Các bước thao tác

**Danh sách**
1. Bỏ dòng mô tả dưới tên màn, khung lọc trái và các nút chữ. Thay bằng một hàng `ThanhDanhSach`: Chi nhánh (ô cây) · Kỳ · chip Trạng thái có số đếm ‖ Thêm ▾ · Làm mới · Xuất Excel · In · Thiết lập cột.
2. Bảng `DataGrid gon`: cột Chức năng (Xem / Sửa ▾) với thao tác theo dòng: **Lập phiếu chuyển kho** (tức duyệt), **Từ chối**, **Huỷ đề nghị** (chỉ đề nghị Chờ duyệt, theo quyền); đề nghị đã lập chuyển kho có **Mở phiếu chuyển kho**.
3. Dòng Chờ duyệt chữ cam, Từ chối / Đã huỷ chữ mờ; dòng Cộng không tính đề nghị huỷ / từ chối.
4. Hỏi xác nhận / lý do bằng `hoiXacNhan` / `hoiNhap`, không dùng hộp của trình duyệt.

**Phiếu đề nghị**
5. `HopThoaiChung` toàn màn: đề nghị đã ghi mở ở chế độ xem, bấm Sửa mới sửa. Tiêu đề chỉ "Đề nghị điều chuyển" + số.
6. Phần ▼ Thông tin phiếu: nhóm *Điều chuyển* (Chi nhánh đề nghị, Kho xuất, Chi nhánh nhận, Ghi chú) · nhóm *Chứng từ* (Số, Ngày, Trạng thái, Khách hàng, Lý do, Nhân viên, Kết quả).
7. Phần ▼ Hàng hoá: gõ mã / tên / mã vạch rồi Enter để thêm dòng (trùng mã cộng số lượng); bảng `BangDong` có Tồn (đỏ khi vượt), Số lượng, Số lô, Hạn dùng, Ghi chú, dòng Cộng.
8. Chân phiếu khi xem: **Lập phiếu chuyển kho** · **Từ chối** · **Huỷ đề nghị** · Sửa · Thoát; đề nghị đã lập chuyển kho có **Mở phiếu chuyển kho <số>** (mở thẳng phiếu ở KHO01). Khi sửa: **Ghi** · Đóng (nút khoá có `title` lý do).

## 4. Kết quả mong đợi
- Lập đề nghị 07000 → 07001, 1 mã → số `DNDC-07000-<yyMM>-<nnnn>`, Chờ duyệt, mở lại ở chế độ xem.
- Lập phiếu chuyển kho → lập phiếu KHO01 (xuất luôn, chờ nhận), đề nghị "Đã lập chuyển kho", cột Phiếu chuyển kho có số.
- Bấm Mở phiếu chuyển kho → KHO01 mở đúng phiếu đã lập.
- Từ chối cần lý do ≥ 5 ký tự; Huỷ đề nghị đang chờ.
- Không có quyền Lập phiếu chuyển kho → nút Lập phiếu chuyển kho khoá, rê chuột thấy lý do.

## 5. Kết quả chạy
- `npx tsc --noEmit -p apps/web` → 0 lỗi.
- Test máy chủ (không đổi): `nt-bh-056-de-nghi-dieu-chuyen` 7/7, `nt-bh-093-ton-kho-chua-phan-kho` 8/8, `modules/de-nghi-dieu-chuyen/test/rules.test.ts` 8/8.
- Thử tay trên bản sao dữ liệu (ketoan_test_gv12), API + web dev: lập DNDC-07000-2612-0002 (07000 → 07001, 110011003 × 1) → Chờ duyệt → Lập phiếu chuyển kho → CK2600006, đề nghị "Đã lập chuyển kho"; bấm Mở phiếu chuyển kho CK2600006 → KHO01 mở đúng phiếu (Đã xuất, chờ nhận).
- 4 lệnh kiểm: xem mô tả PR.
