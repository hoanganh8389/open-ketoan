/**
 * Danh mục kho (DM12) — cấu hình kho cho từng chi nhánh. Mã kho khớp mã kho của các dòng nhập xuất gửi sang.
 * Lưới: Chi nhánh · Mã kho · Tên kho · Địa chỉ · Theo dõi · Kho mặc định · Kho khuyến mại · Tài khoản · Ghi chú.
 * Kho mặc định của chi nhánh nhận các dòng nhập xuất không ghi mã kho (lọc báo cáo kho theo kho).
 * Bên trái lọc theo chi nhánh; thêm kho mới điền sẵn chi nhánh đang chọn. Khôi phục dữ liệu chuẩn ở nút đầu màn.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { workBranch } from '@/lib/workBranch';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Hoi, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { nhapLoai } from '@/lib/nhapExcel';
import { BranchPicker } from '@/components/filters';
import { useWarehouseTypes } from './WarehouseTypesPage';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach (ô Chi nhánh dạng cây bên trái) + cột tích chọn thay CatalogToolbar (đóng góp)
import { BangNho, ThanhDanhSach, useChonDong, useNutBang } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';

export interface Warehouse {
  code: string; branchCode: string; branchName: string; name: string; address: string;
  isActive: boolean; isDefault: boolean; isPromo: boolean; account: string; note: string;
  /** [2026-11-13 Nguyễn Văn Thủy] Loại kho (DM18, 0128) (đóng góp) */
  typeCode?: string; typeName?: string;
  /** MST kê khai của kho (0121); trống = theo chi nhánh → công ty. taxIdUsed = MST thực dùng khi ghi sổ. */
  taxId?: string; taxIdUsed?: string; uid?: string;
  /** Ngày MST mới bắt đầu hiệu lực (gửi khi đổi MST). */
  taxValidFrom?: string;
}

export function useWarehouses() {
  return useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<Warehouse[]>('/api/v1/warehouses'), staleTime: 60_000 });
}

