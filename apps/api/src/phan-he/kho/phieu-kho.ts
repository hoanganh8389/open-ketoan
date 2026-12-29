// @bizcity-layer D modules/kho
// [2026-12-07 Nguyễn Văn Thủy] PHIẾU NHẬP KHO / PHIẾU XUẤT KHO chuẩn (docs/nghiep-vu/44) — một nguồn dữ liệu: dòng sổ kho (đóng góp)
/**
 * PHIẾU NHẬP KHO / PHIẾU XUẤT KHO — hai chứng từ chuẩn của phân hệ Kho.
 *
 *   Dữ liệu gốc của hàng thực nhập / thực xuất là dòng sổ kho `inventory_movements` (cửa ghi sổ của lõi trải từ chứng từ đang
 *   hiệu lực, phân lô `inventory_lot_moves`). Phiếu là chứng từ ở sổ chứng từ chung (0214: kho.nhap:<docKey> / kho.xuat:<docKey>),
 *   tự sinh theo dòng sổ kho — mua hàng, bán hàng, chuyển kho, kiểm kê, xuất điều chỉnh… không lập bản sao dòng nhập / xuất thứ hai.
 *
 *   GET  /api/v1/kho/phieu?huong=nhap|xuat&from=&to=&branchCodes=&search=   danh sách mọi phiếu (lập ở Kho + sinh từ phân hệ khác)
 *   GET  /api/v1/kho/phieu/chi-tiet?ref=kho.nhap:<docKey>                    một phiếu: dòng (từ sổ kho), lô, chứng từ cha
 *   GET  /api/v1/kho/truy-vet?movementId=                                    truy vết một dòng hàng theo lô: mọi lần lô vào / ra kho
 *   GET  /api/v1/kho/phieu/ly-do?huong=nhap|xuat                             lý do nhập / xuất = danh mục Mục đích nhập xuất (stock_purposes)
 *   POST /api/v1/kho/phieu-nhap                                              lập / sửa (sua: true) phiếu nhập kho khác — CHỜ DUYỆT (NT-KHO-010)
 *   POST /api/v1/kho/phieu-nhap/duyet {docKey}                               duyệt: ghi sổ (bút toán + tồn); quyền kho:adjustment-approve
 *   POST /api/v1/kho/phieu-nhap {…, adjustOf: {docKey, reason}}              lập phiếu điều chỉnh (số mới) cho phiếu đã ghi sổ — ghi sổ phiếu mới thì đảo phiếu trước
 *   POST /api/v1/kho/phieu-nhap/huy {docKey, reason}                         huỷ phiếu: nháp → huỷ; đã ghi sổ → đảo bút toán + sổ kho (không còn bỏ ghi sổ)
 *   GET  /api/v1/kho/phieu/lich-su-dieu-chinh?docKey=                        chuỗi phiếu gốc → các lần điều chỉnh
 *   POST /api/v1/kho/phieu-xuat  …/duyet  …/huy                             như phiếu nhập; duyệt phiếu xuất kiểm tồn lại
 *
 * [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu đã ghi sổ KHÔNG bỏ ghi sổ: sửa = Lập điều chỉnh (số phiếu mới, tham chiếu phiếu trước
 * và phiếu gốc ở extra.adjustOf); ghi sổ phiếu điều chỉnh thì đảo phiếu trước (trạng thái Đã được điều chỉnh, tồn chỉ tính phiếu cuối); Huỷ = đảo (đóng góp)
 *
 * [2026-12-08 kiennt] NT-KHO-010 — phiếu lập ở Kho (kho:nk / kho:xk): Ghi = chờ duyệt (lõi giữ chứng từ "pending", chưa bút toán, chưa sổ kho),
 * Duyệt mới ghi sổ; bỏ duyệt về chờ; huỷ chỉ khi chờ. Phiếu chờ chưa có dòng sổ kho nên module tự ghi dòng ở sổ chứng từ chung (ghiPhieuCho) (đóng góp)
 *
 * [2026-12-07 Nguyễn Văn Thủy] Nhập trước / xuất trước (đóng góp): lý do NHAP-CHO-MUA (bắt buộc NCC) — chứng từ mua lập sau hoàn thiện phiếu
 * (Mua hàng › Lấy từ phiếu nhập kho), không ghi kho lần hai. Hàng chưa hoá đơn xuống cửa hàng bằng phiếu chuyển kho lý do KHONG-HD (Chuyển / Nhận kho không hoá đơn) —
 * Kho không bán thẳng cho khách; chỉ cửa hàng nhận hàng rồi mới bán.
 * Dòng phiếu: mã định danh mặt hàng (itemId, lõi gắn theo mã tại ngày chứng từ) · chi nhánh · phân kho từng dòng.
 *
 * Chống trùng: phiếu nhập lập ở Kho mang khoá `key` của form (sinh khi bấm Tạo mới); gửi lại cùng khoá trả phiếu đã ghi, không ghi lần hai.
 * Truy vết theo LÔ (dữ liệu thật): lô không số không chỉ ra nguồn cụ thể — không tự gán nguồn giả định.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { ingestDocumentSchema, type IngestDocument } from '@ketoan/contracts';
import { zodIssueTexts } from '@bizcity/platform/core/http';
import { db, toNumber, type Db } from '../../db/client.js';
import { authOf, requireAuthenticated, requirePermission, type AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { ok } from '../../core/http.js';
import { roundMoney } from '@ketoan/contracts';
import { defineAction, mountActions, type AnyActionDef } from '../../core/actions.js';
import { documentNumbers, documentService, documentStatusIn, ensureStockPurpose, postDocumentIn } from '../../kernel/public.js';
import { resolveWarehouse } from '../../modules/warehouses/default-warehouse.js';
import { assertDateRules } from '../../core/date-rules.js';
import { maskFields } from '@bizcity/platform/core/field-mask';
import type { Permission } from '@bizcity/platform/core/auth';
import { perm } from '../../modules/access/permissions.js';
import { coMotTrong } from '../../modules/access/quyen-chi-nhanh.js';

// [2026-12-24 07:10 AM Nguyễn Văn Thủy] BL-13 — KHO08 / KHO09: người thiếu kho:stock-value-read (thủ kho) thấy phiếu và số lượng, không thấy giá / thành tiền / tổng tiền —
//   che ở máy chủ bằng maskFields của lõi, trả masked[]; lưu lại phiếu bị che giá thì giữ nguyên giá đã lưu của từng dòng (không ghi đè thành 0) (đóng góp)
const GIA = (): Permission => perm('kho:stock-value-read');
const coXemGia = (auth: AuthContext): boolean => auth.permissions.has(GIA());
const luatGia = (paths: string[]): Record<string, Permission> => Object.fromEntries(paths.map((k) => [k, GIA()]));
const LUAT_DS = () => luatGia(['total', 'unpriced']);
const LUAT_CT = () => luatGia(['total', 'lines.*.amount', 'noiDung.lines.*.price']);
const LUAT_LS = () => luatGia(['rows.*.total']);
const cheGia = <T>(req: FastifyRequest, value: T, rules: Record<string, Permission>) => { const a = authOf(req); return maskFields(value, rules, { can: (p) => a.permissions.has(p) }); };

const tags = ['Kho'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const SRC_LABEL: Record<string, string> = {
  purchase: 'Mua hàng', purchase_return: 'Trả hàng nhà cung cấp', sale: 'Bán hàng', sale_return: 'Hàng bán trả lại',
  transfer: 'Chuyển kho', stock_adjustment: 'Nhập xuất khác',
};

const lineSchema = z.object({
  lineKey: z.string().trim().min(1).max(64),
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().max(500).default(''),
  unit: z.string().trim().max(32).default(''),
  qty: z.number().positive(),
  price: z.number().min(0).default(0),
  lotNo: z.string().trim().max(64).optional(),
  expDate: day.optional(),
});
export const phieuNhapSchema = z.object({
  key: z.string().trim().regex(/^[A-Za-z0-9-]{8,64}$/, 'Khoá phiếu không hợp lệ'),
  docNo: z.string().trim().max(64).optional(),
  docDate: day,
  branchCode: z.string().trim().min(1).max(32),
  warehouseCode: z.string().trim().max(64).optional(),
  purposeCode: z.string().trim().min(1).max(32),
  partnerName: z.string().trim().max(255).default(''),
  counterAccount: z.string().trim().regex(/^[0-9]{3,12}$/, 'TK đối ứng chỉ gồm số').optional().or(z.literal('')).transform((x) => x || undefined), // TK kế toán chọn trên phiếu (trống = theo mục đích)
  partnerCode: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  description: z.string().trim().max(1000).default(''),
  /** NT-KHO-010: sửa phiếu đang chờ duyệt (cùng key). */
  sua: z.boolean().optional(),
  /** DIEUCHINH: phiếu mới là điều chỉnh của phiếu đã ghi sổ docKey. */
  adjustOf: z.object({ docKey: z.string().min(3).max(160), reason: z.string().trim().max(500).default('') }).optional(),
  lines: z.array(lineSchema).min(1).max(2000),
});
export type PhieuNhapInput = z.input<typeof phieuNhapSchema>;

/** Mục đích hệ thống của nhập trước / xuất trước (0217) — đơn vị chưa có thì tự thêm lúc lập phiếu (TK sửa được ở danh mục, không ghi đè). */
export const NHAP_CHO_MUA = 'NHAP-CHO-MUA';
/** Lý do phiếu chuyển kho: hàng chưa có hoá đơn mua (nhập trước) chuyển xuống cửa hàng — đầu nhận ghi Nhận kho không hoá đơn. */
export const CHUYEN_KHONG_HD = 'KHONG-HD';
// [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: mã loại đối tượng đi kèm chữ, để màn không so bằng chữ
type LoaiDoiTuong = 'supplier' | 'customer' | null;
const MUC_HE_THONG: Record<string, { name: string; direction: 'increase' | 'decrease'; accountCode: string; doiTuong: string; loaiDoiTuong: LoaiDoiTuong }> = {
  [NHAP_CHO_MUA]: { name: 'Nhập mua chưa có chứng từ (tạm tính)', direction: 'increase', accountCode: '33888', doiTuong: 'nhà cung cấp', loaiDoiTuong: 'supplier' },
  // [2026-12-07 Nguyễn Văn Thủy] thanh lý CCDC / tài sản = phiếu xuất kho chọn lý do này (kế toán chốt 07/12, tài liệu 44 §5 câu 9) (đóng góp)
  'THANH-LY': { name: 'Thanh lý CCDC / tài sản', direction: 'decrease', accountCode: '8111', doiTuong: '', loaiDoiTuong: null },
};
async function coMucHeThong(trx: Db, auth: AuthContext, code: string) {
  const m = MUC_HE_THONG[code];
  if (!m) return;
  const co = (await sql`SELECT 1 FROM stock_purposes WHERE tenant_id = ${auth.tenantId} AND code = ${code}`.execute(trx)).rows.length > 0;
  if (!co) await ensureStockPurpose(trx, auth.tenantId, 'kho', auth.actorName || 'module:kho', { code, name: m.name, direction: m.direction, accountCode: m.accountCode });
}
async function doiTuongPhieu(trx: Db, auth: AuthContext, purposeCode: string, partnerCode?: string) {
  const m = MUC_HE_THONG[purposeCode];
  if (m?.doiTuong && !partnerCode) throw Errors.validation(`Lý do "${m.name}": chọn ${m.doiTuong} (chứng từ lập sau đối chiếu theo đối tượng)`);
  if (!partnerCode) return undefined;
  const p = (await sql<{ code: string; name: string; tax_code: string | null; address: string | null }>`
    SELECT code, name, tax_code, address FROM partners WHERE tenant_id = ${auth.tenantId} AND code = ${partnerCode}`.execute(trx)).rows[0];
  if (!p) throw Errors.validation(`Không có đối tượng ${partnerCode}`);
  return { code: p.code, name: p.name, taxCode: p.tax_code ?? undefined, address: p.address ?? undefined };
}

