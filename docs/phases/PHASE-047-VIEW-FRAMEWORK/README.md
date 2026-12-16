# PHASE-047 — View Framework: một bộ giao diện chuẩn cho mọi phân hệ
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — W0: mở phase View Framework; P0 kiểm toán nguồn, đối chiếu chuẩn v0.9, bảng điểm gốc, VFER, ma trận Mua / Bán (đóng góp) -->

> **Việc lộ trình:** — (dòng ở [phases/README](../README.md)) <!-- [2026-12-15 02:01 PM Võ Hoàng] PHASE-047 — S047-10: đã có dòng ở phases/README (đóng góp) -->
> **Checklist công bố:** —
> **Phân hệ:** he-thong (giao diện) · mua-hang (mẫu) · ban-hang (tuân thủ đầu tiên)
> **Phase:** 7 phase P0–P6 theo v0.9 §16 ([30 §3](30-BANG-DIEM.md)). <!-- [2026-12-14 05:43 PM Võ Hoàng] PHASE-047 — thống nhất 7 phase theo v0.9 §16 (người dùng chốt 14/12) (đóng góp) -->
>
> **Trạng thái:** 🟡 P0 xong; P1, P2, P4, P5, P6 đang làm (bảng ở [30 §3](30-BANG-DIEM.md)). Bảng điểm gốc **27 / 100 — Critical** ([30](30-BANG-DIEM.md)).
> **Nền:** open-ketoan `origin/main` `9b20a897` · `@bizcity/web-shell` ghim **0.8.0** (gói gốc `package.json`) · open-silk `origin/main` (web-shell 0.8.1)
> **Phụ thuộc:** [PHASE-046 S046-9](../PHASE-046-APP-MONG/DOT-3E.md) lượt 9b…9g (web đổi nguồn cung sang `@bizcity/web-shell`) · kế hoạch lõi [CHUAN-HOA-GIAO-DIEN-OPEN-KETOAN](https://github.com/hoanganh8389/open-silk/blob/main/docs/ui/CHUAN-HOA-GIAO-DIEN-OPEN-KETOAN.md) (Q-UI-1…5 đã chốt 2026-12-08)
> **Người làm:** Võ Hoàng (đóng góp) · duyệt kiến trúc: chủ dự án
> **Quyền quyết (D047-1, 14/12):** Võ Hoàng được giao toàn quyền phạm vi View Framework — tự quyết thiết kế và thực thi trong phạm vi giao diện (chuẩn, component, màn, công cụ đo, phép kiểm giao diện, VFER). Quyền này không vượt: dòng giữ chỗ của người khác (R-FLOW-3), Core Admission của open-silk, bốn câu không thương lượng, quyết định ngoài giao diện. <!-- [2026-12-14 11:47 AM Võ Hoàng] PHASE-047 — D047-1 quyền quyết (đóng góp) -->

> **Phạm vi giao bổ sung (bàn giao v2, 14–15/12):** theo tài liệu bàn giao, chủ dự án giao Võ Hoàng thêm trách nhiệm đầu cuối về nợ kỹ thuật, Lean Code và tối ưu hiệu năng của View Framework / Web Shell, ở cả lõi (`open-silk/packages/web-shell`) lẫn app (`apps/web`, `@ketoan/ui-kit`, adapter, màn thuộc PHASE-047); cùng i18n, phát hành lõi và nâng lõi. Không gồm Accounting Kernel, CSDL, hạ tầng bảo mật, phần người khác đang giữ. Ghi ở đây để làm căn cứ giữ chỗ; **chờ chủ dự án xác nhận trên `main`** (dấu của chủ dự án), trước đó các quyết định ngoài D047-1 vẫn hỏi chủ dự án. <!-- [2026-12-15 01:25 AM Võ Hoàng] PHASE-047 — W0: ghi phạm vi giao bổ sung theo bàn giao v2, chờ chủ dự án xác nhận (đóng góp) -->

> **Hợp nhất lõi (2026-12-15):** <!-- [2026-12-15 02:56 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chủ duyệt open-silk PHASE-008 (Q008-1…7), gộp SUC-01…09 vào PHASE-047 thành S047-44…53, giao Võ Hoàng làm tiếp --> chủ dự án duyệt open-silk [PHASE-008 Silk UI Consolidation](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-008-SILK-UI-CONSOLIDATION/README.md) và gộp vào phase này: mỗi năng lực giao diện chung chỉ một bản ở `@bizcity/web-shell`, app còn adapter. Việc S047-44…53 ([40](40-MASTER-CHECKLIST.md)) chạy kế hoạch đó, gồm S046-9b…9g; kiểm kê và số gốc ở [10](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-008-SILK-UI-CONSOLIDATION/10-CAPABILITY-MAP.md), [20](https://github.com/hoanganh8389/open-silk/blob/main/docs/phases/PHASE-008-SILK-UI-CONSOLIDATION/20-BASELINE.md). Tiến độ đánh dấu ở 40, kế hoạch gốc giữ ở open-silk.

| Tệp | Một câu |
|---|---|
| [00-CHUAN-VIEW-FRAMEWORK-v0.9](00-CHUAN-VIEW-FRAMEWORK-v0.9.md) | bản định hướng v0.9 (Draft for Architecture Review, 14/12/2026) — đầu vào, **chưa phải luật** |
| [10-KIEM-TOAN-NGUON](10-KIEM-TOAN-NGUON.md) | P0: danh mục component, hợp đồng, bản trùng, ranh giới module, test — đo thật, có tệp:dòng |
| [20-DOI-CHIEU-v0.9](20-DOI-CHIEU-v0.9.md) | 61 component + 14 hợp đồng của v0.9 → đang có ở lõi / app / thiếu → quyết định |
| [30-BANG-DIEM](30-BANG-DIEM.md) | bảng điểm có bằng chứng, chỉ số dùng chung, lệnh đo lại |
| [40-MASTER-CHECKLIST](40-MASTER-CHECKLIST.md) | việc `S047-*`, câu hỏi `Q047-*`, nhật ký |
| [50-VFER](50-VFER.md) | quy trình đề xuất năng lực View Framework (gắn Core Admission của lõi), sổ VFER, sổ component |
| [60-TUAN-THU-MUA-BAN](60-TUAN-THU-MUA-BAN.md) | ma trận Mua hàng (mẫu) và Bán hàng (tuân thủ 100%) — số gốc |
| [70-SC-UI-4](70-SC-UI-4.md) | chữ chốt phép kiểm chặn SC-UI-4 (R-VF-1…3): màn mới không tự dựng hộp thoại, không `<table>` thô |
| [80-BO-KHUNG-CHUNG](80-BO-KHUNG-CHUNG.md) | **tra trước khi viết màn**: cần gì → dùng gì (app · module · đích lõi), một cửa `@/components/khung` |
| [90-NHIN-LAI](90-NHIN-LAI.md) | nhìn lại sau P0: điều sai so với giả định, việc nên đổi |
| [100-I18N](100-I18N.md) | đa ngôn ngữ: baseline, phần việc của app, thứ tự Bán hàng → Mua hàng <!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: thêm hai tệp i18n --> |
| [110-SC-UI-5](110-SC-UI-5.md) | **đề xuất** phép kiểm chặn nợ i18n mới — chưa chốt, chưa bật |
| [120-CHUAN-HOA-CHU](120-CHUAN-HOA-CHU.md) | **đọc trước khi viết chữ lên màn**: 21 949 chỗ gồm gì, chữ để ở đâu, luật cho nghiệp vụ mới, thứ tự trả nợ <!-- [2026-12-14 09:37 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-23: chuẩn hoá chữ --> |
| [130-DOI-CHIEU-LOI-DOD](130-DOI-CHIEU-LOI-DOD.md) | thành phần lõi (web-shell 0.8.0, mảnh 0.8.2) so với tiêu chí "xong" v0.9 §16.2; SelectionModel <!-- [2026-12-14 10:40 PM Võ Hoàng] PHASE-047 — S047-3 (đóng góp) --> |
| [140-TUAN-THU-KHO-TS-QUY-BC](140-TUAN-THU-KHO-TS-QUY-BC.md) | ma trận tuân thủ Kho, Tài sản, Quỹ, Báo cáo theo khuôn 60 — 44 màn, đo lại bằng `cong-cu/ma-tran-phan-he.mjs` <!-- [2026-12-14 11:10 PM Võ Hoàng] PHASE-047 — S047-9 (đóng góp) --> |

## Đề bài

Người đóng góp (Võ Hoàng, 14/12) giao: chuẩn hoá giao diện theo bản định hướng View Framework v0.9 — audit → dọn → chuẩn hoá → thư viện chung → buộc dùng lại → nhân ra các phân hệ; Mua hàng làm mẫu, Bán hàng tuân thủ 100%.

## Điều P0 tìm ra làm đổi hướng

1. **View Framework đã có và nằm ở lõi.** `@bizcity/web-shell` (open-silk) có sẵn `ui-kit`, `data-grid` + `grid-model`, `form-kit`, `filter-kit`, `picker-kit`, `nav-kit`, `dock-kit`, `dashboard`, `kpi-strip`, `components` (`ListScreen`, `FormSheet`, `DetailScreen`, `SavedViews`, `FilterSheet`). Phần lớn chính là hành vi của open-ketoan đã chuyển lên (Q-UI-1…5).
2. **open-ketoan chưa dùng.** Chỉ 9 tệp import `@bizcity/web-shell` (4 đường con); `DataGrid`, `Modal`, `Field`, `NumInput`, bộ lọc, bộ chọn, khung menu / thẻ vẫn là bản riêng ở `apps/web/src/components` và `apps/web/src/layout` — **bản trùng có chủ** với lõi. Việc đổi nguồn cung đã có kế hoạch: PHASE-046 S046-9 lượt 9b…9g.
3. Vì vậy PHASE-047 **không dựng framework mới, không dựng lại lượt 9b…9g.** PHASE-047 làm bốn việc mà chưa ai làm:
   - **chuẩn và quản trị**: lấy v0.9 làm danh mục đích, đối chiếu từng mục với lõi, mở VFER cho mục lõi thiếu (hộp thoại có vòng đời, sửa nhanh, chọn chi nhánh / kho, phạm vi dòng tổng, Kanban…) — đề xuất vào open-silk, không viết ở app;
   - **đo**: công cụ chỉ báo [`do-view-framework.mjs`](../../../scripts/view-framework/do-view-framework.mjs) + bảng điểm, chạy lại sau mỗi lượt 9x;
   - **Mua hàng thành mẫu**: tách màn phiếu mua (3 280 dòng, 22 `<table>` thô, hộp thoại tự dựng) sang thành phần chung — chờ dòng UXMH / TACHZ nhả;
   - **Bán hàng tuân thủ 100%**: ma trận từng màn, gỡ bản trùng, sau đó mới đề xuất phép kiểm chặn (R-FLOW §3: cần chữ chốt riêng).

## Ranh giới (theo v0.9 §3, khớp CANON)

| Lớp | Ở đâu | Chủ |
|---|---|---|
| Web Shell (khung, menu, thẻ, chủ đề, host thông báo) | `@bizcity/web-shell/nav-kit`, `dock-kit`; keo ở `apps/web/src/layout/AppLayout.tsx` | lõi; keo ở app |
| View Framework (component, view, hợp đồng giao diện) | `@bizcity/web-shell/*`; mặt tiền cho module `@ketoan/ui-kit` (`provideUiKit`) | lõi |
| Phân hệ (cấu hình cột, form, action, adapter dữ liệu) | `modules/<key>/web`, `apps/web/src/phan-he/<key>` (đóng băng, ADR-0024) | phân hệ |
| Chứng từ / quy trình / sổ | Document Framework, Kernel (`postDocumentIn`, bút toán đảo) | Kernel — giao diện **không** quyết huỷ / xoá chứng từ đã ghi sổ |

Luật đi kèm không đổi: phân hệ mới ở `modules/<key>/` (ADR-0024), module chỉ import `@ketoan/ui-kit` (R-BOUND, SC-MOD-1), quyền chặn ở máy chủ (DANG-KY-QUYEN), màn có ghi dữ liệu có bản đồ lỗi (R-REV-17, SC-UI-2/3).
