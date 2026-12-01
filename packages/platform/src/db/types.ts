// @bizcity-layer P data
// [2026-11-08 06:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-19 đợt 1: kiểu bảng entity_attributes (0087); cột partner_name / partner_attr_id trên ledger_entries và ledger_lines
// [2026-11-08 01:49 PM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-4 + S030-41b: kiểu bảng entity_codes (0085); LedgerEntriesTable.event_id: string (NOT NULL từ 0077)
// [2026-11-02 02:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — kiểu bảng accounting_profiles (0049, ADR-0013).
// [2026-11-02 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — kiểu bảng conformance_runs (0051, ADR-0012).
// [2026-11-02 05:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — ADR-0016: kiểu bảng rulepack_approvals (0053).
// [2026-11-02 02:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — đổi số migration hồ sơ kế toán 0049 → 0050 (main đã có 0049_khoa_dau_but_toan từ PR #18).
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 10:29 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — tự chẩn đoán L1 / L3, diagnostic_runs, khoá kỳ chặn khi sổ lỗi (PHASES 2.10).
// [2026-10-30 11:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — runtime action defineAction, idempotency, dry-run (PHASES 2.5).
// [2026-10-30 11:27 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — bằng chứng chỉ thêm, chuỗi băm theo đơn vị, biên nhận (PHASES 2.6).
// [2026-10-30 11:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — MCP cho trợ lý AI: POST /mcp, công cụ sinh từ action, xác nhận trước khi ghi (PHASES 2.11, 2.12).
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 09:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — chính sách kế toán có phiên bản + ngày hiệu lực (ADR-0009).
// [2026-10-30 10:11 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — gói định khoản cài / xem trước / gỡ: bảng config_packs, cài = phát hành một bản chính sách (ADR-0009 Q-5).
// [2026-10-31 08:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — ledger.query (PHASES 3.7, S012-2): kiểu khung nhìn chỉ đọc bizcity_read.ledger_* (migration 0043).
// [2026-10-31 11:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-007 — data.read-views (PHASES 2.4): kiểu tám khung nhìn danh mục bizcity_read.* (migration 0044).
// [2026-11-01 12:16 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — documents.* (PHASES 2.7): kiểu document_versions / document_links / document_attachments (migration 0045).
// [2026-11-01 12:47 AM Johnny Chu - Chu Hoàng Anh] PHASE-010 — document_attachments.storage_root, legacy_ref, sha256 null (0046).
// [2026-11-01 03:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — document_signatures.doc_ref, event_id null (0048, documents.signatures).
// [2026-11-01 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/db/types.ts sang packages/platform (@bizcity/platform, D010-7 chặng 2); import tương đối viết lại theo chỗ mới
// [2026-11-02 10:43 AM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.14 (ADR-0011 mức 2): app_installations + api_keys.app_key (migration 0050)
// [2026-11-02 03:28 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — migration app ngoài tiến trình đổi số 0050 → 0051
// [2026-11-02 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.13: module_registry, tenant_modules, event_deliveries.status 'skipped' (0052)
// [2026-11-02 04:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.10: schema_migrations.module (0053)
// [2026-11-02 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-021 — W2: intake_inbox (0054)
// [2026-11-08 05:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-4: đổi số migration 0083 → 0085 khi gộp main (0083 thuộc S030-48, 0084 thuộc PHASE-031 W2c — so-tiep-theo kiem)
/**
 * Khai báo kiểu cho từng bảng — Kysely dùng để kiểm tra câu truy vấn lúc biên dịch.
 *
 * Khi thêm cột/bảng trong migrations/*.sql, PHẢI cập nhật file này cho khớp.
 * Quy ước:
 *   Generated<T>  cột có giá trị mặc định ở database (không bắt buộc khi insert)
 *   numeric       PostgreSQL trả về chuỗi (để không mất chính xác) → khai báo string,
 *                 đổi sang number ở tầng repository bằng toNumber().
 */
import type { ColumnType, Generated, Insertable, Selectable } from 'kysely';

type Timestamp = ColumnType<Date, Date | string, Date | string>;
/** Thời điểm có giá trị mặc định (now()) — không bắt buộc khi insert. */
type TimestampDefault = ColumnType<Date, Date | string | undefined, Date | string>;
type DateOnly = ColumnType<string, string, string>;
type Numeric = ColumnType<string, number | string, number | string>;
/** Cột jsonb: đọc ra object, ghi vào bằng chuỗi JSON (JSON.stringify). */
type Json<T = Record<string, unknown>> = ColumnType<T, string, string>;
/** Cột jsonb có giá trị mặc định. */
type JsonDefault<T = Record<string, unknown>> = ColumnType<T, string | undefined, string>;
/** Cột jsonb cho phép NULL. */
type JsonNullable<T = Record<string, unknown>> = ColumnType<T | null, string | null, string | null>;

export interface TenantsTable {
  id: Generated<string>;
  code: string;
  name: string;
  tax_code: string | null;
  address: string | null;
  phone: string | null;
  settings: JsonDefault;
  is_active: Generated<boolean>;
  created_at: TimestampDefault;
}

export interface UsersTable {
  id: Generated<string>;
  tenant_id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: string;
  is_active: Generated<boolean>;
  last_login_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  /** Số phiên bản phiên đăng nhập (0031): vé mang số khác bị từ chối. */
  session_version: Generated<number>;
  created_at: TimestampDefault;
}

export interface ApiKeysTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  key_prefix: string;
  key_hash: string;
  scopes: Generated<string[]>;
  last_used_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  revoked_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  created_at: TimestampDefault;
  /** Khoá của app ngoài tiến trình (0051): quyền theo app_installations. NULL = khoá tích hợp thường. */
  app_key: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Bể chờ đầu vào (0054, ADR-0014): chứng từ bị cửa nạp từ chối. */
export interface IntakeInboxTable {
  id: Generated<string>;
  tenant_id: string;
  received_at: TimestampDefault;
  last_seen_at: TimestampDefault;
  channel: 'api' | 'batch' | 'submit' | 'app' | 'connector' | 'mcp' | 'trial';
  source_system: ColumnType<string | null, string | null | undefined, string | null>;
  actor: string;
  app_key: ColumnType<string | null, string | null | undefined, string | null>;
  doc_key: ColumnType<string | null, string | null | undefined, string | null>;
  doc_type: ColumnType<string | null, string | null | undefined, string | null>;
  version: ColumnType<number | null, number | null | undefined, number | null>;
  payload_raw: unknown;
  payload_hash: string;
  payload_bytes: number;
  patches: Generated<unknown>;
  findings: Generated<unknown>;
  score: number;
  door_error: ColumnType<unknown | null, unknown | null | undefined, unknown | null>;
  attempt_no: Generated<number>;
  status: Generated<'open' | 'trial' | 'resubmitted' | 'fixed_at_source' | 'accepted' | 'dismissed'>;
  event_id: ColumnType<string | null, string | null | undefined, string | null>;
  accepted_codes: Generated<string[]>;
  resolved_by: ColumnType<string | null, string | null | undefined, string | null>;
  resolved_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  resolution_note: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Module / add-in đã cài vào bản cài (0052, ADR-0011 D1, D2). Cấp bản cài, không tenant_id. */
export interface ModuleRegistryTable {
  key: string;
  kind: 'module' | 'addin';
  version: string;
  source: Generated<'bundled' | 'local'>;
  build_hash: string;
  status: Generated<'installed' | 'active' | 'disabled'>;
  installed_at: TimestampDefault;
  updated_at: TimestampDefault;
  history: Generated<unknown>;
  last_load_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  last_load_result: ColumnType<'loaded' | 'skipped_status' | 'skipped_hash' | 'skipped_missing' | null, string | null | undefined, string | null>;
  last_load_hash: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Bật / tắt module theo đơn vị (0052). Không có dòng = bật. */
export interface TenantModulesTable {
  tenant_id: string;
  module_key: string;
  enabled: boolean;
  changed_at: TimestampDefault;
  changed_by: string;
  reason: ColumnType<string | null, string | null | undefined, string | null>;
}

/** App ngoài tiến trình đã kết nối với đơn vị (0051, ADR-0011 mức 2). */
export interface AppInstallationsTable {
  tenant_id: string;
  app_key: string;
  app_version: string;
  status: Generated<"active" | "disabled">;
  permissions: Generated<string[]>;
  events: Generated<string[]>;
  webhook_salt: string;
  installed_by: string;
  installed_at: TimestampDefault;
  updated_by: ColumnType<string | null, string | null | undefined, string | null>;
  updated_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
}

// [2026-11-23 08:30 AM Johnny Chu - Chu Hoàng Anh] OKT-SET-1 — ADR-0037: khoá cài đặt open-pos (migration 0180)
export interface PosInstallationsTable {
  id: Generated<string>;
  /** Tenant chủ (người tạo khoá). */
  tenant_id: string;
  code: string;
  name: string;
  site_url: Generated<string>;
  key_prefix: string;
  key_hash: string;
  scopes: Generated<string[]>;
  status: Generated<"active" | "revoked">;
  created_by: string;
  created_at: TimestampDefault;
  revoked_by: ColumnType<string | null, string | null | undefined, string | null>;
  revoked_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  last_seen_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
}

export interface PosInstallationBlogsTable {
  installation_id: string;
  blog_id: number;
  owner_tenant_id: string;
  blog_name: Generated<string>;
  blog_url: Generated<string>;
  tenant_id: ColumnType<string | null, string | null | undefined, string | null>;
  status: Generated<"pending" | "active" | "revoked">;
  link_code_hash: ColumnType<string | null, string | null | undefined, string | null>;
  link_code_expires_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  linked_by: ColumnType<string | null, string | null | undefined, string | null>;
  linked_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  last_ping_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  last_ping_ms: ColumnType<number | null, number | null | undefined, number | null>;
  bridge_version: Generated<string>;
  queue_groups: ColumnType<number | null, number | null | undefined, number | null>;
  pending_docs: ColumnType<number | null, number | null | undefined, number | null>;
  created_at: TimestampDefault;
}

export interface PosConnectionsTable {
  tenant_id: string;
  blog_id: number;
  blog_name: Generated<string>;
  blog_url: Generated<string>;
  bridge_version: Generated<string>;
  last_ping_at: TimestampDefault;
  last_ping_ms: ColumnType<number | null, number | null | undefined, number | null>;
  queue_groups: ColumnType<number | null, number | null | undefined, number | null>;
  pending_docs: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface AccountingUnitsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
}

export interface BranchesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  accounting_unit_id: string | null;
  address: string | null;
  external_ref: string | null;
  is_active: Generated<boolean>;
  created_at: TimestampDefault;
  department_code: string | null;
  note: Generated<string>;
  company_name: Generated<string>;
  tax_code: Generated<string>;
  phone: Generated<string>;
  fax: Generated<string>;
  /** Shop: chi nhánh cha. */
  parent_id: ColumnType<string | null, string | null | undefined, string | null>;
  /** branch = chi nhánh cha (kho tổng), shop = cửa hàng con, '' = chưa xếp. */
  level: Generated<string>;
  /** Định danh bất biến cn_<ULID> (0121). */
  uid: Generated<string>;
}

/** Kho của từng chi nhánh (DM12). */
export interface WarehousesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  branch_id: string;
  name: Generated<string>;
  address: Generated<string>;
  is_active: Generated<boolean>;
  is_default: Generated<boolean>;
  is_promo: Generated<boolean>;
  account: Generated<string>;
  note: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
  /** MST kê khai riêng của kho, hiện hành (0121); thường trống = theo chi nhánh / tỉnh. */
  tax_id: Generated<string>;
  /** Định danh bất biến kho_<ULID> (0121). */
  uid: Generated<string>;
  /** Loại kho (warehouse_types.code, 0128). */
  type_code: Generated<string>;
}

