// [2026-12-22 11:30 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-2: phân công một người theo cây đơn vị — gồm shop mới / chọn lẻ / loại trừ (đóng góp)
// [2026-12-22 02:30 PM Nguyễn Văn Thủy] HT12-CHUAN — làm gọn như mẫu tham khảo: một hộp "Tài khoản" — nhóm quyền + chi nhánh làm việc theo cây (đóng góp)
// [2026-12-22 04:00 PM Nguyễn Văn Thủy] HT12-CHUAN — gộp HT01: hộp Thêm tài khoản, Khoá / Mở khoá, Đặt lại mật khẩu; bỏ ô Lý do (máy tự ghi), chỉ hỏi mật khẩu khi máy chủ đòi (đóng góp)
// [2026-12-22 06:00 PM Nguyễn Văn Thủy] HT12-CHUAN — một tài khoản nhiều nhóm quyền (tick), Quyền riêng không thuộc nhóm nào, Quyền thực tế = hợp các nhóm + nguồn từng quyền (đóng góp)
/**
 * Hộp Tài khoản: tên, email, trạng thái, Phân quyền (nhóm quyền), Chi nhánh làm việc (Toàn đơn vị hoặc chọn trên cây đơn vị),
 * Khoá / Mở khoá, Đặt lại mật khẩu. Thêm tài khoản: email, họ tên, mật khẩu ngẫu nhiên có sẵn (sửa được), vai trò.
 * Lý do ghi nhật ký do màn tự đặt; mật khẩu của người thao tác chỉ hỏi khi máy chủ đòi (việc rủi ro cao).
 */
