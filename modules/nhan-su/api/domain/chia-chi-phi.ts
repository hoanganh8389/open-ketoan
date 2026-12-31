/**
 * Chia chi phí lương nhân viên luân chuyển theo giờ công từng cửa hàng (PHASE-044 G19, NT-NS-013, chốt 18/12/2026) — hàm thuần, không chạm CSDL,
 * không viết số tài khoản.
 *
 * - Giờ công một ngày = giờ của ca xếp ngày đó (ngày không xếp ca: giờ làm mỗi ngày của chính sách) × phần đi làm của mã:
 *   X, HT đủ ca; X/2 nửa ca; ngày có nửa ngày (`halfCode`) thì mã chính và mã nửa ngày mỗi bên một nửa (như bảng công tính công).
 *   Giờ làm thêm của ngày HT tính cho cửa hàng được hỗ trợ, ngày khác cho cửa hàng nhà. Phép, lễ, ốm… không có giờ làm → không đổi tỉ lệ.
 * - Ngày / nửa ngày HT không ghi cửa hàng (dữ liệu trước G19) hoặc ghi chính chi nhánh nhà → tính về cửa hàng nhà.
 * - Chi phí chia = tổng thu nhập + BH, KPCĐ doanh nghiệp đóng của dòng bảng lương; phần cửa hàng B = roundMoney(chi phí × giờ ở B / tổng giờ),
 *   phần lẻ ở cửa hàng nhà. Tổng giờ hỗ trợ một cửa hàng trong tháng dưới ngưỡng (mặc định 4 giờ = nửa công) thì không chia, chi phí ở nhà.
 *   Số chuyển tách hai phần: BH, KPCĐ doanh nghiệp đóng (cùng tỉ lệ giờ) và lương (phần còn lại), mỗi phần một lý do. Chỉ nhân viên nhóm chi phí bán hàng (641) được chia; nhóm khác có giờ HT thì cảnh báo, không chia.
 * - Ghi sổ: mỗi cửa hàng nhận một cặp phiếu kế toán — tại cửa hàng nhà lý do "chuyển đi" (Nợ phải thu nội bộ / Có chi phí lương),
 *   tại cửa hàng nhận lý do "nhận về" (Nợ chi phí lương / Có phải trả nội bộ); đối tượng là chi nhánh kia (mã `CN-<mã chi nhánh>` của sổ).
 * Ví dụ: 26 ngày X ca 8 giờ ở CN01 + 6 ngày HT ở CN02, chi phí 10.400.000 ⇒ tổng 208 + 48 = 256 giờ, CN02 nhận 10.400.000 × 48 / 256 = 1.950.000.
 */
// [2026-12-18 03:41 PM khanhtd] PHASE-044 — G19 / NT-NS-013: giờ công theo cửa hàng, chia chi phí, phiếu chuyển chi phí nội bộ (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import type { DayCode, HalfCode } from './cham-cong.js';
import type { CostGroup, Finding } from './so-sach.js';

// [2026-12-21 07:53 PM khanhtd] PHASE-044 — G19 / NT-NS-013: phần BH doanh nghiệp đóng đi lý do riêng; dưới ngưỡng giờ thì không chia (kế toán trả lời 21/12) (đóng góp)
/** Số giờ hỗ trợ tối thiểu trong tháng ở một cửa hàng để chia khi chưa cài (4 giờ = nửa công). */
export const DEFAULT_SHARE_MIN_HOURS = 4;

export type SplitDay = { code: DayCode; halfCode: HalfCode | null; shiftHours: number | null; otHours: number; supportBranch: string | null; /** Giờ làm của ngày G (làm theo giờ). */ workHours?: number };

/** Phần đi làm (theo ca) của một mã công. */
const WORK_UNIT: Partial<Record<DayCode | HalfCode, number>> = { X: 1, HT: 1, 'X/2': 0.5 };
const r2 = (h: number) => Math.round(h * 100) / 100;

/** Giờ công theo cửa hàng của các ngày một nhân viên (khoá = mã chi nhánh). */
export function hoursByBranch(days: SplitDay[], home: string, hoursPerDay: number): Map<string, number> {
  const out = new Map<string, number>();
  const add = (b: string, h: number) => { if (h > 0) out.set(b, r2((out.get(b) ?? 0) + h)); };
  for (const d of days) {
    const unit = d.shiftHours ?? hoursPerDay;
    const away = d.supportBranch && d.supportBranch !== home ? d.supportBranch : home;
    const at = (c: DayCode | HalfCode) => (c === 'HT' ? away : home);
    const w = d.halfCode ? 0.5 : 1;
    add(at(d.code), (WORK_UNIT[d.code] ?? 0) * w * unit);
    if (d.halfCode) add(at(d.halfCode), (WORK_UNIT[d.halfCode] ?? 0) * 0.5 * unit);
    // [2026-12-30 09:19 AM khanhtd] PHASE-044 — ngày G: giờ làm thật tính ở cửa hàng nhà (đóng góp)
    if (d.code === 'G') add(home, d.workHours ?? 0);
    add(d.code === 'HT' ? away : home, d.otHours);
  }
  return out;
}

