// [2026-12-22 11:50 PM Nguyễn Văn Thủy] KHUNG-ERP — Bàn làm việc: trang mở đầu của mọi người dùng, xoay quanh việc cần làm và chứng từ (đóng góp)
/**
 * BÀN LÀM VIỆC (/). Mở phần mềm là biết hôm nay phải làm gì:
 *  - Việc cần làm: luật việc khai trong sổ chức năng × sổ chứng từ chung + việc phân hệ tự tính (GET /api/v1/khong-gian),
 *    chỉ việc người dùng có quyền xử lý, trong chi nhánh đang làm việc. Bấm là mở đúng danh sách đã lọc.
 *  - Chứng từ chờ tôi: từng chứng từ cần đúng người ở đúng chi nhánh (GET /api/v1/queue/mine).
 *  - Phiếu tôi đang dở: nháp / chờ duyệt do chính tôi lập.
 *  - Phân hệ của tôi: chỉ phân hệ có chức năng được dùng (theo sổ chức năng), chứng từ lập nhanh, lối vào quy trình.
 * Không thẻ số liệu, không biểu đồ: số liệu tài chính ở Tổng quan (/tong-quan).
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, money } from '@/lib/format';
import { useWorkBranch } from '@/lib/workBranch';
import { useWorkBranchName } from '@/components/ChiNhanhLamViec';
import { ErrorBox, Loading } from '@/components/ui';
import { GonIcon } from '../../layout/SideNav';
import { groupHome } from '../../layout/menu-gon';

type Muc = 'loi' | 'canh-bao' | 'thong-tin';
interface ViecDto { key: string; ten: string; so: number; muc: Muc; moTai: string; phanHe: string; cuNhat?: string | null; soTien?: number }
interface CNDto { id: string; ma: string; ten: string; loai: string; nhom: string; duongDan: string; chinh: boolean; thaoTac: Record<string, boolean> }
interface PhanHeDto { key: string; ten: string; icon: string; moTa: string; chucNang: CNDto[] }
interface DangLamDto { docRef: string; loai: string; so: string; ngay: string | null; tieuDe: string; trangThai: string; tongTien: number; chiNhanh: string; moTai: string | null }
interface KhongGian { chiNhanh: string | null; caDonVi: boolean; phanHe: PhanHeDto[]; viec: ViecDto[]; dangLam: DangLamDto[] }
interface Task { key: string; source: string; docNo: string; action: string; branchCode: string; path: string; dueAt: string | null }
type TaskGroup = 'todo' | 'approve' | 'returned' | 'overdue' | 'waiting';
interface Mine { tasks: Record<TaskGroup, Task[]>; counts: Record<TaskGroup | 'total', number> }

const MUC_TEN: Record<Muc, string> = { loi: 'Lỗi, phải xử lý ngay', 'canh-bao': 'Cần xử lý', 'thong-tin': 'Theo dõi' };
const NHOM_VIEC: { key: TaskGroup; ten: string }[] = [
  { key: 'todo', ten: 'Cần làm' }, { key: 'approve', ten: 'Chờ tôi duyệt' }, { key: 'returned', ten: 'Bị trả lại' }, { key: 'overdue', ten: 'Quá hạn' }, { key: 'waiting', ten: 'Chờ người khác' },
];
const TRANG_THAI: Record<string, string> = { draft: 'Nháp', pending: 'Chờ duyệt' };
/** Phân hệ → trang quy trình của nhóm menu tương ứng (có sơ đồ các bước). */
const QUY_TRINH: Record<string, string> = {
  'mua-hang': 'mua-hang', 'ban-hang': 'ban-hang', kho: 'kho', quy: 'tien-mat', 'ke-toan': 'tong-hop', 'tai-san': 'tscd',
  'danh-muc': 'danh-muc', 'nhan-su': 'nhan-su', thue: 'thue', 'ke-hoach': 'ngan-sach',
};
const soNgay = (d?: string | null) => (d ? Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000)) : null);

export function BanLamViecPage() {
  const { user } = useAuth();
  const cn = useWorkBranch();
  const { name: tenCn } = useWorkBranchName();
  const kg = useQuery({ queryKey: ['khong-gian', cn], queryFn: () => api.get<KhongGian>('/api/v1/khong-gian', cn ? { cn } : {}), staleTime: 60_000 });
  const mine = useQuery({ queryKey: ['queue-mine', cn], queryFn: () => api.get<Mine>('/api/v1/queue/mine', cn ? { branchCodes: cn } : {}), staleTime: 60_000, retry: false });
  const lamMoi = () => { void kg.refetch(); void mine.refetch(); };
  const homNay = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

  return (
    <div className="blv">
      <div className="blv-dau">
        <h1>Bàn làm việc</h1>
        <span className="muted">{user?.fullName}</span>
        <span className="blv-noi" title="Đổi chi nhánh làm việc ở nút trên thanh trên cùng (Alt + B)">
          {cn ? <>Đang làm ở <b>{cn}</b> {tenCn}</> : kg.data?.caDonVi ? <>Cả đơn vị</> : <>Chưa chọn chi nhánh</>}
        </span>
        <span className="muted">{homNay}</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-sm" onClick={lamMoi} title="Tải lại việc"><RefreshCw size={14} /> Làm mới</button>
      </div>
      {kg.isLoading ? <Loading /> : kg.error ? <ErrorBox error={kg.error} /> : kg.data && (
        <div className="blv-luoi">
          <div className="blv-chinh">
            <ViecCanLam viec={kg.data.viec} phanHe={kg.data.phanHe} />
            <ChungTuChoToi mine={mine.data} />
            <DangLam ds={kg.data.dangLam} />
          </div>
          <PhanHeCuaToi ds={kg.data.phanHe} viec={kg.data.viec} />
        </div>
      )}
    </div>
  );
}

