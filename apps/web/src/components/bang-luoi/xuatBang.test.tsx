// [2026-12-17 11:28 PM Võ Hoàng] PHASE-047 — S047-45: vector so khớp lưới app ⇄ lưới lõi trên cùng bộ dữ liệu — tệp xuất so từng ô, ánh xạ props, cờ bật thử (đóng góp)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { exportSheet, EMPTY_PREFS, type Column as CotLoi } from '@bizcity/web-shell/grid-model';
import { DataGrid, type Column } from '../DataGrid';
import { bangXuatApp, themTieuDe } from './xuatBang';
import { cotChoLoi } from './LuoiLoi';

type Dong = { id: string; so: string; ngay: string; luc: string; sl: number; gia: number; tien: number; xong: boolean; ghi: string };
const DONG: Dong[] = [
  { id: 'a', so: 'PN001', ngay: '2026-12-01', luc: '2026-12-01T03:05:00Z', sl: 1.5, gia: 12500.25, tien: 18750, xong: true, ghi: '—' },
  { id: 'b', so: 'PN002', ngay: '2026-12-02', luc: '2026-12-02T16:59:00Z', sl: 0, gia: 0, tien: -4200.5, xong: false, ghi: 'giao gấp' },
  { id: 'c', so: 'PN003', ngay: 'không rõ', luc: '', sl: 2, gia: 100, tien: 200, xong: true, ghi: '_' },
];
const COT: Column<Dong>[] = [
  { key: 'so', header: 'Số phiếu', type: 'code' },
  { key: 'ngay', header: 'Ngày', type: 'date' },
  { key: 'luc', header: 'Lúc', type: 'datetime' },
  { key: 'sl', header: 'SL', type: 'qty', band: 'Hàng', sum: true },
  { key: 'gia', header: 'Đơn giá', type: 'price', band: 'Hàng', footer: '—' },
  { key: 'tien', header: 'Thành tiền', type: 'money', sum: true },
  { key: 'xong', header: 'Xong', type: 'check' },
  { key: 'ghi', header: <i>Ghi chú</i>, title: 'Ghi chú' },
  { key: 'chon', header: '', noExport: true },
  { key: 'tong', header: 'Tổng riêng', type: 'money', footerValue: (rows) => rows.length * 10 },
];
const NGAY = '2026-12-17';
const view = DONG.map((r, i) => ({ r, i }));

const banApp = (cols: Column<Dong>[], o: { title?: string; gon?: boolean; widths?: Record<string, number>; footerLabel?: string | false } = {}) =>
  bangXuatApp({ cols, widths: o.widths ?? {}, view, dataRows: DONG, title: o.title, fileName: 'so-quy', footerLabel: o.footerLabel, gon: o.gon, coTong: true, today: NGAY });
const banLoi = (cols: Column<Dong>[], o: { title?: string; gon?: boolean; widths?: Record<string, number>; footerLabel?: string | false } = {}) =>
  exportSheet({ columns: cols as CotLoi<Dong>[], prefs: { ...EMPTY_PREFS, widths: o.widths ?? {} }, view, dataRows: DONG, title: o.title, fileName: 'so-quy', footerLabel: o.footerLabel, slim: o.gon, today: NGAY });

describe('S047-45 — tệp xuất lưới app ⇄ lưới lõi (so từng ô)', () => {
  it('tiêu đề hai tầng, ngày thật, số, ô tích, dấu trống, noExport, dòng tổng: trùng từng ô', () => {
    const app = banApp(COT, { title: 'Sổ quỹ tháng 12' });
    const loi = banLoi(COT, { title: 'Sổ quỹ tháng 12' });
    expect(loi.rows.length).toBe(app.rows.length);
    app.rows.forEach((dong, i) => dong.forEach((o, j) => expect([i, j, loi.rows[i]![j]]).toEqual([i, j, o])));
    expect(loi).toEqual(app);
  });

  it('bảng gọn: nhãn dòng tổng "Cộng" ở cả hai', () => {
    expect(banLoi(COT, { gon: true })).toEqual(banApp(COT, { gon: true }));
    expect(banApp(COT, { gon: true }).rows.at(-1)![0]).toBe('Cộng');
  });

  it('độ rộng người dùng đã kéo đổi độ rộng cột của tệp như nhau', () => {
    const w = { so: 300, tien: 20 };
    expect(banLoi(COT, { widths: w }).widths).toEqual(banApp(COT, { widths: w }).widths);
  });

  it('không nhóm tiêu đề: một dòng tiêu đề cột, không ô gộp', () => {
    const phang = COT.map(({ band: _b, ...c }) => c);
    expect(banLoi(phang)).toEqual(banApp(phang));
    expect(banApp(phang).merges).toEqual([]);
  });

  it('lõi tìm tên màn ở chỗ khác app: chèn tiêu đề sau vẫn ra đúng tệp của app', () => {
    const loiChuaTen = banLoi(COT);
    expect(themTieuDe(loiChuaTen, 'Sổ quỹ tháng 12', false)).toEqual(banApp(COT, { title: 'Sổ quỹ tháng 12' }));
    expect(themTieuDe(loiChuaTen, 'X', true)).toBe(loiChuaTen);
    expect(themTieuDe(loiChuaTen, '', false)).toBe(loiChuaTen);
  });
});

