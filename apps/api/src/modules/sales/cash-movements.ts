// @bizcity-layer D modules/ban-hang
// [2026-11-28 Võ Hoàng] NGHIEM-THU — NT-BH-052: tiền vào / ra quỹ, ngân hàng từ chứng từ không phải phiếu thu chi (bán, trả hàng, thu tiền khách…) — đọc từ sổ cái để hiện ở ACC51 / ACC54 (đóng góp)
/**
 * TIỀN TỪ CHỨNG TỪ KHÁC (chỉ đọc).
 *   GET /api/v1/cash-movements?kind=cash|bank&from=&to=&branchCodes=&search=     quy.cash-movement.list
 *
 * Đơn bán ở máy POS, phiếu bán BH10, phiếu trả BH11 / máy POS, thu tiền khách, chi trả NCC… ghi tiền thẳng trong bút toán của
 * chính chứng từ đó (dòng "Thu tiền" theo hình thức thanh toán: Nợ 111x / 112x — Có 131…), KHÔNG lập phiếu thu / báo có riêng.
 * Màn ACC51 / ACC54 trước chỉ liệt kê chứng từ loại phiếu thu / chi / báo có / báo nợ nên số tiền đó không hiện.
 * Action này đọc sổ cái (ledger_lines của bút toán có event_id) theo tài khoản tiền (111% = tiền mặt, 112% = tiền gửi) của các
 * chứng từ KHÁC bốn loại phiếu tiền, gom theo chứng từ, lấy số RÒNG (Nợ − Có): dương = Thu, âm = Chi. Bút toán đảo (huỷ / sửa) cộng vào cùng
 * chứng từ nên chứng từ đã huỷ ra 0 và bị bỏ; sửa phiếu chỉ còn số của bản đang trong sổ. Không ghi gì, không đổi cách định khoản — chỉ để kế toán thấy đủ tiền vào / ra (không đếm trùng
 * vì bốn loại phiếu tiền vẫn liệt kê riêng ở danh sách chính).
 *
 * [2026-11-30 04:20 PM khanhtd] NGHIEM-THU — NT-QUY-002: đọc theo DÒNG SỔ như Sổ quỹ ACC55 / Tiền gửi ACC56 (đóng góp)
 *   - gom theo chứng từ × chi nhánh × tài khoản tiền của dòng sổ: phiếu chuyển tiền quỹ A → quỹ B không còn ra 0 rồi biến mất;
 *   - lọc theo ngày ghi sổ và chi nhánh của dòng sổ (không theo ngày / chi nhánh của chứng từ);
 *   - direction = in | out cho bốn màn /nghiep-vu/phieu-* (phiếu thu / báo có: tiền vào; phiếu chi / báo nợ: tiền ra);
 *   - bốn loại phiếu tiền chỉ lấy khi KHÔNG ở trạng thái pending / posted mà còn số trong sổ (danh sách chính không liệt kê).
 */
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { z } from 'zod';
import { toNumber } from '../../db/client.js';
import { defineAction, mountActions, type AnyActionDef } from '../../core/actions.js';
import { Errors } from '../../core/errors.js';
// [2026-11-28 Võ Hoàng] NGHIEM-THU — NT-BH-054: sổ quỹ két cửa hàng gắn cùng nhóm route (đóng góp)
import { cashFundActions } from './cash-fund.js';

