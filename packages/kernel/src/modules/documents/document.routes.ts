// @bizcity-layer K kernel/intake
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 08:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-009 — MCP ghi: lập nháp, đề xuất huỷ, luôn chờ duyệt; ADR-0009 đề xuất.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/documents/document.routes.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — voucherInfo dùng queryBool (z.coerce.boolean() coi chuỗi "false" là true — SC-API-2)
/**
 * Chứng từ gốc.
 *   POST /api/v1/documents              gửi một chứng từ (khuôn ở @ketoan/contracts → documents.ts)
 *   POST /api/v1/documents/batch        gửi tối đa 200 chứng từ
 *   POST /api/v1/documents/cancel       huỷ chứng từ theo docKey (đảo bút toán); hệ thống nguồn gọi bằng khoá API thì chỉ
 *                                       đưa chứng từ về cổng chờ (Chờ huỷ) — kế toán định khoản ở ACC14 mới huỷ
 *   GET  /api/v1/documents              danh sách (lọc ngày, chi nhánh, trạng thái, loại, nguồn, loại phiếu nguồn, tìm kiếm)
 *   GET  /api/v1/documents/:id          chi tiết + bút toán
 *   POST /api/v1/documents/post         trạm định khoản (ACC14): định khoản / định khoản lại các chứng từ đã chọn
 *   GET  /api/v1/documents/:id/preview  xem trước định khoản (chạy thử rồi huỷ, không ghi gì)
 *   GET  /api/v1/documents/:id/posting-log  nhật ký định khoản của một chứng từ
 *   GET  /api/v1/posting-log            nhật ký định khoản theo ngày, loại chứng từ, hành động, chi nhánh
 * Chứng từ gửi vào được lưu và hiện ở trạm ACC14; loại chứng từ đặt chế độ "chờ định khoản" (mặc định) thì chỉ vào sổ
 * khi kế toán định khoản ở trạm.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { VOUCHER_MONEY, ingestBatchSchema, type VoucherType } from '@ketoan/contracts';
import { db, toNumber } from '@bizcity/platform/db/client';
import { authOf, canDocument, documentPermissionOf, documentTypesWith, requirePermission, type AuthContext, type Permission } from '@bizcity/platform/core/auth';
import { Errors } from '@bizcity/platform/core/errors';
// [2026-11-07 09:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W5 đợt 1 (ADR-0027 Phụ lục A, W5 đợt 1; chủ duyệt K3): cửa nạp kiểm quyền theo chi nhánh của chứng từ — có documents:write toàn đơn vị thì như cũ, không thì theo lần gán phạm vi chi nhánh
import { requireScope } from '@bizcity/platform/core/authz/scope';
import type { AuthzResourceContext } from '@bizcity/platform/core/authz/types';
// [2026-11-09 03:15 PM kiennt] PHASE-028 — S028-19: kho mặc định của chi nhánh cho dòng không ghi kho (vị trí của phạm vi kho)
import { defaultWarehouseOf } from '@ketoan/legacy/masterdata/default-warehouse';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ok, pageMeta, pageQuerySchema, idParamSchema, queryBool } from '@bizcity/platform/core/http';
import { documentService } from './document.service.js';
import { defineAction, mountActions, registerActions, type AnyActionDef } from '@bizcity/platform/core/actions';
import { documentActions, submitActions } from './document.actions.js';
import { documentHistoryRoutes } from './document-history.routes.js';

const tags = ['Chứng từ'];
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

interface VoucherInfoRow {
  doc_type: string; created_by: string | null; updated_by: string | null; reason_code: string | null; employee_code: string | null; phone: string | null; address: string | null;
  first_debit: string | null; first_credit: string | null; line_invoice_no: string | null; created_at: Date | null; updated_at: Date | null;
}
/** Tra một lần tên nhân viên, tên người tạo / sửa cho cả trang danh sách phiếu thu chi. */
async function voucherListNames(tenantId: string, rows: VoucherInfoRow[]) {
  const actors = [...new Set(rows.flatMap((r) => [r.created_by, r.updated_by]).filter((a): a is string => Boolean(a)))];
  const userIds = actors.filter((a) => a.startsWith('user:')).map((a) => a.slice(5));
  const keyIds = actors.filter((a) => a.startsWith('apikey:')).map((a) => a.slice(7));
  const empCodes = [...new Set(rows.map((r) => r.employee_code).filter((c): c is string => Boolean(c)))];
  const [users, keys, emps] = await Promise.all([
    userIds.length ? db.selectFrom('users').select(['id', 'full_name']).where('tenant_id', '=', tenantId).where('id', 'in', userIds).execute() : [],
    keyIds.length ? db.selectFrom('api_keys').select(['id', 'name']).where('tenant_id', '=', tenantId).where('id', 'in', keyIds).execute() : [],
    empCodes.length ? db.selectFrom('dimensions').select(['code', 'name']).where('tenant_id', '=', tenantId).where('kind', '=', 'employee').where('code', 'in', empCodes).execute() : [],
  ]);
  const names = new Map<string, string>([...users.map((u) => [`user:${u.id}`, u.full_name] as const), ...keys.map((k) => [`apikey:${k.id}`, k.name] as const)]);
  const empNames = new Map(emps.map((e) => [e.code, e.name]));
  return (r: VoucherInfoRow) => {
    const side = VOUCHER_MONEY[r.doc_type as VoucherType]?.side;
    return {
      reasonCode: r.reason_code ?? '', employeeCode: r.employee_code ?? '', employeeName: empNames.get(r.employee_code ?? '') ?? '',
      phone: r.phone ?? '', address: r.address ?? '', invoiceRef: r.line_invoice_no ?? '',
      moneyAccount: (side === 'credit' ? r.first_credit : side === 'debit' ? r.first_debit : null) ?? '',
      createdAt: r.created_at, updatedAt: r.updated_at,
      createdByName: r.created_by ? names.get(r.created_by) ?? r.created_by : '', updatedByName: r.updated_by ? names.get(r.updated_by) ?? r.updated_by : '',
    };
  };
}

