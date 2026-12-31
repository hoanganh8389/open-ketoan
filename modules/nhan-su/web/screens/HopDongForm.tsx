/**
 * Form hợp đồng lao động NSU03 (PHASE-044 B1): lập / sửa bản nháp, duyệt (kế toán trưởng), huỷ bản nháp, chấm dứt hợp đồng đang hiệu lực.
 * Hợp đồng đã duyệt không sửa — lập hợp đồng mới. Luật (lương tối thiểu vùng, thời hạn thử việc, xác định thời hạn, chồng thời gian) kiểm ở máy chủ
 * theo thư viện tham số pháp lý; màn chỉ báo trước những gì biết chắc (thiếu ô, ngày ngược).
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): form hợp đồng lao động (đóng góp)
// [2026-12-09 11:50 AM khanhtd] PHASE-044 — B2 (S044-4): ô phụ cấp tính đóng BHXH (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useCan, useKhoaQuyen, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { C_STATUS, KIND, LEVEL, M, P, fieldErrors, focusFirst, money, type Contract, type DanhMuc, type Employee, type Finding, type Kind } from '../lib';

/** Giải thích dấu ? cạnh nhãn từng ô (mỗi ý một dòng). Chỉ ghi điều máy chủ / tài liệu NSU03 thật sự làm. */
const dong = (...s: string[]) => s.join('\n');
const GT = {
  employeeId: dong(
    'Nhân viên ký hợp đồng; danh sách chỉ có hồ sơ đang dùng (NSU02).',
    'Vùng lương tối thiểu lấy từ hồ sơ nhân viên này để kiểm lương cơ bản.',
    'Lưu nháp rồi không đổi nhân viên được; chọn nhầm thì huỷ nháp, lập lại. Hồ sơ đã ngừng dùng thì không duyệt được hợp đồng.',
  ),
  contractNo: dong(
    'Số hợp đồng theo cách đánh số của đơn vị.',
    'Không trùng với hợp đồng khác trong đơn vị (kể cả hợp đồng đã huỷ, đã chấm dứt).',
  ),
  kind: dong(
    'Thử việc: cần mức công việc và ngày kết thúc.',
    'Xác định thời hạn: cần ngày kết thúc, không quá số tháng tối đa ở thư viện tham số pháp lý (tài liệu NSU03: 36 tháng). Đã ký hai hợp đồng xác định thời hạn thì hợp đồng tiếp theo phải là không xác định thời hạn.',
    'Không xác định thời hạn: không có ngày kết thúc.',
    'Loại hợp đồng còn quyết định thời hạn báo trước khi nhân viên xin nghỉ (NSU12).',
  ),
  probationLevel: dong(
    'Mức công việc quyết định thời hạn thử việc tối đa; mức đọc ở thư viện tham số pháp lý tại ngày bắt đầu.',
    'Mức "Công việc khác" đếm theo ngày làm việc; các mức còn lại đếm theo ngày lịch.',
    'Ngày kết thúc vượt thời hạn tối đa thì không lưu, không duyệt được.',
  ),
  startDate: dong(
    'Ngày hợp đồng bắt đầu hiệu lực.',
    'Máy lấy lương tối thiểu vùng, thời hạn thử việc, thời hạn tối đa theo tham số pháp lý tại ngày này.',
    'Không chồng thời gian với hợp đồng đang hiệu lực khác của cùng nhân viên.',
    'Bảng công, bảng lương chỉ tính nhân viên có hợp đồng đã duyệt phủ kỳ; vào giữa tháng thì tính từ ngày này.',
  ),
  endDate: dong(
    'Bắt buộc với thử việc và xác định thời hạn; không trước ngày bắt đầu.',
    'Thử việc: không quá thời hạn của mức công việc. Xác định thời hạn: không quá số tháng tối đa (máy báo ngày kết thúc muộn nhất).',
    'Còn 30 ngày là hết hạn thì hợp đồng có nhắc.',
    'Hợp đồng dưới 3 tháng: thuế TNCN khấu trừ 10% (NSU11).',
  ),
  baseSalary: dong(
    'Lương tháng theo hợp đồng (đồng), lớn hơn 0.',
    'Không thấp hơn lương tối thiểu của vùng (ô Vùng ở hồ sơ NSU02) tại ngày bắt đầu; máy kiểm khi lưu và kiểm lại khi duyệt. Mức từng vùng đọc ở Kho thư viện (HT14).',
    'Bảng lương: tiền lương = lương cơ bản / công chuẩn × công hưởng lương. Cộng phụ cấp tính đóng BHXH thành lương đóng bảo hiểm (có trần) và căn cứ đơn giá giờ làm thêm.',
    'Quyết toán nghỉ việc (NSU12) cũng tính tiền phép, bồi thường theo lương này.',
  ),
  insAllowance: dong(
    'Phụ cấp chức vụ, trách nhiệm… ghi trong hợp đồng, có tính đóng BHXH (đồng / tháng); không có thì để 0.',
    'Bảng lương trả theo công như lương cơ bản (dòng "Phụ cấp tính đóng BHXH", chịu thuế), cộng vào lương đóng bảo hiểm và đơn giá giờ làm thêm.',
  ),
  // [2026-12-18 03:20 PM khanhtd] PHASE-044 — G20 / NT-NS-014: kiểu lương gross / net, lương đóng BH của HĐ net (đóng góp)
  salaryType: dong(
    'Gross (mặc định): lương ghi trên hợp đồng là lương trước BH, thuế — bảng lương trừ BH người lao động và thuế TNCN.',
    'Net: lương ghi trên hợp đồng là số thực nhận sau BH người lao động và thuế. Mỗi kỳ bảng lương quy đổi ra gross; doanh nghiệp chịu thay BH người lao động và thuế (dòng "Thuế TNCN, BH người lao động DN chịu thay").',
    'Làm thêm, thưởng, tiền phép quyết toán của người lương net cũng là số net, quy đổi cùng lương.',
  ),
  insSalary: dong(
    'Chỉ với hợp đồng lương net: lương đóng BHXH, BHYT, BHTN (số trước thuế, theo thang bảng lương đã đăng ký), đồng / tháng.',
    'Có đóng bảo hiểm thì bắt buộc, không thấp hơn lương tối thiểu vùng. Báo tăng / giảm BH (D02-LT) và bảng trích bảo hiểm dùng số này.',
  ),
  insured: dong(
    'Tích (mặc định): bảng lương trừ BHXH, BHYT, BHTN phần người lao động và tính phần doanh nghiệp, trên lương cơ bản + phụ cấp tính đóng BHXH (có trần).',
    'Bỏ tích với hợp đồng không thuộc diện đóng: dòng lương không có bảo hiểm.',
    'Tháng nghỉ không lương từ mốc ngày ở chính sách bảng lương (mặc định 14 ngày) trở lên thì không đóng — máy tự kiểm.',
  ),
  note: 'Ghi chú nội bộ của hợp đồng, chỉ xem ở đây; không in lên bảng lương.',
  endedOn: dong(
    'Ngày hợp đồng hết hiệu lực; không trước ngày bắt đầu.',
    'Sau ngày này nhân viên không còn vào bảng công, bảng lương theo hợp đồng này.',
    'Nghỉ việc có quyết toán (tiền phép, trợ cấp, bồi thường…) thì lập hồ sơ ở NSU12 — duyệt hồ sơ tự chấm dứt hợp đồng.',
  ),
  endReason: 'Bắt buộc. Lưu cùng hợp đồng, hiện ở dòng "Chấm dứt ngày … — lý do".',
  cancelReason: 'Bắt buộc. Bản nháp chuyển Đã huỷ, giữ lại để tra (không xoá); lý do hiện ở dòng "Lý do huỷ".',
};

