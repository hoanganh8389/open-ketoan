// @bizcity-layer D modules/ke-toan
// [2026-12-11 08:00 AM kiennt] NT-DM-023 — hạng shop và trọng số phân bổ chi phí chung: danh mục hạng tự khai, gán hạng cho đơn vị loại Cửa hàng, báo cáo shop theo hạng (đóng góp)
/**
 * Dữ liệu gốc để chia chi phí chung của HO / chi nhánh xuống shop: chi phí chuẩn = tổng ÷ Σ trọng số; shop nhận chuẩn × trọng số.
 * Shop = đơn vị đang dùng, tên gọi cấp "Cửa hàng" (hoặc "Shop", "Điểm bán"), không tích "Không nhận phân bổ chi phí chung".
 * Shop không hạng có trọng số 1 (công ty không chia hạng: chia đều). Không ngày hiệu lực: giá trị hiện hành, đổi ghi nhật ký.
 * Chỉ người có quyền màn DM21 (mặc định chủ đơn vị + kế toán trưởng) xem / sửa.
 *
 *   GET  /api/v1/hang-shop               danh mục hạng + số shop đang mang
 *   PUT  /api/v1/hang-shop/:code         thêm / sửa hạng (tên, trọng số, thứ tự, đang dùng, ghi chú)
 *   POST /api/v1/hang-shop/xoa           xoá hạng (không còn đơn vị nào mang)
 *   POST /api/v1/hang-shop/gan           đổi hạng / cờ "không nhận phân bổ" của một hoặc nhiều cửa hàng
 *   GET  /api/v1/hang-shop/bao-cao       mỗi đơn vị cấp trên: số shop từng hạng, không hạng, tổng trọng số; danh sách shop
 *   GET  /api/v1/hang-shop/nhat-ky       nhật ký đổi hạng / trọng số
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, mountActions, sameTx, type AnyActionDef } from '@bizcity/platform/core/actions';
import { db, type Db } from '../../db/client.js';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { dangKyManHinh, quyenThaoTac } from '../../modules/access/man-hinh.js';
import { diffText } from '../../modules/co-cau/co-cau-history.js';
// Ghi hạng vào đơn vị (bảng lõi branches) đi qua service cơ cấu tổ chức (A-17).
import { ganHang, ganInput, laCuaHang } from '../../modules/co-cau/hang-shop-don-vi.js';
export { laCuaHang };

const MAN = 'ke-toan.hang-shop';
dangKyManHinh({
  key: MAN, ma: 'DM21', nhom: 'Kế toán', nhan: 'Hạng shop', duongDan: '/danh-muc/hang-shop',
  // Quyền chỉ theo vai trò khai ở manifest (chủ đơn vị, kế toán trưởng) — không kéo theo từ catalog / documents (NT-DM-023 mục 0.5).
  khongKeoTheo: true,
  thaoTac: {
    xem: { quyen: 'ke-toan:hang-shop-xem', nhan: 'Xem hạng, trọng số, báo cáo shop theo hạng', loai: 'xem' },
    sua: { quyen: 'ke-toan:hang-shop-sua', nhan: 'Thêm / sửa / xoá hạng, đổi hạng của shop', loai: 'ghi' },
  },
});
const Q = (tt: 'xem' | 'sua') => quyenThaoTac(MAN, tt);
const tags = ['Danh mục: Hạng shop'];

/* ------------------------------------------------------------------ đọc */

/** Trọng số 3 số lẻ, bỏ sai số dấu phẩy động. */
const tron3 = (x: number) => Math.round(x * 1000) / 1000;

export interface HangDto { code: string; name: string; weight: number; sortOrder: number; isActive: boolean; note: string; soShop: number; updatedBy: string; updatedAt: string | null }
export interface ShopDto {
  code: string; name: string; parentCode: string | null; path: string; isActive: boolean;
  /** Tên gọi cấp là Cửa hàng. */ laShop: boolean;
  noCostAllocation: boolean;
  /** Shop đang dùng, không tích "không nhận phân bổ" — có trong báo cáo / phân bổ. */ nhanPhanBo: boolean;
  tierCode: string | null; tierName: string | null; weight: number;
}

