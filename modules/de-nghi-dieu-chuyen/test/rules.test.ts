// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-056: test thuần luật đề nghị điều chuyển (đóng góp)
import { describe, expect, it } from 'vitest';
import { branchFromRead, canChange, checkLines, formatNo, normalizeExp, periodOf, receiveCandidates, seesSenderStock, stripSenderStock } from '../api/domain/rules.js';

const names = new Map([['SUA01', { name: 'Sữa 01', unit: 'Hộp', active: true }], ['NGUNG', { name: 'Ngừng', unit: 'Cái', active: false }]]);

describe('NT-BH-056 — luật đề nghị điều chuyển', () => {
  it('số đề nghị DNDC-<chi nhánh>-<yyMM>-<4 số>', () => {
    expect(periodOf('2026-11-28')).toBe('2611');
    expect(formatNo('08004', '2611', 7)).toBe('DNDC-08004-2611-0007');
  });

  it('hạn dùng: yyyy-mm-dd / dd/mm/yyyy, trống = null, sai = undefined', () => {
    expect(normalizeExp('2027-06-30')).toBe('2027-06-30');
    expect(normalizeExp('30/06/2027')).toBe('2027-06-30');
    expect(normalizeExp('')).toBeNull();
    expect(normalizeExp('31/02/2027')).toBeUndefined();
    expect(normalizeExp('06-30-2027')).toBeUndefined();
  });

  it('bỏ dòng thiếu mã / SL ≤ 0 (như máy bán cũ), cộng SL theo mã so với tồn', () => {
    const c = checkLines([{ sku: 'SUA01', qty: 3 }, { sku: '', qty: 5 }, { sku: 'SUA01', qty: 0 }, { sku: 'SUA01', qty: 2 }], names, new Map([['SUA01', 5]]));
    expect(c.findings).toEqual([]);
    expect(c.lines.map((l) => [l.lineKey, l.qty, l.name, l.unit, l.stock])).toEqual([['L1', 3, 'Sữa 01', 'Hộp', 5], ['L2', 2, 'Sữa 01', 'Hộp', 5]]);
    expect(c.totalQty).toBe(5);
    const over = checkLines([{ sku: 'SUA01', qty: 4 }, { sku: 'SUA01', qty: 2 }], names, new Map([['SUA01', 5]]));
    expect(over.findings.map((f) => [f.code, f.field])).toEqual([['DNDC_OVER_STOCK', 'lines[0].qty']]);
    expect(over.findings[0]!.title).toBe('Sản phẩm SUA01 chỉ còn 5, không thể điều chuyển 6');
  });

  it('chặn: không có dòng, mã lạ, mã ngừng, hạn dùng sai dạng', () => {
    expect(checkLines([], names, new Map()).findings.map((f) => f.code)).toEqual(['DNDC_NO_LINES']);
    const c = checkLines([{ sku: 'LA', qty: 1 }, { sku: 'NGUNG', qty: 1 }, { sku: 'SUA01', qty: 1, expDate: '2027/06/30' }], names, new Map([['SUA01', 9], ['NGUNG', 9], ['LA', 9]]));
    expect(c.findings.map((f) => [f.code, f.field])).toEqual([
      ['DNDC_SKU_UNKNOWN', 'lines[0].sku'], ['DNDC_SKU_INACTIVE', 'lines[1].sku'], ['DNDC_EXP_FORMAT', 'lines[2].expDate'],
    ]);
  });

  it('chi nhánh nhận: cùng cấp trên + cấp trên (cấp trên đứng đầu), bỏ chính mình và chi nhánh ngừng', () => {
    const all = [
      { code: 'TPT', name: 'Tỉnh Phú Thọ', parentCode: null, active: true },
      { code: '08004', name: 'Lâm Thao', parentCode: 'TPT', active: true },
      { code: '08028', name: 'Tiên Cát', parentCode: 'TPT', active: true },
      { code: '08032', name: 'Hùng Lô', parentCode: 'TPT', active: false },
      { code: 'HN01', name: 'Hà Nội 01', parentCode: 'THN', active: true },
      { code: 'THN', name: 'Hà Nội', parentCode: null, active: true },
    ];
    expect(receiveCandidates('08004', all).map((b) => [b.code, b.isParent])).toEqual([['TPT', true], ['08028', false]]);
    expect(receiveCandidates('TPT', all).map((b) => b.code)).toEqual(['THN']);
  });

  // [2026-12-02 05:18 PM Võ Hoàng] NGHIEM-THU — NT-BH-080: cấp trên theo cơ cấu DM16 (đóng góp)
  it('NT-BH-080 — cấp trên theo cơ cấu DM16 (unit_parent_code), không theo kho tổng (parent_code): CN02 thấy CN01 + CN03', () => {
    // DM16: CN02, CN03 cùng dưới CN01; parent_id (kho tổng mua hàng) lệch — chỉ CN02 có cha CN01.
    const rows = [
      { code: 'CN01', name: 'Chi nhánh 01', parent_code: null, unit_parent_code: null, is_active: true },
      { code: 'CN02', name: 'Cửa hàng 02', parent_code: 'CN01', unit_parent_code: 'CN01', is_active: true },
      { code: 'CN03', name: 'Cửa hàng 03', parent_code: null, unit_parent_code: 'CN01', is_active: null },
      { code: 'HN01', name: 'Hà Nội 01', parent_code: null, unit_parent_code: null, is_active: true },
    ];
    const all = rows.map(branchFromRead);
    expect(all[2]).toEqual({ code: 'CN03', name: 'Cửa hàng 03', parentCode: 'CN01', active: true });
    expect(receiveCandidates('CN02', all).map((b) => [b.code, b.isParent])).toEqual([['CN01', true], ['CN03', false]]);
    expect(receiveCandidates('CN03', all).map((b) => [b.code, b.isParent])).toEqual([['CN01', true], ['CN02', false]]);
    expect(receiveCandidates('CN01', all).map((b) => b.code)).toEqual(['HN01']);
  });

  it('sửa / huỷ: chỉ Chờ duyệt; người lập: chi nhánh mình, lập hôm nay; người duyệt: mọi lúc', () => {
    const p = { status: 'pending' as const, branchCode: '08004', docDate: '2026-11-27' };
    expect(canChange(p, { approver: false, branches: ['08004'], today: '2026-11-28' }).ok).toBe(false);
    expect(canChange({ ...p, docDate: '2026-11-28' }, { approver: false, branches: ['08004'], today: '2026-11-28' }).ok).toBe(true);
    expect(canChange({ ...p, docDate: '2026-11-28' }, { approver: false, branches: ['08028'], today: '2026-11-28' }).ok).toBe(false);
    expect(canChange(p, { approver: true, branches: null, today: '2026-11-28' }).ok).toBe(true);
    expect(canChange({ ...p, status: 'converted' }, { approver: true, branches: null, today: '2026-11-28' }).ok).toBe(false);
  });
  // [2026-12-04 05:17 PM Võ Hoàng] NGHIEM-THU — NT-BH-093 T3: tồn lúc tạo chỉ cho người của chi nhánh gửi / không giới hạn chi nhánh (đóng góp)
  it('NT-BH-093 T3 — tồn lúc tạo (lines[].stock): chi nhánh gửi / không giới hạn thấy; chỉ thuộc chi nhánh nhận → bỏ trường', () => {
    const p = { branchCode: 'CN02', toBranchCode: 'CN01', lines: [{ sku: 'SUA01', qty: 4, stock: 170 }, { sku: 'SUA02', qty: 1, stock: 6 }] };
    expect(seesSenderStock(null, 'CN02')).toBe(true);
    expect(seesSenderStock(['CN02'], 'CN02')).toBe(true);
    expect(seesSenderStock(['CN01', 'CN02'], 'CN02')).toBe(true);
    expect(seesSenderStock(['CN01'], 'CN02')).toBe(false);
    expect(seesSenderStock([], 'CN02')).toBe(false);
    expect(stripSenderStock(p, null).lines.map((l) => l.stock)).toEqual([170, 6]);
    expect(stripSenderStock(p, ['CN02']).lines.map((l) => l.stock)).toEqual([170, 6]);
    const recv = stripSenderStock(p, ['CN01']);
    expect(recv.lines).toEqual([{ sku: 'SUA01', qty: 4 }, { sku: 'SUA02', qty: 1 }]);
    expect(recv.lines.every((l) => !('stock' in l))).toBe(true);
    expect(recv).toMatchObject({ branchCode: 'CN02', toBranchCode: 'CN01' });
    expect(p.lines[0]).toEqual({ sku: 'SUA01', qty: 4, stock: 170 }); // không sửa đối tượng gốc
  });
});
