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
/** `con` = dòng con (việc riêng) của dòng ngay trên; `tieuDe` = dòng chính chỉ có tên (mọi quyền của nhóm là dòng con). */
export type DongSo = ManHinhDef & { loai?: string; cha?: string; con?: boolean; tieuDe?: boolean };

/** Loại ô theo hành động: xem · ghi · huỷ · xuất (in / xuất / xem báo cáo). */
const LOAI = (a: string): ManHinhDef['thaoTac'][string]['loai'] =>
  a === 'read' ? 'xem' : a === 'export' || a === 'print' ? 'xuat' : a === 'delete' ? 'huy' : 'ghi';
/** Nhãn ngắn: bỏ phần trùng tên nhóm ("Phiếu chuyển kho — duyệt xuất" → "duyệt xuất"). */
const ngan = (label: string, group: string) => label.replace(new RegExp(`^${group.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[—:-]\\s*`, 'i'), '');
// [2026-12-30 02:40 PM Nguyễn Văn Thủy] APPROVAL-FLOW — bảng phẳng: action của quyền là cột (7 cột chuẩn). Mỗi nhóm một dòng chính;
//   quyền thứ hai cùng cột hoặc việc riêng (nhận hàng, duyệt cấp 1, nhập Excel…) thành dòng con ngay dưới, tick đúng cột của action (đóng góp)
/** Mã của quyền "chính" cho từng cột: `<nhóm>-<động từ>` (vd document-read, document-cancel ở cột Xoá). */
const CHINH: Record<string, string[]> = { read: ['read'], create: ['create'], update: ['update', 'write'], delete: ['delete', 'cancel'], approve: ['approve'], print: ['print'], export: ['export'] };
const laChinh = (key: string, action: string) => (CHINH[action] ?? [action]).some((v) => key.endsWith('-' + v) || key.endsWith(':' + v));

export function tuDanhMuc(files: readonly PermissionFile[]): { dong: DongSo[]; thuTu: string[] } {
  const dong: DongSo[] = [];
  for (const f of files) for (const g of f.groups) {
    if (!g.permissions.length) continue;
    const chinh: DongSo = { key: `${f.module}/${g.key}`, ma: '', nhom: f.label, nhan: g.label, duongDan: '', ...(g.key.startsWith('report-') ? { loai: 'bao-cao' } : {}), thaoTac: {} };
    const con: DongSo[] = [];
    for (const p of g.permissions) {
      const o = { quyen: p.key, nhan: ngan(p.label, g.label), loai: LOAI(p.action) };
      if (!chinh.thaoTac[p.action] && laChinh(p.key, p.action)) chinh.thaoTac[p.action] = o;
      else con.push({ key: `${f.module}/${g.key}/${p.key}`, ma: '', nhom: f.label, nhan: o.nhan, duongDan: '', con: true, ...(chinh.loai ? { loai: chinh.loai } : {}), thaoTac: { [p.action]: o } });
    }
    dong.push({ ...chinh, ...(Object.keys(chinh.thaoTac).length ? {} : { tieuDe: true }) }, ...con);
  }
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
