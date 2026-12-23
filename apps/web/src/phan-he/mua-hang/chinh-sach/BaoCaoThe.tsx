// [2026-12-16 Nguyễn Văn Thủy] CSTM — thẻ BÁO CÁO của MH04: một bảng, đổi cách gom (NCC · loại · hợp đồng · cách hạch toán · từng chính sách),
//   lọc trong / ngoài hợp đồng; bảng chung nên có Xuất Excel, chọn cột, lọc từng cột. Thay bốn thẻ tổng hợp cũ (đóng góp)
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CS_INFO, CS_LIST, KT_LIST, KT_NAME, csOf, giftItemsOf, ktOf, scopeBranches, type CsCode, type KtCode, type Policy } from '@bizcity/mua-hang-domain';
import { ItemPicker, PartnerPicker } from '@/components/pickers';
import { NgayInput } from '@/components/NgayInput';
import { OChiNhanh, ONhom } from '@/components/ThanhLocChuan';
import { DataGrid, type Column } from '@/components/DataGrid';
import { purchaseApi, useNames } from '../du-lieu';
import { duongChiTietCs } from './NutThemCs';
import { mucHoTro, type GiaTri } from './gia-tri';
import { TEN_TRANG_THAI, type TrangThaiCs } from './trang-thai';
import { hieuLuc, loaiText } from './loai-text';
import { num } from '@/lib/format';

// [2026-12-16 08:30 PM Nguyễn Văn Thủy] CSTM — thẻ Báo cáo theo mockup 06: bộ lọc tìm kiếm, tổng quan theo điều kiện lọc, 5 thẻ con (đóng góp)
export type KieuBc = 'ds' | 'ncc' | 'nhom' | 'kt' | 'tung';
export const KIEU_BC: [KieuBc, string][] = [['ds', 'Danh sách chính sách'], ['ncc', 'Tổng hợp theo nhà cung cấp'], ['nhom', 'Tổng hợp theo nhóm chính sách'], ['kt', 'Tổng hợp theo tính chất KT (KT00 – KT07)'], ['tung', 'Chi tiết giá trị hỗ trợ dự kiến']];
export type Nguon = '' | 'trong' | 'ngoai';
/** Cột chữ dài (className cs-cat) không tự vẽ ô: cắt gọn, rê chuột hiện đủ. */
export const catGon = <T,>(cols: Column<T>[]): Column<T>[] => cols.map((c) => (c.className?.startsWith('cs-cat') && !c.render ? { ...c, render: (r: T) => { const v = String((c.value ? c.value(r) : (r as Record<string, unknown>)[c.key]) ?? ''); return <span title={v}>{v}</span>; } } : c));
export const NGUON: [Nguon, string][] = [['', 'Tất cả'], ['trong', 'Trong HĐ'], ['ngoai', 'Ngoài HĐ']];
export const dungNguon = (p: Policy, n: Nguon) => !n || (n === 'trong') === Boolean(p.scope.contractCode);

type Gi = (p: Policy) => GiaTri; type St = (p: Policy) => TrangThaiCs;
interface Gom { k: string; ten: string; phu: string; n: number; dang: number; het: number; duKien: number; thieu: number; nhap: number; daHT: number; conLai: number }
const nhapCua = (v: GiaTri) => v.chungTu.filter((c) => !c.posted).reduce((s, c) => s + c.amount, 0);
const CAO = 'max(320px, calc(100vh - 330px))';

