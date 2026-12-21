// [2026-12-15 02:48 PM Võ Hoàng] PHASE-047 S047-43 — test sắp xếp DataGrid theo 7 ca của phụ lục kiểm toán View Framework 15/12:
//   tăng → giảm → bỏ, cột noSort, sắp cùng lọc cột, giữ dòng chọn (rowKey theo chỉ số gốc), tổng không đổi; vẽ tĩnh nút + aria-sort (đóng góp)
// [2026-12-21 04:49 PM Võ Hoàng] PHASE-047 — S047-45 đợt 4: gỡ lưới app — 7 ca kiểm trên lưới lõi (nextSort / applyView của @bizcity/web-shell và bảng vẽ thật);
//   thêm test chặn: CSS tĩnh luoi-loi.css không còn lớp dgrid, CSS của app không thêm lại luật cho lưới app đã gỡ (đóng góp)
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyView, EMPTY_GRID_STATE, nextSort, type GridState } from '@bizcity/web-shell/grid-model';
import { DataGrid, type Column, type DataGridProps } from './DataGrid';

type Dong = { id: string; so: string; ncc: string; tien: number };
const DONG: Dong[] = [
  { id: 'a', so: 'PN003', ncc: 'Bình An', tien: 500 },
  { id: 'b', so: 'PN001', ncc: 'An Phát', tien: 1500 },
  { id: 'c', so: 'PN002', ncc: 'Cường Thịnh', tien: 80 },
  { id: 'd', so: 'PN004', ncc: 'Bình An', tien: 2500 },
];
const COT: Column<Dong>[] = [
  { key: 'so', header: 'Số phiếu', value: (r) => r.so },
  { key: 'ncc', header: 'Nhà cung cấp', value: (r) => r.ncc },
  { key: 'tien', header: 'Tiền', type: 'money', value: (r) => r.tien, sum: true },
  { key: 'ghichu', header: 'Ghi chú', value: () => '', noSort: true },
];
type Sap = GridState['sort'];
const ids = (l: { r: Dong }[]) => l.map((x) => x.r.id);
const sapCot = (sort: Sap, filters: Record<string, string> = {}) => applyView(DONG, COT, { ...EMPTY_GRID_STATE, sort, filters }).view;
const ve = (p: Partial<DataGridProps<Dong>> = {}) =>
  renderToStaticMarkup(<DataGrid rows={DONG} columns={COT} rowKey={(r) => r.id} {...p} />).replace(/<style[\s\S]*?<\/style>/g, '');

