# NT-DM-029 · Khoản mục chi phí "trực tiếp shop / chi phí chung" và đơn vị chịu chi phí
<!-- [2026-12-15 02:30 PM kiennt] NT-DM-029 — tạo phiếu (nháp): khoản mục chi phí gắn một TK 641/642 và cờ trực tiếp shop / chi phí chung; chứng từ chi phí bắt buộc đơn vị + khoản mục; chặn khoản mục trực tiếp ghi vào đơn vị cấp trên; báo cáo chi phí chưa gắn đơn vị — đầu vào của NT-KT-001 (đóng góp) -->
<!-- [2026-12-15 06:30 PM kiennt] NT-DM-029 — chốt phiếu (dùng đề xuất, ghi chỗ đổi: không chặn lúc ghi, kế toán trưởng chấp nhận dòng), ghi thiết kế đã làm và kết quả chạy (đóng góp) -->
<!-- [2026-12-16 09:00 AM kiennt] NT-DM-029 — đổi mã từ NT-DM-028 (mã đó đã dùng cho giá bán tự động theo chi nhánh trên dev), migration 0251 → 0252 (đóng góp) -->
<!-- [2026-12-15 03:25 PM kiennt] NT-DM-029 — khớp tài liệu với bản đã làm: bỏ chữ "chặn / ghi đè" còn sót (chốt #3), báo cáo nằm ở thẻ ACC11, cách nhập đơn vị + khoản mục trên phiếu chi; ghi kết quả test giao diện (đóng góp) -->

| | |
|---|---|
| Phân hệ | Danh mục › Khoản mục (ACC24); Kế toán tổng hợp (kiểm chứng từ chi phí) |
| Màn hình | **ACC24 Khoản mục** (thêm cột / ô); các form chứng từ có dòng chi phí 641 / 642; báo cáo **Chi phí chưa gắn đơn vị** (thẻ của màn ACC11 Phân bổ chi phí chung) |
| Bộ phận yêu cầu | Phòng kế toán (kế toán quản trị, kế toán trưởng) |
| Ngày tạo | 15/12/2026 |
| Trạng thái | Đã chốt (15/12/2026) — đã làm, chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

Nguồn yêu cầu: tài liệu nghiệp vụ "Phân bổ chi phí theo đơn vị và hạng shop", mục 2 (bước thiết lập, tập hợp chi phí), mục 3 bước 1.4 và 2, mục 6 báo cáo 5, mục 7 "Danh mục khoản mục chi phí".

## 0. Cần chốt trước khi code

| # | Câu hỏi | Đề xuất | Chốt |
|---|---|---|---|
| 1 | Khoản mục gắn **một** tài khoản hay một **nhóm** tài khoản (vd khoản mục "Thuê cửa hàng" chỉ 64172)? | Một tài khoản chi tiết như tài liệu ("một khoản mục chỉ một tài khoản"); khoản mục cha để gom báo cáo | Như đề xuất (khoản mục cha chưa gom báo cáo trong phiếu này) |
| 2 | Khoản mục **không** gắn tài khoản (khoản mục dùng cho 627, 811…) có còn dùng được không? | Được. Cờ trực tiếp / chung và quy tắc chặn chỉ áp cho khoản mục có tài khoản đầu 641 / 642 | Như đề xuất |
| 3 | Chặn "khoản mục trực tiếp ghi vào cấp trên" là **chặn** hay **cảnh báo**? | Chặn, như tài liệu. Kế toán trưởng có quyền ghi đè từng dòng, có lý do, ghi nhật ký | **Đổi so với đề xuất**: lõi chưa có chỗ kiểm dòng trước khi ghi sổ cho mọi loại chứng từ, nên **không chặn lúc ghi**. Dòng sai hiện ở báo cáo "Chi phí chưa gắn đơn vị"; kế toán trưởng **chấp nhận** từng dòng có lý do (thay cho "ghi đè"); bộ chạy phân bổ từ chối khi còn dòng chưa xử lý. Chặn lúc ghi → đề xuất lõi (mục 8) |
| 4 | Báo cáo "Chi phí chưa gắn đơn vị" có **chặn khoá sổ** không? | Có, như tài liệu. Cần thêm điều kiện vào bước khoá kỳ của lõi → đề xuất lõi (mục 8). Trong lúc chờ: bộ chạy phân bổ (NT-KT-001) từ chối chạy khi báo cáo còn dòng | Như đề xuất (chặn khoá sổ là đề xuất lõi; bộ chạy phân bổ từ chối khi báo cáo còn dòng chưa xử lý) |
| 5 | Chứng từ cũ trước ngày áp dụng (chưa có khoản mục) xử lý thế nào? | Không chặn chứng từ đã ghi; chỉ hiện trong báo cáo từ kỳ áp dụng. Có ngày bắt đầu áp dụng trong cài đặt | **Đổi**: không làm cài đặt ngày áp dụng — báo cáo theo kỳ chọn, chứng từ kỳ trước không hiện. Kỳ cũ có dòng sai thì kế toán trưởng chấp nhận hàng loạt |

## 1. Mục đích quản trị
Mọi chi phí bán hàng và quản lý phải biết **đơn vị nào chịu** và **thuộc khoản mục nào** ngay lúc nhập. Có vậy bộ chạy phân bổ (NT-KT-001) mới tách được:
- chi phí **trực tiếp** của shop (thuê mặt bằng, lương nhân viên shop, điện nước đồng hồ riêng): ghi thẳng vào shop, không đi qua phân bổ;
- chi phí **chung** của chi nhánh / HO: ghi vào đơn vị đó, cuối kỳ chia xuống shop.

Kế toán quản trị dùng cuối kỳ để rà chứng từ thiếu thông tin trước khi chạy phân bổ và khoá sổ.

## 2. Phạm vi

**Làm:**
1. **ACC24 Khoản mục** thêm 2 thông tin cho mỗi khoản mục:
   - **Tài khoản chi phí**: một tài khoản chi tiết đầu 641 hoặc 642 (để trống được, xem chốt #2).
   - **Loại phân bổ**: `Trực tiếp shop` / `Chi phí chung`. Bắt buộc khi đã chọn tài khoản 641 / 642.
   - Danh sách thêm 2 cột tương ứng, lọc được theo loại.
2. **Kiểm chứng từ chi phí** — theo chốt #3, phát hiện ở báo cáo mục 3, không chặn lúc ghi (mọi chứng từ có dòng Nợ 641 / 642: phiếu chi, ủy nhiệm chi, phiếu kế toán, hoá đơn dịch vụ mua vào, bút toán lương, phân bổ TK 242, khấu hao):
   - Dòng Nợ 641 / 642 **bắt buộc có khoản mục**. Dùng cơ chế "Theo dõi chi tiết theo" khoản mục của tài khoản đã có (Danh mục › Hệ thống tài khoản), không viết lại.
   - Khoản mục phải **khớp tài khoản** của dòng: khoản mục gắn 64172 thì dòng phải ghi 64172.
   - Khoản mục **Trực tiếp shop** mà đơn vị của chứng từ **không phải Cửa hàng** (HO, chi nhánh, kho) → hiện ở báo cáo mục 3 (chốt #3: không chặn lúc ghi).
   - Đơn vị của dòng là ô **"Chi nhánh lập chứng từ"** của chứng từ. Cột "Đơn vị" trên lưới hạch toán là chiều bộ phận, không dùng cho phân bổ. Cột "Khoản mục CP" của phiếu chi / phiếu thu ẩn sẵn, bật ở nút **Cột**.
3. **Báo cáo "Chi phí chưa gắn đơn vị"** (thẻ của màn ACC11 Phân bổ chi phí chung): theo kỳ, liệt kê dòng Nợ 641 / 642:
   - thiếu khoản mục;
   - khoản mục chưa khai tài khoản / loại phân bổ;
   - khoản mục không khớp tài khoản;
   - khoản mục trực tiếp shop nằm ở đơn vị không phải cửa hàng;
   - đơn vị là cửa hàng đã đóng / ngừng hoạt động trong kỳ.
   Mỗi dòng mở được chứng từ gốc (bấm đúp). Dòng kế toán trưởng đã chấp nhận vẫn hiện, mờ, kèm lý do và không còn chặn chạy phân bổ.
4. **Tổng hợp theo đơn vị và loại**: thẻ thứ hai của báo cáo trên: mỗi đơn vị có tổng chi phí trực tiếp, tổng chi phí chung, tổng chưa phân loại. Đây là số đầu vào bộ chạy phân bổ sẽ dùng.
5. **Hàm dùng chung** `chiPhiTheoDonVi(kỳ)` trả về chi phí 641 / 642 theo đơn vị × khoản mục × loại. NT-KT-001 gọi lại hàm này.

**Không làm trong phiếu này:**
- Chạy phân bổ, bút toán phân bổ, P&L shop (NT-KT-001).
- Cây đơn vị có ngày hiệu lực.
- Phân bổ theo tiêu thức khác (số thùng, giờ công…), mục 9 tài liệu.

## 3. Khai báo trước
- Cơ cấu tổ chức có HO → chi nhánh Bắc, Nam → shop (đơn vị loại "Cửa hàng"), như NT-DM-023.
- Tài khoản 641 / 642 chi tiết đã tích "Theo dõi chi tiết theo: Khoản mục chi phí" (mức bắt buộc).
- Người thao tác: kế toán (nhập chứng từ), kế toán trưởng (chấp nhận dòng, xem báo cáo).

## 4. Các bước thao tác
1. ACC24: khai 6 khoản mục ở mục 5.
2. Thử khai khoản mục KM-THUE gắn tài khoản 131 → bị chặn (chỉ 641 / 642).
3. Lập phiếu chi đơn vị **BAC-01** (cửa hàng): Nợ 64172 / Có 1111, 30.000.000, khoản mục KM-THUE → ghi được.
4. Lập phiếu chi đơn vị **CN-BAC** (chi nhánh): Nợ 64172 / Có 1111, 25.000.000, khoản mục KM-THUE → ghi được (chốt #3: không chặn lúc ghi); báo cáo **Chi phí chưa gắn đơn vị** có dòng "Khoản mục trực tiếp shop ở đơn vị không phải cửa hàng".
5. Đăng nhập kế toán trưởng, ở báo cáo tích dòng bước 4, bấm **Chấp nhận**, nhập lý do "Thuê văn phòng chi nhánh tạm ghi KM-THUE" → dòng hiện mờ kèm lý do, không còn chặn chạy phân bổ; nhật ký có dòng chấp nhận.
6. Lập phiếu chi CN-BAC: Nợ 64183 / Có 1121, 12.000.000, khoản mục KM-MKT → ghi được.
7. Lập phiếu kế toán HO: Nợ 64278 / Có 3388, 8.000.000, **không** chọn khoản mục → tài khoản đã tích "Theo dõi chi tiết: Khoản mục" mức bắt buộc thì bị chặn (cơ chế có sẵn); chưa tích thì ghi được và báo cáo có dòng "Thiếu khoản mục".
8. Lập phiếu chi HO: Nợ 64278 / Có 1111, 5.000.000, chọn khoản mục KM-THUE (gắn 64172) → ghi được; báo cáo có dòng "Khoản mục không khớp tài khoản" (và "trực tiếp shop ở đơn vị không phải cửa hàng").
9. Mở báo cáo **Chi phí chưa gắn đơn vị** tháng 11/2026, đối chiếu mục 6.

## 5. Số liệu đầu vào

**Khoản mục:**

| Mã | Tên | Tài khoản | Loại phân bổ |
|---|---|---|---|
| KM-THUE | Thuê cửa hàng | 64172 | Trực tiếp shop |
| KM-LUONG-SHOP | Lương nhân viên shop | 64111 | Trực tiếp shop |
| KM-DIEN | Điện nước, internet shop | 64173 | Trực tiếp shop |
| KM-MKT | Quảng cáo, sự kiện | 64183 | Chi phí chung |
| KM-LUONG-QL | Lương bộ phận quản lý | 64211 | Chi phí chung |
| KM-QL-KHAC | Chi phí quản lý khác | 64278 | Chi phí chung |

**Chứng từ tháng 11/2026 (ngoài các bước ở mục 4):**

| Đơn vị | Tài khoản | Khoản mục | Số tiền |
|---|---|---|---|
| BAC-02 | 64111 | KM-LUONG-SHOP | 18.000.000 |
| NAM-01 | 64173 | KM-DIEN | 3.500.000 |
| HO | 64211 | KM-LUONG-QL | 120.000.000 |
| HO | 64278 | KM-QL-KHAC | 5.000.000 (sửa từ bước 8 thành đúng khoản mục) |
| CN-NAM | 64183 | KM-MKT | 9.000.000 |
| HO | 64183 | — (chứng từ kỳ trước, ngày 28/10) | 4.000.000 |

## 6. Kết quả mong đợi

**Trên màn hình:**

| Mục | Mong đợi |
|---|---|
| ACC24 | 6 khoản mục có cột Tài khoản, Loại phân bổ; lọc "Trực tiếp shop" ra 3 dòng |
| Bước 2 | Chặn đúng lời ở mục 7 #1 |
| Bước 4, 7, 8 | Dòng hiện ở báo cáo với đúng lý do (chốt #3) |
| Bước 5 | Chấp nhận được; dòng hiện lý do, người chấp nhận; nhật ký ghi người, thời điểm, dòng, lý do |

**Báo cáo "Chi phí chưa gắn đơn vị" tháng 11/2026:**

| Chứng từ | Đơn vị | TK | Khoản mục | Số tiền | Lý do hiện |
|---|---|---|---|---|---|
| Phiếu chi bước 4 | CN-BAC | 64172 | KM-THUE | 25.000.000 | Trực tiếp shop ở đơn vị không phải cửa hàng — **đã chấp nhận**: "Thuê văn phòng chi nhánh tạm ghi KM-THUE" |

Phiếu ngày 28/10 không hiện (ngoài kỳ; không có cài đặt ngày áp dụng — chốt #5).

**Thẻ tổng hợp theo đơn vị, tháng 11/2026:**

| Đơn vị | Trực tiếp shop | Chi phí chung | Chưa phân loại |
|---|---|---|---|
| BAC-01 | 30.000.000 | 0 | 0 |
| BAC-02 | 18.000.000 | 0 | 0 |
| NAM-01 | 3.500.000 | 0 | 0 |
| CN-BAC | 25.000.000 (đã chấp nhận) | 12.000.000 | 0 |
| CN-NAM | 0 | 9.000.000 | 0 |
| HO | 0 | 125.000.000 | 0 |

**Bút toán:** không có bút toán mới; chỉ kiểm khi ghi các chứng từ trên (bút toán của chứng từ giữ nguyên như hiện nay).

**Sai số làm tròn chấp nhận:** 0đ.

## 7. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Khoản mục gắn tài khoản không đầu 641 / 642 | Chặn: "Khoản mục phân bổ chỉ gắn tài khoản 641 / 642" |
| 2 | Chọn tài khoản 641 / 642 nhưng để trống Loại phân bổ | Chặn: "Chọn Trực tiếp shop hoặc Chi phí chung" |
| 3 | Đổi tài khoản / loại của khoản mục đã dùng trên chứng từ | Cho đổi, ghi nhật ký (lịch sử danh mục sẵn có); chứng từ cũ không bị sửa, báo cáo tính lại theo giá trị mới |
| 4 | Khoản mục trực tiếp shop, đơn vị là kho tổng | Hiện ở báo cáo như bước 4 (không phải cửa hàng). Bộ phận online khai loại Cửa hàng thì theo #5 |
| 5 | Khoản mục trực tiếp shop, đơn vị là cửa hàng đã tích "Không nhận phân bổ chi phí chung" | Cho ghi (chi phí trực tiếp của chính đơn vị đó) |
| 6 | Kế toán thường chấp nhận dòng | Không thấy nút; gọi API thì chặn: không đủ quyền (cần `ke-toan:allocation-approve`) |
| 7 | Phân bổ TK 242 (ACC31) / khấu hao ra dòng Nợ 641 / 642 không có khoản mục | Thẻ tài sản / CCDC / CPTT đã có khoản mục thì mang sang; thiếu thì hiện trong báo cáo, không chặn bút toán tự động |
| 8 | Bỏ ghi chứng từ đã nằm trong báo cáo | Dòng biến mất khỏi báo cáo |

## 8. Thiết kế đã làm
- **Khoản mục**: tài khoản và loại phân bổ lưu ở `dimensions.extra` của khoản mục (`{ account, allocation: 'direct' | 'shared' }`).
  - Kiểm ở lệnh lưu danh mục `apps/api/src/modules/dimensions/dimension.routes.ts`: chỉ tài khoản chi tiết 641 / 642; có tài khoản thì bắt buộc loại.
  - ACC24 thêm hai ô và hai cột; lọc theo loại bằng hàng lọc của lưới.
- **Chấp nhận dòng** (thay ghi đè, chốt #3): bảng `cost_allocation_exceptions` (migration 0252, chung với NT-KT-001), ghi nhật ký kiểm toán.
- **Hàm dùng chung** `chiPhiTheoDonVi(kỳ)` và `chiPhiChuaGanDonVi(kỳ)` ở `apps/api/src/phan-he/ke-toan/phan-bo-chi-phi.ts`. NT-KT-001 lấy nguồn từ đây.
- **API**:
  - `GET /api/v1/ke-toan/chi-phi-chua-gan-don-vi` (tham số kỳ `ky`)
  - `POST /api/v1/ke-toan/chi-phi-chua-gan-don-vi/chap-nhan`
  - `POST /api/v1/ke-toan/chi-phi-chua-gan-don-vi/bo-chap-nhan`
  - `GET /api/v1/ke-toan/chi-phi-theo-don-vi` (tham số kỳ `ky`)
- **Web**: hai thẻ "Chi phí chưa gắn đơn vị" và "Chi phí theo đơn vị" của màn ACC11, chữ qua `t()`.
- **Đề xuất lõi (A)**, chưa làm:
  - móc kiểm dòng chứng từ trước khi ghi sổ dùng chung cho mọi loại chứng từ, để chặn ngay lúc ghi;
  - điều kiện khoá kỳ "không còn chi phí chưa gắn đơn vị".
- **Silk**: chưa tra được (máy chưa có `../bizcity-platform` bản có Silk); ghi `NOT_FOUND` vào PR.

## 9. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 15/12/2026 (local, DB test) |
| Bản code (commit) | nhánh `feat/nt-kt-001-phan-bo-chi-phi-chung` (chưa commit) |
| Test tự động | `apps/api/test/nt-dm-029-khoan-muc-phan-bo.test.ts`: 4 / 4 đạt |
| Tiêu chí lên mức | không |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| ACC24 khai / chặn | chặn TK ngoài 641 / 642, TK tổng hợp, thiếu loại; lọc "Trực tiếp shop" 3 dòng | như mong đợi | 0 | |
| Báo cáo chưa gắn đơn vị | CN-BAC 64172 KM-THUE 25.000.000 đã chấp nhận; phiếu 28/10 không hiện | như mong đợi; thêm dòng thiếu khoản mục / không khớp / kho tổng khi có | 0 | chốt #3 |
| Kế toán thường chấp nhận | bị chặn | 403 | 0 | |
| Tổng theo đơn vị | như bảng mục 6 | như mong đợi theo dữ liệu test | 0 | |
| Test giao diện (local, 15/12) | ACC24 thêm khoản mục; phiếu chi CN-BAC 64183 KM-MKT; thẻ chưa gắn / theo đơn vị; kế toán trưởng chấp nhận | như mong đợi: chặn thiếu loại phân bổ, ô loại khoá khi chưa chọn tài khoản (có gợi ý), kế toán không thấy nút Chấp nhận, nút Đồng ý khoá khi chưa nhập lý do | 0 | |

## 10. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 11. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 15/12/2026 | Tạo phiếu (nháp) từ tài liệu "Phân bổ chi phí theo đơn vị và hạng shop" |
| 15/12/2026 | Chốt theo đề xuất, đổi #3 (không chặn lúc ghi: báo cáo + kế toán trưởng chấp nhận) và #5 (không cài ngày áp dụng). Làm xong, ghi kết quả chạy |
| 15/12/2026 | Khớp tài liệu với bản đã làm (bỏ chữ chặn / ghi đè còn sót, chỗ đặt báo cáo, cách nhập đơn vị và khoản mục); thêm kết quả test giao diện |
| 16/12/2026 | Đổi mã NT-DM-028 → NT-DM-029 (NT-DM-028 đã dùng cho giá bán tự động theo chi nhánh), migration 0251 → 0252 |
