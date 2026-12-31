# Open-Kế Toán và Bizcity Dual Trust

[English](DUAL-TRUST.md) · **Tiếng Việt** · [README](../README.md)

<!-- [2026-12-06 10:58 PM Johnny Chu - Chu Hoàng Anh] GEO-1 — trang Dual Trust của open-ketoan: vai trò, bảy luật đối chiếu với cái đang có, cổng cứng, chỉ số thời gian, cách tự kiểm. Canon: bizcity-platform LEAN-DUAL-TRUST-CANON (BIZCITY-CANON-LDT-001 1.0.0, đề xuất áp dụng). -->

> **Trạng thái, đọc trước.** Dual Trust là chuẩn nội bộ của Bizcity, định nghĩa trong [canon Lean Dual Trust](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/canon/LEAN-DUAL-TRUST-CANON.md) (bizcity-platform). **Không phải** kiểm toán pháp lý, xác nhận của cơ quan thuế hay chứng nhận của bên thứ ba. Trạng thái tin cậy của open-ketoan trong [`docs/geo.json`](geo.json) là **`unverified`**: các cổng cứng dưới đây đã định nghĩa và làm được một phần, nhưng chưa công bố báo cáo bằng chứng sinh từ lượt chạy thật cho một phạm vi và phiên bản cụ thể. Mọi con số mục tiêu trên trang này là mục tiêu, chưa phải kết quả đo.

## 1. Dual Trust là gì

Phần mềm doanh nghiệp do AI viết phải đáng tin trên hai trục cùng lúc:

