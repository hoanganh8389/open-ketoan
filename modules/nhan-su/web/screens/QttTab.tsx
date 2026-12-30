/**
 * NSU11 thẻ "Tờ khai 05/QTT" (PHASE-044 G18, NT-NS-012): tờ khai quyết toán thuế TNCN năm theo mẫu TT 89/2026 — tờ khai chính, ánh xạ chỉ tiêu
 * đề xuất chờ kế toán xác nhận. Mục I từ bảng đã ghi sổ của năm, mục II từ bảng quyết toán năm đã ghi sổ; đối chiếu [42] bốn quý đã khai;
 * [41] chỉ báo. Ghi nhận đã nộp (lần đầu / bổ sung), huỷ ghi nhận, mở / đóng khai bổ sung năm dùng chung action của 05/KK (kỳ YYYY).
 * Phụ lục 05-1/2/3 ở QttPhuLuc.tsx; tệp XML chờ mẫu của cơ quan thuế.
 */
// [2026-12-18 09:04 PM khanhtd] PHASE-044 — G18 / NT-NS-012: thẻ tờ khai 05/QTT-TNCN ở NSU11 (đóng góp)
// [2026-12-21 09:21 AM khanhtd] PHASE-044 — dòng cần chú ý dùng lớp chung của khung: ct-loi (sai, lệch) / ct-cho (sắp hạn, chờ); lớp cũ không có kiểu nên không hiện màu (đóng góp)
import { useState } from 'react';
import { DataGrid, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { DEADLINE, M, P, QTT_ROWS, money, type PitDeclaration, type QttView } from '../lib';
import { QttPhuLuc } from './QttPhuLuc';
import { ToKhaiNopForm } from './ToKhaiNopForm';

const so = (n: number, count?: boolean) => (count ? String(n) : money(n));
type Line = (typeof QTT_ROWS)[number];

export function QttTab({ today, onNotice, onError }: { today: string; onNotice: (m: string) => void; onError: (m: string | null) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const lastYear = Number(today.slice(0, 4)) - 1;
  const [year, setYear] = useState(lastYear);
  const [nop, setNop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [daNop, setDaNop] = useState<string | null>(null);
  const nb = useNutBang();
  const nbLs = useNutBang();
  const q = useQuery({ queryKey: ['nhan-su', 'to-khai-qtt', year], queryFn: () => api.get<QttView>(`${M}/thue-tncn/quyet-toan-qtt`, { year }) });
  const v = q.data;
  const history = v?.history ?? [];
  const ch = useChonDong(history, (d) => d.id);
  const pick = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ year }, (x) => { setYear(x.year); setDaNop(null); ch.boChon(); }, { year: lastYear });
  const latest = history.find((d) => d.status === 'submitted') ?? null;
  const refresh = () => qc.invalidateQueries({ queryKey: ['nhan-su'] });

  async function huy(d: PitDeclaration) {
    const reason = window.prompt(`Lý do huỷ ghi nhận nộp tờ khai 05/QTT năm ${d.period} (${d.seq ? `bổ sung lần ${d.seq}` : 'lần đầu'})`)?.trim();
    if (!reason) return;
    setBusy(true); onError(null);
    try {
      await api.post(`${M}/thue-tncn/to-khai/${d.id}/huy`, { version: d.rowVersion, reason });
      ch.boChon();
      onNotice(`Đã huỷ ghi nhận nộp tờ khai 05/QTT năm ${d.period}`);
      await refresh();
    } catch (e) { onError(errorText(e)); } finally { setBusy(false); }
  }

  async function moDong(kind: 'mo-bo-sung' | 'dong-bo-sung') {
    const reason = window.prompt(kind === 'mo-bo-sung'
      ? `Lý do mở khai bổ sung năm ${year} (bảng lương / đợt thưởng trong năm sẽ bỏ ghi sổ được tới khi nộp bổ sung)`
      : `Lý do đóng khai bổ sung năm ${year} mà không khai (chỉ được khi số chỉ tiêu không đổi)`)?.trim();
    if (!reason) return;
    setBusy(true); onError(null);
    try {
      await api.post(`${M}/thue-tncn/to-khai/${kind}`, { period: String(year), reason });
      onNotice(kind === 'mo-bo-sung' ? `Đã mở khai bổ sung năm ${year}` : `Đã đóng khai bổ sung năm ${year}, năm khoá lại`);
      await refresh();
    } catch (e) { onError(errorText(e)); } finally { setBusy(false); }
  }

  const changed = new Set<string>(v?.changed ?? []);
  const cols: GridColumn<Line>[] = [
    { key: 'no', header: 'Chỉ tiêu', type: 'code', width: 100 },
    { key: 'label', header: 'Nội dung', width: 380, value: (l) => `${l.label}${l.note ? ` (${l.note})` : ''}${changed.has(l.total) ? ' ●' : ''}` },
    { key: 'res', header: 'Cư trú', type: 'money', width: 140, value: (l) => (v && l.res ? v.figures[l.res] : null), render: (l) => (v && l.res ? so(v.figures[l.res], l.count) : '—') },
    { key: 'non', header: 'Không cư trú', type: 'money', width: 140, value: (l) => (v && l.non ? v.figures[l.non] : null), render: (l) => (v && l.non ? so(v.figures[l.non], l.count) : '—') },
    { key: 'total', header: 'Cộng', type: 'money', width: 150, bold: true, value: (l) => (v ? v.figures[l.total] : null), render: (l) => (v ? so(v.figures[l.total], l.count) : '') },
  ];
  const hCols: GridColumn<PitDeclaration>[] = [
    ch.cot,
    { key: 'seq', header: 'Lần khai', width: 110, value: (d) => (d.seq ? `Bổ sung lần ${d.seq}` : 'Lần đầu') },
    // [2026-12-21 09:09 AM khanhtd] PHASE-044 — cột ngày dùng kiểu date của lưới (dd/mm/yyyy, lọc theo ngày) như các màn khác (đóng góp)
    { key: 'submittedDate', header: 'Ngày nộp', type: 'date', width: 100 },
    { key: 'c33', header: 'Thuế đã khấu trừ [33]', type: 'money', width: 150, value: (d) => (d.figures as unknown as Record<string, number>).c33 ?? 0 },
    { key: 'c44', header: 'Còn phải nộp [44]', type: 'money', width: 140, value: (d) => (d.figures as unknown as Record<string, number>).c44 ?? 0 },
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
          ...(latest && !v.opening ? [{ key: 'mo-bo-sung', label: 'Mở khai bổ sung (cho bỏ ghi sổ bảng trong năm)', onClick: () => { if (!busy) void moDong('mo-bo-sung'); } }] : []),
          ...(v.opening ? [{ key: 'dong-bo-sung', label: 'Đóng khai bổ sung — không khai', onClick: () => { if (!busy) void moDong('dong-bo-sung'); } }] : []),
        ] } : undefined}
        boLoc={bl.boLoc(
          <label>Năm <input className="input" type="number" min={2000} max={2100} value={bl.nhap.year} onChange={(e) => bl.dat('year', Number(e.target.value))} title="Năm quyết toán" style={{ width: 90 }} /></label>,
        )} />
      {q.error && <div className="alert alert-bad" role="alert">{errorText(q.error)}</div>}
      {v && <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div>[01] Kỳ tính thuế: <b>năm {v.year}</b></div>
        <div>[02] / [03]: <b>{latest ? `đã nộp ${latest.seq ? `bổ sung lần ${latest.seq}` : 'lần đầu'}` : 'chưa nộp'}</b> · lần tới: {lan}</div>
        <div>Hạn nộp <span className="badge" style={DEADLINE[v.state].style}>{v.deadline} · {v.state === 'da-nop' ? 'Đã nộp' : DEADLINE[v.state].label}</span></div>
        <div className="muted">Ánh xạ chỉ tiêu theo NT-NS-012, kế toán soát 21/12/2026. [04]–[14] khai trên cổng thuế.</div>
      </div>}
      {v?.opening && <div className="alert alert-warn" role="status">
        Năm {v.year} <b>đang mở khai bổ sung</b> ({v.opening.openedBy}: {v.opening.reason}) — bảng lương / đợt thưởng trong năm bỏ ghi sổ được. Sửa xong thì <b>Ghi nhận đã nộp (bổ sung lần {v.next.seq})</b>, năm tự khoá lại.
      </div>}
      <DataGrid<Line> gon maxHeight="none" exportRef={nb.xuat} columnsRef={nb.cot} rows={v ? QTT_ROWS : []} columns={cols} rowKey={(l) => l.no} storageKey="nhan-su-to-khai-qtt"
        exportName={`to-khai-05qtt-${year}`} emptyText="Đang tải…" />
      {v && <div className="card-body" style={{ display: 'grid', gap: 4 }}>
        <b>Kiểm tra trước khi nộp</b>
        {blocks.map((f) => <div key={f.code} style={{ color: '#8C1D18' }}>✗ {f.title}</div>)}
        {!blocks.length && <div style={{ color: '#165C35' }}>✓ [16] ≤ [15]; [30] ≤ [22]</div>}
        {warns.map((f, i) => <div key={`${f.code}-${i}`} style={{ color: '#5C3B00' }}>⚠ {f.title}</div>)}
        {!warns.length && <div style={{ color: '#165C35' }}>✓ [33] khớp [42] của bốn tờ khai quý đã nộp</div>}
        {v.small.people > 0 && <div className="muted">[41] chỉ báo: {v.small.people} người quyết toán còn phải nộp từ 50.000 đ trở xuống, cộng {money(v.small.amount)} đ — phần mềm chưa tự miễn (chờ kế toán chốt).</div>}
        {v.next.kind === 'bo-sung' && (v.changed.length
          ? <div style={{ color: '#5C3B00' }}>⚠ Số liệu đổi so với lần đã nộp (dòng có ●) — cần khai bổ sung lần {v.next.seq}</div>
          : <div className="muted">Số liệu khớp lần đã nộp.</div>)}
        <div className="muted">Nguồn: bảng lương / đợt thưởng / quyết toán nghỉ việc / bảng chi cộng tác viên đã ghi sổ có kỳ chi {v.from} → {v.to}; mục II từ bảng quyết toán năm đã ghi sổ. Tệp XML chờ mẫu của cơ quan thuế.</div>
      </div>}
      {v && <div className="card-body" style={{ display: 'grid', gap: 6 }}>
        <b>Đối chiếu [42] bốn quý</b>
        <DataGrid gon maxHeight="none" rows={v.quarters} rowKey={(r) => r.period} storageKey="nhan-su-to-khai-qtt-quy" exportName={`doi-chieu-quy-${year}`}
          rowClassName={(r) => (r.declared === null ? (r.now ? 'ct-cho' : '') : r.declared !== r.now ? 'ct-cho' : '')}
          columns={[
            { key: 'period', header: 'Quý', type: 'code', width: 100 },
            { key: 'declared', header: '[42] đã khai', type: 'money', width: 150, value: (r) => r.declared ?? '', render: (r) => (r.declared === null ? 'chưa nộp' : money(r.declared)) },
            { key: 'now', header: 'Số nay', type: 'money', width: 150 },
          ]} />
      </div>}
      {v && <QttPhuLuc year={year} declarationId={daNop} onBack={() => setDaNop(null)} />}
      {history.length > 0 && <>
        <ThanhDanhSach lamMoi={() => void q.refetch()} bang={nbLs}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!pick?.hasAnnexes} onClick={() => pick && setDaNop(pick.id)}
              title={pick && !pick.hasAnnexes ? 'Lần ghi nhận này có trước khi phần mềm lưu kèm phụ lục' : 'Mở ba phụ lục như lúc ghi nhận nộp'}>Phụ lục đã nộp</button>
            <button type="button" className="btn btn-sm" disabled={(busy || !pick || pick.status !== 'submitted' || pick.id !== latest?.id) || !!khoa(P.tncnDuyet)}
              title={khoa(P.tncnDuyet) ?? (pick && pick.id !== latest?.id ? 'Chỉ huỷ được lần nộp mới nhất' : 'Huỷ ghi nhận nộp nhầm (giữ bản ghi, kèm lý do)')} onClick={() => pick && void huy(pick)}>Huỷ ghi nhận</button>
          </> }} />
        <DataGrid<PitDeclaration> gon exportRef={nbLs.xuat} columnsRef={nbLs.cot} rows={history} columns={hCols} rowKey={(d) => d.id} storageKey="nhan-su-to-khai-qtt-lan"
          exportName={`to-khai-05qtt-lan-nop-${year}`} emptyText="Chưa nộp lần nào." />
      </>}
      {nop && v && <ToKhaiNopForm view={v} onClose={() => setNop(false)} onDone={onNotice} />}
    </>
  );
}
