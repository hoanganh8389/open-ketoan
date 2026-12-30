/**
 * NSU09 — Đơn vị BHXH (PHASE-044 G05): danh sách mã đơn vị BHXH (mỗi tỉnh một mã), cơ quan nhận, các chi nhánh nộp chung; form thêm / sửa.
 * Một chi nhánh thuộc tối đa một đơn vị (NS_BH_BRANCH_TAKEN); mã đơn vị không trùng (NS_BH_UNIT_DUP), không đổi sau khi lập; cơ quan nhận phải
 * có sẵn ở danh mục đối tượng (NS_CHI_REMIT_UNKNOWN). Ngừng dùng thay cho xoá. Nộp BH theo đơn vị ở NSU17.
 */
// [2026-12-16 03:28 PM khanhtd] PHASE-044 — G05 (S044-18): danh sách + form đơn vị BHXH ở NSU09 (đóng góp)
// [2026-12-17 08:42 AM khanhtd] PHASE-044 — dấu ?: giải thích đủ từng ô của form (dùng làm gì, điền thế nào, ảnh hưởng tới đâu) (đóng góp)
// [2026-12-21 09:07 AM khanhtd] PHASE-044 — ô sai tô đỏ, câu lỗi chữ đỏ: dùng lớp chuẩn o-loi / o-loi-chu của khung (lớp cũ không có kiểu nên không hiện) (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, P, fieldErrors, focusFirst, type InsUnit } from '../lib';

type UnitList = { items: InsUnit[]; branches: { code: string; name: string }[]; freeBranches: string[] };

/** Chữ hiện khi rê chuột vào dấu ? cạnh nhãn ô (mỗi ý một dòng). */
const GIAI_THICH = {
  code: [
    'Mã đơn vị do cơ quan BHXH cấp; mỗi tỉnh một mã, các chi nhánh cùng tỉnh nộp chung mã này.',
    'Chỉ gồm chữ, số, dấu chấm, gạch nối, gạch dưới, tối đa 32 ký tự; không trùng mã đơn vị khác.',
    'Không đổi được sau khi lập — nhập sai thì bỏ tích "Còn dùng" và lập đơn vị mới.',
  ],
  name: ['Tên để nhận ra đơn vị trên danh sách và màn Nộp BH theo đơn vị (NSU17), ví dụ "BHXH tỉnh A". Tối đa 200 ký tự.'],
  province: ['Tỉnh / thành của đơn vị BHXH, để biết mã này dùng cho chi nhánh ở đâu. Tối đa 100 ký tự.', 'Tờ khai 05/KK-TNCN lấy tỉnh này làm tỉnh của các chi nhánh thuộc đơn vị: khác tỉnh trụ sở (NSU09) thì thuế của chi nhánh kê ở phụ lục phân bổ 05-1/PBT.'],
  taxAuthority: ['Cơ quan thuế quản lý của tỉnh này (vd Chi cục Thuế khu vực …), in trên phụ lục 05-1/PBT-KK-TNCN cho chi nhánh khác tỉnh trụ sở.', 'Trống thì phụ lục để trống cột này (điền tay khi nộp). Tối đa 200 ký tự.'],
  partnerCode: [
    'Mã đối tượng của cơ quan BHXH nhận tiền; phải có sẵn và đang dùng ở danh mục đối tượng (màn này không tự thêm).',
    'Phiếu nộp BH theo đơn vị (NSU17) ghi đối tượng này lên các dòng nộp BHXH, BHYT, BHTN trong sổ.',
    'Đổi mã chỉ áp cho phiếu nộp lập sau; phiếu đã nộp giữ đối tượng cũ.',
  ],
  branchCodes: [
    'Tích các chi nhánh nộp BH chung mã đơn vị này. Một chi nhánh chỉ thuộc một đơn vị — chi nhánh của đơn vị khác hiện mờ, không chọn được.',
    'Chi nhánh đã thuộc đơn vị thì BHXH, BHYT, BHTN nộp gộp ở NSU17, không nộp lẻ theo bảng ở NSU05; KPCĐ, thuế TNCN vẫn nộp ở NSU05.',
    'Bỏ tích một chi nhánh đã có phiếu nộp gộp còn hiệu lực của đơn vị này thì bị chặn — huỷ phiếu trước.',
  ],
  note: ['Ghi chú nội bộ, tối đa 500 ký tự; không ảnh hưởng việc nộp.'],
};

