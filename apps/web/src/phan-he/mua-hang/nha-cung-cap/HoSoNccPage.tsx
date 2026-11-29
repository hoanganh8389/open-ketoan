/**
 * HỒ SƠ NHÀ CUNG CẤP — một NCC, mọi thứ ở một nơi (mua hàng đi từ NCC):
 *   đầu trang: thông tin NCC + nợ, quá hạn, hạn mức đã dùng, mua tháng này, đơn đang mở + nút lập chứng từ cho NCC này
 *   Tổng quan · Hợp đồng & giá (mỗi hợp đồng + "Giao dịch ngoài hợp đồng": giá, chiết khấu, thưởng, hạn mức) ·
 *   Hoá đơn NCC · Tệp & nhật ký
 * Giá và chính sách khai trong khung hợp đồng (HopDongForm, dùng lại BangGiaMua / PolicyBlock / PolicyForm) — vẫn lưu bảng giá, bảng chính sách chung.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Plus } from 'lucide-react';
import { orderProgress, type Policy } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { nhapNgoaiDon, KIND_LABEL, P, STATUS_LABEL, purchaseApi, today, useMuaHang, useNames, vnd, type ContractRow, type MhData, type StoredDoc } from '../du-lieu';
import { UsageBar, dmy, statusBadge } from '../chung';
import { HoaDonNccPage } from '../hoa-don/HoaDonNccPage';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { LichSu } from '../thanh-phan/LichSu';
import { PartnerEditor } from '../../../features/catalog/PartnersPage';
import { ChungTuPage, NEW_KINDS } from '../chung-tu/ChungTuPage';
import { NhanHangNcc } from './NhanHangNcc';
import { hopDongMoiPath, hopDongPath } from '../hop-dong/HopDongPage';
import { DuaGiaVaoHd, GiaVaChinhSach } from '../hop-dong/GiaVaChinhSach';
import '../mua-hang.css';

// [2026-11-18 Nguyễn Văn Thủy] gọn còn 4 thẻ: giá, chiết khấu, thưởng, hạn mức… đều trong "Hợp đồng & giá" (mở hợp đồng hoặc "Giao dịch ngoài hợp đồng") (đóng góp)
type Tab = 'hop-dong' | 'gia' | 'chung-tu' | 'cong-no' | 'tep';
// [2026-11-17 12:00 PM kiennt] MH01 — bỏ hai thẻ liên kết Tổng hợp mua hàng / Báo cáo mua hàng (LINK_TABS vẫn dùng cho số liệu ở Tổng quan) (đóng góp)
// [2026-11-19 Nguyễn Văn Thủy] thẻ "Giao dịch ngoài hợp đồng" tách riêng (giá + chính sách của NCC chưa ký hợp đồng) (đóng góp)
// [2026-11-30 02:30 AM Nguyễn Văn Thủy] HD — GĐ13: hồ sơ NCC là góc nhìn theo NCC — 4 thẻ Hợp đồng · Giá và chính sách · Chứng từ · Công nợ; tệp, nhật ký, sửa thông tin ở menu ⋯ (đóng góp)
const TABS: [Tab, string][] = [['hop-dong', 'Hợp đồng'], ['gia', 'Giá và chính sách'], ['chung-tu', 'Chứng từ'], ['cong-no', 'Công nợ']];
/** Thẻ cũ (đường dẫn đã lưu) → thẻ mới. */
const OLD_TAB: Record<string, Tab> = { 'tong-quan': 'hop-dong', 'ngoai-hd': 'gia', 'hoa-don': 'chung-tu', 'chiet-khau': 'gia', thuong: 'gia', 'mat-hang': 'gia', 'nhat-ky': 'tep' };

const LINK_TABS: Record<string, string> = { 'tong-hop': '/mua-hang/tong-hop', 'bao-cao': '/mua-hang/bao-cao' };

