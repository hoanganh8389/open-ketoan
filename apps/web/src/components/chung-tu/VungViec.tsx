// [2026-12-27 10:34 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 2: vùng việc của chứng từ (bước tiếp theo, ai làm được, liên quan, trao đổi) gắn vào chỗ `vungViec` của khung
/**
 * VÙNG VIỆC CỦA CHỨNG TỪ (BL-27, FR74 / FR76) — gắn vào `vungViec` của `KhungChungTu` / `KhungChungTuVo`.
 *   Bước tiếp theo: việc đang chờ, ai làm được (tên), tôi có làm được không — máy chủ tính theo quyền + chi nhánh + luật riêng của
 *   phân hệ (vd thẩm quyền duyệt xuất của kho); màn chỉ hiện, không tự suy.
 *   Liên quan: chứng từ nối với phiếu này. Trao đổi: lời nhắn trên phiếu (@tên để nhắc) — gửi không đổi trạng thái, sổ, tồn kho.
 * Dữ liệu: GET /api/v1/chung-tu/vung-viec?docRef= · gửi: POST /api/v1/chung-tu/trao-doi (máy chủ gác "ai xem được phiếu").
 * Phiếu chưa ghi (chưa có docRef) thì không vẽ gì.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { dateTime } from '@/lib/format';
import { api, errorText } from '@/lib/api';
import { workBranch } from '@/lib/workBranch';

export interface BuocTiep { viec: string; ten: string; quyen: string; chiNhanh: string | null; nguoiLamDuoc: { userId: string; ten: string }[]; toiLamDuoc: boolean }
export interface VungViecDuLieu {
  docRef: string; docNo: string | null; docType: string; status: string; branchCode: string | null;
  buocTiep: BuocTiep | null;
  lienQuan: { from: string; to: string; role: string }[];
  traoDoi: { luc: string; nguoi: string | null; ten: string | null; noiDung: string }[];
}

export const vungViecKey = (docRef: string) => ['chung-tu', 'vung-viec', docRef] as const;

export function VungViec({ docRef }: { docRef: string | null | undefined }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [loi, setLoi] = useState('');
  const q = useQuery({
    queryKey: vungViecKey(docRef ?? ''),
    queryFn: ({ signal }) => api.get<VungViecDuLieu>('/api/v1/chung-tu/vung-viec', { docRef: docRef! }, signal),
    enabled: Boolean(docRef),
  });
  const gui = useMutation({
    mutationFn: (body: string) => api.post<{ ok: boolean; nhac: number }>('/api/v1/chung-tu/trao-doi', { docRef, body, ...(workBranch.get() ? { branchCode: workBranch.get() } : {}) }),
    onSuccess: () => { setLoi(''); void qc.invalidateQueries({ queryKey: vungViecKey(docRef ?? '') }); },
  });
  if (!docRef) return null;
  const d = q.data;
  if (!d) return <div className="kcc-vv muted">{q.error ? t('chungtu:vv_loi', { loi: errorText(q.error) }) : t('chungtu:vv_dang_tai')}</div>;
  const b = d.buocTiep;
  const khac = (l: { from: string; to: string }) => (l.from === d.docRef ? l.to : l.from);
  return (
    // [2026-12-30 08:27 AM Nguyễn Văn Thủy] VFER-D1 — vùng việc thu gọn một dòng (mặc định đóng, chỉ tự mở khi có lời nhắn): đầu phiếu không phơi danh sách người làm được,
    //   không nhiễu thông tin; nút trên phiếu đã mờ + lý do khi thiếu quyền (đóng góp)
    <details className="kcc-vv" open={d.traoDoi.length > 0}>
      <summary>{t('chungtu:vv_buoc_tiep')} · {t('chungtu:vv_trao_doi')} ({d.traoDoi.length})</summary>
      <div className="kcc-vv-buoc" data-buoc={b?.viec ?? ''}>
        {b ? <>
          <b>{t('chungtu:vv_buoc_tiep')}:</b> <span className="kcc-vv-viec">{b.ten}</span>
          {b.chiNhanh && <span className="muted"> · {b.chiNhanh}</span>}
          <span className="kcc-vv-ai"> · {b.nguoiLamDuoc.length ? t('chungtu:vv_ai_lam', { ds: b.nguoiLamDuoc.map((n) => n.ten).join(', ') }) : t('chungtu:vv_khong_ai')}</span>
          <span className={`badge ${b.toiLamDuoc ? 'badge-ok' : 'badge-gray'} kcc-vv-toi`}>{b.toiLamDuoc ? t('chungtu:vv_toi_duoc') : t('chungtu:vv_toi_khong')}</span>
        </> : <span className="muted">{t('chungtu:vv_xong')}</span>}
      </div>
      {d.lienQuan.length > 0 && <div className="kcc-vv-lien-quan"><b>{t('chungtu:vv_lien_quan')}:</b> {d.lienQuan.map((l) => <span key={`${l.from}|${l.to}|${l.role}`} className="mono kcc-vv-ref" title={l.role}>{khac(l)}</span>)}</div>}
      <div className="kcc-vv-trao-doi">
        <b>{t('chungtu:vv_trao_doi')}</b>
        {d.traoDoi.length === 0 ? <div className="muted">{t('chungtu:vv_trao_doi_trong')}</div>
          : <ul>{d.traoDoi.map((x, i) => <li key={`${x.luc}-${i}`}><b>{x.ten ?? x.nguoi ?? ''}</b> <small className="muted">{dateTime(x.luc)}</small><div>{x.noiDung}</div></li>)}</ul>}
        <form className="kcc-vv-gui" onSubmit={(e) => {
          e.preventDefault();
          const o = (e.currentTarget.elements.namedItem('noiDung') as HTMLTextAreaElement | null);
          const body = o?.value.trim() ?? '';
          if (!body) { setLoi(t('chungtu:vv_trong')); return; }
          gui.mutate(body, { onSuccess: () => { if (o) o.value = ''; }, onError: (er) => setLoi(errorText(er)) });
        }}>
          <textarea name="noiDung" className="input" rows={2} maxLength={2000} placeholder={t('chungtu:vv_goi_y')} data-view-ok />
          <button type="submit" className="btn btn-sm" data-view-ok disabled={gui.isPending} title={gui.isPending ? t('chungtu:vv_dang_gui') : t('chungtu:vv_gui_tip')}>{t('chungtu:vv_gui')}</button>
          {loi && <span className="mh-bad">{loi}</span>}
        </form>
      </div>
    </details>
  );
}
