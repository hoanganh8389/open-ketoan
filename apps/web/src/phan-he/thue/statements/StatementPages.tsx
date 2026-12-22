/**
 * Báo cáo năm và thuế:
 *   VatReturnPage   Tờ khai thuế GTGT mẫu 01/GTGT (ACC66) — lấy số từ sổ hoá đơn, nhập các chỉ tiêu tay, lưu theo kỳ
 *   NotesPage       Thuyết minh báo cáo tài chính B09-DN — phần số liệu và chính sách kế toán
 *   LongTermPage    Phân loại dài hạn cho Báo cáo tình hình tài chính (phần còn trên 12 tháng của phải thu, phải trả, vay)
 */
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, Trash2 } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { date, defaultTo, money, num } from '@/lib/format';
import { useAuth } from '@/lib/auth';
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — lưu phần dài hạn theo thao tác màn B01D (đóng góp)
import { useScreenActions } from '@/lib/screenActions';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, DateRange } from '@/components/filters';
import { Empty, ErrorBox, Loading, Modal, Money } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { BangDong, BangNho, BangO, DongO } from '@/components/khung';
import { AccountPicker, PartnerPicker } from '@/components/pickers';
import { PrintButton } from '@/components/print';
import { LONG_TERM_TEMPLATES, NOTES_TEMPLATES, VAT_RETURN_TEMPLATES } from '../mauIn/baoCaoThue';
import { NgayInput } from '@/components/NgayInput';
import { useT } from '@bizcity/web-shell/i18n';

/* ------------------------------------------------------------------ ACC66 tờ khai thuế GTGT */
export const MANUAL = ['21', '22', '23a', '24a', '25', '32b', '34a', '37', '38', '39a', '40b', '42'] as const;
export type Manual = Partial<Record<(typeof MANUAL)[number], number>>;

/** Cùng công thức với máy chủ (vat-return.service.ts → computeForm) để số đổi ngay khi gõ. */
export function computeForm(auto: Record<string, number>, manual: Manual): Record<string, number> {
  const v: Record<string, number> = { ...auto };
  for (const k of MANUAL) if (manual[k] !== undefined) v[k] = Number(manual[k]);
  for (const k of ['21', '22', '23a', '24a', '32b', '34a', '37', '38', '39a', '40b', '42']) v[k] = v[k] ?? 0;
  if (manual['25'] === undefined) v['25'] = auto['25'] ?? v['24'] ?? 0;
  const g = (k: string) => v[k] ?? 0;
  v['27'] = g('29') + g('30') + g('32') + g('32a') - g('32b');
  v['28'] = g('31') + g('33');
  v['34'] = g('26') + g('27') + g('34a');
  v['35'] = g('28');
  v['36'] = g('35') - g('25');
  const x = g('36') - g('22') + g('37') - g('38') - g('39a');
  v['40a'] = Math.max(x, 0);
  v['40'] = g('40a') - g('40b');
  v['41'] = Math.max(-x, 0);
  v['43'] = g('41') - g('42');
  return v;
}

export interface FormLine { stt: string; name: string; value?: string; tax?: string; bold?: boolean }
export interface Khbs { rows: { code: string; name: string; declared: number; adjusted: number; diff: number }[]; payableIncrease: number; payableDecrease: number; carriedDiff: number; deadline: string; payDate: string; lateDays: number; lateRate: number; lateInterest: number }
interface SavedReturn { periodKind: 'month' | 'quarter'; year: number; period: number; label: string; scope: string; status: 'draft' | 'final'; revision: number; lateInterest: number; payable: number; carried: number; outputTax: number; deductible: number; updatedBy: string; updatedAt: string }
interface VatData {
  form: FormLine[]; label: string; from: string; to: string; scope: string;
  values: Record<string, number>; auto: Record<string, number>; manual: Manual;
  saved: { status: 'draft' | 'final'; revision: number; values: Record<string, number>; updatedBy: string; updatedAt: string } | null;
  revisions: { revision: number; status: string; values: Record<string, number>; supplement: Khbs | null; updatedBy: string; updatedAt: string }[];
  deadline: string;
  previous: { status: string; carried43: number | null } | null;
  breakdown: { direction: string; group: string; rate: number; amount: number; tax: number; invoices: number; line: string }[];
  reduced: { rows: { name: string; amount: number; rateBefore: number; rateAfter: number; tax: number; reducedTax: number }[]; totals: { amount: number; tax: number; reducedTax: number };
    inputRows: { name: string; amount: number; tax: number }[]; inputTotals: { amount: number; tax: number } };
  salesList: BkRow[]; purchaseList: BkRow[];
  bigPurchases: { invoiceNo: string; serial: string; date: string; seller: string; taxCode: string; docNo: string; branchCode: string; total: number; tax: number }[];
  ledger: { input: number; output: number; carried: number; inputDiff: number; outputDiff: number };
}

