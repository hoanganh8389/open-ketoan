// @bizcity-layer M data/masterdata
// [2026-11-20 Nguyễn Văn Thủy] CƠ CẤU MỘT BẢNG (0173, 0174): đơn vị (branches) – phân kho – bộ phận; cây cũ org_units đã bỏ (đóng góp)
/**
 * Mọi cấp là một ĐƠN VỊ (dòng branches, item_id cn_…): có cha, đường dẫn, cấp, tên gọi cấp tuỳ đặt, MST (trống = theo cấp gần nhất có khai),
 * tên in chứng từ, địa chỉ, điện thoại. Phân kho (warehouses.branch_id) và bộ phận (dimensions department .branch_id) thuộc đơn vị.
 * Tạo đơn vị là tự có một bộ phận (trigger branches_own_department).
 *
 *   GET  /api/v1/co-cau                         { units, warehouses, departments }
 *   POST /api/v1/co-cau/units                   thêm đơn vị
 *   PATCH /api/v1/co-cau/units/:code            sửa / đổi cha / đổi mã / ngừng
 *   PUT  /api/v1/co-cau/departments/:code       thêm / sửa bộ phận (thuộc đơn vị)
 *   POST /api/v1/co-cau/delete                  xoá vĩnh viễn đơn vị + mọi thứ bên trong (dryRun = xem ảnh hưởng)
 *   GET  /api/v1/co-cau/doi-cha?code=           lịch sử đổi cha (JSONL co-cau-doi-cha)
 *   GET  /api/v1/co-cau/units/:code/ho-so?ngay=  hồ sơ đơn vị tại một ngày (BL-15, ho-so-don-vi.ts)
 *   GET  /api/v1/co-cau/units/:code/anh-huong   xem trước ảnh hưởng khi đổi cấp / MST (BL-15, anh-huong-doi-cap.ts)
 *   GET  /api/v1/co-cau/lich?code=              thay đổi đã lên lịch; POST /api/v1/co-cau/lich/huy huỷ một lịch (BL-15, lich-co-cau.ts)
 *   GET  /api/v1/org-units/tree                 cây dạng "nút + chi nhánh" cho bộ lọc báo cáo, tồn max, giá bán (cay-tuong-thich.ts)
 *   GET  /api/v1/org-units/purchase-units       đơn vị mua hàng (kho tổng)
 * Phân kho thêm / sửa qua /api/v1/warehouses (branchCode = mã đơn vị).
 * Sau mỗi lần ghi: tính lại đường dẫn + cấp, kho tổng mua hàng và phân cấp shop (dongBoCoCau).
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { authOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { db, type Db } from '../../db/client.js';
import { appendRunLog, readRunLog } from '@bizcity/platform/core/run-log';
import { usedDimensionCodes } from '@ketoan/kernel';
import { sameTx, type ActionTx, defineAction, mountActions, type AnyActionDef } from '@bizcity/platform/core/actions';
import { branchService } from '../branches/branch.service.js';
import { khoaCoCau, phatSinhCoCau, phatSinhOut } from './phat-sinh.js';
import { checkConfigPassword } from '@bizcity/platform/core/security/tool-password';
import { orgTree, purchaseUnits, syncBranchLevels } from './cay-tuong-thich.js';
// [2026-12-27 11:25 AM Johnny Chu - Chu Hoàng Anh] BL-15 — ngày hiệu lực có tác dụng (luật 1–5), hồ sơ tại ngày, xem trước ảnh hưởng, lịch đổi
import { registerJobs } from '@bizcity/platform/core/jobs';
import { workspaceWhere } from '@bizcity/module-sdk';
import { cachDoi, doiCha, doiMst, dsLich, huyLich, lichApCoCau, ngayHieuLuc, type CachDoi } from './lich-co-cau.js';
import { hoSoDonVi } from './ho-so-don-vi.js';
import { anhHuongDoiCap } from './anh-huong-doi-cap.js';

const tags = ['Danh mục: Cơ cấu tổ chức'];
const MST = /^$|^[0-9]{10}(-[0-9]{3})?$/;

export interface UnitDto {
  uid: string; code: string; name: string; parentCode: string | null; path: string; level: number; levelLabel: string; sortOrder: number;
  taxCode: string; taxUsed: string; taxFrom: string | null;
  companyName: string; address: string; phone: string; note: string; isActive: boolean; departmentCode: string | null;
  createdBy: string; createdAt: string | null; updatedBy: string; updatedAt: string | null;
  /** [2026-12-11 08:00 AM kiennt] NT-DM-023 — hạng shop (null = không hạng, trọng số 1), cờ không nhận phân bổ chi phí chung (đóng góp) */
  shopTierCode: string | null; shopTierName: string | null; shopWeight: number; noCostAllocation: boolean;
}
/** Người tạo / ngày tạo / người sửa / ngày sửa (cột ẩn sẵn ở bảng). */
interface Dau { createdBy: string; createdAt: string | null; updatedBy: string; updatedAt: string | null }
export interface WhDto { uid: string; code: string; name: string; branchCode: string; typeCode: string; typeName: string; isDefault: boolean; isActive: boolean; address: string; note: string }
export interface DeptDto { uid: string; code: string; name: string; branchCode: string | null; parentCode: string | null; isActive: boolean; note: string }

