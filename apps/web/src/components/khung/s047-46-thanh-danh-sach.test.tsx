// [2026-12-22 11:43 AM Võ Hoàng] S047-46 — thanh danh sách qua bộ thao tác của lõi (resolveActions + useActionRunner): DOM giữ như MH11, thaoTac theo quyền, Thêm ▾ theo quyền, chữ qua t(), ba hook của ui-kit là của khung (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { provideUiKit, useBoLoc as useBoLocKit, useChonDong as useChonDongKit, useNutBang as useNutBangKit, type UiKitImpl } from '@ketoan/ui-kit';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { CHU_KETOAN } from '@/i18n/ketoan';
import { BO_CHU_APP, boChu } from '@/i18n/chu';
import { installUiKit } from '@/lib/uiKitHost';
import { ThanhDanhSach } from './ThanhDanhSach';
import { NutThemChungTu } from './NutMenu';

const ve = (n: ReactNode, bo = BO_CHU_APP) => renderToStaticMarkup(<I18nProvider initial={bo}><QueryClientProvider client={new QueryClient()}><MemoryRouter>{n}</MemoryRouter></QueryClientProvider></I18nProvider>).replace(/<!-- -->/g, '');
const khong = () => undefined;
const can = (q: string) => q !== 'pos:doi-chieu';

describe('S047-46 — nút tiện ích qua ActionDef của lõi, DOM như MH11', () => {
  it('Làm mới · Nhập Excel · In · Hướng dẫn vẫn là nút biểu tượng cũ, đúng thứ tự, đúng lớp', () => {
    const h = ve(<ThanhDanhSach lamMoi={khong} nhapExcel={khong} huongDan="mua-hang" />);
    expect(h).toContain('<button type="button" class="btn btn-sm btn-icon btn-nap" data-tip="Làm mới" aria-label="Làm mới">');
    expect(h).toContain('<button type="button" class="btn btn-sm btn-icon" data-tip="Nhập từ Excel" aria-label="Nhập từ Excel">');
    const vt = ['Làm mới', 'Nhập từ Excel', 'In danh sách', 'Hướng dẫn'].map((ten) => h.indexOf(`data-tip="${ten}"`));
    expect(vt.every((v) => v > 0)).toBe(true);
    expect([...vt].sort((a, b) => a - b)).toEqual(vt);
  });
  it('tiếng Anh: chữ của thanh đổi theo ngôn ngữ (không còn viết cứng)', () => {
    const h = ve(<ThanhDanhSach lamMoi={khong} huongDan="mua-hang" them={{ chinh: { key: 'po', label: 'Purchase', onClick: khong }, luaChon: [{ key: 'x', label: 'X', onClick: khong }] }} />, boChu('en'));
    for (const ten of ['data-tip="Refresh"', 'data-tip="Print list"', 'data-tip="Guide"', '> Add</button>', 'title="Create purchase"', 'aria-label="Choose another kind of document"']) expect(h, ten).toContain(ten);
  });
  it('không khai thì không có nút; inDs={false} bỏ nút In', () => {
    const h = ve(<ThanhDanhSach inDs={false} />);
    for (const ten of ['Làm mới', 'Nhập từ Excel', 'In danh sách', 'Hướng dẫn']) expect(h, ten).not.toContain(`data-tip="${ten}"`);
  });
});

describe('S047-46 — thaoTac: việc của màn đứng chỗ nutRieng cũ, theo quyền', () => {
  const doiChieu = { id: 'dc', label: 'Đối chiếu', title: 'So với mã bot', run: khong };
  it('nút chữ cùng nhìn với nút riêng cũ, sau Thêm, trước Làm mới', () => {
    const h = ve(<ThanhDanhSach lamMoi={khong} them={{ luaChon: [] }} thaoTac={[doiChieu]} />);
    expect(h).toContain('<button type="button" class="btn btn-sm" title="So với mã bot">Đối chiếu</button>');
    expect(h.indexOf('ct-them')).toBeLessThan(h.indexOf('Đối chiếu'));
    expect(h.indexOf('Đối chiếu')).toBeLessThan(h.indexOf('data-tip="Làm mới"'));
  });
  it('không có quyền thì ẩn; keepWhenDenied thì khoá và nói vì sao; disabledReason thì khoá', () => {
    const an = ve(<ThanhDanhSach inDs={false} can={can} thaoTac={[{ ...doiChieu, permission: 'pos:doi-chieu' }]} />);
    expect(an).not.toContain('Đối chiếu');
    const khoa = ve(<ThanhDanhSach inDs={false} can={can} thaoTac={[{ ...doiChieu, permission: 'pos:doi-chieu', keepWhenDenied: true, deniedReason: 'Chưa có quyền đối chiếu' }]} />);
    expect(khoa).toContain('<button type="button" class="btn btn-sm" title="Chưa có quyền đối chiếu" disabled="">Đối chiếu</button>');
    const ly = ve(<ThanhDanhSach inDs={false} thaoTac={[{ ...doiChieu, disabledReason: 'Chưa chọn kỳ' }]} />);
    expect(ly).toContain('title="Chưa chọn kỳ" disabled=""');
    const co = ve(<ThanhDanhSach inDs={false} can={() => true} thaoTac={[{ ...doiChieu, permission: 'pos:doi-chieu' }]} />);
    expect(co).toContain('>Đối chiếu</button>');
  });
  it('có icon thì nút biểu tượng (tên hiện khi rê chuột)', () => {
    const h = ve(<ThanhDanhSach inDs={false} thaoTac={[{ ...doiChieu, icon: <svg className="ic" /> }]} />);
    expect(h).toContain('data-tip="Đối chiếu" aria-label="Đối chiếu"><svg class="ic"></svg></button>');
  });
});

