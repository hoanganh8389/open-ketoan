// @bizcity-layer P permissions
// [2026-12-23 12:40 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — Bàn làm việc theo vai trên Workspace Framework của lõi: nguồn việc + bàn mẫu theo vai, thay bộ đếm việc tự viết (đóng góp)
/**
 * ============================================================================================================================
 * BÀN LÀM VIỆC THEO VAI (khai trên khung của lõi, không có máy riêng)
 * ----------------------------------------------------------------------------------------------------------------------------
 *   TASKS               việc cần làm đếm từ sổ chứng từ chung (loại × trạng thái), mỗi việc gác bằng MỘT mã quyền ở modules/phan-quyen/permissions
 *   defineWorkspaceSource  mỗi việc là một nguồn `<module>.<việc>`; luôn lọc bằng c.where(...) TRƯỚC khi đếm (ghế chỉ thấy nơi của ghế)
 *   defineDesk          mỗi vai hệ thống một bàn; khối của bàn = việc có mã quyền mà vai đó được cấp mặc định (khai `roles` trong tệp quyền)
 * Lõi (createServer({ workspace: true })) lo ghế, phạm vi, kiểm quyền từng khối, nhãn: GET /api/v1/workspace, /api/v1/workspace/blocks/:block.
 * Bàn chỉ là khai báo: không cấp quyền nào. Thêm việc = thêm một dòng TASKS với mã quyền đã khai (cổng quyền kiểm).
 * ============================================================================================================================
 */
import { sql } from 'kysely';
import { defineDesk, defineMessages, defineWorkspaceSource, type WorkspaceSourceContext } from '@bizcity/module-sdk';
import { permissionDef } from './permissions.js';

