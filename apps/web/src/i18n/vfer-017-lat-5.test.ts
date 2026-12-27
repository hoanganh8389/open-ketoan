// [2026-12-27 07:14 PM Võ Hoàng] PHASE-047 — VFER-017 lát 5: ngày giờ và số ở nhóm Danh mục / Hệ thống / thành phần dùng chung qua lib/format (đóng góp)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { datNgonNguSo } from '@/lib/format';
import { dungLuong } from '@/components/dinh-kem/TepChungTu';
import { luc } from '@/features/catalog/co-cau/Bang';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Tệp đã đổi ở lát này: ngày giờ qua `date` / `dateTime` / `today`, số qua `num`; không còn tự định dạng bằng locale cứng hay `toFixed`. */
const TEP = [
  'components/KetQuaKiem.tsx',
  'components/KpiCards.tsx',
  'components/LoiManHinh.tsx',
  'components/dinh-kem/TepChungTu.tsx',
  'components/phieu-hang/LichSuDieuChinhBan.tsx',
  'components/print/blocks.tsx',
  'features/catalog/DoiMaGopMa.tsx',
  'features/catalog/DoiTuongChaCon.tsx',
  'features/catalog/PartnersPage.tsx',
  'features/catalog/ProductsPage.tsx',
  'features/catalog/UnitNamesPage.tsx',
  'features/catalog/WarehouseTypesPage.tsx',
  'features/catalog/co-cau/AnhHuongDoiCap.tsx',
  'features/catalog/co-cau/Bang.tsx',
  'features/catalog/co-cau/ChiTiet.tsx',
  'features/catalog/productPrint.tsx',
  'features/catalog/thungRacDanhSach.tsx',
  'features/system/GatesBoard.tsx',
  'features/system/LoiHeThongPage.tsx',
  'features/system/NhatKyKiemPage.tsx',
];

describe('VFER-017 lát 5 — ngày giờ và số ở nhóm Danh mục / Hệ thống / thành phần dùng chung', () => {
  afterEach(() => datNgonNguSo('vi'));

  it('các tệp đã đổi không còn toLocaleString / toLocaleDateString / toLocaleTimeString hay toFixed', () => {
    const sai: string[] = [];
    for (const tep of TEP) {
      readFileSync(resolve(SRC, tep), 'utf8').split('\n').forEach((dong, i) => {
        if (/\.toLocale(Date|Time)?String\(|\.toFixed\(/.test(dong)) sai.push(`${tep}:${i + 1}`);
      });
    }
    expect(sai).toEqual([]);
  });

  it('thời điểm ở bảng cơ cấu: dd/mm/yyyy HH:mm giờ Việt Nam, không đổi theo ngôn ngữ (Q-I18N-2)', () => {
    datNgonNguSo('vi');
    const vi = luc('2026-12-27T18:30:05Z');
    datNgonNguSo('en');
    expect(luc('2026-12-27T18:30:05Z')).toBe(vi);
    expect(vi).toBe('28/12/2026 01:30');
    expect(luc(null)).toBe('');
  });

  it('dung lượng tệp đính kèm chứng từ: số lẻ theo ngôn ngữ đang chọn', () => {
    datNgonNguSo('vi');
    expect(dungLuong(1.5 * 1024 * 1024)).toBe('1,5 MB');
    expect(dungLuong(2 * 1024 * 1024)).toBe('2,0 MB');
    expect(dungLuong(300)).toBe('1 KB');
    expect(dungLuong(1000 * 1024)).toBe('1.000 KB');
    datNgonNguSo('en');
    expect(dungLuong(1.5 * 1024 * 1024)).toBe('1.5 MB');
    expect(dungLuong(1000 * 1024)).toBe('1,000 KB');
  });
});
