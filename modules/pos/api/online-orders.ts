/**
 * Đơn online ở máy bán (phiếu NT-BH-109 — Ớt Chuông; chốt 08/12 mục 2, 09/12 đợt 2 mục 3, 10/12 docs123/ot-chuong/04-CHOT-10-12-BOT-ONLINE.md).
 *
 * Vòng đời: Mới → Đã xác nhận (shop gọi khách) → Đang giao → Hoàn tất | Huỷ.
 * - Hoàn tất = thu ngân lập đơn máy bán mang `onlineOrderId` (thanh toán xong) → đơn online đóng CÙNG giao dịch ghi đơn. Chỉ lúc này mới ghi sổ.
 * - Huỷ có ba loại: khách huỷ trước khi giao (không tính bom), khách bom (không nhận hàng — tính bom theo SĐT), shop huỷ (hết hàng…).
 * - Bot gửi sửa / huỷ khi đơn còn Mới / Đã xác nhận → áp ngay; đơn đang giao → thành yêu cầu để nhân viên nhận / từ chối; đã hoàn tất → khiếu nại.
 * - Mọi việc ghi nhật ký (online_order_events): bot gửi kèm mã sự kiện, gửi lại không ghi trùng; id nhật ký là mốc "có gì mới" bot hỏi lại.
 * - Đoạn hội thoại khách ↔ page (chữ + ảnh) bot gửi kèm làm căn cứ; ảnh giữ bản sao (link Facebook hết hạn).
 * Đơn online không phải chứng từ: không ghi sổ, không giữ tồn (bot đặt quá tồn vẫn nhận — thu ngân xử lý lúc Hoàn tất).
 */
// [2026-12-25 09:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-145 / 146 / 147: mốc đã xem + phản hồi của khách, shop chỉ sửa đơn Mới / Đã xác nhận; fanpage + nhân viên trực page;
//   hàng đợi Chờ chia (branch_code rỗng) + chia / chuyển cửa hàng (đóng góp)
// [2026-12-21 04:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: xuất SELECT / toOnline / Row cho màn BH30 xem đơn online mọi cửa hàng (đóng góp)
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109 (chốt 10/12): dịch vụ đơn online — vòng đời, nhật ký, hội thoại, khiếu nại, yêu cầu (đóng góp)
import { createHash } from 'node:crypto';
import { Errors, sql, z, type ActionContext } from '@bizcity/module-sdk';
import { todayVn } from './read.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

