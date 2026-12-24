// [2026-12-24 11:01 AM kiennt] NT-HT-007 — GĐ3: ô mã hàng dùng chung cho các màn điện thoại — gõ / dán, hoặc bấm Quét mở camera (đóng góp)
import { useState } from 'react';
import { chuanMa } from './xemTon';
import { QuetCamera } from './QuetCamera';
import { useChuDiDong } from './khung';

/**
 * Ô gõ mã + nút Quét (camera) + nút gửi. Gửi bằng Enter / nút, hoặc ngay khi quét được mã.
 * `xoaSauKhiGui`: màn thêm dòng (nhập mua) xoá ô để quét mã tiếp; màn xem (xem tồn) giữ mã.
 */
export function OMaHang({ giaTri, onDoi, onGui, nhanNut, xoaSauKhiGui = false, tuMo = false }: {
  giaTri: string;
  onDoi: (v: string) => void;
  onGui: (ma: string) => void;
  nhanNut: string;
  xoaSauKhiGui?: boolean;
  tuMo?: boolean;
}) {
  const t = useChuDiDong();
  const [quet, setQuet] = useState(false);
  const gui = (v: string) => {
    const ma = chuanMa(v);
    if (!ma) return;
    onGui(ma);
    onDoi(xoaSauKhiGui ? '' : ma);
  };
  const co = !!chuanMa(giaTri);
  return (
    <>
      <form className="dd-o-ma" onSubmit={(e) => { e.preventDefault(); gui(giaTri); }}>
        <input className="dd-o-tim" inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="characters" spellCheck={false}
          aria-label={t('didong:xt.o_ma')} placeholder={t('didong:xt.o_ma_goi_y')} value={giaTri} onChange={(e) => onDoi(e.target.value)} autoFocus={tuMo} />
        <button type="button" className="dd-nut dd-nut-phu dd-nut-quet" onClick={() => setQuet(true)} title={t('didong:qm.nut_tip')}>{t('didong:qm.nut')}</button>
        <button type="submit" className="dd-nut" disabled={!co} title={co ? undefined : t('didong:xt.xem_tip')}>{nhanNut}</button>
      </form>
      {quet && <QuetCamera onDong={() => setQuet(false)} onMa={(ma) => { setQuet(false); gui(ma); }} />}
    </>
  );
}
