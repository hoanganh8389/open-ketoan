// [2026-12-14 05:40 PM Võ Hoàng] PHASE-047 S047-14 — P2 lát 1: test đơn vị + a11y tĩnh cho bộ khung chung (`@/components/khung`),
//   v0.9 §16 P2 "component catalog + unit/accessibility tests". Vẽ tĩnh (renderToStaticMarkup, không cần jsdom) như ui-loi.test.tsx (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Column } from '@/components/DataGrid';
import { BangDong, BangNho, BangO, ChipTrangThai, DongNhom, DongO, KhungThongTin, NhomThongTin, NutBieuTuong, NutO, OTimNho, PhanPhieu, ThanhBang, TheDem, TieuDePhan } from './index';

const ve = (n: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{n}</QueryClientProvider>);
const khong = () => undefined;

describe('một cửa @/components/khung', () => {
  it('tái xuất các khung chung (đổi tên / bỏ export thì đỏ)', async () => {
    const k = await import('./index');
    for (const ten of ['BangNho', 'BangO', 'DongO', 'NutO', 'TheDem', 'DongNhom', 'ChipTrangThai', 'HopThoaiChung', 'OTimNho', 'NutBieuTuong', 'NutBang', 'useNutBang', 'BangDong', 'TieuDePhan', 'ThePhan', 'PhanPhieu', 'KhungThongTin', 'NhomThongTin', 'ThanhBang', 'hoiXacNhan', 'hoiNhap', 'thongBao', 'LineGrid', 'ScopeSelector', 'ScopePanel', 'ChonPhamVi', 'confirmDialog', 'alertDialog', 'promptDialog', 'KhungLoiGoc', 'cayPhamVi']) {
      expect(typeof (k as Record<string, unknown>)[ten], ten).toBe('function');
    }
  });
});

describe('BangNho — bảng nhỏ trong phần của phiếu', () => {
  const rows = [{ id: 'a', ten: 'Sữa bột', tien: 120000 }, { id: 'b', ten: 'Sữa tươi', tien: 30000 }];
  type Dong = (typeof rows)[number];
  const cols: Column<Dong>[] = [
    { key: 'ten', header: 'Mặt hàng', render: (r) => r.ten },
    { key: 'tien', header: 'Thành tiền', type: 'money', footer: () => 'TỔNG-CHỨNG-TỪ' },
  ];
  it('vẽ bảng chung (không phải <table> tự dựng ở màn), có tiêu đề cột và dòng dữ liệu', () => {
    const h = ve(<BangNho rows={rows} columns={cols} rowKey={(r) => r.id} />);
    expect(h).toContain('Mặt hàng');
    expect(h).toContain('Sữa bột');
    expect(h).toContain('Sữa tươi');
  });
  it('dòng tổng lấy từ footer của cột (tổng của chứng từ), không cộng lại từ dòng', () => {
    const h = ve(<BangNho rows={rows} columns={cols} rowKey={(r) => r.id} />);
    expect(h).toContain('TỔNG-CHỨNG-TỪ');
  });
});

describe('BangO / DongO / NutO — bảng chia ô nhãn · giá trị', () => {
  it('dòng có nhãn và giá trị', () => {
    const h = ve(<BangO><DongO label="Hạn trả">30 ngày</DongO></BangO>);
    expect(h).toContain('bang-o');
    expect(h).toContain('Hạn trả');
    expect(h).toContain('30 ngày');
  });
  it('nút chỉ có biểu tượng có tên đọc được (aria-label = title), type="button" để không gửi form', () => {
    const h = ve(<NutO loai="them" title="Đặt hạn riêng" onClick={khong} />);
    expect(h).toContain('aria-label="Đặt hạn riêng"');
    expect(h).toContain('type="button"');
  });
  it('`an` (phiếu đang xem) ⇒ không vẽ nút', () => {
    expect(ve(<NutO loai="bo" title="Bỏ" onClick={khong} an />)).toBe('');
  });
});

