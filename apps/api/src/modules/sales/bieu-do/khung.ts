// @bizcity-layer D modules/ban-hang
// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — khung chung cho báo cáo biểu đồ (BH29 …): kỳ xem, phạm vi lọc theo cây cơ cấu / nhãn / nhóm hàng,
//   kiểu "khối" (mỗi thẻ trên màn là một khối, tính riêng, gọi riêng được). Tách hẳn khỏi báo cáo bảng: sai chỉ sửa ở đây (đóng góp)
/**
 * Một màn biểu đồ = nhiều KHỐI. Mỗi khối là một hàm `(nc) => dữ liệu thẻ`, đăng ký trong bảng khối của màn (vd ban-hang/index.ts).
 * Route chạy song song các khối được hỏi (?khoi=a,b — bỏ trống = tất cả), nên đổi nút trên một thẻ chỉ gọi lại thẻ đó.
 * Khối nào chưa có dữ liệu thật (thương mại điện tử, kế hoạch, giao hàng…) trả số tạm từ du-lieu-mau.ts và đánh dấu `mau: true`.
 */
import { sql, type RawBuilder } from 'kysely';
import { db, toNumber } from '../../../db/client.js';
import { Errors } from '../../../core/errors.js';
import type { AuthContext } from '../../../core/auth.js';
import { maHienHanh } from '../sales-report.repository.js';

export const KY_MA = ['hom-nay', '7-ngay', '28-ngay', 'quy', 'nam', 'khoang'] as const;
export type KyMa = (typeof KY_MA)[number];

export type Ky = {
  ma: KyMa; nhan: string;
  tu: string; den: string; soNgay: number;
  /** Kỳ liền trước, cùng số ngày. */
  truocTu: string; truocDen: string;
  /** Cùng kỳ năm trước. */
  namTruocTu: string; namTruocDen: string;
};

const NHAN_KY: Record<KyMa, string> = { 'hom-nay': 'Hôm nay', '7-ngay': '7 ngày', '28-ngay': '28 ngày', quy: 'Quý này', nam: 'Năm nay', khoang: 'Khoảng ngày' };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const ngay = (s: string) => new Date(`${s}T00:00:00Z`);
const cong = (s: string, n: number) => { const d = ngay(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const truNam = (s: string) => { const d = ngay(s); d.setUTCFullYear(d.getUTCFullYear() - 1); return iso(d); };
export const soNgayGiua = (tu: string, den: string) => Math.round((ngay(den).getTime() - ngay(tu).getTime()) / 86_400_000) + 1;

// [2026-12-15 11:40 AM Nguyễn Văn Thủy] BIEU-DO — kỳ 'khoang': người xem chọn từ ngày – đến ngày (bộ lọc khoảng thời gian BH29)
/** Kỳ xem tính lùi từ ngày `den` (mặc định hôm nay): hôm nay · 7 / 28 ngày gần nhất · từ đầu quý · từ đầu năm; `khoang` = từ ngày `tuNgay` đến `den` (người xem chọn). */
export function tinhKy(ma: KyMa, den: string, tuNgay?: string): Ky {
  const d = ngay(den);
  let tu = ma === 'khoang' && tuNgay ? tuNgay : den;
  if (ma === '7-ngay') tu = cong(den, -6);
  else if (ma === '28-ngay') tu = cong(den, -27);
  else if (ma === 'quy') tu = iso(new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1)));
  else if (ma === 'nam') tu = iso(new Date(Date.UTC(d.getUTCFullYear(), 0, 1)));
  const soNgay = soNgayGiua(tu, den);
  return { ma, nhan: NHAN_KY[ma], tu, den, soNgay, truocTu: cong(tu, -soNgay), truocDen: cong(tu, -1), namTruocTu: truNam(tu), namTruocDen: truNam(den) };
}

/** Phạm vi đã tra: chi nhánh / cửa hàng (id, gồm mọi đơn vị con) và điều kiện mặt hàng. */
export type PhamVi = {
  tenantId: string;
  /** null = toàn hệ thống. */
  branchIds: string[] | null;
  donVi: { code: string; name: string; path: string; levelLabel: string } | null;
  nhan: { code: string; name: string } | null;
  nhom: { code: string; name: string } | null;
  /** Nhiều nhóm hàng (ô nhóm hàng dạng cây) — có thì thay nhom.code khi lọc. */
  nhomDs?: string[];
};

