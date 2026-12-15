// [2026-12-14 11:32 AM Võ Hoàng] PHASE-047 — S047-11: ca tự kiểm SC-MOD-1 — màn module import mặt tiền @ketoan/ui-kit là hợp lệ (tên sau S046-17) (đóng góp)
import { DataGrid, PageHeader } from '@ketoan/ui-kit';

export function DanhSachHopDong() {
  return (
    <div>
      <PageHeader title="Hợp đồng" />
      <DataGrid rows={[]} columns={[{ key: 'code', label: 'Mã' }]} rowKey={(r: { code: string }) => r.code} />
    </div>
  );
}
