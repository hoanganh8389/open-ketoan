/**
 * Nghiệp vụ đề nghị điều chuyển KHO04 (NT-BH-056).
 *
 * Luồng: Lập (máy bán hoặc màn KHO04) → Chờ duyệt → người có quyền duyệt bấm Duyệt → lập phiếu chuyển kho KHO01 (xuất luôn, chi nhánh nhận
 * xác nhận Nhận hàng / Từ chối ở KHO01 như mọi phiếu chuyển kho) → Đã lập chuyển kho. Hoặc Từ chối (lý do bắt buộc), hoặc người lập Huỷ khi còn chờ.
 *
 * Phiếu KHO01 do MÀN gọi thẳng action Kho `kho.transfer.create` (POST /api/v1/kho/transfers) bằng phiên người duyệt — `ctx.actions.call` của
 * Platform chỉ gọi action đọc, module không tự lập phiếu của phân hệ Kho (như NT-BH-041). Vì vậy Duyệt có ba bước:
 *   prepare — khoá đề nghị, kiểm (Chờ duyệt, quyền kho:transfer-create, tồn kho xuất), giữ chỗ "đang lập", trả khuôn phiếu KHO01;
 *   record  — KHO01 lưu xong: ghi số / id phiếu vào đề nghị → Đã lập chuyển kho; gửi lại cùng phiếu không ghi hai lần;
 *   abort   — KHO01 từ chối (thiếu tồn, kỳ khoá…): bỏ chỗ "đang lập", đề nghị về Chờ duyệt.
 * Sổ kho, bút toán của việc chuyển do KHO01 ghi — đúng như lập phiếu chuyển kho bằng tay.
 *
 * [2026-12-10 kiennt] NT-KHO-013 — Duyệt tách khỏi lập phiếu (đóng góp):
 *   approve — Chờ duyệt → Đã duyệt, chưa lập KHO01;
 *   prepare — từ Chờ duyệt (= Duyệt kiêm tạo phiếu, duyệt luôn) hoặc Đã duyệt; khuôn KHO01 là NHÁP (mode draft: chưa trừ tồn, chưa vào sổ —
 *             người lập sửa rồi Duyệt xuất ở KHO01, tồn kiểm lúc đó) về đúng kho nhập của đề nghị; chỗ "đang lập" không đổi trạng thái;
 *   abort   — bỏ chỗ "đang lập", trạng thái giữ nguyên (đã duyệt thì vẫn Đã duyệt).
 */
// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-056: nghiệp vụ đề nghị điều chuyển (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { STATUS_LABEL, canChange, checkLines, receiveCandidates, vnToday, type Finding, type LineIn } from './domain/rules.js';
import type { LoTon } from './store.js';
import {
  branches, decide, defaultWarehouse, getPhieu, insertPhieu, lotsOf, markApproved, partnerByCode, products, setIntent, setTransfer, stockOf, takeNo, toPhieu, updatePhieu,
  warehousesOf, type Header, type Tx,
} from './store.js';

export const P_DUYET = 'de-nghi-dieu-chuyen:request-approve';
// [2026-12-09 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-107: shop NHẬN duyệt / từ chối đề nghị chuyển về mình (máy bán) — lệnh riêng, branchOf = chi nhánh nhận (đóng góp)
export const P_DUYET_NHAN = 'de-nghi-dieu-chuyen:request-receiver-approve';
const KHO_TRANSFER_PERMISSION = 'kho:transfer-create';
/** Chỗ "đang lập KHO01" quá hạn này thì người khác duyệt được (người trước đóng trình duyệt giữa chừng). */
const INTENT_TTL_MS = 120_000;

export const isApprover = (ctx: ActionContext): boolean => ctx.can(P_DUYET);

const findingsError = (message: string, findings: Finding[]) => Errors.validation(message, { findings });

