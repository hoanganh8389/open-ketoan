/**
 * Lệnh ghi của Trace 3 (NT-KHO-019).
 *   POST /lan-tao   tạo VnUid          POST /uid/in   ghi lần in tem     POST /uid/huy  huỷ VnUid có lý do
 *   POST /quet      quét vào phiếu, cả thùng hoặc số lượng lẻ          POST /quet/bo  bỏ một lần quét nhầm
 */
// [2026-12-27 07:58 PM khanhtd] NGHIEM-THU — NT-KHO-019: lệnh ghi (đóng góp)
import { defineAction, z, type ActionContext } from '@bizcity/module-sdk';
import { cancelUids, createUids, hasSeat, MAX_PER_BATCH, P_CANCEL, P_CREATE, P_SCAN, printUids, readCode, scanUid, unscanUid } from '../service.js';
import { toInt } from '../domain/uid.js';
import { branchesOfUids } from '../store.js';
import { branchForDoc } from './read.js';

const code64 = z.string().trim().max(64), docKey = z.string().trim().min(1).max(200), uid = z.string().min(1).max(64);
const branchCode = code64.optional().describe('Chi nhánh đang làm việc (người có quyền theo chi nhánh)');
const codes = z.array(uid).min(1, 'Chọn ít nhất một VnUid').max(MAX_PER_BATCH);
const reason = z.string().trim().min(3, 'Nhập lý do').max(500);
const out = z.record(z.string(), z.unknown());
const write = { tags: ['Trace 3'], effect: 'write' as const, seat: 'optional' as const, sideEffects: ['documents' as const], idempotency: 'required' as const, output: out, errors: ['VALIDATION_ERROR' as const, 'CONFLICT' as const, 'NOT_FOUND' as const, 'FORBIDDEN' as const] };
const post = (path: string) => ({ http: { method: 'POST' as const, path }, mcp: false, ai: 'deny' as const });
const unique = (ds: string[]) => [...new Set(ds.map(readCode))];
const branchOfCodes = async (ctx: ActionContext, i: { codes: string[] }) => ctx.data.module((tx) => branchesOfUids(tx, unique(i.codes), 'held'));
const branchOfDoc = async (ctx: ActionContext, i: { docKey: string }) => ctx.data.module((tx) => branchForDoc(tx, i.docKey, ctx.branchScope));

const create = defineAction({
  ...write, id: 'trace3.batch.create', title: 'Tạo VnUid nội bộ', permission: P_CREATE,
  input: z.object({
    requestId: z.string().trim().min(8).max(100).describe('Một mã cho một ý định tạo; gửi lại cùng mã trả lần tạo cũ'), kind: z.enum(['internal', 'vnuid']).default('internal'),
    scope: z.enum(['lot', 'receipt', 'item']), branchCode: code64.min(1, 'Chọn chi nhánh'), warehouseCode: code64.min(1, 'Chọn kho'), sku: code64.min(1, 'Chọn mặt hàng'),
    lotNo: code64.default(''), expDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), docKey: docKey.optional(), unit: z.string().trim().min(1, 'Chọn đơn vị dán tem').max(50),
    qty: z.number('Số VnUid là số nguyên').int('Số VnUid là số nguyên').min(1, 'Số VnUid phải lớn hơn 0').max(MAX_PER_BATCH, `Mỗi lần tạo tối đa ${MAX_PER_BATCH} VnUid`),
  }),
  expose: post('/lan-tao'), evidence: { objectType: 'trace3.uid-batch', objectId: (i) => i.requestId }, branchOf: async (_ctx, i) => i.branchCode,
  handler: async (ctx, i) => { await hasSeat(ctx, P_CREATE); return ctx.data.module((tx) => createUids(ctx, tx, i)); },
});
const print = defineAction({
  ...write, id: 'trace3.uid.print', title: 'Ghi lần in tem VnUid', permission: P_CREATE, input: z.object({ codes, branchCode }),
  expose: post('/uid/in'), evidence: { objectType: 'trace3.uid', objectId: (i) => i.codes[0]! }, branchOf: branchOfCodes,
  handler: async (ctx, i) => { await hasSeat(ctx, P_CREATE); return ctx.data.module((tx) => printUids(ctx, tx, unique(i.codes))); },
});
const cancel = defineAction({
  ...write, id: 'trace3.uid.cancel', title: 'Huỷ VnUid', permission: P_CANCEL, input: z.object({ codes, reason, branchCode }),
  expose: { ...post('/uid/huy'), destructive: true }, evidence: { objectType: 'trace3.uid', objectId: (i) => i.codes[0]! }, branchOf: branchOfCodes,
  handler: async (ctx, i) => { await hasSeat(ctx, P_CANCEL); return ctx.data.module((tx) => cancelUids(ctx, tx, unique(i.codes), i.reason)); },
});
const scan = defineAction({
  ...write, id: 'trace3.scan.add', title: 'Quét VnUid vào phiếu xuất, trả hoặc chuyển kho', permission: P_SCAN,
  input: z.object({ docKey, code: uid, qty: z.number().positive('Số lượng phải lớn hơn 0').max(1e12).refine((n) => Math.abs(n * 1e4 - toInt(n)) < 1e-3, 'Tối đa 4 số lẻ').optional().describe('Số lượng lẻ theo đơn vị gốc; trống = cả phần còn lại của VnUid'), branchCode }),
  expose: post('/quet'), evidence: { objectType: 'trace3.uid', objectId: (i) => i.code }, branchOf: branchOfDoc,
  handler: async (ctx, i) => { await hasSeat(ctx, P_SCAN); return ctx.data.module((tx) => scanUid(ctx, tx, i.docKey, readCode(i.code), i.qty)); },
});
const unscan = defineAction({
  ...write, id: 'trace3.scan.remove', title: 'Bỏ một lần quét nhầm', permission: P_SCAN, input: z.object({ docKey, code: uid, reason, branchCode }),
  expose: post('/quet/bo'), evidence: { objectType: 'trace3.uid', objectId: (i) => i.code }, branchOf: branchOfDoc,
  handler: async (ctx, i) => { await hasSeat(ctx, P_SCAN); return ctx.data.module((tx) => unscanUid(ctx, tx, i.docKey, readCode(i.code), i.reason)); },
});
export const writeActions = [create, print, cancel, scan, unscan];
