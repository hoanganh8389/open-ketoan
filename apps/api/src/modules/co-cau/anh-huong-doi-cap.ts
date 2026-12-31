// @bizcity-layer M data/masterdata
// [2026-12-27 11:25 AM Johnny Chu - Chu Hoàng Anh] BL-15 — xem trước ảnh hưởng khi đổi cấp / đổi MST: người mất / thêm phạm vi, việc đang mở, hàng đang đi, nhóm giá vốn, đơn vị công nợ, MST (FR26, UAT26). Không ghi gì.
/**
 *   GET /api/v1/co-cau/units/:code/anh-huong?parentCode=&taxCode=&validFrom=
 *
 * Ngày hiệu lực trước hôm nay bị từ chối như lúc lưu (luật 1). Hàng đang đi đọc khung nhìn `bizcity_read.transfer_pending_lines` (0278),
 * cả hai chiều, không giới hạn 90 ngày. Phạm vi: lần giao theo vùng (`org_unit`) phủ các chi nhánh lá trong cây con của nút
 * (như `quyen-chi-nhanh.ts`), nên đổi cha làm mất phạm vi ở các nút tổ tiên cũ không còn là tổ tiên mới, và thêm ở chiều ngược lại.
 *
 * Luật 6 (chủ dự án chốt 27/12: nhắc, không chặn — R-GATE-9): đổi làm khác nhóm giá vốn, đơn vị công nợ hoặc MST mà ngày hiệu lực
 * không phải mùng 1 → cảnh báo KT06-C07 / C08; đơn vị chưa có chứng từ thì không nhắc.
 */
import { sql } from 'kysely';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import type { Db } from '../../db/client.js';
import { homNayVn, ngayHieuLuc } from './lich-co-cau.js';
import { phatSinhCoCau } from './phat-sinh.js';

export interface CanhBao { ma: 'KT06-C07' | 'KT06-C08'; noiDung: string }
export interface TruocSau { truoc: string | null; sau: string | null; doi: boolean }
export interface AnhHuong {
  code: string; ngay: string;
  quanLy: TruocSau; giaVon: TruocSau; congNo: TruocSau; mst: TruocSau;
  matPhamVi: { userId: string; ten: string; vaiTro: string; vung: string }[];
  themPhamVi: { userId: string; ten: string; vaiTro: string; vung: string }[];
  viecMo: { id: string; tieuDe: string; ghe: string; han: string | null }[];
  hangDangDi: { soPhieu: string; ngay: string; tu: string; den: string; trangThai: string; sku: string; donVi: string; conLai: number }[];
  coChungTu: boolean;
  canhBao: CanhBao[];
}

const ddmmyyyy = (d: string) => d.split('-').reverse().join('/');

