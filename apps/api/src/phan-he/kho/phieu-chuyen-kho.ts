// @bizcity-layer D modules/kho
// [2026-12-20 08:44 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-8: sự việc mang sourceRef.version = số bản của phiếu nguồn
// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — phiếu chuyển kho lập trên phần mềm kế toán (KHO01): lưu là xuất, thủ kho nhập xác nhận mới nhập (đóng góp)
/**
 * PHIẾU CHUYỂN KHO (KHO01) — lập trên phần mềm kế toán, cả hai đầu trên một phiếu (bảng stock_transfer_docs, 0099).
 * Không có sổ riêng: phiếu vào sổ thành HAI chứng từ "transfer" một đầu qua cửa ghi sổ của lõi (postDocumentIn):
 *   - Lưu phiếu = XUẤT: ghi ngay chứng từ đầu xuất (out_doc_key). Tồn chi nhánh + phân kho xuất giảm, hàng nằm trên tài khoản
 *     hàng đang chuyển. Dòng có số lô thì xuất đúng lô; trống thì lõi tự chọn lô hạn sớm trước.
 *   - Thủ kho nhập XÁC NHẬN: ghi chứng từ đầu nhập (in_doc_key) theo SỐ THỰC NHẬN, vào đúng các lô bên xuất đã xuất.
 *     Nhận thiếu thì phần chênh còn trên tài khoản hàng đang chuyển để xử lý. Cùng chi nhánh (chuyển giữa hai kho) thì
 *     mặc định nhận luôn khi lưu.
 *   - [2026-11-15 Nguyễn Văn Thủy] Nháp: "Ghi nháp" (mode=draft) chưa trừ tồn, chưa vào sổ; "Duyệt xuất" (…/ship) mới ghi đầu xuất (đóng góp).
 *   - Sửa sau khi duyệt xuất = BẢN ĐIỀU CHỈNH (…/adjust, bắt buộc lý do): sổ giữ bản đã duyệt; đầu nhận bị KHOÁ NHẬN tới khi duyệt.
 *       Chưa nhận: điều chỉnh đầu xuất. Đã nhận: điều chỉnh cả hai đầu — bên nhận phải XÁC NHẬN (…/adjust-confirm) rồi mới duyệt.
 *       Duyệt (…/adjust-approve): ghi phiên bản mới từng đầu, lõi đảo bút toán cũ bằng số âm; lưu lý do + thay đổi vào lịch sử.
 *       Phiếu XK-VCNB điện tử đã phát hành (einvoice) thì khi duyệt ghi số phiếu thay thế / điều chỉnh vào lịch sử.
 *   - Đã nhận mà chỉ lệch số nhận: BIÊN BẢN CHÊNH LỆCH = xác nhận nhận lại số thực nhận, bắt buộc ghi chú, lưu lịch sử.
 *   - Từ chối nhận: huỷ đầu xuất (trả tồn bên chuyển). Huỷ phiếu: huỷ cả hai đầu. Không xoá phiếu.
 *   - [2026-12-10 kiennt] NT-KHO-014 — NHẬN THIẾU: bên nhận nhập ĐỦ số xuất (đúng các lô đã xuất), phần lệch phần mềm lập PHIẾU TRẢ nháp
 *       chuyển ngược (kho nhập → kho xuất của phiếu gốc, return_of_id = phiếu gốc), đúng lô / hạn dùng (lô xuất sau cùng trả trước); dòng phiếu trả
 *       `<dòng gốc>~<n>`. Số nhận hiển thị = số xuất − số đang trả. Bỏ nhận / huỷ phiếu gốc: phiếu trả còn nháp huỷ theo, đã duyệt xuất thì chặn (đóng góp).
 *   - [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (ADR-0040 D048-8 = A1, chủ dự án chốt 19/12): NHẬN THEO THỰC NHẬN, NHẬN NHIỀU LẦN. Mỗi lần nhận là một sự việc
 *       (lần 1 = in_doc_key, lần n ≥ 2 = <in_doc_key>:<n>), ghi ở cột receipts (0256). Còn số chờ → trạng thái receiving; phần chưa nhận nằm ở
 *       hàng đang chuyển tới khi nhận tiếp hoặc lập biên bản. Nhận thiếu KHÔNG còn tự lập phiếu trả (luồng NT-KHO-014 ở trên chỉ còn cho phiếu cũ).
 *       Bỏ nhận = bỏ lần cuối. Phiếu nhận một lần trước 0256 (receipts rỗng) đọc như một lần nhận in_doc_key theo lines[].receivedQty.
 *   - [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b (17 §2.4): BIÊN BẢN CHÊNH LỆCH đóng phần chờ theo năm nguyên nhân. Bên xuất giao thiếu / hàng quay về kho xuất:
 *       phiên bản mới của đầu xuất với số xuất trừ phần biên bản. Mất trên đường / quy trách nhiệm / hao hụt định mức: sự việc nhận
 *       erp:ck:<id>:bb:<n> vào kho nhận + phiếu điều chỉnh giảm erp:ck:<id>:bb:<n>:x cùng ngày theo Mục đích xuất (kế toán khai TK đối ứng
 *       ở mục đích; mã không viết số tài khoản). Bỏ nhận lần cuối cũng bỏ được biên bản.
 * Phiếu chuyển từ website bán hàng (cầu nối) vẫn đi thẳng vào sổ như trước, không qua bảng này.
 *
 *   GET  /api/v1/kho/transfers?from=&to=&branchCodes=&warehouses=&status=&search=   danh sách
 *   GET  /api/v1/kho/transfers/:id                                                 một phiếu (kèm lô đã xuất từng dòng)
 *   GET  /api/v1/kho/transfers/stock?branchCode=&warehouse=&date=&skus=&exceptId=   tồn của các mã ở chi nhánh + phân kho
 *   POST /api/v1/kho/transfers                 lập (= xuất)          PUT /api/v1/kho/transfers/:id      sửa
 *   POST /api/v1/kho/transfers/:id/receive     xác nhận nhận         POST /…/:id/unreceive              bỏ xác nhận nhận
 *   POST /api/v1/kho/transfers/:id/reject      bên nhận từ chối      POST /…/:id/cancel                 huỷ phiếu
 *   POST /…/:id/ship  duyệt xuất (phiếu nháp)   POST /…/:id/adjust {reason}  lập điều chỉnh   POST /…/:id/adjust-confirm  bên nhận xác nhận
 *   POST /…/:id/adjust-approve {einvoiceReplacement?}  duyệt điều chỉnh   POST /…/:id/adjust-cancel  huỷ điều chỉnh
 *   PUT  /…/:id/einvoice {no, serial, date}  ghi số phiếu xuất kho kiêm vận chuyển nội bộ điện tử đã phát hành
 *   POST /api/v1/kho/transfers/:id/return {docDate, lines}  lập phiếu trả nháp cho hàng ĐÃ NHẬN gửi lại (PHASE-048 W4a)
 *   POST /api/v1/kho/transfers/:id/settle {date, note, lines[{lineKey, qty, cause, purposeCode?}]}  biên bản chênh lệch (PHASE-048 W4b)
 */
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { ingestDocumentSchema, kiemMaZ, laMaZ, type IngestDocument } from '@ketoan/contracts';
import { zodIssueTexts } from '@bizcity/platform/core/http';
import { db, toNumber, type Db } from '../../db/client.js';
import { authOf, documentPermissionOf, requirePermission, type AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { idParamSchema, ok } from '../../core/http.js';
import { defineAction, mountActions, type AnyActionDef } from '../../core/actions.js';
import { documentNumbers, documentService, documentStatusIn, postDocumentIn } from '../../kernel/public.js';
import { documentLots } from '../../modules/lots/lots.service.js';
import { perm } from '../../modules/access/permissions.js';
import { writeAudit } from '../../core/audit.js';
import { getSetting } from '@bizcity/platform/core/settings';
import { workspaceWhere } from '@bizcity/module-sdk';
import { kiemThamQuyenXuat, thamQuyenPhieu } from './tham-quyen-xuat.js';
import { giaTriDongChuyenKho, giaTriNhieuPhieu, phuongAnThueChuyenKho } from './chuyen-kho-thue.js'; // [2027-01-02 02:30 PM Nguyễn Văn Thủy] CK-2DAU — đơn giá / thành tiền dòng, phương án sổ thuế (đóng góp) // [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — thẩm quyền duyệt xuất trên chính phiếu

const tags = ['Kho — phiếu chuyển kho'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const round4 = (n: number) => Math.round(n * 10000) / 10000;

export const transferLineSchema = z.object({
  lineKey: z.string().trim().min(1).max(64),
  sku: z.string().trim().min(1, 'Dòng thiếu mã hàng').max(64),
  name: z.string().trim().max(500).default(''),
  unit: z.string().trim().max(32).default(''),
  qty: z.number().finite().positive('Số lượng phải lớn hơn 0'),
  /** Số thực nhận; trống = nhận đủ. */
  receivedQty: z.number().finite().min(0).optional(),
  // [2027-01-02 02:00 PM Nguyễn Văn Thủy] CK-2DAU — thực nhận chỉ là ghi chú: duyệt nhận cộng tồn bên nhận ĐỦ số trên phiếu; lệch thì gợi ý lập phiếu chuyển bù (đóng góp)
  /** Số bên nhận đếm được (ghi chú, không vào sổ). Khác số lượng ⇒ gợi ý phiếu chuyển bù thiếu / thừa. */
  actualQty: z.number().finite().min(0).optional(),
  lotNo: z.string().trim().max(64).optional().transform((x) => x || undefined),
  expDate: day.optional().or(z.literal('')).transform((x) => x || undefined),
  note: z.string().trim().max(500).optional().transform((x) => x || undefined),
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — dòng là hàng QUÀ (tặng) hay hàng chính: sổ kho ghi is_gift (đóng góp)
  isGift: z.boolean().optional().transform((x) => x || undefined),
  // [2026-12-12 03:00 PM Nguyễn Văn Thủy] TACHZ — dòng hàng Z (không hoá đơn): ghi xong tách sang phiếu chuyển kho Z (số + "Z"); kiểm tồn theo tồn Z (đóng góp)
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z đổi thành ô "Xuất VAT" như phân hệ Mua / Bán — false = hàng không hoá đơn (tồn Z),
  //   tách sang phiếu chuyển kho số + "Z"; tích (mặc định) = hàng có hoá đơn, không lưu trường. Phiếu chuyển kho Z: mọi dòng false (đóng góp)
  xuatVat: z.boolean().nullish().transform((x) => (x === false ? false : undefined)).optional(),
});
export type TransferLine = z.infer<typeof transferLineSchema>;

/**
 * [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Xuất VAT của dòng theo lý do phiếu — chuyển kho Z (KHONG-HD) thì mọi dòng `xuatVat: false`;
 * phiếu rời chuyển kho Z (đổi lý do) thì dòng về có hoá đơn; còn lại giữ ô người lập chọn (đóng góp)
 */
export function dongTheoLyDo(lyDo: string | null | undefined, lines: TransferLine[], lyDoCu?: string | null): TransferLine[] {
  if (lyDo === 'KHONG-HD') return lines.map((l) => ({ ...l, xuatVat: false }));
  // [2026-12-31 09:12 AM Nguyễn Văn Thủy] MA-Z — phiếu thường: Xuất VAT theo mã hàng, không chỉnh tay (mã đuôi Z = không xuất VAT → tách phiếu số + "Z") (đóng góp)
  void lyDoCu;
  return lines.map(({ xuatVat: _x, ...l }) => (laMaZ(l.sku) ? { ...l, xuatVat: false } : l));
}

export const transferInputSchema = z.object({
  docNo: z.string().trim().max(64).default(''),
  docDate: day,
  fromBranchCode: z.string().trim().min(1, 'Chưa chọn chi nhánh xuất').max(32),
  fromWarehouse: z.string().trim().max(64).default(''),
  toBranchCode: z.string().trim().min(1, 'Chưa chọn chi nhánh nhập').max(32),
  toWarehouse: z.string().trim().max(64).default(''),
  reasonCode: z.string().trim().max(32).optional().transform((x) => x || undefined),
  note: z.string().trim().max(1000).default(''),
  lines: z.array(transferLineSchema).min(1, 'Phiếu chưa có dòng hàng').max(2000),
  // [2026-12-10 12:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-107: mã đề nghị điều chuyển KHO04 mà phiếu này lập theo — shop NHẬN duyệt trên máy bán. Lớp phân quyền chi nhánh
  // (modules/access/quyen-chi-nhanh.ts) kiểm đề nghị rồi tính yêu cầu ở chi nhánh nhận; phiếu không ghi trường này (đóng góp)
  deNghiId: z.string().trim().max(32).optional(),
  /** Nhận luôn khi lưu (mặc định: cùng chi nhánh thì nhận luôn, khác chi nhánh thì chờ thủ kho nhập xác nhận). */
  receiveNow: z.boolean().optional(),
  /** draft = ghi nháp (chưa trừ tồn); ship = duyệt xuất luôn (mặc định — giữ cách cũ "lưu là xuất"). */
  mode: z.enum(['draft', 'ship']).optional(),
  // [2026-12-24 04:56 PM kiennt] BL-04 — "lập và xuất luôn" tách hàng không xuất VAT ngay ở máy chủ: đi qua phiếu nháp thì người lập bị chặn tự duyệt (đóng góp)
  /** Chỉ dùng khi lập mới và xuất luôn: đồng ý tách dòng bỏ tích Xuất VAT sang phiếu số + "Z" rồi xuất cả hai phiếu trong cùng giao dịch. */
  tachKhongXuatVat: z.boolean().optional(),
});
export type TransferInput = z.infer<typeof transferInputSchema>;

export const receiveSchema = z.object({
  receivedDate: day.optional(),
  /** Số thực nhận theo dòng; dòng không gửi = nhận đủ. */
  lines: z.array(z.object({ lineKey: z.string().min(1).max(64), receivedQty: z.number().finite().min(0) })).max(2000).default([]),
  note: z.string().trim().max(500).default(''),
  // [2026-12-22 11:25 AM Võ Hoàng] BL-24 — UAT71: phiên bản gốc lúc lưu dở (`rev` đọc từ phiếu); khác phiên bản hiện tại thì từ chối, không sinh lần nhận (đóng góp)
  /** Phiên bản phiếu lúc người nhận mở / lưu dở hộp nhận (`rev`). Có gửi mà phiếu đã đổi ⇒ CONFLICT nêu dòng đã đổi. Không gửi = như cũ. */
  expectedRev: z.string().min(1).max(64).optional(),
});

interface Row {
  id: string; doc_no: string; doc_date: string; from_branch_code: string; from_warehouse: string; to_branch_code: string; to_warehouse: string;
  reason_code: string | null; note: string; status: string; lines: TransferLine[]; received_date: string | null; received_by: string | null;
  received_note: string; out_doc_key: string; in_doc_key: string; created_by: string | null; updated_by: string | null; created_at: string; updated_at: string;
  adjust: AdjustState | null; adjustments: HistoryItem[]; einvoice: EInvoice | null; return_of_id: string | null; receipts: Receipt[];
  created_actor: string | null; edited_actor: string | null;
}
// [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: một lần nhận / biên bản (0256 stock_transfer_docs.receipts)
interface ReceiptLine { lineKey: string; qty: number; cause?: string; purposeCode?: string }
interface Receipt { n: number; kind: 'receipt' | 'settle'; docKeys: string[]; date: string; by: string; at: string; note: string; lines: ReceiptLine[]; legacy?: boolean }
interface EInvoice { no: string; serial?: string; date?: string }
interface AdjustState { reason: string; by: string; at: string; both: boolean; confirmedBy?: string; confirmedAt?: string; snapshot: Record<string, unknown> }
interface HistoryItem { kind: 'adjust' | 'chenh_lech' | 'tra_nhan_thieu' | 'tra_lai' | 'goi_y_bu'; ids?: { id: string; docNo: string; kind: 'thieu' | 'thua' }[]; reason: string; by: string; at: string; both?: boolean; confirmedBy?: string; approvedBy?: string; approvedAt?: string; changes: string[]; einvoiceOld?: EInvoice | null; einvoiceNew?: EInvoice | null }

const COLS = sql`id::text, doc_no, doc_date::text, from_branch_code, from_warehouse, to_branch_code, to_warehouse, reason_code, note, status, lines,
  received_date::text, received_by, received_note, out_doc_key, in_doc_key, created_by, updated_by, created_at::text, updated_at::text, adjust, adjustments, einvoice, return_of_id::text, receipts, created_actor, edited_actor`;

/** [2026-12-10 kiennt] NT-KHO-014 — `tra`: số đang trả theo dòng (phiếu trả chưa huỷ) → số nhận hiển thị = số xuất − số đang trả (đóng góp) */
function view(r: Row, tra?: ReadonlyMap<string, number>) {
  const lines = r.lines.map((l) => ({ ...l, receivedQty: l.receivedQty ?? (r.status === 'received' ? round4(l.qty - (tra?.get(l.lineKey) ?? 0)) : undefined) }));
  const qty = round4(lines.reduce((s, l) => s + l.qty, 0));
  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: receiving cũng có số đã nhận; số chờ = số xuất − đã nhận − đã lập biên bản
  const daNhan = r.status === 'received' || r.status === 'receiving';
  const received = daNhan ? round4(lines.reduce((s, l) => s + (l.receivedQty ?? l.qty), 0)) : 0;
  const xuLy = soDaXuLy(r);
  const pendingQty = r.status === 'shipped' || r.status === 'receiving' ? round4(r.lines.reduce((s, l) => s + Math.max(0, l.qty - (xuLy.get(l.lineKey) ?? 0)), 0)) : 0;
  return {
    id: r.id, docNo: r.doc_no, docDate: r.doc_date, fromBranchCode: r.from_branch_code, fromWarehouse: r.from_warehouse, toBranchCode: r.to_branch_code,
    toWarehouse: r.to_warehouse, reasonCode: r.reason_code ?? undefined, note: r.note, status: r.status, lines, receivedDate: r.received_date ?? undefined,
    receivedBy: r.received_by ?? undefined, receivedNote: r.received_note, outDocKey: r.out_doc_key, inDocKey: r.in_doc_key,
    createdBy: r.created_by ?? undefined, updatedBy: r.updated_by ?? undefined, createdAt: r.created_at, updatedAt: r.updated_at,
    totalQty: qty, totalReceived: received, short: r.status === 'received' && received < qty, pendingQty, receipts: r.receipts ?? [],
    adjust: r.adjust ? { reason: r.adjust.reason, by: r.adjust.by, at: r.adjust.at, both: r.adjust.both, confirmedBy: r.adjust.confirmedBy, confirmedAt: r.adjust.confirmedAt } : undefined,
    adjustments: r.adjustments ?? [], einvoice: r.einvoice ?? undefined, returnOfId: r.return_of_id ?? undefined,
    rev: revOf(r),
  };
}

// [2026-12-22 11:25 AM Võ Hoàng] BL-24 — UAT71 (FR71): phiên bản gốc của phiếu cho phiếu dở nhớ lúc lưu (đóng góp)
/**
 * Phiên bản của phiếu chuyển kho: `<số lần nhận / biên bản>-<băm>` trên trạng thái, dòng (mã, số xuất), các lần nhận / biên bản và cờ điều chỉnh.
 * Đọc lại không đổi gì thì giữ nguyên; nhận, bỏ nhận, lập biên bản, điều chỉnh, sửa dòng đều làm đổi. Phần đầu cho biết đã có bao nhiêu lần lúc lưu,
 * để câu từ chối nêu đúng các lần mới (`gocDaDoi`).
 */
function revOf(r: Row): string {
  const ds = dsLan(r);
  const h = createHash('sha1').update(JSON.stringify([r.status, r.lines.map((l) => [l.lineKey, l.sku, l.qty]), ds.map((x) => [x.n, x.kind, x.lines.map((l) => [l.lineKey, l.qty])]), Boolean(r.adjust)])).digest('hex').slice(0, 12);
  return `${ds.length}-${h}`;
}
const TEN_LAN: Record<Receipt['kind'], string> = { receipt: 'lần nhận', settle: 'biên bản chênh lệch' };
const ngayVi = (d: string) => d.split('-').reverse().join('/');
/** Câu từ chối khi phiếu đã đổi so với lúc lưu dở: nêu các lần nhận / biên bản mới theo dòng, hoặc nói rõ phiếu đã bị bỏ nhận / điều chỉnh. */
function gocDaDoi(cur: Row, expectedRev: string) {
  const ds = dsLan(cur);
  const k = Number.parseInt(expectedRev.split('-')[0] ?? '', 10);
  const sku = new Map(cur.lines.map((l) => [l.lineKey, l.sku]));
  const moi = Number.isFinite(k) && k <= ds.length ? ds.slice(k) : [];
  const changes = moi.flatMap((x) => x.lines.map((l) => ({ lineKey: l.lineKey, sku: sku.get(l.lineKey) ?? l.lineKey, qty: l.qty, kind: x.kind, date: x.date })));
  const chi = changes.length
    ? changes.map((c) => `${TEN_LAN[c.kind]} ${ngayVi(c.date)} — ${c.sku}: ${c.qty}`).join('; ')
    : Number.isFinite(k) && k > ds.length ? 'có lần nhận / biên bản đã bị bỏ' : cur.adjust ? 'phiếu đang được điều chỉnh' : 'dòng hàng hoặc trạng thái phiếu đã đổi';
  return Errors.conflict(`Phiếu ${cur.doc_no} đã đổi từ lúc lưu dở (${chi}). Chưa ghi gì: mở lại phiếu để so sánh rồi nhập lại số thực nhận.`, { changes, rev: revOf(cur) });
}

// [2026-12-10 kiennt] NT-KHO-014 — phiếu trả phần nhận thiếu (đóng góp)
type PhieuTra = { id: string; doc_no: string; status: string; return_of_id: string; lines: TransferLine[] };
/** Các phiếu trả còn hiệu lực (chưa huỷ, chưa bị từ chối) của các phiếu gốc. */
async function phieuTraCua(trx: Db, tenantId: string, ids: readonly string[]): Promise<PhieuTra[]> {
  if (!ids.length) return [];
  return (await sql<PhieuTra>`SELECT id::text, doc_no, status, return_of_id::text, lines FROM stock_transfer_docs
     WHERE tenant_id = ${tenantId} AND return_of_id = ANY(${[...ids]}::bigint[]) AND status NOT IN ('cancelled', 'rejected') ORDER BY id`.execute(trx)).rows;
}
/** Dòng gốc của một dòng phiếu trả (`<dòng gốc>~<n>`). */
const dongGoc = (lineKey: string) => lineKey.slice(0, Math.max(0, lineKey.lastIndexOf('~')));
/** Số đang trả theo phiếu gốc → dòng gốc. */
function soDangTra(ds: readonly PhieuTra[]): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>();
  for (const d of ds) {
    const t = m.get(d.return_of_id) ?? new Map<string, number>();
    for (const l of d.lines) { const k = dongGoc(l.lineKey); if (k) t.set(k, round4((t.get(k) ?? 0) + l.qty)); }
    m.set(d.return_of_id, t);
  }
  return m;
}
export type TransferView = ReturnType<typeof view>;
type TransferDetail = Awaited<ReturnType<typeof getTransfer>>;

// [2026-12-24 04:56 PM kiennt] BL-04 — R04 / L4-C01: người lập và người sửa nội dung cuối không tự duyệt xuất phiếu nháp; so mã người, không so tên; không miễn cho chủ đơn vị (đóng góp)
/** Vì sao người này không duyệt xuất được phiếu nháp (câu cho người dùng); undefined = duyệt được hoặc phiếu không còn nháp. */
function lyDoKhongDuyetXuat(r: Pick<Row, 'status' | 'created_actor' | 'edited_actor'>, nguoi: string): string | undefined {
  if (r.status !== 'draft') return undefined;
  if (!r.created_actor) return 'Phiếu nháp cũ chưa ghi mã người lập nên không duyệt xuất được: huỷ phiếu này rồi lập lại';
  if (r.created_actor === nguoi) return 'Bạn là người lập phiếu này: nhờ người khác duyệt xuất';
  if (r.edited_actor === nguoi) return 'Bạn là người sửa phiếu gần nhất: nhờ người khác duyệt xuất';
  return undefined;
}

async function load(trx: Db, tenantId: string, id: string, forUpdate = false): Promise<Row> {
  const r = (await sql<Row>`SELECT ${COLS} FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${id}::bigint ${forUpdate ? sql`FOR UPDATE` : sql``}`.execute(trx)).rows[0];
  if (!r) throw Errors.notFound('phiếu chuyển kho');
  return r;
}

const list = (s?: string) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []);