describe('S047-43 — DataGrid sắp xếp theo cột (lưới lõi)', () => {
  it('1–3. bấm lần 1 tăng, lần 2 giảm, lần 3 bỏ; bấm cột khác bắt đầu lại từ tăng', () => {
    let s: Sap = null;
    s = nextSort(s, 'tien'); expect(s).toEqual({ key: 'tien', dir: 1 });
    expect(ids(sapCot(s))).toEqual(['c', 'a', 'b', 'd']);
    s = nextSort(s, 'tien'); expect(s).toEqual({ key: 'tien', dir: -1 });
    expect(ids(sapCot(s))).toEqual(['d', 'b', 'a', 'c']);
    s = nextSort(s, 'tien'); expect(s).toBeNull();
    expect(ids(sapCot(s))).toEqual(['a', 'b', 'c', 'd']);
    expect(nextSort({ key: 'tien', dir: -1 }, 'so')).toEqual({ key: 'so', dir: 1 });
  });

  it('sắp chữ theo tiếng Việt và giữ thứ tự gốc khi bằng nhau', () => {
    expect(ids(sapCot({ key: 'ncc', dir: 1 }))).toEqual(['b', 'a', 'd', 'c']);
  });

  it('4. cột noSort không sắp (kể cả khi trạng thái trỏ vào nó) và không có nút', () => {
    expect(ids(sapCot({ key: 'ghichu', dir: -1 }))).toEqual(['a', 'b', 'c', 'd']);
    const html = ve();
    const thCua = (h: string) => h.slice(h.lastIndexOf('<th', h.indexOf('Ghi chú')), h.indexOf('</th>', h.indexOf('Ghi chú')));
    expect(html.match(/class="bz-grid-sort-btn[" ]/g)).toHaveLength(3);
    expect(thCua(html)).not.toContain('bz-grid-sort-btn');
  });

  it('5. sắp chạy cùng lọc cột (lọc trước, sắp sau)', () => {
    expect(ids(sapCot({ key: 'tien', dir: -1 }, { tien: '>100' }))).toEqual(['d', 'b', 'a']);
    expect(ids(sapCot({ key: 'so', dir: 1 }, { ncc: 'binh an' }))).toEqual(['a', 'd']);
  });

  it('6. dòng chọn giữ đúng: mỗi dòng mang chỉ số gốc nên rowKey không đổi khi đổi thứ tự', () => {
    const rowKey = (r: Dong, i: number) => `${r.id}-${i}`;
    const goc = new Map(sapCot(null).map(({ r, i }) => [r.id, rowKey(r, i)]));
    for (const s of [{ key: 'tien', dir: 1 }, { key: 'tien', dir: -1 }, { key: 'ncc', dir: 1 }] as Sap[]) {
      for (const { r, i } of sapCot(s)) expect(rowKey(r, i)).toBe(goc.get(r.id));
    }
  });

  it('7. tổng cộng không đổi khi sắp; đổi đúng theo lọc', () => {
    const tong = (l: { r: Dong }[]) => l.reduce((t, x) => t + x.r.tien, 0);
    expect(tong(sapCot({ key: 'tien', dir: -1 }))).toBe(tong(sapCot(null)));
    expect(tong(sapCot({ key: 'ncc', dir: 1 }, { tien: '>100' }))).toBe(tong(sapCot(null, { tien: '>100' })));
    expect(tong(sapCot(null, { tien: '>100' }))).toBe(4500);
  });

  it('defaultSort: bảng mở đã sắp, tiêu đề có aria-sort và nút đang bật', () => {
    const html = ve({ defaultSort: { key: 'tien', dir: 'desc' } });
    expect(html).toContain('aria-sort="descending"');
    expect(html).toContain('bz-grid-sort-btn bz-on');
    expect(html.indexOf('PN004')).toBeLessThan(html.indexOf('PN001'));
    expect(html.indexOf('PN001')).toBeLessThan(html.indexOf('PN003'));
    expect(ve()).not.toContain('aria-sort');
  });
});

describe('S047-45 đợt 4 — CSS lưới sau khi gỡ lưới app', () => {
  const SRC = fileURLToPath(new URL('..', import.meta.url));
  // vitest không xử lý CSS (`?raw` ra chuỗi rỗng) ⇒ đọc thẳng tệp
  const cssLuoi = readFileSync(join(SRC, 'components/bang-luoi/luoi-loi.css'), 'utf8');
  const tepCss = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === 'node_modules' ? [] : tepCss(join(d, e.name))) : e.name.endsWith('.css') ? [join(d, e.name)] : []);
  /** Lớp dgrid còn dùng: hàng ô lọc / phễu (khung/LocCot, RaSoatLapChungTu) và hộp lọc nhanh ValuePicker. */
  const SONG = new Set(['dgrid-filter', 'dgrid-funnel', 'dgrid-picker', 'dgrid-picker-list', 'dgrid-picker-foot']);
  /** Nợ: tệp do dòng giữ chỗ khác giữ (CHUNG-TU · DIEUCHINH) — chỉ được bớt. */
  const NO: Record<string, number> = { 'phan-he/mua-hang/hoa-don/xu-ly-hoa-don.css': 3 };
  const lopChet = (css: string) => (css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/:not\([^)]*\)/g, '').match(/\.dgrid[\w-]*/g) ?? [])
    .map((x) => x.slice(1)).filter((x) => !SONG.has(x));

  it('luoi-loi.css là CSS tĩnh cho lớp bz-grid-*: có luật, không còn lớp dgrid', () => {
    expect(cssLuoi).toContain('.bz-grid-table');
    expect(cssLuoi.length).toBeGreaterThan(5000);
    expect(cssLuoi.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/dgrid/);
  });

  it('CSS của app không còn luật cho lớp của lưới app đã gỡ (ngoài nợ đã ghi)', () => {
    const sai: string[] = [];
    for (const f of tepCss(SRC)) {
      const ten = relative(SRC, f).replace(/\\/g, '/');
      const chet = lopChet(readFileSync(f, 'utf8'));
      if (chet.length > (NO[ten] ?? 0)) sai.push(`${ten}: ${chet.join(', ')}`);
    }
    expect(sai).toEqual([]);
  });
});
