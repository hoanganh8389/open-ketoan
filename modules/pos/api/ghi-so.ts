/**
 * Ghi sổ chứng từ máy bán theo cài đặt BH17 (tài liệu docs/nghiep-vu/68):
 *   - 'chot-ngay' (mặc định): chứng từ vào hàng chờ mod_pos.cho_ghi_so theo cửa hàng × ngày; chốt ngày mới nộp sổ từng chứng từ đúng thứ tự.
 *   - 'ngay': nộp sổ ngay như trước.
 * Luật cố định: đơn ghi nợ khách và thu nợ tại máy luôn ghi ngay (công nợ 131 đúng tức thời); ngày đã chốt thì chứng từ đến muộn ghi ngay;
 * huỷ khi còn chờ = đánh dấu huỷ, không phát sinh bút toán. Tồn bán hàng trừ cả đơn đang chờ (stockOf ở catalog.ts).
 * Mọi chỗ POS nộp / huỷ chứng từ sổ đi qua soPos(ctx) — không gọi thẳng ctx.port(LEDGER).submit / cancel.
 */
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — POS ghi sổ sau khi chốt ngày (đóng góp)
// [2026-12-25 08:27 AM Võ Hoàng] BH31 — bước 3: doiChieuDaChuyen — kế toán ghi sổ ở ACC14 thì hàng chờ da-chuyen → da-ghi (ghi_luc), đơn / phiếu trả posted, biên bản ngày cập nhật số đã ghi / chờ ghi; Kernel huỷ / lỗi giữ da-chuyen, trả trạng thái sổ (đóng góp)
// [2026-12-25 09:19 AM Võ Hoàng] BH31 — D-SDRT-9: lechKeToanHuy — chứng từ da-chuyen mà kế toán huỷ ở ACC14 thành mục lệch (cảnh báo) ở bước kiểm cuối ngày, lưu vào biên bản (đóng góp)
// [2026-12-24 04:40 PM Võ Hoàng] STORE-DAY-RT — bước 1 (D-SDRT-7): Kernel trả pending → da-chuyen "Đã chuyển kế toán, chờ ghi sổ", không da-ghi; unchanged hỏi lại Kernel; biên bản tách đã ghi / chờ ghi; tồn POS trừ da-chuyen tới khi có dòng sổ kho; huỷ chứng từ da-chuyen → huy (đóng góp)
import { AppError, Errors, sql, type ActionContext } from '@bizcity/module-sdk';

import { LEDGER, type IngestResult } from '@ketoan/ledger-port';
import { parseShopList } from './domain/returns.js';

type Raw<T> = ReturnType<typeof sql<T>>;

