// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — kiểu dữ liệu + hook gọi API báo cáo biểu đồ (/api/v1/bieu-do/*), tách riêng khỏi báo cáo bảng (đóng góp)
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type KyMa = 'hom-nay' | '7-ngay' | '28-ngay' | 'quy' | 'nam';
export const KY: { ma: KyMa; nhan: string }[] = [
  { ma: 'hom-nay', nhan: 'Hôm nay' }, { ma: '7-ngay', nhan: '7 ngày' }, { ma: '28-ngay', nhan: '28 ngày' }, { ma: 'quy', nhan: 'Quý này' }, { ma: 'nam', nhan: 'Năm nay' },
];

// ── Bộ lọc ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type DonVi = { ma: string; ten: string; cap: string; tren: string; duong: string; dong: boolean };
export type BoLoc = { cap: string[]; donVi: DonVi[]; nhan: { ma: string; ten: string; soMa: number }[]; nhom: { ma: string; ten: string; tren: string }[] };

export function useBoLoc() {
  return useQuery({ queryKey: ['bieu-do', 'bo-loc'], queryFn: () => api.get<BoLoc>('/api/v1/bieu-do/bo-loc'), staleTime: 5 * 60_000 });
}

// ── Dữ liệu khối ─────────────────────────────────────────────────────────────────────────────────────────────────────
export type Ky = { ma: KyMa; nhan: string; tu: string; den: string; soNgay: number; truocTu: string; truocDen: string };
type TangGiam = number | null;
export type KhoiBanHang = {
  kpi: {
    doanhThuNgay: { giaTri: number; tangGiam: TangGiam }; spNgay: { giaTri: number; tangGiam: TangGiam };
    vongQuay: { giaTri: number | null; chenh: number | null }; ngayTon: { giaTri: number | null; chenh: number | null };
    aov: { giaTri: number; tangGiam: TangGiam };
  };
  xuHuong: { theo: 'ngay' | 'gio' | 'tuan'; diem: { nhan: string; nay: number; truoc: number }[]; mucTieu: { giaTri: number; mau: boolean } };
  tomTat: {
    tu: string; den: string; doanhThu: number; tangGiam: TangGiam; keHoachDoanhThu: { giaTri: number; mau: boolean };
    loiNhuan: number; bien: number; chenhBien: number | null; keHoachLoiNhuan: { giaTri: number; mau: boolean }; giaVon: number;
  };
  cuaHang: { chiSo: ChiSo; dau: DongCuaHang[]; cham: DongCuaHang[]; tong: number; keHoachMau: boolean };
  nhanHang: { dong: DongNhan[]; khac: { soNhan: number; soMa: number; spNgay: number; tyTrong: number } | null };
  luanChuyen: { theo: TheoLuanChuyen; tong: number; o: OLuanChuyen[] };
  kenhBan: { dong: { ma: string; ten: string; phu: string; spNgay: number; cr: number | null; mau: boolean; tyTrong: number }[] };
  hoanThanh: {
    otd: { giaTri: number; mucTieu: number; chenh: number; mau: boolean }; tyLeTra: { giaTri: number; chenh: number | null };
    chuKy: { giaTri: number; chenh: number; mau: boolean }; khachQuayLai: { giaTri: number; chenh: number | null }; nps: { giaTri: number; chenh: number; mau: boolean };
  };
  vung: { capNhan: string; dong: { ma: string; ten: string; doanhThu: number; soCuaHang: number; yoy: TangGiam }[] };
};
export type ChiSo = 'doanh-thu' | 'so-sp' | 'lai-gop';
export type TheoLuanChuyen = 'nhom' | 'nhan' | 'cua-hang';
export type DongCuaHang = { hang: number; ma: string; ten: string; phu: string; giaTri: number; soKeHoach: number | null; yoy: TangGiam };
export type DongNhan = { ma: string; ten: string; soMa: number; spNgay: number; tyTrong: number; yoy: TangGiam };
export type OLuanChuyen = { ma: string; ten: string; vongQuay: number; ngayTon: number | null; tonGiaTri: number; soMa: number; loai: 'nhanh' | 'on' | 'cham' | 'ton-dong'; muc: 'tot' | 'binh-thuong' | 'theo-doi' | 'nguy-cap' | 'ton-dong' };

export type Loc = { ky: KyMa; donVi?: string; nhan?: string; nhom?: string };
type KetQua<K extends keyof KhoiBanHang> = { ky: Ky; phamVi: { soDonVi: number | null }; khoi: Pick<KhoiBanHang, K> };

/** Gọi một nhóm khối của màn biểu đồ bán hàng; đổi tuỳ chọn của một thẻ chỉ gọi lại khối của thẻ đó. */
export function useKhoiBanHang<K extends keyof KhoiBanHang>(loc: Loc, khoi: K[], them: Record<string, string> = {}) {
  const q = { ky: loc.ky, donVi: loc.donVi, nhan: loc.nhan, nhom: loc.nhom, khoi: khoi.join(','), ...them };
  return useQuery({
    queryKey: ['bieu-do', 'ban-hang', q],
    queryFn: ({ signal }) => api.get<KetQua<K>>('/api/v1/bieu-do/ban-hang', q, signal),
    placeholderData: keepPreviousData, staleTime: 60_000,
  });
}