/** Danh mục cho form: chi nhánh nhận được chọn, kho xuất mặc định, tên chi nhánh đề nghị. */
export async function danhMuc(ctx: ActionContext, branch: string) {
  // Chưa chọn chi nhánh (màn mới mở, chưa lọc) → danh mục rỗng, không báo lỗi.
  if (!branch) return { branchCode: '', branchName: '', warehouseCode: '', receiveBranches: [], receiveWarehouses: [], canApprove: isApprover(ctx), canApproveReceive: ctx.can(P_DUYET_NHAN), canCreateTransfer: ctx.can(KHO_TRANSFER_PERMISSION), statuses: STATUS_LABEL };
  return ctx.data.module(async (tx) => {
    const all = await branches(tx);
    const me = all.find((b) => b.code === branch);
    if (!me) throw Errors.validation(`Không có chi nhánh ${branch} trong danh mục kế toán`, { findings: [{ field: 'branchCode', code: 'DNDC_BRANCH_UNKNOWN', title: `Không có chi nhánh ${branch}`, level: 'block' }] });
    const receiveBranches = receiveCandidates(me.code, all);
    return {
      branchCode: me.code, branchName: me.name, warehouseCode: await defaultWarehouse(tx, me.code),
      // [2026-12-10 kiennt] NT-KHO-013 — kho đang dùng của các chi nhánh nhận (ô Kho nhập) (đóng góp)
      receiveBranches, receiveWarehouses: await warehousesOf(tx, receiveBranches.map((b) => b.code)), canApprove: isApprover(ctx), canApproveReceive: ctx.can(P_DUYET_NHAN), canCreateTransfer: ctx.can(KHO_TRANSFER_PERMISSION),
      statuses: STATUS_LABEL,
    };
  });
}

// [2026-12-17 09:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-131 (chốt 16/12 phương án B): lô tự lấy hạn gần trước; chọn lô thì chọn trong lô đang còn tồn của shop — không gõ tay (đóng góp)
/**
 * Kiểm lô trên dòng: dòng không chọn lô → để trống (kế toán duyệt → phiếu chuyển kho, sổ tự lấy lô hạn gần trước), bỏ hạn dùng gõ tay; dòng chọn lô
 * → lô phải có trong tồn của kho xuất (cùng mã), hạn dùng lấy theo lô (không theo ô gõ), số lượng các dòng cùng lô không vượt tồn lô.
 */
export function kiemLo<L extends { sku: string; qty: number; lotNo: string; expDate: string | null }>(lines: readonly L[], lots: readonly LoTon[]): { lines: L[]; findings: Finding[] } {
  const findings: Finding[] = [];
  const fold = (x: string) => x.trim().toUpperCase();
  const dung = new Map<string, number>();
  const out = lines.map((l, i) => {
    if (!l.lotNo.trim()) return { ...l, lotNo: '', expDate: null };
    const lo = lots.find((x) => x.sku === l.sku && fold(x.lotNo) === fold(l.lotNo));
    if (!lo) {
      findings.push({ field: `lines[${i}].lotNo`, code: 'DNDC_LOT_UNKNOWN', title: `Dòng ${i + 1}: lô ${l.lotNo} của ${l.sku} không có trong tồn của shop — bấm Chọn lô để chọn lô đang còn`, level: 'block' });
      return l;
    }
    const k = `${lo.sku}|${lo.lotNo}`;
    dung.set(k, Math.round(((dung.get(k) ?? 0) + Number(l.qty)) * 10_000) / 10_000);
    if ((dung.get(k) ?? 0) > lo.qty + 1e-9) {
      findings.push({ field: `lines[${i}].qty`, code: 'DNDC_LOT_OVER', title: `Dòng ${i + 1}: lô ${lo.lotNo} của ${l.sku} chỉ còn ${lo.qty}`, level: 'block' });
    }
    return { ...l, lotNo: lo.lotNo, expDate: lo.expDate };
  });
  return { lines: out, findings };
}

