/**
 * NSU09 Cài đặt nhân sự – lương (PHASE-044 B4–B5): số cấp duyệt bảng lương, cơ quan nhận khoản phải nộp, lý do khoản trừ lương, lý do chi / nộp.
 * Đọc GET /api/v1/m/nhan-su/cai-dat; ghi từng khoá qua đường cấu hình chung PUT /api/v1/settings/values/:key (quyền settings:write, có lịch sử).
 * Module không viết số tài khoản: lý do (mang cặp Nợ / Có) khai ở Lý do – tài khoản (ACC18); cơ quan nhận phải có sẵn ở danh mục đối tượng.
 */
// [2026-12-11 04:50 PM khanhtd] PHASE-044 — B4–B5: màn cài đặt nhân sự – lương (đóng góp)
// [2026-12-12 07:10 PM khanhtd] PHASE-044 — B7: ô hạn dùng phép tồn (MM-DD) (đóng góp)
// [2026-12-16 03:28 PM khanhtd] PHASE-044 — G05: khối Đơn vị BHXH (mã đơn vị, cơ quan nhận, chi nhánh nộp chung) (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useEffect, useState } from 'react';
import { ErrorBox, Field, PageHeader, errorText, useApi, useCan, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { M, SETTING_GROUPS, type Settings } from '../lib';
import { DonViBhxhPanel } from './DonViBhxhForm';
import { DotTraLuongPanel } from './DotTraLuongForm';
import { VungLuongPanel } from './VungLuongForm';
import { ChucVuPanel } from './ChucVuForm'; // [2026-12-22 10:12 AM khanhtd] PHASE-044 — NT-NS-017: khối Chức vụ (đóng góp)

const asText = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/**
 * Giải thích từng khoá cài đặt (theo tên khoá ở SETTING_GROUPS) — hiện khi rê chuột vào dấu ? cạnh nhãn, mỗi ý một dòng.
 * Dòng chung theo loại ô (lý do / đối tượng) và gợi ý sẵn có của khoá (it.hint) được ghép thêm ở hintOf.
 */
const MO_TA: Record<string, string[]> = {
  bankHoldDays: [
    'Đổi số tài khoản nhận lương (NSU14) phải được duyệt trước ngày chi ít nhất số ngày làm việc này mới chi chuyển khoản được, để tránh chuyển nhầm vào số vừa sửa.',
    'Áp cho tạm ứng lương và lệnh chi lương; chi tiền mặt không kiểm.',
  ],
  advanceMax: ['Áp cho mọi nhân viên, tính cộng các lần tạm ứng của cùng kỳ. Vẫn không vượt lương của những ngày đã làm.'],
  costSplitMinHours: ['Nhân viên hỗ trợ cửa hàng khác ít hơn số giờ này trong tháng thì chi phí lương giữ ở cửa hàng nhà.', 'Chỉ áp cho lần ghi sổ sau; bảng đã ghi sổ giữ nguyên.'],
  reasonCostSplitInsOut: ['Phần BH, KPCĐ doanh nghiệp đóng của nhân viên đi hỗ trợ, ghi dòng riêng với phần lương.', 'Bảng có phần này mà chưa khai thì không ghi sổ được.'],
  reasonCostSplitInsIn: ['Phần BH, KPCĐ doanh nghiệp đóng cửa hàng được hỗ trợ nhận về, ghi dòng riêng với phần lương.', 'Bảng có phần này mà chưa khai thì không ghi sổ được.'],
  remitUnionFee: ['Đối tượng của dòng đoàn phí khi ghi sổ bảng lương và của phiếu nộp đoàn phí (NSU05).'],
  pitAccount: ['Số tài khoản trên sổ của đơn vị; phần mềm không tự biết.', 'Nếu tài khoản này còn ghi thuế ngoài lương thì khai tài khoản con riêng cho thuế trên lương, nếu không sẽ luôn báo lệch.'],
  pitOtExempt: [
    'Cách tính phần tiền làm thêm giờ, làm đêm được miễn thuế TNCN khi tính bảng lương.',
    '"Theo thư viện tham số pháp lý" chỉ chọn khi chính sách đổi.',
    'Đổi cài đặt chỉ áp cho lần tính sau; bảng đã tính giữ cách cũ (ghi trên bảng) — bấm Tính lại để áp cách mới.',
  ],
  leaveCarryExpiry: [
    'Hạn dùng phần phép năm còn lại chuyển sang năm sau, áp khi chốt phép năm (NSU08).',
    'Nghỉ trước hạn thì trừ phép tồn trước; quá hạn chưa nghỉ thì phần tồn mất.',
    'Năm đã chốt giữ hạn đã ghi lúc chốt; đổi ở đây chỉ áp cho lần chốt sau.',
  ],
  reasonBonus: [
    'Dùng khi ghi sổ đợt thưởng / lương tháng 13: dòng thưởng phải trả của từng nhân viên.',
    'Chưa khai thì đợt thưởng không ghi sổ được. Thưởng chi từ quỹ khen thưởng thì khai lý do ghi Nợ quỹ thay cho chi phí.',
  ],
  reasonBonusPit: [
    'Dòng thuế TNCN khấu trừ ngoài bảng lương tháng: đợt thưởng và bảng quyết toán nghỉ việc; đối tượng = cơ quan thuế.',
    'Đợt / bảng có thuế mà chưa khai thì không ghi sổ được.',
  ],
  reasonAccrual13: [
    'Lý do mặc định của phiếu trích trước lương tháng 13, thưởng Tết; người lập chọn lý do khác trên phiếu được.',
    'Trống và phiếu không chọn lý do thì không lập phiếu trích trước được.',
  ],
  reasonRelease13: [
    'Khi ghi sổ đợt thưởng đã có trích trước cùng năm, máy lập thêm chứng từ hoàn nhập phần đã trích theo lý do này.',
    'Có số đã trích mà chưa khai thì đợt thưởng không ghi sổ được.',
  ],
  accrualPartner: ['Đối tượng gửi kèm chứng từ trích trước và hoàn nhập, cho tài khoản bắt buộc theo dõi đối tượng.'],
  reasonPitSettleDue: ['Ghi sổ quyết toán thuế TNCN năm (NSU11) cho người còn thiếu thuế; đối tượng = cơ quan thuế. Có người thiếu mà chưa khai thì không ghi sổ được.'],
  reasonPitSettleRefund: ['Ghi sổ quyết toán thuế TNCN năm (NSU11) cho người nộp thừa; đối tượng = cơ quan thuế. Có người thừa mà chưa khai thì không ghi sổ được.'],
  reasonTermLeave: ['Ghi sổ bảng quyết toán nghỉ việc (NSU12): tiền phép chưa nghỉ được trả. Bảng có khoản này mà chưa khai thì không ghi sổ được.'],
  reasonSeverance: ['Ghi sổ bảng quyết toán nghỉ việc (NSU12): trợ cấp thôi việc. Bảng có khoản này mà chưa khai thì không ghi sổ được.'],
  reasonBhxhBenefit: [
    'Ghi sổ bảng lương tháng: mỗi dòng trợ cấp ốm đau / thai sản / dưỡng sức của kỳ (NSU17, thẻ Trả thay lương) gửi một phiếu theo lý do này; chiều nhân viên = người hưởng, đối tượng = Cơ quan BHXH.',
    'Kỳ có trợ cấp mà chưa khai thì không ghi sổ được bảng lương tháng của kỳ đó.',
  ],
  reasonTermComp: ['Ghi sổ bảng quyết toán nghỉ việc (NSU12): người lao động bồi thường do nghỉ trái luật. Bảng có khoản này mà chưa khai thì không ghi sổ được.'],
  approvalLevels: [
    'Số người phải duyệt bảng lương trước khi ghi sổ. Người tính và người gửi duyệt không được duyệt; hai cấp thì hai người khác nhau.',
    'Số cấp được ghi vào bảng lúc gửi duyệt: đổi ở đây không ảnh hưởng bảng đang chờ duyệt.',
  ],
  remitInsurance: [
    'Đối tượng của dòng BHXH, BHYT, BHTN phải nộp khi ghi sổ bảng lương và của phiếu nộp BH lẻ theo bảng (NSU05).',
    'Chi nhánh đã thuộc đơn vị BHXH thì phiếu nộp dùng cơ quan nhận của đơn vị (khối Đơn vị BHXH bên dưới).',
  ],
  remitUnion: ['Đối tượng của dòng KPCĐ khi ghi sổ bảng lương và của phiếu nộp KPCĐ (NSU05).'],
  remitTax: ['Đối tượng của dòng thuế TNCN phải nộp: bảng lương, đợt thưởng, quyết toán thuế năm, quyết toán nghỉ việc, phiếu nộp thuế (NSU05).'],
  reasonUnionFee: ['Dòng đoàn phí trừ vào lương khi ghi sổ bảng lương; đối tượng = nơi nhận đoàn phí ở trên. Bảng có đoàn phí mà chưa khai thì không ghi sổ được.'],
  reasonRecovery: ['Dòng thu hồi bồi thường trừ vào lương (bảng lương, quyết toán nghỉ việc); đối tượng = nhân viên. Bảng có khoản này mà chưa khai thì không ghi sổ được.'],
  reasonOtherDeduction: ['Dòng khoản trừ khác vào lương khi ghi sổ bảng lương; đối tượng = nhân viên. Bảng có khoản này mà chưa khai thì không ghi sổ được.'],
  reasonSalaryPayment: [
    'Lý do mặc định của phiếu tạm ứng lương và các dòng chuyển khoản của lệnh chi lương; người lập chọn lý do khác được.',
    'Chi tiền mặt dùng lý do tiền mặt riêng, chọn trên phiếu / lệnh chi.',
  ],
  reasonPayBhxh: ['Lý do mặc định khi nộp BHXH: phiếu nộp lẻ theo bảng (NSU05) và phiếu nộp gộp theo đơn vị BHXH (NSU17).'],
  reasonPayBhyt: ['Lý do mặc định khi nộp BHYT: phiếu nộp lẻ theo bảng (NSU05) và phiếu nộp gộp theo đơn vị BHXH (NSU17).'],
  reasonPayBhtn: ['Lý do mặc định khi nộp BHTN: phiếu nộp lẻ theo bảng (NSU05) và phiếu nộp gộp theo đơn vị BHXH (NSU17).'],
  reasonPayKpcd: ['Lý do mặc định khi nộp KPCĐ — phần doanh nghiệp đóng (NSU05).'],
  revenueAccounts: ['Mã tài khoản doanh thu theo hệ thống tài khoản của sổ; khớp theo tiền tố.', 'Chỉ lấy phát sinh Có, nên bút toán kết chuyển cuối kỳ (Nợ doanh thu) không trừ mất doanh thu.'],
  revenueDeductionAccounts: ['Mã tài khoản giảm trừ doanh thu (chiết khấu, giảm giá, hàng bán trả lại); lấy phát sinh Nợ.', 'Đơn vị ghi giảm trừ thẳng vào bên Nợ tài khoản doanh thu thì báo cáo tính dư phần đó.'],
  // [2026-12-18 12:11 PM khanhtd] PHASE-044 — G21 / NT-NS-011: lý do ghi sổ bảng chi cộng tác viên (đóng góp)
  reasonContractor: ['Lý do ghi nhận chi phí khi ghi sổ bảng chi cộng tác viên, thuê ngoài (NSU19): Nợ 641 / 642 / Có 33411, mỗi người một phiếu.', 'Bắt buộc: chưa khai thì bảng chi không ghi sổ được.'],
  reasonContractorPit: ['Lý do dòng thuế TNCN khấu trừ khi chi cộng tác viên: Nợ 33411 / Có 3335, đối tượng = cơ quan thuế.', 'Để trống thì dùng lý do thuế TNCN trên thưởng.'],
  // [2026-12-18 03:43 PM khanhtd] PHASE-044 — G19 / NT-NS-013: lý do chia chi phí nhân viên luân chuyển (đóng góp)
  reasonCostSplitOut: ['Lý do ở cửa hàng nhà khi chuyển phần chi phí lương của nhân viên đi hỗ trợ cửa hàng khác: Nợ 13681 phải thu nội bộ / Có 641 chi phí lương, đối tượng = chi nhánh nhận.', 'Bắt buộc khi bảng lương có ngày HT ghi cửa hàng được hỗ trợ.'],
  reasonCostSplitIn: ['Lý do ở cửa hàng được hỗ trợ khi nhận phần chi phí lương: Nợ 641 chi phí lương / Có 33681 phải trả nội bộ, đối tượng = chi nhánh nhà.', 'Bắt buộc khi bảng lương có ngày HT ghi cửa hàng được hỗ trợ.'],
  reasonPayUnionFee: ['Lý do mặc định khi nộp đoàn phí đã trừ lương (NSU05), phiếu riêng với KPCĐ.', 'Để trống thì người lập phiếu phải chọn lý do.'],
  reasonPayPit: ['Lý do mặc định khi nộp thuế TNCN (NSU05).'],
};
const DONG_CHUNG: Partial<Record<string, string>> = {
  reason: 'Mã lý do (loại journal) khai ở Lý do – tài khoản (ACC18) quyết định cặp Nợ / Có; module không tự đặt tài khoản.',
  partner: 'Mã đối tượng phải có sẵn ở danh mục đối tượng.',
};
function hintOf(it: { name: string; hint: string; kind: string }) {
  const last = it.kind === 'reason' ? `Cặp thường khai: ${it.hint}` : it.hint;
  return [...(MO_TA[it.name] ?? []), DONG_CHUNG[it.kind], last, 'Mỗi lần lưu là một phiên bản mới; bút toán đã ghi không đổi theo.'].filter(Boolean).join('\n');
}
const LY_DO_DOI = [
  'Vì sao đổi cài đặt — gửi kèm từng khoá vừa đổi, lưu ở lịch sử cấu hình để tra lại sau.',
  'Chỉ là chú thích, không đổi giá trị cài đặt.',
].join('\n');

/** Khoá lưu dạng số nguyên và giá trị khi để trống (lõi không nhận chuỗi rỗng cho khoá số). */
const SO: Record<string, number> = { bankHoldDays: 1, remindDays: 5, advanceMax: 5_000_000, costSplitMinHours: 4, otWarnHours: 35, compRatio: 100 }; // library-ok: mức tạm ứng tối đa của đơn vị (kế toán chốt 21/12/2026), không phải ngưỡng thanh toán không tiền mặt

export function CaiDatForm() {
  const api = useApi();
  const can = useCan();
  const { t } = useT();
  /** Chữ của mục khai bằng khoá i18n (`nhan-su:…`) thì dịch; mục cũ viết thẳng giữ nguyên. */
  const tx = (s: string) => (s.startsWith('nhan-su:') ? t(s) : s);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['nhan-su', 'cai-dat'], queryFn: () => api.get<Settings>(`${M}/cai-dat`) });
  const [vals, setVals] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (q.data) setVals(Object.fromEntries(Object.entries(q.data).map(([k, v]) => [k, asText(v.value)])));
  }, [q.data]);
  const writable = can('settings:write');

  /** Báo trước: số cấp duyệt chỉ 1 hoặc 2; mã chỉ gồm chữ, số, - _ . (khớp khuôn mã của danh mục). */
  function precheck() {
    const e: Record<string, string> = {};
    if (!['1', '2'].includes(vals.approvalLevels ?? '1')) e.approvalLevels = 'Chỉ chọn 1 hoặc 2 cấp';
    for (const g of SETTING_GROUPS) for (const it of g.items) {
      const v = (vals[it.name] ?? '').trim();
      if (it.kind === 'mmdd') { if (v && !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)) e[it.name] = 'Dạng MM-DD, ví dụ 03-31'; continue; }
      if (it.kind === 'days') { if (v && !(/^\d{1,2}$/.test(v) && Number(v) <= 30)) e[it.name] = 'Số nguyên từ 0 đến 30'; continue; }
      if (it.kind === 'money') { if (v && !(/^\d{1,10}$/.test(v) && Number(v) <= 1_000_000_000)) e[it.name] = 'Số tiền từ 0 đến 1000000000, chỉ gõ chữ số'; continue; }
      if (it.kind === 'ratio') { if (v && !(/^\d{2,3}$/.test(v) && Number(v) >= 10 && Number(v) <= 500)) e[it.name] = t('nhan-su:nb.cd.bad'); continue; } // [2026-12-29 04:27 PM khanhtd] PHASE-044 — tỷ lệ đổi nghỉ bù (đóng góp)
      if (it.kind === 'hours') { if (v && !(/^\d{1,3}$/.test(v) && Number(v) <= 200)) e[it.name] = 'Số giờ nguyên từ 0 đến 200'; continue; }
      if (it.kind === 'text') { if (v.length > 200) e[it.name] = 'Tối đa 200 ký tự'; continue; } // [2026-12-18 08:46 AM khanhtd] PHASE-044 — G16 / NT-NS-008: chữ tự do (đóng góp)
      if (it.kind === 'holidays') { const bad = v.split(/[\s,;]+/).filter(Boolean).find((x) => !/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x)); if (bad) e[it.name] = t('nhan-su:hol.bad', { day: bad }); continue; } // E3
      if (it.kind === 'otExempt') { if (v && !['premium', 'library'].includes(v)) e[it.name] = 'Chọn một trong hai cách'; continue; }
      if (it.kind !== 'levels' && v && !/^[A-Za-z0-9._-]{1,64}$/.test(v)) e[it.name] = 'Mã chỉ gồm chữ, số, dấu chấm, gạch nối, gạch dưới';
    }
    return e;
  }
  async function save() {
    if (!q.data) return;
    const pre = precheck();
    setErrs(pre); setError(null); setNotice(null);
    if (Object.keys(pre).length) return;
    const changed = Object.entries(q.data).filter(([name, v]) => (vals[name] ?? '').trim() !== asText(v.value));
    if (!changed.length) { setNotice('Không có gì thay đổi'); return; }
    setBusy(true);
    let done = 0;
    try {
      for (const [name, v] of changed) {
        const raw = (vals[name] ?? '').trim();
        // [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: số ngày chặn lưu dạng số (đóng góp)
        const value = name === 'approvalLevels' ? Number(raw || 1) : name in SO ? Number(raw || SO[name]) : raw; // [2026-12-17 12:08 PM khanhtd] PHASE-044 — G14: số ngày nhắc lưu dạng số (đóng góp)
        try {
          await api.put(`/api/v1/settings/values/${v.key}`, { value, ...(reason.trim() ? { reason: reason.trim() } : {}) });
          done++;
        } catch (e) {
          setErrs({ [name]: errorText(e) });
          throw e;
        }
      }
      setNotice(`Đã lưu ${done} cài đặt`);
    } catch (e) {
      setError(`${done ? `Đã lưu ${done} cài đặt; ` : ''}${errorText(e)}`);
    } finally {
      setBusy(false);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'cai-dat'] });
    }
  }

  return (
    <div>
      <PageHeader title="Cài đặt nhân sự – lương" code="NSU09"
        subtitle="Số cấp duyệt bảng lương, cơ quan nhận BH / KPCĐ / thuế, lý do khoản trừ và lý do chi / nộp. Lý do (cặp tài khoản Nợ / Có) khai ở Lý do – tài khoản; module không tự đặt tài khoản." />
      <ErrorBox error={q.error ? errorText(q.error) : error} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {!writable && <div className="alert alert-warn" role="note">Bạn chỉ xem được: ghi cài đặt cần quyền settings:write (chủ đơn vị, kế toán trưởng).</div>}
      {q.data && SETTING_GROUPS.map((g) => (
        <div className="card card-body" key={g.title} style={{ marginBottom: 12 }}>
          <h3 style={{ marginTop: 0 }}>{tx(g.title)}</h3>
          <div className="muted" style={{ marginBottom: 8 }}>{tx(g.note)}</div>
          <div className="form-grid" style={{ maxWidth: 'none' }}>
            {g.items.map((it) => (
              <div key={it.name} data-field={it.name}>
                <Field label={tx(it.label)} hint={it.kind === 'accountSource' || it.kind === 'holidays' || it.hint.startsWith('nhan-su:') ? tx(it.hint) : hintOf(it)}>
                  {it.kind === 'levels'
                    ? <select className={`input${errs[it.name] ? ' o-loi' : ''}`} value={vals[it.name] || '1'} disabled={!writable}
                        onChange={(e) => setVals((v) => ({ ...v, [it.name]: e.target.value }))} title={it.hint}>
                        <option value="1">1 cấp</option><option value="2">2 cấp</option>
                      </select>
                    : it.kind === 'accountSource'
                    ? <select className={`input${errs[it.name] ? ' o-loi' : ''}`} value={vals[it.name] || 'local'} disabled={!writable}
                        onChange={(e) => setVals((v) => ({ ...v, [it.name]: e.target.value }))} title={tx(it.hint)}>
                        <option value="local">{t('nhan-su:tkwp.cd.local')}</option><option value="wordpress">{t('nhan-su:tkwp.cd.wordpress')}</option>
                      </select>
                    : it.kind === 'otExempt'
                    ? <select className={`input${errs[it.name] ? ' o-loi' : ''}`} value={vals[it.name] || 'premium'} disabled={!writable}
                        onChange={(e) => setVals((v) => ({ ...v, [it.name]: e.target.value }))} title={it.hint}>
                        <option value="premium">Chỉ phần trả cao hơn giờ thường</option><option value="library">Theo thư viện tham số pháp lý</option>
                      </select>
                    : <input className={`input${errs[it.name] ? ' o-loi' : ''}`} value={vals[it.name] ?? ''} disabled={!writable} placeholder={it.kind === 'holidays' ? t('nhan-su:hol.placeholder') : it.kind === 'text' ? '' : it.kind === 'reason' ? 'Mã lý do' : it.kind === 'mmdd' ? '03-31' : it.name in SO ? String(SO[it.name]) : 'Mã đối tượng'}
                        onChange={(e) => setVals((v) => ({ ...v, [it.name]: e.target.value }))} title={it.hint} />}
                </Field>
                <div className="muted">{tx(it.hint)}</div>
                {errs[it.name] && <div className="o-loi-chu" role="alert">{errs[it.name]}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
      {q.data && writable && <div className="card card-body">
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <div style={{ flex: 1, maxWidth: 480 }}><Field label="Lý do đổi (ghi vào lịch sử cấu hình)" hint={LY_DO_DOI}>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} title="Lý do đổi cài đặt — bắt buộc khi đổi khoá ảnh hưởng sổ có hiệu lực lùi" />
          </Field></div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu các khoá đã đổi (mỗi khoá một phiên bản mới, giữ lịch sử)">Lưu cài đặt</button>
        </div>
      </div>}
      <div style={{ marginTop: 12 }}><DonViBhxhPanel /></div>
      {/* [2026-12-17 12:08 PM khanhtd] PHASE-044 — G14 / NT-NS-002: đợt trả lương, danh mục vùng lương (đóng góp) */}
      <div style={{ marginTop: 12 }}><DotTraLuongPanel /></div>
      <div style={{ marginTop: 12 }}><VungLuongPanel /></div>
      <div style={{ marginTop: 12 }}><ChucVuPanel /></div>
    </div>
  );
}
