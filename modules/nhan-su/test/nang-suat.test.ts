// [2026-12-14 04:25 PM khanhtd] PHASE-044 — B11 (S044-13): golden §8 lương năng suất 27.000.000 × 48 / 144 = 9.000.000; ngưỡng, trần, hỗ trợ theo giờ (đóng góp)
import { describe, expect, it } from 'vitest';
import { PROD_DEFAULTS, checkFundHead, checkFundLines, fundOf, splitFund, type FundHead, type ProdLineIn } from '../api/domain/nang-suat.js';

const head = (o: Partial<FundHead> = {}): FundHead => ({
  revenue: 900_000_000, target: 900_000_000, ratePct: 3, ...PROD_DEFAULTS, source: 'Báo cáo doanh thu POS tháng 11', ...o,
});

describe('quỹ năng suất', () => {
  it('đạt 100% chỉ tiêu: 3% × 900 triệu = 27.000.000 (§8)', () => {
    const r = fundOf(head());
    expect(r).toMatchObject({ attainmentPct: 100, eligible: true, capped: false, fund: 27_000_000 });
    expect(checkFundHead(head())).toEqual([]);
  });
  it('dưới ngưỡng 90% thì không có quỹ (cảnh báo)', () => {
    const h = head({ revenue: 800_000_000 });
    expect(fundOf(h)).toMatchObject({ attainmentPct: 88.89, eligible: false, fund: 0 });
    expect(checkFundHead(h).map((f) => f.code)).toEqual(['NS_NSU_BELOW_THRESHOLD']);
  });
  it('đúng ngưỡng 90% thì có quỹ', () => {
    expect(fundOf(head({ revenue: 810_000_000 })).fund).toBe(24_300_000);
  });
  it('vượt trần 150%: doanh thu tính tối đa 150% chỉ tiêu', () => {
    const h = head({ revenue: 2_000_000_000 });
    expect(fundOf(h)).toMatchObject({ capped: true, countedRevenue: 1_350_000_000, fund: 40_500_000 });
    expect(checkFundHead(h).map((f) => f.code)).toEqual(['NS_NSU_CAPPED']);
  });
  it('hệ số hao hụt và khách hàng bí mật nhân vào quỹ', () => {
    expect(fundOf(head({ shrinkAdjPct: 90, mysteryAdjPct: 110 })).fund).toBe(26_730_000);
  });
  it('đầu vào sai bị chặn đúng ô', () => {
    const codes = checkFundHead(head({ target: 0, revenue: -1, ratePct: 0, capPct: 50, shrinkAdjPct: 300, source: ' ' })).map((f) => `${f.field}:${f.code}`);
    expect(codes).toEqual(['target:NS_NSU_TARGET', 'revenue:NS_NSU_REVENUE', 'ratePct:NS_NSU_RATE', 'capPct:NS_NSU_CAP', 'shrinkAdjPct:NS_NSU_ADJ', 'source:NS_NSU_SOURCE']);
  });
});

describe('chia quỹ theo hệ số × công', () => {
  // Σ trọng số 144: cửa hàng trưởng 2,0 × 24 = 48; phó 1,5 × 24 = 36; ba nhân viên 1,0 × 16 = 48; part-time 0,6 × 20 = 12
  const lines: ProdLineIn[] = [
    { employeeId: '1', role: 'manager', workDays: 24, supportHours: 0 },
    { employeeId: '2', role: 'deputy', workDays: 24, supportHours: 0 },
    { employeeId: '3', role: 'staff', workDays: 16, supportHours: 0 },
    { employeeId: '4', role: 'staff', workDays: 16, supportHours: 0 },
    { employeeId: '5', role: 'staff', workDays: 16, supportHours: 0 },
    { employeeId: '6', role: 'part_time', workDays: 20, supportHours: 0 },
  ];
  it('cửa hàng trưởng 27.000.000 × 48 / 144 = 9.000.000 (§8.1)', () => {
    const r = splitFund(27_000_000, lines);
    expect(r.totalWeight).toBe(144);
    expect(r.lines.map((l) => l.amount)).toEqual([9_000_000, 6_750_000, 3_000_000, 3_000_000, 3_000_000, 2_250_000]);
  });
  it('nhân viên hỗ trợ nhận phần theo giờ (8 giờ = 1 công); phần lẻ dồn vào dòng trọng số lớn nhất', () => {
    const r = splitFund(10_000_000, [
      { employeeId: '1', role: 'manager', workDays: 26, supportHours: 0 },
      { employeeId: '2', role: 'staff', workDays: 25, supportHours: 0 },
      { employeeId: '9', role: 'staff', workDays: 0, supportHours: 12 },
    ]);
    expect(r.lines.map((l) => l.weight)).toEqual([52, 25, 1.5]);
    expect(r.lines.reduce((a, l) => a + l.amount, 0)).toBe(10_000_000);
    expect(r.lines[2]!.amount).toBe(191_083);
  });
  it('không có quỹ thì mọi người 0', () => {
    expect(splitFund(0, lines).lines.every((l) => l.amount === 0)).toBe(true);
  });
  it('kiểm dòng: trùng nhân viên, công sai, có quỹ mà không ai có công', () => {
    expect(checkFundLines([lines[0]!, lines[0]!], 1).map((f) => f.code)).toEqual(['NS_NSU_LINE_DUP']);
    expect(checkFundLines([{ ...lines[0]!, workDays: 40, supportHours: -1 }], 1).map((f) => f.code)).toEqual(['NS_NSU_DAYS', 'NS_NSU_HOURS']);
    expect(checkFundLines([{ ...lines[0]!, workDays: 0 }], 1).map((f) => f.code)).toEqual(['NS_NSU_NO_WEIGHT']);
    expect(checkFundLines([{ ...lines[0]!, workDays: 0 }], 0)).toEqual([]);
  });
});
