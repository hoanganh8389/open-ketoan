// @bizcity-layer D modules/mua-hang
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: API AI nhận diện hợp đồng + màn HT21 Cấu hình AI (kết nối, mẫu học, lịch sử) (đóng góp)
/**
 *   GET  /api/v1/ai/trang-thai                 AI đã bật chưa, đã có khoá chưa, lượt đã dùng / giới hạn tháng (nút nhận diện đọc)
 *   GET  /api/v1/ai/cau-hinh                   cấu hình + khoá đã đặt chưa (không bao giờ trả khoá)
 *   PUT  /api/v1/ai/cau-hinh                   lưu cấu hình; apiKey = chuỗi (đặt) | null (xoá) | bỏ trống (giữ)
 *   POST /api/v1/ai/thu-ket-noi                gọi thử AI một câu ngắn, báo mô hình + thời gian
 *   POST /api/v1/ai/hop-dong/nhan-dien         đọc bản scan → JSON hop_dong_ai@1 + gợi ý khớp (KHÔNG ghi hợp đồng)
 *   GET  /api/v1/ai/tien-do/:ma                tiến độ lượt đọc đang chạy của chính người bấm (hợp đồng, chính sách, hoá đơn)
 *   POST /api/v1/ai/nhat-ky/:id/ap-dung        ghi nhận kết quả đã áp vào hợp đồng nào
 *   POST /api/v1/ai/hop-dong/gan               gắn văn bản rời đã nhận diện (phụ lục, thông báo) vào hợp đồng gốc
 *   GET  /api/v1/ai/nhat-ky                    lịch sử nhận diện (JSONL)
 *   GET  /api/v1/ai/nhat-ky/:id                một lượt: JSON kết quả + gợi ý
 *   GET  /api/v1/ai/mau-hoc                    mẫu học
 *   PUT  /api/v1/ai/mau-hoc                    thêm / sửa mẫu học (tắt = isActive false; không xoá)
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { defineAction, mountActions, sameTx, type AnyActionDef } from '@bizcity/platform/core/actions';
import { db } from '../../../db/client.js';
import { authOf, requireAuthenticated, requirePermission } from '../../../core/auth.js';
import { ok } from '../../../core/http.js';
import { writeAudit } from '../../../core/audit.js';
import { perm } from '../../../modules/access/permissions.js';
import { CAU_HINH_MAC_DINH, cauHinhInput, docCauHinh, layKetNoi, luuCauHinh, trangThaiKhoa } from './cau-hinh.js';
import { goiAi } from './nha-cung-cap.js';
import { KHUNG } from './khung-hop-dong.js';
import { chiTiet, daDungThang, ganVaoHopDong, ghiApDung, goiYMauHoc, lichSu, nhanDienHopDong, nhanDienInput } from './nhan-dien.js';
import { dsMauHoc, luuMauHoc, mauHocObject } from './mau-hoc.js';
import { Errors } from '../../../core/errors.js';
import { docTienDo, voiTienDo } from './tien-do.js';

const tags = ['AI nhận diện'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);

export async function aiRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const xem = requirePermission(perm('mua-hang:ai-read'));
  const nhan = requirePermission(perm('mua-hang:ai-recognize'));

  r.get('/api/v1/ai/trang-thai', { preHandler: nhan, schema: { tags, summary: 'AI nhận diện đã sẵn sàng chưa (bật, có khoá), lượt đã dùng trong tháng' },
    handler: async (req) => {
      const a = authOf(req);
      const cfg = await docCauHinh(db, a.tenantId);
      const khoa = await trangThaiKhoa(db, a.tenantId, a.actorName);
      return ok({ batDat: cfg.batDat, coKhoa: khoa.set, nhaCungCap: cfg.nhaCungCap, moHinh: cfg.moHinh, gioiHanMb: cfg.gioiHanMb, gioiHanThang: cfg.gioiHanThang, daDungThang: await daDungThang(a.tenantId), khung: KHUNG });
    } });
  // Không cần quyền riêng: chỉ trả lượt do chính người đăng nhập bấm (khoá theo đơn vị + người), hoá đơn và hợp đồng dùng chung
  r.get('/api/v1/ai/tien-do/:ma', { preHandler: requireAuthenticated(), schema: { tags, summary: 'Tiến độ lượt đọc bằng AI của chính người gọi (null = chưa bắt đầu / đã hết hạn)', params: z.object({ ma: z.string().regex(/^[A-Za-z0-9-]{8,64}$/) }) },
    handler: async (req) => { const a = authOf(req); return ok(docTienDo(a.tenantId, a.actor, req.params.ma)); } });
  r.get('/api/v1/ai/cau-hinh', { preHandler: xem, schema: { tags, summary: 'Cấu hình AI + tình trạng khoá (không trả giá trị khoá)' },
    handler: async (req) => {
      const a = authOf(req);
      return ok({ ...(await docCauHinh(db, a.tenantId)), khoa: await trangThaiKhoa(db, a.tenantId, a.actorName), macDinh: CAU_HINH_MAC_DINH, daDungThang: await daDungThang(a.tenantId), khung: KHUNG });
    } });
  r.get('/api/v1/ai/nhat-ky', { preHandler: xem, schema: { tags, summary: 'Lịch sử nhận diện (nhật ký JSONL)', querystring: z.object({ tu: day.optional(), den: day.optional(), trangThai: z.enum(['xong', 'loi']).optional(), nguoi: z.string().max(200).optional() }) },
    handler: async (req) => ok(await lichSu(authOf(req).tenantId, req.query)) });
  r.get('/api/v1/ai/nhat-ky/:id', { preHandler: xem, schema: { tags, summary: 'Một lượt nhận diện: JSON kết quả + gợi ý khớp', params: z.object({ id: z.string().min(1).max(100) }) },
    handler: async (req) => { const a = authOf(req); return ok(await chiTiet(db, a.tenantId, req.params.id)); } });
  r.get('/api/v1/ai/mau-hoc/goi-y', { preHandler: xem, schema: { tags, summary: 'Gợi ý mẫu học: các lần người dùng sửa ô AI đọc sai, gom theo đối tác × loại văn bản' },
    handler: async (req) => ok(await goiYMauHoc(db, authOf(req).tenantId)) });
  r.get('/api/v1/ai/mau-hoc', { preHandler: xem, schema: { tags, summary: 'Mẫu học của AI' },
    handler: async (req) => ok(await dsMauHoc(db, authOf(req).tenantId)) });

  mountActions(app, aiActions);
}

const aiActions: AnyActionDef[] = [
  defineAction({
    id: 'mua-hang.ai.cau-hinh', title: 'Lưu cấu hình AI (nhà cung cấp, mô hình, giới hạn) và đặt / xoá khoá API', tags,
    get permission() { return perm('mua-hang:ai-config-update'); }, effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    // Trường khoá tên apiKey: nền tự che khi ghi bằng chứng / lưu phản hồi gửi lặp (redactSecrets) — không đặt tên tiếng Việt
    input: z.object({ cauHinh: cauHinhInput, apiKey: z.string().max(4000).nullish() }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/ai/cau-hinh' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'ai_cau_hinh', objectId: () => 'ai' },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      return sameTx(ctx.data.tx, async (trx) => {
        const out = await luuCauHinh(trx, a.tenantId, a.actorName, input.cauHinh, input.apiKey);
        await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: 'ai.cau_hinh', objectType: 'ai_cau_hinh', objectId: 'ai', before: out.truoc, after: { ...out.sau, khoa: out.doiKhoa } });
        return { ok: true, khoa: out.doiKhoa };
      });
    },
  }),
  defineAction({
    id: 'mua-hang.ai.thu-ket-noi', title: 'Gọi thử AI bằng cấu hình đang lưu', tags,
    get permission() { return perm('mua-hang:ai-config-update'); }, effect: 'write', sideEffects: ['external'], idempotency: 'natural',
    input: z.object({}), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/ai/thu-ket-noi' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'ai_cau_hinh', objectId: () => 'ai' },
    handler: async (ctx) => {
      const a = ctx.legacyAuth;
      const { cfg, ketNoi } = await layKetNoi(ctx.data.tx, a.tenantId, a.actorName);
      const kq = await goiAi(ketNoi, { heThong: 'Trả lời đúng một đối tượng JSON.', noiDung: 'Trả về {"ok": true, "loi_chao": "<một câu chào ngắn tiếng Việt>"}', tep: [], moHinh: cfg.moHinh, mucSuyNghi: 'low', toiDaToken: 2000 });
      return { ok: true, moHinh: kq.moHinh, ms: kq.ms, tokenVao: kq.tokenVao, tokenRa: kq.tokenRa, traLoi: kq.text.slice(0, 300) };
    },
  }),
  defineAction({
    id: 'mua-hang.ai.nhan-dien-hop-dong', title: 'Nhận diện hợp đồng từ bản scan / ảnh / PDF bằng AI → đề xuất (không ghi hợp đồng)', tags,
    get permission() { return perm('mua-hang:ai-recognize'); }, effect: 'write', sideEffects: ['external'], idempotency: 'natural',
    input: nhanDienInput, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/ai/hop-dong/nhan-dien', bodyLimit: 40 * 1024 * 1024 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'ai_nhan_dien' },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      return voiTienDo(a.tenantId, a.actor, input.maTienDo, (bao) => nhanDienHopDong(ctx.data.tx, a.tenantId, { id: a.actor, name: a.actorName }, input, bao));
    },
  }),
  defineAction({
    id: 'mua-hang.ai.ap-dung', title: 'Ghi nhận kết quả nhận diện đã áp vào hợp đồng', tags,
    get permission() { return perm('mua-hang:ai-recognize'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ id: z.string().min(1).max(100), hopDong: z.string().trim().min(1).max(64), apVao: z.array(z.string().max(60)).max(60).default([]),
      suaLai: z.array(z.object({ truong: z.string().max(200), aiDoc: z.string().max(1000), dungLa: z.string().max(1000) })).max(100).default([]) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/ai/nhat-ky/:id/ap-dung' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'ai_nhan_dien', objectId: (i) => i.id },
    handler: async (ctx, input) => { const a = ctx.legacyAuth; return ghiApDung(a.tenantId, { id: a.actor, name: a.actorName }, input.id, input.hopDong, input.apVao, input.suaLai); },
  }),
  defineAction({
    id: 'mua-hang.ai.gan-hop-dong', title: 'Gắn văn bản rời đã nhận diện (phụ lục, thông báo chương trình, báo giá) vào hợp đồng gốc', tags,
    get permission() { return perm('mua-hang:ai-recognize'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ id: z.string().min(1).max(100), hopDong: z.string().trim().min(1).max(64) }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/ai/hop-dong/gan' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'contract', objectId: (i) => i.hopDong },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      return sameTx(ctx.data.tx, async (trx) => {
        const out = await ganVaoHopDong(trx, a.tenantId, { id: a.actor, name: a.actorName }, input.id, input.hopDong);
        await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: 'contract.ai_attach', objectType: 'contract', objectId: input.hopDong, after: { nhanDien: input.id } });
        return out;
      });
    },
  }),
  defineAction({
    id: 'mua-hang.ai.mau-hoc', title: 'Thêm / sửa mẫu học của AI (tắt = ngừng dùng)', tags,
    get permission() { return perm('mua-hang:ai-config-update'); }, effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: mauHocObject, output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/ai/mau-hoc' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'ai_mau_hoc', objectId: (i) => i.id ?? 'moi' },
    handler: async (ctx, input) => {
      const a = ctx.legacyAuth;
      if (!input.goiY && !input.suaLai.length) throw Errors.validation('Nhập gợi ý cho AI hoặc ít nhất một lần sửa lại');
      return sameTx(ctx.data.tx, async (trx) => {
        const out = await luuMauHoc(trx, a.tenantId, a.actorName, input);
        await writeAudit(trx, { tenantId: a.tenantId, actor: a.actor, action: input.id ? 'ai.mau_hoc.sua' : 'ai.mau_hoc.them', objectType: 'ai_mau_hoc', objectId: out.id, before: out.truoc ?? undefined, after: input });
        return { id: out.id };
      });
    },
  }),
];
