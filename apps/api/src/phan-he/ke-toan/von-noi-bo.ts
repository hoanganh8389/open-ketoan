// @bizcity-layer D modules/ke-toan
// [2026-12-24 05:40 PM Nguyễn Văn Thủy] LOAI-TRU — gắn route Bảng loại trừ nội bộ (loai-tru-noi-bo.ts) vào đây, không sửa index.ts của phân hệ (đóng góp)
// [2026-12-24 05:20 AM Nguyễn Văn Thủy] L3-01 BL-10 — bù trừ công nợ nội bộ có biên bản (M10 vùng 3); bảng vốn, giá vốn, chi phí, nghĩa vụ nội bộ (M11 vùng 1, 3) (đóng góp)
/**
 * Công nợ, vốn, chi phí nội bộ (lane 3: L3-01, BL-10; nghiệp vụ M10, M11 ở van-hanh-chuoi.md).
 *
 *   POST /api/v1/ke-toan/cong-no-noi-bo/bu-tru   Bù trừ hai chiều công nợ nội bộ giữa hai chi nhánh (FR52).
 *     - Không tự cấn trừ: chỉ lập khi người có quyền bấm và ghi SỐ BIÊN BẢN bù trừ hai bên đã ký; thiếu biên bản → từ chối.
 *     - Số bù trừ không vượt phần còn mở của từng chiều ở sổ của CẢ HAI bên tại ngày bù trừ.
 *     - Mỗi bên một phiếu kế toán (mục đích "Cấn trừ công nợ"): Nợ phải trả nội bộ / Có phải thu nội bộ, đối tượng là bên kia,
 *       chứng từ kèm theo = số biên bản. Hàm đối soát 0260 đọc hai dòng cùng một chứng từ là "đã bù trừ" (offset_amount).
 *     - Trả nợ một chiều bằng tiền: phiếu chuyển tiền mục đích Trả nợ nội bộ (S048-20, cash.rule.ts), không qua đây.
 *
 *   GET  /api/v1/ke-toan/von-noi-bo?from=&to=     Bốn bản chất, bốn cột (FR53, FR55): vốn cấp, giá vốn hàng chuyển, chi phí kỳ,
 *     nghĩa vụ thanh toán. Cấp vốn và chuyển hàng không vào chi phí; trả nợ chỉ ở cột nghĩa vụ; chi phí phân bổ nội bộ (ACC11)
 *     bị loại khi cộng toàn chuỗi để chi phí bên ngoài không cộng hai lần. Chỉ đọc sổ, không ghi gì.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, mountActions, sameTx, type AnyActionDef } from '@bizcity/platform/core/actions';
import { fromCents, toCents, voucherInputSchema } from '@ketoan/contracts';
import { db, toNumber, type Db } from '../../db/client.js';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { perm } from '../../modules/access/permissions.js';
import { voucherService } from '../../kernel/public.js';
import { boundaryAt, internalPairs } from './reports/internal-pairs.js';
import { DOC_TYPE as COST_ALLOCATION } from './phan-bo-chi-phi.js';
import { loaiTruRoutes } from './loai-tru-noi-bo.js';
// [2026-12-24 09:45 PM Nguyễn Văn Thủy] HOP-NHAT — đăng ký route Lần hợp nhất (đóng góp)
import { hopNhatRoutes } from './hop-nhat.js';

const tags = ['Kế toán: Công nợ, vốn, chi phí nội bộ'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');

/** Tài khoản phải thu / phải trả nội bộ đang khai ở Quy tắc hạch toán. */
async function taiKhoanNoiBo(trx: Db, tenantId: string): Promise<{ ir: string; ip: string }> {
  const rows = (await sql<{ key: string; a: string }>`SELECT key, account_code AS a FROM posting_defaults
    WHERE tenant_id = ${tenantId} AND key IN ('internal_receivable', 'internal_payable') AND account_code <> ''`.execute(trx)).rows;
  const m = new Map(rows.map((r) => [r.key, r.a]));
  if (!m.get('internal_receivable') || !m.get('internal_payable')) throw Errors.validation('Chưa khai tài khoản phải thu / phải trả nội bộ ở Quy tắc hạch toán (ACC41)');
  return { ir: m.get('internal_receivable')!, ip: m.get('internal_payable')! };
}

