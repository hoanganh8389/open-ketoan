// [2026-12-27 11:40 AM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — hồ sơ ngoại lệ trên CSDL: mở, đọc, làm một bước; việc ghế + hạn qua core.task của lõi
/**
 * Hồ sơ ngoại lệ (BL-05 bước 2, M05). Thiết kế: docs/dac-ta-nghiep-vu/van-hanh-chuoi/bl-05-thiet-ke.md.
 *  - Bảng của module (mod_tra_cuu: ho_so, phat_hien, lich_su) đọc / ghi trong ctx.data.module. Bảng của lõi (entity_tasks) chỉ qua action
 *    core.task.* của lõi, gọi ngoài ctx.data.module, cùng một giao dịch với action: lỗi ở đâu thì không ghi gì.
 *  - Luật (vòng đời, điều kiện đóng, tách người) ở domain/ho-so-ngoai-le.ts; ở đây chỉ đọc dữ liệu vào và ghi đúng sự kiện luật trả về.
 *  - Số còn lệch đọc lại từ chứng từ gốc mỗi lần (bizcity_read.transfer_pending_lines, migration 0278). Không đọc được thì null, không 0 (R01).
 *  - Việc của ghế: mở khi giao; người giữ ghế đóng việc khi giải trình; kiểm lại không đạt hoặc mở lại hồ sơ thì ghế nhận việc mới.
 */
import { Errors, sql, type ActionContext } from '@bizcity/module-sdk';
import { defineEntity, field, getEntity } from '@bizcity/platform/entity/entity';
import { taskCompleteAction, taskCreateAction } from '@bizcity/platform/entity/collab';
import { seatsHeld } from '@bizcity/platform/entity/task-seat';
import { baVai, dieuConThieu, lamBuoc, TEN_TRANG_THAI, tinhTrang, type Ghe, type Lenh, type NguonSo, type SuKien } from './domain/ho-so-ngoai-le.js';

export const P_XEM = 'tra-cuu:exception-read';
export const P_LAM = 'tra-cuu:exception-work';
export const P_QUAN_LY = 'tra-cuu:exception-manage';

/** Thực thể hồ sơ cho việc / nhật ký của lõi: ref `tra-cuu.ho-so:<id>`. */
export const KHOA_HO_SO = 'tra-cuu.ho-so';
export const HoSoEntity = getEntity(KHOA_HO_SO) ?? defineEntity({
  key: KHOA_HO_SO, label: 'Hồ sơ ngoại lệ', class: 'record', storage: { table: 'ho_so', module: 'tra-cuu' },
  permissions: { read: P_XEM, write: P_LAM }, fields: { code: field.code('Mã hồ sơ') },
});

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
interface HoSoRow { id: string; code: string; loai: string; nguon_ref: string; nguon_id: string; nguon_so: string; branch_code: string; dang_mo: boolean; quyet_dinh: { so: string; nguoi: string } | null; created_by: string; created_at: string }
interface PhatHienRow { id: string; loai: string; line_key: string; sku: string; mo_ta: string; task_id: string | null }
interface LichSuRow { id: string; phat_hien_id: string | null; buoc: SuKien['buoc']; ai: string; luc: string; du_lieu: Record<string, unknown> }
interface NguonDong { transfer_id: string; doc_no: string; from_branch_code: string; to_branch_code: string; status: string; line_key: string; sku: string; unit: string; qty_out: string; qty_pending: string; version: string }

const userIdOf = (actor: string) => /^user:(\d+)$/.exec(actor)?.[1] ?? null;
const ref = (id: string) => `${KHOA_HO_SO}:${id}`;

// ------------------------------------------------------------------ đọc
async function dongNguon(tx: Tx, transferId: string): Promise<NguonDong[]> {
  return (await sql<NguonDong>`SELECT transfer_id::text, doc_no, from_branch_code, to_branch_code, status, line_key, sku, unit, qty_out::text, qty_pending::text, version
    FROM bizcity_read.transfer_pending_lines WHERE transfer_id = ${transferId}::bigint ORDER BY line_key`.execute(tx)).rows;
}

/** Số còn lệch của chứng từ gốc lúc này. Không thấy phiếu = chưa có nguồn (conLai null), không coi là 0. */
function nguonTu(rows: NguonDong[]): NguonSo {
  if (!rows.length) return { phienBan: '', conLai: null, donVi: 'đơn vị hàng' };
  const units = [...new Set(rows.filter((r) => Number(r.qty_pending) > 0).map((r) => r.unit).filter(Boolean))];
  const conLai = Math.round(rows.reduce((s, r) => s + Number(r.qty_pending), 0) * 10_000) / 10_000;
  return { phienBan: rows[0]!.version, conLai, donVi: units.length === 1 ? units[0]! : 'đơn vị hàng' };
}

