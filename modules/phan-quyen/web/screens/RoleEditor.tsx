/**
 * SỬA NHÓM QUYỀN — bảng kiểu ảnh 02 (HT12-KhoiDong) / Taxnet: mỗi phân hệ một khối gập được có công tắc "Toàn quyền"; dòng = chức năng
 * đã khai báo, cột = 7 thao tác chuẩn (Xem · Thêm · Sửa · Xoá · Duyệt · In · Xuất); ô chức năng không có thao tác đó để
 * "·"; việc riêng (Duyệt cấp 1, Nhận hàng…) là dòng con ngay dưới, tick ở cột theo action; báo cáo là một cây. Chọn nhanh (Toàn quyền, cột) tick đủ
 * mọi quyền. Tick chỉ đổi trên màn; bấm Lưu mới ghi qua API vai trò sẵn có (chống leo thang do máy chủ kiểm).
 * Vai trò hệ thống chỉ xem. Khối và nhóm báo cáo mặc định thu gọn.
 */
// [2026-11-14 05:30 PM kiennt] NT-HT-003 — HT12: thẻ theo phân hệ, mỗi màn một dòng (sổ đăng ký màn `GET /api/v1/man-hinh`) (đóng góp)
// [2026-12-21 10:55 PM Nguyễn Văn Thủy] HT12-CHUAN — P0-5: làm lại theo bảng kiểu Taxnet (khối phân hệ, cột chuẩn, quyền riêng dưới dòng, cây báo cáo, chọn nhanh trừ quyền nhạy cảm, xuất JSON) (đóng góp)
// [2026-12-22 02:30 PM Nguyễn Văn Thủy] HT12-CHUAN — khối quyền mặc định thu gọn như mẫu tham khảo, bấm mới mở (đóng góp)
// [2026-12-22 03:45 PM Nguyễn Văn Thủy] HT12-CHUAN — Thêm phân quyền ngay trên bảng (Mã, Tên, không vai trò nền), Lưu ghi thẳng không hộp hỏi; nhóm báo cáo bấm +/− được, nút Mở rộng toàn bộ (đóng góp)
// [2026-12-22 05:00 PM Nguyễn Văn Thủy] HT12-CHUAN — Thêm / Sửa / Xem cùng một khuôn (Mã, Tên ở đầu, sửa tên tại chỗ), tick sẵn khi Nhân bản / Dùng mẫu, ghi theo lô; XemQuyen cho quyền thực tế của một người (đóng góp)
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ErrorBox, Loading, Modal, errorText, useApi, useQuery, useQueryClient, useT } from '@ketoan/ui-kit';
import { cellOf, FS, laVaiTroNen, needsPassword, fromCoreRole, roleLabel, rolePath, TENANT_KEY_RE, toTenantKey, type CoreRoleDetail, type MatrixData, type MatrixPermission } from '../lib/matrix';
import { planGrid } from '../lib/grid';
import { deniedByRole, planRestriction, sourceOf, type ManHinhDef } from '../lib/man-hinh-grid';
import { dungBangQuyen, khoaCot, khoaKhoi, trangThai, type Dong, type Khoi } from '../lib/bang-quyen';
import { suaNhom, taoNhom } from '../lib/luu-quyen';
import { LoiSo, useDongSo } from '../lib/permission-rows';
import { NutNhapExcel } from './BangKeQuyen';
import { ngoaiTep, type KetQuaNhap } from '../lib/bang-ke-quyen';

const BORDER = '1px solid rgba(100,116,139,.2)';
const HEAD_BG = '#e6f4f1';
/** Chiều cao thanh tiêu đề khối (cố định để hàng tên cột dính ngay bên dưới). */
const THANH_KHOI = 44;
const OK_BG = '#e8f5e9';
const SAN_BG = 'rgba(100,116,139,.12)';
const CAM_BG = '#fee2e2';
const MAU = '#0f7b6c';

/** Mọi thứ một ô cần để vẽ và đổi tick. */
interface Ctx {
  readOnly: boolean;
  cam: boolean;
  now: (k: string) => boolean;
  set: (keys: string[], v: boolean) => void;
  changed: (k: string) => boolean;
  denied: (k: string) => boolean;
  source: (k: string) => 'rieng' | 'san' | null;
  /** Khối / nhóm báo cáo đang mở (mặc định thu gọn) và bấm để mở / thu. */
  mo: (key: string) => boolean;
  bat: (key: string) => void;
  /** Mở / thu một loạt nhóm cùng lúc (nút mở nhanh phần con của một nhóm). */
  datMo: (keys: readonly string[], v: boolean) => void;
  /** Chiều cao thanh trên cùng đang dính ⇒ tiêu đề khối dính ngay bên dưới. */
  dinh: number;
  /** Ô chỉ xem quyền thực tế: quyền đến từ nhóm nào (hiện khi rê chuột). */
  nguon?: (k: string) => string;
}

