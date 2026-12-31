// [2026-12-31 06:54 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET
/**
 * Bản cập nhật vai trò nền chờ áp dụng: máy chủ không tự đổi quyền của đơn vị đang dùng. Người quản trị xem từng vai trò thêm / bớt
 * quyền gì rồi mới bấm Áp dụng (lý do bắt buộc). Gửi kèm dấu của bản đang xem; dữ liệu đổi sau lúc xem thì máy chủ từ chối.
 */
import { useState } from 'react';
import { ErrorBox, errorText, useApi, useQuery, useT } from '@ketoan/ui-kit';
import { WriteDialog } from '../screens/WriteDialog';

interface Quyen { key: string; label: string; high: boolean }
interface VaiDoi { code: string; label: string; tenCu: string | null; moi: boolean; nguoiGiu: number; them: Quyen[]; go: Quyen[] }
interface XemTruoc { dau: string; vaiTro: VaiDoi[] }

function DanhSachQuyen({ tieuDe, ds }: { tieuDe: string; ds: Quyen[] }) {
  const { t } = useT();
  if (!ds.length) return null;
  return (
    <details>
      <summary>{tieuDe}{ds.some((q) => q.high) ? <> <span className="badge badge-bad">{ds.filter((q) => q.high).length} {t('phan-quyen:nen.rui_ro')}</span></> : null}</summary>
      <ul style={{ margin: '4px 0 8px' }}>
        {ds.map((q) => <li key={q.key}>{q.label} <code className="muted">{q.key}</code>{q.high ? <> <span className="badge badge-bad">{t('phan-quyen:nen.rui_ro')}</span></> : null}</li>)}
      </ul>
    </details>
  );
}

export function CapNhatVaiTroNen({ onDone }: { onDone: () => Promise<unknown> }) {
  const api = useApi();
  const { t } = useT();
  const [mo, setMo] = useState(false);
  const xem = useQuery({ queryKey: ['phan-quyen', 'vai-tro-nen', 'xem-truoc'], queryFn: () => api.get<XemTruoc>('/api/v1/roles/vai-tro-nen/xem-truoc'), retry: false });
  if (xem.error) return <ErrorBox error={errorText(xem.error)} />;
  const ds = xem.data?.vaiTro ?? [];
  if (!xem.data || (!ds.length && !mo)) return null;
  const { dau } = xem.data;
  return (
    <>
      <div className="card card-body row" role="status" style={{ gap: 8, alignItems: 'center' }}>
        <span style={{ flex: 1 }}>{t('phan-quyen:nen.co_ban_moi', { so: ds.length })}</span>
        <button type="button" className="btn btn-sm" onClick={() => setMo(true)}>{t('phan-quyen:nen.xem')}</button>
      </div>
      {mo ? (
        <WriteDialog title={t('phan-quyen:nen.tieu_de')} confirmLabel={t('phan-quyen:nen.ap_dung')} valid={ds.length > 0} onClose={() => setMo(false)}
          onSubmit={async (v) => {
            try { await api.post('/api/v1/roles/vai-tro-nen/dong-bo', { dau, ...v }); } finally { await onDone(); }
          }}>
          <p className="muted" style={{ marginTop: 0, gridColumn: '1 / -1' }}>{t('phan-quyen:nen.ghi_chu')}</p>
          <div style={{ maxHeight: '50vh', overflow: 'auto', gridColumn: '1 / -1' }}>
            {ds.map((v) => (
              <div key={v.code} style={{ marginBottom: 12 }}>
                <strong>{v.label}</strong> <span className="muted">· {v.moi ? t('phan-quyen:nen.vai_moi') : t('phan-quyen:nen.nguoi_giu', { so: v.nguoiGiu })}</span>
                {v.tenCu !== null ? <div className="muted">{t('phan-quyen:nen.doi_ten', { cu: v.tenCu })}</div> : null}
                <DanhSachQuyen tieuDe={t('phan-quyen:nen.them', { so: v.them.length })} ds={v.them} />
                <DanhSachQuyen tieuDe={t('phan-quyen:nen.bot', { so: v.go.length })} ds={v.go} />
              </div>
            ))}
          </div>
        </WriteDialog>
      ) : null}
    </>
  );
}
