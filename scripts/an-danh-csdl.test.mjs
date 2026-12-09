// [2026-12-07 11:02 AM Johnny Chu - Chu Hoàng Anh] AN-DANH-CSDL — thử script ẩn danh bản sao (PHAT-HANH-0.3.0 B-6)
// Phần thuần chạy luôn. Phần CSDL chỉ chạy khi có AN_DANH_TEST_URL trỏ một CSDL test DÙNG MỘT LẦN (tên chứa `test`) đã nạp
// pre-data + data, CHƯA post-data — test SỬA CSDL đó. Vd. từ CSDL test đã chạy bộ test API (trong container ok-dt-pg):
//   pg_dump -U ketoan -Fc -d ketoan_test_rc1 -f /tmp/rc1.dump && createdb -U ketoan ketoan_test_an_danh
//   pg_restore -U ketoan -d ketoan_test_an_danh --section=pre-data --section=data /tmp/rc1.dump
//   AN_DANH_TEST_URL=postgres://ketoan:ketoan@127.0.0.1:55474/ketoan_test_an_danh node --test scripts/an-danh-csdl.test.mjs
//   pg_restore -U ketoan -d ketoan_test_an_danh --section=post-data /tmp/rc1.dump   # phải không lỗi: khoá ngoại khớp trên dữ liệu đã đổi
import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { chayAnDanh, kiemTenCsdl, lapKeHoach, phanLoaiCot, sqlHam } from './an-danh-csdl.mjs';

test('chỉ nhận CSDL có ban_sao / test trong tên', () => {
  for (const ten of ['ketoan_ban_sao', 'ketoan_test_an_danh', 'BAN_SAO_0712']) assert.equal(kiemTenCsdl(ten), true, ten);
  for (const ten of ['ketoan', 'ketoan_prod', 'tgs_ketoan', '', undefined]) assert.equal(kiemTenCsdl(ten), false, String(ten));
});

test('phân loại cột: tên đơn vị chỉ ở bảng đối tượng, mã liệt kê có CHECK và bảng cấu hình giữ nguyên', () => {
  assert.equal(phanLoaiCot('public', 'partners', 'name', 'text'), 'ten');
  assert.equal(phanLoaiCot('public', 'items', 'name', 'text'), null);
  assert.equal(phanLoaiCot('public', 'ledger_lines', 'partner_name', 'text'), 'ten');
  assert.equal(phanLoaiCot('public', 'ledger_lines', 'tax_code', 'text'), 'mst');
  assert.equal(phanLoaiCot('public', 'users', 'full_name', 'text'), 'nguoi');
  assert.equal(phanLoaiCot('public', 'item_classes', 'full_name', 'text'), null);
  assert.equal(phanLoaiCot('mod_pos', 'deliveries', 'created_by_name', 'text'), 'nguoi');
  assert.equal(phanLoaiCot('mod_phieu_ban', 'orders', 'ship_phone', 'text'), 'dt');
  assert.equal(phanLoaiCot('public', 'promo_alerts', 'closed_reason', 'text', true), null);
  assert.equal(phanLoaiCot('public', 'ledger_links', 'reason', 'text', false), 'tudo');
  assert.equal(phanLoaiCot('public', 'policy_registry', 'content', 'jsonb'), null);
  assert.equal(phanLoaiCot('public', 'audit_logs', 'after_data', 'jsonb'), 'json');
  assert.equal(phanLoaiCot('public', 'ledger_lines', 'amount', 'numeric'), null);
});

test('kế hoạch: cột text khác thay token, trừ cột băm / mật khẩu; bỏ cả bảng cấu hình', () => {
  const kh = lapKeHoach([
    { s: 'public', t: 'debt_items', col: 'partner_code', kieu: 'text' },
    { s: 'public', t: 'audit_logs', col: 'hash', kieu: 'text' },
    { s: 'public', t: 'users', col: 'password_hash', kieu: 'text' },
    { s: 'public', t: 'users', col: 'email', kieu: 'text' },
    { s: 'public', t: 'accounts', col: 'name', kieu: 'text' },
  ]);
  assert.deepEqual(kh.map((b) => [`${b.s}.${b.t}`, b.cot]), [
    ['public.debt_items', [{ col: 'partner_code', loai: 'token' }]],
    ['public.users', [{ col: 'email', loai: 'email' }]],
  ]);
});

