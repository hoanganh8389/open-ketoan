// @bizcity-layer P permissions
// [2026-12-30 12:31 AM Johnny Chu - Chu Hoàng Anh] VFER-G3B — bỏ dòng gác trùng GET /reports/cash-items (quy:report-cash-flow-read khai hai lần; test 'không trùng dòng' đỏ) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-29 09:27 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò hệ thống chỉ owner + staff, gác máy chủ cho quyền chỉ ở màn (P11, screenOnly), chuyển chi nhánh = gán nơi mới + thu hồi lần gán toàn đơn vị (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 12:40 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-22 06:40 PM Nguyễn Văn Thủy] KHUNG-ERP — bảng gác lệnh dùng chung bằng quyền module (thay "lenh" trong sổ màn cũ, man-hinh.ts) (đóng góp)
/**
 * ============================================================================================================================
 * GÁC LỆNH DÙNG CHUNG (ROUTE GUARDS)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Lệnh của lõi / phân hệ dùng chung (POST /api/v1/vouchers, PUT /api/v1/tenant…) tự đòi quyền gốc (documents:write, settings:write…).
 * Bảng dưới gắn thêm QUYỀN CHI TIẾT của module cho từng lệnh, theo loại phiếu (docTypes) khi nhiều loại dùng chung một lệnh:
 *   - có quyền chi tiết → MƯỢN quyền gốc rủi ro thấp của kind trong đúng yêu cầu này (vai trò "chỉ phiếu thu" lập được phiếu thu);
 *   - bị Cấm quyền chi tiết (toàn đơn vị hoặc tại chi nhánh của yêu cầu) → 403;
 *   - không có cũng không bị Cấm → để lệnh tự kiểm quyền gốc như cũ.
 * Lệnh của module mình viết thì gác ngay ở route: requirePermission(perm('<mã>')) — không thêm vào đây.
 * Mã quyền phải khai ở modules/phan-quyen/permissions/<module>.json (cổng quyền kiểm).
 * ============================================================================================================================
 */