export type HoiBieuDo = { donVi?: string; chiNhanh?: string; nhan?: string; nhom?: string };

/** Tra mã đơn vị (một nút bất kỳ của cây cơ cấu) → id mọi đơn vị thuộc nhánh đó; mã nhãn / nhóm hàng → tên để hiện. */
export async function traPhamVi(auth: AuthContext, q: HoiBieuDo): Promise<PhamVi> {
  const pv: PhamVi = { tenantId: auth.tenantId, branchIds: null, donVi: null, nhan: null, nhom: null };
  if (q.donVi) {
    const n = (await sql<{ code: string; name: string; unit_path: string | null; level_label: string | null }>`
      SELECT code, name, unit_path, level_label FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${q.donVi}`.execute(db)).rows[0];
    if (!n) throw Errors.validation(`Đơn vị ${q.donVi} không có trong cơ cấu tổ chức`);
    const path = n.unit_path || n.code;
    pv.donVi = { code: n.code, name: n.name, path, levelLabel: n.level_label ?? '' };
    pv.branchIds = (await sql<{ id: string }>`
      SELECT id FROM branches WHERE tenant_id = ${auth.tenantId}
         AND (code = ${n.code} OR unit_path = ${path} OR unit_path LIKE ${`${path}/%`})`.execute(db)).rows.map((r) => r.id);
  }
  // [2026-12-16 07:00 PM Nguyễn Văn Thủy] BIEU-DO — lọc nhiều chi nhánh theo ô chi nhánh dạng cây chung (mã cách dấu phẩy; '-' = không chi nhánh nào) (đóng góp)
  if (q.chiNhanh && !q.donVi) {
    const ma = q.chiNhanh === '-' ? [] : q.chiNhanh.split(',').map((s) => s.trim()).filter(Boolean);
    pv.branchIds = ma.length ? (await sql<{ id: string }>`SELECT id FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ANY(${ma})`.execute(db)).rows.map((r) => r.id) : [];
  }
  const lop = async (kind: 'brand' | 'group', code?: string) => {
    if (!code) return null;
    const r = (await sql<{ code: string; name: string }>`SELECT code, name FROM item_classes WHERE tenant_id = ${auth.tenantId} AND kind = ${kind} AND code = ${code}`.execute(db)).rows[0];
    if (!r) throw Errors.validation(`${kind === 'brand' ? 'Nhãn hàng' : 'Nhóm hàng'} ${code} không có trong danh mục`);
    return r;
  };
  pv.nhan = await lop('brand', q.nhan);
  // [2026-12-16 09:20 PM Nguyễn Văn Thủy] NHOM — ô nhóm hàng dạng cây chung chọn nhiều nhóm (đóng góp)
  const dsNhom = q.nhom ? q.nhom.split(',').filter(Boolean) : [];
  if (dsNhom.length > 1) { pv.nhom = { code: dsNhom[0]!, name: `${dsNhom.length} nhóm hàng` }; pv.nhomDs = dsNhom; } else pv.nhom = await lop('group', q.nhom);
  return pv;
}

/** Mã hàng hiện hành của dòng (mã đổi tên vẫn về đúng mặt hàng). */
// [2026-12-26 02:10 AM Nguyễn Văn Thủy] T07-NAP — dùng câu con mã hiện hành chung (nhanh hơn gọi hàm mỗi dòng) (đóng góp)
export const MA_HANG = (a = 'l') => maHienHanh(a);

/** Nhóm hàng con cháu của nhóm đã chọn (đệ quy). */
const nhomCon = (pv: PhamVi) => sql`(WITH RECURSIVE g(code) AS (
      SELECT code FROM item_classes WHERE tenant_id = ${pv.tenantId} AND kind = 'group' AND code = ANY(${pv.nhomDs ?? [pv.nhom!.code]})
      UNION SELECT c.code FROM item_classes c JOIN g ON c.parent_code = g.code WHERE c.tenant_id = ${pv.tenantId} AND c.kind = 'group')
    SELECT code FROM g)`;

