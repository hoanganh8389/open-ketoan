---
silk: bizcity_silk_thread@1
id: purchasing.purchase-policy
title: Chính sách mua hàng có và ngoài hợp đồng (MH04)
intent: Khai chiết khấu, khuyến mại, CKTT, thưởng của nhà cung cấp một lần ở MH04; phần mềm tự áp lên đơn đặt và phiếu nhập đúng thứ tự, chỉ khi chính sách đã duyệt.
keywords: [chính sách mua, chiết khấu thương mại, khuyến mại NCC, CKTT, thưởng doanh số, hợp đồng mua, ngoài hợp đồng, MH04, purchase policy, supplier discount]
version: 0.2.0
language: vi
repo: hoanganh8389/open-ketoan
commit: d57812d523f356d53e7281ecef0441e16b1fa6a2
updated: 2026-12-20
origin: retrospective
spec: decided
implementation: implemented
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:Thuy2k]
---

<!-- [2026-12-15 09:52 PM Johnny Chu - Chu Hoàng Anh] MAT-16c — Silk Continuity: sợi mới trích từ tài liệu 58 và mã MH04 của Thủy (766c2c3b2, 58173925e); chưa được người nghiệp vụ duyệt; chưa có đồng ý công bố nên giữ trong repo -->
<!-- [2026-12-20 12:06 AM Johnny Chu - Chu Hoàng Anh] SCG-8 — EVOLVE: R02, R03 theo bước Chờ duyệt / Từ chối (0253, CSTM); thêm R11 chính sách thương mại không áp vào phiếu -->

# Silk — Chính sách mua hàng (MH04)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp trích lại. Trạng thái lấy theo tài liệu và mã tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Một danh sách mọi chính sách mua (theo hợp đồng và ngoài hợp đồng) ở Danh mục › Mua hàng › MH04. Chính sách là chứng từ không có sự kiện kinh tế: không ghi sổ, không bút toán; tiền chỉ phát sinh khi nhập mua. **Cảnh báo:** chính sách ngoài hợp đồng áp cả đơn theo hợp đồng, nhưng xếp sau chính sách của hợp đồng khi cùng thứ tự áp. Trợ lý phiếu nhập chỉ cảnh báo, đối chiếu, không tự đổi phiếu.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | invariant | Chính sách không ghi sổ, không bút toán; nằm trong sổ chứng từ với `doc_type = pricing.policy` | `docs/nghiep-vu/58-chinh-sach-mua-hang-danh-muc.md` · `db/migrations/0249_vong_doi_chinh_sach_mua.sql` |
| R02 | invariant | Chỉ chính sách **Đã duyệt** và đang áp dụng mới áp lên đơn hay phiếu. Nháp, Chờ duyệt, Từ chối không áp cho ngày nào, kể cả khi bản trước từng được duyệt. Dữ liệu cũ không có trạng thái thì coi là đã duyệt | `modules/mua-hang/domain/src/engine.ts#chuaDuyet` · `modules/mua-hang/domain/src/engine.ts#policyApplies` |
| R03 | policy | Vòng đời Nháp → Chờ duyệt → Đã duyệt → Ngừng áp dụng → Áp dụng lại. Chờ duyệt thì khoá sửa: rút về Nháp hoặc người duyệt Từ chối (bắt buộc lý do), sửa rồi trình lại từ bước đầu. Duyệt nhiều bước thì chưa tới bước cuối chưa áp. Từ Nháp vẫn duyệt thẳng được. Duyệt, từ chối, bỏ duyệt, ngừng cần quyền `mua-hang:policy-approve` | `apps/api/src/phan-he/mua-hang/store.ts#doiTrangThaiChinhSach` · `db/migrations/0253_trinh_duyet_chinh_sach_mua.sql` · `docs/nghiep-vu/58-chinh-sach-mua-hang-danh-muc.md` |
| R04 | exception | Bỏ duyệt khi chính sách đã áp vào phiếu thì bị từ chối (409); dùng Ngừng áp dụng. Ngừng áp từ hôm nay, phiếu ngày trước giữ nguyên | `docs/nghiep-vu/58-chinh-sach-mua-hang-danh-muc.md` |
| R05 | policy | Chính sách của hợp đồng X chỉ áp phiếu theo X. Chính sách ngoài hợp đồng (chiết khấu, khuyến mại, CKTT, lô / hạn dùng) áp mọi phiếu của NCC, có hay không hợp đồng | `modules/mua-hang/domain/src/engine.ts#contractAppliesDoc` |
| R06 | policy | Điều khoản hợp đồng (hạn mức, hạn thanh toán) và thưởng theo kỳ / chỉ tiêu tách bạch: ngoài hợp đồng chỉ áp phiếu không theo hợp đồng | `modules/mua-hang/domain/src/engine.ts#contractAppliesDoc` |
| R07 | policy | Nhiều chính sách cùng khớp: thứ tự áp trước (màn ghi 1 = áp trước, lưu thành số lớn thắng; không xếp sau cùng) → cùng thứ tự thì hợp đồng trước ngoài hợp đồng → phạm vi hẹp hơn trước | `modules/mua-hang/domain/src/engine.ts#soUuTien` · `modules/mua-hang/domain/src/engine.ts#findPolicy` |
| R08 | policy | Hiệu lực xét theo ngày chứng từ của phiếu (trống thì ngày hạch toán) | `modules/mua-hang/domain/src/engine.ts#policyApplies` |
| R09 | policy | Giá mua: giá hợp đồng trước, không có mới lấy giá ngoài hợp đồng của NCC | `docs/nghiep-vu/58-chinh-sach-mua-hang-danh-muc.md` |
| R10 | policy | Lập qua giao diện mặc định Ghi nháp; lập qua API hay nạp dữ liệu không gửi `docStatus` thì coi là đã duyệt (giữ tương thích) | `docs/nghiep-vu/58-chinh-sach-mua-hang-danh-muc.md` |
| R11 | policy | Chính sách thương mại (trưng bày, tiếp thị, vận chuyển…, loại `trade_support`) không áp vào phiếu nhập: chỉ theo dõi thực hiện và đối soát với nhà cung cấp | `modules/mua-hang/domain/src/thuong-mai.ts` |

