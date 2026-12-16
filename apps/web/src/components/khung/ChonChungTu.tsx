/**
 * CHỌN CHỨNG TỪ — thay ô xổ xuống khi danh sách dài (đơn đặt hàng, hoá đơn NCC, phiếu nhập gốc…):
 *   ô hiển thị chứng từ đang chọn + nút "Chọn…" (và ✕ bỏ chọn) → hộp tìm kiếm: gõ tìm (số, ghi chú, mã hàng…), lọc theo ngày,
 *   nút lọc nhanh tuỳ màn, bảng đủ thông tin (kéo giãn / lọc / sắp xếp như mọi bảng), bấm đôi hoặc "Chọn" là chọn.
 * Mỗi chỗ dùng chỉ khai: các dòng, cột, ngày của dòng, chữ để tìm, câu hiển thị khi đã chọn.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { HopThoaiChung, NutBang, OTimNho, useNutBang } from './HopThoaiChung';
import { OKyGon } from './LocGon';
import { DataGrid, type Column } from '@/components/DataGrid';
import { khongDau } from '@/lib/danExcel';
import './khung.css';
import { useT } from '@bizcity/web-shell/i18n';


export interface ChipFilter<T> { key: string; label: string; test: (row: T) => boolean; on?: boolean }

export interface ChonChungTuProps<T> {
  title: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** Ngày (YYYY-MM-DD) để lọc từ / đến. */
  dateOf: (row: T) => string;
  /** Chữ để tìm (số chứng từ, ghi chú, mã / tên hàng…). */
  searchOf: (row: T) => string;
  onPick: (row: T) => void;
  onClose: () => void;
  /** Nút lọc nhanh (bật / tắt), vd "Chỉ đơn còn chờ giao". */
  chips?: ChipFilter<T>[];
  /** Lựa chọn "không chọn" (vd Không theo đơn — nhập ngoài đơn). */
  noneLabel?: string;
  onNone?: () => void;
  storageKey: string;
  note?: ReactNode;
  // [2026-11-21 Nguyễn Văn Thủy] chọn NHIỀU chứng từ (vd trả tiền NCC cho nhiều phiếu nhập) — cột tích + dòng tổng (đóng góp)
  /** Chọn nhiều: danh sách đang chọn (rowKey), nhận các dòng đã tích; `summary` = câu tóm tắt các dòng đang tích (vd tổng còn nợ). */
  multi?: { value: string[]; onPickMany: (rows: T[]) => void; summary?: (rows: T[]) => ReactNode };
}

// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung (đóng góp)
// [2026-12-02 03:55 PM kiennt] NT-MH-039 — hộp chọn chứng từ theo khung hộp thoại chung: thanh nút một hàng (ô tìm, kỳ, lọc nhanh ‖ Xuất Excel, Cột),
//   bảng chung kiểu gọn (phễu + ô tìm theo cột, Tổng số), chân hộp nút phụ trái – Chọn / Đóng phải; bỏ câu giải thích, câu đếm, chữ giữ chỗ (đóng góp)
export function ChonChungTu<T>({ title, rows, columns, rowKey, dateOf, searchOf, onPick, onClose, chips = [], noneLabel, onNone, storageKey, multi }: ChonChungTuProps<T>) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const [tick, setTick] = useState<Set<string>>(() => new Set(multi?.value ?? []));
  const doiTick = (k: string) => setTick((x) => { const n = new Set(x); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const daTick = rows.filter((r) => tick.has(rowKey(r)));
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(chips.map((c) => [c.key, Boolean(c.on)])));
  const [sel, setSel] = useState<T | null>(null);
  const nb = useNutBang(); // [2026-12-02 05:13 PM kiennt] NT-MH-039 — cặp nút Xuất Excel / Thiết lập cột dùng chung (đóng góp)
  const shown = useMemo(() => {
    const words = khongDau(q.trim()).split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      const d = dateOf(r);
      if ((from && d < from) || (to && d > to)) return false;
      if (chips.some((c) => on[c.key] && !c.test(r))) return false;
      const text = khongDau(searchOf(r));
      return words.every((w) => text.includes(w));
    });
  }, [rows, q, from, to, on, chips, dateOf, searchOf]);
  return (
    <HopThoaiChung title={title} onClose={onClose}
      thanh={<>
        <OTimNho value={q} onChange={setQ} autoFocus rong={280} goiY="Tìm số, ghi chú, mã hàng" />
        <OKyGon from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} />
        {chips.map((c) => <label key={c.key} className="hop-chip"><input type="checkbox" checked={Boolean(on[c.key])} onChange={(e) => setOn({ ...on, [c.key]: e.target.checked })} /> {c.label}</label>)}
        <span className="ct-toolbar-phai">
          <NutBang b={nb} />
        </span>
      </>}
      chanTrai={<>
        {noneLabel && onNone && <button className="btn" onClick={() => { onNone(); onClose(); }}>{noneLabel}</button>}
        {multi && <>
          <button className="btn" onClick={() => setTick(new Set([...tick, ...shown.map(rowKey)]))}>Tích tất cả đang lọc</button>
          {tick.size > 0 && <button className="btn" onClick={() => setTick(new Set())}>Bỏ tích hết</button>}
          {multi.summary && daTick.length > 0 && <span className="hop-tom-tat">{multi.summary(daTick)}</span>}
        </>}
      </>}
      chanPhai={<>
        {multi ? <button className="btn btn-primary" onClick={() => { multi.onPickMany(daTick); onClose(); }}>Chọn ({daTick.length})</button>
          : <button className="btn btn-primary" disabled={!sel} onClick={() => { if (sel) { onPick(sel); onClose(); } }}>{t('ketoan:action.select')}</button>}
        <button className="btn" onClick={onClose}>{t('ui.close')}</button>
      </>}>
      <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey={storageKey} rows={shown} rowKey={rowKey} maxHeight="55vh" onSelect={setSel}
        columns={multi ? [{ key: '__tick', header: '✓', width: 34, noExport: true, value: (r: T) => (tick.has(rowKey(r)) ? '1' : ''), render: (r: T) => <input type="checkbox" checked={tick.has(rowKey(r))} onChange={() => doiTick(rowKey(r))} onClick={(e) => e.stopPropagation()} /> } as Column<T>, ...columns] : columns}
        onRowDoubleClick={(r) => { if (multi) { doiTick(rowKey(r)); return; } onPick(r); onClose(); }} emptyText="Không có chứng từ" />
    </HopThoaiChung>
  );
}

/** Ô hiển thị chứng từ đang chọn + nút mở hộp chọn + nút bỏ chọn. */
// [2026-12-02 02:38 PM kiennt] NT-MH-039 — nutChon={false}: bỏ nút "Chọn… (n)" trùng việc với ô (bấm ô là chọn), số chứng từ có thể chọn hiện nhỏ ở cuối ô (đóng góp)
export function OChonChungTu({ text, placeholder, onOpen, onClear, disabled, count, nutChon = true }: { text?: string; placeholder: string; onOpen: () => void; onClear?: () => void; disabled?: boolean; count?: number; nutChon?: boolean }) {
  const { t } = useT();
  return (
    <div className="row" style={{ gap: 4, alignItems: 'center' }}>
      {/* [2026-12-04 kiennt] NT-MH-048 — nút bỏ chọn (×) nằm trong ô, cùng kiểu nút + của ô chọn (picker-add) (đóng góp) */}
      <span className="o-chon-ct" style={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex' }}>
      <button type="button" className="input" disabled={disabled} onClick={onOpen} style={{ flex: 1, minWidth: 0, textAlign: 'left', cursor: disabled ? 'default' : 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: !disabled && text && onClear ? 28 : undefined }}
        title={text || placeholder}>
        {text ? <span>{text}</span> : <span className="muted">{placeholder}</span>}
        {!nutChon && !text && count !== undefined && count > 0 && <span className="o-chon-so" title={`${count} chứng từ có thể chọn`}>{count}</span>}
      </button>
      {!disabled && text && onClear && <button type="button" className="picker-add" title={t('ketoan:action.clear_selection')} aria-label={t('ketoan:action.clear_selection')} onClick={onClear}><X size={13} /></button>}
      </span>
      {!disabled && nutChon && <button type="button" className="btn btn-sm" onClick={onOpen}>Chọn…{count !== undefined ? ` (${count})` : ''}</button>}
    </div>
  );
}
