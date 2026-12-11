# PHASE-045 — UAR-05B: open-ketoan chạy trên Universal App Runner của Open Silk
<!-- [2026-12-05 07:59 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — W0: mở phase từ đặc tả UAR-05B của chủ dự án (05/12); lane R nhận (chủ giao 05/12) -->
> © 2026 Johnny Chu (Chu Hoàng Anh) / BizCity — kiến trúc Bizcity Core Framework.
> **Việc lộ trình:** — (mở rộng PHASE-010 tách gói Kernel)
> **Phân hệ:** he-thong · tong-hop
> **Checklist công bố:** —
> **Trạng thái:** 🟡 **W0 (05/12)** — đặc tả vào `main`, giữ chỗ B0. B1a (zod 4, lõi 0.8) đã xong trên `dev`. B3–B6 chờ R2 beta của lõi và UAR-05A (open-cake).
> **Nghiệm thu:** cổng NT-UAR-1…5 của chủ dự án (2026-12-06) — 100% runtime mặc định qua UAR; manifest + lockfile, bỏ runtime cũ; đối soát kế toán 0 sai lệch; nâng OpenSilk không sửa mã nghiệp vụ; artifact Open-Kế Toán độc lập. Chi tiết + hiện trạng: [40 › Cổng nghiệm thu](40-MASTER-CHECKLIST.md#cổng-nghiệm-thu-của-chủ-dự-án--tách-uar-thành-công-nt-uar) <!-- [2026-12-06 10:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — cổng nghiệm thu của chủ dự án -->
> **Mức Kernel:** B0–B1 K0 (tài liệu, số đo, nâng gói). B3 K1 (entrypoint thử song song). B4–B6 K2 (đối soát sổ, diễn tập, chuyển mặc định). **Không migration mới, không đổi sổ cái.**
> **Nền:** [00 Đặc tả](00-DAC-TA.md) · open-silk [`docs/uar/`](https://github.com/hoanganh8389/open-silk/tree/main/docs/uar) (ADR-0012, 20-HOP-DONG, 30-TUONG-THICH, 40-KE-HOACH, 50-NGHIEM-THU)
> **Phụ thuộc:** open-silk UAR-01…04 + R2 beta (lane R) · open-cake UAR-05A · PHASE-010 (gói Kernel) · LOI-0.8 (CLAIMS)
> **Người làm chính:** lane R open-silk (Johnny Chu - Chu Hoàng Anh) · fixture và đối soát kế toán → @Thuy2k (Nguyễn Văn Thủy), chủ dự án phân công chính thức · kiểm độc lập → lane I

| Tệp | Một câu |
|---|---|
| [00-DAC-TA](00-DAC-TA.md) | đặc tả UAR-05B của chủ dự án (05/12), nguyên văn, cộng khung "đối chiếu 05/12 tối" ghi chỗ đã lệch |
| [B3-UAR-ENTRY](B3-UAR-ENTRY.md) | B3 hai bước B3a / B3b, bằng chứng B3a, hai chỗ vướng khi chạy thử createServer (V1 health, V2 core.module.*) |
| [B6-GOI-PHAT-HANH](B6-GOI-PHAT-HANH.md) | S045-18 (NT-UAR-5): gói phát hành độc lập — bộ cài không mã nguồn, ảnh Docker, manifest, SBOM, `SHA256SUMS`; cài / nâng cấp từ gói <!-- [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 thiết kế --> |
| [40-MASTER-CHECKLIST](40-MASTER-CHECKLIST.md) | việc `S045-*` gắn B0…B6, cổng G0…G6, câu hỏi Q045-*, nhật ký |
| [50-CHIA-LANE](50-CHIA-LANE.md) | chia lane khi open-ketoan tách trước open-cake (Q045-8), việc nào ai nhận, phụ thuộc |
| [MIGRATION-SOURCE-MAP](MIGRATION-SOURCE-MAP.md) | nguồn migration (app / core / mod), móc cũ, rủi ro đổi nhãn platform → core (S045-8) |
| [S045-12-BAO-TRI-SO-DU-DAU-KY](S045-12-BAO-TRI-SO-DU-DAU-KY.md) | thiết kế đề xuất: đưa sửa số dư đầu kỳ khỏi lúc khởi động thành lệnh bảo trì có dry-run / duyệt / audit (S045-12, chờ chốt) |
| [60-PHAN-TICH-NANG-LUC-LOI-CHUA-DUNG](60-PHAN-TICH-NANG-LUC-LOI-CHUA-DUNG.md) | <!-- [2026-12-07 11:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — phân tích năng lực lõi chưa dùng --> phân tích: lõi có gì mà app chưa dùng (23 migration lõi nhận 5, hoãn 18); so đăng nhập / người dùng từng điểm; UIF và danh mục; thứ tự đề xuất, 5 câu hỏi chờ chốt |
| [65-CHI-DAO-DUONG-GANG-LEAN-KPI](65-CHI-DAO-DUONG-GANG-LEAN-KPI.md) | <!-- [2026-12-10 12:38 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chỉ đạo 10/12 (tệp 65) và phân tích (tệp 70) --> chỉ đạo của chủ dự án 10/12 (nguyên văn): giữ đường găng UAR, app mỏng bằng chuyển giao thật, KPI LOC và runtime, Document / UIF / Item Serial về lõi |
| [66-DAC-TA-CHUYEN-GIAO-DOCUMENT-UIF-v1.1](66-DAC-TA-CHUYEN-GIAO-DOCUMENT-UIF-v1.1.md) | <!-- [2026-12-10 08:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — tệp 66 + §10 tệp 70 --> đặc tả chuyển giao Document × UIF về lõi, bản 1.1 (nguyên văn, chủ dự án gửi 10/12) |
| [70-PHAN-TICH-CHI-DAO-045-046](70-PHAN-TICH-CHI-DAO-045-046.md) | phân tích chỉ đạo 10/12: trạng thái đã kiểm, phương án ba luồng có khoá, checklist hành động, roadmap M0…M7, câu hỏi Q-70-1…9; §10 bổ sung 10/12 sáng: KPI "đạt 80%" (≤ 88 089 dòng), `item_serials` nên ở lõi hay open-ketoan |
| [72-DOI-CHIEU-SO-NO-UIF](72-DOI-CHIEU-SO-NO-UIF.md) | <!-- [2026-12-10 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-25: đối chiếu sổ nợ UIF (tệp 72) --> S045-25: đối chiếu sổ nợ UIF (8 / 18 / 9), kết quả cổng UIF trên `dev`, chín chỗ AC-3 từng dòng, việc U1…U6 |

## Đề bài (chủ dự án, 2026-12-05)

open-ketoan chạy bằng `@bizcity/server` phát hành độc lập, không còn bootstrap nền riêng. Accounting Kernel vẫn là nơi duy nhất ghi sổ cái. Không viết lại app, không đổi DB, không mở rộng nghiệp vụ. Bắt đầu ngay phần làm được độc lập (B0). Không đổi runtime mặc định trước khi qua cổng G0…G5.

## Đối chiếu ngày 05/12 (tối, trước khi mở phase)

| Đặc tả ghi | Thực tế | Hệ quả |
|---|---|---|
| B1a: nâng lõi 0.8, zod 4, kysely 0.28 | ✅ đã merge vào `dev`: #915 (lõi 0.8.0-beta.2, zod 4.6.7, kysely 0.28.20), #922 `@ketoan/ledger-port` (đợt B bước 1). `main` vẫn ở 0.7.8 / zod 3 | B0 đo nền trên `dev`, không đo trên `main` |
| Snapshot ở `main` `ea7daad2` | `dev` `db6b5218` đi trước 0.8 | ghi cả hai SHA vào `baseline.json` |
| B2 (UAR-01…03) | lane R đang giữ 5 dòng trong CLAIMS open-silk; `@bizcity/server` 0.8.0-beta.3, chưa phát hành chính thức | B3 chỉ làm bản thử, không RC |
| UAR-05A (open-cake) | chưa có PR | chặn RC / cutover của 05B (critical path) |
| `tools/ma-tran-app.mjs` | nằm ở open-silk, chạy trỏ sang open-ketoan | không chép công cụ sang đây |
| LANES open-silk 05/12 ghi "open-ketoan chưa có `bizcity.app.json`" | `main` đã có (`bizcity_app@1`); chưa có khối `runner` và lockfile | sửa dòng đó ở open-silk (PR riêng, lane R) |

## Bước thắng nhỏ

1. **W0** (PR này): đặc tả + checklist vào `main`, giữ chỗ B0.
2. **B0**: đo nền và kiểm kê ranh giới trên `dev` (chỉ tài liệu + số đo, không đổi mã).
3. **B1 còn lại**: đợt B bước 2, đổi tên gói `@bizcity/*` cục bộ, bản đồ nguồn migration.
4. B3 → B6 khi lõi qua R2 và UAR-05A xong.
