// @bizcity-layer D modules/kho
// [2027-01-02 02:30 PM Nguyễn Văn Thủy] CK-2DAU — phương án lên sổ thuế của một phiếu chuyển kho: chỉ hàm / API, module nhật ký đồng bộ dùng lại (đóng góp)
/**
 * CHUYỂN KHO → SỔ THUẾ (chỉ tính, không ghi).
 *   Cùng MST (hai chi nhánh chung mã số thuế hiệu lực)  → chuyển kho hai đầu: phiếu xuất kho kiêm vận chuyển nội bộ điện tử ở bên xuất
 *                                                         + nhập kho nội bộ ở bên nhận.
 *   Khác MST                                            → bán buôn: hoá đơn bán ở bên xuất (khách = chi nhánh nhận)
 *                                                         + phiếu nhập mua ở bên nhận (nhà cung cấp = chi nhánh xuất).
 *   Hàng không hoá đơn (mã đuôi Z, phiếu chuyển kho Z) → không lên sổ thuế.
 * MST hiệu lực của chi nhánh = MST ghi ở chi nhánh; trống / không hợp lệ thì lấy theo chi nhánh cha gần nhất.
 * Dòng mang đơn giá vốn (tháng chưa tính giá vốn: trống) để chứng từ thuế lấy làm giá.
 *
 *   GET /api/v1/kho/transfers/:id/thue    phương án thuế + chứng từ liên quan cần lập
 */
import { sql } from 'kysely';
import { laMaZ } from '@ketoan/contracts';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
/** MST chuẩn 10 / 13 số (10-3); khác thì coi như không có. */
function normalizeTaxCode(raw: string): string | null {
  const s = raw.replace(/[\s.]/g, '');
  if (/^\d{10}$/.test(s) || /^\d{12}$/.test(s) || /^\d{10}-\d{3}$/.test(s)) return s;
  if (/^\d{13}$/.test(s)) return `${s.slice(0, 10)}-${s.slice(10)}`;
  return null;
}

export interface ChiNhanhThue { code: string; name: string; companyName: string; address: string; mst: string | null }
export type CachLenThue = 'noi-bo' | 'ban-buon' | 'khong-len-thue';
export interface PhuongAnThue {
  transferId: string; docNo: string; docDate: string; status: string;
  cach: CachLenThue; lyDo: string;
  xuat: ChiNhanhThue; nhap: ChiNhanhThue;
  lines: { lineKey: string; sku: string; name: string; unit: string; qty: number; unitCost: number | null; amount: number | null }[];
  chungTu: { ben: 'xuat' | 'nhap'; loai: 'xuat-kho-van-chuyen-noi-bo' | 'nhap-kho-noi-bo' | 'hoa-don-ban-buon' | 'phieu-nhap-mua'; branchCode: string; doiTac?: ChiNhanhThue }[];
  /** Các phiếu liên quan (phiếu gốc / phiếu bù) để nối chứng từ thuế với nhau. */
  lienQuan: { id: string; docNo: string; quanHe: 'goc' | 'bu' }[];
}

/**
 * Đơn giá vốn / thành tiền từng dòng đầu xuất (theo dòng sổ kho của chứng từ đầu xuất): số tiền đã ghi, không có thì số lượng × giá vốn tháng
 * của đơn vị hạch toán bên xuất. Tháng chưa tính giá vốn ⇒ không có trong kết quả.
 */
export async function giaTriDongChuyenKho(trx: Db, tenantId: string, outDocKey: string, lineKeys: readonly string[]): Promise<Map<string, { unitCost: number; amount: number }>> {
  return (await giaTriNhieuPhieu(trx, tenantId, [{ outDocKey, lineKeys }])).get(outDocKey) ?? new Map();
}
/** [2027-01-02 05:10 PM Nguyễn Văn Thủy] CK-2DAU — như trên cho nhiều phiếu một lần (danh sách KHO01 theo dòng hàng) (đóng góp) */
export async function giaTriNhieuPhieu(trx: Db, tenantId: string, phieu: readonly { outDocKey: string; lineKeys: readonly string[] }[]): Promise<Map<string, Map<string, { unitCost: number; amount: number }>>> {
  const out = new Map<string, Map<string, { unitCost: number; amount: number }>>();
  if (!phieu.length) return out;
  const rows = (await sql<{ doc_key: string; line_no: number; qty: string; val: string | null }>`
    SELECT e.doc_key, m.line_no, (-SUM(m.qty))::text AS qty,
           CASE WHEN bool_and(m.amount IS NOT NULL OR c.unit_cost IS NOT NULL) THEN (-SUM(COALESCE(m.amount, ROUND(m.qty * c.unit_cost))))::text END AS val
      FROM accounting_events e
      JOIN inventory_movements m ON m.event_id = e.id AND m.kind = 'transfer_out'
      JOIN branches b ON b.id = m.branch_id
      LEFT JOIN LATERAL (SELECT c0.unit_cost FROM inventory_costs c0
         WHERE c0.tenant_id = m.tenant_id AND ((m.item_id IS NOT NULL AND c0.item_id = m.item_id) OR (m.item_id IS NULL AND c0.sku = m.sku))
           AND c0.year = EXTRACT(YEAR FROM m.doc_date)::int AND c0.month = EXTRACT(MONTH FROM m.doc_date)::int
           AND c0.cost_group = COALESCE(b.accounting_unit_id, 0)
         ORDER BY c0.wh_type LIMIT 1) c ON true
     WHERE e.tenant_id = ${tenantId} AND e.doc_key = ANY(${phieu.map((p) => p.outDocKey)}::text[])
     GROUP BY e.doc_key, m.line_no`.execute(trx)).rows;
  const keysOf = new Map(phieu.map((p) => [p.outDocKey, p.lineKeys]));
  for (const x of rows) {
    const key = keysOf.get(x.doc_key)?.[x.line_no - 1]; const q = Number(x.qty);
    if (!key || x.val === null || !(q > 0)) continue;
    const amount = Number(x.val);
    const m = out.get(x.doc_key) ?? new Map(); m.set(key, { amount, unitCost: Math.round((amount / q) * 100) / 100 }); out.set(x.doc_key, m);
  }
  return out;
}

