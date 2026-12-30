/**
 * Cổng API cho bot bán online (khoá API phạm vi `pos:online`; phiếu NT-BH-109, chốt 10/12 docs123/ot-chuong/04-CHOT-10-12-BOT-ONLINE.md).
 * Bot chỉ tư vấn và chuyển việc của khách sang: chốt đơn (kèm hội thoại), sửa, huỷ, khiếu nại, nhắn thêm, báo chuyển khoản; hỏi trạng thái,
 * các nút được bấm, "có gì mới từ mốc X". Lệnh ghi mang `eventId` (mã sự kiện bên bot) — gửi lại cùng mã không làm lại.
 * Bot tự chọn shop (bản đồ của bot) và gửi mã shop. Khoá này không bán, không ghi sổ, không xem đơn máy bán.
 */
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109 (chốt 10/12): cổng API đầy đủ cho bot (đóng góp)
import { defineAction, sql, z } from '@bizcity/module-sdk';
import { checkVouchers, customerForBot, expiryForBot, quoteForBot, quoteSchema, searchForBot, shopList } from '../online-bot.js';
import { expiryPushPct } from '../settings.js';
import {
  COMPLAINT_KINDS, MANUAL_SOURCE, addComplaint, addMessages, addNote, botActions, cancelOnline, createOnline, fileInputSchema, getOnline, loadFile,
  loadMessages, messageSchema, notePayment, onlineCreateSchema, onlineDetail, onlinePatchSchema, paymentNoticeSchema, updateOnline, updatesSince,
} from '../online-orders.js';

const out = z.record(z.string(), z.unknown());
const tags = ['Bot bán online'];
const read = { permission: 'pos:online', effect: 'read', idempotency: 'none' } as const;
const write = { permission: 'pos:online' as const, effect: 'write' as const, sideEffects: ['documents' as const], idempotency: 'natural' as const };
const ref = z.string().trim().min(1).max(100);
const eventId = z.string().trim().min(1, 'Gửi eventId (mã sự kiện bên bot)').max(100);
const phone = z.string().trim().regex(/^0\d{9,10}$/, 'SĐT dạng 0xxxxxxxxx');

/** Đơn trả cho bot: đơn + các nút được bấm. */
const forBot = async (tx: Parameters<typeof onlineDetail>[0], id: string) => onlineDetail(tx, id);

