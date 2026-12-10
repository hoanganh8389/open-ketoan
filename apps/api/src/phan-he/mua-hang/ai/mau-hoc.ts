// @bizcity-layer D modules/mua-hang
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 §3.5: MẪU HỌC — người dùng dạy AI (gợi ý chữ + các lần sửa lại), lần sau văn bản khớp phạm vi thì
// mẫu được đưa vào câu lệnh. Không xoá mẫu: tắt (Ngừng dùng) — đúng quy ước không có nút xoá (đóng góp)
import { sql } from 'kysely';
import { z } from 'zod';
import type { Db } from '../../../db/client.js';
import { Errors } from '../../../core/errors.js';

export const suaLaiSchema = z.object({ truong: z.string().trim().min(1).max(200), aiDoc: z.string().max(1000).default(''), dungLa: z.string().max(1000).default('') });
export const mauHocObject = z.object({
  id: z.string().regex(/^\d+$/).optional(),
  ten: z.string().trim().min(1, 'Nhập tên mẫu').max(200),
  phamVi: z.object({
    mst: z.string().trim().max(32).default(''),
    maDoiTac: z.string().trim().max(64).default(''),
    loaiVanBan: z.string().trim().max(64).default(''),
    tuKhoa: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
  }).prefault({}),
  goiY: z.string().trim().max(3000).default(''),
  suaLai: z.array(suaLaiSchema).max(200).default([]),
  isActive: z.boolean().default(true),
});
export const mauHocInput = mauHocObject.refine((x) => x.goiY || x.suaLai.length, { message: 'Nhập gợi ý cho AI hoặc ít nhất một lần sửa lại', path: ['goiY'] });
export type MauHocInput = z.infer<typeof mauHocObject>;
export interface MauHoc extends MauHocInput { id: string; soLanDung: number; createdBy: string; createdAt: string; updatedBy: string; updatedAt: string }

interface Row { id: string; ten: string; pham_vi: MauHocInput['phamVi']; goi_y: string; sua_lai: MauHocInput['suaLai']; is_active: boolean; so_lan_dung: number; created_by: string; created_at: Date; updated_by: string; updated_at: Date }
const toMau = (r: Row): MauHoc => ({
  id: String(r.id), ten: r.ten, phamVi: { ...{ mst: '', maDoiTac: '', loaiVanBan: '', tuKhoa: [] as string[] }, ...(r.pham_vi ?? {}) }, goiY: r.goi_y, suaLai: r.sua_lai ?? [], isActive: r.is_active, soLanDung: r.so_lan_dung,
  createdBy: r.created_by, createdAt: new Date(r.created_at).toISOString(), updatedBy: r.updated_by, updatedAt: new Date(r.updated_at).toISOString(),
});

export async function dsMauHoc(trx: Db, tenantId: string, chiDangDung = false): Promise<MauHoc[]> {
  const rows = (await sql<Row>`SELECT id::text AS id, ten, pham_vi, goi_y, sua_lai, is_active, so_lan_dung, created_by, created_at, updated_by, updated_at
    FROM ai_mau_hoc WHERE tenant_id = ${tenantId} ${chiDangDung ? sql`AND is_active` : sql``} ORDER BY is_active DESC, updated_at DESC`.execute(trx)).rows;
  return rows.map(toMau);
}

export async function luuMauHoc(trx: Db, tenantId: string, actor: string, m: MauHocInput): Promise<{ id: string; truoc: MauHoc | null }> {
  if (m.id) {
    const cu = (await dsMauHoc(trx, tenantId)).find((x) => x.id === m.id);
    if (!cu) throw Errors.notFound(`mẫu học ${m.id}`);
    await sql`UPDATE ai_mau_hoc SET ten = ${m.ten}, pham_vi = ${JSON.stringify(m.phamVi)}::jsonb, goi_y = ${m.goiY}, sua_lai = ${JSON.stringify(m.suaLai)}::jsonb,
      is_active = ${m.isActive}, updated_by = ${actor}, updated_at = now() WHERE tenant_id = ${tenantId} AND id = ${m.id}::bigint`.execute(trx);
    return { id: m.id, truoc: cu };
  }
  const r = (await sql<{ id: string }>`INSERT INTO ai_mau_hoc (tenant_id, ten, pham_vi, goi_y, sua_lai, is_active, created_by, updated_by)
    VALUES (${tenantId}, ${m.ten}, ${JSON.stringify(m.phamVi)}::jsonb, ${m.goiY}, ${JSON.stringify(m.suaLai)}::jsonb, ${m.isActive}, ${actor}, ${actor}) RETURNING id::text AS id`.execute(trx)).rows[0]!;
  return { id: r.id, truoc: null };
}

/** Phạm vi mẫu dạng chữ (đưa vào câu lệnh để AI tự xét văn bản có khớp không). */
export function phamViChu(p: MauHocInput['phamVi']): string {
  return [p.mst && `MST ${p.mst}`, p.maDoiTac && `đối tác ${p.maDoiTac}`, p.loaiVanBan && `loại ${p.loaiVanBan}`, p.tuKhoa.length && `tiêu đề / nội dung có: ${p.tuKhoa.join(', ')}`].filter(Boolean).join('; ');
}

/** Mẫu có khớp kết quả đã đọc (để đếm số lần dùng). Phạm vi trống = khớp mọi văn bản. */
export function khopKetQua(p: MauHocInput['phamVi'], kq: { mst: string[]; loai: string; chu: string; maDoiTac: string }): boolean {
  if (p.mst && !kq.mst.includes(p.mst.replace(/[^\dA-Za-z-]/g, '').toUpperCase())) return false;
  if (p.maDoiTac && p.maDoiTac !== kq.maDoiTac) return false;
  if (p.loaiVanBan && p.loaiVanBan !== kq.loai) return false;
  if (p.tuKhoa.length && !p.tuKhoa.some((t) => kq.chu.toLowerCase().includes(t.toLowerCase()))) return false;
  return true;
}

export async function demDung(trx: Db, tenantId: string, ids: string[]) {
  if (ids.length) await sql`UPDATE ai_mau_hoc SET so_lan_dung = so_lan_dung + 1 WHERE tenant_id = ${tenantId} AND id::text = ANY(${ids}::text[])`.execute(trx);
}
