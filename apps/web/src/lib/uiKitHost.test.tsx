// [2026-12-15 04:10 AM Võ Hoàng] PHASE-047 S047-34 — BIZCITY-EXTENSION §3f: thanh danh sách chung qua mặt tiền @ketoan/ui-kit —
//   có khung thì vẽ đúng ThanhDanhSach của app (như MH11), khung cũ thì hàng nút tối thiểu; useBoLoc đếm số lọc khác mặc định (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { provideUiKit, TheDanhSach, ThanhDanhSach, useBoLoc, useNutBang, type UiKitImpl } from '@ketoan/ui-kit';
import { installUiKit } from './uiKitHost';

const ve = (n: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider>);
const khong = () => undefined;

function ThanhCoBang() {
  const b = useNutBang();
  return <ThanhDanhSach bang={b} lamMoi={khong} them={{ chinh: { key: 'moi', label: 'Lập đơn', onClick: khong }, luaChon: [] }} nutRieng={<button type="button">Riêng</button>} />;
}

describe('@ketoan/ui-kit ThanhDanhSach (§3f)', () => {
  it('khung cấp bản thật: vẽ thanh chung của app — Làm mới, Xuất Excel, In, Thiết lập cột', () => {
    installUiKit();
    const h = ve(<ThanhCoBang />);
    expect(h).toContain('ct-toolbar');
    expect(h).toContain('ct-toolbar-phai');
    for (const ten of ['Thêm', 'Làm mới', 'Xuất Excel', 'In danh sách', 'Thiết lập cột', 'Riêng']) expect(h, ten).toContain(ten);
  });
  it('thẻ chia nhóm: hai thẻ trở lên mới vẽ, thẻ đang chọn có aria-selected', () => {
    installUiKit();
    expect(ve(<TheDanhSach ds={[['a', 'Tất cả']]} chon="a" onChon={khong} />)).toBe('');
    const h = ve(<TheDanhSach ds={[['a', 'Tất cả'], ['b', 'Chờ duyệt']]} chon="b" onChon={khong} />);
    expect(h).toContain('role="tablist"');
    expect(h).toMatch(/aria-selected="true"[^>]*>Chờ duyệt/);
  });
  it('khung cũ không cấp thanh: vẫn vẽ hàng nút tối thiểu cùng lớp CSS, không vỡ màn', () => {
    provideUiKit({} as UiKitImpl);
    const h = ve(<ThanhCoBang />);
    expect(h).toContain('ct-toolbar');
    expect(h).toContain('Lập đơn');
    expect(h).toContain('Làm mới');
    installUiKit();
  });
});

describe('@ketoan/ui-kit useBoLoc', () => {
  it('số trên nút phễu = số trường đang khác mặc định', () => {
    let so = -1;
    function Mau() { so = useBoLoc({ kenh: 'web', ttt: '' }, khong, { kenh: '', ttt: '' }).soLoc; return null; }
    ve(createElement(Mau));
    expect(so).toBe(1);
  });
});