export async function dsHang(trx: Db, tenantId: string): Promise<HangDto[]> {
  return (await sql<HangDto & { weight: string }>`
    SELECT t.code, t.name, t.weight, t.sort_order AS "sortOrder", t.is_active AS "isActive", t.note, t.updated_by AS "updatedBy", t.updated_at AS "updatedAt",
           (SELECT count(*)::int FROM branches b WHERE b.shop_tier_id = t.id) AS "soShop"
      FROM shop_tiers t WHERE t.tenant_id = ${tenantId} ORDER BY t.sort_order, t.weight, t.code`.execute(trx)).rows.map((r) => ({ ...r, weight: Number(r.weight) }));
}

/** Mọi đơn vị kèm hạng, trọng số (không hạng = 1) — bộ chạy phân bổ chi phí chung gọi lại hàm này. */
export async function shopVaTrongSo(trx: Db, tenantId: string): Promise<ShopDto[]> {
  const rows = (await sql<{ code: string; name: string; parent_code: string | null; unit_path: string; is_active: boolean; level_label: string; no_cost_allocation: boolean; tier_code: string | null; tier_name: string | null; weight: string | null }>`
    SELECT b.code, b.name, p.code AS parent_code, b.unit_path, b.is_active, b.level_label, b.no_cost_allocation, t.code AS tier_code, t.name AS tier_name, t.weight
      FROM branches b LEFT JOIN branches p ON p.id = b.unit_parent_id LEFT JOIN shop_tiers t ON t.id = b.shop_tier_id
     WHERE b.tenant_id = ${tenantId} ORDER BY b.unit_path, b.code`.execute(trx)).rows;
  return rows.map((r) => {
    const laShop = laCuaHang(r.level_label);
    return {
      code: r.code, name: r.name, parentCode: r.parent_code, path: r.unit_path || r.code, isActive: r.is_active, laShop, noCostAllocation: r.no_cost_allocation,
      nhanPhanBo: laShop && r.is_active && !r.no_cost_allocation, tierCode: r.tier_code, tierName: r.tier_name, weight: r.weight === null ? 1 : Number(r.weight),
    };
  });
}

export interface DongBaoCao { code: string; name: string; path: string; level: number; theoHang: Record<string, number>; khongHang: number; soShop: number; tongTrongSo: number }

/** Mỗi đơn vị không phải cửa hàng có ít nhất một shop nhận phân bổ bên dưới (mọi cấp): đếm theo hạng, tổng trọng số. */
export async function baoCaoShopTheoHang(trx: Db, tenantId: string) {
  const [units, hang] = [await shopVaTrongSo(trx, tenantId), await dsHang(trx, tenantId)];
  const byCode = new Map(units.map((u) => [u.code, u]));
  const dong = new Map<string, DongBaoCao>();
  for (const s of units.filter((u) => u.nhanPhanBo)) {
    const seen = new Set<string>([s.code]);
    for (let p = s.parentCode ? byCode.get(s.parentCode) : undefined; p && !seen.has(p.code); p = p.parentCode ? byCode.get(p.parentCode) : undefined) {
      seen.add(p.code);
      if (p.laShop) continue; // cửa hàng nằm dưới cửa hàng: chỉ tính ở cấp trên không phải cửa hàng
      const d = dong.get(p.code) ?? dong.set(p.code, { code: p.code, name: p.name, path: p.path, level: p.path.split('/').length, theoHang: {}, khongHang: 0, soShop: 0, tongTrongSo: 0 }).get(p.code)!;
      if (s.tierCode) d.theoHang[s.tierCode] = (d.theoHang[s.tierCode] ?? 0) + 1; else d.khongHang++;
      d.soShop++;
      d.tongTrongSo = tron3(d.tongTrongSo + s.weight);
    }
  }
  return {
    hang: hang.map(({ code, name, weight, isActive }) => ({ code, name, weight, isActive })),
    dong: [...dong.values()].sort((a, b) => a.path.localeCompare(b.path)),
    shop: units.filter((u) => u.nhanPhanBo),
    /** Đơn vị loại cửa hàng không có trong báo cáo (ngừng hoạt động / không nhận phân bổ). */
    loaiTru: units.filter((u) => u.laShop && !u.nhanPhanBo).map(({ code, name, isActive, noCostAllocation }) => ({ code, name, isActive, noCostAllocation })),
  };
}

