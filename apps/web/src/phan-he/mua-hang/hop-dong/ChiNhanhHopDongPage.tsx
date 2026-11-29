// [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12 tài liệu 30: HAI LUỒNG HO / CHI NHÁNH — màn đơn vị (MH37) (đóng góp)
// [2026-11-30 03:00 AM Nguyễn Văn Thủy] HD — GĐ14 tài liệu 31 §2.2: chọn đơn vị theo CÂY; chọn hợp đồng → SƠ ĐỒ 5 BƯỚC (Công ty thiết lập → Phạm vi →
// Đăng ký → Chính sách → Thực hiện), mỗi bước một trạng thái + một nút đúng việc tiếp theo theo quyền; đơn vị con thừa hưởng đăng ký cấp trên (đóng góp)
/**
 * Luồng Công ty: lập hợp đồng → duyệt (màn Hợp đồng mua hàng).
 * Luồng đơn vị (màn này): chọn đơn vị (người bị giới hạn chỉ chọn đơn vị của mình) → danh sách hợp đồng trong phạm vi → chọn dòng: sơ đồ thực hiện.
 * Không thấy đăng ký, hạn mức, công nợ của đơn vị khác; đăng ký cấp trên đã duyệt thì đơn vị con thừa hưởng.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { POLICY_LABEL, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { XemCot } from '@/components/XemNhom';
import { FileText, ShoppingCart, Target, Users } from 'lucide-react';
import { MenuThem } from '@/components/MenuThem';
import { ChonDonViCay } from '@/components/ChonDonViCay';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { useHoiLyDo } from '@/components/HopLyDo';
import { useWorkBranch } from '@/lib/workBranch';
import { useCayDonVi } from '@/lib/cayDonVi';
import { api, errorText } from '@/lib/api';
import { useThaoTac } from '@/lib/manHinh';
import { P, purchaseApi, today, useMuaHang, vnd } from '../du-lieu';
import { ruleText } from '../chinh-sach/quyTac';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { CONTRACT_KINDS } from '../chinh-sach/PolicyBlock';
import { DangKyForm, type DangKyFormValue } from './DangKyApDung';

type Cs = { id: string; code: string; name: string; kind: string; rule: Record<string, unknown>; scope: Policy['scope']; validFrom?: string; validTo?: string; isActive: boolean; branches?: string[] };
interface App { id: string; status: string; allocatedValue: number | null; creditLimit: number | null; purchaseLimit: number | null; purchasePeriod: string; orderLimit: number | null; paymentTermDays: number | null; validFrom: string | null; validTo: string | null; policyCodes: string[]; note: string; rejectReason: string }
interface Row {
  code: string; name: string; type: string; partnerCode: string; partnerName: string; startDate: string | null; endDate: string | null; needsRegistration: boolean;
  scopeVia: { code: string; name: string } | null; scopeAll: boolean; brandCount: number; skuCount: number; priceRows: number; priceSkus: number; policyCount: number;
  application: App | null; inherited: (App & { branchCode: string; branchName: string }) | null; received: number; debt: number;
  policies: { chung: Cs[]; capTren: Cs[]; cuaToi: Cs[]; khac: Cs[] };
}

const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const TT: Record<string, [string, string]> = { draft: ['Nháp', 'badge-gray'], pending: ['Chờ duyệt', 'badge-info'], approved: ['Đã duyệt', 'badge-ok'] };
const ttDk = (r: Row): [string, string] => (r.application ? TT[r.application.status] ?? [r.application.status, ''] : r.inherited ? [`Theo ${r.inherited.branchName}`, 'badge-ok'] : r.needsRegistration ? ['Chưa đăng ký', 'badge-bad'] : ['Không yêu cầu', 'badge-info']);
/** Đơn vị được lập chứng từ theo hợp đồng: đăng ký riêng đã duyệt, thừa hưởng cấp trên, hoặc loại hợp đồng không cần đăng ký. */
const duocDung = (r: Row) => (r.application ? r.application.status === 'approved' : Boolean(r.inherited) || !r.needsRegistration);
const dkHieuLuc = (r: Row) => (r.application?.status === 'approved' ? r.application : r.inherited);
const asPolicy = (c: Cs) => c as unknown as Policy;

