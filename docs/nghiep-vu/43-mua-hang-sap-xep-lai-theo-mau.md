# 43 — Mua hàng: sắp xếp lại toàn phân hệ theo mẫu (6 video + bài hướng dẫn)

<!-- [2026-12-07 Nguyễn Văn Thủy] VD — đối chiếu toàn phân hệ Mua hàng với mẫu (nghiên cứu 09-mua-hang-6-video), lộ trình sắp xếp lại và cách test 25 tình huống theo luồng mới (đóng góp) -->

Nguồn nghiên cứu: `Documents/nghien-cuu-ux-amis/09-mua-hang-6-video/README.md` (6 video, 7 bài hướng dẫn bản 2026), cùng 5 video trước (`00-TONG-HOP.md`).

**Mục tiêu:**
- Kế toán quen phần mềm phổ biến mở lên là dùng được.
- Mỗi việc có một chỗ.
- Lựa chọn đầu phiếu quyết định chứng từ con.
- Hoá đơn đầu vào là cửa vào chính.

**Giữ đặc thù:** hợp đồng, chính sách mua, phân kho, lô / hạn dùng, quà, thưởng, chi nhánh nhiều cấp, sổ chứng từ có phiên bản (`business_documents`).

Không ghi tên phần mềm mẫu ở giao diện. Không làm nhập khẩu, ngoại tệ, Bỏ ghi.

## 1. Đối chiếu

