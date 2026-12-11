// @bizcity-layer P cli
// [2026-12-11 07:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5-1 / B5-3 (chủ dự án 11/12: "B5-1: (b)", "khi CSDL đã có đơn vị, job nâng cấp không tự tạo đơn vị mới nữa", dễ dùng cho cả người không rành kỹ thuật)
/**
 * Hai việc job db-migrate (setup.ts) tự làm để nâng cấp an toàn — người vận hành không phải nhớ cờ hay lệnh nào:
 *
 *   traChuSoHuuModule  CSDL khôi phục bằng `pg_restore --no-owner` (scripts/sao-luu.sh, instance restore…) làm schema mod_<key> và bảng
 *                      trong đó đổi chủ sang người nạp ⇒ migration module (chạy bằng mod_<key>_owner) dừng "permission denied".
 *                      Trước khi chạy migration module: trả schema, bảng, view, sequence, hàm, kiểu của schema đó về mod_<key>_owner.
 *                      Đúng sẵn thì không làm gì (chạy lại được).
 *   quyetTaoDonVi      CSDL đã có đơn vị mà mã SEED_TENANT_CODE chưa có ⇒ KHÔNG tạo đơn vị mới (trước đây lần nâng cấp tạo thêm "Công ty Demo").
 *                      CSDL trống (cài mới) hoặc mã đã có ⇒ chạy seed như cũ.
 * Câu báo viết cho người vận hành: đã làm gì, có cần làm gì không.
 */

/** Đủ cho pg.Pool / pg.Client / PoolClient. */
export interface Queryable { query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: R[] }> }

const id = (s: string) => `"${s.replace(/"/g, '""')}"`;

export interface TraChuKetQua { key: string; schema: string; owner: string; doi: number }

/** Trả quyền sở hữu schema mod_<key> (và mọi đối tượng trong đó) về mod_<key>_owner. Mỗi module một giao dịch. */
export async function traChuSoHuuModule(c: Queryable, mods: Array<{ key: string; schema: string; owner: string }>): Promise<TraChuKetQua[]> {
  const out: TraChuKetQua[] = [];
  for (const m of mods) {
    const co = (await c.query<{ s: boolean; r: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = $1) AS s, EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $2) AS r', [m.schema, m.owner])).rows[0]!;
    if (!co.s || !co.r) continue; // module chưa cài trên CSDL này: migration module sẽ tạo đúng chủ
    const lenh = await lenhTraChu(c, m.schema, m.owner);
    if (!lenh.length) continue;
    await c.query('BEGIN');
    try {
      for (const l of lenh) await c.query(l);
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    }
    out.push({ key: m.key, schema: m.schema, owner: m.owner, doi: lenh.length });
  }
  return out;
}

/** Các câu ALTER … OWNER cần chạy (rỗng = đã đúng chủ). Bảng trước: đổi chủ bảng kéo theo sequence gắn với bảng. */
async function lenhTraChu(c: Queryable, schema: string, owner: string): Promise<string[]> {
  const lenh: string[] = [];
  const o = id(owner);
  const sch = (await c.query<{ chu: string }>('SELECT pg_get_userbyid(nspowner) AS chu FROM pg_namespace WHERE nspname = $1', [schema])).rows[0]!;
  if (sch.chu !== owner) lenh.push(`ALTER SCHEMA ${id(schema)} OWNER TO ${o}`);
  const quanHe = await c.query<{ ten: string; loai: string }>(`
    SELECT c.relname AS ten, c.relkind AS loai FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = $1 AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S') AND pg_get_userbyid(c.relowner) <> $2
       AND NOT (c.relkind = 'S' AND EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.classid = 'pg_class'::regclass AND d.deptype IN ('a', 'i')))
       AND NOT c.relispartition
     ORDER BY c.relkind = 'S', c.relname`, [schema, owner]);
  const kieu: Record<string, string> = { r: 'TABLE', p: 'TABLE', v: 'VIEW', m: 'MATERIALIZED VIEW', f: 'FOREIGN TABLE', S: 'SEQUENCE' };
  for (const r of quanHe.rows) lenh.push(`ALTER ${kieu[r.loai]} ${id(schema)}.${id(r.ten)} OWNER TO ${o}`);
  const ham = await c.query<{ ten: string; doi: string; loai: string }>(`
    SELECT p.proname AS ten, pg_get_function_identity_arguments(p.oid) AS doi, p.prokind AS loai FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = $1 AND pg_get_userbyid(p.proowner) <> $2 ORDER BY 1, 2`, [schema, owner]);
  for (const f of ham.rows) lenh.push(`ALTER ${f.loai === 'p' ? 'PROCEDURE' : f.loai === 'a' ? 'AGGREGATE' : 'FUNCTION'} ${id(schema)}.${id(f.ten)}(${f.doi}) OWNER TO ${o}`);
  const kieuRieng = await c.query<{ ten: string }>(`
    SELECT t.typname AS ten FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
     WHERE n.nspname = $1 AND t.typtype IN ('e', 'd', 'r') AND pg_get_userbyid(t.typowner) <> $2 ORDER BY 1`, [schema, owner]);
  for (const t of kieuRieng.rows) lenh.push(`ALTER TYPE ${id(schema)}.${id(t.ten)} OWNER TO ${o}`);
  return lenh;
}

/** Câu báo cho người vận hành sau khi trả chủ (một dòng mỗi module). */
export function cauTraChu(r: TraChuKetQua): string {
  return `Module ${r.key}: đã tự sửa quyền sở hữu ${r.doi} mục về ${r.owner} (thường gặp sau khi khôi phục bản sao lưu) — không cần làm gì thêm.`;
}

export interface QuyetTaoDonVi { tao: boolean; cau?: string }

/** Có chạy seed (tạo / bổ sung đơn vị SEED_TENANT_CODE) không. */
export async function quyetTaoDonVi(c: Queryable, maDonVi: string): Promise<QuyetTaoDonVi> {
  const coMa = (await c.query<{ co: boolean }>('SELECT EXISTS (SELECT 1 FROM tenants WHERE code = $1) AS co', [maDonVi])).rows[0]?.co === true;
  if (coMa) return { tao: true };
  const ds = (await c.query<{ code: string }>('SELECT code FROM tenants ORDER BY id LIMIT 6')).rows.map((r) => r.code);
  if (!ds.length) return { tao: true };
  const ke = ds.slice(0, 5).join(', ') + (ds.length > 5 ? ', …' : '');
  return {
    tao: false,
    cau: `Đơn vị: bỏ qua bước tạo đơn vị "${maDonVi}" — CSDL đã có đơn vị (${ke}); nâng cấp không tự tạo đơn vị mới. `
      + `Không cần làm gì. Muốn thêm đơn vị: dùng màn Quản trị › Đơn vị. Muốn hết dòng này: đặt SEED_TENANT_CODE trong .env bằng mã đơn vị đang dùng.`,
  };
}
