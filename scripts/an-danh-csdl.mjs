#!/usr/bin/env node
// [2026-12-07 11:02 AM Johnny Chu - Chu Hoàng Anh] AN-DANH-CSDL — ẩn danh bản sao CSDL cho cổng 2 (PHAT-HANH-0.3.0 B-6)
/**
 * Ẩn danh một BẢN SAO CSDL kế toán để chạy lane diagnostics (RELEASE.md §2 cổng 2) và diễn tập B5.
 * Quy trình đầy đủ: docs/ops/BAN-SAO-AN-DANH.md.
 *
 *   pg_restore --section=pre-data … && pg_restore --section=data …                  # nạp bảng + dữ liệu, CHƯA trigger / RLS
 *   DATABASE_URL=postgres://…/ketoan_ban_sao node scripts/an-danh-csdl.mjs --xem   # chỉ in kế hoạch, không sửa
 *   DATABASE_URL=postgres://…/ketoan_ban_sao node scripts/an-danh-csdl.mjs         # ẩn danh (một giao dịch)
 *   pg_restore --section=post-data …                                                # rồi mới nạp khoá ngoại, trigger, RLS
 *
 * - Chỉ chạy khi tên CSDL (current_database(), đọc từ máy chủ) chứa `ban_sao` hoặc `test`, VÀ CSDL chưa có trigger / RLS nào ở
 *   public, mod_* (tức đang giữa pha data và post-data của pg_restore). CSDL đang chạy luôn có trigger bảo vệ sổ → luôn bị từ chối.
 *   Nhờ vậy script không cần tắt trigger bảo vệ sổ (R-LEDGER-1, ngoại lệ E3 không mở rộng); nạp post-data sau đó còn kiểm lại
 *   khoá ngoại trên dữ liệu đã đổi.
 * - Đổi: tên đơn vị / người, MST, địa chỉ, SĐT, email, số tài khoản ngân hàng, website, ghi chú / diễn giải, và các khoá
 *   cùng loại trong cột jsonb. Giữ: số tiền, tài khoản kế toán, ngày, mã, khoá, mã thuế suất (V08…).
 * - Cùng một giá trị gốc → cùng một giá trị mới ở mọi bảng (băm có khoá ngẫu nhiên mỗi lượt, khoá không in, không lưu).
 * - Chuỗi băm audit_logs: dòng nào băm / nối đúng trước khi đổi thì tính lại cho đúng sau khi đổi; dòng vốn sai giữ nguyên sai
 *   (bản sao phải phản ánh lỗi thật, không "chữa" hộ).
 * - Dò sót: trước khi đổi gom MST / SĐT / email gốc, sau khi đổi quét mọi cột text / jsonb; còn sót → ROLLBACK, in chỗ sót
 *   (thêm quy tắc rồi chạy lại). `--chap-nhan-sot` chỉ dùng khi người xem đã xác nhận chỗ báo là trùng ngẫu nhiên.
 * Script KHÔNG đọc CSDL thật: chủ dự án tự pg_dump rồi nạp vào CSDL bản sao.
 */
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const TEN_CSDL_DUOC_PHEP = /(ban_sao|test)/i;
export const kiemTenCsdl = (ten) => typeof ten === 'string' && TEN_CSDL_DUOC_PHEP.test(ten);

/** Bảng cấu hình / thư viện do người làm phần mềm viết (vài bảng mang băm nội dung) — không đụng. */
export const BANG_CAU_HINH = new Set([
  'public.schema_migrations', 'public.module_registry', 'public.help_cards', 'public.help_places', 'public.policy_registry',
  'public.posting_policy_versions', 'public.purchase_policies', 'public.config_packs', 'public.library_settings',
  'public.library_change_requests', 'public.print_profiles', 'public.print_template_settings', 'public.voucher_templates',
  'public.closing_rules', 'public.accounts', 'public.tax_codes', 'public.costing_formulas', 'public.order_formulas',
  'public.posting_reasons', 'public.tenant_role_rules', 'public.setting_values', 'public.ai_cau_hinh', 'public.rulepack_approvals',
  'public.catalog_rule_reviews',
]);
/** Cột `name` là tên đơn vị / người chỉ ở các bảng này; nơi khác `name` là tên hàng, mẫu, tài khoản… */
export const BANG_NAME_LA_DON_VI = new Set([
  'public.partners', 'public.tenants', 'public.branches', 'public.accounting_units', 'public.entity_attributes', 'public.risky_taxpayers',
]);

