# Nâng cấp: sửa phiếu số dư đầu kỳ cũ (lệnh bảo trì)
<!-- [2026-12-06 04:55 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-12c: hướng dẫn chạy một lần cho CSDL còn phiếu số dư đầu kỳ cũ; API không còn tự sửa lúc khởi động -->

**Ai cần đọc:** quản trị bản cài nâng từ bản trước 06/12/2026. Từ bản này API **không còn** tự sửa số dư đầu kỳ cũ mỗi lần khởi động (ghi sổ khi start bị cấm — [PHASE-045 · S045-12](../phases/PHASE-045-UAR-05B-TACH-RUNTIME/S045-12-BAO-TRI-SO-DU-DAU-KY.md)). Nếu CSDL còn phiếu cũ, chạy lệnh dưới **một lần**.

## Phiếu nào bị ảnh hưởng

Phiếu số dư đầu kỳ (ACC15) lập trước khi bỏ ô "TK cân đối", đang ghi sổ, có phần lệch Nợ / Có ghi vào tài khoản **thật** (vd 1111, nên tiền mặt ra Dư Có). Phiếu cân, phiếu lệch đã vào TK trung gian 9xx không bị ảnh hưởng. Không có phiếu nào như vậy thì không cần làm gì.

## Cách chạy

Lệnh chạy trên máy chủ API, cùng biến môi trường (`DATABASE_URL`…) với API.

1. **Xem trước (không ghi sổ).** Mặc định là dry-run:

   ```bash
   npx tsx --conditions=development apps/api/src/phan-he/ke-toan/sua-so-du-cu.ts opening-repair
   ```

   Lệnh liệt kê từng phiếu (đơn vị, số phiếu, Nợ, Có, lệch, TK cân đối cũ) và in **chữ ký kế hoạch**. Thêm `--tenant <id>` để chỉ một đơn vị, `--json` để máy đọc.

2. **Người duyệt xem danh sách.** Chỉ **chủ đơn vị hoặc kế toán trưởng của chính đơn vị** được duyệt. Việc ghi sổ chạy theo từng đơn vị.

3. **Ghi sổ** (một đơn vị một lần):

   ```bash
   npx tsx --conditions=development apps/api/src/phan-he/ke-toan/sua-so-du-cu.ts opening-repair \
     --apply --tenant <id> --approved-by <mã người dùng> --reason "<lý do>" --plan-digest <chữ ký ở bước 1>
   ```

   Với mỗi phiếu: đảo bút toán cũ, ghi bút toán mới qua Kernel (như bấm Sửa → Ghi lại ở ACC15), phần lệch chuyển sang TK trung gian 999. Người sửa trên bút toán là người duyệt. Một dòng nhật ký `maintenance.opening_repair` ghi lý do, chữ ký, số phiếu sửa / lỗi.

## Từ chối và lỗi

| Mã | Nghĩa | Làm gì |
|---|---|---|
| `REASON_REQUIRED` | thiếu `--reason` | nêu lý do |
| `TENANT_REQUIRED` | thiếu `--tenant` khi apply | chỉ rõ đơn vị |
| `APPROVER_INVALID` | người duyệt không phải chủ đơn vị / kế toán trưởng của đơn vị đó | dùng đúng người |
| `PLAN_CHANGED` | danh sách phiếu đã đổi từ lúc xem (chữ ký lệch) | chạy lại bước 1, xem rồi duyệt lại |
| `PLAN_EMPTY` | không còn phiếu nào cần sửa | xong |

Phiếu ở **kỳ đã khoá** không tự sửa được: lệnh báo từng phiếu và đi tiếp; mở phiếu ở ACC15 rồi Sửa → Ghi lại theo đường chuẩn (không tự mở kỳ). Chạy lại sau khi sửa hết thì kế hoạch rỗng, không ghi gì.

## Không làm

Không `UPDATE` / `DELETE` bảng sổ, không tắt trigger, không đổi `schema_migrations`.
