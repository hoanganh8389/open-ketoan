/**
 * PHASE-044 G08 — tờ khai khấu trừ thuế TNCN 05/KK-TNCN theo quý (mẫu TT 89/2026; bảng ánh xạ chỉ tiêu ở tài liệu nghiệp vụ lương mục 6.4,
 * Q1 chốt 15/12/2026). Hàm thuần: không chạm CSDL, không viết số tài khoản.
 *
 * Nguồn: dòng thuế của bảng lương / đợt thưởng đã ghi sổ có kỳ chi trong quý (như bảng kê NSU11). Quyết định 16/12/2026 (khanhtd):
 * - [16] cư trú có HĐLĐ = mọi người cư trú (lũy tiến và HĐ dưới 3 tháng), chỉ loại người không cư trú.
 * - [24] = phần tiền làm thêm / làm đêm cao hơn giờ thường đã miễn; [25]–[28] chưa chia (chờ kế toán). Ăn ca trong mức, thưởng loại
 *   không tính thuế không vào [24].
 * - [23], [36]–[41], [45] chưa có dữ liệu nguồn ⇒ 0. [14] (phân bổ chi nhánh khác tỉnh): `allocate05KK` cuối tệp (G09).
 * - Kiểm chặn: [16] ≤ [15]; [23] ≤ [20]; có thuế thì [42] < [29] và [42] < [32]. Số đã nộp 3335 trong quý thấp hơn [42] chỉ cảnh báo.
 */
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): chỉ tiêu 05/KK-TNCN, kiểm trước khi nộp, hạn nộp quý (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import type { TaxMethod } from './luong.js';

type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };
const vnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n);

/** Một dòng thuế đã khấu trừ (một nhân viên × một bảng / đợt). */
export type DeclRow = {
  employeeId: string; period: string; taxMethod: TaxMethod; taxableIncome: number; exemptOt: number; pit: number;
  deductions: { self: number; dependents: number; insurance: number };
  /** Hồ sơ cộng tác viên / thuê ngoài (không HĐLĐ, G21): có ở [15], không ở [16] (chốt 18/12/2026). */
  contractor?: boolean;
};

/** Số các chỉ tiêu; khoá `cNN` = chỉ tiêu [NN]. */
export type Figures = Record<
  'c15' | 'c16' | 'c17' | 'c18' | 'c19' | 'c20' | 'c21' | 'c22' | 'c23' | 'c24' | 'c29' | 'c30' | 'c31' | 'c32' | 'c33' | 'c34' | 'c35' | 'c36' | 'c42' | 'c43' | 'c44' | 'c45',
  number
>;

export const FIGURE_LABELS: [keyof Figures, string][] = [
  ['c15', 'Tổng số người lao động'], ['c16', 'Trong đó: cá nhân cư trú có hợp đồng lao động'],
  ['c17', 'Tổng số cá nhân đã khấu trừ thuế'], ['c18', 'Cá nhân cư trú'], ['c19', 'Cá nhân không cư trú'],
  ['c20', 'Tổng thu nhập chịu thuế đã trả cho cá nhân'], ['c21', 'Cá nhân cư trú'], ['c22', 'Cá nhân không cư trú'],
  ['c23', 'Phí bảo hiểm nhân thọ / không bắt buộc của DN bảo hiểm nước ngoài'],
  ['c24', 'Thu nhập được miễn (chưa chia [25]–[28])'],
  ['c29', 'Tổng thu nhập chịu thuế thuộc diện khấu trừ'], ['c30', 'Cá nhân cư trú'], ['c31', 'Cá nhân không cư trú'],
  ['c32', 'Tổng thu nhập tính thuế'], ['c33', 'Cá nhân cư trú'], ['c34', 'Cá nhân không cư trú'],
  ['c35', 'Thuế TNCN khấu trừ phát sinh trong kỳ'], ['c36', 'Thuế được miễn'],
  ['c42', 'Tổng thuế TNCN đã khấu trừ'], ['c43', 'Cá nhân cư trú'], ['c44', 'Cá nhân không cư trú'],
  ['c45', 'Thuế trên phí bảo hiểm nước ngoài'],
];

/**
 * Tính chỉ tiêu 05/KK của quý. Người cư trú / không cư trú theo cách khấu trừ của từng lần chi (`non_resident` = không cư trú).
 * Giảm trừ bản thân / người phụ thuộc mỗi tháng tính một lần (bảng lương và đợt thưởng cùng tháng mang cùng giảm trừ), như bảng kê.
 * Ví dụ: A cư trú 3 tháng × TNCT 41.260.000, thuế 274.260 / tháng; B cư trú thu nhập dưới mức giảm trừ ⇒ [15] = [16] = 2, [17] = [18] = 1,
 * [42] = 822.780 (tài liệu nghiệp vụ, mockup quý 1/2027).
 */
