/** Nhập Excel nhân sự — phía màn: loại hồ sơ thêm mã mới vào DM04 trước khi ghi, đồng bộ họ tên sau khi ghi; tệp mẫu ngày công điền sẵn. */
// [2026-12-16 10:58 PM khanhtd] PHASE-044 — nhập Excel: test bộ khai loại nhập của màn (api giả) (đóng góp)
import { describe, expect, it } from 'vitest';
import type { ImportResult, UiKitApi } from '@ketoan/ui-kit';
import { docNgayCong, docNhanVien } from '../api/domain/nhap-excel.js';
import { dongGui, nhapHoSo, nhapNgayCong } from '../web/nhap-excel.js';
import type { Timesheet } from '../web/lib.js';

function apiGia(tra: (path: string, body: any) => unknown) {
  const goi: [string, string, any][] = [];
  const api = {
    get: async (p: string) => { goi.push(['GET', p, null]); return tra(p, null); },
    post: async (p: string, b: unknown) => { goi.push(['POST', p, b]); return tra(p, b); },
    put: async (p: string, b: unknown) => { goi.push(['PUT', p, b]); return {}; },
  } as unknown as UiKitApi;
  return { api, goi };
}
const kq = (rows: ImportResult['rows']): ImportResult => ({ created: 0, updated: 0, failed: 0, rows });

describe('nhập Excel — màn nhân sự', () => {
  it('dòng gửi máy chủ: _row → row', () => {
    expect(dongGui([{ _row: '5', code: 'NV1' }])).toEqual([{ code: 'NV1', row: 5 }]);
  });

  it('hồ sơ ghi thật: mã mới chưa có ở DM04 thêm trước; dòng cập nhật đổi tên thì DM04 đổi theo, giữ ghi chú DM04', async () => {
    const dm04 = [{ code: 'NV2', name: 'Tên cũ', parentCode: null, note: 'ghi chú DM04', isActive: true, extra: {} }];
    const { api, goi } = apiGia((p, b) => {
      if (p === '/api/v1/dimensions/employee') return dm04;
      return kq([
        { row: 2, key: 'NV1', action: b.dryRun ? 'create' : 'create', errors: [], values: { fullName: 'Người Mới' } },
        { row: 3, key: 'NV2', action: 'update', errors: [], values: { fullName: 'Tên mới' } },
        { row: 4, key: 'NV3', action: 'error', errors: ['x'], values: { fullName: 'Lỗi' } },
      ]);
    });
    await nhapHoSo(api, () => true, '/app/nhan-su/nhan-vien').run([{ _row: '2', code: 'NV1' }], { dryRun: false, mode: 'both' });
    expect(goi.map(([m, p, b]) => [m, p, b?.dryRun ?? b?.name])).toEqual([
      ['GET', '/api/v1/dimensions/employee', undefined],
      ['POST', '/api/v1/m/nhan-su/nhap/nhan-vien', true],
      ['PUT', '/api/v1/dimensions/employee/NV1', 'Người Mới'],
      ['POST', '/api/v1/m/nhan-su/nhap/nhan-vien', false],
      ['PUT', '/api/v1/dimensions/employee/NV2', 'Tên mới'],
    ]);
    expect(goi[4]![2]).toMatchObject({ note: 'ghi chú DM04', isActive: true });
  });

  it('hồ sơ không có quyền danh mục: không chạm DM04; chạy thử chỉ một lần gọi', async () => {
    const { api, goi } = apiGia(() => kq([]));
    await nhapHoSo(api, () => false, '').run([], { dryRun: true, mode: 'both' });
    expect(goi.map(([m, p]) => [m, p])).toEqual([['POST', '/api/v1/m/nhan-su/nhap/nhan-vien']]);
  });

  it('cột tệp mẫu khớp khoá máy chủ đọc; tệp mẫu ngày công điền sẵn theo thứ tự cột, đọc lại được', async () => {
    const hs = nhapHoSo(apiGia(() => null).api, () => true, '');
    const doc = docNhanVien(Object.fromEntries(hs.fields.map((f) => [f.key, f.example ?? ''])));
    expect(doc.errors).toEqual([]);
    const ts = { id: '9', period: '2026-12', branchCode: 'CN01' } as Timesheet;
    const { api } = apiGia(() => ({ ...ts, employees: [{ employeeCode: 'NV1', employeeName: 'A', days: [{ date: '2026-12-02', code: 'X/2', halfCode: 'P', shiftCode: null, otHours: 1.5, otNightHours: 0, note: '' }, { date: '2026-12-03', code: 'G', halfCode: null, shiftCode: null, otHours: 0, otNightHours: 0, workHours: 3, note: '' }] }] }));
    const k = nhapNgayCong(api, ts, '');
    const mau = await k.mau!();
    expect(mau).toEqual([['NV1', 'A', '02/12/2026', 'X/2', 'P', '', '1,5', '', '', '', ''], ['NV1', 'A', '03/12/2026', 'G', '', '', '', '', '', '3', '']]);
    const cells = Object.fromEntries(k.fields.map((f, i) => [f.key, mau[0]![i]]));
    expect(docNgayCong(cells)).toMatchObject({ errors: [], value: { date: '2026-12-02', code: 'X/2', halfCode: 'P', otHours: 1.5 } });
    const g = Object.fromEntries(k.fields.map((f, i) => [f.key, mau[1]![i]]));
    expect(docNgayCong(g)).toMatchObject({ errors: [], value: { date: '2026-12-03', code: 'G', workHours: 3 } });
    expect(k.dich).toBe('Bảng công kỳ 12/2026 · chi nhánh CN01');
  });
});
