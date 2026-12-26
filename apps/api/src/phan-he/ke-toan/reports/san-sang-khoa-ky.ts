// @bizcity-layer D modules/ke-toan
// [2026-12-22 09:55 AM kiennt] BL-11 — sẵn sàng khoá kỳ theo đơn vị (M12 vùng 1, FR56, Q-06, KT-08): ma trận ACC2 và điều kiện khoá từng đơn vị (đóng góp)
/**
 * SẴN SÀNG KHOÁ KỲ THEO ĐƠN VỊ (BL-11). Khoá theo đơn vị, không đợi cả chuỗi.
 *   sanSangKhoaKy   phần thuần: từ dữ liệu đã đọc, mỗi đơn vị → khoá được / bị chặn / đã khoá, việc chặn, cảnh báo, nguồn chưa có.
 *   docDuLieuKy     đọc dữ liệu của một kỳ (chỉ đọc, không ghi gì).
 *   periodReadiness ma trận của kỳ cho màn ACC2.
 *
 * Chặn (Q-06 đã chốt, KT-08): ca chưa gửi · hàng nhận nội bộ chưa có giá · cặp nội bộ lệch thật · chưa khai đơn vị công nợ mà có số
 * nội bộ · chưa tính giá vốn · chưa kết chuyển lãi lỗ. Hồ sơ ngoại lệ còn mở chưa có nguồn (BL-05): ghi "chưa có nguồn", không coi là 0.
 * Cảnh báo: hàng đi đường (1579), tiền đang chuyển (113), mới ghi một phía, bên kia chưa khoá.
 * Đơn vị của cặp nội bộ theo chính sách đơn vị công nợ tại cuối kỳ (BL-02): nhóm giá vốn hoặc đơn vị công nợ khai ở DM16.
 */
import { callAction } from '@bizcity/platform/core/actions';
import type { AuthContext } from '@bizcity/platform/core/auth';
import { sql } from 'kysely';
import { db, toNumber } from '../../../db/client.js';
import { boundaryAt, internalPairs, type PairStatus } from './internal-pairs.js';

export type TrangThaiKhoa = 'khoa_duoc' | 'bi_chan' | 'da_khoa';
export type MaChan = 'caChuaGui' | 'hangChuaGia' | 'capLech' | 'chuaKhaiDonVi' | 'chuaGiaVon' | 'chuaKetChuyen';
export type MaCanhBao = 'hangDiDuong' | 'tienDangChuyen' | 'motPhia' | 'benKiaChuaKhoa';
export interface Viec<K extends string> { key: K; label: string; detail: string; link: string }
export interface DonViSanSang {
  code: string; name: string; unit: string | null; status: TrangThaiKhoa;
  blockers: Viec<MaChan>[]; warnings: Viec<MaCanhBao>[]; unknown: Viec<'caChuaGui' | 'hoSo'>[];
}
export interface CapNoiBo { unitCode: string; counterUnitCode: string; status: PairStatus; exceptionCount: number; mismatchAmount: number }
export interface DuLieuKy {
  branches: { code: string; name: string }[];
  /** Đơn vị đã khoá cả kỳ (mọi loại chứng từ). */
  locked: Set<string>;
  /** Đơn vị công nợ của chi nhánh theo chính sách; null = chưa khai. */
  unitOf: Map<string, string | null>;
  pairs: CapNoiBo[];
  /** Ngày còn thiếu ca theo cửa hàng; null = không đọc được nguồn ca bán. */
  caThieu: Map<string, string[]> | null;
  /** Số phiếu chuyển kho nhận vào đơn vị mà chưa có giá vốn. */
  chuaGia: Map<string, string[]>;
  chuaGiaVon: Set<string>;
  chuaKetChuyen: Set<string>;
  diDuong: Map<string, number>;
  tienDangChuyen: Map<string, number>;
}

