/**
 * Danh mục đơn vị tính (DM15) — TÊN ĐVT dùng chung (Hộp, Lốc, Lốc_4, Thùng…), không có tỉ lệ.
 *   - Có sẵn danh sách khởi tạo; khai ĐVT mới ở mặt hàng thì CSDL tự thêm vào đây (nguồn "Tự thêm").
 *   - Tỉ lệ quy đổi khai ở từng mặt hàng (thẻ ĐVT): Hộp 1 · Lốc 4 · Thùng 48 — mọi số lượng cuối cùng quy về ĐVT nhỏ nhất.
 *   - Tên đang có mặt hàng dùng: không đổi tên / không xoá; bỏ tích "Đang dùng" để ẩn khỏi gợi ý.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { useMaLoi } from '@/components/QuyTacDanhMuc';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach + cột tích chọn thay CatalogToolbar; Thùng rác vào Bộ lọc (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { OXemThungRac, useThungRacDanhSach } from './thungRacDanhSach';
import { nhapLoai } from '@/lib/nhapExcel';
import { useT } from '@bizcity/web-shell/i18n';
import { dateTime } from '@/lib/format';

export interface UnitName { id: string; name: string; note: string; source: 'seed' | 'auto' | 'manual'; isActive: boolean; allowDecimal: boolean; products: number; createdBy: string; updatedBy: string; createdAt: string; updatedAt: string }
const SOURCE: Record<UnitName['source'], string> = { seed: 'Khởi tạo', auto: 'Tự thêm khi khai mặt hàng', manual: 'Thêm tay' };
const dt = (s: string) => dateTime(s);

/** Tên ĐVT đang dùng — gợi ý khi khai ĐVT ở mặt hàng. */
export function useUnitNames() {
  return useQuery({ queryKey: ['unit-names'], queryFn: () => api.get<UnitName[]>('/api/v1/unit-names'), staleTime: 60_000 });
}

export function UnitNamesPage() {
  // [2026-12-15 10:21 AM Võ Hoàng] PHASE-047 — S047-38: nút "Mã lỗi" rời dòng tiêu đề (bị ẩn theo §3g) thành mục "Mã lỗi…" của Thêm ▾ (useMaLoi); người chỉ xem vẫn mở được (đóng góp)
  const maLoi = useMaLoi({ entity: 'unit', logEntity: 'unit-names', ten: 'đơn vị tính' });
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const [editing, setEditing] = useState<(Partial<UnitName> & { isNew?: boolean }) | null>(null);
  const [nhapExcel, setNhapExcel] = useState(false);
  const nb = useNutBang();
  const q = useUnitNames();
  const rows = q.data ?? [];
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Nhân bản / Xoá thành việc trên dòng đã tích; Xoá hết = tích ô tiêu đề rồi Xoá; Thùng rác = Bộ lọc "Đã xoá" (đóng góp)
  const ch = useChonDong(rows, (u) => u.id);
  const tr = useThungRacDanhSach('unit-names', 'Đơn vị tính');
  const bl = useBoLoc({ xem: tr.xem }, (v) => { tr.setXem(v.xem); ch.boChon(); }, { xem: 'dung' as const });
  const mot = ch.so === 1 ? ch.daChon[0]! : null;

  return (
    <>
      <PageHeader title="Danh mục đơn vị tính" code="DM15" helpKey="danh-muc-dvt"
        subtitle="Tên ĐVT dùng chung (Hộp, Lốc, Lốc_4, Thùng…) — chỉ là tên, tỉ lệ quy đổi khai ở từng mặt hàng; khai ĐVT mới ở mặt hàng thì tự thêm vào đây" />
      {maLoi.hop}
      <div className="card">
        {/* [2026-11-16 kiennt] bỏ thẻ Tất cả / Đang có mặt hàng dùng / Chưa dùng: luôn hiện tất cả, lọc ở cột Số mặt hàng dùng (đóng góp) */}
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm · Làm mới · Nhập Excel · Xuất Excel · In · Bộ lọc (Đang dùng / Đã xoá) · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan="danh-muc-dvt"
          them={{ chinh: { key: 'them', label: 'Thêm đơn vị tính', onClick: () => setEditing({ isNew: true, isActive: true }) }, luaChon: [maLoi.luaChon] }}
          lamMoi={() => { void q.refetch(); void tr.refetch(); }}
          nhapExcel={() => setNhapExcel(true)}
          bang={nb}
          boLoc={bl.boLoc(<OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />)}
          chon={tr.dangXoa ? tr.chon : { so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('update')} title={qm_canWrite.lyDo('update') ?? (mot ? 'Mở để sửa' : 'Chọn đúng một dòng để sửa')} onClick={() => mot && setEditing(mot)}>Sửa</button>
            {/* [2026-11-18 01:40 PM kiennt] NT-DM-006 — nút Nhân bản (đóng góp) */}
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('create')} title={qm_canWrite.lyDo('create') ?? (mot ? 'Nhân bản: thêm mục mới chép thông tin dòng đang chọn (tên để trống)' : 'Chọn đúng một dòng để nhân bản')}
              onClick={() => mot && setEditing({ ...mot, id: undefined, name: '', products: 0, isNew: true, isActive: true })}>Nhân bản</button>
            {tr.nutXoa(ch.daChon.map((u) => ({ key: String(u.id), label: u.name })), ch.so === rows.length, ch.boChon)}
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {tr.dangXoa ? tr.luoi(nb) : q.isLoading ? <Loading /> : (
          <DataGrid
            gon
            columnsRef={nb.cot}
            storageKey="dm15-v2"
            exportName="don-vi-tinh"
            exportRef={nb.xuat}
            rows={rows}
            rowKey={(u) => u.id}
            onRowDoubleClick={(u) => setEditing(u)}
            rowClassName={(u) => (u.isActive ? '' : 'muted')}
            footerLabel={false}
            columns={[
              ch.cot,
              { key: 'name', header: 'Đơn vị tính', width: 160, bold: true },
              { key: 'products', header: 'Số mặt hàng dùng', type: 'number', width: 120 },
              { key: 'isActive', header: 'Đang dùng', type: 'check', width: 80 },
              // [2026-12-24 02:50 PM Võ Hoàng] NGHIEM-THU — NT-DM-033: cột tích Cho bán số lẻ (máy bán gõ tới 3 chữ số lẻ khi BH17 ⑦ bật Bán số lượng lẻ) (đóng góp)
              { key: 'allowDecimal', header: 'Cho bán số lẻ', type: 'check', width: 100 },
              // [2026-11-16 kiennt] mặc định: ĐVT, Số mặt hàng dùng, Đang dùng, Người sửa, Ngày sửa, Ghi chú; Nguồn, Người tạo, Ngày tạo bật ở nút Cột (đóng góp)
              { key: 'updatedBy', header: 'Người sửa', width: 150 },
              { key: 'updatedAt', header: 'Ngày sửa', width: 150, value: (u) => dt(u.updatedAt) },
              { key: 'note', header: 'Ghi chú', width: 260 },
              { key: 'source', header: 'Nguồn', width: 190, hidden: true, value: (u) => SOURCE[u.source] },
              { key: 'createdBy', header: 'Người tạo', width: 170, hidden: true },
              { key: 'createdAt', header: 'Ngày tạo', width: 150, hidden: true, value: (u) => dt(u.createdAt) },
            ] satisfies Column<UnitName>[]}
          />
        )}
      </div>
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('don-vi-tinh')!} onClose={() => setNhapExcel(false)} />}
      {editing && <UnitNameForm value={editing} canWrite={canWrite} onClose={() => setEditing(null)} />}
    </>
  );
}

