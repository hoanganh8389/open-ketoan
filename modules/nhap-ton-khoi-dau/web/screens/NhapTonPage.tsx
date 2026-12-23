// [2026-12-21 07:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: màn Nhập tồn khởi đầu (TI17) — đọc tệp 8 cột, chọn ĐVT / kho / ngày / bảng giá, quyết cặp trùng tên, ghi qua API Core (đóng góp)
/**
 * TI17 — NHẬP TỒN KHỞI ĐẦU từ tệp tồn bán lẻ 8 cột, một lần, giữ mã nguồn (phiếu NT-KHO-018).
 * Bước: đọc tệp → chọn ngày cân tồn, kho, bảng giá, ĐVT (cột ĐVT bán của tệp, đặt theo dòng đã tích hoặc từng dòng), tồn ghi, quyết cặp trùng tên → xác nhận → ghi:
 *   1. nhóm hàng (PUT /api/v1/item-classes/:kind/:code, kind = group, ?new=1)
 *   2. mặt hàng + giá bán (POST /api/v1/catalog/import, lô 100; lô lỗi thì thử từng mặt hàng để chỉ ra mã lỗi)
 *   3. phiếu cân tồn (POST /api/v1/stock/init/reconcile/import, không cân mã ngoài tệp về 0)
 *   4. (nút riêng, quyền khoá kỳ) giá vốn đầu kỳ tháng kế tiếp (POST /api/v1/inventory/costing, imported).
 * Nhập lại cả tệp: mặt hàng đã có được cập nhật, cân tồn chỉ ghi phần chênh — không sinh thêm mặt hàng hay chênh lệch.
 */
import { useMemo, useState } from 'react';
import { ChungTuKeToan, DataGrid, Empty, ErrorBox, Field, FormGrid, KpiCards, Modal, NgayInput, NhapExcel, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useApi, useBoLoc, useChonDong, useNutBang, useQuery, useQueryClient, useT, type GridColumn, type ImportKind } from '@ketoan/ui-kit';
import { COT_TEP, TEN_TOI_DA, theoLo, chuanHoa, chuanTen, docDong, dungCay, khoaNhom, dvtTheoDanhMuc, kyGiaVon, lapKeHoach, loiDong, timCapGop, tonCapKhop, tonNhapTay, ghiChuCanTon, docKhoaPhieu, type CapGop, type DongNhap, type DongTep, type Dich, type HangGhi } from '../lib/nhap-ton';

interface Kho { code: string; name: string; branchCode: string; isActive: boolean }
interface BangGia { code: string; name: string; isAuto?: boolean; isActive?: boolean }
interface Dvt { name: string; isActive: boolean }
interface Nhom { code: string; name: string; parentCode: string | null; skuCode?: string | null; role?: string | null }
interface KetQua { nhom: number; hang: number; loiHang: string[]; phieuTon: number; loi: string | null }

const KHONG_GIA = '-';
const DICH = ['hang', 'ccdc', 'khong'] as const;
type Tab = 'dong' | 'cap' | 'ghi' | 'lich';
/** Một phiếu cân tồn (GET /api/v1/documents). */
interface PhieuCanTon { id: string; docKey: string; docNo: string; docDate: string; branchCode: string; status: string; kho: string; luc: string }
const LOC0 = { nhom: '', dich: '', tinhTrang: '', tim: '' };

/** Ô tồn ghi: gõ tự do, rời ô mới ghi vào dòng (gõ "0," / "1.5" không bị nhảy giữa chừng). */
function OTon({ d, aria, onDoi }: { d: DongNhap; aria: string; onDoi: (n: number) => void }) {
  const [v, setV] = useState<string | null>(null);
  const xong = () => { if (v === null) return; const n = tonNhapTay(v); if (n !== null && n !== d.tonGhi) onDoi(n); setV(null); };
  return (
    <input aria-label={aria} inputMode="decimal" value={v ?? String(d.tonGhi)} onChange={(e) => setV(e.target.value)} onBlur={xong}
      onKeyDown={(e) => { if (e.key === 'Enter') xong(); if (e.key === 'Escape') setV(null); }}
      style={{ width: '100%', textAlign: 'right', ...(d.tonGhi !== Math.max(0, d.ton ?? 0) ? { fontWeight: 600 } : {}) }} />
  );
}

