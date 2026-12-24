// [2026-12-24 09:17 PM kiennt] BL-15 — ảnh hưởng khi đổi đơn vị cha, xem trước khi lưu (FR26) (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface Nguoi { ten: string; vaiTro: string; tai: string; hanChe: boolean }
export interface AnhHuong {
  code: string; ngay: string; soDonVi: number; chan: string | null; gioiHan: boolean; matPhamVi: Nguoi[]; themPhamVi: Nguoi[];
  viecMo: { tong: number; ds: { docNo: string; action: string; branchCode: string; path: string }[] };
  hangDangDi: { soPhieu: number; soLuong: number; ds: { docNo: string; ngay: string; tu: string; den: string; soLuong: number }[] };
  thayDoi: { loai: 'nhom' | 'congNo' | 'mst'; code: string; name: string; tu: string | null; den: string | null; coChungTu: boolean }[];
}
const so = (n: number) => n.toLocaleString('vi-VN');
const ngayVN = (d: string) => d.split('-').reverse().join('/');
const LOAI = { nhom: 'Nhóm giá vốn', congNo: 'Đơn vị công nợ nội bộ', mst: 'Mã số thuế' } as const;

export function useAnhHuong(code: string | null, parentCode: string, validFrom: string) {
  return useQuery({ queryKey: ['co-cau-anh-huong', code, parentCode, validFrom], enabled: !!code && !!validFrom, gcTime: 0, retry: false,
    queryFn: () => api.get<AnhHuong>('/api/v1/co-cau/anh-huong', { code: code!, parentCode, validFrom }) });
}

export function KhoiAnhHuong({ d }: { d: AnhHuong }) {
  const muc = (k: string, tieuDe: string, ds: string[], tong = ds.length) => (ds.length ? (
    <details key={k}><summary>{tieuDe}</summary><ul>{ds.map((x, i) => <li key={i}>{x}</li>)}{tong > ds.length && <li className="muted">và {so(tong - ds.length)} dòng nữa</li>}</ul></details>
  ) : null);
  const nguoi = (x: Nguoi) => `${x.ten} · ${x.vaiTro}${x.hanChe ? ' (vai trò hạn chế)' : ''}, gán tại ${x.tai}`;
  const cac = [
    muc('mat', `${so(d.matPhamVi.length)} người hết quyền theo vị trí cũ`, d.matPhamVi.map(nguoi)),
    muc('them', `${so(d.themPhamVi.length)} người có thêm quyền theo vị trí mới`, d.themPhamVi.map(nguoi)),
    muc('viec', `${so(d.viecMo.tong)} việc đang mở`, d.viecMo.ds.map((x) => `${x.docNo} · ${x.action} · ${x.branchCode}`), d.viecMo.tong),
    muc('hang', `${so(d.hangDangDi.soPhieu)} phiếu chuyển kho chưa nhận đủ, còn ${so(d.hangDangDi.soLuong)} đơn vị hàng`, d.hangDangDi.ds.map((x) => `${x.docNo} ngày ${ngayVN(x.ngay)} · ${x.tu} → ${x.den} · ${so(x.soLuong)}`), d.hangDangDi.soPhieu),
    ...(['nhom', 'congNo', 'mst'] as const).map((l) => { const ds = d.thayDoi.filter((x) => x.loai === l); return muc(l, `${LOAI[l]} đổi ở ${so(ds.length)} đơn vị`, ds.map((x) => `${x.name} (${x.code}): ${x.tu ?? 'chưa có'} → ${x.den ?? 'chưa có'}`)); }),
  ].filter(Boolean);
  return (
    <div className="ccm-ah" role="status">
      <div className="ccm-khoi-dau">Ảnh hưởng từ {ngayVN(d.ngay)}{d.soDonVi > 1 && ` · ${so(d.soDonVi)} đơn vị cùng chuyển`}</div>
      {d.chan && <div className="alert alert-bad">{d.chan}</div>}
      {cac.length ? cac : <div className="muted">Không đổi quyền, việc đang mở, hàng đang đi, giá vốn, công nợ hay mã số thuế của ai.</div>}
      {!d.gioiHan && (d.matPhamVi.length > 0 || d.themPhamVi.length > 0) && <div className="muted">Giới hạn theo chi nhánh đang tắt nên hiện chưa ai bị chặn xem.</div>}
      {d.hangDangDi.soPhieu > 0 && <div className="muted">Hàng đã xuất trước ngày này giữ công nợ theo đơn vị tại ngày xuất.</div>}
    </div>
  );
}