const docKeyOf = (key: string) => `kho:nk:${key}`;

/** Lập phiếu nhập kho khác: chứng từ điều chỉnh tăng qua cửa ghi sổ của lõi, tài khoản đối ứng theo Mục đích nhập (stock_purposes). */
export async function lapPhieuNhap(trx: Db, auth: AuthContext, input: PhieuNhapInput) {
  const d = phieuNhapSchema.parse(input);
  const docKey = docKeyOf(d.key);
  const had = await documentStatusIn(trx, auth.tenantId, docKey);
  // Bấm Ghi hai lần / gọi lại: trả phiếu đã ghi, không ghi lần hai; sửa chỉ khi chờ duyệt.
  const cu = await phieuCu(trx, auth, docKey, had, d.sua, 'nhập');
  if (cu !== null) return { docKey, docNo: cu, ref: `kho.nhap:${docKey}`, duplicate: true };
  const dc = await dieuChinhCua(trx, auth, docKey, d.sua, d.adjustOf, 'kho:nk:');
  await coMucHeThong(trx, auth, d.purposeCode);
  const md = (await sql<{ name: string; direction: string; is_active: boolean }>`
    SELECT name, direction, is_active FROM stock_purposes WHERE tenant_id = ${auth.tenantId} AND code = ${d.purposeCode}`.execute(trx)).rows[0];
  if (!md || !md.is_active) throw Errors.validation(`Lý do nhập ${d.purposeCode} không có trong danh mục Mục đích nhập xuất`);
  if (md.direction !== 'increase' && md.direction !== 'both') throw Errors.validation(`"${md.name}" là mục đích xuất, không dùng cho phiếu nhập kho`);
  const partner = await doiTuongPhieu(trx, auth, d.purposeCode, d.partnerCode);
  const b = (await sql<{ id: string }>`SELECT id FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${d.branchCode}`.execute(trx)).rows[0];
  if (!b) throw Errors.validation(`Không có đơn vị ${d.branchCode}`);
  if (d.warehouseCode) {
    const w = (await sql`SELECT 1 FROM warehouses WHERE tenant_id = ${auth.tenantId} AND branch_id = ${b.id} AND code = ${d.warehouseCode}`.execute(trx)).rows[0];
    if (!w) throw Errors.validation(`Kho ${d.warehouseCode} không thuộc đơn vị ${d.branchCode}`);
  }
  const seen = new Set<string>();
  for (const l of d.lines) { if (seen.has(l.lineKey)) throw Errors.validation(`Trùng khoá dòng ${l.lineKey}`); seen.add(l.lineKey); }
  // BL-13: người không được xem giá không đổi được giá — dòng đã có giữ đơn giá đã lưu (theo khoá dòng, rồi theo mã hàng), dòng mới để chờ định giá.
  if (!coXemGia(auth) && (d.sua || dc)) {
    const goc = (await suViec(trx, auth.tenantId, d.sua ? docKey : dc!.docKey))?.payload.lines ?? [];
    const gia = (l: PayloadDong) => (l.amount && l.qty ? Math.abs(l.amount) / Math.abs(l.qty) : 0);
    const theoKhoa = new Map(goc.map((l) => [l.lineKey, gia(l)]));
    const theoMa = new Map(goc.map((l) => [l.sku, gia(l)]));
    for (const l of d.lines) l.price = theoKhoa.get(l.lineKey) ?? theoMa.get(l.sku) ?? 0;
  }
  const docNo = d.docNo || (d.sua ? await soCu(trx, auth, docKey) : '') || `NK${d.docDate.slice(2, 4)}${String(await documentNumbers.next(trx, auth.tenantId, 'kho:phieu-nhap', Number(d.docDate.slice(0, 4)))).padStart(5, '0')}`;
  const lines = d.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, amount: roundMoney(l.qty * l.price),
    warehouseCode: d.warehouseCode || undefined, lotNo: l.lotNo || undefined, expDate: l.expDate || undefined }));
  const raw = {
    docType: 'stock_adjustment', direction: 'increase', purposeCode: d.purposeCode, docKey, version: (had?.version ?? 0) + 1,
    branchCode: d.branchCode, docNo, docDate: d.docDate, sourceSystem: 'erp',
    sourceRef: { type: 'stock_receipt', id: d.key, label: docNo }, ...(partner ? { partner } : {}),
    ...(d.counterAccount || d.partnerName || dc ? { extra: { ...(d.counterAccount ? { counterAccount: d.counterAccount } : {}), ...(d.partnerName ? { receiver: d.partnerName } : {}), ...(dc ? { adjustOf: dc } : {}) } } : {}),
    description: d.description || `${md.name}${partner || d.partnerName ? ` — ${partner?.name ?? d.partnerName}` : ''}`,
    lines, totals: { total: roundMoney(lines.reduce((s, l) => s + l.amount, 0)) },
  };
  const parsed = ingestDocumentSchema.safeParse(raw);
  if (!parsed.success) throw Errors.validation('Phiếu nhập kho không đúng khuôn', zodIssueTexts(parsed.error));
  await assertDateRules(trx, auth, d.sua ? 'sửa' : 'lập', [d.docDate]);
  // NT-KHO-010: chờ duyệt — lõi giữ chứng từ, chưa bút toán, chưa sổ kho; duyệt ở duyetPhieu.
  await postDocumentIn(trx, auth, parsed.data as IngestDocument, { hold: true });
  await ghiPhieuCho(trx, auth, docKey);
  if (dc) await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${`kho.nhap:${docKey}`}, ${`kho.nhap:${dc.docKey}`}, 'adjusts', ${auth.actor})`.execute(trx);
  return { docKey, docNo, ref: `kho.nhap:${docKey}`, duplicate: false, status: 'pending' };
}

export async function huyPhieuNhap(trx: Db, auth: AuthContext, docKey: string, reason: string) {
  if (!docKey.startsWith('kho:nk:')) throw Errors.validation('Chỉ huỷ ở đây phiếu nhập kho lập ở Kho; phiếu sinh từ phân hệ khác huỷ ở chứng từ gốc');
  if (!reason.trim()) throw Errors.validation('Nhập lý do huỷ');
  const s = await documentStatusIn(trx, auth.tenantId, docKey);
  if (!s) throw Errors.notFound('phiếu nhập kho');
  // Phiếu nhập đã có chứng từ mua hoàn thiện (nhập trước, mua sau): bỏ duyệt chứng từ mua trước — không để công nợ còn mà hàng mất.
  const cha = (await sql<{ doc_no: string }>`
    SELECT p.doc_no FROM document_links l JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref
     WHERE l.tenant_id = ${auth.tenantId} AND l.from_ref = ${`kho.nhap:${docKey}`} AND l.role = 'source' AND p.doc_ref LIKE 'mua-hang.%' AND p.status NOT IN ('cancelled', 'draft')`.execute(trx)).rows[0];
  if (cha) throw Errors.conflict(`Phiếu nhập đã có chứng từ mua ${cha.doc_no} — bỏ duyệt chứng từ mua đó trước rồi mới huỷ phiếu nhập`);
  if (s.status === 'posted') await chanHuyKhiDangDieuChinh(trx, auth.tenantId, docKey);
  if (s.status !== 'cancelled') await documentService.cancelIn(trx, auth, docKey, reason);
  return { docKey, status: 'cancelled' };
}

// [2026-12-07 Nguyễn Văn Thủy] KHO09 — PHIẾU XUẤT KHO KHÁC lập ngay tại Kho (thay mở BH06): điều chỉnh giảm qua cửa ghi sổ, giá vốn lõi tính
//   (bình quân / lô), TK đối ứng theo Mục đích xuất (stock_purposes); kiểm tồn theo mã + phân kho từng dòng; chống trùng theo khoá form (đóng góp)
const xuatLineSchema = z.object({
  lineKey: z.string().trim().min(1).max(64),
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().max(500).default(''),
  unit: z.string().trim().max(32).default(''),
  qty: z.number().positive(),
  warehouseCode: z.string().trim().max(64).optional(),
  lotNo: z.string().trim().max(64).optional(),
  expDate: day.optional(),
});
export const phieuXuatSchema = z.object({
  key: z.string().trim().regex(/^[A-Za-z0-9-]{8,64}$/, 'Khoá phiếu không hợp lệ'),
  docNo: z.string().trim().max(64).optional(),
  docDate: day,
  branchCode: z.string().trim().min(1).max(32),
  warehouseCode: z.string().trim().max(64).optional(),
  purposeCode: z.string().trim().min(1).max(32),
  partnerCode: z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined),
  receiverName: z.string().trim().max(255).default(''),
  counterAccount: z.string().trim().regex(/^[0-9]{3,12}$/, 'TK đối ứng chỉ gồm số').optional().or(z.literal('')).transform((x) => x || undefined), // TK kế toán chọn trên phiếu (trống = theo mục đích)
  description: z.string().trim().max(1000).default(''),
  // [2026-12-08 11:40 AM Nguyễn Văn Thủy] KHO — phiếu xuất dùng lập từ phiếu nhập mua: chứng từ cha trên sổ chứng từ (vd mua-hang.document:<id>) (đóng góp)
  parentRef: z.string().trim().regex(/^[a-z][a-z0-9-]*\.[a-z][a-z0-9_-]*:[^\s]{1,200}$/, 'Chứng từ cha không hợp lệ').optional(),
  /** NT-KHO-010: sửa phiếu đang chờ duyệt (cùng key). */
  sua: z.boolean().optional(),
  adjustOf: z.object({ docKey: z.string().min(3).max(160), reason: z.string().trim().max(500).default('') }).optional(),
  lines: z.array(xuatLineSchema).min(1).max(2000),
});
export type PhieuXuatInput = z.input<typeof phieuXuatSchema>;

export async function lapPhieuXuat(trx: Db, auth: AuthContext, input: PhieuXuatInput) {
  const d = phieuXuatSchema.parse(input);
  const docKey = `kho:xk:${d.key}`;
  const had = await documentStatusIn(trx, auth.tenantId, docKey);
  const cu = await phieuCu(trx, auth, docKey, had, d.sua, 'xuất');
  if (cu !== null) return { docKey, docNo: cu, ref: `kho.xuat:${docKey}`, duplicate: true };
  const dc = await dieuChinhCua(trx, auth, docKey, d.sua, d.adjustOf, 'kho:xk:');
  // [2026-12-08 kiennt] NT-KHO-010 — sửa phiếu chờ duyệt không gửi chứng từ cha thì giữ chứng từ cha cũ (xuất dùng từ phiếu nhập không mất liên kết) (đóng góp)
  if (d.sua && !d.parentRef) {
    const cuCha = (await suViec(trx, auth.tenantId, docKey))?.payload.extra?.parentRef;
    if (typeof cuCha === 'string' && cuCha) d.parentRef = cuCha;
  }
  await coMucHeThong(trx, auth, d.purposeCode);
  const md = (await sql<{ name: string; direction: string; is_active: boolean }>`
    SELECT name, direction, is_active FROM stock_purposes WHERE tenant_id = ${auth.tenantId} AND code = ${d.purposeCode}`.execute(trx)).rows[0];
  if (!md || !md.is_active) throw Errors.validation(`Lý do xuất ${d.purposeCode} không có trong danh mục Mục đích nhập xuất`);
  if (md.direction !== 'decrease' && md.direction !== 'both') throw Errors.validation(`"${md.name}" là mục đích nhập, không dùng cho phiếu xuất kho`);
  if (d.parentRef) {
    const cha = (await sql<{ status: string }>`SELECT status FROM business_documents WHERE tenant_id = ${auth.tenantId} AND doc_ref = ${d.parentRef}`.execute(trx)).rows[0];
    if (!cha) throw Errors.validation(`Không có chứng từ cha ${d.parentRef}`);
    if (cha.status === 'cancelled' || cha.status === 'draft') throw Errors.validation('Chứng từ cha chưa ghi sổ hoặc đã huỷ — ghi sổ phiếu nhập mua trước');
  }
  const partner = await doiTuongPhieu(trx, auth, d.purposeCode, d.partnerCode);
  const b = (await sql<{ id: string }>`SELECT id FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${d.branchCode}`.execute(trx)).rows[0];
  if (!b) throw Errors.validation(`Không có đơn vị ${d.branchCode}`);
  const khoDau = d.warehouseCode || (await resolveWarehouse(trx, auth.tenantId, d.branchCode, undefined)) || '';
  const seen = new Set<string>();
  const ls = d.lines.map((l, i) => {
    if (seen.has(l.lineKey)) throw Errors.validation(`Trùng khoá dòng ${l.lineKey}`);
    seen.add(l.lineKey);
    const wh = l.warehouseCode || khoDau;
    if (!wh) throw Errors.validation(`Dòng ${i + 1}: chưa chọn phân kho (đơn vị ${d.branchCode} chưa có kho mặc định)`);
    return { ...l, warehouseCode: wh };
  });
  const khos = [...new Set(ls.map((l) => l.warehouseCode))];
  const hop = (await sql<{ code: string }>`SELECT code FROM warehouses WHERE tenant_id = ${auth.tenantId} AND branch_id = ${b.id} AND code = ANY(${khos}::text[])`.execute(trx)).rows.map((r) => r.code);
  const sai = khos.filter((k) => !hop.includes(k));
  if (sai.length) throw Errors.validation(`Kho ${sai.join(', ')} không thuộc đơn vị ${d.branchCode}`);
  // Kiểm tồn theo mã + phân kho (SL đã quy ĐVT nhỏ nhất) — xuất quá tồn thì báo, không ghi; duyệt kiểm lại (NT-KHO-010).
  await kiemTonXuat(trx, auth.tenantId, b.id, d.docDate, ls, dc?.docKey);
  const docNo = d.docNo || (d.sua ? await soCu(trx, auth, docKey) : '') || `XK${d.docDate.slice(2, 4)}${String(await documentNumbers.next(trx, auth.tenantId, 'kho:phieu-xuat', Number(d.docDate.slice(0, 4)))).padStart(5, '0')}`;
  const raw = {
    docType: 'stock_adjustment', direction: 'decrease', purposeCode: d.purposeCode, docKey, version: (had?.version ?? 0) + 1,
    branchCode: d.branchCode, docNo, docDate: d.docDate, sourceSystem: 'erp',
    sourceRef: { type: 'stock_issue', id: d.key, label: docNo }, ...(partner ? { partner } : {}),
    description: d.description || `${md.name}${partner || d.receiverName ? ` — ${partner?.name ?? d.receiverName}` : ''}`,
    ...(d.receiverName || d.counterAccount || d.parentRef || dc ? { extra: { ...(d.receiverName ? { receiver: d.receiverName } : {}), ...(d.counterAccount ? { counterAccount: d.counterAccount } : {}), ...(d.parentRef ? { parentRef: d.parentRef } : {}), ...(dc ? { adjustOf: dc } : {}) } } : {}),
    lines: ls.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, amount: 0, warehouseCode: l.warehouseCode,
      ...(l.lotNo ? { lotNo: l.lotNo } : {}), ...(l.expDate ? { expDate: l.expDate } : {}) })),
    totals: { total: 0 },
  };
  const parsed = ingestDocumentSchema.safeParse(raw);
  if (!parsed.success) throw Errors.validation('Phiếu xuất kho không đúng khuôn', zodIssueTexts(parsed.error));
  await assertDateRules(trx, auth, d.sua ? 'sửa' : 'lập', [d.docDate]);
  await postDocumentIn(trx, auth, parsed.data as IngestDocument, { hold: true });
  await ghiPhieuCho(trx, auth, docKey);
  if (d.parentRef) await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${`kho.xuat:${docKey}`}, ${d.parentRef}, 'source', ${auth.actor})`.execute(trx);
  if (dc) await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${`kho.xuat:${docKey}`}, ${`kho.xuat:${dc.docKey}`}, 'adjusts', ${auth.actor})`.execute(trx);
  return { docKey, docNo, ref: `kho.xuat:${docKey}`, duplicate: false, status: 'pending' };
}

export async function huyPhieuXuat(trx: Db, auth: AuthContext, docKey: string, reason: string) {
  if (!docKey.startsWith('kho:xk:')) throw Errors.validation('Chỉ huỷ ở đây phiếu xuất kho lập ở Kho; phiếu sinh từ phân hệ khác huỷ ở chứng từ gốc');
  if (!reason.trim()) throw Errors.validation('Nhập lý do huỷ');
  const s = await documentStatusIn(trx, auth.tenantId, docKey);
  if (!s) throw Errors.notFound('phiếu xuất kho');
  if (s.status === 'posted') await chanHuyKhiDangDieuChinh(trx, auth.tenantId, docKey);
  if (s.status !== 'cancelled') await documentService.cancelIn(trx, auth, docKey, reason);
  return { docKey, status: 'cancelled' };
}

// ── [2026-12-08 kiennt] NT-KHO-010 — phiếu lập ở Kho: chờ duyệt → duyệt (ghi sổ) → bỏ duyệt (về chờ); huỷ chỉ khi chờ (đóng góp) ──
type PayloadDong = { lineKey: string; sku: string; name?: string; unit?: string; qty: number; amount?: number; warehouseCode?: string; lotNo?: string; expDate?: string };
type SuViec = {
  id: string; doc_key: string; doc_no: string; doc_date: string; status: string; version: number; created_by: string | null; received_at: Date | null;
  branch_code: string | null; partner_code: string;
  payload: { branchCode?: string; warehouseCode?: string; purposeCode?: string; description?: string; partner?: { code?: string; name?: string }; extra?: Record<string, unknown>; lines: PayloadDong[] };
};

async function suViec(trx: Db, tenantId: string, docKey: string): Promise<SuViec | undefined> {
  return (await sql<SuViec>`
    SELECT e.id::text AS id, e.doc_key, e.doc_no, e.doc_date::text AS doc_date, e.status, e.version, e.created_by, e.received_at, e.payload,
           b.code AS branch_code, COALESCE(p.code, '') AS partner_code
      FROM accounting_events e LEFT JOIN branches b ON b.id = e.branch_id LEFT JOIN partners p ON p.id = e.partner_id
     WHERE e.tenant_id = ${tenantId} AND e.doc_key = ${docKey}`.execute(trx)).rows[0];
}

async function soCu(trx: Db, auth: AuthContext, docKey: string): Promise<string> {
  return (await sql<{ doc_no: string }>`SELECT doc_no FROM accounting_events WHERE tenant_id = ${auth.tenantId} AND doc_key = ${docKey}`.execute(trx)).rows[0]?.doc_no ?? '';
}

/**
 * Lập: cùng khoá đã có phiếu (bấm Ghi hai lần / gọi lại) → trả số phiếu cũ, không ghi lần hai.
 * Sửa (`sua`): phiếu phải đang chờ duyệt; đã ghi sổ thì bỏ duyệt trước. null = ghi tiếp.
 */
async function phieuCu(trx: Db, auth: AuthContext, docKey: string, had: Awaited<ReturnType<typeof documentStatusIn>>, sua: boolean | undefined, loai: string): Promise<string | null> {
  if (!sua) return had && had.status !== 'cancelled' ? soCu(trx, auth, docKey) : null;
  if (!had || had.status === 'cancelled') throw Errors.notFound(`phiếu ${loai} kho chờ duyệt`);
  if (had.status !== 'pending') throw Errors.conflict('Phiếu đã ghi sổ — bấm Lập điều chỉnh để sửa');
  return null;
}

/** Xuất quá tồn (mã + phân kho, đến ngày phiếu) thì chặn — kiểm lúc lập và lúc duyệt (tồn có thể đã đổi). */
async function kiemTonXuat(trx: Db, tenantId: string, branchId: string, docDate: string, ls: { sku: string; warehouseCode: string; qty: number }[], boQuaKey?: string) {
  const can = new Map<string, number>();
  for (const l of ls) can.set(`${l.sku}|${l.warehouseCode}`, (can.get(`${l.sku}|${l.warehouseCode}`) ?? 0) + l.qty);
  const skus = [...new Set(ls.map((l) => l.sku))];
  const khos = [...new Set(ls.map((l) => l.warehouseCode))];
  const co = new Map((await sql<{ sku: string; warehouse_code: string; q: string }>`
    SELECT sku, warehouse_code, sum(qty)::text AS q FROM inventory_movements
     WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} AND sku = ANY(${skus}::text[]) AND warehouse_code = ANY(${khos}::text[]) AND doc_date <= ${docDate}::date
       AND (${boQuaKey ?? null}::text IS NULL OR event_id NOT IN (SELECT id FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${boQuaKey ?? null}))
     GROUP BY sku, warehouse_code`.execute(trx)).rows.map((r) => [`${r.sku}|${r.warehouse_code}`, toNumber(r.q)]));
  const thieu = [...can].filter(([k, q]) => q > (co.get(k) ?? 0) + 1e-9).map(([k, q]) => { const [sku, wh] = k.split('|'); return `${sku} ở ${wh}: còn ${co.get(k) ?? 0}, cần ${q}`; });
  if (thieu.length) throw Errors.validation(`Xuất quá tồn — ${thieu.join('; ')}`);
}

// [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — phiếu điều chỉnh phiếu kho: tham chiếu phiếu trước + phiếu gốc (đóng góp)
export interface DieuChinhKho { docKey: string; docNo: string; rootKey: string; rootDocNo: string; reason: string }

/** Phiếu điều chỉnh còn hiệu lực (nháp hoặc đã ghi sổ) của một phiếu. */
async function phieuSauCua(trx: Db, tenantId: string, docKey: string) {
  return (await sql<{ doc_key: string; doc_no: string; status: string }>`
    SELECT doc_key, doc_no, status FROM accounting_events
     WHERE tenant_id = ${tenantId} AND payload->'extra'->'adjustOf'->>'docKey' = ${docKey} AND status <> 'cancelled'
     ORDER BY id DESC LIMIT 1`.execute(trx)).rows[0];
}

/** Lập mới có adjustOf: kiểm phiếu trước (lập ở Kho, đã ghi sổ, chưa có điều chỉnh); sửa nháp: giữ tham chiếu đã lưu. */
async function dieuChinhCua(trx: Db, auth: AuthContext, docKey: string, sua: boolean | undefined, yc: { docKey: string; reason: string } | undefined, prefix: string): Promise<DieuChinhKho | undefined> {
  if (sua) return (await suViec(trx, auth.tenantId, docKey))?.payload.extra?.adjustOf as DieuChinhKho | undefined;
  if (!yc) return undefined;
  if (!yc.docKey.startsWith(prefix)) throw Errors.validation('Phiếu điều chỉnh phải cùng loại với phiếu được điều chỉnh');
  const goc = await suViec(trx, auth.tenantId, yc.docKey);
  if (!goc) throw Errors.notFound('phiếu được điều chỉnh');
  if (goc.status !== 'posted') throw Errors.conflict(`Phiếu ${goc.doc_no} chưa ghi sổ hoặc đã huỷ — phiếu nháp sửa trực tiếp`);
  const sau = await phieuSauCua(trx, auth.tenantId, yc.docKey);
  if (sau) throw Errors.conflict(`Phiếu ${goc.doc_no} đã có phiếu điều chỉnh ${sau.doc_no} — mở phiếu đó`);
  if (prefix === 'kho:nk:') {
    const cha = await chungTuMuaCua(trx, auth.tenantId, yc.docKey);
    if (cha) throw Errors.conflict(`Phiếu nhập đã có chứng từ mua ${cha.doc_no} — lập điều chỉnh ở chứng từ mua`);
  }
  const t = goc.payload.extra?.adjustOf as DieuChinhKho | undefined;
  return { docKey: yc.docKey, docNo: goc.doc_no, rootKey: t?.rootKey ?? yc.docKey, rootDocNo: t?.rootDocNo ?? goc.doc_no, reason: yc.reason || `Điều chỉnh phiếu ${goc.doc_no}` };
}

/**
 * Cảnh báo tồn âm trước khi ghi sổ phiếu (gồm đảo phiếu trước nếu là điều chỉnh) hoặc trước khi huỷ phiếu đã ghi sổ:
 * tồn hiện tại theo mã × phân kho của chi nhánh + phần thay đổi; chỉ cảnh báo, không chặn (phiếu xuất vẫn kiểm tồn khi ghi sổ).
 */
export async function tonAmSauKho(trx: Db, tenantId: string, docKey: string, viec: 'duyet' | 'huy') {
  const e = await suViec(trx, tenantId, docKey);
  if (!e) throw Errors.notFound('phiếu kho');
  const b = (await sql<{ id: string }>`SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = ${e.branch_code ?? ''}`.execute(trx)).rows[0];
  if (!b) return [];
  const doi = new Map<string, number>();
  const cong = (sku: string, wh: string, q: number) => doi.set(`${sku}|${wh}`, (doi.get(`${sku}|${wh}`) ?? 0) + q);
  const goSo = async (key: string) => {
    for (const m of (await sql<{ sku: string; wh: string; q: string }>`
      SELECT m.sku, m.warehouse_code AS wh, sum(m.qty)::text AS q FROM inventory_movements m JOIN accounting_events x ON x.id = m.event_id
       WHERE m.tenant_id = ${tenantId} AND x.doc_key = ${key} GROUP BY m.sku, m.warehouse_code`.execute(trx)).rows) cong(m.sku, m.wh, -toNumber(m.q));
  };
  if (viec === 'huy') { if (e.status === 'posted') await goSo(docKey); }
  else {
    const nhap = docKey.startsWith('kho:nk:');
    for (const l of e.payload.lines ?? []) cong(l.sku, l.warehouseCode ?? e.payload.warehouseCode ?? '', (nhap ? 1 : -1) * Math.abs(l.qty));
    const t = (e.payload.extra as { adjustOf?: DieuChinhKho } | undefined)?.adjustOf;
    if (t) await goSo(t.docKey);
  }
  const giam = [...doi].filter(([, q]) => q < -1e-9);
  if (!giam.length) return [];
  const skus = [...new Set(giam.map(([k]) => k.split('|')[0]!))];
  const co = new Map((await sql<{ sku: string; wh: string; q: string; name: string }>`
    SELECT sku, warehouse_code AS wh, sum(qty)::text AS q, max(name) AS name FROM inventory_movements
     WHERE tenant_id = ${tenantId} AND branch_id = ${b.id} AND sku = ANY(${skus}::text[]) GROUP BY sku, warehouse_code`.execute(trx)).rows.map((r) => [`${r.sku}|${r.wh}`, r]));
  return giam.map(([k, d]) => { const [sku, wh] = k.split('|') as [string, string]; const c = co.get(k); const truoc = c ? toNumber(c.q) : 0;
    return { sku, name: c?.name ?? '', warehouseCode: wh, truoc, thayDoi: d, sau: truoc + d }; }).filter((x) => x.sau < -1e-9);
}

/** Huỷ phiếu đã ghi sổ khi đang có phiếu điều chỉnh nháp → chặn (huỷ phiếu nháp trước). */
async function chanHuyKhiDangDieuChinh(trx: Db, tenantId: string, docKey: string) {
  const sau = await phieuSauCua(trx, tenantId, docKey);
  if (sau) throw Errors.conflict(`Phiếu đang có phiếu điều chỉnh ${sau.doc_no} — huỷ phiếu điều chỉnh đó trước`);
}

/** Chuỗi điều chỉnh: phiếu gốc + mọi phiếu điều chỉnh cùng gốc, kèm trạng thái và phiếu trước / sau. */
export async function lichSuDieuChinhKho(trx: Db, tenantId: string, docKey: string) {
  const e = await suViec(trx, tenantId, docKey);
  if (!e) throw Errors.notFound('phiếu kho');
  const root = (e.payload.extra?.adjustOf as DieuChinhKho | undefined)?.rootKey ?? docKey;
  const rows = (await sql<{ doc_key: string; doc_no: string; doc_date: string; status: string; created_by: string | null; received_at: Date | null; total: string | null; adj: DieuChinhKho | null; ly_do_huy: string | null; pv: number | null }>`
    SELECT e.doc_key, e.doc_no, e.doc_date::text AS doc_date, e.status, e.created_by, e.received_at, e.payload->'totals'->>'total' AS total,
           e.payload->'extra'->'adjustOf' AS adj, e.error_message AS ly_do_huy, e.posted_version AS pv
      FROM accounting_events e
     WHERE e.tenant_id = ${tenantId} AND (e.doc_key = ${root} OR e.payload->'extra'->'adjustOf'->>'rootKey' = ${root})
     ORDER BY e.id`.execute(trx)).rows;
  return {
    rootKey: root,
    rows: rows.map((r) => {
      // phiếu sau còn hiệu lực; phiếu đã đảo thì lấy cả phiếu sau từng ghi sổ dù sau đó bị huỷ
      const sau = rows.find((x) => x.adj?.docKey === r.doc_key && x.status !== 'cancelled') ?? (r.status === 'cancelled' ? rows.find((x) => x.adj?.docKey === r.doc_key && x.pv !== null) : undefined);
      const trangThai = r.status === 'pending' ? 'draft' : r.status === 'posted' ? (sau ? 'adjusting' : 'posted') : r.status === 'cancelled' ? (sau && sau.pv !== null ? 'adjusted' : 'cancelled') : r.status;
      return { docKey: r.doc_key, ref: `${r.doc_key.startsWith('kho:nk:') ? 'kho.nhap' : 'kho.xuat'}:${r.doc_key}`, docNo: r.doc_no, docDate: r.doc_date, trangThai, total: toNumber(r.total ?? '0'),
        createdBy: r.created_by ?? '', at: r.received_at, truoc: r.adj ? { docKey: r.adj.docKey, docNo: r.adj.docNo } : null, reason: r.adj?.reason ?? '',
        sau: sau ? { docKey: sau.doc_key, docNo: sau.doc_no, posted: sau.status === 'posted' } : null, goc: r.doc_key === root };
    }),
  };
}

/**
 * Phiếu chờ duyệt chưa có dòng sổ kho → trigger sổ kho không dựng dòng ở sổ chứng từ chung (bizcity_doc_put_stock chỉ dựng khi có sổ kho).
 * Module tự ghi dòng `kho.nhap:<docKey>` / `kho.xuat:<docKey>` trạng thái pending từ nội dung phiếu; khi duyệt, trigger sổ kho ghi đè
 * cùng định danh (giữ số phiếu nhờ meta.parentNo). Gọi sau mỗi lần lập / sửa / bỏ duyệt (trigger có thể vừa đánh dấu huỷ vì hết dòng sổ kho).
 */
export async function ghiPhieuCho(trx: Db, auth: AuthContext, docKey: string) {
  const e = await suViec(trx, auth.tenantId, docKey);
  if (!e || e.status !== 'pending') return;
  const nhap = docKey.startsWith('kho:nk:');
  const branch = e.branch_code ?? e.payload.branchCode ?? '';
  const lines = (e.payload.lines ?? []).map((l, i) => ({
    lineNo: i + 1, lineKey: l.lineKey, kind: nhap ? 'adjust_in' : 'adjust_out', sku: l.sku, itemId: null, name: l.name ?? '', unit: l.unit ?? '',
    warehouse: l.warehouseCode ?? e.payload.warehouseCode ?? '', qty: Math.abs(l.qty), amount: Math.abs(l.amount ?? 0), movementId: null, branch,
    lotNo: l.lotNo ?? '', expDate: l.expDate ?? null,
  }));
  const total = roundMoney(lines.reduce((s, l) => s + l.amount, 0));
  const meta = { lines, n: lines.length, sourceDocType: 'stock_adjustment', docKey, parentNo: e.doc_no, unpriced: nhap ? lines.filter((l) => !l.amount).length : 0, choDuyet: true }; // xuất: giá vốn tính khi duyệt / cuối kỳ
  await sql`SELECT bizcity_doc_put(${auth.tenantId}::bigint, ${`${nhap ? 'kho.nhap' : 'kho.xuat'}:${docKey}`}, 'kho', ${nhap ? 'stock.receipt' : 'stock.issue'}, ${e.doc_no},
    ${e.doc_date}::date, ${branch}, ${e.partner_code}, ${nhap ? 'Phiếu nhập kho' : 'Phiếu xuất kho'}, ${total}::numeric, 'pending', 'pending',
    ${JSON.stringify({ lines })}::jsonb, ${JSON.stringify(meta)}::jsonb, ${e.created_by ?? ''}, ${e.received_at ?? new Date()}::timestamptz, now(), '', NULL)`.execute(trx);
}

const laPhieuKho = (docKey: string) => {
  if (docKey.startsWith('kho:nk:')) return 'nhap' as const;
  if (docKey.startsWith('kho:xk:')) return 'xuat' as const;
  throw Errors.validation('Chỉ duyệt / bỏ duyệt ở đây phiếu nhập, xuất kho lập ở Kho; phiếu sinh từ phân hệ khác duyệt ở chứng từ gốc');
};

/** Phiếu nhập đã có chứng từ mua hoàn thiện (nhập trước, mua sau) — không bỏ duyệt / huỷ khi chứng từ mua còn hiệu lực. */
async function chungTuMuaCua(trx: Db, tenantId: string, docKey: string) {
  return (await sql<{ doc_no: string }>`
    SELECT p.doc_no FROM document_links l JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref
     WHERE l.tenant_id = ${tenantId} AND l.from_ref = ${`kho.nhap:${docKey}`} AND l.role = 'source' AND p.doc_ref LIKE 'mua-hang.%' AND p.status NOT IN ('cancelled', 'draft')`.execute(trx)).rows[0];
}

/** Duyệt: ghi sổ phiếu đang chờ (bút toán + sổ kho) theo đúng nội dung đã lưu (quyền kho:adjustment-approve chặn ở action); phiếu xuất kiểm tồn lại. */
export async function duyetPhieu(trx: Db, auth: AuthContext, docKey: string) {
  const huong = laPhieuKho(docKey);
  const e = await suViec(trx, auth.tenantId, docKey);
  if (!e) throw Errors.notFound(huong === 'nhap' ? 'phiếu nhập kho' : 'phiếu xuất kho');
  if (e.status === 'posted') return { docKey, docNo: e.doc_no, status: 'posted', duplicate: true };
  if (e.status !== 'pending') throw Errors.conflict(e.status === 'cancelled' ? `Phiếu ${e.doc_no} đã huỷ` : `Phiếu ${e.doc_no} không ở trạng thái chờ duyệt`);
  const parsed = ingestDocumentSchema.safeParse(e.payload);
  if (!parsed.success) throw Errors.validation(`Phiếu ${e.doc_no} không đúng khuôn — sửa phiếu rồi duyệt lại`, zodIssueTexts(parsed.error));
  await assertDateRules(trx, auth, 'lập', [e.doc_date]);
  // DIEUCHINH: phiếu điều chỉnh — đảo phiếu trước (bút toán + sổ kho) rồi mới ghi phiếu mới; tồn chỉ còn tính phiếu cuối.
  const dcTruoc = (e.payload.extra as { adjustOf?: DieuChinhKho } | undefined)?.adjustOf;
  if (dcTruoc) {
    const st = await documentStatusIn(trx, auth.tenantId, dcTruoc.docKey);
    if (st?.status !== 'posted') throw Errors.conflict(`Phiếu ${dcTruoc.docNo} không còn ở trạng thái đã ghi sổ — không ghi sổ điều chỉnh được`);
    await documentService.cancelIn(trx, auth, dcTruoc.docKey, `Điều chỉnh bởi ${e.doc_no}${dcTruoc.reason ? ` — ${dcTruoc.reason}` : ''}`);
  }
  if (huong === 'xuat') {
    const b = (await sql<{ id: string }>`SELECT id FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${e.branch_code ?? ''}`.execute(trx)).rows[0];
    if (!b) throw Errors.validation(`Không có đơn vị ${e.branch_code ?? ''}`);
    await kiemTonXuat(trx, auth.tenantId, b.id, e.doc_date, (e.payload.lines ?? []).map((l) => ({ sku: l.sku, warehouseCode: l.warehouseCode ?? '', qty: Math.abs(l.qty) })));
  }
  await postDocumentIn(trx, auth, { ...parsed.data, version: e.version } as IngestDocument, { post: true, force: true });
  const s = (await sql<{ status: string; error_message: string | null }>`SELECT status, error_message FROM accounting_events WHERE tenant_id = ${auth.tenantId} AND doc_key = ${docKey}`.execute(trx)).rows[0];
  if (s?.status !== 'posted') throw Errors.posting(`Không ghi sổ được: ${s?.error_message ?? s?.status ?? ''}`);
  // Người duyệt: ghi ở nhật ký bằng chứng của action (phân hệ không ghi bảng nhân accounting_events — R-BOUND-2).
  return { docKey, docNo: e.doc_no, status: 'posted', duplicate: false };
}

/** DIEUCHINH: không còn bỏ ghi sổ — phiếu đã ghi sổ sửa bằng Lập điều chỉnh, huỷ bằng Huỷ (đảo). Giữ đường cũ để báo rõ. */
export async function boDuyetPhieu(trx: Db, auth: AuthContext, docKey: string, reason: string) {
  const huong = laPhieuKho(docKey);
  if (huong) throw Errors.conflict('Phiếu đã ghi sổ không bỏ ghi sổ — bấm Lập điều chỉnh (số phiếu mới) hoặc Huỷ (đảo sổ)');
  if (!reason.trim()) throw Errors.validation('Nhập lý do bỏ duyệt');
  const e = await suViec(trx, auth.tenantId, docKey);
  if (!e) throw Errors.notFound(huong === 'nhap' ? 'phiếu nhập kho' : 'phiếu xuất kho');
  if (e.status === 'pending') return { docKey, docNo: e.doc_no, status: 'pending', duplicate: true };
  if (e.status !== 'posted') throw Errors.conflict(e.status === 'cancelled' ? `Phiếu ${e.doc_no} đã huỷ` : `Phiếu ${e.doc_no} chưa ghi sổ`);
  if (huong === 'nhap') {
    const cha = await chungTuMuaCua(trx, auth.tenantId, docKey);
    if (cha) throw Errors.conflict(`Phiếu nhập đã có chứng từ mua ${cha.doc_no} — bỏ duyệt chứng từ mua đó trước rồi mới bỏ duyệt phiếu nhập`);
  }
  await documentService.unpostIn(trx, auth, e.id, reason);
  await ghiPhieuCho(trx, auth, docKey);
  return { docKey, docNo: e.doc_no, status: 'pending', duplicate: false };
}

type PhieuRow = { doc_ref: string; doc_no: string; doc_date: string; branch_code: string; partner_ref: string; title: string; total: string; status: string; meta: Record<string, unknown>; parents: { ref: string; type: string; no: string; title: string }[] | null };

// [2026-12-16 04:00 PM kiennt] NT-KHO-016 — chứng từ nghiệp vụ KIÊM phiếu nhập (0227: mua hàng, chuyển kho, nhập xuất khác… tự ghi sổ kho, không sinh phiếu con):
//   KHO08 đọc thẳng dòng sổ kho vào (qty > 0) của các chứng từ đó, hiện thành dòng chỉ xem, chứng từ nguồn là chính chứng từ gốc — không ghi lại
//   dòng phái sinh vào sổ chứng từ (giữ quyết định 0227). Định danh `kho.nhap:<docKey>` dùng chung đường xem chi tiết (đóng góp)
async function chungTuKiemNhap(trx: Db, tenantId: string, q: { from?: string; to?: string; branchCodes?: string; search?: string; docKey?: string }) {
  const branches = (q.branchCodes ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const s = q.search?.trim() ? `%${q.search.trim()}%` : null;
  const rows = (await sql<{ doc_key: string; doc_type: string; doc_no: string; doc_date: string; branch_code: string; partner_code: string; n: string; total: string; unpriced: string;
    parents: { ref: string; type: string; no: string; title: string }[] | null }>`
    SELECT e.doc_key, e.doc_type, e.doc_no, e.doc_date::text AS doc_date, COALESCE(b.code, '') AS branch_code, COALESCE(p.code, '') AS partner_code,
           count(m.id)::text AS n, COALESCE(sum(abs(COALESCE(m.amount, 0))), 0)::text AS total, count(m.id) FILTER (WHERE COALESCE(m.amount, 0) = 0)::text AS unpriced,
           (SELECT jsonb_agg(jsonb_build_object('ref', d.doc_ref, 'type', d.doc_type, 'no', d.doc_no, 'title', d.title))
              FROM document_links l JOIN business_documents d ON d.tenant_id = l.tenant_id AND d.doc_ref = l.from_ref
             WHERE l.tenant_id = e.tenant_id AND l.role = 'ledger' AND l.to_ref = 'ledger.event:' || e.doc_key
               AND l.from_ref NOT LIKE 'kho.nhap:%' AND l.from_ref NOT LIKE 'kho.xuat:%') AS parents
      FROM accounting_events e
      JOIN inventory_movements m ON m.tenant_id = e.tenant_id AND m.event_id = e.id AND m.qty > 0
      LEFT JOIN branches b ON b.id = e.branch_id LEFT JOIN partners p ON p.id = e.partner_id
     WHERE e.tenant_id = ${tenantId} AND e.status = 'posted' AND e.doc_key NOT LIKE 'kho:nk:%' AND e.doc_key NOT LIKE 'kho:xk:%'
       AND (${q.docKey ?? null}::text IS NULL OR e.doc_key = ${q.docKey ?? null})
       AND (${q.from ?? null}::date IS NULL OR e.doc_date >= ${q.from ?? null}::date)
       AND (${q.to ?? null}::date IS NULL OR e.doc_date <= ${q.to ?? null}::date)
       AND (${branches.length === 0} OR b.code = ANY(${branches}::text[]))
       AND (${s}::text IS NULL OR e.doc_no ILIKE ${s} OR p.code ILIKE ${s} OR m.sku ILIKE ${s} OR m.name ILIKE ${s})
     GROUP BY e.id, e.tenant_id, e.doc_key, e.doc_type, e.doc_no, e.doc_date, b.code, p.code
     ORDER BY e.doc_date DESC, e.doc_no DESC LIMIT 1000`.execute(trx)).rows;
  return rows.map((r) => ({
    ref: `kho.nhap:${r.doc_key}`, docKey: r.doc_key, docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code, partner: r.partner_code,
    total: toNumber(r.total), status: 'done', lines: Number(r.n), source: r.doc_type, reason: SRC_LABEL[r.doc_type] ?? r.doc_type, purposeCode: null,
    direct: false, kiem: true, parents: r.parents ?? [], unpriced: Number(r.unpriced), parentNo: r.doc_no,
  }));
}

export async function dsPhieu(trx: Db, tenantId: string, q: { huong: 'nhap' | 'xuat'; from?: string; to?: string; branchCodes?: string; search?: string }) {
  const type = q.huong === 'nhap' ? 'stock.receipt' : 'stock.issue';
  const branches = (q.branchCodes ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const s = q.search?.trim() ? `%${q.search.trim()}%` : null;
  const rows = (await sql<PhieuRow>`
    SELECT b.doc_ref, b.doc_no, b.doc_date::text AS doc_date, b.branch_code, b.partner_ref, b.title, b.total::text AS total, b.status, b.meta,
           (SELECT jsonb_agg(jsonb_build_object('ref', p.doc_ref, 'type', p.doc_type, 'no', p.doc_no, 'title', p.title) ORDER BY p.doc_date)
              FROM document_links l JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref
             WHERE l.tenant_id = b.tenant_id AND l.from_ref = b.doc_ref AND l.role = 'source') AS parents
      FROM business_documents b
     WHERE b.tenant_id = ${tenantId} AND b.doc_type = ${type}
       AND (${q.from ?? null}::date IS NULL OR b.doc_date >= ${q.from ?? null}::date)
       AND (${q.to ?? null}::date IS NULL OR b.doc_date <= ${q.to ?? null}::date)
       AND (${branches.length === 0} OR b.branch_code = ANY(${branches}::text[]))
       AND (${s}::text IS NULL OR b.doc_no ILIKE ${s} OR b.partner_ref ILIKE ${s} OR b.meta->>'lines' ILIKE ${s})
     ORDER BY b.doc_date DESC, b.doc_no DESC LIMIT 1000`.execute(trx)).rows;
  const purposes = new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM stock_purposes WHERE tenant_id = ${tenantId}`.execute(trx)).rows.map((r) => [r.code, r.name]));
  const docKeys = rows.map((r) => String(r.meta.docKey ?? ''));
  const evRows = (await sql<{ doc_key: string; p: string | null; rc: string | null; dc_no: string | null; sau_no: string | null; sau_st: string | null }>`
    SELECT e.doc_key, e.payload->>'purposeCode' AS p, e.payload->>'reasonCode' AS rc, e.payload->'extra'->'adjustOf'->>'docNo' AS dc_no, s.doc_no AS sau_no, CASE WHEN s.status = 'cancelled' THEN 'posted' ELSE s.status END AS sau_st
      FROM accounting_events e
      LEFT JOIN LATERAL (SELECT x.doc_no, x.status FROM accounting_events x WHERE x.tenant_id = e.tenant_id AND x.payload->'extra'->'adjustOf'->>'docKey' = e.doc_key AND (x.status <> 'cancelled' OR (e.status = 'cancelled' AND x.posted_version IS NOT NULL)) ORDER BY (x.status = 'cancelled'), x.id DESC LIMIT 1) s ON true
     WHERE e.tenant_id = ${tenantId} AND e.doc_key = ANY(${docKeys}::text[])`.execute(trx)).rows;
  const dcOf = new Map(evRows.map((r) => [r.doc_key, r]));
  const purposeOf = new Map(evRows.map((r) => [r.doc_key, r.p]));
  const khongHd = new Set(evRows.filter((r) => r.rc === CHUYEN_KHONG_HD).map((r) => r.doc_key));
  const phieu = rows.map((r) => {
    const src = String(r.meta.sourceDocType ?? '');
    const p = purposeOf.get(String(r.meta.docKey ?? ''));
    return {
      ref: r.doc_ref, docKey: String(r.meta.docKey ?? ''), docNo: r.doc_no, docDate: r.doc_date, branchCode: r.branch_code, partner: r.partner_ref,
      total: toNumber(r.total), status: r.status, lines: Number(r.meta.n ?? 0), source: src,
      reason: p ? purposes.get(p) ?? p : khongHd.has(String(r.meta.docKey ?? '')) ? (q.huong === 'nhap' ? 'Nhận kho không hoá đơn' : 'Chuyển kho không hoá đơn') : SRC_LABEL[src] ?? src, purposeCode: p ?? null,
      direct: /^kho:(nk|xk):/.test(String(r.meta.docKey ?? '')), parents: r.parents ?? [],
      adjustOfNo: dcOf.get(String(r.meta.docKey ?? ''))?.dc_no ?? null,
      adjustedBy: dcOf.get(String(r.meta.docKey ?? ''))?.sau_no ? { docNo: dcOf.get(String(r.meta.docKey ?? ''))!.sau_no!, posted: dcOf.get(String(r.meta.docKey ?? ''))!.sau_st === 'posted' } : null,
      // 0215: số dòng chưa có giá trị (chờ tính giá vốn định giá) — không coi 0 là giá nhập chính thức
      unpriced: Number(r.meta.unpriced ?? 0), parentNo: String(r.meta.parentNo ?? ''), kiem: false,
    };
  });
  if (q.huong !== 'nhap') return phieu;
  // NT-KHO-016: phiếu lập ở Kho + chứng từ kiêm nhập; phiếu phái sinh cũ (trước 0227) còn sót cùng định danh thì giữ phiếu, bỏ dòng kiêm
  const daCo = new Set(phieu.map((r) => r.ref));
  return [...phieu, ...(await chungTuKiemNhap(trx, tenantId, q)).filter((r) => !daCo.has(r.ref))]
    .sort((a, b) => b.docDate.localeCompare(a.docDate) || b.docNo.localeCompare(a.docNo));
}

