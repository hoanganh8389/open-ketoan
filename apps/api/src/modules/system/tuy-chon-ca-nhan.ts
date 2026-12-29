// @bizcity-layer P module-sdk
// [2026-12-21 06:52 PM Johnny Chu - Chu Hoàng Anh] L1-12 — gắn tuỳ chọn cá nhân (`core.me.meta.*`) và bộ lọc dùng chung (`core.views.shared.*`) của lõi vào open-ketoan
/**
 * Action của lõi, app chỉ đổi quyền gác cho hợp vai của kế toán:
 *   - `core.me.meta.*` (đọc / ghi tuỳ chọn của CHÍNH người đang đăng nhập, khoá phải đăng ký — lõi đã khai `bizcity.list.saved_views`):
 *     lõi gác `documents:read`, vai `staff` không có ⇒ đổi sang `catalog:read` mà mọi vai đều có (như đọc cài đặt, Q046-25).
 *   - `core.views.shared.list`: đọc bộ lọc của đơn vị / chi nhánh của mình — cùng lý do, `catalog:read`. Lưu / xoá giữ `settings:write` của lõi.
 * Dữ liệu: `user_meta_values` (lõi 0017, nay "chạy" trong migrate-hooks) và `setting_values` (khoá `bizcity.list.shared_views`).
 * Giao diện vẫn dùng bộ chuyển ở trình duyệt (BoLocCuaToi.tsx) tới khi lane 2 làm BL-22 (đổi sang gọi máy chủ).
 * BL-22: giao diện đã gọi máy chủ; khoá thẻ / ghim khai ở `KHOA_GIAO_DIEN` dưới đây.
 */
import type { AnyActionDef } from '@bizcity/platform/core/actions';
import { USER_META_ACTIONS } from '@bizcity/platform/core/user-meta-actions';
import { SHARED_VIEWS_ACTIONS } from '@bizcity/platform/core/shared-views';
import { registerUserMetaKeys } from '@bizcity/platform/core/user-meta';
import { Errors } from '@bizcity/platform/core/errors';
import { sql } from 'kysely';
import { z } from 'zod';
import { defineAction } from '../../core/actions.js';

// [2026-12-21 11:53 PM Võ Hoàng] BL-22 — khoá tuỳ chọn của giao diện open-ketoan: thẻ đang mở và mục ghim đi theo tài khoản (đăng nhập máy khác vẫn thấy);
//   "Bộ lọc của tôi" dùng khoá lõi `bizcity.list.saved_views` đã có. Chủ đồng ý lane 2 tự đăng ký (2026-12-21) (đóng góp)
/** Thẻ đang mở: `[{ pathname, search, moTu? }]` — chỉ đường dẫn, không có phiếu dở (BL-24). Mục ghim: mảng mã mục menu. */
export const KHOA_GIAO_DIEN = [
  { key: 'ketoan.ui.tabs', label: 'Thẻ đang mở', type: 'json' },
  { key: 'ketoan.ui.pins', label: 'Mục ghim lên thanh trên cùng', type: 'json' },
] as const;
registerUserMetaKeys('ketoan', KHOA_GIAO_DIEN);

// [2026-12-22 11:27 AM Võ Hoàng] BL-24 — phiếu làm dở trên máy chủ (`core.draft.*` của lõi, ADR-0023): gắn khi lõi đang ghim có `core/draft-actions` (≥ 0.9.9, migration lõi 0032);
//   lõi cũ (0.9.8) không có đường xuất ⇒ không gắn, giao diện lùi về bộ nhớ máy. Hạ gác về `catalog:read` như L1-12: lõi gác `documents:read`, vai `staff`
//   (thủ kho, thu ngân) không có mà vẫn phải lưu được phiếu dở của chính mình; mỗi action tự chặn phiếu của người khác (NOT_FOUND). Lane 1 duyệt lại khi nâng lõi (YC-L1-BL24-2) (đóng góp)
// [2026-12-26 10:15 AM Võ Hoàng] BL-24 — UAT82: thêm `core.draft.candidates` (lõi 0.9.15, YC-L1-BL24-3) — danh sách người nhận bàn giao của CHÍNH phiếu mình (người khác NOT_FOUND),
//   hạ gác cùng lý do: thủ kho giao được phiếu thì phải xem được ai nhận được; lõi vẫn lọc theo quyền của người nhận ở nơi của phiếu (đóng góp)
const DRAFT_IDS = ['core.draft.save', 'core.draft.mine', 'core.draft.get', 'core.draft.discard', 'core.draft.handover', 'core.draft.accept', 'core.draft.candidates'];
/** Đường xuất của lõi; để trong biến để typecheck trên lõi cũ không đòi khai báo kiểu. */
const DUONG_DRAFT = '@bizcity/platform/core/draft-actions';
// nuot-loi: lõi đang ghim chưa có draft-actions (ERR_PACKAGE_PATH_NOT_EXPORTED) — không gắn, như trước BL-24
const DRAFT_ACTIONS: readonly AnyActionDef[] = await import(DUONG_DRAFT).then((m: { DRAFT_ACTIONS?: readonly AnyActionDef[] }) => m.DRAFT_ACTIONS ?? [], () => []);

