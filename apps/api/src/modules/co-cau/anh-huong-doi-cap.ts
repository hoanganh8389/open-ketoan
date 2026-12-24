// @bizcity-layer M data/masterdata
// [2026-12-24 09:09 PM kiennt] BL-15 — xem trước ảnh hưởng khi đổi đơn vị cha: người, việc mở, hàng đang đi, giá vốn, công nợ, thuế (FR26) (đóng góp)
/**
 * GET /api/v1/co-cau/anh-huong?code=&parentCode=&validFrom=   (parentCode trống = lên cấp cao nhất)
 * Đổi thử trong một giao dịch rồi huỷ, đọc trước và sau bằng chính các hàm CSDL mà sổ dùng: số xem trước không thể khác lúc đổi thật.
 */
import { sql } from 'kysely';
import { Errors } from '../../core/errors.js';
import { db, toNumber, type Db } from '../../db/client.js';
import { cheDoGioiHan } from '../access/quyen-chi-nhanh.js';
import { openTasks } from '../system/queue.routes.js';
import { toTien } from './ho-so-don-vi.js';
import { apLichDenHan, apNgay, chayThu, chupDonVi, dsLich, idsTrong, lyDoMungMot, ngayHieuLuc, ngayVN, soAnh, type ThayDoi } from './lich-co-cau.js';

const TOI_DA = 200;
export interface NguoiDoi { ten: string; vaiTro: string; tai: string; hanChe: boolean }
export interface PhieuDangDi { docNo: string; ngay: string; tu: string; den: string; soLuong: number }
export interface AnhHuong {
  code: string; ngay: string; soDonVi: number; chan: string | null;
  /** Đơn vị sử dụng đã bật giới hạn theo chi nhánh chưa: chưa bật thì ai có quyền cũng thấy mọi chi nhánh. */
  gioiHan: boolean;
  matPhamVi: NguoiDoi[]; themPhamVi: NguoiDoi[];
  viecMo: { tong: number; ds: { docNo: string; action: string; branchCode: string; path: string }[] };
  hangDangDi: { soPhieu: number; soLuong: number; ds: PhieuDangDi[] };
  thayDoi: ThayDoi[];
}

interface Gan { user_id: string; ten: string; vai: string; nhan: string; scope_type: string; scope_id: string | null; tai: string | null; han_che: boolean }
/** Vai trò gán có hiệu lực tại ngày, người còn hoạt động. Vai trò chính `owner` phủ cả đơn vị sử dụng nên không đổi. */
async function ganVaiTro(trx: Db, tenantId: string, ngay: string): Promise<Gan[]> {
  return (await sql<Gan>`
    SELECT u.id::text AS user_id, COALESCE(NULLIF(u.full_name, ''), 'Người dùng ' || u.id) AS ten, COALESCE('r' || a.tenant_role_id, a.role) AS vai, COALESCE(r.label, a.role, '') AS nhan,
           a.scope_type, a.scope_id::text, b.name AS tai, COALESCE(r.kind = 'restriction', false) AS han_che
      FROM user_role_assignments a JOIN users u ON u.id = a.user_id AND u.tenant_id = a.tenant_id
      LEFT JOIN tenant_roles r ON r.id = a.tenant_role_id AND r.tenant_id = a.tenant_id LEFT JOIN branches b ON b.id = a.scope_id AND a.scope_type IN ('branch', 'org_unit')
     WHERE a.tenant_id = ${tenantId} AND a.revoked_at IS NULL AND a.valid_from <= ${ngay}::date AND (a.valid_to IS NULL OR a.valid_to >= ${ngay}::date)
       AND u.is_active AND u.role <> 'owner' AND (a.tenant_role_id IS NULL OR r.is_active)
     ORDER BY ten, a.id`.execute(trx)).rows;
}

/** Người mất / có thêm một vai trò tại nhánh: vai gán ở cấp trên cũ mà không ở cấp trên mới (và ngược lại), trừ khi còn lần gán khác phủ. */
export function doiPhamVi(gan: Gan[], truoc: ReadonlySet<string>, sau: ReadonlySet<string>, nhanh: readonly string[]) {
  const phu = (g: Gan, tren: ReadonlySet<string>) => g.scope_type === 'tenant' || (g.scope_type === 'org_unit' && !!g.scope_id && tren.has(g.scope_id))
    || (g.scope_type === 'branch' && nhanh.length === 1 && g.scope_id === nhanh[0]);
  const loc = (co: ReadonlySet<string>, khong: ReadonlySet<string>) => {
    const ra = new Map<string, NguoiDoi>();
    for (const g of gan) {
      if (g.scope_type !== 'org_unit' || !g.scope_id || !co.has(g.scope_id) || khong.has(g.scope_id)) continue;
      const k = `${g.user_id}|${g.vai}`;
      if (gan.some((x) => x.user_id === g.user_id && x.vai === g.vai && phu(x, khong)) || ra.has(k)) continue;
      ra.set(k, { ten: g.ten, vaiTro: g.nhan, tai: g.tai ?? '', hanChe: g.han_che });
    }
    return [...ra.values()];
  };
  return { mat: loc(truoc, sau), them: loc(sau, truoc) };
}