const tags = ['Bán hàng'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Bốn loại phiếu tiền đã có ở danh sách chính ACC51 / ACC54 — không lấy lại. */
const CASH_DOC_TYPES = ['receipt', 'payment', 'bank_receipt', 'bank_payment'];

const rowSchema = z.object({
  key: z.string().describe('Khoá dòng: chứng từ × chi nhánh × tài khoản tiền (một chứng từ có thể ra nhiều dòng)'),
  id: z.string().describe('id chứng từ (accounting_events.id) — mở chứng từ gốc'), docType: z.string(), docNo: z.string(),
  docDate: z.string().describe('Ngày chứng từ'), postingDate: z.string().describe('Ngày ghi sổ của dòng tiền (muộn nhất trong kỳ) — như ACC55 / ACC56'),
  branchCode: z.string().describe('Chi nhánh của dòng sổ'), branchName: z.string(),
  partnerCode: z.string().nullable(), partnerName: z.string().nullable(), description: z.string().nullable(), sourceSystem: z.string().nullable(),
  status: z.string().describe('Trạng thái chứng từ; error = định khoản lại lỗi, sổ đang giữ bản cũ'),
  accounts: z.string().describe('Tài khoản tiền của dòng'), thu: z.number(), chi: z.number(),
});

export const cashMovementActions: AnyActionDef[] = [
  defineAction({
    id: 'ban-hang.cash-movement.list', title: 'Tiền vào / ra quỹ, ngân hàng từ chứng từ khác (bán, trả hàng, thu tiền khách…)', tags,
    // [2026-12-29 10:56 PM Nguyễn Văn Thủy] VFER-G3B — gác bằng quyền của màn dùng danh sách này (Thu, chi tiền / Thu, chi tiền gửi), không bằng documents:read
    //   chung (kế toán quỹ, giám đốc chi nhánh không có → màn ACC50 / ACC57 báo thiếu quyền); kind=bank đòi thêm quyền Thu, chi tiền gửi (đóng góp)
    permission: 'quy:cash-transaction-read', effect: 'read', idempotency: 'none',
    input: z.object({
      kind: z.enum(['cash', 'bank']).describe('cash = tài khoản 111*, bank = tài khoản 112*'),
      from: day, to: day,
      branchCodes: z.string().optional().describe('Mã chi nhánh, cách nhau dấu phẩy; trống = mọi chi nhánh; "-" = không chi nhánh nào'),
      search: z.string().optional(),
      direction: z.enum(['all', 'in', 'out']).default('all').describe('in = chỉ tiền vào (phiếu thu / báo có), out = chỉ tiền ra (phiếu chi / báo nợ)'),
    }),
    output: z.array(rowSchema),
    expose: { http: { method: 'GET', path: '/api/v1/cash-movements' }, mcp: true, ai: 'read' },
    handler: async (ctx, i) => {
      if (i.kind === 'bank' && !ctx.can('quy:bank-transaction-read')) throw Errors.forbidden('Bạn thiếu quyền quy:bank-transaction-read (Thu, chi tiền gửi)');
      const prefix = i.kind === 'cash' ? '111%' : '112%';
      // [2026-12-23 09:20 PM Nguyễn Văn Thủy] LOI-HDSD-#17 — chỉ bỏ hai loại phiếu tiền CỦA CHÍNH màn (tiền mặt: phiếu thu/chi; tiền gửi: báo có/UNC);
      // phiếu chi nộp tiền mặt vào ngân hàng (Nợ 112 / Có 111) là phiếu tiền mặt nên phải hiện ở màn tiền gửi, và ngược lại (đóng góp)
      const ownTypes = CASH_DOC_TYPES.filter((t) => (i.kind === 'cash') === !t.startsWith('bank_'));
      const codes = i.branchCodes ? i.branchCodes.split(',').map((x) => x.trim()).filter((x) => x && x !== '-') : null;
      if (codes && !codes.length) return [];
      const s = i.search?.trim();
      const net = sql`sum(l.debit - l.credit)`;
      const rows = await sql<{
        id: string; doc_type: string; doc_no: string; doc_date: string; posting_date: string; branch_code: string; branch_name: string;
        partner_code: string | null; partner_name: string | null; description: string | null; source_system: string | null; status: string;
        account_code: string; thu: string; chi: string;
      }>`
        SELECT d.id, d.doc_type, d.doc_no, to_char(d.doc_date, 'YYYY-MM-DD') AS doc_date, to_char(max(l.posting_date), 'YYYY-MM-DD') AS posting_date,
               b.code AS branch_code, b.name AS branch_name, p.code AS partner_code, p.name AS partner_name,
               d.payload->>'description' AS description, d.source_system, d.status, l.account_code,
               GREATEST(${net}, 0) AS thu, GREATEST(-${net}, 0) AS chi
          FROM bizcity_read.ledger_lines l
          JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
          JOIN accounting_events d ON d.id = e.event_id
          JOIN branches b ON b.id = l.branch_id
          LEFT JOIN partners p ON p.id = d.partner_id
         WHERE l.tenant_id = ${ctx.tenant.id}
           AND l.account_code LIKE ${prefix}
           AND (d.doc_type <> ALL(${ownTypes}::text[]) OR d.status NOT IN ('pending', 'posted'))
           AND l.posting_date BETWEEN ${i.from}::date AND ${i.to}::date
           ${codes ? sql`AND b.code = ANY(${codes}::text[])` : sql``}
           ${s ? sql`AND (d.doc_no ILIKE ${'%' + s + '%'} OR p.name ILIKE ${'%' + s + '%'} OR p.code = ${s})` : sql``}
         GROUP BY d.id, d.doc_type, d.doc_no, d.doc_date, b.code, b.name, p.code, p.name, d.payload->>'description', d.source_system, d.status, l.account_code
        HAVING ${i.direction === 'in' ? sql`${net} > 0` : i.direction === 'out' ? sql`${net} < 0` : sql`${net} <> 0`}
         ORDER BY max(l.posting_date) DESC, d.doc_no DESC, b.code, l.account_code
         LIMIT 5000`.execute(ctx.data.tx);
      return rows.rows.map((r) => ({
        key: `${r.id}:${r.branch_code}:${r.account_code}`,
        id: r.id, docType: r.doc_type, docNo: r.doc_no, docDate: r.doc_date, postingDate: r.posting_date, branchCode: r.branch_code, branchName: r.branch_name,
        partnerCode: r.partner_code, partnerName: r.partner_name, description: r.description, sourceSystem: r.source_system, status: r.status,
        accounts: r.account_code, thu: toNumber(r.thu), chi: toNumber(r.chi),
      }));
    },
  }),
];

/** Gắn từ salesReportRoutes (phân hệ Bán hàng) — không sửa tệp phân hệ Quỹ. */
export async function cashMovementRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, [...cashMovementActions, ...cashFundActions]);
}
