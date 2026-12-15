// [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12 tài liệu 30: HAI LUỒNG HO / CHI NHÁNH — màn đơn vị (MH37) (đóng góp)
// [2026-11-30 03:00 AM Nguyễn Văn Thủy] HD — GĐ14 tài liệu 31 §2.2: chọn đơn vị theo CÂY; chọn hợp đồng → SƠ ĐỒ 5 BƯỚC (Công ty thiết lập → Phạm vi →
// Đăng ký → Chính sách → Thực hiện), mỗi bước một trạng thái + một nút đúng việc tiếp theo theo quyền; đơn vị con thừa hưởng đăng ký cấp trên (đóng góp)
/**
 * Luồng Công ty: lập hợp đồng → duyệt (màn Hợp đồng mua hàng).
 * Luồng đơn vị (màn này): chọn đơn vị (người bị giới hạn chỉ chọn đơn vị của mình) → danh sách hợp đồng trong phạm vi → chọn dòng: sơ đồ thực hiện.
 * Không thấy đăng ký, hạn mức, công nợ của đơn vị khác; đăng ký cấp trên đã duyệt thì đơn vị con thừa hưởng.
 */
import { useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { POLICY_LABEL, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { Modal } from '@/components/ui';
import { XemCot } from '@/components/XemNhom';
import { FileText, ShoppingCart, Target, Users } from 'lucide-react';
import { GoiY } from '@/components/GoiY';
import { useHoiLyDo } from '@/components/HopLyDo';
import { useWorkBranch } from '@/lib/workBranch';
import { api, errorText } from '@/lib/api';
import { P, purchaseApi, today, useMuaHang, vnd } from '../du-lieu';
import { ruleText } from '../chinh-sach/quyTac';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { CONTRACT_KINDS } from '../chinh-sach/PolicyBlock';
import { DangKyForm, type DangKyFormValue } from './DangKyApDung';
import { BangNho } from '@/components/khung';

type Cs = { id: string; code: string; name: string; kind: string; rule: Record<string, unknown>; scope: Policy['scope']; validFrom?: string; validTo?: string; isActive: boolean; branches?: string[] };
interface App { id: string; status: string; allocatedValue: number | null; creditLimit: number | null; purchaseLimit: number | null; purchasePeriod: string; orderLimit: number | null; paymentTermDays: number | null; validFrom: string | null; validTo: string | null; policyCodes: string[]; note: string; rejectReason: string }
export interface Row {
  code: string; name: string; type: string; partnerCode: string; partnerName: string; startDate: string | null; endDate: string | null; needsRegistration: boolean;
  scopeVia: { code: string; name: string } | null; scopeAll: boolean; brandCount: number; skuCount: number; priceRows: number; priceSkus: number; policyCount: number;
  application: App | null; inherited: (App & { branchCode: string; branchName: string }) | null; received: number; debt: number;
  policies: { chung: Cs[]; capTren: Cs[]; cuaToi: Cs[]; khac: Cs[] };
}

const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const TT: Record<string, [string, string]> = { draft: ['Nháp', 'badge-gray'], pending: ['Chờ duyệt', 'badge-info'], approved: ['Đã duyệt', 'badge-ok'] };
export const ttDk = (r: Row): [string, string] => (r.application ? TT[r.application.status] ?? [r.application.status, ''] : r.inherited ? [`Theo ${r.inherited.branchName}`, 'badge-ok'] : r.needsRegistration ? ['Chưa đăng ký', 'badge-bad'] : ['Không yêu cầu', 'badge-info']);
/** Đơn vị được lập chứng từ theo hợp đồng: đăng ký riêng đã duyệt, thừa hưởng cấp trên, hoặc loại hợp đồng không cần đăng ký. */
const duocDung = (r: Row) => (r.application ? r.application.status === 'approved' : Boolean(r.inherited) || !r.needsRegistration);
const dkHieuLuc = (r: Row) => (r.application?.status === 'approved' ? r.application : r.inherited);
const asPolicy = (c: Cs) => c as unknown as Policy;

// [2026-11-30 07:30 AM Nguyễn Văn Thủy] gộp MH37 vào MH29 (hai màn cho cùng hợp đồng bị chê rối): chọn Đơn vị ngay trên danh sách hợp đồng mua hàng (đóng góp)
export function ChiNhanhHopDongPage() {
  const work = useWorkBranch();
  return <Navigate to={`/mua-hang/hop-dong${work ? `?donvi=${encodeURIComponent(work)}` : ''}`} replace />;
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

export function ChiTietApDung({ row, cn, tenCn, coSua, coDuyet, onOpen, onOrder, onChanged, onKhaiGia }: { row: Row; cn: string; tenCn: string; coSua: boolean; coDuyet: boolean; onOpen: () => void; /** GĐ16: mở thẻ Giá và chính sách của hợp đồng, khai cho đơn vị này. */ onKhaiGia?: () => void; onOrder: () => void; onChanged: () => void }) {
  const hd = useQuery({ queryKey: ['mua-hang', 'contract', row.code], queryFn: () => purchaseApi.contract(row.code) });
  const [dk, setDk] = useState<DangKyFormValue | null>(null);
  const [xemDk, setXemDk] = useState(false);
  const [moCs, setMoCs] = useState(false);
  const [xemCs, setXemCs] = useState<Cs | null>(null);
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
  // [2026-11-30 07:30 AM Nguyễn Văn Thủy] không menu ⋯: mọi việc làm được hiện thành nút có chữ (nút chính + nút phụ), tên nút nói đúng việc; gợi ý hiện sẵn theo tình trạng (đóng góp)
  type Nut = { ten: string; lam: () => void; chinh?: boolean; title?: string };
  const nuts: Nut[] = [
    ...(a?.status === 'pending' && coDuyet ? [{ ten: 'Phê duyệt đăng ký', lam: () => lam.mutate({ id: a.id, act: 'approve' }), chinh: true }, { ten: 'Từ chối', lam: () => void tuChoi() }] : []),
    ...(a?.status === 'draft' && coSua ? [{ ten: 'Gửi duyệt đăng ký', lam: () => lam.mutate({ id: a.id, act: 'submit' }), chinh: true }, { ten: 'Sửa đăng ký', lam: () => moDk() }] : []),
    ...(!a && !duocDung(row) && coSua && hd.data ? [{ ten: 'Đăng ký thực hiện', lam: () => moDk(), chinh: true }] : []),
    ...(duocDung(row) && coGia ? [{ ten: 'Lập đơn đặt hàng', lam: onOrder, chinh: true }] : []),
    ...(a && !(a.status === 'draft' && coSua) ? [{ ten: 'Xem đăng ký', lam: () => setXemDk(true) }] : []),
    ...(!a && row.inherited && coSua && hd.data ? [{ ten: 'Đăng ký riêng', lam: () => moDk(true), title: `Đơn vị đang áp dụng đăng ký của ${row.inherited.branchName}; đăng ký riêng khi cần hạn mức / thời hạn thanh toán khác` }] : []),
    ...(onKhaiGia && coSua ? [{ ten: 'Khai giá và chính sách của đơn vị', lam: onKhaiGia, chinh: !coGia, title: `Mở thẻ Giá và chính sách của hợp đồng, khai giá mua / chính sách riêng cho ${tenCn} (thấy cả giá các đơn vị khác đã khai)` }] : []),
    { ten: 'Xem chính sách', lam: () => setMoCs(true) },
    { ten: 'Mở hợp đồng', lam: onOpen },
  ];
  const goiY = a?.status === 'pending' ? (coDuyet ? <>Đơn vị đã gửi đăng ký. Kiểm tra rồi bấm <b>Phê duyệt đăng ký</b> (hoặc <b>Từ chối</b>, nhập lý do).</> : <>Đăng ký đang chờ Công ty phê duyệt. Duyệt xong mới lập được đơn đặt hàng.</>)
    : a?.status === 'draft' ? <>Đăng ký đang ở dạng nháp{a.rejectReason ? <> (bị từ chối: {a.rejectReason})</> : null}. Bấm <b>Sửa đăng ký</b> nếu cần đổi hạn mức, rồi <b>Gửi duyệt đăng ký</b>.</>
    : !duocDung(row) ? <>Đơn vị chưa đăng ký thực hiện hợp đồng này. Bấm <b>Đăng ký thực hiện</b>, nhập hạn mức (nếu có) rồi gửi duyệt; Công ty duyệt xong mới lập được đơn đặt hàng.</>
    : !coGia ? <>Đơn vị đã được áp dụng hợp đồng nhưng hợp đồng <b>chưa có giá mua</b> cho đơn vị. Bấm <b>Khai giá và chính sách của đơn vị</b> (hoặc chờ Công ty khai giá chung).</>
    : row.inherited && !a ? <>Đơn vị đang dùng đăng ký của <b>{row.inherited.branchName}</b> (đơn vị cấp trên). Có thể <b>Lập đơn đặt hàng</b> ngay.</>
    : <>Đơn vị đủ điều kiện mua theo hợp đồng. Bấm <b>Lập đơn đặt hàng</b>: giá, chiết khấu tự lấy theo hợp đồng.</>;
  return (
    <div className="card" style={{ marginTop: 10, padding: 12 }}>
      {lyDo.hop}
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 15 }}>Áp dụng tại {tenCn}</b><span className="muted">|</span><span>Hợp đồng <b>{row.code}</b> — {row.partnerName}</span>
        <span style={{ flex: 1 }} />
        {nuts.map((n) => <button key={n.ten} type="button" className={`btn btn-sm ${n.chinh ? 'btn-primary' : ''}`} title={n.title} disabled={lam.isPending} onClick={n.lam}>{n.ten}</button>)}
      </div>
      <GoiY style={{ marginBottom: 10 }}>{goiY}</GoiY>
      {bao && <div className="alert alert-info" style={{ marginBottom: 8 }}>{bao}</div>}
      <div className="ad-luoi">
        <O icon={<Target size={22} />} ten="Phạm vi áp dụng" nhan={row.scopeVia ? `Theo ${row.scopeVia.name}` : row.scopeAll ? 'Toàn hệ thống' : 'Thuộc phạm vi'} mau="badge-ok">
          {row.scopeAll ? 'Áp dụng chung cho mọi đơn vị.' : row.scopeVia ? `Hợp đồng áp dụng cho ${row.scopeVia.name} và đơn vị trực thuộc.` : `Áp dụng cho ${tenCn}.`}
        </O>
        <O icon={<Users size={22} />} ten="Đăng ký thực hiện" nhan={nhanDk} mau={mauDk} onClick={a ? () => setXemDk(true) : undefined}>{moTaDk}</O>
        {/* [2026-11-30 08:45 AM Nguyễn Văn Thủy] liệt kê ngay chính sách đang áp (tối đa 3, mỗi dòng bấm xem) + "Xem tất cả (n)" — không phải đoán nội dung (đóng góp) */}
        <O icon={<FileText size={22} />} ten="Chính sách áp dụng" nhan={soCs ? `${soCs} chính sách` : 'Theo hợp đồng'} mau={p.cuaToi.length ? 'badge-info' : soCs ? 'badge-ok' : 'badge-gray'}>
          {soCs ? <>
            {[...p.cuaToi, ...p.capTren, ...p.chung].slice(0, 3).map((c) => (
              <button key={c.id} type="button" className="ad-cs" title={`${ruleText(asPolicy(c))} — bấm để xem`} onClick={() => setXemCs(c)}><b>{POLICY_LABEL[c.kind as PolicyKind] ?? c.kind}</b>: {ruleText(asPolicy(c))}</button>))}
            {soCs > 3 || p.khac.length ? <button type="button" className="btn btn-xs" style={{ marginTop: 4 }} onClick={() => setMoCs(true)}>Xem tất cả ({soCs}){p.khac.length ? ` · đơn vị khác ${p.khac.length}` : ''}</button> : null}
          </> : 'Áp dụng giá và chính sách theo hợp đồng.'}
        </O>
        <O icon={<ShoppingCart size={22} />} ten="Điều kiện để lập đơn mua" nhan={san ? 'Đủ điều kiện mua' : 'Chưa đủ điều kiện'} mau={san ? 'badge-ok' : 'badge-bad'}>
          <div className={coGia ? 'ad-ok' : 'ad-thieu'}>{coGia ? '✓' : '✗'} {coGia ? 'Có giá mua hiệu lực' : 'Chưa thiết lập giá mua'}</div>
          <div className={duocDung(row) ? 'ad-ok' : 'ad-thieu'}>{duocDung(row) ? '✓' : '✗'} {duocDung(row) ? (row.needsRegistration ? 'Đăng ký thực hiện đã duyệt' : 'Không yêu cầu đăng ký') : 'Chưa được duyệt đăng ký thực hiện'}</div>
          <div className="ad-ok">✓ Trong thời hạn hợp đồng</div>
        </O>
      </div>
      {dk && hd.data && <DangKyForm contract={hd.data.contract} value={dk} daCo={[]} khoaDonVi onClose={() => { setDk(null); onChanged(); }} />}
      {xemDk && (a || hl) && <XemDangKy app={(a ?? hl)!} ten={a ? `${cn} — ${tenCn}` : `${row.inherited!.branchCode} — ${row.inherited!.branchName} (đơn vị cấp trên)`} trangThai={nhanDk} onClose={() => setXemDk(false)} />}
      {xemCs && <Modal title={`${POLICY_LABEL[xemCs.kind as PolicyKind] ?? xemCs.kind} — ${xemCs.code}`} onClose={() => setXemCs(null)} footer={<><button type="button" className="btn" onClick={() => { setXemCs(null); setMoCs(true); }}>Danh sách chính sách</button><button type="button" className="btn" onClick={() => setXemCs(null)}>Đóng</button></>}>
        <div style={{ gridColumn: '1 / -1', minWidth: 0 }}><XemCot dong={[['Loại chính sách', POLICY_LABEL[xemCs.kind as PolicyKind] ?? xemCs.kind], ['Tên', xemCs.name], ['Nội dung', ruleText(asPolicy(xemCs))],
          ['Áp dụng cho', xemCs.branches?.length ? `Đơn vị ${xemCs.branches.join(', ')}` : 'Theo phạm vi hợp đồng'], ['Hiệu lực', `${dmy(xemCs.validFrom) || '—'} → ${dmy(xemCs.validTo) || 'không thời hạn'}`], ['Mã chính sách', xemCs.code]]} /></div>
      </Modal>}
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
        {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={ds} rowKey={({ c, n }) => `${n}-${c.id}`} onRowDoubleClick={({ c, n }) => { if (n === 'cuaToi') moCs(c); }}
          emptyText={tatCa.length ? 'Không có.' : 'Chưa có chính sách — áp dụng theo hợp đồng.'} columns={[
          { key: 'nguon', header: <span title="Riêng: của đơn vị · Cấp trên: thừa hưởng đơn vị cấp trên · Chung: mọi đơn vị · Đơn vị khác: được phép áp dụng / sao chép">Nguồn</span>, title: 'Nguồn', width: 110, value: ({ n }) => nhan(n)[1], render: ({ c, n }) => { const [, l, b] = nhan(n); return <span title={n === 'cuaToi' ? 'Nhấp đúp để mở / sửa' : undefined}><span className={`badge ${b}`}>{l}</span>{c.branches && n !== 'cuaToi' && <div className="muted" style={{ fontSize: 11 }}>{c.branches.join(', ')}</div>}</span>; } },
          { key: 'kind', header: 'Loại', width: 190, value: ({ c }) => POLICY_LABEL[c.kind as PolicyKind] ?? c.kind },
          { key: 'rule', header: 'Nội dung', value: ({ c }) => ruleText(asPolicy(c)) },
          { key: 'validFrom', header: 'Hiệu lực', width: 170, className: 'muted', value: ({ c }) => `${dmy(c.validFrom)} → ${dmy(c.validTo) || '…'}` },
          { key: 'code', header: 'Mã', width: 130, className: 'mono', value: ({ c }) => c.code, render: ({ c }) => <span style={{ fontSize: 11 }}>{c.code}</span> },
          { key: 'nut', header: '', width: 230, noFilter: true, noSort: true, noExport: true, render: ({ c, n }) => { const mo = n === 'cuaToi'; return <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {mo && <button type="button" className="btn btn-xs" disabled={!mh} title={mh ? undefined : 'Đang tải dữ liệu chính sách — chờ giây lát'} onClick={() => moCs(c)}>{coSua ? 'Mở / sửa' : 'Xem'}</button>}
                  {n === 'khac' && coSua && <><button type="button" className="btn btn-xs btn-primary" disabled={dung.isPending} title={`Thêm ${cn} vào phạm vi chính sách này — dùng chung một bản`} onClick={() => dung.mutate({ id: c.id, mode: 'join' })}>Áp dụng chung</button>{' '}
                    <button type="button" className="btn btn-xs" disabled={dung.isPending} title={`Sao chép thành chính sách riêng của ${cn}`} onClick={() => dung.mutate({ id: c.id, mode: 'copy' })}>Sao chép</button></>}
                </div>; } },
        ]} />
      </div>
      {pol && mh && <PolicyForm value={pol} all={mh.policies} kinds={CONTRACT_KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); onChanged(); void refresh(); }} />}
    </Modal>
  );
}