| # | Mẫu | Mình (07/12/2026) | Chỉnh |
|---|---|---|---|
| 1 | Ba lựa chọn đầu phiếu: **Loại** (nhập kho / không qua kho) · **Thanh toán** · **Hoá đơn** | Mục đích (ACC41) · Thanh toán · Hoá đơn — đã có | Giữ. Mục đích là "Loại" của mình. **Mục đích không nhập kho** (chi phí, CCDC dùng ngay…) thì lưới đổi sang cột TK chi phí, bỏ Kho / lô |
| 2 | Thẻ = chứng từ con; bấm thẻ thì khối thông tin chung đổi theo (Phiếu nhập: người giao, diễn giải · Phiếu chi: người nhận, lý do chi · Hoá đơn: MST, mẫu số, ký hiệu, số, ngày) | Thẻ Phiếu nhập · Phiếu chi · Hoá đơn có; thẻ Hoá đơn là bảng nhiều hoá đơn | Thẻ Phiếu chi: khối trái thành Người nhận / Lý do chi. Thẻ Hoá đơn: ô hoá đơn đơn giản ở khối phải khi một hoá đơn; bảng khi nhiều |
| 3 | Dòng **Điều khoản TT · Số ngày được nợ · Hạn thanh toán** luôn có | Hạn trả là chữ xanh cạnh "Chưa thanh toán" | Đưa về một dòng dưới thông tin chung, như mẫu (hạn theo hợp đồng tự điền) |
| 4 | Lưới thẻ số: **1. Hàng tiền · 2. Thuế · 3. Chi phí** | Một lưới + bánh răng cột | Thêm thẻ nhỏ của lưới: Hàng tiền · Thuế (thuế suất, tiền thuế, TK thuế) · Chi phí (phân bổ). Đây là chia cột, không phải tab chồng tab |
| 5 | Mua dịch vụ: lưới dịch vụ, TK chi phí / TK kho, **hoá đơn theo dòng ở thẻ Thuế**, ☐ Là chi phí mua hàng → nút Phân bổ CP | Đã làm lưới dịch vụ (07/12), thẻ Hoá đơn chung | Số / ký hiệu / ngày hoá đơn chuyển vào cột thẻ Thuế của lưới dịch vụ (một chứng từ nhiều hoá đơn: tiền điện + internet). Tích Là chi phí mua hàng: cột TK thành TK kho (1561) |
| 6 | Chi phí mua hàng **cùng hoá đơn**: dòng CPMH ngay trong lưới phiếu nhập + thẻ Chi phí phân bổ | Chưa có (phải lập phiếu Mua dịch vụ riêng) | Dòng loại "Chi phí mua hàng" trong lưới phiếu nhập (NCC dòng có thể khác — TH21 cước của nhà xe), thẻ Chi phí phân bổ |
| 7 | Chi phí **về trước**: phiếu nhập › thẻ Chi phí › **Chọn chứng từ chi phí** (số phân bổ lần này, luỹ kế) | Chỉ có chiều Mua dịch vụ chọn phiếu nhập; không phân bổ một phần | Thêm chiều phiếu nhập chọn chứng từ chi phí; `allocation` ghi số lần này, luỹ kế = tổng các lần |
| 8 | **Nhận hoá đơn** là chứng từ riêng: chọn NCC → tích các phiếu không kèm HĐ → nhập hoá đơn → Nợ 1331 / Có 331 | Phiếu "Nhận hoá đơn sau" → thêm hoá đơn vào thẻ Hoá đơn của chính phiếu nhập (sửa phiếu đã ghi) | Danh sách **Nhận hoá đơn**: một chứng từ gom nhiều phiếu nhập; từ MH22 có nút **Nhận hoá đơn** cho hoá đơn khớp phiếu chưa có HĐ |
| 9 | Trả lại hàng mua: ô **Nhập số CT mua hàng** đầu phiếu · ○ Giảm trừ công nợ ○ Thu tiền · ☑ Trả lại hàng trong kho · thẻ Phiếu xuất · Hoá đơn | Có "Chọn phiếu nhập gốc" (3a), giảm công nợ cố định | Ô tìm số phiếu nhập ở đầu phiếu; thêm lựa chọn **Thu tiền** (sinh phiếu thu con như Thanh toán ngay) |
| 10 | Giảm giá hàng mua: cùng khuôn, ☑ Giảm giá trị hàng nhập kho | "Chiết khấu / giảm giá sau mua" (rebate) | Đổi đầu phiếu như mục 9; ô ☑ giảm giá trị hàng nhập kho = phân bổ giảm 156 / 632 (đã có) |
| 11 | Hoá đơn đầu vào › Chức năng: **Lập chứng từ mua hàng ▾** (Mua dịch vụ / Phiếu chi / UNC / Nghiệp vụ khác) · **Nhận hoá đơn** · Xem | Lập chứng từ theo **mục đích** → mở MH11 / thẻ tài sản / chứng từ nghiệp vụ khác | Giữ chọn mục đích (đặc thù). Mục đích chi phí mở **form Mua dịch vụ** (thay chứng từ nghiệp vụ khác), điền dòng từ hoá đơn. Thêm **Nhận hoá đơn** |
| 12 | Chứng từ lập từ hoá đơn: ô hoá đơn khoá "Nhận kèm hoá đơn", link **Xem hoá đơn gốc** | Có link hoá đơn | Khoá ô Hoá đơn khi lập từ hoá đơn; link xem gốc ở khối phải |
| 13 | Trong chứng từ: Tiện ích › **Nhập từ hoá đơn điện tử** (tệp XML / mã tra cứu) | "Lấy từ hoá đơn" chọn hoá đơn MH22 đã có | Giữ chọn từ MH22; thêm "tải tệp XML" ngay trong hộp chọn |
| 14 | Ô chọn danh mục có **+** thêm; hộp chọn mã hiện **tồn + giá mua gần nhất** | + thêm có ở NCC, bộ phận, kho | Rà mọi ô chọn của form mua; hộp chọn mã hàng thêm cột tồn, giá mua gần nhất |
| 15 | Một danh sách "Mua hàng hoá, dịch vụ" (Thêm ▾ 3 loại) + danh sách Nhận hoá đơn, Trả lại, Giảm giá | MH11 tổng hợp nhiều thẻ lọc; menu ~30 mục | Menu theo việc: Hoá đơn đầu vào · Đơn mua hàng · Mua hàng hoá, dịch vụ · Nhận hoá đơn · Trả lại / giảm giá · Trả tiền NCC · Công nợ · Báo cáo; cài đặt và danh mục gom một nhóm |

