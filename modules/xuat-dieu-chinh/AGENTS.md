# AGENTS.md — module `xuat-dieu-chinh` (Xuất điều chỉnh)

Bạn đang làm trong **một module** của Bizcity Core. Phạm vi sửa: **chỉ thư mục này** (`modules/xuat-dieu-chinh/`). Không sửa Kernel,
`packages/*`, `apps/*`, module khác. Thiếu năng lực Core thì dừng phần đó, nói với người dùng, soạn đề xuất
([docs/standard/VERSIONING.md §5](../../docs/standard/VERSIONING.md)) — không tự vá Core.

## Đọc trước, theo thứ tự

1. [docs/standard/README.md](../../docs/standard/README.md) — 3 nguyên tắc, 7 hợp đồng.
2. [docs/standard/GOLDEN-CASE-HOP-DONG.md](../../docs/standard/GOLDEN-CASE-HOP-DONG.md) — một module mẫu đầy đủ: yêu cầu → quyết định → tệp.
3. Hợp đồng cần cho việc đang làm: `docs/contracts/BIZCITY-{MODULE,DATA,DOCUMENT,ACTION,EVENT,EVIDENCE,EXTENSION}-v1.md`.
4. Năng lực Core: [docs/standard/bizcity-standard.json](../../docs/standard/bizcity-standard.json) (`planned` = chưa dùng được). Năng lực dùng đến phải khai ở `requires.capabilities`.
5. SDK: [packages/module-sdk/API.md](https://github.com/hoanganh8389/open-silk/tree/release/0.7/packages/module-sdk). Giao diện: `@ketoan/ui-kit` (chú thích đầu `packages/ui-kit/src/index.tsx`).

## Tệp của module

| Tệp | Việc |
|---|---|
| `bizcity.module.json` | Manifest — viết / sửa **trước** code. `key` = tên thư mục; mọi action, quyền, bảng, sự kiện, docType phải khai ở đây. Mỗi màn có nút Thêm / Sửa / Xoá / Duyệt khai ở `extensions.screens[]` (thao tác `xem` bắt buộc, mỗi nút một quyền) — HT12 tự có dòng phân quyền cho màn <!-- [2026-11-17 05:30 PM khanhtd] NT-HT-003 — GĐ4: screens[] trong khung module --> |
| `migrations/NNNN_*.sql` | Bảng trong schema `mod_xuat_dieu_chinh`; mỗi bảng có `tenant_id`, RLS (`ENABLE` + `FORCE` + policy `bizcity_tenant_visible`), `COMMENT ON` mọi cột. Không chạm bảng Core |
| `api/actions/*.ts` | Một action một tệp (`defineAction`): id `xuat-dieu-chinh.<thực thể>.<động từ>`, quyền `xuat-dieu-chinh:<chức-năng>-<việc>`, việc là xem, lap, sua, xoa, duyet, xuat (mỗi thao tác Thêm / Sửa / Xoá / Duyệt một quyền, khai ở `permissions[]` kèm `roles`, `risk` — [DANG-KY-QUYEN](../../docs/standard/DANG-KY-QUYEN.md) §5), action ghi có `idempotency: 'required'`; action theo mã bản ghi có chi nhánh khai `branchOf` (Core so với phạm vi chi nhánh của người gọi), action liệt kê lọc theo `ctx.branchScope` |
| `api/documents/<loại>.workflow.yaml` | Trạng thái duyệt của chứng từ module: `loadWorkflow(new URL('./documents/x.workflow.yaml', import.meta.url))`, `wf.plan(verb, { status, createdBy, levelsRequired }, { id: ctx.actor.id, can: ctx.can })`; quyền trong YAML là `xuat-dieu-chinh:<việc>`. `npm run build` tự chép YAML sang `dist/` |
| `settings.registry.json` | Khoá cấu hình của module (khai cả ở `settings` của manifest): `owner` = mã module, `storage: tenants.settings.…`, `scopes: [tenant]`; đọc `ctx.settings.get` |
| `api/hooks/*.ts` | `defineHook` — vd `masterdata.referenceCheck`: Core hỏi trước khi xoá khách / mặt hàng |
| `api/subscribers/*.ts` | `defineSubscriber`: id `xuat-dieu-chinh.<việc>`, `module: 'xuat-dieu-chinh'`; lịch chạy = nghe `bizcity.clock.daily`, không `setInterval` |
| `api/index.ts` | `export default defineModule({ manifest, actions, subscribers })` |
| `web/index.tsx` | `export default defineWebModule({ key, label, menu, routes })` — đường dẫn dưới `/app/xuat-dieu-chinh/`; mỗi mục menu / route khai `permission` (quyền `xem` của màn) |
| `web/screens/*.tsx` | Màn — chỉ import `@ketoan/ui-kit`, `react`. Gọi API `/api/v1/m/xuat-dieu-chinh/…` bằng `useApi()` |
| `README.md` | Nghiệp vụ, luồng, sự kiện (STD-MOD-7) |

## Không làm

- Không tạo bảng khách hàng / mặt hàng / chi nhánh: đọc danh mục chuẩn (`data.reads` + `bizcity_read.*`), tạo mới qua `ctx.actions.call('core.partner.upsert')`.
- Không ghi bảng sổ / số tài khoản: tiền vào sổ là `ctx.ledger.submit({ docType, docKey: 'xuat-dieu-chinh:…', … })` với docType có sẵn.
- Không tự đếm số chứng từ (`ctx.documents.nextNumber`), không bảng đính kèm riêng (`ctx.documents.attach`), không ghi log ra tệp, không `writeAudit`.
- Không viết số tài khoản, không tự điền giá vốn, không chạm bảng `ledger_*` / `inventory_*`: `npx bizcity module accounting-check xuat-dieu-chinh` báo FAIL (trụ cột I, V trong `docs/standard/tru-cot.json` của open-ketoan).
- Không import `apps/*`, `packages/*/src`, module khác. Chỉ `@bizcity/module-sdk`, `@bizcity/module-sdk/web`, `@ketoan/ui-kit`, `react`.

## Lệnh

```bash
npx bizcity ketoan module check xuat-dieu-chinh     # manifest + luật (selfcheck --module) + kiểm kế toán tĩnh + typecheck + test hợp đồng module trên CSDL test — phải ĐẠT
npx bizcity module accounting-check xuat-dieu-chinh   # riêng phần kế toán: không đụng bảng sổ, không số tài khoản, docType / docKey đúng hợp đồng; kèm BIZCITY_SERVER + BIZCITY_API_KEY thì chạy cả chứng từ mẫu examples/*.json
npm run module -w @ketoan/api -- migrate xuat-dieu-chinh   # chạy migration của module (vai trò mod_xuat_dieu_chinh_owner)
npm run build -w @bizcity-module/xuat-dieu-chinh           # dựng api/ ra dist/ (API bản thật nạp dist)
```

Xong việc khi `npx bizcity ketoan module check xuat-dieu-chinh` **ĐẠT** và README mô tả đúng nghiệp vụ.

<!-- [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh trùng tên lõi chuyển sang `bizcity ketoan …` -->
