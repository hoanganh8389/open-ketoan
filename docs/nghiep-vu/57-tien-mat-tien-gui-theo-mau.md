# 57. Tiền mặt – Tiền gửi: luồng thu, chi theo mẫu tham khảo

Ngày khảo sát: 14/12/2026. Nguồn: phần mềm kế toán mẫu (bản đang dùng thật của công ty), **chỉ xem, không lưu gì**.
Ảnh chụp để ở `docs/nghiep-vu/anh-57/` — **chỉ để ở máy**, không đẩy lên git (đã ghi vào `.git/info/exclude`), vì ảnh có dữ liệu thật
của công ty và nhà cung cấp. Trong tài liệu, ảnh được ghi theo tên tệp.

Mục tiêu: **mọi khoản thu, chi (tiền mặt và ngân hàng) đều đi qua hai phân hệ Tiền mặt / Tiền gửi**. Mỗi khoản là **một chứng từ, một số**
(ví dụ `UNC0012996`), theo vòng đời chung Nháp ⇄ Ghi sổ ⇄ Bỏ ghi sổ ⇄ Xoá nháp.

---

## 1. Hai phân hệ tách riêng

| | Tiền mặt (111) | Tiền gửi (112) |
|---|---|---|
| Thẻ trên cùng | Quy trình · **Thu, chi tiền** · Kiểm kê · Dự báo dòng tiền · Báo cáo | Quy trình · **Thu, chi tiền** · Hạch toán từ sao kê · Đối chiếu ngân hàng · Ngân hàng điện tử · Dự báo dòng tiền · Khế ước đi vay · Khế ước cho vay · Báo cáo |
| 3 ô số liệu | Tổng thu từ đầu năm · Tổng chi từ đầu năm · Tồn quỹ đến ngày | Tổng thu · Tổng chi · Số dư tiền gửi đến ngày |
| Quy trình (sơ đồ) | Đề nghị chi → Chi tiền; Thu tiền → **Kiểm kê quỹ** | Đề nghị chi → Chi tiền; Thu tiền → **Đối chiếu ngân hàng** |
| Lối tắt dưới sơ đồ | Khách hàng · Nhà cung cấp · Nhân viên · Tuỳ chọn | **Tài khoản ngân hàng** · Khách hàng · Nhà cung cấp · Nhân viên · Tuỳ chọn |
| Báo cáo ở Quy trình | Sổ quỹ… | Bảng kê số dư ngân hàng, Bảng kê số dư tiền theo ngày, Bảng kê chứng từ theo khế ước… |
| Số chứng từ | `PT…` phiếu thu, `PC…` phiếu chi | `NTTK…` thu tiền gửi, `UNC…` uỷ nhiệm chi |

Ảnh: `60-tm-quy-trinh.png`, `60-tg-quy-trinh.png`, `01-tm-list.png`, `20-tg-list.png`.

Lý do tách: Tiền gửi sẽ có đối chiếu ngân hàng, sao kê, khế ước; báo cáo của hai phân hệ khác nhau hẳn.

---

## 2. Thẻ "Thu, chi tiền": một danh sách chứa hết

### 2.1 Danh sách

- **Thanh công cụ**: Tìm kiếm · Loại phiếu (Tất cả / Phiếu thu / Phiếu chi) · Kỳ (Đầu năm tới hiện tại) · làm mới · tuỳ chỉnh cột · xuất · lọc · **Thu tiền ▾** · **Chi tiền ▾**.
  Tiền gửi có thêm nút "Thêm từ sao kê".
- **Cột Tiền mặt**: Ngày hạch toán · Số chứng từ · Diễn giải · Số tiền · Đối tượng · Lý do thu/chi · Loại chứng từ · Hạch toán gộp nhiều hoá đơn · Chức năng.
- **Cột Tiền gửi**: thêm Ngày chứng từ và **Số tài khoản NH**.
- **Cột Chức năng**: một nút chính + mũi tên mở thêm.
  - Đã ghi sổ: Xem ▾ (Bỏ ghi, Nhân bản).
  - Chưa ghi sổ: Xem ▾ (Ghi sổ, Nhân bản, Xoá).
  - Ảnh: `40-unc0012997-1-chuc-nang.png`.
