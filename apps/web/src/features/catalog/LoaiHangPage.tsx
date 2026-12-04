// [2026-12-04 Nguyễn Văn Thủy] HD — A2: Danh mục Loại hàng (DM20): tính chất + mục đích gợi ý, KHÔNG mang tài khoản (0201) (đóng góp)
/**
 * Loại hàng (item_classes kind = type) — mỗi mặt hàng thuộc một loại. Loại nói hàng là gì và thường dùng vào việc gì:
 *   - Tính chất: Vật phẩm (có số lượng, nhập kho được) / Dịch vụ (không tồn kho).
 *   - Theo dõi lô / mã định danh: mặt hàng mới thuộc loại này mặc định bật.
 *   - Mục đích mua vào / mục đích xuất gợi ý: dòng mua / xuất của mặt hàng loại này điền sẵn mục đích — tài khoản nằm ở mục đích
 *     (Tài khoản ngầm định ACC41), người lập vẫn đổi được.
 * Dữ liệu: GET / PUT /api/v1/item-classes/type[/:code]; mục đích: GET /api/v1/posting/purposes.
 */
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { CatalogToolbar } from '@/components/CatalogToolbar';
import { PurposeDialog } from '@/features/posting/QuyTacHachToanPage';

export interface LoaiHang {
  code: string; name: string; isActive: boolean; products: number; note: string;
  nature: 'goods' | 'service' | null; trackIdentifier: boolean; purchasePurposeCode: string | null; issuePurposeCode: string | null;
}
interface MucDich { code: string; name: string; direction: string; accountCode: string | null; isActive: boolean; toStock?: boolean }

export const useLoaiHang = () => useQuery({ queryKey: ['item-classes', 'type'], queryFn: () => api.get<LoaiHang[]>('/api/v1/item-classes/type'), staleTime: 60_000 });
export const useMucDich = () => useQuery({ queryKey: ['posting-purposes'], queryFn: () => api.get<MucDich[]>('/api/v1/posting/purposes'), staleTime: 60_000 });
const TINH_CHAT: Record<string, string> = { goods: 'Vật phẩm', service: 'Dịch vụ' };

