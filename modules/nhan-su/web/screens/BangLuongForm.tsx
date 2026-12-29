/**
 * Form bảng lương NSU04 (PHASE-044 B2): nhập đầu vào kỳ từng nhân viên (công, làm thêm, làm đêm, khoản khoán, tạm ứng, thu hồi, trừ khác),
 * tính lại cả bảng ở máy chủ, huỷ bảng nháp. Tính thử: chưa ghi sổ, chưa duyệt. Bộ tính và tham số ở máy chủ — màn chỉ báo trước điều biết chắc
 * (công hưởng lương vượt công chuẩn, số âm) và tô đúng ô theo lỗi `lines[k].<ô>` của máy chủ.
 */
// [2026-12-09 12:00 PM khanhtd] PHASE-044 — B2 (S044-4): form nhập công, tính lại, huỷ bảng lương tính thử (đóng góp)
// [2026-12-11 04:40 PM khanhtd] PHASE-044 — B4: gửi duyệt, duyệt, trả lại, ghi sổ, bỏ ghi sổ theo trạng thái; che dòng nhóm lương bảo mật (đóng góp)
// [2026-12-12 01:30 PM khanhtd] PHASE-044 — B6: công lấy từ bảng công đã chốt thì khoá ô công / làm thêm / giờ đêm và công chuẩn (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17 (NT-NS-003): khối Truy lĩnh / truy thu (kỳ gốc, số tiền, lý do, lương đóng BH), tô đúng ô theo lines[k].adjustments.{j} (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
// [2026-12-21 09:21 AM khanhtd] PHASE-044 — dòng cần chú ý dùng lớp chung của khung: ct-loi (sai, lệch) / ct-cho (sắp hạn, chờ); lớp cũ không có kiểu nên không hiện màu (đóng góp)
import { useEffect, useState } from 'react';
// [2026-12-12 09:16 PM Nguyễn Văn Thủy] UIKIT-NHAN-SU — đổi gói chuyển tiếp @ketoan/ui-kit sang @ketoan/ui-kit: Dockerfile web không chép packages/ui-kit-chuyen-tiep nên build web hỏng (đóng góp)
// [2026-12-21 09:04 AM khanhtd] PHASE-044 — SC-UI-4: bảng nhân viên, chi phí chuyển, truy lĩnh / truy thu dùng BangDong của ui-kit (BIZCITY-EXTENSION §3i) thay bảng HTML tự viết (đóng góp)
import { BangDong, ErrorBox, Field, Modal, NhapExcel, errorText, useApi, useCan, useQuery, useQueryClient, useT, type CotDong, type ImportKind } from '@ketoan/ui-kit';
import { ADJUST_CODES, M, P, QUICK_ITEMS, RUN_STATUS, fieldErrors, focusFirst, money, type DanhMuc, type LineInput, type PayItem, type Policy, type Run } from '../lib';
// [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06 (S044-19): nút In 02-LĐTL (có ký nhận) và In phiếu lương (in / lưu PDF để nhân sự gửi) (đóng góp)
import { inBangLuong, inPhieuLuong } from '../in-luong';
import { nhapBangLuong } from '../nhap-excel';

/** Chữ của dấu ? cạnh nhãn từng ô (rê chuột để xem). */
const H = {
  standardDays: [
    'Số ngày công đủ tháng; đổi số rồi bấm Tính lại.',
    'Lương cơ bản = lương hợp đồng × công hưởng lương / công chuẩn; lương giờ (làm thêm, làm đêm) cũng chia theo công chuẩn.',
    'Công hưởng lương của mỗi người không quá công chuẩn + ngày lễ.',
    'Kỳ có bảng công đã chốt (NSU06): lấy ở bảng công, ô khoá.',
  ].join('\n'),
  reasonCancel: [
    'Bắt buộc khi bấm Huỷ bảng.',
    'Bảng huỷ được giữ lại, không xoá; kỳ đó lập được bảng lương mới.',
  ].join('\n'),
  reasonReturn: [
    'Bắt buộc khi bấm Trả lại.',
    'Bảng về nháp để kế toán sửa, tính lại và gửi duyệt lại; lý do hiện ở đầu bảng.',
  ].join('\n'),
  adjustments: [
    'Bảng lương tháng đã ghi sổ / đã chi không sửa được; sai sót phát hiện sau điều chỉnh ở bảng này.',
    'Kỳ gốc: tháng của bảng sai, phải trước kỳ này và đã ghi sổ / đã chi. Bảng gốc còn nháp, chờ duyệt thì sửa ngay bảng gốc.',
    'Số tiền dương = truy lĩnh (trả thêm), âm = truy thu (trừ lại). Tính vào thu nhập chịu thuế TNCN của kỳ này.',
    'Lương đóng BH: chọn khi khoản truy lĩnh là phần lương đóng BH tăng (tăng lương hồi tố, phụ cấp tính BH). Truy đóng BH theo tỷ lệ, trần của bảng gốc, cộng vào BH kỳ này và lên D02-LT thành dòng điều chỉnh từ kỳ gốc.',
    'Truy thu làm thực lĩnh âm thì không lưu được — nhập số trừ kỳ này nhỏ hơn, phần còn lại nhập ở kỳ sau. Truy thu vượt 30% thu nhập kỳ chỉ cảnh báo.',
  ].join('\n'),
  reasonUnpost: [
    'Bắt buộc khi bấm Bỏ ghi sổ.',
    'Bút toán bảng lương bị đảo, bảng về nháp và phải duyệt lại; lý do hiện ở đầu bảng.',
  ].join('\n'),
};