import { useMemo, useState, type ReactNode } from 'react';
import { ErrorBox, Field, Loading, Modal, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { laVaiTroNen, needsPassword, ROLE_TEXT, type MatrixData } from '../lib/matrix';
import { laRieng, maRieng } from '../lib/luu-quyen';
import { MOI, RoleEditor, XemQuyen } from './RoleEditor';
import { bam, chonTuGan, dungCay, keHoach, tomTat, trangThaiNut, type BoChon, type DonVi } from '../lib/cay-phan-cong';
import { boDau } from '../lib/bang-quyen';
import { HanMucUyQuyen } from '../uy-quyen/HanMucUyQuyen'; // [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 lát 2

export interface TaiKhoan { id: string; email: string; fullName: string; role: string; isActive: boolean; createdAt?: string | null; invitedBy?: string | null; lastLoginAt?: string | null }
// [2026-12-28 07:40 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — chủ dự án chốt 28/12 phương án (a): kyDuyetId = lần gán ký duyệt (mục đích approve) đi kèm lần gán làm việc này
export interface PhanCong { id: string; ma: string | null; ten: string; tenantRoleId: string | null; scopeType: string; scopeId: string | null; noi: string | null; den: string | null; kyDuyetId?: string | null }

/** Vai trò được ký duyệt: có lần gán làm việc và mọi lần gán làm việc của vai trò đều có lần gán ký duyệt đi kèm. */
export function vaiKyDuyet(ds: PhanCong[], maVai: (p: PhanCong) => string | null): Set<string> {
  const theoVai = new Map<string, PhanCong[]>();
  for (const p of ds) { const ma = maVai(p); if (ma) theoVai.set(ma, [...(theoVai.get(ma) ?? []), p]); }
  return new Set([...theoVai].filter(([, ps]) => ps.every((p) => !!p.kyDuyetId)).map(([ma]) => ma));
}

/**
 * Sau khi lưu lần gán làm việc: vai trò còn giữ và được tick Ký duyệt ⇒ mỗi nơi làm việc chưa có lần gán ký duyệt thì gán (cùng vai, cùng nơi);
 * không tick ⇒ thu hồi lần gán ký duyệt đang có. `ds` là phân công đọc lại sau khi lưu.
 */
export function keHoachKyDuyet(ds: PhanCong[], maVai: (p: PhanCong) => string | null, ky: Set<string>): { gan: { role: string; scope: { type: string; id?: string } }[]; thuHoi: string[] } {
  const gan: { role: string; scope: { type: string; id?: string } }[] = [];
  const thuHoi: string[] = [];
  for (const p of ds) {
    const ma = maVai(p);
    if (!ma || laRieng(ma) || ma === 'owner') continue;
    if (ky.has(ma) && !p.kyDuyetId) gan.push({ role: ma, scope: p.scopeType === 'tenant' ? { type: 'tenant' } : { type: p.scopeType, id: String(p.scopeId) } });
    if (!ky.has(ma) && p.kyDuyetId) thuHoi.push(p.kyDuyetId);
  }
  return { gan, thuHoi };
}
interface TenantRole { id: string; code: string; label: string; isActive: boolean }
/** Hai ô danh sách (vai trò, cây chi nhánh) cùng chiều cao, cuộn bên trong — nhiều vai trò vẫn gọn. */
const HOP_CAO = 300;
const VIEN = 'var(--line, #e2e8f0)';
/** Trang https / localhost: khoá bằng lệnh riêng của lõi; http qua mạng nội bộ: khuôn cũ. */
const phienLoi = (): boolean => typeof window !== 'undefined' && window.isSecureContext === true;

/** Chạy một việc ghi; máy chủ đòi mật khẩu thì hiện ô mật khẩu và báo, nhập xong bấm lại. */
function useGhi() {
  const [mk, setMk] = useState('');
  const [hoiMk, setHoiMk] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [ban, setBan] = useState(false);
  const chay = async (viec: (xn: { confirmPassword?: string }) => Promise<unknown>): Promise<boolean> => {
    setBan(true); setLoi(null);
    try {
      await viec(hoiMk && mk ? { confirmPassword: mk } : {});
      return true;
    } catch (e) {
      const msg = errorText(e);
      if (needsPassword(msg) && !hoiMk) { setHoiMk(true); setLoi('Việc rủi ro cao: nhập mật khẩu của bạn rồi bấm lại.'); } else setLoi(msg);
      return false;
    } finally {
      setMk(''); setBan(false);
    }
  };
  const o: ReactNode = (
    <>
      {hoiMk ? <Field label="Mật khẩu của bạn"><input className="input" type="password" autoComplete="current-password" value={mk} onChange={(e) => setMk(e.target.value)} /></Field> : null}
      {loi ? <ErrorBox error={loi} /> : null}
    </>
  );
  return { chay, ban, o };
}

// [2026-12-22 11:00 PM Nguyễn Văn Thủy] HT12-CHUAN — Thêm / Nhân bản dùng chung hộp này (cùng bố cục vai trò + chi nhánh), `moi` = tài khoản chưa có (đóng góp)
/** Thêm mới: `moi` khai Toàn đơn vị ban đầu và tên tài khoản mẫu (Nhân bản); `u` / `cua` là khởi điểm để tick sẵn. */
interface MoiTaiKhoan { toan: boolean; tu?: string }

/** Tài khoản khác để Chép vai trò từ (tài khoản + các lần gán của họ). */
export interface TaiKhoanKhac { u: TaiKhoan; cua: PhanCong[] }

export function SuaTaiKhoan({ u, cua, toanDonVi, onClose, moi, khac = [] }: { u: TaiKhoan; cua: PhanCong[]; toanDonVi: string[]; onClose: () => void; moi?: MoiTaiKhoan; khac?: TaiKhoanKhac[] }) {
  const api = useApi();
  const qc = useQueryClient();
  const ghi = useGhi();
  const branches = useQuery({ queryKey: ['phan-quyen', 'branches'], queryFn: () => api.get<DonVi[]>('/api/v1/branches') });
  const roles = useQuery({ queryKey: ['phan-quyen', 'roles'], queryFn: () => api.get<TenantRole[]>('/api/v1/roles') });
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const cay = useMemo(() => dungCay((branches.data ?? []).filter((b) => b.isActive).map((b) => ({ ...b, id: String(b.id) }))), [branches.data]);

  const maVai = (p: PhanCong): string | null => p.ma ?? roles.data?.find((r) => String(r.id) === String(p.tenantRoleId))?.code ?? null;
  const tenVai = (ma: string) => ROLE_TEXT[ma] ?? roles.data?.find((r) => r.code === ma)?.label ?? ma;
  const rieng = roles.data?.find((r) => r.code === maRieng(u.id));
  const chu = u.role === 'owner';
  /** Nhóm đang giữ (đã lưu): nhóm chính trên tài khoản + nhóm được gán (Quyền riêng hiện riêng). */
  /** Vai trò một tài khoản đang giữ: vai chính (trừ Nhân viên) + các vai được gán, trừ Quyền riêng. */
  const vaiCua = (t: TaiKhoan, ds: PhanCong[]) => [...new Set([...(t.role === 'staff' ? [] : [t.role]), ...ds.map(maVai).filter((x): x is string => !!x && !laRieng(x))])];
  const daCo = chu ? [] : vaiCua(u, cua);
  const [ten, setTen] = useState(u.fullName);
  const [email, setEmail] = useState(u.email);
  // [2026-12-23 05:45 PM Nguyễn Văn Thủy] HT12-CHUAN — Thêm tài khoản có sẵn mật khẩu ngẫu nhiên (sửa được, Tạo lại, Chép) như Đặt lại mật khẩu (đóng góp)
  const [matKhau, setMatKhau] = useState(() => (moi ? ngauNhien() : ''));
  /** Vai trò chính ghi trên tài khoản: tài khoản mới tạo là Nhân viên, các vai trò tick được gán theo Chi nhánh làm việc. */
  const chinh = moi ? 'staff' : u.role;
  const [vai, setVai] = useState<Set<string> | null>(null);
  const chonVai = vai ?? new Set(daCo);
  // [2026-12-28 07:40 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — ô Ký duyệt cạnh vai trò; mặc định theo lần gán ký duyệt đang có
  const kyGoc = useMemo(() => (moi ? new Set<string>() : vaiKyDuyet(cua, maVai)), [cua, roles.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [kySua, setKy] = useState<Set<string> | null>(null);
  const chonKy = kySua ?? kyGoc;
  const doiKy = kySua !== null && (kySua.size !== kyGoc.size || [...kySua].some((x) => !kyGoc.has(x)));
  const batKy = (ma: string) => setKy(() => { const n = new Set(chonKy); if (n.has(ma)) n.delete(ma); else n.add(ma); return n; });
  /** Lần gán ký duyệt đi kèm từng lần gán làm việc đang có — thu hồi lần gán làm việc thì thu hồi luôn lần gán ký duyệt. */
  const kyCua = new Map(cua.map((p) => [String(p.id), p.kyDuyetId ?? null]));
  const ganCuaVai = (ma: string) => cua.filter((p) => maVai(p) === ma).map((p) => ({ ...p, scopeId: p.scopeId === null ? null : String(p.scopeId) }));
  const goc = useMemo(() => chonTuGan(cua.map((p) => ({ ...p, scopeId: p.scopeId === null ? null : String(p.scopeId) }))), [cua]);
  const [sua, setSua] = useState<BoChon | null>(null);
  const chon: BoChon = sua ?? goc;
  const laToanGoc = moi ? moi.toan : toanDonVi.includes(String(u.id));
  const [toan, setToan] = useState(laToanGoc);
  const [q, setQ] = useState('');
  const [mo, setMo] = useState<Record<string, boolean>>({});
  /** Hộp con đè lên: 'rieng' / 'xem' (quyền thực tế) / mã một vai trò (xem quyền của vai trò đó). */
  const [hop, setHop] = useState<string | null>(null);
  const [qVai, setQVai] = useState('');
  const xong = () => qc.invalidateQueries({ queryKey: ['phan-quyen'] });

  /** Quyền của một vai trò (sau vai trò nền / Cấm) theo bảng quyền. */
  const coVai = (ma: string): string[] => { const r = matrix.data?.roles.find((x) => x.code === ma); return (r && matrix.data?.cells[r.id]?.allow) || []; };
  /** Quyền thực tế theo ô đang tick (chưa cần Lưu) = hợp các vai trò + Quyền riêng, trừ Cấm; bỏ tick nhóm chính ⇒ còn Nhân viên. Nguồn từng quyền để rê chuột xem. */
  const thucTe = useMemo(() => {
    const m = matrix.data;
    if (!m) return null;
    const nhom = chu ? ['owner'] : [...new Set([...chonVai, ...(!chonVai.has(chinh) ? ['staff'] : []), ...(rieng ? [rieng.code] : [])])];
    const tu = new Map<string, string[]>();
    const cam = new Set<string>();
    for (const ma of nhom) {
      const r = m.roles.find((x) => x.code === ma);
      const o = r ? m.cells[r.id] : undefined;
      if (!o) continue;
      for (const k of o.allow) tu.set(k, [...(tu.get(k) ?? []), laRieng(ma) ? 'Quyền riêng' : tenVai(ma)]);
      for (const k of o.deny) cam.add(k);
    }
    for (const k of cam) tu.delete(k);
    return { co: new Set(tu.keys()), nguon: (k: string) => (tu.get(k) ?? []).join(', '), nhom: nhom.map((x) => (laRieng(x) ? 'Quyền riêng' : tenVai(x))) };
  }, [matrix.data, roles.data, cua, u.role, vai]); // eslint-disable-line react-hooks/exhaustive-deps

  const tim = boDau(q.trim());
  const hienNut = (id: string): boolean => {
    if (!tim) return true;
    const n = cay.nut.get(id)!;
    return boDau(`${n.code} ${n.name}`).includes(tim) || n.con.some(hienNut);
  };
  const dong = (id: string): JSX.Element[] => {
    if (!hienNut(id)) return [];
    const n = cay.nut.get(id)!;
    const tt = trangThaiNut(cay.nut, chon, id);
    const moRa = mo[id] ?? (!!tim || tt === 'mot-phan');
    return [
      <div key={id} style={{ paddingLeft: n.cap * 22, display: 'flex', alignItems: 'center', gap: 4, lineHeight: '28px' }}>
        {n.con.length ? <button type="button" style={{ border: 'none', background: 'none', cursor: 'pointer', width: 20 }} onClick={() => setMo((x) => ({ ...x, [id]: !moRa }))}>{moRa ? '−' : '+'}</button> : <span style={{ width: 20 }} />}
        <input type="checkbox" aria-label={n.name} checked={tt === 'chon'} ref={(el) => { if (el) el.indeterminate = tt === 'mot-phan'; }}
          onChange={() => setSua(bam(cay.nut, chon, id))} />
        <span style={{ fontWeight: n.con.length ? 600 : 400 }}>{n.name}</span>
      </div>,
      ...(moRa ? n.con.flatMap(dong) : []),
    ];
  };
  const doiVai = vai !== null && (vai.size !== daCo.length || daCo.some((x) => !vai.has(x)));
  const doi = moi ? /^\S+@\S+\.\S+$/.test(email) && ten.trim().length > 0 && matKhau.length >= 8
    : ten.trim() !== u.fullName || doiVai || doiKy || sua !== null || toan !== laToanGoc;

  /**
   * Lưu: nhóm chính trên tài khoản giữ nguyên nếu còn tick (bỏ tick ⇒ về Nhân viên). Mỗi nhóm khác đang tick (kể cả Quyền riêng) được gán
   * theo Chi nhánh làm việc: Toàn đơn vị ⇒ một dòng cả đơn vị; chọn cây ⇒ từng vùng / chi nhánh. Nhóm bỏ tick ⇒ thu hồi mọi dòng.
   */
  const luu = () => ghi.chay(async (xn) => {
    let uid = u.id;
    if (moi) {
      const r = await api.post<{ id?: string; user?: { id: string } }>('/api/v1/users', { email, fullName: ten.trim(), role: chinh, password: matKhau });
      uid = String(r?.id ?? r?.user?.id ?? '');
    } else {
      if (ten.trim() !== u.fullName) await api.patch(`/api/v1/users/${uid}`, { fullName: ten.trim() });
      if (!chu && chinh !== 'staff' && !chonVai.has(chinh)) await api.patch(`/api/v1/users/${uid}`, { role: 'staff' });
    }
    const reason = moi?.tu ? `Nhân bản từ ${moi.tu}` : 'Phân quyền tài khoản';
    const thuHoi = async (id: string) => {
      const k = kyCua.get(String(id));
      if (k) await api.post(`/api/v1/users/${uid}/roles/${k}/revoke`, { reason });
      await api.post(`/api/v1/users/${uid}/roles/${id}/revoke`, { reason });
    };
    const gan = new Set([...chonVai].filter((x) => x !== chinh));
    if (rieng && !moi) gan.add(rieng.code);
    const cacMa = new Set([...gan, ...(moi ? [] : cua.map(maVai).filter((x): x is string => !!x))]);
    for (const ma of cacMa) {
      const hienCo = moi ? [] : ganCuaVai(ma);
      const dongCa = hienCo.filter((p) => p.scopeType === 'tenant');
      if (!gan.has(ma)) {
        for (const p of hienCo) await thuHoi(p.id);
        continue;
      }
      if (toan || ma === 'owner') {
        for (const p of hienCo.filter((x) => x.scopeType !== 'tenant')) await thuHoi(p.id);
        if (!dongCa.length) await api.post(`/api/v1/users/${uid}/roles`, { role: ma, scope: { type: 'tenant' }, reason, ...xn });
      } else {
        const k = keHoach(hienCo, chon);
        for (const id of [...k.thuHoi, ...dongCa.map((p) => p.id)]) await thuHoi(id);
        for (const g of k.gan) await api.post(`/api/v1/users/${uid}/roles`, { role: ma, scope: g, reason, ...xn });
      }
    }
    // [2026-12-28 07:40 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — ký duyệt theo đúng nơi làm việc vừa lưu: đọc lại phân công rồi gán / thu hồi lần gán mục đích approve qua core.roles.assign / revoke
    const ky = new Set([...chonKy].filter((x) => gan.has(x)));
    if (ky.size || [...kyCua.values()].some(Boolean)) {
      const sau = (await api.get<Record<string, PhanCong[]>>('/api/v1/quyen-chi-nhanh/phan-cong'))[String(uid)] ?? [];
      const kh = keHoachKyDuyet(sau, maVai, ky);
      for (const id of kh.thuHoi) await api.post(`/api/v1/users/${uid}/roles/${id}/revoke`, { reason });
      for (const g of kh.gan) await api.post(`/api/v1/users/${uid}/roles`, { role: g.role, scope: g.scope, purpose: 'approve', reason: `${reason} — được ký duyệt`, ...xn });
    }
    await xong();
  }).then((ok) => ok && onClose());
  const khoa = () => ghi.chay(async (xn) => {
    if (phienLoi()) await api.post(`/api/v1/users/${u.id}/${u.isActive ? 'lock' : 'unlock'}`, { reason: u.isActive ? 'Khoá tài khoản' : 'Mở khoá tài khoản', ...(u.isActive ? xn : {}) });
    else await api.patch(`/api/v1/users/${u.id}`, { isActive: !u.isActive });
    await xong();
  }).then((ok) => ok && onClose());
  // [2026-12-23 02:10 AM Nguyễn Văn Thủy] HT12-CHUAN — Toàn quyền (vai Chủ đơn vị) có cảnh báo riêng; Chép vai trò từ tài khoản khác (đóng góp)
  const hoiToanQuyen = () => window.confirm('TOÀN QUYỀN: tài khoản này làm được MỌI việc trên toàn đơn vị — kể cả phân quyền, khoá tài khoản người khác, sửa / huỷ chứng từ đã ghi sổ.\n\nChắc chắn cấp Toàn quyền?');
  const bat = (ma: string) => {
    if (ma === 'owner' && !chonVai.has(ma) && !hoiToanQuyen()) return;
    setVai(() => { const n = new Set(chonVai); if (n.has(ma)) n.delete(ma); else n.add(ma); return n; });
  };
  // [2026-12-23 03:30 PM Nguyễn Văn Thủy] HT12-CHUAN — Chép quyền thành nút nhỏ; chép y hệt vai trò + chi nhánh làm việc + Toàn đơn vị (đóng góp)
  /** Chép y hệt tài khoản khác: vai trò, chi nhánh làm việc, Toàn đơn vị. Có Toàn quyền mà bên này chưa có ⇒ hỏi, Huỷ thì chép phần còn lại. */
  const chepTu = (k: TaiKhoanKhac) => {
    const n = new Set(vaiCua(k.u, k.cua));
    if (n.has('owner') && !chonVai.has('owner') && !hoiToanQuyen()) n.delete('owner');
    setVai(n);
    setKy(vaiKyDuyet(k.cua, maVai)); // [2026-12-28 07:40 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY
    setSua(chonTuGan(k.cua.filter((p) => !(p.ma && laRieng(p.ma))).map((p) => ({ ...p, scopeId: p.scopeId === null ? null : String(p.scopeId) }))));
    setToan(toanDonVi.includes(String(k.u.id)));
  };
  // [2026-12-23 04:15 PM Nguyễn Văn Thủy] HT12-CHUAN — danh sách vai trò chia hai khu: của đơn vị / mặc định, dải tiêu đề nhạt (đóng góp)
  // [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — chỉ còn Toàn quyền (Chủ đơn vị) + vai trò nền + biến thể; vai trò hệ thống đời đầu đã bỏ (0276) (đóng góp)
  const vaiDv = (roles.data ?? []).filter((r) => r.isActive && !laRieng(r.code)).map((r) => r.code);
  const soRieng = rieng && matrix.data ? matrix.data.cells[`tenant:${rieng.id}`]?.allow.length ?? 0 : 0;

  /** Quyền riêng mới tạo: gán cùng nơi làm việc của tài khoản (Toàn đơn vị / chưa giao ⇒ cả đơn vị). */
  const ganRieng = async (code: string) => {
    const noi = laToanGoc ? [] : [...new Map(cua.filter((p) => p.scopeType === 'org_unit' || p.scopeType === 'branch').map((p) => [`${p.scopeType}:${p.scopeId}`, { type: p.scopeType, id: String(p.scopeId) }])).values()];
    for (const scope of noi.length ? noi : [{ type: 'tenant' }]) await api.post(`/api/v1/users/${u.id}/roles`, { role: code, scope, reason: 'Quyền riêng' });
  };

  if (hop === 'chep') return <ChonTaiKhoan ds={khac} onClose={() => setHop(null)} onChon={(k) => { chepTu(k); setHop(null); }} />;
  if (hop === 'mk') return <DatMatKhau u={u} onClose={() => setHop(null)} />;
  if (hop === 'moi') return <RoleEditor hop="Thêm vai trò" roleId={MOI} onClose={() => setHop(null)} onTao={async (code) => { setVai(new Set([...chonVai, code])); }} />;
  if (hop === 'rieng') return <RoleEditor hop={`Quyền riêng — ${u.fullName}`} roleId={rieng ? `tenant:${rieng.id}` : MOI} onClose={() => setHop(null)} onTao={ganRieng}
    san={rieng ? undefined : { ma: maRieng(u.id), ten: `Quyền riêng: ${u.fullName}`, co: [] }} />;
  if (hop === 'xem' && thucTe) return <XemQuyen tieuDe={`Quyền thực tế — ${u.fullName}`} co={thucTe.co} nguon={thucTe.nguon} onClose={() => setHop(null)} />;
  // [2026-12-23 02:50 AM Nguyễn Văn Thủy] HT12-CHUAN — xem quyền một vai trò của đơn vị có nút Sửa ngay trong hộp (đóng góp)
  const vaiDonVi = hop ? roles.data?.find((r) => r.code === hop && !laRieng(r.code)) : undefined;
  if (hop?.startsWith('sua:')) {
    const r = roles.data?.find((x) => x.code === hop.slice(4));
    if (r) return <RoleEditor hop={`Sửa vai trò ${r.label}`} roleId={`tenant:${r.id}`} onClose={() => setHop(r.code)} />;
  }
  if (hop && !['xem', 'rieng', 'chep', 'mk'].includes(hop)) return <XemQuyen tieuDe={`Quyền của vai trò ${tenVai(hop)}`} co={new Set(coVai(hop))} nguon={() => tenVai(hop)} onClose={() => setHop(null)}
    onSua={vaiDonVi ? () => setHop(`sua:${vaiDonVi.code}`) : undefined} />;
  const timV = boDau(qVai.trim());
  const dongVai = (ma: string, nhan: ReactNode, tick: ReactNode, nut: ReactNode) => (
    <div key={ma} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', borderBottom: `1px solid ${VIEN}` }}>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1, cursor: 'pointer', minWidth: 0 }}>{tick}<span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nhan}</span></label>
      {nut}
    </div>
  );
  return (
    <Modal wide title={moi ? (moi.tu ? `Nhân bản tài khoản ${moi.tu}` : 'Thêm tài khoản') : `Tài khoản ${u.fullName}`} onClose={onClose} footer={<>
      {moi ? null : <button type="button" className="btn" disabled={ghi.ban || chu} onClick={() => void khoa()}>{u.isActive ? 'Khoá tài khoản' : 'Mở khoá'}</button>}
      {moi || chu ? null : <button type="button" className="btn" disabled={ghi.ban} onClick={() => setHop('mk')}>Đặt lại mật khẩu</button>}
      <button type="button" className="btn btn-primary" disabled={!doi || ghi.ban} onClick={() => void luu()}>{ghi.ban ? 'Đang lưu…' : 'Lưu'}</button>
    </>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '2fr 2fr 1fr', gap: 12 }}>
        <Field label="Tên tài khoản"><input className="input" value={ten} onChange={(e) => setTen(e.target.value)} /></Field>
        {moi ? <Field label="Email"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} /></Field>
          : <Field label="Email"><input className="input" value={u.email} readOnly /></Field>}
        {moi ? <Field label="Mật khẩu" hint="Tối thiểu 8 ký tự — chép gửi cho người dùng"><div style={{ display: 'flex', gap: 6 }}>
            <input className="input" autoComplete="off" value={matKhau} onChange={(e) => setMatKhau(e.target.value)} style={{ fontFamily: 'monospace', minWidth: 0 }} />
            <button type="button" className="btn btn-sm" onClick={() => setMatKhau(ngauNhien())}>Tạo lại</button>
            <button type="button" className="btn btn-sm" onClick={() => void navigator.clipboard?.writeText(matKhau)}>Chép</button>
          </div></Field>
          : <Field label="Trạng thái"><input className="input" value={u.isActive ? 'Hoạt động' : 'Đã khoá'} readOnly /></Field>}
      </div>
      {chu ? <div style={{ gridColumn: '1 / -1' }}><Field label="Vai trò"><input className="input" value="Chủ đơn vị — mọi quyền, toàn đơn vị" readOnly /></Field></div> : (
        <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 4 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span style={{ fontWeight: 600 }}>Vai trò <span className="muted" style={{ fontWeight: 400 }}>· đã chọn {chonVai.size}</span></span>
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
              <input className="input" style={{ flex: 1 }} placeholder="Tìm vai trò…" value={qVai} onChange={(e) => setQVai(e.target.value)} />
              <button type="button" className="btn btn-sm" title="Thêm nhanh vai trò mới (tạo xong tự tick)" onClick={() => setHop('moi')}>+</button>
              {khac.length ? <button type="button" className="btn btn-sm" title="Chép quyền từ tài khoản khác (vai trò + chi nhánh)" aria-label="Chép quyền từ tài khoản khác" onClick={() => setHop('chep')}>
                Chép quyền
              </button> : null}
            </div>
            <div style={{ height: HOP_CAO, overflow: 'auto', border: `1px solid ${VIEN}`, borderRadius: 6 }}>
              {!timV || boDau('toan quyen chu don vi').includes(timV) ? (
                <div style={{ background: chonVai.has('owner') ? '#fdecea' : '#fff5f5' }}>
                  {dongVai('owner', <><b style={{ color: '#c62828' }}>Toàn quyền</b> <span className="muted">· mọi quyền, toàn đơn vị</span></>,
                    <input type="checkbox" checked={chonVai.has('owner')} onChange={() => bat('owner')} style={{ accentColor: '#c62828' }} />,
                    <button type="button" className="btn btn-xs" title="Xem các quyền" onClick={() => setHop('owner')}>Xem</button>)}
                </div>
              ) : null}
              {([['Vai trò nền', vaiDv.filter(laVaiTroNen)], ['Vai trò biến thể', vaiDv.filter((x) => !laVaiTroNen(x))]] as const).map(([tieuDe, ds]) => {
                const loc = ds.filter((x) => !timV || boDau(tenVai(x)).includes(timV));
                return loc.length ? [
                  <div key={tieuDe} style={{ padding: '3px 8px', fontSize: 12, fontWeight: 600, color: '#64748b', background: '#f1f5f9', borderBottom: `1px solid ${VIEN}` }}>{tieuDe}</div>,
                  ...loc.map((x) => dongVai(x,
                    <>{tenVai(x)} <span className="muted">· {coVai(x).length} quyền</span></>,
                    <input type="checkbox" checked={chonVai.has(x)} onChange={() => bat(x)} />,
                    <>
                      {/* [2026-12-28 07:40 PM Johnny Chu - Chu Hoàng Anh] BA-G3-1-KY — Ký duyệt: thêm lần gán mục đích ký duyệt cùng vai, cùng nơi (ký / mở lại việc cần duyệt như đóng ngày cửa hàng) */}
                      <label className="muted" style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 12, whiteSpace: 'nowrap' }} title="Được ký duyệt ở đúng nơi làm việc của vai trò này (ví dụ ký đóng ngày cửa hàng)">
                        <input type="checkbox" aria-label={`Ký duyệt — ${tenVai(x)}`} disabled={!chonVai.has(x)} checked={chonVai.has(x) && chonKy.has(x)} onChange={() => batKy(x)} /> Ký duyệt
                      </label>
                      <button type="button" className="btn btn-xs" title="Xem các quyền của vai trò này" onClick={() => setHop(x)}>Xem</button>
                    </>)),
                ] : null;
              })}
            </div>
            {/* Quyền riêng: ngoại lệ ngoài vai trò — tô vàng, viền đứt để nhìn là biết không phải cách làm thường ngày. Tài khoản mới: thêm sau khi tạo. */}
            {moi ? null : <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '6px 10px', background: '#fff8e1', border: '1px dashed #f0b429', borderRadius: 6 }}>
              <span style={{ flex: 1 }}><b>Quyền riêng</b> <span className="muted">· {rieng ? `${soRieng} quyền` : 'chưa có'} · chỉ dùng khi cần ngoại lệ ngoài vai trò</span></span>
              <button type="button" className="btn btn-xs" onClick={() => setHop('rieng')}>{rieng ? 'Sửa' : '+ Thêm'}</button>
            </div>}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
              <span style={{ fontWeight: 600 }}>Chi nhánh làm việc</span>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}><input type="checkbox" checked={toan} onChange={(e) => setToan(e.target.checked)} /> Toàn đơn vị</label>
            </div>
            {toan ? <div className="muted" style={{ height: HOP_CAO + 38, border: `1px dashed ${VIEN}`, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Làm việc ở mọi chi nhánh</div> : branches.isLoading ? <Loading /> : (
              <>
                <input className="input" style={{ width: '100%', marginBottom: 6 }} placeholder="Tìm chi nhánh…" value={q} onChange={(e) => setQ(e.target.value)} />
                <div style={{ height: HOP_CAO, overflow: 'auto', border: `1px solid ${VIEN}`, borderRadius: 6, padding: '4px 8px' }}>{cay.goc.flatMap(dong)}</div>
                {/* [2026-12-23 12:25 AM Nguyễn Văn Thủy] HT12-CHUAN — tích vai trò mà chưa chọn nơi làm việc ⇒ nhắc đỏ ngay tại ô (vai trò chưa có tác dụng) (đóng góp) */}
                {chon.size === 0 && chonVai.size > 0
                  ? <div style={{ marginTop: 4, fontSize: 12, color: '#c62828' }}>Chưa chọn chi nhánh — vai trò chưa có tác dụng. Chọn chi nhánh hoặc tích Toàn đơn vị.</div>
                  : <div className="muted" style={{ marginTop: 4, fontSize: 12 }}>{tomTat(cay.nut, chon)}</div>}
              </>
            )}
          </div>
        </div>
      )}
      {thucTe ? (
        <div style={{ gridColumn: '1 / -1', marginTop: 8, padding: '8px 10px', background: 'var(--bg-soft, #f4f7fb)', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span><b>Quyền thực tế: {thucTe.co.size} quyền</b>{thucTe.nhom.length ? <> — từ {thucTe.nhom.join(', ')}</> : null}</span>
          <button type="button" className="btn btn-xs" style={{ marginLeft: 'auto' }} onClick={() => setHop('xem')}>Xem chi tiết</button>
        </div>
      ) : null}
      {/* [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2: hạn mức duyệt, uỷ quyền theo giờ (FR29, FR31) */}
      {!moi ? <HanMucUyQuyen userId={String(u.id)} /> : null}
      {ghi.o}
    </Modal>
  );
}

