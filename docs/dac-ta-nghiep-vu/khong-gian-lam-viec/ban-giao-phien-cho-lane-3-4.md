<!-- [2026-12-23 11:08 PM Võ Hoàng] H2 — bàn giao cách dùng phiên làm việc cho lane 3 (BL-25, BL-27) và lane 4 (hàng đợi): hook usePhienLamViec, ví dụ trên app, hợp đồng khối, phần BLOCKED (đóng góp) -->
# Bàn giao: dùng phiên làm việc (ghế · phạm vi) cho lane 3 và lane 4

> Trạng thái: **bản làm việc trên nhánh máy `local/ban-giao-phien`** (chưa đẩy). Theo R-FLOW-7, khác `main` thì `main` thắng.
> Người nhận: **Thủy** (lane 3 — BL-25 bàn làm việc, BL-27 chứng từ), **Kiên** (lane 4 — hàng đợi).
> Nguồn: Workspace Core First H2 (H2-1/2 đã ở dev; H2-3..6 ở nhánh máy), H4 ("bàn giao một ví dụ dùng thật trên app, không chỉ mockup").

## 1. Một câu

Màn / khối nào cần số **theo ghế** thì gọi `usePhienLamViec()` (`apps/web/src/lib/dung-phien-lam-viec.ts`). **Không tự chọn ghế** trong màn. Đổi ghế thì khối tự huỷ yêu cầu cũ và tải lại, không hiện số của ghế cũ.

## 2. Hook `usePhienLamViec()`

| Trường | Nghĩa |
|---|---|
| `trangThai` | `chua-dang-nhap` · `dang-tai` · `loi` · `khong-ghe` · `san-sang`. Năm giá trị, mỗi giá trị vẽ một kiểu |
| `ghe`, `gheId` | ghế đang ngồi (khuôn `GheDto`) |
| `gheIdLoi` | id ghế của lõi, gửi được làm `?seat=`. **Trước H2-3 luôn `null`** (xem §6) |
| `chiNhanh` | chi nhánh đang làm |
| `phamVi` | `{ kind: 'all' \| 'some' \| 'empty' \| 'unknown', chiNhanh, lyDo }`: bốn câu của `WorkspaceScope` (opensilk_workspace@1), **không gộp** |
| `queryKey(...phần)` | khoá react-query có ngữ cảnh (người · chi nhánh · ghế) |
| `doc(path, { query, signal, kemGhe })` | GET qua `lib/api.ts`, gắn tín hiệu theo ngữ cảnh. `kemGhe: true` thêm `seat` khi có `gheIdLoi` |
| `onDoiGhe((mới, cũ) => …)` | nghe đổi ngữ cảnh, sau khi màn đã vẽ ngữ cảnh mới; trả hàm thôi nghe |
| `nguon`, `phienLoiBat` | nguồn ghế (`app` / `loi`); phiên lõi có bật không (cờ WS-HK-14) |

Mẫu dùng (đúng như `features/vi-du-phien/KhoiViDuPhien.tsx`):

```tsx
const p = usePhienLamViec();
const q = useQuery({
  queryKey: p.queryKey('workspace-block', blockKey),
  queryFn: ({ signal }) => p.doc<KetQuaKhoi>(`/api/v1/workspace/blocks/${blockKey}`, { signal, kemGhe: true }),
  enabled: p.trangThai === 'san-sang', retry: false,
});
const tt = trangThaiKhoi({ phien: p.trangThai, phamVi: p.phamVi, dangTai: q.isLoading, loi: q.error, ketQua: q.data });
```

Luật dùng:
- **Không** `placeholderData` / `keepPreviousData` trên khoá theo ghế. Giữ dữ liệu cũ khi đổi khoá chính là hiện số của ghế cũ.
- **Không** tự lọc ghế (`seats.find(...)`) trong màn. Ghế do dải ghế / hộp Đổi nơi làm việc quyết; hook chỉ đọc.
- Quyền vẫn do máy chủ chặn ở từng yêu cầu. `phamVi` dùng để vẽ đúng trạng thái, không phải để cấp quyền.

