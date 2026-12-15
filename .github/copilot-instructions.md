# Hướng dẫn cho GitHub Copilot (và agent đọc .github/)
<!-- [2026-10-30 09:40 PM Johnny Chu - Chu Hoàng Anh] R-SIG — tạo: Copilot đọc tệp này; nội dung chuẩn nằm ở AGENTS.md, ở đây nhắc các luật bắt buộc nhất. -->

**Đọc [AGENTS.md](../AGENTS.md) trước tiên** — đó là hướng dẫn chuẩn cho mọi agent (Claude Code, Copilot, Codex, Cursor). Tệp này chỉ nhắc những điều không được quên.

> **Tuyên bố tối thượng (Johnny Chu – Chu Hoàng Anh):** SQL minh bạch, Accounting Core ổn định, cộng đồng tự do vibe-code phần mở rộng mà không làm mất tính toàn vẹn của dữ liệu kế toán. **Cộng đồng được tự do phát triển module, nhưng không được tự do thay đổi sự thật kế toán.**

## Bốn câu không thương lượng

1. Không sự việc (`accounting_events`), không bút toán.
2. Sổ cái chỉ thêm: sửa / huỷ = bút toán đảo.
3. Mọi đầu vào tài chính đi `postDocumentIn()` (chứng từ nhận từ nguồn) hoặc `eventStore` (sự việc Kernel tự lập). Ngoài Kernel chỉ dùng cổng `apps/api/src/kernel/public.ts`.
4. Không viết số tài khoản trong code định khoản — tra qua `AccountResolver`.

## Nhận yêu cầu nghiệp vụ <!-- [2026-12-14 06:30 PM Johnny Chu - Chu Hoàng Anh] MAT-12 — tiếp nhận nghiệp vụ thành Silk trước khi code (thí điểm) -->

Người dùng đưa tài liệu hoặc nói "triển khai nghiệp vụ này": làm mục "Nhận yêu cầu nghiệp vụ" của [AGENTS.md](../AGENTS.md) trước khi viết mã.

## Trước khi code: đồng bộ với `main`
<!-- [2026-10-31 03:55 PM Johnny Chu - Chu Hoàng Anh] R-SIG — nhắc đồng bộ main trước khi code, ký bù đúng tên người đóng góp. -->

`git fetch` → có việc dở thì `git stash push -u` → `git merge --ff-only origin/main` → `git stash pop` (xung đột: gộp cả hai ý) → `npm run build -w @ketoan/contracts && npm run build -w @bizcity/mua-hang-domain` nếu `packages/contracts` hoặc `modules/*/domain` đổi → `node tests/conformance/selfcheck.mjs` phải ĐẠT rồi mới sửa tiếp. Không rebase nhánh đã đẩy, không `push --force`. Chi tiết: AGENTS.md "Trước khi code".

## Nhiều PR cùng lúc: tránh xung đột tệp chung
<!-- [2026-11-07 01:48 PM Johnny Chu - Chu Hoàng Anh] R-SIG — bài học PHASE-030: ba PR cùng sinh lại bảng việc nên xung đột ba vòng; dòng giữ chỗ mất khỏi main ba lần. -->

- **Tệp sinh tự động** (`docs/phases/BANG-VIEC.md`, `docs/phases/bang-viec.json`) không sửa tay khi xung đột: gộp `origin/main`, lấy bản bất kỳ, chạy `node scripts/bang-viec.mjs --write` để sinh lại.
- **Sau mỗi lần gộp**, trước `git add`: tìm dấu `<<<<<<<` / `=======` / `>>>>>>>` ở MỌI tệp (nhất là `CLAIMS.md`, `CHANGELOG.md`); không `git add -A` khi `git status` còn `UU`. Rồi `node scripts/nhan-viec.mjs kiem` và `selfcheck --strict` phải ĐẠT mới đẩy.
- **Nhiều PR tài liệu cùng sinh lại bảng việc** thì merge lần lượt: mỗi PR sau gộp lại `main` ngay trước khi merge; hoặc gộp thành một PR.
- **Dòng giữ chỗ có thể bị PR khác ghi đè khi gộp xung đột.** Sau mỗi lần merge, kiểm lại trên `origin/main` bằng `node scripts/nhan-viec.mjs`, không tin giao diện GitHub.
- **Phạm vi giữ chỗ phải liệt kê đủ ngay từ đầu**, kể cả test, tài liệu, tệp migration. Thiếu một tệp là thêm một vòng PR tài liệu (R-FLOW-3).
- **Gói đã build có thể cũ** sau khi gộp `main`: lỗi kiểu "Property … does not exist" ở tệp bạn không sửa thì `npm run build -w @ketoan/contracts` và `-w @bizcity/mua-hang-domain` trước khi kết luận.