export async function documentRoutes(app: FastifyInstance): Promise<void> {
  // Công cụ ghi accounting.* cho trợ lý AI (MCP, chỉ đề xuất — luôn chờ duyệt): chỉ vào registry action, không thêm route HTTP.
  registerActions(documentActions);
  // [2026-11-02 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — core.document.submit có route HTTP (POST /api/v1/documents/submit), trước route /documents/:id
  mountActions(app, submitActions);
  // [2026-11-05 08:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — W1: GET /api/v1/documents/history (lịch sử chứng từ), đăng ký TRƯỚC route /documents/:id
  await documentHistoryRoutes(app);
  const r = app.withTypeProvider<ZodTypeProvider>();

  // @bizcity-route: cửa nạp (ADR-0014) — chứng từ bị từ chối giữ ở bể chờ bằng giao dịch riêng; idempotent theo docKey + version
  r.post('/api/v1/documents', {
    // [2026-11-09 04:40 PM kiennt] PHASE-028 — giai đoạn 3.1 (80 D-AUTH-19): cửa nạp kiểm quyền THEO LOẠI CHỨNG TỪ (phân hệ đăng ký), không còn chỉ documents:write
    preHandler: requireDocumentScope((req) => [req.body]),
    schema: {
      tags,
      summary: 'Gửi một chứng từ',
      description: 'Idempotent theo docKey + version. Trả status: pending (đã lưu, chờ định khoản ở ACC14) | posted (loại chứng từ đặt định khoản ngay) | unchanged | error.',
      // [2026-11-02 08:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W2: thân thô — cửa nạp tự kiểm khuôn ingestDocumentSchema để chứng từ sai khuôn được giữ ở bể chờ (error.intake)
      body: z.record(z.string(), z.unknown()).describe('Chứng từ theo khuôn ingestDocumentSchema (bizcity_ledger_intake@1) — cửa nạp kiểm, sai khuôn trả VALIDATION_ERROR + error.intake'),
    },
    // [2026-11-03 09:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-29: header X-Preflight-Guard = dấu cấu hình từ lần Kiểm thử (Commit Guard, IN-GUARD-001)
    handler: async (req) => {
      const g = req.headers['x-preflight-guard'];
      const guard = typeof g === 'string' && g.trim() ? g.trim().slice(0, 64) : undefined;
      return ok(await documentService.ingest(authOf(req), req.body, 'api', guard ? { guard } : {}));
    },
  });

  // @bizcity-route: cửa nạp theo lô — như POST /documents; gom một giao dịch có thể khoá chéo với bể chờ (kết nối riêng)
  r.post('/api/v1/documents/batch', {
    preHandler: requireDocumentScope((req) => (req.body as { documents?: unknown[] }).documents ?? []),
    schema: { tags, summary: 'Gửi nhiều chứng từ', body: ingestBatchSchema },
    handler: async (req) => {
      const results = await documentService.ingestBatch(authOf(req), req.body.documents);
      const summary = results.reduce<Record<string, number>>((acc, x) => ((acc[x.status] = (acc[x.status] ?? 0) + 1), acc), {});
      return ok(results, summary);
    },
  });

  // [2026-11-09 05:45 PM kiennt] PHASE-028 — giai đoạn 3.2b: xem theo loại chứng từ — có documents:read thì bỏ loại bị Cấm xem; chỉ có quyền xem chi tiết thì chỉ thấy đúng loại đó
  r.get('/api/v1/documents', {
    preHandler: requireDocumentRead(),
    schema: {
      tags,
      summary: 'Danh sách chứng từ',
      querystring: pageQuerySchema.extend({
        from: date.optional(),
        to: date.optional(),
        branchCode: z.string().optional(),
        status: z.enum(['pending', 'posted', 'error', 'cancelled', 'auto']).optional().describe('auto = đã định khoản tự động (hệ thống nguồn đẩy vào, chế độ Tự động)'),
        docType: z.string().optional(),
        purpose: z.string().optional().describe('Mục đích phiếu nhập tay (ar_increase, deposit_paid…); nhiều mã cách nhau dấu phẩy'),
        search: z.string().optional(),
        sourceSystem: z.string().optional().describe('Nguồn (mã kết nối, manual…); nhiều mã cách nhau dấu phẩy'),
        sourceType: z.string().optional().describe('Loại phiếu ở hệ thống nguồn (sourceRef.type)'),
        branchCodes: z.string().optional().describe('Nhiều chi nhánh, mã cách nhau dấu phẩy'),
        voucherInfo: queryBool.describe('Kèm lý do, nhân viên, điện thoại, địa chỉ, tài khoản tiền, ngày / người tạo, sửa (danh sách phiếu thu chi)'),
      }),
    },
    handler: async (req) => {
      const auth = authOf(req);
      const { rows, total } = await documentService.list(auth, { ...req.query, ...readableTypes(auth) });
      const info = req.query.voucherInfo ? await voucherListNames(auth.tenantId, rows as unknown as VoucherInfoRow[]) : null;
      return ok(
        rows.map((d) => ({
          ...(info ? info(d as unknown as VoucherInfoRow) : {}),
          id: d.id,
          docKey: d.doc_key,
          version: d.version,
          docType: d.doc_type,
          docNo: d.doc_no,
          docDate: d.doc_date,
          invoiceNo: d.invoice_no,
          total: toNumber(d.total),
          status: d.status,
          postedVersion: d.posted_version,
          errorMessage: d.error_message,
          cancelRequestedAt: d.cancel_requested_at,
          cancelReason: d.cancel_reason,
          receivedAt: d.received_at,
          postedAt: d.posted_at,
          sourceSystem: d.source_system,
          sourceType: d.source_type,
          sourceLabel: d.source_label,
          sourceUrl: d.source_url,
          ...((d as { adjust_of_no?: string | null }).adjust_of_no ? { adjustOfNo: (d as { adjust_of_no?: string }).adjust_of_no } : {}),
          ...((d as { adjusted_by?: string | null }).adjusted_by ? { adjustedBy: { docNo: String((d as { adjusted_by: string }).adjusted_by).split('|')[0], posted: String((d as { adjusted_by: string }).adjusted_by).endsWith('|posted') } } : {}),
          branchCode: d.branch_code,
          branchName: d.branch_name,
          partnerCode: d.partner_code,
          partnerName: d.partner_name,
          description: d.description ?? '',
          counterparty: d.counterparty ?? '',
          purpose: d.purpose ?? null,
        })),
        pageMeta(req.query, total),
      );
    },
  });

  r.get('/api/v1/documents/:id', {
    preHandler: requireDocumentRead(),
    schema: { tags, summary: 'Chi tiết chứng từ', params: idParamSchema },
    handler: async (req) => {
      // [2026-11-09 05:45 PM kiennt] PHASE-028 — giai đoạn 3.2b: không có quyền xem loại này → như không có (404, không lộ phiếu có tồn tại)
      await assertReadable(authOf(req), req.params.id);
      return ok(await documentService.get(authOf(req), req.params.id));
    },
  });

  r.get('/api/v1/documents/cash-transfers', {
    preHandler: requirePermission('documents:read'),
    schema: {
      tags,
      summary: 'Màn Q2: phiếu chuyển tiền kèm trạng thái kế toán xác nhận nhận tiền',
      querystring: z.object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        branchCodes: z.string().optional().transform((v) => (v ? v.split(',').map((x) => x.trim()).filter((x) => x && x !== '-') : undefined)),
        receipt: z.enum(['waiting', 'confirmed', 'all']).default('all'),
      }),
    },
    handler: async (req) => ok(await documentService.listCashTransfers(authOf(req), req.query)),
  });

  r.get('/api/v1/documents/receipt-confirmations', {
    preHandler: requirePermission('documents:read'),
    schema: { tags, summary: 'Xác nhận nhận tiền của các phiếu chuyển tiền theo docKey (hệ thống bán hàng đọc)', querystring: z.object({ docKeys: z.string().max(20000).default('') }) },
    handler: async (req) => ok(await documentService.receiptConfirmations(authOf(req), req.query.docKeys.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 500))),
  });

  r.get('/api/v1/documents/:id/preview', {
    preHandler: requireDocumentRead(),
    schema: { tags, summary: 'Xem trước định khoản: bút toán sẽ ghi theo nội dung mới nhất và cấu hình hiện tại (không ghi gì)', params: idParamSchema },
    handler: async (req) => {
      await assertReadable(authOf(req), req.params.id);
      return ok(await documentService.preview(authOf(req), req.params.id));
    },
  });

  r.get('/api/v1/documents/:id/posting-log', {
    preHandler: requirePermission('documents:read'),
    schema: { tags, summary: 'Nhật ký định khoản của một chứng từ', params: idParamSchema },
    handler: async (req) => ok(await documentService.postingLog(authOf(req), { eventId: req.params.id })),
  });

  r.get('/api/v1/posting-log', {
    preHandler: requirePermission('documents:read'),
    schema: {
      tags,
      summary: 'Nhật ký định khoản (nhận phiên bản, định khoản, định khoản lại, lỗi, huỷ)',
      querystring: z.object({
        from: date, to: date, docType: z.string().trim().optional(),
        action: z.enum(['receive', 'post', 'repost', 'error', 'cancel']).optional(),
        branchCodes: z.string().optional().transform((v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined)),
      }),
    },
    handler: async (req) => ok(await documentService.postingLog(authOf(req), req.query)),
  });
  mountActions(app, cancelActions);
  mountActions(app, documentWriteActions);
}

