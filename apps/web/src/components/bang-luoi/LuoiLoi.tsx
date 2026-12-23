// [2026-12-17 11:28 PM Võ Hoàng] PHASE-047 — S047-45: bộ chuyển DataGrid của app sang DataGrid của lõi (@bizcity/web-shell 0.9.4), bật theo cờ — đợt bật thử, mặc định vẫn lưới app (đóng góp)
// [2026-12-18 12:42 PM Võ Hoàng] PHASE-047 — S047-45 đợt 2a: nạp bí danh CSS dgrid-* → bz-grid-* (dịch từ CSS gốc) + icon lucide khi lưới lõi vẽ lần đầu (đóng góp)
// [2026-12-19 12:02 AM Võ Hoàng] PHASE-047 — S047-45 đợt 2b: ghim @bizcity/web-shell 0.9.6 ⇒ sắp bằng nút ↕ (`sortTrigger="button"`) như lưới app; icon thanh công cụ dùng móc SUC-01d (đóng góp)
// [2026-12-19 09:28 AM Võ Hoàng] PHASE-047 — S047-45 đợt 3: lưới lõi thành mặc định cho mọi màn; `?luoi=app` lùi về lưới app trên máy đó (đóng góp)
// [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn: lưới chính của màn tự gọn qua `useLuoiChinh` (đóng góp)
// [2026-12-21 04:49 PM Võ Hoàng] PHASE-047 — S047-45 đợt 4: gỡ lưới app — bỏ cờ `?luoi=app` / prop `loi`; giao diện lưới nạp từ CSS tĩnh luoi-loi.css thay bộ dịch bietDanhCss (đóng góp)
/**
 * Lưới lõi đứng sau `@/components/DataGrid` (S047-45; lưới duy nhất từ đợt 4). Màn KHÔNG đổi import: `DataGrid` là bộ chuyển này.
 *
 * Ánh xạ props app → lõi:
 *  - `gon` → `slim`, `khongChan` → `hideCount`; sắp xếp luôn bật (`sortable`) như lưới app;
 *  - khoá lưu giữ tiền tố cũ `ketoan.grid.` (người dùng không mất độ rộng / cột ẩn đã chỉnh);
 *  - tự vừa chiều cao theo `.ws-panel`; bảng trống hiện hình hộp rỗng (`KhongDuLieu`);
 *  - Xuất Excel qua `luuExcel` (lib/excelChuan), tiêu đề tệp lấy tên màn ở `.page-title h1` như lưới app;
 *  - cột cuối tiêu đề "Chức năng" mà màn chưa khai `ghim` thì tự ghim phải (như lưới app).
 *  - giao diện riêng của app cho lớp `bz-grid-*` ở `luoi-loi.css`, gắn cuối `<body>` qua {@link napCssLuoi};
 *  - sắp xếp bằng nút ↕ riêng (`sortTrigger="button"`, lõi 0.9.6), bấm chữ tiêu đề không sắp — như lưới app;
 *  - icon nút thanh công cụ / mũi tên dòng nhóm vẽ bằng CSS trên móc lớp của lõi (SUC-01d, 0.9.6).
 */
import { useEffect, useMemo, useRef } from 'react';
import { DataGrid as LuoiCuaLoi, DataGridStyles, type Column as CotLoi, type ExportSheet } from '@bizcity/web-shell/data-grid';
import { KhongDuLieu } from '../KhongDuLieu';
import { laCotChucNang, type Column, type DataGridProps } from '../DataGrid';
import { themTieuDe } from './xuatBang';
import { baoLoi } from '@/lib/baoLoiTrinhDuyet';
import { useLuoiChinh } from '../khung/BangChinh';

/** Tiền tố khoá lưu của lưới app (giữ để không mất cài đặt cũ). */
export const TIEN_TO_LUU = 'ketoan.grid.';
let daNap: Promise<void> | null = null;

/**
 * Gắn một lần thẻ `<style data-luoi-loi>` cuối `<body>` (sau thẻ style của lõi ⇒ thắng khi cùng độ ưu tiên) với nội dung `luoi-loi.css`.
 * Tải tách gói lúc lưới vẽ lần đầu; lỗi tải thì lần sau thử lại.
 */
export function napCssLuoi(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  daNap ??= import('./luoi-loi.css?raw').then((m) => {
    const the = document.createElement('style');
    the.setAttribute('data-luoi-loi', '');
    the.textContent = m.default;
    document.body.appendChild(the);
  }).catch((err: unknown) => { daNap = null; throw err; });
  return daNap;
}

