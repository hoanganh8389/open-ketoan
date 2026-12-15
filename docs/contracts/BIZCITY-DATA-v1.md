# `bizcity_data@1` — Data Contract
<!-- [2026-11-03 08:05 PM Johnny Chu - Chu Hoàng Anh] SC-DOC-4 — sửa tham chiếu đường dẫn lỗi thời sau khi tách Kernel / Platform (mã đã dời; gói đích chưa tách ghi rõ "chưa tách") -->
<!-- [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn. -->
<!-- [2026-10-31 11:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-007 — §8 bước 1: bizcity_read có view danh mục (0044), data.read-views available -->
<!-- [2026-11-02 04:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 1.1.0-draft: §8 bước 3 có — migration module bằng mod_<key>_owner, ctx.data.module bằng mod_<key>_rw, kiểm RLS sau migration (ADR-0011 D4, PHASES 3.10) -->

> **Phiên bản:** 1.1.0-draft · 2026-11-02 · **Trạng thái:** Đề xuất · **Thuộc:** [Standard v1](../standard/README.md) (hợp đồng 2/7)
> **Luật nền:** [R-DB](../rules/RULE-DATABASE.md), [R-TEN](../rules/RULE-TENANT-SECURITY.md), [R-MD](../rules/RULE-MASTER-DATA.md) · **Năng lực:** `data.tenant-tx`, `data.read-views`, `data.migrations.module`, `masterdata.read`, `masterdata.write`

## 1. Mục đích

Chuẩn thực thể, schema, quan hệ, migration và cô lập đơn vị cho dữ liệu của module. Mục tiêu: module có bảng riêng thoải mái, nhưng **không thể** làm hỏng dữ liệu Core hay đọc dữ liệu đơn vị khác, kể cả khi code có lỗi.

## 2. Hiện trạng

| Đã có | Thiếu |
|---|---|
| Mọi bảng có `tenant_id`; truy vấn lọc theo `auth.tenantId` (R-TEN) | RLS: lọc chỉ ở tầng ứng dụng, quên một `where` là lộ dữ liệu (A-23) |
| Tiền `numeric(18,2)`, `toCents/fromCents` | Ranh giới chủ bảng: module ghi bảng lõi (A-17) |
| `COMMENT ON` tiếng Việt, `schema-catalog.ts` có test | Migration theo module: mọi bảng chung một dãy số, bảng nghiệp vụ nằm trong migration nền (A-26) |
| Trigger chặn sửa sổ cái | Kiểu Kysely của mọi bảng ở một tệp `packages/platform/src/db/types.ts` |

## 3. Vị trí và chủ sở hữu

| Dữ liệu | Schema PostgreSQL | Chủ (ghi) | Module đọc bằng |
|---|---|---|---|
| Kernel (sổ cái, sự việc, sổ phụ, cấu hình hạch toán) | `public` (giữ tên, ADR-0002) | `@bizcity/kernel` | `ctx.ledger.get/query` |
| Danh mục chuẩn (đối tượng, mặt hàng, chi nhánh, kho, đơn vị tính, thuế) | `public` | `@bizcity/data/masterdata` | `ctx.data.masterdata.*` hoặc view `bizcity_read.*` |
| Platform (outbox, bằng chứng, đính kèm, phiên bản chứng từ) | `public` | gói Platform tương ứng | SDK |
| Module | `mod_<key>` (vd `mod_hop_dong`) | đúng module đó | chính module |

**Ghi vào dữ liệu không phải của mình chỉ qua action của chủ.** Ví dụ thêm khách hàng: `ctx.actions.call('core.partner.upsert', …)`, không `insertInto('partners')`.

## 4. Luật

| Mã | Cấp | Luật | Kiểm bằng |
|---|---|---|---|
| STD-DATA-1 | 0 | Mọi bảng module có `tenant_id bigint NOT NULL REFERENCES public.tenants(id)`, bật **RLS** với chính sách `tenant_id = current_setting('bizcity.tenant_id')::bigint` | CONF-MIG-2 (lint), CONF-RUN-2 (đơn vị A không thấy B) |
| STD-DATA-2 | 0 | Module chỉ truy cập CSDL qua `ctx.data.tx` (giao dịch đã đặt `bizcity.tenant_id`). Không tự mở kết nối, không `SET` biến phiên | CONF-STATIC-3 |
| STD-DATA-3 | 0 | Module không `INSERT/UPDATE/DELETE/TRUNCATE` bảng ngoài `data.tables` của mình. Phase 3: role CSDL `mod_<key>_rw` chỉ có quyền trên schema mình + `SELECT` trên `bizcity_read` | CONF-STATIC-2, GRANT |
| STD-DATA-4 | 1 | Cột bắt buộc: `id bigint GENERATED ALWAYS AS IDENTITY`, `tenant_id`, `created_at timestamptz DEFAULT now()`, `created_by text`, `updated_at`, `updated_by`. Chỉ mục đầu tiên bắt đầu bằng `tenant_id` | CONF-MIG-3 |
| STD-DATA-5 | 1 | Kiểu: tiền `numeric(18,2)`, số lượng `numeric(18,4)`, ngày nghiệp vụ `date`, thời điểm `timestamptz`, mã `text` + `UNIQUE (tenant_id, code)`, trạng thái `text` + `CHECK` | CONF-MIG-4 |
| STD-DATA-6 | 1 | Quan hệ: trong schema mình dùng khoá ngoại. Tới danh mục chuẩn: lưu **định danh** (`partner_id`, `item_id`, `branch_id`) <!-- [2026-11-05 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — STD-DATA-6: lưu định danh, mã chỉ là ảnh chụp (ADR-0028 D028-4, ECP-04); module đã phát hành lưu mã chuyển dần --> do SDK phân giải từ mã lúc ghi (theo nguồn và ngày chứng từ); mã chỉ được lưu thêm làm **ảnh chụp** để in lại, không làm khoá liên kết; tài khoản kế toán là ngoại lệ (số hiệu là định danh). Module đã phát hành đang lưu mã: giữ chạy, thêm cột định danh ở migration kế tiếp. Khai `referenceCheck` để Core không xoá thứ đang dùng ([Extension §4](BIZCITY-EXTENSION-v1.md#4-hook)). Tới module khác: **cấm**, dùng sự kiện / action | CONF-MIG-5 |
| STD-DATA-7 | 1 | Migration nằm trong `modules/<key>/migrations/NNNN_<tên>.sql`, đánh số riêng của module, chỉ thêm, không sửa tệp đã phát hành, chỉ DDL trên `mod_<key>` | CONF-MIG-1 |
| STD-DATA-8 | 1 | Mọi bảng, mọi cột có `COMMENT ON` tiếng Việt có dấu | CONF-MIG-6 |
| STD-DATA-9 | 1 | Không xoá cứng bản ghi đã được chứng từ / sổ tham chiếu: dùng `archived_at` | review + CONF-RUN-6 |
| STD-DATA-10 | 1 | Cột chứa dữ liệu cá nhân (điện thoại, CCCD, email) khai `pii: true` trong định nghĩa thực thể: bằng chứng ghi băm thay giá trị, xuất dữ liệu được che | CONF-STATIC-6 |
| STD-DATA-11 | 2 | Tên bảng tiếng Anh số nhiều (`contracts`, `installments`); chú thích tiếng Việt | review |

## 5. Định nghĩa thực thể

zod là nguồn duy nhất; DDL do người / AI viết tay trong migration, bộ kiểm so hai bên.

```ts
// modules/hop-dong/api/schemas/contract.ts
import { entity, z } from '@bizcity/module-sdk';

export const Contract = entity('contracts', {
  code: z.string().min(1).max(32),
  partnerCode: z.string().min(1).max(32).describe('ref:masterdata.partner'),
  title: z.string().max(300),
  signedDate: z.string().date(),
  totalAmount: z.number().nonnegative().describe('money'),
  contactPhone: z.string().max(20).optional().describe('pii'),
});
```

`bizcity ketoan module check` sinh JSON Schema từ zod và so với bảng thật sau migration: thiếu cột, sai kiểu tiền, thiếu `COMMENT` đều báo lỗi.

## 6. Migration mẫu

```sql
-- modules/hop-dong/migrations/0001_hop_dong.sql
CREATE SCHEMA IF NOT EXISTS mod_hop_dong;

-- [2026-11-05 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — ví dụ: partner_id là khoá liên kết, partner_code là ảnh chụp (STD-DATA-6)
CREATE TABLE mod_hop_dong.contracts (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id     bigint NOT NULL REFERENCES public.tenants(id),
  code          text   NOT NULL,
  partner_id    bigint NOT NULL,
  partner_code  text   NOT NULL,
  title         text   NOT NULL,
  signed_date   date   NOT NULL,
  total_amount  numeric(18,2) NOT NULL DEFAULT 0,
  status        text   NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','active','closed','cancelled')),
  version       integer NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by    text NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    text NOT NULL,
  archived_at   timestamptz,
  UNIQUE (tenant_id, code)
);
ALTER TABLE mod_hop_dong.contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON mod_hop_dong.contracts
  USING (tenant_id = current_setting('bizcity.tenant_id')::bigint);
COMMENT ON TABLE mod_hop_dong.contracts IS 'Hợp đồng với khách hàng (module Hợp đồng). Khách hàng tham chiếu danh mục đối tượng bằng định danh; mã chỉ là ảnh chụp lúc ghi.';
COMMENT ON COLUMN mod_hop_dong.contracts.partner_id IS 'Định danh đối tượng (public.partners.id) — SDK phân giải từ mã lúc ghi, không khoá ngoại sang schema Core.';
COMMENT ON COLUMN mod_hop_dong.contracts.partner_code IS 'Ảnh chụp mã đối tượng lúc ghi (để in lại) — không dùng làm khoá liên kết.';
-- … COMMENT cho từng cột còn lại
```

## 7. Ánh xạ sang Kernel

Module không bao giờ thấy bảng `ledger_*`. Số liệu kế toán liên quan tới thực thể của module đọc bằng `ctx.ledger.query({ partnerCode, dimension: { contract: code } })` (năng lực `ledger.query`), không JOIN bảng sổ.

## 8. Chuyển dần

1. Phase 2: `ctx.data.tx` đặt `SET LOCAL bizcity.tenant_id`; runner migration đọc `modules/*/migrations`; tạo schema `bizcity_read` với view danh mục. — **có** 2026-10-31: gắn đơn vị + RLS (0041); `bizcity_read` có khung nhìn sổ cái (0043) và 8 khung nhìn danh mục (0044): `partners`, `products`, `branches`, `warehouses`, `unit_names`, `tax_codes`, `payment_methods`, `dimensions` — theo mã, chỉ đọc, không có thuộc tính hạch toán của Kernel. Manifest `data.reads` chỉ được trỏ khung nhìn có thật (SC-CON-2). Còn runner migration theo module.
   <!-- [2026-11-10 02:30 PM Võ Hoàng] POS-W1 — module pos: 0100 (đóng góp) --> Bổ sung 2026-11-10: `bizcity_read.products` có thêm `item_id` (0070), `variant_code`, `send_to_tax` (0100) — module xét hàng Nội bộ / không gửi thuế theo ô của mặt hàng, không đọc chữ cuối mã (minor, thêm cột cuối, tương thích VER-1).
   <!-- [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng (đóng góp) --> Bổ sung 2026-11-30: `bizcity_read.products` có thêm `shelf_life_value`, `shelf_life_unit` (day / month / year), `shelf_life_basis` (mfg / receipt) (0194) — thời hạn sử dụng của mặt hàng, tháng = 30 ngày, năm = 365 ngày (minor, thêm cột cuối, tương thích VER-1).
   <!-- [2026-12-14 11:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-026 khai thuế trên mặt hàng (đóng góp) --> Bổ sung 2026-12-14: `bizcity_read.products` có thêm `declare_tax` (0246) — Khai thuế: false thì dòng bán của mặt hàng đi bill Z, không lên hoá đơn điện tử / tờ khai GTGT, vẫn doanh thu, giá vốn, tồn; mã đuôi Z luôn false (minor, thêm cột cuối, tương thích VER-1).
   <!-- [2026-11-12 03:20 PM Võ Hoàng] POS-CATALOG — chữ chốt hai khung nhìn đọc giá theo chi nhánh và tồn theo chi nhánh cho module (đóng góp) --> Bổ sung 2026-11-12 (phiếu [NT-BH-006](../nghiem-thu/ban-hang/NT-BH-006-pos-danh-muc-gia-ton.md), đề xuất P-MP-1, P-MP-2 của module `pos`), migration `0109`, cùng khuôn 0044 (`security_invoker`, trigger chặn ghi, chỉ đọc bảng gốc — không lồng khung nhìn, để `ensureModuleDb` cấp đúng cột):
   - **Vấn đề.** Module không đọc được bảng giá (`price_lists`, `price_list_branches`, `product_prices`) và sổ kho (`inventory_movements`), nên máy bán phải lấy giá / tồn ở website cửa hàng — nguồn thứ hai, lệch với dữ liệu ghi sổ.
   - **Lựa chọn.** Thêm khung nhìn trả giá ĐÃ áp luật lấy giá của [DM14](../huong-dan/bang-gia.md) (module không tự cài lại luật) và tồn đã cộng sẵn. Đã loại: cho module đọc thẳng bảng giá (lộ cấu trúc, mỗi module tự cài luật giá); bảng tồn tổng hợp mới (cần trigger trên sổ kho của Kernel).
   - **Hình dạng.** `bizcity_read.branch_prices(tenant_id, branch_code, sku, item_id, unit, ratio, is_default_unit, price, price_source, updated_at)` — một dòng / chi nhánh × mặt hàng × ĐVT (`product_units`); `price` = hàng chính: giá bảng giá công ty, chưa có thì giá bảng giá tự động (0245); hàng thường: giá của bảng giá đang dùng gán cho chi nhánh → bảng giá tự động (0242) → giá công ty; `price_source` ∈ `branch`, `auto`, `company`, NULL (chưa khai giá) <!-- [2026-12-14 12:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-024: khung nhìn 0245, hàng chính có giá tự động khi chưa có giá công ty (đóng góp) -->; chỉ mặt hàng đang dùng, không ngừng bán. `bizcity_read.stock_on_hand(tenant_id, branch_code, warehouse_code, item_id, sku, qty)` — `SUM(qty)` của sổ kho theo chi nhánh × kho × `item_id` (ĐVT nhỏ nhất); `sku` = mã hiện tại của mặt hàng ở `products` (dòng sổ chưa có `item_id` thì gom theo mã lúc ghi).
   - **Ảnh hưởng.** Chỉ thêm khung nhìn (minor, VER-1); không đổi bảng, không chạm sổ, không đổi định khoản. Khung nhìn tồn cộng trên sổ kho mỗi lần đọc — module luôn lọc theo một chi nhánh và danh sách mã; đo lại khi sổ kho lớn (cần thì thành bảng tổng hợp, chốt riêng). Phạm vi chi nhánh của người dùng chưa thi hành ở Core (PHASE-028 W3): đợt này module lọc theo chi nhánh của yêu cầu.
   - **Kiểm bằng.** `apps/api/test/read-views.test.ts` (luật lấy giá — 4 trường hợp NT-BH-006 §5 dòng 1–4, tồn theo chi nhánh, chặn ghi, cô lập đơn vị) và test tích hợp NT-BH-006.
   <!-- [2026-11-25 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-043 §3b: chữ chốt ba khung nhìn đọc cho báo cáo bán hàng máy POS (0186), Nguyễn Văn Thủy rà (đóng góp) --> Bổ sung 2026-11-25 (phiếu [NT-BH-043](../nghiem-thu/ban-hang/NT-BH-043-bao-cao-pos-so-lieu.md) §3b, chốt Q1, Q5), migration `0186`, cùng khuôn 0044 / 0109 (`security_invoker`, trigger chặn ghi, chỉ đọc bảng gốc, COMMENT từng cột, `ketoan_app` chỉ SELECT; module nhận quyền qua `data.reads`):
   - **Vấn đề.** Báo cáo bán hàng của máy bán cần tên / cây nhóm hàng, số lô + hạn dùng đã xuất theo chứng từ và giá vốn bình quân tháng — đều chỉ ở bảng lõi (`item_classes`, `inventory_lot_moves` / `item_lots`, `costing_runs` / `costing_run_lines`).
   - **Hình dạng.** `bizcity_read.item_groups(tenant_id, code, name, full_name, parent_code, is_active)` — `item_classes` `kind = 'group'`, gốc có `parent_code` NULL. `bizcity_read.document_lots(tenant_id, doc_key, line_no, sku, item_id, lot_no, exp_date, qty)` — phân lô của Kernel gom theo chứng từ × dòng (thứ tự dòng đã nộp, 1 = đầu) × lô; `qty` có dấu (xuất âm). `bizcity_read.monthly_unit_costs(tenant_id, branch_code, center_code, year, month, sku, item_id, wh_type, unit_cost, run_at)` — lần Tính giá vốn **mới nhất** của mỗi điểm tính giá × tháng, trải ra các chi nhánh thuộc điểm (`branches.accounting_unit_id` → `accounting_units.code`; chưa gắn = `''`); tháng chưa tính không có dòng.
   - **Ảnh hưởng.** Chỉ thêm khung nhìn (minor, VER-1); không đổi bảng, không chạm sổ, không đổi định khoản. Giá vốn ở đây chỉ là tham chiếu bình quân tháng (bút toán giá vốn ở ACC49). `document_lots` / `monthly_unit_costs` cộng trên bảng lõi mỗi lần đọc — module luôn lọc theo `doc_key` / chi nhánh + tháng.
   - **Kiểm bằng.** `apps/api/test/nt-bh-043-bao-cao-pos.test.ts` (lô + HSD của dòng bán, giá vốn tháng đã tính / chưa tính, lần tính mới nhất thay lần cũ, cây nhóm, chặn ghi).
   <!-- [2026-12-02 05:18 PM Võ Hoàng] NGHIEM-THU — NT-BH-080: chữ chốt thêm cột unit_parent_code vào bizcity_read.branches (cấp trên theo cơ cấu tổ chức DM16), không đổi parent_code (đóng góp) --> Bổ sung 2026-12-02 (phiếu [NT-BH-080](../nghiem-thu/ban-hang/NT-BH-080-chi-nhanh-nhan-theo-co-cau.md), Hoàng chốt 02/12), migration mới (số lấy lúc gộp bằng `scripts/so-tiep-theo.mjs`), cùng khuôn 0044 (`security_invoker`, trigger chặn ghi giữ nguyên, chỉ đọc bảng gốc, thêm cột ở cuối):
   - **Vấn đề.** `bizcity_read.branches.parent_code` lấy theo `branches.parent_id` — phân cấp kho tổng mua hàng (MH17, tự tính). Cơ cấu tổ chức (0173 / 0174, màn DM16) dùng cột khác, `branches.unit_parent_id`. Module cần "đơn vị cấp trên" theo cơ cấu (KHO04 Đề nghị điều chuyển: chuyển về cấp trên hoặc đơn vị cùng cấp trên) chỉ đọc được `parent_code`, nên hai cửa hàng cùng cha ở DM16 mà `parent_id` lệch thì không thấy nhau.
   - **Lựa chọn.** Thêm cột mới, giữ cột cũ. Đã loại: đổi nghĩa `parent_code` sang `unit_parent_id` (đổi hợp đồng dữ liệu, VER-1 cấm; các chỗ đang dựa vào phân cấp kho tổng đổi kết quả); module đọc thẳng bảng `branches` (SC-KERNEL-7).
   - **Hình dạng.** `bizcity_read.branches` thêm cột cuối `unit_parent_code text` = `code` của đơn vị `unit_parent_id`; gốc của cây = NULL. Các cột cũ giữ nguyên thứ tự và nghĩa (`parent_code` vẫn theo `parent_id`).
   - **Ảnh hưởng.** Chỉ thêm cột (minor, VER-1); không đổi bảng, không chạm sổ, không đổi định khoản. Module đã khai `bizcity_read.branches` ở `data.reads` nhận quyền cột `unit_parent_id` qua `ensureModuleDb` lần nạp kế tiếp. Kiểu `bizcity_read.branches` trong gói `@bizcity/platform` (open-silk) chưa có cột — module đọc bằng SQL có khai kiểu riêng.
   - **Kiểm bằng.** `apps/api/test/read-views.test.ts` (cột mới theo `unit_parent_id`, `parent_code` không đổi) và `apps/api/test/nt-bh-056-de-nghi-dieu-chuyen.test.ts` (`parent_id` lệch cơ cấu → chi nhánh nhận theo cơ cấu).
   <!-- [2026-12-12 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-053: chữ chốt khung nhìn đọc dòng sổ kho chỉ số lượng cho Thẻ kho máy POS (0239) (đóng góp) --> Bổ sung 2026-12-12 (phiếu [NT-BH-053](../nghiem-thu/ban-hang/NT-BH-053-bao-cao-ton-the-kho-pos.md)), migration `0239`, cùng khuôn 0044 / 0109 / 0186:
   - **Vấn đề.** Thẻ kho chi tiết của máy bán (một mã, từng chứng từ nhập / xuất, tồn lũy kế) cần từng dòng sổ kho của chi nhánh; `stock_on_hand` chỉ có tồn đã cộng, API lõi Sổ chi tiết hàng hoá trả kèm giá vốn mà máy bán không được thấy.
   - **Hình dạng.** `bizcity_read.stock_moves(tenant_id, branch_code, warehouse_code, doc_key, doc_no, doc_type, doc_date, received_at, kind, source_type, line_no, sku, snapshot_sku, item_id, name, unit, qty, is_gift, reason_code, hoa_don, counter_branch_code, partner_code, partner_name)` — một dòng / dòng sổ kho (`inventory_movements`), `sku` = mã hiện tại theo `item_id`, `qty` có dấu (nhập dương, xuất âm), **không có cột tiền**.
   - **Ảnh hưởng.** Chỉ thêm khung nhìn (minor, VER-1); không đổi bảng, không chạm sổ, không đổi định khoản. Cộng trên sổ kho mỗi lần đọc — module luôn lọc theo chi nhánh + mã + khoảng ngày (≤ 366 ngày).
   - **Kiểm bằng.** `apps/api/test/nt-bh-053-the-kho-pos.test.ts` (tồn đầu / cuối khớp MH24, không cột tiền, phạm vi chi nhánh của thu ngân, chặn ghi).
   <!-- [2026-12-14 04:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-123: chữ chốt khung nhìn phiếu chuyển tiền cho két ca máy bán (0243) (đóng góp) --> Bổ sung 2026-12-14 (phiếu [NT-BH-123](../nghiem-thu/ban-hang/NT-BH-123-ket-chuyen-tien-bh27-bh29.md)), migration `0243`, cùng khuôn 0044 / 0239:
   - **Vấn đề.** Két máy bán "phải có" chưa trừ tiền nhân viên mang từ két đi nộp ngân hàng / chuyển quỹ khác (phiếu chuyển tiền `cash_transfer`, lập ở máy bán hoặc kế toán), nên chốt ca báo lệch két dù tiền đã nộp đúng. Phiếu chuyển tiền chỉ ở bảng lõi `accounting_events`.
   - **Hình dạng.** `bizcity_read.cash_transfers(tenant_id, branch_code, doc_key, doc_no, doc_date, received_at, status, from_method_code, from_bank_code, to_branch_code, to_method_code, to_bank_code, amount)` — một dòng / phiếu `cash_transfer`; hình thức trống = `TM`; `amount` = trị tuyệt đối của tổng phiếu.
   - **Ảnh hưởng.** Chỉ thêm khung nhìn (minor, VER-1); không đổi bảng, không chạm sổ, không đổi định khoản. Module pos lọc `status = 'posted'` + `received_at` trong khung giờ ca: tiền ra = phiếu từ chi nhánh này, nguồn tiền mặt không ngân hàng; tiền vào = phiếu cùng chi nhánh vào tiền mặt.
   - **Kiểm bằng.** `apps/api/test/nt-bh-123-ket-chuyen-tien-bh27.test.ts` (phiếu trong ca trừ két, phiếu ngoài ca / chi nhánh khác không tính, chặn ghi) và `modules/pos/test/nt-bh-123-chuyen-tien-ca.test.ts`.
2. Phase 2: bảng **mới** của mọi module theo luật này ngay. Bảng cũ của phân hệ hiện có (`purchase_*`…) giữ ở `public`, ghi `waivers` STD-DATA-1/7 kèm ADR, chuyển dần.
3. Phase 3: role CSDL theo module; bật RLS cho bảng danh mục chuẩn và Kernel (cần đo hiệu năng trước). — **Role theo module có** 2026-11-02 (ADR-0011 D4, PHASES 3.10): `module migrate <key>` tạo `mod_<key>_owner` (sở hữu schema `mod_<key>`, không quyền trên `public`) + `mod_<key>_rw`; mỗi tệp migration chạy bằng `SET LOCAL ROLE mod_<key>_owner` — chạm bảng Kernel bị PostgreSQL từ chối; sau migration mọi bảng `mod_<key>` phải có `tenant_id` + RLS + FORCE + chính sách, thiếu → huỷ; `schema_migrations.module` (0053). Lúc chạy: `ctx.data.module(fn)` chạy `fn` bằng `mod_<key>_rw` (chỉ bảng của module + khung nhìn `bizcity_read` khai trong `data.reads`), xong trả vai trò API. Phân hệ đi kèm vẫn ở `public` (waiver STD-MOD-2).

<!-- [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh trùng tên lõi chuyển sang `bizcity ketoan …` -->
