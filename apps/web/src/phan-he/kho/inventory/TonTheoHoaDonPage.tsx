// [2026-12-12 12:00 PM Nguyễn Văn Thủy] HOADONZ — KHO11 Tồn có hoá đơn / không hoá đơn: tra mã hàng → tồn có hoá đơn (gồm bảng kê) và tồn Z
//   (không hoá đơn + chờ hoá đơn) theo chi nhánh / kho tại ngày. Số = cộng dòng sổ kho theo cờ hoá đơn của chứng từ (mua, chuyển kho, bán bill Z…),
//   không có chứng từ riêng (tài liệu 53) (đóng góp)
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { date, defaultTo } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { FilterLayout } from '@/components/ReportPanel';
import { BranchSelect, useBranches } from '@/components/filters';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ItemPicker } from '@/components/pickers';
import { NgayInput } from '@/components/NgayInput';

interface Row { sku: string; name: string; unit: string; branchCode: string; warehouseCode: string; coHoaDon: number; bangKe: number; choHoaDon: number; khongHoaDon: number; tonCoHoaDon: number; tonZ: number; ton: number }

export function TonTheoHoaDonPage() {
  const { data: dsCn = [] } = useBranches();
  const [f, setF] = useState({ date: defaultTo(), branchCodes: '', sku: '', chiZ: false });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const q = useQuery({ queryKey: ['kho', 'ton-theo-hoa-don', f], queryFn: () => api.get<Row[]>('/api/v1/kho/ton-theo-hoa-don', { date: f.date, branchCodes: f.branchCodes, skus: f.sku, chiZ: f.chiZ ? '1' : '' }) });
  const rows = q.data ?? [];
  const cn = (c: string) => dsCn.find((b) => b.code === c)?.name ?? c;
  const tong = (k: keyof Row) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
  const columns: Column<Row>[] = [
    { key: 'sku', header: 'Mã hàng', width: 120 },
    { key: 'name', header: 'Tên hàng', width: 260 },
    { key: 'unit', header: 'ĐVT', width: 70 },
    { key: 'branchCode', header: 'Chi nhánh', width: 160, value: (r) => cn(r.branchCode) },
    { key: 'warehouseCode', header: 'Kho', width: 120 },
    { key: 'tonCoHoaDon', header: 'Có hoá đơn', type: 'number', width: 120, title: 'Hàng nhập có hoá đơn hoặc kèm bảng kê', footerValue: () => tong('tonCoHoaDon') },
    { key: 'tonZ', header: 'Không hoá đơn (Z)', type: 'number', width: 140, bold: true, title: 'Hàng từ chứng từ Z: không hoá đơn + chờ hoá đơn (chưa nhận)', footerValue: () => tong('tonZ') },
    { key: 'choHoaDon', header: 'Trong đó: chờ hoá đơn', type: 'number', width: 140, title: 'Phiếu nhập "Nhận hoá đơn sau" chưa có hoá đơn', footerValue: () => tong('choHoaDon') },
    { key: 'ton', header: 'Tổng tồn', type: 'number', width: 110, bold: true, footerValue: () => tong('ton') },
  ];
  return (
    <>
      <PageHeader title="Tồn có hoá đơn / không hoá đơn" code="KHO11" helpKey="kho-ton-theo-hoa-don" subtitle="Tra mã hàng: tồn có hoá đơn và tồn không hoá đơn (Z) theo chi nhánh, kho tại ngày" />
      <FilterLayout boThamSo={{ value: f, onApply: setF }}
        filters={
          <>
            <div className="field"><label>Đến ngày</label><NgayInput className="input" value={f.date} onChange={(e) => set({ date: e.target.value })} /></div>
            <div className="field"><label>Mã hàng</label><ItemPicker value={f.sku} onChange={(sku) => set({ sku: sku ?? '' })} placeholder="Mọi mã hàng" /></div>
            <BranchSelect value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes })} />
            <div className="field"><label>&nbsp;</label><label className="checkbox"><input type="checkbox" checked={f.chiZ} onChange={(e) => set({ chiZ: e.target.checked })} /> Chỉ mã còn tồn Z</label></div>
          </>
        }>
        <div className="card">
          <div className="rp-tieu-de"><h2>TỒN CÓ HOÁ ĐƠN / KHÔNG HOÁ ĐƠN</h2><i>Đến ngày {date(f.date)}</i></div>
          <ErrorBox error={q.error ? errorText(q.error) : null} />
          {q.isLoading ? <Loading /> : !rows.length ? <Empty /> : (
            <DataGrid storageKey="kho11" rows={rows} rowKey={(r) => `${r.sku}|${r.branchCode}|${r.warehouseCode}`} columns={columns} footerLabel="Cộng"
              exportName="ton-co-khong-hoa-don" exportTitle={`TỒN CÓ HOÁ ĐƠN / KHÔNG HOÁ ĐƠN — đến ngày ${date(f.date)}`} />
          )}
        </div>
      </FilterLayout>
    </>
  );
}
