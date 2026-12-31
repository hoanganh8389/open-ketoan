// @bizcity-layer D modules/ban-hang
// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — nguồn số bán hàng cho biểu đồ: tổng kỳ, theo ngày / giờ, theo chiều (cửa hàng, nhãn,
//   nhóm hàng, vùng), tồn kho theo chiều. Mỗi khối gọi các hàm này, không tự viết SQL riêng (đóng góp)
import { sql, type RawBuilder } from 'kysely';
import { db } from '../../../db/client.js';
import { dieuKien, GIA_VON, LOAI_DIEU_CHINH, so, trongKy, TU_DONG_BAN, type PhamVi } from './khung.js';

// [2026-12-16 Nguyễn Văn Thủy] BIEU-DO — công thức sửa đổi (kế toán gửi 16/12): khách có số điện thoại, khách mua > 2 đơn, số SP bán ra (UPT) (đóng góp)
export type TongBan = { doanhThu: number; soSp: number; giaVon: number; soDon: number; soKhach: number; khachQuayLai: number; tienTra: number; tienBan: number; khachSdt: number; quayLaiSdt: number; spBan: number };

// [2026-12-31 05:45 AM Nguyễn Văn Thủy] VFER-V8 — BH29 kỳ dài chậm (> 4 phút / khối tháng 7) dưới vai CSDL của ứng dụng: chính sách dòng theo đơn vị buộc điều kiện
//   sku lấy từ JSON (không 'leakproof') đứng sau bộ lọc dòng → câu con giá vốn quét cả inventory_costs / inventory_movements cho từng dòng bán. Rút dòng bán ra trước
//   (CTE vật hoá) rồi mới tính giá vốn trên cột thường → dùng được chỉ mục: tháng 7 (236 nghìn dòng) > 120 s → ~19 s, số không đổi (đóng góp)
/** Tổng của kỳ [tu, den]: doanh thu thuần (sau CK, trước thuế, trừ trả lại), số SP, giá vốn, số đơn bán, khách. */
export async function tongBan(pv: PhamVi, tu: string, den: string): Promise<TongBan> {
  const r = (await sql<Record<string, string> & { ma: string }>`
    WITH x0 AS MATERIALIZED (SELECT l.*, d.partner_id AS kh, NULLIF(btrim(COALESCE((SELECT p.phone FROM partners p WHERE p.id = d.partner_id), '')), '') AS sdt ${TU_DONG_BAN}
                WHERE ${dieuKien(pv)} AND ${trongKy(tu, den)} AND ${LOAI_DIEU_CHINH}),
         x AS (SELECT l.*, ${GIA_VON} AS gv FROM x0 l)
    SELECT COALESCE(SUM(amount_before_tax * sign), 0) AS dt, COALESCE(SUM(qty * sign), 0) AS sp, COALESCE(SUM(gv * sign), 0) AS gv,
           COUNT(DISTINCT event_id) FILTER (WHERE sign = 1) AS don,
           COUNT(DISTINCT kh) FILTER (WHERE sign = 1) AS khach,
           (SELECT COUNT(*) FROM (SELECT kh FROM x WHERE sign = 1 AND kh IS NOT NULL GROUP BY kh HAVING COUNT(DISTINCT event_id) > 1) q) AS quay_lai,
           COALESCE(SUM(amount_before_tax) FILTER (WHERE sign = -1), 0) AS tra,
           COALESCE(SUM(amount_before_tax) FILTER (WHERE sign = 1), 0) AS ban,
           COUNT(DISTINCT sdt) FILTER (WHERE sign = 1) AS khach_sdt,
           (SELECT COUNT(*) FROM (SELECT sdt FROM x WHERE sign = 1 AND sdt IS NOT NULL GROUP BY sdt HAVING COUNT(DISTINCT event_id) > 2) q2) AS quay_lai_sdt,
           COALESCE(SUM(qty) FILTER (WHERE sign = 1 AND NOT is_gift), 0) AS sp_ban
      FROM x`.execute(db)).rows[0] ?? ({} as Record<string, string>);
  return { doanhThu: so(r.dt), soSp: so(r.sp), giaVon: so(r.gv), soDon: so(r.don), soKhach: so(r.khach), khachQuayLai: so(r.quay_lai), tienTra: so(r.tra), tienBan: so(r.ban), khachSdt: so(r.khach_sdt), quayLaiSdt: so(r.quay_lai_sdt), spBan: so(r.sp_ban) };
}