/* ------------------------------------------------------------------ đọc */

interface URow { id: string; uid: string; code: string; name: string; parent_code: string | null; unit_path: string; unit_level: number; level_label: string; sort_order: number; tax_code: string; company_name: string; address: string | null; phone: string; note: string; is_active: boolean; department_code: string | null; unit_parent_id: string | null; created_by: string; created_at: string | null; updated_by: string; updated_at: string | null; tier_code: string | null; tier_name: string | null; tier_weight: string | null; no_cost_allocation: boolean }

async function loadUnits(trx: Db, tenantId: string): Promise<URow[]> {
  return (await sql<URow>`
    SELECT b.id, b.uid, b.code, b.name, p.code AS parent_code, b.unit_path, b.unit_level, b.level_label, b.sort_order, b.tax_code, b.company_name, b.address, b.phone, b.note,
           b.is_active, b.department_code, b.unit_parent_id, b.created_by, b.created_at, b.updated_by, b.updated_at,
           t.code AS tier_code, t.name AS tier_name, t.weight AS tier_weight, b.no_cost_allocation
      FROM branches b LEFT JOIN branches p ON p.id = b.unit_parent_id LEFT JOIN shop_tiers t ON t.id = b.shop_tier_id
     WHERE b.tenant_id = ${tenantId} ORDER BY b.unit_path`.execute(trx)).rows;
}

// [2026-12-17 09:50 PM Nguyễn Văn Thủy] DM16-GON — mục đã có chứng từ mà xoá bằng mật khẩu: sổ sách không xoá được nên chỉ gỡ khỏi danh mục (ngừng dùng + ghi catalog_trash, catalog = 'co-cau', row_key = u:/w:/d:MÃ) (đóng góp)
const THUNG_RAC = 'co-cau';
async function daGo(trx: Db, tenantId: string): Promise<Set<string>> {
  return new Set((await sql<{ k: string }>`SELECT row_key AS k FROM catalog_trash WHERE tenant_id = ${tenantId} AND catalog = ${THUNG_RAC}`.execute(trx)).rows.map((r) => r.k));
}

export async function coCau(trx: Db, tenantId: string) {
  const go = await daGo(trx, tenantId);
  const rows = (await loadUnits(trx, tenantId)).filter((r) => !go.has(`u:${r.code}`));
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  // MST: của mình, trống thì cấp gần nhất có khai.
  const mst = (r: URow): [string, string | null] => {
    for (let x: URow | undefined = r, n = 0; x && n < 40; x = x.unit_parent_id ? byId.get(String(x.unit_parent_id)) : undefined, n++) {
      if (x.tax_code && MST.test(x.tax_code.trim())) return [x.tax_code.trim(), x === r ? null : x.code];
    }
    return ['', null];
  };
  const units: UnitDto[] = rows.map((r) => {
    const [taxUsed, taxFrom] = mst(r);
    return {
      uid: r.uid, code: r.code, name: r.name, parentCode: r.parent_code, path: r.unit_path || r.code, level: r.unit_level, levelLabel: r.level_label, sortOrder: r.sort_order,
      taxCode: r.tax_code, taxUsed, taxFrom, companyName: r.company_name, address: r.address ?? '', phone: r.phone, note: r.note, isActive: r.is_active, departmentCode: r.department_code,
      createdBy: r.created_by, createdAt: r.created_at, updatedBy: r.updated_by, updatedAt: r.updated_at,
      shopTierCode: r.tier_code, shopTierName: r.tier_name, shopWeight: r.tier_weight === null ? 1 : Number(r.tier_weight), noCostAllocation: r.no_cost_allocation,
    };
  });
  const warehouses = (await sql<WhDto & Dau>`
    SELECT w.uid, w.code, w.name, b.code AS "branchCode", w.type_code AS "typeCode", COALESCE(t.name, '') AS "typeName", w.is_default AS "isDefault", w.is_active AS "isActive", w.address, w.note,
           w.created_by AS "createdBy", w.created_at AS "createdAt", w.updated_by AS "updatedBy", w.updated_at AS "updatedAt"
      FROM warehouses w JOIN branches b ON b.id = w.branch_id LEFT JOIN warehouse_types t ON t.tenant_id = w.tenant_id AND t.code = w.type_code
     WHERE w.tenant_id = ${tenantId} ORDER BY w.code`.execute(trx)).rows;
  const departments = (await sql<DeptDto & Dau>`
    SELECT d.uid, d.code, d.name, b.code AS "branchCode", NULLIF(d.parent_code, '') AS "parentCode", d.is_active AS "isActive", d.note,
           d.created_by AS "createdBy", d.created_at AS "createdAt", d.updated_by AS "updatedBy", d.updated_at AS "updatedAt"
      FROM dimensions d LEFT JOIN branches b ON b.id = d.branch_id
     WHERE d.tenant_id = ${tenantId} AND d.kind = 'department' ORDER BY d.code`.execute(trx)).rows;
  return { units, warehouses: warehouses.filter((w) => !go.has(`w:${w.code}`)), departments: departments.filter((d) => !go.has(`d:${d.code}`)) };
}

