// [2026-12-24 02:00 PM kiennt] NT-HT-007 — GĐ1: hộp "Cài app điện thoại" trên bản máy tính — đường dẫn /m/cai-dat kèm mã đơn vị, nút chép, mã QR để quét bằng điện thoại (đóng góp)
import { useMemo, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Modal } from '@/components/ui';
import { useChuDiDong } from './khung';
import { duongDanCaiApp } from './caiApp';
import { duongVeQr, taoMaQr } from './maQr';

/** Mục trong menu tài khoản (chữ vùng didong). */
export function MucCaiApp({ onClick }: { onClick: () => void }) {
  const t = useChuDiDong();
  return <button type="button" role="menuitem" onClick={onClick}><Smartphone size={16} /> {t('didong:cai.menu')}</button>;
}

export function HopCaiApp({ onClose }: { onClose: () => void }) {
  const t = useChuDiDong();
  const { user } = useAuth();
  const link = duongDanCaiApp(window.location.origin, user?.tenant.code);
  const qr = useMemo(() => taoMaQr(link), [link]);
  const [chep, setChep] = useState<'' | 'xong' | 'loi'>('');
  const chepLink = () => {
    // nuot-loi: trình duyệt chặn chép (http, không cấp quyền) ⇒ báo để người dùng tự bôi đen ô đường dẫn
    if (!navigator.clipboard) { setChep('loi'); return; }
    void navigator.clipboard.writeText(link).then(() => setChep('xong'), () => setChep('loi'));
  };
  const vien = 4;
  const canh = qr ? qr.length + vien * 2 : 0;
  return (
    <Modal title={t('didong:cai.hop_tieu_de')} onClose={onClose} small
      footer={<button type="button" className="btn" onClick={onClose}>{t('didong:cai.dong')}</button>}>
      <div style={{ display: 'grid', gap: 12, gridColumn: '1 / -1' }}>
        <p className="muted" style={{ margin: 0 }}>{t('didong:cai.hop_mo_ta')}</p>
        {qr ? (
          <svg viewBox={`0 0 ${canh} ${canh}`} width={220} height={220} shapeRendering="crispEdges" role="img" aria-label={t('didong:cai.qr_tip')}
            style={{ justifySelf: 'center', background: '#fff', border: '1px solid var(--line)', borderRadius: 8 }}>
            <title>{t('didong:cai.qr_tip')}</title>
            <path d={duongVeQr(qr, vien)} fill="#000" />
          </svg>
        ) : <div className="alert alert-warn">{t('didong:cai.qr_dai')}</div>}
        <label className="field" style={{ margin: 0 }}>
          <span>{t('didong:cai.duong_dan')}</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} style={{ flex: 1 }} title={t('didong:cai.duong_dan_tip', { dv: user?.tenant.code ?? '' })} />
            <button type="button" className="btn btn-primary" onClick={chepLink}>{chep === 'xong' ? t('didong:cai.da_chep') : t('didong:cai.chep')}</button>
          </div>
        </label>
        {chep === 'loi' && <div className="alert alert-warn">{t('didong:cai.chep_loi')}</div>}
        {window.location.protocol !== 'https:' && <div className="alert alert-warn">{t('didong:cai.can_https')}</div>}
      </div>
    </Modal>
  );
}
