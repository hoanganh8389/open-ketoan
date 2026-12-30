// [2026-12-23 11:00 AM Võ Hoàng] S047-49 — lát 3: vỏ khung chứng từ dùng chung cho MH11 và phiếu bán, chỗ gắn bàn làm việc (H4), thẻ / khối ô mở rộng chung (đóng góp)
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { boChu, BO_CHU_APP } from '@/i18n/chu';
import { CHU_CHUNG_TU } from './khung-chung-tu-messages';
import { ChungTuChan, ChungTuHeader, ChungTuNutDau, ChungTuTabs, ChungTuThan, ChungTuTong, KhungChungTu, KhungChungTuVo } from './KhungChungTu';

const khong = () => undefined;
const ve = (n: ReactNode, en = false) => renderToStaticMarkup(
  <MemoryRouter><QueryClientProvider client={new QueryClient()}><I18nProvider initial={en ? boChu('en') : BO_CHU_APP}>{n}</I18nProvider></QueryClientProvider></MemoryRouter>);

const vo = (vungViec?: ReactNode, en = false) => ve(
  <KhungChungTuVo lop="mh-sheet toan-trang" onMaskDown={khong} tieuDe={<h2>TIÊU-ĐỀ</h2>} tuyChon={<div className="ct-chon">TUỲ-CHỌN</div>} vungViec={vungViec}
    than={<ChungTuThan className="view-plain"><div className="mh-main">THÂN</div></ChungTuThan>} chan={<ChungTuChan><span className="grow" /><button type="button">Ghi</button></ChungTuChan>} />, en);

describe('S047-49 lát 3 — vỏ khung chứng từ (KhungChungTuVo) dựng đúng DOM của MH11', () => {
  it('hộp toàn màn → hộp .uxc → tiêu đề → tuỳ chọn → thân → chân, theo đúng thứ tự', () => {
    const h = vo();
    expect(h).toMatch(/^<div class="mh-sheet toan-trang" data-bz-dialog="app"><div class="mh-sheet-box uxc" role="dialog" aria-modal="true"><div class="mh-sheet-head"><h2>TIÊU-ĐỀ<\/h2><\/div><div class="ct-chon">TUỲ-CHỌN<\/div><div class="mh-sheet-body view-plain"><div class="mh-main">THÂN<\/div><\/div><div class="mh-sheet-foot"><span class="grow"><\/span><button type="button">Ghi<\/button><\/div><\/div><\/div>$/);
  });
  it('thu nhỏ thêm is-min; thân / chân không lớp thêm thì chỉ mang lớp chuẩn', () => {
    expect(ve(<KhungChungTuVo lop="mh-sheet toan-trang" minimized onMaskDown={khong} tieuDe={null} than={<ChungTuThan />} chan={<ChungTuChan />} />))
      .toBe('<div class="mh-sheet toan-trang is-min" data-bz-dialog="min"><div class="mh-sheet-box uxc" role="dialog" aria-modal="true"><div class="mh-sheet-head"></div><div class="mh-sheet-body"></div><div class="mh-sheet-foot"></div></div></div>');
  });
  it('ba nút cuối tiêu đề: Hướng dẫn, đóng (thu nhỏ chỉ khi chứng từ ở trên cùng)', () => {
    const h = ve(<ChungTuNutDau onHelp={khong} dock={{ top: false, minimize: khong }} onClose={khong} />);
    expect(h).toContain(`title="${CHU_CHUNG_TU.vi.huong_dan_tip}">? Hướng dẫn</button>`);
    expect(h).toMatch(/class="btn btn-sm btn-ghost"[^>]*>✕<\/button>$/);
  });
});

describe('S047-49 lát 3 — H4: chỗ gắn bàn làm việc của chứng từ', () => {
  it('không truyền vungViec: không vẽ gì, giao diện như cũ (vỏ và KhungChungTu)', () => {
    expect(vo()).not.toContain('kcc-vung-viec');
    expect(vo(null)).not.toContain('kcc-vung-viec');
    expect(vo(false)).not.toContain('kcc-vung-viec');
    expect(ve(<KhungChungTu title="Phiếu thử" onClose={khong} footer={null}><b>THÂN</b></KhungChungTu>)).not.toContain('kcc-vung-viec');
  });
  it('có vungViec: một vùng có nhãn (vi / en) nằm giữa tuỳ chọn và thân', () => {
    const h = vo(<b>BÀN-VIỆC</b>);
    expect(h).toContain(`<div class="kcc-vung-viec" role="region" aria-label="${CHU_CHUNG_TU.vi.vung_viec}" data-view-ok="true"><b>BÀN-VIỆC</b></div>`);
    expect(h.indexOf('TUỲ-CHỌN')).toBeLessThan(h.indexOf('BÀN-VIỆC'));
    expect(h.indexOf('BÀN-VIỆC')).toBeLessThan(h.indexOf('mh-sheet-body'));
    expect(vo(<b>X</b>, true)).toContain(`aria-label="${CHU_CHUNG_TU.en.vung_viec}"`);
    expect(ve(<KhungChungTu title="Phiếu thử" onClose={khong} footer={null} vungViec={<b>BÀN-VIỆC</b>}><b>THÂN</b></KhungChungTu>)).toContain('class="kcc-vung-viec"');
  });
});