/** NT-KHO-016: `kho.nhap:<docKey>` của chứng từ kiêm nhập (không có dòng ở sổ chứng từ) → dựng đầu phiếu từ sự việc để đọc dòng sổ kho. */
async function chungTuKiemNhapRow(trx: Db, tenantId: string, ref: string): Promise<(PhieuRow & { doc_type: string }) | undefined> {
  const m = /^kho\.nhap:(.+)$/.exec(ref);
  if (!m || /^kho:(nk|xk):/.test(m[1]!)) return undefined;
  const r = (await chungTuKiemNhap(trx, tenantId, { docKey: m[1]! }))[0];
  if (!r) return undefined;
  return { doc_ref: r.ref, doc_type: 'stock.receipt', doc_no: r.docNo, doc_date: r.docDate, branch_code: r.branchCode, partner_ref: r.partner, title: '', total: String(r.total),
    status: r.status, meta: { docKey: r.docKey, sourceDocType: r.source }, parents: r.parents };
}

export async function chiTietPhieu(trx: Db, tenantId: string, ref: string) {
  const b = (await sql<PhieuRow & { doc_type: string }>`
    SELECT b.doc_ref, b.doc_type, b.doc_no, b.doc_date::text AS doc_date, b.branch_code, b.partner_ref, b.title, b.total::text AS total, b.status, b.meta,
           (SELECT jsonb_agg(jsonb_build_object('ref', p.doc_ref, 'type', p.doc_type, 'no', p.doc_no, 'title', p.title))
              FROM document_links l JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref
             WHERE l.tenant_id = b.tenant_id AND l.from_ref = b.doc_ref AND l.role = 'source') AS parents
      FROM business_documents b WHERE b.tenant_id = ${tenantId} AND b.doc_ref = ${ref} AND b.doc_type IN ('stock.receipt', 'stock.issue')`.execute(trx)).rows[0]
    ?? await chungTuKiemNhapRow(trx, tenantId, ref);
  if (!b) throw Errors.notFound('phiếu kho');
  const docKey = String(b.meta.docKey ?? '');
  const inbound = b.doc_type === 'stock.receipt';
  // Dòng đọc thẳng từ sổ kho (nguồn), không từ ảnh chụp.
  const lines = (await sql<{ id: string; line_no: number; sku: string; item_id: string | null; branch: string; name: string; unit: string; warehouse_code: string; qty: string; amount: string | null; lots: { lotNo: string; expDate: string | null; qty: number }[] | null }>`
    SELECT m.id::text AS id, m.line_no, m.sku, m.item_id::text AS item_id, COALESCE(br.code, '') AS branch, m.name, m.unit, m.warehouse_code, abs(m.qty)::text AS qty, abs(m.amount)::text AS amount,
           (SELECT jsonb_agg(jsonb_build_object('lotNo', il.lot_no, 'expDate', il.exp_date, 'qty', abs(lm.qty)) ORDER BY il.exp_date NULLS LAST)
              FROM inventory_lot_moves lm JOIN item_lots il ON il.id = lm.lot_id WHERE lm.movement_id = m.id) AS lots
      FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id LEFT JOIN branches br ON br.id = m.branch_id
     WHERE m.tenant_id = ${tenantId} AND e.doc_key = ${docKey} AND (CASE WHEN ${inbound} THEN m.qty > 0 ELSE m.qty < 0 END)
     ORDER BY m.line_no, m.id`.execute(trx)).rows;
  // [2026-12-08 kiennt] NT-KHO-010 — phiếu lập ở Kho: kèm nội dung đã lưu (form sửa khi chờ duyệt), người lập; phiếu chờ chưa có sổ kho
  //   thì dòng đọc từ nội dung phiếu (chưa truy vết lô) (đóng góp)
  const direct = /^kho:(nk|xk):/.test(docKey);
  const e = direct ? await suViec(trx, tenantId, docKey) : undefined;
  const dongCho = e && !lines.length ? (e.payload.lines ?? []).map((l, i) => ({ movementId: '', lineNo: i + 1, sku: l.sku, itemId: null, branch: b.branch_code, name: l.name ?? '', unit: l.unit ?? '',
    warehouse: l.warehouseCode ?? e.payload.warehouseCode ?? '', qty: Math.abs(l.qty), amount: l.amount ? Math.abs(l.amount) : null,
    lots: l.lotNo || l.expDate ? [{ lotNo: l.lotNo ?? '', expDate: l.expDate ?? null, qty: Math.abs(l.qty) }] : [] })) : null;
  const ex = (e?.payload.extra ?? {}) as { counterAccount?: string; receiver?: string; parentRef?: string; adjustOf?: DieuChinhKho };
  return {
    ref: b.doc_ref, type: b.doc_type, docKey, docNo: b.doc_no, docDate: b.doc_date, branchCode: b.branch_code, partner: b.partner_ref, total: toNumber(b.total),
    status: b.status, source: String(b.meta.sourceDocType ?? ''), parents: b.parents ?? [],
    lines: dongCho ?? lines.map((l) => ({ movementId: l.id, lineNo: l.line_no, sku: l.sku, itemId: l.item_id, branch: l.branch, name: l.name, unit: l.unit, warehouse: l.warehouse_code, qty: toNumber(l.qty), amount: l.amount === null ? null : toNumber(l.amount), lots: l.lots ?? [] })),
    ...(e ? {
      createdBy: e.created_by ?? '', eventStatus: e.status, adjustOf: ex.adjustOf ?? null,
      noiDung: {
        purposeCode: e.payload.purposeCode ?? '', partnerCode: e.payload.partner?.code ?? '', receiver: ex.receiver ?? '', counterAccount: ex.counterAccount ?? '',
        description: e.payload.description ?? '', warehouseCode: e.payload.warehouseCode ?? '', parentRef: ex.parentRef ?? '',
        lines: (e.payload.lines ?? []).map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name ?? '', unit: l.unit ?? '', qty: Math.abs(l.qty), price: l.amount && l.qty ? Math.abs(l.amount) / Math.abs(l.qty) : 0,
          warehouseCode: l.warehouseCode ?? '', lotNo: l.lotNo ?? '', expDate: l.expDate ?? '' })),
      },
    } : {}),
  };
}

