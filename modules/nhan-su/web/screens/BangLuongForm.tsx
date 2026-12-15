/**
 * Form bảng lương NSU04 (PHASE-044 B2): nhập đầu vào kỳ từng nhân viên (công, làm thêm, làm đêm, khoản khoán, tạm ứng, thu hồi, trừ khác),
 * tính lại cả bảng ở máy chủ, huỷ bảng nháp. Tính thử: chưa ghi sổ, chưa duyệt. Bộ tính và tham số ở máy chủ — màn chỉ báo trước điều biết chắc
 * (công hưởng lương vượt công chuẩn, số âm) và tô đúng ô theo lỗi `lines[k].<ô>` của máy chủ.
 */
// [2026-12-09 12:00 PM khanhtd] PHASE-044 — B2 (S044-4): form nhập công, tính lại, huỷ bảng lương tính thử (đóng góp)
// [2026-12-11 04:40 PM khanhtd] PHASE-044 — B4: gửi duyệt, duyệt, trả lại, ghi sổ, bỏ ghi sổ theo trạng thái; che dòng nhóm lương bảo mật (đóng góp)
// [2026-12-12 01:30 PM khanhtd] PHASE-044 — B6: công lấy từ bảng công đã chốt thì khoá ô công / làm thêm / giờ đêm và công chuẩn (đóng góp)
import { useEffect, useState } from 'react';
// [2026-12-12 09:16 PM Nguyễn Văn Thủy] UIKIT-NHAN-SU — đổi gói chuyển tiếp @ketoan/ui-kit sang @ketoan/ui-kit: Dockerfile web không chép packages/ui-kit-chuyen-tiep nên build web hỏng (đóng góp)
import { ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, P, QUICK_ITEMS, RUN_STATUS, fieldErrors, focusFirst, money, type LineInput, type PayItem, type Policy, type Run } from '../lib';

type NumKey = 'paidDays' | 'unpaidDays' | 'otWeekday' | 'otWeekend' | 'otHoliday' | 'nightHours' | 'otNightHours' | 'advance' | 'recovery' | 'otherDeductions';
/** Một dòng đang sửa: ô số giữ chuỗi để gõ dở được; khoản nhập nhanh tách thành ô riêng, khoản khác giữ nguyên. */
type Edit = Record<NumKey, string> & { employeeId: string; holidayDays: number; quick: Record<string, string>; other: PayItem[] };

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
  other: l.items.filter((i) => !QUICK.has(i.code)),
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
});

