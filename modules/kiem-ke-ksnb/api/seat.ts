// [2026-12-30 08:43 AM kiennt] NT-KHO-020 — action ghi khai ghế (SC-ACT-3) (đóng góp)
import { Errors, workspaceWhere, type ActionContext } from '@bizcity/module-sdk';

/** Người không có ghế nào làm được việc này thì dừng; chi nhánh cụ thể do `branchOf` của từng action giữ. Cùng khuôn module trace3, tra-cuu. */
export async function hasSeat(ctx: ActionContext, permission: `${string}:${string}`): Promise<void> {
  if ((await workspaceWhere(ctx, permission, { branch: 'branch_id' })).empty) throw Errors.forbidden(`Bạn không có ghế nào làm được việc này (${permission})`);
}
