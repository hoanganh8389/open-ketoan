# PHASE-045 · 50 — Chia lane: open-ketoan tách trước
<!-- [2026-12-06 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chia lane theo đường găng khi open-ketoan chạy trên Runner trước open-cake (G2 sửa, Q045-8) -->

> **Chủ dự án đã đồng ý Q045-8 (2026-12-06).** Việc ở đây là đề xuất chia lane; Bảng này chỉ chia việc; nhận việc vẫn bằng dòng ở [CLAIMS.md](../CLAIMS.md) (R-FLOW). Nguồn đường găng: open-silk `docs/uar/40-KE-HOACH-PHASE-LANE.md` §2, đối chiếu [40-MASTER-CHECKLIST](40-MASTER-CHECKLIST.md) và [B3-UAR-ENTRY](B3-UAR-ENTRY.md).

## 1. Vì sao đổi thứ tự

Kế hoạch gốc đặt G2 = "lõi R2 beta **và** UAR-05A (open-cake) parity", nên 05B chờ open-cake. Chủ dự án muốn open-ketoan tách trước (2026-12-06). UAR-05A không còn nằm trên đường găng của open-ketoan; nó chạy tiếp ở repo open-cake khi có người nhận, không chặn G2.

Rủi ro đã biết: open-ketoan là consumer nặng nhất (sổ cái, ≈449 tệp test) nên lỗi của Runner sẽ lộ ở đây trước. Giảm bằng: B3 là bản thử song song, runtime cũ vẫn mặc định; B4, B5 đối soát trên bản sao DB; G4, G5 giữ nguyên.

## 2. Lane và việc

| Lane | Việc | Mã | Trạng thái | Phụ thuộc |
|---|---|---|---|---|
| **R** (open-silk + open-ketoan) | B3a merge → B3b (`@bizcity/server` beta.3, `main-uar.ts`, khối `runner`, `bizcity.lock.json`) | S045-11 | B3a xong mã; B3b chưa giữ chỗ | tag lõi `beta.3` mang `@bizcity/server`; dòng đợt B bước 2 trả `package-lock.json` |
| **R** | Phát hành lõi R2 beta (chỉ lane R được phát hành) | S045-9 | ⛔ open-silk | AT-08…25; V1 / V2 đã sửa ở open-silk #364 |
| **R** | Đổi tên gói `@bizcity/*` → `@ketoan/*` | S045-7 | ☐ | NT-BH / MH22 nhả tệp |
| **Thủy** (@Thuy2k, Q045-2) | Fixture + `accounting-baseline.json` (số dư theo tenant / book / tài khoản, kỳ khoá, tồn / giá vốn, outbox, digest) | S045-4 | 🟡 bề mặt API xong, số dư chờ | CSDL test sạch; không chặn bởi lane khác |
| **Đóng góp bất kỳ** (docs) | `MIGRATION-SOURCE-MAP.md`: nguồn, checksum, `runLast` / `coveredBy`, ánh xạ `platform` → `core` | S045-8 | ✅ 2026-12-06 [bản tài liệu](MIGRATION-SOURCE-MAP.md); còn 6 phép kiểm trên CSDL test | không |
| **R + Nhóm Lõi** | `suaSoDuDauKyCu` lúc boot → thao tác bảo trì có dry-run / duyệt / audit | S045-12 | ☐ | PR tài liệu chốt thiết kế trước (chạm sổ, K1+) |
| **I** (kiểm độc lập) | B4: đối soát P01–P12 runtime cũ ↔ UAR, tiêm lỗi (AT-27) | S045-13 | ☐ | B3b, fixture S045-4 |
| **I** | B5: diễn tập cài mới / nâng cấp / khôi phục trên bản sao DB (AT-28; chỉ phần B5 cần của AT-20) | S045-14 | ⛔ | Q045-4 (bản sao đã che dữ liệu), B4 |
| **Chủ dự án** | Duyệt canary / chuyển mặc định | S045-15 | ⛔ | G5 |

## 3. Ngoài đường găng của open-ketoan

UAR-05A open-cake và AT-26; AT-29…35 (Item Master, ba phiên bản, SBOM, CLI) là việc R4 sau khi open-ketoan chuyển xong; registry và cô lập tenant của lane T (AT-08, 09, 16) hữu ích nhưng không chặn.

## 4. Thứ tự gợi ý

1. Ngay: S045-4 (Thủy) và S045-8 chạy song song, không tranh tệp.
2. Lane R: merge B3a → chờ tag lõi → B3b.
3. Sau B3b và fixture: lane I vào B4; lane R mở thiết kế S045-12.
4. B5 khi Q045-4 có bản sao đã che dữ liệu.
