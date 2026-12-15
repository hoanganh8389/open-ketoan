// @bizcity-layer D modules/thue
// [2026-12-15 12:03 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Báo cáo hàng không xuất VAT (US-HANG0-02, 05, 06; BR-08, BR-09) — tổng hợp dòng mặt hàng không
// xuất VAT trên chứng từ thực tế còn hiệu lực theo Phân hệ × Mã chính sách × Mã hàng, quy về ĐVT nhỏ nhất; chi tiết chứng từ theo dòng chọn (đóng góp)
/**
 * Báo cáo hàng không xuất VAT (THUE05).
 *   GET /api/v1/reports/khong-xuat-vat?from&to&dateBasis&branchCodes              tổng hợp
 *   GET /api/v1/reports/khong-xuat-vat/chi-tiet?from&to&dateBasis&branchCodes&keys chi tiết chứng từ của các dòng chọn
 *
 * NGUỒN (chỉ chứng từ thực tế còn hiệu lực — BR-08; không đọc chính sách, không đọc đơn đặt hàng chưa giao):
 *   · Bán hàng: chứng từ bán (`accounting_events`, doc_type = 'sale') phiếu bán BH10 (module phieu-ban) và đơn máy bán (module pos) đã nộp
 *     sổ, bỏ chứng từ đã huỷ (status cancelled) / đang chờ huỷ (cancel_requested_at). Đây là bản chứng từ gốc của Core — lõi không đọc bảng
 *     riêng `mod_phieu_ban` / `mod_pos` của module (dữ liệu riêng module, R-BOUND). Đơn đặt hàng chưa giao không phải chứng từ hạch toán nên
 *     không lấy; đơn giao xong sinh phiếu bán → phiếu bán vào báo cáo. Hàng bán trả lại chưa trừ (đặc tả chỉ nói đơn bán / đơn mua).
 *   · Mua hàng: phiếu nhập mua (`purchase_documents`, kind = 'receipt') đã duyệt; nháp, chờ duyệt, đã huỷ không lấy; đơn đặt mua không lấy.
 *
 * DÒNG KHÔNG XUẤT VAT — đọc cả dạng cũ lẫn dạng mới để báo cáo đúng trước / sau khi phân hệ Mua, Bán chuyển sang trường `xuatVat`:
 *   · dạng mới: dòng `xuatVat === false`;
 *   · dạng cũ: dòng tích Z (`z === true`); phiếu tách không hoá đơn có số đuôi "Z" (mọi dòng của phiếu); đơn máy bán: `extra.zLines` (khoá
 *     dòng không lên hoá đơn — gồm dòng bill Z và mặt hàng không khai thuế).
 *   Khi mọi nguồn đã lưu `xuatVat: false` thì nhánh dạng cũ không còn khớp gì thêm, không cần gỡ ngay.
 *
 * TIÊU CHÍ NGÀY (US-HANG0-06):
 *   · Ngày chứng từ: ngày của chứng từ.
 *   · Ngày hạch toán (mặc định): ngày ghi sổ nhỏ nhất của bút toán còn hiệu lực sinh từ chứng từ (`bizcity_read.ledger_entries`, phiếu mua theo
 *     các sự việc đã nộp ở `links`); chưa định khoản thì lấy ngày chứng từ.
 *   · Ngày giao hàng: `deliveryDate` chứng từ gửi kèm (phiếu mua: ngày giao của phiếu); không có thì ngày chứng từ — phiếu bán / đơn máy bán là
 *     chứng từ giao hàng nên hiện ngày giao = ngày chứng từ.
 *
 * QUY ĐỔI (BR-08): Số lượng × hệ số của ĐVT trên dòng (Danh mục ĐVT của mặt hàng, `product_units`) → ĐVT nhỏ nhất (hệ số 1). Mặt hàng chưa
 * khai hệ số → ĐVT nhỏ nhất là ĐVT đã khai của mặt hàng, số lượng giữ nguyên. Dòng máy bán đã gửi số lượng theo ĐVT nhỏ nhất (unitQty × unitRatio).
 * Giá trị chi tiết: bán = thành tiền chưa thuế của dòng; mua = số lượng × đơn giá trên phiếu − chiết khấu dòng.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { db, toNumber } from '../../db/client.js';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import './man-hinh-thue.js';

export const MSG_KHONG_DU_LIEU = 'Không có dữ liệu hàng không xuất VAT trong kỳ đã chọn.';
export const MSG_TU_NGAY_LON_HON = 'Từ ngày không được lớn hơn Đến ngày.';

export const TIEU_CHI_NGAY = [
  { value: 'document', label: 'Ngày chứng từ' },
  { value: 'delivery', label: 'Ngày giao hàng' },
  { value: 'posting', label: 'Ngày hạch toán' },
] as const;
export type TieuChiNgay = (typeof TIEU_CHI_NGAY)[number]['value'];
export type PhanHe = 'purchase' | 'sale';
export const PHAN_HE_LABEL: Record<PhanHe, string> = { purchase: 'Mua hàng', sale: 'Bán hàng' };

/** Một dòng chứng từ không xuất VAT (đã đọc từ nguồn). */
export interface DongNguon {
  module: PhanHe; docNo: string; docDate: string; branchCode: string; source: string;
  sku: string; name: string; policyCode: string; unit: string; qty: number;
  /** Số lượng đã theo ĐVT nhỏ nhất (đơn máy bán) — có thì không quy đổi lại. */
  qtyBase?: number;
  /** Hệ số của ĐVT bán trên dòng máy bán (unitRatio) — để hiện lại ĐVT theo chứng từ. */
  unitRatio?: number;
  value: number;
}
export interface DonVi { unit: string; ratio: number }
export interface DongTongHop { key: string; module: PhanHe; moduleLabel: string; policyCode: string; sku: string; name: string; baseUnit: string; qty: number }

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;
const cung = (a?: string | null, b?: string | null) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
export const khoaDong = (module: PhanHe, policyCode: string, sku: string) => `${module}|${policyCode}|${sku}`;

