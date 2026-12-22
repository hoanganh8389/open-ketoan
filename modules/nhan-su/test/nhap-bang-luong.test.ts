/** Nhập Excel đầu vào bảng lương nháp — đọc ô (hàm thuần) và tệp mẫu của màn (api giả). Không CSDL. */
// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: test đọc ô và tệp mẫu (đóng góp)
import { describe, expect, it } from 'vitest';
import type { UiKitApi } from '@ketoan/ui-kit';
import { docBangLuong } from '../api/domain/nhap-excel.js';
import { QUICK_ITEMS } from '../api/domain/luong.js';
import { nhapBangLuong } from '../web/nhap-excel.js';
import type { Run } from '../web/lib.js';

describe('nhập bảng lương — đọc ô', () => {
  it('chỉ ô có giá trị vào `set`; số kiểu Việt; khoản nhập nhanh theo mã; 0 vẫn giữ (để xoá khoản)', () => {
    const d = docBangLuong({ employeeCode: ' NV1 ', paidDays: '24,5', otWeekday: '', NANG_SUAT: '1.500.000', AN_CA: '0', otherDeductions: '200000' }, QUICK_ITEMS, false);
    expect(d.errors).toEqual([]);
    expect(d.value).toEqual({ employeeCode: 'NV1', set: { paidDays: 24.5, otherDeductions: 200_000 }, quick: { NANG_SUAT: 1_500_000, AN_CA: 0 } });
  });
  it('chữ ở ô số, số âm → lỗi theo tên cột', () => {
    const d = docBangLuong({ employeeCode: 'NV1', paidDays: 'abc', advance: '-5', PHU_CAP_KHAC: '-1' }, QUICK_ITEMS, false);
    expect(d.errors).toEqual(['Công hưởng lương "abc" không phải số', 'Tạm ứng thêm không được âm', 'Phụ cấp khác, thưởng không được âm']);
  });
  it('bảng lấy công từ bảng công đã chốt: ô công / giờ có số thì chặn, ô tiền vẫn nhận', () => {
    const d = docBangLuong({ employeeCode: 'NV1', paidDays: '20', nightHours: '2', AN_CA: '730000' }, QUICK_ITEMS, true);
    expect(d.errors).toHaveLength(2);
    expect(d.errors[0]).toContain('Bảng công (NSU06)');
    expect(d.value.set).toEqual({});
    expect(d.value.quick).toEqual({ AN_CA: 730_000 });
  });
});

describe('nhập bảng lương — tệp mẫu của màn', () => {
  const line = (code: string, over: Record<string, unknown> = {}) => ({
    id: code, employeeId: `id-${code}`, employeeCode: code, employeeName: `Tên ${code}`, contractNo: null, result: null, warnings: [],
    inputs: { employeeId: `id-${code}`, paidDays: 26, unpaidDays: 0, otWeekday: 2, otWeekend: 0, otHoliday: 0, nightHours: 0, otNightHours: 0,
      items: [{ code: 'NANG_SUAT', label: 'Năng suất, hoa hồng', tax: 'taxable', amount: 1_000_000 }], advance: 0, recovery: 0, otherDeductions: 50_000 },
    ...over,
  });
  const runOf = (over: Partial<Run> = {}) => ({ id: '7', period: '2026-11', branchCode: 'CN01', lines: [line('NV1'), line('NV2', { masked: true, inputs: null })], ...over }) as unknown as Run;
  const api = (r: Run) => ({ get: async () => r, post: async (p: string, b: unknown) => ({ p, b }) }) as unknown as UiKitApi;

  it('điền sẵn số đang có theo thứ tự cột; bỏ dòng lương bảo mật bị che', async () => {
    const r = runOf();
    const k = nhapBangLuong(api(r), r, '/app/nhan-su/bang-luong');
    const rows = await k.mau!();
    expect(rows).toHaveLength(1);
    const hang = Object.fromEntries(k.fields.map((f, i) => [f.key, rows[0]![i]]));
    expect(hang).toMatchObject({ employeeCode: 'NV1', paidDays: '26', otWeekday: '2', NANG_SUAT: '1000000', AN_CA: '', otherDeductions: '50000' });
  });
  it('bảng có bảng công đã chốt: cột công / giờ trong tệp mẫu để trống; gửi máy chủ bỏ cột họ tên', async () => {
    const r = runOf({ timesheetId: '3' });
    const k = nhapBangLuong(api(r), r, '/app/nhan-su/bang-luong');
    const mau = await k.mau!();
    const hang = Object.fromEntries(k.fields.map((f, i) => [f.key, mau[0]![i]]));
    expect([hang.paidDays, hang.otWeekday, hang.NANG_SUAT]).toEqual(['', '', '1000000']);
    const sent = (await k.run([{ _row: '2', employeeCode: 'NV1', employeeName: 'x', AN_CA: '1' }], { dryRun: true, mode: 'update' })) as unknown as { p: string; b: any };
    expect(sent.p).toBe('/api/v1/m/nhan-su/bang-luong/7/nhap');
    expect(sent.b).toEqual({ dryRun: true, rows: [{ employeeCode: 'NV1', AN_CA: '1', row: 2 }] });
  });
});