/** Khoá theo giao dịch (như order-service — không nhập chéo để tránh vòng nhập). */
const lockKey = async (tx: Tx, key: string) => { await sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`.execute(tx); };

export const MANUAL_SOURCE = 'tay';
export const ONLINE_STATUSES = ['new', 'confirmed', 'shipping', 'done', 'cancelled'] as const;
export type OnlineStatus = (typeof ONLINE_STATUSES)[number];
export const OPEN_STATUSES: readonly OnlineStatus[] = ['new', 'confirmed', 'shipping'];
export const CANCEL_KINDS = ['customer', 'bom', 'shop'] as const;
export type CancelKind = (typeof CANCEL_KINDS)[number];
export const COMPLAINT_KINDS = ['wrong_item', 'missing', 'damaged', 'late', 'attitude', 'other'] as const;
export const COMPLAINT_STATUSES = ['new', 'processing', 'resolved'] as const;
/** Chờ chia (NT-BH-147): đơn chưa thuộc cửa hàng nào — `branch_code` rỗng. */
export const WAITING_BRANCH = '';
/**
 * Việc phía khách (bot) tính là phản hồi cần shop xem (NT-BH-145): sửa thông tin / hàng, huỷ, xin sửa / huỷ lúc đang giao, khiếu nại, nhắn thêm,
 * gửi thêm hội thoại, báo chuyển khoản. Lúc lập đơn không tính (đơn Mới đã có số riêng).
 */
export const FEEDBACK_KINDS = ['updated', 'lines_changed', 'cancelled', 'request', 'complaint', 'note', 'messages', 'payment_notice'] as const;
const FEEDBACK_SQL = sql.join(FEEDBACK_KINDS.map((k) => sql`${k}`));
export const STATUS_LABEL: Record<OnlineStatus, string> = { new: 'Mới', confirmed: 'Đã xác nhận', shipping: 'Đang giao', done: 'Hoàn tất', cancelled: 'Đã huỷ' };
export const CANCEL_LABEL: Record<CancelKind, string> = { customer: 'Khách huỷ', bom: 'Khách bom hàng', shop: 'Shop huỷ' };

const phoneRe = /^0\d{9,10}$/;
/** Ảnh / tệp ≤ 3 MB. */
export const MAX_FILE_BYTES = 3 * 1024 * 1024;

export const onlineLineSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().max(300).default(''),
  unitName: z.string().trim().max(40).default(''),
  qty: z.number().positive().max(100000),
  price: z.number().min(0).max(1e12).default(0),
});
export type OnlineLine = z.infer<typeof onlineLineSchema>;

/** Ảnh bot gửi: nội dung base64 (khuyên dùng) hoặc link (máy chủ tải bản sao ngay; tải không được thì chỉ giữ link). */
export const fileInputSchema = z.object({
  fileName: z.string().trim().min(1).max(200).default('anh.jpg'),
  contentType: z.string().trim().max(100).default('image/jpeg'),
  dataBase64: z.string().max(Math.ceil(MAX_FILE_BYTES / 3) * 4 + 8).optional(),
  url: z.string().trim().url().max(2000).optional(),
}).refine((f) => !!f.dataBase64 || !!f.url, 'Ảnh phải có dataBase64 hoặc url');
export type FileInput = z.infer<typeof fileInputSchema>;

export const messageSchema = z.object({
  id: z.string().trim().min(1).max(100),
  at: z.string().datetime({ offset: true }),
  sender: z.enum(['customer', 'bot', 'staff']).default('customer'),
  text: z.string().max(5000).default(''),
  file: fileInputSchema.optional(),
});
export type MessageInput = z.infer<typeof messageSchema>;

export const onlineCreateSchema = z.object({
  id: z.string().trim().min(8).max(64).optional(),
  branch: z.string().trim().min(1).max(32),
  externalRef: z.string().trim().min(1).max(100).optional(),
  customerName: z.string().trim().max(200).default(''),
  phone: z.string().trim().regex(phoneRe, 'SĐT dạng 0xxxxxxxxx'),
  address: z.string().trim().max(500).default(''),
  note: z.string().trim().max(1000).default(''),
  shipFee: z.number().min(0).max(1e9).default(0),
  lines: z.array(onlineLineSchema).min(1, 'Đơn chưa có hàng').max(200),
  /** Đoạn hội thoại khách ↔ page làm căn cứ (chữ + ảnh). */
  messages: z.array(messageSchema).max(300).default([]),
  /** NT-BH-146: fanpage + nhân viên trực page đã chốt đơn (bot gửi, không bắt buộc). */
  pageName: z.string().trim().max(100).optional(),
  agentName: z.string().trim().max(100).optional(),
});
export type OnlineCreate = z.infer<typeof onlineCreateSchema>;

/** Phần sửa (bot hoặc nhân viên): chỉ trường gửi lên mới đổi. */
export const onlinePatchSchema = z.object({
  customerName: z.string().trim().max(200).optional(),
  phone: z.string().trim().regex(phoneRe, 'SĐT dạng 0xxxxxxxxx').optional(),
  address: z.string().trim().max(500).optional(),
  note: z.string().trim().max(1000).optional(),
  shipFee: z.number().min(0).max(1e9).optional(),
  lines: z.array(onlineLineSchema).min(1).max(200).optional(),
}).refine((p) => Object.values(p).some((v) => v !== undefined), 'Gửi ít nhất một trường cần sửa');
export type OnlinePatch = z.infer<typeof onlinePatchSchema>;

export const paymentNoticeSchema = z.object({
  amount: z.number().positive().max(1e12),
  method: z.string().trim().max(40).default('transfer'),
  transactionRef: z.string().trim().max(100).default(''),
  paidAt: z.string().datetime({ offset: true }).optional(),
  note: z.string().trim().max(500).default(''),
  file: fileInputSchema.optional(),
});
export type PaymentNoticeInput = z.infer<typeof paymentNoticeSchema>;

export type OnlineOrder = {
  id: string; code: string; branchCode: string; source: string; externalRef: string | null;
  customerName: string; phone: string; address: string; note: string; shipFee: number;
  lines: OnlineLine[]; status: OnlineStatus; statusLabel: string; statusAt: string;
  cancelKind: CancelKind | null; cancelReason: string | null; cancelledAt: string | null;
  orderId: string | null; orderCode: string | null;
  paymentNotice: Record<string, unknown> | null;
  createdBy: string; createdByName: string | null; createdAt: string;
  /** Số lần SĐT này đã bom hàng (đơn khác, huỷ loại bom). */
  bomCount: number;
  /** Yêu cầu của khách chưa xử lý / khiếu nại chưa xong. */
  openRequests: number; openComplaints: number;
  /** NT-BH-114: giờ hẹn lại với khách + ghi chú (trống = chưa hẹn). */
  appointmentAt: string | null; appointmentNote: string | null;
  /** NT-BH-145: số việc phía khách chưa xem + việc mới nhất (loại, lúc). */
  unseen: number; lastFeedbackKind: string | null; lastFeedbackAt: string | null;
  /** NT-BH-146: fanpage + nhân viên trực page. */
  pageName: string | null; agentName: string | null;
  /** NT-BH-147: Chờ chia (chưa thuộc cửa hàng nào), cửa hàng bot báo giá, lần chia gần nhất. */
  waiting: boolean; quoteBranch: string | null; assignedAt: string | null; assignedByName: string | null;
  /** NT-BH-148: đơn tự chia theo cửa hàng bot gửi (công tắc Tự động chia đang bật); Chờ chia mà bot chưa chọn được cửa hàng hợp lệ. */
  assignedAuto: boolean; noBranch: boolean;
};

export type Row = {
  online_id: string; code: string; branch_code: string; source: string; external_ref: string | null; customer_name: string; phone: string;
  address: string; note: string; ship_fee: string | number; lines: OnlineLine[]; status: OnlineStatus; status_at: Date | string;
  cancel_kind: CancelKind | null; cancel_reason: string | null; cancelled_at: Date | string | null; order_id: string | null; order_code: string | null;
  payment_notice: Record<string, unknown> | null; created_by: string; created_by_name: string | null; created_at: Date | string;
  bom_count?: string | number | null; open_requests?: string | number | null; open_complaints?: string | number | null;
  appointment_at?: Date | string | null; appointment_note?: string | null;
  unseen?: string | number | null; last_feedback_kind?: string | null; last_feedback_at?: Date | string | null;
  page_name?: string | null; agent_name?: string | null; quote_branch?: string | null; assigned_at?: Date | string | null; assigned_by_name?: string | null;
  assigned_auto?: boolean | null;
};

const iso = (v: Date | string | null) => (v === null ? null : new Date(v).toISOString());

export const toOnline = (r: Row): OnlineOrder => ({
  id: r.online_id, code: r.code, branchCode: r.branch_code, source: r.source, externalRef: r.external_ref,
  customerName: r.customer_name, phone: r.phone, address: r.address, note: r.note, shipFee: Number(r.ship_fee),
  lines: r.lines, status: r.status, statusLabel: STATUS_LABEL[r.status], statusAt: iso(r.status_at)!,
  cancelKind: r.cancel_kind, cancelReason: r.cancel_reason, cancelledAt: iso(r.cancelled_at),
  orderId: r.order_id, orderCode: r.order_code, paymentNotice: r.payment_notice,
  createdBy: r.created_by, createdByName: r.created_by_name, createdAt: iso(r.created_at)!,
  bomCount: Number(r.bom_count ?? 0), openRequests: Number(r.open_requests ?? 0), openComplaints: Number(r.open_complaints ?? 0),
  appointmentAt: iso(r.appointment_at ?? null), appointmentNote: r.appointment_note ?? null,
  unseen: Number(r.unseen ?? 0), lastFeedbackKind: r.last_feedback_kind ?? null, lastFeedbackAt: iso(r.last_feedback_at ?? null),
  pageName: r.page_name ?? null, agentName: r.agent_name ?? null,
  waiting: r.branch_code === WAITING_BRANCH, quoteBranch: r.quote_branch ?? null, assignedAt: iso(r.assigned_at ?? null), assignedByName: r.assigned_by_name ?? null,
  assignedAuto: r.assigned_auto === true, noBranch: r.branch_code === WAITING_BRANCH && !r.quote_branch,
});

export const SELECT = sql`
  SELECT o.*,
         (SELECT count(*) FROM mod_pos.online_orders b WHERE b.phone = o.phone AND b.cancel_kind = 'bom' AND b.online_id <> o.online_id) AS bom_count,
         (SELECT count(*) FROM mod_pos.online_requests q WHERE q.online_id = o.online_id AND q.status = 'open') AS open_requests,
         (SELECT count(*) FROM mod_pos.online_complaints c WHERE c.online_id = o.online_id AND c.status <> 'resolved') AS open_complaints,
         (SELECT count(*) FROM mod_pos.online_order_events e
           WHERE e.online_id = o.online_id AND e.side = 'bot' AND e.kind IN (${FEEDBACK_SQL}) AND e.event_id > o.seen_event_id) AS unseen,
         lf.kind AS last_feedback_kind, lf.created_at AS last_feedback_at
    FROM mod_pos.online_orders o
    LEFT JOIN LATERAL (SELECT e.kind, e.created_at FROM mod_pos.online_order_events e
                        WHERE e.online_id = o.online_id AND e.side = 'bot' AND e.kind IN (${FEEDBACK_SQL}) AND e.event_id > o.seen_event_id
                        ORDER BY e.event_id DESC LIMIT 1) lf ON true`;

// ── Ảnh / tệp ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type LoadedFile = { fileName: string; contentType: string; bytes: Buffer | null; sourceUrl: string | null };

/**
 * Đọc ảnh bot gửi — gọi NGOÀI giao dịch (tải link có thể chậm). base64 sai / quá 3 MB → báo lỗi; link tải không được → chỉ giữ link.
 */
export async function loadFile(f: FileInput): Promise<LoadedFile> {
  if (f.dataBase64) {
    const bytes = Buffer.from(f.dataBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
    if (!bytes.length) throw Errors.validation(`Ảnh ${f.fileName}: dataBase64 rỗng / sai`, { field: 'dataBase64' });
    if (bytes.length > MAX_FILE_BYTES) throw Errors.validation(`Ảnh ${f.fileName} quá 3 MB`, { field: 'dataBase64' });
    return { fileName: f.fileName, contentType: f.contentType, bytes, sourceUrl: f.url ?? null };
  }
  try {
    const res = await fetch(f.url!, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_FILE_BYTES) return { fileName: f.fileName, contentType: f.contentType, bytes: null, sourceUrl: f.url! };
    return { fileName: f.fileName, contentType: res.headers.get('content-type') || f.contentType, bytes, sourceUrl: f.url! };
  } catch {
    return { fileName: f.fileName, contentType: f.contentType, bytes: null, sourceUrl: f.url! }; // nuot-loi: tải không được vẫn nhận lệnh, giữ link gốc
  }
}

export type LoadedMessage = Omit<MessageInput, 'file'> & { file?: LoadedFile };
export async function loadMessages(list: readonly MessageInput[]): Promise<LoadedMessage[]> {
  return Promise.all(list.map(async ({ file, ...m }) => (file ? { ...m, file: await loadFile(file) } : m)));
}

async function saveFile(tx: Tx, ctx: ActionContext, onlineId: string, f: LoadedFile): Promise<string> {
  const id = crypto.randomUUID();
  const sha = f.bytes ? createHash('sha256').update(f.bytes).digest('hex') : null;
  await sql`INSERT INTO mod_pos.online_files (tenant_id, file_id, online_id, file_name, content_type, bytes, source_url, size, sha256)
            VALUES (${ctx.tenant.id}, ${id}, ${onlineId}, ${f.fileName}, ${f.contentType}, ${f.bytes}, ${f.sourceUrl}, ${f.bytes?.length ?? 0}, ${sha})`.execute(tx);
  return id;
}

/** Ghi tin nhắn (gửi lại cùng id thì bỏ qua). Trả số tin mới. */
async function saveMessages(tx: Tx, ctx: ActionContext, onlineId: string, list: readonly LoadedMessage[]): Promise<number> {
  let added = 0;
  for (const m of list) {
    const seen = (await sql`SELECT 1 FROM mod_pos.online_messages WHERE online_id = ${onlineId} AND message_id = ${m.id}`.execute(tx)).rows.length;
    if (seen) continue;
    const fileId = m.file ? await saveFile(tx, ctx, onlineId, m.file) : null;
    await sql`INSERT INTO mod_pos.online_messages (tenant_id, message_id, online_id, sent_at, sender, text, file_id)
              VALUES (${ctx.tenant.id}, ${m.id}, ${onlineId}, ${m.at}, ${m.sender}, ${m.text}, ${fileId})`.execute(tx);
    added++;
  }
  return added;
}

export async function getFile(tx: Tx, onlineId: string, fileId: string) {
  const r = (await sql<{ file_name: string; content_type: string; bytes: Buffer | null; source_url: string | null; size: number }>`
    SELECT file_name, content_type, bytes, source_url, size FROM mod_pos.online_files WHERE online_id = ${onlineId} AND file_id = ${fileId}`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`Không có ảnh ${fileId}`);
  return { fileName: r.file_name, contentType: r.content_type, size: r.size, sourceUrl: r.source_url, dataBase64: r.bytes ? Buffer.from(r.bytes).toString('base64') : null };
}

// ── Nhật ký ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Side = 'bot' | 'shop';

async function logEvent(tx: Tx, ctx: ActionContext, onlineId: string, kind: string, side: Side, data: Record<string, unknown>, eventRef?: string): Promise<number> {
  return Number((await sql<{ event_id: string }>`
    INSERT INTO mod_pos.online_order_events (tenant_id, online_id, kind, side, data, event_ref, actor, actor_name)
    VALUES (${ctx.tenant.id}, ${onlineId}, ${kind}, ${side}, ${JSON.stringify(data)}::jsonb, ${eventRef ?? null}, ${ctx.actor.id}, ${ctx.actor.name || null})
    RETURNING event_id`.execute(tx)).rows[0]!.event_id);
}

/** Mã sự kiện bot đã gửi trước đó → đơn của sự kiện đó (gửi lại không làm lại). */
export async function seenEvent(tx: Tx, eventRef: string | undefined): Promise<string | null> {
  if (!eventRef) return null;
  return (await sql<{ online_id: string }>`SELECT online_id FROM mod_pos.online_order_events WHERE event_ref = ${eventRef}`.execute(tx)).rows[0]?.online_id ?? null;
}

// ── Đọc ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
async function branchOk(tx: Tx, code: string): Promise<boolean> {
  return (await sql`SELECT 1 FROM bizcity_read.branches WHERE code = ${code} AND is_active IS NOT FALSE`.execute(tx)).rows.length > 0;
}

// ── NT-BH-148: công tắc Tự động chia theo bot (một công tắc cả đơn vị; dòng mới nhất = trạng thái; chưa có dòng = tắt) ─────────
export type AutoAssign = { on: boolean; byName: string | null; at: string | null };

export async function autoAssignState(tx: Tx): Promise<AutoAssign> {
  const r = (await sql<{ is_on: boolean; by_name: string | null; changed_at: Date | string }>`
    SELECT is_on, by_name, changed_at FROM mod_pos.online_auto_assign ORDER BY change_id DESC LIMIT 1`.execute(tx)).rows[0];
  return r ? { on: r.is_on, byName: r.by_name, at: iso(r.changed_at) } : { on: false, byName: null, at: null };
}

export async function setAutoAssign(tx: Tx, ctx: ActionContext, on: boolean): Promise<AutoAssign & { applied: boolean; message: string }> {
  await lockKey(tx, 'pos:online:auto-assign');
  const cur = await autoAssignState(tx);
  if (cur.on === on) return { ...cur, applied: false, message: on ? 'Tự động chia đang bật' : 'Tự động chia đang tắt' };
  await sql`INSERT INTO mod_pos.online_auto_assign (tenant_id, is_on, by_id, by_name) VALUES (${ctx.tenant.id}, ${on}, ${ctx.actor.id}, ${ctx.actor.name || null})`.execute(tx);
  return { ...(await autoAssignState(tx)), applied: true, message: on ? 'Đã bật tự động chia theo bot' : 'Đã tắt tự động chia — đơn bot vào Chờ chia' };
}

async function branchExists(tx: Tx, code: string): Promise<void> {
  const ok = (await sql`SELECT 1 FROM bizcity_read.branches WHERE code = ${code} AND is_active IS NOT FALSE`.execute(tx)).rows.length;
  if (!ok) throw Errors.validation(`Không có chi nhánh ${code} trong danh mục kế toán`, { reason: 'POS_UNKNOWN_BRANCH', branchCode: code, field: 'branch' });
}

/** Đơn theo id / mã OL… / mã đơn bên bot. */
export async function getOnline(tx: Tx, ref: string): Promise<OnlineOrder> {
  const rows = (await sql<Row>`${SELECT} WHERE o.online_id = ${ref} OR o.code = ${ref} OR o.external_ref = ${ref} LIMIT 2`.execute(tx)).rows;
  if (!rows.length) throw Errors.notFound(`Không có đơn online ${ref}`);
  if (rows.length > 1) throw Errors.conflict(`Mã ${ref} trùng nhiều đơn online — gửi mã OL… của đơn`);
  return toOnline(rows[0]!);
}

export async function onlineDetail(tx: Tx, ref: string) {
  const o = await getOnline(tx, ref);
  const messages = (await sql<{ message_id: string; sent_at: Date; sender: string; text: string; file_id: string | null; file_name: string | null; content_type: string | null; has_bytes: boolean | null; source_url: string | null }>`
    SELECT m.message_id, m.sent_at, m.sender, m.text, m.file_id, f.file_name, f.content_type, f.bytes IS NOT NULL AS has_bytes, f.source_url
      FROM mod_pos.online_messages m LEFT JOIN mod_pos.online_files f ON f.file_id = m.file_id
     WHERE m.online_id = ${o.id} ORDER BY m.sent_at, m.created_at`.execute(tx)).rows.map((m) => ({
    id: m.message_id, at: iso(m.sent_at), sender: m.sender, text: m.text,
    ...(m.file_id ? { file: { id: m.file_id, fileName: m.file_name, contentType: m.content_type, stored: m.has_bytes === true, sourceUrl: m.source_url } } : {}),
  }));
  const events = (await sql<{ event_id: string; kind: string; side: Side; data: Record<string, unknown>; actor_name: string | null; created_at: Date }>`
    SELECT event_id, kind, side, data, actor_name, created_at FROM mod_pos.online_order_events WHERE online_id = ${o.id} ORDER BY event_id`.execute(tx)).rows
    .map((e) => ({ id: Number(e.event_id), kind: e.kind, side: e.side, data: e.data, actorName: e.actor_name, at: iso(e.created_at) }));
  const complaints = (await sql<{ complaint_id: string; kind: string; content: string; file_ids: string[]; status: string; result: string | null; created_at: Date; updated_at: Date }>`
    SELECT complaint_id, kind, content, file_ids, status, result, created_at, updated_at FROM mod_pos.online_complaints WHERE online_id = ${o.id} ORDER BY created_at`.execute(tx)).rows
    .map((c) => ({ id: c.complaint_id, kind: c.kind, content: c.content, fileIds: c.file_ids, status: c.status, result: c.result, createdAt: iso(c.created_at), updatedAt: iso(c.updated_at) }));
  const requests = (await sql<{ request_id: string; kind: string; payload: Record<string, unknown>; status: string; note: string | null; created_at: Date; resolved_at: Date | null }>`
    SELECT request_id, kind, payload, status, note, created_at, resolved_at FROM mod_pos.online_requests WHERE online_id = ${o.id} ORDER BY created_at`.execute(tx)).rows
    .map((r) => ({ id: r.request_id, kind: r.kind, payload: r.payload, status: r.status, note: r.note, createdAt: iso(r.created_at), resolvedAt: iso(r.resolved_at) }));
  return { ...o, actions: botActions(o), messages, events, complaints, requests };
}

/**
 * Bộ lọc danh sách: một trạng thái, `open` (Mới + Đã xác nhận + Đang giao), `attention` (có yêu cầu / khiếu nại chưa xong),
 * `feedback` (có phản hồi của khách chưa xem, mọi trạng thái — NT-BH-145), hoặc tất cả.
 */
export type ListFilter = OnlineStatus | 'open' | 'attention' | 'feedback' | 'any';
const UNSEEN_SQL = sql`EXISTS (SELECT 1 FROM mod_pos.online_order_events e WHERE e.online_id = o.online_id AND e.side = 'bot' AND e.kind IN (${FEEDBACK_SQL}) AND e.event_id > o.seen_event_id)`;
const OPEN_REQ_SQL = sql`EXISTS (SELECT 1 FROM mod_pos.online_requests q WHERE q.online_id = o.online_id AND q.status = 'open')`;
const OPEN_COMPLAINT_SQL = sql`EXISTS (SELECT 1 FROM mod_pos.online_complaints c WHERE c.online_id = o.online_id AND c.status <> 'resolved')`;

export async function listOnline(tx: Tx, branch: string, filter: ListFilter, q?: string) {
  // [2026-12-23 11:02 PM Võ Hoàng] NGHIEM-THU — chốt 23/12 mục 3: tìm đơn online theo cả tên / mã hàng trên dòng đơn (đóng góp)
  const like = q?.trim() ? `%${q.trim()}%` : null;
  const where = filter === 'any' ? sql``
    : filter === 'open' ? sql`AND o.status IN ('new', 'confirmed', 'shipping')`
      : filter === 'attention' ? sql`AND (${OPEN_REQ_SQL} OR ${OPEN_COMPLAINT_SQL})`
        : filter === 'feedback' ? sql`AND ${UNSEEN_SQL}`
          : sql`AND o.status = ${filter}`;
  const rows = (await sql<Row>`${SELECT}
    WHERE o.branch_code = ${branch} ${where}
      ${like ? sql`AND (o.code ILIKE ${like} OR o.phone ILIKE ${like} OR o.customer_name ILIKE ${like} OR o.external_ref ILIKE ${like}
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(o.lines, '[]'::jsonb)) l WHERE l->>'sku' ILIKE ${like} OR l->>'name' ILIKE ${like}))` : sql``}
    ORDER BY o.created_at ${filter === 'open' || filter === 'new' ? sql`ASC` : sql`DESC`} LIMIT 300`.execute(tx)).rows;
  const c = (await sql<{ s_new: string; s_confirmed: string; s_shipping: string; requests: string; complaints: string; feedback: string; feedback_only: string }>`
    SELECT count(*) FILTER (WHERE status = 'new') AS s_new, count(*) FILTER (WHERE status = 'confirmed') AS s_confirmed,
           count(*) FILTER (WHERE status = 'shipping') AS s_shipping,
           count(*) FILTER (WHERE ${UNSEEN_SQL}) AS feedback,
           count(*) FILTER (WHERE ${UNSEEN_SQL} AND status <> 'new' AND NOT ${OPEN_REQ_SQL} AND NOT ${OPEN_COMPLAINT_SQL}) AS feedback_only,
           (SELECT count(*) FROM mod_pos.online_requests q JOIN mod_pos.online_orders x ON x.online_id = q.online_id WHERE x.branch_code = ${branch} AND q.status = 'open') AS requests,
           (SELECT count(*) FROM mod_pos.online_complaints k JOIN mod_pos.online_orders x ON x.online_id = k.online_id WHERE x.branch_code = ${branch} AND k.status <> 'resolved') AS complaints
      FROM mod_pos.online_orders o WHERE o.branch_code = ${branch}`.execute(tx)).rows[0]!;
  const counts = { new: Number(c.s_new), confirmed: Number(c.s_confirmed), shipping: Number(c.s_shipping), requests: Number(c.requests), complaints: Number(c.complaints), feedback: Number(c.feedback) };
  // Số ở tab: việc shop phải làm ngay — đơn mới, yêu cầu của khách, khiếu nại chưa xong, đơn có phản hồi chưa xem (không đếm trùng ba loại trước — NT-BH-145).
  return { items: rows.map(toOnline), counts, newCount: counts.new + counts.requests + counts.complaints + Number(c.feedback_only) };
}

export async function bomCountOf(tx: Tx, phone: string): Promise<number> {
  if (!phone) return 0;
  return Number((await sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.online_orders WHERE phone = ${phone} AND cancel_kind = 'bom'`.execute(tx)).rows[0]?.n ?? 0);
}

