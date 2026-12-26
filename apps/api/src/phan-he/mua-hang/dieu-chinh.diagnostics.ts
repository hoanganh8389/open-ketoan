// @bizcity-layer D modules/mua-hang
// [2026-12-20 07:29 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — phép kiểm điều chỉnh chứng từ theo quy tắc của Silk accounting.document-adjustment (R01–R08), mức cảnh báo
/**
 * Năm kiểm chỉ đọc; bản song song ở tests/conformance/diagnostics/quy-tac-silk.diag.mjs (R-DIAG-9).
 *   PURCHASE_ADJUST_CHAIN      chuỗi điều chỉnh: nhiều phiếu điều chỉnh, hai phiếu cùng hiệu lực, đứt chuỗi, thiếu lý do
 *   PURCHASE_ADJUST_LEDGER     trạng thái phiếu lệch sổ: phiếu huỷ còn bút toán, phiếu đã ghi sổ về nháp / bị xoá, phiếu hiệu lực mất bút toán
 *   INVOICE_REPLACEMENT_OPEN   hoá đơn thay thế / điều chỉnh chưa đưa vào phiếu nhập (cùng kết quả với dsHoaDonThayThe)
 *   PURCHASE_ORDER_PROGRESS    tiến độ đơn đặt lệch số tính lại từ phiếu nhập đã ghi sổ
 *   RECEIPT_ADJUST_BYPASS      phiếu kho điều chỉnh vòng qua chứng từ mua
 * Phiếu nhập kho có trước (khoá kho:nk:) vẫn giữ bút toán khi chứng từ mua huỷ — trả về giá tạm tính (R04) nên không tính là sai.
 */
import { sql } from 'kysely';
import { sqlCounts, type DiagCheck, type DiagScope } from '@bizcity/platform/system/diagnostics';
import { SCREENS } from '@ketoan/contracts';

const SAMPLE = 20;
const trong = (s: DiagScope, a: string, ngay: string) => sql`${sql.ref(`${a}.tenant_id`)} = ${s.tenantId}
  ${s.from ? sql`AND ${sql.ref(`${a}.${ngay}`)} >= ${s.from}::date` : sql``} ${s.to ? sql`AND ${sql.ref(`${a}.${ngay}`)} <= ${s.to}::date` : sql``}`;
const phieu = (s: DiagScope, a: string) => sql`${trong(s, a, 'doc_date')}
  ${s.branchId ? sql`AND ${sql.ref(`${a}.branch_code`)} = (SELECT code FROM branches WHERE id = ${s.branchId})` : sql``}`;
const suKien = (s: DiagScope) => sql`${trong(s, 'e', 'doc_date')} ${s.branchId ? sql`AND e.branch_id = ${s.branchId}` : sql``}`;
const hoaDon = (s: DiagScope) => trong(s, 'x', 'invoice_date');

