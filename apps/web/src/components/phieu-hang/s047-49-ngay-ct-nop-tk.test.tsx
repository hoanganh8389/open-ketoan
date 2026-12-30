// [2026-12-29 08:36 PM Johnny Chu - Chu Hoàng Anh] S047-49 lát 4 — NT-BH-136 (chủ duyệt Q1–Q6 29/12): BH10 ngày chứng từ / ngày hạch toán (Q1), Nộp vào TK chỉ hiển thị (Q2), Kiêm phiếu xuất khoá (Q4), dữ liệu gửi đi không đổi; MH11 TK trên dòng chỉ hiển thị (Q6)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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
const dong = (k: string, sku: string, qty: number, price: number): TradeLine => ({ lineKey: k, sku, name: `Hàng ${sku}`, unit: 'Hộp', qty, unitPrice: price, amountBeforeTax: 0, taxCode: '8' } as TradeLine);
const phieu = (x: Partial<TradeDoc> = {}): TradeDoc => recompute({ id: '', docType: 'sale', status: 'draft', docNo: '', docDate: '2026-12-22', branchCode: 'CN01', warehouseCode: 'K1',
  partner: { code: 'KH01', name: 'Khách thử' }, lines: [dong('L1', 'SP01', 2, 50_000)], totals: { beforeTax: 0, tax: 0, total: 0 }, ...x } as TradeDoc);
const ve = (n: ReactNode, qc = new QueryClient()) => renderToStaticMarkup(
  <MemoryRouter><QueryClientProvider client={qc}><I18nProvider initial={BO_CHU_APP}><AuthProvider>{n}</AuthProvider></I18nProvider></QueryClientProvider></MemoryRouter>);
const form = (v: TradeDoc) => <PhieuHangForm value={v} readOnly={false} saving={false} error={null} onSave={khong} onClose={khong} />;
const V = CHU_CHUNG_TU.vi;

describe('S047-49 lát 4 — NT-BH-136 trên BH10 / MH11', () => {
  it('Q1: BH10 có Ngày hạch toán (*) và Ngày chứng từ (mặc định bằng ngày hạch toán)', () => {
    const h = ve(form(phieu()));
    expect(h).toMatch(/<label[^>]*>Ngày hạch toán<span class="bz-req"/);
    expect(h).toContain('Ngày chứng từ');
    expect(h).toContain(V.ngay_ct_tip);
  });
  it('Q1: ngày chứng từ lùi quá 30 ngày → nhắc (không chặn), như MH11', () => {
    const h = ve(form(phieu({ ngayChungTu: '2026-11-01' })));
    expect(h).toContain(V.ngay_ct_lui_xa.replace('{n}', '51'));
    expect(ve(form(phieu({ ngayChungTu: '2026-12-20' })))).not.toContain(V.ngay_ct_lui_xa.replace('{n}', '2'));
  });
  it('Q1: dữ liệu gửi đi — không có ngày chứng từ thì không thêm ô (giống hệt trước); có thì gửi kèm', () => {
    const a = phieu();
    expect(Object.keys(duLieuGuiPhieuBan(a, []))).not.toContain('ngayChungTu');
    expect(JSON.stringify(duLieuGuiPhieuBan(a, []))).toBe(JSON.stringify(duLieuGuiPhieuBan({ ...a }, [])));
    expect(duLieuGuiPhieuBan(phieu({ ngayChungTu: '2026-12-20' }), [])).toMatchObject({ docDate: '2026-12-22', ngayChungTu: '2026-12-20' });
  });
  it('Q2: thu tiền ngay → "Nộp vào TK" theo hình thức (tài khoản ngân hàng · TK kế toán của danh mục), chỉ hiển thị', () => {
    const qc = new QueryClient();
    qc.setQueryData(['payment-methods'], [{ code: 'CK', name: 'Chuyển khoản', accountCode: '1121', bankAccountCode: 'VCB-01' }]);
    const v = phieu();
    const h = ve(form({ ...v, payments: [{ methodCode: 'CK', amount: v.totals.total }] } as TradeDoc), qc);
    expect(h).toContain(`${V.nop_vao_tk}: <span class="mono">VCB-01 · 1121</span>`);
    expect(h).toMatch(/data-nop-vao-tk="CK"/);
  });
  it('Q4: Kiêm phiếu xuất tích sẵn và khoá', () => {
    expect(ve(form(phieu()))).toMatch(new RegExp(`title="${V.kiem_xuat_khoa}" disabled="" aria-disabled="true" checked=""/> ${V.kiem_xuat}`));
  });
  it('Q6: MH11 không còn ô chọn tài khoản trên dòng mua — chỉ hiển thị', () => {
    const src = readFileSync(new URL('../../phan-he/mua-hang/chung-tu/PhieuMuaForm.tsx', import.meta.url), 'utf8');
    expect(src).not.toContain('AccountPicker');
    for (const c of ['tkno', 'tkco', 'tkthue']) expect(src).toMatch(new RegExp(`\\['${c}', cotHien\\.${c} && <td><span className="mono">`));
  });
});
