// @bizcity-layer D modules/kho
// [2026-12-10 kiennt] NT-KHO-015 — KHO12 Kiểm soát nội bộ: dòng điều chuyển trong kỳ kèm lô / hạn dùng, lệch điều chuyển (nhận thiếu, từ chối, đi đường quá hạn) (đóng góp)
/**
 * Chỉ đọc. Thẻ Cận date của KHO12 dùng GET /api/v1/lots (split, stock, expWithin) sẵn có.
 *   GET /api/v1/kho/van-hanh/dieu-chuyen?from=&to=&branchCodes=&warehouses=
 *       mỗi dòng hàng của phiếu chuyển kho (trừ phiếu huỷ) có ngày chứng từ trong kỳ: SL xuất / nhận, lô + hạn dùng đầu xuất đã xuất
 *       (phiếu nháp: lô ghi trên dòng).
 *   GET /api/v1/kho/van-hanh/lech?from=&to=&branchCodes=&warehouses=&quaNgay=
 *       nhận thiếu (phiếu đã nhận, SL nhận < SL xuất; kèm phiếu trả NT-KHO-014) và từ chối nhận — theo kỳ;
 *       đi đường quá hạn (đã xuất, chưa nhận, ngày chứng từ cách hôm nay > quaNgay ngày) — không theo kỳ.
 * Quyền: như xem KHO01.
 * [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (D048-8 = A1): phiếu receiving (đã nhận một phần, còn chờ) có số nhận như phiếu đã nhận và hiện ở "nhận thiếu"
 *   (lệch = số chưa nhận); "đi đường quá hạn" vẫn chỉ gồm phiếu chưa nhận lần nào.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { settingsToday } from '@bizcity/platform/core/settings';
import { db, type Db } from '../../db/client.js';
import { authOf, requirePermission } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { quyenThaoTac } from '../../modules/access/man-hinh.js';
import { listTransfers } from './phieu-chuyen-kho.js';

const tags = ['Kho — vận hành'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

type Phieu = Awaited<ReturnType<typeof listTransfers>>[number];
export interface LoDong { lotNo: string; expDate: string | null; qty: number }
export interface DongDieuChuyen {
  id: string; docNo: string; docDate: string; status: string; returnOfId?: string;
  fromBranchCode: string; fromWarehouse: string; toBranchCode: string; toWarehouse: string;
  lineKey: string; sku: string; name: string; unit: string; qty: number; receivedQty: number | null; lots: LoDong[];
}
export interface DongLech extends DongDieuChuyen {
  kind: 'thieu' | 'tu-choi' | 'treo';
  /** SL lệch (xuất − nhận); từ chối = cả dòng; đi đường = cả dòng. */
  lech: number;
  /** Đi đường: số ngày kể từ ngày chứng từ. */
  days?: number;
  /** Nhận thiếu: phiếu trả phần thiếu còn hiệu lực có dòng của dòng này. */
  returns: { id: string; docNo: string; status: string; qty: number }[];
}

/** Lô đầu xuất đã xuất của các phiếu: khoá phiếu → khoá dòng → lô (qty dương). */
async function loDauXuat(trx: Db, tenantId: string, ps: readonly Phieu[]) {
  const byKey = new Map(ps.filter((p) => p.status !== 'draft' && p.outDocKey).map((p) => [p.outDocKey, p]));
  const out = new Map<string, Map<string, LoDong[]>>();
  if (!byKey.size) return out;
  const rows = (await sql<{ doc_key: string; line_no: number; lot_no: string; exp_date: string | null; qty: string }>`
    SELECT e.doc_key, im.line_no, l.lot_no, l.exp_date::text, m.qty::text
      FROM accounting_events e
      JOIN inventory_movements im ON im.event_id = e.id
      JOIN inventory_lot_moves m ON m.movement_id = im.id
      JOIN item_lots l ON l.id = m.lot_id
     WHERE e.tenant_id = ${tenantId} AND e.doc_key = ANY(${[...byKey.keys()]}::text[]) AND m.qty < 0
     ORDER BY e.doc_key, im.line_no, m.id`.execute(trx)).rows;
  for (const r of rows) {
    const p = byKey.get(r.doc_key)!;
    const lk = p.lines[r.line_no - 1]?.lineKey ?? String(r.line_no);
    const m = out.get(p.id) ?? new Map<string, LoDong[]>();
    const ls = m.get(lk) ?? [];
    const cu = ls.find((x) => x.lotNo === r.lot_no && x.expDate === r.exp_date);
    if (cu) cu.qty = round4(cu.qty + Math.abs(Number(r.qty))); else ls.push({ lotNo: r.lot_no, expDate: r.exp_date, qty: Math.abs(Number(r.qty)) });
    m.set(lk, ls); out.set(p.id, m);
  }
  return out;
}