test('hàm SQL: khoá jsonb sinh đủ, không còn ký tự thoát hỏng', () => {
  const s = sqlHam();
  assert.match(s, /WHEN x IN \('taxcode', 'buyertaxcode'/);
  assert.match(s, /'\[_\\-\\s\]'/);
  assert.doesNotMatch(s, /\$\{/);
});

const URL = process.env.AN_DANH_TEST_URL;

/** Dấu vân tay mọi cột KHÔNG phải text / jsonb của từng bảng (số tiền, ngày, id, cờ…) — phải giữ nguyên tuyệt đối. */
async function vanTayCotGiu(c) {
  const { rows: cot } = await c.query(`
    SELECT c.table_schema AS s, c.table_name AS t, string_agg(format('%I', c.column_name), ', ' ORDER BY c.ordinal_position) AS ds
      FROM information_schema.columns c JOIN information_schema.tables b USING (table_schema, table_name)
     WHERE b.table_type = 'BASE TABLE' AND (c.table_schema = 'public' OR c.table_schema LIKE 'mod\\_%')
       AND c.data_type NOT IN ('text', 'character varying', 'jsonb') GROUP BY 1, 2 ORDER BY 1, 2`);
  const out = {};
  for (const r of cot) {
    const { rows: [x] } = await c.query(`SELECT count(*)::int AS n, md5(coalesce(string_agg(v, ',' ORDER BY v), '')) AS h
      FROM (SELECT row(${r.ds})::text AS v FROM ${r.s}.${r.t}) q`);
    out[`${r.s}.${r.t}`] = `${x.n}:${x.h}`;
  }
  return out;
}

const DO_KHOP = `SELECT
  (SELECT count(*) FROM supplier_invoices s JOIN partners p ON p.tenant_id = s.tenant_id AND p.code = s.partner_code)::int AS hd_dau_vao,
  (SELECT count(*) FROM authority_invoices a JOIN partners p ON p.tenant_id = a.tenant_id AND p.tax_code = a.seller_tax_code)::int AS hd_ncc,
  (SELECT count(*) FROM business_documents b JOIN partners p ON p.tenant_id = b.tenant_id AND p.code = b.partner_ref)::int AS chung_tu,
  (SELECT count(*) FROM business_documents b JOIN users u ON lower(u.email) = lower(b.created_by))::int AS nguoi_tao,
  (SELECT count(*) FROM partners WHERE tax_code ~ '^[0-9]{10}')::int AS mst_dung_dang`;
const CHUOI_SAI = `SELECT count(*)::int AS n FROM (
  SELECT a.hash IS DISTINCT FROM audit_log_hash(a) OR a.prev_hash IS DISTINCT FROM lag(a.hash) OVER (PARTITION BY a.tenant_id ORDER BY a.chain_seq) AS sai
    FROM audit_logs a WHERE a.chain_seq IS NOT NULL) q WHERE sai`;

test('trên CSDL test: đổi dữ liệu cá nhân, giữ số / ngày / khoá, khoá vẫn khớp, chuỗi băm không thêm dòng sai', { skip: !URL && 'chưa đặt AN_DANH_TEST_URL', timeout: 900_000 }, async () => {
  const sai = URL.replace(/\/[^/?]+(\?|$)/, '/postgres$1');
  await assert.rejects(chayAnDanh({ url: sai, log: () => {} }), /Từ chối: CSDL "postgres"/);

  const c = new pg.Client({ connectionString: URL });
  await c.connect();
  try {
    const truocVanTay = await vanTayCotGiu(c);
    const { rows: [truocKhop] } = await c.query(DO_KHOP);
    const { rows: [truocChuoi] } = await c.query(CHUOI_SAI);
    const { rows: truocTen } = await c.query(`SELECT DISTINCT name FROM partners WHERE name <> '' UNION SELECT DISTINCT email FROM users WHERE email <> ''`);
    const { rows: truocMst } = await c.query(`SELECT DISTINCT tax_code AS v FROM partners WHERE tax_code ~ '^[0-9]{10}'`);
    assert.ok(truocTen.length > 0 && truocMst.length > 0, 'CSDL test cần có đối tác có MST');

    const kq = await chayAnDanh({ url: URL, log: () => {} });
    assert.equal(kq.daGhi, true);
    assert.deepEqual(kq.sot, []);

    assert.deepEqual(await vanTayCotGiu(c), truocVanTay, 'cột số / ngày / id / cờ phải giữ nguyên');
    const { rows: [sauKhop] } = await c.query(DO_KHOP);
    assert.deepEqual(sauKhop, truocKhop, 'khoá đối tác, MST hoá đơn, người tạo phải khớp như trước');
    const { rows: [sauChuoi] } = await c.query(CHUOI_SAI);
    assert.equal(sauChuoi.n, truocChuoi.n, 'không thêm (và không chữa) dòng sai trong chuỗi băm nhật ký');

    const { rows: sauTen } = await c.query(`SELECT DISTINCT name FROM partners UNION SELECT DISTINCT email FROM users`);
    const conTen = new Set(sauTen.map((r) => r.name));
    assert.deepEqual(truocTen.map((r) => r.name).filter((x) => conTen.has(x)), [], 'không còn tên / email gốc');
    const { rows: [conMst] } = await c.query(`SELECT count(*)::int AS n FROM partners WHERE tax_code = ANY ($1)`, [truocMst.map((r) => r.v)]);
    assert.equal(conMst.n, 0, 'không còn MST gốc');
    const { rows: [ghiChu] } = await c.query(`SELECT shobj_description(oid, 'pg_database') AS g FROM pg_database WHERE datname = current_database()`);
    assert.match(ghiChu.g, /ĐÃ ẨN DANH/);

    // CSDL đã có trigger (đã nạp post-data, hoặc CSDL đang chạy) → từ chối, không sửa gì
    await c.query(`CREATE TABLE public.ad_thu_trigger (x int); CREATE FUNCTION public.ad_thu_fn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
                   CREATE TRIGGER ad_thu BEFORE INSERT ON public.ad_thu_trigger FOR EACH ROW EXECUTE FUNCTION public.ad_thu_fn()`);
    try {
      await assert.rejects(chayAnDanh({ url: URL, log: () => {} }), /Từ chối: .*1 trigger/);
    } finally {
      await c.query(`DROP TABLE public.ad_thu_trigger; DROP FUNCTION public.ad_thu_fn()`);
    }
  } finally {
    await c.end();
  }
});
