/**
 * GET /api/v1/m/pos/promo/gift-check?date&branch&channel&orderType&lines= — kiểm tặng thừa / dòng giá 0 của một phiếu bán (phiếu NT-BH-100 D2, D3).
 * `lines` = JSON dòng phiếu { lineKey, sku, unit, qty, price, isGift, key } (đơn giá theo ĐVT của dòng, gồm thuế, trước giảm). Máy chủ quy về
 * đơn vị nhỏ nhất theo bảng giá, hỏi Core tính lại quà (đúng bản chương trình `versions` = "KEY@bản,…" nếu có) rồi so. Chỉ đọc, không chặn:
 * form BH10 hiện cảnh báo, module phieu-ban gửi kết quả kèm sự kiện duyệt để BH18 Tổng quan có cảnh báo. `giftOver: null` = Core không kết luận.
 */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D2, D3): kiểm tặng thừa / dòng giá 0 cho phiếu bán BH10 — chỉ cảnh báo (đóng góp)
import { Errors, defineAction, z } from '@bizcity/module-sdk';
import { checkGifts } from '../gift-check.js';
import { catalogFor, resolveBranch, todayVn } from '../read.js';
import { unitRatios } from '../promo-cost.js';
import { zeroPriceMessage, giftOverMessage, type CheckLine } from '../domain/gift-check.js';

const line = z.object({
  lineKey: z.string().trim().min(1).max(64), sku: z.string().trim().min(1).max(64), unit: z.string().trim().max(40).default(''),
  qty: z.number().min(0), price: z.number().min(0).default(0), isGift: z.boolean().optional(), key: z.string().trim().max(64).optional(),
});
const parseLines = (s: string) => {
  let raw: unknown;
  try { raw = JSON.parse(s); } catch { throw Errors.validation('Ô lines phải là JSON mảng dòng { lineKey, sku, unit, qty, price, isGift, key }', { field: 'lines' }); }
  const r = z.array(line).max(500).safeParse(raw);
  if (!r.success) throw Errors.validation('Ô lines sai khuôn { lineKey, sku, unit, qty, price, isGift, key }', { field: 'lines' });
  return r.data;
};
const parseVersions = (s: string | undefined) => new Map((s ?? '').split(',').map((x) => x.trim().split('@')).filter((p) => p.length === 2 && p[0] && Number(p[1]) > 0).map((p) => [p[0]!, Number(p[1])]));
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

export default defineAction({
  id: 'pos.promo.gift-check', title: 'Kiểm tặng thừa / dòng giá 0 của phiếu bán', tags: ['Chương trình khuyến mại'],
  permission: 'catalog:read', effect: 'read', idempotency: 'none',
  errors: ['VALIDATION_ERROR'],
  input: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD').optional(), branch: z.string().trim().max(32).optional(), channel: z.string().trim().max(32).optional(),
    orderType: z.enum(['retail', 'wholesale', 'so']).optional(), versions: z.string().trim().max(4000).optional(), lines: z.string().max(100_000).optional(),
  }),
  output: z.object({
    giftOver: z.array(z.object({ key: z.string(), sku: z.string(), sent: z.number(), entitled: z.number(), why: z.string() })).nullable(),
    zeroPrice: z.array(z.object({ lineKey: z.string(), sku: z.string(), qty: z.number(), why: z.enum(['zero-price', 'gift-no-policy']) })),
    warnings: z.array(z.string()),
  }),
  expose: { http: { method: 'GET', path: '/promo/gift-check' }, mcp: false, ai: 'read' },
  handler: async (ctx, i) => {
    // Không gửi dòng → không có gì để kiểm (GET trống trả 200 — hợp đồng C-4).
    if (!i.lines) return { giftOver: [], zeroPrice: [], warnings: [] };
    const raw = parseLines(i.lines);
    const prep = await ctx.data.module(async (tx) => {
      const b = await resolveBranch(tx, i.branch || undefined);
      const skus = [...new Set(raw.map((l) => l.sku))];
      return { branch: b.code, ratioOf: await unitRatios(tx, skus), catalog: await catalogFor(tx, skus) };
    });
    const lines: CheckLine[] = raw.map((l) => {
      const ratio = prep.ratioOf(l.sku, l.unit) || 1;
      return { lineKey: l.lineKey, sku: l.sku, qty: r4(l.qty * ratio), price: r4(l.price / ratio), isGift: Boolean(l.isGift), policyKey: l.key || undefined, internal: prep.catalog.get(l.sku)?.variant === 'internal' };
    });
    const c = await checkGifts(ctx, { docDate: i.date ?? todayVn(), branchCode: prep.branch, channel: i.channel, lines, versions: parseVersions(i.versions), orderType: i.orderType });
    const warnings = [...(c.giftOver?.length ? [giftOverMessage(c.giftOver).replace(/\. Bấm tính lại.*$/, '')] : []), ...c.zeroPrice.map(zeroPriceMessage)];
    return { giftOver: c.giftOver, zeroPrice: c.zeroPrice, warnings };
  },
});