export const botShops = defineAction({
  id: 'pos.online.bot.shops', title: 'Bot: danh sách shop', tags, ...read, errors: [],
  input: z.object({}), output: z.array(z.object({ code: z.string(), name: z.string(), address: z.string() })),
  expose: { http: { method: 'GET', path: '/online/bot/shops' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => ctx.data.module((tx) => shopList(tx)),
});

export const botProducts = defineAction({
  id: 'pos.online.bot.products', title: 'Bot: tìm hàng theo tên / mã / mã vạch (giá, tồn của shop)', tags, ...read, errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().min(1).max(32), q: z.string().trim().min(1).max(100), limit: z.coerce.number().int().min(1).max(50).default(20) }),
  output: z.array(out),
  expose: { http: { method: 'GET', path: '/online/bot/products' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch,
  handler: async (ctx, { branch, q, limit }) => ctx.data.module((tx) => searchForBot(tx, branch, q, limit)),
});

export const botQuote = defineAction({
  id: 'pos.online.bot.quote', title: 'Bot: tính thử đơn (giá shop + khuyến mại + voucher) — không ghi gì', tags, ...read,
  errors: ['VALIDATION_ERROR', 'CONFLICT'],
  input: quoteSchema, output: out,
  expose: { http: { method: 'POST', path: '/online/bot/quote' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch,
  handler: async (ctx, input) => quoteForBot(ctx, input),
});

export const botVoucherCheck = defineAction({
  id: 'pos.online.bot.voucher-check', title: 'Bot: kiểm mã voucher (không tiêu mã)', tags, ...read, errors: ['VALIDATION_ERROR', 'CONFLICT'],
  input: z.object({
    branch: z.string().trim().min(1).max(32), phone: phone.optional(), codes: z.array(z.string().trim().min(1).max(64)).min(1).max(10),
    total: z.number().min(0), lines: z.array(z.object({ sku: z.string().trim().min(1).max(64), qty: z.number().positive(), amount: z.number().min(0) })).max(200).default([]),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/online/bot/vouchers/check' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch,
  handler: async (ctx, i) => checkVouchers(ctx, i),
});

export const botCustomer = defineAction({
  id: 'pos.online.bot.customer', title: 'Bot: khách theo SĐT (tên, số đơn, số lần bom)', tags, ...read, errors: ['VALIDATION_ERROR'],
  input: z.object({ phone }), output: out,
  expose: { http: { method: 'GET', path: '/online/bot/customers/:phone' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { phone: p }) => ctx.data.module((tx) => customerForBot(tx, p)),
});

export const botCreate = defineAction({
  id: 'pos.online.bot.create', title: 'Bot: khách chốt đơn — đẩy đơn vào máy bán (kèm hội thoại)', tags, ...write, errors: ['VALIDATION_ERROR'],
  // [2026-12-25 09:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-146 / 147: pageName / agentName (schema chung); dispatch → hàng đợi Chờ chia, branch thành cửa hàng báo giá (không bắt buộc) (đóng góp)
  input: onlineCreateSchema.extend({
    branch: z.string().trim().min(1).max(32).optional(),
    dispatch: z.boolean().default(false),
    externalRef: z.string().trim().min(1, 'Gửi mã đơn bên bot (externalRef)').max(100),
    source: z.string().trim().min(1).max(32).refine((s) => s.toLowerCase() !== MANUAL_SOURCE, 'Nguồn "tay" dành cho nhân viên lập tay').default('BOT'),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/online/bot/orders' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch ?? null,
  evidence: { objectType: 'pos.online-order', objectId: (i) => `${i.source}:${i.externalRef}` },
  handler: async (ctx, { source, messages, ...input }) => {
    const loaded = await loadMessages(messages);
    return ctx.data.module(async (tx) => {
      const o = await createOnline(tx, ctx, input, source.toUpperCase(), loaded, 'bot');
      return { ...o, actions: botActions(o) };
    });
  },
});

export const botOrders = defineAction({
  id: 'pos.online.bot.orders', title: 'Bot: các đơn online của một SĐT', tags, ...read, errors: ['VALIDATION_ERROR'],
  input: z.object({ phone, limit: z.coerce.number().int().min(1).max(50).default(10) }), output: z.array(out),
  expose: { http: { method: 'GET', path: '/online/bot/orders' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { phone: p, limit }) => ctx.data.module(async (tx) => {
    const ids = (await sql<{ online_id: string }>`SELECT online_id FROM mod_pos.online_orders WHERE phone = ${p} ORDER BY created_at DESC LIMIT ${limit}`.execute(tx)).rows;
    return Promise.all(ids.map(async (r) => { const o = await getOnline(tx, r.online_id); return { ...o, actions: botActions(o) }; }));
  }),
});

export const botOrderGet = defineAction({
  id: 'pos.online.bot.order', title: 'Bot: một đơn — trạng thái, nút được bấm, hội thoại, nhật ký, khiếu nại', tags, ...read, errors: ['NOT_FOUND', 'CONFLICT'],
  input: z.object({ ref }), output: out,
  expose: { http: { method: 'GET', path: '/online/bot/orders/:ref' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { ref: r }) => ctx.data.module((tx) => forBot(tx, r)),
});

export const botActionsGet = defineAction({
  id: 'pos.online.bot.actions', title: 'Bot: các nút được bấm với đơn lúc này', tags, ...read, errors: ['NOT_FOUND', 'CONFLICT'],
  input: z.object({ ref }), output: out,
  expose: { http: { method: 'GET', path: '/online/bot/orders/:ref/actions' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { ref: r }) => ctx.data.module(async (tx) => {
    const o = await getOnline(tx, r);
    return { code: o.code, status: o.status, statusLabel: o.statusLabel, actions: botActions(o) };
  }),
});

const result = async (tx: Parameters<typeof onlineDetail>[0], id: string, r: Record<string, unknown>) => ({ ...r, order: await forBot(tx, id) });

export const botUpdate = defineAction({
  id: 'pos.online.bot.update', title: 'Bot: khách sửa thông tin / hàng (đang giao → yêu cầu shop duyệt)', tags, ...write,
  errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ ref, eventId, patch: onlinePatchSchema }), output: out,
  expose: { http: { method: 'POST', path: '/online/bot/orders/:ref/update' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.ref },
  handler: async (ctx, { ref: r, eventId: e, patch }) => ctx.data.module(async (tx) => {
    const { order, ...rest } = await updateOnline(tx, ctx, r, patch, 'bot', e);
    return result(tx, order.id, rest);
  }),
});

export const botCancel = defineAction({
  id: 'pos.online.bot.cancel', title: 'Bot: khách huỷ đơn (đang giao → yêu cầu shop xử lý)', tags, ...write,
  errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ ref, eventId, reason: z.string().trim().min(1).max(500).default('Khách huỷ qua bot') }), output: out,
  expose: { http: { method: 'POST', path: '/online/bot/orders/:ref/cancel' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.ref },
  handler: async (ctx, { ref: r, eventId: e, reason }) => ctx.data.module(async (tx) => {
    const { order, ...rest } = await cancelOnline(tx, ctx, r, 'customer', reason, 'bot', e);
    return result(tx, order.id, rest);
  }),
});

export const botComplaint = defineAction({
  id: 'pos.online.bot.complaint', title: 'Bot: khách khiếu nại (kèm ảnh)', tags, ...write, errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ ref, eventId, kind: z.enum(COMPLAINT_KINDS).default('other'), content: z.string().trim().min(1).max(3000), files: z.array(fileInputSchema).max(10).default([]) }),
  output: out,
  expose: { http: { method: 'POST', path: '/online/bot/orders/:ref/complaints' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.ref },
  handler: async (ctx, { ref: r, eventId: e, kind, content, files }) => {
    const loaded = await Promise.all(files.map(loadFile));
    return ctx.data.module(async (tx) => {
      const { order, ...rest } = await addComplaint(tx, ctx, r, { kind, content }, loaded, 'bot', e);
      return result(tx, order.id, rest);
    });
  },
});

export const botNote = defineAction({
  id: 'pos.online.bot.note', title: 'Bot: khách nhắn bổ sung cho shop', tags, ...write, errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ ref, eventId, text: z.string().trim().min(1).max(2000) }), output: out,
  expose: { http: { method: 'POST', path: '/online/bot/orders/:ref/notes' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.ref },
  handler: async (ctx, { ref: r, eventId: e, text }) => ctx.data.module(async (tx) => {
    const { order, ...rest } = await addNote(tx, ctx, r, text, 'bot', 'info', e);
    return result(tx, order.id, rest);
  }),
});

export const botPayment = defineAction({
  id: 'pos.online.bot.payment', title: 'Bot: khách báo đã chuyển khoản (shop đối chiếu, không tự ghi thu)', tags, ...write,
  errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT'],
  input: paymentNoticeSchema.extend({ ref, eventId }), output: out,
  expose: { http: { method: 'POST', path: '/online/bot/orders/:ref/payment' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.ref },
  handler: async (ctx, { ref: r, eventId: e, file, ...p }) => {
    const loaded = file ? await loadFile(file) : null;
    return ctx.data.module(async (tx) => {
      const { order, ...rest } = await notePayment(tx, ctx, r, p, loaded, e);
      return result(tx, order.id, rest);
    });
  },
});

export const botMessages = defineAction({
  id: 'pos.online.bot.messages', title: 'Bot: gửi thêm đoạn hội thoại (chữ / ảnh)', tags, ...write, errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'CONFLICT'],
  input: z.object({ ref, eventId, messages: z.array(messageSchema).min(1).max(300) }), output: out,
  expose: { http: { method: 'POST', path: '/online/bot/orders/:ref/messages' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'pos.online-order', objectId: (i) => i.ref },
  handler: async (ctx, { ref: r, eventId: e, messages }) => {
    const loaded = await loadMessages(messages);
    return ctx.data.module(async (tx) => {
      const { order, ...rest } = await addMessages(tx, ctx, r, loaded, e);
      return result(tx, order.id, rest);
    });
  },
});

export const botUpdates = defineAction({
  id: 'pos.online.bot.updates', title: 'Bot: có gì mới từ mốc X (trạng thái đơn, kết quả khiếu nại, shop báo…)', tags, ...read, errors: ['VALIDATION_ERROR'],
  input: z.object({ since: z.coerce.number().int().min(0).default(0), limit: z.coerce.number().int().min(1).max(500).default(100), side: z.enum(['shop', 'bot', 'all']).default('shop') }),
  output: out,
  expose: { http: { method: 'GET', path: '/online/bot/updates' }, mcp: false, ai: 'deny' },
  handler: async (ctx, { since, limit, side }) => ctx.data.module((tx) => updatesSince(tx, since, limit, side)),
});

// [2026-12-11 11:42 AM Võ Hoàng] NGHIEM-THU — NT-BH-115: bot đọc hạn dùng theo shop (tổng) và danh sách lô của một mã (đóng góp)
export const botExpiry = defineAction({
  id: 'pos.online.bot.expiry', title: 'Bot: hạn dùng hàng ở shop — còn tốt / cần đẩy bán theo % thời hạn còn lại', tags, ...read, errors: ['VALIDATION_ERROR'],
  input: z.object({ branch: z.string().trim().min(1).max(32), skus: z.string().max(4000).default('') }), output: out,
  expose: { http: { method: 'GET', path: '/online/bot/expiry' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch,
  handler: async (ctx, { branch, skus }) => {
    const pct = await expiryPushPct(ctx);
    return ctx.data.module((tx) => expiryForBot(tx, branch, skus.split(','), pct));
  },
});

export const botExpiryLots = defineAction({
  id: 'pos.online.bot.expiry-lots', title: 'Bot: các lô (số lô, hạn dùng, số ngày còn, số lượng) của một mã ở shop', tags, ...read, errors: ['VALIDATION_ERROR'],
  input: z.object({ sku: z.string().trim().min(1).max(64), branch: z.string().trim().min(1).max(32) }), output: out,
  expose: { http: { method: 'GET', path: '/online/bot/expiry/:sku' }, mcp: false, ai: 'deny' },
  branchOf: async (_ctx, i) => i.branch,
  handler: async (ctx, { sku, branch }) => {
    const pct = await expiryPushPct(ctx);
    return ctx.data.module((tx) => expiryForBot(tx, branch, [sku], pct, true));
  },
});

export default [botShops, botProducts, botQuote, botVoucherCheck, botCustomer, botCreate, botOrders, botOrderGet, botActionsGet,
  botUpdate, botCancel, botComplaint, botNote, botPayment, botMessages, botUpdates, botExpiry, botExpiryLots];
