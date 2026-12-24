// [2026-12-24 10:58 AM kiennt] NT-HT-007 — GĐ3: quét mã bằng camera điện thoại — BarcodeDetector khi có, không thì bộ đọc tự viết (maQuet); đọc trùng 2 lần mới nhận (đóng góp)
/**
 * ============================================================================================================================
 * QUÉT MÃ BẰNG CAMERA
 * ----------------------------------------------------------------------------------------------------------------------------
 * Mở camera sau, mỗi ~150ms đọc một khung: Chrome Android có BarcodeDetector ⇒ dùng; iPhone Safari không có ⇒ cắt dải giữa
 * khung hình vẽ lên canvas, đọc bằng maQuet.docAnh. Cùng một mã đọc được 2 lần liền mới trả về (bỏ khung nhoè đọc sai).
 * Mã trả về được tra như mã hàng (không có API tra mã vạch — mã vạch khác mã hàng thì màn báo không thấy, gõ tay).
 * Camera chỉ mở được trên https (hoặc localhost) và khi máy chủ cho phép (Permissions-Policy camera=(self)).
 * ============================================================================================================================
 */
import { useEffect, useRef, useState } from 'react';
import { docAnh } from './maQuet';
import { useChuDiDong } from './khung';
import { HinhVe } from './HinhVe';
import { chuanMa } from './xemTon';

type LoiCamera = 'quyen' | 'khong_co' | 'https' | 'chinh_sach' | 'khac';

/** Lỗi getUserMedia → khoá chữ. */
export function loiCamera(e: unknown, anToan: boolean): LoiCamera {
  if (!anToan) return 'https';
  const ten = (e as { name?: string } | null)?.name ?? '';
  if (ten === 'NotAllowedError' || ten === 'PermissionDeniedError') return 'quyen';
  if (ten === 'NotFoundError' || ten === 'OverconstrainedError' || ten === 'DevicesNotFoundError') return 'khong_co';
  if (ten === 'SecurityError') return 'chinh_sach';
  return 'khac';
}

/** Nhận mã khi đọc trùng `can` lần liền (khung sau khác mã ⇒ đếm lại). */
export function boXacNhan(can = 2) {
  let truoc = '';
  let dem = 0;
  return (ma: string | null): string | null => {
    if (!ma) return null;
    if (ma === truoc) dem += 1; else { truoc = ma; dem = 1; }
    return dem >= can ? ma : null;
  };
}

// [2026-12-24 02:37 PM kiennt] NT-HT-007 — quét liên tục ngay trong màn (Nhập mua): cùng một mã chỉ nhận lại sau khi đã rời khung hình (đóng góp)
/** Quét liên tục: nhận mã khi đọc trùng 2 lần; mã vừa nhận còn nằm trong khung thì không nhận lại, rời khung quá `nghi` ms mới tính lần quét mới. */
export function boQuetLienTuc(nghi = 1200) {
  const xacNhan = boXacNhan(2);
  const thay = new Map<string, number>();
  return (ma: string | null, luc: number): string | null => {
    const truoc = ma ? thay.get(ma) : undefined;
    if (ma && truoc !== undefined && luc - truoc < nghi) { thay.set(ma, luc); return null; }
    const m = xacNhan(ma);
    if (m) thay.set(m, luc);
    return m;
  };
}

interface BoDoc { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
const LOAI_MA = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'];

async function taoBoDocSan(): Promise<BoDoc | null> {
  const BD = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): BoDoc; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
  if (!BD) return null;
  try {
    const co = (await BD.getSupportedFormats?.()) ?? LOAI_MA;
    const dung = LOAI_MA.filter((f) => co.includes(f));
    return dung.length ? new BD({ formats: dung }) : null;
  } catch { // nuot-loi: trình duyệt khai có BarcodeDetector nhưng không chạy được ⇒ dùng bộ đọc tự viết
    return null;
  }
}

/** Đèn của camera (Android có, iPhone không cho trình duyệt bật). */
type RanhDen = MediaTrackConstraintSet & { torch?: boolean };