- **Danh sách chứa cả chứng từ sinh từ phân hệ khác.** Ví dụ ở Tiền mặt:
  - `BH40935` "Thu tiền bán hàng … theo hoá đơn số 00061136", Loại chứng từ "Bán hàng hoá trong nước – Tiền mặt";
  - `PC00346` "Phiếu chi trả tiền nhà cung cấp".

  Ví dụ ở Tiền gửi: `NTTK010277` "Bán hàng hoá trong nước – Chuyển khoản".

  Số chứng từ là **số của chính chứng từ gốc**; không có phiếu thứ hai.
- **Khung "Chi tiết" phía dưới** (kéo cao được, như xem nhanh phiếu mua):
  - Phiếu thu / chi thường: bảng hạch toán (Diễn giải · TK Nợ · TK Có · Số tiền).
  - Dòng sinh từ bán hàng: **dòng hàng của phiếu bán** (Mã hàng · Tên hàng · Vị trí · ĐVT · Số lượng · Số lô · Hạn sử dụng · CK thương mại · TK tiền · TK doanh thu · Đối tượng…).
  - Ảnh: `40-bh40935-2-phieu.png`.

### 2.2 Nút Thu tiền ▾ / Chi tiền ▾

| Phân hệ | Thu tiền ▾ | Chi tiền ▾ |
|---|---|---|
| Tiền mặt | Phiếu thu · Thu tiền theo hoá đơn · Thu tiền theo hoá đơn nhiều khách hàng · Nhập từ Excel | Phiếu chi · Trả tiền theo hoá đơn · Trả tiền theo hoá đơn nhiều nhà cung cấp · Nộp thuế · Nộp bảo hiểm · Trả lương · Nhập từ Excel |
| Tiền gửi | Thu tiền · Thu tiền theo hoá đơn · … nhiều khách hàng · Chuyển tiền nội bộ · Nhập từ Excel | Chi tiền · Trả tiền theo hoá đơn · … nhiều nhà cung cấp · Nộp thuế · Nộp bảo hiểm · Trả lương · Chuyển tiền nội bộ · Nhập từ Excel |

Ảnh: `02-tm-thu-menu.png`, `03-tm-chi-menu.png`, `21-tg-menu-*.png`.

### 2.3 Mở chứng từ (chế độ xem)

- Mở một dòng thì ra **chứng từ gốc toàn trang**:
  - `PC00346`: "Phiếu chi trả tiền nhà cung cấp PC00346".
  - `BH40935`: "Chứng từ bán hàng BH40935", có thẻ Phiếu thu · Phiếu xuất · Hoá đơn.
- Chân trang khi đã ghi sổ:
  - `‹ ›` (chứng từ trước / sau) · In ▾ · Tiện ích (Xem nhật ký truy cập, Thêm, Nhân bản) · Sửa nhanh · **Bỏ ghi**.
  - Uỷ nhiệm chi có thêm "Chuyển tiền TT".
  - Phiếu bán có thêm "Xem hoá đơn".
  - Ảnh: `50-pc00346-xem.png`, `50-unc0012997-xem.png`, `50-bh40935-xem.png`.
- **Tham chiếu**: dòng chữ xanh dưới đầu phiếu, liệt kê các chứng từ liên quan. Ví dụ `NK04419`, hoặc `NK04420 NK00106` (một UNC trả hai phiếu nhập). Bấm vào là mở chứng từ đó.
- Thẻ dưới: **Hạch toán** (Diễn giải · TK Nợ · TK Có · Số tiền) và **Chứng từ**. Thẻ Chứng từ là các chứng từ công nợ đã trả, với Ngày chứng từ · Số · Số hoá đơn · Số trả · CK…

