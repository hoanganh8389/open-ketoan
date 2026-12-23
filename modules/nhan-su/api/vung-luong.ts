/** Vùng lương của hồ sơ theo danh mục vùng (PHASE-044 G14, NT-NS-002). Không import service.ts (service gọi vào đây khi lưu hồ sơ). */
// [2026-12-17 11:55 AM khanhtd] PHASE-044 — G14 / NT-NS-002: hồ sơ chọn mục vùng → vùng pháp lý theo mục (đóng góp)
import { Errors, sql } from '@bizcity/module-sdk';
import type { Tx } from './store.js';
import { fmt } from './domain/rules.js';
import { zoneByCode, zoneById } from './store-vh.js';

const oneBlock = (field: string, code: string, title: string) => Errors.validation(title, { findings: [{ field, code, title, level: 'block' }] });

/**
 * Vùng của hồ sơ khi lưu: có mã mục → vùng pháp lý theo mục (mục ngừng dùng chỉ được giữ nếu hồ sơ đã gắn sẵn);
 * chuỗi rỗng / null → bỏ gắn, giữ vùng I–IV chọn trực tiếp; không gửi (undefined) → giữ mục đang gắn (nếu có).
 * Trả id mục (null = không gắn) và vùng pháp lý.
 */
export async function resolveZone(tx: Tx, code: string | null | undefined, region: number, currentZoneId: string | null): Promise<{ zoneId: string | null; region: number }> {
  if (code === undefined) {
    const cur = currentZoneId ? await zoneById(tx, currentZoneId) : null;
    return cur ? { zoneId: cur.id, region: cur.legal_region } : { zoneId: null, region };
  }
  const c = code?.trim();
  if (!c) return { zoneId: null, region };
  const z = await zoneByCode(tx, c);
  if (!z) throw oneBlock('wageZoneCode', 'NS_NV_ZONE_UNKNOWN', `Không có vùng ${c} trong danh mục vùng lương (NSU09)`);
  if (!z.is_active && z.id !== currentZoneId) throw oneBlock('wageZoneCode', 'NS_NV_ZONE_INACTIVE', `Vùng ${z.code} đang ngừng dùng — chọn vùng khác`);
  return { zoneId: z.id, region: z.legal_region };
}

// [2026-12-21 08:20 PM khanhtd] PHASE-044 — G14 / NT-NS-002: kế toán chốt chặn đổi vùng khi hợp đồng thấp hơn lương tối thiểu vùng mới (đóng góp)
/** Lương tối thiểu tháng của bốn vùng (chỉ số 0 = vùng I); null = thư viện tham số chưa có giá trị. */
export type RegionWages = (number | null)[];

/**
 * Chặn đổi sang vùng `region` khi còn hợp đồng đang hiệu lực thấp hơn lương tối thiểu vùng đó: sửa / ký lại hợp đồng trước rồi mới đổi vùng.
 * So như lúc duyệt hợp đồng: hợp đồng net có đóng BH so lương đóng BH, còn lại so lương cơ bản. `field` = ô vùng trên màn.
 */
export async function assertRegionWage(tx: Tx, who: { employeeId: string } | { zoneId: string }, region: number, wages: RegionWages, today: string, field: string): Promise<void> {
  const min = wages[region - 1];
  if (min === null || min === undefined) throw oneBlock(field, 'NS_LIB_PARAM_MISSING', `Thư viện tham số pháp lý chưa có lương tối thiểu vùng ${region} tại ngày ${today}, kiểm tra ở Kho thư viện (HT14)`);
  const rows = (await sql<{ code: string; contract_no: string; wage: string }>`
    SELECT x.code, x.contract_no, x.wage::text FROM (
      SELECT e.code, c.contract_no, CASE WHEN c.salary_type = 'net' AND c.insured THEN COALESCE(c.ins_salary, 0) ELSE c.base_salary END AS wage
        FROM mod_nhan_su.contracts c JOIN mod_nhan_su.employees e ON e.id = c.employee_id
       WHERE c.status = 'running' AND COALESCE(c.end_date, '9999-12-31'::date) >= ${today}::date
         AND ${'zoneId' in who ? sql`e.wage_zone_id = ${who.zoneId}::bigint AND e.is_active AND e.wage_region <> ${region}` : sql`e.id = ${who.employeeId}::bigint`}) x
     WHERE x.wage < ${min} ORDER BY x.code, x.contract_no`.execute(tx)).rows;
  if (!rows.length) return;
  const list = rows.slice(0, 10).map((r) => `${r.code} (${r.contract_no}: ${fmt(Number(r.wage))})`).join(', ');
  throw oneBlock(field, 'NS_VUNG_BELOW_MIN', `${rows.length} hợp đồng thấp hơn lương tối thiểu vùng mới ${fmt(min)}: ${list}${rows.length > 10 ? '…' : ''}. Ký lại hợp đồng rồi mới đổi vùng`);
}
