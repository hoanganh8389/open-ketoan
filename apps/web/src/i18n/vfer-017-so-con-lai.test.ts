// [2026-12-26 12:40 AM Võ Hoàng] PHASE-047 — VFER-017 lát 1: số ở màn app theo ngôn ngữ đang chọn, phần tệp không ai giữ (đóng góp)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Tệp đã đổi ở lượt này: số qua `num` của `lib/format`; chỗ còn `toLocaleString('vi-VN')` chỉ được là ngày. */
const TEP = [
  'phan-he/mua-hang/thanh-phan/BangGiaMua.tsx',
  'features/documents/HanhTrinhChungTu.tsx',
  'features/catalog/co-cau/PhatSinh.tsx',
  'features/catalog/co-cau/Bang.tsx',
  'phan-he/kho/reports/GoodsReportPages.tsx',
  'phan-he/mua-hang/chung-tu/NhapExcel.tsx',
];

describe('VFER-017 lát 1 — số theo ngôn ngữ ở các màn còn lại', () => {
  it('các tệp đã đổi không còn tự định dạng số kiểu Việt (chỉ còn ngày)', () => {
    const sai: string[] = [];
    for (const tep of TEP) {
      readFileSync(resolve(SRC, tep), 'utf8').split('\n').forEach((dong, i) => {
        if (dong.includes("toLocaleString('vi-VN'") && !/Date\(|hour12/.test(dong)) sai.push(`${tep}:${i + 1}`);
      });
    }
    expect(sai).toEqual([]);
  });
});
