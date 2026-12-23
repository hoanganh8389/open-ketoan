/**
 * PHASE-044 G04 — bảng in D02-LT đúng cột của mẫu (QĐ 366/QĐ-BHXH ngày 29/4/2026: tổng hợp danh sách lao động tham gia BHXH, BHYT, BHTN).
 * Hàm thuần: nhận dòng biến động (`d02Changes`, truy đóng) + hợp đồng + hồ sơ, trả giá trị từng cột (A)…(19). Ánh xạ đề xuất, chờ kế toán xác nhận.
 *
 * - (4) tiền lương = lương cơ bản của hợp đồng (HĐ net: lương đóng BH); (9) = phụ cấp tính đóng BH. Dòng truy đóng chỉ biết tổng mức ⇒ ghi cả vào (4).
 * - (10) / (11) / (12): không xác định thời hạn / xác định thời hạn / thử việc (thoả thuận khác). (13): ngày hiệu lực HĐ, dòng giảm để trống.
 * - (14) tháng áp dụng; (15) chỉ ghi ở dòng truy đóng (một tháng gốc một dòng).
 * - (5)–(8) để trống vì đơn vị không trả lương theo hệ số nhà nước (kế toán chốt 21/12/2026); (16) nơi KCB, (17) hình thức nhận kết quả: phần mềm chưa có dữ liệu ⇒ trống, điền tay.
 */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G04 / NT-NS-001: cột mẫu D02-LT (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import type { D02Kind } from './bao-hiem.js';
import type { ContractKind } from './rules.js';

export type D02Source = {
  employeeId: string; employeeCode: string; employeeName: string; socialInsuranceNo: string | null; kind: D02Kind; reason: string; from: string;
  oldWage: number | null; newWage: number | null; contractNo: string;
  /** Dòng truy đóng BH của một tháng gốc. */
  back?: boolean;
};
export type D02Contract = { contractNo: string; kind: ContractKind; startDate: string; base: number; allowance: number };
export type D02Person = { birthDate: string | null; jobTitle: string | null; contracts: readonly D02Contract[] };

export type D02FormRow = {
  stt: number; employeeId: string; employeeCode: string; kind: D02Kind; name: string; insNo: string; birthDate: string | null; jobTitle: string;
  wage: number | null; allowance: number | null; indefinite: boolean; fixedTerm: boolean; otherContract: boolean; effectiveOn: string | null;
  fromMonth: string; toMonth: string; note: string;
};

const thang = (day: string) => `${day.slice(5, 7)}/${day.slice(0, 4)}`;

export function d02Form(items: readonly D02Source[], people: ReadonlyMap<string, D02Person>): D02FormRow[] {
  return items.map((r, i) => {
    const p = people.get(r.employeeId);
    const c = p?.contracts.find((x) => x.contractNo === r.contractNo) ?? null;
    const split = !r.back && c !== null;
    return {
      stt: i + 1, employeeId: r.employeeId, employeeCode: r.employeeCode, kind: r.kind, name: r.employeeName, insNo: r.socialInsuranceNo ?? '',
      birthDate: p?.birthDate ?? null, jobTitle: p?.jobTitle ?? '',
      wage: split ? roundMoney(c.base) : (r.newWage ?? r.oldWage), allowance: split ? roundMoney(c.allowance) : null,
      indefinite: c?.kind === 'indefinite', fixedTerm: c?.kind === 'fixed_term', otherContract: c?.kind === 'probation',
      effectiveOn: r.kind === 'giam' ? null : (c?.startDate ?? null),
      fromMonth: thang(r.from), toMonth: r.back ? thang(r.from) : '', note: r.reason,
    };
  });
}
