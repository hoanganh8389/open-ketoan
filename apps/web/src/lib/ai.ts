// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: gọi API AI nhận diện (HT21 + hộp nhận diện hợp đồng) (đóng góp)
import { api } from './api';

export type J = Record<string, unknown>;
export interface AiTrangThai { batDat: boolean; coKhoa: boolean; nhaCungCap: string; moHinh: string; gioiHanMb: number; gioiHanThang: number; daDungThang: number; khung: string }
export interface AiCauHinh { batDat: boolean; nhaCungCap: 'anthropic' | 'openai'; moHinh: string; diaChi: string; mucSuyNghi: 'low' | 'medium' | 'high' | 'xhigh' | 'max'; gioiHanThang: number; gioiHanMb: number }
export interface AiCauHinhDoc extends AiCauHinh { capNhat: { boi: string; luc: string | null }; khoa: { set: boolean; updatedAt: string | null; updatedBy: string | null }; daDungThang: number; khung: string }
export interface GoiYHeThong {
  doiTac: { ten: string; mst: string; khop: { code: string; name: string; theo: 'mst' | 'ten' } | null; ungVien: { code: string; name: string; taxCode: string }[] } | null;
  donViKy: { ten: string; mst: string; khop: { code: string; name: string } | null } | null;
  soTrung: boolean; loaiHopDong: string;
  maHang: Record<string, { sku: string; name: string; theo: 'ma' | 'ma_vach' | 'ten' }>;
}
export interface KetQuaNhanDien { id: string; ketQua: J; goiY: GoiYHeThong; tuBoNho: boolean; luc: string; moHinh: string; tokenVao: number; tokenRa: number; ms: number; daDungThang: number; gioiHanThang: number }
export interface DongLichSu {
  id: string; luc: string; nguoi: string; trangThai: string; tep: { ten: string; mime: string; kb: number }[]; moHinh: string; nhaCungCap: string; tokenVao: number; tokenRa: number; ms: number; loi: string;
  loaiVanBan: string; tieuDe: string; so: string; doiTac: string; canhBao: number; apDung: { hopDong: string; luc: string; nguoi: string }[]; dungLai: number;
}
export interface SuaLai { truong: string; aiDoc: string; dungLa: string }
export interface GoiYMau { mst: string; doiTac: string; loaiVanBan: string; suaLai: SuaLai[]; lan: number; gan: string; mauCo: string | null }
export interface VanBanGan { id: string; luc: string; ganLuc: string; ganBoi: string; loai: string; tieuDe: string; so: string; ketQua: J; phuLuc?: { id: string; so: string; soThayDoi: number } | null; phuLucLoi?: string }
export interface MauHoc { id?: string; ten: string; phamVi: { mst: string; maDoiTac: string; loaiVanBan: string; tuKhoa: string[] }; goiY: string; suaLai: SuaLai[]; isActive: boolean; soLanDung?: number; createdBy?: string; createdAt?: string; updatedBy?: string; updatedAt?: string }

const P = '/api/v1/ai';
export const aiApi = {
  trangThai: () => api.getQuiet<AiTrangThai>(`${P}/trang-thai`).then((r) => r.data),
  cauHinh: () => api.get<AiCauHinhDoc>(`${P}/cau-hinh`),
  luuCauHinh: (cauHinh: AiCauHinh, khoa?: string | null) => api.put<{ ok: boolean; khoa: string }>(`${P}/cau-hinh`, { cauHinh, ...(khoa !== undefined ? { apiKey: khoa } : {}) }),
  thuKetNoi: () => api.post<{ moHinh: string; ms: number; tokenVao: number; tokenRa: number; traLoi: string }>(`${P}/thu-ket-noi`, {}),
  nhanDien: (b: { tep: { ten: string; mime: string; base64: string }[]; goiY?: string; loaiHopDong?: string; lamLai?: boolean }) => api.post<KetQuaNhanDien>(`${P}/hop-dong/nhan-dien`, b),
  apDung: (id: string, hopDong: string, apVao: string[], suaLai: SuaLai[] = []) => api.post(`${P}/nhat-ky/${encodeURIComponent(id)}/ap-dung`, { hopDong, apVao, suaLai }),
  gan: (id: string, hopDong: string) => api.post<{ hopDong: string; soVanBan: number; phuLuc: { id: string; so: string; soThayDoi: number } | null; phuLucLoi: string }>(`${P}/hop-dong/gan`, { id, hopDong }),
  goiYMauHoc: () => api.get<GoiYMau[]>(`${P}/mau-hoc/goi-y`),
  lichSu: (q: { tu?: string; den?: string; trangThai?: string }) => api.get<DongLichSu[]>(`${P}/nhat-ky`, q),
  chiTiet: (id: string) => api.get<J & { goiY: GoiYHeThong | null; ketQua?: J }>(`${P}/nhat-ky/${encodeURIComponent(id)}`),
  mauHoc: () => api.get<MauHoc[]>(`${P}/mau-hoc`),
  luuMauHoc: (m: MauHoc) => api.put<{ id: string }>(`${P}/mau-hoc`, m),
};

/** Tệp → base64 (bỏ tiền tố data:). */
export const tepBase64 = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => rej(r.error); r.readAsDataURL(f); });

// Đọc an toàn các trường JSON của kết quả.
export const o = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
export const a = (v: unknown): J[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as J[]) : []);
export const s = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');
export const n = (v: unknown): number | null => { if (typeof v === 'number') return Number.isFinite(v) ? v : null; const t = s(v).replace(/[^\d,.-]/g, ''); if (!t) return null; const x = /^\d{1,3}([.,]\d{3})+$/.test(t) ? Number(t.replace(/[.,]/g, '')) : Number(t.replace(',', '.')); return Number.isFinite(x) ? x : null; };
export const d = (v: unknown): string | null => { const t = s(v); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10); const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(t); return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : null; };

export const LOAI_VAN_BAN: Record<string, string> = { hop_dong: 'Hợp đồng', phu_luc: 'Phụ lục', thong_bao_chuong_trinh: 'Thông báo chương trình', bao_gia: 'Báo giá', bien_ban: 'Biên bản', mau_chua_dien: 'Mẫu chưa điền', khac: 'Khác' };
