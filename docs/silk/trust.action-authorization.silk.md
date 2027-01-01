---
silk: bizcity_silk_thread@1
kind: trust
property_refs: [SI-02]
id: trust.action-authorization
title: Action của open-ketoan thiếu quyền thì bị từ chối, không đổi dữ liệu; quyền không mượn chéo chi nhánh và không tự đổi
intent: Mọi action có quyền của open-ketoan từ chối người gọi thiếu quyền hoặc gọi qua trợ lý tới action không mở, và không để lại hiệu ứng.
keywords: [vai trò nền, kiểm soát chéo chi nhánh, mượn quyền, ghế, UAT67, migration 0282, L-347, SI-02, phân quyền, quyền, từ chối, FORBIDDEN, trợ lý, authorization, permission, inherit]
version: 0.3.1
language: vi
repo: hoanganh8389/open-ketoan
commit: 6ebfa3d6881574eb9cec942f63bafbe320756f9e
updated: 2027-01-01
origin: retrospective
spec: proposed
implementation: partial
verification: reported
acceptance: not-recorded
sharing: repo
derived_from: [hoanganh8389/open-silk:trust.authorization]
contributors: [gh:hoanganh8389]
neuralese:
  schema: open_neuralese@1
  asset_type: trust-silk
  concepts: [authorization, permission-check, least-privilege, inherited-invariant]
  aliases: [thiếu quyền vẫn làm được, trợ lý gọi lách quyền]
---

<!-- [2026-12-17 12:01 AM Johnny Chu - Chu Hoàng Anh] STAB-P3 — sợi trust của app kế thừa gốc lõi trust.authorization (CR2); pilot kỹ thuật, không phải sợi native -->
<!-- [2026-12-20 12:06 AM Johnny Chu - Chu Hoàng Anh] SCG-8 — kiểm lại trên lõi 0.9.7; ghi rõ phạm vi chi nhánh nằm ngoài SI-02 và lỗ hổng K08 đang mở -->