type NumKey = 'paidDays' | 'unpaidDays' | 'otWeekday' | 'otWeekend' | 'otHoliday' | 'nightHours' | 'otNightHours' | 'advance' | 'recovery' | 'otherDeductions';
/** Một dòng đang sửa: ô số giữ chuỗi để gõ dở được; khoản nhập nhanh tách thành ô riêng, khoản khác giữ nguyên. */
type AdjEdit = { originPeriod: string; amount: string; reason: string; insBase: boolean };
type Edit = Record<NumKey, string> & { employeeId: string; holidayDays: number; quick: Record<string, string>; other: PayItem[]; adj: AdjEdit[] };

const COLS: { key: NumKey; label: string; title: string }[] = [
  { key: 'paidDays', label: 'Công', title: 'Công hưởng lương (làm việc + phép + lễ + việc riêng có lương)' },
  { key: 'unpaidDays', label: 'Nghỉ KL', title: 'Ngày không làm, không hưởng lương trong tháng (RO, Ô, TS, V)' },
  { key: 'otWeekday', label: 'LT thường', title: 'Giờ làm thêm ngày thường' },
  { key: 'otWeekend', label: 'LT nghỉ tuần', title: 'Giờ làm thêm ngày nghỉ hằng tuần' },
  { key: 'otHoliday', label: 'LT lễ', title: 'Giờ làm thêm ngày lễ, tết' },
  { key: 'nightHours', label: 'Giờ đêm', title: 'Giờ làm ban đêm (kể cả giờ làm thêm ban đêm)' },
  { key: 'otNightHours', label: 'LT đêm', title: 'Phần giờ làm thêm rơi vào ban đêm' },
];
const DEDUCT: { key: NumKey; label: string; title: string }[] = [
  { key: 'advance', label: 'Tạm ứng', title: 'Đã tạm ứng trong kỳ' },
  { key: 'recovery', label: 'Thu hồi', title: 'Thu hồi bồi thường theo quyết định đã ký' },
  { key: 'otherDeductions', label: 'Trừ khác', title: 'Khoản trừ khác có văn bản đồng ý của người lao động' },
];
const QUICK = new Set(QUICK_ITEMS.map((q) => q.code));

const toEdit = (l: LineInput): Edit => ({
  employeeId: l.employeeId, holidayDays: l.holidayDays ?? 0,
  paidDays: String(l.paidDays), unpaidDays: String(l.unpaidDays), otWeekday: String(l.otWeekday), otWeekend: String(l.otWeekend),
  otHoliday: String(l.otHoliday), nightHours: String(l.nightHours), otNightHours: String(l.otNightHours),
  advance: String(l.advance), recovery: String(l.recovery), otherDeductions: String(l.otherDeductions),
  quick: Object.fromEntries(QUICK_ITEMS.map((q) => [q.code, String(l.items.find((i) => i.code === q.code)?.amount ?? '')])),
  other: l.items.filter((i) => !QUICK.has(i.code) && !ADJUST_CODES.has(i.code)),
  adj: (l.adjustments ?? []).map((a) => ({ originPeriod: a.originPeriod, amount: String(a.amount), reason: a.reason, insBase: a.insBase })),
});
const toInput = (e: Edit): LineInput => ({
  employeeId: e.employeeId, holidayDays: e.holidayDays,
  paidDays: Number(e.paidDays || 0), unpaidDays: Number(e.unpaidDays || 0), otWeekday: Number(e.otWeekday || 0), otWeekend: Number(e.otWeekend || 0),
  otHoliday: Number(e.otHoliday || 0), nightHours: Number(e.nightHours || 0), otNightHours: Number(e.otNightHours || 0),
  advance: Number(e.advance || 0), recovery: Number(e.recovery || 0), otherDeductions: Number(e.otherDeductions || 0),
  items: [
    ...QUICK_ITEMS.filter((q) => Number(e.quick[q.code] || 0) !== 0).map((q) => ({ code: q.code, label: q.label, tax: q.tax, amount: Number(e.quick[q.code]) })),
    ...e.other,
  ],
  // Gửi đủ mọi dòng (kể cả dòng trống) để lỗi lines[k].adjustments.{j} của máy chủ khớp đúng dòng trên màn
  adjustments: e.adj.map((a) => ({ originPeriod: a.originPeriod, amount: Number(a.amount || 0), reason: a.reason.trim(), insBase: a.insBase })),
});