export function DonViBhxhForm({ unit, list, onClose, onDone }: { unit: InsUnit | null; list: UnitList; onClose: () => void; onDone: (msg: string) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [v, setV] = useState({
    code: unit?.code ?? '', name: unit?.name ?? '', province: unit?.province ?? '', partnerCode: unit?.partnerCode ?? '', note: unit?.note ?? '', isActive: unit?.isActive ?? true, taxAuthority: unit?.taxAuthority ?? '',
  });
  const [picked, setPicked] = useState<string[]>(unit?.branchCodes ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v, val: string | boolean) => setV((s) => ({ ...s, [k]: val }));
  // Chi nhánh của đơn vị khác: hiện để biết, không chọn được (một chi nhánh một đơn vị).
  const owner = new Map(list.items.filter((u) => u.id !== unit?.id).flatMap((u) => u.branchCodes.map((b) => [b, u.code] as const)));

  function precheck() {
    const e: Record<string, string> = {};
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(v.code)) e.code = 'Mã đơn vị: chữ, số, . _ - (tối đa 32)';
    else if (!unit && list.items.some((u) => u.code.toLowerCase() === v.code.toLowerCase())) e.code = `Mã ${v.code} đã có`;
    if (!v.name.trim()) e.name = 'Nhập tên đơn vị';
    if (!v.province.trim()) e.province = 'Nhập tỉnh / thành';
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(v.partnerCode.trim())) e.partnerCode = 'Nhập mã đối tượng của cơ quan BHXH nhận tiền';
    return e;
  }
  async function save() {
    const pre = precheck();
    setErrs(pre); setError(null);
    if (Object.keys(pre).length) { focusFirst(pre); return; }
    setBusy(true);
    try {
      const r = await api.post<InsUnit>(`${M}/don-vi-bhxh`, {
        ...(unit ? { id: unit.id, rowVersion: unit.rowVersion } : {}), code: v.code, name: v.name.trim(), province: v.province.trim(),
        partnerCode: v.partnerCode.trim(), note: v.note.trim(), isActive: v.isActive, branchCodes: picked, taxAuthority: v.taxAuthority.trim(),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onDone(`Đã lưu đơn vị BHXH ${r.code} (${r.branchCodes.length} chi nhánh)`);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  const box = (f: string) => errs[f] && <div className="o-loi-chu" role="alert">{errs[f]}</div>;
  const inp = (k: 'code' | 'name' | 'province' | 'partnerCode' | 'note' | 'taxAuthority', label: string, title: string) => (
    <div data-field={k}><Field label={label} hint={GIAI_THICH[k].join('\n')}>
      <input className={`input${errs[k] ? ' o-loi' : ''}`} value={v[k]} disabled={k === 'code' && !!unit} title={title} onChange={(e) => set(k, e.target.value)} />
    </Field>{box(k)}</div>
  );
  return (
    <Modal title={unit ? `Sửa đơn vị BHXH ${unit.code}` : 'Thêm đơn vị BHXH'} onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu đơn vị BHXH">Lưu</button>
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10 }}>
        <ErrorBox error={error} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
          {inp('code', 'Mã đơn vị BHXH (bắt buộc, không đổi sau khi lập)', 'Mã đơn vị do cơ quan BHXH cấp')}
          {inp('name', 'Tên đơn vị (bắt buộc)', 'Ví dụ: BHXH tỉnh A')}
          {inp('province', 'Tỉnh / thành (bắt buộc)', 'Tỉnh của đơn vị')}
          {inp('partnerCode', 'Cơ quan nhận (mã đối tượng)', 'Mã đối tượng của cơ quan BHXH tỉnh — phải có sẵn ở danh mục đối tượng')}
          {inp('taxAuthority', 'Cơ quan thuế quản lý của tỉnh', 'In trên phụ lục 05-1/PBT-KK-TNCN cho chi nhánh khác tỉnh trụ sở')}
        </div>
        <div data-field="branchCodes">
          <Field label="Chi nhánh nộp chung mã đơn vị này" hint={GIAI_THICH.branchCodes.join('\n')}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 6 }}>
              {list.branches.map((b) => {
                const other = owner.get(b.code);
                return <label key={b.code} title={other ? `Đã thuộc đơn vị ${other}` : b.name} style={other ? { opacity: 0.55 } : undefined}>
                  <input type="checkbox" disabled={!!other} checked={picked.includes(b.code)}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, b.code] : p.filter((x) => x !== b.code)))} /> {b.code} · {b.name}{other ? ` (${other})` : ''}
                </label>;
              })}
            </div>
          </Field>{box('branchCodes')}
        </div>
        {inp('note', 'Ghi chú', 'Ghi chú')}
        <label title="Đơn vị ngừng dùng không nộp được nữa; phiếu nộp cũ giữ nguyên"><input type="checkbox" checked={v.isActive} onChange={(e) => set('isActive', e.target.checked)} /> Còn dùng</label>
      </div>
    </Modal>
  );
}