export function declare05KK(rows: DeclRow[]): Figures {
  type Acc = { res: boolean; staff: boolean; taxable: number; pit: number; exemptOt: number; ins: number; ded: Map<string, number> };
  const by = new Map<string, Acc>();
  for (const r of rows) {
    const k = `${r.employeeId}|${r.taxMethod === 'non_resident' ? 'n' : 'r'}`;
    const a = by.get(k) ?? { res: r.taxMethod !== 'non_resident', staff: !r.contractor, taxable: 0, pit: 0, exemptOt: 0, ins: 0, ded: new Map<string, number>() };
    a.taxable += r.taxableIncome;
    a.pit += r.pit;
    a.exemptOt += r.exemptOt;
    if (a.res) {
      a.ins += r.deductions.insurance;
      a.ded.set(r.period, Math.max(a.ded.get(r.period) ?? 0, r.deductions.self + r.deductions.dependents));
    }
    by.set(k, a);
  }
  const people = (f: (a: Acc) => boolean) => new Set([...by.entries()].filter(([, a]) => f(a)).map(([k]) => k.split('|')[0])).size;
  const sum = (f: (a: Acc) => boolean, v: (a: Acc) => number) => roundMoney([...by.values()].filter(f).reduce((s, a) => s + v(a), 0));
  const res = (a: Acc) => a.res;
  const non = (a: Acc) => !a.res;
  const withheld = (a: Acc) => roundMoney(a.pit) > 0;
  const assessable = (a: Acc) => (a.res ? Math.max(0, a.taxable - a.ins - [...a.ded.values()].reduce((s, x) => s + x, 0)) : a.taxable);
  const c18 = people((a) => res(a) && withheld(a));
  const c19 = people((a) => non(a) && withheld(a));
  const c21 = sum(res, (a) => a.taxable);
  const c22 = sum(non, (a) => a.taxable);
  const c30 = sum((a) => res(a) && withheld(a), (a) => a.taxable);
  const c31 = sum((a) => non(a) && withheld(a), (a) => a.taxable);
  const c33 = sum(res, assessable);
  const c34 = sum(non, assessable);
  const c43 = sum(res, (a) => a.pit);
  const c44 = sum(non, (a) => a.pit);
  const c35 = roundMoney(c43 + c44);
  const c36 = 0;
  return {
    // [2026-12-18 03:13 PM khanhtd] PHASE-044 — G18 / Q-QTT-1: [16] chỉ đếm người cư trú có HĐLĐ, cộng tác viên chỉ ở [15] (chốt 18/12) (đóng góp)
    c15: people(() => true), c16: people((a) => a.res && a.staff), c17: c18 + c19, c18, c19,
    c20: roundMoney(c21 + c22), c21, c22, c23: 0, c24: sum(() => true, (a) => a.exemptOt),
    c29: roundMoney(c30 + c31), c30, c31, c32: roundMoney(c33 + c34), c33, c34,
    c35, c36, c42: roundMoney(c35 - c36), c43, c44, c45: 0,
  };
}

/** Kiểm trước khi nộp (tài liệu nghiệp vụ mục 6.4, dòng cuối bảng ánh xạ). `paid` = số đã nộp 3335 (phiếu nộp thuế) của các kỳ trong quý. */
export function check05KK(f: Figures, paid: number): Finding[] {
  const out: Finding[] = [];
  const block = (code: string, title: string) => out.push({ code, title, level: 'block' });
  if (f.c16 > f.c15) block('NS_TK_C16', `[16] (${f.c16}) lớn hơn [15] (${f.c15})`);
  if (f.c23 > f.c20) block('NS_TK_C23', '[23] lớn hơn [20]');
  if (f.c42 > 0 && !(f.c42 < f.c29)) block('NS_TK_C29', '[42] phải nhỏ hơn [29] — kiểm lại thuế đã khấu trừ trên bảng lương');
  if (f.c42 > 0 && !(f.c42 < f.c32)) block('NS_TK_C32', '[42] phải nhỏ hơn [32] — kiểm lại thuế đã khấu trừ trên bảng lương');
  const left = roundMoney(f.c42 - paid);
  if (left > 0) out.push({ code: 'NS_TK_UNPAID', title: `Đã nộp thuế (3335) ${vnd(paid)} / ${vnd(f.c42)} đ — còn ${vnd(left)} đ chưa nộp`, level: 'warn' });
  return out;
}