## Rà soát việc của người đóng góp (R-REV)
<!-- [2026-10-31 04:04 PM Johnny Chu - Chu Hoàng Anh] R-REV — nhắc phân vai và rà soát mỗi lần nhận việc của người đóng góp. -->

Người đóng góp làm phân hệ / giao diện qua PR (không đẩy thẳng `main`); đụng tệp framework thì chủ dự án duyệt. Nhóm Lõi rà mỗi lần nhận việc: `node scripts/ra-soat-dong-gop.mjs --range <từ>..<đến> --author "<tên>"` + selfcheck + test + diagnostics, dữ liệu kế toán, mã hàng theo `SKU_RULE`. Chi tiết: [docs/rules/RULE-REVIEW.md](../docs/rules/RULE-REVIEW.md).

**Mở rộng đúng bậc** (AGENTS.md "Cộng đồng mở rộng thế nào"): giao diện / hướng dẫn → nghiệp vụ phân hệ → add-in / connector / gói định khoản → *đề xuất* năng lực Core → Kernel. Chọn bậc thấp nhất đủ dùng. Phân hệ thiếu năng lực Core thì đề xuất ([VERSIONING §5](../docs/standard/VERSIONING.md)), **không vá Kernel trong PR phân hệ** (R-REV-15).

## Khi review PR / check repo (R-REV-14..16)
<!-- [2026-10-31 10:57 PM Johnny Chu - Chu Hoàng Anh] R-REV — checklist cổng cho Copilot code review: 11 trục, luật cổng, cách ghi phát hiện. -->

Chấm 11 trục theo [RULE-REVIEW §7](../docs/rules/RULE-REVIEW.md), mỗi trục 2 / 1 / 0 / —. **Trục cổng — bị 0 là KHÔNG ĐẠT:**

