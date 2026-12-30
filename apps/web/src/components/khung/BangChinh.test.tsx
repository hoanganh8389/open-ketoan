// [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn: test luật chọn lưới chính của màn (khung/BangChinh) và thanh nút khi không có khung (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { chonLuoiChinh, choLamChinh, KhungBangChinh } from './BangChinh';
import { ThanhDanhSach } from './ThanhDanhSach';
import { useNutBang } from './HopThoaiChung';

const ve = (n: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider>);

describe('chonLuoiChinh — lưới chính của màn', () => {
  it('một lưới + một thanh ⇒ lưới đó là lưới chính, thanh đó hiện Xuất / Cột', () => {
    expect(chonLuoiChinh(['l1'], [{ id: 't1', uuTien: 1 }], [])).toEqual({ chu: 'l1', thanh: 't1' });
  });
  it('thanh của màn (ưu tiên 2) thắng đầu trang (ưu tiên 1); cùng ưu tiên thì thanh đăng ký trước', () => {
    expect(chonLuoiChinh(['l1'], [{ id: 'dau', uuTien: 1 }, { id: 'thanh', uuTien: 2 }], []).thanh).toBe('thanh');
    expect(chonLuoiChinh(['l1'], [{ id: 'a', uuTien: 2 }, { id: 'b', uuTien: 2 }], []).thanh).toBe('a');
  });
  it('nhiều lưới (bảng điều khiển, màn ghép) ⇒ không lưới nào bị gọn, giữ hàng công cụ riêng', () => {
    expect(chonLuoiChinh(['l1', 'l2'], [{ id: 't1', uuTien: 2 }], [])).toEqual({ chu: null, thanh: null });
  });
  it('không có thanh đặt nút ⇒ không gọn (không làm mất nút Xuất / Cột)', () => {
    expect(chonLuoiChinh(['l1'], [], [])).toEqual({ chu: null, thanh: null });
  });
  it('màn đã tự nối `bang` ⇒ khung không nối thêm lưới nào', () => {
    expect(chonLuoiChinh(['l1'], [{ id: 't1', uuTien: 2 }], ['r1'])).toEqual({ chu: null, thanh: null });
  });
});

describe('choLamChinh — lưới trong hộp thoại / lồng trong lưới khác không làm lưới chính', () => {
  const el = (trongHop: boolean, chaLuoi: boolean) => ({
    closest: (s: string) => (trongHop && s.includes('.modal') ? {} : null),
    parentElement: { closest: (s: string) => (chaLuoi && s.includes('.bz-grid') ? {} : null) },
  }) as unknown as HTMLElement;
  it('lưới nằm thẳng trên màn ⇒ được', () => { expect(choLamChinh(el(false, false))).toBe(true); });
  it('lưới trong hộp thoại / ngăn kéo ⇒ không', () => { expect(choLamChinh(el(true, false))).toBe(false); });
  it('lưới lồng trong lưới khác ⇒ không', () => { expect(choLamChinh(el(false, true))).toBe(false); });
});

describe('ThanhDanhSach với khung lưới chính', () => {
  function CoBang() { const b = useNutBang(); return <ThanhDanhSach bang={b} inDs={false} />; }
  it('màn tự nối `bang` ⇒ vẫn có Xuất Excel + Thiết lập cột như trước', () => {
    const h = ve(<KhungBangChinh><CoBang /></KhungBangChinh>);
    expect(h).toMatch(/aria-label="(Xuất|ketoan:action.export)"/); // [2026-12-30 09:46 AM Nguyễn Văn Thủy] VFER-D1 — chữ ngắn Xuất ▾ · Cột (đóng góp)
    expect(h).toContain('aria-label="Cột"');
  });
  it('không `bang`, chưa có lưới chính ⇒ không vẽ nút Xuất / Cột rỗng', () => {
    const h = ve(<KhungBangChinh><ThanhDanhSach inDs={false} /></KhungBangChinh>);
    expect(h).not.toMatch(/aria-label="(Xuất|ketoan:action.export)"/);
    expect(h).not.toContain('aria-label="Cột"');
  });
  it('ngoài khung (màn nhúng, test) ⇒ chạy như cũ', () => {
    expect(ve(<ThanhDanhSach inDs={false} />)).toContain('ct-toolbar');
  });
});
