// [2026-11-13 Nguyễn Văn Thủy] Danh mục Loại kho (DM18) + nghiệp vụ dùng loại kho nào theo thứ tự ưu tiên (0128) (đóng góp)
// [2026-11-13 Nguyễn Văn Thủy] gọn lại: bỏ cột Được bán / Thuộc sở hữu / Theo dõi hạn dùng / Theo dõi; Xoá vào Thùng rác (0133); nghiệp vụ hiện bằng chữ, sửa trong hộp thoại (đóng góp)
/**
 * Màn là danh sách loại kho; phần Nghiệp vụ nằm trong ngăn Hướng dẫn của màn.
 *   - Loại kho: mã, tên, công dụng, đầu số TK kho, số kho. Thêm / Sửa / Xoá — Xoá chuyển vào Thùng rác (vẫn lưu trong CSDL);
 *     trong Thùng rác: Khôi phục hoặc Xoá vĩnh viễn. Chứng từ đã ghi với kho thuộc loại đó giữ nguyên.
 *   - Nghiệp vụ: mỗi nghiệp vụ một dòng chữ "Tự chọn: … · Dùng được thêm: …"; bấm Sửa để tích loại dùng được, chọn loại tự chọn.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMaTrung } from '@/lib/maTrung';
import { api, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach + cột tích chọn thay CatalogToolbar; Thùng rác vào Bộ lọc; Nghiệp vụ dùng loại kho ở mũi tên Thêm (đóng góp)
import { BangNho, LineGrid, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { nhapLoai } from '@/lib/nhapExcel';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { AccountPicker, useAccountList } from '@/components/pickers';
import { dateTime } from '@/lib/format';

export interface WarehouseType { code: string; name: string; purpose: string; canSell: boolean; owned: boolean; trackExpiry: boolean; accountPrefix: string; accountName?: string | null; accountPosting?: boolean; isSystem: boolean; isActive: boolean; sortOrder: number; warehouses: number; activeWarehouses: number }
export interface WarehouseOp { op: string; label: string; area: string; typeCodes: string[] }
interface TrashRow { code: string; name: string; purpose: string; accountPrefix: string; deletedAt: string | null; deletedBy: string }

export function useWarehouseTypes() {
  return useQuery({ queryKey: ['warehouse-types'], queryFn: () => api.get<{ types: WarehouseType[]; ops: WarehouseOp[] }>('/api/v1/warehouse-types'), staleTime: 60_000 });
}
const useTrash = () => useQuery({ queryKey: ['warehouse-types', 'trash'], queryFn: () => api.get<TrashRow[]>('/api/v1/warehouse-types/trash') });

export function WarehouseTypesPage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const canPurge = can('settings:write');
  const q = useWarehouseTypes();
  const trash = useTrash();
  const nb = useNutBang();
  const [editing, setEditing] = useState<(Partial<WarehouseType> & { isNew?: boolean }) | null>(null);
  const [nhapExcel, setNhapExcel] = useState(false);
  const [moNghiepVu, setMoNghiepVu] = useState(false);
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thùng rác = Bộ lọc "Đã xoá"; Sửa / Nhân bản / Xoá / Khôi phục / Xoá vĩnh viễn là việc trên dòng đã tích (đóng góp)
  const [xem, setXem] = useState<'dung' | 'xoa'>('dung');
  const types = q.data?.types ?? [];
  const racRows = trash.data ?? [];
  const ch = useChonDong(types, (t) => t.code);
  const chRac = useChonDong(racRows, (r) => r.code);
  const bl = useBoLoc({ xem }, (v) => { setXem(v.xem); ch.boChon(); chRac.boChon(); }, { xem: 'dung' as 'dung' | 'xoa' });
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const xong = () => { ch.boChon(); chRac.boChon(); void qc.invalidateQueries({ queryKey: ['warehouse-types'] }); };
  const del = useMutation({ mutationFn: async (codes: string[]) => { for (const code of codes) await api.delete(`/api/v1/warehouse-types/${encodeURIComponent(code)}`); }, onSettled: xong });
  const restore = useMutation({ mutationFn: async (codes: string[]) => { for (const code of codes) await api.post(`/api/v1/warehouse-types/${encodeURIComponent(code)}/restore`, {}); }, onSettled: xong });
  const purge = useMutation({ mutationFn: async (codes: string[]) => { for (const code of codes) await api.delete(`/api/v1/warehouse-types/${encodeURIComponent(code)}/permanent`); }, onSettled: xong });
  const busy = del.isPending || restore.isPending || purge.isPending;
  const err = del.error ?? restore.error ?? purge.error;
  const ten = (ds: { code: string; name: string }[]) => (ds.length === 1 ? `${ds[0]!.code} - ${ds[0]!.name}` : `${ds.length} loại kho đã chọn`);
  const cotRac: Column<TrashRow>[] = [
    chRac.cot,
    { key: 'code', header: 'Mã', type: 'code', width: 90 },
    { key: 'name', header: 'Tên loại kho', width: 240 },
    { key: 'purpose', header: 'Công dụng', width: 300 },
    { key: 'deletedAt', header: 'Xoá lúc', width: 150, value: (r) => (r.deletedAt ? dateTime(r.deletedAt) : '') },
    { key: 'deletedBy', header: 'Người xoá', width: 140 },
  ];
  return (
    <>
      {/* [2026-11-16 kiennt] bỏ hai thẻ: màn chỉ còn danh sách loại kho; Nghiệp vụ dùng loại kho chuyển vào ngăn Hướng dẫn; nút theo bố cục danh mục (đóng góp) */}
      <PageHeader title="Loại kho" code="DM18" subtitle="Mỗi kho thuộc một loại; chứng từ tự chọn kho theo loại của nghiệp vụ" helpKey="loai-kho"
        helpExtra={q.data && (
          <section className="help-extra">
            <h3>Nghiệp vụ dùng loại kho</h3>
            <p className="muted">Nghiệp vụ nào dùng loại kho nào; loại tự chọn được điền sẵn trên chứng từ. Bấm đúp một dòng để sửa.</p>
            <NghiepVu types={types} ops={q.data.ops} canWrite={canWrite} />
          </section>
        )} />
      <div className="card">
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm ▾ (Nghiệp vụ dùng loại kho) · Làm mới · Nhập Excel · Xuất Excel · In · Bộ lọc (Đang dùng / Đã xoá) · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan="loai-kho"
          them={{
            chinh: { key: 'them', label: 'Thêm loại kho', nut: 'update', onClick: () => setEditing({ isNew: true }) },
            luaChon: q.data ? [{ key: 'nghiep-vu', label: 'Nghiệp vụ dùng loại kho…', onClick: () => setMoNghiepVu(true) }] : [],
          }}
          lamMoi={() => { void q.refetch(); void trash.refetch(); }}
          // [2026-11-18 10:40 AM kiennt] NT-DM-005 — nút Nhập Excel (khứ hồi với tệp Xuất) (đóng góp)
          nhapExcel={() => setNhapExcel(true)}
          bang={nb}
          boLoc={bl.boLoc(<div className="field"><label>Xem</label>
            <select className="select input" value={bl.nhap.xem} onChange={(e) => bl.dat('xem', e.target.value as 'dung' | 'xoa')}>
              <option value="dung">Đang dùng</option><option value="xoa">Đã xoá (thùng rác){racRows.length ? ` — ${racRows.length}` : ''}</option>
            </select></div>)}
          chon={xem === 'xoa' ? { so: chRac.so, boChon: chRac.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!canWrite || busy} title={!canWrite ? 'Cần quyền sửa danh mục' : 'Đưa loại kho về danh sách đang dùng'}
              onClick={() => { if (chRac.so === 1 || window.confirm(`Khôi phục ${chRac.so} loại kho đã chọn?`)) restore.mutate(chRac.daChon.map((r) => r.code)); }}>Khôi phục</button>
            <button type="button" className="btn btn-sm" style={{ color: '#d92d20' }} disabled={!canPurge || busy} title={canPurge ? 'Bỏ hẳn khỏi dữ liệu' : 'Cần quyền quản trị'}
              onClick={() => { if (window.confirm(`Xoá vĩnh viễn loại kho ${ten(chRac.daChon)}? Không khôi phục được nữa.`)) purge.mutate(chRac.daChon.map((r) => r.code)); }}>Xoá vĩnh viễn</button>
          </> } : { so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('update')} title={qm_canWrite.lyDo('update') ?? (mot ? 'Mở để sửa' : 'Chọn đúng một dòng để sửa')} onClick={() => mot && setEditing(mot)}>Sửa</button>
            {/* [2026-11-18 01:40 PM kiennt] NT-DM-006 — nút Nhân bản (đóng góp) */}
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('create')} title={qm_canWrite.lyDo('create') ?? (mot ? 'Nhân bản: thêm mục mới chép thông tin dòng đang chọn (mã để trống)' : 'Chọn đúng một dòng để nhân bản')}
              onClick={() => mot && setEditing({ ...mot, code: '', isNew: true, isSystem: false })}>Nhân bản</button>
            <button type="button" className="btn btn-sm" style={{ color: '#d92d20' }} disabled={!canWrite || busy} title="Chuyển loại kho đã chọn vào Thùng rác — vẫn lưu trong dữ liệu, khôi phục được"
              onClick={() => { if (window.confirm(`Xoá loại kho ${ten(ch.daChon)}?\nLoại kho chuyển vào Thùng rác (vẫn lưu, khôi phục được). Chứng từ đã ghi giữ nguyên.`)) del.mutate(ch.daChon.map((t) => t.code)); }}>Xoá</button>
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : err ? errorText(err) : null} />
        {xem === 'xoa' ? (trash.isLoading ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="dm18-thung-rac" exportName="loai-kho-thung-rac" rows={racRows} rowKey={(r) => r.code} columns={cotRac} footerLabel={false} emptyText="Thùng rác trống." />
        )) : q.isLoading ? <Loading /> : (
          <DataGrid gon columnsRef={nb.cot}
            storageKey="dm18-v2" exportName="loai-kho" exportRef={nb.xuat} rows={types} rowKey={(t) => t.code}
            onRowDoubleClick={(t) => canWrite && setEditing(t)} footerLabel={false}
            columns={[
              ch.cot,
              { key: 'code', header: 'Mã', type: 'code', width: 90 },
              { key: 'name', header: 'Tên loại kho', width: 240 },
              { key: 'purpose', header: 'Công dụng', width: 340 },
              // [2026-11-13 Nguyễn Văn Thủy] TK kho của loại = TK ghi sổ của mọi bút toán vào kho thuộc loại; TK tổng hợp thì báo đỏ, đang dùng TK ngầm định (đóng góp)
              { key: 'accountPrefix', header: 'Tài khoản hạch toán', type: 'code', width: 150, title: 'Tài khoản kho của loại: mọi bút toán nhập, xuất, giá vốn ở kho thuộc loại này ghi vào tài khoản này (ưu tiên hơn TK kho của Tài khoản ngầm định). Trống = theo Tài khoản ngầm định',
                render: (t) => t.owned === false && !t.accountPrefix ? <span className="muted" title="Hàng nhận giữ hộ không thuộc sở hữu — không ghi sổ kho">không ghi sổ</span>
                  : t.owned === false ? <span className="mono" style={{ color: 'var(--bad, #c62828)' }} title="Hàng nhận giữ hộ không ghi sổ kho — mở Sửa, bấm Bỏ TK">{t.accountPrefix}</span>
                  : !t.accountPrefix ? <span className="muted">ngầm định</span>
                  : t.accountPosting ? <span className="mono" title={t.accountName ?? ''}>{t.accountPrefix}</span>
                  : <span className="mono" style={{ color: 'var(--bad, #c62828)' }} title={`${t.accountPrefix} là tài khoản tổng hợp, không ghi sổ được — bút toán đang dùng TK kho của Tài khoản ngầm định. Sửa loại kho, chọn tài khoản chi tiết.`}>{t.accountPrefix} ⚠</span> },
              { key: 'activeWarehouses', header: 'Số kho', type: 'number', width: 80, title: 'Số kho đang dùng thuộc loại này' },
            ]}
          />
        )}
      </div>
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('loai-kho')!} onClose={() => setNhapExcel(false)} />}
      {moNghiepVu && q.data && (
        <Modal wide title="Nghiệp vụ dùng loại kho" onClose={() => setMoNghiepVu(false)} footer={<button className="btn" onClick={() => setMoNghiepVu(false)}>Đóng</button>}>
          <p className="muted full">Nghiệp vụ nào dùng loại kho nào; loại tự chọn được điền sẵn trên chứng từ. Bấm đúp một dòng để sửa.</p>
          <div className="full"><NghiepVu types={types} ops={q.data.ops} canWrite={canWrite} /></div>
        </Modal>
      )}
      {editing && <LoaiKhoForm value={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Form loại kho — dùng cả ở ô Loại kho của form kho (nút + thêm nhanh). onSaved: mã vừa ghi. */
export function LoaiKhoForm({ value, onClose, onSaved }: { value: Partial<WarehouseType> & { isNew?: boolean }; onClose: () => void; onSaved?: (code: string) => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState(value);
  const set = (p: Partial<WarehouseType>) => setV((x) => ({ ...x, ...p }));
  // [2026-11-16 kiennt] loại đã có mở ở chế độ xem (bấm Sửa mới sửa), ghi xong quay về xem — như các màn danh mục khác (đóng góp)
  const viewAgain = useViewAgain();
  // [2026-11-16 kiennt] TK kho phải là tài khoản cấp cuối (chi tiết, không có TK con) — cả khi gõ tay hoặc loại cũ đang để TK tổng hợp (đóng góp)
  const accounts = useAccountList().data ?? [];
  const tk = (v.accountPrefix ?? '').trim();
  const giuHo = !value.isNew && value.owned === false;
  const tkLoi = !tk || !accounts.length ? ''
    : !accounts.some((a) => a.code === tk) ? `Không có tài khoản ${tk} trong hệ thống tài khoản`
    : !accounts.find((a) => a.code === tk)!.isPosting || accounts.some((a) => a.code !== tk && a.code.startsWith(tk)) ? `${tk} là tài khoản tổng hợp — chọn tài khoản chi tiết cấp cuối (vd ${accounts.find((a) => a.code !== tk && a.code.startsWith(tk) && a.isPosting)?.code ?? `${tk}1`})`
    : '';
  // [2026-11-17 07:27 PM kiennt] NT-DM-002 L01 — thêm mới trùng mã (cả mã trong thùng rác) thì báo, khoá Ghi; trước đây PUT ghi đè loại kho cũ (đóng góp)
  const maTrung = useMaTrung({ isNew: value.isNew, code: v.code, list: useWarehouseTypes().data?.types, trash: (useTrash().data ?? []).map((x) => ({ code: x.code, name: x.name })) });
  const save = useMutation({
    // Các công tắc không còn hiện trên màn: giữ nguyên giá trị đang có; loại mới mặc định hàng của mình, bán được, theo dõi hạn dùng.
    mutationFn: () => api.put(`/api/v1/warehouse-types/${encodeURIComponent((v.code ?? '').trim().toUpperCase())}`, {
      name: v.name ?? '', purpose: v.purpose ?? '', canSell: value.isNew ? true : Boolean(value.canSell), owned: value.isNew ? true : value.owned !== false,
      trackExpiry: value.isNew ? true : Boolean(value.trackExpiry), accountPrefix: v.accountPrefix ?? '', isActive: true,
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['warehouse-types'] }); void qc.invalidateQueries({ queryKey: ['warehouses'] }); onSaved?.((v.code ?? '').trim().toUpperCase()); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} title={value.isNew ? 'Thêm loại kho' : `Loại kho ${value.code} - ${value.name ?? ''}`} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={save.isPending || !v.code?.trim() || !v.name?.trim() || Boolean(tkLoi) || Boolean(maTrung) || (giuHo && Boolean(tk))} title={maTrung || (giuHo && tk ? 'Hàng nhận giữ hộ không ghi sổ kho — bấm Bỏ TK rồi Ghi' : undefined)} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <Field label="Mã (*)" tip={value.isSystem ? 'Loại gốc — không đổi mã' : 'Chữ in hoa / số, 2–12 ký tự'} error={maTrung || null}>
        <input className="input mono" maxLength={12} value={v.code ?? ''} disabled={!value.isNew} title={value.isNew ? undefined : 'Mã loại kho không đổi sau khi tạo (kho, chứng từ đã dùng mã này) — cần mã khác thì tạo loại mới'} autoFocus onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} />
      </Field>
      <Field label="Tên loại kho (*)"><input className="input" value={v.name ?? ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Công dụng" full><input className="input" value={v.purpose ?? ''} onChange={(e) => set({ purpose: e.target.value })} /></Field>
      {/* [2026-11-20 kiennt] NT-DM-014 L2 — loại không thuộc sở hữu (hàng nhận giữ hộ): khoá ô TK; lỡ có TK thì cảnh báo + nút Bỏ TK (đóng góp) */}
      {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
      {giuHo && tk && (
        <div className="alert alert-bad full">
          Hàng nhận giữ hộ không thuộc sở hữu — không ghi sổ kho, để trống Tài khoản hạch toán.
          {' '}Loại này đang có TK <b className="mono">{tk}</b>: <button type="button" className="btn btn-xs" onClick={() => set({ accountPrefix: '' })}>Bỏ TK</button> rồi Ghi.
        </div>
      )}
      <Field label="Tài khoản hạch toán" tip="Mọi bút toán nhập, xuất, giá vốn ở kho thuộc loại này ghi vào tài khoản này, ưu tiên hơn TK kho của Tài khoản ngầm định. Chỉ chọn tài khoản chi tiết. Trống = theo Tài khoản ngầm định">
        {giuHo
          ? <input className="input mono" value={tk} disabled placeholder="Không ghi sổ kho" title="Hàng nhận giữ hộ không thuộc sở hữu — không ghi sổ kho, không chọn tài khoản" />
          : <AccountPicker postingOnly value={v.accountPrefix ?? ''} placeholder="Trống = ngầm định" onChange={(c) => set({ accountPrefix: c })} />}
      </Field>
      {tkLoi && <div className="alert alert-bad full">{tkLoi}</div>}
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}

/** Mỗi nghiệp vụ một dòng chữ: Tự chọn · Dùng được thêm; bấm Sửa để chỉnh trong hộp thoại. */
function NghiepVu({ types, ops, canWrite }: { types: WarehouseType[]; ops: WarehouseOp[]; canWrite: boolean }) {
  const [edit, setEdit] = useState<WarehouseOp | null>(null);
  const name = (c: string) => types.find((t) => t.code === c)?.name ?? c;
  return (
    <div style={{ padding: 8 }}>
      {/* // [2026-12-14 11:45 PM Võ Hoàng] PHASE-047 — S047-29: bảng thô → bảng chung; nhấp đúp dòng = Sửa như cũ (đóng góp) */}
      <BangNho rows={ops} rowKey={(o) => o.op} onRowDoubleClick={canWrite ? (o) => setEdit(o) : undefined} columns={[
        { key: 'area', header: 'Phân hệ', width: 90, className: 'muted', value: (o) => o.area },
        { key: 'label', header: 'Nghiệp vụ', width: 220, value: (o) => o.label },
        { key: 'first', header: 'Tự chọn kho loại', title: 'Chứng từ của nghiệp vụ tự điền kho thuộc loại này', width: 260, value: (o) => (o.typeCodes[0] ? name(o.typeCodes[0]) : 'mọi loại'), render: (o) => (o.typeCodes[0] ? <b>{name(o.typeCodes[0])}</b> : <span className="muted">mọi loại</span>) },
        { key: 'more', header: 'Dùng được thêm', title: 'Các loại kho khác chọn được trên chứng từ; kho loại khác thì không chọn được', value: (o) => o.typeCodes.slice(1).map(name).join(', '), render: (o) => (o.typeCodes.length > 1 ? o.typeCodes.slice(1).map(name).join(', ') : <span className="muted">—</span>) },
        { key: 'act', header: '', width: 70, noSort: true, noFilter: true, noExport: true, render: (o) => (canWrite ? <button className="btn btn-sm" onClick={() => setEdit(o)}>Sửa</button> : null) },
      ]} />
      {edit && <NghiepVuForm op={edit} types={types} onClose={() => setEdit(null)} />}
    </div>
  );
}

// [2026-12-15 12:15 AM Võ Hoàng] PHASE-047 S047-30 — trả 3 nợ SC-UI-1 của tệp: nút / ô bị khoá ghi lý do và cách gỡ (R-BLOCK-1) (đóng góp)
/** Một dòng của bảng chọn loại kho cho nghiệp vụ (S047-30). */
interface DongLoai { code: string; name: string; dung: boolean }

function NghiepVuForm({ op, types, onClose }: { op: WarehouseOp; types: WarehouseType[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [on, setOn] = useState<string[]>(op.typeCodes);
  const [first, setFirst] = useState(op.typeCodes[0] ?? '');
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/warehouse-types/ops/${op.op}`, { typeCodes: [first, ...on.filter((c) => c !== first)].filter((c) => on.includes(c)) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['warehouse-types'] }); onClose(); },
  });
  const toggle = (c: string, x: boolean) => {
    const next = x ? [...on, c] : on.filter((y) => y !== c);
    setOn(next);
    if (!x && first === c) setFirst(next[0] ?? '');
    if (x && !first) setFirst(c);
  };
  return (
    <Modal title={`${op.label} — loại kho dùng được`} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={save.isPending || !on.length || !first} title={save.isPending ? 'Đang ghi…' : !on.length ? 'Tích ít nhất một loại kho dùng được' : !first ? 'Chấm Tự chọn cho một loại kho đã tích' : undefined} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <div className="muted full" style={{ fontSize: 12.5 }}>Tích các loại kho chọn được trên chứng từ; chấm <b>Tự chọn</b> cho loại được điền sẵn.</div>
      {/* [2026-12-14 11:52 PM Võ Hoàng] PHASE-047 S047-30 — bảng chọn loại kho vẽ bằng LineGrid của lõi (Tab / Enter đi ô, nhãn ô cho trình đọc màn hình); dòng cố định theo danh mục loại kho, không thêm / bớt (đóng góp) */}
      <div className="full">
        <LineGrid<DongLoai>
          name="types"
          label="Loại kho dùng được"
          lines={types.map((t) => ({ code: t.code, name: t.name, dung: on.includes(t.code) }))}
          rowKey={(l) => l.code}
          canRemove={false}
          onChange={(next) => next.forEach((l) => { if (l.dung !== on.includes(l.code)) toggle(l.code, l.dung); })}
          columns={[
            { key: 'dung', header: 'Dùng được', type: 'check', width: 90 },
            { key: 'tuChon', header: 'Tự chọn', width: 80, readOnly: (l) => !l.dung,
              value: (l) => (first === l.code ? '●' : ''),
              edit: ({ line, inputProps }) => <input type="radio" name="tu-chon" checked={first === line.code} onChange={() => setFirst(line.code)} {...inputProps} /> },
            { key: 'name', header: 'Loại kho', value: (l) => `${l.code} ${l.name}` },
          ]}
        />
      </div>
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}