/** Khối "Đơn vị BHXH" trên NSU09: danh sách + nút thêm / sửa (quyền nhan-su:insurance-unit-update). */
export function DonViBhxhPanel() {
  const api = useApi();
  const can = useCan();
  const q = useQuery({ queryKey: ['nhan-su', 'don-vi-bhxh'], queryFn: () => api.get<UnitList>(`${M}/don-vi-bhxh`) });
  const [edit, setEdit] = useState<InsUnit | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const writable = can(P.dvBhSua);
  const free = q.data?.freeBranches ?? [];
  return (
    <div className="card card-body" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h3 style={{ marginTop: 0 }}>Đơn vị BHXH</h3>
        {writable && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEdit('new')} title="Thêm mã đơn vị BHXH">+ Thêm đơn vị</button>}
      </div>
      <div className="muted" style={{ marginBottom: 8 }}>
        Mỗi tỉnh một mã đơn vị BHXH; chi nhánh cùng tỉnh nộp chung. Chi nhánh đã thuộc đơn vị thì nộp BHXH / BHYT / BHTN ở Nộp BH theo đơn vị (NSU17), một phiếu gộp cho cả đơn vị; KPCĐ, thuế TNCN vẫn nộp theo bảng ở NSU05.
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {free.length > 0 && <div className="alert alert-warn" role="note">Chi nhánh chưa thuộc đơn vị BHXH nào: {free.join(', ')} — BH của các chi nhánh này nộp lẻ theo bảng ở NSU05.</div>}
      <DataGrid<InsUnit> gon rows={q.data?.items ?? []} rowKey={(u) => u.id} storageKey="nhan-su-don-vi-bhxh" exportName="don-vi-bhxh"
        emptyText="Chưa khai đơn vị BHXH." onRowDoubleClick={writable ? (u) => setEdit(u) : undefined}
        columns={[
          { key: 'code', header: 'Mã đơn vị', type: 'code', width: 140 },
          { key: 'name', header: 'Tên', width: 200 },
          { key: 'province', header: 'Tỉnh', width: 120 },
          { key: 'partnerCode', header: 'Cơ quan nhận', type: 'code', width: 130 },
          { key: 'branches', header: 'Chi nhánh', width: 220, value: (u) => u.branchCodes.join(', ') },
          { key: 'active', header: 'Trạng thái', width: 110, value: (u) => (u.isActive ? 'Đang dùng' : 'Ngừng dùng') },
        ]} />
      {edit && q.data && <DonViBhxhForm unit={edit === 'new' ? null : edit} list={q.data} onClose={() => setEdit(null)} onDone={setNotice} />}
    </div>
  );
}
