// [2026-12-27 12:15 PM Johnny Chu - Chu Hoàng Anh] BL-15 lát 2 — DM16: xem trước ảnh hưởng ngay trong hộp sửa đơn vị khi đổi cấp / đổi MST, trước khi bấm Lưu (FR26, UAT26)
/**
 * Gọi GET /api/v1/co-cau/units/:code/anh-huong (không ghi gì). Ngày đã qua: máy chủ từ chối, hộp hiện câu báo và nút Lưu vẫn để người dùng tự quyết
 * (máy chủ chặn lại khi lưu). Cảnh báo KT06-C07 / C08 chỉ nhắc, không chặn (chủ dự án chốt 27/12/2026).
 */
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Truck, UserMinus, UserPlus, ListTodo } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Loading } from '@/components/ui';

export interface TruocSau { truoc: string | null; sau: string | null; doi: boolean }
interface Nguoi { userId: string; ten: string; vaiTro: string; vung: string }
export interface AnhHuong {
  code: string; ngay: string;
  quanLy: TruocSau; giaVon: TruocSau; congNo: TruocSau; mst: TruocSau;
  matPhamVi: Nguoi[]; themPhamVi: Nguoi[];
  viecMo: { id: string; tieuDe: string; ghe: string; han: string | null }[];
  hangDangDi: { soPhieu: string; ngay: string; tu: string; den: string; trangThai: string; sku: string; donVi: string; conLai: number }[];
  coChungTu: boolean;
  canhBao: { ma: string; noiDung: string }[];
}

const ngayVN = (s: string) => s.split('-').reverse().join('/');
const soVN = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 });

export function AnhHuongDoiCap({ code, parentCode, taxCode, validFrom }: { code: string; parentCode?: string | null; taxCode?: string; validFrom: string }) {
  const q = useQuery({
    queryKey: ['co-cau-anh-huong', code, parentCode ?? null, taxCode ?? null, validFrom],
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(validFrom),
    queryFn: () => api.getQuiet<AnhHuong>(`/api/v1/co-cau/units/${encodeURIComponent(code)}/anh-huong`, {
      ...(parentCode !== undefined ? { parentCode: parentCode ?? '' } : {}), ...(taxCode !== undefined ? { taxCode } : {}), validFrom,
    }).then((r) => r.data),
    retry: false,
  });
  if (q.isLoading) return <div className="ccm-ah full"><Loading text="Đang xem ảnh hưởng…" /></div>;
  if (q.error) return <div className="alert alert-bad full">{errorText(q.error)}</div>;
  const a = q.data;
  if (!a) return null;
  const dong = (nhan: string, x: TruocSau) => (
    <tr key={nhan} className={x.doi ? 'doi' : ''}>
      <th>{nhan}</th>
      <td className="mono">{x.truoc ?? '—'}</td>
      <td>{x.doi ? <ArrowRight size={14} /> : null}</td>
      <td className="mono">{x.doi ? (x.sau ?? '—') : <span className="muted">không đổi</span>}</td>
    </tr>
  );
  const hang = a.hangDangDi.reduce((s, h) => s + h.conLai, 0);
  return (
    <div className="ccm-ah full">
      <div className="ccm-khoi-dau">Ảnh hưởng nếu lưu, tính từ ngày {ngayVN(a.ngay)}</div>
      {a.canhBao.map((c) => <div key={c.ma} className="alert alert-warn"><AlertTriangle size={14} /> <b>{c.ma}</b> · {c.noiDung}</div>)}
      {/* vf-ngoai-le: bảng trước / sau bốn dòng trong hộp thoại, không phải danh sách (đóng góp) */}
      <table className="ccm-ah-bang"><thead><tr><th /><th>Trước</th><th /><th>Sau</th></tr></thead><tbody>
        {dong('Cấp quản lý', a.quanLy)}
        {dong('Nhóm giá vốn', a.giaVon)}
        {dong('Đơn vị công nợ', a.congNo)}
        {dong('MST', a.mst)}
      </tbody></table>
      <div className="ccm-ah-dong"><UserMinus size={14} /> Mất phạm vi: {a.matPhamVi.length ? a.matPhamVi.map((n) => `${n.ten} (${n.vaiTro} @ ${n.vung})`).join('; ') : <span className="muted">không ai</span>}</div>
      <div className="ccm-ah-dong"><UserPlus size={14} /> Thêm phạm vi: {a.themPhamVi.length ? a.themPhamVi.map((n) => `${n.ten} (${n.vaiTro} @ ${n.vung})`).join('; ') : <span className="muted">không ai</span>}</div>
      <div className="ccm-ah-dong"><ListTodo size={14} /> Việc đang mở có ghế ở đơn vị: {a.viecMo.length ? a.viecMo.map((v) => v.tieuDe).join('; ') : <span className="muted">không có</span>}</div>
      <div className="ccm-ah-dong"><Truck size={14} /> Hàng đang đi: {a.hangDangDi.length
        ? <>{soVN(hang)} đơn vị hàng trên {new Set(a.hangDangDi.map((h) => h.soPhieu)).size} phiếu — {a.hangDangDi.map((h) => `${h.soPhieu} ${h.tu} → ${h.den}: ${soVN(h.conLai)} ${h.donVi} ${h.sku}`).join('; ')}</>
        : <span className="muted">không có</span>}</div>
      {a.hangDangDi.length > 0 && <div className="muted ccm-ah-dong">Phiếu đã xuất giữ đơn vị lúc xuất; công nợ nội bộ ghi theo ngày xuất (R03).</div>}
    </div>
  );
}
