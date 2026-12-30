// @bizcity-layer D modules/mua-hang
/**
 * Nghiệp vụ chứng từ mua hàng: lưu (máy chủ tự tính tiền, hạn, cảnh báo), gửi duyệt, duyệt (ghi sổ), duyệt ngoại lệ vượt
 * hạn mức, bỏ duyệt (huỷ chứng từ kế toán đã sinh), huỷ. Mỗi bước ghi nhật ký JSONL (log.ts).
 * Trạng thái và chuyển (ai được gửi / duyệt / bỏ duyệt / huỷ, từ trạng thái nào): modules/phan-quyen/permissions/mua-hang.json (nhóm document · workflow)
 * (documents.workflow, PHASES 3.5) — runtime core/workflow.ts.
 */
import { sql } from 'kysely';
import { ngayCT, coDongDichVu, computeDoc, computeExpDate, ganCtkm, invoiceKey, invoicesOf, isInboundLine, promoBoard, toShelfLife, type PDoc, type PLine } from '@bizcity/mua-hang-domain';
import { db, type Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { workflowActor } from '../../core/workflow.js';
import { workflowOf } from '../../modules/access/workflows.js';
import { documentService } from '../../kernel/public.js';
import { analyze, isOutsideOrder, loadCtx, loadSettings, withBrands, type Analysis } from './analysis.js';
import { payableLeft, postPurchase, refReceipts, spreadOverMany } from './posting.js';
import { ROLE_NHAP_TRUOC, kiemNhapTruoc, traTamTinhPhieuNhap } from './nhap-truoc.js';
import { logEvents, type LogRow } from './log.js';
import { dependentsOf, docInputSchema, FREEZE_KINDS, freezeOf, getDoc, khongHoaDon, listDocs, listDocsFor, nextDocNo, soTuCap, withUserLabels, withDebtStatus, withLedgerStatus, rowValues, ADJUST_KINDS, type AdjustInfo, type DocInput, type StoredDoc } from './store.js';
import { checkContract } from './hop-dong.js';
import { loadInvoices } from './hoa-don.js';
import { resolveWarehouse } from '../../modules/warehouses/default-warehouse.js';
import { sameTx, type ActionTx } from '@bizcity/platform/core/actions';
import { currentRequest } from '@bizcity/platform/core/request-context';
import { CONTROL_CHECK_CODES, contractTermsAt } from './kiem-soat-hop-dong.js';
import { ghiKiem } from '@bizcity/platform/core/nhat-ky-kiem';
import { apXuatVat, xuatVatMacDinhDong } from './xuat-vat-mua.js';
import { daoChungTuKeToan, lichSuDieuChinh } from './dieu-chinh.js';
import { buocTiep, cauHinhDuyet, coNhieuCap, kiemBuoc, quyenBuoc, quyTrinh, tenBuoc, type BuocDuyet, type BuocQuyTrinh, type HanhDong } from './duyet-nhieu-cap.js'; // [2026-12-30 12:25 PM Nguyễn Văn Thủy] VONG-DOI — luật duyệt theo vòng đời chung (đóng góp)
import { nguoiLamDuoc, type NguoiDuyet } from '../../modules/access/document-people.js'; // [2026-12-30 10:39 AM Nguyễn Văn Thủy] VFER-D1 — người duyệt từng khâu (đóng góp)
import { accessFor } from '../../modules/access/permission-routes.js'; // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — duyệt nhiều cấp QT.KS.02 (đóng góp)

// [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — đơn đặt: kho giao / kho dòng được là kho của chính chi nhánh nhận HOẶC của mọi chi nhánh con cháu bên trong (đệ quy theo cây chi nhánh) (đóng góp)
/** Kho của đơn đặt: phải đang dùng và thuộc một trong các chi nhánh `goc` hoặc chi nhánh con cháu của chúng. */
async function khoTrongNhanh(trx: Db, tenantId: string, goc: string[], whCode: string): Promise<string> {
  const w = await trx.selectFrom('warehouses as w').innerJoin('branches as b', 'b.id', 'w.branch_id').select(['w.code', 'w.is_active', 'b.id as bid', 'b.code as bcode'])
    .where('w.tenant_id', '=', tenantId).where('w.code', '=', whCode).executeTakeFirst();
  if (!w) throw Errors.validation(`Phân kho ${whCode} không có trong danh mục kho (DM12)`);
  if (!w.is_active) throw Errors.validation(`Phân kho ${whCode} đang ngừng dùng`);
  const goc1 = new Set(goc.filter(Boolean));
  if (!goc1.size) return w.code;
  // cây đơn vị DM16 = branches.unit_parent_id (cùng cây màn chọn chi nhánh / kho dùng)
  const bs = (await sql<{ id: string; code: string; unit_parent_id: string | null }>`SELECT id, code, unit_parent_id FROM branches WHERE tenant_id = ${tenantId}`.execute(trx)).rows;
  const byId = new Map(bs.map((b) => [String(b.id), b]));
  const seen = new Set<string>();
  for (let cur = byId.get(String(w.bid)); cur && !seen.has(String(cur.id)); cur = cur.unit_parent_id ? byId.get(String(cur.unit_parent_id)) : undefined) {
    seen.add(String(cur.id));
    if (goc1.has(cur.code)) return w.code;
  }
  // [2026-12-09 08:30 AM Nguyễn Văn Thủy] MH — lỗi 08/12 "phân kho KHOTH-VNA không thuộc chi nhánh nhận": kho cũng là một đơn vị trên cây cơ cấu (cùng mã) nằm
  //   trong nhánh chi nhánh nhận — chấp nhận theo vị trí đơn vị đó, không chỉ theo chi nhánh chủ kho (đóng góp)
  const donVi = bs.find((b) => b.code === w.code);
  const seen2 = new Set<string>();
  for (let cur = donVi; cur && !seen2.has(String(cur.id)); cur = cur.unit_parent_id ? byId.get(String(cur.unit_parent_id)) : undefined) {
    seen2.add(String(cur.id));
    if (goc1.has(cur.code)) return w.code;
  }
  throw Errors.validation(`Phân kho ${whCode} (thuộc chi nhánh ${w.bcode}) không nằm trong chi nhánh nhận ${[...goc1].join(', ')} hay chi nhánh con của nó`);
}

/** `code` là chi nhánh con cháu (nhiều cấp) của `goc` theo cây DM16. */
async function laNhanhCon(trx: Db, tenantId: string, goc: string, code: string): Promise<boolean> {
  const bs = (await sql<{ id: string; code: string; unit_parent_id: string | null }>`SELECT id, code, unit_parent_id FROM branches WHERE tenant_id = ${tenantId}`.execute(trx)).rows;
  const byId = new Map(bs.map((b) => [String(b.id), b]));
  const seen = new Set<string>();
  for (let cur = bs.find((b) => b.code === code); cur && !seen.has(String(cur.id)); cur = cur.unit_parent_id ? byId.get(String(cur.unit_parent_id)) : undefined) {
    seen.add(String(cur.id));
    if (cur.code === goc) return true;
  }
  return false;
}

/** Kho thuộc một chi nhánh CON CHÁU của `branchCode` (không phải chính nó) → mã chi nhánh chủ kho; còn lại undefined. */
async function nhanhConCuaKho(trx: Db, tenantId: string, branchCode: string, whCode: string): Promise<string | undefined> {
  const w = await trx.selectFrom('warehouses as w').innerJoin('branches as b', 'b.id', 'w.branch_id').select(['b.id as bid', 'b.code as bcode'])
    .where('w.tenant_id', '=', tenantId).where('w.code', '=', whCode).executeTakeFirst();
  if (!w || w.bcode === branchCode) return undefined;
  const bs = (await sql<{ id: string; code: string; unit_parent_id: string | null }>`SELECT id, code, unit_parent_id FROM branches WHERE tenant_id = ${tenantId}`.execute(trx)).rows;
  const byId = new Map(bs.map((b) => [String(b.id), b]));
  const seen = new Set<string>();
  for (let cur = byId.get(String(w.bid)); cur && !seen.has(String(cur.id)); cur = cur.unit_parent_id ? byId.get(String(cur.unit_parent_id)) : undefined) {
    seen.add(String(cur.id));
    if (cur.code === branchCode) return w.bcode;
  }
  return undefined;
}

/** Phiếu mua có hàng ra / vào kho (đơn đặt chưa vào kho; chi phí, thưởng chỉ điều chỉnh giá trị). */
/** [2026-12-11 Nguyễn Văn Thủy] HOADONZ — số tệp đính kèm (chưa gỡ) của phiếu mua, đính kèm chung doc_ref mua-hang.document:<id> (đóng góp) */
async function soTepPhieu(trx: Db, tenantId: string, id: string): Promise<number> {
  const r = await trx.selectFrom('document_attachments').select(sql<string>`COUNT(*)`.as('n')).where('tenant_id', '=', tenantId)
    .where('doc_ref', '=', `mua-hang.document:${id}`).where('archived_at', 'is', null).executeTakeFirst();
  return Number(r?.n ?? 0);
}

const STOCK_KINDS: string[] = ['receipt', 'return', 'exchange', 'gift_in', 'gift_out'];

/** Máy trạng thái của chứng từ mua hàng — khai ở modules/phan-quyen/permissions/mua-hang.json (nhóm document · workflow). */
export const purchaseWorkflow = workflowOf('mua-hang.purchase-document');
const wf = purchaseWorkflow;
/** Không sửa nội dung được: đã duyệt / hoàn tất / huỷ. Phiếu chờ duyệt vẫn sửa được (như trước khi khai workflow). */
const LOCKED = new Set([...wf.statesIn('approved'), ...wf.statesIn('done'), ...wf.statesIn('cancelled')]);
// [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — đang trong quy trình duyệt (chưa ghi sổ) vẫn sửa được; sửa xong quy trình duyệt chạy lại từ đầu (đóng góp)
/** Đã qua duyệt cuối (ghi sổ / đơn đã duyệt / hoàn tất): không sửa nội dung, không xoá. */
const DA_DUYET = new Set([...wf.statesIn('approved'), ...wf.statesIn('done')]);
const QUA_KHAU = new Set(['checked', 'pending_final', 'received', 'invoice_checked']);
/** Vết duyệt nhiều cấp lưu ở data.duyet của phiếu. */
interface VetDuyet { buoc: BuocDuyet | 'sua' | 'trinh'; hanhDong: HanhDong | 'sua' | 'trinh'; tu: string; den: string; by: string; actor: string; at: string; lyDo?: string }
const vetCua = (data: Record<string, unknown>): VetDuyet[] => (Array.isArray(data.duyet) ? (data.duyet as VetDuyet[]) : []);

function toPDoc(input: DocInput, id = 'new'): PDoc {
  return { ...(input as unknown as PDoc), id, status: 'draft', docNo: input.docNo ?? '', refIds: input.refIds ?? [] };
}

/** Tóm tắt cảnh báo lưu kèm phiếu (danh sách hiện số lỗi / cảnh báo mà không phải tính lại). */
// [2026-11-30 04:20 PM kiennt] NT-DM-021 — dòng gửi thuế trống (mặt hàng chưa khai thuế, giao diện để trống bắt chọn tay):
//   dòng hàng mua → báo lỗi rõ, không tự lấy thuế; dòng quà / hàng tặng (0đ, không ra tiền thuế) → loại thuế mặc định theo ngày như trước (đóng góp)
function thueTrongDong(raw: unknown): unknown {
  const d = raw as { docDate?: unknown; lines?: unknown } | null;
  if (!d || !Array.isArray(d.lines)) return raw;
  const macDinh = typeof d.docDate === 'string' && d.docDate > '2026-12-31' ? '10' : '8';
  const thieu: string[] = [];
  const lines = (d.lines as Record<string, unknown>[]).map((l, i) => {
    if (!l || typeof l.taxCode !== 'string' || l.taxCode.trim()) return l;
    if ((l.lineType ?? 'buy') === 'buy') { thieu.push(`${i + 1} (${String(l.sku ?? '')})`); return l; }
    return { ...l, taxCode: macDinh };
  });
  if (thieu.length) throw Errors.validation(`Dòng ${thieu.join(', ')}: chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn tay trên dòng`, { reason: 'MUA_HANG_LINE_NO_TAX' });
  return { ...d, lines };
}
/** Bản dùng cho tính thử (analyze): không ném lỗi — dòng thiếu thuế tạm dùng KCT (không thuế) để tính, trả danh sách dòng thiếu để báo. */
function thueTrongDongXem(raw: unknown): { raw: unknown; thieu: { stt: number; sku: string; lineKey: string }[] } {
  const d = raw as { docDate?: unknown; lines?: unknown } | null;
  if (!d || !Array.isArray(d.lines)) return { raw, thieu: [] };
  const macDinh = typeof d.docDate === 'string' && d.docDate > '2026-12-31' ? '10' : '8';
  const thieu: { stt: number; sku: string; lineKey: string }[] = [];
  const lines = (d.lines as Record<string, unknown>[]).map((l, i) => {
    if (!l || typeof l.taxCode !== 'string' || l.taxCode.trim()) return l;
    if ((l.lineType ?? 'buy') === 'buy') { if (l.sku) thieu.push({ stt: i + 1, sku: String(l.sku), lineKey: String(l.lineKey ?? '') }); return { ...l, taxCode: 'KCT' }; }
    return { ...l, taxCode: macDinh };
  });
  return { raw: { ...d, lines }, thieu };
}
const checksOf = (a: Analysis) => a.checks.map(({ level, code, text, blocking }) => ({ level, code, text, blocking: Boolean(blocking) }));

/** Dòng nhật ký cho các cảnh báo + chính sách đã áp. */
function logRowsFor(d: PDoc, a: Analysis, user: string, withTrace: boolean): Omit<LogRow, 'ts'>[] {
  const ev = (code: string) => (code.startsWith('price') ? 'price_check' : code.startsWith('credit') ? 'limit_check' : code.startsWith('invoice') || code.startsWith('po_') ? 'invoice_mismatch' : code.includes('expir') || code === 'lot_missing' ? 'lot_check' : code === 'gift_qty' ? 'gift_check' : '');
  const rows: Omit<LogRow, 'ts'>[] = a.checks.filter((c) => c.level !== 'info' && ev(c.code)).map((c) => ({ event: ev(c.code), docNo: d.docNo, user, data: { level: c.level, code: c.code, text: c.text } }));
  if (withTrace) for (const t of a.calc.trace) rows.push({ event: 'policy_applied', docNo: d.docNo, user, data: { policy: t.policy, kind: t.kind, text: t.text, amount: t.amount } });
  return rows;
}

const OVERRIDABLE = new Set(['credit_exceeded', 'code_swap', 'po_none', 'inv_qty_diff']);

/** Những gì đổi giữa hai lần ghi phiếu — ghi nhật ký để ai cũng xem được "sửa gì, từ gì sang gì". */
export function docChanges(b: StoredDoc, a: StoredDoc): string[] {
  const out: string[] = [];
  const v = (n: number) => Math.round(n).toLocaleString('vi-VN');
  const cmp = (label: string, x: unknown, y: unknown) => { if (String(x ?? '') !== String(y ?? '')) out.push(`${label}: ${String(x ?? '—') || '—'} → ${String(y ?? '—') || '—'}`); };
  cmp('Ngày', b.docDate, a.docDate); cmp('NCC', b.partnerCode, a.partnerCode); cmp('Chi nhánh', b.branchCode, a.branchCode);
  cmp('Số hoá đơn', b.invoice?.no, a.invoice?.no); cmp('Ngày nhận hoá đơn', b.receivedDate, a.receivedDate); cmp('Ghi chú', b.note, a.note);
  if (b.totals.total !== a.totals.total) out.push(`Tổng tiền: ${v(b.totals.total)} → ${v(a.totals.total)}`);
  const key = (l: StoredDoc['lines'][number]) => `${l.sku}|${l.lineType}`;
  const bm = new Map(b.lines.map((l) => [key(l), l])), am = new Map(a.lines.map((l) => [key(l), l]));
  for (const [k, l] of am) {
    const o = bm.get(k);
    if (!o) out.push(`Thêm dòng ${l.sku} SL ${l.qty} × ${v(l.price)}`);
    else if (o.qty !== l.qty || o.price !== l.price || (o.discountPct ?? 0) !== (l.discountPct ?? 0)) out.push(`Dòng ${l.sku}: SL ${o.qty} → ${l.qty}, giá ${v(o.price)} → ${v(l.price)}${(o.discountPct ?? 0) !== (l.discountPct ?? 0) ? `, CK ${o.discountPct ?? 0}% → ${l.discountPct ?? 0}%` : ''}`);
  }
  for (const [k, l] of bm) if (!am.has(k)) out.push(`Bỏ dòng ${l.sku} SL ${l.qty}`);
  if (JSON.stringify(b.term ?? null) !== JSON.stringify(a.term ?? null)) out.push('Đổi điều khoản thanh toán riêng của phiếu');
  return out.slice(0, 40);
}
export const purchaseService = {
  list: async (auth: AuthContext, f: Parameters<typeof listDocs>[2] = {}) => withLedgerStatus(db, auth.tenantId, await withDebtStatus(db, auth.tenantId, await withUserLabels(db, auth.tenantId, await listDocs(db, auth.tenantId, f)))),

  async get(auth: AuthContext, id: string): Promise<{ doc: StoredDoc; analysis: Analysis; duyet: { nhieuCap: boolean; tiep: { buoc: BuocDuyet; hanhDong: HanhDong; ten: string; quyen: string } | null; vet: VetDuyet[] } }> {
    const doc = await getDoc(db, auth.tenantId, id);
    const docs = await listDocsFor(db, auth.tenantId, doc);
    // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — khâu duyệt kế tiếp + vết duyệt (giao diện hiện đúng nút của khâu, dải người đã duyệt) (đóng góp)
    const cdd = await cauHinhDuyet(db, auth.tenantId, doc);
    const row = await db.selectFrom('purchase_documents').select('data').where('id', '=', id).executeTakeFirst();
    const vet0 = vetCua((row?.data ?? {}) as Record<string, unknown>);
    const tiep = buocTiep(doc, cdd, vet0);
    // [2026-12-29 04:44 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — khâu kế tiếp kèm mã quyền của khâu: giao diện khoá nút có lý do khi người xem không giữ quyền (máy chủ vẫn kiểm ở kiemBuoc) (đóng góp)
    const duyet = { nhieuCap: coNhieuCap(doc, cdd), tiep: tiep ? { ...tiep, ten: tenBuoc(cdd, tiep.buoc), quyen: quyenBuoc(cdd, tiep.buoc) } : null, vet: vet0 };
    return { doc, analysis: await analyze(db, auth.tenantId, doc, await loadCtx(db, auth.tenantId, docs)), duyet };
  },

  // [2026-12-30 10:39 AM Nguyễn Văn Thủy] VFER-D1 — trình duyệt của một phiếu: mọi bước theo cài đặt, bước nào ai làm lúc nào, ai đủ quyền làm bước đang chờ / sắp tới (đóng góp)
  async trinhDuyet(auth: AuthContext, id: string): Promise<{ doc: { id: string; docNo: string; kind: string; status: string; branchCode: string | null; total: number; createdByName: string }; buoc: (BuocQuyTrinh & { lam?: { by: string; at?: string }; nguoi: NguoiDuyet[] })[]; lichSu: (VetDuyet & { ten?: string })[] }> {
    const doc = await getDoc(db, auth.tenantId, id);
    const cdd = await cauHinhDuyet(db, auth.tenantId, doc);
    const row = await db.selectFrom('purchase_documents').select('data').where('id', '=', id).executeTakeFirst();
    const vet = vetCua((row?.data ?? {}) as Record<string, unknown>);
    const ds = quyTrinh(doc, cdd, vet);
    const can = ds.filter((b) => b.trangThai === 'dang' || b.trangThai === 'cho').map((b) => b.quyen).filter((q): q is string => !!q);
    const ai = doc.branchCode ? await nguoiLamDuoc(auth, [...new Set(can)], doc.branchCode, accessFor) : new Map<string, NguoiDuyet[]>();
    return {
      doc: { id: doc.id, docNo: doc.docNo, kind: doc.kind, status: doc.status, branchCode: doc.branchCode ?? null, total: Number(doc.totals?.total ?? 0), createdByName: doc.createdByName },
      buoc: ds.map((b) => {
        const v = b.buoc === 'submit' ? null : [...vet].reverse().find((x) => x.buoc === b.buoc);
        const lam = b.trangThai !== 'xong' ? undefined : b.buoc === 'submit' ? { by: doc.createdByName } : v ? { by: v.by, at: v.at } : undefined;
        return { ...b, ...(lam ? { lam } : {}), nguoi: b.trangThai === 'xong' || !b.quyen ? [] : ai.get(b.quyen) ?? [] };
      }),
      // [2026-12-30 12:45 PM Nguyễn Văn Thủy] VONG-DOI — lịch sử kèm tên khâu theo vòng đời (khâu tự thêm không đổi trạng thái) (đóng góp)
      lichSu: vet.map((v) => (v.buoc === 'sua' || v.buoc === 'trinh' ? v : { ...v, ten: tenBuoc(cdd, v.buoc as BuocDuyet) })),
    };
  },

  /** Chạy bộ máy cho phiếu đang nhập (chưa lưu). */
  async analyze(auth: AuthContext, raw: unknown): Promise<Analysis> {
    return db.transaction().execute((trx) => purchaseService.analyzeIn(trx, auth, raw));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async analyzeIn(trx: ActionTx, auth: AuthContext, raw: unknown): Promise<Analysis> {
    // [2026-12-01 09:44 AM kiennt] NT-MH-033 — phiếu đang nhập có dòng hàng mua chưa chọn thuế: vẫn tính thử (dòng đó tạm không thuế),
    // kèm một dòng kiểm tra chặn rõ ràng thay vì lỗi kỹ thuật "Mã số thuế: không được để trống" (đóng góp)
    const { raw: raw2, thieu } = thueTrongDongXem(raw);
    const input = await withBrands(trx, auth.tenantId, docInputSchema.parse(raw2));
    const docs = await listDocsFor(trx, auth.tenantId, input);
    const pdoc = toPDoc(input, input.id ?? 'new');
    const ctx = await loadCtx(trx, auth.tenantId, docs);
    const a = await analyze(trx, auth.tenantId, pdoc, ctx);
    // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT mặc định của dòng chưa chọn (kế thừa đơn / chính sách / ô Khai thuế) — form hiện đúng ô (đóng góp)
    a.xuatVatMacDinh = await xuatVatMacDinhDong(trx, auth.tenantId, pdoc, ctx.policies, docs);
    if (thieu.length) a.checks.unshift(...thieu.map((x) => ({ level: 'error' as const, code: 'line_no_tax', blocking: true, lineKey: x.lineKey, text: `Dòng ${x.stt} (${x.sku}): chưa chọn thuế suất — mặt hàng chưa khai thuế ở danh mục, chọn tay trên dòng` })));
    return a;
  },

  async save(auth: AuthContext, raw: unknown, id?: string): Promise<StoredDoc> {
    return db.transaction().execute((trx) => purchaseService.saveIn(trx, auth, raw, id));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: opts.boKiemXuatVat — lượt lưu nội bộ (tách hàng không xuất VAT) không xét quyền / khoá ô Xuất VAT (đóng góp)
  async saveIn(trx: ActionTx, auth: AuthContext, raw: unknown, id?: string, opts: { boKiemXuatVat?: boolean } = {}): Promise<StoredDoc> {
    // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — lập phiếu điều chỉnh: thân yêu cầu mang adjustOf { id, reason } của phiếu đã ghi sổ (đóng góp)
    const dcYeuCau = !id ? (raw as { adjustOf?: { id?: unknown; reason?: unknown } } | null)?.adjustOf : undefined;
    const dcId = dcYeuCau && /^[1-9][0-9]*$/.test(String(dcYeuCau.id ?? '')) ? String(dcYeuCau.id) : undefined;
    const parsed = docInputSchema.parse(thueTrongDong(raw));
    let dcGoc: StoredDoc | undefined;
    if (dcId) {
      dcGoc = await getDoc(trx, auth.tenantId, dcId, true);
      if (dcGoc.status !== 'approved') throw Errors.conflict(`Phiếu ${dcGoc.docNo} chưa ghi sổ (hoặc đã huỷ / đã được điều chỉnh) — không lập điều chỉnh được`);
      if (dcGoc.adjustedBy) throw Errors.conflict(`Phiếu ${dcGoc.docNo} đã có phiếu điều chỉnh ${dcGoc.adjustedBy.docNo} — mở phiếu đó`);
      if (dcGoc.kind !== parsed.kind) throw Errors.validation('Phiếu điều chỉnh phải cùng loại chứng từ với phiếu được điều chỉnh');
      if (parsed.docNo === dcGoc.docNo) parsed.docNo = '';
    }
    let doiSo: { from: string; to: string } | undefined;
    const saved = await sameTx(trx, async (trx) => {
      const input = await withBrands(trx, auth.tenantId, parsed);
      // Chỉ đọc chứng từ liên quan (cùng NCC / nhãn / phiếu gắn) — trùng số phiếu khác NCC do ràng buộc CSDL chặn.
      const docs = await listDocsFor(trx, auth.tenantId, { ...input, id });
      const cur = id ? docs.find((d) => d.id === id) : undefined;
      if (id && !cur) throw Errors.notFound('chứng từ mua hàng');
      if (cur && LOCKED.has(cur.status)) throw Errors.conflict(cur.status === 'approved' ? (cur.kind === 'order' ? 'Đơn đã duyệt: Mở lại đơn rồi mới sửa được' : 'Phiếu đã ghi sổ: bấm Lập điều chỉnh để sửa') : 'Phiếu đã huỷ');
      // [2026-12-30 11:39 AM Nguyễn Văn Thủy] VFER-D1 — sửa phiếu đã trình (chưa duyệt cuối): phiếu về Nháp, các bước đã duyệt không còn tính — người lập bấm Gửi lại trình duyệt (đóng góp)
      const chayLai = !!cur && (QUA_KHAU.has(cur.status) || cur.status === 'pending_approval');
      const vetCu = id ? vetCua(((await trx.selectFrom('purchase_documents').select('data').where('id', '=', id).executeTakeFirst())?.data ?? {}) as Record<string, unknown>) : [];
      if (cur && cur.kind !== input.kind) throw Errors.validation('Không đổi được loại chứng từ');
      const doc = toPDoc(input, id ?? 'new');
      // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — PHIẾU NHẬP NHIỀU HOÁ ĐƠN: danh sách invoices là chuẩn (gửi lên kể cả rỗng), invoice = hoá đơn đầu;
      // hoá đơn mới đóng dấu người thêm / lúc thêm, ghi nhật ký thêm / bỏ. Phiếu khác loại không mang danh sách (đóng góp)
      if (doc.kind === 'receipt' && Array.isArray(input.invoices)) {
        const truoc = new Map(invoicesOf(cur ?? {}).map((i) => [invoiceKey(i), i]));
        const luc = new Date().toISOString();
        const seen = new Set<string>();
        doc.invoices = (input.invoices ?? []).map((i) => {
          const k = invoiceKey(i);
          if (seen.has(k)) throw Errors.validation(`Hoá đơn ${k} ghi hai lần trên phiếu`);
          seen.add(k);
          const old = truoc.get(k);
          return { ...i, by: old?.by ?? auth.actorName, at: old?.at ?? luc };
        });
        const f = doc.invoices[0];
        if (f) doc.invoice = { no: f.no, ...(f.serial ? { serial: f.serial } : {}), date: f.date, ...(f.total !== undefined ? { total: f.total } : {}) };
        else delete doc.invoice;
        if (!doc.invoices.length) delete doc.invoices;
        const them = [...seen].filter((k) => !truoc.has(k)), bo = [...truoc.keys()].filter((k) => !seen.has(k));
        if (cur && (them.length || bo.length)) await logEvents(auth.tenantId, [
          ...them.map((k) => ({ event: 'invoice_added', docNo: cur.docNo, user: auth.actorName, data: { invoice: k, adjusts: doc.invoices?.find((i) => invoiceKey(i) === k)?.adjusts } })),
          ...bo.map((k) => ({ event: 'invoice_removed', docNo: cur.docNo, user: auth.actorName, data: { invoice: k } })),
        ]);
      } else if (doc.kind !== 'receipt') delete doc.invoices;
      // Đơn đặt: danh sách kho giao (tham chiếu) = kho tích ở đầu đơn + kho của các dòng; "Giao tại kho" (cũ) = kho đầu.
      if (doc.kind === 'order') {
        const ds = [...new Set([...(doc.deliveryWarehouses ?? []), doc.deliveryWarehouse ?? '', ...doc.lines.map((l) => l.warehouseCode ?? '')].filter(Boolean))];
        if (ds.length) {
          const co = new Set((await trx.selectFrom('warehouses').select('code').where('tenant_id', '=', auth.tenantId).where('code', 'in', ds).execute()).map((w) => w.code));
          const sai = ds.filter((c) => !co.has(c));
          if (sai.length) throw Errors.validation(`Kho giao ${sai.join(', ')} không có trong danh mục kho`);
        }
        doc.deliveryWarehouses = ds.length ? ds : undefined;
        if (!doc.deliveryWarehouse && ds[0]) doc.deliveryWarehouse = ds[0];
        // [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — chi nhánh nhận đầu đơn (chọn nhiều): luôn gồm chi nhánh nhận của mọi dòng — không để dòng nhận ở chi nhánh ngoài danh sách (đóng góp)
        if (doc.receiveBranches?.length) {
          const rb = [...new Set([...doc.receiveBranches, ...doc.lines.filter((l) => l.sku).map((l) => l.branchCode || doc.deliveryBranch || doc.branchCode)])];
          doc.receiveBranches = rb;
        }
      } else { delete doc.deliveryWarehouses; delete doc.receiveBranches; }
      // [2026-11-30 11:17 AM kiennt] NT-DM-020 — dòng nhập kho chưa ghi hạn dùng: tự tính theo thời hạn sử dụng của mặt hàng (NSX hoặc ngày nhập + thời hạn;
      // tháng 30 ngày, năm 365 ngày) — phiếu tạo qua API / nhập Excel khớp với form. Hạn dùng đã ghi giữ nguyên (đóng góp)
      {
        const can = doc.lines.filter((l) => l.sku && !l.expDate && isInboundLine(doc.kind, l));
        if (can.length) {
          const hsd = new Map((await trx.selectFrom('products').select(['sku', 'shelf_life_value', 'shelf_life_unit', 'shelf_life_basis'])
            .where('tenant_id', '=', auth.tenantId).where('sku', 'in', [...new Set(can.map((l) => l.sku))]).where('shelf_life_value', 'is not', null).execute())
            .map((p) => [p.sku, toShelfLife(p.shelf_life_value, p.shelf_life_unit, p.shelf_life_basis)]));
          for (const l of can) { const d = computeExpDate(hsd.get(l.sku), { mfgDate: l.mfgDate, docDate: ngayCT(doc) }); if (d) l.expDate = d; }
        }
      }
      // [2026-11-18 12:00 AM Nguyễn Văn Thủy] MH — hợp đồng: trống mà phiếu gắn phiếu thuộc hợp đồng (nhập từ đơn, trả / chi phí / trả tiền theo phiếu nhập) thì kế thừa; có thì kiểm (đóng góp)
      // [2026-11-19 12:00 AM Nguyễn Văn Thủy] MH — mọi phiếu thuộc hợp đồng đều mang số hợp đồng: phiếu gắn chứng từ của NHIỀU hợp đồng thì tách phiếu
      // (công nợ theo hợp đồng không chia được một khoản cho hai hợp đồng); phiếu thưởng lấy hợp đồng của chính sách (đóng góp)
      if (doc.refIds?.length) {
        const refs = docs.filter((d) => doc.refIds!.includes(d.id));
        // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — hợp đồng chỉ kế thừa / so với chứng từ gắn kèm CÙNG NCC: chi phí vận chuyển của NCC vận tải gắn phiếu nhập
        // của NCC hàng là hai hợp đồng của hai bên — không bắt trùng (đóng góp)
        const codes = [...new Set(refs.filter((d) => d.partnerCode === doc.partnerCode).map((d) => d.contractCode ?? ''))];
        if (codes.length > 1) throw Errors.validation(`Phiếu gắn chứng từ của nhiều hợp đồng khác nhau (${codes.map((c) => c || 'không theo hợp đồng').join(', ')}) — lập mỗi hợp đồng một phiếu để công nợ theo hợp đồng đúng`);
        const ref = codes[0] ?? '';
        if (!doc.contractCode && ref) doc.contractCode = ref;
        else if (ref && doc.contractCode && doc.contractCode !== ref) throw Errors.validation(`Chứng từ gắn kèm thuộc hợp đồng ${ref}, phiếu đang chọn hợp đồng ${doc.contractCode} — chọn lại cho khớp`);
        // [2026-11-20 12:00 AM Nguyễn Văn Thủy] MH — phiếu nhập theo đơn kế thừa kế hoạch hoá đơn của đơn khi chưa khai (đóng góp)
        const don = refs.find((d) => d.kind === 'order' && d.invoicePlan);
        if (doc.kind === 'receipt' && !doc.invoicePlan && don) doc.invoicePlan = don.invoicePlan;
      }
      if (!doc.contractCode && doc.kind === 'rebate' && doc.rebate?.policyCode) {
        const pol = await trx.selectFrom('purchase_policies').select('scope').where('tenant_id', '=', auth.tenantId).where('code', '=', doc.rebate.policyCode).executeTakeFirst();
        const hd = (pol?.scope as { contractCode?: string } | undefined)?.contractCode;
        if (hd) doc.contractCode = hd;
      }
      if (doc.contractCode) {
        await checkContract(trx, auth.tenantId, doc.contractCode, doc.partnerCode, cur?.contractCode === doc.contractCode, doc.docDate, doc);
        // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1 / 6.3: phiếu lưu PHIÊN BẢN hợp đồng hiệu lực ở NGÀY PHIẾU (1 + số phụ lục đã duyệt có hiệu lực ≤ ngày phiếu);
        // sửa phiếu không đổi hợp đồng / ngày thì giữ phiên bản cũ (đóng góp)
        if (cur?.contractCode === doc.contractCode && (cur ? ngayCT(cur) : undefined) === ngayCT(doc) && cur?.contractVersion) doc.contractVersion = cur.contractVersion;
        else doc.contractVersion = (await contractTermsAt(trx, auth.tenantId, doc.contractCode, ngayCT(doc))).version;
      } else delete doc.contractVersion;
      // Thiếu hợp đồng / sai phạm vi: quy tắc kiểm soát 3 mức ở phân tích phiếu (GĐ6.3) — phiếu luôn lưu được Nháp.
      // Phiếu hàng (trừ đơn đặt): mọi dòng thuộc một phân kho của chi nhánh — trống thì kho mặc định, sai chi nhánh thì báo lỗi.
      // [2026-11-26 04:40 PM Nguyễn Văn Thủy] MH — HT19 'Phân kho SH001-KHH không thuộc chi nhánh VPT': phiếu nhập lập từ đơn "Giao tại kho" của chi nhánh con
      // → phiếu ghi ở chi nhánh con chủ kho (nơi hàng thực nhận, như đơn giao nhiều chi nhánh) thay vì báo lỗi (đóng góp)
      // [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — mục đích mua không qua kho / dịch vụ: không phân kho, không ghi kho (lọc theo chi nhánh lập) (đóng góp)
      const khongQuaKho = doc.kind === 'receipt' && Boolean(doc.purposeCode) && (await trx.selectFrom('stock_purposes').select('to_stock').where('tenant_id', '=', auth.tenantId)
        .where('code', '=', doc.purposeCode!).where('direction', '=', 'purchase').executeTakeFirst())?.to_stock === false;
      if (khongQuaKho) { delete doc.warehouseCode; for (const l of doc.lines) delete l.warehouseCode; }
      // [2026-12-09 kiennt] NT-MH-053 — Chờ ghi tăng: thẻ lập sau ở phân hệ Tài sản, dòng không mang mã thẻ; mục đích qua kho thì bỏ lựa chọn (đóng góp)
      if (doc.cachGhiTang === 'cho') { if (!khongQuaKho) delete doc.cachGhiTang; else for (const l of doc.lines) delete l.assetCodes; }
      if (STOCK_KINDS.includes(doc.kind) && !khongQuaKho && doc.warehouseCode) {
        const con = await nhanhConCuaKho(trx, auth.tenantId, doc.branchCode, doc.warehouseCode);
        // Chi nhánh lập phiếu giữ nguyên (workBranchCode); chi nhánh nhập kho / ghi sổ = chi nhánh chủ kho (con cháu, nhiều cấp).
        if (con) { doc.workBranchCode = cur?.workBranchCode ?? doc.workBranchCode ?? doc.branchCode; doc.branchCode = con; }
      }
      if (STOCK_KINDS.includes(doc.kind) && !khongQuaKho) doc.warehouseCode = (await resolveWarehouse(trx, auth.tenantId, doc.branchCode, doc.warehouseCode)) || undefined;
      else delete doc.warehouseCode;
      // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — chi nhánh đang làm việc ghi một lần lúc lập; phân kho từng dòng phải thuộc chi nhánh nhận của dòng (đóng góp)
      doc.workBranchCode = cur?.workBranchCode ?? doc.workBranchCode ?? currentRequest()?.workBranch ?? doc.branchCode;
      // [2026-12-07 Nguyễn Văn Thủy] KHO — nhập trước, mua sau: chứng từ mua hoàn thiện phiếu nhập kho có sẵn — kiểm cùng chi nhánh / NCC, phiếu chưa có chứng từ mua khác (đóng góp)
      if (doc.kind === 'receipt' && doc.stockReceiptKey) await kiemNhapTruoc(trx, auth.tenantId, { id, stockReceiptKey: doc.stockReceiptKey, branchCode: doc.branchCode, partnerCode: doc.partnerCode, boQua: dcGoc?.id ?? cur?.adjustOf?.id });
      else delete doc.stockReceiptKey;
      const isOrder = doc.kind === 'order';
      // Đơn đặt: "Giao tại kho" có thể là kho của chi nhánh con → deliveryBranch = chi nhánh đó (phiếu nhập lập ở chi nhánh con).
      // [2026-12-07 Nguyễn Văn Thủy] MH-NHAN — đơn đặt chỉ MỘT chi nhánh nhận (chi nhánh lập hoặc con cháu, đệ quy); mọi dòng về chi nhánh đó, không phân kho
      // từng dòng, không báo lỗi phân kho — kho giao = kho đã chọn nếu nằm trong nhánh, không thì kho mặc định của chi nhánh nhận (đóng góp)
      if (isOrder) {
        const nhan = doc.receiveBranches?.[0] || doc.deliveryBranch || doc.branchCode;
        if (nhan !== doc.branchCode && !(await laNhanhCon(trx, auth.tenantId, doc.branchCode, nhan))) throw Errors.validation(`Chi nhánh nhận ${nhan} không phải ${doc.branchCode} hay chi nhánh con của nó`);
        doc.receiveBranches = nhan !== doc.branchCode ? [nhan] : undefined;
        doc.deliveryBranch = nhan;
        delete doc.deliveryWarehouses;
        const kho = doc.deliveryWarehouse ? await khoTrongNhanh(trx, auth.tenantId, [nhan], doc.deliveryWarehouse).catch(() => undefined) : undefined; // nuot-loi: kho ngoài nhánh chi nhánh nhận → dùng kho mặc định, không báo lỗi phân kho
        doc.deliveryWarehouse = kho || (await resolveWarehouse(trx, auth.tenantId, nhan, undefined).catch(() => undefined)) || undefined; // nuot-loi: chi nhánh chưa có kho → để trống, nhập kho chọn sau
        for (const l of doc.lines) { delete l.branchCode; delete l.warehouseCode; }
      }
      if (!isOrder || doc.deliveryBranch === doc.branchCode) delete doc.deliveryBranch;
      for (const l of doc.lines) {
        if (!isOrder) delete l.branchCode;
        if (l.warehouseCode && STOCK_KINDS.includes(doc.kind) && !khongQuaKho) l.warehouseCode = await resolveWarehouse(trx, auth.tenantId, doc.branchCode, l.warehouseCode);
        else if (!isOrder && !STOCK_KINDS.includes(doc.kind)) delete l.warehouseCode;
        if (STOCK_KINDS.includes(doc.kind) && l.warehouseCode === doc.warehouseCode) delete l.warehouseCode;
      }
      // [2026-12-04 Nguyễn Văn Thủy] HD — phiếu không hoá đơn (quà) lấy số dải riêng đuôi Z; số đã cấp không đổi (đóng góp)
      // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — số tự cấp lệch dải với ô Hoá đơn (đuôi Z ↔ dải chính) thì cấp lại số đúng dải: đánh dấu đã nhận hoá đơn /
      //   bảng kê → số mới chạy nối tiếp dải chính; số gõ tay giữ nguyên (đóng góp)
      const soCu = input.docNo || cur?.docNo || '';
      //   Chỉ khi lượt lưu này đổi trạng thái hoá đơn (phiếu cũ sửa việc khác không bị đổi số).
      const capLai = Boolean(soCu) && soTuCap(input.kind, soCu) && soCu.endsWith('Z') !== khongHoaDon(doc) && (!cur || khongHoaDon(cur) !== khongHoaDon(doc));
      doc.docNo = (capLai ? '' : soCu) || (await nextDocNo(trx, auth.tenantId, input.kind, input.docDate, khongHoaDon(doc)));
      if (capLai) doiSo = { from: soCu, to: doc.docNo };
      const ctx = await loadCtx(trx, auth.tenantId, docs);
      // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT từng dòng — điền mặc định (đơn đặt → chính sách mua → ô Khai thuế), phiếu Z mọi dòng
      //   false; đổi ô cần quyền thue:vat-flag-clear (403), chứng từ đã có hoá đơn + ghi sổ / kỳ đã kê khai GTGT thì khoá (409) (đóng góp)
      await apXuatVat(trx, auth, doc, cur, ctx.policies, docs, { boKiem: opts.boKiemXuatVat });
      const a = await analyze(trx, auth.tenantId, doc, ctx);
      // [2026-11-26 12:10 AM Nguyễn Văn Thủy] MH-KM — ghi mã CTKM đang áp vào từng dòng (nhiều chương trình chồng nhau → đủ mã), cùng bộ chính sách đã tính
      // phiếu (bỏ chính sách chưa qua điều kiện kích hoạt): mở lại phiếu, báo cáo đọc thẳng dòng (đóng góp)
      if (doc.kind === 'order' || doc.kind === 'receipt') {
        const chan = new Set((a.blockedPolicies ?? []).map((b) => b.code));
        doc.lines = ganCtkm(doc, promoBoard(doc, ctx.policies.filter((x) => !chan.has(x.code)), a.calc));
      }
      const extra: Record<string, unknown> = { checks: checksOf(a), policyTrace: a.calc.trace };
      // [2026-12-07 Nguyễn Văn Thủy] VD — Mua dịch vụ theo dòng: số tiền phiếu = tiền dòng (chưa thuế); không phải chi phí mua hàng thì bỏ phiếu nhập gắn kèm (đóng góp)
      if (coDongDichVu(doc)) { doc.amount = a.calc.beforeTax; if (!doc.purchaseCost) doc.refIds = []; }
      if ((doc.kind === 'cost' && (!coDongDichVu(doc) || doc.purchaseCost)) || (doc.kind === 'rebate' && !doc.rebate && doc.refIds?.length)) {
        const receipts = refReceipts(doc, docs);
        if (receipts.length) extra.allocation = spreadOverMany(receipts, doc.amount ?? 0, doc.basis ?? 'value').rows.map((p) => ({ sku: p.sku, name: p.name, amount: p.amount }));
      }
      if (doc.kind === 'rebate' && doc.rebate) {
        // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh của phiếu thưởng không tính trùng với chính phiếu gốc đang được điều chỉnh (đóng góp)
        const gocDc = dcGoc?.id ?? cur?.adjustOf?.id;
        const dup = docs.find((d) => d.id !== id && d.id !== gocDc && d.kind === 'rebate' && d.status !== 'cancelled' && d.rebate?.policyCode === doc.rebate!.policyCode && d.rebate?.period === doc.rebate!.period
          // [2026-12-16] CSTM — trưng bày / mặt kệ / khai trương: mỗi cửa hàng một phiếu trong kỳ (một chính sách + kỳ + chi nhánh)
          && (!doc.rebate!.thucHien || d.branchCode === doc.branchCode));
        if (dup) throw Errors.conflict(`Chính sách ${doc.rebate.policyCode} kỳ ${doc.rebate.period}${doc.rebate.thucHien ? ` (${doc.branchCode})` : ''} đã có phiếu ${dup.docNo} — sửa phiếu đó hoặc huỷ nếu cần tính lại`);
      }
      // Đang điều chỉnh: giữ thông tin điều chỉnh (lý do, bản chụp) và lịch sử điều chỉnh khi ghi nháp.
      if (cur?.adjust) extra.adjust = cur.adjust;
      if (cur?.adjustments) extra.adjustments = cur.adjustments;
      if (cur?.boGhiSo) extra.boGhiSo = cur.boGhiSo; // [2026-12-13 Nguyễn Văn Thủy] MH — giữ lịch sử bỏ ghi sổ khi sửa phiếu (đóng góp)
      // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh mang phiếu trước + phiếu gốc; sửa nháp giữ nguyên (đóng góp)
      if (cur?.adjustOf) extra.adjustOf = cur.adjustOf;
      else if (dcGoc) extra.adjustOf = { id: dcGoc.id, docNo: dcGoc.docNo, rootId: dcGoc.adjustOf?.rootId || dcGoc.id, rootDocNo: dcGoc.adjustOf?.rootDocNo || dcGoc.docNo,
        reason: String(dcYeuCau?.reason ?? '').trim().slice(0, 500) || `Điều chỉnh phiếu ${dcGoc.docNo}` };
      const values = rowValues(doc, a.calc, extra);
      const dupNo = docs.find((d) => d.kind === doc.kind && d.docNo === doc.docNo && d.id !== id);
      if (dupNo) throw Errors.conflict(`Số phiếu ${doc.docNo} đã có`);
      let newId = id;
      if (id) await trx.updateTable('purchase_documents').set({ ...values, updated_at: new Date() }).where('tenant_id', '=', auth.tenantId).where('id', '=', id).execute();
      // [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — giữ vết duyệt qua lần sửa; phiếu đang giữa quy trình thì về Chờ duyệt, mọi bước duyệt phải làm lại (đóng góp)
      if (id && (vetCu.length || chayLai)) {
        const sua: VetDuyet[] = chayLai ? [{ buoc: 'sua', hanhDong: 'sua', tu: cur!.status, den: 'draft', by: auth.actorName, actor: auth.actor, at: new Date().toISOString(), lyDo: 'Sửa phiếu — về nháp, gửi lại trình duyệt' }] : [];
        await sql`UPDATE purchase_documents SET ${chayLai ? sql`status = 'draft', ` : sql``}data = data || jsonb_build_object('duyet', ${JSON.stringify([...vetCu, ...sua])}::jsonb)
          WHERE tenant_id = ${auth.tenantId} AND id = ${id}`.execute(trx);
      }
      else newId = String((await trx.insertInto('purchase_documents').values({ tenant_id: auth.tenantId, ...values, created_by: auth.actor, created_by_name: auth.actorName }).returning('id').executeTakeFirstOrThrow()).id);
      // Phiếu cũ: Đang điều chỉnh (vẫn ghi sổ tới khi phiếu điều chỉnh ghi sổ).
      if (dcGoc && !id) {
        const sau = { id: newId!, docNo: doc.docNo, by: auth.actorName, at: new Date().toISOString(), posted: false };
        await sql`UPDATE purchase_documents SET data = data || jsonb_build_object('adjustedBy', ${JSON.stringify(sau)}::jsonb), updated_at = now()
          WHERE tenant_id = ${auth.tenantId} AND id = ${dcGoc.id}`.execute(trx);
        // Sổ chứng từ chung: phiếu điều chỉnh nối phiếu được điều chỉnh (adjusts) — vết chuỗi đủ ở document_links.
        await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${'mua-hang.document:' + newId}, ${'mua-hang.document:' + dcGoc.id}, 'adjusts', ${auth.actor})`.execute(trx);
      }
      if (doc.kind === 'receipt' && doc.refIds?.length) await linkNewItems(trx, auth.tenantId, doc);
      // [2026-12-13 Nguyễn Văn Thủy] UXMH — chứng từ mua dịch vụ, chi phí phân bổ vào phiếu nhập: sổ chứng từ (HT18) thụt dưới phiếu nhập (attachesTo; phiếu nhập là cha) (đóng góp)
      if (doc.kind === 'receipt') {
        const me = 'mua-hang.document:' + newId;
        await trx.deleteFrom('document_links').where('tenant_id', '=', auth.tenantId).where('from_ref', '=', me).where('role', '=', 'attachesTo').where('to_ref', 'like', 'mua-hang.document:%').execute();
        for (const r of doc.phanBoVao ?? []) if (/^[1-9][0-9]*$/.test(r) && r !== newId) await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${me}, ${'mua-hang.document:' + r}, 'attachesTo', ${auth.actor})`.execute(trx);
      }
      // [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — phiếu trả tiền NCC (cả lúc còn nháp): sổ chứng từ HT18 thụt dưới các chứng từ mua được trả
      //   (settles "Thanh toán cho"; chứng từ mua là cha); ghi sổ sẽ bổ sung đúng chứng từ thực trừ nợ (đóng góp)
      if (doc.kind === 'payment') {
        const me = 'mua-hang.document:' + newId;
        await trx.deleteFrom('document_links').where('tenant_id', '=', auth.tenantId).where('from_ref', '=', me).where('role', '=', 'settles').where('to_ref', 'like', 'mua-hang.document:%').execute();
        for (const r of doc.refIds ?? []) if (/^[1-9][0-9]*$/.test(r) && r !== newId) await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${me}, ${'mua-hang.document:' + r}, 'settles', ${auth.actor})`.execute(trx);
      }
      return { doc: await getDoc(trx, auth.tenantId, newId!), a, before: cur };
    }).catch((e: { code?: string; constraint?: string }) => {
      if (e?.code === '23505') throw Errors.conflict('Hoá đơn hoặc số phiếu này đã có ở chứng từ khác');
      throw e;
    });
    // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3: vi phạm quy tắc kiểm soát (cảnh báo / chặn) của phiếu vào Validation Log — rà soát trước khi bật bắt buộc (đóng góp)
    const vp = saved.a.checks.filter((c) => CONTROL_CHECK_CODES.has(c.code) && c.level !== 'info');
    if (vp.length) await ghiKiem(auth.tenantId, { entity: 'purchase/documents', key: saved.doc.docNo, action: saved.before ? 'update' : 'create', ok: true, draft: vp.some((c) => c.blocking), source: 'server',
      failed: vp.map((c) => ({ code: c.code, level: c.blocking ? 'block' : 'warn', title: c.text })), user: auth.actorName || auth.actor });
    if (dcGoc) await logEvents(auth.tenantId, [{ event: 'doc_adjust_started', docNo: dcGoc.docNo, user: auth.actorName, data: { reason: saved.doc.adjustOf?.reason, adjustDocNo: saved.doc.docNo } }]);
    if (doiSo) await logEvents(auth.tenantId, [{ event: 'doc_renumbered', docNo: doiSo.to, user: auth.actorName, data: { from: doiSo.from, to: doiSo.to, hoaDon: saved.doc.invoicePlan?.mode ?? 'with_goods' } }]);
    await logEvents(auth.tenantId, [{ event: saved.before ? 'doc_saved' : 'doc_created', docNo: saved.doc.docNo, user: auth.actorName, data: { kind: saved.doc.kind, partnerCode: saved.doc.partnerCode, payable: saved.doc.totals.total, errors: saved.a.checks.filter((c) => c.level === 'error').length, warnings: saved.a.checks.filter((c) => c.level === 'warn').length, changes: saved.before ? docChanges(saved.before, saved.doc) : [] } }]);
    return saved.doc;
  },

  /**
   * [2026-12-12 02:00 PM Nguyễn Văn Thủy] TACHZ — tách các dòng không hoá đơn của phiếu chưa duyệt sang chứng từ Z: cùng loại, NCC, ngày, chi nhánh,
   * hợp đồng; số = số phiếu chính + "Z"; ô Hoá đơn = Z; gắn phiếu chính làm chứng từ cha (sổ chứng từ cha – con). Mọi dòng đều không hoá đơn → chính phiếu thành phiếu Z (đóng góp)
   * [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: dòng cần tách = dòng bỏ tích Xuất VAT (thay cột Z); phiếu Z mọi dòng `xuatVat: false`;
   *   lượt lưu tách không xét lại quyền / khoá ô Xuất VAT (người lập đã đổi ô lúc lưu phiếu chính) (đóng góp)
   */
  async tachZIn(trx: ActionTx, auth: AuthContext, id: string): Promise<{ main: StoredDoc | null; z: StoredDoc }> {
    return sameTx(trx, async (trx) => {
      const d = await getDoc(trx, auth.tenantId, id, true);
      if (LOCKED.has(d.status)) throw Errors.conflict(d.status === 'approved' ? 'Phiếu đã duyệt: bỏ duyệt rồi mới tách hàng không xuất VAT' : 'Phiếu đã huỷ');
      if (d.kind !== 'receipt') throw Errors.validation('Chỉ phiếu Mua hàng tách hàng không xuất VAT sang phiếu số + "Z"');
      const khongXuat = d.lines.filter((l) => l.xuatVat === false), coXuat = d.lines.filter((l) => l.xuatVat !== false);
      if (!khongXuat.length) throw Errors.validation('Phiếu không có dòng nào bỏ tích Xuất VAT');
      const { id: _i, status: _s, ...goc } = d as StoredDoc & Record<string, unknown>;
      void _i; void _s;
      const soZ = `${d.docNo}Z`;
      const dauZ = { ...goc, docNo: soZ, invoicePlan: { mode: 'none' as const }, invoice: undefined, invoices: [], payNow: undefined, cktt: undefined };
      const noiBo = { boKiemXuatVat: true };
      if (!coXuat.length) {
        const z = await purchaseService.saveIn(trx, auth, { ...dauZ, lines: khongXuat }, id, noiBo);
        return { main: null, z };
      }
      const z = await purchaseService.saveIn(trx, auth, { ...dauZ, id: undefined, lines: khongXuat, refIds: [...new Set([...(d.refIds ?? []), id])],
        note: [`Hàng không xuất VAT tách từ ${d.docNo}`, d.note].filter(Boolean).join(' — '), ...(d.kind === 'receipt' && !d.refIds?.length ? { outsideOrder: d.outsideOrder ?? { reason: `Tách hàng không xuất VAT từ ${d.docNo}` } } : {}) }, undefined, noiBo);
      const main = await purchaseService.saveIn(trx, auth, { ...goc, lines: coXuat }, id, noiBo);
      await logEvents(auth.tenantId, [{ event: 'doc_split_z', docNo: d.docNo, user: auth.actorName, data: { zDocNo: z.docNo, lines: khongXuat.length } }]);
      return { main, z };
    });
  },

  async submit(auth: AuthContext, id: string): Promise<StoredDoc> {
    return db.transaction().execute((trx) => purchaseService.submitIn(trx, auth, id));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async submitIn(trx: ActionTx, auth: AuthContext, id: string): Promise<StoredDoc> {
    const out = await sameTx(trx, async (trx) => {
      const docs = await listDocsFor(trx, auth.tenantId, await getDoc(trx, auth.tenantId, id));
      const d = docs.find((x) => x.id === id);
      if (!d) throw Errors.notFound('chứng từ mua hàng');
      const step = wf.plan('submit', d, workflowActor(auth));
      const a = await analyze(trx, auth.tenantId, d, await loadCtx(trx, auth.tenantId, docs));
      // [2026-12-30 12:25 PM Nguyễn Văn Thủy] VONG-DOI — vết "trình duyệt": các khâu tự thêm tính lại từ lần trình này (đóng góp)
      const trinh: VetDuyet = { buoc: 'trinh', hanhDong: 'trinh', tu: d.status, den: step.to, by: auth.actorName, actor: auth.actor, at: new Date().toISOString() };
      await sql`UPDATE purchase_documents SET status = ${step.to}, updated_at = now(), data = data || jsonb_build_object('duyet', COALESCE(data->'duyet', '[]'::jsonb) || ${JSON.stringify([trinh])}::jsonb) WHERE id = ${id}`.execute(trx);
      return { doc: await getDoc(trx, auth.tenantId, id), a };
    }).catch((e: { code?: string }) => { if (e?.code === '23505') throw Errors.conflict('Hoá đơn này đã có ở chứng từ khác đang chờ duyệt / đã duyệt'); throw e; });
    await logEvents(auth.tenantId, [{ event: 'doc_submitted', docNo: out.doc.docNo, user: auth.actorName, data: { payable: out.doc.totals.total } }, ...logRowsFor(out.doc, out.a, auth.actorName, false)]);
    return out.doc;
  },

  /** Duyệt = ghi sổ. override: duyệt ngoại lệ vượt hạn mức (chỉ khi mọi cảnh báo chặn là vượt hạn mức), bắt buộc lý do. */
  async approve(auth: AuthContext, id: string, override?: { reason: string }): Promise<StoredDoc> {
    return db.transaction().execute((trx) => purchaseService.approveIn(trx, auth, id, override));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async approveIn(trx: ActionTx, auth: AuthContext, id: string, override?: { reason: string }): Promise<StoredDoc> {
    const out = await sameTx(trx, async (trx: Db) => {
      const d0 = await getDoc(trx, auth.tenantId, id, true);
      // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — ghi sổ phiếu điều chỉnh: đảo bút toán phiếu trước (số âm), phiếu trước → Đã được điều chỉnh;
      //   cùng giao dịch — phiếu điều chỉnh không ghi sổ được thì phiếu trước giữ nguyên (đóng góp)
      if (d0.adjustOf && (d0.status === 'draft' || d0.status === 'pending_approval')) await apDieuChinh(trx, auth, d0);
      const docs = await listDocsFor(trx, auth.tenantId, d0);
      const d = docs.find((x) => x.id === id);
      if (!d) throw Errors.notFound('chứng từ mua hàng');
      // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — loại phiếu bật duyệt nhiều cấp: chỉ duyệt / ghi sổ ở khâu cuối, người bấm có quyền của khâu (đóng góp)
      const vetTruoc = vetCua(((await trx.selectFrom('purchase_documents').select('data').where('id', '=', id).executeTakeFirst())?.data ?? {}) as Record<string, unknown>);
      const khauCuoi = kiemBuoc(auth, d, 'approve', await cauHinhDuyet(trx, auth.tenantId, d), vetTruoc);
      // Duyệt ngoại lệ: quyền payments:approve + lý do bắt buộc (khai ở workflow).
      const step = wf.plan(override ? 'override' : 'approve', d, workflowActor(auth), override);
      const ctx = await loadCtx(trx, auth.tenantId, docs);
      const a = await analyze(trx, auth.tenantId, d, ctx);
      // Được duyệt ngoại lệ (có lý do, người có quyền): vượt hạn mức, nhập đổi mã so với đơn đặt.
      // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — Kèm bảng kê: phải có tệp đính kèm của phiếu mới duyệt (đóng góp)
      if (d.kind === 'receipt' && d.invoicePlan?.mode === 'list' && !(await soTepPhieu(trx, auth.tenantId, d.id))) throw Errors.validation('Kèm bảng kê: đính kèm tệp bảng kê (nút Đính kèm) rồi mới duyệt được');
      const creditOnly = a.blocking.length > 0 && a.blocking.every((c) => OVERRIDABLE.has(c.code));
      // [2026-12-13 Nguyễn Văn Thủy] MH — bỏ DUYỆT NGOẠI LỆ: vượt hạn mức / đổi mã / ngoài đơn / lệch SL hoá đơn chỉ còn là cảnh báo khi Ghi sổ (ghi vào kiểm tra của phiếu) (đóng góp)
      if (a.blocking.some((c) => !OVERRIDABLE.has(c.code))) {
        throw Errors.conflict(a.blocking.map((c) => c.text).join('; '), { checks: checksOf(a), canOverride: creditOnly });
      }
      const ov = override && creditOnly ? { by: auth.actorName, at: new Date().toISOString(), reason: override.reason.trim() } : undefined;
      // Nhập ngoài đơn: đóng dấu người duyệt + thời điểm cùng lý do (giữ mãi trên phiếu, lọc / rà soát riêng).
      const outside = isOutsideOrder(d, a.refOrder) ? { reason: d.outsideOrder?.reason?.trim() || 'Nhập mua trực tiếp (không qua đơn đặt hàng)', by: auth.actorName, at: new Date().toISOString() } : undefined;
      const links = await postPurchase(trx, auth, d, a.calc, a.accounts, docs);
      // [2026-11-15 12:00 AM Nguyễn Văn Thủy] MH — duyệt bản điều chỉnh: cùng mã chứng từ, phiên bản mới → cổng chờ tự đảo bút toán bản cũ rồi ghi bản mới;
      // chứng từ kế toán bản cũ có mà bản mới không còn (vd bỏ hết dòng hàng nhận về) thì huỷ (đảo) (đóng góp)
      if (d.adjust) {
        const keep = new Set(links.map((l) => l.docKey));
        for (const l of d.links.filter((x) => !keep.has(x.docKey))) { if (l.role === ROLE_NHAP_TRUOC) await traTamTinhPhieuNhap(trx, auth, l.docKey); else await documentService.cancelIn(trx, auth, l.docKey, `Điều chỉnh ${d.docNo}: ${d.adjust.reason}`); }
      }
      const rowData = (await trx.selectFrom('purchase_documents').select('data').where('id', '=', id).executeTakeFirstOrThrow()).data as Record<string, unknown>;
      const adjustDone = d.adjust ? { ...d.adjust, snapshot: undefined, approvedBy: auth.actorName, approvedAt: new Date().toISOString(), changes: d.adjust.snapshot?.doc ? docChanges(d.adjust.snapshot.doc as StoredDoc, d) : [] } : undefined;
      if (adjustDone) { delete rowData.adjust; rowData.adjustments = [...(d.adjustments ?? []), adjustDone]; }
      if (khauCuoi) rowData.duyet = [...vetCua(rowData), { buoc: khauCuoi, hanhDong: 'approve', tu: d.status, den: step.to, by: auth.actorName, actor: auth.actor, at: new Date().toISOString() } satisfies VetDuyet];
      const data = { ...rowData, checks: checksOf(a), policyTrace: a.calc.trace, ...((FREEZE_KINDS as readonly string[]).includes(d.kind) ? { frozen: freezeOf(d, a.calc, ctx.policies) } : {}), override: ov, outsideOrder: outside, approvedActor: auth.actor }; // duyệt thường: không mang dấu duyệt ngoại lệ của lần trước
      await trx.updateTable('purchase_documents').set({
        status: step.to, revision: d.revision + 1, links: JSON.stringify(links), data: JSON.stringify(data), approved_by: auth.actorName, approved_at: new Date(),
        due_date: a.calc.dueDate ?? null, updated_at: new Date(),
      }).where('id', '=', id).execute();
      if (adjustDone) await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'purchase.adjust_approved', objectType: 'purchase_document', objectId: id, after: { docNo: d.docNo, reason: adjustDone.reason, fromRevision: adjustDone.fromRevision, changes: adjustDone.changes } });
      if (ov) await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'purchase.override_credit', objectType: 'purchase_document', objectId: id, after: { docNo: d.docNo, reason: ov.reason, credit: a.credit } });
      // [2026-12-07 Nguyễn Văn Thủy] VD bước 8 — PHIẾU NHẬP TRẢ NGAY: lập + duyệt phiếu trả tiền con trong cùng giao dịch, số tiền = số còn nợ
      //   của chính phiếu nhập (sau đối trừ ứng trước); phiếu con trỏ refIds về phiếu nhập → payVoucher trừ đúng khoản nợ đó (docs/nghiep-vu/42) (đóng góp)
      if ((d.kind === 'receipt' || d.kind === 'cost') && d.payNow && !d.adjust && !d.adjustOf && !docs.some((x) => x.kind === 'payment' && x.status !== 'cancelled' && (x.refIds ?? []).includes(id))) {
        const conNo = await payableLeft(trx, auth.tenantId, links.map((l) => l.eventId));
        if (conNo > 0) {
          const con = await purchaseService.saveIn(trx as unknown as ActionTx, auth, {
            kind: 'payment', docDate: d.docDate, branchCode: d.branchCode, workBranchCode: d.workBranchCode, departmentCode: d.departmentCode, partnerCode: d.partnerCode,
            priceIncludesVat: false, amount: conNo, method: d.payNow.method, moneyAccount: d.payNow.moneyAccount, refIds: [id], contractCode: d.contractCode,
            receiver: d.payNow.receiver, note: d.payNow.reason || `Trả ngay theo ${d.kind === 'cost' ? 'chứng từ mua dịch vụ' : 'phiếu nhập'} ${d.docNo}`, lines: [],
          });
          await purchaseService.approveIn(trx as unknown as ActionTx, auth, con.id);
        }
      }
      return { doc: await getDoc(trx, auth.tenantId, id), a, ov, outside };
    }).catch((e: { code?: string }) => { if (e?.code === '23505') throw Errors.conflict('Hoá đơn này đã có ở chứng từ khác đã duyệt'); throw e; });
    const user = auth.actorName;
    await logEvents(auth.tenantId, [
      ...(out.outside ? [{ event: 'outside_order_approved', docNo: out.doc.docNo, user, data: { reason: out.outside.reason, partner: out.doc.partnerCode, payable: out.doc.totals.total } }] : []),
      ...(out.ov ? [{ event: 'override_approved', docNo: out.doc.docNo, user, data: { reason: out.ov.reason, credit: out.a.credit.map((c) => ({ scope: c.scope, exceeded: c.exceeded, after: c.after, limit: c.limit })) } }] : []),
      { event: 'doc_approved', docNo: out.doc.docNo, user, data: { kind: out.doc.kind, payable: out.doc.totals.total, ledger: out.doc.links.map((l) => `${l.role}: ${l.docNo}`) } },
      ...logRowsFor(out.doc, out.a, user, true),
    ]);
    return out.doc;
  },

  // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — khâu duyệt trước ghi sổ (QT.KS.02): kiểm đơn, chuyển GĐCN, thủ kho xác nhận nhận hàng, kiểm hoá đơn, trả lại.
  //   Đúng khâu kế tiếp theo HT12 · Trình duyệt chứng từ; quyền của khâu do workflow kiểm (mua-hang.json); trả lại bắt lý do, về Nháp (đóng góp)
  /** Bấm một khâu duyệt (không ghi sổ). Ghi vết vào data.duyet + nhật ký. */
  // [2026-12-30 10:50 AM Nguyễn Văn Thủy] VFER-D1 — bỏ Trả lại: bước sau thấy sai thì không duyệt; người lập sửa phiếu thì quy trình chạy lại từ đầu (saveIn) (đóng góp)
  async stepIn(trx: ActionTx, auth: AuthContext, id: string, action: HanhDong): Promise<StoredDoc> {
    const out = await sameTx(trx, async (trx: Db) => {
      const d = await getDoc(trx, auth.tenantId, id, true);
      const cdd = await cauHinhDuyet(trx, auth.tenantId, d);
      if (action === 'approve') throw Errors.validation('Duyệt / ghi sổ dùng nút Duyệt');
      const row = (await trx.selectFrom('purchase_documents').select('data').where('id', '=', id).executeTakeFirstOrThrow()).data as Record<string, unknown>;
      const buoc = kiemBuoc(auth, d, action, cdd, vetCua(row))!;
      // [2026-12-30 12:25 PM Nguyễn Văn Thủy] VONG-DOI — khâu tự thêm (HT12 · Vòng đời chứng từ): không đổi trạng thái, chỉ ghi vết; quyền của khâu đã kiểm ở kiemBuoc (đóng góp)
      const den = action === 'khau' ? d.status : wf.plan(action, d, workflowActor(auth)).to;
      const vet: VetDuyet = { buoc, hanhDong: action, tu: d.status, den, by: auth.actorName, actor: auth.actor, at: new Date().toISOString() };
      await trx.updateTable('purchase_documents').set({ status: den, data: JSON.stringify({ ...row, duyet: [...vetCua(row), vet] }), updated_at: new Date() }).where('id', '=', id).execute();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `purchase.step_${action}`, objectType: 'purchase_document', objectId: id, before: { status: d.status }, after: { status: den, buoc } });
      return getDoc(trx, auth.tenantId, id);
    });
    await logEvents(auth.tenantId, [{ event: 'doc_step', docNo: out.docNo, user: auth.actorName, data: { action, status: out.status } }]);
    return out;
  },

  /** Kế toán rà soát phiếu nhập ngoài đơn đã duyệt (xử lý riêng): ghi người, lúc, ghi chú; bỏ khỏi việc cần làm. */
  async reviewOutside(auth: AuthContext, id: string, note = ''): Promise<StoredDoc> {
    return db.transaction().execute((trx) => purchaseService.reviewOutsideIn(trx, auth, id, note));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async reviewOutsideIn(trx: ActionTx, auth: AuthContext, id: string, note = ''): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id);
    if (d.status !== 'approved' || !d.outsideOrder?.by) throw Errors.conflict('Chỉ rà soát phiếu nhập ngoài đơn đã duyệt');
    const row = await trx.selectFrom('purchase_documents').select('data').where('tenant_id', '=', auth.tenantId).where('id', '=', id).executeTakeFirstOrThrow();
    const data = row.data as Record<string, unknown>;
    const outsideOrder = { ...d.outsideOrder, reviewedBy: auth.actorName, reviewedAt: new Date().toISOString(), reviewNote: note.trim() };
    await trx.updateTable('purchase_documents').set({ data: JSON.stringify({ ...data, outsideOrder }), updated_at: new Date() }).where('tenant_id', '=', auth.tenantId).where('id', '=', id).execute();
    await logEvents(auth.tenantId, [{ event: 'outside_order_reviewed', docNo: d.docNo, user: auth.actorName, data: { reason: d.outsideOrder.reason, note: note.trim() } }]);
    return getDoc(trx, auth.tenantId, id);
  },

  // [2026-11-15 12:00 AM Nguyễn Văn Thủy] MH — SỬA PHIẾU ĐÃ GHI SỔ = BẢN ĐIỀU CHỈNH (đóng góp)
  //   Lập điều chỉnh: phiếu về nháp để sửa, bắt buộc lý do; chứng từ kế toán / bút toán bản cũ GIỮ NGUYÊN trong sổ.
  //   Duyệt bản điều chỉnh: approveIn gửi phiên bản mới cùng mã chứng từ → đảo bản cũ + ghi bản mới; lưu lịch sử thay đổi.
  //   Huỷ điều chỉnh: trả phiếu về đúng bản đã duyệt (bản chụp), sổ không đổi.
  /** Lập bản điều chỉnh cho phiếu đã duyệt (đã ghi sổ). */
  async startAdjustIn(trx: ActionTx, auth: AuthContext, id: string, reason: string): Promise<StoredDoc> {
    // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — không còn bỏ ghi sổ: lập phiếu điều chỉnh (nháp, số mới) từ bản sao phiếu đã ghi sổ (đóng góp)
    const goc = await getDoc(trx, auth.tenantId, id);
    return purchaseService.saveIn(trx, auth, banSaoDieuChinh(goc, reason));
  },
  /** (cũ) Lập điều chỉnh giữ sổ bản cũ — không dùng nữa, giữ để đọc dữ liệu cũ. */
  async startAdjustOldIn(trx: ActionTx, auth: AuthContext, id: string, reason: string): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id);
    if (d.status !== 'approved') throw Errors.conflict('Chỉ lập điều chỉnh cho phiếu đã duyệt');
    if (!ADJUST_KINDS.includes(d.kind)) throw Errors.conflict(d.kind === 'order' ? 'Đơn đặt hàng không ghi sổ: dùng "Mở lại đơn" để sửa' : 'Phiếu tiền (trả tiền, ứng trước): huỷ phiếu rồi lập phiếu mới');
    if (reason.trim().length < 5) throw Errors.validation('Ghi lý do điều chỉnh (ít nhất 5 ký tự)');
    const dependents = (await dependentsOf(trx, auth.tenantId, id)).filter((x) => x.kind !== 'payment' && x.status !== 'cancelled');
    if (dependents.length) throw Errors.conflict(`Phiếu ${dependents.map((x) => x.docNo).join(', ')} đang dựa trên phiếu này — điều chỉnh các phiếu đó trước`);
    const row = await trx.selectFrom('purchase_documents').select(['status', 'doc_no', 'doc_date', 'branch_code', 'partner_code', 'brand_code', 'invoice_no', 'invoice_serial', 'invoice_date', 'due_date', 'total_before_tax', 'total_tax', 'total', 'ref_ids', 'revision', 'links', 'data', 'approved_by', 'approved_at'])
      .where('tenant_id', '=', auth.tenantId).where('id', '=', id).executeTakeFirstOrThrow();
    const adjust: AdjustInfo = { reason: reason.trim(), by: auth.actorName, at: new Date().toISOString(), fromRevision: d.revision, fromDocNos: d.links.map((l) => l.docNo), snapshot: { row, doc: d } };
    const data = { ...(row.data as Record<string, unknown>), adjust };
    await trx.updateTable('purchase_documents').set({ status: 'draft', data: JSON.stringify(data), updated_at: new Date() }).where('tenant_id', '=', auth.tenantId).where('id', '=', id).execute();
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'purchase.adjust_started', objectType: 'purchase_document', objectId: id, after: { docNo: d.docNo, reason: adjust.reason, fromRevision: d.revision } });
    await logEvents(auth.tenantId, [{ event: 'doc_adjust_started', docNo: d.docNo, user: auth.actorName, data: { reason: adjust.reason, ledger: adjust.fromDocNos } }]);
    return getDoc(trx, auth.tenantId, id);
  },

  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — ĐỐI CHIẾU HOÁ ĐƠN: gắn hoá đơn NCC (MH22) nhận sau vào phiếu nhập (đóng góp)
  /**
   * Gắn (thêm) hoá đơn NCC vào phiếu nhập: phiếu chưa duyệt thì thêm vào danh sách hoá đơn; phiếu đã ghi sổ thì lập điều chỉnh, ghi hoá
   * đơn rồi duyệt lại ngay (đảo bút toán cũ, ghi bút toán mới có hoá đơn — thuế đầu vào vào đúng kỳ hoá đơn). Còn cảnh báo chặn thì
   * huỷ cả lượt (phiếu giữ nguyên) — mở phiếu xử lý.
   */
  async attachInvoiceIn(trx: ActionTx, auth: AuthContext, id: string, invoiceId: string): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id);
    if (d.kind !== 'receipt') throw Errors.conflict('Chỉ gắn hoá đơn vào phiếu nhập mua');
    if (d.status === 'cancelled') throw Errors.conflict('Phiếu đã huỷ');
    if (d.adjust) throw Errors.conflict('Phiếu đang điều chỉnh — mở phiếu ghi số hoá đơn rồi duyệt');
    const inv = (await loadInvoices(trx, auth.tenantId, { id: invoiceId }))[0];
    if (!inv || inv.status === 'cancelled') throw Errors.notFound('hoá đơn NCC');
    if (inv.partnerCode !== d.partnerCode) throw Errors.validation(`Hoá đơn của NCC ${inv.partnerCode}, phiếu nhập của NCC ${d.partnerCode}`);
    const invoice = { no: inv.no, ...(inv.series ? { serial: inv.series } : {}), date: inv.date, total: inv.total, supplierInvoiceId: String(inv.id) };
    const label = `${inv.series ? `${inv.series}-` : ''}${inv.no}`;
    if (invoicesOf(d).some((i) => invoiceKey(i).toLowerCase() === label.toLowerCase())) throw Errors.conflict(`Hoá đơn ${label} đã có trên phiếu ${d.docNo}`);
    const approved = d.status === 'approved';
    if (d.adjustedBy) throw Errors.conflict(`Phiếu ${d.docNo} đã có phiếu điều chỉnh ${d.adjustedBy.docNo} — gắn hoá đơn vào phiếu đó`);
    // Gắn = THÊM vào danh sách hoá đơn của phiếu (một phiếu nhiều hoá đơn), không thay hoá đơn cũ.
    // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — phiếu Z / chờ hoá đơn có hoá đơn → thành Nhận kèm hoá đơn, số cấp lại ở dải chính (đóng góp)
    // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — phiếu Z có hoá đơn: các dòng tích lại Xuất VAT (dòng phiếu Z mang xuatVat false — không tích lại thì phiếu điều chỉnh bị chặn "chưa tách") (đóng góp)
    const zSang = d.invoicePlan?.mode === 'none' || d.invoicePlan?.mode === 'later'
      ? { invoicePlan: undefined, receivedDate: d.receivedDate || inv.date, ...(d.invoicePlan?.mode === 'none' ? { lines: d.lines.map((l) => ({ ...l, xuatVat: true })) } : {}) } : {};
    // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu đã ghi sổ: lập phiếu điều chỉnh có hoá đơn rồi ghi sổ ngay (phiếu cũ đảo, Đã được điều chỉnh) (đóng góp)
    let outId = id;
    if (approved) {
      const moi = await purchaseService.saveIn(trx, auth, { ...banSaoDieuChinh(d, `Gắn hoá đơn ${label} nhận sau hàng`), ...zSang, invoices: [...invoicesOf(d), invoice] });
      outId = moi.id;
      try { await purchaseService.approveIn(trx, auth, moi.id); }
      catch (e) { throw Errors.conflict(`Không ghi sổ được phiếu điều chỉnh của ${d.docNo} sau khi gắn hoá đơn: ${(e as Error).message} — mở phiếu, Lập điều chỉnh để xử lý`); }
    } else await purchaseService.saveIn(trx, auth, { ...d, ...zSang, invoices: [...invoicesOf(d), invoice] }, id);
    await logEvents(auth.tenantId, [{ event: 'invoice_attached', docNo: d.docNo, user: auth.actorName, data: { invoice: label, invoiceId, reposted: approved } }]);
    return getDoc(trx, auth.tenantId, outId);
  },

  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — đánh dấu lại ô Hoá đơn của phiếu nhập (Z / chờ hoá đơn → đã nhận hoá đơn / kèm bảng kê, hoặc ngược lại):
  //   phiếu đã ghi sổ thì lập điều chỉnh, lưu, duyệt lại ngay — số phiếu cấp lại đúng dải (bỏ / thêm đuôi Z), dòng sổ kho mang cờ hoá đơn mới (đóng góp)
  async danhDauHoaDonIn(trx: ActionTx, auth: AuthContext, id: string, mode: NonNullable<PDoc['invoicePlan']>['mode'], receivedDate?: string): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id);
    if (d.kind !== 'receipt') throw Errors.conflict('Chỉ đánh dấu hoá đơn trên phiếu nhập mua');
    if (d.status === 'cancelled') throw Errors.conflict('Phiếu đã huỷ');
    if (d.adjust) throw Errors.conflict('Phiếu đang điều chỉnh — đổi ô Hoá đơn trên phiếu rồi duyệt');
    if ((d.invoicePlan?.mode ?? 'with_goods') === mode) return d;
    const approved = d.status === 'approved';
    const nhan = { with_goods: 'Đã nhận hoá đơn', list: 'Kèm bảng kê', later: 'Nhận hoá đơn sau', none: 'Z — không hoá đơn' }[mode];
    if (d.adjustedBy) throw Errors.conflict(`Phiếu ${d.docNo} đã có phiếu điều chỉnh ${d.adjustedBy.docNo} — đánh dấu trên phiếu đó`);
    const doi = { invoicePlan: mode === 'with_goods' ? undefined : { ...(d.invoicePlan ?? {}), mode },
      receivedDate: mode === 'with_goods' || mode === 'list' ? receivedDate || d.receivedDate || d.docDate : mode === 'none' ? undefined : d.receivedDate,
      // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — cờ Xuất VAT trên dòng theo ô Hoá đơn mới: Z → mọi dòng bỏ tích; từ Z sang có hoá đơn / bảng kê → tích lại (đóng góp)
      ...(mode === 'none' ? { lines: d.lines.map((l) => ({ ...l, xuatVat: false })) }
        : d.invoicePlan?.mode === 'none' && (mode === 'with_goods' || mode === 'list') ? { lines: d.lines.map((l) => ({ ...l, xuatVat: true })) } : {}) };
    // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu đã ghi sổ: phiếu điều chỉnh (số mới đúng dải) ghi sổ ngay (đóng góp)
    let outId = id;
    if (approved) {
      const moi = await purchaseService.saveIn(trx, auth, { ...banSaoDieuChinh(d, `Đánh dấu hoá đơn: ${nhan}`), ...doi });
      outId = moi.id;
      try { await purchaseService.approveIn(trx, auth, moi.id); }
      catch (e) { throw Errors.conflict(`Không ghi sổ được phiếu điều chỉnh của ${d.docNo} sau khi đánh dấu hoá đơn: ${(e as Error).message}`); }
    } else await purchaseService.saveIn(trx, auth, { ...d, ...doi }, id);
    const out = await getDoc(trx, auth.tenantId, outId);
    await logEvents(auth.tenantId, [{ event: 'invoice_marked', docNo: out.docNo, user: auth.actorName, data: { from: d.invoicePlan?.mode ?? 'with_goods', to: mode, docNoBefore: d.docNo, reposted: approved } }]);
    return out;
  },

  /** Huỷ điều chỉnh: trả phiếu về bản đã duyệt (bản chụp lúc lập điều chỉnh); sổ không đổi. */
  async cancelAdjustIn(trx: ActionTx, auth: AuthContext, id: string): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id);
    const snap = d.adjust?.snapshot?.row as Record<string, unknown> | undefined;
    if (!d.adjust || !snap) throw Errors.conflict('Phiếu không đang điều chỉnh');
    const { data, links, ...cols } = snap;
    await trx.updateTable('purchase_documents').set({ ...(cols as object), data: JSON.stringify(data), links: JSON.stringify(links), updated_at: new Date() } as never)
      .where('tenant_id', '=', auth.tenantId).where('id', '=', id).execute();
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'purchase.adjust_cancelled', objectType: 'purchase_document', objectId: id, after: { docNo: d.docNo, reason: d.adjust.reason } });
    await logEvents(auth.tenantId, [{ event: 'doc_adjust_cancelled', docNo: d.docNo, user: auth.actorName, data: { reason: d.adjust.reason } }]);
    return getDoc(trx, auth.tenantId, id);
  },

  /** Bỏ duyệt: huỷ các chứng từ kế toán đã sinh (đảo bút toán, gỡ kho, gỡ đối trừ) rồi về nháp. */
  async unapprove(auth: AuthContext, id: string, reason = 'Bỏ duyệt phiếu mua hàng'): Promise<StoredDoc> {
    return db.transaction().execute((trx) => purchaseService.unapproveIn(trx, auth, id, reason));
  },

  // [2026-11-03 06:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 4 (SC-ACT-1): bỏ duyệt trong MỘT giao dịch (trước: huỷ từng
  // chứng từ con ở giao dịch riêng rồi mới về nháp — lỗi giữa chừng để lại phiếu đã duyệt mà chứng từ con đã huỷ)
  async unapproveIn(trx: ActionTx, auth: AuthContext, id: string, reason = 'Bỏ duyệt phiếu mua hàng'): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id);
    // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — theo quy định: chứng từ đã ghi sổ KHÔNG bỏ ghi sổ; chỉ đơn đặt (không phát sinh kế toán) mở lại được (đóng góp)
    if (d.kind !== 'order') throw Errors.conflict(`Chứng từ ${d.docNo} đã ghi sổ không được bỏ ghi sổ — bấm Lập điều chỉnh (phiếu mới tham chiếu phiếu này) hoặc Huỷ (đảo bút toán)`);
    const step = wf.plan('unapprove', d, workflowActor(auth));
    const dependents = (await dependentsOf(trx, auth.tenantId, id)).filter((x) => x.kind !== 'payment');
    // Đơn đặt: phiếu nhập theo đơn còn nháp / chờ duyệt cũng giữ đơn (mở lại đơn thì phiếu nhập mất đơn gốc đã duyệt).
    if (d.kind === 'order') {
      const nhap = await trx.selectFrom('purchase_documents').select(['id', 'doc_no']).where('tenant_id', '=', auth.tenantId).where('kind', '=', 'receipt')
        .where('status', 'in', ['draft', 'pending_approval']).where(sql<boolean>`${id}::bigint = ANY(ref_ids)`).execute();
      for (const r of nhap) if (!dependents.some((x) => x.id === String(r.id))) dependents.push({ id: String(r.id), docNo: r.doc_no ?? '', kind: 'receipt' } as StoredDoc);
    }
    // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — đơn đặt có phiếu nhập: báo rõ "không mở lại đơn được" thay câu bỏ duyệt chung (đóng góp)
    if (dependents.length) throw Errors.conflict(d.kind === 'order'
      ? `Đơn ${d.docNo} đã có phiếu nhập theo đơn (${dependents.map((x) => x.docNo || '(nháp)').join(', ')}) — không mở lại đơn để sửa được. Huỷ các phiếu nhập đó trước; NCC giao thiếu thì đóng phần còn lại của đơn`
      : `Phiếu ${dependents.map((x) => x.docNo).join(', ')} đang dựa trên phiếu này — Bỏ ghi sổ (hoặc huỷ) các phiếu đó trước`);
    // [2026-12-09 kiennt] NT-MH-053 — phiếu Chờ ghi tăng đã có thẻ lập từ dòng chờ ghi tăng: huỷ ghi tăng (xoá thẻ) trước, không để thẻ trỏ chứng từ đã huỷ (đóng góp)
    if (d.cachGhiTang === 'cho' && d.links.length) {
      // lần ghi tăng từ dòng chờ ghi tăng mang (eventId, lineNo) của dòng 2411 trong payload (phân hệ Tài sản, NT-MH-053)
      const the = (await sql<{ code: string }>`SELECT DISTINCT a.code FROM asset_events x JOIN assets a ON a.id = x.asset_id
         WHERE x.tenant_id = ${auth.tenantId}::bigint AND x.kind = 'increase' AND x.payload ? 'postingDocKey'
           AND x.payload->>'eventId' IN (${sql.join(d.links.map((l) => String(l.eventId)))}) ORDER BY 1`.execute(trx)).rows;
      if (the.length) throw Errors.conflict(`Đã có thẻ ${the.map((t) => t.code).join(', ')} ghi tăng từ phiếu ${d.docNo} — xoá các thẻ đó ở phân hệ Tài sản (huỷ ghi tăng) trước khi bỏ duyệt`);
    }
    // [2026-12-07 Nguyễn Văn Thủy] KHO — phiếu nhập kho có sẵn (nhập trước, mua sau) KHÔNG huỷ: hàng vẫn trong kho, trả về giá tạm tính (đóng góp)
    for (const l of [...d.links].reverse()) { if (l.role === ROLE_NHAP_TRUOC) await traTamTinhPhieuNhap(trx, auth, l.docKey); else await documentService.cancelIn(trx, auth, l.docKey, `${reason} ${d.docNo}`); }
    // Về nháp: xoá dấu duyệt ngoại lệ (lịch sử vẫn ở nhật ký mua hàng MH10 và nhật ký thao tác).
    // [2026-12-13 Nguyễn Văn Thủy] MH — BỎ GHI SỔ: lưu lần bỏ ghi sổ vào lịch sử phiếu (bản đã ghi sổ: ngày hạch toán, tổng, dòng, hoá đơn, chứng từ kế toán đã đảo) (đóng góp)
    const lan = { reason, by: auth.actorName, at: new Date().toISOString(), revision: d.revision, docNos: d.links.map((l) => l.docNo),
      ban: { docNo: d.docNo, docDate: d.docDate, totals: d.totals, invoices: d.invoices ?? [], lines: d.lines.map((l) => ({ sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price, taxCode: l.taxCode, lineType: l.lineType })) } };
    await trx.updateTable('purchase_documents').set({ status: step.to, links: '[]', approved_by: null, approved_at: null,
      data: sql`(data - 'override' - 'adjust') || jsonb_build_object('boGhiSo', coalesce(data->'boGhiSo', '[]'::jsonb) || ${JSON.stringify([lan])}::jsonb)`, updated_at: new Date() }).where('tenant_id', '=', auth.tenantId).where('id', '=', id).execute();
    await logEvents(auth.tenantId, [{ event: 'doc_unapproved', docNo: d.docNo, user: auth.actorName, data: { reason, cancelled: d.links.map((l) => l.docNo), docDate: d.docDate, total: d.totals.total } }]);
    return getDoc(trx, auth.tenantId, id);
  },

  async cancel(auth: AuthContext, id: string): Promise<StoredDoc> {
    return db.transaction().execute((trx) => purchaseService.cancelIn(trx, auth, id));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  // [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — Huỷ: phiếu đã ghi sổ thì đảo bút toán (số âm) rồi khoá ở Đã huỷ; phiếu điều chỉnh còn nháp
  //   bị huỷ thì phiếu trước hết "Đang điều chỉnh" (vẫn ghi sổ như cũ) (đóng góp)
  async cancelIn(trx: ActionTx, auth: AuthContext, id: string, reason = ''): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id, true);
    if (d.status === 'cancelled') return d;
    // [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — không còn Huỷ: chứng từ đã duyệt cuối / ghi sổ không huỷ, không xoá; sai thì Lập điều chỉnh (đóng góp)
    if (DA_DUYET.has(d.status)) throw Errors.conflict(`Chứng từ ${d.docNo} đã duyệt cuối — không huỷ, không xoá; sai thì Lập điều chỉnh`);
    // Phiếu đang điều chỉnh (luồng cũ) còn chứng từ kế toán bản cũ trong sổ: huỷ điều chỉnh trước.
    if (d.adjust) throw Errors.conflict('Phiếu đang điều chỉnh (sổ còn bản đã duyệt): bấm Huỷ điều chỉnh trước');
    if (d.adjustedBy && !d.adjustedBy.posted) throw Errors.conflict(`Phiếu ${d.docNo} đang có phiếu điều chỉnh nháp ${d.adjustedBy.docNo} — huỷ hoặc ghi sổ phiếu đó trước`);
    const step = wf.plan('cancel', d, workflowActor(auth));
    const lyDo = reason.trim() || `Huỷ chứng từ ${d.docNo}`;
    const docNos = d.status === 'approved' ? await daoChungTuKeToan(trx, auth, d, 'Huỷ') : [];
    const huy = { by: auth.actorName ?? '', at: new Date().toISOString(), reason: lyDo, ...(docNos.length ? { docNos } : {}) };
    await trx.updateTable('purchase_documents').set({ status: step.to, links: '[]', updated_at: new Date(),
      data: sql`(data - 'override') || jsonb_build_object('huy', ${JSON.stringify(huy)}::jsonb)` }).where('tenant_id', '=', auth.tenantId).where('id', '=', id).execute();
    if (d.adjustOf) await sql`UPDATE purchase_documents SET data = data - 'adjustedBy', updated_at = now()
      WHERE tenant_id = ${auth.tenantId} AND id = ${d.adjustOf.id} AND data->'adjustedBy'->>'id' = ${d.id} AND coalesce((data->'adjustedBy'->>'posted')::boolean, false) = false`.execute(trx);
    await logEvents(auth.tenantId, [{ event: 'doc_cancelled', docNo: d.docNo, user: auth.actorName, data: { reason: lyDo, cancelled: docNos, posted: d.status === 'approved', total: d.totals.total } }]);
    return getDoc(trx, auth.tenantId, id);
  },

  /** [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — lịch sử điều chỉnh của phiếu: phiếu gốc + mọi phiếu điều chỉnh (đóng góp) */
  async lichSuDieuChinh(auth: AuthContext, id: string) {
    const d = await getDoc(db, auth.tenantId, id);
    return lichSuDieuChinh(db, auth.tenantId, d);
  },

  // [2026-12-13 Nguyễn Văn Thủy] UXMH — Xoá chứng từ: chỉ phiếu chưa ghi sổ (nháp / đã bỏ ghi sổ); không xoá cứng — phiếu chuyển Đã huỷ kèm dấu
  //   daXoa (người, giờ) trong sổ chứng từ, danh sách ẩn mặc định; bút toán đã đảo hết lúc Bỏ ghi sổ nên sổ sạch (đóng góp)
  /** Xoá (mềm) chứng từ chưa ghi sổ. Phiếu đã ghi sổ: báo phải Bỏ ghi sổ trước. */
  async xoaIn(trx: ActionTx, auth: AuthContext, id: string): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id);
    // [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — không còn Huỷ, chỉ Xoá khi chưa duyệt cuối; xoá mềm: phiếu vẫn ở sổ chứng từ (Đã xoá, người, giờ) để truy vết (đóng góp)
    if (d.daXoa) return d;
    if (DA_DUYET.has(d.status)) throw Errors.conflict(`Chứng từ ${d.docNo} đã duyệt cuối — không xoá; sai thì Lập điều chỉnh`);
    if (d.status !== 'cancelled') await purchaseService.cancelIn(trx, auth, id);
    const dau = { by: auth.actorName ?? '', at: new Date().toISOString() };
    await sql`UPDATE purchase_documents SET data = data || jsonb_build_object('daXoa', ${JSON.stringify(dau)}::jsonb), updated_at = now()
      WHERE tenant_id = ${auth.tenantId} AND id = ${id}`.execute(trx);
    await logEvents(auth.tenantId, [{ event: 'doc_deleted', docNo: d.docNo, user: auth.actorName, data: { kind: d.kind, total: d.totals?.total ?? 0, docDate: d.docDate } }]);
    return getDoc(trx, auth.tenantId, id);
  },

  /** [2026-12-30 10:52 AM Nguyễn Văn Thủy] VFER-D1 — sửa thông tin phụ (ghi chú) kể cả khi đã ghi sổ: không đụng số liệu, sổ sách, quy trình duyệt (đóng góp) */
  async ghiChuIn(trx: ActionTx, auth: AuthContext, id: string, note: string): Promise<StoredDoc> {
    const d = await getDoc(trx, auth.tenantId, id, true);
    if (d.daXoa) throw Errors.conflict(`Chứng từ ${d.docNo} đã xoá`);
    const moi = note.trim();
    await sql`UPDATE purchase_documents SET data = jsonb_set(data, '{note}', to_jsonb(${moi}::text)), updated_at = now() WHERE tenant_id = ${auth.tenantId} AND id = ${id}`.execute(trx);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'purchase.note', objectType: 'purchase_document', objectId: id, before: { note: d.note ?? '' }, after: { note: moi } });
    await logEvents(auth.tenantId, [{ event: 'doc_note', docNo: d.docNo, user: auth.actorName, data: { note: moi } }]);
    return getDoc(trx, auth.tenantId, id);
  },

  /** Tính tiền nhanh không cần cơ sở dữ liệu (dùng cho dữ liệu mẫu). */
  compute: (d: PDoc) => computeDoc(d, []),
};

/**
 * [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — bản sao phiếu đã ghi sổ làm phiếu điều chỉnh (nháp): số mới (trống → cấp số tiếp theo của dải),
 * mang adjustOf { id, reason } để saveIn gắn phiếu trước / phiếu gốc (đóng góp)
 */
export function banSaoDieuChinh(goc: StoredDoc, reason: string): Record<string, unknown> {
  const bo = new Set(['id', 'status', 'docNo', 'links', 'checks', 'policyTrace', 'adjust', 'adjustments', 'boGhiSo', 'daXoa', 'override', 'adjustOf', 'adjustedBy', 'huy',
    'approvedAt', 'approvedBy', 'approvedActor', 'approvedByLabel', 'createdAt', 'createdBy', 'createdByName', 'createdByLabel', 'updatedAt', 'totals', 'ledger', 'debt', 'revision', 'isDemo']);
  const ban = Object.fromEntries(Object.entries(goc as unknown as Record<string, unknown>).filter(([k]) => !bo.has(k)));
  return { ...ban, docNo: '', adjustOf: { id: goc.id, reason } };
}

/** Đảo phiếu trước của phiếu điều chỉnh (lúc ghi sổ phiếu điều chỉnh): bút toán âm, Đã được điều chỉnh; phiếu trả tiền trỏ phiếu cũ chuyển sang phiếu mới. */
async function apDieuChinh(trx: Db, auth: AuthContext, moi: StoredDoc): Promise<void> {
  const goc = await getDoc(trx, auth.tenantId, moi.adjustOf!.id, true);
  if (goc.status !== 'approved') {
    if (goc.adjustedBy?.posted && goc.adjustedBy.id !== moi.id) throw Errors.conflict(`Phiếu ${goc.docNo} đã được điều chỉnh bởi ${goc.adjustedBy.docNo} — huỷ phiếu điều chỉnh này`);
    if (goc.status === 'cancelled' && !goc.adjustedBy?.posted) throw Errors.conflict(`Phiếu ${goc.docNo} đã huỷ — phiếu điều chỉnh không còn tác dụng, huỷ phiếu này`);
    return;
  }
  if (goc.adjustedBy && goc.adjustedBy.id !== moi.id) throw Errors.conflict(`Phiếu ${goc.docNo} đang có phiếu điều chỉnh khác ${goc.adjustedBy.docNo}`);
  const docNos = await daoChungTuKeToan(trx, auth, goc, `Điều chỉnh bởi ${moi.docNo}:`);
  const sau = { id: moi.id, docNo: moi.docNo, by: goc.adjustedBy?.by ?? auth.actorName, at: goc.adjustedBy?.at ?? new Date().toISOString(), posted: true, postedAt: new Date().toISOString(), docNos };
  await trx.updateTable('purchase_documents').set({ status: 'cancelled', links: '[]', updated_at: new Date(),
    data: sql`data || jsonb_build_object('adjustedBy', ${JSON.stringify(sau)}::jsonb)` }).where('tenant_id', '=', auth.tenantId).where('id', '=', goc.id).execute();
  // Phiếu trả tiền NCC trỏ phiếu cũ: chuyển sang phiếu điều chỉnh (khoản đã trả đối trừ lại vào phiếu mới).
  await sql`UPDATE purchase_documents SET ref_ids = array_replace(ref_ids, ${goc.id}::bigint, ${moi.id}::bigint), updated_at = now()
    WHERE tenant_id = ${auth.tenantId} AND kind = 'payment' AND status <> 'cancelled' AND ${goc.id}::bigint = ANY(ref_ids)`.execute(trx);
  await logEvents(auth.tenantId, [{ event: 'doc_adjusted', docNo: goc.docNo, user: auth.actorName, data: { by: moi.docNo, reason: moi.adjustOf!.reason, cancelled: docNos, total: goc.totals.total, docDate: goc.docDate } }]);
}

/** Phiếu nhập lập từ đơn: dòng hàng mới của đơn (chưa có mã) vừa được gắn mã ở phiếu nhập → ghi ngược mã vào dòng của đơn. */
async function linkNewItems(trx: Db, tenantId: string, doc: PDoc): Promise<void> {
  const links = doc.lines.filter((l) => l.refLineKey && l.sku);
  if (!links.length) return;
  const orders = await trx.selectFrom('purchase_documents').select(['id', 'data']).where('tenant_id', '=', tenantId).where('kind', '=', 'order').where('id', 'in', doc.refIds!).execute();
  for (const o of orders) {
    const data = (typeof o.data === 'string' ? JSON.parse(o.data) : o.data) as { lines?: PLine[] };
    let changed = false;
    for (const l of data.lines ?? []) {
      const hit = !l.sku && links.find((x) => x.refLineKey === l.lineKey);
      if (hit) { l.sku = hit.sku; l.name = hit.name || l.name; l.newItem = true; changed = true; }
    }
    if (changed) await trx.updateTable('purchase_documents').set({ data: JSON.stringify(data) as never, updated_at: new Date() }).where('id', '=', o.id).execute();
  }
}
