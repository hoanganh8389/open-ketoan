// @bizcity-layer D modules/mua-hang
// [2026-12-07 Nguyễn Văn Thủy] VD — MỤC ĐÍCH TỪNG DÒNG ("loại dòng") của phiếu nhập mua (đóng góp)
/**
 * Danh mục dùng chung: Mục đích nhập xuất (stock_purposes, hướng mua vào) — thêm / sửa ở Danh mục hoặc ACC41, không có bảng riêng.
 * 08/12/2026: mọi dòng vào kho như phiếu (TK kho theo ACC41); mục đích chỉ ghi nhận việc dùng, hạch toán dùng ở phiếu xuất kho sau.
 */
import type { Db } from '../../db/client.js';

export interface MdDong { code: string; name: string; to_stock: boolean; account_code: string | null; is_active: boolean; direction: string }

export async function mucDichCuaDong(trx: Db, tenantId: string, lines: { purposeCode?: string }[]) {
  const codes = [...new Set(lines.map((l) => l.purposeCode).filter((x): x is string => Boolean(x)))];
  const rows: MdDong[] = codes.length ? await trx.selectFrom('stock_purposes').select(['code', 'name', 'to_stock', 'account_code', 'is_active', 'direction'])
    .where('tenant_id', '=', tenantId).where('code', 'in', codes).execute() : [];
  const map = new Map(rows.map((r) => [r.code, r]));
  const loi: string[] = [];
  for (const c of codes) {
    const m = map.get(c);
    if (!m || !m.is_active || m.direction !== 'purchase') loi.push(`Mục đích ${c} không có hoặc đã ngừng dùng`);
  }
  /** TK Nợ của dòng không nhập kho; undefined = dòng vào kho. */
  // [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — MỌI CHỨNG TỪ MUA LÀ NHẬP KHO: mọi dòng vào phân kho (TK kho theo Quy tắc hạch toán); mục đích mua
  //   ghi trên phiếu / dòng để biết mua để làm gì — dùng ngay (CCDC, TSCĐ, chi phí) thì lập phiếu xuất kho theo mục đích, phiếu nhập mua làm phiếu cha.
  //   Không còn dòng "không qua kho" → hàm luôn trả undefined (đóng góp)
  const tkDong = (_l: { purposeCode?: string; account?: string }): string | undefined => undefined;
  return { map, loi, tkDong };
}