/** Cột trùng tên quy tắc nhưng không phải dữ liệu cá nhân. */
export const COT_GIU = new Set(['public.item_classes.full_name']);

const QUY_TAC = [
  ['nguoi', /^(full_name|user_name|username|staff_name|employee_name|receiver_name|cashier_name|signer_name|contact|contact_name|bank_account_holder|actor_name)$|_by_name$/],
  ['ten', /^(partner_name|buyer_name|seller_name|company_name|short_name|ten_phap_ly|used_customer|alias|blog_name)$|(^|_)branch_name$/],
  ['mst', /(^|_)(tax_code|tax_id|mst)$/],
  ['diachi', /(^|_)(address|dia_chi)$/],
  ['dt', /(^|_)(phone|mobile|fax)$/],
  ['email', /(^|_)email$/],
  ['stk', /(^|_)account_no$/],
  ['web', /(^|_)website$/],
  ['tudo', /(^|_)(note|ghi_chu|description|dien_giai|memo|reason)$/],
];

/** Loại ẩn danh của một cột (`json` = đi qua cây jsonb), null = giữ nguyên. */
export function phanLoaiCot(schema, bang, cot, kieu, coCheck = false) {
  const t = `${schema}.${bang}`;
  if (BANG_CAU_HINH.has(t) || COT_GIU.has(`${t}.${cot}`)) return null;
  if (kieu === 'jsonb') return 'json';
  if (kieu !== 'text' && kieu !== 'character varying') return null;
  if (cot === 'name') return BANG_NAME_LA_DON_VI.has(t) ? 'ten' : null;
  for (const [loai, re] of QUY_TAC) {
    if (!re.test(cot)) continue;
    // cột có CHECK (vd. closed_reason IN ('het_han', …)) là mã liệt kê, không phải chữ tự do
    return loai === 'tudo' && coCheck ? null : loai;
  }
  return null;
}

/** Khoá jsonb (đã bỏ `_`, `-`, khoảng trắng, viết thường) → loại. */
export const KHOA_JSON = {
  ten: ['partnername', 'customername', 'suppliername', 'buyername', 'sellername', 'companyname', 'shortname', 'tenphaply', 'tendonvi',
    'tenkhachhang', 'tenncc', 'nguoimua', 'nguoiban', 'branchname', 'usedcustomer'],
  nguoi: ['fullname', 'contactname', 'contact', 'accountholder', 'bankaccountholder', 'signername', 'actorname', 'createdbyname',
    'approvedbyname', 'updatedbyname', 'decidedbyname', 'cashiername', 'staffname', 'employeename', 'receivername', 'username'],
  mst: ['taxcode', 'buyertaxcode', 'sellertaxcode', 'partnertaxcode', 'mst', 'taxid'],
  diachi: ['address', 'buyeraddress', 'selleraddress', 'companyaddress', 'shipaddress', 'diachi', 'bankaddress'],
  dt: ['phone', 'mobile', 'fax', 'sdt', 'tel', 'telephone', 'bankphone', 'shipphone', 'usedphone'],
  email: ['email', 'buyeremail', 'selleremail'],
  stk: ['accountno', 'bankaccountno', 'sotaikhoan'],
  web: ['website'],
  tudo: ['note', 'ghichu', 'description', 'diengiai', 'memo'],
};
/** Khoá trỏ tới một đơn vị / người: bên trong nó, `name` / `ten` cũng là tên. */
export const KHOA_DON_VI = ['partner', 'customer', 'supplier', 'buyer', 'seller', 'company', 'congty', 'khachhang', 'ncc', 'contact', 'tenant', 'branch'];

