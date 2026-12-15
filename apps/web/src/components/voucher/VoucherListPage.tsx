/**
 * Khung màn danh sách phiếu dùng chung (phiếu thu chi, phiếu kế toán, phiếu kho, hoá đơn bán, hàng bán trả lại…),
 * xếp như danh sách chứng từ của phần mềm kế toán để bàn:
 *   bảng lọc trái : Từ ngày, Đến ngày, Chi nhánh (tích chọn, nhớ theo màn, chọn nhanh), Tìm kiếm (+ nút riêng của màn);
 *   thanh nút     : Thêm (một hay nhiều loại), Sửa, Copy, Xóa, Nạp, Xuất (+ nút riêng); Sửa / Copy / Xóa theo các phiếu tích ô Chọn;
 *   lưới          : cột Chọn + cột của màn; bấm một dòng để mở phiếu.
 * useListFilter : điều kiện lọc (bản nháp đang sửa / bản đã bấm Tìm kiếm) và widen() nới khoảng ngày cho phiếu vừa ghi.
 */
import { useRef, useState, type ReactNode } from 'react';
import { ChiTietChungTu } from './ChiTietChungTu';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { dongChungTu } from '@/lib/trangThai';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { Copy, Download, Pencil, RefreshCw, Search, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { dateTime, periodFrom, today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { BRANCH_NONE, BranchCheckList, KhoiGon, ReportSideLayout, SideField, SideKy, branchesPicked } from '@/components/ReportPanel';
import { DangKyLoc } from '@/components/locChuan';
import { Empty, ErrorBox, Loading, openNextInEdit } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { NutTao } from '@/components/NutTao';
import type { ToolButton } from './VoucherModal';
import { useCaoBangKeo } from '@/components/BangXemNhanh';

export interface ListFilter { from: string; to: string; branchCodes: string }

// [2026-12-07 Nguyễn Văn Thủy] VD bước 7 — kỳ mặc định đầu tháng (trước là hôm nay → danh sách thường trống) (đóng góp)
export function useListFilter(from = periodFrom()) {
  const init: ListFilter = { from, to: today(), branchCodes: '' };
  const [draft, setDraft] = useState(init);
  const [f, setF] = useState(init);
  /** Phiếu ghi ngày ngoài khoảng đang lọc: nới khoảng ngày để phiếu hiện trong danh sách. */
  const widen = (docDate: string) => {
    const w = (x: ListFilter) => ({ ...x, from: docDate < x.from ? docDate : x.from, to: docDate > x.to ? docDate : x.to });
    setDraft(w);
    setF(w);
  };
  return { draft, setDraft, f, setF, widen };
}

export function VoucherListPage<R extends { id: string; docKey: string }>({
  title, code, subtitle, helpKey, filter, query, columns, storageKey, addButtons, canWrite, onOpen, onCopy, canDelete, extraToolbar, extraPanel, notice, setNotice, emptyText, children, chiTiet, kpi,
}: {
  /** Danh sách trên – dưới: bấm một phiếu → nửa dưới hiện dòng hạch toán của phiếu; bấm đúp mới mở phiếu. */
  chiTiet?: boolean;
  /** Thẻ chỉ số trên danh sách (KpiCards). */
  kpi?: ReactNode;
  title: string; code: string; subtitle: string; helpKey: string;
  filter: ReturnType<typeof useListFilter>;
  query: { data?: R[]; isLoading: boolean; isFetching: boolean; error: unknown; refetch: () => unknown; queryKey: QueryKey };
  columns: Column<R>[];
  storageKey: string;
  addButtons: ToolButton[];
  canWrite: boolean;
  onOpen: (r: R) => Promise<void> | void;
  onCopy?: (r: R) => Promise<void> | void;
  /** Lý do không xóa được phiếu (null = xóa được). */
  canDelete?: (r: R) => string | null;
  extraToolbar?: (picked: R[], run: (fn: () => Promise<void>) => void) => ReactNode;
  extraPanel?: (picked: R[], run: (fn: () => Promise<void>) => void) => ReactNode;
  notice: string | null;
  setNotice: (s: string | null) => void;
  emptyText?: string;
  /** Hộp phiếu đang mở, hộp in… */
  children?: ReactNode;
}) {
  const qc = useQueryClient();
  const { draft, setDraft, f, setF } = filter;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const exportRef = useRef<(() => void) | null>(null);
  const rows = query.data ?? [];
  const picked = rows.filter((r) => selected.has(r.id));
  const [dang, setDang] = useState<R | null>(null);
  // [2026-12-09 11:00 AM Nguyễn Văn Thủy] Phiếu thu / chi (Quỹ): bảng có xem nhanh thì kéo thanh giữa đổi chiều cao bảng, nhớ theo trình duyệt (như MH22, MH11) (đóng góp)
  const xemNhanh = useCaoBangKeo(`vl-${storageKey}`);
  // ?them=1 (nút Thêm nhanh): mở phiếu mới như bấm nút Thêm đầu tiên.
  useThemTuDiaChi(() => addButtons[0]?.onClick(), canWrite && addButtons.length > 0);

  const run = (fn: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    void fn().catch((e) => setProblem(errorText(e))).finally(() => setBusy(false));
  };
  const one = (): R | null => {
    if (picked.length !== 1) { setProblem('Tích ô Chọn ở đúng một phiếu.'); return null; }
    return picked[0]!;
  };
  const remove = () => {
    if (!picked.length) return setProblem('Chưa tích ô Chọn ở phiếu nào.');
    const blocked = canDelete ? picked.map(canDelete).find(Boolean) : null;
    if (blocked) return setProblem(blocked);
    if (!window.confirm(`Bạn có chắc chắn muốn xóa ${picked.length} phiếu đã chọn không?`)) return;
    const reason = window.prompt('Lý do xóa phiếu (bút toán được ghi số âm để đảo):');
    if (!reason) return;
    run(async () => {
      for (const r of picked) await api.post('/api/v1/documents/cancel', { docKey: r.docKey, reason });
      setNotice(`Đã xóa ${picked.length} phiếu.`);
      setSelected(new Set());
      void qc.invalidateQueries({ queryKey: query.queryKey.slice(0, 1) });
    });
  };
  const search = () => {
    if (!branchesPicked(draft.branchCodes)) return;
    setSelected(new Set());
    setF(draft);
    void qc.invalidateQueries({ queryKey: query.queryKey.slice(0, 2) });
  };

  const pickCol: Column<R> = {
    key: 'pick', noFilter: true, noSort: true, width: 46,
    header: <label className="checkbox" title="Chọn tất cả"><input type="checkbox" checked={rows.length > 0 && rows.every((r) => selected.has(r.id))} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /> Chọn</label>,
    value: () => '',
    render: (r) => <input type="checkbox" checked={selected.has(r.id)} onClick={(e) => e.stopPropagation()} onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })} />,
  };

  const panel = (
    <>
      {/* [2026-11-25 Nguyễn Văn Thủy] thanh lọc chuẩn ngoài màn: đọc kỳ / chi nhánh đang áp, đổi ở đó là áp ngay (cả bản nháp) (đóng góp) */}
      <DangKyLoc
        ky={{ from: f.from, to: f.to, onChange: (from, to) => { setDraft((x) => ({ ...x, from, to })); setF((x) => ({ ...x, from, to })); } }}
        cn={{ value: f.branchCodes, onChange: (branchCodes) => { setDraft((x) => ({ ...x, branchCodes })); setF((x) => ({ ...x, branchCodes })); } }} />
      <SideKy dangKy={false} from={draft.from} to={draft.to} onChange={(from, to) => setDraft((x) => ({ ...x, from, to }))} />
      <KhoiGon nhan="Chi nhánh" tomTat={draft.branchCodes === BRANCH_NONE ? 'Chưa chọn chi nhánh' : draft.branchCodes ? `${draft.branchCodes.split(',').length} chi nhánh` : 'Tất cả chi nhánh'}>
      <BranchCheckList value={draft.branchCodes} onChange={(branchCodes) => setDraft((x) => ({ ...x, branchCodes }))} onRestore={(branchCodes) => { setDraft((x) => ({ ...x, branchCodes })); setF((x) => ({ ...x, branchCodes })); }} />
      </KhoiGon>
      <div className="rp-actions">
        <button type="button" className="btn btn-primary" onClick={search} disabled={query.isFetching}><Search size={14} /> Tìm kiếm</button>
        {extraPanel?.(picked, run)}
      </div>
    </>
  );

  return (
    <>
      <PageHeader title={title} code={code} subtitle={subtitle} helpKey={helpKey} />
      {kpi}
      <ReportSideLayout panel={panel}>
        <div className="card" style={{ padding: 0 }}>
          <div className="vf-toolbar">
            {/* [2026-12-07 Nguyễn Văn Thủy] VD — nút tạo dùng chung NutTao: cùng màu, mũi tên liền nút (đóng góp) */}
            {addButtons.map((b) => (
              <NutTao key={b.key} disabled={!canWrite || b.disabled} title={b.title} onClick={() => { setNotice(null); b.onClick(); }}
                menu={b.menu?.map((m) => ({ key: m.key, label: m.label, disabled: !canWrite, onClick: () => { setNotice(null); m.onClick(); } }))}>{b.label}</NutTao>
            ))}
            <button disabled={busy} onClick={() => { const r = one(); if (r) run(async () => { openNextInEdit(); await onOpen(r); }); }}><Pencil size={15} /> Sửa</button>
            {onCopy && <button disabled={!canWrite || busy} onClick={() => { const r = one(); if (r) run(async () => { setNotice(null); await onCopy(r); }); }}><Copy size={15} /> Copy</button>}
            <button className="btn-nap" onClick={() => void query.refetch()}><RefreshCw size={15} /> Làm mới</button>
            <button disabled={!rows.length} title={rows.length ? undefined : 'Không có dòng nào để xuất'} onClick={() => exportRef.current?.()}><Download size={15} /> Xuất</button>
            {extraToolbar?.(picked, run)}
          </div>
          {notice && <div className="alert alert-ok" style={{ margin: 8 }}>{notice}</div>}
          <ErrorBox error={query.error ? errorText(query.error) : problem} />
          {query.isLoading ? <Loading /> : rows.length === 0 ? <Empty text={emptyText ?? `Chưa có ${title.toLowerCase()} nào trong khoảng này`} actions={canWrite && addButtons[0] ? <button type="button" className="btn btn-primary" onClick={() => { setNotice(null); addButtons[0]!.onClick(); }}>+ {addButtons[0].label}</button> : undefined} /> : (
            <DataGrid
              storageKey={storageKey}
              rows={rows}
              rowKey={(r) => r.id}
              rowClassName={(r) => dongChungTu((r as { status?: string }).status)}
              onRowClick={chiTiet ? (r) => setDang(r) : (r) => run(async () => { await onOpen(r); })}
              onRowDoubleClick={chiTiet ? (r) => run(async () => { await onOpen(r); }) : undefined}
              maxHeight={chiTiet ? xemNhanh.maxHeight : undefined}
              exportRef={exportRef}
              exportName={`${code}-${f.from}-${f.to}`}
              columns={[pickCol, ...columns]}
            />
          )}
        </div>
        {chiTiet && rows.length > 0 && xemNhanh.vach}
        {chiTiet && rows.length > 0 && <ChiTietChungTu id={dang && rows.some((r) => r.id === dang.id) ? dang.id : null} />}
      </ReportSideLayout>
      {children}
    </>
  );
}

/** Ngày giờ ngắn cho cột Ngày tạo / Ngày sửa. */
// [2026-12-07 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T2: dùng lại dateTime chung (dd/mm/yyyy HH:mm giờ Việt Nam), bỏ kiểu thứ ba (đóng góp)
export const dateTimeShort = (s: string | null) => dateTime(s);
// [2026-12-11 11:54 PM Johnny Chu - Chu Hoàng Anh] UI-1-THANH-PHAN — R-BLOCK-1: nút bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
