// [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — D024-3: báo cáo mặt hàng tự thêm từ chứng từ + kích hoạt hàng loạt mặt hàng nháp (dùng ở DM10 và HT09)
/**
 * Mặt hàng mới từ chứng từ (D024-3):
 *   useAutoCreate()        chế độ tự thêm (on / off) + báo cáo N ngày gần nhất
 *   AutoCreatedBanner      dải ở danh sách mặt hàng: chỉ khi tắt tự thêm mà còn mặt hàng nháp (nút Kích hoạt hàng loạt);
 *                          báo cáo tự thêm N ngày xem ở HT09
 *   BulkActivateModal      chọn nhiều mặt hàng nháp, điền một lần ĐVT còn trống, kích hoạt
 * [2026-12-04 11:40 AM Nguyễn Văn Thủy] DM10 — bỏ hẳn nhóm hạch toán: tài khoản dòng hàng theo ACC41 + loại kho, không theo mặt hàng (đóng góp)
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { BangDong } from '@/components/khung';
import { api, errorText } from '@/lib/api';
import { useT } from '@bizcity/web-shell/i18n';

export interface AutoCreatedReport {
  days: number; count: number; noUnit: number; drafts: number;
  items: { sku: string; name: string; unit: string; isDraft: boolean; draftCodes: string[]; createdAt: string }[];
}
export interface AutoCreateSetting { mode: 'on' | 'off'; last: { by: string; at: string; reason: string | null } | null }

export function useAutoCreate(days = 7) {
  const setting = useQuery({ queryKey: ['item-auto-create'], queryFn: () => api.get<AutoCreateSetting>('/api/v1/settings/item-auto-create'), staleTime: 60_000 });
  const report = useQuery({ queryKey: ['products-auto-created', days], queryFn: () => api.get<AutoCreatedReport>(`/api/v1/products/auto-created?days=${days}`), staleTime: 60_000 });
  return { setting, report };
}

/** Một câu tóm tắt báo cáo (dùng chung DM10 / HT09). */
export function autoCreatedSummary(r: AutoCreatedReport): string {
  const parts = [r.noUnit ? `${r.noUnit} thiếu đơn vị tính` : '', r.drafts ? `${r.drafts} còn nháp` : ''].filter(Boolean);
  return `${r.days} ngày qua, chứng từ từ hệ thống bán hàng đã tự thêm ${r.count} mặt hàng${parts.length ? ` — ${parts.join(', ')}` : ''}.`;
}

export function AutoCreatedBanner({ onActivate }: { onActivate?: () => void }) {
  const { setting, report } = useAutoCreate();
  const r = report.data;
  if (!setting.data || !r) return null;
  // [2026-12-30 08:22 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc "N ngày qua tự thêm N mặt hàng" ở danh sách mặt hàng: chỉ nhắc, không thao tác được,
  //   số đã có ở HT09 Quy định dữ liệu danh mục; danh sách chỉ giữ dải có việc làm ngay (mặt hàng nháp → Kích hoạt hàng loạt) (đóng góp)
  if (setting.data.mode === 'off' && r.drafts > 0) {
    return (
      <div className="alert alert-warn" style={{ margin: '6px 0' }}>
        {r.drafts} mặt hàng mới từ chứng từ đang nháp; chứng từ của chúng chờ ở Trạm kiểm tra.{' '}
        {onActivate && <button type="button" className="btn btn-xs" onClick={onActivate}>Kích hoạt hàng loạt</button>}
      </div>
    );
  }
  return null;
}

interface DraftRow { sku: string; name: string; unit: string; draftCodes?: string[] }
interface ActivateResult { activated: string[]; stillDraft: { sku: string; codes: string[] }[]; inboxRechecked: { checked: number; cleared: number } }

