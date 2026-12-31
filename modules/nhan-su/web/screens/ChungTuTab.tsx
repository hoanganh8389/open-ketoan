/**
 * NSU11 thẻ Chứng từ khấu trừ (PHASE-044 G16, NT-NS-008): danh sách chứng từ khấu trừ thuế TNCN đã cấp trong năm — số, ngày, nhân viên, số thuế,
 * trạng thái, lệch với bảng lương hiện tại. Thêm = lập; tích một dòng: In, Huỷ (lý do), Lập thay thế (dòng đã huỷ). Chưa ký số / gửi cơ quan thuế.
 */
// [2026-12-18 08:47 AM khanhtd] PHASE-044 — G16 / NT-NS-008: thẻ chứng từ khấu trừ thuế TNCN (đóng góp)
import { useState } from 'react';
import { DataGrid, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { inChungTuKhauTru } from '../in-ctkt';
import { M, P, PIT_CERT_FIGURE, money, type PitCert } from '../lib';
import { ChungTuForm } from './ChungTuForm';

export function ChungTuTab({ today, onNotice, onError }: { today: string; onNotice: (m: string) => void; onError: (m: string | null) => void }) {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [form, setForm] = useState<{ replaces: PitCert | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['nhan-su', 'chung-tu', year], queryFn: () => api.get<{ year: number; items: PitCert[]; stale: number }>(`${M}/thue-tncn/chung-tu`, { year }) });
  const rows = q.data?.items ?? [];
  const ch = useChonDong(rows, (c) => c.id);
  const pick = ch.so === 1 ? ch.daChon[0]! : null;
  const nb = useNutBang();
  const bl = useBoLoc({ year }, (v) => { setYear(v.year); ch.boChon(); }, { year: Number(today.slice(0, 4)) });
  const replaced = new Set(rows.map((c) => c.replacesId).filter(Boolean));

  async function huy(c: PitCert) {
    const reason = window.prompt(`Lý do huỷ chứng từ ${c.symbol} số ${c.no} (${c.snapshot.employee.code})`)?.trim();
    if (!reason) return;
    setBusy(true); onError(null);
    try {
      await api.post(`${M}/thue-tncn/chung-tu/${c.id}/huy`, { version: c.version, reason });
      ch.boChon();
      onNotice(`Đã huỷ chứng từ số ${c.no} — lập thay thế nếu cần cấp lại`);
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'chung-tu'] });
    } catch (e) { onError(errorText(e)); } finally { setBusy(false); }
  }

  const cols: GridColumn<PitCert>[] = [
    ch.cot,
    { key: 'symbol', header: 'Ký hiệu', type: 'code', width: 90 },
    { key: 'no', header: 'Số', type: 'code', width: 90 },
    // [2026-12-21 09:09 AM khanhtd] PHASE-044 — cột ngày dùng kiểu date của lưới (dd/mm/yyyy, lọc theo ngày) như các màn khác (đóng góp)
    { key: 'issueDate', header: 'Ngày lập', type: 'date', width: 100 },
    { key: 'employee', header: 'Nhân viên', width: 200, value: (c) => `${c.snapshot.employee.code} — ${c.snapshot.employee.name}` },
    { key: 'months', header: 'Tháng', width: 80, value: (c) => (c.fromMonth === c.toMonth ? String(c.fromMonth) : `${c.fromMonth}–${c.toMonth}`) },
    { key: 'taxable', header: 'Thu nhập chịu thuế', type: 'money', width: 130, value: (c) => c.snapshot.figures.taxable },
    { key: 'pit', header: 'Thuế đã khấu trừ', type: 'money', width: 120, value: (c) => c.snapshot.figures.pit },
    { key: 'status', header: 'Trạng thái', width: 200, value: (c) => (c.status === 'cancelled' ? `Đã huỷ — ${c.cancelledReason ?? ''}`
      : c.stale ? `Lệch: ${(c.changed ?? []).map((k) => PIT_CERT_FIGURE[k]).join(', ')}` : c.replacesNo ? `Thay thế số ${c.replacesNo}` : 'Còn hiệu lực') },
  ];
  return (
    <>
      <ThanhDanhSach lamMoi={() => void q.refetch()} bang={nb}
        them={{ quyen: P.tncnLap, chinh: { key: 'lap', label: '+ Lập chứng từ', onClick: () => { onError(null); setForm({ replaces: null }); } }, luaChon: [] }}
        boLoc={bl.boLoc(
          <label>Năm <input className="input" type="number" min={2000} max={2100} value={bl.nhap.year} onChange={(e) => bl.dat('year', Number(e.target.value))} title="Năm trả thu nhập" style={{ width: 90 }} /></label>,
        )}
        chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
          <button type="button" className="btn btn-sm" disabled={!pick} onClick={() => pick && inChungTuKhauTru(pick)} title="In / lưu PDF chứng từ (chưa ký số)">In</button>
          <button type="button" className="btn btn-sm" disabled={(busy || !pick || pick.status !== 'active') || !!khoa(P.tncnLap)} onClick={() => pick && void huy(pick)}
            title={khoa(P.tncnLap) ?? "Huỷ chứng từ (giữ số, kèm lý do)"}>Huỷ</button>
          <button type="button" className="btn btn-sm" disabled={(!pick || pick.status !== 'cancelled' || replaced.has(pick.id)) || !!khoa(P.tncnLap)}
            onClick={() => { if (pick) { onError(null); setForm({ replaces: pick }); } }} title={khoa(P.tncnLap) ?? "Lập chứng từ mới thay cho chứng từ đã huỷ"}>Lập thay thế</button>
        </> }} />
      <DataGrid<PitCert> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={cols} rowKey={(c) => c.id} storageKey="nhan-su-chung-tu-kt"
        exportName={`chung-tu-khau-tru-${year}`} emptyText="Chưa cấp chứng từ khấu trừ nào trong năm." onRowDoubleClick={(c) => inChungTuKhauTru(c)} />
      <div className="muted" style={{ padding: '6px 10px' }}>
        {rows.filter((c) => c.status === 'active').length} chứng từ còn hiệu lực · thuế {money(rows.filter((c) => c.status === 'active').reduce((a, c) => a + c.snapshot.figures.pit, 0))} đ
        {q.data?.stale ? <> · <b>{q.data.stale} chứng từ lệch với bảng lương hiện tại</b> — huỷ và lập thay thế</> : null}. Bấm đúp một dòng để in. Chưa ký số, chưa gửi cơ quan thuế.
      </div>
      {form && <ChungTuForm year={year} replaces={form.replaces} existing={rows} onClose={() => setForm(null)}
        onDone={(c) => { setForm(null); onNotice(`Đã lập chứng từ ${c.symbol} số ${c.no} — ${c.snapshot.employee.code}, thuế ${money(c.snapshot.figures.pit)} đ`); }} />}
    </>
  );
}
