/**
 * Lương treo (PHASE-044 G13, NT-NS-004): lệnh chi bị ngân hàng trả về mà bảng lương của lệnh chưa chi lại xong.
 * Mỗi người trong lệnh: số trên lệnh, số còn phải chi hiện tại của bảng, ngày trả về, số ngày treo.
 */
// [2026-12-17 01:58 PM khanhtd] PHASE-044 — G13 / NT-NS-004: danh sách lương treo theo phạm vi chi nhánh (đóng góp)
import type { ActionContext } from '@bizcity/module-sdk';
import { dueOf } from './chi-luong.js';
import { daysBetween } from './domain/bao-hiem.js';
import { scopeOf, vnToday } from './service.js';
import { getRun } from './store.js';
import { bouncedOpen, orderLines } from './store-lenh-chi.js';

export async function dsLuongTreo(ctx: ActionContext, i: { branchCodes?: string }) {
  const asked = i.branchCodes ? i.branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const today = vnToday();
  return ctx.data.module(async (tx) => {
    const items = [];
    for (const o of await bouncedOpen(tx, scopeOf(ctx, asked))) {
      const run = await getRun(tx, o.run_id);
      if (!run) continue;
      const due = new Map((await dueOf(tx, run)).salary.map((d) => [d.employeeId, d.due]));
      const days = Math.max(0, daysBetween(o.bounced_on!, today));
      for (const l of await orderLines(tx, o.id)) {
        items.push({
          orderId: o.id, docNo: o.doc_no, runId: o.run_id, period: o.period, branchCode: o.branch_code, bouncedOn: o.bounced_on, reason: o.bounced_reason, days,
          employeeId: l.employee_id, employeeCode: l.employee_code, employeeName: l.employee_name, amount: Number(l.amount), due: due.get(l.employee_id) ?? 0,
        });
      }
    }
    return { items, count: items.length };
  });
}
