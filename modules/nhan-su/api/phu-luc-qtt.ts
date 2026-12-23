/**
 * Phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN của năm (PHASE-044 G18, NT-NS-012): cùng nguồn với tờ khai chính, chỉ đọc. Cần quyền mọi chi nhánh.
 * Có `declarationId` thì trả phụ lục đã lưu cùng lần ghi nhận nộp đó, không tính lại từ hồ sơ hiện tại.
 * Người thuộc nhóm lương bảo mật: không có quyền xem lương bảo mật thì số để trống (`masked`), phần đối chiếu vẫn tính đủ.
 */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G18 / NT-NS-012: service phụ lục 05/QTT (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { annexChecks, annexes } from './domain/phu-luc-qtt.js';
import { declare05QTT } from './domain/to-khai-qtt.js';
import { P, vnToday } from './service.js';
import { annexDependents, annexPeople, settledLines, taxRows } from './store-qt.js';
import { annexesOf, getDeclaration, type StoredAnnexes } from './store-tk.js';
import type { Tx } from './store.js';

// [2026-12-21 11:09 AM khanhtd] PHASE-044 — G18 / NT-NS-012: phụ lục lưu lúc nộp, dùng chung phần tính với ghi nhận nộp (đóng góp)
/** Phụ lục đủ số (chưa che) và phần đối chiếu của năm, tính từ bảng đã ghi sổ và hồ sơ hiện tại. */
export async function computeAnnexes(tx: Tx, year: number): Promise<StoredAnnexes> {
  const rows = await taxRows(tx, `${year}-01`, `${year}-12`, null);
  const settled = await settledLines(tx, year);
  const ids = [...new Set(rows.map((r) => r.employeeId))];
  const a = annexes(year, rows, await annexPeople(tx, ids), settled, await annexDependents(tx, ids));
  return { ...a, checks: annexChecks(a, declare05QTT(rows, settled)) };
}

/** Phụ lục như lúc ghi nhận nộp; người nay thuộc nhóm bảo mật cũng bị che dù lúc nộp chưa thuộc (`secret`). */
async function filedAnnexes(tx: Tx, year: number, id: string) {
  const d = await getDeclaration(tx, id);
  const a = d && d.period === String(year) ? await annexesOf(tx, id) : null;
  if (!d || !a) throw Errors.notFound(`phụ lục lưu cùng lần khai ${id} của năm ${year}`);
  const ids = [...new Set([...a.a1, ...a.a2, ...a.exempt].map((r) => r.employeeId))];
  const secret = new Set((await annexPeople(tx, ids)).filter((p) => p.confidential).map((p) => p.employeeId));
  // Bản nộp lưu trước 21/12/2026 để số này ở c57
  a.exempt = a.exempt.map((r) => ({ ...r, amount: r.amount ?? (r as unknown as { c57?: number }).c57 ?? 0 }));
  return { a, secret, filed: { id: d.id, seq: d.seq, submittedDate: d.submitted_date, status: d.status } };
}

export async function xemPhuLucQtt(ctx: ActionContext, i: { year?: number; declarationId?: string }) {
  if (ctx.branchScope) throw Errors.forbidden('Phụ lục 05/QTT-TNCN lập cho cả đơn vị — cần quyền với mọi chi nhánh');
  const year = i.year ?? Number(vnToday().slice(0, 4)) - 1;
  const seeAll = ctx.can(P.baoMat);
  return ctx.data.module(async (tx) => {
    const { a, secret, filed } = i.declarationId ? await filedAnnexes(tx, year, i.declarationId) : { a: await computeAnnexes(tx, year), secret: new Set<string>(), filed: null };
    const hide = (r: { employeeId: string; confidential: boolean }) => (r.confidential || secret.has(r.employeeId)) && !seeAll;
    return {
      year, filed, checks: a.checks, findings: a.findings, a3: a.a3,
      a1: a.a1.map((r) => (hide(r) ? { ...r, masked: true, c12: null, c16: null, c18: null, c20: null, c21: null, c22: null, c23: null, c24: null, small: false } : r)),
      a2: a.a2.map((r) => (hide(r) ? { ...r, masked: true, c11: null, c15: null, c20: null } : r)),
      exempt: a.exempt.map((r) => (hide(r) ? { ...r, masked: true, amount: null } : r)),
    };
  });
}
