/**
 * Loại thuế (ACC43).
 */
// [2026-11-19 kiennt] NT-DM-012 — màn chỉ xem: loại thuế GTGT cố định theo quy định nhà nước (KCT, 0, 5, 8, 10, KKKN), dùng chung mua / bán,
// TK thuế theo Quy tắc hạch toán (ACC41). Bỏ Thêm / Sửa / Xoá / Nhập Excel; mã cũ (V…, R…) chỉ xem, kèm loại thay thế (đóng góp)
// [2026-11-20 kiennt] NT-DM-012 — bỏ dòng giải thích trên màn, chuyển vào hướng dẫn sử dụng (docs/huong-dan/loai-thue.md) (đóng góp)
import { useState } from 'react';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thanh nút chung danh mục CatalogToolbar (màn chỉ xem: Làm mới · Xuất · In) (đóng góp)
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach thay CatalogToolbar; "Xem mã cũ" vào ngăn Bộ lọc (đóng góp)
import { ThanhDanhSach, useBoLoc, useNutBang } from '@/components/khung';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { errorText } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { ghiChuHieuLuc, loaiDangDung, nhanLoai, type LoaiThue } from '@/lib/thueGtgt';

const NHOM: Record<string, string> = { KCT: 'Không chịu thuế', '0': '0%', '5': '5%', '8': '8%', '10': '10%', KKK: 'Không kê khai' };

const COT_DANG_DUNG: Column<LoaiThue>[] = [
  { key: 'code', header: 'Mã', type: 'code', width: 80 },
  { key: 'name', header: 'Loại thuế', width: 300 },
  { key: 'rate', header: 'Thuế suất', width: 110, value: (t) => nhanLoai(t) },
  { key: 'reportGroup', header: 'Nhóm bảng kê / tờ khai', width: 160, value: (t) => NHOM[t.reportGroup] ?? t.reportGroup },
  { key: 'hieuLuc', header: 'Hiệu lực', width: 140, value: (t) => ghiChuHieuLuc(t) || 'Không giới hạn' },
  { key: 'legalBasis', header: 'Căn cứ', width: 360, value: (t) => t.legalBasis ?? '' },
];
const COT_MA_CU: Column<LoaiThue>[] = [
  { key: 'code', header: 'Mã cũ', type: 'code', width: 90 },
  { key: 'name', header: 'Tên', width: 380 },
  { key: 'rate', header: 'Thuế suất', type: 'number', width: 90, showZero: true, render: (t) => `${t.rate}%` },
  { key: 'direction', header: 'Chiều cũ', width: 90, value: (t) => (t.direction === 'output' ? 'Đầu ra' : 'Đầu vào') },
  { key: 'accountCode', header: 'TK cũ', type: 'code', width: 80 },
  { key: 'replacedBy', header: 'Thay bằng', width: 120, value: (t) => t.replacedBy ?? 'chưa xác định' },
];

export function TaxCodesPage() {
  const q = useQuery({ queryKey: ['tax-codes'], queryFn: () => api.get<LoaiThue[]>('/api/v1/tax-codes') });
  const [maCu, setMaCu] = useState(false);
  const nb = useNutBang();
  const bl = useBoLoc({ maCu }, (v) => setMaCu(v.maCu), { maCu: false });
  const ds = q.data ?? [];
  const rows = maCu ? ds.filter((t) => t.isLegacy) : loaiDangDung(ds);
  return (
    <>
      <PageHeader title="Loại thuế" code="ACC43" subtitle="Loại thuế GTGT theo quy định nhà nước — dùng chung cho mua và bán" helpKey="loai-thue" />
      <div className="card">
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: thanh danh sách chung (màn chỉ xem: Làm mới · Xuất Excel · In · Bộ lọc · Cột · Hướng dẫn) (đóng góp) */}
        <ThanhDanhSach huongDan="loai-thue"
          lamMoi={() => void q.refetch()}
          bang={nb}
          boLoc={bl.boLoc(<label className="checkbox"><input type="checkbox" checked={bl.nhap.maCu} onChange={(e) => bl.dat('maCu', e.target.checked)} /> Xem mã cũ (trước khi cố định — chỉ để đọc chứng từ đã ghi)</label>)} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid
            gon
            columnsRef={nb.cot}
            storageKey={maCu ? 'acc43-ma-cu' : 'acc43-v3'}
            exportName={maCu ? 'loai-thue-ma-cu' : 'loai-thue'}
            exportRef={nb.xuat}
            rows={rows}
            rowKey={(t) => t.code}
            footerLabel={false}
            columns={maCu ? COT_MA_CU : COT_DANG_DUNG}
          />
        )}
      </div>
    </>
  );
}