/** Tài khoản mẫu khi Nhân bản: chép nhóm chính, các nhóm được gán (cùng nơi làm việc) và Toàn đơn vị — trừ Quyền riêng. */
export interface MauTaiKhoan { u: TaiKhoan; cua: PhanCong[]; toanDonVi: string[] }

/** Thêm tài khoản (thay màn HT01) / Nhân bản: cùng hộp với Sửa. Thêm mới mặc định Toàn đơn vị (tích vai trò là có tác dụng ngay). Nhân bản tick sẵn vai trò + chi nhánh của tài khoản mẫu (trừ Chủ đơn vị, Quyền riêng). */
export function ThemTaiKhoan({ onClose, mau, toanDonVi, khac }: { onClose: () => void; mau?: MauTaiKhoan; toanDonVi: string[]; khac?: TaiKhoanKhac[] }) {
  const u: TaiKhoan = { id: '', email: '', fullName: '', role: mau && mau.u.role !== 'owner' ? mau.u.role : 'staff', isActive: true };
  const cua = (mau?.cua ?? []).filter((p) => p.ma !== 'owner' && !(p.ma && laRieng(p.ma)));
  return <SuaTaiKhoan u={u} cua={cua} toanDonVi={toanDonVi} onClose={onClose} moi={{ toan: mau ? mau.toanDonVi.includes(String(mau.u.id)) : true, tu: mau?.u.fullName }} khac={khac} />;
}

