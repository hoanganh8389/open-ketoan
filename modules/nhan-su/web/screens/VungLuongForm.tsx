/**
 * NSU09 — Danh mục vùng lương (PHASE-044 G14, NT-NS-002): doanh nghiệp tự đặt mã, tên nơi làm việc (vd "Nội thành Hà Nội") và gắn một vùng
 * pháp lý I–IV. Hồ sơ nhân viên (NSU02) chọn mục ở đây thì vùng lương của hồ sơ theo mục; sửa vùng pháp lý của mục → hồ sơ gắn mục đổi theo.
 * Mức lương tối thiểu từng vùng vẫn lấy ở thư viện tham số pháp lý. Mã không trùng (NS_VUNG_DUP), không đổi sau khi lập (NS_VUNG_CODE_FIXED);
 * ngừng dùng thay cho xoá.
 */
// [2026-12-17 12:10 PM khanhtd] PHASE-044 — G14 / NT-NS-002: danh sách + form danh mục vùng lương ở NSU09 (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { GIAI_THICH_VUNG, M, P, fieldErrors, focusFirst, type WageZone } from '../lib';

const VUNG = ['I', 'II', 'III', 'IV'] as const;

/** Chữ hiện khi rê chuột vào dấu ? cạnh nhãn ô (mỗi ý một dòng). */
const GIAI_THICH = {
  code: [
    'Mã doanh nghiệp tự đặt cho nơi làm việc, ví dụ HN-NT, HCM-Q1. Chữ, số, dấu chấm, gạch nối, gạch dưới, tối đa 32 ký tự; không trùng mã khác.',
    'Không đổi được sau khi lập — nhập sai thì bỏ tích "Còn dùng" và lập mục mới. Tệp Excel hồ sơ nhân viên dùng mã này ở cột "Mã vùng lương".',
  ],
  name: ['Tên dễ nhận ra khi chọn ở hồ sơ nhân viên, ví dụ "Nội thành Hà Nội", "Khu công nghiệp B". Tối đa 200 ký tự.'],
  legalRegion: [
    'Vùng lương tối thiểu theo nghị định của địa bàn này. Hồ sơ chọn mục thì vùng lương của hồ sơ lấy theo đây.',
    'Sửa vùng ở đây → mọi hồ sơ đang gắn mục đổi theo ngay (báo số hồ sơ đổi). Bảng lương đã tính giữ số cũ; hợp đồng kiểm lại mức tối thiểu khi lưu / duyệt lần sau.',
    GIAI_THICH_VUNG,
  ],
  note: ['Ghi chú nội bộ, ví dụ căn cứ nghị định, danh sách xã / phường. Tối đa 500 ký tự.'],
};

