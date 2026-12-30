/**
 * CHÍNH SÁCH THƯƠNG MẠI NHÀ CUNG CẤP (MH04).
 * [2026-12-16 Nguyễn Văn Thủy] CSTM — gom còn NĂM thẻ theo đúng luồng làm việc (đóng góp):
 *  Tổng quan (số chính, biểu đồ, việc cần xử lý) → Chính sách (mọi chính sách trong + ngoài hợp đồng) → Chờ duyệt → Thực hiện & đối chiếu → Báo cáo.
 *  - Thêm = một nút "+ Thêm chính sách" (có đọc từ bản scan) · mở = trang chi tiết · sửa = form. Không còn khung chi tiết thứ hai dưới bảng.
 *  - Bảng chung: lọc từng cột, ẩn / hiện cột, Xuất Excel; cột ít dùng ẩn sẵn.
 *  - Dự kiến do người lập ước tính; đã hạch toán đọc từ chứng từ đã ghi sổ (không bảng riêng).
 */
import { ChevronDown } from 'lucide-react';
import { useInXuatMan } from '@/lib/auth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { CS_INFO, CS_LIST, KT_LIST, KT_NAME, csOf, ktOf, scopeBranches, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { Loading, Modal } from '@/components/ui';
import { PartnerPicker } from '@/components/pickers';
import { useScreenActions } from '@/lib/screenActions';
import { KIND_HINT, ruleText } from './quyTac';
import { ALL_KINDS, PolicyForm, newPolicy } from './PolicyForm';
import { CAC_TRANG_THAI, TEN_TRANG_THAI, badgeTrangThai, docStatusOf, trangThaiCs, type TrangThaiCs } from './trang-thai';
import { giaTriTheoChinhSach, mucHoTro, type GiaTri } from './gia-tri';
import { today, useMuaHang, useNames } from '../du-lieu';
import { GiaVaChinhSach } from '../hop-dong/GiaVaChinhSach';
import { ChoDuyet, TheoDoiThucHien } from './TheoDoiThucHien';
import { TongQuanCs } from './TongQuanCs';
import { BaoCaoThe, Doan, catGon, NGUON, dungNguon, type KieuBc, type Nguon } from './BaoCaoThe';
import { QuetCs } from './QuetCs';
import { NutThemCs, duongChiTietCs } from './NutThemCs';
import { duongTaoDon, taoDonDuoc } from './don-dat';
import { hieuLuc, loaiText } from './loai-text';
import { MaTranMua } from './so-sanh/MaTranMua';
import { useWorkBranchName } from '@/components/ChiNhanhLamViec';
import '../mua-hang.css';
import './so-sanh/so-sanh.css';
import './chinh-sach.css';

export { loaiText };
/** Loại lập được ở đây (ngoài hợp đồng); hạn thanh toán, hạn mức công nợ là điều khoản — khai ở hợp đồng / hồ sơ NCC. */
const KHAI_O_DAY: PolicyKind[] = ALL_KINDS.filter((k) => k !== 'payment_term' && k !== 'credit_limit');
type Tab = 'tong-quan' | 'ds' | 'duyet' | 'thuc-hien' | 'bao-cao';
const TABS: [Tab, string][] = [['tong-quan', 'Tổng quan'], ['ds', 'Chính sách'], ['duyet', 'Chờ duyệt'], ['thuc-hien', 'Thực hiện & đối chiếu'], ['bao-cao', 'Báo cáo']];
/** Địa chỉ cũ (liên kết đã lưu, màn khác dẫn tới) → thẻ Báo cáo. */
const THE_CU: Record<string, KieuBc> = { ncc: 'ncc', loai: 'nhom', kt: 'kt', 'hach-toan': 'tung' };

