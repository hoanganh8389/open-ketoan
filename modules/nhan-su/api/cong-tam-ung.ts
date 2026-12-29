/**
 * Công làm căn cứ trần tạm ứng của một chi nhánh trong kỳ (PHASE-044 G07, NT-NS-001).
 *
 * - Có bảng công (đang mở hay đã chốt) → công hưởng lương tới ngày chi theo bảng công.
 * - Chưa có bảng công → công nhập tay ở bảng lương nháp của kỳ (NSU04), sau khi người lập đã bấm Tính lại. Số nhập có thể là công cả tháng,
 *   nên không tính quá số ngày làm việc (trừ Chủ nhật và ngày lễ, Tết khai ở NSU09 — E3) từ đầu kỳ tới ngày chi.
 * - Không có cả hai → null, nơi gọi chặn.
 */
// [2026-12-21 07:52 PM khanhtd] PHASE-044 — G07 / NT-NS-001: chưa có bảng công thì tạm ứng theo công nhập tay ở bảng lương nháp (kế toán trả lời 21/12) (đóng góp)
import { workedUntil } from './cham-cong.js';
import type { LineInput } from './bang-luong.js';
import { enteredDaysUntil } from './domain/tam-ung.js';
import { getRun, openRun, runLines, type Tx } from './store.js';

export type AdvanceBasis = { standardDays: number; byEmp: Map<string, number>; manual: boolean };

export async function advanceBasis(tx: Tx, period: string, branchCode: string, payDate: string, holidays: readonly string[] = []): Promise<AdvanceBasis | null> {
  const sheet = await workedUntil(tx, period, branchCode, payDate);
  if (sheet) return { ...sheet, manual: false };
  const open = await openRun(tx, period, branchCode);
  const run = open ? await getRun(tx, open.id) : null;
  if (!run || run.status !== 'draft') return null;
  const entered = (await runLines(tx, run.id)).map((l) => ({ id: l.employee_id, input: l.inputs as LineInput })).filter((l) => l.input.daysEntered);
  if (!entered.length) return null;
  return { standardDays: Number(run.standard_days), manual: true, byEmp: new Map(entered.map((l) => [l.id, enteredDaysUntil(period, Number(l.input.paidDays), payDate, holidays)])) };
}