// ── Nút bot được bấm ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export type BotAction = { action: string; label: string; method: 'POST'; path: string };

/** Các việc bot được làm với đơn lúc này — bot chỉ hiện các nút này cho khách. */
export function botActions(o: Pick<OnlineOrder, 'code' | 'status'>): BotAction[] {
  const p = (s: string) => `/api/v1/m/pos/online/bot/orders/${o.code}${s}`;
  const a = (action: string, label: string, path: string): BotAction => ({ action, label, method: 'POST', path: p(path) });
  const talk = [a('messages', 'Gửi thêm tin nhắn', '/messages'), a('note', 'Nhắn bổ sung cho shop', '/notes')];
  if (o.status === 'new' || o.status === 'confirmed') {
    return [a('update', 'Sửa thông tin / hàng', '/update'), a('cancel', 'Huỷ đơn', '/cancel'), a('payment', 'Báo đã chuyển khoản', '/payment'), ...talk];
  }
  if (o.status === 'shipping') {
    return [a('update', 'Xin sửa thông tin (shop duyệt)', '/update'), a('cancel', 'Xin huỷ đơn (shop duyệt)', '/cancel'), a('payment', 'Báo đã chuyển khoản', '/payment'),
      a('complaint', 'Khiếu nại', '/complaints'), ...talk];
  }
  if (o.status === 'done') return [a('complaint', 'Khiếu nại', '/complaints'), ...talk];
  return talk;
}