/** Lô đang còn tồn ở kho xuất mặc định của chi nhánh, theo mã, hạn gần trước (lô đầu = lô tự lấy). */
export async function loHang(ctx: ActionContext, branch: string, skus: string[]) {
  if (!branch || !skus.length) return { warehouseCode: '', items: [] as { sku: string; lots: Omit<LoTon, 'sku'>[] }[] };
  return ctx.data.module(async (tx) => {
    const wh = await defaultWarehouse(tx, branch);
    const lots = wh ? await lotsOf(tx, branch, wh, true, skus) : [];
    return { warehouseCode: wh ?? '', items: skus.map((sku) => ({ sku, lots: lots.filter((x) => x.sku === sku).map(({ sku: _s, ...x }) => x) })) };
  });
}

/** Tồn kho xuất + tên / ĐVT các mã (cho cột Tồn của form, máy bán dùng khi tìm hàng). Không có giá vốn. */
export async function hang(ctx: ActionContext, branch: string, skus: string[]) {
  if (!branch || !skus.length) return { warehouseCode: '', items: [] };
  return ctx.data.module(async (tx) => {
    const wh = await defaultWarehouse(tx, branch);
    const [names, stock] = await Promise.all([products(tx, skus), stockOf(tx, branch, wh, true, skus)]);
    return { warehouseCode: wh, items: skus.map((sku) => ({ sku, name: names.get(sku)?.name ?? '', unit: names.get(sku)?.unit ?? '', active: names.get(sku)?.active ?? false, stock: stock.get(sku) ?? 0 })) };
  });
}

export type SaveInput = {
  id?: string; version?: number; branchCode: string; toBranchCode: string; toWarehouseCode?: string; partnerCode?: string; partnerName?: string; reasonCode?: string;
  staffName?: string; note?: string; lines: LineIn[]; source: 'ketoan' | 'pos';
};