export function ChinhSachPage() {
  const { khoaXuat } = useInXuatMan(); // [2026-12-29 06:41 PM Nguyễn Văn Thủy] VFER-G4 — nút Xuất Excel theo mã export của MH04 (đóng góp)
  const navigate = useNavigate();
  const { data, isLoading, refresh } = useMuaHang();
  const tt = useScreenActions('mua-hang.chinh-sach');
  const names = useNames();
  const [params, setParams] = useSearchParams();
  const theThuc = params.get('the') ?? '';
  const ncc = params.get('ncc') ?? ''; const ttLoc = (params.get('tt') ?? '') as TrangThaiCs | ''; const nguon = (params.get('nguon') ?? '') as Nguon; const loaiLoc = params.get('loai') ?? ''; const ktLoc = params.get('kt') ?? ''; const hdLoc = params.get('hd') ?? '';
  const tab: Tab = THE_CU[theThuc] ? 'bao-cao' : (TABS.some(([k]) => k === theThuc) ? theThuc : ncc || ttLoc ? 'ds' : 'tong-quan') as Tab;
  const kieu = (THE_CU[theThuc] ?? (['ds', 'ncc', 'nhom', 'kt', 'tung'].includes(params.get('xem') ?? '') ? params.get('xem') : 'ds')) as KieuBc;
  /** Sang thẻ khác với đúng các điều kiện lọc đưa vào (điều kiện cũ bỏ). */
  const denThe = (the: string, loc: Record<string, string> = {}) => setParams(new URLSearchParams({ ...(the === 'tong-quan' ? {} : { the }), ...Object.fromEntries(Object.entries(loc).filter(([, v]) => v)) }), { replace: the === tab });
  const doi = (x: Record<string, string>) => setParams((cu) => { const n = new URLSearchParams(cu); n.set('the', tab); for (const [k, v] of Object.entries(x)) if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });

  // [2026-12-16 07:45 PM Nguyễn Văn Thủy] CSTM — thẻ Chính sách mở ma trận so sánh trước (dễ nhìn NCC nào cho gì ở đâu); danh sách đầy đủ ở nút Danh sách / khi đang lọc (đóng góp)
  const coLoc = Boolean(ncc || ttLoc || params.get('loai') || params.get('kt') || params.get('hd') || nguon);
  const kieuDs = (params.get('kieu') ?? (coLoc ? 'ds' : 'so-sanh')) as 'ds' | 'so-sanh';
  const cnLv = useWorkBranchName(); const xuatMt = useRef<(() => void) | null>(null);
  const [editing, setEditing] = useState<Policy | null>(null);
  const [quet, setQuet] = useState(false);
  const [giaNgoai, setGiaNgoai] = useState(false);
  const [traLoai, setTraLoai] = useState(false);
  const now = today();
  const all = useMemo(() => data?.policies ?? [], [data?.policies]);
  const gt = useMemo(() => giaTriTheoChinhSach(all, data?.docs ?? []), [all, data?.docs]);
  const g = (p: Policy): GiaTri => gt.get(p.code) ?? { duKien: null, daHachToan: 0, conLai: null, chungTu: [] };
  const st = (p: Policy) => trangThaiCs(p, now);
  const coSo = useMemo(() => all.filter((p) => (!ncc || p.scope.partnerCode === ncc) && dungNguon(p, nguon) && (!loaiLoc || csOf(p) === loaiLoc) && (!ktLoc || ktOf(p) === ktLoc) && (!hdLoc || p.scope.contractCode === hdLoc)), [all, ncc, nguon, loaiLoc, ktLoc, hdLoc]);
  const ds = useMemo(() => coSo.filter((p) => !ttLoc || st(p) === ttLoc).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.code.localeCompare(a.code)), [coSo, ttLoc, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const them = (k: PolicyKind, rule?: Record<string, unknown>) => setEditing(newPolicy(k, ncc ? { partnerCode: ncc } : {}, rule));
  const choDuyet = all.filter((p) => p.docStatus === 'pending').length;
  const cnText = (p: Policy) => scopeBranches(p.scope).map(names.branchName).join(', ') || 'Mọi chi nhánh';
  const gio = (x?: string | null) => (x ? new Date(x).toLocaleString('vi-VN', { hour12: false }) : '');

  const cols: Column<Policy>[] = [
    { key: 'code', header: 'Mã', width: 150, render: (p) => <Link className="cstm-ma" to={duongChiTietCs(p)}>{p.code}</Link> },
    { key: 'name', header: 'Tên chính sách', width: 250, className: 'cs-cat rong' },
    { key: 'ncc', header: 'Nhà cung cấp', width: 180, className: 'cs-cat', value: (p) => (p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) || p.scope.partnerCode : 'Mọi NCC') },
    { key: 'loai', header: 'Loại', width: 140, className: 'cs-cat', value: loaiText },
    { key: 'muc', header: 'Mức hưởng', width: 115, value: mucHoTro },
    { key: 'hd', header: 'Hợp đồng', width: 110, className: 'cs-cat hep', value: (p) => p.scope.contractCode ?? '', render: (p) => (p.scope.contractCode ? <Link to={`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(p.scope.contractCode)}&the=gia`}>{p.scope.contractCode}</Link> : <span className="muted">Ngoài HĐ</span>) },
    { key: 'hl', header: 'Hiệu lực', width: 170, value: hieuLuc },
    { key: 'st', header: 'Trạng thái', width: 125, value: (p) => TEN_TRANG_THAI[st(p)], render: (p) => <span className={`cstm-tt ${badgeTrangThai(st(p))}`}>{TEN_TRANG_THAI[st(p)]}</span> },
    { key: 'dk', header: 'Dự kiến (₫)', type: 'money', sum: true, width: 115, value: (p) => g(p).duKien },
    { key: 'ht', header: 'Đã hạch toán (₫)', type: 'money', sum: true, width: 125, value: (p) => g(p).daHachToan, hidden: true },
    { key: 'cl', header: 'Còn lại (₫)', type: 'money', sum: true, width: 120, value: (p) => g(p).conLai, hidden: true },
    { key: 'nd', header: 'Nội dung', width: 320, className: 'cs-cat rong', value: ruleText, hidden: true },
    { key: 'cn', header: 'Chi nhánh áp dụng', width: 180, className: 'cs-cat', value: cnText, hidden: true },
    { key: 'kt', header: 'Cách hạch toán', width: 190, value: (p) => `${ktOf(p)} ${KT_NAME[ktOf(p)]}`, hidden: true },
    { key: 'nguoi', header: 'Người lập', width: 130, value: (p) => p.createdBy ?? '', hidden: true },
    { key: 'luc', header: 'Ngày lập', width: 140, value: (p) => gio(p.createdAt), hidden: true },
    { key: 'duyetBoi', header: 'Người duyệt', width: 130, value: (p) => p.approvedBy ?? '', hidden: true },
    { key: 'nut', header: 'Chức năng', title: 'Chức năng', width: 120, ghim: 'phai', noExport: true, noFilter: true, noSort: true, render: (p) => { // [2026-12-16 Nguyễn Văn Thủy] một nút chính + ▾ xổ phần còn lại (đóng góp)
      const datDuoc = taoDonDuoc(p); const suaDuoc = tt.update && docStatusOf(p) !== 'pending';
      const chinh = datDuoc ? { id: 'dat', label: 'Đặt hàng', onClick: () => navigate(duongTaoDon(p)) } : suaDuoc ? { id: 'sua', label: 'Sửa', onClick: () => setEditing(p) } : { id: 'xem', label: 'Xem', onClick: () => navigate(duongChiTietCs(p)) };
      const them = [
        { id: 'xem', label: 'Xem chi tiết', onClick: () => navigate(duongChiTietCs(p)) },
        ...(suaDuoc ? [{ id: 'sua', label: 'Sửa', onClick: () => setEditing(p) }] : []),
        ...(tt.create ? [{ id: 'nhan-ban', label: 'Nhân bản', onClick: () => setEditing({ ...p, id: `new-${Date.now()}`, code: '', name: `${p.name} (bản sao)`, docStatus: 'draft', isActive: true, approvedAt: null, approvedBy: null, versions: undefined, version: undefined, contentHash: undefined } as Policy) }] : []),
        { id: 'theo-doi', label: 'Theo dõi thực hiện', onClick: () => denThe('thuc-hien') },
      ];
      return <NutDong chinh={chinh} them={boMucTrung(chinh, them)} />; } },
  ];
  const dem = (s: TrangThaiCs | '') => (s ? coSo.filter((p) => st(p) === s).length : coSo.length);
  const locThem = [loaiLoc && CS_INFO[loaiLoc as keyof typeof CS_INFO]?.name, ktLoc && KT_NAME[ktLoc as keyof typeof KT_NAME], hdLoc && `Hợp đồng ${hdLoc}`].filter(Boolean).join(' · ');

  if (params.get('xem') === 'bao-cao') return <Navigate to="/mua-hang/chi-tiet-chinh-sach" replace />;
  return (
    <div className="cstm cstm-mh04">
      <PageHeader title="Chính sách thương mại nhà cung cấp" code="MH04" helpKey="mua-hang-chinh-sach" />
      <div className="cs-dau">
        <div className="cstm-tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => denThe(k)}>{l}{k === 'duyet' && choDuyet ? <span className="cstm-dem">{choDuyet}</span> : null}</button>)}</div>
        <span className="cs-dau-nut">
          <Menu label="Tiện ích" items={[
            { label: 'Khai chính sách trong hợp đồng', onClick: () => navigate('/mua-hang/hop-dong') },
            { label: 'Giá mua ngoài hợp đồng', onClick: () => setGiaNgoai(true) },
            { label: 'Tính thưởng cuối kỳ', onClick: () => navigate('/mua-hang/thuong') },
            { label: 'Bảng tra cách hạch toán', onClick: () => setTraLoai(true) },
          ]} />
          {tt.create && <NutThemCs kinds={KHAI_O_DAY} hint={KIND_HINT} onPick={them} onScan={() => setQuet(true)} />}
        </span>
      </div>

      {isLoading || !data ? <Loading /> : <>
        {tab === 'tong-quan' && <TongQuanCs policies={all} docs={data.docs} denThe={denThe} />}
        {tab === 'ds' && kieuDs === 'so-sanh' && <>
          <div className="cs-thanh-loc">
            <Doan<'ds' | 'so-sanh'> ds={[['so-sanh', 'So sánh chính sách'], ['ds', 'Danh sách', all.length]]} chon={kieuDs} onChon={(v) => doi({ kieu: v })} />
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-sm" disabled={!!khoaXuat} title={khoaXuat} onClick={() => xuatMt.current?.()}>Xuất Excel</button>
          </div>
          <div className="ss-page cs-ma-tran"><MaTranMua policies={all} docs={data.docs} cua={cnLv.code} tenCua={cnLv.name} xuatRef={xuatMt} /></div>
        </>}
        {tab === 'ds' && kieuDs === 'ds' && <>
          <div className="cs-thanh-loc">
            <Doan<'ds' | 'so-sanh'> ds={[['so-sanh', 'So sánh chính sách'], ['ds', 'Danh sách', all.length]]} chon={kieuDs} onChon={(v) => doi({ kieu: v })} />
            <span className="cs-loc-ncc"><PartnerPicker kind="supplier" value={ncc} onChange={(v) => doi({ ncc: v })} placeholder="Mọi nhà cung cấp" /></span>
            <Doan ds={NGUON} chon={nguon} onChon={(v) => doi({ nguon: v })} />
            <Doan<TrangThaiCs | ''> ds={[['', 'Mọi trạng thái', dem('')], ...CAC_TRANG_THAI.filter((s) => dem(s) || s === ttLoc).map((s) => [s, TEN_TRANG_THAI[s], dem(s)] as [TrangThaiCs, string, number])]} chon={ttLoc} onChon={(v) => doi({ tt: v })} />
            {locThem && <span className="cs-loc-chip">{locThem}<button type="button" title="Bỏ lọc" onClick={() => doi({ loai: '', kt: '', hd: '' })}>×</button></span>}
          </div>
          <DataGrid rows={ds} columns={catGon(cols)} rowKey={(p) => p.id} storageKey="mh04.ds.v2" exportName={`chinh-sach-ncc-${now}`} exportTitle="DANH SÁCH CHÍNH SÁCH THƯƠNG MẠI NHÀ CUNG CẤP" onRowDoubleClick={(p) => navigate(duongChiTietCs(p))}
            emptyText='Chưa có chính sách. Bấm "+ Thêm chính sách" để khai hoặc đọc từ bản scan.' />
        </>}
        {tab === 'duyet' && <ChoDuyet policies={all} onOpen={(p) => navigate(duongChiTietCs(p))} />}
        {tab === 'thuc-hien' && <TheoDoiThucHien policies={all} docs={data.docs} buoc0={params.get('buoc') ?? ''} onDone={() => void refresh()} />}
        {tab === 'bao-cao' && <BaoCaoThe rows={all} g={g} st={st} kieu={kieu} setKieu={(k) => denThe('bao-cao', { xem: k, nguon })} nguon={nguon} setNguon={(n) => denThe('bao-cao', { xem: kieu, nguon: n })} />}
      </>}

      {editing && <PolicyForm ngoaiHopDong value={editing} all={all} kinds={editing.id.startsWith('new-') ? KHAI_O_DAY : ALL_KINDS} onClose={() => setEditing(null)} onSaved={(_code, stay) => { if (!stay) setEditing(null); void refresh(); }} />}
      {quet && <QuetCs partnerCode={ncc} kinds={ALL_KINDS} all={all} onClose={() => setQuet(false)} onDone={() => void refresh()} />}
      {giaNgoai && <GiaNgoaiHopDong onClose={() => { setGiaNgoai(false); void refresh(); }} ncc={ncc} />}
      {traLoai && <TraLoai onClose={() => setTraLoai(false)} />}
    </div>
  );
}

