/**
 * HẠN MỨC & CÔNG NỢ ĐẾN HẠN (MH05) — số liệu thật theo sổ.
 *   Tab Hạn mức: hạn mức theo NCC (nợ đã ghi trên 331 + hàng đang đặt / chờ duyệt) và hạn mức nhãn phân bổ chi nhánh (phần
 *   chưa trả của phiếu nhập đã duyệt), điều chuyển hạn mức giữa chi nhánh (ghi nhật ký trước / sau), chỉ tiêu cung ứng.
 *   Tab Đến hạn: mọi khoản phải trả NCC đang mở (kể cả từ nguồn khác), phiếu có lịch trả nhiều đợt tách từng đợt; tiền đã trả
 *   trừ vào đợt sớm trước; cảnh báo sắp đến hạn / đến hạn / quá hạn, tuổi nợ 6 nhóm.
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DataGrid } from '@/components/DataGrid';
import type { CreditStatus } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { P, purchaseApi, today, useNames, vnd } from '../du-lieu';
import { UsageBar, dmy } from '../chung';
import { NgayInput } from '@/components/NgayInput';
import { useScreenActions } from '@/lib/screenActions';
import { PhanBoTuan, type NhanHanMuc } from './PhanBoTuan'; // [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — phân bổ hạn mức nhãn theo tuần (đóng góp)
import { BangNho } from '@/components/khung';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thẻ Đến hạn theo bố cục chung như MH11 (ThanhDanhSach · ô Tình trạng tuổi nợ · ngăn Bộ lọc · bảng gọn) (đóng góp)
import { ThanhDanhSach, useBoLoc, useNutBang, type MucTrangThai } from '@/components/khung';
import { num, parseNum } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';

interface Credit {
  asOf: string;
  partners: (CreditStatus & { partnerCode: string; contractCode?: string })[];
  brands: (NhanHanMuc & { policy: string; allocated: number; unallocated: number })[];
  supply: { policy: string; name: string; brandCode?: string; period: string; branches: { branchCode: string; target: number; done: number; pct: number }[] }[];
}
interface Due { asOf: string; buckets: { label: string; amount: number; count: number }[]; rows: { partnerCode: string; partnerName: string; branchCode: string; docNo: string; contractCode?: string; seq?: number; docDate: string; dueDate: string; amount: number; paid: number; remaining: number; bucket: number; daysOverdue: number; daysToDue: number }[] }

export function HanMucPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'den-han' ? 'den-han' : 'han-muc';
  const [asOf, setAsOf] = useState(today());
  return (
    <>
      <PageHeader title="Hạn mức & công nợ đến hạn" code="MH05" helpKey="mua-hang-han-muc" subtitle="Hạn mức theo NCC / nhãn / chi nhánh, điều chuyển hạn mức, chỉ tiêu cung ứng; cảnh báo đến hạn, quá hạn, tuổi nợ — theo sổ" />
      <div className="card">
        <div className="tabs">
          <button className={`tab ${tab === 'han-muc' ? 'active' : ''}`} onClick={() => setParams({})}>Hạn mức công nợ</button>
          <button className={`tab ${tab === 'den-han' ? 'active' : ''}`} onClick={() => setParams({ tab: 'den-han' })}>Đến hạn / quá hạn / tuổi nợ</button>
          <span style={{ marginLeft: 'auto', alignSelf: 'center', fontSize: 12 }}>Tính đến ngày <NgayInput className="input" value={asOf} onChange={(e) => setAsOf(e.target.value || today())} /></span>
        </div>
        <div className="card-body">{tab === 'han-muc' ? <Limits asOf={asOf} /> : <DueTab asOf={asOf} />}</div>
      </div>
    </>
  );
}

function Limits({ asOf }: { asOf: string }) {
  const names = useNames();
  const q = useQuery({ queryKey: ['mua-hang', 'credit', asOf], queryFn: () => api.get<Credit>(`${P}/credit`, { asOf }) });
  const hd = useQuery({ queryKey: ['mua-hang', 'contracts'], queryFn: () => purchaseApi.contracts(), staleTime: 60_000 });
  const tenHd = (c: string) => hd.data?.find((x) => x.code === c)?.name ?? '';
  const [tim, setTim] = useState('');
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const c = q.data!;
  return (
    <>
      {/* [2026-11-21 Nguyễn Văn Thủy] hạn mức theo NCC chia theo hợp đồng / ngoài hợp đồng — khai ở hợp đồng (bước Điều khoản) hoặc thẻ Giao dịch ngoài hợp đồng của NCC (đóng góp) */}
      <h4 style={{ margin: '0 0 6px' }} title="Hạn mức công nợ là điều khoản hợp đồng: khai ở Hợp đồng mua hàng (bước Điều khoản hợp đồng) hoặc hồ sơ NCC, thẻ Giao dịch ngoài hợp đồng. Hạn mức của hợp đồng tính trên các phiếu thuộc hợp đồng; hạn mức chung / ngoài hợp đồng tính trên toàn bộ nợ của NCC">Theo nhà cung cấp · hợp đồng</h4>
      {!c.partners.length && <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>Chưa khai hạn mức NCC — khai ở Hợp đồng mua hàng (bước Điều khoản hợp đồng) hoặc hồ sơ NCC, thẻ Giao dịch ngoài hợp đồng.</div>}
      {c.partners.length > 2 && <input className="input" style={{ width: 300, marginBottom: 8 }} placeholder="Tìm NCC / hợp đồng…" value={tim} onChange={(e) => setTim(e.target.value)} />}
      {[...new Set(c.partners.filter((p) => { const k = tim.trim().toLowerCase(); return !k || `${p.partnerCode} ${names.partnerName(p.partnerCode)} ${p.contractCode ?? ''} ${tenHd(p.contractCode ?? '')}`.toLowerCase().includes(k); }).map((p) => p.partnerCode))].map((ncc) => (
        <div key={ncc} style={{ marginBottom: 8 }}>
          <div style={{ fontWeight: 600, fontSize: 13, margin: '4px 0' }}>{names.partnerName(ncc)} <span className="muted mono" style={{ fontWeight: 400, fontSize: 11 }}>{ncc}</span></div>
          <div className="mh-grid2">
            {c.partners.filter((p) => p.partnerCode === ncc).sort((a, b) => (a.contractCode ?? '').localeCompare(b.contractCode ?? '')).map((p) => (
              <div key={p.policy} className="mh-panel">
                <div className="muted" style={{ fontSize: 11 }} title={`Mã chính sách ${p.policy}`}>{p.contractCode ? 'Theo hợp đồng' : 'Ngoài hợp đồng · hạn mức chung của NCC'}</div>
                <UsageBar s={{ ...p, scope: p.contractCode ? `Hợp đồng ${p.contractCode}${tenHd(p.contractCode) ? ` — ${tenHd(p.contractCode)}` : ''}` : 'Ngoài hợp đồng' }} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {c.brands.map((b) => <BrandLimit key={b.policy} b={b} onChanged={() => void q.refetch()} />)}
      {c.supply.map((s) => (
        <div key={s.policy} className="mh-panel">
          <h4>Chỉ tiêu cung ứng — {s.name} ({s.period})</h4>
          {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={s.branches} rowKey={(r) => r.branchCode} columns={[
            { key: 'branchCode', header: 'Chi nhánh', value: (r) => names.branchName(r.branchCode) },
            { key: 'target', header: 'Chỉ tiêu', className: 'num', render: (r) => vnd(r.target) },
            { key: 'done', header: 'Đã nhập (trước thuế)', className: 'num', render: (r) => vnd(r.done) },
            { key: 'pct', header: 'Tỷ lệ', className: 'num', render: (r) => `${num(Number(r.pct))}%` },
            { key: 'bar', header: '', width: 240, noFilter: true, noSort: true, noExport: true, render: (r) => <div className="mh-bar"><span className="used" style={{ width: `${Math.min(100, r.pct)}%` }} /></div> },
          ]} />
        </div>
      ))}
    </>
  );
}

function BrandLimit({ b, onChanged }: { b: Credit['brands'][number]; onChanged: () => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const names = useNames();
  const tt = useScreenActions('mua-hang.han-muc');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState(b.branches[0]?.branchCode ?? '');
  const [amount, setAmount] = useState(50_000_000);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  // Chuyển từ chi nhánh chỉ được phần còn trống; phần đã bị nợ / phiếu chờ chiếm vẫn nằm ở chi nhánh đó (API kiểm tra lại)
  const src = b.branches.find((x) => x.branchCode === from);
  const max = from ? Math.max(0, src?.remaining ?? 0) : Math.max(0, b.unallocated);
  const transfer = async () => {
    setErr(''); setMsg('');
    try { await purchaseApi.transferLimit(b.id, { from, to, amount }); setMsg(`Đã chuyển ${vnd(amount)} sang ${names.branchName(to)} (ghi nhật ký)`); onChanged(); } catch (e) { setErr(errorText(e)); }
  };
  return (
    <div className="mh-panel" style={{ marginTop: 10 }}>
      <h4>Hạn mức toàn nhãn {b.brandCode}: {vnd(b.limit)} <span className="badge badge-info">đã phân bổ {vnd(b.allocated)} · chưa phân bổ {vnd(b.unallocated)}</span></h4>
      <div className="mh-grid2">{b.branches.map((s) => <UsageBar key={s.branchCode} s={{ ...s, scope: names.branchName(s.branchCode) }} />)}</div>
      <PhanBoTuan b={b} coQuyen={Boolean(tt.adjust)} onChanged={onChanged} />
      {tt.adjust && <div className="row" style={{ gap: 6, alignItems: 'flex-end', marginTop: 6, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 12 }}>Điều chuyển hạn mức:</b>
        <select className="select input" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Phần chưa phân bổ</option>{b.branches.map((x) => <option key={x.branchCode} value={x.branchCode}>{names.branchName(x.branchCode)}</option>)}</select>
        <span>→</span>
        <select className="select input" value={to} onChange={(e) => setTo(e.target.value)}>{b.branches.map((x) => <option key={x.branchCode} value={x.branchCode}>{names.branchName(x.branchCode)}</option>)}</select>
        <input className="input num" style={{ width: 130 }} value={num(amount)} onChange={(e) => setAmount(parseNum(e.target.value) ?? 0)} />
        <button className="btn btn-sm btn-primary" disabled={amount <= 0 || amount > max} title={amount <= 0 || amount > max ? t("bang:khoa.amount_range") : undefined} onClick={() => void transfer()}>Chuyển</button>
        <span className="muted" style={{ fontSize: 11 }}>Tối đa {vnd(max)}{from ? ' (phần còn trống = hạn mức − nợ đã ghi − đang chờ)' : ''}</span>
        <span className="muted" style={{ fontSize: 11 }}>{b.weekSource === 'mac-dinh' ? 'Sửa phân bổ mặc định' : 'Sửa phân bổ tuần này'}; ghi nhật ký trước / sau (MH10)</span>
      </div>}
      {err && <div className="alert alert-bad" style={{ marginTop: 6 }}>{err}</div>}
      {msg && <div className="alert alert-ok" style={{ marginTop: 6 }}>{msg}</div>}
    </div>
  );
}

// [2026-11-21 Nguyễn Văn Thủy] đến hạn / quá hạn: tìm nhanh, lọc hợp đồng / ngoài hợp đồng, bấm ô tuổi nợ để lọc; bảng chuẩn (lọc cột, sắp xếp, Excel) thay chuỗi dòng cảnh báo (đóng góp)
function DueTab({ asOf }: { asOf: string }) {
  const [partner, setPartner] = useState('');
  const [branch, setBranch] = useState('');
  const [hd, setHd] = useState('*');
  const [tim, setTim] = useState('');
  const [tuoi, setTuoi] = useState<number | null>(null);
  // [2026-12-15 11:03 AM Võ Hoàng] PHASE-047 — S047-40: §3g — ô Tình trạng (tuổi nợ) · ô Tìm từ `trai` vào ngăn Bộ lọc; dòng báo trước hạn xuống chú thích bảng (đóng góp)
  const bl = useBoLoc({ partner, hd, branch, tim, tuoi: tuoi === null ? '' : String(tuoi) }, (v) => { setPartner(v.partner); setHd(v.hd); setBranch(v.branch); setTim(v.tim); setTuoi(v.tuoi === '' ? null : Number(v.tuoi)); },
    { partner: '', hd: '*', branch: '', tim: '', tuoi: '' });
  const nb = useNutBang();
  const st = useQuery({ queryKey: ['mua-hang', 'settings'], queryFn: () => api.get<{ warnDays: number }>(`${P}/settings`) });
  const warnDays = st.data?.warnDays ?? 3;
  const q = useQuery({ queryKey: ['mua-hang', 'due', asOf], queryFn: () => api.get<Due>(`${P}/due`, { asOf }) });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const all = q.data!.rows;
  const k = tim.trim().toLowerCase();
  const base = all.filter((r) => (!partner || r.partnerCode === partner) && (!branch || r.branchCode === branch) && (hd === '*' || (r.contractCode ?? '') === hd)
    && (!k || `${r.partnerName} ${r.partnerCode} ${r.docNo} ${r.contractCode ?? ''} ${r.branchCode}`.toLowerCase().includes(k)));
  const rows = tuoi === null ? base : base.filter((r) => r.bucket === tuoi);
  const branchList = [...new Set(all.map((r) => r.branchCode))].sort();
  const hdList = [...new Set(all.map((r) => r.contractCode ?? '').filter(Boolean))].sort();
  const buckets = q.data!.buckets.map((b, i) => ({ ...b, amount: base.filter((r) => r.bucket === i).reduce((s, r) => s + r.remaining, 0), count: base.filter((r) => r.bucket === i).length }));
  const soon = base.filter((r) => r.daysToDue > 0 && r.daysToDue <= warnDays);
  const partners = [...new Map(all.map((r) => [r.partnerCode, r.partnerName])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const tatCa = { key: '', ten: 'Tất cả', so: base.length };
  const dsTuoi: MucTrangThai<string>[] = [tatCa, ...buckets.map((b, i) => ({ key: String(i), ten: `${b.label} · ${vnd(b.amount)}`, so: b.count, canhBao: i >= 1 && b.amount > 0 }))];
  return (
    <>
      {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: dải ô lọc + ô tuổi nợ → thanh nút chung; tuổi nợ là ô Tình trạng (số khoản · số tiền còn lại) (đóng góp) */}
      <ThanhDanhSach huongDan="mua-hang-han-muc" inDs={false} lamMoi={() => void q.refetch()} bang={nb}
        boLoc={bl.boLoc(<>
          <select className="select input" value={bl.nhap.tuoi} onChange={(e) => bl.dat('tuoi', e.target.value)}>{dsTuoi.map((m) => <option key={m.key} value={m.key}>{m.ten} ({m.so})</option>)}</select>
          <input className="input" placeholder="Tìm: NCC, số chứng từ, hợp đồng, chi nhánh" value={bl.nhap.tim} onChange={(e) => bl.dat('tim', e.target.value)} />
          <select className="select input" value={bl.nhap.partner} onChange={(e) => bl.dat('partner', e.target.value)}><option value="">Mọi nhà cung cấp</option>{partners.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          <select className="select input" value={bl.nhap.hd} onChange={(e) => bl.dat('hd', e.target.value)} title="Công nợ theo hợp đồng hay ngoài hợp đồng"><option value="*">Mọi hợp đồng</option><option value="">Giao dịch ngoài hợp đồng</option>{hdList.map((c) => <option key={c} value={c}>Hợp đồng {c}</option>)}</select>
          <select className="select input" value={bl.nhap.branch} onChange={(e) => bl.dat('branch', e.target.value)}><option value="">Mọi chi nhánh</option>{branchList.map((b) => <option key={b} value={b}>{b}</option>)}</select>
        </>)} />
      <DataGrid<Due['rows'][number]> gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="mh05-den-han" rows={rows} rowKey={(r, i) => `${r.docNo}-${r.seq ?? 0}-${i}`} maxHeight="60vh" exportName="cong-no-den-han"
        emptyText="Không có khoản phải trả đang mở khớp điều kiện"
        note={<span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>Báo trước hạn {warnDays} ngày{soon.length ? ` · ${soon.length} khoản sắp đến hạn` : ''}</span>}
        columns={[
          { key: 'partnerName', header: 'Nhà cung cấp', width: 220 },
          { key: 'contractCode', header: 'Hợp đồng', width: 130, value: (r) => r.contractCode || 'Không theo HĐ', render: (r) => r.contractCode ? <span className="mono">{r.contractCode}</span> : <span className="muted">không theo HĐ</span> },
          { key: 'branchCode', header: 'Chi nhánh', width: 100 },
          { key: 'docNo', header: 'Chứng từ', type: 'code', width: 120 },
          { key: 'seq', header: 'Đợt', width: 50, value: (r) => (r.seq ? String(r.seq) : '') },
          { key: 'docDate', header: 'Ngày chứng từ', width: 104, value: (r) => dmy(r.docDate) },
          { key: 'dueDate', header: 'Hạn', width: 100, value: (r) => (r.dueDate ? dmy(r.dueDate) : 'công nợ cố định') },
          { key: 'amount', header: 'Phải trả', type: 'money', width: 120 },
          { key: 'paid', header: 'Đã trả', type: 'money', width: 120 },
          { key: 'remaining', header: 'Còn lại', type: 'money', width: 120 },
          { key: 'bucket', header: 'Tình trạng', width: 150, value: (r) => q.data!.buckets[r.bucket]?.label ?? '', render: (r) => <span className={`badge ${r.bucket >= 2 ? 'badge-bad' : r.bucket === 1 ? 'badge-warn' : 'badge-gray'}`}>{q.data!.buckets[r.bucket]?.label}{r.bucket >= 2 ? ` · ${r.daysOverdue} ngày` : r.daysToDue > 0 && r.daysToDue <= warnDays ? ` · còn ${r.daysToDue} ngày` : ''}</span> },
        ]} />
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Số liệu lấy từ công nợ theo chứng từ của sổ kế toán (mọi phiếu ghi Có tài khoản 331, kể cả phiếu từ hệ thống khác). Hạn theo điều khoản từng phiếu / điều khoản thanh toán của hợp đồng hoặc của NCC (ngoài hợp đồng); phiếu có lịch trả nhiều đợt hiện từng đợt.</div>
    </>
  );
}