/** Số SP và doanh thu theo từng ngày (hoặc từng giờ ghi sổ khi `theoGio`). */
export async function theoMoc(pv: PhamVi, tu: string, den: string, theoGio = false): Promise<{ moc: string; soSp: number; doanhThu: number }[]> {
  const moc = theoGio ? sql`to_char(COALESCE(d.posted_at, d.received_at), 'HH24')` : sql`to_char(l.doc_date, 'YYYY-MM-DD')`;
  const rows = (await sql<{ moc: string; sp: string; dt: string }>`
    SELECT ${moc} AS moc, SUM(l.qty * l.sign) AS sp, SUM(l.amount_before_tax * l.sign) AS dt ${TU_DONG_BAN}
     WHERE ${dieuKien(pv)} AND ${trongKy(tu, den)} AND ${LOAI_DIEU_CHINH} GROUP BY 1 ORDER BY 1`.execute(db)).rows;
  return rows.map((r) => ({ moc: r.moc, soSp: so(r.sp), doanhThu: so(r.dt) }));
}

// ── Chiều xem ────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Chieu = 'cua-hang' | 'nhan' | 'nhom' | 'vung';

/** Nhóm hàng cấp 1 (gốc cây DM11) của mỗi nhóm. */
const CTE_NHOM_GOC = (tenantId: string) => sql`nhom_goc(code, goc) AS (
    SELECT code, code FROM item_classes WHERE tenant_id = ${tenantId} AND kind = 'group' AND COALESCE(parent_code, '') = ''
    UNION ALL SELECT c.code, g.goc FROM item_classes c JOIN nhom_goc g ON c.parent_code = g.code WHERE c.tenant_id = ${tenantId} AND c.kind = 'group')`;

/** Khoá gom theo chiều; `capVung` = vị trí cấp trong đường dẫn cơ cấu (1 = công ty, 2 = miền…). `b` = bí danh branches. */
function khoa(chieu: Chieu, capVung: number, b = 'br'): RawBuilder<unknown> {
  if (chieu === 'cua-hang') return sql`${sql.ref(`${b}.code`)}`;
  if (chieu === 'nhan') return sql`COALESCE(pr.brand_code, '')`;
  if (chieu === 'nhom') return sql`COALESCE(ng.goc, '')`;
  return sql`CASE WHEN array_length(string_to_array(COALESCE(${sql.ref(`${b}.unit_path`)}, ${sql.ref(`${b}.code`)}), '/'), 1) >= ${capVung + 1}
                 THEN split_part(${sql.ref(`${b}.unit_path`)}, '/', ${capVung}) ELSE '' END`;
}
const noiNhom = (chieu: Chieu) => (chieu === 'nhom' ? sql`LEFT JOIN nhom_goc ng ON ng.code = pr.group_code` : sql``);
const withNhom = (chieu: Chieu, tenantId: string) => (chieu === 'nhom' ? sql`WITH RECURSIVE ${CTE_NHOM_GOC(tenantId)}` : sql``);

export type DongChieu = { ma: string; doanhThu: number; soSp: number; giaVon: number; soMa: number; soDonVi: number };

/** Doanh thu / SP / giá vốn theo chiều trong kỳ. */
export async function banTheoChieu(pv: PhamVi, chieu: Chieu, tu: string, den: string, capVung = 2): Promise<Map<string, DongChieu>> {
  const rows = (await sql<Record<string, string> & { ma: string }>`
    ${chieu === 'nhom' ? sql`WITH RECURSIVE ${CTE_NHOM_GOC(pv.tenantId)},` : sql`WITH`} x0 AS MATERIALIZED (
      SELECT l.*, ${khoa(chieu, capVung)} AS ma_chieu, pr.sku AS pr_sku ${TU_DONG_BAN} ${noiNhom(chieu)}
       WHERE ${dieuKien(pv)} AND ${trongKy(tu, den)} AND ${LOAI_DIEU_CHINH})
    SELECT l.ma_chieu AS ma, SUM(l.amount_before_tax * l.sign) AS dt, SUM(l.qty * l.sign) AS sp, SUM(${GIA_VON} * l.sign) AS gv,
           COUNT(DISTINCT l.pr_sku) AS so_ma, COUNT(DISTINCT l.branch_id) AS so_dv
      FROM x0 l
     GROUP BY 1`.execute(db)).rows;
  return new Map(rows.map((r) => [r.ma, { ma: r.ma, doanhThu: so(r.dt), soSp: so(r.sp), giaVon: so(r.gv), soMa: so(r.so_ma), soDonVi: so(r.so_dv) }]));
}

export type TonChieu = { ma: string; giaTri: number; soMa: number };