/** Một dòng bảng kê 01-1 / 01-2: một hoá đơn trong một nhóm. */
export interface BkRow { id?: string; group: number; invoiceNo: string; serial: string; date: string; name: string; taxCode: string; amount: number; tax: number; branchCode: string; docNo: string }

// [2026-11-11 Nguyễn Văn Thủy] nhóm bảng kê theo mẫu 01-1/GTGT, 01-2/GTGT (đóng góp)
export const BKBR_GROUPS = ['Hàng hóa, dịch vụ không chịu thuế giá trị gia tăng (GTGT):', 'Hàng hóa, dịch vụ chịu thuế suất thuế GTGT 0%:', 'Hàng hóa, dịch vụ chịu thuế suất thuế GTGT 5%:', 'Hàng hóa, dịch vụ chịu thuế suất thuế GTGT 10%:'];
export const BKMV_GROUPS = [
  'Hàng hóa, dịch vụ dùng riêng cho SXKD chịu thuế GTGT và sử dụng cho các hoạt động cung cấp hàng hóa, dịch vụ không kê khai, nộp thuế GTGT đủ điều kiện khấu trừ thuế:',
  'Hàng hóa, dịch vụ dùng chung cho SXKD chịu thuế và không chịu thuế đủ điều kiện khấu trừ thuế:',
  'Hàng hóa, dịch vụ dùng cho dự án đầu tư đủ điều kiện được khấu trừ thuế:',
  'Hàng hóa, dịch vụ không đủ điều kiện được khấu trừ:',
];

