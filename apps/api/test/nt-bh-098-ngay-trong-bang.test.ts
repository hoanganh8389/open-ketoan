// [2026-12-07 12:05 PM Võ Hoàng] NGHIEM-THU — test phiếu NT-BH-098: ngày dd/mm/yyyy, ngày giờ dd/mm/yyyy HH:mm giờ Việt Nam ở hàm dùng chung và module pos; rà mã cột ngày module pos (đóng góp)
/**
 * NT-BH-098 §2 L1–L7, §4 lệch chuẩn 1, 3, 4, 5, 6.
 *   - Hàm chung giao diện (`apps/web/src/lib/format.ts`): date / dateTime / kyNgay / ngayExcel.
 *   - Hàm của module pos (`modules/pos/web/lib.tsx`): ngay / time / ky — cùng luật (module không import apps/web).
 *   - Rà mã: bảng lưới có kiểu `datetime` (Core + hợp đồng ui-kit), xuất Excel ô ngày thật; các màn pos trong phạm vi không còn
 *     cắt chuỗi giờ UTC / toLocaleString trên ngày / kỳ ISO trong tiêu đề Excel.
 * Hàm thuần — nạp bằng đường dẫn tệp (vitest dịch TS), không qua cơ sở dữ liệu.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const src = (p: string) => readFileSync(root(p), 'utf8');

type Fmt = {
  date: (v: string | null | undefined) => string;
  dateTime: (v: string | Date | null | undefined) => string;
  kyNgay: (from?: string | null, to?: string | null) => string;
  ngayExcel: (v: string | Date | null | undefined, coGio?: boolean) => Date | null;
};
type PosLib = { ngay: (v: string | null | undefined) => string; time: (v: string | null | undefined) => string; ky: (f?: string | null, t?: string | null) => string };

let f: Fmt;
let pos: PosLib;
beforeAll(async () => {
  f = (await import(pathToFileURL(root('apps/web/src/lib/format.ts')).href)) as Fmt;
  pos = (await import(pathToFileURL(root('modules/pos/web/lib.tsx')).href)) as PosLib;
});

describe('NT-BH-098 — hàm ngày dùng chung (format.ts)', () => {
  it('L1: ngày YYYY-MM-DD → dd/mm/yyyy', () => {
    expect(f.date('2026-12-04')).toBe('04/12/2026');
    expect(f.date('2026-01-05')).toBe('05/01/2026');
  });
  it('L3: thời điểm UTC lấy ngày theo giờ Việt Nam (không cắt chuỗi)', () => {
    expect(f.date('2026-12-03T18:00:00Z')).toBe('04/12/2026');
    expect(f.date('2026-12-03T17:30:00.000Z')).toBe('04/12/2026'); // 00:30 sáng 04/12 giờ Việt Nam (§3.3)
    expect(f.date('2026-12-04T10:00:00+07:00')).toBe('04/12/2026');
  });
  it('L2: ngày giờ dd/mm/yyyy HH:mm giờ Việt Nam, 24 giờ, không giây', () => {
    expect(f.dateTime('2026-12-04T07:30:00.000Z')).toBe('04/12/2026 14:30');
    expect(f.dateTime('2026-12-03T17:30:00Z')).toBe('04/12/2026 00:30');
    expect(f.dateTime(new Date(Date.UTC(2026, 11, 4, 7, 30, 5)))).toBe('04/12/2026 14:30');
    expect(f.dateTime('2026-12-04 14:30:00')).toBe('04/12/2026 14:30'); // giờ ghi sẵn không múi: giữ nguyên
    expect(f.dateTime('2026-12-04')).toBe('04/12/2026');
  });
  it('lệch chuẩn 5: 23:59 ngày 31/12 giờ Việt Nam (16:59 UTC)', () => {
    expect(f.dateTime('2026-12-31T16:59:00Z')).toBe('31/12/2026 23:59');
    expect(f.date('2026-12-31T16:59:00Z')).toBe('31/12/2026');
  });
  it('lệch chuẩn 1, 3: trống → trống; chuỗi lạ giữ nguyên, không "Invalid Date"', () => {
    expect(f.date('')).toBe('');
    expect(f.date(null)).toBe('');
    expect(f.dateTime(undefined)).toBe('');
    expect(f.date('không hạn')).toBe('không hạn');
    expect(f.dateTime('abc')).toBe('abc');
    expect(f.date('2026-12')).toBe('2026-12');
  });
  it('L7: kỳ dd/mm/yyyy – dd/mm/yyyy', () => {
    expect(f.kyNgay('2026-12-01', '2026-12-07')).toBe('01/12/2026 – 07/12/2026');
    expect(f.kyNgay('2026-12-01', '')).toBe('01/12/2026');
  });
  it('L6: ô Excel ngày thật theo giờ Việt Nam (ExcelJS ghi Date theo UTC)', () => {
    expect(f.ngayExcel('2026-12-04')?.toISOString()).toBe('2026-12-04T00:00:00.000Z');
    expect(f.ngayExcel('2026-12-03T17:30:00Z')?.toISOString()).toBe('2026-12-04T00:00:00.000Z');
    expect(f.ngayExcel('2026-12-04T07:30:00Z', true)?.toISOString()).toBe('2026-12-04T14:30:00.000Z');
    expect(f.ngayExcel('abc')).toBeNull();
    expect(f.ngayExcel('')).toBeNull();
  });
  it('lệch chuẩn 6: sắp theo giá trị gốc qua hai năm', () => {
    const goc = ['2027-01-02', '2026-12-30', '2026-11-30', '2026-12-01'].sort();
    expect(goc.map(f.date)).toEqual(['30/11/2026', '01/12/2026', '30/12/2026', '02/01/2027']);
  });
});

describe('NT-BH-098 — hàm ngày của module pos (lib.tsx) cùng luật', () => {
  it('time: dd/mm/yyyy HH:mm giờ Việt Nam (trước: "14:30 04/12", không năm)', () => {
    expect(pos.time('2026-12-04T07:30:00.000Z')).toBe('04/12/2026 14:30');
    expect(pos.time('2026-12-03T17:30:00Z')).toBe('04/12/2026 00:30');
    expect(pos.time('')).toBe('');
  });
  it('ngay / ky', () => {
    expect(pos.ngay('2026-12-04')).toBe('04/12/2026');
    expect(pos.ngay('2026-12-03T18:00:00Z')).toBe('04/12/2026');
    expect(pos.ky('2026-12-01', '2026-12-07')).toBe('01/12/2026 – 07/12/2026');
  });
  it('cùng kết quả với hàm chung', () => {
    for (const v of ['2026-12-04', '2026-12-03T17:30:00Z', '2026-12-31T16:59:00Z', '2026-12-04 08:05:00', 'abc']) {
      expect(pos.time(v)).toBe(f.dateTime(v));
      expect(pos.ngay(v)).toBe(f.date(v));
    }
  });
});

describe('NT-BH-098 — rà mã', () => {
  it('T3 / H1: bảng lưới Core + hợp đồng ui-kit có kiểu datetime; Excel ô ngày thật', () => {
    const grid = src('apps/web/src/components/DataGrid.tsx');
    expect(grid).toMatch(/export type ColType = [^;]*'datetime'/);
    expect(grid).toMatch(/c\.type === 'datetime'\) return ngayExcel\(String\(v\), true\)/);
    expect(grid).toMatch(/numFmt\[ci\] = 'dd\/mm\/yyyy hh:mm'/);
    expect(src('packages/ui-kit/src/grid.tsx')).toMatch(/export type GridColType = [^;]*'datetime'/);
    expect(src('apps/web/src/lib/excelChuan.ts')).toMatch(/c\.value instanceof Date/);
  });
  it('T4: màn pos trong phạm vi — cột ngày giờ khai kiểu, không cắt chuỗi giờ UTC, không toLocaleString trên ngày, kỳ tiêu đề không ISO', () => {
    const screens = ['DonBanPage', 'TraHangPage', 'SoCaPage', 'DonMatMangChoDuyet', 'KenhBanPage', 'YeuCauTraQuaHan', 'lich-su-mua', 'CanhBaoPage', 'KhachHangPage', 'ChiPhiKmPage',
      'QuyetToanQuaPage', 'khuyen-mai/CanhBaoXuLy', 'khuyen-mai/NhanVienQuaTay', 'khuyen-mai/HanMucForm', 'khuyen-mai/KiemSoatTab', 'khuyen-mai/HanMucTab'];
    for (const s of screens) {
      const t = src(`modules/pos/web/screens/${s}.tsx`);
      expect(t, s).not.toMatch(/new Date\([^)]*\)\.toLocaleString/);
      expect(t, s).not.toMatch(/At\.slice\(0, 1[06]\)/);
      expect(t, s).not.toMatch(/\.from\} – \$\{[a-zA-Z.?]*\.to\}/);
      expect(t, s).not.toMatch(/render: \(r\) => time\(r\.[a-zA-Z]+\) \}/); // cột ngày giờ khai type: 'datetime' thay vì tự render
    }
    expect(src('modules/pos/web/screens/DonBanPage.tsx')).toMatch(/key: 'createdAt', header: 'Ngày giờ', type: 'datetime'/);
    expect(src('modules/pos/web/screens/khuyen-mai/NhanVienQuaTay.tsx')).toMatch(/key: 'grantedAt', header: 'Lúc chọn', type: 'datetime'/);
    expect(src('modules/pos/web/screens/khuyen-mai/KiemSoatTab.tsx')).toMatch(/render: \(r\) => \(r\.to \? ngay\(r\.to\) : 'không hạn'\)/);
    expect(src('modules/pos/web/screens/khuyen-mai/HanMucTab.tsx')).toMatch(/value: \(p\) => p\.validFrom, render:/);
  });
});