/**
 * Dòng có KHÔNG xuất VAT không: trường mới `xuatVat === false`, hoặc dạng cũ (dòng tích Z, phiếu số đuôi "Z", khoá dòng trong `extra.zLines`
 * của đơn máy bán). Đọc cả hai dạng để báo cáo chạy đúng trước và sau khi phân hệ Mua / Bán chuyển hẳn sang `xuatVat`.
 */
export function khongXuatVat(line: { lineKey?: unknown; xuatVat?: unknown; z?: unknown }, doc: { docNo: string; zLines?: ReadonlySet<string> }): boolean {
  if (line.xuatVat === false || line.z === true) return true;
  if (doc.docNo.endsWith('Z')) return true;
  return typeof line.lineKey === 'string' && Boolean(doc.zLines?.has(line.lineKey));
}

/** ĐVT nhỏ nhất của mặt hàng: ĐVT hệ số 1; chưa khai hệ số → ĐVT đã khai của mặt hàng (danh mục), không có nữa thì ĐVT trên dòng. */
export function dvtNhoNhat(units: readonly DonVi[], productUnit: string | undefined, lineUnit: string): string {
  return units.find((u) => u.ratio === 1)?.unit || productUnit || units[0]?.unit || lineUnit;
}

/** Số lượng của dòng quy về ĐVT nhỏ nhất. ĐVT không có trong danh mục ĐVT của mặt hàng → hệ số 1. */
export function quyVeNhoNhat(units: readonly DonVi[], l: Pick<DongNguon, 'unit' | 'qty' | 'qtyBase'>): number {
  if (l.qtyBase !== undefined) return r4(l.qtyBase);
  return r4(l.qty * (units.find((u) => cung(u.unit, l.unit))?.ratio ?? 1));
}

/** Tổng hợp theo Phân hệ × Mã chính sách × Mã hàng (US-HANG0-02 AC1). Thứ tự: Mua trước Bán, rồi mã chính sách (trống trước), mã hàng. */
export function tongHop(lines: readonly DongNguon[], units: ReadonlyMap<string, DonVi[]>, products: ReadonlyMap<string, { name: string; unit: string }>): DongTongHop[] {
  const m = new Map<string, DongTongHop>();
  for (const l of lines) {
    const key = khoaDong(l.module, l.policyCode, l.sku);
    const us = units.get(l.sku) ?? [];
    const p = products.get(l.sku);
    const row = m.get(key) ?? { key, module: l.module, moduleLabel: PHAN_HE_LABEL[l.module], policyCode: l.policyCode, sku: l.sku, name: p?.name || l.name, baseUnit: dvtNhoNhat(us, p?.unit, l.unit), qty: 0 };
    row.qty = r4(row.qty + quyVeNhoNhat(us, l));
    m.set(key, row);
  }
  const thuTu: Record<PhanHe, number> = { purchase: 0, sale: 1 };
  return [...m.values()].sort((a, b) => thuTu[a.module] - thuTu[b.module] || a.policyCode.localeCompare(b.policyCode) || a.sku.localeCompare(b.sku));
}

