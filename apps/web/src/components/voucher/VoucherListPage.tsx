/**
 * Khung màn danh sách phiếu dùng chung (phiếu thu chi, phiếu kế toán, phiếu kho, hoá đơn bán, hàng bán trả lại…),
 * xếp như danh sách chứng từ của phần mềm kế toán để bàn:
 *   thanh chuẩn (S047-41, khuôn MH11 §3g): Kỳ · Chi nhánh ‖ Thêm ▾ · Làm mới · Nhập Excel · Xuất · In · Bộ lọc · Cột · Hướng dẫn;
 *   thanh "Đã chọn N" : Sửa · Copy (một phiếu) + việc riêng của màn trên các phiếu đã tích;
 *   lưới              : cột tích + cột của màn; bấm một dòng để mở phiếu.
 * useListFilter : điều kiện lọc (kỳ, chi nhánh) và widen() nới khoảng ngày cho phiếu vừa ghi.
 */
import { useState, type ReactNode } from 'react';
import { ChiTietChungTu } from './ChiTietChungTu';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { dongChungTu } from '@/lib/trangThai';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { dateTime, periodFrom, today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading, openNextInEdit } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 11:37 AM Võ Hoàng] PHASE-047 — S047-41: khuôn MH11 (§3g) — bỏ bảng lọc trái + thanh vf-toolbar; một ThanhDanhSach: Kỳ · Chi nhánh (áp ngay) ‖ Thêm ▾ (mọi loại phiếu + `themLuaChon`) · Làm mới · Nhập Excel · Xuất · In · Bộ lọc (`boLoc`) · Cột · Hướng dẫn;
//   Sửa / Copy + `thaoTacDong` (Ghi sổ, In phiếu…) trên thanh "Đã chọn N" (useChonDong). Bỏ `extraToolbar` / `extraPanel` (đóng góp)
import { ThanhDanhSach, useChonDong, useNutBang, type BoLocDanhSach } from '@/components/khung';
import type { LuaChonThem } from '@/components/khung/NutMenu';
import { useT } from '@bizcity/web-shell/i18n';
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
  title, code, subtitle, helpKey, filter, query, columns, storageKey, addButtons, canWrite, onOpen, onCopy, canDelete, boLoc, nhapExcel, themLuaChon, thaoTacDong, notice, setNotice, emptyText, children, chiTiet, kpi,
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
  /** Ô lọc riêng của màn (ngăn Bộ lọc, từ `useBoLoc`). */
  boLoc?: BoLocDanhSach;
  /** Mở hộp nhập từ Excel. */
  nhapExcel?: () => void;
  /** Mục thêm ở mũi tên Thêm ▾ (vd Lập từ mẫu). */
  themLuaChon?: LuaChonThem[];
  /** Việc trên các phiếu đã tích (thanh "Đã chọn N"), sau Sửa / Copy. */
  thaoTacDong?: (picked: R[], run: (fn: () => Promise<void>) => void) => ReactNode;
  notice: string | null;
  setNotice: (s: string | null) => void;
  emptyText?: string;
  /** Hộp phiếu đang mở, hộp in… */
  children?: ReactNode;
}) {
  const qc = useQueryClient();
  const { t } = useT();
  const { setDraft, f, setF } = filter;
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nb = useNutBang();
  const rows = query.data ?? [];
  const ch = useChonDong(rows, (r) => r.id);
  const picked = ch.daChon;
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
      ch.boChon();
      void qc.invalidateQueries({ queryKey: query.queryKey.slice(0, 1) });
    });
  };
  // Kỳ / chi nhánh ở thanh: đổi là áp ngay (cả bản nháp của useListFilter, để widen() vẫn đúng).
  const datLoc = (x: Partial<ListFilter>) => { ch.boChon(); setDraft((d) => ({ ...d, ...x })); setF((d) => ({ ...d, ...x })); };
  const nhan = (b: ToolButton) => (typeof b.label === 'string' ? b.label : b.key);
  const moi = (fn: () => void) => () => { setNotice(null); fn(); };
  // [2026-12-29 10:27 PM Nguyễn Văn Thủy] Đ2 — không lọc nút Thêm / Nhân bản theo canWrite: luôn hiện, thanh khoá theo quyền Thêm của màn (`nut: 'create'`) kèm lý do (đóng góp)
  const dsThem = addButtons.filter((b) => !b.disabled);
  const chinhThem = dsThem[0];
  const luaChonThem: LuaChonThem[] = [
    ...dsThem.flatMap((b, i) => [...(i > 0 && !b.menu ? [{ key: b.key, label: nhan(b), onClick: b.onClick }] : []), ...(b.menu ?? [])]),
    ...(themLuaChon ?? []),
  ].map((m) => ({ ...m, onClick: moi(m.onClick) }));

  return (
    <>
      <PageHeader title={title} code={code} subtitle={subtitle} helpKey={helpKey} />
      {kpi}
      <div className="card" style={{ padding: 0 }}>
        <ThanhDanhSach huongDan={helpKey}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => datLoc({ from, to }) }}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => datLoc({ branchCodes }) }}
          them={chinhThem || luaChonThem.length ? { ...(chinhThem ? { chinh: { key: chinhThem.key, label: nhan(chinhThem), onClick: moi(chinhThem.onClick) } } : {}), luaChon: luaChonThem, nut: 'create' } : undefined}
          lamMoi={() => void query.refetch()}
          nhapExcel={nhapExcel}
          bang={nb}
          boLoc={boLoc}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" onClick={() => { const r = one(); if (r) run(async () => { openNextInEdit(); await onOpen(r); }); }}>{t('modal.edit')}</button>
            {onCopy && <button type="button" className="btn btn-sm" disabled={!canWrite} title={canWrite ? undefined : t('act.denied')} onClick={() => { const r = one(); if (r) run(async () => { setNotice(null); await onCopy(r); }); }}>{t('ketoan:action.duplicate')}</button>}
            {thaoTacDong?.(picked, run)}
          </> }} />
        {notice && <div className="alert alert-ok" style={{ margin: 8 }}>{notice}</div>}
        <ErrorBox error={query.error ? errorText(query.error) : problem} />
        {query.isLoading ? <Loading /> : (
          <DataGrid
            gon
            storageKey={storageKey}
            rows={rows}
            rowKey={(r) => r.id}
            rowClassName={(r) => dongChungTu((r as { status?: string }).status)}
            onRowClick={chiTiet ? (r) => setDang(r) : (r) => run(async () => { await onOpen(r); })}
            onRowDoubleClick={chiTiet ? (r) => run(async () => { await onOpen(r); }) : undefined}
            maxHeight={chiTiet ? xemNhanh.maxHeight : undefined}
            exportRef={nb.xuat}
            columnsRef={nb.cot}
            exportName={`${code}-${f.from}-${f.to}`}
            emptyText={emptyText ?? `Chưa có ${title.toLowerCase()} nào trong khoảng này`}
            columns={[ch.cot, ...columns]}
          />
        )}
      </div>
      {chiTiet && rows.length > 0 && xemNhanh.vach}
      {chiTiet && rows.length > 0 && <ChiTietChungTu id={dang && rows.some((r) => r.id === dang.id) ? dang.id : null} />}
      {children}
    </>
  );
}

/** Ngày giờ ngắn cho cột Ngày tạo / Ngày sửa. */
// [2026-12-07 11:20 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T2: dùng lại dateTime chung (dd/mm/yyyy HH:mm giờ Việt Nam), bỏ kiểu thứ ba (đóng góp)
export const dateTimeShort = (s: string | null) => dateTime(s);
// [2026-12-11 11:54 PM Johnny Chu - Chu Hoàng Anh] UI-1-THANH-PHAN — R-BLOCK-1: nút bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