// ─── Việc cần làm (đếm từ sổ chứng từ chung) ───────────────────────────────────────────────────────────────────────────────
export type TaskLevel = 'error' | 'warning' | 'info';
export interface TaskRule {
  /** `<module>.<việc>`: phần đầu là module của mã quyền (module tắt ⇒ khối báo nguồn không có). */
  key: string;
  /** Nhóm menu trái hiện việc (apps/web/src/screens). */
  area: string;
  label: string;
  /** Nhãn tiếng Anh (bản dịch của nhãn). */
  labelEn: string;
  docTypes: string[]; statuses: string[];
  /** Ai thấy việc: người có quyền này ở nơi của ghế (thường là quyền xử lý bước tiếp theo). */
  permission: string;
  level: TaskLevel;
  openAt: string;
}
export const TASKS: readonly TaskRule[] = [
  { key: 'quy.transfer-in-transit', area: 'tien-gui', label: 'Chuyển tiền nội bộ chưa nhận', labelEn: 'Internal transfers not yet received', docTypes: ['finance.transfer'], statuses: ['approved', 'in_progress'], permission: 'quy:internal-transfer-read', level: 'info', openAt: '/quy/phieu-chuyen-tien' },
  { key: 'mua-hang.order-pending', area: 'mua-hang', label: 'Đơn mua chờ duyệt', labelEn: 'Purchase orders awaiting approval', docTypes: ['purchase.order'], statuses: ['pending'], permission: 'mua-hang:document-approve', level: 'warning', openAt: '/mua-hang/tong-hop?loai=order&trang-thai=pending_approval' },
  { key: 'mua-hang.order-not-received', area: 'mua-hang', label: 'Đơn mua chưa nhận đủ hàng', labelEn: 'Purchase orders not fully received', docTypes: ['purchase.order'], statuses: ['approved', 'in_progress'], permission: 'mua-hang:document-create', level: 'info', openAt: '/mua-hang/tong-hop?loai=order' },
  { key: 'mua-hang.receipt-pending', area: 'mua-hang', label: 'Phiếu nhập mua chờ duyệt', labelEn: 'Purchase receipts awaiting approval', docTypes: ['inventory.receipt'], statuses: ['pending'], permission: 'mua-hang:document-approve', level: 'warning', openAt: '/mua-hang/tong-hop?loai=receipt&trang-thai=pending_approval' },
  { key: 'mua-hang.item-match-pending', area: 'mua-hang', label: 'Ghép mã hàng nhà cung cấp chờ duyệt', labelEn: 'Supplier item matches awaiting approval', docTypes: ['inventory.item_mapping'], statuses: ['pending'], permission: 'mua-hang:supplier-invoice-update', level: 'warning', openAt: '/mua-hang/hoa-don-ncc' },
  { key: 'mua-hang.rebate-open', area: 'mua-hang', label: 'Chiết khấu, thưởng NCC chưa chốt', labelEn: 'Supplier rebates not finalised', docTypes: ['purchase.rebate'], statuses: ['draft', 'pending'], permission: 'mua-hang:document-update', level: 'info', openAt: '/mua-hang/thuong' },
  { key: 'phieu-ban.sales-voucher-draft', area: 'ban-hang', label: 'Phiếu bán nhập tay còn nháp', labelEn: 'Manual sales vouchers still in draft', docTypes: ['sales.invoice'], statuses: ['draft'], permission: 'phieu-ban:read', level: 'info', openAt: '/app/phieu-ban/don-dat-hang' },
  { key: 'kho.transfer-pending', area: 'kho', label: 'Phiếu chuyển kho chờ duyệt xuất', labelEn: 'Stock transfers awaiting issue approval', docTypes: ['inventory.transfer'], statuses: ['pending'], permission: 'kho:transfer-approve-issue', level: 'warning', openAt: '/kho/chuyen-kho' },
  { key: 'kho.transfer-in-transit', area: 'kho', label: 'Hàng đang đi đường, chờ nhận', labelEn: 'Goods in transit awaiting receipt', docTypes: ['inventory.transfer'], statuses: ['approved', 'in_progress'], permission: 'kho:transfer-receive', level: 'warning', openAt: '/kho/chuyen-kho' },
  { key: 'kho.stock-count-open', area: 'kho', label: 'Phiếu kiểm kê chưa xong', labelEn: 'Stock counts not finished', docTypes: ['inventory.count', 'stock.count'], statuses: ['draft', 'pending', 'in_progress'], permission: 'kho:stock-count-update', level: 'info', openAt: '/kho/kiem-ke' },
  { key: 'ke-toan.journal-voucher-pending', area: 'tong-hop', label: 'Phiếu điều chỉnh kế toán chờ duyệt', labelEn: 'Accounting adjustments awaiting approval', docTypes: ['accounting.journal'], statuses: ['pending'], permission: 'ke-toan:journal-voucher-approve', level: 'warning', openAt: '/nghiep-vu/phieu-ke-toan' },
  { key: 'mua-hang.contract-appendix-pending', area: 'danh-muc', label: 'Phụ lục hợp đồng chờ duyệt', labelEn: 'Contract appendices awaiting approval', docTypes: ['contract.appendix'], statuses: ['pending'], permission: 'mua-hang:contract-approve', level: 'warning', openAt: '/mua-hang/hop-dong' },
  { key: 'mua-hang.policy-pending', area: 'danh-muc', label: 'Chính sách thương mại chờ duyệt', labelEn: 'Trade policies awaiting approval', docTypes: ['pricing.policy'], statuses: ['pending'], permission: 'mua-hang:policy-approve', level: 'warning', openAt: '/mua-hang/chinh-sach' },
  { key: 'mua-hang.contract-draft', area: 'danh-muc', label: 'Hợp đồng mua đang soạn', labelEn: 'Purchase contracts in draft', docTypes: ['purchase.contract'], statuses: ['draft'], permission: 'mua-hang:contract-update', level: 'info', openAt: '/mua-hang/hop-dong' },
  { key: 'quy.payment-request-pending', area: 'he-thong', label: 'Đề nghị thanh toán chờ duyệt', labelEn: 'Payment requests awaiting approval', docTypes: ['finance.payment_request'], statuses: ['pending'], permission: 'quy:payment-voucher-approve', level: 'warning', openAt: '/cong-no/yeu-cau-thanh-toan' },
  { key: 'quy.customer-transfer-unconfirmed', area: 'he-thong', label: 'Tiền khách chuyển chờ xác nhận', labelEn: 'Customer transfers awaiting confirmation', docTypes: ['finance.customer_receipt'], statuses: ['pending'], permission: 'quy:bank-credit-approve', level: 'warning', openAt: '/quy/thu-chi-tien-gui' },
  { key: 'quy.cash-payment-pending', area: 'he-thong', label: 'Phiếu chi tiền mặt chờ duyệt', labelEn: 'Cash payments awaiting approval', docTypes: ['finance.cash_payment'], statuses: ['pending'], permission: 'quy:payment-voucher-approve', level: 'warning', openAt: '/quy/thu-chi' },
  { key: 'quy.bank-payment-pending', area: 'he-thong', label: 'Uỷ nhiệm chi chờ duyệt', labelEn: 'Bank payment orders awaiting approval', docTypes: ['finance.bank_payment'], statuses: ['pending'], permission: 'quy:bank-debit-approve', level: 'warning', openAt: '/quy/thu-chi-tien-gui' },
];
// Đóng ngày cửa hàng không nằm ở đây: là nghĩa vụ `pos.close-day` của module POS (BA-G3-1), hiện bằng khối `closing` trên bàn cửa hàng trưởng.

/** Việc phân hệ tự tính, ngoài TASKS (khai nguồn riêng ở phân hệ, vd Mua hàng `mua-hang.purchase-todo`). */
export interface ExtraTask { source: string; area: string; label: string; labelEn: string; permission: string }
export const EXTRA_TASKS: readonly ExtraTask[] = [
  { source: 'mua-hang.purchase-todo', area: 'mua-hang', label: 'Việc mua hàng (lệch giá, nợ đến hạn, lô sắp hết hạn…)', labelEn: 'Purchasing follow-ups (price gaps, debts due, lots expiring…)', permission: 'mua-hang:document-read' },
];

