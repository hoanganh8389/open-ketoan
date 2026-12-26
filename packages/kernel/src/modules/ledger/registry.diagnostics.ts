// @bizcity-layer K kernel/ledger
// [2026-12-20 07:09 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — phép kiểm truy vết chứng từ theo quy tắc của Silk accounting.posting-traceability (R05, R06, R07), mức cảnh báo
/**
 * Ba kiểm chỉ đọc; bản song song ở tests/conformance/diagnostics/quy-tac-silk.diag.mjs (R-DIAG-9).
 *   EVENT_NOT_IN_REGISTRY   sự việc đã ghi sổ không có dòng hay liên kết ở sổ chứng từ chung (0158)
 *   STOCK_DOC_DERIVED       sổ chứng từ còn phiếu kho sinh từ chứng từ nghiệp vụ (0227 đã bỏ)
 *   RETURN_ORIGIN_UNLINKED  phiếu khách trả hàng không nối được chứng từ bán gốc (chỗ đứt của lineage)
 */
import { sql, type RawBuilder } from 'kysely';
import { sqlCounts, type DiagCheck, type DiagScope } from '@bizcity/platform/system/diagnostics';
import { SCREENS } from '@ketoan/contracts';

const SAMPLE = 20;
const posted = (s: DiagScope): RawBuilder<unknown> => sql`e.tenant_id = ${s.tenantId} AND e.status = 'posted'
  ${s.from ? sql`AND e.doc_date >= ${s.from}::date` : sql``} ${s.to ? sql`AND e.doc_date <= ${s.to}::date` : sql``} ${s.branchId ? sql`AND e.branch_id = ${s.branchId}` : sql``}`;
/** Phiếu kho phái sinh: kho.nhap / kho.xuat của chứng từ không lập ở Kho (cùng điều kiện với phần gỡ của 0227). */
const derived = sql`b.doc_type IN ('stock.receipt', 'stock.issue') AND (b.doc_ref LIKE 'kho.nhap:%' OR b.doc_ref LIKE 'kho.xuat:%')
  AND b.doc_ref NOT LIKE 'kho.nhap:kho:nk:%' AND b.doc_ref NOT LIKE 'kho.xuat:kho:xk:%'`;
const stockDocs = (s: DiagScope): RawBuilder<unknown> => sql`b.tenant_id = ${s.tenantId} AND b.doc_type IN ('stock.receipt', 'stock.issue') AND b.status <> 'cancelled'
  ${s.from ? sql`AND b.doc_date >= ${s.from}::date` : sql``} ${s.to ? sql`AND b.doc_date <= ${s.to}::date` : sql``}
  ${s.branchId ? sql`AND b.branch_code = (SELECT code FROM branches WHERE id = ${s.branchId})` : sql``}`;

export const REGISTRY_DIAGNOSTICS: DiagCheck[] = [
  {
    code: 'EVENT_NOT_IN_REGISTRY', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Tra chứng từ theo khoá trong mẫu ở màn chứng từ kế toán', screen: SCREENS.ACC14, role: 'vitri-ke-toan-tong-hop' },
        { text: 'Báo nhóm Lõi kèm khoá chứng từ để ghi bổ sung vào sổ chứng từ chung', role: 'vitri-ke-toan-truong' },
      ],
      owner: 'core_team', verify: { code: 'EVENT_NOT_IN_REGISTRY' },
    },
    title: 'Chứng từ lập trên sổ kế toán đã ghi sổ thì có mặt trong sổ chứng từ chung',
    fix: 'Chứng từ không có trong sổ chung thì tìm chứng từ liên quan và truy vết từ sổ về chứng từ bị đứt. Mẫu: khoá chứng từ.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events e WHERE ${posted(s)} AND bizcity_ledger_doc_ref(e.doc_type, e.id) IS NOT NULL`,
      sql`SELECT e.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events e
           WHERE ${posted(s)} AND bizcity_ledger_doc_ref(e.doc_type, e.id) IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM business_documents b WHERE b.tenant_id = e.tenant_id AND b.doc_ref = bizcity_ledger_doc_ref(e.doc_type, e.id))
             AND NOT EXISTS (SELECT 1 FROM document_links l JOIN business_documents g ON g.tenant_id = l.tenant_id AND g.doc_ref = l.from_ref
                              WHERE l.tenant_id = e.tenant_id AND l.role = 'ledger' AND l.to_ref = 'ledger.event:' || e.doc_key)
           ORDER BY e.id LIMIT ${SAMPLE}`),
  },
  {
    code: 'STOCK_DOC_DERIVED', closeRef: 'PC-004', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Chứng từ nghiệp vụ tự kiêm nhập / xuất kho: đối chiếu phiếu trong mẫu với chứng từ gốc ghi trong khoá', role: 'vitri-ke-toan-tong-hop' },
        { text: 'Báo nhóm Lõi tìm đường ghi phiếu kho ngoài bizcity_doc_put_stock', role: 'vitri-ke-toan-truong' },
      ],
      owner: 'core_team', verify: { code: 'STOCK_DOC_DERIVED' }, forbid: ['Không huỷ chứng từ gốc để hết cảnh báo'],
    },
    title: 'Sổ chứng từ chỉ có phiếu nhập / xuất lập ở Kho, không có phiếu kho sinh từ chứng từ nghiệp vụ',
    fix: 'Một lần nhập xuất hiện hai chứng từ, dễ đếm hoặc ghi sổ hai lần. Mẫu: khoá phiếu kho thừa.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM business_documents b WHERE ${stockDocs(s)}`,
      sql`SELECT b.doc_ref AS key, count(*) OVER ()::int AS total FROM business_documents b WHERE ${stockDocs(s)} AND ${derived} ORDER BY b.id LIMIT ${SAMPLE}`),
  },
  {
    code: 'RETURN_ORIGIN_UNLINKED', closeRef: 'none', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở phiếu trả trong mẫu, chọn chứng từ bán gốc rồi ghi sổ lại', screen: SCREENS.ACC14, role: 'vitri-ke-toan-tong-hop' },
        { text: 'Không tìm được phiếu bán gốc: ghi chú lý do trên phiếu trả', role: 'vitri-ke-toan-tong-hop' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'RETURN_ORIGIN_UNLINKED' },
    },
    title: 'Phiếu khách trả hàng nối được chứng từ bán gốc',
    fix: 'Không biết hàng trả về từ lần bán nào nên không hoàn đúng giá vốn lần bán đó; truy vết mặt hàng bị đứt ở đây. Mẫu: khoá phiếu trả.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(DISTINCT e.id)::int AS n FROM accounting_events e JOIN inventory_movements m ON m.event_id = e.id AND m.kind = 'sale_return' WHERE ${posted(s)}`,
      sql`SELECT x.key, count(*) OVER ()::int AS total FROM (
            SELECT DISTINCT e.doc_key AS key FROM accounting_events e JOIN inventory_movements m ON m.event_id = e.id AND m.kind = 'sale_return'
             WHERE ${posted(s)} AND NOT EXISTS (SELECT 1 FROM accounting_events g WHERE g.tenant_id = e.tenant_id AND g.doc_key = e.payload ->> 'originalDocKey')) x
           ORDER BY x.key LIMIT ${SAMPLE}`),
  },
];
