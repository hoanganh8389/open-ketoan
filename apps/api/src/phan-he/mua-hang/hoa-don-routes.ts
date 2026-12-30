// @bizcity-layer D modules/mua-hang
/**
 * API Hoá đơn đầu vào của NCC (MH22) — hợp đồng: docs/api/14-mua-hang.md § Hoá đơn NCC.
 *   GET    /api/v1/purchase/invoices                 danh sách + tình trạng (chưa nhận diện / chưa có phiếu / lệch / khớp)
 *   GET    /api/v1/purchase/invoices/:id             một hoá đơn + gợi ý mã + phiếu nhập cùng số + đối soát
 *   GET    /api/v1/purchase/invoices/:id/related     chuỗi hoá đơn liên quan: gốc → thay thế / điều chỉnh (truy vết)
 *   POST   /api/v1/purchase/invoices                 thêm (trùng NCC × ký hiệu × số → 409)
 *   PUT    /api/v1/purchase/invoices/:id             sửa (đã huỷ → 409)
 *   POST   /api/v1/purchase/invoices/:id/cancel      huỷ (bắt buộc lý do) — chứng từ không xoá
 *   POST   /api/v1/purchase/invoices/prepare         hoá đơn đọc được (Excel / API) → chuẩn hoá + nhận diện + báo trùng (không lưu)
 *   POST   /api/v1/purchase/invoices/import          ghi nhiều hoá đơn (trùng bỏ qua)
 *   GET    /api/v1/purchase/invoices/scan/config     đọc hoá đơn bằng AI dùng được chưa (Cấu hình AI HT21)
 *   POST   /api/v1/purchase/invoices/ai/doc · ai/ghi · ai/gan-tep   đọc PDF / ảnh bằng AI → xem lại → ghi / đính tệp
 *   POST   /api/v1/purchase/invoices/scan            gửi ảnh / PDF sang dịch vụ đọc hoá đơn → xem trước như prepare
 *   POST   /api/v1/purchase/invoices/ingest-xml      nhận hoá đơn điện tử XML kèm tệp gốc (màn MH22, cầu nối)
 *   GET    /api/v1/purchase/invoices/bridge/whoami   khoá API này thuộc đơn vị nào (cầu nối kiểm trước khi đẩy)
 *   POST   /api/v1/purchase/invoices/bridge/heartbeat cầu nối báo tình trạng sau mỗi lượt
 *   GET    /api/v1/purchase/invoices/bridge/status   tình trạng cầu nối mới nhất (MH22)
 *   GET    /api/v1/purchase/invoices/buyer-tax-codes danh sách MST nhận hoá đơn + gợi ý (MH22)
 *   PUT    /api/v1/purchase/invoices/buyer-tax-codes lưu danh sách MST nhận hoá đơn
 *   GET    /api/v1/purchase/invoices/posting-options tuỳ chọn lập chứng từ từ hoá đơn (MH22)
 *   PUT    /api/v1/purchase/invoices/posting-options lưu tuỳ chọn lập chứng từ
 *   POST   /api/v1/purchase/invoices/:id/mark        đánh dấu đã hạch toán / đổi phân loại mua hàng – dịch vụ
 *   GET    /api/v1/purchase/invoice-aliases          bảng nhận diện mã NCC (dữ liệu học)
 *   DELETE /api/v1/purchase/invoice-aliases/:id      xoá một cách ghi đã học (nhật ký ghi đủ nội dung)
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { ParsedInvoice } from '@bizcity/mua-hang-domain';
import { db } from '../../db/client.js';
import { authOf, requireAuthenticated, requirePermission } from '../../core/auth.js';
import { perm } from '../../modules/access/permissions.js';
import { coMotTrong } from '../../modules/access/quyen-chi-nhanh.js';
import { idParamSchema, ok } from '../../core/http.js';
import { listDocs } from './store.js';
import { listPolicies } from './store.js';
import {
  cancelInvoice, deleteAlias, getInvoice, importInvoices, invoiceInputSchema, listAliases, listInvoices, parsedInvoiceSchema, prepareInvoices, saveInvoice,
} from './hoa-don.js';
import { ingestInvoiceXml, ingestXmlSchema } from './hoa-don-xml.js';
import { lienQuanHoaDon } from './lien-quan-hoa-don.js';
import { dsHoaDonThayThe, goiYThayDoi, xuLyThayThe } from './hoa-don-thay-the.js';
import { banSaoDieuChinh, purchaseService } from './service.js';
import { bridgeStatus, heartbeatSchema, recordHeartbeat, whoami } from './cau-noi.js';
import { chuanDanhSach, goiYMst, luuMstNhan, MAX_MST_NHAN, mstNhan } from './mst-nhan-hoa-don.js';
import { logEvents } from './log.js';
import { capMaTamHoaDon, danhDauHoaDon, danhDauSchema, docTuyChon, luuTuyChon, tuyChonSchema } from './xu-ly-hoa-don.js';
import { danhSach as dsHangNcc, deNghi, deNghiSchema, duyet as duyetGhep, ghepDongHoaDon, ghepDongSchema, tuChoi, tuChoiSchema } from './ghep-ma.js';
import { Errors } from '../../core/errors.js';
import { docCauHinh, trangThaiKhoa } from './ai/cau-hinh.js';
import { voiTienDo } from './ai/tien-do.js';
import { chuanBiTheoMst, docHoaDonAi, docHoaDonInput, ganTepHoaDon, ganTepInput, ghiHoaDonAi, ghiHoaDonAiInput, ghiTheoMst, ghiTheoMstInput } from './ai/hoa-don-ai.js';
import { defineAction, mountActions, type AnyActionDef, sameTx } from '@bizcity/platform/core/actions';

const tags = ['Mua hàng — Hoá đơn NCC'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): trợ giúp dời ra cấp tệp để action dùng chung
// [2026-12-07 Nguyễn Văn Thủy] thêm chứng từ Mua dịch vụ: hoá đơn dịch vụ đã lập chứng từ hiện "Đã lập" (tài liệu 43 bước A) (đóng góp)
const invoiceCtx = async (tenantId: string, partnerCode?: string) => ({
  docs: [...await listDocs(db, tenantId, { kind: 'receipt', partnerCode }), ...await listDocs(db, tenantId, { kind: 'cost', partnerCode })], policies: await listPolicies(db, tenantId),
});

export async function invoiceRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  // [2026-12-29 01:57 PM Nguyễn Văn Thủy] QUYEN-API-MH — hoá đơn đầu vào (MH22) gác bằng quyền phân hệ Hoá đơn NCC; cầu nối (khoá API máy) giữ quyền lõi (đóng góp)
  const read = coMotTrong(perm('mua-hang:supplier-invoice-read'), perm('mua-hang:document-read'));
  // [2026-12-30 09:17 AM Nguyễn Văn Thủy] VFER-D1 — route đọc khai [requireAuthenticated(), read] như GET /purchase/invoices (SC-API-3 nhận được lớp gác) (đóng góp)
  const write = requirePermission(perm('mua-hang:supplier-invoice-update'));
  const mayCauNoi = requirePermission('documents:write');

  // [2026-12-04 11:00 PM Nguyễn Văn Thủy] HD — hàng NCC chưa ghép / chờ duyệt / đã ghép + tồn còn dưới mã tạm (đóng góp)
  r.get('/api/v1/purchase/provisional-items', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Hàng NCC chưa ghép mã (mã tạm) — tồn, đề nghị ghép, đã ghép', querystring: z.object({ status: z.enum(['cho_ghep', 'cho_duyet', 'da_ghep']).optional() }) },
    handler: async (req) => ok(await dsHangNcc(db, authOf(req).tenantId, req.query.status)) });
  // [2026-12-27 07:45 AM Nguyễn Văn Thủy] HT12-CHUAN — danh sách hoá đơn NCC dùng ở MH22, MH31 (đối chiếu) và form phiếu mua: gác theo quyền của các màn đó (đóng góp)
  r.get('/api/v1/purchase/invoices', { preHandler: [requireAuthenticated(), coMotTrong(perm('mua-hang:supplier-invoice-read'), perm('mua-hang:invoice-match-read'), perm('mua-hang:document-read'))], schema: { tags, summary: 'Hoá đơn NCC + tình trạng đối soát', querystring: z.object({ partnerCode: z.string().optional(), from: day.optional(), to: day.optional(), status: z.enum(['active', 'cancelled']).optional() }) },
    handler: async (req) => { const a = authOf(req); const c = await invoiceCtx(a.tenantId, req.query.partnerCode); return ok(await listInvoices(db, a.tenantId, c.docs, c.policies, req.query)); } });
  // [2026-11-23 11:20 AM Nguyễn Văn Thủy] MH22 — cầu nối hoá đơn hỏi khoá thuộc công ty nào, MH22 đọc tình trạng cầu nối (đóng góp)
  r.get('/api/v1/purchase/invoices/bridge/whoami', { preHandler: mayCauNoi, schema: { tags, summary: 'Khoá API này thuộc đơn vị nào (mã, tên, MST) — cầu nối so với công ty trước khi đẩy' },
    handler: async (req) => { const a = authOf(req); return ok(await whoami(db, a.tenantId, a.actorName)); } });
  // [2026-11-23 01:50 PM Nguyễn Văn Thủy] MH22 — MST nhận hoá đơn: danh sách đang áp + gợi ý từ đơn vị, chi nhánh, hoá đơn đã nhận (đóng góp)
  r.get('/api/v1/purchase/invoices/buyer-tax-codes', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'MST nhận hoá đơn đầu vào: danh sách đã cấu hình, đang áp và gợi ý' },
    handler: async (req) => { const a = authOf(req); return ok({ ...(await mstNhan(db, a.tenantId)), suggestions: await goiYMst(db, a.tenantId) }); } });
  r.get('/api/v1/purchase/invoices/bridge/status', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Tình trạng cầu nối hoá đơn mới nhất theo máy × công ty × kết nối' },
    handler: async (req) => ok(await bridgeStatus(authOf(req).tenantId)) });
  // [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — đọc hoá đơn bằng AI dùng chung Cấu hình AI (HT21): đã bật + đã đặt khoá thì dùng được (đóng góp)
  r.get('/api/v1/purchase/invoices/scan/config', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Đọc hoá đơn bằng AI dùng được chưa (theo Cấu hình AI HT21)' },
    handler: async (req) => { const a = authOf(req); const cfg = await docCauHinh(db, a.tenantId); const khoa = await trangThaiKhoa(db, a.tenantId, a.actorName);
      return ok({ configured: cfg.batDat && khoa.set, lyDo: !cfg.batDat ? 'Chưa bật AI ở Hệ thống › Cấu hình AI (HT21)' : !khoa.set ? 'Chưa đặt khoá API ở Hệ thống › Cấu hình AI (HT21)' : '' }); } });
  // [2026-12-02 04:10 PM Nguyễn Văn Thủy] MH22 — truy vết hoá đơn thay thế / điều chỉnh (đóng góp)
  // [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — tuỳ chọn lập chứng từ từ hoá đơn (đóng góp)
  r.get('/api/v1/purchase/invoices/posting-options', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Tuỳ chọn lập chứng từ từ hoá đơn đầu vào' }, handler: async (req) => ok(await docTuyChon(db, authOf(req).tenantId)) });
  // [2026-12-03 06:00 PM Nguyễn Văn Thủy] MH22 — ngày hoá đơn mới nhất: màn mở lần đầu tự chọn kỳ có hoá đơn, không mở ra bảng trống (đóng góp)
  r.get('/api/v1/purchase/invoices/latest-date', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Ngày hoá đơn đầu vào mới nhất (để chọn kỳ mặc định)' },
    handler: async (req) => { const x = await db.selectFrom('supplier_invoices').select((eb) => eb.fn.max('invoice_date').as('d')).where('tenant_id', '=', authOf(req).tenantId).executeTakeFirst();
      const d = x?.d as unknown; return ok({ date: d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : d ? String(d).slice(0, 10) : null }); } });
  // [2026-12-13 Nguyễn Văn Thủy] MH22 — hoá đơn thay thế / điều chỉnh: danh sách (cảnh báo chưa xử lý, màn báo cáo) + gợi ý thay đổi so với phiếu nhập (đóng góp)
  r.get('/api/v1/purchase/invoices/thay-the', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Hoá đơn thay thế / điều chỉnh: hoá đơn gốc → phiếu nhập giữ hoá đơn gốc → đã đưa hoá đơn mới vào phiếu chưa', querystring: z.object({ from: z.string().optional(), to: z.string().optional() }) },
    handler: async (req) => ok(await dsHoaDonThayThe(db, authOf(req).tenantId, { from: req.query.from || undefined, to: req.query.to || undefined })) });
  r.get('/api/v1/purchase/invoices/:id/goi-y-thay-doi', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Đối soát hoá đơn thay thế / điều chỉnh với dòng phiếu nhập (gợi ý sửa, không tự sửa)', params: idParamSchema, querystring: z.object({ receiptId: z.string().regex(/^[1-9][0-9]*$/) }) },
    handler: async (req) => ok(await goiYThayDoi(db, authOf(req).tenantId, req.params.id, req.query.receiptId)) });
  r.get('/api/v1/purchase/invoices/:id/related', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Chuỗi hoá đơn liên quan: gốc → thay thế / điều chỉnh, kể cả hoá đơn gốc chưa có trên phần mềm', params: idParamSchema },
    handler: async (req) => ok(await lienQuanHoaDon(db, authOf(req).tenantId, req.params.id)) });
  r.get('/api/v1/purchase/invoices/:id', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Một hoá đơn NCC + gợi ý mã + đối soát phiếu nhập', params: idParamSchema },
    handler: async (req) => { const a = authOf(req); const inv = await db.selectFrom('supplier_invoices').select('partner_code').where('tenant_id', '=', a.tenantId).where('id', '=', req.params.id).executeTakeFirst(); const c = await invoiceCtx(a.tenantId, inv?.partner_code ?? '-'); return ok(await getInvoice(db, a.tenantId, req.params.id, c.docs, c.policies)); } });

  r.get('/api/v1/purchase/invoice-aliases', { preHandler: [requireAuthenticated(), read], schema: { tags, summary: 'Bảng nhận diện mã hàng NCC (dữ liệu học)', querystring: z.object({ partnerCode: z.string().optional() }) },
    handler: async (req) => ok(await listAliases(db, authOf(req).tenantId, req.query.partnerCode)) });
  mountActions(app, hoaDonRoutesWriteActions);
  mountActions(app, hoaDonRoutesMoreWriteActions);
}

// [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export const hoaDonRoutesWriteActions: AnyActionDef[] = [
  // [2026-12-13 Nguyễn Văn Thủy] MH22 — Xử lý hoá đơn thay thế / điều chỉnh vào phiếu nhập cũ: bỏ ghi sổ phiếu (nếu đã ghi sổ), thay / thêm hoá đơn; ngày hạch toán giữ nguyên (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.xu-ly-thay-the', title: 'Đưa hoá đơn thay thế / điều chỉnh vào phiếu nhập cũ (bỏ ghi sổ phiếu, thay hoá đơn; phiếu về nháp chờ sửa)', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema.extend({ receiptId: z.string().regex(/^[1-9][0-9]*$/) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/:id/xu-ly-thay-the' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth;
      return await sameTx(trx, (trx) => xuLyThayThe(trx, a, input.id, input.receiptId, {
        dieuChinh: (goc, doc, reason) => purchaseService.saveIn(trx as never, a, { ...banSaoDieuChinh(goc, reason), invoices: doc.invoices, invoice: undefined }),
        luu: (doc, id) => purchaseService.saveIn(trx as never, a, doc, id),
      }));
    },
  }),
  defineAction({
    id: 'mua-hang.invoice.create', title: 'Thêm hoá đơn NCC', tags,
    get permission() { return perm('mua-hang:supplier-invoice-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
    input: invoiceInputSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth; return await sameTx(trx, (trx) => saveInvoice(trx, a.tenantId, a.actorName, input)); },
  }),
  defineAction({
    id: 'mua-hang.invoice.update', title: 'Sửa hoá đơn NCC', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: (invoiceInputSchema).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/invoices/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const { id: _id, ...reqBody } = input;
      const trx = ctx.data.tx; const a = ctx.legacyAuth; return await sameTx(trx, (trx) => saveInvoice(trx, a.tenantId, a.actorName, reqBody, input.id)); },
  }),
  defineAction({
    id: 'mua-hang.invoice.cancel', title: 'Huỷ hoá đơn NCC (bắt buộc lý do)', tags,
    get permission() { return perm('mua-hang:supplier-invoice-cancel'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: (z.object({ reason: z.string().trim().min(3, 'Ghi lý do huỷ') })).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/:id/cancel' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const { id: _id, ...reqBody } = input;
      const trx = ctx.data.tx; const a = ctx.legacyAuth; await sameTx(trx, (trx) => cancelInvoice(trx, a.tenantId, a.actorName, input.id, reqBody.reason)); return { id: input.id }; },
  }),
  // [2026-12-04 11:00 PM Nguyễn Văn Thủy] HD — phiếu ghép mã hàng NCC: đề nghị → người khác duyệt (chuyển tồn mã tạm sang mã mình) / từ chối (docs/nghiep-vu/39 GĐ3, 0207–0208) (đóng góp)
  defineAction({
    id: 'mua-hang.provisional-item.propose', title: 'Đề nghị ghép hàng NCC chưa ghép vào mã mình', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: deNghiSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/provisional-items/:id/propose' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'item_mapping', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => { const { id, ...b } = input; const a = ctx.legacyAuth; return await sameTx(ctx.data.tx, (trx) => deNghi(trx, a.tenantId, a.actor, String(id), b)); },
  }),
  defineAction({
    id: 'mua-hang.provisional-item.approve', title: 'Duyệt ghép mã hàng NCC: ghi đã học, chuyển tồn mã tạm sang mã mình', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/provisional-items/:id/approve' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'item_mapping', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => await sameTx(ctx.data.tx, (trx) => duyetGhep(trx, ctx.legacyAuth, String(input.id))),
  }),
  defineAction({
    id: 'mua-hang.provisional-item.reject', title: 'Từ chối đề nghị ghép mã hàng NCC', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: tuChoiSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/provisional-items/:id/reject' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'item_mapping', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => { const { id, ...b } = input; const a = ctx.legacyAuth; return await sameTx(ctx.data.tx, (trx) => tuChoi(trx, a.tenantId, a.actor, String(id), b)); },
  }),
  // [2026-12-07 Nguyễn Văn Thủy] VD — màn rà soát lập chứng từ: ghép mã các dòng hoá đơn (phiếu ghép mã, tạm tự duyệt) (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.map-lines', title: 'Ghép mã mình cho các dòng hoá đơn NCC (phiếu ghép mã, duyệt)', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents', 'masterdata', 'ledger'], idempotency: 'natural',
    input: ghepDongSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/:id/ghep-dong' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => { const { id, ...b } = input; return await sameTx(ctx.data.tx, (trx) => ghepDongHoaDon(trx, ctx.legacyAuth, String(id), b)); },
  }),
  // [2026-12-04 07:45 PM Nguyễn Văn Thủy] HD — cấp mã tạm hàng NCC cho dòng chưa ghép mã trước khi lập phiếu nhập (docs/nghiep-vu/39) (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.provisional-items', title: 'Cấp mã tạm hàng NCC cho dòng hoá đơn chưa ghép mã', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/:id/ma-tam' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth; return await sameTx(trx, (trx) => capMaTamHoaDon(trx, a.tenantId, a.actorName, String(input.id))); },
  }),
  // [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — đánh dấu đã hạch toán / phân loại; lưu tuỳ chọn lập chứng từ (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.mark', title: 'Đánh dấu hoá đơn đã hạch toán / đổi phân loại mua hàng – dịch vụ', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: danhDauSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/:id/mark' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const { id, ...body } = input;
      const trx = ctx.data.tx; const a = ctx.legacyAuth; return await sameTx(trx, (trx) => danhDauHoaDon(trx, a.tenantId, a.actorName, String(id), body)); },
  }),
  defineAction({
    id: 'mua-hang.invoice.posting-options', title: 'Lưu tuỳ chọn lập chứng từ từ hoá đơn đầu vào', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: tuyChonSchema, output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/invoices/posting-options' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'settings' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth; return await sameTx(trx, (trx) => luuTuyChon(trx, a.tenantId, a.actorName, input)); },
  }),
  defineAction({
    id: 'mua-hang.invoice.prepare', title: 'Chuẩn hoá + nhận diện mã + báo trùng (không lưu)', tags,
    get permission() { return perm('mua-hang:supplier-invoice-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({ partnerCode: z.string().default(''), invoices: z.array(parsedInvoiceSchema).min(1).max(500) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/prepare' }, mcp: false, ai: 'read' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      return await prepareInvoices(trx, ctx.legacyAuth.tenantId, input.partnerCode, input.invoices as ParsedInvoice[]);
    },
  }),
  defineAction({
    id: 'mua-hang.invoice.import', title: 'Ghi nhiều hoá đơn NCC (trùng bỏ qua)', tags,
    get permission() { return perm('mua-hang:supplier-invoice-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ invoices: z.array(invoiceInputSchema).min(1).max(500) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/import' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice' },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth; return await sameTx(trx, (trx) => importInvoices(trx, a.tenantId, a.actorName, input.invoices)); },
  }),
  // [2026-12-03 07:30 PM Nguyễn Văn Thủy] MH22 — Excel không chọn NCC: tìm / tạo NCC theo MST người bán từng hoá đơn (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.prepare-mst', title: 'Chuẩn hoá hoá đơn Excel, tìm NCC theo MST người bán từng hoá đơn (không lưu)', tags,
    get permission() { return perm('mua-hang:supplier-invoice-read'); }, effect: 'read', idempotency: 'none',
    input: z.object({ invoices: z.array(parsedInvoiceSchema).min(1).max(500) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/prepare-mst' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice' },
    handler: async (ctx, input) => chuanBiTheoMst(ctx.data.tx, ctx.legacyAuth.tenantId, input.invoices as never),
  }),
  defineAction({
    id: 'mua-hang.invoice.import-mst', title: 'Ghi hoá đơn Excel theo MST người bán: tạo NCC còn thiếu, trùng bỏ qua', tags,
    get permission() { return perm('mua-hang:supplier-invoice-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: ghiTheoMstInput, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/import-mst' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice' },
    handler: async (ctx, input) => { const a = ctx.legacyAuth; return sameTx(ctx.data.tx, (trx) => ghiTheoMst(trx, a.tenantId, a.actorName, input)); },
  }),
  defineAction({
    id: 'mua-hang.invoice-alias.delete', title: 'Xoá một cách ghi đã học', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'DELETE', path: '/api/v1/purchase/invoice-aliases/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice_alias', objectId: (i) => String(i.id) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth; await deleteAlias(trx, a.tenantId, a.actorName, input.id); return { deleted: true }; },
  }),
];

// [2026-11-03 08:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 5 (SC-ACT-1): route ghi qua defineAction — quyền, kiểm input, idempotency, giao dịch, bằng chứng do runtime; đường dẫn / thân yêu cầu / mã 201 như cũ.
// Mã cũ trong handler chạy trong giao dịch của action (sameTx); service tự mở giao dịch có bản *In.


export const hoaDonRoutesMoreWriteActions: AnyActionDef[] = [
  // [2026-11-23 01:50 PM Nguyễn Văn Thủy] MH22 — lưu danh sách MST nhận hoá đơn; nhật ký JSONL ghi trước / sau (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.buyer-tax-codes-save', title: 'Lưu danh sách MST nhận hoá đơn đầu vào', tags,
    description: 'MST gốc nhận mọi chi nhánh, MST có đuôi chỉ nhận đúng chi nhánh đó. Để trống = theo MST đơn vị (HT03). Hoá đơn đã nhận không đổi.',
    permission: 'settings:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({ taxCodes: z.array(z.string().max(30)).max(MAX_MST_NHAN * 2).describe('MST nhận hoá đơn; trống = theo MST đơn vị') }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/purchase/invoices/buyer-tax-codes' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'purchase' },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      const { list, loi } = chuanDanhSach(input.taxCodes);
      if (loi.length) throw Errors.validation(loi.join('; '));
      const kq = await luuMstNhan(ctx.data.tx, a.tenantId, list);
      await logEvents(a.tenantId, [{ event: 'invoice_buyer_tax_codes', docNo: '', user: a.actorName, data: kq }]);
      return { ...(await mstNhan(ctx.data.tx, a.tenantId)), suggestions: await goiYMst(ctx.data.tx, a.tenantId) };
    },
  }),
  // [2026-11-23 11:20 AM Nguyễn Văn Thủy] MH22 — cầu nối báo tình trạng sau mỗi lượt, ghi nhật ký vận hành JSONL (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.bridge-heartbeat', title: 'Cầu nối hoá đơn báo tình trạng', tags,
    description: 'Máy chạy cầu nối báo lần chạy gần nhất, lần tới, đang chạy hay tạm ngừng và số tờ. Ghi nhật ký vận hành, không đổi dữ liệu nghiệp vụ.',
    permission: 'documents:write', effect: 'write', sideEffects: ['external'], idempotency: 'natural',
    input: heartbeatSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/bridge/heartbeat' }, mcp: false, ai: 'deny' },
    handler: async (ctx, input) => recordHeartbeat(ctx.legacyAuth.tenantId, ctx.legacyAuth.actorName, input),
  }),
  // [2026-11-06 10:25 PM Nguyễn Văn Thủy] MH22 — nhận một hoá đơn điện tử XML kèm tệp gốc; từng hoá đơn một giao dịch để hoá đơn lỗi không kéo theo hoá đơn khác (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.ingest-xml', title: 'Nhận hoá đơn điện tử XML kèm tệp gốc', tags,
    description: 'Đọc XML, kiểm người mua, tìm hoặc tạo NCC theo MST, lưu hoá đơn. Trùng thì chỉ đính thêm tệp mới. Hoá đơn bị thay thế / huỷ không nhập.',
    get permission() { return perm('mua-hang:supplier-invoice-create'); }, effect: 'write', sideEffects: ['documents', 'masterdata'], idempotency: 'natural',
    input: ingestXmlSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/ingest-xml', bodyLimit: 24 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice', objectId: (_i, o) => (o as { invoiceId?: string } | undefined)?.invoiceId },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx; const a = ctx.legacyAuth; return await sameTx(trx, (trx) => ingestInvoiceXml(trx, a.tenantId, a.actor, a.actorName, input)); },
  }),
  // [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — đọc PDF / ảnh hoá đơn bằng AI → đề xuất; ghi (tạo NCC nếu cần, đính tệp gốc, lưu bản AI đọc); đính tệp vào hoá đơn đã có (đóng góp)
  defineAction({
    id: 'mua-hang.invoice.ai-doc', title: 'Đọc PDF / ảnh hoá đơn đầu vào bằng AI → đề xuất (chưa ghi)', tags,
    get permission() { return perm('mua-hang:ai-recognize'); }, effect: 'write', sideEffects: ['external'], idempotency: 'natural',
    input: docHoaDonInput, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/ai/doc', bodyLimit: 30 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice' },
    handler: async (ctx, input) => { const a = ctx.legacyAuth; return voiTienDo(a.tenantId, a.actor, input.maTienDo, (bao) => docHoaDonAi(ctx.data.tx, a.tenantId, { id: a.actor, name: a.actorName }, input, bao)); },
  }),
  defineAction({
    id: 'mua-hang.invoice.ai-ghi', title: 'Ghi hoá đơn đầu vào AI đọc (sau khi xem lại): tạo NCC nếu cần, đính tệp gốc', tags,
    get permission() { return perm('mua-hang:supplier-invoice-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: ghiHoaDonAiInput, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/ai/ghi', bodyLimit: 30 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice' },
    handler: async (ctx, input) => { const a = ctx.legacyAuth; return sameTx(ctx.data.tx, (trx) => ghiHoaDonAi(trx, a.tenantId, { id: a.actor, name: a.actorName }, input)); },
  }),
  defineAction({
    id: 'mua-hang.invoice.ai-gan-tep', title: 'Đính tệp PDF / ảnh vào hoá đơn đầu vào đã có', tags,
    get permission() { return perm('mua-hang:supplier-invoice-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: ganTepInput, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/purchase/invoices/ai/gan-tep', bodyLimit: 30 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'invoice' },
    handler: async (ctx, input) => { const a = ctx.legacyAuth; return sameTx(ctx.data.tx, (trx) => ganTepHoaDon(trx, a.tenantId, { id: a.actor, name: a.actorName }, input)); },
  }),
];