export function WarehousesPage() {
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: lọc chi nhánh bằng ô Chi nhánh dạng cây của thanh (danh sách mã cách dấu phẩy; trống = tất cả, "-" = chưa chọn) (đóng góp)
  const [branches, setBranches] = useState('');
  const [editing, setEditing] = useState<(Partial<Warehouse> & { isNew?: boolean }) | null>(null);
  const [quick, setQuick] = useState(false);
  const [nhapExcel, setNhapExcel] = useState(false);
  useThemTuDiaChi(() => setEditing({ isNew: true, isActive: true, branchCode: workBranch.get() || '' }), canWrite);
  const nb = useNutBang();
  const q = useWarehouses();
  const dsCn = branches ? branches.split(',') : null;
  const rows = (q.data ?? []).filter((w) => !dsCn || dsCn.includes(w.branchCode));
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Sửa là việc trên dòng đã tích; Tạo nhanh bộ kho ở mũi tên Thêm (đóng góp)
  const ch = useChonDong(rows, (w) => w.code);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const branch = dsCn?.length === 1 && dsCn[0] !== '-' ? dsCn[0]! : '';

  return (
    <>
      <PageHeader title="Danh mục kho" code="DM12" subtitle="Kho của từng chi nhánh — kho mặc định nhận các dòng nhập xuất không ghi mã kho" helpKey="chi-nhanh" />
      <div className="card">
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Chi nhánh | Thêm ▾ (Tạo nhanh bộ kho) · Làm mới · Nhập Excel · Xuất Excel · In · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan="chi-nhanh"
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{
            chinh: { key: 'them', label: 'Thêm kho', onClick: () => setEditing({ isNew: true, isActive: true, branchCode: branch || mot?.branchCode || '' }) },
            luaChon: [{ key: 'tao-nhanh', label: 'Tạo nhanh bộ kho (kho bán, khuyến mại, trả lại, lỗi…)', onClick: () => setQuick(true) }],
          }}
          lamMoi={() => void q.refetch()}
          nhapExcel={() => setNhapExcel(true)}
          bang={nb}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('update')} title={qm_canWrite.lyDo('update') ?? (mot ? 'Mở để sửa' : 'Chọn đúng một dòng để sửa')} onClick={() => mot && setEditing(mot)}>Sửa</button>
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid
            gon
            columnsRef={nb.cot}
            storageKey="dm12"
            exportName="kho"
            groupable
            exportRef={nb.xuat}
            rows={rows}
            rowKey={(w) => w.code}
            onRowDoubleClick={(w) => canWrite && setEditing(w)}
            rowClassName={(w) => (w.isActive ? '' : 'muted')}
            footerLabel={false}
            columns={[
              ch.cot,
              { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 120 },
              { key: 'branchName', header: 'Tên chi nhánh', width: 160 },
              { key: 'code', header: 'Mã kho', type: 'code', width: 110 },
              { key: 'name', header: 'Tên kho', width: 200 },
              { key: 'address', header: 'Địa chỉ', width: 260 },
              { key: 'isActive', header: 'Theo dõi', type: 'check', width: 70 },
              { key: 'isDefault', header: 'Kho mặc định', type: 'check', width: 90 },
              { key: 'typeCode', header: 'Loại kho', type: 'code', width: 80, title: 'Loại kho (Danh mục → Loại kho): quyết định kho được dùng cho nghiệp vụ nào' },
              { key: 'typeName', header: 'Tên loại kho', width: 160 },
              { key: 'taxIdUsed', header: 'MST', type: 'code', width: 130, title: 'MST ghi vào sổ của kho này hôm nay (theo chi nhánh / cơ cấu tổ chức)' },
              { key: 'note', header: 'Ghi chú', width: 200 },
            ] satisfies Column<Warehouse>[]}
          />
        )}
      </div>
      {editing && <WarehouseForm value={editing} onClose={() => setEditing(null)} />}
      {quick && <TaoNhanhBoKho branchCode={branch || mot?.branchCode || workBranch.get() || ''} onClose={() => setQuick(false)} />}
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('kho')!} onClose={() => setNhapExcel(false)} />}
    </>
  );
}

