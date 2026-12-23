/**
 * BH18 thẻ Kiểm soát — xử lý cảnh báo khuyến mại (phiếu NT-BH-092 E2–E4, E7): cột Trạng thái / Người, giờ xử lý / Ghi chú gắn vào mọi bảng cảnh báo,
 * lọc trạng thái (mặc định "Chưa xử lý" = Mới + Đã xem), ô chọn nhiều dòng + thanh Đã xử lý / Bỏ qua (bắt ghi chú), khung chi tiết + lịch sử.
 * Mở chi tiết: người có quyền xử lý (pos:promo-alert-handle) → cảnh báo Mới chuyển Đã xem; người chỉ xem (pos:promo-control) thì chỉ đọc.
 */
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: cột trạng thái, lọc, xử lý nhiều dòng, chi tiết + lịch sử cảnh báo khuyến mại (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useEffect, useRef, useState } from 'react';
import { useT, DataGrid, ErrorBox, Loading, errorText, useApi, useMutation, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4 (P8): giờ xử lý / lịch sử cảnh báo dd/mm/yyyy HH:mm giờ Việt Nam (đóng góp)
import { M, time } from '../../lib';

export type AlertStatus = 'new' | 'seen' | 'done' | 'ignored';
export type AlertInfo = {
  id: number; kind: string; status: AlertStatus; note: string | null; handledBy: string | null; handledAt: string | null; closedReason: 'user' | 'auto' | null;
  createdAt: string; canHandle: boolean;
};
export type WithAlert = { alert?: AlertInfo | null };
export type StatusFilter = 'open' | 'done' | 'ignored' | 'all';

export const STATUS_LABEL: Record<AlertStatus, string> = { new: 'Mới', seen: 'Đã xem', done: 'Đã xử lý', ignored: 'Bỏ qua' };
const STATUS_BADGE: Record<AlertStatus, string> = { new: 'badge-red', seen: 'badge-yellow', done: 'badge-green', ignored: 'badge-gray' };
export const FILTER_LABEL: Record<StatusFilter, string> = { open: 'Chưa xử lý (Mới + Đã xem)', done: 'Đã xử lý', ignored: 'Bỏ qua', all: 'Tất cả' };

/** Dòng chưa có cảnh báo lưu (hiếm — vừa phát sinh) tính như Mới. */
export const statusOf = (r: WithAlert): AlertStatus => r.alert?.status ?? 'new';
export function matchFilter(r: WithAlert, f: StatusFilter): boolean {
  const s = statusOf(r);
  return f === 'all' || (f === 'open' ? s === 'new' || s === 'seen' : s === f);
}

/** Ba cột trạng thái + ô chọn (chỉ dòng chưa xử lý, người xử lý được). */
export function alertCols<T extends WithAlert>(picked: ReadonlySet<number>, toggle: (id: number) => void): GridColumn<T>[] {
  return [
    {
      key: 'pick', header: '✓', width: 34, noFilter: true, noSort: true, title: 'Chọn để bấm Đã xử lý / Bỏ qua cho nhiều dòng',
      value: (r) => (r.alert && picked.has(r.alert.id) ? 1 : 0),
      render: (r) => (r.alert?.canHandle && (r.alert.status === 'new' || r.alert.status === 'seen')
        ? <input type="checkbox" checked={picked.has(r.alert.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(r.alert!.id)} aria-label="Chọn cảnh báo" />
        : null),
    },
    {
      key: 'alertStatus', header: 'Trạng thái', width: 90, value: (r) => STATUS_LABEL[statusOf(r)],
      render: (r) => <span className={`badge ${STATUS_BADGE[statusOf(r)]}`}>{STATUS_LABEL[statusOf(r)]}</span>,
      title: 'Mới → Đã xem (người xử lý mở chi tiết) → Đã xử lý / Bỏ qua (bắt ghi chú). Cảnh báo theo chương trình tự Đã xử lý khi hết điều kiện',
    },
    {
      key: 'alertBy', header: 'Người / giờ xử lý', width: 170, value: (r) => (r.alert?.handledBy ? `${r.alert.handledBy} ${time(r.alert.handledAt)}` : ''),
      title: 'Người đổi trạng thái gần nhất và lúc đổi (không giao người — ai có quyền xử lý đều làm được)',
    },
    { key: 'alertNote', header: 'Ghi chú xử lý', width: 200, value: (r) => r.alert?.note ?? '', title: 'Ghi chú lúc Đã xử lý / Bỏ qua; "Hết điều kiện" khi tự đóng' },
  ];
}

/** Hộp lọc trạng thái. */
export function LocTrangThai({ value, onChange }: { value: StatusFilter; onChange: (v: StatusFilter) => void }) {
  return (
    <label className="row" style={{ gap: 6, alignItems: 'center' }} title="Lọc các bảng cảnh báo theo trạng thái xử lý">
      Trạng thái
      <select className="select input" value={value} onChange={(e) => onChange(e.target.value as StatusFilter)}>
        {(Object.keys(FILTER_LABEL) as StatusFilter[]).map((k) => <option key={k} value={k}>{FILTER_LABEL[k]}</option>)}
      </select>
    </label>
  );
}

function useUpdate(onDone?: () => void) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { ids: number[]; status: 'seen' | 'done' | 'ignored'; note?: string }) => api.post(`${M}/reports/promo-control/alerts`, b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pos-admin', 'promo-control'] });
      void qc.invalidateQueries({ queryKey: ['pos-admin', 'promo-alert'] });
      onDone?.();
    },
  });
}

