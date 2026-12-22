// @bizcity-layer P permissions
// [2026-12-22 06:50 PM Nguyễn Văn Thủy] KHUNG-ERP — API danh mục quyền + vòng đời + Bàn làm việc (việc cần làm, phiếu dở của tôi), thay so-chuc-nang.ts (đóng góp)
/**
 * ============================================================================================================================
 * DANH MỤC QUYỀN + BÀN LÀM VIỆC (API)
 * ----------------------------------------------------------------------------------------------------------------------------
 *   GET /api/v1/permissions            danh mục quyền khai ở modules/phan-quyen/permissions (HT12 dựng bảng phân quyền)
 *   GET /api/v1/permissions/workflows  vòng đời chứng từ: trạng thái, bước, mã quyền từng bước
 *   GET /api/v1/workspace?branch=      việc cần làm (trong phạm vi chi nhánh, chỉ việc người dùng có quyền xử lý) + phiếu dở của tôi
 *   registerWorkSource(...)            phân hệ đăng ký thêm nguồn việc tự tính (vd Mua hàng: lệch giá, nợ đến hạn)
 * Màn / menu người dùng thấy do giao diện tự lọc theo quyền (apps/web/src/screens) — máy chủ không giữ màn.
 * ============================================================================================================================
 */
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { requirePermission, type AuthContext } from '@bizcity/platform/core/auth';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { db } from '../../db/client.js';
import { biCam, quyenTheoChiNhanh } from './quyen-chi-nhanh.js';
import { perm, permissionDef, permissionFiles } from './permissions.js';
import { allWorkflows } from './workflows.js';