/** Chọn tài khoản để chép quyền: gõ tên / email lọc ngay, bấm một dòng là chép. */
function ChonTaiKhoan({ ds, onClose, onChon }: { ds: TaiKhoanKhac[]; onClose: () => void; onChon: (k: TaiKhoanKhac) => void }) {
  const [q, setQ] = useState('');
  const t = boDau(q.trim());
  const loc = ds.filter((x) => !t || boDau(`${x.u.fullName} ${x.u.email}`).includes(t));
  return (
    <Modal title="Chép quyền từ tài khoản" onClose={onClose}>
      <div style={{ gridColumn: '1 / -1' }}>
        <input className="input" autoFocus style={{ width: '100%', marginBottom: 6 }} placeholder="Tìm tên, email…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ maxHeight: 360, overflow: 'auto', border: `1px solid ${VIEN}`, borderRadius: 6 }}>
          {loc.map((x) => (
            <button key={x.u.id} type="button" onClick={() => onChon(x)}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', borderBottom: `1px solid ${VIEN}`, background: 'none', cursor: 'pointer' }}>
              {x.u.fullName} <span className="muted">· {x.u.email}</span>
            </button>
          ))}
          {loc.length ? null : <div className="muted" style={{ padding: 10 }}>Không có tài khoản</div>}
        </div>
      </div>
    </Modal>
  );
}