export function HoSoNccPage() {
  const { code = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('the');
  // Thẻ Chứng từ cũ (đã bỏ) → Tổng quan; hai thẻ Tổng hợp / Báo cáo mua hàng là liên kết sang MH11 / MH23 (lọc sẵn NCC), không vẽ trong hồ sơ.
  const tab = (rawTab && OLD_TAB[rawTab] ? OLD_TAB[rawTab] : rawTab && (TABS.some(([k]) => k === rawTab) || rawTab === 'tep') ? rawTab : 'hop-dong') as Tab;
  const setTab = (t: Tab) => setParams((x) => { const n = new URLSearchParams(x); n.set('the', t); return n; }, { replace: true });
  const navigate = useNavigate();
  const names = useNames();
  const { data, refresh } = useMuaHang();
  const prof = useQuery({ queryKey: ['mua-hang', 'supplier', code], queryFn: () => purchaseApi.supplier(code) });
  const [editInfo, setEditInfo] = useState(false);
  const policies = useMemo(() => (data?.policies ?? []).filter((p) => p.scope.partnerCode === code), [data, code]);
  const docs = useMemo(() => (data?.docs ?? []).filter((d) => d.partnerCode === code).sort((a, b) => b.docDate.localeCompare(a.docDate) || b.docNo.localeCompare(a.docNo)), [data, code]);
  const s = prof.data?.summary;
  const p = prof.data?.partner;
  // Lập mới / mở / nhập Excel / lập phiếu nhập từ đơn làm NGAY TRONG hồ sơ NCC (ChungTuPage formsOnly nhận lệnh, chỉ mở hộp phiếu);
  // "loai=…" = xem danh sách → mở MH11 Tổng hợp mua hàng lọc sẵn NCC + loại phiếu (thẻ mới).
  const [ctCmd, setCtCmd] = useState<{ q: string; n: number } | undefined>(undefined);
  const go = (q: string) => {
    if (q.startsWith('loai=')) { navigate(`${LINK_TABS['tong-hop']}?ncc=${encodeURIComponent(code)}&${q}`); return; }
    setCtCmd((c) => ({ q, n: (c?.n ?? 0) + 1 }));
  };
  // Đơn đặt đã duyệt còn hàng chưa giao — lập phiếu nhập từ đơn ngay ở menu nút Phiếu nhập.
  const openOrders = useMemo(() => docs.filter((d) => d.kind === 'order' && d.status === 'approved' && !orderProgress(d, data?.docs ?? [], undefined, data?.units).done), [docs, data]);
  const reload = () => { void refresh(); void prof.refetch(); };
  const hds = useQuery({ queryKey: ['mua-hang', 'contracts', code], queryFn: () => purchaseApi.contracts(code) }).data ?? [];
  const nHd = hds.length;
  const hdDangHl = hds.find((c) => c.status === 'active' && c.type !== 'retail') ?? hds.find((c) => c.status === 'active');
  const giaNcc = useQuery({ queryKey: ['mua-hang', 'supplier-products', code, ''], queryFn: () => purchaseApi.supplierProducts({ partnerCode: code }) }).data?.rows.filter((r) => r.partnerCode === code && r.isActive) ?? [];
  const ngoaiHd = new Set(giaNcc.filter((r) => !r.contractCode).map((r) => r.sku)).size;

  const header = (
    <div className="mh-ncc-head">
      <div className="mh-ncc-id">
        <Link to="/mua-hang/nha-cung-cap" className="btn btn-sm btn-ghost" title="Về danh sách NCC"><ArrowLeft size={14} /></Link>
        <div>
          <div className="mh-ncc-name">{p?.name ?? names.partnerName(code)} <span className="mono muted" style={{ fontSize: 13 }}>{code}</span></div>
          <div className="muted" style={{ fontSize: 12 }}>{[p?.taxCode && `MST ${p.taxCode}`, p?.address, p?.phone && `ĐT ${p.phone}`, p?.contactName && `Liên hệ ${p.contactName}`, p?.bankAccount && `TK ${p.bankAccount} ${p.bankName}`].filter(Boolean).join(' · ') || 'Chưa có thông tin liên hệ'}</div>
          {s && <div style={{ fontSize: 12.5, marginTop: 2 }}>
            <a href="#" onClick={(e) => { e.preventDefault(); setTab('hop-dong'); }}>{hds.filter((c) => c.statusText === 'Đang hiệu lực').length} hợp đồng đang hiệu lực</a>
            {' · '}Còn phải trả <b>{vnd(s.debt)}</b>{s.overdue > 0 ? <span className="mh-bad"> (quá hạn {vnd(s.overdue)})</span> : null}
            {' · '}Hạn thanh toán: <b>{s.term || 'chưa thiết lập'}</b>
            {ngoaiHd > 0 && hdDangHl ? <>{' · '}<a href="#" className="mh-warn" title="Đưa giá vào hợp đồng" onClick={(e) => { e.preventDefault(); setTab('gia'); }}>{ngoaiHd} mã chưa theo hợp đồng</a></> : null}
          </div>}
          <NhanHangNcc code={code} />
        </div>
      </div>
      <div className="mh-ncc-actions">
        <LapChungTu docs={docs} go={go} openOrders={openOrders} />
        <MenuNcc items={[{ label: 'Sửa thông tin NCC', onClick: () => setEditInfo(true) }, { label: 'Tệp & nhật ký', onClick: () => setTab('tep') }, { label: 'Nhập phiếu từ Excel', onClick: () => go('nhap-excel=1') }]} />
      </div>
    </div>
  );


  return (
    <>
      <PageHeader title="Hồ sơ nhà cung cấp" code="MH01" helpKey="mua-hang-nha-cung-cap" subtitle="Mọi thứ của một nhà cung cấp ở một nơi" />
      <ErrorBox error={prof.error ? errorText(prof.error) : null} />
      {header}
      {/* Lệnh lập / mở phiếu từ các nút ở đầu hồ sơ: chỉ mở hộp phiếu tại chỗ (không vẽ danh sách). */}
      <ChungTuPage embedPartner={code} command={ctCmd} formsOnly />
      <div className="card">
        {tab === 'tep' ? <div className="row" style={{ gap: 8, alignItems: 'center', padding: '8px 12px' }}><button type="button" className="btn btn-sm btn-ghost" onClick={() => setTab('hop-dong')}><ArrowLeft size={13} /> Hồ sơ</button><b>Tệp &amp; nhật ký</b></div>
          : <div className="tabs" style={{ marginBottom: 0 }}>{TABS.map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}{k === 'hop-dong' ? ` (${nHd})` : ''}</button>)}</div>}
        <div style={{ padding: 12 }}>
          {!data || prof.isLoading ? <Loading /> : <>
            {tab === 'hop-dong' && <HopDongNcc code={code} list={hds} />}
            {tab === 'gia' && <>
              {hds.filter((c) => c.status === 'active').length > 0 && <div style={{ marginBottom: 10 }}>
                <h4 className="mh-h4">Theo hợp đồng</h4>
                <table className="mh-mini"><tbody>{hds.filter((c) => c.status === 'active').map((c) => <tr key={c.code}><td className="mono"><b>{c.code}</b></td><td>{c.name}</td><td title="Số mã đã có giá / số mã ghi trong hợp đồng">{c.skus.length ? `${c.pricedItems}/${c.skus.length} mã có giá` : `${c.pricedItems} mã có giá`} · {c.policies} chính sách</td><td><button className="btn btn-xs" onClick={() => navigate(hopDongPath(c.code, 'gia'))}>Mở giá &amp; chính sách ›</button></td></tr>)}</tbody></table>
              </div>}
              <h4 className="mh-h4">Chưa theo hợp đồng</h4>
              {hdDangHl ? <DuaGiaVaoHd partnerCode={code} contractCode={hdDangHl.code} onDone={reload} />
                : <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Nhà cung cấp chưa ký hợp đồng đang hiệu lực: giá và chính sách khai ở đây. Lập hợp đồng sau thì đưa giá vào hợp đồng một nút, không khai lại.</div>}
              <GiaVaChinhSach partnerCode={code} contractCode="" />
            </>}
            {tab === 'chung-tu' && <>
              <TongQuan phan="chung-tu" code={code} credit={prof.data?.credit} months={prof.data?.months ?? []} docs={docs} allDocs={data.docs} units={data.units} onOpen={(d) => go(`mo=${encodeURIComponent(d.docNo)}`)} onReceipt={(d) => go(`nhan-tu=${d.id}`)} onList={() => go('loai=')} />
              <h4 className="mh-h4" style={{ marginTop: 14 }}>Hoá đơn NCC</h4>
              <HoaDonNccPage embedPartner={code} />
            </>}
            {tab === 'cong-no' && <TongQuan phan="cong-no" code={code} credit={prof.data?.credit} months={prof.data?.months ?? []} docs={docs} allDocs={data.docs} units={data.units} onOpen={(d) => go(`mo=${encodeURIComponent(d.docNo)}`)} onReceipt={(d) => go(`nhan-tu=${d.id}`)} />}
            {tab === 'tep' && <>
              <TepDinhKem ownerType="partner" ownerId={code} defaultKind="hop_dong" />
              <div style={{ marginTop: 14 }}><LichSu rows={prof.data?.logs ?? []} partnerCode={code} title="Nhật ký của NCC: hợp đồng, chính sách, giá, tệp, chứng từ — ai làm, lúc nào, đổi gì" /></div>
            </>}
          </>}
        </div>
      </div>
      {editInfo && <PartnerEditor code={code} onClose={() => { setEditInfo(false); void prof.refetch(); }} />}
    </>
  );
}

