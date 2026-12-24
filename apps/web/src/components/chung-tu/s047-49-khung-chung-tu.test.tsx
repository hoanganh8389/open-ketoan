// [2026-12-22 07:42 PM Võ Hoàng] S047-49 — khung chứng từ chung theo bố cục MH11: vẽ theo cấu hình, tài khoản chỉ hiển thị, tuỳ chọn khoá, lớp chuyển KhungPhieu (đóng góp)
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { boChu, BO_CHU_APP } from '@/i18n/chu';
import { CHU_CHUNG_TU } from './khung-chung-tu-messages';
import { ChungTuDuoiLuoi, ChungTuFieldGroup, ChungTuHeader, ChungTuOptions, ChungTuSummary, ChungTuTabs, KhungChungTu, OTaiKhoan, TuyChon } from './KhungChungTu';
import { KhungPhieu } from '@/components/phieu-hang/KhungPhieu';
import { taiKhoanTheoMaHang } from '@/components/phieu-hang/taiKhoanDong';

const khong = () => undefined;
const ve = (n: ReactNode, en = false) => renderToStaticMarkup(
  <MemoryRouter><QueryClientProvider client={new QueryClient()}><I18nProvider initial={en ? boChu('en') : BO_CHU_APP}>{n}</I18nProvider></QueryClientProvider></MemoryRouter>);

describe('S047-49 — khung chứng từ chung vẽ theo cấu hình của loại chứng từ', () => {
  const khung = (
    <KhungChungTu title="Phiếu thử PT-1" className="kcc-sheet" onClose={khong}
      tuyChon={<ChungTuOptions><TuyChon loai="radio" label="Chưa thu" checked onChange={khong} /><TuyChon label="Kiêm phiếu xuất" checked khoa="luôn xuất kho" /></ChungTuOptions>}
      footer={(bao) => <div className="ct-chan"><span className="grow">{bao}</span><button type="button" className="btn btn-primary">Ghi sổ</button></div>}>
      <ChungTuTabs tabs={[{ id: 'phieu', label: 'Phiếu thử' }, { id: 'hd', label: 'Hoá đơn', cham: true }]} value="phieu" onChange={khong} />
      <ChungTuHeader tong={{ label: 'Tổng tiền thanh toán', value: '226.800' }} phai={<span className="kcc-hddt">HĐĐT</span>}>
        <ChungTuFieldGroup cot={1}><b>CỘT-MỘT</b></ChungTuFieldGroup>
        <ChungTuFieldGroup cot={2}><b>CỘT-HAI</b></ChungTuFieldGroup>
        <ChungTuFieldGroup cot={3}><b>CỘT-BA</b></ChungTuFieldGroup>
      </ChungTuHeader>
      <ChungTuTabs kieu="duoi" tabs={[{ id: 'hang', label: 'Hàng tiền' }]} value="hang" onChange={khong} phai={<button type="button" className="cx-robot">R</button>} />
      <ChungTuDuoiLuoi trai={<b>NÚT-DÒNG</b>} phai={<ChungTuSummary lines={[{ key: 'a', label: 'Tổng tiền hàng', value: '220.000' }, { key: 't', label: 'Tổng tiền thanh toán', value: '226.800', strong: true }]} />} />
    </KhungChungTu>
  );
  const h = ve(khung);

  it('hộp toàn màn mang vùng chuẩn .uxc và lớp riêng của khung', () => {
    expect(h).toMatch(/class="mh-sheet kp-sheet toan-trang kcc-sheet"/);
    expect(h).toMatch(/class="mh-sheet-box uxc"/);
    expect(h).toContain('class="mh-sheet-body kp-mot-cot"');
  });
  it('thẻ trên, ba cột ô (cx-c1 / cx-c2 / cx-c3), tổng tiền chữ lớn ở góc phải — đúng lớp của MH11', () => {
    expect(h).toContain('class="tabs cx-the-tren"');
    expect(h).toMatch(/class="mh-head cx-dau kcc-dau">/);
    expect(h.indexOf('cx-cot cx-c1')).toBeLessThan(h.indexOf('cx-cot cx-c2'));
    expect(h.indexOf('cx-cot cx-c2')).toBeLessThan(h.indexOf('cx-cot cx-c3'));
    expect(h).toMatch(/<div class="uxc-tong"><span class="kcc-hddt">HĐĐT<\/span><small>Tổng tiền thanh toán<\/small><b>226.800<\/b><\/div>/);
    expect(h).toContain('<span class="cx-cham"></span>');
  });
  it('thẻ dưới có ô phải (nút Trợ lý), dưới lưới có khối tổng, dòng đậm', () => {
    expect(h).toContain('class="tabs ct-the cx-the-duoi"');
    expect(h).toMatch(/<span class="cx-the-phai"[^>]*>.*cx-robot/);
    expect(h).toMatch(/class="db-khung kcc-duoi"><div class="db-trai"><b>NÚT-DÒNG<\/b><\/div><div class="db-phai"><table class="db-tong">/);
    expect(h).toMatch(/<tr class="dam"><th>Tổng tiền thanh toán<\/th><td>226.800<\/td><\/tr>/);
  });
  it('chân là hàm nhận lời báo, nằm trong .mh-sheet-foot (Ctrl + S tìm nút chính ở đây)', () => {
    expect(h).toMatch(/<div class="mh-sheet-foot kcc-chan"[^>]*><div class="ct-chan">.*btn btn-primary/);
  });
  it('tuỳ chọn khoá: hiện đúng giá trị, không đổi được, rê chuột thấy lý do', () => {
    expect(h).toMatch(/<label class="kcc-tuy-chon-muc khoa" title="luôn xuất kho"><input type="checkbox" title="luôn xuất kho" disabled="" aria-disabled="true" checked=""\/> Kiêm phiếu xuất<\/label>/);
    expect(h).toMatch(/<label class="kcc-tuy-chon-muc"><input type="radio" aria-disabled="false" checked=""\/> Chưa thu<\/label>/);
  });
});