## 2. Bỏ hẳn (sai hướng, không giữ)

> Nguyên tắc (07/12): lấy **logic và thuật ngữ** theo mẫu / bài hướng dẫn mới; **giao diện chọn lọc, giản lược** — không thẻ con, không ô thừa; video có thể là bản cũ nên đối chiếu thêm bài hướng dẫn mới.

- Mua dịch vụ kiểu cũ (một ô số tiền + loại chi phí): đã bỏ 07/12. Chỉ còn tự đổi phiếu cũ khi mở.
- MH22 "Chi phí khác" lập **chứng từ nghiệp vụ khác**. Thay bằng form Mua dịch vụ: có NCC, công nợ, thanh toán ngay, hoá đơn theo dòng.
- Thêm hoá đơn về sau bằng cách **sửa phiếu nhập đã ghi sổ**. Thay bằng chứng từ Nhận hoá đơn, giữ phiếu nhập nguyên vẹn, đúng chuẩn kiểm toán.
- Ô tự thêm không có trong mẫu, ví dụ ô "Số hoá đơn" rời trên Mua dịch vụ (đã gỡ).

## 3. Lộ trình

| Bước | Việc | Ghi chú |
|---|---|---|
| A ✅ | Mua dịch vụ hoàn chỉnh: hoá đơn theo dòng (thẻ Thuế), tích Là chi phí mua hàng → TK kho; MH22 mục đích chi phí mở form này | **Xong 07/12.** Giao diện giản lược (góp ý người dùng: thẻ Thuế lạ, khó hiểu): MỘT bảng — Tên · TK chi phí · Tiền chưa thuế · Thuế suất · Tiền thuế · Hoá đơn (ký hiệu · số · ngày); TK chi phí chỉ nhận 6, 8, 154, 242. Dòng có `invoice` (số, ký hiệu, ngày); không migration. Ghi sổ: mỗi dòng một dòng chứng từ mang thuế suất + hoá đơn → lõi ghi thuế và đưa vào sổ hoá đơn (bảng kê mua vào). MH22 coi Mua dịch vụ (cả nháp) có số hoá đơn là "Đã lập". Bỏ ô Hoá đơn đầu phiếu của Mua dịch vụ (mẫu không có). Test: `apps/api/test/mua-dich-vu.test.ts` |
| B ✅ | Đầu phiếu mua: dòng Điều khoản TT · Số ngày được nợ · Hạn thanh toán; thẻ Phiếu chi đổi khối thông tin (người nhận, lý do chi) | **Xong 07/12.** Phiếu nhập + Mua dịch vụ chưa thanh toán: sửa số ngày / hạn = điều khoản riêng phiếu; Mua dịch vụ cũng theo điều khoản NCC, hạn vào sổ công nợ. Thẻ Phiếu chi: Người nhận, Lý do chi xuống phiếu chi con |
| C ✅ | Chi phí mua hàng 3 lối | **Xong 07/12, giản lược:** cả 3 lối dùng chung chứng từ Mua dịch vụ ☑ Là chi phí mua hàng (không thêm loại / dòng CPMH trong lưới phiếu nhập). Phiếu nhập có nút **+ Chi phí mua hàng (n)**: danh sách chi phí đã phân bổ vào phiếu, **+ Thêm chi phí mua hàng** (mở Mua dịch vụ điền sẵn phiếu này — cùng lúc / về sau), **Gắn vào phiếu này** cho chứng từ chi phí lập trước chưa chọn phiếu (về trước). Phân bổ một phần / luỹ kế: chưa làm (ít dùng) |
| D ✅ | Nhận hoá đơn | **Xong 07/12, theo sổ chứng từ có phiên bản:** không thêm loại chứng từ; MH22 › **Nhận hoá đơn cho phiếu nhập đã có** (và lời nhắc trong hộp Lập chứng từ khi NCC có phiếu chờ hoá đơn) → chọn một / nhiều phiếu nhập → gắn hoá đơn; phiếu đã ghi sổ thì lập phiên bản điều chỉnh, ghi sổ lại (thuế vào đúng hoá đơn). Dùng lại API gắn hoá đơn của MH31 |
| E ✅ | Trả lại / giảm giá: Giảm trừ công nợ / Thu tiền | **Xong 07/12.** Phiếu trả lại: dải đầu phiếu **Xử lý ○ Giảm trừ công nợ ○ Thu tiền** (+ hình thức, quỹ / tài khoản); Thu tiền → ghi sổ lập phiếu thu / báo có Nợ 111, 112 / Có 331 trừ đúng khoản hàng trả, nợ phiếu gốc giữ nguyên. Ô phiếu nhập gốc đã có; ☑ trong kho bỏ (phiếu trả lại luôn xuất kho) |
| F ✅ | Menu theo việc | **Xong 07/12.** Hằng ngày: Hoá đơn đầu vào → Chứng từ mua hàng → **Nhận hoá đơn** (MH31, đổi tên từ Đối chiếu hoá đơn) → Công nợ |
| G ✅ (đợt 1) | Test theo luồng mới + chạy thật trên giao diện | **07/12:** `apps/api/test/mua-hang-luong-moi.test.ts` (hàng về trước — Nhận hoá đơn; TH21 cước 3 lối), `mua-dich-vu.test.ts` (dịch vụ điện / internet hoá đơn theo dòng, điều khoản TT, người nhận / lý do chi, trả lại Thu tiền). Bấm thử giao diện: `du_an_ke_toan/test-dv.mjs`, `test-mh22-dv.mjs`, `test-cd.mjs`, `test-e.mjs`. Các tình huống khác (CK, KM, hạn mức, thưởng) vẫn chạy ở `mua-hang.test.ts` / `mua-hang-25-tinh-huong.test.ts` — luồng của chúng không đổi |

