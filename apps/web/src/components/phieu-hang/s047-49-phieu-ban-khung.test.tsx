// [2026-12-22 07:42 PM Võ Hoàng] S047-49 — BH10 / BH11 theo khung chứng từ chung (bố cục MH11): tuỳ chọn, thẻ, ba cột ô, chân ChanChungTu, TK chỉ hiển thị; dữ liệu gửi đi không đổi (đóng góp)
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { installUiKit } from '@/lib/uiKitHost';
import { AuthProvider } from '@/lib/auth';
import { BO_CHU_APP } from '@/i18n/chu';
import { recompute, type TradeDoc, type TradeLine } from '@/lib/tradeDocs';
import { CHU_CHUNG_TU } from '@/components/chung-tu/khung-chung-tu-messages';
import { duLieuGuiPhieuBan, PhieuHangForm } from './PhieuHangForm';

installUiKit();
const khong = () => undefined;
const dong = (k: string, sku: string, qty: number, price: number, x: Partial<TradeLine> = {}): TradeLine => ({ lineKey: k, sku, name: `Hàng ${sku}`, unit: 'Hộp', qty, unitPrice: price, amountBeforeTax: 0, taxCode: '8', ...x });
const phieu = (x: Partial<TradeDoc> & Record<string, unknown> = {}): TradeDoc => recompute({ id: '', docType: 'sale', status: 'draft', docNo: '', docDate: '2026-12-22', branchCode: 'CN01', warehouseCode: 'K1',
  partner: { code: 'KH01', name: 'Khách thử' }, lines: [dong('L1', 'SP01', 2, 50_000), dong('L2', 'SP02', 1, 120_000, { discount: 10_000 })], totals: { beforeTax: 0, tax: 0, total: 0 }, ...x } as TradeDoc);
const ve = (n: ReactNode, qc = new QueryClient()) => renderToStaticMarkup(
  <MemoryRouter><QueryClientProvider client={qc}><I18nProvider initial={BO_CHU_APP}><AuthProvider>{n}</AuthProvider></I18nProvider></QueryClientProvider></MemoryRouter>);
const form = (v: TradeDoc, p: Partial<Parameters<typeof PhieuHangForm>[0]> = {}) => <PhieuHangForm value={v} readOnly={false} saving={false} error={null} onSave={khong} onClose={khong} canApprove onApprove={khong} {...p} />;
const V = CHU_CHUNG_TU.vi;

describe('S047-49 — BH10 phiếu bán theo khung chứng từ chung', () => {
  const h = ve(form(phieu()));
  it('hộp khung mới, hàng tuỳ chọn: Chưa thu / Thu ngay, Kiêm phiếu xuất (tích, khoá), Lập kèm hoá đơn', () => {
    expect(h).toMatch(/class="mh-sheet kp-sheet toan-trang kcc-sheet"/);
    expect(h).toContain('class="kcc-tuy-chon"');
    expect(h).toContain('Thu tiền ngay');
    expect(h).toMatch(new RegExp(`<label class="kcc-tuy-chon-muc khoa" title="${V.kiem_xuat_khoa}"><input type="checkbox" title="${V.kiem_xuat_khoa}" disabled="" aria-disabled="true" checked=""/> ${V.kiem_xuat}</label>`));
    expect(h).toContain(V.kem_hd);
  });
  it('thẻ trên (phiếu · chi nhánh, kho), ba cột ô, tổng tiền thanh toán chữ lớn ở góc phải', () => {
    expect(h).toContain('class="tabs cx-the-tren"');
    expect(h).toContain(V.the_chi_nhanh_kho);
    expect(h).toMatch(/class="mh-head cx-dau kcc-dau"/);
    for (const c of ['cx-c1', 'cx-c2', 'cx-c3']) expect(h).toContain(`cx-cot ${c}`);
    expect(h).toMatch(new RegExp(`<small>${V.tong_thanh_toan}</small><b>226.800</b>`));
  });
  it('thẻ dưới Hàng tiền + nút Trợ lý; dưới lưới Thêm dòng, Xoá hết dòng, khối tổng', () => {
    expect(h).toContain('class="tabs ct-the cx-the-duoi"');
    expect(h).toContain(V.the_hang_tien);
    expect(h).toContain('cx-robot');
    expect(h).toContain(V.xoa_het_dong);
    expect(h).toMatch(/<table class="db-tong">/);
    expect(h).toContain(V.tong_tien_hang);
  });
  it('chân là ChanChungTu: Ghi, Duyệt (ghi sổ), Thoát; không có Bỏ ghi sổ', () => {
    expect(h).toMatch(/class="mh-sheet-foot kcc-chan"/);
    expect(h).toContain('class="ct-chan"');
    expect(h).toMatch(/>Ghi<\/button>/);
    expect(h).toContain('Duyệt (ghi sổ)');
    expect(h).not.toContain('Bỏ ghi sổ');
  });
  it('khuyến mại, voucher, kênh bán, nhân viên bán còn đủ trên phiếu', () => {
    expect(h).toContain('Áp khuyến mại');
    expect(h).toContain('Kiểm voucher');
    expect(h).toContain('Nhân viên bán');
  });
});

