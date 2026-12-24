// [2026-12-11 08:00 AM kiennt] NT-DM-023 — màn DM21 Hạng shop: hạng tự khai + trọng số phân bổ chi phí chung; đổi hạng nhiều cửa hàng một lần;
//   báo cáo shop theo hạng (mỗi đơn vị cấp trên: số shop từng hạng, không hạng, tổng trọng số); nhật ký. Chỉ kế toán trưởng (đóng góp)
import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column, type RowKind } from '@/components/DataGrid';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { ThanhDanhSach, TheDanhSach } from '@/components/khung/ThanhDanhSach';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { type DonVi, duongTen, laCuaHang, ngung, useCoCau, useLamMoi } from '../co-cau/du-lieu';

export const Q_XEM = 'ke-toan:store-tier-read';
export const Q_SUA = 'ke-toan:store-tier-update';

export interface HangShop { code: string; name: string; weight: number; sortOrder: number; isActive: boolean; note: string; soShop: number; updatedBy: string; updatedAt: string | null }
interface DongBaoCao { code: string; name: string; path: string; level: number; theoHang: Record<string, number>; khongHang: number; soShop: number; tongTrongSo: number }
interface BaoCao { hang: { code: string; name: string; weight: number; isActive: boolean }[]; dong: DongBaoCao[]; loaiTru: { code: string; name: string; isActive: boolean; noCostAllocation: boolean }[] }
interface NhatKy { at: string; by: string; code: string; action: string; changes: string[] }

