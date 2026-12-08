// @bizcity-layer D modules/mua-hang
// [2026-12-07 Nguyễn Văn Thủy] VD — MỤC ĐÍCH MUA của phiếu nhập mua (đóng góp)
/**
 * Danh mục dùng chung: Mục đích nhập xuất (stock_purposes, hướng mua vào) — thêm / sửa ở Danh mục hoặc ACC41, không có bảng riêng.
 * [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — MỘT MỤC ĐÍCH Ở ĐẦU PHIẾU, KHÔNG CÒN MỤC ĐÍCH TỪNG DÒNG (đóng góp):
 *  - Mục đích nhập kho (Hàng hoá, NVL, CCDC nhập kho — to_stock): mọi dòng vào phân kho, Nợ TK kho theo Quy tắc hạch toán.
 *  - Mục đích không qua kho (CCDC dùng ngay, TSCĐ, chi phí chờ phân bổ) và dịch vụ (chi phí bán hàng, quản lý): không ghi kho, không cần phân kho;
 *    Nợ TK của mục đích là GỢI Ý — kế toán sửa TK Nợ từng dòng trực tiếp ở thẻ Hạch toán (`line.account`).
 */
import type { Db } from '../../db/client.js';

export interface MdDong { code: string; name: string; to_stock: boolean; account_code: string | null; is_active: boolean; direction: string }

/** Mục đích mua mặc định khi phiếu để trống. */
export const MD_MAC_DINH = 'MUA-HH';

export async function mucDichPhieu(trx: Db, tenantId: string, doc: { purposeCode?: string }) {
  const code = doc.purposeCode || MD_MAC_DINH;
  const md: MdDong | undefined = await trx.selectFrom('stock_purposes').select(['code', 'name', 'to_stock', 'account_code', 'is_active', 'direction'])
    .where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  const loi: string[] = [];
  // Phiếu để trống mục đích mà đơn vị chưa khai MUA-HH → coi như nhập kho (như trước), không chặn.
  if (doc.purposeCode && (!md || !md.is_active || md.direction !== 'purchase')) loi.push(`Mục đích mua ${code} không có hoặc đã ngừng dùng (Tài khoản ngầm định ACC41)`);
  const khongQuaKho = Boolean(md && md.direction === 'purchase' && md.is_active && !md.to_stock);
  if (khongQuaKho && !md!.account_code) loi.push(`Mục đích "${md!.name}" chưa khai TK Nợ (Tài khoản ngầm định ACC41)`);
  /** TK Nợ của dòng không qua kho: TK kế toán sửa trên dòng, trống = TK của mục đích; undefined = dòng vào kho. */
  const tkDong = (l: { account?: string }): string | undefined => (khongQuaKho ? l.account?.trim() || md!.account_code || undefined : undefined);
  return { md, ten: md?.name ?? code, loi, khongQuaKho, tkDong };
}
