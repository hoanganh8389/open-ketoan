# PHASE-045 · S045-12 — thiết kế: sửa số dư đầu kỳ cũ thành thao tác bảo trì
<!-- [2026-12-06 03:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-12: đề xuất thiết kế chuyển suaSoDuDauKyCu khỏi lúc khởi động; CHỈ tài liệu, chờ chữ chốt (RULE-FLOW §3, chạm sổ K1+) -->

> **Trạng thái: ĐÃ CHỐT 2026-12-06** — chủ dự án đồng ý theo đề xuất cả Q045-9…12 (§6). **Đã làm 2026-12-06** (S045-12a/b/c). Khác thiết kế: lệnh chạy trực tiếp ở `phan-he/ke-toan/sua-so-du-cu.ts` (không tạo `cli/maintenance.ts` và không thêm tệp vào `phan-he/`, Q045-12); apply bắt buộc `--tenant` (người duyệt thuộc đúng đơn vị); khoá lô riêng thay bằng chữ ký kế hoạch (cùng lô chạy lại → kế hoạch rỗng / chữ ký lệch); phép thử 6 kiểm `main.ts` không gọi, khởi động thật chờ B3b.
> **Vì sao:** đặc tả UAR-05B §B3 cấm tự sửa dữ liệu khi start; production start không được ghi sổ. Hàm hiện ghi sổ mỗi lần API khởi động ([BOUNDARY-INVENTORY §4](BOUNDARY-INVENTORY.md)). Làm trước G3 (UAR start trên DB test).
> **Nguồn đọc:** `apps/api/src/phan-he/ke-toan/sua-so-du-cu.ts` (46 dòng, đóng góp 27/11 của @Thuy2k), `apps/api/src/main.ts` dòng 40–45, `apps/api/test/so-du-dau-ky.test.ts`, `apps/api/src/cli/site.ts` (khuôn lệnh bảo trì có `--dry-run`).

## 1. Hàm làm gì hôm nay

| Bước | Việc |
|---|---|
| Chọn | `accounting_events` có `doc_type = 'opening'`, `status = 'posted'`, `payload.balancingAccount` không rỗng và (không bắt đầu bằng `9`, hoặc bắt đầu bằng `911`); tất cả đơn vị, hoặc một `tenantId` khi truyền. |
| Lọc | Tính Nợ và Có của `payload.lines` bằng đơn vị xu; Nợ = Có thì bỏ qua. |
| Sửa | `voucherService.updateOpening(auth, id, {…payload bỏ balancingAccount, docNo})` — đảo bút toán cũ rồi ghi bút toán mới qua Kernel; phần lệch sang TK trung gian 999. |
| Người sửa | chủ đơn vị đầu tiên theo `users.id` (`role = 'owner'`), không có thì `system:sua-so-du`; quyền theo `rolePermissions`. |
| Lỗi | một phiếu lỗi (vd kỳ khoá) chỉ ghi `warn`, đi tiếp. |
| Lặp lại | an toàn vì phiếu đã sửa mất `balancingAccount` trong payload. |

Điểm đúng cần giữ: sửa đi qua Kernel (`updateOpening`), không `UPDATE` sổ; cân bằng được kiểm bởi Kernel. Điểm cần đổi: ghi sổ không có người duyệt, không dry-run, không nhật ký riêng, chạy ở mọi lần start, chạy ở mọi đơn vị của site mặc định, gắn "chủ đơn vị" làm người sửa.

## 2. Đích

Thao tác **bảo trì** có tên, chạy theo lệnh, mặc định chỉ liệt kê. Start không bao giờ gọi nó (cả đường cũ `main.ts` sau khi chốt, cả `main-uar.ts`).

```text
npx bizcity maintenance opening-repair [--tenant <id>] [--site <slug>] [--json]             # mặc định = dry-run
npx bizcity maintenance opening-repair --apply --approved-by <userId> --reason "<lý do>"    # ghi sổ
```

(Tên lệnh theo [04-DAT-TEN-BIZCITY](../../framework/04-DAT-TEN-BIZCITY.md); chốt ở Q045-11.)

| Chế độ | Làm gì | Ghi sổ? |
|---|---|---|
| dry-run (mặc định) | chạy đúng bộ lọc §1, in từng phiếu: đơn vị, `doc_no`, Nợ, Có, lệch, `balancingAccount`, bút toán sẽ bị đảo, bút toán sẽ ghi, kỳ có khoá không; tổng; **chữ ký nội dung** (băm danh sách phiếu + số tiền) | không |
| apply | bắt buộc: `--approved-by` (người có quyền phê duyệt kế toán trưởng, kiểm theo vai), `--reason`, và **chữ ký dry-run đã xem** (`--plan-digest <băm>`); chữ ký lệch (danh sách đổi từ lúc xem) → từ chối, chạy lại dry-run | có, qua `voucherService.updateOpening` |

## 3. Bốn đảm bảo (yêu cầu của đặc tả)

| Đảm bảo | Cách làm |
|---|---|
| **Dry-run** | mặc định; dùng chung hàm chọn + tính với apply, nên số liệt kê = số sẽ ghi (một hàm `planOpeningRepair(tenantId?)` thuần đọc, trả danh sách; apply gọi lại rồi so băm) |
| **Phê duyệt** | `--approved-by` phải là người dùng có quyền phê duyệt (vai chủ đơn vị hoặc kế toán trưởng — Q045-10); người sửa trên bút toán là người phê duyệt chứ không còn "chủ đơn vị đầu tiên"; không dùng `system:*` |
| **Audit** | mỗi lần apply một dòng `audit_logs` cấp lô (hành động bảo trì, người duyệt, lý do, chữ ký, số phiếu sửa / bỏ qua / lỗi) và mỗi phiếu có bút toán đảo + bút toán mới như mọi lần sửa ACC15; nhật ký lô cộng đối chiếu: số phiếu dry-run = sửa + bỏ qua + lỗi |
| **Idempotency** | chọn phiếu theo `balancingAccount` còn trong payload (đã có); thêm khoá lô `(tenant, plan-digest)` để chạy lại cùng lô không tạo lô thứ hai; chạy lại sau khi sửa hết → plan rỗng, 0 ghi |

Không đổi: không `UPDATE`/`DELETE` `ledger_*`, không viết số tài khoản mới trong code (999 là tài khoản trung gian đã có trong luật của `updateOpening`; lấy qua `AccountResolver` nếu Kernel yêu cầu, **không** thêm chuỗi `'999'` ở đây), không tắt trigger, không đụng kỳ đã khoá (phiếu ở kỳ khoá → báo "cần mở kỳ qua đường chuẩn", không tự mở).

## 4. Chỗ đặt mã (ADR-0024)

`phan-he/` đóng băng ([AGENTS](../../../AGENTS.md)). Đề xuất:

- logic chọn + tính (thuần, không CSDL ghi): `apps/api/src/cli/` hoặc `modules/<key>/domain` — **không** thêm tệp mới vào `apps/api/src/phan-he/`;
- tệp cũ `phan-he/ke-toan/sua-so-du-cu.ts` giữ (đóng góp của Thủy), tách `suaSoDuDauKyCu` thành `planOpeningRepair` + `applyOpeningRepair`, lệnh bảo trì gọi hai hàm này; `main.ts` bỏ lời gọi lúc start;
- lệnh bảo trì ở `apps/api/src/cli/` cùng khuôn `site.ts` (`--json`, `--dry-run`, thoát mã khác 0 khi lỗi).

Đây là việc "thêm mã mới vào `phan-he/`" ở mức sửa tại chỗ một tệp có sẵn; AGENTS yêu cầu hỏi lại → **Q045-12**.

## 5. Kiểm thử (đỏ trước)

1. Dry-run trên đơn vị có phiếu `opening` lệch có `balancingAccount = 1111`: liệt kê đúng, **không** đổi `ledger_*`, `accounting_events`, `audit_logs` (đếm trước / sau).
2. Apply thiếu `--approved-by` / `--reason` / chữ ký → từ chối, 0 ghi; chữ ký cũ sau khi thêm một phiếu lệch → từ chối.
3. Apply đúng: bút toán đảo + mới cân; phần lệch ở 999; `balancingAccount` mất khỏi payload; sổ cân; kỳ khoá không đổi.
4. Chạy lại: plan rỗng, 0 ghi; cùng chữ ký → không lô thứ hai.
5. Phiếu ở kỳ đã khoá: báo lỗi có mã, đi tiếp phiếu khác, tổng khớp.
6. **Khởi động không ghi sổ**: dựng `buildApp` + start trên CSDL có phiếu lệch, chờ, đếm `ledger_entries` / `accounting_events` không đổi (đây là phép thử G3).
7. Bản cũ (`so-du-dau-ky.test.ts`) giữ nguyên ý: hàm sửa vẫn cho kết quả cũ khi gọi qua đường apply.

## 6. Câu hỏi cho chủ dự án

| ID | Câu hỏi | Đề xuất |
|---|---|---|
| Q045-9 | Bản **cũ** (`main.ts`) còn tự sửa lúc start trong thời gian chuyển đổi không? | không: bỏ lời gọi ngay khi lệnh bảo trì có; CSDL đang có phiếu lệch thì quản trị chạy lệnh một lần (ghi vào hướng dẫn nâng cấp). Giữ lời gọi lúc start sẽ làm B4 so hai runtime lệch nhau |
| Q045-10 | Ai được phê duyệt apply? | chủ đơn vị hoặc kế toán trưởng của chính đơn vị đó, không phải quyền hệ thống |
| Q045-11 | Tên lệnh | `bizcity maintenance opening-repair` |
| Q045-12 | Sửa tại chỗ `phan-he/ke-toan/sua-so-du-cu.ts` (tách hai hàm) có được không, hay chuyển sang `modules/` ngay? | sửa tại chỗ (theo "sửa lỗi / mở rộng vừa phải tại chỗ"); chuyển cả phân hệ ke-toan là đợt khác (ADR-0024 §3) |

## 7. Việc con

| Mã | Việc | Phụ thuộc |
|---|---|---|
| S045-12a | `planOpeningRepair` / `applyOpeningRepair` + test 1–5, 7 | chữ chốt §6 |
| S045-12b | lệnh bảo trì + bỏ lời gọi ở `main.ts` + test 6 | S045-12a |
| S045-12c | hướng dẫn nâng cấp (một lệnh một lần cho CSDL cũ) ở `docs/ops/` | S045-12b |