// ── Ghi ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Lập đơn. Gọi lại cùng `id` hoặc cùng (nguồn, mã đơn bên bot) → trả đơn đã có (tin nhắn mới gửi kèm vẫn ghi thêm).
 * `source`: mã kênh bán của bot hoặc `tay` khi nhân viên lập.
 */
export async function createOnline(tx: Tx, ctx: ActionContext, input: Omit<OnlineCreate, 'messages' | 'branch'> & { branch?: string | undefined; dispatch?: boolean | undefined },
  source: string, messages: readonly LoadedMessage[] = [], side: Side = 'shop'): Promise<OnlineOrder & { created: boolean }> {
  // NT-BH-147: `dispatch` → Chờ chia (branch_code rỗng); `branch` gửi kèm là cửa hàng bot đã báo giá. Không dispatch → `branch` bắt buộc như cũ.
  if (!input.dispatch && !input.branch) throw Errors.validation('Gửi mã cửa hàng (branch) — hoặc dispatch: true để vào hàng đợi Chờ chia', { field: 'branch' });
  // NT-BH-148 câu 4: đơn dispatch mà cửa hàng bot gửi không có / đã ngừng → vẫn nhận, vào Chờ chia (nhãn "Bot chưa chọn được cửa hàng"), không lỗi cho bot.
  const quote = input.dispatch ? (input.branch && await branchOk(tx, input.branch) ? input.branch : null) : null;
  if (!input.dispatch) await branchExists(tx, input.branch!);
  // NT-BH-148: công tắc Tự động chia đang bật + cửa hàng hợp lệ → đơn vào thẳng cửa hàng đó, người chia = người bật công tắc.
  const auto = input.dispatch && quote ? await autoAssignState(tx) : null;
  const autoTo = auto?.on ? quote : null;
  const branchCode = input.dispatch ? (autoTo ?? WAITING_BRANCH) : input.branch!;
  const id = input.id ?? crypto.randomUUID();
  await lockKey(tx, `pos:online:${source}:${input.externalRef ?? id}`);
  const old = (await sql<Row>`${SELECT} WHERE o.online_id = ${id} ${input.externalRef ? sql`OR (o.source = ${source} AND o.external_ref = ${input.externalRef})` : sql``} LIMIT 1`.execute(tx)).rows[0];
  if (old) {
    if (messages.length && await saveMessages(tx, ctx, old.online_id, messages)) await logEvent(tx, ctx, old.online_id, 'messages', side, { count: messages.length });
    return { ...toOnline(old), created: false };
  }
  const day = todayVn().slice(2).replace(/-/g, '');
  await lockKey(tx, `pos:online:code:${day}`);
  const last = (await sql<{ code: string }>`SELECT code FROM mod_pos.online_orders WHERE code LIKE ${`OL${day}%`} ORDER BY code DESC LIMIT 1`.execute(tx)).rows[0];
  const code = `OL${day}${String(last ? Number(last.code.slice(8)) + 1 : 1).padStart(4, '0')}`;
  await sql`
    INSERT INTO mod_pos.online_orders (tenant_id, online_id, code, branch_code, source, external_ref, customer_name, phone, address, note, ship_fee, lines, created_by, created_by_name,
                                       page_name, agent_name, quote_branch)
    VALUES (${ctx.tenant.id}, ${id}, ${code}, ${branchCode}, ${source}, ${input.externalRef ?? null}, ${input.customerName}, ${input.phone}, ${input.address},
            ${input.note}, ${input.shipFee}, ${JSON.stringify(input.lines)}::jsonb, ${ctx.actor.id}, ${ctx.actor.name || null},
            ${input.pageName || null}, ${input.agentName || null}, ${quote})`.execute(tx);
  await saveMessages(tx, ctx, id, messages);
  // Việc lập đơn là mốc đã xem đầu tiên (tin nhắn gửi kèm lúc chốt đơn không tính là phản hồi mới).
  const created = await logEvent(tx, ctx, id, 'created', side, { code, source, messages: messages.length, ...(input.dispatch ? { dispatch: true } : {}) });
  await sql`UPDATE mod_pos.online_orders SET seen_event_id = ${created} WHERE online_id = ${id}`.execute(tx);
  if (autoTo) {
    await sql`UPDATE mod_pos.online_orders SET assigned_at = now(), assigned_by_name = ${auto!.byName}, assigned_auto = true WHERE online_id = ${id}`.execute(tx);
    await logEvent(tx, ctx, id, 'assigned', 'shop', { from: null, to: autoTo, auto: true, by: auto!.byName });
  }
  return { ...(await getOnline(tx, id)), created: true };
}