export async function listTransfers(trx: Db, tenantId: string, q: { from?: string; to?: string; branchCodes?: string; warehouses?: string; status?: string; search?: string }) {
  const codes = list(q.branchCodes);
  const whs = list(q.warehouses);
  const s = q.search?.trim() ? `%${q.search.trim().toLowerCase()}%` : null;
  const rows = (await sql<Row>`
    SELECT ${COLS} FROM stock_transfer_docs
     WHERE tenant_id = ${tenantId}
       ${q.from ? sql`AND doc_date >= ${q.from}::date` : sql``} ${q.to ? sql`AND doc_date <= ${q.to}::date` : sql``}
       ${codes.length ? sql`AND (from_branch_code = ANY(${codes}::text[]) OR to_branch_code = ANY(${codes}::text[]))` : sql``}
       ${whs.length ? sql`AND (from_warehouse = ANY(${whs}::text[]) OR to_warehouse = ANY(${whs}::text[]))` : sql``}
       ${q.status === 'pending' ? sql`AND status IN ('shipped', 'receiving')` : q.status ? sql`AND status = ${q.status}` : sql``}
       ${s ? sql`AND (lower(doc_no) LIKE ${s} OR lower(note) LIKE ${s} OR lower(lines::text) LIKE ${s})` : sql``}
     ORDER BY doc_date DESC, id DESC LIMIT 5000`.execute(trx)).rows;
  const tra = soDangTra(await phieuTraCua(trx, tenantId, rows.filter((r) => r.status === 'received').map((r) => r.id)));
  // [2027-01-02 05:10 PM Nguyễn Văn Thủy] CK-2DAU — đơn giá vốn / thành tiền từng dòng cho danh sách theo dòng hàng (một câu cho cả danh sách) (đóng góp)
  const gia = await giaTriNhieuPhieu(trx, tenantId, rows.filter((r) => r.status !== 'draft' && r.status !== 'cancelled').map((r) => ({ outDocKey: r.out_doc_key, lineKeys: r.lines.map((l) => l.lineKey) })));
  return rows.map((r) => { const v = view(r, tra.get(r.id)); const g = gia.get(r.out_doc_key); return g ? { ...v, lines: v.lines.map((l) => ({ ...l, unitCost: g.get(l.lineKey)?.unitCost, amount: g.get(l.lineKey)?.amount })) } : v; });
}

/** Một phiếu + các lô đầu xuất đã xuất theo từng dòng (dòng không ghi lô thì lõi tự chọn — xem ở đây). `nguoi` = mã người đang xem, để báo trước có duyệt xuất được không. */
export async function getTransfer(trx: Db, tenantId: string, id: string, nguoi: string) {
  const r = await load(trx, tenantId, id);
  const ds = await phieuTraCua(trx, tenantId, [id]);
  const v0 = view(r, soDangTra(ds).get(id));
  // [2027-01-02 02:30 PM Nguyễn Văn Thủy] CK-2DAU — đơn giá vốn / thành tiền từng dòng (đầu xuất đã ghi sổ; tháng chưa tính giá vốn thì trống) (đóng góp)
  const gia = r.status === 'draft' || r.status === 'cancelled' ? new Map<string, { unitCost: number; amount: number }>() : await giaTriDongChuyenKho(trx, tenantId, r.out_doc_key, r.lines.map((l) => l.lineKey)).catch(() => new Map<string, { unitCost: number; amount: number }>());
  const v = { ...v0, lines: v0.lines.map((l) => ({ ...l, unitCost: gia.get(l.lineKey)?.unitCost, amount: gia.get(l.lineKey)?.amount })) };
  let lots: Record<string, { lotNo: string; expDate: string | null; qty: number }[]> = {};
  try {
    if (r.status !== 'cancelled' && r.status !== 'rejected') {
      const d = await documentLots(trx, tenantId, r.out_doc_key);
      lots = Object.fromEntries(d.lines.map((l) => [r.lines[l.lineNo - 1]?.lineKey ?? String(l.lineNo), l.lots.map((x) => ({ lotNo: x.lotNo, expDate: x.expDate, qty: x.qty }))]));
    }
  } catch { /* chứng từ đầu xuất chưa có (dữ liệu cũ) */ }
  const ev = (await sql<{ doc_key: string; status: string; version: number }>`
    SELECT doc_key, status, version FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ANY(${[r.out_doc_key, r.in_doc_key, ...(r.receipts ?? []).flatMap((x) => x.docKeys)]}::text[])`.execute(trx)).rows;
  const leg = (k: string) => { const e = ev.find((x) => x.doc_key === k); return e ? { status: e.status, version: e.version } : null; };
  // [2026-12-10 kiennt] NT-KHO-014 — phiếu trả của phiếu này / phiếu gốc của phiếu trả này (đóng góp)
  const goc = r.return_of_id ? (await sql<{ doc_no: string }>`SELECT doc_no FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${r.return_of_id}::bigint`.execute(trx)).rows[0] : undefined;
  return {
    ...v, khongDuyetXuat: lyDoKhongDuyetXuat(r, nguoi), outLots: lots, ledger: { out: leg(r.out_doc_key), in: leg(r.in_doc_key), receipts: (r.receipts ?? []).map((x) => ({ n: x.n, kind: x.kind, legs: x.docKeys.map((k) => ({ docKey: k, ...leg(k) })) })) },
    returns: ds.map((d) => ({ id: d.id, docNo: d.doc_no, status: d.status })), returnOf: r.return_of_id && goc ? { id: r.return_of_id, docNo: goc.doc_no } : undefined,
    // [2027-01-02 02:00 PM Nguyễn Văn Thủy] CK-2DAU — gợi ý chuyển bù: còn lệch chưa lập phiếu bù thì hiện ở Tiện ích (đóng góp)
    goiYBu: (() => { const { thieu, thua } = dongLech(r); const daLap = phieuBuDaLap(r, ds); return { thieu: thieu.map((x) => ({ lineKey: x.l.lineKey, sku: x.l.sku, qty: x.n })), thua: thua.map((x) => ({ lineKey: x.l.lineKey, sku: x.l.sku, qty: x.n })), daLap, dung: r.status === 'received' && !r.adjust && !daLap.length && (thieu.length + thua.length) > 0 }; })(),
  };
}

/**
 * Tồn của các mã ở một chi nhánh + phân kho tại ngày (trống phân kho = kho mặc định), không tính chính phiếu đang sửa.
 * Theo thẻ kho của lõi (inventory_movements) — cùng số với báo cáo nhập xuất tồn.
 */
export async function stockAt(trx: Db, tenantId: string, q: { branchCode: string; warehouse?: string; date?: string; skus: string[]; exceptId?: string }) {
  if (!q.skus.length) return {};
  const b = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${q.branchCode}`.execute(trx)).rows[0];
  if (!b) throw Errors.validation(`Chi nhánh ${q.branchCode} không có`);
  // Dòng thẻ kho cũ ghi mã kho trống = kho mặc định của chi nhánh (cùng luật báo cáo kho, phân lô).
  const def = await warehouseOf(trx, tenantId, b.id, '', 'Kho');
  const wh = q.warehouse?.trim() || def;
  const except = q.exceptId ? (await sql<{ k: string }>`SELECT out_doc_key AS k FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${q.exceptId}::bigint
                                                       UNION ALL SELECT in_doc_key FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${q.exceptId}::bigint`.execute(trx)).rows.map((x) => x.k) : [];
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — tồn tách theo cờ hoá đơn dòng sổ kho (0231): Z = chờ hoá đơn + không hoá đơn (đóng góp)
  const rows = (await sql<{ sku: string; qty: string; z: string }>`
    SELECT im.sku, sum(im.qty)::text AS qty, COALESCE(sum(im.qty) FILTER (WHERE im.hoa_don IN ('cho_hoa_don', 'khong_hoa_don')), 0)::text AS z
      FROM inventory_movements im JOIN accounting_events e ON e.id = im.event_id
     WHERE im.tenant_id = ${tenantId} AND im.branch_id = ${b.id} AND ${wh === def ? sql`im.warehouse_code IN (${wh}, '')` : sql`im.warehouse_code = ${wh}`}
       AND im.sku = ANY(${q.skus}::text[]) ${q.date ? sql`AND im.doc_date <= ${q.date}::date` : sql``}
       ${except.length ? sql`AND NOT (e.doc_key = ANY(${except}::text[]))` : sql``}
     GROUP BY im.sku`.execute(trx)).rows;
  const out: Record<string, number> = Object.fromEntries(q.skus.map((s) => [s, 0]));
  const z: Record<string, number> = Object.fromEntries(q.skus.map((s) => [s, 0]));
  for (const r of rows) { out[r.sku] = toNumber(r.qty); z[r.sku] = toNumber(r.z); }
  return { warehouse: wh, stock: out, stockZ: z };
}

/* ------------------------------------------------------------------ kiểm tra + ghi sổ */

async function branchOf(trx: Db, tenantId: string, code: string, label: string) {
  const b = (await sql<{ id: string; code: string; is_active: boolean }>`SELECT id::text, code, is_active FROM branches WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(trx)).rows[0];
  if (!b) throw Errors.validation(`${label} ${code} chưa có trong danh mục chi nhánh`);
  return b;
}
/** Phân kho thật của một đầu: ghi thì phải thuộc chi nhánh và đang dùng; trống = kho mặc định của chi nhánh. */
async function warehouseOf(trx: Db, tenantId: string, branchId: string, code: string, label: string): Promise<string> {
  const ws = (await sql<{ code: string; is_default: boolean; is_active: boolean }>`SELECT code, is_default, is_active FROM warehouses WHERE tenant_id = ${tenantId} AND branch_id = ${branchId} ORDER BY id`.execute(trx)).rows;
  if (code) {
    const w = ws.find((x) => x.code === code);
    if (!w) throw Errors.validation(`${label} ${code} không thuộc chi nhánh đã chọn`);
    if (!w.is_active) throw Errors.validation(`${label} ${code} đã ngừng dùng`);
    return code;
  }
  const active = ws.filter((x) => x.is_active);
  return (active.find((x) => x.is_default) ?? (active.length === 1 ? active[0] : undefined))?.code ?? '';
}

