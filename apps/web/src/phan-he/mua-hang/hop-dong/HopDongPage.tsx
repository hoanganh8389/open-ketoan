// [2026-11-18 12:00 AM Nguyễn Văn Thủy] Hợp đồng mua hàng (MH29) — gốc của luồng mua: hợp đồng → giá mua, chính sách → đơn đặt → nhập → hoá đơn → thanh toán (đóng góp)
/**
 * HỢP ĐỒNG MUA HÀNG (MH29). Hợp đồng là cái vỏ gom — không khai lại giá hay %:
 *   - đầu hợp đồng: số hợp đồng, nhà cung cấp, ngày ký, hiệu lực, chi nhánh áp dụng, nhãn / mặt hàng theo hợp đồng;
 *   - Giá mua: dòng giá của NCC "thuộc hợp đồng" (cùng bảng giá mua ở hồ sơ NCC);
 *   - Chính sách: chiết khấu, thưởng, quà, hạn mức, hạn thanh toán "thuộc hợp đồng" (cùng bảng chính sách MH04);
 *   - Chứng từ: đơn đặt / phiếu nhập / trả hàng / thanh toán lập theo hợp đồng; Công nợ: số dư TK 331 theo hợp đồng;
 *   - Bản scan: tệp đính kèm của hợp đồng.
 * Lưu ở Danh mục hợp đồng (loại "Nhà cung cấp hàng hoá"); sửa sau khi ký = phụ lục (Sổ chứng từ giữ từng bản).
 */
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: một màn hợp đồng cho MỌI loại (Danh mục › Hợp đồng = mọi loại, MH29 = loại mua hàng hoá); bước hiện theo cờ Loại hợp đồng (đóng góp)
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, Plus, X } from 'lucide-react';
import { NutTao } from '@/components/NutTao';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Field, Loading, NumInput } from '@/components/ui';
import { ItemPicker, PartnerPicker } from '@/components/pickers';
import { BranchMultiSelect, useBranches } from '@/components/filters';
import { api, errorText } from '@/lib/api';
import { useThaoTac } from '@/lib/manHinh';
import { CONTRACT_STATUS_LABEL, KIND_LABEL, STATUS_LABEL, purchaseApi, today, useBrands, useMuaHang, useNames, useSupplierBrands, vnd, type ContractInput, type ContractRow, type ContractStatus, type StoredDoc } from '../du-lieu';
import { BrandInput, dmy, statusBadge } from '../chung';
import { useHoiLyDo } from '@/components/HopLyDo';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { GiaVaChinhSach } from './GiaVaChinhSach';
import { CongNoDieuKhoan } from './CongNoDieuKhoan';
import { LichSu } from '../thanh-phan/LichSu';
import { useContractTypes, DOI_TAC_LOAI } from '@/features/catalog/hop-dong/loaiHopDong';
import { KyThanhToan } from './KyThanhToan';
import { PhuLucHopDong } from './PhuLucHopDong';
import { DangKyApDung } from './DangKyApDung';
import '../mua-hang.css';
import { ghiLoiForm } from '@/lib/kiemForm';

const badge = (c: ContractRow) => <span className={`badge ${c.statusText === 'Đang hiệu lực' ? 'badge-ok' : c.statusText === 'Hết hạn' || c.status === 'pending' ? 'badge-warn' : c.status === 'cancelled' ? 'badge-bad' : 'badge-gray'}`}>{c.statusText}</span>;

