# NT-BH-107 · Shop nhận duyệt / từ chối đề nghị điều chuyển (KHO04) ngay trên máy bán
<!-- [2026-12-10 01:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-107: tạo phiếu theo chốt 09–10/12 (docs123/ot-chuong/03-CHOT-09-12-DOT-2.md mục 12), code local chờ thử (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — KHO04 Đề nghị điều chuyển (module `de-nghi-dieu-chuyen`), KHO01 Phiếu chuyển kho; máy bán POS (màn Chuyển kho) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 09/12/2026 (mục 12) và 10/12/2026 (cách sửa lõi) |
| Ngày tạo | 10/12/2026 |
| Trạng thái | **Chờ chốt** — code + test xong trên máy local 10/12/2026; chờ Hoàng thử |
| Liên quan | [NT-BH-056](NT-BH-056-de-nghi-dieu-chuyen.md) (đề nghị điều chuyển), [NT-BH-055](NT-BH-055-pham-vi-shop-tai-khoan-pos.md) (phạm vi shop của vé máy bán) |
| Trụ cột / tiêu chí | Không đổi sổ / bút toán: phiếu KHO01 vẫn do lệnh Kho lập như cũ. Không migration. Một quyền mới `de-nghi-dieu-chuyen:request-receiver-approve`. Lõi: lệnh lập KHO01 nhận thêm `deNghiId` (không ghi vào phiếu); lớp phân quyền chi nhánh có thêm một nhánh hẹp cho lệnh này. Áp dụng cả TGS và Ớt Chuông |

## 1. Hiện trạng

- Đề nghị điều chuyển (KHO04) lập ở máy bán, nhưng chỉ người có quyền `de-nghi-dieu-chuyen:request-approve` (kế toán) duyệt được → shop nhận phải chờ kế toán.
- Vé máy bán có `de-nghi-dieu-chuyen:request-read / :lap`, `kho:transfer-create / -nhan / -huy`, không có quyền duyệt.
- Lớp phân quyền chi nhánh (`apps/api/src/modules/access/quyen-chi-nhanh.ts`) tính lệnh lập KHO01 ở **chi nhánh gửi** (`fromBranchCode`) → nhân viên chỉ làm ở shop nhận không lập được phiếu xuất từ shop gửi (403 `BRANCH_OUT_OF_SCOPE`).

## 2. Cách làm (đã chốt)

Ví dụ: CH02 lập đề nghị chuyển 2 hộp sữa sang CH03. Nhân viên CH03 mở màn Chuyển kho trên máy bán, thấy đề nghị "Chờ duyệt" có nút **Duyệt** / **Từ chối**.

1. **Quyền mới** `de-nghi-dieu-chuyen:request-receiver-approve` — "shop nhận duyệt / từ chối đề nghị chuyển về chi nhánh mình" (vai owner, chief_accountant, accountant, staff); thao tác `nhan` của màn KHO04. Vé máy bán mang thêm quyền này (open-pos: tệp includes/class-tgs-pos-react-shell.php, hằng DE_NGHI_PERMS).
2. **Hai lệnh mới** của module, phạm vi = **chi nhánh NHẬN** của đề nghị (branchOf):
   - `POST /api/v1/m/de-nghi-dieu-chuyen/phieu/:id/duyet-nhan` — ba bước `prepare` / `record` / `abort` như lệnh duyệt của kế toán; khuôn KHO01 trả về mang `deNghiId`.
   - `POST /api/v1/m/de-nghi-dieu-chuyen/phieu/:id/tu-choi-nhan` — lý do ≥ 5 ký tự.
   - `GET /danh-muc` trả thêm `canApproveReceive`.
   - Lệnh duyệt / từ chối của kế toán giữ nguyên.
3. **Lõi** (chốt 10/12 "lõi nhận mã đề nghị"):
   - `transferInputSchema` (`apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`) nhận `deNghiId` (tuỳ chọn, không ghi vào phiếu).
   - Lớp phân quyền chi nhánh: lệnh `POST /api/v1/kho/transfers` có `deNghiId` → kiểm đề nghị: đang "Đang lập chuyển kho" do **chính người gọi** giữ chỗ (bước prepare, còn hạn 2 phút), đúng chi nhánh gửi / nhận, đúng dòng hàng (mã + tổng số lượng) → tính yêu cầu ở chi nhánh nhận (quyền `kho:transfer-create` tại shop nhận). Sai bất kỳ điều nào → 403, không rơi về luật cũ. Không có `deNghiId` → luật cũ.
4. **Máy bán** (open-pos): chi tiết đề nghị trong màn Chuyển kho hiện **Duyệt** / **Từ chối** khi đề nghị Chờ duyệt, chuyển về đúng shop đang bán, và vé có quyền (`canApproveReceive`). Duyệt = chuẩn bị → lập KHO01 **nháp** (theo NT-KHO-013 trên dev 10/12: chưa trừ tồn; shop gửi sửa rồi Duyệt xuất ở KHO01) → ghi phiếu vào đề nghị; KHO01 lỗi thì bỏ chuẩn bị (đề nghị giữ Đã duyệt). Hàng tới thì bấm **Duyệt nhận hàng** ở phiếu chuyển kho như cũ.

## 3. Kiểm thử nghiệm thu

Test tích hợp `apps/api/test/nt-bh-107-duyet-de-nghi-shop-nhan.test.ts` (4 ca, qua 10/12):

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Danh mục: nhân viên CH03 có `canApproveReceive`, thu ngân CH02 (bên gửi) không | Qua |
| T2 | CH03 duyệt đề nghị CH02 → CH03: KHO01 nháp CH02-K1 → CH03-K1 (tồn CH02 chưa trừ), đề nghị "Đã lập chuyển kho". Lõi chặn: bỏ `deNghiId`, sửa số lượng, người không có quyền | Qua |
| T3 | Đề nghị chuyển về CN01: nhân viên CH03 không duyệt / từ chối được (ngoài phạm vi chi nhánh nhận) | Qua |
| T4 | Bỏ chuẩn bị đưa đề nghị về Chờ duyệt; từ chối cần lý do ≥ 5 ký tự | Qua |

Chạy lại không đổi: NT-BH-056 (7), NT-BH-093 (8), NT-BH-041 (11), NT-BH-055 (4), phiếu chuyển kho, phân quyền chi nhánh / phạm vi / vùng / màn / module, `authz-manifest` (cập nhật `bizcity.authz.json` cho quyền mới). Máy bán (open-pos): react/src/api/deNghiNhan.test.ts (5 ca).

Bước thử trên máy local:

1. Ở HT12 gán vai trò Nhân viên tại CH03 (vé máy bán mang quyền mới).
2. Máy bán CH02: lập đề nghị chuyển 2 hộp sữa sang CH03.
3. Máy bán CH03: màn Chuyển kho → mở đề nghị → **Duyệt** → báo "Đã duyệt … lập phiếu chuyển kho CK…"; tồn CH02 giảm 2.
4. Phiếu chuyển kho đó hiện "Chờ nhận" ở CH03 → **Duyệt nhận hàng** → tồn CH03 tăng 2.
5. Lập đề nghị khác → CH03 **Từ chối** (lý do) → đề nghị "Từ chối", tồn không đổi.

## 4. Trường hợp lệch chuẩn

- Lõi đọc bảng module `mod_de_nghi_dieu_chuyen.phieu` từ lớp phân quyền chi nhánh (chỉ đọc, kiểm `to_regclass` trước — module tắt thì báo 403). Cần chủ repo và người giữ NT-HT-003 (kiennt / khanhtd) xem.

## 5. Ghi chú

- Màn KHO04 của kế toán chưa thêm nút cho quyền `duyet-nhan` (tệp màn đang được dòng S046-17 giữ); duyệt của shop nhận làm ở máy bán.