/** doc_key sự việc → doc_ref chứng từ gốc ở sổ chứng từ (liên kết vai 'ledger'); phiếu lập ở Kho giữ kho.nhap / kho.xuat (người gọi tự dựng). */
async function refChungTuGoc(trx: Db, tenantId: string, keys: string[]): Promise<Map<string, string>> {
  const ds = [...new Set(keys.filter((k) => k && !/^kho:(nk|xk):/.test(k)))];
  if (!ds.length) return new Map();
  const rows = (await sql<{ k: string; ref: string }>`
    SELECT DISTINCT ON (substr(l.to_ref, 14)) substr(l.to_ref, 14) AS k, l.from_ref AS ref FROM document_links l
     WHERE l.tenant_id = ${tenantId} AND l.role = 'ledger' AND l.to_ref = ANY(${ds.map((k) => `ledger.event:${k}`)}::text[])
       AND l.from_ref NOT LIKE 'kho.nhap:%' AND l.from_ref NOT LIKE 'kho.xuat:%'
     ORDER BY substr(l.to_ref, 14), l.from_ref`.execute(trx)).rows;
  return new Map(rows.map((r) => [r.k, r.ref]));
}

/** Truy vết một dòng hàng: các lô của dòng → mọi lần lô đó vào / ra kho (mọi đơn vị), kèm phiếu kho. Lô không số: không chỉ ra nguồn. */
export async function truyVet(trx: Db, tenantId: string, movementId: string) {
  const lots = (await sql<{ lot_id: string; lot_no: string; exp_date: string | null; sku: string; purchase_name: string; first_doc_no: string; qty: string }>`
    SELECT il.id::text AS lot_id, il.lot_no, il.exp_date::text AS exp_date, il.sku, il.purchase_name, il.first_doc_no, abs(sum(lm.qty))::text AS qty
      FROM inventory_lot_moves lm JOIN item_lots il ON il.id = lm.lot_id
     WHERE lm.tenant_id = ${tenantId} AND lm.movement_id = ${movementId}::bigint GROUP BY il.id`.execute(trx)).rows;
  const out = [];
  for (const l of lots) {
    if (!l.lot_no) { out.push({ lotNo: '', expDate: l.exp_date, sku: l.sku, qty: toNumber(l.qty), traceable: false, note: 'Lô không số — không xác định được nguồn nhập cụ thể', moves: [] }); continue; }
    const moves = (await sql<{ doc_date: string; kind: string; branch: string; warehouse: string; qty: string; doc_key: string; doc_no: string }>`
      SELECT lm.doc_date::text AS doc_date, lm.kind, COALESCE(br.code, '') AS branch, lm.warehouse_code AS warehouse, sum(lm.qty)::text AS qty, e.doc_key, e.doc_no
        FROM inventory_lot_moves lm JOIN accounting_events e ON e.id = lm.event_id LEFT JOIN branches br ON br.id = lm.branch_id
       WHERE lm.tenant_id = ${tenantId} AND lm.lot_id = ${l.lot_id}::bigint
       GROUP BY lm.doc_date, lm.kind, br.code, lm.warehouse_code, e.doc_key, e.doc_no ORDER BY lm.doc_date, min(lm.id) LIMIT 500`.execute(trx)).rows;
    // [2026-12-09 03:00 PM Nguyễn Văn Thủy] KHO — 0227 chứng từ kiêm nhập / xuất: không còn phiếu kho con; lần vào / ra kho mở thẳng chứng từ gốc
    //   (mua, bán, chuyển kho…) qua liên kết sổ; chỉ phiếu lập ở Kho (kho:nk / kho:xk) mở phiếu kho (đóng góp)
    const goc = await refChungTuGoc(trx, tenantId, moves.map((m) => m.doc_key));
    out.push({
      lotNo: l.lot_no, expDate: l.exp_date, sku: l.sku, purchaseName: l.purchase_name, firstDocNo: l.first_doc_no, qty: toNumber(l.qty), traceable: true,
      moves: moves.map((m) => { const q = toNumber(m.qty); return { date: m.doc_date, kind: m.kind, branch: m.branch, warehouse: m.warehouse, qty: q, docNo: m.doc_no, ref: goc.get(m.doc_key) ?? `kho.${q > 0 ? 'nhap' : 'xuat'}:${m.doc_key}` }; }),
    });
  }
  return out;
}

