// @bizcity-layer D modules/kho
// [2026-10-31 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — tách từ báo cáo hàng hoá (modules/reports/goods-reports.ts) về kho: bảng kê chuyển kho dựa trên nhập xuất có giá trị (SC-LAYER-2)
/**
 * GET /api/v1/reports/stock-transfers?from=&to=&branchCodes=&status=   bảng kê chuyển kho (HH01)
 *     mỗi phiếu × mặt hàng: chi nhánh xuất → nhận, số lượng, giá trị xuất, đã nhận, còn trên đường.
 * Lắp ở GOODS (phan-he/loi.ts) cho kho, mua-hang — như trước khi tách.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { fromCents, toCents } from '@ketoan/contracts';
import { db, toNumber } from '../../db/client.js';
import { authOf, requirePermission } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { valuedMovements } from '../../modules/inventory/inventory-report.service.js';

const tags = ['Báo cáo hàng hoá'];
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const branchCodes = z.string().optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined));

// [2026-12-19 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: giá trị đang chờ của dòng chưa nhận đủ; chưa có giá vốn → null, không ghi 0
/** Giá trị phần chưa nhận = giá trị xuất × lượng chờ / lượng xuất (giá của đầu xuất). */
export function giaTriCho(outQty: number, outValue: number, pendingQty: number, uncosted: number): number | null {
  if (pendingQty <= 0 || outQty <= 0) return 0;
  return uncosted > 0 ? null : fromCents(Math.round(toCents(outValue) * (pendingQty / outQty)));
}

// [2026-12-20 09:40 PM Nguyễn Văn Thủy] BL-06 — giá trị theo giá đầu xuất cho phần nhận / mất (UAT48) (đóng góp)
/** Giá trị một phần của lượng xuất, theo giá đầu xuất; chưa có giá vốn → null. */
export function giaTriPhan(outQty: number, outValue: number, qty: number, uncosted: number): number | null {
  if (qty <= 0 || outQty <= 0) return 0;
  return uncosted > 0 ? null : fromCents(Math.round(toCents(outValue) * (qty / outQty)));
}

/** Một lô của dòng chuyển: lượng giao, nhận, mất (biên bản), chờ. */
export type LoChuyen = { lotNo: string; outQty: number; inQty: number; lostQty: number; pendingQty: number };
/** Sai lô: hai bên đều ghi lô mà có lô nhận / mất nhiều hơn lô đó đã giao (kể cả lô không hề giao), dù tổng có thể đủ. */
export function saiLo(lots: readonly LoChuyen[]): boolean {
  const coLo = (f: (x: LoChuyen) => number) => lots.some((x) => x.lotNo !== '' && f(x) > 1e-9);
  if (!coLo((x) => x.outQty) || !coLo((x) => x.inQty + x.lostQty)) return false;
  return lots.some((x) => x.lotNo !== '' && x.inQty + x.lostQty > x.outQty + 1e-9);
}

