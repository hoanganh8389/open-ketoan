/**
 * Tài sản (KT-19 … KT-21):
 *  - PostingDialog: hạch toán ghi tăng, ghi giảm / thanh lý một thẻ thành phiếu kế toán. Phần mềm gợi ý định khoản
 *    (ghi tăng: Nợ TK nguyên giá / chờ phân bổ; ghi giảm: Nợ hao mòn / Có nguyên giá, Nợ 8111 / Có nguyên giá phần còn lại),
 *    kế toán sửa, thêm dòng thu tiền thanh lý (Nợ 1111 / Có 7111, kèm thuế GTGT) và chi phí thanh lý (Nợ 8111 / Có 111) rồi ghi.
 *  - PlanDialog: lịch khấu hao / phân bổ cả vòng đời của một thẻ (đã ghi sổ, còn thiếu, kế hoạch).
 *  - AssetPlanPage (TS01): kế hoạch khấu hao / phân bổ các tháng tới của mọi thẻ.
 */
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import type { VoucherLine } from '@ketoan/contracts';
import { api, errorText } from '@/lib/api';
import { money, today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { AccountPicker, PartnerPicker } from '@/components/pickers';
import { ChonThue } from '@/lib/thueGtgt';
import { NgayInput } from '@/components/NgayInput';

type Line = { debitAccount: string; creditAccount: string; amount: string; description: string; partnerCode: string; taxCode: string; taxAmount: string; costItem?: string; department?: string; contract?: string };
interface Suggestion { asset: { code: string; name: string; kind: string; branchCode: string; currentCost: number; accumulated: number; remaining: number; lastPeriod: string | null }; lines: (Omit<Line, 'amount' | 'partnerCode' | 'taxCode' | 'taxAmount'> & { amount: number })[]; warnings: string[] }

const parseMoney = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/[^\d-]/g, '')));
const blank = (p: Partial<Line> = {}): Line => ({ debitAccount: '', creditAccount: '', amount: '', description: '', partnerCode: '', taxCode: '', taxAmount: '', ...p });

