# PHASE-046 · S046-8 — bộ triển khai, sao lưu, giám sát chung vào lõi (đợt 3c): kiểm kê và thiết kế trước khi chuyển
<!-- [2026-12-11 10:09 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-8 kế hoạch: kiểm kê, phân chung / kế toán, lát chuyển, câu hỏi cho chủ dự án (chủ dự án 11/12: "tiếp tục") -->

**Người đọc:** chủ dự án (chốt Q046-21 … Q046-24), lane R của open-silk, người vận hành máy chủ kế toán.
**Đo trên:** open-ketoan `origin/main` sau #1441 (dev → main, lõi beta.20); open-silk `origin/main` (0.8.0-beta.20); open-setup `origin/main` `ad329ff`.
**Nguồn:** [README.md](README.md) đợt 3 khối (c) "bộ triển khai (`cai-nhanh`, `cap-nhat`, sao lưu, giám sát) vào `templates/`, app thêm móc Nợ = Có"; [PHAN-LOAI-GOI.md](PHAN-LOAI-GOI.md) bước (4) và "Điểm chặn: máy chủ thật dùng `cap-nhat.sh` (cron aaPanel), `cai-nhanh`, `sao-luu` → để vỏ gọi ở đường cũ".

## 1. Kiểm kê (khoảng 1 900 dòng)

| Tệp | Dòng | Việc | Chỗ dính kế toán |
|---|---|---|---|
| `scripts/cai-nhanh.sh` | 98 | cài máy thử: `.env` có bí mật ngẫu nhiên, `--giam-sat`, Docker Desktop | tên CSDL / vai `ketoan`, `ketoan_monitor` |
| `scripts/cap-nhat.sh` | 274 | nâng cấp máy chủ: sao lưu → kiểm bản sao lưu → xem sắp đổi gì → lấy mã → dựng → migration (job `db-migrate`) → API → in lệnh lùi | tên CSDL, `SEEDS_DIR`, `SITE_MODE=multi` sao lưu thêm CSDL điều khiển |
| `scripts/cap-nhat-cpanel.sh` | 125 | như trên cho máy cPanel (không Docker) | như trên |
| `scripts/sao-luu.sh` · `sao-luu-goc.sh` | 92 · 35 | `pg_dump` nén, giữ N bản, `--kiem` (đọc hết, đầu `pg_dump`, **có `COPY ledger_entries`**, đếm bảng) | bảng sổ cái khi kiểm |
| `scripts/khoi-phuc-thu.sh` | 85 | khôi phục vào CSDL tạm, đếm dòng bảng chính | danh sách bảng chính |
| `scripts/kiem-khoi-phuc.sh` | 62 | khôi phục tạm + **làn diagnostics của bộ kiểm** (Nợ = Có, số dư ngày, chuỗi bằng chứng…) + so số dòng bảng sổ | toàn bộ phần kiểm là kế toán |
| `scripts/dien-tap-pitr.sh` + `infrastructure/backup/` | 112 + 128 | diễn tập khôi phục tới một thời điểm (WAL), đo RTO / RPO | "số bút toán = lúc T", làn diagnostics |
| `docker/*` (api / web Dockerfile, entrypoint, nginx, xoay log) | 362 | dựng ảnh, chạy selfcheck lúc dựng, proxy | tên gói app, bước selfcheck |
| `docker-compose.yml` | 216 | db, `db-migrate`, api, web, nginx | tên dịch vụ / CSDL |
| `infrastructure/monitoring/` | 609 | Prometheus, Alertmanager, Grafana (9 bảng), Loki, Tempo | bảng 04 sổ cái, 05 KPI nghiệp vụ, 09 toàn vẹn sổ, luật cảnh báo hàng đợi ghi sổ |

## 2. Lõi đã có gì

- `bizcity instance export | restore` (UAR-06a, open-silk #633): dump + manifest (artifact, phiên bản lược đồ, vân lược đồ, số dòng từng bảng), khôi phục vào CSDL **rỗng**, đối soát sau khôi phục. Đây là phần lõi của AT-32.
- `templates/tarball-app/ops.mjs`: `migrate` / `install` lúc triển khai (vai migration, khoá advisory).
- `core.devtools.*` (S046-15 D1): đọc Tempo / Loki / Prometheus qua lõi — **không** có compose của bộ giám sát.
- **Chưa có**: Dockerfile / compose mẫu, script nâng cấp, sao lưu định kỳ, kiểm sau khôi phục, PITR, bộ giám sát.
- open-setup lo máy chủ, container, tên miền (`ops/vps/*`, `ops/preflight`), **không** có sao lưu hay giám sát ⇒ đích `templates/` của lõi theo kế hoạch PHASE-046 vẫn đúng (Q046-21 hỏi lại cho chắc).

## 3. Thiết kế đề xuất

**Một bộ chung ở lõi, app chỉ khai và cắm móc.** `templates/deploy-kit/` của open-silk (đóng gói kèm bản phát hành như các mẫu khác):

| Phần chung (lõi) | Tham số app khai (`bizcity.deploy.json`) | Móc của app |
|---|---|---|
| `sao-luu` / `khoi-phuc-thu` / `kiem-khoi-phuc` dựa trên `bizcity instance export / restore` (có manifest + đối soát số dòng) | tên dịch vụ db, tên CSDL, số bản giữ, thư mục | `verify`: lệnh chạy trên CSDL tạm sau khôi phục — open-ketoan: `selfcheck --lane diagnostics` (Nợ = Có, số dư ngày, chuỗi bằng chứng) |
| `cap-nhat`: sao lưu → kiểm → xem sắp đổi gì → lấy mã → dựng → `ops migrate` → khởi động → in lệnh lùi | nguồn mã, dịch vụ cần dựng lại, CSDL thêm (`SITE_MODE=multi`) | `truoc-nang-cap` / `sau-nang-cap` (seed, kiểm) |
| `cai-nhanh` cho máy thử (`.env` bí mật ngẫu nhiên, Docker Desktop) | biến `.env` bắt buộc | — |
| compose mẫu (db, migrate job, api, web) + Dockerfile mẫu | tên gói, cổng | bước kiểm lúc dựng |
| PITR (WAL + diễn tập đo RTO / RPO) | như sao lưu | `verify` như trên + "dấu trước / sau mốc" |
| Bộ giám sát: Prometheus, Alertmanager, Loki, Tempo, Grafana với bảng **chung** (API, PostgreSQL, nhật ký, sự kiện) | bật / tắt | bảng + luật cảnh báo riêng (open-ketoan: 04 sổ cái, 05 KPI, 09 toàn vẹn sổ) |

**Máy chủ thật không đổi đường dẫn.** `scripts/sao-luu.sh`, `cap-nhat.sh`, `cai-nhanh.sh`… của open-ketoan ở lại đúng chỗ, thành **vỏ gọi** bộ của lõi kèm tham số + móc kế toán (cron aaPanel và sổ tay vận hành không phải sửa).

**Định dạng sao lưu.** Bản mới = `instance export` (dump `-Fc` + `.manifest.json`); bản cũ `.sql.gz` vẫn khôi phục được bằng đường cũ trong thời gian chuyển (Q046-22).

## 4. Lát chuyển (mỗi lát: lõi phát hành trước, app nâng gói rồi mới đổi vỏ)

| Lát | Lõi (open-silk) | App (open-ketoan) | Bằng chứng trước khi sang lát sau |
|---|---|---|---|
| 3c-1 | `deploy-kit` sao lưu / khôi phục thử / kiểm khôi phục trên `instance export / restore` + móc `verify`; test trên `templates/tarball-app` với Postgres thật | — | test lõi đạt; đột biến bỏ đối soát ⇒ đỏ |
| 3c-2 | — | vỏ `sao-luu.sh`, `khoi-phuc-thu.sh`, `kiem-khoi-phuc.sh` gọi bộ lõi + móc diagnostics | diễn tập trên máy dev: sao lưu → khôi phục tạm → Nợ = Có đạt; bản `.sql.gz` cũ vẫn khôi phục được |
| 3c-3 | `cap-nhat` + `cai-nhanh` + compose / Dockerfile mẫu | vỏ `cap-nhat.sh` (cả `cap-nhat-cpanel.sh`) | chạy `cap-nhat --yes` trên máy thử từ commit cũ lên mới, lùi được |
| 3c-4 | PITR + bộ giám sát (bảng chung) | bảng / luật kế toán cắm vào | diễn tập PITR đạt RTO / RPO như trước; Grafana hiện đủ 9 bảng |

Máy chủ thật chỉ nhận vỏ mới khi chủ dự án duyệt từng lát (triển khai không bao giờ tự động).

## 5. Câu hỏi cần chủ dự án chốt

| Mã | Câu hỏi | Đề xuất |
|---|---|---|
| Q046-21 | Bộ chung đặt ở `templates/deploy-kit/` của open-silk, hay ở open-setup (đã lo máy chủ / container)? | open-silk `templates/` — đúng kế hoạch PHASE-046; mọi app trên lõi dùng được, kể cả app không qua open-setup |
| Q046-22 | Sao lưu đổi sang `instance export` (dump `-Fc` + manifest, khôi phục vào CSDL rỗng) hay giữ `pg_dump .sql.gz`? | đổi, giữ khôi phục bản `.sql.gz` cũ một thời gian (manifest cho đối soát số dòng + vân lược đồ, đúng AT-32) |
| Q046-23 | Bộ giám sát: lõi mang compose + bảng chung, app giữ bảng / luật kế toán? | có — 3 bảng kế toán (04, 05, 09) + luật hàng đợi ghi sổ ở app |
| Q046-24 | Làm lát 3c-1 ngay (chỉ lõi, không đụng máy chủ)? | có |

## 6. Rủi ro

- Máy chủ thật đang chạy `cap-nhat.sh` qua cron: đổi vỏ sai là nâng cấp hỏng ⇒ vỏ đổi sau cùng, sau diễn tập trên máy dev, và chỉ khi chủ dự án duyệt.
- `kiem-khoi-phuc.sh` chạy làn diagnostics trên máy vận hành: S046-6 (#1442) đã giữ cho làn này chạy được khi chưa cài gói dev; bộ lõi không được thêm phụ thuộc dev vào đường này.
- Hai định dạng sao lưu trong thời gian chuyển: sổ tay `docs/ops/SAO-LUU-KHOI-PHUC.md` phải ghi rõ bản nào khôi phục bằng lệnh nào.
