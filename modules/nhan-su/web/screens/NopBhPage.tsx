/**
 * NSU17 Nộp BH theo đơn vị BHXH, D02-LT (PHASE-044 G04 / G05; tài liệu nghiệp vụ lương bản 15/12/2026 mục 5.1).
 * Ba thẻ theo khuôn MH11:
 * - Phải nộp: mỗi đơn vị BHXH × kỳ một dòng — BHXH / BHYT / BHTN còn phải nộp của các bảng lương đã ghi sổ thuộc chi nhánh của đơn vị, hạn nộp
 *   (cuối tháng của kỳ) tô vàng khi còn ≤ 5 ngày, đỏ khi quá hạn chưa nộp đủ. Tích một dòng → Nộp BH (một phiếu gộp các quỹ).
 * - Phiếu nộp: phiếu nộp gộp đã lập, tích một dòng → Huỷ phiếu (huỷ mọi chứng từ chi nhánh trong sổ).
 * - D02-LT: tăng / giảm / điều chỉnh mức đóng của đơn vị × kỳ; xuất Excel ở nút Xuất của bảng (cột chung; tệp đúng mẫu QĐ 366 làm khi có mẫu).
 * - Trả thay lương (G12): trợ cấp ốm đau / thai sản / dưỡng sức BHXH duyệt theo kỳ trả; trả và ghi sổ cùng bảng lương tháng của kỳ đó.
 */
// [2026-12-16 03:28 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): màn nộp BH theo đơn vị BHXH, phiếu nộp, D02-LT (đóng góp)
// [2026-12-17 02:45 PM khanhtd] PHASE-044 — G11 / NT-NS-005: cột C12-TS ở Phải nộp, nút Đối chiếu C12 (đóng góp)
// [2026-12-17 03:07 PM khanhtd] PHASE-044 — G12 / NT-NS-006: thẻ Trả thay lương — thêm / sửa / huỷ trợ cấp BHXH trả thay (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, NhapExcel, PageHeader, TheDanhSach, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, type GridColumn, type ImportKind } from '@ketoan/ui-kit';
import { BENEFIT_KIND, C12_STATUS, D02_KIND, DEADLINE, M, P, money, type Benefit, type D02FormRow, type D02Row, type InsRemit, type InsUnit, type UnitDue } from '../lib';
import { nhapC12, nhapTraThay } from '../nhap-excel';
import { C12Form } from './C12Form';
import { NopBhForm } from './NopBhForm';
import { TraThayDoiChieu } from './TraThayDoiChieu';
import { TraThayForm } from './TraThayForm';
import { ViecCanLam } from './ViecCanLam';

type Tab = 'phai-nop' | 'phieu' | 'd02' | 'mau-d02' | 'tra-thay';
const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit' }).format(new Date());
const fund = (u: UnitDue, k: string) => u.funds.find((f) => f.kind === k)?.due ?? 0;

const dau = (b: boolean) => (b ? 'x' : '');
/** Cột mẫu D02-LT (QĐ 366/QĐ-BHXH): A, B, 1–19. */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — G04 / NT-NS-001: thẻ Mẫu D02-LT (đóng góp)
const MAU_D02: GridColumn<D02FormRow>[] = [
  { key: 'stt', header: '(A) STT', width: 60, value: (r) => String(r.stt) },
  { key: 'name', header: '(B) Họ và tên', width: 180 },
  { key: 'insNo', header: '(1) Mã số BHXH', type: 'code', width: 120 },
  { key: 'birthDate', header: '(2) Ngày sinh', type: 'date', width: 110, value: (r) => r.birthDate ?? '' },
  { key: 'jobTitle', header: '(3) Chức vụ, chức danh nghề, nơi làm việc', width: 200 },
  { key: 'wage', header: '(4) Tiền lương', type: 'money', width: 120, value: (r) => r.wage ?? '' },
  { key: 'c5', header: '(5) Hệ số chênh lệch bảo lưu', width: 110, value: () => '' },
  { key: 'c6', header: '(6) Phụ cấp chức vụ', width: 100, value: () => '' },
  { key: 'c7', header: '(7) Thâm niên VK (%)', width: 100, value: () => '' },
  { key: 'c8', header: '(8) Thâm niên nghề (%)', width: 100, value: () => '' },
  { key: 'allowance', header: '(9) Phụ cấp lương, thu nhập bổ sung', type: 'money', width: 140, value: (r) => r.allowance ?? '' },
  { key: 'indefinite', header: '(10) HĐ không xác định thời hạn', width: 120, value: (r) => dau(r.indefinite) },
  { key: 'fixedTerm', header: '(11) HĐ xác định thời hạn', width: 110, value: (r) => dau(r.fixedTerm) },
  { key: 'otherContract', header: '(12) HĐ, thoả thuận khác', width: 110, value: (r) => dau(r.otherContract) },
  { key: 'effectiveOn', header: '(13) Ngày HĐ có hiệu lực', type: 'date', width: 120, value: (r) => r.effectiveOn ?? '' },
  { key: 'fromMonth', header: '(14) Từ tháng, năm', width: 100 },
  { key: 'toMonth', header: '(15) Đến tháng, năm', width: 100 },
  { key: 'c16', header: '(16) Nơi đăng ký KCB ban đầu', width: 130, value: () => '' },
  { key: 'c17', header: '(17) Hình thức nhận kết quả', width: 120, value: () => '' },
  { key: 'kind', header: '(18) Loại tăng, giảm, điều chỉnh', width: 160, value: (r) => D02_KIND[r.kind] },
  { key: 'note', header: '(19) Ghi chú', width: 280 },
];

