// [2026-12-21 02:50 PM Võ Hoàng] BL-23 — ghế của tôi, ghế đang ngồi, tình trạng thẻ khi đổi ghế (UAT66, UAT67; thiết kế docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bl-23-thiet-ke.md) (đóng góp)
/**
 * GHẾ = một vai trò, ở một phạm vi, trong một khoảng thời gian (đặc tả không gian làm việc W01, W02).
 *   const q = useGheCuaToi();                       // GET /api/v1/quyen-chi-nhanh/ghe-cua-toi
 *   gheChonDuoc(g)                                  // ghế hết hạn / chưa tới / thu hồi / vai trò ngừng: không chọn được, kèm lý do
 *   gheDangNgoi(ds, chiNhanhDangLam, idDaChon)      // ghế đang ngồi
 *   tinhTrangThe({ the, screens, nguoi, chiNhanhDich, gheKhac })   // báo trước từng thẻ: dùng tiếp / chỉ xem / cần ghế khác / khoá
 * Quyền ghi vẫn do máy chủ quyết theo chi nhánh của yêu cầu; "một ghế cho mỗi thao tác ghi" (Q-11) chờ lane 1 (YC-L1-BL23-1).
 *
 * L2-01 — ghế hết giờ thì tự rời (UAT63, EX10):
 *   useTuRoiGheHetGio()                             // hẹn giờ tới giờ hết gần nhất (giờ máy chủ), tới giờ / mở lại cửa sổ thì xét lại, ghế vừa hết ⇒ nạp lại quyền
 *   roiGhe(truoc, sau, ds) · thongBaoRoiGhe(...)    // nhận ra lần tự rời ghế, câu báo cho dải vàng
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ROLE_LABELS, type Role } from '@ketoan/contracts';
import { api } from './api';
import { datCachTinhGheNgoi, maMay } from './may';
import { workBranch } from './workBranch';
import { chuMay, useAuth } from './auth';
import { dateTime } from './format';
import type { Screen } from '../screens/types';

export type TrangThaiGhe = 'hieu-luc' | 'chua-toi' | 'het-han' | 'thu-hoi' | 'vai-tro-ngung';
/** Khuôn của máy chủ (apps/api/src/modules/access/quyen-chi-nhanh.ts · GheDto). */
export interface GheDto {
  /** 'chinh' = vai trò chính; còn lại = id lần gán vai trò. */
  id: string; vaiTro: string | null; vaiTroDonVi: string | null; ten: string | null; loai: 'vai-tro' | 'han-che';
  /** chiNhanh = mã các chi nhánh ghế áp dụng; null = mọi chi nhánh. */
  phamVi: { kieu: string; ma: string | null; ten: string | null; chiNhanh: string[] | null };
  tuNgay: string | null; denNgay: string | null; trangThai: TrangThaiGhe; lyDo: string | null;
  /** L2-01: giờ bắt đầu / giờ hết đúng thời điểm (ISO) do máy chủ tính; máy chủ cũ không trả thì tính theo ngày. */
  tuLuc?: string | null; denLuc?: string | null;
  /** [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — id ghế của lõi (máy chủ trả từ YC-L1-BL23-1 D2); null = lõi không có ghế này. Gửi làm ghế đang ngồi cho nhật ký. */
  ghe?: string | null;
}
/** Khuôn trả về của GET /api/v1/quyen-chi-nhanh/ghe-cua-toi. `bayGio` = giờ máy chủ lúc trả (L2-01; máy chủ cũ không có). */
export interface GheCuaToiDto { homNay: string; bayGio?: string; ghe: GheDto[] }
/** Chữ cần dịch: khoá i18n + tham số (màn gọi t(key, args)). */
export interface Chu { key: string; args?: Record<string, string | number> }

