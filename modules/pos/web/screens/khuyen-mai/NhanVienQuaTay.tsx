/**
 * BH18 thẻ Kiểm soát — khối "Nhân viên được tặng quà / giảm tay" (phiếu NT-BH-087 C1, C2): danh sách nhân viên máy bán được giảm tay / thêm quà
 * ngoài chương trình (bắt lý do). Ai có pos:promo-control xem; có pos:manual-promo-grant mới bấm Sửa, chọn trong người dùng máy bán (đã lập đơn /
 * phiếu trả / mở ca) rồi Lưu. Máy bán đọc quyền lúc đăng nhập (bootstrap), nên người vừa được chọn đăng nhập lại máy bán để mở nút.
 */
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: khối nhân viên quà tay / giảm tay ở BH18 thẻ Kiểm soát (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useMemo, useState } from 'react';
import { useT, DataGrid, ErrorBox, Loading, errorText, useApi, useCan, useMutation, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4 (P7): Lúc chọn kiểu datetime theo giờ Việt Nam (trước cắt chuỗi UTC, chậm 7 tiếng); lần gần nhất dd/mm/yyyy (đóng góp)
import { M, ngay } from '../../lib';

type Staff = { userId: string; name: string; email: string | null; grantedAt: string; grantedBy: string };
type Candidate = { userId: string; name: string; email: string | null; lastSeen: string | null };
type View = { staff: Staff[]; candidates: Candidate[] };

const staffCols: GridColumn<Staff>[] = [
  { key: 'name', header: 'Nhân viên', width: 200, title: 'Tên tài khoản máy bán' },
  { key: 'userId', header: 'Tài khoản', type: 'code', width: 110, title: 'Định danh người dùng (không đổi khi đổi tên)' },
  { key: 'grantedBy', header: 'Người chọn', width: 160 },
  { key: 'grantedAt', header: 'Lúc chọn', type: 'datetime', width: 140 },
];

export function NhanVienQuaTay() {
  const { t } = useT();
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pos-admin', 'manual-promo-staff'], queryFn: () => api.get<View>(`${M}/manual-promo/staff`) });
  const [edit, setEdit] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [find, setFind] = useState('');
  const writable = can('pos:manual-promo-grant');
  const save = useMutation({
    mutationFn: () => api.put(`${M}/manual-promo/staff`, { userIds: [...picked] }),
    onSuccess: () => { setEdit(false); void qc.invalidateQueries({ queryKey: ['pos-admin', 'manual-promo-staff'] }); },
  });
  const d = q.data;
  // Người chọn được: người dùng máy bán + người đang có trong danh sách (kể cả người không còn thấy ở dữ liệu máy bán).
  const options = useMemo(() => {
    if (!d) return [] as Candidate[];
    const by = new Map(d.candidates.map((c) => [c.userId, c]));
    for (const s of d.staff) if (!by.has(s.userId)) by.set(s.userId, { userId: s.userId, name: s.name, email: s.email, lastSeen: null });
    const t = find.trim().toLowerCase();
    return [...by.values()].filter((c) => !t || `${c.name} ${c.userId} ${c.email ?? ''}`.toLowerCase().includes(t));
  }, [d, find]);
  const startEdit = () => { setPicked(new Set(d?.staff.map((s) => s.userId) ?? [])); setFind(''); save.reset(); setEdit(true); };
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="card" style={{ marginTop: 12, padding: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b title="Người có tên ở đây mới giảm tay (CK % / CK tiền) và thêm quà ngoài chương trình trên máy bán; mỗi dòng bắt gõ lý do. Không giới hạn mức — kế toán hậu kiểm ở bảng Chiết khấu tay / Quà tay.">
          Nhân viên được tặng quà / giảm ngoài chương trình
        </b>
        {!edit && (
          writable
            ? <button type="button" className="btn btn-sm" disabled={!d} onClick={startEdit}>{t('modal.edit')}</button>
            : <span className="muted" title="Cần quyền pos:manual-promo-grant (gán ở màn phân quyền)">Chỉ xem</span>
        )}
      </div>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : d && !edit && (
        <DataGrid rows={d.staff} columns={staffCols} rowKey={(r) => r.userId} storageKey="pos.kiem-soat.nv-qua-tay" emptyText="Chưa chọn ai — máy bán không cho giảm tay / thêm quà ngoài chương trình" maxHeight="30vh" exportName="nhan-vien-qua-tay" />
      )}
      {d && edit && (
        <div style={{ marginTop: 6 }}>
          <input title="Chọn trong các tài khoản đã dùng máy bán (đã bán / trả hàng / mở ca). Người vừa được chọn đăng nhập lại máy bán để mở nút." className="input" style={{ width: 260, margin: '6px 0' }} placeholder="Tìm tên / tài khoản" value={find} onChange={(e) => setFind(e.target.value)} />
          <div style={{ maxHeight: '30vh', overflow: 'auto', border: '1px solid var(--border, #ddd)', padding: 6 }}>
            {options.length === 0 && <div className="muted">Chưa có tài khoản nào dùng máy bán</div>}
            {options.map((c) => (
              <label key={c.userId} className="row" style={{ gap: 6, alignItems: 'center', padding: '2px 0' }}>
                <input type="checkbox" checked={picked.has(c.userId)} onChange={() => toggle(c.userId)} />
                <span>{c.name || c.userId}</span>
                <span className="muted">{c.userId}{c.email ? ` · ${c.email}` : ''}{c.lastSeen ? ` · lần gần nhất ${ngay(c.lastSeen)}` : ''}</span>
              </label>
            ))}
          </div>
          <div className="row" style={{ gap: 6, marginTop: 6, alignItems: 'center' }}>
            <button type="button" className="btn btn-sm btn-primary" disabled={save.isPending} onClick={() => save.mutate()}>Lưu ({picked.size} người)</button>
            <button type="button" className="btn btn-sm" disabled={save.isPending} onClick={() => setEdit(false)}>Huỷ</button>
            {save.error && <span className="text-danger">{errorText(save.error)}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
