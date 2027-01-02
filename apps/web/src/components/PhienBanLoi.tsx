// [2026-12-01 08:52 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — K-10: chân trang "Open Silk phiên bản x": số của lõi ĐANG CHẠY (/api/v1/system/health → kernel = gói @bizcity/platform),
//   không ghi cứng. Cùng quy ước nhãn phiên bản của @bizcity/web-shell: một dòng chữ nhỏ, căn phải; chưa có số ⇒ không hiện gì (không "undefined").
import { useQuery } from '@tanstack/react-query';
import { makeT, useT, type ShellT } from '@bizcity/web-shell/i18n';
import { api } from '@/lib/api';

// [2026-12-31 05:00 PM Johnny Chu - Chu Hoàng Anh] BRAND-V2 — nhãn lấy từ lõi (openSilkLabel → "Open Backend phiên bản x"), không ghép chuỗi riêng: trước đây ghi cứng "Open Silk" nên lõi đổi tên mà chân trang vẫn tên cũ
// [2027-01-01 11:35 PM Johnny Chu - Chu Hoàng Anh] L-417 (open-backend) — bỏ import `openSilkLabel`: hàm này không nằm trong bề mặt công khai của lõi (be-mat).
//   Nhãn lấy cùng khoá lõi dùng (`footer.version` trong danh mục chữ của vỏ) qua `t` đã khai (web-shell/i18n#useT, #makeT); chữ hiện ra không đổi.
const tMacDinh = makeT('vi');
/** Nhãn phiên bản lõi; rỗng khi chưa có số. */
export const nhanPhienBanLoi = (kernel?: string | null, t: ShellT = tMacDinh) => (kernel && /^\d+\.\d+\.\d+/.test(kernel) ? t('footer.version', { version: kernel.trim() }) : '');

export function PhienBanLoi({ className = '' }: { className?: string }) {
  const { t } = useT();
  // Cùng khoá với AppLayout (đọc bookMode / envLabel) ⇒ một lần gọi /system/info cho cả trang.
  // [2026-12-08 06:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21: đọc /api/v1/system/info (có trên cả đường cũ lẫn UAR; health của lõi không mang các trường này)
  const kernel = useQuery({ queryKey: ['book-mode'], queryFn: () => api.get<{ kernel?: string }>('/api/v1/system/info'), staleTime: Infinity }).data?.kernel;
  const nhan = nhanPhienBanLoi(kernel, t);
  if (!nhan) return null;
  return <div className={`phien-ban-loi ${className}`.trim()} title={nhan}>{nhan}</div>;
}