const khoaGhe = (user: ReturnType<typeof useAuth>['user']) => ['ghe-cua-toi', user?.tenant.id, user?.id] as const;
export function useGheCuaToi() {
  const { user } = useAuth();
  return useQuery({ queryKey: khoaGhe(user), queryFn: async () => nhoDsGhe(await api.get<GheCuaToiDto>('/api/v1/quyen-chi-nhanh/ghe-cua-toi')), enabled: Boolean(user), staleTime: 60_000 });
}

// [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — nhớ danh sách ghế vừa đọc để mỗi lần ghi gửi đúng ghế đang ngồi (cùng hàm gheDangNgoi của dải ghế), và đổi ghế ghi một dòng nhật ký lõi
let dsGheDaDoc: { chu: string | null; ghe: readonly GheDto[] } | null = null;
export function nhoDsGhe(kq: GheCuaToiDto): GheCuaToiDto { dsGheDaDoc = { chu: chuMay(), ghe: kq.ghe }; return kq; }
/** Ghế lõi của ghế đang ngồi, chỉ khi danh sách đã đọc là của người đang dùng máy. */
export function gheLoiDangNgoi(chiNhanh: string): string | null {
  if (!dsGheDaDoc || dsGheDaDoc.chu !== chuMay()) return null;
  return gheDangNgoi(dsGheDaDoc.ghe, chiNhanh, idGheDaChon())?.ghe ?? null;
}
datCachTinhGheNgoi(() => gheLoiDangNgoi(workBranch.get()));


/** Ghế chọn để ngồi được không; không được thì vì sao (UAT66). Vai trò Hạn chế chỉ trừ quyền, không phải ghế để ngồi. */
export function gheChonDuoc(g: GheDto): { duoc: boolean; lyDo?: Chu } {
  if (g.trangThai === 'hieu-luc') return g.loai === 'han-che' ? { duoc: false, lyDo: { key: 'bang:ghe.ly_do.han_che' } } : { duoc: true };
  return { duoc: false, lyDo: { key: `bang:ghe.ly_do.${g.trangThai.replace(/-/g, '_')}`, args: { tu_ngay: g.tuNgay ?? '', den_ngay: g.denNgay ?? '', ly_do: g.lyDo ?? '—' } } };
}

/** Ghế có áp dụng ở chi nhánh này không ('' = chưa chọn chi nhánh: chỉ ghế toàn đơn vị). */
const apDungTai = (g: GheDto, cn: string) => g.phamVi.chiNhanh === null || (!!cn && g.phamVi.chiNhanh.includes(cn));

/** Ghế đang ngồi: ghế đã chọn nếu còn chọn được và áp dụng ở chi nhánh đang làm; không thì ghế theo chi nhánh đó; không có thì vai trò chính. */
export function gheDangNgoi(ds: readonly GheDto[], chiNhanh: string, idDaChon: string): GheDto | undefined {
  const ngoiDuoc = ds.filter((g) => gheChonDuoc(g).duoc && apDungTai(g, chiNhanh));
  return ngoiDuoc.find((g) => g.id === idDaChon) ?? ngoiDuoc.find((g) => g.phamVi.chiNhanh !== null) ?? ngoiDuoc.find((g) => g.id === 'chinh') ?? ngoiDuoc[0];
}

