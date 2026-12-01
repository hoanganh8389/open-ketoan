# PHASE-043 · 40 — Checklist
<!-- [2026-12-01 07:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-043 — việc con S043-* của đổi nguồn -->

Ký hiệu: ☐ chưa · 🟡 đang · ✅ xong · ⛔ chờ người ngoài nhóm.

| ID | Việc | Bước | Code? | Trạng thái |
|---|---|---|---|---|
| S043-1 | README (chốt D043-1…4), checklist, dòng giữ chỗ | — | không | 🟡 PR này |
| S043-2 | Bắt trôi tới commit đổi nguồn; phần trôi vào open-silk `release/0.7.x` (bản vá 0.7.5 nếu cần) | 1 | có (open-silk) | ☐ |
| S043-3 | Codemod đổi nguồn + E-1…E-7 + R-1; bỏ ba gói nền; dọn `package-lock.json`; build + typecheck | 2 | có | ☐ |
| S043-4 | `npm test` trên lõi (so số với nền riêng), `selfcheck --strict`, diễn tập CSDL dev | 3 | có | ☐ |
| S043-5 | Diễn tập bản sao CSDL thật; biên bản | 3 | không | ⛔ cần chủ dự án cấp bản sao ẩn danh |
| S043-6 | Merge PR đổi nguồn — **sau tag `v0.2.0`**, bắt trôi lại ngay trước | — | — | ☐ |
| S043-7 | Dọn 53 tệp + 21 tài liệu trỏ nền riêng (giữ chỗ riêng) | 4 | có | ☐ |
