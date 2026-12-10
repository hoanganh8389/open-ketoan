# Lean Code — đo độ phức tạp, trùng lặp, vòng phụ thuộc (pilot, chế độ chỉ báo)

<!-- [2026-12-10 10:07 PM Johnny Chu - Chu Hoàng Anh] LCQ-04 — pilot Lean Code bước 1 ở open-ketoan (bizcity-platform PHASE-005, ADR-0002; giữ chỗ CLAIMS #1321): chính sách + công cụ ghim + sổ nợ ban đầu quét trên dev. Chỉ báo, chưa gắn hook / CI. -->

Thư mục này giữ **công cụ phân tích chỉ dùng ở dev / CI** (bizcity-platform [ADR-0002](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/adr/ADR-0002-cong-cu-phan-tich-ma-chi-dev-ci.md)) và **sổ nợ** của repo theo chuẩn [`bizcity_code_quality@1`](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-CODE-QUALITY-v1.md). Không thuộc workspace npm, không vào gói phát hành, không đổi `package.json` / `package-lock.json` gốc.

| Tệp | Là gì |
|---|---|
| [`../../bizcity.code-quality.json`](../../bizcity.code-quality.json) | Chính sách: phạm vi quét, ngưỡng, công cụ. Đổi ngưỡng / phạm vi = đổi băm chính sách → bộ kiểm báo `BLOCKED` cho tới khi sổ nợ lập lại có duyệt (R-STD-LCQ-4). |
| `package.json`, `package-lock.json` | ESLint 9.39.5 + typescript-eslint 8.75.0 + eslint-plugin-sonarjs 3.0.7 (LGPL-3.0-only, chỉ dev) + jscpd 4.3.0 + dependency-cruiser 16.10.4, ghim đúng phiên bản. |
| [`no.json`](no.json) | Sổ nợ: mỗi phát hiện có dấu vân (không theo số dòng), luật, tệp, số đo, đoạn neo. Chỉ được **thu nhỏ**. |

## Dùng

Cần bản sao `bizcity-platform` đặt cạnh repo này (`../bizcity-platform`).

```bash
npm ci --prefix tools/lean-code                       # cài công cụ (một lần)
node ../bizcity-platform/tools/code-quality-check.mjs scan  --repo . --out tools/lean-code/bao-cao.json      # quét đủ: 6–9 phút
node ../bizcity-platform/tools/code-quality-check.mjs check --repo . --report tools/lean-code/bao-cao.json  # so với sổ nợ
```

- **ĐẠT** = không có nợ mới, không nợ nào tăng. Nợ dời tệp / đổi tên đi theo, không tính là đã trả.
- **KHÔNG ĐẠT** = có nợ mới hoặc nợ tăng: sửa hàm đó cho gọn lại. **Không** sửa `no.json` để qua.
- **BLOCKED** = công cụ hỏng, quét thiếu, hoặc chính sách / phạm vi đổi mà sổ nợ chưa lập lại. Không coi là đạt.
- Trả được nợ: `… debt --repo . --report tools/lean-code/bao-cao.json --shrink` rồi commit `no.json` (chỉ xoá mục, không thêm).

`bao-cao.json` là báo cáo tạm, đã có trong `.gitignore` của thư mục này.

## Ở hook trước khi đẩy (chỉ báo)

<!-- [2026-12-10 10:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — LCQ-04 bước 2 (giữ chỗ #1330): chủ chốt 2026-12-10 chế độ chỉ báo -->

`node scripts/moi-truong-dev.mjs --truoc-khi-day` (hook `.githooks/pre-push`) chạy `check --changed origin/dev` (đẩy vào `dev`) hoặc `origin/main`: chỉ ESLint trên tệp đổi, vài giây. Dòng **Lean Code (chỉ báo, không chặn)**:

- `✔` không có nợ mới ở tệp đổi.
- `!` có nợ mới / nợ tăng — liệt kê từng mục; đẩy vẫn được, nhưng nên sửa cho gọn trước khi mở PR.
- `·` BỎ QUA (không phải đạt): thiếu `../bizcity-platform` bản mới, chưa cài công cụ, hoặc bộ so báo chặn / chưa đo — dòng in kèm cách sửa.

Chưa cài công cụ: `node scripts/moi-truong-dev.mjs --sua` (mục E9 chạy `npm ci --prefix tools/lean-code`). Chuyển sang chặn cần chữ chốt riêng (RULE-QUALITY-GATE). Trùng lặp xuyên tệp và vòng phụ thuộc chỉ thấy ở quét đủ.

## Chưa làm (bizcity-platform PHASE-005)

- Quét đủ ở CI / theo lịch (GitHub Actions của repo đang bị khoá thanh toán).
- Ghi mỗi lượt quét vào sổ bằng chứng `bizcity_verification_run@1` (LCQ-05).
