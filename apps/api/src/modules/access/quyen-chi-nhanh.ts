// @bizcity-layer P permissions
// [2026-12-29 05:33 PM Johnny Chu - Chu Hoàng Anh] VFER-G3B — duyệt sửa tệp khung: một khuôn tham số lọc chi nhánh dùng chung (thamSoChiNhanh) cho mọi lệnh đọc (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-26 12:39 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: không gian làm việc (thu hẹp quyền), việc theo khâu duyệt vào hàng việc, phạm vi bàn làm việc gọn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-11 08:26 PM Johnny Chu - Chu Hoàng Anh] SIG-1-KY — chữ ký kiến trúc (R-SIG-1, SC-SIG-1); tệp do người đóng góp viết, chủ dự án ký nhận vào framework 11/12
// [2026-11-14 09:30 PM kiennt] NT-HT-003 — chuyển từ phan-he/ sang modules/access (lớp P, chốt mục 8 câu 3) (đóng góp)
// [2026-11-13 06:30 PM kiennt] PHAN-QUYEN — bản thử: quyền THEO CHI NHÁNH — vai trò gán tại chi nhánh chỉ có hiệu lực ở chi nhánh đó; người có lần gán theo chi nhánh chỉ làm việc ở các chi nhánh đó (đóng góp)
/**
 * QUYỀN THEO CHI NHÁNH (bản thử, kết hợp bảng gác lệnh route-guards.ts):
 * - Lần gán vai trò "tại chi nhánh B" (HT12, user_role_assignments.scope_type = 'branch'; gán 'warehouse' chỉ mở chi nhánh của kho vào phạm vi) còn hiệu
 *   lực hôm nay → quyền của vai trò đó CHỈ có ở B (vai trò hệ thống, hoặc vai trò của đơn vị: nền + Cho − Cấm; Cấm toàn đơn vị vẫn trừ).
 * - Phạm vi làm việc: người có ít nhất một lần gán theo chi nhánh / kho → chỉ các chi nhánh đó; không có → mọi chi nhánh.
 *   Chủ đơn vị, khoá API: không áp.
 * - [2026-11-14 07:30 PM kiennt] sửa (đóng góp): vai trò HẠN CHẾ gán tại chi nhánh B KHÔNG thu hẹp phạm vi làm việc; luật Cấm của nó trừ thẳng
 *   vào quyền hiệu lực (kể cả quyền của vai trò chính) khi yêu cầu ở B — "Kế toán, nhưng ở CN02 không được lập phiếu chi".
 * - Mỗi yêu cầu của người dùng: chi nhánh của yêu cầu = ô chi nhánh lập trong thân (branchCode / fromBranchCode / fromBranch,
 *   documents[]) → không có thì chi nhánh của phiếu theo mã (Kho) → không có thì chi nhánh đang làm việc (header X-Chi-Nhanh).
 *   Ngoài phạm vi → 403 BRANCH_OUT_OF_SCOPE. Trong phạm vi → cộng quyền tại chi nhánh đó vào phiên (rồi action / route kiểm như thường).
 * - GET /api/v1/quyen-chi-nhanh: phạm vi + quyền thêm theo từng chi nhánh — giao diện tính nút / menu theo chi nhánh đang làm việc.
 * - GET /api/v1/quyen-chi-nhanh/ghe-cua-toi: các GHẾ của chính người gọi (vai trò chính + từng lần gán: vai trò, phạm vi, từ / đến ngày,
 *   trạng thái hieu-luc | chua-toi | het-han | thu-hoi | vai-tro-ngung, lý do thu hồi) — dải ghế và hộp Đổi nơi làm việc (BL-23).
 *   [2026-12-22 11:25 AM Võ Hoàng] L2-01 — thêm giờ bây giờ của máy chủ (`bayGio`) và giờ bắt đầu / giờ hết của từng ghế (`tuLuc` / `denLuc`) để trình duyệt
 *   tự rời ghế đúng giờ (UAT63); lõi chưa có giờ phút (0028) thì giờ hết = 00:00 giờ Việt Nam ngày sau `denNgay` (đóng góp)
 *
 * [2026-11-17 02:25 PM khanhtd] NT-HT-003 — vá lỗ rà soát 17/11 (docs/audits/REVIEW-2026-11-17-phan-quyen-chi-nhanh.md):
 * - CHI NHÁNH TỪ BẢN GHI (AUTHZ-11): lệnh chạm chứng từ đã có (docKey trong thân / tham số, /vouchers/:id, phiếu kho theo mã, và mọi
 *   lệnh phân hệ đăng ký bằng `dangKyChiNhanhBanGhi`) lấy chi nhánh của bản ghi trên máy chủ, HỢP với chi nhánh ghi trong thân (sửa phiếu:
 *   kiểm cả chi nhánh cũ lẫn mới). Header X-Chi-Nhanh không bao giờ đè chi nhánh của bản ghi.
 * - PHẠM VI ĐỌC: người bị giới hạn chi nhánh gọi lệnh ĐỌC (GET):
 *     · lệnh có tham số lọc chi nhánh (`branchCodes` / `branches` / `branchCode` trong querystring) → máy chủ ép tham số = chi nhánh chọn ∩
 *       phạm vi (không chọn = cả phạm vi, KHÔNG phải toàn đơn vị); chọn chi nhánh ngoài phạm vi → 403 BRANCH_OUT_OF_SCOPE;
 *     · lệnh đọc theo mã bản ghi → chi nhánh của bản ghi phải trong phạm vi;
 *     · lệnh không lọc được theo chi nhánh → bỏ quyền đọc dữ liệu (ledger:read, reports:read, documents:read và quyền xem chứng từ chúng kéo
 *       theo) cho riêng yêu cầu đó — đóng mặc định, không trả số liệu toàn đơn vị.
 */