export type SplitLine = { employeeId: string; employeeCode: string; costGroup: CostGroup; cost: number; /** Phần BH, KPCĐ doanh nghiệp đóng nằm trong `cost`. */ insCost: number; days: SplitDay[] };
export type SplitRow = { employeeId: string; employeeCode: string; toBranch: string; hours: number; totalHours: number; cost: number; amount: number; /** Phần BH, KPCĐ nằm trong `amount`. */ insAmount: number };

/**
 * Phần chi phí chuyển sang từng cửa hàng khác: `roundMoney`(chi phí × giờ ở cửa hàng đó / tổng giờ); phần lẻ ở cửa hàng nhà (NT-NS-013 quy tắc 6),
 * nên không dùng `allocate` (dư lớn nhất có thể dồn đồng lẻ sang cửa hàng nhận). Tổng các phần + phần ở nhà = đúng chi phí của dòng.
 */
export function splitCosts(lines: SplitLine[], home: string, hoursPerDay: number, minHours = DEFAULT_SHARE_MIN_HOURS): { rows: SplitRow[]; findings: Finding[] } {
  const rows: SplitRow[] = [];
  const findings: Finding[] = [];
  for (const l of lines) {
    const by = hoursByBranch(l.days, home, hoursPerDay);
    const away = [...by].filter(([b]) => b !== home).sort(([a], [b]) => a.localeCompare(b));
    if (!away.length) continue;
    if (l.costGroup !== 'selling') {
      findings.push({ field: 'lines', code: 'NS_CHIA_GROUP', title: `${l.employeeCode} có giờ hỗ trợ cửa hàng khác nhưng không thuộc nhóm chi phí bán hàng — không chia chi phí (chỉ chia 641)`, level: 'warn' });
      continue;
    }
    const total = r2([...by.values()].reduce((s, h) => s + h, 0));
    for (const [b, h] of away) {
      if (h < minHours) {
        findings.push({ field: 'lines', code: 'NS_CHIA_MIN_HOURS', title: `${l.employeeCode} hỗ trợ ${b} ${h} giờ trong tháng, dưới ngưỡng ${minHours} giờ — không chia chi phí, để ở cửa hàng nhà`, level: 'warn' });
        continue;
      }
      const amount = roundMoney((l.cost * h) / total);
      if (amount > 0) rows.push({ employeeId: l.employeeId, employeeCode: l.employeeCode, toBranch: b, hours: h, totalHours: total, cost: l.cost, amount, insAmount: roundMoney((l.insCost * h) / total) });
    }
  }
  return { rows, findings };
}

/**
 * Kiểm ô "cửa hàng được hỗ trợ" của một ngày công (`NS_CC_…`) hoặc một đơn hỗ trợ (`NS_DT_…`): chỉ ngày / đơn HT mới ghi; phải là chi nhánh
 * đang dùng khác chi nhánh nhà. Để trống vẫn được — giờ hỗ trợ khi đó tính cho cửa hàng nhà.
 */
export function checkSupportBranch(isSupport: boolean, supportBranch: string | null | undefined, home: string, branches: Set<string>, field: string, prefix: 'NS_CC' | 'NS_DT'): Finding[] {
  if (!supportBranch) return [];
  const f = (code: string, title: string): Finding[] => [{ field, code: `${prefix}_${code}`, title, level: 'block' }];
  if (!isSupport) return f('SUPPORT_NOT_HT', 'Chỉ ngày / đơn hỗ trợ cửa hàng khác (HT) mới ghi cửa hàng được hỗ trợ — bỏ trống ô này');
  if (supportBranch === home) return f('SUPPORT_SAME', `Cửa hàng được hỗ trợ phải khác chi nhánh nhà ${home} — làm tại nhà thì chấm X`);
  if (!branches.has(supportBranch)) return f('SUPPORT_BRANCH', `Không có chi nhánh ${supportBranch} đang dùng — chọn lại cửa hàng được hỗ trợ`);
  return [];
}

/** Lý do chuyển đi / nhận về của phần lương và của phần BH, KPCĐ doanh nghiệp đóng. */
export type SplitSettings = { reasonOut: string | null; reasonIn: string | null; reasonInsOut: string | null; reasonInsIn: string | null };