/** Bảng kê hoá đơn theo nhóm: tiêu đề nhóm, từng hoá đơn, "Tổng nhóm n"; cột Chi nhánh để xem theo từng kho. */
// [2026-12-14 11:45 PM Võ Hoàng] PHASE-047 — S047-29: bảng thô → bảng chung: tiêu đề nhóm / Tổng nhóm thành dòng nhóm / dòng cộng, "Hoá đơn, chứng từ" là tiêu đề hai tầng (band); chữ từng ô giữ nguyên (R-VF-2, SC-UI-4) (đóng góp)
type BkLine = { kind: 'g'; gi: number; label: string } | { kind: 'r'; gi: number; stt: number; r: BkRow } | { kind: 't'; gi: number; amount: number; tax: number };
export function BangKe({ rows, groups, kind }: { rows: BkRow[]; groups: string[]; kind: 'ban' | 'mua' }) {
  const lines: BkLine[] = groups.flatMap((g, gi) => {
    const list = rows.filter((r) => r.group === gi + 1);
    return [
      { kind: 'g' as const, gi, label: `${gi + 1}. ${g}` },
      ...list.map((r, i) => ({ kind: 'r' as const, gi, stt: i + 1, r })),
      { kind: 't' as const, gi, amount: list.reduce((x, r) => x + r.amount, 0), tax: list.reduce((x, r) => x + r.tax, 0) },
    ];
  });
  const band = kind === 'ban' ? 'Hoá đơn, chứng từ bán ra' : 'Hoá đơn, chứng từ, biên lai nộp thuế';
  const amountOf = (x: BkLine) => (x.kind === 'r' ? x.r.amount : x.kind === 't' ? x.amount : null);
  const taxOf = (x: BkLine) => (x.kind === 'r' ? x.r.tax : x.kind === 't' ? x.tax : null);
  return (
    <div className="vat-bk">
      <BangNho rows={lines} rowKey={(x, i) => `${x.kind}${x.gi}-${i}`} rowKind={(x) => (x.kind === 'g' ? 'group' : x.kind === 't' ? 'subtotal' : 'data')}
        groupLabel={(x) => (x.kind === 'g' ? x.label : null)} columns={[
        { key: 'stt', header: 'STT', width: 50, className: 'num', value: (x) => (x.kind === 'r' ? x.stt : '') },
        { key: 'invoiceNo', header: 'Số hoá đơn', band, width: 100, className: 'mono', value: (x) => (x.kind === 'r' ? x.r.invoiceNo : x.kind === 't' ? `Tổng nhóm ${x.gi + 1}` : ''), render: (x) => (x.kind === 't' ? <b>Tổng nhóm {x.gi + 1}</b> : x.kind === 'r' ? x.r.invoiceNo : null) },
        { key: 'date', header: 'Ngày, tháng, năm lập hoá đơn', band, width: 110, value: (x) => (x.kind === 'r' ? x.r.date : ''), render: (x) => (x.kind === 'r' ? date(x.r.date) : null) },
        { key: 'name', header: kind === 'ban' ? 'Tên người mua' : 'Tên người bán', value: (x) => (x.kind === 'r' ? x.r.name : '') },
        { key: 'taxCode', header: kind === 'ban' ? 'Mã số thuế người mua' : 'MST người bán', width: 130, className: 'mono', value: (x) => (x.kind === 'r' ? x.r.taxCode : '') },
        { key: 'amount', header: kind === 'ban' ? 'Doanh thu chưa có thuế GTGT' : 'Giá trị HHDV mua vào chưa có thuế', width: 150, className: 'num', value: (x) => amountOf(x) ?? '', render: (x) => (amountOf(x) === null ? null : <Money value={amountOf(x)} blankZero={false} />) },
        { key: 'tax', header: 'Thuế GTGT', width: 130, className: 'num', value: (x) => taxOf(x) ?? '', render: (x) => (taxOf(x) === null ? null : <Money value={taxOf(x)} blankZero={false} />) },
        { key: 'branchCode', header: 'Chi nhánh', title: 'Chi nhánh / kho lập hoá đơn: xem quản trị theo nhiều chi nhánh (không có trên bảng kê nộp cơ quan thuế)', width: 90, className: 'mono', value: (x) => (x.kind === 'r' ? x.r.branchCode : '') },
      ]} />
    </div>
  );
}

// [2026-11-11 Nguyễn Văn Thủy] màn tờ khai cũ (VatReturnPage) thay bằng KhaiThuePage — theo mẫu chuẩn (đóng góp)

