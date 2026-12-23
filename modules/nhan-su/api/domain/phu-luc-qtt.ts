/**
 * PHASE-044 G18 — ba phụ lục của tờ khai quyết toán năm 05/QTT-TNCN (Thông tư 89/2026/TT-BTC): 05-1/BK-QTT (cá nhân cư trú có HĐLĐ từ 3 tháng),
 * 05-2/BK-QTT (cư trú không HĐLĐ hoặc HĐ dưới 3 tháng, và không cư trú), 05-3/BK-QTT (người phụ thuộc). Hàm thuần, không chạm CSDL.
 * Tên trường `cNN` = chỉ tiêu [NN] của phụ lục. Ánh xạ đề xuất theo NT-NS-012 mục 8, chờ kế toán xác nhận.
 *
 * - Phân bảng theo cách khấu trừ của từng lần chi: lũy tiến → 05-1; vãng lai 10%, không cư trú 20% → 05-2. Người có cả hai cách: đã uỷ quyền
 *   quyết toán thì cả năm ở 05-1, chưa uỷ quyền thì có ở cả hai bảng (kế toán chốt 21/12/2026).
 * - 05-3 chỉ kê tháng người lao động làm ở công ty (kế toán chốt 21/12/2026); nghỉ giữa năm rồi vào lại thì mỗi khoảng một dòng.
 * - Thu nhập được miễn không ghi vào [57]; tổng để riêng cho người lập xem, chờ kế toán chỉ ô.
 * - Người uỷ quyền, có dòng đủ điều kiện ở bảng quyết toán năm đã ghi sổ: [10] = x, giảm trừ / thu nhập tính thuế / [22]–[24] theo bảng đó.
 *   Người khác: cộng theo tháng như bảng kê (mỗi tháng một lần giảm trừ gia cảnh).
 * - [25] (miễn số còn phải nộp ≤ 50.000 đ) không tự tích (Q-QTT-2), chỉ đánh dấu `small` để người lập xem.
 * - Cột chưa có dữ liệu nguồn (Hiệp định, dầu khí, từ thiện, hưu trí, công nghệ số…) để trống; bảng 2 của 05-1 (điều chuyển) không áp dụng.
 */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G18 / NT-NS-012: phụ lục 05-1, 05-2, 05-3/BK-QTT-TNCN (đóng góp)
import { roundMoney } from '@bizcity/module-sdk';
import { SMALL_DUE_INFO, type QttFigures } from './to-khai-qtt.js';
import type { DeclRow } from './to-khai.js';

type Finding = { field?: string; code: string; title: string; level: 'block' | 'warn' };

export type AnnexPerson = { employeeId: string; code: string; name: string; taxCode: string | null; idNumber: string | null; confidential: boolean;
  /** Các khoảng tháng làm ở công ty (theo hợp đồng); trống = không biết, tính cả năm. */
  worked?: { from: string; to: string | null }[] | null;
};
export type AnnexSettled = {
  employeeId: string; selfDeduction: number; dependentDeduction: number; insurance: number; assessable: number; annualTax: number; diff: number;
};
export type AnnexDependent = {
  employeeId: string; fullName: string; relation: string; birthDate: string | null; taxCode: string | null; idNumber: string | null; fromMonth: string; toMonth: string | null;
};

type Head = { employeeId: string; stt: number; code: string; c07: string; c08: string; c09: string; confidential: boolean };
export type Annex1Row = Head & {
  c10: boolean; c12: number; c15: number; c16: number; c18: number; c20: number; c21: number; c22: number | null; c23: number | null; c24: number | null; small: boolean;
};
export type Annex2Row = Head & { c10: boolean; c11: number; c15: number; c20: number };
export type Annex3Row = {
  employeeId: string; stt: number; c07: string; c08: string; c09: string; c10: string | null; c11: string; c12: string; c13: string; c14: string; c15: string; c16: string;
};
export type ExemptRow = Head & { amount: number };
export type Annexes = { a1: Annex1Row[]; exempt: ExemptRow[]; a2: Annex2Row[]; a3: Annex3Row[]; findings: Finding[] };

const s = (v: string | null | undefined) => (v ?? '').trim();
const thang = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
/** Chỉ tiêu [08] / [09]: có MST thì không ghi số định danh. */
const papers = (p: AnnexPerson) => ({ c08: s(p.taxCode), c09: s(p.taxCode) ? '' : s(p.idNumber) });

