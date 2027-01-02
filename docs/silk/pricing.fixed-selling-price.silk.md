---
silk: bizcity_silk_thread@1
id: pricing.fixed-selling-price
title: Giá bán cố định theo giá mua NCC hoặc giá vốn và tỷ lệ lãi (TU-DONG)
intent: Khai tỷ lệ lãi ở mặt hàng, phần mềm tự tính giá bán cố định gồm thuế cho từng đơn vị tính từ giá mua NCC cao nhất (chưa có thì giá vốn) và ghi vào bảng giá tự động; một giá toàn quốc hoặc mỗi chi nhánh một bảng.
keywords: [giá trước thuế, giá gốc trước thuế, giá niêm yết, price before tax, giá bán, giá bán cố định, bảng giá, tỷ lệ lãi, giá vốn, làm tròn, CO-DINH, TU-DONG, DM10, DM14, selling price, markup, price list, giá mua NCC, MH38, theo chi nhánh, TU-DONG-<chi nhánh>, NT-DM-028]
version: 0.4.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 6ebfa3d6881574eb9cec942f63bafbe320756f9e
updated: 2027-01-01
origin: native
spec: mixed
implementation: partial
verification: none
acceptance: pending
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:hoanganh8389, gh:H-Joyy]
related: [catalog.item-identity, inventory.fifo-costing]
---