/** Trọng số: bỏ số 0 thừa, dấu phẩy thập phân. */
export const soTs = (x: number) => x.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const luc = (d?: string | null) => (d ? new Date(d).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

export function useHangShop(bat = true) {
  return useQuery({ queryKey: ['hang-shop'], queryFn: () => api.get<HangShop[]>('/api/v1/hang-shop'), enabled: bat, staleTime: 30_000 });
}
function useLamMoiHang() {
  const qc = useQueryClient();
  const lamMoiCc = useLamMoi();
  return () => { for (const k of [['hang-shop'], ['hang-shop-bao-cao'], ['hang-shop-nhat-ky']]) void qc.invalidateQueries({ queryKey: k }); lamMoiCc(); };
}

type The = 'hang' | 'shop' | 'bao-cao' | 'nhat-ky';
const THE: readonly (readonly [The, string])[] = [['hang', 'Hạng và trọng số'], ['shop', 'Hạng của shop'], ['bao-cao', 'Shop theo hạng'], ['nhat-ky', 'Nhật ký']];

export function HangShopPage() {
  const { can } = useAuth();
  const [the, setThe] = useState<The>('hang');
  const [locShop, setLocShop] = useState('');
  if (!can(Q_XEM)) return <div className="page"><PageHeader title="Hạng shop" code="DM21" /><div className="alert alert-bad">Chỉ kế toán trưởng được xem màn này.</div></div>;
  return (
    <div className="page">
      <PageHeader title="Hạng shop" code="DM21" helpKey="hang-shop" subtitle="Hạng shop và trọng số phân bổ chi phí chung. Shop không chọn hạng có trọng số 1." />
      <div className="card">
        <TheDanhSach ds={THE} chon={the} onChon={setThe} />
        {the === 'hang' && <TheHang sua={can(Q_SUA)} onKhaiHang={() => { setLocShop(KHONG_HANG); setThe('shop'); }} />}
        {the === 'shop' && <TheShop sua={can(Q_SUA)} locDau={locShop} />}
        {the === 'bao-cao' && <TheBaoCao />}
        {the === 'nhat-ky' && <TheNhatKy />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ hạng và trọng số */

// [2026-12-21 kiennt] NT-DM-023 — dòng "Không hạng" cuối bảng: không lưu CSDL, chỉ đếm cửa hàng đang hoạt động chưa khai hạng (trọng số 1);
//   không có mã, không tính vào Tổng số; nút Khai hạng mở thẻ Hạng của shop lọc sẵn Không hạng để chọn shop và Đổi hạng (đóng góp)
type DongHang = HangShop & { ao?: boolean };

function TheHang({ sua, onKhaiHang }: { sua: boolean; onKhaiHang: () => void }) {
  const q = useHangShop();
  const cc = useCoCau();
  const soKhongHang = useMemo(() => cc.units.filter((u) => laCuaHang(u.levelLabel) && !ngung(u) && !u.shopTierCode).length, [cc.units]);
  const rows = useMemo<DongHang[]>(() => {
    const ds: DongHang[] = q.data ?? [];
    if (!ds.length && !soKhongHang) return ds;
    return [...ds, { ao: true, code: '', name: 'Không hạng', weight: 1, sortOrder: Number.MAX_SAFE_INTEGER, isActive: true, note: '', soShop: soKhongHang, updatedBy: '', updatedAt: null }];
  }, [q.data, soKhongHang]);
  const nb = useNutBang();
  const lamMoi = useLamMoiHang();
  const [mo, setMo] = useState<HangShop | 'moi' | null>(null);
  const [loi, setLoi] = useState<unknown>(null);
  const xoa = useMutation({ mutationFn: (code: string) => api.post('/api/v1/hang-shop/xoa', { code }), onSuccess: lamMoi, onError: setLoi });
  const cols: Column<DongHang>[] = [
    { key: 'code', header: 'Mã hạng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hạng', width: 200, render: (x) => (x.ao ? <i>{x.name}</i> : x.name) },
    { key: 'weight', header: 'Trọng số', title: 'Trọng số phân bổ chi phí chung (shop không hạng = 1)', type: 'number', width: 90, value: (x) => x.weight, render: (x) => soTs(x.weight) },
    { key: 'soShop', header: 'Số shop', title: 'Số đơn vị đang mang hạng này', type: 'number', width: 80 },
    { key: 'sortOrder', header: 'Thứ tự', type: 'number', width: 70, hidden: true },
    { key: 'isActive', header: 'Ngừng dùng', type: 'check', width: 90, value: (x) => (x.ao ? null : !x.isActive) },
    { key: 'note', header: 'Ghi chú', width: 220 },
    { key: 'updatedBy', header: 'Người sửa', width: 130, hidden: true },
    { key: 'updatedAt', header: 'Ngày sửa', width: 130, hidden: true, value: (x) => x.updatedAt ?? '', render: (x) => luc(x.updatedAt) },
    ...(sua ? [{ key: 'action', header: 'Chức năng', width: 90, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '',
      render: (x: DongHang) => x.ao
        ? <ChucNangDong chinh="Khai hạng" onChinh={x.soShop ? onKhaiHang : undefined} />
        : <ChucNangDong chinh="Sửa" onChinh={() => setMo(x)} phu={<button type="button" className="ct-dong-muc" disabled={x.soShop > 0} title={x.soShop > 0 ? `Đang có ${x.soShop} shop mang hạng này` : undefined} onClick={() => { setLoi(null); xoa.mutate(x.code); }}>Xoá</button>} /> } as Column<DongHang>] : []),
  ];
  return (
    <>
      <ThanhDanhSach huongDan="hang-shop" lamMoi={() => void q.refetch()} bang={nb}
        them={sua ? { chinh: { key: 'moi', label: 'Hạng shop', onClick: () => setMo('moi') }, luaChon: [] } : undefined} />
      <ErrorBox error={q.error ? errorText(q.error) : loi ? errorText(loi) : null} />
      {q.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="dm21-hang-shop" exportName="hang-shop" rows={rows} rowKey={(x) => (x.ao ? '__khong-hang' : x.code)}
          rowKind={(x): RowKind => (x.ao ? 'subtotal' : 'data')}
          onRowDoubleClick={sua ? (x) => (x.ao ? onKhaiHang() : setMo(x)) : undefined} columns={cols}
          emptyText="Chưa khai hạng nào — mọi shop có trọng số 1 (chia đều). Công ty có xếp hạng shop thì bấm Thêm." />
      )}
      {mo && <HangForm value={mo === 'moi' ? null : mo} onClose={() => setMo(null)} onSaved={() => { lamMoi(); setMo(null); }} />}
    </>
  );
}

function HangForm({ value, onClose, onSaved }: { value: HangShop | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ code: value?.code ?? '', name: value?.name ?? '', weight: value ? String(value.weight).replace('.', ',') : '', sortOrder: String(value?.sortOrder ?? 0), isActive: value?.isActive ?? true, note: value?.note ?? '' });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const [daBam, setDaBam] = useState(false);
  // [2026-12-15 03:40 PM kiennt] NT-DM-023 — trọng số là số nhỏ, không có phân cách hàng nghìn: "1,5" và "1.5" đều là một rưỡi (trước đây bỏ dấu chấm → 1.5 thành 15) (đóng góp)
  const tsGo = f.weight.trim().replace(',', '.');
  const ts = /^\d+(\.\d+)?$/.test(tsGo) ? Number(tsGo) : NaN;
  const loi: Record<string, string> = {};
  if (daBam) {
    if (!/^[A-Za-z0-9_.-]{1,32}$/.test(f.code.trim())) loi.code = 'Mã gồm chữ, số, dấu _ . - (tối đa 32 ký tự)';
    if (!f.name.trim()) loi.name = 'Nhập tên hạng';
    if (!f.weight.trim() || !Number.isFinite(ts) || ts <= 0) loi.weight = 'Trọng số là số lớn hơn 0, phần lẻ gõ dấu phẩy hoặc chấm (vd 1,5)';
  }
  const luu = useMutation({
    mutationFn: () => api.put(`/api/v1/hang-shop/${encodeURIComponent(f.code.trim())}`, { name: f.name.trim(), weight: ts, sortOrder: Math.max(0, Math.trunc(Number(f.sortOrder) || 0)), isActive: f.isActive, note: f.note.trim() }),
    onSuccess: onSaved,
  });
  const ghi = () => {
    setDaBam(true);
    if (!/^[A-Za-z0-9_.-]{1,32}$/.test(f.code.trim()) || !f.name.trim() || !Number.isFinite(ts) || ts <= 0) return;
    luu.mutate();
  };
  return (
    <Modal small title={value ? `Sửa hạng ${value.code}` : 'Thêm hạng shop'} onClose={onClose} helpKey="hang-shop"
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn btn-primary" disabled={luu.isPending} onClick={ghi}>Lưu</button></>}>
      <Field label="Mã hạng (*)" error={loi.code} truong="code"><input className="input mono" value={f.code} maxLength={32} disabled={!!value} title={value ? 'Mã hạng không đổi sau khi tạo — muốn mã khác thì thêm hạng mới rồi đổi hạng các shop' : undefined} autoFocus={!value} onChange={(e) => set({ code: e.target.value })} /></Field>
      <Field label="Tên hạng (*)" error={loi.name} truong="name"><input className="input" value={f.name} autoFocus={!!value} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Trọng số (*)" error={loi.weight} truong="weight" tip="Shop hạng này nhận chi phí chung = chi phí chuẩn × trọng số. Shop không hạng = 1">
        <input className="input num" inputMode="decimal" value={f.weight} placeholder="vd 1,5" onChange={(e) => set({ weight: e.target.value.replace(/[^0-9.,]/g, '') })} />
      </Field>
      <Field label="Thứ tự"><input className="input num" inputMode="numeric" value={f.sortOrder} onChange={(e) => set({ sortOrder: e.target.value.replace(/\D/g, '') })} /></Field>
      {value && <Field label=" "><label className="checkbox"><input type="checkbox" checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Đang dùng</label></Field>}
      <Field label="Ghi chú" full><input className="input" value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      {luu.error && <div className="alert alert-bad full">{errorText(luu.error)}</div>}
    </Modal>
  );
}

/* ------------------------------------------------------------------ hạng của shop (đổi nhiều cửa hàng một lần) */

const KHONG_HANG = '__khong';

function TheShop({ sua, locDau = '' }: { sua: boolean; locDau?: string }) {
  const cc = useCoCau();
  const hang = useHangShop();
  const nb = useNutBang();
  const [loc, setLoc] = useState(locDau);
  const [chon, setChon] = useState<Set<string>>(new Set());
  const [doi, setDoi] = useState(false);
  const xem = useRef<DonVi[]>([]);
  // [2026-12-16 10:00 AM kiennt] NT-DM-023 — danh sách cửa hàng xếp theo mã (cây đơn vị đẩy shop của khu vực cấp giữa lên trước shop thuộc thẳng chi nhánh) (đóng góp)
  const shops = useMemo(() => cc.units.filter((u) => laCuaHang(u.levelLabel) && !ngung(u))
    .filter((u) => !loc || (loc === KHONG_HANG ? !u.shopTierCode : loc === 'loaiTru' ? u.noCostAllocation : u.shopTierCode === loc))
    .sort((a, b) => a.code.localeCompare(b.code, 'vi', { numeric: true })), [cc.units, loc]);
  const bat = (code: string) => setChon((s) => { const n = new Set(s); if (n.has(code)) n.delete(code); else n.add(code); return n; });
  const tatCa = () => setChon((s) => { const v = xem.current.length ? xem.current : shops; return v.every((u) => s.has(u.code)) ? new Set() : new Set(v.map((u) => u.code)); });
  const cols: Column<DonVi>[] = [
    ...(sua ? [{ key: '_chon', header: <input type="checkbox" title="Chọn / bỏ chọn tất cả dòng đang hiện" checked={!!shops.length && shops.every((u) => chon.has(u.code))} onChange={tatCa} />, width: 36, noFilter: true, noSort: true, noExport: true, value: () => '',
      render: (u: DonVi) => <input type="checkbox" checked={chon.has(u.code)} onChange={() => bat(u.code)} onClick={(e) => e.stopPropagation()} /> } as Column<DonVi>] : []),
    { key: 'code', header: 'Mã', type: 'code', width: 110 },
    { key: 'name', header: 'Tên cửa hàng', width: 220 },
    { key: 'cha', header: 'Thuộc', width: 300, value: (u) => (u.parentCode ? duongTen(cc, cc.byCode.get(u.parentCode)!) : '') },
    { key: 'hang', header: 'Hạng', width: 140, value: (u) => (u.shopTierCode ? `${u.shopTierName} (${u.shopTierCode})` : ''), render: (u) => (u.shopTierCode ? `${u.shopTierName} (${u.shopTierCode})` : <span className="muted">Không hạng</span>) },
    { key: 'weight', header: 'Trọng số', type: 'number', width: 80, value: (u) => (u.noCostAllocation ? '' : u.shopWeight), render: (u) => (u.noCostAllocation ? '' : soTs(u.shopWeight)) },
    { key: 'noCostAllocation', header: 'Không nhận phân bổ', title: 'Không nhận phân bổ chi phí chung (vd bộ phận online)', type: 'check', width: 110 },
  ];
  return (
    <>
      <ThanhDanhSach huongDan="hang-shop" lamMoi={cc.refetch} bang={nb}
        trai={<select className="input" value={loc} onChange={(e) => setLoc(e.target.value)} title="Lọc theo hạng">
          <option value="">Tất cả hạng</option><option value={KHONG_HANG}>Không hạng</option>
          {(hang.data ?? []).map((h) => <option key={h.code} value={h.code}>{h.name} ({h.code})</option>)}
          <option value="loaiTru">Không nhận phân bổ</option>
        </select>}
        // [2026-12-15 07:30 PM kiennt] NT-DM-023 — khuôn MH11 §3g: Đổi hạng nằm ở thanh "Đã chọn N" khi tích cửa hàng (bỏ nutRieng) (đóng góp)
        chon={sua ? { so: chon.size, boChon: () => setChon(new Set()), thaoTac: <button type="button" className="btn btn-primary btn-sm" onClick={() => setDoi(true)}>Đổi hạng</button> } : undefined} />
      <ErrorBox error={cc.error ? errorText(cc.error) : null} />
      {cc.loading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} viewRef={xem} storageKey="dm21-hang-cua-shop" exportName="hang-cua-shop" rows={shops} rowKey={(u) => u.code}
          onRowClick={sua ? (u) => bat(u.code) : undefined} columns={cols}
          emptyText="Không có cửa hàng nào. Shop là đơn vị có Tên gọi cấp là Cửa hàng ở Cơ cấu tổ chức." />
      )}
      {doi && <DoiHangModal codes={[...chon]} hang={hang.data ?? []} onClose={() => setDoi(false)} onSaved={() => { setDoi(false); setChon(new Set()); }} />}
    </>
  );
}

