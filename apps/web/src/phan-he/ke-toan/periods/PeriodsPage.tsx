// [2026-11-02 03:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-21: cảnh báo kiểm chuẩn trước khoá kỳ (chỉ thông tin); còn cảnh báo thì người khoá ghi lý do, lưu bằng chứng trước khi khoá (ADR-0012 T3).
/**
 * Kỳ kế toán và khoá sổ (ACC2).
 *  - Tab "Đóng / mở kỳ": lưới chi nhánh × loại chứng từ của một kỳ; tick ô để khoá, bỏ tick để mở.
 *    Bấm tên chi nhánh để đảo cả hàng, bấm tên loại chứng từ để đảo cả cột (trên các chi nhánh đang hiện).
 *    "Đóng kỳ" khoá mọi ô của các chi nhánh đang hiện. Mở khoá bắt buộc ghi lý do.
 *    Có bảng kiểm trước khi khoá: chứng từ lỗi, lệch, chưa tính giá vốn, chưa kết chuyển…
 *    Có cảnh báo kiểm chuẩn của tháng (tồn kho âm, hoá đơn đầu vào chờ, sự việc treo, việc cuối kỳ, hồ sơ kế toán): không chặn;
 *    còn cảnh báo mà vẫn khoá thì ghi lý do ≥ 10 ký tự — lưu làm bằng chứng (core.conformance.acknowledge) rồi mới khoá.
 *  - Tab "Danh sách kỳ": khai kỳ cả năm; xem và mở các dòng khoá (kể cả khoá chung mọi chi nhánh / mọi loại).
 *  - Tab "Nhật ký": ai khoá, ai mở, lúc nào, lý do.
 *  - Tab "Khoá theo ngày": khoá dữ liệu đến ngày, chỉ sửa trong N ngày, chỉ lập phiếu hôm nay, cấm kế toán viên huỷ.
 *    Chủ đơn vị, kế toán trưởng không bị các luật này chặn (khoá kỳ vẫn áp cho mọi người).
 * Kỳ là tháng dương lịch; tự tạo khi có chứng từ, hoặc khai trước cả năm.
 */
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Lock, Unlock } from 'lucide-react';
import { DOC_TYPE_GROUPS, DOC_TYPE_LABELS, type DocType } from '@ketoan/contracts';
import { api, ApiError, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — nút khai kỳ / khoá / mở khoá theo thao tác màn ACC2 (đóng góp)
import { useScreenActions } from '@/lib/screenActions';
import { date, dateTime } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { BranchSelect } from '@/components/filters';
import { Empty, ErrorBox, Field, Loading, Modal, Money } from '@/components/ui';
import { PeriodGateBox, usePeriodGate } from '@/components/PostingGate';
import { NgayInput } from '@/components/NgayInput';
import { useT } from '@bizcity/web-shell/i18n';
import { SanSangKhoaKy } from './SanSangKhoaKy'; // [2026-12-22 11:20 AM kiennt] BL-11 (đóng góp)

interface LockRow { id: string; branch: string | null; docType: string; lockedBy: string; lockedAt: string }
interface Period { id: string; year: number; month: number; startDate: string; endDate: string; locks: LockRow[] }
interface Grid { branches: { code: string; name: string; isActive: boolean }[]; locks: LockRow[] }
type LockBranch = Grid['branches'][number];
/** Tên hàng / cột bấm được để đảo cả hàng / cột — trông như chữ thường của lưới. */
const NUT_CHU = { background: 'none', border: 0, padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'inherit' } as const;
interface CheckItem { key: string; label: string; count: number; amount?: number; detail?: string; link: string }
interface LockEvent { id: string; period: string; branch: string | null; docType: string; action: 'lock' | 'unlock'; reason: string | null; actorName: string; createdAt: string }

const typeLabel = (t: string) => (t === '*' ? 'mọi loại chứng từ' : DOC_TYPE_LABELS[t as DocType] ?? t);
const ALL_TYPES = DOC_TYPE_GROUPS.flatMap((g) => g.types);
/** Danh sách mã dài: hiện 12 mã đầu, còn lại ghi "và N chi nhánh khác" (di chuột để xem đủ). */
const shortList = (s: string, max = 12) => { const a = s.split(', '); return a.length <= max ? s : `${a.slice(0, max).join(', ')} và ${a.length - max} chi nhánh khác`; };

export function PeriodsPage() {
  const now = new Date();
  const [tab, setTab] = useState<'grid' | 'list' | 'log' | 'date'>('grid');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  return (
    <>
      <PageHeader title="Đóng / mở kỳ kế toán" code="ACC2" subtitle="Khoá kỳ theo chi nhánh và loại chứng từ để chặn thêm, sửa, huỷ chứng từ" helpKey="ky-ke-toan" />
      <div className="card">
        <div className="tabs" role="tablist">
          <button role="tab" className={`tab ${tab === 'grid' ? 'active' : ''}`} onClick={() => setTab('grid')}>Đóng / mở kỳ</button>
          <button role="tab" className={`tab ${tab === 'list' ? 'active' : ''}`} onClick={() => setTab('list')}>Danh sách kỳ</button>
          <button role="tab" className={`tab ${tab === 'log' ? 'active' : ''}`} onClick={() => setTab('log')}>Nhật ký khoá / mở</button>
          <button role="tab" className={`tab ${tab === 'date' ? 'active' : ''}`} onClick={() => setTab('date')}>Khoá theo ngày</button>
        </div>
        {tab === 'date' ? <DateLockTab /> : <div className="filters">
          <div className="field"><label>Năm</label><input className="input w-sm" type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} /></div>
          {tab !== 'list' && (
            <div className="field"><label>Tháng</label>
              <select className="select input w-sm" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Tháng {i + 1}</option>)}
              </select>
            </div>
          )}
        </div>}
        {tab === 'grid' ? <GridTab year={year} month={month} /> : tab === 'list' ? <ListTab year={year} /> : tab === 'log' ? <LogTab year={year} month={month} /> : null}
      </div>
    </>
  );
}

