// @bizcity-layer D modules/mua-hang
// [2026-12-02 04:10 PM Nguyễn Văn Thủy] MH22 — truy vết hoá đơn thay thế / điều chỉnh: từ một hoá đơn ra cả chuỗi gốc → thay thế / điều chỉnh (đóng góp)
/**
 * HOÁ ĐƠN LIÊN QUAN: hoá đơn thay thế / điều chỉnh ghi hoá đơn gốc ở TTHDLQuan của XML (lưu ở data.related khi nhập).
 *   Đi lên    hoá đơn này thay thế / điều chỉnh cho hoá đơn nào (có thể nhiều tầng: thay thế của thay thế)
 *   Đi xuống  hoá đơn nào thay thế / điều chỉnh cho hoá đơn này
 * Khớp: cùng MST gốc người bán, cùng ký hiệu + số (bizcity_invoice_key). Hoá đơn gốc chưa có trên phần mềm vẫn hiện (thiếu).
 * Chỉ đọc; không cần bảng mới.
 */
import { sql } from 'kysely';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';

export type QuanHe = 'thay_the' | 'dieu_chinh';
export interface NutLienQuan {
  id: string | null; label: string; date: string; total: number | null; tthai: number | null; status: string;
  /** Hoá đơn này thay thế / điều chỉnh cho nút nào (id hoặc nhãn nếu chưa có trên phần mềm). */
  choNut: string | null; quanHe: QuanHe | null;
  /** Hoá đơn gốc ghi trên XML nhưng chưa có trên phần mềm. */
  thieu: boolean;
}

interface Dong { id: string; invoice_series: string; invoice_no: string; invoice_date: string; total: string | number; status: string; seller_tax_code: string; partner_code: string; data: unknown }
const json = (v: unknown) => ((typeof v === 'string' ? JSON.parse(v) : v) ?? {}) as Record<string, any>;
const nhan = (series: string, no: string) => (series ? `${series}-${no}` : no);
const quanHeCua = (kind: unknown, tthai: unknown): QuanHe => (String(kind) === '2' || Number(tthai) === 3 ? 'dieu_chinh' : 'thay_the');
const MAX = 60;

async function theoId(trx: Db, tenantId: string, id: string): Promise<Dong | undefined> {
  const r = await sql<Dong>`SELECT id, invoice_series, invoice_no, to_char(invoice_date, 'YYYY-MM-DD') AS invoice_date, total, status, seller_tax_code, partner_code, data
    FROM supplier_invoices WHERE tenant_id = ${tenantId} AND id = ${id}`.execute(trx);
  return r.rows[0];
}

/** Hoá đơn của cùng người bán (MST gốc hoặc cùng mã NCC) có ký hiệu + số này. */
async function timGoc(trx: Db, tenantId: string, ban: Dong, series: string, no: string): Promise<Dong | undefined> {
  const goc = ban.seller_tax_code.split('-')[0] ?? '';
  const r = await sql<Dong>`SELECT id, invoice_series, invoice_no, to_char(invoice_date, 'YYYY-MM-DD') AS invoice_date, total, status, seller_tax_code, partner_code, data
    FROM supplier_invoices WHERE tenant_id = ${tenantId}
      AND (partner_code = ${ban.partner_code} OR (${goc} <> '' AND split_part(seller_tax_code, '-', 1) = ${goc}))
      AND bizcity_invoice_key(invoice_series, invoice_no) = bizcity_invoice_key(${series}, ${no})
    ORDER BY (status = 'active') DESC, id LIMIT 1`.execute(trx);
  return r.rows[0];
}

/** Hoá đơn của cùng người bán ghi "liên quan" tới hoá đơn này. */
async function timCon(trx: Db, tenantId: string, x: Dong): Promise<Dong[]> {
  const goc = x.seller_tax_code.split('-')[0] ?? '';
  const r = await sql<Dong>`SELECT id, invoice_series, invoice_no, to_char(invoice_date, 'YYYY-MM-DD') AS invoice_date, total, status, seller_tax_code, partner_code, data
    FROM supplier_invoices WHERE tenant_id = ${tenantId} AND id <> ${x.id}
      AND (partner_code = ${x.partner_code} OR (${goc} <> '' AND split_part(seller_tax_code, '-', 1) = ${goc}))
      AND COALESCE(data->'related'->>'no', '') <> ''
      AND bizcity_invoice_key(data->'related'->>'series', data->'related'->>'no') = bizcity_invoice_key(${x.invoice_series}, ${x.invoice_no})
    ORDER BY invoice_date, id LIMIT ${MAX}`.execute(trx);
  return r.rows;
}

/** Cả chuỗi liên quan của một hoá đơn, xếp theo ngày (gốc trước). */
export async function lienQuanHoaDon(trx: Db, tenantId: string, id: string): Promise<{ invoiceId: string; nodes: NutLienQuan[] }> {
  const dau = await theoId(trx, tenantId, id);
  if (!dau) throw Errors.notFound('Không có hoá đơn này');
  const nodes = new Map<string, NutLienQuan>();
  const them = (d: Dong) => {
    const data = json(d.data);
    const rel = data.related as { kind?: string; series?: string; no?: string } | null | undefined;
    const tthai = Number(data.gdt?.tthai);
    if (!nodes.has(d.id)) {
      nodes.set(d.id, { id: d.id, label: nhan(d.invoice_series, d.invoice_no), date: d.invoice_date, total: Number(d.total), tthai: Number.isFinite(tthai) ? tthai : null, status: d.status,
        choNut: null, quanHe: rel?.no ? quanHeCua(rel.kind, tthai) : null, thieu: false });
    }
    return { rel, tthai };
  };
  // Đi lên tới hoá đơn gốc đầu tiên.
  let cur: Dong | undefined = dau;
  for (let i = 0; cur && i < MAX; i++) {
    const { rel } = them(cur);
    if (!rel?.no) break;
    const g = await timGoc(trx, tenantId, cur, rel.series ?? '', rel.no);
    const n = nodes.get(cur.id)!;
    if (!g) {
      const k = `thieu:${nhan(rel.series ?? '', rel.no)}`;
      n.choNut = k;
      nodes.set(k, { id: null, label: nhan(rel.series ?? '', rel.no), date: String((rel as { date?: string }).date ?? '').slice(0, 10), total: null, tthai: null, status: '', choNut: null, quanHe: null, thieu: true });
      break;
    }
    n.choNut = g.id;
    if (nodes.has(g.id)) break;
    cur = g;
  }
  // Đi xuống từ mọi nút đã có (thay thế của thay thế…).
  const hang = [...nodes.keys()].filter((k) => !k.startsWith('thieu:'));
  const da = new Set<string>();
  while (hang.length && nodes.size < MAX) {
    const k = hang.shift()!;
    if (da.has(k)) continue;
    da.add(k);
    const d = await theoId(trx, tenantId, k);
    if (!d) continue;
    for (const c of await timCon(trx, tenantId, d)) {
      them(c);
      const n = nodes.get(c.id)!;
      if (!n.choNut) n.choNut = d.id;
      if (!da.has(c.id)) hang.push(c.id);
    }
  }
  const list = [...nodes.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.thieu ? -1 : b.thieu ? 1 : 0) || Number(a.id ?? 0) - Number(b.id ?? 0));
  return { invoiceId: id, nodes: list };
}