<!-- [2026-12-14 07:25 PM Johnny Chu - Chu Hoàng Anh] MAT-12 — sợi native đầu tiên, tạo lúc tiếp nhận yêu cầu, trước khi có mã -->
<!-- [2026-12-14 09:29 PM Johnny Chu - Chu Hoàng Anh] MAT-13 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 09:51 PM Johnny Chu - Chu Hoàng Anh] MAT-16c — Silk Continuity: theo chốt NT-DM-025 (14/12) và NT-DM-027 (15/12) cùng mã gia-ty-le-lai.ts; giữ số quy tắc cũ, thêm R11–R14 -->
<!-- [2026-12-15 10:54 PM Johnny Chu - Chu Hoàng Anh] MAT-16c — mục Chưa quyết chỉ ghi câu còn mở, mục Mâu thuẫn chỉ ghi mâu thuẫn còn mở (bộ đọc Neuralese đếm mỗi mã Q, mỗi đoạn) -->
<!-- [2026-12-16 03:04 PM Johnny Chu - Chu Hoàng Anh] MAT-14 — silk reconcile trên main báo 9 quy tắc bị chạm bởi NT-DM-028 (#1893 và các PR trước, chốt 15/12); đọc diff, thêm R15–R20, R11 R12 nói rõ phạm vi -->

<!-- [2027-01-01 05:46 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — EVOLVE 0.4.0: giá gốc trước thuế đã duyệt, chưa có mã (KT-MOI-E-1, KT-MOI-E-2) -->

# Silk — Giá bán cố định (bảng TU-DONG)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Kế toán đã chốt (NT-DM-025 ngày 14/12, NT-DM-027 và NT-DM-028 ngày 15/12/2026) và đã có mã. Ba phiếu còn "Chờ nghiệm thu"; đợt cập nhật này đọc mã và test, không chạy lại test.

## Ý định

Biết ngay giá bán đạt tỷ lệ lãi yêu cầu cho từng đơn vị tính mà không tính tay, không đụng bảng giá công ty và chứng từ đã lập. Ngoài phạm vi: sổ cái, định khoản, cách tính giá vốn. **Cảnh báo:** giá làm gốc là giá mua NCC cao nhất, không phải giá vốn; mã có giá mua sẽ đổi giá bán khi cập nhật (giá mua cao hơn giá vốn thì giá bán tăng).

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | policy | **Mã hôm nay; R21, R22 đã được duyệt để thay phần giá gốc.** Giá = làm tròn (giá làm gốc × hệ số quy đổi × (1 + tỷ lệ lãi / 100) × (1 + thuế bán ra / 100)) đến 500 đ gần nhất, điểm giữa làm tròn lên. Giá làm gốc theo R11 | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaCoDinh` · `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R02 | decision | Bỏ (chốt Q1 ngày 14/12): giá **có** nhân thuế bán ra, vì bảng giá bán là giá đã gồm thuế; xem R01 | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R03 | policy | Mỗi đơn vị tính tính và làm tròn riêng, nên giá thùng có thể khác số lon × giá lon | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaCoDinh` |
| R04 | invariant | Không ghi đè bảng giá khác (công ty, chi nhánh khai tay), không hồi tố chứng từ đã lập; chỉ ghi các bảng tự động | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R05 | invariant | Một ô giá cho mỗi bảng giá × mã hàng × đơn vị tính; ghi lại cùng dữ liệu không tạo dòng trùng | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` |
| R06 | exception | Thiếu cả giá mua NCC lẫn giá vốn, giá làm gốc bằng 0, thiếu tỷ lệ lãi, tỷ lệ âm hoặc hệ số sai: cảnh báo, giữ giá cũ | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R07 | policy | Tỷ lệ 0% được phép, tỷ lệ âm không. Mặt hàng ngừng theo dõi hoặc không bán bị gỡ khỏi bảng tự động | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` |
| R08 | policy | Tự tính lại khi lưu mặt hàng, khi sửa hay xoá giá mua (MH38, thẻ Giá mua ở DM10, nhập Excel giá mua) cùng giao dịch, khi tính giá vốn, và khi bấm Cập nhật giá tự động | `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R09 | policy | Mỗi lần đổi ghi giá cũ, giá mới và trạng thái vào nhật ký thao tác. Xuất Excel lịch sử để đợt sau (Q8) | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R10 | invariant | Chạy lại bao nhiêu lần cũng ra cùng kết quả. Chưa thấy chặn lượt tính cũ ghi đè giá mới (FR13 cũ) | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` |
| R11 | policy | Bảng toàn công ty: giá làm gốc = giá mua NCC cao nhất còn hiệu lực hôm nay, trên mọi NCC, mọi chi nhánh và cả dòng giá chung; quy về chưa thuế và về ĐVT gốc. Mã chưa khai giá mua thì lấy giá vốn bình quân kỳ đã tính gần nhất | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaMuaNccCaoNhat` · `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaVonApGia` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R12 | decision | Bảng toàn công ty giữ mã `TU-DONG` (không thêm CO-DINH), luôn được ghi. Theo chi nhánh (R15): thêm mỗi chi nhánh một bảng `TU-DONG-<mã chi nhánh>`; shop dùng bảng của chi nhánh gần nhất phía trên, thiếu thì `TU-DONG`; thứ tự với bảng công ty và bảng chi nhánh khai tay giữ như NT-DM-024 | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#bangGiaTuDong` · `apps/api/src/modules/catalog/gia-ty-le-lai.ts#bangGiaTuDongChiNhanh` · `db/migrations/0251_gia_tu_dong_theo_chi_nhanh.sql` · `docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md` |
| R13 | policy | Tỷ lệ lãi kế thừa theo thứ tự mặt hàng → nhóm → nhãn → ngành | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R14 | policy | Màn gợi ý giá ghi nguồn giá làm gốc (NCC, chi nhánh, giá, số giá mua đã so) và nút mở MH38 lọc sẵn dòng cao nhất; nguồn là giá vốn thì mở ACC49 | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#tenNguon` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R15 | decision | Cài đặt chung phạm vi giá bán tự động: một giá toàn quốc (mặc định) hoặc theo chi nhánh. Cờ nằm trên bảng `TU-DONG`; đổi ở DM14 (quyền `settings:write`, hỏi lại), ghi nhật ký trước / sau và ghi lại giá tự động ngay trong cùng giao dịch | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#datPhamViGia` · `apps/api/src/modules/catalog/gia-ty-le-lai.ts#docPhamViGia` · `docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md` |
| R16 | policy | Chi nhánh = đơn vị đang dùng có tên cấp "Chi nhánh" ở sơ đồ tổ chức; gồm mọi đơn vị bên dưới. Chưa có đơn vị nào như vậy thì không bật được theo chi nhánh | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#chiNhanhCuaDonVi` · `docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md` |
| R17 | policy | Giá làm gốc của một chi nhánh, theo thứ tự: giá mua NCC khai cho chính chi nhánh hoặc đơn vị bên dưới → cấp trên gần nhất → Công ty (gốc cây hoặc ô đơn vị để trống) → giá vốn bình quân các nhóm tính giá trong chi nhánh; trong một mức lấy giá cao nhất | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaGocChiNhanh` · `docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md` |
| R18 | exception | Trong mức được dùng, giá NCC cao nhất chênh trên 15% so với thấp nhất: cảnh báo, vẫn ghi theo giá cao nhất | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaGocChiNhanh` · `docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md` |
| R19 | policy | Bảng chi nhánh không còn dùng (đổi về một giá toàn quốc, hoặc đơn vị thôi là chi nhánh) bị tắt Đang dùng, giữ dữ liệu để bật lại | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md` |
| R20 | policy | Cảnh báo có mã ổn định (`thieu-goc` · `goc-0` · `thieu-lai` · `lai-am` · `he-so` · `chenh-ncc`), kèm chi nhánh; màn hiện kết quả bằng hộp kết quả gom theo mã, không bằng `window.alert` | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `apps/web/src/features/catalog/KetQuaGiaTuDong.tsx` |
| R21 | decision | **Đã duyệt 01/01/2027, chưa có mã (KT-MOI-E-1).** Giá trước thuế là số gốc; giá khách trả là số tính ra từ giá gốc, mức thuế tại ngày bán và luật làm tròn. Bảng giá phải có loại giá, giá trước thuế, ngày hiệu lực và bản niêm yết; đường phát giá trả cả hai số, máy bán cũ vẫn nhận đúng giá đang dùng. **Hôm nay** bảng giá chỉ lưu giá đã gồm thuế | [open-kiot ADR-0013](https://github.com/hoanganh8389/open-kiot/blob/main/docs/adr/ADR-0013-gia-goc-truoc-thue.md) · `db/migrations/0002_goc_danh_muc.sql` (chú thích bảng `product_prices`) |
| R22 | decision | **Đã duyệt 01/01/2027, chưa có mã (KT-MOI-E-2).** Bảng giá tự động tính giá trước thuế rồi mới ra giá niêm yết, cùng bộ mẫu từng đồng với máy bán. Mức thuế đổi thì lập bản giá mới để cửa hàng duyệt từng nhóm hàng, không đổi giá trên kệ trong im lặng. **Hôm nay** hàm nhân thẳng thuế vào giá và chỉ lưu kết quả | [open-kiot ADR-0013](https://github.com/hoanganh8389/open-kiot/blob/main/docs/adr/ADR-0013-gia-goc-truoc-thue.md) · `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaCoDinh` |

## Chưa quyết

Q8: xuất Excel lịch sử giá, để đợt sau.

## Quyết định

| Ngày | Câu | Chốt | Nguồn |
|---|---|---|---|
| 14/12/2026 | Q1 thuế | Nhân (1 + thuế bán ra) ngay trong giá | NT-DM-025 §4 |
| 14/12/2026 | Q3, Q4, Q6 bảng giá | Một bảng TU-DONG chung, đổi sang công thức này | NT-DM-025 §4 |
| 14/12/2026 | Q5, Q7, Q8 | Kế thừa tỷ lệ; giữ quyền DM10, DM14; lịch sử ở nhật ký thao tác | NT-DM-025 §4 |
| 15/12/2026 | NT-DM-028 phạm vi | Một giá toàn quốc hoặc theo chi nhánh; thứ tự giá làm gốc của chi nhánh; ngưỡng chênh 15% | NT-DM-028 §2 |
| 01/01/2027 | Giá gốc | Giá trước thuế là số gốc cho cả Kế toán và Kiot; chưa có mã (R21, R22). Chính sách của dự án, chưa có kế toán trưởng ký | [open-kiot ADR-0013](https://github.com/hoanganh8389/open-kiot/blob/main/docs/adr/ADR-0013-gia-goc-truoc-thue.md) |
| 15/12/2026 | Q2 giá làm gốc | Giá mua NCC cao nhất, không có thì giá vốn bình quân (thay "không lấy giá mua NCC" của 14/12) | NT-DM-027 §2 |

Bốn mâu thuẫn của bản 0.1.x (gồm thuế hay chưa, hai công thức, thiếu giá vốn, một hay hai bảng) đã giải bằng các chốt trên.

## Mâu thuẫn chưa giải

- **Ghi chú trong mã còn chữ cũ.** Dấu thay đổi đầu `apps/api/src/modules/catalog/gia-ty-le-lai.ts` còn ghi "KHÔNG nhân thuế"; ghi chú của bảng TU-DONG (`#bangGiaTuDong`) còn ghi "giá vốn ×" dù giá làm gốc nay là giá mua NCC. Hàm và test đã đúng chốt; chỉ chữ cũ.
- **NT-DM-025 chưa trỏ sang NT-DM-027.** Ai đọc riêng phiếu 025 sẽ thấy Q2 "không lấy giá mua NCC".

## Màn và mockup

| Màn | Đang có |
|---|---|
| M01 · DM10 Mặt hàng, thẻ Giá bán | giá bảng TU-DONG từng ĐVT, ô tỷ lệ lãi, câu nguồn giá làm gốc và nút **Xem** mở MH38 / ACC49 (R14) |
| M02 · DM14 Bảng giá bán | ô chọn phạm vi (R15); bảng tự động toàn công ty và từng chi nhánh, chỉ đọc; xem trước một bảng chi nhánh dùng giá làm gốc của chi nhánh đó; hộp kết quả (R20) |
| MH38 Bảng giá mua | nhận `?sku=&ncc=&cn=` để mở bảng chi tiết lọc sẵn |

Mockup của bản đề xuất: `docs/dac-ta-nghiep-vu/gia-ban-co-dinh/mockup-m01.svg`, `mockup-m02.svg` (vẽ trước chốt, cột CO-DINH riêng không còn). Đã dùng tới R22, FR13, UAT19, Q8; lần sau đánh số tiếp.

## Test

`apps/api/test/nt-dm-025-gia-ban-co-dinh.test.ts` · `apps/api/test/nt-dm-027-gia-ban-theo-gia-ncc.test.ts` (T1–T5) · `apps/api/test/nt-dm-024-gia-tu-dong-ty-le-lai.test.ts` · `apps/api/test/gia-ty-le-lai.test.ts` · `apps/api/test/nt-dm-028-gia-tu-dong-theo-chi-nhanh.test.ts` (T0–T6, T5b) · `apps/web/src/features/catalog/KetQuaGiaTuDong.test.tsx`

## Dùng lại

Công thức, cách chọn giá làm gốc và cách xử lý thiếu dữ liệu dùng lại được. Trước khi dùng phải trả lời: bảng giá của mình gồm thuế hay chưa, và giá làm gốc là giá mua hay giá vốn.

## Nghiệm thu

NT-DM-025, NT-DM-027 và NT-DM-028 "Chờ nghiệm thu"; thử tay ở mục 5 phiếu 025 và mục 4 phiếu 027. Chưa có biên bản.

## Lịch sử

- 01/01/2027: 0.4.0, theo quyết định của chủ dự án: thêm R21, R22; R01 giữ vì vẫn là mã đang chạy. Không đổi mã.
- 16/12/2026: 0.3.0, theo chốt NT-DM-028 (15/12): giá bán tự động theo chi nhánh. Thêm R15–R20; R04, R11, R12 nói rõ phạm vi. Ghim lại `de439d59d` (main).
- 15/12/2026: 0.2.1, mục Chưa quyết và Mâu thuẫn chỉ còn phần đang mở. Không đổi quy tắc.
- 15/12/2026: 0.2.0, theo chốt NT-DM-025 (14/12) và NT-DM-027 (15/12): nhân thuế, giá làm gốc là giá mua NCC cao nhất, một bảng TU-DONG. Quy tắc R01–R10 giữ số, R02 bỏ, thêm R11–R14. Ghim lại `6c989f417`.
- 14/12/2026: 0.1.1, thêm mục Màn và mockup để tài liệu sau vẽ tiếp. Không đổi quy tắc, không chốt câu nào.
- 14/12/2026: 0.1.0, tạo từ đặc tả lúc tiếp nhận yêu cầu.

## Ghi công

Người chỉ đạo tiếp nhận: Johnny Chu. Chốt và mã: Võ Hoàng (NT-DM-025, NT-DM-027, NT-DM-028) theo yêu cầu phòng kế toán. Người soạn đặc tả ban đầu: chưa rõ, tài liệu nguồn không ghi.

## Nguồn

- Phiếu: `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md`, `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md`, `docs/nghiem-thu/danh-muc/NT-DM-028-gia-ban-tu-dong-theo-chi-nhanh.md`
- Mã: `apps/api/src/modules/catalog/gia-ty-le-lai.ts`
- Thứ tự lấy giá đang chạy: `db/migrations/0245_gia_tu_dong_hang_chinh.sql`, `docs/huong-dan/bang-gia.md`
