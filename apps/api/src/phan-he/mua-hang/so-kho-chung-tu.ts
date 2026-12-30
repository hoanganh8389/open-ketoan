// @bizcity-layer D modules/mua-hang
// [2026-12-30 08:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-150: sổ kho theo chứng từ (chi tiết MH24) cho website shop local chép phiếu nhập / xuất / kiểm kê lập ở kế toán đúng kho (đóng góp)
/**
 * SỔ KHO THEO CHỨNG TỪ — chi tiết theo chứng từ của MH24 "Sổ kho theo mặt hàng" (cùng quyền `mua-hang:stock-ledger-read`, chỉ SỐ LƯỢNG,
 * không giá / thành tiền). Phiếu nghiệm thu docs/nghiem-thu/ban-hang/NT-BH-150-so-kho-chung-tu-ve-website.md.
 *
 *   GET /api/v1/purchase/stock-ledger/docs?from=&to=&branchCodes=&sources=
 *
 * Dùng cho: website shop `local` (cầu nối open-ketoan-bridge) kéo các chứng từ kho LẬP Ở KẾ TOÁN của chi nhánh để chép vào sổ website
 * đúng kho (chi nhánh nhiều kho: kho bán, kho quà KKM, kho hàng lỗi KTL, kho phụ). Vé thu ngân đã mang quyền này (màn Sổ kho của máy bán).
 *
 * Nguồn (`sources`, mặc định bốn nguồn dưới) — chỉ chứng từ lập ở kế toán, theo khoá chứng từ:
 *   kho             phiếu nhập kho khác / phiếu xuất kho khác lập ở Kho (kho:nk:, kho:xk:)
 *   kiem-ke         chênh lệch kiểm kê + chuyển hàng kém phẩm chất sang kho cách ly (erp:kk:)
 *   xuat-dieu-chinh phiếu xuất điều chỉnh BH06 (xuat-dieu-chinh:)
 *   mua-hang        phiếu nhập mua / trả hàng nhà cung cấp / nhận quà lập ở Mua hàng (mh:)
 * KHÔNG trả: chứng từ do website gửi sang (btsoft:), chuyển kho KHO01 (erp:ck:), phiếu bán / trả (phieu-ban:, pos:) — đã có đường chép
 * riêng. Cân tồn đầu kỳ (khoi-dau:) không trả (website có tồn lịch sử riêng — chốt 30/12).
 * [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-151: nguồn TUỲ CHỌN (phải ghi rõ trong `sources`, mặc định không trả):
 *   ghep-ma         phiếu chuyển mã khi ghép mã hàng NCC (mua-hang.ghep-ma:) — mã tạm −, mã của mình + cùng kho; website chép khi biết cả hai mã
 *
 * Dòng đọc thẳng từ sổ kho đang hiệu lực (inventory_movements): số lượng theo ĐVT nhỏ nhất, CÓ DẤU (nhập +, xuất −), mã kho ghi trên dòng
 * (trống = kho mặc định của chi nhánh). Chứng từ huỷ / chờ duyệt / đã bị phiếu điều chỉnh thay vẫn trả đầu phiếu với `lines: []` để bên
 * chép xoá bản sao. Lọc theo NGÀY CHỨNG TỪ; chi nhánh = chi nhánh của chứng từ hoặc chi nhánh của dòng sổ kho; người bị giới hạn chi nhánh
 * được máy chủ ép `branchCodes` về phạm vi của mình (quyen-chi-nhanh).
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { sql } from 'kysely';
import { z } from 'zod';
import { db, toNumber, type Db } from '../../db/client.js';
import { authOf, requirePermission } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { ok } from '../../core/http.js';
import { perm } from '../../modules/access/permissions.js';
import { unitsOf } from './gia-mua.js';

/** Nguồn → tiền tố khoá chứng từ. */
export const NGUON_SO_KHO = {
  kho: ['kho:nk:', 'kho:xk:'],
  'kiem-ke': ['erp:kk:'],
  'xuat-dieu-chinh': ['xuat-dieu-chinh:'],
  'mua-hang': ['mh:'],
  // [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-151: ghép mã hàng NCC — nguồn tuỳ chọn, không nằm trong mặc định (đóng góp)
  'ghep-ma': ['mua-hang.ghep-ma:'],
} as const;
export type NguonSoKho = keyof typeof NGUON_SO_KHO;
const NGUON = Object.keys(NGUON_SO_KHO) as NguonSoKho[];
/** Nguồn trả khi không ghi `sources` (giữ như NT-BH-150): bỏ nguồn tuỳ chọn. */
const NGUON_MAC_DINH = NGUON.filter((n) => n !== 'ghep-ma');
/** Loại chứng từ có dòng sổ kho (xuất điều chỉnh có giá là `sale` nội bộ). */
const LOAI_KHO = ['purchase', 'purchase_return', 'stock_adjustment', 'transfer', 'sale', 'sale_return'];
const TOI_DA_PHIEU = 5000;
const TOI_DA_NGAY = 366;

export interface DongSoKho { lineNo: number; lineKey: string; sku: string; name: string; unit: string; branchCode: string; warehouseCode: string; qty: number; kind: string }
export interface PhieuSoKho { docKey: string; docType: string; docNo: string; docDate: string; branchCode: string; source: NguonSoKho; status: string; version: number; lines: DongSoKho[] }

