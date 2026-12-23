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
const DRAFT_IDS = ['core.draft.save', 'core.draft.mine', 'core.draft.get', 'core.draft.discard', 'core.draft.handover', 'core.draft.accept'];
/** Đường xuất của lõi; để trong biến để typecheck trên lõi cũ không đòi khai báo kiểu. */
const DUONG_DRAFT = '@bizcity/platform/core/draft-actions';
// nuot-loi: lõi đang ghim chưa có draft-actions (ERR_PACKAGE_PATH_NOT_EXPORTED) — không gắn, như trước BL-24
const DRAFT_ACTIONS: readonly AnyActionDef[] = await import(DUONG_DRAFT).then((m: { DRAFT_ACTIONS?: readonly AnyActionDef[] }) => m.DRAFT_ACTIONS ?? [], () => []);

// [2026-12-22 02:05 PM Johnny Chu - Chu Hoàng Anh] REL-0.7.0 — bỏ import tĩnh DRAFT_ACTIONS của L1-17 (trùng tên với biến của BL-24 sau khi gộp, TS2440); phiếu dở chỉ gắn một lần qua nạp động ở trên
const MOI_VAI = new Set(['core.me.meta.list', 'core.me.meta.set', 'core.me.meta.delete', 'core.views.shared.list', ...DRAFT_IDS]);

const forApp = (a: AnyActionDef): AnyActionDef => (MOI_VAI.has(a.id) ? ({ ...a, permission: 'catalog:read' } as AnyActionDef) : a);

export const APP_PERSONAL_ACTIONS: AnyActionDef[] = [...USER_META_ACTIONS, ...SHARED_VIEWS_ACTIONS, ...DRAFT_ACTIONS].map(forApp);