export const chuanKhoa = (k) => k.toLowerCase().replace(/[_\-\s]/g, '');
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const id = (s) => `"${String(s).replace(/"/g, '""')}"`;

/** Hàm tạm (pg_temp) dùng trong lượt ẩn danh. */
export function sqlHam() {
  const khoa = Object.entries(KHOA_JSON).map(([loai, ds]) => `WHEN x IN (${ds.map(lit).join(', ')}) THEN ${lit(loai)}`).join('\n      ');
  return `
CREATE FUNCTION pg_temp.ad_h(k text, v text) RETURNS text LANGUAGE sql STABLE AS
$f$ SELECT encode(sha256(convert_to(current_setting('an_danh.khoa') || chr(31) || k || chr(31) || v, 'UTF8')), 'hex') $f$;
CREATE FUNCTION pg_temp.ad_so(h text, n int) RETURNS text LANGUAGE sql IMMUTABLE AS
$f$ SELECT left(translate(h || h, 'abcdef', '012345'), n) $f$;
CREATE FUNCTION pg_temp.ad(k text, v text) RETURNS text LANGUAGE plpgsql STABLE AS $f$
DECLARE s text := btrim(v); so text;
BEGIN
  IF v IS NULL OR s = '' THEN RETURN v; END IF;
  so := regexp_replace(s, '[^0-9]', '', 'g');
  CASE k
    WHEN 'tudo' THEN RETURN '[ẩn danh]';
    WHEN 'mst' THEN
      IF s ~ '^[0-9]{10}(-[0-9]{3})?$' THEN RETURN pg_temp.ad_so(pg_temp.ad_h('mst', left(s, 10)), 10) || substr(s, 11); END IF;
      IF s ~ '^[0-9]{12}$' THEN RETURN pg_temp.ad_so(pg_temp.ad_h('mst', s), 12); END IF;
      RETURN v; -- mã thuế suất (V08…) hoặc giá trị không phải MST
    WHEN 'ten' THEN RETURN 'Đơn vị ' || upper(left(pg_temp.ad_h(k, lower(s)), 10));
    WHEN 'nguoi' THEN RETURN 'Người ' || upper(left(pg_temp.ad_h(k, lower(s)), 10));
    WHEN 'diachi' THEN RETURN 'Địa chỉ ' || upper(left(pg_temp.ad_h(k, lower(s)), 10));
    WHEN 'dt' THEN RETURN '09' || pg_temp.ad_so(pg_temp.ad_h(k, coalesce(nullif(so, ''), s)), 8);
    WHEN 'email' THEN RETURN 'u' || left(pg_temp.ad_h(k, lower(s)), 12) || '@an-danh.invalid';
    WHEN 'stk' THEN RETURN pg_temp.ad_so(pg_temp.ad_h(k, coalesce(nullif(so, ''), s)), greatest(length(so), 6));
    WHEN 'web' THEN RETURN 'https://an-danh.invalid/' || left(pg_temp.ad_h(k, lower(s)), 8);
    ELSE RETURN v;
  END CASE;
END $f$;
CREATE FUNCTION pg_temp.ad_khoa(k text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT CASE
      ${khoa}
      ELSE NULL END FROM (SELECT regexp_replace(lower(k), '[_\\-\\s]', '', 'g') AS x) q $f$;
-- Thay từng token SĐT / MST / email gốc (bảng ad_goc) trong một chuỗi bằng đúng giá trị mới — mã đối tác là SĐT / MST
-- (khách lẻ) lan sang partner_code, partner_ref, object_id… nên khoá vẫn khớp nhau sau khi đổi.
CREATE FUNCTION pg_temp.ad_thay(t text) RETURNS text LANGUAGE plpgsql STABLE AS $f$
DECLARE r record;
BEGIN
  IF t IS NULL OR t !~ '${RE_CO_TOKEN}' THEN RETURN t; END IF;
  FOR r IN SELECT DISTINCT g.k, g.v, g.moi FROM (${sqlToken('t')}) x JOIN ad_goc g ON g.v = x.tok LOOP
    IF r.k = 'email' THEN
      t := regexp_replace(t, '(^|[^A-Za-z0-9._%+-])' || regexp_replace(r.v, '([.+*?^$(){}|\\[\\]\\\\-])', '\\\\\\1', 'g') || '(?![A-Za-z0-9.-])', '\\1' || r.moi, 'gi');
    ELSE
      t := regexp_replace(t, '(^|[^0-9.])' || r.v || '(?![0-9])', '\\1' || r.moi, 'g');
    END IF;
  END LOOP;
  RETURN t;
END $f$;
CREATE FUNCTION pg_temp.ad_j(j jsonb, don_vi boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql STABLE AS $f$
DECLARE r jsonb; k text; v jsonb; loai text; x text;
BEGIN
  IF j IS NULL THEN RETURN j; END IF;
  CASE jsonb_typeof(j)
    WHEN 'object' THEN
      r := '{}'::jsonb;
      FOR k, v IN SELECT * FROM jsonb_each(j) LOOP
        x := regexp_replace(lower(k), '[_\\-\\s]', '', 'g');
        loai := coalesce(pg_temp.ad_khoa(k), CASE WHEN don_vi AND x IN ('name', 'ten') THEN 'ten' END);
        IF loai IS NOT NULL AND jsonb_typeof(v) = 'string' THEN
          r := r || jsonb_build_object(pg_temp.ad_thay(k), pg_temp.ad(loai, v #>> '{}'));
        ELSE
          r := r || jsonb_build_object(pg_temp.ad_thay(k), pg_temp.ad_j(v, x IN (${KHOA_DON_VI.map(lit).join(', ')})));
        END IF;
      END LOOP;
      RETURN r;
    WHEN 'array' THEN
      SELECT coalesce(jsonb_agg(pg_temp.ad_j(e, don_vi) ORDER BY i), '[]'::jsonb) INTO r FROM jsonb_array_elements(j) WITH ORDINALITY a(e, i);
      RETURN r;
    WHEN 'string' THEN
      IF (j #>> '{}') ~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}$' THEN RETURN to_jsonb(pg_temp.ad('email', j #>> '{}')); END IF;
      RETURN to_jsonb(pg_temp.ad_thay(j #>> '{}'));
    ELSE RETURN j; -- số, logic, null: không đụng (số tiền trong payload giữ nguyên)
  END CASE;
END $f$;`;
}

