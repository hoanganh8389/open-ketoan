// [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006 quy tắc 10: đối chiếu tiền BHXH chuyển về, số tính tay (đóng góp)
import { describe, expect, it } from 'vitest';
import { benefitRecon } from '../api/domain/doi-chieu-tro-cap.js';

describe('benefitRecon', () => {
  it('trả trước, BHXH chuyển sau qua năm: cộng dồn về 0', () => {
    const rows = benefitRecon('2026-12', '2027-02', new Map([['2027-01', 10_000_000], ['2027-02', 8_000_000]]), new Map([['2026-12', 18_000_000]]));
    expect(rows.map((r) => [r.month, r.diff, r.running])).toEqual([['2026-12', -18_000_000, -18_000_000], ['2027-01', 10_000_000, -8_000_000], ['2027-02', 8_000_000, 0]]);
  });
  it('tháng không có số vẫn ra một dòng 0', () => {
    expect(benefitRecon('2026-05', '2026-05', new Map(), new Map())).toEqual([{ month: '2026-05', received: 0, paid: 0, diff: 0, running: 0 }]);
  });
});
