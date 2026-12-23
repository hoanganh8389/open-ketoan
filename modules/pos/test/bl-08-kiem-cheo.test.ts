// [2026-12-21 12:40 PM Johnny Chu - Chu Hoàng Anh] ERP-10000 lát D — kiểm chéo BL-08: 99/100 cửa hàng, ranh giới ngày giờ Việt Nam, cửa hàng im lặng quá cửa sổ. Dữ liệu giả.
/**
 * Bổ sung cho bl-08-do-du-du-lieu.test.ts (không sửa tệp của lane 4). Phân loại:
 *  - `it`       đối chứng: hành vi đúng đang có.
 *  - ca cuối từng là `it.fails` (lỗi còn mở); đã sửa nên là test chống tái diễn của open-silk L-234.
 * [2026-12-22 02:26 PM Johnny Chu - Chu Hoàng Anh] FL-SO — open-silk đổi số bài học L-229 → L-234 (#904)
 * Chưa chứng minh được ở lớp hàm thuần (cần test lớp CSDL / API của lane 4): nhận bù cùng một ca hai lần cộng đúng một lần (hàm này cộng mọi dòng được đưa vào,
 * nên tính duy nhất theo shiftId phải do lớp đọc bảo đảm); ca bị huỷ hợp lệ không báo thiếu (kiểu `CompletenessShift.status` chỉ có open | closed); xác nhận không bán.
 */
import { describe, expect, it } from 'vitest';
import { dataCompleteness, minusDays, WINDOW_DAYS, type CompletenessShift, type CompletenessStore } from '../api/domain/data-completeness.js';

const D = '2026-12-20';
const ca = (id: string, branchCode: string, openedAt: string, total = 1_000_000): CompletenessShift => ({
  shiftId: id, branchCode, status: 'closed', openedAt, closedAt: openedAt.replace(/T.*/, 'T14:00:00.000Z'), total,
});
const stores = (n: number): CompletenessStore[] => Array.from({ length: n }, (_, i) => ({ code: `CH${String(i + 1).padStart(3, '0')}`, name: `CH ${i + 1}`, isActive: true }));

describe('BL-08 kiểm chéo — quy mô và ranh giới', () => {
  it('đối chứng: 99/100 cửa hàng đã gửi ⇒ đúng một cửa hàng thiếu, số tổng chưa gồm nơi đó', () => {
    const all = stores(100);
    const shifts = all.slice(0, 99).map((s, i) => ca(`S${i}`, s.code, `${D}T01:00:00.000Z`));
    const r = dataCompleteness({ date: D, stores: all, shifts: [...shifts, ca('OLD', all[99].code, '2026-12-19T01:00:00.000Z')] });
    expect(r).toMatchObject({ expected: 100, sent: 99, missingCount: 1, revenue: 99_000_000 });
    expect(r.missing.map((m) => m.code)).toEqual(['CH100']);
  });

  it('đối chứng: ranh giới ngày giờ VN — 23:30 VN (16:30Z) thuộc ngày D, 00:30 VN hôm sau (17:30Z) KHÔNG thuộc ngày D', () => {
    const s = stores(2);
    const r = dataCompleteness({ date: D, stores: s, shifts: [
      ca('A', s[0].code, `${D}T16:30:00.000Z`), // 23:30 ngày D giờ VN
      ca('B', s[1].code, `${D}T17:30:00.000Z`), // 00:30 ngày D+1 giờ VN
      ca('B0', s[1].code, '2026-12-19T01:00:00.000Z'), // có ca hôm qua ⇒ cửa hàng nằm trong tập phải gửi
    ] });
    expect(r.stores.find((x) => x.code === 'CH001')).toMatchObject({ status: 'sent' });
    expect(r.stores.find((x) => x.code === 'CH002')).toMatchObject({ status: 'missing' }); // có ca trong cửa sổ nhưng ca hôm nay thuộc ngày sau
  });

  it('đối chứng: đúng ngày thứ WINDOW_DAYS của cửa sổ vẫn được tính là cửa hàng phải gửi', () => {
    const s = stores(1);
    const edge = minusDays(D, WINDOW_DAYS - 1);
    expect(dataCompleteness({ date: D, stores: s, shifts: [ca('E', s[0].code, `${edge}T01:00:00.000Z`)] }).expected).toBe(1);
  });

  // [2026-12-21 09:55 PM Johnny Chu - Chu Hoàng Anh] BL-08 — chống tái diễn: đỏ trên bản trước khi sửa
  it('cửa hàng im lặng QUÁ cửa sổ (ca cuối cách 31 ngày) vẫn là cửa hàng phải gửi, không biến mất khỏi bảng', () => {
    const s = stores(2);
    const quaCuaSo = minusDays(D, WINDOW_DAYS); // 31 ngày trước ngày D
    const r = dataCompleteness({ date: D, stores: s, shifts: [ca('N', s[0].code, `${D}T01:00:00.000Z`), ca('LAU', s[1].code, `${quaCuaSo}T01:00:00.000Z`)] });
    expect(r.expected).toBe(2);
    expect(r.missing.map((m) => m.code)).toEqual(['CH002']);
    expect(r.stores.find((x) => x.code === 'CH002')!.lastReceivedAt).toBe(`${quaCuaSo}T14:00:00.000Z`); // nêu được lần gửi cuối
  });

  it('im lặng lâu nhưng đã ngừng hoạt động, hoặc ca đầu tiên mở SAU ngày D ⇒ không phải gửi', () => {
    const s = stores(2);
    const r = dataCompleteness({ date: D, stores: [{ ...s[0], isActive: false }, s[1]], shifts: [ca('X', s[0].code, '2026-01-05T01:00:00.000Z'), ca('SAU', s[1].code, '2026-12-22T01:00:00.000Z')] });
    expect(r).toMatchObject({ expected: 0, missingCount: 0 });
  });
});
