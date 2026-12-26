// @bizcity-layer M data/masterdata
// [2026-12-26 09:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: chi nhánh có từ 2 kho đang dùng phải có kho mặc định (kho bán của máy bán) (đóng góp)
/**
 * Luật kho mặc định của chi nhánh (NT-BH-149): sau khi ghi, chi nhánh có ≥ 2 kho đang dùng phải có ít nhất một kho mặc định đang dùng.
 * Không có thì kho bán của máy bán rỗng và tồn bán không lọc theo kho (cộng cả kho quà, kho lỗi). Một kho đang dùng thì không bắt buộc:
 * máy bán lấy kho duy nhất đó. Hàm thuần `defaultWarehouseProblem` + `assertBranchHasDefault` chạy trong giao dịch ghi kho.
 */
import { Errors } from '../../core/errors.js';
import type { Db } from '../../db/client.js';

export type BranchWarehouse = { code: string; is_active: boolean; is_default: boolean };

/** Câu báo khi chi nhánh có ≥ 2 kho đang dùng mà không có kho mặc định đang dùng; ổn → null. */
export function defaultWarehouseProblem(branchCode: string, rows: readonly BranchWarehouse[]): string | null {
  const active = rows.filter((w) => w.is_active);
  if (active.length < 2 || active.some((w) => w.is_default)) return null;
  const list = active.map((w) => w.code).sort();
  return `Chi nhánh ${branchCode} sẽ có ${list.length} kho đang dùng (${list.join(', ')}) nhưng không có kho mặc định — tích "Mặc định" cho kho bán của chi nhánh (kho máy bán trừ tồn) rồi lưu lại`;
}

/** Kho của chi nhánh (theo id) trong giao dịch đang ghi. */
export async function branchWarehouses(trx: Db, tenantId: string, branchId: string): Promise<{ branchCode: string; rows: BranchWarehouse[] }> {
  const b = await trx.selectFrom('branches').select('code').where('tenant_id', '=', tenantId).where('id', '=', branchId).executeTakeFirst();
  const rows = await trx.selectFrom('warehouses').select(['code', 'is_active', 'is_default'])
    .where('tenant_id', '=', tenantId).where('branch_id', '=', branchId).execute();
  return { branchCode: b?.code ?? branchId, rows };
}

/** Chặn (400) khi sau thay đổi chi nhánh có ≥ 2 kho đang dùng mà không có kho mặc định. Gọi sau lệnh ghi, trong cùng giao dịch. */
export async function assertBranchHasDefault(trx: Db, tenantId: string, branchId: string): Promise<void> {
  const { branchCode, rows } = await branchWarehouses(trx, tenantId, branchId);
  const problem = defaultWarehouseProblem(branchCode, rows);
  if (problem) throw Errors.validation(problem);
}