/** Ghế đã chọn, nhớ theo người dùng trên máy (khoá theo chủ máy như thẻ và phiếu dở — BL-20). */
const KHOA_GHE = 'ketoan.ghe';
export function idGheDaChon(): string {
  const chu = chuMay();
  try { return (chu && localStorage.getItem(`${KHOA_GHE}:${chu}`)) || ''; } catch { return ''; } // nuot-loi: trình duyệt chặn bộ nhớ — về ghế mặc định
}
// [2026-12-21 04:03 PM Võ Hoàng] BL-26 — ghế đã chọn có người nghe (đổi ghế giữ chi nhánh cũng vẽ lại); tên ghế dùng chung cho dải ghế và thẻ khoá (đóng góp)
const ngheGhe = new Set<() => void>();
export function nhoGheDaChon(id: string): void {
  const chu = chuMay();
  if (!chu) return;
  try { localStorage.setItem(`${KHOA_GHE}:${chu}`, id); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ mất phần nhớ ghế đã chọn */ }
  ghiDoiGhe(id); // [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — đổi ghế để lại một dòng nhật ký lõi (người, ghế, máy, giờ)
  ngheGhe.forEach((f) => f()); // BL-26: đổi ghế mà giữ chi nhánh cũng vẽ lại dải ghế và thẻ
}
/** [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — báo lõi đổi ghế (`core.workspace.switch`, ghi ghế cũ, ghế mới, máy, giờ). Ghế không có id lõi thì không gọi. Lỗi không chặn đổi ghế trên máy. */
export function ghiDoiGhe(id: string): void {
  const g = dsGheDaDoc?.chu === chuMay() ? dsGheDaDoc.ghe.find((x) => x.id === id)?.ghe : null;
  if (!g) return;
  void api.post('/api/v1/workspace/switch', { seat: g, machine: maMay() }).catch(() => undefined); // nuot-loi: nhật ký đổi ghế là phần thêm; mạng lỗi vẫn đổi ghế trên máy, lần ghi sau vẫn mang ghế đang ngồi
}
/** Ghế đã chọn, tự cập nhật khi đổi ghế (BL-26). */
export function useGheDaChon(): string {
  return useSyncExternalStore((f) => { ngheGhe.add(f); return () => { ngheGhe.delete(f); }; }, idGheDaChon, () => '');
}

type Dich = (key: string, args?: Record<string, string | number>) => string;
/** Tên ghế: tên vai trò của đơn vị, không thì tên vai trò hệ thống. */
export const tenGhe = (g: GheDto) => g.ten ?? (g.vaiTro ? ROLE_LABELS[g.vaiTro as Role] ?? g.vaiTro : '');
/** Phạm vi ghế: cả đơn vị / mã + tên chi nhánh, kho / vùng (số chi nhánh). */
export function phamViGhe(g: GheDto, t: Dich): string {
  if (g.phamVi.kieu === 'tenant') return t('bang:ghe.pham_vi_ca_don_vi');
  const ten = [g.phamVi.ma, g.phamVi.ten].filter(Boolean).join(' ');
  return g.phamVi.kieu === 'org_unit' ? t('bang:ghe.pham_vi_vung', { ten, n: g.phamVi.chiNhanh?.length ?? 0 }) : ten;
}
/** "<tên ghế> @ <phạm vi>". */
export const nhanGhe = (g: GheDto, t: Dich) => `${tenGhe(g)} @ ${phamViGhe(g, t)}`;

/** Quyền dùng để tính trước: quyền toàn đơn vị, quyền thêm và luật Cấm theo chi nhánh (khuôn SessionUser). */
export interface NguoiQuyen { permissions: string[]; theoChiNhanh?: Record<string, string[]>; camTheoChiNhanh?: Record<string, string[]> }
/** Mẫu quyền của luật Cấm: `*` khớp một vế `[a-z0-9-]*`, không vượt dấu `:` (như máy chủ và lib/auth.tsx). */
const khopMau = (mau: string, p: string): boolean =>
  mau.includes('*') ? new RegExp(`^${mau.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[a-z0-9-]*')}$`).test(p) : mau === p;
/** Có quyền `p` khi làm việc ở chi nhánh `cn` — cùng công thức `can()` ở lib/auth.tsx (Cấm tại chi nhánh thắng). */
export function quyenTai(n: NguoiQuyen, cn: string): (p: string) => boolean {
  return (p) => !(n.camTheoChiNhanh?.[cn]?.some((m) => khopMau(m, p))) && (n.permissions.includes(p) || !!n.theoChiNhanh?.[cn]?.includes(p));
}