/** Loại kho (0128). */
export interface WarehouseTypesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  purpose: Generated<string>;
  can_sell: Generated<boolean>;
  owned: Generated<boolean>;
  track_expiry: Generated<boolean>;
  account_prefix: Generated<string>;
  is_system: Generated<boolean>;
  is_active: Generated<boolean>;
  sort_order: Generated<number>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
  /** Thùng rác (0133): thời điểm, người chuyển vào; NULL = đang dùng. */
  deleted_at: Date | null;
  deleted_by: Generated<string>;
}
/** Nghiệp vụ → loại kho được dùng theo thứ tự ưu tiên (0128). */
export interface WarehouseTypeOpsTable {
  tenant_id: string;
  op: string;
  type_codes: ColumnType<string[], string[], string[]>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface AuditLogsTable {
  id: Generated<string>;
  tenant_id: string;
  actor: string;
  action: string;
  object_type: string;
  object_id: string | null;
  before_data: JsonNullable;
  after_data: JsonNullable;
  created_at: TimestampDefault;
  // Bằng chứng (migration 0036, bizcity_evidence@1 §5). chain_seq / prev_hash / hash do trigger audit_log_chain điền.
  actor_kind: Generated<'user' | 'apikey' | 'ai' | 'system'>;
  actor_via: ColumnType<string | null, string | null | undefined, never>;
  on_behalf_of: ColumnType<string | null, string | null | undefined, never>;
  module_id: ColumnType<string | null, string | null | undefined, never>;
  module_version: ColumnType<string | null, string | null | undefined, never>;
  subject: ColumnType<string | null, string | null | undefined, never>;
  request_id: ColumnType<string | null, string | null | undefined, never>;
  correlation_id: ColumnType<string | null, string | null | undefined, never>;
  idempotency_key: ColumnType<string | null, string | null | undefined, never>;
  input_hash: ColumnType<string | null, string | null | undefined, never>;
  result_ok: Generated<boolean>;
  result_code: ColumnType<string | null, string | null | undefined, never>;
  dry_run: Generated<boolean>;
  chain_seq: ColumnType<string | null, never, never>;
  prev_hash: ColumnType<string | null, never, never>;
  hash: ColumnType<string | null, never, never>;
  // [2026-11-01 04:13 PM Johnny Chu - Chu Hoàng Anh] ADR-0010 — OpenTelemetry từ lõi (PHASE-018 W5): span ở khớp nối Platform + cổng Kernel, lọc thuộc tính, traceparent qua outbox
  /** Mã trace OpenTelemetry của yêu cầu (migration 0047): nối bằng chứng ↔ trace ↔ log. Quan sát, không vào chuỗi băm. */
  trace_id: ColumnType<string | null, string | null | undefined, never>;
}

/** Idempotency của action ghi (migration 0035, bizcity_action@1 §8). */
export interface ActionRequestsTable {
  id: Generated<string>;
  tenant_id: string;
  action_id: string;
  idem_key: string;
  request_hash: string;
  status_code: Generated<number>;
  response: JsonNullable<unknown>;
  actor: string;
  created_at: TimestampDefault;
}

/** Sự kiện miền (migration 0039, bizcity_event@1): outbox ghi cùng giao dịch; chỉ thêm. */
export interface EventOutboxTable {
  id: string;
  seq: Generated<string>;
  tenant_id: string;
  type: string;
  version: Generated<number>;
  subject: string;
  source_module: string;
  actor_kind: 'user' | 'apikey' | 'ai' | 'system';
  actor_id: string;
  correlation_id: string | null;
  causation_id: string | null;
  dedupe_key: string | null;
  data: JsonDefault<unknown>;
  occurred_at: TimestampDefault;
  /** W3C traceparent của span phát (migration 0047): span giao nối (link) về đây — lần ngược từ subscriber lỗi về yêu cầu gốc. */
  trace_parent: ColumnType<string | null, string | null | undefined, never>;
}

/** Giao sự kiện cho từng subscriber (migration 0039). */
export interface EventDeliveriesTable {
  tenant_id: string;
  consumer: string;
  event_id: string;
  status: ColumnType<'pending' | 'done' | 'dead' | 'skipped', 'pending' | 'done' | 'dead' | 'skipped' | undefined, 'pending' | 'done' | 'dead' | 'skipped'>;
  attempts: Generated<number>;
  next_at: TimestampDefault;
  last_error: string | null;
  done_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  /** 0161: thời điểm subscriber đã xử lý (dấu chống xử lý lặp, thay event_consumptions). */
  consumed_at: Timestamp | null;
}

/** Token xác nhận trước khi ghi qua MCP (migration 0037, bizcity_mcp@1 STD-MCP-4). */
export interface McpConfirmTokensTable {
  jti: string;
  tenant_id: string;
  tool: string;
  actor: string;
  args_hash: string;
  expires_at: ColumnType<Date, Date | string, Date | string>;
  used_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  idempotency_key: string | null;
  created_at: TimestampDefault;
}

// [2026-11-17 10:20 AM kiennt] NT-DM-001 — tên tiếng Anh tài khoản lưu lại khi bỏ cột accounts.name_en (0147, D023-9) (đóng góp)
export interface AccountsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  /** Diễn giải (0101): ghi chú cách dùng, không ảnh hưởng ghi sổ. */
  description: Generated<string>;
  parent_code: string | null;
  level: Generated<number>;
  normal_side: Generated<string>;
  is_posting: Generated<boolean>;
  track_partner: Generated<boolean>;
  track_cost_item: Generated<boolean>;
  track_department: Generated<boolean>;
  track_contract: Generated<boolean>;
  track_employee: Generated<boolean>;
  track_case: Generated<boolean>;
  track_project: Generated<boolean>;
  track_capital_source: Generated<boolean>;
  track_cash_item: Generated<boolean>;
  track_cashflow: Generated<boolean>;
  is_foreign_currency: Generated<boolean>;
  track_product: Generated<boolean>;
  track_internal_debt: Generated<boolean>;
  is_vat: Generated<boolean>;
  is_debt: Generated<boolean>;
  is_loan: Generated<boolean>;
  always_increase: Generated<boolean>;
  is_ledger: Generated<boolean>;
  is_cost: Generated<boolean>;
  is_active: Generated<boolean>;
  created_at: TimestampDefault;
}

export interface FiscalPeriodsTable {
  id: Generated<string>;
  tenant_id: string;
  year: number;
  month: number;
  start_date: DateOnly;
  end_date: DateOnly;
}

export interface CashPlansTable {
  id: Generated<string>;
  tenant_id: string;
  period: string;
  branch_id: string | null;
  direction: string;
  cost_item_code: string | null;
  partner_id: string | null;
  due_date: DateOnly | null;
  description: Generated<string>;
  amount: Numeric;
  source: Generated<string>;
  source_ref: string | null;
  updated_by: string;
  updated_at: TimestampDefault;
}

export interface CostNormsTable {
  id: Generated<string>;
  tenant_id: string;
  period: string;
  branch_id: string | null;
  department_code: string | null;
  cost_item_code: string;
  amount: Numeric;
  note: Generated<string>;
  updated_by: string;
  updated_at: TimestampDefault;
}

export interface DocumentSignaturesTable {
  id: Generated<string>;
  tenant_id: string;
  /** Phiếu kế toán; NULL khi ký chứng từ module (doc_ref) — 0048. */
  event_id: string | null;
  /** Chứng từ module <module>.<loại>:<id>; NULL khi ký phiếu kế toán — 0048. */
  doc_ref: string | null;
  version: number;
  role: string;
  signer: string;
  signer_name: string;
  signed_at: TimestampDefault;
  revoked_at: Date | null;
  revoked_by: string | null;
}