Hook chỉ đọc phiên, không thành nguồn quyết định ghế thứ hai:
- Hôm nay trên dev: ghế = `gheDangNgoi()` của `lib/ghe.ts`, đúng hàm dải ghế đang dùng.
- Khi H2-3 vào dev: thân `useNguonGhe()` đổi thành `tuGheLamViec(useGheLamViec())`, một dòng. Hàm `tuGheLamViec` và test của nó đã có sẵn. Người dùng hook không phải sửa gì.

## 3. Ví dụ dùng thật trên app

- Tệp: `apps/web/src/features/vi-du-phien/` (`ViDuPhienDev.tsx`, `KhoiViDuPhien.tsx`, `ViecChungTu.tsx`, `trang-thai-khoi.ts`, `fixture.ts`, `messages.ts`, `bat.ts`).
- Mở: chạy **bản dev** (`vite dev`), gõ `localStorage.setItem('ketoan.vi-du-phien','1')` trong DevTools rồi tải lại trang. Hoặc dựng dev với `VITE_VI_DU_PHIEN=1`. Bản dựng sản xuất luôn tắt. Không có menu, không có route.
- Khung góc phải dưới hiện:
  1. ghế đang ngồi, chi nhánh, phạm vi, nguồn ghế;
  2. "Khối của bàn làm việc": đọc `/api/v1/workspace` theo ghế rồi vẽ tối đa 4 khối bằng `KhoiViDuPhien`. Đổi ghế ở dải ghế thì khối huỷ yêu cầu và tải lại;
  3. ô "Dữ liệu mẫu (fixture)": sáu khối, mỗi khối một trạng thái, dùng khi máy chủ chưa gắn bàn;
  4. "Gắn vào vùng việc của chứng từ": nội dung `ViecChungTu` sẽ truyền vào `vungViec`.
- Gắn vào khung chứng từ (khi S047-49 lát 3 lên dev):

  ```tsx
  <KhungChungTu … vungViec={<ViecChungTu blockKey="<khoá khối của chứng từ>" />} />
  ```

  Không truyền `vungViec` thì khung không vẽ gì, như cũ.

## 4. Hợp đồng khối (đọc từ `@bizcity/contracts` 0.9.11, `workspace.d.ts`)

| Mục | Hợp đồng | Ví dụ làm thế nào |
|---|---|---|
| Ngữ cảnh | `context`: `contextId`, `permissionVersion`, `treeVersion`, `seatId`, `businessDate`, `asOf`, `seatEndsAt` | khoá react-query = người · chi nhánh · ghế (`khoaNguCanh`) |
| Loại khối | `figures` · `queue` · `closing` · `alerts` · `shortcuts` · `view` (`WORKSPACE_BLOCK_KINDS`) | ví dụ vẽ chung `figures` + `rows`, không lọc theo loại |
| Source key | `DeskBlock.source`; `sources[].key`, mỗi nguồn có `state`, `asOf`, `version`, `expected`, `actual` | `sourceState ≠ complete` thì vẫn hiện số, kèm "Nguồn chưa đủ" |
| Trạng thái khối | `ok` · `forbidden` · `scope_empty` · `scope_unknown` · `source_missing` · `source_failed`. **Chỉ `ok` có dữ liệu** | `trangThaiKhoi()` đổi sang 6 trạng thái vẽ: ok / đang tải / lỗi / forbidden / scope rỗng / unknown |
| Trạng thái nguồn | `complete` · `missing` · `unknown` (`overallSourceState`) | xem dòng Source key |
| Link drill-down | `figures[].refs`, `refs`; dòng `alerts` của app có `openAt` | link "Mở" tới `openAt` |
| Quyền | `DeskBlock.permission`: máy chủ kiểm lại ở **mỗi lần tải**. Mẫu bàn không cấp quyền | 403 hoặc `forbidden` vẽ riêng, không thành "Không có việc" |
| Quy tắc version | `permissionVersion` / `treeVersion` đổi thì phiên lõi xoá và hỏi lại; lỗi `WS-VERSION-CHANGED`, `WS-DATA-CHANGED` | hook không giữ số qua lần đổi khoá; H2-2 `onWipe` xoá bộ nhớ đệm |

## 5. Cho Thủy (lane 3): thay chỗ tự chọn ghế trong `useBanLamViec`

**Không ai sửa tệp của nhau.** Đoạn dưới là gợi ý, Thủy tự áp vào `features/ban-lam-viec/useBanLamViec.ts`.

