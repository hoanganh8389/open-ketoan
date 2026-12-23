// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — HT12 dựng bảng phân quyền từ danh mục quyền (modules/phan-quyen/permissions, GET /api/v1/permissions) (đóng góp)
/**
 * ============================================================================================================================
 * DÒNG BẢNG PHÂN QUYỀN — từ danh mục quyền `GET /api/v1/permissions` (module → nhóm → quyền).
 * ----------------------------------------------------------------------------------------------------------------------------
 * Khối = module (Kho, Quỹ, Mua hàng…); dòng = nhóm quyền; ô = mã quyền theo hành động (read, create, update…).
 * Nhóm báo cáo (key "report-…") vào cây Báo cáo. Khai thêm quyền ở tệp quyền là HT12 tự có ô.
 * ============================================================================================================================
 */
import { ErrorBox, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import type { ManHinhDef } from './man-hinh-grid';

interface PermissionDef { key: string; action: string; label: string; risk: string }
interface PermissionGroup { key: string; label: string; permissions: PermissionDef[] }
interface PermissionFile { module: string; label: string; groups: PermissionGroup[] }
export type DongSo = ManHinhDef & { loai?: string; cha?: string };

/** Loại ô theo hành động: xem · ghi · huỷ · xuất (in / xuất / xem báo cáo). */
const LOAI = (a: string): ManHinhDef['thaoTac'][string]['loai'] =>
  a === 'read' ? 'xem' : a === 'export' || a === 'print' ? 'xuat' : a === 'cancel' || a === 'delete' || a === 'reject' ? 'huy' : 'ghi';
/** Nhãn ngắn của hành động riêng: bỏ phần trùng tên nhóm ("Phiếu chuyển kho — duyệt xuất" → "duyệt xuất"). */
const ngan = (label: string, group: string) => label.replace(new RegExp(`^${group.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[—:-]\\s*`, 'i'), '');

export function tuDanhMuc(files: readonly PermissionFile[]): { dong: DongSo[]; thuTu: string[] } {
  const dong = files.flatMap((f) => f.groups.filter((g) => g.permissions.length).map((g): DongSo => ({
    key: `${f.module}/${g.key}`, ma: '', nhom: f.label, nhan: g.label, duongDan: '',
    ...(g.key.startsWith('report-') ? { loai: 'bao-cao' } : {}),
    thaoTac: Object.fromEntries(g.permissions.map((p) => [p.action, { quyen: p.key, nhan: ngan(p.label, g.label), loai: LOAI(p.action) }])),
  })));
  return { dong, thuTu: files.map((f) => f.label) };
}

/** Dòng bảng phân quyền + thứ tự khối, đọc một lần. */
export function useDongSo() {
  const api = useApi();
  return useQuery({ queryKey: ['phan-quyen', 'permissions', 'bang-quyen'], queryFn: async () => tuDanhMuc(await api.get<PermissionFile[]>('/api/v1/permissions')), staleTime: Infinity, retry: 5, refetchInterval: (q) => (q.state.error ? 10_000 : false) });
}

/** Chưa đọc được danh mục quyền: báo rõ + nút thử lại (không dựng bảng rỗng, tránh mọi quyền rơi hết vào "Quyền khác"). */
export function LoiSo({ loi, thuLai }: { loi: unknown; thuLai: () => void }) {
  return (
    <div className="card card-body">
      <ErrorBox error={`Chưa đọc được danh mục quyền${loi ? `: ${errorText(loi)}` : ''}`} />
      <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={thuLai}>Thử lại</button>
    </div>
  );
}
