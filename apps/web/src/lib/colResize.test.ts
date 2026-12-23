// [2026-12-19 09:28 AM Võ Hoàng] PHASE-047 — S047-45 đợt 3: bộ kéo cột chung bỏ qua cả lưới app lẫn lưới lõi (mặc định), không gắn hai bộ kéo lên một cột (đóng góp)
import { describe, expect, it } from 'vitest';
import { laBangLuoi } from './colResize';

const bang = (...lop: string[]) => ({ classList: { contains: (x: string) => lop.includes(x) } }) as unknown as Pick<HTMLTableElement, 'classList'>;

describe('colResize — nhận ra bảng lưới có bộ kéo riêng', () => {
  // [2026-12-21 04:49 PM Võ Hoàng] PHASE-047 — S047-45 đợt 4: lưới app đã gỡ — dgrid-table không còn là lưới, bộ kéo chung không bỏ qua nữa (đóng góp)
  it('lưới lõi (bz-grid-table): bỏ qua; dgrid-table (lưới app đã gỡ) không còn là lưới', () => {
    expect(laBangLuoi(bang('bz-grid-table'))).toBe(true);
    expect(laBangLuoi(bang('dgrid-table'))).toBe(false);
  });
  it('bảng thường (grid, bảng thô): bộ kéo chung vẫn gắn', () => {
    expect(laBangLuoi(bang('grid'))).toBe(false);
    expect(laBangLuoi(bang())).toBe(false);
  });
});
