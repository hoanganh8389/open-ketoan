/**
 * Form hồ sơ nhân viên NSU02 (PHASE-044 B1): thêm / sửa hồ sơ, người phụ thuộc; ngừng dùng thay cho xoá.
 * Thêm mới: mã chưa có ở Danh mục nhân viên DM04 thì màn thêm vào DM04 trước (PUT /api/v1/dimensions/employee/:code bằng phiên người dùng,
 * cần quyền catalog:write) rồi lưu hồ sơ — module không tự ghi được danh mục của Core. Mã đã có ở DM04 thì không ghi đè tên ở đó.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): form hồ sơ nhân viên (đóng góp)
// [2026-12-09 11:50 AM khanhtd] PHASE-044 — B2 (S044-4): ô đoàn viên, cá nhân cư trú cho bảng lương (đóng góp)
// [2026-12-11 05:15 PM khanhtd] PHASE-044 — B4: nhóm chi phí, bộ phận, nhóm lương bảo mật, mã đối tượng của nhân viên (đóng góp)
import { useState } from 'react';
import { ErrorBox, Field, Modal, errorText, useApi, useCan, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { COST_GROUP, EMP_STATUS, M, P, REGION, fieldErrors, focusFirst, type CostGroup, type DanhMuc, type Dependent, type EmpStatus, type Employee, type Finding } from '../lib';

type Row = Dependent & { key: number };
let seq = 0;
const blankDep = (): Row => ({ key: ++seq, fullName: '', relation: '', idNumber: '', taxCode: '', fromMonth: '', toMonth: '' });

export function NhanVienForm({ employee, dm, onClose, onSaved }: { employee: Employee | null; dm: DanhMuc | undefined; onClose: () => void; onSaved: (e: Employee, msg: string) => void }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const isNew = !employee;
  const editable = isNew ? can(P.nvLap) : can(P.nvSua) && employee.isActive;
  const [v, setV] = useState({
    code: employee?.code ?? '', fullName: employee?.fullName ?? '', branchCode: employee?.branchCode ?? dm?.branches[0]?.code ?? '',
    hireDate: employee?.hireDate ?? dm?.today ?? '', wageRegion: employee?.wageRegion ?? 1, status: (employee?.status ?? 'probation') as EmpStatus,
    idNumber: employee?.idNumber ?? '', personalTaxCode: employee?.personalTaxCode ?? '', socialInsuranceNo: employee?.socialInsuranceNo ?? '',
    bankAccount: employee?.bankAccount ?? '', bankName: employee?.bankName ?? '', note: employee?.note ?? '',
    unionMember: employee?.unionMember ?? false, taxResident: employee?.taxResident ?? true,
    costGroup: (employee?.costGroup ?? 'admin') as CostGroup, orgUnitCode: employee?.orgUnitCode ?? '', confidential: employee?.confidential ?? false,
    partnerCode: employee?.partnerCode ?? '', annualLeaveBase: (employee?.annualLeaveBase ?? 12) as 12 | 14 | 16,
  });
  const [deps, setDeps] = useState<Row[]>((employee?.dependents ?? []).map((d) => ({ ...d, key: ++seq })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Finding[]>([]);
  // Danh mục nhân viên DM04: biết trước mã đã có chưa (báo trước khi bấm Lưu).
  const dm04 = useQuery({ queryKey: ['nhan-su', 'dm04'], enabled: isNew, retry: false,
    queryFn: () => api.get<{ code: string; name: string; isActive: boolean }[]>('/api/v1/dimensions/employee') });
  const inDm04 = dm04.data?.find((d) => d.code === v.code.trim());

  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((s) => ({ ...s, [k]: val }));
  const setDep = (key: number, p: Partial<Row>) => setDeps((ds) => ds.map((d) => (d.key === key ? { ...d, ...p } : d)));
  const msg = (f: string) => (errs[f] ? <div className="field-error" role="alert">{errs[f]}</div> : null);
  const bad = (f: string) => (errs[f] ? ' is-invalid' : '');

  async function save() {
    setBusy(true); setError(null); setErrs({}); setWarnings([]);
    try {
      const code = v.code.trim();
      if (isNew && !inDm04) {
        if (!can('catalog:write')) throw Object.assign(new Error(`Mã ${code} chưa có ở Danh mục nhân viên (DM04) — nhờ người có quyền danh mục thêm mã trước`),
          { details: { findings: [{ field: 'code', code: 'NS_NV_DM04_MISSING', title: 'Mã chưa có ở Danh mục nhân viên (DM04)', level: 'block' }] } });
        await api.put(`/api/v1/dimensions/employee/${encodeURIComponent(code)}`, { name: v.fullName.trim() });
      }
      const r = await api.post<{ employee: Employee; warnings: Finding[] }>(`${M}/nhan-vien`, {
        ...(employee ? { id: employee.id, version: employee.version } : {}), ...v, code,
        orgUnitCode: v.orgUnitCode.trim() || null, partnerCode: v.partnerCode.trim() || null,
        dependents: deps.map(({ key: _k, ...d }) => ({ ...d, toMonth: d.toMonth || null })),
      });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      setWarnings(r.warnings);
      onSaved(r.employee, isNew ? `Đã thêm hồ sơ ${r.employee.code}` : `Đã lưu hồ sơ ${r.employee.code}`);
    } catch (e) {
      const fe = fieldErrors(e);
      setError(errorText(e)); setErrs(fe); focusFirst(fe);
    } finally { setBusy(false); }
  }
  async function toggleActive() {
    if (!employee) return;
    const next = !employee.isActive;
    if (!window.confirm(next ? `Dùng lại hồ sơ ${employee.code}?` : `Ngừng dùng hồ sơ ${employee.code}? Hồ sơ không bị xoá, vẫn xem được.`)) return;
    setBusy(true); setError(null);
    try {
      const e = await api.post<Employee>(`${M}/nhan-vien/${employee.id}/ngung`, { version: employee.version, active: next });
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
      onSaved(e, next ? `Đã dùng lại ${e.code}` : `Đã ngừng dùng ${e.code}`);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const input = (k: 'fullName' | 'idNumber' | 'personalTaxCode' | 'socialInsuranceNo' | 'bankAccount' | 'bankName' | 'note' | 'orgUnitCode' | 'partnerCode', title: string) => (
    <input className={`input${bad(k)}`} name={k} value={v[k] ?? ''} disabled={!editable} onChange={(e) => set(k, e.target.value)} title={title} />
  );
  return (
    <Modal wide title={isNew ? 'Thêm hồ sơ nhân viên' : `Hồ sơ ${employee.code} — ${employee.fullName}${employee.isActive ? '' : ' (ngừng dùng)'}`} onClose={onClose} footer={<>
      {editable && <button type="button" className="btn btn-primary" disabled={busy} onClick={save} title="Lưu hồ sơ và danh sách người phụ thuộc">Lưu</button>}
      {!isNew && can(P.nvSua) && <button type="button" className="btn" disabled={busy} onClick={toggleActive}
        title="Hồ sơ không xoá được (đã dùng ở hợp đồng, bảng lương) — ngừng dùng thay cho xoá">{employee.isActive ? 'Ngừng dùng' : 'Dùng lại'}</button>}
      <button type="button" className="btn" onClick={onClose}>Thoát</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <ErrorBox error={error} />
        {warnings.length > 0 && <div className="alert alert-warn" role="status">{warnings.map((w) => <div key={w.code + w.field}>{w.title}</div>)}</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px 16px' }}>
          <div data-field="code"><Field label="Mã nhân viên (bắt buộc)" hint={isNew ? (inDm04 ? `Đã có ở DM04: ${inDm04.name}` : v.code.trim() ? 'Chưa có ở DM04 — sẽ thêm khi lưu' : 'Trùng mã ở Danh mục nhân viên DM04') : 'Không đổi được sau khi lập'}>
            <input className={`input${bad('code')}`} name="code" value={v.code} disabled={!isNew || !editable} onChange={(e) => set('code', e.target.value)} title="Mã nhân viên — dùng làm chiều nhân viên trên sổ" />
          </Field>{msg('code')}</div>
          <div data-field="fullName"><Field label="Họ và tên (bắt buộc)">{input('fullName', 'Họ và tên')}</Field>{msg('fullName')}</div>
          <div data-field="branchCode"><Field label="Chi nhánh làm việc (bắt buộc)">
            <select className={`input${bad('branchCode')}`} name="branchCode" value={v.branchCode} disabled={!editable} onChange={(e) => set('branchCode', e.target.value)} title="Chi nhánh làm việc">
              <option value="">— Chọn chi nhánh —</option>
              {(dm?.branches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
            </select>
          </Field>{msg('branchCode')}</div>
          <div data-field="hireDate"><Field label="Ngày vào làm (bắt buộc)">
            <input className={`input${bad('hireDate')}`} type="date" name="hireDate" value={v.hireDate} disabled={!editable} onChange={(e) => set('hireDate', e.target.value)} title="Ngày vào làm" />
          </Field>{msg('hireDate')}</div>
          <div data-field="wageRegion"><Field label="Vùng lương tối thiểu" hint="Theo địa bàn nơi làm việc">
            <select className={`input${bad('wageRegion')}`} name="wageRegion" value={v.wageRegion} disabled={!editable} onChange={(e) => set('wageRegion', Number(e.target.value))} title="Vùng lương tối thiểu I–IV">
              {REGION.map((r, i) => <option key={r} value={i + 1}>Vùng {r}</option>)}
            </select>
          </Field>{msg('wageRegion')}</div>
          <div><Field label="Tình trạng">
            <select className="input" name="status" value={v.status} disabled={!editable} onChange={(e) => set('status', e.target.value as EmpStatus)} title="Tình trạng làm việc">
              {(Object.keys(EMP_STATUS) as EmpStatus[]).map((s) => <option key={s} value={s}>{EMP_STATUS[s]}</option>)}
            </select>
          </Field></div>
          <div data-field="idNumber"><Field label="Số CCCD" hint="12 số — cần khi tính lương, khai bảo hiểm">{input('idNumber', 'Số căn cước công dân')}</Field>{msg('idNumber')}</div>
          <div data-field="personalTaxCode"><Field label="MST cá nhân" hint="10 hoặc 12 số">{input('personalTaxCode', 'Mã số thuế cá nhân')}</Field>{msg('personalTaxCode')}</div>
          <div><Field label="Số sổ BHXH">{input('socialInsuranceNo', 'Số sổ bảo hiểm xã hội')}</Field></div>
          <div><Field label="Số tài khoản nhận lương">{input('bankAccount', 'Số tài khoản ngân hàng')}</Field></div>
          <div><Field label="Ngân hàng">{input('bankName', 'Tên ngân hàng')}</Field></div>
          <div><Field label="Ghi chú">{input('note', 'Ghi chú')}</Field></div>
          <div><Field label="Công đoàn" hint="Đoàn viên thì bảng lương trừ đoàn phí">
            <label><input type="checkbox" checked={v.unionMember} disabled={!editable} onChange={(e) => set('unionMember', e.target.checked)} /> Là đoàn viên công đoàn</label>
          </Field></div>
          <div><Field label="Cư trú (thuế TNCN)" hint="Không cư trú: thuế 20%, bảng lương chưa tính (B9)">
            <label><input type="checkbox" checked={v.taxResident} disabled={!editable} onChange={(e) => set('taxResident', e.target.checked)} /> Cá nhân cư trú</label>
          </Field></div>
          <div data-field="costGroup"><Field label="Nhóm chi phí lương" hint="Quyết tài khoản chi phí khi ghi sổ bảng lương (622 / 627 / 641 / 642 theo quy tắc của đơn vị)">
            <select className="input" value={v.costGroup} disabled={!editable} onChange={(e) => set('costGroup', e.target.value as CostGroup)} title="Nhóm chi phí lương">
              {(Object.keys(COST_GROUP) as CostGroup[]).map((g) => <option key={g} value={g}>{COST_GROUP[g]}</option>)}
            </select>
          </Field>{msg('costGroup')}</div>
          <div data-field="orgUnitCode"><Field label="Bộ phận" hint="Mã bộ phận (chiều phòng ban trên sổ) — tuỳ chọn">{input('orgUnitCode', 'Mã bộ phận')}</Field>{msg('orgUnitCode')}</div>
          <div data-field="partnerCode"><Field label="Mã đối tượng (công nợ)" hint="Mã ở danh mục đối tượng — cần khi trừ lương thu hồi bồi thường / khoản trừ khác (tài khoản 1388 theo dõi đối tượng)">{input('partnerCode', 'Mã đối tượng của nhân viên')}</Field>{msg('partnerCode')}</div>
          <div data-field="annualLeaveBase"><Field label="Phép năm cơ bản" hint="Điều 113 BLLĐ: 12 ngày bình thường; 14 nặng nhọc, độc hại, chưa thành niên, khuyết tật; 16 đặc biệt nặng nhọc. Thâm niên (đủ 5 năm +1 ngày) máy tự cộng từ ngày vào làm">
            <select className="input" value={v.annualLeaveBase} disabled={!editable} onChange={(e) => set('annualLeaveBase', Number(e.target.value) as 12 | 14 | 16)} title="Số ngày phép năm cơ bản">
              <option value={12}>12 ngày</option><option value={14}>14 ngày</option><option value={16}>16 ngày</option>
            </select>
          </Field>{msg('annualLeaveBase')}</div>
          <div><Field label="Nhóm lương bảo mật" hint="Bảng lương che số của người này với người không có quyền xem lương bảo mật">
            <label><input type="checkbox" checked={v.confidential} disabled={!editable} onChange={(e) => set('confidential', e.target.checked)} /> Bảo mật lương</label>
          </Field></div>
        </div>
        <div data-field="dependents" style={{ minWidth: 0, overflowX: 'auto' }}>
          <b title="Người phụ thuộc được giảm trừ gia cảnh khi tính thuế TNCN">Người phụ thuộc</b>
          <table className="grid full">
            <thead><tr>
              <th style={{ width: 36 }}>#</th><th>Họ tên</th><th>Quan hệ</th><th>CCCD / giấy khai sinh</th><th>MST</th>
              <th title="Tháng bắt đầu giảm trừ">Từ tháng</th><th title="Trống = còn hiệu lực">Đến tháng</th>{editable && <th />}
            </tr></thead>
            <tbody>{deps.map((d, i) => (
              <tr key={d.key}>
                <td className="muted">{i + 1}</td>
                <td data-field={`dependents[${i}].fullName`}><input className={`input${bad(`dependents[${i}].fullName`)}`} value={d.fullName} disabled={!editable} onChange={(e) => setDep(d.key, { fullName: e.target.value })} title="Họ tên người phụ thuộc" />{msg(`dependents[${i}].fullName`)}</td>
                <td data-field={`dependents[${i}].relation`}><input className={`input${bad(`dependents[${i}].relation`)}`} value={d.relation} disabled={!editable} onChange={(e) => setDep(d.key, { relation: e.target.value })} placeholder="Con, vợ / chồng…" title="Quan hệ" />{msg(`dependents[${i}].relation`)}</td>
                <td><input className="input" value={d.idNumber ?? ''} disabled={!editable} onChange={(e) => setDep(d.key, { idNumber: e.target.value })} title="Số CCCD / giấy khai sinh" /></td>
                <td data-field={`dependents[${i}].taxCode`}><input className={`input${bad(`dependents[${i}].taxCode`)}`} value={d.taxCode ?? ''} disabled={!editable} onChange={(e) => setDep(d.key, { taxCode: e.target.value })} title="MST người phụ thuộc" />{msg(`dependents[${i}].taxCode`)}</td>
                <td data-field={`dependents[${i}].fromMonth`}><input className={`input${bad(`dependents[${i}].fromMonth`)}`} type="month" value={d.fromMonth} disabled={!editable} onChange={(e) => setDep(d.key, { fromMonth: e.target.value })} title="Tháng bắt đầu giảm trừ" />{msg(`dependents[${i}].fromMonth`)}</td>
                <td data-field={`dependents[${i}].toMonth`}><input className={`input${bad(`dependents[${i}].toMonth`)}`} type="month" value={d.toMonth ?? ''} disabled={!editable} onChange={(e) => setDep(d.key, { toMonth: e.target.value })} title="Tháng kết thúc (trống = còn hiệu lực)" />{msg(`dependents[${i}].toMonth`)}</td>
                {editable && <td><button type="button" className="btn btn-xs" title="Bỏ dòng" onClick={() => setDeps((ds) => ds.filter((x) => x.key !== d.key))}>×</button></td>}
              </tr>
            ))}</tbody>
          </table>
          {editable && <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setDeps((ds) => [...ds, blankDep()])} title="Thêm người phụ thuộc">+ Thêm người phụ thuộc</button>}
        </div>
      </div>
    </Modal>
  );
}