export function ChiNhanhHopDongPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const tt = useThaoTac('mua-hang.hop-dong-chi-nhanh');
  const ttHd = useThaoTac('mua-hang.hop-dong');
  const mine = useMyBranches();
  const work = useWorkBranch();
  const cay = useCayDonVi();
  const [cn, setCn] = useState('');
  useEffect(() => {
    if (cn || !cay.ready) return;
    const ok = (c: string) => Boolean(c) && cay.index.has(c) && (!mine || mine.includes(c));
    setCn(ok(work) ? work : (mine?.[0] ?? cay.list.find((u) => u.isActive)?.code ?? ''));
  }, [cay.ready, work]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useQuery({ queryKey: ['mua-hang', 'branch-contracts', cn], enabled: Boolean(cn), queryFn: () => api.get<Row[]>(`${P}/branch-contracts`, { branchCode: cn, asOf: today() }) });
  const [sel, setSel] = useState('');
  const [tim, setTim] = useState('');
  const [locDk, setLocDk] = useState('');
  const ds = (q.data ?? []).filter((r) => (!locDk || ttDk(r)[0] === locDk) && (!tim || `${r.code} ${r.partnerName}`.toLowerCase().includes(tim.toLowerCase())));
  const row = (q.data ?? []).find((r) => r.code === sel) ?? null;
  const reload = () => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'branch-contracts'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-applications'] }); };
  const datHang = (r: Row) => navigate(`/mua-hang/tong-hop?moi=order&ncc=${encodeURIComponent(r.partnerCode)}&hd=${encodeURIComponent(r.code)}`);
  const cols: Column<Row>[] = [
    { key: 'code', header: 'Số hợp đồng', type: 'code', width: 150, bold: true },
    { key: 'partnerName', header: 'Nhà cung cấp', width: 240 },
    { key: 'endDate', header: 'Hiệu lực đến', width: 100, value: (r) => dmy(r.endDate) || 'Không thời hạn' },
    { key: 'dk', header: 'Tình trạng đăng ký', width: 150, title: 'Đăng ký thực hiện của đơn vị đang xem (hoặc thừa hưởng từ đơn vị cấp trên)', value: (r) => ttDk(r)[0], render: (r) => <span className={`badge ${ttDk(r)[1]}`}>{ttDk(r)[0]}</span> },
    { key: 'hm', header: 'Hạn mức công nợ', type: 'money', width: 120, title: 'Hạn mức công nợ theo đăng ký thực hiện (riêng hoặc thừa hưởng)', value: (r) => dkHieuLuc(r)?.creditLimit ?? '' },
    { key: 'received', header: 'Giá trị đã thực hiện (năm)', type: 'money', width: 120, sum: true, title: 'Phiếu nhập − trả đã duyệt của đơn vị theo hợp đồng từ đầu năm (chưa thuế)' },
    { key: 'debt', header: 'Công nợ phải trả', type: 'money', width: 120, sum: true, title: 'Công nợ còn mở của chứng từ đơn vị theo hợp đồng' },
  ];
  return (
    <>
      <PageHeader title="Hợp đồng theo đơn vị" code="MH37" helpKey="hop-dong-chi-nhanh" subtitle="Hợp đồng đã phê duyệt trong phạm vi áp dụng của đơn vị: đăng ký thực hiện, chính sách mua hàng, tình hình thực hiện" />
      <div className="card">
        <div className="row" style={{ gap: 8, padding: '8px 12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontWeight: 600 }}>Đơn vị</label>
          <ChonDonViCay value={cn} allowed={mine} onChange={(c) => { setCn(c); setSel(''); }} disabled={mine?.length === 1} title={mine?.length === 1 ? 'Người dùng chỉ được phân quyền tại đơn vị này' : undefined} />
          <input className="input" style={{ width: 300 }} placeholder="Tìm số hợp đồng, nhà cung cấp…" value={tim} onChange={(e) => setTim(e.target.value)} />
          <span style={{ flex: 1 }} />
          <label className="muted">Tình trạng đăng ký</label>
          <select className="select input" style={{ width: 200 }} value={locDk} onChange={(e) => setLocDk(e.target.value)}><option value="">Tất cả</option>{[...new Set((q.data ?? []).map((r) => ttDk(r)[0]))].map((t) => <option key={t} value={t}>{t}</option>)}</select>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : <DataGrid storageKey="mh37-3" rows={ds} rowKey={(r) => r.code} columns={cols} footerLabel="Cộng" onSelect={(r) => setSel(r?.code ?? '')}
          rowClassName={(r) => (r.code === sel ? 'is-selected' : !duocDung(r) && !r.application ? 'mh-row-warn' : '')} exportName="hop-dong-theo-don-vi" exportTitle={`HỢP ĐỒNG THEO ĐƠN VỊ ${cn}`} emptyText="Đơn vị chưa có hợp đồng đã phê duyệt trong phạm vi áp dụng" />}
      </div>
      {row && <ChiTietApDung key={`${cn}|${row.code}`} row={row} cn={cn} tenCn={cay.index.get(cn)?.name ?? cn} coSua={Boolean(tt.dungLai)} coDuyet={Boolean(ttHd.duyet)}
        onOpen={() => navigate(`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(row.code)}`)} onOrder={() => datHang(row)} onChanged={reload} />}
    </>
  );
}

// [2026-11-30 04:30 AM Nguyễn Văn Thủy] GĐ15 theo ảnh mẫu: "Chi tiết áp dụng tại đơn vị" — 4 ô (Phạm vi · Đăng ký · Chính sách · Điều kiện lập đơn mua),
// MỘT nút chính đổi theo tình trạng + quyền, việc phụ vào ⋯. Bỏ sơ đồ nhiều bước (đóng góp)
function O({ icon, ten, nhan, mau, children, onClick, title }: { icon: ReactNode; ten: string; nhan: string; mau: string; children?: ReactNode; onClick?: () => void; title?: string }) {
  return (
    <div className={`ad-o ${onClick ? 'bam' : ''}`} onClick={onClick} title={title} role={onClick ? 'button' : undefined}>
      <span className="ad-icon">{icon}</span>
      <div><b>{ten}</b><div><span className={`badge ${mau}`}>{nhan}</span></div><div className="ad-mo-ta">{children}</div></div>
    </div>
  );
}

function ChiTietApDung({ row, cn, tenCn, coSua, coDuyet, onOpen, onOrder, onChanged }: { row: Row; cn: string; tenCn: string; coSua: boolean; coDuyet: boolean; onOpen: () => void; onOrder: () => void; onChanged: () => void }) {
  const hd = useQuery({ queryKey: ['mua-hang', 'contract', row.code], queryFn: () => purchaseApi.contract(row.code) });
  const [dk, setDk] = useState<DangKyFormValue | null>(null);
  const [xemDk, setXemDk] = useState(false);
  const [moCs, setMoCs] = useState(false);
  const [bao, setBao] = useState('');
  const lyDo = useHoiLyDo();
  const lam = useMutation({
    mutationFn: (x: { id: string; act: string; reason?: string }) => api.post(`${P}/contract-applications/${x.id}/${x.act}`, { reason: x.reason ?? '' }),
    onSuccess: (_r, x) => { setBao(x.act === 'submit' ? 'Đã gửi duyệt đăng ký thực hiện.' : x.act === 'approve' ? 'Đã phê duyệt đăng ký thực hiện.' : 'Đã từ chối đăng ký thực hiện.'); onChanged(); },
    onError: (e) => setBao(errorText(e)),
  });
  const a = row.application;
  const hl = dkHieuLuc(row);
  const tu = row.startDate && row.startDate > today() ? row.startDate : today();
  const giaTri = (x: App) => ({ allocatedValue: x.allocatedValue, creditLimit: x.creditLimit, purchaseLimit: x.purchaseLimit, purchasePeriod: x.purchasePeriod, orderLimit: x.orderLimit, paymentTermDays: x.paymentTermDays, policyCodes: x.policyCodes, validFrom: x.validFrom, validTo: x.validTo });
  const moDk = (rieng?: boolean) => setDk(a ? { id: a.id, contractCode: row.code, branchCode: cn, ...giaTri(a), note: a.note, copiedFrom: '' }
    : { contractCode: row.code, branchCode: cn, allocatedValue: null, creditLimit: null, purchaseLimit: null, purchasePeriod: 'month', orderLimit: null, paymentTermDays: null, policyCodes: [], validFrom: tu, validTo: row.endDate, note: '', copiedFrom: '',
      ...(rieng && row.inherited ? { ...giaTri(row.inherited), validFrom: tu, copiedFrom: row.inherited.branchCode } : {}) });
  const tuChoi = async () => { if (!a) return; const r = await lyDo.hoi({ title: `Từ chối đăng ký ${cn}`, label: 'Lý do từ chối', placeholder: 'Người lập sẽ thấy để sửa' }); if (r !== null) lam.mutate({ id: a.id, act: 'reject', reason: r }); };
  const coGia = row.priceRows > 0;
  const san = duocDung(row) && coGia;
  const p = row.policies;
  const soCs = p.chung.length + p.capTren.length + p.cuaToi.length;
  // Ô Đăng ký thực hiện
  const [nhanDk, mauDk] = ttDk(row);
  const moTaDk = hl ? `Hạn mức công nợ ${hl.creditLimit ? vnd(hl.creditLimit) : 'không giới hạn'} · thanh toán ${hl.paymentTermDays ? `${hl.paymentTermDays} ngày` : 'theo hợp đồng'}`
    : a?.rejectReason && a.status === 'draft' ? `Bị từ chối: ${a.rejectReason}` : a?.status === 'pending' ? 'Đang chờ Công ty phê duyệt.' : a ? 'Chưa gửi duyệt.'
    : row.needsRegistration ? 'Đơn vị cần đăng ký và được phê duyệt.' : 'Áp dụng theo điều kiện chung của hợp đồng.';
  // Nút chính theo tình trạng + quyền
  const nut: [string, () => void] | null = a?.status === 'pending' ? (coDuyet ? ['Phê duyệt đăng ký', () => lam.mutate({ id: a.id, act: 'approve' })] : ['Xem đăng ký', () => setXemDk(true)])
    : a?.status === 'draft' ? (coSua ? ['Hoàn thiện đăng ký', () => moDk()] : ['Xem đăng ký', () => setXemDk(true)])
    : !duocDung(row) ? (coSua && hd.data ? ['Đăng ký thực hiện', () => moDk()] : null)
    : !coGia ? ['Xem hợp đồng', onOpen]
    : ['Lập đơn đặt hàng', onOrder];
  const menu = [
    { label: 'Mở hợp đồng', onClick: onOpen },
    { label: 'Danh sách chính sách', onClick: () => setMoCs(true) },
    ...(a ? [{ label: 'Xem đăng ký thực hiện', onClick: () => setXemDk(true) }] : []),
    ...(a?.status === 'draft' && coSua ? [{ label: 'Gửi duyệt đăng ký', onClick: () => lam.mutate({ id: a.id, act: 'submit' }) }] : []),
    ...(a?.status === 'pending' && coDuyet ? [{ label: 'Từ chối đăng ký', onClick: () => void tuChoi() }] : []),
    ...(!a && row.inherited && coSua && hd.data ? [{ label: 'Đăng ký riêng cho đơn vị', title: `Đơn vị đang áp dụng đăng ký của ${row.inherited.branchName}; đăng ký riêng khi cần hạn mức / thời hạn thanh toán khác`, onClick: () => moDk(true) }] : []),
  ];
  return (
    <div className="card" style={{ marginTop: 10, padding: 12 }}>
      {lyDo.hop}
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 15 }}>Chi tiết áp dụng tại đơn vị</b><span className="muted">|</span><span><b>{row.code}</b> — {row.partnerName}</span>
        <span style={{ flex: 1 }} />
        {nut && <button type="button" className="btn btn-primary" disabled={lam.isPending} onClick={nut[1]}>{nut[0]}</button>}
        <MenuThem items={menu} />
      </div>
      {bao && <div className="alert alert-info" style={{ marginBottom: 8 }}>{bao}</div>}
      <div className="ad-luoi">
        <O icon={<Target size={22} />} ten="Phạm vi áp dụng" nhan={row.scopeVia ? `Theo ${row.scopeVia.name}` : row.scopeAll ? 'Toàn hệ thống' : 'Thuộc phạm vi'} mau="badge-ok">
          {row.scopeAll ? 'Áp dụng chung cho mọi đơn vị.' : row.scopeVia ? `Hợp đồng áp dụng cho ${row.scopeVia.name} và đơn vị trực thuộc.` : `Áp dụng cho ${tenCn}.`}
        </O>
        <O icon={<Users size={22} />} ten="Đăng ký thực hiện" nhan={nhanDk} mau={mauDk} onClick={a ? () => setXemDk(true) : undefined}>{moTaDk}</O>
        <O icon={<FileText size={22} />} ten="Chính sách áp dụng" nhan={p.cuaToi.length ? 'Đã thiết lập riêng' : soCs ? `${soCs} chính sách` : 'Theo hợp đồng'} mau={p.cuaToi.length ? 'badge-info' : 'badge-gray'} onClick={() => setMoCs(true)} title="Xem danh sách chính sách áp dụng cho đơn vị">
          {p.cuaToi.length ? 'Có chính sách mua hàng riêng cho đơn vị.' : soCs ? 'Áp dụng chính sách của Công ty / đơn vị cấp trên.' : 'Áp dụng giá và chính sách theo hợp đồng.'}
        </O>
        <O icon={<ShoppingCart size={22} />} ten="Điều kiện để lập đơn mua" nhan={san ? 'Đủ điều kiện mua' : 'Chưa đủ điều kiện'} mau={san ? 'badge-ok' : 'badge-bad'}>
          <div className={coGia ? 'ad-ok' : 'ad-thieu'}>{coGia ? '✓' : '✗'} {coGia ? 'Có giá mua hiệu lực' : 'Chưa thiết lập giá mua'}</div>
          <div className={duocDung(row) ? 'ad-ok' : 'ad-thieu'}>{duocDung(row) ? '✓' : '✗'} {duocDung(row) ? (row.needsRegistration ? 'Đăng ký thực hiện đã duyệt' : 'Không yêu cầu đăng ký') : 'Chưa được duyệt đăng ký thực hiện'}</div>
          <div className="ad-ok">✓ Trong thời hạn hợp đồng</div>
        </O>
      </div>
      {dk && hd.data && <DangKyForm contract={hd.data.contract} value={dk} daCo={[]} khoaDonVi onClose={() => { setDk(null); onChanged(); }} />}
      {xemDk && (a || hl) && <XemDangKy app={(a ?? hl)!} ten={a ? `${cn} — ${tenCn}` : `${row.inherited!.branchCode} — ${row.inherited!.branchName} (đơn vị cấp trên)`} trangThai={nhanDk} onClose={() => setXemDk(false)} />}
      {moCs && <ChinhSachDonVi row={row} cn={cn} coSua={coSua} onClose={() => setMoCs(false)} onChanged={onChanged} />}
    </div>
  );
}

