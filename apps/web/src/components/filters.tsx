/**
 * Ô lọc dùng chung: kỳ xem (chọn nhanh + từ ngày, đến ngày), chi nhánh (chọn một hoặc nhiều).
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useQuery } from '@tanstack/react-query';
import { ListPicker } from './pickers';
import { ChevronDown } from 'lucide-react';
import { api } from '@/lib/api';
import { PERIOD_PRESETS, presetOf, rememberPeriod } from '@/lib/format';
import { useFilterPanel } from './filterPanel';
import { PanelBranchList } from './ReportPanel';
import { CayDonVi } from './CayDonVi';
import { useOrgTree } from '@/lib/orgUnits';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useDangKyLoc } from './locChuan';
import { NgayInput } from '@/components/NgayInput';
import { useT } from '@bizcity/web-shell/i18n';

/**
 * Khoảng ngày kèm ô "Kỳ" chọn nhanh (tháng này, tháng trước, quý, năm…).
 * Kỳ vừa chọn được nhớ lại để các báo cáo mở sau dùng cùng kỳ.
 */
export function DateRange({ from, to, onChange, remember = true }: { from: string; to: string; onChange: (from: string, to: string) => void; remember?: boolean }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const preset = presetOf(from, to);
  // remember={false}: màn nhập phiếu có khoảng ngày riêng, không lấy và không ghi đè kỳ của báo cáo.
  const change = (a: string, b: string) => { if (remember) rememberPeriod(a, b); onChange(a, b); };
  // Trong bảng tham số: kỳ cũng hiện ở thanh lọc chuẩn ngoài màn (một nguồn).
  useDangKyLoc('ky', useFilterPanel() ? { from, to, onChange } : null, `${from}|${to}`);
  return (
    <>
      <div className="field">
        <label>{t('period.label')}</label>
        <select className="select input chon-ky" value={preset} onChange={(e) => { const p = PERIOD_PRESETS.find((x) => x.key === e.target.value); if (p) change(...p.range()); }}>
          {/* [2026-12-14 11:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: dấu để dòng tóm tắt bỏ qua ô này */}
          <option value="" data-khong-tom-tat="">{t('period.custom')}</option>
          {PERIOD_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
      </div>
      <div className="field">
        <label>{t('period.from')}</label>
        <NgayInput className="input w-md" value={from} onChange={(e) => change(e.target.value, to)} />
      </div>
      <div className="field">
        <label>{t('period.to')}</label>
        <NgayInput className="input w-md" value={to} min={from} onChange={(e) => change(from, e.target.value)} />
      </div>
    </>
  );
}

/** Ô "Đến ngày" của báo cáo số dư tại một ngày (công nợ, tồn…): hiện ở thanh lọc chuẩn như ô kỳ. */
export function DenNgay({ value, onChange, label = 'Đến ngày' }: { value: string; onChange: (v: string) => void; label?: string }) {
  useDangKyLoc('ky', useFilterPanel() ? { from: '', to: value, onChange: (_a: string, b: string) => { if (b) onChange(b); }, chiDen: true } : null, value);
  return <div className="field"><label>{label}</label><NgayInput className="input" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} /></div>;
}

export interface BranchOption { code: string; name: string; isActive: boolean }

export function useBranches() {
  return useQuery({ queryKey: ['branches'], queryFn: () => api.get<BranchOption[]>('/api/v1/branches'), staleTime: 60_000 });
}

/**
 * Chọn chi nhánh.
 *  - Mặc định chọn được NHIỀU chi nhánh: `value` là các mã cách nhau dấu phẩy, rỗng = tất cả.
 *  - `multiple={false}`: chỉ chọn một (dùng ở màn danh sách chứng từ, phiếu).
 */
/** warehouses: màn có lọc theo kho — trong bảng lọc hiện thêm ô "Mã kho" dưới danh sách chi nhánh. */
export function BranchSelect({ value, onChange, label = 'Chi nhánh', multiple = true, warehouses }: { value: string; onChange: (v: string) => void; label?: string; multiple?: boolean; warehouses?: { value: string; onChange: (v: string) => void } }) {
  const { t } = useT();
  const { data = [] } = useBranches();
  // Trong bảng lọc bên trái: danh sách tích chọn, áp dụng khi bấm Tìm kiếm.
  const inPanel = useFilterPanel() !== null;
  if (multiple && inPanel) return <PanelBranchList value={value} onChange={onChange} warehouses={warehouses} />;
  if (!multiple) {
    return (
      <div className="field">
        <label>{label}</label>
        <BranchPicker value={value} onChange={onChange} placeholder={t('ketoan:choice.all_branches')} className="input w-lg" />
      </div>
    );
  }
  return <BranchMultiSelect value={value} onChange={onChange} label={label} branches={data} />;
}

