/**
 * NSU05 Chi lương, nộp BH / thuế (PHASE-044 B5): chọn bảng lương đã ghi sổ → xem còn phải chi từng người, còn phải nộp từng khoản; lập phiếu
 * chi lương, nộp cơ quan, tạm ứng; huỷ phiếu (đảo bút toán); đối chiếu 334 theo nhân viên với sổ.
 */
// [2026-12-11 05:05 PM khanhtd] PHASE-044 — B5: màn chi lương, nộp cơ quan, tạm ứng, đối chiếu 334 (đóng góp)
// [2026-12-14 04:00 PM khanhtd] PHASE-044 — B10: nhãn bảng quyết toán nghỉ việc trong danh sách bảng đã ghi sổ (đóng góp)
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Kỳ vào Bộ lọc, + Tạm ứng vào nút Thêm,
//   Nạp thành Làm mới; chi tiết theo dòng tích (useChonDong) hoặc bấm đúp; bảng phiếu có thanh riêng, Huỷ phiếu vào "Đã chọn N" (đóng góp)
// [2026-12-21 09:21 AM khanhtd] PHASE-044 — dòng cần chú ý dùng lớp chung của khung: ct-loi (sai, lệch) / ct-cho (sắp hạn, chờ); lớp cũ không có kiểu nên không hiện màu (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { M, P, PAY_KIND, RUN_STATUS, money, type Due, type Order, type Payment, type RemitKind, type Run } from '../lib';
import { ChiLuongForm, type ChiMode } from './ChiLuongForm';
import { LenhChiForm } from './LenhChiForm';
import { ViecCanLam } from './ViecCanLam';
// [2026-12-16 02:01 PM khanhtd] PHASE-044 — G02: nút Lập lệnh chi thay Chi lương trực tiếp; hiện lệnh đang mở của bảng (đóng góp)

type Recon = Due & { ledger: Record<string, number> | null; account?: string; matched?: boolean };

