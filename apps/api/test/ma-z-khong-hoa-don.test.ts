// [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — test quy tắc mã đuôi Z (docs/nghiep-vu/72): laMaZ / kiemMaZ dùng chung + kiểm phiếu mua (taxPathChecks) (đóng góp)
import { describe, expect, it } from 'vitest';
import { kiemMaZ, laMaZ } from '@ketoan/contracts';
import { taxPathChecks, type PDoc, type PLine, type Product } from '@bizcity/mua-hang-domain';

describe('Mã đuôi Z — hàng không hoá đơn', () => {
  it('laMaZ: đuôi Z (bỏ khoảng trắng, không phân biệt hoa thường)', () => {
    expect(laMaZ('SP001Z')).toBe(true);
    expect(laMaZ(' sp001z ')).toBe(true);
    expect(laMaZ('SP001')).toBe(false);
    expect(laMaZ('ZSP001')).toBe(false);
  });

  it('kiemMaZ: phiếu Z chỉ mã Z, phiếu có hoá đơn không mã Z; báo mã Z còn thiếu', () => {
    expect(kiemMaZ(['SP001Z', 'SP002Z'], true)).toBeNull();
    expect(kiemMaZ(['SP001', 'SP002'], false)).toBeNull();
    expect(kiemMaZ(['', 'SP001'], false)).toBeNull();
    expect(kiemMaZ(['SP001', 'SP002', 'SP001Z', 'SP001'], true)).toBe(
      'Phiếu không hoá đơn (Z) chỉ được chứa mã hàng đuôi Z — mã sai: SP001, SP002 (chưa có mã đuôi Z thì bộ phận IT / quản trị danh mục tạo)');
    expect(kiemMaZ(['SP001', 'SP002'], true, (s) => s === 'SP001Z')).toBe(
      'Phiếu không hoá đơn (Z) chỉ được chứa mã hàng đuôi Z — mã sai: SP001, SP002 (chưa có mã SP002Z: bộ phận IT / quản trị danh mục tạo mã đuôi Z)');
    expect(kiemMaZ(['SP001Z', 'SP002'], false)).toBe('Phiếu có hoá đơn không được chứa mã đuôi Z — tách sang phiếu Z: SP001Z');
  });

  it('phiếu mua: phiếu Z / dòng bỏ tích Xuất VAT phải mã Z, dòng có hoá đơn không được mã Z — chặn duyệt', () => {
    const line = (sku: string, o: Partial<PLine> = {}): PLine => ({ lineKey: sku, sku, name: sku, unit: 'Lon', qty: 1, price: 1000, taxCode: 'V08', lineType: 'buy', ...o });
    const doc = (lines: PLine[], o: Partial<PDoc> = {}) => ({ kind: 'receipt', lines, ...o }) as PDoc;
    const products = [{ sku: 'SP001Z' }] as Product[];
    const codes = (d: PDoc) => taxPathChecks(d, { products }).map((c) => `${c.code}:${c.blocking}`);
    expect(codes(doc([line('SP001'), line('SP001Z', { xuatVat: false })]))).toEqual([]);
    expect(codes(doc([line('SP001Z')]))).toEqual(['tax_path_main:true']);
    expect(codes(doc([line('SP001', { xuatVat: false })]))).toEqual(['tax_path_z:true']);
    expect(codes(doc([line('SP001Z'), line('SP002Z')], { invoicePlan: { mode: 'none' } }))).toEqual([]);
    const z = taxPathChecks(doc([line('SP001'), line('SP002')], { invoicePlan: { mode: 'none' } }), { products });
    expect(z.map((c) => c.code)).toEqual(['tax_path_z']);
    expect(z[0]!.text).toMatch(/mã sai: SP001, SP002 \(chưa có mã SP002Z/);
    expect(codes(doc([line('SP001')], { kind: 'gift_in', gift: { source: 'ncc_extra', hasVat: false } }))).toEqual(['tax_path_z:true']);
    expect(codes(doc([line('SP001')], { kind: 'gift_in', gift: { source: 'ncc_extra', hasVat: true } }))).toEqual([]);
    expect(codes(doc([line('SP001Z')], { kind: 'order' }))).toEqual([]); // đơn đặt không kiểm (kiểm ở phiếu nhập)
  });
});
