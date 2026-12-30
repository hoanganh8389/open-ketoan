/**
 * NSU11 thẻ "Tờ khai 05/KK" (PHASE-044 G08, mockup "Tờ khai 05/KK-TNCN"): số chỉ tiêu của quý theo mẫu TT 89/2026 tách cư trú / không cư trú,
 * khối kiểm trước khi nộp, hạn nộp (cuối tháng đầu quý sau, tô vàng còn ≤ 5 ngày, đỏ quá hạn), các lần đã nộp. Nút Ghi nhận đã nộp (lần đầu /
 * khai bổ sung) và Huỷ ghi nhận (lần mới nhất) cho người có quyền duyệt thuế TNCN. Xuất XML chờ mẫu / XSD — chưa có nút.
 * G10: Mở khai bổ sung (lý do) / Đóng không khai; bảng 01/KHBS (đã khai / nay / chênh); đối chiếu 3335 theo quý.
 */
// [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): thẻ tờ khai 05/KK-TNCN ở NSU11 (đóng góp)
// [2026-12-18 08:24 AM khanhtd] PHASE-044 — G10 / NT-NS-007: mở / đóng khai bổ sung, 01/KHBS, đối chiếu 3335 (đóng góp)
// [2026-12-21 09:21 AM khanhtd] PHASE-044 — dòng cần chú ý dùng lớp chung của khung: ct-loi (sai, lệch) / ct-cho (sắp hạn, chờ); lớp cũ không có kiểu nên không hiện màu (đóng góp)
import { useState } from 'react';
import { DataGrid, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, useT, type GridColumn } from '@ketoan/ui-kit';
import { DEADLINE, M, P, PIT_ROWS, money, type PbtRow, type Pit3335, type Pit3335Check, type PitDeclView, type PitDeclaration } from '../lib';
import { ToKhaiNopForm } from './ToKhaiNopForm';

const quarterOf = (d: string) => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
const so = (n: number, count?: boolean) => (count ? String(n) : money(n));
type Line = (typeof PIT_ROWS)[number];

/** Cột phụ lục 05-1/PBT-KK-TNCN (Thông tư 89/2026/TT-BTC). */
const PBT_COLS: GridColumn<PbtRow>[] = [
  { key: 'stt', header: '[06] STT', width: 70, value: (r) => String(r.stt) },
  { key: 'name', header: '[07] Trụ sở chính / đơn vị phụ thuộc, địa điểm kinh doanh', width: 230, value: (r) => (r.hq ? r.name : `${r.branchCode} — ${r.name}`) },
  { key: 'taxCode', header: '[08] MST / mã địa điểm', type: 'code', width: 150, value: (r) => r.taxCode || '— chưa có' },
  { key: 'ward', header: '[08a] Xã / phường', width: 120, value: () => '' },
  { key: 'province', header: '[08b] Tỉnh / thành phố', width: 140 },
  { key: 'taxAuthority', header: '[09] Cơ quan thuế quản lý', width: 200, value: (r) => r.taxAuthority || '— chưa khai' },
  { key: 'c10', header: '[10] TNCT trả cho cá nhân', type: 'money', sum: true, width: 150 },
  { key: 'c11', header: '[11] TNCT thuộc diện khấu trừ', type: 'money', sum: true, width: 150 },
  { key: 'c12', header: '[12] Số cá nhân nhận thu nhập', type: 'number', sum: true, width: 120 },
  { key: 'c13', header: '[13] Số cá nhân phát sinh khấu trừ', type: 'number', sum: true, width: 130 },
  { key: 'c14', header: '[14] Thuế đã khấu trừ', type: 'money', sum: true, bold: true, width: 140 },
];

