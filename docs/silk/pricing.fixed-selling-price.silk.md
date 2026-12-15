---
silk: bizcity_silk_thread@1
id: pricing.fixed-selling-price
title: Giá bán cố định theo giá vốn và tỷ lệ lãi (CO-DINH)
intent: Khai tỷ lệ lãi ở mặt hàng, phần mềm tự tính giá bán cố định theo từng đơn vị tính và đưa sang bảng giá riêng.
keywords: [giá bán, giá bán cố định, bảng giá, tỷ lệ lãi, giá vốn, làm tròn, CO-DINH, TU-DONG, DM10, DM14, selling price, markup, price list]
version: 0.1.1
language: vi
repo: hoanganh8389/open-ketoan
commit: f92a8966af66814165e25e0701e4394f4fbcb47d
updated: 2026-12-14
origin: native
spec: proposed
implementation: spec-only
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:hoanganh8389]
related: [catalog.item-identity, inventory.fifo-costing]
---

<!-- [2026-12-14 07:25 PM Johnny Chu - Chu Hoàng Anh] MAT-12 — sợi native đầu tiên, tạo lúc tiếp nhận yêu cầu, trước khi có mã -->
<!-- [2026-12-14 09:29 PM Johnny Chu - Chu Hoàng Anh] MAT-13 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->

# Silk — Giá bán cố định (CO-DINH)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Nháp. Mọi quy tắc dưới đây là **đề xuất trong đặc tả**, chưa bộ phận nào chốt và chưa có mã. Đọc mục Mâu thuẫn trước khi dùng.

## Ý định

Biết ngay giá bán đạt tỷ lệ lãi yêu cầu cho từng đơn vị tính mà không tính tay, không đụng bảng giá công ty và chứng từ đã lập. Ngoài phạm vi: sổ cái, định khoản, cách tính giá vốn.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | policy | Đề xuất: giá = giá vốn cơ sở × hệ số quy đổi × (1 + tỷ lệ lãi / 100), làm tròn đến 500 đ gần nhất, điểm giữa làm tròn lên. Chưa có mã (FR01–FR03) | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R02 | policy | Đề xuất: không nhân thuế GTGT trong công thức; giá là giá chưa thuế. Chưa có mã | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R03 | policy | Đề xuất: mỗi đơn vị tính tính và làm tròn riêng, nên giá thùng có thể khác số lon × giá lon. Chưa có mã (FR03) | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R04 | invariant | Đề xuất: không ghi đè bảng giá khác, không hồi tố chứng từ đã lập (FR10) | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R05 | invariant | Đề xuất: một ô giá cho mỗi bảng giá × mã hàng × đơn vị tính; lưu lại cùng dữ liệu không tạo trùng (FR04–FR06) | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R06 | exception | Đề xuất: thiếu giá vốn, giá vốn bằng 0, thiếu tỷ lệ lãi hoặc hệ số sai thì cảnh báo và giữ giá hợp lệ cũ. Chưa có mã | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R07 | policy | Đề xuất: tỷ lệ 0% được phép, tỷ lệ âm không được. Hàng ngừng sử dụng không áp cho giao dịch mới | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R08 | policy | Đề xuất: tự tính lại khi lưu tỷ lệ lãi, giá vốn được xác nhận, đổi hệ số, thêm đơn vị tính. Thoát không lưu thì không đổi (FR04) | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R09 | policy | Đề xuất: giá chỉ đọc; mỗi lần đổi ghi giá cũ, giá mới, thời điểm, trạng thái. Lịch sử chưa có mã (FR07–FR09) | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |
| R10 | invariant | Đề xuất: đồng bộ lỗi thì chạy lại an toàn; lượt tính cũ không ghi đè giá mới. Chưa có mã (FR11–FR13) | `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md` |

## Chưa quyết

