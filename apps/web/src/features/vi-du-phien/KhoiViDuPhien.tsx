// [2026-12-23 10:45 PM Võ Hoàng] H2 — khối bàn làm việc mẫu dùng usePhienLamViec: tải số theo ghế, đổi ghế thì huỷ và tải lại, sáu trạng thái vẽ khác nhau (WS-HK-12); ví dụ bàn giao cho BL-25 / BL-27 (đóng góp)
/**
 * KHỐI MẪU — cách một khối bàn làm việc đọc số theo ghế mà không tự chọn ghế:
 *
 *   const p = usePhienLamViec();
 *   const q = useQuery({
 *     queryKey: p.queryKey('workspace-block', blockKey),                    // khoá có ngữ cảnh ⇒ đổi ghế là khoá mới, không lộ số ghế cũ
 *     queryFn: ({ signal }) => p.doc(`/api/v1/workspace/blocks/${blockKey}`, { signal, kemGhe: true }),   // tín hiệu theo ngữ cảnh ⇒ đổi ghế cắt yêu cầu cũ
 *     enabled: p.trangThai === 'san-sang', retry: false,
 *   });
 *   trangThaiKhoi({ phien: p.trangThai, phamVi: p.phamVi, dangTai: q.isLoading, loi: q.error, ketQua: q.data })   // một trong sáu trạng thái
 *
 * Không dùng `placeholderData` / `keepPreviousData`: giữ dữ liệu cũ khi đổi khoá chính là lộ số của ghế cũ.
 */
import { useQuery } from '@tanstack/react-query';
import { usePhienLamViec } from '@/lib/dung-phien-lam-viec';
import { useChuViDu } from './messages';
import { trangThaiKhoi, type KetQuaKhoi, type TrangThaiKhoi } from './trang-thai-khoi';

/** Phần vẽ (thuần, test bằng renderToStaticMarkup): mỗi trạng thái một `data-trang-thai`, chỉ `ok` mới có số. */
export function KhoiViDuView({ tieuDe, tt, ketQua }: { tieuDe: string; tt: TrangThaiKhoi; ketQua?: KetQuaKhoi }) {
  const t = useChuViDu();
  const lyDo = { ly_do: tt.lyDo ?? '—' };
  return (
    <section className="card" data-khoi-vi-du data-trang-thai={tt.loai} style={{ padding: 8, marginBottom: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <strong>{tieuDe}</strong>
        <span className="muted" data-nhan-trang-thai>{t(`viduphien:khoi.${tt.loai}`, lyDo)}</span>
      </div>
      {tt.loai === 'ok' && ketQua && <NoiDungOk ketQua={ketQua} />}
    </section>
  );
}

function NoiDungOk({ ketQua }: { ketQua: KetQuaKhoi }) {
  const t = useChuViDu();
  const so = ketQua.figures ?? [];
  const dong = ketQua.rows ?? [];
  return (
    <div data-so>
      {ketQua.sourceState && ketQua.sourceState !== 'complete' && <div className="muted" data-nguon-thieu>⚠ {t('viduphien:khoi.nguon_thieu')}</div>}
      {!so.length && !dong.length && <div className="muted">{t('viduphien:khoi.rong')}</div>}
      {so.map((f) => <div key={f.key} data-chi-so={f.key}><span>{f.labelKey}</span>: <b>{f.value ?? '—'}</b></div>)}
      {dong.map((r, i) => (
        <div key={i} data-dong>
          <span>{r.label}</span> <b>{r.count ?? ''}</b>
          {r.openAt && <a href={r.openAt} style={{ marginLeft: 6 }}>{t('viduphien:khoi.mo')}</a>}
        </div>
      ))}
    </div>
  );
}

/** Khối đọc thật: một khối của bàn làm việc theo ghế đang ngồi. */
export function KhoiViDuPhien({ blockKey, tieuDe }: { blockKey: string; tieuDe?: string }) {
  const p = usePhienLamViec();
  const q = useQuery({
    queryKey: p.queryKey('workspace-block', blockKey),
    queryFn: ({ signal }) => p.doc<KetQuaKhoi>(`/api/v1/workspace/blocks/${encodeURIComponent(blockKey)}`, { signal, kemGhe: true }),
    enabled: p.trangThai === 'san-sang' && (p.phamVi.kind === 'all' || p.phamVi.kind === 'some'),
    retry: false,
    staleTime: 60_000,
  });
  const tt = trangThaiKhoi({ phien: p.trangThai, phamVi: p.phamVi, dangTai: q.isLoading, loi: q.error, ketQua: q.data });
  return <KhoiViDuView tieuDe={tieuDe ?? blockKey} tt={tt} ketQua={q.data} />;
}