export function NhapTonPage() {
  const api = useApi();
  const { t } = useT();
  const qc = useQueryClient();
  const T = (k: string, p?: Record<string, string | number>) => t(`nhap-ton-khoi-dau:${k}`, p);
  const [dongs, setDongs] = useState<DongNhap[]>([]);
  const [caps, setCaps] = useState<CapGop[]>([]);
  const [doc, setDoc] = useState(false);
  const [ngay, setNgay] = useState('');
  const [khoHang, setKhoHang] = useState('');
  const [khoCcdc, setKhoCcdc] = useState('');
  const [bangGia, setBangGia] = useState('');
  const [hoi, setHoi] = useState(false);
  const [dang, setDang] = useState('');
  const [kq, setKq] = useState<KetQua | null>(null);
  const [kqGiaVon, setKqGiaVon] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('dong');
  const [loc, setLoc] = useState(LOC0);
  const bl = useBoLoc(loc, setLoc, LOC0);
  const nb = useNutBang();
  const [moPhieu, setMoPhieu] = useState<PhieuCanTon | null>(null);
  // [2026-12-22 12:20 AM Võ Hoàng] NGHIEM-THU — NT-KHO-018: thẻ Lịch sử nhập — phiếu cân tồn màn này đã ghi (khoá khoi-dau:can-ton:…), đọc API chứng từ có sẵn (đóng góp)
  const lichQ = useQuery({
    queryKey: ['nhap-ton-khoi-dau', 'lich-su'], enabled: tab === 'lich',
    queryFn: async () => (await api.getPage<Omit<PhieuCanTon, 'kho' | 'luc'>[]>('/api/v1/documents', { docType: 'stock_adjustment', sourceSystem: 'erp', search: 'CT', pageSize: 1000 })).data
      .flatMap((r) => { const k = docKhoaPhieu(r.docKey); return k ? [{ ...r, kho: k.kho, luc: k.luc }] : []; }),
  });

  const quyTac = useQuery({ queryKey: ['catalog-code-rule'], queryFn: () => api.get<{ rule: 'segmented' | 'free' }>('/api/v1/catalog/code-rule') });
  const khoQ = useQuery({ queryKey: ['nhap-ton-khoi-dau', 'kho'], queryFn: () => api.get<Kho[]>('/api/v1/warehouses') });
  const giaQ = useQuery({ queryKey: ['nhap-ton-khoi-dau', 'bang-gia'], queryFn: () => api.get<BangGia[]>('/api/v1/catalog/price-lists') });
  const dvtQ = useQuery({ queryKey: ['nhap-ton-khoi-dau', 'dvt'], queryFn: () => api.get<Dvt[]>('/api/v1/unit-names') });
  const nhomQ = useQuery({ queryKey: ['nhap-ton-khoi-dau', 'nhom'], queryFn: () => api.get<Nhom[]>('/api/v1/item-classes/group') });

  const dvts = useMemo(() => (dvtQ.data ?? []).filter((d) => d.isActive).map((d) => d.name).sort((a, b) => a.localeCompare(b, 'vi')), [dvtQ.data]);
  const khos = useMemo(() => (khoQ.data ?? []).filter((k) => k.isActive), [khoQ.data]);
  const bangs = useMemo(() => (giaQ.data ?? []).filter((b) => !b.isAuto && b.isActive !== false), [giaQ.data]);
  const cay = useMemo(() => dungCay(dongs, nhomQ.data ?? []), [dongs, nhomQ.data]);
  const kh = useMemo(() => lapKeHoach(dongs, caps, cay, { hang: khoHang, ccdc: khoCcdc || khoHang }), [dongs, caps, cay, khoHang, khoCcdc]);
  const chan = [...kh.chan, ...cay.loi, ...(ngay ? [] : ['thieu_ngay']), ...(bangGia ? [] : ['thieu_bang_gia'])];
  const sua = (ma: string, p: Partial<DongNhap>) => { setKq(null); setDongs((ds) => ds.map((d) => (d.ma === ma ? { ...d, ...p } : d))); };
  const suaCap = (nho: string, p: Partial<CapGop>) => { setKq(null); setCaps((cs) => cs.map((c) => (c.nho === nho ? { ...c, ...p } : c))); };

  // Bước đọc tệp: trình nhập Excel của khung ghép cột, gửi dòng (kèm _row); "Ghi" ở trình nhập chỉ đưa dòng vào màn này, chưa ghi gì vào sổ.
  const loaiTep: ImportKind = {
    id: 'nhap-ton-khoi-dau', title: T('doc.title'), desc: T('doc.desc'), keyField: 'ma', modes: false, ghiChuNhap: T('doc.note'),
    fields: COT_TEP.map((c) => ({ key: c.key, header: c.header, aliases: [...c.aliases], required: c.key === 'ma' || c.key === 'ten' || c.key === 'ton' })),
    invalidate: [],
    run: async (rows, { dryRun }) => {
      const doc1 = rows.map((r) => ({ r, d: docDong(r as Partial<Record<string, string>>, Number(r._row) || 0) })).filter((x): x is { r: Record<string, string>; d: DongTep } => x.d !== null);
      const seen = new Map<string, number>();
      const out = doc1.map(({ d }) => {
        const errors = loiDong(d).map((e) => T(`loi.${e}`));
        if (d.ma && seen.has(d.ma)) errors.push(T('loi.trung_ma', { row: seen.get(d.ma)! }));
        else if (d.ma) seen.set(d.ma, d.row);
        return { row: d.row, key: d.ma, action: errors.length ? ('error' as const) : ('create' as const), errors, values: { ma: d.ma, ten: d.ten, nhom: d.nhom } };
      });
      const tot = doc1.filter((_, i) => !out[i]!.errors.length).map((x) => x.d);
      if (!dryRun) {
        // [2026-12-21 11:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: ĐVT bán của tệp viết theo danh mục ĐVT ("hộp" → "Hộp") (đóng góp)
        const ds = chuanHoa(tot).map((d) => (d.dvt ? { ...d, dvt: dvtTheoDanhMuc(d.dvt, dvts) } : d));
        setDongs(ds); setCaps(timCapGop(ds)); setKq(null); setKqGiaVon(null); setTab('dong'); setLoc(LOC0);
      }
      return { created: tot.length, updated: 0, failed: out.length - tot.length, rows: out };
    },
  };

  const ghi = async () => {
    setHoi(false); setKq(null);
    const r: KetQua = { nhom: 0, hang: 0, loiHang: [], phieuTon: 0, loi: null };
    try {
      setDang(T('dang.nhom'));
      for (const g of cay.tao) {
        await api.put(`/api/v1/item-classes/group/${encodeURIComponent(g.code)}?new=1`, { name: g.name, ...(g.parentCode ? { parentCode: g.parentCode } : {}), ...(g.skuCode ? { skuCode: g.skuCode } : {}) });
        r.nhom++;
      }
      const giaCua = (h: HangGhi) => (bangGia === KHONG_GIA ? [] : kh.gia.filter((g) => g.sku === h.sku).map((g) => ({ sku: g.sku, priceListCode: bangGia, unit: g.unit, price: g.price, isDefaultUnit: g.unit === h.unit })));
      const daGhi = new Set<string>();
      const lo = theoLo(kh.hang);
      for (const [i, phan] of lo.entries()) {
        setDang(T('dang.hang', { i: i + 1, n: lo.length }));
        try {
          await api.post('/api/v1/catalog/import', { products: phan, prices: phan.flatMap(giaCua) });
          phan.forEach((h) => daGhi.add(h.sku));
        } catch {
          // nuot-loi: lô lỗi thì thử từng mặt hàng để chỉ ra đúng mã lỗi; lỗi của từng mã hiện ở bảng kết quả
          for (const h of phan) {
            try { await api.post('/api/v1/catalog/import', { products: [h], prices: giaCua(h) }); daGhi.add(h.sku); }
            catch (e) { r.loiHang.push(`${h.sku}: ${errorText(e)}`); }
          }
        }
      }
      r.hang = daGhi.size;
      const ton = kh.ton.filter((x) => daGhi.has(x.sku));
      if (ton.length) {
        setDang(T('dang.ton'));
        // [2026-12-22 12:20 AM Võ Hoàng] NGHIEM-THU — NT-KHO-018: diễn giải phiếu ghi nguồn + các dòng sửa tay "mã: tệp X → Y" (đóng góp)
        const note = ghiChuCanTon(dongs, ngay, { dau: T('phieu.dau'), sua: (n) => T('phieu.sua', { n }), con: (n) => T('phieu.con', { n }) }, (n) => n.toLocaleString('vi-VN'));
        const c = await api.post<{ created?: unknown[] }>('/api/v1/stock/init/reconcile/import', { rows: ton, zeroMissing: false, docDate: ngay, note });
        r.phieuTon = c.created?.length ?? 0;
      }
    } catch (e) {
      r.loi = errorText(e);
    } finally {
      setDang(''); setKq(r);
      void qc.invalidateQueries({ queryKey: ['nhap-ton-khoi-dau', 'lich-su'] });
      void qc.invalidateQueries({ queryKey: ['nhap-ton-khoi-dau', 'nhom'] });
    }
  };

  const ghiGiaVon = async () => {
    setKqGiaVon(null); setDang(T('dang.gia_von'));
    try {
      await api.post('/api/v1/inventory/costing', { period: kyGiaVon(ngay), imported: kh.giaVon });
      setKqGiaVon(T('gia_von.xong', { n: kh.giaVon.length, ky: kyGiaVon(ngay) }));
    } catch (e) { setKqGiaVon(errorText(e)); } finally { setDang(''); }
  };

  // [2026-12-21 11:55 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: bố cục khuôn MH11 bằng thành phần chung — ThanhDanhSach (bộ lọc, Đã chọn N), TheDanhSach, DataGrid gọn, FormGrid; bỏ bảng ĐVT theo nhóm (lọc nhóm → tích dòng → Đặt ĐVT) (đóng góp)
  const O = { height: 26, width: '100%' } as const;
  const chonDvt = (v: string, on: (x: string) => void, label: string) => (
    <select className="input" aria-label={label} value={v} onChange={(e) => on(e.target.value)} style={O}>
      <option value="">{T('chon_dvt')}</option>
      {v && !dvts.includes(v) && <option value={v}>{T('dvt_moi', { dvt: v })}</option>}
      {dvts.map((d) => <option key={d} value={d}>{d}</option>)}
    </select>
  );

  const hien = useMemo(() => {
    const tim = chuanTen(loc.tim);
    return dongs.filter((d) => (!loc.nhom || khoaNhom(d) === loc.nhom) && (!loc.dich || d.dich === loc.dich)
      && (!loc.tinhTrang || (loc.tinhTrang === 'canh_bao' ? d.canhBao.length > 0 : !d.dvt))
      && (!tim || [d.ma, d.ten, d.maVach].some((x) => chuanTen(x).includes(tim))));
  }, [dongs, loc]);
  const ch = useChonDong(hien, (d) => d.ma);
  const datLo = (p: Partial<DongNhap>) => { const ma = new Set(ch.daChon.map((d) => d.ma)); setKq(null); setDongs((ds) => ds.map((d) => (ma.has(d.ma) ? { ...d, ...p } : d))); ch.boChon(); };

  const cot: GridColumn<DongNhap>[] = [
    { key: 'row', header: T('col.row'), type: 'number', width: 56 },
    { key: 'ma', header: T('col.ma'), type: 'code', width: 120, bold: true },
    { key: 'tenGhi', header: T('col.ten'), width: 260, title: T('col.ten_title', { n: TEN_TOI_DA }),
      render: (d) => <input className="input" aria-label={T('col.ten_of', { ma: d.ma })} value={d.tenGhi} maxLength={TEN_TOI_DA} onChange={(e) => sua(d.ma, { tenGhi: e.target.value })} style={O} /> },
    { key: 'nhom', header: T('col.nhom'), width: 170 },
    { key: 'dich', header: T('col.dich'), width: 120, value: (d) => T(`dich.${d.dich}`),
      render: (d) => (
        <select className="input" aria-label={T('col.dich_of', { ma: d.ma })} value={d.dich} onChange={(e) => sua(d.ma, { dich: e.target.value as Dich })} style={O}>
          {DICH.map((x) => <option key={x} value={x}>{T(`dich.${x}`)}</option>)}
        </select>
      ) },
    { key: 'dvt', header: T('col.dvt'), width: 110, render: (d) => chonDvt(d.dvt, (v) => sua(d.ma, { dvt: v }), T('col.dvt_of', { ma: d.ma })) },
    { key: 'ton', header: T('col.ton'), type: 'qty', width: 80 },
    // [2026-12-21 11:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: tồn ghi sửa được từng dòng (tồn âm, tồn sai trong tệp), không âm (đóng góp)
    { key: 'tonGhi', header: T('col.ton_ghi'), type: 'qty', width: 90, title: T('col.ton_ghi_title'),
      render: (d) => <OTon d={d} aria={T('col.ton_ghi_of', { ma: d.ma })} onDoi={(n) => sua(d.ma, { tonGhi: n })} /> },
    { key: 'giaVonGhi', header: T('col.gia_von'), type: 'price', width: 100 },
    { key: 'giaBan', header: T('col.gia_ban'), type: 'price', width: 100 },
    { key: 'maVach', header: T('col.ma_vach'), type: 'code', width: 130 },
    { key: 'canhBao', header: T('col.canh_bao'), width: 260, value: (d) => d.canhBao.map((c) => T(`canh_bao.${c}`)).join('; ') },
  ];

  const dongCua = (ma: string) => dongs.find((d) => d.ma === ma);
  const cotCap: GridColumn<CapGop>[] = [
    { key: 'ten', header: T('cap.col.ten'), width: 240, value: (c) => dongCua(c.nho)?.ten ?? '' },
    { key: 'nho', header: T('cap.col.nho'), width: 170, value: (c) => `${c.nho} · ${dongCua(c.nho)?.giaBan ?? '—'}` },
    { key: 'lon', header: T('cap.col.lon'), width: 170, value: (c) => `${c.lon} · ${dongCua(c.lon)?.giaBan ?? '—'}` },
    // [2026-12-22 11:30 AM Võ Hoàng] NGHIEM-THU — NT-KHO-018: cột tồn hai dòng của cặp, báo lệch khi dòng ĐVT lớn không khớp tồn ĐVT nhỏ (đóng góp)
    { key: 'ton', header: T('cap.col.ton'), width: 200, noFilter: true,
      value: (c) => `${dongCua(c.nho)?.tonGhi ?? 0} · ${dongCua(c.lon)?.tonGhi ?? 0}`,
      render: (c) => {
        const nho = dongCua(c.nho); const lon = dongCua(c.lon);
        if (!nho || !lon) return null;
        const khop = tonCapKhop(nho, lon, c.tiLe);
        return <span style={khop ? undefined : { color: 'var(--danger, #c0392b)', fontWeight: 600 }} title={khop ? T('cap.ton_khop') : T('cap.ton_lech')}>{nho.tonGhi.toLocaleString('vi-VN')} · {lon.tonGhi.toLocaleString('vi-VN')}{khop ? '' : ' ⚠'}</span>;
      } },
    { key: 'tiLe', header: T('cap.col.ti_le'), width: 100, noFilter: true, value: (c) => String(c.tiLe ?? ''),
      render: (c) => <input className="input" type="number" min={2} step={1} aria-label={T('cap.ti_le_of', { ma: c.nho })} placeholder={c.tiLeGoiY ? String(c.tiLeGoiY) : ''} value={c.tiLe ?? ''} onChange={(e) => suaCap(c.nho, { tiLe: e.target.value ? Number(e.target.value) : null })} style={{ ...O, textAlign: 'right' }} /> },
    { key: 'dvtLon', header: T('cap.col.dvt_lon'), width: 130, noFilter: true, render: (c) => chonDvt(c.dvtLon, (v) => suaCap(c.nho, { dvtLon: v }), T('cap.dvt_of', { ma: c.nho })) },
    { key: 'trangThai', header: T('cap.col.quyet'), width: 130, value: (c) => T(`cap.${c.trangThai}`),
      render: (c) => (
        <select className="input" aria-label={T('cap.quyet_of', { ma: c.nho })} value={c.trangThai} style={O}
          onChange={(e) => suaCap(c.nho, { trangThai: e.target.value as CapGop['trangThai'], ...(e.target.value === 'gop' && !c.tiLe && c.tiLeGoiY ? { tiLe: c.tiLeGoiY } : {}) })}>
          {(['cho', 'gop', 'tach'] as const).map((x) => <option key={x} value={x}>{T(`cap.${x}`)}</option>)}
        </select>
      ) },
  ];

  const nhomLoc = useMemo(() => [...new Map(dongs.filter((d) => d.dich !== 'khong').map((d) => [khoaNhom(d), d.dich === 'ccdc' ? `${T('ccdc')} › ${d.nhom}` : `${d.loai} › ${d.nhom}`])).entries()], [dongs]); // eslint-disable-line react-hooks/exhaustive-deps
  const soCanhBao = dongs.filter((d) => d.canhBao.length).length;
  const ten = (k: string) => k.split(':')[0]!;
  const soChan = new Set(chan.map(ten)).size;
  const tabs: (readonly [Tab, string])[] = dongs.length
    ? [['dong', T('tab.dong', { n: dongs.length })], ['cap', T('tab.cap', { n: caps.length })], ['ghi', T('tab.ghi')], ['lich', T('tab.lich')]]
    : [['dong', T('tab.dong', { n: 0 })], ['lich', T('tab.lich')]];
  const cotLich: GridColumn<PhieuCanTon>[] = [
    { key: 'docNo', header: T('lich.col.so'), type: 'code', width: 200, bold: true },
    { key: 'docDate', header: T('lich.col.ngay'), type: 'date', width: 110 },
    { key: 'branchCode', header: T('lich.col.chi_nhanh'), type: 'code', width: 100 },
    { key: 'kho', header: T('lich.col.kho'), type: 'code', width: 100 },
    { key: 'luc', header: T('lich.col.luc'), width: 160, value: (r) => (r.luc ? new Date(r.luc).toLocaleString('vi-VN') : '') },
    { key: 'status', header: T('lich.col.trang_thai'), width: 120, value: (r) => T(`lich.st.${r.status === 'posted' || r.status === 'cancelled' ? r.status : 'khac'}`) },
  ];
  const coDong = dongs.length > 0 && tab === 'dong';
  return (
    <div className="page">
      <PageHeader title={T('title')} code="TI17" subtitle={T('subtitle')} helpKey="nhap-ton-khoi-dau" />
      {/* [2026-12-21 09:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018: nút đọc tệp nằm trên thanh danh sách khuôn MH11 — thanh đầu trang bị ẩn khi thẻ khác có thanh thay đầu trang (khung.css) (đóng góp) */}
      <ThanhDanhSach huongDan="nhap-ton-khoi-dau" nhapExcel={dang ? undefined : () => setDoc(true)} bang={coDong ? nb : undefined}
        lamMoi={() => { void khoQ.refetch(); void giaQ.refetch(); void dvtQ.refetch(); void nhomQ.refetch(); void quyTac.refetch(); }}
        trai={dongs.length > 0 && soChan > 0 ? <button type="button" className="lk text-bad" onClick={() => setTab('ghi')}>{T('ghi.chua_xong', { n: soChan })}</button> : undefined}
        boLoc={coDong ? bl.boLoc(<>
          <Field label={T('loc.nhom')}>
            <select className="select input" value={bl.nhap.nhom} onChange={(e) => bl.dat('nhom', e.target.value)}>
              <option value="">{T('loc.tat_ca')}</option>{nhomLoc.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></Field>
          <Field label={T('loc.dich')}>
            <select className="select input" value={bl.nhap.dich} onChange={(e) => bl.dat('dich', e.target.value)}>
              <option value="">{T('loc.tat_ca')}</option>{DICH.map((x) => <option key={x} value={x}>{T(`dich.${x}`)}</option>)}
            </select></Field>
          <Field label={T('loc.tinh_trang')}>
            <select className="select input" value={bl.nhap.tinhTrang} onChange={(e) => bl.dat('tinhTrang', e.target.value)}>
              <option value="">{T('loc.tat_ca')}</option><option value="canh_bao">{T('loc.co_canh_bao')}</option><option value="chua_dvt">{T('loc.chua_dvt')}</option>
            </select></Field>
          <Field label={T('loc.tim')}><input className="input" placeholder={T('loc.tim_ph')} value={bl.nhap.tim} onChange={(e) => bl.dat('tim', e.target.value)} /></Field>
        </>) : undefined}
        chon={coDong ? { so: ch.so, boChon: ch.boChon, thaoTac: <>
          <select className="select input" aria-label={T('chon.dvt')} value="" onChange={(e) => e.target.value && datLo({ dvt: e.target.value })} style={{ width: 150 }}>
            <option value="">{T('chon.dvt')}</option>{dvts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select className="select input" aria-label={T('chon.dich')} value="" onChange={(e) => e.target.value && datLo({ dich: e.target.value as Dich })} style={{ width: 150 }}>
            <option value="">{T('chon.dich')}</option>{DICH.map((x) => <option key={x} value={x}>{T(`dich.${x}`)}</option>)}
          </select>
        </> } : undefined} />
      {quyTac.data?.rule === 'segmented' && <div className="alert alert-warn">{T('quy_tac.segmented')} <a href="/he-thong/cau-hinh">{T('quy_tac.link')}</a></div>}
      {doc && <NhapExcel loai={loaiTep} onClose={() => setDoc(false)} />}
      {dongs.length > 0 && (
          <KpiCards items={[
            { key: 'dong', label: T('kpi.dong'), value: dongs.length },
            { key: 'nhom', label: T('kpi.nhom_moi'), value: cay.tao.length, tone: 'info' },
            { key: 'cap', label: T('kpi.cap_cho'), value: caps.filter((c) => c.trangThai === 'cho').length, tone: 'warn' },
            { key: 'canh', label: T('kpi.canh_bao'), value: soCanhBao, tone: soCanhBao ? 'warn' : 'ok' },
            { key: 'gt', label: T('kpi.gia_tri'), value: kh.tongGiaTri },
          ]} />
      )}
          <div className="card">
            <TheDanhSach ds={tabs} chon={tab} onChon={setTab} />
            {tab === 'dong' && !dongs.length && <Empty text={T('trong')} />}
            {tab === 'dong' && dongs.length > 0 && (
              <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="nhap-ton-khoi-dau.dong" rows={hien} rowKey={(d) => d.ma} columns={[ch.cot, ...cot]}
                footerLabel={false} maxHeight="60vh" exportName="nhap-ton-khoi-dau" exportTitle={T('title')} />
            )}
            {tab === 'cap' && (
              <div className="card-body">
                <p className="muted">{T('cap.desc')}</p>
                <DataGrid gon storageKey="nhap-ton-khoi-dau.cap" rows={caps} rowKey={(c) => c.nho} columns={cotCap} footerLabel={false} maxHeight="55vh" />
              </div>
            )}
            {tab === 'ghi' && (
              <div className="card-body" style={{ display: 'grid', gap: 12 }}>
                <FormGrid>
                  <Field label={T('f.ngay')} hint={T('f.ngay_hint')}><NgayInput value={ngay} onChange={(e) => { setKq(null); setNgay(e.target.value); }} /></Field>
                  <Field label={T('f.kho_hang')}>
                    <select className="input" value={khoHang} onChange={(e) => setKhoHang(e.target.value)}><option value="">{T('chon_kho')}</option>{khos.map((k) => <option key={k.code} value={k.code}>{k.code} · {k.name} ({k.branchCode})</option>)}</select>
                  </Field>
                  <Field label={T('f.kho_ccdc')} hint={T('f.kho_ccdc_hint')}>
                    <select className="input" value={khoCcdc} onChange={(e) => setKhoCcdc(e.target.value)}><option value="">{T('f.kho_ccdc_same')}</option>{khos.map((k) => <option key={k.code} value={k.code}>{k.code} · {k.name} ({k.branchCode})</option>)}</select>
                  </Field>
                  <Field label={T('f.bang_gia')}>
                    <select className="input" value={bangGia} onChange={(e) => setBangGia(e.target.value)}><option value="">{T('chon_bang_gia')}</option><option value={KHONG_GIA}>{T('khong_gia')}</option>{bangs.map((b) => <option key={b.code} value={b.code}>{b.code} · {b.name}</option>)}</select>
                  </Field>
                </FormGrid>
                {chan.length > 0 && <div className="alert alert-warn">{T('chan.title')}: {[...new Set(chan.map(ten))].map((k) => T(`chan.${k}`, { n: chan.filter((x) => ten(x) === k).length })).join('; ')}</div>}
                {kh.lech.length > 0 && <div className="alert alert-warn">{T('cap.lech_ghi', { n: kh.lech.length, ma: kh.lech.slice(0, 5).join(', ') })}</div>}
                {dang && <p className="muted">{dang}</p>}
                <div className="row" style={{ gap: 8 }}>
                  <button type="button" className="btn btn-primary" disabled={chan.length > 0 || Boolean(dang)} onClick={() => setHoi(true)}>{T('ghi.button')}</button>
                  <button type="button" className="btn" disabled={!kq || Boolean(kq.loi) || !kh.giaVon.length || Boolean(dang)} title={T('gia_von.title')} onClick={() => void ghiGiaVon()}>{T('gia_von.button', { ky: ngay ? kyGiaVon(ngay) : '…' })}</button>
                </div>
                {kq && (
                  <div className={kq.loi || kq.loiHang.length ? 'alert alert-warn' : 'alert alert-ok'}>
                    {T('kq.tom_tat', { nhom: kq.nhom, hang: kq.hang, phieu: kq.phieuTon })}
                    {kq.loi && <ErrorBox error={kq.loi} />}
                    {kq.loiHang.length > 0 && <ul>{kq.loiHang.slice(0, 50).map((x) => <li key={x}>{x}</li>)}</ul>}
                  </div>
                )}
                {kqGiaVon && <p>{kqGiaVon}</p>}
              </div>
            )}
            {tab === 'lich' && (
              <div className="card-body">
                <p className="muted">{T('lich.desc')}</p>
                {lichQ.error ? <ErrorBox error={errorText(lichQ.error)} /> : (
                  <DataGrid gon storageKey="nhap-ton-khoi-dau.lich" rows={lichQ.data ?? []} rowKey={(r) => r.id} columns={cotLich} footerLabel={false} maxHeight="55vh"
                    emptyText={lichQ.isLoading ? T('lich.dang') : T('lich.trong')} onRowDoubleClick={setMoPhieu} />
                )}
              </div>
            )}
          </div>
      {moPhieu && <ChungTuKeToan docKey={moPhieu.docKey} title={moPhieu.docNo} onClose={() => setMoPhieu(null)} />}
      {hoi && (
        <Modal title={T('xac_nhan.title')} onClose={() => setHoi(false)}
          footer={<><button type="button" className="btn" onClick={() => setHoi(false)}>{T('xac_nhan.huy')}</button><button type="button" className="btn btn-primary" onClick={() => void ghi()}>{T('xac_nhan.ghi')}</button></>}>
          <p>{T('xac_nhan.noi_dung', { nhom: cay.tao.length, hang: kh.hang.length, ton: kh.ton.length, ngay: ngay.split('-').reverse().join('/'), kho: khoHang })}</p>
          <p className="muted">{T('xac_nhan.lai')}</p>
        </Modal>
      )}
    </div>
  );
}
