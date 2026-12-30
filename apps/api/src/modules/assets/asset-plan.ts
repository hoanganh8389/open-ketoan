// @bizcity-layer D modules/tai-san
/**
 * Kế hoạch khấu hao / phân bổ và hạch toán ghi tăng, ghi giảm / thanh lý tài sản (KT-19, KT-20, KT-21).
 *
 *   GET  /api/v1/assets/plan?from=YYYY-MM&months=&kind=   kế hoạch các tháng của mọi tài sản (tháng đã ghi sổ lấy số
 *                                                              đã trích, tháng chưa ghi lấy số tính theo công thức)
 *   GET  /api/v1/assets/:code/plan                              lịch khấu hao cả vòng đời của một tài sản
 *   GET  /api/v1/assets/:code/posting-suggestion?kind=&date=   gợi ý định khoản ghi tăng / ghi giảm
 *   POST /api/v1/assets/:code/postings                          lập phiếu kế toán hạch toán ghi tăng / ghi giảm, thanh lý
 *
 * Gợi ý định khoản (sửa được trước khi ghi):
 *   - Ghi tăng TSCĐ: Nợ TK nguyên giá / Có TK đối ứng (331, 112, 241…) = nguyên giá.
 *     Ghi tăng CCDC, chi phí chờ phân bổ: Nợ TK chờ phân bổ (242…) / Có TK đối ứng = giá trị phân bổ.
 *   - Ghi giảm TSCĐ: Nợ TK hao mòn / Có TK nguyên giá = hao mòn luỹ kế; Nợ 8111 / Có TK nguyên giá = giá trị còn lại.
 *     Ghi giảm CCDC, chi phí chờ phân bổ: Nợ TK chi phí của thẻ / Có TK chờ phân bổ = phần chưa phân bổ.
 *   - Thanh lý, nhượng bán (thêm ở giao diện): Nợ 131 / Có 7111 giá bán (kèm thuế GTGT đầu ra); Nợ 8111 / Có 111… chi phí thanh lý.
 *
 *   GET  /api/v1/asset-events/:id/transfer-posting              gợi ý hạch toán một lần điều chuyển (FA-004)
 *   POST /api/v1/asset-events/:id/transfer-posting              lập hai phiếu kế toán (bên giao, bên nhận)
 *
 * Điều chuyển giữa hai chi nhánh KHÁC đơn vị hạch toán (mỗi bên tự ghi sổ), số liệu đến hết tháng trước tháng điều chuyển:
 *   - Bên giao TSCĐ: Nợ TK hao mòn / Có TK nguyên giá = hao mòn luỹ kế; Nợ phải thu nội bộ (13681, đối tượng chi nhánh nhận) / Có TK nguyên giá = giá trị còn lại.
 *     Bên nhận TSCĐ: Nợ TK nguyên giá / Có TK hao mòn = hao mòn luỹ kế; Nợ TK nguyên giá / Có phải trả nội bộ (33681, đối tượng chi nhánh giao) = giá trị còn lại.
 *   - CCDC, chi phí chờ phân bổ: bên giao Nợ 13681 / Có TK chờ phân bổ; bên nhận Nợ TK chờ phân bổ / Có 33681 = phần chưa phân bổ.
 *   Cùng đơn vị hạch toán: không ghi sổ (tài sản chỉ đổi nơi dùng, khấu hao tháng chia theo ngày như cũ).
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { fromCents, toCents, voucherLineSchema } from '@ketoan/contracts';
import { db, toNumber, type Db } from '../../db/client.js';
import { authOf, requirePermission } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { thamSoChiNhanh } from '../access/quyen-chi-nhanh.js';
import { writeAudit } from '../../core/audit.js';
import { voucherService } from '../../kernel/public.js';
import { partnerRepository } from '../partners/partner.repository.js';
import { assetService, nguonTaiSan, buildRevaluations, calcOf, parsePeriod, ungVienGhiTang, xemTruocThang, type CalcRow } from './asset.service.js';
import { chargeFor, effectiveAt, firstChargePeriod, fromIndex, monthIndex, periodLabel, periodOf } from './depreciation.js';
import { defineAction, mountActions, type AnyActionDef, sameTx } from '@bizcity/platform/core/actions';

const tags = ['Tài sản'];
const month = z.string().regex(/^\d{4}-\d{2}$/, 'Tháng dạng YYYY-MM');
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const cents = (v: string | number | null | undefined) => toCents(toNumber(v ?? 0));

// [2026-12-14 03:45 PM Nguyễn Văn Thủy] CPTT — M04: thêm số theo lịch (công thức, kể cả tháng đã ghi) để đối chiếu với số đã ghi sổ; luỹ kế / còn theo lịch (đóng góp)
export interface PlanMonth { period: string; amount: number; status: 'posted' | 'planned' | 'missing'; accumulated: number; remaining: number;
  /** Số theo lịch (công thức) của tháng — tháng đã ghi sổ vẫn giữ để so. */ scheduled: number; posted: number; scheduledAccumulated: number; scheduledRemaining: number }
interface PlanAsset { code: string; name: string; kind: string; branchCode: string; depreciable: number; months: PlanMonth[]; contractCode: string | null; sourceDocNo: string | null; startDate: string; usefulLifeMonths: number;
  /** [2026-12-14 08:30 PM Nguyễn Văn Thủy] CPTT — số kỳ thanh toán, bên cho thuê / NCC của hợp đồng (đóng góp) */ contractSeq: number | null; partnerName: string | null }