/** Cột Chức năng: một nút chính, phần còn lại xổ từ ▾ (danh sách nổi, không bị cột ghim cắt). */
// [2026-12-22 03:37 PM Võ Hoàng] S047-19 — menu dòng bỏ mục trùng nút chính theo mã việc (dat / sua / xem…), không so nhãn đang hiện (đóng góp)
/** Mục trong menu ▾ của dòng: bỏ mục làm cùng việc với nút chính (cùng `id`). */
export function boMucTrung<T extends { id: string }>(chinh: { id: string }, them: T[]): T[] { return them.filter((x) => x.id !== chinh.id); }

function NutDong({ chinh, them }: { chinh: { label: string; onClick: () => void }; them: { label: string; onClick: () => void }[] }) {
  const [vt, setVt] = useState<{ top: number; right: number } | null>(null);
  useEffect(() => { if (!vt) return; const dong = () => setVt(null); window.addEventListener('scroll', dong, true); window.addEventListener('resize', dong); return () => { window.removeEventListener('scroll', dong, true); window.removeEventListener('resize', dong); }; }, [vt]);
  return <span className="cs-nut-dong" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
    <button type="button" className="cstm-link" onClick={chinh.onClick}>{chinh.label}</button>
    {them.length > 0 && <button type="button" className="cs-them-nut" aria-label="Thêm chức năng" aria-expanded={Boolean(vt)} title="Thêm chức năng" onClick={(e) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setVt(vt ? null : { top: r.bottom + 4, right: window.innerWidth - r.right }); }}><ChevronDown size={15} strokeWidth={2.6} aria-hidden /></button>}
    {vt && createPortal(<><div className="cs-them-man" onClick={() => setVt(null)} /><div className="cs-them-ds" style={{ top: vt.top, right: vt.right }}>{them.map((x) => <button key={x.label} type="button" onClick={() => { setVt(null); x.onClick(); }}>{x.label}</button>)}</div></>, document.body)}
  </span>;
}