/* ───────────────────────────── đọc nguồn ───────────────────────────── */

export interface BoLoc { from: string; to: string; dateBasis: TieuChiNgay; branchCodes?: string[] }

/** Ngày theo tiêu chí (SQL): `doc` ngày chứng từ, `posting` ngày ghi sổ (null = chưa định khoản), `delivery` ngày giao (null = không có). */
const ngayTheo = (basis: TieuChiNgay) =>
  basis === 'document' ? sql`x.doc_date` : basis === 'posting' ? sql`COALESCE(x.posting_date, x.doc_date)` : sql`COALESCE(x.delivery_date, x.doc_date)`;
/** Lọc thô trên thân jsonb: có dòng mang cờ không xuất VAT (mới hoặc cũ) — chỉ để thu hẹp, quyết định cuối ở khongXuatVat. */
const coDongKhongVat = (col: ReturnType<typeof sql.ref>) => sql`jsonb_path_exists(${col}, '$.lines[*] ? (@.xuatVat == false || @.z == true)')`;
const ngayHopLe = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const so = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const chu = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

type Json = Record<string, unknown>;

async function dongBan(tenantId: string, f: BoLoc): Promise<DongNguon[]> {
  const rows = (await sql<{ doc_no: string; doc_date: string; branch_code: string; payload: Json }>`
    WITH x AS (
      SELECT e.doc_no, e.doc_date, b.code AS branch_code, e.payload,
             (SELECT min(le.posting_date) FROM bizcity_read.ledger_entries le
               WHERE le.tenant_id = e.tenant_id AND le.event_id = e.id AND le.status = 'posted' AND NOT le.is_reversal) AS posting_date,
             CASE WHEN (e.payload->>'deliveryDate') ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN (e.payload->>'deliveryDate')::date END AS delivery_date
        FROM accounting_events e JOIN branches b ON b.id = e.branch_id
       WHERE e.tenant_id = ${tenantId} AND e.doc_type = 'sale' AND e.status <> 'cancelled' AND e.cancel_requested_at IS NULL
         AND e.doc_date <= ${f.to}::date
         ${f.branchCodes?.length ? sql`AND b.code IN (${sql.join(f.branchCodes)})` : sql``}
         AND (e.doc_no LIKE '%Z' OR jsonb_array_length(COALESCE(e.payload->'extra'->'zLines', '[]'::jsonb)) > 0 OR ${coDongKhongVat(sql.ref('e.payload'))})
    )
    SELECT doc_no, doc_date::text AS doc_date, branch_code, payload FROM x
     WHERE ${ngayTheo(f.dateBasis)} BETWEEN ${f.from}::date AND ${f.to}::date`.execute(db)).rows;
  const out: DongNguon[] = [];
  for (const r of rows) {
    const p = r.payload ?? {};
    const extra = (p.extra ?? {}) as Json;
    const zLines = new Set(Array.isArray(extra.zLines) ? extra.zLines.filter((k): k is string => typeof k === 'string') : []);
    const src = chu((p.sourceRef as Json | undefined)?.type);
    for (const l of (Array.isArray(p.lines) ? p.lines : []) as Json[]) {
      if (!khongXuatVat(l, { docNo: r.doc_no, zLines })) continue;
      const sku = chu(l.sku);
      if (!sku) continue;
      const unitRatio = so(l.unitRatio);
      const unitQty = l.unitQty === undefined ? undefined : so(l.unitQty);
      // Đơn máy bán: qty đã theo ĐVT nhỏ nhất, ĐVT bán là unitQty × unitRatio (chi tiết giữ ĐVT bán — US-HANG0-05 AC2).
      const posUnit = unitQty !== undefined && unitRatio > 0;
      out.push({
        module: 'sale', docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code, source: src,
        sku, name: chu(l.name), policyCode: chu((l.policyRef as Json | undefined)?.key), unit: chu(l.unit), qty: posUnit ? unitQty : so(l.qty),
        ...(posUnit ? { qtyBase: so(l.qty), unitRatio } : {}), value: so(l.amountBeforeTax),
      });
    }
  }
  return out;
}

