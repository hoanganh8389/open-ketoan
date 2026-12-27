// [2026-12-27 06:57 PM Võ Hoàng] PHASE-047 — VFER-017 lát 4: ngày giờ và số ở các màn Mua hàng còn lại (hợp đồng, giá mua, lịch sử, nhật ký, hoá đơn đầu vào, cài đặt, tệp đính kèm) qua lib/format (đóng góp)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { dateTime, datNgonNguSo } from '@/lib/format';
import { docVnd } from '@/phan-he/mua-hang/du-lieu';
import * as tepDinhKem from '@/phan-he/mua-hang/dinh-kem/TepDinhKem';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Tệp đã đổi ở lát này: ngày giờ qua `date` / `dateTime`, số qua `num`; không còn tự định dạng bằng locale cứng hay `toFixed`. */
const TEP = [
  'phan-he/mua-hang/hop-dong/BaoCaoHopDong.tsx',
  'phan-he/mua-hang/hop-dong/ChiTietNhanDien.tsx',
  'phan-he/mua-hang/hop-dong/GiaVaChinhSach.tsx',
  'phan-he/mua-hang/hop-dong/KyThanhToan.tsx',
  'phan-he/mua-hang/hop-dong/NhanDienScan.tsx',
  'phan-he/mua-hang/gia-mua/GiaNccTheoMa.tsx',
  'phan-he/mua-hang/gia-mua/LichSuBangGia.tsx',
  'phan-he/mua-hang/thanh-phan/LichSu.tsx',
  'phan-he/mua-hang/thanh-phan/LichSuDieuChinh.tsx',
  'phan-he/mua-hang/nhat-ky/NhatKyMuaPage.tsx',
  'phan-he/mua-hang/hoa-don/HoaDonNccPage.tsx',
  'phan-he/mua-hang/hoa-don/HoaDonModal.tsx',
  'phan-he/mua-hang/cai-dat/CaiDatMuaPage.tsx',
  'phan-he/mua-hang/dinh-kem/TepDinhKem.tsx',
];

/** Cỡ tệp của bảng tệp đính kèm (chưa xuất trước lát này ⇒ test đỏ đúng chỗ). */
const kichThuocTep = (n: number): string => {
  const f = (tepDinhKem as Record<string, unknown>).kichThuocTep;
  if (typeof f !== 'function') throw new Error('TepDinhKem chưa xuất kichThuocTep');
  return (f as (n: number) => string)(n);
};

describe('VFER-017 lát 4 — ngày giờ và số ở các màn Mua hàng còn lại', () => {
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

  it('ngày giờ một kiểu dd/mm/yyyy HH:mm giờ Việt Nam, không đổi theo ngôn ngữ (Q-I18N-2)', () => {
    datNgonNguSo('vi');
    const vi = dateTime('2026-12-27T18:30:05Z');
    datNgonNguSo('en');
    expect(dateTime('2026-12-27T18:30:05Z')).toBe(vi);
    expect(vi).toBe('28/12/2026 01:30');
  });

  it('cỡ tệp đính kèm: số lẻ theo ngôn ngữ đang chọn', () => {
    datNgonNguSo('vi');
    expect(kichThuocTep(1.5 * 1024 * 1024)).toBe('1,5 MB');
    expect(kichThuocTep(2 * 1024 * 1024)).toBe('2,0 MB');
    expect(kichThuocTep(300)).toBe('1 KB');
    expect(kichThuocTep(1000 * 1024)).toBe('1.000 KB');
    datNgonNguSo('en');
    expect(kichThuocTep(1.5 * 1024 * 1024)).toBe('1.5 MB');
    expect(kichThuocTep(1000 * 1024)).toBe('1,000 KB');
  });

  it('ô số dư nợ nhãn (Cài đặt mua hàng) đọc bằng docVnd: đúng ở cả hai ngôn ngữ', () => {
    const txt = readFileSync(resolve(SRC, 'phan-he/mua-hang/cai-dat/CaiDatMuaPage.tsx'), 'utf8');
    expect(txt).toMatch(/amount: docVnd\(ob\.amount\)/);
    datNgonNguSo('vi');
    expect(docVnd('1.500.000')).toBe(1500000);
    expect(docVnd('1.500.000,4')).toBe(1500000);
    datNgonNguSo('en');
    expect(docVnd('1,500,000')).toBe(1500000);
    expect(docVnd('1,500,000.6')).toBe(1500001);
  });
});