describe('S047-45 — ánh xạ cột và cờ bật thử', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('cột cuối "Chức năng" chưa khai ghim thì ghim phải; đã khai / cột khác thì giữ nguyên', () => {
    const c: Column<Dong>[] = [{ key: 'so', header: 'Số' }, { key: 'cn', header: 'Chức năng' }];
    expect(cotChoLoi(c).at(-1)!.ghim).toBe('phai');
    expect(c[1]!.ghim).toBeUndefined();
    const daGhim: Column<Dong>[] = [{ key: 'so', header: 'Số' }, { key: 'cn', header: 'Chức năng', ghim: 'trai' }];
    expect(cotChoLoi(daGhim)).toBe(daGhim);
    expect(cotChoLoi(COT)).toBe(COT);
  });

  // [2026-12-19 09:28 AM Võ Hoàng] PHASE-047 — S047-45 đợt 3: MH11 xếp cột ẩn mặc định ra sau cột Chức năng — vẫn ghim cột Chức năng như lưới app (đóng góp)
  it('cột ẩn mặc định đứng sau "Chức năng": vẫn ghim "Chức năng", không ghim cột ẩn', () => {
    const c: Column<Dong>[] = [{ key: 'so', header: 'Số' }, { key: 'cn', header: 'Chức năng' }, { key: 'ghi', header: 'Ghi chú', hidden: true }, { key: 'sl', header: 'SL', hidden: true }];
    expect(cotChoLoi(c).map((x) => x.ghim)).toEqual([undefined, 'phai', undefined, undefined]);
    const html = renderToStaticMarkup(<DataGrid rows={DONG} columns={c} rowKey={(x) => x.id} />).replace(/<style[\s\S]*?<\/style>/g, '');
    expect(html).toMatch(/<th[^>]*class="bz-grid-pin bz-grid-pin-right[^"]*"[^>]*>Chức năng/);
  });

  // [2026-12-21 04:49 PM Võ Hoàng] PHASE-047 — S047-45 đợt 4: gỡ lưới app — bỏ cờ `?luoi=app` và prop `loi`; lưới lõi là lưới duy nhất (đóng góp)
  it('luôn vẽ lưới lõi — địa chỉ có ?luoi=app (máy từng chọn lưới app) không đổi gì', () => {
    vi.stubGlobal('window', { location: { search: '?luoi=app' }, localStorage: { getItem: () => 'app', setItem: () => undefined, removeItem: () => undefined } });
    const html = renderToStaticMarkup(<DataGrid rows={DONG} columns={COT} rowKey={(r) => r.id} />);
    expect(html).toContain('bz-grid-table');
    expect(html).not.toContain('class="dgrid');
    for (const chu of ['PN001', 'PN003', 'Số phiếu', 'Thành tiền']) expect(html).toContain(chu);
  });

  // [2026-12-19 12:02 AM Võ Hoàng] PHASE-047 — S047-45 đợt 2b: lõi 0.9.6 sắp bằng nút ↕ riêng như lưới app (đóng góp)
  it('lưới lõi sắp bằng nút ↕ riêng (sortTrigger="button"), không gắn sắp vào cả ô tiêu đề', () => {
    const loi = renderToStaticMarkup(<DataGrid rows={DONG} columns={COT} rowKey={(r) => r.id} />);
    expect(loi.replace(/<style[\s\S]*?<\/style>/g, '')).toMatch(/<button[^>]*class="[^"]*bz-grid-sort-btn/);
  });
});