const KY_MUA: Record<string, string> = { week: 'tuần', month: 'tháng', quarter: 'quý' };
/** Xem đăng ký thực hiện (chế độ xem: nhãn – giá trị). */
function XemDangKy({ app, ten, trangThai, onClose }: { app: App; ten: string; trangThai: string; onClose: () => void }) {
  return (
    <Modal title="Đăng ký thực hiện" onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        <XemCot dong={[
          ['Đơn vị', ten], ['Tình trạng', trangThai], ['Giá trị phân bổ', app.allocatedValue ? `${vnd(app.allocatedValue)} đ` : null],
          ['Hạn mức công nợ', app.creditLimit ? `${vnd(app.creditLimit)} đ` : 'Không giới hạn'], ['Thời hạn thanh toán', app.paymentTermDays ? `${app.paymentTermDays} ngày` : 'Theo hợp đồng'],
          ['Hạn mức mua hàng', app.purchaseLimit ? `${vnd(app.purchaseLimit)} đ / ${KY_MUA[app.purchasePeriod] ?? app.purchasePeriod}` : null], ['Hạn mức đơn đặt hàng', app.orderLimit ? `${vnd(app.orderLimit)} đ` : null],
          ['Thời gian áp dụng', `${dmy(app.validFrom) || '…'} → ${dmy(app.validTo) || 'không thời hạn'}`], ['Ghi chú', app.note || null], ['Lý do từ chối', app.rejectReason || null],
        ]} />
      </div>
    </Modal>
  );
}