import { createHash } from 'node:crypto';
import fp from 'fastify-plugin';
import { sql } from 'kysely';
import { z } from 'zod';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { currentRequest } from '@bizcity/platform/core/request-context';
import type { Role } from '@ketoan/contracts';
import { ADMIN_ROLES, effectivePermissionsWithTenantRoles, impliedBy, impliersOf, requireAuthenticated, requirePermission, type AuthContext, type Permission } from '@bizcity/platform/core/auth';
import { matchPattern } from '@bizcity/platform/core/authz/engine';
import { lanGanTheoChiNhanh, type LanGanChiNhanh } from '@bizcity/platform/core/authz/scope';
import { extraAuthz } from '@bizcity/platform/core/security/role-assignments';
import { db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { ok } from '../../core/http.js';
import { getSetting, registerCoreSetting } from '@bizcity/platform/core/settings';
import { listActions } from '@bizcity/platform/core/actions';
import { AppError } from '@bizcity/platform/core/errors';
import { openWorkspace, requireSeatOf, seatScope } from '@bizcity/platform/core/workspace/seats';
import { checkRouteGuards } from './route-guards.js';
import { damBaoVaiTroNen } from './tenant-role.service.js';
import { permissionRoutes } from './permission-routes.js';
import { trongDonVi } from '../auth/trong-don-vi.js';

const TODAY_VN = sql`(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`;
// [2026-11-17 04:40 PM khanhtd] NT-HT-003 — GĐ5: khai triển lần gán (chi nhánh / kho / nút sơ đồ tổ chức) lấy từ Core — một nơi tính phạm vi
type Gan = LanGanChiNhanh;

// [2026-11-16 10:00 AM kiennt] NT-HT-003 — Chủ đơn vị theo MỌI vai trò toàn đơn vị (chính hoặc gán thêm ở HT12), không chỉ vai trò chính (đóng góp)
/** Người dùng có vai trò quản trị đơn vị (Chủ đơn vị) — vai trò chính hoặc vai trò gán thêm toàn đơn vị còn hiệu lực. */
const laChuDonVi = (auth: AuthContext): boolean => [auth.role, ...(auth.roles ?? [])].some((r) => !!r && ADMIN_ROLES.has(r));

const userIdOf = (auth: AuthContext) => (auth.kind === 'user' && auth.actor.startsWith('user:') ? auth.actor.slice(5) : null);

/** Các lần gán theo chi nhánh / kho / nút sơ đồ tổ chức còn hiệu lực hôm nay của người dùng, quy về mã chi nhánh (Core). */
const lanGanCuaNguoi = (tenantId: string, userId: string): Promise<Gan[]> => lanGanTheoChiNhanh(db, tenantId, userId);
/** Lần gán CẤP QUYỀN tại chi nhánh: gán tại chi nhánh hoặc tại nút (vùng). Gán tại kho chỉ mở chi nhánh của kho vào phạm vi. */
const capQuyenTai = (g: Gan): boolean => g.scope_type === 'branch' || g.scope_type === 'org_unit';

export interface QuyenChiNhanh {
  /** null = mọi chi nhánh. */
  branches: string[] | null;
  /** Quyền CỘNG THÊM ở từng chi nhánh (vai trò gán tại chi nhánh, trừ vai trò Hạn chế). */
  theoChiNhanh: Record<string, Permission[]>;
  /** Luật Cấm của vai trò gán tại từng chi nhánh (mẫu quyền) — trừ vào quyền hiệu lực khi làm việc ở chi nhánh đó. */
  camTheoChiNhanh: Record<string, string[]>;
}
const KHONG: QuyenChiNhanh = { branches: null, theoChiNhanh: {}, camTheoChiNhanh: {} };
// [2026-12-23 12:50 AM Nguyễn Văn Thủy] HT12-CHUAN — TẠM: công tắc "bắt nhập mật khẩu khi cấp quyền rủi ro cao", mặc định tắt (đóng góp)
export const KHOA_BAT_MAT_KHAU = 'bizcity.phan_quyen.bat_mat_khau';
/** Đơn vị có bắt nhập lại mật khẩu khi cấp / gán quyền rủi ro cao không (`on`). Mặc định tắt. */
export async function batMatKhau(tenantId: string): Promise<boolean> {
  return (await getSetting(db, tenantId, KHOA_BAT_MAT_KHAU)).value === 'on';
}

/** Quyền đơn vị đánh dấu nhạy cảm (HT12 › Danh sách vai trò › Quyền nhạy cảm). Trống ⇒ theo quy tắc của lõi. */
export const KHOA_NHAY_CAM = 'bizcity.phan_quyen.quyen_nhay_cam';
export async function dsNhayCam(tenantId: string): Promise<string[]> {
  const v = (await getSetting(db, tenantId, KHOA_NHAY_CAM)).value;
  return Array.isArray(v) ? v.map(String) : [];
}

// [2026-12-26 05:21 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ công tắc branch_scope / mức chặt / danh sách Toàn đơn vị: gán vị trí tại chi nhánh là làm ở chi nhánh đó, gán toàn đơn vị là làm mọi nơi (đóng góp)
/** Người có vị trí (vai trò đơn vị, không phải Hạn chế) gán TOÀN ĐƠN VỊ còn hiệu lực hôm nay ⇒ làm việc ở mọi chi nhánh. */
async function coViTriToanDonVi(tenantId: string, uid: string): Promise<boolean> {
  const { rows } = await sql<{ co: boolean }>`
    SELECT EXISTS (SELECT 1 FROM user_role_assignments a JOIN tenant_roles r ON r.id = a.tenant_role_id AND r.tenant_id = a.tenant_id
      WHERE a.tenant_id = ${tenantId} AND a.user_id = ${uid} AND a.scope_type = 'tenant' AND a.purpose = 'operate' AND a.revoked_at IS NULL
        AND ${await dangHieuLuc('a')}
        AND r.is_active AND r.kind <> 'restriction') AS co`.execute(db);
  return !!rows[0]?.co;
}

/** Phạm vi + quyền thêm + quyền bị Cấm ở từng chi nhánh. Chủ đơn vị / người có vị trí toàn đơn vị / người chưa gán tại nơi nào ⇒ mọi chi nhánh; còn lại ⇒ đúng các chi nhánh được gán. */
export async function quyenTheoChiNhanh(auth: AuthContext): Promise<QuyenChiNhanh> {
  const uid = userIdOf(auth);
  if (!uid || laChuDonVi(auth)) return KHONG;
  const gan = await lanGanCuaNguoi(auth.tenantId, uid);
  if (!gan.length) return KHONG;
  const [{ theoChiNhanh, camTheoChiNhanh }, toan] = await Promise.all([quyenTaiTungChiNhanh(auth, uid, gan), coViTriToanDonVi(auth.tenantId, uid)]);
  const branches = Object.keys(theoChiNhanh).sort();
  return { branches: toan || !branches.length ? null : branches, theoChiNhanh, camTheoChiNhanh };
}

// [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — tách khỏi công tắc: quyền cộng thêm / bị Cấm tại từng chi nhánh làm việc (lần gán HT12, vùng khai triển theo cây) — API quyền dùng chung (đóng góp)
/** Quyền CỘNG THÊM (ngoài quyền cả đơn vị `auth.permissions`) và quyền bị Cấm tại từng chi nhánh làm việc của người dùng. */
export async function quyenTaiTungChiNhanh(auth: AuthContext, uid: string, gan?: Gan[]): Promise<Pick<QuyenChiNhanh, 'theoChiNhanh' | 'camTheoChiNhanh'>> {
  gan ??= await lanGanCuaNguoi(auth.tenantId, uid);
  const tenant = await extraAuthz(uid);
  const ids = [...new Set(gan.map((g) => g.tenant_role_id).filter((x): x is string => !!x))];
  const rules = ids.length
    ? (await sql<{ tenant_role_id: string; permission: string; effect: 'allow' | 'deny' }>`
        SELECT tenant_role_id::text, permission, effect FROM tenant_role_rules WHERE tenant_role_id = ANY(${ids}::bigint[]) AND removed_at IS NULL`.execute(db)).rows
    : [];
  const theoChiNhanh: Record<string, Permission[]> = {};
  const camTheoChiNhanh: Record<string, string[]> = {};
  for (const code of [...new Set(gan.map((g) => g.code))]) {
    // Lần gán theo KHO chỉ mở chi nhánh của kho vào phạm vi; quyền theo kho do cửa nạp kiểm (S028-19) — không cộng thành quyền cả chi nhánh.
    const tai = gan.filter((g) => g.code === code && capQuyenTai(g));
    const cam = [...new Set(rules.filter((x) => x.effect === 'deny' && tai.some((g) => g.tenant_role_id === x.tenant_role_id)).map((x) => x.permission))].sort();
    if (cam.length) camTheoChiNhanh[code] = cam;
    // Vai trò Hạn chế chỉ có Cấm: không mở chi nhánh vào phạm vi, không cộng quyền.
    const o = tai.filter((g) => g.kind !== 'restriction');
    const moPhamVi = gan.some((g) => g.code === code && g.kind !== 'restriction');
    if (!moPhamVi) continue;
    const roleIds = new Set(o.map((g) => g.tenant_role_id).filter(Boolean));
    const p = effectivePermissionsWithTenantRoles(o.map((g) => g.role).filter((r): r is Role => !!r), {
      baseRoles: o.map((g) => g.base_role).filter((r): r is Role => !!r),
      allow: rules.filter((x) => roleIds.has(x.tenant_role_id) && x.effect === 'allow').map((x) => x.permission),
      deny: [...tenant.deny, ...cam],
    });
    theoChiNhanh[code] = [...p].filter((x) => !auth.permissions.has(x)).sort();
  }
  return { theoChiNhanh, camTheoChiNhanh };
}

/** Quyền bị luật Cấm `cam` chặn: khớp chính quyền đó hoặc quyền gốc kéo theo nó (Cấm documents:write chặn cả quyền chi tiết của phiếu). */
export const biCam = (cam: readonly string[], p: string): boolean => cam.some((d) => matchPattern(d, p) || impliersOf(p).some((b) => matchPattern(d, b)));

// [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — chi nhánh của phiên vé máy bán: ghi lúc đổi vé (wp-sso.ts), đọc ở móc dưới (đóng góp)
/**
 * CHI NHÁNH CỦA PHIÊN VÉ MÁY BÁN (SEC-08).
 *
 * Vé máy bán (plugin POS WordPress) ký kèm `branch_code` = chi nhánh của cửa hàng mở /pos/. Phiên đổi từ vé đó chỉ làm việc ở chi nhánh
 * này: móc của tệp này thu phạm vi chi nhánh của yêu cầu về đúng chi nhánh của vé (403 BRANCH_OUT_OF_SCOPE khi nêu chi nhánh khác).
 *
 * Nơi lưu: vé phiên khuôn cũ do lõi ký (`signSession`) không mang được ô riêng, nên chi nhánh ghi ở máy chủ theo BĂM vé phiên, trong
 * `action_requests` — cùng chỗ wp-sso.ts đã ghi vé SSO đã dùng (thao tác `core.auth.wp-sso`). Không lưu vé, chỉ lưu băm. Dòng không bị dọn
 * trước khi vé phiên hết hạn (bảng không có việc dọn theo hạn), nên không có trường hợp vé còn hạn mà mất chi nhánh.
 * Bỏ khi lõi có năng lực "phiên ngoài mang phạm vi chi nhánh" (đề xuất ở phiếu SEC-08): khi đó chi nhánh đi trong phiên của lõi.
 */
/** Mã thao tác ghi ở action_requests cho chi nhánh của một vé phiên. */
const PHIEN_CHI_NHANH = 'core.auth.wp-sso.branch';

const bam = (token: string): string => createHash('sha256').update(token).digest('hex');

/** Đệm nhỏ trong tiến trình: băm vé phiên → chi nhánh (null = phiên không gắn chi nhánh). Dòng ghi TRƯỚC khi vé phiên trả về, nên không có lần đọc nào thấy thiếu rồi sau mới có. */
const DEM_MS = 60_000;
const DEM_TOI_DA = 5_000;
const dem = new Map<string, { ma: string | null; den: number }>();

/**
 * Ghi chi nhánh cho vé phiên vừa ký (gọi trước khi trả vé cho máy bán). Trả false khi CÙNG vé phiên đã gắn chi nhánh khác: hai vé SSO của
 * một người ở hai cửa hàng đổi trong cùng một giây cho ra vé phiên giống hệt (cùng người, cùng giây ký) — người gọi ký lại ở giây sau.
 */
export async function ghiChiNhanhPhien(tenantId: string | number, userId: string | number, token: string, branchCode: string): Promise<boolean> {
  const h = bam(token);
  const moi = await db.insertInto('action_requests')
    .values({ tenant_id: String(tenantId), action_id: PHIEN_CHI_NHANH, idem_key: h, request_hash: h, actor: `user:${userId}`, response: JSON.stringify({ branchCode }) } as never)
    .onConflict((oc) => oc.columns(['tenant_id', 'action_id', 'idem_key']).doNothing())
    .returning('id').executeTakeFirst();
  if (moi) return true;
  const co = await db.selectFrom('action_requests').select('response')
    .where('tenant_id', '=', String(tenantId)).where('action_id', '=', PHIEN_CHI_NHANH).where('idem_key', '=', h).executeTakeFirst();
  return maCuaDong(co?.response) === branchCode;
}

/** Mã chi nhánh trong cột response của dòng (jsonb, có driver trả chuỗi). */
function maCuaDong(r: unknown): string | null {
  const o = (typeof r === 'string' ? JSON.parse(r) : r) as { branchCode?: unknown } | null | undefined;
  return typeof o?.branchCode === 'string' && o.branchCode ? o.branchCode : null;
}

/**
 * Chi nhánh của phiên đang gọi; null = phiên không gắn chi nhánh. Chỉ xét vé phiên khuôn cũ (không có `sessionId`) của người dùng: khoá API
 * và phiên lõi không có dòng này. Vé đã được lõi kiểm chữ ký ở chính yêu cầu này (req.auth có nghĩa là header Authorization hợp lệ).
 */
export async function chiNhanhCuaPhien(req: FastifyRequest, auth: AuthContext): Promise<string | null> {
  if (auth.kind !== 'user' || auth.sessionId) return null;
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ') || req.headers['x-api-key']) return null;
  const h = bam(header.slice(7));
  const now = Date.now();
  const co = dem.get(h);
  if (co && co.den > now) return co.ma;
  const row = await db.selectFrom('action_requests').select('response')
    .where('tenant_id', '=', auth.tenantId).where('action_id', '=', PHIEN_CHI_NHANH).where('idem_key', '=', h)
    .executeTakeFirst();
  const ma = maCuaDong(row?.response);
  if (dem.size >= DEM_TOI_DA) dem.clear();
  dem.set(h, { ma, den: now + DEM_MS });
  return ma;
}

/* ───────────────────────────── chi nhánh của yêu cầu ───────────────────────────── */

const SOURCE_KEYS = ['branchCode', 'fromBranchCode', 'fromBranch'] as const;
function maTrongThan(body: unknown): string[] {
  const out = new Set<string>();
  const take = (o: unknown) => {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return;
    // Có branchCode thì đó là chi nhánh của chứng từ (chiều nhận của chuyển kho hai chiều mang fromBranchCode = bên kia); không có mới lấy chi nhánh xuất.
    for (const k of SOURCE_KEYS) { const v = (o as Record<string, unknown>)[k]; if (typeof v === 'string' && v.trim()) { out.add(v.trim()); return; } }
  };
  take(body);
  const docs = body && typeof body === 'object' ? (body as { documents?: unknown }).documents : undefined;
  if (Array.isArray(docs)) docs.forEach(take);
  return [...out];
}

// [2026-11-17 02:25 PM khanhtd] NT-HT-003 — HOOK `dangKyChiNhanhBanGhi`: phân hệ đăng ký cách tra chi nhánh của bản ghi cho lệnh theo mã (thay bảng THEO_MA viết cứng)
/**
 * Lệnh theo mã bản ghi → chi nhánh THẬT của bản ghi (đọc ở máy chủ, AUTHZ-11). Phân hệ có lệnh `/<...>/:id` sửa / huỷ / duyệt / đọc một
 * bản ghi có chi nhánh thì PHẢI đăng ký ở index.ts của mình — không đăng ký thì người bị giới hạn chi nhánh có thể chạm bản ghi của chi
 * nhánh khác bằng cách đổi chi nhánh trong thân / header:
 *   dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/kho\/kiem-ke\/:id(\/.*)?$/, tra: (tenantId, p) => …SELECT branch_code … WHERE id = p.id… });
 * Lệnh theo LÔ (mã nằm trong thân): `tra` đọc tham số thứ ba; trả chi nhánh của MỌI bản ghi ⇒ một bản ghi ngoài phạm vi là chặn cả lô.
 * `url` khớp đường dẫn MẪU của Fastify (req.routeOptions.url); `p` là tham số đường dẫn (`:id`, `:code`…) dạng chuỗi — tự kiểm dạng
 * (vd `soId(p.id)`) trước khi đưa vào SQL. Trả mã chi nhánh (hoặc nhiều mã); không thấy bản ghi → rỗng (lệnh tự báo không có).
 */
// [2026-11-17 04:10 PM khanhtd] NT-HT-003 — GĐ3: hook nhận mọi tham số đường dẫn (tài sản theo :code), không chỉ :id dạng số
// [2026-12-19 10:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-29: `docMotPhia` — bản ghi của nhiều phía (chuyển kho: xuất, nhận): lệnh GET đọc được khi làm việc ở MỘT phía; lệnh ghi vẫn theo `tra`
// [2026-12-20 11:23 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — K08: tra nhận thêm thân yêu cầu (đã qua schema) cho lệnh theo LÔ không có mã trên đường dẫn
type TraChiNhanh = (tenantId: string, thamSo: Readonly<Record<string, string>>, than?: unknown) => Promise<string | string[] | undefined>;
export interface ChiNhanhBanGhi { url: RegExp; tra: TraChiNhanh; docMotPhia?: TraChiNhanh }
const soBanGhi: ChiNhanhBanGhi[] = [];
export function dangKyChiNhanhBanGhi(def: ChiNhanhBanGhi): void { soBanGhi.push(def); }
/** Mã số dạng bigint của tham số đường dẫn, hoặc null khi không phải số (không đưa chuỗi lạ vào ::bigint). */
export const soId = (v: string | undefined): string | null => (v && /^\d{1,18}$/.test(v) ? v : null);

/** Danh sách mã chi nhánh từ các dòng `{ c }` của truy vấn (bỏ dòng null). */
export const motMa = (sqlRows: { c: string | null }[]): string[] => sqlRows.map((r) => r.c).filter((c): c is string => !!c);
/** Tra theo một bảng của đơn vị có cột mã chi nhánh (mặc định `branch_code`) và khoá số `id` — phân hệ dùng lại khi đăng ký. */
export const theoBang = (bang: string, cot = 'branch_code') =>
  async (t: string, p: Readonly<Record<string, string>>) => {
    const id = soId(p.id);
    return id ? motMa((await sql<{ c: string }>`SELECT ${sql.ref(cot)} AS c FROM ${sql.table(bang)} WHERE tenant_id = ${t} AND id = ${id}`.execute(db)).rows) : [];
  };
// [2026-12-19 03:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-25 (P1 B-lite, 82 §4): MỌI lệnh theo mã của KHO01 tính chi nhánh theo phía
// của bản ghi. Trước đây chỉ receive / unreceive (đích) và :id, cancel, reject (nguồn) có đăng ký: ship, split-z, adjust, adjust-confirm,
// adjust-approve, adjust-cancel, einvoice rơi về header X-Chi-Nhanh (người kho nhận duyệt xuất / điều chỉnh được kho nguồn), còn reject — việc
// của bên nhận — lại gác theo chi nhánh xuất. Nay: bốn lệnh của bên nhận theo đích; MỌI lệnh khác dưới /:id (kể cả lệnh thêm sau) theo nguồn,
// để lệnh mới không bao giờ rơi về header. Test: apps/api/test/kho01-pham-vi-theo-phia.test.ts.
// [2026-12-19 05:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-26: `return` (PHASE-048 W4a, phiếu trả hàng đã nhận) là lệnh của bên nhận ⇒ theo đích; lệnh bên nhận mới thêm vào đây kèm ca test
// [2026-12-19 09:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-28: settle (PHASE-048 W4b, biên bản chênh lệch) do bên nhận lập ⇒ gác theo đích
const LENH_BEN_NHAN = 'receive|unreceive|reject|adjust-confirm|return|settle';
dangKyChiNhanhBanGhi({ url: new RegExp(`^/api/v1/kho/transfers/:id/(${LENH_BEN_NHAN})$`), tra: theoBang('stock_transfer_docs', 'to_branch_code') });
dangKyChiNhanhBanGhi({ url: new RegExp(`^/api/v1/kho/transfers/:id(/(?!(${LENH_BEN_NHAN})$)[^/]+)?$`), tra: theoBang('stock_transfer_docs', 'from_branch_code'),
  docMotPhia: async (t, p) => [...await theoBang('stock_transfer_docs', 'from_branch_code')(t, p), ...await theoBang('stock_transfer_docs', 'to_branch_code')(t, p)] });
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/kho\/kiem-ke\/:id(\/.*)?$/, tra: theoBang('stock_counts') });
// Phiếu nhập tay của lõi (/vouchers/:id — sửa, duyệt, xem): mã = id của sự việc kế toán.
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/vouchers\/:id(\/.*)?$/, tra: async (t, p) => { const id = soId(p.id); return id ? motMa((await sql<{ c: string }>`
  SELECT b.code AS c FROM accounting_events e JOIN branches b ON b.id = e.branch_id WHERE e.tenant_id = ${t} AND e.id = ${id}`.execute(db)).rows) : []; } });
