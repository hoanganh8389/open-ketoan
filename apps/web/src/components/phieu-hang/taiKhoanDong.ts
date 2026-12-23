// [2026-12-22 07:42 PM Võ Hoàng] S047-49 — tài khoản trên dòng phiếu bán / trả CHỈ HIỂN THỊ, đọc từ bút toán Kernel đã ghi; không có số tài khoản nào trong mã (đóng góp)
/**
 * Cột TK Nợ / TK Có trên dòng phiếu bán (BH10) / trả bán (BH11) — công tắc "Hiển thị tài khoản" của khung chứng từ chung.
 * Nguồn: các bút toán Kernel đã ghi của chứng từ (GET /api/v1/documents/:id, phần `entries`) — phân hệ không tự định khoản,
 * không đoán tài khoản (luật bốn câu, câu 4). Phiếu chưa ghi sổ: không có bút toán → ô gạch, rê chuột thấy "có sau khi ghi sổ".
 */
import { useQuery } from '@tanstack/react-query';
import { timChungTuTheoKhoa, useChungTu } from '@/features/documents/DinhKhoanChungTu';

/** Một dòng bút toán (đúng khuôn `EntryLine` của màn chứng từ kế toán). */
export interface DongButToan { accountCode: string; debit: number; credit: number; part: string; productSku?: string | null }
export interface ButToanDoc { isReversal: boolean; status: string; lines: DongButToan[] }
export interface TaiKhoanDong { no: string; co: string }

const noi = (xs: string[]) => [...new Set(xs.filter(Boolean))].join(', ');

/**
 * Tài khoản Nợ / Có của từng mã hàng theo phần tiền hàng (`part = goods`) của bút toán đang hiệu lực (bỏ bút toán đảo / đã bị đảo).
 * Mã hàng không có dòng riêng (bút toán gộp) → lấy tài khoản tiền hàng của cả chứng từ.
 */
export function taiKhoanTheoMaHang(entries: ButToanDoc[] | undefined | null): (sku: string) => TaiKhoanDong {
  const dong = (entries ?? []).filter((e) => !e.isReversal && e.status === 'posted').flatMap((e) => e.lines).filter((l) => l.part === 'goods');
  const ca = { no: noi(dong.filter((l) => l.debit > 0).map((l) => l.accountCode)), co: noi(dong.filter((l) => l.credit > 0).map((l) => l.accountCode)) };
  return (sku: string) => {
    const r = dong.filter((l) => l.productSku === sku);
    if (!r.length) return ca;
    return { no: noi(r.filter((l) => l.debit > 0).map((l) => l.accountCode)) || ca.no, co: noi(r.filter((l) => l.credit > 0).map((l) => l.accountCode)) || ca.co };
  };
}

/** Tài khoản theo mã hàng của chứng từ `docKey` (vd `phieu-ban:<id>`); chỉ đọc khi `bat` (công tắc bật, phiếu đã ghi sổ). */
export function useTaiKhoanDong(docKey: string | undefined, bat: boolean): (sku: string) => TaiKhoanDong | null {
  const k = useQuery({ queryKey: ['document-by-key', docKey], enabled: bat && Boolean(docKey), queryFn: () => timChungTuTheoKhoa(docKey!) });
  const q = useChungTu(bat ? k.data : null);
  const theo = taiKhoanTheoMaHang(q.data?.entries);
  return (sku: string) => (bat && q.data ? theo(sku) : null);
}