/** Hạn nộp tờ khai quý: ngày cuối tháng đầu của quý sau (Q1 → 30/04). */
export function quarterDeadline(period: string): string {
  const m = /^(\d{4})-Q([1-4])$/.exec(period);
  if (!m) throw new Error(`Kỳ quý không hợp lệ: ${period}`);
  let y = Number(m[1]);
  let mo = Number(m[2]) * 3 + 1;
  if (mo > 12) { mo -= 12; y += 1; }
  return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
}

/** Quý chứa một kỳ tháng YYYY-MM. */
export const quarterOf = (month: string) => `${month.slice(0, 4)}-Q${Math.floor((Number(month.slice(5, 7)) - 1) / 3) + 1}`;

/** Các chỉ tiêu đổi so với lần nộp gần nhất (để biết cần khai bổ sung). */
export function changedFigures(now: Figures, last: Partial<Figures> | null): (keyof Figures)[] {
  if (!last) return [];
  return FIGURE_LABELS.map(([k]) => k).filter((k) => roundMoney(now[k]) !== roundMoney(Number(last[k] ?? 0)));
}

// [2026-12-18 08:38 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phân bổ thuế cho chi nhánh khác tỉnh, chỉ tiêu [14], phụ lục 05-1/PBT-KK-TNCN (đóng góp)

/** Thông tin chi nhánh dùng cho phụ lục: tỉnh lấy từ đơn vị BHXH mà chi nhánh thuộc (null = chưa gắn đơn vị). */
export type BranchTaxInfo = { code: string; name: string; taxCode: string; province: string | null; taxAuthority: string };
export type AllocationRow = { branchCode: string; name: string; taxCode: string; province: string; taxAuthority: string; pit: number };
export type Allocation = { rows: AllocationRow[]; hqPit: number; c14: boolean; findings: Finding[] };