export function DoiHangModal({ codes, hang, onClose, onSaved }: { codes: string[]; hang: HangShop[]; onClose: () => void; onSaved: () => void }) {
  const lamMoi = useLamMoiHang();
  const [tier, setTier] = useState('');
  const [phanBo, setPhanBo] = useState<'' | 'co' | 'khong'>('');
  const luu = useMutation({
    mutationFn: () => api.post<{ doi: number }>('/api/v1/hang-shop/gan', {
      codes, ...(tier ? { tierCode: tier === KHONG_HANG ? null : tier } : {}), ...(phanBo ? { noCostAllocation: phanBo === 'khong' } : {}),
    }),
    onSuccess: () => { lamMoi(); onSaved(); },
  });
  return (
    <Modal small title={`Đổi hạng ${codes.length} cửa hàng`} onClose={onClose} helpKey="hang-shop"
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn btn-primary" disabled={luu.isPending || (!tier && !phanBo)} title={!tier && !phanBo ? 'Chọn hạng mới hoặc đổi ô Nhận phân bổ trước khi lưu' : undefined} onClick={() => luu.mutate()}>Lưu</button></>}>
      <Field label="Hạng shop" full>
        <select className="input" value={tier} onChange={(e) => setTier(e.target.value)}>
          <option value="">— Giữ nguyên —</option>
          <option value={KHONG_HANG}>Không hạng (trọng số 1)</option>
          {hang.filter((h) => h.isActive).map((h) => <option key={h.code} value={h.code}>{h.name} ({h.code}) · trọng số {soTs(h.weight)}</option>)}
        </select>
      </Field>
      <Field label="Nhận phân bổ chi phí chung" full>
        <select className="input" value={phanBo} onChange={(e) => setPhanBo(e.target.value as typeof phanBo)}>
          <option value="">— Giữ nguyên —</option><option value="co">Có nhận</option><option value="khong">Không nhận (vd bộ phận online)</option>
        </select>
      </Field>
      {luu.error && <div className="alert alert-bad full">{errorText(luu.error)}</div>}
    </Modal>
  );
}