const TONE = { error: 'bad', warning: 'warn', info: 'info' } as const;
/** `kho.transfer-pending` → khoá khối / khoá chữ. */
export const blockKey = (source: string): string => source.replace(/\./g, '-');
const textKey = (source: string): string => source.replace(/[.-]/g, '_');

// ─── Nguồn: đếm chứng từ trong phạm vi ghế ─────────────────────────────────────────────────────────────────────────────────
for (const r of TASKS) {
  defineWorkspaceSource({
    key: r.key,
    async load(c: WorkspaceSourceContext) {
      // Chứng từ ghi mã chi nhánh; ghế lọc theo id chi nhánh ⇒ nối branches rồi lọc TRƯỚC khi đếm.
      const { rows: [x] } = await sql<{ n: number; oldest: string | null }>`
        SELECT count(*)::int AS n, min(d.doc_date)::text AS oldest FROM business_documents d
          LEFT JOIN branches b ON b.tenant_id = d.tenant_id AND b.code = d.branch_code
         WHERE d.tenant_id = ${c.tenantId} AND d.doc_type = ANY(${r.docTypes}::text[]) AND d.status = ANY(${r.statuses}::text[])
           AND ${c.where({ branch: 'b.id' })}`.execute(c.tx);
      const n = x?.n ?? 0;
      return {
        figures: [{ key: 'count', labelKey: `ketoan:task.${textKey(r.key)}`, value: String(n), unit: 'count', tone: n ? TONE[r.level] : 'ok' }],
        rows: n ? [{ label: r.label, count: n, oldest: x?.oldest ?? null, level: r.level, area: r.area, openAt: r.openAt }] : [],
        sources: [{ key: 'business_documents', labelKey: 'ketoan:source.business_documents', state: 'complete', asOf: c.now.toISOString(), expected: n, actual: n }],
      };
    },
  });
}

// ─── Chữ (tiếng Việt là nguồn) ──────────────────────────────────────────────────────────────────────────────────────────────
const ROLE_TITLE: Record<string, string> = {
  owner: 'Bàn làm việc chủ đơn vị', chief_accountant: 'Bàn làm việc kế toán trưởng', accountant: 'Bàn làm việc kế toán',
  staff: 'Bàn làm việc nhân viên', viewer: 'Bàn làm việc (chỉ xem)', auditor: 'Bàn làm việc kiểm toán',
};
const ROLE_TITLE_EN: Record<string, string> = {
  owner: 'Owner desk', chief_accountant: 'Chief accountant desk', accountant: 'Accountant desk',
  staff: 'Staff desk', viewer: 'Desk (read only)', auditor: 'Auditor desk',
};
defineMessages('ketoan', { vi: {
  ...Object.fromEntries(Object.entries(ROLE_TITLE).map(([k, v]) => [`desk.${k}`, v])),
  ...Object.fromEntries(TASKS.map((r) => [`task.${textKey(r.key)}`, r.label])),
  ...Object.fromEntries(EXTRA_TASKS.map((r) => [`task.${textKey(r.source)}`, r.label])),
  'block.my_drafts': 'Phiếu tôi đang làm dở',
  'source.business_documents': 'Sổ chứng từ chung',
}, en: {
  ...Object.fromEntries(Object.entries(ROLE_TITLE_EN).map(([k, v]) => [`desk.${k}`, v])),
  ...Object.fromEntries(TASKS.map((r) => [`task.${textKey(r.key)}`, r.labelEn])),
  ...Object.fromEntries(EXTRA_TASKS.map((r) => [`task.${textKey(r.source)}`, r.labelEn])),
  'block.my_drafts': 'My unfinished documents',
  'source.business_documents': 'Business document register',
} });

// ─── Bàn theo vai: khối = việc mà vai được cấp mặc định quyền xử lý ───────────────────────────────────────────────────────
const holds = (role: string, permission: string): boolean => permissionDef(permission)?.roles?.includes(role) ?? false;
for (const role of Object.keys(ROLE_TITLE)) {
  const blocks = [
    ...TASKS.filter((r) => holds(role, r.permission)).map((r) => ({ key: blockKey(r.key), kind: 'alerts' as const, titleKey: `ketoan:task.${textKey(r.key)}`, permission: r.permission, purpose: r.permission.endsWith('-approve') ? 'approve' as const : 'operate' as const, source: r.key })),
    ...EXTRA_TASKS.filter((r) => holds(role, r.permission)).map((r) => ({ key: blockKey(r.source), kind: 'alerts' as const, titleKey: `ketoan:task.${textKey(r.source)}`, permission: r.permission, source: r.source })),
    // Phiếu dở của tôi: theo người chứ không theo ghế ⇒ giao diện tự vẽ (GET /api/v1/documents/my-drafts).
    { key: 'my-drafts', kind: 'view' as const, titleKey: 'ketoan:block.my_drafts', permission: 'documents:read', screens: ['ban-lam-viec'] },
  ];
  defineDesk({ key: `ketoan.${role.replace(/_/g, '-')}`, version: 1, titleKey: `ketoan:desk.${role}`, roles: [role], places: ['tenant', 'org_unit', 'branch', 'warehouse'], blocks });
}