/** Form kho; mở được từ ô chọn kho trên chứng từ (nút +), ghi xong báo mã kho mới qua onSaved. */
export function WarehouseForm({ value, onClose, onSaved }: { value: Partial<Warehouse> & { isNew?: boolean }; onClose: () => void; onSaved?: (code: string) => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const [v, setV] = useState(value);
  const set = (p: Partial<Warehouse>) => setV((x) => ({ ...x, ...p }));
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: () => {
      const body = {
        branchCode: v.branchCode ?? '', name: v.name ?? '', address: v.address ?? '', isActive: v.isActive !== false,
        isDefault: Boolean(v.isDefault), typeCode: v.typeCode || 'KHH', account: v.account ?? '', note: v.note ?? '', taxId: (v.taxId ?? '').trim(),
        taxValidFrom: (v.taxId ?? '') !== (value.taxId ?? '') ? v.taxValidFrom || null : null,
      };
      return value.isNew ? api.post('/api/v1/warehouses', { ...body, code: v.code?.trim() }) : api.patch(`/api/v1/warehouses/${encodeURIComponent(value.code!)}`, body);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['warehouses'] }); if (value.isNew) { onSaved?.(v.code?.trim() ?? ''); onClose(); } else viewAgain[1](); },
  });
  const txt = (k: keyof Warehouse, label: string, full = false) => <Field label={label} full={full}><input className="input" value={String(v[k] ?? '')} onChange={(e) => set({ [k]: e.target.value } as Partial<Warehouse>)} /></Field>;
  const types = (useWarehouseTypes().data?.types ?? []).filter((t) => t.isActive || t.code === v.typeCode);
  const check = (k: 'isActive' | 'isDefault', label: string, tip?: string) => <label className="checkbox"><input type="checkbox" checked={k === 'isActive' ? v.isActive !== false : Boolean(v[k])} onChange={(e) => set({ [k]: e.target.checked })} /> {label}{tip && <Hoi text={tip} />}</label>;
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} wide title="Thông tin kho" onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={save.isPending || !v.code?.trim() || !v.branchCode || !v.name?.trim()} title={save.isPending ? t("bang:busy") : !v.branchCode ? t("bang:khoa.need_branch") : !v.code?.trim() || !v.name?.trim() ? t("bang:khoa.need_code_name") : undefined} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <fieldset className="fgroup">
        <legend>Thông tin kho</legend>
        <Field label="Mã kho (*)" hint="Mã kho ghi trên phiếu nhập, xuất"><input className="input mono" maxLength={12} value={v.code ?? ''} disabled={!value.isNew} title={!value.isNew ? t("bang:khoa.code_locked") : undefined} onChange={(e) => set({ code: e.target.value })} autoFocus /></Field>
        <Field label="Chi nhánh (*)"><BranchPicker value={v.branchCode ?? ''} onChange={(branchCode) => set({ branchCode })} activeOnly /></Field>
        {txt('name', 'Tên kho (*)')}
        <Field label="Loại kho (*)" tip="Loại quyết định kho được dùng cho nghiệp vụ nào (nhập mua, bán, trả lại…). Khai loại ở Danh mục → Loại kho">
          <select className="select input" value={v.typeCode || 'KHH'} onChange={(e) => set({ typeCode: e.target.value })}>
            {types.map((t) => <option key={t.code} value={t.code} title={t.purpose}>{t.code} · {t.name}</option>)}
          </select>
        </Field>
        {/* [2026-11-13 Nguyễn Văn Thủy] MST khai ở Cơ cấu tổ chức / chi nhánh; kho chỉ xem. Ô sửa chỉ hiện khi kho đã có MST riêng từ trước (đóng góp) */}
        {!value.taxId ? (
          <Field label="MST" tip="Theo chi nhánh / Cơ cấu tổ chức. Muốn đổi thì đổi ở đó">
            <div className="input mono" style={{ background: 'var(--surface-2, #f4f6f9)', color: 'var(--muted, #666)' }}>{v.taxIdUsed || '—'}</div>
          </Field>
        ) : <Field label="MST riêng của kho" tip="Xoá trắng để theo chi nhánh / Cơ cấu tổ chức">
          <input className="input mono" value={v.taxId ?? ''} placeholder={v.taxIdUsed ? `Đang dùng: ${v.taxIdUsed}` : '10 số hoặc 10 số-3 số'} onChange={(e) => set({ taxId: e.target.value.replace(/[^0-9-]/g, '') })} />
          {v.taxId && !/^[0-9]{10}(-[0-9]{3})?$/.test(v.taxId) && <div className="neg" style={{ fontSize: 12.5, marginTop: 3, fontWeight: 600 }}>MST gồm 10 số hoặc 10 số-3 số</div>}
        </Field>}
        {!value.isNew && (v.taxId ?? '') !== (value.taxId ?? '') && (
          <Field label="MST mới áp dụng từ ngày" tip="Chứng từ từ ngày này ghi MST mới; chứng từ trước ngày này giữ MST cũ">
            <NgayInput className="input" value={v.taxValidFrom ?? new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)} onChange={(e) => set({ taxValidFrom: e.target.value })} />
          </Field>
        )}
        {txt('address', 'Địa chỉ', true)}
        {txt('note', 'Ghi chú', true)}
        <Field label=" " full>
          <div className="row" style={{ gap: 16 }}>
            {check('isActive', 'Theo dõi')}
            {check('isDefault', 'Kho mặc định', 'Nhận các dòng nhập xuất không ghi mã kho')}
          </div>
        </Field>
      </fieldset>
      {!value.isNew && value.code && <LichSuMstKho code={value.code} />}
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}

