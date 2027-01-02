// [2026-12-01 08:52 PM Johnny Chu - Chu Hoàng Anh] DOI-NGUON-0.7.7 — K-10: chân trang "Open Silk phiên bản x": số của lõi ĐANG CHẠY (/api/v1/system/health → kernel = gói @bizcity/platform),
//   không ghi cứng. Cùng quy ước nhãn phiên bản của @bizcity/web-shell: một dòng chữ nhỏ, căn phải; chưa có số ⇒ không hiện gì (không "undefined").
import { useQuery } from '@tanstack/react-query';
import { makeT, useT, type ShellLocale, type ShellT } from '@bizcity/web-shell/i18n';
import { api } from '@/lib/api';

// [2026-12-31 05:00 PM Johnny Chu - Chu Hoàng Anh] BRAND-V2 — nhãn lấy từ lõi (openSilkLabel → "Open Backend phiên bản x"), không ghép chuỗi riêng: trước đây ghi cứng "Open Silk" nên lõi đổi tên mà chân trang vẫn tên cũ
// [2027-01-01 11:35 PM Johnny Chu - Chu Hoàng Anh] L-417 (open-backend) — bỏ import `openSilkLabel`: hàm này không nằm trong bề mặt công khai của lõi (be-mat).
//   Nhãn lấy cùng khoá lõi dùng (`footer.version` trong danh mục chữ của vỏ) qua `t` đã khai (web-shell/i18n#useT, #makeT); chữ hiện ra không đổi.
const tMacDinh = makeT('vi');
// [2027-01-02 05:40 PM Johnny Chu - Chu Hoàng Anh] LOI-KHOA-HOC-F18 — thêm phiên bản Open Kế Toán trước phiên bản lõi: người dùng báo lỗi cần số của ứng dụng, không chỉ số của phần nền
/** Chữ riêng của chân trang (vùng `phienban`); tên ứng dụng giữ nguyên ở cả hai ngôn ngữ. */
const CHU_PHIEN_BAN = { vi: { phienban: { ung_dung: 'Open Kế Toán phiên bản {version}' } }, en: { phienban: { ung_dung: 'Open Kế Toán version {version}' } } } as const;
/** Nhãn phiên bản ứng dụng (gồm cả đuôi thử nghiệm, vd 0.7.0-rc.1); rỗng khi chưa có số. */
export const nhanPhienBanApp = (version?: string | null, locale: ShellLocale = 'vi') => (version && /^\d+\.\d+\.\d+/.test(version) ? makeT(locale, CHU_PHIEN_BAN)('phienban:ung_dung', { version: version.trim() }) : '');
/** Nhãn phiên bản lõi; rỗng khi chưa có số. */
export const nhanPhienBanLoi = (kernel?: string | null, t: ShellT = tMacDinh) => (kernel && /^\d+\.\d+\.\d+/.test(kernel) ? t('footer.version', { version: kernel.trim() }) : '');

export function PhienBanLoi({ className = '' }: { className?: string }) {
  const { t, locale } = useT();
  // Cùng khoá với AppLayout (đọc bookMode / envLabel) ⇒ một lần gọi /system/info cho cả trang.
  // [2026-12-08 06:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-21: đọc /api/v1/system/info (có trên cả đường cũ lẫn UAR; health của lõi không mang các trường này)
  const info = useQuery({ queryKey: ['book-mode'], queryFn: () => api.get<{ version?: string; kernel?: string }>('/api/v1/system/info'), staleTime: Infinity }).data;
  const nhan = [nhanPhienBanApp(info?.version, locale), nhanPhienBanLoi(info?.kernel, t)].filter(Boolean).join(' · ');
  if (!nhan) return null;
  return <div className={`phien-ban-loi ${className}`.trim()} title={nhan}>{nhan}</div>;
}
