// @bizcity-layer P permissions
// [2026-12-29 09:27 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò hệ thống chỉ owner + staff, gác máy chủ cho quyền chỉ ở màn (P11, screenOnly), chuyển chi nhánh = gán nơi mới + thu hồi lần gán toàn đơn vị (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 12:40 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-22 06:30 PM Nguyễn Văn Thủy] KHUNG-ERP — khai báo quyền một nơi (modules/phan-quyen/permissions/<module>.json), mã + trường tiếng Anh, nhãn tiếng Việt (đóng góp)
/**
 * ============================================================================================================================
 * KHAI BÁO QUYỀN (PERMISSION REGISTRY)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Nguồn duy nhất: modules/phan-quyen/permissions/<module>.json — chỉ khai QUYỀN (mã, nhãn, rủi ro) và VÒNG ĐỜI
 * chứng từ. Không khai màn, đường dẫn, menu (những thứ đó là code của module: route API, route / menu giao diện).
 *
 *   module → groups[] → permissions[] { key, action, label, risk, impliedBy?, requires? } (+ workflow? của nhóm)
 * Vị trí nào có quyền nào: modules/phan-quyen/vai-tro-nen.json (vai trò nền). Chủ đơn vị tự có mọi quyền.
 *
 * Route dùng quyền bằng mã viết thẳng:  requirePermission(perm('kho:transfer-approve'))  — cổng quyền quét các mã này.
 * Quyền hiệu lực của người dùng lấy từ CSDL (vai trò → luật Cho / Cấm), trả ở GET /api/v1/auth/me.
 * Hướng dẫn: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md. Cổng gác: npm run kiem:quyen.
 * ============================================================================================================================
 */
import { readdirSync, readFileSync } from 'node:fs';
import { documentPermissionOf, registerDocumentType, type DocumentOp, type Permission } from '@bizcity/platform/core/auth';

// ─── Kiểu dữ liệu của tệp khai báo ─────────────────────────────────────────────────────────────────────────────────────────
export type Risk = 'low' | 'medium' | 'high';
/** Quyền lõi kéo theo quyền chi tiết (người đang có quyền lõi không mất quyền khi tách quyền chi tiết). */
export type ImpliedBy = 'documents:read' | 'documents:write' | 'reports:read';
export interface PermissionDef {
  /** Mã quyền: `<module>:<resource>-<action>`, chữ thường tiếng Anh, gạch nối. */
  key: string;
  /** Hành động (read, create, update, delete, cancel, approve, print, export, import…). */
  action: string;
  /** Nhãn tiếng Việt hiện ở HT12 khi chọn quyền. */
  label: string;
  risk: Risk;
  /** ĐÃ BỎ (cổng quyền P1 báo đỏ): vị trí nào có quyền thì khai ở modules/phan-quyen/vai-tro-nen.json; Chủ đơn vị tự có mọi quyền. */
  roles?: string[];
  impliedBy?: ImpliedBy;
  /** Quyền lõi rủi ro cao mà lệnh vẫn đòi kèm (HT12 nhắc "cần kèm"). */
  requires?: string;
  note?: string;
  /** Chỉ cấp cho khoá API / cầu nối (không vị trí nào giao cho người) — cổng P10 bỏ qua. [2026-12-26 03:08 PM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp) */
  apiOnly?: true;
  /** Khai trước cho việc đang làm (mã việc, vd BA-G3-1): cổng chỉ cảnh báo khi chưa route / màn nào dùng. */
  reservedFor?: string;
  /**
   * Quyền xem CHỈ gác màn (lý do bắt buộc): dữ liệu màn đọc là dữ liệu tham chiếu / kho dữ liệu dùng chung mà route của nó đã gác bằng quyền riêng,
   * hoặc màn tĩnh. Cổng P11 không cảnh báo; chỉ nhận cho action read. [2026-12-27 07:45 AM Nguyễn Văn Thủy] HT12-CHUAN (đóng góp)
   */
  screenOnly?: string;
}
/** Vòng đời chứng từ — khuôn workflow của lõi (bizcity_document@1 §5). */
export interface WorkflowDef { type: string; label?: string; note?: string[]; states: Record<string, { group: string; label?: string }>; transitions: Record<string, Record<string, unknown>> }
export interface PermissionGroup {
  key: string; label: string;
  /** branch: dữ liệu theo chi nhánh của người dùng trên cây tổ chức; tenant: toàn đơn vị. */
  scope: 'branch' | 'tenant';
  owner: { business: string; technical: string };
  doc?: string;
  permissions: PermissionDef[];
  workflow?: WorkflowDef;
  // [2026-12-30 01:20 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — loại chứng từ dùng quy trình duyệt chung, khai cạnh nhóm quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  // [2026-12-30 02:06 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — đổi tên trường sang tiếng Anh; 02:29 PM cấp duyệt = dòng quyền, đơn vị chỉ bật / tắt (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  /** Quy trình duyệt (modules/access/approval-flow.ts): các loại chứng từ của nhóm đi Ghi nháp → Trình duyệt → các cấp → Duyệt cuối. */
  approvalFlows?: ApprovalFlowDef[];
}
/**
 * Một loại chứng từ có quy trình duyệt, khai ở tệp quyền (lõi — chỉ lập trình sửa). Mỗi cấp là MỘT DÒNG QUYỀN của nhóm (cột Duyệt ở màn Vai trò);
 * tên cấp = nhãn của dòng quyền đó. Đơn vị chỉ bật / tắt (HT12 › Quy trình duyệt, lưu database).
 */
