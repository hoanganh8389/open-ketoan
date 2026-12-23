/**
 * CHI TIẾT CHÍNH SÁCH — một trang chung cho MỌI loại chính sách mua (trong và ngoài hợp đồng).
 * [2026-12-16 Nguyễn Văn Thủy] CSTM — sắp lại cho gọn (đóng góp):
 *  - Trên: tên, trạng thái, nút việc kế tiếp (Trình duyệt / Duyệt / Đặt hàng…). Dưới đó 4 ô số chính.
 *  - Trái = nội dung (Nội dung · Cách tính · Thực hiện theo lịch khai trương · Chứng từ · Hạch toán · Tài liệu), không chia thẻ.
 *  - Phải = Phê duyệt · MỘT Lịch sử · Trao đổi. (Trước đây có 3 bảng lịch sử trùng nhau.)
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CS_INFO, KT_NAME, cacBuocDuyet, csOf, duyetOf, giftItemsOf, ktOf, proposeEntries, scopeBranches, type Policy } from '@bizcity/mua-hang-domain';
import { Loading, Modal } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useScreenActions } from '@/lib/screenActions';
import { ruleText } from './quyTac';
import { ALL_KINDS, PolicyForm } from './PolicyForm';
import { TEN_TRANG_THAI, badgeTrangThai, docStatusOf, trangThaiCs } from './trang-thai';
import { giaTriTheoChinhSach, mucHoTro } from './gia-tri';
import { hieuLuc, loaiText } from './loai-text';
import { donCuaChinhSach, duongTaoDon, lichKhaiTruong, quyenLoiCua, taoDonDuoc } from './don-dat';
import { TienDo } from './BaoCaoThe';
import { purchaseApi, tenChiNhanh, today, useMuaHang, useNames } from '../du-lieu';
import { dmy } from '../chung';
import { EVENT_LABEL, logSummary } from '../thanh-phan/LichSu';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { PhienBan } from './PhienBan';
import '../mua-hang.css';
import './chinh-sach.css';
import { num } from '@/lib/format';

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : num(Math.round(n)));
const gio = (ts?: string | null) => (ts ? new Date(ts).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const KY: Record<string, string> = { month: 'Hằng tháng', quarter: 'Hằng quý', year: 'Hằng năm', once: 'Một lần' };
const banSao = (p: Policy): Policy => ({ ...p, id: `new-${Date.now()}`, code: '', name: `${p.name} (bản sao)`, docStatus: 'draft', isActive: true, approvedAt: null, approvedBy: null, versions: undefined, version: undefined, contentHash: undefined } as Policy);
type Log = { ts: string; event: string; user: string; data: unknown; docNo?: string };
type Lenh = 'submit' | 'recall' | 'reject' | 'approve' | 'unapprove' | 'stop' | 'resume';

export function ChiTietCsPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data, isLoading, refresh } = useMuaHang();
  const names = useNames();
  const tt = useScreenActions('mua-hang.chinh-sach');
  const quayLai = () => { if (window.history.state?.idx > 0) navigate(-1); else navigate('/mua-hang/chinh-sach?the=ds'); };
  const [editing, setEditing] = useState<Policy | null>(null);
  const [tuChoi, setTuChoi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loi, setLoi] = useState('');
  const id = params.get('id') ?? ''; const ma = params.get('ma') ?? '';
  const all = data?.policies ?? [];
  const p = all.find((x) => x.id === id || (ma && x.code === ma));
  const logs = useQuery({ queryKey: ['mua-hang', 'history', 'policy', p?.code ?? ''], enabled: Boolean(p), queryFn: () => purchaseApi.history({ docNo: p!.code }) });
  // ?mo=sua / ?mo=sao-chep — mở thẳng form từ báo cáo MH41
  const mo = params.get('mo');
  useEffect(() => { if (!p || !mo) return; if (mo === 'sua' && docStatusOf(p) !== 'pending') setEditing(p); if (mo === 'sao-chep') setEditing(banSao(p)); }, [p?.id, mo]); // eslint-disable-line react-hooks/exhaustive-deps
  const gt = useMemo(() => (p ? giaTriTheoChinhSach([p], data?.docs ?? []).get(p.code) : undefined), [p, data?.docs]);
  if (isLoading || !data) return <Loading />;
  if (!p) return <div className="cstm"><div className="alert alert-warn">Không tìm thấy chính sách. <Link to="/mua-hang/chinh-sach?the=ds">Về danh sách</Link></div></div>;

  const st = trangThaiCs(p, today()); const ds = docStatusOf(p); const dy = duyetOf(p); const buocs = cacBuocDuyet(p);
  const kt = ktOf(p); const cs = csOf(p); const r = p.rule as R;
  const ls = [...(logs.data ?? [])].sort((a, b) => a.ts.localeCompare(b.ts)) as Log[];
  const lan = (ev: string) => [...ls].reverse().find((l) => l.event === ev);
  const tuChoiLog = lan('policy_rejected');
  const napLog = () => void qc.invalidateQueries({ queryKey: ['mua-hang', 'history', 'policy', p.code] });
  const xoaNhap = async () => {
    if (!window.confirm(`Xoá chính sách nháp ${p.code}? Không khôi phục được.`)) return;
    setBusy(true);
    try { await purchaseApi.deletePolicy(p.id); void refresh(); quayLai(); } catch (e) { setLoi(errorText(e)); } finally { setBusy(false); }
  };
  const doi = async (action: Lenh, reason?: string) => {
    const hoi: Record<Lenh, string> = { submit: `Trình duyệt ${p.code}? Chờ duyệt thì không sửa được.`, recall: `Rút ${p.code} về nháp để sửa?`, approve: `Duyệt ${p.code}? Duyệt xong, đơn đặt và phiếu nhập trong phạm vi sẽ áp chính sách này.`, reject: '',
      unapprove: `Bỏ duyệt ${p.code}, đưa về nháp? Chỉ được khi chưa áp vào đơn, phiếu nào.`, stop: `Ngừng áp dụng ${p.code} từ hôm nay?`, resume: `Áp dụng lại ${p.code} từ hôm nay?` };
    if (hoi[action] && !window.confirm(hoi[action])) return;
    setBusy(true); setLoi('');
    try { await purchaseApi.policyLifecycle(p.id, action, reason ? { reason } : {}); setTuChoi(false); await refresh(); napLog(); } catch (e) { setLoi(errorText(e)); } finally { setBusy(false); }
  };
  const nhaCC = p.scope.partnerCode ? names.partnerName(p.scope.partnerCode) || p.scope.partnerCode : 'Mọi nhà cung cấp';
  const nhapDuoc = (ds === 'draft' || ds === 'rejected') && tt.update;
  const deXuat = proposeEntries(kt, gt?.duKien ?? 100, { vatRate: kt === 'KT03' ? 10 : 0, soldRatio: 0 });
  const est = (r.estimate ?? {}) as { base?: number; note?: string };
  const cnAp = scopeBranches(p.scope);
  const lich = cs === 'CS12' ? lichKhaiTruong(p) : [];

  return (
    <div className="cstm cs-ct">
      <div className="cstm-ctp-head">
        <button className="cstm-back" title="Quay lại" onClick={quayLai}>←</button>
        <div className="cstm-ctp-tieu">
          <h1>{p.name} <span className={`cstm-tt ${badgeTrangThai(st)}`}>{TEN_TRANG_THAI[st]}</span></h1>
          <div className="cstm-ctp-sub"><span className="mono">{p.code}</span><i>·</i>{loaiText(p)}<i>·</i>{p.scope.partnerCode ? <Link to={`/mua-hang/chinh-sach?the=ds&ncc=${encodeURIComponent(p.scope.partnerCode)}`}>{nhaCC}</Link> : nhaCC}<i>·</i>{p.scope.contractCode ? <Link to={`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(p.scope.contractCode)}&the=gia`}>Hợp đồng {p.scope.contractCode}</Link> : 'Ngoài hợp đồng'}</div>
        </div>
        <div className="cstm-ctp-nut">
          {ds === 'pending' && tt.approve && <button className="btn btn-primary" disabled={busy} title={`Đang chờ: ${buocs[dy.buoc]?.vaiTro ?? ''}`} onClick={() => void doi('approve')}>{dy.buoc + 1 < buocs.length ? `Duyệt bước ${dy.buoc + 1}/${buocs.length}` : 'Duyệt'}</button>}
          {ds === 'pending' && tt.approve && <button className="btn btn-bad-o" disabled={busy} onClick={() => setTuChoi(true)}>Từ chối</button>}
          {ds === 'pending' && tt.update && <button className="btn" disabled={busy} onClick={() => void doi('recall')}>Rút về nháp</button>}
          {nhapDuoc && <button className="btn btn-primary" disabled={busy} onClick={() => void doi('submit')}>Trình duyệt</button>}
          {taoDonDuoc(p) && <Link className="btn btn-primary" to={duongTaoDon(p)} title="Đơn điền sẵn nhà cung cấp, hợp đồng, hàng theo chính sách">Tạo đơn đặt hàng</Link>}
          {tt.update && ds !== 'pending' && <button className="btn" onClick={() => setEditing(p)}>Sửa</button>}
          {tt.create && <button className="btn" onClick={() => setEditing(banSao(p))}>Nhân bản</button>}
          {ds === 'approved' && tt.approve && <button className="btn" disabled={busy} onClick={() => void doi(p.isActive ? 'stop' : 'resume')}>{p.isActive ? 'Ngừng áp dụng' : 'Áp dụng lại'}</button>}
          {ds === 'approved' && tt.approve && <button className="btn" disabled={busy} onClick={() => void doi('unapprove')}>Bỏ duyệt</button>}
          {(ds === 'draft' || ds === 'rejected') && tt.delete && <button className="btn" disabled={busy} onClick={() => void xoaNhap()}>Xoá nháp</button>}
          <button className="btn" onClick={() => window.print()}>In</button>
        </div>
      </div>
      {loi && <div className="alert alert-bad">{loi}</div>}
      {ds === 'rejected' && tuChoiLog && <div className="alert alert-bad"><b>Bị từ chối:</b> {String((tuChoiLog.data as { reason?: string }).reason ?? '')}. Sửa rồi trình duyệt lại.</div>}

      <div className="cs-ct-so">
        <OSo l="Mức hưởng">{mucHoTro(p)}</OSo>
        <OSo l="Hiệu lực" nho>{hieuLuc(p)}</OSo>
        <OSo l="Dự kiến">{gt?.duKien != null ? `${vnd(gt.duKien)} ₫` : <span className="muted">{kt === 'KT07' ? 'Không có tiền' : 'Chưa ước tính'}</span>}</OSo>
        <OSo l="Đã hạch toán">{vnd(gt?.daHachToan)} ₫{gt?.duKien ? <TienDo v={((gt.daHachToan ?? 0) / gt.duKien) * 100} /> : null}</OSo>
      </div>

      <div className="cstm-ctp-luoi">
        <div className="cstm-ctp-chinh">
          <Card title="Nội dung">
            <Dong l="Điều kiện hưởng">{ruleText(p)}</Dong>
            {r.desc && <Dong l="Mục đích">{String(r.desc)}</Dong>}
            <Dong l="Áp cho hàng">{p.scope.sku ? `Mặt hàng ${p.scope.sku}` : p.scope.brandCode ? `Nhãn ${p.scope.brandCode}` : 'Mọi hàng mua từ nhà cung cấp'}</Dong>
            <Dong l="Áp cho chi nhánh">{cnAp.length ? cnAp.map(names.branchName).join(', ') : 'Mọi chi nhánh'}</Dong>
            <Dong l="Kỳ tính">{KY[String(r.cadence ?? r.period)] ?? 'Theo từng đơn, phiếu'}</Dong>
            <Dong l="NCC trả bằng">{CS_INFO[cs].settle}</Dong>
            {(r.note || est.note) && <Dong l="Ghi chú">{String(r.note ?? est.note)}</Dong>}
          </Card>

          <CachTinh p={p} />

          {cs === 'CS12' && <Card title="Khai trương và đặt hàng tặng">
            {quyenLoiCua(p).length > 0 && <div className="cs-ct-ql">NCC cam kết: {quyenLoiCua(p).map((x, i) => <span key={i} className="cs-loc-chip">{x.name}{x.sku && x.qty ? ` · ${x.qty} ${x.unit ?? ''}` : x.promised ? ` · ${x.promised}` : ''}</span>)}</div>}
            {lich.length ? <table /* vf-ngoai-le: bảng nhỏ chỉ đọc trong thẻ chi tiết chính sách */ className="cstm-mini"><thead><tr><th>Cửa hàng</th><th>Ngày khai trương</th><th>Đơn đặt hàng</th><th /></tr></thead>
              <tbody>{lich.map((o, i) => { const don = donCuaChinhSach(p, data.docs, o.branch)[0]; return <tr key={i}><td>{tenChiNhanh.get(o.branch) ?? o.branch}</td><td>{dmy(o.date)}</td>
                <td>{don ? <><Link to={`/mua-hang/tong-hop?mo=${don.don.id}`}>{don.don.docNo || 'Đơn nháp'}</Link> · {don.daNhan ? 'đã nhận hàng' : 'chờ nhận hàng'}</> : <span className="muted">Chưa đặt</span>}</td>
                <td className="r">{!don && taoDonDuoc(p) && <Link className="btn btn-sm btn-primary" to={duongTaoDon(p, o.branch)}>Tạo đơn đặt hàng</Link>}</td></tr>; })}</tbody></table> : <div className="muted">Chưa có lịch khai trương.</div>}
          </Card>}

          <Card title={`Chứng từ đã áp${gt?.chungTu.length ? ` (${gt.chungTu.length})` : ''}`} phai={<Link to="/mua-hang/chinh-sach?the=thuc-hien">Nhập kết quả, đối chiếu NCC</Link>}>
            {gt?.chungTu.length ? <table /* vf-ngoai-le: bảng nhỏ chỉ đọc trong thẻ chi tiết chính sách */ className="cstm-mini"><thead><tr><th>Số chứng từ</th><th>Ngày</th><th>Loại</th><th className="r">Số tiền (₫)</th><th>Trạng thái</th></tr></thead>
              <tbody>{gt.chungTu.slice(0, 30).map((c) => <tr key={c.id + c.docNo}><td><Link to={`/mua-hang/tong-hop?mo=${c.id}`}>{c.docNo || 'Nháp'}</Link></td><td>{dmy(c.docDate)}</td><td>{c.kind === 'rebate' ? 'Thưởng, hỗ trợ' : c.kind === 'receipt' ? 'Phiếu nhập' : c.kind === 'order' ? 'Đơn đặt hàng' : 'Khác'}</td><td className="r">{vnd(c.amount)}</td><td>{c.posted ? <span className="cstm-tt badge-ok">{c.kind === 'order' ? 'Đã duyệt' : 'Đã ghi sổ'}</span> : <span className="cstm-tt">Nháp</span>}</td></tr>)}</tbody></table>
              : <div className="muted">Chưa có chứng từ nào.</div>}
          </Card>

          <Card title="Hạch toán">
            <Dong l="Cách hạch toán">{KT_NAME[kt]} <span className={`cstm-kt ${kt === 'KT00' ? 'kt00' : ''}`}>{kt}</span></Dong>
            {deXuat.length ? <table /* vf-ngoai-le: bảng nhỏ chỉ đọc trong thẻ chi tiết chính sách */ className="cstm-mini"><thead><tr><th>Diễn giải</th><th>Nợ</th><th>Có</th><th className="r">Dự kiến (₫)</th></tr></thead>
              <tbody>{deXuat.map((x, i) => <tr key={i}><td>{x.label}</td><td>{x.debit}</td><td>{x.credit}</td><td className="r">{gt?.duKien != null ? vnd(x.amount) : '—'}</td></tr>)}</tbody></table>
              : <div className={kt === 'KT00' ? 'alert alert-bad' : 'muted'}>{kt === 'KT00' ? 'Chưa chọn cách hạch toán, không ghi sổ được. Bấm Sửa để chọn.' : 'Không sinh bút toán, chỉ theo dõi.'}</div>}
          </Card>

          <Card title="Tài liệu"><TepDinhKem ownerType="policy" ownerId={p.id} compact /></Card>
          {(p.version ?? 1) > 1 && <details className="cstm-card cs-ct-pb"><summary>Các phiên bản nội dung (đang dùng bản {p.version})</summary><PhienBan id={p.id} /></details>}
        </div>

        <aside className="cstm-ctp-phai">
          <Card title="Phê duyệt"><ul className="cs-duyet">
            <Buoc xong ten="Lập" ai={p.createdBy} luc={p.createdAt} />
            {buocs.map((b, i) => { const xong = ds === 'approved' || (ds === 'pending' && i < dy.buoc); const vet = dy.lich.find((x) => x.buoc === i); const cuoi = i === buocs.length - 1;
              return <Buoc key={i} xong={xong} dang={ds === 'pending' && i === dy.buoc} ten={b.vaiTro} ai={xong ? vet?.ai ?? (cuoi ? p.approvedBy : undefined) : undefined} luc={xong ? vet?.luc ?? (cuoi ? p.approvedAt : undefined) : undefined} />; })}
          </ul></Card>
          <LichSu ls={ls.filter((l) => l.event !== 'policy_comment')} />
          <TraoDoi id={p.id} list={ls.filter((l) => l.event === 'policy_comment')} onSent={napLog} />
        </aside>
      </div>

      {editing && <PolicyForm ngoaiHopDong value={editing} all={all} kinds={ALL_KINDS} onClose={() => setEditing(null)} onSaved={(code, stay) => { if (!stay) setEditing(null); void refresh(); void qc.invalidateQueries({ queryKey: ['mua-hang', 'history', 'policy', code] }); if (editing.id.startsWith('new-')) navigate(`/mua-hang/chinh-sach/chi-tiet?ma=${encodeURIComponent(code)}`); }} />}
      {tuChoi && <TuChoi busy={busy} onClose={() => setTuChoi(false)} onOk={(ly) => void doi('reject', ly)} />}
    </div>
  );
}

