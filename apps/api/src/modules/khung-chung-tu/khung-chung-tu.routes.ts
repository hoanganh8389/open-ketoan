// @bizcity-layer P documents
// [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — vùng việc + trao đổi của khung chứng từ chung (UAT74, UAT76, FR74, FR76); chủ chốt 27/12: ai xem được phiếu thì thấy và gửi được
/**
 * Khung chứng từ chung — phần dùng chung cho mọi loại phiếu đã có trong sổ chứng từ chung (`business_documents`):
 *   GET  /api/v1/chung-tu/vung-viec?docRef=   bước đang chờ, người làm được, tôi có làm được không, chứng từ liên quan, lời trao đổi
 *   POST /api/v1/chung-tu/trao-doi            ke-toan.document.discuss { docRef, body, branchCode? } — ghi chú vào Hoạt động của chứng từ (lõi), báo người được @nhắc
 *
 * Không có bảng riêng: lời trao đổi là hoạt động `note` của lõi (`documentSpine.note`); bước đang chờ và người làm được lấy từ bảng việc
 * (`documentPeople` + `accessFor`). Trao đổi không đổi trạng thái, phiên bản, sổ kế toán hay tồn kho.
 *
 * Quyền (chủ chốt 27/12): AI XEM ĐƯỢC PHIẾU — quyền xem của loại phiếu (`kho:transfer-read`, `quy:receipt-voucher-read`…; loại chưa có quyền
 * riêng thì `documents:read`) tính theo chi nhánh làm việc, và chi nhánh đó là một phía của phiếu. Không dùng `documents:write` của lõi:
 * quyền đó kéo theo quyền lập hoá đơn bán, thủ kho / cửa hàng không có.
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { documentSpine } from '@bizcity/platform/core/document-spine';
import { notifyMentions } from '@bizcity/platform/entity/collab';
import { actorNames } from '@bizcity/platform/entity/entity';
import { authOf, requirePermission, type AuthContext, type Permission } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { db, type Db } from '../../db/client.js';
import { defineAction, mountActions } from '../../core/actions.js';
import { workspaceWhere } from '@bizcity/module-sdk';
import { documents } from '../../core/documents.js';
import { perm } from '../access/permissions.js';
import { dangKyChiNhanhBanGhi, motMa } from '../access/quyen-chi-nhanh.js';
import { documentPeople } from '../access/document-people.js';
import { accessFor } from '../access/permission-routes.js';

const tags = ['Chứng từ dùng chung'];
const DOC_REF = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9_-]*:[^\s]{1,120}$/;
const docRef = z.string().regex(DOC_REF, 'docRef dạng <phân hệ>.<loại>:<mã>');

/** Quyền xem theo loại chứng từ của sổ chung (doc_type). Loại không có ở đây ⇒ quyền xem chung của lõi. */
const QUYEN_XEM: Record<string, string> = {
  'inventory.transfer': 'kho:transfer-read',
  'finance.receipt': 'quy:receipt-voucher-read',
  'finance.cash_payment': 'quy:payment-voucher-read',
  'finance.bank_receipt': 'quy:bank-credit-read',
  'finance.bank_payment': 'quy:bank-debit-read',
  'finance.customer_receipt': 'quy:customer-receipt-read',
  'finance.transfer': 'quy:fund-transfer-read',
};
// [2026-12-27 11:25 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3: phiếu mua (docRef mua-hang.document:) theo 0166 mang loại inventory.receipt / inventory.issue / inventory.exchange / finance.payment / purchase.* — trước chỉ bắt purchase.* nên phiếu nhập mua rơi về documents:read
/** Các quyền xem được một chứng từ (có một trong các quyền là xem được): phiếu mua (docRef `mua-hang.document:`) dùng quyền xem phiếu mua,
 *  phiếu xuất của mua hàng (`inventory.issue`: trả NCC, xuất hàng tặng) nhận thêm quyền xem phiếu trả NCC; còn lại theo loại; loại lạ ⇒ quyền xem chung của lõi. */
export function quyenXem(docType: string, ref = ''): Permission[] {
  if (ref.startsWith('mua-hang.document:') || docType.startsWith('purchase.')) {
    return docType === 'inventory.issue' ? [perm('mua-hang:purchase-voucher-read'), perm('mua-hang:supplier-return-read')] : [perm('mua-hang:purchase-voucher-read')];
  }
  const k = QUYEN_XEM[docType];
  return [k ? perm(k) : ('documents:read' as Permission)];
}

interface DauPhieu { doc_ref: string; doc_no: string; doc_type: string; status: string; branch_code: string; work_branch_code: string | null; title: string }

