// [2026-11-29 10:30 PM Nguyễn Văn Thủy] HD — GĐ6.2: hộp nhập lý do dùng chung thay window.prompt (từ chối, huỷ, nghiệm thu…) (đóng góp)
/**
 * const lyDo = useHoiLyDo();
 *   const r = await lyDo.hoi({ title: 'Từ chối hợp đồng HD-01', label: 'Lý do từ chối' }); if (r === null) return;
 *   …{lyDo.hop}  ← đặt một lần trong JSX của màn
 * - Bắt buộc (mặc định): bấm Ghi khi trống → ô viền đỏ, chữ đỏ dưới ô; không gửi.
 * - Esc / Thoát → null (không làm gì).
 */
import { useRef, useState, type ReactNode } from 'react';
import { Field, Modal } from './ui';
import { useT } from '@bizcity/web-shell/i18n';

export interface HoiLyDo { title: string; label: string; placeholder?: string; okText?: string; batBuoc?: boolean; note?: ReactNode }

export function useHoiLyDo() {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const [hoiNay, setHoiNay] = useState<HoiLyDo | null>(null);
  const [text, setText] = useState('');
  const [daKiem, setDaKiem] = useState(false);
  const tra = useRef<((v: string | null) => void) | null>(null);
  const xong = (v: string | null) => { tra.current?.(v); tra.current = null; setHoiNay(null); };
  const hoi = (o: HoiLyDo) => new Promise<string | null>((resolve) => { tra.current?.(null); tra.current = resolve; setText(''); setDaKiem(false); setHoiNay(o); });
  const batBuoc = hoiNay?.batBuoc !== false;
  const loi = daKiem && batBuoc && !text.trim() ? `Nhập ${hoiNay?.label.toLowerCase() ?? 'lý do'}` : null;
  const ghi = () => { if (batBuoc && !text.trim()) { setDaKiem(true); return; } xong(text.trim()); };
  const hop = hoiNay && (
    <Modal title={hoiNay.title} helpKey="hop-ly-do" onClose={() => xong(null)}
      footer={<><button className="btn btn-primary" title="Ghi (Ctrl + S)" onClick={ghi}>{hoiNay.okText ?? 'Ghi'}</button><button className="btn" onClick={() => xong(null)}>{t('modal.exit')}</button></>}>
      <Field label={`${hoiNay.label}${batBuoc ? ' (*)' : ''}`} full error={loi}>
        <textarea className="input" rows={3} autoFocus value={text} placeholder={hoiNay.placeholder} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ghi(); } }} />
      </Field>
      {hoiNay.note && <div className="muted full" style={{ fontSize: 12 }}>{hoiNay.note}</div>}
    </Modal>
  );
  return { hoi, hop };
}
