// [2026-12-22 04:08 PM Võ Hoàng] S047-19 — lát C: màn nhận CK ghi tay qua laCkTrenPhieu; chữ hiện thay mã theo ngôn ngữ, dữ liệu đã lưu giữ nguyên (đóng góp)
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { laCkTrenPhieu, type PromoRow } from '@bizcity/mua-hang-domain';
import { boChu } from '@/i18n/chu';
import { ChuTrenPhieu } from './thanh-phan/KhuyenMai';

describe('S047-19 lát C — CK ghi tay trên phiếu ở màn Mua hàng', () => {
  it('dòng khuyến mại đã lưu với dấu cũ vẫn nhận ra; mã chính sách thật không bị nhận nhầm', () => {
    const r = (policy: string) => ({ key: policy, status: 'applied', kind: 'trade_discount', policy, name: '', text: '' }) as PromoRow;
    // cách cũ: so thẳng chữ
    const cu = (x: PromoRow) => x.policy === 'Trên phiếu';
    for (const p of ['Trên phiếu', 'CK-01', 'CKTT', '']) expect(laCkTrenPhieu(r(p)), p).toBe(cu(r(p)));
  });
  it('chữ hiện thay mã: tiếng Việt giữ y như trước, tiếng Anh có bản dịch', () => {
    const ve = (locale: 'vi' | 'en') => renderToStaticMarkup(h(I18nProvider, { locale, initial: boChu(locale) }, h(ChuTrenPhieu)));
    expect(ve('vi')).toBe('ghi trên phiếu');
    expect(ve('en')).toBe('entered on document');
  });
});