export async function lyDo(trx: Db, tenantId: string, huong: 'nhap' | 'xuat') {
  const dir = huong === 'nhap' ? 'increase' : 'decrease';
  const rows = (await sql<{ code: string; name: string; account_code: string | null }>`
    SELECT code, name, account_code FROM stock_purposes WHERE tenant_id = ${tenantId} AND is_active AND direction IN (${dir}, 'both')
     ORDER BY sort_order, code`.execute(trx)).rows.map((r) => ({ code: r.code, name: r.name, account: r.account_code, doiTuong: MUC_HE_THONG[r.code]?.doiTuong || null, loaiDoiTuong: MUC_HE_THONG[r.code]?.loaiDoiTuong ?? null }));
  // Mục đích hệ thống chưa có ở đơn vị (tạo sau 0217): vẫn chọn được — lập phiếu thì tự thêm vào danh mục.
  const daCo = new Set((await sql<{ code: string }>`SELECT code FROM stock_purposes WHERE tenant_id = ${tenantId}`.execute(trx)).rows.map((r) => r.code));
  for (const [code, m] of Object.entries(MUC_HE_THONG)) if (m.direction === dir && !daCo.has(code)) rows.push({ code, name: m.name, account: m.accountCode, doiTuong: m.doiTuong || null, loaiDoiTuong: m.loaiDoiTuong });
  return rows;
}