export const ADJUSTMENT_DIAGNOSTICS: DiagCheck[] = [
  {
    code: 'PURCHASE_ADJUST_CHAIN', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở lịch sử điều chỉnh của phiếu trong mẫu, xác định phiếu cuối đúng thực tế', role: 'vitri-ke-toan-tong-hop' },
        { text: 'Hai phiếu cùng hiệu lực: huỷ phiếu sai (đảo sổ); chuỗi đứt hoặc thiếu lý do: báo nhóm Lõi', role: 'vitri-ke-toan-truong' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'PURCHASE_ADJUST_CHAIN' }, forbid: ['Không sửa thẳng phiếu hay bút toán trong CSDL'],
    },
    title: 'Chuỗi điều chỉnh chứng từ mua: mỗi phiếu một phiếu điều chỉnh, chỉ phiếu cuối có hiệu lực, nối đủ phiếu trước và phiếu gốc, có lý do',
    fix: 'Hai phiếu cùng hiệu lực thì tồn kho, công nợ và số đã nhận của đơn đặt bị tính hai lần; chuỗi đứt thì lịch sử điều chỉnh thiếu phiếu. Mẫu: <số phiếu>:nhieu-phieu-dieu-chinh | cung-hieu-luc | dut-chuoi | thieu-ly-do.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM purchase_documents n WHERE ${phieu(s, 'n')} AND n.data->'adjustOf' IS NOT NULL`,
      sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
            WITH a AS (
              SELECT n.id, n.tenant_id, n.doc_no, n.kind, n.status, n.trong, x.prev, x.root, x.reason, x.posted
                FROM (SELECT n.*, (${phieu(s, 'n')}) AS trong FROM purchase_documents n WHERE n.tenant_id = ${s.tenantId} AND n.data->'adjustOf' IS NOT NULL) n
               CROSS JOIN LATERAL (SELECT CASE WHEN n.data->'adjustOf'->>'id' ~ '^[0-9]+$' THEN (n.data->'adjustOf'->>'id')::bigint END AS prev,
                 CASE WHEN n.data->'adjustOf'->>'rootId' ~ '^[0-9]+$' THEN (n.data->'adjustOf'->>'rootId')::bigint END AS root,
                 btrim(coalesce(n.data->'adjustOf'->>'reason', '')) AS reason, coalesce((n.data->'adjustedBy'->>'posted')::boolean, false) AS posted) x)
            SELECT o.doc_no || ':nhieu-phieu-dieu-chinh' AS key
              FROM (SELECT tenant_id, prev FROM a WHERE status <> 'cancelled' OR posted GROUP BY tenant_id, prev HAVING count(*) > 1 AND bool_or(trong)) g
              JOIN purchase_documents o ON o.id = g.prev AND o.tenant_id = g.tenant_id
            UNION
            SELECT a.doc_no || ':cung-hieu-luc' FROM a WHERE a.trong AND a.status = 'approved'
               AND (EXISTS (SELECT 1 FROM purchase_documents o WHERE o.id = a.root AND o.tenant_id = a.tenant_id AND o.status = 'approved')
                 OR EXISTS (SELECT 1 FROM a b WHERE b.tenant_id = a.tenant_id AND b.root = a.root AND b.status = 'approved' AND b.id < a.id))
            UNION
            SELECT a.doc_no || ':dut-chuoi' FROM a WHERE a.trong AND a.status <> 'cancelled'
               AND NOT EXISTS (SELECT 1 FROM purchase_documents o WHERE o.id = a.prev AND o.tenant_id = a.tenant_id AND o.kind = a.kind
                                 AND coalesce(o.data->'adjustOf'->>'rootId', o.id::text) = a.root::text AND o.data->'adjustedBy'->>'id' = a.id::text)
            UNION
            SELECT a.doc_no || ':thieu-ly-do' FROM a WHERE a.trong AND a.status <> 'cancelled' AND a.reason = '') y ORDER BY y.key LIMIT ${SAMPLE}`),
  },
  {
    code: 'PURCHASE_ADJUST_LEDGER', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở phiếu và chứng từ kế toán của phiếu trong mẫu, so trạng thái', screen: SCREENS.ACC14, role: 'vitri-ke-toan-tong-hop' },
        { text: 'Phiếu về nháp: ghi sổ lại hoặc huỷ; phiếu huỷ còn bút toán: huỷ chứng từ kế toán để đảo sổ', role: 'vitri-ke-toan-truong' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'PURCHASE_ADJUST_LEDGER' }, forbid: ['Không sửa thẳng phiếu hay bút toán trong CSDL'],
    },
    title: 'Trạng thái chứng từ mua khớp sổ: đã huỷ hoặc đã được điều chỉnh thì bút toán đã đảo, đang hiệu lực thì bút toán còn, đã ghi sổ không về nháp, không bị xoá',
    fix: 'Sổ còn số của phiếu không còn hiệu lực, hoặc phiếu có hiệu lực mà sổ không có số. Mẫu: <số phiếu>:con-but-toan | chua-ghi-so-ma-co-but-toan | ve-nhap | mat-but-toan, hoặc <khoá chứng từ>:phieu-da-xoa.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM purchase_documents p WHERE ${phieu(s, 'p')} AND p.kind <> 'order'`,
      sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
            SELECT p.doc_no || CASE WHEN p.status = 'cancelled' THEN ':con-but-toan' ELSE ':chua-ghi-so-ma-co-but-toan' END AS key
              FROM purchase_documents p JOIN document_links l ON l.tenant_id = p.tenant_id AND l.role = 'ledger' AND l.from_ref = 'mua-hang.document:' || p.id
              JOIN accounting_events e ON e.tenant_id = p.tenant_id AND 'ledger.event:' || e.doc_key = l.to_ref
             WHERE ${phieu(s, 'p')} AND p.kind <> 'order' AND p.status <> 'approved' AND e.status = 'posted' AND e.doc_key NOT LIKE 'kho:nk:%'
            UNION
            SELECT p.doc_no || ':ve-nhap'
              FROM purchase_documents p JOIN document_links l ON l.tenant_id = p.tenant_id AND l.role = 'ledger' AND l.from_ref = 'mua-hang.document:' || p.id
              JOIN accounting_events e ON e.tenant_id = p.tenant_id AND 'ledger.event:' || e.doc_key = l.to_ref
             WHERE ${phieu(s, 'p')} AND p.kind <> 'order' AND p.status IN ('draft', 'pending_approval') AND e.status = 'cancelled'
            UNION
            SELECT p.doc_no || ':mat-but-toan'
              FROM purchase_documents p CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(p.links) = 'array' THEN p.links ELSE '[]'::jsonb END) k
              LEFT JOIN accounting_events e ON e.tenant_id = p.tenant_id AND e.doc_key = k->>'docKey'
             WHERE ${phieu(s, 'p')} AND p.status = 'approved' AND (e.id IS NULL OR e.status = 'cancelled')
            UNION
            SELECT e.doc_key || ':phieu-da-xoa'
              FROM accounting_events e JOIN document_links l ON l.tenant_id = e.tenant_id AND l.role = 'ledger' AND l.to_ref = 'ledger.event:' || e.doc_key AND l.from_ref LIKE 'mua-hang.document:%'
             WHERE ${suKien(s)} AND e.status = 'posted' AND NOT EXISTS (SELECT 1 FROM purchase_documents p WHERE p.tenant_id = e.tenant_id AND 'mua-hang.document:' || p.id = l.from_ref)) y ORDER BY y.key LIMIT ${SAMPLE}`),
  },
  {
    code: 'INVOICE_REPLACEMENT_OPEN', closeRef: 'PC-011', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở màn Hoá đơn thay thế / điều chỉnh, bấm Xử lý ở hoá đơn trong mẫu: hệ thống lập phiếu điều chỉnh mang hoá đơn mới', role: 'vitri-ke-toan-tong-hop' },
        { text: 'Sửa phiếu điều chỉnh theo hoá đơn mới rồi ghi sổ', role: 'vitri-ke-toan-tong-hop' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'INVOICE_REPLACEMENT_OPEN' }, forbid: ['Không sửa thẳng phiếu hay bút toán trong CSDL'],
    },
    title: 'Hoá đơn thay thế / điều chỉnh của nhà cung cấp đã được đưa vào phiếu nhập đang giữ hoá đơn gốc',
    fix: 'Phiếu nhập còn theo hoá đơn gốc đã bị thay thế: số lượng, giá và thuế đầu vào có thể sai. Mẫu: <hoá đơn mới>><phiếu nhập>.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM supplier_invoices x WHERE ${hoaDon(s)} AND x.status = 'active' AND coalesce(x.data->'related'->>'no', '') <> ''`,
      sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
            SELECT concat_ws('-', nullif(x.invoice_series, ''), x.invoice_no) || '>' || r.doc_no AS key
              FROM supplier_invoices x JOIN purchase_documents r ON r.tenant_id = x.tenant_id AND r.kind = 'receipt' AND r.status <> 'cancelled' AND r.partner_code = x.partner_code
             WHERE ${hoaDon(s)} AND x.status = 'active' AND coalesce(x.data->'related'->>'no', '') <> ''
               AND EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.data->'invoices') = 'array' AND jsonb_array_length(r.data->'invoices') > 0 THEN r.data->'invoices'
                                 ELSE jsonb_build_array(jsonb_build_object('no', r.invoice_no, 'serial', r.invoice_serial)) END) h
                                WHERE lower(ltrim(btrim(h->>'no'), '0')) = lower(ltrim(btrim(x.data->'related'->>'no'), '0'))
                                  AND (coalesce(h->>'serial', '') = '' OR coalesce(x.data->'related'->>'series', '') = '' OR lower(btrim(h->>'serial')) = lower(btrim(x.data->'related'->>'series'))))
               AND NOT EXISTS (SELECT 1 FROM purchase_documents m WHERE m.tenant_id = x.tenant_id AND m.kind = 'receipt' AND m.status <> 'cancelled' AND m.partner_code = x.partner_code
                                 AND EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(m.data->'invoices') = 'array' AND jsonb_array_length(m.data->'invoices') > 0 THEN m.data->'invoices'
                                 ELSE jsonb_build_array(jsonb_build_object('no', m.invoice_no, 'serial', m.invoice_serial)) END) h
                                WHERE lower(ltrim(btrim(h->>'no'), '0')) = lower(ltrim(btrim(x.invoice_no), '0'))
                                  AND (coalesce(h->>'serial', '') = '' OR coalesce(x.invoice_series, '') = '' OR lower(btrim(h->>'serial')) = lower(btrim(x.invoice_series)))))) y ORDER BY y.key LIMIT ${SAMPLE}`),
  },
  {
    code: 'PURCHASE_ORDER_PROGRESS', closeRef: 'none', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở đơn trong mẫu, so số đặt với các phiếu nhập đã ghi sổ', role: 'vitri-ke-toan-tong-hop' },
        { text: 'Báo nhóm Lõi tính lại tiến độ đơn', role: 'vitri-ke-toan-truong' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'PURCHASE_ORDER_PROGRESS' }, forbid: ['Không sửa thẳng phiếu hay bút toán trong CSDL'],
    },
    title: 'Tiến độ nhận hàng của đơn đặt tính đúng từ các phiếu nhập đã ghi sổ, không cộng phiếu điều chỉnh còn nháp',
    fix: 'Đơn báo đã nhận đủ trong khi chưa đủ (hoặc ngược lại) nên đặt thiếu hoặc đặt trùng. Mẫu: số đơn đặt hàng.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM purchase_documents o WHERE ${phieu(s, 'o')} AND o.kind = 'order' AND o.status = 'approved'`,
      sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
            SELECT o.doc_no AS key FROM purchase_documents o JOIN business_documents b ON b.tenant_id = o.tenant_id AND b.doc_ref = 'mua-hang.document:' || o.id
             WHERE ${phieu(s, 'o')} AND o.kind = 'order' AND o.status = 'approved' AND b.status IN ('approved', 'in_progress', 'done') AND b.status <> bizcity_doc_order_progress(o.tenant_id, o.id)) y ORDER BY y.key LIMIT ${SAMPLE}`),
  },
  {
    code: 'RECEIPT_ADJUST_BYPASS', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Huỷ phiếu điều chỉnh lập ở Kho trong mẫu', role: 'vitri-ke-toan-tong-hop' },
        { text: 'Mở chứng từ mua, bấm Lập điều chỉnh và nhập số thực nhận', role: 'vitri-ke-toan-tong-hop' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'RECEIPT_ADJUST_BYPASS' }, forbid: ['Không sửa thẳng phiếu hay bút toán trong CSDL'],
    },
    title: 'Phiếu nhập kho đã có chứng từ mua thì điều chỉnh từ chứng từ mua, không lập phiếu điều chỉnh ở Kho',
    fix: 'Tồn kho đi theo phiếu điều chỉnh ở Kho còn công nợ, thuế theo chứng từ mua nên hai bên lệch nhau. Mẫu: <phiếu điều chỉnh ở Kho>><chứng từ mua>.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events e WHERE ${suKien(s)} AND e.status <> 'cancelled' AND e.doc_key LIKE 'kho:nk:%' AND e.payload->'extra'->'adjustOf' IS NOT NULL`,
      sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
            SELECT e.doc_no || '>' || p.doc_no AS key FROM accounting_events e
              JOIN document_links l ON l.tenant_id = e.tenant_id AND l.role = 'source' AND l.from_ref = 'kho.nhap:' || (e.payload->'extra'->'adjustOf'->>'docKey')
              JOIN business_documents p ON p.tenant_id = l.tenant_id AND p.doc_ref = l.to_ref AND p.doc_ref LIKE 'mua-hang.%' AND p.status NOT IN ('cancelled', 'draft')
             WHERE ${suKien(s)} AND e.status <> 'cancelled' AND e.doc_key LIKE 'kho:nk:%') y ORDER BY y.key LIMIT ${SAMPLE}`),
  },
];
