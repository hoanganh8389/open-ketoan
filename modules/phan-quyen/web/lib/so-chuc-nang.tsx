// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — HT12 dựng bảng phân quyền từ Sổ chức năng (cùng nguồn với menu trái), bỏ sổ màn cũ /api/v1/man-hinh (đóng góp)
/**
 * DÒNG BẢNG PHÂN QUYỀN TỪ SỔ CHỨC NĂNG — `GET /api/v1/so-chuc-nang/bo-cuc`.
 * Khối = phân hệ của sổ (đúng tên, đúng thứ tự menu trái); dòng = chức năng; ô = khoá quyền thật của thao tác.
 * Báo cáo vào cây Báo cáo: phân hệ → nhóm → báo cáo. Khai thêm chức năng vào sổ là HT12 tự có dòng.
 */
import { ErrorBox, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import type { ManHinhDef } from './man-hinh-grid';

interface ThaoTacSo { quyen: string; nhan: string | null }
interface CNSo { id: string; ma: string; ten: string; loai: string; phanHe: string; nhom: string; thuTu: number; khu?: string; duongDan: string; thaoTac: Record<string, ThaoTacSo> }
interface BoCuc { phanHe: { key: string; ten: string; thuTu: number }[]; chucNang: CNSo[] }
export type DongSo = ManHinhDef & { loai?: string; cha?: string };

/** Nhãn thao tác ngoài cột chuẩn khi màn chưa đăng ký nhãn. */
const NHAN: Record<string, string> = {
  chot: 'Chốt', hanMuc: 'Hạn mức', guiDuyet: 'Gửi duyệt', boDuyet: 'Bỏ duyệt', 'bo-duyet': 'Bỏ duyệt', tuChoi: 'Từ chối', xuLy: 'Xử lý', luu: 'Lưu',
  ghiSo: 'Ghi sổ', khoa: 'Khoá', moKhoa: 'Mở khoá', tinh: 'Tính', chay: 'Chạy', nhan: 'Nhận', chuyen: 'Chuyển', dieuChinh: 'Điều chỉnh', cauHinh: 'Cấu hình',
};
const LOAI_TT = (k: string): ManHinhDef['thaoTac'][string]['loai'] => (k === 'xem' ? 'xem' : k === 'xuat' || k === 'in' ? 'xuat' : k === 'huy' || k === 'xoa' ? 'huy' : 'ghi');

export function tuSo(so: BoCuc): { dong: DongSo[]; thuTu: string[] } {
  const ten = new Map(so.phanHe.map((p) => [p.key, p.ten]));
  const dong = so.chucNang.map((c): DongSo => ({
    key: c.id, ma: c.ma, nhom: ten.get(c.phanHe) ?? c.phanHe, nhan: c.ten, duongDan: c.duongDan,
    loai: c.loai === 'bieu-do' ? 'bao-cao' : c.loai,
    cha: c.nhom || undefined,
    thaoTac: Object.fromEntries(Object.entries(c.thaoTac).map(([k, t]) => [k, { quyen: t.quyen, nhan: t.nhan ?? NHAN[k] ?? k, loai: LOAI_TT(k) }])),
  }));
  return { dong, thuTu: [...so.phanHe].sort((a, b) => a.thuTu - b.thuTu).map((p) => p.ten) };
}

/** Dòng bảng phân quyền + thứ tự khối, đọc một lần. */
export function useDongSo() {
  const api = useApi();
  return useQuery({ queryKey: ['phan-quyen', 'so-chuc-nang', 'bang-quyen'], queryFn: async () => tuSo(await api.get<BoCuc>('/api/v1/so-chuc-nang/bo-cuc')), staleTime: Infinity, retry: 5, refetchInterval: (q) => (q.state.error ? 10_000 : false) });
}

/** Chưa đọc được sổ: báo rõ + nút thử lại (không dựng bảng rỗng, tránh mọi quyền rơi hết vào "Quyền khác"). */
export function LoiSo({ loi, thuLai }: { loi: unknown; thuLai: () => void }) {
  return (
    <div className="card card-body">
      <ErrorBox error={`Chưa đọc được Sổ chức năng${loi ? `: ${errorText(loi)}` : ''}`} />
      <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={thuLai}>Thử lại</button>
    </div>
  );
}
