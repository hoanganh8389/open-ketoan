// [2026-11-03 04:30 PM Nguyễn Văn Thủy] NHOM — màn Nhóm hàng (DM11) làm lại gọn: cây trái, form trên, lưới nhóm con dưới; bỏ các thẻ ngành / nhãn / loại (đóng góp)
// [2026-11-12 Nguyễn Văn Thủy] DM11 thiết kế lại cho dễ hiểu: bên phải là thẻ của nhóm đang chọn (đường dẫn, mã, tên, ai tạo / sửa)
//   với nút ngay tại chỗ (Sửa, + Thêm nhóm con); thêm / sửa mở hộp thoại, mã điền sẵn gợi ý; lưới có lọc theo cấp; không xoá (0116) (đóng góp)
/**
 * NHÓM HÀNG (DM11) — ba cột Ngành (cấp 1) → Nhãn (cấp 2) → Nhóm (cấp 3) (cấp 4, 5 chia nhỏ, không ghép mã hàng) + bảng mặt hàng của nhánh đang chọn.
 *   Mỗi cột: mã ngắn (chưa mã / trùng mã), tên, số mặt hàng cả nhánh; bấm để đi xuống, bấm đúp để sửa. API mặt hàng: GET /api/v1/products?group=.
 *   Mã nhóm hàng ghép vào mã hàng: cấp 1 = 2 chữ số (không bắt đầu bằng 0), cấp 2 = 3 ký tự, cấp 3 = 1 ký tự.
 *   Không có xoá: bỏ tích Đang dùng để ngừng. Mã nội bộ của nhóm tự cấp, không hiện.
 */
import { useMemo, useRef, useState } from 'react';
import { luuExcel } from '@/lib/excelChuan';
import { ProductEditor } from './ProductsPage';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, History, Pencil, Plus, Search } from 'lucide-react';
import { api, errorText } from '@/lib/api';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thanh nút chung danh mục CatalogToolbar (đóng góp)
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach thay CatalogToolbar; lọc trạng thái mặt hàng + Thùng rác nhóm vào Bộ lọc (đóng góp)
import { ThanhDanhSach, useBoLoc, useNutBang } from '@/components/khung';
import { OXemThungRac, useThungRacDanhSach } from './thungRacDanhSach';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { useMaLoi } from '@/components/QuyTacDanhMuc';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, Pager } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { plain } from '@/components/pickers';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { nhapLoai } from '@/lib/nhapExcel';
import { CayNhomHang, indexNhom, useCapNhom, useNhomHang, type NhomHang, type NhomIndex } from '@/components/CayNhomHang';
import { NutTrienKhai } from './TrienKhaiDanhMuc';
import './lich-su.css';
import './nhom-hang.css';
import { num } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';