async function validate(trx: Db, tenantId: string, d: TransferInput) {
  const from = await branchOf(trx, tenantId, d.fromBranchCode, 'Chi nhánh xuất');
  const to = await branchOf(trx, tenantId, d.toBranchCode, 'Chi nhánh nhập');
  const fromWh = await warehouseOf(trx, tenantId, from.id, d.fromWarehouse, 'Kho xuất');
  const toWh = await warehouseOf(trx, tenantId, to.id, d.toWarehouse, 'Kho nhập');
  if (from.id === to.id && fromWh === toWh) throw Errors.validation('Cùng chi nhánh thì kho xuất và kho nhập phải khác nhau');
  // [2026-12-05 12:30 AM Nguyễn Văn Thủy] HD — mã tạm hàng NCC (~) không xuống cửa hàng: máy bán chỉ biết mã mình — ghép mã trước (docs/nghiep-vu/39 GĐ4) (đóng góp)
  const lv = (await sql<{ level: string }>`SELECT level FROM branches WHERE id = ${to.id}::bigint`.execute(trx)).rows[0]?.level;
  const tam = lv === 'shop' ? d.lines.filter((l) => l.sku.startsWith('~')) : [];
  if (tam.length) throw Errors.validation(`Hàng chưa ghép mã không chuyển xuống cửa hàng: ${tam.map((l) => l.sku).join(', ')} — ghép vào mã mình ở MH22 › Thiết lập › Hàng NCC chưa ghép mã`,
    { findings: tam.map((l) => ({ code: 'VALIDATION_ERROR', field: `lines.${l.lineKey}.sku`, title: 'Mã tạm chưa ghép' })) });
  const keys = new Set<string>();
  for (const l of d.lines) {
    if (keys.has(l.lineKey)) throw Errors.validation(`Trùng khoá dòng ${l.lineKey}`);
    keys.add(l.lineKey);
    if (l.receivedQty !== undefined && l.receivedQty > l.qty) throw Errors.validation(`Dòng ${l.sku}: số nhận (${l.receivedQty}) lớn hơn số xuất (${l.qty})`);
  }
  // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — chuyển kho Z (KHONG-HD / số đuôi Z) và dòng bỏ tích Xuất VAT chỉ mã đuôi Z; dòng có hoá đơn không được mã Z (docs/nghiep-vu/72) (đóng góp)
  //   Trừ chuyển kho Z do phần mềm tự nhận ra (hàng nhập trước chưa có chứng từ mua — tạm Z như "nhận hoá đơn sau" ở Mua hàng): không kiểm.
  const zCua = (l: TransferLine) => d.reasonCode === 'KHONG-HD' || laMaZ(d.docNo) || l.xuatVat === false;
  if (d.lines.some((l) => laMaZ(l.sku) !== zCua(l)) && (await lyDoTuSuy(trx, tenantId, d.fromBranchCode, [...new Set(d.lines.map((l) => l.sku))], undefined)) !== 'KHONG-HD') {
    const coZ = new Set((await sql<{ sku: string }>`SELECT sku FROM products WHERE tenant_id = ${tenantId} AND sku = ANY(${d.lines.map((l) => `${l.sku}Z`)}::text[])`.execute(trx)).rows.map((r) => r.sku));
    const loi = [true, false].map((z) => kiemMaZ(d.lines.filter((l) => zCua(l) === z).map((l) => l.sku), z, (s) => coZ.has(s))).filter(Boolean);
    if (loi.length) throw Errors.validation(loi.join('; '));
  }
  return { fromWh, toWh, sameBranch: from.id === to.id };
}

async function nextVersion(trx: Db, tenantId: string, docKey: string) {
  return ((await documentStatusIn(trx, tenantId, docKey))?.version ?? 0) + 1;
}

// Số bản của phiếu tại lúc dựng sự việc (PHASE-048 S048-8, D048-10): trigger sổ chứng từ chung đã ghi bản này trong cùng giao dịch.
async function kemPhienBan(trx: Db, tenantId: string, raw: Record<string, unknown>) {
  const src = raw.sourceRef as { id: string };
  const b = (await sql<{ version: number }>`SELECT version FROM business_documents WHERE tenant_id = ${tenantId} AND doc_ref = ${`kho.transfer:${src.id}`}`.execute(trx)).rows[0];
  return b ? { ...raw, sourceRef: { ...src, version: Number(b.version) } } : raw;
}

async function ingest(trx: Db, auth: AuthContext, raw: Record<string, unknown>) {
  const parsed = ingestDocumentSchema.safeParse(await kemPhienBan(trx, auth.tenantId, raw));
  if (!parsed.success) throw Errors.validation('Chứng từ chuyển kho dựng từ phiếu không đúng khuôn', zodIssueTexts(parsed.error));
  await postDocumentIn(trx, auth, parsed.data as IngestDocument, { post: true, force: true });
  const e = (await sql<{ status: string; error_message: string | null }>`SELECT status, error_message FROM accounting_events WHERE tenant_id = ${auth.tenantId} AND doc_key = ${String(raw.docKey)}`.execute(trx)).rows[0];
  if (e?.status === 'error') throw Errors.posting(`Không ghi sổ được: ${e.error_message ?? ''}`);
}

const head = (r: Row) => ({ docNo: r.doc_no, docDate: r.doc_date, reasonCode: r.reason_code ?? undefined, sourceSystem: 'erp', sourceRef: { type: 'stock_transfer', id: r.id, label: r.doc_no }, extra: { transferGroup: `erp:ck:${r.id}` } });

/** Đầu XUẤT: chi nhánh + phân kho xuất, đúng số xuất; lô theo dòng (trống = lõi tự chọn hạn sớm trước). */
// [2026-11-27 kiennt] NT-KHO-003 — chặn xuất quá số tồn ở phiếu chuyển kho lập trong kế toán (KHO01), theo công tắc
// bizcity.kho.negative_stock (mặc định allow_warn = chỉ nhắc như cũ; đơn vị chọn block ở HT13). Kiểm ngay trước khi ghi sổ đầu xuất — mọi đường xuất đều qua đây:
// Ghi và duyệt xuất, Duyệt xuất phiếu nháp, Duyệt điều chỉnh. Ghi nháp không trừ tồn nên không kiểm (đóng góp)
export const XUAT_AM_KEY = 'bizcity.kho.negative_stock';
/** Mã cần vượt tồn kho xuất tại ngày phiếu (cộng theo mã, không tính chính phiếu này). Rỗng = đủ. */
// [2026-12-12 03:00 PM Nguyễn Văn Thủy] TACHZ — kiểm tồn ĐÚNG LOẠI: phiếu chuyển kho Z / dòng tích Z so với tồn Z (chờ + không hoá đơn), dòng thường so với
//   tồn có hoá đơn (gồm bảng kê) của mã ở kho xuất — không lấy hàng Z đi bằng phiếu có hoá đơn và ngược lại (đóng góp)
export async function thieuTonXuat(trx: Db, tenantId: string, r: Pick<Row, 'id' | 'from_branch_code' | 'from_warehouse' | 'doc_date' | 'lines'> & { reason_code?: string | null }) {
  const phieuZ = r.reason_code === 'KHONG-HD';
  const need = new Map<string, number>();
  for (const l of r.lines) if (l.sku && l.qty > 0) { const k = `${l.sku}|${phieuZ || l.xuatVat === false ? 'z' : 'hd'}`; need.set(k, (need.get(k) ?? 0) + l.qty); }
  if (!need.size) return [];
  const s = await stockAt(trx, tenantId, { branchCode: r.from_branch_code, warehouse: r.from_warehouse, date: r.doc_date, skus: [...new Set([...need.keys()].map((k) => k.split('|')[0]!))], exceptId: r.id });
  const tong: Record<string, number> = ('stock' in s ? s.stock : undefined) ?? {};
  const tonZ: Record<string, number> = ('stockZ' in s ? s.stockZ : undefined) ?? {};
  const wh = ('warehouse' in s ? s.warehouse : undefined) ?? '';
  return [...need].map(([k, q]) => {
    const [sku, loai] = k.split('|') as [string, 'z' | 'hd'];
    const have = loai === 'z' ? tonZ[sku] ?? 0 : (tong[sku] ?? 0) - (tonZ[sku] ?? 0);
    return { sku, loai, need: Math.round(q * 1e4) / 1e4, have: Math.round(have * 1e4) / 1e4, warehouse: wh };
  }).filter((x) => x.need > x.have + 1e-9);
}
async function chanXuatAm(trx: Db, tenantId: string, r: Row) {
  if ((await getSetting(trx, tenantId, XUAT_AM_KEY, { date: r.doc_date })).value !== 'block') return;
  const short = await thieuTonXuat(trx, tenantId, r);
  if (!short.length) return;
  const ngay = r.doc_date.split('-').reverse().join('/');
  throw Errors.validation(
    `Xuất quá số tồn: ${short.map((x) => `${x.sku} cần ${x.need}, tồn ${x.loai === 'z' ? 'không hoá đơn (Z)' : 'có hoá đơn'} ${x.have} ở ${x.warehouse || r.from_branch_code} ngày ${ngay}`).join('; ')}`
    + ' — sửa số lượng, hoặc nhập / chuyển hàng vào kho xuất trước. Muốn cho xuất quá tồn: HT13 Cấu hình hệ thống → bizcity.kho.negative_stock = allow_warn',
    { reason: 'KHO_STOCK_SHORT', items: short.map(({ sku, need, have }) => ({ sku, need, have })) });
}

async function postOut(trx: Db, auth: AuthContext, r: Row) {
  await chanXuatAm(trx, auth.tenantId, r);
  await ingest(trx, auth, {
    ...head(r), docType: 'transfer', leg: 'out', docKey: r.out_doc_key, version: await nextVersion(trx, auth.tenantId, r.out_doc_key),
    branchCode: r.from_branch_code, toBranchCode: r.to_branch_code,
    description: r.note || `Xuất chuyển kho ${r.doc_no} → ${r.to_branch_code}${r.to_warehouse ? ` · ${r.to_warehouse}` : ''}`,
    lines: r.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, amount: 0, warehouseCode: r.from_warehouse || undefined, lotNo: l.lotNo, expDate: l.expDate, ...(l.isGift ? { isGift: true } : {}) })),
    totals: { total: 0 },
  });
}

/**
 * Đầu NHẬP: chi nhánh + phân kho nhập, theo số thực nhận. Lô: dòng ghi lô thì đúng lô đó; không thì đúng các lô đầu xuất đã xuất
 * cho dòng đó (theo thứ tự), phần còn lại vào lô không số.
 */
async function postIn(trx: Db, auth: AuthContext, r: Row) {
  const qty = new Map(r.lines.map((l) => [l.lineKey, l.receivedQty ?? l.qty]));
  const posted = await postNhan(trx, auth, r, r.in_doc_key, r.received_date ?? r.doc_date, r.received_note, qty, new Map());
  if (!posted.length) await cancelLeg(trx, auth, r.in_doc_key, `Phiếu ${r.doc_no}: nhận 0`);
}

/**
 * [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: ghi MỘT lần nhận (sự việc `docKey`) với số nhận `qty` theo dòng. Lô: dòng ghi lô thì đúng lô đó; không thì theo các lô đầu
 * xuất đã xuất cho dòng (theo thứ tự), bỏ qua phần các lần trước đã nhận vào kho nhận (`truoc`); phần còn lại vào lô không số. Trả false khi không có dòng.
 */
async function postNhan(trx: Db, auth: AuthContext, r: Row, docKey: string, date: string, note: string, qty: ReadonlyMap<string, number>, truoc: ReadonlyMap<string, number>) {
  const out = await documentLots(trx, auth.tenantId, r.out_doc_key).catch(() => null);
  const lines: Record<string, unknown>[] = [];
  r.lines.forEach((l, i) => {
    let left = round4(qty.get(l.lineKey) ?? 0);
    if (left <= 0) return;
    let skip = round4(truoc.get(l.lineKey) ?? 0);
    const base = { sku: l.sku, name: l.name, unit: l.unit, amount: 0, warehouseCode: r.to_warehouse || undefined, ...(l.isGift ? { isGift: true } : {}) };
    if (!l.lotNo) {
      const outLots = out?.lines.find((x) => x.lineNo === i + 1)?.lots.filter((x) => x.dir === 'out') ?? [];
      outLots.forEach((x, k) => {
        const bo = round4(Math.min(skip, x.qty));
        skip = round4(skip - bo);
        const take = round4(Math.min(left, x.qty - bo));
        if (take <= 0) return;
        lines.push({ ...base, lineKey: `${l.lineKey}.${k + 1}`, qty: take, lotNo: x.lotNo || undefined, expDate: x.expDate ?? undefined });
        left = round4(left - take);
      });
    }
    if (left > 0) lines.push({ ...base, lineKey: l.lotNo ? l.lineKey : `${l.lineKey}.0`, qty: left, lotNo: l.lotNo, expDate: l.expDate });
  });
  if (!lines.length) return [];
  await ingest(trx, auth, {
    ...head(r), docType: 'transfer', leg: 'in', docKey, version: await nextVersion(trx, auth.tenantId, docKey),
    docDate: date, branchCode: r.to_branch_code, fromBranchCode: r.from_branch_code,
    description: note || r.note || `Nhận chuyển kho ${r.doc_no} ← ${r.from_branch_code}${r.from_warehouse ? ` · ${r.from_warehouse}` : ''}`,
    lines, totals: { total: 0 },
  });
  return lines as NhanLine[]; // [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b: trả các dòng đã ghi (lô) cho phiếu điều chỉnh của biên bản
}
type NhanLine = { lineKey: string; sku: string; name: string; unit: string; qty: number; lotNo?: string; expDate?: string; isGift?: boolean };

/**
 * [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: các lần nhận / biên bản của phiếu. Phiếu nhận một lần trước 0256 (receipts rỗng, đã nhận) = một lần nhận in_doc_key
 * theo lines[].receivedQty (phiếu NT-KHO-014 lưu đủ số xuất → không còn số chờ).
 */
function dsLan(r: Row): Receipt[] {
  if (r.receipts?.length) return r.receipts;
  if (r.status !== 'received') return [];
  return [{ n: 1, kind: 'receipt', docKeys: [r.in_doc_key], date: r.received_date ?? r.doc_date, by: r.received_by ?? '', at: r.updated_at, note: r.received_note,
    lines: r.lines.map((l) => ({ lineKey: l.lineKey, qty: l.receivedQty ?? l.qty })), legacy: true }];
}

/** Số đã xử lý theo dòng (đã nhận + đã lập biên bản). `chiVaoKhoNhan`: chỉ phần đã vào kho nhận (lô đầu xuất đã dùng). */
function soDaXuLy(r: Row, chiVaoKhoNhan = false): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of dsLan(r)) for (const l of x.lines) {
    if (chiVaoKhoNhan && x.kind === 'settle' && (l.cause === 'sender_short' || l.cause === 'returned')) continue;
    m.set(l.lineKey, round4((m.get(l.lineKey) ?? 0) + l.qty));
  }
  return m;
}

/** Ghi lại danh sách lần nhận: số nhận từng dòng, trạng thái (shipped / receiving / received), ngày / người / ghi chú lần cuối. */
async function ghiLan(trx: Db, auth: AuthContext, r: Row, ds: Receipt[]) {
  const nhan = new Map<string, number>();
  const xuLy = new Map<string, number>();
  for (const x of ds) for (const l of x.lines) {
    xuLy.set(l.lineKey, round4((xuLy.get(l.lineKey) ?? 0) + l.qty));
    if (x.kind === 'receipt') nhan.set(l.lineKey, round4((nhan.get(l.lineKey) ?? 0) + l.qty));
  }
  const du = r.lines.every((l) => (xuLy.get(l.lineKey) ?? 0) >= l.qty - 1e-9);
  const cuoi = ds[ds.length - 1];
  await touch(trx, auth, r.id, {
    receipts: ds.map(({ legacy: _l, ...x }) => x),
    lines: r.lines.map((l) => ({ ...l, receivedQty: ds.length ? nhan.get(l.lineKey) ?? 0 : undefined })),
    status: !ds.length ? 'shipped' : du ? 'received' : 'receiving',
    received_date: cuoi?.date ?? null, received_by: cuoi?.by ?? null, received_note: cuoi?.note ?? '',
  });
}

async function cancelLeg(trx: Db, auth: AuthContext, docKey: string, reason: string) {
  const s = await documentStatusIn(trx, auth.tenantId, docKey);
  if (s && s.status !== 'cancelled') await documentService.cancelIn(trx, auth, docKey, reason);
}

async function touch(trx: Db, auth: AuthContext, id: string, patch: Record<string, unknown>) {
  const JSONB = ['lines', 'adjust', 'adjustments', 'einvoice', 'receipts'];
  const sets = Object.entries(patch).map(([k, v]) => (JSONB.includes(k) ? sql`${sql.ref(k)} = ${v === null ? null : JSON.stringify(v)}::jsonb` : sql`${sql.ref(k)} = ${v}`));
  await sql`UPDATE stock_transfer_docs SET ${sql.join([...sets, sql`updated_by = ${auth.actorName || auth.actor}`, sql`updated_at = now()`])} WHERE tenant_id = ${auth.tenantId} AND id = ${id}::bigint`.execute(trx);
}

/** [2026-12-07 Nguyễn Văn Thủy] KHO — lý do chuyển kho do phần mềm suy theo chứng từ thực tế, người lập không chọn: mã hàng còn trong phiếu nhập
 *  "Nhập mua chưa có chứng từ" của chi nhánh xuất mà chưa có chứng từ mua duyệt → KHONG-HD (Chuyển / Nhận kho không hoá đơn); hết thì bỏ nhãn (đóng góp) */
