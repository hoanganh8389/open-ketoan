// @bizcity-layer D modules/mua-hang
// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — QT.KS.02: duyệt nhiều người trước khi ghi sổ — đơn đặt (KTCN kiểm → KTT duyệt → GĐCN duyệt thêm),
//   phiếu nhập (thủ kho xác nhận nhận hàng → kế toán kiểm hoá đơn → KTCN ghi sổ). Bật / tắt từng khâu ở HT12 · Trình duyệt chứng từ;
//   ai bấm được = ai có quyền của khâu (từ vai trò nền hay biến thể đều được); tắt hết = như cũ (đóng góp)
// [2026-12-30 12:25 PM Nguyễn Văn Thủy] VONG-DOI — khâu duyệt của mọi chứng từ mua đọc từ động cơ vòng đời chung (modules/access/vong-doi.ts):
//   tên khâu tự đặt, bật / tắt, ngưỡng tiền, chi nhánh, khâu tự thêm (mã quyền chọn trong quyền đã khai) chạy theo vết trước Duyệt cuối.
//   Chưa phát hành vòng đời ⇒ khâu mặc định lấy từ cài đặt cũ (tenants.settings.purchase.approval) — phiếu đang trình chạy tiếp như cũ (đóng góp)
// [2026-12-30 02:45 PM Nguyễn Văn Thủy] APPROVAL-FLOW — làm gọn: cấp khai ở mua-hang.json (approvalFlows), đơn vị chỉ bật / tắt ở HT12 › Quy trình duyệt;
//   bỏ cài đặt cũ purchase.approval, bỏ tên tự đặt / chi nhánh riêng / vai trò. Cấp không có trạng thái riêng thì ghi vết khau:<mã> (đóng góp)
/**
 * Một nơi cho luật duyệt của chứng từ mua:
 *   cauHinhDuyet()  quy trình của loại phiếu (cấp khai trong code + bật / tắt của đơn vị + Duyệt cuối)
 *   buocTiep()      bước kế tiếp của phiếu theo trạng thái + vết + vòng đời (giao diện hiện đúng một nút, máy chủ kiểm đúng bước đó)
 *   quyTrinh()      toàn bộ các bước của phiếu (đã qua / đang chờ / chưa tới)
 *   kiemBuoc()      đúng khâu kế tiếp và người bấm có quyền của khâu (quyền theo chi nhánh của phiếu đã áp vào phiên)
 * Khâu có sẵn có trạng thái riêng (checked, pending_final, received, invoice_checked — mua-hang.json); khâu tự thêm không đổi trạng thái,
 * chỉ ghi vết `khau:<mã>` vào data.duyet, và chạy ngay trước khâu Duyệt cuối.
 */
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { workspaceWhere, type ActionContext } from '@bizcity/module-sdk'; // [2026-12-26 11:35 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)
import type { Permission } from '@bizcity/platform/core/auth';
import type { Db } from '../../db/client.js';
import { applicableLevels, currentRound, flowDecl, readTrail, resolveFlow, type Flow, type FlowFinal, type FlowLevel } from '../../modules/access/approval-flow.js'; // [2026-12-30 02:32 PM Nguyễn Văn Thủy] APPROVAL-FLOW — cấp khai ở tệp quyền mua-hang.json, đơn vị chỉ bật / tắt (đóng góp)
/** Vết trên phiếu (dạng cũ { buoc } hoặc mới { step }). */
export type VetKhau = { buoc?: string; step?: string; by?: string; at?: string };
/** Cấp có trạng thái riêng của phiếu (còn lại chỉ ghi vết, chạy ngay trước Duyệt cuối). */
const CO_TRANG_THAI = new Set(['check', 'gdcn', 'confirm', 'invoice']);
type Khau = FlowLevel;
import { type Policy } from '@bizcity/mua-hang-domain';

export type BuocCoSan = 'order.check' | 'order.approve' | 'order.final' | 'receipt.confirm' | 'receipt.invoice' | 'receipt.post' | 'doc.approve';
/** Bước: khâu có sẵn, hoặc `khau:<mã>` = khâu tự thêm ở HT12 · Vòng đời chứng từ. */
export type BuocDuyet = BuocCoSan | `khau:${string}`;
export type HanhDong = 'check' | 'escalate' | 'confirm' | 'invoice-check' | 'approve' | 'khau';

