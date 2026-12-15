// @bizcity-layer D modules/mua-hang
// [2026-12-12 10:00 AM Nguyễn Văn Thủy] BGM — giá mua nội bộ (yêu cầu 20): đơn vị nội bộ + giá nhập nội bộ gần nhất, để so với giá NCC ở Bảng giá mua (đóng góp)
/**
 * GIÁ MUA NỘI BỘ — nguồn so sánh "nội bộ vs NCC" của MH38:
 *   - Đơn vị nội bộ: đối tác loại Nội bộ hoặc MST cùng gốc với công ty (như phiếu nội bộ không cần hợp đồng).
 *   - Giá nhập gần nhất: dòng mua của phiếu nhập ĐÃ DUYỆT từ đơn vị nội bộ, mỗi (mã, đơn vị nội bộ, chi nhánh nhận) lấy phiếu mới nhất;
 *     đơn giá = giá trị chưa thuế sau CK dòng / SL (cùng cách tính tỷ lệ đổi trả), theo ĐVT của dòng.
 */
import { giaTriDong, type PDoc, type PLine } from '@bizcity/mua-hang-domain';
import type { Db } from '../../db/client.js';
import { internalPartners } from './kiem-soat-hop-dong.js';

export interface GiaNhapNoiBo { sku: string; partnerCode: string; branchCode: string; unit: string; price: number; docNo: string; docDate: string }

export async function giaMuaNoiBo(trx: Db, tenantId: string): Promise<{ partners: string[]; names: Record<string, string>; last: GiaNhapNoiBo[] }> {
  const ps = await trx.selectFrom('partners').select(['code', 'name']).where('tenant_id', '=', tenantId).execute();
  const noiBo = [...await internalPartners(trx, tenantId, ps.map((p) => p.code))];
  if (!noiBo.length) return { partners: [], names: {}, last: [] };
  const names = Object.fromEntries(ps.filter((x) => noiBo.includes(x.code)).map((x) => [x.code, x.name]));
  const docs = await trx.selectFrom('purchase_documents').select(['doc_no', 'doc_date', 'branch_code', 'partner_code', 'data'])
    .where('tenant_id', '=', tenantId).where('kind', '=', 'receipt').where('status', '=', 'approved').where('partner_code', 'in', noiBo)
    .orderBy('doc_date', 'desc').orderBy('id', 'desc').limit(3000).execute();
  const last = new Map<string, GiaNhapNoiBo>();
  for (const d of docs) {
    const data = (d.data ?? {}) as { priceIncludesVat?: boolean; lines?: PLine[] };
    const docDate = String(d.doc_date).slice(0, 10); // cùng cách đọc ngày phiếu như store.toDoc (chuỗi yyyy-mm-dd, không lệch múi giờ)
    for (const l of data.lines ?? []) {
      if (!l.sku || l.lineType !== 'buy' || !(l.qty > 0)) continue;
      const k = `${l.sku}|${d.partner_code}|${d.branch_code}`;
      if (last.has(k)) continue;
      const price = Math.round((giaTriDong({ priceIncludesVat: Boolean(data.priceIncludesVat) } as Pick<PDoc, 'priceIncludesVat'>, l) / l.qty) * 100) / 100;
      last.set(k, { sku: l.sku, partnerCode: d.partner_code, branchCode: d.branch_code, unit: l.unit, price, docNo: d.doc_no, docDate });
    }
  }
  return { partners: noiBo, names, last: [...last.values()] };
}
