/**
 * Lệnh đọc của Trace 3 (NT-KHO-019).
 *   GET /kho            kho của chi nhánh                          GET /pham-vi/:scope dòng tạo được VnUid + số tối đa
 *   GET /phieu          phiếu kho để chọn (nhập / quét)            GET /phieu/:docKey phiếu kèm số đã quét
 *   GET /lan-tao        các lần tạo VnUid                            GET /uid            danh sách VnUid
 *   GET /uid/:code      một VnUid và lịch sử                         GET /lo/:sku/:lotNo mọi phiếu của một lô (thu hồi)
 *   GET /doi-chieu      nơi VnUid nhiều hơn tồn
 */
// [2026-12-27 07:58 PM khanhtd] NGHIEM-THU — NT-KHO-019: lệnh đọc (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { branchFilter, docView, lotTrace, mustDoc, P_CREATE, P_READ, readCode, scopeLines, uidDetail } from '../service.js';
import { branchesOfDoc, branchesOfUids, listBatches, listDocs, listUids, mismatches, warehousesOf } from '../store.js';

const tags = ['Trace 3'];
const code32 = z.string().trim().max(64), day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng yyyy-mm-dd');
const branchCodes = z.string().max(2000).optional().describe('Mã chi nhánh, cách nhau dấu phẩy; trống = mọi chi nhánh trong phạm vi');
const q = z.string().trim().max(100).optional();
const out = z.record(z.string(), z.unknown());
const read = { tags, permission: P_READ as typeof P_READ, effect: 'read' as const, idempotency: 'none' as const, output: out };
const get = (path: string) => ({ http: { method: 'GET' as const, path }, mcp: false, ai: 'read' as const });

const warehouses = defineAction({
  ...read, id: 'trace3.warehouse.list', title: 'Kho của chi nhánh', errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ branchCode: code32.min(1) }), expose: get('/kho'), branchOf: async (_ctx, i) => i.branchCode,
  handler: async (ctx, i) => ({ items: await ctx.data.module((tx) => warehousesOf(tx, i.branchCode)) }),
});
const scope = defineAction({
  ...read, id: 'trace3.scope.get', title: 'Dòng hàng tạo được VnUid và số tối đa', permission: P_CREATE, errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ scope: z.enum(['lot', 'receipt', 'item']), branchCode: code32.min(1), warehouseCode: code32.min(1), sku: code32.optional(), docKey: z.string().trim().max(200).optional() }),
  expose: get('/pham-vi/:scope'), branchOf: async (_ctx, i) => i.branchCode,
  handler: async (ctx, i) => { const r = await ctx.data.module((tx) => scopeLines(tx, i)); return { docNo: r.receipt?.docNo ?? null, partnerName: r.receipt?.partnerName ?? null, lines: r.lines }; },
});
const docs = defineAction({
  ...read, id: 'trace3.doc.list', title: 'Phiếu kho để tạo hoặc quét VnUid', errors: ['VALIDATION_ERROR'],
  input: z.object({ dir: z.enum(['receipt', 'scan']), from: day, to: day, branchCodes, warehouseCode: code32.optional(), q }), expose: get('/phieu'),
  handler: async (ctx, i) => ({ items: await ctx.data.module((tx) => listDocs(tx, { dir: i.dir, from: i.from, to: i.to, branches: branchFilter(ctx, i.branchCodes), ...(i.warehouseCode ? { warehouseCode: i.warehouseCode } : {}), ...(i.q ? { q: i.q } : {}), limit: 500 })) }),
});
const doc = defineAction({
  ...read, id: 'trace3.doc.get', title: 'Phiếu kho kèm số VnUid đã quét', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ docKey: z.string().trim().min(1).max(200), branchCode: code32.optional() }), expose: get('/phieu/:docKey'), branchOf: async (ctx, i) => ctx.data.module((tx) => branchForDoc(tx, i.docKey, ctx.branchScope)),
  handler: async (ctx, i) => ctx.data.module(async (tx) => ({ ...(await docView(tx, await mustDoc(tx, i.docKey))), uids: (await listUids(tx, { docKey: i.docKey, branches: null, limit: 2000 })).items })),
});
const batches = defineAction({
  ...read, id: 'trace3.batch.list', title: 'Các lần tạo VnUid', errors: ['VALIDATION_ERROR'],
  input: z.object({ from: day.optional(), to: day.optional(), branchCodes, q }), expose: get('/lan-tao'),
  handler: async (ctx, i) => ({ items: await ctx.data.module((tx) => listBatches(tx, { branches: branchFilter(ctx, i.branchCodes), ...(i.from ? { from: i.from } : {}), ...(i.to ? { to: i.to } : {}), ...(i.q ? { q: i.q } : {}), limit: 500 })) }),
});
const uids = defineAction({
  ...read, id: 'trace3.uid.list', title: 'Danh sách VnUid', errors: ['VALIDATION_ERROR'],
  input: z.object({ branchCodes, q, status: z.enum(['in_stock', 'out', 'opened', 'cancelled']).optional(), batchId: z.string().uuid().optional() }), expose: get('/uid'),
  handler: async (ctx, i) => ctx.data.module((tx) => listUids(tx, { branches: branchFilter(ctx, i.branchCodes), ...(i.q ? { q: i.q } : {}), ...(i.status ? { status: i.status } : {}), ...(i.batchId ? { batchId: i.batchId } : {}), limit: 1000 })),
});
const uid = defineAction({
  ...read, id: 'trace3.uid.get', title: 'Nguồn gốc và lịch sử một VnUid', errors: ['VALIDATION_ERROR', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code: z.string().min(1).max(64), branchCode: code32.optional() }), expose: get('/uid/:code'), branchOf: async (ctx, i) => pick(await ctx.data.module((tx) => branchesOfUids(tx, [readCode(i.code)], 'touched')), ctx.branchScope),
  handler: async (ctx, i) => ctx.data.module((tx) => uidDetail(tx, readCode(i.code))),
});
const lot = defineAction({
  ...read, id: 'trace3.lot.get', title: 'Mọi phiếu của một lô (thu hồi hàng)', errors: ['VALIDATION_ERROR'],
  input: z.object({ sku: code32.min(1), lotNo: code32.min(1), branchCodes }), expose: get('/lo/:sku/:lotNo'),
  handler: async (ctx, i) => ctx.data.module((tx) => lotTrace(tx, i.sku, i.lotNo, branchFilter(ctx, i.branchCodes))),
});
const reconcile = defineAction({
  ...read, id: 'trace3.reconcile.list', title: 'Nơi số lượng có VnUid lớn hơn tồn', errors: ['VALIDATION_ERROR'],
  input: z.object({ branchCodes }), expose: get('/doi-chieu'),
  handler: async (ctx, i) => ({ items: await ctx.data.module((tx) => mismatches(tx, branchFilter(ctx, i.branchCodes))) }),
});

/** Phiếu chuyển kho hoặc VnUid đi qua nhiều chi nhánh: chỉ cần người gọi làm được ở một nơi. */
const pick = (ds: string[], allowed: readonly string[] | null): string | null => ds.find((b) => allowed?.includes(b)) ?? ds[0] ?? null;
export async function branchForDoc(tx: Parameters<typeof branchesOfDoc>[0], docKey: string, allowed: readonly string[] | null): Promise<string | null> {
  return pick(await branchesOfDoc(tx, docKey), allowed);
}
export const readActions = [warehouses, scope, docs, doc, batches, uids, uid, lot, reconcile];