// [2026-11-12 Nguyễn Văn Thủy] ba ô như danh mục cũ: Mã nhóm hàng (tên ngắn trên cây), Mã ngắn (ghép mã hàng), Tên nhóm hàng (đầy đủ) (đóng góp)
// [2026-12-23 11:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — quy tắc mã hoá từng cấp theo cài đặt cấp nhóm của đơn vị (useCapNhom) (đóng góp)
const quyTac = (lv: number, len: number) => (lv === 1 ? `${len} chữ số, không bắt đầu bằng 0` : `${len} ký tự (chữ hoặc số)`);
/** Một trang bảng mặt hàng (nhánh lớn chia trang). */
const TRANG_MH = 500;
interface MatHang { sku: string; name: string; unit: string; groupCode: string | null; isActive: boolean; isDraft?: boolean }
const luc = (d?: string | null) => (d ? new Date(d).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/** Mã gợi ý cho nhóm mới dưới parent: số kế tiếp trong các nhóm cùng cha, đủ độ dài của cấp (cấp 1 từ 10). */
function goiYMa(ix: NhomIndex, parent: string | null, lens: number[]): string {
  const lv = ix.level(parent) + 1;
  const n = lens[lv - 1];
  if (!n) return '';
  const used = (parent ? ix.kids.get(parent) ?? [] : ix.roots).map((c) => c.skuCode ?? '');
  const nums = used.filter((x) => x.length === n && /^\d+$/.test(x)).map(Number);
  for (let v = Math.max(lv === 1 ? 10 ** (n - 1) - 1 : 0, ...nums) + 1; String(v).length <= n; v++) { const s = String(v).padStart(n, '0'); if (!used.includes(s)) return s; }
  for (let v = lv === 1 ? 10 ** (n - 1) : 0; String(v).length <= n; v++) { const s = String(v).padStart(n, '0'); if (!used.includes(s)) return s; }
  return '';
}

// [2026-11-16 kiennt] DM11 thiết kế lại kiểu cây – chi tiết (như MISA / Odoo): trái là cây nhóm, phải là nhóm đang chọn —
//   đường dẫn bấm được, thẻ số liệu, cấu trúc mã hàng (đoạn nào do cấp nào quyết), bảng nhóm con bấm để đi xuống (đóng góp)
export function NhomHangPage() {
  // [2026-12-15 10:21 AM Võ Hoàng] PHASE-047 — S047-38: nút "Mã lỗi" rời dòng tiêu đề (bị ẩn theo §3g) thành mục "Mã lỗi…" của Thêm ▾ (useMaLoi); người chỉ xem vẫn mở được (đóng góp)
  const maLoi = useMaLoi({ entity: 'group', logEntity: 'item-classes', ten: 'nhóm hàng / phân loại' });
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const q = useNhomHang();
  const ix = useMemo(() => indexNhom(q.data), [q.data]);
  const [sel, setSel] = useState<string | null>(null); // null = gốc (mọi ngành hàng)
  const [form, setForm] = useState<null | { mode: 'add'; parent: string | null; copy?: string } | { mode: 'edit'; code: string }>(null);
  const [themMH, setThemMH] = useState<{ group: string | null } | null>(null); // đang thêm mặt hàng vào nhánh này

  // Số mặt hàng cộng dồn cả nhánh con.
  const tongMH = useMemo(() => {
    const m = new Map<string, number>();
    const of = (code: string): number => { if (m.has(code)) return m.get(code)!; m.set(code, 0); const n = (ix.byCode.get(code)?.products ?? 0) + (ix.kids.get(code) ?? []).reduce((t, k) => t + of(k.code), 0); m.set(code, n); return n; };
    for (const c of q.data ?? []) of(c.code);
    return m;
  }, [q.data, ix]);

  // [2026-11-20 kiennt] NT-DM-015 — tệp Xuất chia 6 cột Mã / Tên ngành, nhãn, nhóm (mã = mã hoá); mỗi dòng một nhóm theo thứ tự cây,
  //   dòng ngành điền 2 cột, nhãn 4 cột, nhóm 6 cột; nhóm sâu hơn cấp 3: Tên nhóm ghi đường dẫn từ cấp 3 (đóng góp)
  const xuat = () => {
    const thuTu: NhomHang[] = [];
    const di = (ds: NhomHang[] | undefined) => { for (const c of ds ?? []) { if (thuTu.includes(c)) continue; thuTu.push(c); di(ix.kids.get(c.code)); } };
    di(ix.roots);
    for (const c of q.data ?? []) if (!thuTu.includes(c)) thuTu.push(c);
    const sauCot = (c: NhomHang) => {
      const chuoi: NhomHang[] = [];
      const da = new Set<string>();
      for (let x: string | null = c.code; x && !da.has(x); x = ix.parentOf(x)) { da.add(x); const n = ix.byCode.get(x); if (n) chuoi.unshift(n); }
      const [ng, nh, ...nm] = chuoi;
      const cuoi = nm[nm.length - 1];
      return [ng?.skuCode ?? '', ng?.name ?? '', nh?.skuCode ?? '', nh?.name ?? '', cuoi?.skuCode ?? '', nm.map((x) => x.name).join(' / ')];
    };
    void luuExcel('nhom-hang.xlsx', [{ name: 'Nhóm hàng', plainBody: true, rows: [
      ['Mã ngành', 'Tên ngành', 'Mã nhãn', 'Tên nhãn', 'Mã nhóm', 'Tên nhóm', 'Mô tả', 'Cấp', 'Số mặt hàng', 'Đang dùng', 'Ghi chú', 'Người tạo', 'Lúc tạo', 'Người sửa', 'Lúc sửa'],
      ...thuTu.map((c) => [...sauCot(c), c.fullName ?? '', ix.level(c.code), tongMH.get(c.code) ?? 0, c.isActive ? 'Có' : 'Không', c.note ?? '', c.createdBy ?? '', luc(c.createdAt), c.updatedBy ?? '', c.updatedBy ? luc(c.updatedAt) : '']),
    ] }]);
  };

  // [2026-11-17 04:26 PM kiennt] DM11 thiết kế lại theo bản vẽ "Danh mục mặt hàng (Ngành → Nhãn → Nhóm)": ba cột chọn nối tiếp (mã ngắn, cảnh báo
  //   chưa mã / trùng mã, số mặt hàng cả nhánh), ô tìm chung, bảng mặt hàng của nhánh đang chọn lọc theo trạng thái (đóng góp)
  const chain: NhomHang[] = [];
  for (let c = sel; c; c = ix.parentOf(c)) { const n = ix.byCode.get(c); if (n) chain.unshift(n); }

  // Mặt hàng của nhánh đang chọn (API lấy cả nhóm con).
  const [trangThai, setTrangThai] = useState<'all' | 'active' | 'inactive' | 'draft'>('all');
  const [trang, setTrang] = useState(1);
  const params = { page: trang, pageSize: TRANG_MH, group: sel ?? undefined, status: trangThai, anTaiSan: '1' };
  const mh = useQuery({ queryKey: ['products', params], queryFn: () => api.getPage<MatHang[]>('/api/v1/products', params), placeholderData: keepPreviousData });
  const tongDong = Number(mh.data?.meta?.total ?? 0);
  const [moMH, setMoMH] = useState<string | null>(null);
  const cotMH: Column<MatHang>[] = [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 130 },
    { key: 'name', header: 'Tên hàng', width: 340 },
    { key: 'group', header: 'Nhóm', width: 240, value: (p) => (p.groupCode ? ix.byCode.get(p.groupCode)?.name ?? p.groupCode : '') },
    { key: 'unit', header: 'ĐVT', width: 80 },
    { key: 'status', header: 'Trạng thái', width: 110, value: (p) => (p.isDraft ? 'Nháp' : p.isActive ? 'Đang dùng' : 'Ngừng dùng'),
      render: (p) => (p.isDraft ? <span className="badge badge-warn">Nháp</span> : p.isActive ? <span className="badge badge-ok">Đang dùng</span> : <span className="badge badge-gray">Ngừng dùng</span>) },
  ];
  const chonNhom = (code: string | null) => { setSel(code); setTrang(1); };
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Xuất Excel của thanh = tệp nhóm hàng (khứ hồi với Nhập Excel) như nút Xuất cũ; bảng mặt hàng xuất ở mũi tên Thêm;
  //   Nhân bản / Xoá nhóm đang chọn (chọn ở ba cột, không phải dòng bảng) ở mũi tên Thêm; Thùng rác nhóm = Bộ lọc "Đã xoá" (đóng góp)
  const nb = useNutBang();
  const xuatMH = useRef<(() => void) | null>(null);
  nb.xuat.current = xuat;
  const [nhapExcel, setNhapExcel] = useState(false);
  const tr = useThungRacDanhSach('item-classes.group', 'Nhóm hàng');
  const bl = useBoLoc({ xem: tr.xem, trangThai }, (v) => { tr.setXem(v.xem); setTrangThai(v.trangThai); setTrang(1); }, { xem: 'dung' as const, trangThai: 'all' as typeof trangThai });
  const nhomChon = chain[chain.length - 1];

  return (
    <>
      <PageHeader title="Danh mục hàng hoá, dịch vụ" code="DM11" helpKey="nhom-hang" subtitle="Hàng hoá: mã số theo cấp nhóm · Dịch vụ, CCDC, TSCĐ…: mã linh động tiền tố + số thứ tự" />
      {maLoi.hop}
      <div className="card nh3">
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm ▾ (mặt hàng vào nhóm đang chọn; Nhân bản / Xoá nhóm đang chọn; Xuất bảng mặt hàng) · Làm mới · Nhập Excel · Xuất Excel (nhóm hàng) · In · Bộ lọc · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan="nhom-hang"
          them={{
            chinh: { key: 'them', label: 'Thêm mặt hàng', onClick: () => setThemMH({ group: sel }) },
            luaChon: [
              ...(nhomChon ? [
                { key: 'nhan-ban', nut: 'update', label: `Nhân bản nhóm ${nhomChon.name}`, onClick: () => setForm({ mode: 'add', parent: ix.parentOf(nhomChon.code), copy: nhomChon.code }) },
                // [2026-11-17 Nguyễn Văn Thủy] Thùng rác chung cho danh mục — xoá nhóm đang chọn (đóng góp)
                { key: 'xoa', nut: 'delete', label: `Xoá nhóm ${nhomChon.name}…`, onClick: () => tr.xoa([{ key: nhomChon.code, label: nhomChon.name }], false, () => chonNhom(null)) },
              ] : []),
              { key: 'xuat-mh', label: 'Xuất Excel bảng mặt hàng của nhánh', onClick: () => xuatMH.current?.() },
              maLoi.luaChon,
            ],
          }}
          lamMoi={() => { void q.refetch(); void mh.refetch(); void tr.refetch(); }}
          nhapExcel={() => setNhapExcel(true)}
          bang={nb}
          boLoc={bl.boLoc(<>
            <OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />
            <div className="field"><label>Trạng thái mặt hàng</label>
              <select className="select input" value={bl.nhap.trangThai} onChange={(e) => bl.dat('trangThai', e.target.value as typeof trangThai)}>
                <option value="all">Tất cả trạng thái</option><option value="active">Đang dùng</option><option value="inactive">Ngừng dùng</option><option value="draft">Nháp</option>
              </select></div>
          </>)}
          chon={tr.dangXoa ? tr.chon : undefined} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        <BaCotNhomHang sel={sel} onSel={chonNhom} />
        <div className="nh3-mh">
          {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: dòng tiêu đề nhỏ của bảng (ô trạng thái đã vào Bộ lọc) (đóng góp) */}
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end', alignItems: 'center', padding: '4px 8px' }}>
            {chain.length > 0 && !tr.dangXoa && <span className="muted" style={{ fontSize: 12 }}>{ix.path(sel)}</span>}
            <b>{tr.dangXoa ? <>Nhóm hàng đã xoá <span className="muted">({num(tr.so)})</span></> : <>Mặt hàng <span className="muted">({num(tongDong)})</span></>}</b>
            <NutTrienKhai />
          </div>
          <ErrorBox error={mh.error ? errorText(mh.error) : null} />
          {tr.dangXoa ? tr.luoi({ xuat: xuatMH, cot: nb.cot }) : mh.isLoading ? <Loading /> : (
            <DataGrid gon exportRef={xuatMH} columnsRef={nb.cot} storageKey="dm11-mat-hang-v1" exportName="mat-hang-theo-nhom" rows={mh.data?.data ?? []} rowKey={(p) => p.sku} columns={cotMH} maxHeight="50vh"
              onRowDoubleClick={(p) => setMoMH(p.sku)} footerLabel={false} emptyText={sel ? 'Nhánh này chưa có mặt hàng.' : 'Chưa có mặt hàng.'} />
          )}
          {!tr.dangXoa && tongDong > TRANG_MH && <Pager page={trang} pageSize={TRANG_MH} total={tongDong} onPage={setTrang} />}
        </div>
      </div>
      {form && <NhomForm ix={ix} list={q.data ?? []} form={form} onClose={() => setForm(null)} onSaved={(code) => { setForm(null); chonNhom(code); }} />}
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('nhom-hang')!} onClose={() => setNhapExcel(false)} />}
      {themMH && <ProductEditor sku={null} initial={{ groupCode: themMH.group }} onClose={() => setThemMH(null)} onSaved={() => { void q.refetch(); void mh.refetch(); }} />}
      {moMH && <ProductEditor sku={moMH} onClose={() => { setMoMH(null); void mh.refetch(); }} />}
    </>
  );
}

