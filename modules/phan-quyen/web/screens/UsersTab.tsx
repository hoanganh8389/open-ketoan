// [2026-12-22 10:30 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-1: bảng Tài khoản ảnh 01 (đóng góp)
// [2026-12-22 02:30 PM Nguyễn Văn Thủy] HT12-CHUAN — làm gọn như mẫu tham khảo: một bảng tài khoản + cột Chi nhánh làm việc, bấm Sửa mở hộp Tài khoản; bỏ khung cảnh báo, thao tác hàng loạt (đóng góp)
// [2026-12-22 04:00 PM Nguyễn Văn Thủy] HT12-CHUAN — nút + Thêm tài khoản (gộp HT01) (đóng góp)
// [2026-12-22 06:00 PM Nguyễn Văn Thủy] HT12-CHUAN — cột Phân quyền ghi "Quyền riêng" thay mã nhóm ẩn r-rieng-* (đóng góp)
// [2026-12-22 07:40 PM Nguyễn Văn Thủy] HT12-CHUAN — lọc theo chi nhánh (kèm số tài khoản), Nhân bản tài khoản, cột Ngày tạo / Người tạo / Ngày sửa / Người sửa ẩn sẵn, bật ở Ẩn / hiện cột (đóng góp)
/**
 * Thẻ DANH SÁCH TÀI KHOẢN: tên, email, nhóm quyền, chi nhánh làm việc, trạng thái. Sửa = hộp Tài khoản; Nhân bản = Thêm tài khoản chép phân quyền + chi nhánh.
 * Ngày sửa / Người sửa = lần đổi quyền gần nhất của tài khoản theo nhật ký.
 */
