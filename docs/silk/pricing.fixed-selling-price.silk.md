---
silk: bizcity_silk_thread@1
id: pricing.fixed-selling-price
title: Giá bán cố định theo giá mua NCC hoặc giá vốn và tỷ lệ lãi (TU-DONG)
intent: Khai tỷ lệ lãi ở mặt hàng, phần mềm tự tính giá bán cố định gồm thuế cho từng đơn vị tính từ giá mua NCC cao nhất (chưa có thì giá vốn) và ghi vào bảng giá tự động.
keywords: [giá bán, giá bán cố định, bảng giá, tỷ lệ lãi, giá vốn, làm tròn, CO-DINH, TU-DONG, DM10, DM14, selling price, markup, price list, giá mua NCC, MH38]
version: 0.2.1
language: vi
repo: hoanganh8389/open-ketoan
commit: 6c989f417ec7cd7d7e6929bb2c55b0606d96b2fb
updated: 2026-12-15
origin: native
spec: decided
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

# Silk — Giá bán cố định (bảng TU-DONG)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Kế toán đã chốt (NT-DM-025 ngày 14/12, NT-DM-027 ngày 15/12/2026) và đã có mã. Hai phiếu còn "Chờ nghiệm thu"; đợt cập nhật này đọc mã và test, không chạy lại test.

## Ý định

Biết ngay giá bán đạt tỷ lệ lãi yêu cầu cho từng đơn vị tính mà không tính tay, không đụng bảng giá công ty và chứng từ đã lập. Ngoài phạm vi: sổ cái, định khoản, cách tính giá vốn. **Cảnh báo:** giá làm gốc là giá mua NCC cao nhất, không phải giá vốn; mã có giá mua sẽ đổi giá bán khi cập nhật (giá mua cao hơn giá vốn thì giá bán tăng).

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | policy | Giá = làm tròn (giá làm gốc × hệ số quy đổi × (1 + tỷ lệ lãi / 100) × (1 + thuế bán ra / 100)) đến 500 đ gần nhất, điểm giữa làm tròn lên. Giá làm gốc theo R11 | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaCoDinh` · `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R02 | decision | Bỏ (chốt Q1 ngày 14/12): giá **có** nhân thuế bán ra, vì bảng giá bán là giá đã gồm thuế; xem R01 | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R03 | policy | Mỗi đơn vị tính tính và làm tròn riêng, nên giá thùng có thể khác số lon × giá lon | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaCoDinh` |
| R04 | invariant | Không ghi đè bảng giá khác (công ty, chi nhánh), không hồi tố chứng từ đã lập; chỉ ghi bảng tự động | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R05 | invariant | Một ô giá cho mỗi bảng giá × mã hàng × đơn vị tính; ghi lại cùng dữ liệu không tạo dòng trùng | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` |
| R06 | exception | Thiếu cả giá mua NCC lẫn giá vốn, giá làm gốc bằng 0, thiếu tỷ lệ lãi, tỷ lệ âm hoặc hệ số sai: cảnh báo, giữ giá cũ | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R07 | policy | Tỷ lệ 0% được phép, tỷ lệ âm không. Mặt hàng ngừng theo dõi hoặc không bán bị gỡ khỏi bảng tự động | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` |
| R08 | policy | Tự tính lại khi lưu mặt hàng, khi sửa hay xoá giá mua (MH38, thẻ Giá mua ở DM10, nhập Excel giá mua) cùng giao dịch, khi tính giá vốn, và khi bấm Cập nhật giá tự động | `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R09 | policy | Mỗi lần đổi ghi giá cũ, giá mới và trạng thái vào nhật ký thao tác. Xuất Excel lịch sử để đợt sau (Q8) | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` · `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R10 | invariant | Chạy lại bao nhiêu lần cũng ra cùng kết quả. Chưa thấy chặn lượt tính cũ ghi đè giá mới (FR13 cũ) | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong` |
| R11 | policy | Giá làm gốc = giá mua NCC cao nhất còn hiệu lực hôm nay, trên mọi NCC, mọi chi nhánh và cả dòng giá chung; quy về chưa thuế và về ĐVT gốc. Mã chưa khai giá mua thì lấy giá vốn bình quân kỳ đã tính gần nhất | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaMuaNccCaoNhat` · `apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaVonApGia` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R12 | decision | Một bảng tự động duy nhất, giữ mã `TU-DONG` (không thêm CO-DINH), chung toàn công ty; thứ tự lấy giá ở máy bán theo NT-DM-024 | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#bangGiaTuDong` · `db/migrations/0242_gia_ban_tu_dong.sql` · `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R13 | policy | Tỷ lệ lãi kế thừa theo thứ tự mặt hàng → nhóm → nhãn → ngành | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |
| R14 | policy | Màn gợi ý giá ghi nguồn giá làm gốc (NCC, chi nhánh, giá, số giá mua đã so) và nút mở MH38 lọc sẵn dòng cao nhất; nguồn là giá vốn thì mở ACC49 | `apps/api/src/modules/catalog/gia-ty-le-lai.ts#tenNguon` · `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md` |