const LINK = {
  ca: '/app/pos/ca-ban',
  chuyenKho: '/bao-cao/chuyen-kho',
  cap: '/app/tra-cuu/kiem-soat-noi-bo?the=cap&chiLech=1',
  coCau: '/danh-muc/so-do-to-chuc',
  giaVon: '/nghiep-vu/tinh-gia-von',
  ketChuyen: '/nghiep-vu/ket-chuyen',
  hoSo: '',
};
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const ds = (xs: string[], n = 5) => xs.slice(0, n).join(', ') + (xs.length > n ? ` và ${xs.length - n} mục khác` : '');
const tien = (v: number) => Math.round(v).toLocaleString('vi-VN');
const UNKNOWN = '?';

/** Các cặp chạm một đơn vị công nợ, mỗi cặp nhìn từ phía đơn vị đó. */
function capCua(pairs: CapNoiBo[], unit: string) {
  return pairs.flatMap((p) => (p.unitCode === unit ? [{ ...p, ben: p.counterUnitCode }] : p.counterUnitCode === unit ? [{ ...p, ben: p.unitCode }] : []));
}

/** Đánh giá từng đơn vị của kỳ. Bị chặn xếp trước, rồi khoá được, rồi đã khoá. */
export function sanSangKhoaKy(d: DuLieuKy): DonViSanSang[] {
  const nameOf = new Map(d.branches.map((b) => [b.code, b.name]));
  const unitLocked = (unit: string) => {
    const owners = d.branches.filter((b) => d.unitOf.get(b.code) === unit);
    return owners.length > 0 && owners.every((b) => d.locked.has(b.code));
  };
  const rows = d.branches.map((b): DonViSanSang => {
    const unit = d.unitOf.get(b.code) ?? null;
    const blockers: Viec<MaChan>[] = [], warnings: Viec<MaCanhBao>[] = [], unknown: DonViSanSang['unknown'] = [];
    const ca = d.caThieu?.get(b.code);
    if (d.caThieu === null) unknown.push({ key: 'caChuaGui', label: 'Ca bán', detail: 'Chưa đọc được nguồn ca bán (chưa cài bán lẻ hoặc chưa được cấp quyền xem)', link: LINK.ca });
    else if (ca?.length) blockers.push({ key: 'caChuaGui', label: 'Ca chưa gửi', detail: `Thiếu ca ${ca.length} ngày: ${ds(ca.map(ddmm))}`, link: LINK.ca });
    const gia = d.chuaGia.get(b.code);
    if (gia?.length) blockers.push({ key: 'hangChuaGia', label: 'Hàng nhận nội bộ chưa có giá', detail: `${gia.length} phiếu chuyển kho chưa có giá vốn: ${ds(gia)}`, link: LINK.chuyenKho });
    const mine = unit ? capCua(d.pairs, unit) : [];
    const lech = mine.filter((p) => p.status === 'lech_that');
    if (lech.length) {
      blockers.push({ key: 'capLech', label: 'Cặp nội bộ lệch thật', link: LINK.cap,
        detail: lech.map((p) => `với ${p.ben}: ${p.exceptionCount} chứng từ lệch, ${tien(p.mismatchAmount)}`).join('; ') });
    }
    const chuaKhai = capCua(d.pairs, `${UNKNOWN}${b.code}`);
    if (chuaKhai.length) {
      blockers.push({ key: 'chuaKhaiDonVi', label: 'Chưa khai đơn vị công nợ', link: LINK.coCau,
        detail: `${b.name} chưa thuộc đơn vị công nợ nào mà có số nội bộ với ${ds([...new Set(chuaKhai.map((p) => p.ben))])}` });
    }
    if (d.chuaGiaVon.has(b.code)) blockers.push({ key: 'chuaGiaVon', label: 'Chưa tính giá vốn', detail: 'Có bán hàng trong kỳ nhưng chưa có lượt tính giá vốn', link: LINK.giaVon });
    if (d.chuaKetChuyen.has(b.code)) blockers.push({ key: 'chuaKetChuyen', label: 'Chưa kết chuyển lãi lỗ', detail: 'Có doanh thu, chi phí trong kỳ nhưng chưa kết chuyển', link: LINK.ketChuyen });
    const dd = d.diDuong.get(b.code) ?? 0, tc = d.tienDangChuyen.get(b.code) ?? 0;
    if (dd) warnings.push({ key: 'hangDiDuong', label: 'Hàng đi đường', detail: `Số dư 1579 cuối kỳ ${tien(dd)}`, link: LINK.chuyenKho });
    if (tc) warnings.push({ key: 'tienDangChuyen', label: 'Tiền đang chuyển', detail: `Số dư 113 cuối kỳ ${tien(tc)}`, link: LINK.cap });
    const motPhia = mine.filter((p) => p.status === 'mot_phia');
    if (motPhia.length) warnings.push({ key: 'motPhia', label: 'Mới ghi một phía', detail: motPhia.map((p) => `với ${p.ben}`).join('; '), link: LINK.cap });
    const conMo = [...new Set(mine.filter((p) => p.status !== 'da_tat_toan' && !p.ben.startsWith(UNKNOWN) && !unitLocked(p.ben)).map((p) => p.ben))];
    if (conMo.length) warnings.push({ key: 'benKiaChuaKhoa', label: 'Bên kia chưa khoá', detail: `Còn số nội bộ với ${ds(conMo)} chưa khoá kỳ`, link: LINK.cap });
    unknown.push({ key: 'hoSo', label: 'Hồ sơ ngoại lệ', detail: 'Chưa có nguồn: hồ sơ ngoại lệ chưa làm (BL-05)', link: LINK.hoSo });
    const status: TrangThaiKhoa = d.locked.has(b.code) ? 'da_khoa' : blockers.length ? 'bi_chan' : 'khoa_duoc';
    return { code: b.code, name: nameOf.get(b.code) ?? b.code, unit, status, blockers, warnings, unknown };
  });
  const order: Record<TrangThaiKhoa, number> = { bi_chan: 0, khoa_duoc: 1, da_khoa: 2 };
  return rows.sort((a, b) => order[a.status] - order[b.status] || a.code.localeCompare(b.code));
}