export const TEN_BUOC: Record<BuocCoSan, string> = {
  'order.check': 'Kiểm đơn', 'order.approve': 'Duyệt đơn', 'order.final': 'GĐCN duyệt thêm',
  'receipt.confirm': 'Xác nhận nhận hàng', 'receipt.invoice': 'Kiểm hoá đơn', 'receipt.post': 'Duyệt cuối, ghi sổ', 'doc.approve': 'Duyệt cuối, ghi sổ',
};
export const QUYEN_BUOC: Record<BuocCoSan, string> = {
  'order.check': 'mua-hang:order-check', 'order.approve': 'mua-hang:order-approve', 'order.final': 'mua-hang:order-approve-final',
  'receipt.confirm': 'mua-hang:receipt-confirm', 'receipt.invoice': 'mua-hang:receipt-invoice-check', 'receipt.post': 'mua-hang:receipt-post', 'doc.approve': 'mua-hang:document-approve',
};
/** Khâu có sẵn ↔ mã khâu trong vòng đời. */
const MA_KHAU: Partial<Record<BuocCoSan, string>> = { 'order.check': 'check', 'order.final': 'gdcn', 'receipt.confirm': 'confirm', 'receipt.invoice': 'invoice' };
// ── Loại chứng từ mua ───────────────────────────────────────────────────────────────────────────────────────────────
/** Mã quy trình của loại phiếu mua (khai ở mua-hang.json); null = loại không qua trình duyệt (phiếu trả tiền, ứng trước — chứng từ tiền ghi sổ ngay). */
export const loaiMua = (kind: string): string | null => (flowDecl(`mua-hang.${kind}`) ? `mua-hang.${kind}` : null);

// [2026-12-30 01:15 PM Nguyễn Văn Thủy] VONG-DOI — Chính sách mua (CSTM) vào vòng đời chung: khâu duyệt chính sách đọc từ HT12 · Vòng đời chứng từ.
//   Mặc định giữ đúng số bước đang chạy: Duyệt cấp 1 (Trưởng phòng mua hàng) → Phê duyệt (Giám đốc, chỉ khi giá trị dự kiến từ 100 triệu)
//   → Duyệt cuối, áp dụng (Kế toán trưởng). Các bước được chụp lại lúc trình, phiếu đang trình không bị đổi khi sửa vòng đời giữa chừng (đóng góp)
export const LOAI_CHINH_SACH = 'mua-hang.policy';
/** Một bước duyệt chính sách (chụp vào rule.duyet.khau lúc trình). */
export interface BuocChinhSach { key: string; ten: string; vaiTro: string; quyen: string }
/** Các bước duyệt của chính sách theo vòng đời đang hiệu lực: khâu đang áp (theo giá trị dự kiến, chi nhánh) + Duyệt cuối. */
export async function buocChinhSach(trx: Db, tenantId: string, p: Pick<Policy, 'scope' | 'rule'>): Promise<BuocChinhSach[]> {
  const v = await resolveFlow(trx, tenantId, LOAI_CHINH_SACH);
  const amount = Number((p.rule.estimate as { value?: number } | undefined)?.value ?? 0);
  return [
    ...applicableLevels(v, amount).map((k) => ({ key: k.key, ten: k.label, vaiTro: k.label, quyen: k.permission })),
    { key: 'final', ten: v.final.label, vaiTro: v.final.label, quyen: v.final.permission },
  ];
}

// ── Cấu hình của một phiếu ────────────────────────────────────────────────────────────────────────────────────────────
export interface CauHinhDuyet { kind: string; flow: Flow | null; khau: Khau[]; cuoi: FlowFinal }

/** Vòng đời đang hiệu lực cho loại + chi nhánh của phiếu. */
export async function cauHinhDuyet(trx: Db, tenantId: string, d: { kind: string; branchCode?: string | null }): Promise<CauHinhDuyet> {
  const type = loaiMua(d.kind);
  if (!type) return { kind: d.kind, flow: null, khau: [], cuoi: { label: 'Ghi sổ', permission: QUYEN_BUOC['doc.approve'], posts: true } };
  const flow = await resolveFlow(trx, tenantId, type);
  return { kind: d.kind, flow, khau: flow.levels, cuoi: flow.final };
}
/** Đọc cấu hình nhiều phiếu (hàng việc, danh sách): nhớ theo loại + chi nhánh. */
export function boDocCauHinh(trx: Db, tenantId: string): (d: { kind: string; branchCode?: string | null }) => Promise<CauHinhDuyet> {
  const nho = new Map<string, Promise<CauHinhDuyet>>();
  return (d) => {
    const k = d.kind;
    if (!nho.has(k)) nho.set(k, cauHinhDuyet(trx, tenantId, d));
    return nho.get(k)!;
  };
}

export interface PhieuDuyet { kind: string; status: string; branchCode?: string | null; totals?: { total?: number } }

const apCua = (d: PhieuDuyet, c: CauHinhDuyet): Khau[] => (c.flow ? applicableLevels(c.flow, Number(d.totals?.total ?? 0)) : []);
const co = (ap: Khau[], key: string) => ap.some((k) => k.key === key && CO_TRANG_THAI.has(k.key));

