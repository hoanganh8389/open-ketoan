---
silk: bizcity_silk_thread@1
id: purchasing.document-approval
title: Duyệt chứng từ mua — người lập và người sửa cuối không tự duyệt
intent: Một chứng từ mua phải qua tay người thứ hai trước khi ghi sổ; đơn vị ít người được cho phép tự duyệt theo từng loại chứng từ, có lý do và nhật ký.
keywords: [người lập không tự duyệt, người sửa cuối, tách nhiệm vụ, tự duyệt, trình duyệt, chứng từ mua, HT12, Quy trình duyệt, maker checker, segregation of duties, self approval]
version: 0.1.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 6ebfa3d6881574eb9cec942f63bafbe320756f9e
updated: 2027-01-01
origin: retrospective
spec: decided
implementation: implemented
verification: reported
acceptance: not-recorded
sharing: repo
related: [purchasing.purchase-policy, trust.action-authorization]
contributors: [gh:hoanganh8389]
---

<!-- [2027-01-01 05:46 PM Johnny Chu - Chu Hoàng Anh] OSFL-D — CREATE: #3019 đổi luật duyệt mà không có quyết định Silk; silk find / dupes không ra sợi nào cùng ý định -->

# Silk — Duyệt chứng từ mua: người lập và người sửa cuối không tự duyệt

## Ý định

Một chứng từ mua phải qua tay người thứ hai trước khi ghi sổ. Đơn vị ít người được cho phép tự duyệt, nhưng phải chủ động bật và ghi lý do.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | invariant | Người lập và người sửa cuối không duyệt được chứng từ đó ở mọi khâu, kể cả Duyệt cuối và duyệt ngoại lệ. Chủ đơn vị không được miễn. So mã người, không so tên | `apps/api/src/phan-he/mua-hang/nguoi-lap.ts#lyDoKhongTuDuyet` · `apps/api/src/phan-he/mua-hang/service.ts` |
| R02 | policy | Áp cho sáu loại: đơn đặt, phiếu nhập, mua dịch vụ, trả hàng, đổi hàng, chiết khấu nhà cung cấp | `apps/api/src/modules/access/approval-flow.ts#CHAN_TU_DUYET` |
| R03 | policy | Công tắc "Người lập được tự duyệt" theo từng loại ở HT12 › Quy trình duyệt, **mặc định chặn**. Bật hay tắt phải có lý do; đổi cài đặt khác thì công tắc giữ nguyên | `apps/api/src/modules/access/approval-flow.ts` · `apps/api/src/modules/system/rule-contracts/approval-lifecycle.ts` |
| R04 | policy | Danh sách người duyệt được trên phiếu không có người đang bị chặn | `apps/api/src/phan-he/mua-hang/service.ts` |
| R05 | exception | Hệ thống duyệt nối tiếp trong cùng lệnh (phiếu con, gắn hoá đơn) và dữ liệu mẫu không áp luật này | `apps/api/src/phan-he/mua-hang/service.ts` |
| R06 | implementation | Người sửa cuối lưu trên phiếu mỗi lần lưu lại. Phiếu cũ chưa có thì lấy lần sửa gần nhất trong vết duyệt | `apps/api/src/phan-he/mua-hang/nguoi-lap.ts#nguoiSuaCuoi` |

## Phạm vi và cảnh báo

- Không gồm phiếu trả tiền và ứng trước (không qua trình duyệt). Chính sách mua có luật riêng ở `purchasing.purchase-policy`; hợp đồng mua cũng vậy.
- Đơn vị chỉ có một người vừa lập vừa duyệt sẽ bị chặn cho tới khi bật công tắc. Báo trước khi triển khai.
- Danh sách việc chờ duyệt vẫn có thể hiện phiếu do chính mình lập; bấm duyệt thì bị từ chối kèm lý do.
- Lùi về bản máy chủ cũ thì tắt công tắc trước: bản cũ không đọc được cài đặt có công tắc này.

## Test

`apps/api/test/nguoi-lap-khong-duyet.test.ts`: mặc định chặn, người lập và chủ đơn vị bị chặn mà không ghi sổ, người sửa cuối bị chặn, người thứ ba duyệt được, bật có lý do rồi tắt lại. Bộ thử dùng chung bật sẵn công tắc cho sáu loại, nên các ca mua khác **không** kiểm luật này.

## Bằng chứng

Mô tả #3019 ghi 6/6 trên PostgreSQL riêng, dữ liệu giả lập; không có run_id. Đợt ghi sợi này không chạy lại.

## Dùng lại

Module khác có trình duyệt thì dùng lại cách so người lập, người sửa cuối và công tắc theo loại. Phiếu bán, chi tiền, chuyển kho chưa nằm trong sợi này; muốn áp phải có quyết định riêng.

## Ghi công

- gh:hoanganh8389 — chủ dự án chốt câu 7 bảng BA Kế toán công nợ, 31/12/2026; hoanganh8389/open-ketoan#3019@0eb3289b24cc2e35d7ec3e36586c5a214230c9f2

## Lịch sử

- 2027-01-01: 0.1.0, hồi cứu từ #3019; không tính là bằng chứng native (UIU-05b).

## Nguồn

- `apps/api/src/phan-he/mua-hang/nguoi-lap.ts`
- `apps/api/src/phan-he/mua-hang/service.ts`
- `apps/api/src/modules/access/approval-flow.ts`
- `apps/api/test/nguoi-lap-khong-duyet.test.ts`
