// [2026-12-23 01:45 AM Nguyễn Văn Thủy] HT12-CHUAN — hộp Cài đặt (bánh răng ở Danh sách vai trò): bắt nhập mật khẩu + đánh dấu quyền nhạy cảm (đóng góp)
/** Cài đặt phân quyền của đơn vị: quyền nào nhạy cảm (tick hiện hỏi xác nhận) và có bắt nhập lại mật khẩu khi giao quyền đó không. */
import { useState } from 'react';
import { Modal, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import type { MatrixData } from '../lib/matrix';
import { KHOA_BAT_MK as KHOA_MK, KHOA_NHAY_CAM, useNhayCam, XemQuyen } from './RoleEditor';

export function CaiDatPhanQuyen({ onClose }: { onClose: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const batMk = useQuery({ queryKey: ['phan-quyen', 'bat-mat-khau'], queryFn: () => api.get<{ value: unknown }>(KHOA_MK), retry: false });
  const catalog = useQuery({ queryKey: ['phan-quyen', 'catalog'], queryFn: () => api.get<Pick<MatrixData, 'permissions'>>('/api/v1/roles/catalog') });
  const ds = useNhayCam();
  const [chon, setChon] = useState(false);
  /** Chưa cấu hình ⇒ khởi điểm là các quyền rủi ro cao của hệ thống. */
  const dangDung = ds.length ? ds : (catalog.data?.permissions ?? []).filter((p) => p.risk === 'high').map((p) => p.key);
  const doiMk = async (on: boolean) => {
    await api.put(KHOA_MK, { value: on ? 'on' : 'off', reason: on ? 'Bắt nhập mật khẩu khi giao quyền nhạy cảm' : 'Không bắt nhập mật khẩu' });
    await batMk.refetch();
  };
  const luuNhay = async (co: Set<string>) => {
    await api.put(KHOA_NHAY_CAM, { value: [...co].sort(), reason: 'Đánh dấu quyền nhạy cảm' });
    await qc.invalidateQueries({ queryKey: ['phan-quyen', 'nhay-cam'] });
  };
  if (chon) return <XemQuyen tieuDe="Quyền nhạy cảm" co={new Set(dangDung)} onLuu={luuNhay} onClose={() => setChon(false)} />;
  return (
    <Modal title="Cài đặt phân quyền" onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', border: '1px solid var(--line, #e2e8f0)', borderRadius: 6 }}>
          <span style={{ flex: 1 }}><b>Quyền nhạy cảm</b> <span className="muted">· {dangDung.length} quyền{ds.length ? '' : ' (mặc định)'} · tích các quyền này sẽ hỏi xác nhận</span></span>
          <button type="button" className="btn btn-sm" onClick={() => setChon(true)}>Chọn</button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', border: '1px solid var(--line, #e2e8f0)', borderRadius: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={batMk.data?.value === 'on'} disabled={batMk.isLoading} onChange={(e) => void doiMk(e.target.checked)} />
          <span><b>Bắt nhập mật khẩu</b> <span className="muted">· khi tích quyền nhạy cảm hoặc giao vai trò có quyền đó</span></span>
        </label>
      </div>
    </Modal>
  );
}