function Menu({ label, items }: { label: string; items: { label: string; onClick: () => void }[] }) {
  const [mo, setMo] = useState(false);
  return <div className="cstm-drop" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setMo(false); }}>
    <button className="btn" onClick={() => setMo(!mo)}>{label} <span style={{ marginLeft: 6 }}>▾</span></button>
    {mo && <div className="cstm-drop-list right">{items.map((x) => <button key={x.label} onClick={() => { setMo(false); x.onClick(); }}>{x.label}</button>)}</div>}
  </div>;
}

/** Bảng tra: mỗi loại chính sách hạch toán thế nào — một bảng, xếp theo nhóm. */
function TraLoai({ onClose }: { onClose: () => void }) {
  const nhom = [...new Set(CS_LIST.map((c) => c.group))]; const kt = new Map(KT_LIST.map((k) => [k.code, k]));
  return <Modal title="Bảng tra cách hạch toán chính sách" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
    <table /* vf-ngoai-le: bảng tra cứu hai cột của thẻ hướng dẫn */ className="cstm-mini cs-tra full"><colgroup><col style={{ width: '30%' }} /><col /><col style={{ width: '20%' }} /></colgroup>
      <thead><tr><th>Loại chính sách</th><th>Cách hạch toán</th><th>Tài khoản</th></tr></thead>
      <tbody>{nhom.map((n) => [<tr key={n} className="nhom"><td colSpan={3}>{n}</td></tr>, ...CS_LIST.filter((c) => c.group === n).map((c) => <tr key={c.code}><td>{c.name}</td><td>{kt.get(c.kt)?.name}</td><td>{kt.get(c.kt)?.posting}</td></tr>)])}</tbody></table>
    <div className="muted full">Mỗi chính sách tự chọn sẵn theo bảng này, đổi được khi khai báo.</div>
  </Modal>;
}

/** Giá mua + chính sách + điều khoản ngoài hợp đồng của một NCC — cùng khối như trong hợp đồng (contractCode trống). */
function GiaNgoaiHopDong({ ncc: ncc0, onClose }: { ncc: string; onClose: () => void }) {
  const [ncc, setNcc] = useState(ncc0);
  return (
    <Modal wide title="Giá mua và chính sách ngoài hợp đồng" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="field full"><label>Nhà cung cấp</label><PartnerPicker kind="supplier" activeOnly value={ncc} onChange={setNcc} /></div>
      <div className="muted full" style={{ fontSize: 12.5 }}>Đơn theo hợp đồng dùng giá hợp đồng trước; không có mới lấy giá ở đây.</div>
      {ncc && <div className="full"><GiaVaChinhSach partnerCode={ncc} contractCode="" /></div>}
    </Modal>
  );
}