export const POSTING_KEYS = { mode: 'bizcity.pos.posting_mode', nowShops: 'bizcity.pos.posting_now_shops' } as const;
export type CheDoGhiSo = 'chot-ngay' | 'ngay';
/** Trạng thái chứng từ sổ khi còn ở hàng chờ (mod_pos.orders.doc_status, trạng thái phiếu kèm). */
export const CHO_CHOT = 'cho-chot';
/** Trạng thái hàng chờ: Kernel đã nhận, chứng từ ở ACC14 chờ ghi sổ, chưa có bút toán (D-SDRT-7). Không đếm là đã ghi. */
export const DA_CHUYEN = 'da-chuyen';
type SauNop = 'da-ghi' | typeof DA_CHUYEN | 'loi';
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
      let daChuyen = false;
      const queued = await ctx.data.module(async (tx) => {
        const row = (await sql<{ trang_thai: string }>`SELECT trang_thai FROM mod_pos.cho_ghi_so WHERE doc_key = ${doc.docKey} FOR UPDATE`.execute(tx)).rows[0];
        // Đã chuyển sang Kernel (da-ghi / da-chuyen): phiên bản mới nộp thẳng cổng sổ, không quay lại hàng chờ.
        daChuyen = row?.trang_thai === DA_CHUYEN;
        if (row && row.trang_thai !== 'da-ghi' && !daChuyen) {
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
      if (queued) return { docKey: doc.docKey, version, status: CHO_CHOT };
      const r = await L.submit(doc);
      // Dòng da-chuyen giữ phiên bản mới nhất (tồn POS đọc dòng hàng của nó tới khi Kernel ghi sổ).
      if (daChuyen && (r.status === 'posted' || r.status === 'pending')) {
        await ctx.data.module((tx) => sql`UPDATE mod_pos.cho_ghi_so SET doc = ${JSON.stringify(doc)}::jsonb, version = ${version}, doc_no = ${String(doc.docNo ?? '')},
                   trang_thai = ${r.status === 'posted' ? 'da-ghi' : DA_CHUYEN}, ghi_luc = ${r.status === 'posted' ? sql`now()` : null}, updated_at = now()
                   WHERE doc_key = ${doc.docKey}`.execute(tx));
      }
      return r;
    },
    async cancel(docKey: string, reason: string): Promise<{ requested: boolean; reversed: number; cancelled?: boolean }> {
      const huy = await ctx.data.module(async (tx) => (await sql<{ n: number }>`
        UPDATE mod_pos.cho_ghi_so SET trang_thai = 'huy', ly_do_huy = ${reason.slice(0, 500)}, updated_at = now()
         WHERE doc_key = ${docKey} AND trang_thai IN ('cho', 'loi', 'huy') RETURNING 1 AS n`.execute(tx)).rows.length > 0);
      if (huy) return { requested: false, reversed: 0, cancelled: true };
      const r = await L.cancel(docKey, reason);
      // Chứng từ đã chuyển kế toán (da-chuyen): Kernel nhận huỷ (huỷ ngay hoặc vào Chờ huỷ) → dòng hàng chờ thành huy, tồn POS thôi trừ bill đã huỷ.
      await ctx.data.module((tx) => sql`UPDATE mod_pos.cho_ghi_so SET trang_thai = 'huy', ly_do_huy = ${reason.slice(0, 500)}, updated_at = now()
                 WHERE doc_key = ${docKey} AND trang_thai = ${DA_CHUYEN}`.execute(tx));
      return r;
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

/**
 * Trạng thái hàng chờ sau khi nộp (D-SDRT-7): chỉ posted là da-ghi; pending = da-chuyen; unchanged (cùng phiên bản đã có ở Kernel)
 * hỏi lại Kernel qua LEDGER.get — đã ghi đúng phiên bản mới là da-ghi, còn lại da-chuyen. Trả kèm trạng thái sổ ghi vào đơn / phiếu trả.
 */
async function sauNop(L: { get: (docKey: string) => Promise<{ status: string; postedVersion: number | null } | null> }, docKey: string, version: number, status: string): Promise<{ tt: SauNop; so: string }> {
  if (status === 'posted') return { tt: 'da-ghi', so: 'posted' };
  if (status === 'pending') return { tt: DA_CHUYEN, so: 'pending' };
  if (status !== 'unchanged') return { tt: 'loi', so: status };
  const s = await L.get(docKey);
  return s?.status === 'posted' && s.postedVersion === version ? { tt: 'da-ghi', so: 'posted' } : { tt: DA_CHUYEN, so: s?.status ?? 'pending' };
}

/** Số dòng da-chuyen tối đa hỏi Kernel trong một lần đọc; phần còn lại đối chiếu ở lần đọc sau (thứ tự lập). */
const TRAN_DOI_CHIEU = 200;

/**
 * Đối chiếu lười hàng chờ da-chuyen với Kernel (BH31 bước 3, D-SDRT-7): kế toán ghi sổ ở ACC14 (Kernel `posted` đúng phiên bản)
 * ⇒ dòng thành da-ghi kèm ghi_luc (lúc POS thấy Kernel đã ghi), đơn / phiếu trả doc_status pending → posted, biên bản ngày cộng số đã ghi,
 * đếm lại số chờ ghi; ngày hết chờ rời cho-ghi-so. Kernel huỷ / lỗi / còn chờ: giữ da-chuyen — POS không tự huỷ bill khi kế toán huỷ
 * (chính sách chưa chốt), chỉ trả trạng thái sổ để màn báo. Chỉ ghi bảng của module; tồn không đổi (luongCho đã thôi trừ khi có dòng sổ kho).
 * @returns docKey → trạng thái chứng từ ở Kernel (`posted`, `pending`, `cancelled`, `error`, `missing`) của các dòng đã hỏi.
 */
export async function doiChieuDaChuyen(ctx: Pick<ActionContext, 'port' | 'data'>, f: { branches: readonly string[]; from: string; to: string }): Promise<Map<string, string>> {
  const loc = f.branches.length ? sql`AND branch_code IN (${sql.join([...f.branches])})` : sql``;
  const rows = await ctx.data.module(async (tx) => (await sql<{ doc_key: string; version: number }>`
    SELECT doc_key, version FROM mod_pos.cho_ghi_so WHERE trang_thai = ${DA_CHUYEN} AND business_date BETWEEN ${f.from} AND ${f.to} ${loc}
     ORDER BY thu_tu LIMIT ${TRAN_DOI_CHIEU}`.execute(tx)).rows);
  const so = new Map<string, string>();
  if (!rows.length) return so;
  const L = ctx.port(LEDGER);
  const daGhi: string[] = [];
  for (const r of rows) {
    const s = await L.get(r.doc_key);
    so.set(r.doc_key, s?.status ?? 'missing');
    if (s?.status === 'posted' && s.postedVersion === Number(r.version)) daGhi.push(r.doc_key);
  }
  if (!daGhi.length) return so;
  await ctx.data.module(async (tx) => {
    // Chỉ dòng còn da-chuyen (khoá dòng): hai lần đọc cùng lúc không cộng biên bản hai lần.
    const doi = (await sql<{ doc_key: string; branch_code: string; business_date: string }>`
      UPDATE mod_pos.cho_ghi_so SET trang_thai = 'da-ghi', ghi_luc = now(), loi = NULL, updated_at = now()
       WHERE doc_key IN (${sql.join(daGhi)}) AND trang_thai = ${DA_CHUYEN}
       RETURNING doc_key, branch_code, to_char(business_date, 'YYYY-MM-DD') AS business_date`.execute(tx)).rows;
    if (!doi.length) return;
    const keys = doi.map((x) => x.doc_key);
    await sql`UPDATE mod_pos.orders SET doc_status = 'posted' WHERE doc_key IN (${sql.join(keys)}) AND doc_status = 'pending'`.execute(tx);
    await sql`UPDATE mod_pos.returns SET doc_status = 'posted' WHERE doc_key IN (${sql.join(keys)}) AND doc_status = 'pending'`.execute(tx);
    const theoNgay = new Map<string, { branch: string; date: string; n: number }>();
    for (const x of doi) {
      const g = theoNgay.get(`${x.branch_code}|${x.business_date}`) ?? { branch: x.branch_code, date: x.business_date, n: 0 };
      g.n++;
      theoNgay.set(`${x.branch_code}|${x.business_date}`, g);
    }
    for (const g of theoNgay.values()) {
      await sql`
        UPDATE mod_pos.chot_ngay c SET so_chung_tu = c.so_chung_tu + ${g.n}, so_cho_ghi = x.n,
               trang_thai = CASE WHEN c.trang_thai = 'cho-ghi-so' AND x.n = 0 THEN 'da-chot' ELSE c.trang_thai END
          FROM (SELECT count(*)::int AS n FROM mod_pos.cho_ghi_so WHERE branch_code = ${g.branch} AND business_date = ${g.date} AND trang_thai = ${DA_CHUYEN}) x
         WHERE c.branch_code = ${g.branch} AND c.business_date = ${g.date}`.execute(tx);
    }
  });
  return so;
}

/**
 * Mục lệch của bước kiểm cuối ngày (D-SDRT-9): chứng từ đã chuyển kế toán (da-chuyen) mà kế toán huỷ ở ACC14 — bill vẫn còn ở máy bán,
 * tồn vẫn trừ; cửa hàng xử lý (huỷ bill ở máy bán, hoặc báo kế toán). Cảnh báo, không chặn chốt; khi có cổng BL-30 thì ACC14 chặn huỷ chứng từ POS.
 * @param so kết quả doiChieuDaChuyen của đúng cửa hàng × ngày
 */
export function lechKeToanHuy(so: ReadonlyMap<string, string>): MucKiem[] {
  const n = [...so.values()].filter((s) => s === 'cancelled').length;
  return n ? [{ ma: 'ke-toan-huy', muc: 'canh-bao', noiDung: 'Kế toán đã huỷ ở ACC14 chứng từ đang chờ ghi sổ, bill vẫn còn ở máy bán — cửa hàng xử lý', so: n }] : [];
}

/** Chốt ngày: kiểm → nộp sổ từng chứng từ chờ theo thứ tự lập → cập nhật trạng thái đơn / phiếu trả → biên bản (tách đã ghi / chờ ghi). */
export async function chotNgay(ctx: ActionContext, branch: string, date: string, ghiChu?: string) {
  const L = ctx.port(LEDGER);
  // Kế toán có thể đã ghi ở ACC14 chứng từ da-chuyen của ngày: đối chiếu trước để biên bản đếm đúng đã ghi / chờ ghi (bước 3).
  const lech = lechKeToanHuy(await doiChieuDaChuyen(ctx, { branches: [branch], from: date, to: date }));
  const { kiem, docs } = await ctx.data.module(async (tx) => {
    await sql`SELECT pg_advisory_xact_lock(hashtext(${`pos:chot:${ctx.tenant.id}:${branch}:${date}`}))`.execute(tx);
    const kiem = [...await kiemChotNgay(tx, branch, date), ...lech];
    const docs = (await sql<{ doc_key: string; doc: Doc; version: number }>`
      SELECT doc_key, doc, version FROM mod_pos.cho_ghi_so WHERE branch_code = ${branch} AND business_date = ${date} AND trang_thai IN ('cho', 'loi') ORDER BY thu_tu`.execute(tx)).rows;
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
    const { tt, so } = await sauNop(L, d.doc_key, Number(d.version), status);
    if (tt === 'da-ghi') ghi++; else if (tt === 'loi') loi++;
    await ctx.data.module(async (tx) => {
      await sql`UPDATE mod_pos.cho_ghi_so SET trang_thai = ${tt}, loi = ${message}, ghi_luc = ${tt === 'da-ghi' ? sql`now()` : null}, updated_at = now()
                 WHERE doc_key = ${d.doc_key}`.execute(tx);
      if (tt !== 'loi') {
        await sql`UPDATE mod_pos.orders SET doc_status = ${so} WHERE doc_key = ${d.doc_key} AND doc_status = ${CHO_CHOT}`.execute(tx);
        await sql`UPDATE mod_pos.returns SET doc_status = ${so} WHERE doc_key = ${d.doc_key} AND doc_status = ${CHO_CHOT}`.execute(tx);
      }
    });
  }
  return ctx.data.module(async (tx) => {
    const doanhThu = Number((await sql<{ t: string }>`
      SELECT coalesce(sum(total), 0) AS t FROM mod_pos.orders WHERE branch_code = ${branch} AND business_date = ${date} AND status = 'completed'`.execute(tx)).rows[0]?.t ?? 0);
    // Chờ ghi = mọi chứng từ của ngày đang da-chuyen (gồm lần chốt trước), không chỉ lần này.
    const choGhi = Number((await sql<{ n: string }>`
      SELECT count(*) AS n FROM mod_pos.cho_ghi_so WHERE branch_code = ${branch} AND business_date = ${date} AND trang_thai = ${DA_CHUYEN}`.execute(tx)).rows[0]?.n ?? 0);
    const trangThai = loi ? 'chot-loi' : choGhi ? 'cho-ghi-so' : 'da-chot';
    await sql`
      INSERT INTO mod_pos.chot_ngay (tenant_id, branch_code, business_date, trang_thai, so_chung_tu, so_cho_ghi, so_loi, doanh_thu, kiem, ghi_chu, chot_boi, chot_boi_ten)
      VALUES (${ctx.tenant.id}, ${branch}, ${date}, ${trangThai}, ${ghi}, ${choGhi}, ${loi}, ${doanhThu}, ${JSON.stringify(kiem)}::jsonb, ${ghiChu ?? null}, ${ctx.actor.id}, ${ctx.actor.name ?? null})
      ON CONFLICT (tenant_id, branch_code, business_date) DO UPDATE SET trang_thai = EXCLUDED.trang_thai, so_chung_tu = chot_ngay.so_chung_tu + EXCLUDED.so_chung_tu,
        so_cho_ghi = EXCLUDED.so_cho_ghi, so_loi = EXCLUDED.so_loi, doanh_thu = EXCLUDED.doanh_thu, kiem = EXCLUDED.kiem, ghi_chu = coalesce(EXCLUDED.ghi_chu, chot_ngay.ghi_chu),
        chot_boi = EXCLUDED.chot_boi, chot_boi_ten = EXCLUDED.chot_boi_ten, chot_luc = now()`.execute(tx);
    return { branch, date, trangThai, ghi, choGhi, loi, doanhThu, kiem };
  });
}

/** Trạng thái ngày: còn chờ / lỗi = chưa chốt (hoặc còn lỗi); đã chốt mà còn da-chuyen = cho-ghi-so (không báo như đã ghi đủ). */
function trangThaiNgay(conCho: number, daChuyen: number, daLuu: string | null): string {
  if (conCho > 0) return daLuu === 'chot-loi' ? 'chot-loi' : 'chua-chot';
  if (daChuyen > 0) return 'cho-ghi-so';
  return daLuu === 'cho-ghi-so' ? 'da-chot' : (daLuu ?? 'chua-chot');
}

/** Bảng ngày chốt: mỗi cửa hàng × ngày có chứng từ chờ / đã chốt trong khoảng. */
export async function bangChotNgay(tx: Tx, f: { from: string; to: string; branches: string[] }) {
  const loc = f.branches.length ? sql`AND branch_code IN (${sql.join(f.branches)})` : sql``;
  const r = await sql<{ branch_code: string; business_date: string; cho: string; loi: string; da_chuyen: string; da_ghi: string; huy: string; trang_thai: string | null;
    chot_boi_ten: string | null; chot_luc: Date | null; doanh_thu: string | null }>`
    WITH q AS (
      SELECT branch_code, business_date,
             count(*) FILTER (WHERE trang_thai = 'cho') AS cho, count(*) FILTER (WHERE trang_thai = 'loi') AS loi,
             count(*) FILTER (WHERE trang_thai = ${DA_CHUYEN}) AS da_chuyen,
             count(*) FILTER (WHERE trang_thai = 'da-ghi') AS da_ghi, count(*) FILTER (WHERE trang_thai = 'huy') AS huy
        FROM mod_pos.cho_ghi_so WHERE business_date BETWEEN ${f.from} AND ${f.to} ${loc} GROUP BY 1, 2)
    SELECT coalesce(q.branch_code, c.branch_code) AS branch_code, to_char(coalesce(q.business_date, c.business_date), 'YYYY-MM-DD') AS business_date,
           coalesce(q.cho, 0) AS cho, coalesce(q.loi, 0) AS loi, coalesce(q.da_chuyen, 0) AS da_chuyen, coalesce(q.da_ghi, 0) AS da_ghi, coalesce(q.huy, 0) AS huy,
           c.trang_thai, c.chot_boi_ten, c.chot_luc, c.doanh_thu
      FROM q FULL JOIN (SELECT * FROM mod_pos.chot_ngay WHERE business_date BETWEEN ${f.from} AND ${f.to} ${loc}) c
        ON c.branch_code = q.branch_code AND c.business_date = q.business_date
     ORDER BY 2 DESC, 1`.execute(tx);
  return r.rows.map((x) => ({
    branch: x.branch_code, date: x.business_date, cho: Number(x.cho), loi: Number(x.loi), daChuyen: Number(x.da_chuyen), daGhi: Number(x.da_ghi), huy: Number(x.huy),
    trangThai: trangThaiNgay(Number(x.cho) + Number(x.loi), Number(x.da_chuyen), x.trang_thai),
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

/**
 * Chứng từ còn chưa vào sổ kho: cho / loi, và da-chuyen khi Kernel chưa có dòng sổ kho của chứng từ (kế toán chưa ghi ở ACC14).
 * Kernel ghi rồi thì tồn sổ đã trừ — thôi cộng ở đây, không trừ hai lần (D-SDRT-7, NT-BH-141 §3 mục 2).
 */
const chuaVaoSoKho = sql`(c.trang_thai IN ('cho', 'loi')
  OR (c.trang_thai = ${DA_CHUYEN} AND NOT EXISTS (SELECT 1 FROM bizcity_read.stock_moves m WHERE m.doc_key = c.doc_key)))`;

/** Hàng đang chờ ghi sổ theo mã (ĐVT nhỏ nhất): bán = âm, trả = dương; z = phần dòng không hoá đơn. Lọc kho như tồn sổ. */
export async function luongCho(tx: Tx, branch: string, skus: readonly string[], kho: Raw<unknown>): Promise<Map<string, { qty: number; z: number }>> {
  if (!skus.length) return new Map();
  const r = await sql<{ sku: string; qty: string; z: string }>`
    SELECT l->>'sku' AS sku,
           sum(CASE c.doc_type WHEN 'sale' THEN -1 ELSE 1 END * (l->>'qty')::numeric) AS qty,
           sum(CASE WHEN coalesce(c.doc->'extra'->'zLines', '[]'::jsonb) ? split_part(l->>'lineKey', '~', 1)
                    THEN CASE c.doc_type WHEN 'sale' THEN -1 ELSE 1 END * (l->>'qty')::numeric ELSE 0 END) AS z
      FROM mod_pos.cho_ghi_so c CROSS JOIN LATERAL jsonb_array_elements(c.doc->'lines') l
     WHERE c.branch_code = ${branch} AND c.doc_type IN ('sale', 'sale_return') AND ${chuaVaoSoKho}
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
     WHERE c.doc_type IN ('sale', 'sale_return') AND ${chuaVaoSoKho} AND l->>'sku' IN (${sql.join([...skus])})
     GROUP BY 1, 2, 3`.execute(tx);
  return r.rows.map((x) => ({ branch: x.branch_code, warehouse: x.wh, sku: x.sku, qty: Number(x.qty) }));
}

// [2026-12-23 01:44 PM kiennt] NT-KHO-020 — tồn sổ cho kiểm kê gồm cả đơn máy bán chờ chốt ngày (nghiep-vu/68: tồn luôn trừ ngay) (đóng góp)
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
       WHERE c.branch_code = ${branch} AND c.doc_type IN ('sale', 'sale_return') AND ${chuaVaoSoKho} AND l->>'sku' IN (${sql.join(list)})
         ${warehouse ? sql`AND coalesce(nullif(l->>'warehouseCode', ''), ${saleWarehouse}) = ${warehouse}` : sql``}` : sql``}
    ) x GROUP BY x.sku`.execute(tx);
  return r.rows.map((x) => ({ sku: x.sku, qty: Number(x.qty), pending: Number(x.pending) }));
}
// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — số đếm gửi muộn (mất mạng): lùi tồn về đúng lúc đếm (đóng góp)
/**
 * Hàng ra / vào của một mã SAU thời điểm `at`, tính trên cùng tập với `tonGomCho`: đơn đang chờ lập sau `at`, cộng dòng sổ kho nhận sau `at`.
 * Đơn lập trước `at` mà chốt ngày sau `at` không tính (lúc đếm hàng đã ra khỏi kệ).
 */
export async function phatSinhSau(tx: Tx, branch: string, warehouse: string, saleWarehouse: string, sku: string, at: string): Promise<number> {
  const kho = (cot: ReturnType<typeof sql>) => (warehouse ? sql`AND coalesce(nullif(${cot}, ''), ${saleWarehouse}) = ${warehouse}` : sql``);
  const coCho = await coHangCho(tx);
  const r = await sql<{ q: string | null }>`
    SELECT sum(x.q) AS q FROM (
      SELECT m.qty AS q FROM bizcity_read.stock_moves m
       WHERE m.branch_code = ${branch} AND m.sku = ${sku} AND m.received_at > ${at}::timestamptz ${kho(sql`m.warehouse_code`)}
         ${coCho ? sql`AND NOT EXISTS (SELECT 1 FROM mod_pos.cho_ghi_so g WHERE g.doc_key = m.doc_key AND g.created_at <= ${at}::timestamptz)` : sql``}
      ${coCho ? sql`UNION ALL
      SELECT CASE c.doc_type WHEN 'sale' THEN -1 ELSE 1 END * (l->>'qty')::numeric
        FROM mod_pos.cho_ghi_so c CROSS JOIN LATERAL jsonb_array_elements(c.doc->'lines') l
       WHERE c.branch_code = ${branch} AND c.doc_type IN ('sale', 'sale_return') AND ${chuaVaoSoKho} AND l->>'sku' = ${sku}
         AND c.created_at > ${at}::timestamptz ${kho(sql`l->>'warehouseCode'`)}` : sql``}
    ) x`.execute(tx);
  return Number(r.rows[0]?.q ?? 0);
}

// [2026-12-23 02:23 PM kiennt] NT-KHO-020 — hàng chờ theo từng chứng từ cho nút Lấy số tồn của KHO02 (đóng góp)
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