const closed = (o: OnlineOrder) => o.status === 'done' || o.status === 'cancelled';
const closedError = (o: OnlineOrder) => Errors.conflict(`Đơn online ${o.code} đã ${STATUS_LABEL[o.status].toLowerCase()}${o.status === 'done' ? ' — gửi khiếu nại nếu có vấn đề' : ''}`,
  { code: o.code, status: o.status });

async function applyPatch(tx: Tx, o: OnlineOrder, p: OnlinePatch): Promise<Record<string, { from: unknown; to: unknown }>> {
  const next = {
    customer_name: p.customerName ?? o.customerName, phone: p.phone ?? o.phone, address: p.address ?? o.address, note: p.note ?? o.note,
    ship_fee: p.shipFee ?? o.shipFee, lines: p.lines ?? o.lines,
  };
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  const cmp: [string, unknown, unknown][] = [['customerName', o.customerName, next.customer_name], ['phone', o.phone, next.phone], ['address', o.address, next.address],
    ['note', o.note, next.note], ['shipFee', o.shipFee, next.ship_fee], ['lines', o.lines, next.lines]];
  for (const [k, from, to] of cmp) if (JSON.stringify(from) !== JSON.stringify(to)) diff[k] = { from, to };
  await sql`UPDATE mod_pos.online_orders SET customer_name = ${next.customer_name}, phone = ${next.phone}, address = ${next.address}, note = ${next.note},
            ship_fee = ${next.ship_fee}, lines = ${JSON.stringify(next.lines)}::jsonb, updated_at = now() WHERE online_id = ${o.id}`.execute(tx);
  return diff;
}

