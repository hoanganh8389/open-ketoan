// [2026-12-22 11:43 AM Võ Hoàng] S047-46 — thanh danh sách qua bộ thao tác của lõi (resolveActions + useActionRunner): DOM giữ như MH11, thaoTac theo quyền, Thêm ▾ theo quyền, chữ qua t(), ba hook của ui-kit là của khung (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
import { ChucNangDong, NutThemChungTu } from './NutMenu';
import { useChonDong } from './ChonDong';
import { ChipTrangThai } from './ChipTrangThai';

// Ghi lại lời gọi vào lõi (useSelection, statusText) để chắc khung dùng bản của lõi, không tự viết lại.
const loiGoi: unknown[] = [];
vi.mock('@bizcity/web-shell/list-actions', async (goc) => {
  const m = await goc<typeof import('@bizcity/web-shell/list-actions')>();
  return {
    ...m,
    useSelection: ((rows, key, o) => { loiGoi.push([rows.length, o?.resetOn]); return m.useSelection(rows, key, o); }) as typeof m.useSelection,
    statusText: ((i, f) => { loiGoi.push(['statusText', i.label, i.count]); return m.statusText(i, f); }) as typeof m.statusText,
  };
});

const ve = (n: ReactNode, bo = BO_CHU_APP) => renderToStaticMarkup(<I18nProvider initial={bo}><QueryClientProvider client={new QueryClient()}><MemoryRouter>{n}</MemoryRouter></QueryClientProvider></I18nProvider>).replace(/<!-- -->/g, '');
const khong = () => undefined;
const can = (q: string) => q !== 'pos:doi-chieu';

describe('S047-46 — nút tiện ích qua ActionDef của lõi, DOM như MH11', () => {
  it('Làm mới · Nhập Excel · In · Hướng dẫn vẫn là nút biểu tượng cũ, đúng thứ tự, đúng lớp', () => {
    const h = ve(<ThanhDanhSach lamMoi={khong} nhapExcel={khong} huongDan="mua-hang" />);
    expect(h).toContain('<button type="button" class="btn btn-sm btn-icon nut-co-chu btn-nap" aria-label="Làm mới">');
    expect(h).toContain('<button type="button" class="btn btn-sm btn-icon nut-co-chu nut-co-mui" data-view-ok="true" aria-expanded="false" aria-label="Nhập">');
    const vt = ['Làm mới', 'Nhập', 'In', 'Hướng dẫn'].map((ten) => h.indexOf(`aria-label="${ten}"`));
    expect(vt.every((v) => v > 0)).toBe(true);
    expect([...vt].sort((a, b) => a - b)).toEqual(vt);
  });
  it('tiếng Anh: chữ của thanh đổi theo ngôn ngữ (không còn viết cứng)', () => {
    const h = ve(<ThanhDanhSach lamMoi={khong} huongDan="mua-hang" them={{ chinh: { key: 'po', label: 'Purchase', onClick: khong }, luaChon: [{ key: 'x', label: 'X', onClick: khong }] }} />, boChu('en'));
    for (const ten of ['aria-label="Refresh"', 'aria-label="Print"', 'aria-label="Guide"', '> Add</button>', 'title="Create purchase"', 'aria-label="Choose another kind of document"']) expect(h, ten).toContain(ten);
  });
  it('không khai thì không có nút; inDs={false} bỏ nút In', () => {
    const h = ve(<ThanhDanhSach inDs={false} />);
    for (const ten of ['Làm mới', 'Nhập', 'In', 'Hướng dẫn']) expect(h, ten).not.toContain(`aria-label="${ten}"`);
  });
});

describe('S047-46 — thaoTac: việc của màn đứng chỗ nutRieng cũ, theo quyền', () => {
  const doiChieu = { id: 'dc', label: 'Đối chiếu', title: 'So với mã bot', run: khong };
  it('nút chữ cùng nhìn với nút riêng cũ, sau Thêm, trước Làm mới', () => {
    const h = ve(<ThanhDanhSach lamMoi={khong} them={{ luaChon: [] }} thaoTac={[doiChieu]} />);
    expect(h).toContain('<button type="button" class="btn btn-sm" title="So với mã bot">Đối chiếu</button>');
    expect(h.indexOf('ct-them')).toBeLessThan(h.indexOf('Đối chiếu'));
    expect(h.indexOf('Đối chiếu')).toBeLessThan(h.indexOf('aria-label="Làm mới"'));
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
    expect(h).toContain('aria-label="Đối chiếu"><svg class="ic"></svg><span class="nut-chu">Đối chiếu</span></button>');
  });
});