export interface ApprovalFlowDef {
  /** Mã loại `<module>.<loại>`. */
  type: string; label: string;
  /** Mặc định quy trình bật (đơn vị chưa chỉnh). */
  defaultOn?: boolean;
  /** Quyền lập & trình duyệt. */
  submit: string;
  /** Các cấp theo thứ tự; `minAmount` = chỉ cần khi phiếu từ số tiền này (đ); `label` trống = nhãn dòng quyền. */
  levels?: { key: string; permission: string; label?: string; minAmount?: number }[];
  /** Duyệt cuối (luôn có); `posts` = đồng thời ghi sổ. */
  final: { permission: string; posts: boolean; label?: string };
}
export interface PermissionFile { module: string; label: string; groups: PermissionGroup[] }

// ─── Đọc tệp ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Cùng độ sâu từ src/ và dist/ (ảnh chạy có chép modules/).
const DIR = new URL('../../../../../modules/phan-quyen/permissions/', import.meta.url);
let files: PermissionFile[] | null = null;
/** Mọi tệp khai báo quyền (một lần mỗi tiến trình), theo tên module. */
export function permissionFiles(): PermissionFile[] {
  files ??= readdirSync(DIR).filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => JSON.parse(readFileSync(new URL(f, DIR), 'utf8')) as PermissionFile)
    .sort((a, b) => a.module.localeCompare(b.module));
  return files;
}
export const allPermissions = (): (PermissionDef & { module: string; group: string })[] =>
  permissionFiles().flatMap((f) => f.groups.flatMap((g) => g.permissions.map((p) => ({ ...p, module: f.module, group: g.key }))));
let byKey: Map<string, PermissionDef & { module: string; group: string }> | null = null;
export const permissionDef = (key: string) => (byKey ??= new Map(allPermissions().map((p) => [p.key, p]))).get(key);

// ─── Quyền lõi kéo theo ────────────────────────────────────────────────────────────────────────────────────────────────────
const OP: Record<ImpliedBy, DocumentOp> = { 'documents:read': 'read', 'documents:write': 'create', 'reports:read': 'export' };
const impliedKey = (key: string) => `perm:${key}`;
let registered = false;
/** Đăng ký "quyền lõi kéo theo" cho mọi quyền khai impliedBy (một lần, trước khi gắn route). */
export function registerImpliedPermissions(): void {
  if (registered) return;
  registered = true;
  for (const p of allPermissions()) if (p.impliedBy) registerDocumentType(impliedKey(p.key), { [OP[p.impliedBy]]: p.key });
}

/**
 * Quyền route dùng: `requirePermission(perm('kho:transfer-approve'))`. Quyền có impliedBy mà module đang tắt (quyền chưa có trong
 * danh mục) thì rơi về quyền lõi — giữ đúng hành vi cũ. Mã chưa khai ở tệp quyền → dừng khởi động.
 */
export function perm(key: string): Permission {
  registerImpliedPermissions();
  const p = permissionDef(key);
  if (!p) throw new Error(`Quyền "${key}" chưa khai ở modules/phan-quyen/permissions/${key.split(':')[0]}.json`);
  return p.impliedBy ? documentPermissionOf(impliedKey(key), OP[p.impliedBy]) : (key as Permission);
}

/** Cảnh báo action ghi của module mà quyền chưa khai ở tệp quyền (HT12 không phân quyền được nút đó). */
export function checkModuleActions(module: string, actions: readonly { id: string; permission: string; effect: string }[]): string[] {
  return actions
    .filter((a) => a.effect === 'write' && a.permission !== 'public' && a.permission.includes(':') && a.permission.startsWith(`${module}:`) && !permissionDef(a.permission))
    .map((a) => `Module ${module}: action ghi ${a.id} dùng quyền ${a.permission} chưa khai ở tệp quyền`);
}