/** Phiếu này có đi qua khâu nào (có sẵn hoặc tự thêm) trước Duyệt cuối không. */
export const coNhieuCap = (d: PhieuDuyet, c: CauHinhDuyet): boolean => apCua(d, c).length > 0;
/** Đơn cần GĐCN duyệt thêm. */
export const canGdcn = (d: PhieuDuyet, c: CauHinhDuyet): boolean => d.kind === 'order' && co(apCua(d, c), 'gdcn');

/** Tên / mã quyền của một bước theo vòng đời (tên khâu do đơn vị đặt). */
export function tenBuoc(c: CauHinhDuyet, b: BuocDuyet | 'submit'): string {
  if (b === 'submit') return 'Ghi nháp & trình duyệt';
  if (b.startsWith('khau:')) return c.khau.find((k) => `khau:${k.key}` === b)?.label ?? b;
  const ma = MA_KHAU[b as BuocCoSan];
  if (ma) return c.khau.find((k) => k.key === ma)?.label ?? TEN_BUOC[b as BuocCoSan];
  return b === 'order.approve' ? TEN_BUOC['order.approve'] : c.cuoi.label;
}
export function quyenBuoc(c: CauHinhDuyet, b: BuocDuyet | 'submit'): string {
  if (b === 'submit') return 'mua-hang:document-create';
  if (b.startsWith('khau:')) return c.khau.find((k) => `khau:${k.key}` === b)?.permission ?? QUYEN_BUOC['doc.approve'];
  return QUYEN_BUOC[b as BuocCoSan];
}

/** Bước kế tiếp: null = phiếu không có khâu nào (Trình duyệt → Duyệt cuối như cũ) / đang nháp / đã xong. */
export function buocTiep(d: PhieuDuyet, c: CauHinhDuyet, vet: VetKhau[] = []): { buoc: BuocDuyet; hanhDong: HanhDong } | null {
  const ap = apCua(d, c);
  if (!ap.length) return null;
  const daLam = new Set(currentRound(readTrail(vet)).map((v) => v.step));
  const them = ap.find((k) => !CO_TRANG_THAI.has(k.key) && !daLam.has(`khau:${k.key}`));
  const truocCuoi = (cuoi: { buoc: BuocDuyet; hanhDong: HanhDong }) => (them ? { buoc: `khau:${them.key}` as BuocDuyet, hanhDong: 'khau' as const } : cuoi);
  if (d.kind === 'order') {
    const duyet = () => truocCuoi({ buoc: 'order.approve', hanhDong: co(ap, 'gdcn') ? 'escalate' : 'approve' });
    if (d.status === 'pending_approval') return co(ap, 'check') ? { buoc: 'order.check', hanhDong: 'check' } : duyet();
    if (d.status === 'checked') return duyet();
    if (d.status === 'pending_final') return { buoc: 'order.final', hanhDong: 'approve' };
    return null;
  }
  if (d.kind === 'receipt') {
    const ghiSo = () => truocCuoi({ buoc: 'receipt.post', hanhDong: 'approve' });
    if (d.status === 'pending_approval') return co(ap, 'confirm') ? { buoc: 'receipt.confirm', hanhDong: 'confirm' } : co(ap, 'invoice') ? { buoc: 'receipt.invoice', hanhDong: 'invoice-check' } : ghiSo();
    if (d.status === 'received') return co(ap, 'invoice') ? { buoc: 'receipt.invoice', hanhDong: 'invoice-check' } : ghiSo();
    if (d.status === 'invoice_checked') return ghiSo();
    return null;
  }
  return d.status === 'pending_approval' ? truocCuoi({ buoc: 'doc.approve', hanhDong: 'approve' }) : null;
}

// [2026-12-30 10:39 AM Nguyễn Văn Thủy] VFER-D1 — trình duyệt: TOÀN BỘ quy trình của một phiếu (bước đã qua, bước đang chờ, bước chưa tới),
//   cùng một luật với buocTiep — giao diện hiện từng bước, không tự suy (đóng góp)
export type TrangThaiBuoc = 'xong' | 'dang' | 'cho' | 'huy';
export interface BuocQuyTrinh { buoc: BuocDuyet | 'submit'; ten: string; quyen: string | null; trangThai: TrangThaiBuoc; /** Lệnh của bước đang chờ (gửi lên /step hoặc /approve). */ hanhDong?: HanhDong }
const XONG = new Set(['approved', 'posted', 'adjusting', 'adjusted']);

