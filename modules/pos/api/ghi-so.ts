/**
 * Ghi sổ chứng từ máy bán theo cài đặt BH17 (tài liệu docs/nghiep-vu/68):
 *   - 'chot-ngay' (mặc định): chứng từ vào hàng chờ mod_pos.cho_ghi_so theo cửa hàng × ngày; chốt ngày mới nộp sổ từng chứng từ đúng thứ tự.
 *   - 'ngay': nộp sổ ngay như trước.
 * Luật cố định: đơn ghi nợ khách và thu nợ tại máy luôn ghi ngay (công nợ 131 đúng tức thời); ngày đã chốt thì chứng từ đến muộn ghi ngay;
 * huỷ khi còn chờ = đánh dấu huỷ, không phát sinh bút toán. Tồn bán hàng trừ cả đơn đang chờ (stockOf ở catalog.ts).
 * Mọi chỗ POS nộp / huỷ chứng từ sổ đi qua soPos(ctx) — không gọi thẳng ctx.port(LEDGER).submit / cancel.
 */
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — POS ghi sổ sau khi chốt ngày (đóng góp)
import { AppError, Errors, sql, type ActionContext } from '@bizcity/module-sdk';

import { LEDGER, type IngestResult } from '@ketoan/ledger-port';
import { parseShopList } from './domain/returns.js';

type Raw<T> = ReturnType<typeof sql<T>>;

export const POSTING_KEYS = { mode: 'bizcity.pos.posting_mode', nowShops: 'bizcity.pos.posting_now_shops' } as const;
export type CheDoGhiSo = 'chot-ngay' | 'ngay';
/** Trạng thái chứng từ sổ khi còn ở hàng chờ (mod_pos.orders.doc_status, trạng thái phiếu kèm). */
export const CHO_CHOT = 'cho-chot';
export type KetQuaGhi = IngestResult | { docKey: string; version: number; status: typeof CHO_CHOT };
type Doc = Record<string, unknown> & { docKey: string; docType: string };
type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

export const cheDoOf = (v: unknown): CheDoGhiSo => (v === 'ngay' ? 'ngay' : 'chot-ngay');

export async function cheDoGhiSo(ctx: Pick<ActionContext, 'settings'>): Promise<{ mode: CheDoGhiSo; nowShops: string[] }> {
  const [m, s] = await Promise.all([ctx.settings.get<unknown>(POSTING_KEYS.mode), ctx.settings.get<unknown>(POSTING_KEYS.nowShops)]);
  return { mode: cheDoOf(m), nowShops: parseShopList(s) };
}

async function ngayDaChot(tx: Tx, branch: string, date: string): Promise<boolean> {
  return (await sql<{ n: number }>`SELECT 1 AS n FROM mod_pos.chot_ngay WHERE branch_code = ${branch} AND business_date = ${date} AND trang_thai = 'da-chot'`.execute(tx)).rows.length > 0;
}