async function openRequest(tx: Tx, ctx: ActionContext, o: OnlineOrder, kind: 'update' | 'cancel', payload: Record<string, unknown>, eventRef?: string) {
  const id = crypto.randomUUID();
  await sql`INSERT INTO mod_pos.online_requests (tenant_id, request_id, online_id, kind, payload) VALUES (${ctx.tenant.id}, ${id}, ${o.id}, ${kind}, ${JSON.stringify(payload)}::jsonb)`.execute(tx);
  await logEvent(tx, ctx, o.id, 'request', 'bot', { requestId: id, kind, payload }, eventRef);
  return id;
}

export type WriteResult = { order: OnlineOrder; applied: boolean; requestId?: string; replayed?: boolean; message: string };

/** Sửa đơn. Mới / Đã xác nhận → áp ngay; Đang giao: bot → yêu cầu (shop duyệt), shop → áp; đã đóng → chặn. */
export async function updateOnline(tx: Tx, ctx: ActionContext, ref: string, patch: OnlinePatch, side: Side, eventRef?: string): Promise<WriteResult> {
  const o0 = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o0.id}`);
  if (await seenEvent(tx, eventRef)) return { order: await getOnline(tx, o0.id), applied: false, replayed: true, message: 'Đã nhận lệnh này trước đó' };
  const o = await getOnline(tx, o0.id);
  if (closed(o)) throw closedError(o);
  if (o.status === 'shipping' && side === 'bot') {
    const requestId = await openRequest(tx, ctx, o, 'update', patch as Record<string, unknown>, eventRef);
    return { order: await getOnline(tx, o.id), applied: false, requestId, message: 'Đơn đang giao — đã chuyển yêu cầu sửa cho shop duyệt' };
  }
  // NT-BH-145 (chốt 25/12 câu 5a): shop chỉ sửa đơn Mới / Đã xác nhận; đang giao thì khách xin sửa qua bot và shop duyệt yêu cầu.
  if (o.status === 'shipping' && side === 'shop') {
    throw Errors.conflict(`Đơn ${o.code} đang giao — không sửa; khách xin sửa qua bot thì duyệt yêu cầu`, { code: o.code, status: o.status });
  }
  const diff = await applyPatch(tx, o, patch);
  if (!Object.keys(diff).length) return { order: await getOnline(tx, o.id), applied: false, message: 'Không có gì thay đổi' };
  await logEvent(tx, ctx, o.id, patch.lines ? 'lines_changed' : 'updated', side, { changes: diff }, eventRef);
  return { order: await getOnline(tx, o.id), applied: true, message: 'Đã sửa đơn' };
}

// [2026-12-25 09:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-145: shop xem đơn → mốc đã xem = việc mới nhất (đóng góp)
/** Đặt mốc đã xem = việc mới nhất của đơn (máy bán gọi khi mở chi tiết). Gọi lại không đổi gì. */
export async function markSeen(tx: Tx, ref: string): Promise<{ id: string; seenEventId: number; changed: boolean }> {
  const o = await getOnline(tx, ref);
  const r = (await sql<{ seen_event_id: string; changed: boolean }>`
    WITH last AS (SELECT coalesce(max(event_id), 0) AS id FROM mod_pos.online_order_events WHERE online_id = ${o.id})
    UPDATE mod_pos.online_orders SET seen_event_id = (SELECT id FROM last)
     WHERE online_id = ${o.id} AND seen_event_id < (SELECT id FROM last)
    RETURNING seen_event_id, true AS changed`.execute(tx)).rows[0];
  if (r) return { id: o.id, seenEventId: Number(r.seen_event_id), changed: true };
  const cur = (await sql<{ seen_event_id: string }>`SELECT seen_event_id FROM mod_pos.online_orders WHERE online_id = ${o.id}`.execute(tx)).rows[0]!;
  return { id: o.id, seenEventId: Number(cur.seen_event_id), changed: false };
}

// [2026-12-25 09:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-147: hàng đợi Chờ chia + chia / chuyển cửa hàng (đóng góp)
/** Đơn Chờ chia (mọi ngày, cũ trước) — người điều phối chọn cửa hàng. */
export async function queueOnline(tx: Tx, q?: string) {
  const like = q?.trim() ? `%${q.trim()}%` : null;
  const rows = (await sql<Row>`${SELECT}
    WHERE o.branch_code = ${WAITING_BRANCH} AND o.status IN ('new', 'confirmed')
      ${like ? sql`AND (o.code ILIKE ${like} OR o.phone ILIKE ${like} OR o.customer_name ILIKE ${like} OR o.external_ref ILIKE ${like} OR o.address ILIKE ${like})` : sql``}
    ORDER BY o.created_at ASC LIMIT 500`.execute(tx)).rows;
  return rows.map(toOnline);
}

/**
 * Chia đơn Chờ chia cho cửa hàng, hoặc chuyển đơn Mới / Đã xác nhận sang cửa hàng khác. Đang giao / đã đóng → 409.
 * Ghi nhật ký `assigned` (phía shop — bot thấy ở "có gì mới"), người chia + giờ chia trên đơn.
 */
export async function assignOnline(tx: Tx, ctx: ActionContext, ref: string, branch: string, note: string): Promise<WriteResult> {
  const o0 = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o0.id}`);
  const o = await getOnline(tx, o0.id);
  if (o.status !== 'new' && o.status !== 'confirmed') {
    throw Errors.conflict(`Đơn ${o.code} đang ${STATUS_LABEL[o.status].toLowerCase()} — chỉ chia / chuyển đơn Mới hoặc Đã xác nhận`, { code: o.code, status: o.status });
  }
  await branchExists(tx, branch);
  if (o.branchCode === branch) return { order: o, applied: false, message: `Đơn ${o.code} đã ở cửa hàng ${branch}` };
  await sql`UPDATE mod_pos.online_orders SET branch_code = ${branch}, assigned_at = now(), assigned_by_name = ${ctx.actor.name || null}, assigned_auto = false, updated_at = now()
             WHERE online_id = ${o.id}`.execute(tx);
  await logEvent(tx, ctx, o.id, 'assigned', 'shop', { from: o.branchCode || null, to: branch, ...(note ? { note } : {}) });
  return { order: await getOnline(tx, o.id), applied: true, message: o.waiting ? `Đã chia đơn ${o.code} cho cửa hàng ${branch}` : `Đã chuyển đơn ${o.code} từ ${o.branchCode} sang ${branch}` };
}

function cancelProblem(o: OnlineOrder, kind: CancelKind): string | null {
  if (kind === 'customer' && o.status === 'shipping') return 'Đơn đang giao — khách không nhận thì huỷ loại "khách bom hàng"';
  if (kind === 'bom' && o.status === 'new') return 'Đơn chưa xác nhận / chưa giao — khách huỷ thì chọn "khách huỷ" (không tính bom)';
  return null;
}