// [2026-12-07 Nguyễn Văn Thủy] KHO10 — phiếu chuyển kho "không hoá đơn" còn hàng chờ hoá đơn mua (đóng góp)
/** Phiếu chuyển kho lý do KHONG-HD (chưa huỷ) có mã hàng còn nằm trong phiếu nhập "Nhập mua chưa có chứng từ" chưa có chứng từ mua. Có hoá đơn → tự rời danh sách. */
export async function chuyenKhongHoaDon(trx: Db, tenantId: string, q: { branchCode?: string }) {
  const rows = (await sql<{ id: string; doc_no: string; doc_date: string; from_branch_code: string; from_warehouse: string; to_branch_code: string; to_warehouse: string; status: string; note: string; lines: { sku: string; name?: string; unit?: string; qty: number }[] }>`
    SELECT t.id::text, t.doc_no, t.doc_date::text AS doc_date, t.from_branch_code, t.from_warehouse, t.to_branch_code, t.to_warehouse, t.status, t.note, t.lines
      FROM stock_transfer_docs t
     WHERE t.tenant_id = ${tenantId} AND t.status <> 'cancelled'
       AND (${q.branchCode ?? null}::text IS NULL OR t.from_branch_code = ${q.branchCode ?? null} OR t.to_branch_code = ${q.branchCode ?? null})
     ORDER BY t.doc_date, t.doc_no LIMIT 500`.execute(trx)).rows;
  // [2026-12-07 Nguyễn Văn Thủy] KHO — không dựa vào lý do người chọn: phiếu chuyển nào mang mã còn chờ hoá đơn mua (phiếu nhập
  // "Nhập mua chưa có chứng từ" của CHI NHÁNH XUẤT chưa có chứng từ mua duyệt) là chuyển kho không hoá đơn — theo chứng từ thực tế (đóng góp)
  const cho = new Set((await sql<{ k: string }>`
    SELECT DISTINCT b.code || '|' || (l->>'sku') AS k FROM accounting_events e JOIN branches b ON b.id = e.branch_id, jsonb_array_elements(e.payload->'lines') l
     WHERE e.tenant_id = ${tenantId} AND e.doc_key LIKE 'kho:nk:%' AND e.payload->>'purposeCode' = ${NHAP_CHO_MUA} AND e.status <> 'cancelled'
       AND NOT EXISTS (SELECT 1 FROM purchase_documents p WHERE p.tenant_id = e.tenant_id AND p.data->>'stockReceiptKey' = e.doc_key AND p.status = 'approved')`.execute(trx)).rows.map((r) => r.k));
  return rows.map((t) => ({ id: t.id, docNo: t.doc_no, docDate: t.doc_date, fromBranchCode: t.from_branch_code, fromWarehouse: t.from_warehouse, toBranchCode: t.to_branch_code,
    toWarehouse: t.to_warehouse, status: t.status, note: t.note, lines: t.lines.map((l) => ({ sku: l.sku, name: l.name ?? '', unit: l.unit ?? '', qty: Number(l.qty), choHoaDon: cho.has(`${t.from_branch_code}|${l.sku}`) })) }))
    .filter((t) => t.lines.some((l) => l.choHoaDon));
}