Ba điểm ở tệp hiện tại (dev `b6cec88b4`):
- **Dòng 30**: màn tự chọn ghế (`seats.find(s => s.selectable && s.placeCode === cn)`). Đây là nguồn quyết định ghế thứ hai, khác thứ tự BL-23 của dải ghế (ghế đã chọn → ghế theo chi nhánh → vai chính).
- **Dòng 34**: `filter(b => b.kind === 'alerts' && b.state === 'ok')` bỏ mọi khối không `ok`. **Dòng 39** bỏ thêm khối đang tải / lỗi / `forbidden` / `scope_*`. Bàn không báo được khối hỏng. Như vậy là trái luật "unknown / forbidden / scope empty là trạng thái khác nhau": một khối lỗi hiện y như "không có việc".
- Khoá `['workspace-block', ghe, key]` thiếu người và chi nhánh; `queryFn` không nhận `signal`, nên đổi ghế không cắt được yêu cầu cũ.

Gợi ý diff (chỉ hướng, Thủy chỉnh cho khớp màn):

```diff
-export function useBanLamViec(cn: string) {
-  const ban = useQuery({ queryKey: ['workspace-open'], queryFn: () => api.get<MoBan>('/api/v1/workspace'), staleTime: 60_000, retry: false });
-  const ghe = (cn && ban.data?.seats.find((s) => s.selectable && s.placeCode === cn)?.id) || ban.data?.current || null;
-  const khac = !!ghe && ghe !== ban.data?.current;
-  const banGhe = useQuery({ queryKey: ['workspace-open', ghe], enabled: khac, queryFn: () => api.get<MoBan>('/api/v1/workspace', { seat: ghe! }), staleTime: 60_000, retry: false });
-  const moBan = khac ? banGhe.data : ban.data;
-  const khoi = (moBan?.desk.blocks ?? []).filter((b) => b.kind === 'alerts' && b.state === 'ok');
-  const doc = useQueries({ queries: khoi.map((b) => ({ queryKey: ['workspace-block', ghe, b.key], enabled: !!ghe, staleTime: 60_000, retry: false,
-    queryFn: () => api.get<DocKhoi>(`/api/v1/workspace/blocks/${b.key}`, { seat: ghe! }) })) });
+import { usePhienLamViec } from '@/lib/dung-phien-lam-viec';
+import { trangThaiKhoi } from '@/features/vi-du-phien/trang-thai-khoi'; // hoặc chép hàm 30 dòng này sang thư mục của Thủy
+
+export function useBanLamViec() {
+  const p = usePhienLamViec();                                   // ghế · chi nhánh · phạm vi: một nguồn
+  const ban = useQuery({ queryKey: p.queryKey('workspace-open'), enabled: p.trangThai === 'san-sang', staleTime: 60_000, retry: false,
+    queryFn: ({ signal }) => p.doc<MoBan>('/api/v1/workspace', { signal, kemGhe: true }) });
+  const moBan = ban.data;
+  const khoi = (moBan?.desk.blocks ?? []).filter((b) => b.kind === 'alerts');   // KHÔNG lọc state === 'ok'
+  const doc = useQueries({ queries: khoi.map((b) => ({ queryKey: p.queryKey('workspace-block', b.key), enabled: b.state === 'ok', staleTime: 60_000, retry: false,
+    queryFn: ({ signal }: { signal: AbortSignal }) => p.doc<DocKhoi>(`/api/v1/workspace/blocks/${b.key}`, { signal, kemGhe: true }) })) });
+  // trạng thái từng khối: khối bàn không 'ok' → trạng thái của bàn; còn lại → trangThaiKhoi(...)
+  const trangThai = khoi.map((b, i) => b.state !== 'ok'
+    ? { key: b.key, loai: b.state === 'forbidden' ? 'forbidden' : 'unknown', lyDo: b.reason }
+    : { key: b.key, ...trangThaiKhoi({ phien: p.trangThai, phamVi: p.phamVi, dangTai: doc[i]!.isLoading, loi: doc[i]!.error, ketQua: doc[i]!.data }) });
```

Sau đó trả thêm `trangThai` (danh sách khối không `ok`) để `BanLamViecPage` vẽ một dòng báo cho mỗi khối hỏng. Hiện màn đang vẽ "không có việc" cho các khối đó. `cn` bỏ khỏi tham số vì hook đã đọc chi nhánh.

