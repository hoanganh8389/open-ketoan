# NT-MH-030 · Giá mua khai bằng 0 có chủ đích: lập được đơn đặt, phiếu nhập; cảnh báo lệch giá không "Infinity%"
<!-- [2026-11-30 kiennt] NGHIEM-THU — tạo phiếu theo yêu cầu người dùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | Đơn đặt hàng, Phiếu nhập mua (form chứng từ mua hàng); kiểm tra chứng từ khi gửi duyệt / duyệt |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 30/11/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Yêu cầu

Hợp đồng / giá mua của NCC khai giá **= 0** là **có chủ đích**: hàng mua thật giá 0đ, không phải hàng tặng, cũng không phải "chưa khai giá". Hiện đơn đặt coi giá 0 như chưa khai giá:
- ô đơn giá báo đỏ "chưa thiết lập giá ở hợp đồng";
- không Ghi / Gửi duyệt / Duyệt được ("Có dòng hàng mua chưa thiết lập giá…", "Chưa có dòng hàng mua có đơn giá — tổng tiền 0");
- máy chủ cũng chặn (`price_missing`, `no_buy_line`).

Sửa:
1. **Giá khai = 0 là có giá.** Dòng hàng mua giá 0 hợp lệ khi giá mua thoả thuận (hợp đồng / giá mua NCC, đúng ngày, đơn vị, ĐVT) **khai đúng bằng 0**. Đơn / phiếu toàn hàng giá 0 cũng lập được.
2. **Chưa khai giá (ô giá trống) vẫn chặn** như cũ.
3. Ô đơn giá trên đơn đặt hiện **0** (rê chuột: "khai giá 0đ có chủ đích"), không báo đỏ.
4. Phiếu nhập gõ đơn giá 0 cho mã có giá thoả thuận 0 thì **vẫn là hàng mua**, không tự đổi thành hàng tặng. Mã không khai giá 0 thì vẫn theo quy ước cũ: giá 0 = hàng tặng.
5. **Cảnh báo lệch giá so với lần nhập gần nhất**: lần trước giá 0 thì không chia cho 0 nữa (trước đây báo "Infinity%"). Lần này cũng 0 thì không báo; lần này khác 0 thì báo "lệch lần nhập gần nhất (0đ / ĐVT, phiếu, ngày)", không ghi %.
6. **Lệch giá thoả thuận**: giá thoả thuận 0đ mà phiếu ghi giá khác 0 thì cảnh báo "lệch giá thoả thuận 0đ". Trước đây không báo.
7. **Hiện số 0** (bổ sung 30/11): dòng hàng mua giá 0 ghi **0**, không để trống, cả khi xem phiếu đã duyệt lẫn khi sửa. Áp cho các cột Đơn giá, Đơn giá gồm thuế, Thành tiền chưa thuế, Tiền thuế, Thành tiền gồm thuế, cột so Giá hợp đồng, và khung *Giá mua* của Trợ lý (Đơn giá phiếu này, Giá đã thoả thuận, Giá khai gốc, đơn giá các lần nhập trước). Dòng hàng tặng vẫn để trống như cũ.

**Ghi sổ (đã chạy thử trên lõi trước khi mở):** lõi nhận chứng từ nhập mua có dòng 0đ và cả phiếu 0đ, trạng thái `posted`.
- Bút toán Nợ 1561 / Có 3312, thuế 1331 bằng 0.
- Thẻ kho ghi đủ **số lượng, giá trị 0** → giá vốn bình quân giảm, như hàng nhận không mất tiền.
- Lưu ý: dòng 0đ để lại các dòng sổ **0 / 0** trong bút toán, nên sổ chi tiết có thể có dòng số tiền 0.
- Công nợ NCC không tăng.

**Ảnh hưởng cần biết:** báo cáo mua hàng tính **số lượng** của hàng giá 0, tiền 0. Chỉ tiêu theo số lượng (thưởng doanh số, mua X tặng Y) có tính các dòng này.

## 2. Phạm vi