/**
 * Ô chọn MỘT chi nhánh: gõ mã hoặc tên để tìm (hàng trăm chi nhánh), ô hiện "mã" kèm tên mờ.
 *  - activeOnly: chỉ chi nhánh đang dùng (vẫn giữ chi nhánh đang chọn dù đã ngừng).
 *  - placeholder: chữ khi để trống (ví dụ "Tất cả chi nhánh", "Dùng chung").
 */
/**
 * Chọn chi nhánh. `addable` (mặc định bật khi activeOnly — ô trên form chứng từ / danh mục): nút + / F9 thêm nhanh chi nhánh,
 * ghi xong ô tự chọn chi nhánh mới (người có quyền sửa danh mục).
 */
// [2026-12-21 09:28 AM Võ Hoàng] PHASE-047 — SC-UI-1: BranchPicker nhận `title` (ô bị khoá nói lý do), chuyển xuống ListPicker (đóng góp)
export function BranchPicker({ value, onChange, placeholder = 'Gõ mã hoặc tên chi nhánh', activeOnly = false, disabled, className, style, addable, title }: {
  value: string; onChange: (v: string) => void; placeholder?: string; activeOnly?: boolean; disabled?: boolean; className?: string; style?: React.CSSProperties; addable?: boolean; title?: string;
}) {
  const { data = [] } = useBranches();
  const cay = useCayDonVi();
  const { can } = useAuth();
  const [adding, setAdding] = useState<string | null>(null);
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — xếp theo cây cơ cấu (cha trước, con thụt vào), đơn vị có con in đậm, cấp ở chữ nhỏ bên phải (đóng góp)
  const items = useMemo(() => {
    const ok = data.filter((b) => !activeOnly || b.isActive || b.code === value);
    const flat = ok.map((b) => ({ code: b.code, name: b.isActive ? b.name : `${b.name} (ngừng)` }));
    if (!cay.ready) return flat;
    const byCode = new Map(flat.map((b) => [b.code, b]));
    const tree = cay.list.filter((u) => byCode.has(u.code)).map((u) => ({ ...byCode.get(u.code)!, level: u.depth + 1, strong: u.hasKids, hint: u.levelLabel }));
    return [...tree, ...flat.filter((b) => !cay.index.has(b.code))];
  }, [data, activeOnly, value, cay]);
  const canAdd = (addable ?? activeOnly) && !disabled && can('catalog:write');
  return (
    <>
      <ListPicker items={items} value={value} onChange={onChange} placeholder={placeholder} disabled={disabled} title={title} className={className} style={style} emptyText="Không thấy chi nhánh nào"
        onAdd={canAdd ? (t) => setAdding(t) : undefined} addLabel="Thêm chi nhánh" />
      {adding !== null && (
        <Suspense fallback={null}>
          {/* [2026-11-26 12:40 AM Nguyễn Văn Thủy] MH-NHAN — thêm theo sơ đồ tổ chức (hộp Thêm đơn vị, Thuộc = chi nhánh đang chọn) (đóng góp) */}
          <ThemDonViTheoCay cha={value || null} onSaved={(code) => code && onChange(code)} onClose={() => setAdding(null)} />
        </Suspense>
      )}
    </>
  );
}
// [2026-11-11 12:00 AM Nguyễn Văn Thủy] MH — thêm nhanh chi nhánh ngay ở ô chọn (đóng góp)
const ThemDonViTheoCay = lazy(() => import('@/components/phieu-hang/ThemTheoCoCau').then((m) => ({ default: m.ThemDonViTheoCay })));