export function HopDongForm({ contract, dm, onClose, onSaved }: { contract: Contract | null; dm: DanhMuc | undefined; onClose: () => void; onSaved: (c: Contract, msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const isNew = !contract;
  const draft = isNew || contract.status === 'draft';
  const editable = draft && can(P.hdLap);
  const { t } = useT();
  const [v, setV] = useState({
    employeeId: contract?.employeeId ?? '', contractNo: contract?.contractNo ?? '', kind: (contract?.kind ?? 'probation') as Kind,
    probationLevel: contract?.probationLevel ?? 'khac', startDate: contract?.startDate ?? dm?.today ?? '', endDate: contract?.endDate ?? '',
    baseSalary: contract ? String(contract.baseSalary) : '', insAllowance: contract ? String(contract.insAllowance ?? 0) : '0', insured: contract?.insured ?? (contract?.kind ?? 'probation') !== 'probation', note: contract?.note ?? '', // F1 (R35): form mới mặc định Thử việc → không đóng BH
    salaryType: (contract?.salaryType ?? 'gross') as 'gross' | 'net', insSalary: contract?.insSalary != null ? String(contract.insSalary) : '',
  });
  const [endedOn, setEndedOn] = useState(dm?.today ?? '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Finding[]>([]);
  const emps = useQuery({ queryKey: ['nhan-su', 'nhan-vien', 'chon'], enabled: editable,
    queryFn: () => api.get<{ items: Employee[] }>(`${M}/nhan-vien`, { active: 'true' }) });

  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));
  const msg = (f: string) => (errs[f] ? <div className="o-loi-chu" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' o-loi' : '');
  const fail = (e: unknown) => { const fe = fieldErrors(e); setError(errorText(e)); setErrs(fe); focusFirst(fe); };

  /** Báo trước khi bấm: những gì biết chắc mà không cần tham số pháp lý. */
  function precheck(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!v.employeeId) e.employeeId = 'Chưa chọn nhân viên';
    // [2026-12-18 12:23 PM khanhtd] PHASE-044 — G21 / NT-NS-011: hồ sơ cộng tác viên không lập HĐLĐ (đóng góp)
    else if ((emps.data?.items ?? []).find((x) => x.id === v.employeeId)?.kind === 'contractor') e.employeeId = 'Hồ sơ cộng tác viên / thuê ngoài — không lập HĐLĐ; trả tiền qua bảng chi cộng tác viên (NSU19)';
    if (!v.contractNo.trim()) e.contractNo = 'Thiếu số hợp đồng';
    if (!v.startDate) e.startDate = 'Thiếu ngày bắt đầu';
    if (v.kind !== 'indefinite' && !v.endDate) e.endDate = 'Hợp đồng thử việc / xác định thời hạn cần ngày kết thúc';
    if (v.endDate && v.startDate && v.endDate < v.startDate) e.endDate = 'Ngày kết thúc trước ngày bắt đầu';
    if (!(Number(v.baseSalary) > 0)) e.baseSalary = 'Lương cơ bản phải lớn hơn 0';
    if (v.salaryType === 'net' && v.insured && !(Number(v.insSalary) > 0)) e.insSalary = 'Hợp đồng lương net có đóng BH phải nhập lương đóng BH';
    // [2026-12-24 04:10 PM khanhtd] PHASE-044 — F1 (R35): hợp đồng thử việc riêng không đóng BH, khấu trừ 10% (đóng góp)
    if (v.kind === 'probation' && v.insured) e.insured = t('nhan-su:hd.prob_insured');
    return e;
  }
  async function save() {
    const pre = precheck();
    setError(null); setWarnings([]); setErrs(pre);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<{ contract: Contract; warnings: Finding[] }>(`${M}/hop-dong`, {
        ...(contract ? { id: contract.id, version: contract.version } : {}), ...v, contractNo: v.contractNo.trim(),
        probationLevel: v.kind === 'probation' ? v.probationLevel : null, endDate: v.kind === 'indefinite' ? null : v.endDate || null,
        baseSalary: Number(v.baseSalary), insAllowance: v.salaryType === 'net' ? 0 : Number(v.insAllowance || 0),
        insSalary: v.salaryType === 'net' && v.insSalary ? Number(v.insSalary) : null,
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      setWarnings(r.warnings);
      onSaved(r.contract, `Đã lưu bản nháp ${r.contract.contractNo}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function approve() {
    if (!contract || !window.confirm(`Duyệt hợp đồng ${contract.contractNo}? Đã duyệt thì không sửa được.`)) return;
    setBusy(true); setError(null); setErrs({});
    try {
      const c = await api.post<Contract>(`${M}/hop-dong/${contract.id}/duyet`, { version: contract.version });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onSaved(c, `Đã duyệt ${c.contractNo}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function cancelOrEnd() {
    if (!contract) return;
    const ending = contract.status === 'running';
    const pre: Record<string, string> = {};
    if (!reason.trim()) pre.reason = 'Nhập lý do';
    if (ending && !endedOn) pre.endedOn = 'Chấm dứt hợp đồng đang hiệu lực cần ngày chấm dứt';
    if (ending && endedOn && endedOn < contract.startDate) pre.endedOn = `Ngày chấm dứt trước ngày bắt đầu hợp đồng (${contract.startDate})`;
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    if (!window.confirm(ending ? `Chấm dứt hợp đồng ${contract.contractNo} từ ${endedOn}?` : `Huỷ bản nháp ${contract.contractNo}?`)) return;
    setBusy(true);
    try {
      const c = await api.post<Contract>(`${M}/hop-dong/${contract.id}/huy`, { version: contract.version, reason: reason.trim(), ...(ending ? { endedOn } : {}) });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onSaved(c, ending ? `Đã chấm dứt ${c.contractNo}` : `Đã huỷ ${c.contractNo}`);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const canEnd = !isNew && (contract.status === 'draft' || contract.status === 'running'); const khoaHuy = khoa(P.hdHuy); // [2026-12-29 08:25 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — trạng thái quyết định nút hiện, quyền chỉ khoá kèm lý do (đóng góp)
  const title = isNew ? 'Lập hợp đồng lao động' : `Hợp đồng ${contract.contractNo} — ${contract.employeeCode} ${contract.employeeName} · ${C_STATUS[contract.status]}`;
  return (
    <Modal wide title={title} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu bản nháp (máy chủ kiểm luật lao động)">Lưu nháp</button>}
      {!isNew && contract.status === 'draft' && <button type="button" className="btn btn-primary" disabled={(busy) || !!khoa(P.hdDuyet)} onClick={approve}
        title={khoa(P.hdDuyet) ?? "Kế toán trưởng duyệt — kiểm lại luật với tham số tại thời điểm duyệt"}>Duyệt</button>}
      {canEnd && <button type="button" className="btn" disabled={(busy) || !!khoaHuy} onClick={cancelOrEnd}
        title={khoaHuy ?? (contract.status === 'draft' ? 'Huỷ bản nháp (giữ lại, không xoá)' : 'Chấm dứt hợp đồng đang hiệu lực')}>{contract.status === 'draft' ? 'Huỷ nháp' : 'Chấm dứt'}</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        {warnings.length > 0 && <div className="alert alert-warn" role="status">{warnings.map((w) => <div key={w.code + (w.field ?? '')}>{w.title}</div>)}</div>}
        {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
        {!draft && <div className="alert" role="note">Hợp đồng đã duyệt không sửa được. Thay đổi điều khoản: lập hợp đồng mới.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="employeeId"><Field label="Nhân viên (bắt buộc)" hint={GT.employeeId}>
            {editable ? (
              <select className={`input${bad('employeeId')}`} name="employeeId" value={v.employeeId} disabled={!isNew} onChange={(e) => set('employeeId', e.target.value)} title="Nhân viên ký hợp đồng (hồ sơ đang dùng)">
                <option value="">— Chọn nhân viên —</option>
                {(emps.data?.items ?? []).map((e) => <option key={e.id} value={e.id}>{e.code} — {e.fullName}</option>)}
              </select>
            ) : <input className="input" disabled value={`${contract?.employeeCode ?? ''} — ${contract?.employeeName ?? ''}`} />}
          </Field>{msg('employeeId')}</div>
          <div data-field="contractNo"><Field label="Số hợp đồng (bắt buộc)" hint={GT.contractNo}>
            <input className={`input${bad('contractNo')}`} name="contractNo" value={v.contractNo} disabled={!editable} onChange={(e) => set('contractNo', e.target.value)} title="Số hợp đồng — không trùng trong đơn vị" />
          </Field>{msg('contractNo')}</div>
          <div data-field="kind"><Field label="Loại hợp đồng" hint={GT.kind}>
            <select className={`input${bad('kind')}`} name="kind" value={v.kind} disabled={!editable} onChange={(e) => { const k = e.target.value as Kind; setV((s) => ({ ...s, kind: k, insured: k === 'probation' ? false : s.kind === 'probation' ? true : s.insured })); }} title="Loại hợp đồng">
              {(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}
            </select>
          </Field>{msg('kind')}</div>
          {v.kind === 'probation' && <div data-field="probationLevel"><Field label="Mức công việc thử việc" hint={GT.probationLevel}>
            <select className={`input${bad('probationLevel')}`} name="probationLevel" value={v.probationLevel} disabled={!editable} onChange={(e) => set('probationLevel', e.target.value)} title="Mức công việc thử việc">
              {Object.entries(LEVEL).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </Field>{msg('probationLevel')}</div>}
          <div data-field="startDate"><Field label="Từ ngày (bắt buộc)" hint={GT.startDate}>
            <input className={`input${bad('startDate')}`} type="date" name="startDate" value={v.startDate} disabled={!editable} onChange={(e) => set('startDate', e.target.value)} title="Ngày bắt đầu" />
          </Field>{msg('startDate')}</div>
          {v.kind !== 'indefinite' && <div data-field="endDate"><Field label="Đến ngày (bắt buộc)" hint={GT.endDate}>
            <input className={`input${bad('endDate')}`} type="date" name="endDate" value={v.endDate} disabled={!editable} onChange={(e) => set('endDate', e.target.value)} title="Ngày kết thúc" />
          </Field>{msg('endDate')}</div>}
          <div data-field="salaryType"><Field label="Kiểu lương" hint={GT.salaryType}>
            <select className={`input${bad('salaryType')}`} name="salaryType" value={v.salaryType} disabled={!editable} onChange={(e) => set('salaryType', e.target.value as 'gross' | 'net')} title="Kiểu lương">
              <option value="gross">Gross — lương trước BH, thuế</option>
              <option value="net">Net — số thực nhận, DN chịu BH, thuế</option>
            </select>
          </Field>{msg('salaryType')}</div>
          <div data-field="baseSalary"><Field label={v.salaryType === 'net' ? 'Lương net thoả thuận / tháng (bắt buộc)' : 'Lương cơ bản tháng (bắt buộc)'} hint={v.baseSalary && Number(v.baseSalary) > 0 ? `${money(Number(v.baseSalary))} đ\n${GT.baseSalary}` : GT.baseSalary}>
            <input className={`input${bad('baseSalary')}`} inputMode="numeric" name="baseSalary" value={v.baseSalary} disabled={!editable} onChange={(e) => set('baseSalary', e.target.value.replace(/[^\d]/g, ''))} title="Lương cơ bản tháng (đồng)" />
          </Field>{msg('baseSalary')}</div>
          {v.salaryType === 'net' && <div data-field="insSalary"><Field label="Lương đóng BH (bắt buộc khi đóng BH)" hint={Number(v.insSalary) > 0 ? `${money(Number(v.insSalary))} đ / tháng\n${GT.insSalary}` : GT.insSalary}>
            <input className={`input${bad('insSalary')}`} inputMode="numeric" name="insSalary" value={v.insSalary} disabled={!editable} onChange={(e) => set('insSalary', e.target.value.replace(/[^\d]/g, ''))} title="Lương đóng BH (đồng / tháng)" />
          </Field>{msg('insSalary')}</div>}
          {v.salaryType !== 'net' && <div data-field="insAllowance"><Field label="Phụ cấp tính đóng BHXH" hint={Number(v.insAllowance) > 0 ? `${money(Number(v.insAllowance))} đ / tháng\n${GT.insAllowance}` : GT.insAllowance}>
            <input className={`input${bad('insAllowance')}`} inputMode="numeric" name="insAllowance" value={v.insAllowance} disabled={!editable} onChange={(e) => set('insAllowance', e.target.value.replace(/[^\d]/g, ''))} title="Phụ cấp tính đóng BHXH (đồng / tháng)" />
          </Field>{msg('insAllowance')}</div>}
          <div data-field="insured"><Field label="Tham gia bảo hiểm" hint={GT.insured}>
            <label><input type="checkbox" checked={v.insured} disabled={!editable || (v.kind === 'probation' && !v.insured)} onChange={(e) => set('insured', e.target.checked)} /> Đóng BHXH, BHYT, BHTN</label>
          </Field>{v.kind === 'probation' && <div className="muted">{t('nhan-su:hd.prob_note')}</div>}{msg('insured')}</div>
          <div><Field label="Ghi chú" hint={GT.note}>
            <input className="input" name="note" value={v.note} disabled={!editable} onChange={(e) => set('note', e.target.value)} title="Ghi chú" />
          </Field></div>
        </div>
        {!isNew && contract.endedOn && <div className="muted">Chấm dứt ngày {contract.endedOn}{contract.endedReason ? ` — ${contract.endedReason}` : ''}</div>}
        {!isNew && contract.status === 'cancelled' && contract.endedReason && <div className="muted">Lý do huỷ: {contract.endedReason}</div>}
        {canEnd && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px', borderTop: '1px solid var(--border, #ddd)', paddingTop: 10 }}>
            {contract.status === 'running' && <div data-field="endedOn"><Field label="Ngày chấm dứt" hint={GT.endedOn}>
              <input className={`input${bad('endedOn')}`} type="date" value={endedOn} onChange={(e) => setEndedOn(e.target.value)} title="Ngày chấm dứt hợp đồng" />
            </Field>{msg('endedOn')}</div>}
            <div data-field="reason" style={{ gridColumn: 'span 2' }}><Field label={contract.status === 'running' ? 'Lý do chấm dứt' : 'Lý do huỷ'} hint={contract.status === 'running' ? GT.endReason : GT.cancelReason}>
              <input className={`input${bad('reason')}`} value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do (bắt buộc)" />
            </Field>{msg('reason')}</div>
          </div>
        )}
      </div>
    </Modal>
  );
}
