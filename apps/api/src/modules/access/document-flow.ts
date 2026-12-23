// @bizcity-layer P permissions
// [2026-12-23 03:10 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 03:10 AM Nguyễn Văn Thủy] BL-25 — luồng chứng từ thật cho Sơ đồ ERP: chứng từ nào sinh chứng từ nào, bao nhiêu, trong phạm vi người xem (đóng góp)
/**
 * ============================================================================================================================
 * LUỒNG CHỨNG TỪ (API) — số liệu cho màn Sơ đồ ERP
 * ----------------------------------------------------------------------------------------------------------------------------
 *   GET /api/v1/documents/flow?from=&to=&branch=
 *     nodes: số chứng từ theo loại × trạng thái chuẩn (sổ chứng từ chung)
 *     edges: cạnh cha → con theo loại chứng từ, gộp từ document_links (con là phía `from` của liên kết);
 *            cạnh tới `ledger` (sổ cái) = số chứng từ của loại đó đã sinh sự việc kế toán (sự việc kế toán khoá = meta.docKey / doc_ref, hoặc liên kết ledger)
 * Phạm vi: chi nhánh làm việc của người xem (HT12); `branch` thu hẹp về một chi nhánh trong phạm vi đó. Kỳ lọc theo ngày chứng từ con.
 * Chỉ đếm, không trả số chứng từ, đối tượng hay tiền.
 * ============================================================================================================================
 */
import { sql } from 'kysely';
import type { AuthContext } from '@bizcity/platform/core/auth';
import { db } from '../../db/client.js';
import { quyenTheoChiNhanh } from './quyen-chi-nhanh.js';

export interface FlowNode { docType: string; status: string; count: number }
export interface FlowEdge { from: string; to: string; role: string; count: number }
export interface DocumentFlow { from: string; to: string; branches: string[] | null; nodes: FlowNode[]; edges: FlowEdge[] }

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Ngày hợp lệ hoặc ngày đầu / cuối năm nay. */
const ngay = (v: string | undefined, md: string) => (v && DAY.test(v) ? v : `${new Date().getFullYear()}-${md}`);

/** Chi nhánh được xem (null = cả đơn vị); `branch` thu hẹp trong phạm vi đó. */
async function chiNhanhXem(auth: AuthContext, branch?: string): Promise<string[] | null> {
  const scope = await quyenTheoChiNhanh(auth);
  const all: string[] | null = scope.rong ? [] : scope.branches;
  if (!branch) return all;
  return all === null || all.includes(branch) ? [branch] : [];
}

export async function documentFlow(auth: AuthContext, q: { from?: string; to?: string; branch?: string }): Promise<DocumentFlow> {
  const t = auth.tenantId;
  const from = ngay(q.from, '01-01');
  const to = ngay(q.to, '12-31');
  const branches = await chiNhanhXem(auth, q.branch);
  const inScope = (col: string) => (branches === null ? sql`` : sql`AND ${sql.ref(col)} = ANY(${branches}::text[])`);
  if (branches !== null && !branches.length) return { from, to, branches, nodes: [], edges: [] };
  const [nodes, edges] = await Promise.all([
    sql<FlowNode>`
      SELECT doc_type AS "docType", status, count(*)::int AS count FROM business_documents b
       WHERE tenant_id = ${t} AND doc_date BETWEEN ${from}::date AND ${to}::date ${inScope('b.branch_code')}
       GROUP BY 1, 2`.execute(db),
    sql<FlowEdge>`
      SELECT p.doc_type AS "from", c.doc_type AS "to", l.role, count(*)::int AS count
        FROM document_links l
        JOIN business_documents c ON c.tenant_id = l.tenant_id AND c.doc_ref = l.from_ref
        JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref
       WHERE l.tenant_id = ${t} AND c.doc_date BETWEEN ${from}::date AND ${to}::date ${inScope('c.branch_code')}
       GROUP BY 1, 2, 3
      UNION ALL
      SELECT b.doc_type, 'ledger', 'ledger', count(*)::int FROM business_documents b
       WHERE b.tenant_id = ${t} AND b.doc_date BETWEEN ${from}::date AND ${to}::date ${inScope('b.branch_code')}
         AND (EXISTS (SELECT 1 FROM accounting_events e WHERE e.tenant_id = b.tenant_id AND e.doc_key IN (b.meta->>'docKey', b.doc_ref))
              OR EXISTS (SELECT 1 FROM document_links k WHERE k.tenant_id = b.tenant_id AND k.from_ref = b.doc_ref AND k.role = 'ledger'))
       GROUP BY 1`.execute(db),
  ]);
  return { from, to, branches, nodes: nodes.rows, edges: edges.rows };
}
