---
silk: bizcity_silk_thread@1
id: accounting.document-adjustment
title: Điều chỉnh và huỷ chứng từ đã ghi sổ (DIEUCHINH)
intent: Chứng từ đã ghi sổ không bỏ ghi sổ, không sửa tại chỗ, không xoá: muốn sửa thì lập phiếu điều chỉnh số mới tham chiếu phiếu trước và phiếu gốc, ghi sổ thì đảo phiếu trước; muốn bỏ thì Huỷ (đảo bút toán rồi khoá).
keywords: [điều chỉnh chứng từ, lập điều chỉnh, phiếu điều chỉnh, đã được điều chỉnh, huỷ chứng từ, đảo bút toán, bỏ ghi sổ, hoá đơn thay thế, lịch sử điều chỉnh, DIEUCHINH, document adjustment, reversal]
version: 0.1.2
language: vi
repo: hoanganh8389/open-ketoan
commit: bd7aabe23533a77c37f22fc8498e46720745b898
updated: 2026-12-20
origin: retrospective
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
related: [accounting.posting-traceability]
contributors: [gh:Thuy2k]
---

<!-- sinh bằng silk.mjs new; trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

<!-- [2026-12-20 01:08 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — nối quy tắc với ca kiểm chứng; gỡ mâu thuẫn tài liệu đã sửa; câu quy tắc không đổi -->
<!-- [2026-12-20 08:20 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — M3: nối từng quy tắc với phép kiểm phát hiện vi phạm và ca dựng vi phạm; câu quy tắc không đổi -->

# Silk — Điều chỉnh và huỷ chứng từ đã ghi sổ (DIEUCHINH)

## Ý định

Chứng từ đã ghi sổ không bỏ ghi sổ, không sửa tại chỗ, không xoá: muốn sửa thì lập phiếu điều chỉnh số mới tham chiếu phiếu trước và phiếu gốc, ghi sổ thì đảo phiếu trước; muốn bỏ thì Huỷ (đảo bút toán rồi khoá).

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Chứng từ đã ghi sổ không bỏ ghi sổ được (trừ đơn đặt hàng), không xoá được kể cả nháp — dùng Lập điều chỉnh hoặc Huỷ; áp cho chứng từ mua hàng, phiếu kho, phiếu thu / chi / báo có / báo nợ / phiếu kế toán | `apps/api/src/phan-he/mua-hang/service.ts#unapproveIn` |
| R02 | Lập điều chỉnh là chứng từ mới, số kế tiếp, cùng loại, tham chiếu phiếu trước và phiếu gốc của chuỗi kèm lý do; chỉ phiếu đã ghi sổ chưa bị điều chỉnh mới điều chỉnh được, mỗi lúc một phiếu điều chỉnh mở | `apps/api/src/phan-he/mua-hang/service.ts#banSaoDieuChinh` |
| R03 | Phiếu điều chỉnh còn nháp thì phiếu trước vẫn ghi sổ (Đang điều chỉnh); ghi sổ phiếu điều chỉnh thì đảo phiếu trước trong cùng giao dịch (bút toán âm, gỡ tồn, gỡ đối trừ) và phiếu trước thành Đã được điều chỉnh; phiếu trả tiền chuyển sang phiếu mới để đối trừ lại | `apps/api/src/phan-he/mua-hang/service.ts#apDieuChinh` |
| R04 | Huỷ phiếu đã ghi sổ = đảo bút toán rồi khoá, lưu người, lúc, lý do; từ chối khi còn phiếu điều chỉnh nháp, khi còn chứng từ khác đã ghi sổ dựa trên phiếu (trừ phiếu trả tiền), hoặc khi đã có thẻ tài sản ghi tăng từ phiếu; phiếu nhập kho có sẵn (nhập trước, mua sau) không huỷ mà trả về giá tạm tính | `apps/api/src/phan-he/mua-hang/dieu-chinh.ts#daoChungTuKeToan` |
| R05 | Hoá đơn thay thế / điều chỉnh, hoặc gắn hoá đơn nhận sau trên phiếu nhập đã ghi sổ thì lập phiếu điều chỉnh thay vì bỏ ghi sổ; phiếu đã có điều chỉnh thì làm trên phiếu điều chỉnh đó | `apps/api/src/phan-he/mua-hang/hoa-don-thay-the.ts#xuLyThayThe` |
| R06 | Không tính trùng trong chuỗi điều chỉnh: phiếu điều chỉnh chưa ghi sổ không tính vào số đã nhận của đơn đặt hàng | `modules/mua-hang/domain/src/dat-hang.ts#conHieuLuc` |
| R07 | Phiếu nhập kho đã có chứng từ mua hàng thì điều chỉnh từ chứng từ mua hàng, không từ Kho; trước khi ghi sổ điều chỉnh hoặc huỷ phiếu kho, báo nếu tồn âm (nhắc, không chặn) | `apps/api/src/phan-he/kho/phieu-kho.ts#dieuChinhCua` |
| R08 | Lịch sử điều chỉnh chỉ đọc: phiếu gốc và mọi phiếu điều chỉnh theo thứ tự lập, kèm trạng thái, lý do, người, lúc, hoá đơn từng bản | `apps/api/src/phan-he/mua-hang/dieu-chinh.ts#lichSuDieuChinh` |

## Ghi công

- gh:Thuy2k — làm ra luật trong hoanganh8389/open-ketoan#1955@183e9048d5f94b0ad04820bb4088862f2e3def99, hoanganh8389/open-ketoan#1969@c6a65a69d20a0d70ff369389b2753ee482327fe7

## Lịch sử

- 2026-12-20 (0.1.2): nối R01–R08 với phép kiểm tự phát hiện vi phạm; câu quy tắc không đổi. Giới hạn: phép kiểm R01–R04, R08 xét chứng từ mua hàng; phiếu thu / chi / báo có / báo nợ / phiếu kế toán mới có ca kiểm chứng, chưa có phép kiểm vi phạm riêng.
- 2026-12-19: hồi cứu (origin retrospective) từ hoanganh8389/open-ketoan#1955@183e9048d5f94b0ad04820bb4088862f2e3def99, hoanganh8389/open-ketoan#1969@c6a65a69d20a0d70ff369389b2753ee482327fe7; không tính là bằng chứng native (UIU-05b).
- 2026-12-20 (0.1.1): nối R01–R08 với ca kiểm chứng; hai hướng dẫn và kịch bản kiểm thử mua hàng đã theo luật Lập điều chỉnh / Huỷ.

## Kiểm chứng

| Quy tắc | Vai | Tệp | Ca |
|---|---|---|---|
| R01 | positive | `apps/api/test/vong-doi-phieu-tien.test.ts` | nháp → sửa nháp → ghi sổ → (không bỏ ghi sổ) Lập điều chỉnh 2 lần → Huỷ phiếu cuối; sổ chỉ tính phiếu cuối; xoá nháp |
| R01 | negative | `apps/api/test/mua-hang-dieu-chinh.test.ts` | Bỏ ghi bị chặn; Lập điều chỉnh: phiếu mới nháp, sổ bản cũ còn nguyên tới khi ghi sổ phiếu mới; ghi sổ → bản cũ đảo về 0, phiếu mới = 12 lon — tệp đã gỡ 30/12 (ghi sổ là chốt, tạm không Lập điều chỉnh); đề xuất viết lại khi mở lại |
| R01 | negative | `apps/api/test/phieu-kho.test.ts` | Ghi = chờ duyệt (tồn, sổ chưa đổi), sửa khi chờ, chỉ người có quyền duyệt mới duyệt; Duyệt: tồn tăng, Nợ 156 / Có TK của lý do; đã ghi sổ: Lập điều chỉnh 2 lần (tồn chỉ phiếu cuối), Huỷ = đảo; huỷ phiếu chờ |
| R02 | positive | `apps/api/test/dieu-chinh-phieu-mua.test.ts` | ghi sổ 5 thùng → Bỏ ghi bị chặn → Lập điều chỉnh 6 thùng (ngày mới) → điều chỉnh lần 2 thành 7 thùng: phiếu cũ đảo hết, chỉ phiếu cuối tính tồn / công nợ / sổ cái — tệp đã gỡ 30/12 (ghi sổ là chốt, tạm không Lập điều chỉnh); đề xuất viết lại khi mở lại |
| R03 | positive | `apps/api/test/mua-hang-dieu-chinh.test.ts` | Bỏ ghi bị chặn; Lập điều chỉnh: phiếu mới nháp, sổ bản cũ còn nguyên tới khi ghi sổ phiếu mới; ghi sổ → bản cũ đảo về 0, phiếu mới = 12 lon — tệp đã gỡ 30/12 (ghi sổ là chốt, tạm không Lập điều chỉnh); đề xuất viết lại khi mở lại |
| R04 | positive | `apps/api/test/mua-hang-dieu-chinh.test.ts` | nhập nhầm: Huỷ phiếu đã ghi sổ (đảo bút toán), sổ không còn gì — tệp đã gỡ 30/12 (ghi sổ là chốt, tạm không Lập điều chỉnh); đề xuất viết lại khi mở lại |
| R04 | positive | `apps/api/test/phieu-kho.test.ts` | phiếu nhập chờ chứng từ (có NCC, giá tạm tính) → chứng từ mua lấy từ phiếu nhập: tồn không đổi, giá kho = giá mua, 33888 về 0, phải trả đủ thuế; huỷ chứng từ mua trả giá tạm tính |
| R04 | negative | `apps/api/test/cho-ghi-tang-2411.test.ts` | thẻ đã ghi tăng không sửa nguyên giá; phiếu mua có thẻ không Huỷ / không ghi sổ điều chỉnh được; xoá thẻ thì đảo bút toán, dòng quay lại |
| R05 | positive | `apps/api/test/hoa-don-thay-the-xu-ly.test.ts` | Xử lý: lập phiếu điều chỉnh (số mới, nháp) thay hoá đơn, ngày hạch toán giữ, gợi ý lệch SL; sửa + ghi sổ → phiếu cũ đảo, tồn chỉ còn phiếu mới |
| R05 | negative | `apps/api/test/hoa-don-thay-the-xu-ly.test.ts` | HĐ điều chỉnh cho HĐ thay thế: chọn nhầm phiếu cũ bị chỉ sang phiếu cuối; vào phiếu cuối → phiếu điều chỉnh mới (adjusts), giữ HĐ 201 |
| R02 | negative | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | phiếu đang có phiếu điều chỉnh nháp: không lập thêm, không huỷ được; huỷ phiếu nháp thì phiếu trước vẫn ghi sổ và điều chỉnh lại được |
| R03 | positive | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | phiếu trả tiền của phiếu cũ chuyển sang phiếu điều chỉnh khi ghi sổ, không chuyển khi còn nháp |
| R03 | negative | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | còn phiếu trả hàng đã ghi sổ dựa trên phiếu: không huỷ, không ghi sổ điều chỉnh được; huỷ phiếu trả hàng rồi thì được |
| R04 | negative | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | còn phiếu trả hàng đã ghi sổ dựa trên phiếu: không huỷ, không ghi sổ điều chỉnh được; huỷ phiếu trả hàng rồi thì được |
| R04 | negative | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | phiếu đang có phiếu điều chỉnh nháp: không lập thêm, không huỷ được; huỷ phiếu nháp thì phiếu trước vẫn ghi sổ và điều chỉnh lại được |
| R06 | positive | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | số đã nhận của đơn đặt không cộng phiếu điều chỉnh còn nháp; ghi sổ rồi thì chỉ tính phiếu cuối |
| R06 | negative | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | số đã nhận của đơn đặt không cộng phiếu điều chỉnh còn nháp; ghi sổ rồi thì chỉ tính phiếu cuối |
| R07 | positive | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | trước khi huỷ phiếu nhập kho: hàng đã xuất thì báo tồn âm, còn đủ hàng thì không báo |
| R07 | negative | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | điều chỉnh từ Kho bị từ chối và chỉ sang chứng từ mua; phiếu nhập và tồn giữ nguyên |
| R08 | positive | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | lịch sử điều chỉnh: từ phiếu nào cũng ra cả chuỗi theo thứ tự lập, kèm trạng thái và lý do |
| R08 | negative | `apps/api/test/dieu-chinh-dao-so-truy-vet.test.ts` | lịch sử điều chỉnh: từ phiếu nào cũng ra cả chuỗi theo thứ tự lập, kèm trạng thái và lý do |
| R01 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R01: phiếu đã ghi sổ bị đưa về nháp, hoặc bị xoá ⇒ PURCHASE_ADJUST_LEDGER báo |
| R01 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | PURCHASE_ADJUST_LEDGER |
| R02 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R02: hai phiếu điều chỉnh cho một phiếu; phiếu điều chỉnh không ghi lý do ⇒ báo |
| R02 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | PURCHASE_ADJUST_CHAIN |
| R03 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R03: ghi sổ phiếu điều chỉnh mà phiếu trước chưa đảo ⇒ báo con-but-toan |
| R03 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | PURCHASE_ADJUST_LEDGER |
| R04 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R04: phiếu huỷ mà bút toán còn, hoặc phiếu còn hiệu lực mà bút toán đã đảo ⇒ báo đúng loại |
| R04 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | PURCHASE_ADJUST_LEDGER |
| R05 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | hoá đơn thay thế đã nhận mà phiếu nhập còn theo hoá đơn gốc ⇒ INVOICE_REPLACEMENT_OPEN báo; xử lý xong ⇒ hết; khớp dsHoaDonThayThe |
| R05 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | INVOICE_REPLACEMENT_OPEN |
| R06 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R06: phiếu trước và phiếu điều chỉnh cùng hiệu lực (hàng nhận tính hai lần) ⇒ báo cung-hieu-luc |
| R06 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R06: tiến độ đơn đặt cộng cả phiếu điều chỉnh còn nháp ⇒ PURCHASE_ORDER_PROGRESS báo số đơn |
| R06 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | PURCHASE_ADJUST_CHAIN |
| R06 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | PURCHASE_ORDER_PROGRESS |
| R07 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R04: phiếu nhập kho có trước vẫn giữ bút toán khi huỷ chứng từ mua ⇒ không báo nhầm |
| R07 | detects | `apps/api/test/enterprise-layer.test.ts` | bán trước khi nhập: báo ngày âm đầu tiên; kỳ sau ngày âm thì không báo; bổ sung phiếu nhập thì hết |
| R07 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | RECEIPT_ADJUST_BYPASS |
| R07 | check | `packages/kernel/src/modules/periods/period.diagnostics.ts` | INVENTORY_NEGATIVE |
| R08 | detects | `apps/api/test/phep-kiem-dieu-chinh.test.ts` | R08: phiếu trước bị mất khỏi lịch sử, hoặc phiếu gốc ghi sai ⇒ báo dut-chuoi |
| R08 | check | `apps/api/src/phan-he/mua-hang/dieu-chinh.diagnostics.ts` | PURCHASE_ADJUST_CHAIN |

## Nguồn

- `apps/api/src/phan-he/mua-hang/service.ts`
- `apps/api/src/phan-he/mua-hang/dieu-chinh.ts`
- `apps/api/src/phan-he/mua-hang/hoa-don-thay-the.ts`
- `modules/mua-hang/domain/src/dat-hang.ts`
- `apps/api/src/phan-he/kho/phieu-kho.ts`