---

## 3. Phiếu tự lập: Lý do quyết định tài khoản ngầm định

Phiếu có **ô Lý do** (danh sách đánh số) ngay trên tiêu đề. Đổi lý do thì đổi:
- tiêu đề phiếu,
- tài khoản đối ứng ngầm định,
- các ô đối tượng trên đầu phiếu và các cột trên lưới.

Tài khoản trên lưới vẫn **sửa được từng dòng**.

### 3.1 Phiếu thu tiền mặt (Nợ 1111)

| Lý do | TK Có ngầm định | Ô / cột thêm |
|---|---|---|
| 1. Thu tiền khách hàng (không theo hoá đơn) | 131 | Mã / Tên khách hàng |
| 2. Thu hoàn ứng nhân viên | 141 | Mã / Tên nhân viên |
| 3. Rút tiền gửi về nhập quỹ | 1121 | Cột TK ngân hàng, Tên ngân hàng |
| 4. Thu hồi các khoản cho vay | 1288 | Đối tượng, Khế ước cho vay |
| 5. Thu khác | (để trống) | Đối tượng |

- **Đầu phiếu**: Mã đối tượng · Tên · Người nộp · Địa chỉ · Nhân viên · Lý do nộp · Kèm theo … chứng từ gốc · Tham chiếu | Ngày hạch toán · Ngày phiếu thu · Số phiếu thu · **Tổng tiền (chữ lớn bên phải)**.
- **Chân trang khi lập mới**: Hiển thị tài khoản (công tắc) · Huỷ · Cất · Cất và thêm.
- Ảnh: `05-phieu-thu-moi.png`, `07-thu-ly-do-*.png`, `10-pt-*.png`.

### 3.2 Phiếu chi tiền mặt (Có 1111)

| Lý do | TK Nợ ngầm định | Ghi chú |
|---|---|---|
| 1. Trả tiền nhà cung cấp (không theo hoá đơn) | 331 | Mã / Tên nhà cung cấp |
| 2. Tạm ứng cho nhân viên | 141 | Hạn quyết toán |
| 3. Chi mua ngoài có hoá đơn | (trống) | Thẻ "Kê khai hoá đơn và hạch toán thuế", ô "Hạch toán gộp nhiều hoá đơn" |
| 4. Trả lương tạm ứng | 3341 | Nhân viên |
| 5. Trả lương nhân viên | 334 | |
| 6. Gửi tiền vào ngân hàng | 1121 | TK ngân hàng |
| 7. Chi cho vay | 1288 | Khế ước cho vay |
| 8. Chi khác | (trống) | |
| 9. Nộp thuế TNDN tạm tính | 3334 | Năm |

Ảnh: `11-pc-1..9.png`.

### 3.3 Thu tiền gửi — NTTK (Nợ 1121-x)

| Lý do | TK Có ngầm định |
|---|---|
| 1. Thu tiền khách hàng (không theo hoá đơn) | 131 |
| 2. Thu hoàn ứng nhân viên | 141 |
| 3. Thu lãi đầu tư tài chính | 515 |
| 4. Thu tiền vay qua ngân hàng | 3411 (Khế ước đi vay) |
| 5. Thu hoàn thuế GTGT | 1331 |
| 6. Thu hồi các khoản cho vay | 1288 |
| 7. Thu tiền gửi khách hàng | 5111 |
| 8. Thu khác | 5111 |

- **Đầu phiếu**: Nộp vào tài khoản (số TK + tên ngân hàng) · Mã / Tên khách hàng · Địa chỉ · Nhân viên thu nợ · Lý do thu · Tham chiếu.
- Tiêu đề: "Thu tiền gửi NTTK010316".
- Ảnh: `22-tg-1-*.png`.

### 3.4 Uỷ nhiệm chi — UNC (Có 1121-x)

