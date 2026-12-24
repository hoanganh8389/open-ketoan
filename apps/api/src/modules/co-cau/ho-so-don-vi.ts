// @bizcity-layer M data/masterdata
// [2026-12-24 09:09 PM kiennt] BL-15 — hồ sơ đơn vị tại một ngày: quản lý, giá vốn, công nợ, thuế; nêu khai tại chỗ hay kế thừa từ đâu (FR25) (đóng góp)
/**
 * GET /api/v1/co-cau/ho-so?code=&date=
 * Quản lý, công nợ, thuế đọc theo phiên bản tại ngày. Nhóm giá vốn chưa lưu theo ngày: từ hôm nay trở đi suy theo cây tại ngày đó
 * (`duKien` khi là ngày tới), ngày đã qua trả giá trị hiện tại và `hienTai = true` để màn hình ghi rõ.
 */
import { sql } from 'kysely';
import { Errors } from '../../core/errors.js';
import type { Db } from '../../db/client.js';
import { dsLich, homNay, type LichDoi } from './lich-co-cau.js';

export type Nguon = 'tai-cho' | 'ke-thua' | 'cong-ty' | 'khong-thuoc' | 'chua-khai';
interface Dv { code: string; name: string }
export interface HoSoDonVi {
  code: string; name: string; date: string; homNay: string;
  duong: Dv[];
  quanLy: { cha: Dv | null; tu: string | null; den: string | null };
  giaVon: { nhom: Dv | null; nguon: Nguon; tuDonVi: Dv | null; hienTai: boolean; duKien: boolean };
  congNo: { donVi: Dv | null; nguon: Nguon; tuDonVi: Dv | null; tu: string | null };
  thue: { mst: string; nguon: Nguon; tuDonVi: Dv | null; tu: string | null };
  lich: LichDoi[];
}
const dv = (code: string | null | undefined, name: string | null | undefined): Dv | null => (code ? { code, name: name ?? '' } : null);

/** Đơn vị rồi các cấp trên theo cha tại ngày (n = 0 là chính nó). */
export async function toTien(trx: Db, tenantId: string, id: string, date: string) {
  return (await sql<{ n: number; id: string; code: string; name: string; rieng: boolean }>`
    WITH RECURSIVE up AS (SELECT ${id}::bigint AS id, 0 AS n
      UNION ALL SELECT bizcity_link_at(${tenantId}::bigint, 'unit_parent', up.id, ${date}::date), up.n + 1 FROM up WHERE up.id IS NOT NULL AND up.n < 40)
    SELECT up.n, b.id::text, b.code, b.name, b.own_cost_center AS rieng FROM up JOIN branches b ON b.id = up.id AND b.tenant_id = ${tenantId} ORDER BY up.n`.execute(trx)).rows;
}