export function taiTep(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** `roleId === MOI`: thêm nhóm quyền — Mã, Tên + bảng quyền (trống, hoặc tick sẵn khi Nhân bản / Dùng mẫu). Không vai trò nền. */
export const MOI = 'moi';
/** Điền sẵn trang Thêm (Nhân bản, Dùng mẫu, Quyền riêng); coDinh = khoá Mã. */
export interface TickSan { ma?: string; ten: string; co: readonly string[]; coDinh?: boolean }

/** Mở / thu khối và nhóm báo cáo: mặc định thu gọn (tìm kiếm thì mở hết); nút Mở rộng / Thu gọn toàn bộ; từng khối / nhóm vẫn mở thu riêng. */
function useMoKhoi(q: string) {
  const [rieng, setRieng] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [moHet, setMoHet] = useState(false);
  const mo = (key: string) => rieng.get(key) ?? (moHet || !!q.trim());
  const datMo = (keys: readonly string[], v: boolean) => setRieng((m) => { const n = new Map(m); for (const k of keys) n.set(k, v); return n; });
  return {
    mo, datMo,
    bat: (key: string) => datMo([key], !mo(key)),
    nut: <NutMoHet mo={moHet} nhan={moHet ? 'Thu gọn toàn bộ' : 'Mở rộng toàn bộ'} khung onClick={() => { setMoHet(!moHet); setRieng(new Map()); }} />,
  };
}

/** Nút biểu tượng mũi tên kép: mở hết (⇊) / thu gọn (⇈); chữ chỉ hiện khi rê chuột. */
function NutMoHet({ mo, nhan, onClick, khung }: { mo: boolean; nhan: string; onClick: () => void; khung?: boolean }) {
  return (
    <button type="button" className={khung ? 'btn btn-sm' : undefined} title={nhan} aria-label={nhan}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      style={khung ? undefined : { border: 0, background: 'none', padding: 2, marginLeft: 8, cursor: 'pointer', color: MAU, fontSize: 12.5 }}>
      {/* [2026-12-23 03:45 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ icon, ghi chữ Mở rộng / Thu gọn cho dễ hiểu (đóng góp) */}
      {mo ? 'Thu gọn' : 'Mở rộng'}
    </button>
  );
}

// [2026-12-23 01:40 AM Nguyễn Văn Thủy] HT12-CHUAN — quyền nhạy cảm do đơn vị đánh dấu (Cài đặt); trống ⇒ theo quyền rủi ro cao của lõi (đóng góp)
export const KHOA_NHAY_CAM = '/api/v1/settings/values/bizcity.phan_quyen.quyen_nhay_cam';
/** Danh sách quyền nhạy cảm đơn vị đã đánh dấu (trống = chưa cấu hình). */
export const KHOA_BAT_MK = '/api/v1/settings/values/bizcity.phan_quyen.bat_mat_khau';
/** Đơn vị có bật Bắt nhập mật khẩu khi cấp quyền nhạy cảm không. */
export function useBatMk(): boolean {
  const api = useApi();
  const q = useQuery({ queryKey: ['phan-quyen', 'bat-mat-khau'], queryFn: () => api.get<{ value: unknown }>(KHOA_BAT_MK), retry: false });
  return q.data?.value === 'on';
}
// [2026-12-23 05:30 PM Nguyễn Văn Thủy] HT12-CHUAN — hộp nhập mật khẩu ngay lúc tích quyền nhạy cảm (đóng góp)
/** Hỏi mật khẩu của chính mình; đúng ⇒ onXong(true), Huỷ ⇒ onXong(false). */
function HoiMatKhau({ onXong }: { onXong: (dung: boolean) => void }) {
  const api = useApi();
  const [mk, setMk] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [ban, setBan] = useState(false);
  const gui = async () => {
    setBan(true); setLoi(null);
    try { await api.post('/api/v1/roles/xac-nhan-mat-khau', { matKhau: mk }); onXong(true); } catch (e) { setLoi(errorText(e)); setMk(''); } finally { setBan(false); }
  };
  return (
    <Modal title="Nhập mật khẩu của bạn" onClose={() => onXong(false)} footer={<><button type="button" className="btn" onClick={() => onXong(false)}>Huỷ</button><button type="button" className="btn btn-primary" disabled={!mk || ban} onClick={() => void gui()}>Xác nhận</button></>}>
      <div style={{ gridColumn: '1 / -1' }}>
        <input className="input" type="password" autoComplete="current-password" autoFocus style={{ width: '100%' }} placeholder="Mật khẩu đăng nhập của bạn" value={mk}
          onChange={(e) => setMk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && mk) void gui(); }} />
        {loi ? <div style={{ marginTop: 6, fontSize: 12.5, color: '#c62828' }}>{loi}</div> : null}
      </div>
    </Modal>
  );
}
export function useNhayCam(): string[] {
  const api = useApi();
  const q = useQuery({ queryKey: ['phan-quyen', 'nhay-cam'], queryFn: () => api.get<{ value: unknown }>(KHOA_NHAY_CAM), retry: false });
  return Array.isArray(q.data?.value) ? (q.data!.value as unknown[]).map(String) : [];
}
/** Hàm "quyền này có nhạy cảm không": theo danh sách của đơn vị, chưa cấu hình thì theo rủi ro cao. */
export const laNhayCam = (ds: readonly string[], perms: readonly MatrixPermission[]) => (k: string): boolean =>
  ds.length ? ds.includes(k) : perms.find((p) => p.key === k)?.risk === 'high';