describe('S047-49 — cột tài khoản trên dòng chỉ hiển thị', () => {
  it('có số tài khoản: một chữ, không có ô nhập', () => {
    const h = ve(<OTaiKhoan ma="TK-THU-1" />);
    expect(h).toBe('<span class="mono kcc-tk">TK-THU-1</span>');
    expect(h).not.toMatch(/<input|<select/);
  });
  it('chưa ghi sổ: gạch, rê chuột thấy "có sau khi ghi sổ" (vi / en)', () => {
    expect(ve(<OTaiKhoan />)).toBe(`<span class="mono kcc-tk" title="${CHU_CHUNG_TU.vi.tk_chua_co}">—</span>`);
    expect(ve(<OTaiKhoan />, true)).toContain(CHU_CHUNG_TU.en.tk_chua_co);
  });
  it('tài khoản theo mã hàng lấy từ phần tiền hàng của bút toán Kernel đang hiệu lực (bỏ bút toán đảo)', () => {
    const tk = taiKhoanTheoMaHang([
      { isReversal: false, status: 'posted', lines: [
        { accountCode: 'N-1', debit: 108_000, credit: 0, part: 'goods' },
        { accountCode: 'C-SP01', debit: 0, credit: 100_000, part: 'goods', productSku: 'SP01' },
        { accountCode: 'C-THUE', debit: 0, credit: 8_000, part: 'tax' },
        { accountCode: 'N-TIEN', debit: 108_000, credit: 0, part: 'payment' },
      ] },
      { isReversal: true, status: 'posted', lines: [{ accountCode: 'C-CU', debit: 0, credit: 100_000, part: 'goods', productSku: 'SP01' }] },
      { isReversal: false, status: 'reversed', lines: [{ accountCode: 'C-CU2', debit: 0, credit: 100_000, part: 'goods', productSku: 'SP01' }] },
    ]);
    expect(tk('SP01')).toEqual({ no: 'N-1', co: 'C-SP01' });
    expect(tk('SP-KHAC')).toEqual({ no: 'N-1', co: 'C-SP01' });
    expect(taiKhoanTheoMaHang(undefined)('SP01')).toEqual({ no: '', co: '' });
  });
});

describe('S047-49 — KhungPhieu là lớp chuyển, DOM cho DocSheet của module không đổi', () => {
  it('lớp hộp, tổng ở tiêu đề, cột Trợ lý trong thân, chân nút như trước', () => {
    const h = ve(<KhungPhieu title="Phiếu module PM-1" total={1000} side={<b>TRỢ-LÝ</b>} footNote="CHƯA-GHI" onClose={khong} footer={<button type="button">Ghi</button>}><b>THÂN</b></KhungPhieu>);
    expect(h).toMatch(/class="mh-sheet kp-sheet toan-trang"/);
    expect(h).toContain('<span class="ct-total" title="Tổng tiền"><small>Tổng tiền</small><b>1.000</b></span>');
    expect(h).toMatch(/<div class="mh-sheet-body"><div class="mh-main"[^>]*><b>THÂN<\/b><\/div><aside class="mh-side"><div class="row"[^>]*><b[^>]*>Trợ lý<\/b>/);
    expect(h).toMatch(/<div class="mh-sheet-foot"[^>]*><span class="grow">CHƯA-GHI<\/span><button type="button">Ghi<\/button><\/div>/);
    expect(h).not.toContain('kcc-');
  });
});