/* ----------------------------------------------------------------------------------------------- */

function GridTab({ year, month }: { year: number; month: number }) {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const { can } = useAuth();
  const tt = useScreenActions('ke-toan.ky-ke-toan');
  const qc = useQueryClient();
  const editable = can('periods:lock') && Boolean(tt.lock && tt.unlock); // lưới vừa khoá vừa mở
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Map<string, boolean>>(new Map());
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['lock-grid', year, month], queryFn: () => api.get<Grid>('/api/v1/periods/lock-grid', { year, month }) });
  const check = useQuery({ queryKey: ['period-check', year, month], queryFn: () => api.get<CheckItem[]>('/api/v1/periods/check', { year, month }) });

  // Khoá theo ô (chi nhánh + loại cụ thể) và khoá chung (mọi chi nhánh và/hoặc mọi loại).
  const { exact, general } = useMemo(() => {
    const exact = new Set<string>();
    const general: LockRow[] = [];
    for (const l of q.data?.locks ?? []) {
      if (l.branch && l.docType !== '*') exact.add(`${l.branch}|${l.docType}`);
      else general.push(l);
    }
    return { exact, general };
  }, [q.data]);
  useEffect(() => { setDraft(new Map()); setDone(null); }, [q.data]);

  const coveredByGeneral = (branch: string, type: string) =>
    general.find((l) => (l.branch === null || l.branch === branch) && (l.docType === '*' || l.docType === type));
  const key = (b: string, t: string) => `${b}|${t}`;
  const value = (b: string, t: string) => draft.get(key(b, t)) ?? exact.has(key(b, t));
  const branches = (q.data?.branches ?? []).filter((b) => {
    const s = search.trim().toLowerCase();
    return !s || b.code.toLowerCase().includes(s) || b.name.toLowerCase().includes(s);
  });

  const setMany = (cells: [string, string][], v: boolean) => setDraft((d) => {
    const n = new Map(d);
    for (const [b, t] of cells) {
      if (coveredByGeneral(b, t)) continue;
      if (exact.has(key(b, t)) === v) n.delete(key(b, t)); else n.set(key(b, t), v);
    }
    return n;
  });
  const toggleRow = (b: string) => { const all = ALL_TYPES.every((t) => value(b, t)); setMany(ALL_TYPES.map((t) => [b, t]), !all); };
  const toggleCol = (t: string) => { const all = branches.every((b) => value(b.code, t)); setMany(branches.map((b) => [b.code, t]), !all); };
  const closeAll = () => setMany(branches.flatMap((b) => ALL_TYPES.map((t) => [b.code, t] as [string, string])), true);

  const changes = [...draft.entries()].map(([k, locked]) => { const [branchCode, docType] = k.split('|'); return { branchCode: branchCode!, docType: docType!, locked }; });
  const unlocks = changes.filter((c) => !c.locked).length;
  const locking = changes.some((c) => c.locked);
  const gate = usePeriodGate(year, month);
  const save = useMutation({
    mutationFn: async (a: { reason: string; accept?: string }) => {
      if (locking) await gate.acknowledge();
      return api.put<{ locked: number; unlocked: number }>('/api/v1/periods/locks', { year, month, changes, reason: a.reason, acceptDiagnostics: a.accept });
    },
    // Bị chặn vì lỗi toàn vẹn sổ (R-DIAG-4): đóng hộp lý do mở khoá, hiện khối chấp nhận ở lưới.
    onError: (e) => { if (isDiagBlock(e)) setAsking(false); },
    onSuccess: (r) => {
      setAsking(false);
      setDone(`Đã khoá ${r.locked} ô, mở ${r.unlocked} ô.`);
      void qc.invalidateQueries({ queryKey: ['lock-grid'] });
      void qc.invalidateQueries({ queryKey: ['periods'] });
      void qc.invalidateQueries({ queryKey: ['lock-events'] });
    },
  });
  const warnings = (check.data ?? []).filter((c) => c.count > 0);

  return (
    <div style={{ padding: '0 16px 16px' }}>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <div className="field"><label>Tìm chi nhánh</label><input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Mã hoặc tên" /></div>
        {editable && (
          <>
            <div className="row" style={{ gap: 8, alignSelf: 'flex-end' }}>
              <button className="btn" onClick={closeAll} title="Tick mọi ô của các chi nhánh đang hiện, rồi bấm Ghi">
                <Lock size={16} /> Đóng kỳ
              </button>
              <button className="btn" disabled={!changes.length} title={changes.length ? undefined : t("bang:khoa.no_changes")} onClick={() => setDraft(new Map())}>Bỏ thay đổi</button>
              <button className="btn btn-primary" disabled={!changes.length || save.isPending || (locking && !gate.ready)} title={locking && !gate.ready ? 'Còn cảnh báo kiểm chuẩn: ghi lý do ở khối cảnh báo' : undefined}
                onClick={() => (unlocks ? setAsking(true) : save.mutate({ reason: '' }))}>Ghi{changes.length ? ` (${changes.length} ô)` : ''}</button>
            </div>
          </>
        )}
      </div>

      {/* [2026-12-22 11:20 AM kiennt] BL-11 — đơn vị nào khoá được kỳ, khoá từng đơn vị (UAT56) (đóng góp) */}
      <SanSangKhoaKy year={year} month={month} coQuyen={can('periods:lock') && Boolean(tt.lock)} gate={gate} laLoiChanDoan={isDiagBlock}
        acceptSlot={(error, pending, onAccept) => <AcceptDiagnostics error={error} pending={pending} onAccept={onAccept} />} />

      <div style={{ border: '1px solid var(--line)', borderRadius: 6, padding: '8px 12px', marginBottom: 10 }}>
        <b>Bảng kiểm trước khi khoá tháng {month}/{year}</b>
        {check.isLoading ? <Loading /> : check.error ? <ErrorBox error={errorText(check.error)} /> : !warnings.length ? (
          <div className="muted" style={{ marginTop: 4 }}>Không có vấn đề nào cần xử lý.</div>
        ) : (
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {warnings.map((w) => (
              <li key={w.key}>
                <span className="text-bad">{w.label}: {w.count}</span>
                {w.amount ? <> · <Money value={w.amount} /></> : null}
                {w.detail ? <span className="muted" title={w.detail}> ({shortList(w.detail)})</span> : null}
                {' '}<a href={w.link}>Xem</a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* [2026-12-22 12:40 PM kiennt] BL-11 — ô ghi lý do hiện cả khi khoá từ khối đơn vị (không tick lưới) (đóng góp) */}
      <PeriodGateBox gate={gate} locking={(editable && locking) || (can('periods:lock') && Boolean(tt.lock))} year={year} month={month} />

      {general.length > 0 && (
        <div className="alert" style={{ marginBottom: 10 }}>
          Đang có khoá chung: {general.map((l) => `${l.branch ?? 'mọi chi nhánh'} · ${typeLabel(l.docType)}`).join('; ')}. Các ô thuộc khoá chung không đổi được ở lưới; mở ở tab "Danh sách kỳ".
        </div>
      )}
      <ErrorBox error={q.error ? errorText(q.error) : save.error && !asking && !isDiagBlock(save.error) ? errorText(save.error) : null} />
      <AcceptDiagnostics error={save.error} pending={save.isPending} onAccept={(accept) => save.mutate({ reason: save.variables?.reason ?? '', accept })} />
      {done && <div className="muted" style={{ marginBottom: 8 }}>{done}</div>}

      {q.isLoading ? <Loading /> : !branches.length ? <Empty text="Không có chi nhánh" /> : (
        <DataGrid<LockBranch> rows={branches} rowKey={(b) => b.code} maxHeight="calc(100vh - 380px)" exportName={`khoa-so-${month}-${year}`} columns={[
          { key: 'branch', header: 'Chi nhánh', width: 180, value: (b) => `${b.code} ${b.name}`, render: (b) => {
            const du = ALL_TYPES.every((t) => value(b.code, t) || coveredByGeneral(b.code, t));
            const chu = <><span className="mono">{b.code}</span> <span className="muted">{b.name}</span>{du && <span className="badge badge-warn" style={{ marginLeft: 6 }}>Đã đóng</span>}</>;
            return editable ? <button type="button" style={{ ...NUT_CHU, whiteSpace: 'nowrap' }} title="Bấm để khoá / mở cả hàng" onClick={() => toggleRow(b.code)}>{chu}</button> : chu;
          } },
          ...DOC_TYPE_GROUPS.flatMap((g) => g.types.map((t): Column<LockBranch> => ({
            key: t, band: g.label, title: DOC_TYPE_LABELS[t], width: 76, noSort: true, noFilter: true,
            header: editable ? <button type="button" style={NUT_CHU} title="Bấm để khoá / mở cả cột" onClick={(e) => { e.stopPropagation(); toggleCol(t); }}>{DOC_TYPE_LABELS[t]}</button> : DOC_TYPE_LABELS[t],
            value: (b) => (coveredByGeneral(b.code, t) || value(b.code, t) ? 'Khoá' : ''),
            render: (b) => {
              const gl = coveredByGeneral(b.code, t);
              return (
                <span style={{ display: 'block', textAlign: 'center', background: draft.has(key(b.code, t)) ? '#fff7e0' : undefined }}>
                  <input type="checkbox" checked={Boolean(gl) || value(b.code, t)} disabled={!editable || Boolean(gl)}
                    title={gl ? `Khoá chung bởi ${gl.lockedBy}` : undefined} aria-label={`${b.code} · ${DOC_TYPE_LABELS[t]}`}
                    onChange={(e) => setMany([[b.code, t]], e.target.checked)} />
                </span>
              );
            },
          }))),
        ]} />
      )}
      {asking && <ReasonDialog count={unlocks} pending={save.isPending} error={save.error ? errorText(save.error) : null} onClose={() => setAsking(false)} onOk={(r) => save.mutate({ reason: r })} />}
    </div>
  );
}

function ReasonDialog({ count, pending, error, onClose, onOk }: { count: number; pending: boolean; error: string | null; onClose: () => void; onOk: (reason: string) => void }) {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const [reason, setReason] = useState('');
  return (
    <Modal title="Lý do mở khoá" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Huỷ</button><button className="btn btn-primary" disabled={pending || reason.trim().length < 3} title={pending ? t("bang:busy") : reason.trim().length < 3 ? t("bang:khoa.reason_min", { n: 3 }) : undefined} onClick={() => onOk(reason.trim())}>Mở khoá</button></>}>
      <Field label={`Mở khoá ${count} ô. Lý do (*)`} full hint="Ghi vào nhật ký khoá / mở, ví dụ: sửa hoá đơn ngày 12 theo yêu cầu kế toán trưởng">
        <textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      </Field>
      {error && <div className="alert alert-bad full">{error}</div>}
    </Modal>
  );
}

/* ----------------------------------------------------------------------------------------------- */

function ListTab({ year }: { year: number }) {
  const { can } = useAuth();
  const tt = useScreenActions('ke-toan.ky-ke-toan');
  // [2026-12-29 09:40 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — Mở khoá luôn hiện; máy chủ đòi cả ke-toan:period-unlock lẫn periods:lock → khoá kèm lý do theo đúng hai mã (đóng góp)
  const qmKy = useQuyenMan('ke-toan.ky-ke-toan'); const khoaMo = qmKy.lyDo('unlock') ?? qmKy.lyDoMa('periods:lock');
  const khoaKhai = qmKy.lyDo('define') ?? qmKy.lyDoMa('periods:lock'); const khoaKhoa = qmKy.lyDo('lock') ?? qmKy.lyDoMa('periods:lock');
  const qc = useQueryClient();
  const [locking, setLocking] = useState(false);
  const q = useQuery({ queryKey: ['periods', year], queryFn: () => api.get<Period[]>('/api/v1/periods', { year }) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['periods'] }); void qc.invalidateQueries({ queryKey: ['lock-grid'] }); void qc.invalidateQueries({ queryKey: ['lock-events'] }); };
  const unlock = useMutation({ mutationFn: (a: { id: string; reason: string }) => api.delete(`/api/v1/periods/locks/${a.id}?reason=${encodeURIComponent(a.reason)}`), onSuccess: refresh });
  const create = useMutation({ mutationFn: () => api.post('/api/v1/periods', { year }), onSuccess: refresh });
  const askUnlock = (id: string) => {
    const reason = window.prompt('Lý do mở khoá (bắt buộc):');
    if (reason && reason.trim().length >= 3) unlock.mutate({ id, reason: reason.trim() });
    else if (reason !== null) window.alert('Cần ghi lý do ít nhất 3 ký tự.');
  };
  return (
    <div style={{ padding: '0 16px 16px' }}>
      <div className="row" style={{ gap: 8, marginBottom: 10 }}>
          <button className="btn" disabled={create.isPending || !!khoaKhai} title={khoaKhai} onClick={() => window.confirm(`Khai đủ 12 kỳ kế toán của năm ${year}?`) && create.mutate()}><CalendarPlus size={16} /> Khai kỳ năm {year}</button>
          <button className="btn" disabled={!!khoaKhoa} title={khoaKhoa} onClick={() => setLocking(true)}><Lock size={16} /> Khoá chung</button>
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : unlock.error ? errorText(unlock.error) : create.error ? errorText(create.error) : null} />
      {q.isLoading ? <Loading /> : !q.data?.length ? <Empty text="Chưa có kỳ nào trong năm này" /> : (
        <DataGrid<Period> rows={q.data} rowKey={(p) => p.id} exportName={`ky-ke-toan-${year}`} columns={[
          { key: 'ky', header: 'Kỳ', width: 110, value: (p) => `Tháng ${p.month}/${p.year}` },
          { key: 'startDate', header: 'Từ ngày', type: 'date', width: 100 },
          { key: 'endDate', header: 'Đến ngày', type: 'date', width: 100 },
          { key: 'khoa', header: 'Khoá sổ', noSort: true, value: (p) => (p.locks.length ? 'Đã khoá' : 'Đang mở'), render: (p) => {
            const general = p.locks.filter((l) => !l.branch || l.docType === '*');
            const cells = p.locks.length - general.length;
            return <>
              {p.locks.length === 0 && <span className="badge badge-ok">Đang mở</span>}
              {cells > 0 && <div className="row" style={{ marginBottom: 4 }}><span className="badge badge-warn">Đã khoá</span><span>{cells} ô (chi nhánh × loại chứng từ) — xem ở tab "Đóng / mở kỳ"</span></div>}
              {general.map((l) => (
                <div key={l.id} className="row" style={{ marginBottom: 4 }}>
                  <span className="badge badge-warn">Khoá chung</span>
                  <span>{l.branch ?? 'mọi chi nhánh'} · {typeLabel(l.docType)}</span>
                  <span className="muted">{l.lockedBy} · {dateTime(l.lockedAt)}</span>
                  <button className="btn btn-sm" disabled={!!khoaMo} title={khoaMo} onClick={() => askUnlock(l.id)}><Unlock size={14} /> Mở khoá</button>
                </div>
              ))}
            </>;
          } },
        ]} />
      )}
      {locking && <LockForm initial={{ year, month: new Date().getMonth() + 1 }} onClose={() => setLocking(false)} onDone={refresh} />}
    </div>
  );
}