export function ChiLuongPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const [branches, setBranches] = useState('');
  const [period, setPeriod] = useState('');
  const [mo, setMo] = useState<string | null>(null);
  const [mode, setMode] = useState<ChiMode | null>(null);
  const [lenh, setLenh] = useState(false);
  const [account, setAccount] = useState('');
  const [recon, setRecon] = useState<Recon | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runs = useQuery({
    queryKey: ['nhan-su', 'bang-luong', 'chi', branches, period],
    queryFn: () => api.get<{ items: Run[] }>(`${M}/bang-luong`, { branchCodes: branches || undefined, period: period || undefined, kind: 'all' }), // B8: cả đợt thưởng
  });
  const posted = (runs.data?.items ?? []).filter((r) => r.status === 'posted' || r.status === 'paid');
  const nb = useNutBang();
  const ch = useChonDong(posted, (r) => r.id);
  // Chi tiết theo đúng một dòng tích; không tích thì theo dòng bấm đúp.
  const runId = ch.so === 1 ? ch.daChon[0]!.id : ch.so === 0 ? mo : null;
  const boChon = () => { ch.boChon(); setMo(null); };
  const bl = useBoLoc({ period }, (v) => { setPeriod(v.period); boChon(); }, { period: '' });
  useEffect(() => { setRecon(null); }, [runId]);
  const due = useQuery({ queryKey: ['nhan-su', 'con-phai-chi', runId], enabled: !!runId, queryFn: () => api.get<Due>(`${M}/bang-luong/${runId}/con-phai-chi`) });
  const d = due.data;
  const orders = useQuery({ queryKey: ['nhan-su', 'lenh-chi', 'bang', runId], enabled: !!runId, queryFn: () => api.get<{ items: Order[] }>(`${M}/lenh-chi`, { runId: runId ?? undefined }) });
  const openOrder = (orders.data?.items ?? []).find((o) => o.status === 'draft' || o.status === 'submitted' || o.status === 'approved');
  const sel = posted.find((r) => r.id === runId);
  const nbPay = useNutBang();
  const chPay = useChonDong(d?.payments ?? [], (p) => p.id);
  const selPay = chPay.so === 1 ? chPay.daChon[0]! : null;

  async function huy() {
    if (!selPay) return;
    // [2026-12-17 02:07 PM khanhtd] PHASE-044 — G13 / NT-NS-004: phiếu của lệnh chi đã chuyển không huỷ lẻ — báo trước, máy chủ vẫn chặn NS_LC_USE_BOUNCE (đóng góp)
    if (selPay.orderNo) { setError(`Phiếu ${selPay.docNo} thuộc lệnh chi ${selPay.orderNo} đã chuyển — không huỷ lẻ. Ngân hàng trả lại tiền thì mở Duyệt lệnh chi (NSU16), bấm "Ngân hàng trả về" để huỷ cả lệnh.`); return; }
    const reason = window.prompt(`Huỷ ${PAY_KIND[selPay.kind]} ${selPay.docNo} (${money(selPay.amount)})? Nhập lý do — bút toán sẽ bị đảo.`);
    if (!reason?.trim()) return;
    setError(null);
    try {
      await api.post(`${M}/chi-luong/${selPay.id}/huy`, { reason: reason.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      setNotice(`Đã huỷ phiếu ${selPay.docNo}`); chPay.boChon();
    } catch (e) { setError(errorText(e)); }
  }
  async function doiChieu() {
    if (!runId) return;
    setError(null);
    if (!/^\d{1,10}$/.test(account)) { setError('Nhập số tài khoản phải trả người lao động để đối chiếu (vd 33411)'); return; }
    try { setRecon(await api.get<Recon>(`${M}/bang-luong/${runId}/doi-chieu`, { account })); } catch (e) { setError(errorText(e)); }
  }

  const runCols: GridColumn<Run>[] = [
    { key: 'period', header: 'Kỳ', type: 'code', width: 90 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 80 },
    { key: 'kind', header: 'Loại', width: 160, value: (r) => (r.kind === 'bonus' ? `Thưởng: ${r.title ?? ''}` : r.kind === 'termination' ? (r.title ?? 'Quyết toán nghỉ việc') : 'Bảng lương') },
    { key: 'docNo', header: <span title="Số chứng từ bảng lương trong sổ">Chứng từ</span>, width: 150, value: (r) => r.docNo ?? '' },
    { key: 'net', header: 'Thực lĩnh', type: 'money', width: 140, value: (r) => Number((r.totals as Record<string, number>).net ?? 0) },
    { key: 'status', header: 'Trạng thái', width: 130, value: (r) => RUN_STATUS[r.status] },
  ];
  const payCols: GridColumn<Payment>[] = [
    { key: 'docNo', header: 'Số phiếu', type: 'code', width: 150 },
    { key: 'kind', header: 'Loại', width: 130, value: (p) => PAY_KIND[p.kind] },
    { key: 'who', header: <span title="Nhân viên hoặc cơ quan nhận">Người nhận</span>, width: 140, value: (p) => p.employeeCode ?? p.partnerCode ?? '' },
    { key: 'payDate', header: 'Ngày', type: 'date', width: 100 },
    { key: 'amount', header: 'Số tiền', type: 'money', width: 130, value: (p) => p.amount },
    { key: 'reasonCode', header: 'Lý do', type: 'code', width: 120 },
    { key: 'status', header: 'Trạng thái', width: 110, value: (p) => (p.status === 'active' ? 'Hiệu lực' : `Đã huỷ${p.cancelledReason ? `: ${p.cancelledReason}` : ''}`) },
  ];
  return (
    <div>
      <PageHeader title="Chi lương, nộp BH / thuế" code="NSU05"
        subtitle="Chọn bảng lương đã ghi sổ: chi lương từng người (thực lĩnh − tạm ứng), nộp BHXH / BHYT / BHTN / KPCĐ / thuế TNCN, huỷ phiếu, đối chiếu 334 với sổ. Tạm ứng lương lập khi bảng kỳ đó còn nháp." />
      {/* [2026-12-17 12:25 PM khanhtd] PHASE-044 — G14 / NT-NS-002: việc sắp hạn / quá hạn (đóng góp) */}
      <ViecCanLam kinds={['luong', 'bh']} />
      <ErrorBox error={runs.error ? errorText(runs.error) : due.error ? errorText(due.error) : error} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void runs.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P.chiLap, chinh: { key: 'tam-ung', label: '+ Tạm ứng', onClick: () => setMode({ kind: 'advance', branchCode: sel?.branchCode ?? (branches.split(',')[0] || ''), period: period || sel?.period || '' }) }, luaChon: [] }}
          boLoc={bl.boLoc(
            <label>Kỳ <input className="input" type="month" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value)} title="Lọc theo kỳ lương" /></label>,
          )}
          chon={{ so: ch.so, boChon, thaoTac: null }} />
        <DataGrid<Run> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={posted} columns={[ch.cot, ...runCols]} rowKey={(r) => r.id} storageKey="nhan-su-chi-luong-bang" exportName="bang-luong-da-ghi-so"
          emptyText="Chưa có bảng lương đã ghi sổ." onRowDoubleClick={(r) => { ch.boChon(); setMo(r.id); }} />
      </div>
      {d && <div className="card card-body" style={{ marginTop: 12 }}>
        <h3 style={{ marginTop: 0 }}>Bảng {d.period} — {d.branchCode} · {RUN_STATUS[d.status]}</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
          <button type="button" className="btn btn-sm btn-primary" disabled={(!d.salary.some((s) => s.due > 0) || !!openOrder) || !!khoa(P.chiLap)}
            title={khoa(P.chiLap) ?? (openOrder ? `Bảng đang có lệnh chi ${openOrder.docNo} — xử lý ở Duyệt lệnh chi lương (NSU16)` : 'Lập lệnh chi lương (kế toán trưởng duyệt cấp 1, chủ đơn vị duyệt cấp 2)')}
            onClick={() => setLenh(true)}>Lập lệnh chi</button>
          {openOrder && <a className="btn btn-sm" href="/app/nhan-su/lenh-chi" title="Mở màn duyệt lệnh chi">Lệnh {openOrder.docNo}: {openOrder.stateLabel.toLowerCase()} — {money(openOrder.total)} đ</a>}
          {can(P.chiLap) && d.remit.map((r) => (
            <button key={r.kind} type="button" className="btn btn-sm" disabled={!(r.due > 0)} title={`${r.label}: còn phải nộp ${money(r.due)}`}
              onClick={() => setMode({ kind: 'remit', due: d, remit: r.kind as RemitKind })}>{r.label}</button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: 16 }}>
          {/* [2026-12-15 10:10 AM khanhtd] PHASE-044 — SC-UI-4 (R-VF-2): bảng còn phải chi / phải nộp dùng DataGrid của ui-kit thay bảng HTML thô (đóng góp) */}
          <DataGrid<Due['salary'][number]> rows={d.salary} rowKey={(s) => s.employeeId} storageKey="nhan-su-chi-luong-con-phai-chi" exportName="con-phai-chi-luong" gon
            rowClassName={(s) => (recon?.ledger && Math.round((recon.ledger[s.employeeCode] ?? 0) * 100) !== Math.round(s.due * 100) ? 'ct-loi' : '')}
            columns={[
              { key: 'employeeCode', header: 'Mã NV', type: 'code' },
              { key: 'net', header: 'Thực lĩnh', type: 'money', sum: true },
              // [2026-12-17 03:05 PM khanhtd] PHASE-044 — G12 / NT-NS-006: cột trợ cấp BHXH trả thay khi bảng có (đóng góp)
              ...(d.salary.some((s) => s.benefit) ? [{ key: 'benefit', header: 'BHXH trả thay', title: 'Trợ cấp ốm đau / thai sản BHXH trả thay lương, ghi sổ kèm bảng (NSU17)', type: 'money' as const, sum: true, value: (s: Due['salary'][number]) => s.benefit ?? 0 }] : []),
              { key: 'advance', header: 'Tạm ứng', type: 'money', sum: true, value: (s) => s.manualAdvance + s.recordedAdvance },
              { key: 'paid', header: 'Đã chi', type: 'money', sum: true },
              { key: 'due', header: 'Còn phải chi', type: 'money', sum: true, bold: true },
              ...(recon?.ledger ? [{ key: 'ledger', header: `Sổ ${recon.account}`, title: `Số dư Có tài khoản ${recon.account} theo nhân viên`, type: 'money' as const, sum: true, value: (s: Due['salary'][number]) => recon.ledger?.[s.employeeCode] ?? 0 }] : []),
            ]} />
          <DataGrid<Due['remit'][number]> rows={d.remit} rowKey={(r) => r.kind} storageKey="nhan-su-chi-luong-phai-nop" exportName="phai-nop-co-quan" gon
            columns={[
              { key: 'label', header: 'Khoản nộp' },
              { key: 'total', header: 'Phải nộp', type: 'money', sum: true },
              { key: 'paid', header: 'Đã nộp', type: 'money', sum: true },
              { key: 'due', header: 'Còn', type: 'money', sum: true, bold: true },
            ]} />
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '10px 0' }}>
          <label>Đối chiếu với sổ, tài khoản <input className="input" style={{ width: 110 }} value={account} onChange={(e) => setAccount(e.target.value.replace(/\D/g, ''))}
            placeholder="33411" title="Tài khoản phải trả người lao động của đơn vị" /></label>
          <button type="button" className="btn btn-sm" onClick={doiChieu} title="So số còn phải chi từng người với số dư sổ theo chiều nhân viên">Đối chiếu 334</button>
          {recon && <span className={recon.matched ? 'muted' : 'o-loi-chu'}>{recon.matched ? 'Khớp sổ' : 'Lệch sổ — xem dòng tô màu (tạm ứng nhập tay không đi qua module cũng làm lệch)'}</span>}
        </div>
        <ThanhDanhSach thayDauTrang={false} inDs={false} bang={nbPay}
          chon={{ so: chPay.so, boChon: chPay.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!selPay || selPay.status !== 'active') || !!khoa(P.chiHuy)} title={khoa(P.chiHuy) ?? "Huỷ phiếu đang chọn (đảo bút toán, giữ bản ghi)"} onClick={huy}>Huỷ phiếu</button>
          </> }} />
        <DataGrid<Payment> gon exportRef={nbPay.xuat} columnsRef={nbPay.cot} rows={d.payments} columns={[chPay.cot, ...payCols]} rowKey={(p) => p.id} storageKey="nhan-su-chi-luong-phieu" exportName="phieu-chi-luong"
          emptyText="Chưa có phiếu." />
      </div>}
      {lenh && runId && <LenhChiForm runId={runId} onClose={() => setLenh(false)} onDone={(m) => setNotice(m)} />}
      {mode && <ChiLuongForm mode={mode} onClose={() => setMode(null)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