// [2026-11-03 03:15 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 2 (SC-ACT-1): huỷ chứng từ qua defineAction. Người dùng: đảo bút toán, huỷ; khoá API của hệ thống nguồn: chỉ đưa về cổng chờ (Chờ huỷ).
// Gửi chứng từ (một / lô), trạm định khoản, xác nhận nhận tiền còn là route: cửa nạp giữ chứng từ bị từ chối ở bể chờ kể cả khi lỗi,
// lô ghi kết quả từng chứng từ ở giao dịch riêng — chờ action dạng lô.
export const cancelActions: AnyActionDef[] = [
  defineAction({
    id: 'core.document.cancel', title: 'Huỷ chứng từ', tags,
    permission: 'documents:write', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: z.object({ docKey: z.string().min(3), reason: z.string().trim().min(1).max(500) }),
    output: z.object({ reversed: z.number().int(), requested: z.boolean().optional(), cancelled: z.boolean().optional() }),
    expose: { http: { method: 'POST', path: '/api/v1/documents/cancel' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'source_document', objectId: (i) => i.docKey },
    handler: async (ctx, b) => {
      // [2026-11-09 05:45 PM kiennt] PHASE-028 — giai đoạn 3.2b: huỷ theo loại chứng từ — Cấm quyền huỷ của loại (vd ban-hang:invoice-cancel) chặn được người có documents:write
      const ev = await ctx.data.tx.selectFrom('accounting_events').select('doc_type').where('tenant_id', '=', ctx.legacyAuth.tenantId).where('doc_key', '=', b.docKey).executeTakeFirst();
      if (ev && !canDocument(ctx.legacyAuth, ev.doc_type, 'cancel')) throw Errors.forbidden(`Không có quyền huỷ loại chứng từ này (${documentPermissionOf(ev.doc_type, 'cancel')})`);
      return ctx.legacyAuth.kind === 'apikey'
        ? documentService.requestCancelIn(ctx.data.tx, ctx.legacyAuth, b.docKey, b.reason)
        : documentService.cancelIn(ctx.data.tx, ctx.legacyAuth, b.docKey, b.reason);
    },
  }),
];

// [2026-11-03 09:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 6 (action theo lô): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export const documentWriteActions: AnyActionDef[] = [
  defineAction({
    id: 'core.document.post-many', title: 'Trạm định khoản: định khoản (chờ / lỗi) hoặc định khoản lại (repost = true) các chứng từ đã chọn theo nội dung mới nhất', tags,
    permission: 'documents:write', effect: 'write', sideEffects: ['ledger'], idempotency: 'natural',
    input: z.object({ ids: z.array(z.string().regex(/^\d+$/)).min(1).max(500), repost: z.boolean().default(false) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/documents/post' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'document' },
    handler: (ctx, input) => documentService.postManyIn(ctx.data.tx, ctx.legacyAuth, input.ids, input.repost),
  }),
  defineAction({
    id: 'core.cash-transfer.confirm-receipt', title: 'Xác nhận đã nhận tiền (phiếu chuyển tiền): định khoản thêm bút toán nơi nhận', tags,
    permission: 'documents:write', effect: 'write', sideEffects: ['ledger'], idempotency: 'natural',
    input: (z.object({ note: z.string().trim().max(500).default('') })).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/documents/:id/confirm-receipt' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'cash_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, input) => {
      const { id, ...reqBody } = input;
      return documentService.confirmReceiptIn(ctx.data.tx, ctx.legacyAuth, id, reqBody.note);
    },
  }),
  defineAction({
    id: 'core.cash-transfer.unconfirm-receipt', title: 'Bỏ xác nhận đã nhận tiền: định khoản lại, đảo bút toán nơi nhận', tags,
    permission: 'documents:write', effect: 'write', sideEffects: ['ledger'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'DELETE', path: '/api/v1/documents/:id/confirm-receipt' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'cash_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, input) => documentService.unconfirmReceiptIn(ctx.data.tx, ctx.legacyAuth, input.id),
  }),
  defineAction({
    id: 'core.cash-transfer.confirm-receipts', title: 'Xác nhận đã nhận tiền nhiều phiếu chuyển tiền một lần', tags,
    permission: 'documents:write', effect: 'write', sideEffects: ['ledger'], idempotency: 'natural',
    input: z.object({ ids: z.array(z.string().regex(/^\d+$/)).min(1).max(500), note: z.string().trim().max(500).default('') }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/documents/confirm-receipts' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'cash_transfer' },
    handler: (ctx, input) => documentService.confirmReceiptsIn(ctx.data.tx, ctx.legacyAuth, input.ids, input.note),
  }),
];

// [2026-11-07 09:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W5 đợt 1: vị trí của chứng từ ở cửa nạp
/**
 * Vị trí của các chứng từ đang nạp: `branchCode` của từng chứng từ tra ra `branches.id` CỦA ĐƠN VỊ ĐANG ĐĂNG NHẬP (không tin thẳng thân
 * yêu cầu, AUTHZ-11). Thiếu `branchCode` hoặc mã không có trong đơn vị → vị trí rỗng (`{}`) → requireScope từ chối (đóng an toàn).
 * Chỉ chạy khi người gọi KHÔNG có documents:write toàn đơn vị (requireScope đi đường nhanh trước).
 */
// [2026-11-09 03:15 PM kiennt] PHASE-028 — S028-19 (giai đoạn 3.3): phạm vi KHO ở cửa nạp — chứng từ có dòng hàng (bán, mua, trả, chuyển kho, điều chỉnh) trả một vị trí cho MỖI kho của dòng
// (dòng không ghi kho = kho mặc định của chi nhánh, cùng luật với lúc ghi kho); chứng từ không có hàng chỉ có chi nhánh.
// Chuyển kho: kho XUẤT (phía nhận xác nhận ở bước riêng — hai đầu, hai phép kiểm). Mọi vị trí phải được phép (requireScope).
const STOCK_DOC_TYPES = new Set(['sale', 'sale_return', 'purchase', 'purchase_return', 'transfer', 'stock_adjustment']);

// [2026-11-09 04:40 PM kiennt] PHASE-028 — giai đoạn 3.1 (80 D-AUTH-19)
/**
 * Gác cửa nạp theo loại chứng từ: mỗi chứng từ cần quyền `documentPermissionOf(docType)` — quyền chi tiết phân hệ đã đăng ký
 * (vd `ban-hang:invoice-create`), không có thì `documents:write` như cũ. Có quyền đó toàn đơn vị → qua ngay (không truy vấn); không thì
 * xét lần gán có phạm vi chi nhánh / kho (requireScope). Lô nhiều loại: nhóm theo quyền, MỌI nhóm phải qua. Lô rỗng: documents:write.
 */
// [2026-11-09 05:45 PM kiennt] PHASE-028 — giai đoạn 3.2b: XEM theo loại chứng từ
/** Bộ lọc loại chứng từ được xem: có documents:read → bỏ loại bị Cấm xem; không có → chỉ loại có quyền xem chi tiết. */
export function readableTypes(auth: Pick<AuthContext, 'permissions'>): { excludeDocTypes?: string[]; onlyDocTypes?: string[] } {
  const typed = documentTypesWith('read');
  if (auth.permissions.has('documents:read')) {
    const hidden = typed.filter(([, p]) => !auth.permissions.has(p)).map(([t]) => t);
    return hidden.length ? { excludeDocTypes: hidden } : {};
  }
  return { onlyDocTypes: typed.filter(([, p]) => auth.permissions.has(p)).map(([t]) => t) };
}

/** preHandler xem chứng từ: có documents:read, hoặc có quyền xem của ít nhất một loại chứng từ đã đăng ký. */
export function requireDocumentRead() {
  return async (req: FastifyRequest): Promise<void> => {
    const auth = req.auth;
    if (!auth) throw Errors.unauthorized();
    if (auth.permissions.has('documents:read') || documentTypesWith('read').some(([, p]) => auth.permissions.has(p))) return;
    throw Errors.forbidden('Không có quyền documents:read');
  };
}

/** Phiếu `id` thuộc loại người này không được xem → 404 (không lộ phiếu có tồn tại). */
async function assertReadable(auth: AuthContext, id: string): Promise<void> {
  const ev = await db.selectFrom('accounting_events').select('doc_type').where('tenant_id', '=', auth.tenantId).where('id', '=', id).executeTakeFirst();
  if (ev && !canDocument(auth, ev.doc_type, 'read')) throw Errors.notFound('chứng từ');
}

export function requireDocumentScope(docsOf: (req: FastifyRequest) => readonly unknown[]) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const auth = req.auth;
    if (!auth) throw Errors.unauthorized();
    const docs = docsOf(req);
    if (!docs.length) return requireScope('documents:write', () => [])(req, reply);
    const groups = new Map<Permission, unknown[]>();
    for (const d of docs) {
      const p = documentPermissionOf(d && typeof d === 'object' ? (d as { docType?: unknown }).docType : undefined);
      groups.set(p, [...(groups.get(p) ?? []), d]);
    }
    if ([...groups.keys()].every((p) => auth.permissions.has(p))) return;
    for (const [p, ds] of groups) await requireScope(p, (r) => branchesOfDocs(r, ds))(req, reply);
  };
}

async function branchesOfDocs(req: FastifyRequest, docs: readonly unknown[]): Promise<AuthzResourceContext[]> {
  const auth = authOf(req);
  const codes = docs.map((d) => (d && typeof d === 'object' && typeof (d as { branchCode?: unknown }).branchCode === 'string' ? (d as { branchCode: string }).branchCode.trim() : ''));
  const wanted = [...new Set(codes.filter(Boolean))];
  const rows = wanted.length
    ? await db.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', auth.tenantId).where('code', 'in', wanted).execute()
    : [];
  const idOf = new Map(rows.map((b) => [b.code, String(b.id)]));
  const out: AuthzResourceContext[] = [];
  for (const [i, d] of docs.entries()) {
    const branchId = codes[i] ? idOf.get(codes[i]!) : undefined;
    if (!branchId) { out.push({}); continue; }
    const doc = d as { docType?: unknown; lines?: unknown };
    const lines = STOCK_DOC_TYPES.has(String(doc.docType)) && Array.isArray(doc.lines) ? doc.lines : null;
    if (!lines) { out.push({ type: 'document', branchId }); continue; }
    const whCodes = new Set<string>();
    for (const l of lines) {
      const c = l && typeof l === 'object' && typeof (l as { warehouseCode?: unknown }).warehouseCode === 'string' ? (l as { warehouseCode: string }).warehouseCode.trim() : '';
      whCodes.add(c || (await defaultWarehouseOf(db, auth.tenantId, { id: branchId })));
    }
    whCodes.delete('');
    const whs = whCodes.size
      ? await db.selectFrom('warehouses').select(['id', 'code']).where('tenant_id', '=', auth.tenantId).where('branch_id', '=', branchId).where('code', 'in', [...whCodes]).execute()
      : [];
    // Kho không thuộc chi nhánh của phiếu → vị trí rỗng (đóng an toàn); chi nhánh chưa khai kho → chỉ chi nhánh.
    if (whs.length < whCodes.size) { out.push({}); continue; }
    if (!whs.length) { out.push({ type: 'document', branchId }); continue; }
    for (const w of whs) out.push({ type: 'document', branchId, warehouseId: String(w.id) });
  }
  return out;
}