export interface AuthorityInvoicesTable {
  id: Generated<string>;
  tenant_id: string;
  direction: string;
  seller_tax_code: Generated<string>;
  seller_name: Generated<string>;
  buyer_tax_code: Generated<string>;
  buyer_name: Generated<string>;
  invoice_form: Generated<string>;
  invoice_serial: string;
  invoice_no: string;
  invoice_date: DateOnly;
  total_before_tax: Numeric;
  total_tax: Numeric;
  total_amount: Numeric;
  status_text: Generated<string>;
  status: Generated<string>;
  check_result: Generated<string>;
  source: string;
  file_name: Generated<string>;
  reference_doc_key: string | null;
  imported_by: string;
  imported_at: TimestampDefault;
}

export interface RiskyTaxpayersTable {
  id: Generated<string>;
  tenant_id: string;
  tax_code: string;
  name: Generated<string>;
  risk: string;
  effective_date: DateOnly | null;
  source: Generated<string>;
  note: Generated<string>;
  updated_by: string;
  updated_at: TimestampDefault;
}

export interface PeriodLockEventsTable {
  id: Generated<string>;
  tenant_id: string;
  period_id: string;
  branch_id: string | null;
  doc_type: string;
  action: 'lock' | 'unlock';
  reason: string | null;
  actor: string;
  actor_name: string;
  created_at: TimestampDefault;
}

export interface PeriodLocksTable {
  id: Generated<string>;
  tenant_id: string;
  period_id: string;
  branch_id: string | null;
  doc_type: Generated<string>;
  locked_by: string;
  locked_at: TimestampDefault;
}

export interface PartnersTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: Generated<string>;
  kind: Generated<string>;
  tax_code: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
  group_code: string | null;
  is_active: Generated<boolean>;
  payment_term_days: number | null;
  credit_limit: ColumnType<string | null, number | string | null | undefined, number | string | null>;
  note: Generated<string>;
  contact_name: Generated<string>;
  bank_account_no: Generated<string>;
  bank_account_holder: Generated<string>;
  bank_name: Generated<string>;
  max_open_docs: number | null;
  mobile: Generated<string>;
  fax: Generated<string>;
  website: Generated<string>;
  position: Generated<string>;
  company_name: Generated<string>;
  company_address: Generated<string>;
  short_name: Generated<string>;
  manager_code: string | null;
  branch_code: string | null;
  created_by: Generated<string>;
  birth_date: DateOnly | null;
  gender: Generated<string>;
  alias: Generated<string>;
  is_prospect: Generated<boolean>;
  customer_type: Generated<string>;
  also_kinds: Generated<string[]>;
  /** Định danh bất biến dt_<ULID> (0132). */
  uid: Generated<string>;
  /** Đơn vị cha (partners.uid), trống = gốc (0132). */
  parent_uid: string | null;
}

export interface PartnerGroupsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  parent_code: string | null;
  kind: Generated<string>;
  note: Generated<string>;
  is_active: Generated<boolean>;
}

export interface TaxCodesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  rate: Numeric;
  direction: string;
  account_code: string | null;
  report_group: string;
  is_active: Generated<boolean>;
  // [2026-11-19 kiennt] NT-DM-012 — loại thuế cố định: hiệu lực, mã cũ (đóng góp)
  valid_from: string | null;
  valid_to: string | null;
  legal_basis: string | null;
  is_legacy: Generated<boolean>;
  replaced_by: string | null;
}

export interface ProductPostingGroupsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  inventory_account: string;
  cogs_account: string;
  revenue_account: string;
  discount_account: string | null;
  sales_return_account: string;
  is_default: Generated<boolean>;
}

export interface ProductsTable {
  id: Generated<string>;
  tenant_id: string;
  sku: string;
  // [2026-11-05 02:05 PM Nguyễn Văn Thủy] PHASE-026 — S026-19: định danh trên dòng danh mục, do trigger cấp, 0070 (đóng góp)
  item_id: Generated<string | null>;
  name: Generated<string>;
  unit: Generated<string>;
  posting_group_code: string | null;
  tax_out_code: string | null;
  tax_in_code: string | null;
  updated_at: TimestampDefault;
  brand_code: string | null;
  industry_code: string | null;
  group_code: string | null;
  type_code: string | null;
  is_active: Generated<boolean>;
  source_system: Generated<string>;
  note: Generated<string>;
  excise_rate: string | null;
  barcode: Generated<string>;
  image_url: Generated<string>;
  description: Generated<string>;
  weight_kg: string | null;
  origin: Generated<string>;
  is_main: Generated<boolean>;
  is_under_24m: Generated<boolean>;
  no_sale: Generated<boolean>;
  export_adjust: Generated<boolean>;
  is_kct: Generated<boolean>;
  track_identifier: Generated<boolean>;
  /** Mã hàng cha (họ mã 1 cấp). */
  parent_sku: string | null;
  parent_manual: Generated<boolean>;
  // [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28: mặt hàng nháp (0061)
  /** Nháp: khai báo còn lỗi chặn Gate A — chưa dùng được trên chứng từ (IN-ITEM-009). */
  is_draft: Generated<boolean>;
  /** Mã lỗi chặn khiến còn nháp (ITEM-BLOCK-*). */
  draft_codes: Generated<string[]>;
  /** Lúc thêm mặt hàng (0063). */
  created_by: Generated<string>;
  /** Người sửa lần cuối (0120). */
  updated_by: Generated<string>;
  created_at: TimestampDefault;
  // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng (0194): cả 3 cùng có hoặc cùng trống (đóng góp)
  shelf_life_value: number | null;
  shelf_life_unit: string | null;
  shelf_life_basis: string | null;
}