/** Khoảng đệm trên của thân hộp / thẻ mà thanh dính phải phủ. */
const PHU = 20;
/** Thanh dính trên cùng khi lăn chuột; báo chiều cao để tiêu đề khối dính ngay bên dưới. */
function ThanhDinh({ children, onCao }: { children: ReactNode; onCao: (h: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(() => onCao(el.offsetHeight - PHU));
    o.observe(el);
    return () => o.disconnect();
  }, [onCao]);
  // Phủ cả khoảng đệm trên của thân hộp / thẻ (top âm + đệm bù) để chữ cuộn qua không lọt khe.
  return <div ref={ref} style={{ position: 'sticky', top: -PHU, marginTop: -PHU, paddingTop: PHU, zIndex: 6, background: '#fff', paddingBottom: 10, boxShadow: '0 1px 0 #e2e8f0' }}>{children}</div>;
}

/** `hop` = mở thành hộp chọn quyền (tiêu đề là chữ truyền vào), ẩn Mã / Tên — dùng cho Quyền riêng của một tài khoản. */
export function RoleEditor({ roleId, onClose, san, onTao, hop }: { roleId: string; onClose: () => void; san?: TickSan; onTao?: (code: string) => Promise<unknown>; hop?: string }) {
  const api = useApi();
  const dsNhay = useNhayCam();
  const qc = useQueryClient();
  const { t } = useT();
  const moi = roleId === MOI;
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const screens = useDongSo();
  const role = moi ? { id: MOI, code: '', label: '', kind: 'job', isActive: true, baseRole: null, system: false } : matrix.data?.roles.find((r) => r.id === roleId);
  const detail = useQuery({ queryKey: ['phan-quyen', 'role', roleId], queryFn: async () => fromCoreRole(await api.get<CoreRoleDetail>(rolePath(role!.code))), enabled: !!role && !role.system && !moi });
  const [ma, setMa] = useState(san?.ma ?? '');
  const [suaMa, setSuaMa] = useState(!!san);
  const [ten, setTen] = useState<string | null>(san?.ten ?? null);
  const [q, setQ] = useState('');
  const [chiCo, setChiCo] = useState(false);
  const [want, setWant] = useState<Map<string, boolean>>(() => new Map((san?.co ?? []).map((k) => [k, true])));
  const [saving, setSaving] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  // [2026-12-23 02:45 AM Nguyễn Văn Thủy] HT12-CHUAN — máy chủ đòi mật khẩu (thêm quyền nhạy cảm khi đơn vị bật) ⇒ hiện ô mật khẩu cạnh nút Lưu (đóng góp)
  const [matKhau, setMatKhau] = useState('');
  const batMk = useBatMk();
  const [cho, setCho] = useState<{ tat: string[]; con: string[] } | null>(null);
  const [hoiMk, setHoiMk] = useState(false);
  const mk = useMoKhoi(q);
  const [dinh, setDinh] = useState(0);
  const [nhap, setNhap] = useState<KetQuaNhap | null>(null);

  const m = matrix.data;
  const cam = role?.kind === 'restriction';
  const base = (k: string) => (!m || !role || moi ? false : cam ? deniedByRole(detail.data, k) : cellOf(m, role.id, k) === 'allow');
  const now = (k: string) => want.get(k) ?? base(k);
  const bang = useMemo(
    () => (m ? dungBangQuyen(screens.data?.dong ?? [], m.permissions, { q, thuTu: screens.data?.thuTu, ...(chiCo ? { chiCo: now } : {}) }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [m, screens.data, q, chiCo, want, detail.data],
  );
  if (matrix.isLoading || screens.isLoading || (role && !role.system && !moi && detail.isLoading)) return <Loading />;
  if (!screens.data) return <LoiSo loi={screens.error} thuLai={() => void screens.refetch()} />;
  if (matrix.error) return <ErrorBox error={errorText(matrix.error)} />;
  if (!m || !role) return <ErrorBox error="Không tìm thấy vai trò" />;
  const nen = !moi && laVaiTroNen(role.code); // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — vai trò nền chỉ xem (đóng góp)
  const readOnly = role.system || !role.isActive || nen;
  // [2026-12-23 05:00 PM Nguyễn Văn Thủy] HT12-CHUAN — Thêm vai trò điền sẵn Tên (Vai trò mới N, không trùng) và Mã theo Tên; sửa Mã tay thì thôi tự theo (đóng góp)
  const tenMacDinh = (() => {
    const co = new Set((matrix.data?.roles ?? []).flatMap((r) => [r.label, r.code]));
    for (let i = 1; ; i++) { const t = i === 1 ? 'Vai trò mới' : `Vai trò mới ${i}`; if (!co.has(t) && !co.has(toTenantKey(t))) return t; }
  })();
  const tenHien = ten ?? (moi && !san ? tenMacDinh : roleLabel(role));
  const maHien = moi && !suaMa ? toTenantKey(tenHien) : ma;
  const setPairs = (pairs: [string, boolean][]) => setWant((prev) => {
    const next = new Map(prev);
    for (const [k, v] of pairs) { if (base(k) === v) next.delete(k); else next.set(k, v); }
    return next;
  });
  // [2026-12-23 12:20 AM Nguyễn Văn Thủy] HT12-CHUAN — tick quyền nhạy cảm chỉ hỏi một câu xác nhận, không đòi mật khẩu; Không ⇒ vẫn tick các quyền còn lại (đóng góp)
  /** Sắp Cho quyền nhạy cảm (rủi ro cao) chưa có ⇒ hỏi một lần; người dùng bấm Huỷ thì bỏ riêng các quyền đó ra. */
  const nhayCam = laNhayCam(dsNhay, m.permissions);
  /** Đơn vị bật Bắt nhập mật khẩu: đồng ý cấp xong thì hỏi mật khẩu ngay; null = đang chờ hộp mật khẩu. */
  const hoiNhayCam = (keys: string[], v: boolean): string[] | null => {
    if (!v || cam) return keys;
    const nhay = keys.filter((k) => !now(k) && nhayCam(k));
    if (!nhay.length) return keys;
    const ten = nhay.slice(0, 8).map((k) => `• ${m.permissions.find((p) => p.key === k)?.label ?? k}`).join('\n');
    const them = nhay.length > 8 ? `\n… và ${nhay.length - 8} quyền khác` : '';
    const con = keys.filter((k) => !nhay.includes(k));
    if (!window.confirm(`Quyền nhạy cảm:\n${ten}${them}\n\nBạn có muốn cấp không?`)) return con;
    if (batMk) { setCho({ tat: keys, con }); return null; }
    return keys;
  };
  const ctx: Ctx = {
    readOnly, cam, now,
    set: (keys, v) => { const r = hoiNhayCam(keys, v); if (r) setPairs(r.map((k) => [k, v])); },
    changed: (k) => !moi && want.has(k),
    denied: (k) => !moi && !cam && !want.has(k) && cellOf(m, role.id, k) === 'deny',
    source: (k) => (moi || cam || want.has(k) ? null : sourceOf(m, role, detail.data, k)),
    mo: mk.mo, bat: mk.bat, datMo: mk.datMo, dinh,
  };
  const ngoai = nhap ? ngoaiTep(m.permissions, nhap) : [];
  const plan = moi ? null : cam ? planRestriction(detail.data, want) : planGrid(m, role, detail.data, want);
  const doiTen = !moi && ten !== null && ten.trim() !== role.label && ten.trim().length > 0;
  const duocLuu = moi ? TENANT_KEY_RE.test(toTenantKey(maHien)) && tenHien.trim().length > 0 : !!plan?.ops.length || doiTen;
  const luu = async () => {
    setSaving(true); setLoi(null);
    const xn = hoiMk && matKhau ? { confirmPassword: matKhau } : {};
    try {
      if (moi) {
        await taoNhom(api, { code: toTenantKey(maHien), label: tenHien.trim(), co: [...want].filter(([, v]) => v).map(([k]) => k), reason: 'Thêm vai trò' }, xn);
        await onTao?.(toTenantKey(maHien));
      } else if (plan) {
        await suaNhom(api, role.code, {
          ...(doiTen ? { label: ten!.trim() } : {}),
          them: plan.ops.flatMap((op) => (op.kind === 'remove' ? [] : [{ permission: op.permission, effect: op.kind }])),
          go: plan.ops.flatMap((op) => (op.kind === 'remove' ? [op.rule.id] : [])),
          reason: `Sửa vai trò ${role.label}`,
        }, xn);
      }
      setWant(new Map());
      await qc.invalidateQueries({ queryKey: ['phan-quyen'] });
      if (moi || hop) onClose();
    } catch (e) {
      const msg = errorText(e);
      if (needsPassword(msg) && !hoiMk) { setHoiMk(true); setLoi('Có quyền nhạy cảm: nhập mật khẩu của bạn rồi bấm Lưu lại.'); } else setLoi(msg);
    } finally {
      setSaving(false); setMatKhau('');
    }
  };
  const hopMk = cho ? <HoiMatKhau onXong={(dung) => { setPairs((dung ? cho.tat : cho.con).map((k) => [k, true])); setCho(null); }} /> : null;
  const oMk = hoiMk ? <input className="input" type="password" autoComplete="current-password" placeholder="Mật khẩu của bạn" style={{ width: 180 }} value={matKhau} onChange={(e) => setMatKhau(e.target.value)} /> : null;

  const bangNode = !bang.length ? <p className="muted">Không có chức năng nào khớp.</p> : bang.map((k) => <KhoiQuyen key={k.key} k={k} ctx={ctx} />);
  if (hop) {
    return (
      <Modal wide title={hop} onClose={onClose} footer={<>{oMk}<button type="button" className="btn btn-primary" disabled={!(moi ? (san?.coDinh ? want.size > 0 : duocLuu) : plan?.ops.length) || saving} onClick={() => void luu()}>{saving ? 'Đang lưu…' : 'Lưu'}</button></>}>
        {hopMk}
        {/* Thân hộp chia lưới nhiều cột ⇒ bọc một khối chiếm cả chiều ngang */}
        <div style={{ gridColumn: '1 / -1' }}>
          <ThanhDinh onCao={setDinh}>
          {moi && !san?.coDinh ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12, marginBottom: 10 }}>
              <label>Mã <span style={{ color: '#c62828' }}>*</span><input className="input" style={{ width: '100%' }} placeholder="Nhập mã" value={maHien} onChange={(e) => { setSuaMa(true); setMa(e.target.value); }} /></label>
              <label>Tên <span style={{ color: '#c62828' }}>*</span><input className="input" style={{ width: '100%' }} placeholder="Nhập tên" value={tenHien} onChange={(e) => setTen(e.target.value)} /></label>
            </div>
          ) : null}
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <input className="input" style={{ flex: 1 }} placeholder="Tìm chức năng…" value={q} onChange={(e) => setQ(e.target.value)} />
            {mk.nut}
          </div>
          </ThanhDinh>
          {loi ? <ErrorBox error={loi} /> : null}
          {bangNode}
        </div>
      </Modal>
    );
  }
  return (
    <div className="card card-body" style={{ paddingBottom: 0 }}>
      {hopMk}
      <ThanhDinh onCao={setDinh}>
      <div className="row" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-sm" onClick={onClose} title="Về danh sách vai trò">←</button>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{moi ? 'Thêm phân quyền' : readOnly ? 'Xem phân quyền' : 'Sửa phân quyền'}</h2>
        {nen ? <span className="badge" style={{ background: '#e0f2fe', color: '#075985' }} title="Hệ thống khai sẵn theo vị trí công việc. Muốn khác đi: quay lại danh sách, Nhân bản thành vai trò biến thể rồi sửa bản đó">Vai trò nền · hệ thống khai sẵn</span> : null}
        <input className="input" style={{ maxWidth: 260, marginLeft: 'auto' }} placeholder="Tìm chức năng…" value={q} onChange={(e) => setQ(e.target.value)} />
        {mk.nut}
        {!moi ? <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: FS.body, cursor: 'pointer' }}>
          <input type="checkbox" checked={chiCo} onChange={(e) => setChiCo(e.target.checked)} /> Chỉ hiện quyền đã cấp
        </label> : null}
        {/* [2026-12-30 03:50 PM Nguyễn Văn Thủy] HT12 — Nhập Excel chỉ ở trang Thêm / Sửa vai trò biến thể: điền tick, bấm Lưu mới ghi (đóng góp) */}
        {!readOnly && !cam ? <NutNhapExcel ma={moi ? undefined : role.code} onDoc={(kq) => { const known = new Set(m.permissions.map((p) => p.key)); ctx.set(kq.tick.filter(([k, v]) => v && known.has(k)).map(([k]) => k), true); setPairs(kq.tick.filter(([k, v]) => !v && known.has(k))); setNhap(kq); }} /> : null}
        {!readOnly ? oMk : null}
        {!readOnly ? <button type="button" className="btn btn-primary btn-sm" disabled={!duocLuu || saving} onClick={() => void luu()}>{saving ? 'Đang lưu…' : 'Lưu'}</button> : null}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 16, marginTop: 12 }}>
        <label>Mã <span style={{ color: '#c62828' }}>*</span>
          <input className="input" style={{ width: '100%' }} placeholder="Nhập mã" value={moi ? maHien : role.code} readOnly={!moi || !!san?.coDinh} onChange={(e) => { setSuaMa(true); setMa(e.target.value); }} /></label>
        <label>Tên <span style={{ color: '#c62828' }}>*</span>
          <input className="input" style={{ width: '100%' }} placeholder="Nhập tên" value={tenHien} readOnly={readOnly} onChange={(e) => setTen(e.target.value)} /></label>
      </div>
      </ThanhDinh>
      {cam ? <p style={{ marginTop: 8, fontSize: FS.body, background: CAM_BG, padding: '6px 10px', borderRadius: 6 }}>Vai trò <strong>Hạn chế</strong>: ô được tick là <strong>CẤM</strong> thao tác đó.</p> : null}
      {loi ? <ErrorBox error={loi} /> : null}
      {nhap ? <p className="muted" style={{ marginTop: 8, fontSize: FS.body }}>Đã điền theo cột <b>{nhap.cot}</b> của tệp — xem lại rồi bấm <b>Lưu</b>.{nhap.loi.length ? ` Bỏ qua ${nhap.loi.length} ô: ${nhap.loi.slice(0, 3).join('; ')}${nhap.loi.length > 3 ? '…' : ''}` : ''}</p> : null}
      {/* [2026-12-30 10:51 PM Johnny Chu - Chu Hoàng Anh] HT12-NHAP-COT — quyền chung của lõi (khoá kỳ, đọc sổ cái, quản lý người dùng…) không có dòng trong tệp: nói rõ, tick giữ như trên màn */}
      {ngoai.length ? (
        <details className="alert alert-warn" style={{ marginTop: 8, fontSize: FS.body }}>
          <summary>{t('phan-quyen:nhap.ngoai_tep', { so: ngoai.length, bat: ngoai.filter((p) => now(p.key)).length })}</summary>
          <ul style={{ margin: '6px 0 0' }}>{ngoai.map((p) => <li key={p.key}>{p.label} <code>{p.key}</code> — {t(now(p.key) ? 'phan-quyen:nhap.dang_bat' : 'phan-quyen:nhap.dang_tat')}</li>)}</ul>
        </details>
      ) : null}
      <div style={{ marginTop: 14, paddingBottom: 14 }}>
        {bangNode}
      </div>
    </div>
  );
}