interface DiagBlock { diagnostics: { runId: string; errors: { code: string; title: string; count: number; sample: string[]; fix: string }[] } }
/** API chặn khoá kỳ vì sổ trong kỳ có lỗi toàn vẹn (R-DIAG-4, CONFLICT kèm details.diagnostics). */
const isDiagBlock = (e: unknown): e is ApiError => e instanceof ApiError && !!(e.details as Partial<DiagBlock> | undefined)?.diagnostics;

/** Khối hiện lỗi toàn vẹn sổ + ô lý do chấp nhận: ghi lý do (≥ 10 ký tự) rồi khoá lại; lý do vào nhật ký khoá kèm số lượt chẩn đoán. */
function AcceptDiagnostics({ error, pending, onAccept }: { error: unknown; pending: boolean; onAccept: (reason: string) => void }) {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const [reason, setReason] = useState('');
  if (!isDiagBlock(error)) return null;
  const d = (error.details as DiagBlock).diagnostics;
  return (
    <div className="alert alert-bad full" style={{ marginBottom: 10 }}>
      <div>{error.message}</div>
      <ul style={{ margin: '6px 0', paddingLeft: 18 }}>
        {d.errors.map((x) => <li key={x.code}><b>{x.code}</b> ×{x.count}: {x.title}. {x.fix}{x.sample.length ? ` (vd ${x.sample.slice(0, 5).join(', ')})` : ''}</li>)}
      </ul>
      <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div className="field" style={{ flex: 1, minWidth: 240 }}>
          <label>Lý do chấp nhận (ít nhất 10 ký tự, ghi vào nhật ký khoá, lượt chẩn đoán #{d.runId})</label>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <button className="btn" disabled={pending || reason.trim().length < 10} title={pending ? t("bang:busy") : reason.trim().length < 10 ? t("bang:khoa.reason_min", { n: 10 }) : undefined} onClick={() => onAccept(reason.trim())}>Vẫn khoá, chấp nhận lỗi</button>
      </div>
    </div>
  );
}

function LockForm({ initial, onClose, onDone }: { initial: { year: number; month: number }; onClose: () => void; onDone: () => void }) {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const [v, setV] = useState({ ...initial, branchCode: '', docType: '*' });
  const gate = usePeriodGate(v.year, v.month, v.branchCode || undefined);
  const save = useMutation({
    mutationFn: async (accept?: string) => {
      await gate.acknowledge();
      return api.post('/api/v1/periods/locks', { ...v, branchCode: v.branchCode || undefined, acceptDiagnostics: accept });
    },
    onSuccess: () => { onDone(); onClose(); },
  });
  return (
    <Modal title="Khoá chung" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={save.isPending || !gate.ready} title={save.isPending ? t("bang:busy") : !gate.ready ? t("bang:khoa.gate_note") : undefined} onClick={() => save.mutate(undefined)}>Khoá</button></>}>
      <div className="full muted">Khoá chung áp cho mọi chi nhánh và/hoặc mọi loại chứng từ, kể cả chi nhánh mở sau này.</div>
      <Field label="Tháng"><input className="input" type="number" min={1} max={12} value={v.month} onChange={(e) => setV({ ...v, month: Number(e.target.value) })} /></Field>
      <Field label="Năm"><input className="input" type="number" value={v.year} onChange={(e) => setV({ ...v, year: Number(e.target.value) })} /></Field>
      <Field label="Loại chứng từ"><select className="select input" value={v.docType} onChange={(e) => setV({ ...v, docType: e.target.value })}><option value="*">Mọi loại</option>{ALL_TYPES.map((t) => <option key={t} value={t}>{DOC_TYPE_LABELS[t]}</option>)}</select></Field>
      <div className="full"><BranchSelect multiple={false} value={v.branchCode} onChange={(branchCode) => setV({ ...v, branchCode })} label="Chi nhánh (trống = mọi chi nhánh)" /></div>
      <div className="full"><PeriodGateBox gate={gate} locking year={v.year} month={v.month} /></div>
      {save.error && !isDiagBlock(save.error) && <div className="alert alert-bad full">{errorText(save.error)}</div>}
      <AcceptDiagnostics error={save.error} pending={save.isPending} onAccept={(accept) => save.mutate(accept)} />
    </Modal>
  );
}