describe('S047-49 — cột tài khoản trên dòng bán chỉ hiển thị (theo bút toán Kernel)', () => {
  it('phiếu đã ghi sổ: cột TK Nợ / TK Có là chữ, không có ô nhập trong cột', () => {
    const qc = new QueryClient();
    qc.setQueryData(['document-by-key', 'phieu-ban:p1'], 'c1');
    qc.setQueryData(['document', 'c1'], { id: 'c1', status: 'posted', entries: [{ id: 'e1', isReversal: false, status: 'posted', lines: [
      { accountCode: 'N-THU', debit: 226_800, credit: 0, part: 'goods' }, { accountCode: 'C-THU', debit: 0, credit: 100_000, part: 'goods', productSku: 'SP01' },
    ] }] });
    const h = ve(form(phieu({ id: 'p1', docNo: 'BH-1', status: 'approved' }), { readOnly: true, dinhKhoanKey: 'phieu-ban:p1' }), qc);
    expect(h).toContain('>TK Nợ<');
    expect(h).toContain('>TK Có<');
    expect(h).toContain('<span class="mono kcc-tk">N-THU</span>');
    expect(h).toContain('<span class="mono kcc-tk">C-THU</span>');
  });
  it('phiếu nháp: ô tài khoản gạch, báo "có sau khi ghi sổ"', () => {
    const h = ve(form(phieu()));
    expect(h).toContain(`<span class="mono kcc-tk" title="${V.tk_chua_co}">—</span>`);
  });
});

describe('S047-49 — BH11 trả lại hàng bán cùng khung', () => {
  it('ô phiếu gốc ở đầu phiếu, tổng "Phải trả khách"; không có Kiêm phiếu xuất', () => {
    const h = ve(form(phieu({ docType: 'sale_return', originalDocNo: 'BH-0001', lines: [dong('R1', 'SP01', 1, 50_000, { originalLineKey: 'L1' })] })));
    expect(h).toMatch(/class="mh-sheet kp-sheet toan-trang kcc-sheet"/);
    expect(h).toMatch(/<label>Phiếu gốc<span class="bz-req"/);  // [2026-12-23 11:00 AM Võ Hoàng] S047-48 — đợt 3: Field của lõi vẽ dấu sao bằng bz-req (đóng góp)
    expect(h).toMatch(/<small>Phải trả khách<\/small><b>54.000<\/b>/);
    expect(h).not.toContain(V.kiem_xuat);
  });
});

describe('S047-49 — dữ liệu gửi đi của phiếu bán không đổi', () => {
  it('mã voucher gửi thành mảng mã, bỏ voucher đã áp / mã của nháp; phần còn lại giữ nguyên', () => {
    const d = { ...phieu(), voucherCodes: ['CU'], vouchers: [{ code: 'CU', campaignName: 'x', issuer: 'tgs', kind: 'discount', amount: 1 }], saleChannel: 'WEB' } as TradeDoc;
    const { voucherCodes: _a, vouchers: _b, ...goc } = d as TradeDoc & Record<string, unknown>;
    expect(duLieuGuiPhieuBan(d, ['VC1', 'VC2'])).toEqual({ ...goc, vouchers: ['VC1', 'VC2'] });
    expect(duLieuGuiPhieuBan(d, [])).toEqual(goc);
  });
  it('phiếu trả: gửi nguyên phiếu', () => {
    const d = phieu({ docType: 'sale_return' });
    expect(duLieuGuiPhieuBan(d, ['VC1'])).toBe(d);
  });
});
