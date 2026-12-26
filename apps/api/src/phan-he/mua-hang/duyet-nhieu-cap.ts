// @bizcity-layer D modules/mua-hang
// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — QT.KS.02: duyệt nhiều người trước khi ghi sổ — đơn đặt (KTCN kiểm → KTT duyệt → GĐCN duyệt thêm),
//   phiếu nhập (thủ kho xác nhận nhận hàng → kế toán kiểm hoá đơn → KTCN ghi sổ). Bật / tắt từng khâu ở HT12 · Trình duyệt chứng từ;
//   ai bấm được = ai có quyền của khâu (từ vai trò nền hay biến thể đều được); tắt hết = như cũ (đóng góp)
/**
 * Một nơi cho luật duyệt nhiều cấp của chứng từ mua:
 *   caiDatDuyet()   đọc cài đặt (tenants.settings.purchase.approval), mặc định tắt hết
 *   buocTiep()      bước kế tiếp của phiếu theo trạng thái + cài đặt (giao diện hiện đúng một nút, máy chủ kiểm đúng bước đó)
 *   kiemBuoc()      đúng khâu kế tiếp và người bấm có quyền của khâu (quyền theo chi nhánh của phiếu đã áp vào phiên)
 * Trạng thái và quyền từng bước khai ở modules/phan-quyen/permissions/mua-hang.json (nhóm document · workflow).
 */
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { workspaceWhere, type ActionContext } from '@bizcity/module-sdk'; // [2026-12-26 11:35 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)
import type { Permission } from '@bizcity/platform/core/auth';

export type BuocDuyet = 'order.check' | 'order.approve' | 'order.final' | 'receipt.confirm' | 'receipt.invoice' | 'receipt.post';
export type HanhDong = 'check' | 'escalate' | 'confirm' | 'invoice-check' | 'approve';
export const BUOC: readonly BuocDuyet[] = ['order.check', 'order.approve', 'order.final', 'receipt.confirm', 'receipt.invoice', 'receipt.post'];

export interface CaiDatDuyet {
  order: { check: boolean; final: 'off' | 'over' | 'all'; finalFrom: number; finalFromByBranch: Record<string, number> };
  receipt: { confirm: boolean; invoiceCheck: boolean };
}

export const TEN_BUOC: Record<BuocDuyet, string> = {
  'order.check': 'Kiểm đơn', 'order.approve': 'Duyệt đơn', 'order.final': 'GĐCN duyệt thêm',
  'receipt.confirm': 'Xác nhận nhận hàng', 'receipt.invoice': 'Kiểm hoá đơn', 'receipt.post': 'Ghi sổ',
};
export const QUYEN_BUOC: Record<BuocDuyet, string> = {
  'order.check': 'mua-hang:order-check', 'order.approve': 'mua-hang:order-approve', 'order.final': 'mua-hang:order-approve-final',
  'receipt.confirm': 'mua-hang:receipt-confirm', 'receipt.invoice': 'mua-hang:receipt-invoice-check', 'receipt.post': 'mua-hang:receipt-post',
};
const so = (v: unknown): number => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0);

/** Chuẩn hoá cài đặt đã lưu (thiếu ⇒ tắt hết, vai trò mặc định). */
export function caiDatDuyet(raw: unknown): CaiDatDuyet {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const o = p.order ?? {}; const r = p.receipt ?? {};
  const theoCN: Record<string, number> = {};
  for (const [k, x] of Object.entries(o.finalFromByBranch ?? {})) if (so(x)) theoCN[k] = so(x);
  return {
    order: { check: Boolean(o.check), final: o.final === 'over' || o.final === 'all' ? o.final : 'off', finalFrom: so(o.finalFrom), finalFromByBranch: theoCN },
    receipt: { confirm: Boolean(r.confirm), invoiceCheck: Boolean(r.invoiceCheck) },
  };
}

/** Loại phiếu này có đi qua các bước duyệt không. */
export const coNhieuCap = (kind: string, c: CaiDatDuyet): boolean =>
  kind === 'order' ? c.order.check || c.order.final !== 'off' : kind === 'receipt' ? c.receipt.confirm || c.receipt.invoiceCheck : false;

/** Đơn cần GĐCN duyệt thêm: mọi đơn, hoặc tổng tiền (gồm thuế) từ ngưỡng của chi nhánh (không khai riêng ⇒ ngưỡng chung). */
export function canGdcn(c: CaiDatDuyet, branch: string | null | undefined, total: number): boolean {
  if (c.order.final === 'all') return true;
  if (c.order.final !== 'over') return false;
  const nguong = (branch && c.order.finalFromByBranch[branch]) || c.order.finalFrom;
  return nguong > 0 && total >= nguong;
}