/** Bảng giải trình khai bổ sung (01/KHBS) của một lần bổ sung. */
function KhbsTable({ revision, khbs }: { revision: number; khbs: Khbs }) {
  return (
    <div style={{ margin: '8px 0 12px' }}>
      {revision > 0 && <div className="field-title">Bổ sung lần {revision}</div>}
      {/* // [2026-12-14 11:45 PM Võ Hoàng] PHASE-047 — S047-29: bảng giải trình → bảng chung; phần tiền chậm nộp là cặp nhãn / giá trị → BangO (đóng góp) */}
      <div style={{ maxWidth: 980 }}>
        <BangNho rows={khbs.rows} rowKey={(r) => r.code} columns={[
          { key: 'name', header: 'Chỉ tiêu điều chỉnh', value: (r) => r.name },
          { key: 'code', header: 'Mã', className: 'mono', value: (r) => `[${r.code}]` },
          { key: 'declared', header: 'Số đã kê khai', className: 'num', value: (r) => r.declared, render: (r) => <Money value={r.declared} blankZero={false} /> },
          { key: 'adjusted', header: 'Số điều chỉnh', className: 'num', value: (r) => r.adjusted, render: (r) => <Money value={r.adjusted} blankZero={false} /> },
          { key: 'diff', header: 'Chênh lệch', className: 'num', value: (r) => r.diff, render: (r) => <Money value={r.diff} blankZero={false} bold /> },
        ]} />
      </div>
      <BangO className="khbs-tong">
        <div style={{ maxWidth: 980, marginTop: 6 }}>
          <DongO label="Số thuế phải nộp tăng thêm"><Money value={khbs.payableIncrease} blankZero={false} bold /></DongO>
          <DongO label="Số thuế phải nộp giảm"><Money value={khbs.payableDecrease} blankZero={false} /></DongO>
          <DongO label="Thuế còn được khấu trừ chuyển kỳ sau [43] thay đổi"><Money value={khbs.carriedDiff} blankZero={false} /></DongO>
          <DongO label="Hạn nộp tờ khai lần đầu / ngày nộp tiền dự kiến">{date(khbs.deadline)} / {date(khbs.payDate)}</DongO>
          <DongO label={`Số ngày chậm nộp (tỷ lệ ${num(khbs.lateRate * 100)}%/ngày)`}>{num(khbs.lateDays)}</DongO>
          <DongO label="Tiền chậm nộp"><Money value={khbs.lateInterest} blankZero={false} bold /></DongO>
        </div>
      </BangO>
    </div>
  );
}

