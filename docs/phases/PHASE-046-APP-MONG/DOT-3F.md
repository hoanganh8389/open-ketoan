# PHASE-046 · S046-9 lượt 9h — công cụ quy trình và công cụ đo tiết kiệm (đợt 3f): đo trước khi chuyển
<!-- [2026-12-10 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h kế hoạch: kiểm kê, đo độ dính, đề nghị xét lại Q046-4 (chủ dự án: "làm 9h, kế hoạch tài liệu trước") -->

**Người đọc:** chủ dự án (chốt Q046-18, Q046-19), người giữ bizcity-platform, đội open-ketoan.
**Đo trên:** open-ketoan `origin/dev` (sau #1270); bizcity-platform `origin/main`; open-hub `origin/main` `3790fb1`; opensilk-benchmarks `origin/main`.
**Nguồn:** [PHAN-LOAI-GOI.md](PHAN-LOAI-GOI.md) (dòng C "công cụ quy trình … (? open-hub)", "saving-model … → opensilk-benchmarks"), Q046-4 ở [checklist](40-MASTER-CHECKLIST.md).

## 1. Kiểm kê

| Công cụ | Dòng | Việc | Ai gọi | Dính open-ketoan ở đâu |
|---|---|---|---|---|
| `scripts/bang-viec.mjs` + `tests/conformance/checks/flow/board.lib.mjs` | 57 + 231 | sinh `docs/phases/BANG-VIEC.md` + `bang-viec.json` từ checklist + CLAIMS | AGENTS.md, CI `bang-viec-pages.yml`, check SC-FLOW-3 | **`bang-viec.json` là dữ liệu chạy của app**: API `engines.routes.ts` đọc, `api.Dockerfile` chép vào ảnh, check `engines` đối chiếu mốc |
| `tools/bang-viec-web/` | 227 | trang xem bảng việc (GitHub Pages) | `bang-viec-pages.yml` | không |
| `scripts/nhan-viec.mjs` + `flow.lib.mjs` | 188 + 175 | bảng giữ chỗ trên `origin/main`; `kiem` trước khi đẩy (R-FLOW-1…7) | AGENTS.md, `.githooks/pre-push`, `moi-truong-dev`, SC-FLOW-1 | `kiem` gọi selfcheck, `cham-pr.lib.mjs` (giữ chỗ S040-30), sổ nợ UIF |
| `scripts/so-tiep-theo.mjs` | 165 | số migration / ADR kế tiếp, đổi số khi trùng | AGENTS.md, CONTRIBUTING, SC-FLOW | `db/migrations/NNNN_*.sql`, `docs/adr/ADR-NNNN-*.md` (khai trong bảng `KINDS`, đổi được) |
| `scripts/ky-dau.mjs` | 35 | in dòng dấu R-SIG đúng giờ, đúng cú pháp chú thích | AGENTS.md, mẫu PR | tên người duyệt mặc định |
| `scripts/tien-do-phase.mjs` | 73 | cột Tiến độ của `docs/phases/README.md` | AGENTS.md | không |
| `scripts/moi-truong-dev.mjs` | 278 | dựng / kiểm môi trường dev, hook trước khi đẩy | `.githooks/pre-push`, `.claude/settings.json` | CSDL `ketoan`, build gói của app, sổ nợ UIF |
| `scripts/uoc-tinh-tiet-kiem.mjs` | 114 | **mô hình giả định** giờ / token "tự xây ↔ dùng Core" | README §Tiết kiệm, `docs/core/05`, `DUAL-TRUST` | số mặc định là giả định của dự án |
| `scripts/do-bang-chung-core.mjs` | 106 | **đếm** Core của open-ketoan đã làm sẵn gì (loại chứng từ, luật định khoản, route, migration…) | `docs/core/05`, `docs/core/README` | đếm chính mã của open-ketoan |
| `packages/cli/test/saving-model.test.mjs` | 126 | test hai script trên | CI | — |

Tổng phần quy trình có thể dời: khoảng 1,15 nghìn dòng (script + thư viện + trang xem). Phần đo tiết kiệm: 346 dòng.

## 2. Phát hiện

1. **bizcity-platform đã có bản chung của bảng việc** từ 2026-11-25: `tools/bang-viec.mjs` (STD-9), chạy cho repo bất kỳ (`--repo <thư mục>`). Bản này thi hành luật R-STD-DLV-6 của chuẩn [BIZCITY-DELIVERY-v1](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-DELIVERY-v1.md): mọi repo có `docs/phases/` phải có bảng việc sinh tự động. Hai bản đã lệch nhau, dù cùng nhận khuôn `bizcity_task_board@1`:
   - bản app ghi `contract` + `items` + giữ chỗ, kèm phép kiểm `viecProblems`;
   - bản platform ghi `schema` + `generated` + `phases`, không đọc CLAIMS.
2. **open-hub là trang công khai bizcity.vn** (PHP). Luật của repo này: "không đụng ngoài `templates/v2/`"; trong `tools/` chỉ có công cụ dựng trang. Canon chung đã dời từ open-hub về bizcity-platform ngày 2026-12-05. Q046-4 chọn open-hub ngày 2026-12-06, nhưng lúc chốt chưa xét hai dữ kiện này.
3. **App đã dùng công cụ của bizcity-platform** theo cách checkout cạnh repo (`../bizcity-platform` hoặc `BIZCITY_PLATFORM_DIR`): `moi-truong-dev` mục E5 / E5b tự clone và kéo về, check `failure-map` gọi `failure-check` / `loi` của platform. Như vậy đã có sẵn đường phân phối, không phải thêm gói npm.
4. **open-silk có `docs/phases/CLAIMS.md` nhưng không có công cụ.** Bản chung sẽ có ít nhất ba repo dùng: open-ketoan, open-silk, bizcity-platform.
5. **Không phải mọi thứ đều dời được:**
   - `bang-viec.json` là dữ liệu chạy của app, ở lại; chỉ bộ sinh đi.
   - Phần `nhan-viec kiem` chạy selfcheck / `cham-pr` / sổ nợ UIF là móc riêng của app, ở lại làm móc cắm.
   - `moi-truong-dev` dựng môi trường riêng của open-ketoan (CSDL, gói), ở lại.
6. **Công cụ đo tiết kiệm không hợp với opensilk-benchmarks:**
   - [METHODOLOGY](https://github.com/hoanganh8389/opensilk-benchmarks/blob/main/METHODOLOGY.md) chỉ nhận **số đo thật**: tối thiểu 5 lượt đạt mỗi nhánh trước khi nêu mức giảm, không trộn mô hình hay cách chạy trong một con số. `uoc-tinh-tiet-kiem` là mô hình **giả định**; đặt vào đó là trộn giả định với số đo, trái luật "90% là mục tiêu, chưa phải số đo".
   - `do-bang-chung-core` đếm chính mã của open-ketoan (nhóm N, không phải C).
   - benchmarks đã có công cụ đo token thật: `tools/tokens.mjs`, `run.mjs`, `report.mjs`.

## 3. Đề xuất

- **Q046-18 — xét lại Q046-4: công cụ quy trình đặt ở đâu?**
  - (a) **bizcity-platform `tools/`**, cạnh bản chung `bang-viec.mjs` và chuẩn BIZCITY-DELIVERY: canon đã ở đây, app đã dùng công cụ platform qua checkout cạnh repo, luật R-STD-DLV-6 đòi đúng thứ này.
  - (b) giữ open-hub như Q046-4.

  Đề xuất: **(a)**.
- **Q046-19 — công cụ đo tiết kiệm:**
  - (a) **giữ ở app**: `do-bang-chung-core` là N; `uoc-tinh-tiet-kiem` giữ nhãn GIẢ ĐỊNH như hiện nay. Khi benchmarks có báo cáo đủ 5 lượt mỗi nhánh, README / `docs/core/05` dẫn báo cáo đó, rồi xoá mô hình giả định cùng test.
  - (b) dời mô hình sang benchmarks, đặt tách riêng ở mục "ước tính".

  Đề xuất: **(a)**. `phan-loai.json` đổi hai tệp này từ C sang N.

## 4. Chia lượt (khi Q046-18 = a)

Mỗi lượt gồm: một PR vào bizcity-platform (tài liệu trước nếu đổi chuẩn), rồi một PR vào `dev` của app. **Lệnh cũ ở app giữ làm vỏ gọi ít nhất một bản phát hành**, để AGENTS.md, CONTRIBUTING, mẫu PR, hook và thói quen của người đóng góp không vỡ.

| Lượt | Dời | Phía platform | Phía app | Chờ |
|---|---|---|---|---|
| 9h-1 | bảng việc | gộp tính năng của bản app vào `tools/bang-viec.mjs` (cột giữ chỗ, `items[]`, `viecProblems`), chốt **một** khuôn `bizcity_task_board@1` ở BIZCITY-DELIVERY; trang xem `bang-viec-web` đi kèm | `scripts/bang-viec.mjs` thành vỏ gọi bản platform; test so tệp sinh trước / sau giống nhau từng byte; SC-FLOW-3 và `engines.routes` giữ nguyên khuôn đọc | chủ chốt khuôn (bản app đang có người đọc lúc chạy) |
| 9h-2 | `ky-dau`, `tien-do-phase` | thêm hai công cụ, tham số hoá tên người duyệt / đường README | vỏ gọi | 9h-1 (cùng cách phân phối) |
| 9h-3 | `nhan-viec` (phần chung), `flow.lib`, `so-tiep-theo` | đọc CLAIMS, kiểm R-FLOW, cấp số theo cấu hình (thư mục + mẫu tên); móc cắm cho phép kiểm riêng của repo | `nhan-viec kiem` gọi bản chung + móc của app (selfcheck, `cham-pr`, sổ nợ UIF); SC-FLOW-1 đọc thư viện chung | S040-30 nhả `cham-pr`; S046-6 (khung selfcheck lên lõi) — để check SC-FLOW không phải dời hai lần |
| — | `moi-truong-dev`, `bang-viec.json`, `do-bang-chung-core`, `uoc-tinh-tiet-kiem` | — | ở lại (§2.5, Q046-19) | — |

**Rủi ro:**
- Selfcheck hứa "chạy không cần `npm install`" (Q046-3). Nếu SC-FLOW cần checkout platform thì máy chưa có `../bizcity-platform` phải được báo rõ cách sửa. `moi-truong-dev --sua` đã tự clone, nhưng CI cũng phải checkout thêm (GitHub Actions của chủ đang bị khoá thanh toán; kiểm trên máy trước).
- **Bảng việc là thứ cả nhóm đọc mỗi ngày.** Lượt 9h-1 phải cho ra cùng tệp (so byte), không đổi số việc.
- **Nhiều phiên cùng sửa CLAIMS.** Đổi bộ đọc CLAIMS (9h-3) phải đọc được mọi dòng đang có trên `main`; chạy thử trên bản `main` mới nhất trước khi gộp.

## 5. Đã quyết (2026-12-10) <!-- [2026-12-10 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — Q046-18, Q046-19 đã quyết -->

- Q046-18 = (a): công cụ quy trình về bizcity-platform `tools/` (thay Q046-4).
- Q046-19 = (a): `do-bang-chung-core`, `uoc-tinh-tiet-kiem` ở lại app, nhóm N; xoá mô hình giả định khi opensilk-benchmarks có báo cáo đủ 5 lượt mỗi nhánh.
- 9h-1 bước 1: chốt khuôn ở bizcity-platform [#104](https://github.com/hoanganh8389/bizcity-platform/pull/104) — `bizcity_delivery@1` 1.1.0 §3a: một bộ sinh, chế độ A (theo phase, repo đang dùng không đổi), chế độ B (theo giữ chỗ, tất định, cấu hình `docs/phases/bang-viec.config.json`, chữ nghiệp vụ chỉ ở cấu hình). Chờ chủ duyệt khuôn rồi mới viết bộ sinh.
- 9h-1 bước 2: <!-- [2026-12-10 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-1 bộ sinh xong --> chủ duyệt khuôn ("Duyệt, làm tiếp"), #104 đã merge. Bộ sinh chế độ B ở bizcity-platform [#105](https://github.com/hoanganh8389/bizcity-platform/pull/105) (đã merge): `tools/lib/task-board.mjs`, `--check`, `--self-test`. Với cấu hình chép đúng hằng số của `board.lib`, hai tệp sinh khớp từng byte bản app (748 việc, trên `dev` và `main`); chế độ A ra giống bản cũ ở bizcity-platform, open-cake, open-setup.
- 9h-1 bước 3: vỏ gọi + tệp cấu hình + test so byte vào `dev` — ✅ #1280 <!-- [2026-12-10 10:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-1 xong -->. `board.lib` ở lại cho SC-FLOW tới 9h-3; CI Pages không có platform thì vỏ dùng `board.lib`.

## 6. Lượt 9h-2: `ky-dau`, `tien-do-phase` (2026-12-10) <!-- [2026-12-10 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-2 kế hoạch -->

Đo trước khi làm:

| Công cụ | Ai dùng | Phần riêng của app | Kết luận |
|---|---|---|---|
| `scripts/ky-dau.mjs` (35 dòng) | open-ketoan; **open-kiot đã chép một bản** (16/11) và bản đó đã lệch: chặn thêm `assistant` / `agent` / `bot`, thêm `CODEOWNERS`, sửa `--file` thiếu đối số. APP-SKELETON (bizcity-platform) ghi khuôn dấu là quy ước chung và trỏ về tệp của app | tên người chỉ đạo mặc định, múi giờ | **dời** — một bản chung `tools/ky-dau.mjs` gộp cả hai bản; người mặc định do vỏ gọi của repo truyền vào (chữ của repo, không nằm ở platform) |
| `scripts/tien-do-phase.mjs` (73 dòng) | chỉ open-ketoan | chạy `selfcheck` của app, đọc `roadmap.json` và tín hiệu lộ trình, khuôn bảng 7 cột của `docs/phases/README.md`, dòng `> **Việc lộ trình:**` | **đề nghị ở lại** (Q046-20): không repo nào khác có lộ trình chấm bằng bộ kiểm; dời lên platform chỉ thêm một lớp gọi mà không có người dùng thứ hai |

Cách làm `ky-dau` (như 9h-1):
1. bizcity-platform: `tools/ky-dau.mjs <MÃ> "<mô tả>" [--file] [--author] [--tz] [--now]`, `--self-test` (giờ cố định, đủ cú pháp chú thích, chặn tên agent, thiếu người thì báo lỗi), ghi vào APP-SKELETON.
2. App: `scripts/ky-dau.mjs` thành vỏ gọi, truyền người mặc định của repo; không có platform thì chạy logic cũ trong tệp (lệnh mà AGENTS.md, mẫu PR, người đóng góp đang gõ không đổi). Kết quả của hai đường phải giống nhau với cùng giờ (`--now`).
3. open-kiot chuyển sang vỏ gọi là việc của repo đó, ghi vào sổ nợ của nó, không làm ở đây.

Kết quả lượt 9h-2 <!-- [2026-12-10 05:47 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-2 ky-dau xong -->: `ky-dau` xong — bizcity-platform [#106](https://github.com/hoanganh8389/bizcity-platform/pull/106), app #1292 vào `dev`. `tien-do-phase` chờ Q046-20. Giờ trên các dấu của DOT này ghi ngày 10/12 sau 17:00 là giờ đoán; giờ thật ở [SUA-GIO-DAU.md](SUA-GIO-DAU.md).

Q046-20 = (b) <!-- [2026-12-10 05:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — Q046-20 = b -->: `tien-do-phase` dời lên bizcity-platform (lượt 9h-2b). Bản chung: `tools/tien-do-phase.mjs --repo <dir> [--write] [--no-run]`, cấu hình `docs/phases/tien-do.config.json` (README, mẫu thư mục phase, dòng việc lộ trình, mẫu mã việc, mẫu dòng bảng, số cột / cột Tiến độ, lệnh chấm, đường bảng điểm). App: vỏ gọi, logic cũ làm dự phòng, `scripts/tien-do-phase.test.mjs` so cột Tiến độ hai đường trên README thật.

Kết quả lượt 9h-2b <!-- [2026-12-10 05:58 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-2b xong -->: `tien-do-phase` xong — bizcity-platform [#107](https://github.com/hoanganh8389/bizcity-platform/pull/107), app #1301 vào `dev`. Lượt 9h-2 hoàn tất; còn 9h-3.