function TongQuan({ phan, onList, code, credit, months, docs, allDocs, units, onOpen, onReceipt }: { phan: 'chung-tu' | 'cong-no'; onList?: () => void; code: string; units?: MhData["units"]; credit?: import('@bizcity/mua-hang-domain').CreditStatus; months: { month: string; amount: number }[]; docs: StoredDoc[]; allDocs: StoredDoc[]; onOpen: (d: StoredDoc) => void; onReceipt: (d: StoredDoc) => void }) {
  const due = useQuery({ queryKey: ['mua-hang', 'due', code], queryFn: () => api.get<{ rows: { docNo: string; dueDate: string; remaining: number; daysOverdue: number; seq?: number; docDate: string }[] }>(`${P}/due`, { partnerCode: code }) });
  const openOrders = docs.filter((d) => d.kind === 'order' && d.status !== 'cancelled' && d.status !== 'draft').map((d) => ({ d, pr: orderProgress(d, allDocs, undefined, units) })).filter((x) => !x.pr.done);
  const max = Math.max(1, ...months.map((m) => m.amount));
  const donCho = (
    <div>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}><h4 className="mh-h4" style={{ margin: 0 }}>Đơn đặt hàng đang chờ giao</h4>{onList && <button type="button" className="btn btn-xs" title="Mở Chứng từ mua hàng (MH11) lọc sẵn NCC này" onClick={onList}>Xem mọi chứng từ của NCC ›</button>}</div>
      {openOrders.length ? (
        <table className="mh-mini" style={{ marginTop: 6 }}><thead><tr><th>Đơn</th><th>Ngày</th><th>Chi nhánh</th><th>Đã nhận / đặt</th><th /></tr></thead><tbody>
          {openOrders.map(({ d, pr }) => (
            <tr key={d.id}><td><button className="btn btn-xs btn-ghost mono" onClick={() => onOpen(d)}>{d.docNo}</button></td><td>{dmy(d.docDate)}</td><td>{d.branchCode}</td>
              <td><div className="mh-progress"><span style={{ width: `${pr.ordered ? (pr.received / pr.ordered) * 100 : 0}%` }} /></div><span style={{ fontSize: 11 }}>{pr.received} / {pr.ordered}{pr.receipts.length ? ` · ${pr.receipts.join(', ')}` : ''}</span></td>
              <td><button className="btn btn-xs btn-primary" onClick={() => onReceipt(d)}>Lập phiếu nhập</button></td></tr>
          ))}
        </tbody></table>
      ) : <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Không có đơn đang chờ giao.</div>}
    </div>
  );
  if (phan === 'chung-tu') return donCho;
  return (
    <div className="mh-grid2">
      <div>
        <h4 className="mh-h4">Hạn mức công nợ</h4>
        {credit ? <UsageBar s={credit} /> : <div className="muted" style={{ fontSize: 12 }}>Chưa khai hạn mức — mở hợp đồng › thẻ Hợp đồng › Hạn mức công nợ (Nhà cung cấp chưa ký hợp đồng: thẻ Giá và chính sách).</div>}
        <h4 className="mh-h4" style={{ marginTop: 14 }}>Mua theo tháng (trước thuế)</h4>
        {months.length ? <div className="mh-bars">{months.map((m) => <div key={m.month} title={`${m.month}: ${vnd(m.amount)}`}><span style={{ height: `${(m.amount / max) * 100}%` }} /><small>{m.month.slice(5)}/{m.month.slice(2, 4)}</small></div>)}</div> : <div className="muted" style={{ fontSize: 12 }}>Chưa có phiếu nhập đã duyệt.</div>}
      </div>
      <div>
        <h4 className="mh-h4">Khoản phải trả đang mở (theo hạn)</h4>
        <table className="mh-mini"><thead><tr><th>Chứng từ</th><th>Ngày</th><th>Hạn trả</th><th className="num">Còn phải trả</th><th>Tình trạng</th></tr></thead><tbody>
          {(due.data?.rows ?? []).map((r, i) => <tr key={i} className={r.daysOverdue > 0 ? 'mh-row-warn' : ''}><td className="mono">{r.docNo}{r.seq ? ` (đợt ${r.seq})` : ''}</td><td>{dmy(r.docDate)}</td><td>{dmy(r.dueDate)}</td><td className="num">{vnd(r.remaining)}</td><td>{r.daysOverdue > 0 ? <span className="mh-bad">quá {r.daysOverdue} ngày</span> : r.dueDate <= today() ? <span className="mh-warn">đến hạn</span> : 'trong hạn'}</td></tr>)}
          {!due.isLoading && !(due.data?.rows ?? []).length && <tr><td colSpan={5} className="muted">Không còn khoản phải trả.</td></tr>}
        </tbody></table>
      </div>
    </div>
  );
}