/** Lập tờ khai bổ sung: xem trước giải trình 01/KHBS và tiền chậm nộp theo ngày nộp dự kiến, rồi lưu. */
export function SupplementDialog({ f, manual, label, onClose, onSaved }: { f: { periodKind: 'month' | 'quarter'; year: number; period: number; branchCodes: string }; manual: Manual; label: string; onClose: () => void; onSaved: () => void }) {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const [payDate, setPayDate] = useState(defaultTo());
  const body = { periodKind: f.periodKind, year: f.year, period: f.period, branchCodes: f.branchCodes ? f.branchCodes.split(',') : undefined, manual, payDate };
  const preview = useQuery({ queryKey: ['vat-supplement', body], queryFn: () => api.put<{ revision: number; supplement: Khbs }>('/api/v1/vat-returns/supplement', { ...body, dryRun: true }) });
  const save = useMutation({ mutationFn: () => api.put('/api/v1/vat-returns/supplement', { ...body, dryRun: false }), onSuccess: onSaved });
  const p = preview.data;
  const exportExcel = async () => {
    if (!p) return;
    const XLSX = await import('@/lib/excelChuan').then((m) => m.xlsxChuan()); // [2026-11-11 Nguyễn Văn Thủy] xuất Excel định dạng chuẩn (đóng góp)
    const k = p.supplement;
    const rows = [['BẢN GIẢI TRÌNH KHAI BỔ SUNG, ĐIỀU CHỈNH (Mẫu số 01/KHBS)'], [`Tờ khai 01/GTGT kỳ ${label} — bổ sung lần ${p.revision}`], [], ['STT', 'Chỉ tiêu điều chỉnh', 'Mã chỉ tiêu', 'Số đã kê khai', 'Số điều chỉnh', 'Chênh lệch'],
      ...k.rows.map((r, i) => [i + 1, r.name, `[${r.code}]`, r.declared, r.adjusted, r.diff]), [],
      ['Số thuế phải nộp tăng thêm', '', '', '', '', k.payableIncrease], ['Số thuế phải nộp giảm', '', '', '', '', k.payableDecrease],
      ['Số ngày chậm nộp', '', '', '', '', k.lateDays], ['Tiền chậm nộp', '', '', '', '', k.lateInterest]];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '01-KHBS');
    XLSX.writeFile(wb, `01-khbs-${f.year}-${f.periodKind === 'month' ? 'T' : 'Q'}${f.period}-lan-${p.revision}.xlsx`);
  };
  return (
    <Modal wide title={`Lập tờ khai bổ sung — kỳ ${label}${p ? `, lần ${p.revision}` : ''}`} onClose={onClose}
      footer={<>
        <button className="btn" style={{ marginRight: 'auto' }} disabled={!p} title={p ? undefined : t("bang:khoa.supplement_none")} onClick={() => void exportExcel()}><Download size={16} /> Xuất Excel 01/KHBS</button>
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={!p || !p.supplement.rows.length || save.isPending} title={!p ? t("bang:khoa.supplement_none") : !p.supplement.rows.length ? t("bang:khoa.supplement_empty") : save.isPending ? t("bang:busy") : undefined} onClick={() => save.mutate()}>Lưu tờ khai bổ sung</button>
      </>}>
      <div className="full muted">
        Số điều chỉnh là tờ khai tính lại theo sổ hoá đơn hiện tại (kèm các ô nhập tay đang có trên màn). Tờ khai lần đầu và các lần bổ sung trước vẫn được giữ nguyên.
        Tiền chậm nộp = số thuế tăng thêm × 0,03% × số ngày, tính từ ngày kế tiếp hạn nộp đến ngày liền trước ngày nộp tiền.
      </div>
      <div className="field">
        <label>Ngày dự kiến nộp tiền</label>
        <NgayInput className="input" value={payDate} onChange={(e) => setPayDate(e.target.value || defaultTo())} />
      </div>
      <div className="full">
        <ErrorBox error={preview.error ? errorText(preview.error) : save.error ? errorText(save.error) : null} />
        {preview.isLoading ? <Loading /> : p && (p.supplement.rows.length ? <KhbsTable revision={0} khbs={p.supplement} /> : <Empty text="Số tính lại không khác tờ khai đã nộp: không cần khai bổ sung" />)}
        {p && p.supplement.lateInterest > 0 && <p className="muted">Hạn nộp rơi vào ngày nghỉ lễ thì lùi sang ngày làm việc kế tiếp: kiểm tra lại số ngày chậm nộp trước khi nộp.</p>}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ B09 thuyết minh */
interface NoteTable { key: string; title: string; columns: { key: string; label: string }[]; rows: { label: string; code?: string; values: Record<string, number>; total?: true }[]; note?: string }
interface NotesData { from: string; to: string; company: { name: string; taxCode: string | null; address: string | null }; general: { title: string; items: string[] }[]; tables: NoteTable[] }

/** Lời văn thuyết minh theo chữ người dùng đã sửa trực tiếp trên màn (các mục đầu của .notes-b09, mỗi ý một <li>). */
function editedGeneral(general: NotesData['general']): NotesData['general'] {
  const secs = document.querySelectorAll('.notes-b09 > section');
  return general.map((s, i) => {
    const lis = secs[i]?.querySelectorAll('li');
    return { ...s, items: s.items.map((it, j) => lis?.[j]?.textContent ?? it) };
  });
}

export function NotesPage() {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const [f, setF] = useState({ from: `${new Date().getFullYear()}-01-01`, to: defaultTo() });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const q = useQuery({ queryKey: ['notes', f], queryFn: () => api.get<NotesData>('/api/v1/reports/notes', f) });
  const d = q.data;
  const exportAll = async () => {
    if (!d) return;
    const XLSX = await import('@/lib/excelChuan').then((m) => m.xlsxChuan()); // [2026-11-11 Nguyễn Văn Thủy] xuất Excel định dạng chuẩn (đóng góp)
    const aoa: (string | number)[][] = [['THUYẾT MINH BÁO CÁO TÀI CHÍNH (Mẫu B09-DN)'], [d.company.name], [`Từ ${date(d.from)} đến ${date(d.to)}`], []];
    for (const s of d.general) { aoa.push([s.title]); for (const it of s.items) aoa.push(['', it]); aoa.push([]); }
    aoa.push(['V. THÔNG TIN BỔ SUNG CHO CÁC KHOẢN MỤC TRÌNH BÀY TRÊN BÁO CÁO TÀI CHÍNH'], []);
    for (const t of d.tables) {
      aoa.push([t.title]);
      aoa.push(['Khoản mục', 'Tài khoản', ...t.columns.map((c) => c.label)]);
      for (const r of t.rows) aoa.push([r.label, r.code ?? '', ...t.columns.map((c) => r.values[c.key] ?? 0)]);
      if (t.note) aoa.push(['', t.note]);
      aoa.push([]);
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'B09-DN');
    XLSX.writeFile(wb, `thuyet-minh-bctc-${f.to}.xlsx`);
  };
  return (
    <>
      <PageHeader title="Thuyết minh báo cáo tài chính" code="B09" subtitle="Mẫu B09-DN (Thông tư 99/2025/TT-BTC) — chính sách kế toán và số liệu chi tiết cho các khoản mục" helpKey="thuyet-minh-bctc" />
      {/* [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn: Xuất Excel vào bảng lọc ⇒ biểu tượng Xuất trên thanh MH11 (đóng góp) */}
      <FilterLayout
        xuat={{ disabled: !d, onClick: () => void exportAll() }}
        print={<PrintButton screen="B09" templates={NOTES_TEMPLATES} disabled={!d} title={d ? undefined : t("bang:khoa.no_data")} getDocs={() => (d ? [{ from: d.from, to: d.to, general: editedGeneral(d.general), tables: d.tables }] : [])} />}
        filters={
          <>
            <DateRange from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
          </>
        }
      >
        <div className="card">
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading || !d ? <Loading /> : (
            <div className="card-body notes-b09">
              <p className="muted">Phần lời văn phần mềm soạn sẵn theo cách đang hạch toán — bấm vào đoạn chữ để sửa trước khi in. Phần sự kiện sau ngày kết thúc kỳ, bên liên quan, nợ tiềm tàng… kế toán tự bổ sung.</p>
              {d.general.map((s) => (
                <section key={s.title}>
                  <h3>{s.title}</h3>
                  <ul>{s.items.map((it, i) => <li key={i} contentEditable suppressContentEditableWarning>{it}</li>)}</ul>
                </section>
              ))}
              <h3>V. Thông tin bổ sung cho các khoản mục trình bày trên báo cáo tài chính</h3>
              {d.tables.map((t) => (
                <section key={t.key} style={{ marginBottom: 18 }}>
                  <h4>{t.title}</h4>
                  {t.rows.length <= 1 && t.rows.every((r) => Object.values(r.values).every((v) => !v)) ? <p className="muted">Không có số liệu.</p> : (
                    <BangNho rows={t.rows} rowKey={(_, i) => String(i)} rowClassName={(r) => (r.total ? 'bold' : '')} columns={[
                      { key: 'label', header: 'Khoản mục', value: (r) => r.label },
                      { key: 'code', header: 'Tài khoản', width: 90, className: 'mono', value: (r) => r.code },
                      ...t.columns.map((c) => ({ key: c.key, header: c.label, width: 150, className: 'num', value: (r: (typeof t.rows)[number]) => r.values[c.key] ?? 0, render: (r: (typeof t.rows)[number]) => <Money value={r.values[c.key] ?? 0} bold={r.total} /> })),
                    ]} />
                  )}
                  {t.note && <p className="muted" style={{ marginTop: 4 }}>{t.note}</p>}
                </section>
              ))}
            </div>
          )}
        </div>
      </FilterLayout>
    </>
  );
}