// [2026-11-19 12:00 AM Nguyễn Văn Thủy] embedded: danh sách hợp đồng là một thẻ của MH11 Chứng từ mua hàng (không ghi sổ) (đóng góp)
export function HopDongMuaPage({ embedded, partner, allTypes }: { embedded?: boolean; partner?: string; /** Danh mục › Hợp đồng: mọi loại hợp đồng. */ allTypes?: boolean } = {}) {
  const tt = useThaoTac('mua-hang.hop-dong');
  const [sel, setSel] = useState<ContractRow | null>(null);
  const [ncc, setNcc] = useState(partner ?? '');
  const navigate = useNavigate();
  const [find, setFind] = useState('');
  const loaiHd = useContractTypes();
  const base = allTypes ? DM_BASE : MH_BASE;
  const [loai, setLoai] = useState('');
  // [2026-11-29 10:30 PM Nguyễn Văn Thủy] HD — GĐ6.2: gộp 8 thẻ trạng thái còn 5 (Chờ xử lý = nháp + chờ duyệt; Đã đóng = thanh lý + huỷ); sắp hết hạn thành ô lọc trong Đang hiệu lực (đóng góp)
  const [the, setThe] = useState<'' | 'cho' | 'active' | 'expired' | 'closed'>('');
  const [sapHet, setSapHet] = useState(false);
  const q = useQuery({ queryKey: ['mua-hang', 'contracts', allTypes ? 'all' : ''], queryFn: () => purchaseApi.contracts(undefined, allTypes ? 'all' : undefined) });
  const all = q.data ?? [];
  const homNay = today();
  const sau30 = new Date(Date.now() + 37 * 86_400_000).toISOString().slice(0, 10);
  const theOf = (c: ContractRow) => (c.status === 'draft' || c.status === 'pending' ? 'cho' : c.status === 'cancelled' || c.status === 'liquidated' ? 'closed' : c.endDate && c.endDate < homNay ? 'expired' : 'active');
  const laSapHet = (c: ContractRow) => theOf(c) === 'active' && Boolean(c.endDate && c.endDate <= sau30);
  const rows = all.filter((c) => (!ncc || c.partnerCode === ncc) && (!loai || c.type === loai) && (!the || theOf(c) === the) && (the !== 'active' || !sapHet || laSapHet(c))
    && (!find || `${c.code} ${c.name} ${c.partnerCode} ${c.partnerName}`.toLowerCase().includes(find.toLowerCase())));
  const demThe = (k: typeof the) => all.filter((c) => (!loai || c.type === loai) && (!k || theOf(c) === k)).length;
  const demSapHet = all.filter((c) => (!loai || c.type === loai) && laSapHet(c)).length;
  const columns: Column<ContractRow>[] = [
    { key: 'code', header: 'Số hợp đồng', type: 'code', width: 170, bold: true, title: 'Số hợp đồng ký với nhà cung cấp — cũng là mã hợp đồng trên mọi chứng từ, bút toán' },
    ...(allTypes ? [{ key: 'type', header: 'Loại', width: 170, title: 'Loại hợp đồng (Danh mục › Loại hợp đồng)', value: (r: ContractRow) => { const t = loaiHd.byCode.get(r.type); return t ? `${t.flags.ma} · ${t.name}` : r.type; } } as Column<ContractRow>] : []),
    { key: 'partnerCode', header: allTypes ? 'Mã đối tác' : 'Mã NCC', type: 'code', width: 100 },
    { key: 'partnerName', header: allTypes ? 'Đối tác' : 'Nhà cung cấp', width: 240 },
    { key: 'name', header: 'Tên hợp đồng', width: 240 },
    { key: 'signedDate', header: 'Ngày ký', width: 90, value: (r) => dmy(r.signedDate ?? undefined) },
    { key: 'startDate', header: 'Hiệu lực từ', width: 95, value: (r) => dmy(r.startDate ?? undefined) },
    { key: 'endDate', header: 'Đến', width: 95, value: (r) => dmy(r.endDate ?? undefined) || 'không thời hạn' },
    { key: 'statusText', header: 'Trạng thái', width: 110, render: badge },
    { key: 'scope', header: 'Hàng theo hợp đồng', width: 180, title: 'Nhãn / mặt hàng ghi trong hợp đồng; trống = mọi hàng của NCC', value: (r) => [r.brandCodes.length && `${r.brandCodes.length} nhãn`, r.skus.length && `${r.skus.length} mã`].filter(Boolean).join(', ') || 'mọi hàng của NCC' },
    { key: 'branches', header: 'Chi nhánh', width: 120, value: (r) => (r.branchCodes.length ? r.branchCodes.join(', ') : 'mọi chi nhánh') },
    { key: 'prices', header: 'Giá mua', width: 80, title: 'Số mã đã có giá mua / số mã ghi trong hợp đồng (hợp đồng không ghi mã: số mã đã có giá)', value: (r) => (r.skus.length ? `${r.pricedItems}/${r.skus.length}` : r.pricedItems ? String(r.pricedItems) : '—'), render: (r) => <span className={r.pricedItems === 0 ? 'mh-warn' : ''}>{r.skus.length ? `${r.pricedItems}/${r.skus.length}` : r.pricedItems || 'chưa khai'}</span> },
    { key: 'policies', header: 'Chính sách', type: 'number', width: 80, title: 'Số chính sách (chiết khấu, thưởng, quà, hạn mức…) thuộc hợp đồng' },
    { key: 'documents', header: 'Chứng từ', type: 'number', width: 75, title: 'Số chứng từ mua lập theo hợp đồng (trừ phiếu huỷ)' },
    { key: 'purchased', header: 'Đã mua', type: 'money', width: 120, sum: true, title: 'Tiền hàng trước thuế: phiếu nhập đã duyệt − trả hàng đã duyệt, theo hợp đồng' },
    { key: 'debt', header: 'Còn phải trả', type: 'money', width: 120, sum: true, title: 'Số dư Có TK 331 có mã hợp đồng (theo sổ)' },
    { key: 'createdBy', header: 'Người tạo', width: 110 },
    { key: 'createdAt', header: 'Thời gian tạo', width: 140, value: (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN', { hour12: false }) : '') },
    { key: 'updatedBy', header: 'Người sửa', width: 110, title: 'Người ghi hợp đồng lần cuối — xem đủ ở Nhật ký (bước 6 của hợp đồng)' },
    { key: 'updatedAt', header: 'Sửa lần cuối', width: 140, value: (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('vi-VN', { hour12: false }) : '') },
  ];
  const body = (
      <div className={embedded ? '' : 'card'}>
        <div className="row" style={{ gap: 8, padding: '8px 12px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* [2026-11-25 12:00 AM Nguyễn Văn Thủy] nút tạo mới luôn đứng đầu, góc trái (quy ước NutTao); ô lọc / tìm dồn sang phải (đóng góp) */}
          {tt.sua && <NutTao onClick={() => navigate(hopDongMoiPath(ncc || undefined, base, loai || undefined))}>Thêm hợp đồng</NutTao>}
          {/* [2026-11-19 12:00 AM Nguyễn Văn Thủy] nhân bản hợp đồng đang chọn: chép thông tin, hàng hoá, điều khoản sang hợp đồng mới (đóng góp) */}
          {tt.sua && <button className="btn btn-sm" disabled={!sel} title={sel ? `Nhân bản hợp đồng ${sel.code}: chép thông tin, hàng hoá, điều khoản — nhập số hợp đồng mới rồi Ghi` : 'Chọn một hợp đồng để nhân bản'} onClick={() => sel && navigate(hopDongNhanBanPath(sel.code, base))}><Copy size={13} /> Nhân bản</button>}
          <span className="muted" style={{ fontSize: 12 }}>Bấm đúp một dòng để mở hợp đồng</span>
          <span className="spacer" style={{ flex: 1 }} />
          {allTypes && <select className="select input" style={{ width: 220 }} value={loai} onChange={(e) => setLoai(e.target.value)} title="Lọc theo loại hợp đồng"><option value="">Tất cả loại</option>{loaiHd.list.map((t) => <option key={t.code} value={t.code}>{t.flags.ma} · {t.name}</option>)}</select>}
          <div style={{ width: 260 }}><PartnerPicker value={ncc} onChange={setNcc} kind={allTypes ? undefined : 'supplier'} placeholder={allTypes ? 'Lọc theo đối tác' : 'Lọc theo nhà cung cấp'} /></div>
          <input className="input" style={{ width: 240 }} placeholder="Tìm số hợp đồng, tên, NCC…" value={find} onChange={(e) => setFind(e.target.value)} />
        </div>
        <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
          {([['', 'Tất cả', 'Mọi hợp đồng'], ['cho', 'Chờ xử lý', 'Nháp và chờ duyệt'], ['active', 'Đang hiệu lực', 'Đã duyệt, còn hạn'], ['expired', 'Hết hạn', 'Quá ngày hiệu lực đến, chưa thanh lý'], ['closed', 'Đã đóng', 'Đã thanh lý hoặc đã huỷ']] as [typeof the, string, string][]).map(([k, l, tip]) => (
            <button key={k} role="tab" className={`tab ${the === k ? 'active' : ''}`} title={tip} onClick={() => { setThe(k); if (k !== 'active') setSapHet(false); }}>{l} <span className="muted">{demThe(k)}</span>
              {k === 'active' && demSapHet > 0 && <span className="badge badge-warn" style={{ marginLeft: 4 }} title="Hết hạn trong 30 ngày tới">{demSapHet} sắp hết hạn</span>}</button>))}
          {the === 'active' && <label className="checkbox" style={{ marginLeft: 12 }} title="Chỉ hiện hợp đồng hết hạn trong 30 ngày tới"><input type="checkbox" checked={sapHet} onChange={(e) => setSapHet(e.target.checked)} /> Chỉ sắp hết hạn</label>}
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid storageKey={allTypes ? 'dm-hop-dong-chung' : 'mh-hop-dong'} rows={rows} rowKey={(r) => r.code} columns={columns} exportName="hop-dong-mua-hang" exportTitle="HỢP ĐỒNG MUA HÀNG"
            onSelect={setSel} onRowDoubleClick={(r) => navigate(hopDongPath(r.code, undefined, base))} footerLabel="Cộng" rowClassName={(r) => (r.statusText === 'Hết hạn' ? 'mh-row-warn' : r.status !== 'active' ? 'muted' : '')}
            emptyText={all.length ? 'Không có hợp đồng khớp bộ lọc' : allTypes ? 'Chưa có hợp đồng — bấm "Thêm hợp đồng"' : 'Chưa có hợp đồng mua — bấm "Thêm hợp đồng"'} />
        )}
      </div>
  );
  if (embedded) return body;
  return (
    <>
      {allTypes
        ? <PageHeader title="Hợp đồng" code="ACC25" helpKey="hop-dong" subtitle="Một danh mục cho mọi loại hợp đồng: mua, bán, dịch vụ, thuê, trưng bày, sàn TMĐT… — trường hiện theo Loại hợp đồng" />
        : <PageHeader title="Hợp đồng mua hàng" code="MH29" helpKey="mua-hang-hop-dong" subtitle="Ký hợp đồng với NCC → khai giá mua, chính sách thuộc hợp đồng → đơn đặt hàng tự lấy theo hợp đồng" />}
      {body}
    </>
  );
}

const empty = (partnerCode = '', type = 'goods_supplier'): ContractInput & { code: string } => ({ code: '', type, signingUnit: '', owner: '', valueMode: 'estimate', otherTerms: [], autoRenew: false, custom: {}, returnPct: null, returnDays: null, deposit: null, branchCreditMax: null, txLimit: null, renewNoticeDays: null,
  name: '', partnerCode, status: 'active', branchCodes: [], brandCodes: [], skus: [], note: '', signedDate: today(), startDate: today(), endDate: null, value: null, pricesIncludeVat: false, vatRate: null,
  signerSeller: '', signerBuyer: '', deliveryPlace: '', freightBy: '', returnTerms: '', penaltyPct: null, lateInterestPct: null, liquidatedDate: null, liquidationNote: '' });
const fromRow = (c: ContractRow): ContractInput & { code: string } => ({ code: c.code, type: c.type, signingUnit: c.signingUnit, owner: c.owner, valueMode: c.valueMode, otherTerms: c.otherTerms, autoRenew: c.autoRenew, custom: c.custom,
  returnPct: c.returnPct, returnDays: c.returnDays, deposit: c.deposit, branchCreditMax: c.branchCreditMax, txLimit: c.txLimit, renewNoticeDays: c.renewNoticeDays, name: c.name, partnerCode: c.partnerCode, status: c.status, branchCodes: c.branchCodes, brandCodes: c.brandCodes, skus: c.skus, note: c.note,
  signedDate: c.signedDate, startDate: c.startDate, endDate: c.endDate, value: c.value, pricesIncludeVat: c.pricesIncludeVat, vatRate: c.vatRate, signerSeller: c.signerSeller, signerBuyer: c.signerBuyer, deliveryPlace: c.deliveryPlace, freightBy: c.freightBy as ContractInput['freightBy'],
  returnTerms: c.returnTerms, penaltyPct: c.penaltyPct, lateInterestPct: c.lateInterestPct, liquidatedDate: c.liquidatedDate, liquidationNote: c.liquidationNote });

/** Đường dẫn trang một hợp đồng (số hợp đồng có "/" nên để ở tham số). */
const MH_BASE = '/mua-hang/hop-dong';
const DM_BASE = '/danh-muc/hop-dong';
export const hopDongPath = (code: string, buoc?: Buoc, base = MH_BASE) => `${base}/chi-tiet?so=${encodeURIComponent(code)}${buoc ? `&buoc=${buoc}` : ''}`;
/** Nhân bản: hợp đồng mới chép từ hợp đồng <code>. */
export const hopDongNhanBanPath = (code: string, base = MH_BASE) => `${base}/chi-tiet?moi=1&nhan-ban=${encodeURIComponent(code)}`;
export const hopDongMoiPath = (ncc?: string, base = MH_BASE, loai?: string) => `${base}/chi-tiet?moi=1${ncc ? `&ncc=${encodeURIComponent(ncc)}` : ''}${loai ? `&loai=${encodeURIComponent(loai)}` : ''}`;

type Buoc = 'thong-tin' | 'hang-hoa' | 'dieu-khoan' | 'gia' | 'ky-tt' | 'dang-ky' | 'phu-luc' | 'scan' | 'chung-tu';
const BUOC: [Buoc, string][] = [['thong-tin', 'Thông tin hợp đồng'], ['hang-hoa', 'Hàng hoá theo hợp đồng'], ['dieu-khoan', 'Điều khoản hợp đồng'], ['gia', 'Giá mua và chính sách'], ['ky-tt', 'Kỳ thanh toán'], ['dang-ky', 'Đăng ký áp dụng của đơn vị'], ['phu-luc', 'Phụ lục, điều chỉnh'], ['scan', 'Tệp, thanh lý và nhật ký'], ['chung-tu', 'Chứng từ và công nợ']];
/** Bước ghi cùng nút Ghi (thông tin hợp đồng); các bước còn lại tự ghi tại chỗ. */
const FORM_BUOC: Buoc[] = ['thong-tin', 'hang-hoa', 'dieu-khoan', 'scan'];

// [2026-11-19 12:00 AM Nguyễn Văn Thủy] trang một hợp đồng mua — menu bước bên trái, mỗi bước một việc; thay hộp thoại nhiều thẻ (đóng góp)
/**
 * TRANG HỢP ĐỒNG MUA HÀNG (mở từ MH29, hồ sơ NCC): /mua-hang/hop-dong/chi-tiet?so=<số> | ?moi=1&ncc=<mã NCC>.
 *   1 Thông tin · 2 Hàng hoá · 3 Điều khoản · 4 Giá mua và chính sách · 5 Bản scan và thanh lý · 6 Chứng từ và công nợ.
 * Bước 1, 2, 3, 5 (phần thanh lý): xem trước, bấm Sửa → Ghi một lần. Bước 4, 6 dùng bảng có sẵn, ghi tại chỗ (cần ghi hợp đồng trước).
 */
export function HopDongChiTietPage() {
  // Đổi hợp đồng / sang nhân bản trên cùng trang: dựng lại từ đầu (trạng thái sửa, dữ liệu nạp).
  const [params] = useSearchParams();
  return <ChiTietHopDong key={params.get('so') ?? `moi|${params.get('nhan-ban') ?? ''}|${params.get('ncc') ?? ''}`} />;
}

function ChiTietHopDong() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const base = useLocation().pathname.startsWith(DM_BASE) ? DM_BASE : MH_BASE;
  const loaiHd = useContractTypes();
  const tt = useThaoTac('mua-hang.hop-dong');
  const qc = useQueryClient();
  const names = useNames();
  const code = params.get('so') ?? '';
  const isNew = !code;
  const buoc = ((params.get('buoc') as Buoc) || 'thong-tin');
  const setBuoc = (b: Buoc) => setParams((x) => { const n = new URLSearchParams(x); n.set('buoc', b); return n; }, { replace: true });
  const det = useQuery({ queryKey: ['mua-hang', 'contract', code], enabled: Boolean(code), queryFn: () => purchaseApi.contract(code) });
  const [v, setV] = useState<(ContractInput & { code: string }) | null>(null);
  const [editing, setEditing] = useState(isNew);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // [2026-11-29 10:30 PM Nguyễn Văn Thủy] HD — GĐ6.2: bấm Ghi mà thiếu / sai → tô đỏ đúng ô, nhảy về bước có lỗi (thay nút Ghi mờ + câu chung) (đóng góp)
  const [daKiem, setDaKiem] = useState(false);
  const lyDo = useHoiLyDo();
  const branchList = useBranches().data ?? [];
  // Nạp lại khi đổi hợp đồng / sau khi ghi.
  const loadedFor = useRef('');
  const nhanBan = isNew ? params.get('nhan-ban') ?? '' : '';
  const goc = useQuery({ queryKey: ['mua-hang', 'contract', nhanBan], enabled: Boolean(nhanBan), queryFn: () => purchaseApi.contract(nhanBan) });
  if (isNew && !nhanBan && loadedFor.current !== 'moi') { loadedFor.current = 'moi'; setV({ ...empty(params.get('ncc') ?? '', params.get('loai') || 'goods_supplier'), status: 'draft' }); }
  // Nhân bản: chép thông tin, hàng hoá, điều khoản; số hợp đồng để trống, ngày ký / hiệu lực = hôm nay, bỏ thanh lý. Giá mua, chính sách, tệp không chép.
  if (isNew && nhanBan && goc.data && loadedFor.current !== `nb|${nhanBan}`) { loadedFor.current = `nb|${nhanBan}`; setV({ ...fromRow(goc.data.contract), code: '', name: '', signedDate: today(), startDate: today(), endDate: null, status: 'draft', liquidatedDate: null, liquidationNote: '' }); }
  if (!isNew && det.data && loadedFor.current !== `${code}|${det.dataUpdatedAt}` && !editing) { loadedFor.current = `${code}|${det.dataUpdatedAt}`; setV(fromRow(det.data.contract)); }
  const skuInfo = useQuery({ queryKey: ['mua-hang', 'lookup', (v?.skus ?? []).join(',')], enabled: Boolean(v?.skus.length), staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(v!.skus) });
  const set = (p: Partial<ContractInput & { code: string }>) => setV((x) => (x ? { ...x, ...p } : x));
  if (!v) return <><PageHeader title="Hợp đồng" code={base === DM_BASE ? 'ACC25' : 'MH29'} helpKey="mua-hang-hop-dong" />{det.error || goc.error ? <ErrorBox error={errorText(det.error ?? goc.error)} /> : <Loading />}</>;
  const c = det.data?.contract;
  const loaiV = loaiHd.byCode.get(v.type);
  const co = loaiV?.flags;
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: theo nhóm nghiệp vụ của loại (Mua, có hàng hoá), không cứng mã loại (đóng góp)
  const laMua = co?.group === 'purchase' && Boolean(co?.hasItems);
  const doiTac = co?.partnerKind ?? 'supplier';
  const tenDoiTac = doiTac === 'any' ? 'đối tác' : DOI_TAC_LOAI[doiTac].toLowerCase();
  // Bước hiện theo cờ loại: hàng hoá (dòng mặt hàng), giá và chính sách + chứng từ mua (hợp đồng mua hàng hoá), kỳ thanh toán.
  const buocHien = BUOC.filter(([k]) => k === 'hang-hoa' ? Boolean(co?.hasItems) : k === 'gia' ? laMua : k === 'chung-tu' ? co?.group === 'purchase' : k === 'ky-tt' ? Boolean(co?.hasSchedule) : k === 'dang-ky' ? Boolean(co?.hasApplications) : true);
  const tieuDe = loaiV ? `Hợp đồng ${loaiV.name.charAt(0).toLowerCase()}${loaiV.name.slice(1)}` : 'Hợp đồng';
  const phatLoi = (v.penaltyPct ?? 0) > 8 ? 'Phạt vi phạm tối đa 8% giá trị phần nghĩa vụ bị vi phạm (Điều 301 Luật Thương mại)' : null;
  const lechNhan = v.brandCodes.length > 0 && (skuInfo.data ?? []).some((i) => v.skus.includes(i.sku) && !v.brandCodes.includes(i.brandCode ?? ''));
  const loiO = loiHopDong(v, doiTac !== 'any' ? tenDoiTac : null);
  const loiBuoc: [Buoc, string][] = [...Object.values(loiO).map((x) => ['thong-tin', x] as [Buoc, string]),
    ...(phatLoi ? [['dieu-khoan', phatLoi] as [Buoc, string]] : []), ...(lechNhan ? [['hang-hoa', 'Có mặt hàng không thuộc nhãn đã chọn — bỏ mã đó hoặc thêm nhãn'] as [Buoc, string]] : [])];
  const save = async () => {
    if (loiBuoc.length) {
      setDaKiem(true);
      setErr(`Còn ${loiBuoc.length} chỗ chưa đúng: ${loiBuoc.map(([, x]) => x).join('; ')}`);
      ghiLoiForm('purchase/contracts', loiBuoc.map(([, x]) => x), { key: v.code.trim(), code: 'FORM-THIEU' });
      if (!loiBuoc.some(([b]) => b === buoc)) setBuoc(loiBuoc[0]![0]);
      return;
    }
    setDaKiem(false);
    setBusy(true); setErr('');
    try {
      const { code: so, ...body } = v;
      await purchaseApi.saveContract(so.trim(), isNew, { ...body, signedDate: body.signedDate || null, startDate: body.startDate || null, endDate: body.endDate || null, liquidatedDate: body.liquidatedDate || null });
      void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] });
      await qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] });
      setEditing(false);
      if (isNew) navigate(hopDongPath(so.trim(), co?.hasItems ? 'hang-hoa' : 'dieu-khoan', base), { replace: true });
    } catch (e) { setErr(errorText(e)); ghiLoiForm('purchase/contracts', [errorText(e)], { key: v.code.trim(), code: 'HD-GHI' }); } finally { setBusy(false); }
  };
  const cancel = () => { setErr(''); setDaKiem(false); if (isNew) navigate(-1); else { setEditing(false); if (c) setV(fromRow(c)); } };
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: Gửi duyệt · Duyệt · Từ chối · Huỷ (đóng góp)
  const chuyen = async (act: 'submit' | 'approve' | 'reject' | 'cancel') => {
    const reason = act === 'reject' || act === 'cancel' ? await lyDo.hoi(act === 'reject' ? { title: `Từ chối hợp đồng ${code}`, label: 'Lý do từ chối', placeholder: 'Người lập sẽ thấy để sửa rồi gửi duyệt lại' } : { title: `Huỷ hợp đồng ${code}`, label: 'Lý do huỷ', note: 'Hợp đồng đã huỷ không lập chứng từ theo được nữa.' }) : '';
    if (reason === null) return;
    if (act === 'approve' && !window.confirm(`Duyệt hợp đồng ${code}? Hợp đồng chuyển sang Đang hiệu lực, lập chứng từ theo hợp đồng được.`)) return;
    setBusy(true); setErr('');
    try {
      await purchaseApi.contractAction(code, act, reason);
      void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] });
      await qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] });
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  // Bước tiếp gợi ý: chưa có giá → khai giá; đủ → lập đơn.
  const nextHint = isNew ? (laMua ? 'Ghi thông tin hợp đồng để khai giá mua, chính sách.' : 'Ghi thông tin hợp đồng rồi khai điều khoản, kỳ thanh toán, tệp.')
    : !c ? '' : c.status === 'liquidated' ? 'Hợp đồng đã thanh lý — chỉ xem.'
    : !laMua ? (co?.hasSchedule ? 'Khai kỳ thanh toán để theo dõi đến hạn, lập đề nghị thanh toán.' : '')
    : c.pricedItems === 0 ? 'Bước tiếp: khai giá mua (bước 4).'
    : c.status === 'active' ? 'Hợp đồng đã đủ thông tin, có thể lập đơn đặt hàng.' : 'Chuyển trạng thái "Đang hiệu lực" để đơn đặt hàng tự lấy hợp đồng này.';
  const giaText = c ? (c.skus.length ? `${c.pricedItems}/${c.skus.length}` : String(c.pricedItems)) : '';
  const daXong = (b: Buoc) => !c ? false : b === 'thong-tin' ? true : b === 'hang-hoa' ? c.skus.length > 0 || c.brandCodes.length > 0 : b === 'dieu-khoan' ? Boolean(c.deliveryPlace || c.returnTerms || c.penaltyPct || c.freightBy) : b === 'gia' ? c.pricedItems > 0 : b === 'scan' ? c.status === 'liquidated' : c.documents > 0;
  const form = FORM_BUOC.includes(buoc);
  return (
    <>
      {lyDo.hop}
      <PageHeader title={base === DM_BASE ? 'Hợp đồng' : 'Hợp đồng mua hàng'} code={base === DM_BASE ? 'ACC25' : 'MH29'} helpKey="mua-hang-hop-dong" subtitle={buocHien.map(([, l]) => l).join(' → ')} />
      <div className="hd-head">
        <button className="btn btn-sm btn-ghost" title="Quay lại" onClick={() => navigate(-1)}><ArrowLeft size={15} /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hd-title">{isNew ? (nhanBan ? `Hợp đồng mới — nhân bản từ ${nhanBan}` : `${tieuDe} — thêm mới`) : <>{tieuDe} số: <span className="mono">{code}</span>{v.partnerCode ? <> — {names.partnerName(v.partnerCode)}</> : null}</>}
            {c && <span style={{ marginLeft: 8 }}>{badge(c)}</span>}{!isNew && editing && <span className="badge badge-warn" style={{ marginLeft: 6 }}>Đang sửa</span>}</div>
          {c && <div className="muted" style={{ fontSize: 11.5 }} title="Nhật ký đầy đủ (ai sửa gì, lúc nào): bước 6">Tạo: {c.createdBy || '—'}{c.createdAt ? ` · ${new Date(c.createdAt).toLocaleString('vi-VN', { hour12: false })}` : ''} · Sửa lần cuối: {c.updatedBy || '—'}{c.updatedAt ? ` · ${new Date(c.updatedAt).toLocaleString('vi-VN', { hour12: false })}` : ''}</div>}
          {nextHint && <div className="muted" style={{ fontSize: 12.5 }}>{nextHint}
            {c?.status === 'active' && c.pricedItems > 0 && <button className="btn btn-xs btn-primary" style={{ marginLeft: 8 }} onClick={() => navigate(`/mua-hang/tong-hop?moi=order&ncc=${encodeURIComponent(v.partnerCode)}&hd=${encodeURIComponent(code)}`)}>Lập đơn đặt hàng</button>}</div>}
        </div>
        {!isNew && !editing && c?.status === 'draft' && tt.sua && <><button className="btn btn-primary" disabled={busy} title="Gửi người có quyền duyệt; khi chờ duyệt không sửa được" onClick={() => void chuyen('submit')}>Gửi duyệt</button>
          <button className="btn" disabled={busy} title="Huỷ hợp đồng nháp (ghi lý do)" onClick={() => void chuyen('cancel')}>Huỷ hợp đồng</button></>}
        {!isNew && c?.status === 'pending' && <>
          {tt.duyet && <><button className="btn btn-primary" disabled={busy} onClick={() => void chuyen('approve')}>Duyệt</button><button className="btn" disabled={busy} title="Trả về Nháp, ghi lý do" onClick={() => void chuyen('reject')}>Từ chối</button></>}
          {tt.sua && <button className="btn" disabled={busy} title="Huỷ hợp đồng đang chờ duyệt (ghi lý do)" onClick={() => void chuyen('cancel')}>Huỷ hợp đồng</button>}
        </>}
        {form && tt.sua && c?.status !== 'pending' && c?.status !== 'cancelled' && (editing
          ? <><button className="btn btn-primary" disabled={busy} title={busy ? 'Đang ghi…' : 'Ghi hợp đồng (Ctrl + S)'} onClick={() => void save()}>Ghi</button><button className="btn" onClick={cancel}>Huỷ</button></>
          : <><button className="btn btn-primary" onClick={() => setEditing(true)}>Sửa</button><button className="btn" title="Hợp đồng mới chép thông tin, hàng hoá, điều khoản của hợp đồng này (giá, chính sách, tệp không chép)" onClick={() => navigate(hopDongNhanBanPath(code, base))}><Copy size={13} /> Nhân bản</button></>)}
      </div>
      <ErrorBox error={err || null} />
      {c?.status === 'pending' && <div className="alert alert-warn" style={{ marginBottom: 8 }}>Đang chờ duyệt — gửi bởi <b>{c.submittedBy || '—'}</b>{c.submittedAt ? ` lúc ${new Date(c.submittedAt).toLocaleString('vi-VN', { hour12: false })}` : ''}. Chờ duyệt thì không sửa; cần sửa: người duyệt bấm Từ chối.</div>}
      {c?.status === 'draft' && c.rejectReason && <div className="alert alert-bad" style={{ marginBottom: 8 }}>Bị từ chối: <b>{c.rejectReason}</b> — sửa rồi Gửi duyệt lại.</div>}
      {c?.status === 'cancelled' && <div className="alert alert-bad" style={{ marginBottom: 8 }}>Đã huỷ{c.cancelReason ? `: ${c.cancelReason}` : ''}. Không lập chứng từ theo hợp đồng này.</div>}
      {c?.status === 'active' && c.approvedBy && <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Duyệt bởi {c.approvedBy}{c.approvedAt ? ` · ${new Date(c.approvedAt).toLocaleString('vi-VN', { hour12: false })}` : ''}</div>}
      <div className="hd-page">
        <nav className="hd-nav">
          {buocHien.map(([k, l], i) => {
            const off = isNew && !FORM_BUOC.includes(k);
            return (
              <button key={k} type="button" className={`hd-step ${buoc === k ? 'active' : ''}`} disabled={off} title={off ? 'Ghi thông tin hợp đồng trước' : undefined} onClick={() => setBuoc(k)}>
                <span className={`hd-so ${daXong(k) ? 'xong' : ''}`}>{daXong(k) ? '✓' : i + 1}</span>
                <span>{l}{k === 'hang-hoa' && v.skus.length ? ` (${v.skus.length})` : ''}{k === 'gia' && c ? ` (${giaText})` : ''}</span>
              </button>
            );
          })}
        </nav>
        <div className="card hd-body">
          {/* [2026-11-19 12:00 AM Nguyễn Văn Thủy] bước 5 = Tệp & nhật ký như hồ sơ NCC: tệp đã có thì hiện, kéo thả / chọn để tải thêm; thanh lý; nhật ký (đóng góp) */}
          {buoc === 'scan' && !isNew && <div style={{ marginBottom: 14 }}><h4 className="mh-h4">Tệp hợp đồng, phụ lục</h4><TepDinhKem ownerType="contract" ownerId={code} defaultKind="hop_dong" simple /></div>}
          {/* [2026-11-23 12:00 AM Nguyễn Văn Thủy] bước 3: Công nợ & thanh toán lên đầu, giao nhận / đổi trả / phạt bên dưới; hợp đồng mới vẫn thấy khung (đóng góp) */}
          {buoc === 'dieu-khoan' && laMua && (c && !isNew
            ? <CongNoDieuKhoan partnerCode={c.partnerCode} contractCode={code} start={c.startDate ?? undefined} end={c.endDate ?? undefined} readOnly={c.status === 'liquidated'} />
            : <section className="hd-box" style={{ marginBottom: 10 }}>
                <h4 className="mh-h4">Công nợ &amp; điều khoản thanh toán</h4>
                <table className="mh-mini" style={{ width: '100%' }}><tbody>
                  {['Điều khoản thanh toán', 'Hạn mức công nợ'].map((t) => <tr key={t}><td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{t}</td><td className="muted" style={{ fontSize: 12.5 }}>Ghi hợp đồng xong thì khai tại đây</td></tr>)}
                </tbody></table>
              </section>)}
          {buoc === 'dieu-khoan' && <h4 className="mh-h4" style={{ marginTop: 6 }}>{laMua ? 'Giao nhận, đổi trả, phạt' : 'Điều khoản'}</h4>}
          {form ? (
            <fieldset disabled={!editing} title={editing ? undefined : 'Đang xem — bấm Sửa (hoặc nhấp đúp) để sửa'} className={editing ? '' : 'view-plain'} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }} onDoubleClick={() => !editing && tt.sua && setEditing(true)}>
              {buoc === 'thong-tin' && <ThongTinHopDong v={v} set={set} isNew={isNew} khoaNcc={Boolean(params.get('ncc'))} branchList={branchList} khoaLoai={base === MH_BASE} coDuyet={tt.duyet} loi={daKiem ? loiO : undefined} />}
              {buoc === 'hang-hoa' && <HangTheoHopDong v={v} set={set} />}
              {buoc === 'dieu-khoan' && <div className="hd-grid">
                <Field label="Địa điểm giao hàng"><input className="input" value={v.deliveryPlace} placeholder="vd Kho chi nhánh Nghệ An" onChange={(e) => set({ deliveryPlace: e.target.value })} /></Field>
                <Field label="Chi phí vận chuyển">
                  <select className="select input" value={v.freightBy} onChange={(e) => set({ freightBy: e.target.value as ContractInput['freightBy'] })}><option value="">— không ghi —</option><option value="seller">Bên bán chịu</option><option value="buyer">Bên mua chịu</option></select>
                </Field>
                <Field label="Phạt vi phạm (%)" tip="Tối đa 8% giá trị phần nghĩa vụ bị vi phạm (Điều 301 Luật Thương mại 2005)" error={phatLoi}><NumInput value={v.penaltyPct ?? 0} decimals={2} onChange={(n) => set({ penaltyPct: n || null })} /></Field>
                <Field label="Lãi chậm thanh toán (%/năm)" tip="Lãi trên số tiền chậm trả (Điều 306 Luật Thương mại 2005)"><NumInput value={v.lateInterestPct ?? 0} decimals={2} onChange={(n) => set({ lateInterestPct: n || null })} /></Field>
                <Field label="Đổi trả tối đa (% giá trị)" tip="Tỷ lệ tối đa giá trị hàng được đổi / trả trên giá trị đã mua — vd 20%"><NumInput value={v.returnPct ?? 0} decimals={2} onChange={(n) => set({ returnPct: n || null })} /></Field>
                <Field label="Đổi trả trong (ngày)" tip="Số ngày kể từ ngày nhận hàng — vd 10 ngày"><NumInput value={v.returnDays ?? 0} decimals={0} onChange={(n) => set({ returnDays: n || null })} /></Field>
                <Field label="Đổi trả" full><input className="input" value={v.returnTerms} placeholder="vd Đổi hàng lỗi, móp; trả hàng còn hạn dưới 60 ngày" onChange={(e) => set({ returnTerms: e.target.value })} /></Field>
                {co?.group === 'purchase' && <Field label="Hạn mức mỗi giao dịch" tip="Đơn đặt / phiếu nhập (chưa thuế) vượt số này phải duyệt ngoại lệ — dùng cho hồ sơ mua lẻ HO khai sẵn (bỏ trống = không giới hạn)"><NumInput value={v.txLimit ?? 0} decimals={0} onChange={(n) => set({ txLimit: n || null })} /></Field>}
                {co?.hasApplications && <Field label="Hạn mức công nợ tối đa mỗi đơn vị" tip="Khung HO: đơn vị đăng ký áp dụng không được khai hạn mức công nợ vượt số này (bỏ trống = không giới hạn)"><NumInput value={v.branchCreditMax ?? 0} decimals={0} onChange={(n) => set({ branchCreditMax: n || null })} /></Field>}
                {co?.hasDeposit && <Field label="Tiền đặt cọc" tip="Số tiền cọc theo hợp đồng"><NumInput value={v.deposit ?? 0} decimals={0} onChange={(n) => set({ deposit: n || null })} /></Field>}
                {co?.hasRenewal && <>
                  <Field label="Gia hạn"><label className="checkbox"><input type="checkbox" checked={v.autoRenew} onChange={(e) => set({ autoRenew: e.target.checked })} /> Tự gia hạn khi hết hạn</label></Field>
                  <Field label="Báo trước (ngày)" tip="Nhắc trước ngày hết hạn bao nhiêu ngày để gia hạn / thanh lý"><NumInput value={v.renewNoticeDays ?? 0} decimals={0} onChange={(n) => set({ renewNoticeDays: n || null })} /></Field>
                </>}
                <DieuKhoanKhac v={v} set={set} />
                {laMua && <div className="muted full" style={{ fontSize: 12 }}>Chiết khấu, khuyến mại, thưởng: khai ở bước 4 Giá mua và chính sách.</div>}
              </div>}
              {buoc === 'scan' && <>
                <h4 className="mh-h4">Thanh lý hợp đồng <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>(bấm Sửa để tích thanh lý)</span></h4>
                <div className="hd-grid">
                  <Field label="Thanh lý">
                    <label className="checkbox"><input type="checkbox" checked={v.status === 'liquidated'} onChange={(e) => set({ status: e.target.checked ? 'liquidated' : 'active', liquidatedDate: e.target.checked ? (v.liquidatedDate ?? today()) : null })} /> Đã thanh lý — không lập chứng từ mới theo hợp đồng này</label>
                  </Field>
                  {v.status === 'liquidated' && <>
                    <Field label="Ngày thanh lý"><input className="input" type="date" value={v.liquidatedDate ?? ''} onChange={(e) => set({ liquidatedDate: e.target.value || null })} /></Field>
                    <Field label="Ghi chú thanh lý" full><input className="input" value={v.liquidationNote} placeholder="vd Đã đối chiếu công nợ, quyết toán thưởng" onChange={(e) => set({ liquidationNote: e.target.value })} /></Field>
                  </>}
                </div>
              </>}
            </fieldset>
          ) : buoc === 'gia' && c ? (
            <GiaVaChinhSach partnerCode={c.partnerCode} contractCode={code} gomThue={c.pricesIncludeVat} brands={c.brandCodes} skus={c.skus} start={c.startDate ?? undefined} end={c.endDate ?? undefined} readOnly={c.status === 'liquidated'} />
          ) : buoc === 'ky-tt' && c ? (
            <KyThanhToan code={code} value={c.value} readOnly={c.status === 'liquidated' || !tt.sua} co={{ hasAcceptance: co?.hasAcceptance, hasReconcile: co?.hasReconcile, hasDeposit: co?.hasDeposit, group: co?.group }} hd={{ partnerCode: c.partnerCode, partnerName: c.partnerName, deposit: c.deposit, startDate: c.startDate, custom: c.custom }} />
          ) : buoc === 'dang-ky' && c ? (
            <DangKyApDung contract={c} coSua={Boolean(tt.sua)} coDuyet={Boolean(tt.duyet)} />
          ) : buoc === 'phu-luc' && c ? (
            <PhuLucHopDong contract={c} coSua={Boolean(tt.sua)} coDuyet={Boolean(tt.duyet)} />
          ) : buoc === 'chung-tu' && det.data ? (
            <ChungTuHopDong code={code} partnerCode={det.data.contract.partnerCode} active={det.data.contract.status === 'active'} docs={det.data.documents} start={det.data.contract.startDate ?? undefined} />
          ) : <Loading />}
          {buoc === 'scan' && !isNew && <div style={{ marginTop: 16 }}><LichSu contractCode={code} title="Nhật ký hợp đồng — ghi hợp đồng, giá mua, chính sách, tệp (ai làm, lúc nào, đổi gì)" empty="Chưa có thay đổi nào được ghi." /></div>}
        </div>
      </div>
    </>
  );
}