describe('S047-49 lát 3 — thẻ / khối ô / tổng mở rộng chung cho MH11, phiếu bán giữ nguyên', () => {
  it('thẻ tự quyết đang chọn (active) thắng value; style của thanh thẻ', () => {
    const h = ve(<ChungTuTabs kieu="duoi" style={{ padding: 0 }} tabs={[{ id: 'hang', label: 'Hàng tiền', active: true }, { id: 'chi-phi', label: 'Chi phí', active: false }]} value="chi-phi" onChange={khong} />);
    expect(h).toMatch(/^<div class="tabs ct-the cx-the-duoi" role="tablist" style="padding:0">/);
    expect(h).toContain('aria-selected="true" class="tab active" data-view-ok="true">Hàng tiền</button>');
    expect(h).toContain('aria-selected="false" class="tab " data-view-ok="true">Chi phí</button>');
  });
  it('không khai active: so value như lát 1–2', () => {
    expect(ve(<ChungTuTabs tabs={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} value="b" onChange={khong} />)).toContain('aria-selected="true" class="tab active" data-view-ok="true">B</button>');
  });
  it('khối ô: lớp mặc định kcc-dau (phiếu bán); MH11 truyền lớp riêng, ẩn khi thẻ Phiếu chi', () => {
    expect(ve(<ChungTuHeader><i /></ChungTuHeader>)).toBe('<div class="mh-head cx-dau kcc-dau"><i></i></div>');
    expect(ve(<ChungTuHeader lop="cx-mo-qt cx-qt-quan-tri" an><i /></ChungTuHeader>)).toBe('<div class="mh-head cx-dau cx-mo-qt cx-qt-quan-tri cx-an-dau"><i></i></div>');
    expect(ve(<ChungTuHeader lop=""><i /></ChungTuHeader>)).toBe('<div class="mh-head cx-dau"><i></i></div>');
  });
  it('tổng chữ lớn đặt được giữa khối ô (MH11) — cùng DOM với tổng ChungTuHeader tự đặt', () => {
    expect(ve(<ChungTuTong label="Tổng tiền thanh toán" value="1.524.960" />)).toBe('<div class="uxc-tong"><small>Tổng tiền thanh toán</small><b>1.524.960</b></div>');
    expect(ve(<ChungTuHeader tong={{ label: 'T', value: '1' }}><i /></ChungTuHeader>)).toBe('<div class="mh-head cx-dau kcc-dau"><i></i><div class="uxc-tong"><small>T</small><b>1</b></div></div>');
  });
});

// [2026-12-23 11:59 AM Võ Hoàng] S047-49 — lát 3: khung chứng từ vào ngăn xếp hộp chung của lõi (data-bz-dialog), Modal lõi nằm dưới không nhận Esc khi khung mở chồng (đóng góp)
describe('S047-49 lát 3 — khung chứng từ (BH10 / BH11 / MH11 / phiếu hàng) nằm trong ngăn xếp hộp chung của lõi', () => {
  const goc = (h: string) => h.slice(0, h.indexOf('>') + 1);
  it('vỏ mang data-bz-dialog="app"; thu nhỏ thì "min" (lõi bỏ qua hộp thu nhỏ)', () => {
    expect(goc(vo())).toBe('<div class="mh-sheet toan-trang" data-bz-dialog="app">');
    expect(goc(ve(<KhungChungTuVo lop="mh-sheet toan-trang" minimized onMaskDown={khong} tieuDe={null} than={<ChungTuThan />} chan={<ChungTuChan />} />)))
      .toBe('<div class="mh-sheet toan-trang is-min" data-bz-dialog="min">');
  });
  it('KhungChungTu (phiếu bán, PhieuHangForm) dựng trên vỏ nên cũng mang data-bz-dialog="app"', () => {
    expect(goc(ve(<KhungChungTu title="Phiếu thử" onClose={khong} footer={null}><b>THÂN</b></KhungChungTu>))).toMatch(/^<div class="mh-sheet kp-sheet toan-trang[^"]*" data-bz-dialog="app">$/);
  });
  it('Modal lõi mở trước, khung chứng từ mở chồng: isTopDialog của lõi không coi Modal dưới là hộp trên cùng (Esc không đóng nhầm)', async () => {
    const { isTopDialog } = await import('@bizcity/web-shell/form-kit');
    const modalLoi = { ten: 'modal-loi' } as unknown as Element;
    const khung = goc(vo());
    // Ngăn xếp theo thứ tự DOM: lõi chỉ đếm .bz-modal-mask và [data-bz-dialog] (không biết lớp .mh-sheet của app).
    const doc = { querySelectorAll: (sel: string) => {
      expect(sel).toContain('[data-bz-dialog]:not([data-bz-dialog="min"])');
      return [modalLoi, ...(/data-bz-dialog="(?!min)/.test(khung) ? [{ ten: 'khung' }] : [])];
    } } as unknown as Document;
    expect(isTopDialog(modalLoi, doc)).toBe(false);
  });
  // MH11 (PhieuMuaForm) chưa sang khung: tệp thuộc dòng HT12-CHUAN + KHUNG-ERP, chuyển ở đợt sau.
  it('PhieuHangForm không tự dựng hộp ngoài vỏ — đánh dấu nằm một chỗ ở vỏ', () => {
    for (const tep of ['../phieu-hang/PhieuHangForm.tsx']) {
      const src = fs.readFileSync(path.resolve(__dirname, tep), 'utf8');
      expect(src).toMatch(/<KhungChungTu(Vo)?\b/);
      expect(src).not.toMatch(/className=\{?[`"]mh-sheet[ `"]/);
    }
  });
});