export function NopBhPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('phai-nop');
  const [period, setPeriod] = useState(thisMonth());
  const [unitId, setUnitId] = useState('');
  const [paying, setPaying] = useState<UnitDue | null>(null);
  const [c12, setC12] = useState<UnitDue | null>(null);
  const [nhap, setNhap] = useState<ImportKind | null>(null);
  const [benefit, setBenefit] = useState<Benefit | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const nb = useNutBang();

  const units = useQuery({ queryKey: ['nhan-su', 'don-vi-bhxh'], queryFn: () => api.get<{ items: InsUnit[] }>(`${M}/don-vi-bhxh`) });
  const due = useQuery({ queryKey: ['nhan-su', 'nop-bh', 'phai-nop', period], enabled: tab === 'phai-nop',
    queryFn: () => api.get<{ items: UnitDue[]; unassigned: { branchCode: string; due: number }[]; deadline: string }>(`${M}/nop-bh/phai-nop`, { period }) });
  const remits = useQuery({ queryKey: ['nhan-su', 'nop-bh', 'list', period], enabled: tab === 'phieu',
    queryFn: () => api.get<{ items: InsRemit[] }>(`${M}/nop-bh`, { period, all: true }) });
  const laD02 = tab === 'd02' || tab === 'mau-d02';
  const d02Unit = unitId || units.data?.items[0]?.id || '';
  const d02 = useQuery({ queryKey: ['nhan-su', 'nop-bh', 'd02', d02Unit, period], enabled: laD02 && !!d02Unit && can(P.blXem),
    queryFn: () => api.get<{ items: D02Row[]; form: D02FormRow[]; summary: { tang: number; giam: number; dieuChinh: number } }>(`${M}/nop-bh/d02`, { unitId: d02Unit, period }) });
  const benefits = useQuery({ queryKey: ['nhan-su', 'nop-bh', 'tra-thay', period], enabled: tab === 'tra-thay',
    queryFn: () => api.get<{ items: Benefit[]; total: number }>(`${M}/tra-thay`, { period, all: true }) });
  const remit = useQuery({ queryKey: ['nhan-su', 'nop-bh', 'xem', open], enabled: !!open, queryFn: () => api.get<InsRemit>(`${M}/nop-bh/${open}`) });

  const dueRows = due.data?.items ?? [];
  const remitRows = remits.data?.items ?? [];
  const chDue = useChonDong(dueRows, (r) => r.unit.id);
  const chRemit = useChonDong(remitRows, (r) => r.id);
  const benefitRows = benefits.data?.items ?? [];
  const chBen = useChonDong(benefitRows, (r) => r.id);
  const bl = useBoLoc({ period, unitId }, (v) => { setPeriod(v.period || thisMonth()); setUnitId(v.unitId); chDue.boChon(); chRemit.boChon(); chBen.boChon(); setOpen(null); },
    { period: thisMonth(), unitId: '' });
  const pick = chDue.so === 1 ? chDue.daChon[0]! : null;
  const pickRemit = chRemit.so === 1 ? chRemit.daChon[0]! : null;
  const pickBen = chBen.so === 1 ? chBen.daChon[0]! : null;

  async function huy(r: InsRemit) {
    const reason = window.prompt(`Lý do huỷ phiếu nộp BH ${r.docNo} (${money(r.amount)} đ) — huỷ mọi chứng từ chi nhánh của phiếu trong sổ`)?.trim();
    if (!reason) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const x = await api.post<InsRemit>(`${M}/nop-bh/${r.id}/huy`, { reason });
      setNotice(`Đã huỷ phiếu ${x.docNo}`);
      chRemit.boChon(); setOpen(x.id);
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  async function huyTraThay(b: Benefit) {
    const reason = window.prompt(`Lý do huỷ trợ cấp ${BENEFIT_KIND[b.kind].toLowerCase()} của ${b.employeeCode} (${money(b.amount)} đ)`)?.trim();
    if (!reason) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await api.post<Benefit>(`${M}/tra-thay/${b.id}/huy`, { reason, rowVersion: b.rowVersion });
      setNotice(`Đã huỷ trợ cấp của ${b.employeeCode}`);
      chBen.boChon();
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const loadErr = [units, due, remits, d02, remit, benefits].map((q) => q.error).find(Boolean);
  return (
    <div>
      <PageHeader title="Nộp BH theo đơn vị BHXH" code="NSU17"
        subtitle="BHXH, BHYT, BHTN nộp theo mã đơn vị BHXH của tỉnh × tháng: một phiếu gộp các quỹ cho cả đơn vị. Hạn nộp = cuối tháng của kỳ lương. Đơn vị BHXH khai ở Cài đặt nhân sự – lương (NSU09)." />
      {/* [2026-12-17 12:25 PM khanhtd] PHASE-044 — G14 / NT-NS-002: việc sắp hạn / quá hạn (đóng góp) */}
      <ViecCanLam kinds={['bh']} />
      <ErrorBox error={error ?? (loadErr ? errorText(loadErr) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <TheDanhSach<Tab> chon={tab} onChon={(t) => { setTab(t); setOpen(null); }} ds={[
          ['phai-nop', <span title="Số còn phải nộp, hạn nộp theo đơn vị">Phải nộp</span>],
          ['phieu', <span title="Phiếu nộp BH gộp đã lập">Phiếu nộp</span>],
          ['d02', <span title="Tăng / giảm / điều chỉnh mức đóng">D02-LT</span>],
          ['mau-d02', <span title="Các dòng D02-LT theo đúng cột mẫu QĐ 366/QĐ-BHXH, xuất Excel để in hoặc nộp">Mẫu D02-LT</span>],
          ['tra-thay', <span title="Trợ cấp ốm đau, thai sản BHXH duyệt, trả cùng bảng lương tháng của kỳ trả">Trả thay lương</span>],
        ]} />
        <ThanhDanhSach lamMoi={() => void qc.invalidateQueries({ queryKey: ['nhan-su', 'nop-bh'] })} bang={nb}
          // [2026-12-22 09:45 AM khanhtd] PHASE-044 — G11 / G12: nút Nhập Excel số C12-TS (thẻ Phải nộp), trợ cấp C70a-HD (thẻ Trả thay lương) (đóng góp)
          // [2026-12-29 10:26 PM Nguyễn Văn Thủy] Đ2 — Nhập Excel luôn hiện, khung khoá theo quyền màn (đóng góp)
          nhapExcel={tab === 'phai-nop' ? () => { setNotice(null); setNhap(nhapC12(api, units.data?.items ?? [], period, '/app/nhan-su/nop-bh')); }
              : tab === 'tra-thay' ? () => { setNotice(null); setNhap(nhapTraThay(api, period, '/app/nhan-su/nop-bh')); } : undefined}
          them={tab === 'tra-thay' ? { quyen: P.chiLap, chinh: { key: 'tra-thay', label: 'Thêm trợ cấp', onClick: () => { setNotice(null); setBenefit('new'); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<>
            <label>Kỳ <input className="input" type="month" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value)} title="Kỳ lương" /></label>
            {laD02 && <label>Đơn vị BHXH <select className="input" value={bl.nhap.unitId} onChange={(e) => bl.dat('unitId', e.target.value)} title="Đơn vị lập D02-LT">
              <option value="">{units.data?.items[0] ? `${units.data.items[0].code} (đầu danh sách)` : '— chưa khai —'}</option>
              {(units.data?.items ?? []).map((u) => <option key={u.id} value={u.id}>{u.code} · {u.name}</option>)}
            </select></label>}
          </>)}
          chon={tab === 'phai-nop'
            ? { so: chDue.so, boChon: chDue.boChon, thaoTac: pick ? <>
              <button type="button" className="btn btn-sm" onClick={() => setC12(pick)} title="Nhập số trên thông báo C12-TS của cơ quan BHXH, so với số trích trên bảng lương">Đối chiếu C12</button>
              {pick.due > 0 && <button type="button" className="btn btn-sm btn-primary" disabled={!!khoa(P.chiLap)} onClick={() => setPaying(pick)} title={khoa(P.chiLap) ?? "Lập một phiếu nộp gộp BHXH + BHYT + BHTN cho đơn vị"}>Nộp BH</button>}
            </> : null }
            : tab === 'phieu'
              ? { so: chRemit.so, boChon: chRemit.boChon, thaoTac: pickRemit && pickRemit.status === 'active' && can(P.chiHuy)
                ? <button type="button" className="btn btn-sm" style={{ color: '#B3261E' }} disabled={busy} onClick={() => void huy(pickRemit)} title="Huỷ cả phiếu (đảo mọi chứng từ chi nhánh)">Huỷ phiếu</button> : null }
              : tab === 'tra-thay'
                ? { so: chBen.so, boChon: chBen.boChon, thaoTac: pickBen && pickBen.status === 'active' && can(P.chiLap) ? <>
                  <button type="button" className="btn btn-sm" disabled={pickBen.posted} onClick={() => setBenefit(pickBen)}
                    title={pickBen.posted ? 'Bảng lương của kỳ trả đã ghi sổ — bỏ ghi sổ bảng lương (NSU04) rồi mới sửa' : 'Sửa dòng trợ cấp'}>Sửa</button>
                  <button type="button" className="btn btn-sm" style={{ color: '#B3261E' }} disabled={busy || pickBen.posted} onClick={() => void huyTraThay(pickBen)}
                    title={pickBen.posted ? 'Bảng lương của kỳ trả đã ghi sổ — bỏ ghi sổ bảng lương (NSU04) rồi mới huỷ' : 'Huỷ dòng trợ cấp (ghi lý do)'}>Huỷ</button>
                </> : null }
                : undefined} />
        {tab === 'phai-nop' && <DataGrid<UnitDue> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={dueRows} rowKey={(r) => r.unit.id} storageKey="nhan-su-nop-bh-phai-nop"
          exportName={`bh-phai-nop-${period}`} emptyText="Chưa khai đơn vị BHXH — khai ở NSU09."
          columns={[
            chDue.cot,
            { key: 'unit', header: 'Mã đơn vị', type: 'code', width: 130, value: (r) => r.unit.code },
            { key: 'name', header: 'Tên', width: 170, value: (r) => r.unit.name },
            { key: 'branches', header: 'Chi nhánh', width: 140, value: (r) => r.branches.map((b) => b.branchCode).join(', ') },
            { key: 'bhxh', header: 'BHXH', type: 'money', sum: true, width: 120, value: (r) => fund(r, 'bhxh') },
            { key: 'bhyt', header: 'BHYT', type: 'money', sum: true, width: 110, value: (r) => fund(r, 'bhyt') },
            { key: 'bhtn', header: 'BHTN', type: 'money', sum: true, width: 110, value: (r) => fund(r, 'bhtn') },
            { key: 'paid', header: 'Đã nộp', type: 'money', sum: true, width: 120 },
            { key: 'due', header: 'Còn phải nộp', type: 'money', sum: true, bold: true, width: 130 },
            { key: 'deadline', header: 'Hạn nộp', width: 170, value: (r) => `${r.deadline} · ${DEADLINE[r.state].label}`,
              render: (r) => <span className="badge" style={DEADLINE[r.state].style} title={r.state === 'da-nop' ? '' : r.daysLeft < 0 ? `Quá hạn ${-r.daysLeft} ngày` : `Còn ${r.daysLeft} ngày`}>{r.deadline} · {DEADLINE[r.state].label}</span> },
            { key: 'notPosted', header: 'Chưa ghi sổ lương', width: 150, value: (r) => r.notPosted.join(', ') },
            { key: 'c12', header: 'C12-TS', width: 170, value: (r) => C12_STATUS[r.c12?.status ?? 'none'].label,
              render: (r) => <span className="badge" style={C12_STATUS[r.c12?.status ?? 'none'].style}>{C12_STATUS[r.c12?.status ?? 'none'].label}</span> },
          ]} />}
        {tab === 'phieu' && <DataGrid<InsRemit> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={remitRows} rowKey={(r) => r.id} storageKey="nhan-su-nop-bh-phieu"
          exportName={`phieu-nop-bh-${period}`} emptyText="Chưa có phiếu nộp BH kỳ này." onRowDoubleClick={(r) => { chRemit.boChon(); setOpen(r.id); }}
          columns={[
            chRemit.cot,
            { key: 'docNo', header: 'Số phiếu', type: 'code', width: 200 },
            { key: 'unitCode', header: 'Đơn vị', type: 'code', width: 130 },
            { key: 'partnerCode', header: 'Cơ quan nhận', type: 'code', width: 130 },
            { key: 'payDate', header: 'Ngày nộp', type: 'date', width: 100 },
            { key: 'amount', header: 'Số nộp', type: 'money', sum: true, bold: true, width: 140 },
            { key: 'status', header: 'Trạng thái', width: 110, value: (r) => (r.status === 'active' ? 'Hiệu lực' : 'Đã huỷ') },
            { key: 'createdBy', header: 'Người lập', width: 130 },
          ]} />}
        {tab === 'd02' && (!can(P.blXem)
          ? <div className="card-body muted">D02-LT có mức lương từng người — cần quyền xem bảng lương.</div>
          : <DataGrid<D02Row> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={d02.data?.items ?? []} rowKey={(r) => `${r.employeeId}-${r.kind}-${r.from}`}
              storageKey="nhan-su-nop-bh-d02" exportName={`D02-LT-${period}`} emptyText="Không có biến động trong kỳ."
              columns={[
                { key: 'kind', header: 'Loại', width: 150, value: (r) => D02_KIND[r.kind] },
                { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
                { key: 'employeeName', header: 'Họ tên', width: 180 },
                { key: 'socialInsuranceNo', header: 'Số sổ BHXH', type: 'code', width: 120, value: (r) => r.socialInsuranceNo ?? '' },
                { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
                { key: 'contractNo', header: 'Số HĐ', type: 'code', width: 110 },
                { key: 'from', header: 'Từ ngày', type: 'date', width: 100 },
                { key: 'oldWage', header: 'Mức đóng cũ', type: 'money', width: 130, value: (r) => r.oldWage ?? '' },
                { key: 'newWage', header: 'Mức đóng mới', type: 'money', width: 130, value: (r) => r.newWage ?? '' },
                { key: 'reason', header: 'Lý do', width: 280 },
              ]} />)}
        {tab === 'mau-d02' && (!can(P.blXem)
          ? <div className="card-body muted">D02-LT có mức lương từng người — cần quyền xem bảng lương.</div>
          : <DataGrid<D02FormRow> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={d02.data?.form ?? []} rowKey={(r) => String(r.stt)} storageKey="nhan-su-nop-bh-mau-d02"
              exportName={`Mau-D02-LT-${period}`} exportTitle={`Mẫu D02-LT — Tổng hợp danh sách lao động tham gia BHXH, BHYT, BHTN — kỳ ${period.slice(5, 7)}/${period.slice(0, 4)}`}
              emptyText="Không có biến động trong kỳ." columns={MAU_D02} />)}
        {tab === 'tra-thay' && <DataGrid<Benefit> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={benefitRows} rowKey={(r) => r.id} storageKey="nhan-su-nop-bh-tra-thay"
          exportName={`tro-cap-bhxh-${period}`} emptyText="Chưa có trợ cấp BHXH trả thay kỳ này."
          rowClassName={(r) => (r.status === 'cancelled' ? 'muted' : '')}
          columns={[
            chBen.cot,
            { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 90 },
            { key: 'employeeName', header: 'Họ tên', width: 170 },
            { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
            { key: 'kind', header: 'Loại', width: 150, value: (r) => BENEFIT_KIND[r.kind] },
            { key: 'decisionNo', header: 'Số quyết định', type: 'code', width: 140 },
            { key: 'decisionDate', header: 'Ngày QĐ', type: 'date', width: 100 },
            { key: 'days', header: 'Số ngày', type: 'number', width: 80, value: (r) => r.days ?? '' },
            { key: 'amount', header: 'Số tiền', type: 'money', sum: true, bold: true, width: 140, value: (r) => (r.status === 'active' ? r.amount : 0) },
            { key: 'state', header: 'Trạng thái', width: 170, value: (r) => (r.status === 'cancelled' ? `Đã huỷ: ${r.cancelledReason ?? ''}` : r.posted ? 'Đã ghi sổ cùng bảng lương' : 'Chờ ghi sổ bảng lương') },
            { key: 'note', header: 'Ghi chú', width: 200 },
          ]} />}
      </div>
      {tab === 'tra-thay' && <div className="muted" style={{ marginTop: 8 }}>
        Trợ cấp trả cùng bảng lương tháng của kỳ trả: ghi sổ bảng thì mỗi dòng một phiếu Nợ 3383 / Có 334 (lý do khai ở NSU09), số còn phải chi của người đó cộng thêm. Tiền BHXH chuyển về lập phiếu thu ở Quỹ như thường.
      </div>}
      {tab === 'tra-thay' && <TraThayDoiChieu key={period} period={period} />}
      {tab === 'phai-nop' && (due.data?.unassigned.length ?? 0) > 0 && <div className="alert alert-warn" role="note" style={{ marginTop: 12 }}>
        Chi nhánh chưa thuộc đơn vị BHXH nào nhưng còn BH phải nộp: {due.data!.unassigned.map((u) => `${u.branchCode} (${money(u.due)} đ)`).join(', ')} — khai vào đơn vị ở NSU09, hoặc nộp lẻ theo bảng ở NSU05.
      </div>}
      {tab === 'mau-d02' && d02.data && <div className="muted" style={{ marginTop: 8 }}>
        Cột theo mẫu D02-LT (QĐ 366/QĐ-BHXH ngày 29/4/2026), cách điền kế toán đã xác nhận ngày 21/12/2026. (5)–(8) để trống vì đơn vị không trả lương theo hệ số nhà nước. Điền tay: (16) nơi khám chữa bệnh, (17) hình thức nhận kết quả. Ngày sinh, chức danh khai ở NSU02. Hợp đồng thử việc có đóng BH đánh dấu ở (12).
      </div>}
      {tab === 'd02' && d02.data && <div className="muted" style={{ marginTop: 8 }}>
        Tăng {d02.data.summary.tang} · Giảm {d02.data.summary.giam} · Điều chỉnh {d02.data.summary.dieuChinh}. Tăng = hợp đồng có đóng BH bắt đầu trong tháng mà tháng trước chưa đóng; giảm = nghỉ việc, hết hợp đồng không nối tiếp, hoặc nghỉ không lương / ốm / thai sản từ 14 ngày; điều chỉnh = mức đóng (lương HĐ + phụ cấp tính BH) đổi.
      </div>}
      {open && remit.data && <div className="card card-body" style={{ marginTop: 12, display: 'grid', gap: 8 }}>
        <h3 style={{ margin: 0 }}>{remit.data.docNo} · {money(remit.data.amount)} đ</h3>
        <div className="muted">Đơn vị {remit.data.unitCode} · cơ quan nhận {remit.data.partnerCode} · kỳ {remit.data.period} · ngày nộp {remit.data.payDate}{remit.data.cancelledReason ? ` · đã huỷ: ${remit.data.cancelledReason}` : ''}</div>
        <DataGrid gon rows={remit.data.lines ?? []} rowKey={(l) => l.id} storageKey="nhan-su-nop-bh-dong" exportName={`chi-tiet-${remit.data.docNo}`}
          columns={[
            { key: 'branchCode', header: 'CN', type: 'code', width: 80 },
            { key: 'label', header: 'Quỹ', width: 120 },
            { key: 'amount', header: 'Số nộp', type: 'money', sum: true, width: 140 },
            { key: 'docKey', header: 'Chứng từ trong sổ', type: 'code', width: 260 },
            { key: 'ledgerStatus', header: 'Sổ', width: 110 },
          ]} />
      </div>}
      {benefit && <TraThayForm item={benefit === 'new' ? null : benefit} period={period} onClose={() => setBenefit(null)} onDone={(m) => { setNotice(m); setBenefit(null); chBen.boChon(); }} />}
      {nhap && <NhapExcel loai={nhap} onClose={() => { setNhap(null); void qc.invalidateQueries({ queryKey: ['nhan-su', 'nop-bh'] }); }} />}
      {c12 && <C12Form unitId={c12.unit.id} unitCode={c12.unit.code} period={c12.period} onClose={() => setC12(null)} onDone={(m) => setNotice(m)} />}
      {paying && <NopBhForm due={paying} onClose={() => setPaying(null)} onDone={(m, id) => { setNotice(m); chDue.boChon(); setTab('phieu'); setOpen(id); }} />}
    </div>
  );
}