/* ── đọc dữ liệu ── */

const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
const plusDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const todayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

interface DoDuNgay { date: string; missing: { code: string }[] }
/** Ngày thiếu ca từng cửa hàng, đọc qua action của bán lẻ (BL-08) cho từng ngày đã qua của kỳ. Không đọc được ⇒ null. */
async function caThieu(auth: AuthContext, from: string, to: string): Promise<Map<string, string[]> | null> {
  const homQua = (() => { const t = todayVn(); return new Date(Date.parse(`${t}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10); })();
  const days: string[] = [];
  for (let d = from; d <= to && d <= homQua; d = plusDay(d)) days.push(d);
  try {
    const res = await Promise.all(days.map((date) => callAction<DoDuNgay>('pos.report.data-completeness', { date }, auth)));
    const out = new Map<string, string[]>();
    for (const r of res) for (const m of r.missing) out.set(m.code, [...(out.get(m.code) ?? []), r.date]);
    return out;
  } catch {
    return null;
  }
}

export async function docDuLieuKy(auth: AuthContext, year: number, month: number): Promise<DuLieuKy> {
  const tenantId = auth.tenantId;
  const from = `${ym(year, month)}-01`, to = lastDay(year, month), label = ym(year, month);
  const branches = (await sql<{ id: string; code: string; name: string; group: string | null }>`
    SELECT b.id::text AS id, b.code, b.name, au.code AS "group" FROM branches b LEFT JOIN accounting_units au ON au.id = b.accounting_unit_id
     WHERE b.tenant_id = ${tenantId}::bigint AND b.is_active ORDER BY b.code`.execute(db)).rows;
  const basis = await boundaryAt(tenantId, to);
  const mapping = basis === 'mapping'
    ? new Map((await sql<{ branch_code: string; unit_code: string | null }>`SELECT branch_code, unit_code FROM bizcity_internal_unit_audit(${tenantId}::bigint, ${to}::date)`.execute(db)).rows.map((r) => [r.branch_code, r.unit_code]))
    : null;
  const unitOf = new Map(branches.map((b) => [b.code, mapping ? mapping.get(b.code) ?? null : b.group]));
  const locks = (await sql<{ code: string | null }>`
    SELECT br.code FROM period_locks l JOIN fiscal_periods p ON p.id = l.period_id LEFT JOIN branches br ON br.id = l.branch_id
     WHERE l.tenant_id = ${tenantId}::bigint AND p.year = ${year} AND p.month = ${month} AND l.doc_type = '*'`.execute(db)).rows;
  const locked = new Set(locks.some((l) => l.code === null) ? branches.map((b) => b.code) : locks.map((l) => l.code!));
  // Phiếu chuyển kho nhận vào đơn vị trong kỳ mà chưa có giá vốn: đầu nhận đã ghi, hoặc đầu xuất (đang trên đường) trỏ tới đơn vị.
  // "Chưa có giá" như bảng kê chuyển kho: dòng không ghi giá trị và chưa có giá vốn tháng của nhóm giá vốn (đầu nhận theo nhóm bên xuất).
  const uncosted = (await sql<{ code: string; doc_no: string }>`
    SELECT DISTINCT CASE WHEN m.kind = 'transfer_in' THEN b.code ELSE cb.code END AS code, d.doc_no
      FROM inventory_movements m JOIN accounting_events d ON d.id = m.event_id
      JOIN branches b ON b.id = m.branch_id LEFT JOIN branches cb ON cb.id = m.counter_branch_id
     WHERE m.tenant_id = ${tenantId}::bigint AND m.kind IN ('transfer_in', 'transfer_out') AND m.doc_date BETWEEN ${from}::date AND ${to}::date AND m.amount IS NULL
       AND NOT EXISTS (SELECT 1 FROM inventory_costs c
                        WHERE c.tenant_id = m.tenant_id AND ((m.item_id IS NOT NULL AND c.item_id = m.item_id) OR (m.item_id IS NULL AND c.sku = m.sku))
                          AND c.year = EXTRACT(YEAR FROM m.doc_date)::int AND c.month = EXTRACT(MONTH FROM m.doc_date)::int
                          AND c.cost_group = CASE WHEN m.kind = 'transfer_in' AND cb.id IS NOT NULL THEN COALESCE(cb.accounting_unit_id, 0) ELSE COALESCE(b.accounting_unit_id, 0) END)
     ORDER BY 2`.execute(db)).rows.filter((r) => r.code);
  const chuaGia = new Map<string, string[]>();
  for (const r of uncosted) chuaGia.set(r.code, [...new Set([...(chuaGia.get(r.code) ?? []), r.doc_no])]);
  // Chưa tính giá vốn / chưa kết chuyển: cùng khoá chứng từ như bảng kiểm trước khi khoá kỳ của lõi, tách theo đơn vị.
  // Kết chuyển chỉ đòi khi đơn vị có phát sinh doanh thu, chi phí (loại 5–8) trong kỳ.
  // [2026-12-25 10:45 PM Nguyễn Văn Thủy] T07-NAP — gom đơn vị có phát sinh trước (CTE MATERIALIZED) rồi mới kiểm từng đơn vị: trước kiểm theo từng dòng sổ (1 tháng > 300 s, 504) (đóng góp)
  const noCogs = (await sql<{ code: string }>`
    WITH b AS MATERIALIZED (SELECT DISTINCT d.branch_id FROM accounting_events d
                             WHERE d.tenant_id = ${tenantId}::bigint AND d.status = 'posted' AND d.doc_type IN ('sale', 'sale_return') AND d.doc_date BETWEEN ${from}::date AND ${to}::date)
    SELECT br.code FROM b JOIN branches br ON br.id = b.branch_id
     WHERE NOT EXISTS (SELECT 1 FROM accounting_events c WHERE c.tenant_id = ${tenantId}::bigint AND c.status = 'posted'
                        AND c.doc_key IN ('cogs:' || br.code || ':' || ${label}, 'cogs:internal:' || br.code || ':' || ${label}, 'cogs:tax:' || br.code || ':' || ${label}))
       AND NOT EXISTS (SELECT 1 FROM cogs_fill_trace t JOIN costing_runs r ON r.id = t.run_id
                        WHERE t.tenant_id = ${tenantId}::bigint AND t.branch_id = br.id AND make_date(r.year, r.month, 1) = ${from}::date)`.execute(db)).rows;
  const notClosed = (await sql<{ code: string }>`
    WITH b AS MATERIALIZED (SELECT DISTINCT l.branch_id FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
                             WHERE l.tenant_id = ${tenantId}::bigint AND l.posting_date BETWEEN ${from}::date AND ${to}::date AND e.doc_type <> 'closing'
                               AND left(l.account_code, 1) IN ('5', '6', '7', '8'))
    SELECT br.code FROM b JOIN branches br ON br.id = b.branch_id
     WHERE NOT EXISTS (SELECT 1 FROM accounting_events d WHERE d.tenant_id = ${tenantId}::bigint AND d.status = 'posted'
                        AND d.doc_key IN ('closing:' || br.code || ':' || ${label}, 'closing:internal:' || br.code || ':' || ${label}, 'closing:tax:' || br.code || ':' || ${label}))`.execute(db)).rows;
  const bal = (await sql<{ code: string; k: string; v: string }>`
    SELECT br.code, left(x.account_code, 3) AS k, SUM(x.debit - x.credit) AS v
      FROM bizcity_read.ledger_balances_daily x JOIN branches br ON br.id = x.branch_id
     WHERE x.tenant_id = ${tenantId}::bigint AND x.posting_date <= ${to}::date AND (x.account_code LIKE '1579%' OR x.account_code LIKE '113%')
     GROUP BY 1, 2`.execute(db)).rows;
  const diDuong = new Map<string, number>(), tienDangChuyen = new Map<string, number>();
  for (const r of bal) {
    const m = r.k === '157' ? diDuong : tienDangChuyen;
    m.set(r.code, (m.get(r.code) ?? 0) + toNumber(r.v));
  }
  const p = await internalPairs(tenantId, to);
  return {
    branches: branches.map(({ code, name }) => ({ code, name })), locked, unitOf,
    pairs: p.rows.map((x) => ({ unitCode: x.unitCode, counterUnitCode: x.counterUnitCode, status: x.status, exceptionCount: x.exceptionCount, mismatchAmount: x.mismatchAmount })),
    caThieu: await caThieu(auth, from, to), chuaGia,
    chuaGiaVon: new Set(noCogs.map((r) => r.code)), chuaKetChuyen: new Set(notClosed.map((r) => r.code)),
    diDuong, tienDangChuyen,
  };
}

/** Ma trận sẵn sàng khoá kỳ của một kỳ (màn ACC2). `branchCodes` (phạm vi người xem) lọc dòng, không đổi cách đánh giá. */
export async function periodReadiness(auth: AuthContext, year: number, month: number, branchCodes?: string[] | null) {
  const units = sanSangKhoaKy(await docDuLieuKy(auth, year, month));
  const shown = branchCodes ? units.filter((u) => branchCodes.includes(u.code)) : units;
  return {
    year, month, units: shown,
    totals: { blocked: shown.filter((u) => u.status === 'bi_chan').length, ready: shown.filter((u) => u.status === 'khoa_duoc').length, locked: shown.filter((u) => u.status === 'da_khoa').length },
  };
}

/** Một đơn vị: việc chặn còn lại (rỗng ⇒ khoá được). */
export async function viecChanCua(auth: AuthContext, year: number, month: number, branchCode: string) {
  return sanSangKhoaKy(await docDuLieuKy(auth, year, month)).find((u) => u.code === branchCode) ?? null;
}