/** MST hiệu lực: chi nhánh, không có thì chi nhánh cha gần nhất. */
export async function chiNhanhThue(trx: Db, tenantId: string, code: string): Promise<ChiNhanhThue> {
  const rows = (await sql<{ code: string; name: string; company_name: string; address: string | null; tax_code: string; depth: number }>`
    WITH RECURSIVE up AS (
      SELECT b.id, b.parent_id, b.code, b.name, b.company_name, b.address, b.tax_code, 0 AS depth FROM branches b WHERE b.tenant_id = ${tenantId} AND b.code = ${code}
      UNION ALL
      SELECT p.id, p.parent_id, p.code, p.name, p.company_name, p.address, p.tax_code, up.depth + 1 FROM branches p JOIN up ON p.id = up.parent_id WHERE up.depth < 10
    ) SELECT code, name, company_name, address, tax_code, depth FROM up ORDER BY depth`.execute(trx)).rows;
  if (!rows.length) throw Errors.notFound(`chi nhánh ${code}`);
  const self = rows[0]!;
  const coMst = rows.find((x) => normalizeTaxCode(x.tax_code ?? ''));
  return { code: self.code, name: self.name, companyName: self.company_name || coMst?.company_name || '', address: self.address ?? '', mst: coMst ? normalizeTaxCode(coMst.tax_code) : null };
}

export async function phuongAnThueChuyenKho(trx: Db, tenantId: string, id: string): Promise<PhuongAnThue> {
  const r = (await sql<{ id: string; doc_no: string; doc_date: string; status: string; from_branch_code: string; to_branch_code: string; reason_code: string | null; return_of_id: string | null; out_doc_key: string;
    lines: { lineKey: string; sku: string; name: string; unit: string; qty: number; xuatVat?: boolean }[] }>`
    SELECT id::text, doc_no, doc_date::text, status, from_branch_code, to_branch_code, reason_code, return_of_id::text, out_doc_key, lines
      FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${id}::bigint`.execute(trx)).rows[0];
  if (!r) throw Errors.notFound('phiếu chuyển kho');
  const [xuat, nhap] = await Promise.all([chiNhanhThue(trx, tenantId, r.from_branch_code), chiNhanhThue(trx, tenantId, r.to_branch_code)]);
  const gia = await giaTriDongChuyenKho(trx, tenantId, r.out_doc_key, r.lines.map((l) => l.lineKey));
  const lines = r.lines.filter((l) => r.reason_code !== 'KHONG-HD' && l.xuatVat !== false && !laMaZ(l.sku)).map((l) => {
    const g = gia.get(l.lineKey);
    return { lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, unitCost: g?.unitCost ?? null, amount: g?.amount ?? null };
  });
  const lienQuan = (await sql<{ id: string; doc_no: string; quan_he: 'goc' | 'bu' }>`
    SELECT id::text, doc_no, 'goc' AS quan_he FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${r.return_of_id ?? '0'}::bigint
    UNION ALL
    SELECT id::text, doc_no, 'bu' FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND return_of_id = ${r.id}::bigint AND status NOT IN ('cancelled', 'rejected')`.execute(trx)).rows
    .map((x) => ({ id: x.id, docNo: x.doc_no, quanHe: x.quan_he }));
  const base = { transferId: r.id, docNo: r.doc_no, docDate: r.doc_date, status: r.status, xuat, nhap, lines, lienQuan };
  if (!lines.length) return { ...base, cach: 'khong-len-thue', lyDo: 'Phiếu chỉ có hàng không hoá đơn (mã đuôi Z / phiếu chuyển kho Z): không lên sổ thuế', chungTu: [] };
  if (!xuat.mst || !nhap.mst) return { ...base, cach: 'khong-len-thue', lyDo: `Chưa có MST ở chi nhánh ${!xuat.mst ? xuat.code : nhap.code} (và các chi nhánh cha): khai MST ở Cơ cấu tổ chức rồi tính lại`, chungTu: [] };
  if (xuat.mst === nhap.mst) return { ...base, cach: 'noi-bo', lyDo: `Cùng MST ${xuat.mst}: chuyển kho nội bộ hai đầu`, chungTu: [
    { ben: 'xuat', loai: 'xuat-kho-van-chuyen-noi-bo', branchCode: xuat.code, doiTac: nhap },
    { ben: 'nhap', loai: 'nhap-kho-noi-bo', branchCode: nhap.code, doiTac: xuat },
  ] };
  return { ...base, cach: 'ban-buon', lyDo: `Khác MST (${xuat.mst} → ${nhap.mst}): bên xuất xuất hoá đơn bán buôn, bên nhận lập phiếu nhập mua với nhà cung cấp là chi nhánh xuất`, chungTu: [
    { ben: 'xuat', loai: 'hoa-don-ban-buon', branchCode: xuat.code, doiTac: nhap },
    { ben: 'nhap', loai: 'phieu-nhap-mua', branchCode: nhap.code, doiTac: xuat },
  ] };
}