/** So tỉnh không phân biệt hoa thường, dấu, tiền tố "tỉnh / thành phố / TP." (NT-NS-015 quy tắc 1). */
export function normProvince(s: string | null | undefined): string {
  const t = (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
  return t.replace(/^(tinh|thanh pho|tp\.?)\s*/, '').replace(/\s+/g, ' ').trim();
}

// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G09 / NT-NS-015: bảng in 05-1/PBT-KK-TNCN đủ cột [07]–[14], dòng đầu là trụ sở chính (đóng góp)
export type PbtRow = {
  stt: number; hq: boolean; branchCode: string; name: string; taxCode: string; province: string; taxAuthority: string;
  c10: number; c11: number; c12: number; c13: number; c14: number;
};

/**
 * Phụ lục 05-1/PBT-KK-TNCN theo mẫu TT 89/2026, chỉ lập khi [14] = có. Dòng 1 = trụ sở chính (gồm mọi chi nhánh cùng tỉnh trụ sở, chi nhánh chưa
 * biết tỉnh), rồi mỗi chi nhánh khác tỉnh có chi thu nhập trong quý một dòng (kể cả chưa phát sinh thuế).
 * [10] thu nhập chịu thuế, [11] phần của người có thuế khấu trừ trong quý (xét trên cả đơn vị nên Σ [10] = [20], Σ [11] = [29], Σ [14] = [42]),
 * [12] / [13] số người theo từng nơi — người nhận thu nhập ở hai nơi đếm ở cả hai.
 */
export function pbtForm(rows: (DeclRow & { runBranch: string })[], info: Map<string, BranchTaxInfo>, hq: { province: string; taxCode: string }): PbtRow[] {
  const home = normProvince(hq.province);
  const at = (code: string) => { const p = normProvince(info.get(code)?.province); return p && p !== home ? code : ''; };
  const who = (r: DeclRow) => `${r.employeeId}|${r.taxMethod === 'non_resident'}`;
  const pit = new Map<string, number>();
  for (const r of rows) pit.set(who(r), (pit.get(who(r)) ?? 0) + r.pit);
  const withheld = (r: DeclRow) => roundMoney(pit.get(who(r)) ?? 0) > 0;
  const people = (xs: DeclRow[]) => new Set(xs.map((r) => r.employeeId)).size;
  const sum = (xs: DeclRow[], v: (r: DeclRow) => number) => roundMoney(xs.reduce((s, r) => s + v(r), 0));
  const codes = ['', ...[...new Set(rows.map((r) => at(r.runBranch)))].filter(Boolean).sort((a, b) => a.localeCompare(b))];
  const hqAuthority = [...info.values()].find((b) => normProvince(b.province) === home && b.taxAuthority.trim())?.taxAuthority ?? '';
  return codes.map((code, i) => {
    const mine = rows.filter((r) => at(r.runBranch) === code);
    const taxed = mine.filter(withheld);
    const b = info.get(code);
    return {
      stt: i + 1, hq: !code, branchCode: code, name: code ? b!.name : 'Trụ sở chính', taxCode: code ? b!.taxCode : hq.taxCode,
      province: code ? b!.province! : hq.province, taxAuthority: code ? b!.taxAuthority : hqAuthority,
      c10: sum(mine, (r) => r.taxableIncome), c11: sum(taxed, (r) => r.taxableIncome), c12: people(mine), c13: people(taxed), c14: sum(mine, (r) => r.pit),
    };
  });
}

// [2026-12-21 08:20 PM khanhtd] PHASE-044 — G09 / NT-NS-015: kế toán chốt phụ lục phân bổ đổi mà [42] giữ nguyên vẫn khai bổ sung (đóng góp)
/** Chi nhánh có thuế phân bổ đổi (số thuế, tỉnh, hoặc thêm / bớt dòng) so với phụ lục đã nộp lần gần nhất. */
export function changedAllocation(now: readonly AllocationRow[], last: readonly AllocationRow[] | null | undefined): string[] {
  const key = (r: AllocationRow | undefined) => (r ? `${normProvince(r.province)}|${roundMoney(Number(r.pit))}` : '');
  const a = new Map(now.map((r) => [r.branchCode, r]));
  const b = new Map((last ?? []).map((r) => [r.branchCode, r]));
  return [...new Set([...a.keys(), ...b.keys()])].filter((c) => key(a.get(c)) !== key(b.get(c))).sort();
}

/**
 * Thuế đã khấu trừ theo chi nhánh của bảng (quy tắc 2) → mỗi chi nhánh khác tỉnh trụ sở một dòng; phần còn lại thuộc trụ sở
 * (Σ dòng + trụ sở = tổng thuế). Chặn / cảnh báo theo quy tắc 5, 6 (đề xuất, chờ kế toán xác nhận).
 */
export function allocate05KK(rows: { runBranch: string; pit: number }[], info: Map<string, BranchTaxInfo>, hqProvince: string): Allocation {
  const byBranch = new Map<string, number>();
  for (const r of rows) if (r.pit) byBranch.set(r.runBranch, roundMoney((byBranch.get(r.runBranch) ?? 0) + r.pit));
  const total = roundMoney([...byBranch.values()].reduce((a, b) => a + b, 0));
  const findings: Finding[] = [];
  const hq = normProvince(hqProvince);
  const taxed = [...byBranch.entries()].filter(([, pit]) => pit > 0).sort(([a], [b]) => a.localeCompare(b));
  if (!hq) {
    const provinces = new Set(taxed.map(([c]) => normProvince(info.get(c)?.province)).filter(Boolean));
    if (provinces.size >= 2) {
      findings.push({ field: 'taxHqProvince', code: 'NS_TK_PBT_HQ', level: 'block', title: 'Chi nhánh có thuế thuộc từ hai tỉnh trở lên mà chưa khai tỉnh trụ sở — khai ở NSU09 Cài đặt, nhóm "Tờ khai 05/KK-TNCN — chi nhánh khác tỉnh"' });
    }
    return { rows: [], hqPit: total, c14: false, findings };
  }
  const out: AllocationRow[] = [];
  for (const [code, pit] of taxed) {
    const b = info.get(code);
    if (!b || !normProvince(b.province)) {
      findings.push({ code: 'NS_TK_PBT_PROVINCE', level: 'block', title: `Chi nhánh ${code} có thuế ${vnd(pit)} đ nhưng chưa gắn đơn vị BHXH nên chưa biết tỉnh — gắn chi nhánh vào đơn vị ở NSU17` });
      continue;
    }
    if (normProvince(b.province) === hq) continue;
    out.push({ branchCode: code, name: b.name, taxCode: b.taxCode, province: b.province!, taxAuthority: b.taxAuthority, pit });
    if (!b.taxCode.trim()) findings.push({ code: 'NS_TK_PBT_TAXCODE', level: 'warn', title: `Chi nhánh ${code} (${b.province}) chưa có mã số thuế trong danh mục chi nhánh — điền tay trên phụ lục khi nộp` });
    if (!b.taxAuthority.trim()) findings.push({ code: 'NS_TK_PBT_AUTHORITY', level: 'warn', title: `Tỉnh ${b.province} chưa khai cơ quan thuế quản lý ở đơn vị BHXH (NSU17) — điền tay trên phụ lục khi nộp` });
  }
  const allocated = roundMoney(out.reduce((a, r) => a + r.pit, 0));
  return { rows: out, hqPit: roundMoney(total - allocated), c14: out.length > 0, findings };
}