// [2026-12-22 02:05 PM Johnny Chu - Chu Hoàng Anh] REL-0.7.0 — bỏ import tĩnh DRAFT_ACTIONS của L1-17 (trùng tên với biến của BL-24 sau khi gộp, TS2440); phiếu dở chỉ gắn một lần qua nạp động ở trên
const MOI_VAI = new Set(['core.me.meta.list', 'core.me.meta.set', 'core.me.meta.delete', 'core.views.shared.list', ...DRAFT_IDS]);

// [2026-12-26 12:12 AM Võ Hoàng] BL-21 — UAT72: máy chủ giữ tối đa 20 thẻ đang mở như giao diện; lưu quá số này bị từ chối, giá trị cũ không bị ghi đè (đóng góp)
/**
 * Số thẻ đang mở tối đa của một người. Phải bằng `MAX_TABS` ở `apps/web/src/layout/TabWorkspace.tsx` (giao diện hỏi đóng thẻ trước khi mở thẻ thứ 21);
 * hai nơi chưa có chỗ chung hợp lệ (web không import mã API) — đổi một nơi thì đổi cả hai.
 */
export const SO_THE_TOI_DA = 20;
const KHOA_THE = 'ketoan.ui.tabs';

/** Kiểm giá trị trước khi lõi lưu: `ketoan.ui.tabs` là mảng quá SO_THE_TOI_DA ⇒ VALIDATION_ERROR (`field`, `max`, `count`). Khoá khác đi nguyên. */
export function kiemTuyChon(key: string, value: unknown): void {
  if (key === KHOA_THE && Array.isArray(value) && value.length > SO_THE_TOI_DA) {
    throw Errors.validation(`Chỉ giữ tối đa ${SO_THE_TOI_DA} thẻ đang mở — đóng bớt thẻ rồi mở thẻ mới`, { field: 'value', max: SO_THE_TOI_DA, count: value.length });
  }
}

const forApp = (a: AnyActionDef): AnyActionDef => {
  const goc = MOI_VAI.has(a.id) ? ({ ...a, permission: 'catalog:read' } as AnyActionDef) : a;
  if (a.id !== 'core.me.meta.set') return goc;
  const handler = goc.handler;
  return { ...goc, handler: (ctx, input) => { const v = input as { key: string; value: unknown }; kiemTuyChon(v.key, v.value); return handler(ctx, input); } } as AnyActionDef;
};

// [2026-12-28 10:37 PM Johnny Chu - Chu Hoàng Anh] BL-28-VITRI — UAT80 sau HT12-CHUAN: vai chia sẻ bộ lọc = vai trò loại công việc của đơn vị (vị trí nền vitri_… + biến thể), không còn vai hệ thống.
//   Người chia sẻ chỉ cần settings:write (như lưu bộ lọc dùng chung), không cần quyền quản trị tài khoản của GET /api/v1/roles. Lõi (open-backend #1095) kiểm lại khi lưu.
/** Vai chọn được khi chia sẻ bộ lọc dùng chung: vai trò loại công việc đang dùng của đơn vị — mã + tên đơn vị đặt. */
export const vaiChiaSeAction = defineAction({
  id: 'ketoan.views.share-roles', title: 'Vai chọn được khi chia sẻ bộ lọc dùng chung', tags: ['Bộ lọc dùng chung'],
  permission: 'settings:write', effect: 'read', idempotency: 'none',
  input: z.object({}),
  output: z.object({ items: z.array(z.object({ code: z.string(), label: z.string() })) }),
  expose: { http: { method: 'GET', path: '/api/v1/views/share-roles' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => ({
    items: (await sql<{ code: string; label: string }>`SELECT code, label FROM tenant_roles WHERE tenant_id = ${ctx.tenant.id} AND is_active AND kind = 'job'
      ORDER BY (code LIKE 'vitri_%') DESC, label`.execute(ctx.data.tx)).rows,
  }),
});

export const APP_PERSONAL_ACTIONS: AnyActionDef[] = [...[...USER_META_ACTIONS, ...SHARED_VIEWS_ACTIONS, ...DRAFT_ACTIONS].map(forApp), vaiChiaSeAction as AnyActionDef];