/** Nhãn hàng + mặt hàng ghi trong hợp đồng (trống cả hai = mọi hàng của NCC). Mã hàng hiện kèm nhãn của mã. */
function HangTheoHopDong({ v, set }: { v: ContractInput; set: (p: Partial<ContractInput>) => void }) {
  const brands = useBrands();
  const nccBrands = useSupplierBrands(v.partnerCode || undefined);
  const brandName = (b: string) => brands.find((x) => x.code === b)?.name ?? b;
  const info = useQuery({ queryKey: ['mua-hang', 'lookup', v.skus.join(',')], enabled: v.skus.length > 0, staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(v.skus) });
  const prod = new Map((info.data ?? []).map((p) => [p.sku, p]));
  const [busy, setBusy] = useState('');
  const addBrandItems = async () => {
    setBusy('Đang lấy mã…');
    try {
      const lists = await Promise.all(v.brandCodes.map((b) => api.get<{ sku: string }[]>('/api/v1/products', { brand: b, status: 'active', pageSize: 5000 })));
      const add = lists.flat().map((p) => p.sku).filter((s) => !v.skus.includes(s));
      set({ skus: [...v.skus, ...add] });
      setBusy(add.length ? '' : 'Không có mã mới');
    } catch (e) { setBusy(errorText(e)); }
  };
  return (
    <fieldset className="fgroup full">
      <legend>Hàng theo hợp đồng <span className="muted" style={{ fontWeight: 400 }}>— để trống = mọi hàng của nhà cung cấp</span></legend>
      <div className="field full">
        <label>Nhãn hàng ({v.brandCodes.length})</label>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {v.brandCodes.map((b) => <span key={b} className="mh-brand-chip">{brandName(b)} <span className="mono muted">{b}</span> <button type="button" className="btn btn-xs btn-ghost" title="Bỏ nhãn này" onClick={() => set({ brandCodes: v.brandCodes.filter((x) => x !== b) })}><X size={11} /></button></span>)}
          <div style={{ width: 260 }}><BrandInput key={v.brandCodes.length} value="" brands={brands.filter((b) => !v.brandCodes.includes(b.code))} prefer={nccBrands} onChange={(b) => b && set({ brandCodes: [...v.brandCodes, b] })} /></div>
          {v.brandCodes.length > 0 && <button type="button" className="btn btn-sm" onClick={() => void addBrandItems()} title="Thêm vào danh sách mặt hàng mọi mã đang dùng của các nhãn đã chọn">Lấy mọi mã của nhãn đã chọn</button>}
          {busy && <span className="muted" style={{ fontSize: 12 }}>{busy}</span>}
        </div>
      </div>
      <div className="field full">
        <label>Mặt hàng ({v.skus.length})</label>
        <div style={{ width: 380, marginBottom: 6 }}><ItemPicker key={v.skus.length} brands={v.brandCodes} value="" onChange={(s) => s && !v.skus.includes(s) && set({ skus: [...v.skus, s] })} placeholder={v.brandCodes.length ? 'Thêm mã thuộc nhãn đã chọn: gõ mã hoặc tên' : 'Thêm mã: gõ mã hoặc tên mặt hàng'} /></div>
        {v.skus.length > 0 && (
          <div className="scroll-box" style={{ maxHeight: 220 }}>
            <table className="mh-mini">
              <thead><tr><th>STT</th><th>Mã hàng</th><th>Tên hàng</th><th title="Nhãn của mặt hàng theo danh mục (cây nhóm hàng)">Nhãn hàng</th><th /></tr></thead>
              <tbody>{v.skus.map((s, i) => { const p = prod.get(s); return (
                <tr key={s}><td>{i + 1}</td><td className="mono">{s}</td><td>{p?.name ?? ''}</td><td>{p?.brandCode ? `${brandName(p.brandCode)} (${p.brandCode})` : <span className="muted">chưa có nhãn</span>}{p && v.brandCodes.length > 0 && !v.brandCodes.includes(p.brandCode ?? '') && <span className="mh-bad" style={{ marginLeft: 6 }}>không thuộc nhãn đã chọn — bỏ mã hoặc thêm nhãn</span>}</td>
                  <td><button type="button" className="btn btn-xs btn-ghost" title="Bỏ mã này" onClick={() => set({ skus: v.skus.filter((x) => x !== s) })}><X size={11} /></button></td></tr>); })}</tbody>
            </table>
          </div>
        )}
      </div>
    </fieldset>
  );
}