const Card = ({ title, phai, children }: { title: ReactNode; phai?: ReactNode; children: ReactNode }) => <section className="cstm-card cs-the"><div className="cs-the-dau"><b>{title}</b>{phai}</div>{children}</section>;
const Dong = ({ l, children }: { l: string; children: ReactNode }) => <div className="cs-dong"><span>{l}</span><div>{children}</div></div>;
const OSo = ({ l, nho, children }: { l: string; nho?: boolean; children: ReactNode }) => <div className="cstm-card cs-ct-o"><span>{l}</span><b className={nho ? 'nho' : ''}>{children}</b></div>;

/** Bảng mức hưởng: bậc, giai đoạn, đơn giá theo hàng, chiết khấu từng mã, mua – tặng, cửa hàng đăng ký. Không có bảng thì không hiện khối. */
function CachTinh({ p }: { p: Policy }) {
  const r = p.rule as R; const arr = (k: string): R[] => (Array.isArray(r[k]) ? r[k] : []);
  const pct = (x: unknown) => `${num(Number(x ?? 0))}%`;
  let dau: string[] = []; let dong: ReactNode[][] = [];
  if (arr('tiers').length && !r.scoring) { dau = ['Từ mức', 'Được hưởng']; dong = arr('tiers').map((x) => [x.fromPct !== undefined ? `${x.fromPct}% chỉ tiêu` : vnd(x.from), pct(x.pct)]); }
  else if (arr('stages').length) { dau = ['Giai đoạn', 'Doanh số từ (₫)', 'Được hưởng']; dong = arr('stages').map((x) => [`Ngày ${x.from}–${x.to}`, vnd(x.min), x.pct ? pct(x.pct) : `${vnd(x.amount)} ₫`]); }
  else if (arr('rates').length) { dau = ['Hàng', 'ĐVT', 'Mức (₫)']; dong = arr('rates').map((x) => [`${x.sku ? `${x.sku} · ` : x.nhom ? `Nhóm ${x.nhom} · ` : ''}${x.label ?? ''}`, x.unit ?? '', vnd(x.rate)]); }
  else if (p.kind === 'item_discount') { dau = ['Mã hàng', 'ĐVT', 'Từ SL', 'Giảm']; dong = arr('items').slice(0, 100).map((x) => [x.sku, x.unit ?? '', x.minQty ?? '', x.pct ? pct(x.pct) : `${vnd(x.amount)} ₫`]); }
  else if (p.kind === 'promo_gift') { dau = ['Mua', 'Tặng']; dong = giftItemsOf(p).map((x) => [`${x.buyQty} ${x.buyUnit} ${x.sku}`, `${x.getQty} ${x.getUnit || x.buyUnit} ${x.giftSku || 'cùng mã'}`]); }
  else if (arr('shops').length) { dau = ['Cửa hàng đăng ký', 'Mức', 'Tiền mỗi kỳ (₫)']; dong = arr('shops').map((x) => [tenChiNhanh.get(x.branch) ?? x.branch, x.level ?? '', vnd(x.amount ?? r.amount)]); }
  if (!dong.length) return null;
  return <Card title={arr('shops').length ? `Cửa hàng tham gia (${dong.length})` : 'Cách tính'}>
    <table /* vf-ngoai-le: bảng nhỏ chỉ đọc trong thẻ chi tiết chính sách */ className="cstm-mini"><thead><tr>{dau.map((h, i) => <th key={h} className={i && i === dau.length - 1 && p.kind !== 'promo_gift' ? 'r' : ''}>{h}</th>)}</tr></thead>
      <tbody>{dong.map((d, i) => <tr key={i}>{d.map((c, j) => <td key={j} className={j && j === dau.length - 1 && p.kind !== 'promo_gift' ? 'r' : ''}>{c}</td>)}</tr>)}</tbody></table>
  </Card>;
}

