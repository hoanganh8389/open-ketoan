// @bizcity-layer D modules/kho
// [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — thẩm quyền duyệt xuất phiếu chuyển kho trên CHÍNH phiếu: phạm vi tới kho, hạn mức theo phân công,
//   uỷ quyền theo giờ, bằng chứng lúc ký (lõi: ctx.authz.require, ADR-0021 D1/D3/D5); lane 1 làm thay lane 4 theo lệnh chủ 27/12
/**
 * Thẩm quyền duyệt xuất phiếu chuyển kho (BL-16, thiết kế: docs/dac-ta-nghiep-vu/van-hanh-chuoi/bl-16-thiet-ke.md).
 *
 *   giaTriUocTinh   số lượng × đơn giá bình quân của tháng gần nhất đã tính giá vốn (chủ chốt 27/12); dòng chưa có giá không cộng, chỉ đếm
 *   kiemThamQuyenXuat   gọi bộ tính của lõi trên phiếu (vị trí đọc từ phiếu ở máy chủ); bị từ chối thì câu báo nêu lý do + người duyệt được
 *   thamQuyenPhieu  GET …/:id/tham-quyen — giải thích cho người hỏi, giá trị, người duyệt được, thẩm quyền chữ ký xuất (lúc ký / hôm nay)
 *
 * Không thêm bảng, không migration: bằng chứng lúc ký là bằng chứng của action (audit_logs.after_data.authz) do lõi ghi.
 */
