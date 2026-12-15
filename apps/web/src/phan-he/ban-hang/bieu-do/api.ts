// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — kiểu dữ liệu + hook khối của màn biểu đồ bán hàng (BH29); phần chung ở components/bieu-do (đóng góp)
import { useKhoi, type Loc, type TangGiam } from '@/components/bieu-do/api';
export { KY, useBoLoc, type KyMa, type Loc } from '@/components/bieu-do/api';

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


/** Gọi một nhóm khối của màn biểu đồ bán hàng. */
export function useKhoiBanHang<K extends keyof KhoiBanHang>(loc: Loc, khoi: K[], them: Record<string, string> = {}) {
  return useKhoi<Pick<KhoiBanHang, K>>('ban-hang', loc, khoi, them);
}
