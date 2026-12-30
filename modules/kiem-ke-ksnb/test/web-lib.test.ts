// [2026-12-30 03:44 PM kiennt] NT-KHO-020 — hạn trên điện thoại, số lần đếm chờ gửi, mốc trục biểu đồ (đóng góp)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dueText } from '../web/lib';
import { pendingCount, writeQueue, type QueuedCount } from '../web/queue';
import { ticks } from '../web/screens/CotCuaHang';

const lan = (clientId: string): QueuedCount => ({ clientId, sku: 'SP01', how: 'dem', outer: 0, loose: 1, photos: [], note: '', at: '', device: '' });
afterEach(() => vi.unstubAllGlobals());

describe('KK03 trên điện thoại', () => {
  it('hạn tính theo ngày Việt Nam, không theo giờ máy', () => {
    const now = new Date('2026-12-30T18:00:00Z'); // 01:00 ngày 31 ở Việt Nam
    expect(dueText('2026-12-31T05:00:00Z', now)).toBe('12:00 hôm nay');
    expect(dueText('2026-12-31T17:30:00Z', now)).toBe('00:30 ngày mai');
    expect(dueText('2026-12-30T05:00:00Z', now)).toBe('12:00 hôm qua');
    expect(dueText('2027-01-05T05:00:00Z', now)).toBe('12:00 05/01/2027');
  });
  it('chờ gửi: cộng mọi nhiệm vụ của đúng người; bộ nhớ bị chặn → 0', () => {
    const kho = {} as Record<string, string>;
    Object.defineProperties(kho, { getItem: { value: (k: string) => kho[k] ?? null }, setItem: { value: (k: string, v: string) => { kho[k] = v; } }, removeItem: { value: (k: string) => { delete kho[k]; } } });
    vi.stubGlobal('localStorage', kho);
    writeQueue('user:1', 'KK-A', [lan('a'), lan('b')]);
    writeQueue('user:1', 'KK-B', [lan('c')]);
    writeQueue('user:12', 'KK-A', [lan('d')]);
    expect(pendingCount('user:1')).toBe(3);
    vi.stubGlobal('localStorage', undefined);
    expect(pendingCount('user:1')).toBe(0);
  });
});

describe('Mốc trục biểu đồ KSNB01', () => {
  it('tròn số, phủ hết giá trị lớn nhất, không quá 5 khoảng', () => {
    expect(ticks(1.6)).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(ticks(100)).toEqual([0, 50, 100]);
    for (const m of [0, 0.03, 0.6, 1, 3, 7, 19, 98, 1234]) {
      const t = ticks(m);
      expect(t[t.length - 1]).toBeGreaterThanOrEqual(m);
      expect(t.length).toBeLessThanOrEqual(6);
    }
  });
});