/* ----------------------------------------------------------------------------------------------- */

function LogTab({ year, month }: { year: number; month: number }) {
  const q = useQuery({ queryKey: ['lock-events', year, month], queryFn: () => api.get<LockEvent[]>('/api/v1/periods/lock-events', { year, month }) });
  return (
    <div style={{ padding: '0 16px 16px' }}>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : !q.data?.length ? <Empty text="Chưa có lần khoá / mở nào trong tháng này" /> : (
        <DataGrid<LockEvent> rows={q.data} rowKey={(e) => e.id} exportName="nhat-ky-khoa-so" columns={[
          { key: 'createdAt', header: 'Lúc', type: 'datetime', width: 140 },
          { key: 'actorName', header: 'Người làm', width: 140 },
          { key: 'action', header: 'Việc', width: 90, value: (e) => (e.action === 'lock' ? 'Khoá' : 'Mở khoá'), render: (e) => (e.action === 'lock' ? <span className="badge badge-warn">Khoá</span> : <span className="badge badge-ok">Mở khoá</span>) },
          { key: 'period', header: 'Kỳ', width: 80 },
          { key: 'branch', header: 'Chi nhánh', width: 110, value: (e) => e.branch ?? 'mọi chi nhánh' },
          { key: 'docType', header: 'Loại chứng từ', width: 150, value: (e) => typeLabel(e.docType) },
          { key: 'reason', header: 'Lý do', value: (e) => e.reason ?? '' },
        ]} />
      )}
    </div>
  );
}