export function ToKhaiTab({ today, onNotice, onError }: { today: string; onNotice: (m: string) => void; onError: (m: string | null) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const { t } = useT();
  const [period, setPeriod] = useState(() => quarterOf(today));
  const [nop, setNop] = useState(false);
  const [busy, setBusy] = useState(false);
  const nb = useNutBang();
  const nbLs = useNutBang();
  const nbPbt = useNutBang();
  const [account, setAccount] = useState('');
  const [shown, setShown] = useState('');
  const rec = useQuery({ queryKey: ['nhan-su', 'to-khai-tncn', '3335', period, shown], queryFn: () => api.get<Pit3335>(`${M}/thue-tncn/to-khai/doi-chieu-3335`, { period, account: shown || undefined }) });
  const q = useQuery({ queryKey: ['nhan-su', 'to-khai-tncn', period], queryFn: () => api.get<PitDeclView>(`${M}/thue-tncn/to-khai`, { period }) });
  const v = q.data;
  const history = v?.history ?? [];
  const ch = useChonDong(history, (d) => d.id);
  const pick = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ period }, (x) => { setPeriod(x.period); ch.boChon(); }, { period: quarterOf(today) });
  const latest = history.find((d) => d.status === 'submitted') ?? null;

  async function huy(d: PitDeclaration) {
    const reason = window.prompt(`Lý do huỷ ghi nhận nộp tờ khai quý ${d.period} (${d.seq ? `bổ sung lần ${d.seq}` : 'lần đầu'})`)?.trim();
    if (!reason) return;
    setBusy(true); onError(null);
    try {
      await api.post(`${M}/thue-tncn/to-khai/${d.id}/huy`, { version: d.rowVersion, reason });
      ch.boChon();
      onNotice(`Đã huỷ ghi nhận nộp tờ khai quý ${d.period}`);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'to-khai-tncn'] });
    } catch (e) { onError(errorText(e)); } finally { setBusy(false); }
  }

  async function moDong(kind: 'mo-bo-sung' | 'dong-bo-sung') {
    const reason = window.prompt(kind === 'mo-bo-sung'
      ? `Lý do mở khai bổ sung quý ${period} (bảng lương / đợt thưởng trong quý sẽ bỏ ghi sổ được tới khi nộp bổ sung)`
      : `Lý do đóng khai bổ sung quý ${period} mà không khai (chỉ được khi số chỉ tiêu không đổi)`)?.trim();
    if (!reason) return;
    setBusy(true); onError(null);
    try {
      await api.post(`${M}/thue-tncn/to-khai/${kind}`, { period, reason });
      onNotice(kind === 'mo-bo-sung' ? `Đã mở khai bổ sung quý ${period}` : `Đã đóng khai bổ sung quý ${period}, quý khoá lại`);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'to-khai-tncn'] });
    } catch (e) { onError(errorText(e)); } finally { setBusy(false); }
  }

  const changed = new Set(v?.changed ?? []);
  const cols: GridColumn<Line>[] = [
    { key: 'no', header: 'Chỉ tiêu', type: 'code', width: 90 },
    { key: 'label', header: 'Nội dung', width: 360, value: (l) => `${l.label}${l.note ? ` (${l.note})` : ''}${changed.has(l.total) ? ' ●' : ''}` },
    { key: 'res', header: 'Cư trú', type: 'money', width: 140, value: (l) => (v && l.res ? v.figures[l.res] : null), render: (l) => (v && l.res ? so(v.figures[l.res], l.count) : '—') },
    { key: 'non', header: 'Không cư trú', type: 'money', width: 140, value: (l) => (v && l.non ? v.figures[l.non] : null), render: (l) => (v && l.non ? so(v.figures[l.non], l.count) : '—') },
    { key: 'total', header: 'Cộng', type: 'money', width: 150, bold: true, value: (l) => (v ? v.figures[l.total] : null), render: (l) => (v ? so(v.figures[l.total], l.count) : '') },
  ];
  const hCols: GridColumn<PitDeclaration>[] = [
    ch.cot,
    { key: 'seq', header: 'Lần khai', width: 110, value: (d) => (d.seq ? `Bổ sung lần ${d.seq}` : 'Lần đầu') },
    // [2026-12-21 09:09 AM khanhtd] PHASE-044 — cột ngày dùng kiểu date của lưới (dd/mm/yyyy, lọc theo ngày) như các màn khác (đóng góp)
    { key: 'submittedDate', header: 'Ngày nộp', type: 'date', width: 100 },
    { key: 'c42', header: 'Thuế đã khấu trừ [42]', type: 'money', width: 150, value: (d) => d.figures.c42 },
    { key: 'c15', header: 'Số người [15]', width: 90, value: (d) => String(d.figures.c15) },
    { key: 'status', header: 'Trạng thái', width: 110, value: (d) => (d.status === 'submitted' ? 'Đã nộp' : 'Đã huỷ') },
    { key: 'note', header: 'Ghi chú', width: 220, value: (d) => d.cancelledReason ?? d.note },
    { key: 'createdBy', header: 'Người ghi nhận', width: 140 },
  ];
  const blocks = v?.findings.filter((f) => f.level === 'block') ?? [];
  const warns = v?.findings.filter((f) => f.level === 'warn') ?? [];
  const lan = v ? (v.next.kind === 'lan-dau' ? 'lần đầu' : `bổ sung lần ${v.next.seq}`) : '';
  return (
    <>
      <ThanhDanhSach lamMoi={() => void q.refetch()} bang={nb}
        them={v ? { quyen: P.tncnDuyet, chinh: { key: 'nop', label: `Ghi nhận đã nộp (${lan})`, onClick: () => { onError(null); setNop(true); } }, luaChon: [
          ...(latest && !v.opening ? [{ key: 'mo-bo-sung', label: 'Mở khai bổ sung (cho bỏ ghi sổ bảng trong quý)', onClick: () => { if (!busy) void moDong('mo-bo-sung'); } }] : []),
          ...(v.opening ? [{ key: 'dong-bo-sung', label: 'Đóng khai bổ sung — không khai', onClick: () => { if (!busy) void moDong('dong-bo-sung'); } }] : []),
        ] } : undefined}
        boLoc={bl.boLoc(
          <label>Quý <input className="input" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value.trim())} placeholder="YYYY-Q1" title="Quý YYYY-Q1…Q4" style={{ width: 100 }} /></label>,
        )} />
      {q.error && <div className="alert alert-bad" role="alert">{errorText(q.error)}</div>}
      {v && <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div>[01] Kỳ tính thuế: <b>quý {v.period.slice(6)} năm {v.period.slice(0, 4)}</b></div>
        <div>[02] / [03]: <b>{latest ? `đã nộp ${latest.seq ? `bổ sung lần ${latest.seq}` : 'lần đầu'}` : 'chưa nộp'}</b> · lần tới: {lan}</div>
        <div>Hạn nộp <span className="badge" style={DEADLINE[v.state].style}>{v.deadline} · {v.state === 'da-nop' ? 'Đã nộp' : DEADLINE[v.state].label}</span></div>
        <div>[14] Phân bổ cho chi nhánh khác tỉnh: <b>{v.allocation?.c14 ? 'có — kèm phụ lục 05-1/PBT-KK-TNCN' : 'không'}</b>{v.hqProvince ? ` · tỉnh trụ sở: ${v.hqProvince}` : ''}</div>
        <div className="muted">[04]–[10] người nộp thuế lấy từ hồ sơ sổ khi khai trên cổng thuế.</div>
      </div>}
      {v?.opening && <div className="alert alert-warn" role="status">
        Quý {v.period} <b>đang mở khai bổ sung</b> ({v.opening.openedBy}: {v.opening.reason}) — bảng lương / đợt thưởng trong quý bỏ ghi sổ được. Sửa xong thì <b>Ghi nhận đã nộp (bổ sung lần {v.next.seq})</b>, quý tự khoá lại.
      </div>}
      <DataGrid<Line> gon maxHeight="none" exportRef={nb.xuat} columnsRef={nb.cot} rows={v ? PIT_ROWS : []} columns={cols} rowKey={(l) => l.no} storageKey="nhan-su-to-khai-tncn"
        exportName={`to-khai-05kk-${period}`} emptyText="Đang tải…" />
      {v && <div className="card-body" style={{ display: 'grid', gap: 4 }}>
        <b>Kiểm tra trước khi nộp</b>
        {blocks.map((f) => <div key={f.code} style={{ color: '#8C1D18' }}>✗ {f.title}</div>)}
        {!blocks.length && <div style={{ color: '#165C35' }}>✓ [16] ≤ [15]; [23] ≤ [20]; [42] &lt; [29] và [42] &lt; [32]</div>}
        {warns.map((f) => <div key={f.code} style={{ color: '#5C3B00' }}>⚠ {f.title}</div>)}
        {!warns.length && v.figures.c42 > 0 && <div style={{ color: '#165C35' }}>✓ Đã nộp thuế (3335) đủ {money(v.paid)} đ</div>}
        {v.next.kind === 'bo-sung' && (v.changed.length
          ? <div style={{ color: '#5C3B00' }}>⚠ Số liệu đổi so với lần đã nộp (dòng có ●) — cần khai bổ sung lần {v.next.seq}</div>
          : !v.changedAllocation?.length && <div className="muted">Số liệu khớp lần đã nộp.</div>)}
        {(v.changedAllocation?.length ?? 0) > 0 && <div style={{ color: '#5C3B00' }}>⚠ {t('nhan-su:pit_return.allocation_changed', { branches: v.changedAllocation!.join(', ') })}</div>}
        <div className="muted">Nguồn: bảng lương / đợt thưởng đã ghi sổ có kỳ chi {v.from} → {v.to}, cả đơn vị (xem chi tiết ở thẻ Bảng kê). Quý đã nộp: không bỏ ghi sổ bảng trong quý được. Tệp XML chờ mẫu / XSD của cơ quan thuế.</div>
      </div>}
      {/* [2026-12-18 08:39 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phụ lục 05-1/PBT, thuế theo chi nhánh của bảng (đóng góp) */}
      {v?.allocation?.c14 && <div className="card-body" style={{ display: 'grid', gap: 6 }}>
        <b>Phụ lục 05-1/PBT-KK-TNCN — thuế đã khấu trừ của chi nhánh khác tỉnh</b>
        {/* [2026-12-21 10:34 AM khanhtd] PHASE-044 — G09 / NT-NS-015: đủ cột [06]–[14] của mẫu TT 89/2026, dòng trụ sở chính, có nút xuất (đóng góp) */}
        <ThanhDanhSach lamMoi={() => void q.refetch()} bang={nbPbt} />
        <DataGrid<PbtRow> gon maxHeight="none" exportRef={nbPbt.xuat} columnsRef={nbPbt.cot} rows={v.allocation.form ?? []} rowKey={(r) => r.branchCode || 'tru-so'} storageKey="nhan-su-to-khai-pbt-tt89"
          exportName={`05-1-PBT-KK-TNCN-${period}`} exportTitle={`Phụ lục 05-1/PBT-KK-TNCN — quý ${period}`} columns={PBT_COLS} />
        <div className="muted">Trụ sở chính gồm mọi chi nhánh cùng tỉnh trụ sở. Σ [10] = [20], Σ [11] = [29], Σ [14] = [42] của tờ khai; người nhận thu nhập ở hai nơi đếm ở cả hai nên Σ [12] có thể lớn hơn [15]. Tỉnh của chi nhánh lấy từ đơn vị BHXH (NSU17), tỉnh và mã số thuế trụ sở khai ở NSU09; [08a] xã / phường chưa có dữ liệu, điền tay.</div>
      </div>}
      {(v?.khbs?.length ?? 0) > 0 && <div className="card-body" style={{ display: 'grid', gap: 6 }}>
        <b>Chênh lệch cho tờ khai bổ sung 01/KHBS (so lần nộp {latest?.seq ? `bổ sung lần ${latest.seq}` : 'đầu'})</b>
        <DataGrid gon maxHeight="none" rows={v!.khbs!} rowKey={(r) => r.key} storageKey="nhan-su-to-khai-khbs" exportName={`01-KHBS-${period}`}
          columns={[
            { key: 'key', header: 'Chỉ tiêu', type: 'code', width: 90, value: (r) => `[${r.key.slice(1)}]` },
            { key: 'label', header: 'Nội dung', width: 320 },
            { key: 'declared', header: 'Đã khai', type: 'money', width: 140 },
            { key: 'now', header: 'Số điều chỉnh', type: 'money', width: 140 },
            { key: 'diff', header: 'Chênh lệch', type: 'money', bold: true, width: 140 },
          ]} />
      </div>}
      <div className="card-body" style={{ display: 'grid', gap: 6 }}>
        <b>Đối chiếu 3335 quý {period}</b>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <label>Tài khoản thuế TNCN trên sổ <input className="input" value={account} onChange={(e) => setAccount(e.target.value.replace(/\D/g, ''))} placeholder="vd 3335" title="Số tài khoản thuế TNCN phải nộp — module không tự biết tài khoản" style={{ width: 120 }} /></label>
          <button type="button" className="btn btn-sm" disabled={!/^\d{1,10}$/.test(account)} onClick={() => setShown(account)} title="Xem phát sinh và số dư sổ của tài khoản trong quý, mọi chi nhánh">Xem sổ</button>
        </div>
        {rec.data && <>
          <div className="muted">Thuế khấu trừ trên bảng {money(rec.data.withheld)} đ · [42] đã khai {rec.data.declared === null ? 'chưa nộp' : `${money(rec.data.declared)} đ`} · đã nộp {money(rec.data.paid)} đ
            {rec.data.ledger && <> · sổ {rec.data.ledger.account}: phát sinh Có {money(rec.data.ledger.credit)} đ, Nợ {money(rec.data.ledger.debit)} đ, dư Có cuối quý {money(rec.data.ledger.closing)} đ</>}</div>
          <DataGrid<Pit3335Check> gon maxHeight="none" rows={rec.data.checks} rowKey={(r) => r.key} storageKey="nhan-su-to-khai-3335" exportName={`doi-chieu-3335-${period}`}
            rowClassName={(r) => (r.state === 'mismatch' ? 'ct-loi' : '')}
            columns={[
              { key: 'label', header: 'So sánh', width: 320 },
              { key: 'left', header: 'Số thứ nhất', type: 'money', width: 140 },
              { key: 'right', header: 'Số thứ hai', type: 'money', width: 140, value: (r) => r.right ?? '' },
              { key: 'state', header: 'Kết quả', width: 120, value: (r) => (r.state === 'match' ? 'Khớp' : r.state === 'mismatch' ? 'Lệch' : 'Chưa có số') },
            ]} />
          <div className="muted">Chỉ để xem: chặn khoá sổ tháng khi 3335 lệch cần lõi hỗ trợ (đề xuất đã ghi).</div>
        </>}
      </div>
      {history.length > 0 && <>
        <ThanhDanhSach lamMoi={() => void q.refetch()} bang={nbLs}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(busy || !pick || pick.status !== 'submitted' || pick.id !== latest?.id) || !!khoa(P.tncnDuyet)}
              title={khoa(P.tncnDuyet) ?? (pick && pick.id !== latest?.id ? 'Chỉ huỷ được lần nộp mới nhất' : 'Huỷ ghi nhận nộp nhầm (giữ bản ghi, kèm lý do)')} onClick={() => pick && void huy(pick)}>Huỷ ghi nhận</button>
          </> }} />
        <DataGrid<PitDeclaration> gon exportRef={nbLs.xuat} columnsRef={nbLs.cot} rows={history} columns={hCols} rowKey={(d) => d.id} storageKey="nhan-su-to-khai-tncn-lan"
          exportName={`to-khai-05kk-lan-nop-${period}`} emptyText="Chưa nộp lần nào." />
      </>}
      {nop && v && <ToKhaiNopForm view={v} onClose={() => setNop(false)} onDone={onNotice} />}
    </>
  );
}