export function PostingDialog({ code, kind, onClose }: { code: string; kind: 'increase' | 'decrease'; onClose: () => void }) {
  const qc = useQueryClient();
  const [docDate, setDocDate] = useState(today());
  const [description, setDescription] = useState('');
  const [partnerCode, setPartnerCode] = useState('');
  const [markDisposed, setMarkDisposed] = useState(true);
  const [batThuong, setBatThuong] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [done, setDone] = useState<string | null>(null);
  const sug = useQuery({ queryKey: ['asset-posting-suggestion', code, kind, docDate], queryFn: () => api.get<Suggestion>(`/api/v1/assets/${encodeURIComponent(code)}/posting-suggestion`, { kind, date: docDate }) });
  useEffect(() => {
    if (!sug.data) return;
    setLines(sug.data.lines.map((l) => blank({ ...l, amount: money(l.amount) })));
    setBatThuong(false);
    setDescription((d) => d || `${kind === 'increase' ? 'Ghi tăng' : 'Ghi giảm'} ${sug.data.asset.name} (${sug.data.asset.code})`);
  }, [sug.data, kind]);
  const setLine = (i: number, p: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const salePrice = lines.filter((l) => l.creditAccount.startsWith('711')).reduce((s, l) => s + (parseMoney(l.amount) ?? 0), 0);
  const disposalCost = lines.filter((l) => l.debitAccount.startsWith('811') && !/còn lại/i.test(l.description)).reduce((s, l) => s + (parseMoney(l.amount) ?? 0), 0);
  const save = useMutation({
    mutationFn: () => api.post<{ docNo: string }>(`/api/v1/assets/${encodeURIComponent(code)}/postings`, {
      kind, docDate, description, partnerCode: partnerCode || undefined, markDisposed,
      salePrice: salePrice || undefined, disposalCost: disposalCost || undefined,
      lines: lines.map((l) => ({
        debitAccount: l.debitAccount, creditAccount: l.creditAccount, amount: parseMoney(l.amount) ?? 0, description: l.description,
        partnerCode: l.partnerCode || undefined, costItem: l.costItem || undefined, department: l.department || undefined, contract: l.contract || undefined,
        ...(l.taxCode ? { taxCode: l.taxCode, taxAmount: parseMoney(l.taxAmount) ?? 0 } : {}),
      }) as VoucherLine),
    }),
    onSuccess: (r) => {
      setDone(`Đã ghi sổ phiếu kế toán ${r.docNo}. Sửa / huỷ phiếu ở màn Phiếu kế toán.`);
      for (const k of [['assets'], ['asset-events'], ['documents'], ['asset-register'], ['asset-plan']]) void qc.invalidateQueries({ queryKey: k });
    },
  });
  const ok = lines.length > 0 && lines.every((l) => l.debitAccount && l.creditAccount && l.debitAccount !== l.creditAccount && (parseMoney(l.amount) ?? 0) > 0);
  const a = sug.data?.asset;
  return (
    <Modal wide title={`${kind === 'increase' ? 'Hạch toán ghi tăng' : 'Hạch toán ghi giảm / thanh lý'} — ${code}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button>{!done && <button className="btn btn-primary" disabled={!ok || save.isPending} onClick={() => save.mutate()}>Ghi sổ phiếu kế toán</button>}</>}>
      {done && <div className="alert alert-ok full">{done}</div>}
      {a && <div className="full muted">{a.name} · nguyên giá <b>{money(a.currentCost)}</b> · đã {a.kind === 'fixed_asset' ? 'khấu hao' : 'phân bổ'} <b>{money(a.accumulated)}</b> · còn lại <b>{money(a.remaining)}</b>{a.lastPeriod ? ` · tới tháng ${a.lastPeriod.slice(5)}/${a.lastPeriod.slice(0, 4)}` : ''}</div>}
      {sug.data?.warnings.map((w) => <div key={w} className="alert alert-warn full">{w}</div>)}
      <Field label={kind === 'increase' ? 'Ngày ghi tăng' : 'Ngày ghi giảm'}><NgayInput className="input" value={docDate} onChange={(e) => setDocDate(e.target.value)} /></Field>
      <Field label={kind === 'increase' ? 'Nhà cung cấp (đối tượng của phiếu)' : 'Đối tượng của phiếu'}><PartnerPicker activeOnly value={partnerCode} onChange={setPartnerCode} placeholder="Không bắt buộc" /></Field>
      <Field label="Diễn giải" full><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <div className="full">
        <table className="grid">
          <thead><tr><th>TK Nợ</th><th>TK Có</th><th className="num">Số tiền</th><th>Thuế (mã / tiền)</th><th>Đối tượng dòng</th><th>Diễn giải</th><th /></tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td style={{ minWidth: 120 }}><AccountPicker postingOnly value={l.debitAccount} onChange={(debitAccount) => setLine(i, { debitAccount })} /></td>
                <td style={{ minWidth: 120 }}><AccountPicker postingOnly value={l.creditAccount} onChange={(creditAccount) => setLine(i, { creditAccount })} placeholder="331, 112, 241…" /></td>
                <td><input className="input num" style={{ width: 130 }} inputMode="numeric" value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value })} onBlur={() => setLine(i, { amount: money(parseMoney(l.amount) ?? 0) })} /></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <ChonThue value={l.taxCode} trong ngay={docDate} style={{ width: 130 }} onChange={(c) => setLine(i, { taxCode: c })} />{' '}
                  {l.taxCode && <input className="input num" style={{ width: 100 }} value={l.taxAmount} onChange={(e) => setLine(i, { taxAmount: e.target.value })} />}
                </td>
                <td style={{ minWidth: 150 }}><PartnerPicker activeOnly value={l.partnerCode} onChange={(partnerCode) => setLine(i, { partnerCode })} placeholder="Như phiếu" /></td>
                <td><input className="input" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} /></td>
                <td><button className="btn btn-sm" title="Bỏ dòng" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 size={14} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
          <button className="btn btn-sm" onClick={() => setLines((ls) => [...ls, blank()])}><Plus size={14} /> Thêm dòng</button>
          {kind === 'decrease' && (
            <>
              <button className="btn btn-sm" onClick={() => setLines((ls) => [...ls, blank({ debitAccount: '1111', creditAccount: '7111', description: 'Thu tiền thanh lý, nhượng bán tài sản', taxCode: 'R10' })])}><Plus size={14} /> Giá bán thanh lý</button>
              <button className="btn btn-sm" onClick={() => setLines((ls) => [...ls, blank({ debitAccount: '8111', creditAccount: '1111', description: 'Chi phí thanh lý, nhượng bán tài sản' })])}><Plus size={14} /> Chi phí thanh lý</button>
            </>
          )}
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Dòng có loại thuế: "Số tiền" là tiền chưa thuế; phần thuế ghi theo Quy tắc hạch toán — mua tài sản cố định (Nợ 211/213/217/241) vào 1332, bán (Có 5…/7…) vào 33311.</div>
      </div>
      {/* [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — BR-08c.2 tài liệu kế toán: ghi giảm CCDC / chi phí trả trước — thông thường (hết dùng, đóng cửa hàng, chấm dứt
          thuê sớm) phần còn lại vào TK chi phí của thẻ; bất thường (mất, hỏng ngoài dự kiến) vào 8111. Thu tiền thanh lý mặc định Nợ 1111 (sửa 112x / 131x) (đóng góp) */}
      {kind === 'decrease' && a && a.kind !== 'fixed_asset' && (
        <Field label="Tính chất ghi giảm" hint="Phần chưa phân bổ ghi vào chi phí của kỳ ghi giảm">
          <select className="select input" value={batThuong ? 'bat-thuong' : 'thuong'} onChange={(e) => {
            const bt = e.target.value === 'bat-thuong'; setBatThuong(bt);
            setLines((ls) => ls.map((l, i) => (i === 0 && sug.data?.lines[0] ? { ...l, debitAccount: bt ? '8111' : sug.data.lines[0].debitAccount } : l)));
          }}>
            <option value="thuong">Thông thường — hết sử dụng, đóng cửa hàng, chấm dứt thuê (TK chi phí của thẻ)</option>
            <option value="bat-thuong">Bất thường — mất, hỏng ngoài dự kiến (Nợ 8111)</option>
          </select>
        </Field>
      )}
      {kind === 'decrease' && (
        <Field label="Thẻ tài sản">
          <label className="checkbox" style={{ height: 34 }}><input type="checkbox" checked={markDisposed} onChange={(e) => setMarkDisposed(e.target.checked)} /> Chuyển thẻ sang "Đã ghi giảm" từ ngày này (thôi trích)</label>
        </Field>
      )}
      <ErrorBox error={sug.error ? errorText(sug.error) : save.error ? errorText(save.error) : null} />
    </Modal>
  );
}

/* ----------------------------------------------------------------------------------------------- */

interface PlanMonth { period: string; amount: number; status: 'posted' | 'planned' | 'missing'; accumulated: number; remaining: number;
  scheduled?: number; posted?: number; scheduledAccumulated?: number; scheduledRemaining?: number }
interface PlanThe { name: string; kind: string; branchCode: string; depreciable: number; months: PlanMonth[]; contractCode: string | null; sourceDocNo: string | null; startDate: string; usefulLifeMonths: number; contractSeq?: number | null; partnerName?: string | null }
const STATUS: Record<PlanMonth['status'], string> = { posted: 'Đã ghi sổ', planned: 'Kế hoạch', missing: 'Chưa trích' };
const mm = (p: string) => `${p.slice(5)}/${p.slice(0, 4)}`;

// [2026-12-14 04:10 PM Nguyễn Văn Thủy] CPTT — M04 lịch phân bổ của một thẻ: mỗi hàng một tháng — Theo lịch / Đã ghi sổ / Luỹ kế, còn theo lịch / chứng từ ghi sổ;
//   tháng đã ghi vẫn hiện số theo lịch để đối chiếu; tháng trước chưa ghi = Thiếu, tháng này chưa ghi = Chưa ghi sổ, tháng sau = Kế hoạch (đóng góp)
// [2026-12-15 10:00 AM Nguyễn Văn Thủy] CPTT — M04 sát mẫu: trạng thái theo tháng đang xem (ky, truyền từ ACC23 / ACC31; không truyền = tháng hiện tại),
//   chú thích tháng đang xem sau khi chạy, ô chứng từ trống ghi "—" (đóng góp)
export function PlanDialog({ code, ky, onClose }: { code: string; /** Tháng đang xem YYYY-MM. */ ky?: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['asset-plan', code], queryFn: () => api.get<PlanThe>(`/api/v1/assets/${encodeURIComponent(code)}/plan`) });
  const nay = ky ?? today().slice(0, 7);
  const tt = (m: PlanMonth) => (m.status === 'posted' ? { t: 'Đã ghi sổ', c: '' } : m.period < nay ? { t: 'Thiếu — chưa ghi sổ', c: 'text-bad' } : m.period === nay ? { t: 'Chưa ghi sổ', c: '' } : { t: 'Kế hoạch', c: 'muted' });
  const d = q.data;
  const cuoi = d?.months.at(-1);
  const thangXem = d?.months.find((m) => m.period === nay);
  return (
    <Modal wide title={`Lịch khấu hao / phân bổ — ${code}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : d && (
          <>
            <div style={{ marginBottom: 6, fontSize: 16 }}><b>{code}</b> · {d.name}</div>
            <div className="muted" style={{ marginBottom: 8 }}>
              {d.contractCode ? <>HĐ <b>{[d.contractCode, d.partnerName].filter(Boolean).join(' · ')}</b> · </> : null}{d.contractSeq ? <>Kỳ {d.contractSeq} · </> : null}
              {d.startDate.split('-').reverse().join('/')}–{(() => { const x = new Date(`${d.startDate}T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() + d.usefulLifeMonths); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10).split('-').reverse().join('/'); })()}
              {d.sourceDocNo ? <> · nguồn {d.sourceDocNo}</> : null} · Giá trị phân bổ <b>{money(d.depreciable)} đ</b>
            </div>
            <div className="table-wrap" style={{ maxHeight: 440 }}>
              <table className="grid">
                <thead><tr><th>Tháng</th><th>Trạng thái</th><th className="num" title="Số theo công thức của tháng (tháng đã ghi vẫn hiện để đối chiếu)">Theo lịch</th><th className="num">Đã ghi sổ</th>
                  <th className="num" title="Cộng dồn số theo lịch">Luỹ kế theo lịch</th><th className="num">Còn theo lịch</th><th>Chứng từ ghi sổ</th></tr></thead>
                <tbody>
                  {d.months.map((m) => { const s = tt(m); return (
                    <tr key={m.period}>
                      <td>{mm(m.period)}</td><td><span className={s.c}>{s.t}</span></td>
                      <td className="num">{money(m.scheduled ?? m.amount)}</td><td className="num">{m.status === 'posted' ? money(m.posted ?? m.amount) : 0}</td>
                      <td className="num">{money(m.scheduledAccumulated ?? m.accumulated)}</td><td className="num">{money(m.scheduledRemaining ?? m.remaining)}</td>
                      <td className="mono">{m.status === 'posted' ? <a className="ct-link" href={`/he-thong/so-chung-tu?q=${encodeURIComponent(`KH ${mm(m.period)} ${d.branchCode}`)}&xem=danh-sach&trang-thai=all`} title="Mở chứng từ ở Sổ chứng từ (HT18)">KH {mm(m.period)} {d.branchCode}</a> : <span className="muted">—</span>}</td>
                    </tr>); })}
                </tbody>
              </table>
            </div>
            {thangXem && (
              <div style={{ marginTop: 8, padding: '6px 10px', border: '1px solid var(--line)', borderRadius: 6 }}>
                <b>Tháng {mm(nay)} {thangXem.status === 'posted' ? 'sau khi chạy' : 'chưa ghi sổ'}</b> ·{' '}
                {thangXem.status === 'posted'
                  ? <>Đã ghi sổ {money(thangXem.posted ?? thangXem.amount)}. Mở <a className="ct-link mono" href={`/he-thong/so-chung-tu?q=${encodeURIComponent(`KH ${mm(nay)} ${d!.branchCode}`)}&xem=danh-sach&trang-thai=all`}>KH {mm(nay)} {d!.branchCode}</a>. Số "Theo lịch" tiếp tục hiển thị {money(thangXem.scheduled ?? thangXem.amount)} để đối chiếu.</>
                  : <>Dự kiến ghi {money(thangXem.scheduled ?? thangXem.amount)} khi chạy tháng {mm(nay)} ở ACC31 (Tính khấu hao).</>}
              </div>
            )}
            {cuoi && <div className="muted" style={{ marginTop: 6 }}>Lịch thể hiện dự phóng luỹ kế theo trình tự tháng. Số còn lại theo sổ (đã ghi thực tế) xem ở danh sách thẻ, cột "Còn theo sổ".</div>}
          </>
        )}
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------------------------------------------- */

interface PlanRow { code: string; name: string; kind: string; branchCode: string; depreciable: number; accumulatedBefore: number; amounts: number[]; statuses: (PlanMonth['status'] | null)[]; total: number }
const KIND: Record<string, string> = { fixed_asset: 'TSCĐ', tool: 'CCDC', prepaid: 'Trả trước' };

export function AssetPlanPage() {
  const [from, setFrom] = useState(today().slice(0, 7));
  const [months, setMonths] = useState(12);
  const [kind, setKind] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['asset-plan', 'all', from, months, kind], queryFn: () => api.get<{ periods: string[]; rows: PlanRow[]; totals: number[] }>('/api/v1/assets/plan', { from, months, kind: kind || undefined }) });
  const columns = useMemo<Column<PlanRow>[]>(() => [
    { key: 'code', header: 'Mã', type: 'code', width: 90 },
    { key: 'name', header: 'Tên', width: 200 },
    { key: 'kind', header: 'Nhóm', value: (r) => KIND[r.kind] ?? r.kind, width: 80 },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 80 },
    { key: 'depreciable', header: 'Giá trị tính KH', type: 'money', sum: true },
    { key: 'accumulatedBefore', header: 'Luỹ kế đầu kỳ', type: 'money', sum: true },
    ...(q.data?.periods ?? []).map((p, i) => ({
      key: `m${i}`, header: mm(p), band: 'Số trích theo tháng', type: 'money' as const, sum: true, value: (r: PlanRow) => r.amounts[i] ?? 0,
      render: (r: PlanRow) => <span className={r.statuses[i] === 'missing' ? 'text-bad' : r.statuses[i] === 'posted' ? '' : 'muted'} title={r.statuses[i] ? STATUS[r.statuses[i]!] : ''}>{r.amounts[i] ? money(r.amounts[i]!) : ''}</span>,
    })),
    { key: 'total', header: 'Cộng', type: 'money', sum: true, bold: true },
  ], [q.data]);
  return (
    <>
      <PageHeader title="Kế hoạch khấu hao, phân bổ" code="TS01" subtitle="Số khấu hao / phân bổ từng tháng của mọi tài sản, công cụ, chi phí chờ phân bổ: tháng đã ghi sổ và kế hoạch các tháng tới" helpKey="tai-san" />
      <div className="card">
        <div className="filters">
          <div className="field"><label>Từ tháng</label><input type="month" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field"><label>Số tháng</label><select className="select input" value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[3, 6, 12, 24, 36].map((n) => <option key={n} value={n}>{n} tháng</option>)}</select></div>
          <div className="field"><label>Nhóm</label><select className="select input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Tất cả</option><option value="fixed_asset">Tài sản cố định</option><option value="tool">Công cụ dụng cụ</option><option value="prepaid">Chi phí chờ phân bổ</option></select></div>
        </div>
        <div style={{ padding: '0 16px 16px' }}>
          <div className="muted" style={{ marginBottom: 6 }}>Số đen: đã ghi sổ · số xám: kế hoạch (tính theo thẻ hiện tại) · số đỏ: tháng đã qua chưa trích. Bấm một dòng để xem lịch cả vòng đời.</div>
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : <DataGrid storageKey="ts01" rows={q.data?.rows ?? []} rowKey={(r) => r.code} columns={columns} onRowClick={(r) => setOpen(r.code)} exportName={`ke-hoach-khau-hao-${from}`} exportTitle={`Kế hoạch khấu hao, phân bổ ${months} tháng từ ${mm(from)}`} />}
        </div>
      </div>
      {open && <PlanDialog code={open} onClose={() => setOpen(null)} />}
    </>
  );
}
