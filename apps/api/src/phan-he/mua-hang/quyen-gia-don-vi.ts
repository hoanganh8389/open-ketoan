// @bizcity-layer D modules/mua-hang
// [2026-12-10 kiennt] NT-MH-057 — giá và chính sách THUỘC HỢP ĐỒNG theo đơn vị: Chủ đơn vị khai / xem mọi đơn vị; người dùng khác
//   chỉ khai cho chi nhánh đang làm việc (được cấp quyền) và chỉ xem giá / chính sách của Công ty, chi nhánh đó và cấp trên (đóng góp)
/**
 * PHẠM VI GIÁ THEO ĐƠN VỊ (NT-MH-057) — chỉ áp cho dòng giá / chính sách có số hợp đồng; giá ngoài hợp đồng như cũ.
 * - Chủ đơn vị (vai trò quản trị đơn vị, chính hoặc gán thêm) và khoá API: không giới hạn.
 * - Người dùng khác: chi nhánh đang làm việc = header X-Chi-Nhanh của yêu cầu; phải nằm trong phạm vi làm việc (quyền theo chi nhánh).
 *     · xem: dòng của Công ty (không đơn vị) + chi nhánh đang làm việc + các cấp trên của nó;
 *     · khai: chỉ dòng có đơn vị = chi nhánh đang làm việc hoặc đơn vị con của nó (giá Công ty, chi nhánh khác → 403).
 *   Chưa chọn chi nhánh / chi nhánh ngoài quyền: chỉ xem dòng Công ty, không khai được.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { FastifyReply, FastifyRequest, HookHandlerDoneFunction } from 'fastify';
import { ADMIN_ROLES, type AuthContext } from '@bizcity/platform/core/auth';
import { scopeBranches, type Policy } from '@bizcity/mua-hang-domain';
import { Errors } from '../../core/errors.js';
import { quyenTheoChiNhanh } from '../../modules/access/quyen-chi-nhanh.js';
import { branchTree } from './cay-don-vi.js';
import type { Db } from '../../db/client.js';

const kho = new AsyncLocalStorage<{ dangLam: string }>();
const giaiMa = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Hook onRequest: ghi chi nhánh đang làm việc (header X-Chi-Nhanh) để lệnh / action trong phân hệ đọc được. */
export function ganChiNhanhLamViec(req: FastifyRequest, _reply: FastifyReply, done: HookHandlerDoneFunction): void {
  const h = req.headers['x-chi-nhanh'];
  kho.run({ dangLam: typeof h === 'string' ? giaiMa(h).trim() : '' }, done);
}

export type PhamViGia =
  | { chu: true }
  | { chu: false; dangLam: string; xem: ReadonlySet<string>; khai: ReadonlySet<string> };

const KHONG_GIOI_HAN: PhamViGia = { chu: true };

/** Người dùng là Chủ đơn vị (vai trò quản trị toàn đơn vị, chính hoặc gán thêm). */
export const laChuDonVi = (auth: AuthContext): boolean => [auth.role, ...(auth.roles ?? [])].some((r) => !!r && ADMIN_ROLES.has(r));

/** Phạm vi xem / khai giá thuộc hợp đồng của người gọi. `dangLam` truyền thẳng khi chạy ngoài yêu cầu HTTP (test). */
export async function phamViGia(trx: Db, auth: AuthContext, dangLam = kho.getStore()?.dangLam ?? ''): Promise<PhamViGia> {
  if (auth.kind !== 'user' || laChuDonVi(auth)) return KHONG_GIOI_HAN;
  if (!dangLam) return { chu: false, dangLam, xem: new Set(), khai: new Set() };
  const q = await quyenTheoChiNhanh(auth);
  if (q.branches && !q.branches.includes(dangLam)) return { chu: false, dangLam, xem: new Set(), khai: new Set() };
  const cay = await branchTree(trx, auth.tenantId);
  return { chu: false, dangLam, xem: new Set(cay.up(dangLam)), khai: new Set(cay.down(dangLam)) };
}

/** Dòng giá xem được: ngoài hợp đồng, của Công ty, hoặc của đơn vị trong phạm vi xem. */
export function locGia<T extends { contractCode?: string; branchCode?: string }>(pv: PhamViGia, rows: T[]): T[] {
  return pv.chu ? rows : rows.filter((r) => !r.contractCode || !r.branchCode || pv.xem.has(r.branchCode));
}

/** Chính sách xem được: ngoài hợp đồng, áp mọi đơn vị, hoặc có đơn vị áp dụng trong phạm vi xem. */
export function locChinhSach<T extends Pick<Policy, 'scope'>>(pv: PhamViGia, ps: T[]): T[] {
  if (pv.chu) return ps;
  return ps.filter((p) => { const dv = scopeBranches(p.scope); return !p.scope.contractCode || !dv.length || dv.some((c) => pv.xem.has(c)); });
}

const tuChoi = (pv: Exclude<PhamViGia, { chu: true }>, viec: string) => Errors.forbidden(pv.dangLam && pv.khai.size
  ? `Chỉ Chủ đơn vị khai ${viec} cho Công ty hoặc chi nhánh khác — bạn đang làm việc ở ${pv.dangLam}, chỉ khai được cho ${pv.dangLam} (và đơn vị con)`
  : `Chỉ Chủ đơn vị khai ${viec} cho Công ty hoặc chi nhánh khác — chọn chi nhánh làm việc được cấp quyền để khai ${viec} riêng của chi nhánh`);

/** Kiểm một dòng giá thuộc hợp đồng (trước và sau khi sửa): đơn vị phải trong phạm vi khai. */
export function kiemKhaiGia(pv: PhamViGia, dong: { contractCode?: string | null; branchCode?: string | null } | undefined): void {
  if (pv.chu || !dong?.contractCode) return;
  if (!dong.branchCode || !pv.khai.has(dong.branchCode)) throw tuChoi(pv, 'giá');
}

/** Kiểm một chính sách thuộc hợp đồng (trước và sau khi sửa): mọi đơn vị áp dụng phải trong phạm vi khai; trống (= Công ty) bị chặn. */
export function kiemKhaiChinhSach(pv: PhamViGia, p: Pick<Policy, 'scope'> | undefined): void {
  if (pv.chu || !p?.scope.contractCode) return;
  const dv = scopeBranches(p.scope);
  if (!dv.length || dv.some((c) => !pv.khai.has(c))) throw tuChoi(pv, 'chính sách');
}

/** Chỉ Chủ đơn vị (việc chạm nhiều đơn vị một lúc, vd đưa giá ngoài hợp đồng vào hợp đồng). */
export function chiChuDonVi(pv: PhamViGia, viec: string): void {
  if (!pv.chu) throw Errors.forbidden(`Chỉ Chủ đơn vị ${viec}`);
}