export type TinhTrangThe = 'dung-tiep' | 'chi-xem' | 'can-ghe-khac' | 'khoa';
export interface DongTinhTrang {
  pathname: string; label: string; tinhTrang: TinhTrangThe; viSao: Chu;
  /** "Cần ghế khác": ghế còn hiệu lực xem được thẻ và chi nhánh để làm việc với ghế đó ('' = giữ chi nhánh đang làm) — BL-26 "Đổi ghế và mở". */
  gheMo?: { ghe: GheDto; nhan: string; chiNhanh: string };
}

/** Màn khớp thẻ: đúng đường dẫn, không thì màn có đường dẫn dài nhất là tiền tố (trang con, vd hồ sơ NCC). */
function manCuaThe(ds: readonly Screen[], pathname: string): Screen | undefined {
  return ds.find((m) => m.path === pathname) ?? ds.filter((m) => m.path && pathname.startsWith(`${m.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
}

/**
 * Báo trước từng thẻ đang mở sẽ ra sao nếu làm việc ở `chiNhanhDich` (UAT67):
 *   - mất quyền xem: ghế khác còn hiệu lực có ⇒ "cần ghế khác" (nêu ghế); không ⇒ "khoá";
 *   - còn xem, mất mọi quyền ghi ⇒ "chỉ xem"; mất một phần ⇒ "dùng tiếp" kèm thao tác bị mất;
 *   - màn chưa đăng ký quyền theo màn ⇒ "dùng tiếp" (máy chủ vẫn chặn ở từng yêu cầu).
 */
export function tinhTrangThe(o: { the: readonly { pathname: string; label: string }[]; screens: readonly Screen[]; nguoi: NguoiQuyen; chiNhanhDich: string; gheKhac: readonly { ghe: GheDto; nhan: string }[] }): DongTinhTrang[] {
  const co = quyenTai(o.nguoi, o.chiNhanhDich);
  return o.the.map(({ pathname, label }): DongTinhTrang => {
    const m = manCuaThe(o.screens, pathname);
    if (!m?.actions.read) return { pathname, label, tinhTrang: 'dung-tiep', viSao: { key: 'bang:ghe.vi_sao.chua_dang_ky' } };
    if (!co(m.actions.read.permission)) {
      let cnKhac = '';
      const khac = o.gheKhac.find(({ ghe }) => (ghe.phamVi.chiNhanh ?? ['']).some((cn) => quyenTai(o.nguoi, cn)(m.actions.read!.permission) && ((cnKhac = cn), true)));
      return khac
        ? { pathname, label, tinhTrang: 'can-ghe-khac', viSao: { key: 'bang:ghe.vi_sao.can_ghe_khac', args: { ghe: khac.nhan } }, gheMo: { ...khac, chiNhanh: cnKhac } }
        : { pathname, label, tinhTrang: 'khoa', viSao: { key: 'bang:ghe.vi_sao.khoa' } };
    }
    const ghi = Object.entries(m.actions).filter(([, a]) => a.kind !== 'read');
    const mat = ghi.filter(([, a]) => !co(a.permission)).map(([k, a]) => a.label || k); // tên thao tác của màn (Lập, Sửa…)
    if (!mat.length) return { pathname, label, tinhTrang: 'dung-tiep', viSao: { key: 'bang:ghe.vi_sao.du_quyen' } };
    return { pathname, label, tinhTrang: mat.length === ghi.length ? 'chi-xem' : 'dung-tiep', viSao: { key: 'bang:ghe.vi_sao.mat_ghi', args: { thao_tac: mat.join(', ') } } };
  });
}

// [2026-12-21 04:02 PM Võ Hoàng] BL-26 — thẻ xét lại quyền theo ghế đang ngồi; thẻ khoá thì không dựng màn (UAT69, FR69; mockup W03 vùng 1) (đóng góp)
/** Thẻ nhớ mình được mở từ ghế nào (ghế, nhãn lúc mở, chi nhánh làm việc lúc mở). Thẻ nhớ từ trước BL-26 không có. */
export interface MoTuGhe { ghe: string; nhan: string; chiNhanh: string }

/** Thẻ khoá (khoá hẳn hoặc phải đổi ghế mới xem được): thân thẻ không dựng màn, không tải số liệu. */
export const theBiKhoa = (d: Pick<DongTinhTrang, 'tinhTrang'>): boolean => d.tinhTrang === 'khoa' || d.tinhTrang === 'can-ghe-khac';

/**
 * Xét lại từng thẻ đang mở theo ghế đang ngồi `gheNgoi` ở chi nhánh `chiNhanh` (UAT69):
 *   1. thẻ mở ở một chi nhánh mà ghế đang ngồi không phủ ⇒ khoá, lý do "<chi nhánh> ngoài phạm vi ghế <ghế>"; còn ghế khác
 *      hiệu lực phủ chi nhánh đó (và xem được màn) ⇒ "cần ghế khác", kèm ghế để "Đổi ghế và mở";
 *   2. còn lại xét theo quyền màn ở chi nhánh đang làm, như hộp Đổi nơi làm việc báo trước (tinhTrangThe).
 * Ghế cả đơn vị (phạm vi null) phủ mọi chi nhánh; thẻ chưa nhớ ghế mở chỉ xét bước 2 (không khoá oan thẻ cũ).
 */
export function xetTheTheoGhe(o: {
  the: readonly { pathname: string; label: string; moTu?: MoTuGhe }[]; screens: readonly Screen[]; nguoi: NguoiQuyen;
  gheNgoi: GheDto; nhanGheNgoi: string; chiNhanh: string; gheKhac: readonly { ghe: GheDto; nhan: string }[];
}): DongTinhTrang[] {
  const phu = (g: GheDto, cn: string) => g.phamVi.chiNhanh === null || g.phamVi.chiNhanh.includes(cn);
  return o.the.map((x): DongTinhTrang => {
    const cn = x.moTu?.chiNhanh;
    if (cn && !phu(o.gheNgoi, cn)) {
      const xem = manCuaThe(o.screens, x.pathname)?.actions.read?.permission;
      const khac = o.gheKhac.find(({ ghe }) => gheChonDuoc(ghe).duoc && phu(ghe, cn) && (!xem || quyenTai(o.nguoi, cn)(xem)));
      const viSao: Chu = { key: 'bang:ghe.vi_sao.ngoai_pham_vi', args: { cn, ghe: o.nhanGheNgoi } };
      return khac
        ? { pathname: x.pathname, label: x.label, tinhTrang: 'can-ghe-khac', viSao, gheMo: { ...khac, chiNhanh: cn } }
        : { pathname: x.pathname, label: x.label, tinhTrang: 'khoa', viSao };
    }
    return tinhTrangThe({ the: [x], screens: o.screens, nguoi: o.nguoi, chiNhanhDich: o.chiNhanh, gheKhac: o.gheKhac.filter(({ ghe }) => gheChonDuoc(ghe).duoc) })[0]!;
  });
}

// [2026-12-22 11:25 AM Võ Hoàng] L2-01 — ghế hết giờ thì tự rời, có thông báo (UAT63, EX10; mockup W01 "18:00, uỷ quyền hết giờ"). Hẹn giờ theo mẫu `watchEnd` của lõi
//   (open-silk packages/web-shell/src/workspace-model.ts): giờ lấy từ máy chủ, chờ lâu chia từng ngày. App chưa dùng khung bàn làm việc của lõi (đóng góp)
export const NGAY_MS = 86_400_000;
const VN_MS = 7 * 3600_000;

/** Giờ hết của ghế (mili giây): `denLuc` của máy chủ; không có thì 00:00 giờ Việt Nam ngày sau `denNgay` (lõi 0.9.8 chỉ có ngày). null = không hết. */
export function gioHetGhe(g: GheDto): number | null {
  if (g.denLuc) { const t = Date.parse(g.denLuc); return Number.isFinite(t) ? t : null; }
  const m = g.denNgay ? /^(\d{4})-(\d{2})-(\d{2})/.exec(g.denNgay) : null;
  return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]! + 1) - VN_MS : null;
}

/** Giờ hết có giờ phút thật (không phải 00:00 ngày sau `denNgay`) — dải ghế nêu cả giờ thay vì chỉ ngày. */
export function denLucCoGio(g: GheDto): boolean {
  if (!g.denLuc) return false;
  const theoNgay = gioHetGhe({ ...g, denLuc: null });
  return theoNgay === null || Date.parse(g.denLuc) !== theoNgay;
}

/** Giờ máy chủ lúc này ≈ giờ máy chủ lúc trả + thời gian đã trôi trên máy kể từ lúc nhận (đồng hồ máy sai bao nhiêu cũng không sao). */
export function gioMayChu(bayGio: string | undefined, nhanLuc: number, nowMay = Date.now()): number {
  const t = bayGio ? Date.parse(bayGio) : NaN;
  return Number.isFinite(t) ? t + (nowMay - nhanLuc) : nowMay;
}

/** Giờ hết gần nhất trong các ghế còn hiệu lực (gồm vai trò Hạn chế: hết thì quyền cũng đổi). */
export function gioHetGanNhat(ds: readonly GheDto[]): number | null {
  const gio = ds.filter((g) => g.trangThai === 'hieu-luc').map(gioHetGhe).filter((x): x is number => x !== null);
  return gio.length ? Math.min(...gio) : null;
}

/** Ghế còn hiệu lực mà đã tới giờ hết ⇒ đánh dấu hết hạn ngay trên máy (không chờ máy chủ). Không có gì đổi thì trả nguyên mảng. */
export function apGioHet(ds: GheDto[], bayGio: number): GheDto[] {
  if (!ds.some((g) => g.trangThai === 'hieu-luc' && (gioHetGhe(g) ?? Infinity) <= bayGio)) return ds;
  return ds.map((g) => (g.trangThai === 'hieu-luc' && (gioHetGhe(g) ?? Infinity) <= bayGio ? { ...g, trangThai: 'het-han' as const } : g));
}

/** Bộ hẹn giờ của trình duyệt: cái gọi lại sau `ms`. */
export interface HenGio { set(fn: () => void, ms: number): unknown; clear(t: unknown): void }
const HEN_GIO_MAY: HenGio = { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t as ReturnType<typeof setTimeout>) };
/**
 * Gọi `khiHet` khi hết `conLai` mili giây (+250 ms cho chắc đã qua giờ ở máy chủ). Chờ quá một ngày thì hẹn từng ngày một
 * (bộ hẹn giờ trình duyệt không giữ được nhiều ngày). Trả hàm huỷ.
 */
export function henGioHet(conLai: number, khiHet: () => void, gio: HenGio = HEN_GIO_MAY): () => void {
  let t: unknown = null, huy = false;
  const cho = (left: number) => { t = gio.set(() => { if (huy) return; if (left > NGAY_MS) cho(left - NGAY_MS); else khiHet(); }, left > NGAY_MS ? NGAY_MS : Math.max(left, 0) + 250); };
  cho(conLai);
  return () => { huy = true; if (t !== null) gio.clear(t); };
}

/** Có ghế nào vừa thôi hiệu lực (hết giờ, thu hồi, máy chủ không còn trả) giữa hai lần đọc ⇒ quyền đã đổi, phải nạp lại. */
export function coGheVuaHet(truoc: readonly GheDto[], sau: readonly GheDto[]): boolean {
  const nay = new Map(sau.map((g) => [g.id, g.trangThai]));
  return truoc.some((g) => g.trangThai === 'hieu-luc' && nay.get(g.id) !== 'hieu-luc');
}

/** Lần đổi ghế đang ngồi từ `truoc` sang `sau` là TỰ RỜI (ghế cũ không còn ngồi được), không phải người dùng tự đổi. */
export function roiGhe(truoc: GheDto | undefined, sau: GheDto | undefined, ds: readonly GheDto[]): { cu: GheDto; moi: GheDto } | null {
  if (!truoc || !sau || truoc.id === sau.id) return null;
  const cu = ds.find((g) => g.id === truoc.id);
  return cu && !gheChonDuoc(cu).duoc ? { cu, moi: sau } : null;
}

/** Câu báo trên dải vàng: ghế cũ, giờ hết (không có giờ hết — vd bị thu hồi — thì giờ phát hiện), ghế đã về. */
export function thongBaoRoiGhe(r: { cu: GheDto; moi: GheDto }, nhan: (g: GheDto) => string, bayGio: number): Chu {
  return { key: 'bang:ghe.roi.bao', args: { cu: nhan(r.cu), gio: dateTime(new Date(gioHetGhe(r.cu) ?? bayGio)), moi: nhan(r.moi) } };
}

/**
 * Hẹn giờ tới giờ hết gần nhất của các ghế (giờ máy chủ). Tới giờ: đánh dấu ghế hết hạn ngay trên máy rồi hỏi lại máy chủ;
 * mở lại cửa sổ / quay lại thẻ trình duyệt (máy ngủ, bộ hẹn giờ bị hoãn): hỏi lại máy chủ. Ghế nào vừa thôi hiệu lực ⇒ nạp lại quyền
 * (`useAuth().reload`: nút duyệt của ghế cũ ẩn đi, thẻ xét lại theo BL-26). Gắn một lần trong khung (dải ghế).
 */
export function useTuRoiGheHetGio(): void {
  const { user, reload } = useAuth();
  const qc = useQueryClient();
  const q = useGheCuaToi();
  const data = q.data, nhanLuc = q.dataUpdatedAt;
  const truoc = useRef<{ chu: string; ghe: GheDto[] } | null>(null);
  const lanHoi = useRef(0);
  const chu = `${user?.tenant.id ?? ''}:${user?.id ?? ''}`;
  // Ghế vừa thôi hiệu lực ⇒ nạp lại quyền (không đổi người dùng, không đụng thẻ / phiếu dở).
  useEffect(() => {
    if (!data) return;
    if (truoc.current?.chu === chu && coGheVuaHet(truoc.current.ghe, data.ghe)) void reload();
    truoc.current = { chu, ghe: data.ghe };
  }, [data, chu, reload]);
  useEffect(() => {
    if (!data || !user) return;
    const khoa = khoaGhe(user);
    const bayGio = () => gioMayChu(data.bayGio, nhanLuc);
    // Không hỏi dồn: tới giờ thì cách lần trước ≥ 10 giây (máy chủ cũ không trả giờ mà đồng hồ máy nhanh), mở lại cửa sổ ≥ 1 giây (focus + visibilitychange).
    const hoiLai = (cach: number) => {
      if (Date.now() - lanHoi.current < cach) return;
      lanHoi.current = Date.now();
      void qc.invalidateQueries({ queryKey: khoa });
    };
    const het = () => {
      qc.setQueryData<GheCuaToiDto>(khoa, (cu) => (cu ? { ...cu, ghe: apGioHet(cu.ghe, bayGio()) } : cu));
      hoiLai(10_000);
    };
    const gio = gioHetGanNhat(data.ghe);
    const huy = gio === null ? () => undefined : henGioHet(gio - bayGio(), het);
    const xetLai = () => { if (document.visibilityState === 'visible') hoiLai(1_000); };
    document.addEventListener('visibilitychange', xetLai);
    window.addEventListener('focus', xetLai);
    return () => { huy(); document.removeEventListener('visibilitychange', xetLai); window.removeEventListener('focus', xetLai); };
  }, [data, nhanLuc, user, qc]);
}