/** Ô ghi chú + hai nút Đã xử lý / Bỏ qua — ghi chú bắt buộc (máy chủ cũng kiểm). */
function NutXuLy({ ids, onDone }: { ids: number[]; onDone?: () => void }) {
  const [note, setNote] = useState('');
  const upd = useUpdate(() => { setNote(''); onDone?.(); });
  const empty = !note.trim();
  return (
    <span className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <input className="input" style={{ width: 260 }} maxLength={500} placeholder='Ghi chú (bắt buộc), vd "shop nhầm, đã nhắc"' value={note} onChange={(e) => setNote(e.target.value)} />
      <button type="button" className="btn btn-sm btn-primary" disabled={empty || !ids.length || upd.isPending} title={empty ? 'Gõ ghi chú trước' : ''}
        onClick={() => upd.mutate({ ids, status: 'done', note })}>Đã xử lý</button>
      <button type="button" className="btn btn-sm" disabled={empty || !ids.length || upd.isPending} title={empty ? 'Gõ ghi chú trước' : ''}
        onClick={() => upd.mutate({ ids, status: 'ignored', note })}>Bỏ qua</button>
      {upd.error && <span className="text-danger">{errorText(upd.error)}</span>}
    </span>
  );
}

/** Thanh xử lý nhiều dòng đã chọn. */
export function XuLyNhieu({ ids, onDone, onPickAll }: { ids: number[]; onDone: () => void; onPickAll: () => void }) {
  return (
    <div className="row" style={{ gap: 8, alignItems: 'center', margin: '4px 0', flexWrap: 'wrap' }}>
      <button type="button" className="btn btn-sm" onClick={onPickAll} title="Chọn mọi dòng chưa xử lý đang hiện mà bạn xử lý được">Chọn hết dòng chưa xử lý</button>
      <span className="muted">Đã chọn {ids.length} cảnh báo</span>
      {ids.length > 0 && <NutXuLy ids={ids} onDone={onDone} />}
    </div>
  );
}

type Log = {
  alert: AlertInfo & { scope: string; branch: string; policyKey: string; source: string | null; refCode: string | null; date: string | null; clearedAt: string | null; detail: Record<string, unknown> };
  history: { from: AlertStatus | null; to: AlertStatus; note: string | null; actor: string; at: string }[];
};

/** Khung chi tiết một cảnh báo: trạng thái, nội dung, nút xử lý (người có quyền), lịch sử. Mở → Đã xem (người có quyền, cảnh báo Mới). */
export function CanhBaoChiTiet({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useT();
  const api = useApi();
  const q = useQuery({ queryKey: ['pos-admin', 'promo-alert', id], queryFn: () => api.get<Log>(`${M}/reports/promo-control/alerts/log`, { id }) });
  const seen = useUpdate();
  const marked = useRef<number | null>(null);
  const a = q.data?.alert;
  useEffect(() => {
    if (a && a.canHandle && a.status === 'new' && marked.current !== a.id) {
      marked.current = a.id;
      seen.mutate({ ids: [a.id], status: 'seen' });
    }
  }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const d = q.data!;
  const msg = typeof d.alert.detail.message === 'string' ? d.alert.detail.message : '';
  return (
    <div className="card" style={{ marginTop: 8, padding: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b>
          Cảnh báo #{d.alert.id} · <span className={`badge ${STATUS_BADGE[d.alert.status]}`}>{STATUS_LABEL[d.alert.status]}</span>
          {d.alert.refCode ? ` · ${d.alert.source === 'phieu-ban' ? 'phiếu' : 'đơn'} ${d.alert.refCode}` : ''}{d.alert.policyKey ? ` · ${d.alert.policyKey}` : ''}
          {d.alert.branch ? ` · ${d.alert.branch}` : ''}
        </b>
        <button type="button" className="btn btn-sm" onClick={onClose}>{t('ui.close')}</button>
      </div>
      {msg && <div className="muted">{msg}</div>}
      {d.alert.note && <div>Ghi chú: {d.alert.note}{d.alert.handledBy ? ` — ${d.alert.handledBy} ${time(d.alert.handledAt)}` : ''}</div>}
      {d.alert.canHandle && (d.alert.status === 'new' || d.alert.status === 'seen') && <div style={{ margin: '6px 0' }}><NutXuLy ids={[d.alert.id]} /></div>}
      {!d.alert.canHandle && (d.alert.status === 'new' || d.alert.status === 'seen') && (
        <div className="muted" title="Cần quyền pos:promo-alert-handle (gán ở màn phân quyền); người bị giới hạn cửa hàng chỉ xử lý cảnh báo của cửa hàng mình">Chỉ xem — không có quyền xử lý cảnh báo này</div>
      )}
      <div style={{ marginTop: 6 }}>
      {/* // [2026-12-14 06:10 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <DataGrid rows={d.history} rowKey={(_h, i) => String(i)} footerLabel={false} maxHeight="none" columns={[
        { key: 'at', header: 'Lúc', title: 'Lúc đổi trạng thái', value: (h) => h.at, render: (h) => time(h.at) },
        { key: 'actor', header: 'Người' },
        { key: 'to', header: 'Đổi', title: 'Trạng thái cũ → mới', value: (h) => `${h.from ? `${STATUS_LABEL[h.from]} → ` : ''}${STATUS_LABEL[h.to]}` },
        { key: 'note', header: 'Ghi chú', value: (h) => h.note ?? '' },
      ] satisfies GridColumn<(typeof d.history)[number]>[]} />
      </div>
    </div>
  );
}