function ViecCanLam({ viec, phanHe }: { viec: ViecDto[]; phanHe: PhanHeDto[] }) {
  const navigate = useNavigate();
  const ten = new Map(phanHe.map((p) => [p.key, p]));
  const nhom = useMemo(() => {
    const m = new Map<string, ViecDto[]>();
    for (const v of viec) m.set(v.phanHe, [...(m.get(v.phanHe) ?? []), v]);
    return [...m.entries()];
  }, [viec]);
  return (
    <section className="blv-khoi">
      <h3>Việc cần làm {viec.length > 0 && <span className="blv-dem">{viec.reduce((s, v) => s + v.so, 0)}</span>}</h3>
      {!viec.length && <div className="muted blv-trong">Hôm nay chưa có việc nào cần bạn xử lý.</div>}
      {nhom.map(([ph, ds]) => (
        <div key={ph} className="blv-nhom">
          <div className="blv-nhom-ten"><GonIcon name={ten.get(ph)?.icon ?? 'Circle'} size={15} /> {ten.get(ph)?.ten ?? ph}</div>
          {ds.map((v) => {
            const n = soNgay(v.cuNhat);
            return (
              <button key={v.key} type="button" className={`blv-viec muc-${v.muc}`} onClick={() => navigate(v.moTai)} title={`${MUC_TEN[v.muc]} — bấm để mở danh sách`}>
                <span className="blv-cham" />
                <span className="blv-viec-ten">{v.ten}</span>
                {v.soTien ? <span className="muted num">{money(v.soTien)}</span> : null}
                {n !== null && n > 0 && <span className="muted" title="Chứng từ cũ nhất đã chờ">{n} ngày</span>}
                <span className="blv-so">{v.so}</span>
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}

function ChungTuChoToi({ mine }: { mine: Mine | undefined }) {
  const navigate = useNavigate();
  const co = NHOM_VIEC.filter((g) => (mine?.counts[g.key] ?? 0) > 0);
  const [chon, setChon] = useState<TaskGroup | null>(null);
  const g = chon && co.some((x) => x.key === chon) ? chon : co[0]?.key;
  if (!mine || !g) return null;
  return (
    <section className="blv-khoi">
      <h3>Chứng từ chờ tôi</h3>
      <div className="blv-the">
        {co.map((x) => <button key={x.key} type="button" className={x.key === g ? 'on' : ''} onClick={() => setChon(x.key)}>{x.ten} <b>{mine.counts[x.key]}</b></button>)}
      </div>
      {mine.tasks[g].slice(0, 12).map((t) => (
        <button key={t.key} type="button" className="blv-dong" onClick={() => navigate(t.path)} title="Mở chứng từ">
          <span className="mono">{t.docNo}</span><span>{t.action}</span><span className="muted">{t.branchCode}</span>
          {t.dueAt && <span className="muted">hạn {date(t.dueAt)}</span>}
        </button>
      ))}
    </section>
  );
}

function DangLam({ ds }: { ds: DangLamDto[] }) {
  const navigate = useNavigate();
  if (!ds.length) return null;
  return (
    <section className="blv-khoi">
      <h3>Phiếu tôi đang làm dở</h3>
      {ds.map((d) => (
        <button key={d.docRef} type="button" className="blv-dong" disabled={!d.moTai} onClick={() => d.moTai && navigate(d.moTai)} title={d.docRef}>
          <span className="mono">{d.so || '—'}</span><span>{d.tieuDe}</span><span className="muted">{d.chiNhanh}</span>
          <span className="muted">{date(d.ngay)}</span><span className="num">{money(d.tongTien)}</span>
          <span className={`badge ${d.trangThai === 'pending' ? 'badge-warn' : 'badge-gray'}`}>{TRANG_THAI[d.trangThai] ?? d.trangThai}</span>
        </button>
      ))}
    </section>
  );
}

function PhanHeCuaToi({ ds, viec }: { ds: PhanHeDto[]; viec: ViecDto[] }) {
  return (
    <aside className="blv-phu">
      <h3>Phân hệ của tôi</h3>
      {ds.map((p) => {
        const chinh = p.chucNang.filter((c) => c.chinh);
        const lap = chinh.filter((c) => c.loai === 'chung-tu').slice(0, 6);
        const bc = p.chucNang.filter((c) => c.loai === 'bao-cao').length;
        const so = viec.filter((v) => v.phanHe === p.key).reduce((s, v) => s + v.so, 0);
        const vao = QUY_TRINH[p.key] ? groupHome(QUY_TRINH[p.key]!) : (chinh[0] ?? p.chucNang[0])!.duongDan;
        return (
          <div key={p.key} className="blv-ph">
            <Link to={vao} className="blv-ph-ten" title={p.moTa}><GonIcon name={p.icon} size={16} /> {p.ten}{so > 0 && <span className="blv-dem">{so}</span>}</Link>
            {lap.length > 0 && <div className="blv-ph-ds">{lap.map((c) => <Link key={c.id + c.duongDan} to={c.duongDan} title={c.ma ? `${c.ten} (${c.ma})` : c.ten}>{c.ten}</Link>)}</div>}
            {bc > 0 && <Link to="/bao-cao" className="blv-ph-bc">{bc} báo cáo</Link>}
          </div>
        );
      })}
    </aside>
  );
}
