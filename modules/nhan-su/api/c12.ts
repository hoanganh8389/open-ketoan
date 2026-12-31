/**
 * Đối chiếu thông báo C12-TS của cơ quan BHXH (PHASE-044 G11, NT-NS-005).
 *
 * - Số C12 nhập tay theo đơn vị BHXH × kỳ, từng quỹ (quyền lập chi lương). Sửa số thì bỏ lý do chấp nhận cũ.
 * - So với số trích trên bảng lương = tổng phải nộp của đơn vị × kỳ (unitDue, cùng số NSU17 dùng để nộp).
 * - Lệch chưa chấp nhận → nộp BH của đơn vị × kỳ bị chặn (NS_C12_MISMATCH). Kế toán trưởng / chủ đơn vị (quyền huỷ chi lương) ghi lý do chấp nhận.
 * - Số dư sổ các tài khoản BH (người xem nhập số tài khoản, module không tự biết tài khoản) theo chi nhánh của đơn vị tới cuối kỳ: chỉ tham khảo.
 */
// [2026-12-17 02:41 PM khanhtd] PHASE-044 — G11 / NT-NS-005: nhập C12-TS, đối chiếu, chấp nhận lệch, chặn nộp BH (đóng góp)
import { Errors, roundMoney, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { unitDue } from './bao-hiem.js';
import { FUNDS, lastDayOf } from './domain/bao-hiem.js';
import { checkC12Amounts, compareC12, type C12Amounts } from './domain/c12.js';
import { assertBranch, oneBlock, chiNhanhHoi, scopeOf, vnToday } from './service.js';
import type { Tx } from './store.js';
import { getUnit, listUnits, type UnitRow } from './store-bh.js';
import { acceptNotice, getNotice, insertNotice, toNotice, updateNotice, type NoticeRow } from './store-c12.js';

const amountsOf = (n: NoticeRow): C12Amounts => ({ bhxh: Number(n.bhxh), bhyt: Number(n.bhyt), bhtn: Number(n.bhtn) });

/** Số trích trên bảng lương theo quỹ (tổng phải nộp của đơn vị × kỳ) và kết quả so với C12. */
export async function c12Of(tx: Tx, u: UnitRow, period: string) {
  const due = await unitDue(tx, u, period);
  const payroll = Object.fromEntries(FUNDS.map((k) => [k, due.funds.find((f) => f.kind === k)?.total ?? 0])) as C12Amounts;
  const n = await getNotice(tx, u.id, period);
  const cmp = compareC12(n ? amountsOf(n) : null, payroll, !!n?.accepted_reason);
  return { notice: n ? toNotice(n) : null, ...cmp, notPosted: due.notPosted };
}

/** Gọi trong giao dịch nộp BH: còn lệch chưa chấp nhận thì chặn. */
export async function assertC12(tx: Tx, u: UnitRow, period: string): Promise<void> {
  const r = await c12Of(tx, u, period);
  if (r.status !== 'mismatch') return;
  const off = r.funds.filter((f) => f.diff).map((f) => `${f.kind.toUpperCase()} ${f.diff! > 0 ? '+' : ''}${f.diff}`).join(', ');
  throw oneBlock('unitId', 'NS_C12_MISMATCH', `Đơn vị ${u.code} kỳ ${period}: số trên C12-TS lệch số trích trên bảng lương (${off}) — kiểm lại D02-LT / mức đóng, hoặc nhờ kế toán trưởng ghi lý do chấp nhận lệch rồi nộp`);
}

async function unitIn(ctx: ActionContext, tx: Tx, unitId: string, lock = false): Promise<UnitRow> {
  const u = await getUnit(tx, unitId, lock);
  if (!u) throw Errors.notFound(`đơn vị BHXH ${unitId}`);
  for (const b of u.branches ?? []) assertBranch(ctx, b);
  return u;
}

/** Không chọn đơn vị: trạng thái C12 của mọi đơn vị đang dùng trong phạm vi chi nhánh của người xem, kỳ mặc định = tháng này. */
export async function dsC12(ctx: ActionContext, period: string, branchCodes?: string) {
  const scope = scopeOf(ctx, chiNhanhHoi(branchCodes));
  return ctx.data.module(async (tx) => {
    const units = (await listUnits(tx, false)).filter((u) => !scope || (u.branches ?? []).every((b) => scope.includes(b)));
    const items = [];
    for (const u of units) {
      const r = await c12Of(tx, u, period);
      items.push({ unit: { id: u.id, code: u.code, name: u.name, branchCodes: u.branches ?? [] }, period, status: r.status, funds: r.funds, notice: r.notice });
    }
    return { period, items, count: items.length };
  });
}

export async function xemC12(ctx: ActionContext, input: { unitId?: string; period?: string; accounts?: string; branchCodes?: string }) {
  const period = input.period || vnToday().slice(0, 7);
  if (!input.unitId) return dsC12(ctx, period, input.branchCodes);
  const i = { ...input, unitId: input.unitId, period };
  const r = await ctx.data.module(async (tx) => {
    const u = await unitIn(ctx, tx, i.unitId);
    return { unit: { id: u.id, code: u.code, name: u.name, branchCodes: u.branches ?? [] }, period: i.period, ...(await c12Of(tx, u, i.period)) };
  });
  const accounts = (i.accounts ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!accounts.length || !r.unit.branchCodes.length) return { ...r, ledger: null };
  const rows = await ctx.port(LEDGER).query({ to: lastDayOf(i.period), accounts, branchCodes: r.unit.branchCodes, groupBy: ['account'] });
  const ledger = accounts.map((a) => ({ account: a, balance: -rows.filter((x) => x.accountCode === a).reduce((s, x) => s + x.closing, 0) })); // phải nộp: số dư Có dương
  return { ...r, ledger, ledgerTotal: roundMoney(ledger.reduce((s, x) => s + x.balance, 0)) };
}

export type C12Input = { unitId: string; period: string; bhxh: number; bhyt: number; bhtn: number; closingDue?: number | null; note?: string; rowVersion?: number };

// [2026-12-22 09:15 AM khanhtd] PHASE-044 — nhập Excel C12-TS: lưu trong giao dịch có sẵn, dùng chung cho form và nhập Excel (đóng góp)
/**
 * Lưu số C12-TS trong giao dịch có sẵn. `ghiDe` (nhập Excel): kỳ đã có số thì ghi đè lên bản đang có, không cần phiên bản;
 * như sửa ở form, lý do chấp nhận lệch cũ bị bỏ.
 */
export async function luuC12Tx(ctx: ActionContext, tx: Tx, i: C12Input, ghiDe = false): Promise<'create' | 'update'> {
  const bad = checkC12Amounts(i);
  if (bad.length) throw oneBlock(bad[0]!.field, 'VALIDATION_ERROR', bad[0]!.title);
  const v = { bhxh: i.bhxh, bhyt: i.bhyt, bhtn: i.bhtn, closingDue: i.closingDue ?? null, note: (i.note ?? '').trim() };
  const u = await unitIn(ctx, tx, i.unitId, true);
  const old = await getNotice(tx, u.id, i.period, true);
  if (!old) { await insertNotice(tx, ctx.tenant.id, u.id, i.period, v, ctx.actor.id); return 'create'; }
  const ver = ghiDe ? old.row_version : i.rowVersion;
  if (ver === undefined) throw oneBlock('rowVersion', 'VALIDATION_ERROR', 'Thiếu phiên bản bản ghi — tải lại rồi sửa');
  if (!(await updateNotice(tx, old.id, ver, v, ctx.actor.id))) throw Errors.conflict('Số C12-TS vừa được người khác sửa — tải lại', { cause: 'version' });
  return 'update';
}

export async function luuC12(ctx: ActionContext, i: C12Input) {
  await ctx.data.module((tx) => luuC12Tx(ctx, tx, i));
  return xemC12(ctx, { unitId: i.unitId, period: i.period });
}

export async function chapNhanC12(ctx: ActionContext, i: { unitId: string; period: string; reason: string; rowVersion: number }) {
  const reason = i.reason.trim();
  if (!reason) throw oneBlock('reason', 'VALIDATION_ERROR', 'Ghi lý do chấp nhận lệch');
  await ctx.data.module(async (tx) => {
    const u = await unitIn(ctx, tx, i.unitId, true);
    const r = await c12Of(tx, u, i.period);
    if (!r.notice) throw oneBlock('period', 'NS_C12_NONE', `Đơn vị ${u.code} kỳ ${i.period} chưa nhập số C12-TS`);
    if (r.status !== 'mismatch') throw oneBlock('reason', 'NS_C12_NOT_MISMATCH', 'Số C12-TS đang khớp (hoặc đã chấp nhận) — không cần chấp nhận lệch');
    if (!(await acceptNotice(tx, r.notice.id, i.rowVersion, reason, ctx.actor.id))) throw Errors.conflict('Số C12-TS vừa được người khác sửa — tải lại', { cause: 'version' });
  });
  return xemC12(ctx, { unitId: i.unitId, period: i.period });
}