/** Một nút "+ Lập chứng từ ▾": mọi loại phiếu với NCC (đơn đặt, phiếu nhập — kể cả từ đơn đang mở, trả hàng, trả tiền, các loại khác). */
function LapChungTu({ docs, go, openOrders }: { docs: StoredDoc[]; go: (q: string) => void; openOrders: StoredDoc[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open]);
  const label = (k: StoredDoc['kind']) => (k === 'rebate' ? 'Chiết khấu / giảm giá sau mua' : KIND_LABEL[k]);
  const pick = (q: string) => { setOpen(false); go(q); };
  const chinh: StoredDoc['kind'][] = ['order', 'receipt', 'return', 'payment'];
  return (
    <div ref={ref} className="ncc-act">
      <button className="btn btn-sm btn-primary" aria-expanded={open} onClick={() => setOpen(!open)}><Plus size={14} /> Lập chứng từ <span style={{ fontSize: 10, opacity: 0.8 }}>▾</span></button>
      {open && (
        <div className="ncc-act-menu" role="menu" style={{ right: 0, minWidth: 340 }}>
          {chinh.map((k) => <button key={k} type="button" role="menuitem" onClick={() => pick(`moi=${k}`)}><Plus size={13} /> {label(k)} <span className="muted">({docs.filter((d) => d.kind === k).length})</span></button>)}
          {openOrders.slice(0, 6).map((o) => <button key={o.id} type="button" role="menuitem" onClick={() => pick(`nhan-tu=${encodeURIComponent(o.id)}`)}>↳ Phiếu nhập từ đơn {o.docNo} ({dmy(o.docDate)})</button>)}
          <div className="ncc-act-sep" />
          {NEW_KINDS.filter((k) => !chinh.includes(k)).map((k) => <button key={k} type="button" role="menuitem" onClick={() => pick(`moi=${k}`)}><Plus size={13} /> {label(k)}</button>)}
        </div>
      )}
    </div>
  );
}