// ─── Việc cần làm (đếm từ sổ chứng từ chung) ───────────────────────────────────────────────────────────────────────────────
export type TaskLevel = 'error' | 'warning' | 'info';
export interface TaskRule {
  key: string;
  /** Nhóm menu trái hiện việc (apps/web/src/screens). */
  area: string;
  label: string;
  /** Đếm business_documents theo loại × trạng thái… */
  docTypes: string[]; statuses: string[];
  /** …hoặc hỏi module: đường GET, gọi bằng phiên của người dùng, trả { so, cuNhat?, muc? }. */
  source?: string;
  /** Ai thấy việc: người có quyền này (thường là quyền xử lý bước tiếp theo). */
  permission: string;
  level: TaskLevel;
  openAt: string;
}
export const TASKS: readonly TaskRule[] = [
  { key: 'quy.transfer-in-transit', area: 'tien-gui', label: 'Chuyển tiền nội bộ chưa nhận', docTypes: ['finance.transfer'], statuses: ['approved', 'in_progress'], permission: 'quy:internal-transfer-read', level: 'info', openAt: '/quy/phieu-chuyen-tien' },
  { key: 'mua-hang.order-pending', area: 'mua-hang', label: 'Đơn mua chờ duyệt', docTypes: ['purchase.order'], statuses: ['pending'], permission: 'mua-hang:document-approve', level: 'warning', openAt: '/mua-hang/tong-hop?loai=order&trang-thai=pending_approval' },
  { key: 'mua-hang.order-not-received', area: 'mua-hang', label: 'Đơn mua chưa nhận đủ hàng', docTypes: ['purchase.order'], statuses: ['approved', 'in_progress'], permission: 'mua-hang:document-create', level: 'info', openAt: '/mua-hang/tong-hop?loai=order' },
  { key: 'mua-hang.receipt-pending', area: 'mua-hang', label: 'Phiếu nhập mua chờ duyệt', docTypes: ['inventory.receipt'], statuses: ['pending'], permission: 'mua-hang:document-approve', level: 'warning', openAt: '/mua-hang/tong-hop?loai=receipt&trang-thai=pending_approval' },
  { key: 'mua-hang.item-match-pending', area: 'mua-hang', label: 'Ghép mã hàng nhà cung cấp chờ duyệt', docTypes: ['inventory.item_mapping'], statuses: ['pending'], permission: 'mua-hang:supplier-invoice-update', level: 'warning', openAt: '/mua-hang/hoa-don-ncc' },
  { key: 'mua-hang.rebate-open', area: 'mua-hang', label: 'Chiết khấu, thưởng NCC chưa chốt', docTypes: ['purchase.rebate'], statuses: ['draft', 'pending'], permission: 'mua-hang:document-update', level: 'info', openAt: '/mua-hang/thuong' },
  { key: 'ban-hang.sales-voucher-draft', area: 'ban-hang', label: 'Phiếu bán nhập tay còn nháp', docTypes: ['sales.invoice'], statuses: ['draft'], permission: 'phieu-ban:read', level: 'info', openAt: '/app/phieu-ban/don-dat-hang' },
  { key: 'pos.day-not-closed', area: 'ban-hang', label: 'Ngày bán chưa chốt', docTypes: [], statuses: [], source: '/api/v1/m/pos/chot-ngay/viec', permission: 'pos:close-day', level: 'warning', openAt: '/app/pos/chot-ngay' },
  { key: 'kho.transfer-pending', area: 'kho', label: 'Phiếu chuyển kho chờ duyệt xuất', docTypes: ['inventory.transfer'], statuses: ['pending'], permission: 'kho:transfer-approve-issue', level: 'warning', openAt: '/kho/chuyen-kho' },
  { key: 'kho.transfer-in-transit', area: 'kho', label: 'Hàng đang đi đường, chờ nhận', docTypes: ['inventory.transfer'], statuses: ['approved', 'in_progress'], permission: 'kho:transfer-receive', level: 'warning', openAt: '/kho/chuyen-kho' },
  { key: 'kho.stock-count-open', area: 'kho', label: 'Phiếu kiểm kê chưa xong', docTypes: ['inventory.count', 'stock.count'], statuses: ['draft', 'pending', 'in_progress'], permission: 'kho:stock-count-update', level: 'info', openAt: '/kho/kiem-ke' },
  { key: 'ke-toan.journal-voucher-pending', area: 'tong-hop', label: 'Phiếu điều chỉnh kế toán chờ duyệt', docTypes: ['accounting.journal'], statuses: ['pending'], permission: 'ke-toan:journal-voucher-approve', level: 'warning', openAt: '/nghiep-vu/phieu-ke-toan' },
  { key: 'mua-hang.contract-appendix-pending', area: 'danh-muc', label: 'Phụ lục hợp đồng chờ duyệt', docTypes: ['contract.appendix'], statuses: ['pending'], permission: 'mua-hang:contract-approve', level: 'warning', openAt: '/mua-hang/hop-dong' },
  { key: 'mua-hang.policy-pending', area: 'danh-muc', label: 'Chính sách thương mại chờ duyệt', docTypes: ['pricing.policy'], statuses: ['pending'], permission: 'mua-hang:policy-approve', level: 'warning', openAt: '/mua-hang/chinh-sach' },
  { key: 'mua-hang.contract-draft', area: 'danh-muc', label: 'Hợp đồng mua đang soạn', docTypes: ['purchase.contract'], statuses: ['draft'], permission: 'mua-hang:contract-update', level: 'info', openAt: '/mua-hang/hop-dong' },
  { key: 'quy.payment-request-pending', area: 'he-thong', label: 'Đề nghị thanh toán chờ duyệt', docTypes: ['finance.payment_request'], statuses: ['pending'], permission: 'quy:payment-voucher-approve', level: 'warning', openAt: '/cong-no/yeu-cau-thanh-toan' },
  { key: 'quy.customer-transfer-unconfirmed', area: 'he-thong', label: 'Tiền khách chuyển chờ xác nhận', docTypes: ['finance.customer_receipt'], statuses: ['pending'], permission: 'quy:bank-credit-approve', level: 'warning', openAt: '/quy/thu-chi-tien-gui' },
  { key: 'quy.cash-payment-pending', area: 'he-thong', label: 'Phiếu chi tiền mặt chờ duyệt', docTypes: ['finance.cash_payment'], statuses: ['pending'], permission: 'quy:payment-voucher-approve', level: 'warning', openAt: '/quy/thu-chi' },
  { key: 'quy.bank-payment-pending', area: 'he-thong', label: 'Uỷ nhiệm chi chờ duyệt', docTypes: ['finance.bank_payment'], statuses: ['pending'], permission: 'quy:bank-debit-approve', level: 'warning', openAt: '/quy/thu-chi-tien-gui' },
];

