# PHASE-002 · UIF-KT — chốt thiết kế KT-2 / KT-3 / KT-4 và diễn tập khoá 0205

<!-- [2026-12-06 02:40 PM Johnny Chu - Chu Hoàng Anh] UIF-KT — tài liệu chốt thiết kế (R-FLOW §3: migration và phép kiểm là thứ dùng chung ⇒ chốt trên main trước khi viết mã). Chủ dự án giao UIF-KT-2/3/4 ngày 2026-12-06; nguồn đề xuất: bizcity-platform `PHASE-002-UNIVERSAL-ITEM-FRAMEWORK/40-DE-XUAT-OPEN-KETOAN.md`. -->

**Người đọc:** nhóm nghiệp vụ open-ketoan (Thủy, Hoàng…) — người viết mã đợt sau. **Trạng thái:** ĐÃ CHỐT thiết kế (§5); chưa có mã, chưa có migration trong repo. <!-- [2026-12-06 03:10 PM Johnny Chu - Chu Hoàng Anh] UIF-KT — chủ dự án chốt Q-KT-1/2/3 theo đề xuất và giao phần mã nghiệp vụ cho nhóm nghiệp vụ (Thủy, Hoàng…); lane T open-silk tập trung hạ tầng / lõi / khung / chuẩn UAR, không viết mã nghiệp vụ open-ketoan -->

## 1. Kết luận ngắn

| Việc | Kết luận | Bằng chứng |
|---|---|---|
| **KT-4** khoá 0205 với "một dòng mua nhiều đơn vị" | Khoá `assets_nguon_duy_nhat` chặn đúng việc trùng, nhưng **chặn luôn** việc mỗi đơn vị một thẻ (mỗi máy một người giữ). Khoá thay thế thêm `source_unit_seq` **đã diễn tập đạt** (§3). | chạy thật PostgreSQL 16, 205 migration |
| **KT-3** định danh + liên kết lên bản ghi vòng đời | Thiết kế migration additive ở §4; **hai điểm cần xác minh khi lõi beta.4+ vào dev** (không đoán). | đọc schema thật; chưa chạy cổng ghi |
| **KT-2** sáu test đường vàng | **Chưa làm được:** cần `recordItemSteps` của lõi ≥ 0.8.0-beta.4; `dev` đang beta.3, `main` 0.7.8, lane R đang nâng beta.5. Kế hoạch ở §6. | `package.json` của `dev` / `main` |

## 2. Hiện trạng (đo, không đoán)

- Thẻ CCDC / TSCĐ là bảng `assets` (một thẻ có `quantity numeric(18,4)`, `original_cost`, **một** người giữ: `holder_employee_code` / `holder_department_code` / `holder_location`, 0206).
- Ghi tăng từ chứng từ mua (0205): thẻ trỏ `source_event_id` + `source_line_no` (dòng sổ Nợ 211 / 213 / 242). Chỉ mục duy nhất `assets_nguon_duy_nhat (tenant_id, source_event_id, source_line_no) WHERE source_event_id IS NOT NULL`.
- Hệ quả với UIF-AT06 / AT08: một dòng mua 5 máy chỉ lập được **một** thẻ `quantity = 5` ⇒ không giao 5 máy cho 5 người, không thanh lý từng máy.
- `ungVienGhiTang` (`asset.service.ts`) coi dòng là "đã ghi tăng" khi có **bất kỳ** thẻ trỏ tới (event, line).
- Sổ cái (`bizcity_read.ledger_lines`) **không có cột số lượng**: số đơn vị của dòng mua phải lấy từ dòng chứng từ mua / phiếu nhập — xem câu hỏi Q-KT-3.

## 3. Diễn tập KT-4 (chạy thật, 2026-12-06)

Môi trường: PostgreSQL 16 tạm (Docker), nạp 205 migration `db/migrations/*.sql` theo thứ tự (3 lỗi `relation "_bp" does not exist` của trình nạp migration của repo, không liên quan `assets`). Tất cả trên CSDL bỏ đi sau khi xong; **không đụng sản xuất, không đổi repo**.