/* ------------------------------------------------------------------ báo cáo shop theo hạng */

function TheBaoCao() {
  const q = useQuery({ queryKey: ['hang-shop-bao-cao'], queryFn: () => api.get<BaoCao>('/api/v1/hang-shop/bao-cao') });
  const nb = useNutBang();
  const hang = q.data?.hang ?? [];
  const cols: Column<DongBaoCao>[] = [
    { key: 'code', header: 'Mã', type: 'code', width: 110 },
    { key: 'name', header: 'Đơn vị', width: 260, render: (d) => <span style={{ paddingLeft: Math.max(0, d.level - 1) * 16 }}>{d.name}</span> },
    ...hang.map((h): Column<DongBaoCao> => ({ key: `h_${h.code}`, header: `${h.name} (${soTs(h.weight)})`, title: `Số shop hạng ${h.name}, trọng số ${soTs(h.weight)}`, type: 'number', width: 100, value: (d) => d.theoHang[h.code] ?? 0 })),
    { key: 'khongHang', header: 'Không hạng (1)', title: 'Số shop không hạng, trọng số 1', type: 'number', width: 100 },
    { key: 'soShop', header: 'Số shop', type: 'number', width: 80 },
    { key: 'tongTrongSo', header: 'Tổng trọng số', title: 'Σ trọng số các shop bên dưới — chi phí chuẩn = chi phí chung ÷ tổng trọng số', type: 'number', width: 110, bold: true, render: (d) => soTs(d.tongTrongSo) },
  ];
  const loaiTru = q.data?.loaiTru ?? [];
  return (
    <>
      <ThanhDanhSach huongDan="hang-shop" lamMoi={() => void q.refetch()} bang={nb} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="dm21-bao-cao" exportName="shop-theo-hang" exportTitle="Shop theo hạng" rows={q.data?.dong ?? []} rowKey={(d) => d.code}
          columns={cols} emptyText="Chưa có cửa hàng nào nhận phân bổ."
          note={<span className="muted">Mỗi đơn vị cấp trên đếm mọi cửa hàng bên dưới theo cơ cấu hiện tại.{loaiTru.length ? ` Không tính ${loaiTru.length} cửa hàng ngừng hoạt động / không nhận phân bổ: ${loaiTru.slice(0, 6).map((x) => x.code).join(', ')}${loaiTru.length > 6 ? '…' : ''}.` : ''}</span>} />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ nhật ký */

function TheNhatKy() {
  const q = useQuery({ queryKey: ['hang-shop-nhat-ky'], queryFn: () => api.get<NhatKy[]>('/api/v1/hang-shop/nhat-ky') });
  const nb = useNutBang();
  return (
    <>
      <ThanhDanhSach huongDan="hang-shop" lamMoi={() => void q.refetch()} bang={nb} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="dm21-nhat-ky" exportName="nhat-ky-hang-shop" rows={q.data ?? []} rowKey={(x, i) => `${x.at}-${i}`}
          emptyText="Chưa có thay đổi nào. Đổi hạng của từng cửa hàng xem ở thẻ Lịch sử của đơn vị (Cơ cấu tổ chức)."
          columns={[
            { key: 'at', header: 'Lúc', width: 140, value: (x) => x.at, render: (x) => luc(x.at) },
            { key: 'by', header: 'Người đổi', width: 160 },
            { key: 'action', header: 'Việc', width: 70 },
            { key: 'code', header: 'Hạng', type: 'code', width: 100 },
            { key: 'changes', header: 'Thay đổi', width: 420, value: (x) => x.changes.join('; ') },
          ]} />
      )}
    </>
  );
}