/**
 * Điều kiện chung cho một bảng có (tenant_id, branch_id, sku[, doc_date]) và bí danh `a`; `pr` là bí danh products đã nối.
 * Dùng cho dòng bán (sales_lines) lẫn sổ kho (inventory_movements).
 */
export function dieuKien(pv: PhamVi, a = 'l', pr = 'pr'): RawBuilder<unknown> {
  const parts: RawBuilder<unknown>[] = [sql`${sql.ref(`${a}.tenant_id`)} = ${pv.tenantId}`];
  if (pv.branchIds) parts.push(sql`${sql.ref(`${a}.branch_id`)} = ANY(${pv.branchIds}::bigint[])`);
  if (pv.nhan) parts.push(sql`${sql.ref(`${pr}.brand_code`)} = ${pv.nhan.code}`);
  if (pv.nhom) parts.push(sql`${sql.ref(`${pr}.group_code`)} IN ${nhomCon(pv)}`);
  return sql.join(parts, sql` AND `);
}

/** Dòng bán trong khoảng ngày, đã lọc phạm vi; bỏ phiếu xuất điều chỉnh (không phải doanh số — như BH01/BH02). */
export const TU_DONG_BAN = sql`
  FROM sales_lines l
  JOIN accounting_events d ON d.id = l.event_id
  JOIN branches br ON br.id = l.branch_id
  LEFT JOIN products pr ON pr.tenant_id = l.tenant_id AND pr.sku = ${MA_HANG()}`;

export const LOAI_DIEU_CHINH = sql`(d.payload #>> '{extra,exportAdjust}') IS DISTINCT FROM 'true'`;

export const trongKy = (tu: string, den: string, a = 'l') => sql`${sql.ref(`${a}.doc_date`)} BETWEEN ${tu}::date AND ${den}::date`;

/**
 * Giá vốn dòng bán: giá vốn gửi kèm chứng từ, không có thì số lượng × đơn giá vốn bình quân tháng gần nhất của mặt hàng
 * — tháng chưa tính giá vốn thì lấy giá nhập gần nhất (bản rút gọn của BH04 — biểu đồ xem xu hướng, số khớp từng đồng xem ở BH04).
 */
export const GIA_VON = sql`COALESCE(l.cost, l.qty * COALESCE((SELECT c0.unit_cost FROM inventory_costs c0
     WHERE c0.tenant_id = l.tenant_id AND c0.sku = l.sku AND c0.unit_cost > 0
       AND (c0.year * 100 + c0.month) <= (EXTRACT(YEAR FROM l.doc_date)::int * 100 + EXTRACT(MONTH FROM l.doc_date)::int)
     ORDER BY c0.year DESC, c0.month DESC LIMIT 1),
   (SELECT m1.amount / NULLIF(m1.qty, 0) FROM inventory_movements m1
     WHERE m1.tenant_id = l.tenant_id AND m1.sku = l.sku AND m1.kind = 'purchase' AND m1.qty > 0 AND m1.doc_date <= l.doc_date
     ORDER BY m1.doc_date DESC, m1.id DESC LIMIT 1), 0))`;

/** Số → number (numeric của Postgres trả chuỗi). */
export const so = (v: unknown) => toNumber((v ?? 0) as string);
export const tron = (v: number, chuSo = 1) => { const k = 10 ** chuSo; return Math.round(v * k) / k; };
/** % thay đổi so kỳ so sánh; null khi kỳ so sánh không có số. */
export const tangGiam = (nay: number, truoc: number) => (truoc ? tron(((nay - truoc) / Math.abs(truoc)) * 100) : null);

/** Ngữ cảnh chạy một khối. */
export type NguCanh = { auth: AuthContext; ky: Ky; pv: PhamVi; tuyChon: Record<string, string | undefined>; loi?: (khoi: string, e: unknown) => void };
export type Khoi = (nc: NguCanh) => Promise<unknown>;
