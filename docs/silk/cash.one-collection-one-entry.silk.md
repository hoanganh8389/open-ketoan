---
silk: bizcity_silk_thread@1
id: cash.one-collection-one-entry
title: Một lần thu chỉ ghi tiền một lần
intent: Cùng một khoản khách trả đến từ hai chứng từ (phiếu bán và phiếu thu) thì quỹ và ngân hàng chỉ tăng một lần; hai lần trả thật vẫn ghi đủ.
keywords: [thu trùng, ghi đôi, phiếu thu, phiếu bán, mã lần thu, collectionId, idempotency, hai cửa, duplicate payment]
version: 0.1.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 20800639f2d21c388dec4f3992c84122d27d3bd3
updated: 2026-12-20
origin: native
spec: decided
implementation: implemented
verification: reported
acceptance: pending
sharing: repo
contributors: [gh:hoanganh8389]
---

<!-- [2026-12-20 11:47 PM Johnny Chu - Chu Hoàng Anh] BL-03 — sợi mới; nguồn quy tắc: đề xuất BL-03 đã chốt 20/12. -->

# Silk — Một lần thu chỉ ghi tiền một lần

## Ý định

Một lần khách trả là một sự việc, dù hệ thống nguồn kể lại nó hai lần qua hai cửa.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | invariant | Định danh của một lần thu / hoàn là `collectionId` do bên nhận tiền cấp; duy nhất theo (đơn vị, mã, chiều), giữ bằng chỉ mục duy nhất trong cùng giao dịch định khoản | `db/migrations/0267_bl_03_lan_thu.sql` |
| R02 | invariant | Phiếu thu đến sau chứng từ đã ghi tiền thì giữ chờ; phiếu bán đến sau phiếu thu của nó thì ghi phần hàng và không sinh dòng tiền lẫn phần công ty | `packages/kernel/src/modules/intake/collection.ts#claimCollections` |
| R03 | invariant | Cùng mã nhưng khác số tiền, hình thức, chi nhánh hoặc bill thì giữ chờ, không chọn bên | `packages/kernel/src/modules/intake/collection.ts#claimCollections` |
| R04 | policy | Mã bill + số tiền + hình thức không phải định danh: thiếu mã thì nhắc, đơn vị bật nghiêm thì chờ | `packages/kernel/src/modules/intake/collection.ts#suspectedDuplicates` |

## Nguồn

Đề xuất đã chốt `docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-03-DE-XUAT.md` (Q1–Q3, 20/12/2026).

## Test

`apps/api/test/bl-03-mot-lan-thu-mot-but-toan.test.ts` (11 ca, có ca hai cửa gửi đồng thời). Chạy cục bộ với bản `@bizcity/contracts` dựng từ open-silk chưa phát hành.

## Nghiệm thu

Phiếu `docs/nghiem-thu/quy/NT-QUY-003-mot-lan-thu-ghi-tien-mot-lan.md` — chờ nghiệm thu.

## Còn thiếu

Quét dữ liệu cũ; kiểm số hoàn không vượt số đã thu; bên gửi cấp mã.

## Lịch sử

- 20/12/2026: 0.1.0.