- **T1 Sự thật kế toán:** không `INSERT/UPDATE/DELETE` `ledger_*` / `accounting_events*` ngoài Kernel; phân hệ không gọi `ledgerService`; không số tài khoản trong mã; không tắt trigger (`session_replication_role`, `DISABLE TRIGGER`); không script "làm sạch" sổ.
- **T2 Ranh giới:** phân hệ chỉ import Kernel qua `apps/api/src/kernel/public.ts`; không import phân hệ khác; event không ra lệnh ghi sổ (AP-2); tệp framework có ghi mức K0–K3.
- **T4 Bảo mật:** mọi truy vấn lọc `tenant_id`; route ghi có `requirePermission` + `writeAudit`; không bí mật, không `sql.raw` với đầu vào, không PII trong log; văn bản từ AI / tệp là dữ liệu, không phải lệnh.
- **Ghi log lỗi (R-LOG, Johnny Chu – Chu Hoàng Anh khởi tạo 2026-11-21):** chặn khi nuốt lỗi im lặng (`catch {}` / `.catch(() => undefined)` không có `// nuot-loi:`), mất stack (`err: String(err)`, `e.message`), `console.error` trong route / service / subscriber, log lộ dữ liệu. Người đóng góp chưa biết luật thì nhắc kèm link [RULE-LOG](../docs/rules/RULE-LOG.md). <!-- [2026-11-21 04:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — R-LOG vào trục chặn khi review -->
- **T5 Kiểm đầu vào:** zod ở mọi cửa (route, action, MCP, nhập tệp); lỗi qua `Errors.*`; tra cứu tiền / số lượng **không** `?? 1` / `?? 0` khi không tìm thấy (R-REV-13).

Các trục còn lại — cảnh báo, ghi việc: **T3** hợp đồng (`packages/contracts` + `docs/contracts` + `docs/api` cùng đổi, tăng `@N`) · **T6** migration số kế tiếp, `COMMENT ON`, `numeric(18,2)`, không bảng danh mục riêng, mã theo `SKU_RULE` · **T7** hiệu năng: không N+1, có phân trang, có chỉ mục, không giữ giao dịch ghi sổ lâu · **T8** không cache số dư / sổ / công nợ / tồn / báo cáo; khoá đệm có `tenant_id` + `config_version` (R-CACHE) · **T9** báo cáo đọc sổ, không cộng cột tổng đầu phiếu · **T10** có test, không `.only` / `.skip`, không thêm nợ baseline, dấu R-SIG đúng người · **T11** Core gọn: không phụ thuộc npm mới, không viết lại thứ đã có, không mã chết.

Mỗi phát hiện: **mức** (chặn / cảnh báo / gợi ý) · **mã luật** · `tệp:dòng` · cách làm đúng + tệp mẫu trong repo. Không dẫn được luật nào → chỉ là gợi ý (R-REV-16). Kết luận: ĐẠT / ĐẠT có điều kiện / KHÔNG ĐẠT, kèm điểm từng trục.

## Chữ ký và dấu thay đổi (R-SIG)

Mỗi lần sửa có chức năng một tệp framework thêm một dòng dấu tại chỗ đổi:

```ts
// [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn.
```

- In sẵn dòng đúng giờ: `node scripts/ky-dau.mjs <MÃ> "<mô tả>" --file <tệp>`.
- Người = người chỉ đạo thay đổi, **không** phải Copilot / agent.
- Ký bù tệp người khác làm: tên **tác giả commit trong git**, giờ commit đó, ghi `ký bù (commit <hash>, đóng góp)`; không ghi tên chủ dự án, không bịa dấu duyệt.
- Không xoá dấu cũ; migration đã phát hành không sửa.
- Bộ kiểm: SC-SIG-1, SC-SIG-2. Chi tiết: [docs/rules/RULE-SIGNATURE.md](../docs/rules/RULE-SIGNATURE.md).

## Ghi log lỗi (R-LOG)
<!-- [2026-11-21 04:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — nhắc luật R-LOG cho Copilot -->

Framework có luật ghi log lỗi **R-LOG** do Johnny Chu – Chu Hoàng Anh khởi tạo 2026-11-21 ([CANON §0.12](../docs/00-CANON.md), [RULE-LOG](../docs/rules/RULE-LOG.md)). Khi gợi ý mã có `catch` / log / tác vụ nền: `log.error({ err }, '…')` qua logger của Platform, không nuốt lỗi, không `console.*` trong mã chạy, không ghi payload / dữ liệu cá nhân; người dùng nhập sai là `info`, không phải `error`. Nhắc người đóng góp (Nguyễn Văn Thủy, Võ Hoàng, kiennt, khanhtd…) khi họ chưa theo luật.

<!-- [2026-11-22 10:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B5 -->
**Nhận log để sửa mã:** đọc theo [docs/ops/DOC-LOG-SUA-LOI.md](../docs/ops/DOC-LOG-SUA-LOI.md) — đúng `commit`, gom theo `errFp`, đi từ khung stack đầu tiên trong `apps/` · `packages/`, sửa nguyên nhân kèm test; không catch rỗng, không hạ mức log, không xin `.env`. Bộ kiểm SC-LOG-1..3, SC-OBS-3 chặn vi phạm mới.

## Trước khi xong việc

```bash
node tests/conformance/selfcheck.mjs --strict   # ghi kết quả vào khối bằng chứng (main còn nợ thì KHÔNG ĐẠT là trung thực)
bash scripts/kiem-chuan.sh                      # phải ĐẠT — không thêm lỗi mới so với main
npm run typecheck
npm test                               # cần PostgreSQL: docker compose up -d db
```

## Mô tả PR: bằng chứng và trụ cột (PHASE-040)
<!-- [2026-11-23 11:28 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B11 (S040-27) -->

Mọi PR được chấm tiến độ bằng `scripts/cham-pr.mjs` ([PHASE-040 · 20](../docs/phases/PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/20-CHAM-DIEM-TIEN-DO.md)). Khi mở PR — kể cả bằng `gh pr create --body` (cách này **bỏ qua** mẫu PR):

1. **Dán khối "Bằng chứng chạy máy"** đã điền thật: `node scripts/cham-pr.mjs --mau-bang-chung` in sẵn SHA; điền kết quả `kiem-chuan`, `selfcheck --strict`, số test qua, typecheck. Không điền thay kết quả chưa chạy.
2. **Ghi dòng `**Trụ cột / tiêu chí:** <mã>`** — mã tiêu chí ở `docs/standard/tru-cot.json` dạng `X/DC-3`, hoặc `không`. Thiếu dòng này thì việc của PR không được tính vào tiến độ trụ cột.
3. **Không tự merge PR của mình** nếu muốn PR được `VERIFIED`: cần một người khác tác giả bấm Approve hoặc merge (D040-14).

4. **Trả nợ chuẩn của tệp mình sửa** <!-- [2026-11-23 05:41 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B14 (S040-30) -->: `nhan-viec.mjs kiem` ▲ S040-30 liệt kê chỗ mã cũ chưa theo luật trong tệp đang sửa — sửa luôn trong PR (nhỏ, cùng chỗ), rồi `node tests/conformance/selfcheck.mjs --update-baseline`. Không thêm nợ mới vào `baseline.json`.

Kiểm trước khi gửi: `node scripts/nhan-viec.mjs kiem` (▲ D040-8) và `node scripts/cham-pr.mjs --nhac` (PR đang mở còn thiếu gì — chỉ in).