const suKienTu = (r: LichSuRow): SuKien => ({ ...(r.du_lieu as object), buoc: r.buoc, ai: r.ai, luc: new Date(r.luc).toISOString() } as SuKien);

async function docHoSo(tx: Tx, id: string, khoa: boolean) {
  const hs = (await sql<HoSoRow>`SELECT id::text, code, loai, nguon_ref, nguon_id::text, nguon_so, branch_code, dang_mo, quyet_dinh, created_by, created_at::text
    FROM mod_tra_cuu.ho_so WHERE id = ${id}::bigint ${khoa ? sql`FOR UPDATE` : sql``}`.execute(tx)).rows[0];
  if (!hs) throw Errors.notFound(`hồ sơ ngoại lệ ${id}`);
  const ph = (await sql<PhatHienRow>`SELECT id::text, loai, line_key, sku, mo_ta, task_id FROM mod_tra_cuu.phat_hien p WHERE p.ho_so_id = ${id}::bigint ORDER BY p.id`.execute(tx)).rows;
  const ls = (await sql<LichSuRow>`SELECT id::text, phat_hien_id::text, buoc, ai, luc::text, du_lieu FROM mod_tra_cuu.lich_su l WHERE l.ho_so_id = ${id}::bigint ORDER BY l.id`.execute(tx)).rows;
  const nguon = await dongNguon(tx, hs.nguon_id);
  return { hs, ph, ls, nguonDong: nguon, nguon: nguonTu(nguon) };
}

/**
 * Chi nhánh của hồ sơ, cho Core so phạm vi chi nhánh (branchOf). Thân lệnh mang `branchCode` (lớp phân quyền cộng quyền tại đúng chi nhánh
 * đó, như module de-nghi-dieu-chuyen) thì phải trùng chi nhánh của hồ sơ: không mượn quyền của chi nhánh khác.
 */
export const chiNhanhCua = (ctx: ActionContext, id: string, claimed?: string) => ctx.data.module(async (tx) => {
  const b = (await sql<{ b: string }>`SELECT branch_code AS b FROM mod_tra_cuu.ho_so WHERE id = ${id}::bigint`.execute(tx)).rows[0]?.b ?? null;
  if (b && claimed && claimed !== b) throw Errors.validation(`Hồ sơ thuộc chi nhánh ${b}, không phải ${claimed}`, { field: 'branchCode' });
  return b;
});

function xem(d: Awaited<ReturnType<typeof docHoSo>>) {
  const lichSu = d.ls.map(suKienTu);
  const t = tinhTrang(lichSu, d.nguon);
  const dau = d.nguonDong[0];
  return {
    id: d.hs.id, code: d.hs.code, loai: d.hs.loai, nguonRef: d.hs.nguon_ref, nguonSo: d.hs.nguon_so, branchCode: d.hs.branch_code, dangMo: d.hs.dang_mo,
    trangThai: t.trangThai, tenTrangThai: TEN_TRANG_THAI[t.trangThai], vong: t.vong, ghe: t.ghe, han: t.han, nguoiNhan: t.nguoiNhan, kiem: t.kiem,
    dieuConThieu: d.hs.dang_mo ? dieuConThieu(lichSu, d.nguon) : [],
    nguon: { conLai: d.nguon.conLai, donVi: d.nguon.donVi, phienBan: d.nguon.phienBan, trangThaiPhieu: dau?.status ?? null },
    // FR35: ba câu hỏi tách nhau; chưa có quyết định thì "Chưa kết luận", không suy từ người giữ hàng hay người thực hiện.
    baVai: baVai({ dangGiuHang: dau && dau.status !== 'received' ? `Hàng đang chuyển ${dau.from_branch_code} → ${dau.to_branch_code}` : null, thucHien: t.nguoiNhan, quyetDinh: d.hs.quyet_dinh }),
    phatHien: d.ph.map((p) => ({ id: p.id, loai: p.loai, lineKey: p.line_key, sku: p.sku, moTa: p.mo_ta, taskId: p.task_id })),
    lichSu: d.ls.map((r) => ({ id: r.id, buoc: r.buoc, ai: r.ai, luc: new Date(r.luc).toISOString(), ...r.du_lieu })),
    createdBy: d.hs.created_by, createdAt: new Date(d.hs.created_at).toISOString(),
  };
}

export const getHoSo = (ctx: ActionContext, id: string) => ctx.data.module(async (tx) => xem(await docHoSo(tx, id, false)));