| Lý do | TK Nợ ngầm định |
|---|---|
| 1. Trả tiền nhà cung cấp (không theo hoá đơn) | 331 |
| 2. Trả các khoản vay | 3411 (Khế ước đi vay) |
| 3. Tạm ứng cho nhân viên | 141 |
| 4. Chi mua ngoài có hoá đơn | (trống) + thẻ Kê khai hoá đơn |
| 5. Trả lương tạm ứng | 3341 |
| 6. Trả lương nhân viên | 334 |
| 7. Chi cho vay | 1288 |
| 8. Chi khác | (trống) |
| 9. Nộp thuế TNDN tạm tính | 3334 |

- **Đầu phiếu**:
  - Ô thứ hai cạnh Lý do là "Uỷ nhiệm chi / Séc chuyển khoản / Séc tiền mặt". **Mình chỉ làm Uỷ nhiệm chi, bỏ séc.**
  - Còn lại: Tài khoản chi (số TK + tên ngân hàng) · Mã / Tên nhà cung cấp · Địa chỉ · Tài khoản nhận · Nội dung thanh toán · Nhân viên · Tham chiếu | Ngày hạch toán · Ngày chứng từ · Số chứng từ · Tổng tiền.
- Ảnh: `22-tg-2-*.png`.

---

## 4. Thu / trả theo hoá đơn (màn xem trước)

Hai màn dùng chung cho cả hai phân hệ. Mở từ nút Thu tiền ▾ / Chi tiền ▾, hoặc **từ danh sách Mua hàng** (nút "Trả tiền" ở cột Chức năng).

### 4.1 Thu tiền theo hoá đơn (chọn KHÁCH HÀNG)

- **Trên cùng**: Phương thức (Tiền mặt / Tiền gửi) · Khách hàng · Nhân viên bán hàng · Ngày thu tiền · **Lấy dữ liệu**.
- **Bảng "Chứng từ công nợ"**:
  - ô tìm và ô "Nhập số thu" (tự chia vào các dòng);
  - cột: Ngày chứng từ · Số chứng từ · Số hoá đơn · Diễn giải · Hạn thanh toán · Số phải thu · Số chưa thu · **Số thu** · TK phải thu · Điều khoản TT · Tỷ lệ CK (%) · Tiền chiết khấu · TK chiết khấu.
- **Góc phải**: tổng "Số thu" chữ lớn. **Chân trang**: Huỷ · **Thu tiền**.
- Ảnh: `30-tm-thu-hd-*.png`, `30-tg-thu-hd-*.png`.

### 4.2 Trả tiền nhà cung cấp theo hoá đơn (chọn NHÀ CUNG CẤP)

- **Trên cùng**:
  - Phương thức thanh toán: **chỉ Tiền mặt / Uỷ nhiệm chi** (mẫu có thêm hai loại séc, mình bỏ).
  - Nhà cung cấp · Nhân viên mua hàng · Ngày trả tiền · Lấy dữ liệu.
- **Bảng**: Ngày chứng từ · Số chứng từ · Ngày hoá đơn · Số hoá đơn · Diễn giải · Hạn TT · Tổng nợ · Số còn nợ · **Số trả** · TK phải trả · Điều khoản TT · Tỷ lệ CK · Tiền CK · TK chiết khấu.
- Bấm "Trả tiền" mà chưa tích dòng nào: hộp "Bạn chưa chọn chứng từ". Ảnh: `30-tg-tra-hd-2-phieu.png`.
- **Mở từ danh sách Mua hàng**:
  - nhà cung cấp và phiếu nhập đó **đã được chọn sẵn**, Số trả = Số còn nợ;
  - phương thức ngầm định là Uỷ nhiệm chi.
  - Ảnh: `62-mua-list.png`, `63-tra-tien-1.png`.
