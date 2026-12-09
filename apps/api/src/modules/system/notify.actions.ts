// @bizcity-layer P module-sdk
// [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 (G4): thông báo của người dùng — xem, đánh dấu đã đọc (notify.inapp)
// [2026-12-09 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5b (Q046-11 "nhận cả 3"): dùng action thông báo của lõi (core/notify-rules, beta.13),
//   mã cũ giữ làm bí danh (ActionDef.aliases) để khoá chống gửi lặp / quyền / vết theo mã cũ vẫn khớp. Hành vi theo lõi: mở MCP, khoá API ⇒ 403, tối đa 100 mã mỗi lần.
//   Chưa gắn core.notify.prefs / prefs-set: bảng notification_prefs ở migration lõi 0011, CSDL kế toán còn hoãn (DOT-2 §5d).
/**
 *   GET  /api/v1/notifications        core.notify.mine  (bí danh core.notification.list)   thông báo của tôi + số chưa đọc
 *   POST /api/v1/notifications/read   core.notify.read  (bí danh core.notification.read)   đánh dấu đã đọc (chỉ thông báo tôi thấy được)
 * Gửi thông báo: ctx.notify.send của module, không qua HTTP.
 */
import { defineAction, type AnyActionDef } from '../../core/actions.js';
import { notifyMineAction, notifyReadAction } from '@bizcity/platform/core/notify-rules';

const tags = ['Thông báo'];

export const notifyActions: AnyActionDef[] = [
  defineAction({ ...notifyMineAction, tags, aliases: ['core.notification.list'] }),
  defineAction({ ...notifyReadAction, tags, aliases: ['core.notification.read'] }),
];
