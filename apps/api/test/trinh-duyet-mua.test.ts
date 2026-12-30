// [2026-12-26 11:18 AM Nguyễn Văn Thủy] HT12-CHUAN — trình duyệt chứng từ mua (QT.KS.02): khâu kế tiếp theo cài đặt, ngưỡng GĐCN chung / riêng chi nhánh,
//   ai bấm được = ai có quyền của khâu (từ vai trò nền hay biến thể đều được), tắt hết = như cũ (đóng góp)
import { describe, expect, it } from 'vitest';
import { buocTiep, caiDatDuyet, canGdcn, coNhieuCap, kiemBuoc } from '../src/phan-he/mua-hang/duyet-nhieu-cap.js';
import type { AuthContext } from '../src/core/auth.js';

const bat = caiDatDuyet({ order: { check: true, final: 'over', finalFrom: 5_000_000, finalFromByBranch: { CN2: 1_000_000 } }, receipt: { confirm: true, invoiceCheck: true } });
const tat = caiDatDuyet(undefined);
const don = (status: string, total = 100_000, branchCode = 'CN1') => ({ kind: 'order', status, branchCode, totals: { total }, docNo: 'DH1' });
const nhap = (status: string) => ({ kind: 'receipt', status, branchCode: 'CN1', totals: { total: 0 }, docNo: 'NM1' });
const nguoi = (...quyen: string[]) => ({ permissions: new Set(quyen) }) as unknown as AuthContext;

describe('cài đặt trình duyệt', () => {
  it('thiếu cài đặt ⇒ tắt hết, như cũ', () => {
    expect(tat).toEqual({ order: { check: false, final: 'off', finalFrom: 0, finalFromByBranch: {} }, receipt: { confirm: false, invoiceCheck: false } });
    expect(coNhieuCap('order', tat)).toBe(false);
    expect(buocTiep(don('pending_approval'), tat)).toBeNull();
  });
  it('ngưỡng GĐCN: chung, riêng chi nhánh, mọi đơn', () => {
    expect(canGdcn(bat, 'CN1', 4_999_999)).toBe(false);
    expect(canGdcn(bat, 'CN1', 5_000_000)).toBe(true);
    expect(canGdcn(bat, 'CN2', 1_000_000)).toBe(true);
    expect(canGdcn(caiDatDuyet({ order: { final: 'all' } }), 'CN1', 1)).toBe(true);
  });
});

describe('khâu kế tiếp', () => {
  it('đơn đặt: kiểm → duyệt (dưới ngưỡng) hoặc chuyển GĐCN → GĐCN duyệt', () => {
    expect(buocTiep(don('pending_approval'), bat)).toEqual({ buoc: 'order.check', hanhDong: 'check' });
    expect(buocTiep(don('checked'), bat)).toEqual({ buoc: 'order.approve', hanhDong: 'approve' });
    expect(buocTiep(don('checked', 9_000_000), bat)).toEqual({ buoc: 'order.approve', hanhDong: 'escalate' });
    expect(buocTiep(don('pending_final', 9_000_000), bat)).toEqual({ buoc: 'order.final', hanhDong: 'approve' });
    expect(buocTiep(don('approved'), bat)).toBeNull();
  });
  it('phiếu nhập: nhận hàng → kiểm hoá đơn → ghi sổ; tắt bớt khâu thì nhảy qua', () => {
    expect(buocTiep(nhap('pending_approval'), bat)).toEqual({ buoc: 'receipt.confirm', hanhDong: 'confirm' });
    expect(buocTiep(nhap('received'), bat)).toEqual({ buoc: 'receipt.invoice', hanhDong: 'invoice-check' });
    expect(buocTiep(nhap('invoice_checked'), bat)).toEqual({ buoc: 'receipt.post', hanhDong: 'approve' });
    const chiKiemHd = caiDatDuyet({ receipt: { invoiceCheck: true } });
    expect(buocTiep(nhap('pending_approval'), chiKiemHd)).toEqual({ buoc: 'receipt.invoice', hanhDong: 'invoice-check' });
  });
});

describe('ai bấm được khâu', () => {
  it('có quyền của khâu là bấm được — không cần vai trò nền', () => {
    expect(kiemBuoc(nguoi('mua-hang:order-check'), don('pending_approval'), 'check', bat)).toBe('order.check');
  });
  it('thiếu quyền của khâu ⇒ 403; sai khâu ⇒ 409; nháp ⇒ 409', () => {
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('pending_approval'), 'check', bat)).toThrow(/cần quyền mua-hang:order-check/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('pending_approval'), 'approve', bat)).toThrow(/đang chờ bước "Kiểm đơn"/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-approve'), don('checked', 9_000_000), 'approve', bat)).toThrow(/đang chờ bước "Duyệt đơn"/);
    expect(() => kiemBuoc(nguoi('mua-hang:order-check'), don('draft'), 'check', bat)).toThrow(/Gửi duyệt trước/);
  });
  it('tắt trình duyệt: Duyệt như cũ, bấm khâu bị từ chối', () => {
    expect(kiemBuoc(nguoi(), nhap('pending_approval'), 'approve', tat)).toBeNull();
    expect(() => kiemBuoc(nguoi('mua-hang:receipt-confirm'), nhap('pending_approval'), 'confirm', tat)).toThrow(/chưa bật bước duyệt/);
  });
});