/**
 * [2026-12-11 Nguyễn Văn Thủy] HOADONZ — tồn theo cờ hoá đơn của dòng sổ kho (inventory_movements.hoa_don, 0231): mỗi mã × chi nhánh × phân kho
 * tồn có hoá đơn (có hoá đơn + bảng kê) và tồn Z (chờ hoá đơn + không hoá đơn) tại ngày; tổng hai phần = tồn (đóng góp)
 */
export async function tonTheoHoaDon(trx: Db, tenantId: string, q: { date?: string; branchCodes?: string; skus?: string; chiZ?: boolean }) {
  const ngay = q.date || new Date().toISOString().slice(0, 10);
  const cn = (q.branchCodes ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const ma = (q.skus ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const r = await sql<{ sku: string; name: string; unit: string; branch_code: string; warehouse_code: string; co_hoa_don: string; bang_ke: string; cho_hoa_don: string; khong_hoa_don: string }>`
    -- [2026-12-23 03:10 PM Nguyễn Văn Thủy] LOI-HDSD-#26 — ĐVT = ĐVT nhỏ nhất (tỉ lệ 1) như số lượng tồn, không lấy ĐVT dòng chứng từ (đóng góp)
    SELECT m.sku, max(m.name) AS name,
           COALESCE((SELECT pu.unit FROM product_units pu WHERE pu.tenant_id = ${tenantId} AND pu.sku = m.sku AND pu.ratio = 1 ORDER BY pu.unit LIMIT 1), max(m.unit)) AS unit,
           b.code AS branch_code, m.warehouse_code,
           sum(m.qty) FILTER (WHERE m.hoa_don = 'co_hoa_don') AS co_hoa_don, sum(m.qty) FILTER (WHERE m.hoa_don = 'bang_ke') AS bang_ke,
           sum(m.qty) FILTER (WHERE m.hoa_don = 'cho_hoa_don') AS cho_hoa_don, sum(m.qty) FILTER (WHERE m.hoa_don = 'khong_hoa_don') AS khong_hoa_don
      FROM inventory_movements m JOIN branches b ON b.id = m.branch_id
     WHERE m.tenant_id = ${tenantId} AND m.doc_date <= ${ngay}::date
       ${cn.length ? sql`AND b.code = ANY(${cn}::text[])` : sql``} ${ma.length ? sql`AND m.sku = ANY(${ma}::text[])` : sql``}
     GROUP BY m.sku, b.code, m.warehouse_code
    HAVING sum(m.qty) <> 0 OR sum(m.qty) FILTER (WHERE m.hoa_don IN ('cho_hoa_don', 'khong_hoa_don')) <> 0
     ORDER BY m.sku, b.code, m.warehouse_code`.execute(trx);
  const n = (x: string | null) => Number(x ?? 0);
  const rows = r.rows.map((x) => {
    const co = n(x.co_hoa_don) + n(x.bang_ke), z = n(x.cho_hoa_don) + n(x.khong_hoa_don);
    return { sku: x.sku, name: x.name, unit: x.unit, branchCode: x.branch_code, warehouseCode: x.warehouse_code,
      coHoaDon: n(x.co_hoa_don), bangKe: n(x.bang_ke), choHoaDon: n(x.cho_hoa_don), khongHoaDon: n(x.khong_hoa_don), tonCoHoaDon: co, tonZ: z, ton: co + z };
  });
  return q.chiZ ? rows.filter((x) => x.tonZ !== 0) : rows;
}

export async function phieuKhoRoutes(app: FastifyInstance) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  // [2026-12-09 kiennt] NT-KHO-011 — xem KHO08 / KHO09 theo quyền chi tiết (documents:read kéo theo) để vai Nhân viên (thủ kho) xem được (đóng góp)
  const read = requirePermission('kho:adjustment-read');
  // [2026-12-26 06:30 PM Nguyễn Văn Thủy] PHAN-QUYEN — KHO08 / KHO09 / KHO10 gác bằng khoá xem của chính màn (khai là phải dùng) (đóng góp)
  const docNhap = requirePermission('kho:receipt-read'), docXuat = requirePermission('kho:issue-read');
  const theoHuong = (lay: (req: FastifyRequest) => string | undefined) => async (req: FastifyRequest, rep: FastifyReply) => {
    const h = lay(req);
    return h === 'nhap' ? docNhap(req, rep) : h === 'xuat' ? docXuat(req, rep) : read(req, rep);
  };
  const huongQ = theoHuong((req) => (req.query as { huong?: string }).huong);
  const huongRef = theoHuong((req) => /^kho\.(nhap|xuat):/.exec((req.query as { ref?: string }).ref ?? '')?.[1]);
  const huong = z.enum(['nhap', 'xuat']);
  r.get('/api/v1/kho/phieu', {
    preHandler: [requireAuthenticated(), huongQ],
    schema: { tags, summary: 'Phiếu nhập kho / phiếu xuất kho (lập ở Kho + sinh từ mua, bán, chuyển kho, kiểm kê…)', querystring: z.object({ huong, from: day.optional(), to: day.optional(), branchCodes: z.string().max(2000).optional(), search: z.string().max(100).optional() }) },
    handler: async (req) => { const rows = cheGia(req, await dsPhieu(db, authOf(req).tenantId, req.query), LUAT_DS()); return ok(rows.value, { total: rows.value.length, page: 1, pageSize: rows.value.length, masked: rows.masked }); },
  });
  r.get('/api/v1/kho/phieu/chi-tiet', {
    preHandler: [requireAuthenticated(), huongRef],
    schema: { tags, summary: 'Một phiếu kho: dòng hàng đọc từ sổ kho, lô, chứng từ cha', querystring: z.object({ ref: z.string().regex(/^kho\.(nhap|xuat):[^\s]{1,190}$/) }) },
    handler: async (req) => { const r = cheGia(req, await chiTietPhieu(db, authOf(req).tenantId, req.query.ref), LUAT_CT()); return ok({ ...r.value, masked: r.masked }); },
  });
  r.get('/api/v1/kho/phieu/ly-do', {
    preHandler: [requireAuthenticated(), huongQ],
    schema: { tags, summary: 'Lý do nhập / xuất (danh mục Mục đích nhập xuất)', querystring: z.object({ huong }) },
    handler: async (req) => ok(await lyDo(db, authOf(req).tenantId, req.query.huong)),
  });
  r.get('/api/v1/kho/phieu/chuyen-khong-hoa-don', {
    preHandler: coMotTrong(perm('kho:report-pending-stock-move-read'), perm('kho:adjustment-read')),
    schema: { tags, summary: 'Phiếu chuyển kho không hoá đơn còn hàng chờ hoá đơn mua', querystring: z.object({ branchCode: z.string().max(64).optional() }) },
    handler: async (req) => { const rows = await chuyenKhongHoaDon(db, authOf(req).tenantId, req.query); return ok(rows, { total: rows.length, page: 1, pageSize: rows.length }); },
  });
  r.get('/api/v1/kho/ton-theo-hoa-don', {
    preHandler: read,
    schema: { tags, summary: 'Tồn theo cờ hoá đơn của dòng sổ kho: tồn có hoá đơn (gồm bảng kê) và tồn Z (chờ / không hoá đơn) theo mã × chi nhánh × kho tại ngày',
      querystring: z.object({ date: day.optional(), branchCodes: z.string().max(2000).optional(), skus: z.string().max(20000).optional(), chiZ: z.enum(['1', '0', 'true', 'false']).optional().transform((x) => x === '1' || x === 'true') }) },
    handler: async (req) => { const rows = await tonTheoHoaDon(db, authOf(req).tenantId, req.query); return ok(rows, { total: rows.length, page: 1, pageSize: rows.length }); },
  });
  r.get('/api/v1/kho/phieu/lich-su-dieu-chinh', {
    preHandler: read,
    schema: { tags, summary: 'Lịch sử điều chỉnh một phiếu kho lập ở Kho: phiếu gốc và các lần điều chỉnh', querystring: z.object({ docKey: z.string().regex(/^kho:(nk|xk):[^\s]{1,160}$/) }) },
    handler: async (req) => { const r = cheGia(req, await lichSuDieuChinhKho(db, authOf(req).tenantId, req.query.docKey), LUAT_LS()); return ok({ ...r.value, masked: r.masked }); },
  });
  r.get('/api/v1/kho/phieu/ton-am', {
    preHandler: read,
    schema: { tags, summary: 'Cảnh báo tồn âm nếu ghi sổ (duyet) / huỷ (huy) phiếu kho lập ở Kho', querystring: z.object({ docKey: z.string().regex(/^kho:(nk|xk):[^\s]{1,160}$/), viec: z.enum(['duyet', 'huy']) }) },
    handler: async (req) => ok(await tonAmSauKho(db, authOf(req).tenantId, req.query.docKey, req.query.viec)),
  });
  r.get('/api/v1/kho/truy-vet', {
    preHandler: read,
    schema: { tags, summary: 'Truy vết một dòng hàng theo lô (nguồn nhập, luân chuyển, xuất)', querystring: z.object({ movementId: z.string().regex(/^\d+$/) }) },
    handler: async (req) => ok(await truyVet(db, authOf(req).tenantId, req.query.movementId)),
  });
  mountActions(app, phieuKhoActions);
}

const huyBody = z.object({ docKey: z.string().min(3).max(160), reason: z.string().trim().max(500).default('') });
const duyetBody = z.object({ docKey: z.string().min(3).max(160) });
export const phieuKhoActions: AnyActionDef[] = [
  defineAction({
    id: 'kho.stock-receipt.create', title: 'Lập / sửa phiếu nhập kho khác (không qua mua hàng) — chờ duyệt; gửi lại cùng khoá không ghi lần hai', tags,
    permission: 'kho:adjustment-create', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: phieuNhapSchema, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-nhap' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_receipt', objectId: (i) => i.key },
    handler: (ctx, i) => lapPhieuNhap(ctx.data.tx, ctx.legacyAuth, i),
  }),
  defineAction({
    id: 'kho.stock-receipt.cancel', title: 'Huỷ phiếu nhập kho lập ở Kho — nháp: huỷ; đã ghi sổ: đảo bút toán và sổ kho', tags,
    permission: 'kho:adjustment-cancel', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: huyBody, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-nhap/huy' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_receipt', objectId: (i) => i.docKey },
    handler: (ctx, i) => huyPhieuNhap(ctx.data.tx, ctx.legacyAuth, i.docKey, i.reason),
  }),
  defineAction({
    id: 'kho.stock-issue.create', title: 'Lập / sửa phiếu xuất kho khác ngay tại Kho — chờ duyệt, kiểm tồn; gửi lại cùng khoá không ghi lần hai', tags,
    permission: 'kho:adjustment-create', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: phieuXuatSchema, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-xuat' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_issue', objectId: (i) => i.key },
    handler: (ctx, i) => lapPhieuXuat(ctx.data.tx, ctx.legacyAuth, i),
  }),
  defineAction({
    id: 'kho.stock-issue.cancel', title: 'Huỷ phiếu xuất kho lập ở Kho — nháp: huỷ; đã ghi sổ: đảo bút toán và sổ kho', tags,
    permission: 'kho:adjustment-cancel', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: huyBody, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-xuat/huy' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_issue', objectId: (i) => i.docKey },
    handler: (ctx, i) => huyPhieuXuat(ctx.data.tx, ctx.legacyAuth, i.docKey, i.reason),
  }),
  // [2026-12-08 kiennt] NT-KHO-010 — duyệt / bỏ duyệt phiếu nhập kho lập ở Kho (quyền riêng kho:adjustment-approve) (đóng góp)
  defineAction({
    id: 'kho.stock-receipt.approve', title: 'Duyệt phiếu nhập kho lập ở Kho — ghi sổ (bút toán + tồn kho); chỉ người được cấp quyền duyệt', tags,
    permission: 'kho:adjustment-approve', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: duyetBody, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-nhap/duyet' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_receipt', objectId: (i) => i.docKey },
    handler: (ctx, i) => duyetPhieu(ctx.data.tx, ctx.legacyAuth, i.docKey),
  }),
  defineAction({
    id: 'kho.stock-receipt.unapprove', title: '(Đã bỏ) Bỏ duyệt phiếu nhập kho — luôn từ chối: dùng Lập điều chỉnh hoặc Huỷ', tags,
    permission: 'kho:adjustment-approve', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: huyBody, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-nhap/bo-duyet' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_receipt', objectId: (i) => i.docKey },
    handler: (ctx, i) => boDuyetPhieu(ctx.data.tx, ctx.legacyAuth, i.docKey, i.reason),
  }),
  // [2026-12-08 kiennt] NT-KHO-010 — duyệt / bỏ duyệt phiếu xuất kho lập ở Kho (quyền riêng kho:adjustment-approve) (đóng góp)
  defineAction({
    id: 'kho.stock-issue.approve', title: 'Duyệt phiếu xuất kho lập ở Kho — ghi sổ (bút toán + tồn kho); chỉ người được cấp quyền duyệt', tags,
    permission: 'kho:adjustment-approve', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: duyetBody, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-xuat/duyet' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_issue', objectId: (i) => i.docKey },
    handler: (ctx, i) => duyetPhieu(ctx.data.tx, ctx.legacyAuth, i.docKey),
  }),
  defineAction({
    id: 'kho.stock-issue.unapprove', title: '(Đã bỏ) Bỏ duyệt phiếu xuất kho — luôn từ chối: dùng Lập điều chỉnh hoặc Huỷ', tags,
    permission: 'kho:adjustment-approve', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: huyBody, output: z.any(),
    expose: { http: { method: 'POST', path: '/api/v1/kho/phieu-xuat/bo-duyet' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_issue', objectId: (i) => i.docKey },
    handler: (ctx, i) => boDuyetPhieu(ctx.data.tx, ctx.legacyAuth, i.docKey, i.reason),
  }),
];