/** Bước ④: MỘT bảng chính sách áp cho đơn vị, cột Nguồn (Chung · Cấp trên · Riêng · Đơn vị khác) — lọc, đếm; bấm dòng Riêng để mở / sửa. */
type Nguon = 'chung' | 'capTren' | 'cuaToi' | 'khac';
const NGUON: [Nguon, string, string][] = [['cuaToi', 'Riêng', 'badge-info'], ['capTren', 'Cấp trên', 'badge-ok'], ['chung', 'Chung', 'badge-gray'], ['khac', 'Đơn vị khác', 'badge-warn']];
function ChinhSachDonVi({ row, cn, coSua, onClose, onChanged }: { row: Row; cn: string; coSua: boolean; onClose: () => void; onChanged: () => void }) {
  const { data: mh, refresh } = useMuaHang();
  const [pol, setPol] = useState<Policy | null>(null);
  const [bao, setBao] = useState('');
  const [loc, setLoc] = useState<Nguon | ''>('');
  const dung = useMutation({
    mutationFn: (x: { id: string; mode: 'join' | 'copy' }) => api.post<{ code: string }>(`${P}/policies/branch-share`, { ...x, branchCode: cn }),
    onSuccess: (r, x) => { setBao(x.mode === 'join' ? `Đã áp dụng chính sách ${r.code} cho ${cn}.` : `Đã sao chép thành chính sách riêng ${r.code}.`); onChanged(); void refresh(); },
    onError: (e) => setBao(errorText(e)),
  });
  const themCs = (k: PolicyKind) => setPol({ ...newPolicy(k, { partnerCode: row.partnerCode, contractCode: row.code, branchCodes: [cn] }), ...(row.startDate ? { validFrom: row.startDate } : {}), ...(row.endDate ? { validTo: row.endDate } : {}) });
  const moCs = (c: Cs) => { const p = mh?.policies.find((x) => x.id === c.id); if (p) setPol(p); };
  const tatCa = NGUON.flatMap(([n]) => row.policies[n].map((c) => ({ c, n })));
  const ds = tatCa.filter((x) => !loc || x.n === loc);
  const nhan = (n: Nguon) => NGUON.find((x) => x[0] === n)!;
  return (
    <Modal wide title={`Chính sách — ${row.code} · ${cn}`} onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        {bao && <div className="alert alert-info" style={{ marginBottom: 8 }}>{bao}</div>}
        <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          {coSua && mh && <select className="select input" style={{ width: 260 }} value="" title="Chính sách chỉ áp cho đơn vị này (chiết khấu, khuyến mại, thưởng…)" onChange={(e) => e.target.value && themCs(e.target.value as PolicyKind)}>
            <option value="">+ Thêm chính sách riêng…</option>{CONTRACT_KINDS.filter((k) => k !== 'credit_limit' && k !== 'payment_term').map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}
          </select>}
          {NGUON.filter(([n]) => row.policies[n].length).length > 1 && <button type="button" className={`btn btn-xs ${loc === '' ? 'btn-primary' : ''}`} onClick={() => setLoc('')}>Tất cả ({tatCa.length})</button>}
          {NGUON.filter(([n]) => row.policies[n].length).length > 1 && NGUON.filter(([n]) => row.policies[n].length).map(([n, l]) => <button key={n} type="button" className={`btn btn-xs ${loc === n ? 'btn-primary' : ''}`} onClick={() => setLoc(n)}>{l} ({row.policies[n].length})</button>)}
        </div>
        <table className="mh-mini" style={{ width: '100%' }}>
          <thead><tr><th style={{ width: 110 }} title="Riêng: của đơn vị · Cấp trên: thừa hưởng đơn vị cấp trên · Chung: mọi đơn vị · Đơn vị khác: được phép áp dụng / sao chép">Nguồn</th><th style={{ width: 190 }}>Loại</th><th>Nội dung</th><th style={{ width: 170 }}>Hiệu lực</th><th style={{ width: 130 }}>Mã</th><th style={{ width: 230 }} /></tr></thead>
          <tbody>
            {ds.map(({ c, n }) => { const [, l, b] = nhan(n); const mo = n === 'cuaToi'; return (
              <tr key={`${n}-${c.id}`} style={mo ? { cursor: 'pointer' } : undefined} title={mo ? 'Nhấp đúp để mở / sửa' : undefined} onDoubleClick={() => mo && moCs(c)}>
                <td><span className={`badge ${b}`}>{l}</span>{c.branches && n !== 'cuaToi' && <div className="muted" style={{ fontSize: 11 }}>{c.branches.join(', ')}</div>}</td>
                <td>{POLICY_LABEL[c.kind as PolicyKind] ?? c.kind}</td><td>{ruleText(asPolicy(c))}</td>
                <td className="muted">{dmy(c.validFrom)} → {dmy(c.validTo) || '…'}</td><td className="mono" style={{ fontSize: 11 }}>{c.code}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {mo && <button type="button" className="btn btn-xs" disabled={!mh} onClick={() => moCs(c)}>{coSua ? 'Mở / sửa' : 'Xem'}</button>}
                  {n === 'khac' && coSua && <><button type="button" className="btn btn-xs btn-primary" disabled={dung.isPending} title={`Thêm ${cn} vào phạm vi chính sách này — dùng chung một bản`} onClick={() => dung.mutate({ id: c.id, mode: 'join' })}>Áp dụng chung</button>{' '}
                    <button type="button" className="btn btn-xs" disabled={dung.isPending} title={`Sao chép thành chính sách riêng của ${cn}`} onClick={() => dung.mutate({ id: c.id, mode: 'copy' })}>Sao chép</button></>}
                </td></tr>); })}
            {!ds.length && <tr><td colSpan={6} className="muted">{tatCa.length ? 'Không có.' : 'Chưa có chính sách — áp dụng theo hợp đồng.'}</td></tr>}
          </tbody>
        </table>
      </div>
      {pol && mh && <PolicyForm value={pol} all={mh.policies} kinds={CONTRACT_KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); onChanged(); void refresh(); }} />}
    </Modal>
  );
}