import { sql } from 'kysely';
import { explain } from '@bizcity/platform/core/authz/engine';
import { explainDocument, permissionCatalog } from '@bizcity/platform/core/authz/scope';
import { loadAuthzSnapshot, loadAuthzSnapshots } from '@bizcity/platform/core/authz/store';
import { AUTHZ_REASONS, type AuthzAssignment, type AuthzRecord, type AuthzResourceContext } from '@bizcity/platform/core/authz/types';
import { db, toNumber, type Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { perm } from '../../modules/access/permissions.js';
import { dangKyBuocRieng } from '../../modules/khung-chung-tu/khung-chung-tu.routes.js';
import { TASKS } from '../../modules/access/desks.js';
import { aiLamDuoc } from '../../modules/access/document-people.js';
import { accessFor } from '../../modules/access/permission-routes.js';

/** Quyền duyệt xuất — khai `operation: "approve"` ở modules/phan-quyen/permissions/kho.json nên hạn mức của lần gán có tác dụng. */
export const QUYEN_DUYET_XUAT = () => perm('kho:transfer-approve-issue');
/** Số người duyệt được nêu trong câu báo. */
const TOI_DA_NGUOI = 5;
/** Khoá ghi chú bằng chứng của một phiếu: giá trị đã so — đọc lại thẩm quyền lúc ký, kể cả khi lập và xuất luôn (bằng chứng của lệnh lập mang số phiếu, không mang id; một lệnh có thể xuất hai phiếu khi tách Z). */
export const ghiChu = (id: string) => `thamQuyenXuat:${id}`;

export interface PhieuXuat {
  id: string; doc_no: string; doc_date: string; status: string; from_branch_code: string; from_warehouse: string;
  created_actor: string | null; edited_actor: string | null; lines: { sku: string; qty: number }[];
}
export interface GiaTri { giaTri: number; dongChuaGia: number; skuChuaGia: string[] }
interface CtxXuat {
  legacyAuth: AuthContext;
  data: { tx: Db };
  authz: { require(permission: string, resource: AuthzResourceContext, purpose?: 'operate'): Promise<void> };
  evidence: { note(key: string, value: unknown): void };
}

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const gioVn = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

/** Đơn giá bình quân của tháng gần nhất (≤ tháng của phiếu) đã tính giá vốn, theo nhóm giá vốn của chi nhánh xuất và loại kho (như kiểm kê). */
export async function giaTriUocTinh(trx: Db, tenantId: string, p: Pick<PhieuXuat, 'doc_date' | 'from_branch_code' | 'from_warehouse' | 'lines'>): Promise<GiaTri> {
  const skus = [...new Set(p.lines.map((l) => l.sku))];
  if (!skus.length) return { giaTri: 0, dongChuaGia: 0, skuChuaGia: [] };
  const [y, m] = p.doc_date.split('-').map(Number) as [number, number];
  const rows = (await sql<{ sku: string; unit_cost: string }>`
    SELECT DISTINCT ON (c.sku) c.sku, c.unit_cost::text FROM inventory_costs c
     WHERE c.tenant_id = ${tenantId} AND c.unit_cost IS NOT NULL AND c.sku = ANY(${skus}::text[]) AND c.year * 100 + c.month <= ${y * 100 + m}
       AND c.cost_group = (SELECT COALESCE(accounting_unit_id, 0) FROM branches WHERE tenant_id = ${tenantId} AND code = ${p.from_branch_code})
       AND c.wh_type IN ('', COALESCE((SELECT type_code FROM warehouses WHERE tenant_id = ${tenantId} AND code = ${p.from_warehouse} LIMIT 1), ''))
     ORDER BY c.sku, c.year DESC, c.month DESC, c.wh_type DESC`.execute(trx)).rows;
  const gia = new Map(rows.map((r) => [r.sku, toNumber(r.unit_cost)]));
  let giaTri = 0, dongChuaGia = 0;
  for (const l of p.lines) {
    const g = gia.get(l.sku);
    if (g == null) dongChuaGia++;
    else giaTri += l.qty * g;
  }
  return { giaTri: Math.round(giaTri), dongChuaGia, skuChuaGia: skus.filter((s) => !gia.has(s)) };
}

/** Vị trí + thuộc tính của phiếu cho bộ tính — đọc từ bản ghi ở máy chủ (AUTHZ-11), bên xuất. */
export async function taiNguyen(trx: Db, tenantId: string, p: PhieuXuat, giaTri: number): Promise<AuthzResourceContext> {
  const b = (await sql<{ id: string; unit_path: string | null; wh: string | null }>`
    SELECT b.id::text, b.unit_path, (SELECT w.id::text FROM warehouses w WHERE w.tenant_id = b.tenant_id AND w.branch_id = b.id AND w.code = ${p.from_warehouse} LIMIT 1) AS wh
      FROM branches b WHERE b.tenant_id = ${tenantId} AND b.code = ${p.from_branch_code}`.execute(trx)).rows[0];
  if (!b) throw Errors.notFound(`chi nhánh xuất ${p.from_branch_code}`);
  return {
    type: 'stock_transfer', id: p.id, branchId: b.id, warehouseId: b.wh, orgPath: b.unit_path, createdBy: p.created_actor,
    ...(p.edited_actor ? { alsoMadeBy: [p.edited_actor] } : {}), docDate: p.doc_date, status: p.status, amount: giaTri,
  };
}

const maNguoi = (actor: string | null | undefined) => (actor?.startsWith('user:') ? actor.slice(5) : null);

/**
 * Người duyệt xuất được phiếu này ngay lúc này (tối đa `toiDa`): người dùng còn hoạt động, bộ tính cho phép trên chính phiếu, không phải người lập /
 * người sửa cuối (BL-04) và không phải người hỏi.
 */
export async function nguoiDuyetDuoc(trx: Db, tenantId: string, p: PhieuXuat, r: AuthzResourceContext, boQua: string[] = [], toiDa = TOI_DA_NGUOI) {
  const tru = new Set([p.created_actor, p.edited_actor, ...boQua].map(maNguoi).filter(Boolean) as string[]);
  const users = (await sql<{ id: string; ten: string }>`
    SELECT id::text, COALESCE(NULLIF(full_name, ''), email) AS ten FROM users WHERE tenant_id = ${tenantId} AND is_active ORDER BY id`.execute(trx)).rows.filter((u) => !tru.has(u.id));
  if (!users.length) return [];
  const snaps = await loadAuthzSnapshots(trx, tenantId, users.map((u) => u.id));
  const catalog = await permissionCatalog(), now = new Date(), out: { id: string; ten: string }[] = [];
  for (const u of users) {
    const s = snaps.get(u.id);
    if (!s) continue;
    const d = explain({ principal: { kind: 'user', id: u.id }, permission: QUYEN_DUYET_XUAT(), resource: r, now, authzVersion: s.authzVersion, catalog, assignments: s.assignments, roles: s.roles });
    if (d.allowed) out.push(u);
    if (out.length >= toiDa) break;
  }
  return out;
}

/** Câu báo khi bộ tính từ chối — nêu đúng bước trượt (hạn mức / hết giờ uỷ quyền / ngoài phạm vi kho) và người làm được. */
async function cauTuChoi(trx: Db, auth: AuthContext, p: PhieuXuat, r: AuthzResourceContext, gt: GiaTri): Promise<string | null> {
  const e = await explainDocument(auth, QUYEN_DUYET_XUAT(), r, { conn: trx });
  if (e.allowed) return null;
  const chuaGia = gt.dongChuaGia ? ` ${gt.dongChuaGia} dòng chưa có giá vốn nên chưa tính vào giá trị (hạn mức chưa xét đủ).` : '';
  let ly: string;
  const f = e.decision?.failed;
  if (e.reasonCode === AUTHZ_REASONS.CONDITION && f?.condition === 'amount_max') {
    ly = `Phiếu ${p.doc_no} trị giá khoảng ${vnd(gt.giaTri)} (giá vốn bình quân gần nhất) vượt hạn mức duyệt ${vnd(Number(f.need))} của bạn.${chuaGia}`;
  } else if (e.reasonCode === AUTHZ_REASONS.NO_ASSIGNMENT || e.reasonCode === AUTHZ_REASONS.NO_ALLOW) {
    // Dò từng phân công như lõi dò ghế (workspace/seats): bỏ phạm vi ⇒ cho phép thì trượt vì nơi; lùi về ngay trước giờ hết ⇒ cho phép thì trượt vì hết giờ
    const uid = maNguoi(auth.actor);
    const snap = uid ? await loadAuthzSnapshot(trx, auth.tenantId, uid) : null;
    const catalog = await permissionCatalog(), now = Date.now();
    const thu = (a: AuthzAssignment, luc: number) => !!snap && explain({ principal: { kind: 'user', id: uid! }, permission: QUYEN_DUYET_XUAT(), resource: { ...r, amount: 0 }, now: new Date(luc),
      authzVersion: snap.authzVersion, catalog, assignments: [{ ...a, scopes: [{ kind: 'all' }] }], roles: snap.roles }).allowed;
    const cs = snap?.assignments ?? [];
    const ngoaiNoi = cs.some((a) => (!a.validTo || new Date(a.validTo).getTime() > now) && thu(a, now));
    const het = cs.filter((a) => a.validTo && new Date(a.validTo).getTime() <= now && thu(a, new Date(a.validTo).getTime() - 1))
      .sort((a, b) => String(b.validTo).localeCompare(String(a.validTo)))[0];
    ly = ngoaiNoi ? `Phân công duyệt xuất của bạn không chứa kho ${p.from_warehouse || 'mặc định'} của chi nhánh ${p.from_branch_code}.`
      : het?.validTo ? `Phân công (uỷ quyền) duyệt xuất của bạn đã hết hiệu lực lúc ${gioVn(het.validTo)}.`
      : 'Bạn chưa được giao quyền duyệt xuất phiếu chuyển kho.';
  } else if (e.reasonCode === AUTHZ_REASONS.DENIED_BY_RULE) {
    ly = 'Vai trò của bạn có luật Cấm duyệt xuất phiếu chuyển kho.';
  } else {
    ly = `Bạn không có quyền duyệt xuất phiếu ${p.doc_no} (${e.reasonCode}).`;
  }
  const ai = await nguoiDuyetDuoc(trx, auth.tenantId, p, r, [auth.actor]);
  return `${ly} ${ai.length ? `Người duyệt được phiếu này: ${ai.map((u) => u.ten).join(', ')}.` : 'Chưa có ai khác duyệt được phiếu này: nhờ quản trị giao phân công.'}`;
}

/**
 * Kiểm thẩm quyền duyệt xuất trên chính phiếu, trong action ghi (lõi ghi quyết định + các bước vào bằng chứng, kể cả khi từ chối).
 * Ghi chú bằng chứng: id phiếu, giá trị đã so, số dòng chưa có giá (luật 5).
 */
export async function kiemThamQuyenXuat(ctx: CtxXuat, p: PhieuXuat): Promise<GiaTri> {
  const trx = ctx.data.tx, auth = ctx.legacyAuth;
  const gt = await giaTriUocTinh(trx, auth.tenantId, p);
  const r = await taiNguyen(trx, auth.tenantId, p, gt.giaTri);
  ctx.evidence.note(ghiChu(p.id), { soPhieu: p.doc_no, giaTri: gt.giaTri, dongChuaGia: gt.dongChuaGia });
  try {
    await ctx.authz.require(QUYEN_DUYET_XUAT(), r);
  } catch (err) {
    const cau = (err as { code?: string }).code === 'FORBIDDEN' ? await cauTuChoi(trx, auth, p, r, gt) : null;
    if (cau) throw Errors.forbidden(cau);
    throw err;
  }
  return gt;
}

type KetLuanLucKy = 'dung' | 'khong-dung' | 'khong-ket-luan';
const NHAN_LUC_KY: Record<KetLuanLucKy, string> = { dung: 'Đúng thẩm quyền', 'khong-dung': 'Không đúng thẩm quyền', 'khong-ket-luan': 'Không kết luận được' };

/** Thẩm quyền của chữ ký xuất: lúc ký theo bằng chứng (luật 6); hôm nay tính lại theo phân công hiện tại. Không có bằng chứng ⇒ không kết luận (R11). */
async function chuKyXuat(trx: Db, tenantId: string, p: PhieuXuat & { shipped_actor: string | null }) {
  if (p.status === 'draft') return null;
  const ev = (await sql<{ actor: string; luc: string; authz: AuthzRecord[] | null; ghi: { giaTri?: number } | null }>`
    SELECT actor, created_at::text AS luc, after_data->'authz' AS authz, after_data->'notes'->${ghiChu(p.id)} AS ghi FROM audit_logs
     WHERE tenant_id = ${tenantId} AND result_ok AND action IN ('kho.transfer.ship', 'kho.transfer.create')
       AND ((action = 'kho.transfer.ship' AND object_id = ${p.id}) OR after_data->'notes' ? ${ghiChu(p.id)})
     ORDER BY id DESC LIMIT 1`.execute(trx)).rows[0];
  const rec = ev?.authz?.filter((a) => a.permission === QUYEN_DUYET_XUAT()).at(-1);
  const nguoi = rec ? rec.principal : ev?.actor ?? p.shipped_actor;
  const uid = maNguoi(nguoi);
  const ten = uid ? (await sql<{ ten: string }>`SELECT COALESCE(NULLIF(full_name, ''), email) AS ten FROM users WHERE tenant_id = ${tenantId} AND id = ${uid}::bigint`.execute(trx)).rows[0]?.ten ?? null : null;
  const lucKy: KetLuanLucKy = !rec ? 'khong-ket-luan' : rec.allowed ? 'dung' : 'khong-dung';
  let homNay: { conQuyen: boolean; lyDo: string } | null = null;
  if (uid) {
    const s = await loadAuthzSnapshot(trx, tenantId, uid);
    const gt = ev?.ghi?.giaTri ?? (await giaTriUocTinh(trx, tenantId, p)).giaTri;
    const r = await taiNguyen(trx, tenantId, p, gt);
    const d = explain({ principal: { kind: 'user', id: uid }, permission: QUYEN_DUYET_XUAT(), resource: r, now: new Date(), authzVersion: s.authzVersion, catalog: await permissionCatalog(), assignments: s.assignments, roles: s.roles });
    homNay = { conQuyen: d.allowed, lyDo: d.allowed ? 'Còn quyền' : 'Không còn quyền' };
  }
  return {
    nguoi: ten, maNguoi: nguoi ?? null, luc: rec?.at ?? ev?.luc ?? null, lucKy, lucKyNhan: NHAN_LUC_KY[lucKy],
    phanCong: rec?.assignment ?? null, buoc: rec?.trace ?? [], homNay,
  };
}

/** GET …/:id/tham-quyen: giải thích cho người hỏi (hoặc người khác khi có users:write), giá trị, người duyệt được, chữ ký xuất. */
export async function thamQuyenPhieu(trx: Db, auth: AuthContext, p: PhieuXuat & { shipped_actor: string | null }, userId?: string) {
  const gt = await giaTriUocTinh(trx, auth.tenantId, p);
  const r = await taiNguyen(trx, auth.tenantId, p, gt.giaTri);
  const e = await explainDocument(auth, QUYEN_DUYET_XUAT(), r, { conn: trx, ...(userId ? { userId } : {}) });
  return {
    quyen: QUYEN_DUYET_XUAT(), giaTri: gt.giaTri, dongChuaGia: gt.dongChuaGia, skuChuaGia: gt.skuChuaGia,
    giaiThich: { duoc: e.allowed, lyDo: e.reasonCode, dieuKienTruot: e.decision?.failed ?? null, buoc: e.record?.trace ?? [] },
    nguoiDuyetDuoc: p.status === 'draft' ? await nguoiDuyetDuoc(trx, auth.tenantId, p, r) : [],
    chuKyXuat: await chuKyXuat(trx, auth.tenantId, p),
  };
}

// [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — vùng việc của khung chứng từ (UAT74): phiếu chuyển kho NHÁP thì bước tiếp là duyệt xuất (như nút Duyệt xuất của
//   BL-04 và người duyệt được của BL-16); người làm được theo đúng luật duyệt xuất (người lập / người sửa cuối không tự duyệt, phạm vi tới kho, hạn mức),
//   không theo danh sách quyền chung. Phiếu đã xuất trở đi dùng bảng việc chung.
const VIEC_DUYET_XUAT = TASKS.find((t) => t.key === 'kho.transfer-pending');
const VIEC_NHAN = TASKS.find((t) => t.key === 'kho.transfer-in-transit');
dangKyBuocRieng('kho.transfer', async (auth, docRef) => {
  const id = /^kho\.transfer:(\d{1,18})$/.exec(docRef)?.[1];
  if (!id) return null;
  const p = (await sql<PhieuXuat & { shipped_actor: string | null; to_branch_code: string }>`
    SELECT id::text, doc_no, doc_date::text, status, from_branch_code, to_branch_code, from_warehouse, created_actor, edited_actor, lines, shipped_actor
      FROM stock_transfer_docs WHERE tenant_id = ${auth.tenantId} AND id = ${id}::bigint`.execute(db)).rows[0];
  // [2026-12-30 09:42 PM Nguyễn Văn Thủy] VFER-V6 — phiếu đã xuất, chờ nhận: bước Nhận ở chi nhánh NHẬN (bảng việc chung lấy chi nhánh của phiếu = chi nhánh xuất → liệt kê người bên xuất, người nhận thấy 'không làm được') (đóng góp)
  if (p && (p.status === 'shipped' || p.status === 'receiving')) {
    const q = perm('kho:transfer-receive');
    const nguoi = await aiLamDuoc(auth, q, p.to_branch_code, accessFor);
    const toi = auth.actor.startsWith('user:') ? auth.actor.slice(5) : null;
    return { viec: 'kho.transfer-in-transit', ten: VIEC_NHAN?.label ?? 'Hàng đang đi đường, chờ nhận', quyen: q, chiNhanh: p.to_branch_code,
      nguoiLamDuoc: nguoi.map((u) => ({ userId: u.userId, ten: u.name })), toiLamDuoc: !!toi && nguoi.some((u) => u.userId === toi) && auth.permissions.has(q) };
  }
  if (!p || p.status !== 'draft') return null;
  const tq = await thamQuyenPhieu(db, auth, p);
  const tuLap = [p.created_actor, p.edited_actor].includes(auth.actor);
  return {
    viec: 'kho.transfer-pending', ten: VIEC_DUYET_XUAT?.label ?? 'Phiếu chuyển kho chờ duyệt xuất', quyen: tq.quyen, chiNhanh: p.from_branch_code,
    nguoiLamDuoc: tq.nguoiDuyetDuoc.map((u) => ({ userId: u.id, ten: u.ten })), toiLamDuoc: tq.giaiThich.duoc && !tuLap,
  };
});