/** Mở camera sau vào `video` và đọc mã. `lienTuc` = đọc mãi (mỗi lần quét gọi onMa một lần), không thì dừng ở mã đầu tiên. */
function useCamera(onMa: (ma: string) => void, { bat = true, lienTuc = false, tamDung = false }: { bat?: boolean; lienTuc?: boolean; tamDung?: boolean } = {}) {
  const video = useRef<HTMLVideoElement>(null);
  const [loi, setLoi] = useState<LoiCamera | null>(null);
  const [dangMo, setDangMo] = useState(true);
  const [coDen, setCoDen] = useState(false);
  const [den, setDen] = useState(false);
  const ranh = useRef<MediaStreamTrack | null>(null);
  // màn cha dựng lại hàm mỗi lần vẽ ⇒ giữ bản mới nhất trong ref, camera chỉ mở một lần
  const goiMa = useRef(onMa);
  goiMa.current = onMa;
  const nghi = useRef(tamDung);
  nghi.current = tamDung;

  useEffect(() => {
    if (!bat) return;
    let dung = false;
    let luong: MediaStream | null = null;
    let hen = 0;
    const anToan = typeof window !== 'undefined' && window.isSecureContext;
    const canvas = document.createElement('canvas');
    const xacNhan = boXacNhan(2);
    const lienTucNhan = boQuetLienTuc();

    const chay = async () => {
      if (!anToan || !navigator.mediaDevices?.getUserMedia) { setLoi(loiCamera(null, anToan)); setDangMo(false); return; }
      try {
        luong = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e) {
        setLoi(loiCamera(e, anToan));
        setDangMo(false);
        return;
      }
      if (dung) { luong.getTracks().forEach((x) => x.stop()); return; }
      const v = video.current;
      if (!v) return;
      v.srcObject = luong;
      await v.play().catch(() => undefined); // nuot-loi: iOS đôi khi chặn play() lần đầu; khung hình vẫn chạy khi người dùng chạm
      setDangMo(false);
      ranh.current = luong.getVideoTracks()[0] ?? null;
      setCoDen(!!(ranh.current?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch);
      const boDoc = await taoBoDocSan();
      const vong = async () => {
        if (dung) return;
        let ma: string | null = null;
        if (!nghi.current && v.readyState >= 2 && v.videoWidth) {
          if (boDoc) {
            // nuot-loi: một khung hình đọc lỗi thì bỏ qua, vòng sau đọc khung kế tiếp
            const ds = await boDoc.detect(v).catch(() => []);
            ma = ds[0]?.rawValue?.trim() || null;
          } else {
            // dải giữa khung hình (cao 40%), thu về rộng ≤ 800 điểm cho nhanh
            const rong = Math.min(800, v.videoWidth);
            const cao = Math.round((v.videoHeight * 0.4 * rong) / v.videoWidth);
            canvas.width = rong;
            canvas.height = cao;
            const g = canvas.getContext('2d', { willReadFrequently: true });
            if (g) {
              g.drawImage(v, 0, v.videoHeight * 0.3, v.videoWidth, v.videoHeight * 0.4, 0, 0, rong, cao);
              ma = docAnh(g.getImageData(0, 0, rong, cao).data, rong, cao)?.ma ?? null;
            }
          }
        }
        if (dung) return;
        const nhan = lienTuc ? lienTucNhan(ma, Date.now()) : xacNhan(ma);
        if (nhan) {
          navigator.vibrate?.(60);
          goiMa.current(nhan);
          if (!lienTuc) return;
        }
        hen = window.setTimeout(() => void vong(), 150);
      };
      void vong();
    };
    void chay();
    return () => {
      dung = true;
      window.clearTimeout(hen);
      ranh.current = null;
      setCoDen(false);
      setDen(false);
      luong?.getTracks().forEach((x) => x.stop());
    };
  }, [bat, lienTuc]);

  const doiDen = () => {
    const moi = !den;
    // nuot-loi: máy báo có đèn nhưng không bật được ⇒ giữ nguyên trạng thái, vẫn quét bình thường
    void ranh.current?.applyConstraints({ advanced: [{ torch: moi } as RanhDen] }).then(() => setDen(moi)).catch(() => undefined);
  };
  return { video, loi, dangMo, coDen, den, doiDen };
}

/** Lớp quét toàn màn: đọc một mã rồi trả về; có ô gõ mã tay cho hàng không có mã vạch / camera không mở được; `onTim` = đường sang tìm theo tên. */
export function QuetCamera({ onMa, onDong, onTim }: { onMa: (ma: string) => void; onDong: () => void; onTim?: () => void }) {
  const t = useChuDiDong();
  const [go, setGo] = useState('');
  const { video, loi, dangMo } = useCamera(onMa);
  const co = !!chuanMa(go);
  return (
    // vf-ngoai-le: lớp camera toàn màn của app điện thoại /m (video + khung ngắm) — hộp thoại chung không chứa được video toàn màn
    <div className="dd-quet" role="dialog" aria-modal="true" aria-label={t('didong:qm.tieu_de')}>
      <video ref={video} className="dd-quet-video" playsInline muted />
      <div className="dd-quet-khung" aria-hidden="true"><span /></div>
      <div className="dd-quet-tren">
        <b>{t('didong:qm.tieu_de')}</b>
        <button type="button" className="dd-nut-nho" onClick={onDong}>{t('didong:qm.dong')}</button>
      </div>
      <div className="dd-quet-duoi">
        {loi ? <div className="dd-bao dd-bao-loi">{t(`didong:qm.loi_${loi}`)}</div> : <p>{t(dangMo ? 'didong:qm.dang_mo' : 'didong:qm.huong_dan')}</p>}
        <form className="dd-go-tay" onSubmit={(e) => { e.preventDefault(); if (co) onMa(chuanMa(go)); }}>
          <input value={go} onChange={(e) => setGo(e.target.value)} aria-label={t('didong:qm.go_tay')} placeholder={t('didong:qm.go_tay')} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="done" />
          <button type="submit" className="dd-nut" disabled={!co} title={co ? undefined : t('didong:xt.xem_tip')}>{t('didong:qm.lay')}</button>
        </form>
        {onTim && <button type="button" className="dd-nut dd-nut-phu" onClick={onTim}>{t('didong:chung.them_tay')}</button>}
      </div>
    </div>
  );
}

/** Dải camera đặt ngay trong màn, quét liên tục. `chu` = câu dưới khung ngắm; `bat` tắt thì chỉ hiện khung. */
export function DaiQuet({ onMa, bat, tamDung, chu }: { onMa: (ma: string) => void; bat: boolean; tamDung?: boolean; chu: string }) {
  const t = useChuDiDong();
  const { video, loi, dangMo, coDen, den, doiDen } = useCamera(onMa, { bat, lienTuc: true, tamDung });
  return (
    <section className="dd-dai-quet" aria-label={t('didong:qm.tieu_de')}>
      <video ref={video} playsInline muted />
      <div className="dd-dai-khung" aria-hidden="true" />
      <span className="dd-dai-chu">{!bat ? chu : loi ? t(`didong:qm.loi_${loi}`) : dangMo ? t('didong:qm.dang_mo') : chu}</span>
      {coDen && <button type="button" className="dd-dai-den" aria-label={t('didong:qm.den')} title={t('didong:qm.den')} aria-pressed={den} onClick={doiDen}><HinhVe k="den" co={20} /></button>}
    </section>
  );
}