export function VungLuongForm({ zone, list, onClose, onDone }: { zone: WageZone | null; list: WageZone[]; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [v, setV] = useState({ code: zone?.code ?? '', name: zone?.name ?? '', legalRegion: zone?.legalRegion ?? 1, note: zone?.note ?? '', isActive: zone?.isActive ?? true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v, val: string | number | boolean) => setV((s) => ({ ...s, [k]: val }));

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(v.code)) e.code = 'Mã vùng: chữ, số, . _ - (tối đa 32)';
    else if (!zone && list.some((z) => z.code.toLowerCase() === v.code.toLowerCase())) e.code = `Mã ${v.code} đã có`;
    if (!v.name.trim()) e.name = 'Nhập tên vùng';
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<WageZone & { synced: number }>(`${M}/vung-luong`, {
        ...(zone ? { id: zone.id, rowVersion: zone.rowVersion } : {}), code: v.code, name: v.name.trim(), legalRegion: v.legalRegion, note: v.note.trim(), isActive: v.isActive,
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Đã lưu vùng ${r.code} (vùng ${VUNG[r.legalRegion - 1]})${r.synced ? ` — ${r.synced} hồ sơ đổi vùng lương theo` : ''}`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  return (
    <Modal title={zone ? `Sửa vùng lương ${zone.code}` : 'Thêm vùng lương'} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu vùng lương">Lưu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="code"><Field label="Mã vùng (bắt buộc, không đổi sau khi lập)" hint={GIAI_THICH.code.join('\n')}>
            <input className={`input${errs.code ? ' o-loi' : ''}`} value={v.code} disabled={!!zone} title="Mã vùng doanh nghiệp tự đặt" onChange={(e) => set('code', e.target.value)} />
          </Field>{box('code')}</div>
          <div data-field="name"><Field label="Tên (bắt buộc)" hint={GIAI_THICH.name.join('\n')}>
            <input className={`input${errs.name ? ' o-loi' : ''}`} value={v.name} title="Ví dụ: Nội thành Hà Nội" onChange={(e) => set('name', e.target.value)} />
          </Field>{box('name')}</div>
          <div data-field="legalRegion"><Field label="Vùng pháp lý" hint={GIAI_THICH.legalRegion.join('\n')}>
            <select className={`input${errs.legalRegion ? ' o-loi' : ''}`} value={v.legalRegion} title="Vùng lương tối thiểu theo nghị định" onChange={(e) => set('legalRegion', Number(e.target.value))}>
              {VUNG.map((x, k) => <option key={x} value={k + 1}>Vùng {x}</option>)}
            </select>
          </Field>{box('legalRegion')}</div>
          <div data-field="note"><Field label="Ghi chú" hint={GIAI_THICH.note.join('\n')}>
            <input className="input" value={v.note} title="Ghi chú" onChange={(e) => set('note', e.target.value)} />
          </Field></div>
        </div>
        {zone && zone.employees > 0 && zone.legalRegion !== v.legalRegion && (
          <div className="alert alert-warn" role="note">Đổi vùng pháp lý: {zone.employees} hồ sơ đang gắn mục này sẽ đổi sang vùng {VUNG[v.legalRegion - 1]}.</div>
        )}
        <label title="Mục ngừng dùng không chọn được cho hồ sơ mới; hồ sơ đã gắn giữ nguyên"><input type="checkbox" checked={v.isActive} onChange={(e) => set('isActive', e.target.checked)} /> Còn dùng</label>
      </div>
    </Modal>
  );
}

/** Khối "Danh mục vùng lương" trên NSU09 (quyền ghi nhan-su:setting-update). */
export function VungLuongPanel() {
  const api = useApi();
  const can = useCan();
  const q = useQuery({ queryKey: ['nhan-su', 'vung-luong'], queryFn: () => api.get<{ items: WageZone[] }>(`${M}/vung-luong`) });
  const [edit, setEdit] = useState<WageZone | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const writable = can(P.cdSua);
  return (
    <div className="card card-body" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h3 style={{ marginTop: 0 }}>Danh mục vùng lương</h3>
        {writable && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEdit('new')} title="Thêm nơi làm việc và vùng pháp lý">+ Thêm vùng</button>}
      </div>
      <div className="muted" style={{ marginBottom: 8 }}>
        Đặt tên nơi làm việc của doanh nghiệp và gắn vùng lương tối thiểu I–IV. Hồ sơ nhân viên chọn mục ở đây thì vùng lương tự theo; mức tiền từng vùng lấy ở thư viện tham số pháp lý.
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <DataGrid<WageZone> gon rows={q.data?.items ?? []} rowKey={(z) => z.id} storageKey="nhan-su-vung-luong" exportName="vung-luong"
        emptyText="Chưa khai vùng lương — hồ sơ chọn vùng I–IV trực tiếp." onRowDoubleClick={writable ? (z) => setEdit(z) : undefined}
        columns={[
          { key: 'code', header: 'Mã vùng', type: 'code', width: 130 },
          { key: 'name', header: 'Tên', width: 220 },
          { key: 'legalRegion', header: 'Vùng pháp lý', width: 110, value: (z) => `Vùng ${VUNG[z.legalRegion - 1]}` },
          { key: 'employees', header: 'Số hồ sơ', type: 'number', width: 100 },
          { key: 'active', header: 'Trạng thái', width: 110, value: (z) => (z.isActive ? 'Đang dùng' : 'Ngừng dùng') },
        ]} />
      {edit && q.data && <VungLuongForm zone={edit === 'new' ? null : edit} list={q.data.items} onClose={() => setEdit(null)} onDone={setNotice} />}
    </div>
  );
}