/** Kiểm + dựng phần đầu đề nghị (dùng chung lập / sửa). Khoá tồn kho xuất theo mã tới hết giao dịch. */
async function build(tx: Tx, i: SaveInput, docDate: string): Promise<Header> {
  const all = await branches(tx);
  const me = all.find((b) => b.code === i.branchCode);
  if (!me) throw findingsError(`Không có chi nhánh ${i.branchCode} trong danh mục kế toán`, [{ field: 'branchCode', code: 'DNDC_BRANCH_UNKNOWN', title: `Không có chi nhánh ${i.branchCode}`, level: 'block' }]);
  if (!i.toBranchCode) throw findingsError('Vui lòng chọn chi nhánh nhận', [{ field: 'toBranchCode', code: 'DNDC_TO_REQUIRED', title: 'Chưa chọn chi nhánh nhận', level: 'block' }]);
  const to = receiveCandidates(me.code, all).find((b) => b.code === i.toBranchCode);
  if (!to) {
    throw findingsError(`Chi nhánh ${i.toBranchCode} không nhận được hàng của ${me.code} — chỉ chuyển cho chi nhánh cùng cấp trên hoặc chi nhánh cấp trên`,
      [{ field: 'toBranchCode', code: 'DNDC_TO_NOT_ALLOWED', title: `Chi nhánh ${i.toBranchCode} không có trong danh sách chi nhánh nhận`, level: 'block' }]);
  }
  // [2026-12-10 kiennt] NT-KHO-013 — kho nhập: kho đang dùng của chi nhánh nhận; trống → kho mặc định của chi nhánh nhận (máy bán không gửi) (đóng góp)
  const toWhs = await warehousesOf(tx, [to.code]);
  const toWh = (i.toWarehouseCode ?? '').trim() || (toWhs.find((w) => w.isDefault) ?? (toWhs.length === 1 ? toWhs[0] : undefined))?.code || '';
  if (toWh && !toWhs.some((w) => w.code === toWh)) {
    throw findingsError(`Kho ${toWh} không phải kho đang dùng của chi nhánh nhận ${to.code}`, [{ field: 'toWarehouseCode', code: 'DNDC_TO_WAREHOUSE', title: `Kho nhập ${toWh} không thuộc chi nhánh ${to.code}`, level: 'block' }]);
  }
  const wh = await defaultWarehouse(tx, me.code);
  if (!wh) throw findingsError(`Chi nhánh ${me.code} chưa có kho đang dùng — khai kho ở Danh mục kho`, [{ field: 'branchCode', code: 'DNDC_NO_WAREHOUSE', title: 'Chi nhánh chưa có kho', level: 'block' }]);
  const skus = i.lines.map((l) => l.sku.trim()).filter(Boolean);
  const [names, stock] = await Promise.all([products(tx, skus), stockOf(tx, me.code, wh, true, skus, true)]);
  const c0 = checkLines(i.lines, names, stock);
  // NT-BH-131: lô chọn phải có trong tồn của kho xuất; hạn dùng theo lô.
  const loSkus = c0.lines.filter((l) => l.lotNo).map((l) => l.sku);
  const lo = kiemLo(c0.lines, loSkus.length ? await lotsOf(tx, me.code, wh, true, loSkus) : []);
  const c = { ...c0, lines: lo.lines, findings: [...c0.findings, ...lo.findings] };
  let partner: { code: string; name: string } | null = null;
  const pc = (i.partnerCode ?? '').trim();
  // Khách chỉ để tham khảo (không bắt buộc, không vào KHO01): mã có trong danh mục đối tượng thì lấy tên ở đó; mã khách của website
  // (máy bán tìm khách ở website) chưa có ở kế toán thì giữ nguyên mã + tên gửi lên, không chặn — như máy bán cũ.
  if (pc) partner = (await partnerByCode(tx, pc)) ?? { code: pc, name: (i.partnerName ?? '').trim() };
  if (c.findings.length) throw findingsError(`Chưa lưu được đề nghị: ${c.findings.map((f) => f.title).join(' · ')}`, c.findings);
  return {
    docDate, branchCode: me.code, warehouseCode: wh, toBranchCode: to.code, toBranchName: to.name, toWarehouseCode: toWh, partnerCode: partner?.code ?? null,
    partnerName: partner ? (i.partnerName?.trim() || partner.name) : null, reasonCode: (i.reasonCode ?? '').trim() || null,
    staffName: (i.staffName ?? '').trim(), note: (i.note ?? '').trim(), lines: c.lines, totalItems: c.totalItems, totalQty: c.totalQty,
  };
}