/** Lịch khấu hao của các tài sản (xu → đồng ở kết quả). Tháng trước tháng hiện tại chưa ghi sổ = "missing". */
export async function buildPlans(trx: Db, tenantId: string, filter: { code?: string; kind?: string; /** Giả định thẻ ghi giảm ngày này (lập gợi ý ghi giảm). */ disposeAt?: string }, today = new Date()): Promise<PlanAsset[]> {
  const assets = await sql<CalcRow & { id: string; code: string; name: string; kind: string; branch_code: string; tax_monthly_amount: string | null; contract_code: string | null; source_doc_no: string | null; contract_seq: number | null; partner_name: string | null }>`
    SELECT a.id, a.code, a.name, a.kind, b.code AS branch_code, a.start_date::text, a.original_cost, a.depreciable_amount, a.useful_life_months, a.monthly_amount, a.tax_monthly_amount,
           a.opening_accumulated, a.opening_as_of::text, a.opening_remaining_months, a.status, a.disposed_date::text, a.allocation_method, a.contract_code, a.source_doc_no, a.contract_seq,
           (SELECT p.name FROM dimensions dc JOIN partners p ON p.tenant_id = dc.tenant_id AND p.code = dc.extra->>'partnerCode'
             WHERE dc.tenant_id = a.tenant_id AND dc.kind = 'contract' AND dc.code = a.contract_code LIMIT 1) AS partner_name
      FROM assets a JOIN branches b ON b.id = a.branch_id
     WHERE a.tenant_id = ${tenantId}
       ${filter.code ? sql`AND a.code = ${filter.code}` : sql``}
       ${filter.kind ? sql`AND a.kind = ${filter.kind}` : sql``}
     ORDER BY a.kind, a.code`.execute(trx);
  const ids = assets.rows.map((a) => a.id);
  if (!ids.length) return [];
  const [posted, events, overrides] = await Promise.all([
    trx.selectFrom('asset_depreciations').select(['asset_id', 'year', 'month', 'amount', 'covers_from']).where('asset_id', 'in', ids).where('amount', 'is not', null).execute(),
    trx.selectFrom('asset_events').select(['asset_id', 'kind', 'event_date', 'payload']).where('asset_id', 'in', ids).where('kind', '=', 'revaluation').orderBy('event_date').orderBy('id').execute(),
    // [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — số sửa tay là cột của asset_depreciations (0212) (đóng góp)
    trx.selectFrom('asset_depreciations').select(['asset_id', 'year', 'month', 'override_amount as amount']).where('asset_id', 'in', ids).where('override_amount', 'is not', null).execute(),
  ]);
  const nowIdx = today.getFullYear() * 12 + today.getMonth();
  return assets.rows.map((a) => {
    const done = new Map(posted.filter((r) => r.asset_id === a.id).map((r) => [r.year * 12 + r.month - 1, cents(r.amount)]));
    const ov = new Map(overrides.filter((r) => r.asset_id === a.id).map((r) => [r.year * 12 + r.month - 1, cents(r.amount)]));
    // Tháng đã được dòng "trích bổ sung" của một tháng sau bao gồm: không tính lại.
    const covered = new Set<number>();
    for (const r of posted.filter((x) => x.asset_id === a.id && x.covers_from !== null)) for (let i = r.covers_from!; i < r.year * 12 + r.month - 1; i++) covered.add(i);
    const sumBefore = (i: number) => [...done.entries()].filter(([k]) => k < i).reduce((s, [, v]) => s + v, 0);
    const calc = calcOf(filter.disposeAt ? { ...a, disposed_date: filter.disposeAt } : a, buildRevaluations(a, events.filter((e) => e.asset_id === a.id), sumBefore));
    const taxMonthly: number | null = null;
    const first = monthIndex(firstChargePeriod(calc));
    const lastPosted = Math.max(-1, ...done.keys());
    // Tháng cuối theo thời gian sử dụng sau mọi lần đánh giá lại; cộng thêm vài tháng phòng phần lẻ dồn cuối.
    const end = Math.max(effectiveAt(calc, fromIndex(monthIndex({ year: 2200, month: 1 }))).lastIdx + 2, lastPosted);
    const months: PlanMonth[] = [];
    let acc = 0;
    let accLich = 0;
    for (let i = first; i <= end; i++) {
      let amount: number;
      let status: PlanMonth['status'];
      const lich = chargeFor(calc, fromIndex(i), accLich, taxMonthly);
      if (done.has(i)) { amount = done.get(i)!; status = 'posted'; }
      else if (covered.has(i)) { accLich += lich; continue; }
      else { amount = ov.get(i) ?? chargeFor(calc, fromIndex(i), acc, taxMonthly); status = i < nowIdx ? 'missing' : 'planned'; }
      acc += amount;
      accLich += lich;
      const eff = effectiveAt(calc, fromIndex(i));
      if (amount !== 0 || lich !== 0 || status === 'posted') months.push({ period: periodLabel(fromIndex(i)), amount: fromCents(amount), status, accumulated: fromCents(eff.opening + acc), remaining: fromCents(eff.depreciable - eff.opening - acc),
        scheduled: fromCents(lich), posted: status === 'posted' ? fromCents(amount) : 0, scheduledAccumulated: fromCents(eff.opening + accLich), scheduledRemaining: fromCents(eff.depreciable - eff.opening - accLich) });
    }
    const eff = effectiveAt(calc, fromIndex(end));
    return { code: a.code, name: a.name, kind: a.kind, branchCode: a.branch_code, depreciable: fromCents(eff.depreciable), months, contractCode: a.contract_code, sourceDocNo: a.source_doc_no, startDate: a.start_date, usefulLifeMonths: a.useful_life_months, contractSeq: a.contract_seq, partnerName: a.partner_name };
  });
}

