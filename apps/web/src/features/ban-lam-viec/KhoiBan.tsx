// [2026-12-23 09:30 PM Nguyễn Văn Thủy] BL-25 — khối của bàn theo mẫu vai: Việc của tôi gom theo ghế (đổi ghế rồi mở), Số của phạm vi + độ đủ, ẩn / hiện khối của tôi (đóng góp)
/**
 * Khối W01 / W05 trên Bàn làm việc:
 *   ViecCuaToi   GET /api/v1/ban-lam-viec/viec — việc của mọi ghế, gom theo ghế; việc của ghế khác: nút "Đổi ghế rồi mở" (POST /api/v1/workspace/switch).
 *   SoPhamVi     GET /api/v1/ban-lam-viec/so-pham-vi — bốn số M01 của nơi ghế phụ trách, luôn kèm số cửa hàng chưa gửi.
 *   AnKhoi       PUT /api/v1/ban-lam-viec/an — ẩn khối khỏi bàn của tôi; hai khối bắt buộc không có nút ẩn.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';

interface ViecGhe { key: string; docNo: string; action: string; branchCode: string; path: string; switchTo: string | null }
interface NhomGhe { id: string; roleLabel: string; placeCode: string | null; current: boolean; items: ViecGhe[] }
interface ViecMoiGhe { current: string | null; total: number; seats: NhomGhe[]; unseated: ViecGhe[] }
interface SoPv { from: string; to: string; branches: string[]; toanDonVi?: boolean; figures: { key: string; label: string; value: number | null; denied: boolean }[]; completeness: { state: 'known' | 'unknown'; note: string; missingCount: number | null } }

export function ViecCuaToi() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ban-viec-moi-ghe'], queryFn: () => api.get<ViecMoiGhe>('/api/v1/ban-lam-viec/viec'), staleTime: 60_000, retry: false });
  const mo = async (v: ViecGhe) => {
    if (v.switchTo) { await api.post('/api/v1/workspace/switch', { seat: v.switchTo }); await qc.invalidateQueries({ queryKey: ['workspace-open'] }); }
    navigate(v.path);
  };
  const d = q.data;
  return (
    <section className="blv-khoi">
      <h3 title="Việc của mọi ghế bạn đang giữ, gom theo ghế. Việc của ghế khác thì đổi ghế rồi mở.">Việc của tôi {d ? <span className="blv-dem">{d.total}</span> : null}</h3>
      {d && !d.total && <div className="muted blv-trong">Các ghế bạn đang giữ không có việc nào chờ.</div>}
      {d?.seats.filter((g) => g.items.length).map((g) => (
        <div key={g.id} className="blv-nhom">
          <div className="blv-nhom-ten">{g.roleLabel}{g.placeCode ? ` @ ${g.placeCode}` : ''}{g.current ? ' (đang ngồi)' : ''} <span className="blv-dem">{g.items.length}</span></div>
          {g.items.slice(0, 8).map((v) => (
            <button key={v.key} type="button" className="blv-dong" onClick={() => void mo(v)} title={v.switchTo ? 'Việc của ghế khác: đổi ghế rồi mở' : 'Mở chứng từ'}>
              <span className="mono">{v.docNo}</span><span>{v.action}</span><span className="muted">{v.branchCode}</span>
              {v.switchTo && <span className="badge badge-warn">Đổi ghế rồi mở</span>}
            </button>
          ))}
        </div>
      ))}
      {d && d.unseated.length > 0 && <div className="muted">Phiếu tôi lập đang chờ: {d.unseated.length}</div>}
    </section>
  );
}

export function SoPhamVi({ ghe }: { ghe: string | null }) {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['ban-so-pham-vi', ghe], queryFn: () => api.get<SoPv>('/api/v1/ban-lam-viec/so-pham-vi', ghe ? { seat: ghe } : {}), staleTime: 60_000, retry: false });
  const d = q.data;
  if (!d) return null;
  const m01 = (kpi: string) => `/app/tra-cuu/kiem-soat-noi-bo?from=${d.from}&to=${d.to}${d.toanDonVi ? '' : `&branchCodes=${d.branches.join(',')}`}&kpi=${kpi}`;
  return (
    <section className="blv-khoi">
      {/* [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — phạm vi gọn: cả đơn vị / vài mã / "N chi nhánh"; danh sách đủ ở chú thích rê chuột (đóng góp) */}
      <h3 title={`Chỉ số của nơi ghế đang ngồi phụ trách, cùng công thức với Trung tâm kiểm soát chuỗi (M01). Phạm vi: ${d.branches.length > 40 ? `${d.branches.slice(0, 40).join(', ')}…` : d.branches.join(', ')}`}>
        Số của phạm vi <span className="muted">{d.toanDonVi ? `Cả đơn vị (${d.branches.length} đơn vị)` : d.branches.length > 3 ? `${d.branches.length} chi nhánh` : d.branches.join(', ')} · {date(d.from)} – {date(d.to)}</span>
      </h3>
      <div className={`muted ${d.completeness.missingCount ? 'canh-bao' : ''}`}>{d.completeness.note}</div>
      <div className="blv-the">
        {d.figures.map((f) => (
          <button key={f.key} type="button" onClick={() => navigate(m01(f.key))} title={f.denied ? 'Không có quyền xem giá vốn' : 'Mở Trung tâm kiểm soát chuỗi cùng phạm vi, cùng kỳ'}>
            {f.label} <b className="num">{f.value === null ? '—' : money(f.value)}</b>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Nút ẩn một khối khỏi bàn của tôi (không có ở khối bắt buộc). */
export function AnKhoi({ khoi, an }: { khoi: string; an: string[] }) {
  const qc = useQueryClient();
  const bam = async () => { await api.put('/api/v1/ban-lam-viec/an', { hidden: [...an, khoi] }); await qc.invalidateQueries({ queryKey: ['workspace-open'] }); };
  return <button type="button" className="btn btn-sm btn-link" onClick={() => void bam()} title="Ẩn khối này khỏi bàn của tôi (hiện lại ở mục Khối đã ẩn)">Ẩn</button>;
}

/** Khối đã ẩn: hiện lại. */
export function KhoiDaAn({ an }: { an: string[] }) {
  const qc = useQueryClient();
  if (!an.length) return null;
  const hien = async () => { await api.put('/api/v1/ban-lam-viec/an', { hidden: [] }); await qc.invalidateQueries({ queryKey: ['workspace-open'] }); };
  return <div className="muted">Đã ẩn {an.length} khối khỏi bàn của bạn. <button type="button" className="btn btn-sm btn-link" onClick={() => void hien()}>Hiện lại</button></div>;
}