async function dauPhieu(tenantId: string, ref: string): Promise<DauPhieu | undefined> {
  return (await sql<DauPhieu>`
    SELECT doc_ref, doc_no, doc_type, status, branch_code, work_branch_code, title
      FROM business_documents WHERE tenant_id = ${tenantId} AND doc_ref = ${ref}`.execute(db)).rows[0];
}

/** Các phía của phiếu: chi nhánh của phiếu (+ chi nhánh làm việc); phiếu chuyển kho thêm kho xuất và kho nhận. */
async function cacPhia(tenantId: string, ref: string): Promise<string[]> {
  const d = await dauPhieu(tenantId, ref);
  if (!d) return [];
  const out = new Set([d.branch_code, d.work_branch_code].filter((x): x is string => !!x));
  const ck = /^kho\.transfer:(\d{1,18})$/.exec(ref);
  if (ck) {
    for (const c of motMa((await sql<{ c: string }>`
      SELECT unnest(ARRAY[from_branch_code, to_branch_code]) AS c FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${ck[1]}::bigint`.execute(db)).rows)) out.add(c);
  }
  return [...out];
}

// Gác chi nhánh của bản ghi: GET đọc được khi làm việc ở MỘT phía; trao đổi nêu chi nhánh làm việc ở `branchCode` (một phía của phiếu, kiểm ở dưới).
const traDocRef = async (t: string, _p: Readonly<Record<string, string>>, q?: unknown) => {
  const ref = (q as { docRef?: unknown } | undefined)?.docRef;
  return typeof ref === 'string' && DOC_REF.test(ref) ? cacPhia(t, ref) : [];
};
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/chung-tu\/vung-viec$/, tra: traDocRef, docMotPhia: traDocRef });

const coQuyen = (auth: AuthContext, ps: Permission[]): boolean => ps.some((p) => auth.permissions.has(p));

/** Đọc đầu phiếu và chặn người không xem được (404 phiếu lạ, 403 thiếu quyền xem hoặc phiếu ngoài các chi nhánh làm việc). */
async function phieuXemDuoc(auth: AuthContext, ref: string, chiNhanh?: string): Promise<DauPhieu> {
  const d = await dauPhieu(auth.tenantId, ref);
  if (!d) throw Errors.notFound(`chứng từ ${ref}`);
  const can = quyenXem(d.doc_type, ref);
  if (!coQuyen(auth, can)) throw Errors.forbidden(`Không xem được ${d.doc_no || ref}: cần quyền ${can.join(' hoặc ')}`);
  const phamVi = (auth as { branchScope?: readonly string[] | null }).branchScope ?? null;
  if (phamVi) {
    const phia = await cacPhia(auth.tenantId, ref);
    const trong = phia.filter((c) => phamVi.includes(c) && (!chiNhanh || c === chiNhanh));
    if (!trong.length) throw Errors.forbidden(`${d.doc_no || ref} thuộc ${phia.join(', ')} — ngoài chi nhánh bạn làm việc (${phamVi.join(', ')})`);
  }
  return d;
}

const userIdOf = (auth: AuthContext) => (auth.actor.startsWith('user:') ? auth.actor.slice(5) : null);

export interface BuocTiep { viec: string; ten: string; quyen: string; chiNhanh: string; nguoiLamDuoc: { userId: string; ten: string }[]; toiLamDuoc: boolean }
/**
 * Bước riêng của một loại phiếu (khoá = loại trong docRef, vd `kho.transfer`): phân hệ có luật bước / "ai làm được" chặt hơn bảng việc chung
 * (tách nhiệm, hạn mức, phạm vi tới kho) đăng ký ở đây — mã luật ở phân hệ, khung chỉ gọi (phân hệ → khung, không ngược chiều lớp).
 * Trả null ⇒ dùng bảng việc chung (`documentPeople`).
 */
export type BuocRieng = (auth: AuthContext, docRef: string) => Promise<BuocTiep | null>;
const BUOC_RIENG = new Map<string, BuocRieng>();
export function dangKyBuocRieng(loai: string, fn: BuocRieng): void { BUOC_RIENG.set(loai, fn); }

export interface VungViec {
  docRef: string; docNo: string; docType: string; status: string; branchCode: string;
  buocTiep: BuocTiep | null;
  lienQuan: { from: string; to: string; role: string }[];
  traoDoi: { luc: string; nguoi: string; ten: string; noiDung: string }[];
}