// [2026-12-23 03:30 PM Nguyễn Văn Thủy] HT12-CHUAN — Đặt lại mật khẩu: không mật khẩu tạm / lời mời (đóng góp)
// [2026-12-23 04:40 PM Nguyễn Văn Thủy] HT12-CHUAN — một ô, mở hộp là có sẵn mật khẩu ngẫu nhiên (sửa được), nút Tạo lại + Chép (đóng góp)
/** Mật khẩu ngẫu nhiên 10 ký tự dễ đọc (bỏ 0/O, 1/l/I), luôn có chữ hoa, chữ thường, số. */
const ngauNhien = (): string => {
  const bo = ['ABCDEFGHJKMNPQRSTUVWXYZ', 'abcdefghjkmnpqrstuvwxyz', '23456789'];
  const so = crypto.getRandomValues(new Uint32Array(10));
  const kt = [...so].map((n, i) => { const b = bo[i < 3 ? i : n % 3]!; return b[n % b.length]!; });
  return kt.sort(() => (crypto.getRandomValues(new Uint8Array(1))[0]! & 1 ? 1 : -1)).join('');
};

/** Đặt lại mật khẩu: có sẵn mật khẩu ngẫu nhiên (sửa được), Lưu là xong; mọi phiên của tài khoản đó bị đăng xuất. */
function DatMatKhau({ u, onClose }: { u: TaiKhoan; onClose: () => void }) {
  const api = useApi();
  const [a, setA] = useState(ngauNhien);
  const [loi, setLoi] = useState<string | null>(null);
  const [ban, setBan] = useState(false);
  const luu = async () => {
    setBan(true); setLoi(null);
    try { await api.patch(`/api/v1/users/${u.id}`, { password: a }); onClose(); } catch (e) { setLoi(errorText(e)); } finally { setBan(false); }
  };
  return (
    <Modal title={`Đặt lại mật khẩu — ${u.fullName}`} onClose={onClose} footer={<button type="button" className="btn btn-primary" disabled={ban || a.length < 8} onClick={() => void luu()}>{ban ? 'Đang lưu…' : 'Lưu'}</button>}>
      <Field label="Mật khẩu mới" full>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input" autoComplete="off" autoFocus value={a} onChange={(e) => setA(e.target.value)} style={{ fontFamily: 'monospace' }} />
          <button type="button" className="btn" onClick={() => setA(ngauNhien())}>Tạo lại</button>
          <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(a)}>Chép</button>
        </div>
      </Field>
      {a.length < 8 ? <div style={{ gridColumn: '1 / -1', fontSize: 12.5, color: '#c62828' }}>Mật khẩu tối thiểu 8 ký tự</div> : null}
      <div className="muted" style={{ gridColumn: '1 / -1', fontSize: 12.5 }}>Chép gửi cho người dùng. Lưu xong, tài khoản này bị đăng xuất ở mọi máy.</div>
      {loi ? <ErrorBox error={loi} /> : null}
    </Modal>
  );
}