function Buoc({ xong, dang, ten, ai, luc }: { xong?: boolean; dang?: boolean; ten: string; ai?: string | null; luc?: string | null }) {
  return <li className={xong ? 'xong' : dang ? 'dang' : ''}><i>{xong ? '✓' : ''}</i><div><b>{ten}</b><small>{xong ? [ai, gio(luc)].filter(Boolean).join(' · ') || 'Đã xong' : dang ? 'Đang chờ duyệt' : 'Chưa tới'}</small></div></li>;
}

/** Một dòng lịch sử duy nhất: mọi việc (lập, sửa, trình, duyệt, từ chối, ngừng…), mới nhất trên cùng. */
function LichSu({ ls }: { ls: Log[] }) {
  const [het, setHet] = useState(false); const xs = [...ls].reverse(); const hien = het ? xs : xs.slice(0, 5);
  return <Card title="Lịch sử">
    {!xs.length && <div className="muted">Chưa có thay đổi nào.</div>}
    <ul className="cs-ls">{hien.map((l, i) => { const t = logSummary(l as never).replace(/^(Tạo|Duyệt): ?/, ''); const ly = (l.data as { reason?: string }).reason; const ten = EVENT_LABEL[l.event] ?? l.event;
      return <li key={i} className={['policy_rejected', 'policy_unapproved', 'policy_stopped'].includes(l.event) ? 'bad' : ''}><b>{ten}</b><small>{l.user} · {gio(l.ts)}</small>{l.event === 'policy_changed' && t && <div>{t}</div>}{ly && <div>{ly}</div>}</li>; })}</ul>
    {xs.length > 5 && <button className="cstm-link" onClick={() => setHet(!het)}>{het ? 'Thu gọn' : `Xem cả ${xs.length} lần`}</button>}
  </Card>;
}