export interface PhieuDuyet { kind: string; status: string; branchCode?: string | null; totals?: { total?: number } }

/** Bước kế tiếp: null = phiếu không qua duyệt nhiều cấp / đang nháp (Gửi duyệt) / đã xong. */
export function buocTiep(d: PhieuDuyet, c: CaiDatDuyet): { buoc: BuocDuyet; hanhDong: HanhDong } | null {
  if (!coNhieuCap(d.kind, c)) return null;
  const total = Number(d.totals?.total ?? 0);
  if (d.kind === 'order') {
    const duyet = (): { buoc: BuocDuyet; hanhDong: HanhDong } => ({ buoc: 'order.approve', hanhDong: canGdcn(c, d.branchCode, total) ? 'escalate' : 'approve' });
    if (d.status === 'pending_approval') return c.order.check ? { buoc: 'order.check', hanhDong: 'check' } : duyet();
    if (d.status === 'checked') return duyet();
    if (d.status === 'pending_final') return { buoc: 'order.final', hanhDong: 'approve' };
    return null;
  }
  if (d.status === 'pending_approval') {
    if (c.receipt.confirm) return { buoc: 'receipt.confirm', hanhDong: 'confirm' };
    if (c.receipt.invoiceCheck) return { buoc: 'receipt.invoice', hanhDong: 'invoice-check' };
    return { buoc: 'receipt.post', hanhDong: 'approve' };
  }
  if (d.status === 'received') return c.receipt.invoiceCheck ? { buoc: 'receipt.invoice', hanhDong: 'invoice-check' } : { buoc: 'receipt.post', hanhDong: 'approve' };
  if (d.status === 'invoice_checked') return { buoc: 'receipt.post', hanhDong: 'approve' };
  return null;
}

/**
 * Kiểm người bấm `hanhDong` trên phiếu `d`. Trả bước đã qua (ghi vết), hoặc null khi loại phiếu không bật duyệt nhiều cấp
 * (khi đó chỉ cho Duyệt như cũ; các hành động bước bị từ chối).
 */
export function kiemBuoc(auth: AuthContext, d: PhieuDuyet & { docNo: string }, hanhDong: HanhDong, c: CaiDatDuyet): BuocDuyet | null {
  const tiep = buocTiep(d, c);
  if (!coNhieuCap(d.kind, c)) {
    if (hanhDong === 'approve') return null;
    throw Errors.conflict(`Loại phiếu này chưa bật bước duyệt (Cài đặt mua hàng · Duyệt chứng từ) — bấm Duyệt như cũ`);
  }
  if (d.status === 'draft') throw Errors.conflict(`Phiếu ${d.docNo} đang nháp — bấm Gửi duyệt trước`);
  if (!tiep || tiep.hanhDong !== hanhDong) {
    throw Errors.conflict(tiep ? `Phiếu ${d.docNo} đang chờ bước "${TEN_BUOC[tiep.buoc]}" — chưa tới bước này` : `Phiếu ${d.docNo} không còn bước duyệt nào`);
  }
  const quyen = QUYEN_BUOC[tiep.buoc];
  if (!auth.permissions.has(quyen as never)) throw Errors.forbidden(`Khâu "${TEN_BUOC[tiep.buoc]}" cần quyền ${quyen} tại chi nhánh ${d.branchCode ?? '—'} — bạn chưa được giao`);
  return tiep.buoc;
}

// [2026-12-26 11:35 AM Nguyễn Văn Thủy] HT12-CHUAN — lệnh khai ghế (SC-ACT-3) phải lọc nơi: bước duyệt lọc theo ghế có quyền ở đâu đó (chi nhánh cụ thể do kiemBuoc
//   giữ theo quyền tại chi nhánh của phiếu); việc cả đơn vị (lưu trình duyệt) cần quyền toàn đơn vị (đóng góp)
export async function gheToiNoi(ctx: Pick<ActionContext, 'seat' | 'data' | 'legacyAuth'>, p: Permission, toanDonVi: boolean): Promise<void> {
  const w = await workspaceWhere(ctx, p, { branch: 'branch_id' });
  if (toanDonVi) { if (!ctx.legacyAuth.permissions.has(p)) throw Errors.forbidden(`Việc này áp cho cả đơn vị — cần quyền ${p} toàn đơn vị`); return; }
  if (w.empty && !ctx.legacyAuth.permissions.has(p)) throw Errors.forbidden(`Bạn không có ghế nào làm được việc này (${p})`);
}