/** Hộp bảng quyền chỉ xem của một tập quyền (quyền thực tế của một người): rê chuột vào ô thấy quyền đến từ nhóm nào. */
// [2026-12-23 01:40 AM Nguyễn Văn Thủy] HT12-CHUAN — `onLuu`: cùng hộp dùng để tích chọn một tập quyền (Cài đặt › Quyền nhạy cảm) (đóng góp)
export function XemQuyen({ tieuDe, co, nguon, onClose, onLuu, onSua }: { tieuDe: string; co: ReadonlySet<string>; nguon?: (k: string) => string; onClose: () => void; onLuu?: (co: Set<string>) => Promise<void>; /** Có ⇒ nút Sửa ở chân hộp (vai trò sửa được). */ onSua?: () => void }) {
  const api = useApi();
  // [2026-12-22 09:30 PM Nguyễn Văn Thủy] HT12-CHUAN — chỉ cần danh mục quyền ⇒ /roles/catalog, ai đăng nhập cũng xem được (Quyền của tôi) (đóng góp)
  const matrix = useQuery({ queryKey: ['phan-quyen', 'catalog'], queryFn: () => api.get<Pick<MatrixData, 'permissions'>>('/api/v1/roles/catalog') });
  const screens = useDongSo();
  const [q, setQ] = useState('');
  const mk = useMoKhoi(q);
  const [dinh, setDinh] = useState(0);
  const [chon, setChon] = useState(() => new Set(co));
  const [ban, setBan] = useState(false);
  const has = (k: string) => (onLuu ? chon : co).has(k);
  const bang = useMemo(() => (matrix.data ? dungBangQuyen(screens.data?.dong ?? [], matrix.data.permissions, { q, thuTu: screens.data?.thuTu, chiCo: onLuu ? undefined : has }) : []), [matrix.data, screens.data, q, co]); // eslint-disable-line react-hooks/exhaustive-deps
  if (matrix.isLoading || screens.isLoading) return <Loading />;
  if (!screens.data) return <LoiSo loi={screens.error} thuLai={() => void screens.refetch()} />;
  const set = (keys: string[], v: boolean) => setChon((x) => { const n = new Set(x); for (const k of keys) { if (v) n.add(k); else n.delete(k); } return n; });
  const ctx: Ctx = { readOnly: !onLuu, cam: false, now: has, set, changed: () => false, denied: () => false, source: () => null, nguon, mo: mk.mo, bat: mk.bat, datMo: mk.datMo, dinh };
  const luu = async () => { setBan(true); try { await onLuu!(chon); onClose(); } finally { setBan(false); } };
  return (
    <Modal wide title={onLuu ? `${tieuDe} · đã chọn ${chon.size}` : tieuDe} onClose={onClose} footer={onLuu
      ? <button type="button" className="btn btn-primary" disabled={ban} onClick={() => void luu()}>{ban ? 'Đang lưu…' : 'Lưu'}</button>
      : <>{onSua ? <button type="button" className="btn btn-primary" onClick={onSua}>Sửa</button> : null}<button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
      <div style={{ gridColumn: '1 / -1' }}>
        <ThanhDinh onCao={setDinh}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <input className="input" style={{ flex: 1 }} placeholder="Tìm chức năng…" value={q} onChange={(e) => setQ(e.target.value)} />
            {mk.nut}
          </div>
        </ThanhDinh>
        {bang.map((k) => <KhoiQuyen key={k.key} k={k} ctx={ctx} />)}
      </div>
    </Modal>
  );
}

/** Ô tích có trạng thái "một phần" (indeterminate). */
function Tick({ state, disabled, onChange, title, red }: { state: 'het' | 'mot-phan' | 'khong'; disabled?: boolean; onChange: (v: boolean) => void; title?: string; red?: boolean }) {
  return (
    <input type="checkbox" title={title} disabled={disabled} checked={state === 'het'} ref={(el) => { if (el) el.indeterminate = state === 'mot-phan'; }}
      onChange={(e) => onChange(e.target.checked)} style={{ width: 17, height: 17, cursor: disabled ? 'default' : 'pointer', accentColor: red ? '#c62828' : MAU }} />
  );
}

function Switch({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1, fontSize: FS.body }}>
      {label}
      <span onClick={() => !disabled && onChange(!on)} role="switch" aria-checked={on} tabIndex={0}
        onKeyDown={(e) => { if (!disabled && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); onChange(!on); } }}
        style={{ width: 36, height: 20, borderRadius: 10, background: on ? MAU : '#cfd4da', position: 'relative', transition: 'background .15s', flex: 'none' }}>
        <span style={{ position: 'absolute', top: 2, left: on ? 18 : 2, width: 16, height: 16, borderRadius: 8, background: '#fff', transition: 'left .15s' }} />
      </span>
    </label>
  );
}