const RE_CO_TOKEN = '[0-9]{9}|@';
/** Token có thể là SĐT / MST (chuỗi 9–13 chữ số đứng riêng, không phải phần thập phân sau dấu chấm) hoặc email, trong biểu thức text `e`. */
const sqlToken = (e) => `SELECT m[1] AS tok FROM regexp_matches(${e}, '(?:^|[^0-9.])([0-9]{9,13})(?![0-9])', 'g') m
            UNION SELECT lower(m[1]) FROM regexp_matches(${e}, '([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})', 'g') m`;

/** Cột text / jsonb của mọi bảng thường trong public + mod_* (schema module). */
async function docCot(c) {
  const { rows } = await c.query(`
    SELECT c.table_schema AS s, c.table_name AS t, c.column_name AS col, c.data_type AS kieu,
           EXISTS (SELECT 1 FROM pg_constraint k JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey)
                    WHERE k.contype = 'c' AND k.conrelid = format('%I.%I', c.table_schema, c.table_name)::regclass
                      AND a.attname = c.column_name) AS co_check
      FROM information_schema.columns c
      JOIN information_schema.tables b ON b.table_schema = c.table_schema AND b.table_name = c.table_name AND b.table_type = 'BASE TABLE'
     WHERE (c.table_schema = 'public' OR c.table_schema LIKE 'mod\\_%') AND c.is_generated = 'NEVER'
       AND c.data_type IN ('text', 'character varying', 'jsonb')
     ORDER BY 1, 2, c.ordinal_position`);
  return rows;
}