/** Lý do chưa khai, đối tượng chi nhánh chưa có ở danh mục đối tượng → chặn (không tự tạo đối tượng). */
export function checkSplitPosting(rows: SplitRow[], home: string, s: SplitSettings, knownPartners: Set<string>): Finding[] {
  if (!rows.length) return [];
  const f: Finding[] = [];
  if (!s.reasonOut) f.push({ field: 'settings.reasonCostSplitOut', code: 'NS_CHIA_REASON_MISSING', title: 'Có nhân viên hỗ trợ cửa hàng khác mà chưa khai lý do chuyển chi phí đi (Nợ phải thu nội bộ 13681 / Có chi phí lương 64111) — khai ở Cài đặt nhân sự – lương (NSU09)', level: 'block' });
  if (!s.reasonIn) f.push({ field: 'settings.reasonCostSplitIn', code: 'NS_CHIA_REASON_MISSING', title: 'Có nhân viên hỗ trợ cửa hàng khác mà chưa khai lý do nhận chi phí về (Nợ chi phí lương 64111 / Có phải trả nội bộ 33681) — khai ở Cài đặt nhân sự – lương (NSU09)', level: 'block' });
  if (rows.some((r) => r.insAmount > 0)) {
    if (!s.reasonInsOut) f.push({ field: 'settings.reasonCostSplitInsOut', code: 'NS_CHIA_REASON_MISSING', title: 'Chưa khai lý do chuyển phần BH doanh nghiệp đóng đi (Nợ phải thu nội bộ 13681 / Có chi phí BH 64112) — khai ở Cài đặt nhân sự – lương (NSU09)', level: 'block' });
    if (!s.reasonInsIn) f.push({ field: 'settings.reasonCostSplitInsIn', code: 'NS_CHIA_REASON_MISSING', title: 'Chưa khai lý do nhận phần BH doanh nghiệp đóng về (Nợ chi phí BH 64112 / Có phải trả nội bộ 33681) — khai ở Cài đặt nhân sự – lương (NSU09)', level: 'block' });
  }
  for (const b of new Set([home, ...rows.map((x) => x.toBranch)])) {
    if (!knownPartners.has(branchPartnerCode(b))) {
      f.push({ field: 'lines', code: 'NS_CHIA_BRANCH_PARTNER', title: `Danh mục đối tượng chưa có đối tượng nội bộ ${branchPartnerCode(b)} của chi nhánh ${b} (sổ tự lập khi có phiếu chuyển tiền giữa hai chi nhánh) — thêm đối tượng loại Nội bộ mã ${branchPartnerCode(b)} rồi ghi sổ lại`, level: 'block' });
    }
  }
  return f;
}

/** Mã đối tượng nội bộ đại diện một chi nhánh trong sổ (Kernel `branchPartnerId`). */
export const branchPartnerCode = (branch: string) => `CN-${branch}`;
export const splitDocKey = (runId: string, toBranch: string, side: 'out' | 'in') => `nhan-su:chia-cp:${runId}:${toBranch}:${side}`.slice(0, 160);
export const splitDocNo = (period: string, home: string, toBranch: string, side: 'out' | 'in') => `CCP-${period}-${side === 'out' ? home : toBranch}-${side === 'out' ? toBranch : home}`.slice(0, 64);

/** Phiếu kế toán chuyển chi phí: theo từng cửa hàng nhận, một phiếu ở nhà (chuyển đi) và một phiếu ở cửa hàng nhận (nhận về); mỗi nhân viên một dòng lương, một dòng BH. */
export function buildSplitDocs(rows: SplitRow[], src: { runId: string; period: string; home: string; docDate: string; version: number; versions?: Map<string, number> }, s: SplitSettings) {
  const by = new Map<string, SplitRow[]>();
  for (const r of rows) by.set(r.toBranch, [...(by.get(r.toBranch) ?? []), r]);
  const docs = [];
  for (const [to, list] of [...by].sort(([a], [b]) => a.localeCompare(b))) {
    const total = list.reduce((a, r) => a + r.amount, 0);
    for (const side of ['out', 'in'] as const) {
      const branchCode = side === 'out' ? src.home : to;
      const partnerCode = branchPartnerCode(side === 'out' ? to : src.home);
      const what = side === 'out' ? `Chuyển chi phí lương kỳ ${src.period} sang ${to}` : `Nhận chi phí lương kỳ ${src.period} từ ${src.home}`;
      docs.push({
        docType: 'manual_journal' as const, docKey: splitDocKey(src.runId, to, side), version: src.versions?.get(to) ?? src.version, branchCode,
        docNo: splitDocNo(src.period, src.home, to, side), docDate: src.docDate, description: `${what} (nhân viên luân chuyển theo giờ công)`, sourceSystem: 'nhan-su',
        lines: list.flatMap((r, k) => [
          { part: '', amount: r.amount - r.insAmount, reason: side === 'out' ? s.reasonOut : s.reasonIn, what: 'lương' },
          { part: 'BH', amount: r.insAmount, reason: side === 'out' ? s.reasonInsOut : s.reasonInsIn, what: 'BH, KPCĐ doanh nghiệp đóng' },
        ].filter((x) => x.amount > 0).map((x) => ({
          lineKey: `L${k + 1}${x.part}-${r.employeeCode}`.slice(0, 64), reasonCode: x.reason!, amount: x.amount, partnerCode,
          description: `${r.employeeCode}: ${x.what}, ${r.hours} / ${r.totalHours} giờ`,
        }))),
        totals: { total },
      });
    }
  }
  return docs;
}