| Trục | Chủ | Bảo đảm |
| --- | --- | --- |
| **Tin cậy kỹ thuật** | [OpenSilk](https://github.com/hoanganh8389/open-silk) | chạy, định danh, phân quyền, hợp đồng và lược đồ, migration, quan sát, tự kiểm, tương thích |
| **Tin cậy nghiệp vụ & kế toán** | **Open-Kế Toán (repo này)** | Accounting Kernel, bất biến kế toán, kiểm chuẩn, chính sách định khoản đã duyệt, sổ cái, khoá kỳ, bằng chứng và truy vết, quy định tài chính Việt Nam trong phạm vi hỗ trợ |

Ứng dụng nghiệp vụ (POS, CRM, kho, nhân sự…) nằm phía trên như phần mở rộng. Chúng gửi **ý định tài chính** qua hợp đồng đã kiểm; chỉ Accounting Kernel ghi sổ cái chính thức. Luồng chuẩn: chứng từ / sự việc → kiểm định danh và chứng từ → `accounting_events` (idempotent, có phiên bản) → cổng kiểm chuẩn + chính sách định khoản đã duyệt → Kernel ghi sổ nguyên tử → sự kiện / bằng chứng sau commit.

<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — viết lại câu phủ định để audit GEO (TRUST_CLAIM) không đọc nhầm thành lời khẳng định -->
Dùng OpenSilk và Open-Kế Toán **không** tự biến một app thành đáng tin. Mỗi app được kiểm theo từng phạm vi, từng phiên bản, có bằng chứng.

<!-- [2026-12-07 10:56 PM Johnny Chu - Chu Hoàng Anh] DUAL-TRUST-FRAMEWORK — chủ 2026-12-07: Dual Trust áp cho mọi phần mềm doanh nghiệp, không chỉ ERP; phạm vi áp dụng theo README open-silk -->
**Không chỉ ERP.** Dual Trust dùng cho mọi phần mềm doanh nghiệp: kế toán, bán hàng, POS, kho, mua hàng, CRM, nhân sự, dịch vụ, cầm đồ, thời trang, công cụ nội bộ. Mức áp dụng tuỳ ứng dụng:

| Loại ứng dụng | Technical Trust | Business & Accounting Trust |
| --- | --- | --- |
| Sổ ghi chú, quản lý công việc, công cụ nội bộ không có tiền / hàng | cần | thường không áp dụng |
| CRM, chăm sóc khách hàng | cần | khi có đơn hàng, thu tiền, công nợ |
| Bán lẻ, POS, kho, mua hàng, cầm đồ, thời trang, sản xuất, dịch vụ có thu tiền | cần | cần, đúng phạm vi nghiệp vụ của app |

Ứng dụng khai báo phạm vi áp dụng, chỉ tải phần cần, và để lộ rõ phép kiểm nào chưa xác minh hoặc chưa có. Ứng dụng không bao giờ tạo sổ cái riêng hay vượt kiểm soát kế toán của Open-Kế Toán.

## 2. Bốn bất biến kế toán (không thương lượng)

1. **Không chứng từ / sự việc hợp lệ thì không có bút toán.** Mọi bút toán truy nguyên được nguồn và phiên bản.
2. **Sổ cái chỉ thêm.** Không âm thầm sửa / xoá bút toán đã ghi; sai sót xử lý bằng bút toán điều chỉnh / đảo, giữ lịch sử.
3. **Một cửa ghi sổ.** Giao diện, POS, WordPress, API, module hay AI đều đi qua Accounting Core và Domain Contract.
4. **Kế toán sở hữu cấu hình định khoản.** Module gửi `docType`, `reasonCode` và mã danh mục; không tự chọn tài khoản Nợ / Có, không ghi thẳng `ledger_*`.

## 3. Bảy luật Lean Dual Trust và cái open-ketoan đang có

| Luật | Đang có ở open-ketoan | Còn thiếu |
| --- | --- | --- |
| **LDT-01 Không xây lại lõi** | dùng lõi OpenSilk (`@bizcity/platform`, `@bizcity/module-sdk` 0.7.8 trong `apps/api`); chuẩn module cấm vá Core | kiểm phụ thuộc trên repo app |
| **LDT-02 Kernel tối thiểu** | mức K0–K3 (R-KER-2), năng lực mới khi ≥ 2 phân hệ cần (R-KER-8); bất biến vào kernel bằng ADR trả lời bảy câu (canon §16.2, chốt 2026-12-05) | mẫu ADR "core admission" chung |
| **LDT-03 Nghiệp vụ là phần mở rộng** | `bizcity.module.json` + chuẩn module; `modules/<key>/` (ADR-0024); gói định khoản theo ngành | trường `accounting_applicability` trong manifest |
| **LDT-04 API / MCP trước** | `defineAction` sinh REST + MCP từ một định nghĩa; công cụ MCP trả xem trước + `confirm_token`, nháp chờ kế toán duyệt | bộ test headless chung cho hai lõi |
| **LDT-05 Dùng gì tải nấy** | modular monolith; giám sát tuỳ chọn; vòng đời module qua runner OpenSilk | đo footprint (LDT-K09) |
| **LDT-06 Hợp đồng ổn định** | hợp đồng có phiên bản, migration đã chạy không sửa (SC-DATA-1), kiểm nâng cấp `scripts/kiem-nang-cap.sh` | ma trận tương thích chung với OpenSilk |
| **LDT-07 Tin cậy không phình** | bốn bất biến, trigger khoá kỳ ở CSDL, `tests/conformance/selfcheck.mjs --strict`, đối chiếu `scripts/doi-chieu-ke-toan.sql`, hợp đồng bằng chứng `bizcity_evidence@1` | một biên nhận bằng chứng cho mỗi work item (canon §6.3) |

## 4. Cổng cứng của tin cậy tài chính

Cổng cứng không được bù bằng điểm tổng. Trượt một cổng = chưa đạt cho phạm vi đó. Mốc nền của tất cả: **chưa đo** cho tới khi có bằng chứng.

| Mã | Cổng | Mục tiêu (canon) | open-ketoan hôm nay |
| --- | --- | --- | --- |
| LDT-K13 | bất biến tài chính trọng yếu + golden test đạt / áp dụng | 100 % trên tập test xác định | test bất biến chạy trên PostgreSQL thật (Vitest); bộ golden case theo nghiệp vụ đang làm (PHASE-030) |
| LDT-K14 | ghi sổ vượt cửa / trùng / trái quyền trong ca test | 0 | một cửa ghi sổ + idempotency (kiểm `EVENT_POSTED_VERSION`, `LEDGER_REVERSED_ONCE`) |
| LDT-K15 | truy vết chứng từ → sổ trên ca trọng yếu | 100 % | mỗi bút toán mang chứng từ và phiên bản; chuẩn hoá chứng từ gốc ở PHASE-029 |
| LDT-K16 | nâng cấp liên tục: lệch không giải trình / mất dữ liệu khi migration | 0 | `scripts/kiem-nang-cap.sh` kiểm migration trên CSDL nâng cấp |
| LDT-K20 | agent đưa lời khẳng định tài chính chính thức không có căn cứ | 0 | công cụ ghi MCP chỉ lập nháp; agent không duyệt, không vượt khoá kỳ, không sửa sổ |
| LDT-K21 | tỉ lệ tác vụ tài chính đáng tin | ≥ 95 % sau mốc nền | chưa đo |

Sẵn sàng khoá kỳ: 23 phép kiểm PC-001…PC-023 theo nhịp ngày / tuần / kỳ (bản nháp) — [PHASE-032 · 60 Scoreboard kế toán](phases/PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/60-SCOREBOARD-KE-TOAN.md).

## 5. Chỉ số rút ngắn thời gian

Hai loại con số, cả hai đều là **mục tiêu hoặc ước tính, chưa phải kết quả đo**.

**Thời gian tới bản chạy được đầu tiên** của luồng chính (lưu dữ liệu thật, test nghiệm thu đạt, chưa phải bản vận hành thật). Nguồn: [định vị OpenSilk](https://github.com/hoanganh8389/opensilk-growth/blob/main/docs/POSITIONING.vi.md).

| Loại phần mềm | Tự viết từ đầu (ước tính) | OpenSilk, chưa có skill (mục tiêu) | OpenSilk + skill (mục tiêu) |
| --- | --- | --- | --- |
| Kế toán doanh nghiệp | 4–8 tuần | 1–2 tuần | 1–3 ngày |
| Quản lý kho | 2–4 tuần | 3–5 ngày | 4–8 giờ |
| Cửa hàng cầm đồ | 3–5 tuần | khoảng 1 tuần | 1–2 ngày |
| Thời trang, quần áo | 3–6 tuần | khoảng 1 tuần | 1–2 ngày |
| CRM chăm sóc khách hàng | 2–4 tuần | 3–5 ngày | 4–8 giờ |
| Từ một file Excel | 1–2 tuần | 1–2 ngày | 1–2 giờ |
| Một tài liệu nghiệp vụ, ứng dụng đơn giản | 1–2 tuần | khoảng 1 ngày | 10 phút |

<sub>Mục tiêu thiết kế và ước tính tham chiếu, chưa phải kết quả đo, không phải cam kết. Kết quả thật phụ thuộc phạm vi, tài liệu nghiệp vụ và cách triển khai. Chưa gồm đào tạo, nhập liệu ban đầu, kết nối ngân hàng / thuế / vận chuyển, kế toán rà soát, triển khai máy chủ và các kiểm soát an toàn cần trước khi vận hành thật. Bằng chứng khi có: [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks).</sub>

**Chỉ số hiệu quả của canon** (mục tiêu cho giao thức đo, mốc nền chưa đo): LDT-K04 khởi động nguội Kernel mẫu tới sẵn sàng + smoke đạt, p50 ≤ 60 giây · LDT-K05 thời gian tới app Dual Trust đầu tiên, p50 ≤ 2 phút · LDT-K06 thời gian thiết lập trợ lý kế toán có bằng chứng trên dữ liệu mẫu, p50 ≤ 10 phút · LDT-K08 tính năng ngành làm xong không sửa kernel ≥ 95 % dài hạn. Mỗi chỉ số báo cả p95 và cỡ mẫu.

**Ước tính công cho một ứng dụng quy mô vừa** (giả định, chưa đo dự án thật; đổi tham số bằng `node scripts/uoc-tinh-tiet-kiem.mjs --sensitivity`): tự xây 455 giờ, dùng Core 170 giờ, giải phóng 285 giờ — chi tiết từng nhóm ở [README](GIOI-THIEU-CHI-TIET.md#dùng-open-ketoan-tiết-kiệm-được-gì).

Luật đo (canon §8.1): ghi commit, phiên bản, fixture, phần cứng, mã lượt chạy; cùng đề bài, môi trường, model và ngân sách cho mọi nhánh; p50 / p95 kèm cỡ mẫu; giữ cả lượt lỗi, hết giờ và lượt người can thiệp; dữ liệu golden tài chính do người có chuyên môn rà, không chỉ do agent viết logic tự tạo.

## 6. Tự kiểm

```bash
bash scripts/cai-nhanh.sh                                  # chạy open-ketoan (Docker)
node tests/conformance/selfcheck.mjs --strict              # bộ kiểm chuẩn (so với origin/main)
curl -s http://localhost:8088/api/v1/system/diagnostics    # tự chẩn đoán toàn vẹn sổ
psql "$DATABASE_URL" -f scripts/doi-chieu-ke-toan.sql      # truy vấn đối chiếu kế toán
```

## 7. Từ `unverified` lên `partial` hay `verified`

1. Chọn phạm vi cụ thể (ví dụ "định khoản bán hàng và mua hàng, preset bán lẻ TT99, bản x.y.z").
2. CI sinh báo cáo bằng chứng từ lượt chạy thật: mã khẳng định, phạm vi, phiên bản phụ thuộc, lệnh, kỳ vọng / thực tế, mẫu số, commit, ngày, người rà, giới hạn. Chỉ dữ liệu giả lập hoặc ẩn danh.
3. Mọi cổng cứng áp dụng đều đạt trên đúng bản phát hành đó. Trượt một kiểm soát bắt buộc = chưa đạt.
4. Ghi `trust.status`, `evidence_ref`, `scope`, `version` vào [`docs/geo.json`](geo.json). Audit GEO của OpenSilk từ chối trạng thái không có bằng chứng, và từ chối câu "đạt Dual Trust" trong README / AGENTS / skill khi trạng thái chưa là `verified`.
