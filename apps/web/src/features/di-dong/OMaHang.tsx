// [2026-12-24 11:01 AM kiennt] NT-HT-007 — GĐ3: ô mã hàng dùng chung cho các màn điện thoại — gõ / dán, hoặc bấm Quét mở camera (đóng góp)
// [2026-12-24 02:37 PM kiennt] NT-HT-007 — ô tìm theo bản vẽ: kính lúp trong ô, nút quét trong ô, gửi bằng phím Tìm của bàn phím (bỏ nút Xem / Tìm riêng) (đóng góp)
import { useState } from 'react';
import { chuanMa } from './xemTon';
import { QuetCamera } from './QuetCamera';
import { HinhVe } from './HinhVe';
import { useChuDiDong } from './khung';

/** Ô tìm có nút quét. Gửi bằng Enter hoặc ngay khi quét được mã. `trang`: nền trắng trên đầu màn xanh (trang chủ). */
export function OMaHang({ giaTri, onDoi, onGui, goiY, trang = false, tuMo = false }: {
  giaTri: string;
  onDoi: (v: string) => void;
  onGui: (ma: string) => void;
  goiY: string;
  trang?: boolean;
  tuMo?: boolean;
}) {
  const t = useChuDiDong();
  const [quet, setQuet] = useState(false);
  const gui = (v: string) => {
    const ma = chuanMa(v);
    if (!ma) return;
    onGui(ma);
    onDoi(ma);
  };
  return (
    <>
      <form className={trang ? 'dd-tim dd-tim-trang' : 'dd-tim'} role="search" onSubmit={(e) => { e.preventDefault(); gui(giaTri); }}>
        <HinhVe k="tim" co={20} />
        <input type="search" enterKeyHint="search" autoComplete="off" spellCheck={false}
          aria-label={goiY} placeholder={goiY} value={giaTri} onChange={(e) => onDoi(e.target.value)} autoFocus={tuMo} />
        <button type="button" onClick={() => setQuet(true)} aria-label={t('didong:qm.nut_tip')} title={t('didong:qm.nut_tip')}><HinhVe k="quet" /></button>
      </form>
      {quet && <QuetCamera onDong={() => setQuet(false)} onMa={(ma) => { setQuet(false); gui(ma); }} />}
    </>
  );
}