Trước H2-3, `kemGhe` chưa gửi `seat` (§6): máy chủ đọc theo ghế lõi đang nhớ. Muốn giữ hành vi "đọc bằng ghế của chi nhánh đang làm" tới khi H2-3 vào thì Thủy giữ dòng 30 thêm một thời gian, nhưng ghi rõ là tạm.

## 6. Cho Kiên (lane 4): hàng đợi lấy cùng ghế / phạm vi

- Đếm và liệt kê hàng đợi (`/api/v1/queue/mine`, `layout/rail/useViec.ts`) dùng **cùng** hook:

  ```ts
  const p = usePhienLamViec();
  useQuery({ queryKey: p.queryKey('queue-mine'), enabled: p.trangThai === 'san-sang',
    queryFn: ({ signal }) => p.doc('/api/v1/queue/mine', { signal, kemGhe: true }) });
  ```

  Khoá có người · chi nhánh · ghế, nên số đếm đổi đúng lúc đổi ghế. Không còn cảnh rail đếm theo ghế A trong khi bàn đã sang ghế B.
- `p.phamVi.kind`: `empty` → hiện "không có nơi để đọc" (kèm `lyDo`). `unknown` → hiện "chưa biết", **không vẽ 0**. Chỉ `all` / `some` mới đếm.
- Số đếm là của máy chủ. Lane 4 không tự lọc lại theo `phamVi.chiNhanh` để ra số khác máy chủ.

## 7. Giới hạn và phần BLOCKED

| Việc | Tình trạng | Chờ ai |
|---|---|---|
| Hook đọc ghế của **lõi** (`gheIdLoi`, `?seat=` đúng id ghế lõi) | **BLOCKED** trên dev: đã viết `tuGheLamViec` + test, đổi một dòng khi H2-3 vào | H2-3 (`local/h2-3-5-ghe-loi`, lane 2), chờ Thủy / sếp nhả chỗ mới đẩy |
| Chỗ gắn `vungViec` trong khung chứng từ | **BLOCKED** trên dev: ví dụ chạy bằng fixture và trong khung dev; gắn thật khi lát 3 lên | S047-49 lát 3 (`local/s047-49-lat-3`) |
| Lệnh ghi mang `x-bizcity-seat`, lỗi `WS-SEAT-CHANGED` | ngoài phạm vi hook đọc; nằm ở H2-6, sau cờ `ketoan.ghi-mang-ghe` | lane 1: máy chủ app nhận ghế cho mỗi lần ghi (YC-L1-BL23-1) |
| Máy chủ đếm hàng đợi / khối theo `seat` | máy chủ app phần lớn chưa đọc `seat`; ví dụ đọc `/api/v1/workspace*` (route lõi) là chạy được | lane 1 |
| Runtime bàn làm việc không gắn (`/api/v1/workspace` lỗi / 404) | ví dụ hiện trạng thái `loi` (không vẽ 0); dùng ô "Dữ liệu mẫu" để xem đủ sáu trạng thái | — |
| Chữ của ví dụ | `t()` vi + en qua `makeT` tại chỗ; chưa đăng ký vào `i18n/chu.ts` vì tệp đó thuộc dòng S047-25 lát 2 | khi đưa thành màn thật |

## 8. Test

- `apps/web/src/lib/h2-dung-phien-lam-viec.test.ts`: phạm vi bốn câu; năm trạng thái phiên; nguồn app không gửi `seat`; nguồn lõi gửi `current`. Đổi ghế thì tín hiệu yêu cầu cũ bị huỷ và khoá mới không có số cũ. Câu trả lời về muộn của ghế cũ bị bỏ. Tín hiệu người gọi vẫn huỷ được. `onDoiGhe` báo đúng (mới, cũ). Gỡ rồi đọc tiếp được.
- `apps/web/src/features/vi-du-phien/h2-vi-du-phien.test.tsx`: sáu trạng thái khác nhau; không bao giờ `ok` khi chưa có `state = ok`; chỉ khối `ok` có số; nguồn thiếu có cảnh báo; vi = en; `vungViec` rỗng thì không vẽ; cờ chỉ bật ở bản dev; không menu / route.