/* ------------------------------------------------------------------ đồng bộ */

/** Sau mọi lần ghi: đường dẫn + cấp của đơn vị, kho tổng mua hàng và phân cấp shop. */
export async function dongBoCoCau(trx: Db, tenantId: string): Promise<void> {
  await sql`SELECT bizcity_unit_paths(${tenantId})`.execute(trx);
  await syncBranchLevels(trx, tenantId);
}

/** BL-15 luật 4: lịch hằng ngày áp thay đổi cơ cấu đã tới ngày (một đối tượng cho cả tiến trình). */
export const LICH_AP_CO_CAU = lichApCoCau(dongBoCoCau);

/* ------------------------------------------------------------------ ghi */

const unitBase = z.object({
  name: z.string().trim().min(1, 'Nhập tên').max(255),
  parentCode: z.string().trim().max(32).nullable().optional(),
  levelLabel: z.string().trim().max(40).optional(),
  /** MST: kiểm định dạng khi tạo mới / khi đổi (dữ liệu cũ chưa chuẩn không chặn lúc sửa ô khác). */
  taxCode: z.string().trim().max(500).optional(),
  companyName: z.string().trim().max(500).optional(),
  address: z.string().trim().max(500).optional(),
  phone: z.string().trim().max(64).optional(),
  note: z.string().trim().max(500).optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
  /** Ngày áp dụng khi đổi cha / MST (YYYY-MM-DD); trống = hôm nay. */
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});
export const unitCreateSchema = unitBase.extend({
  code: z.string().trim().min(1, 'Nhập mã').max(32),
  /** Tên bộ phận mặc định (trống = theo tên đơn vị). */
  departmentName: z.string().trim().max(255).optional(),
});
export const unitUpdateSchema = unitBase.partial().extend({ isActive: z.boolean().optional(), newCode: z.string().trim().min(1).max(32).optional(), departmentCode: z.string().trim().max(64).nullable().optional() });
export const deptSchema = z.object({ name: z.string().trim().min(1).max(255), branchCode: z.string().trim().min(1, 'Chọn đơn vị').max(32), parentCode: z.string().trim().max(64).optional(), isActive: z.boolean().default(true), note: z.string().trim().max(500).default('') });

/** Mã không trùng giữa đơn vị, phân kho, bộ phận. */
async function maTrung(trx: Db, tenantId: string, code: string, bo?: { loai: 'unit' | 'wh' | 'dept'; code: string }) {
  const r = (await sql<{ loai: string; code: string; name: string }>`
    SELECT 'đơn vị' AS loai, code, name FROM branches WHERE tenant_id = ${tenantId} AND lower(code) = lower(${code}) ${bo?.loai === 'unit' ? sql`AND code <> ${bo.code}` : sql``}
    UNION ALL SELECT 'phân kho', code, name FROM warehouses WHERE tenant_id = ${tenantId} AND lower(code) = lower(${code})
    UNION ALL SELECT 'bộ phận', code, name FROM dimensions WHERE tenant_id = ${tenantId} AND kind = 'department' AND lower(code) = lower(${code}) ${bo?.loai === 'dept' ? sql`AND code <> ${bo.code}` : sql``}
    LIMIT 1`.execute(trx)).rows[0];
  if (r) throw Errors.conflict(`Mã ${code} đã dùng cho ${r.loai} ${r.name}`);
}