## 4. Test 25 tình huống (motamuahang) theo luồng mới

**Nguyên tắc:** mỗi tình huống đi đúng lối người dùng đi: **hoá đơn đầu vào → Lập chứng từ / Nhận hoá đơn**, hoặc **Mua hàng → Thêm**. Không gọi thẳng API ghi sổ, không lập phiếu rời rồi tự nối tay. Kiểm 3 thứ:
1. chứng từ con sinh đúng: phiếu chi, nhận hoá đơn, phân bổ;
2. bút toán;
3. công nợ / hạn trả.

| TH | Mục đích (giữ) | Cách test mới |
|---|---|---|
| TH1 CK 7%, hạn 10 ngày làm việc | Công nợ đúng hạn | Hoá đơn → Lập chứng từ (nhập kho) → ô Chiết khấu "Theo % hoá đơn" 7% → Hạn thanh toán ở dòng điều khoản = 10 ngày làm việc |
| TH2 CK tiền + quà không hoá đơn | Quà thành chứng từ riêng | Phiếu nhập: Chiết khấu "Theo số tiền"; quà: + Quà ngoài chương trình → phiếu quà con, không lên thuế |
| TH3, 12, 13 hạn mức | Cảnh báo / chặn | Lập phiếu vượt → Trợ lý báo, Ghi sổ bị chặn; duyệt ngoại lệ có lý do |
| TH4 CK 7% + CKTT 2% | Trả đúng hạn được hưởng | Phiếu nhập chưa thanh toán → Trả tiền theo hoá đơn trong hạn → dòng CKTT tự tính (515) |
| TH5 ứng trước 100% | Tự đối trừ | Ứng trước theo đơn → hoá đơn → Lập chứng từ → đối trừ ứng trước tự động; phiếu không còn nợ |
| TH8, 15, 16, 22 thưởng doanh số | Không trùng, phân bổ mã | Giảm giá hàng mua (☑ giảm giá trị hàng nhập kho) lập từ màn Tính thưởng |
| TH11 trả nhiều đợt | Hạn riêng từng đợt | Điều khoản TT nhiều đợt → hạn từng đợt ở dòng điều khoản |
| TH14, 19, 20 khuyến mại | Chia / không chia giá | Lưới phiếu nhập: dòng KM người bán (chia) / KM người tiêu dùng (mã KM con) |
| TH17 hạn mức nhãn hàng | Phân bổ, điều chuyển | Như cũ (màn hạn mức) |
| TH18 ngày làm việc, tuổi nợ | Cảnh báo khi lập phiếu mới | Chọn NCC đang nợ quá hạn → Trợ lý nhắc |
| **TH21 cước vận chuyển nhiều phiếu** | Phân bổ theo giá trị | **3 lối:** (a) cùng hoá đơn: dòng CPMH trong phiếu nhập; (b) về sau: Mua dịch vụ ☑ Là chi phí mua hàng → Phân bổ vào phiếu nhập; (c) về trước: phiếu nhập › Chọn chứng từ chi phí, phân bổ một phần |
| TH23 đổi / trả | Không trả quá số đã nhận | Trả lại hàng mua: ô số phiếu nhập gốc → dòng còn trả được; Thu tiền / Giảm trừ công nợ |
| TH24 tổng hợp | Báo cáo | Như cũ |
| TH25 CK bổ sung sau nhập | Giảm giá từng mã | Giảm giá hàng mua theo phiếu gốc |
| **Mới — hàng về trước, hoá đơn sau** | Thuế vào kỳ nhận hoá đơn | Phiếu nhập "Nhận hoá đơn sau" → hoá đơn về → MH22 **Nhận hoá đơn** → chứng từ Nhận hoá đơn Nợ 1331 / Có 331 |
| **Mới — dịch vụ điện, internet** | Chi phí đúng TK, công nợ | Hoá đơn → Lập chứng từ (chi phí) → form Mua dịch vụ điền dòng → thanh toán ngay → phiếu chi con |

