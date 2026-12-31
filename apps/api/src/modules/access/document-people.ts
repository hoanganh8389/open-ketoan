// @bizcity-layer P permissions
// [2026-12-23 02:10 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 02:10 AM Nguyễn Văn Thủy] BL-25 — vết nhân sự trên chứng từ: ai lập / sửa / ký / duyệt / huỷ, đang chờ ai (đóng góp)
/**
 * ============================================================================================================================
 * NGƯỜI THAM GIA CHỨNG TỪ (API) — truy trách nhiệm theo chứng từ
 * ----------------------------------------------------------------------------------------------------------------------------
 *   GET /api/v1/documents/people?docRef=   mọi lượt nhân sự tác động lên chứng từ + bước đang chờ và những người làm được bước đó
 *
 * Nguồn vết (chỉ đọc, không bảng mới):
 *   business_documents   người lập / người duyệt cuối
 *   document_versions    mỗi lần sửa nội dung (một phiên bản, có băm nội dung)
 *   document_signatures  ký / huỷ ký theo vai
 *   document_links       ai nối chứng từ này với chứng từ khác
 *   audit_logs           nhật ký thao tác (chuỗi băm, không sửa, không xoá) khớp theo mã chứng từ
 * Đang chờ ai: việc ở desks.ts khớp loại + trạng thái chứng từ → mã quyền của bước → người có quyền đó tại chi nhánh của chứng từ
 * (vai trò × chi nhánh làm việc theo HT12; bị Cấm tại chi nhánh thì không tính).
 * ============================================================================================================================
 */
import { sql } from 'kysely';
import type { AuthContext } from '@bizcity/platform/core/auth';
import { db } from '../../db/client.js';
import { TASKS } from './desks.js';

export interface PersonStep { at: string; actor: string; name: string; action: string; label: string; source: 'document' | 'version' | 'signature' | 'link' | 'audit'; note?: string }
export interface Waiting { task: string; label: string; permission: string; branch: string; users: { userId: string; name: string; via: string }[] }
export interface DocumentPeople { docRef: string; people: PersonStep[]; waiting: Waiting | null }

/** Động từ cuối của mã thao tác → nhãn. Không khớp thì giữ nguyên mã. */
const VERB: [RegExp, string][] = [
  [/unapprove|bo-duyet/, 'Bỏ duyệt'], [/unpost|bo-ghi/, 'Bỏ ghi sổ'], [/approve|duyet/, 'Duyệt'], [/reject|tu-choi/, 'Từ chối'],
  [/cancel|huy/, 'Huỷ'], [/post|ghi-so/, 'Ghi sổ'], [/sign|ky/, 'Ký'], [/receive|nhan/, 'Xác nhận nhận'], [/issue|xuat/, 'Xuất'],
  [/adjust|dieu-chinh/, 'Lập điều chỉnh'], [/split/, 'Tách phiếu'], [/delete|xoa/, 'Xoá'], [/create|draft|lap|import/, 'Lập'], [/update|save|sua/, 'Sửa'],
];
export const actionLabel = (action: string): string => {
  const last = action.split('.').pop() ?? action;
  return VERB.find(([re]) => re.test(last))?.[1] ?? action;
};

/** Mã người tác động → tên hiển thị (user:<id> tra bảng users; dữ liệu cũ đã là tên). */
async function tenNguoi(tenantId: string, actors: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(actors.filter((a) => /^user:\d+$/.test(a)).map((a) => a.slice(5)))];
  const out = new Map<string, string>();
  if (ids.length) for (const u of (await sql<{ id: string; full_name: string }>`SELECT id::text, full_name FROM users WHERE tenant_id = ${tenantId} AND id = ANY(${ids}::bigint[])`.execute(db)).rows) out.set(`user:${u.id}`, u.full_name);
  for (const a of actors) {
    if (out.has(a)) continue;
    out.set(a, a.startsWith('apikey:') ? 'Kết nối tự động (khoá API)' : a === 'system' || a.startsWith('system:') ? 'Hệ thống' : a);
  }
  return out;
}

type Access = NonNullable<Awaited<ReturnType<AccessFn>>>;
/** Vì sao người này làm được `permission` tại `branch` (null = không làm được). */
function viaQuyen(a: Access, permission: string, branch: string): string | null {
  const at = a.branches.find((b) => b.code === branch);
  if (at?.denied.includes(permission)) return null;
  if (at?.extra.includes(permission)) return at.roles.join(', ') || branch;
  if (!a.permissions.includes(permission)) return null;
  if (a.wholeTenant) return `${a.primaryRole} · toàn đơn vị`;
  return at ? at.roles.join(', ') || a.primaryRole : null;
}

