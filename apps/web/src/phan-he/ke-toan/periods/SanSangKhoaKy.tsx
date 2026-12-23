// [2026-12-22 11:05 AM kiennt] BL-11 — khối "Đơn vị nào khoá được kỳ" trên ACC2: mỗi đơn vị khoá được / bị chặn / đã khoá, việc chặn bấm tới màn xử lý (UAT56) (đóng góp)
/**
 * Khoá theo đơn vị, không đợi cả chuỗi (M12, FR56). Nút Khoá gọi POST /api/v1/periods/unit-locks: máy chủ tính lại việc chặn của
 * đúng đơn vị, còn việc chặn thì từ chối và nêu từng việc; không còn thì khoá mọi loại chứng từ của đơn vị qua action khoá kỳ của lõi.
 * Mục chưa có nguồn (hồ sơ ngoại lệ, ca bán khi không đọc được) ghi "chưa có nguồn", không hiện như đã đủ.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { DataGrid } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { MAU_TRANG_THAI, NHAN_TRANG_THAI, locTrangThai, lyDoKhongKhoa, tomTat, type DonViSanSang, type LocTrangThai, type SanSangKy, type Viec } from './san-sang-khoa-ky';

const LOC: { v: LocTrangThai; nhan: string }[] = [
  { v: 'tat_ca', nhan: 'Tất cả' }, { v: 'bi_chan', nhan: 'Bị chặn' }, { v: 'khoa_duoc', nhan: 'Khoá được' }, { v: 'da_khoa', nhan: 'Đã khoá' },
];

function DongViec({ v, mau }: { v: Viec; mau: string }) {
  return (
    <div>
      <span className={mau}>{v.label}</span>
      <span className="muted">: {v.detail}</span>
      {v.link && <> <a href={v.link}>Xử lý</a></>}
    </div>
  );
}

/** Phần hiển thị (không gọi API): bảng đơn vị và câu tóm tắt. */
export function BangSanSang({ data, coQuyen, gateReady, dangKhoa, onKhoa }: {
  data: SanSangKy; coQuyen: boolean; gateReady: boolean; dangKhoa: string | null; onKhoa: (code: string) => void;
}) {
  const [loc, setLoc] = useState<LocTrangThai>(data.totals.blocked ? 'bi_chan' : 'tat_ca');
  const [tim, setTim] = useState('');
  const rows = locTrangThai(data.units, loc, tim);
  return (
    <>
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 6 }}>
        <span>{tomTat(data.totals)}</span>
        <div className="row" style={{ gap: 4 }}>
          {LOC.map((x) => <button key={x.v} type="button" className={`btn btn-sm${loc === x.v ? ' btn-primary' : ''}`} onClick={() => setLoc(x.v)}>{x.nhan}</button>)}
        </div>
        <input className="input" style={{ width: 200 }} value={tim} onChange={(e) => setTim(e.target.value)} placeholder="Tìm đơn vị" aria-label="Tìm đơn vị" />
      </div>
      <DataGrid<DonViSanSang> rows={rows} rowKey={(u) => u.code} maxHeight="360px" exportName={`san-sang-khoa-ky-${data.month}-${data.year}`} columns={[
        { key: 'unit', header: 'Đơn vị', width: 200, value: (u) => `${u.code} ${u.name}`, render: (u) => <><span className="mono">{u.code}</span> <span className="muted">{u.name}</span></> },
        { key: 'status', header: 'Trạng thái', width: 110, value: (u) => NHAN_TRANG_THAI[u.status], render: (u) => <span className={`badge ${MAU_TRANG_THAI[u.status]}`}>{NHAN_TRANG_THAI[u.status]}</span> },
        { key: 'viec', header: 'Việc chặn · cảnh báo · chưa có nguồn', value: (u) => [...u.blockers, ...u.warnings].map((v) => `${v.label}: ${v.detail}`).join('; '), render: (u) => (
          <div style={{ whiteSpace: 'normal' }}>
            {u.blockers.map((v) => <DongViec key={v.key} v={v} mau="text-bad" />)}
            {u.warnings.map((v) => <DongViec key={v.key} v={v} mau="text-warn" />)}
            {u.unknown.map((v) => <DongViec key={v.key} v={v} mau="muted" />)}
          </div>
        ) },
        { key: 'khoa', header: '', width: 90, value: () => '', render: (u) => {
          const lyDo = lyDoKhongKhoa(u, coQuyen, gateReady);
          return (
            <button type="button" className="btn btn-sm" disabled={Boolean(lyDo) || dangKhoa !== null} title={lyDo ?? `Khoá kỳ ${data.month}/${data.year} của ${u.name}`} onClick={() => onKhoa(u.code)}>
              <Lock size={14} /> {dangKhoa === u.code ? 'Đang khoá' : 'Khoá'}
            </button>
          );
        } },
      ]} />
    </>
  );
}

/** Khối trên tab "Đóng / mở kỳ". `acceptSlot`, `laLoiChanDoan`: hộp chấp nhận lỗi chẩn đoán của trang (lõi chặn khoá khi sổ có lỗi toàn vẹn). */
export function SanSangKhoaKy({ year, month, coQuyen, gate, acceptSlot, laLoiChanDoan }: {
  year: number; month: number; coQuyen: boolean;
  gate: { ready: boolean; acknowledge: () => Promise<void> };
  acceptSlot: (error: unknown, pending: boolean, onAccept: (reason: string) => void) => ReactNode;
  laLoiChanDoan: (error: unknown) => boolean;
}) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['period-readiness', year, month], queryFn: () => api.get<SanSangKy>('/api/v1/reports/period-readiness', { year, month }) });
  const [xong, setXong] = useState<string | null>(null);
  const khoa = useMutation({
    mutationFn: async (a: { branchCode: string; accept?: string }) => {
      await gate.acknowledge();
      return api.post('/api/v1/periods/unit-locks', { year, month, branchCode: a.branchCode, acceptDiagnostics: a.accept });
    },
    onSuccess: (_r, a) => {
      setXong(`Đã khoá kỳ ${month}/${year} của ${a.branchCode}.`);
      for (const k of ['period-readiness', 'lock-grid', 'periods', 'lock-events']) void qc.invalidateQueries({ queryKey: [k] });
    },
  });
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 6, padding: '8px 12px', marginBottom: 10 }}>
      <b>Đơn vị nào khoá được kỳ {month}/{year}</b>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : q.data ? (
        <BangSanSang data={q.data} coQuyen={coQuyen} gateReady={gate.ready} dangKhoa={khoa.isPending ? khoa.variables?.branchCode ?? null : null}
          onKhoa={(branchCode) => { setXong(null); khoa.mutate({ branchCode }); }} />
      ) : null}
      {acceptSlot(khoa.error, khoa.isPending, (accept) => khoa.variables && khoa.mutate({ branchCode: khoa.variables.branchCode, accept }))}
      {khoa.error && !laLoiChanDoan(khoa.error) ? <ErrorBox error={errorText(khoa.error)} /> : null}
      {xong && <div className="muted" style={{ marginTop: 6 }}>{xong}</div>}
    </div>
  );
}
