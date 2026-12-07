# NT-BH-095 · Xuất điều chỉnh: ô kho gợi ý khi mở form theo quy tắc kho bán, không tự chọn kho đầu tiên (việc còn lại của NT-BH-093 T2)
<!-- [2026-12-07 08:56 AM Võ Hoàng] NGHIEM-THU — NT-BH-095: tạo phiếu, Đã chốt (Hoàng 04/12, theo NT-BH-093 T2): gợi ý kho khi mở form dùng cùng quy tắc kho bán, chi nhánh không xác định được kho bán thì để trống (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — xuất điều chỉnh (module `xuat-dieu-chinh`, NT-BH-054) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) — việc còn lại ghi ở [NT-BH-093](NT-BH-093-ton-kho-chua-phan-kho.md) §5 "Chênh lệch / lưu ý" |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — Võ Hoàng chốt 04/12/2026 (NT-BH-093 T2: không tự chọn kho đầu tiên, dùng cùng quy tắc kho bán như module `pos`); code + test xong 07/12/2026 (§5) |
| Liên quan | [NT-BH-093](NT-BH-093-ton-kho-chua-phan-kho.md), [NT-BH-054](NT-BH-054-xuat-dieu-chinh-quy-ket-chuyen-tien-o-pos.md), [NT-BH-028](NT-BH-028-qua-theo-kho-khuyen-mai.md) |
| Trụ cột / tiêu chí | không sửa sổ / chứng từ; không đổi khuôn dữ liệu trả về (`defaultWarehouse` vẫn `string \| null`) |

## 1. Hiện trạng

- NT-BH-093 đã sửa **kiểm tồn** theo quy tắc kho bán (`saleWarehouse`: kho mặc định đang dùng → không có thì kho đang dùng duy nhất → còn lại không có kho bán).
- Riêng màn mở form `GET /api/v1/m/xuat-dieu-chinh/danh-muc` (`api/actions/danh-muc-get.ts`) vẫn gợi ý `defaultWarehouse` = kho mặc định, **không có thì kho đầu danh sách**. Chi nhánh có nhiều kho, không kho nào đặt mặc định (vd CN03: `CN03-AKM` kho quà đứng trước `CN03-K1` theo mã) → form mở sẵn **kho quà**; thu ngân không để ý thì lập phiếu xuất ở kho quà.

## 2. Cách làm (đã chốt)

| # | Việc | Chốt |
|---|---|---|
| K1 | Gợi ý kho khi mở form | `defaultWarehouse` = kho bán theo `saleWarehouse` (cùng hàm đang dùng kiểm tồn). Không xác định được kho bán → `null`: ô kho để trống, người lập tự chọn (form đã xử lý `null`) |
| K2 | Không đổi | Danh sách kho trả về giữ nguyên (vẫn chọn được kho quà); kiểm tồn khi lưu giữ nguyên như NT-BH-093 |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Mở form ở chi nhánh có kho mặc định (CN02: `CN02-K1` mặc định + `CN02-KKM` kho quà) | Ô kho sẵn `CN02-K1` |
| Mở form ở chi nhánh nhiều kho, không kho mặc định, kho quà đứng đầu theo mã (CN03: `CN03-AKM`, `CN03-K1`) | Ô kho **trống** (không phải `CN03-AKM`); danh sách vẫn có cả hai kho |
| Mở form ở chi nhánh một kho, không cờ mặc định (CN04: `CN04-K1`) | Ô kho sẵn `CN04-K1` |
| Chi nhánh chưa có kho | Ô kho trống |

## 4. Ngoài phạm vi

- Đặt kho mặc định cho chi nhánh (khai ở danh mục kho).
- Lỗi kiểu `'PUT'` ở test NT-BH-093 — Johnny đã sửa ở `fix/cong-rc1` (PHAT-HANH-0.3.0 · CONG-RC1).

## 5. Kết quả chạy
<!-- [2026-12-07 09:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-095: kết quả chạy (đóng góp) -->

Chạy trên máy local 07/12/2026 (nhánh `fix/nt-bh-095-xdc-kho-goi-y`, từ `origin/main`).

| Bước §3 | Phần mềm |
|---|---|
| CN02 có kho mặc định | `defaultWarehouse` = `CN02-K1` |
| CN03 nhiều kho, không mặc định | `defaultWarehouse` = `null`; danh sách `CN03-AKM` (kho quà, xếp đầu), `CN03-K1` |
| CN04 một kho | `defaultWarehouse` = `CN04-K1` |
| CN05 chưa có kho | `warehouses` rỗng, `defaultWarehouse` = `null` |

| Bộ test | Kết quả |
|---|---|
| `apps/api/test/nt-bh-095-xdc-kho-goi-y.test.ts` (máy chủ thật, theo §3) | 4 / 4 đạt; chạy trên mã cũ thì §3.2 trượt (gợi ý `CN03-AKM`) |
| `apps/api/test/nt-bh-093-ton-kho-chua-phan-kho.test.ts` | 8 / 8 đạt |
| `modules/xuat-dieu-chinh` | 3 / 3 đạt |

Ghi chú: danh sách kho của module xếp kho quà trước kho thường khi không có kho mặc định (`ORDER BY is_default DESC, is_promo DESC, code`), nên bản cũ gợi ý **kho quà ở mọi chi nhánh nhiều kho chưa đặt mặc định**, không chỉ khi mã kho quà đứng trước.