import { useState } from 'react';
import { DataGrid, Empty, ErrorBox, Loading, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { ROLE_TEXT } from '../lib/matrix';
import { cotChucNang, NutLamMoi, OChucNang } from './NutChung';
import { SuaTaiKhoan, ThemTaiKhoan, type MauTaiKhoan, type PhanCong, type TaiKhoan } from './SuaTaiKhoan';
import { laRieng } from '../lib/luu-quyen';
import { boDau } from '../lib/bang-quyen';
import { docLichSu, gio, KHOA_LICH_SU, lanDoi, tenNguoi } from '../lib/nhat-ky';

const TOAN = 'Toàn đơn vị';
const CHUA_GIAO = 'Chưa giao';

export function UsersTab({ initialUserId = null }: { initialUserId?: string | null } = {}) {
  const api = useApi();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState('');
  const [them, setThem] = useState<{ mau?: MauTaiKhoan } | null>(null);
  const [sua, setSua] = useState<string | null>(initialUserId && /^\d+$/.test(initialUserId) ? initialUserId : null);
  const users = useQuery({ queryKey: ['phan-quyen', 'users'], queryFn: () => api.get<TaiKhoan[]>('/api/v1/users') });
  const phanCong = useQuery({ queryKey: ['phan-quyen', 'phan-cong'], queryFn: () => api.get<Record<string, PhanCong[]>>('/api/v1/quyen-chi-nhanh/phan-cong'), retry: false });
  const lichSu = useQuery({ queryKey: KHOA_LICH_SU, queryFn: () => docLichSu(api), retry: false });
  const sua1 = lanDoi(lichSu.data ?? []).suaTk;
  // [2026-12-26 05:21 PM Nguyễn Văn Thủy] HT12-CHUAN — Toàn đơn vị = có vị trí gán toàn đơn vị (không còn danh sách cài đặt riêng) (đóng góp)
  const toanDonVi = Object.entries(phanCong.data ?? {}).filter(([, ps]) => ps.some((p) => p.scopeType === 'tenant' && !!p.ma && p.ma !== 'staff')).map(([id]) => id);
  const pcCua = (id: string): PhanCong[] => phanCong.data?.[id] ?? [];
  // [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — cột Vai trò: Chủ đơn vị / vai trò nền / biến thể / Quyền riêng; không in "Nhân viên" (tư cách thành viên) (đóng góp)
  const nhomCua = (u: TaiKhoan): string => [...new Set([u.role === 'owner' ? ROLE_TEXT.owner : null, ...pcCua(u.id).map((p) => (p.ma && laRieng(p.ma) ? 'Quyền riêng' : p.ma === 'owner' ? ROLE_TEXT.owner : p.ma === 'staff' ? null : p.ten ?? p.ma))].filter((x): x is string => !!x))].join(', ') || 'Chưa giao vai trò';
  /** Nơi làm việc của một tài khoản: Toàn đơn vị, các chi nhánh / vùng được giao, hoặc Chưa giao. */
  const noiDs = (u: TaiKhoan): string[] => {
    if (u.role === 'owner' || toanDonVi.includes(String(u.id)) || pcCua(u.id).some((p) => p.ma === 'owner' && p.scopeType === 'tenant')) return [TOAN];
    const n = [...new Set(pcCua(u.id).map((p) => p.noi).filter((x): x is string => !!x))];
    return n.length ? n : [CHUA_GIAO];
  };
  const tat = users.data ?? [];
  /** Bộ lọc chi nhánh: mỗi nơi kèm số tài khoản đang làm ở đó. */
  const demNoi = new Map<string, number>();
  for (const u of tat) for (const n of noiDs(u)) demNoi.set(n, (demNoi.get(n) ?? 0) + 1);
  const cacNoi = [...demNoi.keys()].sort((a, b) => (a === TOAN ? -1 : b === TOAN ? 1 : a === CHUA_GIAO ? 1 : b === CHUA_GIAO ? -1 : a.localeCompare(b, 'vi')));
  const tuKhoa = q.trim().toLowerCase();
  const list = tat.filter((u) => (!tuKhoa || `${u.fullName} ${u.email}`.toLowerCase().includes(tuKhoa)) && (!loc.trim() || noiDs(u).some((n) => boDau(n).includes(boDau(loc.trim())))));
  const dangSua = users.data?.find((u) => u.id === sua);
  const nguoi = (a: Parameters<typeof tenNguoi>[0]) => tenNguoi(a, tat);

  return (
    <div className="card card-body">
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <h3 style={{ margin: 0, flex: 1 }}>Danh sách tài khoản</h3>
        {/* [2026-12-23 03:40 PM Nguyễn Văn Thủy] HT12-CHUAN — lọc chi nhánh gõ để tìm (nhiều chi nhánh vẫn nhanh) (đóng góp) */}
        <input className="input" list="ht12-loc-cn" style={{ maxWidth: 200 }} placeholder={`Mọi chi nhánh (${tat.length})`} title="Lọc theo chi nhánh làm việc — gõ để tìm, xoá trắng là mọi chi nhánh"
          value={loc} onChange={(e) => setLoc(e.target.value.replace(/ \(\d+\)$/, ''))} />
        <datalist id="ht12-loc-cn">{cacNoi.map((n) => <option key={n} value={`${n} (${demNoi.get(n)})`} />)}</datalist>
        <input className="input" style={{ maxWidth: 240 }} placeholder="Tìm kiếm" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setThem({})}>+ Thêm</button>
        <NutLamMoi onClick={() => void qc.invalidateQueries({ queryKey: ['phan-quyen'] })} />
      </div>
      {users.isLoading ? <Loading /> : users.error ? <ErrorBox error={errorText(users.error)} /> : !list.length ? <Empty /> : (
        <DataGrid rows={list} rowKey={(u) => String(u.id)} footerLabel={false} maxHeight="none" gon={false} storageKey="ht12-tai-khoan"
          rowClassName={(u) => (u.isActive ? '' : 'muted')} columns={[
          { key: 'fullName', header: 'Tên tài khoản', render: (u) => <a href="#" onClick={(e) => { e.preventDefault(); setSua(u.id); }}>{u.fullName}</a> },
          { key: 'email', header: 'Email' },
          { key: 'nhom', header: 'Vai trò', value: nhomCua },
          { key: 'noi', header: 'Chi nhánh làm việc', value: (u) => noiDs(u).join(', ') },
          { key: 'isActive', header: 'Trạng thái', value: (u) => (u.isActive ? 'Hoạt động' : 'Đã khoá'), render: (u) => <span className={`badge ${u.isActive ? 'badge-ok' : ''}`}>{u.isActive ? 'Hoạt động' : 'Đã khoá'}</span> },
          { key: 'createdAt', header: 'Ngày tạo', type: 'datetime', hidden: true, value: (u) => u.createdAt ?? '' },
          { key: 'invitedBy', header: 'Người tạo', hidden: true, value: (u) => nguoi(u.invitedBy) },
          { key: 'suaLuc', header: 'Ngày sửa', hidden: true, value: (u) => sua1.get(String(u.id))?.luc ?? '', render: (u) => gio(sua1.get(String(u.id))?.luc) },
          { key: 'suaBoi', header: 'Người sửa', hidden: true, value: (u) => nguoi(sua1.get(String(u.id))?.ai) },
          { key: 'lastLoginAt', header: 'Đăng nhập gần nhất', type: 'datetime', hidden: true, value: (u) => u.lastLoginAt ?? '' },
          cotChucNang<TaiKhoan>((u) => <OChucNang ds={[
            { icon: 'sua', nhan: 'Sửa', onClick: () => setSua(u.id) },
            { icon: 'chep', nhan: 'Nhân bản (chép phân quyền + chi nhánh)', onClick: () => setThem({ mau: { u, cua: pcCua(u.id), toanDonVi } }) },
          ]} />),
        ]} />
      )}
      {them ? <ThemTaiKhoan mau={them.mau} toanDonVi={toanDonVi} onClose={() => setThem(null)} khac={(users.data ?? []).map((x) => ({ u: x, cua: pcCua(x.id) }))} /> : null}
      {dangSua ? <SuaTaiKhoan key={dangSua.id} u={dangSua} cua={pcCua(dangSua.id)} toanDonVi={toanDonVi} onClose={() => setSua(null)}
        khac={(users.data ?? []).filter((x) => x.id !== dangSua.id).map((x) => ({ u: x, cua: pcCua(x.id) }))} /> : null}
    </div>
  );
}
