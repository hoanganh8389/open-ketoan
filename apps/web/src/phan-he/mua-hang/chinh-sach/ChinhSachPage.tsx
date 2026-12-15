/**
 * CHÍNH SÁCH MUA HÀNG (MH04) — BẢNG TỔNG mọi chính sách của mọi NCC: STT, NCC, loại, nội dung bằng chữ, phạm vi, hiệu lực,
 * trạng thái, người tạo / ngày giờ tạo, người sửa / ngày giờ sửa. Lọc, sắp xếp từng cột, xuất Excel; mới nhất lên đầu, dòng
 * vừa ghi tô sáng. Khai báo thường ngày làm ở Hồ sơ nhà cung cấp (mỗi NCC một nơi); bảng này để rà soát và xuất báo cáo
 * Báo cáo trải từng dòng ưu đãi (từng mã, từng bậc, từng chi nhánh) là màn riêng MH14 — ChiTietChinhSachPage.
 * Bộ máy: MỘT bảng purchase_policies — phiếu tự chọn chính sách khớp nhất (phạm vi hẹp hơn thắng, rồi tới ưu tiên).
 */
import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { POLICY_LABEL, STACK_KINDS, canRepeat, giftFlags, isRepeat, type ItemDiscount, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { scopeBranches } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { PartnerPicker } from '@/components/pickers';
import { useQuery } from '@tanstack/react-query';
import { KIND_HINT, ruleText } from './quyTac';
import { logSummary } from '../thanh-phan/LichSu';
import { ALL_KINDS, PolicyForm, newPolicy } from './PolicyForm';
// [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: điều kiện so bằng mã, chữ lấy ở bảng chữ
import { CAC_TRANG_THAI, TEN_AP_RIENG, TEN_CONG_DON, TEN_TRANG_THAI, badgeTrangThai, mucCo, trangThaiCs, type MucCo, type TrangThaiCs } from './trang-thai';
/** Loại khai ở màn này; hạn thanh toán, hạn mức công nợ khai ở hợp đồng (khối Điều khoản hợp đồng). */
const KHAI_O_DAY: PolicyKind[] = ALL_KINDS.filter((k) => k !== 'payment_term' && k !== 'credit_limit');
import { purchaseApi, today, useMuaHang, useNames, type LogRow } from '../du-lieu';
import { dmy } from '../chung';
import '../mua-hang.css';
import { useThaoTac } from '@/lib/manHinh';
import { BangNho } from '@/components/khung';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: bố cục chung như MH11 (ThanhDanhSach): Trạng thái là ô chip, NCC · loại · áp riêng · cộng dồn vào ngăn Bộ lọc (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';

type Row = Policy & { stt: number; state: TrangThaiCs };
/** Cách áp / cộng dồn của một chính sách: ô tích (chỉ đọc) cho quen mắt; loại không có lựa chọn này thì gạch ngang. */
// Mua X tặng Y nhiều dòng: tất cả dòng / không dòng nào / "theo dòng" (một số dòng).
// [2026-11-20 khanhtd] TRA-CUU — bảng CK theo mã áp riêng theo dòng → "Theo dòng" như mua X tặng Y (đóng góp)
const itemRows = (p: Policy) => ((p.rule.items as ItemDiscount[] | undefined) ?? []);
const apRieng = (p: Policy): MucCo => (p.kind === 'promo_gift' ? mucCo(giftFlags(p).exclusive, giftFlags(p).rows)
  : p.kind === 'item_discount' && p.rule.apply !== 'exclusive' && itemRows(p).some((i) => i.apply === 'exclusive') ? mucCo(itemRows(p).filter((i) => i.apply === 'exclusive').length, itemRows(p).length) : STACK_KINDS.includes(p.kind) ? (p.rule.apply === 'exclusive' ? 'all' : 'none') : '');
const congDon = (p: Policy): MucCo => (p.kind === 'promo_gift' ? mucCo(giftFlags(p).repeat, giftFlags(p).rows) : canRepeat(p) ? (isRepeat(p) ? 'all' : 'none') : '');
const Tick = ({ v, title }: { v: MucCo; title: string }) => (!v ? <span className="muted" title="Loại chính sách này không có lựa chọn này">—</span>
  : v === 'mixed' ? <span title="Một số dòng có, một số không — mở chính sách xem từng dòng" style={{ fontSize: 11.5 }}>◪ theo dòng</span>
  : <input type="checkbox" checked={v === 'all'} readOnly tabIndex={-1} title={title} style={{ pointerEvents: 'none' }} />);
const stamp = (iso?: string) => (iso ? new Date(iso).toLocaleString('vi-VN', { hour12: false }) : '');

export function ChinhSachPage() {
  const navigate = useNavigate();
  const { data, isLoading, refresh } = useMuaHang();
  const tt = useThaoTac('mua-hang.chinh-sach'); // [2026-11-13 08:00 PM kiennt] NT-HT-003 — Thêm chính sách theo thao tác "them" của màn MH04 (đóng góp)
  const names = useNames();
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState<PolicyKind | ''>((params.get('loai') as PolicyKind) ?? '');
  const [partner, setPartner] = useState(params.get('ncc') ?? '');
  const [state, setState] = useState('');
  const [apply, setApply] = useState('');
  const [repeat, setRepeat] = useState('');
  const [hint, setHint] = useState(false);
  const [editing, setEditing] = useState<Policy | null>(null);
  const [justSaved, setJustSaved] = useState('');
  const now = today();
  // Thay đổi gần nhất của từng chính sách (nhật ký: ai, lúc nào, đổi gì).
  const logs = useQuery({ queryKey: ['mua-hang', 'history', 'policies'], queryFn: () => purchaseApi.history({}) });
  const lastLog = useMemo(() => { const m = new Map<string, LogRow>(); for (const l of logs.data ?? []) if ((l.event === 'policy_changed' || l.event === 'policy_created') && !m.has(l.docNo)) m.set(l.docNo, l); return m; }, [logs.data]);
  const stateOf = (p: Policy) => trangThaiCs(p, now);
  const rows: Row[] = useMemo(() => (data?.policies ?? [])
    .filter((p) => (!kind || p.kind === kind) && (!partner || p.scope.partnerCode === partner) && (!state || stateOf(p) === state)
      && (!apply || apRieng(p) === apply) && (!repeat || congDon(p) === repeat))
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.code.localeCompare(a.code))
    .map((p, i) => ({ ...p, stt: i + 1, state: stateOf(p) })), [data, kind, partner, state, apply, repeat]); // eslint-disable-line react-hooks/exhaustive-deps

  const columns: Column<Row>[] = [
    { key: 'stt', header: 'STT', type: 'number', width: 50 },
    { key: 'apRieng', header: 'Áp riêng', width: 72, value: (r) => TEN_AP_RIENG[apRieng(r)], render: (r) => <Tick v={apRieng(r)} title={apRieng(r) === 'all' ? 'Áp riêng: mã nhận chương trình này thì không nhận chương trình khác' : 'Áp đồng thời: cộng với các chương trình khác'} /> },
    { key: 'congDon', header: 'Cộng dồn', width: 76, value: (r) => TEN_CONG_DON[congDon(r)], render: (r) => <Tick v={congDon(r)} title={congDon(r) === 'all' ? 'Cộng dồn: đủ điều kiện mấy lần hưởng mấy lần' : 'Chỉ hưởng một lần'} /> },
    { key: 'partnerCode', header: 'Mã nhà cung cấp', type: 'code', width: 100, value: (r) => r.scope.partnerCode ?? '', render: (r) => r.scope.partnerCode ? <Link to={`/danh-muc/nha-cung-cap?ma=${encodeURIComponent(r.scope.partnerCode)}`}>{r.scope.partnerCode}</Link> : <span className="muted">Mọi NCC</span> },
    { key: 'partnerName', header: 'Tên nhà cung cấp', width: 230, value: (r) => (r.scope.partnerCode ? names.partnerName(r.scope.partnerCode) : ''), render: (r) => (r.scope.partnerCode ? <span title={names.partnerName(r.scope.partnerCode)}>{names.partnerName(r.scope.partnerCode)}</span> : null) },
    { key: 'partnerTax', header: 'MST NCC', type: 'code', width: 110, value: (r) => (r.scope.partnerCode ? names.partner(r.scope.partnerCode)?.taxCode ?? '' : '') },
    { key: 'partnerPhone', header: 'SĐT NCC', type: 'code', width: 110, value: (r) => (r.scope.partnerCode ? names.partner(r.scope.partnerCode)?.phone ?? '' : '') },
    { key: 'partnerAddress', header: 'Địa chỉ NCC', width: 220, value: (r) => (r.scope.partnerCode ? names.partner(r.scope.partnerCode)?.address ?? '' : ''), render: (r) => <span title={r.scope.partnerCode ? names.partner(r.scope.partnerCode)?.address ?? '' : ''}>{r.scope.partnerCode ? names.partner(r.scope.partnerCode)?.address : ''}</span> },
    { key: 'contract', header: 'Hợp đồng', type: 'code', width: 150, title: 'Chính sách ghi trong hợp đồng mua nào (MH29); trống = chính sách ngoài hợp đồng', value: (r) => r.scope.contractCode ?? '', render: (r) => r.scope.contractCode ? <Link to={`/mua-hang/hop-dong`} title="Mở danh sách hợp đồng mua">{r.scope.contractCode}</Link> : <span className="muted">ngoài HĐ</span> },
    { key: 'kind', header: 'Loại chính sách', width: 170, value: (r) => POLICY_LABEL[r.kind] },
    { key: 'content', header: 'Nội dung', width: 360, value: (r) => ruleText(r) },
    { key: 'scope', header: 'Phạm vi khác', width: 150, value: (r) => [r.scope.brandCode && `Nhãn ${r.scope.brandCode}`, r.scope.sku && `Mã ${r.scope.sku}`, (scopeBranches(r.scope).length === 1 ? names.branchName(scopeBranches(r.scope)[0]!) : scopeBranches(r.scope).length ? `${scopeBranches(r.scope).length} chi nhánh: ${scopeBranches(r.scope).join(', ')}` : '')].filter(Boolean).join(' · ') },
    { key: 'validFrom', header: 'Hiệu lực từ', width: 90, value: (r) => dmy(r.validFrom) },
    { key: 'validTo', header: 'Đến', width: 90, value: (r) => dmy(r.validTo) },
    { key: 'state', header: 'Trạng thái', width: 110, render: (r) => <span className={`badge ${badgeTrangThai(r.state)}`}>{TEN_TRANG_THAI[r.state]}</span>, value: (r) => TEN_TRANG_THAI[r.state] },
    { key: 'code', header: 'Mã chính sách', type: 'code', width: 150 },
    { key: 'name', header: 'Tên', width: 260 },
    { key: 'createdBy', header: 'Người tạo', width: 110 },
    { key: 'createdAt', header: 'Ngày giờ tạo', width: 140, value: (r) => stamp(r.createdAt) },
    { key: 'updatedBy', header: 'Người sửa', width: 110 },
    { key: 'updatedAt', header: 'Ngày giờ sửa', width: 140, value: (r) => stamp(r.updatedAt) },
    { key: 'lastChange', header: 'Thay đổi gần nhất (đổi gì)', width: 360, value: (r) => { const l = lastLog.get(r.code); return l ? `${l.event === 'policy_created' ? 'Tạo' : 'Sửa'} bởi ${l.user} ${stamp(l.ts)}: ${logSummary(l)}` : ''; } },
  ];

  const datNcc = (c: string) => { setPartner(c); setParams((x) => { const n = new URLSearchParams(x); if (c) n.set('ncc', c); else n.delete('ncc'); return n; }, { replace: true }); };
  // [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: Trạng thái vào ngăn Bộ lọc; ô tích chọn dòng (useChonDong) (đóng góp)
  const bl = useBoLoc({ partner, kind, apply, repeat, state }, (v) => { if (v.partner !== partner) datNcc(v.partner); setKind(v.kind); setApply(v.apply); setRepeat(v.repeat); setState(v.state); }, { partner: '', kind: '' as PolicyKind | '', apply: '', repeat: '', state: '' });
  const nb = useNutBang();
  const { t } = useT();
  const ch = useChonDong(rows, (r) => r.id);
  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const moDong = (r: Row) => (r.scope.contractCode ? navigate(`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(r.scope.contractCode)}&the=gia`) : setEditing(r));
  const dsTrangThai: { key: string; ten: string }[] = [{ key: '', ten: 'Mọi trạng thái' }, ...CAC_TRANG_THAI.map((k) => ({ key: k as string, ten: TEN_TRANG_THAI[k] }))];

  // Đường dẫn cũ ?xem=bao-cao → màn báo cáo chi tiết riêng (MH14).
  if (params.get('xem') === 'bao-cao') return <Navigate to="/mua-hang/chi-tiet-chinh-sach" replace />;
  return (
    <>
      <PageHeader title="Chính sách mua hàng" code="MH04" helpKey="mua-hang-chinh-sach"
        subtitle="Rà soát chính sách đã có. Chính sách mua khai trong hợp đồng có NCC (Hợp đồng › Giá và chính sách); dòng khai ngoài hợp đồng là bản cũ — nên đưa vào hợp đồng, không thêm mới ở đây" />
      <div className="card">
        {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thanh nút chung thay dải lọc + nút riêng (đóng góp) */}
        {/* [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: §3g — Trạng thái từ `trai` vào Bộ lọc; Khai chính sách trong hợp đồng là Thêm, MH14 · ý nghĩa các loại vào mũi tên Thêm; dòng đếm xuống chú thích bảng; Xem trên thanh "Đã chọn" (đóng góp) */}
        <ThanhDanhSach huongDan="mua-hang-chinh-sach" inDs={false} lamMoi={() => void refresh()} bang={nb}
          them={{
            /* [2026-12-02 10:45 PM Nguyễn Văn Thủy] HD — KHAI MỘT CHỖ: không thêm chính sách lẻ ở đây — chính sách mua khai trong hợp đồng có NCC (đóng góp) */
            chinh: { key: 'hop-dong', label: 'Khai chính sách trong hợp đồng →', onClick: () => navigate('/mua-hang/hop-dong') },
            luaChon: [
              { key: 'mh14', label: 'Xem chi tiết từng dòng (MH14) →', onClick: () => navigate('/mua-hang/chi-tiet-chinh-sach') },
              { key: 'y-nghia', label: [hint ? 'Ẩn' : 'Xem', 'ý nghĩa các loại'].join(' '), onClick: () => setHint(!hint) },
            ],
          }}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : t('ketoan:hint.select_row')} onClick={() => mot && moDong(mot)}>{t('ketoan:action.view')}</button> }}
          boLoc={bl.boLoc(<>
            <select className="select input" value={bl.nhap.state} onChange={(e) => bl.dat('state', e.target.value)}>{dsTrangThai.map((m) => <option key={m.key} value={m.key}>{m.ten}</option>)}</select>
            <PartnerPicker kind="supplier" value={bl.nhap.partner} onChange={(c) => bl.dat('partner', c)} placeholder="Lọc theo nhà cung cấp" />
            <select className="select input" value={bl.nhap.kind} onChange={(e) => bl.dat('kind', e.target.value as PolicyKind | '')}><option value="">Mọi loại chính sách</option>{ALL_KINDS.map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}</select>
            <select className="select input" value={bl.nhap.apply} onChange={(e) => bl.dat('apply', e.target.value)} title="Áp riêng: mã nhận chương trình thì không nhận chương trình khác; áp đồng thời: cộng với các chương trình khác"><option value="">Áp riêng / đồng thời: tất cả</option><option value="all">☑ Áp riêng</option><option value="none">☐ Áp đồng thời</option><option value="mixed">◪ Theo dòng</option></select>
            <select className="select input" value={bl.nhap.repeat} onChange={(e) => bl.dat('repeat', e.target.value)} title="Cộng dồn: đủ điều kiện mấy lần hưởng mấy lần (mua X tặng Y, CK số tiền có mức tổng đơn)"><option value="">Cộng dồn: tất cả</option><option value="all">☑ Cộng dồn</option><option value="none">☐ Chỉ một lần</option><option value="mixed">◪ Theo dòng</option></select>
          </>)} />
        {kind && !hint && <div className="alert alert-info" style={{ margin: '0 12px 8px', fontSize: 12.5 }}><b>{POLICY_LABEL[kind]}:</b> {KIND_HINT[kind]}</div>}
        {hint && <YNghia counts={data?.policies ?? []} onPick={(k) => { setKind(k); setHint(false); }} />}
        {isLoading || !data ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="mh-chinh-sach-v3" exportName="chinh-sach-mua-hang" exportTitle="CHÍNH SÁCH MUA HÀNG"
            note={<span className="muted" style={{ fontSize: 12 }}>{rows.length} chính sách · mới nhất ở trên · nhấp đúp để xem chi tiết</span>}
            rows={rows} rowKey={(r) => r.id} columns={[ch.cot, ...columns]} onRowDoubleClick={moDong}
            rowClassName={(r) => `${r.code === justSaved ? 'mh-row-new' : ''} ${r.state === 'active' ? '' : 'muted'}`} footerLabel={false} emptyText="Chưa có chính sách khớp bộ lọc" />
        )}
      </div>
      {/* [2026-12-02 10:30 PM Nguyễn Văn Thủy] HD — KHAI MỘT CHỖ: hạn thanh toán / hạn mức công nợ chỉ khai ở hợp đồng — tạo mới ở đây không có hai loại này (bản cũ vẫn sửa / tắt được) (đóng góp) */}
      {editing && <PolicyForm value={editing} all={data?.policies ?? []} kinds={editing.id.startsWith('new-') ? KHAI_O_DAY : ALL_KINDS} onClose={() => setEditing(null)} onSaved={(code, stay) => { if (!stay) setEditing(null); setJustSaved(code); void refresh(); }} />}
    </>
  );
}