async function dongMua(tenantId: string, f: BoLoc): Promise<DongNguon[]> {
  const rows = (await sql<{ doc_no: string; doc_date: string; branch_code: string; data: Json }>`
    WITH x AS (
      SELECT d.doc_no, d.doc_date, d.branch_code, d.data,
             (SELECT min(le.posting_date) FROM bizcity_read.ledger_entries le
               WHERE le.tenant_id = d.tenant_id AND le.status = 'posted' AND NOT le.is_reversal
                 AND le.event_id IN (SELECT (k->>'eventId')::bigint FROM jsonb_array_elements(COALESCE(d.links, '[]'::jsonb)) k WHERE (k->>'eventId') ~ '^[0-9]+$')) AS posting_date,
             CASE WHEN (d.data->>'deliveryDate') ~ '^\\d{4}-\\d{2}-\\d{2}$' THEN (d.data->>'deliveryDate')::date END AS delivery_date
        FROM purchase_documents d
       WHERE d.tenant_id = ${tenantId} AND d.kind = 'receipt' AND d.status = 'approved' AND d.doc_date <= ${f.to}::date
         ${f.branchCodes?.length ? sql`AND d.branch_code IN (${sql.join(f.branchCodes)})` : sql``}
         AND (d.doc_no LIKE '%Z' OR ${coDongKhongVat(sql.ref('d.data'))})
    )
    SELECT doc_no, doc_date::text AS doc_date, branch_code, data FROM x
     WHERE ${ngayTheo(f.dateBasis)} BETWEEN ${f.from}::date AND ${f.to}::date`.execute(db)).rows;
  const out: DongNguon[] = [];
  for (const r of rows) {
    for (const l of (Array.isArray(r.data?.lines) ? r.data.lines : []) as Json[]) {
      if (!khongXuatVat(l, { docNo: r.doc_no })) continue;
      const sku = chu(l.sku);
      const qty = so(l.qty);
      if (!sku || !(qty > 0)) continue;
      const gross = qty * so(l.price);
      const value = Math.round(gross * (1 - so(l.discountPct) / 100) - so(l.discountAmt));
      // Mã chính sách mua của dòng: chương trình / chính sách đã áp (program), không có thì CTKM đầu tiên ghi trên dòng.
      const policyCode = chu((l.policyRef as Json | undefined)?.key) || chu(l.program) || chu(Array.isArray(l.ctkm) ? l.ctkm[0] : '');
      out.push({ module: 'purchase', docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code, source: 'purchase_document', sku, name: chu(l.name), policyCode, unit: chu(l.unit), qty, value });
    }
  }
  return out;
}