/** Việc do phân hệ tự tính. */
export interface ComputedTask { key: string; label: string; count: number; level: TaskLevel; openAt: string; amount?: number }
interface WorkSource {
  area: string;
  /** Ai thấy: người có quyền này. */
  permission: string;
  /** Tính được theo chi nhánh; false = chỉ người xem cả đơn vị thấy. */
  byBranch: boolean;
  compute: (tenantId: string) => Promise<ComputedTask[]>;
}
const sources: WorkSource[] = [];
export function registerWorkSource(s: WorkSource): void { sources.push(s); }

/** Quyền module qua perm() (kéo theo khi module tắt); quyền lõi dùng nguyên. */
const effective = (p: string): string => (permissionDef(p) ? perm(p) : p);

/** Loại chứng từ → nơi mở phiếu dở. */
const OPEN_DOC: Record<string, string> = {
  'purchase.order': '/mua-hang/tong-hop?loai=order', 'inventory.receipt': '/mua-hang/tong-hop?loai=receipt', 'purchase.cost': '/mua-hang/tong-hop?loai=cost',
  'inventory.issue': '/mua-hang/tong-hop?loai=issue', 'inventory.exchange': '/mua-hang/tong-hop?loai=exchange', 'finance.payment': '/mua-hang/tong-hop?loai=payment',
  'purchase.rebate': '/mua-hang/thuong', 'inventory.transfer': '/kho/chuyen-kho', 'accounting.journal': '/nghiep-vu/phieu-ke-toan',
  'sales.invoice': '/app/phieu-ban/don-dat-hang', 'purchase.contract': '/mua-hang/hop-dong', 'pricing.policy': '/mua-hang/chinh-sach',
};

/** Quyền của người dùng tại chi nhánh đang làm (gồm quyền gán tại chi nhánh, trừ Cấm tại đó) + phạm vi đọc chứng từ. */
async function access(auth: AuthContext, branch: string) {
  const q = await quyenTheoChiNhanh(auth);
  const extra = new Set(branch ? q.theoChiNhanh[branch] ?? [] : []);
  const deny = branch ? q.camTheoChiNhanh[branch] ?? [] : [];
  const can = (p: string) => (auth.permissions.has(p as never) || extra.has(p as never)) && !biCam(deny, p);
  // null = cả đơn vị; đang làm ở một chi nhánh thì đếm việc của chi nhánh đó.
  const scope = q.rong ? [] : branch ? [branch] : q.branches;
  return { can, scope, wholeTenant: !q.rong && q.branches === null };
}