function MenuNcc({ items }: { items: { label: string; onClick: () => void }[] }) {
  const [mo, setMo] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMo(false); };
    document.addEventListener('mousedown', dong);
    return () => document.removeEventListener('mousedown', dong);
  }, [mo]);
  return (
    <div ref={ref} className="ncc-act">
      <button type="button" className="btn btn-sm" title="Thao tác khác" aria-expanded={mo} onClick={() => setMo(!mo)}>⋯</button>
      {mo && <div className="ncc-act-menu" role="menu" style={{ right: 0 }}>{items.map((x) => <button key={x.label} type="button" role="menuitem" onClick={() => { setMo(false); x.onClick(); }}>{x.label}</button>)}</div>}
    </div>
  );
}


// [2026-11-18 Nguyễn Văn Thủy] hợp đồng mua của NCC (Danh mục hợp đồng, 0163): xem, thêm, mở giá / chính sách / chứng từ theo hợp đồng (đóng góp)
function HopDongNcc({ code, list }: { code: string; list: ContractRow[] }) {
  const navigate = useNavigate();
  const ready = list.filter((c) => c.status === 'active' && c.statusText === 'Đang hiệu lực');
  const nhac = !list.length ? 'Nhà cung cấp chưa ký hợp đồng — bấm "Thêm hợp đồng", hoặc khai giá ở thẻ "Giao dịch ngoài hợp đồng".'
    : ready.some((c) => c.pricedItems > 0) ? `Hợp đồng ${ready.filter((c) => c.pricedItems > 0).map((c) => c.code).join(', ')} đã đủ thông tin, có thể lập đơn đặt hàng.`
    : ready.length ? `Hợp đồng ${ready.map((c) => c.code).join(', ')} chưa có giá mua — mở hợp đồng › bước 4 Giá mua và chính sách.`
    : 'Chưa có hợp đồng đang hiệu lực.';
  const khai = (n: number, tong?: number) => (n > 0 ? <span className="badge badge-ok">{tong ? `${n}/${tong}` : 'Đã khai'}</span> : <span className="badge badge-warn">Chưa khai</span>);
  return (
    <div>
      <div className="row" style={{ gap: 6, alignItems: 'center', marginBottom: 6 }}>
        <button className="btn btn-sm btn-primary" onClick={() => navigate(hopDongMoiPath(code))}><Plus size={13} /> Thêm hợp đồng</button>
      </div>
      <table className="mh-mini">
        <thead><tr><th>Số hợp đồng</th><th>Tên hợp đồng</th><th>Hiệu lực từ – đến</th><th>Giá mua</th><th>Chính sách</th><th>Trạng thái</th><th className="num">Còn phải trả</th><th /></tr></thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.code} style={{ cursor: 'pointer' }} onDoubleClick={() => navigate(hopDongPath(c.code))}>
              <td className="mono"><b>{c.code}</b></td><td>{c.name}</td><td>{dmy(c.startDate ?? undefined) || '—'} → {dmy(c.endDate ?? undefined) || '…'}</td>
              <td title="Số mã đã có giá / số mã ghi trong hợp đồng">{khai(c.pricedItems, c.skus.length || undefined)}</td><td>{khai(c.policies)}</td>
              <td><span className={`badge ${c.statusText === 'Đang hiệu lực' ? 'badge-ok' : c.statusText === 'Hết hiệu lực' ? 'badge-warn' : 'badge-gray'}`}>{c.statusText}</span></td>
              <td className="num">{vnd(c.debt)}</td>
              <td><button className="btn btn-xs" onClick={() => navigate(hopDongPath(c.code))}>Mở</button></td>
            </tr>
          ))}
          {!list.length && <tr><td colSpan={8} className="muted">Chưa có hợp đồng mua với NCC này.</td></tr>}
        </tbody>
      </table>
      <div className="alert alert-info" style={{ marginTop: 8, fontSize: 12.5 }}>{nhac}</div>
    </div>
  );
}