/* ------------------------------------------------------------------ Phân loại dài hạn */
interface LtRow { accountCode: string; accountName: string; partnerCode: string | null; partnerName: string | null; amount: number; note: string; balance: number; balanceSide: string; rule: string }
interface LtData { asOf: string; rows: LtRow[]; savedDates: { asOf: string; lines: number }[] }
interface Rule { prefix: string; label: string; asset: [string, string] | null; liability: [string, string] | null }
interface Draft { accountCode: string; partnerCode: string; amount: string; note: string }

export function LongTermPage() {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const { can } = useAuth();
  const [asOf, setAsOf] = useState(defaultTo());
  const q = useQuery({ queryKey: ['long-term', asOf], queryFn: () => api.get<LtData>('/api/v1/long-term-balances', { asOf }) });
  const rules = useQuery({ queryKey: ['long-term-rules'], queryFn: () => api.get<Rule[]>('/api/v1/long-term-balances/rules'), staleTime: Infinity });
  const [lines, setLines] = useState<Draft[]>([]);
  useEffect(() => { if (q.data) setLines(q.data.rows.map((r) => ({ accountCode: r.accountCode, partnerCode: r.partnerCode ?? '', amount: money(r.amount), note: r.note }))); }, [q.data]);
  const save = useMutation({
    mutationFn: () => api.put('/api/v1/long-term-balances', { asOf, lines: lines.filter((l) => l.accountCode).map((l) => ({ accountCode: l.accountCode, partnerCode: l.partnerCode || null, amount: Number(l.amount.replace(/[^\d]/g, '')), note: l.note })) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['long-term'] }),
  });
  const setLine = (i: number, p: Partial<Draft>) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const info = (l: Draft) => q.data?.rows.find((r) => r.accountCode === l.accountCode && (r.partnerCode ?? '') === l.partnerCode);
  const tt = useScreenActions('thue.phan-loai-dai-han');
  const readOnly = !can('documents:write') || !tt.save;
  return (
    <>
      <PageHeader title="Phân loại dài hạn" code="B01D" subtitle="Phần còn trên 12 tháng của phải thu, phải trả, vay tại ngày lập Báo cáo tình hình tài chính" helpKey="phan-loai-dai-han"
        actions={<>
          {/* nut-in-thanh: nút In theo mẫu thay nút In của khung (không hai nút In) */}
          <span className="nut-in-thanh">
          <PrintButton screen="B01D" templates={LONG_TERM_TEMPLATES} disabled={!q.data}
            getDocs={() => [{ asOf, rows: lines.filter((l) => l.accountCode).map((l) => { const r = info(l); return { accountCode: l.accountCode, accountName: r?.accountName ?? '', partnerCode: l.partnerCode, partnerName: r?.partnerName ?? '', amount: Number(l.amount.replace(/[^\d]/g, '')), balance: r ? r.balance : null, balanceSide: r?.balanceSide ?? '', note: l.note }; }) }]} />
          </span>
          {!readOnly && <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Ghi</button>}
        </>} />
      <div className="card">
        <div className="filters">
          <div className="field"><label>Ngày lập báo cáo</label><NgayInput className="input w-md" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} /></div>
          {q.data && q.data.savedDates.length > 0 && (
            <div className="field"><label>Ngày đã khai</label>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{q.data.savedDates.map((s) => <button key={s.asOf} className={`btn btn-sm ${s.asOf === asOf ? 'btn-primary' : ''}`} onClick={() => setAsOf(s.asOf)}>{date(s.asOf)} ({s.lines})</button>)}</div>
            </div>
          )}
        </div>
        <div className="card-body" style={{ paddingTop: 6 }}>
          <p className="muted" style={{ margin: 0 }}>
            Số dư phải thu, phải trả, vay mặc định trình bày là <b>ngắn hạn</b>. Khai ở đây phần có thời hạn còn lại <b>trên 12 tháng</b> tính từ ngày lập báo cáo
            (ví dụ khoản vay trả dần: phần gốc đến hạn sau 12 tháng). Báo cáo tình hình tài chính của đúng ngày này sẽ chuyển số sang chỉ tiêu dài hạn.
            Khai cả ngày cuối năm trước để cột "Số đầu năm" cũng tách đúng. Chi phí chờ phân bổ (242) và vay dài hạn 34112 phần mềm tự tách, không cần khai.
          </p>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : save.error ? errorText(save.error) : null} />
        {save.isSuccess && <div className="alert alert-ok" style={{ margin: 12 }}>Đã ghi.</div>}
        {q.isLoading ? <Loading /> : (
          <div className="card-body">
            <BangDong<(typeof lines)[number]> rows={lines} rowKey={(_, i) => String(i)} dinhCotCuoi trong={<span style={{ padding: 4, display: 'block' }}>Chưa khai phần dài hạn nào cho ngày này — mọi số dư đang trình bày ngắn hạn.</span>} cot={[
              { key: 'acc', ten: 'Tài khoản', rong: 200, o: (l, i) => <AccountPicker postingOnly value={l.accountCode} disabled={readOnly} title={readOnly ? t("bang:khoa.view_only") : undefined} onChange={(accountCode) => setLine(i, { accountCode })} /> },
              { key: 'partner', ten: 'Đối tượng (trống = cả tài khoản)', rong: 240, o: (l, i) => <PartnerPicker value={l.partnerCode} disabled={readOnly} title={readOnly ? t("bang:khoa.view_only") : undefined} onChange={(partnerCode) => setLine(i, { partnerCode })} placeholder="Tất cả" /> },
              { key: 'amount', ten: 'Phần dài hạn', so: true, rong: 170, o: (l, i) => <input className="input num" inputMode="numeric" value={l.amount} disabled={readOnly} title={readOnly ? t("bang:khoa.view_only") : undefined} onChange={(e) => setLine(i, { amount: e.target.value })} onBlur={() => setLine(i, { amount: l.amount ? money(Number(l.amount.replace(/[^\d]/g, ''))) : '' })} /> },
              { key: 'bal', ten: 'Số dư thực tế', so: true, rong: 170, o: (l) => { const r = info(l); return r ? <>{money(r.balance, { blankZero: false })} <span className="muted">dư {r.balanceSide}</span>{r.amount > r.balance && <div className="text-bad" style={{ fontSize: 12 }}>vượt số dư</div>}</> : <span className="muted">ghi để xem</span>; } },
              { key: 'note', ten: 'Ghi chú', o: (l, i) => <input className="input" value={l.note} disabled={readOnly} title={readOnly ? t("bang:khoa.view_only") : undefined} onChange={(e) => setLine(i, { note: e.target.value })} placeholder="Ví dụ: hợp đồng vay số…, trả gốc từ…" /> },
              { key: 'bo', ten: '', rong: 36, o: (_, i) => !readOnly && <button className="btn btn-sm btn-ghost" title="Xoá dòng" onClick={() => setLines((xs) => xs.filter((_, j) => j !== i))}><Trash2 size={15} /></button> },
            ]} />
            {!readOnly && <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setLines((xs) => [...xs, { accountCode: '', partnerCode: '', amount: '', note: '' }])}><Plus size={14} /> Thêm dòng</button>}
            {rules.data && (
              <details style={{ marginTop: 16 }}>
                <summary className="muted">Tài khoản khai được và chỉ tiêu B01 tương ứng</summary>
                {/* // [2026-12-14 11:45 PM Võ Hoàng] PHASE-047 — S047-29: bảng thô → bảng chung (đóng góp) */}
                <div style={{ marginTop: 8, maxWidth: 820 }}>
                  <BangNho rows={rules.data} rowKey={(r) => r.prefix} columns={[
                    { key: 'prefix', header: 'Đầu tài khoản', className: 'mono', value: (r) => r.prefix },
                    { key: 'label', header: 'Nội dung', value: (r) => r.label },
                    { key: 'asset', header: 'Dư Nợ: ngắn hạn → dài hạn', className: 'mono', value: (r) => (r.asset ? `${r.asset[0]} → ${r.asset[1]}` : '') },
                    { key: 'liability', header: 'Dư Có: ngắn hạn → dài hạn', className: 'mono', value: (r) => (r.liability ? `${r.liability[0]} → ${r.liability[1]}` : '') },
                  ]} />
                </div>
              </details>
            )}
          </div>
        )}
      </div>
    </>
  );
}