/** Người có quyền `permission` tại chi nhánh `branch` (vai trò toàn đơn vị hoặc vai trò gán tại chi nhánh, trừ bị Cấm). */
// [2026-12-30 09:42 PM Nguyễn Văn Thủy] VFER-V6 — xuất cho bước riêng của phân hệ (chuyển kho: bước Nhận tính ở chi nhánh nhận) (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
export async function aiLamDuoc(auth: AuthContext, permission: string, branch: string, accessOf: AccessFn): Promise<Waiting['users']> {
  const users = (await sql<{ id: string; full_name: string }>`SELECT id::text, full_name FROM users WHERE tenant_id = ${auth.tenantId} AND is_active ORDER BY full_name`.execute(db)).rows;
  const out: Waiting['users'] = [];
  for (const u of users) {
    const a = await accessOf(auth, u.id);
    const via = a ? viaQuyen(a, permission, branch) : null;
    if (via) out.push({ userId: u.id, name: u.full_name, via });
  }
  return out;
}
// [2026-12-30 10:39 AM Johnny Chu - Chu Hoàng Anh] VFER-D1 — trình duyệt chứng từ: gợi ý người duyệt từng khâu — mỗi người tính quyền MỘT lần cho mọi mã quyền của quy trình,
//   kèm tên vai trò dễ đọc (tenant_roles.label) và email để biết là ai (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
export interface NguoiDuyet { userId: string; name: string; email: string | null; vaiTro: string }
/** Người làm được từng mã quyền tại chi nhánh `branch`: Map mã → danh sách người (đang hoạt động, trừ bị Cấm tại chi nhánh). */
export async function nguoiLamDuoc(auth: AuthContext, permissions: readonly string[], branch: string, accessOf: AccessFn): Promise<Map<string, NguoiDuyet[]>> {
  const out = new Map<string, NguoiDuyet[]>(permissions.map((p) => [p, []]));
  if (!permissions.length) return out;
  const users = (await sql<{ id: string; full_name: string; email: string | null }>`SELECT id::text, full_name, email FROM users WHERE tenant_id = ${auth.tenantId} AND is_active ORDER BY full_name`.execute(db)).rows;
  const nhan = new Map((await sql<{ code: string; label: string }>`SELECT code, label FROM tenant_roles WHERE tenant_id = ${auth.tenantId}`.execute(db)).rows.map((r) => [r.code, r.label]));
  const ten = (codes: readonly string[]) => codes.map((c) => nhan.get(c) ?? c).join(', ');
  for (const u of users) {
    const a = await accessOf(auth, u.id);
    if (!a) continue;
    const at = a.branches.find((b) => b.code === branch);
    for (const p of permissions) {
      if (!viaQuyen(a, p, branch)) continue;
      const vaiTro = a.primaryRole === 'owner' ? 'Chủ đơn vị'
        : at?.extra.includes(p) ? `${ten(at.roles) || 'Quyền riêng'} · ${branch}`
        : a.wholeTenant ? `${ten(a.branches.flatMap((b) => b.roles).filter((r, i, s) => s.indexOf(r) === i)) || 'Thành viên'} · toàn đơn vị`
        : `${ten(at?.roles ?? [])} · ${branch}`;
      out.get(p)!.push({ userId: u.id, name: u.full_name, email: u.email, vaiTro });
    }
  }
  return out;
}
// [2026-12-30 03:07 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — người dùng đang có một quyền ở bất kỳ chi nhánh nào, kèm vai trò và nơi (HT12 › Quy trình duyệt · Người dùng liên quan) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/** Người đang có `permission` (ở ít nhất một chi nhánh): tên, email, "vai trò · nơi". */
export async function nguoiCoQuyen(auth: AuthContext, permission: string, accessOf: AccessFn): Promise<NguoiDuyet[]> {
  const users = (await sql<{ id: string; full_name: string; email: string | null }>`SELECT id::text, full_name, email FROM users WHERE tenant_id = ${auth.tenantId} AND is_active ORDER BY full_name`.execute(db)).rows;
  const nhan = new Map((await sql<{ code: string; label: string }>`SELECT code, label FROM tenant_roles WHERE tenant_id = ${auth.tenantId}`.execute(db)).rows.map((r) => [r.code, r.label]));
  const out: NguoiDuyet[] = [];
  for (const u of users) {
    const a = await accessOf(auth, u.id);
    if (!a) continue;
    if (a.primaryRole === 'owner') { out.push({ userId: u.id, name: u.full_name, email: u.email, vaiTro: 'Chủ đơn vị' }); continue; }
    const noi = a.branches.filter((b) => viaQuyen(a, permission, b.code));
    if (!noi.length && !(a.wholeTenant && a.permissions.includes(permission))) continue;
    const vai = [...new Set(noi.flatMap((b) => b.roles))].map((c) => nhan.get(c) ?? c).join(', ') || 'Quyền riêng';
    out.push({ userId: u.id, name: u.full_name, email: u.email, vaiTro: `${vai} · ${a.wholeTenant ? 'toàn đơn vị' : noi.map((b) => b.code).join(', ')}` });
  }
  return out;
}
export type AccessFn = (auth: AuthContext, userId: string) => Promise<{ primaryRole: string; permissions: string[]; wholeTenant: boolean; branches: { code: string; roles: string[]; extra: string[]; denied: string[] }[] } | null>;

interface DocHead { doc_ref: string; doc_no: string; doc_type: string; status: string; branch_code: string; created_by: string; created_at: string; approved_by: string | null; approved_at: string | null; doc_key: string | null }

