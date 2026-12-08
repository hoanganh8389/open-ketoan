// [2026-12-07 Nguyễn Văn Thủy] VD — MÀN RÀ SOÁT khi bấm "Lập chứng từ" ở MH22 (thay hộp chọn hình thức) (đóng góp)
/**
 * Trước khi ra phiếu nhập mua, mỗi hoá đơn đầu vào qua một bước rà soát:
 *  - HỢP ĐỒNG MUA của NCC (bắt buộc; mua lẻ = hồ sơ mua phát sinh) → cột GIÁ HỢP ĐỒNG và CHÊNH LỆCH với giá hoá đơn
 *    (đều là đơn giá trước thuế, trước chiết khấu) để theo dõi / đưa vào chiết khấu mua hàng.
 *  - MÃ HÀNG BÊN MÌNH bắt buộc mọi dòng (CCDC, dịch vụ cũng là mã hàng; loại hàng quyết mục đích gợi ý). Chọn / thêm nhanh /
 *    sửa mặt hàng (ĐVT) ngay tại dòng. Dòng "đã học" đổi được mã = HUẤN LUYỆN LẠI. Mỗi lần ghép / học lại = phiếu ghép mã
 *    (sổ chứng từ, có vòng duyệt — tạm tự duyệt) + nhật ký JSONL.
 *  - MỤC ĐÍCH MUA: một cho cả hoá đơn, ở đầu (gợi ý theo nhóm hàng / lần mua trước). [2026-12-08 02:30 PM Nguyễn Văn Thủy] bỏ mục đích từng dòng.
 *    Nhập kho → TK kho (ACC41). Không qua kho / dịch vụ → TK Nợ gợi ý theo mục đích, sửa được từng dòng.
 * Bấm Lập → PHIẾU NHẬP MUA điền sẵn, chưa ghi (hình thức mua, kho, thanh toán chọn trên phiếu).
 */
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { priceFor, type InvoiceLine, type ProductUnit } from '@bizcity/mua-hang-domain';
import { api } from '@/lib/api';
import { ErrorBox, Modal } from '@/components/ui';
import { matcher } from '@/components/DataGrid';
import { AccountPicker, ItemPicker } from '@/components/pickers';
import { purchaseApi, vnd as fmt } from '../du-lieu';
import { ChonHopDong } from '../hop-dong/ChonHopDong';
import type { InvoiceDetail } from './api';

const ProductEditor = lazy(() => import('@/features/catalog/ProductsPage').then((m) => ({ default: m.ProductEditor })));

export interface MucDichMua { code: string; name: string; direction: string; accountCode: string | null; isActive: boolean; toStock?: boolean; followUp?: string; requireItem?: boolean }
export interface DongChon { lineNo: number; sku: string; unit: string; moi: boolean; account?: string }
interface SanPham { sku: string; name: string; unit: string }
interface NhomMd { code: string; name: string; parentCode: string | null; isActive: boolean; isFixed?: boolean; purchasePurposeCode: string | null }
type Chon = Partial<DongChon> & { doi?: boolean };

const laMaTam = (s: string | null | undefined) => !s || s.startsWith('~');
/** Cột phụ — ẩn / hiện bằng nút "Cột" (nhớ theo máy). */
// [2026-12-08 09:30 AM Nguyễn Văn Thủy] VD — cột chính là ĐƠN GIÁ CHƯA THUẾ (để so giá hợp đồng); Thành tiền thành cột phụ, bật ở nút Cột;
//   thêm hàng lọc dưới tiêu đề như bảng chuẩn (chữ: chứa; số: >, <, =, a..b) (đóng góp)
const COT = [
  { k: 'sl', ten: 'SL / ĐVT NCC' }, { k: 'tt', ten: 'Thành tiền' }, { k: 'ghd', ten: 'Giá hợp đồng' }, { k: 'cl', ten: 'Chênh lệch' },
  { k: 'thue', ten: 'Thuế suất' }, { k: 'tk', ten: 'TK Nợ' },
] as const;
type CotK = typeof COT[number]['k'];
const COT_MAC_DINH: CotK[] = ['ghd', 'cl', 'tk'];
const COT_KHOA = new Set<string>(COT.map((c) => c.k));
const NHO_COT = 'ra-soat-hd-cot';