// [2026-12-30 07:11 PM Nguyễn Văn Thủy] DOC-THEO-MA — xem chứng từ / xem hạch toán theo mã (/documents/:id…): chi nhánh của chính chứng từ, như /vouchers/:id.
//   Trước đây lệnh không đăng ký nên người bị giới hạn chi nhánh bị bỏ documents:read → kế toán chi nhánh 403 khi mở phiếu số dư, phiếu của mình (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/documents\/:id(\/(?!confirm-receipt$)[^/]+)?$/, tra: async (t, p) => { const id = soId(p.id); return id ? motMa((await sql<{ c: string }>`
  SELECT b.code AS c FROM accounting_events e JOIN branches b ON b.id = e.branch_id WHERE e.tenant_id = ${t} AND e.id = ${id}`.execute(db)).rows) : []; } });
// [2026-12-30 08:00 PM Nguyễn Văn Thủy] VFER-V6 — thử luồng Bán theo vai 30/12: phiếu bán / trả nhập tay theo mã (xem, trình duyệt, duyệt, tách Z)
//   chưa khai chi nhánh của bản ghi (tra ở business_documents — app không đọc được bảng riêng của phân hệ) → mọi vai phạm vi chi nhánh 403 phieu-ban:read khi mở phiếu, cả luồng trình duyệt bán kẹt (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/m\/phieu-ban\/docs\/:id(\/[^/]+)?$/, tra: async (t, p) => (/^[0-9a-f-]{36}$/i.test(p.id ?? '') ? motMa((await sql<{ c: string }>`
  SELECT branch_code AS c FROM business_documents WHERE tenant_id = ${t} AND doc_ref = ${'phieu-ban.doc:' + p.id}`.execute(db)).rows) : []) });
// [2026-12-30 08:41 PM Nguyễn Văn Thủy] VFER-V6 — báo giá phiếu bán gọi chi nhánh bằng tham số `branch` (khuôn module) — chưa nhận ⇒ người lập phiếu 403, giá / thuế không tự điền (đóng góp)
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/m\/phieu-ban\/quote$/, tra: async (_t, _p, q) => tachMa((q as { branch?: unknown } | null | undefined)?.branch) });

// [2026-12-20 11:23 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — K08 (chủ dự án chốt 20/12): xác nhận / bỏ xác nhận đã nhận tiền là việc của bên NHẬN; lô có một phiếu ngoài phạm vi thì 403 cả lô
/** Chi nhánh nhận của các phiếu chuyển tiền theo mã sự việc. Mã lạ hay không phải phiếu chuyển tiền → không có dòng, lệnh tự báo lỗi. */
const chiNhanhNhanTien = async (t: string, ids: unknown[]) => {
  const ma = ids.map((x) => soId(String(x))).filter((x): x is string => !!x);
  return ma.length ? motMa((await sql<{ c: string | null }>`
    SELECT DISTINCT payload->>'toBranchCode' AS c FROM accounting_events
     WHERE tenant_id = ${t} AND id = ANY(${ma}::bigint[]) AND doc_type = 'cash_transfer'`.execute(db)).rows) : [];
};
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/documents\/:id\/confirm-receipt$/, tra: (t, p) => chiNhanhNhanTien(t, [p.id]) });
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/documents\/confirm-receipts$/, tra: (t, _p, than) => {
  const ids = (than as { ids?: unknown } | null | undefined)?.ids;
  return chiNhanhNhanTien(t, Array.isArray(ids) ? ids : []);
} });

/** docKey của yêu cầu: thân (docKey, documents[].docKey) và tham số :docKey — chứng từ đã có trong sổ thì lấy chi nhánh của nó. */
function docKeysCuaYeuCau(req: FastifyRequest): string[] {
  const out = new Set<string>();
  const take = (o: unknown) => { const k = o && typeof o === 'object' ? (o as { docKey?: unknown }).docKey : undefined; if (typeof k === 'string' && k) out.add(k); };
  take(req.body);
  take(req.params);
  // [2026-12-30 08:49 PM Nguyễn Văn Thủy] VFER-V6 — lệnh GET hỏi theo docKey trên truy vấn (vd phân lô của phiếu): chi nhánh của chính chứng từ, không tước quyền đọc (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  if (req.method === 'GET') take(req.query);
  const docs = req.body && typeof req.body === 'object' ? (req.body as { documents?: unknown }).documents : undefined;
  if (Array.isArray(docs)) docs.forEach(take);
  return [...out];
}

/**
 * Chi nhánh của các bản ghi yêu cầu chạm tới (đọc ở máy chủ). Rỗng = yêu cầu không chạm bản ghi đã có.
 * `phamVi` = chi nhánh người gọi làm việc (null = không giới hạn): GET bản ghi nhiều phía chỉ tính các phía nằm trong phạm vi; không phía nào
 * trong phạm vi thì tính đủ các phía để bước sau chặn.
 */
async function chiNhanhBanGhi(req: FastifyRequest, tenantId: string, phamVi: readonly string[] | null): Promise<string[]> {
  const out = new Set<string>();
  const keys = docKeysCuaYeuCau(req);
  if (keys.length) {
    const { rows } = await sql<{ c: string }>`
      SELECT DISTINCT b.code AS c FROM accounting_events e JOIN branches b ON b.id = e.branch_id
       WHERE e.tenant_id = ${tenantId} AND e.doc_key = ANY(${keys}::text[])`.execute(db);
    for (const c of motMa(rows)) out.add(c);
  }
  const url = req.routeOptions?.url ?? '';
  const raw = (req.params ?? {}) as Record<string, unknown>;
  const thamSo = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]));
  for (const r of soBanGhi) {
    if (!r.url.test(url)) continue;
    const motPhia = req.method === 'GET' && phamVi ? r.docMotPhia : undefined;
    // [2026-12-20 01:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-33: lệnh GET không có thân: đưa tham số truy vấn (vd docRef) cho hàm tra
    const c = await (motPhia ?? r.tra)(tenantId, thamSo, req.method === 'GET' ? req.query : req.body);
    const ds = Array.isArray(c) ? c : c ? [c] : [];
    const trong = motPhia && phamVi ? ds.filter((x) => phamVi.includes(x)) : [];
    for (const x of trong.length ? trong : ds) out.add(x);
  }
  return [...out];
}

type Nguon = 'ban-ghi' | 'than' | 'dang-lam' | 'khong';
// [2026-12-10 12:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-107: shop NHẬN duyệt đề nghị điều chuyển KHO04 trên máy bán → lập phiếu chuyển kho KHO01
// xuất từ shop gửi. Chỉ lệnh POST /api/v1/kho/transfers có `deNghiId`: đề nghị phải đang "Đang lập chuyển kho" do CHÍNH người gọi giữ chỗ
// (bước prepare, còn hạn 2 phút), đúng chi nhánh gửi / nhận và đúng dòng hàng (mã + số lượng) → yêu cầu tính ở chi nhánh NHẬN (quyền
// kho:transfer-create tại shop nhận). Sai bất kỳ điều nào → 403, không rơi về cách cũ. Không có `deNghiId` → giữ nguyên luật cũ (đóng góp)
const DE_NGHI_TTL_MS = 120_000;
type DeNghiRow = { branch_code: string; to_branch_code: string; status: string; intent: { by?: string; at?: string } | null; lines: { sku: string; qty: number }[] };
async function chiNhanhTheoDeNghi(req: FastifyRequest, auth: AuthContext): Promise<string | null> {
  if (req.method !== 'POST' || req.routeOptions?.url !== '/api/v1/kho/transfers') return null;
  const b = (req.body && typeof req.body === 'object' ? req.body : {}) as { deNghiId?: unknown; fromBranchCode?: unknown; toBranchCode?: unknown; lines?: unknown };
  if (b.deNghiId === undefined || b.deNghiId === '') return null;
  const id = soId(typeof b.deNghiId === 'string' ? b.deNghiId : String(b.deNghiId));
  const tuChoi = (why: string) => Errors.forbidden(`Không lập được phiếu chuyển kho theo đề nghị: ${why} (BRANCH_OUT_OF_SCOPE)`);
  if (!id) throw tuChoi('mã đề nghị không hợp lệ');
  const co = (await sql<{ r: string | null }>`SELECT to_regclass('mod_de_nghi_dieu_chuyen.phieu')::text AS r`.execute(db)).rows[0]?.r;
  if (!co) throw tuChoi('module Đề nghị điều chuyển chưa bật');
  const r = (await sql<DeNghiRow>`
    SELECT branch_code, to_branch_code, status, intent, lines FROM mod_de_nghi_dieu_chuyen.phieu WHERE tenant_id = ${auth.tenantId} AND id = ${id}::bigint`.execute(db)).rows[0];
  if (!r) throw tuChoi('không có đề nghị');
  if (r.status !== 'approved' || r.intent?.by !== auth.actor || !r.intent.at || Date.now() - Date.parse(r.intent.at) > DE_NGHI_TTL_MS) throw tuChoi('đề nghị không ở bước duyệt của bạn');
  if (b.fromBranchCode !== r.branch_code || b.toBranchCode !== r.to_branch_code) throw tuChoi('chi nhánh gửi / nhận không khớp đề nghị');
  const tong = (ls: unknown) => {
    const m = new Map<string, number>();
    for (const l of Array.isArray(ls) ? ls as { sku?: unknown; qty?: unknown }[] : []) m.set(String(l.sku ?? ''), (m.get(String(l.sku ?? '')) ?? 0) + Number(l.qty ?? 0));
    return m;
  };
  const can = tong(r.lines), gui = tong(b.lines);
  if (can.size !== gui.size || [...can].some(([sku, q]) => gui.get(sku) !== q)) throw tuChoi('dòng hàng không khớp đề nghị');
  return r.to_branch_code;
}

/**
 * Chi nhánh của yêu cầu = chi nhánh ghi trong thân ∪ chi nhánh của bản ghi đã có (cả hai phải được phép: sửa phiếu kiểm chi nhánh cũ
 * lẫn mới). Chỉ khi không có cả hai mới dùng chi nhánh đang làm việc (header) — header không bao giờ đè bản ghi.
 */
async function chiNhanhCuaYeuCau(req: FastifyRequest, auth: AuthContext, phamVi: readonly string[] | null): Promise<{ ma: string[]; nguon: Nguon; dangLam: string }> {
  const h = req.headers['x-chi-nhanh'];
  const dangLam = typeof h === 'string' ? decodeURIComponent(h).trim() : '';
  const theoDeNghi = await chiNhanhTheoDeNghi(req, auth);
  if (theoDeNghi) return { ma: [theoDeNghi], nguon: 'than', dangLam };
  const than = maTrongThan(req.body);
  const banGhi = await chiNhanhBanGhi(req, auth.tenantId, phamVi);
  if (banGhi.length) return { ma: [...new Set([...than, ...banGhi])], nguon: 'ban-ghi', dangLam };
  if (than.length) return { ma: than, nguon: 'than', dangLam };
  return dangLam ? { ma: [dangLam], nguon: 'dang-lam', dangLam } : { ma: [], nguon: 'khong', dangLam };
}

/* ───────────────────────────── phạm vi đọc ───────────────────────────── */

/** Tên tham số lọc chi nhánh trong querystring: nhiều mã (cách nhau dấu phẩy) và một mã. Lệnh danh sách / báo cáo mới đặt đúng tên này. */
export const THAM_SO_CHI_NHANH = { nhieu: ['branchCodes', 'branches'], mot: ['branchCode'] } as const;
// [2026-12-29 05:33 PM Nguyễn Văn Thủy] VFER-G3B — khuôn chung cho tham số nhiều chi nhánh: nhận 'A,B' hoặc mảng, trả mảng mã (trống = không lọc). Lệnh đọc khai `branchCodes: thamSoChiNhanh` là đủ: tầng này tự điền / ép phạm vi người xem (đóng góp)
export const thamSoChiNhanh = z.union([z.string(), z.array(z.string())]).optional()
  .transform((v) => { const ds = tachMa(v); return ds.length ? ds : undefined; });

type ZodLike = { safeParse?: (v: unknown) => { success: boolean; data?: unknown }; shape?: Record<string, unknown>; _def?: { schema?: unknown; innerType?: unknown } };
function shapeOf(s: unknown): Record<string, unknown> | null {
  for (let x = s as ZodLike | undefined, i = 0; x && i < 5; i++) {
    if (x.shape && typeof x.shape === 'object') return x.shape;
    x = (x._def?.schema ?? x._def?.innerType) as ZodLike | undefined;
  }
  return null;
}
/** Tham số sau khi qua schema là mảng (transform tách dấu phẩy) hay chuỗi — ghi lại đúng dạng route đọc. */
const dangMang = (t: unknown): boolean => { const r = (t as ZodLike).safeParse?.('A,B'); return !!r?.success && Array.isArray(r.data); };
const tachMa = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.split(',') : []).map((x) => x.trim()).filter(Boolean);

/**
 * Ép tham số lọc chi nhánh của lệnh đọc về phạm vi: chọn ∩ phạm vi; không chọn = cả phạm vi (lệnh chỉ nhận một mã: chi nhánh đang làm
 * việc nếu trong phạm vi, không thì chi nhánh đầu của phạm vi). Chọn ngoài phạm vi → 403. Trả các chi nhánh lệnh sẽ đọc; null = lệnh
 * không có tham số lọc chi nhánh.
 */
function locThamSoChiNhanh(req: FastifyRequest, phamVi: readonly string[], dangLam: string): string[] | null {
  const shape = shapeOf((req.routeOptions?.schema as { querystring?: unknown } | undefined)?.querystring);
  if (!shape) return null;
  const nhieu = THAM_SO_CHI_NHANH.nhieu.find((k) => k in shape);
  const mot = THAM_SO_CHI_NHANH.mot.find((k) => k in shape);
  if (!nhieu && !mot) return null;
  const query = (req.query ?? {}) as Record<string, unknown>;
  const xin = [...new Set([...(nhieu ? tachMa(query[nhieu]) : []), ...(mot ? tachMa(query[mot]) : [])])];
  const ngoai = xin.filter((c) => !phamVi.includes(c));
  if (ngoai.length) throw Errors.forbidden(`Bạn chỉ xem được chi nhánh ${phamVi.join(', ')} — không xem được ${ngoai.join(', ')} (BRANCH_OUT_OF_SCOPE)`);
  if (nhieu) {
    const ds = xin.length ? xin : [...phamVi];
    query[nhieu] = dangMang(shape[nhieu]) ? ds : ds.join(',');
    if (mot) delete query[mot];
    return ds;
  }
  const chon = xin[0] ?? (phamVi.includes(dangLam) ? dangLam : phamVi[0]!);
  query[mot!] = chon;
  return [chon];
}

/** Quyền đọc dữ liệu toàn đơn vị — bỏ khỏi yêu cầu đọc không lọc được theo chi nhánh của người bị giới hạn chi nhánh. */
const QUYEN_DOC_DU_LIEU: readonly Permission[] = ['ledger:read', 'reports:read', 'documents:read'];
function boQuyenDocDuLieu(auth: AuthContext): void {
  const set = auth.permissions as Set<Permission>;
  for (const g of QUYEN_DOC_DU_LIEU) { set.delete(g); for (const p of impliedBy(g)) set.delete(p as Permission); }
}

/* ───────────────────────────── một ghế cho mỗi lần ghi ───────────────────────────── */
// [2026-12-24 04:12 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — một ghế cho mỗi lần ghi (thiết kế docs/dac-ta-nghiep-vu/khong-gian-lam-viec/YC-L1-BL23-1-MOT-GHE-MOI-LAN-GHI.md, chủ chốt Q-SEAT-1…4 24/12)
/** Cờ đơn vị: bật thì lệnh ghi của người dùng phải mang ghế (D4). Tắt mặc định (Q-SEAT-1). */
export const KHOA_GHE_BAT_BUOC = 'bizcity.phan_quyen.ghe_bat_buoc_khi_ghi';
registerCoreSetting({
  key: KHOA_GHE_BAT_BUOC, label: 'Bắt buộc chọn ghế khi ghi (một ghế cho mỗi lần ghi)', owner: 'core', class: 'B', scopes: ['tenant'],
  storage: 'setting_values', valueType: 'enum(on|off)', default: JSON.stringify('off'), permission: 'settings:write',
});
/** Header ghế của lõi (WSF-1): id ghế của lõi, hoặc id dòng gán. */
export const HEADER_GHE = 'x-bizcity-seat';
const PHUONG_THUC_DOC = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Không áp: đăng nhập, ghế và phạm vi của chính mình, báo lỗi hệ thống, quản trị site (Q-SEAT-3: không gắn chi nhánh). */
// [2026-12-29 08:51 PM Johnny Chu - Chu Hoàng Anh] DOC-CHUNG — lệnh ĐỌC không theo chi nhánh vì là cấu hình chung toàn đơn vị hoặc của riêng người gọi
//   (đo 29/12: kế toán trưởng vùng bị chặn nhầm cả khung trang). Thêm lệnh mới vào đây chỉ khi nó KHÔNG trả số liệu chứng từ / sổ theo chi nhánh (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
const DOC_CHUNG: readonly RegExp[] = [
  /^\/api\/v1\/notifications$/, /^\/api\/v1\/queue\/(summary|items|mine)$/, /^\/api\/v1\/documents\/my-drafts$/,
  /^\/api\/v1\/accounting\/profile$/, /^\/api\/v1\/posting\/policy\/versions$/, /^\/api\/v1\/payment-request-settings$/, /^\/api\/v1\/purchase\/settings$/,
  /^\/api\/v1\/voucher-templates$/, /^\/api\/v1\/connections$/, /^\/api\/v1\/stock\/hierarchy$/, /^\/api\/v1\/periods$/,
  // [2026-12-29 10:11 PM Johnny Chu - Chu Hoàng Anh] DOC-CHUNG — đo lại 22:08: thêm cấu hình / danh mục chung (chia sẻ bộ lọc, sao lưu, kiểm chuẩn, bảng rà soát,
  //   danh mục nhân sự, cài đặt phiếu bán / POS). Số liệu nhân sự / POS theo chi nhánh KHÔNG vào đây — phân hệ khai branchCodes (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  /^\/api\/v1\/views\/share-roles$/, /^\/api\/v1\/default-data\/backups$/, /^\/api\/v1\/conformance\/(runs|runs\/latest|rulepacks)$/, /^\/api\/v1\/system\/review-board$/, /^\/api\/v1\/evidence\/verify$/,
  // [2026-12-30 03:28 AM Johnny Chu - Chu Hoàng Anh] VFER-D1 — quét 403: đợt trả lương (lịch các đợt, panel của màn Cài đặt nhân sự) là cấu hình chung như cai-dat, bị sót (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  /^\/api\/v1\/m\/nhan-su\/(ca|cai-dat|danh-muc|don-vi-bhxh|vung-luong|chuc-vu|dot-tra-luong)$/, /^\/api\/v1\/m\/phieu-ban\/order-settings$/, /^\/api\/v1\/m\/pos\/(admin\/settings|sale-settings)$/,
  // [2026-12-30 12:38 AM Johnny Chu - Chu Hoàng Anh] VFER-G3B — khối phạm vi của bàn làm việc (/ban-lam-viec/pham-vi, /so-pham-vi) tự giới hạn theo ghế của người xem (seatWhere): quyền tại chi nhánh đang làm
  //   phải có mặt cho lệnh con (khối Số của phạm vi gọi pos.report.data-completeness — GĐCN có pos:report theo chi nhánh mà khối báo thiếu) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  /^\/api\/v1\/ban-lam-viec\/(pham-vi|so-pham-vi)$/,
  // [2026-12-30 05:03 AM Johnny Chu - Chu Hoàng Anh] VFER-D1 — quét 403 GĐCN: cài đặt + nhật ký cài đặt hoá đơn điện tử, tổng quan chính sách điểm là cấu hình chung
  //   của đơn vị (không số liệu chứng từ chi nhánh) — đọc bằng quyền tại chi nhánh đang làm. Báo cáo điểm khai branchCodes nên không vào đây (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  /^\/api\/v1\/m\/hoa-don-dien-tu\/(cai-dat|nhat-ky)$/, /^\/api\/v1\/m\/loyalty\/policies$/,
  // [2026-12-30 07:23 PM Nguyễn Văn Thủy] VFER-V6 — thử luồng Mua theo vai 30/12: hợp đồng mua (danh mục hợp đồng công ty quản lý tập trung), số phiếu dự kiến,
  //   NCC có phải nội bộ là cấu hình chung — bộ phận mua / thủ kho / KT hàng hoá / KTT phạm vi chi nhánh bị 403 khi mở form phiếu nhập, màn MH29 (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  // [2026-12-30 08:16 PM Nguyễn Văn Thủy] VFER-V6 — số phiếu chuyển kho dự kiến là dãy chung, không theo chi nhánh: thủ kho 403 khi mở form (đóng góp)
  // [2026-12-30 11:51 PM Nguyễn Văn Thủy] VFER-V6 — danh sách tờ khai GTGT: quyền tại chi nhánh đang làm, service tự lọc theo phạm vi (kế toán thuế phạm vi chi nhánh 403) (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  /^\/api\/v1\/vat-returns$/,
  // [2026-12-31 01:18 AM Nguyễn Văn Thủy] VFER-V6 — quét 403 31/12: bảng giá mua theo NCC (MH bảng giá, form đặt hàng) là danh mục giá chung công ty — bộ phận mua phạm vi chi nhánh 403 (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  /^\/api\/v1\/purchase\/supplier-products$/,
  // [2026-12-31 01:47 AM Nguyễn Văn Thủy] VFER-V6 — bộ lọc BH29 (cây cơ cấu, nhãn, nhóm hàng) là danh mục chung — GĐ chi nhánh 403 (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  /^\/api\/v1\/bieu-do\/bo-loc$/,
  /^\/api\/v1\/kho\/transfers\/so-du-kien$/, /^\/api\/v1\/purchase\/(so-du-kien|contracts|contracts\/detail|contracts\/appendices|internal-partner\/:code)$/,
  // [2026-12-31 06:40 PM Nguyễn Văn Thủy] VFER-V6 — hoá đơn đầu vào (MH22) là sổ hoá đơn của công ty theo MST nhận, không có chi nhánh: KT hàng hoá phạm vi chi nhánh
  //   lập được hoá đơn nhưng 403 khi mở danh sách / một hoá đơn / form phiếu nhập lấy từ hoá đơn — đọc bằng quyền tại chi nhánh đang làm (giao quyền: Nguyễn Văn Thủy đóng dấu thay) (đóng góp)
  /^\/api\/v1\/purchase\/invoices(\/(:id|:id\/related|:id\/goi-y-thay-doi|thay-the|buyer-tax-codes|posting-options|latest-date|scan\/config|bridge\/status))?$/, /^\/api\/v1\/purchase\/invoice-aliases$/,
];
const laDocChung = (req: FastifyRequest): boolean => DOC_CHUNG.some((r) => r.test(req.routeOptions?.url ?? ''));
const MIEN_GHE: readonly RegExp[] = [/^\/api\/v1\/auth\//, /^\/api\/v1\/quyen-chi-nhanh(\/|$)/, /^\/api\/v1\/system\/loi\//, /^\/_sites\//];
const MUC_DICH = ['operate', 'approve', 'report', 'export'] as const;
let routeCaNhan: Set<string> | null = null;
/** Lệnh của action cá nhân (không cần quyền nghiệp vụ: phiếu dở của tôi, chọn ghế…): không bắt mang ghế. */
function laActionCaNhan(req: FastifyRequest): boolean {
  routeCaNhan ??= new Set(listActions().filter((d) => d.permission === 'public' || d.permission === 'core:signed-in')
    .flatMap((d) => (d.expose.http ? [`${d.expose.http.method} ${d.expose.http.path}`] : [])));
  return routeCaNhan.has(`${req.method} ${req.routeOptions?.url ?? ''}`);
}
/**
 * Lệnh ghi của người dùng: có header ghế ⇒ ghế phải của người gọi và còn dùng được (mã của lõi), chi nhánh của yêu cầu nằm trong nơi của
 * ghế (WS-OUT-OF-SCOPE); trả tập quyền ghế có, để phiên chỉ giữ các quyền đó. Không header ⇒ cờ bật thì WS-SEAT-REQUIRED, tắt thì như cũ (null).
 */
async function apGhe(req: FastifyRequest, auth: AuthContext): Promise<Set<Permission> | null> {
  if (PHUONG_THUC_DOC.has(req.method) || MIEN_GHE.some((r) => r.test(req.routeOptions?.url ?? ''))) return null;
  const h = req.headers[HEADER_GHE];
  const id = typeof h === 'string' ? h.trim() : '';
  if (!id) {
    if (laActionCaNhan(req) || (await getSetting(db, auth.tenantId, KHOA_GHE_BAT_BUOC)).value !== 'on') return null;
    throw new AppError('VALIDATION_ERROR', 'Chọn một ghế làm việc trước khi ghi — mở dải ghế, chọn ghế rồi gửi lại (WS-SEAT-REQUIRED)', 400, { reason: 'WS-SEAT-REQUIRED' });
  }
  const ws = await openWorkspace(db, auth, { seat: id });
  const ghe = requireSeatOf(ws); // lõi báo WS-SEAT-UNKNOWN / WS-SEAT-REVOKED / WS-SEAT-EXPIRED / WS-SEAT-UPCOMING / … — không tự tính lại (D1)
  if (ghe.branchCodes) {
    const ngoai = (await chiNhanhCuaYeuCau(req, auth, null)).ma.filter((c) => !ghe.branchCodes!.includes(c));
    if (ngoai.length) {
      throw new AppError('FORBIDDEN', `Ghế ${ghe.roleLabel} chỉ làm việc ở ${ghe.branchCodes.join(', ') || '(chưa có chi nhánh)'} — không ghi được ở ${ngoai.join(', ')}; chọn ghế ở chi nhánh đó (WS-OUT-OF-SCOPE)`, 403,
        { reason: 'WS-OUT-OF-SCOPE', seat: ghe.id, branches: ngoai });
    }
  }
  const uid = userIdOf(auth);
  const them = uid ? Object.values((await quyenTaiTungChiNhanh(auth, uid)).theoChiNhanh).flat() : [];
  const co = new Set<Permission>();
  for (const p of new Set<Permission>([...auth.permissions, ...them])) {
    for (const m of MUC_DICH) if ((await seatScope(ws, ghe, p, m)).kind !== 'empty') { co.add(p); break; }
  }
  return co;
}
/** Phiên chỉ còn quyền của ghế: quyền cộng theo chi nhánh hay của vai trò khác không vượt ghế. */
const chiGiuQuyenGhe = (auth: AuthContext, co: ReadonlySet<Permission>): void => {
  const set = auth.permissions as Set<Permission>;
  for (const p of [...set]) if (!co.has(p)) set.delete(p);
};

// [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — KHÔNG GIAN LÀM VIỆC: người giữ nhiều vai trò (chủ đơn vị = mọi vai trò của đơn vị) chọn tạm một số vai trò ở
//   header; phiên chỉ còn quyền của các vai trò đã chọn (menu, Bàn làm việc, nút đổi theo). Chỉ THU HẸP, không bao giờ nới; bỏ header là trở lại đủ quyền (đóng góp)
/** Header không gian làm việc: mã các vai trò đang chọn, cách nhau dấu phẩy. */
export const HEADER_KHONG_GIAN = 'x-ketoan-khong-gian';
export interface VaiKhongGian { ma: string; ten: string; nen: boolean; baseRole: string; quyen: string[] }
const demKhongGian = new Map<string, { het: number; vai: VaiKhongGian[] }>();
/** Vai trò chọn được làm không gian: chủ đơn vị = mọi vai trò đang dùng của đơn vị; người khác = vai trò đang được gán (mọi nơi). */
export async function vaiKhongGian(auth: AuthContext): Promise<VaiKhongGian[]> {
  const uid = userIdOf(auth), chu = laChuDonVi(auth), khoa = `${auth.tenantId}:${uid}:${chu}`;
  const c = demKhongGian.get(khoa);
  if (c && c.het > Date.now()) return c.vai;
  const { rows } = await sql<{ ma: string; ten: string; base_role: string | null; quyen: string[] }>`
    SELECT r.code AS ma, r.label AS ten, r.base_role,
           coalesce(array_agg(x.permission ORDER BY x.permission) FILTER (WHERE x.permission IS NOT NULL), '{}') AS quyen
      FROM tenant_roles r
      LEFT JOIN tenant_role_rules x ON x.tenant_id = r.tenant_id AND x.tenant_role_id = r.id AND x.effect = 'allow' AND x.removed_at IS NULL
     WHERE r.tenant_id = ${auth.tenantId} AND r.is_active AND r.kind = 'job'
       AND (${chu} OR EXISTS (SELECT 1 FROM user_role_assignments a WHERE a.tenant_id = r.tenant_id AND a.tenant_role_id = r.id AND a.user_id::text = ${uid ?? ''}
              AND a.revoked_at IS NULL AND ${await dangHieuLuc('a')}))
     GROUP BY r.id, r.code, r.label, r.base_role
     ORDER BY (r.code LIKE 'vitri_%') DESC, r.label`.execute(db);
  const vai = rows.map((r) => ({ ma: r.ma, ten: r.ten, nen: r.ma.startsWith('vitri_'), baseRole: r.base_role ?? 'staff', quyen: r.quyen }));
  demKhongGian.set(khoa, { het: Date.now() + 15_000, vai });
  return vai;
}
/** Quyền của không gian đang chọn trên yêu cầu (null = không chọn ⇒ đủ quyền). */
export async function quyenKhongGian(req: FastifyRequest, auth: AuthContext): Promise<Set<Permission> | null> {
  const h = req.headers[HEADER_KHONG_GIAN];
  const ma = (typeof h === 'string' ? h : '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!ma.length) return null;
  const chon = (await vaiKhongGian(auth)).filter((v) => ma.includes(v.ma));
  if (!chon.length) return null; // mã cũ của người khác trên cùng máy / vai trò đã thu hồi: bỏ qua, không thu hẹp nhầm
  return effectivePermissionsWithTenantRoles([], { baseRoles: [...new Set(chon.map((v) => v.baseRole as Role))], allow: chon.flatMap((v) => v.quyen), deny: [] });
}
const KHONG_GIAN = new WeakMap<AuthContext, Set<Permission>>();
// [2026-12-26 03:49 PM Nguyễn Văn Thủy] HT12-CHUAN — không gian của YÊU CẦU (khoá theo ngữ cảnh yêu cầu): nguồn việc trên bàn làm việc không có auth vẫn biết đang ở không gian nào (đóng góp)
const KG_YEU_CAU = new WeakMap<object, Set<Permission>>();
/** Quyền không gian của yêu cầu đang chạy (null = không chọn không gian / ngoài yêu cầu). */
// [2026-12-26 06:30 PM Nguyễn Văn Thủy] PHAN-QUYEN — gác route dùng chung cho nhiều màn: có MỘT trong các quyền là được (khoá xem của từng màn gọi API này) (đóng góp)
/** preHandler: người gọi có ít nhất một trong các quyền. */
export const coMotTrong = (...ps: Permission[]) => async (req: FastifyRequest): Promise<void> => {
  const auth = req.auth;
  if (!auth) throw Errors.unauthorized();
  if (!ps.some((p) => auth.permissions.has(p))) throw Errors.forbidden(`Cần một trong các quyền: ${ps.join(', ')}`);
};
export const khongGianYeuCau = (): Set<Permission> | null => { const rc = currentRequest(); return rc ? KG_YEU_CAU.get(rc) ?? null : null; };
/** Quyền không gian của phiên yêu cầu (đã áp ở móc; khoá theo auth của yêu cầu — action đọc qua ctx.legacyAuth). */
export const khongGianCua = (auth: AuthContext): Set<Permission> | null => KHONG_GIAN.get(auth) ?? null;
const chiGiuKhongGian = (auth: AuthContext, u: ReadonlySet<Permission>): void => {
  const set = auth.permissions as Set<Permission>;
  for (const p of [...set]) if (!u.has(p)) set.delete(p);
};

async function moc(req: FastifyRequest): Promise<void> {
  const auth = req.auth;
  if (!auth || auth.kind !== 'user') return;
  await damBaoVaiTroNen(auth.tenantId, req.log); // [2026-12-26 06:05 PM Nguyễn Văn Thủy] HT12-CHUAN — đơn vị mới có vai trò nền ngay lần gọi đầu (đóng góp)
  // [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — chi nhánh của phiên vé máy bán áp cho mọi tài khoản, kể cả chủ đơn vị: đó là phạm vi của PHIÊN (cửa hàng cấp vé), không phải của người (đóng góp)
  // [2026-12-24 04:12 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — cổng ghế trước, áp cả Chủ đơn vị (Q-SEAT-2)
  // [2026-12-24 06:30 PM Nguyễn Văn Thủy] DEV-MERGE — gộp main vào dev: giữ cả vé máy bán (SEC-08) lẫn cổng ghế (đóng góp)
  const ve = await chiNhanhCuaPhien(req, auth);
  const ghe = await apGhe(req, auth);
  const kg = await quyenKhongGian(req, auth);
  if (kg) { KHONG_GIAN.set(auth, kg); const rc = currentRequest(); if (rc) KG_YEU_CAU.set(rc, kg); }
  if (laChuDonVi(auth)) {
    if (ve) await apChiNhanh(req, auth, ve);
    if (ghe) chiGiuQuyenGhe(auth, ghe);
    if (kg) { chiGiuKhongGian(auth, kg); await checkRouteGuards(req, auth, []); }
    return;
  }
  const cam = await apChiNhanh(req, auth, ve);
  if (ghe) chiGiuQuyenGhe(auth, ghe);
  if (kg) chiGiuKhongGian(auth, kg);
  await checkRouteGuards(req, auth, cam); // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — gác lệnh dùng chung bằng quyền module (route-guards.ts), sau khi áp quyền chi nhánh (đóng góp)
}

// [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — thu phạm vi về chi nhánh của vé; tham số `branch` (khuôn của module máy bán) cũng là chi nhánh yêu cầu nêu (đóng góp)
/**
 * Phạm vi của phiên vé máy bán = chi nhánh của vé ∩ phạm vi theo phân quyền (HT12). Vé ở chi nhánh tài khoản không được làm việc → 403.
 */
function theoVe(q: QuyenChiNhanh, ve: string | null): QuyenChiNhanh {
  if (!ve) return q;
  if (q.branches && !q.branches.includes(ve)) {
    throw Errors.forbidden(`Phiên máy bán của chi nhánh ${ve} nhưng tài khoản không làm việc ở ${ve} — chỉ ở: ${q.branches.join(', ')} (BRANCH_OUT_OF_SCOPE)`);
  }
  return { ...q, branches: [ve] };
}
/** Mã chi nhánh trong tham số `branch` (querystring, thân) — module máy bán gọi chi nhánh bằng tên này (một mã, hoặc nhiều mã cách dấu phẩy). */
function thamSoBranch(req: FastifyRequest): string[] {
  const out = new Set<string>();
  for (const o of [req.query, req.body]) {
    const v = o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>).branch : undefined;
    for (const x of tachMa(v)) out.add(x);
  }
  return [...out];
}

/** Áp quyền theo chi nhánh của yêu cầu; trả luật Cấm của chi nhánh đó (để gác lệnh màn trừ tiếp). `ve` = chi nhánh của phiên vé máy bán (SEC-08). */
async function apChiNhanh(req: FastifyRequest, auth: AuthContext, ve: string | null = null): Promise<string[]> {
  // Hai API phiên trả quyền GỐC (giao diện tự cộng / trừ theo chi nhánh đang làm việc) — không áp trước.
  if (req.routeOptions?.url === '/api/v1/quyen-chi-nhanh' || req.routeOptions?.url === '/api/v1/auth/me') return [];
  const q = theoVe(await quyenTheoChiNhanh(auth), ve);
  // [2026-11-17 04:10 PM khanhtd] NT-HT-003 — GĐ3: ghi phạm vi chi nhánh vào ngữ cảnh xác thực (runtime action, action liệt kê đọc)
  (auth as { branchScope?: readonly string[] | null }).branchScope = q.branches;
  if (!q.branches && !Object.keys(q.camTheoChiNhanh).length) return [];
  const yc = await chiNhanhCuaYeuCau(req, auth, q.branches);
  let { ma } = yc;
  const { nguon } = yc;
  // [2026-11-17 02:25 PM khanhtd] NT-HT-003 — phạm vi đọc: lệnh đọc không theo bản ghi → lọc theo tham số chi nhánh; không lọc được → bỏ quyền đọc dữ liệu
  let khongLocDuoc = false;
  if (q.branches && req.method === 'GET' && nguon !== 'ban-ghi') {
    const loc = locThamSoChiNhanh(req, q.branches, yc.dangLam);
    if (loc) ma = loc;
    // [2026-12-29 08:51 PM Johnny Chu - Chu Hoàng Anh] DOC-CHUNG — lệnh đọc cấu hình chung / của riêng mình: quyền tại chi nhánh đang làm việc (trong phạm vi),
    //   không tước quyền đọc — không trả số liệu chứng từ / sổ của chi nhánh nào (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
    else if (laDocChung(req)) ma = q.branches.includes(yc.dangLam) ? [yc.dangLam] : q.branches.slice(0, 1);
    else { ma = []; khongLocDuoc = true; } // header không cấp quyền đọc cho lệnh trả dữ liệu mọi chi nhánh
  }
  if (ve) ma = [...new Set([...ma, ...thamSoBranch(req)])]; // SEC-08: phiên vé máy bán nêu chi nhánh khác qua `branch` → chặn ở bước dưới
  if (q.branches) {
    const ngoai = ma.filter((c) => !q.branches!.includes(c));
    if (ngoai.length) {
      throw Errors.forbidden(`Bạn không làm việc ở chi nhánh ${ngoai.join(', ')} — chỉ ở: ${q.branches.join(', ')} (BRANCH_OUT_OF_SCOPE)`);
    }
    // Cộng quyền tại chi nhánh của yêu cầu (một chi nhánh; lô nhiều chi nhánh thì chỉ cộng phần chung).
    const sets = ma.map((c) => new Set(q.theoChiNhanh[c] ?? []));
    const chung = sets.length ? [...sets[0]!].filter((p) => sets.every((s) => s.has(p))) : [];
    for (const p of chung) (auth.permissions as Set<Permission>).add(p);
  }
  // Cấm của vai trò gán tại chi nhánh của yêu cầu (lô nhiều chi nhánh: Cấm ở bất kỳ chi nhánh nào) — Cấm thắng, trừ cả quyền của vai trò chính.
  const cam = [...new Set(ma.flatMap((c) => q.camTheoChiNhanh[c] ?? []))];
  for (const p of [...auth.permissions]) if (biCam(cam, p)) (auth.permissions as Set<Permission>).delete(p);
  if (khongLocDuoc) boQuyenDocDuLieu(auth);
  return cam;
}

/** Bảng rà trước khi bật công tắc: ai có lần gán tại chi nhánh / kho / vùng (trừ vai trò Hạn chế), phạm vi sẽ thành gì. */
// [2026-11-17 04:40 PM khanhtd] NT-HT-003 — GĐ5: bảng rà dùng khai triển lần gán của Core; lần gán theo vùng hiện "tại vùng X (n cửa hàng)"
async function raSoat(tenantId: string) {
  const gan = (await lanGanTheoChiNhanh(db, tenantId)).sort((a, b) => a.code.localeCompare(b.code));
  const ids = [...new Set(gan.map((g) => g.user_id))];
  const users = ids.length ? (await sql<{ user_id: string; email: string; full_name: string; role: string }>`
    SELECT u.id::text AS user_id, u.email, u.full_name,
           CASE WHEN u.role = 'owner' OR EXISTS (SELECT 1 FROM user_role_assignments o WHERE o.tenant_id = u.tenant_id AND o.user_id = u.id
             AND o.scope_type = 'tenant' AND o.role = 'owner' AND o.revoked_at IS NULL AND ${await dangHieuLuc('o')})
             THEN 'owner' ELSE u.role END AS role
      FROM users u WHERE u.tenant_id = ${tenantId} AND u.id = ANY(${ids}::bigint[]) ORDER BY u.email`.execute(db)).rows : [];
  const TEN: Record<string, string> = { owner: 'Chủ đơn vị', chief_accountant: 'Kế toán trưởng', accountant: 'Kế toán', viewer: 'Người xem', developer: 'Nhà phát triển', auditor: 'Kiểm soát', staff: 'Nhân viên' }; // [2026-11-17 02:25 PM khanhtd] NT-HT-003 — nhãn vai trò staff
  const by = new Map<string, { userId: string; email: string; fullName: string; role: string; branches: string[]; ganTai: string[]; camTai: string[] }>();
  for (const u of users) by.set(u.user_id, { userId: u.user_id, email: u.email, fullName: u.full_name, role: u.role, branches: [], ganTai: [], camTai: [] });
  const vung = new Map<string, number>();
  for (const x of gan) {
    const o = by.get(x.user_id);
    if (!o) continue;
    const ten = TEN[x.label ?? x.role ?? ''] ?? x.label ?? x.role;
    if (x.scope_type === 'org_unit') { const k = `${x.user_id}|${ten}|${x.nut}`; vung.set(k, (vung.get(k) ?? 0) + 1); }
    else o.ganTai.push(`${ten} tại ${x.scope_type === 'warehouse' ? 'kho của ' : ''}${x.code}`);
    if (x.kind === 'restriction') { if (!o.camTai.includes(x.code)) o.camTai.push(x.code); }
    else if (!o.branches.includes(x.code)) o.branches.push(x.code);
  }
  for (const [k, n] of vung) { const [uid, ten, nut] = k.split('|'); by.get(uid!)!.ganTai.push(`${ten} tại vùng ${nut} (${n} đơn vị)`); /* gồm cả đơn vị nhóm trong nhánh (0174) */ }
  // Chủ đơn vị không bị giới hạn; người chỉ có vai trò Hạn chế tại chi nhánh → mọi chi nhánh (null).
  return [...by.values()].map((o) => ({ ...o, branches: o.role === 'owner' || !o.branches.length ? null : o.branches.sort() }));
}

// [2026-12-21 02:53 PM Võ Hoàng] BL-23 — ghế của chính người gọi, chỉ đọc (UAT66; thiết kế docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bl-23-thiet-ke.md §3) (đóng góp)
export type TrangThaiGhe = 'hieu-luc' | 'chua-toi' | 'het-han' | 'thu-hoi' | 'vai-tro-ngung';
export interface GheDto {
  /** 'chinh' = vai trò chính (users.role); còn lại = id dòng user_role_assignments. */
  id: string; vaiTro: string | null; vaiTroDonVi: string | null; ten: string | null; loai: 'vai-tro' | 'han-che';
  /** Phạm vi; chiNhanh = mã các chi nhánh ghế áp dụng (null = mọi chi nhánh). */
  phamVi: { kieu: string; ma: string | null; ten: string | null; chiNhanh: string[] | null };
  tuNgay: string | null; denNgay: string | null; trangThai: TrangThaiGhe; lyDo: string | null;
  // [2026-12-22 11:25 AM Võ Hoàng] L2-01 — giờ bắt đầu / giờ hết đúng thời điểm (ISO, nửa khoảng: tới giờ hết là đã hết); null = không đặt (đóng góp)
  tuLuc: string | null; denLuc: string | null;
  // [2026-12-24 04:12 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — D2: id ghế của lõi để gửi ở header `x-bizcity-seat`; null = lõi không còn ghế này (hết hạn lâu / thu hồi)
  ghe?: string | null;
}
// [2026-12-22 11:25 AM Võ Hoàng] L2-01 — lõi 0.9.9 (migration 0028) thêm giờ phút cho lần gán; app còn ghim 0.9.8 thì cột chưa có ⇒ lùi về theo ngày (đóng góp)
/** CSDL đã có `user_role_assignments.valid_from_at` / `valid_until` chưa — hỏi một lần mỗi tiến trình. */
let coGioPhut: Promise<boolean> | null = null;
const loiCoGioPhut = (): Promise<boolean> => (coGioPhut ??= sql<{ co: boolean }>`
  SELECT count(*) = 2 AS co FROM pg_attribute
   WHERE attrelid = to_regclass('user_role_assignments') AND attname IN ('valid_from_at', 'valid_until') AND NOT attisdropped`.execute(db)
  .then((r) => Boolean(r.rows[0]?.co), (err: unknown) => { coGioPhut = null; throw new Error('Không đọc được cột giờ phút của lần gán vai trò', { cause: err }); }));
// [2026-12-28 10:25 AM Johnny Chu - Chu Hoàng Anh] YC-L1-L201-1 — SQL tự viết của app đọc giờ phút như lõi (role-assignment.service): lần gán hết giờ trong ngày thì thôi hiệu lực ngay, không đợi nửa đêm
/** Điều kiện "lần gán còn hiệu lực lúc này" cho bí danh `alias`: theo ngày Việt Nam, và theo giờ phút khi CSDL đã có cột 0028. */
async function dangHieuLuc(alias: 'a' | 'o') {
  const c = (cot: string) => sql.ref(`${alias}.${cot}`);
  const ngay = sql`${c('valid_from')} <= ${TODAY_VN} AND (${c('valid_to')} IS NULL OR ${c('valid_to')} >= ${TODAY_VN})`;
  if (!(await loiCoGioPhut())) return ngay;
  return sql`${ngay} AND (${c('valid_from_at')} IS NULL OR ${c('valid_from_at')} <= now()) AND (${c('valid_until')} IS NULL OR ${c('valid_until')} > now())`;
}
// [2026-12-30 01:11 AM Johnny Chu - Chu Hoàng Anh] VFER-D8 — mã vai trò đang hiệu lực của một người (`user:<id>`), dùng cho luật nâng cấp duyệt theo vị trí người lập (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/** Mã các vai trò đang hiệu lực của người `actor` (`user:<id>`), mọi nơi gán. Không phải người dùng → []. */
export async function vaiCuaNguoi(tenantId: string, actor: string): Promise<string[]> {
  const uid = actor.startsWith('user:') ? actor.slice(5) : '';
  if (!/^\d+$/.test(uid)) return [];
  // [2026-12-30 08:25 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — gắn đúng đơn vị được hỏi: gọi ngoài yêu cầu thì RLS lõi trả 0 dòng, luật nâng cấp duyệt lặng lẽ rớt xuống ít cấp hơn
  const { rows } = await trongDonVi(tenantId, async () => sql<{ ma: string }>`
    SELECT DISTINCT r.code AS ma FROM user_role_assignments a JOIN tenant_roles r ON r.tenant_id = a.tenant_id AND r.id = a.tenant_role_id
     WHERE a.tenant_id = ${tenantId} AND a.user_id::text = ${uid} AND a.revoked_at IS NULL AND r.is_active AND ${await dangHieuLuc('a')}`.execute(db));
  return rows.map((r) => r.ma);
}
/** Ngày (giờ Việt Nam) → thời điểm 00:00 của ngày đó. */
const nuaDemVN = (ngay: ReturnType<typeof sql>) => sql`(${ngay})::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'`;
const isoMs = (ms: number | null): string | null => (ms === null ? null : new Date(Math.round(ms)).toISOString());
/** Ghế đã hết hạn / thu hồi / vai trò ngừng chỉ trả trong ngần này ngày gần nhất (danh sách không dài theo lịch sử). */
const GHE_CU_NGAY = 30;
/** Ghế của chính người gọi: vai trò chính trước, rồi từng lần gán (cũ trước). Trạng thái tính theo ngày Việt Nam như lõi tính quyền. */
export async function gheCuaToi(tenantId: string, userId: string): Promise<{ homNay: string; bayGio: string; ghe: GheDto[] }> {
  // [2026-12-22 11:25 AM Võ Hoàng] L2-01 — giờ bây giờ của máy chủ: trình duyệt hẹn giờ rời ghế theo giờ này, không theo đồng hồ máy (đóng góp)
  const nay = (await sql<{ d: string; ms: number }>`SELECT ${TODAY_VN}::text AS d, (extract(epoch FROM now()) * 1000)::float8 AS ms`.execute(db)).rows[0]!;
  const homNay = nay.d;
  const gioPhut = await loiCoGioPhut();
  const tuLuc = gioPhut ? sql.ref('a.valid_from_at') : sql`NULL::timestamptz`;
  const denLuc = gioPhut ? sql.ref('a.valid_until') : sql`NULL::timestamptz`;
  const chinh = (await sql<{ role: string }>`SELECT role FROM users WHERE tenant_id = ${tenantId} AND id = ${userId}`.execute(db)).rows[0];
  const { rows } = await sql<{
    id: string; role: string | null; tenant_role_id: string | null; label: string | null; kind: string | null; role_active: boolean | null;
    scope_type: string; scope_id: string | null; valid_from: string; valid_to: string | null; revoked: boolean; revoke_reason: string | null;
    ma: string | null; ten: string | null; kho_cn: string | null; tu_ms: number | null; den_ms: number | null;
  }>`
    SELECT a.id::text, a.role, a.tenant_role_id::text, r.label, r.kind, r.is_active AS role_active, a.scope_type, a.scope_id::text,
           a.valid_from::text, a.valid_to::text, a.revoked_at IS NOT NULL AS revoked, a.revoke_reason,
           coalesce(b.code, w.code) AS ma, coalesce(b.name, w.name) AS ten, wb.code AS kho_cn,
           (extract(epoch FROM greatest(${nuaDemVN(sql`a.valid_from`)}, ${tuLuc})) * 1000)::float8 AS tu_ms,
           (extract(epoch FROM least(${nuaDemVN(sql`a.valid_to + 1`)}, ${denLuc})) * 1000)::float8 AS den_ms
      FROM user_role_assignments a
      LEFT JOIN tenant_roles r ON r.id = a.tenant_role_id AND r.tenant_id = a.tenant_id
      -- [2027-01-01 01:35 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19-L-347 — lõi 0043 đổi scope_id thành text: so chữ với chữ (đúng cả trên lõi 0.9.18 lẫn 0.9.19)
      LEFT JOIN branches b ON a.scope_type IN ('branch', 'org_unit') AND b.tenant_id = a.tenant_id AND b.id::text = a.scope_id::text
      LEFT JOIN warehouses w ON a.scope_type = 'warehouse' AND w.tenant_id = a.tenant_id AND w.id::text = a.scope_id::text
      LEFT JOIN branches wb ON wb.tenant_id = w.tenant_id AND wb.id = w.branch_id
     WHERE a.tenant_id = ${tenantId} AND a.user_id = ${userId}
       AND (a.revoked_at IS NULL OR a.revoked_at >= now() - make_interval(days => ${GHE_CU_NGAY}))
       AND (a.valid_to IS NULL OR a.valid_to >= ${TODAY_VN} - ${GHE_CU_NGAY}::int)
     ORDER BY a.valid_from, a.id`.execute(db);
  // Vùng (org_unit): các chi nhánh lá trong cây con của nút, như lõi khai triển lần gán theo vùng.
  const nut = [...new Set(rows.filter((x) => x.scope_type === 'org_unit' && x.scope_id).map((x) => x.scope_id!))];
  const la = new Map<string, string[]>();
  if (nut.length) {
    const { rows: ds } = await sql<{ nut: string; code: string }>`
      SELECT n.id::text AS nut, b.code FROM branches n JOIN branches b ON b.tenant_id = n.tenant_id AND left(b.unit_path, length(n.unit_path) + 1) = n.unit_path || '/'
       WHERE n.tenant_id = ${tenantId} AND n.id = ANY(${nut}::bigint[])
         AND NOT EXISTS (SELECT 1 FROM branches c WHERE c.tenant_id = b.tenant_id AND c.unit_parent_id = b.id)
       ORDER BY b.code`.execute(db);
    for (const d of ds) (la.get(d.nut) ?? la.set(d.nut, []).get(d.nut)!).push(d.code);
  }
  const trangThai = (x: (typeof rows)[number]): TrangThaiGhe =>
    // [2026-12-22 11:25 AM Võ Hoàng] L2-01 — so theo thời điểm (nửa khoảng [tuLuc, denLuc)); không có giờ phút thì trùng hẳn cách so theo ngày cũ (đóng góp)
    x.revoked ? 'thu-hoi' : x.role_active === false ? 'vai-tro-ngung' : x.tu_ms !== null && x.tu_ms > nay.ms ? 'chua-toi' : x.den_ms !== null && x.den_ms <= nay.ms ? 'het-han' : 'hieu-luc';
  const ghe: GheDto[] = rows.map((x) => ({
    id: x.id, vaiTro: x.role, vaiTroDonVi: x.tenant_role_id, ten: x.label, loai: x.kind === 'restriction' ? 'han-che' : 'vai-tro',
    phamVi: {
      kieu: x.scope_type, ma: x.ma, ten: x.ten,
      chiNhanh: x.scope_type === 'tenant' ? null : x.scope_type === 'branch' ? (x.ma ? [x.ma] : []) : x.scope_type === 'warehouse' ? (x.kho_cn ? [x.kho_cn] : []) : (la.get(x.scope_id ?? '') ?? []),
    },
    tuNgay: x.valid_from, denNgay: x.valid_to, trangThai: trangThai(x), lyDo: x.revoked ? x.revoke_reason : null,
    tuLuc: isoMs(x.tu_ms), denLuc: isoMs(x.den_ms),
  }));
  const gheChinh: GheDto[] = chinh ? [{ id: 'chinh', vaiTro: chinh.role, vaiTroDonVi: null, ten: null, loai: 'vai-tro', phamVi: { kieu: 'tenant', ma: null, ten: null, chiNhanh: null }, tuNgay: null, denNgay: null, trangThai: 'hieu-luc', lyDo: null, tuLuc: null, denLuc: null }] : [];
  return { homNay, bayGio: isoMs(nay.ms)!, ghe: [...gheChinh, ...ghe] };
}