/** Các bước của phiếu theo thứ tự: Ghi nháp & trình duyệt → khâu có sẵn đang áp → khâu tự thêm → Duyệt cuối. Loại không qua trình duyệt → mảng rỗng. */
export function quyTrinh(d: PhieuDuyet, c: CauHinhDuyet, vet: VetKhau[] = []): BuocQuyTrinh[] {
  if (!loaiMua(d.kind)) return [];
  const ap = apCua(d, c);
  const them = ap.filter((k) => !CO_TRANG_THAI.has(k.key)).map((k) => `khau:${k.key}` as BuocDuyet);
  const ds: (BuocDuyet | 'submit')[] = d.kind === 'order'
    ? ['submit', ...(co(ap, 'check') ? ['order.check' as const] : []), ...them, 'order.approve', ...(co(ap, 'gdcn') ? ['order.final' as const] : [])]
    : d.kind === 'receipt'
      ? ['submit', ...(co(ap, 'confirm') ? ['receipt.confirm' as const] : []), ...(co(ap, 'invoice') ? ['receipt.invoice' as const] : []), ...them, 'receipt.post']
      : ['submit', ...them, 'doc.approve'];
  const tiep = buocTiep(d, c, vet);
  // không khâu nào áp: chờ duyệt = đang ở khâu cuối
  const dangO = d.status === 'draft' ? 'submit' : tiep?.buoc ?? (d.status === 'pending_approval' ? ds[ds.length - 1] : null);
  const iDang = dangO ? ds.indexOf(dangO) : XONG.has(d.status) ? ds.length : -1;
  return ds.map((b, i) => ({
    buoc: b,
    // [2026-12-30 11:29 AM Nguyễn Văn Thủy] VFER-D1 — bước cuối gọi là Duyệt cuối; loại có hạch toán thì Duyệt cuối đồng thời ghi sổ (đơn đặt chỉ duyệt, không ghi sổ) (đóng góp)
    ten: b === 'order.approve' ? (co(ap, 'gdcn') ? 'Duyệt đơn, chuyển GĐCN' : c.cuoi.label) : tenBuoc(c, b),
    quyen: quyenBuoc(c, b),
    trangThai: d.status === 'cancelled' ? (i === 0 ? 'xong' : 'huy') : iDang < 0 ? 'cho' : i < iDang ? 'xong' : i === iDang ? 'dang' : 'cho',
    ...(i === iDang && b !== 'submit' ? { hanhDong: tiep?.hanhDong ?? 'approve' } : {}),
  }));
}

/**
 * Kiểm người bấm `hanhDong` trên phiếu `d`. Trả bước đã qua (ghi vết), hoặc null khi phiếu không có khâu nào
 * (khi đó chỉ cho Duyệt như cũ; các hành động bước bị từ chối).
 */
export function kiemBuoc(auth: AuthContext, d: PhieuDuyet & { docNo: string }, hanhDong: HanhDong, c: CauHinhDuyet, vet: VetKhau[] = []): BuocDuyet | null {
  if (!coNhieuCap(d, c)) {
    if (hanhDong === 'approve') return null;
    throw Errors.conflict(`Phiếu ${d.docNo} không có cấp duyệt nào đang áp — bấm Duyệt cuối`);
  }
  if (d.status === 'draft') throw Errors.conflict(`Phiếu ${d.docNo} đang nháp — bấm Trình duyệt trước`);
  const tiep = buocTiep(d, c, vet);
  if (!tiep || tiep.hanhDong !== hanhDong) {
    throw Errors.conflict(tiep ? `Phiếu ${d.docNo} đang chờ khâu "${tenBuoc(c, tiep.buoc)}" — chưa tới bước này` : `Phiếu ${d.docNo} không còn khâu duyệt nào`);
  }
  const quyen = quyenBuoc(c, tiep.buoc);
  if (!auth.permissions.has(quyen as never)) throw Errors.forbidden(`Bạn chưa được giao "${tenBuoc(c, tiep.buoc)}" tại chi nhánh ${d.branchCode ?? '—'}`);
  return tiep.buoc;
}

// [2026-12-26 11:35 AM Nguyễn Văn Thủy] HT12-CHUAN — lệnh khai ghế (SC-ACT-3) phải lọc nơi: bước duyệt lọc theo ghế có quyền ở đâu đó (chi nhánh cụ thể do kiemBuoc
//   giữ theo quyền tại chi nhánh của phiếu); việc cả đơn vị (lưu trình duyệt) cần quyền toàn đơn vị (đóng góp)
export async function gheToiNoi(ctx: Pick<ActionContext, 'seat' | 'data' | 'legacyAuth'>, p: Permission, toanDonVi: boolean): Promise<void> {
  const w = await workspaceWhere(ctx, p, { branch: 'branch_id' });
  if (toanDonVi) { if (!ctx.legacyAuth.permissions.has(p)) throw Errors.forbidden(`Việc này áp cho cả đơn vị — cần quyền ${p} toàn đơn vị`); return; }
  if (w.empty && !ctx.legacyAuth.permissions.has(p)) throw Errors.forbidden(`Bạn không có ghế nào làm được việc này (${p})`);
}