export async function stockTransferRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const pre = requirePermission('reports:read');

  r.get('/api/v1/reports/stock-transfers', {
    preHandler: pre,
    schema: {
      tags, summary: 'Bảng kê chuyển kho: chi nhánh xuất → nhận, đã nhận, còn trên đường',
      querystring: z.object({ from: date, to: date, branchCodes, status: z.enum(['all', 'pending', 'received']).default('all'), search: z.string().trim().max(100).optional() }),
    },
    handler: async (req) => {
      const auth = authOf(req);
      const q = req.query;
      // Một lần chuyển = một nhóm: phiếu cả cặp (một chứng từ hai đầu), hoặc hai phiếu một đầu (phiếu xuất nội bộ ở shop gửi,
      // phiếu nhận nội bộ ở shop nhận) cùng mã nhóm chuyển của hệ thống nguồn (payload.extra.transferGroup). Chỉ có một đầu
      // thì vẫn hiện, phần đầu kia để trống. Lọc theo ngày xuất, không có phiếu xuất thì theo ngày nhận.
      // [2026-12-20 09:40 PM Nguyễn Văn Thủy] BL-06 — FR46: phiếu xuất trước kỳ mà đầu kỳ còn chờ vẫn hiện (đầu kỳ → cuối kỳ);
      // FR48: đầu nhận của biên bản chênh lệch (khoá chứng từ erp:ck:<id>:bb:<n>, rồi điều chỉnh giảm) là hàng MẤT, tách khỏi số nhận; lô theo dòng (đóng góp)
      const t = sql`
        WITH mv AS (${valuedMovements({ tenantId: auth.tenantId, to: q.to, branchIds: null, search: q.search || undefined })}),
        -- [2026-12-26 02:24 AM Nguyễn Văn Thủy] T07-NAP — mã nhóm chuyển đọc payload MỖI PHIẾU một lần (OFFSET 0 giữ riêng), không bung payload lớn cho từng dòng thẻ kho: 1 tháng 8,8 s → 0,2 s mỗi câu (đóng góp)
        ev AS (
          SELECT d.id, d.doc_no, d.doc_key, COALESCE(NULLIF(d.payload->'extra'->>'transferGroup', ''), 'ev:' || d.id::text) AS grp
            FROM accounting_events d
           WHERE d.tenant_id = ${auth.tenantId} AND d.id IN (SELECT m.event_id FROM inventory_movements m WHERE m.tenant_id = ${auth.tenantId} AND m.kind IN ('transfer_out', 'transfer_in') AND m.doc_date <= ${q.to}::date)
          OFFSET 0
        ),
        t AS (
          SELECT mv.*, d.doc_no, d.doc_key, b.code AS bcode, cb.code AS ccode, d.grp,
                 (mv.kind = 'transfer_in' AND d.doc_key LIKE 'erp:ck:%:bb:%') AS mat
            FROM mv
            JOIN ev d ON d.id = mv.event_id
            JOIN branches b ON b.id = mv.branch_id
            LEFT JOIN branches cb ON cb.id = mv.counter_branch_id
           WHERE mv.kind IN ('transfer_out', 'transfer_in')
        )`;
      const res = await sql<{ grp: string; event_id: string; doc_no: string; doc_key: string; in_doc_no: string | null; out_date: string | null; in_date: string | null; from_code: string | null; to_code: string | null; sku: string; name: string; unit: string;
        out_qty: string | null; out_value: string | null; in_qty: string | null; in_value: string | null; lost_qty: string | null; out_before: string | null; in_before: string | null; lost_before: string | null; uncosted: string }>`
        ${t}
        SELECT t.grp,
               COALESCE(MIN(t.event_id::text) FILTER (WHERE t.kind = 'transfer_out'), MIN(t.event_id::text)) AS event_id,
               COALESCE(MIN(t.doc_no) FILTER (WHERE t.kind = 'transfer_out'), MIN(t.doc_no)) AS doc_no,
               COALESCE(MIN(t.doc_key) FILTER (WHERE t.kind = 'transfer_out'), MIN(t.doc_key)) AS doc_key,
               MIN(t.doc_no) FILTER (WHERE t.kind = 'transfer_in' AND NOT t.mat) AS in_doc_no,
               MIN(t.doc_date) FILTER (WHERE t.kind = 'transfer_out')::text AS out_date,
               MAX(t.doc_date) FILTER (WHERE t.kind = 'transfer_in' AND NOT t.mat)::text AS in_date,
               COALESCE(MAX(t.bcode) FILTER (WHERE t.kind = 'transfer_out'), MAX(t.ccode) FILTER (WHERE t.kind = 'transfer_in')) AS from_code,
               COALESCE(MAX(t.bcode) FILTER (WHERE t.kind = 'transfer_in'), MAX(t.ccode) FILTER (WHERE t.kind = 'transfer_out')) AS to_code,
               t.sku, MAX(t.name) AS name, MAX(t.unit) AS unit,
               -SUM(t.qty) FILTER (WHERE t.kind = 'transfer_out') AS out_qty,
               -SUM(t.val) FILTER (WHERE t.kind = 'transfer_out') AS out_value,
               SUM(t.qty) FILTER (WHERE t.kind = 'transfer_in' AND NOT t.mat) AS in_qty,
               SUM(t.val) FILTER (WHERE t.kind = 'transfer_in' AND NOT t.mat) AS in_value,
               SUM(t.qty) FILTER (WHERE t.mat) AS lost_qty,
               -SUM(t.qty) FILTER (WHERE t.kind = 'transfer_out' AND t.doc_date < ${q.from}::date) AS out_before,
               SUM(t.qty) FILTER (WHERE t.kind = 'transfer_in' AND NOT t.mat AND t.doc_date < ${q.from}::date) AS in_before,
               SUM(t.qty) FILTER (WHERE t.mat AND t.doc_date < ${q.from}::date) AS lost_before,
               COUNT(*) FILTER (WHERE t.uncosted AND t.kind = 'transfer_out') AS uncosted
          FROM t
         GROUP BY t.grp, t.sku
        HAVING COALESCE(MIN(t.doc_date) FILTER (WHERE t.kind = 'transfer_out'), MIN(t.doc_date)) BETWEEN ${q.from}::date AND ${q.to}::date
            OR (MIN(t.doc_date) FILTER (WHERE t.kind = 'transfer_out') < ${q.from}::date
                AND COALESCE(-SUM(t.qty) FILTER (WHERE t.kind = 'transfer_out' AND t.doc_date < ${q.from}::date), 0)
                  - COALESCE(SUM(t.qty) FILTER (WHERE t.kind = 'transfer_in' AND t.doc_date < ${q.from}::date), 0) > 0.00005)
         ORDER BY COALESCE(MIN(t.doc_date) FILTER (WHERE t.kind = 'transfer_out'), MIN(t.doc_date)), 3, t.sku`.execute(db);
      // Lô của các dòng trên: giao (đầu xuất), nhận, mất — theo nhóm × mặt hàng × số lô.
      const keys = res.rows.map((x) => `${x.grp}|${x.sku}`);
      const loRes = keys.length ? await sql<{ k: string; lot_no: string; out_qty: string | null; in_qty: string | null; lost_qty: string | null }>`
        ${t}
        SELECT t.grp || '|' || t.sku AS k, COALESCE(l.lot_no, '') AS lot_no,
               SUM(ABS(m.qty)) FILTER (WHERE t.kind = 'transfer_out') AS out_qty,
               SUM(ABS(m.qty)) FILTER (WHERE t.kind = 'transfer_in' AND NOT t.mat) AS in_qty,
               SUM(ABS(m.qty)) FILTER (WHERE t.mat) AS lost_qty
          FROM t JOIN inventory_lot_moves m ON m.movement_id = t.id JOIN item_lots l ON l.id = m.lot_id
         -- [2026-12-26 02:15 AM Nguyễn Văn Thủy] T07-NAP — lọc khoá bằng IN (unnest) để thành nối băm; = ANY(mảng) dò cả mảng mỗi dòng (1 tháng: ~60 nghìn khoá × 120 nghìn dòng) (đóng góp)
         WHERE t.grp || '|' || t.sku IN (SELECT unnest(${keys}::text[]))
         GROUP BY 1, 2 ORDER BY 1, 2`.execute(db) : { rows: [] };
      const loTheo = new Map<string, LoChuyen[]>();
      for (const x of loRes.rows) {
        const o = toNumber(x.out_qty), i = toNumber(x.in_qty), m = toNumber(x.lost_qty);
        loTheo.set(x.k, [...(loTheo.get(x.k) ?? []), { lotNo: x.lot_no, outQty: o, inQty: i, lostQty: m, pendingQty: Math.max(0, Math.round((o - i - m) * 1e4) / 1e4) }]);
      }
      const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
      const codes = q.branchCodes ? new Set(q.branchCodes) : null;
      const rows = res.rows
        .map((x) => {
          const outQty = toNumber(x.out_qty), inQty = toNumber(x.in_qty), lostQty = toNumber(x.lost_qty), outValue = toNumber(x.out_value), uncosted = Number(x.uncosted);
          const coXuat = x.out_date !== null;
          const pendingQty = coXuat ? r4(outQty - inQty - lostQty) : 0;
          // Đầu kỳ / trong kỳ / cuối kỳ. Chỉ có đầu nhận (phiếu xuất chưa vào sổ): không vào cân đối treo.
          const openQty = coXuat ? r4(toNumber(x.out_before) - toNumber(x.in_before) - toNumber(x.lost_before)) : 0;
          const periodOutQty = coXuat ? r4(outQty - toNumber(x.out_before)) : 0;
          const periodInQty = coXuat ? r4(inQty - toNumber(x.in_before)) : 0;
          const periodLostQty = coXuat ? r4(lostQty - toNumber(x.lost_before)) : 0;
          const lots = loTheo.get(`${x.grp}|${x.sku}`) ?? [];
          return {
            eventId: x.event_id, docNo: x.in_doc_no && x.in_doc_no !== x.doc_no ? (coXuat ? `${x.doc_no} → ${x.in_doc_no}` : x.in_doc_no) : x.doc_no, docKey: x.doc_key, outDate: x.out_date, inDate: x.in_date, fromBranch: x.from_code ?? '', toBranch: x.to_code ?? '',
            sku: x.sku, name: x.name, unit: x.unit, outQty, outValue, inQty, lostQty, pendingQty,
            inValue: coXuat ? giaTriPhan(outQty, outValue, inQty, uncosted) : toNumber(x.in_value), lostValue: giaTriPhan(outQty, outValue, lostQty, uncosted),
            pendingValue: giaTriCho(outQty, outValue, pendingQty, uncosted),
            openQty, periodOutQty, periodInQty, periodLostQty, closeQty: pendingQty,
            lots, lotMismatch: saiLo(lots),
            // Chỉ có phiếu nhận (phiếu xuất của shop gửi chưa vào sổ / chưa kéo): coi như đã nhận, phần xuất để trống. Mất theo biên bản tính là đã xử lý.
            status: !coXuat ? 'received' : pendingQty <= 1e-9 && outQty > 0 ? 'received' : inQty + lostQty > 0 ? 'partial' : 'pending', uncosted,
          };
        })
        .filter((x) => !codes || codes.has(x.fromBranch) || codes.has(x.toBranch))
        .filter((x) => q.status === 'all' || (q.status === 'received' ? x.status === 'received' : x.status !== 'received'));
      const tong = (f: (x: (typeof rows)[number]) => number) => r4(rows.reduce((s, x) => s + f(x), 0));
      return ok({
        rows,
        totals: { outValue: rows.reduce((t, x) => t + x.outValue, 0), pendingLines: rows.filter((x) => x.status !== 'received').length,
          pendingValue: fromCents(rows.reduce((t, x) => t + toCents(x.pendingValue ?? 0), 0)), pendingUnvalued: rows.filter((x) => x.pendingValue === null).length,
          openQty: tong((x) => x.openQty), periodOutQty: tong((x) => x.periodOutQty), periodInQty: tong((x) => x.periodInQty), periodLostQty: tong((x) => x.periodLostQty), closeQty: tong((x) => x.closeQty),
          lostValue: fromCents(rows.reduce((t, x) => t + toCents(x.lostValue ?? 0), 0)), lotMismatch: rows.filter((x) => x.lotMismatch).length },
        uncosted: rows.reduce((t, x) => t + x.uncosted, 0),
      });
    },
  });
}