describe('TheDem — hàng thẻ có số đếm', () => {
  const ds = [{ key: 'ncc1', ma: 'NCC01', ten: 'Vinamilk', so: 1200 }, { key: 'x', ten: 'Chưa rõ NCC', so: 3, canhBao: true }];
  it('danh sách rỗng ⇒ không vẽ', () => {
    expect(ve(<TheDem ds={[]} chon="" onChon={khong} />)).toBe('');
  });
  it('tablist / tab, thẻ đang chọn có aria-selected="true", thẻ khác "false"', () => {
    const h = ve(<TheDem ds={ds} chon="ncc1" onChon={khong} />);
    expect(h).toContain('role="tablist"');
    expect(h.match(/role="tab"/g)?.length).toBe(2);
    expect(h).toMatch(/aria-selected="true"[^>]*>(?:<b>NCC01)/);
    expect(h.match(/aria-selected="false"/g)?.length).toBe(1);
  });
  it('số đếm theo kiểu Việt Nam, thẻ cần chú ý có lớp canh-bao', () => {
    const h = ve(<TheDem ds={ds} chon="ncc1" onChon={khong} />);
    expect(h).toContain('1.200');
    expect(h).toContain('canh-bao');
  });
  it('DongNhom bỏ phần trống', () => {
    const h = ve(<DongNhom ten="Kho A" />);
    expect(h).toContain('Kho A');
    expect(h).not.toContain('dong-nhom-phu');
  });
});

describe('ChipTrangThai — ô lọc trạng thái', () => {
  it('chip hiện giá trị đang chọn kèm số đếm; nút mở có aria-expanded', () => {
    const h = ve(<ChipTrangThai nhan="Tình trạng" chon="lech" onChon={khong} ds={[{ key: '', ten: 'Tất cả', so: 12 }, { key: 'lech', ten: 'Lệch', so: 2 }]} />);
    expect(h).toContain('Tình trạng');
    expect(h).toContain('Lệch (2)');
    expect(h).toContain('aria-expanded="false"');
  });
  it('khoá không có trong danh sách ⇒ về mục đầu; danh sách rỗng ⇒ không vẽ', () => {
    expect(ve(<ChipTrangThai chon={'zz' as string} onChon={khong} ds={[{ key: '', ten: 'Tất cả' }]} />)).toContain('Tất cả');
    expect(ve(<ChipTrangThai chon="" onChon={khong} ds={[]} />)).toBe('');
  });
});

describe('OTimNho / NutBieuTuong — thanh nút của hộp thoại chung', () => {
  it('ô tìm có tên đọc được: lấy từ gợi ý, không có gợi ý thì "Tìm"', () => {
    expect(ve(<OTimNho value="" onChange={khong} goiY="Mã, tên hàng" />)).toMatch(/<input[^>]*aria-label="Mã, tên hàng"/);
    expect(ve(<OTimNho value="" onChange={khong} />)).toMatch(/<input[^>]*aria-label="Tìm"/);
  });
  it('nút biểu tượng có aria-label; bị khoá thì nói vì sao (R-BLOCK-1)', () => {
    const h = ve(<NutBieuTuong ten="Xuất Excel" onClick={khong} disabled><i /></NutBieuTuong>);
    expect(h).toContain('aria-label="Xuất Excel"');
    expect(h).toContain('disabled=""');
    expect(h).toContain('title="Xuất Excel: chưa dùng được lúc này"');
    expect(ve(<NutBieuTuong ten="Xuất Excel" onClick={khong} disabled title="Chưa có dòng"><i /></NutBieuTuong>)).toContain('title="Chưa có dòng"');
  });
  it('nút đang dùng được không gắn title; tên hiện thành chữ cạnh biểu tượng', () => {
    const h = ve(<NutBieuTuong ten="Thiết lập cột" onClick={khong} cot><i /></NutBieuTuong>);
    expect(h).not.toContain('title=');
    expect(h).toContain('<span class="nut-chu">Thiết lập cột</span>');
    expect(h).toContain('data-dgrid-cot=""');
  });
});