// [2026-11-25 Nguyễn Văn Thủy] khối ba cột Ngành → Nhãn → Nhóm dùng chung: màn DM11 và thẻ "+ Thêm nhóm mới" trong form mặt hàng (đóng góp)
/**
 * Ba cột chọn nối tiếp Ngành → Nhãn → Nhóm + ô tìm + nút thêm từng cấp (mở hộp thêm nhóm ngay tại chỗ).
 *   sel / onSel: nhóm đang chọn (nhóm cha giữ ở nơi dùng). onDaThem: vừa thêm xong một nhóm (mã, cấp).
 */
export function BaCotNhomHang({ sel, onSel, onDaThem, chieuCao }: { sel: string | null; onSel: (code: string | null) => void; onDaThem?: (code: string, cap: number) => void; chieuCao?: number }) {
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const q = useNhomHang();
  const ix = useMemo(() => indexNhom(q.data), [q.data]);
  const [form, setForm] = useState<null | { mode: 'add'; parent: string | null; copy?: string } | { mode: 'edit'; code: string }>(null);
  const [lichSu, setLichSu] = useState<NhomHang | null>(null);
  const cap = useCapNhom();
  const thieuMa = (c: NhomHang) => Boolean(cap.lens[ix.level(c.code) - 1]) && !c.skuCode && !tienToCha(ix, c.code);
  // Số mặt hàng cộng dồn cả nhánh con.
  const tongMH = useMemo(() => {
    const m = new Map<string, number>();
    const of = (code: string): number => { if (m.has(code)) return m.get(code)!; m.set(code, 0); const n = (ix.byCode.get(code)?.products ?? 0) + (ix.kids.get(code) ?? []).reduce((t, k) => t + of(k.code), 0); m.set(code, n); return n; };
    for (const c of q.data ?? []) of(c.code);
    return m;
  }, [q.data, ix]);
  const chain: NhomHang[] = [];
  for (let c = sel; c; c = ix.parentOf(c)) { const n = ix.byCode.get(c); if (n) chain.unshift(n); }
  const [tim, setTim] = useState('');
  const t = plain(tim.trim());
  // Đang tìm: giữ nhóm khớp (tên / mã ngắn) và mọi nhóm cha của nó.
  const khop = useMemo(() => {
    if (!t) return null;
    const keep = new Set<string>();
    for (const c of q.data ?? []) if (plain(c.name).includes(t) || (c.skuCode && plain(c.skuCode).includes(t))) for (let x: string | null = c.code; x; x = ix.parentOf(x)) keep.add(x);
    return keep;
  }, [t, q.data, ix]);
  const trungMa = (c: NhomHang) => Boolean(c.skuCode) && ((ix.parentOf(c.code) ? ix.kids.get(ix.parentOf(c.code)!) : ix.roots) ?? []).some((x) => x.code !== c.code && x.skuCode === c.skuCode);
  const cot = cotTheoCap(cap.names, chain, ix);
  const chonNhom = onSel;
  return (
    <div className="nh3" style={chieuCao ? ({ ['--nh3-cao' as string]: `${chieuCao}px` } as React.CSSProperties) : undefined}>
          <div className="nh3-tim"><Search size={14} /><input className="input" value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm kiếm…" /></div>
          {q.isLoading ? <Loading /> : (
            <div className={`nh3-cots${cot.length > 3 ? ' nhieu' : ''}`} style={{ ['--nh3-so' as string]: cot.length } as React.CSSProperties}>
              {cot.map((c) => {
                const ds = khop ? c.list.filter((x) => khop.has(x.code)) : c.list;
                return (
                  <section key={c.lv} className={`nh3-cot l${c.lv}`}>
                    <header><i className={`nh3-so l${c.lv}`}>{c.lv}</i><b>{c.ten}</b><span className="muted">{ds.length}</span></header>
                    <div className="nh3-ds">
                      {ds.map((x) => {
                        const on = c.chon === x.code;
                        return (
                          <div key={x.code} className={`nh3-dong${on ? ' on' : ''}${x.isActive ? '' : ' off'}`} onClick={() => chonNhom(x.code)}
                            onDoubleClick={() => canWrite && setForm({ mode: 'edit', code: x.code })} title={`${ix.path(x.code)}${x.isActive ? '' : ' (ngừng dùng)'} — bấm đúp để sửa`}>
                            {x.skuCode ? <span className="nh3-ma mono">{x.skuCode}</span> : <span className="nh3-ma chua">{tienToCha(ix, x.code) ? 'theo trên' : 'chưa mã'}</span>}{x.isFixed && <span className="badge badge-gray" style={{ fontSize: 10, marginLeft: 4 }} title="Nhóm cố định của hệ thống: không đổi tên / mã, không xoá">Cố định</span>}
                            <span className="nh3-ten">{x.name}</span>
                            {trungMa(x) && <span className="nh3-trung" title="Cùng mã ngắn với nhóm khác cùng cấp — mã hàng sẽ trùng đầu">trùng mã</span>}
                            <span className="nh3-sl">{num(tongMH.get(x.code) ?? 0)}</span>
                            {on && <>
                              <button disabled={!!qm_canWrite.lyDo('update')} type="button" className="nh3-nut" title={qm_canWrite.lyDo('update') ?? "Sửa nhóm"} onClick={(e) => { e.stopPropagation(); setForm({ mode: 'edit', code: x.code }); }}><Pencil size={12} /></button>
                              <button type="button" className="nh3-nut" title="Lịch sử" onClick={(e) => { e.stopPropagation(); setLichSu(x); }}><History size={12} /></button>
                              <Check size={14} className="nh3-tich" />
                            </>}
                          </div>
                        );
                      })}
                      {!ds.length && <div className="muted nh3-trong">{khop ? 'Không có nhóm nào khớp.' : c.trong}</div>}
                    </div>
                     <footer><button type="button" className="btn btn-sm btn-primary nut-tao nh3-them" disabled={!canWrite || (c.lv > 1 && !c.cha)} title={qm_canWrite.lyDo('update') ?? (c.lv > 1 && !c.cha ? `Chọn một ${cap.names[c.lv - 2]!.toLowerCase()} ở cột bên trái trước` : undefined)} onClick={() => setForm({ mode: 'add', parent: c.cha })}><Plus size={14} /> {c.them}</button></footer>
                  </section>
                );
              })}
            </div>
          )}
      {form && <NhomForm ix={ix} list={q.data ?? []} form={form} onClose={() => setForm(null)} onSaved={(code, parent) => { setForm(null); onSel(code); if (form.mode === 'add') onDaThem?.(code, ix.level(parent) + 1); }} />}
      {lichSu && <Modal title={`Lịch sử nhóm "${lichSu.name}"`} onClose={() => setLichSu(null)} footer={<button className="btn" onClick={() => setLichSu(null)}>Đóng</button>}><div className="full"><LichSuNhom code={lichSu.code} /></div></Modal>}
    </div>
  );
}

