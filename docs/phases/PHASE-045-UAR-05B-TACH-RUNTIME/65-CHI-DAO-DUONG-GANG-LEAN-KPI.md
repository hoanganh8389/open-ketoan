# PHASE-045 · 65 — Chỉ đạo của chủ dự án 10/12: giữ đường găng UAR · Thin App · Lean Dual Trust · KPI (nguyên văn)
<!-- [2026-12-10 12:38 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chỉ đạo 045–046 của chủ dự án (10/12), chép nguyên văn để có trên main (R-FLOW-7); phân tích ở tệp 70 -->

> Nguyên văn chỉ đạo của chủ dự án, phiên bản 1.0 ngày 10/12/2026. Phân tích, phương án, checklist, roadmap: [70-PHAN-TICH-CHI-DAO-045-046](70-PHAN-TICH-CHI-DAO-045-046.md). Các số trong tài liệu này là số tại thời điểm viết; số đo lại ở tệp 70 §2.
## CHỈ ĐẠO TRIỂN KHAI PHASE 045–046
## Giữ đường găng UAR · Thin App · Lean Dual Trust · KPI đo được

**Ngày:** 10/12/2026  
**Phiên bản:** 1.0 — yêu cầu bổ sung cho phase hiện hành  
**Phạm vi:** `bizcity-platform` → `open-silk` → `open-ketoan` (Open-Setup và các app tham chiếu tham gia khi cần nghiệm thu).  
**Đối tượng:** agent điều phối, lane R/lõi, nhóm nghiệp vụ, nhóm kiểm thử và chủ dự án.  
**Tính chất:** chỉ đạo thực hiện tiếp kế hoạch hiện hành, không tự mở phase mới hoặc thay đổi thứ tự cổng nghiệm thu đã được duyệt. Các KPI số mới bên dưới là mục tiêu kỹ thuật cần đo, không phải kết quả đã đạt hay lý do để cắt bỏ kiểm soát.

> **Hoàn thành UAR trước hết về đường găng; hoàn thành Thin App bằng chuyển giao thực sự; hoàn thiện Document Framework và UIF (bao gồm Item Serial) theo Core First. Càng nhiều năng lực tái sử dụng, app càng ít code phải tự duy trì. Không đánh đổi tính đúng, an toàn, truy vết hay nghiệp vụ để lấy LOC thấp.**

## 1. Quyết định điều phối

1. Giữ **PHASE-045-UAR-05B-TACH-RUNTIME** là đường găng P0. Mục tiêu cuối là Open-Kế toán chạy qua UAR mặc định, đối soát không lệch, triển khai được từ artifact độc lập, loại bỏ runtime riêng sau thời hạn rollback.
2. Tiếp tục **PHASE-046-APP-MONG** theo các S046 đã có. Không mở thêm phase cạnh tranh tài nguyên; không ngừng các việc độc lập chỉ vì đang chờ một cổng UAR. Những thay đổi chạm bootstrap, nguồn migration, dữ liệu chung hoặc cutover phải đồng bộ với lane 045.
3. Đưa đặc tả Document Framework + UIF v1.1 vào backlog/claims hiện hành, tham chiếu Phase 040, S045-25, S046-9/10 và công việc UIF-KT tương ứng. Không tự tạo mã việc trùng hoặc mở rộng phạm vi S045. Nếu phát sinh hạng mục mới, đề xuất dòng checklist/claim thuộc phase hiện tại, theo R-FLOW.
4. Bizcity Platform sở hữu chuẩn; OpenSilk sở hữu cơ chế dùng chung; Open-Kế toán sở hữu nghiệp vụ và Accounting Kernel. Không đưa thuế, giá vốn, định khoản, khấu hao hay logic ngành vào OpenSilk chỉ để giảm LOC tại app.
5. Không đổi kế hoạch đóng sổ, lịch triển khai nghiệp vụ hoặc quyết định đã duyệt. Nếu xung đột lịch, trình chủ dự án lựa chọn có căn cứ; không tự bỏ qua kiểm thử, RC/canary hoặc rollback.

**Nguyên tắc:** Zero Core Duplication · Minimal Kernel · Business as Extension · API/MCP First · Pay for What You Use · Stable Contracts · Trust Without Bloat.

## 2. Baseline đã biết và việc cần xác minh ngay

### 2.1. Snapshot từ repo

Mốc đọc GitHub gần nhất trong quá trình đánh giá: 10/12 khoảng 00:13 ICT, OpenSilk main `6985928f`, Open-Kế toán main `eb0c2337`, Bizcity Platform main `9fed92ca`. Tại mốc này OpenSilk đã merge release 0.8.0-beta.14; Open-Kế toán v0.4.0 dùng beta.13, dev đã có PR #1208 nâng beta.14. Khi bắt đầu mỗi slice, agent phải cập nhật SHA thực tế, phiên bản dependency và claim. Không mặc định trạng thái local hay dev chưa công bố giống main.

| Mốc / bằng chứng | Giá trị đọc được | Hành động |
|---|---|---|
| Phase 045 B0, 05/12 | 780 LOC lắp ráp core; 1.387 LOC tính thêm DB/CLI; 996 route, 606 action tại mốc đó | Đo lại cùng phạm vi; chụp thêm MCP, event, job, quyền/schema |
| B4a lượt 2 | Cũ 3.500/3.590, UAR 3.540/3.590; 14 ca hồi quy theo định nghĩa phép so; 86 file chưa qua UAR | H1/H2 đã sửa, 7 file chạy lại 25/25 mỗi đường; xử lý H3 và chạy lại toàn bộ |
| B4b | `accounting-baseline.json` mới là fingerprint schema, thiếu fixture số dư | P0: hoàn thiện S045-4, giao người ký đối soát theo Q045-2 |
| S045-20/21/22 | Lock production, system/info, event runtime đã có bằng chứng | Giữ không hồi quy |
| S045-17 | Ghim lõi tại root, các gói dùng peerDependencies | Duy trì 0 file nghiệp vụ sửa khi nâng lõi tương thích |
| S045-18 | Tool đóng gói, cài/nâng từ gói đã diễn tập | Xác minh artifact trên release thật và cài sạch |
| Runtime mặc định | `npm start` vẫn gọi `dist/main.js`, `npm run dev` vẫn dùng `src/main.ts`; có `start:uar` | Chưa đạt cutover; không tuyên bố UAR xong |
| S046-11, 08/12 | 120.443 LOC, 67.960 LOC ngoài nhóm N, 18.326 LOC phân loại chưa chắc | Đo lại `do-app-mong.mjs`, xác minh nhóm ~ và L? |
| UIF | `bizcity.uif-no.json` dev lưu AC-3: 8 phát hiện; 7 type thuộc 5/6 golden profiles, không khai tests | Kiểm lại runtime thật và số nợ mới; không dùng số baseline như số vi phạm hiện tại |
| Serial | Migration 0223/0225 đã có trong release 0.4.0; serial đang ở assets, một số thẻ không gắn item_id | Chuyển quyền sở hữu định danh về core theo đặc tả v1.1, giữ hồ sơ tài chính ở app |

Kết quả trên là đọc bằng chứng lưu ở GitHub, không phải lượt benchmark hoặc test độc lập. Không dùng tỷ lệ test pass tổng để suy ra đã đạt kế toán parity. Không lấy số PR, số commit hay phần trăm cảm tính làm cổng đóng phase.

### 2.2. Chụp baseline thống nhất trước khi sửa

Trong PR điều phối đầu tiên, cập nhật bảng công việc hiện có với: SHA từng repo/main/dev, phiên bản lõi ghim, lock hash, current claims và chủ trì; số LOC theo script chính thức, số chưa phân loại, số phân loại chưa chắc; tình trạng G0–G6, NT-UAR-1…5; B4a–d; danh sách cổng bảo mật và public API; dữ liệu tài chính cần đối soát. Ghi rõ thiếu nguồn nào và người giải quyết. Không trì hoãn những việc đã đủ điều kiện chỉ để làm báo cáo tổng hợp.

## 3. Đường găng Phase 045 — không bỏ bước

```mermaid
flowchart TD
  A[S045-4: fixture và oracle kế toán] --> C[B4b: DB/financial parity]
  B[B4a: xử lý H3, full suite hai runtime] --> C
  B --> D[B4c: fault injection]
  C --> E[B4d: AT-27 và G4]
  D --> E
  E --> F[B5: cài/nâng cấp, restore và rollback]
  F --> G[G5: đủ điều kiện production]
  G --> H[B6: canary dev, UAR mặc định]
  H --> I[Hết cửa sổ rollback, bỏ runtime cũ]
  I --> J[G6 + NT-UAR-1 đến 5]
```

B4b và B4c có thể chuẩn bị song song; chỉ đóng cổng sau khi dependency thực sự đạt. Đây là thứ tự đề xuất triển khai trong ràng buộc hiện hành; không thay thế checklist G0–G6. Hoàn thành các điều kiện G0–G3 và B1 còn lại trước khi tuyên bố cổng G4 đạt. UAR-05A parity của open-cake không còn là điều kiện chặn G2 theo Q045-8; không tái đưa điều kiện đã được bỏ vào đường găng.

| Ưu tiên | Việc hiện hành | Hành động và tiêu chí thoát |
|---|---|---|
| P0 | S045-4 / B0 | Fixture xác định được, có expected accounting results độc lập; chụp API, action, quyền, MCP, event, job. Số dư theo tenant/book/account, kỳ khóa, kho, thuế, công nợ, outbox, audit. Dùng oracle hiện có, không tính lại từ cùng hàm cần kiểm rồi so với chính nó. Người ký theo Q045-2 xác nhận. |
| P0 | S045-13 B4a | Xử lý H3 test registry, phân loại 86 file chưa qua UAR: applicable phải thực sự qua UAR, pure unit test được N/A có căn cứ. Hai lượt DB/DATA_DIR riêng; cùng fixture, cùng package; full suite và ca âm. 0 hồi quy mới do UAR; mọi fail/skip có phân loại, blocker bảo mật không được bỏ qua. |
| P0 | S045-13 B4b | Chạy cùng kịch bản trên hai DB độc lập, so digest chuẩn hóa và số dòng sai lệch. Kiểm cả baseline oracle và parity. **0 sai lệch tài chính, tồn, serial, chứng từ nguồn, quyền và khóa kỳ.** Chỉ allowlist timestamp/trace ID kỹ thuật có lý do, không bỏ trường nghiệp vụ. |
| P0 | S045-13 B4c | Tiêm lỗi DB timeout, crash trước/sau commit, outbox replay, worker restart, lock/migration sai, readiness fail. Chứng minh 0 mất dữ liệu, 0 posting trùng, 0 tác vụ tài chính bị phát lại sai. |
| P0 | S045-13 B4d | Tổng hợp P01–P12, AT-27 và cổng G4. Report có SHA, cấu hình, log và kết quả. Bằng chứng cũ không được dùng để chứng nhận commit khác khi thay đổi tác động phạm vi kiểm. |
| P0 | S045-14 B5 | Diễn tập cài mới, nâng từ bản đang chạy, rollback/roll-forward và restore trên bản sao ẩn danh được phép; kiểm số dư sau restore, migration checksum, runtime role/RLS, thời gian khôi phục. Chốt RPO/RTO và cửa sổ canary theo Q045-6. |
| P0 | S045-15 B6 | Canary tại dev/môi trường thử đúng quy trình, rồi chuyển npm start/dev, Docker entrypoint, upgrade scripts và job sang UAR. Kiểm không chạy hai dispatcher. Giữ đường rollback một bản theo Q045-13, rồi xóa khi hết cửa sổ và đủ bằng chứng. |
| P0 | S045-7, S045-23 | Hoàn thành phần cổng ledger/gói còn lại; auth/user/role/migration theo kế hoạch 046, security parity và SSO/session. Không coi lớp adapter cũ là hoàn tất; gỡ đúng thời hạn tương thích. |
| P1 theo checklist | S045-25 | UIF-KT và chuyển đường ghi tắt. Giữ scope và điều kiện đã duyệt; không dùng việc phát triển thêm năng lực UIF ngoài phạm vi làm lý do kéo dài cutover UAR. Mọi thay đổi ảnh hưởng fixture/parity phải được kiểm lại. |

Nếu không có bản sao CSDL thực tế được ẩn danh, báo `BLOCKED` tại B5/NT-UAR-3 và tiếp tục các test synthetic độc lập; không thay bằng DB rỗng rồi tự kết luận đạt. Không sử dụng dữ liệu sản xuất trực tiếp hay đẩy dữ liệu khách hàng lên GitHub. Không cho phép release stable v0.4.0 đã cắt trước đó trở thành lý do bỏ qua các cổng UAR.

## 4. Phase 046 — làm mỏng bằng chuyển giao, không bằng xóa cơ học

| Lane hiện có | Tiếp tục | Ràng buộc |
|---|---|---|
| S046-5 | Settings, roles, auth/user/web còn lại | Core release trước adoption; bảo toàn quyền, cookie/session, SSO, API cũ trong thời hạn đã duyệt |
| S046-12/13/14 | Xác minh các lượt A/B/C đã adopt, dọn bản trùng và tài liệu/checklist chưa cập nhật | Không làm lại PR đã đạt; kiểm route/action/MCP và ownership |
| S046-15 | Gắn DevTools/site provisioning của lõi, chuyển CLI wrapper | Tôn trọng dependency B6 và hợp đồng với Hub/Open-Setup |
| S046-16 | POS connector ở lại app theo Q046-6 | Reclass C→G là phân loại, không tính LOC xóa |
| S046-9 | Web Shell, UI primitives, filter, datagrid, form, export, workflow UI | Chuyển từng vertical slice, giữ UX và test nghiệp vụ; không buộc port toàn bộ UI trong một PR |
| S046-10 | Bóc nhóm T, ModuleDef, chuyển chủ 26 bảng nền | Audit từng bảng, migration nguồn/chủ, RLS, FK, rollback và đối soát; không chạy hai migration owners |
| S046-17 | Hoàn tất tên gói `@ketoan/*` theo claim | Đổi tên không tính tiết kiệm LOC; không đụng các file lane khác đang giữ |
| Phase 040 / UIF-KT / S045-25 | Document Framework + UIF + Item Serial | Theo tài liệu v1.1; chia vertical slice, giữ Accounting Kernel là cửa ghi sổ duy nhất |

Mỗi capability chuyển giao theo vòng: kiểm kê → tách phần generic khỏi domain → chốt contract/owner → core test và release → app nâng phiên bản và adopt → parity → xóa bản trùng/compatibility hết hạn → đo lại → evidence. Không copy rồi duy trì hai bản; không chuyển cả file trộn lên lõi nếu có chữ nghiệp vụ.

## 5. KPI LOC: baseline, công thức, mục tiêu có thể kiểm

### 5.1. Baseline chính thức Phase 046 (08/12)

| Nhóm | LOC | Tỷ lệ | Ý nghĩa |
|---|---:|---:|---|
| N | 52.483 | 43,58% | Nghiệp vụ |
| C | 32.354 | 26,86% | Hạ tầng chung cần chuẩn hóa |
| T | 19.927 | 16,54% | Code trộn; giữ phần domain |
| G | 9.551 | 7,93% | Glue / kết nối cần thiết |
| L | 2.934 | 2,44% | Có năng lực lõi thay thế |
| L? | 3.194 | 2,65% | Cần xác minh |
| **Tổng** | **120.443** | **100%** | Phạm vi script, không phải toàn bộ repo |

18.326 dòng được đánh dấu phân loại chưa chắc tại baseline; phải làm rõ, không dùng làm số LOC chắc chắn có thể xóa. 67.960 dòng ngoài N không đồng nghĩa 67.960 dòng thừa. Nhóm T không phải toàn bộ test. Nhóm G có giá trị chính đáng. Các bảng phân loại web, gói, API lịch sử có thể khác phạm vi hoặc đếm chồng; không cộng máy móc để tuyên bố tiết kiệm.

### 5.2. Kịch bản đích giữ nguyên phạm vi nghiệp vụ

| Nhóm | Baseline | Kịch bản sau | Giảm dự kiến |
|---|---:|---:|---:|
| N | 52.483 | 52.483 | 0 |
| C | 32.354 | 4.853 | 27.501 (85%) |
| T | 19.927 | 13.949 | 5.978 (30%) |
| G | 9.551 | 8.596 | 955 (10%) |
| L | 2.934 | 0 | 2.934 (100%) |
| L? | 3.194 | 798 | 2.396 (~75%) |
| **Tổng** | **120.443** | **80.679** | **39.764 (33,01%)** |

**Mục tiêu phấn đấu ≤80.000 LOC** trên phạm vi so sánh cố định; **kịch bản mô hình 80.679 LOC** là dự kiến với giả định trên, không phải phép đo hiện tại. Khoảng cách 679 LOC phải được tìm bằng audit thật (hoặc chấp nhận ngoại lệ có giải trình); không gọt test, bỏ nghiệp vụ hay thay đổi bộ đếm để đạt con số. Độ thuần N trong kịch bản là 65,05%; ở 80.000 LOC nếu N giữ nguyên là 65,60%. Mốc tham chiếu bảo thủ ~90k, mục tiêu ~80k, stretch ~72k chỉ để điều phối, không phải các cam kết cứng về khối lượng thực hiện.

### 5.3. Đo đúng và chống làm đẹp số

Chạy `node scripts/do-app-mong.mjs --json` và `--chi-tiet` theo cách script hiện hành hỗ trợ, trên SHA cố định trước/sau. Khóa bộ phân loại và phạm vi; nếu thay đổi quy tắc, chạy lại baseline bằng cùng phiên bản để có so sánh tương đương. Ghi số gross additions/deletions và net theo nhóm, tách riêng:

- Xóa implementation thừa thật; chuyển sang dependency đã phát hành; glue mới; reclass; rename; generated code; code nghiệp vụ mới; test mới; migration lịch sử giữ nguyên.
- LOC thô hiện tại và LOC like-for-like (loại trừ thay đổi phạm vi nghiệp vụ bằng bảng đối chiếu từng PR có căn cứ). Không trừ hai lần code đã bỏ trước baseline 08/12.
- App LOC giảm khác với LOC toàn hệ sinh thái giảm: ghi cả delta OpenSilk, app và các repo dùng chung; không tuyên bố tiết kiệm toàn hệ nếu chỉ dời file. Tách code chạy production khỏi test/docs/generated/dependency footprint khi đo RAM, Docker hoặc build.
- Không xóa migration đã áp, fixtures, regression tests, quyền, audit, schema checks để đạt chỉ số. Không chuyển test đặc thù kế toán lên core để giảm số app. Không đếm shrink do minify hay chuyển sang cấu hình dài tương đương là hiệu quả tự động.

KPI chính: `Business purity = N / LOC trong phạm vi`; `Net reduction = (baseline comparable - current comparable) / baseline comparable`; `duplicate implementations = số implementation generic có từ hai chủ thực thi cạnh tranh` (không tính adapter hợp lệ hoặc version lịch sử migration). Core reuse đo trên danh mục capability áp dụng: số app-capability pair dùng dependency chuẩn / số pair applicable; phân biệt `UNKNOWN`, `N/A` và `PASS`. Không tự chia hoặc gộp capability để đổi mẫu số.

## 6. Bộ KPI nghiệm thu và mục tiêu runtime

### 6.1. Cổng kiến trúc / trust bắt buộc

| Chỉ số | Baseline hoặc tình trạng | Mục tiêu / cách đo |
|---|---|---|
| NT-UAR-1 | runtime cũ vẫn mặc định | 100% đường chạy được kiểm kê qua UAR sau cutover; rollback path tạm có hạn |
| NT-UAR-2 | manifest/lock có, runtime cũ còn | 100% manifest/lock production hợp lệ; 0 bootstrap trùng sau rollback window |
| NT-UAR-3 | chưa đối soát đầy đủ | 0 sai lệch tài chính và bất biến nghiệp vụ, có chữ ký người duyệt |
| NT-UAR-4 | đạt ghim lõi theo #1127 | 0 file mã nghiệp vụ sửa trong upgrade tương thích; breaking change phải versioned/ADR, không giả đạt |
| NT-UAR-5 | công cụ đóng gói có, kiểm release thật | artifact cài và nâng độc lập từ máy sạch, manifest/SBOM/checksum và provenance |
| Code lắp ráp core | 780 LOC B0 | ≤200 LOC (stretch, cùng phạm vi) |
| Code lắp ráp gồm DB/CLI | 1.387 LOC B0 | ≤400 LOC (stretch, cùng phạm vi) |
| Thin App LOC | 120.443 baseline | ≤80.000 like-for-like, mục tiêu phấn đấu |
| Business purity | 43,58% | ≥65% tại Open-Kế toán; ≥90% cho app mới đơn giản theo cùng phạm vi, không áp cứng cho mọi ngành |
| Core duplication | chưa audit hết | 0 implementation trùng trong phạm vi đã cutover, có inventory và checker |
| Document adoption | chưa đủ | 100% loại chứng từ + mọi đường ghi applicable qua framework; không mất trace |
| UIF adoption | baseline nợ 8 AC-3 | 100% action applicable qua gate; 0 bypass, 0 nợ mới; giảm baseline tới 0 |
| Item Serial | định danh còn thuộc assets | 0 identity cạnh tranh / serial nội bộ trùng trong phạm vi; 100% unit-tracked mới gắn item_id và trace |
| Public API | Trust 97/100 provisional, 1 blocker tại lần đo gần nhất đã đọc | 0 blocker; public surface có version, compatibility test; Trust 100/100 theo rubric được duyệt, không tự chứng nhận |
| Evidence coverage | chưa đồng nhất | 100% tiêu chí áp dụng có bằng chứng còn hiệu lực; skip/unknown không PASS |
| Accounting invariant | chưa chứng minh cutover | 0 sai lệch, 0 bút toán trùng, 0 cross-tenant leak |

Định nghĩa mẫu số và scope phải xuất hiện trong báo cáo. Chỉ tiêu 80k và tỷ lệ N là KPI cải tiến; **không chặn đóng Phase 045 chỉ vì toàn bộ Phase 046 chưa đạt 80k**. Cổng an toàn và NT-UAR đã duyệt vẫn bắt buộc. Không đánh đổi cổng safety để đạt KPI hiệu suất.

### 6.2. KPI runtime: guardrail trước, stretch sau

| Chỉ số | Guardrail | Stretch đề xuất |
|---|---|---|
| Startup đến ready | ≤110% baseline (Q045-3) | ≤70% |
| API p95 | ≤110% baseline (Q045-3) | ≤80% |
| RSS (cùng profile tải) | ≤110% baseline (Q045-3) | idle ≤70%; tải cao ≤80% |
| CPU-seconds / đơn xử lý | đề xuất ≤110% baseline | ≤80% |
| Docker image size | đo baseline cùng OS/arch | ≤75% |
| Production dependency footprint | đo số package và bytes | ≤75% |
| Throughput đạt SLO | đề xuất không giảm | ≥130% |
| App build time | đo cùng môi trường, không bỏ kiểm | ≤70% |

Chỉ guardrail startup/p95/RSS 10% đã được chốt trong Q045-3; các giá trị khác là đề xuất cần xác nhận khi chụp benchmark. B0 ghi rõ performance chưa đo; không điền số ms/MB giả. Benchmark cùng CPU, RAM, Node, PostgreSQL, DB/fixture, phiên bản app, module set, OTel config, cấu hình pool, warm/cold và concurrency. Ghi ít nhất 5 lượt lặp cho startup và cùng tải ổn định cho API; báo median, p95/p99, RSS idle/peak, CPU, error rate, timeout, outbox lag, DB lock, disk. Ghi cả profile minimal và full accounting; so cùng profile, không tắt năng lực bắt buộc ở UAR để có số đẹp. Kết quả không đủ điều kiện so sánh ghi `UNKNOWN`.

### 6.3. Mục tiêu 100.000 đơn/ngày

Đây là mục tiêu năng lực chuỗi bán lẻ, không phải benchmark đã đạt. 100.000/86.400 ≈ 1,16 đơn/giây trung bình 24h; nếu giao dịch tập trung trong 10h thì ≈2,78 đơn/giây, chưa tính giờ cao điểm. Đề xuất benchmark burst 5–10 lần tải trung bình trong giờ bán, khoảng 14–28 đơn/giây, phải chốt lại theo phân bố thực tế. Đo cả số dòng đơn, số movement/ledger lines, thuế, CTKM, hoàn trả, thanh toán, serial/lot, nhiều site/tenant, worker backlog và replay; không tính chỉ tốc độ nhận HTTP. Mỗi đơn chỉ tính thành công khi hoàn thành trạng thái nghiệp vụ theo scope đã chốt, reconcile được và không ghi sổ trùng. Chạy soak đủ đại diện 100k giao dịch và recovery test; công bố p95/p99, error rate, throughput committed, độ trễ đồng bộ, tài nguyên và 0 sai lệch. KPI tải là workstream benchmark tiếp nối; không tự thêm điều kiện chặn B6 ngoài guardrail đã duyệt.

## 7. Document Framework × UIF × Item Serial: chuyển giao có điều kiện

Tài liệu chi tiết: `BIZCITY-DOCUMENT-UIF-CORE-TRANSFER-v1.1.md` (đính kèm chỉ đạo này). Agent đưa vào tài liệu phase theo quy tắc repo, không tạo bộ luật cạnh tranh.

| Lõi sở hữu | App sở hữu |
|---|---|
| Document identity/registry, versions, links, attachments, workflow guards, numbering chung, trace API, migration schema chung | Chứng từ miền, loại/policy, điểm ghi sổ, adapter đọc nguồn nghiệp vụ |
| UIF type/capability/lifecycle, registry, validation, cổng ghi `recordItemSteps`, contract sự kiện, kiểm chuẩn | Master data nghiệp vụ được giao, handler kho, custody, mục đích, policy miền, định giá |
| `item_serials` là bảng con của `item_id`, `seri_item_id` bất biến, resolver, uniqueness, scope, quan hệ dòng chứng từ | Hồ sơ tài sản, nguyên giá, khấu hao, phân bổ, số lượng kho, tài khoản, sổ |

Audit `bizcity_doc_put`/`bizcity_doc_link` và các trigger 0225/0227; tách cơ chế generic và adapter miền. Migration 0227 đã xóa phiếu kho phái sinh/link: kiểm lịch sử, attachment, external refs, không giả định không ảnh hưởng trace. Không chuyển `accounting_events` hay `document.repository.ts` của Accounting Kernel lên OpenSilk vì trùng tên. `doc_ref` riêng cho mỗi chứng từ; chuỗi được nối bằng links và line identity, không gán một ID cho cả chuỗi.

UIF cần kiểm `ITEM_STATE` với `requireState` khi thiếu port/port trả null; concurrency, duplicate event, line/lot/serial/holder/location trace; version registry qua restart và tenant scope. Chỉ bổ sung vào core năng lực cần thiết, dùng Common Catalog/Entity Registry hiện có. Không lập registry/movement/ledger thứ hai. Cổng ghi phải fail closed khi policy bắt buộc đối chiếu mà không có bằng chứng; nếu policy cho phép không theo dõi ô trạng thái, thể hiện `stateVerified=false`, không tự coi PASS.

Serial: chuyển serial hiện có từ migration 0223/0225 bằng backfill có mapping, giữ ID bất biến; hàng hóa theo từng chiếc sinh lúc nhập theo policy, CCDC/TSCĐ tham chiếu cùng định danh. Thẻ nhóm/chi phí trả trước không giả serial từng chiếc. Bản ghi legacy thiếu item_id đưa vào báo cáo ngoại lệ/mapping có duyệt; không tự xóa dữ liệu hoặc gán mặt hàng sai. Chỉ chuyển schema/SDK generic, không dời cả bảng assets tài chính vào core. Dùng FK/scope bảo vệ quan hệ, khóa idempotency/concurrency, trace nhiều serial trên một line, giữ một nguồn trạng thái. Test dọc: mua → nhập → điều chuyển → đổi mục đích → cấp phát → thu hồi → thanh lý, cùng item_id/seri_item_id, đúng ledger. Sáu golden profile tại lõi; app kiểm đủ profile applicable và ghi N/A có căn cứ cho raw_material nếu chưa có sản xuất, không khai giả PASS.

Chuẩn bị contract, audit và core implementation độc lập có thể song song B4. Cutover schema và các thay đổi đường ghi phải có claim, release core, fixture mới, parity và rollback; không đổi giữa hai lượt parity. Khi bắt đầu run B4b/B5, pin commit của cả hai đường và giữ cố định tập migration. Sau merge nghiệp vụ tác động sổ, đánh dấu evidence cũ stale và chạy lại phạm vi bị ảnh hưởng theo quy tắc release.

## 8. Evidence Ledger, dashboard và cadence

Dùng chuẩn `bizcity_verification_run@1` hiện có và đường lưu evidence của repo; không dựng hệ thống reporting mới chỉ cho phase này. Mỗi slice/PR ghi: mã claim, repo SHA, core version, phạm vi baseline, câu lệnh, config/fixture hash, môi trường, kết quả pass/fail/skip, LOC N/L/C/T/G/L?, delta thực, kết quả digest, public API/compatibility, rollback, người kiểm và link evidence. Không upload DB thật, secret hoặc dữ liệu khách. Giữ báo cáo raw máy đọc + tóm tắt cho chủ dự án. Các trạng thái chuẩn: `PASS`, `FAIL`, `BLOCKED`, `UNKNOWN`, `N/A` (có lý do), `STALE` nếu thay đổi ảnh hưởng evidence; map sang schema hiện hành thay vì tự sửa schema.

Mỗi lần PR merge hoặc kết thúc phiên làm việc, cập nhật checklist hiện có và báo cáo ngắn (không tạo bảng việc thứ hai):

| Trường | Nội dung |
|---|---|
| Đường găng | Cổng đang chặn, lý do, việc tiếp theo, owner |
| Mốc kỹ thuật | SHA/core version, PR đã merge, phạm vi app đã adopt |
| LOC | Baseline cố định, current cùng phạm vi, net, N%, phân loại chưa chắc, reclass |
| UAR | NT-UAR 1–5, B4a–d, B5, B6 và G0–G6 theo evidence |
| Document/UIF/Serial | ownership matrix, adoption n/m, số đường bypass, profile test, serial anomalies |
| Safety | sai lệch tài chính, regression, RLS, restore, blockers |
| Benchmark | startup, p95, RSS và các chỉ số đã đo; baseline/hiện tại/tỷ lệ |
| Next | 1–3 việc theo đường găng, claim cần nhả, quyết định cần chủ duyệt |

Nếu blocker ảnh hưởng đường găng, ghi ngay vào CLAIMS/checklist, ưu tiên người xử lý; không mở rộng WIP để che chậm tiến độ. Giữ lane 045 có đủ nguồn lực cho B4b/B5; 046 chỉ chạy song song khi không giẫm tệp, migration hay fixture. CI/local phải ghi phân biệt, không dùng kết quả local như chứng nhận CI. Không push `--no-verify`, không tự nâng baseline nợ để qua checker.

## 9. Definition of Done phân cấp

**Một capability hoàn thành:** contract có chủ; core có code/test và release; app thực sự adopt qua SDK/UAR; không còn implementation cạnh tranh sau tương thích; parity đạt; LOC/ownership được đo; evidence truy xuất được. App-specific handler/adapter hợp lệ được giữ.

**Phase 045 hoàn thành:** G0–G6 và NT-UAR-1…5 đạt theo checklist; các lỗi nghiêm trọng được xử lý; đối soát 0 lệch, fault/restore đạt, UAR default 100%, artifact độc lập, runtime cũ đã bỏ sau cửa sổ rollback. Không đóng phase chỉ vì `start:uar` chạy.

**Phase 046 hoàn thành:** các claim đã duyệt được đóng bằng adoption và evidence; ownership bảng chung rõ; không duplicate trong phạm vi; Document/UIF/Serial đạt tiêu chí applicable theo phạm vi đã duyệt, hoặc phần bổ sung chưa được duyệt phạm vi được chủ dự án quyết định và ghi rõ không tính là đạt. KPI LOC, độ thuần, reuse và runtime được đo và công bố; nếu lệch mục tiêu có giải trình, kế hoạch và phê duyệt, không tự đóng hoặc xóa test để đạt số. Không lấy việc chưa đạt stretch KPI làm lý do giữ Phase 045 mở vô thời hạn.

## 10. Chỉ đạo trực tiếp cho agent điều phối

> Đọc AGENTS.md, canon, CLAIMS, BANG-VIEC, checklist Phase 045–046 và tài liệu Document/UIF v1.1. Cập nhật trạng thái thật theo SHA mới nhất. Không mở thêm phase, không đổi luật đã chốt. Giữ đường găng B4a–B4d, S045-4, B5, B6; ưu tiên tuyệt đối fixture và đối soát kế toán. Thực hiện các claim 046 độc lập song song, nhưng không cutover migration hoặc thay fixture giữa các lượt parity. Từng capability phải core-first, release trước adopt, remove duplicate sau parity. Đưa `item_serials` về UIF/OpenSilk, giữ accounting kernel, nguyên giá, thuế, khấu hao và rulepacks tại Open-Kế toán. Đo lại LOC theo script, lấy 120.443 làm baseline tương đương, hướng tới khoảng 80k (mục tiêu ≤80k) và ≥65% code nghiệp vụ; không coi 67.960 LOC ngoài N là code thừa. Kiểm 0 duplicate, 100% runtime UAR, 0 file nghiệp vụ sửa khi nâng lõi tương thích, 0 sai lệch tài chính; đo startup, RSS, p95 theo guardrail đã duyệt, lưu Evidence Ledger. Mỗi PR nhỏ phải có claim, dependency, test, số đo trước/sau, blocker và bước kế tiếp. Chủ động làm các việc đủ điều kiện; khi cần quyền dữ liệu hoặc thay đổi chuẩn/cổng, báo đúng người có thẩm quyền. Không giả PASS, không làm phình core, không bỏ nghiệp vụ hay test để đạt KPI. Giữ tiến độ hiện hành và tiếp tục cho đến khi có bằng chứng hoàn thành.

## 11. Tham chiếu

- [Phase 045 master checklist](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md)
- [B4 Parity](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B4-PARITY.md)
- [Accounting baseline](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/accounting-baseline.json)
- [UAR baseline B0](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/baseline.json)
- [Phase 046 master checklist](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md)
- [Thin App measurement script](https://github.com/hoanganh8389/open-ketoan/blob/main/scripts/do-app-mong.mjs)
- [S046 API transfer plan](https://github.com/hoanganh8389/open-ketoan/blob/main/docs/phases/PHASE-046-APP-MONG/KE-HOACH-TACH-C-API.md)
- [UIF Standard](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-ITEM-LIFECYCLE-v1.md)
- [Document Standard](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-DOCUMENT-v1.md)
- [UIF runtime](https://github.com/hoanganh8389/open-silk/blob/main/packages/platform/src/core/item-record.ts)
- [Trust Scoreboard](https://github.com/hoanganh8389/open-silk/blob/main/docs/trust/TRUST-SCOREBOARD.md)
- [Open-Kế toán CHANGELOG](https://github.com/hoanganh8389/open-ketoan/blob/main/CHANGELOG.md)
- Đặc tả bổ sung đã lập: `BIZCITY-DOCUMENT-UIF-CORE-TRANSFER-v1.1.md`.

**Small Core. Unlimited Business. Dual Trust.**  
**More capabilities. Less duplicated code. Higher trust.**