const postingBody = z.object({
  kind: z.enum(['increase', 'decrease']),
  docDate: day,
  description: z.string().trim().min(1).max(1000),
  partnerCode: z.string().trim().max(64).optional(),
  lines: z.array(voucherLineSchema).min(1).max(50),
  /** Ghi giảm: đồng thời chuyển thẻ sang "đã ghi giảm" từ ngày này (thôi trích từ ngày này). */
  markDisposed: z.boolean().default(true),
  /** Thanh lý, nhượng bán: ghi lại để tra cứu. */
  salePrice: z.number().min(0).optional(),
  disposalCost: z.number().min(0).optional(),
});

export async function assetPlanRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();

  // [2026-12-14 03:00 PM Nguyễn Văn Thủy] CPTT — xem trước một tháng (ACC31) và số trong kỳ của từng thẻ (ACC23): cùng hàm tính với lúc ghi sổ, không ghi gì (đóng góp)
  r.get('/api/v1/assets/depreciation/preview', {
    preHandler: requirePermission('reports:read'),
    schema: { tags, summary: 'Xem trước khấu hao / phân bổ một tháng (không ghi sổ)', querystring: z.object({ period: month, catchUp: z.enum(['true', 'false']).default('false').transform((x) => x === 'true') }) },
    handler: async (req) => {
      const p = parsePeriod(req.query.period);
      const kq = await db.transaction().execute((trx) => xemTruocThang(trx, authOf(req), p, req.query.catchUp));
      return ok({ period: req.query.period, ...kq });
    },
  });

  // [2026-12-31 12:16 AM Nguyễn Văn Thủy] VFER-V6 — quét 403 31/12: KT tài sản phạm vi chi nhánh 403 ở màn chi phí trả trước vì lệnh không lọc được chi nhánh.
  //   Khai branchCodes: tầng phạm vi tự điền chi nhánh người xem, lệnh chỉ trả thẻ của các chi nhánh đó (trống = toàn đơn vị như cũ) (đóng góp)
  r.get('/api/v1/assets/ky', {
    preHandler: requirePermission('reports:read'),
    schema: { tags, summary: 'Số trong một tháng của từng thẻ: dự kiến, đã ghi trong kỳ, luỹ kế đã ghi, còn theo sổ', querystring: z.object({ period: month, kind: z.enum(['fixed_asset', 'tool', 'prepaid']).optional(), branchCodes: thamSoChiNhanh }) },
    handler: async (req) => {
      const auth = authOf(req);
      const q = req.query;
      const p = parsePeriod(q.period);
      const [xem, plans, luyKe] = await Promise.all([
        db.transaction().execute((trx) => xemTruocThang(trx, auth, p, false)),
        buildPlans(db, auth.tenantId, { kind: q.kind }),
        sql<{ code: string; luy_ke: string }>`
          SELECT a.code, a.opening_accumulated + COALESCE((SELECT SUM(d.amount) FROM asset_depreciations d WHERE d.asset_id = a.id AND d.amount IS NOT NULL
                   AND (d.year * 100 + d.month) <= ${p.year * 100 + p.month}), 0) AS luy_ke
            FROM assets a WHERE a.tenant_id = ${auth.tenantId} ${q.kind ? sql`AND a.kind = ${q.kind}` : sql``}`.execute(db),
      ]);
      const trongCn = q.branchCodes?.length ? new Set((await sql<{ code: string }>`
        SELECT a.code FROM assets a JOIN branches b ON b.id = a.branch_id
         WHERE a.tenant_id = ${auth.tenantId} AND b.code IN (${sql.join(q.branchCodes)})`.execute(db)).rows.map((x) => x.code)) : null;
      const xemBy = new Map(xem.items.map((x) => [x.code, x]));
      const lk = new Map(luyKe.rows.map((r) => [r.code, toNumber(r.luy_ke)]));
      const rows = plans.filter((pl) => !trongCn || trongCn.has(pl.code)).map((pl) => {
        const x = xemBy.get(pl.code);
        const daGhi = x?.posted ?? 0;
        // Dự kiến trong kỳ: số sẽ ghi khi chạy tháng; tháng đã ghi sổ thì về 0 (số thực tế ở "Đã ghi trong kỳ").
        const duKien = daGhi > 0 ? 0 : x?.amount ?? 0;
        const luy = lk.get(pl.code) ?? 0;
        const thieu = xem.missing.find((m) => m.assetCode === pl.code) ?? null;
        return { code: pl.code, contractCode: pl.contractCode, contractSeq: pl.contractSeq, partnerName: pl.partnerName, sourceDocNo: pl.sourceDocNo, depreciable: pl.depreciable, luyKe: luy, conTheoSo: Math.round((pl.depreciable - luy) * 100) / 100, duKien, daGhi,
          conDuKien: Math.round((pl.depreciable - luy - duKien) * 100) / 100, postedDocNo: x?.postedDocNo ?? null, thieu };
      });
      return ok({ period: q.period, rows });
    },
  });

  // [2026-12-14 09:30 PM Nguyễn Văn Thủy] CPTT — KỲ THANH TOÁN CHỜ LẬP THẺ (cảnh báo tự động, tài liệu M01 + khung "Nếu hợp đồng còn nháp hoặc thiếu chứng từ nguồn"):
  //   mọi kỳ có thời gian sử dụng, chưa huỷ, chưa có thẻ. Mỗi kỳ tự ghép chứng từ nguồn đã ghi sổ Nợ 242 của bên cho thuê (đối tượng ở đầu chứng từ / dòng Nợ / dòng Có),
  //   ưu tiên đúng số tiền kỳ, chưa dùng cho thẻ khác. Không đủ điều kiện → lý do (đóng góp)
  r.get('/api/v1/assets/ky-cho-lap-the', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Kỳ thanh toán hợp đồng chờ lập thẻ chi phí chờ phân bổ (kèm chứng từ nguồn gợi ý / lý do chưa đủ điều kiện)', querystring: z.object({ contractCode: z.string().trim().max(64).optional() }) },
    handler: async (req) => {
      const auth = authOf(req);
      const ky = (await sql<{ id: string; contract_code: string; contract_name: string; seq: number; due_date: string; amount: string; description: string; service_from: string | null; service_to: string | null;
        partner_code: string | null; partner_name: string | null; status: string | null }>`
        SELECT s.id, s.contract_code, c.name AS contract_name, s.seq, s.due_date::text, s.amount::text, s.description, s.service_from::text, s.service_to::text,
               c.extra->>'partnerCode' AS partner_code, p.name AS partner_name, COALESCE(c.extra->>'status', 'active') AS status
          FROM contract_schedules s
          JOIN dimensions c ON c.tenant_id = s.tenant_id AND c.kind = 'contract' AND c.code = s.contract_code
          LEFT JOIN partners p ON p.tenant_id = s.tenant_id AND p.code = c.extra->>'partnerCode'
         WHERE s.tenant_id = ${auth.tenantId} AND s.status <> 'cancelled'
           ${req.query.contractCode ? sql`AND s.contract_code = ${req.query.contractCode}` : sql``}
           AND NOT EXISTS (SELECT 1 FROM assets a WHERE a.tenant_id = s.tenant_id AND a.contract_code = s.contract_code AND a.contract_seq = s.seq)
           -- hợp đồng thuê nhà; loại chi phí khác (dịch vụ, marketing…) chỉ khi kỳ trả trước cho từ 2 tháng sử dụng trở lên
           AND COALESCE(c.extra->>'type', '') NOT IN ('goods_supplier', 'sale', 'ecommerce', 'retail', 'credit', 'partnership')
           AND (c.extra->>'type' = 'rent' OR (s.service_from IS NOT NULL AND s.service_to >= s.service_from + INTERVAL '1 month') OR s.description ~ '[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}\s*(–|-|—|đến)\s*[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}')
         ORDER BY s.due_date, s.contract_code, s.seq LIMIT 500`.execute(db)).rows;
      const nguon = await ungVienGhiTang(db, auth.tenantId, 'prepaid');
      // đối tượng của từng dòng nguồn (đầu chứng từ, dòng Nợ, dòng Có cùng cặp)
      const doiTuong = nguon.length ? new Map((await sql<{ k: string; codes: string[]; hd: string | null }>`
        SELECT e.event_id::text || ':' || l.line_no AS k, ARRAY_REMOVE(ARRAY[pe.code, pl.code, pc.code], NULL) AS codes, NULLIF(l.dims->>'contract', '') AS hd
          FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
          LEFT JOIN partners pe ON pe.id = e.partner_id LEFT JOIN partners pl ON pl.id = l.partner_id
          LEFT JOIN LATERAL (SELECT c2.partner_id FROM bizcity_read.ledger_lines c2 WHERE c2.entry_id = l.entry_id AND c2.pair_no = l.pair_no AND c2.credit > 0 LIMIT 1) c ON true
          LEFT JOIN partners pc ON pc.id = c.partner_id
         WHERE e.tenant_id = ${auth.tenantId}::bigint AND (e.event_id::text || ':' || l.line_no) = ANY(${nguon.map((n) => `${n.eventId}:${n.lineNo}`)})`.execute(db)).rows.map((r) => [r.k, r])) : new Map<string, { codes: string[]; hd: string | null }>();
      const daDung = new Set<string>();
      // kỳ lập từ bản scan trước 0244: ngày sử dụng chỉ nằm trong diễn giải "Kỳ n: dd/mm/yyyy – dd/mm/yyyy"
      const moc = (s: string) => { const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s*(?:–|-|—|đến)\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s ?? ''); return m ? [`${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`, `${m[6]}-${m[5]!.padStart(2, '0')}-${m[4]!.padStart(2, '0')}`] as const : null; };
      for (const k of ky) if (!k.service_from) { const m = moc(k.description); if (m) [k.service_from, k.service_to] = [m[0], m[1]]; }
      // Ghép nguồn THEO HỢP ĐỒNG trước (một chủ nhà có thể có nhiều hợp đồng): chứng từ ghi mã hợp đồng (dòng hạch toán hoặc diễn giải "Thanh toán hợp đồng X kỳ n"
      //   — mặc định của yêu cầu thanh toán lập từ kỳ) chỉ thuộc hợp đồng đó; chứng từ không nhắc hợp đồng nào mới ghép theo bên cho thuê + đúng số tiền.
      const maHd = [...new Set(ky.map((k) => k.contract_code))].sort((a, b) => b.length - a.length);
      const khoa = (n: (typeof nguon)[number]) => `${n.eventId}:${n.lineNo}`;
      /** Từ (mã hợp đồng) đứng riêng trong chuỗi — không bắt nhầm UHKH-1 trong UHKH-12. */
      const coMa = (s: string, ma: string) => s.toUpperCase().split(/[^A-Z0-9_\-./]+/).some((w) => w.replace(/[.,;:]+$/, '') === ma.toUpperCase());
      const hdCua = (n: (typeof nguon)[number]) => doiTuong.get(khoa(n))?.hd ?? maHd.find((c) => coMa(`${n.description} ${n.docNo}`, c)) ?? null;
      const cuaNcc = (n: (typeof nguon)[number], ncc: string | null) => Boolean(ncc) && (doiTuong.get(khoa(n))?.codes ?? []).includes(ncc!);
      const ghep = new Map<string, (typeof nguon)[number]>();
      for (const k of ky) {
        const c = nguon.filter((n) => !daDung.has(khoa(n)) && hdCua(n) === k.contract_code);
        const tien = toNumber(k.amount);
        const chon = c.find((n) => new RegExp(`kỳ\\s*${k.seq}(\\D|$)`, 'i').test(n.description)) ?? c.find((n) => Math.abs(n.amount - tien) < 1) ?? undefined;
        if (chon) { daDung.add(khoa(chon)); ghep.set(`${k.contract_code}:${k.seq}`, chon); }
      }
      for (const k of ky) {
        if (ghep.has(`${k.contract_code}:${k.seq}`)) continue;
        const tien = toNumber(k.amount);
        const tu = k.service_from ? new Date(new Date(`${k.service_from}T00:00:00Z`).getTime() - 90 * 86_400_000).toISOString().slice(0, 10) : '0000';
        const c = nguon.filter((n) => !daDung.has(khoa(n)) && !hdCua(n) && cuaNcc(n, k.partner_code) && n.docDate >= tu && (!k.service_to || n.docDate <= k.service_to));
        const chon = c.find((n) => Math.abs(n.amount - tien) < 1);
        if (chon) { daDung.add(khoa(chon)); ghep.set(`${k.contract_code}:${k.seq}`, chon); }
      }
      const rows = ky.map((k) => {
        const tien = toNumber(k.amount);
        const chon = ghep.get(`${k.contract_code}:${k.seq}`);
        const ungVien = nguon.filter((n) => cuaNcc(n, k.partner_code) && (!hdCua(n) || hdCua(n) === k.contract_code));
        const lyDo = ['draft', 'pending', 'cancelled', 'liquidated'].includes(k.status ?? '') ? 'Hợp đồng chưa duyệt / chưa hiệu lực'
          : !k.service_from || !k.service_to ? 'Kỳ chưa có thời gian sử dụng' : !chon ? 'Chờ chứng từ Nợ 242 của bên cho thuê' : '';
        return { contractCode: k.contract_code, contractName: k.contract_name, partnerCode: k.partner_code, partnerName: k.partner_name, seq: k.seq, dueDate: k.due_date, amount: tien,
          serviceFrom: k.service_from, serviceTo: k.service_to, lyDo, nguon: chon ? { eventId: chon.eventId, lineNo: chon.lineNo, docNo: chon.docNo, docDate: chon.docDate, amount: chon.amount, account: chon.account, branchCode: chon.branchCode } : null,
          soUngVien: ungVien.length };
      });
      return ok({ rows, duDieuKien: rows.filter((r) => !r.lyDo).length });
    },
  });

  r.get('/api/v1/assets/plan', {
    preHandler: requirePermission('reports:read'),
    schema: {
      tags, summary: 'Kế hoạch khấu hao / phân bổ các tháng',
      querystring: z.object({ from: month, months: z.coerce.number().int().min(1).max(60).default(12), kind: z.enum(['fixed_asset', 'tool', 'prepaid']).optional() }),
    },
    handler: async (req) => {
      const q = req.query;
      const plans = await buildPlans(db, authOf(req).tenantId, { kind: q.kind });
      const startIdx = monthIndex(periodOf(`${q.from}-01`));
      const periods = Array.from({ length: q.months }, (_, i) => periodLabel(fromIndex(startIdx + i)));
      const rows = plans.map((p) => {
        const by = new Map(p.months.map((m) => [m.period, m]));
        const amounts = periods.map((x) => by.get(x)?.amount ?? 0);
        const statuses = periods.map((x) => by.get(x)?.status ?? null);
        // Luỹ kế đến trước tháng đầu của bảng.
        const before = p.months.filter((m) => m.period < periods[0]!).at(-1);
        const firstIn = p.months.find((m) => m.period >= periods[0]!);
        const accumulatedBefore = before ? before.accumulated : firstIn ? firstIn.accumulated - firstIn.amount : 0;
        return { code: p.code, name: p.name, kind: p.kind, branchCode: p.branchCode, depreciable: p.depreciable, accumulatedBefore, amounts, statuses, total: amounts.reduce((s, x) => s + x, 0) };
      }).filter((x) => x.total !== 0);
      const totals = periods.map((_, i) => rows.reduce((s, x) => s + x.amounts[i]!, 0));
      return ok({ periods, rows, totals });
    },
  });

  r.get('/api/v1/assets/:code/plan', {
    preHandler: requirePermission('reports:read'),
    schema: { tags, summary: 'Lịch khấu hao / phân bổ cả vòng đời của một tài sản', params: z.object({ code: z.string() }) },
    handler: async (req) => {
      const [p] = await buildPlans(db, authOf(req).tenantId, { code: req.params.code });
      if (!p) throw Errors.notFound(`tài sản ${req.params.code} (trong bộ sổ này)`);
      return ok(p);
    },
  });

  r.get('/api/v1/assets/:code/posting-suggestion', {
    preHandler: requirePermission('documents:read'),
    schema: { tags, summary: 'Gợi ý định khoản ghi tăng / ghi giảm', params: z.object({ code: z.string() }), querystring: z.object({ kind: z.enum(['increase', 'decrease']), date: day }) },
    handler: async (req) => {
      const auth = authOf(req);
      const q = req.query;
      const [a] = await assetService.list(auth, { code: req.params.code });
      if (!a) throw Errors.notFound(`tài sản ${req.params.code}`);
      const dims = { costItem: a.costItemCode ?? undefined, department: a.departmentCode ?? undefined, contract: a.contractCode ?? undefined };
      const lines: { debitAccount: string; creditAccount: string; amount: number; description: string; costItem?: string; department?: string; contract?: string }[] = [];
      const warnings: string[] = [];
      const fa = a.kind === 'fixed_asset';
      if (q.kind === 'increase') {
        lines.push({ debitAccount: (fa ? a.assetAccount : a.depreciationAccount) ?? '', creditAccount: '', amount: fa ? a.currentCost : a.depreciableAmount ?? a.currentCost, description: `Ghi tăng ${a.kindLabel.toLowerCase()} ${a.name}` });
        if (a.openingAccumulated > 0) warnings.push('Thẻ có luỹ kế chuyển sổ: tài sản đã có trên sổ trước khi dùng phần mềm, thường không cần hạch toán ghi tăng lại');
      } else {
        const depreciable = (a.depreciableAmount ?? a.originalCost) + (a.currentCost - a.originalCost);
        // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — luỹ kế dùng cho định khoản ghi giảm = đã trích + phần trích CÒN LẠI tới hết tháng ghi giảm (tháng ghi giảm chỉ
        //   tính tới ngày trước ngày giảm). Trước đây chỉ lấy số đã trích tới tháng trước → sau khi chạy tháng ghi giảm thì phần trích tháng đó bị ghi trùng
        //   (Có 242 / 214 vượt số dư). Nay phiếu ghi giảm + lần tính tháng ghi giảm cộng lại đúng bằng giá trị tính khấu hao (đóng góp)
        const thangGiam = periodLabel(periodOf(q.date));
        const [kh] = await buildPlans(db, auth.tenantId, { code: a.code, disposeAt: q.date });
        const traThem = (kh?.months ?? []).filter((m) => m.status !== 'posted' && m.period <= thangGiam).reduce((s, m) => s + m.amount, 0);
        const acc = a.accumulated + traThem;
        if (traThem > 0) warnings.push(`Đã cộng ${traThem.toLocaleString('vi-VN')} đ ${fa ? 'khấu hao' : 'phân bổ'} các tháng chưa tính tới ngày ${q.date.split('-').reverse().join('/')} vào luỹ kế — sau khi ghi sổ phiếu này, tính ${fa ? "khấu hao" : "phân bổ"} các tháng còn thiếu tới tháng ${thangGiam.split("-").reverse().join("/")} để ghi phần đó`);
        if (fa) {
          if (acc > 0) lines.push({ debitAccount: a.depreciationAccount, creditAccount: a.assetAccount ?? '', amount: acc, description: 'Giá trị hao mòn luỹ kế' });
          const left = a.currentCost - acc;
          if (left > 0) lines.push({ debitAccount: '8111', creditAccount: a.assetAccount ?? '', amount: left, description: 'Giá trị còn lại của tài sản ghi giảm', ...dims });
        } else {
          const left = depreciable - acc;
          if (left > 0) lines.push({ debitAccount: a.expenseAccount, creditAccount: a.depreciationAccount, amount: left, description: `Phần chưa phân bổ của ${a.name}`, ...dims });
        }
        if (a.status === 'disposed') warnings.push(`Thẻ đã ghi giảm từ ${a.disposedDate ? a.disposedDate.split('-').reverse().join('/') : ''}`);
      }
      const prior = await sql<{ event_date: string; doc_no: string; status: string | null }>`
        SELECT e.event_date::text, e.doc_no, d.status FROM asset_events e JOIN assets s ON s.id = e.asset_id
          LEFT JOIN accounting_events d ON d.tenant_id = s.tenant_id AND d.doc_key = e.payload->>'docKey'
         WHERE s.tenant_id = ${auth.tenantId} AND s.code = ${a.code} AND e.kind = ${q.kind}`.execute(db);
      for (const p of prior.rows) if (p.status === 'posted') warnings.push(`Đã hạch toán ${q.kind === 'increase' ? 'ghi tăng' : 'ghi giảm'} ở phiếu ${p.doc_no} ngày ${String(p.event_date).split('-').reverse().join('/')}`);
      return ok({ asset: { code: a.code, name: a.name, kind: a.kind, branchCode: a.branchCode, currentCost: a.currentCost, accumulated: a.accumulated, remaining: a.remaining, lastPeriod: a.lastPeriod }, lines, warnings });
    },
  });

  r.get('/api/v1/asset-events/:id/transfer-posting', {
    preHandler: requirePermission('documents:read'),
    schema: { tags, summary: 'Gợi ý hạch toán điều chuyển tài sản giữa hai đơn vị hạch toán', params: z.object({ id: z.string().regex(/^[1-9][0-9]*$/) }) },
    handler: async (req) => ok(await transferSuggestion(db, authOf(req).tenantId, req.params.id)),
  });
  mountActions(app, assetPlanWriteActions);
}

