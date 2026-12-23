/**
 * Chia chi phí lương nhân viên luân chuyển khi ghi sổ bảng lương tháng (PHASE-044 G19, NT-NS-013): đọc ngày công của bảng công đã chốt,
 * tính phần chuyển sang cửa hàng được hỗ trợ, dựng cặp phiếu kế toán gửi kèm bảng lương. Không viết số tài khoản (lý do ở cài đặt NSU09).
 */
// [2026-12-18 03:47 PM khanhtd] PHASE-044 — G19 / NT-NS-013: phiếu chuyển chi phí lương sang cửa hàng được hỗ trợ, gửi kèm bảng lương tháng (đóng góp)
import { DEFAULT_SHARE_MIN_HOURS, branchPartnerCode, buildSplitDocs, checkSplitPosting, splitCosts, splitDocKey, type SplitRow, type SplitSettings } from './domain/chia-chi-phi.js';
import type { LineResult } from './domain/so-sach.js';
import { throwIfBlocked } from './service.js';
import { activePartners, postedSplitBranches, splitDaysOf, splitVersions } from './store-chia.js';
import type { RunRow, Tx, postingLines } from './store.js';

type PostingRow = Awaited<ReturnType<typeof postingLines>>[number];

/** Giờ làm mỗi ngày của căn cứ bảng lương (ngày không xếp ca); căn cứ cũ thiếu thì 8. */
const hoursPerDayOf = (run: RunRow) => Number((run.params as { params?: Record<string, number> })?.params?.GIO_LAM_VIEC_NGAY) || 8;

/** Chi phí lương của một dòng = tổng thu nhập + BHXH, BHYT, BHTN, KPCĐ doanh nghiệp đóng (quyết định 18/12). */
const insCost = (r: LineResult) => r.employerIns.bhxh + r.employerIns.bhyt + r.employerIns.bhtn + r.employerIns.kpcd;
export const lineCost = (r: LineResult) => r.gross + insCost(r);
/** Ngưỡng giờ lưu cùng căn cứ lúc tính bảng (cài đặt cost_split_min_hours); bảng tính trước khi có ngưỡng thì dùng mặc định. */
const minHoursOf = (run: RunRow) => (run.params as { splitMinHours?: number })?.splitMinHours ?? DEFAULT_SHARE_MIN_HOURS;

/** Ngày công + chi phí của các dòng có trong bảng công, tính phần chia theo cửa hàng. */
async function splitOf(tx: Tx, run: RunRow, lines: PostingRow[]) {
  if (run.kind !== 'salary' || !run.timesheet_id) return { rows: [] as SplitRow[], findings: [] as ReturnType<typeof splitCosts>['findings'] };
  const days = await splitDaysOf(tx, run.timesheet_id);
  return splitCosts(lines.filter((l) => days.has(l.employee_id)).map((l) => ({
    employeeId: l.employee_id, employeeCode: l.employee_code, costGroup: l.cost_group, cost: lineCost(l.result as unknown as LineResult), insCost: insCost(l.result as unknown as LineResult), days: days.get(l.employee_id)!,
  })), run.branch_code, hoursPerDayOf(run), minHoursOf(run));
}

/** Nhân viên có giờ hỗ trợ cửa hàng khác mà chi phí không được chia (ngoài nhóm bán hàng, dưới ngưỡng giờ) — báo ở chi tiết bảng lương, không chặn. */
// [2026-12-21 08:41 AM khanhtd] PHASE-044 — G19 / NT-NS-013: báo trên màn trường hợp có giờ HT nhưng không chia (đóng góp)
export const costSplitNotes = async (tx: Tx, run: RunRow, lines: PostingRow[]) => (await splitOf(tx, run, lines)).findings.map((f) => f.title);

export async function costSplitDocs(tx: Tx, run: RunRow, lines: PostingRow[], s: SplitSettings, docDate: string) {
  const none = { rows: [] as SplitRow[], docs: [] as ReturnType<typeof buildSplitDocs>, versions: new Map<string, number>() };
  const { rows } = await splitOf(tx, run, lines);
  if (!rows.length) return none;
  const partners = await activePartners(tx, [...new Set([run.branch_code, ...rows.map((r) => r.toBranch)])].map(branchPartnerCode));
  throwIfBlocked('Chưa ghi sổ được phần chi phí nhân viên hỗ trợ cửa hàng khác — xem các mục được đánh dấu', checkSplitPosting(rows, run.branch_code, s, partners));
  const versions = await splitVersions(tx, run.id);
  for (const to of new Set(rows.map((r) => r.toBranch))) if (!versions.has(to)) versions.set(to, 1);
  return { rows, docs: buildSplitDocs(rows, { runId: run.id, period: run.period, home: run.branch_code, docDate, version: 1, versions }, s), versions };
}

/** Khoá chứng từ của các cặp phiếu chuyển chi phí còn hiệu lực — huỷ khi bỏ ghi sổ bảng lương. */
export async function costSplitKeys(tx: Tx, runId: string): Promise<string[]> {
  return (await postedSplitBranches(tx, runId)).flatMap((to) => [splitDocKey(runId, to, 'out'), splitDocKey(runId, to, 'in')]);
}