Mỗi bước làm xong thì thêm test API theo đúng luồng (`apps/api/test/`), kèm kịch bản chạy trên giao diện, chụp màn và tự xem.

## H. Gọn loại chứng từ mua (07/12/2026) ✅

Theo góp ý: kế toán quen mẫu, cần ít loại. Phân hệ Mua hàng **chỉ lập 5 loại** (thêm Hợp đồng mua hàng):

| Lập ở Mua hàng | Ghi chú |
|---|---|
| Đơn đặt hàng | như cũ |
| Mua hàng (nhập kho) | quà ngoài hợp đồng = dòng hàng tặng / "+ Quà ngoài chương trình" trên phiếu nhập |
| Mua dịch vụ | ☑ Là chi phí mua hàng khi là cước vận chuyển, bốc xếp… |
| Trả lại hàng mua | Giảm trừ công nợ / Thu tiền |
| Giảm giá hàng mua | giảm giá sau mua (đổi tên từ "Chiết khấu / giảm giá") |

Đã bỏ khỏi chỗ lập (chứng từ cũ vẫn xem được ở thẻ Tất cả / Mua hàng):
- **Đổi hàng mua** = Trả lại hàng mua + Mua hàng.
- **Nhận hàng khuyến mại ngoài hợp đồng** = Mua hàng. Sau này hàng tặng không hoá đơn: đổi **mục đích mua**.
- **Xuất hàng khuyến mại**: sau này là **chuyển kho theo mục đích** (phân hệ Kho).
- **Ứng trước / Trả tiền nhà cung cấp**: ở **Quỹ** — Phiếu chi (ACC52) / Uỷ nhiệm chi (ACC53), cột "Chứng từ thanh toán" chọn khoản còn nợ. Trả tiền ngay khi mua vẫn ở thẻ Phiếu chi của chứng từ mua.

Thẻ MH11: Tất cả · Hợp đồng · Đơn đặt hàng · Mua hàng · Mua dịch vụ · Trả lại hàng mua · Giảm giá hàng mua.