/** Định khoản điều chuyển (xem đầu tệp). Số luỹ kế lấy theo kế hoạch đến hết tháng trước tháng điều chuyển. */
async function transferSuggestion(trx: Db, tenantId: string, eventId: string) {
  const e = await trx.selectFrom('asset_events as e').innerJoin('assets as a', 'a.id', 'e.asset_id')
    .select(['e.id', 'e.kind', 'e.event_date', 'e.doc_no', 'e.payload', 'a.code'])
    .where('e.tenant_id', '=', tenantId).where('e.id', '=', eventId).executeTakeFirst();
  if (!e || e.kind !== 'transfer') throw Errors.notFound('lần điều chuyển tài sản');
  const pl = e.payload as { fromBranchId: string; fromBranchCode: string; toBranchId: string; toBranchCode: string; postings?: { branchCode: string; docNo: string; docKey: string }[] };
  const branches = await trx.selectFrom('branches').select(['id', 'code', 'name', 'accounting_unit_id']).where('tenant_id', '=', tenantId).where('id', 'in', [pl.fromBranchId, pl.toBranchId]).execute();
  const from = branches.find((x) => x.id === pl.fromBranchId);
  const to = branches.find((x) => x.id === pl.toBranchId);
  if (!from || !to) throw Errors.validation('Chi nhánh của lần điều chuyển không còn trong danh mục');
  const sameUnit = (from.accounting_unit_id ?? null) === (to.accounting_unit_id ?? null);
  const date = typeof e.event_date === 'string' ? e.event_date : (e.event_date as Date).toISOString().slice(0, 10);

  const a = (await trx.selectFrom('assets').select(['id', 'code', 'name', 'kind', 'asset_account', 'depreciation_account']).where('tenant_id', '=', tenantId).where('code', '=', e.code).executeTakeFirstOrThrow());
  const [plan] = await buildPlans(trx, tenantId, { code: a.code });
  const [card] = await assetService.list({ tenantId } as Parameters<typeof assetService.list>[0], { code: a.code });
  const warnings: string[] = [];
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — CCDC / chi phí trả trước: tháng điều chuyển vẫn phân bổ ở nơi cũ (BR-08c.1) → số dư chuyển sang đơn vị nhận
  //   tính đến hết tháng điều chuyển; TSCĐ giữ cách chia theo ngày (luỹ kế đến hết tháng trước) (đóng góp)
  const prev = a.kind === 'fixed_asset' ? periodLabel(fromIndex(monthIndex(periodOf(date)) - 1)) : periodLabel(periodOf(date));
  const before = plan?.months.filter((m) => m.period <= prev).at(-1);
  const accumulated = before ? before.accumulated : card?.openingAccumulated ?? 0;
  if (card && (!card.lastPeriod || card.lastPeriod < prev)) warnings.push(`Thẻ mới trích đến ${card.lastPeriod ? card.lastPeriod.split('-').reverse().join('/') : '(chưa tháng nào)'}: số luỹ kế dưới đây tính theo kế hoạch đến hết ${prev.split('-').reverse().join('/')}; nên tính khấu hao các tháng còn thiếu trước khi hạch toán`);
  const fa = a.kind === 'fixed_asset';
  const cost = card?.currentCost ?? 0;
  const value = fa ? cost : plan?.depreciable ?? card?.depreciableAmount ?? cost;
  const left = fromCents(toCents(value) - toCents(accumulated));
  const assetAcc = fa ? a.asset_account ?? '' : a.depreciation_account;
  const recv = await defaultAccount(trx, tenantId, 'internal_receivable', '13681');
  const pay = await defaultAccount(trx, tenantId, 'internal_payable', '33681');
  const fromPartner = `CN-${from.code}`;
  const toPartner = `CN-${to.code}`;
  type L = { debitAccount: string; creditAccount: string; amount: number; description: string; partnerCode?: string };
  const out: L[] = [];
  const into: L[] = [];
  if (fa && accumulated > 0) {
    out.push({ debitAccount: a.depreciation_account, creditAccount: assetAcc, amount: accumulated, description: 'Hao mòn luỹ kế của tài sản điều chuyển đi' });
    into.push({ debitAccount: assetAcc, creditAccount: a.depreciation_account, amount: accumulated, description: 'Hao mòn luỹ kế của tài sản nhận điều chuyển' });
  }
  if (left > 0) {
    out.push({ debitAccount: recv, creditAccount: assetAcc, amount: left, description: `Giá trị còn lại điều chuyển cho ${to.code}`, partnerCode: toPartner });
    into.push({ debitAccount: assetAcc, creditAccount: pay, amount: left, description: `Giá trị còn lại nhận từ ${from.code}`, partnerCode: fromPartner });
  }
  if (!assetAcc) warnings.push('Thẻ chưa khai tài khoản nguyên giá / chờ phân bổ');
  if (sameUnit) warnings.push('Hai chi nhánh cùng đơn vị hạch toán: không cần ghi sổ điều chuyển');
  // Đối tượng đại diện chi nhánh trên tài khoản nội bộ (giống phiếu chuyển kho, chuyển tiền).
  if (!sameUnit) {
    for (const x of [from, to]) await partnerRepository.upsert(trx, tenantId, { code: `CN-${x.code}`, name: x.name || `Chi nhánh ${x.code}` }, 'internal');
  }
  const posted: { branchCode: string; docNo: string }[] = [];
  for (const p of pl.postings ?? []) {
    const d = await trx.selectFrom('accounting_events').select('status').where('tenant_id', '=', tenantId).where('doc_key', '=', p.docKey).executeTakeFirst();
    if (d?.status === 'posted') posted.push({ branchCode: p.branchCode, docNo: p.docNo });
  }
  if (posted.length) warnings.push(`Đã hạch toán ở phiếu ${posted.map((p) => p.docNo).join(', ')}`);
  const label = fa ? 'tài sản' : a.kind === 'tool' ? 'công cụ dụng cụ' : 'chi phí chờ phân bổ';
  return {
    eventId: e.id, date, docNo: e.doc_no, sameUnit, posted, warnings, accumulated, remaining: left,
    asset: { code: a.code, name: a.name, kind: a.kind, cost },
    from: { code: from.code, name: from.name }, to: { code: to.code, name: to.name },
    parts: [
      { side: 'out' as const, branchCode: from.code, description: `Điều chuyển ${label} ${a.code} ${a.name} cho ${to.code}`, lines: out },
      { side: 'in' as const, branchCode: to.code, description: `Nhận điều chuyển ${label} ${a.code} ${a.name} từ ${from.code}`, lines: into },
    ],
  };
}