/** Chứng từ lập theo hợp đồng + công nợ của hợp đồng. */
function ChungTuHopDong({ code, partnerCode, active, docs, start }: { code: string; partnerCode: string; active: boolean; docs: StoredDoc[]; start?: string }) {
  const navigate = useNavigate();
  return (
    <>
      <div className="row" style={{ gap: 6, marginBottom: 6 }}>
        <button type="button" className="btn btn-sm btn-primary" disabled={!active} title={active ? 'Đơn đặt điền sẵn NCC + hợp đồng; giá, chiết khấu tự lấy theo hợp đồng' : 'Chỉ lập đơn theo hợp đồng đang hiệu lực'}
          onClick={() => navigate(`/mua-hang/tong-hop?moi=order&ncc=${encodeURIComponent(partnerCode)}&hd=${encodeURIComponent(code)}`)}><Plus size={13} /> Lập đơn đặt hàng theo hợp đồng</button>
      </div>
      <table className="mh-mini"><thead><tr><th>Ngày</th><th>Số phiếu</th><th>Loại</th><th>Chi nhánh</th><th className="num">Tổng tiền</th><th>Trạng thái</th></tr></thead>
        <tbody>{[...docs].sort((a, b) => b.docDate.localeCompare(a.docDate)).map((x) => (
          <tr key={x.id} style={{ cursor: 'pointer' }} title="Bấm đúp để mở phiếu" onDoubleClick={() => navigate(`/mua-hang/tong-hop?mo=${encodeURIComponent(x.docNo)}`)}>
            <td>{dmy(x.docDate)}</td><td className="mono">{x.docNo}</td><td>{KIND_LABEL[x.kind]}</td><td>{x.branchCode}</td><td className="num">{vnd(x.totals.total)}</td><td><span className={`badge ${statusBadge(x.status)}`}>{STATUS_LABEL[x.status]}</span></td></tr>))}
          {!docs.length && <tr><td colSpan={6} className="muted">Chưa có chứng từ lập theo hợp đồng.</td></tr>}</tbody></table>
      <h4 className="mh-h4" style={{ marginTop: 14 }}>Công nợ theo hợp đồng</h4>
      <CongNoHopDong code={code} from={start} />

    </>
  );
}

