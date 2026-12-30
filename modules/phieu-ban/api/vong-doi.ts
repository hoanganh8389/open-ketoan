// [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — phiếu bán / trả nhập tay theo vòng đời chung: Ghi nháp → Trình duyệt → các khâu (HT12 · Vòng đời chứng từ)
//   → Duyệt cuối (ghi sổ). Khâu chạy theo vết `body.duyet` (phiếu vẫn Nháp tới khi Duyệt cuối); sửa phiếu đang trình thì về chưa trình, chạy lại từ đầu.
//   Chưa bật khâu nào ⇒ Duyệt như cũ. Hỏi khâu qua ctx.port(APPROVAL).vongDoi — không đọc bảng chính sách (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { APPROVAL, type VongDoiPhieu } from '@ketoan/ledger-port/approval';
import { getDoc, type Tx } from './store.js';
import { datThan } from './dieu-chinh.js';

/** Mã loại chứng từ ở tệp quyền (phieu-ban.json · vongDoi). */
export const LOAI_PHIEU = 'phieu-ban.doc';
export interface VetPhieu { buoc: string; by: string; actor: string; at: string }
type Row = Awaited<ReturnType<typeof getDoc>>;

export const vetCua = (body: unknown): VetPhieu[] => {
  const d = (body as { duyet?: unknown } | null)?.duyet;
  return Array.isArray(d) ? (d as VetPhieu[]) : [];
};
const tien = (r: Row) => Number((r.body as { totals?: { total?: number } }).totals?.total ?? 0);
const vet = (ctx: ActionContext, buoc: string): VetPhieu => ({ buoc, by: ctx.actor.name ?? ctx.actor.id, actor: ctx.actor.id, at: new Date().toISOString() });

export async function vongDoiCua(ctx: ActionContext, r: Row): Promise<VongDoiPhieu> {
  return ctx.port(APPROVAL).vongDoi(LOAI_PHIEU, { amount: tien(r), branchCode: r.branch_code, vet: vetCua(r.body) });
}

/** Trình duyệt: phiếu nháp vào quy trình (ghi vết 'trinh'). */
export async function trinhPhieu(ctx: ActionContext, id: string) {
  const r = await ctx.data.module((tx) => getDoc(tx, id));
  if (r.status !== 'draft') throw Errors.conflict(`Phiếu ${r.doc_no} không còn nháp`);
  const v = await vongDoiCua(ctx, r);
  if (v.dangTrinh) throw Errors.conflict(`Phiếu ${r.doc_no} đang trình duyệt`);
  await ctx.data.module(async (tx) => datThan(tx, id, { duyet: [...vetCua(r.body), vet(ctx, 'trinh')] }));
  return trinhDuyetPhieu(ctx, id);
}

/** Làm khâu đang chờ (người bấm phải có mã quyền của khâu). */
export async function lamKhauPhieu(ctx: ActionContext, id: string) {
  const r = await ctx.data.module((tx) => getDoc(tx, id));
  if (r.status !== 'draft') throw Errors.conflict(`Phiếu ${r.doc_no} không còn chờ duyệt`);
  const v = await vongDoiCua(ctx, r);
  if (!v.dangTrinh) throw Errors.conflict(`Phiếu ${r.doc_no} chưa trình duyệt — bấm Trình duyệt trước`);
  if (!v.dangCho) throw Errors.conflict(`Phiếu ${r.doc_no} đã qua mọi khâu — chờ ${v.cuoi.label}`);
  if (!ctx.can(v.dangCho.permission as `${string}:${string}`)) throw Errors.forbidden(`Khâu "${v.dangCho.label}" cần quyền ${v.dangCho.permission} tại chi nhánh ${r.branch_code} — bạn chưa được giao`);
  await ctx.data.module(async (tx) => datThan(tx, id, { duyet: [...vetCua(r.body), vet(ctx, v.dangCho!.key)] }));
  return trinhDuyetPhieu(ctx, id);
}

/** Gác Duyệt cuối: có khâu đang áp thì phải trình và qua hết khâu. Không khâu nào ⇒ như cũ. */
export async function kiemDuyetCuoi(ctx: ActionContext, r: Row): Promise<void> {
  const v = await vongDoiCua(ctx, r);
  if (!v.khau.length) return;
  if (!v.dangTrinh) throw Errors.conflict(`Phiếu ${r.doc_no} chưa trình duyệt — bấm Trình duyệt, qua các khâu rồi mới ${v.cuoi.label}`);
  if (v.dangCho) throw Errors.conflict(`Phiếu ${r.doc_no} đang chờ khâu "${v.dangCho.label}" — chưa tới ${v.cuoi.label}`);
}

/** Sửa phiếu đang trình: giữ lịch sử, thêm vết 'sua' (quy trình chạy lại, phải Gửi lại trình duyệt). Gọi sau khi lưu thân mới. */
export async function giuVetKhiSua(tx: Tx, ctx: ActionContext, id: string, cu: unknown): Promise<void> {
  const ds = vetCua(cu);
  if (!ds.length) return;
  let i = -1; ds.forEach((e, j) => { if (e.buoc === 'trinh' || e.buoc === 'sua') i = j; });
  const dangTrinh = i >= 0 && ds[i]!.buoc === 'trinh';
  await datThan(tx, id, { duyet: dangTrinh ? [...ds, vet(ctx, 'sua')] : ds });
}

/** Hộp Trình duyệt: các bước (xong · đang · chờ), lịch sử. */
export async function trinhDuyetPhieu(ctx: ActionContext, id: string) {
  const r = await ctx.data.module((tx) => getDoc(tx, id));
  const v = await vongDoiCua(ctx, r);
  const xong = r.status === 'approved';
  const dau = { buoc: 'submit', ten: v.lap.label, quyen: v.lap.permission, trangThai: !v.dangTrinh && !xong ? 'dang' : 'xong' };
  let gap = false;
  const giua = v.khau.map((k) => {
    const tt = xong || k.xong ? 'xong' : v.dangTrinh && !gap ? ((gap = true), 'dang') : 'cho';
    return { buoc: k.key, ten: k.label, quyen: k.permission, trangThai: tt, ...(tt === 'dang' ? { hanhDong: 'khau' } : {}) };
  });
  const cuoiTT = xong ? 'xong' : v.dangTrinh && !v.dangCho ? 'dang' : 'cho';
  const ten = new Map(v.khau.map((k) => [k.key, k.label]));
  return {
    doc: { id: r.doc_id, docNo: r.doc_no, status: r.status, branchCode: r.branch_code, total: tien(r), dangTrinh: v.dangTrinh },
    buoc: [dau, ...giua, { buoc: 'final', ten: v.cuoi.label, quyen: v.cuoi.permission, trangThai: cuoiTT, ...(cuoiTT === 'dang' ? { hanhDong: 'approve' } : {}) }],
    lichSu: vetCua(r.body).map((e) => ({ ...e, ten: e.buoc === 'trinh' ? 'Trình duyệt' : e.buoc === 'sua' ? 'Sửa phiếu — duyệt lại từ đầu' : ten.get(e.buoc) ?? e.buoc })),
  };
}