/** Huỷ (không ghi sổ). Bot huỷ đơn đang giao → yêu cầu huỷ để shop duyệt (duyệt = khách bom). */
export async function cancelOnline(tx: Tx, ctx: ActionContext, ref: string, kind: CancelKind, reason: string, side: Side, eventRef?: string): Promise<WriteResult> {
  const o0 = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o0.id}`);
  if (await seenEvent(tx, eventRef)) return { order: await getOnline(tx, o0.id), applied: false, replayed: true, message: 'Đã nhận lệnh này trước đó' };
  const o = await getOnline(tx, o0.id);
  if (o.status === 'cancelled') return { order: o, applied: false, message: 'Đơn đã huỷ trước đó' };
  if (o.status === 'done') throw closedError(o);
  if (side === 'bot' && o.status === 'shipping') {
    const requestId = await openRequest(tx, ctx, o, 'cancel', { reason }, eventRef);
    return { order: await getOnline(tx, o.id), applied: false, requestId, message: 'Đơn đang giao — đã chuyển yêu cầu huỷ cho shop xử lý' };
  }
  const why = cancelProblem(o, kind);
  if (why) throw Errors.validation(why, { status: o.status, kind });
  await sql`UPDATE mod_pos.online_orders SET status = 'cancelled', cancel_kind = ${kind}, cancel_reason = ${reason}, cancelled_by = ${ctx.actor.id},
            cancelled_at = now(), status_at = now(), updated_at = now() WHERE online_id = ${o.id}`.execute(tx);
  await sql`UPDATE mod_pos.online_requests SET status = 'rejected', note = 'Đơn đã huỷ', resolved_by = ${ctx.actor.id}, resolved_at = now()
             WHERE online_id = ${o.id} AND status = 'open'`.execute(tx);
  await logEvent(tx, ctx, o.id, 'cancelled', side, { kind, kindLabel: CANCEL_LABEL[kind], reason, from: o.status }, eventRef);
  return { order: await getOnline(tx, o.id), applied: true, message: `Đã huỷ (${CANCEL_LABEL[kind].toLowerCase()})` };
}

/** Shop đổi trạng thái: Mới → Đã xác nhận → Đang giao (khách đến lấy thì không cần Đang giao — Hoàn tất thẳng). */
export async function setOnlineStatus(tx: Tx, ctx: ActionContext, ref: string, to: 'confirmed' | 'shipping', note?: string): Promise<OnlineOrder> {
  const o = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o.id}`);
  const ok = to === 'confirmed' ? o.status === 'new' : o.status === 'new' || o.status === 'confirmed';
  if (o.status === to) return o;
  if (!ok) throw Errors.conflict(`Đơn ${o.code} đang ${STATUS_LABEL[o.status].toLowerCase()} — không chuyển sang ${STATUS_LABEL[to].toLowerCase()}`, { status: o.status, to });
  await sql`UPDATE mod_pos.online_orders SET status = ${to}, status_at = now(), updated_at = now() WHERE online_id = ${o.id}`.execute(tx);
  await logEvent(tx, ctx, o.id, to, 'shop', { from: o.status, ...(note ? { note } : {}) });
  return getOnline(tx, o.id);
}

// [2026-12-11 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-114: Hẹn lại — giờ hẹn + ghi chú, đơn giữ trạng thái, không tính bom; bot nhận việc "rescheduled" (đóng góp)
/**
 * Hẹn lại (shop): đơn Mới / Đã xác nhận ghi giờ hẹn + ghi chú, GIỮ trạng thái, không tính bom. Ghi nhật ký `rescheduled` (phía shop) —
 * bot thấy trong "có gì mới từ mốc X" / webhook để nhắn khách. Không gọi được khách thì nhân viên ghi chú, gọi lại hoặc huỷ "khách huỷ".
 */
export async function rescheduleOnline(tx: Tx, ctx: ActionContext, ref: string, at: string, note: string): Promise<OnlineOrder> {
  const o0 = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o0.id}`);
  const o = await getOnline(tx, o0.id);
  if (o.status !== 'new' && o.status !== 'confirmed') {
    throw Errors.conflict(`Đơn ${o.code} đang ${STATUS_LABEL[o.status].toLowerCase()} — chỉ hẹn lại đơn Mới / Đã xác nhận`, { code: o.code, status: o.status });
  }
  await sql`UPDATE mod_pos.online_orders SET appointment_at = ${at}, appointment_note = ${note || null}, updated_at = now() WHERE online_id = ${o.id}`.execute(tx);
  await logEvent(tx, ctx, o.id, 'rescheduled', 'shop', { at: new Date(at).toISOString(), note, ...(o.appointmentAt ? { previousAt: o.appointmentAt } : {}) });
  return getOnline(tx, o.id);
}

/** Nhắn bổ sung (bot) / thông báo của shop cho khách (vd hết hàng — `topic` = out_of_stock). */
export async function addNote(tx: Tx, ctx: ActionContext, ref: string, text: string, side: Side, topic = 'info', eventRef?: string): Promise<WriteResult> {
  const o = await getOnline(tx, ref);
  if (await seenEvent(tx, eventRef)) return { order: o, applied: false, replayed: true, message: 'Đã nhận lệnh này trước đó' };
  await logEvent(tx, ctx, o.id, side === 'bot' ? 'note' : 'shop_notice', side, { text, topic }, eventRef);
  return { order: o, applied: true, message: 'Đã ghi' };
}

export async function addMessages(tx: Tx, ctx: ActionContext, ref: string, list: readonly LoadedMessage[], eventRef?: string): Promise<WriteResult & { added: number }> {
  const o = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o.id}`);
  if (await seenEvent(tx, eventRef)) return { order: o, applied: false, replayed: true, added: 0, message: 'Đã nhận lệnh này trước đó' };
  const added = await saveMessages(tx, ctx, o.id, list);
  await logEvent(tx, ctx, o.id, 'messages', 'bot', { count: added }, eventRef);
  return { order: o, applied: true, added, message: `Đã ghi ${added} tin nhắn` };
}