/** userId → tên các vai trò gán thêm TOÀN ĐƠN VỊ còn hiệu lực (vai trò hệ thống theo mã, vai trò của đơn vị theo tên). */
async function vaiTroThem(tenantId: string): Promise<Record<string, { ma: string | null; ten: string }[]>> {
  const { rows } = await sql<{ user_id: string; role: string | null; label: string | null }>`
    SELECT a.user_id::text AS user_id, a.role, r.label
      FROM user_role_assignments a LEFT JOIN tenant_roles r ON r.id = a.tenant_role_id AND r.tenant_id = a.tenant_id
     WHERE a.tenant_id = ${tenantId} AND a.scope_type = 'tenant' AND a.purpose = 'operate' AND a.revoked_at IS NULL
       AND ${await dangHieuLuc('a')} AND (a.tenant_role_id IS NULL OR r.is_active)
     ORDER BY a.user_id, a.id`.execute(db);
  const out: Record<string, { ma: string | null; ten: string }[]> = {};
  for (const x of rows) (out[x.user_id] ??= []).push({ ma: x.role, ten: x.label ?? x.role ?? '' });
  return out;
}

// [2026-12-22 10:20 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-1: phân công còn hiệu lực của mọi người (nhóm quyền + nơi làm việc) cho bảng Tài khoản ảnh 01 — một câu truy vấn, không gọi từng người (đóng góp)
// [2026-12-29 07:57 PM Johnny Chu - Chu Hoàng Anh] HT12-GON — bỏ ô Ký duyệt: quyền duyệt nằm trong vai trò (mã *-approve), phân công chỉ còn lần gán làm việc (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
export interface PhanCong { id: string; ma: string | null; ten: string; tenantRoleId: string | null; scopeType: string; scopeId: string | null; noi: string | null; den: string | null }
async function phanCongHienTai(tenantId: string): Promise<Record<string, PhanCong[]>> {
  const { rows } = await sql<{ id: string; user_id: string; role: string | null; tenant_role_id: string | null; label: string | null; scope_type: string; scope_id: string | null; noi: string | null; valid_to: string | null; purpose: string }>`
    SELECT a.id::text, a.user_id::text AS user_id, a.purpose, a.role, a.tenant_role_id::text AS tenant_role_id, r.label, a.scope_type, a.scope_id::text AS scope_id,
           CASE a.scope_type WHEN 'warehouse' THEN (SELECT w.code || ' · ' || w.name FROM warehouses w WHERE w.tenant_id = a.tenant_id AND w.id::text = a.scope_id::text)
                             WHEN 'tenant' THEN NULL
                             ELSE (SELECT b.code || ' · ' || b.name FROM branches b WHERE b.tenant_id = a.tenant_id AND b.id::text = a.scope_id::text) END AS noi,
           a.valid_to::text AS valid_to
      FROM user_role_assignments a LEFT JOIN tenant_roles r ON r.id = a.tenant_role_id AND r.tenant_id = a.tenant_id
     WHERE a.tenant_id = ${tenantId} AND a.revoked_at IS NULL AND a.purpose = 'operate'
       AND ${await dangHieuLuc('a')} AND (a.tenant_role_id IS NULL OR r.is_active)
     ORDER BY a.user_id, a.id`.execute(db);
  const out: Record<string, PhanCong[]> = {};
  for (const x of rows) {
    (out[x.user_id] ??= []).push({ id: x.id, ma: x.role, ten: x.label ?? x.role ?? '', tenantRoleId: x.tenant_role_id, scopeType: x.scope_type, scopeId: x.scope_id, noi: x.noi, den: x.valid_to });
  }
  return out;
}