async function defaultAccount(trx: Db, tenantId: string, key: string, fallback: string): Promise<string> {
  const r = await trx.selectFrom('posting_defaults').select('account_code').where('tenant_id', '=', tenantId).where('key', '=', key).executeTakeFirst();
  return r?.account_code ?? fallback;
}

// [2026-11-03 08:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 5 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export const assetPlanWriteActions: AnyActionDef[] = [
  defineAction({
    id: 'core.asset.posting-create', title: 'Lập phiếu kế toán hạch toán ghi tăng / ghi giảm, thanh lý tài sản', tags,
    // [2026-11-10 09:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — S014-16 (SC-ACT-2, STD-ACT-9): lập phiếu qua voucherService.createIn = ghi sổ → khai 'ledger'
    permission: 'documents:write', effect: 'write', sideEffects: ['masterdata', 'documents', 'ledger'], idempotency: 'required',
    input: (postingBody).merge(z.object({ code: z.string() })), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/assets/:code/postings', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'asset', objectId: (i) => String(i.code) },
    handler: async (ctx, input) => {
      const { code: _code, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const b = reqBody;
      const res = await sameTx(trx, async (trx) => {
        const a = await trx.selectFrom('assets as a').innerJoin('branches as br', 'br.id', 'a.branch_id').select(['a.id', 'a.code', 'a.name', 'a.status', 'a.kind', 'br.code as branch_code'])
          .where('a.tenant_id', '=', auth.tenantId).where('a.code', '=', input.code).executeTakeFirst();
        if (!a) throw Errors.notFound(`tài sản ${input.code}`);
        const created = await voucherService.createIn(trx, auth, {
          docType: 'manual', branchCode: a.branch_code, docDate: b.docDate, description: b.description, counterparty: '', reference: `Tài sản ${a.code}`, sourceRef: nguonTaiSan(a.kind, a.code),
          partnerCode: b.partnerCode, lines: b.lines,
        } as Parameters<typeof voucherService.createIn>[2]);
        const total = b.lines.reduce((s, l) => s + l.amount + (l.taxAmount ?? 0), 0);
        await trx.insertInto('asset_events').values({
          tenant_id: auth.tenantId, asset_id: a.id, kind: b.kind, event_date: b.docDate, doc_no: created.docNo,
          payload: JSON.stringify({ docKey: created.docKey, eventId: created.id, total, salePrice: b.salePrice ?? null, disposalCost: b.disposalCost ?? null }),
          note: b.description, created_by: auth.actorName,
        }).execute();
        if (b.kind === 'decrease' && b.markDisposed && a.status !== 'disposed') {
          await trx.updateTable('assets').set({ status: 'disposed', disposed_date: b.docDate, updated_at: new Date() }).where('id', '=', a.id).execute();
        }
        await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `asset.${b.kind}`, objectType: 'asset', objectId: a.code, after: { docKey: created.docKey, total } });
        return { docNo: created.docNo, docKey: created.docKey, id: created.id };
      });
      return res;
    },
  }),
  defineAction({
    id: 'core.asset-event.transfer-posting', title: 'Lập hai phiếu kế toán hạch toán điều chuyển tài sản (bên giao, bên nhận)', tags,
    // [2026-11-10 09:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — S014-16 (SC-ACT-2, STD-ACT-9): hai phiếu qua voucherService.createIn = ghi sổ → khai 'ledger'
    permission: 'documents:write', effect: 'write', sideEffects: ['masterdata', 'documents', 'ledger'], idempotency: 'natural',
    input: (z.object({ docDate: day.optional() })).merge(z.object({ id: z.string().regex(/^[1-9][0-9]*$/) })), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/asset-events/:id/transfer-posting', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'asset_event', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const { id: _id, ...reqBody } = input;
      const trx = ctx.data.tx;
      const auth = ctx.legacyAuth;
      const b = reqBody;
      const res = await sameTx(trx, async (trx) => {
        await sql`SELECT 1 FROM asset_events WHERE tenant_id = ${auth.tenantId} AND id = ${input.id} FOR UPDATE`.execute(trx);
        const s = await transferSuggestion(trx, auth.tenantId, input.id);
        if (s.sameUnit) throw Errors.validation('Hai chi nhánh cùng đơn vị hạch toán: điều chuyển không cần ghi sổ');
        if (s.posted.length) throw Errors.conflict(`Lần điều chuyển này đã hạch toán ở phiếu ${s.posted.map((p) => p.docNo).join(', ')}`);
        if (!s.parts.some((p) => p.lines.length)) throw Errors.validation('Tài sản không còn giá trị để hạch toán điều chuyển');
        const docDate = b.docDate ?? s.date;
        const postings: { branchCode: string; docNo: string; docKey: string; id: string }[] = [];
        for (const p of s.parts) {
          if (!p.lines.length) continue;
          const created = await voucherService.createIn(trx, auth, {
            docType: 'manual', branchCode: p.branchCode, docDate, description: p.description, counterparty: '', reference: `Tài sản ${s.asset.code}`, sourceRef: nguonTaiSan(s.asset.kind, s.asset.code),
            lines: p.lines,
          } as Parameters<typeof voucherService.createIn>[2]);
          postings.push({ branchCode: p.branchCode, docNo: created.docNo, docKey: created.docKey, id: created.id });
        }
        await sql`UPDATE asset_events SET payload = payload || ${JSON.stringify({ postings })}::jsonb WHERE id = ${input.id}`.execute(trx);
        await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset.transfer.post', objectType: 'asset', objectId: s.asset.code, after: { eventId: input.id, postings } });
        return { postings };
      });
      return res;
    },
  }),
];
