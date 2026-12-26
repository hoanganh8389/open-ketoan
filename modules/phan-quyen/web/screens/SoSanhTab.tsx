// [2026-12-22 09:40 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-3: thẻ Ma trận quyền kiểu ảnh 04 — so sánh nhóm quyền / nhân viên, chỉ hiện khác nhau, nguồn quyền từng ô, xuất Excel (đóng góp)
// [2026-12-22 03:45 PM Nguyễn Văn Thủy] HT12-CHUAN — thành tiện ích mở từ thẻ Phân quyền (nút So sánh quyền), có nút quay lại (đóng góp)
/**
 * So sánh quyền (ảnh 04). Hàng = cùng cây chức năng của bảng Phân quyền (khai một nơi ở manifest), cột = nhóm quyền hoặc nhân viên.
 * Chỉ đọc: sửa quyền ở thẻ Phân quyền. Ô nhân viên = quyền hiệu lực toàn đơn vị (GET /api/v1/users/:id/effective-permissions);
 * bấm ô → nguồn quyền (nhóm nào Cho / Cấm).
 */
import { useMemo, useState } from 'react';
import { Empty, ErrorBox, Loading, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import { KIND_TEXT, ROLE_TEXT, roleLabel, type Cell, type MatrixData, type MatrixRole } from '../lib/matrix';
import type { ManHinhDef } from '../lib/man-hinh-grid';
import { csvSoSanh, dungSoSanh, nguonNhanVien, oNhanVien, oNhom, type CotSoSanh, type HieuLuc } from '../lib/so-sanh';
import { taiTep } from './RoleEditor';
import { LoiSo, useDongSo } from '../lib/permission-rows';

interface UserRow { id: string; email: string; fullName: string; role: string; isActive: boolean }
type CheDo = 'nhom' | 'nhan-vien';
const MAU: Record<Cell, { color: string; text: string }> = { allow: { color: '#0f766e', text: 'Có' }, deny: { color: '#b91c1c', text: 'Cấm' }, none: { color: '#94a3b8', text: '—' } };

export function SoSanhTab({ onClose }: { onClose: () => void }) {
  const api = useApi();
  const [cheDo, setCheDo] = useState<CheDo>('nhom');
  const [chon, setChon] = useState<Record<CheDo, string[]>>({ nhom: [], 'nhan-vien': [] });
  const [chiKhac, setChiKhac] = useState(true);
  const [q, setQ] = useState('');
  const [mo, setMo] = useState<Record<string, boolean>>({});
  const [o, setO] = useState<{ cot: number; perm: string; nhan: string } | null>(null);

  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const screens = useDongSo();
  const users = useQuery({ queryKey: ['phan-quyen', 'users'], queryFn: () => api.get<UserRow[]>('/api/v1/users'), enabled: cheDo === 'nhan-vien' });
  const ids = chon['nhan-vien'];
  const hl = useQuery({
    queryKey: ['phan-quyen', 'effective', ids.join(',')], enabled: ids.length > 0,
    queryFn: () => Promise.all(ids.map((id) => api.get<HieuLuc>(`/api/v1/users/${id}/effective-permissions`))),
  });
  const hieuLuc = ids.map((_, i) => ({ data: hl.data?.[i] }));

  const roles = (matrix.data?.roles ?? []).filter((r) => !r.system || r.code === 'owner'); // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — ẩn vai trò mặc định chung, giữ Chủ đơn vị (đóng góp)
  const roleByCode = useMemo(() => new Map(roles.map((r) => [r.code, r])), [roles]);
  const nhanVai = (code: string) => { const r = roleByCode.get(code); return r ? roleLabel(r) : ROLE_TEXT[code] ?? code; };

  const cot: CotSoSanh[] = useMemo(() => {
    if (!matrix.data) return [];
    if (cheDo === 'nhom') {
      return chon.nhom.map((id) => roles.find((r) => r.id === id)).filter((r): r is MatrixRole => !!r)
        .map((r) => ({ id: r.id, nhan: roleLabel(r), tuCach: r.system ? 'Mặc định' : KIND_TEXT[r.kind] ?? r.kind, o: oNhom(matrix.data!, r.id) }));
    }
    return ids.flatMap((id, i) => {
      const h = hieuLuc[i]?.data;
      const u = users.data?.find((x) => x.id === id);
      return h ? [{ id, nhan: u?.fullName || u?.email || id, tuCach: h.roles.filter((x) => x !== 'staff').map(nhanVai).join(', '), o: oNhanVien(h) }] : [];
    });
  }, [cheDo, chon, matrix.data, roles, ids, hl.dataUpdatedAt, users.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const nhom = useMemo(() => (screens.data && matrix.data ? dungSoSanh(screens.data.dong, matrix.data.permissions, cot, { chiKhac, q, thuTu: screens.data.thuTu }) : []), [screens.data, matrix.data, cot, chiKhac, q]);

  if (matrix.isLoading || screens.isLoading) return <Loading />;
  if (!screens.data) return <LoiSo loi={screens.error} thuLai={() => void screens.refetch()} />;
  if (matrix.error) return <ErrorBox error={errorText(matrix.error)} />;

  const dangChon = chon[cheDo];
  // [2026-12-26 02:18 PM Nguyễn Văn Thủy] HT12-CHUAN — không in "Nhân viên" cạnh tên tài khoản (đóng góp)
  const luaChon = cheDo === 'nhom'
    ? roles.filter((r) => r.isActive && !dangChon.includes(r.id)).map((r) => ({ id: r.id, nhan: roleLabel(r) }))
    : (users.data ?? []).filter((u) => u.isActive && !dangChon.includes(u.id)).map((u) => ({ id: u.id, nhan: u.role === 'staff' ? u.fullName || u.email : `${u.fullName || u.email} · ${nhanVai(u.role)}` }));
  const them = (id: string) => id && setChon((c) => ({ ...c, [cheDo]: [...c[cheDo], id] }));
  const bo = (id: string) => setChon((c) => ({ ...c, [cheDo]: c[cheDo].filter((x) => x !== id) }));

  /** Nguồn của ô đang mở. */
  const nguon = (() => {
    if (!o || !matrix.data) return null;
    const c = cot[o.cot];
    if (!c) return null;
    if (cheDo === 'nhom') {
      const r = roles.find((x) => x.id === c.id)!;
      const ke = r.baseRole ? ` · vai nền ${nhanVai(r.baseRole)}` : '';
      return `${c.nhan}${ke} → ${MAU[c.o(o.perm)].text}`;
    }
    const h = hieuLuc[ids.indexOf(c.id)]?.data;
    if (!h) return null;
    const ns = nguonNhanVien(o.perm, h.roles.map((code) => ({ nhan: nhanVai(code), o: roleByCode.get(code) ? oNhom(matrix.data!, roleByCode.get(code)!.id) : () => 'none' as Cell })));
    if (ns.cam.length) return `Cấm bởi ${ns.cam.join(', ')} (Cấm thắng mọi luật Cho)`;
    if (ns.cho.length) return `Có từ ${ns.cho.join(', ')} → toàn đơn vị`;
    return c.o(o.perm) === 'allow' ? 'Có từ luật Cho riêng của người này' : 'Không vai trò nào của người này có quyền này';
  })();

  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="row" style={{ alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-sm" onClick={onClose} title="Về danh sách vai trò">←</button>
        <h3 style={{ margin: 0, flex: 1 }}>So sánh quyền</h3>
        <button type="button" className={`btn btn-sm${cheDo === 'nhom' ? ' btn-primary' : ''}`} onClick={() => { setCheDo('nhom'); setO(null); }}>Vai trò</button>
        <button type="button" className={`btn btn-sm${cheDo === 'nhan-vien' ? ' btn-primary' : ''}`} onClick={() => { setCheDo('nhan-vien'); setO(null); }}>Nhân viên</button>
        <button type="button" className="btn btn-sm" disabled={!cot.length} onClick={() => taiTep(`so-sanh-quyen-${new Date().toISOString().slice(0, 10)}.csv`, csvSoSanh(nhom, cot))}>Xuất Excel</button>
      </div>
      <div className="row" style={{ alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <select className="input" style={{ minWidth: 260 }} value="" onChange={(e) => them(e.target.value)}>
          <option value="">+ {cheDo === 'nhom' ? 'Thêm vai trò' : 'Thêm người'}</option>
          {luaChon.map((x) => <option key={x.id} value={x.id}>{x.nhan}</option>)}
        </select>
        <input className="input" placeholder="Tìm chức năng…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220 }} />
        <label style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={chiKhac} onChange={(e) => setChiKhac(e.target.checked)} /> Chỉ hiện khác nhau
        </label>
      </div>

      {!cot.length ? <Empty text={cheDo === 'nhom' ? 'Chọn từ hai vai trò để so sánh' : 'Chọn từ hai người để so sánh'} /> : (
        <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 330px)', border: '1px solid #e2e8f0', borderRadius: 6 }}>
          {/* vf-ngoai-le: bảng so sánh chức năng × nhiều vai trò / người — số cột theo lựa chọn, dòng nhóm gộp ô, tiêu đề dính khi cuộn (đóng góp) */}
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead style={{ position: 'sticky', top: 0, background: '#f1f5f9', zIndex: 1 }}>
              <tr>
                <th style={{ textAlign: 'left', minWidth: 320 }}>Chức năng / Thao tác</th>
                {cot.map((c) => (
                  <th key={c.id} style={{ textAlign: 'left', minWidth: 160 }}>
                    {c.nhan} <button type="button" style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8' }} title="Bỏ cột" onClick={() => bo(c.id)}>×</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr><td>Tư cách</td>{cot.map((c) => <td key={c.id}>{c.tuCach || '—'}</td>)}</tr>
              {nhom.map((n) => {
                const dong = mo[n.key] !== false;
                return [
                  <tr key={n.key} style={{ background: '#e6f4f1', cursor: 'pointer' }} onClick={() => setMo((m) => ({ ...m, [n.key]: !dong }))}>
                    <td style={{ fontWeight: 600, color: '#0f766e' }}>{dong ? '−' : '+'} {n.nhan}</td>
                    <td colSpan={cot.length} style={{ textAlign: 'right', color: '#0f766e', fontWeight: 600 }}>{cot.length > 1 && n.soKhac ? `${n.soKhac} khác biệt` : ''}</td>
                  </tr>,
                  ...(dong ? n.dong.map((d) => (
                    <tr key={`${n.key}:${d.p.key}`}>
                      <td style={{ paddingLeft: 28 }} title={d.p.key}>{d.nhan}</td>
                      {d.o.map((x, i) => (
                        <td key={i} style={{ color: MAU[x].color, cursor: 'pointer', fontWeight: o?.cot === i && o.perm === d.p.key ? 700 : 400 }}
                          onClick={() => setO({ cot: i, perm: d.p.key, nhan: d.nhan })}>{MAU[x].text}</td>
                      ))}
                    </tr>
                  )) : []),
                ];
              })}
              {!nhom.length ? <tr><td colSpan={cot.length + 1}><Empty text={chiKhac ? 'Không có khác biệt' : 'Không có chức năng khớp'} /></td></tr> : null}
            </tbody>
          </table>
        </div>
      )}

      {o && nguon ? (
        <div style={{ marginTop: 12, padding: 12, background: '#e6f4f1', borderRadius: 6 }}>
          <div style={{ color: '#0f766e', fontWeight: 600 }}>Nguồn quyền / {cot[o.cot]?.nhan} / {o.nhan}</div>
          <div>{nguon}</div>
        </div>
      ) : null}
    </div>
  );
}