export function LoaiHangPage() {
  const { can } = useAuth();
  const canWrite = can('catalog:write');
  const q = useLoaiHang();
  const md = useMucDich();
  const exportRef = useRef<(() => void) | null>(null);
  const [sel, setSel] = useState<LoaiHang | null>(null);
  const [editing, setEditing] = useState<(Partial<LoaiHang> & { isNew?: boolean }) | null>(null);
  const ten = (c: string | null) => (c ? md.data?.find((p) => p.code === c)?.name ?? c : '');
  const cols: Column<LoaiHang>[] = [
    { key: 'code', header: 'Mã', type: 'code', width: 110 },
    { key: 'name', header: 'Tên loại hàng', width: 220, render: (t) => <span className={t.isActive ? '' : 'muted'} title={t.isActive ? t.note || t.name : 'Ngừng dùng'}>{t.name}</span> },
    { key: 'nature', header: 'Tính chất', width: 100, value: (t) => TINH_CHAT[t.nature ?? ''] ?? '' },
    { key: 'purchasePurposeCode', header: 'Mua vào để', width: 280, value: (t) => ten(t.purchasePurposeCode), title: 'Mục đích mua vào gợi ý — tài khoản theo mục đích (Tài khoản ngầm định)' },
    { key: 'issuePurposeCode', header: 'Xuất dùng để', width: 220, value: (t) => ten(t.issuePurposeCode), title: 'Mục đích xuất gợi ý khi xuất dùng không bán' },
    { key: 'trackIdentifier', header: 'Theo dõi lô', width: 90, value: (t) => (t.trackIdentifier ? 'Có' : ''), title: 'Mặt hàng mới thuộc loại này mặc định theo dõi lô / mã định danh' },
    { key: 'products', header: 'Số mặt hàng', type: 'number', width: 100 },
  ];
  return (
    <>
      <PageHeader title="Loại hàng" code="DM20" subtitle="Hàng là gì, thường mua về để làm gì — tài khoản đi theo mục đích" helpKey="loai-hang" />
      <div className="card">
        <CatalogToolbar phai canWrite={canWrite} hasSelection={Boolean(sel)}
          onAdd={() => setEditing({ isNew: true, nature: 'goods', isActive: true })}
          onCopy={() => sel && setEditing({ ...sel, code: '', isNew: true })}
          onEdit={() => sel && setEditing(sel)}
          onRefresh={() => q.refetch()} onExport={() => exportRef.current?.()} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid storageKey="dm20" exportName="loai-hang" exportRef={exportRef} rows={q.data ?? []} rowKey={(t) => t.code} columns={cols}
            onSelect={setSel} onRowDoubleClick={(t) => setEditing(t)} footerLabel={false} />
        )}
      </div>
      {editing && <LoaiHangForm value={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Form loại hàng: loại đã có mở ở chế độ xem (bấm Sửa mới sửa). */
export function LoaiHangForm({ value, onClose, onSaved }: { value: Partial<LoaiHang> & { isNew?: boolean }; onClose: () => void; onSaved?: (code: string) => void }) {
  const qc = useQueryClient();
  const md = useMucDich();
  const viewAgain = useViewAgain();
  const [v, setV] = useState({
    code: value.code ?? '', name: value.name ?? '', note: value.note ?? '', isActive: value.isActive ?? true,
    nature: value.nature ?? 'goods', trackIdentifier: value.trackIdentifier ?? false,
    purchasePurposeCode: value.purchasePurposeCode ?? '', issuePurposeCode: value.issuePurposeCode ?? '',
  });
  const set = (x: Partial<typeof v>) => setV((o) => ({ ...o, ...x }));
  const [thu, setThu] = useState(false);
  const [themMd, setThemMd] = useState<'purchase' | 'decrease' | null>(null);
  const mua = (md.data ?? []).filter((p) => p.direction === 'purchase' && (p.isActive || p.code === v.purchasePurposeCode));
  const xuat = (md.data ?? []).filter((p) => (p.direction === 'decrease' || p.direction === 'both') && (p.isActive || p.code === v.issuePurposeCode));
  const m = useMutation({
    mutationFn: () => api.put(`/api/v1/item-classes/type/${encodeURIComponent(v.code.trim().toUpperCase())}${value.isNew ? '?new=1' : ''}`, {
      name: v.name.trim(), note: v.note, isActive: v.isActive, nature: v.nature, trackIdentifier: v.trackIdentifier,
      purchasePurposeCode: v.purchasePurposeCode || null, issuePurposeCode: v.issuePurposeCode || null,
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['item-classes', 'type'] }); onSaved?.(v.code.trim().toUpperCase()); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  const loi = { code: !v.code.trim() ? 'Nhập mã loại hàng' : !/^[A-Z0-9][A-Z0-9_-]*$/i.test(v.code.trim()) ? 'Mã chỉ gồm chữ, số, - _' : null, name: !v.name.trim() ? 'Nhập tên loại hàng' : null };
  const ghi = () => { setThu(true); if (!loi.code && !loi.name) m.mutate(); };
  // Dịch vụ không tồn kho → mục đích mua vào có "vào kho" không hợp; gợi ý ngay dưới ô.
  const muaChon = mua.find((p) => p.code === v.purchasePurposeCode);
  const lechTinhChat = v.nature === 'service' && muaChon?.toStock ? 'Dịch vụ không nhập kho — chọn mục đích không vào kho' : null;
  return (
    <>
      <Modal title={value.isNew ? 'Thêm loại hàng' : `Loại hàng ${value.code}`} onClose={onClose} viewFirst={!value.isNew} viewAgain={viewAgain} helpKey="loai-hang"
        footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={m.isPending} title={m.isPending ? 'Đang ghi…' : 'Ghi loại hàng'} onClick={ghi}>Ghi</button></>}>
        <ErrorBox error={m.error ? errorText(m.error) : null} />
        <Field label="Mã (*)" error={thu ? loi.code : null} truong="code">
          <input className="input" value={v.code} disabled={!value.isNew} title={value.isNew ? 'Mã loại hàng' : 'Mã đã dùng không đổi được'} placeholder="VD: CCDC" onChange={(e) => set({ code: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Tên loại hàng (*)" error={thu ? loi.name : null} truong="name">
          <input className="input" value={v.name} placeholder="VD: Công cụ dụng cụ" onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Tính chất" hint="Vật phẩm: có số lượng, nhập kho được. Dịch vụ: không tồn kho (thuê, sửa chữa, vận chuyển…)">
          <div className="row" style={{ gap: 16 }}>
            {(['goods', 'service'] as const).map((n) => (
              <label key={n} className="row" style={{ gap: 6 }} title={TINH_CHAT[n]}><input type="radio" name="tinh-chat" checked={v.nature === n} onChange={() => set({ nature: n, ...(n === 'service' ? { trackIdentifier: false } : {}) })} /> {TINH_CHAT[n]}</label>
            ))}
          </div>
        </Field>
        <Field label="Mua vào để" hint="Mục đích gợi ý khi dòng mua là mặt hàng loại này; tài khoản theo mục đích (Tài khoản ngầm định). Người lập vẫn đổi được" error={lechTinhChat} truong="purchasePurposeCode">
          <div className="row" style={{ gap: 4 }}>
            <select className="input" style={{ flex: 1 }} value={v.purchasePurposeCode} onChange={(e) => set({ purchasePurposeCode: e.target.value })}>
              <option value="">(chưa chọn)</option>
              {mua.map((p) => <option key={p.code} value={p.code}>{p.name}{p.accountCode ? ` — ${p.accountCode}` : p.toStock ? ' — theo loại kho' : ''}</option>)}
            </select>
            <button type="button" className="btn btn-sm" title="Thêm mục đích mua vào mới" onClick={() => setThemMd('purchase')}><Plus size={14} /></button>
          </div>
        </Field>
        <Field label="Xuất dùng để" hint="Mục đích gợi ý khi xuất dùng không bán (dùng cho bộ phận, tặng, hủy…)" truong="issuePurposeCode">
          <div className="row" style={{ gap: 4 }}>
            <select className="input" style={{ flex: 1 }} value={v.issuePurposeCode} onChange={(e) => set({ issuePurposeCode: e.target.value })}>
              <option value="">(chưa chọn)</option>
              {xuat.map((p) => <option key={p.code} value={p.code}>{p.name}{p.accountCode ? ` — ${p.accountCode}` : ''}</option>)}
            </select>
            <button type="button" className="btn btn-sm" title="Thêm mục đích xuất mới" onClick={() => setThemMd('decrease')}><Plus size={14} /></button>
          </div>
        </Field>
        <div className="row" style={{ gap: 16 }}>
          <label className="row" style={{ gap: 6 }} title={v.nature === 'service' ? 'Dịch vụ không theo dõi lô' : 'Mặt hàng mới thuộc loại này mặc định theo dõi lô / mã định danh'}>
            <input type="checkbox" checked={v.trackIdentifier} disabled={v.nature === 'service'} title={v.nature === 'service' ? 'Dịch vụ không theo dõi lô — chọn Tính chất Vật phẩm để bật' : 'Mặt hàng mới thuộc loại này mặc định theo dõi lô / mã định danh'} onChange={(e) => set({ trackIdentifier: e.target.checked })} /> Theo dõi lô / mã định danh
          </label>
          <label className="row" style={{ gap: 6 }} title="Ngừng dùng thì mặt hàng mới không chọn được"><input type="checkbox" checked={v.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Đang dùng</label>
        </div>
        <Field label="Ghi chú"><input className="input" value={v.note} onChange={(e) => set({ note: e.target.value })} /></Field>
      </Modal>
      {themMd && <PurposeDialog p={{ isNew: true, direction: themMd, isActive: true, toStock: false, followUp: 'none' }} range={PURPOSE_RANGE_GOI_Y} buyRange={PURCHASE_RANGE_GOI_Y}
        onClose={() => { setThemMd(null); void qc.invalidateQueries({ queryKey: ['posting-purposes'] }); }} />}
    </>
  );
}

/** Phạm vi đầu số cho hộp thêm nhanh mục đích (máy chủ kiểm lại theo phạm vi của nó). */
const PURPOSE_RANGE_GOI_Y = ['138', '15', '211', '241', '242', '334', '338', '353', '632', '641', '642', '711', '811'];
const PURCHASE_RANGE_GOI_Y = ['15', '211', '213', '241', '242', '62', '63', '641', '642', '811'];