Q1 cộng thuế khi lập chứng từ · Q2 giá vốn chính thức và lúc xác nhận · Q3 vị trí trong thứ tự lấy giá, nhất là hàng chính · Q4 phạm vi HO, chi nhánh, shop · Q5 kế thừa tỷ lệ lãi từ nhóm · Q6 chạy song song với TU-DONG bao lâu · Q7 quyền · Q8 thời hạn lịch sử. Đề xuất từng câu: mục 7 của phiếu. Đừng chọn thay bộ phận nghiệp vụ.

## Mâu thuẫn chưa giải

- **Giá gồm thuế hay chưa.** Bảng `product_prices` quy ước giá đã gồm thuế (`db/migrations/0002_goc_danh_muc.sql`), R02 thì chưa thuế. Máy bán lấy thẳng giá CO-DINH với thuế 10% thì lãi 10% còn 0%.
- **Hai công thức cho cùng một ô tỷ lệ lãi.** TU-DONG nhân thuế, làm tròn lên 1.000 đ (`apps/api/src/modules/catalog/gia-ty-le-lai.ts#capNhatGiaTuDong`). Kế toán chốt cách đó cùng ngày 14/12 ở `docs/nghiem-thu/danh-muc/NT-DM-024-gia-tu-dong-ty-le-lai.md`.
- **Thiếu giá vốn.** R06 giữ giá cũ; TU-DONG lấy giá mua nhà cung cấp thay (`apps/api/src/modules/catalog/gia-ty-le-lai.ts#giaVonApGia`).
- **Một hay hai bảng tự động.** Cơ sở dữ liệu chỉ cho một bảng mỗi đơn vị (`db/migrations/0242_gia_ban_tu_dong.sql#price_lists_mot_bang_tu_dong`).

## Màn và mockup

| Màn | Đang có | Phần đề xuất (chưa có mã) | Mockup gần nhất |
|---|---|---|---|
| M01 · DM10 Mặt hàng, thẻ Giá bán | cột giá TU-DONG, ô tỷ lệ lãi | 1 cột giá CO-DINH và lãi trên giá vốn (FR01, FR03, FR07) · 2 câu nhắc giá chưa thuế, mở lịch sử (FR02, FR09) | `docs/dac-ta-nghiep-vu/gia-ban-co-dinh/mockup-m01.svg` |
| M02 · DM14 Bảng giá bán | lưới bảng giá, bảng tự động không cho gõ tay | 3 bảng giá CO-DINH chỉ đọc (FR04, FR08) · 4 cột giá, lúc cập nhật, trạng thái (FR07, FR11) · 5 lịch sử giá (FR09) | `docs/dac-ta-nghiep-vu/gia-ban-co-dinh/mockup-m02.svg` |

Tài liệu gần nhất: `docs/dac-ta-nghiep-vu/gia-ban-co-dinh/gia-ban-co-dinh.md`. Đã dùng tới R10, FR13, UAT19, Q8; lần sau đánh số tiếp.

## Dùng lại

Công thức và cách xử lý thiếu dữ liệu dùng lại được. Trước khi dùng phải trả lời hai câu: bảng giá của mình gồm thuế hay chưa, và giá vốn nào là chính thức.

## Nghiệm thu

17 tình huống UAT01–UAT17 ở mục 5 của phiếu. Chưa chạy.

## Lịch sử

- 14/12/2026: 0.1.1, thêm mục Màn và mockup để tài liệu sau vẽ tiếp. Không đổi quy tắc, không chốt câu nào.
- 14/12/2026: 0.1.0, tạo từ đặc tả lúc tiếp nhận yêu cầu.

## Ghi công

Người chỉ đạo tiếp nhận: Johnny Chu. Người soạn đặc tả: chưa rõ, tài liệu nguồn không ghi.

## Nguồn

- Phiếu: `docs/nghiem-thu/danh-muc/NT-DM-025-gia-ban-co-dinh.md`
- Thứ tự lấy giá đang chạy: `db/migrations/0245_gia_tu_dong_hang_chinh.sql`, `docs/huong-dan/bang-gia.md`