| # | Phép thử | Kết quả |
|---|---|---|
| 1 | một dòng (event 100, line 1) → một thẻ `quantity 5`, `original_cost 50.000.000` | ghi được |
| 2 | thẻ thứ hai cùng (event, line) | **bị chặn** `duplicate key … assets_nguon_duy_nhat` |
| 3 | một giao dịch: `ADD COLUMN source_unit_seq integer NOT NULL DEFAULT 1` + tạo chỉ mục `assets_nguon_don_vi_duy_nhat (tenant_id, source_event_id, source_line_no, source_unit_seq)` + `DROP INDEX assets_nguon_duy_nhat` | chạy được |
| 3b | chạy **lần hai** cùng khối | không lỗi, không đổi (chỉ có NOTICE "already exists / does not exist, skipping") — **idempotent** |
| 4 | backfill | thẻ cũ có `source_unit_seq = 1` (mặc định), 0 dòng NULL — **không cần UPDATE** |
| 5 | chia dòng 10.000.000 cho 3 máy → 3 thẻ `quantity 1`, giá trị `3.333.333,33 + 3.333.333,33 + 3.333.333,34` (phép thử dùng "dư vào thẻ cuối" để kiểm **bảo toàn**; mã thật dùng `allocate` ⇒ `3.333.333,34 + 3.333.333,33 + 3.333.333,33`, cùng tổng) | `SUM(quantity) = 3`, `SUM(original_cost) = 10.000.000,00` — **bảo toàn số lượng và giá trị** |
| 6 | chèn lại cùng (event, line, `seq = 2`) | **bị chặn** — nhận ra thử lại, không ghi tăng đúp |
| 7 | hai phiên cùng chèn (event 102, line 1, seq 1), phiên 1 giữ giao dịch 3 giây | đúng **1** thẻ; phiên 2 chờ rồi bị `duplicate key` |
| 8 | chèn **không** nêu `source_unit_seq` (như mã hiện tại) | ghi được, `seq = 1` ⇒ mã hiện tại chạy nguyên |

**Chưa diễn tập (không giả PASS):** giá vốn xuất kho đổi sau ghi tăng ⇒ chứng từ điều chỉnh (Q-UIF-5) — cần luồng thật của app, thuộc KT-3/4 đợt code; chia thẻ **sau** khi đã có khấu hao (quy tắc đề xuất ở §4: không cho); khoá thay thế dưới tải thật; `rollback` của migration trên dữ liệu thật.

## 4. Thiết kế đề xuất (cần chủ chốt — §5)

**KT-4 — khoá thay thế** (một migration, additive, một giao dịch, idempotent như §3 phép thử 3):
- thêm `assets.source_unit_seq integer NOT NULL DEFAULT 1`; chỉ mục duy nhất mới gồm `source_unit_seq`; bỏ chỉ mục cũ **trong cùng giao dịch** (không có khoảng hở không khoá);
- ghi tăng nhận `units = n` (n ≥ 1): lập n thẻ `seq 1..n`, `quantity 1`, mã `<mã>-<seq>`; giá trị chia bằng `allocate` của `@bizcity/contracts` (R-MONEY-3: dư lớn nhất, **phần dư vào các thẻ đứng trước**, tổng bằng đúng giá trị dòng; **không** tự viết "thẻ cuối nhận phần dư") <!-- [2026-12-06 04:00 PM Johnny Chu - Chu Hoàng Anh] UIF-OS-4e — SỬA: cách chia dư phải dùng `allocate` (R-MONEY-3), không tự viết "thẻ cuối nhận phần dư" (kiểu lỗi R-MONEY §1 dòng 2); chủ chốt Q-KT-1 theo đề xuất ban đầu, chỉ đổi cách chia dư cho khớp luật tiền đã có -->; `n = 1` giữ hành vi hiện tại;
- `ungVienGhiTang` coi dòng là đã ghi tăng khi `SUM(quantity)` các thẻ của (event, line) **đủ** số đơn vị nguồn; thẻ chia chỉ khi chưa có dòng khấu hao;
- thẻ cũ `quantity > 1`: **không tự chia** (quyết định Q-KT-2).

