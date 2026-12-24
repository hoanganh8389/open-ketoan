// [2026-12-24 05:02 AM Nguyễn Văn Thủy] BL-07 — đọc ca, phiếu nộp (bizcity_read.cash_transfers.shift_code, 0266), hoàn sau chốt; ghi số thực nhận vào biên bản ca (đóng góp)
/**
 * BL-07 — lớp đọc / ghi của đối chiếu ca. Không thêm bảng: số thực nhận ghi vào biên bản ca (`report.deposits[docKey]`), cùng khuôn với
 * `report.journal` của NT-BH-014. Chạy trong ctx.data.module (RLS lọc theo đơn vị).
 */
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { doiChieuCa, ghiThucNhan, type HoanSauChot, type PhieuNop, type ThucNhan } from './domain/doi-chieu-ca.js';
import { lockKey } from './order-service.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
type Ca = { shift_id: string; branch_code: string; status: string; opened_at: Date; closed_at: Date | null; report: Record<string, unknown> | null };

export async function caOf(tx: Tx, id: string): Promise<Ca> {
  const s = (await sql<Ca>`SELECT shift_id, branch_code, status, opened_at, closed_at, report FROM mod_pos.shifts WHERE shift_id = ${id}`.execute(tx)).rows[0];
  if (!s) throw Errors.notFound(`ca ${id}`);
  return s;
}

export async function branchOfCa(tx: Tx, id: string): Promise<string | null> {
  return (await sql<{ b: string }>`SELECT branch_code AS b FROM mod_pos.shifts WHERE shift_id = ${id}`.execute(tx)).rows[0]?.b ?? null;
}

const daGhiOf = (s: Ca) => ((s.report?.deposits ?? {}) as Record<string, ThucNhan>);

type Row = { doc_key: string; doc_no: string; doc_date: string; shift_code: string | null; amount: string; status: string };
const toPhieu = (r: Row): PhieuNop => ({ docKey: r.doc_key, docNo: r.doc_no, docDate: r.doc_date, shiftCode: r.shift_code, amount: Number(r.amount), status: r.status });

/** Phiếu nộp có thể thuộc ca: cùng chi nhánh, mang mã ca này, hoặc không mang mã ca và lập từ ngày mở ca trở đi. */
async function phieuQuanhCa(tx: Tx, s: Ca): Promise<PhieuNop[]> {
  return (await sql<Row>`
    SELECT doc_key, doc_no, to_char(doc_date, 'YYYY-MM-DD') AS doc_date, shift_code, amount::text AS amount, status
      FROM bizcity_read.cash_transfers
     WHERE branch_code = ${s.branch_code} AND status <> 'cancelled'
       AND (shift_code = ${s.shift_id} OR (shift_code IS NULL AND doc_date >= (${s.opened_at}::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
     ORDER BY doc_date, doc_no LIMIT 2000`.execute(tx)).rows.map(toPhieu);
}

/** docKey phiếu cũ đã nối vào ca KHÁC (ghi thực nhận ở ca đó). */
async function noiOCaKhac(tx: Tx, s: Ca, keys: readonly string[]): Promise<Set<string>> {
  if (!keys.length) return new Set();
  const rows = (await sql<{ k: string }>`
    SELECT d.key AS k FROM mod_pos.shifts x, jsonb_each(COALESCE(x.report->'deposits', '{}'::jsonb)) d
     WHERE x.shift_id <> ${s.shift_id} AND d.key = ANY(${[...keys]}::text[])`.execute(tx)).rows;
  return new Set(rows.map((r) => r.k));
}

/** Phiếu hoàn (trả hàng) lập SAU khi ca chốt cho đơn bán trong giờ ca: nêu riêng, không trừ vào ca cũ. */
async function hoanSauChot(tx: Tx, s: Ca): Promise<HoanSauChot[]> {
  if (!s.closed_at) return [];
  return (await sql<{ code: string; amount: string; d: string }>`
    SELECT r.code, r.refund_total::text AS amount, to_char(r.business_date, 'YYYY-MM-DD') AS d
      FROM mod_pos.returns r JOIN mod_pos.orders o ON o.tenant_id = r.tenant_id AND o.order_id = r.order_id
     WHERE o.branch_code = ${s.branch_code} AND o.created_at >= ${s.opened_at} AND o.created_at <= ${s.closed_at} AND r.created_at > ${s.closed_at}
     ORDER BY r.created_at, r.code`.execute(tx)).rows.map((r) => ({ code: r.code, amount: Number(r.amount), businessDate: r.d }));
}

export async function doiChieu(tx: Tx, id: string) {
  const s = await caOf(tx, id);
  const daGhi = daGhiOf(s);
  const list = await phieuQuanhCa(tx, s);
  const elsewhere = await noiOCaKhac(tx, s, list.filter((p) => !p.shiftCode).map((p) => p.docKey));
  const unlinked = list.filter((p) => !p.shiftCode && !daGhi[p.docKey] && !elsewhere.has(p.docKey) && p.status === 'posted');
  return { branchCode: s.branch_code, status: s.status, ...doiChieuCa({ shiftId: s.shift_id, report: s.report as never, deposits: list, daGhi, unlinked, refundsAfterClose: await hoanSauChot(tx, s) }) };
}

/** Số hồ sơ ngoại lệ tiếp theo của đơn vị: EXC-0001, EXC-0002… (đếm hồ sơ đã có trên mọi biên bản ca). */
async function soNgoaiLeTiep(tx: Tx): Promise<string> {
  const n = (await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM mod_pos.shifts x, jsonb_each(COALESCE(x.report->'deposits', '{}'::jsonb)) d
     WHERE COALESCE(d.value->>'exceptionNo', '') <> ''`.execute(tx)).rows[0]!.n;
  return `EXC-${String(n + 1).padStart(4, '0')}`;
}

export async function ghiSoThucNhan(tx: Tx, id: string, i: { docKey: string; amount: number; note: string }, actor: string) {
  await lockKey(tx, 'pos:shift-deposit');
  const s = await caOf(tx, id);
  if (s.status !== 'closed' || !s.report) throw Errors.conflict('Ca chưa chốt — chốt ca rồi mới ghi số thực nhận');
  const p = (await phieuQuanhCa(tx, s)).find((x) => x.docKey === i.docKey)
    ?? (await sql<Row>`SELECT doc_key, doc_no, to_char(doc_date, 'YYYY-MM-DD') AS doc_date, shift_code, amount::text AS amount, status
          FROM bizcity_read.cash_transfers WHERE doc_key = ${i.docKey} AND branch_code = ${s.branch_code}`.execute(tx)).rows.map(toPhieu)[0];
  if (!p) throw Errors.notFound(`phiếu nộp ${i.docKey} của chi nhánh ${s.branch_code}`);
  const elsewhere = (await noiOCaKhac(tx, s, [p.docKey])).has(p.docKey);
  const nextNo = await soNgoaiLeTiep(tx);
  const rec = ghiThucNhan(s.shift_id, p, daGhiOf(s)[p.docKey], elsewhere, { amount: i.amount, note: i.note, by: actor, at: new Date().toISOString() }, () => nextNo);
  await sql`UPDATE mod_pos.shifts SET report = jsonb_set(report, '{deposits}', COALESCE(report->'deposits', '{}'::jsonb) || jsonb_build_object(${p.docKey}::text, ${JSON.stringify(rec)}::jsonb))
     WHERE shift_id = ${s.shift_id}`.execute(tx);
  return { docKey: p.docKey, ...rec };
}