/** Bảng gom theo một tiêu chí — dùng cho thẻ Báo cáo. */
export function BangGom({ rows, kieu, g, st, onPick }: { rows: Policy[]; kieu: 'ncc' | 'loai' | 'nhom' | 'hop-dong' | 'kt'; g: Gi; st: St; onPick: (k: string) => void }) {
  const names = useNames();
  const hd = useQuery({ queryKey: ['mua-hang', 'contracts', ''], queryFn: () => purchaseApi.contracts(), staleTime: 60_000, enabled: kieu === 'hop-dong' }).data;
  const ds = useMemo(() => {
    const khoa = (p: Policy) => (kieu === 'ncc' ? p.scope.partnerCode ?? '' : kieu === 'loai' ? csOf(p) : kieu === 'nhom' ? CS_INFO[csOf(p)].group : kieu === 'hop-dong' ? p.scope.contractCode ?? '' : ktOf(p));
    const m = new Map<string, Policy[]>(); for (const p of rows) m.set(khoa(p), [...(m.get(khoa(p)) ?? []), p]);
    return [...m].map(([k, ps]): Gom => {
      const v = ps.map(g); const c = hd?.find((x) => x.code === k);
      const ten = kieu === 'ncc' ? (k ? names.partnerName(k) || k : 'Mọi nhà cung cấp') : kieu === 'loai' ? CS_INFO[k as CsCode].name : kieu === 'hop-dong' ? (k ? `${k}${c?.name ? ` · ${c.name}` : ''}` : 'Ngoài hợp đồng') : kieu === 'kt' ? KT_NAME[k as KtCode] : k;
      return { k, ten, phu: kieu === 'hop-dong' ? (k ? c?.partnerName ?? names.partnerName(ps[0]!.scope.partnerCode ?? '') : '') : kieu === 'loai' ? CS_INFO[k as CsCode].group : k,
        n: ps.length, dang: ps.filter((p) => st(p) === 'active').length, het: ps.filter((p) => st(p) === 'expired').length, duKien: v.reduce((s, x) => s + (x.duKien ?? 0), 0), thieu: v.filter((x) => x.duKien === null).length,
        nhap: v.reduce((s, x) => s + nhapCua(x), 0), daHT: v.reduce((s, x) => s + x.daHachToan, 0), conLai: v.reduce((s, x) => s + Math.max(0, x.conLai ?? 0), 0) };
    }).sort((a, b) => b.duKien - a.duKien || b.n - a.n);
  }, [rows, kieu, hd, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const dau = { ncc: 'Nhà cung cấp', loai: 'Loại chính sách', nhom: 'Nhóm chính sách', 'hop-dong': 'Hợp đồng', kt: 'Cách hạch toán' }[kieu];
  const cols: Column<Gom>[] = [
    { key: 'ten', header: dau, width: 320, render: (x) => <button className="cstm-ma" title="Xem các chính sách" onClick={() => onPick(x.k)}>{x.ten}</button> },
    { key: 'phu', header: kieu === 'hop-dong' ? 'Nhà cung cấp' : kieu === 'loai' ? 'Nhóm' : 'Mã', width: 170, hidden: kieu !== 'hop-dong' },
    { key: 'n', header: 'Chính sách', type: 'number', sum: true, width: 95 },
    { key: 'dang', header: 'Đang hiệu lực', type: 'number', sum: true, width: 110 },
    { key: 'het', header: 'Đã hết hiệu lực', type: 'number', sum: true, width: 115, hidden: true },
    { key: 'duKien', header: 'Dự kiến (₫)', type: 'money', sum: true, width: 135 },
    { key: 'nhap', header: 'Chờ ghi sổ (₫)', type: 'money', sum: true, width: 125 },
    { key: 'daHT', header: 'Đã hạch toán (₫)', type: 'money', sum: true, width: 140 },
    { key: 'conLai', header: 'Còn phải trả (₫)', type: 'money', sum: true, width: 140 },
    { key: 'pt', header: 'Tiến độ (%)', type: 'number', width: 130, value: (x) => (x.duKien ? Math.round((x.daHT / x.duKien) * 100) : null), render: (x) => (x.duKien ? <TienDo v={(x.daHT / x.duKien) * 100} /> : null) },
    { key: 'thieu', header: 'Chưa ước tính', type: 'number', sum: true, width: 110, hidden: true },
  ];
  return <DataGrid key={kieu} rows={ds} columns={cols} rowKey={(x) => x.k || '-'} storageKey={`mh04.bc.${kieu}`} exportName={`chinh-sach-theo-${kieu}`} exportTitle={`TỔNG HỢP CHÍNH SÁCH THEO ${dau.toUpperCase()}`}
    onRowDoubleClick={(x) => onPick(x.k)} emptyText="Không có chính sách khớp điều kiện." maxHeight={CAO} />;
}
export const TienDo = ({ v }: { v: number }) => <span className="cs-td"><i><b style={{ width: `${Math.max(0, Math.min(100, v))}%` }} /></i>{Math.round(v)}%</span>;

function BangTung({ rows, g, st }: { rows: Policy[]; g: Gi; st: St }) {
  const names = useNames(); const navigate = useNavigate();
  const tinhTrang = (p: Policy) => { const v = g(p); const kt = ktOf(p); return kt === 'KT00' ? 'Chưa phân loại' : kt === 'KT07' ? 'Chỉ theo dõi' : nhapCua(v) ? 'Chờ ghi sổ' : v.conLai !== null && v.conLai <= 0 ? 'Đã đủ' : v.duKien === null ? 'Chưa ước tính' : 'Chờ chứng từ'; };
  const cols: Column<Policy>[] = [
    { key: 'code', header: 'Mã', width: 150, render: (p) => <Link className="cstm-ma" to={duongChiTietCs(p)}>{p.code}</Link> },
    { key: 'name', header: 'Tên chính sách', width: 260 },
    { key: 'ncc', header: 'Nhà cung cấp', width: 190, value: (p) => (p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) : 'Mọi NCC') },
    { key: 'loai', header: 'Loại', width: 150, value: loaiText },
    { key: 'hd', header: 'Hợp đồng', width: 120, value: (p) => p.scope.contractCode ?? '' },
    { key: 'muc', header: 'Mức hưởng', width: 110, value: mucHoTro, hidden: true },
    { key: 'hl', header: 'Hiệu lực', width: 170, value: hieuLuc, hidden: true },
    { key: 'st', header: 'Trạng thái', width: 120, value: (p) => TEN_TRANG_THAI[st(p)], hidden: true },
    { key: 'dk', header: 'Dự kiến (₫)', type: 'money', sum: true, width: 125, value: (p) => g(p).duKien },
    { key: 'nhap', header: 'Chờ ghi sổ (₫)', type: 'money', sum: true, width: 120, value: (p) => nhapCua(g(p)) },
    { key: 'ht', header: 'Đã hạch toán (₫)', type: 'money', sum: true, width: 130, value: (p) => g(p).daHachToan },
    { key: 'cl', header: 'Còn phải trả (₫)', type: 'money', sum: true, width: 130, value: (p) => g(p).conLai },
    { key: 'tt', header: 'Tình trạng', width: 120, value: tinhTrang },
  ];
  return <DataGrid rows={rows} columns={cols} rowKey={(p) => p.id} storageKey="mh04.bc.tung" exportName="doi-chieu-chinh-sach" exportTitle="ĐỐI CHIẾU DỰ KIẾN VÀ ĐÃ HẠCH TOÁN THEO CHÍNH SÁCH"
    onRowDoubleClick={(p) => navigate(duongChiTietCs(p))} emptyText="Không có chính sách khớp điều kiện." maxHeight={CAO} />;
}

const KHAC: [string, string][] = [['/mua-hang/chi-tiet-chinh-sach', 'Từng dòng ưu đãi'], ['/mua-hang/chinh-sach-theo-hop-dong', 'Theo hợp đồng'], ['/mua-hang/thuc-hien-chinh-sach', 'Tình hình thực hiện'], ['/mua-hang/so-sanh-chinh-sach', 'So sánh chính sách']];
export interface LocBc { ncc: string; kt: string; nhom: string; tt: string; tim: string; loai: string; cn: string; tu: string; den: string; sku: string; nhomHang: string }
// [2026-12-22 03:35 PM Võ Hoàng] S047-19 — ô lọc chọn ghi vào khoá theo mã ô (kt / nhom / tt / loai), không suy từ nhãn đang hiện (đóng góp)
/** Ô lọc dạng chọn của báo cáo: mã ô = trường của bộ lọc. */
export type OLocBc = 'kt' | 'nhom' | 'tt' | 'loai';
/** Phần bộ lọc đổi khi chọn ở ô `khoa`. */
export const datOLoc = (khoa: OLocBc, v: string): Partial<LocBc> => ({ [khoa]: v });
const LOC0: LocBc = { ncc: '', kt: '', nhom: '', tt: '', tim: '', loai: '', cn: '', tu: '', den: '', sku: '', nhomHang: '' };
type Rr = Record<string, unknown>;
/** [2026-12-16 09:00 PM Nguyễn Văn Thủy] CSTM — chính sách có nêu mặt hàng này (phạm vi, dòng chiết khấu theo mã, mức hỗ trợ, mua – tặng) hoặc nhãn hàng của nó (đóng góp) */
function neuHang(p: Policy, sku: string, nhan: string | null): boolean {
  const r = (p.rule ?? {}) as Rr; const arr = (k: string) => ((r[k] as Rr[] | undefined) ?? []);
  if (p.scope.sku === sku || (nhan && p.scope.brandCode === nhan)) return true;
  if ([...arr('items'), ...arr('rates')].some((x) => x.sku === sku)) return true;
  return p.kind === 'promo_gift' && giftItemsOf({ rule: r, scope: p.scope ?? {} }).some((i) => i.sku === sku || i.giftSku === sku);
}
/** Chính sách có nêu nhóm hàng này (mức hỗ trợ / dòng theo nhóm). */
const neuNhom = (p: Policy, nhom: string[]) => { const r = (p.rule ?? {}) as Rr; const sc = p.scope as { groupCodes?: string[] }; return nhom.includes(String(r.nhom ?? '')) || (sc.groupCodes ?? []).some((g) => nhom.includes(g)) || [...((r.items as Rr[] | undefined) ?? []), ...((r.rates as Rr[] | undefined) ?? [])].some((x) => nhom.includes(String(x.nhom ?? ''))); };
const NHOM_CS = [...new Set(CS_LIST.map((c) => c.group))];
const congNgay = (d: string, n: number) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

/** Danh sách chính sách của thẻ Báo cáo — cột như mockup 06. */
function BangDs({ rows, g, st }: { rows: Policy[]; g: Gi; st: St }) {
  const names = useNames(); const navigate = useNavigate();
  const cols: Column<Policy>[] = [
    { key: 'code', header: 'Mã chính sách', width: 150, render: (p) => <Link className="cstm-ma" to={duongChiTietCs(p)}>{p.code}</Link> },
    { key: 'name', header: 'Tên chính sách', width: 260, className: 'cs-cat' },
    { key: 'ncc', header: 'Nhà cung cấp', width: 190, className: 'cs-cat', value: (p) => (p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) : 'Mọi NCC') },
    { key: 'nhom', header: 'Nhóm chính sách', width: 140, value: (p) => CS_INFO[csOf(p)].group },
    { key: 'kt', header: 'Tính chất KT', width: 100, value: (p) => ktOf(p), render: (p) => <span title={KT_NAME[ktOf(p)]}>{ktOf(p)}</span> },
    { key: 'loai', header: 'Loại chính sách', width: 170, className: 'cs-cat', value: loaiText },
    { key: 'tu', header: 'Hiệu lực từ', type: 'date', width: 105, value: (p) => p.validFrom ?? '' },
    { key: 'den', header: 'Hiệu lực đến', type: 'date', width: 105, value: (p) => p.validTo ?? '' },
    { key: 'st', header: 'Tình trạng', width: 130, value: (p) => TEN_TRANG_THAI[st(p)] },
    { key: 'dk', header: 'Giá trị hỗ trợ dự kiến (₫)', type: 'money', sum: true, width: 160, value: (p) => g(p).duKien },
  ];
  return <DataGrid rows={rows} columns={catGon(cols)} rowKey={(p) => p.id} storageKey="mh04.bc.ds" exportName="bao-cao-chinh-sach-ncc" exportTitle="BÁO CÁO CHÍNH SÁCH THƯƠNG MẠI NHÀ CUNG CẤP"
    onRowDoubleClick={(p) => navigate(duongChiTietCs(p))} emptyText="Không có chính sách khớp điều kiện lọc." maxHeight={CAO} />;
}

