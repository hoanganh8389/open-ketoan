// [2026-12-21 02:50 PM Võ Hoàng] BL-23 — ghế của tôi, ghế đang ngồi, tình trạng thẻ khi đổi ghế (UAT66, UAT67; thiết kế docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bl-23-thiet-ke.md) (đóng góp)
/**
 * GHẾ = một vai trò, ở một phạm vi, trong một khoảng thời gian (đặc tả không gian làm việc W01, W02).
 *   const q = useGheCuaToi();                       // GET /api/v1/quyen-chi-nhanh/ghe-cua-toi
 *   gheChonDuoc(g)                                  // ghế hết hạn / chưa tới / thu hồi / vai trò ngừng: không chọn được, kèm lý do
 *   gheDangNgoi(ds, chiNhanhDangLam, idDaChon)      // ghế đang ngồi
 *   tinhTrangThe({ the, manHinh, nguoi, chiNhanhDich, gheKhac })   // báo trước từng thẻ: dùng tiếp / chỉ xem / cần ghế khác / khoá
 * Quyền ghi vẫn do máy chủ quyết theo chi nhánh của yêu cầu; "một ghế cho mỗi thao tác ghi" (Q-11) chờ lane 1 (YC-L1-BL23-1).
 */
import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ROLE_LABELS, type Role } from '@ketoan/contracts';
import { api } from './api';
import { chuMay, useAuth } from './auth';
import type { ManHinhDto } from './manHinh';

export type TrangThaiGhe = 'hieu-luc' | 'chua-toi' | 'het-han' | 'thu-hoi' | 'vai-tro-ngung';
/** Khuôn của máy chủ (apps/api/src/modules/access/quyen-chi-nhanh.ts · GheDto). */
export interface GheDto {
  /** 'chinh' = vai trò chính; còn lại = id lần gán vai trò. */
  id: string; vaiTro: string | null; vaiTroDonVi: string | null; ten: string | null; loai: 'vai-tro' | 'han-che';
  /** chiNhanh = mã các chi nhánh ghế áp dụng; null = mọi chi nhánh. */
  phamVi: { kieu: string; ma: string | null; ten: string | null; chiNhanh: string[] | null };
  tuNgay: string | null; denNgay: string | null; trangThai: TrangThaiGhe; lyDo: string | null;
}
/** Chữ cần dịch: khoá i18n + tham số (màn gọi t(key, args)). */
export interface Chu { key: string; args?: Record<string, string | number> }

export function useGheCuaToi() {
  const { user } = useAuth();
  return useQuery({ queryKey: ['ghe-cua-toi', user?.tenant.id, user?.id], queryFn: () => api.get<{ homNay: string; ghe: GheDto[] }>('/api/v1/quyen-chi-nhanh/ghe-cua-toi'), enabled: Boolean(user), staleTime: 60_000 });
}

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
  ngheGhe.forEach((f) => f()); // BL-26: đổi ghế mà giữ chi nhánh cũng vẽ lại dải ghế và thẻ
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

/** Màn đăng ký khớp thẻ: đúng đường dẫn, không thì màn có đường dẫn dài nhất là tiền tố (trang con, vd hồ sơ NCC). */
function manCuaThe(ds: readonly ManHinhDto[], pathname: string): ManHinhDto | undefined {
  return ds.find((m) => m.duongDan === pathname) ?? ds.filter((m) => m.duongDan && pathname.startsWith(`${m.duongDan}/`)).sort((a, b) => b.duongDan.length - a.duongDan.length)[0];
}

/**
 * Báo trước từng thẻ đang mở sẽ ra sao nếu làm việc ở `chiNhanhDich` (UAT67):
 *   - mất quyền xem: ghế khác còn hiệu lực có ⇒ "cần ghế khác" (nêu ghế); không ⇒ "khoá";
 *   - còn xem, mất mọi quyền ghi ⇒ "chỉ xem"; mất một phần ⇒ "dùng tiếp" kèm thao tác bị mất;
 *   - màn chưa đăng ký quyền theo màn ⇒ "dùng tiếp" (máy chủ vẫn chặn ở từng yêu cầu).
 */
export function tinhTrangThe(o: { the: readonly { pathname: string; label: string }[]; manHinh: readonly ManHinhDto[]; nguoi: NguoiQuyen; chiNhanhDich: string; gheKhac: readonly { ghe: GheDto; nhan: string }[] }): DongTinhTrang[] {
  const co = quyenTai(o.nguoi, o.chiNhanhDich);
  return o.the.map(({ pathname, label }): DongTinhTrang => {
    const m = manCuaThe(o.manHinh, pathname);
    if (!m?.thaoTac.xem) return { pathname, label, tinhTrang: 'dung-tiep', viSao: { key: 'bang:ghe.vi_sao.chua_dang_ky' } };
    if (!co(m.thaoTac.xem.quyen)) {
      let cnKhac = '';
      const khac = o.gheKhac.find(({ ghe }) => (ghe.phamVi.chiNhanh ?? ['']).some((cn) => quyenTai(o.nguoi, cn)(m.thaoTac.xem!.quyen) && ((cnKhac = cn), true)));
      return khac
        ? { pathname, label, tinhTrang: 'can-ghe-khac', viSao: { key: 'bang:ghe.vi_sao.can_ghe_khac', args: { ghe: khac.nhan } }, gheMo: { ...khac, chiNhanh: cnKhac } }
        : { pathname, label, tinhTrang: 'khoa', viSao: { key: 'bang:ghe.vi_sao.khoa' } };
    }
    const ghi = Object.entries(m.thaoTac).filter(([, a]) => a.loai !== 'xem');
    const mat = ghi.filter(([, a]) => !co(a.quyen)).map(([k, a]) => a.nhan || k); // tên thao tác của màn (Lập, Sửa…)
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
  the: readonly { pathname: string; label: string; moTu?: MoTuGhe }[]; manHinh: readonly ManHinhDto[]; nguoi: NguoiQuyen;
  gheNgoi: GheDto; nhanGheNgoi: string; chiNhanh: string; gheKhac: readonly { ghe: GheDto; nhan: string }[];
}): DongTinhTrang[] {
  const phu = (g: GheDto, cn: string) => g.phamVi.chiNhanh === null || g.phamVi.chiNhanh.includes(cn);
  return o.the.map((x): DongTinhTrang => {
    const cn = x.moTu?.chiNhanh;
    if (cn && !phu(o.gheNgoi, cn)) {
      const xem = manCuaThe(o.manHinh, x.pathname)?.thaoTac.xem?.quyen;
      const khac = o.gheKhac.find(({ ghe }) => gheChonDuoc(ghe).duoc && phu(ghe, cn) && (!xem || quyenTai(o.nguoi, cn)(xem)));
      const viSao: Chu = { key: 'bang:ghe.vi_sao.ngoai_pham_vi', args: { cn, ghe: o.nhanGheNgoi } };
      return khac
        ? { pathname: x.pathname, label: x.label, tinhTrang: 'can-ghe-khac', viSao, gheMo: { ...khac, chiNhanh: cn } }
        : { pathname: x.pathname, label: x.label, tinhTrang: 'khoa', viSao };
    }
    return tinhTrangThe({ the: [x], manHinh: o.manHinh, nguoi: o.nguoi, chiNhanhDich: o.chiNhanh, gheKhac: o.gheKhac.filter(({ ghe }) => gheChonDuoc(ghe).duoc) })[0]!;
  });
}