export async function hoSoDonVi(trx: Db, tenantId: string, code: string, date: string): Promise<HoSoDonVi> {
  const b = (await sql<{ id: string; code: string; name: string; nhom_id: string | null; nhom: string | null; nhom_ten: string | null }>`
    SELECT b.id::text, b.code, b.name, a.id::text AS nhom_id, a.code AS nhom, a.name AS nhom_ten FROM branches b LEFT JOIN accounting_units a ON a.id = b.accounting_unit_id
     WHERE b.tenant_id = ${tenantId} AND b.code = ${code}`.execute(trx)).rows[0];
  if (!b) throw Errors.notFound(`đơn vị ${code}`);
  const nay = await homNay(trx);
  const tren = await toTien(trx, tenantId, b.id, date);

  const ql = (await sql<{ tu: string; den: string | null }>`SELECT to_char(valid_from, 'YYYY-MM-DD') AS tu, to_char(valid_to - 1, 'YYYY-MM-DD') AS den FROM org_link_versions
    WHERE tenant_id = ${tenantId} AND scope = 'unit_parent' AND ref_id = ${b.id} AND valid_from <= ${date}::date AND (valid_to IS NULL OR ${date}::date < valid_to) ORDER BY valid_from DESC LIMIT 1`.execute(trx)).rows[0];

  // Nhóm giá vốn: điểm tính gần nhất phía trên; không có điểm nào thì giữ nhóm đang gắn (đúng cách trigger 0174 làm).
  const diem = date >= nay ? tren.find((x) => x.rieng) : undefined;
  const nhomCuaDiem = diem ? (await sql<{ code: string; name: string }>`SELECT code, name FROM accounting_units WHERE tenant_id = ${tenantId} AND branch_id = ${diem.id}`.execute(trx)).rows[0] : undefined;
  const nhom = nhomCuaDiem ? dv(nhomCuaDiem.code, nhomCuaDiem.name) : diem ? dv(diem.code, diem.name) : dv(b.nhom, b.nhom_ten);
  const goc = diem ?? (await sql<{ code: string; name: string }>`SELECT c.code, c.name FROM accounting_units a JOIN branches c ON c.id = a.branch_id WHERE a.id = ${b.nhom_id}`.execute(trx)).rows[0];
  const giaVon: HoSoDonVi['giaVon'] = {
    nhom, nguon: !nhom ? 'chua-khai' : !goc || goc.code === b.code ? 'tai-cho' : 'ke-thua', tuDonVi: goc && goc.code !== b.code ? dv(goc.code, goc.name) : null, hienTai: date < nay, duKien: date > nay,
  };

  const cn = (await sql<{ basis: string; code: string | null; name: string | null; s_code: string | null; s_name: string | null; tu: string | null }>`
    SELECT r.basis, u.code, u.name, s.code AS s_code, s.name AS s_name, to_char(v.valid_from, 'YYYY-MM-DD') AS tu
      FROM bizcity_internal_unit_at(${tenantId}::bigint, ${b.id}::bigint, ${date}::date) r LEFT JOIN branches u ON u.id = r.unit_id LEFT JOIN branches s ON s.id = r.source_id
      LEFT JOIN org_link_versions v ON v.id = r.version_id`.execute(trx)).rows[0]!;
  const congNo: HoSoDonVi['congNo'] = {
    donVi: dv(cn.code, cn.name), nguon: cn.basis === 'direct' ? 'tai-cho' : cn.basis === 'inherited' ? 'ke-thua' : cn.basis === 'unmapped' ? 'khong-thuoc' : 'chua-khai',
    tuDonVi: cn.s_code && cn.s_code !== b.code ? dv(cn.s_code, cn.s_name) : null, tu: cn.tu,
  };

  // Cùng thứ tự tra với bizcity_tax_id_at (0174): đơn vị → chuỗi kho tổng → cây đơn vị → công ty.
  const mst = (await sql<{ v: string }>`SELECT bizcity_tax_id_at(${tenantId}::bigint, ${b.id}::bigint, NULL, ${date}::date) AS v`.execute(trx)).rows[0]!.v;
  const ng = mst ? (await sql<{ code: string; name: string; tu: string }>`
    WITH RECURSIVE kho AS (SELECT ${b.id}::bigint AS id, 0 AS n
      UNION ALL SELECT bizcity_link_at(${tenantId}::bigint, 'branch_parent', kho.id, ${date}::date), kho.n + 1 FROM kho WHERE kho.id IS NOT NULL AND kho.n < 29),
    chuoi AS (SELECT id, n FROM kho UNION ALL SELECT i, 100 + o::int FROM unnest(${tren.slice(1).map((x) => x.id)}::bigint[]) WITH ORDINALITY t(i, o))
    SELECT c.code, c.name, to_char(v.valid_from, 'YYYY-MM-DD') AS tu FROM chuoi JOIN branches c ON c.id = chuoi.id
      JOIN tax_id_versions v ON v.tenant_id = ${tenantId} AND v.scope = 'branch' AND v.ref_id = c.id AND v.valid_from <= ${date}::date AND (v.valid_to IS NULL OR ${date}::date < v.valid_to)
     WHERE bizcity_is_mst(v.tax_id) ORDER BY chuoi.n LIMIT 1`.execute(trx)).rows[0] : undefined;
  const thue: HoSoDonVi['thue'] = { mst, nguon: !mst ? 'chua-khai' : !ng ? 'cong-ty' : ng.code === b.code ? 'tai-cho' : 'ke-thua', tuDonVi: ng && ng.code !== b.code ? dv(ng.code, ng.name) : null, tu: ng?.tu ?? null };

  return {
    code: b.code, name: b.name, date, homNay: nay, duong: [...tren].reverse().map((x) => ({ code: x.code, name: x.name })),
    quanLy: { cha: tren[1] ? dv(tren[1].code, tren[1].name) : null, tu: ql && ql.tu > '1900-01-01' ? ql.tu : null, den: ql?.den ?? null },
    giaVon, congNo, thue, lich: await dsLich(trx, tenantId, [b.id]),
  };
}