| Tệp | Thay đổi |
|---|---|
| `modules/mua-hang/domain/src/engine.ts` | `checkDoc`: dòng mua giá 0 hợp lệ khi giá thoả thuận khai = 0 (`price_missing`, `no_buy_line`); `price_last` không chia cho 0; `price_fixed` báo khi thoả thuận 0đ mà phiếu khác 0 |
| `apps/web/src/phan-he/mua-hang/chung-tu/PhieuMuaForm.tsx` | Cùng quy tắc ở kiểm tra trên màn; ô đơn giá đơn đặt hiện 0; phiếu nhập gõ 0 cho mã khai giá 0 vẫn là hàng mua |
| `apps/api/test/nt-mh-030-gia-mua-bang-0.test.ts` | Test mới |

Không migration: giá mua đã phân biệt trống (`NULL`) và `0`.

## 3. Kết quả mong đợi

| # | Thao tác | Mong đợi |
|---|---|---|
| 1 | Khai giá mua NCC cho mã G0A = 0; lập đơn đặt G0A 12 lon | Đơn hiện giá 0, không lỗi "chưa có đơn giá" / "tổng tiền 0" |
| 2 | Lập đơn với mã G0C chưa khai giá | Vẫn chặn `price_missing` |
| 3 | Duyệt đơn; lập phiếu nhập từ đơn, duyệt | Duyệt được; chứng từ vào sổ, bút toán 0đ, thẻ kho G0A +12 lon giá trị 0 |
| 4 | Phiếu nhập mới G0A giá 0 (lần trước 0) | Không cảnh báo lệch giá lần trước |
| 6 | Mở đơn DH26110014 và phiếu nhập NM26110005 đã duyệt (hàng mua giá 0) | Đơn giá, Thành tiền, Tiền thuế, Thành tiền gồm thuế đều ghi 0; Trợ lý ghi Đơn giá phiếu này 0, Giá đã thoả thuận 0 |
| 5 | Phiếu nhập mới G0A giá 1.000 (lần trước 0, thoả thuận 0) | Cảnh báo lệch lần nhập gần nhất "0đ", lệch giá thoả thuận "0đ"; không có "Infinity" / "NaN" |

## 4. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 30/11/2026, test API trên CSDL test mới |
| Bản code (commit) | nhánh `feat/nt-mh-030-gia-mua-bang-0` |
| Chạy thử lõi trước khi sửa | Nạp thẳng chứng từ nhập mua: (a) 10 × 100.000 + 5 × 0đ → `posted`, Nợ 1561 100.000 / Có 3312, thẻ kho 5 lon tiền 0; (b) cả phiếu 7 lon 0đ → `posted`, dòng sổ 0 / 0, thẻ kho 7 lon tiền 0 |
| Test tự động | `nt-mh-030-gia-mua-bang-0.test.ts` **3/3 đạt** (bước 1–5). Bỏ phần sửa ở engine thì cả 3 test đều lỗi, nên test bắt đúng lỗi |
| Hồi quy | 37 tệp test mua hàng / hợp đồng: 360 đạt, 1 lỗi `phu-luc-hop-dong` — **lỗi có sẵn trên dev** (chạy lại trên code gốc vẫn lỗi: sửa thẳng hợp đồng đã duyệt bị chặn, phải qua Phụ lục) |
| Typecheck | web / api sạch (sau khi build lại `@ketoan/contracts`, `@bizcity/mua-hang-domain` trên máy) |
| Giao diện | Bước 6 **đạt** trên DB local (đơn DH26110014, phiếu nhập NM26110005 người dùng đã lập): cả hai ghi `Đơn giá chưa thuế=0 · Thành tiền chưa thuế=0 · Tiền thuế=0 · Thành tiền gồm thuế=0`; Trợ lý ghi Đơn giá phiếu này 0, Giá đã thoả thuận 0 |

## 5. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 6. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 30/11/2026 | Tạo theo yêu cầu (giá mua hợp đồng = 0 có chủ đích — trường hợp 2: hàng mua thật giá 0) |
| 30/11/2026 | Bổ sung: dòng hàng mua giá 0 hiện số 0 (không để trống) ở màn xem và màn sửa |