/** Công nợ của một hợp đồng: số dư đầu, phát sinh, còn phải trả + từng bút toán. */
function CongNoHopDong({ code, from }: { code: string; from?: string }) {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['mua-hang', 'contract-debts', code], queryFn: () => purchaseApi.contractDebts({ from: from || '2000-01-01', to: today(), contractCode: code, detail: true }) });
  if (!q.data) return q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />;
  const r = q.data.rows[0];
  return (
    <>
      <div className="row" style={{ gap: 16, marginBottom: 6, alignItems: 'center' }}>
        <span>Phát sinh nợ: <b>{vnd(r?.debit)}</b></span><span>Phát sinh có: <b>{vnd(r?.credit)}</b></span>
        <span>Còn phải trả: <b>{vnd((r?.closeCredit ?? 0) - (r?.closeDebit ?? 0))}</b></span>
        <button type="button" className="btn btn-sm" onClick={() => navigate(`/mua-hang/cong-no-hop-dong?hd=${encodeURIComponent(code)}`)}>Mở sổ công nợ theo hợp đồng (MH30)</button>
      </div>
      <table className="mh-mini"><thead><tr><th>Ngày</th><th>Số chứng từ</th><th>Diễn giải</th><th>TK</th><th className="num">Nợ</th><th className="num">Có</th><th className="num">Còn phải trả</th></tr></thead>
        <tbody>{q.data.lines.map((l, i) => <tr key={i}><td>{dmy(l.date)}</td><td className="mono">{l.docNo}</td><td>{l.description}</td><td className="mono">{l.account}</td><td className="num">{vnd(l.debit)}</td><td className="num">{vnd(l.credit)}</td><td className="num">{vnd(l.balance)}</td></tr>)}
          {!q.data.lines.length && <tr><td colSpan={7} className="muted">Chưa có bút toán công nợ theo hợp đồng (phiếu nhập / trả tiền thuộc hợp đồng đã duyệt mới lên sổ).</td></tr>}</tbody></table>
    </>
  );
}