Còn phải làm ở Quỹ (bước Quỹ trong lộ trình): chiết khấu thanh toán (TH4, Nợ 331 / Có 515) và ứng trước gắn đơn đặt (TH5) trên Phiếu chi / Uỷ nhiệm chi — hiện hai việc này vẫn chạy được bằng chứng từ cũ qua API, giao diện Mua hàng không lập nữa.

### H2. Một chứng từ Mua hàng, một menu Quỹ (07/12/2026) ✅

- **Mua hàng** = một chứng từ. Ô **Mục đích** ở đầu phiếu quyết định: nhóm *Nhập kho* (hàng hoá, vật tư, CCDC nhập kho) → lưới hàng nhập kho;
  nhóm *Không qua kho* (chi phí bán hàng, quản lý…) → lưới dòng dịch vụ, TK Nợ theo mục đích (sửa được từng dòng). Lưu vẫn là hai loại trong sổ
  chứng từ (`receipt` / `cost`) vì bút toán khác nhau; người dùng chỉ thấy "Mua hàng". Đổi qua lại chỉ khi chứng từ chưa lưu.
  Mục đích TSCĐ / CCDC xuất dùng / chi phí trả trước vẫn ghi tăng thẻ từ hoá đơn ở MH22.
- Menu "Thêm chứng từ": Hợp đồng mua hàng · Đơn đặt hàng · Mua hàng · Trả lại hàng mua · Giảm giá hàng mua. Thẻ MH11 bỏ thẻ Mua dịch vụ (gộp vào Mua hàng, cột Loại phân biệt).
- Chi phí mua hàng (cước vận chuyển…) vẫn lập từ phiếu nhập: "+ Chi phí mua hàng".
- Menu trái: **Quỹ** thay hai menu Tiền mặt, Tiền gửi (thu, chi tiền mặt và tiền gửi, chuyển tiền nội bộ, sổ quỹ, sổ tiền gửi một chỗ).

### H3. Hình thức mua thay Mục đích (07/12/2026) ✅

Đối chiếu mẫu (video Mua hàng, Mua dịch vụ, CCDC & chi phí trả trước, TSCĐ + bài hướng dẫn chính thức): ô đầu chứng từ chỉ còn **Hình thức mua**:

| Hình thức mua | Lưu trong sổ chứng từ | Ghi chú |
|---|---|---|
| Mua hàng nhập kho | `receipt` | hàng hoá, NVL, CCDC dự trữ; TK kho theo kho / mặt hàng; CCDC xuất dùng sau bằng phiếu xuất kho theo mục đích |
| Mua hàng không qua kho | `cost`, `buyMode: goods` | dùng ngay: CCDC (242), TSCĐ (211…) — TK ở từng dòng; sau đó ghi tăng ở phân hệ tương ứng |
| Mua dịch vụ, chi phí | `cost`, `buyMode: service` | điện, nước, thuê… TK chi phí ở từng dòng; ☑ **Là chi phí mua hàng** (như mẫu) → phân bổ vào giá phiếu nhập |

- Lưới "không qua kho" giống phiếu nhập: Mã hàng · Tên hàng · TK · ĐVT · SL · Đơn giá · Thành tiền · Thuế; hoá đơn ở thẻ Hoá đơn (đầu chứng từ), một chứng từ nhiều dòng nhiều TK.
- Bỏ khỏi ô chọn: Hàng hoá / NVL / CCDC (tính chất mặt hàng — danh mục), Chi phí bán hàng / quản lý / chờ phân bổ (TK dòng), CCDC xuất dùng (phiếu xuất kho).
- TK dòng cho phép 6xx, 8xx, 154, 211, 213, 241, 242 (máy chủ kiểm lại).
- Còn làm: gợi ý TK theo mã hàng trong danh mục; MH22 "Lập chứng từ" đổi sang 3 hình thức; ghi tăng TSCĐ / CCDC lấy nguồn chứng từ mua.