type Sum = { taxable: number; pit: number; exemptOt: number; insurance: number; ded: Map<string, number> };
function gather(rows: readonly DeclRow[], key: (r: DeclRow) => string): Map<string, Sum> {
  const out = new Map<string, Sum>();
  for (const r of rows) {
    const a = out.get(key(r)) ?? { taxable: 0, pit: 0, exemptOt: 0, insurance: 0, ded: new Map<string, number>() };
    a.taxable += r.taxableIncome;
    a.pit += r.pit;
    a.exemptOt += r.exemptOt;
    a.insurance += r.deductions.insurance;
    a.ded.set(r.period, Math.max(a.ded.get(r.period) ?? 0, r.deductions.self + r.deductions.dependents));
    out.set(key(r), a);
  }
  return out;
}

// [2026-12-21 08:20 PM khanhtd] PHASE-044 — G18 / NT-NS-012: 05-3 theo tháng làm ở công ty, người uỷ quyền chỉ ở 05-1, bỏ [57] (đóng góp)
const nextMonth = (m: string) => (m.slice(5) === '12' ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, '0')}`);
/** Khoảng tháng làm ở công ty, cắt trong [from, to]; hợp đồng nối tiếp hoặc chồng nhau gộp làm một. */
export function workedMonths(worked: AnnexPerson['worked'], from: string, to: string): { from: string; to: string }[] {
  if (!worked?.length) return [{ from, to }];
  const out: { from: string; to: string }[] = [];
  const cut = worked.map((w) => ({ from: w.from < from ? from : w.from, to: !w.to || w.to > to ? to : w.to })).filter((w) => w.from <= w.to).sort((a, b) => a.from.localeCompare(b.from));
  for (const w of cut) {
    const last = out[out.length - 1];
    if (last && w.from <= nextMonth(last.to)) { if (w.to > last.to) last.to = w.to; } else out.push({ ...w });
  }
  return out;
}

/** Người phụ thuộc có tháng giảm trừ trong thời gian người lao động làm ở công ty. */
function annex3(year: number, people: readonly AnnexPerson[], dependents: readonly AnnexDependent[]): { rows: Annex3Row[]; count: Map<string, Set<AnnexDependent>> } {
  const from = `${year}-01`;
  const to = `${year}-12`;
  const out: Annex3Row[] = [];
  const count = new Map<string, Set<AnnexDependent>>(); // số người, không phải số dòng: một người có thể hai dòng
  for (const p of people) {
    const spans = workedMonths(p.worked, from, to);
    for (const d of dependents) {
      if (d.employeeId !== p.employeeId) continue;
      const id = s(d.idNumber);
      for (const w of spans) {
        const a = d.fromMonth > w.from ? d.fromMonth : w.from;
        const b = d.toMonth && d.toMonth < w.to ? d.toMonth : w.to;
        if (a > b) continue;
        out.push({
          employeeId: p.employeeId, stt: out.length + 1, c07: p.name, c08: s(p.taxCode) || s(p.idNumber), c09: d.fullName, c10: d.birthDate, c11: s(d.taxCode),
          c12: s(d.taxCode) || !/^\d{12}$/.test(id) ? '' : 'Số ĐDCN', c13: s(d.taxCode) ? '' : id, c14: d.relation, c15: thang(a), c16: thang(b),
        });
        count.set(p.employeeId, (count.get(p.employeeId) ?? new Set<AnnexDependent>()).add(d));
      }
    }
  }
  return { rows: out, count };
}

export function annexes(year: number, rows: readonly DeclRow[], people: readonly AnnexPerson[], settled: readonly AnnexSettled[], dependents: readonly AnnexDependent[]): Annexes {
  const list = [...people].sort((a, b) => a.code.localeCompare(b.code));
  const own = new Map(settled.map((l) => [l.employeeId, l]));
  const prog = gather(rows.filter((r) => r.taxMethod === 'progressive'), (r) => r.employeeId);
  const flat = gather(rows.filter((r) => r.taxMethod !== 'progressive' && !own.has(r.employeeId)), (r) => `${r.employeeId}|${r.taxMethod === 'non_resident'}`);
  const all = gather(rows, (r) => r.employeeId);
  const head = (p: AnnexPerson, stt: number): Head => ({ employeeId: p.employeeId, stt, code: p.code, c07: p.name, ...papers(p), confidential: p.confidential });
  const inA1 = list.filter((p) => prog.has(p.employeeId) || (own.has(p.employeeId) && all.has(p.employeeId)));
  const { rows: a3, count } = annex3(year, inA1, dependents);
  const a1 = inA1.map((p, i): Annex1Row => {
    const l = own.get(p.employeeId) ?? null;
    const a = (l ? all : prog).get(p.employeeId)!;
    const family = l ? l.selfDeduction + l.dependentDeduction : [...a.ded.values()].reduce((x, y) => x + y, 0);
    const insurance = l ? l.insurance : a.insurance;
    return {
      ...head(p, i + 1), c10: l !== null, c12: roundMoney(a.taxable), c15: count.get(p.employeeId)?.size ?? 0,
      c16: roundMoney(family), c18: roundMoney(insurance), c20: roundMoney(l ? l.assessable : Math.max(0, a.taxable - family - insurance)), c21: roundMoney(a.pit),
      c22: l ? roundMoney(l.annualTax) : null, c23: l ? roundMoney(Math.max(0, -l.diff)) : null, c24: l ? roundMoney(Math.max(0, l.diff)) : null,
      small: l !== null && l.diff > 0 && l.diff <= SMALL_DUE_INFO,
    };
  });
  const a2: Annex2Row[] = [];
  for (const p of list) {
    for (const nonResident of [false, true]) {
      const a = flat.get(`${p.employeeId}|${nonResident}`);
      if (a) a2.push({ ...head(p, a2.length + 1), c10: nonResident, c11: roundMoney(a.taxable), c15: roundMoney(a.insurance), c20: roundMoney(a.pit) });
    }
  }
  const exempt = list.filter((p) => roundMoney(all.get(p.employeeId)?.exemptOt ?? 0) > 0).map((p, i) => ({ ...head(p, i + 1), amount: roundMoney(all.get(p.employeeId)!.exemptOt) }));
  return { a1, exempt, a2, a3, findings: missing(a1, a2, a3) };
}

/** Thiếu giấy tờ thì mẫu còn ô trống phải điền tay — chỉ cảnh báo. */
function missing(a1: Annex1Row[], a2: Annex2Row[], a3: Annex3Row[]): Finding[] {
  const out: Finding[] = [];
  const warn = (n: number, code: string, title: string) => { if (n) out.push({ code, title, level: 'warn' }); };
  const noId = new Set([...a1, ...a2].filter((r) => !r.c08 && !r.c09).map((r) => r.code));
  warn(noId.size, 'NS_QTT_PL_ID', `${noId.size} người chưa có MST và số CCCD (${[...noId].slice(0, 5).join(', ')}${noId.size > 5 ? '…' : ''}) — bổ sung ở NSU02`);
  warn(a3.filter((r) => !r.c10).length, 'NS_QTT_PL_NPT_BIRTH', `${a3.filter((r) => !r.c10).length} người phụ thuộc chưa có ngày sinh — bổ sung ở NSU02`);
  const paper = a3.filter((r) => !r.c11 && !r.c13).length;
  warn(paper, 'NS_QTT_PL_NPT_ID', `${paper} người phụ thuộc chưa có MST và số giấy tờ — bổ sung ở NSU02`);
  const kind = a3.filter((r) => r.c13 && !r.c12).length;
  warn(kind, 'NS_QTT_PL_NPT_KIND', `${kind} người phụ thuộc dùng giấy tờ không phải số định danh 12 số — ghi tay loại giấy tờ ở [12] (hộ chiếu, giấy khai sinh)`);
  return out;
}

export type AnnexCheck = { key: string; label: string; left: number; right: number; ok: boolean };
/** Đối chiếu tổng phụ lục với tờ khai chính. */
export function annexChecks(a: Annexes, f: QttFigures): AnnexCheck[] {
  const sum = (xs: (number | null)[]) => roundMoney(xs.reduce<number>((x, y) => x + (y ?? 0), 0));
  const line = (key: string, label: string, left: number, right: number): AnnexCheck => ({ key, label, left, right: roundMoney(right), ok: left === roundMoney(right) });
  return [
    line('tnct', 'Thu nhập chịu thuế: 05-1 [12] + 05-2 [11] = tờ khai [22]', sum([...a.a1.map((r) => r.c12), ...a.a2.map((r) => r.c11)]), f.c22),
    line('pit', 'Thuế đã khấu trừ: 05-1 [21] + 05-2 [20] = tờ khai [33]', sum([...a.a1.map((r) => r.c21), ...a.a2.map((r) => r.c20)]), f.c33),
    line('people', 'Số người uỷ quyền quyết toán: 05-1 [10] = tờ khai [37]', a.a1.filter((r) => r.c10).length, f.c37),
    line('due', 'Thuế phải nộp của người uỷ quyền: 05-1 [22] = tờ khai [40]', sum(a.a1.map((r) => r.c22)), f.c40),
  ];
}