export function RaSoatLapChungTu({ d, mucDich, tkKho, dang, loi, onLap, onClose, dauTrang }: {
  d: InvoiceDetail; mucDich: MucDichMua[]; tkKho: string; dang: boolean; loi: string; dauTrang?: ReactNode;
  onLap: (dong: DongChon[], tenHienThi: 'minh' | 'ncc', contractCode: string, purposeCode: string) => void; onClose: () => void;
}) {
  const inv = d.invoice;
  const qc = useQueryClient();
  const ds = inv.lines.filter((l) => l.nccName || l.nccSku || l.amount);
  const [chon, setChon] = useState<Record<number, Chon>>({});
  const [ten, setTen] = useState<'minh' | 'ncc'>('minh');
  const [chiThieu, setChiThieu] = useState(false);
  const [hd, setHd] = useState('');
  const [daBam, setDaBam] = useState(false);
  const [moCot, setMoCot] = useState(false);
  const [suaSp, setSuaSp] = useState<{ sku: string; tab?: string } | null>(null);
  const [cot, setCot] = useState<Set<CotK>>(() => {
    try { const x = JSON.parse(localStorage.getItem(NHO_COT) ?? 'null') as CotK[] | null; return new Set((x ?? COT_MAC_DINH).filter((k) => COT_KHOA.has(k))); }
    catch { return new Set(COT_MAC_DINH); } // nuot-loi: cấu hình cột hỏng thì về mặc định
  });
  const doiCot = (k: CotK) => setCot((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); localStorage.setItem(NHO_COT, JSON.stringify([...n])); return n; });
  const co = (k: CotK) => cot.has(k);
  const md = (c: string) => mucDich.find((m) => m.code === c);
  const choMd = useMemo(() => mucDich.filter((m) => m.direction === 'purchase' && m.isActive), [mucDich]);
  // Mục đích mua của cả hoá đơn: gợi ý nhiều dòng nhất (nhóm hàng / lần mua trước), không có thì Hàng hoá.
  const goiYMd = (() => {
    const dem = new Map<string, number>();
    for (const g of d.goiYDong ?? []) if (g.code && md(g.code)) dem.set(g.code, (dem.get(g.code) ?? 0) + 1);
    return [...dem].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'MUA-HH';
  })();
  const [mdChon, setMdChon] = useState('');
  const mdPhieu = mdChon || goiYMd;
  const mP = md(mdPhieu);
  const ngoai = mP ? mP.toStock === false : false;
  const NHOM_MD: [string, (m: MucDichMua) => boolean][] = [
    ['Mua nhập kho (theo dõi tồn)', (m) => m.toStock !== false],
    ['Mua không qua kho', (m) => m.toStock === false && Boolean(m.followUp && m.followUp !== 'none')],
    ['Mua dịch vụ, chi phí', (m) => m.toStock === false && !(m.followUp && m.followUp !== 'none')],
  ];
  // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — thêm nhanh mã theo MỤC ĐÍCH MUA của dòng: nhóm hàng khai đúng mục đích đó (ưu tiên nhóm cố định) điền sẵn (đóng góp)
  const nhom = useQuery({ queryKey: ['item-classes', 'group'], staleTime: 300_000, queryFn: () => api.get<NhomMd[]>('/api/v1/item-classes/group') });
  const nhomTheoMd = (code: string): string | undefined => {
    const ds2 = (nhom.data ?? []).filter((g) => g.isActive && g.purchasePurposeCode === code);
    return (ds2.find((g) => g.isFixed) ?? ds2[0])?.code;
  };

  const dong = (l: InvoiceLine): DongChon => {
    const c = chon[l.lineNo] ?? {};
    const daCo = !laMaTam(l.sku);
    const sku = c.sku ?? (daCo ? l.sku! : '');
    const unit = c.unit || (sku === l.sku && daCo ? l.unit ?? l.nccUnit : '');
    const doiMa = Boolean(c.sku) && c.sku !== l.sku;
    const doiDvt = Boolean(c.unit) && c.unit !== l.unit;
    return {
      lineNo: l.lineNo, sku, unit, moi: Boolean(sku) && (doiMa || doiDvt || !daCo),
      ...(c.account ? { account: c.account } : {}),
    };
  };
  const tatCa = ds.map(dong);
  const skus = [...new Set(tatCa.map((x) => x.sku).filter(Boolean))];
  // ĐVT các mã (quy 1 ĐVT NCC = 1 ĐVT mình) + tên mã vừa chọn (mã đã ghép có sẵn ở d.tenMinh).
  const dvt = useQuery({
    queryKey: ['mua-hang', 'units', skus.join(',')], enabled: skus.length > 0, staleTime: 60_000,
    queryFn: () => api.get<Record<string, ProductUnit[]>>('/api/v1/purchase/units', { skus: skus.join(',') }),
  });
  const skuLa = skus.filter((s) => !d.tenMinh?.[s]);
  const sp = useQuery({
    queryKey: ['ra-soat', 'san-pham', skuLa.join(',')], enabled: skuLa.length > 0, staleTime: 60_000,
    queryFn: async () => Object.fromEntries(await Promise.all(skuLa.map(async (s) => [s, await api.get<SanPham>(`/api/v1/catalog/products/${encodeURIComponent(s)}`)] as const))) as Record<string, SanPham>,
  });
  const tenCua = (s: string) => sp.data?.[s]?.name ?? d.tenMinh?.[s]?.name ?? '';
  const dvtGoc = (s: string) => sp.data?.[s]?.unit ?? d.tenMinh?.[s]?.unit ?? '';
  // Giá mua theo NCC / hợp đồng (giá trước thuế, trước chiết khấu) — so với đơn giá hoá đơn.
  const gia = useQuery({ queryKey: ['mua-hang', 'supplier-products', inv.partnerCode], enabled: Boolean(inv.partnerCode), staleTime: 60_000,
    queryFn: () => purchaseApi.supplierProducts({ partnerCode: inv.partnerCode, withGeneral: true }) });
  const giaHd = (l: InvoiceLine, x: DongChon): number | null => {
    if (!x.sku || !gia.data) return null;
    const us = dvt.data?.[x.sku] ?? gia.data.units[x.sku] ?? [];
    const f = priceFor(gia.data.rows, { date: inv.date, partnerCode: inv.partnerCode, sku: x.sku, unit: x.unit || dvtGoc(x.sku), ...(hd ? { contractCode: hd } : {}) }, us);
    if (!f) return null;
    return f.row.priceIncludesVat && l.taxRate ? Math.round((f.price / (1 + l.taxRate / 100)) * 100) / 100 : f.price;
  };
  const chenh = (l: InvoiceLine, g: number | null) => (g === null || l.isGift ? null : Math.round((Number(l.price) - g) * Number(l.qty)));

  const thieu = tatCa.filter((x) => !x.sku);
  const sua = (lineNo: number, p: Chon) => setChon((s) => ({ ...s, [lineNo]: { ...s[lineNo], ...p } }));
  const chonMa = (lineNo: number, sku: string) => sua(lineNo, { sku, unit: '' });
  const [loc, setLoc] = useState<Record<string, string>>({});
  const oLoc = (k: string, so = false) => (
    <input size={1} className={`input${so ? ' num' : ''}`} style={{ width: '100%', height: 24, fontSize: 12, padding: '0 4px' }} placeholder={so ? '>, <, =…' : '🔍'}
      value={loc[k] ?? ''} onChange={(e) => setLoc((f) => ({ ...f, [k]: e.target.value }))} />
  );
  /** Giá trị từng cột để lọc. */
  const giaTri = (l: InvoiceLine, k: string): string | number | null => {
    const x = dong(l);
    switch (k) {
      case 'ten': return `${l.nccName} ${l.nccSku ?? ''}`;
      case 'sl': return Number(l.qty);
      case 'dg': return Number(l.price);
      case 'tt': return Number(l.amount);
      case 'thue': return l.taxRate;
      case 'ma': return x.sku ? `${x.sku} ${tenCua(x.sku)}` : '';
      case 'ghd': return giaHd(l, x);
      case 'cl': return chenh(l, giaHd(l, x));
      case 'tk': return ngoai ? x.account || mP?.accountCode || '' : tkKho;
      default: return null;
    }
  };
  const SO = new Set(['sl', 'dg', 'tt', 'thue', 'ghd', 'cl']);
  const dieuKien = Object.entries(loc).filter(([, v]) => v.trim()).map(([k, v]) => ({ k, ok: matcher(v, SO.has(k) ? 'number' : undefined) }));
  const hien = (chiThieu ? ds.filter((l) => !dong(l).sku) : ds).filter((l) => dieuKien.every((d2) => d2.ok(giaTri(l, d2.k))));
  const tongCl = ds.reduce((a, l) => a + (chenh(l, giaHd(l, dong(l))) ?? 0), 0);
  const thieuHd = !hd;
  const lap = () => { setDaBam(true); if (!thieu.length && !thieuHd) onLap(tatCa, ten, hd, mdPhieu); };
  const nSoCot = 4 + cot.size;

  return (
    <Modal title="Lập chứng từ từ hoá đơn" onClose={onClose} helpKey="mua-hang-hoa-don-ncc" wide
      footer={<>
        <span className={daBam && (thieu.length || thieuHd) ? 'mh-bad' : 'muted'} style={{ marginRight: 'auto' }}>
          {thieu.length ? `Còn ${thieu.length}/${ds.length} dòng chưa có mã hàng` : thieuHd ? 'Chưa chọn hợp đồng mua' : `${ds.length} dòng · ${fmt(inv.total)}`}
          {tongCl !== 0 && <> · Chênh lệch với giá HĐ: <b className={tongCl > 0 ? 'mh-bad' : 'mh-ok'}>{tongCl > 0 ? '+' : ''}{fmt(tongCl)}</b></>}
        </span>
        <button className="btn" onClick={onClose}>Huỷ</button>
        <button className="btn btn-primary" disabled={dang} title={dang ? 'Đang lập…' : undefined} onClick={lap}>{dang ? 'Đang lập…' : 'Lập phiếu nhập mua'}</button>
      </>}>
      <div className="full" style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        {/* Đầu: hoá đơn · hợp đồng (bắt buộc) · tên hàng lấy theo */}
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', marginBottom: 8, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 300px' }}>
            <div><b>{inv.sellerName || inv.partnerCode}</b></div>
            <div className="muted">HĐ {inv.no.replace(/^0+(?=\d)/, '')} · {inv.date.split('-').reverse().join('/')} · <b>{fmt(inv.total)}</b></div>
          </div>
          <div style={{ flex: '0 1 340px' }}>
            <div className="muted" style={{ fontSize: 12 }}>Hợp đồng mua <span className="mh-bad">*</span></div>
            <ChonHopDong partnerCode={inv.partnerCode} value={hd} onChange={setHd} docDate={inv.date} style={{ width: '100%' }} />
            {daBam && thieuHd && <div className="mh-bad" style={{ fontSize: 11.5 }}>Chọn hợp đồng, hoặc bấm Mua lẻ</div>}
          </div>
          <div style={{ flex: '0 0 auto' }}>
            <div className="muted" style={{ fontSize: 12 }}>Tên hàng trên phiếu</div>
            <label style={{ marginRight: 12 }}><input type="radio" checked={ten === 'minh'} onChange={() => setTen('minh')} /> Theo danh mục</label>
            <label><input type="radio" checked={ten === 'ncc'} onChange={() => setTen('ncc')} /> Theo hoá đơn</label>
          </div>
        </div>
        {loi && <ErrorBox error={loi} />}
        {dauTrang}
        {/* Thanh công cụ: áp nhanh mục đích · lọc · cột */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', position: 'relative' }}>
          <span><b>Mục đích mua</b></span>
          <select className="select input" style={{ width: 280 }} value={mdPhieu} title="Một mục đích cho cả hoá đơn — gợi ý tài khoản ngầm định (ACC41)" onChange={(e) => { setMdChon(e.target.value); setChon((s2) => Object.fromEntries(Object.entries(s2).map(([k, v2]) => [k, { ...v2, account: undefined }]))); }}>
            {!choMd.some((c) => c.code === mdPhieu) && <option value={mdPhieu}>{mdPhieu === 'MUA-HH' ? 'Hàng hóa' : mdPhieu}</option>}
            {NHOM_MD.map(([tenN, loc2]) => { const dsN = choMd.filter(loc2); return dsN.length ? <optgroup key={tenN} label={tenN}>{dsN.map((c) => <option key={c.code} value={c.code}>{c.name}{!c.toStock && c.accountCode ? ` (Nợ ${c.accountCode})` : ''}</option>)}</optgroup> : null; })}
          </select>
          <span className="muted" style={{ fontSize: 12 }}>{ngoai ? 'Không qua kho — không phân kho, TK Nợ sửa được từng dòng' : 'Nhập kho — chọn phân kho trên phiếu'}{!mdChon && goiYMd !== 'MUA-HH' ? ' · gợi ý theo nhóm hàng / lần mua trước' : ''}</span>
          <label className="muted" style={{ marginLeft: 'auto' }}><input type="checkbox" checked={chiThieu} onChange={(e) => setChiThieu(e.target.checked)} /> Chỉ dòng chưa có mã</label>
          <button type="button" className="btn btn-sm" title="Ẩn / hiện cột" onClick={() => setMoCot((v) => !v)}>Cột</button>
          {moCot && (
            <div className="card" style={{ position: 'absolute', right: 0, top: 32, zIndex: 5, padding: 8, minWidth: 180, background: 'var(--bg, #fff)', boxShadow: '0 4px 14px rgba(0,0,0,.15)' }}>
              {COT.map((c) => <label key={c.k} style={{ display: 'block', padding: '2px 0' }}><input type="checkbox" checked={co(c.k)} onChange={() => doiCot(c.k)} /> {c.ten}</label>)}
            </div>
          )}
        </div>
        <div style={{ maxHeight: '56vh', overflow: 'auto' }}>
          <table className="mh-mini" style={{ width: '100%' }}>
            <thead><tr>
              <th>#</th><th>Hàng trên hoá đơn</th>
              {co('sl') && <th className="num">SL</th>}
              <th className="num" title="Đơn giá trên hoá đơn — chưa thuế GTGT, trước chiết khấu">Đơn giá chưa thuế</th>
              {co('tt') && <th className="num" title="Thành tiền trên hoá đơn — chưa thuế GTGT">Thành tiền</th>}
              {co('thue') && <th className="num">Thuế</th>}
              <th>Mã hàng bên mình</th>
              {co('ghd') && <th className="num" title="Đơn giá theo hợp đồng / bảng giá NCC — trước thuế, trước chiết khấu, theo ĐVT bên mình">Giá HĐ</th>}
              {co('cl') && <th className="num" title="(Đơn giá hoá đơn − Giá HĐ) × SL. Dương = mua đắt hơn hợp đồng">Chênh lệch</th>}
              {co('tk') && <th title={ngoai ? 'Gợi ý theo mục đích mua — sửa được từng dòng' : 'Nhập kho: TK kho theo Tài khoản ngầm định (ACC41)'}>TK Nợ</th>}
            </tr>
            <tr className="ra-soat-loc">
              <th />
              <th>{oLoc('ten')}</th>
              {co('sl') && <th>{oLoc('sl', true)}</th>}
              <th>{oLoc('dg', true)}</th>
              {co('tt') && <th>{oLoc('tt', true)}</th>}
              {co('thue') && <th>{oLoc('thue', true)}</th>}
              <th>{oLoc('ma')}</th>
              {co('ghd') && <th>{oLoc('ghd', true)}</th>}
              {co('cl') && <th>{oLoc('cl', true)}</th>}
              {co('tk') && <th>{oLoc('tk')}</th>}
            </tr></thead>
            <tbody>
              {hien.map((l) => {
                const x = dong(l);
                const c = chon[l.lineNo] ?? {};
                const daHoc = !laMaTam(l.sku) && !c.doi && (!c.sku || c.sku === l.sku);
                const us = x.sku ? dvt.data?.[x.sku] ?? [] : [];
                const gh = giaHd(l, x);
                const cl = chenh(l, gh);
                const tenM = x.sku ? tenCua(x.sku) : '';
                return (
                  <tr key={l.lineNo}>
                    <td>{l.lineNo}</td>
                    <td style={{ minWidth: 220 }}>{l.nccName}{l.isGift && <span className="badge badge-gray" style={{ marginLeft: 4 }}>KM</span>}
                      <div className="muted" style={{ fontSize: 11 }}>{[l.nccSku, co('sl') ? '' : `${l.qty} ${l.nccUnit}`].filter(Boolean).join(' · ')}</div></td>
                    {co('sl') && <td className="num">{l.qty} {l.nccUnit}</td>}
                    <td className="num"><b>{fmt(l.price)}</b></td>
                    {co('tt') && <td className="num">{fmt(l.amount)}</td>}
                    {co('thue') && <td className="num">{l.taxRate === null ? '—' : `${l.taxRate}%`}</td>}
                    <td style={{ minWidth: 250, ...(x.sku ? {} : { boxShadow: 'inset 3px 0 0 var(--bad, #d33)' }) }}>
                      {daHoc
                        ? <div><span className="mono">{l.sku}</span> <span className="badge badge-ok" style={{ fontSize: 10 }} title="Hoá đơn của NCC này tự nhận mã">đã học</span>{' '}
                          <button type="button" className="ct-link" style={{ fontSize: 11 }} title="Huấn luyện lại: chọn mã khác cho hàng này của NCC" onClick={() => sua(l.lineNo, { doi: true })}>Đổi mã</button></div>
                        : <>
                          <ItemPicker canAdd hideName={false} value={x.sku} placeholder="Chọn mã / + thêm"
                            addInitial={{ name: l.nccName, unit: l.nccUnit, ...(nhomTheoMd(mdPhieu) ? { groupCode: nhomTheoMd(mdPhieu) } : {}), ...(l.taxRate !== null ? { taxRate: l.taxRate } : {}), ncc: { partnerCode: inv.partnerCode, unit: l.nccUnit, price: l.price || null, validFrom: inv.date, nccSku: l.nccSku } }}
                            onChange={(s) => void chonMa(l.lineNo, s)} style={{ width: 230 }} />
                          {!x.sku && l.candidates?.[0] && l.candidates[0].score >= 0.6 && <button type="button" className="ct-link" style={{ fontSize: 11 }} title={`Giống ${Math.round(l.candidates[0].score * 100)}% — ${l.candidates[0].why}`}
                            onClick={() => void chonMa(l.lineNo, l.candidates![0]!.sku)}>Gợi ý: {l.candidates[0].sku} {l.candidates[0].name}</button>}
                          {c.doi && <button type="button" className="ct-link" style={{ fontSize: 11, marginLeft: 6 }} onClick={() => setChon((s) => ({ ...s, [l.lineNo]: { ...s[l.lineNo], doi: false, sku: undefined, unit: undefined } }))}>Giữ mã cũ</button>}
                        </>}
                      {x.sku && <div style={{ fontSize: 11.5 }}>
                        {tenM && <span title="Tên bên mình">{tenM}</span>}{' '}
                        <button type="button" className="ct-link" style={{ fontSize: 11 }} title="Mở mặt hàng để sửa tên, ĐVT, loại hàng" onClick={() => setSuaSp({ sku: x.sku })}>Sửa</button>
                      </div>}
                      {x.sku && <div className="muted" style={{ fontSize: 11 }}>1 {l.nccUnit} ={' '}
                        <select className="select input" style={{ width: 'auto', height: 22, fontSize: 11 }}
                          value={x.unit || us.find((u) => u.unit.toLowerCase() === l.nccUnit.toLowerCase())?.unit || dvtGoc(x.sku)}
                          onChange={(e) => (e.target.value === '+' ? setSuaSp({ sku: x.sku, tab: 'units' }) : sua(l.lineNo, { sku: x.sku, unit: e.target.value }))}>
                          {(us.length ? us : [{ unit: dvtGoc(x.sku) || l.nccUnit, ratio: 1 }]).map((u) => <option key={u.unit} value={u.unit}>1 {u.unit}{u.ratio && u.ratio !== 1 ? ` (${u.ratio} ${dvtGoc(x.sku)})` : ''}</option>)}
                          <option value="+">+ Thêm / sửa ĐVT…</option>
                        </select></div>}
                    </td>
                    {co('ghd') && <td className="num">{gh === null ? <span className="muted" title={x.sku ? 'Hợp đồng / bảng giá chưa có giá mã này' : 'Chọn mã trước'}>—</span> : fmt(gh)}</td>}
                    {co('cl') && <td className={`num ${cl ? (cl > 0 ? 'mh-bad' : 'mh-ok') : ''}`}>{cl === null ? '' : cl === 0 ? '0' : `${cl > 0 ? '+' : ''}${fmt(cl)}`}</td>}
                    {co('tk') && <td style={{ width: 120 }}>{ngoai
                      ? <AccountPicker postingOnly value={x.account ?? mP?.accountCode ?? ''} onChange={(a) => sua(l.lineNo, { account: a || undefined })} style={{ width: 110 }} />
                      : <span className="mono" title="Nhập kho: TK kho theo Tài khoản ngầm định (ACC41)">{tkKho}</span>}</td>}
                  </tr>
                );
              })}
              {!hien.length && <tr><td colSpan={nSoCot} className="muted" style={{ textAlign: 'center' }}>Mọi dòng đã có mã hàng</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {suaSp && (
        <Suspense fallback={null}>
          <ProductEditor sku={suaSp.sku} startEditing {...(suaSp.tab ? { startTab: suaSp.tab } : {})} onClose={() => setSuaSp(null)}
            onSaved={() => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'units'] }); void qc.invalidateQueries({ queryKey: ['ra-soat', 'san-pham'] }); }} />
        </Suspense>
      )}
    </Modal>
  );
}
