// [2026-12-26 08:57 AM Võ Hoàng] PHASE-047 — VFER-017 lát 2: số ở kiểm kê / chuyển kho theo ngôn ngữ đang chọn (đóng góp)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { datNgonNguSo } from '@/lib/format';
import { qty } from '@/phan-he/kho/kiem-ke/api';
import { qtyText } from '@/phan-he/kho/chuyen-kho/api';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Tệp đã đổi ở lát này: số qua `num` của `lib/format`; chỗ còn `toLocaleString('vi-VN')` chỉ được là ngày. */
const TEP = [
  'phan-he/kho/kiem-ke/api.ts',
  'phan-he/kho/chuyen-kho/ChuyenKhoPage.tsx',
  'phan-he/kho/chuyen-kho/api.ts',
];

describe('VFER-017 lát 2 — số ở kiểm kê, chuyển kho theo ngôn ngữ', () => {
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

  it('số lượng kiểm kê / chuyển kho: tiếng Việt như cũ, tiếng Anh dùng dấu phẩy nghìn và chấm thập phân', () => {
    datNgonNguSo('vi');
    expect(qty(1234.5)).toBe('1.234,5');
    expect(qtyText(1234.56789)).toBe('1.234,5679');
    datNgonNguSo('en');
    expect(qty(1234.5)).toBe('1,234.5');
    expect(qtyText(1234.56789)).toBe('1,234.5679');
    expect(qty(null)).toBe('');
    expect(qtyText(undefined)).toBe('');
  });
});