/** Cổng sổ của POS: nộp / huỷ theo chế độ ghi sổ. `ngay` = bỏ qua hàng chờ (ghi nợ, thu nợ). */
export function soPos(ctx: ActionContext) {
  const L = ctx.port(LEDGER);
  return {
    async submit(doc: Doc, opt: { ngay?: boolean } = {}): Promise<KetQuaGhi> {
      const branch = String(doc.branchCode ?? '');
      const date = String(doc.docDate ?? '').slice(0, 10);
      const version = Number(doc.version ?? 1);
      // Đọc cài đặt ngoài vai trò module (ctx.settings đọc bảng đơn vị — vai trò mod_pos không có quyền).
      const { mode, nowShops } = await cheDoGhiSo(ctx);
      const cho = !opt.ngay && !!branch && !!date && mode === 'chot-ngay' && !nowShops.includes(branch);
      const queued = await ctx.data.module(async (tx) => {
        const row = (await sql<{ trang_thai: string }>`SELECT trang_thai FROM mod_pos.cho_ghi_so WHERE doc_key = ${doc.docKey} FOR UPDATE`.execute(tx)).rows[0];
        // Đã ở hàng chờ (chưa ghi): phiên bản mới thay phiên bản cũ, vẫn chờ.
        if (row && row.trang_thai !== 'da-ghi') {
          await sql`UPDATE mod_pos.cho_ghi_so SET doc = ${JSON.stringify(doc)}::jsonb, version = ${version}, doc_no = ${String(doc.docNo ?? '')},
                     trang_thai = 'cho', loi = NULL, ly_do_huy = NULL, updated_at = now() WHERE doc_key = ${doc.docKey}`.execute(tx);
          return true;
        }
        if (row || !cho || await ngayDaChot(tx, branch, date)) return false;
        await sql`
          INSERT INTO mod_pos.cho_ghi_so (tenant_id, doc_key, branch_code, business_date, doc_type, doc_no, version, doc, nguoi_lap)
          VALUES (${ctx.tenant.id}, ${doc.docKey}, ${branch}, ${date}, ${doc.docType}, ${String(doc.docNo ?? '')}, ${version}, ${JSON.stringify(doc)}::jsonb, ${ctx.actor.id})`.execute(tx);
        return true;
      });
      return queued ? { docKey: doc.docKey, version, status: CHO_CHOT } : L.submit(doc);
    },
    async cancel(docKey: string, reason: string): Promise<{ requested: boolean; reversed: number; cancelled?: boolean }> {
      const huy = await ctx.data.module(async (tx) => (await sql<{ n: number }>`
        UPDATE mod_pos.cho_ghi_so SET trang_thai = 'huy', ly_do_huy = ${reason.slice(0, 500)}, updated_at = now()
         WHERE doc_key = ${docKey} AND trang_thai IN ('cho', 'loi', 'huy') RETURNING 1 AS n`.execute(tx)).rows.length > 0);
      return huy ? { requested: false, reversed: 0, cancelled: true } : L.cancel(docKey, reason);
    },
  };
}

// ---------- Chốt ngày ----------

export type MucKiem = { ma: string; muc: 'chan' | 'canh-bao'; noiDung: string; so: number };

