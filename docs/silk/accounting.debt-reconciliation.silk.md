---
silk: bizcity_silk_thread@1
id: accounting.debt-reconciliation
title: Đối trừ, đối chiếu và khớp công nợ
intent: Biết từng khoản nợ còn bao nhiêu, ghép tiền trả với chứng từ, in biên bản đối chiếu, sổ công nợ khớp sổ cái.
keywords: [công nợ, đối trừ, đối chiếu, CN07, debt, receivable, payable]
version: 0.1.0
language: vi
repo: hoanganh8389/open-ketoan
commit: b68e8fe6195c4e79a5525d6e4d1364886b03241d
updated: 2026-12-15
origin: retrospective
spec: mixed
implementation: implemented
verification: none
acceptance: not-recorded
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:hoanganh8389, gh:Thuy2k, gh:H-Joyy]
requires: [accounting.posting-traceability]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:09 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — ghim lại b68e8fe61: tệp nguồn đổi nhưng không chạm quy tắc nào (silk reconcile) -->

# Silk — Đối trừ, đối chiếu và khớp công nợ

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Ba việc khác nhau: đối trừ khoản trả với khoản nợ; biên bản đối chiếu hai bên ký; phép kiểm sổ chi tiết khớp sổ cái. Chữ ký đối chiếu của bên kia chưa được lưu trong phần mềm.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Tài khoản công nợ bắt buộc có đối tượng trên dòng | `docs/rules/RULE-LEDGER.md` · `packages/kernel/src/modules/ledger/ledger.service.ts#validateLines` |
| R02 | Khoản nợ là dữ liệu dẫn xuất, cập nhật trong giao dịch ghi sổ, dựng lại được | `docs/rules/RULE-LEDGER.md` · `packages/kernel/src/modules/debts/debt.service.ts#syncDebtItems` |
| R03 | Đối trừ ghép một khoản Nợ với một khoản Có cùng đối tượng, cùng tài khoản, không vượt số còn; khác tài khoản phải lập bút toán | `packages/kernel/src/modules/debts/debt.service.ts#allocate` |
| R04 | Tự đối trừ: khoản đến hạn cũ nhất trước | `packages/kernel/src/modules/debts/debt.service.ts#autoAllocate` |
| R05 | Biên bản: đầu kỳ, phát sinh, cuối kỳ theo tài khoản; số dương là đối tượng còn nợ | `docs/huong-dan/doi-chieu-cong-no.md` · `apps/api/src/phan-he/ke-toan/reports/debt-confirmation.ts#debtConfirmation` |
| R06 | Số còn lại của sổ chi tiết bằng số dư sổ cái theo đối tượng và tài khoản (cảnh báo) | `packages/kernel/src/modules/ledger/balance.diagnostics.ts` |

## Bản đồ hiện thực

- `packages/kernel/src/modules/debts/debt.routes.ts` (AI bị chặn ở đường ghi)
- `apps/web/src/phan-he/ke-toan/debts/`

## Test

`apps/api/test/debt-items.test.ts` · `apps/api/test/debt-vouchers.test.ts` · `apps/api/test/debt-confirmation.test.ts`

## Nghiệm thu

Không thấy phiếu cho CN07. Phần bán lẻ liên quan: `docs/nghiem-thu/ban-hang/NT-BH-108-cong-no-may-ban.md` "Chờ chốt", `docs/nghiem-thu/ban-hang/NT-BH-119-thu-no-tung-don.md` "Chờ thử".

## Lịch sử

`docs/nghiem-thu/ban-hang/NT-BH-072-go-ghi-no-may-ban-loi-vao-cong-no.md` gỡ bán nợ ở máy bán; NT-BH-108 cho bật lại bằng công tắc, mặc định tắt.

## Dùng lại

Đối trừ và khớp sổ đi qua kernel. Không dựng sổ công nợ song song.

## Ghi công

Theo tài liệu: Johnny Chu (kernel công nợ); Nguyễn Văn Thủy (biên bản, công nợ theo hợp đồng); Võ Hoàng (phiếu công nợ máy bán).

## Nguồn

`docs/huong-dan/doi-chieu-cong-no.md`