function dongCua(p: Phieu, lo: Map<string, LoDong[]> | undefined): DongDieuChuyen[] {
  return p.lines.map((l) => ({
    id: p.id, docNo: p.docNo, docDate: p.docDate, status: p.status, returnOfId: p.returnOfId,
    fromBranchCode: p.fromBranchCode, fromWarehouse: p.fromWarehouse, toBranchCode: p.toBranchCode, toWarehouse: p.toWarehouse,
    lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty,
    receivedQty: p.status === 'received' ? (l.receivedQty ?? l.qty) : p.status === 'receiving' ? (l.receivedQty ?? 0) : p.status === 'rejected' ? 0 : null,
    lots: lo?.get(l.lineKey) ?? (l.lotNo || l.expDate ? [{ lotNo: l.lotNo ?? '', expDate: l.expDate ?? null, qty: l.qty }] : []),
  }));
}

export async function dieuChuyenTrongKy(trx: Db, tenantId: string, q: { from: string; to: string; branchCodes?: string; warehouses?: string }) {
  const ps = (await listTransfers(trx, tenantId, q)).filter((p) => p.status !== 'cancelled');
  const lo = await loDauXuat(trx, tenantId, ps);
  return ps.flatMap((p) => dongCua(p, lo.get(p.id)));
}

const ngayGiua = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export async function lechDieuChuyen(trx: Db, tenantId: string, q: { from: string; to: string; branchCodes?: string; warehouses?: string; quaNgay: number; today?: string }) {
  const today = q.today ?? settingsToday();
  const trongKy = (await listTransfers(trx, tenantId, { from: q.from, to: q.to, branchCodes: q.branchCodes, warehouses: q.warehouses }))
    .filter((p) => p.status === 'rejected' || p.status === 'receiving' || (p.status === 'received' && p.lines.some((l) => (l.receivedQty ?? l.qty) < l.qty - 1e-9)));
  const treo = (await listTransfers(trx, tenantId, { to: today, branchCodes: q.branchCodes, warehouses: q.warehouses, status: 'shipped' }))
    .filter((p) => ngayGiua(p.docDate, today) > q.quaNgay);
  const lo = await loDauXuat(trx, tenantId, [...trongKy, ...treo]);
  // Phiếu trả còn hiệu lực của các phiếu nhận thiếu → theo dòng gốc (`<dòng gốc>~<n>`).
  const ids = trongKy.filter((p) => p.status === 'received' || p.status === 'receiving').map((p) => p.id);
  const tra = ids.length ? (await sql<{ id: string; doc_no: string; status: string; return_of_id: string; lines: { lineKey: string; qty: number }[] }>`
    SELECT id::text, doc_no, status, return_of_id::text, lines FROM stock_transfer_docs
     WHERE tenant_id = ${tenantId} AND return_of_id = ANY(${ids}::bigint[]) AND status NOT IN ('cancelled', 'rejected') ORDER BY id`.execute(trx)).rows : [];
  const traCua = (id: string, lineKey: string) => tra.filter((t) => t.return_of_id === id).flatMap((t) => {
    const qty = round4(t.lines.filter((l) => l.lineKey.slice(0, Math.max(0, l.lineKey.lastIndexOf('~'))) === lineKey).reduce((s, l) => s + Number(l.qty), 0));
    return qty > 0 ? [{ id: t.id, docNo: t.doc_no, status: t.status, qty }] : [];
  });
  const rows: DongLech[] = [];
  for (const p of trongKy) {
    for (const d of dongCua(p, lo.get(p.id))) {
      if (p.status === 'rejected') rows.push({ ...d, kind: 'tu-choi', lech: d.qty, returns: [] });
      else if ((d.receivedQty ?? d.qty) < d.qty - 1e-9) rows.push({ ...d, kind: 'thieu', lech: round4(d.qty - (d.receivedQty ?? d.qty)), returns: traCua(p.id, d.lineKey) });
    }
  }
  for (const p of treo) for (const d of dongCua(p, lo.get(p.id))) rows.push({ ...d, kind: 'treo', lech: d.qty, days: ngayGiua(p.docDate, today), returns: [] });
  return rows;
}

export async function vanHanhKhoRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const read = requirePermission(quyenThaoTac('kho.chuyen-kho', 'xem'));
  const loc = { branchCodes: z.string().max(20000).optional(), warehouses: z.string().max(20000).optional() };
  r.get('/api/v1/kho/van-hanh/dieu-chuyen', {
    preHandler: read,
    schema: { tags, summary: 'Dòng điều chuyển trong kỳ kèm lô / hạn dùng đã xuất (KHO12)', querystring: z.object({ from: day, to: day, ...loc }) },
    handler: async (req) => ok(await dieuChuyenTrongKy(db, authOf(req).tenantId, req.query)),
  });
  r.get('/api/v1/kho/van-hanh/lech', {
    preHandler: read,
    schema: { tags, summary: 'Lệch điều chuyển: nhận thiếu, từ chối nhận (theo kỳ), đi đường quá hạn (KHO12)', querystring: z.object({ from: day, to: day, quaNgay: z.coerce.number().int().min(0).max(365).default(1), ...loc }) },
    handler: async (req) => ok(await lechDieuChuyen(db, authOf(req).tenantId, req.query)),
  });
}