export function BangLuongForm({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const { t } = useT();
  const q = useQuery({ queryKey: ['nhan-su', 'bang-luong', 'mot', id], queryFn: () => api.get<Run>(`${M}/bang-luong/${id}`) });
  const run = q.data;
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const donVi = (run && dm.data?.branches.find((b) => b.code === run.branchCode)?.name) || run?.branchCode || '';
  const [rows, setRows] = useState<(Edit | null)[]>([]);
  const [std, setStd] = useState('');
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  // [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel đầu vào bảng lương nháp (đóng góp)
  const [nhap, setNhap] = useState<ImportKind | null>(null);
  useEffect(() => {
    if (!run) return;
    setRows((run.lines ?? []).map((l) => (l.inputs ? toEdit(l.inputs) : null)));
    setStd(String(run.standardDays));
    setPolicy(run.policy);
  }, [run]);

  const draft = run?.status === 'draft';
  const editable = draft && can(P.blLap);
  /** Công lấy từ bảng công đã chốt (NSU06): ô công, làm thêm, giờ đêm, công chuẩn chỉ xem. */
  const fromTs = !!run?.timesheetId;
  const setCell = (k: number, key: NumKey, val: string) => setRows((rs) => rs.map((r, i) => (i === k && r ? { ...r, [key]: val.replace(/[^\d.]/g, '') } : r)));
  const setQuick = (k: number, code: string, val: string) => setRows((rs) => rs.map((r, i) => (i === k && r ? { ...r, quick: { ...r.quick, [code]: val.replace(/[^\d]/g, '') } } : r)));
  const cellErr = (k: number, f: string) => errs[`lines[${k}].${f}`];
  const [adjWho, setAdjWho] = useState('');
  /** Kỳ có bảng lương tháng đã ghi sổ / đã chi trong phạm vi người xem — báo trước kỳ gốc chưa khoá (máy chủ kiểm lại theo từng người). */
  const hasAdj = rows.some((r) => r?.adj.length);
  const lockedQ = useQuery({ queryKey: ['nhan-su', 'bang-luong', 'da-khoa'], enabled: hasAdj, queryFn: () => api.get<{ items: Run[] }>(`${M}/bang-luong?kind=salary`) });
  const lockedPeriods = new Set((lockedQ.data?.items ?? []).filter((x) => x.status === 'posted' || x.status === 'paid').map((x) => x.period));
  const setAdj = (k: number, j: number, patch: Partial<AdjEdit>) => setRows((rs) => rs.map((r, i) => (i === k && r ? { ...r, adj: r.adj.map((a, x) => (x === j ? { ...a, ...patch } : a)) } : r)));
  const dropAdj = (k: number, j: number) => { setErrs({}); setRows((rs) => rs.map((r, i) => (i === k && r ? { ...r, adj: r.adj.filter((_, x) => x !== j) } : r))); };
  function addAdj() {
    const k = rows.findIndex((r) => r?.employeeId === adjWho);
    if (k < 0) return;
    setRows((rs) => rs.map((r, i) => (i === k && r ? { ...r, adj: [...r.adj, { originPeriod: '', amount: '', reason: '', insBase: false }] } : r)));
  }

  /** Báo trước khi bấm: công vượt công chuẩn, công chuẩn sai. Luật còn lại (trần làm thêm, thu hồi, thực lĩnh âm) máy chủ kiểm. */
  function precheck() {
    const e: Record<string, string> = {};
    const d = Number(std);
    if (!(d > 0 && d <= 31)) e.standardDays = 'Công chuẩn từ 1 đến 31 ngày';
    // Dòng truy lĩnh / truy thu: báo trước điều biết chắc (kỳ gốc, số 0, lý do, truy thu đánh dấu BH); kỳ gốc đã khoá chưa thì máy chủ kiểm
    rows.forEach((r, k) => r?.adj.forEach((a, j) => {
      const at = `lines[${k}].adjustments.${j}`;
      if (!a.originPeriod || (run && a.originPeriod >= run.period)) e[`${at}.originPeriod`] = `Kỳ gốc phải là tháng trước kỳ ${run?.period ?? ''}`;
      else if (lockedQ.data && !lockedPeriods.has(a.originPeriod)) e[`${at}.originPeriod`] = `Kỳ ${a.originPeriod} chưa có bảng lương đã ghi sổ / đã chi — sửa ngay bảng gốc`;
      if (!Number(a.amount || 0)) e[`${at}.amount`] = 'Số tiền khác 0 (dương = truy lĩnh, âm = truy thu)';
      if (!a.reason.trim()) e[`${at}.reason`] = 'Nhập lý do';
      if (a.insBase && Number(a.amount || 0) < 0) e[`${at}.insBase`] = 'Truy thu không giảm lương đóng BH hồi tố được';
    }));
    if (fromTs) return e;
    rows.forEach((r, k) => { if (r && Number(r.paidDays || 0) > d + r.holidayDays) e[`lines[${k}].paidDays`] = `Công hưởng lương vượt công chuẩn${r.holidayDays ? ' + ngày lễ' : ''} (${d + r.holidayDays})`; });
    return e;
  }
  async function recompute() {
    if (!run || !policy) return;
    const pre = precheck();
    setErrs(pre); setError(Object.keys(pre).length ? [...new Set(Object.values(pre))].join(' · ') : null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      await api.post<Run>(`${M}/bang-luong/${run.id}/tinh`, { version: run.version, standardDays: Number(std), policy, lines: rows.filter((r): r is Edit => r !== null).map(toInput) });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'bang-luong'] });
      onChanged(`Đã tính lại bảng lương ${run.period} — ${run.branchCode}`);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  async function cancel() {
    if (!run) return;
    if (!reason.trim()) { const e = { reason: 'Nhập lý do huỷ' }; setErrs(e); focusFirst(e); return; }
    if (!window.confirm(`Huỷ bảng lương ${run.period} — ${run.branchCode}? Bảng đã huỷ giữ lại để xem, không tính lại được.`)) return;
    setBusy(true); setError(null);
    try {
      await api.post<Run>(`${M}/bang-luong/${run.id}/huy`, { version: run.version, reason: reason.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'bang-luong'] });
      onChanged(`Đã huỷ bảng lương ${run.period} — ${run.branchCode}`);
      onClose();
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  /** Chuyển trạng thái (B4): gửi duyệt, duyệt, trả lại, ghi sổ, bỏ ghi sổ. Lý do bắt buộc khi trả lại / bỏ ghi sổ. */
  async function step(verb: 'gui-duyet' | 'duyet' | 'tra-lai' | 'ghi-so' | 'bo-ghi-so', done: string, ask?: string) {
    if (!run) return;
    const needReason = verb === 'tra-lai' || verb === 'bo-ghi-so';
    if (needReason && !reason.trim()) { const e = { reason: 'Nhập lý do' }; setErrs(e); focusFirst(e); return; }
    if (ask && !window.confirm(ask)) return;
    setBusy(true); setError(null); setErrs({});
    try {
      await api.post<Run>(`${M}/bang-luong/${run.id}/${verb}`, { version: run.version, ...(needReason ? { reason: reason.trim() } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'bang-luong'] });
      setReason('');
      onChanged(`${done} bảng lương ${run.period} — ${run.branchCode}`);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const st = run?.status;
  const canDuyet = can(P.blDuyet);
  const needReasonBox = (draft && can(P.blHuy)) || ((st === 'submitted' || st === 'approved') && canDuyet) || (st === 'posted' && can(P.blBoDuyet));

  const lib = run?.params;
  // [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 kế toán trưởng chốt 2026-12-16: chỉ miễn thuế phần tiền làm thêm trả cao hơn giờ thường; bảng tính trước khi có cài đặt (không có params.otExempt) đã theo thư viện (đóng góp)
  const otFull = (lib?.otExempt ?? 'library') === 'library' && lib?.params?.TNCN_MIEN_LAM_THEM_BAN_DEM === 1;
  const tot = (run?.totals ?? {}) as Record<string, number>;
  type Line = NonNullable<Run['lines']>[number];
  /** Dòng nhóm lương bảo mật (người xem không có quyền) — không có số, không có ô nhập. */
  const hidden = (l: Line, k: number) => l.masked || !rows[k] || !l.result;
  const lineErrs = (k: number) => Object.entries(errs).filter(([f]) => f.startsWith(`lines[${k}].`)).map(([, m]) => m);
  const kq = (key: string, ten: string, titleTh: string, of: (r: NonNullable<Line['result']>) => number, cong: number): CotDong<Line> => ({
    key, ten, title: titleTh, so: true, cong: money(cong),
    o: (l, k) => (hidden(l, k) ? '' : key === 'net' ? <span data-field={`lines[${k}].net`}>{money(of(l.result!))}</span> : money(of(l.result!))),
  });
  const cotLuong: CotDong<Line>[] = [
    { key: 'code', ten: 'Mã NV', title: 'Mã nhân viên', o: (l) => l.employeeCode, cong: 'Cộng' },
    { key: 'name', ten: 'Họ tên', o: (l, k) => (hidden(l, k) ? <>{l.employeeName} <span className="muted">· Nhóm lương bảo mật — không hiện số</span></> : l.employeeName), cong: `${tot.count ?? 0} người` },
    ...COLS.map((c): CotDong<Line> => ({
      key: c.key, ten: c.label, title: c.title,
      o: (l, k) => (hidden(l, k) ? '' : <div data-field={`lines[${k}].${c.key === 'otWeekday' || c.key === 'otWeekend' || c.key === 'otHoliday' ? 'otHours' : c.key}`}>
        <input className={`input${cellErr(k, c.key) || (c.key.startsWith('ot') && c.key !== 'otNightHours' && cellErr(k, 'otHours')) ? ' o-loi' : ''}`} style={{ width: 64 }}
          inputMode="decimal" value={rows[k]![c.key]} disabled={!editable || fromTs} onChange={(e) => setCell(k, c.key, e.target.value)} title={fromTs ? `${c.title} — lấy từ bảng công đã chốt` : c.title} />
      </div>),
    })),
    ...QUICK_ITEMS.map((qi): CotDong<Line> => ({
      key: qi.code, ten: qi.label, title: `${qi.label} (đồng)`,
      o: (l, k) => (hidden(l, k) ? '' : <input className="input" style={{ width: 100 }} inputMode="numeric" value={rows[k]!.quick[qi.code] ?? ''} disabled={!editable}
        onChange={(e) => setQuick(k, qi.code, e.target.value)} title={qi.label} />),
    })),
    ...DEDUCT.map((c): CotDong<Line> => ({
      key: c.key, ten: c.label, title: c.title,
      o: (l, k) => (hidden(l, k) ? '' : <div data-field={`lines[${k}].${c.key}`}><input className={`input${cellErr(k, c.key) ? ' o-loi' : ''}`} style={{ width: 100 }} inputMode="numeric"
        value={rows[k]![c.key]} disabled={!editable} onChange={(e) => setCell(k, c.key, e.target.value)} title={c.title} /></div>),
    })),
    kq('gross', 'Tổng TN', 'Tổng thu nhập', (r) => r.gross, tot.gross ?? 0),
    kq('employeeIns', 'BH NLĐ', 'BHXH + BHYT + BHTN người lao động', (r) => r.employeeIns.total, tot.employeeIns ?? 0),
    kq('unionFee', 'Đoàn phí', 'Đoàn phí', (r) => r.unionFee, tot.unionFee ?? 0),
    kq('pit', 'Thuế', 'Thuế TNCN khấu trừ', (r) => r.pit, tot.pit ?? 0),
    kq('net', 'Thực lĩnh', 'Thực lĩnh', (r) => r.net, tot.net ?? 0),
    kq('transfer', 'Chuyển khoản', 'Chuyển khoản = thực lĩnh − tạm ứng', (r) => r.transfer, tot.transfer ?? 0),
  ];
  /** Dòng truy lĩnh / truy thu: k = vị trí nhân viên, j = vị trí dòng của nhân viên (khớp lines[k].adjustments.{j} của máy chủ). */
  type AdjRow = { l: Line; k: number; j: number; a: AdjEdit };
  const adjRows: AdjRow[] = (run?.lines ?? []).flatMap((l, k) => (rows[k]?.adj ?? []).map((a, j) => ({ l, k, j, a })));
  const at = (x: AdjRow, f: string) => `lines[${x.k}].adjustments.${x.j}.${f}`;
  const cotTruyLinh: CotDong<AdjRow>[] = [
    { key: 'who', ten: 'Nhân viên', o: (x) => `${x.l.employeeCode} ${x.l.employeeName}` },
    { key: 'originPeriod', ten: 'Kỳ gốc', title: 'Tháng của bảng lương sai (đã ghi sổ / đã chi)', o: (x) => <div data-field={at(x, 'originPeriod')}><input type="month" className={`input${errs[at(x, 'originPeriod')] ? ' o-loi' : ''}`} value={x.a.originPeriod} disabled={!editable}
      max={run?.period} onChange={(e) => setAdj(x.k, x.j, { originPeriod: e.target.value })} title={errs[at(x, 'originPeriod')] ?? 'Kỳ gốc (tháng của bảng lương đã khoá)'} /></div> },
    { key: 'amount', ten: 'Số tiền', title: 'Dương = truy lĩnh, âm = truy thu (đồng)', o: (x) => <div data-field={at(x, 'amount')}><input className={`input${errs[at(x, 'amount')] ? ' o-loi' : ''}`} style={{ width: 120 }} inputMode="numeric" value={x.a.amount} disabled={!editable}
      onChange={(e) => setAdj(x.k, x.j, { amount: e.target.value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '') })} title={errs[at(x, 'amount')] ?? 'Dương = truy lĩnh, âm = truy thu'} /></div> },
    { key: 'reason', ten: 'Lý do', rong: 220, o: (x) => <div data-field={at(x, 'reason')}><input className={`input${errs[at(x, 'reason')] ? ' o-loi' : ''}`} value={x.a.reason} maxLength={200} disabled={!editable}
      onChange={(e) => setAdj(x.k, x.j, { reason: e.target.value })} title={errs[at(x, 'reason')] ?? 'Lý do (in trên bảng lương, phiếu lương)'} /></div> },
    { key: 'insBase', ten: 'Lương đóng BH', title: 'Phần lương đóng BH tăng — truy đóng BH theo bảng gốc', o: (x) => <div data-field={at(x, 'insBase')} style={{ textAlign: 'center' }}><input type="checkbox" checked={x.a.insBase} disabled={!editable}
      onChange={(e) => setAdj(x.k, x.j, { insBase: e.target.checked })} title={errs[at(x, 'insBase')] ?? 'Thuộc lương đóng BH: truy đóng theo bảng gốc'} />
      {errs[at(x, 'insBase')] && <div className="o-loi-chu" role="alert">{errs[at(x, 'insBase')]}</div>}</div> },
    { key: 'back', ten: 'Truy đóng NLĐ', title: 'BH người lao động truy đóng (theo bảng gốc), đã gồm trong cột BH NLĐ', so: true, o: (x) => {
      const b = x.l.result?.backIns?.find((y) => y.period === x.a.originPeriod);
      return b ? money(b.employee.bhxh + b.employee.bhyt + b.employee.bhtn) : '';
    } },
    { key: 'xoa', ten: '', title: 'Bỏ dòng', an: !editable, o: (x) => <button type="button" className="btn btn-xs" onClick={() => dropAdj(x.k, x.j)} title="Bỏ dòng này (bấm Tính lại để lưu)">×</button> },
  ];
  const title = run ? `Bảng lương ${run.period} — ${run.branchCode} · ${RUN_STATUS[run.status]}` : 'Bảng lương';
  return (<>
    <Modal wide title={title} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy || !run} onClick={recompute} title="Lưu đầu vào và tính lại cả bảng với tham số thư viện, hồ sơ, hợp đồng hiện hành">Tính lại</button>}
      {editable && run && <button type="button" className="btn" disabled={busy} onClick={() => { setError(null); setNhap(nhapBangLuong(api, run, '/app/nhan-su/bang-luong')); }}
        title="Nhập công, làm thêm, năng suất, ăn ca, phụ cấp, tạm ứng, khoản trừ từ Excel (tệp mẫu có sẵn số đang có của bảng), rồi tính lại cả bảng">Nhập Excel</button>}
      {editable && <button type="button" className="btn" disabled={busy} title="Gửi duyệt: khoá bảng, không tính lại được cho tới khi bị trả lại"
        onClick={() => step('gui-duyet', 'Đã gửi duyệt', 'Gửi duyệt? Bảng bị khoá; muốn sửa phải nhờ người duyệt trả lại.')}>Gửi duyệt</button>}
      {st === 'submitted' && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Duyệt (người tính và người gửi duyệt không được duyệt)"
        onClick={() => step('duyet', 'Đã duyệt')}>{run?.approvalLevels === 2 && !run.approved1By ? 'Duyệt cấp 1' : 'Duyệt'}</button>}
      {(st === 'submitted' || st === 'approved') && canDuyet && <button type="button" className="btn" disabled={busy} title="Trả bảng về nháp để sửa (nhập lý do)"
        onClick={() => step('tra-lai', 'Đã trả lại')}>Trả lại</button>}
      {st === 'approved' && canDuyet && <button type="button" className="btn btn-primary" disabled={busy} title="Gửi chứng từ bảng lương vào sổ (Nợ chi phí / Có 334, 338x, 3335)"
        onClick={() => step('ghi-so', 'Đã ghi sổ', 'Ghi sổ bảng lương? Bút toán vào sổ ngay theo chế độ ghi sổ của đơn vị.')}>Ghi sổ</button>}
      {st === 'posted' && can(P.blBoDuyet) && <button type="button" className="btn" disabled={busy} title="Huỷ chứng từ trong sổ (đảo bút toán), bảng về nháp — chỉ khi chưa có phiếu chi / nộp"
        onClick={() => step('bo-ghi-so', 'Đã bỏ ghi sổ', 'Bỏ ghi sổ? Bút toán bảng lương bị đảo, bảng về nháp và phải duyệt lại.')}>Bỏ ghi sổ</button>}
      {draft && can(P.blHuy) && <button type="button" className="btn" disabled={busy} onClick={cancel} title="Huỷ bảng nháp (giữ lại, không xoá)">Huỷ bảng</button>}
      {run && (run.lines ?? []).length > 0 && <>
        <button type="button" className="btn" disabled={busy} title="In Bảng thanh toán tiền lương mẫu 02-LĐTL có cột ký nhận (theo số đã lưu; bảng chưa duyệt in kèm dòng BẢN TÍNH THỬ)"
          onClick={() => inBangLuong(run, donVi)}>In 02-LĐTL</button>
        <button type="button" className="btn" disabled={busy} title="In phiếu lương từng người, mỗi người một trang — chọn Lưu PDF trong hộp in để gửi riêng từng nhân viên"
          onClick={() => inPhieuLuong(run, donVi)}>In phiếu lương</button>
      </>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {run && <div className="alert alert-warn" role="note">
          {draft ? 'Nháp — chưa duyệt, chưa ghi sổ.' : st === 'submitted' ? `Chờ duyệt${run.approvalLevels === 2 ? (run.approved1By ? ' cấp 2 (đã duyệt cấp 1)' : ' cấp 1 / 2') : ''} — bảng đã khoá.`
            : st === 'approved' ? 'Đã duyệt — chờ ghi sổ.' : st === 'posted' ? `Đã ghi sổ (chứng từ ${run.docNo ?? ''}, phiên bản ${run.ledgerVersion ?? 1}) — chi lương, nộp BH / thuế ở NSU05.`
            : st === 'paid' ? `Đã chi đủ lương (chứng từ ${run.docNo ?? ''}).` : ''}{' '} Tham số pháp lý: thư viện {lib?.library} {lib?.libraryVersion ? `bản ${lib.libraryVersion}` : ''} tại ngày {lib?.at}, <b>chưa được kế toán trưởng xác nhận</b>.
          Miễn thuế tiền làm thêm, làm đêm: {otFull ? 'miễn toàn bộ (theo thư viện)' : 'chỉ phần trả cao hơn giờ thường'} (cài đặt NSU09).
        </div>}
        {run && (fromTs
          ? <div className="muted" role="note">Công chuẩn, công, làm thêm, giờ đêm lấy từ bảng công đã chốt (NSU06). Muốn sửa: mở lại công, sửa, chốt rồi bấm Tính lại.</div>
          : draft && <div className="muted" role="note">Công nhập tay. Kỳ có bảng công (NSU06) thì phải chốt công rồi Tính lại mới gửi duyệt được.</div>)}
        {run?.status === 'cancelled' && <div className="alert" role="note">Đã huỷ{run.cancelledReason ? `: ${run.cancelledReason}` : ''}.</div>}
        {draft && run?.returnedReason && <div className="alert" role="note">Bị trả lại / bỏ ghi sổ: {run.returnedReason}</div>}
        {run && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="standardDays"><Field label="Công chuẩn (ngày)" hint={H.standardDays}>
            <input className={`input${errs.standardDays ? ' o-loi' : ''}`} inputMode="decimal" value={std} disabled={!editable || fromTs} onChange={(e) => setStd(e.target.value.replace(/[^\d.]/g, ''))} title="Công chuẩn của kỳ" />
          </Field>{errs.standardDays && <div className="o-loi-chu" role="alert">{errs.standardDays}</div>}</div>
          {policy && <div className="muted" style={{ gridColumn: 'span 3' }} title="Chính sách đơn vị nhập khi lập bảng">
            Chính sách đơn vị: đoàn phí {policy.unionFeePct}% (trần {policy.unionFeeCapPctOfBaseRef}% lương cơ sở) · mốc BH {policy.noContribDays} ngày ·
            miễn ăn ca {policy.mealExemptMax === null ? 'không' : `${money(policy.mealExemptMax)} đ`} · thu hồi tối đa {policy.recoveryMaxPct}% · trần làm thêm năm {policy.otYearCap ?? 200} giờ
          </div>}
        </div>}
        {run && <div style={{ minWidth: 0 }}>
          <div style={{ overflowX: 'auto' }}><div style={{ width: 'max-content', minWidth: '100%' }}><BangDong<Line> rows={run.lines ?? []} rowKey={(l) => String(l.id)} cot={cotLuong} trong="Chưa có nhân viên"
            rowClass={(l, k) => (!hidden(l, k) && lineErrs(k).length ? 'ct-loi' : undefined)}
            rowTitle={(l) => {
              const k = (run.lines ?? []).indexOf(l);
              return hidden(l, k) ? 'Nhóm lương bảo mật — cần quyền xem lương bảo mật' : [...lineErrs(k), ...l.warnings.map((w) => w.title)].join('\n') || undefined;
            }} /></div></div>
          <div className="muted" style={{ marginTop: 4 }}>Chi phí doanh nghiệp {money(tot.employerCost ?? 0)} (gồm phần doanh nghiệp đóng {money(tot.employerIns ?? 0)})</div>
          {(run.costSplits ?? []).length > 0 && <div style={{ marginTop: 12 }}>
            <h3 style={{ margin: 0 }} title="Ghi sổ bảng lương tháng gửi kèm cặp phiếu: tại chi nhánh này chuyển chi phí đi, tại cửa hàng được hỗ trợ nhận chi phí về (theo giờ làm ngày HT)">Chi phí chuyển sang cửa hàng được hỗ trợ</h3>
            <BangDong<NonNullable<Run['costSplits']>[number]> rows={run.costSplits!} rowKey={(c) => `${c.employeeCode}-${c.toBranch}`} nhanCong="Cộng (các dòng nhìn thấy)" cot={[
              { key: 'code', ten: 'Mã NV', o: (c) => c.employeeCode },
              { key: 'name', ten: 'Họ tên', o: (c) => c.employeeName },
              { key: 'to', ten: 'Cửa hàng nhận', o: (c) => c.toBranch },
              { key: 'hours', ten: 'Giờ hỗ trợ / tổng giờ', title: 'Giờ làm ở cửa hàng nhận / tổng giờ làm trong kỳ', so: true, o: (c) => `${c.hours} / ${c.totalHours}` },
              { key: 'cost', ten: 'Chi phí lương', title: 'Tổng thu nhập + BH, KPCĐ doanh nghiệp đóng', so: true, o: (c) => money(c.cost) },
              { key: 'amount', ten: 'Số chuyển', so: true, o: (c) => money(c.amount), cong: money(run.costSplits!.reduce((a, c) => a + c.amount, 0)) },
              { key: 'ins', ten: t('nhan-su:cost_split.insurance'), so: true, o: (c) => money(c.insAmount), cong: money(run.costSplits!.reduce((a, c) => a + c.insAmount, 0)) },
            ]} />
          </div>}
          {(run.costSplitWarnings ?? []).map((w) => <div key={w} className="muted">⚠ {w}</div>)}
          {editable && <div className="muted">Đổi số rồi bấm <b>Tính lại</b>: máy chủ tính lại cả bảng. Lương, phụ cấp, đóng bảo hiểm lấy từ hợp đồng; đoàn viên, cư trú, người phụ thuộc lấy từ hồ sơ.</div>}
        </div>}
        {run && (editable || rows.some((r) => r?.adj.length)) && <div data-field="adjustments" style={{ display: 'grid', gap: 6, minWidth: 0 }}>
          <h3 style={{ margin: 0 }}>Truy lĩnh / truy thu cho bảng lương đã khoá <span className="muted" style={{ cursor: 'help' }} title={H.adjustments}>?</span></h3>
          {adjRows.length > 0 && <div style={{ minWidth: 0, overflowX: 'auto' }}>
            <BangDong<AdjRow> rows={adjRows} rowKey={(x) => `${x.l.id}-${x.j}`} cot={cotTruyLinh} rongToiThieu={760} />
          </div>}
          {editable && <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select className="input" style={{ maxWidth: 320 }} value={adjWho} onChange={(e) => setAdjWho(e.target.value)} title="Nhân viên cần truy lĩnh / truy thu">
              <option value="">— Chọn nhân viên —</option>
              {(run.lines ?? []).filter((l) => !l.masked).map((l) => <option key={l.id} value={l.employeeId}>{l.employeeCode} {l.employeeName}</option>)}
            </select>
            <button type="button" className="btn" disabled={!adjWho} onClick={addAdj} title="Thêm một dòng truy lĩnh / truy thu cho nhân viên đã chọn">Thêm dòng</button>
            <span className="muted">Nhập xong bấm <b>Tính lại</b>.</span>
          </div>}
        </div>}
        {needReasonBox && <div data-field="reason" style={{ maxWidth: 480 }}><Field label={draft ? 'Lý do huỷ bảng' : st === 'posted' ? 'Lý do bỏ ghi sổ' : 'Lý do trả lại'} hint={draft ? H.reasonCancel : st === 'posted' ? H.reasonUnpost : H.reasonReturn}>
          <input className={`input${errs.reason ? ' o-loi' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do (bắt buộc khi huỷ, trả lại, bỏ ghi sổ)" />
        </Field>{errs.reason && <div className="o-loi-chu" role="alert">{errs.reason}</div>}</div>}
      </div>
    </Modal>
    {nhap && <NhapExcel loai={nhap} onClose={() => { setNhap(null); void q.refetch(); }} />}
  </>);
}