/**
 * Giá trị tồn cuối ngày `den` theo chiều: số lượng tồn (cộng dồn sổ kho) × đơn giá vốn tháng gần nhất; mặt hàng chưa tính giá vốn
 * lấy giá nhập gần nhất. Chiều `null` = một dòng tổng (ma '').
 */
export async function tonTheoChieu(pv: PhamVi, chieu: Chieu | null, den: string, capVung = 2): Promise<Map<string, TonChieu>> {
  const k = chieu ? khoa(chieu, capVung, 'bm') : sql`''`;
  const rows = (await sql<Record<string, string> & { ma: string }>`
    ${chieu ? withNhom(chieu, pv.tenantId) : sql``}${chieu === 'nhom' ? sql`, ` : sql`WITH `}
    t AS (
      SELECT ${k} AS ma, m.sku, SUM(m.qty) AS q
        FROM inventory_movements m
        JOIN branches bm ON bm.id = m.branch_id
        LEFT JOIN products pr ON pr.tenant_id = m.tenant_id AND pr.sku = m.sku
        ${chieu ? noiNhom(chieu) : sql``}
       WHERE ${dieuKien(pv, 'm')} AND m.doc_date <= ${den}::date
       GROUP BY 1, 2 HAVING SUM(m.qty) > 0)
    SELECT t.ma, SUM(t.q * COALESCE(
             (SELECT c0.unit_cost FROM inventory_costs c0 WHERE c0.tenant_id = ${pv.tenantId} AND c0.sku = t.sku AND c0.unit_cost > 0 ORDER BY c0.year DESC, c0.month DESC LIMIT 1),
             (SELECT m1.amount / NULLIF(m1.qty, 0) FROM inventory_movements m1 WHERE m1.tenant_id = ${pv.tenantId} AND m1.sku = t.sku AND m1.kind = 'purchase' AND m1.qty > 0 ORDER BY m1.doc_date DESC, m1.id DESC LIMIT 1),
             0)) AS gt, COUNT(*) AS so_ma
      FROM t GROUP BY 1`.execute(db)).rows;
  return new Map(rows.map((r) => [r.ma, { ma: r.ma, giaTri: so(r.gt), soMa: so(r.so_ma) }]));
}

/** Tên hiển thị cho mã theo chiều (đơn vị cơ cấu / nhãn / nhóm hàng). */
export async function tenTheoChieu(tenantId: string, chieu: Chieu, ma: string[]): Promise<Map<string, { ten: string; phu: string }>> {
  const m = new Map<string, { ten: string; phu: string }>();
  if (!ma.length) return m;
  if (chieu === 'cua-hang' || chieu === 'vung') {
    const rows = (await sql<{ code: string; name: string; unit_path: string | null }>`
      SELECT code, name, unit_path FROM branches WHERE tenant_id = ${tenantId} AND code = ANY(${ma}::text[])`.execute(db)).rows;
    // Dòng phụ của cửa hàng: tên hai cấp trên gần nhất (vd "Tỉnh · Chi nhánh"), như "Q.5 · TP.HCM" của mẫu.
    const tren = new Set<string>();
    for (const r of rows) for (const c of (r.unit_path ?? '').split('/').slice(-3, -1)) tren.add(c);
    const ten = new Map((await sql<{ code: string; name: string }>`SELECT code, name FROM branches WHERE tenant_id = ${tenantId} AND code = ANY(${[...tren]}::text[])`.execute(db)).rows.map((r) => [r.code, r.name]));
    for (const r of rows) m.set(r.code, { ten: r.name, phu: (r.unit_path ?? '').split('/').slice(-3, -1).reverse().map((c) => ten.get(c) ?? c).join(' · ') });
    return m;
  }
  const rows = (await sql<{ code: string; name: string }>`
    SELECT code, name FROM item_classes WHERE tenant_id = ${tenantId} AND kind = ${chieu === 'nhan' ? 'brand' : 'group'} AND code = ANY(${ma}::text[])`.execute(db)).rows;
  for (const r of rows) m.set(r.code, { ten: r.name, phu: '' });
  return m;
}

/** Số mã hàng đang khai trong danh mục theo nhãn (cột "SKU" dưới tên nhãn). */
export async function soMaTheoNhan(tenantId: string, nhan: string[]): Promise<Map<string, number>> {
  if (!nhan.length) return new Map();
  const rows = (await sql<{ brand_code: string; n: string }>`
    SELECT brand_code, COUNT(*) AS n FROM products WHERE tenant_id = ${tenantId} AND brand_code = ANY(${nhan}::text[]) GROUP BY 1`.execute(db)).rows;
  return new Map(rows.map((r) => [r.brand_code, so(r.n)]));
}