/* ------------------------------------------------------------------ bù trừ (L3-01) */

const buTruInput = z.object({
  branchCode: z.string().trim().min(1).max(32).describe('Chi nhánh thứ nhất'),
  counterBranchCode: z.string().trim().min(1).max(32).describe('Chi nhánh bên kia'),
  amount: z.number().finite().positive().describe('Số bù trừ (mỗi chiều giảm đúng số này)'),
  docDate: day,
  /** Bắt buộc ở nghiệp vụ; để trống schema cho câu lỗi tiếng Việt rõ nghĩa. */
  minutesNo: z.string().max(64).optional().describe('Số biên bản bù trừ hai bên đã ký (bắt buộc)'),
  note: z.string().trim().max(500).default(''),
});
type BuTruInput = z.infer<typeof buTruInput>;

/** Phần còn mở tại `day` ở sổ chi nhánh `branchId` với đối tượng nội bộ `partner`: còn phải thu, còn phải trả. */
async function conMo(trx: Db, tenantId: string, branchId: string, partner: string, tk: { ir: string; ip: string }, day: string) {
  const r = (await sql<{ thu: string; tra: string }>`
    SELECT COALESCE(SUM(l.debit - l.credit) FILTER (WHERE l.account_code LIKE ${`${tk.ir}%`}), 0)::text AS thu,
           COALESCE(SUM(l.credit - l.debit) FILTER (WHERE l.account_code LIKE ${`${tk.ip}%`}), 0)::text AS tra
      FROM bizcity_read.ledger_lines l JOIN partners p ON p.id = l.partner_id
     WHERE l.tenant_id = ${tenantId} AND l.branch_id = ${branchId} AND p.code = ${partner} AND l.posting_date <= ${day}::date`.execute(trx)).rows[0];
  return { thu: toNumber(r?.thu ?? '0'), tra: toNumber(r?.tra ?? '0') };
}

export async function buTru(trx: Db, auth: AuthContext, input: BuTruInput) {
  const bienBan = (input.minutesNo ?? '').trim();
  if (!bienBan) throw Errors.validation('Bù trừ công nợ nội bộ phải có số biên bản bù trừ hai bên đã ký — phần mềm không tự cấn trừ');
  const a = input.branchCode.toUpperCase(), b = input.counterBranchCode.toUpperCase();
  if (a === b) throw Errors.validation('Bù trừ cần hai chi nhánh khác nhau');
  const br = (await sql<{ id: string; code: string }>`SELECT id::text, code FROM branches WHERE tenant_id = ${auth.tenantId} AND upper(code) IN (${a}, ${b})`.execute(trx)).rows;
  const A = br.find((x) => x.code.toUpperCase() === a), B = br.find((x) => x.code.toUpperCase() === b);
  if (!A || !B) throw Errors.validation(`Không có chi nhánh ${!A ? input.branchCode : input.counterBranchCode}`);
  const tk = await taiKhoanNoiBo(trx, auth.tenantId);
  const [sa, sb] = [await conMo(trx, auth.tenantId, A.id, `CN-${B.code}`, tk, input.docDate), await conMo(trx, auth.tenantId, B.id, `CN-${A.code}`, tk, input.docDate)];
  const toiDa = Math.min(sa.thu, sa.tra, sb.thu, sb.tra);
  if (toCents(input.amount) > toCents(Math.max(toiDa, 0))) {
    throw Errors.validation(`Số bù trừ ${input.amount} vượt phần còn mở nhỏ nhất của hai chiều (${fromCents(toCents(Math.max(toiDa, 0)))}): ${A.code} còn thu ${sa.thu}, còn trả ${sa.tra}; ${B.code} còn thu ${sb.thu}, còn trả ${sb.tra}`);
  }
  const vouchers: { branchCode: string; id: string; docNo: string }[] = [];
  for (const [mine, other] of [[A, B], [B, A]] as const) {
    const v = voucherInputSchema.parse({
      docType: 'manual', branchCode: mine.code, docDate: input.docDate, purpose: 'offset', reference: bienBan, partnerCode: `CN-${other.code}`,
      description: `Bù trừ công nợ nội bộ với ${other.code} theo biên bản ${bienBan}${input.note ? ` — ${input.note}` : ''}`,
      lines: [{ debitAccount: tk.ip, creditAccount: tk.ir, amount: input.amount, debitPartnerCode: `CN-${other.code}`, creditPartnerCode: `CN-${other.code}` }],
    });
    const r = await voucherService.createIn(trx, auth, v) as { id: string; docNo: string };
    vouchers.push({ branchCode: mine.code, id: String(r.id), docNo: r.docNo });
  }
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'internal_debt.offset', objectType: 'internal_offset', objectId: bienBan,
    after: { branches: [A.code, B.code], amount: input.amount, docDate: input.docDate, vouchers: vouchers.map((x) => x.docNo) } });
  return { minutesNo: bienBan, amount: input.amount, vouchers };
}