/** Bảng ý nghĩa từng loại chính sách + hai ô tích Áp riêng / Cộng dồn; bấm một loại là lọc theo loại đó. */
function YNghia({ counts, onPick }: { counts: Policy[]; onPick: (k: PolicyKind) => void }) {
  return (
    <div className="card" style={{ margin: '0 12px 8px', padding: 10 }}>
      {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={[...ALL_KINDS]} rowKey={(k) => k} onRowClick={onPick} columns={[
        { key: 'kind', header: 'Loại chính sách', width: 200, value: (k) => POLICY_LABEL[k], render: (k) => <b title="Bấm để lọc theo loại này">{POLICY_LABEL[k]}</b> },
        { key: 'hint', header: 'Ý nghĩa', value: (k) => KIND_HINT[k], render: (k) => <span style={{ fontSize: 12.5 }}>{KIND_HINT[k]}</span> },
        { key: 'stack', header: 'Áp riêng', title: 'Có ô tích Áp riêng không', width: 80, render: (k) => (STACK_KINDS.includes(k) ? 'có' : <span className="muted">—</span>) },
        { key: 'cong', header: 'Cộng dồn', title: 'Có ô tích Cộng dồn không', width: 150, render: (k) => (k === 'promo_gift' ? 'có (mặc định tích)' : k === 'trade_discount' ? 'CK số tiền có mức tổng đơn' : <span className="muted">—</span>) },
        { key: 'so', header: 'Số CS', width: 70, className: 'num', value: (k) => counts.filter((p) => p.kind === k).length, render: (k) => counts.filter((p) => p.kind === k).length },
      ]} />
      <div className="muted" style={{ fontSize: 12, marginTop: 6, lineHeight: 1.5 }}>
        <b>☑ Áp riêng</b>: mã hàng nhận chương trình này thì không nhận chương trình chiết khấu / khuyến mại nào khác (mã khác vẫn áp). <b>☐</b> = áp đồng thời, cộng với các chương trình khác.<br />
        <b>☑ Cộng dồn</b>: đủ điều kiện mấy lần hưởng mấy lần — mua 2 tặng 1 thì mua 4 tặng 2; giảm 2 triệu khi đơn từ 50 triệu thì đơn 100 triệu giảm 4 triệu. <b>☐</b> = chỉ hưởng một lần.<br />
        "—": loại đó không có lựa chọn này (CK %, bậc SL, CK theo mã vốn tính theo tiền / từng ĐVT; thưởng, hạn mức… không tính trên từng phiếu).
      </div>
    </div>
  );
}