// [2026-11-25 12:00 AM Nguyễn Văn Thủy] bộ ô Thông tin hợp đồng dùng chung: bước 1 của MH29 và hộp Thêm hợp đồng nhanh (nút + ở ô Hợp đồng của phiếu) (đóng góp)
/** Ô nhập thông tin hợp đồng: số, tên, NCC, ngày ký, hiệu lực, chi nhánh áp dụng, người ký, trạng thái, giá trị, ghi chú. */
export function ThongTinHopDong({ v, set, isNew, khoaNcc, branchList, khoaLoai, coDuyet = true, loi = {} }: { v: ContractInput & { code: string }; set: (p: Partial<ContractInput & { code: string }>) => void; isNew: boolean; khoaNcc?: boolean; branchList: ReturnType<typeof useBranches>['data'] & object; /** MH29: chỉ hợp đồng mua hàng hoá. */ khoaLoai?: boolean; /** Có quyền duyệt: được ghi thẳng Đang hiệu lực. */ coDuyet?: boolean; /** Lỗi từng ô (sau khi bấm Ghi): viền đỏ + chữ đỏ dưới ô. */ loi?: LoiHopDong }) {
  const names = useNames();
  const loaiHd = useContractTypes();
  const loaiV = loaiHd.byCode.get(v.type);
  const doiTac = loaiV?.flags.partnerKind ?? 'supplier';
  const nhanDoiTac = doiTac === 'any' ? 'Đối tác' : DOI_TAC_LOAI[doiTac];
  const kindPick = doiTac === 'supplier' ? 'supplier' : doiTac === 'customer' ? 'customer' : undefined;
  return (
    <div className="hd-grid">
      <Field label="Loại hợp đồng (*)" tip="Khuôn của hợp đồng: quyết định các bước, trường hiện trên form (Danh mục › Loại hợp đồng). Không đổi được sau khi ghi">
        {isNew && !khoaLoai
          ? <select className="select input" value={v.type} onChange={(e) => set({ type: e.target.value, custom: {} })}>{loaiHd.active.map((t) => <option key={t.code} value={t.code}>{t.flags.ma} · {t.name}</option>)}</select>
          : <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}>{loaiV ? `${loaiV.flags.ma} · ${loaiV.name}` : v.type}</div>}
      </Field>
      <Field label="Số hợp đồng (*)" error={loi.code} tip="Số in trên hợp đồng / phụ lục, vd 05/2026/HĐMB-VC — là mã hợp đồng trên đơn đặt, phiếu nhập, bút toán; không đổi sau khi ghi">
        <input className="input mono" value={v.code} disabled={!isNew} title={isNew ? undefined : "Số hợp đồng đã lưu không đổi được — cần số khác thì Nhân bản"} autoFocus={isNew} placeholder="vd 05/2026/HĐMB-VC" onChange={(e) => set({ code: e.target.value.replace(/\s+/g, '') })} />
      </Field>
      <Field label="Tên hợp đồng" tip="Trống = tự đặt theo loại + tên đối tác"><input className="input" value={v.name} placeholder={v.partnerCode ? `${loaiV?.name ?? 'Hợp đồng'} ${names.partnerName(v.partnerCode)}` : ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label={`${nhanDoiTac}${doiTac === 'any' ? '' : ' (*)'}`} error={loi.partnerCode}>
        {isNew && !khoaNcc ? <PartnerPicker value={v.partnerCode} onChange={(p) => set({ partnerCode: p })} activeOnly kind={kindPick} addKind={kindPick} />
          : <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}><b className="mono">{v.partnerCode}</b> {names.partnerName(v.partnerCode)}</div>}
      </Field>
      <Field label="Ngày ký (*)" error={loi.signedDate}><input className="input" type="date" value={v.signedDate ?? ''} onChange={(e) => set({ signedDate: e.target.value || null })} /></Field>
      <Field label="Hiệu lực từ (*)" error={loi.startDate}><input className="input" type="date" value={v.startDate ?? ''} onChange={(e) => set({ startDate: e.target.value || null })} /></Field>
      <Field label="Hiệu lực đến" tip="Trống = không thời hạn" error={loi.endDate}><input className="input" type="date" value={v.endDate ?? ''} onChange={(e) => set({ endDate: e.target.value || null })} /></Field>
      <BranchMultiSelect label="Chi nhánh áp dụng" value={v.branchCodes.join(',')} onChange={(x) => set({ branchCodes: x ? x.split(',') : [] })} branches={branchList} />
      <Field label="Người ký bên bán" tip="Họ tên, chức vụ người đại diện ký của NCC"><input className="input" value={v.signerSeller} placeholder="vd Nguyễn Văn A — Giám đốc" onChange={(e) => set({ signerSeller: e.target.value })} /></Field>
      <Field label="Người ký bên mua" tip="Họ tên, chức vụ người đại diện ký bên mình"><input className="input" value={v.signerBuyer} onChange={(e) => set({ signerBuyer: e.target.value })} /></Field>
      <Field label="Trạng thái" tip="Nháp: đang thương lượng — ghi xong bấm Gửi duyệt. Đang hiệu lực (đã duyệt): lập chứng từ theo hợp đồng được. Người có quyền duyệt ghi thẳng Đang hiệu lực được. Thanh lý ở bước Tệp, thanh lý">
        <select className="select input" value={v.status} disabled={v.status === 'liquidated' || v.status === 'pending' || v.status === 'cancelled' || (!coDuyet && v.status !== 'active')} title={v.status === 'pending' ? 'Đang chờ duyệt — dùng nút Duyệt / Từ chối' : v.status === 'cancelled' ? 'Hợp đồng đã huỷ' : v.status === 'liquidated' ? 'Hợp đồng đã thanh lý' : !coDuyet && v.status !== 'active' ? 'Hợp đồng mới ghi Nháp rồi bấm Gửi duyệt — người có quyền duyệt mới đặt Đang hiệu lực' : undefined} onChange={(e) => set({ status: e.target.value as ContractStatus })}>
          <option value="draft">Nháp</option>{(coDuyet || v.status === 'active') && <option value="active">Đang hiệu lực</option>}{v.status === 'liquidated' && <option value="liquidated">Đã thanh lý</option>}{v.status === 'pending' && <option value="pending">Chờ duyệt</option>}{v.status === 'cancelled' && <option value="cancelled">Đã huỷ</option>}
        </select>
      </Field>
      {/* [2026-11-26 05:30 PM Nguyễn Văn Thủy] MH29 — giá chưa thuế là chuẩn: hợp đồng ghi giá gồm thuế thì khai ở đây, giá trị / bảng giá quy về chưa thuế (đóng góp) */}
      <Field label="Giá ghi trên hợp đồng" tip="Văn bản hợp đồng ghi giá gồm thuế thì chọn Gồm thuế: gõ theo giá gồm thuế, phần mềm quy về chưa thuế (giá trị theo thuế suất bên cạnh, bảng giá theo thuế suất từng mặt hàng). Mọi phiếu, báo cáo vẫn tính theo giá chưa thuế">
        <select className="select input" value={v.pricesIncludeVat ? '1' : ''} onChange={(e) => set({ pricesIncludeVat: e.target.value === '1', vatRate: e.target.value === '1' ? (v.vatRate ?? 8) : null })}>
          <option value="">Chưa thuế GTGT</option><option value="1">Gồm thuế GTGT</option>
        </select>
      </Field>
      {v.pricesIncludeVat && <Field label="Thuế suất quy đổi (%)" tip="Dùng quy đổi giá trị hợp đồng gồm thuế ↔ chưa thuế"><NumInput value={v.vatRate ?? 0} decimals={0} onChange={(n) => set({ vatRate: n })} /></Field>}
      <Field label="Giá trị hợp đồng (chưa thuế)" tip="Tổng giá trị cam kết chưa thuế GTGT (nếu có) — Tình hình thực hiện hợp đồng (MH35) so tiến độ theo số này"><NumInput value={v.value ?? 0} decimals={0} onChange={(n) => set({ value: n || null })} /></Field>
      {v.pricesIncludeVat && <Field label="Giá trị gồm thuế (quy đổi)" tip="Gõ giá trị ghi trên hợp đồng (gồm thuế) — lưu là giá trị chưa thuế"><NumInput value={v.value ? Math.round(v.value * (1 + (v.vatRate ?? 0) / 100)) : 0} decimals={0} onChange={(n) => set({ value: n ? Math.round(n / (1 + (v.vatRate ?? 0) / 100)) : null })} /></Field>}
      <Field label="Kiểu giá trị" tip="Dự kiến: chứng từ vượt giá trị chỉ cảnh báo. Hạn mức cứng: chặn chứng từ làm vượt giá trị hợp đồng">
        <select className="select input" value={v.valueMode} onChange={(e) => set({ valueMode: e.target.value as ContractInput['valueMode'] })}><option value="estimate">Dự kiến (cảnh báo khi vượt)</option><option value="cap">Hạn mức cứng (chặn khi vượt)</option></select>
      </Field>
      <Field label="Đơn vị ký" tip="Đơn vị đứng tên ký hợp đồng (HO hoặc chi nhánh được uỷ quyền); trống = công ty">
        <select className="select input" value={v.signingUnit} onChange={(e) => set({ signingUnit: e.target.value })}><option value="">Công ty</option>{(branchList ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.name}</option>)}</select>
      </Field>
      <Field label="Người phụ trách" tip="Người theo dõi thực hiện hợp đồng"><input className="input" value={v.owner} placeholder="vd Kế toán mua hàng" onChange={(e) => set({ owner: e.target.value })} /></Field>
      <Field label="Ghi chú"><input className="input" value={v.note} placeholder="Phạm vi, hồ sơ kèm theo…" onChange={(e) => set({ note: e.target.value })} /></Field>
      {(loaiV?.flags.fields ?? []).length > 0 && <>
        <div className="field-title full">Thông tin riêng — {loaiV!.name}</div>
        {loaiV!.flags.fields.map((f) => <Field key={f} label={f}><input className="input" value={v.custom[f] ?? ''} onChange={(e) => set({ custom: { ...v.custom, [f]: e.target.value } })} /></Field>)}
      </>}
    </div>
  );
}

