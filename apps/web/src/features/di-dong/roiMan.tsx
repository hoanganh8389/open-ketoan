// [2026-12-30 04:38 PM kiennt] NT-HT-007 — hỏi trước khi thoát màn đang nhập dở: nút về, vuốt lùi, đóng thẻ (đóng góp)
/**
 * ============================================================================================================================
 * HỎI TRƯỚC KHI THOÁT — phiếu nhập, chương trình khuyến mại, phiếu điều chuyển
 * ----------------------------------------------------------------------------------------------------------------------------
 * App dùng BrowserRouter nên không có bộ chặn chuyển trang của router. Cách làm: khi màn có phần chưa lưu, thêm một mốc cùng địa chỉ
 * vào lịch sử trình duyệt. Vuốt lùi chỉ rơi khỏi mốc (màn vẫn còn nguyên) ⇒ mở tấm hỏi. Ở lại thì đặt lại mốc; Bỏ thì lùi tiếp.
 * Mốc chỉ đặt lại sau khi người dùng chạm nút: trình duyệt bỏ qua mốc thêm lúc không có thao tác. Vuốt lùi lần nữa khi tấm hỏi đang
 * mở là thoát hẳn.
 * ============================================================================================================================
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useChuDiDong } from './khung';
import { TamDuoi } from './KhungMan';

type LichSu = Pick<History, 'state' | 'pushState' | 'back'>;
const laMoc = (s: unknown) => !!(s as { ddChan?: boolean } | null)?.ddChan;

/** Mốc chặn trên lịch sử trình duyệt (tách khỏi React để kiểm bằng test). */
export function taoMoc(ls: LichSu) {
  let co = laMoc(ls.state); // tải lại trang khi đang đứng ở mốc
  let sau: (() => void) | null = null;
  return {
    dat() { if (co) return; ls.pushState({ ...(ls.state as object | null), ddChan: true }, ''); co = true; },
    /** Gỡ mốc rồi mới chạy `f` (chuyển trang), để lịch sử không còn mốc thừa. */
    rut(f: () => void) { if (!co) { f(); return; } sau = f; ls.back(); },
    /** Lịch sử vừa đổi: hỏi (còn phần chưa lưu), lùi tiếp (đã lưu hết), hoặc không phải việc của mốc. */
    khiLui(state: unknown, chuaLuu: boolean): 'hoi' | 'lui' | null {
      if (laMoc(state)) { co = true; return null; }
      if (!co) return null;
      co = false;
      if (sau) { const f = sau; sau = null; f(); return null; }
      return chuaLuu ? 'hoi' : 'lui';
    },
  };
}

/** `chuaLuu` = màn có phần chưa lưu; `ve` = nơi nút về đưa tới. */
export function useRoiMan(chuaLuu: boolean, ve: string) {
  const nav = useNavigate();
  const dich = (useLocation().state as { ve?: string } | null)?.ve ?? ve;
  const [moc] = useState(() => taoMoc(window.history));
  const [hoi, setHoi] = useState<'ve' | 'lui' | null>(null);
  const con = useRef(chuaLuu);
  useEffect(() => { con.current = chuaLuu; if (chuaLuu) moc.dat(); }, [chuaLuu, moc]);
  useEffect(() => {
    const cu = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual'; // rơi khỏi mốc thì màn đứng yên chỗ đang nhập
    const lui = (e: PopStateEvent) => {
      const x = moc.khiLui(e.state, con.current);
      if (x === 'hoi') setHoi('lui'); else if (x === 'lui') window.history.back();
    };
    const dongThe = (e: BeforeUnloadEvent) => { if (con.current) e.preventDefault(); };
    window.addEventListener('popstate', lui);
    window.addEventListener('beforeunload', dongThe);
    return () => { window.removeEventListener('popstate', lui); window.removeEventListener('beforeunload', dongThe); window.history.scrollRestoration = cu; };
  }, [moc]);
  /** Rời màn không hỏi (đã lưu xong hoặc người dùng chọn Bỏ). */
  const di = (den: string) => { con.current = false; setHoi(null); moc.rut(() => nav(den, { replace: true })); };
  return {
    dangHoi: hoi !== null,
    onVe: () => { if (chuaLuu) setHoi('ve'); else di(dich); },
    di,
    oLai: () => { setHoi(null); if (con.current) moc.dat(); },
    bo: () => { if (hoi === 'lui') { con.current = false; setHoi(null); window.history.back(); } else di(dich); },
  };
}

/** Tấm hỏi. `nhap` không có ⇒ loại phiếu không có nháp, chỉ Bỏ / Ở lại. */
export function HoiRoiMan({ roi, nhap, dangGhi }: { roi: ReturnType<typeof useRoiMan>; nhap?: { khoa?: string; luu: () => void }; dangGhi?: boolean }) {
  const t = useChuDiDong();
  if (!roi.dangHoi) return null;
  const cho = dangGhi ? t('didong:chung.dang_ghi') : undefined;
  return (
    <TamDuoi nhan={t('didong:roi.tieu_de')}>
      <div className="dd-ten"><h2>{t('didong:roi.tieu_de')}</h2><span>{nhap ? nhap.khoa ? t('didong:roi.chua_nhap_duoc', { ly_do: nhap.khoa }) : t('didong:roi.mo_ta') : t('didong:roi.mo_ta_khong_nhap')}</span></div>
      {nhap && <button type="button" className="dd-nut" disabled={!!cho || !!nhap.khoa} title={cho ?? nhap.khoa} onClick={nhap.luu}>{cho ?? t('didong:nm.ghi_nhap')}</button>}
      <div className="dd-chan-ngang dd-roi">
        <button type="button" className="dd-nut dd-nut-phu dd-roi-bo" disabled={!!cho} title={cho} onClick={roi.bo}>{t('didong:roi.bo')}</button>
        <button type="button" className={nhap && !nhap.khoa ? 'dd-nut dd-nut-phu' : 'dd-nut'} disabled={!!cho} title={cho} onClick={roi.oLai}>{t('didong:roi.o_lai')}</button>
      </div>
    </TamDuoi>
  );
}
