// @bizcity-layer M data/masterdata
// [2026-12-27 11:25 AM Johnny Chu - Chu Hoàng Anh] BL-15 — hồ sơ đơn vị tại một ngày: bốn quan hệ quản lý, giá vốn, công nợ, thuế; khai tại đơn vị hay kế thừa từ đâu, từ ngày nào (FR25, UAT25)
/**
 *   GET /api/v1/co-cau/units/:code/ho-so?ngay=YYYY-MM-DD     (trống = hôm nay, giờ VN)
 *
 * Đọc phiên bản theo ngày có sẵn (0121, 0174, 0260): cấp quản lý `bizcity_link_at` (unit_parent), thuế `tax_id_versions`, công nợ
 * `bizcity_internal_unit_at`. Nhóm giá vốn chưa lưu theo ngày (bl-15-thiet-ke.md §4): trả giá trị hiện tại và nói rõ như vậy.
 * Không trả giá vốn. Người bị giới hạn chi nhánh chỉ xem được đơn vị có chi nhánh trong phạm vi của mình.
 */
import { sql } from 'kysely';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import type { Db } from '../../db/client.js';
import { homNayVn, ngayHieuLuc } from './lich-co-cau.js';

export interface QuanHe {
  /** Mã / tên đơn vị đang áp (null = không có). */
  ma: string | null; ten: string | null;
  /** khai-tai-don-vi | ke-thua | chua-khai | khai-khong-thuoc | goc | hien-tai */
  canCu: string;
  /** Kế thừa từ đơn vị nào (khi canCu = ke-thua). */
  tu: string | null;
  /** Phiên bản đang áp có hiệu lực từ ngày (null = không có phiên bản theo ngày). */
  tuNgay: string | null;
  ghiChu?: string;
}
export interface HoSoDonVi { code: string; name: string; ngay: string; quanLy: QuanHe; giaVon: QuanHe; congNo: QuanHe; thue: QuanHe & { mst: string } }

/** Người giới hạn chi nhánh: đơn vị (hoặc một đơn vị trong cây con của nó) phải nằm trong phạm vi. */
export async function kiemPhamViXem(trx: Db, auth: AuthContext, code: string): Promise<void> {
  const scope = (auth as { branchScope?: readonly string[] | null }).branchScope;
  if (!scope) return;
  const co = (await sql<{ c: number }>`
    SELECT count(*)::int AS c FROM branches n JOIN branches b ON b.tenant_id = n.tenant_id AND (b.id = n.id OR left(b.unit_path, length(n.unit_path) + 1) = n.unit_path || '/')
     WHERE n.tenant_id = ${auth.tenantId} AND n.code = ${code} AND b.code = ANY(${[...scope]}::text[])`.execute(trx)).rows[0]!.c;
  if (!co) throw Errors.forbidden(`Đơn vị ${code} ngoài phạm vi chi nhánh của bạn`);
}

