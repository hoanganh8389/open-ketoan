// [2026-12-27 07:13 PM Võ Hoàng] PHASE-047 — VFER-017 lát 6: ngày giờ và số ở nhóm Mua hàng / Kho / công cụ (bảng giá mua, mẫu đơn NCC, nhập lỗi, cầu nối, báo cáo mua, công thức tồn max, thẩm quyền xuất, Thử API, Tra mã) qua lib/format (đóng góp)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { datNgonNguSo } from '@/lib/format';
import * as bangGiaMua from '@/phan-he/mua-hang/bang-gia-mua/BangGiaMuaPage';
import * as mauDonNcc from '@/phan-he/mua-hang/chung-tu/MauDonNcc';
import * as thamQuyen from '@/phan-he/kho/chuyen-kho/ThamQuyenXuat';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const doc = (tep: string) => readFileSync(resolve(SRC, tep), 'utf8');

/** Tệp đã đổi ở lát này: ngày giờ qua `date` / `dateTime`, số qua `num`; không còn tự định dạng bằng locale cứng hay `toFixed`. */
const TEP = [
  'phan-he/mua-hang/bang-gia-mua/BangGiaMuaPage.tsx',
  'phan-he/mua-hang/chung-tu/MauDonNcc.tsx',
  'phan-he/mua-hang/chung-tu/NhapLoi.tsx',
  'phan-he/mua-hang/hoa-don/TinhTrangCauNoi.tsx',
  'phan-he/mua-hang/mauIn/baoCaoMua.tsx',
  'phan-he/mua-hang/thanh-phan/BangGiaMua.tsx',
  'phan-he/mua-hang/ton-max/CongThucPage.tsx',
  'phan-he/kho/chuyen-kho/ThamQuyenXuat.tsx',
  'phan-he/api/thu-api/ThuApiPage.tsx',
  'phan-he/dev/tra-ma/TraMaPage.tsx',
];

/** Lấy hàm xuất của một tệp màn (chưa xuất trước lát này ⇒ test đỏ đúng chỗ). */
function ham<A extends unknown[], R>(mod: unknown, ten: string): (...a: A) => R {
  const f = (mod as Record<string, unknown>)[ten];
  if (typeof f !== 'function') throw new Error(`chưa xuất ${ten}`);
  return f as (...a: A) => R;
}

describe('VFER-017 lát 6 — ngày giờ và số ở nhóm Mua hàng / Kho / công cụ', () => {
  afterEach(() => datNgonNguSo('vi'));

  it('các tệp đã đổi không còn toLocaleString / toLocaleDateString / toLocaleTimeString hay toFixed', () => {
    const sai: string[] = [];
    for (const tep of TEP) {
      doc(tep).split('\n').forEach((dong, i) => {
        if (/\.toLocale(Date|Time)?String\(|\.toFixed\(/.test(dong)) sai.push(`${tep}:${i + 1}`);
      });
    }
    expect(sai).toEqual([]);
  });

  it('tiền ở thẩm quyền xuất: tròn đồng, dấu nhóm nghìn theo ngôn ngữ', () => {
    const vnd = ham<[unknown], string>(thamQuyen, 'vnd');
    datNgonNguSo('vi');
    expect(vnd(50_000_000)).toBe('50.000.000 đ');
    expect(vnd(1234.6)).toBe('1.235 đ');
    expect(vnd(null)).toBe('0 đ');
    datNgonNguSo('en');
    expect(vnd(50_000_000)).toBe('50,000,000 đ');
  });

  it('giờ hết hạn ở thẩm quyền xuất: dd/mm/yyyy HH:mm giờ Việt Nam ở cả hai ngôn ngữ (Q-I18N-2)', () => {
    const gio = ham<[string | null | undefined], string>(thamQuyen, 'gio');
    datNgonNguSo('vi');
    expect(gio('2026-12-27T10:00:00.000Z')).toBe('27/12/2026 17:00');
    datNgonNguSo('en');
    expect(gio('2026-12-27T10:00:00.000Z')).toBe('27/12/2026 17:00');
    expect(gio(null)).toBe('');
  });

  it('% chiết khấu ở bảng giá mua MH38: số lẻ theo ngôn ngữ', () => {
    const pct = ham<[number], string>(bangGiaMua, 'pct');
    datNgonNguSo('vi');
    expect(pct(12.5)).toBe('12,5%');
    expect(pct(3.456)).toBe('3,46%');
    datNgonNguSo('en');
    expect(pct(12.5)).toBe('12.5%');
  });

  it('giờ đặt hàng trên mẫu đơn NCC: giờ lập theo giờ Việt Nam + ngày đơn, không đổi theo ngôn ngữ', () => {
    const gioDat = ham<[{ createdAt?: string; docDate: string }], string>(mauDonNcc, 'gioDatHang');
    datNgonNguSo('vi');
    expect(gioDat({ createdAt: '2026-12-27T18:30:05Z', docDate: '2026-12-28' })).toBe('01:30 28/12/2026');
    datNgonNguSo('en');
    expect(gioDat({ createdAt: '2026-12-27T18:30:05Z', docDate: '2026-12-28' })).toBe('01:30 28/12/2026');
  });

  it('Excel mẫu đơn NCC lấy quy cách bằng số gốc, không đọc ngược chữ đã định dạng', () => {
    expect(doc('phan-he/mua-hang/chung-tu/MauDonNcc.tsx')).not.toMatch(/String\(x\.pack\)/);
  });

  it('ô hệ số và các ô số lẻ của công thức tồn max đọc / hiện theo ngôn ngữ (NumInput), không cứng dấu phẩy', () => {
    const txt = doc('phan-he/mua-hang/ton-max/CongThucPage.tsx');
    expect(txt).not.toMatch(/replace\('\.', ','\)/);
    expect(txt).not.toMatch(/import \{[^}]*\bnum\b[^}]*\} from '\.\/api'/);
    expect(txt).toMatch(/<NumInput[^>]*value=\{t\.factor \?\? 1\}/);
  });

  it('thời gian một vết ở Tra mã: số lẻ theo ngôn ngữ', () => {
    expect(doc('phan-he/dev/tra-ma/TraMaPage.tsx')).toMatch(/num\(t\.durationMs, 1\)/);
  });
});