// [2026-12-11 Nguyễn Văn Thủy] HOADONZ — người lập được tự chọn "Chuyển kho Z" (KHONG-HD): giữ lựa chọn, phần mềm chỉ tự bật thêm khi hàng chưa có chứng từ mua (đóng góp)
async function lyDoTuSuy(trx: Db, tenantId: string, branchCode: string, skus: string[], given: string | undefined): Promise<string | undefined> {
  const kept = given;
  if (!skus.length) return kept;
  const r = await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM accounting_events e JOIN branches b ON b.id = e.branch_id, jsonb_array_elements(e.payload->'lines') l
     WHERE e.tenant_id = ${tenantId} AND b.code = ${branchCode} AND e.doc_key LIKE 'kho:nk:%' AND e.payload->>'purposeCode' = 'NHAP-CHO-MUA' AND e.status <> 'cancelled'
       AND l->>'sku' = ANY(${skus}::text[])
       AND NOT EXISTS (SELECT 1 FROM purchase_documents p WHERE p.tenant_id = e.tenant_id AND p.data->>'stockReceiptKey' = e.doc_key AND p.status = 'approved')`.execute(trx);
  return (r.rows[0]?.n ?? 0) > 0 ? 'KHONG-HD' : kept;
}

/** [2026-12-11 Nguyễn Văn Thủy] HOADONZ — số phiếu chuyển kho: CK<yy><5 số>; chuyển kho Z (không hoá đơn) dải riêng, đuôi "Z" (đồng bộ thuế loại ra) (đóng góp) */
const laSoTuCapCk = (no: string) => /^CK\d{7,}Z?$/.test(no);
/** Số dự kiến (chưa cấp): số kế tiếp của dãy, hiện trên form trước khi ghi — đổi Z / dải chính là đổi theo. */
export async function soChuyenKhoDuKien(trx: Db, tenantId: string, docDate: string, z: boolean): Promise<string> {
  const r = (await sql<{ n: number }>`SELECT last_no AS n FROM document_sequences WHERE tenant_id = ${tenantId} AND doc_type = ${z ? 'kho:transfer:z' : 'kho:transfer'} AND year = ${Number(docDate.slice(0, 4))}`.execute(trx)).rows[0];
  return `CK${docDate.slice(2, 4)}${String((r?.n ?? 0) + 1).padStart(5, '0')}${z ? 'Z' : ''}`;
}
// [2026-12-12 03:30 PM Nguyễn Văn Thủy] TACHZ — số đã dùng (phiếu Z tách = số phiếu chính + "Z" trùng dạng với dải Z) thì bỏ qua, lấy số kế tiếp (đóng góp)
async function soChuyenKho(trx: Db, tenantId: string, docDate: string, z: boolean): Promise<string> {
  for (;;) {
    const n = await documentNumbers.next(trx, tenantId, z ? 'kho:transfer:z' : 'kho:transfer', Number(docDate.slice(0, 4)));
    const no = `CK${docDate.slice(2, 4)}${String(n).padStart(5, '0')}${z ? 'Z' : ''}`;
    if (!(await sql`SELECT 1 FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND doc_no = ${no}`.execute(trx)).rows.length) return no;
  }
}

/** Lập phiếu = xuất ngay; cùng chi nhánh (hoặc receiveNow) thì nhận luôn. */
/** `kiem`: kiểm thẩm quyền duyệt xuất trên phiếu vừa lập, trước khi ghi sổ đầu xuất (lập và xuất luôn — BL-16). */
export async function createTransfer(trx: Db, auth: AuthContext, input: TransferInput, kiem?: KiemXuat): Promise<TransferDetail> {
  const d = transferInputSchema.parse(input);
  d.reasonCode = await lyDoTuSuy(trx, auth.tenantId, d.fromBranchCode, [...new Set(d.lines.map((l) => l.sku))], d.reasonCode);
  d.lines = dongTheoLyDo(d.reasonCode, d.lines);
  const { fromWh, toWh, sameBranch } = await validate(trx, auth.tenantId, d);
  let docNo = d.docNo;
  if (!docNo) docNo = await soChuyenKho(trx, auth.tenantId, d.docDate, d.reasonCode === 'KHONG-HD');
  const dup = (await sql<{ id: string }>`SELECT id::text FROM stock_transfer_docs WHERE tenant_id = ${auth.tenantId} AND doc_no = ${docNo}`.execute(trx)).rows[0];
  if (dup) throw Errors.conflict(`Số phiếu ${docNo} đã có`);
  const draft = d.mode === 'draft';
  // [2026-12-24 04:56 PM kiennt] BL-04 — lập và xuất luôn có hàng không xuất VAT: nháp → tách → xuất cả hai, cùng một lệnh và một giao dịch nên không phải tự duyệt phiếu nháp (đóng góp)
  if (!draft && d.tachKhongXuatVat && soDongChuaTach(d.reasonCode, d.lines)) {
    const nhap = await createTransfer(trx, auth, { ...d, docNo, mode: 'draft', tachKhongXuatVat: undefined });
    const { main, z } = await tachZTransfer(trx, auth, nhap.id);
    for (const x of [main, z]) if (x) { const r = await load(trx, auth.tenantId, x.id, true); await kiem?.(r); await xuatPhieu(trx, auth, r, d.receiveNow); }
    return getTransfer(trx, auth.tenantId, (main ?? z).id, auth.actor);
  }
  if (!draft) chuaTachZ(d.reasonCode, d.lines);
  const receive = !draft && (d.receiveNow ?? sameBranch);
  // [2026-12-20 09:24 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-30: *_actor giữ mã người (auth.actor), *_by vẫn là tên hiển thị; luật tách người lập và người duyệt ở lyDoKhongDuyetXuat (BL-04)
  const id = (await sql<{ id: string }>`
    INSERT INTO stock_transfer_docs (tenant_id, doc_no, doc_date, from_branch_code, from_warehouse, to_branch_code, to_warehouse, reason_code, note, status, lines,
                                     received_date, received_by, out_doc_key, in_doc_key, created_by, updated_by, created_actor, edited_actor, shipped_actor)
    VALUES (${auth.tenantId}, ${docNo}, ${d.docDate}::date, ${d.fromBranchCode}, ${fromWh}, ${d.toBranchCode}, ${toWh}, ${d.reasonCode ?? null}, ${d.note},
            ${draft ? 'draft' : receive ? 'received' : 'shipped'}, ${JSON.stringify(d.lines)}::jsonb, ${receive ? d.docDate : null}::date, ${receive ? auth.actorName || auth.actor : null},
            '', '', ${auth.actorName || auth.actor}, ${auth.actorName || auth.actor}, ${auth.actor}, ${auth.actor}, ${draft ? null : auth.actor})
    RETURNING id::text`.execute(trx)).rows[0]!.id;
  await sql`UPDATE stock_transfer_docs SET out_doc_key = ${`erp:ck:${id}:out`}, in_doc_key = ${`erp:ck:${id}:in`} WHERE id = ${id}::bigint`.execute(trx);
  const r = await load(trx, auth.tenantId, id);
  if (!draft) {
    await kiem?.(r); // [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — hạn mức / phạm vi kho áp cả khi lập và xuất luôn
    await postOut(trx, auth, r);
    if (receive) await postIn(trx, auth, r);
  }
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/**
 * [2026-12-12 03:00 PM Nguyễn Văn Thủy] TACHZ — tách dòng không hoá đơn của phiếu nháp sang phiếu chuyển kho Z: số = số phiếu + "Z", cùng ngày / chi nhánh / kho,
 * lý do KHONG-HD (dòng kho hai đầu cờ không hoá đơn); phiếu Z là chứng từ con của phiếu chính trên sổ chứng từ. Mọi dòng không hoá đơn → chính phiếu thành phiếu Z (đóng góp)
 * [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: dòng cần tách = dòng bỏ tích Xuất VAT (thay cột Z) (đóng góp)
 */
export async function tachZTransfer(trx: Db, auth: AuthContext, id: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status !== 'draft') throw Errors.conflict('Chỉ tách hàng không xuất VAT ở phiếu nháp (chưa duyệt xuất)');
  if (cur.reason_code === 'KHONG-HD') throw Errors.validation('Phiếu đã là chuyển kho Z (không hoá đơn)');
  const khongXuat = cur.lines.filter((l) => l.xuatVat === false), coXuat = cur.lines.filter((l) => l.xuatVat !== false);
  if (!khongXuat.length) throw Errors.validation('Phiếu không có dòng nào bỏ tích Xuất VAT');
  const soZ = `${cur.doc_no}Z`;
  if (!coXuat.length) {
    await touch(trx, auth, id, { doc_no: soZ, reason_code: 'KHONG-HD', lines: dongTheoLyDo('KHONG-HD', khongXuat), edited_actor: auth.actor });
    return { main: null, z: await getTransfer(trx, auth.tenantId, id, auth.actor) };
  }
  const z = await createTransfer(trx, auth, { docNo: soZ, docDate: cur.doc_date, fromBranchCode: cur.from_branch_code, fromWarehouse: cur.from_warehouse, toBranchCode: cur.to_branch_code,
    toWarehouse: cur.to_warehouse, reasonCode: 'KHONG-HD', note: [`Hàng không xuất VAT tách từ ${cur.doc_no}`, cur.note].filter(Boolean).join(' — '), lines: khongXuat, mode: 'draft' });
  await touch(trx, auth, id, { lines: coXuat, edited_actor: auth.actor });
  await sql`SELECT bizcity_doc_link(${auth.tenantId}::bigint, ${`kho.transfer:${z.id}`}, ${`kho.transfer:${id}`}, 'source', ${auth.actor})`.execute(trx);
  return { main: await getTransfer(trx, auth.tenantId, id, auth.actor), z };
}

const soDongChuaTach = (reasonCode: string | null | undefined, lines: TransferLine[]) => (reasonCode === 'KHONG-HD' ? 0 : lines.filter((l) => l.xuatVat === false).length);
/** [2026-12-12 03:30 PM Nguyễn Văn Thủy] TACHZ — phiếu hàng có hoá đơn còn dòng không hoá đơn chưa tách thì không duyệt xuất (dòng kho sẽ mang sai cờ hoá đơn) (đóng góp) */
function chuaTachZ(reasonCode: string | null | undefined, lines: TransferLine[]) {
  const n = soDongChuaTach(reasonCode, lines);
  if (n) throw Errors.validation(`${n} dòng bỏ tích Xuất VAT (không hoá đơn) chưa tách — bấm "Tách hàng không xuất VAT" (hoặc Lưu nháp rồi tách) trước khi duyệt xuất`);
}

/** Kiểm thẩm quyền duyệt xuất trên chính phiếu (BL-16, tham-quyen-xuat.ts); ném FORBIDDEN khi bị từ chối. */
export type KiemXuat = (r: Row) => Promise<unknown>;

/** Duyệt xuất phiếu nháp: ghi đầu xuất (trừ tồn bên chuyển); cùng chi nhánh / receiveNow thì nhận luôn. */
export async function shipTransfer(trx: Db, auth: AuthContext, id: string, receiveNow?: boolean, kiem?: KiemXuat) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status !== 'draft') throw Errors.conflict('Chỉ duyệt xuất phiếu nháp');
  // [2026-12-24 04:56 PM kiennt] BL-04 — chặn tự duyệt; đọc mã người dưới khoá dòng nên hai lệnh cùng lúc không lọt (đóng góp)
  const chan = lyDoKhongDuyetXuat(cur, auth.actor);
  if (chan) throw Errors.forbidden(chan);
  chuaTachZ(cur.reason_code, cur.lines);
  await kiem?.(cur); // [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — sau BL-04: phạm vi tới kho, hạn mức theo phân công, uỷ quyền theo giờ; lõi ghi bằng chứng lúc ký
  return xuatPhieu(trx, auth, cur, receiveNow);
}

/** Ghi đầu xuất của phiếu nháp đã khoá dòng (và đầu nhận khi nhận luôn). Không kiểm người duyệt: nơi gọi phải kiểm. */
async function xuatPhieu(trx: Db, auth: AuthContext, cur: Row, receiveNow?: boolean) {
  const { id } = cur;
  const receive = receiveNow ?? cur.from_branch_code === cur.to_branch_code;
  await touch(trx, auth, id, receive ? { status: 'received', received_date: cur.doc_date, received_by: auth.actorName || auth.actor, shipped_actor: auth.actor } : { status: 'shipped', shipped_actor: auth.actor });
  const r = await load(trx, auth.tenantId, id);
  await postOut(trx, auth, r);
  if (receive) await postIn(trx, auth, r);
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/**
 * Sửa phiếu. Nháp: sửa tự do (mode=ship bị từ chối: người vừa sửa không tự duyệt — BL-04). Đã duyệt xuất / đã nhận: chỉ sửa được khi đang ĐIỀU CHỈNH — ghi nội dung,
 * KHÔNG ghi sổ (sổ giữ bản đã duyệt tới khi duyệt điều chỉnh).
 */
export async function updateTransfer(trx: Db, auth: AuthContext, id: string, input: TransferInput) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status === 'cancelled') throw Errors.conflict('Phiếu đã huỷ, không sửa được');
  if (cur.status === 'rejected') throw Errors.conflict('Phiếu đã bị bên nhận từ chối, không sửa được — lập phiếu mới');
  if (cur.status === 'shipped' && !cur.adjust) throw Errors.conflict('Phiếu đã duyệt xuất: bấm "Lập điều chỉnh" (ghi lý do) rồi mới sửa — đầu nhận bị khoá nhận trong lúc điều chỉnh');
  if (cur.status === 'received' && !cur.adjust) throw Errors.conflict('Đầu nhận đã nhận: lệch số nhận thì lập biên bản chênh lệch; sai phiếu thì đề nghị điều chỉnh hai đầu (bên nhận xác nhận)');
  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a
  if (cur.status === 'receiving') throw Errors.conflict('Phiếu đang nhận dở: nhận tiếp, lập biên bản chênh lệch, hoặc bỏ các lần nhận rồi mới sửa');
  const d = transferInputSchema.parse(input);
  // [2026-12-24 04:56 PM kiennt] BL-04 — sửa kèm duyệt = tự duyệt phần mình vừa sửa (đóng góp)
  if (cur.status === 'draft' && d.mode === 'ship') throw Errors.forbidden(lyDoKhongDuyetXuat(cur, auth.actor) ?? 'Người vừa sửa phiếu không tự duyệt xuất: lưu nháp rồi nhờ người khác duyệt, hoặc duyệt xuất mà không sửa');
  const { fromWh, toWh } = await validate(trx, auth.tenantId, d);
  const lyDo = (await lyDoTuSuy(trx, auth.tenantId, d.fromBranchCode, [...new Set(d.lines.map((l) => l.sku))], d.reasonCode)) ?? null;
  let docNo = d.docNo || cur.doc_no;
  // Số tự cấp lệch dải với chuyển kho Z (đuôi Z ↔ dải chính) thì cấp lại số đúng dải.
  if (laSoTuCapCk(docNo) && docNo.endsWith('Z') !== (lyDo === 'KHONG-HD')) docNo = await soChuyenKho(trx, auth.tenantId, d.docDate, lyDo === 'KHONG-HD');
  if (docNo !== cur.doc_no) {
    const dup = (await sql<{ id: string }>`SELECT id::text FROM stock_transfer_docs WHERE tenant_id = ${auth.tenantId} AND doc_no = ${docNo} AND id <> ${id}::bigint`.execute(trx)).rows[0];
    if (dup) throw Errors.conflict(`Số phiếu ${docNo} đã có`);
  }
  // Số nhận đã ghi khác số xuất (nhận thiếu) thì giữ; còn lại theo số xuất mới (nhận đủ).
  const lines = dongTheoLyDo(lyDo, d.lines, cur.reason_code).map((l) => {
    const old = cur.lines.find((x) => x.lineKey === l.lineKey);
    const keep = l.receivedQty ?? (old && old.receivedQty !== undefined && old.receivedQty !== old.qty ? Math.min(old.receivedQty, l.qty) : undefined);
    return { ...l, receivedQty: keep };
  });
  await touch(trx, auth, id, {
    doc_no: docNo, doc_date: d.docDate, from_branch_code: d.fromBranchCode, from_warehouse: fromWh, to_branch_code: d.toBranchCode, to_warehouse: toWh,
    reason_code: lyDo, note: d.note, lines, edited_actor: auth.actor,
  });
  if (cur.status === 'received' && cur.received_date && cur.received_date < d.docDate) await touch(trx, auth, id, { received_date: d.docDate });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/* ------------------------------------------------------------------ điều chỉnh sau khi duyệt xuất */

const SNAP_COLS = ['doc_no', 'doc_date', 'from_branch_code', 'from_warehouse', 'to_branch_code', 'to_warehouse', 'reason_code', 'note', 'lines', 'received_date', 'received_by', 'received_note'] as const;

/** Những gì đổi giữa bản chụp và bản hiện tại (câu ngắn cho lịch sử). */
function diffText(before: Record<string, unknown>, after: Row): string[] {
  const out: string[] = [];
  const head: [string, string][] = [['doc_date', 'Ngày'], ['from_branch_code', 'Chi nhánh xuất'], ['from_warehouse', 'Kho xuất'], ['to_branch_code', 'Chi nhánh nhập'], ['to_warehouse', 'Kho nhập'], ['note', 'Diễn giải']];
  for (const [k, label] of head) if (String(before[k] ?? '') !== String((after as unknown as Record<string, unknown>)[k] ?? '')) out.push(`${label}: ${before[k] ?? ''} → ${(after as unknown as Record<string, unknown>)[k] ?? ''}`);
  const bl = (before.lines as TransferLine[]) ?? [];
  const key = (l: TransferLine) => `${l.sku}|${l.lotNo ?? ''}`;
  const sum = (ls: TransferLine[], f: (l: TransferLine) => number) => ls.reduce((m, l) => m.set(key(l), (m.get(key(l)) ?? 0) + f(l)), new Map<string, number>());
  const bq = sum(bl, (l) => l.qty), aq = sum(after.lines, (l) => l.qty);
  for (const k of new Set([...bq.keys(), ...aq.keys()])) {
    const x = bq.get(k) ?? 0, y = aq.get(k) ?? 0;
    if (x !== y) out.push(`${k.replace(/\|$/, '').replace('|', ' lô ')}: SL ${x} → ${y}`);
  }
  return out;
}

/** Lập điều chỉnh phiếu đã duyệt xuất / đã nhận: chụp bản đang có; đầu nhận bị khoá nhận; sổ giữ nguyên. */
export async function startAdjust(trx: Db, auth: AuthContext, id: string, reason: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status !== 'shipped' && cur.status !== 'received') throw Errors.conflict(cur.status === 'draft' ? 'Phiếu nháp sửa trực tiếp, không cần điều chỉnh' : cur.status === 'receiving' ? 'Phiếu đang nhận dở: bỏ các lần nhận rồi mới điều chỉnh' : 'Phiếu đã huỷ / bị từ chối, không điều chỉnh được');
  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: biên bản chênh lệch đã ghi theo số xuất cũ — huỷ biên bản trước (các lần nhận thì gộp lại khi duyệt)
  if (cur.receipts?.some((x) => x.kind === 'settle')) throw Errors.conflict('Phiếu đã có biên bản chênh lệch: huỷ biên bản rồi mới điều chỉnh');
  if (cur.adjust) throw Errors.conflict('Phiếu đang điều chỉnh');
  if (reason.trim().length < 5) throw Errors.validation('Ghi lý do điều chỉnh (ít nhất 5 ký tự)');
  // [2026-12-10 kiennt] NT-KHO-014 — đang có phiếu trả phần nhận thiếu thì điều chỉnh sẽ lệch với phiếu trả: xử lý phiếu trả trước (đóng góp)
  const tra = await phieuTraCua(trx, auth.tenantId, [id]);
  if (tra.length) throw Errors.conflict(`Phiếu có phiếu trả phần nhận thiếu ${tra.map((d) => d.doc_no).join(', ')} — huỷ phiếu trả trước rồi mới điều chỉnh`);
  const snapshot = Object.fromEntries(SNAP_COLS.map((k) => [k, (cur as unknown as Record<string, unknown>)[k]]));
  const adjust: AdjustState = { reason: reason.trim(), by: auth.actorName || auth.actor, at: new Date().toISOString(), both: cur.status === 'received', snapshot };
  await touch(trx, auth, id, { adjust });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.adjust_started', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, reason: adjust.reason, both: adjust.both, einvoice: cur.einvoice } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** Bên nhận xác nhận đề nghị điều chỉnh hai đầu (phiếu đã nhận). */
export async function confirmAdjust(trx: Db, auth: AuthContext, id: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (!cur.adjust?.both) throw Errors.conflict('Phiếu không có đề nghị điều chỉnh hai đầu');
  const adjust = { ...cur.adjust, confirmedBy: auth.actorName || auth.actor, confirmedAt: new Date().toISOString() };
  await touch(trx, auth, id, { adjust });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.adjust_confirmed', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, reason: cur.adjust.reason } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** Duyệt điều chỉnh: ghi phiên bản mới của đầu xuất (và đầu nhập nếu đã nhận) — lõi đảo bút toán cũ; lưu lịch sử. */
export async function approveAdjust(trx: Db, auth: AuthContext, id: string, einvoiceReplacement?: EInvoice) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (!cur.adjust) throw Errors.conflict('Phiếu không đang điều chỉnh');
  if (cur.adjust.both && !cur.adjust.confirmedBy) throw Errors.conflict('Phiếu đã nhận: chờ bên nhận xác nhận đề nghị điều chỉnh rồi mới duyệt');
  if (cur.einvoice && !einvoiceReplacement?.no) throw Errors.validation(`Phiếu XK-VCNB điện tử ${cur.einvoice.no} đã phát hành: ghi số phiếu thay thế / điều chỉnh trước khi duyệt`);
  const item: HistoryItem = {
    kind: 'adjust', reason: cur.adjust.reason, by: cur.adjust.by, at: cur.adjust.at, both: cur.adjust.both, confirmedBy: cur.adjust.confirmedBy,
    approvedBy: auth.actorName || auth.actor, approvedAt: new Date().toISOString(), changes: diffText(cur.adjust.snapshot, cur),
    einvoiceOld: cur.einvoice, einvoiceNew: einvoiceReplacement?.no ? einvoiceReplacement : cur.einvoice,
  };
  await postOut(trx, auth, cur);
  if (cur.status === 'received') {
    // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: phiếu nhận theo lần → các lần nhận gộp về một lần nhận in_doc_key theo số nhận đã điều chỉnh
    for (const x of cur.receipts ?? []) for (const k of x.docKeys) if (k !== cur.in_doc_key) await cancelLeg(trx, auth, k, `Gộp các lần nhận khi duyệt điều chỉnh phiếu ${cur.doc_no}`);
    await postIn(trx, auth, cur);
    if (cur.receipts?.length) {
      await ghiLan(trx, auth, cur, [{ n: 1, kind: 'receipt', docKeys: [cur.in_doc_key], date: cur.received_date ?? cur.doc_date, by: auth.actorName || auth.actor, at: new Date().toISOString(),
        note: `Gộp các lần nhận khi duyệt điều chỉnh: ${cur.adjust.reason}`, lines: cur.lines.map((l) => ({ lineKey: l.lineKey, qty: l.receivedQty ?? l.qty })).filter((l) => l.qty > 0) }]);
    }
  }
  await touch(trx, auth, id, { adjust: null, adjustments: [...(cur.adjustments ?? []), item], ...(einvoiceReplacement?.no ? { einvoice: einvoiceReplacement } : {}) });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.adjust_approved', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, ...item } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** Huỷ điều chỉnh: trả nội dung về bản đã duyệt (bản chụp); sổ không đổi. */
export async function cancelAdjust(trx: Db, auth: AuthContext, id: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (!cur.adjust) throw Errors.conflict('Phiếu không đang điều chỉnh');
  await touch(trx, auth, id, { ...cur.adjust.snapshot, adjust: null });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.adjust_cancelled', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, reason: cur.adjust.reason } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** Ghi số phiếu xuất kho kiêm vận chuyển nội bộ điện tử đã phát hành (đổi số sau đó phải qua điều chỉnh). */
export async function setEInvoice(trx: Db, auth: AuthContext, id: string, e: EInvoice) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status === 'draft' || cur.status === 'cancelled' || cur.status === 'rejected') throw Errors.conflict('Chỉ ghi số phiếu điện tử cho phiếu đã duyệt xuất');
  if (cur.einvoice?.no && cur.einvoice.no !== e.no) throw Errors.conflict(`Đã ghi phiếu điện tử ${cur.einvoice.no}: đổi số thì lập điều chỉnh (ghi số phiếu thay thế khi duyệt)`);
  await touch(trx, auth, id, { einvoice: e });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.einvoice_set', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, einvoice: e } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** Thủ kho nhập xác nhận: ghi đầu nhập theo số thực nhận (gọi lại khi đã nhận = sửa số nhận). */
// [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (D048-8 = A1): mỗi lần gọi là MỘT lần nhận theo số thực nhận; phần chưa nhận ở hàng đang chuyển (receiving), không tự lập phiếu trả.
//   Dòng không gửi = nhận đủ phần còn chờ. Khoá dòng phiếu (FOR UPDATE) xếp hàng hai yêu cầu cùng lúc: yêu cầu sau thấy số chờ mới.
export async function receiveTransfer(trx: Db, auth: AuthContext, id: string, input: z.infer<typeof receiveSchema>) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status === 'cancelled' || cur.status === 'rejected') throw Errors.conflict(`Phiếu ${cur.status === 'cancelled' ? 'đã huỷ' : 'đã bị từ chối'}, không nhận được`);
  if (cur.status === 'draft') throw Errors.conflict('Phiếu nháp: bên xuất chưa duyệt xuất');
  if (cur.adjust) throw Errors.conflict('Phiếu đang được điều chỉnh: chờ duyệt điều chỉnh rồi mới nhận');
  // BL-24 — UAT71: phiếu đã đổi so với lúc lưu dở ⇒ dừng trước mọi ghi (không lần nhận, không sự việc kế toán)
  if (input.expectedRev !== undefined && input.expectedRev !== revOf(cur)) throw gocDaDoi(cur, input.expectedRev);
  const ds = dsLan(cur);
  const xuLy = soDaXuLy(cur);
  const con = (l: TransferLine) => round4(l.qty - (xuLy.get(l.lineKey) ?? 0));
  if (cur.lines.every((l) => con(l) <= 1e-9)) throw Errors.conflict('Phiếu đã nhận đủ: sửa số nhận thì bỏ nhận lần cuối rồi nhận lại');
  const known = new Set(cur.lines.map((l) => l.lineKey));
  for (const l of input.lines) if (!known.has(l.lineKey)) throw Errors.validation(`Dòng ${l.lineKey} không có trong phiếu ${cur.doc_no}`);
  // [2027-01-02 02:00 PM Nguyễn Văn Thủy] CK-2DAU — duyệt nhận = cộng tồn bên nhận ĐỦ số còn chờ của mọi dòng; số gửi lên chỉ là thực nhận (ghi chú) (đóng góp)
  const byKey = new Map(input.lines.map((l) => [l.lineKey, l.receivedQty]));
  const nhan = new Map<string, number>();
  for (const l of cur.lines) { const c = con(l); if (c > 1e-9) nhan.set(l.lineKey, round4(c)); }
  const thuc = new Map(cur.lines.map((l) => [l.lineKey, round4(byKey.get(l.lineKey) ?? l.actualQty ?? l.qty)]));
  const cuoi = ds[ds.length - 1];
  const date = input.receivedDate ?? cuoi?.date ?? cur.doc_date;
  if (date < cur.doc_date) throw Errors.validation(`Ngày nhận (${date}) không được trước ngày xuất (${cur.doc_date})`);
  if (cuoi && date < cuoi.date) throw Errors.validation(`Ngày nhận (${date}) không được trước lần nhận trước (${cuoi.date})`);
  const n = ds.length + 1;
  const docKey = n === 1 ? cur.in_doc_key : `${cur.in_doc_key}:${n}`;
  await postNhan(trx, auth, cur, docKey, date, input.note, nhan, soDaXuLy(cur, true));
  const lan: Receipt = { n, kind: 'receipt', docKeys: [docKey], date, by: auth.actorName || auth.actor, at: new Date().toISOString(), note: input.note,
    lines: [...nhan].map(([lineKey, qty]) => ({ lineKey, qty })) };
  await ghiLan(trx, auth, { ...cur, lines: cur.lines.map((l) => ({ ...l, actualQty: thuc.get(l.lineKey) })) }, [...ds, lan]);
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.receipt', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, n, docKey, date, lines: lan.lines } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/**
 * [2026-12-10 kiennt] NT-KHO-014 — lập phiếu trả NHÁP cho phần nhận thiếu: chuyển ngược (chi nhánh + phân kho nhập → xuất của phiếu gốc), cùng lý do.
 * Lô: dòng gốc ghi lô thì đúng lô đó; không thì theo các lô đầu xuất đã xuất, lô xuất sau cùng trả trước, trừ phần các phiếu trả trước đã lấy;
 * mỗi lô một dòng (kèm hạn dùng). Phiếu do phần mềm lập trong lần nhận (không qua quyền lập phiếu của người nhận) — nháp, người có quyền duyệt xuất (đóng góp)
 */
async function lapPhieuTra(trx: Db, auth: AuthContext, r: Row, thieu: { l: TransferLine; n: number }[], traCu: readonly PhieuTra[], date: string, nhanToi?: ReadonlyMap<string, number>) {
  // nuot-loi: chứng từ đầu xuất chưa có lô (dữ liệu cũ) → trả theo lô ghi trên dòng / lô không số, như đầu nhận (postIn)
  const out = await documentLots(trx, auth.tenantId, r.out_doc_key).catch(() => null);
  const lines: TransferLine[] = [];
  for (const { l, n } of thieu) {
    const i = r.lines.findIndex((x) => x.lineKey === l.lineKey);
    let lots: { lotNo?: string; expDate?: string; qty: number }[] = l.lotNo ? [{ lotNo: l.lotNo, expDate: l.expDate, qty: l.qty }]
      : (out?.lines.find((x) => x.lineNo === i + 1)?.lots.filter((x) => x.dir === 'out').map((x) => ({ lotNo: x.lotNo || undefined, expDate: x.expDate ?? undefined, qty: x.qty })) ?? []);
    const sum = round4(lots.reduce((t, x) => t + x.qty, 0));
    if (sum < l.qty) lots = [...lots, { lotNo: l.lotNo, expDate: l.expDate, qty: round4(l.qty - sum) }]; // phần không lô (như đầu nhận)
    // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: phiếu trả lập tay chỉ lấy các lô đã vào kho nhận (`nhanToi` đơn vị đầu tiên theo thứ tự lô đầu xuất, như postNhan)
    const cap = nhanToi?.get(l.lineKey);
    if (cap !== undefined) { let con = cap; lots = lots.map((x) => { const q = round4(Math.min(con, x.qty)); con = round4(con - q); return { ...x, qty: q }; }).filter((x) => x.qty > 0); }
    // Phần các phiếu trả trước đã lấy (theo lô, từ lô cuối).
    const used = new Map<string, number>();
    for (const d of traCu) for (const x of d.lines) if (dongGoc(x.lineKey) === l.lineKey) used.set(x.lotNo ?? '', round4((used.get(x.lotNo ?? '') ?? 0) + x.qty));
    const con = [...lots].reverse().map((x) => {
      const u = used.get(x.lotNo ?? '') ?? 0; const bo = Math.min(u, x.qty);
      used.set(x.lotNo ?? '', round4(u - bo));
      return { ...x, qty: round4(x.qty - bo) };
    });
    let left = n; let k = traCu.flatMap((d) => d.lines).filter((x) => dongGoc(x.lineKey) === l.lineKey).length;
    for (const x of con) {
      const take = round4(Math.min(left, x.qty));
      if (take <= 0) continue;
      lines.push({ lineKey: `${l.lineKey}~${++k}`, sku: l.sku, name: l.name, unit: l.unit, qty: take, lotNo: x.lotNo, expDate: x.expDate, note: `Trả nhận thiếu ${r.doc_no}`, isGift: l.isGift });
      left = round4(left - take);
      if (left <= 0) break;
    }
    if (left > 0) throw Errors.conflict(`Dòng ${l.sku}: không tìm đủ lô đã xuất để trả ${n} — kiểm lại phiếu ${r.doc_no}`);
  }
  const t = await createTransfer(trx, auth, {
    docNo: '', docDate: date, fromBranchCode: r.to_branch_code, fromWarehouse: r.to_warehouse, toBranchCode: r.from_branch_code, toWarehouse: r.from_warehouse,
    reasonCode: r.reason_code ?? undefined, note: `Trả phần nhận thiếu của phiếu ${r.doc_no}`, lines, mode: 'draft',
  });
  await sql`UPDATE stock_transfer_docs SET return_of_id = ${r.id}::bigint WHERE tenant_id = ${auth.tenantId} AND id = ${t.id}::bigint`.execute(trx);
  return t;
}

export const returnSchema = z.object({
  docDate: day,
  lines: z.array(z.object({ lineKey: z.string().min(1).max(64), qty: z.number().finite().positive() })).min(1).max(2000),
  note: z.string().trim().max(500).default(''),
});

/**
 * [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (D048-8): phiếu trả lập TAY cho hàng đã nhận vào kho nhận rồi gửi lại kho xuất (hàng sai mẫu, hỏng, thừa).
 * Số trả mỗi dòng ≤ số đã nhận − số các phiếu trả còn hiệu lực. Dùng lại cách chia lô của NT-KHO-014 (lapPhieuTra): phiếu nháp chuyển ngược,
 * return_of_id = phiếu gốc (vai returns). Phần CHƯA nhận không trả bằng phiếu này — lập biên bản chênh lệch.
 */
export async function returnTransfer(trx: Db, auth: AuthContext, id: string, input: z.infer<typeof returnSchema>) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status !== 'received' && cur.status !== 'receiving') throw Errors.conflict('Chỉ lập phiếu trả cho phiếu đã nhận hàng');
  if (cur.adjust) throw Errors.conflict('Phiếu đang điều chỉnh: chờ duyệt hoặc huỷ điều chỉnh trước');
  const ds = dsLan(cur);
  const cuoi = ds[ds.length - 1];
  if (cuoi && input.docDate < cuoi.date) throw Errors.validation(`Ngày phiếu trả (${input.docDate}) không được trước lần nhận cuối (${cuoi.date})`);
  const nhan = new Map<string, number>();
  for (const x of ds) if (x.kind === 'receipt') for (const l of x.lines) nhan.set(l.lineKey, round4((nhan.get(l.lineKey) ?? 0) + l.qty));
  const traCu = await phieuTraCua(trx, auth.tenantId, [id]);
  const dangTra = soDangTra(traCu).get(id) ?? new Map<string, number>();
  const tra: { l: TransferLine; n: number }[] = [];
  for (const x of input.lines) {
    const l = cur.lines.find((y) => y.lineKey === x.lineKey);
    if (!l) throw Errors.validation(`Dòng ${x.lineKey} không có trong phiếu ${cur.doc_no}`);
    const conGiu = round4((nhan.get(l.lineKey) ?? 0) - (dangTra.get(l.lineKey) ?? 0));
    if (x.qty > conGiu + 1e-9) throw Errors.validation(`Dòng ${l.sku}: chỉ còn ${conGiu} đã nhận chưa trả, không trả ${x.qty} được`);
    tra.push({ l, n: round4(x.qty) });
  }
  const t = await lapPhieuTra(trx, auth, cur, tra, traCu, input.docDate, nhan);
  const item: HistoryItem = { kind: 'tra_lai', reason: input.note || `Trả lại hàng đã nhận — phiếu trả ${t.docNo}`, by: auth.actorName || auth.actor, at: new Date().toISOString(),
    changes: tra.map((x) => `${x.l.sku}: trả ${x.n} bằng phiếu ${t.docNo}`) };
  await touch(trx, auth, id, { adjustments: [...(cur.adjustments ?? []), item] });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.return', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, ...item } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

// [2027-01-02 02:00 PM Nguyễn Văn Thủy] CK-2DAU — gợi ý chuyển bù (đóng góp)
/** Dòng lệch giữa số trên phiếu và thực nhận (ghi chú lúc duyệt nhận). */
function dongLech(r: Pick<Row, 'lines'>) {
  const thieu: { l: TransferLine; n: number }[] = [], thua: { l: TransferLine; n: number }[] = [];
  for (const l of r.lines) {
    if (l.actualQty === undefined) continue;
    const d = round4(l.actualQty - l.qty);
    if (d < -1e-9) thieu.push({ l, n: -d }); else if (d > 1e-9) thua.push({ l, n: d });
  }
  return { thieu, thua };
}
/** Các phiếu bù đã lập (còn hiệu lực) của lần gợi ý gần nhất; rỗng = gợi ý còn dùng được. */
function phieuBuDaLap(r: Pick<Row, 'adjustments'>, traCu: readonly PhieuTra[]) {
  const moi = [...(r.adjustments ?? [])].reverse().find((h) => h.kind === 'goi_y_bu');
  const con = new Set(traCu.map((x) => x.id));
  return (moi?.ids ?? []).filter((x) => con.has(x.id));
}

/**
 * Gợi ý sau duyệt nhận: thực nhận ≠ số trên phiếu ⇒ lập phiếu chuyển NHÁP, nối hai chiều với phiếu gốc (return_of_id ↔ lịch sử 'goi_y_bu').
 *   Thiếu: chuyển ngược bên nhận → bên xuất phần thiếu (đúng lô đã xuất, như phiếu trả).
 *   Thừa : chuyển tiếp bên xuất → bên nhận phần thừa (dòng `<dòng gốc>+<n>`, không tính là phiếu trả).
 * Dùng một lần cho cả hai đầu: còn phiếu bù chưa huỷ thì không lập lại. Không lập phiếu điều chỉnh.
 */
export async function goiYBuTransfer(trx: Db, auth: AuthContext, id: string, docDate?: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status !== 'received') throw Errors.conflict('Chỉ lập phiếu bù cho phiếu đã duyệt nhận');
  if (cur.adjust) throw Errors.conflict('Phiếu đang điều chỉnh: chờ duyệt hoặc huỷ điều chỉnh trước');
  const traCu = await phieuTraCua(trx, auth.tenantId, [id]);
  const daLap = phieuBuDaLap(cur, traCu);
  if (daLap.length) throw Errors.conflict(`Đã lập phiếu bù: ${daLap.map((x) => x.docNo).join(', ')}`);
  const { thieu, thua } = dongLech(cur);
  if (!thieu.length && !thua.length) throw Errors.conflict('Thực nhận khớp số trên phiếu: không cần phiếu bù');
  const date = docDate ?? cur.received_date ?? cur.doc_date;
  const ids: NonNullable<HistoryItem['ids']> = [];
  if (thieu.length) {
    const t = await lapPhieuTra(trx, auth, cur, thieu, traCu, date, new Map(cur.lines.map((l) => [l.lineKey, l.qty])));
    ids.push({ id: t.id, docNo: t.docNo, kind: 'thieu' });
  }
  if (thua.length) {
    const t = await createTransfer(trx, auth, {
      docNo: '', docDate: date, fromBranchCode: cur.from_branch_code, fromWarehouse: cur.from_warehouse, toBranchCode: cur.to_branch_code, toWarehouse: cur.to_warehouse,
      reasonCode: cur.reason_code ?? undefined, note: `Bù phần nhận thừa của phiếu ${cur.doc_no}`, mode: 'draft',
      lines: thua.map(({ l, n }, k) => ({ lineKey: `${l.lineKey}+${k + 1}`, sku: l.sku, name: l.name, unit: l.unit, qty: n, lotNo: l.lotNo, expDate: l.expDate, note: `Bù nhận thừa ${cur.doc_no}`, isGift: l.isGift })),
    });
    await sql`UPDATE stock_transfer_docs SET return_of_id = ${cur.id}::bigint WHERE tenant_id = ${auth.tenantId} AND id = ${t.id}::bigint`.execute(trx);
    ids.push({ id: t.id, docNo: t.docNo, kind: 'thua' });
  }
  const item: HistoryItem = { kind: 'goi_y_bu', reason: `Lập phiếu chuyển bù theo thực nhận: ${ids.map((x) => x.docNo).join(', ')}`, by: auth.actorName || auth.actor, at: new Date().toISOString(), ids,
    changes: [...thieu.map((x) => `${x.l.sku}: thiếu ${x.n}`), ...thua.map((x) => `${x.l.sku}: thừa ${x.n}`)] };
  await touch(trx, auth, id, { adjustments: [...(cur.adjustments ?? []), item] });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.goi_y_bu', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, ...item } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

// [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b: biên bản chênh lệch (17 §2.4)
export const SETTLE_CAUSES = ['sender_short', 'returned', 'transit_loss', 'liable', 'norm_loss'] as const;
const TEN_NGUYEN_NHAN: Record<(typeof SETTLE_CAUSES)[number], string> = {
  sender_short: 'bên xuất giao thiếu', returned: 'hàng quay về kho xuất', transit_loss: 'mất / hỏng trên đường', liable: 'quy trách nhiệm', norm_loss: 'hao hụt trong định mức',
};
/** Nguyên nhân mà hàng không rời kho xuất: ghi bằng phiên bản mới của đầu xuất. Các nguyên nhân còn lại: nhận vào kho nhận rồi điều chỉnh giảm. */
const VE_KHO_XUAT = new Set<string>(['sender_short', 'returned']);

export const settleSchema = z.object({
  date: day,
  note: z.string().trim().min(5, 'Ghi rõ nội dung biên bản (ít nhất 5 ký tự)').max(500),
  lines: z.array(z.object({
    lineKey: z.string().min(1).max(64),
    qty: z.number().finite().positive('Số lập biên bản phải lớn hơn 0'),
    cause: z.enum(SETTLE_CAUSES),
    purposeCode: z.string().trim().max(32).optional().transform((x) => x || undefined),
  })).min(1, 'Biên bản chưa có dòng').max(2000),
});

/** Đầu xuất theo số xuất trừ phần biên bản "bên xuất giao thiếu / hàng quay về" của các lần `ds` (phiên bản mới của đầu xuất). */
async function postOutTheoBienBan(trx: Db, auth: AuthContext, r: Row, ds: readonly Receipt[]) {
  const tru = new Map<string, number>();
  for (const x of ds) if (x.kind === 'settle') for (const l of x.lines) if (l.cause && VE_KHO_XUAT.has(l.cause)) tru.set(l.lineKey, round4((tru.get(l.lineKey) ?? 0) + l.qty));
  const lines = r.lines.map((l) => ({ ...l, qty: round4(l.qty - (tru.get(l.lineKey) ?? 0)) })).filter((l) => l.qty > 1e-9);
  if (!lines.length) throw Errors.conflict(`Phiếu ${r.doc_no}: không còn hàng nào đã giao — bên nhận dùng "Từ chối" thay biên bản`);
  try {
    await postOut(trx, auth, { ...r, lines });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw Errors.conflict(`Không ghi lại được đầu xuất của phiếu ${r.doc_no} (ngày ${r.doc_date}): ${msg} — kỳ của đầu xuất đã khoá thì lập phiếu trả trong kỳ đang mở thay cho biên bản "${TEN_NGUYEN_NHAN.sender_short}"`);
  }
}

/**
 * [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b (D048-8 = A1, 17 §2.4): biên bản chênh lệch cho phần còn chờ. Số mỗi dòng ≤ số còn chờ (xuất − đã nhận − đã lập biên bản).
 * Ba nguyên nhân "mất / quy trách nhiệm / hao hụt" bắt buộc Mục đích xuất chiều giảm (`stock_purposes`) — TK đối ứng do kế toán khai ở đó.
 */
export async function settleTransfer(trx: Db, auth: AuthContext, id: string, input: z.infer<typeof settleSchema>) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status !== 'shipped' && cur.status !== 'receiving') {
    throw Errors.conflict(cur.status === 'received' ? 'Phiếu không còn số chờ (đã nhận / đã lập biên bản đủ)' : 'Chỉ lập biên bản cho phiếu đã xuất, đang chờ nhận');
  }
  if (cur.adjust) throw Errors.conflict('Phiếu đang điều chỉnh: chờ duyệt hoặc huỷ điều chỉnh trước');
  const ds = dsLan(cur);
  const cuoi = ds[ds.length - 1];
  if (input.date < cur.doc_date) throw Errors.validation(`Ngày biên bản (${input.date}) không được trước ngày xuất (${cur.doc_date})`);
  if (cuoi && input.date < cuoi.date) throw Errors.validation(`Ngày biên bản (${input.date}) không được trước lần nhận / biên bản trước (${cuoi.date})`);
  const xuLy = soDaXuLy(cur);
  const tong = new Map<string, number>();
  for (const l of input.lines) {
    const g = cur.lines.find((x) => x.lineKey === l.lineKey);
    if (!g) throw Errors.validation(`Dòng ${l.lineKey} không có trong phiếu ${cur.doc_no}`);
    if (!VE_KHO_XUAT.has(l.cause) && !l.purposeCode) throw Errors.validation(`Dòng ${g.sku}: nguyên nhân "${TEN_NGUYEN_NHAN[l.cause]}" cần chọn Mục đích xuất (kế toán khai tài khoản đối ứng ở đó)`);
    tong.set(l.lineKey, round4((tong.get(l.lineKey) ?? 0) + l.qty));
  }
  for (const [k, q] of tong) {
    const g = cur.lines.find((x) => x.lineKey === k)!;
    const con = round4(g.qty - (xuLy.get(k) ?? 0));
    if (q > con + 1e-9) throw Errors.validation(`Dòng ${g.sku}: số lập biên bản (${q}) lớn hơn số còn chờ (${Math.max(0, con)})`);
  }
  const codes = [...new Set(input.lines.map((l) => l.purposeCode).filter((x): x is string => Boolean(x)))];
  if (codes.length) {
    const have = new Set((await sql<{ code: string }>`SELECT code FROM stock_purposes WHERE tenant_id = ${auth.tenantId} AND code = ANY(${codes}::text[])
        AND is_active AND direction IN ('decrease', 'both')`.execute(trx)).rows.map((r) => r.code));
    const thieu = codes.filter((c) => !have.has(c));
    if (thieu.length) throw Errors.validation(`Mục đích xuất ${thieu.join(', ')} không có, đã ngừng dùng hoặc không phải chiều giảm`);
  }
  const n = ds.length + 1;
  const bb = `erp:ck:${cur.id}:bb:${n}`;
  const lan: Receipt = { n, kind: 'settle', docKeys: [], date: input.date, by: auth.actorName || auth.actor, at: new Date().toISOString(), note: input.note,
    lines: input.lines.map((l) => ({ lineKey: l.lineKey, qty: round4(l.qty), cause: l.cause, ...(l.purposeCode ? { purposeCode: l.purposeCode } : {}) })) };
  if (lan.lines.some((l) => VE_KHO_XUAT.has(l.cause!))) await postOutTheoBienBan(trx, auth, cur, [...ds, lan]);
  const mat = lan.lines.filter((l) => !VE_KHO_XUAT.has(l.cause!));
  if (mat.length) {
    const qty = new Map<string, number>();
    for (const l of mat) qty.set(l.lineKey, round4((qty.get(l.lineKey) ?? 0) + l.qty));
    const nhan = await postNhan(trx, auth, cur, bb, input.date, `Biên bản chênh lệch ${n} phiếu ${cur.doc_no}: ${input.note}`, qty, soDaXuLy(cur, true));
    lan.docKeys.push(bb);
    // Lô của phần đã ghi nhận, theo dòng gốc (khoá dòng nhận dạng <dòng gốc>.<k> hoặc chính dòng gốc khi dòng ghi lô).
    const conLo = new Map<string, NhanLine[]>();
    for (const x of nhan) {
      const goc = cur.lines.some((l) => l.lineKey === x.lineKey) ? x.lineKey : x.lineKey.slice(0, x.lineKey.lastIndexOf('.'));
      conLo.set(goc, [...(conLo.get(goc) ?? []), { ...x }]);
    }
    const theoMucDich = new Map<string, typeof mat>();
    for (const l of mat) theoMucDich.set(l.purposeCode!, [...(theoMucDich.get(l.purposeCode!) ?? []), l]);
    let k = 0;
    for (const [pc, ls] of theoMucDich) {
      k += 1;
      const xKey = k === 1 ? `${bb}:x` : `${bb}:x${k}`;
      const lines: Record<string, unknown>[] = [];
      for (const l of ls) {
        let left = l.qty;
        for (const lo of conLo.get(l.lineKey) ?? []) {
          const take = round4(Math.min(left, lo.qty));
          if (take <= 0) continue;
          lo.qty = round4(lo.qty - take);
          left = round4(left - take);
          lines.push({ lineKey: `${lo.lineKey}.${pc}`, sku: lo.sku, name: lo.name, unit: lo.unit, qty: take, amount: 0, warehouseCode: cur.to_warehouse || undefined,
            ...(lo.lotNo ? { lotNo: lo.lotNo } : {}), ...(lo.expDate ? { expDate: lo.expDate } : {}), ...(lo.isGift ? { isGift: true } : {}) });
          if (left <= 0) break;
        }
      }
      await ingest(trx, auth, {
        docType: 'stock_adjustment', direction: 'decrease', purposeCode: pc, docKey: xKey, version: await nextVersion(trx, auth.tenantId, xKey),
        branchCode: cur.to_branch_code, docNo: `${cur.doc_no}-BB${n}${k === 1 ? '' : `.${k}`}`, docDate: input.date, sourceSystem: 'erp',
        sourceRef: { type: 'stock_transfer', id: cur.id, label: cur.doc_no }, extra: { settleOf: `erp:ck:${cur.id}` },
        description: `Biên bản chênh lệch ${n} phiếu chuyển kho ${cur.doc_no}: ${input.note}`,
        lines, totals: { total: 0 },
      });
      lan.docKeys.push(xKey);
    }
  }
  await ghiLan(trx, auth, cur, [...ds, lan]);
  const item: HistoryItem = { kind: 'chenh_lech', reason: input.note, by: lan.by, at: lan.at,
    changes: lan.lines.map((l) => `${cur.lines.find((x) => x.lineKey === l.lineKey)!.sku}: ${l.qty} — ${TEN_NGUYEN_NHAN[l.cause as (typeof SETTLE_CAUSES)[number]]}${l.purposeCode ? ` (mục đích ${l.purposeCode})` : ''}`) };
  await touch(trx, auth, id, { adjustments: [...(cur.adjustments ?? []), item] });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.settle', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, n, docKeys: lan.docKeys, date: lan.date, lines: lan.lines } });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** [2026-12-10 kiennt] NT-KHO-014 — bỏ nhận / huỷ phiếu gốc: phiếu trả còn nháp huỷ theo; đã duyệt xuất thì chặn (đóng góp) */
async function huyPhieuTraNhap(trx: Db, auth: AuthContext, cur: Row, why: string) {
  const ds = await phieuTraCua(trx, auth.tenantId, [cur.id]);
  const daXuat = ds.filter((d) => d.status !== 'draft');
  if (daXuat.length) throw Errors.conflict(`Phiếu trả ${daXuat.map((d) => d.doc_no).join(', ')} đã duyệt xuất — bỏ nhận / huỷ phiếu trả trước rồi mới sửa phiếu ${cur.doc_no}`);
  for (const d of ds) await touch(trx, auth, d.id, { status: 'cancelled', received_note: why });
}

/** Bỏ xác nhận nhận: huỷ đầu nhập, phiếu về "đã xuất, chờ nhận". */
// [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: phiếu có receipts (0256) bỏ LẦN CUỐI (huỷ đúng các sự việc của lần đó); phiếu nhận một lần trước 0256 giữ cách cũ.
// [2026-12-20 11:20 PM Nguyễn Văn Thủy] BL-19 — FR49: đảo / bỏ nhận chạm kỳ đã khoá thì từ chối có lý do, kể cả khi hai đầu cùng đơn vị hạch toán (không bút toán để lõi kiểm) (đóng góp)
async function chanKyKhoa(trx: Db, tenantId: string, viec: string, moc: { branchCode: string; date: string; ten: string }[]) {
  for (const m of moc) if (await kyKhoa(trx, tenantId, m.branchCode, m.date))
    throw Errors.conflict(`Không ${viec}: ${m.ten} ngày ${m.date} thuộc kỳ ${m.date.slice(5, 7)}/${m.date.slice(0, 4)} của ${m.branchCode} đã khoá — mở khoá kỳ hoặc lập phiếu trả trong kỳ đang mở`);
}

export async function unreceiveTransfer(trx: Db, auth: AuthContext, id: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  { const c = dsLan(cur).at(-1); if (c) await chanKyKhoa(trx, auth.tenantId, 'bỏ nhận', [{ branchCode: cur.to_branch_code, date: c.date, ten: `lần ${c.kind === 'settle' ? 'biên bản' : 'nhận'} ${c.n}` }]); }
  if (cur.status !== 'received' && cur.status !== 'receiving') throw Errors.conflict('Phiếu chưa nhận');
  if (cur.adjust) throw Errors.conflict('Phiếu đang điều chỉnh: huỷ điều chỉnh trước');
  if (cur.receipts?.length) {
    const cuoi = cur.receipts[cur.receipts.length - 1]!;
    // [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b: lần cuối là biên bản → huỷ sự việc của biên bản (điều chỉnh trước, nhận sau), ghi lại đầu xuất nếu biên bản đã trừ số xuất
    if (cuoi.kind === 'settle') {
      const why = `Bỏ biên bản chênh lệch ${cuoi.n} phiếu chuyển kho ${cur.doc_no}`;
      for (const k of [...cuoi.docKeys].reverse()) await cancelLeg(trx, auth, k, why);
      const truoc = cur.receipts.slice(0, -1);
      if (cuoi.lines.some((l) => l.cause && VE_KHO_XUAT.has(l.cause))) await postOutTheoBienBan(trx, auth, cur, truoc);
      await ghiLan(trx, auth, cur, truoc);
      await touch(trx, auth, id, { adjustments: [...(cur.adjustments ?? []), { kind: 'chenh_lech', reason: why, by: auth.actorName || auth.actor, at: new Date().toISOString(), changes: [] } satisfies HistoryItem] });
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.settle_cancelled', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, n: cuoi.n, docKeys: cuoi.docKeys } });
      return getTransfer(trx, auth.tenantId, id, auth.actor);
    }
    await huyPhieuTraNhap(trx, auth, cur, `Bỏ lần nhận ${cuoi.n} phiếu gốc ${cur.doc_no}`);
    for (const k of [...cuoi.docKeys].reverse()) await cancelLeg(trx, auth, k, `Bỏ lần nhận ${cuoi.n} phiếu chuyển kho ${cur.doc_no}`);
    await ghiLan(trx, auth, cur, cur.receipts.slice(0, -1));
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'stock_transfer.receipt_cancelled', objectType: 'stock_transfer', objectId: id, after: { docNo: cur.doc_no, n: cuoi.n, docKeys: cuoi.docKeys } });
    return getTransfer(trx, auth.tenantId, id, auth.actor);
  }
  await huyPhieuTraNhap(trx, auth, cur, `Bỏ xác nhận nhận phiếu gốc ${cur.doc_no}`);
  await cancelLeg(trx, auth, cur.in_doc_key, `Bỏ xác nhận nhận phiếu chuyển kho ${cur.doc_no}`);
  await touch(trx, auth, id, { status: 'shipped', received_date: null, received_by: null, received_note: '', lines: cur.lines.map(({ receivedQty: _r, ...l }) => l) });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** Bên nhận từ chối: huỷ đầu xuất — bên chuyển được trả lại tồn. */
export async function rejectTransfer(trx: Db, auth: AuthContext, id: string, reason: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status !== 'shipped') throw Errors.conflict(cur.status === 'received' ? 'Phiếu đã nhận: bỏ xác nhận nhận trước rồi mới từ chối' : cur.status === 'draft' ? 'Phiếu nháp: bên xuất chưa duyệt xuất' : 'Phiếu đã huỷ / đã từ chối');
  if (cur.adjust) throw Errors.conflict('Phiếu đang điều chỉnh: chờ bên xuất duyệt hoặc huỷ điều chỉnh');
  await cancelLeg(trx, auth, cur.out_doc_key, `Bên nhận từ chối phiếu chuyển kho ${cur.doc_no}: ${reason}`);
  await touch(trx, auth, id, { status: 'rejected', received_note: reason });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/** Huỷ phiếu: huỷ cả hai đầu (đảo bút toán bằng số âm, trả lại tồn), giữ phiếu để tra cứu. */
export async function cancelTransfer(trx: Db, auth: AuthContext, id: string, reason: string) {
  const cur = await load(trx, auth.tenantId, id, true);
  if (cur.status === 'cancelled') return getTransfer(trx, auth.tenantId, id, auth.actor);
  if (cur.adjust) throw Errors.conflict('Phiếu đang điều chỉnh: huỷ điều chỉnh trước');
  if (cur.status === 'draft') { await touch(trx, auth, id, { status: 'cancelled', received_note: reason }); return getTransfer(trx, auth.tenantId, id, auth.actor); }
  await chanKyKhoa(trx, auth.tenantId, 'huỷ phiếu', [{ branchCode: cur.from_branch_code, date: cur.doc_date, ten: `đầu xuất ${cur.doc_no}` }, ...dsLan(cur).map((x) => ({ branchCode: cur.to_branch_code, date: x.date, ten: `lần ${x.kind === 'settle' ? 'biên bản' : 'nhận'} ${x.n}` }))]);
  const why = `Huỷ phiếu chuyển kho ${cur.doc_no}${reason ? `: ${reason}` : ''}`;
  await huyPhieuTraNhap(trx, auth, cur, `Huỷ phiếu gốc ${cur.doc_no}`);
  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: huỷ mọi lần nhận / biên bản (từ lần cuối) rồi tới đầu xuất
  for (const x of [...(cur.receipts ?? [])].reverse()) for (const k of [...x.docKeys].reverse()) await cancelLeg(trx, auth, k, why);
  await cancelLeg(trx, auth, cur.in_doc_key, why);
  await cancelLeg(trx, auth, cur.out_doc_key, why);
  await touch(trx, auth, id, { status: 'cancelled', received_note: reason || cur.received_note });
  return getTransfer(trx, auth.tenantId, id, auth.actor);
}

/* ------------------------------------------------------------------ hành trình + việc làm được (BL-19) */

// [2026-12-20 10:50 PM Nguyễn Văn Thủy] BL-19 — FR47: hành trình một phiếu chuyển kho phân biệt "sinh ra nhau" (nét liền) và "cùng giao dịch" (nét đứt) (đóng góp)
/** Một bước trên hành trình phiếu chuyển kho. `docKey` = sự việc kế toán của bước (nếu có). */
export interface BuocHanhTrinh { key: string; loai: 'phieu' | 'xuat' | 'nhan' | 'bien_ban' | 'dieu_chinh' | 'tra' | 'gia_von' | 'cung_nhom'; soCt: string; ngay: string; docKey?: string; ghiChu: string; daHuy?: boolean }
/** Nối hai bước: sinh_ra = bước sau lập ra từ bước trước; cung_giao_dich = chỉ chung mã giao dịch / chung lần tính, không phải nguyên nhân. */
export interface NoiHanhTrinh { tu: string; den: string; quanHe: 'sinh_ra' | 'cung_giao_dich'; viSao: string }

const thangCua = (d: string) => d.slice(0, 7);

/**
 * Hành trình: phiếu → đầu xuất → từng lần nhận / biên bản → phiếu điều chỉnh giảm của biên bản; phiếu trả lập từ phiếu này.
 * Nét đứt: lần tính giá vốn của tháng (giá xuất lấy từ đó, không sinh ra phiếu) và chứng từ khác chung mã nhóm chuyển.
 */
export async function hanhTrinhTransfer(trx: Db, tenantId: string, id: string): Promise<{ buoc: BuocHanhTrinh[]; noi: NoiHanhTrinh[] }> {
  const r = await load(trx, tenantId, id, false);
  const buoc: BuocHanhTrinh[] = [];
  const noi: NoiHanhTrinh[] = [];
  const sinhRa = (tu: string, den: string, viSao: string) => noi.push({ tu, den, quanHe: 'sinh_ra', viSao });
  buoc.push({ key: 'phieu', loai: 'phieu', soCt: r.doc_no, ngay: r.doc_date, ghiChu: `Phiếu chuyển ${r.from_branch_code} → ${r.to_branch_code}`, daHuy: r.status === 'cancelled' });
  const tong = (ls: { qty: number }[]) => round4(ls.reduce((t, l) => t + l.qty, 0));
  if (r.status !== 'draft') {
    buoc.push({ key: r.out_doc_key, loai: 'xuat', soCt: r.doc_no, ngay: r.doc_date, docKey: r.out_doc_key, ghiChu: `Xuất ${tong(r.lines)} tại ${r.from_branch_code}` });
    sinhRa('phieu', r.out_doc_key, 'Duyệt xuất phiếu ghi đầu xuất');
  }
  for (const x of dsLan(r)) {
    if (x.kind === 'receipt') {
      const k = x.docKeys[0] ?? `lan:${x.n}`;
      buoc.push({ key: k, loai: 'nhan', soCt: `${r.doc_no} · nhận ${x.n}`, ngay: x.date, docKey: x.docKeys[0], ghiChu: `Nhận lần ${x.n}: ${tong(x.lines)}${x.by ? ` · ${x.by}` : ''}` });
      sinhRa(r.out_doc_key, k, 'Nhận phần còn chờ của đầu xuất');
      continue;
    }
    const bb = `erp:ck:${r.id}:bb:${x.n}`;
    buoc.push({ key: `bb:${x.n}`, loai: 'bien_ban', soCt: `${r.doc_no}-BB${x.n}`, ngay: x.date, docKey: x.docKeys.includes(bb) ? bb : undefined,
      ghiChu: `Biên bản chênh lệch ${x.n}: ${x.lines.map((l) => `${l.qty} ${TEN_NGUYEN_NHAN[l.cause as (typeof SETTLE_CAUSES)[number]] ?? l.cause ?? ''}`).join('; ')}` });
    sinhRa(r.out_doc_key, `bb:${x.n}`, 'Lập biên bản cho phần còn chờ');
    for (const k of x.docKeys.filter((d) => d !== bb)) {
      buoc.push({ key: k, loai: 'dieu_chinh', soCt: `${r.doc_no}-BB${x.n}${k.endsWith(':x') ? '' : `.${k.slice(k.lastIndexOf(':x') + 2)}`}`, ngay: x.date, docKey: k, ghiChu: 'Điều chỉnh giảm theo biên bản' });
      sinhRa(`bb:${x.n}`, k, 'Biên bản ghi điều chỉnh giảm theo mục đích xuất');
    }
  }
  const tra = (await sql<{ id: string; doc_no: string; doc_date: string; status: string }>`SELECT id::text, doc_no, doc_date::text, status FROM stock_transfer_docs
     WHERE tenant_id = ${tenantId} AND return_of_id = ${r.id}::bigint ORDER BY id`.execute(trx)).rows;
  for (const t of tra) {
    buoc.push({ key: `tra:${t.id}`, loai: 'tra', soCt: t.doc_no, ngay: t.doc_date, ghiChu: 'Phiếu trả lập từ phiếu này', daHuy: t.status === 'cancelled' });
    sinhRa('phieu', `tra:${t.id}`, 'Lập phiếu trả cho hàng đã nhận');
  }
  // Sự việc đã huỷ (bỏ nhận, huỷ phiếu): đánh dấu trên bước.
  const keys = buoc.map((b) => b.docKey).filter((k): k is string => Boolean(k));
  if (keys.length) {
    const huy = new Set((await sql<{ doc_key: string }>`SELECT doc_key FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ANY(${keys}::text[]) AND status = 'cancelled'`.execute(trx)).rows.map((x) => x.doc_key));
    for (const b of buoc) if (b.docKey && huy.has(b.docKey)) b.daHuy = true;
  }
  // Nét đứt 1: lần tính giá vốn của tháng có đầu xuất / đầu nhận, ở chi nhánh hai đầu.
  const moc = buoc.filter((b) => b.loai === 'xuat' || b.loai === 'nhan' || b.loai === 'dieu_chinh');
  const thang = [...new Set(moc.map((b) => thangCua(b.ngay)))];
  if (thang.length) {
    const gv = (await sql<{ doc_key: string; doc_no: string; doc_date: string; version: number; code: string }>`
      SELECT e.doc_key, e.doc_no, e.doc_date::text, e.version, b.code FROM accounting_events e JOIN branches b ON b.id = e.branch_id
       WHERE e.tenant_id = ${tenantId} AND e.doc_type = 'cogs' AND e.status <> 'cancelled'
         AND b.code IN (${r.from_branch_code}, ${r.to_branch_code}) AND to_char(e.doc_date, 'YYYY-MM') = ANY(${thang}::text[])
       ORDER BY e.doc_date, b.code`.execute(trx)).rows;
    for (const g of gv) {
      buoc.push({ key: g.doc_key, loai: 'gia_von', soCt: g.doc_no || g.doc_key, ngay: g.doc_date, docKey: g.doc_key, ghiChu: `Tính giá vốn ${thangCua(g.doc_date)} · ${g.code}${Number(g.version) > 1 ? ` · lần ${g.version}` : ''}` });
      for (const b of moc) if (thangCua(b.ngay) === thangCua(g.doc_date) && (b.loai === 'xuat' ? g.code === r.from_branch_code : g.code === r.to_branch_code))
        noi.push({ tu: b.key, den: g.doc_key, quanHe: 'cung_giao_dich', viSao: 'Giá xuất / nhận lấy từ lần tính giá vốn tháng này; tính lại giá không sinh ra phiếu mới' });
    }
    // [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn trên từng phiếu: lần tính lấy từ vết ghi đè (cogs_fill_trace) trên chính phiếu xuất / nhận / điều chỉnh;
    // một bước mỗi (chi nhánh, tháng), số lần = số lượt tính đã ghi lên các phiếu đó (đóng góp)
    const keys = moc.map((b) => b.docKey).filter((k): k is string => Boolean(k));
    const vet = keys.length ? (await sql<{ doc_key: string; code: string; ym: string; runs: string; last_id: string; last_at: string }>`
      SELECT a.doc_key, b.code, to_char(make_date(r.year, r.month, 1), 'YYYY-MM') AS ym, count(DISTINCT r.id)::text AS runs, max(r.id)::text AS last_id, max(r.run_at)::date::text AS last_at
        FROM cogs_fill_trace t JOIN costing_runs r ON r.id = t.run_id JOIN accounting_events a ON a.id = t.event_id JOIN branches b ON b.id = t.branch_id
       WHERE t.tenant_id = ${tenantId} AND a.doc_key = ANY(${keys}::text[])
       GROUP BY 1, 2, 3`.execute(trx)).rows : [];
    const daCo = new Set(gv.map((g) => `${g.code}:${thangCua(g.doc_date)}`));
    for (const v of vet) {
      const key = `cogs-run:${v.code}:${v.ym}`;
      if (!daCo.has(`${v.code}:${v.ym}`) && !buoc.some((b) => b.key === key)) {
        buoc.push({ key, loai: 'gia_von', soCt: `Lần tính #${v.last_id}`, ngay: v.last_at, ghiChu: `Tính giá vốn ${v.ym} · ${v.code}${Number(v.runs) > 1 ? ` · lần ${v.runs}` : ''}` });
      }
      const tu = moc.find((b) => b.docKey === v.doc_key);
      if (tu && !daCo.has(`${v.code}:${v.ym}`) && !noi.some((n) => n.tu === tu.key && n.den === key))
        noi.push({ tu: tu.key, den: key, quanHe: 'cung_giao_dich', viSao: 'Giá vốn trên phiếu ghi đè theo lần tính giá vốn tháng này; tính lại giá không sinh ra phiếu mới' });
    }
  }
  // Nét đứt 2: chứng từ khác cùng mã nhóm chuyển (phiếu một đầu của hệ thống nguồn) mà không do phiếu này ghi.
  const nhom = (await sql<{ doc_key: string; doc_no: string; doc_date: string }>`
    SELECT doc_key, doc_no, doc_date::text FROM accounting_events WHERE tenant_id = ${tenantId} AND payload->'extra'->>'transferGroup' = ${`erp:ck:${r.id}`}
       AND doc_key NOT LIKE ${`erp:ck:${r.id}:%`} AND status <> 'cancelled'`.execute(trx)).rows;
  for (const c of nhom) {
    buoc.push({ key: c.doc_key, loai: 'cung_nhom', soCt: c.doc_no, ngay: c.doc_date, docKey: c.doc_key, ghiChu: 'Chung mã nhóm chuyển' });
    noi.push({ tu: 'phieu', den: c.doc_key, quanHe: 'cung_giao_dich', viSao: 'Chỉ chung mã giao dịch, không lập từ phiếu này' });
  }
  return { buoc, noi };
}