export interface ProductUnitsTable {
  id: Generated<string>;
  tenant_id: string;
  sku: string;
  unit: string;
  ratio: Generated<string>;
  is_default: Generated<boolean>;
  is_purchase_default: Generated<boolean>;
  weight_kg: string | null;
  note: Generated<string>;
  updated_at: TimestampDefault;
  /** Định danh mặt hàng (0066, B2b); mã là ảnh chụp tại ngày. */
  item_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface UnitNamesTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  note: Generated<string>;
  source: Generated<string>;
  is_active: Generated<boolean>;
  created_by: Generated<string>;
  updated_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

// [2026-11-12 12:00 AM Nguyễn Văn Thủy] thẻ hướng dẫn (0113) (đóng góp)
export interface HelpCardsTable {
  id: Generated<string>;
  tenant_id: string;
  title: Generated<string>;
  body: Generated<string>;
  format: Generated<string>;
  source_key: Generated<string>;
  created_by: Generated<string>;
  updated_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}
export interface HelpPlacesTable {
  tenant_id: string;
  place_key: string;
  label: Generated<string>;
  card_id: string | null;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

/** Hoá đơn đầu vào của NCC (0030). */
export interface SupplierInvoicesTable {
  id: Generated<string>;
  tenant_id: string;
  partner_code: string;
  invoice_form: Generated<string>;
  invoice_series: Generated<string>;
  invoice_no: string;
  invoice_date: ColumnType<string | null, string | null | undefined, string | null>;
  seller_tax_code: Generated<string>;
  seller_name: Generated<string>;
  buyer_tax_code: Generated<string>;
  total_before_tax: ColumnType<string, string | number | undefined, string | number>;
  total_discount: ColumnType<string, string | number | undefined, string | number>;
  total_tax: ColumnType<string, string | number | undefined, string | number>;
  total: ColumnType<string, string | number | undefined, string | number>;
  source: Generated<string>;
  status: Generated<string>;
  data: ColumnType<unknown, string | undefined, string>;
  note: Generated<string>;
  created_by: Generated<string>;
  updated_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
  cancelled_by: ColumnType<string | null, string | null | undefined, string | null>;
  cancelled_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  cancel_reason: ColumnType<string | null, string | null | undefined, string | null>;
}
/** Dòng hàng hoá đơn NCC (0030). */
export interface SupplierInvoiceLinesTable {
  id: Generated<string>;
  tenant_id: string;
  invoice_id: string;
  line_no: number;
  ncc_sku: Generated<string>;
  ncc_name: Generated<string>;
  ncc_unit: Generated<string>;
  qty: ColumnType<string, string | number | undefined, string | number>;
  price: ColumnType<string, string | number | undefined, string | number>;
  discount_amount: ColumnType<string, string | number | undefined, string | number>;
  amount: ColumnType<string, string | number | undefined, string | number>;
  tax_rate: ColumnType<string | null, string | number | null | undefined, string | number | null>;
  tax_amount: ColumnType<string, string | number | undefined, string | number>;
  is_gift: Generated<boolean>;
  sku: ColumnType<string | null, string | null | undefined, string | null>;
  unit: ColumnType<string | null, string | null | undefined, string | null>;
  match_source: Generated<string>;
  data: ColumnType<unknown, string | undefined, string>;
}
/** Nhận diện mã hàng NCC — dữ liệu học (0030). */
export interface SupplierItemAliasesTable {
  id: Generated<string>;
  tenant_id: string;
  partner_code: string;
  ncc_sku: Generated<string>;
  ncc_name: Generated<string>;
  ncc_name_key: Generated<string>;
  ncc_unit: Generated<string>;
  sku: string;
  unit: string;
  hits: Generated<number>;
  source: Generated<string>;
  last_seen_at: TimestampDefault;
  created_by: Generated<string>;
  updated_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}
export interface SupplierProductsTable {
  id: Generated<string>;
  tenant_id: string;
  partner_code: string | null;
  sku: string;
  unit: string;
  is_default_unit: Generated<boolean>;
  ncc_sku: Generated<string>;
  price: ColumnType<string | null, string | null | undefined, string | null>;
  price_includes_vat: Generated<boolean>;
  warn_pct: Generated<string>;
  valid_from: ColumnType<string | null, string | null | undefined, string | null>;
  valid_to: ColumnType<string | null, string | null | undefined, string | null>;
  note: Generated<string>;
  is_active: Generated<boolean>;
  is_demo: Generated<boolean>;
  created_by: Generated<string>;
  updated_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
  /** Tên hàng bên NCC. */
  ncc_name: Generated<string>;
  /** 0163: thuộc hợp đồng mua (mã Danh mục hợp đồng), rỗng = không theo hợp đồng. */
  contract_code: Generated<string>;
  /** [2026-11-30 09:00 AM Nguyễn Văn Thủy] HD — 0193: đơn vị khai giá; rỗng = Công ty (đóng góp) */
  branch_code: Generated<string>;
  /** [2026-12-01 09:02 AM kiennt] NT-MH-032 — 0195: thuế suất của dòng giá mua; rỗng = theo thuế của mặt hàng (đóng góp) */
  tax_code: Generated<string>;
}

/** Tồn max / min theo chi nhánh – kho – mã (0020). */
export interface StockLevelsTable {
  id: Generated<string>;
  tenant_id: string;
  branch_code: string;
  warehouse_code: Generated<string>;
  sku: string;
  max_qty: ColumnType<string, string | number, string | number>;
  min_qty: ColumnType<string, string | number | undefined, string | number>;
  source: Generated<string>;
  note: Generated<string>;
  updated_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface PrintTemplateSettingsTable {
  id: Generated<string>;
  tenant_id: string;
  template_code: string;
  scope: string;
  scope_ref: Generated<string>;
  is_enabled: Generated<boolean>;
  is_default: Generated<boolean>;
  overrides: ColumnType<Record<string, unknown>, string | undefined, string>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

// [2026-11-11 12:00 AM Nguyễn Văn Thủy] HS — 0103 hồ sơ in (đóng góp)
export interface PrintProfilesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_code: Generated<string>;
  profile: ColumnType<Record<string, unknown>, string | undefined, string>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface StockSkuSettingsTable {
  tenant_id: string;
  sku: string;
  window_days: number | null;
  cover_days: ColumnType<string | null, string | number | null | undefined, string | number | null>;
  transfer_mode: Generated<string>;
  note: Generated<string>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface StockMaxRequestsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  kind: Generated<string>;
  branch_code: string;
  parent_code: Generated<string>;
  status: Generated<string>;
  title: Generated<string>;
  note: Generated<string>;
  source: Generated<string>;
  data: ColumnType<unknown, string, string>;
  created_by: Generated<string>;
  approved_by: Generated<string>;
  approved_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface OrderFormulasTable {
  tenant_id: string;
  branch_code: string;
  config: ColumnType<unknown, string, string>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface TransferRequestsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  from_branch: string;
  from_warehouse: Generated<string>;
  to_branch: string;
  to_warehouse: Generated<string>;
  status: Generated<string>;
  note: Generated<string>;
  data: ColumnType<unknown, string, string>;
  created_by: Generated<string>;
  done_by: Generated<string>;
  done_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface PriceListsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: Generated<string>;
  is_company: Generated<boolean>;
  is_active: Generated<boolean>;
  note: Generated<string>;
  updated_at: TimestampDefault;
}

export interface PriceListBranchesTable {
  tenant_id: string;
  branch_code: string;
  price_list_code: string;
  updated_at: TimestampDefault;
}

export interface ProductPricesTable {
  id: Generated<string>;
  tenant_id: string;
  price_list_code: string;
  sku: string;
  unit: string;
  price: string | null;
  is_default_unit: Generated<boolean>;
  note: Generated<string>;
  updated_at: TimestampDefault;
  /** Định danh mặt hàng (0066, B2b); mã là ảnh chụp tại ngày. */
  item_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface ItemClassesTable {
  id: Generated<string>;
  tenant_id: string;
  kind: string;
  code: string;
  name: string;
  parent_code: string | null;
  is_active: Generated<boolean>;
  sku_code: Generated<string>;
  updated_at: TimestampDefault;
  created_by: Generated<string>;
  created_at: Generated<Date | null>;
  updated_by: Generated<string>;
  /** Tên nhóm đầy đủ (0118). */
  full_name: Generated<string>;
  /** Ghi chú (0119). */
  note: Generated<string>;
}
/** Lịch sử thêm / sửa nhóm hàng (0116). */
/** Phiên bản MST theo ngày hiệu lực của kho / chi nhánh / nút cơ cấu (0121). valid_to loại trừ. */
export interface TaxIdVersionsTable {
  id: Generated<string>;
  tenant_id: string;
  scope: 'warehouse' | 'branch' | 'org_unit';
  ref_id: string;
  tax_id: Generated<string>;
  valid_from: ColumnType<Date, Date | string, Date | string>;
  valid_to: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  changed_by: Generated<string>;
  changed_at: TimestampDefault;
}
/** Phiên bản cơ cấu (0121): branch_org / branch_parent / org_parent. */
export interface OrgLinkVersionsTable {
  id: Generated<string>;
  tenant_id: string;
  scope: 'branch_org' | 'branch_parent' | 'org_parent';
  ref_id: string;
  parent_id: string | null;
  valid_from: ColumnType<Date, Date | string, Date | string>;
  valid_to: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  changed_by: Generated<string>;
  changed_at: TimestampDefault;
}
/** Mục đích xuất (0140): phiếu xuất kho không bán / điều chỉnh kho → TK đối ứng. */
export interface StockPurposesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  /** increase | decrease | both */
  direction: Generated<string>;
  account_code: string;
  is_active: Generated<boolean>;
  sort_order: Generated<number>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface PostingReasonsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  kind: string;
  counter_account: string | null;
  revenue_account: string | null;
  expense_account: string | null;
  cashflow_code: string | null;
  flags: JsonDefault;
  is_active: Generated<boolean>;
  // [2026-11-02 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.15: cặp tài khoản của lý do journal (0058)
  /** Lý do journal: tài khoản Nợ / Có của mỗi dòng manual_journal (0058); loại khác NULL. */
  debit_account: string | null;
  credit_account: string | null;
}

export interface PaymentMethodsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  account_code: string;
  bank_account_code: string | null;
  is_receivable: Generated<boolean>;
  is_active: Generated<boolean>;
  note: Generated<string>;
  sort_order: number | null;
  discount_rate: string | null;
  partner_code: string | null;
}

export interface BankAccountsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  bank_name: string;
  bank_branch: Generated<string>;
  account_no: string;
  holder: Generated<string>;
  account_code: string;
  branch_code: string | null;
  currency: Generated<string>;
  note: Generated<string>;
  is_active: Generated<boolean>;
  bank_address: Generated<string>;
  bank_phone: Generated<string>;
  contact: Generated<string>;
}

export interface PostingDefaultsTable {
  tenant_id: string;
  key: string;
  account_code: string;
}

/** Chính sách kế toán có phiên bản (migration 0040, ADR-0009). Chỉ thêm. */
export interface PostingPolicyVersionsTable {
  tenant_id: string;
  version: number;
  effective_from: ColumnType<string, string, string>;
  kind: 'initial' | 'amend' | 'publish';
  snapshot: Json<unknown>;
  hash: string;
  note: Generated<string>;
  created_by: string;
  created_at: TimestampDefault;
}

/** Hồ sơ kế toán của đơn vị có phiên bản (migration 0054, ADR-0013). Chỉ thêm. */
export interface AccountingProfilesTable {
  tenant_id: string;
  version: number;
  effective_from: ColumnType<string, string, string>;
  fiscal_year_start_month: number;
  regime: 'vn-tt200-2014' | 'vn-tt99-2025' | 'vn-tt133-2016' | 'vn-tt152-2025';
  entity_type: 'enterprise' | 'sme' | 'micro' | 'household';
  note: string;
  created_by: string;
  created_at: TimestampDefault;
}

/** Lượt duyệt / thu hồi rulepack tại bản cài (migration 0056, ADR-0016). Chỉ thêm. */
export interface RulepackApprovalsTable {
  id: Generated<string>;
  tenant_id: string;
  rulepack_id: string;
  rulepack_version: string;
  rulepack_hash: string;
  action: 'approve' | 'revoke';
  accounting_reviewer: string | null;
  tax_reviewer: string | null;
  note: string;
  actor: string;
  created_at: TimestampDefault;
}

// [2026-11-02 10:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W4 (G4): thông báo trong ứng dụng (0060)
/** Thông báo trong ứng dụng (migration 0060, notify.inapp). */
export interface NotificationsTable {
  id: Generated<string>;
  tenant_id: string;
  source: string;
  recipient_user_id: string | null;
  audience_permission: string | null;
  title: string;
  body: string | null;
  link: string | null;
  dedupe_key: string | null;
  created_at: TimestampDefault;
}
export interface NotificationReadsTable {
  notification_id: string;
  user_id: string;
  tenant_id: string;
  read_at: TimestampDefault;
}

/** Gói định khoản đã cài (migration 0042, bizcity_posting_template@1 §5). */
export interface ConfigPacksTable {
  tenant_id: string;
  pack_id: string;
  version: string;
  title: string;
  regime: string;
  status: Generated<'installed' | 'uninstalled'>;
  manifest: Json<unknown>;
  items: JsonDefault<unknown>;
  policy_version: number | null;
  installed_by: string;
  installed_at: TimestampDefault;
  uninstalled_by: string | null;
  uninstalled_at: Date | null;
}

export interface PostingLogTable {
  id: Generated<string>;
  tenant_id: string;
  event_id: string;
  doc_type: string;
  doc_no: string;
  version: number;
  action: 'receive' | 'post' | 'repost' | 'error' | 'cancel' | 'cancel_request' | 'unpost';
  entry_ids: ColumnType<string[], string[] | undefined, string[]>;
  reversed: Generated<number>;
  total: Numeric | null;
  message: string | null;
  actor: string;
  /** Phiên bản chính sách kế toán đã dùng (0040, ADR-0009). */
  policy_version: ColumnType<number | null, number | null | undefined, number | null>;
  created_at: TimestampDefault;
}

export interface AccountingEventsTable {
  id: Generated<string>;
  tenant_id: string;
  source_system: Generated<string>;
  doc_key: string;
  version: Generated<number>;
  doc_type: string;
  branch_id: string;
  doc_no: string;
  doc_date: DateOnly;
  partner_id: string | null;
  invoice_no: string | null;
  total: Numeric;
  payload: Json<unknown>;
  status: Generated<string>;
  error_code: string | null;
  error_message: string | null;
  received_at: TimestampDefault;
  posted_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  created_by: ColumnType<string | null, string | null | undefined, string | null>;
  posted_version: ColumnType<number | null, number | null | undefined, number | null>;
  cancel_requested_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  cancel_reason: string | null;
}

export interface AccountingEventVersionsTable {
  id: Generated<string>;
  event_id: string;
  version: number;
  payload: Json<unknown>;
  received_at: Timestamp;
}

export interface LedgerEntriesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  period_id: string;
  entry_no: string;
  doc_type: string;
  event_id: string; // NOT NULL từ 0077 (R-LEDGER-12, S030-41b)
  event_version: number | null;
  doc_no: string;
  invoice_no: string | null;
  doc_date: DateOnly;
  posting_date: DateOnly;
  reason_code: string | null;
  partner_id: string | null;
  description: Generated<string>;
  total: Numeric;
  status: Generated<string>;
  reverses_entry_id: string | null;
  content_hash: string | null;
  /** Mã băm phần số liệu (migration 0062). */
  body_hash: ColumnType<string | null, string | null | undefined, string | null>;
  /** Tên đối tượng tại NGÀY CHỨNG TỪ lúc ghi + bản thuộc tính đã dùng (0087): trigger điền, không đổi về sau. */
  partner_name: ColumnType<string | null, string | null | undefined, never>;
  partner_attr_id: ColumnType<string | null, string | null | undefined, never>;
  /** Phiên bản chính sách kế toán bút toán được dựng theo (0040, ADR-0009). */
  policy_version: ColumnType<number | null, number | null | undefined, number | null>;
  is_reversal: Generated<boolean>;
  created_by: string;
  created_at: TimestampDefault;
}

export interface LedgerLinesTable {
  id: Generated<string>;
  entry_id: string;
  tenant_id: string;
  branch_id: string;
  posting_date: DateOnly;
  line_no: number;
  pair_no: number;
  account_code: string;
  debit: Numeric;
  credit: Numeric;
  partner_id: string | null;
  tax_code: string | null;
  part: string;
  product_sku: string | null;
  product_name: string | null;
  /** Tên đối tượng tại NGÀY CHỨNG TỪ lúc ghi + bản thuộc tính đã dùng (0087): trigger điền, không đổi về sau. */
  partner_name: ColumnType<string | null, string | null | undefined, never>;
  partner_attr_id: ColumnType<string | null, string | null | undefined, never>;
  description: Generated<string>;
  source_line_key: string | null;
  dims: JsonDefault;
  /** Dòng giá vốn chờ tính giá: 'debit' | 'credit' (bên ghi số tiền). Xem migration 0059. */
  cost_fill: ColumnType<string | null, string | null | undefined, string | null>;
  /** Định danh mặt hàng (0066, B2b); mã là ảnh chụp tại ngày. */
  item_id: ColumnType<string | null, string | null | undefined, string | null>;
  /** Định danh chi nhánh / shop cn_… (0121, trigger điền). */
  branch_uid: ColumnType<string | null, string | null | undefined, string | null>;
  /** Định danh kho kho_… (0121); không truyền = kho mặc định của chi nhánh (trigger). */
  warehouse_uid: ColumnType<string | null, string | null | undefined, string | null>;
  /** [2026-11-13 12:00 AM Nguyễn Văn Thủy] Định danh phòng ban pb_… theo dims.department (0130, trigger) (đóng góp) */
  department_uid: ColumnType<string | null, string | null | undefined, string | null>;
  /** Mã kho chụp lúc ghi (0121). */
  warehouse_code: ColumnType<string | null, string | null | undefined, string | null>;
  /** MST tại ngày hạch toán (0121): kho → chi nhánh → … → nút cơ cấu → công ty (trigger). */
  tax_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface LedgerLinksTable {
  id: Generated<string>;
  tenant_id: string;
  entry_id: string;
  target_entry_id: string;
  link_type: string;
  reason: Generated<string>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
}

export interface LedgerBalancesDailyTable {
  tenant_id: string;
  branch_id: string;
  account_code: string;
  posting_date: DateOnly;
  partner_id: string;
  debit: Numeric;
  credit: Numeric;
}

export interface TaxInvoicesTable {
  id: Generated<string>;
  tenant_id: string;
  branch_id: string;
  direction: string;
  event_id: string;
  doc_type: string;
  doc_no: string;
  doc_date: DateOnly;
  invoice_no: string;
  invoice_serial: Generated<string>;
  invoice_form: Generated<string>;
  invoice_date: DateOnly;
  status: Generated<string>;
  partner_id: string | null;
  buyer_name: Generated<string>;
  buyer_tax_code: Generated<string>;
  buyer_address: Generated<string>;
  total_before_tax: Numeric;
  total_tax: Numeric;
  sign: Generated<number>;
  created_at: TimestampDefault;
  declare_date: ColumnType<string | null, string | null | undefined, string | null>;
  deductible: Generated<boolean>;
  payment_ref: Generated<string>;
  /** Cột sinh tự động = kỳ kê khai nếu có, không thì ngày hoá đơn. */
  period_date: ColumnType<string, never, never>;
}

export interface TaxInfoPatchesTable {
  id: Generated<string>;
  tenant_id: string;
  event_id: string;
  invoice: JsonDefault;
  declare_month: ColumnType<string | null, string | null | undefined, string | null>;
  deductible: Generated<boolean>;
  payment_ref: Generated<string>;
  note: Generated<string>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface CashTransferConfirmationsTable {
  id: Generated<string>;
  tenant_id: string;
  event_id: string;
  amount: Numeric;
  to_branch_code: string;
  to_bank_code: Generated<string>;
  note: Generated<string>;
  confirmed_by: Generated<string>;
  confirmed_at: TimestampDefault;
}

export interface TaxInvoiceLinesTable {
  id: Generated<string>;
  tax_invoice_id: string;
  line_no: number;
  sku: Generated<string>;
  name: Generated<string>;
  unit: Generated<string>;
  qty: Numeric;
  amount_before_tax: Numeric;
  tax_code: string;
  tax_rate: Numeric;
  report_group: string;
  tax_amount: Numeric;
}

/** View (migration 0053): dòng hàng chứng từ bán / trả lại đã ghi sổ, đọc từ payload. Chỉ đọc. */
export interface SalesLinesTable {
  id: Generated<string>;
  item_id: string | null;
  tenant_id: string;
  event_id: string;
  branch_id: string;
  partner_id: string | null;
  doc_date: DateOnly;
  sign: number;
  line_no: number;
  sku: Generated<string>;
  name: Generated<string>;
  unit: Generated<string>;
  qty: Numeric;
  unit_price: Numeric;
  amount_before_tax: Numeric;
  discount: Numeric;
  tax_code: Generated<string>;
  tax_amount: Numeric;
  is_gift: Generated<boolean>;
  cost: ColumnType<string | null, number | string | null | undefined, number | string | null>;
}

export interface InventoryMovementsTable {
  id: Generated<string>;
  /** Thuế GTGT / chiết khấu của dòng mua, trả NCC (0153). */
  tax_amount: ColumnType<string, number | undefined, number>;
  discount_amount: ColumnType<string, number | undefined, number>;
  /** MST tại ngày chứng từ (0121, trigger). */
  tax_id: ColumnType<string | null, string | null | undefined, string | null>;
  /** Định danh chi nhánh / shop cn_…, kho kho_… (0121, trigger). */
  branch_uid: ColumnType<string | null, string | null | undefined, string | null>;
  warehouse_uid: ColumnType<string | null, string | null | undefined, string | null>;
  /** Không tính vào đơn giá bình quân (quà KM người tiêu dùng). */
  exclude_cost: Generated<boolean>;
  tenant_id: string;
  event_id: string;
  branch_id: string;
  doc_type: string;
  doc_date: DateOnly;
  line_no: number;
  kind: string;
  sku: string;
  name: Generated<string>;
  unit: Generated<string>;
  warehouse_code: Generated<string>;
  qty: Numeric;
  amount: ColumnType<string | null, number | string | null | undefined, number | string | null>;
  counter_branch_id: string | null;
  reason_code: string | null;
  is_gift: Generated<boolean>;
  priced_at_sale: Generated<boolean>;
  /** Định danh mặt hàng (0066, B2b); mã là ảnh chụp tại ngày. */
  item_id: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface AssetCategoriesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  kind: string;
  asset_account: string | null;
  depreciation_account: string;
  expense_account: string;
  useful_life_months: number | null;
  parent_code: string | null;
  is_active: Generated<boolean>;
}

export interface AssetsTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  kind: string;
  category_id: string | null;
  branch_id: string;
  unit: Generated<string>;
  quantity: ColumnType<string, number | string | undefined, number | string>;
  acquired_date: ColumnType<string | null, string | null | undefined, string | null>;
  start_date: DateOnly;
  original_cost: Numeric;
  useful_life_months: number;
  monthly_amount: ColumnType<string | null, number | string | null | undefined, number | string | null>;
  opening_accumulated: ColumnType<string, number | string | undefined, number | string>;
  opening_as_of: ColumnType<string | null, string | null | undefined, string | null>;
  asset_account: string | null;
  depreciation_account: string;
  expense_account: string;
  cost_item_code: string | null;
  department_code: string | null;
  contract_code: ColumnType<string | null, string | null | undefined, string | null>;
  specs: ColumnType<unknown, string | undefined, string>;
  photo: ColumnType<string | null, string | null | undefined, string | null>;
  tool_group_code: ColumnType<string | null, string | null | undefined, string | null>;
  usage_purpose_code: ColumnType<string | null, string | null | undefined, string | null>;
  depreciable_amount: ColumnType<string | null, number | string | null | undefined, number | string | null>;
  tax_monthly_amount: ColumnType<string | null, number | string | null | undefined, number | string | null>;
  opening_remaining_months: ColumnType<number | null, number | null | undefined, number | null>;
  status: Generated<string>;
  disposed_date: ColumnType<string | null, string | null | undefined, string | null>;
  note: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface AssetDepreciationsTable {
  id: Generated<string>;
  tenant_id: string;
  asset_id: string;
  year: number;
  month: number;
  amount: Numeric;
  covers_from: ColumnType<number | null, number | null | undefined, number | null>;
  event_id: string | null;
  computed_at: TimestampDefault;
}

export interface AssetAllocationsTable {
  id: Generated<string>;
  asset_id: string;
  line_no: number;
  percent: Numeric;
  branch_id: string | null;
  expense_account: string;
  cost_item_code: string | null;
  department_code: string | null;
  contract_code: string | null;
}

export interface AssetEventsTable {
  id: Generated<string>;
  tenant_id: string;
  asset_id: string;
  kind: string;
  event_date: DateOnly;
  doc_no: Generated<string>;
  payload: ColumnType<Record<string, unknown>, string | undefined, string>;
  note: Generated<string>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
}

export interface AssetDepreciationOverridesTable {
  id: Generated<string>;
  asset_id: string;
  year: number;
  month: number;
  amount: Numeric;
  reason: string;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface VatReturnsTable {
  id: Generated<string>;
  tenant_id: string;
  period_kind: string;
  year: number;
  period: number;
  scope: Generated<string>;
  status: Generated<string>;
  values: ColumnType<Record<string, number>, string, string>;
  manual: ColumnType<Record<string, number>, string | undefined, string>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
  revision: Generated<number>;
  supplement: ColumnType<Record<string, unknown> | null, string | null | undefined, string | null>;
  info: ColumnType<Record<string, unknown>, string | undefined, string>;
}

export interface CitReturnsTable {
  id: Generated<string>;
  tenant_id: string;
  year: number;
  status: Generated<string>;
  values: ColumnType<Record<string, number>, string, string>;
  manual: ColumnType<Record<string, number>, string | undefined, string>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface TaxpayerProfilesTable {
  tenant_id: string;
  data: JsonDefault;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface LongTermBalancesTable {
  id: Generated<string>;
  tenant_id: string;
  as_of: DateOnly;
  account_code: string;
  partner_id: string | null;
  amount: Numeric;
  note: Generated<string>;
  updated_at: TimestampDefault;
}

export interface InventoryCostsTable {
  id: Generated<string>;
  tenant_id: string;
  cost_group: Generated<string>;
  year: number;
  month: number;
  sku: string;
  opening_qty: Numeric;
  opening_value: Numeric;
  in_qty: Numeric;
  in_value: Numeric;
  unit_cost: Numeric;
  out_qty: Numeric;
  closing_qty: Numeric;
  closing_value: Numeric;
  /** Tồn cuối phần quà KM người tiêu dùng (giá 0), nằm trong closing_qty. */
  gift_qty: ColumnType<string, number | string | undefined, number | string>;
  computed_at: Generated<Date>;
  /** computed = tính bình quân; import = nhập từ Excel giá vốn tháng (migration 0061). */
  cost_source: Generated<string>;
  /** Định danh mặt hàng (0066, B2b); mã là ảnh chụp tại ngày. */
  item_id: ColumnType<string | null, string | null | undefined, string | null>;
  /** Loại kho tính giá vốn riêng (0155); rỗng = tính chung. */
  wh_type: Generated<string>;
}

/** View (migration 0053): thanh toán của chứng từ bán / trả lại đã ghi sổ, đọc từ payload. Chỉ đọc. */
export interface SalesPaymentsTable {
  id: Generated<string>;
  tenant_id: string;
  event_id: string;
  branch_id: string;
  doc_date: DateOnly;
  sign: number;
  method_code: string;
  amount: Numeric;
}

export interface DimensionsTable {
  id: Generated<string>;
  tenant_id: string;
  kind: string;
  code: string;
  name: string;
  parent_code: string | null;
  note: Generated<string>;
  extra: JsonDefault;
  is_active: Generated<boolean>;
  /** [2026-11-13 12:00 AM Nguyễn Văn Thủy] Định danh bất biến pb_… / dm_… (0130, trigger) (đóng góp) */
  uid: Generated<string>;
}

export interface ContractSchedulesTable {
  id: Generated<string>;
  tenant_id: string;
  contract_code: string;
  seq: number;
  due_date: DateOnly;
  amount: Numeric;
  tax_amount: ColumnType<string, number | string | undefined, number | string>;
  description: Generated<string>;
  status: Generated<string>;
  paid_date: ColumnType<string | null, string | null | undefined, string | null>;
  paid_ref: Generated<string>;
  accepted_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  accepted_by: Generated<string>;
  acceptance_note: Generated<string>;
  recon: ColumnType<unknown, string | null | undefined, string | null>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: phụ lục hợp đồng (0188) (đóng góp)
export interface ContractApplicationsTable {
  id: Generated<string>;
  tenant_id: string;
  contract_code: string;
  branch_code: string;
  allocated_value: ColumnType<string | null, string | number | null | undefined, string | number | null>;
  credit_limit: ColumnType<string | null, string | number | null | undefined, string | number | null>;
  credit_period: Generated<string>;
  purchase_limit: ColumnType<string | null, string | number | null | undefined, string | number | null>;
  purchase_period: Generated<string>;
  order_limit: ColumnType<string | null, string | number | null | undefined, string | number | null>;
  payment_term_days: ColumnType<number | null, number | null | undefined, number | null>;
  policy_codes: ColumnType<unknown, string | undefined, string>;
  valid_from: ColumnType<string | null, string | null | undefined, string | null>;
  valid_to: ColumnType<string | null, string | null | undefined, string | null>;
  note: Generated<string>;
  copied_from: Generated<string>;
  status: Generated<string>;
  created_by: Generated<string>;
  created_by_name: Generated<string>;
  submitted_by: Generated<string>;
  submitted_by_id: Generated<string>;
  submitted_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  approved_by: Generated<string>;
  approved_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  reject_reason: Generated<string>;
  cancel_reason: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface ContractAppendicesTable {
  id: Generated<string>;
  tenant_id: string;
  contract_code: string;
  appendix_no: string;
  kind: Generated<string>;
  effective_date: DateOnly;
  changes: ColumnType<unknown, string | undefined, string>;
  reason: Generated<string>;
  status: Generated<string>;
  created_by: Generated<string>;
  created_by_name: Generated<string>;
  submitted_by: Generated<string>;
  submitted_by_id: Generated<string>;
  submitted_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  approved_by: Generated<string>;
  approved_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  reject_reason: Generated<string>;
  cancel_reason: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface DebtItemsTable {
  id: Generated<string>;
  tenant_id: string;
  event_id: string;
  partner_id: string;
  account_code: string;
  side: string;
  amount: Numeric;
  settled_amount: ColumnType<string, number | string | undefined, number | string>;
  branch_id: string;
  doc_no: string;
  doc_date: DateOnly;
  due_date: DateOnly;
  updated_at: TimestampDefault;
}

export interface DebtAllocationsTable {
  id: Generated<string>;
  tenant_id: string;
  debit_item_id: string;
  credit_item_id: string;
  amount: Numeric;
  alloc_date: ColumnType<string, string | undefined, string>;
  is_auto: Generated<boolean>;
  note: Generated<string>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
}

/** Chứng từ mua hàng (phân hệ Mua hàng, 0010). */
export interface PurchaseDocumentsTable {
  id: Generated<string>;
  tenant_id: string;
  kind: string;
  status: Generated<string>;
  doc_no: string;
  doc_date: DateOnly;
  branch_code: string;
  partner_code: string;
  brand_code: string | null;
  invoice_no: string | null;
  invoice_serial: Generated<string>;
  invoice_date: ColumnType<string | null, string | null | undefined, string | null>;
  due_date: ColumnType<string | null, string | null | undefined, string | null>;
  total_before_tax: ColumnType<string, number | string | undefined, number | string>;
  total_tax: ColumnType<string, number | string | undefined, number | string>;
  total: ColumnType<string, number | string | undefined, number | string>;
  ref_ids: ColumnType<string[], string[] | undefined, string[]>;
  revision: Generated<number>;
  links: JsonDefault<unknown>;
  data: JsonDefault<unknown>;
  is_demo: Generated<boolean>;
  created_by: Generated<string>;
  created_by_name: Generated<string>;
  approved_by: string | null;
  approved_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

/** Chính sách mua hàng (0010). */
export interface PurchasePoliciesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  kind: string;
  name: string;
  scope: JsonDefault<unknown>;
  valid_from: ColumnType<string | null, string | null | undefined, string | null>;
  valid_to: ColumnType<string | null, string | null | undefined, string | null>;
  priority: Generated<number>;
  rule: JsonDefault<unknown>;
  is_active: Generated<boolean>;
  is_demo: Generated<boolean>;
  updated_by: Generated<string>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface PaymentRequestsTable {
  id: Generated<string>;
  tenant_id: string;
  request_no: string;
  request_date: DateOnly;
  branch_code: string;
  partner_id: string;
  amount: Numeric;
  due_date: ColumnType<string | null, string | null | undefined, string | null>;
  method: Generated<string>;
  debit_account: string | null;
  description: Generated<string>;
  source_ref: Generated<string>;
  items: JsonDefault<unknown>;
  contract_schedule_id: string | null;
  status: Generated<string>;
  levels_required: Generated<number>;
  created_by: Generated<string>;
  created_by_name: Generated<string>;
  submitted_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  approved1_by: string | null;
  approved1_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  approved2_by: string | null;
  approved2_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  rejected_by: string | null;
  rejected_reason: Generated<string>;
  paid_event_id: string | null;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface ReferenceDocumentsTable {
  id: Generated<string>;
  tenant_id: string;
  kind: string;
  doc_key: string;
  doc_no: string;
  doc_date: DateOnly;
  partner_id: string | null;
  branch_code: Generated<string>;
  total: ColumnType<string, number | string | undefined, number | string>;
  due_date: ColumnType<string | null, string | null | undefined, string | null>;
  description: Generated<string>;
  source_system: Generated<string>;
  payload: JsonDefault<unknown>;
  status: Generated<string>;
  used_event_id: string | null;
  received_at: TimestampDefault;
  updated_at: TimestampDefault;
}

export interface VoucherTemplatesTable {
  id: Generated<string>;
  tenant_id: string;
  code: string;
  name: string;
  doc_type: string;
  voucher: Json;
  is_active: Generated<boolean>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface VoucherRecurrencesTable {
  id: Generated<string>;
  tenant_id: string;
  template_code: string;
  name: Generated<string>;
  frequency: string;
  day_of_month: number;
  start_month: string;
  end_month: string | null;
  branch_code: string | null;
  is_active: Generated<boolean>;
  updated_by: Generated<string>;
  updated_at: TimestampDefault;
}

export interface VoucherRecurrenceRunsTable {
  id: Generated<string>;
  tenant_id: string;
  recurrence_id: string;
  period: string;
  document_id: string;
  created_by: Generated<string>;
  created_at: TimestampDefault;
}

export interface ClosingRulesTable {
  id: Generated<string>;
  tenant_id: string;
  seq: number;
  from_account: string;
  to_account: string;
  mode: string;
  description: Generated<string>;
  is_active: Generated<boolean>;
  include_opening: Generated<boolean>;
}

export interface DocumentSequencesTable {
  tenant_id: string;
  doc_type: string;
  year: number;
  last_no: Generated<number>;
}

/** 0045 (documents.versions): ảnh chụp phiên bản chứng từ, chỉ thêm. */
export interface DocumentVersionsTable {
  id: Generated<string>;
  tenant_id: string;
  doc_ref: string;
  version: number;
  snapshot: Json<unknown>;
  content_hash: string;
  created_by: Generated<string>;
  created_at: TimestampDefault;
}

/** 0146 + 0157/0160: thùng rác danh mục — dòng đã xoá (khôi phục được), dấu xoá cho luồng danh mục (tombstone.<loại>), ảnh chụp trước khi nạp dữ liệu gốc (backup.default-data), bản lưu cột bỏ đi. */
export interface CatalogTrashTable {
  id: Generated<string>;
  tenant_id: string;
  catalog: string;
  row_key: string;
  label: string;
  payload: Json<unknown>;
  deleted_by: string;
  deleted_at: TimestampDefault;
}

/** 0156: sổ chứng từ chung — đầu phiếu mọi chứng từ nghiệp vụ, đồng bộ bằng trigger từ bảng nguồn (không ghi tay). */
export interface BusinessDocumentsTable {
  id: Generated<string>;
  tenant_id: string;
  doc_ref: string;
  module: string;
  doc_type: string;
  doc_no: Generated<string>;
  doc_date: string | null;
  branch_code: Generated<string>;
  partner_ref: Generated<string>;
  title: Generated<string>;
  total: Generated<string>;
  status_raw: string;
  status: 'draft' | 'pending' | 'approved' | 'in_progress' | 'done' | 'cancelled';
  version: Generated<number>;
  meta: Generated<Json<Record<string, unknown>>>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
  updated_at: TimestampDefault;
  /** 0162: người duyệt cấp cuối, lúc duyệt. */
  approved_by: Generated<string>;
  approved_at: Timestamp | null;
  /** 0176: chi nhánh đang làm việc của người lập (nơi lập) + item_id cn_. */
  work_branch_code: string | null;
  work_branch_uid: string | null;
}

/** 0045 (documents.links): tham chiếu giữa chứng từ. */
export interface DocumentLinksTable {
  id: Generated<string>;
  tenant_id: string;
  from_ref: string;
  to_ref: string;
  role: string;
  created_by: Generated<string>;
  created_at: TimestampDefault;
}

/** 0045 (documents.attachments): tệp đính kèm chung; nội dung trên ổ DATA_DIR/attachments. */
export interface DocumentAttachmentsTable {
  id: Generated<string>;
  tenant_id: string;
  doc_ref: string;
  kind: Generated<string>;
  file_name: string;
  content_type: Generated<string>;
  size_bytes: ColumnType<string, number | string, number | string>;
  sha256: string | null;
  storage_path: string;
  storage_root: Generated<string>;
  legacy_ref: string | null;
  note: Generated<string>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
  archived_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  archived_by: string | null;
}

export interface SchemaMigrationsTable {
  name: string;
  applied_at: TimestampDefault;
  /** NULL: Core; khoá module: migration của module (0053, ADR-0011 D4). */
  module: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Toàn bộ cơ sở dữ liệu. */
/** Duyệt luật nhắc khung Vì sao theo đơn vị (0063, D023-4 / D023-8). [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — HT09 */
export interface CatalogRuleReviewsTable {
  tenant_id: string;
  code: string;
  title: string | null;
  why: string | null;
  fix: string | null;
  lowered: Generated<boolean>;
  note: Generated<string>;
  rule_hash: string;
  reviewed_by: string;
  reviewed_by_name: Generated<string>;
  reviewed_at: TimestampDefault;
}

/** Item Master (0065, B2a): định danh bất biến. [2026-11-03 10:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — B2a */
export interface ItemsTable {
  item_id: Generated<string>;
  tenant_id: string;
  name: Generated<string>;
  unit_base: Generated<string>;
  status: Generated<'draft' | 'active' | 'retired'>;
  draft_codes: Generated<string[]>;
  parent_item_id: string | null;
  attributes: JsonDefault;
  source_system: Generated<string>;
  created_at: TimestampDefault;
  created_by: Generated<string>;
  updated_at: TimestampDefault;
  retired_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
}

/** Mã hàng có phiên bản (0065): chỉ thêm, UPDATE duy nhất là đóng valid_to. */
export interface ItemCodesTable {
  id: Generated<string>;
  tenant_id: string;
  item_id: string;
  kind: string;
  code: string;
  valid_from: ColumnType<string, string | undefined, never>;
  valid_to: ColumnType<string | null, string | null | undefined, string | null>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
  note: Generated<string>;
}

/** Thuộc tính có hiệu lực (tên, MST, địa chỉ) của đối tượng / chi nhánh / kho (0087, S029-19): nguồn sự thật tại một ngày, có phiên bản. */
export interface EntityAttributesTable {
  id: Generated<string>;
  tenant_id: string;
  entity_type: 'partner' | 'branch' | 'warehouse';
  entity_id: string;
  version: ColumnType<number, number | undefined, never>;
  name: string;
  tax_code: string | null;
  address: string | null;
  valid_from: ColumnType<string, string | undefined, never>;
  valid_to: ColumnType<string | null, string | null | undefined, string | null>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
  note: Generated<string>;
}

/** Mã có phiên bản của đối tượng / chi nhánh / kho (0085, D026-3). */
export interface EntityCodesTable {
  id: Generated<string>;
  tenant_id: string;
  entity_type: 'partner' | 'branch' | 'warehouse';
  entity_id: string;
  kind: Generated<string>;
  code: string;
  valid_from: ColumnType<string, string | undefined, never>;
  valid_to: ColumnType<string | null, string | null | undefined, string | null>;
  created_by: Generated<string>;
  created_at: TimestampDefault;
  note: Generated<string>;
}

/** Phân loại hạch toán theo ngày hiệu lực (0065). */
export interface ItemClassificationTable {
  id: Generated<string>;
  tenant_id: string;
  item_id: string;
  valid_from: ColumnType<string, string | undefined, string>;
  valid_to: ColumnType<string | null, string | null | undefined, string | null>;
  kind: string | null;
  posting_group_code: string | null;
  tax_out_code: string | null;
  tax_in_code: string | null;
  excise_rate: ColumnType<string | null, number | string | null | undefined, number | string | null>;
  track: Generated<string[]>;
  policy_version: number | null;
  created_by: Generated<string>;
  created_at: TimestampDefault;
  note: Generated<string>;
}

export interface Database {
  items: ItemsTable;
  // [2026-11-05 01:50 PM Nguyễn Văn Thủy] PHASE-026 — S026-21: khung nhìn sổ kho theo mã hiện hành, 0069 (đóng góp)
  inventory_movements_cur: InventoryMovementsTable & { snapshot_sku: string; root_item_id: string | null };
  item_codes: ItemCodesTable;
  entity_codes: EntityCodesTable;
  entity_attributes: EntityAttributesTable;
  item_classification: ItemClassificationTable;
  catalog_rule_reviews: CatalogRuleReviewsTable;
  tenants: TenantsTable;
  users: UsersTable;
  api_keys: ApiKeysTable;
  app_installations: AppInstallationsTable;
  pos_installations: PosInstallationsTable;
  pos_installation_blogs: PosInstallationBlogsTable;
  pos_connections: PosConnectionsTable;
  module_registry: ModuleRegistryTable;
  intake_inbox: IntakeInboxTable;
  tenant_modules: TenantModulesTable;
  accounting_units: AccountingUnitsTable;
  branches: BranchesTable;
  warehouses: WarehousesTable;
  warehouse_types: WarehouseTypesTable;
  warehouse_type_ops: WarehouseTypeOpsTable;
  audit_logs: AuditLogsTable;
  action_requests: ActionRequestsTable;
  mcp_confirm_tokens: McpConfirmTokensTable;
  event_outbox: EventOutboxTable;
  event_deliveries: EventDeliveriesTable;
  accounts: AccountsTable;
  fiscal_periods: FiscalPeriodsTable;
  period_locks: PeriodLocksTable;
  period_lock_events: PeriodLockEventsTable;
  authority_invoices: AuthorityInvoicesTable;
  document_signatures: DocumentSignaturesTable;
  cash_plans: CashPlansTable;
  cost_norms: CostNormsTable;
  risky_taxpayers: RiskyTaxpayersTable;
  partners: PartnersTable;
  tax_codes: TaxCodesTable;
  product_posting_groups: ProductPostingGroupsTable;
  products: ProductsTable;
  posting_reasons: PostingReasonsTable;
  payment_methods: PaymentMethodsTable;
  bank_accounts: BankAccountsTable;
  posting_defaults: PostingDefaultsTable;
  accounting_events: AccountingEventsTable;
  posting_log: PostingLogTable;
  accounting_event_versions: AccountingEventVersionsTable;
  ledger_entries: LedgerEntriesTable;
  posting_policy_versions: PostingPolicyVersionsTable;
  accounting_profiles: AccountingProfilesTable;
  rulepack_approvals: RulepackApprovalsTable;
  notifications: NotificationsTable;
  notification_reads: NotificationReadsTable;
  config_packs: ConfigPacksTable;
  ledger_lines: LedgerLinesTable;
  ledger_balances_daily: LedgerBalancesDailyTable;
  ledger_links: LedgerLinksTable;
  /** Khung nhìn chỉ đọc của Kernel (0043, ledger.query): ngoài Kernel đọc sổ qua đây, không qua bảng ledger_* (SC-KERNEL-7). */
  'bizcity_read.ledger_entries': Omit<LedgerEntriesTable, 'content_hash' | 'body_hash'>;
  'bizcity_read.ledger_lines': LedgerLinesTable;
  'bizcity_read.ledger_balances_daily': LedgerBalancesDailyTable;
  /** Danh mục chuẩn chỉ đọc (0044, data.read-views): module JOIN theo mã; không có thuộc tính hạch toán của Kernel. */
  'bizcity_read.partners': Pick<PartnersTable, 'tenant_id' | 'code' | 'name' | 'short_name' | 'kind' | 'also_kinds' | 'customer_type' | 'is_prospect' | 'group_code' | 'tax_code' | 'company_name' | 'company_address' | 'address' | 'contact_name' | 'position' | 'phone' | 'mobile' | 'email' | 'website' | 'payment_term_days' | 'credit_limit' | 'manager_code' | 'branch_code' | 'is_active' | 'note' | 'created_at' | 'updated_at'>;
  'bizcity_read.products': Pick<ProductsTable, 'tenant_id' | 'sku' | 'parent_sku' | 'name' | 'unit' | 'barcode' | 'group_code' | 'type_code' | 'brand_code' | 'industry_code' | 'tax_out_code' | 'tax_in_code' | 'is_active' | 'no_sale' | 'track_identifier' | 'description' | 'image_url' | 'weight_kg' | 'origin' | 'updated_at' | 'item_id' | 'shelf_life_value' | 'shelf_life_unit' | 'shelf_life_basis'> & { variant_code: string; send_to_tax: boolean }; // [2026-11-10 02:30 PM Võ Hoàng] POS-W1 — module pos: item_id (0070), variant_code / send_to_tax (0102) (đóng góp)
  'bizcity_read.branches': Pick<BranchesTable, 'tenant_id' | 'code' | 'name' | 'level' | 'department_code' | 'address' | 'company_name' | 'tax_code' | 'phone' | 'is_active' | 'note' | 'created_at'> & { parent_code: string | null };
  'bizcity_read.warehouses': Pick<WarehousesTable, 'tenant_id' | 'code' | 'name' | 'address' | 'is_active' | 'is_default' | 'is_promo' | 'note' | 'created_at' | 'updated_at'> & { branch_code: string };
  'bizcity_read.unit_names': Pick<UnitNamesTable, 'tenant_id' | 'name' | 'is_active' | 'note'>;
  'bizcity_read.tax_codes': Pick<TaxCodesTable, 'tenant_id' | 'code' | 'name' | 'rate' | 'direction' | 'report_group' | 'is_active'>;
  'bizcity_read.payment_methods': Pick<PaymentMethodsTable, 'tenant_id' | 'code' | 'name' | 'is_receivable' | 'bank_account_code' | 'partner_code' | 'discount_rate' | 'sort_order' | 'is_active' | 'note'>;
  'bizcity_read.dimensions': Pick<DimensionsTable, 'tenant_id' | 'kind' | 'code' | 'name' | 'parent_code' | 'is_active' | 'note'>;
  // [2026-11-12 04:00 PM Võ Hoàng] POS-CATALOG — giá theo chi nhánh, tồn theo chi nhánh (0109) (đóng góp)
  'bizcity_read.branch_prices': { tenant_id: string; branch_code: string; sku: string; item_id: string | null; unit: string; ratio: string; is_default_unit: boolean; price: string | null; price_source: 'branch' | 'company' | null; updated_at: Date | null };
  'bizcity_read.stock_on_hand': { tenant_id: string; branch_code: string; warehouse_code: string; item_id: string | null; sku: string; qty: string };
  tax_invoices: TaxInvoicesTable;
  partner_groups: PartnerGroupsTable;
  item_classes: ItemClassesTable;
  stock_purposes: StockPurposesTable;
  tax_id_versions: TaxIdVersionsTable;
  org_link_versions: OrgLinkVersionsTable;
  product_units: ProductUnitsTable;
  price_lists: PriceListsTable;
  price_list_branches: PriceListBranchesTable;
  product_prices: ProductPricesTable;
  tax_info_patches: TaxInfoPatchesTable;
  cash_transfer_confirmations: CashTransferConfirmationsTable;
  tax_invoice_lines: TaxInvoiceLinesTable;
  sales_lines: SalesLinesTable;
  sales_payments: SalesPaymentsTable;
  inventory_movements: InventoryMovementsTable;
  inventory_costs: InventoryCostsTable;
  asset_categories: AssetCategoriesTable;
  assets: AssetsTable;
  asset_depreciations: AssetDepreciationsTable;
  asset_allocations: AssetAllocationsTable;
  asset_events: AssetEventsTable;
  asset_depreciation_overrides: AssetDepreciationOverridesTable;
  vat_returns: VatReturnsTable;
  cit_returns: CitReturnsTable;
  taxpayer_profiles: TaxpayerProfilesTable;
  long_term_balances: LongTermBalancesTable;
  document_sequences: DocumentSequencesTable;
  business_documents: BusinessDocumentsTable;
  catalog_trash: CatalogTrashTable;
  document_versions: DocumentVersionsTable;
  document_links: DocumentLinksTable;
  document_attachments: DocumentAttachmentsTable;
  closing_rules: ClosingRulesTable;
  dimensions: DimensionsTable;
  contract_schedules: ContractSchedulesTable;
  contract_appendices: ContractAppendicesTable;
  contract_applications: ContractApplicationsTable;
  voucher_templates: VoucherTemplatesTable;
  debt_items: DebtItemsTable;
  reference_documents: ReferenceDocumentsTable;
  payment_requests: PaymentRequestsTable;
  purchase_documents: PurchaseDocumentsTable;
  purchase_policies: PurchasePoliciesTable;
  supplier_products: SupplierProductsTable;
  supplier_invoices: SupplierInvoicesTable;
  supplier_invoice_lines: SupplierInvoiceLinesTable;
  supplier_item_aliases: SupplierItemAliasesTable;
  stock_levels: StockLevelsTable;
  stock_sku_settings: StockSkuSettingsTable;
  print_template_settings: PrintTemplateSettingsTable;
  print_profiles: PrintProfilesTable;
  stock_max_requests: StockMaxRequestsTable;
  order_formulas: OrderFormulasTable;
  transfer_requests: TransferRequestsTable;
  unit_names: UnitNamesTable;
  help_cards: HelpCardsTable;
  help_places: HelpPlacesTable;
  debt_allocations: DebtAllocationsTable;
  voucher_recurrences: VoucherRecurrencesTable;
  voucher_recurrence_runs: VoucherRecurrenceRunsTable;
  schema_migrations: SchemaMigrationsTable;
}

export type Account = Selectable<AccountsTable>;
export type Branch = Selectable<BranchesTable>;
export type Partner = Selectable<PartnersTable>;
export type TaxCode = Selectable<TaxCodesTable>;
export type PostingReason = Selectable<PostingReasonsTable>;
export type PaymentMethod = Selectable<PaymentMethodsTable>;
export type ProductPostingGroup = Selectable<ProductPostingGroupsTable>;
export type AccountingEventRow = Selectable<AccountingEventsTable>;
export type LedgerEntryRow = Selectable<LedgerEntriesTable>;
export type LedgerLineInsert = Insertable<LedgerLinesTable>;

/**
 * [2026-11-24 10:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-5 — cột thêm cho UsersTable (migration 0183, bizcity_identity@1: danh tính WordPress của người dùng đăng nhập một lần).
 * Khai báo gộp (declaration merging) của interface ở cuối tệp, KHÔNG sửa giữa tệp: bộ kiểm SC-SIG-2 chặn nợ cũ theo số dòng,
 * chèn dòng vào giữa làm ba dấu cũ (dòng 604 / 699 / 844) bị coi là nợ mới. Gộp lại vào UsersTable khi baseline được làm mới.
 * wp:<id> hoặc biz:<id>; NULL = chưa đăng nhập bằng vé WordPress.
 */
export interface UsersTable {
  external_sub: ColumnType<string | null, string | null | undefined, string | null>;
}