## Luồng

Một dòng phiếu nhập hay đơn đặt tìm chính sách áp, theo `modules/mua-hang/domain/src/engine.ts#findPolicy`.

1. Bỏ chính sách chưa duyệt (nháp, chờ duyệt, từ chối) hoặc đã ngừng (R02, R03)
2. Bỏ chính sách không áp cho hợp đồng của phiếu: của hợp đồng khác, hoặc điều khoản / thưởng ngoài hợp đồng khi phiếu theo hợp đồng (R05, R06)
3. Bỏ chính sách ngoài hiệu lực tại ngày chứng từ, sai NCC, nhãn, mã hoặc chi nhánh (R08)
4. Còn nhiều thì xếp theo thứ tự áp → hợp đồng trước → phạm vi hẹp trước, lấy chính sách đứng đầu (R07)

## Ví dụ minh hoạ

NCC A có hợp đồng HĐ-A. Mặt hàng X giá 1.000.000, đặt 100. Theo kịch bản 1–8 của tài liệu 58; dữ liệu giả định.

| Bước | Chính sách đang có | Đơn không hợp đồng | Đơn theo HĐ-A |
|---|---|---|---|
| 1 | CK 5% ngoài hợp đồng, còn Nháp | không chiết khấu | không chiết khấu |
| 1b | Trình duyệt CK 5%, đang Chờ duyệt | không chiết khấu | không chiết khấu |
| 2 | Duyệt CK 5% | 5% | 5% |
| 3 | Thêm CK 3% của HĐ-A, cùng thứ tự | 5% | 3% (hợp đồng thắng) |
| 4 | Chính sách ngoài hợp đồng thứ tự 1 | 5% | 5% (xét trước) |
| 5 | Cả hai thứ tự 1 | 5% | 3% |

## Test

`apps/api/test/chinh-sach-ngoai-hop-dong.test.ts` · `apps/web/src/phan-he/mua-hang/chinh-sach/trang-thai.test.ts`

Chạy lại 20/12/2026 trên CSDL test mới: `apps/api/test/chinh-sach-thuong-mai.test.ts` 10/10. `apps/api/test/chinh-sach-ngoai-hop-dong.test.ts` 1/4 khi chạy từ 0 đến 7 giờ sáng giờ Việt Nam, vì test lấy ngày theo UTC còn máy chủ theo giờ Việt Nam; thay bằng ngày Việt Nam thì 4/4. Chưa có test riêng cho Chờ duyệt, Từ chối và duyệt nhiều bước: R03 đọc từ mã.

## Nghiệm thu

Tài liệu 58 có 20 kịch bản cho tester (mục 6). Không thấy phiếu nghiệm thu riêng cho MH04.

## Dùng lại

Dùng lại được cho mọi ngành mua theo hợp đồng NCC. Trước khi dùng phải chốt: chính sách ngoài hợp đồng có áp đơn theo hợp đồng hay không, và khi tranh nhau thì hợp đồng hay thứ tự áp đứng trước.

## Lịch sử

- 20/12/2026 (0.2.0): R02, R03 theo migration 0253 (Nguyễn Văn Thủy, CSTM); thêm R11 — hồi cứu (retrospective), không tính là bằng chứng native. Câu cũ bị thay: R02 chỉ nói Nháp; R03 chỉ có Nháp → Đã duyệt.

## Ghi công

Theo tài liệu và lịch sử Git: Nguyễn Văn Thủy (thiết kế tài liệu 58, mã MH04, áp theo ngày chứng từ, trình duyệt / từ chối và chính sách thương mại).

## Nguồn

- Tài liệu: `docs/nghiep-vu/58-chinh-sach-mua-hang-danh-muc.md`
- Mã: `modules/mua-hang/domain/src/engine.ts`, `db/migrations/0249_vong_doi_chinh_sach_mua.sql`