/** Cột text không theo quy tắc nào nhưng không thay token: chuỗi băm, mật khẩu. */
const COT_KHONG_THAY_TOKEN = /(hash|password|secret)$/;

/**
 * Kế hoạch theo bảng (bỏ bảng cấu hình): mỗi cột một loại — loại theo quy tắc, `json`, hoặc `token`
 * (cột text khác: chỉ thay token SĐT / MST / email gốc, vd. partner_code, created_by, object_id).
 */
export function lapKeHoach(cot) {
  const kh = new Map();
  for (const r of cot) {
    const k = `${r.s}.${r.t}`;
    if (BANG_CAU_HINH.has(k)) continue;
    const loai = phanLoaiCot(r.s, r.t, r.col, r.kieu, r.co_check) ?? (COT_KHONG_THAY_TOKEN.test(r.col) ? null : 'token');
    if (!loai) continue;
    if (!kh.has(k)) kh.set(k, { s: r.s, t: r.t, cot: [] });
    kh.get(k).cot.push({ col: r.col, loai });
  }
  return [...kh.values()];
}

const bieuThuc = ({ col, loai }) => (loai === 'json' ? `pg_temp.ad_j(${id(col)})` : loai === 'token' ? `pg_temp.ad_thay(${id(col)})` : `pg_temp.ad(${lit(loai)}, ${id(col)})`);
const dieuKien = ({ col, loai }) => (loai === 'token' ? `${id(col)} ~ '${RE_CO_TOKEN}'` : `${id(col)} IS NOT NULL`);
/** Giá trị gốc chuẩn hoá (cùng dạng với token tìm thấy trong chuỗi). SĐT chỉ lấy dạng 0… / 84… để không đụng số tiền. */
const GOM_GOC = {
  mst: (v) => `CASE WHEN btrim(${v}) ~ '^[0-9]{10}(-[0-9]{3})?$' THEN left(btrim(${v}), 10) WHEN btrim(${v}) ~ '^[0-9]{12}$' THEN btrim(${v}) END`,
  dt: (v) => `substring(regexp_replace(${v}, '[^0-9]', '', 'g') FROM '^(0[0-9]{8,10}|84[0-9]{9,10})$')`,
  email: (v) => `CASE WHEN btrim(${v}) ~ '^[^@\\s]+@[^@\\s]+$' THEN lower(btrim(${v})) END`,
};

/**
 * Chạy ẩn danh. opts: { url, xem?: boolean, chapNhanSot?: boolean, log?: (s) => void }.
 * Trả { db, bang, dong, chuoi, sot: [{ bang, cot, loai, so }], daGhi }.
 */