/** Mọi bước từ năm nguồn: đầu phiếu, phiên bản, chữ ký, liên kết, nhật ký. */
async function buocTuNguon(t: string, docRef: string, d: DocHead): Promise<PersonStep[]> {
  const [mod, id] = [d.doc_ref.split('.')[0] ?? '', d.doc_ref.split(':')[1] ?? ''];
  const [versions, signs, links, audits] = await Promise.all([
    sql<{ version: number; created_by: string; created_at: string }>`SELECT version, created_by, created_at::text FROM document_versions WHERE tenant_id = ${t} AND doc_ref = ${docRef} AND version > 1 ORDER BY version`.execute(db),
    sql<{ role: string; signer: string; signer_name: string | null; signed_at: string; revoked_at: string | null; revoked_by: string | null }>`
      SELECT role, signer, signer_name, signed_at::text, revoked_at::text, revoked_by FROM document_signatures WHERE tenant_id = ${t} AND doc_ref = ${docRef} ORDER BY signed_at`.execute(db),
    sql<{ from_ref: string; to_ref: string; role: string; created_by: string; created_at: string }>`
      SELECT from_ref, to_ref, role, created_by, created_at::text FROM document_links WHERE tenant_id = ${t} AND (from_ref = ${docRef} OR to_ref = ${docRef}) ORDER BY created_at`.execute(db),
    // Nhật ký khớp theo mã chứng từ; mã số trần chỉ khớp khi thao tác cùng phân hệ (tránh trùng số giữa các loại).
    sql<{ actor: string; action: string; created_at: string }>`
      SELECT actor, action, created_at::text FROM audit_logs
       WHERE tenant_id = ${t} AND action NOT LIKE '%heartbeat%'
         AND (object_id = ANY(${[d.doc_ref, d.doc_no, d.doc_key].filter(Boolean)}::text[]) OR (${id} <> '' AND object_id = ${id} AND action LIKE ${`${mod}.%`}))
       ORDER BY created_at LIMIT 500`.execute(db),
  ]);
  return [
    { at: d.created_at, actor: d.created_by, name: '', action: 'create', label: 'Lập', source: 'document' },
    ...versions.rows.map((v): PersonStep => ({ at: v.created_at, actor: v.created_by, name: '', action: 'version', label: `Sửa nội dung (bản ${v.version})`, source: 'version' })),
    ...signs.rows.flatMap((s): PersonStep[] => [
      { at: s.signed_at, actor: s.signer, name: s.signer_name ?? '', action: 'sign', label: `Ký (${s.role})`, source: 'signature' },
      ...(s.revoked_at ? [{ at: s.revoked_at, actor: s.revoked_by ?? '', name: '', action: 'unsign', label: `Huỷ ký (${s.role})`, source: 'signature' } as PersonStep] : []),
    ]),
    ...links.rows.map((l): PersonStep => ({ at: l.created_at, actor: l.created_by, name: '', action: `link.${l.role}`, label: 'Nối chứng từ', source: 'link', note: l.from_ref === docRef ? l.to_ref : l.from_ref })),
    ...audits.rows.map((a): PersonStep => ({ at: a.created_at, actor: a.actor, name: '', action: a.action, label: actionLabel(a.action), source: 'audit' })),
    ...(d.approved_by && d.approved_at ? [{ at: d.approved_at, actor: d.approved_by, name: '', action: 'approve', label: 'Duyệt', source: 'document' } as PersonStep] : []),
  ];
}

/** Gắn tên, đổi mốc giờ sang ISO, xếp theo giờ; một việc thấy ở hai nguồn trong cùng phút giữ một dòng. */
async function gonBuoc(t: string, steps: PersonStep[]): Promise<PersonStep[]> {
  const names = await tenNguoi(t, steps.map((s) => s.actor));
  // Mốc giờ Postgres dạng chữ ("2026-12-17 08:20:36.1+07") → ISO để màn đọc được.
  for (const s of steps) { s.name ||= names.get(s.actor) ?? s.actor; s.at = s.at.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'); }
  const seen = new Set<string>();
  return steps.sort((a, b) => a.at.localeCompare(b.at)).filter((s) => {
    const k = `${s.label}|${s.name}|${s.at.slice(0, 16)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export async function documentPeople(auth: AuthContext, docRef: string, accessOf: AccessFn): Promise<DocumentPeople | null> {
  const t = auth.tenantId;
  const d = (await sql<DocHead>`
    SELECT doc_ref, doc_no, doc_type, status, branch_code, created_by, created_at::text, approved_by, approved_at::text, meta->>'docKey' AS doc_key
      FROM business_documents WHERE tenant_id = ${t} AND doc_ref = ${docRef}`.execute(db)).rows[0];
  if (!d) return null;
  const people = await gonBuoc(t, await buocTuNguon(t, docRef, d));
  const task = TASKS.find((r) => r.docTypes.includes(d.doc_type) && r.statuses.includes(d.status));
  const waiting = task ? { task: task.key, label: task.label, permission: task.permission, branch: d.branch_code, users: await aiLamDuoc(auth, task.permission, d.branch_code, accessOf) } : null;
  return { docRef, people, waiting };
}
