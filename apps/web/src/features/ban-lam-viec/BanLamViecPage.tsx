// [2026-12-22 11:50 PM Nguyễn Văn Thủy] KHUNG-ERP — Bàn làm việc: trang mở đầu của mọi người dùng, xoay quanh việc cần làm và chứng từ (đóng góp)
// [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — việc cần làm đọc từ bàn làm việc của lõi (ghế × bàn theo vai × khối), không còn đường đếm riêng (đóng góp)
/**
 * BÀN LÀM VIỆC (/). Mở phần mềm là biết hôm nay phải làm gì:
 *  - Việc cần làm: bàn làm việc của lõi theo ghế đang làm (useBanLamViec). Khối nào ghế không có quyền thì lõi không trả.
 *    Bấm là mở đúng danh sách đã lọc. Khai việc ở apps/api/src/modules/access/desks.ts.
 *  - Việc của tôi (khối bắt buộc): việc của mọi ghế, gom theo ghế; việc của ghế khác thì đổi ghế rồi mở (GET /api/v1/ban-lam-viec/viec, BL-25).
 *  - Số của phạm vi: bốn số M01 của nơi ghế phụ trách + độ đủ (khi mẫu bàn của vai bật khối này).
 *  - Phiếu tôi đang dở: nháp / chờ duyệt do chính tôi lập (GET /api/v1/documents/my-drafts).
 *  - Phân hệ của tôi: chỉ nhóm menu có màn được dùng (src/screens × quyền của tôi ở chi nhánh đang làm), chứng từ lập nhanh, lối vào quy trình.
 * Không thẻ số liệu, không biểu đồ: số liệu tài chính ở Tổng quan (/tong-quan).
 */
import { useMemo } from 'react';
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
import { useTenKhongGian } from '../../layout/NutKhongGian';
import { groupHome } from '../../layout/menu-gon';
// [2026-12-25 10:04 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: màn có công tắc tính năng đang tắt không hiện ở Bàn làm việc (đóng góp)
import { useManTatTheoCongTac } from '../../layout/useAppMenu';
import { quyenTai } from '@/lib/ghe';
import { ROLE_LABELS, type Role } from '@ketoan/contracts';
import { AREAS, SCREENS, laManCuaToi, type Screen } from '@/screens';
import { AnKhoi, KhoiDaAn, SoPhamVi, ViecCuaToi } from './KhoiBan';
import { lyDoBan, useBanLamViec, type MucViec as Muc, type Viec as ViecDto } from './useBanLamViec';
// [2026-12-23 04:20 AM Nguyễn Văn Thủy] BL-25 — dải "Bạn phụ trách trong luồng ERP": các bước của Sơ đồ ERP thuộc quyền tôi ở chi nhánh đang làm (đóng góp)
import { LuongCuaToi } from '../so-do-erp/LuongCuaToi';

interface PhanHeDto { key: string; ten: string; icon: string; moTa: string; chucNang: (Screen & { chinh: boolean })[] }
interface DangLamDto { docRef: string; docType: string; docNo: string; date: string | null; title: string; status: string; total: number; branch: string; openAt: string | null }

const MUC_TEN: Record<Muc, string> = { error: 'Lỗi, phải xử lý ngay', warning: 'Cần xử lý', info: 'Theo dõi' };
const LOP: Record<Muc, string> = { error: 'loi', warning: 'canh-bao', info: 'thong-tin' };
const TRANG_THAI: Record<string, string> = { draft: 'Nháp', pending: 'Chờ duyệt' };
const soNgay = (d?: string | null) => (d ? Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000)) : null);

