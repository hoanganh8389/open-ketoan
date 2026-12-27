// [2026-12-27 06:27 PM Võ Hoàng] PHASE-047 — VFER-017 lát 3: số ở chi phí mua hàng, hoá đơn đầu vào và hàm tiền `vnd` của Mua hàng theo ngôn ngữ đang chọn (đóng góp)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { datNgonNguSo } from '@/lib/format';
import * as duLieu from '@/phan-he/mua-hang/du-lieu';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Tệp đã đổi ở lát này: số qua `num` / `vnd`; chỗ còn `toLocaleString('vi-VN')` chỉ được là ngày. */
const TEP = [
  'phan-he/mua-hang/du-lieu/index.ts',
  'phan-he/mua-hang/chung-tu/ChiPhiMuaHang.tsx',
  'phan-he/mua-hang/hoa-don/HoaDonModal.tsx',
  'phan-he/mua-hang/hoa-don/HoaDonLienQuan.tsx',
  'phan-he/mua-hang/hoa-don/KhungHoaDonGoc.tsx',
];

/** Hàm đọc lại ô tiền đang hiện bằng `vnd` (chưa có trước lát này ⇒ test đỏ đúng chỗ). */
const docVnd = (s: string): number => {
  const f = (duLieu as Record<string, unknown>).docVnd;
  if (typeof f !== 'function') throw new Error('mua-hang/du-lieu chưa có docVnd');
  return (f as (s: string) => number)(s);
};

describe('VFER-017 lát 3 — số ở chi phí mua hàng, hoá đơn đầu vào theo ngôn ngữ', () => {
  afterEach(() => datNgonNguSo('vi'));

  it('các tệp đã đổi không còn tự định dạng số kiểu Việt (chỉ còn ngày)', () => {
    const sai: string[] = [];
    for (const tep of TEP) {
      readFileSync(resolve(SRC, tep), 'utf8').split('\n').forEach((dong, i) => {
        if (dong.includes("toLocaleString('vi-VN'") && !/Date\(|hour12/.test(dong)) sai.push(`${tep}:${i + 1}`);
      });
    }
    expect(sai).toEqual([]);
  });

  it('tiền Mua hàng (vnd): tiếng Việt như cũ, tiếng Anh dấu phẩy nghìn; tròn đồng', () => {
    datNgonNguSo('vi');
    expect(duLieu.vnd(1234567.4)).toBe('1.234.567');
    expect(duLieu.vnd(0)).toBe('0');
    expect(duLieu.vnd(null)).toBe('0');
    datNgonNguSo('en');
    expect(duLieu.vnd(1234567.4)).toBe('1,234,567');
    expect(duLieu.vnd(-2500)).toBe('-2,500');
  });

  it('ô tiền hoá đơn đọc lại đúng số đang hiện ở cả hai ngôn ngữ, kể cả lúc đang gõ thêm chữ số', () => {
    datNgonNguSo('vi');
    expect(docVnd('1.234.567')).toBe(1234567);
    expect(docVnd('1.2345')).toBe(12345); // ô đang hiện "1.234", gõ thêm "5"
    expect(docVnd('1.234.567,6')).toBe(1234568);
    expect(docVnd('-1.000')).toBe(-1000);
    expect(docVnd('')).toBe(0);
    expect(docVnd('abc')).toBe(0);
    datNgonNguSo('en');
    expect(docVnd('1,234,567')).toBe(1234567);
    expect(docVnd('1,2345')).toBe(12345);
    expect(docVnd('1,234,567.6')).toBe(1234568);
    expect(docVnd(duLieu.vnd(987654321))).toBe(987654321);
  });

  it('hộp hoá đơn đầu vào đọc ô tiền bằng docVnd, không tự bỏ dấu chấm', () => {
    const txt = readFileSync(resolve(SRC, 'phan-he/mua-hang/hoa-don/HoaDonModal.tsx'), 'utf8');
    expect(txt).not.toMatch(/e\.target\.value\.replace\(\/\\\.\/g, ''\)/);
    expect(txt.match(/docVnd\(e\.target\.value\)/g)?.length).toBe(3);
  });
});
