// [2026-12-26 10:34 AM Võ Hoàng] S047-49 — lát 3 MH11: phiếu mua dựng trên khung chứng từ chung (vỏ data-bz-dialog, thẻ, khối ô, tổng) như BH10 / BH11 (đóng góp)
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { BO_CHU_APP } from '@/i18n/chu';
import { KhungChungTuVo, ChungTuChan, ChungTuThan } from '@/components/chung-tu/KhungChungTu';

const ve = (n: ReactNode) => renderToStaticMarkup(
  <MemoryRouter><QueryClientProvider client={new QueryClient()}><I18nProvider initial={BO_CHU_APP}>{n}</I18nProvider></QueryClientProvider></MemoryRouter>);
const src = fs.readFileSync(path.resolve(__dirname, 'PhieuMuaForm.tsx'), 'utf8');

describe('S047-49 lát 3 — MH11 (PhieuMuaForm) dựng trên khung chứng từ chung', () => {
  it('dùng vỏ, thân, chân, nút đầu, thẻ trên / dưới, khối ô, ba cột ô, tổng của khung', () => {
    expect(src).toMatch(/from '@\/components\/chung-tu\/KhungChungTu'/);
    for (const ten of ['KhungChungTuVo', 'ChungTuThan', 'ChungTuChan', 'ChungTuNutDau', 'ChungTuTabs', 'ChungTuHeader', 'ChungTuFieldGroup', 'ChungTuTong']) expect(src).toContain(`<${ten}`);
    expect(src).toMatch(/<ChungTuTabs kieu="duoi"/);
    expect(src).toMatch(/<ChungTuFieldGroup cot=\{1\}>[\s\S]*<ChungTuFieldGroup cot=\{2\}>[\s\S]*<ChungTuFieldGroup cot=\{3\}>/);
  });

  it('không còn tự dựng vỏ / thẻ / khối ô / tổng — một chỗ ở khung chung', () => {
    for (const lop of ['"mh-sheet-box', '"mh-sheet-head"', '"mh-sheet-foot"', 'mh-sheet-body ${', 'tabs cx-the-tren', 'tabs ct-the cx-the-duoi', '`mh-head cx-dau', '"cx-cot cx-c1"', '"cx-cot cx-c2"', '<div className="uxc-tong">']) expect(src).not.toContain(lop);
    // Thu nhỏ / ngăn xếp hộp do vỏ giữ (DockScope, data-bz-dialog) — MH11 không tự bọc.
    expect(src).not.toMatch(/<DockScope>/);
    expect(src).not.toMatch(/<MinimizeButton\b/);
  });

  it('vỏ MH11 (lớp mh-sheet toan-trang) nằm trong ngăn xếp hộp chung của lõi: "app", thu nhỏ "min"', () => {
    expect(src).toMatch(/<KhungChungTuVo sheetRef=\{gocSheet\} lop="mh-sheet toan-trang" minimized=\{dock\.minimized\}/);
    const goc = (min: boolean) => { const h = ve(<KhungChungTuVo lop="mh-sheet toan-trang" minimized={min} onMaskDown={() => undefined} tieuDe={null} than={<ChungTuThan />} chan={<ChungTuChan />} />); return h.slice(0, h.indexOf('>') + 1); };
    expect(goc(false)).toBe('<div class="mh-sheet toan-trang" data-bz-dialog="app">');
    expect(goc(true)).toBe('<div class="mh-sheet toan-trang is-min" data-bz-dialog="min">');
  });

  it('thẻ trên giữ đúng thẻ và cách chọn của MH11 (Phiếu · Phiếu chi · Hóa đơn · Hợp đồng · Chi nhánh, kho)', () => {
    for (const id of ["id: 'phieu'", "id: 'chi'", "id: 'hoa-don'", "id: 'hd-don'", "id: 'quan-tri'"]) expect(src).toContain(id);
    expect(src).toMatch(/cham: Boolean\(v\.contractCode \|\| v\.refIds\?\.length\)/);
  });
});
