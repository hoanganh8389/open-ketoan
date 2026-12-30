/**
 * GET /api/v1/m/pos/promo/quota?branch&keys=A,B&exclude= — lượt còn của chương trình có hạn mức ở cửa hàng (chỉ chương trình có hạn mức).
 * Máy bán hỏi trước khi thanh toán; module phieu-ban gọi (ctx.actions.call) lúc duyệt phiếu bán. `exclude`: bỏ lượt của chính đơn / phiếu.
 * NT-BH-088: `lines` (JSON dòng phiếu có chương trình: { key, sku, unit, qty, isGift, discount }) → `limits` = chương trình vượt hạn mức số
 * lượng (quy ĐVT nhỏ nhất theo bảng giá, đếm chung máy bán + phiếu bán; `exclude` bỏ phần của chính phiếu). Không gửi `lines` → `limits` rỗng.
 * NT-BH-151 (website shop local tự tính khuyến mại, chỉ đọc, cùng quyền catalog:read của vé thu ngân; không gửi hai tham số dưới thì kết quả như cũ):
 *  - `phone` → `customer`: lượt theo khách (hạn mức `@khach`) tra theo SĐT. Khách = như máy bán tra SĐT (customerCodesByPhone: mã = SĐT trước,
 *    rồi mã nhỏ nhất); `partners` = mọi mã khách mang SĐT đó; `used` đếm theo khách chính (đúng như máy chủ chặn lúc nhận đơn). `keys` rỗng = mọi
 *    chương trình có hạn mức theo khách.
 *  - `lots=1` (`lotSkus` lọc mã) → `lots`: lô còn tồn ở kho mặc định của chi nhánh, hạn dùng sớm trước — đúng kho và thứ tự Core dự phân lô cho
 *    chương trình lọc lô / HSD (policy-service withLots).
 */
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: action chương trình khuyến mại (đóng góp)
import { Errors, defineAction, sql, z } from '@bizcity/module-sdk';
import { quotaState } from '../promo.js';
import { resolveBranch } from '../read.js';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: GET /promo/limits — hạn mức số lượng còn lại cho máy bán (cùng tệp với lượt còn) (đóng góp)
import { posLimits } from '../promo-limits.js';
// [2026-12-04 03:41 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: phiếu bán BH10 hỏi hạn mức số lượng lúc duyệt — cùng action đọc lượt (quyền catalog:read như cũ) (đóng góp)
import { limitState } from '../promo-limits.js';
import { limitShorts } from '../domain/promo-limits.js';
import { usesOf } from '../domain/promo.js';
import { unitRatios } from '../promo-cost.js';
// [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-151: lượt theo khách tra theo SĐT + lô hàng cho website shop local (đóng góp)
import { customerQuotaState } from '../promo.js';
import { customerCodesByPhone } from '../customers.js';

type Tx = Parameters<typeof quotaState>[0];
const itemOut = z.object({ key: z.string(), quota: z.number(), used: z.number(), left: z.number() });
/**
 * NT-BH-151: lô còn tồn (> 0) ở kho Core dùng khi dự phân lô cho khuyến mại (policy-service withLots): kho mặc định của chi nhánh
 * (không có → '' = dòng chưa ghi kho). Thứ tự hạn dùng sớm trước, không hạn sau cùng, cùng hạn theo số lô (khung nhìn không có ngày nhập lô).
 */
export async function promoLots(tx: Tx, branch: string, skus: readonly string[]) {
  const wh = (await sql<{ code: string }>`SELECT code FROM bizcity_read.warehouses WHERE branch_code = ${branch} AND is_default ORDER BY code LIMIT 1`.execute(tx)).rows[0]?.code ?? '';
  const rows = (await sql<{ sku: string; item_id: string | null; lot_no: string; exp_date: string | null; qty: string }>`
    SELECT sku, item_id, lot_no, exp_date::text AS exp_date, sum(qty)::text AS qty FROM bizcity_read.lot_on_hand
     WHERE branch_code = ${branch} AND warehouse_code = ${wh} ${skus.length ? sql`AND sku IN (${sql.join([...skus])})` : sql``}
     GROUP BY sku, item_id, lot_no, exp_date HAVING sum(qty) > 0
     ORDER BY sku, exp_date NULLS LAST, lot_no LIMIT 20000`.execute(tx)).rows;
  return { warehouseCode: wh, items: rows.map((r) => ({ sku: r.sku, itemId: r.item_id, lotNo: r.lot_no, expDate: r.exp_date, qty: Number(r.qty) })) };
}

/** Dòng phiếu bán gửi kèm để kiểm hạn mức số lượng (NT-BH-088). */
const limitLine = z.object({
  key: z.string().trim().min(1).max(64), sku: z.string().trim().min(1).max(64), unit: z.string().trim().max(40).default(''),
  qty: z.number().min(0), isGift: z.boolean().optional(), discount: z.number().min(0).optional(),
});
const parseLines = (s: string | undefined) => {
  if (!s) return [];
  let raw: unknown;
  try { raw = JSON.parse(s); } catch { throw Errors.validation('Ô lines phải là JSON mảng dòng { key, sku, unit, qty, isGift, discount }', { field: 'lines' }); }
  const r = z.array(limitLine).max(500).safeParse(raw);
  if (!r.success) throw Errors.validation('Ô lines sai khuôn { key, sku, unit, qty, isGift, discount }', { field: 'lines' });
  return r.data;
};