export async function vungViec(auth: AuthContext, ref: string): Promise<VungViec> {
  const d = await phieuXemDuoc(auth, ref);
  const [nguoi, lienKet, hoatDong] = await Promise.all([
    documentPeople(auth, ref, accessFor),
    documents.links(db, auth.tenantId, ref),
    documentSpine.activities(db, auth.tenantId, ref),
  ]);
  const ghiChu = hoatDong.filter((a) => a.kind === 'note');
  const ten = await actorNames(db, auth.tenantId, ghiChu.map((a) => a.actor));
  const w = nguoi?.waiting ?? null;
  const toi = userIdOf(auth);
  const rieng = (await BUOC_RIENG.get(ref.slice(0, ref.indexOf(':')))?.(auth, ref)) ?? null;
  return {
    docRef: ref, docNo: d.doc_no, docType: d.doc_type, status: d.status, branchCode: d.branch_code,
    buocTiep: rieng ?? (w ? {
      viec: w.task, ten: w.label, quyen: w.permission, chiNhanh: w.branch,
      nguoiLamDuoc: w.users.map((u) => ({ userId: u.userId, ten: u.name })),
      // Có tên trong danh sách người làm được VÀ có quyền đó ở chi nhánh của yêu cầu này (ghế, không gian đã thu hẹp thì theo đó).
      toiLamDuoc: !!toi && w.users.some((u) => u.userId === toi) && coQuyen(auth, [w.permission as Permission]),
    } : null),
    lienQuan: lienKet.map((l) => ({ from: l.from, to: l.to, role: l.role })),
    traoDoi: ghiChu.map((a) => ({ luc: a.at, nguoi: a.actor, ten: ten.get(a.actor) ?? a.actor, noiDung: a.body })),
  };
}

/**
 * `ke-toan.document.discuss` — gửi trao đổi: ghi chú vào Hoạt động của chứng từ (lõi) + báo người được @nhắc, trong giao dịch của action
 * (bằng chứng, Idempotency-Key của lõi). Gác ở `catalog:read` (mọi vai có) rồi kiểm "xem được phiếu" — như cách app hạ gác core.draft.* (BL-24):
 * quyền ghi chú của lõi (`documents:write`) kéo theo quyền lập hoá đơn bán nên không cấp cho kho / cửa hàng (chủ chốt 27/12).
 */
const traoDoiAction = defineAction({
  id: 'ke-toan.document.discuss', title: 'Gửi trao đổi trên chứng từ', tags,
  description: 'Ghi lời trao đổi vào Hoạt động của chứng từ (docRef) và báo người được @nhắc. Ai xem được phiếu (quyền xem của loại phiếu, đúng chi nhánh) thì gửi được; không đổi trạng thái, sổ kế toán, tồn kho.',
  permission: 'catalog:read', effect: 'write', seat: 'optional', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ docRef, body: z.string().trim().min(1, 'Lời trao đổi trống').max(2000), branchCode: z.string().min(1).max(32).optional() }),
  output: z.object({ ok: z.boolean(), nhac: z.number() }),
  expose: { http: { method: 'POST', path: '/api/v1/chung-tu/trao-doi' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'document', objectId: (input) => input.docRef },
  async handler(ctx, i) {
    // [2026-12-27 09:27 PM Johnny Chu - Chu Hoàng Anh] BL-27 — khai ghế (SC-ACT-3) thì lọc nơi như kho.transfer.ship; quyền thật quyết trên chính phiếu (phieuXemDuoc)
    await workspaceWhere(ctx, 'catalog:read', { branch: 'branch_id' });
    const auth = ctx.legacyAuth;
    const d = await phieuXemDuoc(auth, i.docRef, i.branchCode);
    const tx = ctx.data.tx as unknown as Db;
    await documentSpine.note(tx, ctx.tenant.id, i.docRef, i.body, ctx.actor.id);
    return { ok: true, nhac: await notifyMentions(tx, ctx.tenant.id, i.docRef, i.body, ctx.actor.id, d.doc_no || i.docRef) };
  },
});

export async function khungChungTuRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  // Gác route ở mức thấp nhất (mọi vai có catalog:read); quyền xem đúng loại phiếu + chi nhánh kiểm trong phieuXemDuoc.
  r.get('/api/v1/chung-tu/vung-viec', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Vùng việc của một chứng từ: bước đang chờ, người làm được, tôi có làm được không, chứng từ liên quan, lời trao đổi (ai xem được phiếu thì đọc được)', querystring: z.object({ docRef }) },
    handler: async (req) => ok(await vungViec(authOf(req), req.query.docRef)),
  });
  mountActions(app, [traoDoiAction]);
}
