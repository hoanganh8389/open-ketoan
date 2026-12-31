// [2026-12-31 11:45 AM kiennt] NT-HT-007 — luật màn Kiểm kê: tra mã, số đếm gồm phần chờ gửi, chặn nộp, phiếu đã kiểm (đóng góp)
import { describe, expect, it } from 'vitest';
import type { QueuedCount } from '../../../../../modules/kiem-ke-ksnb/web/queue';
import { apDung, chanNop, docSo, gioNgay, locDong, traMa, trangThaiNop, type DongDem } from './kiemKe';

const l = (sku: string, o: Partial<DongDem> = {}): DongDem => ({ sku, name: `Hàng ${sku}`, baseUnit: 'Lon', outerUnit: 'Thùng', outerRatio: 12, counted: null, notFound: false, photos: 0, barcodes: [], areas: [], ...o });
let k = 0;
const x = (sku: string, how: QueuedCount['how'], outer: number, loose: number, area?: string): QueuedCount => ({ clientId: `c${++k}`, sku, how, outer, loose, photos: [], note: '', at: '', device: '', ...(area ? { area } : {}) });
const kv = (area: string, qty: number) => ({ area, qty, by: 'Lan', mine: false });

describe('NT-HT-007 — số đếm hiện trên màn gồm phần chờ gửi', () => {
  it('thùng và lẻ quy ra đơn vị nhỏ; cộng thêm, đếm lại', () => {
    expect(apDung([l('A')], [x('A', 'dem', 2, 3), x('A', 'cong', 0, 5)], '')[0]!.counted).toBe(32);
    expect(apDung([l('A', { counted: 32 })], [x('A', 'lai', 1, 0)], '')[0]!.counted).toBe(12);
  });
  it('số ghi theo khu vực từ bản app trước, còn chờ gửi trên máy: hai khu vực cộng lại; đếm lại chỉ thay khu vực đó', () => {
    const co = l('A', { counted: 20, areas: [kv('Quầy sữa', 20)] });
    expect(apDung([co], [x('A', 'dem', 2, 3, 'Kho sau')], 'Tôi')[0]).toMatchObject({ counted: 47, areas: [{ area: 'Quầy sữa', qty: 20 }, { area: 'Kho sau', qty: 27, mine: true }] });
    expect(apDung([co], [x('A', 'lai', 0, 5, 'quầy sữa')], 'Tôi')[0]).toMatchObject({ counted: 5, areas: [{ area: 'Quầy sữa', qty: 5 }] });
    expect(apDung([co], [x('A', 'cong', 1, 0, 'Quầy sữa')], 'Tôi')[0]!.counted).toBe(32);
    expect(co.counted).toBe(20);
  });
  it('giữ phần đếm không ghi khu vực; đếm lại không khu vực thay toàn bộ', () => {
    const co = l('A', { counted: 23, areas: [kv('Quầy sữa', 20)] });
    expect(apDung([co], [x('A', 'lai', 0, 10, 'Quầy sữa')], '')[0]!.counted).toBe(13);
    expect(apDung([co], [x('A', 'lai', 0, 10)], '')[0]).toMatchObject({ counted: 10, areas: [] });
  });
  it('không tìm thấy = 0, sau đó thấy hàng thì đếm tiếp', () => {
    expect(apDung([l('A')], [x('A', 'khong-thay', 0, 0, 'Q')], '')[0]).toMatchObject({ counted: 0, notFound: true });
    expect(apDung([l('A')], [x('A', 'khong-thay', 0, 0, 'Q'), x('A', 'dem', 0, 4, 'Kho sau')], '')[0]).toMatchObject({ counted: 4, notFound: false });
  });
  it('mã không còn trong nhiệm vụ thì bỏ qua', () => {
    expect(apDung([l('A')], [x('Z', 'dem', 0, 4)], '')).toHaveLength(1);
  });
});

describe('NT-HT-007 — tra mã trên danh sách đã tải', () => {
  const ds = [l('110011001', { barcodes: ['8934673101234'] }), l('110011002', { barcodes: ['8934673991234', 'HOP-2'] }), l('BUT', { name: 'Bút bi nhiều màu' })];
  const ma = (q: string) => traMa(ds, q).map((d) => d.sku);
  it('đúng mã hàng hoặc mã vạch', () => {
    expect(ma('110011001')).toEqual(['110011001']);
    expect(ma(' 8934673991234 ')).toEqual(['110011002']);
    expect(ma('hop-2')).toEqual(['110011002']);
  });
  it('6 số cuối: một mặt hàng, hoặc nhiều mặt hàng trùng đuôi; dưới 4 số không đoán', () => {
    expect(ma('991234')).toEqual(['110011002']);
    expect(ma('1234')).toEqual(['110011001', '110011002']);
    expect(ma('234')).toEqual([]);
    expect(ma('999999')).toEqual([]);
  });
  it('lọc theo tên không dấu, mã', () => {
    expect(locDong(ds, 'but bi').map((d) => d.sku)).toEqual(['BUT']);
    expect(locDong(ds, '1002').map((d) => d.sku)).toEqual(['110011002']);
    expect(locDong(ds, '')).toHaveLength(3);
  });
});

describe('NT-HT-007 — số nhập, nộp, phiếu đã kiểm', () => {
  it('số nhập nhận dấu phẩy, không nhận số âm hay chữ', () => {
    expect([docSo('1,5'), docSo(''), docSo('12')]).toEqual([1.5, 0, 12]);
    expect([docSo('-1'), docSo('abc')].every(Number.isNaN)).toBe(true);
  });
  it('chặn nộp: mất mạng, còn chờ gửi, còn mặt hàng chưa đếm', () => {
    const du = { online: true, cho: 0, dangGui: false, chuaDem: 0 };
    expect([chanNop(du), chanNop({ ...du, online: false }), chanNop({ ...du, cho: 1 }), chanNop({ ...du, chuaDem: 2 })]).toEqual([null, 'mang', 'con_cho', 'chua_dem']);
  });
  it('phiếu đã nộp: ba trạng thái; giờ và ngày Việt Nam', () => {
    expect(['cho-dem-2', 'cho-chot', 'da-chot', 'da-lap-bb', 'hoan-thanh'].map((s) => trangThaiNop(s).nhan)).toEqual(['kk.cho_lan_2', 'kk.cho_duyet', 'kk.da_duyet', 'kk.da_duyet', 'kk.da_duyet']);
    expect(gioNgay('2026-12-22T17:20:00Z')).toEqual({ gio: '00:20', ngay: '23/12/2026' });
  });
});