function KhoiQuyen({ k, ctx }: { k: Khoi; ctx: Ctx }) {
  const mo = ctx.mo(k.key);
  const onToggle = () => ctx.bat(k.key);
  /** Dòng hiện: bỏ dòng con của nhóm báo cáo đang thu gọn. */
  const hien: Dong[] = [];
  let an = Infinity;
  for (const d of k.dong) {
    if (d.cap > an) continue;
    an = Infinity;
    hien.push(d);
    if (d.laNhom && !ctx.mo(`${k.key}/${d.key}`)) an = d.cap;
  }
  const tat = khoaKhoi(k);
  const daCap = tat.filter(ctx.now).length;
  // Tiêu đề khối dính dưới thanh trên cùng, hàng tên cột dính dưới tiêu đề khối ⇒ lăn tới đâu vẫn biết đang ở khối nào, cột nào.
  const TH: CSSProperties = { padding: '9px 8px', fontWeight: 600, fontSize: FS.body, textAlign: 'center', whiteSpace: 'nowrap', background: '#f5f8f9', position: 'sticky', top: ctx.dinh + THANH_KHOI, zIndex: 4 };
  const nhomCon = k.dong.filter((d) => d.laNhom).map((d) => `${k.key}/${d.key}`);
  const moHetCon = nhomCon.length > 0 && nhomCon.every(ctx.mo);
  return (
    <section style={{ border: BORDER, borderRadius: 8, marginBottom: 12, overflow: 'clip' }}>
      <div className="row" style={{ alignItems: 'center', gap: 12, padding: '0 14px', height: THANH_KHOI, boxSizing: 'border-box', background: HEAD_BG, cursor: 'pointer', position: 'sticky', top: ctx.dinh, zIndex: 5 }} onClick={onToggle}>
        <span style={{ color: MAU, fontWeight: 700, width: 14 }}>{mo ? '−' : '+'}</span>
        <strong style={{ fontSize: FS.group, color: MAU }}>{k.nhan}</strong>
        {nhomCon.length ? <NutMoHet mo={mo && moHetCon} nhan={mo && moHetCon ? 'Thu gọn mọi nhóm con' : 'Mở hết mọi nhóm con'} onClick={() => ctx.datMo([k.key, ...nhomCon], !(mo && moHetCon))} /> : null}
        <span className="muted" style={{ fontSize: FS.small, marginLeft: 'auto' }}>{daCap ? `${daCap} quyền đã cấp` : ''}</span>
        <span onClick={(e) => e.stopPropagation()}>
          <Switch label={ctx.cam ? 'Cấm cả phân hệ' : 'Toàn quyền'} on={tat.length > 0 && tat.every(ctx.now)} disabled={ctx.readOnly} onChange={(v) => ctx.set(tat, v)} />
        </span>
      </div>
      {mo ? (
        <div>
          {/* vf-ngoai-le: bảng sửa quyền chức năng × thao tác — mỗi ô là ô tích; bảng chung chưa có lưới sửa được (VFER-005) — [2026-12-21 10:55 PM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp) */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: FS.body }}>
            <thead>
              <tr style={{ borderBottom: BORDER }}>
                <th style={{ ...TH, textAlign: 'left', paddingLeft: 16, minWidth: 260 }}>{k.nhan === 'Báo cáo' ? 'Tên báo cáo' : 'Chức năng'}</th>
                {k.cot.map((c) => {
                  const ks = khoaCot(k, c.key);
                  return (
                    <th key={c.key} style={{ ...TH, width: 84 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        {c.label}
                        <Tick state={trangThai(ks, ctx.now)} disabled={ctx.readOnly || !ks.length} onChange={(v) => ctx.set(ks, v)} title={`Chọn cả cột ${c.label}`} red={ctx.cam} />
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>{hien.map((d) => <DongQuyen key={d.key} d={d} khoi={k.key} cot={k.cot.map((c) => c.key)} ctx={ctx} con={d.laNhom ? conCua(k.dong, d).map((x) => `${k.key}/${x}`) : []} />)}</tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function O({ p, ctx, nhan }: { p: MatrixPermission; ctx: Ctx; nhan?: string }) {
  const src = ctx.source(p.key);
  const on = ctx.now(p.key);
  const bg = ctx.denied(p.key) ? CAM_BG : ctx.cam && on ? CAM_BG : src === 'rieng' ? OK_BG : src === 'san' ? SAN_BG : undefined;
  const why = ctx.cam ? (on ? ' — đang CẤM' : '') : ctx.denied(p.key) ? ' — đang bị CẤM' : src === 'rieng' ? ' — Cho riêng của vai trò' : src === 'san' ? ' — có sẵn từ vai trò nền / kéo theo (bỏ tick = thêm Cấm)' : '';
  return (
    <label title={`${p.label}${ctx.nguon && on ? ` — có từ: ${ctx.nguon(p.key)}` : ""}${why}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 6px', borderRadius: 4, background: bg,
        outline: ctx.changed(p.key) ? '2px solid #f9a825' : undefined, outlineOffset: 1, cursor: ctx.readOnly ? 'default' : 'pointer' }}>
      <Tick state={on ? 'het' : 'khong'} disabled={ctx.readOnly} onChange={(v) => ctx.set([p.key], v)} red={ctx.cam} />
      {nhan ? <span style={{ fontSize: FS.body }}>{nhan}</span> : null}
    </label>
  );
}

/** Khoá các nhóm con (mọi cấp) nằm dưới một nhóm báo cáo. */
function conCua(ds: readonly Dong[], cha: Dong): string[] {
  const i = ds.indexOf(cha);
  const ra: string[] = [];
  for (let j = i + 1; j < ds.length && ds[j]!.cap > cha.cap; j++) if (ds[j]!.laNhom) ra.push(ds[j]!.key);
  return ra;
}

function DongQuyen({ d, khoi, cot, ctx, con }: { d: Dong; khoi: string; cot: string[]; ctx: Ctx; con: string[] }) {
  if (d.laNhom) {
    const ma = `${khoi}/${d.key}`;
    const het = ctx.mo(ma) && con.every(ctx.mo);
    return (
      <tr style={{ borderTop: BORDER }}>
        <td colSpan={cot.length + 1} style={{ padding: '8px 16px', paddingLeft: 16 + d.cap * 20, fontWeight: 600, cursor: 'pointer' }} onClick={() => ctx.bat(`${khoi}/${d.key}`)}>
          <span style={{ color: MAU, display: 'inline-block', width: 14 }}>{ctx.mo(ma) ? '−' : '+'}</span> {d.nhan}
          {con.length ? <NutMoHet mo={het} nhan={het ? 'Thu gọn phần con' : 'Mở hết phần con'} onClick={() => ctx.datMo([ma, ...con], !het)} /> : null}
        </td>
      </tr>
    );
  }
  const coO = Object.keys(d.o).length > 0;
  return (
    <>
      {/* [2026-12-30 02:41 PM Nguyễn Văn Thủy] APPROVAL-FLOW — bảng phẳng: dòng con (việc riêng) thụt vào "– tên", ô "·" = chức năng không có việc ở cột đó (đóng góp) */}
      {coO || d.tieuDe ? (
        <tr style={{ borderTop: d.con ? 'none' : BORDER }}>
          <td style={{ padding: d.con ? '4px 16px' : '7px 16px', paddingLeft: 16 + d.cap * 20 + (d.con ? 22 : 0), color: d.con ? '#334155' : undefined, fontWeight: d.con ? undefined : 500 }}>
            {d.con ? <span className="muted" style={{ marginRight: 6 }}>–</span> : null}{d.nhan}
          </td>
          {cot.map((c) => <td key={c} style={{ textAlign: 'center' }}>{d.o[c] ? <O p={d.o[c]!} ctx={ctx} /> : <span style={{ color: '#cbd5e1' }}>·</span>}</td>)}
        </tr>
      ) : null}
      {d.rieng.length ? (
        <tr style={{ borderTop: coO ? 'none' : BORDER }}>
          <td colSpan={cot.length + 1} style={{ padding: coO ? '0 16px 8px' : '7px 16px', paddingLeft: (coO ? 40 : 16) + d.cap * 20 }}>
            {!coO ? <span style={{ marginRight: 12 }}>{d.ma ? <span className="muted" style={{ fontSize: FS.small, marginRight: 8 }}>{d.ma}</span> : null}{d.nhan}</span> : null}
            <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px 18px' }}>
              {d.rieng.map((r) => <O key={r.p.key} p={r.p} ctx={ctx} nhan={r.nhan} />)}
            </span>
          </td>
        </tr>
      ) : null}
    </>
  );
}
