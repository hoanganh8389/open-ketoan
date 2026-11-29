// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ1 tài liệu 30: đọc Loại hợp đồng từ danh mục (thay mảng cứng CONTRACT_TYPES); chưa tải xong thì dùng bộ mặc định (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { CONTRACT_TYPE_DEFAULTS, type ContractTypeFlags } from '@ketoan/contracts';
import { api } from '@/lib/api';

export interface LoaiHopDong { code: string; name: string; note: string; isActive: boolean; flags: ContractTypeFlags }
interface DimRow { code: string; name: string; note: string; isActive: boolean; extra: Partial<ContractTypeFlags> }

const MAC_DINH: LoaiHopDong[] = CONTRACT_TYPE_DEFAULTS.map((t) => ({ code: t.code, name: t.name, note: '', isActive: true, flags: t.flags }));
const macDinhCua = (code: string) => CONTRACT_TYPE_DEFAULTS.find((t) => t.code === code)?.flags;

/** Cờ đầy đủ: thiếu trường nào lấy theo bộ mặc định cùng mã (loại tự thêm thì lấy loại "Khác"). */
export function chuanCo(code: string, extra: Partial<ContractTypeFlags>): ContractTypeFlags {
  const goc = macDinhCua(code) ?? macDinhCua('other')!;
  return { ...goc, ...extra, docs: Array.isArray(extra.docs) ? extra.docs : goc.docs, fields: Array.isArray(extra.fields) ? extra.fields : goc.fields };
}

/** Danh sách loại hợp đồng (cả loại đang ẩn) + tra theo mã. */
export function useContractTypes() {
  const q = useQuery({
    queryKey: ['dimensions', 'contract_type'], staleTime: 60_000,
    queryFn: () => api.get<DimRow[]>('/api/v1/dimensions/contract_type'),
  });
  const list: LoaiHopDong[] = q.data ? q.data.map((d) => ({ code: d.code, name: d.name, note: d.note, isActive: d.isActive, flags: chuanCo(d.code, d.extra ?? {}) })) : MAC_DINH;
  const sorted = [...list].sort((a, b) => a.flags.ma.localeCompare(b.flags.ma) || a.code.localeCompare(b.code));
  const byCode = new Map(sorted.map((t) => [t.code, t]));
  return { list: sorted, active: sorted.filter((t) => t.isActive), byCode, nameOf: (code?: string | null) => (code ? byCode.get(code)?.name ?? code : ''), query: q };
}

export const NHOM_LOAI: Record<ContractTypeFlags['group'], string> = { purchase: 'Mua', sale: 'Bán', expense: 'Chi phí', finance: 'Tài chính', internal: 'Nội bộ' };
export const DOI_TAC_LOAI: Record<ContractTypeFlags['partnerKind'], string> = { supplier: 'Nhà cung cấp', customer: 'Khách hàng', landlord: 'Bên cho thuê', platform: 'Sàn TMĐT', any: 'Bất kỳ' };
export const CO_LOAI: [keyof ContractTypeFlags, string, string][] = [
  ['hasItems', 'Dòng mặt hàng', 'Hợp đồng có danh sách mặt hàng / hàng hoá áp dụng'],
  ['hasPrices', 'Giá và chính sách', 'Khai giá, chiết khấu, thưởng, mua X tặng Y… theo hợp đồng'],
  ['hasSchedule', 'Kỳ thanh toán', 'Có lịch / kỳ thanh toán (thuê, dịch vụ, vay…)'],
  ['hasDeposit', 'Đặt cọc', 'Có tiền đặt cọc'],
  ['hasRenewal', 'Gia hạn', 'Có điều khoản gia hạn, cảnh báo sắp hết hạn'],
  ['hasApplications', 'Đơn vị đăng ký áp dụng', 'Chi nhánh đăng ký phần thực hiện của mình (giá trị phân bổ, hạn mức công nợ, chính sách trong khung HO)'],
  ['hasAcceptance', 'Nghiệm thu từng kỳ', 'Kỳ phải nghiệm thu mới lập yêu cầu thanh toán (dịch vụ, vận chuyển, trưng bày…)'],
  ['hasReconcile', 'Đối soát từng kỳ', 'Kỳ có đối soát doanh thu, phí, khấu trừ, số còn thu (sàn TMĐT, hợp tác)'],
  ['isRecord', 'Hồ sơ nội bộ', 'Không phải hợp đồng ký giữa các bên (vd mua lẻ) — dùng làm căn cứ nội bộ'],
];
