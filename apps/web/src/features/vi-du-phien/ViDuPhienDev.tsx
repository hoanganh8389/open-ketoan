// [2026-12-23 10:52 PM Võ Hoàng] H2 — khung ví dụ phiên làm việc trên app (bản dev, bật bằng cờ): ghế, phạm vi, khối bàn làm việc đọc thật, dữ liệu mẫu, nội dung cho vungViec (đóng góp)
/**
 * VÍ DỤ DÙNG THẬT trên app cho lane 3 (BL-25 bàn làm việc, BL-27 chứng từ) và lane 4 (hàng đợi):
 *   - đầu khung: ghế đang ngồi, chi nhánh, phạm vi, nguồn ghế — đọc từ `usePhienLamViec()`;
 *   - "Khối của bàn làm việc": đọc `/api/v1/workspace` theo ghế rồi vẽ từng khối bằng `KhoiViDuPhien` (đổi ghế ở dải ghế ⇒ khối huỷ và tải lại);
 *   - "Dữ liệu mẫu": sáu trạng thái khi máy chủ chưa gắn bàn làm việc;
 *   - "vungViec": nội dung sẽ gắn vào khung chứng từ (chờ S047-49 lát 3 lên dev).
 * Mở: bản dev + `localStorage['ketoan.vi-du-phien'] = '1'` rồi tải lại trang (xem `bat.ts`). Không menu, không route.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePhienLamViec, type PhienDung } from '@/lib/dung-phien-lam-viec';
import { tenGhe } from '@/lib/ghe';
import { KHOA_VI_DU_PHIEN } from './bat';
import { KHOI_MAU } from './fixture';
import { KhoiViDuPhien, KhoiViDuView } from './KhoiViDuPhien';
import { useChuViDu } from './messages';
import { ViecChungTu } from './ViecChungTu';

interface MoBan { current: string | null; issue: string | null; desk: { state: string; reason: string | null; blocks: { key: string; kind: string; titleKey: string; state: string }[] } | null }

/** Dòng phạm vi theo bốn câu của hợp đồng (không gộp `empty` với `unknown`). */
export function chuPhamVi(p: Pick<PhienDung, 'phamVi'>, t: (k: string, a?: Record<string, string | number>) => string): string {
  const v = p.phamVi;
  if (v.kind === 'some') return t('viduphien:pham_vi.some', { n: v.chiNhanh.length, ds: v.chiNhanh.join(', ') });
  return t(`viduphien:pham_vi.${v.kind}`, { ly_do: v.lyDo ?? '—' });
}

export default function ViDuPhienDev() {
  const t = useChuViDu();
  const p = usePhienLamViec();
  const [mo, setMo] = useState(true);
  const [mau, setMau] = useState(false);
  const ban = useQuery({
    queryKey: p.queryKey('workspace-open'),
    queryFn: ({ signal }) => p.doc<MoBan>('/api/v1/workspace', { signal, kemGhe: true }),
    enabled: mo && !mau && p.trangThai === 'san-sang',
    retry: false,
  });
  if (!mo) return null;
  const khoi = (ban.data?.desk?.blocks ?? []).slice(0, 4);
  return (
    <aside role="complementary" aria-label={t('viduphien:tieu_de')} data-vi-du-phien
      style={{ position: 'fixed', right: 12, bottom: 12, width: 360, maxHeight: '70vh', overflow: 'auto', zIndex: 900, background: 'var(--bg, #fff)', border: '1px solid #ccc', borderRadius: 6, padding: 10, boxShadow: '0 4px 16px rgba(0,0,0,.15)' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <strong>{t('viduphien:tieu_de')}</strong>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => { try { localStorage.removeItem(KHOA_VI_DU_PHIEN); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ đóng lần này */ } setMo(false); }}>{t('viduphien:dong')}</button>
      </div>
      <dl style={{ margin: '6px 0' }}>
        <dt>{t('viduphien:ghe')}</dt><dd data-ghe>{p.ghe ? `${tenGhe(p.ghe)} (${p.gheId})` : t('viduphien:ghe_khong')} — {t(`viduphien:phien.${p.trangThai}`)}</dd>
        <dt>{t('viduphien:chi_nhanh')}</dt><dd>{p.chiNhanh || '—'}</dd>
        <dt>{t('viduphien:pham_vi')}</dt><dd data-pham-vi={p.phamVi.kind}>{chuPhamVi(p, t)}</dd>
        <dt>{t('viduphien:nguon')}</dt><dd>{t(`viduphien:nguon.${p.nguon}`)}</dd>
      </dl>
      <label className="row" style={{ gap: 6 }} title={t('viduphien:mau_tip')}>
        <input type="checkbox" checked={mau} onChange={(e) => setMau(e.target.checked)} /> {t('viduphien:mau')}
      </label>
      {mau
        ? KHOI_MAU.map((k) => <KhoiViDuView key={k.key} tieuDe={k.key} tt={k.tt} ketQua={k.ketQua} />)
        : <>
            <h4 style={{ margin: '8px 0 4px' }}>{t('viduphien:ban')}</h4>
            {ban.isSuccess && !khoi.length && <div className="muted">{t('viduphien:ban_rong')}</div>}
            {khoi.map((b) => <KhoiViDuPhien key={b.key} blockKey={b.key} tieuDe={b.titleKey} />)}
          </>}
      <h4 style={{ margin: '8px 0 4px' }}>{t('viduphien:vung_viec')}</h4>
      <div className="muted" style={{ fontSize: 12 }}>{t('viduphien:vung_viec_cho')}</div>
      <div className="kcc-vung-viec" role="region" aria-label={t('viduphien:vung_viec')}>
        {mau || !khoi[0] ? <ViecChungTu mau={KHOI_MAU[0]} /> : <ViecChungTu blockKey={khoi[0].key} />}
      </div>
    </aside>
  );
}