export async function chayAnDanh(opts) {
  const log = opts.log ?? ((s) => console.log(s));
  const c = new pg.Client({ connectionString: opts.url });
  await c.connect();
  try {
    const { rows: [me] } = await c.query(`SELECT current_database() AS db,
        (SELECT count(*)::int FROM pg_trigger t JOIN pg_class k ON k.oid = t.tgrelid JOIN pg_namespace n ON n.oid = k.relnamespace
          WHERE NOT t.tgisinternal AND (n.nspname = 'public' OR n.nspname LIKE 'mod\\_%')) AS trigger,
        (SELECT count(*)::int FROM pg_class k JOIN pg_namespace n ON n.oid = k.relnamespace
          WHERE k.relrowsecurity AND (n.nspname = 'public' OR n.nspname LIKE 'mod\\_%')) AS rls`);
    if (!kiemTenCsdl(me.db)) throw new Error(`Từ chối: CSDL "${me.db}" không có "ban_sao" / "test" trong tên — script chỉ chạy trên bản sao.`);
    if (me.trigger || me.rls) {
      throw new Error(`Từ chối: CSDL "${me.db}" đã có ${me.trigger} trigger, ${me.rls} bảng bật RLS — script chỉ chạy giữa pg_restore --section=data và --section=post-data (docs/ops/BAN-SAO-AN-DANH.md).`);
    }
    const tatCaCot = await docCot(c);
    const keHoach = lapKeHoach(tatCaCot);
    const theoQuyTac = keHoach.flatMap((b) => b.cot.filter((x) => x.loai !== 'token').map((x) => ({ ...b, ...x })));
    const soToken = keHoach.reduce((n, b) => n + b.cot.filter((x) => x.loai === 'token').length, 0);
    log(`CSDL ${me.db}: ${theoQuyTac.length} cột đổi theo quy tắc, ${soToken} cột text khác thay token SĐT / MST / email gốc.`);
    if (opts.xem) {
      for (const b of keHoach) {
        const ds = b.cot.filter((x) => x.loai !== 'token');
        if (ds.length) log(`  ${b.s}.${b.t}: ${ds.map((x) => `${x.col}(${x.loai})`).join(', ')}`);
      }
      return { db: me.db, bang: keHoach.length, dong: 0, chuoi: 0, sot: [], daGhi: false, keHoach };
    }
    await c.query('BEGIN');
    await c.query(`SET LOCAL statement_timeout = 0`);
    await c.query(`SELECT set_config('an_danh.khoa', $1, true)`, [randomBytes(32).toString('hex')]);
    await c.query(sqlHam());

    // 1. Gom SĐT / MST / email gốc (MST trước: chuỗi số vừa là MST vừa là SĐT thì theo MST) và giá trị mới của từng cái
    await c.query(`CREATE TEMP TABLE ad_goc (v text PRIMARY KEY, k text NOT NULL, moi text) ON COMMIT DROP`);
    for (const loai of ['mst', 'dt', 'email']) for (const x of theoQuyTac.filter((y) => y.loai === loai)) {
      await c.query(`INSERT INTO ad_goc (v, k) SELECT DISTINCT g, ${lit(loai)} FROM (SELECT ${GOM_GOC[loai](id(x.col))} AS g FROM ${id(x.s)}.${id(x.t)}) q
                      WHERE g IS NOT NULL ON CONFLICT DO NOTHING`);
    }
    await c.query(`UPDATE ad_goc SET moi = pg_temp.ad(k, v)`);

    // 2. Chụp tình trạng chuỗi băm audit_logs trước khi đổi
    const { rows: [coHam] } = await c.query(`SELECT to_regprocedure('public.audit_log_hash(public.audit_logs)') IS NOT NULL AS ok`);
    if (coHam.ok) {
      await c.query(`CREATE TEMP TABLE ad_chuoi ON COMMIT DROP AS
        SELECT a.id, a.tenant_id, a.chain_seq, (a.hash IS NOT DISTINCT FROM public.audit_log_hash(a)) AS bam_dung,
               (a.prev_hash IS NOT DISTINCT FROM lag(a.hash) OVER (PARTITION BY a.tenant_id ORDER BY a.chain_seq)) AS noi_dung
          FROM public.audit_logs a WHERE a.chain_seq IS NOT NULL`);
    }

    // 3. Đổi từng bảng
    let dong = 0;
    for (const b of keHoach) {
      const set = b.cot.map((x) => `${id(x.col)} = ${bieuThuc(x)}`).join(', ');
      const where = b.cot.map(dieuKien).join(' OR ');
      const r = await c.query(`UPDATE ${id(b.s)}.${id(b.t)} SET ${set} WHERE ${where}`);
      dong += r.rowCount ?? 0;
    }

    // 4. Nối lại chuỗi băm (chỉ dòng vốn đúng)
    let chuoi = 0;
    if (coHam.ok) {
      const { rows: [n] } = await c.query(`SELECT count(*)::int AS n FROM ad_chuoi`);
      chuoi = n.n;
      await c.query(`DO $d$ DECLARE r record; truoc text; dv bigint; BEGIN
        FOR r IN SELECT * FROM ad_chuoi ORDER BY tenant_id, chain_seq LOOP
          IF dv IS DISTINCT FROM r.tenant_id THEN dv := r.tenant_id; truoc := NULL; END IF;
          IF r.noi_dung THEN UPDATE public.audit_logs SET prev_hash = truoc WHERE id = r.id; END IF;
          IF r.bam_dung THEN UPDATE public.audit_logs a SET hash = public.audit_log_hash(a) WHERE a.id = r.id RETURNING a.hash INTO truoc;
          ELSE SELECT hash INTO truoc FROM public.audit_logs WHERE id = r.id; END IF;
        END LOOP; END $d$`);
    }

    // 5. Dò sót trên mọi cột text / jsonb
    const sot = [];
    const tatCa = new Map();
    for (const r of tatCaCot) {
      const k = `${r.s}.${r.t}`;
      if (!tatCa.has(k)) tatCa.set(k, { s: r.s, t: r.t, cot: [] });
      tatCa.get(k).cot.push(r.col);
    }
    for (const b of tatCa.values()) {
      const vals = b.cot.map((x) => `(${lit(x)}, ${id(x)}::text)`).join(', ');
      const { rows } = await c.query(`
        SELECT v.cot, g.k, count(*)::int AS so
          FROM ${id(b.s)}.${id(b.t)} t CROSS JOIN LATERAL (VALUES ${vals}) v(cot, txt)
          CROSS JOIN LATERAL (${sqlToken('v.txt')}) x
          JOIN ad_goc g ON g.v = x.tok
         WHERE v.txt ~ '${RE_CO_TOKEN}'
         GROUP BY 1, 2`);
      for (const r of rows) sot.push({ bang: `${b.s}.${b.t}`, cot: r.cot, loai: r.k, so: r.so });
    }
    if (sot.length) {
      for (const x of sot) log(`  SÓT ${x.bang}.${x.cot}: ${x.so} giá trị ${x.loai} gốc còn nguyên`);
      if (!opts.chapNhanSot) {
        await c.query('ROLLBACK');
        log('ĐÃ HOÀN TÁC — còn sót dữ liệu gốc. Thêm quy tắc cho cột trên (scripts/an-danh-csdl.mjs) rồi chạy lại.');
        return { db: me.db, bang: keHoach.length, dong, chuoi, sot, daGhi: false };
      }
      log('--chap-nhan-sot: người chạy đã xác nhận các chỗ trên là trùng ngẫu nhiên — vẫn ghi.');
    }
    await c.query(`COMMENT ON DATABASE ${id(me.db)} IS ${lit(`Bản sao ĐÃ ẨN DANH bằng scripts/an-danh-csdl.mjs lúc ${new Date().toISOString()}`)}`);
    await c.query('COMMIT');
    log(`Xong: ${dong} dòng ở ${keHoach.length} bảng; nối lại ${chuoi} dòng chuỗi băm nhật ký; sót ${sot.length}.`);
    return { db: me.db, bang: keHoach.length, dong, chuoi, sot, daGhi: true };
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {}); // nuot-loi: giao dịch có thể chưa mở — lỗi gốc ném tiếp ngay dưới
    throw e;
  } finally {
    await c.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const url = process.env.DATABASE_URL;
  if (!url || args.some((a) => !['--xem', '--chap-nhan-sot'].includes(a))) {
    console.error('Dùng: DATABASE_URL=postgres://…/<csdl có ban_sao|test> node scripts/an-danh-csdl.mjs [--xem] [--chap-nhan-sot]');
    process.exit(2);
  }
  chayAnDanh({ url, xem: args.includes('--xem'), chapNhanSot: args.includes('--chap-nhan-sot') })
    .then((r) => process.exit(r.daGhi || args.includes('--xem') ? 0 : 1))
    .catch((e) => { console.error(e.message); process.exit(1); });
}