describe('DauPhieu — khung phiếu', () => {
  it('tiêu đề phần là nút bàn phím được: role=button, tabIndex=0, aria-expanded theo trạng thái', () => {
    const mo = ve(<TieuDePhan ten="Hàng hoá" so={12} mo onDoi={khong} />);
    expect(mo).toContain('role="button"');
    expect(mo).toContain('tabindex="0"');
    expect(mo).toContain('aria-expanded="true"');
    expect(mo).toContain('(12)');
    expect(ve(<TieuDePhan ten="Hàng hoá" mo={false} onDoi={khong} />)).toContain('aria-expanded="false"');
  });
  it('phần đóng sẵn không dựng nội dung', () => {
    const h = ve(<PhanPhieu ten="Tệp đính kèm" moSan={false}><span>NOI-DUNG</span></PhanPhieu>);
    expect(h).not.toContain('NOI-DUNG');
    expect(ve(<PhanPhieu ten="Tệp đính kèm"><span>NOI-DUNG</span></PhanPhieu>)).toContain('NOI-DUNG');
  });
  it('khung thông tin khoá cả nhóm ô khi phiếu đang xem; nhóm có tên trợ năng', () => {
    const h = ve(<KhungThongTin tomTat={[['Số', 'PM001']]} khoa><NhomThongTin ten="Chứng từ"><input /></NhomThongTin></KhungThongTin>);
    expect(h).toMatch(/<fieldset[^>]*disabled=""/);
    expect(h).toContain('role="group"');
    expect(h).toContain('aria-label="Chứng từ"');
  });
  it('thanh bảng: phần phải bấm được cả khi đang xem (data-view-ok)', () => {
    expect(ve(<ThanhBang trai="+ Thêm" phai="Excel" />)).toMatch(/thanh-bang-phai" data-view-ok/);
  });
});

// [2026-12-14 11:58 PM Võ Hoàng] PHASE-047 S047-30 — test cho phần nối thành phần lõi 0.8.2 qua cửa khung (đóng góp)
describe('S047-30 — thành phần lõi qua cửa khung', () => {
  it('cayPhamVi: cha là cấp trên gần nhất có trong danh sách chi nhánh, đơn vị trung gian bỏ qua, vòng lặp không treo', async () => {
    const { cayPhamVi } = await import('./index');
    const cn = [{ code: 'CTY', name: 'Công ty', isActive: true }, { code: 'CH1', name: 'Cửa hàng 1', isActive: true }, { code: 'CH2', name: 'Cửa hàng 2', isActive: false }, { code: 'X', name: 'Vòng', isActive: true }];
    const dv = [{ code: 'CTY', parentCode: null }, { code: 'VUNG', parentCode: 'CTY' }, { code: 'CH1', parentCode: 'VUNG' }, { code: 'CH2', parentCode: 'CH1' }, { code: 'X', parentCode: 'Y' }, { code: 'Y', parentCode: 'X' }];
    const cay = Object.fromEntries(cayPhamVi(cn, dv).map((n) => [n.id, n]));
    expect(cay.CTY!.parentId).toBeNull();
    expect(cay.CH1!.parentId).toBe('CTY');
    expect(cay.CH2!.parentId).toBe('CH1');
    expect(cay.CH2!.active).toBe(false);
    expect(cay.X!.parentId).toBeNull();
    expect(cay.CH1!.kind).toBe('branch');
  });
  it('giá trị bộ lọc: mã cách nhau dấu phẩy ⇄ ScopeValue, rỗng = mọi chi nhánh', async () => {
    const { phamViTuMa, maTuPhamVi } = await import('./index');
    expect(phamViTuMa('')).toEqual({ branchIds: [], warehouseIds: [], includeInactive: false });
    expect(phamViTuMa('A, B,')).toMatchObject({ branchIds: ['A', 'B'] });
    expect(maTuPhamVi(phamViTuMa('A,B'))).toBe('A,B');
  });
  it('hoiXacNhan / thongBao mở hộp thoại lõi với đúng tiêu đề, nhãn nút, mức nguy hiểm; kết quả trả về như cũ', async () => {
    const { hoiXacNhan, thongBao } = await import('./index');
    const { openDialogs, settleDialog } = await import('@bizcity/web-shell/dialog-host');
    const hoi = hoiXacNhan({ tieuDe: 'Xoá phiếu?', noiDung: 'Không lấy lại được', dongY: 'Xoá', nguyHiem: true });
    const d = openDialogs().at(-1)!;
    expect(d).toMatchObject({ kind: 'confirm', title: 'Xoá phiếu?', body: 'Không lấy lại được', confirmLabel: 'Xoá', cancelLabel: 'Huỷ', danger: true });
    settleDialog(d.id, true);
    await expect(hoi).resolves.toBe(true);
    const tb = thongBao({ tieuDe: 'Đã ghi', noiDung: 'Xong' });
    const a = openDialogs().at(-1)!;
    expect(a).toMatchObject({ kind: 'alert', title: 'Đã ghi', closeLabel: 'Đóng' });
    settleDialog(a.id, undefined);
    await expect(tb).resolves.toBeUndefined();
    expect(openDialogs()).toHaveLength(0);
  });
  it('LineGrid vẽ dòng, nhãn ô cho trình đọc màn hình, ô chỉ đọc không có ô nhập', async () => {
    const { LineGrid } = await import('./index');
    type L = { code: string; ten: string; dung: boolean };
    const h = ve(<LineGrid<L> name="types" lines={[{ code: 'K1', ten: 'Kho hàng bán', dung: true }]} rowKey={(l) => l.code} onChange={khong} canRemove={false}
      columns={[{ key: 'dung', header: 'Dùng được', type: 'check' }, { key: 'ten', header: 'Loại kho' }]} />);
    expect(h).toContain('Kho hàng bán');
    expect(h).toContain('data-field="types[0].dung"');
    expect(h).toMatch(/aria-label="Dùng được[^"]*"/);
    expect(h).not.toContain('data-field="types[0].ten" value');
  });
});

// [2026-12-15 12:40 AM Võ Hoàng] PHASE-047 S047-31 — vùng giao diện chuẩn bọc ở route (đóng góp)
describe('S047-31 — VungChuan', () => {
  it('bọc màn con trong vùng .uxc, không sinh hộp bố cục', async () => {
    const { VungChuan } = await import('./index');
    const { MemoryRouter, Route, Routes } = await import('react-router-dom');
    const h = ve(<MemoryRouter initialEntries={['/mua-hang/x']}><Routes><Route element={<VungChuan />}><Route path="/mua-hang/x" element={<b>MÀN-CON</b>} /></Route></Routes></MemoryRouter>);
    expect(h).toContain('class="uxc vung-chuan"');
    expect(h).toContain('display:contents');
    expect(h).toContain('MÀN-CON');
  }, 30_000);
  // [2026-12-22 11:46 AM Võ Hoàng] S047-46 — nạp cây route Mua hàng chậm khi chạy cả bộ: giờ chờ 30 s như ca S047-34 bên dưới (đỏ sẵn trên dev vì quá 5 s khi chạy lẻ) (đóng góp)
  it('mọi route Mua hàng nằm dưới VungChuan', async () => {
    const { VungChuan } = await import('./index');
    const { muaHangRoutes } = await import('@/phan-he/mua-hang/routes');
    expect(muaHangRoutes.props.element.type).toBe(VungChuan);
    expect(muaHangRoutes.props.path).toBeUndefined();
  }, 30_000);
  // [2026-12-15 04:35 AM Võ Hoàng] PHASE-047 S047-34 — Bán hàng, Kho, Danh mục, module cùng vùng .uxc; màn kế toán chưa đổi (đóng góp)
  it('S047-34: Bán hàng, Kho, Danh mục, module nằm dưới VungChuan; Kế toán chưa', async () => {
    const { VungChuan } = await import('./index');
    const { createRoutesFromChildren, matchRoutes } = await import('react-router-dom');
    const { pageRoutes } = await import('@/pages');
    const routes = createRoutesFromChildren(pageRoutes);
    const trongVung = (duong: string) => (matchRoutes(routes, duong) ?? []).some((m) => (m.route.element as { type?: unknown } | undefined)?.type === VungChuan);
    for (const d of ['/ban-hang/phieu-ban', '/kho/phieu-nhap', '/danh-muc/mat-hang', '/danh-muc/loai-thue', '/mua-hang/bang-gia-mua']) expect(trongVung(d), d).toBe(true);
    expect(trongVung('/nghiep-vu/phieu-thu')).toBe(false);
    // Route module (/app/<key>/…) dựng từ import.meta.glob — trong vitest danh sách rỗng, nên kiểm theo cấu trúc: sdkRoutes là con của một VungChuan.
    const { sdkRoutes } = await import('@/phan-he/sdk-routes');
    const con = (pageRoutes.props as { children: unknown[] }).children.flat() as { props?: { element?: { type?: unknown }; children?: unknown } }[];
    expect(con.some((r) => r?.props?.element?.type === VungChuan && ([] as unknown[]).concat(r.props.children).includes(sdkRoutes))).toBe(true);
  }, 30_000);
});

// [2026-12-15 07:15 AM Võ Hoàng] PHASE-047 — S047-36: khung phiếu bán (và DocSheet của module) toàn màn như phiếu mua (đóng góp)
describe('S047-36 — KhungPhieu toàn màn như phiếu mua', () => {
  it('lớp mh-sheet toan-trang và hộp mang vùng chữ chuẩn .uxc', async () => {
    const { MemoryRouter } = await import('react-router-dom');
    const { KhungPhieu } = await import('@/components/phieu-hang/KhungPhieu');
    const h = ve(<MemoryRouter><KhungPhieu title="Phiếu bán PB-THU" onClose={khong} footer={<button type="button">Ghi</button>}><b>THÂN-PHIẾU</b></KhungPhieu></MemoryRouter>);
    expect(h).toMatch(/class="mh-sheet kp-sheet toan-trang"/);
    expect(h).toMatch(/class="mh-sheet-box uxc"/);
    expect(h).toContain('THÂN-PHIẾU');
  });
});

// [2026-12-15 07:50 AM Võ Hoàng] PHASE-047 — S047-37: BIZCITY-EXTENSION §3g — thanh "Đã chọn N" và rào khuôn cũ ở Bán, Kho, Danh mục (đóng góp)
describe('S047-37 — một khuôn MH11 (§3g)', () => {
  // [2026-12-30 09:39 AM Nguyễn Văn Thủy] VFER-D1 — tích dòng giữ nguyên thanh, nhóm Đã chọn chen bên trái (đóng góp)
  it('ThanhDanhSach có dòng tích thì thêm nhóm "Đã chọn N · Bỏ chọn · việc", thanh giữ nguyên', async () => {
    const { MemoryRouter } = await import('react-router-dom');
    const { ThanhDanhSach } = await import('./ThanhDanhSach');
    const h = ve(<MemoryRouter><ThanhDanhSach lamMoi={khong} them={{ luaChon: [] }} chon={{ so: 3, boChon: khong, thaoTac: <button type="button">VIỆC-DÒNG</button> }} /></MemoryRouter>);
    expect(h).toContain('uxc-chon-bar');
    expect(h).toContain('Đã chọn (3)');
    expect(h).toContain('VIỆC-DÒNG');
    expect(h).toContain('Làm mới');
    const h0 = ve(<MemoryRouter><ThanhDanhSach lamMoi={khong} chon={{ so: 0, boChon: khong, thaoTac: <button type="button">VIỆC-DÒNG</button> }} /></MemoryRouter>);
    expect(h0).not.toContain('VIỆC-DÒNG');
  });

  // [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: quét thêm phân hệ Mua hàng (phan-he/mua-hang) (đóng góp)
  // [2026-12-15 11:01 AM Võ Hoàng] PHASE-047 — S047-40: quét toàn bộ apps/web/src và mọi modules/*/web — đồng bộ 100%, không vùng ngoại lệ (đóng góp)
  it('không còn khuôn cũ (CatalogToolbar, nutRieng, nutChinh) ở bất kỳ màn nào', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const goc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
    const thuMuc = ['apps/web/src', ...fs.readdirSync(path.join(goc, 'modules')).map((m) => `modules/${m}/web`)];
    const tep: string[] = [];
    const duyet = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) duyet(p); else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) tep.push(p); } };
    for (const d of thuMuc) { const p = path.join(goc, d); if (fs.existsSync(p)) duyet(p); }
    expect(tep.length).toBeGreaterThan(200);
    // [2026-12-15 11:45 AM Võ Hoàng] PHASE-047 — S047-42: thêm thanh tự dựng `vf-toolbar` / `catalog-toolbar`; miễn: thanh trong form phiếu (không phải danh sách) và modules/nhan-su (dòng PHASE-044 đang làm, tự theo §3g) (đóng góp)
    const mien = /(VoucherModal|ManualVoucherForm)\.tsx$|[\\/]modules[\\/]nhan-su[\\/]/;
    const sai = tep.flatMap((p) => { const s = fs.readFileSync(p, 'utf8'); return [/<CatalogToolbar\b/, /\bnutRieng=/, /\bnutChinh=/, ...(mien.test(p) ? [] : [/className="(vf-toolbar|catalog-toolbar)/])].filter((re) => re.test(s)).map((re) => `${path.relative(goc, p)} ${re.source}`); });
    expect(sai).toEqual([]);
  });
});

// [2026-12-20 10:49 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt D: BangDong — dòng phụ dưới dòng dữ liệu và data-dong theo vị trí dòng (đóng góp)
describe('BangDong — dòng phụ, data-dong', () => {
  type D = { ma: string; phu?: string };
  const rows: D[] = [{ ma: 'A', phu: 'Thuế 10%' }, { ma: 'B' }];
  const cot = [{ key: 'ma', ten: 'Mã', o: (d: D) => d.ma }, { key: 'x', ten: 'X', o: () => 'x' }];
  it('dòng phụ vẽ ngay dưới dòng của nó, một ô trải hết bảng; null thì không vẽ', () => {
    const h = ve(<BangDong rows={rows} cot={cot} rowKey={(d) => d.ma} dongPhu={(d) => (d.phu ? <span>{d.phu}</span> : null)} />);
    expect(h.match(/class="dong-phu"/g)?.length).toBe(1);
    expect(h).toMatch(/data-dong="0"[^]*?>A<[^]*?class="dong-phu"><td colSpan="2"[^>]*><span>Thuế 10%<\/span>[^]*?data-dong="1"/);
  });
  it('không khai dongPhu: không có dòng phụ, data-dong vẫn đúng vị trí', () => {
    const h = ve(<BangDong rows={rows} cot={cot} rowKey={(d) => d.ma} />);
    expect(h).not.toContain('dong-phu');
    expect(h).toContain('data-dong="1"');
  });
});
