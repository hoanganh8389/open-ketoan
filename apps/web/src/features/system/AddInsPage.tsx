/**
 * Danh sách add-in đang bật (khai báo ở API, bật/tắt bằng biến môi trường ADDINS).
 */
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import type { AddInManifestDto } from '@/layout/menu';
import { BangNho } from '@/components/khung';

export function AddInsPage() {
  const q = useQuery({ queryKey: ['addins'], queryFn: () => api.get<AddInManifestDto[]>('/api/v1/system/addins') });
  return (
    <>
      <PageHeader title="Add-in đang bật" code="TI00" subtitle="Phần mở rộng cắm thêm vào phần mềm, không sửa lõi" helpKey="add-in"
        actions={<a className="btn" href="/api/docs" target="_blank" rel="noreferrer">Tài liệu API</a>} />
      <div className="card">
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : !q.data?.length ? <Empty text="Chưa bật add-in nào" /> : (
          <>
          {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={q.data} rowKey={(a) => a.id} columns={[
            { key: 'id', header: 'Mã', className: 'mono' },
            { key: 'name', header: 'Tên' },
            { key: 'version', header: 'Phiên bản' },
            { key: 'description', header: 'Mô tả' },
            { key: 'api', header: 'Đường dẫn API', className: 'mono', value: (a) => `/api/v1/addins/${a.id}/…` },
          ]} />
          </>
        )}
      </div>
    </>
  );
}