export function BaoCaoThe({ rows, g, st, kieu, setKieu, nguon, setNguon }: { rows: Policy[]; g: Gi; st: St; kieu: KieuBc; setKieu: (k: KieuBc) => void; nguon: Nguon; setNguon: (n: Nguon) => void; onPick?: (kieu: KieuBc, k: string) => void }) {
  const names = useNames();
  const [loc, setLoc] = useState<LocBc>(LOC0); const [an, setAn] = useState(false);
  const dat = (x: Partial<LocBc>) => setLoc((c) => ({ ...c, ...x }));
  const hangQ = useQuery({ queryKey: ['mua-hang', 'nhan-cua-ma', loc.sku], enabled: Boolean(loc.sku), staleTime: 300_000, queryFn: () => purchaseApi.lookupProducts([loc.sku]) });
  const nhanCuaMa = hangQ.data?.[0]?.brandCode ?? null;
  const ds = useMemo(() => {
    const q = loc.tim.trim().toLowerCase(); const cn = loc.cn && loc.cn !== '-' ? loc.cn.split(',') : loc.cn === '-' ? [] : null;
    return rows.filter((p) => {
      if (!dungNguon(p, nguon) || ['draft', 'pending', 'rejected'].includes(st(p))) return false;
      if (loc.ncc && p.scope.partnerCode !== loc.ncc) return false;
      if (loc.kt && ktOf(p) !== loc.kt) return false;
      if (loc.nhom && CS_INFO[csOf(p)].group !== loc.nhom) return false;
      if (loc.loai && csOf(p) !== loc.loai) return false;
      if (loc.tt && st(p) !== loc.tt) return false;
      // kỳ hiệu lực: chính sách có hiệu lực giao với khoảng đã chọn
      if (loc.tu && p.validTo && p.validTo < loc.tu) return false;
      if (loc.den && p.validFrom && p.validFrom > loc.den) return false;
      if (cn) { const b = scopeBranches(p.scope); if (b.length && !b.some((x) => cn.includes(x))) return false; }
      if (loc.sku && !neuHang(p, loc.sku, nhanCuaMa)) return false;
      if (loc.nhomHang && !neuNhom(p, loc.nhomHang.split(','))) return false;
      if (q && !`${p.code} ${p.name} ${p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) : ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, nguon, loc, names, nhanCuaMa]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const so = { tong: ds.length, dang: ds.filter((p) => st(p) === 'active').length, sap: ds.filter((p) => st(p) === 'upcoming' && (!p.validFrom || p.validFrom <= congNgay(now, 7))).length,
    dung: ds.filter((p) => st(p) === 'off').length, het: ds.filter((p) => st(p) === 'expired').length, gt: ds.reduce((t, p) => t + (g(p).duKien ?? 0), 0) };
  const chon = (khoa: OLocBc, k: string, v: string, ds0: [string, string][], tatCa: string) => <label className="cs-bc-o"><span>{k}</span><select className="input" value={v} onChange={(e) => dat(datOLoc(khoa, e.target.value))}><option value="">{tatCa}</option>{ds0.map(([a, l]) => <option key={a} value={a}>{l}</option>)}</select></label>;
  const pick = (kieu0: KieuBc, k: string) => { if (kieu0 === 'ncc') dat({ ncc: k }); else if (kieu0 === 'nhom') dat({ nhom: k }); else if (kieu0 === 'kt') dat({ kt: k }); setKieu('ds'); };
  return <>
    <div className="cs-bc-loc">
      <div className="cs-bc-loc-dau"><b>Bộ lọc tìm kiếm</b><span style={{ flex: 1 }} /><button type="button" className="ss-link cs-link" onClick={() => setLoc(LOC0)}>Đặt lại</button><button type="button" className="ss-link cs-link" onClick={() => setAn(!an)}>{an ? 'Hiện bộ lọc' : 'Ẩn bộ lọc'}</button></div>
      {!an && <div className="cs-bc-luoi">
        <label className="cs-bc-o"><span>Nhà cung cấp</span><PartnerPicker kind="supplier" value={loc.ncc} onChange={(v) => dat({ ncc: v })} placeholder="Mọi nhà cung cấp" /></label>
        {chon('kt', 'Tính chất kế toán', loc.kt, KT_LIST.map((k) => [k.code, `${k.code} – ${k.name}`]), 'KT00 – KT07 (tất cả)')}
        <label className="cs-bc-o"><span>Hiệu lực từ ngày</span><NgayInput className="input" value={loc.tu} onValueChange={(v) => dat({ tu: v })} aria-label="Từ ngày" /></label>
        <label className="cs-bc-o"><span>Đến ngày</span><NgayInput className="input" value={loc.den} onValueChange={(v) => dat({ den: v })} aria-label="Đến ngày" /></label>
        {chon('nhom', 'Nhóm chính sách', loc.nhom, NHOM_CS.map((x) => [x, x]), 'Mọi nhóm chính sách')}
        {chon('tt', 'Tình trạng', loc.tt, (['active', 'upcoming', 'off', 'expired'] as TrangThaiCs[]).map((x) => [x, TEN_TRANG_THAI[x]]), 'Tất cả')}
        <label className="cs-bc-o cs-bc-rong"><span>Từ khoá</span><input className="input" value={loc.tim} onChange={(e) => dat({ tim: e.target.value })} placeholder="Tên chính sách, mã chính sách, nhà cung cấp…" /></label>
        {chon('loai', 'Loại chính sách (chi tiết)', loc.loai, CS_LIST.map((c) => [c.code, `${c.code} · ${c.name}`]), 'Mọi loại chính sách')}
        <label className="cs-bc-o" title="Chính sách có nêu mã này: phạm vi, chiết khấu theo mã, mức hỗ trợ, mua – tặng, hoặc nhãn hàng của mã"><span>Sản phẩm</span><ItemPicker value={loc.sku} onChange={(v) => dat({ sku: v })} placeholder="Mọi mặt hàng" /></label>
        <label className="cs-bc-o" title="Chính sách có mức / dòng tính theo nhóm hàng này"><span>Nhóm hàng</span><ONhom nguon={{ value: loc.nhomHang, onChange: (v) => dat({ nhomHang: v }) }} /></label>
        <label className="cs-bc-o"><span>Đơn vị áp dụng</span><OChiNhanh nguon={{ value: loc.cn, onChange: (v) => dat({ cn: v }) }} /></label>
        <label className="cs-bc-o"><span>Nguồn</span><Doan ds={NGUON} chon={nguon} onChon={setNguon} /></label>
      </div>}
    </div>
    <div className="cs-bc-tq">
      <div><span>Tổng số chính sách</span><b>{so.tong}</b></div>
      <div className="ok"><span>Đang hiệu lực</span><b>{so.dang}</b></div>
      <div className="sap"><span>Sắp có hiệu lực (≤ 7 ngày)</span><b>{so.sap}</b></div>
      <div className="dung"><span>Tạm dừng</span><b>{so.dung}</b></div>
      <div className="het"><span>Hết hiệu lực</span><b>{so.het}</b></div>
      <div className="gt"><span>Giá trị hỗ trợ dự kiến</span><b>{num(so.gt)} ₫</b></div>
    </div>
    <div className="cs-thanh-loc"><Doan ds={KIEU_BC} chon={kieu} onChon={setKieu} /><span style={{ flex: 1 }} /><button type="button" className="btn btn-sm" onClick={() => window.print()} title="In báo cáo hoặc chọn Lưu thành PDF ở hộp in">Xuất PDF / In</button></div>
    {kieu === 'ds' ? <BangDs rows={ds} g={g} st={st} /> : kieu === 'tung' ? <BangTung rows={ds} g={g} st={st} /> : <BangGom rows={ds} kieu={kieu} g={g} st={st} onPick={(k) => pick(kieu, k)} />}
    <div className="cs-bc-khac">Báo cáo khác: {KHAC.map(([to, l], i) => <span key={to}>{i ? ' · ' : ''}<Link to={to}>{l}</Link></span>)}</div>
  </>;
}

/** Nút phân đoạn chọn một (có thể kèm số đếm). */
export function Doan<T extends string>({ ds, chon, onChon }: { ds: readonly (readonly [T, string, number?])[]; chon: T; onChon: (v: T) => void }) {
  return <div className="cs-doan" role="tablist">{ds.map(([k, l, n]) => <button key={k} type="button" role="tab" aria-selected={k === chon} className={k === chon ? 'on' : ''} onClick={() => onChon(k)}>{l}{n !== undefined && <span>{n}</span>}</button>)}</div>;
}
