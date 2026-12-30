// [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — phiếu bán / trả nhập tay theo quy trình duyệt chung (đóng góp)
// [2026-12-30 02:37 PM Nguyễn Văn Thủy] APPROVAL-FLOW — Ghi nháp → Trình duyệt → Duyệt cấp (dòng quyền phieu-ban:doc-approve-level-1)
//   → Duyệt cuối, ghi sổ (phieu-ban:doc-approve). Cấp khai ở phieu-ban.json, đơn vị bật / tắt ở HT12; hỏi qua ctx.port(APPROVAL).flow (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { APPROVAL, type FlowState, type FlowTrailEntry } from '@ketoan/ledger-port/approval';
import { getDoc, type Tx } from './store.js';
import { datThan } from './dieu-chinh.js';

/** Mã loại chứng từ ở tệp quyền (phieu-ban.json · approvalFlows). */
export const DOC_TYPE = 'phieu-ban.doc';
type Trail = FlowTrailEntry & { actor?: string };
type Row = Awaited<ReturnType<typeof getDoc>>;

/** Vết trên thân phiếu (nhận cả dạng cũ { buoc }). */
export const trailOf = (body: unknown): Trail[] => {
  const d = (body as { duyet?: unknown } | null)?.duyet;
  if (!Array.isArray(d)) return [];
  return (d as (Trail & { buoc?: string })[]).map(({ buoc, ...e }) => ({ ...e, step: e.step ?? (buoc === 'trinh' ? 'submit' : buoc === 'sua' ? 'edit' : String(buoc)) }));
};
const amountOf = (r: Row) => Number((r.body as { totals?: { total?: number } }).totals?.total ?? 0);
const entry = (ctx: ActionContext, step: string): Trail => ({ step, by: ctx.actor.name ?? ctx.actor.id, actor: ctx.actor.id, at: new Date().toISOString() });

export async function flowOf(ctx: ActionContext, r: Row): Promise<FlowState> {
  return ctx.port(APPROVAL).flow(DOC_TYPE, { amount: amountOf(r), trail: trailOf(r.body) });
}
const can = (ctx: ActionContext, p: string) => ctx.can(p as `${string}:${string}`);

/** Trình duyệt: phiếu nháp vào quy trình. */
export async function submitDoc(ctx: ActionContext, id: string) {
  const r = await ctx.data.module((tx) => getDoc(tx, id));
  if (r.status !== 'draft') throw Errors.conflict(`Phiếu ${r.doc_no} không còn nháp`);
  const f = await flowOf(ctx, r);
  if (f.submitted) throw Errors.conflict(`Phiếu ${r.doc_no} đang trình duyệt`);
  await ctx.data.module(async (tx) => datThan(tx, id, { duyet: [...trailOf(r.body), entry(ctx, 'submit')] }));
  return approvalView(ctx, id);
}

/** Duyệt cấp đang chờ (người bấm phải được giao dòng quyền của cấp). */
export async function approvePendingStep(ctx: ActionContext, id: string) {
  const r = await ctx.data.module((tx) => getDoc(tx, id));
  if (r.status !== 'draft') throw Errors.conflict(`Phiếu ${r.doc_no} không còn chờ duyệt`);
  const f = await flowOf(ctx, r);
  if (!f.submitted) throw Errors.conflict(`Phiếu ${r.doc_no} chưa trình duyệt — bấm Trình duyệt trước`);
  if (!f.pending) throw Errors.conflict(`Phiếu ${r.doc_no} đã qua các cấp — chờ ${f.final.label}`);
  if (!can(ctx, f.pending.permission)) throw Errors.forbidden(`Bạn chưa được giao "${f.pending.label}" tại chi nhánh ${r.branch_code}`);
  await ctx.data.module(async (tx) => datThan(tx, id, { duyet: [...trailOf(r.body), entry(ctx, f.pending!.key)] }));
  return approvalView(ctx, id);
}

/** Gác Duyệt cuối: đúng quyền Duyệt cuối; có cấp đang áp thì phải trình và qua hết cấp. */
export async function assertFinalReady(ctx: ActionContext, r: Row): Promise<void> {
  const f = await flowOf(ctx, r);
  if (!can(ctx, f.final.permission)) throw Errors.forbidden(`Bạn chưa được giao "${f.final.label}" tại chi nhánh ${r.branch_code}`);
  if (!f.levels.length) return;
  if (!f.submitted) throw Errors.conflict(`Phiếu ${r.doc_no} chưa trình duyệt — bấm Trình duyệt trước`);
  if (f.pending) throw Errors.conflict(`Phiếu ${r.doc_no} đang chờ "${f.pending.label}"`);
}

/** Sửa phiếu đang trình: giữ lịch sử, thêm vết 'edit' (chạy lại từ đầu). Gọi sau khi lưu thân mới. */
export async function keepTrailOnEdit(tx: Tx, ctx: ActionContext, id: string, old: unknown): Promise<void> {
  const ds = trailOf(old);
  if (!ds.length) return;
  let i = -1; ds.forEach((e, j) => { if (e.step === 'submit' || e.step === 'edit') i = j; });
  await datThan(tx, id, { duyet: i >= 0 && ds[i]!.step === 'submit' ? [...ds, entry(ctx, 'edit')] : ds });
}

/** Hộp Trình duyệt: các bước (xong · đang · chờ), lịch sử. Khuôn trả về dùng chung với Mua hàng. */
export async function approvalView(ctx: ActionContext, id: string) {
  const r = await ctx.data.module((tx) => getDoc(tx, id));
  const f = await flowOf(ctx, r);
  const xong = r.status === 'approved';
  const dau = { buoc: 'submit', ten: 'Ghi nháp & trình duyệt', quyen: f.submit.permission, trangThai: !f.submitted && !xong ? 'dang' : 'xong' };
  let gap = false;
  const giua = f.levels.map((k) => {
    const tt = xong || k.done ? 'xong' : f.submitted && !gap ? ((gap = true), 'dang') : 'cho';
    return { buoc: k.key, ten: k.label, quyen: k.permission, trangThai: tt, ...(tt === 'dang' ? { hanhDong: 'khau' } : {}) };
  });
  const cuoiTT = xong ? 'xong' : (f.submitted || !f.levels.length) && !f.pending ? 'dang' : 'cho';
  const ten = new Map(f.levels.map((k) => [k.key, k.label]));
  return {
    doc: { id: r.doc_id, docNo: r.doc_no, status: r.status, branchCode: r.branch_code, total: amountOf(r), dangTrinh: f.submitted },
    buoc: [dau, ...giua, { buoc: 'final', ten: f.final.label, quyen: f.final.permission, trangThai: cuoiTT, ...(cuoiTT === 'dang' ? { hanhDong: 'approve' } : {}) }],
    lichSu: trailOf(r.body).map((e) => ({ ...e, ten: e.step === 'submit' ? 'Trình duyệt' : e.step === 'edit' ? 'Sửa phiếu — duyệt lại từ đầu' : ten.get(e.step) ?? e.step })),
  };
}