// [2026-12-23 11:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — số cột = số cấp nhóm của đơn vị, tên cột theo tên cấp; nhiều hơn 3 cột thì cuộn ngang (đóng góp)
/** Một cột mỗi cấp: danh sách là con của nhóm đang chọn ở cột trước. */
function cotTheoCap(names: string[], chain: NhomHang[], ix: NhomIndex) {
  return names.map((ten, i) => {
    const cha = i ? chain[i - 1] : null;
    const nho = ten.toLowerCase();
    const truoc = i ? names[i - 1]! : '';
    const trong = !i ? `Chưa có ${nho}.` : cha ? `${truoc} chưa có ${nho}.` : `Chọn một ${truoc.toLowerCase()}.`;
    return { lv: i + 1, ten, list: i === 0 ? ix.roots : (cha && ix.kids.get(cha.code)) || [], chon: chain[i]?.code ?? null, cha: cha?.code ?? null, them: i === 0 ? `Thêm ${nho}` : `Tạo ${nho} mới`, trong };
  });
}

/** Hộp thoại thêm / sửa nhóm: thuộc nhóm, mã (điền sẵn gợi ý), tên, đang dùng. */
export function NhomForm({ ix, list, form, onClose, onSaved }: { ix: NhomIndex; list: NhomHang[]; form: { mode: 'add'; parent: string | null; copy?: string } | { mode: 'edit'; code: string }; onClose: () => void; onSaved: (code: string, parent: string | null) => void }) {
  const qc = useQueryClient();
  const cap = useCapNhom();
  const old = form.mode === 'edit' ? ix.byCode.get(form.code)! : null;
  const [parent, setParent] = useState<string | null>(form.mode === 'add' ? form.parent : ix.parentOf(form.code));
  // Nhóm cũ chưa có mã ngắn: điền sẵn mã gợi ý (nhập lần đầu không làm đổi mã hàng đã có).
  const [ma, setMa] = useState(form.mode === 'add' ? goiYMa(ix, form.parent, cap.lens) : old?.skuCode || (old ? goiYMa(ix, ix.parentOf(old.code), cap.lens) : ''));
  // [2026-11-18 01:40 PM kiennt] NT-DM-006 — nhân bản: chép tên, ghi chú của nhóm gốc; mã ngắn gợi ý mới (đóng góp)
  const goc = form.mode === 'add' && form.copy ? ix.byCode.get(form.copy) ?? null : null;
  const [ghiChu, setGhiChu] = useState(old?.note ?? goc?.note ?? '');
  // [2026-11-12 Nguyễn Văn Thủy] thêm mới: điền sẵn cả 3 ô (mã nhóm, mã ngắn, tên đầy đủ) — sửa lại cho đúng rồi Ghi (đóng góp)
  // nhân bản: tên nhóm phải khác (mã nhóm hàng không trùng) — điền "… (bản sao)" để sửa lại
  const goiYTen = form.mode === 'add' ? (goc ? `${goc.name} (bản sao)` : `Nhóm mới ${1000 + Math.floor(Math.random() * 9000)}`) : '';
  const [ten, setTen] = useState(old?.name ?? goiYTen);
  // [2026-11-18 05:10 PM kiennt] NT-DM-010 — đổi tên ô: Tên ngành (name), Mã hoá (skuCode), Mô tả (fullName, không bắt buộc, không tự ghép) (đóng góp)
  const [full, setFull] = useState(old?.fullName ?? goc?.fullName ?? '');
  const [dung, setDung] = useState(old?.isActive ?? true);
  const [moving, setMoving] = useState(false);
  const [err, setErr] = useState('');
  // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — DANH MỤC HÀNG HOÁ, DỊCH VỤ (0222): tích MÃ LINH ĐỘNG (không bắt buộc) — mã hoá là tiền tố chữ,
  //   mặt hàng trong nhóm có mã = ghép tiền tố các nhóm linh động từ cấp 1 + số thứ tự; nhóm CỐ ĐỊNH của hệ thống khoá tên / mã / cờ;
  //   mục đích mua gợi ý (nhóm con kế thừa) — thêm nhanh mã từ hoá đơn theo mục đích mua sẽ chọn sẵn nhóm này (đóng góp)
  const coDinh = Boolean(old?.isFixed);
  const trongCay = (() => { for (let x = parent, n = 0; x && n < 50; x = ix.parentOf(x), n++) if (ix.byCode.get(x)?.flexibleCode) return true; return false; })();
  const [linh, setLinh] = useState(Boolean(old?.flexibleCode));
  const [md, setMd] = useState(old?.purchasePurposeCode ?? '');
  const mdQ = useQuery({ queryKey: ['posting-purposes'], staleTime: 60_000, queryFn: () => api.get<{ code: string; name: string; direction: string; isActive: boolean }[]>('/api/v1/posting/purposes') });
  const mdMua = (mdQ.data ?? []).filter((x) => x.direction === 'purchase' && (x.isActive || x.code === md));
  const lv = ix.level(parent) + 1;
  const len = linh || trongCay ? 0 : cap.lens[lv - 1] ?? 0;
  // Nhóm (hoặc nhóm con bên dưới) đã có mặt hàng: khoá mã ngắn và chuyển nhóm — mã hàng đã ghép theo.
  const soMH = old ? [...ix.subtree(old.code)].reduce((n, k) => n + (ix.byCode.get(k)?.products ?? 0), 0) : 0;
  const khoa = soMH > 0 && Boolean(old?.skuCode); // khoá mã ngắn: đã có mã và đã có mặt hàng
  const khoaChuyen = soMH > 0;

  const loiMa = (() => {
    if (linh && !khoa && !coDinh) return /^[A-Z]{2,10}$/.test(ma) ? '' : 'Mã linh động: tiền tố 2–10 chữ cái không dấu (vd CCDC, VP)';
    if (!len || khoa) return '';
    if (!ma) return `Nhập mã hoá cấp ${lv}: ${quyTac(lv, len)}`;
    if (lv === 1 ? !new RegExp(`^[1-9][0-9]{${len - 1}}$`).test(ma) : !/^[A-Z0-9]+$/.test(ma) || ma.length !== len) return `Mã hoá cấp ${lv} phải là ${quyTac(lv, len)} (đang "${ma}")`;
    const sib = (parent ? ix.kids.get(parent) ?? [] : ix.roots).find((c) => c.code !== old?.code && c.skuCode === ma);
    return sib ? `Mã ${ma} đã dùng cho nhóm "${sib.name}" cùng cấp` : '';
  })();

  const save = useMutation({
    mutationFn: async () => {
      const nums = list.map((c) => Number(c.code)).filter((n) => Number.isInteger(n));
      const code = old ? old.code : String((nums.length ? Math.max(...nums) : 0) + 1);
      await api.put(`/api/v1/item-classes/group/${encodeURIComponent(code)}${old ? '' : '?new=1'}`, { name: ten.trim(), fullName: full.trim(), note: ghiChu, parentCode: parent || undefined, isActive: dung, skuCode: linh || len ? ma : '', flexibleCode: linh, purchasePurposeCode: md });
      return code;
    },
    onSuccess: (code) => { void qc.invalidateQueries({ queryKey: ['item-classes'] }); void qc.invalidateQueries({ queryKey: ['item-class-history'] }); onSaved(code, parent); },
    onError: (e) => setErr(errorText(e)),
  });
  const nn = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();
  // [2026-11-18 03:10 PM kiennt] NT-DM-009 — mã nhóm hàng không trùng nhóm cùng cha, không trùng tên nhóm cha (sửa: cả nhóm con trực tiếp);
  // khác cha thì được trùng, kể cả trong cùng ngành.
  const trungTen = (() => {
    if (!ten.trim() || (old && nn(old.name) === nn(ten))) return undefined;
    const anhEm = (parent ? ix.kids.get(parent) ?? [] : ix.roots).find((x) => x.code !== old?.code && nn(x.name) === nn(ten));
    if (anhEm) return { x: anhEm, la: 'nhóm cùng cấp' };
    const cha = parent ? ix.byCode.get(parent) : undefined;
    if (cha && nn(cha.name) === nn(ten)) return { x: cha, la: 'nhóm cha' };
    const con = old ? (ix.kids.get(old.code) ?? []).find((x) => nn(x.name) === nn(ten)) : undefined;
    return con ? { x: con, la: 'nhóm con' } : undefined;
  })();
  // [2026-11-28 08:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-062: tên ô theo cấp đang thêm / sửa: Tên ngành (cấp 1), Tên nhãn (cấp 2), Tên nhóm (cấp 3 trở xuống) (đóng góp)
  const tenO = linh || trongCay ? 'Tên nhóm' : lv === 1 ? 'Tên ngành' : lv === 2 ? 'Tên nhãn' : 'Tên nhóm';
  const loiTen = trungTen ? `${tenO} trùng ${trungTen.la} "${ix.path(trungTen.x.code)}" — đặt tên khác` : '';
  const ghi = () => { const e = !ten.trim() ? `Nhập ${tenO.toLowerCase()}` : loiTen || loiMa; setErr(e); if (!e) save.mutate(); };

  return (
    <>
      <Modal title={old ? `Sửa nhóm "${old.name}"` : parent ? `Thêm nhóm con của "${ix.byCode.get(parent)?.name}"` : 'Thêm nhóm cấp 1'} helpKey="nhom-hang" onClose={onClose}
        footer={<>{err && <span className="neg" style={{ marginRight: 'auto', fontWeight: 600, fontSize: 13 }}>{err}</span>}<button className="btn btn-primary" disabled={save.isPending} onClick={ghi}>{save.isPending ? 'Đang ghi…' : 'Ghi'}</button><button className="btn" onClick={onClose}>Thoát</button></>}>
        <Field label="Thuộc nhóm" full>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <div className="nh-chi-xem" style={{ flex: 1 }} title="Không sửa ở đây">{parent ? ix.path(parent) : 'Nhóm hàng (gốc)'}</div>
            <span className="badge">Cấp {lv}</span>
          </div>
        </Field>
        <Field label={`${tenO} (*)`} tip="Tên hiện trên cây, vd Bỉm/ Tã quần trẻ em — không trùng nhóm cùng cấp, nhóm cha">
          {coDinh ? <div className="nh-chi-xem" title="Nhóm cố định của hệ thống — không đổi tên">{ten} <span className="badge badge-gray">Cố định</span></div>
            : <input className="input" value={ten} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => { setTen(e.target.value); setErr(''); }} />}
          {loiTen && <div className="neg" style={{ fontSize: 12.5, marginTop: 3, fontWeight: 600 }}>{loiTen}</div>}
        </Field>
        <Field label={len || linh ? 'Mã hoá (*)' : 'Mã hoá'} tip={linh ? 'Tiền tố chữ của mã hàng trong nhóm' : 'Đoạn mã ghép vào mã hàng'}>
          {linh && !khoa && !coDinh
            ? <input className="input mono" value={ma} maxLength={10} placeholder="vd CCDC" onChange={(e) => { setMa(e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase()); setErr(''); }} />
            : (!len || khoa || coDinh) ? <div className="nh-chi-xem mono">{linh || len ? ma || '—' : '—'}</div> : <input className="input mono" value={ma} maxLength={len || 1} placeholder={len ? quyTac(lv, len) : ''}
            onChange={(e) => { setMa(e.target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase()); setErr(''); }} />}
          <label className="checkbox" style={{ marginTop: 4 }} title={coDinh ? 'Nhóm cố định luôn mã linh động' : khoa ? 'Nhóm đã có mặt hàng — không đổi kiểu mã' : 'Mã hàng trong nhóm = tiền tố + số thứ tự (không theo mã số ngành – nhãn – nhóm)'}>
            <input type="checkbox" checked={linh} disabled={coDinh || khoaChuyen} title={coDinh ? 'Nhóm cố định của hệ thống luôn mã linh động' : khoaChuyen ? 'Nhóm đã có mặt hàng — chuyển mặt hàng sang nhóm khác rồi mới đổi kiểu mã' : undefined} onChange={(e) => { setLinh(e.target.checked); setMa(e.target.checked ? '' : goiYMa(ix, parent, cap.lens)); setErr(''); }} /> Mã linh động</label>
          {khoa
            ? <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>🔒 Đã có {soMH} mặt hàng — giữ nguyên mã hoá</div>
            : loiMa
            ? <div className="neg" style={{ fontSize: 12.5, marginTop: 3, fontWeight: 600 }}>{loiMa}</div>
            : <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>{linh ? `Mã hàng: ${tienToCha(ix, parent)}${ma || '…'}000001, 000002…` : trongCay ? `Dùng tiền tố nhóm trên: ${tienToCha(ix, parent)}000001…` : len ? `Cấp ${lv}: ${quyTac(lv, len)}${lv > 3 ? ' — không ghép vào mã hàng' : ''}` : 'Cấp này không mã hoá, không ghép vào mã hàng'}</div>}
        </Field>
        <Field label="Mục đích mua" tip="Gợi ý mục đích khi mua hàng trong nhóm (nhóm con theo nhóm cha nếu để trống). Thêm nhanh mã từ hoá đơn theo mục đích mua sẽ chọn sẵn nhóm này">
          <select className="select input" value={md} onChange={(e) => setMd(e.target.value)}>
            <option value="">{trongCay || parent ? '(theo nhóm cha)' : '(không gợi ý)'}</option>
            {mdMua.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
          </select>
        </Field>
        <Field label="Mô tả" full tip="Không bắt buộc">
          <input className="input" value={full} onChange={(e) => { setFull(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') ghi(); }} />
        </Field>
        <Field label="Ghi chú" full><textarea className="input" rows={2} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></Field>
        <Field label=" "><label className="checkbox" title={coDinh ? 'Nhóm cố định luôn dùng' : undefined}><input type="checkbox" checked={dung} disabled={coDinh} title={coDinh ? 'Nhóm cố định của hệ thống luôn đang dùng — không ngừng được' : undefined} onChange={(e) => setDung(e.target.checked)} /> Đang dùng</label></Field>
      </Modal>
      {moving && old && (
        <ChuyenNhom list={list} self={old.code} current={parent} onClose={() => setMoving(false)}
          onPick={(p) => { if (ix.level(p) !== ix.level(parent)) setMa(goiYMa(ix, p, cap.lens)); setParent(p); setMoving(false); }} />
      )}
    </>
  );
}

/** Tiền tố ghép của các nhóm mã linh động từ cấp 1 xuống tới nhóm này (gồm chính nó). */
function tienToCha(ix: NhomIndex, code: string | null): string {
  const up: string[] = [];
  for (let x = code, n = 0; x && n < 50; x = ix.parentOf(x), n++) { const c = ix.byCode.get(x); if (c?.flexibleCode && c.skuCode) up.unshift(c.skuCode); }
  return up.join('');
}

/** Lịch sử thêm / sửa một nhóm: ai, lúc nào, đổi gì. */
function LichSuNhom({ code }: { code: string }) {
  const h = useQuery({ queryKey: ['item-class-history', code], queryFn: () => api.get<{ at: string; by: string; action: string; changes: string }[]>(`/api/v1/item-classes/group/${encodeURIComponent(code)}/history`) });
  if (h.isLoading) return <Loading />;
  if (h.error) return <ErrorBox error={errorText(h.error)} />;
  if (!h.data?.length) return <div className="muted" style={{ padding: 8 }}>Chưa có thay đổi nào được ghi (lịch sử ghi từ 12/11/2026).</div>;
  return (
    <div className="ls-wrap">
      {h.data.map((e, i) => (
        <div key={i} className="ls-row">
          <div className="ls-meta"><span className="ls-time">{luc(e.at)}</span><span className="ls-by">{e.by}</span></div>
          <div className="ls-body"><div className="ls-head">{e.action === 'create' ? 'Thêm mới' : 'Sửa'}</div><ul>{e.changes.split('\n').map((x, j) => <li key={j}>{x}</li>)}</ul></div>
        </div>
      ))}
    </div>
  );
}

/** Chọn nhóm cha mới (không chọn được chính nó và nhánh con của nó). */
function ChuyenNhom({ list, self, current, onClose, onPick }: { list: NhomHang[]; self: string; current: string | null; onClose: () => void; onPick: (code: string | null) => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const ix = useMemo(() => indexNhom(list), [list]);
  const banned = useMemo(() => ix.subtree(self), [ix, self]);
  const [pick, setPick] = useState<string | null>(current);
  return (
    <Modal title="Chuyển sang nhóm" onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={pick !== null && banned.has(pick)} title={pick !== null && banned.has(pick) ? t("bang:khoa.group_cycle") : undefined} onClick={() => onPick(pick)}>Chọn</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <div className="full">
        <CayNhomHang list={list.filter((c) => !banned.has(c.code))} selected={pick} onSelect={setPick} height={420} />
        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Chọn "Nhóm hàng" (gốc) để thành nhóm cấp 1. Đổi cấp thì mã nhóm điền lại theo cấp mới; mã hàng đã có không đổi.</div>
      </div>
    </Modal>
  );
}
