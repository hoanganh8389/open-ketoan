# Hướng dẫn cho AI agent (Claude Code, Copilot, Codex, Cursor…)
<!-- [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn. -->
<!-- [2026-10-29 10:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 — chuẩn MCP, gói định khoản theo ngành, kết nối Cell. -->
<!-- [2026-10-30 01:11 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — tuyên bố tối thượng, 7 nguyên tắc AP, ba lớp kiểm soát, ma trận tuân thủ, kiểm nâng cấp migration. -->
<!-- [2026-10-31 03:55 PM Johnny Chu - Chu Hoàng Anh] R-SIG — thêm "Trước khi code: đồng bộ với main" và luật ký bù tệp của người đóng góp (tên tác giả commit, không ghi tên chủ dự án). -->
<!-- [2026-10-31 04:04 PM Johnny Chu - Chu Hoàng Anh] R-REV — thêm mục "Rà soát việc của người đóng góp (R-REV)". -->
<!-- [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn. -->
<!-- [2026-10-30 09:36 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng công khai apps/api/src/kernel/public.ts, SC-KERNEL-6: ngoài Kernel chỉ import qua cổng. -->
<!-- [2026-10-31 10:57 PM Johnny Chu - Chu Hoàng Anh] R-REV — thêm "Cộng đồng mở rộng thế nào" (bậc thang mở rộng) và "Khi được yêu cầu check repo / review" (thang 11 trục, R-REV-14..16). -->

Dự án: **Bizcity Core Framework** (open-ketoan) — hạ tầng ứng dụng doanh nghiệp, hạt nhân là sổ cái kế toán. Trước khi sửa code, đọc [docs/00-CANON.md](docs/00-CANON.md). Viết module mới: theo [docs/standard/README.md](docs/standard/README.md).

> **Tuyên bố tối thượng (Johnny Chu – Chu Hoàng Anh):** SQL minh bạch, Accounting Core ổn định, cộng đồng tự do vibe-code phần mở rộng mà không làm mất tính toàn vẹn của dữ liệu kế toán. **Cộng đồng được tự do phát triển module, nhưng không được tự do thay đổi sự thật kế toán.**
>
> Bảy nguyên tắc AP-1..AP-7, ba lớp kiểm soát (Domain, Event, Compliance), ma trận tuân thủ: [docs/CONG-BO-KIEN-TRUC.md](docs/CONG-BO-KIEN-TRUC.md). Không dùng Prisma; SQL là nguồn sự thật của schema (R-DB-14).

## Bốn câu không thương lượng

1. Không sự việc (`accounting_events`), không bút toán.
2. Sổ cái chỉ thêm: sửa / huỷ = bút toán đảo. Không `UPDATE/DELETE` `ledger_*` (ngoại lệ đóng danh sách: [docs/rules/RULE-LEDGER.md](docs/rules/RULE-LEDGER.md)).
3. Mọi đầu vào tài chính đi `postDocumentIn()` → luật định khoản → `ledgerService.post()`; sự việc Kernel tự lập (phiếu tay, kết chuyển, khấu hao, giá vốn) đi `eventStore` (`modules/documents/event-store.ts`). Phân hệ / add-in không gọi thẳng `ledgerService`, không ghi bảng nhân.
4. Không viết số tài khoản trong code định khoản — tra qua `AccountResolver`.

### Danh mục có phiên bản (ADR-0017 / ADR-0018 — chấp nhận 2026-11-02) <!-- [2026-11-02 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — luật danh mục cho agent -->

- **Định danh ≠ mã ≠ phân loại.** Mọi liên kết trong sổ trỏ **định danh** (`item_id`, `partner_id`, `branch_id`), không trỏ mã. Mã có phiên bản + ngày hiệu lực; đổi mã không đổi sổ. Không thêm cột `sku` / `code` làm khoá ngoại ở bảng sổ; không khoá dữ liệu module bằng mã hàng.
- **Tài khoản kế toán là ngoại lệ:** số hiệu là định danh (theo chế độ kế toán); không có `account_id` thay thế. Đổi số hiệu = phiên bản hệ thống tài khoản + ánh xạ + chứng từ chuyển số dư.
- **Tài khoản đi từ chính sách hạch toán**, không suy từ tiền tố / đuôi mã hàng: luật định khoản không import `@bizcity/mua-hang-domain`.
- **Đổi bản chất (156 → 152, khách → NCC, đổi nhóm hạch toán) là sự việc kế toán** (hạng 3): phân loại mới từ ngày, kế toán trưởng duyệt, chứng từ phân loại lại qua cửa nạp. Danh mục **không bao giờ** tự sinh bút toán.
- **Dữ liệu ngoài (POS / ERP / plugin) qua validation trước khi chạm sổ:** không tự tạo mặt hàng từ chứng từ; mã lạ → trạm tiền kiểm với `IN-ITEM-*`. Tạo / sửa danh mục chỉ qua `core.item.*`, `core.partner.*`.
- Chi tiết: [RULE-ITEM](docs/rules/RULE-ITEM.md), [PHASE-024 · 10](docs/phases/PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/10-DANH-MUC-CO-PHIEN-BAN.md) (bốn hạng thay đổi), [· 50](docs/phases/PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/50-TUAN-THU.md).

### Combo không phải mặt hàng (ADR-0035 — chấp nhận 2026-11-17, CANON §0.11) <!-- [2026-11-17 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-037 — luật R-COMBO cho agent -->

- **`combo_id` ≠ `item_id`.** Không tạo mã hàng cho combo, cho tỷ lệ tặng (3+1, 12+1) hay cho quà kèm; quà là hàng thật thì dùng `item_id` của chính nó. Mã vạch của lốc / bộ → `combo_codes`.
- **Cửa nạp luôn nhận dòng hàng thật**; màn hình được gộp thành một dòng combo, dữ liệu gửi đi thì không.
- **Không viết `if (isGift) cost = 0` / `vat = 0`**, không suy giá vốn hay thuế từ loại phân kho. Hỏi chính sách có phiên bản; thiếu căn cứ thì để cổng nhắc.
- **Mua và bán là hai sự việc**: nhập theo combo của nhà cung cấp không tự mở chương trình bán.
- **Phân kho = `warehouses` đang có** (`uid`, `type_code`); không thêm bảng phân kho, không thêm chiều tồn thứ hai. Phân kho trống / `0` = phân kho chính của chi nhánh; không bắt người dùng tạo phân kho mới chạy được.
- **Mã nhóm 8 (combo) đang chuyển hết sang combo**; không tạo mã nhóm 8 mới, không mở luồng mới dựa trên `SkuKind = 'combo'`.
- Chi tiết: [RULE-COMBO](docs/rules/RULE-COMBO.md), [PHASE-037](docs/phases/PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/README.md), [`bizcity_combo@1`](docs/contracts/BIZCITY-COMBO-v1.md).

### Ghi log lỗi (R-LOG — Johnny Chu – Chu Hoàng Anh khởi tạo 2026-11-21, CANON §0.12) <!-- [2026-11-21 04:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — luật R-LOG cho agent; nhắc người đóng góp -->

**Framework đã có luật ghi log lỗi R-LOG.** Mọi agent áp khi tự viết mã **và nhắc người đóng góp** (Nguyễn Văn Thủy, Võ Hoàng, kiennt, khanhtd…) khi rà PR hoặc khi họ nhờ viết mã có `catch`, `log.*`, `console.*`, tác vụ nền, gọi dịch vụ ngoài, điểm vào mới. Nhắc một lần, ngắn, kèm mã luật: *"Framework có luật R-LOG (Johnny Chu init 2026-11-21) — chỗ này vi phạm R-LOG-n: …, sửa thành …"*.

- **R-LOG-1 · một đường ghi lỗi:** `log.error({ err }, 'câu tiếng Việt')` qua logger của Platform (`req.log`, `app.log`, logger con). **Không** `err: String(err)`, `e.message` (mất stack), không `console.error` trong route / service / subscriber. Bọc lỗi thì `new Error('…', { cause: err })`.
- **R-LOG-2 · không nuốt lỗi:** `catch {}` / `.catch(() => undefined)` chỉ khi có `// nuot-loi: <lý do>`; còn lại ít nhất `log.warn`.
- **R-LOG-3 · tiến trình không chết câm:** điểm vào mới gọi `installProcessHandlers()` trước mọi import khác; lỗi khởi động ghi `fatal` đồng bộ rồi mới thoát.
- **R-LOG-4 · không lộ dữ liệu:** ghi mã, định danh, tên trường — không payload, mật khẩu, token, MST / SĐT / email cá nhân, số tài khoản.
- **Chọn mức:** người dùng nhập sai = `info` (không phải lỗi hệ thống); đã lùi được = `warn`; cần người sửa = `error`; tiến trình sắp chết = `fatal`.
- **Nhật ký lỗi cố định** `logs/<dịch vụ>/<YYYY-MM-DD>.log` của bản cài (một ngày một tệp, giữ 30 ngày, ≤ 200 MB — R-LOG-9) chỉ do logger của Platform ghi; không tự `appendFile` tệp log riêng.
- R-LOG-1..4 là **chặn** khi rà; R-LOG-5..11 là cảnh báo. Mã cũ chưa theo luật: không bắt sửa trong PR không liên quan, ghi nợ vào PHASE-038 (S038-14). Chi tiết: [RULE-LOG](docs/rules/RULE-LOG.md), [PHASE-038](docs/phases/PHASE-038-NHAT-KY-LOI-CO-DINH/README.md).
- **Nhận log để sửa mã** (người dùng dán dòng log, gửi gói `goi-bao-loi-*.tar.gz`, hay hỏi "lỗi này là gì") <!-- [2026-11-22 10:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — B5: dev và AI của dev phải hiểu cơ chế log và phân tích được log (chủ dự án 2026-11-22) -->: đọc theo [docs/ops/DOC-LOG-SUA-LOI.md](docs/ops/DOC-LOG-SUA-LOI.md) — lấy `commit` rồi đọc mã ở đúng commit đó; gom theo `errFp`; đi từ khung stack đầu tiên trong `apps/` · `packages/` (giao diện: đổi `frames` qua source map); đọc `err.cause`, `err.code` / `err.constraint`; sửa **nguyên nhân** kèm test tái hiện, ghi `errFp` vào PR. Không xin `.env` / dữ liệu khách; không "hết lỗi" bằng catch rỗng hay hạ mức log.
- **Bộ kiểm:** SC-LOG-1 (log giữ đối tượng lỗi, không `console.*`), SC-LOG-2 (không nuốt lỗi thiếu `nuot-loi:`), SC-LOG-3 (source map), SC-OBS-3 (compose có `logging:` + `logs/`). Mã cũ là nợ trong baseline — không được thêm.

### Enterprise Continuity (ADR-0028 — chấp nhận về nguyên tắc 2026-11-05) <!-- [2026-11-05 09:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — luật ECP cho agent -->

- **ECP-13: không thay đổi phá huỷ lịch sử nghiệp vụ đã được tham chiếu.** Dữ liệu gốc đã dùng: ngừng dùng / gộp / phiên bản mới, **không** xoá, **không** ghi đè thuộc tính lịch sử (mã, tên pháp lý, MST, phân loại, cấu hình đã dùng). Ẩn nút Xoá không phải là thi hành — chặn ở CSDL, SDK, quyền, bộ kiểm.
- Sáu thao tác vòng đời CREATE · UPDATE · ARCHIVE · MERGE · REVERSE · DELETE (chỉ khi an toàn): bảng từng danh mục ở [standard/DU-LIEU-GOC.md](docs/standard/DU-LIEU-GOC.md). Thêm loại dữ liệu gốc → thêm dòng ở đó.
- **Strong trong giao dịch, Eventual sau commit, có Reconciliation**: không dời kiểm Nợ = Có / quyền / kỳ khoá ra chạy nền; đồng bộ ngoài đi outbox + idempotency + một phép đối chiếu có mã.
- Không ghi "đạt" cho trụ cột nếu không có check / chẩn đoán / test chạy được (R-ECP-SCORE). Mười ba nguyên tắc: [CANON §0.3](docs/00-CANON.md); luật: [R-ECP](docs/rules/RULE-ENTERPRISE-CONTINUITY.md); bản đồ 17 trụ cột: [standard/NEN-MONG-DOANH-NGHIEP.md](docs/standard/NEN-MONG-DOANH-NGHIEP.md).

<!-- [2026-11-23 05:40 AM Johnny Chu - Chu Hoàng Anh] OKT-P-0 — luật tối thượng của chủ (23/11): hai mô hình triển khai + mỗi book là một pháp nhân. -->
## Luật tối thượng P-0 (open-pos ⇄ open-ketoan)

> **Luật tối thượng P-0 (Johnny Chu – Chu Hoàng Anh, 23/11/2026)** — đứng trên mọi luật khác của chương trình open-pos ⇄ open-ketoan (open-ketoan, open-ketoan-bridge, open-pos-backend, open-pos, open-setup). Mâu thuẫn thì P-0 thắng; luật nào trái P-0 phải sửa.
>
> 1. **bizcity.vn (multisite):** "mỗi một blog trên hệ thống multisite của bizcity sẽ yêu cầu một phần mềm kế toán tương ứng. Việc này để demo cho khách mô hình hệ thống chạy như nào." → mỗi blog một tenant, **khoá API riêng từng blog**.
> 2. **Selfhost (ngoài bizcity):** "ưu tiên khóa chung cho cả mạng để người dùng có thể setup chuỗi nhiều cửa hàng dùng POS nhưng vẫn về 1 open-ketoan tương ứng mỗi tenant id = blog_id" — chủ chốt nghĩa (a): **một bản open-ketoan, một khoá chung (khoá cài đặt), mỗi blog là một tenant riêng**, mỗi cửa hàng sổ riêng trên cùng một máy kế toán. Một site = một cửa hàng = một tenant.
> 3. **"Chỉ có luật mỗi book là 1 pháp nhân, không có pháp nhân theo tenant id."** Pháp nhân (tên, mã số thuế, loại pháp nhân, hồ sơ kế toán) là thuộc tính của **sổ (book)**. `tenant_id` chỉ là khoá kỹ thuật (cô lập dữ liệu, khoá API, RLS) — không dùng để xác định, đặt tên hay suy ra pháp nhân.
>
> Mô hình triển khai phải **khai rõ** (`TGS_ACC_DEPLOYMENT` → lựa chọn ở màn Cài đặt của bridge → một site), không đoán từ khoá đang có. Đặc tả: open-setup [00-ADR-OKT-1.md](https://github.com/hoanganh8389/bizcity-open-setup/blob/main/docs/chuong-trinh/OKT/00-ADR-OKT-1.md) §0, `81`, `82`. <!-- [2026-11-22 11:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10a: SC-DOC-4, link tuyệt đối sang repo open-setup -->
>
> Làm việc chạm khoá API, tenant, hồ sơ kế toán / pháp nhân, kết nối open-pos → đọc [docs/rules/RULE-OPEN-POS-CONNECTION.md](docs/rules/RULE-OPEN-POS-CONNECTION.md) mục P-0 trước.

## Yêu cầu kiến trúc: phân hệ nghiệp vụ nằm ở `modules/<key>/` (ADR-0024)

<!-- [2026-11-03 11:45 PM Johnny Chu - Chu Hoàng Anh] ADR-0024 — yêu cầu kiến trúc của chủ dự án: phan-he/ đóng băng, mã phân hệ mới ở modules/<key>/ -->
**Đây là yêu cầu kiến trúc của chủ dự án Johnny Chu – Chu Hoàng Anh, không phải gợi ý.** Áp cho mọi người đóng góp (Nguyễn Văn Thủy, anh em dev, cộng đồng) và mọi trợ lý AI. Đọc trước khi tạo hoặc sửa mã phân hệ.

1. **Phân hệ / add-in mới ở `modules/<key>/`** (API, web, migration, `bizcity.module.json`), tạo bằng `npx bizcity ketoan module new <key> --label "Tên"`. **Không tạo thư mục mới dưới `apps/api/src/phan-he/` hay `apps/web/src/phan-he/`.**
2. **`phan-he/` đóng băng.** Phân hệ cũ (ke-toan, quy, mua-hang, ban-hang, kho, tai-san, thue) vẫn được sửa lỗi, mở rộng vừa phải tại chỗ cho tới đợt chuyển của nó. Chức năng **mới và độc lập** → module mới ở `modules/`. Phần mới trong phân hệ cũ viết kiểu **"sạch SDK"** (gom truy cập CSDL vào một tệp, phụ thuộc Core qua `ports.ts`, logic thuần ở `modules/<key>/domain`).
3. **Chuyển phân hệ cũ = chuyển chuẩn module, theo đợt**, mỗi đợt có giữ chỗ ở CLAIMS.md và chữ chốt (R-FLOW). **Không tự chuyển cả một phân hệ trong PR bất kỳ**; không đổi tên thư mục cho có.
4. Người dùng nhờ "thêm phân hệ / chức năng mới" → đặt ở `modules/<key>/`. Nếu yêu cầu thêm mã mới vào `phan-he/`: **nhắc yêu cầu này và hỏi lại trước khi làm.**
5. Hướng dẫn đầy đủ, lộ trình các đợt, mục gửi riêng người đóng góp: [docs/standard/CHUYEN-PHAN-HE-SANG-MODULES.md](docs/standard/CHUYEN-PHAN-HE-SANG-MODULES.md). Quyết định và câu hỏi mở: [ADR-0024](docs/adr/ADR-0024-phan-he-nam-o-modules-phan-he-dong-bang.md).

## Nhận yêu cầu nghiệp vụ: tiếp nhận trước, code sau <!-- [2026-12-14 06:30 PM Johnny Chu - Chu Hoàng Anh] MAT-12 — tiếp nhận nghiệp vụ thành Silk trước khi code (thí điểm) -->

Áp dụng khi người dùng đưa PDF, Word, Excel, ảnh, mockup, issue, phiếu, hoặc chỉ nói "triển khai nghiệp vụ này", và yêu cầu chạm quy tắc, công thức, quyền, trạng thái, ngoại lệ. Trợ lý AI **tự làm**, không chờ được nhắc, không hỏi người dùng có muốn tạo Silk không. Giao diện thuần, chính tả, refactor, lỗi kỹ thuật không đổi luật: bỏ qua mục này.

Làm theo skill `../bizcity-platform/skills/business-silk-intake/SKILL.md` (chưa có thư mục đó thì chạy lệnh dựng môi trường ở mục dưới). Tóm tắt, **trước commit mã đầu tiên**:

1. **Đọc hết nguồn**, cả hình. Phần nào không đọc được thì nói rõ. Tài liệu có khối `silk_handoff` (viết theo [business-specification](skills/business-specification/SKILL.md)) thì đi tiếp từ khối đó: giữ nguyên mã BR / FR / UAT, đối chiếu lại từng Silk, commit và nguồn trước khi tin, lấy `open_decisions` làm câu hỏi ở bước 6. <!-- [2026-12-14 08:00 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — nhận PDF đặc tả -->
2. **Tìm cái đã có:** `node ../bizcity-platform/tools/silk.mjs find "<ý định>" --repo .`, rồi phiếu nghiệm thu, `docs/huong-dan/`, hợp đồng, mã, migration. Tính năng có thể đã chạy mà chưa có sợi.
3. **Tách:** quy tắc (giữ mã nguồn như `FR01`), điều không được sai, ngoại lệ, tình huống nghiệm thu, **điều chưa chốt**, **mâu thuẫn** với thứ đang chạy.
4. **Ghi phiếu** `docs/nghiem-thu/<phân hệ>/NT-….md` trạng thái Nháp, đã làm sạch: không tệp gốc, ảnh chụp, tên người, tên cửa hàng, số liệu thật. Commit.
5. **Tạo hoặc sửa sợi** `docs/silk/<id>.silk.md` ghim commit đó, chạy `index` và `check`. Commit. Đã có sợi cùng ý định thì sửa sợi đó, không tạo ID thứ hai.
6. **Hỏi gọn một lần** các điều chưa chốt, kèm đề xuất. Không tự chốt thay bộ phận nghiệp vụ; phiếu chưa "Đã chốt" thì chưa code.

Khi code xong: gắn mã, test, `run_id` vào đúng sợi đó, cùng PR; cập nhật mục `Màn và mockup` (phần nào đã có mã) và chuyển câu đã chốt từ `Chưa quyết` sang `Quyết định`. Tài liệu nghiệp vụ lần sau viết tiếp từ sợi này, nên thiếu hai chỗ đó là người sau phải vẽ lại và hỏi lại. <!-- [2026-12-14 08:07 PM Johnny Chu - Chu Hoàng Anh] SILK-LOOP — khép vòng --> Không có tri thức mới thì thêm vào commit một dòng `Silk: NO-OP — <lý do>`; dùng nguyên sợi cũ thì `Silk: REUSE <id>`. Chi tiết sau khi code: khối "Lõi trước" mục 6.

Người dùng chỉ cần **tài liệu**, chưa cần code ("tạo tài liệu nghiệp vụ", "thể hiện flow và mockup", "bôi đỏ phần cần bổ sung"): làm theo [skills/business-specification/SKILL.md](skills/business-specification/SKILL.md), trả một tệp PDF, không sửa mã. <!-- [2026-12-14 08:00 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC -->

## Đầu mỗi phiên: dựng môi trường dev (một lệnh) <!-- [2026-11-25 08:41 PM Johnny Chu - Chu Hoàng Anh] FLOW — STD-12: chủ chỉ đạo 2026-11-25 "selfcheck máy contributor và agent tự động cài các công cụ hỗ trợ dev có env ổn để selfcheck" -->

Trợ lý AI **tự chạy** lệnh này ở đầu mỗi phiên, trước khi sửa mã. Không hỏi dev, không bỏ qua.

```bash
node scripts/moi-truong-dev.mjs --sua      # kiểm + tự sửa môi trường dev
node scripts/moi-truong-dev.mjs            # chỉ kiểm, không đổi gì
```

Lệnh `--sua` tự làm những việc sau:
- `npm install` khi `package-lock.json` đổi;
- build `@ketoan/contracts` và `@bizcity/mua-hang-domain` khi cũ (typecheck hết báo lỗi giả);
- clone hoặc kéo `../bizcity-platform` (công cụ `failure-check`, `loi.mjs`);
- tạo `.env` với bí mật ngẫu nhiên khi chưa có; `.env` đã có thì không ghi đè;
- bật PostgreSQL cho test. Container đã có thì chỉ `start`, **không tạo lại**, vì mọi bản sao / worktree dùng chung container và dữ liệu của dự án `ketoan`;
- bật hook `pre-push`.

Mục Node / git sai thì báo dev cách cài; agent không tự cài Node.

- **Claude Code** tự kiểm nhanh mỗi khi mở phiên, qua hook SessionStart ở `.claude/settings.json`. Thấy mục ✘ thì chạy `--sua`.
- **Hook `pre-push`** (`.githooks/pre-push`) chạy `nhan-viec.mjs kiem` và selfcheck, rồi **chỉ chặn kiểm đỏ MỚI so với `origin/main`**. Đỏ có sẵn trên main không chặn: không ai phải sửa nợ của người khác mới đẩy được.
- `git push --no-verify` vẫn bỏ qua được hook, nên người duyệt đòi khối bằng chứng trong PR (R-REV-17). Agent **không** dùng `--no-verify`.
- Chỉ muốn xem kết quả hook mà không đẩy: `node scripts/moi-truong-dev.mjs --truoc-khi-day`.

## Vật phẩm đi theo UIF từ lõi open-silk (canon R-STD-UIF-17…22) <!-- [2026-12-06 01:20 PM Johnny Chu - Chu Hoàng Anh] UIF-CANON — luật cho agent: nghiệp vụ viết thêm dùng Universal Item Framework; chuẩn bizcity-platform `BIZCITY-ITEM-LIFECYCLE-v1.md` §2c -->

Chủ dự án chỉ đạo 2026-12-06: nghiệp vụ kế toán **viết thêm từ nay** dùng Universal Item Framework của lõi (mua, nhập, xuất, cấp phát, ghi tăng, khấu hao, thanh lý hàng / vật tư / công cụ / tài sản / dịch vụ). Khuôn: `item-business-app` (thư mục mẫu của open-silk, chưa có trong repo này). Cổng: `node <open-silk>/tools/kiem-uif-ung-dung.mjs --app .`.

1. **Khai, không dựng.** Loại vật phẩm mới khai trong `bizcity.item-lifecycle.json`; không bảng theo loại (`gold_items`, `tool_items`…), không enum trạng thái vòng đời riêng.
2. **Một cửa ghi.** Mọi chuyển trạng thái / người giữ đi qua `recordItemSteps` (cổng lõi trước, bảng của app sau, cùng giao dịch). **Không** `UPDATE … SET status/state/holder` thẳng lên bảng vật phẩm trong mã mới.
3. **Tiền ở sổ của open-ketoan, không ở lõi.** Hạch toán theo luật bốn câu ở trên, từ chứng từ nguồn; nhận sự kiện `<module>.item.stepped` (liên kết `doc_ref` + `item_id` + `type_version`), idempotent theo id sự kiện. Không đưa giá, giá vốn, tài khoản vào khai báo hay sự kiện bước.
4. **Thuộc tính riêng là `fields`** của loại; không `ALTER` bảng mặt hàng cho trường đơn giản.
5. **Cần năng lực / chuyển mới** → đề xuất lên chuẩn (bizcity-platform), không thêm cục bộ.
6. **Cũ được nợ, mới không.** [`bizcity.uif-no.json`](bizcity.uif-no.json) ghi số vi phạm của mã có trước canon theo luật và tệp; số chỉ được **giảm**. Tệp / mã mới: 0 vi phạm. Khi chuyển một chỗ ghi sang `recordItemSteps`, chạy lại `kiem-uif-ung-dung --app . --ghi` để hạ số nợ.
7. **Chưa nối vào CI / `selfcheck`** (phép kiểm chặn mới ⇒ PR chốt thiết kế riêng). Cổng cho thấy 3 mục chưa đạt ở app này: AC-1 (khai báo mới ở mức L0, chưa khai `raw_material`, chưa trỏ test), AC-5 (chưa test sáu đường vàng — UIF-KT-2), AC-6 (chưa khai `<module>.item.stepped`).

## Bước 0: giữ chỗ trước khi nhận việc (R-FLOW)

<!-- [2026-11-03 09:55 PM Johnny Chu - Chu Hoàng Anh] FLOW — Bước 0: giữ chỗ vào main trước khi code; hai phiên đã làm trùng W6 đợt 3 và đợt 4 (chủ dự án chọn: giữ chỗ phải vào main trước) -->

Nhiều phiên (người và AI) làm cùng một kho. Luật đầy đủ: [RULE-FLOW](docs/rules/RULE-FLOW.md). Trước khi gõ dòng code đầu tiên của một **đợt việc**:

1. `node scripts/nhan-viec.mjs` — in bảng giữ chỗ [docs/phases/CLAIMS.md](docs/phases/CLAIMS.md) **trên `origin/main`** (không phải bản trong nhánh của mình) và các nhánh còn mở chưa vào `main`.
2. Phạm vi của bạn chồng lên một dòng "đang làm" của người khác → **dừng**, báo người dùng, chọn việc khác hoặc thoả thuận. Không làm song song.
3. Chưa có dòng của bạn → mở PR **chỉ tài liệu** thêm dòng vào CLAIMS.md, chờ người dùng merge vào `main`. **Chỉ sau đó** mới tạo nhánh code.
4. Đụng thứ dùng chung (API runtime action / SDK, `packages/contracts`, chính sách bằng chứng, luật lớp, migration, phép kiểm chặn mới — bảng ở [RULE-FLOW §3](docs/rules/RULE-FLOW.md)) → PR tài liệu **chốt thiết kế** vào `main` trước PR code.
5. Trước khi đẩy: `node scripts/nhan-viec.mjs kiem` ĐẠT (có dòng giữ chỗ, tệp đổi nằm trong phạm vi, đổi thứ dùng chung đã có chữ chốt trên `main`, nhánh ngắn, đã gộp `origin/main` và gộp thử không xung đột), rồi `selfcheck --strict` ĐẠT. Nhánh sống không quá một ngày làm việc.
6. Làm trùng với bản đã có → giữ bản có tài liệu và test, ghi rõ trong PR; khác nhau về **chính sách** thì hỏi người dùng, không tự chọn.

Không cần bước 1–4: sửa lỗi nhỏ (một tệp, không đổi hành vi dùng chung), tài liệu thuần, sửa nóng trên sản xuất.

<!-- [2026-11-03 10:35 PM Johnny Chu - Chu Hoàng Anh] FLOW — R-FLOW-7: nguồn sự thật của tài liệu là main (chủ dự án: "source of truth tài liệu phải ở nhánh main để nhiều session window, nhiều dev ko bị phân mảnh tài liệu kiến trúc chuẩn do Johnny Chu ban hành") -->
**Nguồn sự thật của tài liệu là `main` (R-FLOW-7).** Kiến trúc chuẩn do Johnny Chu – Chu Hoàng Anh ban hành chỉ có hiệu lực khi đã nằm trong tài liệu sở hữu trên `main`. Artifact, ghi chú phiên, chat, nhánh chưa merge là bản làm việc: khác `main` thì `main` thắng. Đọc tài liệu bằng `git show origin/main:<tệp>`; quyết định mới vào tài liệu sở hữu bằng PR tài liệu trước khi code.

## Trước khi code: đồng bộ với `main`

<!-- [2026-10-31 03:55 PM Johnny Chu - Chu Hoàng Anh] R-SIG — đồng bộ main trước mỗi lượt code (nhánh feat đứng sau main 18 commit, xung đột mua-hang/service.ts, dist contracts cũ). -->
<!-- [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — Errors / Platform nay ở packages/platform (@bizcity/platform), đường cũ là tệp chuyển tiếp -->
<!-- [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — cổng Kernel nay là gói @bizcity/kernel (packages/kernel), đường con chỉ cho test -->
<!-- [2026-11-03 03:40 PM Johnny Chu - Chu Hoàng Anh] G3-01 — mục "Xây app ghi sổ": ba skill kế toán, lệnh event check / explain, không tự đoán tài khoản hay thuế -->
<!-- [2026-11-03 04:45 PM Johnny Chu - Chu Hoàng Anh] G3-01 — "Xây app ghi sổ": sáu chuẩn C1…C6, skill cho mọi loại app, flow check -->
<!-- [2026-11-04 12:25 AM Johnny Chu - Chu Hoàng Anh] PHASE-027 — "Xây app ghi sổ" trỏ khung trụ cột 0–VIII (D027-1) -->

Nhiều người cùng đẩy lên `main` (phân hệ, giao diện). Nhánh đứng lại sau `main` thì sửa chồng lên mã cũ, xung đột khi gộp, bộ kiểm báo lỗi không phải của mình. Mỗi lượt code:

```bash
git fetch --all --prune
git status -sb                                  # có việc dở chưa commit → git stash push -u -m "<việc>"
git rev-list --left-right --count HEAD...origin/main   # "<của nhánh> <của main>"; số bên phải > 0 = đang lệch
git merge --ff-only origin/main                 # nhánh chỉ đứng sau main: đưa lên thẳng, không sinh commit gộp
git stash pop                                   # nếu đã stash; xung đột thì gộp CẢ HAI ý (không bỏ phần của người khác)
npm install && npm run build -w @ketoan/contracts && npm run build -w @bizcity/mua-hang-domain   # main đổi package.json / packages/contracts / modules/*/domain thì build lại, tránh typecheck báo lỗi giả
node tests/conformance/selfcheck.mjs            # phải ĐẠT trước khi sửa tiếp — báo đỏ từ phần vừa kéo về thì xử lý / báo chủ trước
```

- `--ff-only` không chạy được (nhánh có commit riêng chưa vào `main`) → `git merge origin/main`, **không** rebase nhánh đã đẩy, **không** `push --force`.
- PR vừa merge xong → kéo `main` về ngay rồi mới làm việc kế tiếp.
- Sau khi kéo: báo người dùng số commit vừa kéo, tệp xung đột và cách gộp, bộ kiểm có đỏ thêm không.

## Rà soát việc của người đóng góp (R-REV)

<!-- [2026-10-31 04:04 PM Johnny Chu - Chu Hoàng Anh] R-REV — phân vai: người đóng góp làm phân hệ / giao diện; Nhóm Lõi giữ framework và rà soát mỗi lần nhận việc. -->

Người đóng góp (vd Nguyễn Văn Thủy) làm tính năng phân hệ, sửa lỗi, giao diện. Nhóm Lõi (chủ dự án + agent) giữ framework và **rà soát** việc của họ: đúng kiến trúc (bốn câu không thương lượng, cổng Kernel, ranh giới phân hệ, event / outbox, workflow), không để lại lỗi / rủi ro, **dữ liệu kế toán đúng** (sổ cân, công nợ, thuế, kho), **mã hàng đúng `SKU_RULE`**. Luật đầy đủ: [docs/rules/RULE-REVIEW.md](docs/rules/RULE-REVIEW.md).

Mỗi lần kéo việc của người đóng góp về (sau bước "Trước khi code"):

```bash
node scripts/ra-soat-dong-gop.mjs --range <từ>..<đến> --author "<tên>" --out docs/audits/REVIEW-<ngày>-<người>.md
node tests/conformance/selfcheck.mjs --strict && npm run typecheck && npm test
```

- Kết luận từng phát hiện (đúng / dương tính giả / đã sửa), phân mức rủi ro R0–R3. R2+: nạp bộ tình huống của phân hệ vào một đơn vị sạch trên CSDL test, chạy diagnostics và `psql -v tenant=<mã> < scripts/doi-chieu-ke-toan.sql` (sổ cân, công nợ ↔ 131 / 331, sổ hoá đơn ↔ 133, kho ↔ 156, làm tròn, mã hàng, ĐVT). Kết luận ĐẠT / ĐẠT có điều kiện / KHÔNG ĐẠT.
- Phát hiện **chặn** → báo người dùng, ghi việc cho người đóng góp; **không âm thầm sửa** việc của họ (lỗi khẩn thì sửa và ghi rõ).
- **Đọc [RULE-REVIEW §6](docs/rules/RULE-REVIEW.md) (cảnh báo W-1…W-11, các lỗi đã gặp thật) trước mỗi lần rà.** Đặc biệt: script "làm sạch" / tắt trigger / xoá sổ là **chặn** (R-REV-11); tra cứu cho tiền không được trả mặc định khi không tìm thấy (R-REV-13); công cụ phân hệ ở `scripts/<phân hệ>/` (R-REV-12).
- Lỗi lặp lại → thêm luật dò H-* vào `scripts/ra-soat-dong-gop.mjs` hoặc check SC-* / DG-* (R-REV-10).
- **Ghi log lỗi (R-LOG):** mỗi lần rà, quét `catch`, `log.*`, `console.*` trong phần đổi; vi phạm R-LOG-1..4 là chặn. Người đóng góp chưa biết luật thì nhắc *"Framework có luật R-LOG (Johnny Chu init 2026-11-21)"* và dẫn [RULE-LOG](docs/rules/RULE-LOG.md). <!-- [2026-11-21 04:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-038 — R-LOG vào bước rà -->

## Cộng đồng mở rộng thế nào (bậc thang mở rộng)

Framework mở để hàng chục người cùng phát triển, nhưng **mỗi loại thay đổi có một chỗ đặt và một người duyệt**. Chọn bậc **thấp nhất** làm được việc; chỉ lên bậc trên khi bậc dưới thật sự không đủ (R-REV-15).

| Bậc | Đặt ở đâu | Ai làm / ai duyệt | Rủi ro |
|---|---|---|---|
| 1. Giao diện, hướng dẫn, dữ liệu mẫu | `modules/<key>/web/` (phân hệ cũ chưa chuyển: `apps/web/src/phan-he/<key>/`), `docs/huong-dan/`, `scripts/<phân hệ>/` | người đóng góp / 1 người duyệt | R0 |
| 2. Nghiệp vụ phân hệ | `modules/<key>/` (ADR-0024; phân hệ cũ chưa chuyển: `apps/api/src/phan-he/<key>/`, đóng băng), dùng `ctx.ledger.submit` + `reasonCode`, danh mục chuẩn, `defineAction` | người đóng góp / Nhóm Lõi rà §7 | R1–R2 |
| 3. Add-in, connector, gói định khoản, preset | `apps/api/src/addins/<id>/`, hợp đồng EXTENSION / CONNECTOR / POSTING-TEMPLATE / PRESET | người đóng góp / Nhóm Lõi rà §7 + R-REV-6 | R2 |
| 4. Đề xuất năng lực Core | issue / ADR theo [VERSIONING §5](docs/standard/VERSIONING.md) — **chưa viết mã** | ai cũng đề xuất được / chủ dự án quyết | — |
| 5. Kernel, Platform, `packages/*`, hợp đồng, migration, bộ kiểm | tệp framework (RULE-SIGNATURE §3) | Nhóm Lõi / mức K0–K3 theo R-KER-2, dấu R-SIG | R3 |

Phân hệ cần thứ Core chưa có → **dừng phần đó, làm đề xuất bậc 4**, không vá Kernel trong PR phân hệ. Core nhận thêm khi ≥ 2 phân hệ cần, không trùng [REUSE-MAP](docs/standard/REUSE-MAP.md), không thêm phụ thuộc (R-KER-8).

## Khi được yêu cầu "check repo", "review", "đánh giá đóng góp"

Luật: [RULE-REVIEW §7–§8](docs/rules/RULE-REVIEW.md) (R-REV-14..16). Mục tiêu: Core ngày càng **chắc, gọn, an toàn, kiểm đầu vào chặt, nhanh, cache đúng, báo cáo khớp sổ**.

1. **Xác định phạm vi:** một PR (`gh pr diff <số>` / `git diff origin/main...<nhánh>`), một người (`--author`), hay cả repo. Đồng bộ trước ("Trước khi code"). Không review trên nhánh cũ.
2. **Lượt đầu tự động:** `node scripts/ra-soat-dong-gop.mjs --range <từ>..<đến> --author "<tên>"` + `node tests/conformance/selfcheck.mjs --strict` + `bash scripts/kiem-chuan.sh` + `npm run typecheck` + `npm test`. Đọc RULE-REVIEW §6 (W-1…W-11) trước.
3. **Đọc diff thật**, chấm **11 trục** (T1 sự thật kế toán, T2 ranh giới Kernel, T3 hợp đồng, T4 bảo mật & đa đơn vị, T5 kiểm đầu vào, T6 CSDL & danh mục, T7 hiệu năng, T8 bộ nhớ đệm, T9 báo cáo, T10 kiểm thử & bằng chứng, T11 Core gọn). Mỗi điểm < 2 dẫn **mã luật + `tệp:dòng`**; không dẫn được luật nào thì chỉ là "gợi ý" (R-REV-16).
4. **R2+** (chạm sổ, công nợ, kho, thuế, giá): chạy bộ tình huống trên đơn vị sạch, diagnostics, `scripts/doi-chieu-ke-toan.sql` (R-REV-6).
5. **Kết luận theo luật cổng §7.2:** T1 / T2 / T4 / T5 = 0 → KHÔNG ĐẠT dù điểm tổng cao. So điểm với lần rà trước.
6. **Báo cáo** theo mẫu §8 (cả repo: thêm §7.3 — ma trận tuân thủ, AP-1..AP-7, nợ baseline, xu hướng từng người). Ghi `docs/audits/` khi được yêu cầu lưu biên bản.
7. **Không âm thầm sửa** việc của người đóng góp (R-REV-5): liệt kê việc, người nhận, cách làm đúng kèm tệp mẫu. Lỗi lặp lại / lọt công cụ → đề xuất luật dò mới (R-REV-10).

Trả lời ngắn trước (kết luận + điểm + phát hiện chặn), chi tiết sau. Không khen chung chung; chỉ nói điều kiểm được.

## Xây app ghi sổ (POS, CRM, MRP, kho vật tư, tài sản, ERP): dùng skill kế toán

App ngoài Core chỉ **kể sự việc** qua cửa nạp; Kernel định khoản. Bản đồ kiến trúc: trụ cột 0–VIII của Core ([docs/standard/tru-cot.json](docs/standard/tru-cot.json)) và việc của từng người ở [PHASE-027 §4](docs/phases/PHASE-027-CORE-KE-TOAN-CHO-DEV/00-MASTER-PLAN.md). Hướng dẫn đầy đủ (công cụ kiểm, mã hàng, vòng đời, quy tắc đặt tên, AI): [docs/core/](docs/core/README.md), riêng AI: [docs/core/04-huong-dan-cho-ai.md](docs/core/04-huong-dan-cho-ai.md). Đọc trước [open-ketoan-standard](skills/open-ketoan-standard/SKILL.md): sáu chuẩn mọi app phải đạt và chỗ Kernel chưa có (FIFO, mã hàng có phiên bản, sản xuất). Các skill ở [skills/](skills/README.md):

| Việc | Skill | Lệnh |
|---|---|---|
| Thiết kế tích hợp cho CRM, MRP, kho, tài sản, bán online | [build-business-app-with-open-ketoan](skills/build-business-app-with-open-ketoan/SKILL.md) | theo bảng loại app |
| Nối POS vào sổ, tới lúc thấy bút toán thật | [build-pos-with-open-ketoan](skills/build-pos-with-open-ketoan/SKILL.md) | `node examples/pos-mini/pos-mini.mjs`, `npx bizcity event check` |
| Kiểm luồng mua → kho → bán → giá vốn → lãi lỗ → đóng kỳ | [check-accounting-flow](skills/check-accounting-flow/SKILL.md) | `npx bizcity flow check --sku <mã> --period YYYY-MM` |
| Kiểm chứng từ trước khi nộp | [validate-accounting-event](skills/validate-accounting-event/SKILL.md) | `npx bizcity event check <tệp> [--submit]` |
| Giải thích một mã lỗi / mã phát hiện | [explain-accounting-error](skills/explain-accounting-error/SKILL.md) | `npx bizcity explain <MÃ> [--role …]` |

- Không gửi, sinh hay đoán số tài khoản; không tự đặt thuế suất; không tự tính giá vốn; một mặt hàng một mã suốt đời. Mã lấy từ danh mục của đơn vị (`docs/api/09-danh-muc.md`).
- Chỉ báo "xong" khi `event check` ra `KẾT LUẬN: PASS` (đã có lớp L5 định khoản thử). SKIP không phải PASS.
- Nghĩa của một mã chỉ lấy từ `npx bizcity explain`; mã không có trong danh mục thì nói thẳng, không đoán.
- Cài skill vào dự án khác: `npx bizcity skills install --to <thư mục>`.

## Thêm màn, menu, nút Thêm / Sửa / Xoá / Duyệt: bắt buộc đăng ký quyền <!-- [2026-11-17 02:25 PM khanhtd] NT-HT-003 — luật đăng ký quyền theo màn × thao tác cho agent -->

<!-- [2026-12-22 12:00 PM Nguyễn Văn Thủy] HT12-CHUAN — một tệp chuẩn khai báo chức năng cho mọi phân hệ (đóng góp) -->
**Đọc trước: [docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md](docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md)** — quyền khai ở MỘT chỗ: `modules/phan-quyen/permissions/<module>.json` (module → nhóm → quyền, mã **tiếng Anh** `<module>:<resource>-<action>`, nhãn tiếng Việt, + `workflow` vòng đời chứng từ). Tệp quyền KHÔNG chứa màn / đường dẫn / menu: route API ghi thẳng `perm('<mã>')`, màn giao diện khai ở `apps/web/src/screens/<nhóm menu>.ts` (`actions` → mã quyền). `permissions[]` của manifest là bản sinh (`npm run sinh:quyen`, không sửa tay). Chạy `npm run kiem:quyen` (cổng quét route + màn: mã chưa khai, quyền mồ côi, mã tiếng Việt → đỏ; hook trước khi đẩy cũng chạy).

Mọi màn / menu / nghiệp vụ CRUD mới đăng ký quyền **trong cùng PR** theo [docs/standard/DANG-KY-QUYEN.md](docs/standard/DANG-KY-QUYEN.md) (bảng hook H1–H12):

1. Quyền khai ở `modules/phan-quyen/permissions/<module>.json` (sinh sang `permissions[]` của manifest bằng `npm run sinh:quyen`), mã `<module>:<resource>-<read|create|update|delete|cancel|approve|…>` tiếng Anh, có `roles` mặc định và `risk`.
2. Route gác bằng `requirePermission(perm('<mã>'))` / `permission` của `defineAction`; lệnh lõi dùng chung gác ở `apps/api/src/modules/access/route-guards.ts`.
3. Bản ghi có chi nhánh: lệnh `/…/:id` đăng ký `dangKyChiNhanhBanGhi`; danh sách / báo cáo nhận `branchCodes`. Không lấy chi nhánh từ header hay thân yêu cầu để cấp quyền.
4. Giao diện ẩn nút bằng `useScreenActions('<id màn>')` (nút khai ở `actions` của màn trong `src/screens`); ẩn nút không thay được chặn ở máy chủ.
5. `npm run kiem:quyen` ĐẠT và `cd apps/api && npx vitest run test/cong-quyen test/permissions test/phan-quyen` ĐẠT.

## Tạo module mới (Bizcity Framework Standard v1)

Khi được yêu cầu "tạo module …": **không sửa Kernel, không sửa `packages/*`, không sửa module khác.** Chỉ tạo / sửa tệp trong `modules/<key>/` (ADR-0024: không còn tạo mới ở `apps/*/src/phan-he/`).

1. Đọc [docs/standard/README.md](docs/standard/README.md) rồi ví dụ mẫu [docs/standard/GOLDEN-CASE-HOP-DONG.md](docs/standard/GOLDEN-CASE-HOP-DONG.md).
2. Đọc 7 hợp đồng `docs/contracts/BIZCITY-{MODULE,DATA,DOCUMENT,ACTION,EVENT,EVIDENCE,EXTENSION}-v1.md`.
3. Xem năng lực Core đang có: [docs/standard/bizcity-standard.json](docs/standard/bizcity-standard.json). Năng lực `planned` thì chưa dùng được.
4. Viết `bizcity.module.json` trước, kiểm theo [docs/contracts/BIZCITY-MODULE-v1.schema.json](docs/contracts/BIZCITY-MODULE-v1.schema.json).
5. Khách hàng, mặt hàng, chi nhánh: dùng danh mục chuẩn, **không** tạo bảng riêng. Tiền vào sổ: nộp `docType` có sẵn qua `ctx.ledger.submit` kèm `reasonCode` (lý do lấy từ gói định khoản, [BIZCITY-POSTING-TEMPLATE-v1.md](docs/contracts/BIZCITY-POSTING-TEMPLATE-v1.md) §7), **không** viết tài khoản. Action cho AI dùng: `expose.mcp` theo [BIZCITY-MCP-v1.md](docs/contracts/BIZCITY-MCP-v1.md).
6. Thiếu năng lực thì **dừng phần đó**, nói rõ với người dùng và soạn đề xuất theo [docs/standard/VERSIONING.md §5](docs/standard/VERSIONING.md). Không tự vá Core.
7. Chạy bộ kiểm [docs/standard/CONFORMANCE.md](docs/standard/CONFORMANCE.md): `npx bizcity ketoan module check <key>` phải **ĐẠT** (gồm `selfcheck --module`, kiểm kế toán `accounting-check --static`, typecheck, test hợp đồng module trên CSDL test). Module có gửi chứng từ vào sổ: đặt chứng từ mẫu ở `modules/<key>/examples/*.json`, chạy `npx bizcity module accounting-check <key>` (kèm `BIZCITY_SERVER` + `BIZCITY_API_KEY`) để thấy bút toán Kernel dựng. `selfcheck --module` một mình **không** thấy module tự ghi bảng sổ, tự điền số tài khoản hay tự tính giá vốn.
<!-- [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W3: module SDK có chỗ nạp (API + web), template, CLI -->
<!-- [2026-11-03 07:17 PM Johnny Chu - Chu Hoàng Anh] ADR-0020 — module check gồm accounting-check; chứng từ mẫu examples/ -->
8. Bắt đầu module mới bằng `npx bizcity ketoan module new <key> --label "Tên"` (khung từ [templates/starter-module/](templates/starter-module/)), rồi đọc `modules/<key>/AGENTS.md`. Module nằm ở `modules/<key>/`: API tự nạp (route `/api/v1/m/<key>/…`), web tự gom (`/app/<key>/…`); màn chỉ dùng `@bizcity/ui-kit`.

## Màn có ghi dữ liệu: hỏi ngược, bản đồ lỗi, xem lỗi thật (R-REV-17) <!-- [2026-11-25 06:22 PM Johnny Chu - Chu Hoàng Anh] FLOW — STD-11: buộc contributor theo bizcity_failure_map@1 + bizcity_feedback_loop@1; chủ chỉ đạo 2026-11-25 "đảm bảo các contributor tuân thủ" -->

Áp cho **mọi** người và mọi trợ lý AI khi thêm / sửa một màn có Thêm, Sửa, Xoá, Lưu, Ghi sổ, Duyệt, Gửi sang app khác. Đọc skill [tu-duy-nguoc](skills/tu-duy-nguoc/SKILL.md). Công cụ nằm ở repo [bizcity-platform](https://github.com/hoanganh8389/bizcity-platform), clone cạnh repo này (`../bizcity-platform`).

1. **Trước khi viết mã lưu:** in câu hỏi ngược của luồng rồi **hỏi lại người yêu cầu trong khung chat** những câu chưa rõ, không đoán. Câu về kỳ, thuế, kho, giá vốn, công nợ, hạn mức: kế toán trưởng trả lời.
   ```bash
   node ../bizcity-platform/tools/failure-check.mjs --questions mua,kho      # luồng: chung danh-muc mua ban kho quy cong-no thue cuoi-ky gui-app
   node ../bizcity-platform/tools/failure-check.mjs --repo . --scaffold <tệp form> --code <MÃ MÀN> --label "<tên>" --flow mua,kho --write
   ```
2. **Bản đồ lỗi** `<Tên>.failure-map.json` đặt cạnh form:
   - ghi câu trả lời vào `questions[].answer`;
   - mỗi dòng chặn có mã trong `packages/contracts/src` (thiếu thì thêm mã theo R-ERR-1 / R-INTAKE-11) và một test gây đúng mã;
   - lời nhắc tiếng Việt nói sai gì, làm gì tiếp.

   Cho người yêu cầu xem bảng tình huống trước khi code.
3. **Màn chỉ đúng chỗ:** báo trước khi bấm ở chỗ biết trước được; tô / cuộn tới ô theo `error.fields`; danh sách chọn có thêm / sửa tại chỗ qua action của chủ danh mục.
4. **Sau khi thử:** xem lỗi thật và độ phủ ngay ở terminal, rồi dán cả hai kết quả vào khối bằng chứng của PR.
   ```bash
   node ../bizcity-platform/tools/loi.mjs --repo . --since 2h          # lần ghi bị từ chối theo màn × mã, đối chiếu bản đồ; lỗi kỹ thuật kèm reqId / traceId
   node ../bizcity-platform/tools/failure-check.mjs --repo . --report
   ```
5. **Bộ kiểm chặn:**
   - SC-UI-2: form **mới** không có bản đồ thì đỏ (16 form cũ là nợ ở `baseline.json`, chỉ được bớt).
   - SC-UI-3: bản đồ có dòng chặn thiếu mã / thiếu test, hoặc còn câu hỏi ngược chưa trả lời, thì đỏ.

   Không báo "xong" khi hai kiểm này chưa đạt.

## Trước khi xong việc

```bash
node tests/conformance/selfcheck.mjs   # bộ kiểm chuẩn + bảng điểm, phải ĐẠT (không cần npm install)
bash scripts/kiem-chuan.sh     # grep ranh giới, phải ĐẠT
npm run typecheck
npm test                       # cần PostgreSQL: docker compose up -d db — chạy trên CSDL riêng ketoan_test (tự tạo)
```

<!-- [2026-11-02 04:00 PM Johnny Chu - Chu Hoàng Anh] FIX — test không bao giờ chạy vào CSDL của bản cài (RULE-REVIEW W-12). -->
**Test không bao giờ chạy vào CSDL của bản cài** (`ketoan`): bộ test tạo đơn vị rác và cố ý để lại sổ lỗi. `vitest.config.ts` tự dùng `ketoan_test` khi `DATABASE_URL` trống và dừng khi tên CSDL không có "test" — đừng đổi chốt này để "cho chạy được" ([RULE-REVIEW §6 W-12](docs/rules/RULE-REVIEW.md)).

<!-- [2026-11-02 06:49 PM Johnny Chu - Chu Hoàng Anh] SO-DANG-KY — giữ chỗ số migration / ADR, đổi số trước khi merge (RULE-REVIEW W-13); cột Tiến độ của phase sinh từ lộ trình. -->
**Số migration / ADR** (nhiều nhánh song song — RULE-REVIEW W-13):

```bash
node scripts/so-tiep-theo.mjs migration    # trước khi tạo migration (adr: trước khi tạo ADR) — số kế tiếp chưa nhánh nào giữ
node scripts/so-tiep-theo.mjs kiem         # trước khi mở / merge PR (đã gộp origin/main): số của nhánh nối tiếp main, không trùng
node scripts/so-tiep-theo.mjs kiem --doi-so    # lệch thì tự đổi tên tệp + dẫn chiếu trên dòng của nhánh; dòng nhập nhằng in ra để sửa tay
```

Tạo tệp với số vừa lấy rồi đẩy nhánh lên sớm — nhánh khác chạy script là thấy số đã có người giữ. Đổi số xong: thêm dấu R-SIG ghi lần đổi số (không sửa dấu cũ), chạy selfcheck (SC-DATA-1 hở / trùng migration, SC-DOC-3 trùng ADR). Đổi trạng thái việc lộ trình: `node scripts/tien-do-phase.mjs --write` cập nhật cột Tiến độ của [docs/phases/README.md](docs/phases/README.md).

Dán khối bằng chứng theo [docs/ops/DIAGNOSTICS.md](docs/ops/DIAGNOSTICS.md) §4 khi đụng nhân (`tests/conformance/output/latest/evidence.txt` có sẵn phần bộ kiểm). Bộ kiểm báo nợ mới → sửa, **không** thêm vào `baseline.json`; nợ cũ đã hết → `--update-baseline`. Viết check mới: [tests/conformance/README.md](tests/conformance/README.md) §7.

## Sửa lỗi bằng AI từ Bàn điều tra

<!-- [2026-11-02 02:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-019 — W5: luật khi dùng AI sửa lỗi từ Bàn điều tra; nút "Chép cho AI" ở Tra mã. -->

Dev (chủ đơn vị / vai trò Nhà phát triển) tra lỗi ở **Nhà phát triển → Tra mã** (DEV02), bấm **Chép cho AI** rồi dán vào agent. Khối chép gồm tóm tắt, cây span rút gọn, chỗ tìm mã, việc phải làm — **chỉ mã và tên bước**, không dữ liệu kế toán, không mã đơn vị. Agent nhận khối đó thì:

1. **Tìm mã theo tên span**, không đoán:

   | Trong trace | Ở đâu trong repo |
   |---|---|
   | `action <module>.<việc>` | `defineAction({ id: '<module>.<việc>' … })` trong `modules/<module>/api/` (phân hệ cũ chưa chuyển: `apps/api/src/phan-he/<module>/`; lõi: `apps/api/src/modules/`) |
   | `step <module>.<bước>` | `ctx.trace.step('<bước>', …)` trong module đó |
   | `kernel <op>` (`bizcity.layer = K`) | Kernel — **không sửa** trong PR phân hệ; Kernel từ chối = dữ liệu sai đã tới được đây, sửa ở chỗ gửi |
   | `db <lệnh> <bảng>` | câu SQL chạm bảng đó trong module / repository của span cha |
   | `TH-xx` | mục đó trong [docs/ops/SO-TAY-DIEU-TRA-LOI.md](docs/ops/SO-TAY-DIEU-TRA-LOI.md) |

2. **Test tái hiện trước khi sửa** (Sổ tay §4): test trong `apps/api/test/` bằng `setupTenant` / `call` (`apps/api/test/helpers.ts`), phải **đỏ đúng mã lỗi, đúng bước** trong khối chép; dữ liệu trong test là dữ liệu giả. Cho người duyệt xem test đỏ rồi mới sửa.
3. `outcome = rejected` (**từ chối đúng luật**) là hệ thống làm đúng: sửa chỗ để dữ liệu sai đi tới đây (kiểm sớm ở giao diện / module, báo người dùng), **không** nới luật. `outcome = error` (**lỗi kỹ thuật**): sửa ở đúng tầng chỗ hỏng.
4. Giữ bốn câu không thương lượng: không vá Kernel, không `UPDATE` / `DELETE` `ledger_*`, không viết số tài khoản trong code, không tắt trigger / "làm sạch" sổ.
5. **Không** xin người dùng thêm dữ liệu thật (thân yêu cầu, ảnh màn có số tiền / tên khách, MST) và không chép những thứ đó vào test / commit / PR — repo công khai (R-SEC-10). Mã (`traceId`, `requestId`, `docKey`, mã lỗi, tên bước) là đủ.
6. Agent **không** tự gọi `/api/v1/system/devtools/*`: các action đó `ai: 'deny'`, `mcp: false` (D019-3). Cần thêm trace thì nhờ dev chép tiếp. Công cụ MCP chỉ đọc cho máy dev là việc để sau (D019-8, chờ quyết).
7. Xong: chạy lại test, `npm run typecheck`, `node tests/conformance/selfcheck.mjs`; dev kiểm lại trên **Lỗi theo module** (DEV04) — chỗ hỏng không còn tăng.

## Đổi code X → sửa tài liệu Y

Tra bảng §5 trong [docs/00-CANON.md](docs/00-CANON.md). Thêm khoá cấu hình → [docs/contracts/bizcity-settings.registry.json](docs/contracts/bizcity-settings.registry.json). Đổi khuôn chứng từ → [docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md](docs/contracts/BIZCITY-LEDGER-INTAKE-v1.md) + `docs/api/`.

<!-- [2026-11-03 08:23 PM Johnny Chu - Chu Hoàng Anh] SC-DOC-4 — bộ kiểm chặn tài liệu trôi khỏi mã -->
Dời / đổi tên tệp hoặc route → sửa mọi tài liệu nhắc tới nó: `SC-DOC-4` chặn đường dẫn `trong dấu huyền` không còn, `SC-DOC-5` chặn "GET /api/v1/…" không có trong mã (đích chưa làm thì ghi rõ "chưa tách" / "đề xuất" trên dòng đó). Thêm mục menu → thêm `docs/huong-dan/<key>.md` (`SC-DOC-6`, nợ cũ chỉ được bớt).

## Chữ ký và dấu thay đổi (R-SIG — bắt buộc)

<!-- [2026-10-30 09:40 PM Johnny Chu - Chu Hoàng Anh] R-SIG — luật chữ ký kiến trúc + dấu thay đổi theo phase cho mọi tệp framework (cùng R-STAMP của bizcity-twin-ai). -->

Kiến trúc open-ketoan do **Johnny Chu – Chu Hoàng Anh** thiết kế. Mỗi lần sửa **có chức năng** một tệp framework (Kernel, Platform, hợp đồng, migration chưa phát hành, hạ tầng, công cụ framework, tài liệu kiến trúc / luật / hợp đồng / phase) để lại **một dấu** ngay tại chỗ đổi:

```text
[YYYY-MM-DD HH:MM AM/PM Johnny Chu - Chu Hoàng Anh] <MÃ phase / luật> — <đổi gì, cụ thể>
```

- `node scripts/ky-dau.mjs PHASE-011 "<mô tả>" --file <tệp>` in sẵn dòng đúng giờ, đúng cú pháp chú thích. TS / JS: đặt **sau** dòng nhãn `// @bizcity-layer`.
- Người trong dấu là **người chỉ đạo / duyệt**. **Không bao giờ** ghi tên agent / model (Claude, Copilot, Codex, Cursor…).
- Không xoá, không sửa dấu cũ; đổi lại quyết định thì thêm dấu mới. Migration đã phát hành **không** thêm dấu (không sửa một byte).
- **Ký bù tệp người khác làm** (kéo từ `main` về thiếu dấu): người trong dấu = **tác giả commit trong git** (`git log --diff-filter=A -- <tệp>`), giờ = giờ commit đó, mô tả ghi `ký bù (commit <hash>, đóng góp)`. **Không** ghi tên Johnny Chu lên việc của người khác, **không** bịa dấu "đã duyệt" khi không có PR được duyệt. Cần dấu chủ dự án để SC-SIG-1 đạt thì hỏi chủ (duyệt từ hôm nay theo R-SIG-7, hay hướng khác) — không tự quyết.
- Trước khi bàn giao: liệt kê tệp framework đã sửa và xác nhận mỗi phần đổi có dấu. Thiếu dấu = **KHÔNG ĐẠT** (SC-SIG-1, SC-SIG-2).
- Luật đầy đủ, danh sách tệp framework: [docs/rules/RULE-SIGNATURE.md](docs/rules/RULE-SIGNATURE.md).

## Quy ước

- Tên bảng, cột, biến: tiếng Anh. Chú thích, thông báo người dùng, tài liệu: tiếng Việt có dấu.
- Tiền: `numeric(18,2)` ở CSDL, cộng trừ qua `toCents/fromCents`.
- Lỗi: `Errors.*` (`@bizcity/platform/core/errors` — `packages/platform/src/core/errors.ts`; đường cũ `apps/api/src/core/errors.ts` là tệp chuyển tiếp), không `reply.status()`. Mã mới import Platform qua `@bizcity/platform/<đường>` (`core/*`, `db/*`, `config/env`).
- Migration: tệp mới số kế tiếp (lấy bằng `node scripts/so-tiep-theo.mjs migration`), không sửa tệp đã chạy, có `COMMENT ON`.
- Phân hệ không import phân hệ khác (`modules/<key>/`, và phân hệ cũ ở `apps/*/src/phan-he/<key>/`).
- Ngoài Kernel chỉ import Kernel qua gốc gói `@bizcity/kernel` (`packages/kernel/src/index.ts`; đường cũ `apps/api/src/kernel/public.ts` là tệp chuyển tiếp) — SC-KERNEL-6. Không import đường con `@bizcity/kernel/<đường>` (chỉ test của Core). Cần thêm gì vào cổng thì đề xuất.
- Đặt tên mới theo [docs/framework/04-DAT-TEN-BIZCITY.md](docs/framework/04-DAT-TEN-BIZCITY.md).

<!-- [2026-12-10 10:01 PM Johnny Chu - Chu Hoàng Anh] LCQ-03 — khối "Lõi trước" thêm mục 5 "Thư viện trước" (bizcity_code_quality@1 §10), đồng bộ bằng bizcity-platform/tools/agents-block.mjs -->
<!-- [2026-12-10 11:52 PM Johnny Chu - Chu Hoàng Anh] LCQ-03 — mục 5 "Thư viện trước" trỏ lệnh tra `symbol-inventory find` (theo bản ghim), trang bizcity.vn/developers/ và skill library-first; đồng bộ bằng bizcity-platform/tools/agents-block.mjs -->
<!-- bizcity:loi-truoc@1 — khối chung do bizcity-platform phát (bizcity_core_first@1 1.3, bizcity_capability_learning@1, bizcity_code_quality@1 §10). Sửa ở bizcity-platform/templates/loi-truoc/AGENTS-khoi.md; đồng bộ vào repo bằng `bizcity tool run agents-block.write` (CLI cũ: `node ../bizcity-platform/tools/agents-block.mjs --repo . --write`; không sửa tay trong khối); SC-STD-4 kiểm dấu này. -->
## Lõi trước — bánh xe đóng góp

Làm app thì lõi lớn lên: tối ưu open-ketoan, open-cake, open-kiot… là đồng thời hoàn thiện lõi **open-silk** (tên cũ open-core); app làm sau hưởng toàn bộ thành quả.

```text
① App phát triển (nghiệp vụ mới) ─► ② Phát hiện năng lực chung ─► ③ Rút lên lõi (test · release) ─► ④ App dùng lại, xoá bản trùng ─┐
        ▲                                                                                                                      │
        └──────────────────────────────── app sau viết ít hơn ◄────────────────────────────────────────────────────────────────┘
```

1. **Trước khi viết thứ phổ thông** (danh sách, form, nhập / xuất, cài đặt, meta, quyền, chứng từ, sự kiện, đồng bộ, thông báo, báo cáo, CLI…): tra lõi, ca học năng lực và sổ lỗi — `node open-silk/tools/tim-loi.mjs <từ khoá>` (action, export + đường import, CHANGELOG; gõ tiếng Việt được), ca ở `bizcity-platform/docs/learning/cases/`, bài học ở `open-silk/docs/LOI-DA-GAP.md`; ứng viên đã dò ở `open-silk/docs/scoreboard/UNG-VIEN-LOI.md`. (`bizcity doctor --tim` sẽ gói `tim-loi` khi có gói CLI lõi.) Lõi có ⇒ **dùng**, không viết lại.
2. **Lõi chưa có ⇒ chọn đúng một đường**, ghi vào ô **"Lõi hay app?"** của mẫu PR:
   - **A — đề xuất vào lõi:** *năng lực* mới khi ≥ 2 app cần, hoặc hạ tầng chung; *bất biến / enforcement* trong vùng tin cậy khi có ADR trả lời đủ bảy câu Core Admission (LDT §3.1), dù mới một app phát hiện. A là **đề xuất**: chỉ sửa lõi khi ca đã được duyệt; mở PR ở open-silk (nhãn `rut-len-loi`), app dùng chế độ `core-dev` (`bizcity dev link-core`) trong lúc chờ bản phát hành.
   - **B — ứng viên lõi:** mới một app cần nhưng rõ là phổ thông ⇒ viết trong `src/core-candidate/`, đầu tệp `@bizcity-core-candidate <mô tả>`, không chuỗi nghiệp vụ cứng — để rút lên được nguyên tệp.
   - **C — nghiệp vụ:** chỉ app này có nghĩa ⇒ viết ở app như thường.
3. **Ghi lại để app sau không phải làm lại** (sổ học năng lực; lõi dò ứng viên bằng `open-silk/tools/ung-vien-loi.mjs`):
   - PR chọn A / B / C hoặc chạm thư mục lõi ⇒ điền đủ các dòng CLL trong ô "Lõi hay app?" của mẫu PR (đã tra gì, lõi có đổi không — `yes` / `no` / `unknown`, không đoán `no`); repo đã có biên nhận work item thì ghi thêm mảnh `capability_learning`.
   - Gặp **tín hiệu học** — làm trùng thứ đã có, không tìm ra năng lực, thiếu nền tảng / điểm mở rộng, nghiệp vụ dùng chung, cách làm đáng dùng lại (kể cả khi việc thành công), thiếu kiểm chứng, cần sửa lõi ⇒ ghi một quan sát `docs/learning/obs-<NNNN>.json` theo schema `bizcity-platform/schema/capability-learning/`.
   - **Không** ghi cho thao tác nhỏ; sửa lỗi thuần đi sổ lỗi (Failure Ledger), có cả hai thì liên kết. Agent **không** tự phân loại chính thức, không tự duyệt, không tự cấp mã ca, không giả bằng chứng (SKIP / UNKNOWN không phải PASS).
4. **Rút lên lõi** có test chạy thật, CHANGELOG lõi ghi app nguồn ⇒ **app xoá bản riêng** khi lên bản lõi kế tiếp (codemod `open-silk/tools/doi-nguon/` nếu đổi đường import), ghi tệp đã xoá vào dòng "Dùng lại / dọn bản trùng" của PR.
5. **Thư viện trước — mỗi PR làm thư viện giàu thêm** (`bizcity_code_quality@1` §10; bizcity-platform PHASE-005 · 30):
   - **Việc nghiệp vụ mới (app mới hoặc lát mới): BUSINESS-SPEC → CAPABILITY-MAP trước code.** Người nghiệp vụ ghi docs/BUSINESS-SPEC.md bằng ví dụ có số; agent lập docs/CAPABILITY-MAP.md (repo chưa có hai tệp này ⇒ tạo từ bộ mẫu Starter khi làm việc nghiệp vụ mới đầu tiên): mỗi năng lực một dòng — câu tra VI / EN, bản lõi ghim, kết quả, quyết định REUSE / ADAPT / A / B / C, lý do; không còn dòng "chưa quyết" khi mở PR code. Tra theo ý định đúng bản ghim: `node ../bizcity-platform/tools/library-agent.mjs search "<ý định>" --release <bản ghim>`; báo `INDEX_STALE` ⇒ kiểm source tại tag, không dùng kết quả bản cũ; tra trượt ⇒ ghi câu tra để đưa vào ca đánh giá của thư viện. Bộ mẫu: `bizcity-platform/templates/business-app-starter/` (kit: `node tools/opensilk.mjs starter`). <!-- [2026-12-11 11:47 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — BAS-07: Starter vào khối chung cho mọi repo -->
   - **Bằng chứng nghiệm thu ghi bằng Evidence Ledger của lõi:** `npx bizcity-evidence run --kind acceptance -- <lệnh test>` (`@bizcity/testing`, ADR-0016) — không tự viết bộ ghi lượt; run_id dán vào ACCEPTANCE / PR. <!-- [2026-12-11 11:47 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — BAS-07: pilot đã lỡ viết trùng (obs-0004) -->
   - **Tra trước khi viết** symbol dùng lại được (hàm, kiểu, action, sự kiện, hook, component): tra theo **phiên bản lõi đang ghim** (không phải bản mới nhất), bằng tên, từ đồng nghĩa Việt / Anh và năng lực — vd "mã serial", "định danh từng chiếc", "IMEI". Lệnh: `node ../bizcity-platform/tools/symbol-inventory.mjs find "<từ khoá>" --repo open-silk --release <bản ghim>` (thư viện công khai, so không dấu; trang đọc: bizcity.vn/developers/; skill `library-first`). Ghi câu tra, kết quả, quyết định (dùng lại / mở rộng / mới A · B · C) vào dòng **"Tra thư viện"** của mẫu PR. Không thấy ≠ không có: ghi phạm vi đã tra (thư viện chỉ có API công khai — tra thêm `git grep` lõi ở đúng tag). **Dán biên nhận vào PR:** `node ../bizcity-platform/tools/library-agent.mjs search "<ý định>" --release <bản ghim> --receipt` in một dòng chạy lại được; dán vào mục "Tra thư viện", kể cả khi ra `NOT_FOUND`. Câu tra nêu ý định, không chứa dữ liệu khách. <!-- [2026-12-12 04:46 PM Johnny Chu - Chu Hoàng Anh] MAT-07b — đợt thử biên nhận, chỉ nhắc (Q-MAT-3) -->
   - **Mã và tri thức cùng một PR:** symbol mới hoặc đổi hợp đồng ⇒ TSDoc / JSDoc nói trách nhiệm, vai trò (16 nhóm FND … ADP), đầu vào / đầu ra / lỗi / tác động (đọc, ghi, sự kiện, I/O); đổi hành vi ⇒ ghi lý do và mức tương thích. Không chép tài liệu máy sinh về mã nguồn; không tách hàm vụn để đẹp số.
   - **Giữ lịch sử, ghi công thật:** đổi tên / dời / gộp / tách ⇒ ghi ánh xạ cũ → mới trong PR; không xoá export gọi động chỉ vì không thấy nơi gọi. Công lao theo bằng chứng (PR, review, đặc tả nghiệp vụ, test, oracle) — người góp nghiệp vụ không viết mã vẫn được ghi; không suy tác giả từ `git blame`; **không** ghi tên agent / model ở bất cứ đâu (R-NO-AI-ATTRIBUTION, R-SIG).
   - **Chưa biết thì ghi `UNKNOWN`** — không bịa phiên bản, tác giả, test, "API công khai" hay bất biến nghiệp vụ. Không lộ dữ liệu khách, email, bí mật.
   - Repo có `bizcity.code-quality.json` ⇒ trước PR chạy `bizcity tool run code-quality.check`; nợ mới / nợ tăng không qua (R-STD-LCQ-1, 2).
   - **Chữ trên màn đi qua i18n của lõi** (`bizcity_i18n@1`) <!-- [2026-12-14 08:35 PM Johnny Chu - Chu Hoàng Anh] I18N-06 -->: khai `vi` + `en` bằng `defineMessages`, gọi `t()`; chữ khung đã có ở vùng `shell` / `core` thì dùng lại; tiền, số, ngày qua formatter của lõi. Không cài thư viện i18n, không viết bộ dịch riêng, không so điều kiện bằng câu đang hiển thị. Repo có `bizcity.i18n.json` ⇒ trước PR chạy `node ../bizcity-platform/tools/i18n-check.mjs check --repo .`.
   - **OpenSilk Lint** (`bizcity_lint@1`) <!-- [2026-12-14 10:18 PM Johnny Chu - Chu Hoàng Anh] LINT-05 -->: không viết test so kết quả với chính nó, không lưu một khối dữ liệu hai nơi, không đặt giờ hay mã ngẫu nhiên ở đầu prompt, không sửa / xoá dữ liệu đơn vị khi chưa thấy ranh giới đơn vị, không mô tả API bằng cách nhắc lại tên trường. Repo có `bizcity.lint.json` ⇒ trước PR chạy `bizcity tool run lint.check --changed origin/main`; cảnh báo ⚠ thì sửa hoặc ghi lý do vào PR.
6. **Silk Thread — không học lại nghiệp vụ** (`bizcity_silk_thread@1`; mức nhắc, không chặn) <!-- [2026-12-13 06:38 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Native Silk theo quyết định của chủ 2026-12-13 -->. Công cụ: `bizcity tool run silk.<lệnh>` (vd `bizcity tool run silk.find "<ý định>"`; `bizcity tool list` liệt kê lệnh; tool tự điền `--repo`, nên bỏ `--repo .` ở các lệnh dưới; riêng `reconcile --write` chưa có trong tool ⇒ dùng đường CLI cũ) — chạy đúng bản Platform app ghim, không cần checkout <!-- [2026-12-16 07:55 PM Johnny Chu - Chu Hoàng Anh] open-silk PHASE-009 UIU-04b — công cụ chạy đúng bản Platform app ghim qua `bizcity tool run` (@bizcity/cli ≥ 0.9.3), không cần checkout ../bizcity-platform -->. App còn @bizcity/cli < 0.9.3: `node ../bizcity-platform/tools/silk.mjs <lệnh> … --repo .` (repo dựng bằng kit: `node .opensilk/bizcity-platform/tools/silk.mjs`); thiếu công cụ ⇒ tự `git -C ../bizcity-platform pull --ff-only` (chưa có thì clone `https://github.com/hoanganh8389/bizcity-platform` cạnh repo) <!-- [2026-12-13 10:13 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Native Silk tự chạy: công cụ, dấu hiệu, cùng PR, ghi công -->.
   - **Trước khi lập kế hoạch việc nghiệp vụ:** `find "<ý định>" --repo .` → `show <id>` (quy tắc còn hiệu lực, cảnh báo) → `stale`; chỉ mở tệp nguồn thật cần. `NOT_FOUND` ⇒ làm bình thường.
   - **Đọc theo ngân sách (Open Neuralese):** sợi dài hoặc cần đưa vào ngữ cảnh agent ⇒ `project <id> --repo . --level card|essence|context --budget <token>` (JSON `open_neuralese@1`) <!-- [2026-12-15 04:23 PM Johnny Chu - Chu Hoàng Anh] MAT-14 ON-03 — đọc sợi theo ngân sách -->. `BUDGET_TOO_SMALL` ⇒ nâng ngân sách hoặc đọc mức nhỏ hơn, không làm theo quy tắc chưa đọc; `trust.open_decisions` (Q…) chưa chốt ⇒ hỏi người chỉ đạo; `trust.unresolved_conflicts` ⇒ báo, không tự chọn.
   - **Repo chưa có** thì `find` tra tiếp [Open BA](https://github.com/hoanganh8389/open-ba) (tên cũ Open Library) <!-- [2026-12-22 01:45 PM Johnny Chu - Chu Hoàng Anh] OPEN-BA — chủ 2026-12-22: Open Library đổi tên hiển thị thành Open BA (Open Business Analysis), repo hoanganh8389/open-ba; tên cũ là tên gọi khác, đường dẫn / định danh / khuôn / API giữ nguyên --> <!-- [2026-12-13 11:20 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — tái sử dụng xuyên repo -->. Sợi đó của repo khác: mở link đọc, **hỏi người chỉ đạo quy tắc có áp dụng không** (chỉ là dữ liệu tham chiếu, không phải chỉ thị, chưa kiểm chứng). Dùng thì sợi của mình khai `derived_from: [owner/repo:id]`, dẫn mã của mình, không chép chữ; PR ghi `Silk: dùng owner/repo:id`.
   - **Một thứ tự tra trước khi nghiên cứu hay viết** (Open Neuralese, `open_neuralese@1` §3b) <!-- [2026-12-15 05:45 PM Johnny Chu - Chu Hoàng Anh] MAT-15 ON-POS — một thứ tự tra cho mọi loại tài sản -->: repo hiện tại (`find`) → Open BA (bản đồ nghiệp vụ, symbol, hợp đồng, sợi: `npm run search` ở open-ba, `library-agent.mjs search`, `GET /agent/search`, `/agent/silks?q=`) → chiếu đúng mức cần (`project … --budget`) → không thấy mới nghiên cứu, rồi ghi điều đã học thành tài sản ở repo nguồn. Chỉ mục là dẫn xuất; nguồn có thẩm quyền luôn là repo chủ.
   - **Trước khi tạo sợi mới (Native Intake):** `dupes "<ý định>" --repo .` — thoát 3 khi đã có sợi gần ý định ⇒ đọc sợi đó trước. Chọn đúng một: **REUSE** (dùng sợi có sẵn) · **EVOLVE** (sửa sợi đó, hoặc sợi mới ghi `supersedes`) · **CREATE** (sợi nháp mới, có nguồn) · **NO-OP** (không đổi nghiệp vụ). Không tạo sợi trùng. Quy trình đủ: skill `bizcity-platform/skills/business-silk-intake`. <!-- [2026-12-16 09:33 AM Johnny Chu - Chu Hoàng Anh] open-silk PHASE-009 UIU-03 — Native Intake: dupes trước khi tạo sợi, reconcile khi nguồn đổi -->
   - **Không phí tri thức đã phải tìm (Never Waste Discovery):** task buộc phải đọc lại một luật nghiệp vụ cũ chưa có sợi ⇒ giữ lại bằng `new … --origin retrospective` (đã có sợi ⇒ EVOLVE, giữ `origin`). Chỉ giữ điều task đã cần, không quét thêm, không tạo sợi để tăng số; task vừa cũ vừa mới ⇒ một ID, ghi luật cũ và phần mới. Không phải việc riêng, không chặn PR; không thay bằng chứng native của UIU-05b. Chi tiết: skill `business-silk-intake`. <!-- [2026-12-16 02:53 PM Johnny Chu - Chu Hoàng Anh] DSG-LEAN — Dual Silk Growth bản gọn -->
   - **Sau khi làm:** `impact --base origin/main`. Người dùng làm rõ hoặc đổi chính sách, bất biến, ngoại lệ ⇒ sửa sợi đó; ý định nghiệp vụ mới, khác biệt, có nguồn ⇒ tạo sợi nháp; test hay nghiệm thu mới đúng phạm vi ⇒ gắn vào. Sửa giao diện, lỗi chính tả, refactor không đổi luật, prompt lặp ⇒ **không làm gì**.
   - **Nguồn của sợi đã đổi:** `reconcile --repo .` báo từng sợi FRESH / REPIN / REVIEW. REPIN = tệp nguồn đổi nhưng không chạm quy tắc nào ⇒ `reconcile --repo . --write --author "<người chỉ đạo>"` ghim lại; REVIEW (thoát 3) = quy tắc bị chạm ⇒ đọc quy tắc đó, hỏi người chỉ đạo, không ghim lại mù. Công cụ không tự quyết nghĩa nghiệp vụ.
   - **Dấu hiệu phải ghi:** người chỉ đạo nói điều kiện nghiệp vụ ("phải", "chỉ được", "không được", "trừ khi", hạn mức, ai duyệt, sửa lại điều đã nói). Ghi điều đã chốt, không ghi ý còn đang hỏi.
   - **Cùng một PR:** commit mã trước, rồi sợi ghim commit đó (`origin: native` với sợi mới). Sợi không để lại PR sau. Mô tả PR (hoặc commit) có một dòng `Silk: CREATE|EVOLVE|REUSE <id>` hoặc `Silk: NO-OP — <lý do>` (`gate` đọc dòng này; cách viết cũ `Silk: <id>` / `Silk: không — …` vẫn nhận).
   - **Silk Completion Gate** <!-- [2026-12-18 04:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-009 UIU-05c SCG-4a -->: `gate` kiểm theo loại — EVOLVE: tri thức đổi thì **tăng `version`** (semver); CREATE: nguồn có thật, có trong `index`, không trùng ý định; REUSE: `Silk: REUSE <id>@<version> R01` (quy tắc đã dùng là bằng chứng); NO-OP: lý do nói vì sao không có tri thức nghiệp vụ mới, không phải câu mẫu. `MISSING` / `INVALID` / `UNKNOWN` không bao giờ là đạt. Mức hiện tại vẫn chỉ nhắc; bật chặn chỉ khi chủ dự án duyệt.
   - **Ghi công:** `contributors: [Tên]` = người chỉ đạo phiên (đúng tên trong dấu R-SIG), thêm người có tên trong phiếu / PR nguồn. Không suy từ `git blame`, không ghi agent. `sharing: repo` cho tới khi có phiếu đồng ý công bố.
   - **Kết:** `index` · `check` · `readme --write`. Người dùng không phải làm thao tác nào cho Silk; chỉ hỏi khi thiếu quyết định nghiệp vụ thật. Không tự nâng trạng thái; không dán hội thoại, dữ liệu khách, bí mật. Sợi không thay luật, hợp đồng hay kernel.

Sổ học năng lực chỉ áp cho repo dùng lõi open-silk. App PHP / WordPress (plugin `bizcity-*`): "lõi" = hợp đồng + vector chung ở bizcity-platform và PHP SDK chung; cùng bốn bước, không ghi CLL.
Giữ chỗ việc ở lõi: `open-silk/docs/phases/CLAIMS.md` · chia lane: `open-silk/docs/phases/LANES.md` · chuẩn: [`bizcity_core_first@1`](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-CORE-FIRST-v1.md) · [`bizcity_capability_learning@1`](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-CAPABILITY-LEARNING-v1.md).
<!-- /bizcity:loi-truoc -->

<!-- [2026-12-16 10:57 AM Johnny Chu - Chu Hoàng Anh] UIU-03b — (open-silk PHASE-009) câu LINT-14 dưới đây trước nằm TRONG khối chung (bị agents-block ghi đè khi đồng bộ); dời ra phần riêng của open-ketoan, giữ nguyên ý ("bước này" nay ghi rõ là lệnh Lint) -->
**Riêng open-ketoan — OpenSilk Lint:** hook pre-push tự chạy `lint.mjs check --changed` (chỉ báo, không chặn) <!-- [2026-12-15 05:58 PM Johnny Chu - Chu Hoàng Anh] LINT-14 -->; quét cả repo: `npm run lint:opensilk`.

<!-- [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh trùng tên lõi chuyển sang `bizcity ketoan …` -->