export async function workspaceRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/permissions', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: ['Phân quyền'], summary: 'Danh mục quyền: module → nhóm → quyền (mã, nhãn, rủi ro, vai trò mặc định, quyền lõi kéo theo) + vòng đời của nhóm' },
    handler: async () => ok(permissionFiles()),
  });

  app.get('/api/v1/permissions/workflows', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: ['Phân quyền'], summary: 'Vòng đời chứng từ: trạng thái, bước chuyển, mã quyền gác từng bước' },
    handler: async () => ok(allWorkflows()),
  });

  app.get<{ Querystring: { branch?: string } }>('/api/v1/workspace', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: ['Phân quyền'], summary: 'Bàn làm việc của người đăng nhập: việc cần làm ở chi nhánh đang làm, phiếu dở của tôi' },
    handler: async (req) => {
      const auth = req.auth;
      if (!auth || auth.kind !== 'user') throw Errors.unauthorized();
      const branch = typeof req.query.branch === 'string' && /^[\w.-]{1,60}$/.test(req.query.branch) ? req.query.branch : '';
      const { can, scope, wholeTenant } = await access(auth, branch);
      const t = auth.tenantId;
      const uid = auth.actor.startsWith('user:') ? auth.actor.slice(5) : '';
      const tasks: (ComputedTask & { area: string; oldest?: string | null })[] = [];

      // Việc đếm từ sổ chứng từ chung.
      const rules = TASKS.filter((r) => can(effective(r.permission)));
      const counted = rules.filter((r) => !r.source && r.docTypes.length);
      if (counted.length && (scope === null || scope.length)) {
        const types = [...new Set(counted.flatMap((r) => r.docTypes))];
        const rows = (await sql<{ doc_type: string; status: string; n: string; oldest: string | null }>`
          SELECT doc_type, status, count(*) AS n, min(doc_date)::text AS oldest FROM business_documents
           WHERE tenant_id = ${t} AND doc_type = ANY(${types}::text[])
             ${scope === null ? sql`` : sql`AND branch_code = ANY(${scope}::text[])`}
           GROUP BY doc_type, status`.execute(db)).rows;
        for (const r of counted) {
          const hit = rows.filter((x) => r.docTypes.includes(x.doc_type) && r.statuses.includes(x.status));
          const n = hit.reduce((s, x) => s + Number(x.n), 0);
          if (n) tasks.push({ key: r.key, label: r.label, count: n, level: r.level, openAt: r.openAt, area: r.area, oldest: hit.map((x) => x.oldest).filter(Boolean).sort()[0] ?? null });
        }
      }
      // Việc do module trả (gọi đường GET của module bằng chính phiên người dùng: module tự áp quyền + phạm vi).
      for (const r of rules.filter((x) => x.source)) {
        try {
          const res = await app.inject({ method: 'GET', url: `${r.source}${r.source!.includes('?') ? '&' : '?'}${branch ? `branches=${encodeURIComponent(branch)}` : ''}`,
            headers: { ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}), ...(req.headers.cookie ? { cookie: req.headers.cookie } : {}) } });
          const d = (res.json() as { data?: { so?: number; cuNhat?: string | null; muc?: string } }).data;
          const level = ({ loi: 'error', 'canh-bao': 'warning', 'thong-tin': 'info' } as Record<string, TaskLevel>)[d?.muc ?? ''] ?? r.level;
          if (res.statusCode === 200 && d?.so) tasks.push({ key: r.key, label: r.label, count: d.so, level, openAt: r.openAt, area: r.area, oldest: d.cuNhat ?? null });
        } catch { /* module tắt / lỗi không làm hỏng cả bàn làm việc */ }
      }
      // Việc phân hệ tự tính.
      for (const s of sources) {
        if ((!s.byBranch && !wholeTenant) || !can(effective(s.permission))) continue;
        try {
          for (const v of await s.compute(t)) if (v.count && !tasks.some((x) => x.openAt === v.openAt)) tasks.push({ ...v, area: s.area });
        } catch { /* nguồn lỗi không làm hỏng cả bàn làm việc */ }
      }
      const RANK = { error: 0, warning: 1, info: 2 } as const;
      tasks.sort((a, b) => RANK[a.level] - RANK[b.level] || b.count - a.count);

      // Phiếu dở của tôi: nháp do chính tôi lập (người lập ghi mã user:<id> hoặc tên hiển thị — dữ liệu cũ lẫn hai kiểu).
      const name = uid ? (await sql<{ full_name: string }>`SELECT full_name FROM users WHERE id = ${uid}::bigint`.execute(db)).rows[0]?.full_name ?? '' : '';
      const drafts = (await sql<{ doc_ref: string; doc_type: string; doc_no: string; doc_date: string | null; title: string; status: string; total: string; branch_code: string }>`
        SELECT doc_ref, doc_type, doc_no, doc_date::text, title, status, total::text, branch_code FROM business_documents
         WHERE tenant_id = ${t} AND status IN ('draft', 'pending') AND created_by = ANY(${[`user:${uid}`, name].filter((x) => x && x !== 'user:')}::text[])
           ${scope === null ? sql`` : sql`AND branch_code = ANY(${scope}::text[])`}
         ORDER BY updated_at DESC LIMIT 15`.execute(db)).rows
        .map((r) => ({ docRef: r.doc_ref, docType: r.doc_type, docNo: r.doc_no, date: r.doc_date, title: r.title, status: r.status, total: Number(r.total), branch: r.branch_code, openAt: OPEN_DOC[r.doc_type] ?? null }));

      return ok({ branch: branch || null, wholeTenant, tasks, drafts });
    },
  });
}
