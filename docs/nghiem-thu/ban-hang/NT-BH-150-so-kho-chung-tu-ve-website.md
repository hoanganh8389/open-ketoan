# NT-BH-150 · Sổ kho theo chứng từ — website shop local chép phiếu nhập / xuất / kiểm kê lập ở kế toán đúng kho
<!-- [2026-12-30 08:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-150: chi nhánh nhiều kho, shop local tính tồn ở website theo kho; phiếu kho lập ở kế toán phải về website đúng kho; Võ Hoàng chốt 26/12, chốt cách làm 30/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng: báo cáo MH24 "Sổ kho theo mặt hàng" — thêm chi tiết theo chứng từ `GET /api/v1/purchase/stock-ledger/docs` |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 26/12/2026 ("ghi đúng kho khi nhập và chuyển kho") |
| Ngày tạo | 30/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 30/12/2026 (Võ Hoàng); code và test thử trên máy local |
| Liên quan | [NT-BH-149](NT-BH-149-kho-ktl-kho-mac-dinh.md) (kho KTL, kho mặc định), [NT-BH-053](NT-BH-053-bao-cao-ton-the-kho-pos.md) (máy bán đọc sổ kho kế toán, chỉ số lượng); cầu nối website `open-ketoan-bridge` (chép phiếu KHO01 nội bộ chi nhánh, #63) |
| Trụ cột / tiêu chí | không. Không thêm quyền (dùng `mua-hang:stock-ledger-read` đã có, vé thu ngân đã mang), không migration, không ghi sổ, không đổi khoá website |

## 1. Hiện trạng (rà 26/12)

- Cửa hàng hiện một kho; chi nhánh mới nhiều kho (kho bán mặc định, kho quà KKM, kho hàng lỗi KTL, kho phụ). Shop `local` tính tồn ở website theo kho của dòng sổ website.
- Phiếu nhập kho khác / phiếu xuất kho khác lập ở Kho (KHO08 / KHO09), kiểm kê (KHO02), phiếu xuất điều chỉnh BH06, phiếu mua / trả NCC lập ở Mua hàng **không về website**: kế toán không phát sự kiện kho cho app `tgs-wp`, cũng không có đường đọc theo chứng từ mà vé thu ngân dùng được. Tồn theo kho ở website lệch kế toán.

## 2. Cách làm (đã chốt 30/12)

- **Website kéo, không phát sự kiện** (như phiếu chuyển kho KHO01 nội bộ chi nhánh đã làm): một đường đọc dùng cho cả kéo hằng ngày lẫn chép bù lịch sử; kế toán sập / mất sự kiện thì lần kéo sau tự bù.
- **Đường đọc** `GET /api/v1/purchase/stock-ledger/docs?from=&to=&branchCodes=&sources=` — chi tiết theo chứng từ của MH24, cùng quyền `mua-hang:stock-ledger-read`, **chỉ số lượng** (không giá, không thành tiền).
  - Lọc theo **ngày chứng từ**, tối đa 366 ngày, bắt buộc `branchCodes`; người bị giới hạn chi nhánh được máy chủ ép về phạm vi của mình.
  - Mỗi chứng từ: `docKey`, `docType`, `docNo`, `docDate`, `branchCode`, `source`, `status`, `version`, `lines[]`.
  - Mỗi dòng: `sku`, `name`, `unit` (ĐVT nhỏ nhất), `branchCode`, `warehouseCode` (trống = kho mặc định chi nhánh), `qty` **có dấu theo ĐVT nhỏ nhất** (nhập +, xuất −), `kind`.
  - Dòng đọc từ sổ kho đang hiệu lực. Chứng từ huỷ / chờ duyệt / đã bị phiếu điều chỉnh thay: vẫn trả đầu phiếu, `lines: []` (website xoá bản sao).
- **Nguồn trả về** (`sources`, mặc định tất cả):

| Nguồn | Khoá chứng từ | Gồm |
|---|---|---|
| `kho` | `kho:nk:`, `kho:xk:` | phiếu nhập / xuất kho khác lập ở Kho |
| `kiem-ke` | `erp:kk:` | chênh lệch kiểm kê; hàng kém / mất phẩm chất chuyển sang kho cách ly |
| `xuat-dieu-chinh` | `xuat-dieu-chinh:` | phiếu xuất điều chỉnh BH06 |
| `mua-hang` | `mh:` | phiếu nhập mua, trả NCC, nhận quà lập ở Mua hàng |

- **Không trả** (đã có đường chép riêng / website là nơi lập): `btsoft:` (chứng từ website gửi sang), `erp:ck:` (chuyển kho KHO01), `phieu-ban:` / `pos:` (phiếu bán / trả).
<!-- [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-151: chốt hai phần chờ chốt (Võ Hoàng 30/12/2026) (đóng góp) -->
- **Đã chốt 30/12/2026** (Võ Hoàng, làm ở [NT-BH-151](NT-BH-151-du-lieu-km-website.md)): cân tồn đầu kỳ `khoi-dau:can-ton:` **không trả** (website có tồn lịch sử riêng, chép về dễ cộng hai lần, cầu nối không chép); ghép mã `mua-hang.ghep-ma:` trả khi **ghi rõ** `sources=ghep-ma` (nguồn tuỳ chọn, mặc định không trả — cầu nối chỉ chép khi website biết cả hai mã).

## 3. Kiểm thử nghiệm thu

Chi nhánh `N150` bốn kho: `N150-BAN` (kho bán, mặc định), `N150-KKM`, `N150-PHU`, `N150-CL` (cách ly); chi nhánh `N151` riêng. Mã `N150-SUA` (Hộp, Thùng = 24 Hộp).

| # | Tình huống | Kết quả mong đợi |
|---|---|---|
| 1 | Phiếu nhập kho 10 Hộp vào kho bán, duyệt | một chứng từ nguồn `kho`, dòng `N150-BAN` +10, ĐVT Hộp |
| 2 | Nhập 5 vào kho phụ; phiếu xuất 2 từ kho phụ, duyệt | dòng `N150-PHU` −2 |
| 3 | Nhập 6 vào KKM; kiểm kê KKM đếm 4, kém phẩm chất 1, ghi nhận | `erp:kk:<id>:dc`: KKM −2; `erp:kk:<id>:cl`: KKM −1, CL +1. Cộng dòng theo kho = sổ kho kế toán: BAN 10, PHU 3, KKM 3, CL 1 |
| 4 | Phiếu nhập chưa duyệt | có đầu phiếu, trạng thái khác `posted`, không dòng |
| 5 | Huỷ phiếu xuất ở #2 | `status = cancelled`, không dòng |
| 6 | Điều chỉnh phiếu nhập #1 (10 → 9), duyệt | phiếu cũ không dòng; phiếu điều chỉnh BAN +9 |
| 7 | Phiếu ở N151; chứng từ `btsoft:` gửi vào N150; lọc `sources=kiem-ke`; lọc một ngày | N151 không lẫn; `btsoft:` không trả; chỉ hai chứng từ `erp:kk:`; chỉ phiếu đúng ngày |
| 8 | Thiếu chi nhánh / nguồn lạ / ngày ngược / quá 366 ngày | 400 |
| 9 | Vé thu ngân chỉ `mua-hang:stock-ledger-read`; vé chỉ `pos:sell` | đọc được, không trường tiền; 403 |

## 4. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 30/12/2026, thử trên máy local (CSDL test riêng) |
| Bản code (commit) | nhánh `feat/nt-bh-150-so-kho-chung-tu` |
| Test tự động | `apps/api/test/nt-bh-150-so-kho-chung-tu.test.ts` |

| # | Mong đợi | Phần mềm | Chênh |
|---|---|---|---|
| 1–3 | dòng theo kho, cộng = sổ kho kế toán | đúng | 0 |
| 4–6 | chờ duyệt / huỷ / bị điều chỉnh: không dòng | đúng | 0 |
| 7 | không lẫn chi nhánh, không `btsoft:`, lọc nguồn / ngày | đúng | 0 |
| 8–9 | 400; vé thu ngân đọc được, thiếu quyền 403 | đúng | 0 |

- 9/9 đạt. Thử đột biến: bỏ lọc nguồn theo khoá chứng từ → ca #7 đỏ.
- Bộ liên quan chạy lại đạt: `phan-quyen-mua-hang`, `phan-kho`, `kiem-ke-kho`, `bl-13-luong-khong-gia`, `phan-quyen-module`, `sec-08-ve-pos-chi-nhanh`, `phan-he`, `phan-quyen-dang-ky`, `phan-quyen-gac-bao-cao-man`, `uar-main`, `nt-bh-053-the-kho-pos`. `permissions.test.ts` đỏ 2 ca có sẵn trên dev (chạy lại trên dev chưa sửa cũng đỏ).

## 5. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 6. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 30/12/2026 | Tạo phiếu, Võ Hoàng chốt cách làm (kéo, nguồn trả về, phần chờ chốt) |
| 30/12/2026 | Chốt hai phần chờ chốt: cân tồn đầu kỳ không trả; ghép mã là nguồn tuỳ chọn `ghep-ma` (NT-BH-151) |
