// [2026-12-15 04:10 AM Võ Hoàng] PHASE-047 S047-34 — BIZCITY-EXTENSION §3f: thanh danh sách chung qua mặt tiền @ketoan/ui-kit —
//   có khung thì vẽ đúng ThanhDanhSach của app (như MH11), khung cũ thì hàng nút tối thiểu; useBoLoc đếm số lọc khác mặc định (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { BangDong, Barcode, NhapExcel, provideUiKit, TheDanhSach, ThanhDanhSach, useBoLoc, useNutBang, type CotDong, type ImportKind, type UiKitImpl } from '@ketoan/ui-kit';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { BO_CHU_APP } from '@/i18n/chu';
import { installUiKit } from './uiKitHost';

// [2026-12-22 11:44 AM Võ Hoàng] S047-46 — vẽ trong bộ chữ của app như khi chạy thật (thanh dùng chữ vùng ketoan qua t()) (đóng góp)
const ve = (n: ReactNode) => renderToStaticMarkup(<I18nProvider initial={BO_CHU_APP}><QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider></I18nProvider>);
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
  // [2026-12-22 11:42 AM Võ Hoàng] S047-46 — khung cũ không cấp hook nữa (ui-kit bỏ bản chép useNutBang): thanh tối thiểu vẽ không cần `bang` (đóng góp)
  it('khung cũ không cấp thanh: vẫn vẽ hàng nút tối thiểu cùng lớp CSS, không vỡ màn', () => {
    provideUiKit({} as UiKitImpl);
    const h = ve(<ThanhDanhSach lamMoi={khong} them={{ chinh: { key: 'moi', label: 'Lập đơn', onClick: khong }, luaChon: [] }} />);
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

// [2026-12-16 10:37 PM khanhtd] PHASE-044 — BIZCITY-EXTENSION §3h: hàm chuyển NhapExcel — có khung thì mở trình nhập của app, khung cũ báo chưa hỗ trợ (đóng góp)
describe('@ketoan/ui-kit NhapExcel (§3h)', () => {
  const loai: ImportKind = {
    id: 'thu', title: 'Hồ sơ thử', desc: 'Loại nhập thử', keyField: 'code', invalidate: [],
    fields: [{ key: 'code', header: 'Mã', required: true }], run: async () => ({ created: 0, updated: 0, failed: 0, rows: [] }),
  };
  it('khung cấp trình nhập: không vẽ câu báo chưa hỗ trợ (trình nhập của app nạp lười)', () => {
    installUiKit();
    expect(ve(<NhapExcel loai={loai} onClose={khong} />)).not.toContain('chưa hỗ trợ nhập Excel');
  });
  it('khung cũ không cấp: Modal báo chưa hỗ trợ, tiêu đề theo loại nhập', () => {
    provideUiKit({ Modal: (p) => <div className="modal"><b>{p.title}</b>{p.children}</div> } as UiKitImpl);
    const h = ve(<NhapExcel loai={loai} onClose={khong} />);
    expect(h).toContain('Hồ sơ thử');
    expect(h).toContain('Khung giao diện chưa hỗ trợ nhập Excel.');
    installUiKit();
  });
});

// [2026-12-20 10:23 AM Võ Hoàng] PHASE-047 — BIZCITY-EXTENSION 1.11.0-draft §3i: hàm chuyển BangDong — có khung thì vẽ bảng nhập dòng của app, khung cũ vẽ bảng tối giản cùng chữ ký (đóng góp)
describe('@ketoan/ui-kit BangDong (§3i)', () => {
  type Dong = { ma: string; sl: number };
  const rows: Dong[] = [{ ma: 'A1', sl: 2 }, { ma: 'B2', sl: 5 }];
  const cot: CotDong<Dong>[] = [
    { key: 'ma', ten: 'Mã hàng', o: (d, i) => `${i}:${d.ma}` },
    { key: 'sl', ten: 'SL', so: true, o: (d) => d.sl, cong: 7 },
    { key: 'an', ten: 'Ẩn', an: true, o: () => 'x' },
  ];
  it('khung cấp bản thật: vẽ BangDong của app — chỉ số dòng đúng vị trí, cột số căn phải, dòng cộng, cột ẩn không vẽ', () => {
    installUiKit();
    const h = ve(<BangDong rows={rows} cot={cot} rowKey={(d) => d.ma} nhanCong="Cộng" />);
    expect(h).toContain('bang-dong-khung');
    expect(h).toContain('0:A1');
    expect(h).toContain('1:B2');
    expect(h).toContain('Cộng');
    expect(h).not.toContain('Ẩn');
  });
  it('không có dòng: hiện câu trong', () => {
    installUiKit();
    expect(ve(<BangDong rows={[]} cot={cot} rowKey={(d) => d.ma} trong="Chưa có dòng" />)).toContain('Chưa có dòng');
  });
  it('khung cũ không cấp BangDong: vẽ bảng tối giản lớp grid, cùng chữ ký, không vỡ màn', () => {
    provideUiKit({} as UiKitImpl);
    const h = ve(<BangDong rows={rows} cot={cot} rowKey={(d) => d.ma} nhanCong="Cộng" dongThem={<button type="button">Thêm dòng</button>} />);
    expect(h).toContain('class="grid"');
    expect(h).toContain('1:B2');
    expect(h).toMatch(/class="num">7/);
    expect(h).toContain('Thêm dòng');
    expect(h).not.toContain('Ẩn');
    installUiKit();
  });
});

// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: 1.12.0-draft §3j: mã vạch cho tem in của module (đóng góp)
describe('@ketoan/ui-kit Barcode (§3j)', () => {
  it('có khung thì vẽ SVG của khung; khung cũ thì hiện mã bằng chữ', () => {
    installUiKit();
    expect(ve(<Barcode value="T3ABC" />)).toContain('<svg');
    provideUiKit({} as UiKitImpl);
    const h = ve(<Barcode value="T3ABC" />);
    expect(h).toContain('T3ABC');
    expect(h).not.toContain('<svg');
    installUiKit();
  });
});