function TraoDoi({ id, list, onSent }: { id: string; list: Log[]; onSent: () => void }) {
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [loi, setLoi] = useState('');
  const gui = async () => {
    if (!text.trim()) return;
    setBusy(true); setLoi('');
    try { await purchaseApi.policyComment(id, text.trim()); setText(''); onSent(); } catch (e) { setLoi(errorText(e)); } finally { setBusy(false); }
  };
  return <Card title="Trao đổi">
    {list.map((l, i) => <div key={i} className="cs-bl"><b>{l.user}</b> <small>{gio(l.ts)}</small><div>{String((l.data as { text?: string }).text ?? '')}</div></div>)}
    <div className="cstm-bl-nhap"><textarea className="input" rows={1} placeholder="Viết trao đổi…" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void gui(); }} />
      <button className="btn" disabled={busy || !text.trim()} title={busy ? "Đang gửi…" : !text.trim() ? "Gõ nội dung trao đổi rồi bấm Gửi" : undefined} onClick={() => void gui()}>Gửi</button></div>
    {loi && <div className="alert alert-bad">{loi}</div>}
  </Card>;
}

function TuChoi({ busy, onClose, onOk }: { busy: boolean; onClose: () => void; onOk: (ly: string) => void }) {
  const [ly, setLy] = useState('');
  return <Modal small title="Từ chối chính sách" onClose={onClose} footer={<><button className="btn btn-bad-o" disabled={busy || !ly.trim()} title={busy ? "Đang ghi…" : !ly.trim() ? "Ghi lý do từ chối rồi bấm Từ chối" : undefined} onClick={() => onOk(ly.trim())}>Từ chối</button><button className="btn" onClick={onClose}>Thoát</button></>}>
    <div className="field full"><label>Lý do <span style={{ color: '#d93025' }}>*</span></label><textarea className="input" rows={3} maxLength={500} autoFocus value={ly} onChange={(e) => setLy(e.target.value)} placeholder="Cần bổ sung, sửa gì" /></div>
  </Modal>;
}