const nguonCua = (docKey: string): NguonSoKho => NGUON.find((n) => NGUON_SO_KHO[n].some((p) => docKey.startsWith(p)))!;

export async function soKhoTheoChungTu(trx: Db, tenantId: string, q: { from: string; to: string; branchCodes: string[]; sources?: NguonSoKho[] }): Promise<PhieuSoKho[]> {
  if (q.from > q.to) throw Errors.validation('Từ ngày phải trước hoặc bằng đến ngày');
  if ((Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 > TOI_DA_NGAY) throw Errors.validation(`Khoảng ngày tối đa ${TOI_DA_NGAY} ngày`);
  if (!q.branchCodes.length) throw Errors.validation('Chọn chi nhánh (branchCodes)');
  const nguon = q.sources?.length ? q.sources : NGUON_MAC_DINH;
  const mau = nguon.flatMap((n) => NGUON_SO_KHO[n].map((p) => `${p}%`));
  const dau = (await sql<{ id: string; doc_key: string; doc_type: string; doc_no: string; doc_date: string; status: string; version: number; branch_code: string }>`
    SELECT e.id::text AS id, e.doc_key, e.doc_type, e.doc_no, e.doc_date::text AS doc_date, e.status, e.version, COALESCE(b.code, '') AS branch_code
      FROM accounting_events e LEFT JOIN branches b ON b.id = e.branch_id
     WHERE e.tenant_id = ${tenantId} AND e.doc_date BETWEEN ${q.from}::date AND ${q.to}::date
       AND e.doc_type = ANY(${LOAI_KHO}::text[]) AND e.doc_key LIKE ANY(${mau}::text[])
       AND (b.code = ANY(${q.branchCodes}::text[]) OR EXISTS (
             SELECT 1 FROM inventory_movements m JOIN branches mb ON mb.id = m.branch_id
              WHERE m.tenant_id = e.tenant_id AND m.event_id = e.id AND mb.code = ANY(${q.branchCodes}::text[])))
     ORDER BY e.doc_date, e.doc_key LIMIT ${TOI_DA_PHIEU + 1}`.execute(trx)).rows;
  if (dau.length > TOI_DA_PHIEU) throw Errors.validation(`Quá ${TOI_DA_PHIEU} chứng từ — chia nhỏ khoảng ngày`);
  if (!dau.length) return [];
  const dong = (await sql<{ event_id: string; line_no: number; line_key: string | null; sku: string; name: string; unit: string; branch_code: string; warehouse_code: string; qty: string; kind: string }>`
    SELECT m.event_id::text AS event_id, m.line_no, m.line_key, m.sku, m.name, m.unit, b.code AS branch_code, m.warehouse_code, m.qty::text AS qty, m.kind
      FROM inventory_movements m JOIN branches b ON b.id = m.branch_id
     WHERE m.tenant_id = ${tenantId} AND m.event_id = ANY(${dau.map((d) => d.id)}::bigint[]) AND b.code = ANY(${q.branchCodes}::text[])
     ORDER BY m.event_id, m.line_no, m.id`.execute(trx)).rows;
  const us = await unitsOf(trx, tenantId, dong.map((l) => l.sku));
  const dvtNho = (sku: string, fb: string) => (us[sku] ?? []).find((u) => Number(u.ratio) === 1)?.unit ?? fb;
  const theoPhieu = new Map<string, DongSoKho[]>();
  for (const l of dong) {
    const ds = theoPhieu.get(l.event_id) ?? [];
    ds.push({ lineNo: l.line_no, lineKey: l.line_key ?? '', sku: l.sku, name: l.name, unit: dvtNho(l.sku, l.unit), branchCode: l.branch_code, warehouseCode: l.warehouse_code, qty: toNumber(l.qty), kind: l.kind });
    theoPhieu.set(l.event_id, ds);
  }
  return dau.map((d) => ({
    docKey: d.doc_key, docType: d.doc_type, docNo: d.doc_no, docDate: d.doc_date, branchCode: d.branch_code, source: nguonCua(d.doc_key),
    status: d.status, version: Number(d.version), lines: d.status === 'posted' ? theoPhieu.get(d.id) ?? [] : [],
  }));
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const danhSach = z.string().max(2000).optional().transform((v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []));

export async function soKhoChungTuRoutes(app: FastifyInstance) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  r.get('/api/v1/purchase/stock-ledger/docs', {
    preHandler: requirePermission(perm('mua-hang:stock-ledger-read')),
    schema: {
      tags: ['Mua hàng'], summary: 'Sổ kho theo chứng từ (chi tiết MH24, chỉ số lượng): chứng từ kho lập ở kế toán của chi nhánh, dòng theo kho — website shop local chép về',
      querystring: z.object({
        from: day, to: day, branchCodes: danhSach,
        sources: danhSach.pipe(z.array(z.enum(NGUON as [NguonSoKho, ...NguonSoKho[]]))),
      }),
    },
    handler: async (req) => {
      const rows = await soKhoTheoChungTu(db, authOf(req).tenantId, req.query);
      return ok(rows, { total: rows.length, page: 1, pageSize: rows.length });
    },
  });
}
