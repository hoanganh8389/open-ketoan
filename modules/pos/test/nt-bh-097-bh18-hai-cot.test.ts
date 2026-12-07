// [2026-12-07 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G4: thẻ Kiểm soát — mục kiểm soát cho ô chọn xổ xuống, 4 số theo kỳ, mục mặc định (đóng góp)
import { describe, expect, it } from 'vitest';
import { MUC_MAC_DINH, mucDangChon, mucKiemSoat, nhanMuc, soTheoKy, type KiemSoatSummary } from '../web/screens/khuyen-mai/kiem-soat-muc.js';

/** Số liệu như ảnh góp ý 07/12: 3 cảnh báo chưa xử lý, 21 CT đang chạy, 18 chưa có đơn, 4 hết hạn, 6 đơn có áp, 3 dòng lệch. */
const S: KiemSoatSummary = {
  alertsOpen: 3, running: 21, unused: 18, expiring: 0, expired: 4, quotaNear: 0, quotaOut: 0, limitNear: 0, limitOut: 0, budgetNear: 0, budgetOver: 0,
  orders: 6, revenue: 1_034_000, discount: 100_000, gifts: 3, findings: 3, giftShortOrders: 0, manualLines: 0, manualAmount: 0, manualGiftLines: 0, manualGiftValue: 0,
  offlinePending: 0, offlineOver: 0,
};

describe('NT-BH-097 G4 — thẻ Kiểm soát: ô chọn Mục kiểm soát', () => {
  it('3.3: đủ quyền → 14 mục theo thứ tự ô thẻ cũ, số đúng, mặc định "Cảnh báo chưa xử lý (3)" mở bảng lệch phạm vi lọc Chưa xử lý', () => {
    const list = mucKiemSoat(S, { expiryDays: 3, canCost: true });
    expect(list.map((m) => m.key)).toEqual(['alerts', 'running', 'unused', 'expiring', 'expired', 'quotas', 'limits', 'budgets', 'findings', 'gift-short', 'manual', 'manual-gifts', 'offline', 'offline-over']);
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