export function BanLamViecPage() {
  const { user } = useAuth();
  const cn = useWorkBranch();
  const { name: tenCn } = useWorkBranchName();
  const ban = useBanLamViec(cn);
  // Nhóm menu có màn tôi được xem ở chi nhánh đang làm (chỗ chính + chỗ hiện thêm).
  const tat = useManTatTheoCongTac();
  const phanHe = useMemo((): PhanHeDto[] => {
    if (!user) return [];
    const co = quyenTai({ permissions: user.permissions, theoChiNhanh: user.theoChiNhanh, camTheoChiNhanh: user.camTheoChiNhanh }, cn);
    // [2026-12-26 06:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — chỉ màn thuộc phần việc của vị trí (bỏ màn ẩn, màn tra cứu chung) (đóng góp)
    const duoc = SCREENS.filter((s) => s.status !== 'off-menu' && !tat.has(s.path) && laManCuaToi(s, co));
    return AREAS.map((p) => ({ key: p.key, ten: p.name, icon: p.icon, moTa: p.description,
      chucNang: duoc.filter((s) => s.area === p.key || s.alsoIn?.some((x) => x.area === p.key)).map((s) => ({ ...s, chinh: s.area === p.key })) }))
      .filter((p) => p.chucNang.length);
  }, [user, cn, tat]);
  const dangLam = useQuery({ queryKey: ['my-drafts', cn], queryFn: () => api.get<DangLamDto[]>('/api/v1/documents/my-drafts', cn ? { branch: cn } : {}), staleTime: 60_000 });
  const lamMoi = () => { ban.lamMoi(); void dangLam.refetch(); };
  const kgTen = useTenKhongGian();
  const homNay = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

  return (
    <div className="blv">
      <div className="blv-dau">
        <h1>Bàn làm việc</h1>
        <span className="muted">{user?.fullName}</span>
        <span className="blv-noi" title="Đổi chi nhánh làm việc ở nút trên thanh trên cùng (Alt + B)">
          {cn ? <>Đang làm ở <b>{cn}</b> {tenCn}</> : ban.ghe?.place.type === 'tenant' ? <>Cả đơn vị</> : <>Chưa chọn chi nhánh</>}
        </span>
        {/* [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#29 — vai trò hiện tên như menu tài khoản (Chủ sở hữu), không hiện mã owner (đóng góp) */}
        {/* [2026-12-26 03:13 PM Nguyễn Văn Thủy] HT12-CHUAN — đang ở không gian của vai trò khác thì không hiện vai thật (tránh hiểu lầm "Chủ đơn vị") (đóng góp) */}
        {ban.ghe && !kgTen.length && <span className="muted" title="Ghế làm việc: vai × nơi bạn được giao">{ROLE_LABELS[ban.ghe.role as Role] ?? ban.ghe.roleLabel}{ban.ghe.placeCode ? ` @ ${ban.ghe.placeCode}` : ''}</span>}
        {/* [2026-12-26 12:20 PM Nguyễn Văn Thủy] HT12-CHUAN — đang làm trong không gian của vai trò nào (đổi ở nút Không gian trên thanh trên cùng) (đóng góp) */}
        {kgTen.length > 0 && <span className="badge badge-warn" title="Bàn làm việc, menu và nút đang theo quyền của các vai trò này — đổi ở nút Không gian trên thanh trên cùng">Không gian: {kgTen.join(', ')}</span>}
        <span className="muted">{homNay}</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-sm" onClick={lamMoi} title="Tải lại việc"><RefreshCw size={14} /> Làm mới</button>
      </div>
      {ban.loading ? <Loading /> : ban.error ? <ErrorBox error={ban.error} /> : (
        <div className="blv-luoi">
          <div className="blv-chinh">
            <LuongCuaToi />
            {ban.state && ban.state !== 'ok'
              ? <section className="blv-khoi"><h3>Việc cần làm</h3><div className="muted blv-trong">{lyDoBan(ban.state, ban.reason)}</div></section>
              : <ViecCanLam viec={ban.viec} phanHe={phanHe} />}
            {/* [2026-12-23 09:30 PM Nguyễn Văn Thủy] BL-25 — khối theo mẫu bàn của vai: Việc của tôi (mọi ghế), Số của phạm vi, khối đã ẩn (đóng góp) */}
            <ViecCuaToi />
            {ban.khoi.some((k) => k.key === 'scope-figures') && <div className="blv-an"><SoPhamVi ghe={ban.ghe?.id ?? null} /><AnKhoi khoi="scope-figures" an={ban.an} /></div>}
            <KhoiDaAn an={ban.an} />
            <DangLam ds={dangLam.data ?? []} />
          </div>
          <PhanHeCuaToi ds={phanHe} viec={ban.viec} />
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
    for (const v of viec) m.set(v.area, [...(m.get(v.area) ?? []), v]);
    return [...m.entries()];
  }, [viec]);
  return (
    <section className="blv-khoi">
      <h3>Việc cần làm {viec.length > 0 && <span className="blv-dem">{viec.reduce((s, v) => s + v.count, 0)}</span>}</h3>
      {!viec.length && <div className="muted blv-trong">Hôm nay chưa có việc nào cần bạn xử lý.</div>}
      {nhom.map(([ph, ds]) => (
        <div key={ph} className="blv-nhom">
          <div className="blv-nhom-ten"><GonIcon name={ten.get(ph)?.icon ?? 'Circle'} size={15} /> {ten.get(ph)?.ten ?? ph}</div>
          {ds.map((v) => {
            const n = soNgay(v.oldest);
            return (
              <button key={v.key} type="button" className={`blv-viec muc-${LOP[v.level]}`} onClick={() => navigate(v.openAt)} title={`${MUC_TEN[v.level]} — bấm để mở danh sách`}>
                <span className="blv-cham" />
                <span className="blv-viec-ten">{v.label}</span>
                {v.amount ? <span className="muted num">{money(v.amount)}</span> : null}
                {n !== null && n > 0 && <span className="muted" title="Chứng từ cũ nhất đã chờ">{n} ngày</span>}
                <span className="blv-so">{v.count}</span>
              </button>
            );
          })}
        </div>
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
        <button key={d.docRef} type="button" className="blv-dong" disabled={!d.openAt} onClick={() => d.openAt && navigate(d.openAt)} title={d.docRef}>
          <span className="mono">{d.docNo || '—'}</span><span>{d.title}</span><span className="muted">{d.branch}</span>
          <span className="muted">{date(d.date)}</span><span className="num">{money(d.total)}</span>
          <span className={`badge ${d.status === 'pending' ? 'badge-warn' : 'badge-gray'}`}>{TRANG_THAI[d.status] ?? d.status}</span>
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
        const lap = chinh.filter((c) => c.kind === 'document').slice(0, 6);
        const bc = p.chucNang.filter((c) => c.kind === 'report').length;
        const so = viec.filter((v) => v.area === p.key).reduce((s, v) => s + v.count, 0);
        const vao = groupHome(p.key);
        // [2026-12-26 03:45 PM Nguyễn Văn Thủy] PHAN-QUYEN — nhóm không có chứng từ thì hiện màn chính khác của nhóm; không có màn chính nào thì ẩn cả nhóm (không lôi danh mục chung của mọi người) (đóng góp)
        const hien = lap.length ? lap : chinh.filter((c) => c.kind !== 'report').slice(0, 4);
        if (!hien.length && !bc) return null;
        return (
          <div key={p.key} className="blv-ph">
            <Link to={vao} className="blv-ph-ten" title={p.moTa}><GonIcon name={p.icon} size={16} /> {p.ten}{so > 0 && <span className="blv-dem">{so}</span>}</Link>
            {hien.length > 0 && <div className="blv-ph-ds">{hien.map((c) => <Link key={c.id + c.path} to={c.path} title={c.code ? `${c.name} (${c.code})` : c.name}>{c.name}</Link>)}</div>}
            {bc > 0 && <Link to="/bao-cao" className="blv-ph-bc">{bc} báo cáo</Link>}
          </div>
        );
      })}
    </aside>
  );
}