/* ------------------------------------------------------------------ ghi */

export const hangInput = z.object({
  name: z.string().trim().min(1, 'Nhập tên hạng').max(120),
  weight: z.number({ error: 'Trọng số phải lớn hơn 0' }).refine((x) => x > 0, 'Trọng số phải lớn hơn 0').refine((x) => x <= 99999, 'Trọng số tối đa 99999'),
  sortOrder: z.number().int().min(0).max(100000).default(0),
  isActive: z.boolean().default(true),
  note: z.string().trim().max(500).default(''),
});
const MA = z.string().trim().regex(/^[A-Za-z0-9_.-]{1,32}$/, 'Mã hạng gồm chữ, số, dấu _ . - (tối đa 32 ký tự)');

async function nguoiGhi(trx: Db, auth: AuthContext) {
  await sql`SELECT set_config('ketoan.actor_name', ${auth.actorName || auth.actor}, true)`.execute(trx);
}
const hangCua = async (trx: Db, tenantId: string, code: string) => (await sql<{ id: string; code: string; name: string; weight: string; sort_order: number; is_active: boolean; note: string }>`
  SELECT id, code, name, weight, sort_order, is_active, note FROM shop_tiers WHERE tenant_id = ${tenantId} AND lower(code) = lower(${code})`.execute(trx)).rows[0];
const soDonViMang = async (trx: Db, id: string) => (await sql<{ c: number }>`SELECT count(*)::int AS c FROM branches WHERE shop_tier_id = ${id}`.execute(trx)).rows[0]!.c;

export async function luuHang(trx: Db, auth: AuthContext, code: string, input: z.infer<typeof hangInput>) {
  await nguoiGhi(trx, auth);
  const cu = await hangCua(trx, auth.tenantId, code);
  const sau = { name: input.name, weight: tron3(input.weight), sortOrder: input.sortOrder, isActive: input.isActive, note: input.note };
  if (!cu) {
    await sql`INSERT INTO shop_tiers (tenant_id, code, name, weight, sort_order, is_active, note, created_by, updated_by)
      VALUES (${auth.tenantId}, ${code}, ${sau.name}, ${sau.weight}, ${sau.sortOrder}, ${sau.isActive}, ${sau.note}, ${auth.actorName || auth.actor}, ${auth.actorName || auth.actor})`.execute(trx);
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'hang_shop.create', objectType: 'shop_tier', objectId: code, after: { code, ...sau } });
    return { code, taoMoi: true };
  }
  if (cu.is_active && !sau.isActive) {
    const n = await soDonViMang(trx, cu.id);
    if (n) throw Errors.conflict(`Hạng ${cu.code} đang có ${n} shop mang — đổi hạng các shop đó trước khi ngừng dùng`);
  }
  await sql`UPDATE shop_tiers SET name = ${sau.name}, weight = ${sau.weight}, sort_order = ${sau.sortOrder}, is_active = ${sau.isActive}, note = ${sau.note},
    updated_by = ${auth.actorName || auth.actor}, updated_at = now() WHERE id = ${cu.id}`.execute(trx);
  const truoc = { name: cu.name, weight: Number(cu.weight), sortOrder: cu.sort_order, isActive: cu.is_active, note: cu.note };
  if (JSON.stringify(truoc) !== JSON.stringify(sau)) await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'hang_shop.update', objectType: 'shop_tier', objectId: cu.code, before: truoc, after: sau });
  return { code: cu.code, taoMoi: false };
}

export async function xoaHang(trx: Db, auth: AuthContext, code: string) {
  const cu = await hangCua(trx, auth.tenantId, code);
  if (!cu) throw Errors.notFound(`hạng ${code}`);
  const n = await soDonViMang(trx, cu.id);
  if (n) throw Errors.conflict(`Hạng ${cu.code} đang có ${n} shop mang — bỏ hạng ở các shop đó trước khi xoá`);
  await sql`DELETE FROM shop_tiers WHERE id = ${cu.id}`.execute(trx);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'hang_shop.delete', objectType: 'shop_tier', objectId: cu.code, before: { name: cu.name, weight: Number(cu.weight) } });
  return { code: cu.code };
}