export function BulkActivateModal({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const drafts = useQuery({ queryKey: ['products', 'drafts-all'], queryFn: () => api.get<DraftRow[]>('/api/v1/products?status=draft&pageSize=200') });
  const rows = drafts.data ?? [];
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const sel = useMemo(() => picked ?? new Set(rows.map((r) => r.sku)), [picked, rows]);
  const [unit, setUnit] = useState('');
  const [result, setResult] = useState<ActivateResult | null>(null);
  const run = useMutation({
    mutationFn: () => api.post<ActivateResult>('/api/v1/products/activate', {
      skus: [...sel], ...(unit.trim() ? { unit: unit.trim() } : {}),
    }),
    onSuccess: (r) => {
      setResult(r); setPicked(null);
      void qc.invalidateQueries({ queryKey: ['products'] }); void qc.invalidateQueries({ queryKey: ['products-auto-created'] });
    },
  });
  const toggle = (sku: string) => setPicked(() => { const n = new Set(sel); if (n.has(sku)) n.delete(sku); else n.add(sku); return n; });
  const canRun = sel.size > 0 && !run.isPending;

  return (
    <Modal title="Kích hoạt hàng loạt mặt hàng nháp" onClose={onClose} wide
      footer={<><button className="btn btn-primary" disabled={!canRun} title={run.isPending ? t('bang:busy') : sel.size === 0 ? t('bang:activate.need_pick') : undefined} onClick={() => run.mutate()}>{run.isPending ? 'Đang kích hoạt…' : `Kích hoạt ${sel.size} mặt hàng`}</button><button className="btn" onClick={onClose}>Đóng</button></>}>
      {drafts.isLoading ? <Loading /> : !rows.length ? <div className="full muted">Không còn mặt hàng nháp.</div> : (
        <>
          <div className="full" style={{ fontSize: 13, marginBottom: 6 }}>
            Ô để trống sẽ được điền cho những mặt hàng <b>đang thiếu</b>, không ghi đè ô đã có. Mặt hàng nào vẫn thiếu thứ bắt buộc thì giữ nháp và được liệt kê sau khi chạy.
          </div>
          <Field label="Đơn vị tính gốc (cho mặt hàng chưa có)"><input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="vd Cái, Hộp" /></Field>
          {/* [2026-12-20 01:57 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt A: bảng thô → BangDong của bộ khung chung (đóng góp) */}
          <BangDong className="full" style={{ maxHeight: 280, overflow: 'auto' }} rows={rows} rowKey={(r) => r.sku} cot={[
            { key: 'chon', ten: <input type="checkbox" aria-label="Chọn tất cả" checked={sel.size === rows.length} onChange={() => setPicked(sel.size === rows.length ? new Set() : null)} />, rong: 28, o: (r) => <input type="checkbox" aria-label={t('bang:chon', { ten: r.sku })} checked={sel.has(r.sku)} onChange={() => toggle(r.sku)} /> },
            { key: 'ma', ten: 'Mã', o: (r) => r.sku },
            { key: 'ten', ten: 'Tên', o: (r) => r.name },
            { key: 'dvt', ten: 'ĐVT', o: (r) => r.unit || <span className="muted">—</span> },
            { key: 'thieu', ten: 'Còn thiếu', oClass: () => 'muted', o: (r) => (r.draftCodes ?? []).join(', ') },
          ]} />
        </>
      )}
      <ErrorBox error={run.error ? errorText(run.error) : drafts.error ? errorText(drafts.error) : null} />
      {result && (
        <div className={`alert ${result.stillDraft.length ? 'alert-warn' : 'alert-ok'} full`} style={{ marginTop: 8 }}>
          Đã kích hoạt {result.activated.length} mặt hàng{result.inboxRechecked.checked ? `; ${result.inboxRechecked.checked} chứng từ ở Trạm kiểm tra được kiểm lại (${result.inboxRechecked.cleared} hết lỗi chặn)` : ''}.
          {result.stillDraft.length > 0 && <> Còn nháp: {result.stillDraft.map((d) => `${d.sku} (${d.codes.join(', ')})`).join('; ')}.</>}
        </div>
      )}
    </Modal>
  );
}