export async function listHoSo(ctx: ActionContext, dangMo: boolean | undefined, branchCode?: string) {
  const scope = branchCode ? [branchCode] : ctx.branchScope;
  const rows = await ctx.data.module(async (tx) => (await sql<{ id: string; code: string; nguon_so: string; branch_code: string; dang_mo: boolean; created_at: string }>`
    SELECT h.id::text, code, nguon_so, branch_code, dang_mo, created_at::text FROM mod_tra_cuu.ho_so h
     WHERE (${dangMo ?? null}::boolean IS NULL OR dang_mo = ${dangMo ?? null}::boolean)
       ${scope ? sql`AND branch_code IN (${sql.join(scope.length ? [...scope] : [''])})` : sql``}
     ORDER BY h.id DESC LIMIT 500`.execute(tx)).rows);
  return { items: rows.map((r) => ({ id: r.id, code: r.code, nguonSo: r.nguon_so, branchCode: r.branch_code, dangMo: r.dang_mo, createdAt: new Date(r.created_at).toISOString() })) };
}

// ------------------------------------------------------------------ việc của lõi
/**
 * TẠM (lỗ lõi, bl-05-thiet-ke.md §9): core.task.* tìm thực thể theo storage.table bằng vai trò API, chưa theo storage.module. Trong lúc
 * gọi lõi, thêm schema của module vào search_path (migration 0001 cho vai trò API thấy hai cột id, tenant_id của ho_so) rồi trả lại như cũ.
 * Bỏ hàm này khi ghim bản lõi đã sửa.
 */
async function quaLoi<T>(ctx: ActionContext, fn: () => Promise<T>): Promise<T> {
  const tx = ctx.data.tx;
  const cu = (await sql<{ p: string }>`SELECT current_setting('search_path') AS p`.execute(tx)).rows[0]!.p;
  await sql`SELECT set_config('search_path', ${`${cu}, mod_tra_cuu`}, true)`.execute(tx);
  try { return await fn(); } finally { await sql`SELECT set_config('search_path', ${cu}, true)`.execute(tx); }
}

const ganViec = (ctx: ActionContext, hoSoId: string, code: string, ghe: Ghe, han: string | null) => {
  const [type, id] = ghe.phamVi.split(':') as ['tenant' | 'branch' | 'warehouse' | 'org_unit', string | undefined];
  const dueAt = han && Date.parse(han) > Date.now() ? new Date(han).toISOString() : undefined;
  return quaLoi(ctx, () => taskCreateAction.handler(ctx as never, {
    ref: ref(hoSoId), title: `Giải trình hồ sơ ngoại lệ ${code}`, seat: { role: ghe.vaiTro, scope: id ? { type, id } : { type } }, ...(dueAt ? { dueAt } : {}),
  } as never)) as Promise<{ id: string }>;
};
const dongViec = (ctx: ActionContext, taskId: string, huy: boolean) => quaLoi(ctx, () => taskCompleteAction.handler(ctx as never, { id: taskId, cancel: huy } as never));

async function viecMo(ctx: ActionContext, taskId: string | null) {
  if (!taskId) return null;
  const r = (await sql<Record<string, unknown>>`SELECT * FROM entity_tasks WHERE tenant_id = ${ctx.tenant.id} AND id = ${taskId}::bigint`.execute(ctx.data.tx)).rows[0];
  return r && r.status === 'open' ? r : null;
}

/** Ghế người gọi đang giữ trong số ghế của việc đang mở (lõi quyết, gồm cả phạm vi cha / con). */
async function gheDangGiu(ctx: ActionContext, viec: Record<string, unknown> | null, ghe: Ghe | null): Promise<Ghe[]> {
  const me = userIdOf(ctx.actor.id);
  if (!viec || !ghe || !me) return [];
  return (await seatsHeld(ctx.data.tx, ctx.tenant.id, me, [viec as never])).length ? [ghe] : [];
}

// ------------------------------------------------------------------ ghi
/** Mở hồ sơ thiếu hàng cho một phiếu chuyển kho còn hàng chờ nhận. Mỗi phiếu chỉ một hồ sơ đang mở (R02). */
export async function moHoSo(ctx: ActionContext, transferId: string) {
  const id = await ctx.data.module(async (tx) => {
    const rows = await dongNguon(tx, transferId);
    if (!rows.length) throw Errors.notFound(`phiếu chuyển kho ${transferId}`);
    const n = nguonTu(rows);
    if (!(n.conLai !== null && n.conLai > 0)) throw Errors.conflict(`Phiếu ${rows[0]!.doc_no} không còn hàng chờ nhận, không mở hồ sơ thiếu hàng`);
    const nguonRef = `kho.transfer:${transferId}`;
    const dangMo = (await sql<{ code: string }>`SELECT code FROM mod_tra_cuu.ho_so WHERE nguon_ref = ${nguonRef} AND dang_mo`.execute(tx)).rows[0];
    if (dangMo) throw Errors.conflict(`Phiếu ${rows[0]!.doc_no} đã có hồ sơ đang mở ${dangMo.code}`, { code: dangMo.code });
    const hs = (await sql<{ id: string }>`INSERT INTO mod_tra_cuu.ho_so (tenant_id, code, loai, nguon_ref, nguon_id, nguon_so, branch_code, created_by)
      VALUES (${ctx.tenant.id}, ${`tam-${ctx.requestId}`}, 'thieu_chuyen_kho', ${nguonRef}, ${transferId}::bigint, ${rows[0]!.doc_no}, ${rows[0]!.to_branch_code}, ${ctx.actor.id})
      RETURNING id::text`.execute(tx)).rows[0]!.id;
    await sql`UPDATE mod_tra_cuu.ho_so SET code = ${`HS-${hs.padStart(6, '0')}`} WHERE id = ${hs}::bigint`.execute(tx);
    await sql`INSERT INTO mod_tra_cuu.phat_hien (tenant_id, ho_so_id, loai, mo_ta)
      VALUES (${ctx.tenant.id}, ${hs}::bigint, 'thieu_chuyen_kho', ${`Còn ${n.conLai.toLocaleString('vi-VN')} ${n.donVi} chờ nhận trên phiếu ${rows[0]!.doc_no}`})`.execute(tx);
    return hs;
  });
  ctx.evidence.note('hoSo', id);
  return getHoSo(ctx, id);
}

