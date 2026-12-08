// [2026-12-07 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G4: thẻ Kiểm soát — mục kiểm soát cho ô chọn xổ xuống, 4 số theo kỳ, mục mặc định (đóng góp)
import { describe, expect, it } from 'vitest';
import { MUC_MAC_DINH, mucDangChon, mucKiemSoat, nhanMuc, soTheoKy, type KiemSoatSummary } from '../web/screens/khuyen-mai/kiem-soat-muc.js';
import { apChiNhanh, chamKy, chiNhanhDaChon, demTrangThai, locChuongTrinh, locKyChiNhanh, type MucLoc } from '../web/screens/khuyen-mai/loc-chuong-trinh.js';

/** Số liệu như ảnh góp ý 07/12: 3 cảnh báo chưa xử lý, 21 CT đang chạy, 18 chưa có đơn, 4 hết hạn, 6 đơn có áp, 3 dòng lệch. */
const S: KiemSoatSummary = {
  alertsOpen: 3, running: 21, unused: 18, expiring: 0, expired: 4, quotaNear: 0, quotaOut: 0, limitNear: 0, limitOut: 0, budgetNear: 0, budgetOver: 0,
  orders: 6, revenue: 1_034_000, discount: 100_000, gifts: 3, findings: 3, giftShortOrders: 0, manualLines: 0, manualAmount: 0, manualGiftLines: 0, manualGiftValue: 0,
  offlinePending: 0, offlineOver: 0,
};

describe('NT-BH-097 G4 — thẻ Kiểm soát: ô chọn Mục kiểm soát', () => {
  it('3.3: đủ quyền → 16 mục theo thứ tự ô thẻ cũ, số đúng, mặc định "Cảnh báo chưa xử lý (3)" mở bảng lệch phạm vi lọc Chưa xử lý', () => {
    const list = mucKiemSoat(S, { expiryDays: 3, canCost: true });
    expect(list.map((m) => m.key)).toEqual(['alerts', 'running', 'unused', 'expiring', 'expired', 'quotas', 'limits', 'budgets', 'findings', 'gift-short', 'gift-over', 'zero-price', 'manual', 'manual-gifts', 'offline', 'offline-over']); // NT-BH-100: thêm Tặng thừa, Dòng giá 0
    const chon = mucDangChon(list, MUC_MAC_DINH)!;
    expect(nhanMuc(chon)).toBe('Cảnh báo chưa xử lý (3)');
    expect(chon).toMatchObject({ view: 'findings', openFilter: true, tone: 'bad' });
    expect(nhanMuc(list.find((m) => m.key === 'findings')!)).toBe('Dòng lệch phạm vi CT (3)');
    expect(list.find((m) => m.key === 'running')).toMatchObject({ count: 21, view: 'running' });
    expect(list.find((m) => m.key === 'expiring')!.label).toBe('Sắp hết hạn (≤ 3 ngày)');
  });

  it('lệch chuẩn 4: không có quyền xem chi phí → không có mục Ngân sách; mục đang chọn là Ngân sách → về mục mặc định', () => {
    const list = mucKiemSoat(S, { expiryDays: 3, canCost: false });
    expect(list.some((m) => m.key === 'budgets')).toBe(false);
    expect(mucDangChon(list, 'budgets')!.key).toBe('alerts');
  });

  it('màu cảnh báo như ô thẻ cũ: có đã hết → đỏ, chỉ sắp hết → cam, không → bình thường; số phụ sắp hết / đã hết', () => {
    const het = mucKiemSoat({ ...S, quotaNear: 2, quotaOut: 1, limitNear: 1, budgetOver: 0, budgetNear: 0 }, { expiryDays: 3, canCost: true });
    const q = het.find((m) => m.key === 'quotas')!;
    expect(q).toMatchObject({ count: 3, tone: 'bad' });
    expect(q.parts).toEqual([{ label: 'Sắp hết (≥ 80 %)', value: 2, tone: 'warn' }, { label: 'Đã hết', value: 1, tone: 'bad' }]);
    expect(het.find((m) => m.key === 'limits')).toMatchObject({ count: 1, tone: 'warn' });
    expect(het.find((m) => m.key === 'budgets')).toMatchObject({ count: 0, tone: 'ok' });
    expect(het.find((m) => m.key === 'alerts')!.tone).toBe('bad');
    expect(mucKiemSoat({ ...S, alertsOpen: 0 }, { expiryDays: 3, canCost: true })[0]!.tone).toBe('ok');
  });

  it('3.4: chiết khấu tay / quà tay có số tiền trong khối; mục mất mạng chờ duyệt chỉ có số (không bảng)', () => {
    const list = mucKiemSoat({ ...S, manualLines: 2, manualAmount: 35_000, manualGiftLines: 1, manualGiftValue: 120_000, offlinePending: 1 }, { expiryDays: 3, canCost: true });
    expect(list.find((m) => m.key === 'manual')).toMatchObject({ count: 2, tone: 'warn', view: 'manual', parts: [{ label: 'Tiền chiết khấu tay', value: 35_000, money: true }] });
    expect(list.find((m) => m.key === 'manual-gifts')!.parts).toEqual([{ label: 'Giá bán quà tay', value: 120_000, money: true }]);
    expect(list.find((m) => m.key === 'offline')).toMatchObject({ count: 1, view: null });
  });

  it('4 số theo kỳ luôn hiện: Đơn có áp 6, Doanh thu 1.034.000, Tiền giảm 100.000, Số quà 3; số thiếu (API cũ) coi 0', () => {
    expect(soTheoKy(S).map((x) => [x.label, x.value])).toEqual([['Đơn có áp', 6], ['Doanh thu đơn có áp', 1_034_000], ['Tiền giảm theo CT', 100_000], ['Số quà theo CT', 3]]);
    expect(soTheoKy({}).map((x) => x.value)).toEqual([0, 0, 0, 0]);
    expect(mucKiemSoat({}, { expiryDays: 5, canCost: false }).every((m) => m.count === 0)).toBe(true);
  });
});