- **Bấm "Trả tiền"** mở **chứng từ tiền thật**:
  - "Uỷ nhiệm chi trả tiền nhà cung cấp UNC…" hoặc "Phiếu chi trả tiền nhà cung cấp PC…";
  - đã điền sẵn nhà cung cấp, nội dung "Trả tiền cho … theo hoá đơn …", **Tham chiếu** = các phiếu nhập;
  - thẻ **Hạch toán** có dòng Nợ 331 / Có 1121-x, **sửa được**; thẻ **Chứng từ** là các phiếu đã trả;
  - với Uỷ nhiệm chi, **bắt chọn Tài khoản chi**;
  - Cất = ghi sổ.

### 4.3 Danh sách Mua hàng

- Cột Chức năng theo trạng thái:
  - phiếu chưa ghi sổ: "Xem ▾" (Nhân bản, Ghi sổ, Xoá);
  - phiếu đã ghi sổ còn nợ: nút chính là **"Trả tiền"** ▾ (Xem, Nhân bản, Bỏ ghi).
- Khung Chi tiết dưới: dòng hàng.
- Cột "TT thanh toán": Chưa thanh toán / Thanh toán một phần / Đã thanh toán.
- Ảnh: `62-mua-list.png`, `63-mua-dong2-menu.png`.

---

## 5. Mình đang khác mẫu ở đâu

| # | Hiện tại | Theo mẫu |
|---|---|---|
| 1 | Trả tiền ở Mua hàng lập **chứng từ UC…** (bảng `purchase_documents`, kind `payment`). Khi ghi sổ, nó sinh thêm **phiếu nhân `BN…`/`PC…`** (`posting.ts` `payVoucher`, `docNo: undefined`, `reference: UC…`). **Hai số cho một lần trả**; mở từ Quỹ ra BN, từ Mua ra UC, hai giao diện khác nhau. | **Một chứng từ** `UNC…`/`PC…`, nằm ở Tiền gửi / Tiền mặt, Tham chiếu tới phiếu nhập. Mua hàng chỉ có nút "Trả tiền" dẫn sang màn 4.2. |
| 2 | Hai số lệch trạng thái: `BN26-000030`, `BN26-000033` bị bỏ ghi sổ ở Quỹ nhưng `UC26120009`, `UC26120011` vẫn "Đã ghi sổ". | Một chứng từ nên không thể lệch. |
| 3 | Phân hệ "Quỹ" gộp: Chứng từ quỹ, Thu, chi tiền, Thu, chi tiền gửi, Phiếu thu, Phiếu chi, Uỷ nhiệm chi, Thu tiền gửi… (`phan-he/quy/menu.ts`). | Hai phân hệ **Tiền mặt**, **Tiền gửi**; mỗi phân hệ một thẻ "Thu, chi tiền" là nơi làm chính. |
| 4 | Dưới danh sách có khối "Thu, chi từ chứng từ khác?" (`TienTuChungTu.tsx`, đọc `cash-movements`). | Bỏ khối đó. Chứng từ bán / mua có tiền **nằm luôn trong danh sách**, mang số gốc, mở ra chứng từ gốc; khung Chi tiết hiện dòng hàng. |
| 5 | Phiếu tiền chưa có ô Lý do đánh số quyết định tài khoản. | Lý do → TK ngầm định (bảng mục 3), TK vẫn sửa trên dòng. |
| 6 | Số `BC…`/`BN…` cho tiền gửi. | `NTTK…` thu tiền gửi, `UNC…` uỷ nhiệm chi (tiền mặt giữ `PT…`/`PC…`). |
| 7 | Chưa có màn "Thu tiền theo hoá đơn" (khách hàng) và "Trả tiền theo hoá đơn" (nhà cung cấp) dùng chung, với phương thức Tiền mặt / Uỷ nhiệm chi. | Có, mục 4. |

---

## 6. Lộ trình đổi (làm lần lượt, xong bước nào xem bước đó)

