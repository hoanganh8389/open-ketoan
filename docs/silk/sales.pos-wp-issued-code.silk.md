---
silk: bizcity_silk_thread@1
id: sales.pos-wp-issued-code
title: Số phiếu bán do WordPress cấp (shop nguồn local)
intent: Shop nguồn local: WordPress cấp số {shop}BT…; kế toán nhận nguyên số, không cấp lại, nâng sàn bộ đếm để số của kế toán không trùng số WP.
keywords: [POS, số phiếu, bộ đếm, WordPress, nguồn local, G5, G6, codeSource, reservedCode, wp issued code]
version: 0.1.1
language: vi
repo: hoanganh8389/bizcity-open-ketoan
commit: 96085943575afd1f2586b3df6c56307296a52700
updated: 2026-12-24
origin: native
spec: proposed
implementation: partial
verification: none
acceptance: not-recorded
sharing: repo
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new (việc NT-BH-140); trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Số phiếu bán do WordPress cấp (shop nguồn local)

## Ý định

Shop nguồn local: WordPress cấp số {shop}BT…; kế toán nhận nguyên số, không cấp lại, nâng sàn bộ đếm để số của kế toán không trùng số WP.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | codeSource = wp: kế toán dùng đúng reservedCode làm số phiếu, không cấp lại | `modules/pos/api/codes.ts#acceptWpCode` · `modules/pos/api/actions/order-create.ts` |
| R02 | Nhận số WP thì bộ đếm dạng shop = max(bộ đếm, số WP), không bao giờ hạ | `modules/pos/api/codes.ts#raiseShopCounters` |
| R03 | Số WP đã thuộc đơn khác của chi nhánh -> CONFLICT POS_CODE_TAKEN (codeSource wp); sai dãy / thiếu số -> VALIDATION_ERROR ở reservedCode | `modules/pos/api/codes.ts#acceptWpCode` |
| R04 | Idempotent theo id đơn: gửi lại cùng id cùng thân trả đơn cũ | `modules/pos/api/order-service.ts#createOrder` |

## Ghi công

- gh:H-Joyy — làm ra luật trong hoanganh8389/bizcity-open-ketoan@960859435

## Nguồn

- `modules/pos/api/codes.ts`
- `modules/pos/api/actions/order-create.ts`