// [2026-12-07 11:18 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G5: lọc chương trình theo kỳ hiệu lực chạm kỳ + chi nhánh, số tổng theo trạng thái (đóng góp)

const CT: (MucLoc & { key: string })[] = [
  { key: 'CHAY-CN02', from: '2026-11-20', to: '2026-12-31', branchCodes: ['CN02'], status: 'running' },
  { key: 'MOI-CH', from: '2026-11-01', to: '', branchCodes: [], status: 'running' },
  { key: 'SAP-1012', from: '2026-12-10', to: '2026-12-20', branchCodes: [], status: 'upcoming' },
  { key: 'CHI-CN03', from: '2026-12-01', to: '2026-12-31', branchCodes: ['CN03'], status: 'running' },
  { key: 'NGUNG', from: '2026-11-01', to: '2026-12-02', branchCodes: ['CN02', 'CN04'], status: 'stopped' },
  { key: 'HET-T10', from: '2026-10-01', to: '2026-10-31', branchCodes: [], status: 'ended' },
];
const keys = (r: { key: string }[]) => r.map((x) => x.key);

describe('NT-BH-097 G5 — thẻ Khuyến mại / Nháp: lọc chi nhánh + kỳ hiệu lực', () => {
  it('3.5: kỳ trống, mọi chi nhánh → thấy mọi chương trình; số tổng khớp từng trạng thái', () => {
    expect(keys(locChuongTrinh(CT, {}))).toEqual(keys(CT));
    expect(demTrangThai(locKyChiNhanh(CT, { from: '', to: '', branches: '' }))).toEqual({ running: 3, upcoming: 1, stopped: 1, ended: 1 });
  });

  it('3.6: kỳ 01/12–07/12, CN02 → chạm kỳ và áp CN02 hoặc mọi cửa hàng; chạy từ 10/12 và chỉ CN03 không hiện', () => {
    expect(keys(locChuongTrinh(CT, { from: '2026-12-01', to: '2026-12-07', branches: 'CN02' }))).toEqual(['CHAY-CN02', 'MOI-CH', 'NGUNG']);
  });

  it('3.7: bấm "Đã ngừng" → chỉ chương trình đã ngừng; số tổng vẫn theo kỳ / chi nhánh, không theo trạng thái đang chọn', () => {
    const loc = { from: '2026-12-01', to: '2026-12-07', branches: '' };
    expect(keys(locChuongTrinh(CT, { ...loc, status: 'stopped' }))).toEqual(['NGUNG']);
    expect(demTrangThai(locKyChiNhanh(CT, loc))).toEqual({ running: 3, upcoming: 0, stopped: 1, ended: 0 });
  });

  it('lệch chuẩn 1–3: không hạn vẫn chạm kỳ; bắt đầu sau kỳ không hiện; chỉ chọn Đến ngày → bắt đầu trước hoặc đúng ngày đó', () => {
    expect(chamKy('2026-11-01', '', { from: '2026-12-01', to: '2026-12-07' })).toBe(true);
    expect(chamKy('2026-12-08', '2026-12-31', { from: '2026-12-01', to: '2026-12-07' })).toBe(false);
    expect(chamKy('2026-12-07', '2026-12-31', { from: '2026-12-01', to: '2026-12-07' })).toBe(true);
    expect(chamKy('2026-10-01', '2026-10-31', { to: '2026-12-07' })).toBe(true);
    expect(chamKy('2026-12-10', '', { to: '2026-12-07' })).toBe(false);
    expect(chamKy('2026-10-01', '2026-10-31', { from: '2026-12-01' })).toBe(false);
  });

  it('chi nhánh: chương trình áp mọi cửa hàng hiện ở mọi chi nhánh; chọn nhiều chi nhánh → áp một trong số đó', () => {
    expect(chiNhanhDaChon(' CN02, ,CN03 ')).toEqual(['CN02', 'CN03']);
    expect(apChiNhanh([], ['CN05'])).toBe(true);
    expect(apChiNhanh(['CN03'], ['CN02'])).toBe(false);
    expect(keys(locChuongTrinh(CT, { branches: 'CN03,CN04' }))).toEqual(['MOI-CH', 'SAP-1012', 'CHI-CN03', 'NGUNG', 'HET-T10']);
  });
});