/* ------------------------------------------------------------------ bốn cột (BL-10) */

export interface BonCot {
  from: string; to: string; basis: 'cost_group' | 'mapping';
  /** Vốn cấp: phiếu chuyển tiền giữa hai đơn vị, mục đích cấp vốn (không gửi = cấp vốn). Không phải chi phí. */
  capital: number;
  /** Giá vốn hàng chuyển nội bộ (phiếu chuyển kho, giá vốn tháng) khác đơn vị. Không phải chi phí. */
  goods: number;
  /** Chi phí kỳ 641 / 642: các đơn vị ghi (Nợ), loại phần phân bổ nội bộ (ACC11), còn lại là chi phí bên ngoài toàn chuỗi. */
  expense: { recorded: number; eliminated: number; external: number };
  /** Nghĩa vụ thanh toán nội bộ: đã trả bằng tiền / chứng từ khác, đã bù trừ có biên bản (trong kỳ); còn mở tại ngày `to`. */
  obligation: { settled: number; offset: number; open: number };
  docs: { column: 'capital' | 'goods' | 'expense' | 'obligation'; docNo: string; docType: string; branchCode: string; amount: number }[];
}

export async function bonCot(trx: Db, tenantId: string, from: string, to: string): Promise<BonCot> {
  if (from > to) throw Errors.validation('Từ ngày phải trước đến ngày');
  const basis = await boundaryAt(tenantId, to);
  // Dòng nội bộ khác đơn vị (hàm 0260): phía phải thu nature = open là số phát sinh, phía phải trả nature = settle là số trả.
  // Mỗi khoản đếm MỘT phía (bên có quyền thu khi phát sinh, bên trả khi trả) để không cộng đôi.
  const noiBo = (await sql<{ event_id: string; entry_id: string; side: string; nature: string; amount: string; doc_type: string; doc_no: string; purpose: string | null; branch: string; off: boolean }>`
    WITH x AS (SELECT * FROM bizcity_internal_lines(${tenantId}::bigint, ${to}::date, ${basis}) l
                WHERE l.posting_date >= ${from}::date AND l.unit_code IS DISTINCT FROM l.counter_unit_code),
         offs AS (SELECT entry_id FROM x WHERE nature = 'settle' GROUP BY entry_id HAVING count(DISTINCT side) = 2)
    SELECT x.event_id::text, x.entry_id::text, x.side, x.nature, x.amount::text, e.doc_type, COALESCE(ev.doc_no, '') AS doc_no,
           ev.payload ->> 'internalPurpose' AS purpose, x.branch_code AS branch, (x.entry_id IN (SELECT entry_id FROM offs)) AS off
      FROM x JOIN bizcity_read.ledger_entries e ON e.id = x.entry_id LEFT JOIN accounting_events ev ON ev.id = x.event_id
     WHERE e.status = 'posted' AND NOT e.is_reversal`.execute(trx)).rows;
  const out: BonCot = { from, to, basis, capital: 0, goods: 0, expense: { recorded: 0, eliminated: 0, external: 0 }, obligation: { settled: 0, offset: 0, open: 0 }, docs: [] };
  const c = { capital: 0, goods: 0, settled: 0, offset: 0 };
  for (const r of noiBo) {
    const amt = toCents(toNumber(r.amount));
    let col: BonCot['docs'][number]['column'] | null = null;
    if (r.side === 'receivable' && r.nature === 'open') {
      if (r.doc_type === 'cash_transfer' && r.purpose !== 'settlement') { c.capital += amt; col = 'capital'; }
      else if (r.doc_type === 'transfer' || r.doc_type === 'cogs') { c.goods += amt; col = 'goods'; }
    } else if (r.side === 'payable' && r.nature === 'settle') {
      if (r.off) { c.offset += amt; col = 'obligation'; } else { c.settled += amt; col = 'obligation'; }
    }
    if (col) out.docs.push({ column: col, docNo: r.doc_no, docType: r.doc_type, branchCode: r.branch, amount: fromCents(amt) });
  }
  // Bù trừ: mỗi bên một phiếu, cùng số → số bù trừ của cặp = một nửa tổng hai phía.
  Object.assign(out, { capital: fromCents(c.capital), goods: fromCents(c.goods) });
  out.obligation.settled = fromCents(c.settled);
  out.obligation.offset = fromCents(Math.round(c.offset / 2));

  const cp = (await sql<{ ghi: string; loai: string }>`
    SELECT COALESCE(SUM(l.debit), 0)::text AS ghi,
           COALESCE(SUM(l.credit) FILTER (WHERE e.doc_type = ${COST_ALLOCATION}), 0)::text AS loai
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
     WHERE l.tenant_id = ${tenantId} AND l.posting_date BETWEEN ${from}::date AND ${to}::date
       AND (l.account_code LIKE '641%' OR l.account_code LIKE '642%') AND e.status = 'posted' AND NOT e.is_reversal`.execute(trx)).rows[0];
  const ghi = toCents(toNumber(cp?.ghi ?? '0')), loai = toCents(toNumber(cp?.loai ?? '0'));
  out.expense = { recorded: fromCents(ghi), eliminated: fromCents(loai), external: fromCents(ghi - loai) };

  const cap = await internalPairs(tenantId, to);
  out.obligation.open = fromCents(cap.rows.reduce((s, x) => s + toCents(x.receivable) + toCents(x.payable), 0));
  return out;
}