function UnitNameForm({ value, canWrite, onClose }: { value: Partial<UnitName> & { isNew?: boolean }; canWrite: boolean; onClose: () => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const [v, setV] = useState(value);
  const set = (p: Partial<UnitName>) => setV((x) => ({ ...x, ...p }));
  const used = (value.products ?? 0) > 0;
  const name = (v.name ?? '').replace(/\s+/g, ' ').trim();
  const bad = !name ? 'Chưa nhập tên' : name.length > 32 ? 'Tối đa 32 ký tự' : !/^[\p{L}\p{N} _.\-/()+×]+$/u.test(name) ? 'Chỉ gồm chữ, số, khoảng trắng và _ - . / ( ) + ×' : '';
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: () => {
      // NT-DM-033: cờ Cho bán số lẻ đổi được cả khi ĐVT đã có mặt hàng dùng (không đổi tên).
      const body = { name, note: v.note ?? '', isActive: v.isActive !== false, allowDecimal: v.allowDecimal === true };
      return value.isNew ? api.post('/api/v1/unit-names', body) : api.patch(`/api/v1/unit-names/${value.id}`, used ? { note: body.note, isActive: body.isActive, allowDecimal: body.allowDecimal } : body);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['unit-names'] }); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} title={value.isNew ? 'Thêm đơn vị tính' : `Đơn vị tính ${value.name}`} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={save.isPending || Boolean(bad) || !canWrite} title={save.isPending ? t("bang:busy") : !canWrite ? t("bang:khoa.view_only") : bad ? bad : undefined} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <Field label="Tên đơn vị tính (*)" hint={used ? `Đang dùng ở ${value.products} mặt hàng — không đổi tên được (phiếu đã ghi theo tên này)` : bad || 'Ví dụ: Hộp, Lốc, Lốc_4, Thùng_24 — chỉ là tên, tỉ lệ khai ở mặt hàng'}>
        <input className="input" value={v.name ?? ''} maxLength={40} disabled={used} title={used ? t("bang:khoa.unit_in_use") : undefined} onChange={(e) => set({ name: e.target.value })} autoFocus={value.isNew} />
      </Field>
      <Field label="Trạng thái">
        <label className="checkbox" style={{ height: 34 }}><input type="checkbox" checked={v.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> Đang dùng (hiện trong gợi ý khi khai mặt hàng)</label>
      </Field>
      <Field label="Bán số lẻ" hint="Bán tới 3 chữ số lẻ, vd 0,155 Kg. Chỉ có tác dụng khi bật 'Bán số lượng lẻ' ở BH17 ⑦.">
        <label className="checkbox" style={{ height: 34 }}><input type="checkbox" checked={v.allowDecimal === true} onChange={(e) => set({ allowDecimal: e.target.checked })} /> Cho bán số lẻ</label>
      </Field>
      <Field label="Ghi chú" full><input className="input" value={v.note ?? ''} maxLength={300} onChange={(e) => set({ note: e.target.value })} placeholder="Ví dụ: lốc 4 hộp 110ml" /></Field>
      {!value.isNew && (
        <div className="full muted" style={{ fontSize: 12 }}>
          Nguồn: <b>{SOURCE[value.source!]}</b> · tạo bởi {value.createdBy || '—'} lúc {dt(value.createdAt!)} · sửa lần cuối {value.updatedBy || '—'} lúc {dt(value.updatedAt!)}
        </div>
      )}
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}