export async function hoSoDonVi(trx: Db, auth: AuthContext, code: string, ngayIn?: string): Promise<HoSoDonVi> {
  const tid = auth.tenantId;
  const ngay = ngayIn || await homNayVn(trx);
  if (!ngayHieuLuc.safeParse(ngay).success) throw Errors.validation(`Ngày ${ngay} không hợp lệ`);
  await kiemPhamViXem(trx, auth, code);
  const u = (await sql<{ id: string; name: string; unit_parent_id: string | null; own_cost_center: boolean; accounting_unit_id: string | null }>`
    SELECT id::text, name, unit_parent_id::text, own_cost_center, accounting_unit_id::text FROM branches WHERE tenant_id = ${tid} AND code = ${code}`.execute(trx)).rows[0];
  if (!u) throw Errors.notFound(`đơn vị ${code}`);

  // Quản lý: cha theo phiên bản tại ngày (đơn vị chưa từng có phiên bản thì cha hiện tại).
  const ql = (await sql<{ ma: string | null; ten: string | null; tu_ngay: string | null; co_ban: boolean }>`
    SELECT p.code AS ma, p.name AS ten, to_char(v.valid_from, 'YYYY-MM-DD') AS tu_ngay, v.id IS NOT NULL AS co_ban
      FROM (SELECT 1) x
      LEFT JOIN LATERAL (SELECT o.id, o.parent_id, o.valid_from FROM org_link_versions o WHERE o.tenant_id = ${tid} AND o.scope = 'unit_parent' AND o.ref_id = ${u.id}
                          AND o.valid_from <= ${ngay}::date AND (o.valid_to IS NULL OR ${ngay}::date < o.valid_to) ORDER BY o.valid_from DESC LIMIT 1) v ON true
      LEFT JOIN branches p ON p.id = CASE WHEN v.id IS NOT NULL THEN v.parent_id ELSE ${u.unit_parent_id}::bigint END`.execute(trx)).rows[0]!;
  const quanLy: QuanHe = { ma: ql.ma, ten: ql.ten, canCu: ql.ma ? 'khai-tai-don-vi' : 'goc', tu: null, tuNgay: ql.tu_ngay };

  // Giá vốn: điểm tính giá vốn gần nhất (chính nó hoặc cấp trên có cờ) — giá trị HIỆN TẠI, chưa lưu theo ngày.
  const gv = (await sql<{ ma: string | null; ten: string | null; nut: string | null }>`
    SELECT a.code AS ma, a.name AS ten, c.code AS nut FROM (SELECT 1) x
      LEFT JOIN accounting_units a ON a.id = ${u.accounting_unit_id}::bigint
      LEFT JOIN branches c ON c.id = bizcity_cost_center_of(${u.id}::bigint)`.execute(trx)).rows[0]!;
  const giaVon: QuanHe = {
    ma: gv.ma, ten: gv.ten, canCu: u.own_cost_center ? 'khai-tai-don-vi' : gv.nut ? 'ke-thua' : 'chua-khai', tu: u.own_cost_center ? null : gv.nut, tuNgay: null,
    ghiChu: 'Nhóm giá vốn chưa lưu theo ngày: đây là giá trị hiện tại.',
  };

  // Công nợ nội bộ: 0260.
  const cn = (await sql<{ ma: string | null; ten: string | null; basis: string; nguon: string | null; tu_ngay: string | null }>`
    SELECT ub.code AS ma, ub.name AS ten, r.basis, sb.code AS nguon, to_char(v.valid_from, 'YYYY-MM-DD') AS tu_ngay
      FROM bizcity_internal_unit_at(${tid}::bigint, ${u.id}::bigint, ${ngay}::date) r
      LEFT JOIN branches ub ON ub.id = r.unit_id LEFT JOIN branches sb ON sb.id = r.source_id LEFT JOIN org_link_versions v ON v.id = r.version_id`.execute(trx)).rows[0];
  const canCuCn: Record<string, string> = { direct: 'khai-tai-don-vi', inherited: 'ke-thua', unmapped: 'khai-khong-thuoc', none: 'chua-khai', cycle: 'chua-khai', not_found: 'chua-khai' };
  const congNo: QuanHe = { ma: cn?.ma ?? null, ten: cn?.ten ?? null, canCu: canCuCn[cn?.basis ?? 'none'] ?? 'chua-khai', tu: cn?.basis === 'inherited' ? cn.nguon : null, tuNgay: cn?.tu_ngay ?? null };

  // Thuế: MST của chính đơn vị tại ngày, không có thì đơn vị gần nhất lên theo cha tại ngày, không có nữa thì của công ty.
  const th = (await sql<{ mst: string | null; nguon: string | null; nguon_ten: string | null; d: number | null; tu_ngay: string | null }>`
    WITH RECURSIVE up AS (
      SELECT ${u.id}::bigint AS id, 0 AS d
      UNION ALL SELECT bizcity_link_at(${tid}::bigint, 'unit_parent', up.id, ${ngay}::date), up.d + 1 FROM up
       WHERE up.d < 40 AND bizcity_link_at(${tid}::bigint, 'unit_parent', up.id, ${ngay}::date) IS NOT NULL)
    SELECT btrim(bizcity_tax_ver_at(${tid}::bigint, 'branch', up.id, ${ngay}::date)) AS mst, b.code AS nguon, b.name AS nguon_ten, up.d,
           (SELECT to_char(t.valid_from, 'YYYY-MM-DD') FROM tax_id_versions t WHERE t.tenant_id = ${tid} AND t.scope = 'branch' AND t.ref_id = up.id
              AND t.valid_from <= ${ngay}::date AND (t.valid_to IS NULL OR ${ngay}::date < t.valid_to) ORDER BY t.valid_from DESC LIMIT 1) AS tu_ngay
      FROM up JOIN branches b ON b.id = up.id
     WHERE bizcity_is_mst(bizcity_tax_ver_at(${tid}::bigint, 'branch', up.id, ${ngay}::date)) ORDER BY up.d LIMIT 1`.execute(trx)).rows[0];
  let thue: HoSoDonVi['thue'];
  if (th) thue = { mst: th.mst ?? '', ma: th.nguon, ten: th.nguon_ten, canCu: th.d === 0 ? 'khai-tai-don-vi' : 'ke-thua', tu: th.d === 0 ? null : th.nguon, tuNgay: th.tu_ngay };
  else {
    const cty = (await sql<{ mst: string | null }>`SELECT CASE WHEN bizcity_is_mst(tax_code) THEN btrim(tax_code) END AS mst FROM tenants WHERE id = ${tid}`.execute(trx)).rows[0]?.mst ?? '';
    thue = { mst: cty, ma: null, ten: null, canCu: cty ? 'ke-thua' : 'chua-khai', tu: cty ? 'công ty' : null, tuNgay: null };
  }
  return { code, name: u.name, ngay, quanLy, giaVon, congNo, thue };
}