/* ------------------------------------------------------------------ route */

const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);
export const vonNoiBoActions: AnyActionDef[] = [
  defineAction({
    id: 'ke-toan.cong-no-noi-bo.bu-tru', title: 'Bù trừ công nợ nội bộ hai chiều theo biên bản (mỗi bên một phiếu kế toán)', tags,
    get permission() { return perm('ke-toan:internal-offset-create'); }, effect: 'write', sideEffects: ['ledger'], idempotency: 'natural',
    input: buTruInput, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/cong-no-noi-bo/bu-tru' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'internal_offset', objectId: (i) => String((i as { minutesNo?: string }).minutesNo ?? '') },
    handler: (ctx, input) => sameTx(ctx.data.tx, (trx) => buTru(trx, ctx.legacyAuth, input as BuTruInput)),
  }) as AnyActionDef,
];

export async function vonNoiBoRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  r.get('/api/v1/ke-toan/von-noi-bo', {
    preHandler: requirePermission(perm('ke-toan:internal-capital-read')),
    schema: { tags, summary: 'Vốn cấp, giá vốn hàng chuyển, chi phí kỳ, nghĩa vụ nội bộ: bốn cột, không cộng chi phí hai lần', querystring: z.object({ from: day, to: day }) },
    handler: async (req) => ok(await bonCot(db, authOf(req).tenantId, req.query.from, req.query.to)),
  });
  mountActions(app, vonNoiBoActions);
  await loaiTruRoutes(app);
  await hopNhatRoutes(app);
}
