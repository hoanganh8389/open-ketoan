# NT-BH-113 · Bill máy bán: logo + website chung (BH17), tên shop + SĐT mỗi shop, bỏ QR hoá đơn
<!-- [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-113: tạo phiếu theo góp ý thử 10/12 (mục 4), code local chờ thử (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH17 Cài đặt bán hàng (module `pos`); máy bán POS (bill in, màn Cài đặt) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, góp ý thử 10/12/2026 (mục 4) và chốt 10/12 (tên + SĐT shop sửa ở máy bán) |
| Ngày tạo | 10/12/2026 |
| Trạng thái | **Chờ chốt** — code + test xong trên máy local 10/12/2026; chờ Hoàng thử |
| Liên quan | NT-BH-078 (QR xem hoá đơn trên bill, open-pos — nay bỏ khỏi bill) |
| Trụ cột / tiêu chí | Không đổi sổ / bút toán. Không migration. Hai khoá cài đặt mới của module pos (`affectsPosting: false`). Áp dụng cả TGS và Ớt Chuông |

## 1. Hiện trạng

- Bill in cố định "1900 636605 | thegioisua.com" ở đầu và "Hotline / Đặt hàng trực tuyến" ở cuối — không sửa được; Ớt Chuông in nhầm số / web của TGS.
- Màn Cài đặt máy bán có ô Tên shop / SĐT / Giờ mở cửa nhưng bill không đọc.
- Bill có QR xem hoá đơn điện tử + câu hướng dẫn; có dòng "Số lượng mặt hàng"; "Trong đó thuế GTGT" nằm dưới TỔNG THANH TOÁN.

## 2. Cách làm

1. **BH17 khối ⑦ "Bill máy bán"** (kế toán, quyền `settings:write`): hai ô chung cả công ty
   - `bizcity.pos.receipt_logo_url` — đường dẫn ảnh logo (http/https hoặc /…; giá trị khác bị bỏ), có xem trước;
   - `bizcity.pos.receipt_website` — website / trang Facebook (một dòng).
   - Máy bán đọc qua `GET /api/v1/m/pos/bootstrap` → `receipt: { logoUrl, website }`; trống = không in.
2. **Tên shop + SĐT (+ giờ mở cửa)**: mỗi shop tự sửa ở màn **Cài đặt** của máy bán (nhân viên làm được, không vào kế toán). Tên trống → in tên chi nhánh; SĐT trống → không in. Bỏ số / web mặc định cố định.
3. **Bill**:
   - đầu bill: **logo** trên cùng → tên shop → "SĐT | website" → địa chỉ → giờ mở cửa; cuối bill bỏ dòng Hotline / Đặt hàng trực tuyến;
   - bỏ QR xem hoá đơn và câu "Quét mã để xem / tải hoá đơn điện tử…";
   - bỏ dòng "Số lượng mặt hàng"; "Trong đó thuế GTGT" → **"Thuế GTGT"**, đứng **trên** TỔNG THANH TOÁN;
   - lệnh in chờ logo tải xong (tối đa 3 giây) rồi mới đo khổ giấy; logo lỗi thì ẩn.
   - Máy bán không nối kế toán: logo / website lấy ở màn Cài đặt máy bán như trước.

## 3. Kiểm thử nghiệm thu

Test tích hợp `apps/api/test/nt-bh-113-bill-logo-website.test.ts` (3 ca, qua 10/12):

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Chưa khai → bootstrap `receipt` trống | Qua |
| T2 | BH17 ghi logo + website → bootstrap trả đúng | Qua |
| T3 | Logo không phải đường dẫn ảnh (vd `javascript:…`) → bỏ, website vẫn trả | Qua |
| Máy bán | Bill: thứ tự dòng tổng, đầu bill logo / tên / "SĐT \| website", không in số cố định, không in QR; nguồn tên / SĐT / logo / website | Qua (main 1133 test, Ớt Chuông 1138 test) |

Thử trên máy local: BH17 khối ⑦ nhập logo + website → máy bán màn Cài đặt nhập tên shop + SĐT → bán một đơn, xem / in bill.

## 4. Chờ chốt

- Hoàng thử trên máy local; OK thì mở PR (open-ketoan vào dev; open-pos main + ot-chuong).