/** Tạo nhanh bộ kho cho một chi nhánh: tích các loại cần, máy chủ đặt mã (5 ký tự đầu mã chi nhánh + loại) và tên; loại đã có kho thì bỏ qua. */
export function TaoNhanhBoKho({ branchCode, onClose }: { branchCode: string; onClose: () => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const types = (useWarehouseTypes().data?.types ?? []).filter((t) => t.isActive);
  const [branch, setBranch] = useState(branchCode);
  const [pick, setPick] = useState<string[]>(['KHH', 'KKM', 'KTL', 'KLO']);
  const run = useMutation({
    mutationFn: () => api.post<{ created: string[]; skipped: string[] }>('/api/v1/warehouses/quick', { branchCode: branch, typeCodes: pick }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['warehouses'] }); void qc.invalidateQueries({ queryKey: ['warehouse-types'] }); },
  });
  return (
    <Modal title="Tạo nhanh bộ kho" onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={run.isPending || !branch || !pick.length} title={run.isPending ? t("bang:busy") : !branch ? t("bang:khoa.need_branch") : !pick.length ? t("bang:khoa.none_selected") : undefined} onClick={() => run.mutate()}>Tạo</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <Field label="Chi nhánh (*)" full><BranchPicker value={branch} onChange={setBranch} activeOnly /></Field>
      <Field label="Loại kho cần tạo" full tip="Chi nhánh đã có kho thuộc loại nào thì bỏ qua loại đó">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 16px' }}>
          {types.map((t) => (
            <label key={t.code} className="checkbox" title={t.purpose}>
              <input type="checkbox" checked={pick.includes(t.code)} onChange={(e) => setPick((p) => (e.target.checked ? [...p, t.code] : p.filter((x) => x !== t.code)))} /> <span className="mono">{t.code}</span> {t.name}
            </label>
          ))}
        </div>
      </Field>
      {run.data && <div className="alert full">Đã tạo: {run.data.created.join(', ') || 'không có'}{run.data.skipped.length ? ` · Bỏ qua: ${run.data.skipped.join('; ')}` : ''}</div>}
      {run.error && <div className="alert alert-bad full">{errorText(run.error)}</div>}
    </Modal>
  );
}

/** Phiên bản MST của kho: mỗi lần đổi MST / đổi chi nhánh một dòng (0121). */
function LichSuMstKho({ code }: { code: string }) {
  const h = useQuery({ queryKey: ['warehouse-tax-history', code], queryFn: () => api.get<{ validFrom: string; validTo: string | null; taxId: string; taxIdUsed: string; changedBy: string; changedAt: string }[]>(`/api/v1/warehouses/${encodeURIComponent(code)}/tax-history`) });
  const ngay = (d: string | null) => (!d ? '' : d <= '1900-01-01' ? 'Từ đầu' : d.split('-').reverse().join('/'));
  if ((h.data?.length ?? 0) < 2) return null; // chỉ hiện khi MST đã đổi ít nhất một lần
  return (
    <fieldset className="fgroup full">
      <legend>Phiên bản MST</legend>
      <div className="full">
      {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={h.data ?? []} rowKey={(_r, i) => String(i)} columns={[
        { key: 'validFrom', header: 'Hiệu lực từ', render: (r) => ngay(r.validFrom) },
        { key: 'validTo', header: 'Đến trước', render: (r) => (r.validTo ? ngay(r.validTo) : 'nay') },
        { key: 'taxId', header: 'MST đặt ở kho', className: 'mono', value: (r) => r.taxId || '— (theo cấp trên)' },
        { key: 'taxIdUsed', header: 'MST ghi sổ', className: 'mono', render: (r) => <b>{r.taxIdUsed}</b> },
        { key: 'changedBy', header: 'Người đổi', value: (r) => r.changedBy.replace(/\s*\(\d{4}\)$/, '') },
      ]} />
      </div>
    </fieldset>
  );
}