export const quyenChiNhanh = fp(async (app: FastifyInstance) => {
  app.addHook('preHandler', moc);
  await permissionRoutes(app); // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — danh mục quyền, vòng đời, phiếu dở của tôi; bàn làm việc là của lõi (đóng góp)
  app.get('/api/v1/quyen-chi-nhanh/phan-cong', {
    preHandler: requirePermission('users:write'),
    schema: { tags: ['Phân quyền'], summary: 'Phân công còn hiệu lực của mọi người dùng: nhóm quyền gán thêm + nơi (cả đơn vị / chi nhánh / kho / vùng) — bảng Tài khoản HT12' },
    handler: async (req) => ok(await phanCongHienTai(req.auth!.tenantId)),
  });
  app.get('/api/v1/quyen-chi-nhanh/vai-tro-them', {
    preHandler: requirePermission('users:write'),
    schema: { tags: ['Phân quyền'], summary: 'Vai trò gán thêm toàn đơn vị còn hiệu lực của từng người dùng (HT12 hiện cạnh vai trò chính)' },
    handler: async (req) => ok(await vaiTroThem(req.auth!.tenantId)),
  });
  // [2026-11-17 04:40 PM khanhtd] NT-HT-003 — GĐ5: danh sách nút sơ đồ tổ chức (id, mã, tên, số cửa hàng trong cây con) để HT12 gán vai trò theo vùng
  app.get('/api/v1/quyen-chi-nhanh/vung', {
    preHandler: requirePermission('users:write'),
    schema: { tags: ['Phân quyền'], summary: 'Đơn vị nhóm gán được vai trò theo vùng (cây con): id, mã, tên, cấp, số đơn vị thuộc nhánh (0174)' },
    handler: async (req) => ok((await sql<{ id: string; code: string; name: string; level: number; path: string; is_active: boolean; cua_hang: number }>`
      SELECT n.id::text, n.code, n.name, n.unit_level - 1 AS level, replace(n.unit_path, '/', chr(92)) AS path, n.is_active,
             (SELECT count(*)::int FROM branches b
               WHERE b.tenant_id = n.tenant_id AND left(b.unit_path, length(n.unit_path) + 1) = n.unit_path || '/'
                 AND NOT EXISTS (SELECT 1 FROM branches c WHERE c.tenant_id = b.tenant_id AND c.unit_parent_id = b.id)) AS cua_hang
        FROM branches n
       WHERE n.tenant_id = ${req.auth!.tenantId} AND EXISTS (SELECT 1 FROM branches c WHERE c.tenant_id = n.tenant_id AND c.unit_parent_id = n.id)
       ORDER BY n.unit_path`.execute(db)).rows
      .map((n) => ({ id: n.id, code: n.code, name: n.name, level: n.level, path: n.path, isActive: n.is_active, branches: n.cua_hang }))),
  });
  app.get('/api/v1/quyen-chi-nhanh/ra-soat', {
    preHandler: requirePermission('users:write'),
    schema: { tags: ['Phân quyền'], summary: 'Bảng rà phạm vi: người có lần gán tại chi nhánh / kho và các chi nhánh người đó làm việc' },
    handler: async (req) => {
      const t = req.auth!.tenantId;
      return ok({ nguoi: await raSoat(t) });
    },
  });
  app.get('/api/v1/quyen-chi-nhanh/ghe-cua-toi', {
    preHandler: requirePermission('catalog:read'), // như route chị em: chỉ trả ghế của chính người gọi
    schema: { tags: ['Phân quyền'], summary: 'Ghế của tôi: vai trò chính và từng lần gán (phạm vi, từ / đến ngày, trạng thái, lý do thu hồi) — BL-23' },
    handler: async (req) => {
      const uid = req.auth ? userIdOf(req.auth) : null;
      if (!req.auth || !uid) throw Errors.unauthorized();
      // [2026-12-24 04:12 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — D2: thêm `ghe` = id ghế của lõi (ghế chính trả `chinh` mà lõi không nhận); web gửi trường này ở header ghế
      const kq = await gheCuaToi(req.auth.tenantId, uid);
      const ws = await openWorkspace(db, req.auth);
      const idLoi = (g: GheDto): string | null => (g.id === 'chinh'
        ? ws.seats.find((s) => s.place.type === 'tenant' && !s.assignmentIds.length && s.role === g.vaiTro)?.id
        : ws.seats.find((s) => s.assignmentIds.includes(g.id))?.id) ?? null;
      return ok({ ...kq, ghe: kq.ghe.map((g) => ({ ...g, ghe: idLoi(g) })) });
    },
  });
  // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — các vai trò chọn được làm không gian làm việc (header); không trả quyền chi tiết (đóng góp)
  app.get('/api/v1/quyen-chi-nhanh/khong-gian', {
    preHandler: requireAuthenticated(), // không gian đang chọn có thể không còn quyền nào — vẫn phải đọc được để đổi lại
    schema: { tags: ['Phân quyền'], summary: 'Vai trò chọn được làm không gian làm việc: chủ đơn vị = mọi vai trò của đơn vị, người khác = vai trò đang được gán' },
    handler: async (req) => {
      if (!req.auth || req.auth.kind !== 'user') throw Errors.unauthorized();
      return ok({ chuDonVi: laChuDonVi(req.auth), vai: (await vaiKhongGian(req.auth)).map(({ ma, ten, nen, quyen }) => ({ ma, ten, nen, soQuyen: quyen.length })) });
    },
  });
  app.get('/api/v1/quyen-chi-nhanh', {
    preHandler: requirePermission('catalog:read'), // mọi vai trò có catalog:read; API chỉ trả phạm vi của chính người gọi
    schema: { tags: ['Phân quyền'], summary: 'Chi nhánh được làm việc + quyền thêm ở từng chi nhánh (vai trò gán tại chi nhánh)' },
    handler: async (req) => {
      if (!req.auth || req.auth.kind !== 'user') throw Errors.unauthorized();
      const q = await quyenTheoChiNhanh(req.auth);
      const kg = khongGianCua(req.auth); // [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — không gian làm việc thu hẹp cả quyền theo chi nhánh (đóng góp)
      if (kg) for (const k of Object.keys(q.theoChiNhanh)) q.theoChiNhanh[k] = q.theoChiNhanh[k]!.filter((p) => kg.has(p as Permission));
      return ok(q);
    },
  });
}, { name: 'quyen-chi-nhanh' });