**Bước 1: tách menu.**
- Phân hệ **Tiền mặt** (`/tien-mat/...`) và **Tiền gửi** (`/tien-gui/...`), mỗi phân hệ có thẻ Quy trình · Thu, chi tiền · Báo cáo.
- Tiền mặt thêm Kiểm kê; Tiền gửi để chỗ cho Đối chiếu ngân hàng (làm sau).
- Báo cáo quỹ hiện có chia về đúng phân hệ.
- Đường dẫn cũ `/quy/...` chuyển hướng sang đường dẫn mới để màn đã ghim không mất.

**Bước 2: danh sách "Thu, chi tiền" một bảng.**
- Ba ô số liệu và cột như mục 2.1. Nhập phiếu tiền tự lập với chứng từ khác có dòng 111/112 (bán, trả hàng…) vào **cùng một bảng**.
- Dòng từ phân hệ khác thì mở chứng từ gốc. Khung Chi tiết kéo cao: hạch toán hoặc dòng hàng.
- Bỏ khối "Thu, chi từ chứng từ khác".
- Bán hàng: **chỉ đọc và mở liên kết**, không sửa mã bán hàng.

**Bước 3: form phiếu theo Lý do.**
- Bốn form: Phiếu thu, Phiếu chi, Thu tiền gửi, Uỷ nhiệm chi.
- Ô Lý do đánh số theo bảng mục 3, đổi tiêu đề, TK ngầm định, ô đối tượng.
- Bỏ séc. Tài khoản ngân hàng bắt buộc với tiền gửi.
- Giữ khung toàn trang và vòng đời Nháp ⇄ Ghi sổ ⇄ Bỏ ghi sổ ⇄ Xoá nháp đã làm.

**Bước 4: màn "Trả tiền theo hoá đơn" và "Thu tiền theo hoá đơn".**
- Phương thức Tiền mặt / Uỷ nhiệm chi (thu: Tiền mặt / Tiền gửi).
- Chọn đối tượng, Lấy dữ liệu, tích dòng, Số trả / Số thu, rồi bấm "Trả tiền" / "Thu tiền" để mở form bước 3 điền sẵn: Tham chiếu, thẻ Chứng từ, dòng hạch toán sửa được, bắt Tài khoản chi.
- Ghi sổ thì trừ công nợ đúng các dòng đã chọn.

**Bước 5: Mua hàng dùng chung.**
- Nút "Trả tiền" ở danh sách và ở phiếu Mua mở màn bước 4, điền sẵn nhà cung cấp và phiếu.
- **Thôi lập chứng từ UC.**
- Chuyển các UC đã có: giữ phiếu kernel (`BN`/`PC`) làm chứng từ duy nhất, ghi số UC cũ vào Tham chiếu để còn tra.
- Sửa luôn chỗ lệch ở mục 5 dòng 2.
- Phiếu nhập liệt kê các phiếu trả của nó (như hiện nay, nhưng trỏ sang UNC/PC).

**Bước 6: thu tiền theo hoá đơn từ Bán hàng.**
- Đã thu ngay trên phiếu bán thì vẫn một số `BH…` (như mẫu).
- Thu sau thì dùng màn 4.1 chọn khách hàng.

**Bước 7 (sau):** nhiều khách hàng / nhiều nhà cung cấp, Nộp thuế, Trả lương, Kiểm kê quỹ, Đối chiếu ngân hàng, sao kê.

---

## 7. Cần chủ dự án chốt trước khi code

1. **Đổi số tiền gửi** `BC`/`BN` thành `NTTK`/`UNC` cho chứng từ mới: có đổi không, và có giữ số cũ của chứng từ đã lập không?
2. **"Chỉ được ghi"** khi không qua màn trả tiền: hiểu là phiếu tự lập vẫn lưu **Nháp** rồi bấm Ghi sổ như hiện tại, còn qua màn "Trả tiền theo hoá đơn" thì bấm một lần là ghi sổ luôn (như "Cất" của mẫu). Có đúng ý không?
