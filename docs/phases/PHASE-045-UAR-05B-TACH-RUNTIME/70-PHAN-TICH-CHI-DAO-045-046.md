# PHASE-045 · 70 — Phân tích chỉ đạo 10/12: đường găng UAR · App mỏng · KPI (PHASE-045 và PHASE-046)
<!-- [2026-12-10 12:38 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án 2026-12-10: "lập tài liệu phân tích kỹ yêu cầu này, phương án, checklist, roadmap" cho chỉ đạo 045–046 (tệp 65) -->

> **Người đọc:** chủ dự án, lane R, lane T, lane I, nhóm nghiệp vụ open-ketoan (Thủy, Hoàng), nhóm kiểm thử.
> **Tài liệu này chỉ phân tích và đề xuất.** Không mở phase mới, không thêm mã việc, không đổi thứ tự cổng G0…G6 và NT-UAR-1…5. Mỗi việc đi bằng dòng giữ chỗ riêng (R-FLOW). Trạng thái việc vẫn chỉ nằm ở [40 checklist 045](40-MASTER-CHECKLIST.md), [40 checklist 046](../PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md) và [CLAIMS](../CLAIMS.md).
> **Chỉ đạo gốc (nguyên văn):** [65-CHI-DAO-DUONG-GANG-LEAN-KPI](65-CHI-DAO-DUONG-GANG-LEAN-KPI.md). **Đặc tả Document × UIF v1.1 (nguyên văn):** [66](66-DAC-TA-CHUYEN-GIAO-DOCUMENT-UIF-v1.1.md). **Bổ sung 10/12 sáng** (KPI 80%, `item_serials`): [§10](#10-bổ-sung-1012-sáng--chỉ-đạo-thêm-của-chủ-dự-án).
> **Liên quan:** [B4-PARITY](B4-PARITY.md) · [60 phân tích năng lực lõi chưa dùng](60-PHAN-TICH-NANG-LUC-LOI-CHUA-DUNG.md) · [PHASE-046 README](../PHASE-046-APP-MONG/README.md) · [KE-HOACH-TACH-C-API](../PHASE-046-APP-MONG/KE-HOACH-TACH-C-API.md).

## 1. Kết luận ngắn

1. **Chỉ đạo không thêm việc mới cho đường găng; nó xếp lại thứ tự và đặt số đo.** Mọi việc P0 trong chỉ đạo đã có mã ở checklist 045 (S045-4, S045-13 B4a–B4d, S045-14, S045-15, S045-7, S045-23). Phần mới thật sự là: bộ KPI LOC và runtime (§5, §6 của chỉ đạo), khuôn báo cáo sau mỗi PR (§8), và việc chuyển Document / UIF / Item Serial về lõi (§7).
2. **Điểm nghẽn số một không phải kỹ thuật: fixture số dư (S045-4) chưa có người nhận xác nhận.** Dòng giữ chỗ ghi `@Thuy2k — chờ xác nhận` từ 2026-12-06, chưa có commit, đã quá 3 ngày (R-FLOW-6). B4b, B4d, cổng G4 và NT-UAR-3 đều đứng sau việc này.
3. **Điểm nghẽn số hai là bản sao CSDL đã che dữ liệu cho B5.** Script ẩn danh đã có (#1037). Còn bước chủ dự án chạy `pg_dump` bản thật theo `docs/ops/BAN-SAO-AN-DANH.md`.
4. **Runtime mặc định vẫn là đường cũ.** Trên `dev` `e1c71170`: `apps/api` `start` gọi `dist/main.js`, `dev` gọi `src/main.ts`; `start:uar` có sẵn. NT-UAR-1 vẫn 0 / 4.
5. **LOC đang tăng, chưa giảm.** Đo lại 10/12 trên `dev` `e1c71170`: 121 259 dòng (mốc 08/12: 120 443, tăng 816). N = 52 406 (43,22%). Còn 1 052 dòng chưa phân loại và 19 595 dòng phân loại "chưa chắc" (mốc: 18 326). Tới 80 000 còn phải giảm 41 259 dòng (34,0%). *(Chủ dự án 10/12: 80 000 là tượng trưng, ngưỡng đạt ≤ 88 089 — xem §10.2.)*
6. **Hai đầu vào của chỉ đạo đã đổi sau khi chỉ đạo viết.** Chuẩn `bizcity_item_lifecycle@1` đã lên 1.4.0 có phần Item Serial (bizcity-platform #103, `080402e`). Lõi open-silk `main` `6985928f` chưa có mã `item_serials`. Đặc tả `BIZCITY-DOCUMENT-UIF-CORE-TRANSFER-v1.1.md` mà chỉ đạo dẫn **không có trên `main` của cả ba repo** ⇒ phần Document / UIF / Serial chỉ phân tích được ở mức hướng, chưa chia việc chi tiết được. *(Đã cũ: lõi có `item_serials` ở beta.15, đặc tả có ở tệp 66 — xem §10.1.)*
7. **Phương án đề xuất: ba luồng có khoá** (§5). Luồng 1 đường găng 045 đi trước. Luồng 2 app mỏng 046 chạy song song nhưng đóng băng migration và fixture trong "cửa sổ đối soát". Luồng 3 chuẩn và lõi (Document / UIF / Serial) làm core-first ở bizcity-platform và open-silk, app chỉ nhận sau cửa sổ đối soát.

## 2. Trạng thái thật đã kiểm (2026-12-10 00:30)

Nguồn: `git fetch` ba repo, đọc `origin/main` và `origin/dev`; chạy `node scripts/do-app-mong.mjs` trên `dev`. Chưa chạy test, chưa chạy benchmark, chưa đối soát sổ trong lần kiểm này.

| Mục | Chỉ đạo ghi | Thực tế 10/12 | Hệ quả |
|---|---|---|---|
| open-ketoan `main` | `eb0c2337` | `a1a1b246` (#1215) lúc mở PR tài liệu này | mỗi lát việc ghi lại SHA |
| open-ketoan `dev` | có #1208 (lõi beta.14) | `e1c71170` (#1210, S046-5d-2c API) | đo và đối soát trên `dev` |
| Lõi ghim | `main` beta.13, `dev` beta.14 | đúng | — |
| open-silk `main` | `6985928f`, thẻ `v0.8.0-beta.14` | đúng | — |
| bizcity-platform `main` | `9fed92ca` | `080402e`: chuẩn UIF 1.4.0, Item Serial (#103) | phần chuẩn của Serial đã có chữ chốt; lõi chưa có mã |
| Runtime mặc định | `npm start` → `dist/main.js` | đúng; `start:uar` có | NT-UAR-1 0 / 4 |
| B4a | lượt 2: cũ 3 500 / 3 590, UAR 3 540 / 3 590, 14 hồi quy; H1 / H2 đã sửa, 7 tệp 25 / 25 | đúng theo [B4-PARITY §2](B4-PARITY.md); H3 (`nt-bh-094`) còn; 86 tệp gọi `buildApp` trực tiếp chưa qua UAR | chưa chạy lại toàn bộ sau beta.13 / beta.14 |
| B4b | `accounting-baseline.json` mới là dấu vân lược đồ | đúng; S045-4 🟡, người nhận chưa xác nhận | chặn G4 |
| B5 | cần bản sao ẩn danh | S045-14 ⛔; script ẩn danh xong, chờ chủ dự án dump | chặn G5 thật, NT-UAR-3 |
| LOC | 120 443; ngoài N 67 960; chưa chắc 18 326 | 121 259; ngoài N 67 801; chưa phân loại 1 052; chưa chắc 19 595 | xem §4.4 |
| UIF | sổ nợ AC-3: 8 | đúng: `asset.service.ts` 3, `ghep-ma.ts` 3, `asset-plan.ts` 1, `catalog-trash.ts` 1 | dòng giữ chỗ UIF-CANON ghi 18 ⇒ S045-25 phải đối chiếu |
| Đặc tả chuyển giao v1.1 | "đính kèm" | không tìm thấy trên `main` ba repo | Q-70-1 |

Số đo LOC 10/12 (`dev` `e1c71170`, bảng `phan-loai.json`):

| Nhóm | Mốc 08/12 | 10/12 | Lệch | Đích theo kịch bản của chỉ đạo |
|---|---:|---:|---:|---:|
| N | 52 483 | 52 406 | −77 | 52 483 |
| C | 32 354 | 31 512 | −842 | 4 853 |
| T | 19 927 | 20 098 | +171 | 13 949 |
| G | 9 551 | 9 979 | +428 | 8 596 |
| L | 2 934 | 2 986 | +52 | 0 |
| L? | 3 194 | 3 226 | +32 | 798 |
| chưa phân loại (?) | 0 | 1 052 | +1 052 | 0 |
| **Cộng** | **120 443** | **121 259** | **+816** | **80 679** |

Lần kiểm này không tách được 816 dòng tăng thành "nghiệp vụ mới", "keo mới" hay "tệp chưa phân loại". Đó là việc đầu tiên của luồng đo (§6 nhóm D).

**Checklist 045 trên `main` đang cũ hơn bằng chứng.** Ba chỗ cần cập nhật trong PR điều phối đầu tiên:

- Dòng S045-13 còn ghi "B4a giữ chỗ 2026-12-08" trong khi B4-PARITY §2 đã có lượt 2 và S045-13 H.
- Bảng NT-UAR ghi "hiện trạng dev `210bad0`, 2026-12-06"; dòng NT-UAR-1 còn nhắc thiếu `bookMode` / `envLabel` (đã xong ở S045-21 và S045-13 H).
- Dòng S045-23 còn "☐ chờ S045-19" trong khi phần API đăng nhập / người dùng / vai đã vào `dev` qua S046-5d-2a / 2b / 2c (#1195, #1203, #1210). Dòng "Trạng thái" của README 045 còn ghi "W0 (05/12)".

## 3. Phân tích yêu cầu

### 3.1. Chỉ đạo yêu cầu gì, theo nhóm

| # | Nhóm yêu cầu (mục của chỉ đạo) | Đã có ở đâu | Còn thiếu |
|---|---|---|---|
| 1 | Giữ PHASE-045 là đường găng P0, không bỏ bước (§1, §3) | checklist 045, B4-PARITY, Q045-13 | người nhận S045-4; bản sao CSDL; chạy lại B4a toàn bộ |
| 2 | Tiếp PHASE-046 theo việc đã có, không tranh tài nguyên (§1, §4) | checklist 046, DOT-2, LUOT-A | quy tắc "không đổi migration / fixture giữa hai lượt đối soát" chưa ghi ở đâu |
| 3 | Chụp nền thống nhất trước khi sửa (§2.2) | `evidence/baseline.json`, `api-surface.json` | MCP, sự kiện, job chưa chụp (S045-4); nền hiệu năng chưa đo |
| 4 | KPI LOC: mốc 120 443, phấn đấu ≤ 80 000, N ≥ 65% (§5) | `do-app-mong.mjs`, `phan-loai.json` | LOC like-for-like, tách xoá thật / chuyển / đổi nhóm / đổi tên; bảng theo PR |
| 5 | KPI nghiệm thu và runtime (§6) | NT-UAR-1…5; Q045-3 (startup, p95, RSS ≤ 110%) | số nền startup / p95 / RSS; các ngưỡng CPU, ảnh Docker, thông lượng chưa được chủ dự án chốt |
| 6 | Document × UIF × Item Serial về lõi (§7) | PHASE-040, S045-25, UIF-CANON, chuẩn 1.4.0 | đặc tả v1.1; mã lõi `item_serials`; kế hoạch backfill 0223 / 0225 |
| 7 | Sổ bằng chứng và nhịp báo cáo (§8) | `bizcity_verification_run@1`, nhật ký checklist | khuôn báo cáo 8 dòng sau mỗi PR; trạng thái `STALE` cho bằng chứng cũ |
| 8 | Định nghĩa xong theo ba cấp (§9) | NT-UAR, G0…G6 | "xong một năng lực" chưa thành cột trong kế hoạch tách C |

### 3.2. Ràng buộc cứng (không được làm)

- Không mở phase mới, không tự thêm mã việc trùng, không đổi luật đã chốt.
- Không cắt test, migration đã áp, fixture, quyền, audit để đạt số LOC. Đổi nhóm (C → G) và đổi tên gói **không** tính là giảm.
- Không đưa thuế, giá vốn, định khoản, khấu hao vào open-silk. Accounting Kernel là cửa ghi sổ duy nhất.
- Không dùng dữ liệu thật trực tiếp, không đưa dữ liệu khách lên GitHub. Thiếu bản sao ẩn danh thì ghi `BLOCKED`, không thay bằng CSDL rỗng.
- Không ghi `PASS` cho thứ bỏ qua, chưa đo hoặc đo trên commit khác. Kết quả máy cá nhân không thay cho CI.
- Không đẩy `--no-verify`, không nâng baseline nợ để qua cổng.
- KPI 80 000 dòng và các số "stretch" **không** chặn đóng PHASE-045. Ngược lại, `start:uar` chạy được **không** đủ để đóng PHASE-045.

### 3.3. Điểm mơ hồ và mâu thuẫn cần chốt

| # | Điểm | Vì sao cần chốt | Đề xuất |
|---|---|---|---|
| a | Chỉ đạo gọi S045-25 (UIF) là "P1 theo checklist" nhưng §7 đặt mục tiêu "100% action applicable qua gate, nợ về 0" | Dễ kéo UIF vào đường găng | UIF adoption là KPI của 046, không là điều kiện G4 / G6; chỉ chạy lại đối soát khi UIF chạm sổ |
| b | "0 hồi quy mới do UAR" ở B4a trong khi còn 4 nhóm đỏ có sẵn ở cả hai đường (`nt-bh-100-qua-vuot`, `phan-he`, `sdk-modules.contract`, `uar-events`) | Không rõ đỏ có sẵn có chặn G4 không | Áp cách của Q045-7: ca bảo mật chặn; ca nghiệp vụ có sẵn ghi nợ có chủ, không chặn |
| c | 86 tệp gọi `buildApp` trực tiếp | Chưa có tiêu chí "áp dụng" / "không áp dụng" | Phân loại từng tệp: dựng app thật ⇒ chuyển sang `appForTest()`; test thuần ⇒ N/A có lý do, lưu trong bằng chứng |
| d | LOC like-for-like | Script đo LOC thô; nghiệp vụ mới (PHASE-044 nhân sự) làm tổng tăng | Bảng đối chiếu theo PR: cột "ngoài phạm vi mốc" do người mở PR khai, kiểm ở nhật ký 046 |
| e | "Code lắp ráp ≤ 200 / ≤ 400 dòng" | Mốc B0 (780 / 1 387) đo ngày 05/12, phạm vi đếm chưa thành script | Viết phép đếm vào script trước, đo lại, rồi mới so |
| f | Chỉ tiêu Trust 100 / 100 | Thang điểm do open-silk giữ; lần kiểm này không đọc lại bảng điểm | Lane R báo số mới ở lần cập nhật sau |
| g | S045-23 (045) và S046-5d (046) cùng là "đăng nhập về lõi" | Hai dòng theo dõi một việc | Ghi ở S045-23 phần nào đã xong qua 5d-2, phần nào còn (web, gỡ `modules/auth`, SSO, migration lõi 0023) |
| h | Ai là "agent điều phối" | Mỗi phiên một lane; điều phối chạm cả R, T, I | Q-70-2 |

## 4. Đánh giá từng mảng

### 4.1. Đường găng PHASE-045

Chuỗi phụ thuộc thật, theo checklist:

```mermaid
flowchart TD
  N[Người nhận S045-4 xác nhận] --> F[S045-4: fixture + số dư mong đợi độc lập]
  H3[H3 nt-bh-094 + phân loại 86 tệp] --> A[B4a: chạy lại toàn bộ, hai đường]
  F --> B[B4b: digest CSDL, 0 lệch]
  A --> B
  A --> C[B4c: tiêm lỗi]
  B --> D[B4d: AT-27, G4]
  C --> D
  P[Chủ dự án dump bản sao ẩn danh] --> E[B5: cài mới, nâng cấp, khôi phục, lùi]
  D --> E
  S[S045-23: đăng nhập về lõi] --> G[B6: canary dev, đổi mặc định]
  E --> G
  G --> X[Hết cửa sổ lùi: gỡ main.ts, S046-3]
  X --> Z[G6 + NT-UAR-1…5]
```

Nhận định:

- **Hai nút đầu vào (N và P) đều chờ người, không chờ mã.** Mã cho B4a đã có (#1136), mã ẩn danh đã có (#1037).
- **B4a có thể chạy lại ngay** trên `dev` hiện tại (lõi beta.14) mà không cần fixture. Kết quả lượt 2 đo trên `910d7268` (lõi beta.11); từ đó `dev` đã nhận beta.13, beta.14 và cả chuỗi S046-5 ⇒ bằng chứng lượt 2 nên coi là **cũ (`STALE`)** cho mục đích G4.
- **B4c không cần fixture**, chỉ cần B4a. Có thể làm song song với S045-4. Việc này đã bắt đầu: #1213 (10/12) đối chiếu phủ P12, chia B4c-1…3 và giữ chỗ B4c-1.
- **Số dư mong đợi phải độc lập với mã đang kiểm.** Fixture do người giữ sổ viết tay (hoặc lấy từ bộ kiểm chuẩn pháp lý PHASE-020), không tính bằng chính hàm ghi sổ rồi so với chính nó.
- **S045-24 có hạn 2026-12-21:** nếu S045-23 chưa vào `dev` trước ngày đó thì phải làm vá tạm đăng xuất. Phần API của 5d-2 đã vào `dev` ⇒ cần kiểm lại S045-24 còn cần không.

### 4.2. PHASE-046 chạy song song

| Việc | Có đụng đối soát không | Khuyến nghị |
|---|---|---|
| S046-5 còn lại (5c cài đặt, 5d phần web, 5e) | 5d đụng bảng `users`, phiên | merge trước khi mở cửa sổ đối soát, hoặc chờ sau B4b |
| S046-15 bước 5 (DevTools, tạo site) | đụng bootstrap, CLI | làm sau B6 theo đúng phụ thuộc đã ghi |
| S046-17 đổi tên gói | không đụng sổ; đụng `package-lock.json` | làm được ngay; không tính giảm LOC |
| S046-9 web lên web-shell | không đụng sổ | làm theo lát dọc; đây là nơi nhóm C lớn nhất (web C 21 264 dòng) |
| S046-10 tách T, đảo chủ 26 bảng | đụng migration, RLS, FK | **sau G6**; cần bản sao CSDL như B5 |
| S046-3 gỡ runtime cũ | chính là cuối B6 | sau cửa sổ lùi |
| S046-6 / 7 / 8 | chờ open-silk | lane R xếp lịch phía lõi |

### 4.3. Document × UIF × Item Serial

- **Chuẩn:** Item Serial đã có ở chuẩn UIF 1.4.0 (`seri_item_id` do lõi cấp, bảng con của Item Master, không mang tiền). Tài liệu nghiệp vụ phía app đã có: `docs/nghiep-vu/47`, `48` (một định danh `seri_item_id`), `50`.
- **Lõi:** open-silk `main` chưa có `item_serials`. Theo "core release trước adoption", việc đầu tiên nằm ở open-silk (lane T / R), không ở open-ketoan. *(Đã cũ: lane R làm xong, beta.15 — §10.1.)*
- **App:** serial đang ở `modules/assets` (migration 0223 / 0225). Chuyển chủ định danh cần: bảng ánh xạ, backfill giữ nguyên mã, báo cáo ngoại lệ cho thẻ thiếu `item_id`, không tự xoá hay tự gán.
- **Rủi ro với đường găng:** backfill serial và chuyển đường ghi sang `recordItemSteps` đổi dữ liệu mà B4b so. Vì vậy phần app của mảng này **không được merge giữa hai lượt đối soát**.
- **Thiếu đầu vào:** đặc tả v1.1 (ma trận chủ sở hữu chi tiết, kiểm `bizcity_doc_put` / `bizcity_doc_link`, trigger 0225 / 0227) chưa có trên `main`. Chưa chia lát dọc được. *(Đã có: tệp 66; lát dọc theo K1…K5, §10.3.)*

### 4.4. KPI LOC

- Kịch bản 80 679 dòng dựa vào **giảm C 85%** (27 501 dòng). Hiện C = 31 512, trong đó web 21 264, gói 7 998, API 2 250. API đã gần hết phần dễ (S046-12…16). **Con số 80 000 phụ thuộc gần như hoàn toàn vào S046-9 (web) và gói UI của lõi** — việc đang ⛔ chờ open-silk. *(Chủ dự án 10/12: đạt 80% là đạt, ngưỡng ≤ 88 089 — §10.2.)*
- Nhóm "chưa chắc" 19 595 dòng lớn hơn nửa lượng phải giảm. Chưa làm rõ thì mục tiêu chưa có căn cứ.
- 1 052 dòng chưa phân loại làm sai tỷ lệ N. Phải phân loại trước lần báo cáo đầu.
- Tổng tăng 816 dòng trong hai ngày dù đã xoá ở S046-5a / 13 / 14 ⇒ cần cột like-for-like, nếu không KPI sẽ luôn "xấu đi" khi nghiệp vụ lớn lên.

### 4.5. KPI runtime và tải

- Chỉ ba ngưỡng đã chốt (Q045-3): startup, p95, RSS không quá 110% nền. **Nền chưa đo** (B0 ghi rõ). Phải đo nền trên đường cũ **trước** B6, khi đường cũ còn chạy được; sau khi gỡ `main.ts` thì không còn gì để so.
- Các ngưỡng khác (CPU, ảnh Docker, phụ thuộc, thông lượng, thời gian build) và mục tiêu 100 000 đơn / ngày là đề xuất, chờ chủ dự án chốt (Q-70-4). Không là điều kiện B6.

## 5. Phương án

| Phương án | Nội dung | Được | Mất |
|---|---|---|---|
| A. Ba luồng có khoá (**đề xuất**) | 045 đi trước; 046 song song nhưng đóng băng migration / fixture trong cửa sổ đối soát; chuẩn và lõi làm core-first, app nhận sau | giữ tiến độ cả hai phase; bằng chứng đối soát không bị cũ | cần kỷ luật ghim SHA; một số PR 046 phải chờ vài ngày |
| B. Tuần tự | dừng 046 tới khi 045 qua G6 | bằng chứng sạch nhất | 046 đứng yên trong khi 045 đang chờ người (S045-4, bản sao CSDL) ⇒ lãng phí; trái chỉ đạo §1.2 |
| C. Song song tự do | hai phase merge bất kỳ lúc nào | nhanh nhất trước mắt | mỗi PR chạm sổ làm đối soát cũ đi, phải chạy lại (bộ test đầy đủ khoảng 100 phút mỗi đường); dễ có hai chủ migration |

**Phương án A, cụ thể:**

1. **Cửa sổ đối soát.** Khi bắt đầu một lượt B4b hoặc B5: ghim SHA `dev`, bản lõi, tập migration, băm fixture vào bằng chứng. Trong cửa sổ, PR vào `dev` thuộc ba loại sau phải chờ: migration mới, đổi fixture / dữ liệu mẫu, đổi đường ghi sổ / tồn / serial. Các PR khác vẫn merge. Sau cửa sổ, PR chạm sổ làm bằng chứng liên quan thành `STALE` và phải chạy lại phần bị ảnh hưởng.
2. **Luồng 1 — đường găng (lane R + người giữ fixture).** Thứ tự: xác nhận người nhận S045-4 → B4a chạy lại toàn bộ (song song với viết fixture) → B4c → B4b → B4d → B5 → S045-23 phần còn lại → B6.
3. **Luồng 2 — app mỏng (lane R).** Ngoài cửa sổ: S046-5 còn lại, S046-17. Bất kỳ lúc nào: phân loại "?" và "chưa chắc", cột like-for-like. Sau B6: S046-3, S046-15 bước 5. Sau G6: S046-10.
4. **Luồng 3 — chuẩn và lõi (bizcity-platform, open-silk).** Đưa đặc tả v1.1 vào `main`; lõi làm `item_serials`, bộ phân giải, kiểm duy nhất, sáu hồ sơ vàng; phát hành; app nhận ở cửa sổ sau B4b. Mã nghiệp vụ phía app do nhóm nghiệp vụ làm (S045-25).
5. **Luồng 4 — đo.** LOC sau mỗi PR merge của 046; nền hiệu năng đường cũ trước B6; so lại sau khi đổi mặc định.

## 6. Checklist hành động

Bảng này **không phải** bảng việc. Mỗi dòng trỏ về mã việc đã có; trạng thái ghi ở checklist của phase. Ký hiệu ưu tiên theo chỉ đạo.

### A. Điều phối (làm ngay, chỉ tài liệu)

| # | Việc | Thuộc | Ai | Xong khi |
|---|---|---|---|---|
| A1 | Cập nhật checklist 045: dòng S045-13, bảng NT-UAR (đo lại trên `dev` hiện tại), dòng S045-23, dòng trạng thái README | S045-13, S045-23 | lane R | checklist khớp B4-PARITY §2 và `dev` |
| A2 | Hỏi và ghi người nhận S045-4; quá hạn thì nhả dòng, mở dòng mới có tên người thật | S045-4 | chủ dự án, @Thuy2k | dòng CLAIMS có người xác nhận và nhánh có commit |
| A3 | Ghi quy tắc "cửa sổ đối soát" (§5.1) vào B4-PARITY | S045-13 | lane R | có chữ trên `main` |
| A4 | Đưa đặc tả v1.1 Document / UIF vào `main` của repo sở hữu | PHASE-040, S045-25 | chủ dự án, lane T | có đường dẫn để trỏ |
| A5 | Đối chiếu S045-24: còn cần vá tạm đăng xuất không, trước 2026-12-21 | S045-24 | lane R | dòng S045-24 ghi kết luận |

### B. Đường găng (P0)

| # | Việc | Thuộc | Ai | Xong khi | Bằng chứng |
|---|---|---|---|---|---|
| B1 | Chụp MCP, sự kiện, job vào `api-surface.json` | S045-4 | lane R | ba mặt có số | `evidence/api-surface.json` |
| B2 | Fixture xác định + số dư mong đợi viết độc lập: theo tenant / sổ / tài khoản, kỳ khoá, tồn / giá vốn, thuế, công nợ, outbox, audit, serial | S045-4 | người giữ fixture | người ký Q045-2 xác nhận | `evidence/accounting-baseline.json`, `evidence/fixtures/**` |
| B3 | Sửa H3 `nt-bh-094` (dựng app trước `vi.resetModules()` hoặc tách tệp) | S045-13 B4a | nhóm bán hàng | tệp đạt trên cả hai đường | `b4-parity --files` |
| B4 | Phân loại 86 tệp gọi `buildApp` trực tiếp: chuyển sang `appForTest()` hoặc N/A có lý do | S045-13 B4a | lane R | 0 tệp "áp dụng" còn ngoài UAR | danh sách trong `b4a-parity.json` |
| B5 | Chạy lại B4a toàn bộ trên `dev` đã ghim, mỗi đường một CSDL và `DATA_DIR` riêng | S045-13 B4a | lane R | 0 hồi quy do UAR; mọi ca đỏ / bỏ qua có phân loại | `b4a-parity.json` lượt 3 |
| B6 | (đã giữ chỗ B4c-1 ở #1213) Tiêm lỗi: CSDL hết giờ, kill trước / sau commit, phát lại outbox, worker khởi động lại, migration hỏng, readiness hỏng | S045-13 B4c | lane R | 0 mất dữ liệu, 0 bút toán trùng | báo cáo B4c |
| B7 | Đối soát digest trên hai CSDL, cùng kịch bản; danh sách cho phép chỉ gồm trường kỹ thuật có lý do | S045-13 B4b | lane R + người ký | 0 dòng lệch sổ, tồn, serial, chứng từ nguồn, quyền, khoá kỳ | `scripts/doi-chieu-ke-toan.sql`, digest |
| B8 | Tổng hợp P01–P12, AT-27 | S045-13 B4d | lane R; lane I kiểm độc lập | G4 ghi đạt kèm SHA | bảng P01–P12 |
| B9 | Chủ dự án dump bản thật, chạy ẩn danh, đặt ở máy cô lập | S045-14 | chủ dự án | có bản sao dùng được | không đưa lên GitHub |
| B10 | Diễn tập cài mới, nâng cấp, sao lưu / khôi phục, lùi / tiến; đo RPO / RTO; chốt cửa sổ canary (Q045-6) | S045-14 B5 | lane R | số dư sau khôi phục khớp; checksum migration khớp | AT-28 |
| B11 | Đăng nhập về lõi phần còn lại: web, gỡ `modules/auth` (trừ `wp-sso.ts`), vé SSO, migration lõi 0023 | S045-23 | lane R | phép thử bảo mật ngang bằng | checklist 045 |
| B12 | Đổi chữ module sang cổng `ledger`; đổi tên `mua-hang-domain` | S045-7 | lane R | khi các dòng NT nhả tệp | checklist 045 |
| B13 | Canary ở `dev`; đổi `npm start`, `npm run dev`, entrypoint Docker, `kiem-nang-cap.sh`, job sang UAR; kiểm không chạy hai dispatcher | S045-15 B6 | lane R | NT-UAR-1 4 / 4 | `git grep` không còn `dist/main.js` ở lối mặc định |
| B14 | Hết cửa sổ lùi: gỡ `main.ts`, cờ `coreHealth` / `withAuth` | S045-15, S046-3 | lane R | NT-UAR-2 đạt | G6 |
| B15 | Gắn bộ phát hành vào GitHub Release thật; cài và nâng cấp từ máy sạch | S045-18 | lane R (người phát hành) | NT-UAR-5 đạt | SHA256SUMS, SBOM |

### C. App mỏng (P1, song song)

| # | Việc | Thuộc | Điều kiện |
|---|---|---|---|
| C1 | S046-5 còn lại (5c, 5d web, 5e) | S046-5 | ngoài cửa sổ đối soát |
| C2 | Hoàn tất đổi tên `@ketoan/*` | S046-17 | không tính giảm LOC |
| C3 | Bước 5 lượt D (DevTools, tạo site, lệnh `site`) | S046-15 | sau B6 |
| C4 | Web lên gói UI của lõi theo lát dọc | S046-9 | lõi phát hành gói UI |
| C5 | Tách T, phân hệ thành ModuleDef, đảo chủ 26 bảng | S046-10 | sau G6; diễn tập trên bản sao |
| C6 | Chốt Q046-5 (shim `core/*` xếp nhóm G) | Q046-5 | chủ dự án |

### D. Đo và bằng chứng

| # | Việc | Xong khi |
|---|---|---|
| D1 | Phân loại 1 052 dòng "?" trong `phan-loai.json` | `?` = 0 |
| D2 | Làm rõ nhóm "chưa chắc" 19 595 dòng, ưu tiên web C | số "chưa chắc" giảm, có lý do từng khối |
| D3 | Giải thích +816 dòng từ 08/12 đến 10/12 theo PR | bảng PR: xoá thật / chuyển sang lõi / keo mới / đổi nhóm / nghiệp vụ mới |
| D4 | Thêm cột like-for-like vào nhật ký 046 sau mỗi đợt | mỗi dòng nhật ký có số thô và số so được |
| D5 | Viết phép đếm "code lắp ráp" thành script, đo lại mốc 780 / 1 387 | số lặp lại được |
| D6 | Đo nền startup, p95, RSS trên đường cũ (≥ 5 lượt, cùng máy, cùng fixture), rồi trên UAR | trước B13 |
| D7 | Dùng khuôn báo cáo 8 dòng của chỉ đạo §8 trong nhật ký checklist sau mỗi PR merge | từ PR kế tiếp |

### E. Document × UIF × Item Serial

| # | Việc | Repo | Ai | Điều kiện |
|---|---|---|---|---|
| E1 | Đặc tả v1.1 vào `main`; ma trận chủ sở hữu lõi / app — **xong, §10.1** | bizcity-platform | chủ dự án, lane T | — |
| E2 | Lõi: `item_serials`, bộ phân giải, kiểm duy nhất, phạm vi tenant, sáu hồ sơ vàng; phát hành — **xong ở lõi (beta.15), §10.1** | open-silk | lane T, lane R phát hành | E1 |
| E3 | Đối chiếu sổ nợ UIF (8 so với 18) | open-ketoan | nhóm nghiệp vụ | S045-25 |
| E4 | Sáu test đường vàng trên lõi đã nâng; N/A có lý do cho `raw_material` | open-ketoan | nhóm nghiệp vụ | S045-25 |
| E5 | Chuyển 8 chỗ ghi thẳng sang `recordItemSteps` | open-ketoan | nhóm nghiệp vụ | ngoài cửa sổ đối soát; chạy lại B4b phần bị ảnh hưởng |
| E6 | Backfill serial 0223 / 0225 có bảng ánh xạ; báo cáo thẻ thiếu `item_id` — **thay bằng K1…K5, §10.3** | open-ketoan | nhóm nghiệp vụ | E2 phát hành; diễn tập trên bản sao |
| E7 | Kiểm `bizcity_doc_put` / `bizcity_doc_link`, trigger 0225 / 0227: tách phần chung và phần miền | open-ketoan | lane T (tài liệu) | E1 |

## 7. Roadmap

Xếp theo mốc và điều kiện, **không gán ngày** vì hai nút đầu vào chờ người. Ngày duy nhất có sẵn: hạn 2026-12-21 của S045-24.

```mermaid
flowchart LR
  M0[M0 Điều phối: A1–A5] --> M1[M1 B4a lượt 3 + B4c]
  M0 --> M2[M2 Fixture S045-4]
  M1 --> M3[M3 B4b + B4d = G4]
  M2 --> M3
  M3 --> M4[M4 B5 = G5 thật]
  M4 --> M5[M5 B6 canary, đổi mặc định]
  M5 --> M6[M6 Gỡ runtime cũ, G6, NT-UAR 5/5]
  M6 --> M7[M7 046: S046-10, web, đo 80k]
  M0 -.song song.-> L[Luồng lõi: E1, E2]
  L -.sau M3.-> E[E5, E6 phía app]
  M0 -.song song.-> K[Luồng đo: D1–D6]
```

| Mốc | Vào khi | Ra khi | Người chặn nếu trễ |
|---|---|---|---|
| M0 Điều phối | ngay | checklist khớp thực tế; S045-4 có người; đặc tả v1.1 có trên `main` | chủ dự án (A2, A4) |
| M1 B4a lượt 3 + B4c | M0-A1; H3 sửa | 0 hồi quy do UAR; tiêm lỗi 0 mất, 0 trùng | nhóm bán hàng (H3) |
| M2 Fixture | A2 | người ký xác nhận số dư mong đợi | người giữ fixture |
| M3 G4 | M1 + M2 | 0 lệch digest; AT-27; lane I kiểm | — |
| M4 G5 | M3 + bản sao ẩn danh | khôi phục khớp sổ; RPO / RTO có số | chủ dự án (dump) |
| M5 B6 | M4 + S045-23 + nền hiệu năng D6 | NT-UAR-1 4 / 4 trên `dev`; startup / p95 / RSS ≤ 110% | — |
| M6 Đóng 045 | hết cửa sổ lùi một bản | `main.ts` gỡ; NT-UAR-1…5 đạt; Release thật có bộ phát hành | — |
| M7 046 | M6 (cho S046-10); lõi có gói UI (cho S046-9) | các việc 046 đóng; LOC và độ thuần được đo, công bố; lệch đích có giải trình | open-silk (gói UI) |

Luồng lõi (E1, E2) và luồng đo (D1–D6) chạy từ M0, không chờ mốc nào. Phần app của Serial / UIF (E5, E6) vào sau M3, hoặc sớm hơn nếu chấp nhận chạy lại B4b.

## 8. Rủi ro

| # | Rủi ro | Dấu hiệu | Giảm bằng |
|---|---|---|---|
| 1 | S045-4 tiếp tục không có người | dòng CLAIMS không có commit | chủ dự án chỉ định lại trong M0; tách B1 (chụp bề mặt) cho lane R làm trước |
| 2 | Bằng chứng đối soát cũ đi vì `dev` nhận nhiều PR mỗi ngày | SHA trong bằng chứng khác SHA phát hành | cửa sổ đối soát; nhãn `STALE` |
| 3 | Số dư mong đợi tính bằng chính mã đang kiểm | fixture sinh bằng script gọi hàm ghi sổ | người giữ sổ viết tay; đối chiếu bộ kiểm chuẩn PHASE-020 |
| 4 | Đo nền hiệu năng sau khi đã gỡ đường cũ | không còn `main.ts` để so | D6 trước B13 |
| 5 | Làm đẹp số LOC bằng đổi nhóm, đổi tên | tổng giảm nhưng không có dòng xoá thật | bảng D3 tách năm loại |
| 6 | Serial / UIF chen vào giữa hai lượt đối soát | PR migration hoặc backfill vào `dev` trong cửa sổ | quy tắc A3 |
| 7 | Hai chủ migration khi đảo chủ 26 bảng | cùng bảng có ở hai nguồn | S046-10 sau G6; cơ chế "đã có" như Q046-7 |
| 8 | Mục tiêu 80 000 không tới vì gói UI lõi chưa có | S046-9 vẫn ⛔ | báo sớm; mốc bảo thủ 90 000 của chỉ đạo; ngưỡng đạt ≤ 88 089 (§10.2) |
| 9 | Hai lane cùng làm một việc điều phối | hai PR cùng sửa checklist | Q-70-2; một lane giữ A1 |

## 9. Câu hỏi cho chủ dự án

| ID | Câu hỏi | Đề xuất |
|---|---|---|
| Q-70-1 | Đặc tả `BIZCITY-DOCUMENT-UIF-CORE-TRANSFER-v1.1.md` đặt ở repo nào? | bizcity-platform `docs/standard/` (chuẩn), open-ketoan chỉ trỏ tới · **đã lưu tạm ở tệp 66** |
| Q-70-2 | Lane nào giữ vai điều phối 045–046 (cập nhật checklist, báo cáo §8)? | lane R, vì đang giữ S045-13…15 và là người phát hành |
| Q-70-3 | S045-4: @Thuy2k nhận, hay giao người khác? Lane R có được làm trước phần chụp MCP / sự kiện / job không? | giữ người ký là @Thuy2k (Q045-2); lane R làm phần chụp bề mặt |
| Q-70-4 | Chốt các ngưỡng runtime ngoài Q045-3 (CPU, ảnh Docker, phụ thuộc, thông lượng, build) và mục tiêu 100 000 đơn / ngày? | để là mục tiêu đo sau G6, không là điều kiện B6 |
| Q-70-5 | Bốn nhóm test đỏ có sẵn ở cả hai đường có chặn G4 không? | theo cách Q045-7: bảo mật chặn, nghiệp vụ ghi nợ có chủ |
| Q-70-6 | Chấp nhận quy tắc "cửa sổ đối soát" (PR migration / fixture / đường ghi sổ chờ trong lúc chạy B4b, B5)? | chấp nhận; cửa sổ ngắn, báo trước ở CLAIMS |
| Q-70-7 | Khi nào chủ dự án dump bản thật cho B5? | ngay sau M3, để B5 không chờ |
| Q-70-8 | "Đạt 80% mục tiêu" tính trên lượng phải giảm (≤ 88 089 dòng) hay trên con số cuối (≤ 100 000)? | trên lượng phải giảm (§10.2) · **chốt 10/12: đồng ý** |
| Q-70-9 | `item_serials`: chọn phương án A (lõi cấp ID, `assets` giữ hồ sơ tài sản, K1…K5) hay B (giữ ở open-ketoan tạm thời)? | A (§10.3) · **chốt 10/12: đồng ý** |

## 10. Bổ sung 10/12 sáng — chỉ đạo thêm của chủ dự án

<!-- [2026-12-10 08:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án 2026-12-10: gửi đặc tả v1.1; "mục tiêu 80 000 chỉ là tượng trưng, mục đích để UAR chính thức runtime, tối ưu được chỗ web-shell và UI framework. Đạt 80% mục tiêu là ok"; "lõi open-silk chưa có item_serials, kiểm tra open-ketoan có chưa? Có rồi thì phân tích nên để ở open-ketoan hay về open-core. Để ở open-ketoan cũng được" -->

Ba điều chủ dự án chốt hoặc hỏi thêm sau khi tài liệu này merge (#1216). Mục này **đè lên** các chỗ tương ứng ở §1, §3.2, §4.3, §4.4, §6 E và §8 rủi ro 8; các chỗ đó đã có dòng trỏ về đây.

### 10.1. Đặc tả v1.1 đã có trên `main`

Bản chủ dự án gửi được lưu nguyên văn ở [66-DAC-TA-CHUYEN-GIAO-DOCUMENT-UIF-v1.1](66-DAC-TA-CHUYEN-GIAO-DOCUMENT-UIF-v1.1.md). Q-70-1 coi như xong ở mức "có đường dẫn để trỏ"; việc chuyển bản chủ sang `bizcity-platform/docs/standard/` vẫn là đề xuất, chủ dự án quyết.

Lane R open-silk đã làm theo đặc tả này từ đêm 09/12, **trước** khi tài liệu 70 được viết xong, nên §1 điểm 6 và §4.3 của bản đầu đã cũ:

| Việc trong đặc tả | Đã có ở open-silk `main` `f48a51d2` | Bằng chứng |
|---|---|---|
| DU-00 ma trận sở hữu, số đo mốc, lộ trình sáu bước | `docs/phases/PHASE-005-KHUNG-UNG-DUNG-KHAI-BAO/33-CHUYEN-GIAO-DOCUMENT-UIF.md` | tài liệu, chưa đo lại ma trận Phase 040 |
| DU-I5 Item Serial ở lõi | migration lõi `0025_platform_item_serials.sql` (`item_serials` + `item_serial_lines`), SDK `itemSerials`, `recordSerialSteps`, `validateUnitTracking`, ADR-0017 | commit `0e9314d6`; Evidence Ledger ghi PASS bộ test `item-serials` |
| DU-I1 nạp `bizcity.item-lifecycle.json` ở lõi | `loadItemTypes`, `loadItemTypesFile`, SDK xuất hàm UIF | #582, #583 |
| Phát hành | `v0.8.0-beta.15` | #584, `b8caff10` |

Bảng E (§6) vì thế đổi: **E1 xong** (đặc tả có đường dẫn), **E2 xong ở lõi** (bảng, SDK, chống trùng, chặn bán hai lần, phạm vi tenant; còn sáu hồ sơ vàng chạy thật trên app). E6 thay bằng K1…K5 ở §10.3.

### 10.2. KPI LOC: 80 000 là mục tiêu tượng trưng, đạt 80% là đạt

**Mục đích thật của KPI**, theo lời chủ dự án: (1) UAR thành runtime chính thức; (2) web dùng web-shell và UI framework của lõi thay cho bản tự viết. LOC là thước đo phụ cho hai việc đó, không phải mục tiêu riêng.

**Cách tính "đạt 80%"** — **đã chốt 10/12 (Q-70-8)** <!-- [2026-12-10 08:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án 2026-12-10 "đồng ý đề xuất": chốt Q-70-8, Q-70-9 -->: tính trên **lượng phải giảm**, không trên con số cuối.

| | Dòng |
|---|---:|
| Mốc 08/12 | 120 443 |
| Mục tiêu tượng trưng | 80 000 |
| Lượng phải giảm | 40 443 |
| 80% lượng phải giảm | 32 354 |
| **Ngưỡng đạt** (mốc − 80%) | **≤ 88 089** |
| Đo 10/12 trên `dev` `e1c71170` | 121 259 |
| Còn phải giảm để chạm ngưỡng | 33 170 |
| Đo 10/12 23:00 trên `dev` `a7418149` (bảng đã bỏ `tools/lean-code/**`, `package-lock.json`) <!-- [2026-12-10 11:04 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-11: số đo cũ 149 140 tính nhầm sổ nợ Lean Code --> | 122 132 (tỷ lệ đạt 0% — hơn mốc 1 689) |

Ngưỡng 88 089 gần với mốc bảo thủ 90 000 mà chỉ đạo đã nêu, nên không đổi hướng đi; chỉ đổi cách chấm. Cách đọc khác ("80 000 ÷ 0,8 = 100 000") dễ hơn nhiều và gần như đạt chỉ bằng S046 còn lại; tôi không chọn vì nó không buộc phải làm web-shell.

**Hệ quả cho checklist:**

- Thứ tự ưu tiên giữ nguyên: đường găng 045 (UAR chính thức, G6) trước; trong 046, **S046-9 (web lên web-shell / UI framework của lõi) là việc mang KPI**, vì C ở web 21 264 dòng là khối lớn nhất còn lại (§4.4).
- Báo cáo sau mỗi PR (§8 của chỉ đạo) ghi thêm hai cột: "tỷ lệ đạt = lượng đã giảm ÷ 40 443" và "đã qua web-shell: số màn / tổng màn". Chưa có số màn thì ghi "chưa đo", không ước.
- Rủi ro 8 (§8) giảm: thiếu gói UI lõi vẫn chặn S046-9, nhưng ngưỡng đạt thấp hơn 8 089 dòng so với bản đầu.
- §3.2 giữ nguyên: KPI LOC không chặn đóng PHASE-045; ngược lại `start:uar` chạy được không đủ để đóng.

### 10.3. `item_serials`: open-ketoan có gì, nên để ở đâu

**Open-ketoan có định danh từng chiếc, nhưng không có bảng `item_serials` riêng.** Đọc trên `main` `a0c76a66` và `dev` `c3e0c04e` (hai nhánh giống nhau ở phần này):

| Thứ | Ở đâu | Ghi chú |
|---|---|---|
| `assets.seri_item_id` | migration 0223 | ULID, `DEFAULT bizcity_ulid()`, `NOT NULL`, duy nhất; sinh lại cho mọi thẻ cũ |
| `assets.track_mode` | 0223 | `unit` / `quantity`; `quantity` không sinh mã từng cái |
| `seri_item_id` ở `asset_events`, `asset_depreciations`, `asset_allocations` | 0223 | điền từ thẻ cha bằng trigger `bizcity_asset_child_seri` |
| Phiếu tài sản ở sổ chứng từ chung mang `seri` từng dòng | 0225 (`bizcity_doc_put_asset`) | |
| Mua hàng khai mã thẻ trên dòng | `modules/mua-hang/domain/src/engine.ts` | |
| Lô hàng | `item_lots`, `inventory_lot_moves` (0098) | theo lô, không theo chiếc |
| Kế hoạch đổi tên `assets` thành `item_serials` + `item_serial_events` | `docs/nghiep-vu/48` §3 | **chưa làm**; ADR-0017 của lõi đã loại phương án này |

Nghĩa là định danh vật lý hiện nằm trong **bảng nghiệp vụ tài sản có cột kế toán** (nguyên giá, TK, khấu hao). Dữ liệu chạy thử 08/12 (tài liệu 48 §2): 784 thẻ, mọi thẻ `quantity = 1`, 0 thẻ gắn `item_id`.

**Ba phương án:**

| | A. Theo ADR-0017: lõi cấp ID, `assets` giữ hồ sơ tài sản (đề xuất) | B. Giữ ở open-ketoan: `assets` tiếp tục cấp ID | C. Đổi tên `assets` thành `item_serials` (tài liệu 48 §5) |
|---|---|---|---|
| Đúng đặc tả v1.1 §I5, §11 | có | không ("do OpenSilk sở hữu") | không (§I5.4 cấm "bê `assets` sang core bằng đổi tên") |
| Số nơi cấp ID sau khi nâng ghim beta.15 | 1 (sau K3) | **2**: 0025 của lõi luôn chạy trên CSDL app, bảng có sẵn dù app không dùng | 1 nhưng bảng lõi mang cột kế toán |
| Hàng hoá trong kho, app khác (kiot, cake…) dùng lại | được, qua SDK | không; mỗi app tự dựng | không |
| Chặn bán / cấp hai lần, chống trùng số hãng, truy đơn vị ↔ dòng | có sẵn ở lõi (`recordSerialSteps`, `item_serial_lines`) | phải tự viết ở app | phải viết lại |
| Đổi số liệu kế toán | không (K1…K4 chỉ thêm; K5 đối soát) | không | rủi ro cao |
| Việc phải làm ở open-ketoan | K1…K5, nhỏ: 784 thẻ chép 1:1, giữ nguyên ID | không làm gì bây giờ; trả nợ sau | lớn |
| Cổng G-SERIAL1 của đặc tả (0 ID cạnh tranh) | đạt sau K3 | đỏ mãi | — |

**Đã chốt 10/12: phương án A (Q-70-9).** "Để ở open-ketoan cũng được" đúng về mặt nghiệp vụ hôm nay, nhưng từ lúc open-ketoan nâng ghim lên beta.15 thì bảng `item_serials` của lõi **đã có trên CSDL app** (migration lõi chạy cho mọi app). Giữ `assets` làm nơi cấp ID khi đó nghĩa là hai bảng cùng định danh một chiếc máy — đúng điều đặc tả và ADR-0017 cấm. Chi phí của A thấp vì dữ liệu thật đơn giản (thẻ nào cũng một cái, chưa thẻ nào gắn mặt hàng).

**Phần ở lại open-ketoan (không chuyển):** bảng `assets` và ba bảng con, nguyên giá, TK, khấu hao, phân bổ, `asset_categories`, hàm `bizcity_doc_put_asset`, `track_mode` ở mặt hàng (`products`), quyết định khi nào sinh đơn vị (lúc nhập kho / nghiệm thu, Q-SER-1). Lõi chỉ giữ định danh + truy vết.

**Nếu chủ dự án vẫn chọn B:** chấp nhận được **tạm thời**, với ba điều kiện: không nâng ghim lên beta.15 hoặc ghi rõ `item_serials` lõi bỏ trống ở open-ketoan; ghi G-SERIAL1 là nợ có chủ; không viết thêm mã chặn bán hai lần / chống trùng ở app (sẽ phải xoá khi chuyển).

**Các bước (từ ADR-0017 §3, mỗi bước một PR open-ketoan theo R-FLOW):**

| Bước | Việc | Ai làm (đề xuất) | Khoá với đường găng 045 |
|---|---|---|---|
| K1 | Nâng ghim lõi `dev` lên beta.15; 0025 chạy (chỉ thêm bảng) | lane R (phát hành, đang giữ việc nâng ghim) | sau khi chốt bản lõi dùng cho B4b; không đổi ghim giữa hai lượt đối soát |
| K2 | Migration app: chép `assets.seri_item_id` sang `item_serials` giữ nguyên ID; thẻ chưa gắn mặt hàng để `item_id` trống (cách ly); `quantity` không chép; khoá ngoài `NOT VALID` | nhóm nghiệp vụ tài sản (Thủy) | ngoài cửa sổ đối soát (Q-70-6); diễn tập trên bản sao CSDL |
| K3 | Bỏ `DEFAULT bizcity_ulid()` ở `assets.seri_item_id`; thẻ mới lấy ID từ `itemSerials.register` | nhóm nghiệp vụ tài sản | như K2 |
| K4 | Phiếu tài sản / mua / kho ghi bước qua `recordSerialSteps`; `asset_events` giữ payload tài sản | nhóm nghiệp vụ tài sản | ngoài cửa sổ; chạy lại B4b phần tài sản |
| K5 | Đối soát trước / sau: số thẻ, tổng nguyên giá, khấu hao từng kỳ, phân bổ, phiếu `tai-san.*` ở HT18 khớp tuyệt đối; 0 thẻ `unit` thiếu dòng `item_serials` | nhóm kiểm thử | là bằng chứng G-SERIAL1 |

Tài liệu 48 §3, §5 cần một dòng ghi "phương án đổi tên đã được thay bằng ADR-0017" — việc của người giữ tài liệu 48, không sửa ở PR này. Tài liệu này **không** cấp phép xoá dữ liệu tài sản nào (đặc tả §I5.4).

### 10.4. Bàn giao từ bản nháp UIF-K2 (cho dòng "ADR-0017 · K2 + K3")

<!-- [2026-12-10 04:14 PM Johnny Chu - Chu Hoàng Anh] UIF-K2 — bàn giao: phiên này dừng K2 vì trùng việc với dòng ADR-0017 · K2 + K3 (#1246, vào main trước) — R-FLOW-3 -->

Phiên này nhận K2 theo lời chủ dự án ("làm luôn c") nhưng dòng **ADR-0017 · K2 + K3** đã vào `main` trước 17 giây (#1246 lúc 08:57:32Z, #1247 lúc 08:57:49Z). Theo R-FLOW-3, K2 thuộc dòng đó; bản nháp này **không đẩy**, đã trả chỗ. Những điều đã đo trên `dev` `81a82144` (lõi beta.15), để người làm K2 + K3 khỏi đo lại:

| # | Điều đã đo | Hệ quả cho K2 / K3 |
|---|---|---|
| 1 | `runLast` có hiệu lực nằm ở `packages/ketoan-legacy/src/index.ts` (`ketoanMigrationHooks`, nhận nhãn lõi `platform` **và** `core`), không phải `ketoanLegacyHooks` trong `migrate-hooks.ts`. Chỉ khai ở `migrate-hooks.ts` thì `setupTenant()` của test chạy 0229 **trước** lõi 0025 ⇒ `item_serials` chưa có. | Khai tệp app phải áp sau lõi ở **cả hai** chỗ (hoặc cho `index.ts` đọc chung một danh sách). Danh sách `runLast` giữ thứ tự theo tên tệp nên 0025 < 0229 là đủ. |
| 2 | Thẻ `track_mode = 'quantity'` vẫn có `seri_item_id` (`DEFAULT bizcity_ulid()`, 0223) nhưng **không** được có dòng `item_serials` (không serial giả). | Khoá ngoại `assets (tenant_id, seri_item_id) → item_serials` (kể cả `NOT VALID`) chặn tạo thẻ `quantity` mới — cần cột sinh / điều kiện riêng, hoặc chỉ ràng buộc khi `track_mode = 'unit'` bằng trigger. |
| 3 | Mã thẻ (`assets.code`) không có khuôn; mã tem của lõi đòi `^[A-Za-z0-9_./:-]{1,64}$`. Mã có dấu cách / chữ có dấu (API nhận được) sẽ làm hỏng câu chép. | Chép `code` chỉ khi hợp khuôn, không thì để trống (mã thẻ vẫn ở `assets.code`). |
| 4 | Dòng giữ chỗ K2 + K3 ghi "chép thẻ `unit` **có mặt hàng**". Dữ liệu chạy thử (tài liệu 48 §2): 784 thẻ, **0** thẻ gắn mặt hàng. | Nếu chỉ chép thẻ có mặt hàng thì gần như không thẻ nào có dòng, và bất biến K5 "0 thẻ `unit` thiếu dòng `item_serials`" không đạt. ADR-0017 K2 cho `item_id` trống (cách ly) — đề nghị chép cả thẻ chưa gắn mặt hàng. |
| 5 | `bizcity_tenant_visible` (0041) cho qua khi kết nối chưa gắn đơn vị ⇒ migration chép được dù `item_serials` bật FORCE RLS. Vai `ketoan_app` có quyền ghi bảng lõi nhờ quyền mặc định ở 0032. | Không cần `GRANT` hay `SECURITY DEFINER` thêm. |
| 6 | Khoá ngoại `item_serials (tenant_id, item_id) → items` dùng được: `items` có `UNIQUE (tenant_id, item_id)` (0065). | — |

Bản nháp (migration 0229 chép thẻ `unit` giữ nguyên ID + trigger cầu tạm tới K3 + test 7 ca) chỉ nằm ở máy của phiên này, không trên GitHub; người làm K2 + K3 cần thì hỏi chủ dự án. Test của bản nháp **chưa chạy xong** (dừng ở lỗi mục 1), nên không có số đạt / hỏng để báo.

## Nhật ký

- 2026-12-10 00:38: <!-- [2026-12-10 12:38 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — tài liệu 70: phân tích chỉ đạo 10/12 --> lập tài liệu. Đã kiểm: SHA ba repo, lõi ghim, lối khởi động, B4-PARITY §2, CLAIMS, sổ nợ UIF, số đo LOC trên `dev` `e1c71170`. Chưa kiểm: chạy test, benchmark, bảng điểm Trust, nguyên nhân +816 dòng.
- 2026-12-10 08:40: <!-- [2026-12-10 08:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — bổ sung §10 --> thêm §10 theo chỉ đạo thêm của chủ dự án: lưu đặc tả v1.1 (tệp 66), KPI LOC "đạt 80%" (ngưỡng ≤ 88 089), phân tích `item_serials` (open-ketoan có `assets.seri_item_id` 0223 / 0225, chưa có bảng riêng; lõi đã có 0025 ở beta.15) và đề xuất phương án A. Đánh dấu "đã cũ" ở §1, §4.3, §4.4, §6 E, §8. Đã kiểm: open-silk `main` `f48a51d2`, open-ketoan `main` `a0c76a66` / `dev` `c3e0c04e`. Chưa chạy test.
- 2026-12-10 08:50: <!-- [2026-12-10 08:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chủ dự án 2026-12-10 "đồng ý đề xuất": chốt Q-70-8, Q-70-9 --> chủ dự án "đồng ý đề xuất" ⇒ Q-70-8: ngưỡng đạt KPI LOC ≤ 88 089 dòng (80% lượng phải giảm từ mốc 120 443); Q-70-9: phương án A — `seri_item_id` do lõi cấp (`item_serials` 0025), `assets` giữ hồ sơ tài sản, chuyển theo K1…K5 của ADR-0017. Mỗi bước K vẫn đi bằng dòng giữ chỗ riêng (R-FLOW), ngoài cửa sổ đối soát. Chưa mở việc nào.
- 2026-12-10 16:14: <!-- [2026-12-10 04:14 PM Johnny Chu - Chu Hoàng Anh] UIF-K2 — §10.4 bàn giao --> thêm §10.4: phiên này dừng K2 (trùng dòng ADR-0017 · K2 + K3, vào `main` trước), bàn giao sáu điều đã đo cho người làm K2 + K3.