async function danhMuc(tenantId: string, skus: string[]) {
  const units = new Map<string, DonVi[]>();
  const products = new Map<string, { name: string; unit: string }>();
  if (!skus.length) return { units, products };
  for (const u of await db.selectFrom('product_units').select(['sku', 'unit', 'ratio']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute()) {
    units.set(u.sku, [...(units.get(u.sku) ?? []), { unit: u.unit, ratio: toNumber(u.ratio) }]);
  }
  for (const p of await db.selectFrom('products').select(['sku', 'name', 'unit']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute()) products.set(p.sku, { name: p.name, unit: p.unit });
  return { units, products };
}

/** Chi nhánh xem được: chọn ∩ phạm vi quyền chi nhánh (cửa quyền chi nhánh đã ép tham số; đây là lớp giữ thứ hai). Không chọn = cả phạm vi. */
function chiNhanhXem(auth: AuthContext, chon?: string[]): string[] | undefined {
  const scope = (auth as { branchScope?: readonly string[] | null }).branchScope ?? null;
  if (!scope) return chon?.length ? chon : undefined;
  const c = chon?.length ? chon.filter((x) => scope.includes(x)) : [...scope];
  return c.length ? c : ['\u0000'];
}

async function chay(auth: AuthContext, f: BoLoc) {
  if (f.from > f.to) throw Errors.validation(MSG_TU_NGAY_LON_HON);
  const loc = { ...f, branchCodes: chiNhanhXem(auth, f.branchCodes) };
  const lines = [...(await dongMua(auth.tenantId, loc)), ...(await dongBan(auth.tenantId, loc))];
  const dm = await danhMuc(auth.tenantId, [...new Set(lines.map((l) => l.sku))]);
  return { lines, ...dm, rows: tongHop(lines, dm.units, dm.products) };
}

/** Tên ĐVT bán trên dòng máy bán (hệ số unitRatio) — tra Danh mục ĐVT; không có thì "<hệ số> × ĐVT nhỏ nhất". */
function dvtChungTu(l: DongNguon, us: readonly DonVi[]): string {
  if (l.qtyBase === undefined || !l.unitRatio || l.unitRatio === 1) return l.unit;
  return us.find((u) => u.ratio === l.unitRatio)?.unit ?? `${l.unitRatio} × ${l.unit}`;
}

const homNayVN = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
export const macDinhKy = (today = homNayVN()) => ({ from: `${today.slice(0, 8)}01`, to: today });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const loc = {
  from: day.optional().or(z.literal('').transform(() => undefined)),
  to: day.optional().or(z.literal('').transform(() => undefined)),
  dateBasis: z.enum(['document', 'delivery', 'posting']).default('posting'),
  branchCodes: z.string().max(4000).optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined)),
};
const boLoc = (q: { from?: string; to?: string; dateBasis: TieuChiNgay; branchCodes?: string[] }): BoLoc => {
  const d = macDinhKy();
  return { from: q.from ?? d.from, to: q.to ?? d.to, dateBasis: q.dateBasis, branchCodes: q.branchCodes };
};

export async function baoCaoKhongXuatVatRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ['Thuế'];

  r.get('/api/v1/reports/khong-xuat-vat', {
    preHandler: requirePermission('reports:read'),
    schema: { tags, summary: 'Báo cáo hàng không xuất VAT — tổng hợp theo phân hệ, mã chính sách, mã hàng (ĐVT nhỏ nhất)', querystring: z.object(loc) },
    handler: async (req) => {
      const f = boLoc(req.query);
      const { rows } = await chay(authOf(req), f);
      return ok({ ...f, branchCodes: f.branchCodes ?? [], dateBasisOptions: TIEU_CHI_NGAY, rows, ...(rows.length ? {} : { message: MSG_KHONG_DU_LIEU }) });
    },
  });

  r.get('/api/v1/reports/khong-xuat-vat/chi-tiet', {
    preHandler: requirePermission('reports:read'),
    schema: {
      tags, summary: 'Báo cáo hàng không xuất VAT — chứng từ của các dòng chọn (Số chứng từ, ĐVT theo chứng từ, Số lượng, Giá trị)',
      querystring: z.object({ ...loc, keys: z.string().max(20_000).default('') }),
    },
    handler: async (req) => {
      const f = boLoc(req.query);
      const keys = [...new Set(req.query.keys.split(',').map((k) => k.trim()).filter(Boolean))];
      const { lines, units, rows } = await chay(authOf(req), f);
      const groups = keys.flatMap((key) => {
        const row = rows.find((x) => x.key === key);
        if (!row) return [];
        const us = units.get(row.sku) ?? [];
        const docs = lines.filter((l) => khoaDong(l.module, l.policyCode, l.sku) === key)
          .sort((a, b) => a.docDate.localeCompare(b.docDate) || a.docNo.localeCompare(b.docNo))
          .map((l) => ({ docNo: l.docNo, docDate: l.docDate, branchCode: l.branchCode, source: l.source, unit: dvtChungTu(l, us), qty: r4(l.qty), qtyBase: quyVeNhoNhat(us, l), value: l.value }));
        return [{ ...row, docs, total: { qtyBase: r4(docs.reduce((s, d) => s + d.qtyBase, 0)), value: docs.reduce((s, d) => s + d.value, 0) } }];
      });
      return ok({ ...f, branchCodes: f.branchCodes ?? [], groups });
    },
  });
}