export function BangLuongForm({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'bang-luong', 'mot', id], queryFn: () => api.get<Run>(`${M}/bang-luong/${id}`) });
  const run = q.data;
  const [rows, setRows] = useState<(Edit | null)[]>([]);
  const [std, setStd] = useState('');
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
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

  /** Báo trước khi bấm: công vượt công chuẩn, công chuẩn sai. Luật còn lại (trần làm thêm, thu hồi, thực lĩnh âm) máy chủ kiểm. */
  function precheck() {
    const e: Record<string, string> = {};
    const d = Number(std);
    if (!(d > 0 && d <= 31)) e.standardDays = 'Công chuẩn từ 1 đến 31 ngày';
    if (fromTs) return e;
    rows.forEach((r, k) => { if (r && Number(r.paidDays || 0) > d + r.holidayDays) e[`lines[${k}].paidDays`] = `Công hưởng lương vượt công chuẩn${r.holidayDays ? ' + ngày lễ' : ''} (${d + r.holidayDays})`; });
    return e;
  }
  async function recompute() {
    if (!run || !policy) return;
    const pre = precheck();
    setErrs(pre); setError(null);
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
  const otFull = lib?.params?.TNCN_MIEN_LAM_THEM_BAN_DEM === 1;
  const tot = (run?.totals ?? {}) as Record<string, number>;
  const title = run ? `Bảng lương ${run.period} — ${run.branchCode} · ${RUN_STATUS[run.status]}` : 'Bảng lương';
  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy || !run} onClick={recompute} title="Lưu đầu vào và tính lại cả bảng với tham số thư viện, hồ sơ, hợp đồng hiện hành">Tính lại</button>}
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
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={q.error ? errorText(q.error) : error} />
        {run && <div className="alert alert-warn" role="note">
          {draft ? 'Nháp — chưa duyệt, chưa ghi sổ.' : st === 'submitted' ? `Chờ duyệt${run.approvalLevels === 2 ? (run.approved1By ? ' cấp 2 (đã duyệt cấp 1)' : ' cấp 1 / 2') : ''} — bảng đã khoá.`
            : st === 'approved' ? 'Đã duyệt — chờ ghi sổ.' : st === 'posted' ? `Đã ghi sổ (chứng từ ${run.docNo ?? ''}, phiên bản ${run.ledgerVersion ?? 1}) — chi lương, nộp BH / thuế ở NSU05.`
            : st === 'paid' ? `Đã chi đủ lương (chứng từ ${run.docNo ?? ''}).` : ''}{' '} Tham số pháp lý: thư viện {lib?.library} {lib?.libraryVersion ? `bản ${lib.libraryVersion}` : ''} tại ngày {lib?.at}, <b>chưa được kế toán trưởng xác nhận</b>.
          Miễn thuế tiền làm thêm, làm đêm: {otFull ? 'miễn toàn bộ (theo thư viện)' : 'chỉ phần trả cao hơn giờ thường'} — câu Q044-6 đang chờ kế toán trưởng.
        </div>}
        {run && (fromTs
          ? <div className="muted" role="note">Công chuẩn, công, làm thêm, giờ đêm lấy từ bảng công đã chốt (NSU06). Muốn sửa: mở lại công, sửa, chốt rồi bấm Tính lại.</div>
          : draft && <div className="muted" role="note">Công nhập tay. Kỳ có bảng công (NSU06) thì phải chốt công rồi Tính lại mới gửi duyệt được.</div>)}
        {run?.status === 'cancelled' && <div className="alert" role="note">Đã huỷ{run.cancelledReason ? `: ${run.cancelledReason}` : ''}.</div>}
        {draft && run?.returnedReason && <div className="alert" role="note">Bị trả lại / bỏ ghi sổ: {run.returnedReason}</div>}
        {run && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="standardDays"><Field label="Công chuẩn (ngày)">
            <input className={`input${errs.standardDays ? ' is-invalid' : ''}`} inputMode="decimal" value={std} disabled={!editable || fromTs} onChange={(e) => setStd(e.target.value.replace(/[^\d.]/g, ''))} title="Công chuẩn của kỳ" />
          </Field>{errs.standardDays && <div className="field-error" role="alert">{errs.standardDays}</div>}</div>
          {policy && <div className="muted" style={{ gridColumn: 'span 3' }} title="Chính sách đơn vị nhập khi lập bảng">
            Chính sách đơn vị: đoàn phí {policy.unionFeePct}% (trần {policy.unionFeeCapPctOfBaseRef}% lương cơ sở) · mốc BH {policy.noContribDays} ngày ·
            miễn ăn ca {policy.mealExemptMax === null ? 'không' : `${money(policy.mealExemptMax)} đ`} · thu hồi tối đa {policy.recoveryMaxPct}% · trần làm thêm năm {policy.otYearCap ?? 200} giờ
          </div>}
        </div>}
        {run && <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <table className="grid full">
            <thead><tr>
              <th title="Mã nhân viên">Mã NV</th><th>Họ tên</th>
              {COLS.map((c) => <th key={c.key} title={c.title}>{c.label}</th>)}
              {QUICK_ITEMS.map((qi) => <th key={qi.code} title={`${qi.label} (đồng)`}>{qi.label}</th>)}
              {DEDUCT.map((c) => <th key={c.key} title={c.title}>{c.label}</th>)}
              <th title="Tổng thu nhập">Tổng TN</th><th title="BHXH + BHYT + BHTN người lao động">BH NLĐ</th><th title="Đoàn phí">Đoàn phí</th>
              <th title="Thuế TNCN khấu trừ">Thuế</th><th title="Thực lĩnh">Thực lĩnh</th><th title="Chuyển khoản = thực lĩnh − tạm ứng">Chuyển khoản</th>
            </tr></thead>
            <tbody>
              {(run.lines ?? []).map((l, k) => {
                const r = rows[k];
                if (l.masked || !r || !l.result) {
                  return (
                    <tr key={l.id} title="Nhóm lương bảo mật — cần quyền xem lương bảo mật">
                      <td>{l.employeeCode}</td><td>{l.employeeName}</td>
                      <td colSpan={COLS.length + QUICK_ITEMS.length + DEDUCT.length + 6} className="muted">Nhóm lương bảo mật — không hiện số</td>
                    </tr>
                  );
                }
                const lineErr = Object.entries(errs).filter(([f]) => f.startsWith(`lines[${k}].`)).map(([, m]) => m);
                return (
                  <tr key={l.id} className={lineErr.length ? 'row-warn' : ''} title={[...lineErr, ...l.warnings.map((w) => w.title)].join('\n') || undefined}>
                    <td>{l.employeeCode}</td><td>{l.employeeName}</td>
                    {[...COLS].map((c) => (
                      <td key={c.key} data-field={`lines[${k}].${c.key === 'otWeekday' || c.key === 'otWeekend' || c.key === 'otHoliday' ? 'otHours' : c.key}`}>
                        <input className={`input${cellErr(k, c.key) || (c.key.startsWith('ot') && c.key !== 'otNightHours' && cellErr(k, 'otHours')) ? ' is-invalid' : ''}`} style={{ width: 64 }}
                          inputMode="decimal" value={r[c.key]} disabled={!editable || fromTs} onChange={(e) => setCell(k, c.key, e.target.value)} title={fromTs ? `${c.title} — lấy từ bảng công đã chốt` : c.title} />
                      </td>
                    ))}
                    {QUICK_ITEMS.map((qi) => (
                      <td key={qi.code}><input className="input" style={{ width: 100 }} inputMode="numeric" value={r.quick[qi.code] ?? ''} disabled={!editable}
                        onChange={(e) => setQuick(k, qi.code, e.target.value)} title={qi.label} /></td>
                    ))}
                    {DEDUCT.map((c) => (
                      <td key={c.key} data-field={`lines[${k}].${c.key}`}><input className={`input${cellErr(k, c.key) ? ' is-invalid' : ''}`} style={{ width: 100 }} inputMode="numeric"
                        value={r[c.key]} disabled={!editable} onChange={(e) => setCell(k, c.key, e.target.value)} title={c.title} /></td>
                    ))}
                    <td className="num">{money(l.result.gross)}</td><td className="num">{money(l.result.employeeIns.total)}</td><td className="num">{money(l.result.unionFee)}</td>
                    <td className="num">{money(l.result.pit)}</td><td className="num" data-field={`lines[${k}].net`}>{money(l.result.net)}</td><td className="num">{money(l.result.transfer)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr>
              <td colSpan={2 + COLS.length + QUICK_ITEMS.length + DEDUCT.length}><b>Cộng {tot.count ?? 0} người</b> · chi phí doanh nghiệp {money(tot.employerCost ?? 0)} (gồm phần doanh nghiệp đóng {money(tot.employerIns ?? 0)})</td>
              <td className="num">{money(tot.gross ?? 0)}</td><td className="num">{money(tot.employeeIns ?? 0)}</td><td className="num">{money(tot.unionFee ?? 0)}</td>
              <td className="num">{money(tot.pit ?? 0)}</td><td className="num">{money(tot.net ?? 0)}</td><td className="num">{money(tot.transfer ?? 0)}</td>
            </tr></tfoot>
          </table>
          {editable && <div className="muted">Đổi số rồi bấm <b>Tính lại</b>: máy chủ tính lại cả bảng. Lương, phụ cấp, đóng bảo hiểm lấy từ hợp đồng; đoàn viên, cư trú, người phụ thuộc lấy từ hồ sơ.</div>}
        </div>}
        {needReasonBox && <div data-field="reason" style={{ maxWidth: 480 }}><Field label={draft ? 'Lý do huỷ bảng' : st === 'posted' ? 'Lý do bỏ ghi sổ' : 'Lý do trả lại'}>
          <input className={`input${errs.reason ? ' is-invalid' : ''}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do (bắt buộc khi huỷ, trả lại, bỏ ghi sổ)" />
        </Field>{errs.reason && <div className="field-error" role="alert">{errs.reason}</div>}</div>}
      </div>
    </Modal>
  );
}