/** Lập mới (Chờ duyệt) hoặc sửa đề nghị đang chờ. */
export async function luuDeNghi(ctx: ActionContext, i: SaveInput) {
  const today = vnToday();
  const row = await ctx.data.module(async (tx) => {
    if (i.id) {
      const cur = await getPhieu(tx, i.id, true);
      const ok = canChange({ status: cur.status, branchCode: cur.branch_code, docDate: cur.doc_date }, { approver: isApprover(ctx), branches: ctx.branchScope, today });
      if (!ok.ok) throw Errors.conflict(ok.why, { cause: 'state', status: cur.status });
      if (i.version !== undefined && i.version !== cur.row_version) {
        throw Errors.conflict(`Đề nghị ${cur.doc_no} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version', status: cur.status });
      }
      if (cur.branch_code !== i.branchCode) throw findingsError('Không đổi được chi nhánh đề nghị của đề nghị đã lập', [{ field: 'branchCode', code: 'DNDC_BRANCH_FIXED', title: 'Chi nhánh đề nghị cố định', level: 'block' }]);
      const h = await build(tx, i, cur.doc_date);
      await updatePhieu(tx, i.id, h, ctx.actor.id);
      return getPhieu(tx, i.id);
    }
    const h = await build(tx, i, today);
    const no = await takeNo(tx, ctx.tenant.id, h.branchCode, today);
    const id = await insertPhieu(tx, ctx.tenant.id, no, h, i.source, ctx.actor.id, ctx.actor.name ?? '');
    return getPhieu(tx, id);
  });
  return toPhieu(row);
}

/** Người lập huỷ đề nghị đang chờ (người duyệt huỷ được mọi đề nghị đang chờ). */
export async function cancel(ctx: ActionContext, id: string, reason: string) {
  const today = vnToday();
  return toPhieu(await ctx.data.module(async (tx) => {
    const cur = await getPhieu(tx, id, true);
    const ok = canChange({ status: cur.status, branchCode: cur.branch_code, docDate: cur.doc_date }, { approver: isApprover(ctx), branches: ctx.branchScope, today });
    if (!ok.ok) throw Errors.conflict(ok.why, { cause: 'state', status: cur.status });
    await decide(tx, id, { status: 'cancelled', reason, actor: ctx.actor.id, actorName: ctx.actor.name ?? '' });
    return getPhieu(tx, id);
  }));
}

/** Người duyệt từ chối đề nghị đang chờ (lý do bắt buộc ≥ 5 ký tự). */
export async function reject(ctx: ActionContext, id: string, reason: string) {
  return toPhieu(await ctx.data.module(async (tx) => {
    const cur = await getPhieu(tx, id, true);
    // [2026-12-10 kiennt] NT-KHO-013 — đề nghị Đã duyệt (chưa lập phiếu) vẫn từ chối được (đóng góp)
    if (cur.status !== 'pending' && cur.status !== 'approved') throw Errors.conflict(`Đề nghị ${cur.doc_no} đang "${STATUS_LABEL[cur.status]}" — chỉ từ chối đề nghị Chờ duyệt / Đã duyệt`, { cause: 'state', status: cur.status });
    if (reason.trim().length < 5) throw findingsError('Nhập lý do từ chối (ít nhất 5 ký tự)', [{ field: 'reason', code: 'DNDC_REASON_REQUIRED', title: 'Thiếu lý do từ chối', level: 'block' }]);
    await decide(tx, id, { status: 'rejected', reason: reason.trim(), actor: ctx.actor.id, actorName: ctx.actor.name ?? '' });
    return getPhieu(tx, id);
  }));
}

export type ApproveInput = {
  step: 'approve' | 'prepare' | 'record' | 'abort'; note?: string; transfer?: { id: string; docNo: string; status?: string };
  // [2026-12-10 12:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-107: shop NHẬN duyệt — khuôn KHO01 mang `deNghiId`; lớp phân quyền chi nhánh kiểm đề nghị
  // (đang duyệt bởi chính người gọi, đúng chi nhánh, đúng dòng) rồi tính yêu cầu ở chi nhánh nhận (đóng góp)
  asReceiver?: boolean;
};

/** Duyệt — các bước approve / prepare / record / abort (xem đầu tệp). */
export async function duyetDeNghi(ctx: ActionContext, id: string, i: ApproveInput) {
  if (i.step === 'approve') {
    return toPhieu(await ctx.data.module(async (tx) => {
      const cur = await getPhieu(tx, id, true);
      if (cur.status === 'approved') return cur; // bấm lại: không ghi hai lần
      if (cur.status !== 'pending') throw Errors.conflict(`Đề nghị ${cur.doc_no} đang "${STATUS_LABEL[cur.status]}" — chỉ duyệt đề nghị Chờ duyệt`, { cause: 'state', status: cur.status });
      await markApproved(tx, id, ctx.actor.id, ctx.actor.name ?? '');
      return getPhieu(tx, id);
    }));
  }
  if (i.step === 'abort') {
    return toPhieu(await ctx.data.module(async (tx) => {
      const cur = await getPhieu(tx, id, true);
      if (cur.intent?.by === ctx.actor.id) await setIntent(tx, id, null, ctx.actor.id);
      return getPhieu(tx, id);
    }));
  }
  if (i.step === 'record') {
    const t = i.transfer;
    if (!t?.id || !t.docNo) throw findingsError('Thiếu phiếu chuyển kho KHO01 vừa lập', [{ field: 'transfer', code: 'DNDC_TRANSFER_REQUIRED', title: 'Thiếu phiếu KHO01', level: 'block' }]);
    return toPhieu(await ctx.data.module(async (tx) => {
      const cur = await getPhieu(tx, id, true);
      if (cur.status === 'converted' && cur.transfer?.id === t.id) return cur; // gửi lại cùng phiếu: không ghi hai lần
      if (cur.status !== 'approved' && cur.status !== 'pending') {
        throw Errors.conflict(`Đề nghị ${cur.doc_no} đang "${STATUS_LABEL[cur.status]}" — không ghi được phiếu chuyển kho`, { cause: 'state', status: cur.status });
      }
      await setTransfer(tx, id, { id: t.id, docNo: t.docNo, ...(t.status ? { status: t.status } : {}) }, ctx.actor.id, ctx.actor.name ?? '');
      return getPhieu(tx, id);
    }));
  }
  if (!ctx.can(KHO_TRANSFER_PERMISSION)) throw Errors.forbidden('Cần quyền Lập phiếu chuyển kho (KHO01) để duyệt — nhờ quản trị cho quyền kho:transfer-create');
  return ctx.data.module(async (tx) => {
    const cur = await getPhieu(tx, id, true);
    if (cur.intent && cur.intent.by !== ctx.actor.id && Date.now() - Date.parse(cur.intent.at) < INTENT_TTL_MS) {
      throw Errors.conflict(`Đề nghị ${cur.doc_no} đang được ${cur.intent.byName || cur.intent.by} duyệt — chờ xong rồi tải lại`,
        { cause: 'approve_busy', status: cur.status });
    }
    if (cur.status !== 'pending' && cur.status !== 'approved') {
      throw Errors.conflict(`Đề nghị ${cur.doc_no} đang "${STATUS_LABEL[cur.status]}" — chỉ duyệt đề nghị Chờ duyệt`, { cause: 'state', status: cur.status });
    }
    // Phiếu KHO01 lập NHÁP: chưa trừ tồn nên không chặn theo tồn ở đây — KHO01 kiểm tồn khi người lập bấm Duyệt xuất.
    const toWh = cur.to_warehouse_code || await defaultWarehouse(tx, cur.to_branch_code);
    if (cur.status === 'pending') await markApproved(tx, id, ctx.actor.id, ctx.actor.name ?? ''); // Duyệt kiêm tạo phiếu chuyển kho
    await setIntent(tx, id, { by: ctx.actor.id, ...(ctx.actor.name ? { byName: ctx.actor.name } : {}), at: new Date().toISOString() }, ctx.actor.id);
    const note = [`Theo đề nghị điều chuyển ${cur.doc_no}`, cur.note, i.note?.trim()].filter(Boolean).join(' · ');
    return {
      phieu: toPhieu(await getPhieu(tx, id)),
      /** Khuôn phiếu KHO01 (POST /api/v1/kho/transfers): kho xuất của đề nghị → kho nhập của đề nghị, NHÁP (sửa rồi Duyệt xuất ở KHO01). */
      payload: {
        ...(i.asReceiver ? { deNghiId: String(cur.id) } : {}),
        docDate: vnToday(), fromBranchCode: cur.branch_code, fromWarehouse: cur.warehouse_code, toBranchCode: cur.to_branch_code, toWarehouse: toWh,
        ...(cur.reason_code ? { reasonCode: cur.reason_code } : {}), note, mode: 'draft' as const,
        lines: cur.lines.map((l, n) => ({
          lineKey: `L${n + 1}`, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty,
          ...(l.lotNo ? { lotNo: l.lotNo } : {}), ...(l.expDate ? { expDate: l.expDate } : {}), ...(l.note ? { note: l.note } : {}),
        })),
      },
    };
  });
}