describe('S047-46 — Thêm ▾ theo quyền, chữ qua t()', () => {
  const po = { key: 'po', label: 'Phiếu mua', onClick: khong };
  const tra = { key: 'tra', label: 'Phiếu trả', onClick: khong, quyen: 'mh:tra-lap' };
  const coQuyen = (q: string) => q !== 'mh:tra-lap';
  // [2026-12-29 07:52 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — thiếu quyền: lựa chọn vẫn hiện, khoá kèm lý do (không ẩn) (đóng góp)
  it('lựa chọn không có quyền vẫn hiện, khoá kèm lý do', () => {
    const h = ve(<NutThemChungTu chinh={po} luaChon={[po, tra]} can={coQuyen} />);
    expect(h).toContain('title="Lập phiếu mua"');
    expect(h).toContain('aria-label="Chọn loại chứng từ khác"');
    expect(ve(<NutThemChungTu chinh={po} luaChon={[tra]} can={coQuyen} moSan />)).toMatch(/data-act="them:tra"[^>]*disabled/);
  });
  it('loại chính không có quyền: nút Thêm vẫn hiện, khoá kèm lý do; không có loại nào thì không vẽ', () => {
    expect(ve(<NutThemChungTu chinh={tra} luaChon={[po]} can={coQuyen} lyDo={() => 'Thiếu quyền lập phiếu trả'} />)).toContain('title="Thiếu quyền lập phiếu trả"');
    expect(ve(<NutThemChungTu chinh={tra} luaChon={[tra]} can={coQuyen} />)).toContain('disabled');
    // Đợt 2 (CreateMenu của lõi): không có loại nào thì không vẽ nút rỗng.
    expect(ve(<NutThemChungTu luaChon={[]} />)).toBe('');
  });
  it('thanh truyền can xuống Thêm ▾ (thiếu quyền: khoá, không ẩn)', () => {
    expect(ve(<ThanhDanhSach inDs={false} can={coQuyen} them={{ chinh: tra, luaChon: [tra] }} />)).toMatch(/ct-them-chinh[^>]*disabled/);
  });
  it('chữ mới của thanh có đủ vi và en, cùng tham số', () => {
    for (const k of ['toolbar.create_kind', 'toolbar.choose_kind', 'toolbar.choose_other_kind', 'toolbar.more_actions'] as const) {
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

// [2026-12-23 10:05 AM Võ Hoàng] S047-46 — Đợt 2 / 3: Thêm ▾ = CreateMenu, menu dòng = RowActionMenu, thanh "Đã chọn" = BulkActionBar, chọn dòng = useSelection, chip = mô hình StatusChip của lõi 0.9.11; nhìn giữ MH11 (đóng góp)
describe('S047-46 Đợt 2 — Thêm ▾ là CreateMenu của lõi, giữ lớp MH11', () => {
  const po = { key: 'po', label: 'Phiếu mua', onClick: khong };
  const tra = { key: 'tra', label: 'Phiếu trả', onClick: khong };
  it('S047-46 khung CreateMenu mang lớp ct-them, phần chữ ct-them-chinh, mũi tên ct-them-mui', () => {
    const h = ve(<NutThemChungTu chinh={po} luaChon={[po, tra]} />);
    expect(h).toContain('class="bz-create ct-them"');
    expect(h).toMatch(/<button type="button" class="btn btn-sm ct-them-chinh" data-act="them:po" title="Lập phiếu mua"><svg[^>]*>.*?<\/svg> Thêm<\/button>/);
    expect(h).toContain('class="btn btn-sm ct-them-mui" aria-haspopup="menu" aria-expanded="false" aria-label="Chọn loại chứng từ khác"');
  });
  it('S047-46 danh sách loại mở: lớp pbtn-menu ct-them-menu, mục là menuitem của lõi', () => {
    const h = ve(<NutThemChungTu chinh={po} luaChon={[po, tra]} moSan />);
    expect(h).toContain('class="bz-create-pop pbtn-menu ct-them-menu" role="menu"');
    expect(h).toContain('role="menuitem" data-act="them:tra"');
    expect(h).toContain('>Phiếu trả</button>');
  });
  it('S047-46 không có loại chính: phần chữ mở danh sách (aria-haspopup); không có gì thì không vẽ', () => {
    const h = ve(<NutThemChungTu luaChon={[po]} />);
    expect(h).toContain('class="btn btn-sm ct-them-chinh" aria-haspopup="menu" aria-expanded="false" title="Chọn loại chứng từ cần lập"');
    expect(ve(<NutThemChungTu luaChon={[]} />)).toBe('');
  });
});

describe('S047-46 Đợt 2 — menu dòng (ChucNangDong) là RowActionMenu của lõi', () => {
  it('S047-46 nút chính ct-xem, mũi tên ct-xem-mui mở menu ct-dong-menu chứa việc phụ', () => {
    const h = ve(<ChucNangDong chinh="Xem" onChinh={khong} phu={<button type="button" className="ct-dong-muc">In phiếu</button>} moSan />);
    expect(h).toContain('class="bz-rowmenu ct-chuc-nang"');
    expect(h).toContain('<button type="button" class="ct-xem" data-act="chinh">Xem</button>');
    expect(h).toMatch(/class="ct-xem-mui" aria-haspopup="menu" aria-expanded="true" aria-label="Thao tác khác"/);
    expect(h).toContain('class="bz-rowmenu-pop ct-dong-menu" role="menu"');
    expect(h).toContain('In phiếu');
  });
  it('S047-46 không có việc phụ: chỉ nút chính; chinhMoMenu: nút chính mở menu', () => {
    const h = ve(<ChucNangDong chinh="Sửa" onChinh={khong} />);
    expect(h).toContain('>Sửa</button>');
    expect(h).not.toContain('ct-xem-mui');
    expect(ve(<ChucNangDong chinh="Lập phiếu nhập" chinhMoMenu phu={<button type="button">CN1</button>} />)).toContain('class="ct-xem" data-act="chinh" aria-expanded="false"');
  });
});

describe('S047-46 Đợt 2 — thanh "Đã chọn" là BulkActionBar của lõi', () => {
  it('S047-46 Đã chọn N · Bỏ chọn (lk) · việc trên dòng, cùng lớp ct-toolbar uxc-chon-bar', () => {
    const h = ve(<ThanhDanhSach lamMoi={khong} chon={{ so: 2, boChon: khong, thaoTac: <button type="button">VIỆC-DÒNG</button> }} />);
    expect(h).toContain('class="bz-bulkbar uxc-chon-bar ct-chon-nhom"'); // [2026-12-30 09:39 AM Nguyễn Văn Thủy] VFER-D1 — nhóm trong thanh, không thay thanh (đóng góp)
    expect(h).toMatch(/<div class="bz-bulkbar-row" role="toolbar"[^>]*><b>Đã chọn \(2\)<\/b><button type="button" class="lk">Bỏ chọn<\/button><button type="button">VIỆC-DÒNG<\/button><\/div>/);
    expect(h).toContain('aria-label="Làm mới"');
  });
  it('S047-46 hàng của BulkActionBar không đổi bố cục: display contents trong khung.css', () => {
    const css = readFileSync(fileURLToPath(new URL('./khung.css', import.meta.url)), 'utf8');
    expect(css).toMatch(/\.uxc-chon-bar > \.bz-bulkbar-row \{ display: contents; \}/);
  });
});

describe('S047-46 Đợt 2 — chọn dòng (useChonDong) chạy bằng useSelection của lõi (G4)', () => {
  it('S047-46 useChonDong gọi useSelection với đúng dòng, khoá và resetOn; cột ô tích theo lựa chọn của lõi', () => {
    loiGoi.length = 0;
    function Mau() { const ch = useChonDong([{ id: 'a' }, { id: 'b' }], (r) => r.id, { resetOn: ['loc-1'] }); return <>{ch.so}{ch.cot.header as ReactNode}</>; }
    const h = ve(createElement(Mau));
    expect(loiGoi).toEqual([[2, ['loc-1']]]);
    expect(h).toContain('aria-label="Chọn tất cả"');
  });
});

describe('S047-46 Đợt 2 — chip trạng thái theo mô hình StatusChip của lõi', () => {
  it('S047-46 ChipTrangThai lấy mục đang chọn và chữ "tên (số)" từ currentStatus / statusText của lõi', () => {
    loiGoi.length = 0;
    const h = ve(<ChipTrangThai nhan="Tình trạng" chon="lech" onChon={khong} ds={[{ key: '', ten: 'Tất cả', so: 1200 }, { key: 'lech', ten: 'Lệch', so: 2, canhBao: true }]} />);
    expect(h).toContain('Lệch (2)');
    expect(loiGoi).toContainEqual(['statusText', 'Lệch', 2]);
  });
});