export async function anhHuongDoiCap(trx: Db, auth: AuthContext, code: string, i: { parentCode?: string | null; taxCode?: string; validFrom?: string | null }): Promise<AnhHuong> {
  const tid = auth.tenantId;
  const homNay = await homNayVn(trx);
  const ngay = i.validFrom || homNay;
  if (!ngayHieuLuc.safeParse(ngay).success) throw Errors.validation(`Ngày hiệu lực ${ngay} không hợp lệ`);
  if (ngay < homNay) throw Errors.validation(`Ngày hiệu lực ${ddmmyyyy(ngay)} đã qua (hôm nay ${ddmmyyyy(homNay)}). Đổi cơ cấu chỉ có hiệu lực từ hôm nay trở đi.`);
  const x = (await sql<{ id: string; unit_path: string; own_cost_center: boolean; tax_code: string }>`
    SELECT id::text, unit_path, own_cost_center, COALESCE(tax_code, '') AS tax_code FROM branches WHERE tenant_id = ${tid} AND code = ${code}`.execute(trx)).rows[0];
  if (!x) throw Errors.notFound(`đơn vị ${code}`);

  // Cha trước (theo phiên bản tại ngày) và sau.
  const chaTruoc = (await sql<{ id: string | null; code: string | null }>`
    SELECT p.id::text, p.code FROM (SELECT COALESCE(
      (SELECT o.parent_id FROM org_link_versions o WHERE o.tenant_id = ${tid} AND o.scope = 'unit_parent' AND o.ref_id = ${x.id} AND o.valid_from <= ${ngay}::date
         AND (o.valid_to IS NULL OR ${ngay}::date < o.valid_to) ORDER BY o.valid_from DESC LIMIT 1),
      (SELECT unit_parent_id FROM branches WHERE id = ${x.id})) AS pid) v LEFT JOIN branches p ON p.id = v.pid`.execute(trx)).rows[0] ?? { id: null, code: null };
  let chaSau = chaTruoc;
  if (i.parentCode !== undefined) {
    if (!i.parentCode) chaSau = { id: null, code: null };
    else {
      const p = (await sql<{ id: string; unit_path: string }>`SELECT id::text, unit_path FROM branches WHERE tenant_id = ${tid} AND code = ${i.parentCode}`.execute(trx)).rows[0];
      if (!p) throw Errors.notFound(`đơn vị ${i.parentCode}`);
      if (p.id === x.id || p.unit_path.startsWith(`${x.unit_path}/`)) throw Errors.validation(`${i.parentCode} là chính đơn vị này hoặc cấp dưới của nó — không chọn làm cha được`);
      chaSau = { id: p.id, code: i.parentCode };
    }
  }
  const doiCha = String(chaTruoc.id ?? '') !== String(chaSau.id ?? '');

  // Nhóm giá vốn (điểm tính giá vốn): có cờ riêng thì là chính nó; không thì điểm gần nhất từ cha.
  const giaVonCua = async (cha: string | null) => x.own_cost_center ? code
    : cha ? (await sql<{ code: string | null }>`SELECT b.code FROM branches b WHERE b.id = bizcity_cost_center_of(${cha}::bigint)`.execute(trx)).rows[0]?.code ?? null : null;
  const giaVon = { truoc: await giaVonCua(chaTruoc.id), sau: await giaVonCua(chaSau.id) };

  // Đơn vị công nợ: khai trực tiếp (hoặc khai không thuộc) thì giữ; kế thừa thì theo cha mới.
  const cnTruoc = (await sql<{ code: string | null; basis: string }>`SELECT ub.code, r.basis FROM bizcity_internal_unit_at(${tid}::bigint, ${x.id}::bigint, ${ngay}::date) r LEFT JOIN branches ub ON ub.id = r.unit_id`.execute(trx)).rows[0];
  let cnSau = cnTruoc?.code ?? null;
  if (doiCha && cnTruoc && !['direct', 'unmapped'].includes(cnTruoc.basis)) {
    cnSau = chaSau.id ? (await sql<{ code: string | null }>`SELECT ub.code FROM bizcity_internal_unit_at(${tid}::bigint, ${chaSau.id}::bigint, ${ngay}::date) r LEFT JOIN branches ub ON ub.id = r.unit_id`.execute(trx)).rows[0]?.code ?? null : null;
  }

  // MST: khai mới / khai sẵn ở chính đơn vị thì giữ; không thì theo cha mới (cuối cùng là công ty).
  const mstTai = async (id: string | null) => id ? (await sql<{ m: string | null }>`SELECT bizcity_tax_id_at(${tid}::bigint, ${id}::bigint, NULL, ${ngay}::date) AS m`.execute(trx)).rows[0]?.m ?? null
    : (await sql<{ m: string | null }>`SELECT CASE WHEN bizcity_is_mst(tax_code) THEN btrim(tax_code) END AS m FROM tenants WHERE id = ${tid}`.execute(trx)).rows[0]?.m ?? null;
  const mstTruoc = await mstTai(x.id);
  const rieng = (await sql<{ m: string | null }>`SELECT CASE WHEN bizcity_is_mst(bizcity_tax_ver_at(${tid}::bigint, 'branch', ${x.id}::bigint, ${ngay}::date)) THEN btrim(bizcity_tax_ver_at(${tid}::bigint, 'branch', ${x.id}::bigint, ${ngay}::date)) END AS m`.execute(trx)).rows[0]?.m ?? null;
  const mstMoi = i.taxCode !== undefined ? (i.taxCode.trim() || null) : rieng;
  const mstSau = mstMoi ?? (doiCha ? await mstTai(chaSau.id) : mstTruoc);

  // Phạm vi: nút tổ tiên cũ / mới (không tính chính đơn vị và cây con của nó — đi theo cùng).
  type Ng = { userId: string; ten: string; vaiTro: string; vung: string };
  let matPhamVi: Ng[] = [], themPhamVi: Ng[] = [];
  if (doiCha) {
    const toTien = async (id: string | null) => id ? (await sql<{ id: string }>`
      SELECT a.id::text FROM branches n JOIN branches a ON a.tenant_id = n.tenant_id AND (a.id = n.id OR left(n.unit_path, length(a.unit_path) + 1) = a.unit_path || '/')
       WHERE n.id = ${id}`.execute(trx)).rows.map((r) => r.id) : [];
    const cu = new Set(await toTien(chaTruoc.id)), moi = new Set(await toTien(chaSau.id));
    // [2027-01-01 01:35 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19 L-347 — lõi 0043 đổi scope_id / seat_scope_id thành text: so chữ với chữ, mảng id gửi dạng text[] (đúng cả trên lõi 0.9.18 lẫn 0.9.19)
    const ai = async (nut: string[]) => nut.length ? (await sql<Ng>`
      SELECT DISTINCT a.user_id::text AS "userId", COALESCE(NULLIF(u.full_name, ''), u.email, a.user_id::text) AS ten,
             COALESCE(tr.label, a.role) AS "vaiTro", n.code AS vung
        FROM user_role_assignments a JOIN branches n ON n.id::text = a.scope_id::text LEFT JOIN users u ON u.id = a.user_id LEFT JOIN tenant_roles tr ON tr.id = a.tenant_role_id
       WHERE a.tenant_id = ${tid} AND a.scope_type = 'org_unit' AND a.scope_id::text = ANY(${nut}::text[]) AND a.revoked_at IS NULL
         AND (a.valid_to IS NULL OR a.valid_to >= ${ngay}::date) ORDER BY 4, 2`.execute(trx)).rows : [];
    matPhamVi = await ai([...cu].filter((id) => !moi.has(id)));
    themPhamVi = await ai([...moi].filter((id) => !cu.has(id)));
  }

  // Cây con của đơn vị (đi theo khi đổi cha).
  const con = (await sql<{ id: string; code: string }>`SELECT id::text, code FROM branches WHERE tenant_id = ${tid} AND (id = ${x.id} OR left(unit_path, length(${x.unit_path}) + 1) = ${x.unit_path} || '/')`.execute(trx)).rows;
  const ids = con.map((c) => c.id), codes = con.map((c) => c.code);

  const viecMo = (await sql<AnhHuong['viecMo'][number]>`
    SELECT t.id::text, t.title AS "tieuDe", COALESCE(t.seat_role, '') || COALESCE(' @ ' || t.seat_scope_type || ':' || b.code, '') AS ghe, t.due_at::text AS han
      FROM entity_tasks t LEFT JOIN branches b ON b.id::text = t.seat_scope_id::text
     WHERE t.tenant_id = ${tid} AND t.status = 'open' AND t.seat_scope_type IN ('branch', 'org_unit') AND t.seat_scope_id::text = ANY(${ids}::text[]) ORDER BY t.id`.execute(trx)).rows;

  const hangDangDi = (await sql<{ doc_no: string; doc_date: string; from_branch_code: string; to_branch_code: string; status: string; sku: string; unit: string; qty_pending: string }>`
    SELECT doc_no, to_char(doc_date, 'YYYY-MM-DD') AS doc_date, from_branch_code, to_branch_code, status, sku, unit, qty_pending::text
      FROM bizcity_read.transfer_pending_lines
     WHERE tenant_id = ${tid} AND qty_pending > 0 AND (from_branch_code = ANY(${codes}::text[]) OR to_branch_code = ANY(${codes}::text[]))
     ORDER BY doc_date, doc_no, line_key`.execute(trx)).rows
    .map((r) => ({ soPhieu: r.doc_no, ngay: r.doc_date, tu: r.from_branch_code, den: r.to_branch_code, trangThai: r.status, sku: r.sku, donVi: r.unit, conLai: Number(r.qty_pending) }));

  const ps = await phatSinhCoCau(trx, tid, `u:${code}`);
  // Phiếu chuyển kho đi / đến đơn vị (kể cả chưa nhận) cũng là chứng từ của đơn vị — sổ chứng từ chung chỉ ghi theo chi nhánh lập phiếu.
  const ckDen = Number((await sql<{ n: string }>`SELECT count(*) AS n FROM stock_transfer_docs WHERE tenant_id = ${tid} AND (from_branch_code = ANY(${codes}::text[]) OR to_branch_code = ANY(${codes}::text[]))`.execute(trx)).rows[0]?.n ?? 0);
  const coChungTu = ps.chungTu.some((c) => c.n > 0) || ps.butToan > 0 || ps.nhapXuat > 0 || ckDen > 0;
  const ts = (truoc: string | null, sau: string | null): TruocSau => ({ truoc, sau, doi: String(truoc ?? '') !== String(sau ?? '') });
  const kq = { quanLy: ts(chaTruoc.code, chaSau.code), giaVon: ts(giaVon.truoc, giaVon.sau), congNo: ts(cnTruoc?.code ?? null, cnSau), mst: ts(mstTruoc, mstSau) };
  const canhBao: CanhBao[] = [];
  if (coChungTu && !ngay.endsWith('-01')) {
    if (kq.giaVon.doi) canhBao.push({ ma: 'KT06-C07', noiDung: `Nhóm giá vốn đổi từ ${kq.giaVon.truoc ?? '(chưa có)'} sang ${kq.giaVon.sau ?? '(chưa có)'} giữa kỳ (${ddmmyyyy(ngay)}). Nên đặt hiệu lực từ mùng 1 kỳ sau để giá vốn trong kỳ tính một nhóm.` });
    if (kq.congNo.doi || kq.mst.doi) canhBao.push({ ma: 'KT06-C08', noiDung: `${[kq.congNo.doi ? 'Đơn vị công nợ' : '', kq.mst.doi ? 'MST kê khai' : ''].filter(Boolean).join(' và ')} đổi giữa kỳ (${ddmmyyyy(ngay)}). Nên đặt hiệu lực từ mùng 1 kỳ sau; báo cáo kỳ cũ không đổi.` });
  }
  return { code, ngay, ...kq, matPhamVi, themPhamVi, viecMo, hangDangDi, coChungTu, canhBao };
}
