// [2026-12-19 11:30 PM Võ Hoàng] PHASE-047 — I18N đợt 1: đổi ngôn ngữ không tải lại trang (VFER-015) — nhớ trên máy, số theo ngôn ngữ (VFER-017) (đóng góp)
/**
 * Ngôn ngữ giao diện của app.
 * - Bộ dịch và `setLocale` là của lõi (`I18nProvider`, `useLocale` — @bizcity/web-shell/i18n); ở đây chỉ nhớ lựa chọn và nối số.
 * - Nhớ trên máy (localStorage) để vẽ đúng ngay lúc mở trang, trước khi đăng nhập.
 * - Lưu theo người (VFER-015): khoá lõi `bizcity.ui.locale` qua `core.me.meta.*` (L1-12, `lib/tuy-chon-may-chu.ts`). Máy chủ là nguồn chính:
 *   đăng nhập máy khác vẫn thấy ngôn ngữ của mình. Chưa truyền `call` cho `I18nProvider` vì máy chủ chưa gắn `core.i18n.catalog`
 *   (lõi sẽ gọi `GET /api/v1/i18n` mỗi lần đổi); app tự đọc / ghi khoá đó, bộ chữ vẫn là bộ có sẵn trong gói.
 * - `GocNgonNgu` bọc phần màn: đặt locale số cho `lib/format` (money, price, num, parseNum) rồi vẽ lại cả phần màn theo ngôn ngữ mới,
 *   để mọi ô số đổi cùng lúc. Thẻ đang mở, phiếu dở đã nhớ ở bộ nhớ máy nên còn nguyên; dữ liệu giữ trong bộ đệm truy vấn.
 */
import { Fragment, useEffect, type CSSProperties, type ReactNode } from 'react';
import { isShellLocale, SHELL_LOCALES, useLocale, useT, type ShellLocale } from '@bizcity/web-shell/i18n';
import { chuMay, theoDoiChuMay } from '@/lib/auth';
import { datNgonNguSo } from '@/lib/format';
import { chonNguon, docMotLan, mayChu, nhoDaGhi, type TuyChonMayChu } from '@/lib/tuy-chon-may-chu';

const KHOA = 'ketoan.ngon-ngu';

/** Ngôn ngữ đã chọn trên máy này; chưa chọn / bộ nhớ bị chặn / giá trị lạ ⇒ tiếng Việt. */
export function ngonNguDaChon(): ShellLocale {
  try {
    const v = typeof window === 'undefined' ? null : window.localStorage.getItem(KHOA);
    return isShellLocale(v) ? v : 'vi';
  } catch { return 'vi'; } // nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư) — dùng tiếng Việt
}

function nhoNgonNgu(l: ShellLocale): void {
  try { window.localStorage.setItem(KHOA, l); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — vẫn đổi trên màn này, chỉ không nhớ */ }
}

// [2026-12-23 11:05 AM Võ Hoàng] PHASE-047 — VFER-015: ngôn ngữ lưu theo người trên máy chủ (khoá lõi bizcity.ui.locale), máy chủ là nguồn chính, bản trên máy đẩy lên một lần (đóng góp)
/** Khoá tuỳ chọn cá nhân của lõi (lõi đã đăng ký ở `core/i18n`); app không khai thêm khoá ngôn ngữ riêng. */
export const KHOA_NGON_NGU = 'bizcity.ui.locale';

// [2026-12-23 03:28 PM Võ Hoàng] PHASE-047 — VFER-015: nhớ ngôn ngữ trên máy là của ai — người sau chưa chọn gì thì về tiếng Việt, không nhận (và không ghi lên tài khoản) ngôn ngữ của người trước (đóng góp)
/** Khoá trên máy ghi ngôn ngữ đang nhớ là của ai (`<id đơn vị>:<id người dùng>`); chưa có = chọn từ trước VFER-015, chưa biết của ai. */
export const KHOA_CHU_LUA_CHON = 'ketoan.ngon-ngu.chu';
function chuLuaChon(): string | null {
  try { return window.localStorage.getItem(KHOA_CHU_LUA_CHON); } catch { return null; } // nuot-loi: trình duyệt chặn bộ nhớ — coi như chưa biết của ai
}
function nhoChuLuaChon(chu: string): void {
  try { window.localStorage.setItem(KHOA_CHU_LUA_CHON, chu); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — lần sau coi như chưa biết của ai */ }
}