describe('S047-46 — Thêm ▾ theo quyền, chữ qua t()', () => {
  const po = { key: 'po', label: 'Phiếu mua', onClick: khong };
  const tra = { key: 'tra', label: 'Phiếu trả', onClick: khong, quyen: 'mh:tra-lap' };
  const coQuyen = (q: string) => q !== 'mh:tra-lap';
  it('lựa chọn không có quyền thì ẩn; còn lựa chọn thì còn mũi tên', () => {
    const h = ve(<NutThemChungTu chinh={po} luaChon={[po, tra]} can={coQuyen} />);
    expect(h).toContain('title="Lập phiếu mua"');
    expect(h).toContain('aria-label="Chọn loại chứng từ khác"');
    expect(ve(<NutThemChungTu chinh={po} luaChon={[tra]} can={coQuyen} />)).not.toContain('ct-them-mui');
  });
  it('loại chính không có quyền: phần chữ mở danh sách; không còn gì thì không vẽ nút', () => {
    expect(ve(<NutThemChungTu chinh={tra} luaChon={[po]} can={coQuyen} />)).toContain('title="Chọn loại chứng từ cần lập"');
    expect(ve(<NutThemChungTu chinh={tra} luaChon={[tra]} can={coQuyen} />)).toBe('');
    expect(ve(<NutThemChungTu luaChon={[]} />)).toContain('ct-them');
  });
  it('thanh truyền can xuống Thêm ▾', () => {
    expect(ve(<ThanhDanhSach inDs={false} can={coQuyen} them={{ chinh: tra, luaChon: [tra] }} />)).not.toContain('ct-them');
  });
  it('chữ mới của thanh có đủ vi và en, cùng tham số', () => {
    for (const k of ['toolbar.print_list', 'toolbar.create_kind', 'toolbar.choose_kind', 'toolbar.choose_other_kind', 'toolbar.more_actions'] as const) {
      expect(CHU_KETOAN.vi[k], k).toBeTruthy();
      expect(CHU_KETOAN.en[k], k).toBeTruthy();
    }
  });
});

describe('S047-46 — @ketoan/ui-kit không giữ bản chép useNutBang / useBoLoc / useChonDong', () => {
  it('ba hook chạy bằng bản của khung, truyền nguyên tham số (cả resetOn)', () => {
    const goi: unknown[] = [];
    provideUiKit({
      useNutBang: () => { goi.push('nut'); return { xuat: { current: null }, cot: { current: null } }; },
      useBoLoc: (a: unknown, _b: unknown, c: unknown) => { goi.push(['loc', a, c]); return { nhap: a, dat: khong, soLoc: 0, boLoc: () => ({ soLoc: 0, onMo: khong, onLoc: khong, onMacDinh: khong, children: null }) }; },
      useChonDong: (rows: unknown[], _k: unknown, o: unknown) => { goi.push(['chon', rows.length, o]); return { cot: { key: '__chon' }, daChon: [], so: 0, boChon: khong }; },
    } as unknown as UiKitImpl);
    function Mau() { useNutBangKit(); useBoLocKit({ a: '1' }, khong, { a: '' }); useChonDongKit([{ id: 'x' }], (r) => r.id, { resetOn: ['f'] }); return null; }
    ve(createElement(Mau));
    expect(goi).toEqual(['nut', ['loc', { a: '1' }, { a: '' }], ['chon', 1, { resetOn: ['f'] }]]);
  });
  it('khung thiếu hook: báo rõ tên hook, không chạy bản chép', () => {
    provideUiKit({} as UiKitImpl);
    function Mau() { useChonDongKit([], () => ''); return null; }
    expect(() => ve(createElement(Mau))).toThrow(/chưa cung cấp useChonDong/);
  });
  it('khung của app (installUiKit) cấp đủ ba hook: cột ô tích có nhãn qua t()', () => {
    installUiKit();
    let soLoc = -1;
    function Mau() {
      const b = useNutBangKit();
      soLoc = useBoLocKit({ k: 'web' }, khong, { k: '' }).soLoc;
      const ch = useChonDongKit([{ id: 'x' }], (r) => r.id);
      return <>{typeof b.xuat}{ch.cot.header as ReactNode}</>;
    }
    const h = ve(createElement(Mau));
    expect(soLoc).toBe(1);
    expect(h).toContain('aria-label="Chọn tất cả"');
  });
});