import type { FastifyRequest } from 'fastify';
import { sql } from 'kysely';
import type { AuthContext, Permission } from '@bizcity/platform/core/auth';
import { extraAuthz } from '@bizcity/platform/core/security/role-assignments';
import { matchPattern } from '@bizcity/platform/core/authz/engine';
import { db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { perm, permissionDef } from './permissions.js';

/** read: xem · write: lập / sửa · cancel: huỷ / xoá · export: xuất, in. */
export type GuardKind = 'read' | 'write' | 'cancel' | 'export';
export interface RouteGuard {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Đường dẫn mẫu của Fastify. */
  path: string;
  permission: string;
  kind: GuardKind;
  /** Chỉ gác các loại phiếu này (lệnh nạp chung). */
  docTypes?: string[];
  /** true: chỉ khi sửa (docKey đã có); false: chỉ khi lập mới. */
  update?: boolean;
  /** Quyền gốc rủi ro cao lệnh vẫn đòi kèm (không mượn được). */
  requires?: string;
  /** Chỉ gác khi tham số khớp — query hoặc tham số đường dẫn (:kind) — khi một lệnh phục vụ nhiều màn (account=111, direction=in…). '' = không gửi. */
  query?: Record<string, string[]>;
}

// ─── Bảng gác ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const ROUTE_GUARDS: readonly RouteGuard[] = [
  // ── Bán hàng (ban-hang)
  { method: 'POST', path: '/api/v1/documents', permission: 'ban-hang:invoice-create', kind: 'write', docTypes: ['sale'], update: false },
  { method: 'POST', path: '/api/v1/documents', permission: 'ban-hang:invoice-update', kind: 'write', docTypes: ['sale'], update: true },
  { method: 'POST', path: '/api/v1/documents', permission: 'ban-hang:return-create', kind: 'write', docTypes: ['sale_return'], update: false },
  { method: 'POST', path: '/api/v1/documents', permission: 'ban-hang:return-update', kind: 'write', docTypes: ['sale_return'], update: true },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'ban-hang:invoice-cancel', kind: 'cancel', docTypes: ['sale'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'ban-hang:return-cancel', kind: 'cancel', docTypes: ['sale_return'] },
  { method: 'GET', path: '/api/v1/reports/sales-detail', permission: 'ban-hang:report-sales-detail-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/sales-payments', permission: 'ban-hang:report-collection-by-method-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/sales-receipts', permission: 'ban-hang:report-sales-collection-reconcile-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/sales-summary', permission: 'ban-hang:report-sales-summary-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/sale-programs', permission: 'ban-hang:sales-program-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/sale-programs', permission: 'ban-hang:sales-program-create', kind: 'write' },
  { method: 'PUT', path: '/api/v1/sale-programs/:id', permission: 'ban-hang:sales-program-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/sale-programs/:id/quotas', permission: 'ban-hang:sales-program-limit-update', kind: 'write' },

  // ── Hệ thống (he-thong)
  // [2026-12-26 05:55 PM Nguyễn Văn Thủy] PHAN-QUYEN — khoá xem màn ACC1 / DM09 (ai đọc sổ là có; vị trí không đọc sổ thì không thấy màn) (đóng góp)
  { method: 'GET', path: '/api/v1/accounts', permission: 'he-thong:account-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/bank-accounts', permission: 'he-thong:bank-account-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/accounts', permission: 'he-thong:account-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/accounts/:code', permission: 'he-thong:account-delete', kind: 'cancel' },
  { method: 'PATCH', path: '/api/v1/accounts/:code', permission: 'he-thong:account-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/api-keys', permission: 'he-thong:api-key-create', kind: 'write', requires: 'users:write' },
  { method: 'DELETE', path: '/api/v1/api-keys/:id', permission: 'he-thong:api-key-revoke', kind: 'cancel', requires: 'users:write' },
  { method: 'DELETE', path: '/api/v1/bank-accounts/:code', permission: 'he-thong:bank-account-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/bank-accounts/:code', permission: 'he-thong:bank-account-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/branches', permission: 'he-thong:branch-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/branches/:code', permission: 'he-thong:branch-delete', kind: 'cancel' },
  { method: 'PATCH', path: '/api/v1/branches/:code', permission: 'he-thong:branch-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/catalog/import', permission: 'he-thong:item-import', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/catalog/price-lists/:code', permission: 'he-thong:price-list-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/catalog/price-lists/:code', permission: 'he-thong:price-list-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/catalog/price-lists/:code/branches', permission: 'he-thong:price-list-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/catalog/price-lists/:code/prices', permission: 'he-thong:price-list-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/catalog/products/:sku', permission: 'he-thong:item-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/catalog/products/:sku', permission: 'he-thong:item-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/catalog/products/import', permission: 'he-thong:item-import', kind: 'write' },
  { method: 'PUT', path: '/api/v1/catalog/sale-markups', permission: 'he-thong:price-list-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/item-classes/:kind/:code', permission: 'he-thong:item-group-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/item-classes/:kind/:code', permission: 'he-thong:item-group-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/partner-groups/:code', permission: 'he-thong:partner-group-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/partner-groups/:code', permission: 'he-thong:partner-group-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/partners', permission: 'he-thong:partner-create', kind: 'write' },
  { method: 'PUT', path: '/api/v1/partners', permission: 'he-thong:partner-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/partners/:code', permission: 'he-thong:partner-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/partners/:code', permission: 'he-thong:partner-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/partners/import', permission: 'he-thong:partner-import', kind: 'write' },
  { method: 'PUT', path: '/api/v1/products', permission: 'he-thong:item-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/products/:sku', permission: 'he-thong:item-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/products/:sku', permission: 'he-thong:item-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/products/activate', permission: 'he-thong:item-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/settings/data-lock', permission: 'he-thong:company-update', kind: 'write', requires: 'settings:write' },
  { method: 'PUT', path: '/api/v1/settings/item-auto-create', permission: 'he-thong:company-update', kind: 'write', requires: 'settings:write' },
  { method: 'PUT', path: '/api/v1/settings/posting-modes', permission: 'he-thong:company-update', kind: 'write', requires: 'settings:write' },
  { method: 'PUT', path: '/api/v1/settings/values/:key', permission: 'he-thong:company-update', kind: 'write', requires: 'settings:write' },
  { method: 'PUT', path: '/api/v1/tenant', permission: 'he-thong:company-update', kind: 'write', requires: 'settings:write' },
  { method: 'PUT', path: '/api/v1/tenant/image-blocks/:key', permission: 'he-thong:company-snapshot', kind: 'write' },
  { method: 'POST', path: '/api/v1/unit-names', permission: 'he-thong:unit-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/unit-names/:id', permission: 'he-thong:unit-delete', kind: 'cancel' },
  { method: 'PATCH', path: '/api/v1/unit-names/:id', permission: 'he-thong:unit-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/users', permission: 'he-thong:user-create', kind: 'write', requires: 'users:write' },
  { method: 'PATCH', path: '/api/v1/users/:id', permission: 'he-thong:user-update', kind: 'write', requires: 'users:write' },
  { method: 'POST', path: '/api/v1/users/:id/roles', permission: 'he-thong:user-role-assign', kind: 'write', requires: 'users:write' },
  { method: 'POST', path: '/api/v1/users/:id/roles/:assignmentId/revoke', permission: 'he-thong:user-role-assign', kind: 'write', requires: 'users:write' },
  { method: 'PUT', path: '/api/v1/warehouse-types/:code', permission: 'he-thong:warehouse-type-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/warehouse-types/ops/:op', permission: 'he-thong:warehouse-type-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/warehouses', permission: 'he-thong:warehouse-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/warehouses/:code', permission: 'he-thong:warehouse-delete', kind: 'cancel' },
  { method: 'PATCH', path: '/api/v1/warehouses/:code', permission: 'he-thong:warehouse-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/warehouses/quick', permission: 'he-thong:warehouse-create', kind: 'write' },

  // ── Kế toán (ke-toan)
  { method: 'GET', path: '/api/v1/closing/rules', permission: 'ke-toan:closing-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/closing/rules', permission: 'ke-toan:closing-config-update', kind: 'write', requires: 'settings:write' },
  { method: 'GET', path: '/api/v1/closing/rules/versions', permission: 'ke-toan:closing-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/closing/run', permission: 'ke-toan:closing-run', kind: 'write', requires: 'periods:lock' },
  { method: 'GET', path: '/api/v1/closing/runs', permission: 'ke-toan:closing-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/closing/runs/:id/sources', permission: 'ke-toan:closing-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/closing/year-end', permission: 'ke-toan:closing-prior-year', kind: 'write', requires: 'periods:lock' },
  { method: 'POST', path: '/api/v1/combined-reports', permission: 'ke-toan:financial-statement-consolidate', kind: 'write' },
  { method: 'POST', path: '/api/v1/combined-reports/:id/approve', permission: 'ke-toan:financial-statement-consolidate-approve', kind: 'write', requires: 'periods:lock' },
  { method: 'POST', path: '/api/v1/combined-reports/:id/return', permission: 'ke-toan:financial-statement-consolidate-approve', kind: 'write', requires: 'periods:lock' },
  { method: 'POST', path: '/api/v1/combined-reports/:id/submit', permission: 'ke-toan:financial-statement-consolidate', kind: 'write' },
  { method: 'GET', path: '/api/v1/cost-norms', permission: 'ke-toan:cost-norm-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/cost-norms', permission: 'ke-toan:cost-norm-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/cost-norms/copy', permission: 'ke-toan:cost-norm-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/debt-allocations', permission: 'ke-toan:debt-matching-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/debt-allocations/:id', permission: 'ke-toan:debt-matching-undo', kind: 'cancel' },
  { method: 'POST', path: '/api/v1/debt-allocations/auto', permission: 'ke-toan:debt-matching-create', kind: 'write' },
  // [2026-12-27 07:45 AM Nguyễn Văn Thủy] HT12-CHUAN — quyền xem màn gác ở máy chủ (P11): danh sách công nợ của kernel dùng chung cho CN01–CN04, BT03 (đóng góp)
  { method: 'GET', path: '/api/v1/debt-items', permission: 'ke-toan:debt-matching-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/debt-items', permission: 'ke-toan:receivable-adjustment-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/debt-items', permission: 'ke-toan:payable-adjustment-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/debt-items', permission: 'ke-toan:debt-deposit-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/debt-items', permission: 'ke-toan:debt-offset-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/documents', permission: 'ke-toan:pending-document-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/documents', permission: 'ke-toan:journal-voucher-read', kind: 'read', docTypes: ['manual'] },
  { method: 'GET', path: '/api/v1/documents', permission: 'ke-toan:opening-balance-read', kind: 'read', docTypes: ['opening'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'ke-toan:journal-voucher-cancel', kind: 'cancel', docTypes: ['manual'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'ke-toan:closing-cancel', kind: 'cancel', docTypes: ['closing'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'ke-toan:opening-balance-cancel', kind: 'cancel', docTypes: ['opening'] },
  { method: 'POST', path: '/api/v1/inventory/costing', permission: 'ke-toan:cogs-calculate', kind: 'write' },
  { method: 'GET', path: '/api/v1/inventory/costs', permission: 'ke-toan:cogs-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/opening-balances', permission: 'ke-toan:opening-balance-create', kind: 'write' },
  { method: 'PUT', path: '/api/v1/opening-balances/:id', permission: 'ke-toan:opening-balance-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/periods', permission: 'ke-toan:period-define', kind: 'write', requires: 'periods:lock' },
  { method: 'GET', path: '/api/v1/periods/lock-events', permission: 'ke-toan:period-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/periods/locks', permission: 'ke-toan:period-lock', kind: 'write', requires: 'periods:lock' },
  { method: 'PUT', path: '/api/v1/periods/locks', permission: 'ke-toan:period-lock', kind: 'write', requires: 'periods:lock' },
  { method: 'PUT', path: '/api/v1/periods/locks', permission: 'ke-toan:period-unlock', kind: 'cancel', requires: 'periods:lock' },
  { method: 'DELETE', path: '/api/v1/periods/locks/:id', permission: 'ke-toan:period-unlock', kind: 'cancel', requires: 'periods:lock' },
  { method: 'POST', path: '/api/v1/periods/unit-locks', permission: 'ke-toan:period-lock', kind: 'write', requires: 'periods:lock' },
  { method: 'GET', path: '/api/v1/reports/balance-sheet', permission: 'ke-toan:report-balance-sheet-read', kind: 'export' },
  // [2026-12-26 12:45 AM Nguyễn Văn Thủy] T07-NAP — báo cáo sổ chỉ đòi quyền gốc reports:read: vai trò giao mã chi tiết không mở được, giao quyền gốc thì mở mọi báo cáo → gắn mã chi tiết (đóng góp)
  { method: 'GET', path: '/api/v1/reports/trial-balance', permission: 'ke-toan:report-trial-balance-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/income-statement', permission: 'ke-toan:report-income-statement-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-account-ledger-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/cash-flow', permission: 'ke-toan:report-cash-flow-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/gross-profit', permission: 'ban-hang:report-gross-profit-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/periods', permission: 'ke-toan:period-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/reports/cost-vs-norm', permission: 'ke-toan:cost-norm-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/reports/debt-by-term', permission: 'ke-toan:report-debt-by-due-date-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/journal', permission: 'ke-toan:report-general-journal-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/notes', permission: 'ke-toan:report-financial-notes-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/period-readiness', permission: 'ke-toan:period-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/vouchers', permission: 'ke-toan:journal-voucher-create', kind: 'write', docTypes: ['manual'] },
  { method: 'PUT', path: '/api/v1/vouchers/:id', permission: 'ke-toan:journal-voucher-update', kind: 'write', docTypes: ['manual'] },
  { method: 'POST', path: '/api/v1/vouchers/:id/approve', permission: 'ke-toan:journal-voucher-approve', kind: 'write', docTypes: ['manual'] },

  // ── Kho (kho)
  { method: 'GET', path: '/api/v1/kho/ton-theo-hoa-don', permission: 'kho:report-stock-by-invoice-read', kind: 'export' },

  // ── Mua hàng (mua-hang)
  { method: 'GET', path: '/api/v1/ai/cau-hinh', permission: 'mua-hang:ai-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/ai/cau-hinh', permission: 'mua-hang:ai-config-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/ai/hop-dong/gan', permission: 'mua-hang:ai-recognize', kind: 'write' },
  { method: 'POST', path: '/api/v1/ai/hop-dong/nhan-dien', permission: 'mua-hang:ai-recognize', kind: 'write' },
  { method: 'GET', path: '/api/v1/ai/mau-hoc', permission: 'mua-hang:ai-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/ai/mau-hoc', permission: 'mua-hang:ai-config-update', kind: 'write' },
  { method: 'GET', path: '/api/v1/ai/mau-hoc/goi-y', permission: 'mua-hang:ai-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/ai/nhat-ky', permission: 'mua-hang:ai-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/ai/nhat-ky/:id', permission: 'mua-hang:ai-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/ai/nhat-ky/:id/ap-dung', permission: 'mua-hang:ai-recognize', kind: 'write' },
  { method: 'POST', path: '/api/v1/ai/thu-ket-noi', permission: 'mua-hang:ai-config-update', kind: 'write' },
  { method: 'GET', path: '/api/v1/ai/trang-thai', permission: 'mua-hang:ai-recognize', kind: 'write' },
  { method: 'GET', path: '/api/v1/purchase/branch-contracts', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/purchase/contract-applications', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contract-applications/:id/approve', permission: 'mua-hang:contract-approve', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contract-applications/:id/cancel', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contract-applications/:id/reject', permission: 'mua-hang:contract-approve', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contract-applications/:id/submit', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contract-applications/cancel-drafts', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'GET', path: '/api/v1/purchase/contract-audit', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/contract-execution', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/contract-execution-units', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/contract-pending', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/contract-prices', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/contract-progress', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/purchase/contracts', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/adopt-prices', permission: 'mua-hang:purchase-price-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/purchase/contracts/appendices', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/appendices/approve', permission: 'mua-hang:contract-approve', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/appendices/cancel', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/appendices/reject', permission: 'mua-hang:contract-approve', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/appendices/submit', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/approve', permission: 'mua-hang:contract-approve', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/cancel', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/import', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/reject', permission: 'mua-hang:contract-approve', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/contracts/submit', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/documents/:id/override', permission: 'mua-hang:document-approve-exception', kind: 'write', requires: 'payments:approve' },
  { method: 'POST', path: '/api/v1/purchase/documents/:id/review-outside', permission: 'mua-hang:document-approve-exception', kind: 'write', requires: 'payments:approve' },
  { method: 'POST', path: '/api/v1/purchase/invoices/:id/xu-ly-thay-the', permission: 'mua-hang:supplier-invoice-update', kind: 'write' },
  { method: 'GET', path: '/api/v1/purchase/invoices/thay-the', permission: 'mua-hang:supplier-invoice-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/purchase/policies', permission: 'mua-hang:policy-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/purchase/policies/:id', permission: 'mua-hang:policy-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/purchase/policies/:id', permission: 'mua-hang:policy-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/policies/:id/comment', permission: 'mua-hang:policy-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/policies/:id/lifecycle', permission: 'mua-hang:policy-approve', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/policies/:id/transfer-limit', permission: 'mua-hang:credit-limit-adjust', kind: 'write' },
  { method: 'PUT', path: '/api/v1/purchase/policies/:id/week-limit', permission: 'mua-hang:credit-limit-adjust', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/policies/branch-share', permission: 'mua-hang:contract-update', kind: 'write' },
  { method: 'GET', path: '/api/v1/purchase/policy-execution', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/purchase/settings', permission: 'mua-hang:setting-update', kind: 'write', requires: 'settings:write' },
  { method: 'POST', path: '/api/v1/purchase/supplier-products', permission: 'mua-hang:purchase-price-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/purchase/supplier-products/:id', permission: 'mua-hang:purchase-price-update', kind: 'write' },
  { method: 'GET', path: '/api/v1/purchase/variants', permission: 'mua-hang:variant-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/purchase/variants', permission: 'mua-hang:variant-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/stock/formulas/:branchCode', permission: 'mua-hang:order-formula-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/stock/init/max/import', permission: 'mua-hang:opening-data-import', kind: 'write' },
  { method: 'POST', path: '/api/v1/stock/init/prices/import', permission: 'mua-hang:opening-data-import', kind: 'write' },
  { method: 'POST', path: '/api/v1/stock/init/reconcile/import', permission: 'mua-hang:opening-data-import', kind: 'write' },

  // ── Quỹ (quy)
  { method: 'GET', path: '/api/v1/documents', permission: 'quy:receipt-voucher-read', kind: 'read', docTypes: ['receipt'] },
  { method: 'GET', path: '/api/v1/documents', permission: 'quy:payment-voucher-read', kind: 'read', docTypes: ['payment'] },
  { method: 'GET', path: '/api/v1/documents', permission: 'quy:bank-credit-read', kind: 'read', docTypes: ['bank_receipt'] },
  { method: 'GET', path: '/api/v1/documents', permission: 'quy:bank-debit-read', kind: 'read', docTypes: ['bank_payment'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'quy:receipt-voucher-cancel', kind: 'cancel', docTypes: ['receipt'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'quy:payment-voucher-cancel', kind: 'cancel', docTypes: ['payment'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'quy:bank-credit-cancel', kind: 'cancel', docTypes: ['bank_receipt'] },
  { method: 'POST', path: '/api/v1/documents/cancel', permission: 'quy:bank-debit-cancel', kind: 'cancel', docTypes: ['bank_payment'] },
  { method: 'GET', path: '/api/v1/reports/cash-items', permission: 'quy:report-cash-flow-read', kind: 'export' },
  { method: 'POST', path: '/api/v1/vouchers', permission: 'quy:receipt-voucher-create', kind: 'write', docTypes: ['receipt'] },
  { method: 'POST', path: '/api/v1/vouchers', permission: 'quy:payment-voucher-create', kind: 'write', docTypes: ['payment'] },
  { method: 'POST', path: '/api/v1/vouchers', permission: 'quy:bank-credit-create', kind: 'write', docTypes: ['bank_receipt'] },
  { method: 'POST', path: '/api/v1/vouchers', permission: 'quy:bank-debit-create', kind: 'write', docTypes: ['bank_payment'] },
  { method: 'PUT', path: '/api/v1/vouchers/:id', permission: 'quy:receipt-voucher-update', kind: 'write', docTypes: ['receipt'] },
  { method: 'PUT', path: '/api/v1/vouchers/:id', permission: 'quy:payment-voucher-update', kind: 'write', docTypes: ['payment'] },
  { method: 'PUT', path: '/api/v1/vouchers/:id', permission: 'quy:bank-credit-update', kind: 'write', docTypes: ['bank_receipt'] },
  { method: 'PUT', path: '/api/v1/vouchers/:id', permission: 'quy:bank-debit-update', kind: 'write', docTypes: ['bank_payment'] },
  { method: 'POST', path: '/api/v1/vouchers/:id/approve', permission: 'quy:receipt-voucher-approve', kind: 'write', docTypes: ['receipt'] },
  { method: 'POST', path: '/api/v1/vouchers/:id/approve', permission: 'quy:payment-voucher-approve', kind: 'write', docTypes: ['payment'] },
  { method: 'POST', path: '/api/v1/vouchers/:id/approve', permission: 'quy:bank-credit-approve', kind: 'write', docTypes: ['bank_receipt'] },
  { method: 'POST', path: '/api/v1/vouchers/:id/approve', permission: 'quy:bank-debit-approve', kind: 'write', docTypes: ['bank_payment'] },

  // ── Tài sản (tai-san)
  { method: 'POST', path: '/api/v1/asset-categories', permission: 'tai-san:asset-type-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/asset-categories/:code', permission: 'tai-san:asset-type-delete', kind: 'cancel' },
  { method: 'PATCH', path: '/api/v1/asset-categories/:code', permission: 'tai-san:asset-type-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/asset-events/:id', permission: 'tai-san:asset-event-delete', kind: 'cancel' },
  { method: 'POST', path: '/api/v1/asset-events/:id/transfer-posting', permission: 'tai-san:asset-card-post', kind: 'write' },
  { method: 'POST', path: '/api/v1/assets', permission: 'tai-san:asset-card-create', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/assets/:code', permission: 'tai-san:asset-card-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/assets/:code', permission: 'tai-san:asset-card-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/assets/:code/events', permission: 'tai-san:asset-event-create', kind: 'write' },
  { method: 'PUT', path: '/api/v1/assets/:code/override', permission: 'tai-san:depreciation-manual-update', kind: 'write', requires: 'periods:lock' },
  { method: 'PUT', path: '/api/v1/assets/:code/photo', permission: 'tai-san:asset-card-update', kind: 'write' },
  { method: 'POST', path: '/api/v1/assets/:code/postings', permission: 'tai-san:asset-card-post', kind: 'write' },
  { method: 'POST', path: '/api/v1/assets/depreciation', permission: 'tai-san:depreciation-calculate', kind: 'write' },
  { method: 'POST', path: '/api/v1/assets/import', permission: 'tai-san:asset-card-create', kind: 'write' },
  { method: 'GET', path: '/api/v1/assets/register', permission: 'tai-san:depreciation-read', kind: 'read' },
  // [2026-12-31 12:21 AM Nguyễn Văn Thủy] VFER-V6 — quét 403 31/12: KT tài sản (không reports:read) 403 ở màn chi phí trả trước / CCDC theo kỳ — gác bằng quyền xem khấu hao / phân bổ (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  { method: 'GET', path: '/api/v1/assets/ky', permission: 'tai-san:depreciation-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/assets/ky', permission: 'tai-san:prepaid-expense-read', kind: 'read', query: {kind: ['prepaid']} },

  // [2026-12-31 01:18 AM Nguyễn Văn Thủy] VFER-V6 — quét 403 31/12: KT công nợ (xem yêu cầu thanh toán, không documents:read) 403 khi đọc ngưỡng duyệt cấp hai ở màn Yêu cầu thanh toán (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  { method: 'GET', path: '/api/v1/payment-request-settings', permission: 'ke-toan:payment-request-read', kind: 'read' },

  // ── Thuế (thue)
  { method: 'GET', path: '/api/v1/reports/khong-xuat-vat', permission: 'thue:report-non-vat-sales-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/reports/khong-xuat-vat/chi-tiet', permission: 'thue:report-non-vat-sales-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/risky-taxpayers', permission: 'thue:risky-invoice-read', kind: 'read' },
  { method: 'PUT', path: '/api/v1/risky-taxpayers', permission: 'thue:risky-invoice-update', kind: 'write' },
  { method: 'DELETE', path: '/api/v1/risky-taxpayers/:id', permission: 'thue:risky-invoice-delete', kind: 'cancel' },
  { method: 'GET', path: '/api/v1/tax-info', permission: 'thue:tax-info-read', kind: 'read' },
  { method: 'DELETE', path: '/api/v1/tax-info/:eventId', permission: 'thue:tax-info-delete', kind: 'cancel' },
  { method: 'PUT', path: '/api/v1/tax-info/:eventId', permission: 'thue:tax-info-update', kind: 'write' },
  { method: 'PUT', path: '/api/v1/taxpayer', permission: 'thue:taxpayer-update', kind: 'write' },

  // [2026-12-26 03:30 PM Nguyễn Văn Thủy] PHAN-QUYEN — khai là phải dùng: mỗi báo cáo / màn xem gắn đúng mã chi tiết của màn, phân biệt theo tham số query khi nhiều màn dùng chung một lệnh (đóng góp)
  // ── Sổ chi tiết tài khoản: mỗi màn một tài khoản
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-general-ledger-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'quy:report-cash-book-read', kind: 'export', query: {account: ['111']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'quy:report-cash-detail-ledger-read', kind: 'export', query: {account: ['111']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'quy:report-bank-book-read', kind: 'export', query: {account: ['112']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-loan-ledger-read', kind: 'export', query: {account: ['341']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-equity-detail-read', kind: 'export', query: {account: ['411']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-debt-ledger-read', kind: 'export', query: {kind: ['partner']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-receivable-detail-read', kind: 'export', query: {account: ['131']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-payable-detail-read', kind: 'export', query: {account: ['331']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'ke-toan:report-internal-debt-detail-read', kind: 'export', query: {account: ['1368']} },
  { method: 'GET', path: '/api/v1/reports/account-ledger', permission: 'kho:report-ledger-reconcile-read', kind: 'export', query: {account: ['151', '152', '153', '154', '155', '156', '1561', '1562', '1567', '157', '158']} },
  // ── Công nợ
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-debt-by-partner-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-debt-ledger-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-receivable-read', kind: 'export', query: {account: ['131']} },
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-receivable-detail-read', kind: 'export', query: {account: ['131']} },
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-payable-read', kind: 'export', query: {account: ['331']} },
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-payable-detail-read', kind: 'export', query: {account: ['331']} },
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-internal-debt-read', kind: 'export', query: {account: ['1368']} },
  { method: 'GET', path: '/api/v1/reports/partner-balances', permission: 'ke-toan:report-internal-debt-detail-read', kind: 'export', query: {account: ['1368']} },
  { method: 'GET', path: '/api/v1/reports/aging-due', permission: 'ke-toan:report-debt-aging-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/aging-due', permission: 'ke-toan:report-debt-aging-current-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/aging-due', permission: 'ke-toan:report-debt-aging-overdue-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/debt-by-item', permission: 'ke-toan:report-debt-by-item-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/debt-by-employee', permission: 'ke-toan:report-debt-by-employee-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/sales-journal', permission: 'ke-toan:report-sales-journal-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/purchase-journal', permission: 'ke-toan:report-purchase-journal-read', kind: 'export' },
  // ── Quỹ, tiền gửi
  { method: 'GET', path: '/api/v1/reports/cash-journal', permission: 'quy:report-receipt-journal-read', kind: 'export', query: {direction: ['in']} },
  { method: 'GET', path: '/api/v1/reports/cash-journal', permission: 'quy:report-payment-journal-read', kind: 'export', query: {direction: ['out']} },
  { method: 'GET', path: '/api/v1/reports/cash-balances', permission: 'quy:report-daily-balance-read', kind: 'export', query: {accounts: ['111,112,113']} },
  { method: 'GET', path: '/api/v1/reports/cash-balances', permission: 'quy:report-bank-balance-read', kind: 'export', query: {accounts: ['112']} },
  { method: 'GET', path: '/api/v1/reports/cash-balances', permission: 'quy:report-cash-flow-read', kind: 'export', query: {accounts: ['']} },
  { method: 'GET', path: '/api/v1/reports/cash-payments-by-item', permission: 'quy:report-payment-journal-by-item-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/voucher-listing', permission: 'ke-toan:report-document-listing-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/voucher-listing', permission: 'quy:report-internal-transfer-read', kind: 'export', query: {account: ['11']} },
  { method: 'GET', path: '/api/v1/payment-requests', permission: 'ke-toan:payment-request-read', kind: 'read' },
  // ── Tổng hợp, chi phí, hợp đồng
  { method: 'GET', path: '/api/v1/reports/posting-summary', permission: 'ke-toan:report-document-summary-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/document-checks', permission: 'ke-toan:report-document-check-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/trial-balance', permission: 'ke-toan:report-general-ledger-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/trial-balance', permission: 'ke-toan:report-trial-balance-by-branch-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/income-statement', permission: 'ke-toan:report-income-by-branch-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/profit-by-department', permission: 'ke-toan:report-income-by-store-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/expense-by-dimension', permission: 'ke-toan:report-cost-by-item-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/expense-detail', permission: 'ke-toan:report-cost-by-item-detail-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/expense-item-branch', permission: 'ke-toan:report-account-by-cost-item-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/dimension-summary', permission: 'ke-toan:report-employee-contract-unit-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/profit-by-contract', permission: 'ke-toan:report-contract-profit-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/profit-by-contract', permission: 'ke-toan:report-contract-profit-detail-read', kind: 'export' },
  // ── Thuế
  { method: 'GET', path: '/api/v1/reports/tax-summary', permission: 'thue:report-vat-annual-summary-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/sales-invoices', permission: 'thue:report-output-invoices-read', kind: 'export', query: {direction: ['output', '']} },
  { method: 'GET', path: '/api/v1/reports/sales-invoices', permission: 'thue:report-input-invoices-read', kind: 'export', query: {direction: ['input']} },
  { method: 'GET', path: '/api/v1/vat-returns', permission: 'thue:vat-return-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/vat-returns/build', permission: 'thue:vat-return-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/taxpayer', permission: 'thue:vat-return-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/taxpayer', permission: 'thue:taxpayer-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/cit-returns/build', permission: 'thue:cit-finalization-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/authority-invoices/reconcile', permission: 'thue:authority-invoice-read', kind: 'read' },
  // ── Tài sản
  { method: 'GET', path: '/api/v1/assets', permission: 'tai-san:asset-card-read', kind: 'read', query: {kind: ['fixed_asset']} },
  { method: 'GET', path: '/api/v1/assets', permission: 'tai-san:asset-disposal-read', kind: 'read', query: {kind: ['fixed_asset']} },
  { method: 'GET', path: '/api/v1/assets', permission: 'tai-san:tool-read', kind: 'read', query: {kind: ['tool']} },
  { method: 'GET', path: '/api/v1/assets', permission: 'tai-san:tool-disposal-read', kind: 'read', query: {kind: ['tool']} },
  { method: 'GET', path: '/api/v1/assets', permission: 'tai-san:prepaid-expense-read', kind: 'read', query: {kind: ['prepaid']} },
  { method: 'GET', path: '/api/v1/assets', permission: 'tai-san:prepaid-disposal-read', kind: 'read', query: {kind: ['prepaid']} },
  { method: 'GET', path: '/api/v1/asset-events', permission: 'tai-san:asset-event-read', kind: 'read', query: {kind: ['revaluation']} },
  { method: 'GET', path: '/api/v1/asset-events', permission: 'tai-san:asset-transfer-read', kind: 'read', query: {kind: ['transfer']} },
  { method: 'GET', path: '/api/v1/asset-events', permission: 'tai-san:asset-count-read', kind: 'read', query: {kind: ['audit']} },
  { method: 'GET', path: '/api/v1/assets/register', permission: 'ke-toan:report-fixed-asset-register-read', kind: 'export', query: {kind: ['fixed_asset']} },
  { method: 'GET', path: '/api/v1/assets/register', permission: 'ke-toan:report-prepaid-allocation-read', kind: 'export', query: {kind: ['tool', 'prepaid']} },
  { method: 'GET', path: '/api/v1/assets/register', permission: 'ke-toan:report-fixed-asset-summary-read', kind: 'export', query: {kind: ['']} },
  { method: 'GET', path: '/api/v1/assets/register', permission: 'ke-toan:report-asset-tool-tracking-read', kind: 'export', query: {kind: ['']} },
  // ── Kho, mua hàng, bán hàng
  { method: 'GET', path: '/api/v1/inventory/item-ledger', permission: 'ke-toan:report-item-ledger-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/inventory/item-ledger', permission: 'kho:report-stock-card-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/inventory/stock-movement', permission: 'ke-toan:report-inventory-summary-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/inventory/stock-movement', permission: 'ke-toan:report-stock-multi-warehouse-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/inventory/stock-movement', permission: 'kho:report-ledger-reconcile-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/reports/stock-transfers', permission: 'ke-toan:report-stock-transfer-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/lots', permission: 'kho:report-stock-by-lot-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/lots', permission: 'kho:report-internal-control-read', kind: 'export' },
  { method: 'GET', path: '/api/v1/stock/order-analysis', permission: 'mua-hang:report-order-analysis-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/stock/order-analysis', permission: 'mua-hang:order-formula-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/stock/formulas/:branchCode', permission: 'mua-hang:order-formula-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/stock/transfer-analysis', permission: 'kho:report-transfer-analysis-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/summary', permission: 'mua-hang:report-summary-by-branch-read', kind: 'read', query: {groupBy: ['branch']} },
  { method: 'GET', path: '/api/v1/purchase/summary', permission: 'mua-hang:report-summary-by-group-read', kind: 'read', query: {groupBy: ['brand', 'industry', 'group']} },
  { method: 'GET', path: '/api/v1/purchase/logs', permission: 'mua-hang:report-activity-log-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/bieu-do/ban-hang', permission: 'ban-hang:sales-chart-read', kind: 'export' },
  // ── Màn xem: chứng từ tiền, sổ cái, danh mục (mỗi màn một mã)
  { method: 'GET', path: '/api/v1/documents', permission: 'quy:cash-transaction-read', kind: 'read', docTypes: ['receipt', 'payment'] },
  { method: 'GET', path: '/api/v1/documents', permission: 'quy:bank-transaction-read', kind: 'read', docTypes: ['bank_receipt', 'bank_payment'] },
  { method: 'GET', path: '/api/v1/ledger/entries', permission: 'ke-toan:ledger-entry-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/ledger/vouchers', permission: 'ke-toan:check-entry-orphan-read', kind: 'read', query: { mode: ['unlinked'] } },
  { method: 'GET', path: '/api/v1/ledger/vouchers', permission: 'ke-toan:check-entry-line-mismatch-read', kind: 'read', query: { mode: ['unbalanced'] } },
  { method: 'GET', path: '/api/v1/ledger/vouchers', permission: 'ke-toan:check-entry-source-mismatch-read', kind: 'read', query: { mode: ['source-diff'] } },
  { method: 'GET', path: '/api/v1/voucher-templates', permission: 'ke-toan:entry-template-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/voucher-recurrences', permission: 'ke-toan:recurring-entry-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/default-data', permission: 'ke-toan:source-data-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/inventory/costing/formula', permission: 'ke-toan:cogs-formula-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/assets/plan', permission: 'tai-san:depreciation-plan-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/asset-categories', permission: 'tai-san:asset-type-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/long-term-balances', permission: 'thue:long-term-classification-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/settings', permission: 'mua-hang:setting-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/purchase/contracts', permission: 'he-thong:catalog-contract-read', kind: 'read', query: { type: ['all'] } },
  { method: 'GET', path: '/api/v1/settings/overview', permission: 'he-thong:setting-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/help/cards', permission: 'he-thong:guide-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/partners', permission: 'he-thong:catalog-supplier-read', kind: 'read', query: { kind: ['supplier'] } },
  { method: 'GET', path: '/api/v1/tax-codes', permission: 'he-thong:catalog-tax-rate-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/posting/scheme', permission: 'he-thong:setting-posting-rule-read', kind: 'read' },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-employee-read', kind: 'read', query: { kind: ['employee'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-contract-type-read', kind: 'read', query: { kind: ['contract_type'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-cost-item-read', kind: 'read', query: { kind: ['cost_item'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-cash-category-read', kind: 'read', query: { kind: ['cash_item'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-case-read', kind: 'read', query: { kind: ['case'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-project-read', kind: 'read', query: { kind: ['project'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-tool-group-read', kind: 'read', query: { kind: ['tool_group'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-capital-source-read', kind: 'read', query: { kind: ['capital_source'] } },
  { method: 'GET', path: '/api/v1/dimensions/:kind', permission: 'he-thong:catalog-usage-purpose-read', kind: 'read', query: { kind: ['usage_purpose'] } },
  // [2026-12-26 05:14 PM Nguyễn Văn Thủy] PHAN-QUYEN — người đóng ngày cửa hàng (pos:close-day) xem được bản đọc đóng ngày mà không cần documents:read toàn đơn vị (đóng góp)
  { method: 'GET', path: '/api/v1/ke-toan/store-day', permission: 'pos:close-day', kind: 'read' },
  // [2026-12-26 05:17 PM Nguyễn Văn Thủy] PHAN-QUYEN — mẫu điều khoản hợp đồng: người xem hợp đồng mua đọc được (đóng góp)
  { method: 'GET', path: '/api/v1/purchase/contract-term-templates', permission: 'mua-hang:contract-read', kind: 'read' },
  { method: 'POST', path: '/api/v1/purchase/invoices', permission: 'mua-hang:supplier-invoice-create', kind: 'write' },
  { method: 'POST', path: '/api/v1/purchase/invoices/:id/cancel', permission: 'mua-hang:supplier-invoice-cancel', kind: 'cancel' },
];

// ─── Kiểm lệnh ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Quyền gốc RỦI RO THẤP được mượn theo kind. Không bao giờ mượn quyền rủi ro cao (users:write, settings:write, periods:lock…). */
const BORROW: Record<GuardKind, Permission[]> = {
  read: ['catalog:read', 'documents:read', 'reports:read', 'ledger:read'],
  export: ['catalog:read', 'documents:read', 'reports:read', 'ledger:read'],
  write: ['catalog:read', 'catalog:write', 'documents:read', 'documents:write'],
  cancel: ['catalog:read', 'catalog:write', 'documents:read', 'documents:write'],
};
const routeKey = (method: string, path: string) => `${method} ${path}`;
const byRoute = new Map<string, RouteGuard[]>();
for (const g of ROUTE_GUARDS) byRoute.set(routeKey(g.method, g.path), [...(byRoute.get(routeKey(g.method, g.path)) ?? []), g]);

/** Loại phiếu của yêu cầu: docType trong thân / query → theo khoá chứng từ (docKey) → theo mã sự việc (:id của /vouchers). */
async function docTypeOf(req: FastifyRequest, tenantId: string): Promise<string | null> {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const query = (req.query ?? {}) as Record<string, unknown>;
  for (const v of [body.docType, query.docType]) if (typeof v === 'string' && v) return v;
  const key = typeof body.docKey === 'string' ? body.docKey : null;
  if (key) return (await sql<{ t: string }>`SELECT doc_type AS t FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${key}`.execute(db)).rows[0]?.t ?? null;
  const id = (req.params as { id?: unknown } | undefined)?.id;
  if ((req.routeOptions?.url ?? '').startsWith('/api/v1/vouchers/:id') && id !== undefined && /^\d+$/.test(String(id))) {
    return (await sql<{ t: string }>`SELECT doc_type AS t FROM accounting_events WHERE tenant_id = ${tenantId} AND id = ${String(id)}`.execute(db)).rows[0]?.t ?? null;
  }
  return null;
}

/** Chứng từ của yêu cầu (docKey trong thân) đã có trong sổ chưa — gửi lại cùng docKey là SỬA. */
async function docKeyExists(req: FastifyRequest, tenantId: string): Promise<boolean> {
  const key = (req.body as { docKey?: unknown } | undefined)?.docKey;
  if (typeof key !== 'string' || !key) return false;
  return (await sql`SELECT 1 FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${key} LIMIT 1`.execute(db)).rows.length > 0;
}

/** Tham số của yêu cầu (đường dẫn + query) khớp mọi điều kiện của dòng gác (thiếu tham số = ''). */
function khopQuery(req: FastifyRequest, q: Record<string, string[]>): boolean {
  const query = { ...((req.params ?? {}) as Record<string, unknown>), ...((req.query ?? {}) as Record<string, unknown>) };
  return Object.entries(q).every(([k, vs]) => vs.includes(query[k] === undefined || query[k] === null ? '' : String(query[k])));
}

/** Móc toàn app (sau khi áp quyền chi nhánh): áp bảng gác cho yêu cầu. `extraDeny` = Cấm của vai trò gán tại chi nhánh của yêu cầu. */
export async function checkRouteGuards(req: FastifyRequest, auth: AuthContext, extraDeny: readonly string[] = []): Promise<void> {
  const list = byRoute.get(routeKey(req.method, req.routeOptions?.url ?? ''));
  if (!list?.length) return;
  const type = list.some((g) => g.docTypes) ? await docTypeOf(req, auth.tenantId) : null;
  const exists = list.some((g) => g.update !== undefined) ? await docKeyExists(req, auth.tenantId) : false;
  let deny: string[] | null = null;
  const denyList = async () => (deny ??= [
    ...(auth.kind === 'user' && auth.actor.startsWith('user:') ? (await extraAuthz(auth.actor.slice(5))).deny : []), ...extraDeny,
  ]);
  for (const g of list) {
    if (g.docTypes && (!type || !g.docTypes.includes(type))) continue;
    if (g.update !== undefined && g.update !== exists) continue;
    if (g.query && !khopQuery(req, g.query)) continue;
    const p = perm(g.permission);
    if (auth.permissions.has(p)) {
      const d = await denyList();
      for (const b of BORROW[g.kind]) if (!d.some((x) => matchPattern(x, b))) (auth.permissions as Set<Permission>).add(b);
      continue;
    }
    if (!(await denyList()).some((x) => matchPattern(x, p))) continue;
    throw Errors.forbidden(`Không có quyền "${permissionDef(g.permission)?.label ?? g.permission}" (${p})`);
  }
}