/* ----------------------------------------------------------------------------------------------- */

interface DataLock { lockUntil: string | null; editWithinDays: number; todayOnly: boolean; noCancelForAccountant: boolean; today: string; bypass: boolean }

function DateLockTab() {
  const { t } = useT(); // [2026-12-21 09:33 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: lý do ô / nút bị khoá qua t() (đóng góp)
  const { can } = useAuth();
  const qc = useQueryClient();
  const editable = can('settings:write');
  const q = useQuery({ queryKey: ['data-lock'], queryFn: () => api.get<DataLock>('/api/v1/settings/data-lock') });
  const [v, setV] = useState<DataLock | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (q.data) setV(q.data); }, [q.data]);
  const set = (p: Partial<DataLock>) => { setSaved(false); setV((x) => (x ? { ...x, ...p } : x)); };
  const save = useMutation({
    mutationFn: () => api.put<DataLock>('/api/v1/settings/data-lock', { lockUntil: v!.lockUntil || null, editWithinDays: v!.editWithinDays, todayOnly: v!.todayOnly, noCancelForAccountant: v!.noCancelForAccountant }),
    onSuccess: () => { setSaved(true); void qc.invalidateQueries({ queryKey: ['data-lock'] }); },
  });
  return (
    <div style={{ padding: 16 }}>
      <div className="muted" style={{ marginBottom: 12 }}>
        Các luật dưới đây chặn kế toán viên. Chủ đơn vị, kế toán trưởng và chứng từ gửi sang qua khoá API không bị chặn; khoá kỳ ở tab "Đóng / mở kỳ" vẫn áp cho mọi người.
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : save.error ? errorText(save.error) : null} />
      {!v ? <Loading /> : (
        <div className="form-grid">
          <Field label="Khoá dữ liệu đến ngày" hint="Chứng từ có ngày đến hết ngày này thì không lập, sửa, huỷ được. Bỏ trống = không khoá">
            <NgayInput className="input" value={v.lockUntil ?? ''} disabled={!editable} title={editable ? undefined : t("bang:khoa.view_only")} onChange={(e) => set({ lockUntil: e.target.value || null })} />
          </Field>
          <Field label="Chỉ sửa chứng từ trong (ngày)" hint="Chỉ lập, sửa, huỷ chứng từ có ngày trong số ngày gần nhất này. 0 = không giới hạn">
            <input className="input num" inputMode="numeric" value={v.editWithinDays} disabled={!editable} title={editable ? undefined : t("bang:khoa.view_only")} onChange={(e) => set({ editWithinDays: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0) })} />
          </Field>
          <Field label="Ngày chứng từ" full>
            <label className="checkbox"><input type="checkbox" checked={v.todayOnly} disabled={!editable} title={editable ? undefined : t("bang:khoa.view_only")} onChange={(e) => set({ todayOnly: e.target.checked })} /> Kế toán viên chỉ được lập, sửa phiếu đúng ngày hôm nay (không lập phiếu ngày quá khứ hay tương lai)</label>
          </Field>
          <Field label="Huỷ phiếu" full>
            <label className="checkbox"><input type="checkbox" checked={v.noCancelForAccountant} disabled={!editable} title={editable ? undefined : t("bang:khoa.view_only")} onChange={(e) => set({ noCancelForAccountant: e.target.checked })} /> Kế toán viên không được huỷ phiếu (vẫn sửa được); huỷ phiếu cần kế toán trưởng</label>
          </Field>
          {editable && (
            <div className="full row" style={{ gap: 10 }}>
              <button className="btn btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Ghi</button>
              {saved && <span className="muted">Đã ghi.</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
