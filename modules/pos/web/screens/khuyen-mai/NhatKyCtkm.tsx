/**
 * BH18 › Báo cáo › "Nhật ký thay đổi CTKM" (phiếu NT-BH-100 D4): mỗi dòng = một lần đổi chương trình đang chạy (phát hành bản mới, dừng, sửa hạn mức /
 * ngân sách): giờ, người, chương trình, bản cũ → mới, trường đổi (cũ → mới), số chứng từ đã chạy theo bản cũ — bấm số đó ra danh sách chứng từ.
 * Đọc `GET /api/v1/m/pos/reports/promo-changes` và `GET /api/v1/policy-registry/:policyId/applications?version=` (dữ liệu có sẵn, chỉ đọc).
 */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D4): báo cáo nhật ký thay đổi chương trình khuyến mại (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useMemo, useState } from 'react';
import { useT, DataGrid, ErrorBox, Loading, Modal, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, RangeLayout, SideStats, ngay, useRange } from '../../lib';

type FieldChange = { field: string; label: string; from: string; to: string };
export type ChangeRow = {
  at: string; date: string; who: string; key: string; name: string; type: 'version' | 'stop' | 'limit';
  fromVersion: number | null; toVersion: number | null; policyId: string | null; oldApplied: number | null; changes: FieldChange[]; reason: string;
};
type AppRow = { eventId: number; docKey: string; docType: string; docDate: string | null; sourceSystem: string; status: string; version: number };

const TYPE_LABEL: Record<ChangeRow['type'], string> = { version: 'Bản mới', stop: 'Dừng', limit: 'Hạn mức / ngân sách' };
/** Câu trường đổi: "Tỉ lệ: 2 → 3; Đến ngày: 31/12/2026 → 15/01/2027". */
export const changesText = (cs: readonly FieldChange[]) => cs.map((c) => `${c.label}: ${c.from} → ${c.to}`).join('; ');
/** Giờ hiển thị dd/mm/yyyy HH:MM. */
const gio = (at: string) => `${ngay(at.slice(0, 10))} ${at.slice(11, 16)}`;

export function NhatKyCtkm({ today }: { today: string }) {
  const api = useApi();
  const r = useRange({ from: `${today.slice(0, 8)}01`, to: today });
  const { from, to, branches } = r.applied;
  const q = useQuery({
    queryKey: ['km', 'promo-changes', from, to, branches],
    queryFn: () => api.get<{ items: ChangeRow[] }>(`${M}/reports/promo-changes`, { from, to, ...(branches ? { branchCodes: branches } : {}) }),
  });
  const items = q.data?.items ?? [];
  const [xem, setXem] = useState<ChangeRow | null>(null);
  const tong = useMemo(() => ({
    all: items.length, version: items.filter((x) => x.type === 'version').length, stop: items.filter((x) => x.type === 'stop').length,
    limit: items.filter((x) => x.type === 'limit').length, oldDocs: items.reduce((t, x) => t + (x.oldApplied ?? 0), 0),
  }), [items]);
  const cols: GridColumn<ChangeRow>[] = [
    { key: 'at', header: 'Thời điểm', width: 130, value: (x) => gio(x.at) },
    { key: 'who', header: 'Người đổi', width: 140 },
    { key: 'key', header: 'Chương trình', width: 150, render: (x) => <span title={x.name}><b className="mono">{x.key}</b>{x.name ? <div className="muted">{x.name}</div> : null}</span>, value: (x) => `${x.key} ${x.name}` },
    { key: 'type', header: 'Loại', width: 120, value: (x) => TYPE_LABEL[x.type] },
    { key: 'ver', header: 'Bản', width: 80, value: (x) => (x.fromVersion ? `${x.fromVersion} → ${x.toVersion}` : '') },
    { key: 'changes', header: 'Trường đổi (cũ → mới)', width: 420, value: (x) => changesText(x.changes) || (x.type === 'limit' ? x.reason : '—') },
    {
      key: 'oldApplied', header: 'Chứng từ chạy bản cũ', type: 'number', width: 120, value: (x) => x.oldApplied ?? '',
      render: (x) => (x.oldApplied && x.policyId ? <button type="button" className="btn btn-xs" title="Xem các chứng từ đã chạy theo bản cũ" onClick={() => setXem(x)}>{x.oldApplied}</button> : x.oldApplied === null ? '' : '0'),
    },
    { key: 'reason', header: 'Lý do', width: 200 },
  ];
  return (
    <RangeLayout r={r} id="pos-nhat-ky-ctkm" ghim side={q.data ? (
      <SideStats title="Số tổng" items={[
        { key: 'all', label: 'Lần thay đổi', value: tong.all, hint: 'Số lần đổi chương trình đang chạy trong kỳ' },
        { key: 'version', label: 'Phát hành bản mới', value: tong.version, tone: 'info' },
        { key: 'stop', label: 'Dừng', value: tong.stop, tone: tong.stop ? 'warn' : undefined },
        { key: 'limit', label: 'Sửa hạn mức / ngân sách', value: tong.limit },
        { key: 'oldDocs', label: 'Chứng từ chạy bản cũ', value: tong.oldDocs, hint: 'Cộng số chứng từ đã áp bản trước của các lần đổi' },
      ]} />
    ) : undefined}>
      {q.error && <ErrorBox error={errorText(q.error)} />}
      {q.isLoading ? <Loading /> : (
        <DataGrid storageKey="pos-nhat-ky-ctkm-v1" exportName="nhat-ky-thay-doi-ctkm" rows={items} rowKey={(x) => `${x.type}|${x.key}|${x.at}|${x.toVersion ?? ''}`}
          columns={cols} emptyText="Không có thay đổi chương trình nào trong kỳ này" />
      )}
      {xem && <ChungTuBanCu row={xem} onClose={() => setXem(null)} />}
    </RangeLayout>
  );
}

function ChungTuBanCu({ row, onClose }: { row: ChangeRow; onClose: () => void }) {
  const { t } = useT();
  const api = useApi();
  const q = useQuery({
    queryKey: ['km', 'policy-applications', row.policyId, row.fromVersion],
    queryFn: () => api.get<{ items: AppRow[] }>(`/api/v1/policy-registry/${encodeURIComponent(row.policyId!)}/applications`, { version: row.fromVersion, limit: 100 }),
  });
  const cols: GridColumn<AppRow>[] = [
    { key: 'docDate', header: 'Ngày', width: 100, value: (x) => (x.docDate ? ngay(x.docDate) : '') },
    { key: 'docKey', header: 'Chứng từ', width: 300 },
    { key: 'sourceSystem', header: 'Nguồn', width: 120 },
    { key: 'status', header: 'Trạng thái', width: 110 },
  ];
  return (
    <Modal wide title={`${row.key}: chứng từ chạy theo bản ${row.fromVersion}`} onClose={onClose} footer={<button className="btn" onClick={onClose}>{t('ui.close')}</button>}>
      {q.error && <ErrorBox error={errorText(q.error)} />}
      {q.isLoading ? <Loading /> : <DataGrid storageKey="pos-nhat-ky-ctkm-ct-v1" exportName={`chung-tu-${row.key}-ban-${row.fromVersion}`} rows={q.data?.items ?? []} rowKey={(x) => String(x.eventId)} columns={cols} emptyText="Chưa có chứng từ" />}
    </Modal>
  );
}