<!-- [2027-01-01 05:46 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — EVOLVE 0.3.0: luật từ #3016, #3027, #3028; cảnh báo chuyển tiền đã sửa ở #2188 -->

# Silk — Action của open-ketoan thiếu quyền thì bị từ chối

## Ý định

open-ketoan kế thừa bất biến SI-02 của lõi: action không được cấp quyền thì bị từ chối và không có hiệu ứng. Bất biến được chạy trên chính các action app đăng ký, qua lõi ghim, với oracle và fixture của app.

## Quy tắc hiện hành

| ID | Quy tắc | Loại | Nguồn |
|---|---|---|---|
| R01 | Người gọi thiếu quyền khai báo của một action có quyền nhận FORBIDDEN, và CSDL không đổi | invariant | `apps/api/test/stab-inherit-si02.test.ts#rowCounts` |
| R02 | Gọi qua trợ lý tới action không mở cho MCP thì bị FORBIDDEN, kể cả khi đủ quyền | invariant | `apps/api/test/stab-inherit-si02.test.ts#hidden` |
| R03 | App được chặn chặt hơn lõi (tính năng tắt, chế độ Vận hành, chỉ người dùng, phạm vi cửa hàng), nhưng chỉ ở các action đã liệt kê kèm lý do | invariant | `apps/api/test/stab-inherit-si02.test.ts#APP_EXTRA_GATES` |
| R04 | Cổng của app chạy trên lõi ghim, và bỏ kiểm quyền trong lõi thì cổng phải đỏ | invariant | `tools/stab-inherit.mjs#fake-regression` |
| R05 | Lệnh ghi kiểm kê chỉ ghi ở chi nhánh mà ghế mang đúng quyền ghi đó: xét chi nhánh trong thân lệnh **và** chi nhánh của biên bản; ngoài phạm vi thì FORBIDDEN. Người có quyền toàn đơn vị không bị giới hạn. Đã lọc nơi mà bỏ kết quả lọc thì không tính là đã kiểm | invariant | `apps/api/src/phan-he/kho/kiem-ke.ts#requireSeatBranch` · `apps/api/test/uat67-kiem-ke-ghe-chi-nhanh.test.ts` |
| R06 | Nâng bản phần mềm không tự đổi quyền của đơn vị đang dùng. Vai trò nền đổi thì xem trước rồi áp dụng, kèm lý do; người áp phải tự có mọi quyền sẽ thêm; vai trò đổi sau lúc xem thì từ chối (409). Luật Cấm giữ nguyên. Chỉ đơn vị chưa có vai trò nền nào mới tự được tạo đủ | decision | `apps/api/src/modules/access/tenant-role.service.ts#khacBietVaiTroNen` · `apps/api/test/vai-tro-nen-duyet.test.ts` |
| R07 | SQL riêng của app so mã phạm vi (`scope_id`, `seat_scope_id`) bằng chữ ở cả hai vế, vì lõi 0.9.19 đổi cột này từ số sang chữ. Trigger chặn xoá / ngừng đơn vị còn người giữ vai đổi theo, điều kiện chặn không đổi | implementation | `db/migrations/0282_pham_vi_chu_trigger_gan_vai.sql` · `apps/api/src/modules/access/role-assignment.service.ts` |

## Phạm vi áp dụng

- Mọi action có quyền ≠ `public` mà open-ketoan đăng ký khi dựng app thử, trên đơn vị thử mới tạo, CSDL thử cách ly.
- Lõi: lượt đo gần nhất trên @bizcity/platform 0.9.7. package.json nay ghim 0.9.18, chưa đo lại. Bản 0.1.0 của sợi đo trên 0.9.4.
- SI-02 (R01, R02) **không** gồm phạm vi theo chi nhánh hay theo phía của bản ghi. SI-02 chỉ nói "có quyền hay không", không nói "quyền đó ở chi nhánh nào". Luật phạm vi nằm ở `inventory.stock-transfer` R07, `cash.internal-transfer` R06 và R05 ở đây (chỉ kiểm kê). Cổng SI-02 xanh không chứng minh phạm vi chi nhánh đúng.
- Người lập không tự duyệt chứng từ mua là luật nghiệp vụ, ở `purchasing.document-approval`.

## Cảnh báo

- Danh sách cổng thêm của app đo trên đơn vị mới tạo. Bật tính năng thì action tương ứng phải chạy được: danh sách đổi theo cấu hình.
- Phạm vi chi nhánh của lệnh xác nhận nhận tiền: đã sửa 20/12/2026 (#2188), xem `cash.internal-transfer` R06.
- R06: sau khi triển khai, quyền mới của vai trò nền **không** tới đơn vị đang dùng cho tới khi có người áp dụng ở HT12.
- R07: bản ghim vẫn là lõi 0.9.18; phép so chữ chạy được với cả hai bản. Giữ dữ liệu khi migration: dùng lại `hoanganh8389/open-silk:trust.migration-integrity` R01, không chép luật.
- Bằng chứng ở mức LOCAL_REPORTED, chưa ký. Dùng lại đã kiểm chứng (CR4) còn chờ thư viện ký kèm đồng ý (Q-SILK-3).

## Tests

- `apps/api/test/stab-inherit-si02.test.ts`: positive/control và systematic, seed qua `STAB_SEED`.
- `tools/stab-inherit.mjs --fake-regression`: ca âm (hồi quy lõi giả).

- R05: `apps/api/test/uat67-kiem-ke-ghe-chi-nhanh.test.ts` (ba ca âm, một ca quyền toàn đơn vị). Mô tả #3028 ghi: mã cũ đỏ 3/4, mã mới 4/4, run_id `20270101T025539560Z-eb14cbe413187fba`.
- R06: `apps/api/test/vai-tro-nen-duyet.test.ts` (7 ca, có ca từ chối). Mô tả #3016 ghi 7/7, không có run_id.
- R07: `apps/api/test/ketoan-legacy-ban-sao.test.ts`, `apps/api/test/authz-scope.test.ts`.

Ba dòng trên lấy từ mô tả PR, đợt 0.3.0 **không chạy lại**. Kho không giữ biên nhận của run_id đó nên sợi vẫn ở mức `reported`.

Chạy lại 20/12/2026 trên lõi 0.9.7 đã ghim, CSDL test mới: 2/2. Ca âm (bỏ kiểm quyền trong lõi): cổng bắt được, 1/2 đỏ, lõi trả về nguyên.

## Lịch sử

- 01/01/2027: 0.3.1, ghi đúng bản lõi: lượt đo SI-02 chạy trên 0.9.7, bản đang ghim là 0.9.18 và chưa đo lại. Luật không đổi. <!-- [2027-01-01 07:21 PM Johnny Chu - Chu Hoàng Anh] OSFL-F — sửa theo lượt soát độc lập -->
- 01/01/2027: 0.3.0 (EVOLVE, hồi cứu): thêm R05 (#3028), R06 (#3016), R07 (#3027); cập nhật cảnh báo chuyển tiền. R01–R04 không đổi, không đo lại.
- 20/12/2026: 0.2.0, đo lại trên lõi 0.9.7, thêm phần ngoài phạm vi. Quy tắc R01–R04 không đổi.
- 17/12/2026: 0.1.0, bản đầu trên lõi 0.9.4.

## Nguồn

`docs/trust/STAB-INHERIT.md`
