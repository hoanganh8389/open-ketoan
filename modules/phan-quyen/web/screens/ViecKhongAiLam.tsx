// [2026-12-21 10:30 AM kiennt] BL-17 — HT12 thẻ Người dùng: việc đang mở không ai làm được (đúng phía chứng từ, không tính chủ đơn vị) để gán thêm ghế (đóng góp)
/**
 * VIỆC ĐANG MỞ KHÔNG AI LÀM ĐƯỢC (thẻ Người dùng): việc của chứng từ đang mở (duyệt xuất / nhận hàng chuyển kho, xác nhận đã nhận tiền,
 * duyệt đề nghị thanh toán…) mà không người dùng còn hiệu lực nào — trừ chủ đơn vị — có quyền làm tại chi nhánh phải làm.
 * Máy chủ tính (GET /api/v1/queue/unassigned, cần users:write); màn chỉ hiện. Không có quyền thì không hiện thẻ.
 */
import { useState } from 'react';
import { DataGrid, useApi, useQuery } from '@ketoan/ui-kit';
import { FS } from '../lib/matrix';

interface ViecMo { key: string; source: string; docNo: string; action: string; branchCode: string; path: string; permission: string; reason: string }

export function ViecKhongAiLam() {
  const api = useApi();
  const [mo, setMo] = useState(false);
  const q = useQuery({ queryKey: ['phan-quyen', 'viec-khong-ai-lam'], queryFn: () => api.get<{ items: ViecMo[] }>('/api/v1/queue/unassigned'), retry: false });
  if (!q.data) return null;
  const items = q.data.items;
  return (
    <div className="card card-body" style={{ marginBottom: 16, fontSize: FS.body }}>
      <div className="row" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: FS.group }}>Việc đang mở không ai làm được</strong>
        <span className={`badge ${items.length ? 'badge-warn' : 'badge-ok'}`}>{items.length ? `${items.length} việc` : 'Không có'}</span>
        <span className="muted" style={{ fontSize: FS.small }}>Chưa có người dùng còn hiệu lực có quyền làm tại chi nhánh của việc (không tính chủ đơn vị). Gán thêm vai trò tại chi nhánh đó để việc có người nhận.</span>
        {items.length ? <button type="button" className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setMo(!mo)}>{mo ? 'Ẩn danh sách' : 'Xem danh sách'}</button> : null}
      </div>
      {mo && items.length ? (
        <div style={{ marginTop: 12 }}>
          <DataGrid rows={items} rowKey={(x) => x.key} footerLabel={false} maxHeight="none" columns={[
            { key: 'branchCode', header: 'Chi nhánh phải làm', value: (x) => x.branchCode || '—' },
            { key: 'action', header: 'Việc', value: (x) => x.action },
            { key: 'docNo', header: 'Chứng từ', value: (x) => x.docNo },
            { key: 'permission', header: 'Quyền cần', value: (x) => x.permission, render: (x) => <code style={{ fontSize: FS.small }}>{x.permission}</code> },
          ]} />
        </div>
      ) : null}
    </div>
  );
}
