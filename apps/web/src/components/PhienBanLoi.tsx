// [2026-12-01 08:52 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — K-10: chân trang "Open Silk phiên bản x": số của lõi ĐANG CHẠY (/api/v1/system/health → kernel = gói @bizcity/platform),
//   không ghi cứng. Cùng quy ước nhãn phiên bản của @bizcity/web-shell: một dòng chữ nhỏ, căn phải; chưa có số ⇒ không hiện gì (không "undefined").
import { useQuery } from '@tanstack/react-query';
import { openSilkLabel } from '@bizcity/web-shell/footer';
import { useT, type ShellT } from '@bizcity/web-shell/i18n';
import { api } from '@/lib/api';

// [2026-12-31 05:00 PM Johnny Chu - Chu Hoàng Anh] BRAND-V2 — nhãn lấy từ lõi (openSilkLabel → "Open Backend phiên bản x"), không ghép chuỗi riêng: trước đây ghi cứng "Open Silk" nên lõi đổi tên mà chân trang vẫn tên cũ
/** Nhãn phiên bản lõi; rỗng khi chưa có số. */
export const nhanPhienBanLoi = (kernel?: string | null, t?: ShellT) => (kernel && /^\d+\.\d+\.\d+/.test(kernel) ? openSilkLabel({ openSilk: { version: kernel } }, t) : '');

export function PhienBanLoi({ className = '' }: { className?: string }) {
  const { t } = useT();
  // Cùng khoá với AppLayout (đọc bookMode / envLabel) ⇒ một lần gọi /system/info cho cả trang.
  // [2026-12-08 06:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21: đọc /api/v1/system/info (có trên cả đường cũ lẫn UAR; health của lõi không mang các trường này)
  const kernel = useQuery({ queryKey: ['book-mode'], queryFn: () => api.get<{ kernel?: string }>('/api/v1/system/info'), staleTime: Infinity }).data?.kernel;
  const nhan = nhanPhienBanLoi(kernel, t);
  if (!nhan) return null;
  return <div className={`phien-ban-loi ${className}`.trim()} title={nhan}>{nhan}</div>;
}