/** Điều khoản khác ngoài điều khoản chuẩn: mỗi dòng một tiêu đề + nội dung (hợp tác truyền thông, Ecom, livestream, trưng bày…). */
function DieuKhoanKhac({ v, set }: { v: ContractInput; set: (p: Partial<ContractInput>) => void }) {
  const sua = (i: number, p: Partial<{ title: string; content: string }>) => set({ otherTerms: v.otherTerms.map((t, k) => (k === i ? { ...t, ...p } : t)) });
  return (
    <div className="field full">
      <label>Điều khoản khác ({v.otherTerms.length})</label>
      {v.otherTerms.map((t, i) => (
        <div key={i} className="row" style={{ gap: 6, marginBottom: 4 }}>
          <input className="input" style={{ width: 240 }} value={t.title} placeholder="Tiêu đề, vd Hợp tác livestream" onChange={(e) => sua(i, { title: e.target.value })} />
          <input className="input" style={{ flex: 1 }} value={t.content} placeholder="Nội dung điều khoản" onChange={(e) => sua(i, { content: e.target.value })} />
          <button type="button" className="btn btn-xs btn-ghost" title="Bỏ điều khoản này" onClick={() => set({ otherTerms: v.otherTerms.filter((_, k) => k !== i) })}><X size={11} /></button>
        </div>))}
      <button type="button" className="btn btn-sm" onClick={() => set({ otherTerms: [...v.otherTerms, { title: '', content: '' }] })}><Plus size={13} /> Thêm điều khoản</button>
    </div>
  );
}

export type LoiHopDong = Partial<Record<'code' | 'partnerCode' | 'signedDate' | 'startDate' | 'endDate', string>>;
/** Lỗi từng ô bước Thông tin hợp đồng. tenDoiTac = null: loại hợp đồng không bắt buộc đối tác. */
export function loiHopDong(v: ContractInput & { code: string }, tenDoiTac: string | null): LoiHopDong {
  const l: LoiHopDong = {};
  if (!v.code.trim()) l.code = 'Nhập số hợp đồng';
  if (tenDoiTac && !v.partnerCode) l.partnerCode = `Chọn ${tenDoiTac}`;
  if (!v.signedDate) l.signedDate = 'Nhập ngày ký';
  if (!v.startDate) l.startDate = 'Nhập ngày hiệu lực từ';
  if (v.startDate && v.endDate && v.endDate < v.startDate) l.endDate = 'Hiệu lực đến phải sau ngày hiệu lực từ';
  return l;
}

/** Hợp đồng mới để trống (ngày ký / hiệu lực = hôm nay, đang hiệu lực) — dùng cho hộp Thêm hợp đồng nhanh. */
export const hopDongTrong = empty;
