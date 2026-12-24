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

export function QuetCamera({ onMa, onDong }: { onMa: (ma: string) => void; onDong: () => void }) {
  const t = useChuDiDong();
  const video = useRef<HTMLVideoElement>(null);
  const [loi, setLoi] = useState<LoiCamera | null>(null);
  const [dangMo, setDangMo] = useState(true);
  const xong = useRef(false);
  // màn cha dựng lại hàm mỗi lần vẽ ⇒ giữ bản mới nhất trong ref, camera chỉ mở một lần
  const goiMa = useRef(onMa);
  goiMa.current = onMa;

  useEffect(() => {
    let dung = false;
    let luong: MediaStream | null = null;
    let hen = 0;
    const anToan = typeof window !== 'undefined' && window.isSecureContext;
    const canvas = document.createElement('canvas');
    const xacNhan = boXacNhan(2);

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
      const boDoc = await taoBoDocSan();
      const vong = async () => {
        if (dung || xong.current) return;
        let ma: string | null = null;
        if (v.readyState >= 2 && v.videoWidth) {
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
        const nhan = xacNhan(ma);
        if (nhan) {
          xong.current = true;
          navigator.vibrate?.(60);
          goiMa.current(nhan);
          return;
        }
        hen = window.setTimeout(() => void vong(), 150);
      };
      void vong();
    };
    void chay();
    return () => {
      dung = true;
      window.clearTimeout(hen);
      luong?.getTracks().forEach((x) => x.stop());
    };
  }, []);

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
        {dangMo && <p>{t('didong:qm.dang_mo')}</p>}
        {!dangMo && !loi && <p>{t('didong:qm.huong_dan')}</p>}
        {loi && (
          <div className="dd-bao dd-bao-loi">
            <p>{t(`didong:qm.loi_${loi}`)}</p>
            <button type="button" className="dd-nut" onClick={onDong}>{t('didong:qm.go_tay')}</button>
          </div>
        )}
      </div>
    </div>
  );
}