/** Hàng đã xuất chưa nhận đủ, cả hai chiều, mọi thời gian: cùng cách ghép cặp với "Hàng đi đường" của tồn max. */
async function hangDangDi(trx: Db, tenantId: string, ids: string[]): Promise<PhieuDangDi[]> {
  const rows = (await sql<{ doc_no: string | null; ngay: string; tu: string | null; den: string | null; sl: string }>`
    WITH m AS (
      SELECT m.kind, m.branch_id, m.counter_branch_id, m.sku, m.qty, m.doc_date, e.doc_no, COALESCE(NULLIF(e.payload->'extra'->>'transferGroup', ''), 'ev:' || e.id::text) AS grp
        FROM inventory_movements_cur m JOIN accounting_events e ON e.id = m.event_id WHERE m.tenant_id = ${tenantId} AND m.kind IN ('transfer_out', 'transfer_in')
    ), g AS (
      SELECT grp, sku, MIN(doc_no) FILTER (WHERE kind = 'transfer_out') AS doc_no, MIN(doc_date) FILTER (WHERE kind = 'transfer_out') AS ngay,
             MAX(branch_id) FILTER (WHERE kind = 'transfer_out') AS tu_id,
             COALESCE(MAX(branch_id) FILTER (WHERE kind = 'transfer_in'), MAX(counter_branch_id) FILTER (WHERE kind = 'transfer_out')) AS den_id,
             COALESCE(-SUM(qty) FILTER (WHERE kind = 'transfer_out'), 0) - COALESCE(SUM(qty) FILTER (WHERE kind = 'transfer_in'), 0) AS con
        FROM m GROUP BY grp, sku
    )
    SELECT MIN(g.doc_no) AS doc_no, to_char(MIN(g.ngay), 'YYYY-MM-DD') AS ngay, MAX(a.code) AS tu, MAX(b.code) AS den, SUM(g.con)::text AS sl
      FROM g LEFT JOIN branches a ON a.id = g.tu_id LEFT JOIN branches b ON b.id = g.den_id
     WHERE g.con > 0 AND (g.tu_id = ANY(${ids}::bigint[]) OR g.den_id = ANY(${ids}::bigint[])) GROUP BY g.grp ORDER BY 2, 1`.execute(trx)).rows;
  return rows.map((r) => ({ docNo: r.doc_no ?? '', ngay: r.ngay, tu: r.tu ?? '', den: r.den ?? '', soLuong: toNumber(r.sl) }));
}

export async function anhHuongDoiCap(tenantId: string, q: { code: string; parentCode?: string | null; validFrom?: string | null }): Promise<AnhHuong> {
  const { codes, ...kq } = await db.transaction().execute((trx) => chayThu(trx, async () => {
    const { ngay } = await ngayHieuLuc(trx, q.validFrom);
    await apLichDenHan(trx, tenantId);
    const tim = async (code: string) => {
      const r = (await sql<{ id: string; cha: string | null }>`SELECT id::text, unit_parent_id::text AS cha FROM branches WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(trx)).rows[0];
      if (!r) throw Errors.notFound(`đơn vị ${code}`);
      return r;
    };
    const u = await tim(q.code);
    const cha = q.parentCode ? (await tim(q.parentCode)).id : null;
    const ids = await idsTrong(trx, tenantId, u.id);
    if (cha && ids.includes(cha)) throw Errors.validation(`${q.parentCode} là chính đơn vị này hoặc đang là cấp dưới của nó — không chọn làm cha được`);
    const lich = (await dsLich(trx, tenantId, [u.id])).find((x) => x.quanHe === 'cha');
    const truoc = await chupDonVi(trx, tenantId, ids, ngay);
    const trenCu = new Set((await toTien(trx, tenantId, u.id, ngay)).slice(1).map((x) => x.id));
    // Đang có lịch thì không đổi thử được (phiên bản chồng nhau): chỉ báo phải huỷ lịch.
    if (!lich) await apNgay(trx, tenantId, u.id, 'cha', cha, ngay);
    const sau = await chupDonVi(trx, tenantId, ids, ngay);
    const trenMoi = new Set((await toTien(trx, tenantId, u.id, ngay)).slice(1).map((x) => x.id));
    const thayDoi = soAnh(truoc, sau);
    const pv = doiPhamVi(await ganVaiTro(trx, tenantId, ngay), trenCu, trenMoi, ids);
    const ck = await hangDangDi(trx, tenantId, ids);
    return {
      code: q.code, ngay, soDonVi: ids.length, chan: lich ? `Đã có lịch đổi đơn vị cha từ ${ngayVN(lich.ngay)}: huỷ lịch đó trước khi đổi tiếp` : lyDoMungMot(thayDoi, ngay),
      matPhamVi: pv.mat, themPhamVi: pv.them, thayDoi, codes: truoc.map((x) => x.code),
      hangDangDi: { soPhieu: ck.length, soLuong: ck.reduce((s, x) => s + x.soLuong, 0), ds: ck.slice(0, TOI_DA) },
    };
  }));
  const viec = await openTasks(tenantId, codes);
  return {
    ...kq, gioiHan: (await cheDoGioiHan(tenantId)) !== 'off',
    viecMo: { tong: viec.length, ds: viec.slice(0, TOI_DA).map(({ docNo, action, branchCode, path }) => ({ docNo, action, branchCode, path })) },
  };
}
