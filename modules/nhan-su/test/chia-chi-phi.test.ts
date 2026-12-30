/** PHASE-044 G19 (NT-NS-013) — giờ công theo cửa hàng, chia chi phí lương nhân viên luân chuyển, phiếu chuyển chi phí. Số tính tay ở tên ca. */
// [2026-12-18 03:42 PM khanhtd] PHASE-044 — G19: test hàm thuần chia chi phí (đóng góp)
import { describe, expect, it } from 'vitest';
import { buildSplitDocs, checkSplitPosting, hoursByBranch, splitCosts, type SplitDay } from '../api/domain/chia-chi-phi.js';

const day = (code: SplitDay['code'], o: Partial<SplitDay> = {}): SplitDay => ({ code, halfCode: null, shiftHours: 8, otHours: 0, supportBranch: null, ...o });
const month = (x: number, ht: number, extra: SplitDay[] = []) => [
  ...Array.from({ length: x }, () => day('X')), ...Array.from({ length: ht }, () => day('HT', { supportBranch: 'CN02' })), ...extra,
];

const R = { reasonOut: 'A', reasonIn: 'B', reasonInsOut: null, reasonInsIn: null };

describe('PHASE-044 G19 — chia chi phí lương nhân viên luân chuyển', () => {
  it('#1 26 X + 6 HT ở CN02, ca 8 giờ: CN01 208 giờ, CN02 48 giờ; chi phí 10.400.000 ⇒ CN02 nhận 10.400.000 × 48 / 256', () => {
    expect([...hoursByBranch(month(26, 6), 'CN01', 8)]).toEqual([['CN01', 208], ['CN02', 48]]);
    const { rows } = splitCosts([{ employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 10_400_000, insCost: 0, days: month(26, 6) }], 'CN01', 8);
    expect(rows).toEqual([{ employeeId: '1', employeeCode: 'NV1', toBranch: 'CN02', hours: 48, totalHours: 256, cost: 10_400_000, amount: 1_950_000, insAmount: 0 }]);
  });
  it('#2 thêm 2 ngày phép P: tỉ lệ không đổi (phép không có giờ làm)', () => {
    const { rows } = splitCosts([{ employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 10_400_000, insCost: 0, days: month(26, 6, [day('P'), day('P')]) }], 'CN01', 8);
    expect([rows[0]!.hours, rows[0]!.totalHours, rows[0]!.amount]).toEqual([48, 256, 1_950_000]);
  });
  it('#3 không có ngày HT ⇒ không chia; #4 HT không ghi cửa hàng (dữ liệu cũ) ⇒ tính về nhà', () => {
    expect(splitCosts([{ employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 1, insCost: 0, days: month(26, 0) }], 'CN01', 8).rows).toEqual([]);
    expect([...hoursByBranch([day('HT'), day('X')], 'CN01', 8)]).toEqual([['CN01', 16]]);
    // ngày G: giờ làm thật ở cửa hàng nhà
    expect([...hoursByBranch([day('G', { workHours: 3 }), day('X')], 'CN01', 8)]).toEqual([['CN01', 11]]);
  });
  it('nửa ngày: X + nửa HT ở CN02, ca 8 giờ ⇒ 4 giờ nhà + 4 giờ CN02', () => {
    expect([...hoursByBranch([day('X', { halfCode: 'HT', supportBranch: 'CN02' })], 'CN01', 8)]).toEqual([['CN01', 4], ['CN02', 4]]);
  });
  it('giờ làm thêm ngày HT tính cho cửa hàng được hỗ trợ; ngày không xếp ca dùng giờ chính sách', () => {
    expect([...hoursByBranch([day('HT', { supportBranch: 'CN02', otHours: 2, shiftHours: null })], 'CN01', 8)]).toEqual([['CN02', 10]]);
  });
  it('phần lẻ ở nhà: 1.000.000 × 1 / 3 = 333.333; nhóm quản lý có HT ⇒ cảnh báo, không chia', () => {
    const d = [day('X'), day('X'), day('HT', { supportBranch: 'CN02' })];
    const r = splitCosts([
      { employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 1_000_000, insCost: 0, days: d },
      { employeeId: '2', employeeCode: 'NV2', costGroup: 'admin', cost: 1_000_000, insCost: 0, days: d },
    ], 'CN01', 8);
    expect(r.rows.map((x) => x.amount)).toEqual([333_333]);
    expect(r.findings.map((f) => [f.code, f.level])).toEqual([['NS_CHIA_GROUP', 'warn']]);
  });
  // [2026-12-21 08:29 PM khanhtd] PHASE-044 — G19: ngưỡng giờ, phần BH đi lý do riêng (kế toán trả lời 21/12) (đóng góp)
  it('dưới 4 giờ / tháng ở một cửa hàng thì không chia, cảnh báo; đúng 4 giờ thì chia; ngưỡng 0 thì luôn chia', () => {
    const at = (otHours: number, min?: number) => splitCosts([{ employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 1_000_000, insCost: 0,
      days: [day('X'), day('HT', { supportBranch: 'CN02', shiftHours: otHours })] }], 'CN01', 8, min);
    expect([at(3.5).rows, at(3.5).findings.map((f) => [f.code, f.level])]).toEqual([[], [['NS_CHIA_MIN_HOURS', 'warn']]]);
    expect(at(4).rows.map((r) => r.amount)).toEqual([333_333]); // 1.000.000 × 4 / 12
    expect(at(2, 0).rows.map((r) => r.amount)).toEqual([200_000]); // 1.000.000 × 2 / 10
  });
  it('chi phí 12.150.000 gồm BH 2.150.000, 40 / 200 giờ ⇒ chuyển 2.430.000: lương 2.000.000 và BH 430.000 hai dòng, hai lý do; thiếu lý do BH thì chặn', () => {
    const { rows } = splitCosts([{ employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 12_150_000, insCost: 2_150_000, days: month(20, 5) }], 'CN01', 8);
    expect([rows[0]!.amount, rows[0]!.insAmount]).toEqual([2_430_000, 430_000]);
    const [out, back] = buildSplitDocs(rows, { runId: '9', period: '2026-11', home: 'CN01', docDate: '2026-11-30', version: 1 }, { reasonOut: 'OUT', reasonIn: 'IN', reasonInsOut: 'BH-OUT', reasonInsIn: 'BH-IN' });
    expect(out!.lines.map((l) => [l.reasonCode, l.amount])).toEqual([['OUT', 2_000_000], ['BH-OUT', 430_000]]);
    expect(back!.lines.map((l) => [l.reasonCode, l.amount])).toEqual([['IN', 2_000_000], ['BH-IN', 430_000]]);
    expect(out!.totals.total).toBe(2_430_000);
    const known = new Set(['CN-CN01', 'CN-CN02']);
    expect(checkSplitPosting(rows, 'CN01', R, known).map((f) => f.field)).toEqual(['settings.reasonCostSplitInsOut', 'settings.reasonCostSplitInsIn']);
  });
  it('NS_CHIA_REASON_MISSING / NS_CHIA_BRANCH_PARTNER: thiếu lý do, thiếu đối tượng nội bộ CN-<mã> ⇒ chặn', () => {
    const rows = splitCosts([{ employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 10_400_000, insCost: 0, days: month(26, 6) }], 'CN01', 8).rows;
    expect(checkSplitPosting(rows, 'CN01', { ...R, reasonOut: null }, new Set(['CN-CN01'])).map((f) => f.code)).toEqual(['NS_CHIA_REASON_MISSING', 'NS_CHIA_BRANCH_PARTNER']);
    expect(checkSplitPosting(rows, 'CN01', R, new Set(['CN-CN01', 'CN-CN02']))).toEqual([]);
    expect(checkSplitPosting([], 'CN01', { reasonOut: null, reasonIn: null, reasonInsOut: null, reasonInsIn: null }, new Set())).toEqual([]);
  });
  it('phiếu: một cặp mỗi cửa hàng nhận — chuyển đi ở CN01 (đối tượng CN-CN02), nhận về ở CN02 (đối tượng CN-CN01), cùng số', () => {
    const rows = splitCosts([{ employeeId: '1', employeeCode: 'NV1', costGroup: 'selling', cost: 10_400_000, insCost: 0, days: month(26, 6) }], 'CN01', 8).rows;
    const docs = buildSplitDocs(rows, { runId: '9', period: '2026-11', home: 'CN01', docDate: '2026-11-30', version: 1 }, { reasonOut: 'OUT', reasonIn: 'IN', reasonInsOut: 'BH-OUT', reasonInsIn: 'BH-IN' });
    expect(docs.map((d) => [d.docKey, d.branchCode, d.lines[0]!.reasonCode, d.lines[0]!.partnerCode, d.totals.total])).toEqual([
      ['nhan-su:chia-cp:9:CN02:out', 'CN01', 'OUT', 'CN-CN02', 1_950_000],
      ['nhan-su:chia-cp:9:CN02:in', 'CN02', 'IN', 'CN-CN01', 1_950_000],
    ]);
  });
});