const BUOC_QUAN_LY: ReadonlySet<Lenh['buoc']> = new Set(['giao', 'dong', 'mo_lai']);

/** Làm một bước trên hồ sơ: khoá hồ sơ, đọc lịch sử + nguồn, luật quyết, ghi đúng một sự kiện; việc của ghế theo bước. */
export async function lamMotBuoc(ctx: ActionContext, id: string, lenh: Lenh) {
  if (BUOC_QUAN_LY.has(lenh.buoc) && !ctx.can(P_QUAN_LY)) throw Errors.forbidden('Giao, đóng, mở lại hồ sơ ngoại lệ cần quyền quản lý hồ sơ (kế toán nội bộ, kế toán trưởng)');
  const d = await ctx.data.module((tx) => docHoSo(tx, id, true));
  const lichSu = d.ls.map(suKienTu);
  const truoc = tinhTrang(lichSu, d.nguon);
  const ph = d.ph[0];
  if (!ph) throw Errors.conflict(`Hồ sơ ${d.hs.code} chưa có phát hiện`);
  const viec = await viecMo(ctx, ph.task_id);
  const luc = new Date().toISOString();
  const sk = lamBuoc(lichSu, lenh, { id: ctx.actor.id, ghe: await gheDangGiu(ctx, viec, truoc.ghe) }, luc, d.nguon);

  // Việc của ghế theo bước (lõi ghi entity_tasks + nhật ký hồ sơ, cùng giao dịch).
  let taskId = ph.task_id;
  if (sk.buoc === 'giao') {
    if (viec) await dongViec(ctx, String(viec.id), true);
    taskId = String((await ganViec(ctx, d.hs.id, d.hs.code, sk.ghe, sk.han)).id);
  } else if (sk.buoc === 'giai_trinh' && viec) {
    await dongViec(ctx, String(viec.id), false);
  } else if ((sk.buoc === 'kiem' && !sk.dat) || sk.buoc === 'mo_lai') {
    if (!viec && truoc.ghe) taskId = String((await ganViec(ctx, d.hs.id, d.hs.code, truoc.ghe, truoc.han)).id);
  } else if (sk.buoc === 'dong' && viec) {
    await dongViec(ctx, String(viec.id), true);
  }

  const { buoc, ai, luc: l, ...duLieu } = sk;
  await ctx.data.module(async (tx) => {
    await sql`INSERT INTO mod_tra_cuu.lich_su (tenant_id, ho_so_id, phat_hien_id, buoc, ai, luc, du_lieu)
      VALUES (${ctx.tenant.id}, ${id}::bigint, ${ph.id}::bigint, ${buoc}, ${ai}, ${l}::timestamptz, ${JSON.stringify(duLieu)}::jsonb)`.execute(tx);
    if (taskId !== ph.task_id) await sql`UPDATE mod_tra_cuu.phat_hien SET task_id = ${taskId} WHERE id = ${ph.id}::bigint`.execute(tx);
    if (buoc === 'dong' || buoc === 'mo_lai') {
      try {
        await sql`UPDATE mod_tra_cuu.ho_so SET dang_mo = ${buoc === 'mo_lai'}, updated_at = now() WHERE id = ${id}::bigint`.execute(tx);
      } catch (e) {
        if ((e as { code?: string }).code === '23505') throw Errors.conflict(`Phiếu ${d.hs.nguon_so} đã có hồ sơ khác đang mở, không mở lại ${d.hs.code} được`);
        throw e;
      }
    }
  });
  ctx.evidence.note('buoc', buoc);
  return getHoSo(ctx, id);
}
