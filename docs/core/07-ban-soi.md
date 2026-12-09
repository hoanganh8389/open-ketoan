# 07 · Bàn soi (Inspector): bấm "trace lỗi" là thấy ngay lượt đó chạy ra sao

<!-- [2026-12-08 11:39 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — phân tích Bàn soi của open-silk đã làm tới đâu, vì sao open-ketoan chưa bật, cách bật bốn bước và nút "Mở Bàn soi" từ khay Mã tra cứu -->

> **Chủ chốt 2026-12-08:** chọn **cách A** ở bước 4, và Bàn soi **bật mặc định** cho mọi app viết trên Open Silk (open-silk phục vụ dev viết code). Lõi làm ở open-silk `S006-I5-4` (nhánh `feat/s006-i5-4-ban-soi-mac-dinh`); open-ketoan dùng được khi lane R phát hành bản lõi có S006-I5-4. Các bước dưới đã viết theo bản đó. <!-- [2026-12-09 12:07 AM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — chủ chốt 2026-12-08: cách A; Bàn soi bật mặc định cho mọi app trên Open Silk -->

> **Trạng thái 2026-12-09:** bước 2 đã vào `main` (#1146), chưa vào `dev`. Bước 3–4 **chờ hai việc của lane R**:
> 1. open-silk phát hành `0.8.0-beta.13` (PR open-silk #541). Bản này có S006-I5-4: bật mặc định, `openInspector()`, `OpenSilkFooter` gắn sẵn thanh.
> 2. S046-17 trả chỗ `package.json`, `apps/web/package.json`, `package-lock.json` (đang làm, đổi tên gói sang `@ketoan/*`).
>
> Người nâng lõi lên beta.13 nên gắn luôn `@bizcity/web-shell` (mục bước 3 dưới), để bước 3–4 chỉ còn sửa mã `apps/web`. <!-- [2026-12-09 08:09 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — trạng thái sau bước 2; bước 3–4 chờ beta.13 và S046-17 -->

**Người đọc:** dev viết module / app trong open-ketoan, và AI agent sửa lỗi trong repo này.
**Đo trên:** open-ketoan `origin/main` @ `a69718e` · open-silk `origin/main` @ `f9be270`, bản phát hành open-ketoan đang dùng: `v0.8.0-beta.11`.
**Nguồn chuẩn ở lõi:** open-silk [ADR-0006](https://github.com/hoanganh8389/open-silk/blob/main/docs/adr/ADR-0006-ban-soi.md), [PHASE-006](https://github.com/hoanganh8389/open-silk/tree/main/docs/phases/PHASE-006-BAN-SOI/) (README, CHECKLIST, 40-HOAN-THIEN-LANE-I), mockup [ban-soi.html](https://github.com/hoanganh8389/open-silk/blob/main/docs/ui/mockup-src/ban-soi.html) (khung i1…i5).

---

## 1. Bàn soi là gì, khác Bàn điều tra thế nào

Bàn soi trả lời: *"yêu cầu tôi vừa bấm chạy thế nào?"* — action nào, bao nhiêu câu SQL, câu nào lặp (nghi N+1), câu nào do **tệp:dòng** nào gọi, đệm trúng / trượt, sự kiện nào ra hộp thư đi, lỗi mã gì. Dữ liệu nằm **trong bộ nhớ tiến trình API** (tối đa 200 lượt, mất khi khởi động lại), không cần Tempo / Loki.

| | Bàn điều tra (PHASE-019, đã có ở open-ketoan) | Bàn soi (lõi open-silk) |
|---|---|---|
| Câu hỏi | hôm qua có chuyện gì, ở đơn vị nào | lượt tôi vừa bấm chạy thế nào |
| Nguồn | Tempo, Loki, Prometheus | bộ đệm vòng trong tiến trình |
| SQL | loại câu + bảng | câu đã chuẩn hoá (không giá trị), dấu vân, nơi gọi, số lần lặp |
| Quyền | `devtools:read` | `devtools:read` (không thêm quyền) |
| Nối nhau | cùng `traceId` | cùng `traceId` |

Bàn soi **không thay** Bàn điều tra. Khay Mã tra cứu giữ cả hai nút.

## 2. Lõi đã làm tới đâu (open-silk)

Bản `v0.8.0-beta.11` mà open-ketoan đang cài **đã có đủ phần lõi**:

| Phần | Trạng thái ở lõi | Ở đâu |
|---|---|---|
| Thu span + SQL đã che, gom trùng, nghi N+1, nơi gọi | ☑ | `@bizcity/platform/inspect/collector`, `.../inspect/sql` |
| Action đọc `core.inspect.traces · trace · links · pack · caches` (REST + MCP, `devtools:read`, cô lập theo đơn vị) | ☑ | `@bizcity/platform/inspect/actions` (`INSPECTOR_ACTIONS`) |
| Chế độ `sampled` cho bản chạy thật + action ghi `core.inspect.sample`; `INSPECTOR=dev` bị cấm khi `NODE_ENV=production` | ☑ | `config/env.ts` của lõi |
| Gói truy vết `bizcity_trace_pack@1` (đã tự quét: không email / số điện thoại / token) | ☑ | `core.inspect.pack` |
| `createServer` (UAR) tự gắn các action **đọc** của Bàn soi | ☑ (AT-26) | `@bizcity/server`, tắt bằng `inspectorActions: false` |
| Thanh + bảng 6 thẻ (Tổng quan · Lỗi · SQL · Action · Sự kiện · Đệm), 4 trạng thái, điện thoại | ☑ (chạy thật trên app mẫu, self-check Edge 8 / 8) | `@bizcity/web-shell`: `InspectorBar`, `InspectorStyles`, `registerInspectorBar` |
| Self-check trình duyệt chỉ đọc | ☑ | open-silk [ban-soi.selfcheck.js](https://github.com/hoanganh8389/open-silk/blob/main/docs/tools/ban-soi.selfcheck.js) |
| **Mở thanh ở đúng một `traceId` từ ngoài** (nút "trace lỗi") | ☐ **chưa có** | xem §5 — cần lane I của open-silk |
| Span yêu cầu HTTP ở máy chủ lõi · `doc_ref` ⇒ chứng từ · đồng bộ / epoch | ⛔ chờ lane R / T | CHECKLIST PHASE-006 (I6-3, I4-2, I4-3) |

## 3. Vì sao open-ketoan chưa bật được (bốn chỗ hở)

| # | Chỗ hở | Bằng chứng trên `main` | Hệ quả |
|---|---|---|---|
| H1 | Chưa đặt `INSPECTOR` (mặc định rỗng = tắt). Nếu `.env` có `OTEL_SDK_DISABLED=true` thì lõi không tạo span ⇒ Bàn soi luôn rỗng. | không có dòng `INSPECTOR` nào trong `apps/api`, `.env.example` | `core.inspect.traces` trả `enabled:false`; thanh tự ẩn |
| H2 | Đường khởi động mặc định `npm start` = `main.ts` → `buildApp()` **không** gắn `INSPECTOR_ACTIONS`. Chỉ đường thử `main-uar.ts` (`createServer`) mới tự gắn. | `git grep INSPECTOR origin/main -- apps/api/src` = 0 dòng | `/api/v1/system/inspect/traces` (GET) ⇒ **404** |
| H3 | `apps/web` **không** phụ thuộc `@bizcity/web-shell` (chỉ có `@bizcity/ui-kit`). | `apps/web/package.json`; PHASE-045 doc 60 §3 ghi rõ | không có thanh Bàn soi để mở |
| H4 | Khay Mã tra cứu (`MaTraCuu.tsx`) chỉ có nút "Mở trong Bàn điều tra" → `/dev/tra-ma` (Tempo / Loki). Không có nút mở Bàn soi, và lõi chưa cho mở thanh ở một `traceId` cho trước. | `apps/web/src/components/MaTraCuu.tsx:90` | bấm "trace lỗi" không ra màn như mockup i1 / i3 |

Phần thu dữ liệu **không** hở: `apps/api/src/core/tracing.ts` và `apps/api/src/db/client.ts` chỉ chuyển tiếp sang `@bizcity/platform/core/tracing` và `@bizcity/platform/db/client`, nên bộ thu của lõi nghe được span và câu SQL của open-ketoan ngay khi bật.

## 4. Bật trong bốn bước

Mỗi bước một PR nhỏ, theo R-FLOW (giữ chỗ ở `docs/phases/CLAIMS.md` trước).

### Bước 1 · Môi trường (máy dev)

Từ bản lõi có S006-I5-4: **không cần đặt gì**. `INSPECTOR` trống / không đặt ⇒ lõi tự bật `dev` khi `NODE_ENV=development` (mặc định của máy dev), và tắt khi `test` / `production`. Muốn tắt trên máy dev: `INSPECTOR=off`. Bản lõi cũ hơn (≤ `0.8.0-beta.12`) thì đặt tay:

```dotenv
# apps/api/.env — CHỈ máy dev / máy thử. Lõi từ chối INSPECTOR=dev khi NODE_ENV=production.
INSPECTOR=dev
# INSPECTOR_DUP_MIN=3        # ngưỡng gắn nhãn "câu trùng" (mặc định 3)
# KHÔNG đặt OTEL_SDK_DISABLED=true — tắt SDK là tắt luôn span, Bàn soi rỗng.
# Không cần OTEL_EXPORTER_OTLP_ENDPOINT: không đặt thì span không gửi đi đâu, Bàn soi vẫn nghe tại chỗ.
```

Bản chạy thật dùng `INSPECTOR=sampled` rồi bật cờ có hạn giờ bằng `/api/v1/system/inspect/sample` (POST) (≤ 20 %, 1…60 phút, mỗi lần bật / tắt ghi bằng chứng). Chế độ này **không giữ câu SQL và nơi gọi** — chỉ dấu vân, loại câu, bảng. Thêm dòng `INSPECTOR=` (để trống, có chú thích) vào `.env.example`.

### Bước 2 · Máy chủ: gắn action đọc

Đường `main-uar.ts` đã tự gắn — không làm gì. Đường mặc định `buildApp()` / `assembleApp()` gắn một lần, **sau** lớp xác thực, cùng chỗ đang `mountActions` các action hệ thống:

```ts
// apps/api/src/app.ts — trong assembleApp, chỉ khi app KHÔNG chạy qua createServer (tránh gắn trùng đường dẫn)
import { INSPECTOR_ACTIONS } from '@bizcity/platform/inspect/actions';
// Chỉ action ĐỌC, giống createServer (AT-26). Action ghi core.inspect.sample chỉ gắn khi cần chế độ sampled ở bản thật.
mountActions(scope, INSPECTOR_ACTIONS.filter((a) => a.effect === 'read'));
```

Bàn soi tắt thì các route vẫn trả `200 + enabled:false` (không lỗi), nên gắn luôn là an toàn. Kiểm: `/api/v1/system/inspect/traces` (GET) với người có `devtools:read` ⇒ 200; không phiên ⇒ 401.

Test cần có (Postgres thật, theo mẫu open-silk [at26-inspector.test.mjs](https://github.com/hoanganh8389/open-silk/blob/main/packages/server/test/at26-inspector.test.mjs)): không phiên ⇒ 401 · chủ đơn vị ⇒ 200 · `…/inspect/sample` (POST) ⇒ 404 · đơn vị A không đọc được trace của đơn vị B.

### Bước 3 · Giao diện: gắn thanh Bàn soi

```jsonc
// package.json GỐC — chỉ gốc ghim bản lõi (S045-17, scripts/kiem-ghim-loi.mjs); CÙNG bản với @bizcity/platform
"@bizcity/web-shell": "https://github.com/hoanganh8389/open-silk/releases/download/v0.8.0-beta.13/bizcity-web-shell-0.8.0-beta.13.tgz"

// apps/web/package.json — khai peer, không ghim URL
"peerDependencies": { "@bizcity/module-sdk": "*", "@bizcity/web-shell": "*" }
```

<!-- [2026-12-09 08:09 PM Johnny Chu - Chu Hoàng Anh] BAN-SOI-OKT — bước 3 ghim ở package.json gốc + peer ở apps/web (S045-17), bản beta.13 -->

Thanh chỉ đọc qua một hàm `call(actionId, input)`. apps/web chưa dùng action-client của web-shell, nên viết một bộ chuyển nhỏ đi qua `api` sẵn có (cùng token phiên, cùng khay Mã tra cứu như mọi lời gọi khác). `api.get` đã bóc `data`; thanh nhận được cả hai dạng:

```tsx
// apps/web/src/features/system/banSoiCall.ts
import { api } from '../../lib/api';
const T = '/api/v1/system/inspect/traces';
const enc = encodeURIComponent;
export const banSoiCall = (id: string, input: Record<string, unknown>): Promise<unknown> => {
  switch (id) {
    // getQuiet: thiếu quyền (403) thì thanh tự hiện "Cần quyền", không bật khay Mã tra cứu
    case 'core.inspect.traces': return api.getQuiet(T, { limit: Number(input.limit ?? 20) });
    case 'core.inspect.trace':  return api.get(`${T}/${enc(String(input.traceId))}`);
    case 'core.inspect.links':  return api.get(`${T}/${enc(String(input.traceId))}/links`);
    case 'core.inspect.caches': return api.get('/api/v1/system/inspect/caches');
    default: return Promise.reject({ code: 'NOT_FOUND', message: `Bàn soi không gọi ${id}` });
  }
};
```

Từ bản lõi có S006-I5-4, **chân trang chung `OpenSilkFooter` gắn sẵn thanh** (luật chân trang chung của lõi: mọi app đã phải có chân trang này). open-ketoan chỉ đặt chân trang chung ở cuối khung:

```tsx
// apps/web/src/layout/… — một lần cho cả app
import { OpenSilkFooter } from '@bizcity/web-shell/footer';
<OpenSilkFooter call={banSoiCall} />   // banSoiCall cần thêm nhánh 'core.meta.about' cho số phiên bản
```

Thanh tự ẩn khi Bàn soi tắt, máy chủ chưa gắn `core.inspect.*`, hoặc người dùng không có `devtools:read` — không cần `can(...)` bọc ngoài, không cần `InspectorStyles` (thanh tự mang CSS). Một trang chỉ một thanh. Muốn đặt thanh chỗ khác: `<OpenSilkFooter call={…} inspector={false} />` rồi tự đặt `<InspectorBar call={…} />`.

`api.get` / `api.getQuiet` theo `apps/web/src/lib/api.ts` @ `a69718e`; đọc lại tệp đó lúc làm.
Bàn soi tắt ⇒ thanh không vẽ gì (lõi lo). Phím: `Ctrl+\`` mở / đóng, `Esc` đóng.

### Bước 4 · Nút "Mở Bàn soi" ở chỗ báo lỗi

Đây là việc người dùng thấy: lỗi hiện ở khay Mã tra cứu (`MaTraCuu.tsx`), dòng lỗi có `traceId` ⇒ thêm nút **Mở Bàn soi** cạnh nút "Mở trong Bàn điều tra", chỉ hiện khi: có `traceId` · người dùng có `devtools:read` · Bàn soi đang bật (`core.inspect.traces` trả `enabled:true`). Bấm ⇒ thanh mở ở **đúng lượt đó**, thẻ **Lỗi** (mockup i3) nếu lượt có lỗi, thẻ **Tổng quan** (i1) nếu không.

Chủ chọn **cách A** (2026-12-08). Lõi (S006-I5-4) cho:

- URL `?soi=<traceId>&soi_the=<thẻ>` — thẻ: `overview` · `errors` · `sql` · `actions` · `events` · `cache`; F5 / mở tab mới vẫn về đúng lượt, Back đóng bảng (R-ROUTE);
- `openInspector(traceId, tab?)` (đẩy lịch sử + báo thanh mở) và `inspectorHref(traceId, tab?)` (cho `<a href>`), từ `@bizcity/web-shell/inspector-bar`;
- bỏ trống thẻ ⇒ thẻ Lỗi nếu lượt có lỗi, không thì Tổng quan.

Nút ở `MaTraCuu.tsx`, cạnh "Mở trong Bàn điều tra":

```tsx
import { openInspector } from '@bizcity/web-shell/inspector-bar';
{can('devtools:read') && e.traceId && (
  <button type="button" className="btn btn-xs" onClick={() => openInspector(e.traceId!)}>Mở Bàn soi</button>
)}
```

Bảng so sánh lúc chưa chốt (giữ để biết vì sao):

| | Cách | Được | Mất |
|---|---|---|---|
| **A (chủ chọn)** | Xin lane I open-silk thêm vào web-shell: thanh đọc tham số URL `?soi=<traceId>&soi_the=loi` (R-ROUTE: F5 vẫn ở đúng lượt) **và** hàm `openInspector(traceId, tab?)` cho nút bấm. open-ketoan chỉ cần nút `navigate('?soi=…')`. | đúng một nguồn, mọi app (open-cake, open-kiot) dùng chung | chờ một bản phát hành lõi |
| B (bỏ) | Nút gọi `core.inspect.trace` + `core.inspect.links` rồi mở `ActionSheet` chứa `<InspectorBar call={banSoiCall} initial={{ enabled: true, detail, links, traces: [detail], open: true, tab: 'errors' }} />` | làm ngay được | ảnh tĩnh của một lượt: không bước ◀ ▶, không đọc lại; phải gỡ khi có A |

Lượt cũ đã bị đẩy khỏi bộ đệm (giữ 200 lượt) ⇒ lõi trả lỗi `INSPECTOR_TRACE_GONE` và thanh hiện khung lỗi i4 ("Mở lượt mới nhất"). Lượt của lời gọi `core.inspect.*` không bao giờ được thu.

## 5. Việc của ai

| Việc | Ai | Ghi chú |
|---|---|---|
| Bàn soi bật mặc định + `?soi=` + `openInspector()` + chân trang gắn sẵn thanh | lane I của open-silk | S006-I5-4, CHECKLIST PHASE-006 |
| Bước 2 (gắn action đọc ở `buildApp`), bước 3 (`@bizcity/web-shell` + `OpenSilkFooter`), bước 4 (nút trong `MaTraCuu.tsx`) | open-ketoan | sau khi giữ chỗ CLAIMS, trên bản lõi có S006-I5-4 |
| Nâng bản lõi khi A phát hành | lane R của open-silk (người phát hành duy nhất) | open-ketoan đổi URL `.tgz` cả `platform` lẫn `web-shell` cùng lúc |
| Span yêu cầu HTTP, chứng từ ⇒ phiên bản, đồng bộ / epoch trên Bàn soi | lane R / T của open-silk | chưa có; thẻ tương ứng hiện "chờ" |

## 6. Nghiệm thu (bốn lớp)

| Lớp | Câu hỏi | Bằng chứng |
|---|---|---|
| Đĩa | Mã có, đúng bản lõi? | `package.json` gốc ghim `platform`, `server`, `web-shell` cùng một bản có S006-I5-4 (`v0.8.0-beta.13` trở lên); `node scripts/kiem-ghim-loi.mjs` đạt |
| Lõi | Lời gọi thật qua HTTP + quyền + Postgres? | test máy chủ ở bước 2, không SKIP |
| Chạy | Bấm một màn (vd duyệt chứng từ) ⇒ lượt hiện trên thanh, có nhóm SQL | ảnh chụp đúng URL, `INSPECTOR=dev` |
| Trình duyệt | Người vận hành dán một lệnh vào DevTools | chép [ban-soi.selfcheck.js](https://github.com/hoanganh8389/open-silk/blob/main/docs/tools/ban-soi.selfcheck.js) của open-silk sang thư mục docs/tools mới của open-ketoan (bỏ phần `vi-du-key` của app mẫu); bảng PASS / FAIL / SKIP; Bàn soi tắt ⇒ mọi dòng SKIP, không bao giờ PASS |

Ca phải chạy được: tạo một lỗi khoá kỳ (`PERIOD_LOCKED`) ⇒ khay Mã tra cứu có dòng lỗi ⇒ **Mở Bàn soi** ⇒ thẻ Lỗi hiện mã, cách sửa, span `db SELECT period_locks` và tệp:dòng — đúng như mockup i3.

## 7. Lỗi thường gặp

| Thấy | Nguyên nhân | Sửa |
|---|---|---|
| Không có thanh | `INSPECTOR` rỗng / `off`, hoặc người dùng thiếu `devtools:read`, hoặc chưa làm bước 3 | bước 1, cấp quyền ở Cài đặt › Vai & quyền |
| `…/inspect/traces` 404 | chạy đường `npm start` mà chưa làm bước 2 | bước 2 |
| Thanh hiện "Chưa có lượt nào trong bộ đệm" | API vừa khởi động lại, hoặc `OTEL_SDK_DISABLED=true` | bấm một màn rồi "Đọc lại"; bỏ `OTEL_SDK_DISABLED` |
| API không khởi động, báo `INSPECTOR=dev bị cấm ở bản thật` | đặt `INSPECTOR=dev` cùng `NODE_ENV=production` | dùng `INSPECTOR=sampled` |
| Lỗi không có `traceId` trong khay | truy vết tắt (`OTEL_SDK_DISABLED=true`) | bỏ biến đó; `requestId` vẫn dùng được cho Bàn điều tra |
| Câu SQL không có giá trị | đúng thiết kế: lõi chuẩn hoá trước khi giữ | xem gói truy vết `core.inspect.pack` nếu cần gửi cho người / AI sửa lỗi |
