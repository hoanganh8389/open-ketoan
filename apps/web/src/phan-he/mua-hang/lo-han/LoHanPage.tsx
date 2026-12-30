/**
 * LÔ & HẠN DÙNG (MH08) — tồn theo mã / lô / hạn dùng / chi nhánh: lô lấy từ phiếu nhập đã duyệt (số lô, hạn dùng trên dòng),
 * số tồn thật lấy từ kho (mọi nguồn xuất: bán, chuyển, kiểm kê…) — phần đã xuất trừ vào lô hạn gần trước (FEFO). Truy được
 * phiếu nhập nguồn; cảnh báo hết hạn và mốc 30 / 15 / 7 ngày; cột "Xuất trước" tự đánh thứ tự lô nên xuất (hết hạn trước xuất trước).
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { LotStock } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { P, today, useNames, vnd } from '../du-lieu';
import { dmy } from '../chung';
import '../mua-hang.css';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 02:15 AM Võ Hoàng] PHASE-047 S047-32 — bố cục chung như MH11: thanh ThanhDanhSach (Chỉ lô cần xử lý · Tính đến | Bộ lọc chi nhánh / mã / NCC) (đóng góp)
import { ThanhDanhSach, useBoLoc } from '@/components/khung';
import { BangNho } from '@/components/khung';

type Lot = LotStock & { unit?: string; received: number; days: number; level: 'ok' | 'm30' | 'm15' | 'm7' | 'expired' };
const LEVEL: Record<string, [string, string]> = { expired: ['Đã hết hạn', 'badge-bad'], m7: ['≤ 7 ngày', 'badge-bad'], m15: ['≤ 15 ngày', 'badge-warn'], m30: ['≤ 30 ngày', 'badge-warn'], ok: ['Còn hạn', 'badge-ok'] };

export function LoHanPage() {
  const names = useNames();
  const [asOf, setAsOf] = useState(today());
  const q = useQuery({ queryKey: ['mua-hang', 'lots', asOf], queryFn: () => api.get<{ lots: Lot[] }>(`${P}/lots`, { asOf }) });
  const lots = q.data?.lots ?? [];
  const [branch, setBranch] = useState('');
  const [sku, setSku] = useState('');
  const [onlyWarn, setOnlyWarn] = useState(false);
  const [partner, setPartner] = useState('');
  // [2026-12-15 11:03 AM Võ Hoàng] PHASE-047 — S047-40: §3g — Chỉ lô cần xử lý · Tính đến từ `trai` vào ngăn Bộ lọc; thêm Làm mới (đóng góp)
  const bl = useBoLoc({ branch, sku, partner, onlyWarn, asOf }, (v) => { setBranch(v.branch); setSku(v.sku); setPartner(v.partner); setOnlyWarn(v.onlyWarn); setAsOf(v.asOf || today()); }, { branch: '', sku: '', partner: '', onlyWarn: false, asOf: today() });
  const partners = useMemo(() => [...new Set(lots.map((l) => l.partnerCode))], [lots]);
  const rows = lots.filter((l) => (!branch || l.branchCode === branch) && (!sku || l.sku === sku) && (!partner || l.partnerCode === partner) && (!onlyWarn || l.level !== 'ok'));
  const sum = (lv: string[]) => lots.filter((l) => lv.includes(l.level));
  const skus = useMemo(() => [...new Set(lots.map((l) => l.sku))], [lots]);
  const branches = useMemo(() => [...new Set(lots.map((l) => l.branchCode))], [lots]);
  // Thứ tự xuất (FEFO): cùng mã, cùng chi nhánh, còn tồn, CHƯA hết hạn → lô hạn dùng sớm hơn xuất trước. Lô đã hết hạn không xếp
  // (không xuất bán — trả NCC / huỷ). Không phải chọn / thử gì.
  const order = useMemo(() => {
    const m = new Map<string, { rank: number; of: number }>();
    const groups = new Map<string, Lot[]>();
    for (const l of lots.filter((x) => x.qty > 0 && x.level !== 'expired')) groups.set(`${l.sku}|${l.branchCode}`, [...(groups.get(`${l.sku}|${l.branchCode}`) ?? []), l]);
    for (const g of groups.values()) g.sort((a, b) => a.expDate.localeCompare(b.expDate)).forEach((l, i) => m.set(`${l.sku}|${l.branchCode}|${l.lotNo}|${l.expDate}`, { rank: i + 1, of: g.length }));
    return m;
  }, [lots]);
  const warn = lots.some((l) => l.level !== 'ok' && l.qty > 0);
  return (
    <>
      <PageHeader title="Lô và hạn sử dụng" code="MH08" helpKey="mua-hang-lo-han" subtitle="Tồn theo lô / hạn dùng / chi nhánh, nguồn nhập, cảnh báo cận date 30-15-7 ngày, xuất theo FEFO" />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : <>
        <div className="kpis">
          {([['Đã hết hạn', ['expired']], ['Còn ≤ 7 ngày', ['m7']], ['Còn ≤ 15 ngày', ['m15']], ['Còn ≤ 30 ngày', ['m30']]] as [string, string[]][]).map(([t, lv]) => { const r = sum(lv); return (
            <div key={t} className="card kpi"><div className="label">{t}</div><div className={`value ${r.length ? 'mh-bad' : ''}`}>{r.length} lô</div><div className="hint">{r.reduce((s, l) => s + l.qty, 0)} ĐVT · giá trị {vnd(r.reduce((s, l) => s + l.qty * l.unitCost, 0))}</div></div>); })}
        </div>
        <div className="card">
          <ThanhDanhSach huongDan="mua-hang-lo-han" inDs={false} lamMoi={() => void q.refetch()}
            boLoc={bl.boLoc(<><label className="row" style={{ gap: 4, fontSize: 13 }}><input type="checkbox" checked={bl.nhap.onlyWarn} onChange={(e) => bl.dat('onlyWarn', e.target.checked)} /> Chỉ lô cần xử lý</label><span style={{ fontSize: 12 }}>Tính đến <NgayInput className="input" value={bl.nhap.asOf} onChange={(e) => bl.dat('asOf', e.target.value || today())} /></span><select className="select input" value={bl.nhap.branch} onChange={(e) => bl.dat('branch', e.target.value)}><option value="">Mọi chi nhánh</option>{branches.map((b) => <option key={b} value={b}>{names.branchName(b)}</option>)}</select><select className="select input" value={bl.nhap.sku} onChange={(e) => bl.dat('sku', e.target.value)}><option value="">Mọi mã hàng</option>{skus.map((s) => <option key={s} value={s}>{s}</option>)}</select><select className="select input" value={bl.nhap.partner} onChange={(e) => bl.dat('partner', e.target.value)}><option value="">Mọi nhà cung cấp</option>{partners.map((c) => <option key={c} value={c}>{names.partnerName(c)}</option>)}</select></>)} />
          <div>
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={rows} rowKey={(l, i) => String(i)} emptyText={'Chưa có lô — nhập số lô, hạn dùng trên dòng phiếu nhập (bắt buộc với mặt hàng có chính sách "Theo dõi lô / hạn dùng")'} columns={[
            { key: 'sku', header: 'Mã hàng', className: 'mono' },
            { key: 'lotNo', header: 'Lô', className: 'mono', render: (l) => l.lotNo || <span className="muted" title="Dòng phiếu nhập chỉ ghi hạn dùng, chưa ghi số lô">(không số lô)</span> },
            { key: 'mfgDate', header: 'NSX', render: (l) => dmy(l.mfgDate) },
            { key: 'expDate', header: 'Hạn dùng', render: (l) => dmy(l.expDate) },
            { key: 'days', header: 'Còn (ngày)', className: 'num' },
            { key: 'branchCode', header: 'Chi nhánh', render: (l) => names.branchName(l.branchCode) },
            // [2026-12-23 05:10 PM Nguyễn Văn Thủy] LOI-HDSD-#14 — số lượng theo ĐVT nhỏ nhất (cùng sổ kho), hiện cột ĐVT (đóng góp)
            { key: 'unit', header: 'ĐVT', render: (l) => l.unit ?? '' },
            { key: 'received', header: 'Đã nhập', className: 'num' },
            { key: 'qty', header: 'Còn tồn', className: 'num', render: (l) => <><b>{l.qty}</b></> },
            { key: 'sku2', header: <span title="Cùng mã, cùng chi nhánh: lô hạn dùng sớm hơn xuất trước (FEFO)">Xuất trước</span>, title: 'Xuất trước', render: (l) => (() => { const o = order.get(`${l.sku}|${l.branchCode}|${l.lotNo}|${l.expDate}`); return l.qty > 0 && l.level === 'expired' ? <span className="badge badge-bad">hết hạn — không xuất bán</span> : !o ? <span className="muted">hết tồn</span> : o.of === 1 ? <span className="muted">lô duy nhất</span> : o.rank === 1 ? <span className="badge badge-info">xuất lô này trước</span> : <span className="muted">thứ {o.rank} / {o.of}</span>; })() },
            { key: 'qty2', header: 'Giá trị', className: 'num', render: (l) => vnd(l.qty * l.unitCost) },
            { key: 'docNo', header: 'Nguồn nhập', render: (l) => <span style={{ fontSize: 12 }}>{l.docNo} · {dmy(l.receivedAt)} · {names.partnerName(l.partnerCode)}</span> },
            { key: 'level', header: 'Tình trạng', render: (l) => <><span className={`badge ${LEVEL[l.level]![1]}`}>{LEVEL[l.level]![0]}</span></> },
          ]} />
          </div>
        </div>
        {warn && <div className="alert alert-warn" style={{ fontSize: 13 }}>Lô cận date / hết hạn: đẩy bán hoặc làm khuyến mại, trả nhà cung cấp (phiếu <b>Trả lại hàng mua</b> ghi đúng số lô), hoặc huỷ hàng có biên bản. Lọc nhanh: tích <b>Chỉ lô cần xử lý</b>.</div>}
      </>}
    </>
  );
}