/** Kiểm trước khi chốt: chặn = không chốt được; cảnh báo = vẫn chốt, ghi vào biên bản. */
export async function kiemChotNgay(tx: Tx, branch: string, date: string): Promise<MucKiem[]> {
  const n = async (q: Raw<{ n: string }>) => Number((await q.execute(tx)).rows[0]?.n ?? 0);
  const out: MucKiem[] = [];
  const caMo = await n(sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.shifts WHERE branch_code = ${branch} AND status = 'open' AND (opened_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= ${date}`);
  if (caMo) out.push({ ma: 'ca-mo', muc: 'chan', noiDung: 'Còn ca bán chưa đóng', so: caMo });
  const truoc = await n(sql<{ n: string }>`SELECT count(DISTINCT business_date) AS n FROM mod_pos.cho_ghi_so WHERE branch_code = ${branch} AND business_date < ${date} AND trang_thai IN ('cho', 'loi')`);
  if (truoc) out.push({ ma: 'ngay-truoc', muc: 'chan', noiDung: 'Còn ngày trước chưa chốt', so: truoc });
  const matMang = await n(sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.offline_reviews WHERE branch_code = ${branch} AND business_date = ${date} AND status = 'pending_approval'`);
  if (matMang) out.push({ ma: 'mat-mang', muc: 'canh-bao', noiDung: 'Đơn mất mạng chờ duyệt', so: matMang });
  const hoaDon = await n(sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.einvoice_holds WHERE branch_code = ${branch} AND business_date = ${date} AND status IN ('waiting', 'error')`);
  if (hoaDon) out.push({ ma: 'hoa-don-cho', muc: 'canh-bao', noiDung: 'Hoá đơn chưa phát hành', so: hoaDon });
  const loi = await n(sql<{ n: string }>`SELECT count(*) AS n FROM mod_pos.cho_ghi_so WHERE branch_code = ${branch} AND business_date = ${date} AND trang_thai = 'loi'`);
  if (loi) out.push({ ma: 'loi-lan-truoc', muc: 'canh-bao', noiDung: 'Chứng từ nộp lỗi lần chốt trước (nộp lại)', so: loi });
  return out;
}

/** Chốt ngày: kiểm → nộp sổ từng chứng từ chờ theo thứ tự lập → cập nhật trạng thái đơn / phiếu trả → biên bản. */
export async function chotNgay(ctx: ActionContext, branch: string, date: string, ghiChu?: string) {
  const L = ctx.port(LEDGER);
  const { kiem, docs } = await ctx.data.module(async (tx) => {
    await sql`SELECT pg_advisory_xact_lock(hashtext(${`pos:chot:${ctx.tenant.id}:${branch}:${date}`}))`.execute(tx);
    const kiem = await kiemChotNgay(tx, branch, date);
    const docs = (await sql<{ doc_key: string; doc: Doc }>`
      SELECT doc_key, doc FROM mod_pos.cho_ghi_so WHERE branch_code = ${branch} AND business_date = ${date} AND trang_thai IN ('cho', 'loi') ORDER BY thu_tu`.execute(tx)).rows;
    return { kiem, docs };
  });
  const chan = kiem.filter((k) => k.muc === 'chan');
  if (chan.length) throw Errors.conflict(`Chưa chốt được: ${chan.map((k) => `${k.noiDung} (${k.so})`).join('; ')}`, { kiem });

  let ghi = 0;
  let loi = 0;
  for (const d of docs) {
    await ctx.data.module((tx) => sql`SAVEPOINT pos_chot_ngay`.execute(tx));
    let status: string;
    let message: string | null = null;
    try {
      const r = await L.submit(d.doc);
      status = r.status;
      if (r.status === 'error') message = r.error?.message ?? 'Sổ báo lỗi';
      await ctx.data.module((tx) => sql`RELEASE SAVEPOINT pos_chot_ngay`.execute(tx));
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      await ctx.data.module((tx) => sql`ROLLBACK TO SAVEPOINT pos_chot_ngay`.execute(tx));
      status = 'error';
      message = err.message;
    }
    const ok = status !== 'error';
    if (ok) ghi++; else loi++;
    await ctx.data.module(async (tx) => {
      await sql`UPDATE mod_pos.cho_ghi_so SET trang_thai = ${ok ? 'da-ghi' : 'loi'}, loi = ${message}, ghi_luc = ${ok ? sql`now()` : null}, updated_at = now()
                 WHERE doc_key = ${d.doc_key}`.execute(tx);
      if (ok) {
        await sql`UPDATE mod_pos.orders SET doc_status = ${status} WHERE doc_key = ${d.doc_key} AND doc_status = ${CHO_CHOT}`.execute(tx);
        await sql`UPDATE mod_pos.returns SET doc_status = ${status} WHERE doc_key = ${d.doc_key} AND doc_status = ${CHO_CHOT}`.execute(tx);
      }
    });
  }
  return ctx.data.module(async (tx) => {
    const doanhThu = Number((await sql<{ t: string }>`
      SELECT coalesce(sum(total), 0) AS t FROM mod_pos.orders WHERE branch_code = ${branch} AND business_date = ${date} AND status = 'completed'`.execute(tx)).rows[0]?.t ?? 0);
    const trangThai = loi ? 'chot-loi' : 'da-chot';
    await sql`
      INSERT INTO mod_pos.chot_ngay (tenant_id, branch_code, business_date, trang_thai, so_chung_tu, so_loi, doanh_thu, kiem, ghi_chu, chot_boi, chot_boi_ten)
      VALUES (${ctx.tenant.id}, ${branch}, ${date}, ${trangThai}, ${ghi}, ${loi}, ${doanhThu}, ${JSON.stringify(kiem)}::jsonb, ${ghiChu ?? null}, ${ctx.actor.id}, ${ctx.actor.name ?? null})
      ON CONFLICT (tenant_id, branch_code, business_date) DO UPDATE SET trang_thai = EXCLUDED.trang_thai, so_chung_tu = chot_ngay.so_chung_tu + EXCLUDED.so_chung_tu,
        so_loi = EXCLUDED.so_loi, doanh_thu = EXCLUDED.doanh_thu, kiem = EXCLUDED.kiem, ghi_chu = coalesce(EXCLUDED.ghi_chu, chot_ngay.ghi_chu),
        chot_boi = EXCLUDED.chot_boi, chot_boi_ten = EXCLUDED.chot_boi_ten, chot_luc = now()`.execute(tx);
    return { branch, date, trangThai, ghi, loi, doanhThu, kiem };
  });
}

/** Bảng ngày chốt: mỗi cửa hàng × ngày có chứng từ chờ / đã chốt trong khoảng. */
export async function bangChotNgay(tx: Tx, f: { from: string; to: string; branches: string[] }) {
  const loc = f.branches.length ? sql`AND branch_code IN (${sql.join(f.branches)})` : sql``;
  const r = await sql<{ branch_code: string; business_date: string; cho: string; loi: string; da_ghi: string; huy: string; trang_thai: string | null;
    chot_boi_ten: string | null; chot_luc: Date | null; doanh_thu: string | null }>`
    WITH q AS (
      SELECT branch_code, business_date,
             count(*) FILTER (WHERE trang_thai = 'cho') AS cho, count(*) FILTER (WHERE trang_thai = 'loi') AS loi,
             count(*) FILTER (WHERE trang_thai = 'da-ghi') AS da_ghi, count(*) FILTER (WHERE trang_thai = 'huy') AS huy
        FROM mod_pos.cho_ghi_so WHERE business_date BETWEEN ${f.from} AND ${f.to} ${loc} GROUP BY 1, 2)
    SELECT coalesce(q.branch_code, c.branch_code) AS branch_code, to_char(coalesce(q.business_date, c.business_date), 'YYYY-MM-DD') AS business_date,
           coalesce(q.cho, 0) AS cho, coalesce(q.loi, 0) AS loi, coalesce(q.da_ghi, 0) AS da_ghi, coalesce(q.huy, 0) AS huy,
           c.trang_thai, c.chot_boi_ten, c.chot_luc, c.doanh_thu
      FROM q FULL JOIN (SELECT * FROM mod_pos.chot_ngay WHERE business_date BETWEEN ${f.from} AND ${f.to} ${loc}) c
        ON c.branch_code = q.branch_code AND c.business_date = q.business_date
     ORDER BY 2 DESC, 1`.execute(tx);
  return r.rows.map((x) => ({
    branch: x.branch_code, date: x.business_date, cho: Number(x.cho), loi: Number(x.loi), daGhi: Number(x.da_ghi), huy: Number(x.huy),
    trangThai: Number(x.cho) + Number(x.loi) > 0 ? (x.trang_thai === 'chot-loi' ? 'chot-loi' : 'chua-chot') : (x.trang_thai ?? 'chua-chot'),
    chotBoi: x.chot_boi_ten ?? '', chotLuc: x.chot_luc?.toISOString() ?? null, doanhThu: x.doanh_thu === null ? null : Number(x.doanh_thu),
  }));
}

/** Chứng từ chờ của một ngày (xem trước khi chốt, truy người lập khi lỗi). */
export async function chungTuChoNgay(tx: Tx, branch: string, date: string) {
  const r = await sql<{ doc_key: string; doc_type: string; doc_no: string; trang_thai: string; loi: string | null; ly_do_huy: string | null; nguoi_lap: string | null; total: string | null; created_at: Date }>`
    SELECT doc_key, doc_type, doc_no, trang_thai, loi, ly_do_huy, nguoi_lap, doc->'totals'->>'total' AS total, created_at
      FROM mod_pos.cho_ghi_so WHERE branch_code = ${branch} AND business_date = ${date} ORDER BY thu_tu`.execute(tx);
  return r.rows.map((x) => ({ docKey: x.doc_key, loai: x.doc_type, so: x.doc_no, trangThai: x.trang_thai, loi: x.loi ?? x.ly_do_huy ?? '', nguoiLap: x.nguoi_lap ?? '',
    tien: x.total === null ? null : Number(x.total), luc: x.created_at.toISOString() }));
}

/** Hàng đang chờ ghi sổ theo mã (ĐVT nhỏ nhất): bán = âm, trả = dương; z = phần dòng không hoá đơn. Lọc kho như tồn sổ. */
export async function luongCho(tx: Tx, branch: string, skus: readonly string[], kho: Raw<unknown>): Promise<Map<string, { qty: number; z: number }>> {
  if (!skus.length) return new Map();
  const r = await sql<{ sku: string; qty: string; z: string }>`
    SELECT l->>'sku' AS sku,
           sum(CASE c.doc_type WHEN 'sale' THEN -1 ELSE 1 END * (l->>'qty')::numeric) AS qty,
           sum(CASE WHEN coalesce(c.doc->'extra'->'zLines', '[]'::jsonb) ? split_part(l->>'lineKey', '~', 1)
                    THEN CASE c.doc_type WHEN 'sale' THEN -1 ELSE 1 END * (l->>'qty')::numeric ELSE 0 END) AS z
      FROM mod_pos.cho_ghi_so c CROSS JOIN LATERAL jsonb_array_elements(c.doc->'lines') l
     WHERE c.branch_code = ${branch} AND c.doc_type IN ('sale', 'sale_return') AND c.trang_thai IN ('cho', 'loi')
       AND l->>'sku' IN (${sql.join([...skus])}) ${kho}
     GROUP BY 1`.execute(tx);
  return new Map(r.rows.map((x) => [x.sku, { qty: Number(x.qty), z: Number(x.z) }]));
}

/** Hàng đang chờ ghi sổ của mọi cửa hàng theo mã × kho (gợi ý điều chuyển BH28 — đọc tồn mọi cửa hàng). */
export async function luongChoMoiCuaHang(tx: Tx, skus: readonly string[]): Promise<{ branch: string; warehouse: string; sku: string; qty: number }[]> {
  if (!skus.length) return [];
  const r = await sql<{ branch_code: string; wh: string; sku: string; qty: string }>`
    SELECT c.branch_code, coalesce(l->>'warehouseCode', '') AS wh, l->>'sku' AS sku,
           sum(CASE c.doc_type WHEN 'sale' THEN -1 ELSE 1 END * (l->>'qty')::numeric) AS qty
      FROM mod_pos.cho_ghi_so c CROSS JOIN LATERAL jsonb_array_elements(c.doc->'lines') l
     WHERE c.doc_type IN ('sale', 'sale_return') AND c.trang_thai IN ('cho', 'loi') AND l->>'sku' IN (${sql.join([...skus])})
     GROUP BY 1, 2, 3`.execute(tx);
  return r.rows.map((x) => ({ branch: x.branch_code, warehouse: x.wh, sku: x.sku, qty: Number(x.qty) }));
}

// [2026-12-23 01:44 PM kiennt] NT-KHO-018 — tồn sổ cho kiểm kê gồm cả đơn máy bán chờ chốt ngày (nghiep-vu/68: tồn luôn trừ ngay) (đóng góp)
/**
 * Tồn sổ + hàng đang chờ ghi sổ của một cửa hàng theo mã (ĐVT nhỏ nhất), đọc trong MỘT câu lệnh: chốt ngày chạy cùng lúc không làm đơn bị
 * trừ hai lần hay sót. `warehouse` trống = mọi kho của chi nhánh; dòng chờ không ghi kho thuộc kho bán (`saleWarehouse`).
 */
export async function tonGomCho(tx: Tx, branch: string, warehouse: string, saleWarehouse: string, skus: readonly string[]): Promise<{ sku: string; qty: number; pending: number }[]> {
  const list = [...new Set(skus)];
  if (!list.length) return [];
  const coCho = await coHangCho(tx);
  const r = await sql<{ sku: string; qty: string; pending: string }>`
    SELECT x.sku, sum(x.so + x.cho) AS qty, sum(x.cho) AS pending FROM (
      SELECT sku, qty AS so, 0::numeric AS cho FROM bizcity_read.stock_on_hand
       WHERE branch_code = ${branch} AND sku IN (${sql.join(list)}) ${warehouse ? sql`AND warehouse_code = ${warehouse}` : sql``}
      ${coCho ? sql`UNION ALL
      SELECT l->>'sku', 0::numeric, CASE c.doc_type WHEN 'sale' THEN -1 ELSE 1 END * (l->>'qty')::numeric
        FROM mod_pos.cho_ghi_so c CROSS JOIN LATERAL jsonb_array_elements(c.doc->'lines') l
       WHERE c.branch_code = ${branch} AND c.doc_type IN ('sale', 'sale_return') AND c.trang_thai IN ('cho', 'loi') AND l->>'sku' IN (${sql.join(list)})
         ${warehouse ? sql`AND coalesce(nullif(l->>'warehouseCode', ''), ${saleWarehouse}) = ${warehouse}` : sql``}` : sql``}
    ) x GROUP BY x.sku`.execute(tx);
  return r.rows.map((x) => ({ sku: x.sku, qty: Number(x.qty), pending: Number(x.pending) }));
}

// [2026-12-23 02:23 PM kiennt] NT-KHO-018 — hàng chờ theo từng chứng từ cho nút Lấy số tồn của KHO02 (đóng góp)
/** Máy chủ có mã module máy bán nhưng chưa cài (chưa chạy migration) thì chưa có bảng hàng chờ — coi như không có đơn chờ, module khác vẫn chạy. */
async function coHangCho(tx: Tx): Promise<boolean> {
  return (await sql<{ co: boolean }>`SELECT to_regclass('mod_pos.cho_ghi_so') IS NOT NULL AS co`.execute(tx)).rows[0]?.co === true;
}
export type ChungTuCho = {
  docKey: string; docType: 'sale' | 'sale_return'; date: string; originalDocKey: string;
  lines: { sku: string; itemId: string; name: string; unit: string; warehouse: string; lotNo: string; expDate: string | null; qty: number }[];
};
/** Chứng từ bán / trả của cửa hàng còn chờ ghi sổ đến hết ngày `to`, đúng thứ tự chốt ngày (ngày bán, rồi thứ tự lập). qty luôn dương, ĐVT nhỏ nhất. */
export async function hangChoTheoChungTu(tx: Tx, branch: string, to: string): Promise<ChungTuCho[]> {
  if (!(await coHangCho(tx))) return [];
  const r = await sql<{ doc_key: string; doc_type: 'sale' | 'sale_return'; date: string; doc: { originalDocKey?: string; lines?: Record<string, unknown>[] } }>`
    SELECT doc_key, doc_type, to_char(business_date, 'YYYY-MM-DD') AS date, doc FROM mod_pos.cho_ghi_so
     WHERE branch_code = ${branch} AND business_date <= ${to} AND doc_type IN ('sale', 'sale_return') AND trang_thai IN ('cho', 'loi')
     ORDER BY business_date, thu_tu`.execute(tx);
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  return r.rows.map((x) => ({
    docKey: x.doc_key, docType: x.doc_type, date: x.date, originalDocKey: s(x.doc.originalDocKey),
    lines: (x.doc.lines ?? []).filter((l) => s(l.sku) && Number(l.qty)).map((l) => ({
      sku: s(l.sku), itemId: s(l.itemId), name: s(l.name), unit: s(l.unit), warehouse: s(l.warehouseCode), lotNo: s(l.lotNo), expDate: s(l.expDate) || null, qty: Math.abs(Number(l.qty)),
    })),
  }));
}