/** Khách báo đã chuyển khoản: ghi để nhân viên đối chiếu lúc Hoàn tất — không ghi thu. */
export async function notePayment(tx: Tx, ctx: ActionContext, ref: string, p: Omit<PaymentNoticeInput, 'file'>, file: LoadedFile | null, eventRef?: string): Promise<WriteResult> {
  const o0 = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o0.id}`);
  if (await seenEvent(tx, eventRef)) return { order: await getOnline(tx, o0.id), applied: false, replayed: true, message: 'Đã nhận lệnh này trước đó' };
  if (closed(o0)) throw closedError(o0);
  const fileId = file ? await saveFile(tx, ctx, o0.id, file) : null;
  const notice = { ...p, ...(fileId ? { fileId } : {}), at: new Date().toISOString() };
  await sql`UPDATE mod_pos.online_orders SET payment_notice = ${JSON.stringify(notice)}::jsonb, updated_at = now() WHERE online_id = ${o0.id}`.execute(tx);
  await logEvent(tx, ctx, o0.id, 'payment_notice', 'bot', notice, eventRef);
  return { order: await getOnline(tx, o0.id), applied: true, message: 'Đã ghi báo chuyển khoản — shop đối chiếu khi hoàn tất đơn' };
}

export async function addComplaint(tx: Tx, ctx: ActionContext, ref: string, c: { kind: string; content: string }, files: readonly LoadedFile[], side: Side, eventRef?: string):
  Promise<WriteResult & { complaintId: string | null }> {
  const o = await getOnline(tx, ref);
  await lockKey(tx, `pos:online:${o.id}`);
  if (await seenEvent(tx, eventRef)) return { order: o, applied: false, replayed: true, complaintId: null, message: 'Đã nhận lệnh này trước đó' };
  const fileIds: string[] = [];
  for (const f of files) fileIds.push(await saveFile(tx, ctx, o.id, f));
  const id = crypto.randomUUID();
  await sql`INSERT INTO mod_pos.online_complaints (tenant_id, complaint_id, online_id, kind, content, file_ids, created_by)
            VALUES (${ctx.tenant.id}, ${id}, ${o.id}, ${c.kind}, ${c.content}, ${JSON.stringify(fileIds)}::jsonb, ${ctx.actor.id})`.execute(tx);
  await logEvent(tx, ctx, o.id, 'complaint', side, { complaintId: id, kind: c.kind, content: c.content, files: fileIds.length }, eventRef);
  return { order: await getOnline(tx, o.id), applied: true, complaintId: id, message: 'Đã ghi khiếu nại — shop sẽ xử lý' };
}

export async function updateComplaint(tx: Tx, ctx: ActionContext, complaintId: string, status: (typeof COMPLAINT_STATUSES)[number], result?: string) {
  const c = (await sql<{ online_id: string; status: string }>`SELECT online_id, status FROM mod_pos.online_complaints WHERE complaint_id = ${complaintId}`.execute(tx)).rows[0];
  if (!c) throw Errors.notFound(`Không có khiếu nại ${complaintId}`);
  if (status === 'resolved' && !result?.trim()) throw Errors.validation('Ghi kết quả xử lý trước khi đóng khiếu nại', { field: 'result' });
  await sql`UPDATE mod_pos.online_complaints SET status = ${status}, result = ${result?.trim() || null}, updated_by = ${ctx.actor.id}, updated_at = now()
             WHERE complaint_id = ${complaintId}`.execute(tx);
  await logEvent(tx, ctx, c.online_id, 'complaint_updated', 'shop', { complaintId, status, ...(result ? { result } : {}) });
  return onlineDetail(tx, c.online_id);
}

/** Shop xử lý yêu cầu của khách lúc đơn đang giao: nhận → áp phần sửa / huỷ (khách bom); từ chối → ghi lý do. */
export async function resolveRequest(tx: Tx, ctx: ActionContext, requestId: string, accept: boolean, note?: string) {
  const r = (await sql<{ online_id: string; kind: 'update' | 'cancel'; payload: Record<string, unknown>; status: string }>`
    SELECT online_id, kind, payload, status FROM mod_pos.online_requests WHERE request_id = ${requestId}`.execute(tx)).rows[0];
  if (!r) throw Errors.notFound(`Không có yêu cầu ${requestId}`);
  await lockKey(tx, `pos:online:${r.online_id}`);
  if (r.status !== 'open') throw Errors.conflict('Yêu cầu đã xử lý');
  const o = await getOnline(tx, r.online_id);
  if (accept) {
    if (closed(o)) throw closedError(o);
    if (r.kind === 'update') {
      const diff = await applyPatch(tx, o, onlinePatchSchema.parse(r.payload));
      await logEvent(tx, ctx, o.id, 'updated', 'shop', { changes: diff, requestId });
    } else {
      const reason = String(r.payload.reason ?? '') || 'Khách xin huỷ khi đang giao';
      const kind: CancelKind = o.status === 'shipping' ? 'bom' : 'customer';
      await sql`UPDATE mod_pos.online_orders SET status = 'cancelled', cancel_kind = ${kind}, cancel_reason = ${reason}, cancelled_by = ${ctx.actor.id},
                cancelled_at = now(), status_at = now(), updated_at = now() WHERE online_id = ${o.id}`.execute(tx);
      await logEvent(tx, ctx, o.id, 'cancelled', 'shop', { kind, kindLabel: CANCEL_LABEL[kind], reason, from: o.status, requestId });
    }
  }
  await sql`UPDATE mod_pos.online_requests SET status = ${accept ? 'accepted' : 'rejected'}, note = ${note?.trim() || null}, resolved_by = ${ctx.actor.id}, resolved_at = now()
             WHERE request_id = ${requestId}`.execute(tx);
  await logEvent(tx, ctx, o.id, 'request_resolved', 'shop', { requestId, kind: r.kind, accepted: accept, ...(note ? { note } : {}) });
  return onlineDetail(tx, o.id);
}

/** Có gì mới từ mốc `since` (id nhật ký) — mặc định chỉ việc phía shop (bot đã biết việc mình gửi). */
export async function updatesSince(tx: Tx, since: number, limit: number, side: Side | 'all') {
  const rows = (await sql<{ event_id: string; online_id: string; kind: string; side: Side; data: Record<string, unknown>; created_at: Date; code: string; external_ref: string | null; status: OnlineStatus }>`
    SELECT e.event_id, e.online_id, e.kind, e.side, e.data, e.created_at, o.code, o.external_ref, o.status
      FROM mod_pos.online_order_events e JOIN mod_pos.online_orders o ON o.online_id = e.online_id
     WHERE e.event_id > ${since} ${side === 'all' ? sql`` : sql`AND e.side = ${side}`}
     ORDER BY e.event_id LIMIT ${limit + 1}`.execute(tx)).rows;
  const page = rows.slice(0, limit);
  return {
    items: page.map((e) => ({ eventId: Number(e.event_id), at: iso(e.created_at), kind: e.kind, side: e.side, data: e.data,
      order: { id: e.online_id, code: e.code, externalRef: e.external_ref, status: e.status, statusLabel: STATUS_LABEL[e.status] } })),
    cursor: page.length ? Number(page[page.length - 1]!.event_id) : since,
    hasMore: rows.length > limit,
  };
}

// ── Nối đơn máy bán (Hoàn tất) ─────────────────────────────────────────────────────────────────────────────────────────────────
/** Trước khi nhận đơn máy bán mang `onlineOrderId`: đơn online còn mở (Mới / Đã xác nhận / Đang giao), đúng cửa hàng. */
export async function checkOnlineOpen(tx: Tx, onlineId: string, branch: string): Promise<void> {
  const r = (await sql<{ code: string; status: OnlineStatus; branch_code: string }>`SELECT code, status, branch_code FROM mod_pos.online_orders WHERE online_id = ${onlineId}`.execute(tx)).rows[0];
  if (!r) throw Errors.validation(`Không có đơn online ${onlineId}`, { field: 'onlineOrderId' });
  if (r.branch_code !== branch) throw Errors.validation(`Đơn online ${r.code} của cửa hàng ${r.branch_code}, không hoàn tất ở ${branch}`, { code: r.code });
  if (!OPEN_STATUSES.includes(r.status)) throw Errors.conflict(`Đơn online ${r.code} đã ${STATUS_LABEL[r.status].toLowerCase()} — không hoàn tất lần nữa`, { code: r.code });
}

/** Cùng giao dịch ghi đơn máy bán: đơn online → Hoàn tất (nối đơn), ghi nhật ký. */
export async function closeOnline(tx: Tx, ctx: ActionContext, onlineId: string, orderId: string, orderCode: string): Promise<void> {
  const r = (await sql<{ status: string }>`UPDATE mod_pos.online_orders SET status = 'done', order_id = ${orderId}, order_code = ${orderCode}, status_at = now(), updated_at = now()
             WHERE online_id = ${onlineId} AND status IN ('new', 'confirmed', 'shipping') RETURNING status`.execute(tx)).rows;
  if (r.length) {
    await sql`UPDATE mod_pos.online_requests SET status = 'rejected', note = 'Đơn đã hoàn tất', resolved_by = ${ctx.actor.id}, resolved_at = now()
               WHERE online_id = ${onlineId} AND status = 'open'`.execute(tx);
    await logEvent(tx, ctx, onlineId, 'done', 'shop', { orderId, orderCode });
  }
}