## Chưa quyết

Q8: xuất Excel lịch sử giá, để đợt sau.

## Quyết định

| Ngày | Câu | Chốt | Nguồn |
|---|---|---|---|
| 14/12/2026 | Q1 thuế | Nhân (1 + thuế bán ra) ngay trong giá | NT-DM-025 §4 |
| 14/12/2026 | Q3, Q4, Q6 bảng giá | Một bảng TU-DONG chung, đổi sang công thức này | NT-DM-025 §4 |
| 14/12/2026 | Q5, Q7, Q8 | Kế thừa tỷ lệ; giữ quyền DM10, DM14; lịch sử ở nhật ký thao tác | NT-DM-025 §4 |
| 15/12/2026 | Q2 giá làm gốc | Giá mua NCC cao nhất, không có thì giá vốn bình quân (thay "không lấy giá mua NCC" của 14/12) | NT-DM-027 §2 |

Bốn mâu thuẫn của bản 0.1.x (gồm thuế hay chưa, hai công thức, thiếu giá vốn, một hay hai bảng) đã giải bằng các chốt trên.

## Mâu thuẫn chưa giải

- **Ghi chú trong mã còn chữ cũ.** Dấu thay đổi đầu `apps/api/src/modules/catalog/gia-ty-le-lai.ts` còn ghi "KHÔNG nhân thuế"; ghi chú của bảng TU-DONG (`#bangGiaTuDong`) còn ghi "giá vốn ×" dù giá làm gốc nay là giá mua NCC. Hàm và test đã đúng chốt; chỉ chữ cũ.
- **NT-DM-025 chưa trỏ sang NT-DM-027.** Ai đọc riêng phiếu 025 sẽ thấy Q2 "không lấy giá mua NCC".

## Màn và mockup

| Màn | Đang có |
|---|---|
| M01 · DM10 Mặt hàng, thẻ Giá bán | giá bảng TU-DONG từng ĐVT, ô tỷ lệ lãi, câu nguồn giá làm gốc và nút **Xem** mở MH38 / ACC49 (R14) |
| M02 · DM14 Bảng giá bán | bảng tự động chỉ đọc; xem trước theo tỷ lệ lãi với cột "Giá làm gốc" và nguồn (R14) |
| MH38 Bảng giá mua | nhận `?sku=&ncc=&cn=` để mở bảng chi tiết lọc sẵn |

Mockup của bản đề xuất: `docs/dac-ta-nghiep-vu/gia-ban-co-dinh/mockup-m01.svg`, `mockup-m02.svg` (vẽ trước chốt, cột CO-DINH riêng không còn). Đã dùng tới R14, FR13, UAT19, Q8; lần sau đánh số tiếp.

## Test

`apps/api/test/nt-dm-025-gia-ban-co-dinh.test.ts` · `apps/api/test/nt-dm-027-gia-ban-theo-gia-ncc.test.ts` (T1–T5) · `apps/api/test/nt-dm-024-gia-tu-dong-ty-le-lai.test.ts` · `apps/api/test/gia-ty-le-lai.test.ts`

## Dùng lại

Công thức, cách chọn giá làm gốc và cách xử lý thiếu dữ liệu dùng lại được. Trước khi dùng phải trả lời: bảng giá của mình gồm thuế hay chưa, và giá làm gốc là giá mua hay giá vốn.

## Nghiệm thu

NT-DM-025 và NT-DM-027 "Chờ nghiệm thu"; thử tay ở mục 5 phiếu 025 và mục 4 phiếu 027. Chưa có biên bản.

## Lịch sử

- 15/12/2026: 0.2.1, mục Chưa quyết và Mâu thuẫn chỉ còn phần đang mở. Không đổi quy tắc.
- 15/12/2026: 0.2.0, theo chốt NT-DM-025 (14/12) và NT-DM-027 (15/12): nhân thuế, giá làm gốc là giá mua NCC cao nhất, một bảng TU-DONG. Quy tắc R01–R10 giữ số, R02 bỏ, thêm R11–R14. Ghim lại `6c989f417`.
- 14/12/2026: 0.1.1, thêm mục Màn và mockup để tài liệu sau vẽ tiếp. Không đổi quy tắc, không chốt câu nào.
- 14/12/2026: 0.1.0, tạo từ đặc tả lúc tiếp nhận yêu cầu.

## Ghi công

Người chỉ đạo tiếp nhận: Johnny Chu. Chốt và mã: Võ Hoàng (NT-DM-025, NT-DM-027) theo yêu cầu phòng kế toán. Người soạn đặc tả ban đầu: chưa rõ, tài liệu nguồn không ghi.

## Nguồn

- Phiếu: `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md`, `docs/nghiem-thu/danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md`
- Mã: `apps/api/src/modules/catalog/gia-ty-le-lai.ts`
- Thứ tự lấy giá đang chạy: `db/migrations/0245_gia_tu_dong_hang_chinh.sql`, `docs/huong-dan/bang-gia.md`