// [2026-11-19 12:00 AM Nguyễn Văn Thủy] MH — thẻ "Cây": tích nút cơ cấu tổ chức = chọn mọi chi nhánh (shop) bên dưới; không tới kho (đóng góp)
export function BranchMultiSelect({ value, onChange, label, branches: tatCa, emptyText = 'Tất cả chi nhánh', chiGom = null }: { value: string; onChange: (v: string) => void; label: string; branches: BranchOption[]; /** Chữ khi chưa chọn chi nhánh nào. */ emptyText?: string;
  /** [2026-12-10 kiennt] NT-MH-056 — chỉ cho chọn các chi nhánh này (phạm vi hợp đồng); chi nhánh đã chọn từ trước vẫn hiện để bỏ. null = mọi chi nhánh (đóng góp) */
  chiGom?: string[] | null }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'cay' | 'ds'>('cay');
  const tree = useOrgTree();
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const picked = useMemo(() => (value ? value.split(',') : []), [value]);
  const branches = useMemo(() => (chiGom ? tatCa.filter((b) => chiGom.includes(b.code) || picked.includes(b.code)) : tatCa), [tatCa, chiGom, picked]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = (code: string) => onChange((picked.includes(code) ? picked.filter((c) => c !== code) : [...picked, code]).join(','));
  const q = text.trim().toLowerCase();
  const shown = branches.filter((b) => !q || b.code.toLowerCase().includes(q) || b.name.toLowerCase().includes(q));
  const summary = picked.length === 0 ? emptyText : picked.length === 1 ? `${picked[0]} — ${branches.find((b) => b.code === picked[0])?.name ?? ''}` : `${picked.length} chi nhánh: ${picked.join(', ')}`;

  return (
    <div className="field multi" ref={box}>
      <label>{label}</label>
      <button type="button" className="select input w-lg multi-btn" onClick={() => setOpen((x) => !x)} aria-haspopup="listbox" aria-expanded={open} title={summary}>
        <span>{summary}</span><ChevronDown size={14} />
      </button>
      {open && (
        <div className={`multi-drop${view === 'cay' ? ' multi-tree' : ''}`} role="listbox" aria-multiselectable="true">
          <div className="tabs" style={{ margin: 0, padding: '4px 8px 0' }}>
            <button type="button" className={`tab ${view === 'cay' ? 'active' : ''}`} onClick={() => setView('cay')} title="Tích một vùng / chi nhánh trong cơ cấu tổ chức = chọn mọi shop bên dưới">Cây</button>
            <button type="button" className={`tab ${view === 'ds' ? 'active' : ''}`} onClick={() => setView('ds')}>{t('ketoan:field.list')}</button>
          </div>
          {view === 'cay' ? <div style={{ padding: 8 }}>
            <CayDonVi tree={tree.data} showBranches checkable picked={picked} onPick={(b) => onChange(b.join(','))} height={340} openLevel={2} chiGom={chiGom} />
            <div className="row" style={{ gap: 6, marginTop: 6, justifyContent: 'flex-end' }}><button type="button" className="btn btn-sm" onClick={() => onChange('')}>{emptyText}</button><button type="button" className="btn btn-sm btn-primary" onClick={() => setOpen(false)}>{t('ketoan:action.done')}</button></div>
          </div> : <>
          <div className="multi-tools">
            <input className="input" placeholder="Tìm mã hoặc tên…" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
            <button type="button" className="btn btn-sm" onClick={() => onChange('')}>{t('ketoan:choice.all')}</button>
            {shown.length < branches.length && shown.length > 0 && <button type="button" className="btn btn-sm" onClick={() => onChange([...new Set([...picked, ...shown.map((b) => b.code)])].join(','))}>Chọn các dòng tìm thấy</button>}
          </div>
          <div className="multi-list">
            {shown.map((b) => (
              <label key={b.code} className="checkbox">
                <input type="checkbox" checked={picked.includes(b.code)} onChange={() => toggle(b.code)} />
                <span className="mono">{b.code}</span> {b.name}{!b.isActive && <span className="muted"> (ngừng)</span>}
              </label>
            ))}
            {shown.length === 0 && <div className="muted" style={{ padding: 8 }}>Không thấy chi nhánh nào</div>}
          </div>
          <div className="multi-foot">{picked.length === 0 ? `Chưa đánh dấu chi nhánh nào = ${emptyText.toLowerCase()}` : `Đang chọn ${picked.length} chi nhánh`}</div>
          </>}
        </div>
      )}
    </div>
  );
}

/** Ô tìm nhanh trên danh mục (lọc phía trình duyệt). */
export function SearchFilter({ value, onChange, placeholder = 'Mã, tên' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { t } = useT();
  return <div className="field"><label>{t('ketoan:action.search')}</label><input className="input w-lg" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></div>;
}

/** Lọc dòng theo chuỗi tìm (không phân biệt hoa thường, khớp một phần). */
export function searchRows<T>(rows: T[] | undefined, q: string, text: (r: T) => string): T[] {
  const s = q.trim().toLowerCase();
  return (rows ?? []).filter((r) => !s || text(r).toLowerCase().includes(s));
}