export default defineAction({
  id: 'pos.promo.quota', title: 'Lượt còn của chương trình khuyến mại ở cửa hàng', tags: ['Chương trình khuyến mại'],
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    branch: z.string().trim().max(32).optional(), keys: z.string().trim().max(4000).default(''), exclude: z.string().trim().max(64).optional(),
    // [2026-12-17 Nguyễn Văn Thủy] DIEUCHINH — loại thêm lượt của phiếu trước trong chuỗi điều chỉnh (phiếu đó vừa đảo, sự kiện trả lượt chưa tới) (đóng góp)
    excludePrior: z.string().trim().max(64).optional(),
    lines: z.string().max(100_000).optional(),
    // NT-BH-151: tham số tuỳ chọn cho website shop local.
    phone: z.string().trim().max(32).optional(),
    lots: z.enum(['0', '1', 'true', 'false']).optional(),
    lotSkus: z.string().trim().max(40_000).optional(),
  }),
  output: z.object({
    branch: z.string(), items: z.array(itemOut),
    limits: z.array(z.object({ policyKey: z.string(), kind: z.enum(['gift', 'discountQty']), remaining: z.number(), need: z.number() })),
    customer: z.object({ phone: z.string(), code: z.string().nullable(), partners: z.array(z.string()), items: z.array(itemOut) }).optional(),
    lots: z.object({
      warehouseCode: z.string(),
      items: z.array(z.object({ sku: z.string(), itemId: z.string().nullable(), lotNo: z.string(), expDate: z.string().nullable(), qty: z.number() })),
    }).optional(),
  }),
  expose: { http: { method: 'GET', path: '/promo/quota' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const b = await resolveBranch(tx, i.branch || undefined);
    const keys = i.keys.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 100);
    const excl = [i.exclude, i.excludePrior].filter((x): x is string => Boolean(x));
    const items = await quotaState(tx, b.code, keys, excl);
    // NT-BH-151: lượt theo khách (SĐT) và lô hàng — chỉ khi hỏi.
    const extra: { customer?: { phone: string; code: string | null; partners: string[]; items: z.infer<typeof itemOut>[] }; lots?: Awaited<ReturnType<typeof promoLots>> } = {};
    if (i.phone !== undefined) {
      const digits = i.phone.replace(/\D/g, '');
      if (digits.length < 9) throw Errors.validation('SĐT khách phải đủ ít nhất 9 chữ số', { field: 'phone' });
      const partners = await customerCodesByPhone(tx, digits);
      const code = partners[0] ?? null;
      extra.customer = { phone: digits, code, partners, items: await customerQuotaState(tx, code, keys, excl) };
    }
    if (i.lots === '1' || i.lots === 'true') {
      const skus = (i.lotSkus ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2000);
      extra.lots = await promoLots(tx, b.code, skus);
    }
    // NT-BH-088: hạn mức số lượng — SL dòng × tỉ lệ ĐVT (bảng giá) theo chương trình của dòng.
    const lines = parseLines(i.lines);
    if (!lines.length) return { branch: b.code, items, limits: [], ...extra };
    const ratioOf = await unitRatios(tx, [...new Set(lines.map((l) => l.sku))]);
    const uses = usesOf(lines.map((l) => ({ policyRef: { key: l.key }, isGift: l.isGift, qty: l.qty, discount: l.discount, ratio: ratioOf(l.sku, l.unit) })));
    const need = new Map(uses.map((u) => [u.key, { gift: u.giftBaseQty, discountQty: u.discountQty }]));
    const shorts = limitShorts(await limitState(tx, b.code, [...need.keys()], excl), need);
    return { branch: b.code, items, limits: shorts.map(({ policyKey, kind, remaining, need: n }) => ({ policyKey, kind, remaining, need: n })), ...extra };
  }),
});

/**
 * GET /api/v1/m/pos/promo/limits?branch=CODE — máy bán hỏi hạn mức số lượng còn lại (NT-BH-088): chỉ chương trình có hạn mức số lượng;
 * `remaining` = min(tổng còn, cửa hàng còn), không âm; null = không giới hạn. Máy bán tặng / giảm tới phần còn lại (D6). Không có ngân sách
 * (giá vốn) — máy bán không nhận số ngân sách.
 */
export const promoLimits = defineAction({
  id: 'pos.promo.limits', title: 'Hạn mức số lượng còn lại của chương trình khuyến mại ở cửa hàng', tags: ['Chương trình khuyến mại'],
  permission: 'pos:sell', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().max(32).optional() }),
  output: z.object({
    items: z.array(z.object({
      policyKey: z.string(), gift: z.object({ remaining: z.number().nullable() }), discountQty: z.object({ remaining: z.number().nullable() }),
    })),
  }),
  expose: { http: { method: 'GET', path: '/promo/limits' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const b = await resolveBranch(tx, i.branch || undefined);
    return { items: await posLimits(tx, b.code) };
  }),
});