async function unitId(trx: Db, tenantId: string, code: string): Promise<{ id: string; unit_parent_id: string | null; unit_path: string; department_code: string | null }> {
  const r = (await sql<{ id: string; unit_parent_id: string | null; unit_path: string; department_code: string | null }>`SELECT id, unit_parent_id, unit_path, department_code FROM branches WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(trx)).rows[0];
  if (!r) throw Errors.notFound(`đơn vị ${code}`);
  return r;
}

/** Kiểm cha mới (có, không phải chính nó, không phải cấp dưới); trả id cha (null = lên gốc). Không ghi gì. */
async function kiemCha(trx: Db, tenantId: string, id: string, parentCode: string | null | undefined): Promise<string | null> {
  if (!parentCode) return null;
  const p = await unitId(trx, tenantId, parentCode);
  if (p.id === id) throw Errors.validation('Đơn vị không thuộc chính nó');
  // Không cho chọn đơn vị con cháu làm cha (vòng lặp).
  const vong = (await sql<{ c: number }>`
    WITH RECURSIVE up AS (SELECT id, unit_parent_id, 0 AS d FROM branches WHERE id = ${p.id}
      UNION ALL SELECT b.id, b.unit_parent_id, up.d + 1 FROM branches b JOIN up ON b.id = up.unit_parent_id WHERE up.d < 40)
    SELECT count(*)::int AS c FROM up WHERE id = ${id}`.execute(trx)).rows[0]!.c;
  if (vong) throw Errors.validation(`${parentCode} đang là cấp dưới của đơn vị này — không chọn làm cha được`);
  return p.id;
}

async function datCha(trx: Db, tenantId: string, id: string, parentCode: string | null | undefined): Promise<string | null> {
  const pid = await kiemCha(trx, tenantId, id, parentCode);
  await sql`UPDATE branches SET unit_parent_id = ${pid} WHERE id = ${id}`.execute(trx);
  return pid;
}

/** Người thao tác cho trigger người tạo / người sửa (0173). */
async function nguoiGhi(trx: Db, auth: AuthContext) {
  await sql`SELECT set_config('ketoan.actor_name', ${auth.actorName || auth.actor}, true)`.execute(trx);
}

async function ghiThem(trx: Db, id: string, i: { levelLabel?: string; sortOrder?: number }) {
  if (i.levelLabel !== undefined) await sql`UPDATE branches SET level_label = ${i.levelLabel} WHERE id = ${id}`.execute(trx);
  if (i.sortOrder !== undefined) await sql`UPDATE branches SET sort_order = ${i.sortOrder} WHERE id = ${id}`.execute(trx);
}

export const coCauService = {
  async createUnitIn(trx: ActionTx, auth: AuthContext, input: z.infer<typeof unitCreateSchema>) {
    return sameTx(trx, async (trx) => {
      await nguoiGhi(trx, auth);
      if (input.taxCode && !MST.test(input.taxCode)) throw Errors.validation('MST gồm 10 số hoặc 10 số-3 số');
      await maTrung(trx, auth.tenantId, input.code);
      await branchService.createIn(trx, auth, { code: input.code, name: input.name, taxCode: input.taxCode ?? '', companyName: input.companyName ?? '', address: input.address ?? '', phone: input.phone ?? '', note: input.note ?? '' });
      const u = await unitId(trx, auth.tenantId, input.code);
      await datCha(trx, auth.tenantId, u.id, input.parentCode);
      await ghiThem(trx, u.id, input);
      const bp = (await sql<{ department_code: string | null }>`SELECT department_code FROM branches WHERE id = ${u.id}`.execute(trx)).rows[0]?.department_code;
      if (bp && input.departmentName) await sql`UPDATE dimensions SET name = ${input.departmentName} WHERE tenant_id = ${auth.tenantId} AND kind = 'department' AND code = ${bp}`.execute(trx);
      await dongBoCoCau(trx, auth.tenantId);
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'co_cau.unit_create', objectType: 'branch', objectId: input.code, after: input });
      return { code: input.code };
    });
  },

  async updateUnitIn(trx: ActionTx, auth: AuthContext, code: string, input: z.infer<typeof unitUpdateSchema>) {
    return sameTx(trx, async (trx) => {
      await nguoiGhi(trx, auth);
      const before = await unitId(trx, auth.tenantId, code);
      if (input.taxCode !== undefined) {
        const cu = (await sql<{ tax_code: string }>`SELECT tax_code FROM branches WHERE id = ${before.id}`.execute(trx)).rows[0]?.tax_code ?? '';
        if (input.taxCode.trim() === cu.trim()) delete input.taxCode;
        else if (input.taxCode && !MST.test(input.taxCode)) throw Errors.validation('MST gồm 10 số hoặc 10 số-3 số');
      }
      if (input.newCode && input.newCode !== code) await maTrung(trx, auth.tenantId, input.newCode, { loai: 'unit', code });
      // BL-15: ngày hiệu lực áp cho đổi cha / MST — quá khứ từ chối, tương lai chỉ ghi phiên bản (lich-co-cau.ts, dùng chung với cửa Chi nhánh).
      const cach: CachDoi | null = input.parentCode !== undefined || input.taxCode !== undefined ? await cachDoi(trx, auth, input.validFrom) : null;
      const lich: { cha?: string; mst?: string } = {};
      if (cach && input.taxCode !== undefined && await doiMst(trx, auth, { id: before.id, code, taxCode: input.taxCode, cach }) === 'lich') { lich.mst = cach.ngay; delete input.taxCode; }
      const { parentCode, levelLabel, sortOrder, ...rest } = input;
      await branchService.updateIn(trx, auth, code, { ...rest, validFrom: input.validFrom ?? null });
      const ma = input.newCode || code;
      if (parentCode !== undefined && cach) {
        const cu = before.unit_parent_id;
        const moi = await kiemCha(trx, auth.tenantId, before.id, parentCode);
        if (String(cu ?? '') !== String(moi ?? '')) {
          const cachLam = await doiCha(trx, auth, { id: before.id, code: ma, parentId: moi, cach });
          if (cachLam === 'ngay') await datCha(trx, auth.tenantId, before.id, parentCode);
          else lich.cha = cach.ngay;
          const tu = cu ? (await sql<{ code: string }>`SELECT code FROM branches WHERE id = ${cu}`.execute(trx)).rows[0]?.code ?? null : null;
          await appendRunLog('co-cau-doi-cha', auth.tenantId, { code: ma, tu, den: parentCode || null, duongDanCu: before.unit_path, apDung: cach.ngay, lich: cachLam === 'lich', nguoi: auth.actorName || auth.actor });
        }
      }
      await ghiThem(trx, before.id, { levelLabel, sortOrder });
      await dongBoCoCau(trx, auth.tenantId);
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'co_cau.unit_update', objectType: 'branch', objectId: code, after: { ...input, lich } });
      return { code: ma, lich };
    });
  },

  async saveDeptIn(trx: ActionTx, auth: AuthContext, code: string, input: z.infer<typeof deptSchema>) {
    return sameTx(trx, async (trx) => {
      await nguoiGhi(trx, auth);
      const u = await unitId(trx, auth.tenantId, input.branchCode);
      const cu = (await sql<{ id: string }>`SELECT id FROM dimensions WHERE tenant_id = ${auth.tenantId} AND kind = 'department' AND code = ${code}`.execute(trx)).rows[0];
      if (!cu) await maTrung(trx, auth.tenantId, code);
      // Bộ phận cha: chỉ trong cùng đơn vị (trigger dimensions_dept_parent_check chặn khác đơn vị / vòng lặp). undefined = giữ nguyên.
      const cha = input.parentCode === undefined ? undefined : input.parentCode || null;
      if (cha) {
        const p = (await sql<{ branch_id: string | null }>`SELECT branch_id FROM dimensions WHERE tenant_id = ${auth.tenantId} AND kind = 'department' AND code = ${cha}`.execute(trx)).rows[0];
        if (!p) throw Errors.validation(`Bộ phận cha ${cha} không có`);
        if (String(p.branch_id ?? '') !== String(u.id)) throw Errors.validation(`Bộ phận cha ${cha} phải cùng đơn vị ${input.branchCode}`);
        if (cha === code) throw Errors.validation('Bộ phận không thể là cha của chính nó');
      }
      if (cu) await sql`UPDATE dimensions SET name = ${input.name}, branch_id = ${u.id}, is_active = ${input.isActive}, note = ${input.note}${cha === undefined ? sql`` : sql`, parent_code = ${cha}`} WHERE id = ${cu.id}`.execute(trx);
      else await sql`INSERT INTO dimensions (tenant_id, kind, code, name, branch_id, is_active, note, parent_code) VALUES (${auth.tenantId}, 'department', ${code}, ${input.name}, ${u.id}, ${input.isActive}, ${input.note}, ${cha ?? null})`.execute(trx);
      // Đơn vị chưa có bộ phận mặc định → nhận bộ phận này.
      if (!u.department_code) await sql`UPDATE branches SET department_code = ${code} WHERE id = ${u.id}`.execute(trx);
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: cu ? 'co_cau.dept_update' : 'co_cau.dept_create', objectType: 'department', objectId: code, after: input });
      return { code };
    });
  },
};

/* ------------------------------------------------------------------ xoá cả nhánh */

export interface XoaKQ { ten: string; dem: { donVi: number; kho: number; boPhan: number }; donVi: string[]; kho: string[]; boPhan: string[]; chan: string[]; daXoa: boolean; /** Đã có chứng từ: chỉ gỡ khỏi danh mục, sổ sách giữ nguyên. */ chiGo?: boolean }

async function xoaIn(trx: ActionTx, auth: AuthContext, key: string, dryRun: boolean, batChap?: { password?: string }): Promise<XoaKQ> {
  return sameTx(trx, async (trx) => {
    const tid = auth.tenantId;
    const [loai, ...rest] = key.split(':');
    const code = rest.join(':');
    let units: { id: string; code: string; name: string; unit_level: number; department_code: string | null }[] = [];
    let whs: { id: string; code: string; name: string }[] = [];
    let deps: { id: string; code: string; name: string }[] = [];
    let ten = code;
    if (loai === 'u') {
      units = (await sql<typeof units[number]>`
        WITH RECURSIVE t AS (SELECT id FROM branches WHERE tenant_id = ${tid} AND code = ${code}
          UNION ALL SELECT b.id FROM branches b JOIN t ON b.unit_parent_id = t.id)
        SELECT b.id, b.code, b.name, b.unit_level, b.department_code FROM branches b JOIN t ON t.id = b.id ORDER BY b.unit_level DESC`.execute(trx)).rows;
      if (!units.length) throw Errors.notFound(`đơn vị ${code}`);
      ten = units.find((u) => u.code === code)!.name;
      const ids = units.map((u) => u.id);
      whs = (await sql<typeof whs[number]>`SELECT id, code, name FROM warehouses WHERE tenant_id = ${tid} AND branch_id = ANY(${ids}::bigint[])`.execute(trx)).rows;
      deps = (await sql<typeof deps[number]>`SELECT id, code, name FROM dimensions WHERE tenant_id = ${tid} AND kind = 'department' AND (branch_id = ANY(${ids}::bigint[]) OR code = ANY(${units.map((u) => u.department_code).filter(Boolean) as string[]}::text[]))`.execute(trx)).rows;
    } else if (loai === 'w') {
      whs = (await sql<typeof whs[number]>`SELECT id, code, name FROM warehouses WHERE tenant_id = ${tid} AND code = ${code}`.execute(trx)).rows;
      if (!whs.length) throw Errors.notFound(`phân kho ${code}`);
      ten = whs[0]!.name;
    } else if (loai === 'd') {
      deps = (await sql<typeof deps[number]>`
        WITH RECURSIVE t AS (SELECT id, code, 0 AS d FROM dimensions WHERE tenant_id = ${tid} AND kind = 'department' AND code = ${code}
          UNION ALL SELECT x.id, x.code, t.d + 1 FROM dimensions x JOIN t ON x.tenant_id = ${tid} AND x.kind = 'department' AND x.parent_code = t.code WHERE t.d < 50)
        SELECT x.id, x.code, x.name FROM dimensions x JOIN t ON t.id = x.id ORDER BY t.d`.execute(trx)).rows;
      if (!deps.length) throw Errors.notFound(`bộ phận ${code}`);
      ten = deps.find((x) => x.code === code)!.name;
    } else throw Errors.validation('Khoá dạng u:MÃ / w:MÃ / d:MÃ');
    const chan: string[] = [];
    if (whs.length) {
      const used = (await sql<{ c: string }>`SELECT DISTINCT warehouse_code AS c FROM inventory_movements WHERE tenant_id = ${tid} AND warehouse_code = ANY(${whs.map((w) => w.code)}::text[])`.execute(trx)).rows.map((r) => r.c);
      if (used.length) chan.push(`${used.length} phân kho đã có nhập xuất: ${used.slice(0, 8).join(', ')}${used.length > 8 ? '…' : ''}`);
    }
    if (units.length) {
      // [2026-11-22 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10b (S040-23): SC-KERNEL-7 — đọc sổ qua khung nhìn bizcity_read.ledger_entries, không đọc thẳng bảng sổ
      const used = (await sql<{ c: string }>`SELECT b.code AS c FROM branches b WHERE b.id = ANY(${units.map((u) => u.id)}::bigint[])
        AND (EXISTS (SELECT 1 FROM bizcity_read.ledger_entries e WHERE e.tenant_id = b.tenant_id AND e.branch_id = b.id)
          OR EXISTS (SELECT 1 FROM business_documents d WHERE d.tenant_id = b.tenant_id AND d.branch_code = b.code))`.execute(trx)).rows.map((r) => r.c);
      if (used.length) chan.push(`${used.length} đơn vị đã có chứng từ / sổ sách: ${used.slice(0, 8).join(', ')}${used.length > 8 ? '…' : ''}`);
    }
    if (deps.length) {
      const own = new Set(units.map((u) => u.department_code).filter(Boolean) as string[]);
      const used = [...(await usedDimensionCodes(trx, tid, 'department', deps.map((d) => d.code).filter((c) => !own.has(c))))];
      if (used.length) chan.push(`${used.length} bộ phận đã dùng ở sổ sách / tài sản / định mức: ${used.slice(0, 8).join(', ')}`);
    }
    const nhan = (x: { code: string; name: string }) => `${x.code} · ${x.name}`;
    const kq: XoaKQ = { ten, dem: { donVi: units.length, kho: whs.length, boPhan: deps.length }, donVi: units.map(nhan), kho: whs.map(nhan), boPhan: deps.map(nhan), chan, daXoa: false };
    if (dryRun) return kq;
    if (chan.length && batChap) {
      await checkConfigPassword(trx, tid, batChap.password, 'xoá mục đã có dữ liệu phát sinh', 'wipePassword', ['CATALOG_WIPE_PASSWORD']);
      const muc = [
        ...units.map((x) => ({ bang: 'branches', k: `u:${x.code}`, x })), ...whs.map((x) => ({ bang: 'warehouses', k: `w:${x.code}`, x })), ...deps.map((x) => ({ bang: 'dimensions', k: `d:${x.code}`, x })),
      ];
      for (const m of muc) {
        await sql`INSERT INTO catalog_trash (tenant_id, catalog, row_key, label, payload, deleted_by)
          SELECT ${tid}, ${THUNG_RAC}, ${m.k}, ${nhan(m.x)}, to_jsonb(t), ${auth.actor} FROM ${sql.table(m.bang)} t WHERE t.id = ${m.x.id}
             AND NOT EXISTS (SELECT 1 FROM catalog_trash c WHERE c.tenant_id = ${tid} AND c.catalog = ${THUNG_RAC} AND c.row_key = ${m.k})`.execute(trx);
        await sql`UPDATE ${sql.table(m.bang)} SET is_active = false WHERE tenant_id = ${tid} AND id = ${m.x.id}`.execute(trx);
      }
      if (units.length) await dongBoCoCau(trx, tid);
      await writeAudit(trx, { tenantId: tid, actor: auth.actor, action: 'co_cau.remove_used', objectType: 'co_cau', objectId: key, before: kq });
      await appendRunLog('xoa-co-cau', tid, { key, nguoi: auth.actorName || auth.actor, dem: kq.dem, chiGo: true, chan });
      return { ...kq, daXoa: true, chiGo: true };
    }
    if (chan.length) throw Errors.conflict(`Không xoá được ${ten}: ${chan.join('; ')} — dùng "Ngừng hoạt động" thay vì xoá`);
    const chup = async (bang: string, ids: string[]) => (ids.length ? (await sql<{ r: unknown }>`SELECT to_jsonb(t) AS r FROM ${sql.table(bang)} t WHERE t.id = ANY(${ids}::bigint[])`.execute(trx)).rows.map((x) => x.r) : []);
    const anh = { branches: await chup('branches', units.map((u) => u.id)), warehouses: await chup('warehouses', whs.map((w) => w.id)), dimensions: await chup('dimensions', deps.map((d) => d.id)) };
    if (whs.length) await sql`DELETE FROM warehouses WHERE tenant_id = ${tid} AND id = ANY(${whs.map((w) => w.id)}::bigint[])`.execute(trx);
    if (units.length) {
      const ids = units.map((u) => u.id);
      await sql`UPDATE branches SET department_code = NULL WHERE id = ANY(${ids}::bigint[])`.execute(trx);
      await sql`UPDATE branches SET purchase_branch_id = NULL WHERE tenant_id = ${tid} AND purchase_branch_id = ANY(${ids}::bigint[])`.execute(trx);
    }
    if (deps.length) {
      await sql`UPDATE dimensions SET parent_code = NULL WHERE tenant_id = ${tid} AND kind = 'department' AND parent_code = ANY(${deps.map((d) => d.code)}::text[])`.execute(trx);
      await sql`DELETE FROM dimensions WHERE tenant_id = ${tid} AND id = ANY(${deps.map((d) => d.id)}::bigint[])`.execute(trx);
    }
    for (const u of units) await sql`DELETE FROM branches WHERE id = ${u.id}`.execute(trx);
    if (units.length) await dongBoCoCau(trx, tid);
    await writeAudit(trx, { tenantId: tid, actor: auth.actor, action: 'co_cau.delete', objectType: 'co_cau', objectId: key, before: kq });
    await appendRunLog('xoa-co-cau', tid, { key, nguoi: auth.actorName || auth.actor, dem: kq.dem, rows: anh });
    return { ...kq, daXoa: true };
  });
}

/* ------------------------------------------------------------------ đường */

const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);
const codeP = z.object({ code: z.string() });
const hoSoQ = z.object({ code: z.string(), ngay: ngayHieuLuc.optional() });
const anhHuongQ = z.object({ code: z.string(), parentCode: z.string().trim().max(32).optional(), taxCode: z.string().trim().max(500).optional(), validFrom: ngayHieuLuc.optional() });
const huyLichI = z.object({ code: z.string().trim().min(1).max(32), loai: z.enum(['cha', 'mst']), validFrom: ngayHieuLuc });
export const coCauActions: AnyActionDef[] = [
  defineAction({
    id: 'core.co-cau.ho-so', title: 'Hồ sơ đơn vị tại một ngày (quản lý, giá vốn, công nợ, thuế)', tags, permission: 'catalog:read', effect: 'read', idempotency: 'none',
    input: hoSoQ, output: anyOut, expose: { http: { method: 'GET', path: '/api/v1/co-cau/units/:code/ho-so' }, mcp: false, ai: 'deny' },
    handler: (ctx, input) => hoSoDonVi(ctx.data.tx as unknown as Db, ctx.legacyAuth, input.code, input.ngay),
  }),
  defineAction({
    id: 'core.co-cau.anh-huong', title: 'Xem trước ảnh hưởng khi đổi cấp / đổi MST của đơn vị', tags, permission: 'catalog:write', effect: 'read', idempotency: 'none',
    input: anhHuongQ, output: anyOut, expose: { http: { method: 'GET', path: '/api/v1/co-cau/units/:code/anh-huong' }, mcp: false, ai: 'deny' },
    handler: (ctx, input) => { const { code, parentCode, ...rest } = input; return anhHuongDoiCap(ctx.data.tx as unknown as Db, ctx.legacyAuth, code, { ...rest, ...(parentCode !== undefined ? { parentCode: parentCode || null } : {}) }); },
  }),
  defineAction({
    id: 'core.co-cau.lich', title: 'Thay đổi cơ cấu đã lên lịch (chưa tới ngày)', tags, permission: 'catalog:read', effect: 'read', idempotency: 'none',
    input: z.object({ code: z.string().optional() }), output: anyOut, expose: { http: { method: 'GET', path: '/api/v1/co-cau/lich' }, mcp: false, ai: 'deny' },
    handler: async (ctx, input) => ({ rows: await dsLich(ctx.data.tx as unknown as Db, ctx.tenant.id, input.code) }),
  }),
  defineAction({
    id: 'core.co-cau.lich-huy', title: 'Huỷ một thay đổi cơ cấu đã lên lịch', tags, permission: 'catalog:write', effect: 'write', seat: 'optional', sideEffects: ['masterdata'], idempotency: 'natural',
    input: huyLichI, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/co-cau/lich/huy' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'branch', objectId: (i) => String(i.code) },
    // Khai ghế (SC-ACT-3) thì lọc nơi: cơ cấu là danh mục cả đơn vị nên cần quyền danh mục toàn đơn vị (như core.role.base-sync).
    handler: async (ctx, input) => {
      await workspaceWhere(ctx, 'catalog:write', { branch: 'branch_id' });
      if (!ctx.legacyAuth.permissions.has('catalog:write')) throw Errors.forbidden('Huỷ lịch đổi cơ cấu là việc của cả đơn vị — cần quyền sửa danh mục toàn đơn vị');
      return sameTx(ctx.data.tx, (trx) => huyLich(trx, ctx.legacyAuth, input));
    },
  }),
  defineAction({
    id: 'core.co-cau.unit-create', title: 'Thêm đơn vị cơ cấu', tags, permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: unitCreateSchema, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/co-cau/units', status: 201 }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'branch' }, handler: (ctx, input) => coCauService.createUnitIn(ctx.data.tx, ctx.legacyAuth, input),
  }),
  defineAction({
    id: 'core.co-cau.unit-update', title: 'Sửa / đổi cha đơn vị cơ cấu', tags, permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: unitUpdateSchema.merge(codeP), output: anyOut, expose: { http: { method: 'PATCH', path: '/api/v1/co-cau/units/:code' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'branch', objectId: (i) => String(i.code) },
    handler: (ctx, input) => { const { code, ...body } = input; return coCauService.updateUnitIn(ctx.data.tx, ctx.legacyAuth, code, body); },
  }),
  defineAction({
    id: 'core.co-cau.dept-save', title: 'Thêm / sửa bộ phận của đơn vị', tags, permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: deptSchema.merge(codeP), output: anyOut, expose: { http: { method: 'PUT', path: '/api/v1/co-cau/departments/:code' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'department', objectId: (i) => String(i.code) },
    handler: (ctx, input) => { const { code, ...body } = input; return coCauService.saveDeptIn(ctx.data.tx, ctx.legacyAuth, code, body); },
  }),
  defineAction({
    id: 'core.co-cau.delete', title: 'Xoá vĩnh viễn đơn vị và mọi thứ bên trong', tags, permission: 'catalog:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
    input: z.object({ key: z.string().regex(/^[uwd]:.+$/).max(80), dryRun: z.boolean().default(true), force: z.boolean().default(false), password: z.string().max(200).optional() }), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/co-cau/delete' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'co_cau', objectId: (i) => String(i.key) }, handler: (ctx, input) => xoaIn(ctx.data.tx, ctx.legacyAuth, input.key, input.dryRun, input.force ? { password: input.password } : undefined),
  }),
  defineAction({
    id: 'core.co-cau.phat-sinh', title: 'Dữ liệu phát sinh của đơn vị, phân kho, bộ phận', tags, permission: 'documents:read', effect: 'read', idempotency: 'none',
    input: z.object({ key: khoaCoCau }), output: phatSinhOut, expose: { http: { method: 'GET', path: '/api/v1/co-cau/phat-sinh' }, mcp: false, ai: 'deny' },
    handler: (ctx, input) => phatSinhCoCau(ctx.data.tx as unknown as Db, ctx.tenant.id, input.key),
  }),
];

export async function coCauRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  r.get('/api/v1/co-cau', { preHandler: requirePermission('catalog:read'), schema: { tags, summary: 'Đơn vị, phân kho, bộ phận' }, handler: async (req) => ok(await coCau(db, authOf(req).tenantId)) });
  r.get('/api/v1/co-cau/doi-cha', {
    preHandler: requirePermission('catalog:read'), schema: { tags, summary: 'Lịch sử đổi cha của đơn vị', querystring: z.object({ code: z.string().optional() }) },
    handler: async (req) => {
      const rows = await readRunLog<{ code: string }>('co-cau-doi-cha', { tenantId: authOf(req).tenantId });
      return ok(rows.filter((x) => !req.query.code || x.data.code === req.query.code).reverse().slice(0, 300));
    },
  });
  r.get('/api/v1/org-units/tree', { preHandler: requirePermission('catalog:read'), schema: { tags, summary: 'Cây đơn vị dạng nút + chi nhánh + kho (bộ lọc báo cáo, tồn max)' }, handler: async (req) => ok(await orgTree(db, authOf(req).tenantId)) });
  r.get('/api/v1/org-units/purchase-units', { preHandler: requirePermission('catalog:read'), schema: { tags, summary: 'Đơn vị mua hàng (đơn vị nhóm + kho tổng)' }, handler: async (req) => ok(await purchaseUnits(db, authOf(req).tenantId)) });
  mountActions(app, coCauActions);
  registerJobs([LICH_AP_CO_CAU]);
}
