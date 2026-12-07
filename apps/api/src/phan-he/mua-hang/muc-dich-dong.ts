// @bizcity-layer D modules/mua-hang
// [2026-12-07 Nguyễn Văn Thủy] VD — MỤC ĐÍCH TỪNG DÒNG ("loại dòng") của phiếu nhập mua (đóng góp)
/**
 * Danh mục dùng chung: Mục đích nhập xuất (stock_purposes, hướng mua vào) — thêm / sửa ở Danh mục hoặc ACC41, không có bảng riêng.
 * Dòng mang mục đích KHÔNG NHẬP KHO (CCDC dùng ngay, TSCĐ, chờ phân bổ, chi phí): không vào kho, Nợ TK của mục đích;
 * kế toán chọn TK khác trên dòng (`account`) được, nhưng phải cùng đầu TK (3 số) với TK của mục đích — không sửa linh tinh lệch sổ.
 * Dòng mục đích nhập kho / trống: vào kho như phiếu (TK kho theo ACC41).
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
    else if (!m.to_stock && !m.account_code) loi.push(`Mục đích "${m.name}" chưa khai TK Nợ (ACC41)`);
  }
  /** TK Nợ của dòng không nhập kho; undefined = dòng vào kho. */
  const tkDong = (l: { purposeCode?: string; account?: string }): string | undefined => {
    const m = l.purposeCode ? map.get(l.purposeCode) : undefined;
    if (!m || m.to_stock || !m.account_code) return undefined;
    return l.account && l.account.slice(0, 3) === m.account_code.slice(0, 3) ? l.account : m.account_code;
  };
  return { map, loi, tkDong };
}
