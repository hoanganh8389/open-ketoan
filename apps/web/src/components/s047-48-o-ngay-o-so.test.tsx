// [2026-12-29 03:04 PM Johnny Chu - Chu Hoàng Anh] S047-48 — lõi đang ghim chưa có chỗ cắm ô ngày / ô số (0.9.17) ⇒ NgayInput / NumInput giữ bản app, DOM không đổi
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { FILTER_KIT_CSS } from '@bizcity/web-shell/filter-kit';
import { FORM_KIT_CSS } from '@bizcity/web-shell/form-kit';
import { BO_CHU_APP } from '@/i18n/chu';
import { NgayInput, O_NGAY_LOI } from './NgayInput';
import { NumInput, O_SO_LOI } from './ui';

const ve = (n: ReactNode) => renderToStaticMarkup(<I18nProvider initial={BO_CHU_APP}>{n}</I18nProvider>);
const khong = () => undefined;

describe('S047-48 — gate theo dist lõi đang ghim', () => {
  it('cờ khớp đúng chuỗi CSS của lõi đang ghim', () => {
    expect(O_NGAY_LOI).toBe(FILTER_KIT_CSS.includes(':where(.bz-date input)'));
    expect(O_SO_LOI).toBe(FORM_KIT_CSS.includes(':where(.bz-num-input)'));
  });

  it.runIf(!O_NGAY_LOI)('lõi chưa có chỗ cắm ô ngày ⇒ một <input class="o-tg input"> của app, không khung bọc', () => {
    const h = ve(<NgayInput className="input" value="2026-12-29" onChange={khong} />);
    expect(h).toMatch(/^<input[^>]*class="o-tg input"/);
    expect(h).toContain('data-o-tg="date"');
    expect(h).not.toContain('bz-date');
  });

  it.runIf(!O_SO_LOI)('lõi chưa có chỗ cắm ô số ⇒ input.input.num của app, không lớp bz-num-input', () => {
    const h = ve(<NumInput value={1234.5} onChange={khong} />);
    expect(h).toMatch(/^<input[^>]*class="input num"/);
    expect(h).not.toContain('bz-num-input');
  });
});
