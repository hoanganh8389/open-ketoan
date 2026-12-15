# PHASE-046 — phân loại gói, selfcheck, scripts
<!-- [2026-12-06 10:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — bảng đo của agent chỉ đọc, lane R kiểm tận nơi phần ghi ở README §Đã kiểm -->

> Ký hiệu nhóm: N nghiệp vụ · L lõi đã có · C chung, chuyển lên open-silk · T trộn, tách đôi · G keo. `?` = chưa chắc, kiểm lại khi làm. [README](README.md)


Phạm vi 58 557 dòng: packages/* (kernel, ketoan-legacy, accounting-contracts, vn-rulepacks, ui-kit, cli, ledger-port) + tests/conformance + scripts + tools + docker. Ngoài phạm vi: docker-compose.yml 214 + package.json gốc 33 (G).

| Nhóm | Dòng |
|---|---|
| N | 33 293 (kernel 20 102) |
| L | 447 |
| C | 8 474 |
| T | 7 642 |
| G | 8 701 (baseline.json 6 038) |

L 447: kernel numbering.ts 29 ↔ platform core/documents.ts defaultNumberer; money.check 47 ↔ tools/kiem-tien.mjs SC-STD-5; diagnostics events 28 / evidence 113 ↔ system/diagnostics.ts EVENT_DEAD / EVIDENCE_CHAIN; scripts/thu-vien 230 ↔ core/libraries/engine.ts (lõi thiếu lintLibrary/stamp; selfcheck chạy node trần).
C 8 474: conformance/lib 1 381 + schema 106 + check chung (~2,7k: action, audit, errors, findings, data, docs, flow, module, release, security, ui); catalog-warn 40; zod-patch 18; ui-kit form-page/steps/section-layout/library-picker 656 → web-shell; cli library/evidence-seal/skills-install 783 → @bizcity/cli; saving-model, do-bang-chung-core, uoc-tinh-tiet-kiem → opensilk-benchmarks; bang-viec/nhan-viec/so-tiep-theo/ky-dau/tien-do-phase + tools/bang-viec-web 726 (? open-hub); moi-truong-dev 317; bộ triển khai cai-nhanh/cap-nhat/cap-nhat-cpanel/lay-log/kiem-giam-sat/sao-luu-goc/tao-ban-test/web-xoay-log 998 → templates/ lõi; kiem-nang-cap 83; doi-khoa-bi-mat 78; do-thi-phu-thuoc/gan-nhan-lop 220.
T 7 642: signature.routes 132; vn-rulepacks engine 884; cli/bin/bizcity.mjs 326; selfcheck.mjs 408; checks authz/contract/item/library/remedy 910; diagnostics install/ledger 457; fixtures 2 924; cham-pr* 1 021 (claim S040-30); ra-soat 144; sinh-ma-loi 85; sao-luu/khoi-phuc/PITR 351.
N lớn: kernel 20 102 (trừ numbering), db-types 2 010, accounting-contracts 1 978, vn-rulepacks 2 985, cli kế toán 1 507, check/diag kế toán 1 515, f22 730, scripts kế toán ~1 700.
G: ketoan-legacy index 168, pos-installation-auth 43, ledger-port 126, ui-kit mặt tiền 321, layers.mjs 242, baseline 6 038, migrations.lock 353, sổ quản trị app 557+111, docker 264.

5 bước: (1) bỏ L 447; (2) khung selfcheck lên lõi (packages/conformance), app giữ check N làm plugin; (3) @bizcity/cli ở lõi, app đăng ký lệnh kế toán; (4) bộ triển khai vào templates/ lõi, app thêm móc "Nợ = Có"; (5) công cụ quy trình → tools lõi / open-hub, bằng chứng → opensilk-benchmarks, ui-kit chung → web-shell.

Điểm chặn: máy chủ thật dùng cap-nhat.sh (cron aaPanel), cai-nhanh, sao-luu → để vỏ gọi ở đường cũ; Dockerfile dòng 44 chạy selfcheck + COPY cli/ui-kit/vn-rulepacks; CI conformance.yml/ci.yml/pre-push/bang-viec-pages; selfcheck chạy không npm install; claim S040-30, AN-DANH-CSDL, S020-25, UIF-CANON, VA-PHU-THUOC-0.3; đang phát hành 0.3.0; lõi cần bổ sung (khung check plugin, kiem-bao-mat sổ nợ, kiem-lien-ket neo #, bộ đánh giá rulepack trung tính, bin CLI, niêm phong ngoại tuyến, Steps/FormPage/LibraryPicker, diagnostics không cần API, lintLibrary/stamp); trùng scope @bizcity/* (cli, ui-kit, kernel, vn-rulepacks); công cụ lõi ma-tran-app/be-mat/api-surface quét @ketoan/contracts; lõi còn kiến thức kế toán (site-backup.ts kiểm ledger_entries, do-bat-bien --ho-so open-ketoan, kiem-luoc-do mặc định open-ketoan).