**KT-3 — định danh trên bản ghi vòng đời** (R-STD-UIF-8, 13–16), mỗi cột nullable, backfill idempotent, không bảng mới (R-TABLE-FREEZE):
- `assets.type_key text`, `assets.type_version integer` — ghim loại + phiên bản lúc ghi tăng. Backfill: `kind = 'fixed_asset'` → `ketoan.tai_san`, `kind = 'tool'` → `ketoan.ccdc`, phiên bản 1; `kind = 'prepaid'` (chi phí chờ phân bổ, TK 242) **không phải vật phẩm** ⇒ để NULL. Cần ghi vào `docs/` của schema theo R-DCL.
- `purpose`: đã có `usage_purpose_code` (0206 trở về trước) — dùng lại, không cột mới; `acceptance_ref` (dịch vụ): **chưa thiết kế** vì dịch vụ chưa có bản ghi vòng đời riêng.
- `holder`, `location`, `asset_id`, `qty`, `uom`, `lot`, `item_id`, `doc_ref`: đã có (bảng ở bizcity-platform 40 §2); KT-3 chỉ **kiểm** chúng đầy đủ khi cổng ghi chạy, không thêm.
- **Cần xác minh khi lõi beta.4+ vào dev (chưa làm được):** (a) `document_links` của app (`from_ref`, `to_ref`, `role`) và liên kết do `recordItemSteps` ghi có **cùng một nguồn** không (R-STD-UIF-5 cấm hai nguồn); (b) `asset_events` ghi bước custody có đủ `keys` không.

## 5. Ba câu — CHỦ ĐÃ CHỐT 2026-12-06 (theo đề xuất)

- **Q-KT-1 = CÓ.** Chấp nhận khoá thay thế `source_unit_seq` và quy tắc "n thẻ, chia giá trị bằng `allocate`, chỉ chia khi chưa khấu hao" (đề xuất: **có**)?
- **Q-KT-2 = để nguyên.** Thẻ hiện có `quantity > 1`: để nguyên (đề xuất), hay có công cụ chia thủ công có duyệt?
- **Q-KT-3 = lấy từ chứng từ, cho sửa có lý do** (nhóm nghiệp vụ chỉ đúng bảng dòng mua / phiếu nhập). Số đơn vị `n` của dòng mua lấy từ đâu — dòng chứng từ mua / phiếu nhập kho (cần chỉ đúng bảng) hay người lập nhập tay khi ghi tăng (đề xuất: lấy từ chứng từ, cho sửa có lý do)?

## 6. Kế hoạch — bàn giao nhóm nghiệp vụ; lane T chỉ giữ phần lõi / công cụ (mỗi mục tối đa 4 bước; code sau khi §5 được chốt và lõi nâng xong)

1. **KT-2** (khi `dev` ≥ 0.8.0-beta.4): đọc `bizcity.item-lifecycle.json` lúc khởi động (`loadItemTypes`, khai `<module>.item.stepped`) → AC-6; sáu test `apps/api/test/uif/*.test.ts` (một test mỗi hồ sơ: đường vàng + ca âm của `golden-profiles.json`, qua cổng ghi **thật** trên PostgreSQL) → AC-5; `raw_material`: ghi **chặn**, không giả PASS; trỏ `tests` của tệp khai; `kiem-uif-ung-dung` ≥ không có AC-5/AC-6 đỏ.
2. **KT-4**: migration §4 + sửa `ghi tăng` nhận `units`; test: một dòng nhiều đơn vị, thử lại, đồng thời, bảo toàn tổng.
3. **KT-3**: migration cột + backfill + R-DCL; kiểm (a) (b) ở §4; chuyển các chỗ ghi thẳng trạng thái của `bizcity.uif-no.json` sang `recordItemSteps` từng đợt, hạ sổ nợ.
4. Nối cổng vào `selfcheck` (phép kiểm chặn mới) — **PR chốt thiết kế riêng**, chỉ sau khi AC-5, AC-6 qua.

## 7. Bằng chứng

- Kịch bản diễn tập: các phép thử §3 là các câu `INSERT` / `ALTER TABLE` / `CREATE UNIQUE INDEX` trên `assets` như đã mô tả; chạy bằng `psql` trong PostgreSQL 16 Docker (cổng 55440), CSDL bỏ đi.
- Chưa chạy: `vitest` của repo (chưa cài phụ thuộc trong cây làm việc này), `selfcheck --strict` đầy đủ.