/** Nhật ký đổi hạng (thêm / sửa / xoá, trọng số cũ → mới). Ghi qua action: dòng nằm trong after_data.notes.audit. */
export async function nhatKyHang(trx: Db, tenantId: string) {
  const rows = (await sql<{ created_at: Date; actor: string; e: { action?: string; objectId?: string; before?: unknown; after?: unknown } }>`
    SELECT a.created_at, COALESCE(NULLIF(u.full_name, ''), u.email, a.actor) AS actor, e
      FROM audit_logs a LEFT JOIN users u ON a.actor = 'user:' || u.id::text AND u.tenant_id = a.tenant_id
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(a.after_data -> 'notes' -> 'audit', '[]'::jsonb)) e
     WHERE a.tenant_id = ${tenantId} AND a.object_type = 'shop_tier' AND e ->> 'action' LIKE 'hang_shop.%'
     ORDER BY a.created_at DESC, a.id DESC LIMIT 300`.execute(trx)).rows;
  const VIEC: Record<string, string> = { create: 'Thêm', update: 'Sửa', delete: 'Xoá' };
  return rows.map((r) => {
    const verb = (r.e.action ?? '').split('.').pop() ?? '';
    return { at: r.created_at.toISOString(), by: r.actor, code: String(r.e.objectId ?? ''), action: VIEC[verb] ?? verb, changes: verb === 'delete' ? [] : diffText(r.e.before, r.e.after) };
  });
}

/* ------------------------------------------------------------------ đường */

const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);
const hangActions: AnyActionDef[] = [
  defineAction({
    id: 'ke-toan.hang-shop.luu', title: 'Thêm / sửa hạng shop (tên, trọng số phân bổ)', tags,
    get permission() { return Q('sua'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: hangInput.extend({ code: MA }), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/hang-shop/:code' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'shop_tier', objectId: (i) => String(i.code) },
    handler: (ctx, input) => { const { code, ...body } = input; return sameTx(ctx.data.tx, (trx) => luuHang(trx, ctx.legacyAuth, code, body)); },
  }),
  defineAction({
    id: 'ke-toan.hang-shop.xoa', title: 'Xoá hạng shop (không còn shop mang)', tags,
    get permission() { return Q('sua'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ code: MA }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/hang-shop/xoa' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'shop_tier', objectId: (i) => String(i.code) },
    handler: (ctx, input) => sameTx(ctx.data.tx, (trx) => xoaHang(trx, ctx.legacyAuth, input.code)),
  }),
  defineAction({
    id: 'ke-toan.hang-shop.gan', title: 'Đổi hạng shop / cờ không nhận phân bổ của cửa hàng', tags,
    get permission() { return Q('sua'); }, effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: ganInput, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/hang-shop/gan' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'branch', objectId: (i) => (i.codes as string[]).slice(0, 20).join(',') },
    handler: (ctx, input) => sameTx(ctx.data.tx, (trx) => ganHang(trx, ctx.legacyAuth, input)),
  }),
];

export async function hangShopRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const xem = requirePermission(Q('xem'));
  r.get('/api/v1/hang-shop', { preHandler: xem, schema: { tags, summary: 'Danh mục hạng shop + số shop đang mang' }, handler: async (req) => ok(await dsHang(db, authOf(req).tenantId)) });
  r.get('/api/v1/hang-shop/bao-cao', { preHandler: xem, schema: { tags, summary: 'Shop theo hạng: mỗi đơn vị cấp trên số shop từng hạng, không hạng, tổng trọng số' }, handler: async (req) => ok(await baoCaoShopTheoHang(db, authOf(req).tenantId)) });
  r.get('/api/v1/hang-shop/nhat-ky', { preHandler: xem, schema: { tags, summary: 'Nhật ký thêm / sửa / xoá hạng shop' }, handler: async (req) => ok(await nhatKyHang(db, authOf(req).tenantId)) });
  mountActions(app, hangActions);
}