// [2026-12-20 10:50 PM Nguyễn Văn Thủy] BL-19 — FR49: việc làm được trên phiếu, việc không làm được nói vì sao (đóng góp)
export interface ViecTrenPhieu { ma: 'nhan' | 'bien_ban' | 'bo_nhan' | 'huy' | 'tinh_gia'; ten: string; duoc: boolean; lyDo?: string; conCho?: number; ngay?: string }

/** Kỳ tháng của `date` có khoá ở chi nhánh `branchCode` cho loại chứng từ chuyển kho (hoặc khoá chung)? */
async function kyKhoa(trx: Db, tenantId: string, branchCode: string, date: string, docTypes: string[] = ['transfer']): Promise<boolean> {
  const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7));
  return Boolean((await sql<{ x: number }>`
    SELECT 1 AS x FROM period_locks l JOIN fiscal_periods p ON p.id = l.period_id
     WHERE l.tenant_id = ${tenantId} AND p.year = ${y} AND p.month = ${m}
       AND (l.branch_id IS NULL OR l.branch_id = (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = ${branchCode}))
       AND (l.doc_type = '*' OR l.doc_type = ANY(${docTypes}::text[])) LIMIT 1`.execute(trx)).rows[0]);
}

export async function viecTransfer(trx: Db, auth: AuthContext, id: string, homNay = new Date().toISOString().slice(0, 10)): Promise<ViecTrenPhieu[]> {
  const r = await load(trx, auth.tenantId, id, false);
  const quyen = (key: string) => auth.permissions.has(perm(key));
  const kyMM = (d: string) => `${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const ds = dsLan(r);
  const xuLy = soDaXuLy(r);
  const conCho = round4(r.lines.reduce((t, l) => t + Math.max(0, l.qty - (xuLy.get(l.lineKey) ?? 0)), 0));
  const cuoi = ds[ds.length - 1];
  const ngayNhan = cuoi && cuoi.date > homNay ? cuoi.date : homNay;
  const out: ViecTrenPhieu[] = [];
  const chan = (lyDos: (string | false | undefined)[]) => lyDos.find((x): x is string => Boolean(x));
  // Nhận tiếp / biên bản: cùng điều kiện (phần còn chờ, trạng thái, kỳ của chi nhánh nhận).
  const lyDoCho = chan([
    r.status === 'draft' && 'Phiếu nháp: bên xuất chưa duyệt xuất',
    (r.status === 'cancelled' || r.status === 'rejected') && `Phiếu ${r.status === 'cancelled' ? 'đã huỷ' : 'đã bị từ chối'}`,
    Boolean(r.adjust) && 'Phiếu đang điều chỉnh: chờ duyệt hoặc huỷ điều chỉnh',
    conCho <= 1e-9 && 'Không còn số chờ: đã nhận / đã lập biên bản đủ',
    (await kyKhoa(trx, auth.tenantId, r.to_branch_code, ngayNhan)) && `Kỳ ${kyMM(ngayNhan)} của ${r.to_branch_code} đã khoá`,
  ]);
  // [2027-01-02 03:15 PM Nguyễn Văn Thủy] CK-2DAU — duyệt nhận đủ số phiếu; bỏ biên bản chênh lệch (lệch thì phiếu chuyển bù) (đóng góp)
  for (const [ma, ten] of [['nhan', 'Duyệt nhận']] as const) {
    const lyDo = lyDoCho ?? (!quyen('kho:transfer-receive') ? 'Không có quyền "Nhận hàng" ở màn Phiếu chuyển kho' : undefined);
    out.push({ ma, ten, duoc: !lyDo, ...(lyDo ? { lyDo } : {}), conCho, ngay: ngayNhan });
  }
  {
    const lyDo = chan([
      r.status !== 'received' && r.status !== 'receiving' && 'Phiếu chưa có lần nhận nào',
      Boolean(r.adjust) && 'Phiếu đang điều chỉnh: huỷ điều chỉnh trước',
      cuoi && (await kyKhoa(trx, auth.tenantId, r.to_branch_code, cuoi.date)) && `Lần ${cuoi.kind === 'settle' ? 'biên bản' : 'nhận'} cuối thuộc kỳ ${kyMM(cuoi.date)} của ${r.to_branch_code} đã khoá`,
      !quyen('kho:transfer-receive') && 'Không có quyền "Nhận hàng" ở màn Phiếu chuyển kho',
    ]);
    out.push({ ma: 'bo_nhan', ten: cuoi?.kind === 'settle' ? 'Bỏ biên bản cuối' : 'Bỏ lần nhận cuối', duoc: !lyDo, ...(lyDo ? { lyDo } : {}) });
  }
  {
    const lyDo = chan([
      r.status === 'cancelled' && 'Phiếu đã huỷ',
      Boolean(r.adjust) && 'Phiếu đang điều chỉnh: huỷ điều chỉnh trước',
      r.status !== 'draft' && (await kyKhoa(trx, auth.tenantId, r.from_branch_code, r.doc_date)) && `Kỳ ${kyMM(r.doc_date)} của ${r.from_branch_code} đã khoá: không đảo được phiếu, lập phiếu trả trong kỳ đang mở`,
      !quyen('kho:transfer-cancel') && 'Không có quyền "Huỷ" ở màn Phiếu chuyển kho',
    ]) ?? (r.status !== 'draft' ? chan(await Promise.all(ds.map(async (x) => (await kyKhoa(trx, auth.tenantId, r.to_branch_code, x.date)) && `Lần ${x.n} thuộc kỳ ${kyMM(x.date)} của ${r.to_branch_code} đã khoá: không đảo được`))) : undefined);
    out.push({ ma: 'huy', ten: 'Huỷ phiếu (đảo hai đầu)', duoc: !lyDo, ...(lyDo ? { lyDo } : {}) });
  }
  {
    const lyDo = chan([
      r.status === 'draft' && 'Phiếu nháp chưa có đầu xuất để tính giá',
      (await kyKhoa(trx, auth.tenantId, r.from_branch_code, r.doc_date, ['*', 'cogs'])) && `Kỳ ${kyMM(r.doc_date)} đã khoá: không tính lại giá vốn`,
      !auth.permissions.has('periods:lock') && 'Không có quyền tính giá vốn',
    ]);
    out.push({ ma: 'tinh_gia', ten: `Tính lại giá vốn ${kyMM(r.doc_date)}`, duoc: !lyDo, ...(lyDo ? { lyDo } : {}) });
  }
  return out;
}

/* ------------------------------------------------------------------ route */

export async function transferDocRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: xem theo thao tác đã đăng ký của màn KHO01 (documents:read kéo theo) (đóng góp)
  const read = requirePermission(perm('kho:transfer-read'));
  r.get('/api/v1/kho/transfers', {
    preHandler: read,
    schema: { tags, summary: 'Danh sách phiếu chuyển kho', querystring: z.object({ from: day.optional(), to: day.optional(), branchCodes: z.string().max(20000).optional(), warehouses: z.string().max(20000).optional(), status: z.enum(['draft', 'shipped', 'pending', 'receiving', 'received', 'rejected', 'cancelled']).optional().or(z.literal('')), search: z.string().max(100).optional() }) },
    handler: async (req) => { const rows = await listTransfers(db, authOf(req).tenantId, { ...req.query, status: req.query.status || undefined }); return ok(rows, { total: rows.length, page: 1, pageSize: rows.length }); },
  });
  r.get('/api/v1/kho/transfers/stock', {
    preHandler: read,
    schema: { tags, summary: 'Tồn của các mã ở chi nhánh + phân kho tại ngày (trừ chính phiếu đang sửa)', querystring: z.object({ branchCode: z.string().min(1).max(32), warehouse: z.string().max(64).optional(), date: day.optional(), skus: z.string().max(20000), exceptId: z.string().regex(/^\d+$/).optional() }) },
    handler: async (req) => ok(await stockAt(db, authOf(req).tenantId, { ...req.query, skus: list(req.query.skus).slice(0, 2000) })),
  });
  r.get('/api/v1/kho/transfers/so-du-kien', {
    preHandler: read,
    schema: { tags, summary: 'Số phiếu chuyển kho dự kiến (số kế tiếp của dãy, chưa cấp); z=1 = chuyển kho Z', querystring: z.object({ docDate: day, z: z.enum(['0', '1']).optional() }) },
    handler: async (req) => ok({ docNo: await soChuyenKhoDuKien(db, authOf(req).tenantId, req.query.docDate, req.query.z === '1') }),
  });
  // [2026-12-20 10:50 PM Nguyễn Văn Thủy] BL-19 — hành trình + việc làm được trên phiếu (đóng góp)
  r.get('/api/v1/kho/transfers/:id/hanh-trinh', {
    preHandler: read,
    schema: { tags, summary: 'Hành trình phiếu chuyển kho: bước và nét nối (sinh ra nhau / cùng giao dịch)', params: idParamSchema },
    handler: async (req) => ok(await hanhTrinhTransfer(db, authOf(req).tenantId, String(req.params.id))),
  });
  r.get('/api/v1/kho/transfers/:id/viec', {
    preHandler: read,
    schema: { tags, summary: 'Việc làm được trên phiếu chuyển kho; việc không làm được kèm lý do', params: idParamSchema },
    handler: async (req) => ok(await viecTransfer(db, authOf(req), String(req.params.id))),
  });
  // [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — giải thích quyền duyệt xuất trên phiếu, giá trị ước tính, người duyệt được, thẩm quyền chữ ký xuất
  r.get('/api/v1/kho/transfers/:id/tham-quyen', {
    preHandler: read,
    schema: { tags, summary: 'Thẩm quyền duyệt xuất phiếu chuyển kho: giải thích từng bước cho người hỏi (userId: hỏi thay người khác, cần users:write), giá trị ước tính theo giá vốn gần nhất, người duyệt được, chữ ký xuất đúng thẩm quyền lúc ký và hôm nay', params: idParamSchema, querystring: z.object({ userId: z.string().regex(/^[1-9][0-9]{0,17}$/).optional() }) },
    handler: async (req) => {
      const a = authOf(req), cur = await load(db, a.tenantId, String(req.params.id));
      const shipped = (await sql<{ s: string | null }>`SELECT shipped_actor AS s FROM stock_transfer_docs WHERE tenant_id = ${a.tenantId} AND id = ${cur.id}::bigint`.execute(db)).rows[0]?.s ?? null;
      return ok(await thamQuyenPhieu(db, a, { ...cur, shipped_actor: shipped }, req.query.userId));
    },
  });
  // [2027-01-02 02:30 PM Nguyễn Văn Thủy] CK-2DAU — phương án lên sổ thuế (cùng MST: chuyển kho hai đầu; khác MST: bán buôn + nhập mua); chỉ tính, không ghi (đóng góp)
  r.get('/api/v1/kho/transfers/:id/thue', {
    preHandler: read,
    schema: { tags, summary: 'Phương án lên sổ thuế của phiếu chuyển kho: cùng MST → xuất kho kiêm vận chuyển nội bộ + nhập kho nội bộ; khác MST → hoá đơn bán buôn bên xuất + phiếu nhập mua bên nhận (nhà cung cấp = chi nhánh xuất); hàng Z không lên thuế', params: idParamSchema },
    handler: async (req) => ok(await phuongAnThueChuyenKho(db, authOf(req).tenantId, String(req.params.id))),
  });
  r.get('/api/v1/kho/transfers/:id', {
    preHandler: read,
    schema: { tags, summary: 'Một phiếu chuyển kho (kèm lô đã xuất từng dòng, trạng thái hai đầu trong sổ)', params: idParamSchema },
    handler: async (req) => ok(await getTransfer(db, authOf(req).tenantId, String(req.params.id), authOf(req).actor)),
  });
  mountActions(app, transferActions);
}

const anyOut = z.any();
const reasonBody = z.object({ reason: z.string().trim().max(500).default('') });

// [2026-11-11 09:37 AM kiennt] PHASE-028 — S028-22: action chuyển kho gác quyền theo loại chứng từ.
// [2026-11-11 10:09 AM kiennt] PHASE-028 — S028-22 sửa: quyền theo loại chứng từ tính khi kiểm (getter, documentPermissionOf) — phân hệ Kho bật thì
// kho:transfer-create / -huy (documents:write kéo theo, thủ kho chỉ được Cho quyền chi tiết vẫn lập được); Kho tắt (route nhóm hàng hoá vẫn bật) thì
// documents:write. Bộ action là hằng (registry so đúng đối tượng — dựng app nhiều lần trong một tiến trình không báo trùng mã).
// [2026-11-11 10:55 AM kiennt] PHASE-028 — S028-22 sửa: hàm dựng action mỗi lần gắn route làm registry báo "Trùng mã action" khi dựng app lần hai → getter
// [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: lệnh chuyển kho gác theo thao tác của màn KHO01 (them / sua / nhan / huy) thay quyền chung theo loại chứng từ (đóng góp)
// [2026-12-19 09:19 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-27: lập / sửa kèm duyệt xuất (mode ≠ draft) đòi thêm quyền duyệt xuất — không đi vòng qua lệnh ship được (82 §5.1, Q-P3-3)
function canDuyetXuat(auth: AuthContext): void {
  const quyen = perm('kho:transfer-approve-issue');
  if (!auth.permissions.has(quyen)) throw Errors.forbidden(`Không có quyền "Duyệt xuất" ở màn Phiếu chuyển kho (${quyen}). Lưu nháp rồi nhờ người có quyền duyệt xuất`);
}
// [2026-12-19 09:19 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-27: quyền từng lệnh theo thao tác đã tách: ship, adjust, adjust-cancel, adjust-approve, reject; return theo Nhận hàng (Q-P3-1)
export const transferActions: AnyActionDef[] = [
  defineAction({
    id: 'kho.transfer.create', title: 'Lập phiếu chuyển kho (lưu là xuất: trừ tồn bên chuyển)', tags,
    get permission() { return perm('kho:transfer-create'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: transferInputSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => i.docNo || 'new' },
    handler: (ctx, i) => { if (i.mode !== 'draft') canDuyetXuat(ctx.legacyAuth); return createTransfer(ctx.data.tx, ctx.legacyAuth, i, (r) => kiemThamQuyenXuat(ctx, r)); },
  }),
  defineAction({
    id: 'kho.transfer.update', title: 'Sửa phiếu chuyển kho (ghi lại hai đầu)', tags,
    get permission() { return perm('kho:transfer-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: transferInputSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/kho/transfers/:id' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => { const { id, ...body } = i; if (body.mode === 'ship') canDuyetXuat(ctx.legacyAuth); return updateTransfer(ctx.data.tx, ctx.legacyAuth, String(id), body); },
  }),
  defineAction({
    id: 'kho.transfer.receive', title: 'Thủ kho nhập xác nhận nhận hàng (cộng tồn bên nhận theo số thực nhận)', tags,
    get permission() { return perm('kho:transfer-receive'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: receiveSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/receive' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => { const { id, ...body } = i; return receiveTransfer(ctx.data.tx, ctx.legacyAuth, String(id), body); },
  }),
  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a: phiếu trả lập tay cho hàng đã nhận (tạo phiếu nháp, chưa ghi sổ)
  defineAction({
    id: 'kho.transfer.return', title: 'Lập phiếu trả nháp cho hàng đã nhận gửi lại kho xuất (nối về phiếu gốc)', tags,
    get permission() { return perm('kho:transfer-receive'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'PERIOD_LOCKED'],
    input: returnSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/return' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => { const { id, ...body } = i; return returnTransfer(ctx.data.tx, ctx.legacyAuth, String(id), body); },
  }),
  // [2027-01-02 02:00 PM Nguyễn Văn Thủy] CK-2DAU — lập phiếu chuyển bù theo gợi ý (nhân viên shop / thủ kho hai đầu đều lập được, một lần) (đóng góp)
  defineAction({
    id: 'kho.transfer.goi-y-bu', title: 'Lập phiếu chuyển bù thiếu / thừa theo thực nhận (phiếu nháp, nối hai chiều với phiếu gốc)', tags,
    get permission() { return perm('kho:transfer-receive'); }, effect: 'write', seat: 'optional', sideEffects: ['documents', 'ledger'], idempotency: 'natural', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'PERIOD_LOCKED'],
    input: z.object({ docDate: day.optional() }).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/goi-y-bu' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: async (ctx, i) => {
      await workspaceWhere(ctx, perm('kho:transfer-receive'), { branch: 'branch_id' });
      return goiYBuTransfer(ctx.data.tx, ctx.legacyAuth, String(i.id), i.docDate);
    },
  }),
  // [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b: biên bản chênh lệch (ghi đầu xuất mới / sự việc nhận + điều chỉnh giảm)
  defineAction({
    id: 'kho.transfer.settle', title: 'Lập biên bản chênh lệch cho phần chờ nhận (năm nguyên nhân)', tags,
    get permission() { return perm('kho:transfer-receive'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'PERIOD_LOCKED'],
    input: settleSchema.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/settle' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => { const { id, ...body } = i; return settleTransfer(ctx.data.tx, ctx.legacyAuth, String(id), body); },
  }),
  defineAction({
    id: 'kho.transfer.unreceive', title: 'Bỏ xác nhận nhận (huỷ đầu nhập)', tags,
    get permission() { return perm('kho:transfer-receive'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/unreceive' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => unreceiveTransfer(ctx.data.tx, ctx.legacyAuth, String(i.id)),
  }),
  defineAction({
    id: 'kho.transfer.reject', title: 'Bên nhận từ chối (huỷ đầu xuất, trả tồn bên chuyển)', tags,
    get permission() { return perm('kho:transfer-reject'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: reasonBody.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/reject' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => rejectTransfer(ctx.data.tx, ctx.legacyAuth, String(i.id), i.reason),
  }),
  defineAction({
    id: 'kho.transfer.cancel', title: 'Huỷ phiếu chuyển kho (đảo cả hai đầu, giữ phiếu)', tags,
    get permission() { return perm('kho:transfer-cancel'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: reasonBody.merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/cancel' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => cancelTransfer(ctx.data.tx, ctx.legacyAuth, String(i.id), i.reason),
  }),
  // [2026-11-15 Nguyễn Văn Thủy] nháp → duyệt xuất; điều chỉnh sau duyệt (một đầu / hai đầu có bên nhận xác nhận); phiếu điện tử (đóng góp)
  // [2026-12-02 06:50 PM Johnny Chu - Chu Hoàng Anh] AN-TOAN-807 — SC-ACT-2 (#807): duyệt xuất ghi sổ kho (trừ tồn) ⇒ khai sideEffects 'ledger'
  defineAction({
    id: 'kho.transfer.ship', title: 'Duyệt xuất phiếu chuyển kho nháp (trừ tồn bên chuyển)', tags,
    get permission() { return perm('kho:transfer-approve-issue'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    // [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — người có ghế theo chi nhánh / kho gọi được; quyền thật quyết trên chính phiếu (kiemThamQuyenXuat → ctx.authz.require)
    seat: 'optional',
    input: z.object({ receiveNow: z.boolean().optional() }).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/ship' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: async (ctx, i) => {
      await workspaceWhere(ctx, perm('kho:transfer-approve-issue'), { branch: 'branch_id' });
      return shipTransfer(ctx.data.tx, ctx.legacyAuth, String(i.id), i.receiveNow, (r) => kiemThamQuyenXuat(ctx, r));
    },
  }),
  // [2026-12-12 03:00 PM Nguyễn Văn Thủy] TACHZ — tách dòng không hoá đơn sang phiếu chuyển kho Z (đóng góp)
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: dòng cần tách = dòng bỏ tích Xuất VAT (đóng góp)
  defineAction({
    id: 'kho.transfer.split-z', title: 'Tách hàng không xuất VAT (dòng bỏ tích Xuất VAT) của phiếu nháp sang phiếu chuyển kho số + "Z" (không hoá đơn), phiếu chính là chứng từ cha', tags,
    get permission() { return perm('kho:transfer-create'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'PERIOD_LOCKED'],
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/split-z' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => tachZTransfer(ctx.data.tx, ctx.legacyAuth, String(i.id)),
  }),
  // [2026-12-30 02:50 PM Nguyễn Văn Thủy] APPROVAL-FLOW — bỏ lệnh Lập điều chỉnh phiếu chuyển kho: ghi sổ rồi là chốt (đóng góp)
  defineAction({
    id: 'kho.transfer.adjust-confirm', title: 'Bên nhận xác nhận đề nghị điều chỉnh hai đầu', tags,
    get permission() { return perm('kho:transfer-receive'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/adjust-confirm' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => confirmAdjust(ctx.data.tx, ctx.legacyAuth, String(i.id)),
  }),
  defineAction({
    id: 'kho.transfer.adjust-approve', title: 'Duyệt điều chỉnh: đảo bút toán cũ, ghi phiên bản mới từng đầu', tags,
    get permission() { return perm('kho:transfer-adjust-approve'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    input: z.object({ einvoiceReplacement: z.object({ no: z.string().trim().min(1).max(64), serial: z.string().trim().max(32).optional(), date: day.optional() }).optional() }).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/adjust-approve' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => approveAdjust(ctx.data.tx, ctx.legacyAuth, String(i.id), i.einvoiceReplacement),
  }),
  defineAction({
    id: 'kho.transfer.adjust-cancel', title: 'Huỷ điều chỉnh: phiếu về bản đã duyệt, sổ không đổi', tags,
    get permission() { return perm('kho:transfer-adjust'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: idParamSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/kho/transfers/:id/adjust-cancel' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => cancelAdjust(ctx.data.tx, ctx.legacyAuth, String(i.id)),
  }),
  defineAction({
    id: 'kho.transfer.einvoice', title: 'Ghi số phiếu xuất kho kiêm vận chuyển nội bộ điện tử đã phát hành', tags,
    get permission() { return perm('kho:transfer-update'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: z.object({ no: z.string().trim().min(1).max(64), serial: z.string().trim().max(32).optional(), date: day.optional() }).merge(idParamSchema), output: anyOut,
    expose: { http: { method: 'PUT', path: '/api/v1/kho/transfers/:id/einvoice' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'stock_transfer', objectId: (i) => String(i.id) },
    handler: (ctx, i) => { const { id, ...e } = i; return setEInvoice(ctx.data.tx, ctx.legacyAuth, String(id), e); },
  }),
];