/**
 * Đồng bộ ngôn ngữ với tài khoản đang đăng nhập: máy chủ có ngôn ngữ hợp lệ khác ngôn ngữ đang hiện ⇒ đổi theo máy chủ;
 * máy chủ chưa có mà máy đã chọn khác tiếng Việt (trước VFER-015, hoặc chính người này chọn lúc chưa lưu được) ⇒ đẩy lựa chọn đó lên một lần;
 * máy chủ chưa có và ngôn ngữ trên máy do người khác chọn ⇒ về tiếng Việt, không ghi gì. Chưa đăng nhập ⇒ không gọi.
 * Máy chủ lỗi ⇒ giữ ngôn ngữ đang có (lỗi đã vào khay Mã tra cứu ở `lib/api`).
 */
export async function dongBoNgonNgu(hienTai: ShellLocale, setLocale: (l: ShellLocale) => Promise<void>, mc: TuyChonMayChu = mayChu): Promise<void> {
  const chu = chuMay();
  if (!chu) return;
  let v: unknown;
  try { v = await docMotLan(KHOA_NGON_NGU, mc); } catch { return; } // nuot-loi: không đọc được máy chủ thì giữ ngôn ngữ đang có, lỗi đã vào khay Mã tra cứu (lib/api)
  const truoc = chuLuaChon();
  const cuaNguoiKhac = truoc !== null && truoc !== chu; // ngôn ngữ trên máy do người khác chọn ⇒ không phải của người này
  const { gia, dayLen } = chonNguon(isShellLocale(v) ? v : undefined, cuaNguoiKhac ? undefined : hienTai, (l) => l === 'vi');
  const dich = gia ?? 'vi';
  if (dich !== hienTai) await setLocale(dich);
  nhoChuLuaChon(chu);
  if (dayLen) await luuNgonNgu(hienTai, mc);
}

/** Ghi ngôn ngữ người dùng vừa chọn lên máy chủ (đã nhớ trên máy ở `GocNgonNgu`). Chưa đăng nhập ⇒ chỉ nhớ trên máy. */
export async function luuNgonNgu(l: ShellLocale, mc: TuyChonMayChu = mayChu): Promise<void> {
  const chu = chuMay();
  if (!chu) return;
  nhoChuLuaChon(chu);
  try { await mc.ghi(KHOA_NGON_NGU, l); nhoDaGhi(KHOA_NGON_NGU, l); } catch { /* nuot-loi: không ghi được máy chủ thì vẫn đổi trên máy này và nhớ ở máy, lỗi đã vào khay Mã tra cứu (lib/api) */ }
}

/** Bọc phần màn (trong `I18nProvider`): số theo ngôn ngữ đang chọn, nhớ lựa chọn, vẽ lại khi đổi; đăng nhập xong thì lấy ngôn ngữ của tài khoản. */
export function GocNgonNgu({ children }: { children?: ReactNode }) {
  const { locale, setLocale } = useLocale();
  datNgonNguSo(locale); // trước khi vẽ con: ô số của lần vẽ này đã theo ngôn ngữ mới
  useEffect(() => nhoNgonNgu(locale), [locale]);
  useEffect(() => {
    const chay = () => void dongBoNgonNgu(ngonNguDaChon(), setLocale);
    chay();
    return theoDoiChuMay(chay);
  }, [setLocale]);
  return <Fragment key={locale}>{children}</Fragment>;
}

/** Chọn ngôn ngữ (menu tài khoản): tên mỗi ngôn ngữ viết bằng chính ngôn ngữ đó (chữ khung của lõi `shell:locale.*`). */
export function ChonNgonNgu({ className, style }: { className?: string; style?: CSSProperties }) {
  const { t } = useT();
  const { locale, setLocale } = useLocale();
  return (
    <select className={className} style={style} value={locale} aria-label={t('locale.label')}
      onChange={(e) => { const l = e.target.value; if (isShellLocale(l)) { void setLocale(l); void luuNgonNgu(l); } }}>
      {SHELL_LOCALES.map((l) => <option key={l} value={l} lang={l}>{t(`locale.${l}`)}</option>)}
    </select>
  );
}