// [2026-12-19 09:28 AM Võ Hoàng] PHASE-047 — S047-45 đợt 3: "cột cuối" là cột cuối ĐANG HIỆN như lưới app — màn xếp cột ẩn mặc định (`hidden`) ra sau cột Chức năng (MH11 `cotGon`) vẫn ghim đúng (đóng góp)
/** Cột app → cột lõi: cột hiện cuối cùng là "Chức năng" mà chưa khai ghim thì ghim phải. Không đổi mảng khi không cần. */
export function cotChoLoi<T>(cols: Column<T>[]): CotLoi<T>[] {
  let i = cols.length - 1;
  while (i >= 0 && cols[i]!.hidden) i--;
  const cuoi = cols[i];
  if (!cuoi || cuoi.ghim || !laCotChucNang(cuoi)) return cols as CotLoi<T>[];
  return cols.map((c, j) => (j === i ? { ...c, ghim: 'phai' } : c)) as CotLoi<T>[];
}

/** Lưới lõi nhận props của lưới app. */
export function LuoiLoi<T>(p0: DataGridProps<T>) {
  const goc = useRef<HTMLDivElement>(null);
  // Lưới chính duy nhất của màn: tự gọn, Xuất / Cột nằm trên thanh của màn (khung/BangChinh).
  const p = useLuoiChinh(p0, goc);
  // Nút ngoài bảng mở hộp Cột mang data-dgrid-cot (tên thuộc tính cũ, HopThoaiChung); lõi nhận data-bz-grid-columns — gắn thêm để bấm nút không bị coi là bấm ra ngoài hộp.
  useEffect(() => { if (p.columnsRef) document.querySelectorAll('[data-dgrid-cot]:not([data-bz-grid-columns])').forEach((el) => el.setAttribute('data-bz-grid-columns', '')); });
  // Thiếu CSS riêng thì lưới vẫn chạy bằng giao diện lõi; báo lỗi về máy chủ.
  useEffect(() => { napCssLuoi().catch((err: unknown) => { baoLoi(err, 'promise'); }); }, []);
  const columns = useMemo(() => cotChoLoi(p.columns), [p.columns]);
  const xuat = async (s: ExportSheet) => {
    const ten = p.exportTitle ?? goc.current?.closest('.ws-panel, .page')?.querySelector('.page-title h1')?.textContent ?? '';
    const trang = themTieuDe(s, ten, p.exportTitle !== undefined);
    const { luuExcel } = await import('@/lib/excelChuan');
    await luuExcel(trang.fileName, [{ name: trang.name, rows: trang.rows, headerRows: trang.headerRows, merges: trang.merges, numFmt: trang.numFmt, widths: trang.widths, plainBody: true }]);
  };
  return (
    <div ref={goc} className="luoi-loi" style={{ display: 'contents' }}>
      <DataGridStyles />
      <LuoiCuaLoi<T>
        rows={p.rows}
        columns={columns}
        rowKey={p.rowKey}
        storageKey={p.storageKey}
        storagePrefix={TIEN_TO_LUU}
        fitWithin=".ws-panel"
        sortable
        sortTrigger="button"
        defaultSort={p.defaultSort}
        onRowClick={p.onRowClick}
        onRowDoubleClick={p.onRowDoubleClick}
        onSelect={p.onSelect}
        rowKind={p.rowKind}
        rowClassName={p.rowClassName}
        groupLabel={p.groupLabel}
        footerLabel={p.footerLabel}
        topRows={p.topRows}
        bottomRows={p.bottomRows}
        emptyText={p.emptyText}
        empty={<KhongDuLieu chu={p.emptyText} size={64} />}
        maxHeight={p.maxHeight}
        minFitHeight={p.minFitHeight}
        note={p.note}
        exportName={p.exportName}
        exportTitle={p.exportTitle}
        onExport={xuat}
        onExportAll={p.onExportAll}
        groupable={p.groupable}
        defaultGroups={p.defaultGroups}
        exportRef={p.exportRef}
        viewRef={p.viewRef}
        compact={p.compact}
        onFilterChange={p.onFilterChange}
        slim={p.gon}
        hideCount={p.khongChan}
        columnsRef={p.columnsRef}
      />
    </div>
  );
}
