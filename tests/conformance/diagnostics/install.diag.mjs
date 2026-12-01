// [2026-10-29 10:52 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 — luật phát hành, thay đổi Kernel, bảo mật, tự chẩn đoán.
// [2026-10-30 12:37 AM Johnny Chu - Chu Hoàng Anh] PHASE-001 — migration đúng chuẩn, vai trò CSDL thường cho API, bộ test xanh.
// [2026-10-30 10:29 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — tự chẩn đoán L1 / L3, diagnostic_runs, khoá kỳ chặn khi sổ lỗi (PHASES 2.10).
// [2026-10-31 08:27 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — DG-DB-2 hiểu schema: trigger trên khung nhìn bizcity_read.* (0043) cũng phải có và bật
/**
 * Lane diagnostics — kiểm BẢN CÀI (chỉ đọc pg_catalog / cấu hình CSDL), khác ledger.diag.mjs (kiểm dữ liệu sổ).
 * Trả lời: lớp bảo vệ Kernel ở tầng CSDL có còn nguyên trên máy này không? (RULE-SELF-DIAGNOSTICS, RULE-KERNEL)
 */

/**
 * Trigger khai trong migration (đọc tĩnh) — nguồn sự thật để so với CSDL đang chạy. Tên bảng: `bảng` khi ở public,
 * `schema.bảng` khi ở schema khác (vd trigger chỉ đọc trên khung nhìn bizcity_read.*, migration 0043).
 */
const qualify = (schema, table) => (!schema || schema === 'public' ? table : `${schema}.${table}`);
// [2026-12-01 12:01 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 (#805) — DỰNG LẠI theo thứ tự số migration: trigger của bảng đã bị migration sau DROP / đổi tên,
//   hoặc chính trigger bị DROP TRIGGER, không còn "phải có". Trước đây chỉ đọc CREATE TRIGGER ⇒ 11 trigger của bảng đã bỏ có chủ ý (0159, 0160, 0163, 0174) bị báo thiếu.
//   Bỏ chú thích SQL trước khi đọc (chú thích có chữ DROP không tính).
const stripSql = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
export function declaredTriggers(repo) {
  const live = new Map(); // 'bảng.trigger' → { name, table, file }
  const files = repo.list('db/migrations').filter((x) => x.endsWith('.sql')).sort();
  for (const f of files) {
    const t = stripSql(repo.read(`db/migrations/${f}`) ?? '');
    const ev = [];
    for (const m of t.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+(\w+)[\s\S]*?\bON\s+(?:(\w+)\.)?(\w+)/gi)) ev.push({ at: m.index, k: 'tao', name: m[1], table: qualify(m[2], m[3]) });
    for (const m of t.matchAll(/DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?(\w+)\s+ON\s+(?:(\w+)\.)?(\w+)/gi)) ev.push({ at: m.index, k: 'bo-trigger', name: m[1], table: qualify(m[2], m[3]) });
    for (const m of t.matchAll(/DROP\s+(?:TABLE|VIEW|MATERIALIZED\s+VIEW)\s+(?:IF\s+EXISTS\s+)?([\w.,\s]+?)(?:\s+(?:CASCADE|RESTRICT))?\s*;/gi)) {
      for (const x of m[1].split(',').map((s) => s.trim()).filter(Boolean)) { const [a, b] = x.includes('.') ? x.split('.') : [null, x]; ev.push({ at: m.index, k: 'bo-bang', table: qualify(a, b) }); }
    }
    for (const m of t.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:(\w+)\.)?(\w+)\s+RENAME\s+TO\s+(\w+)/gi)) ev.push({ at: m.index, k: 'doi-ten', table: qualify(m[1], m[2]), to: qualify(m[1], m[3]) });
    for (const e of ev.sort((a, b) => a.at - b.at)) {
      if (e.k === 'tao') live.set(`${e.table}.${e.name}`, { name: e.name, table: e.table, file: f });
      else if (e.k === 'bo-trigger') live.delete(`${e.table}.${e.name}`);
      else if (e.k === 'bo-bang') { for (const [k, v] of live) if (v.table === e.table) live.delete(k); }
      else for (const [k, v] of [...live]) if (v.table === e.table) { live.delete(k); live.set(`${e.to}.${v.name}`, { ...v, table: e.to }); }
    }
  }
  return [...live.values()];
}

export const checks = [
  {
    id: 'DG-DB-2', code: 'LEDGER_TRIGGERS',
    title: 'Trigger bảo vệ sổ cái (chỉ thêm, cân Nợ = Có, chặn TRUNCATE) còn đủ, đang bật và không còn cờ thoát',
    gate: 'CONF-RUN', contract: 'kernel', rules: ['R-LEDGER-1', 'R-DB-2', 'R-KER-3', 'R-DIAG-2'], conf: ['CONF-RUN-17'], tier: 0, enforce: 'block', weight: 5,
    async run(ctx) {
      // [2026-11-08 04:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-12 (D004-9): trigger được tạo lại ở 0086 nên khai trùng giữa các migration: gộp theo bảng.trigger; thêm dò trigger còn nhắc cờ thoát allow_ledger_purge
      const want = [...new Map(declaredTriggers(ctx.repo).map((w) => [`${w.table}.${w.name}`, w])).values()];
      const rows = await ctx.db.query(`SELECT t.tgname AS name, n.nspname AS schema, c.relname AS "table", t.tgenabled AS enabled,
                                              pg_get_triggerdef(t.oid) LIKE '%allow_ledger_purge%' AS bypass
                                       FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
                                       JOIN pg_namespace n ON n.oid = c.relnamespace
                                       WHERE NOT t.tgisinternal AND n.nspname NOT IN ('pg_catalog', 'information_schema')`);
      const have = new Map(rows.map((r) => [`${qualify(r.schema, r.table)}.${r.name}`, r.enabled]));
      const findings = [];
      for (const w of want) {
        const k = `${w.table}.${w.name}`;
        if (!have.has(k)) findings.push(ctx.finding(`db/migrations/${w.file}`, null, `trigger ${k} khai trong migration nhưng KHÔNG có trong CSDL`, `missing:${k}`));
        else if (have.get(k) === 'D') findings.push(ctx.finding(`db/migrations/${w.file}`, null, `trigger ${k} đang bị TẮT (ALTER TABLE … DISABLE TRIGGER)`, `disabled:${k}`));
      }
      for (const r of rows) if (r.bypass) findings.push(ctx.finding('db/migrations', null, `trigger ${qualify(r.schema, r.table)}.${r.name} còn nhắc cờ thoát allow_ledger_purge (đã gỡ ở 0086)`, `bypass:${qualify(r.schema, r.table)}.${r.name}`));
      return { examined: want.length, unitBy: 'key', findings, metrics: { declared: want.length, inDb: rows.length } };
    },
  },
  {
    id: 'DG-SEC-1', code: 'DB_APP_ROLE',
    title: 'Có vai trò ketoan_app đúng chuẩn: không superuser, không BYPASSRLS, không sở hữu bảng, ghi được bảng nghiệp vụ',
    gate: 'CONF-RUN', contract: 'kernel', rules: ['R-SEC-6', 'R-KER-3'], conf: [], tier: 1, enforce: 'block', weight: 4,
    async run(ctx) {
      const [r] = await ctx.db.query(`SELECT r.rolsuper AS super, r.rolbypassrls AS bypass, r.rolcanlogin AS login,
               (SELECT count(*)::int FROM pg_tables t WHERE t.schemaname = 'public' AND t.tableowner = r.rolname) AS owns,
               has_table_privilege(r.rolname, 'public.ledger_lines', 'INSERT') AS can_write,
               has_table_privilege(r.rolname, 'public.ledger_lines', 'TRUNCATE') AS can_truncate
          FROM pg_roles r WHERE r.rolname = 'ketoan_app'`);
      const findings = [];
      const add = (msg, key) => findings.push(ctx.finding('db/migrations/0032_vai_tro_ung_dung.sql', null, msg, key));
      if (!r) add('chưa có vai trò ketoan_app — chạy job db-migrate (migration 0032), hoặc người quản trị CSDL tự tạo theo tệp này', 'missing');
      else {
        if (r.super) add('ketoan_app là superuser', 'superuser');
        if (r.bypass) add('ketoan_app có BYPASSRLS', 'bypassrls');
        if (r.owns) add(`ketoan_app sở hữu ${r.owns} bảng — chủ bảng tắt được trigger`, 'owner');
        if (!r.can_write) add('ketoan_app chưa có quyền ghi bảng nghiệp vụ (GRANT trong 0032)', 'no-write');
        if (r.can_truncate) add('ketoan_app có quyền TRUNCATE sổ cái', 'truncate');
      }
      return { examined: 1, unitBy: 'key', findings, notes: r ? [`ketoan_app ${r.login ? 'đã bật đăng nhập (DB_APP_PASSWORD)' : 'chưa bật đăng nhập — API đang dùng vai trò sở hữu'}`] : [] };
    },
  },
  {
    id: 'DG-SEC-2', code: 'DB_CONNECTION_ROLE',
    title: 'Kết nối đang dùng không phải superuser (chạy diagnostics bằng đúng tài khoản CSDL của API để kiểm API)',
    gate: 'CONF-RUN', contract: 'kernel', rules: ['R-SEC-6', 'R-DIAG-2'], conf: [], tier: 1, enforce: 'info', weight: 2,
    async run(ctx) {
      const [r] = await ctx.db.query(`SELECT current_user AS role, r.rolsuper AS super, r.rolbypassrls AS bypass
                                      FROM pg_roles r WHERE r.rolname = current_user`);
      const findings = [];
      if (r?.super) findings.push(ctx.finding(null, null, `kết nối dùng vai trò "${r.role}" là superuser — nếu đây là tài khoản của API: đặt DB_APP_USER=ketoan_app + DB_APP_PASSWORD (R-SEC-6)`, 'superuser'));
      else if (r?.bypass) findings.push(ctx.finding(null, null, `vai trò "${r.role}" có BYPASSRLS — RLS sẽ không có tác dụng`, 'bypassrls'));
      return { examined: 1, unitBy: 'key', findings, notes: ['Đo vai trò của kết nối diagnostics; bản cài thật phải chạy kiểm này bằng đúng chuỗi kết nối của API'] };
    },
  },
  {
    id: 'DG-DB-3', code: 'DB_SETTINGS',
    title: 'CSDL đúng cấu hình nền: PostgreSQL ≥ 16, múi giờ Asia/Ho_Chi_Minh, mã hoá UTF8',
    gate: 'CONF-RUN', contract: 'kernel', rules: ['R-DIAG-2'], conf: [], tier: 1, enforce: 'info', weight: 2,
    async run(ctx) {
      const [r] = await ctx.db.query(`SELECT current_setting('server_version_num')::int AS ver, current_setting('TimeZone') AS tz,
                                             pg_encoding_to_char(d.encoding) AS enc
                                      FROM pg_database d WHERE d.datname = current_database()`);
      const findings = [];
      if (r.ver < 160000) findings.push(ctx.finding(null, null, `PostgreSQL ${r.ver} < 16`, 'version'));
      if (!/Ho_Chi_Minh|Saigon|\+07|UTC\+7/i.test(r.tz)) findings.push(ctx.finding(null, null, `TimeZone = ${r.tz} (chuẩn: Asia/Ho_Chi_Minh — ngày hạch toán lệch quanh nửa đêm)`, 'timezone'));
      if (r.enc !== 'UTF8') findings.push(ctx.finding(null, null, `mã hoá ${r.enc} (chuẩn UTF8)`, 'encoding'));
      return { examined: 3, unitBy: 'key', findings, metrics: r };
    },
  },
  {
    id: 'DG-DB-4', code: 'DB_WRITABLE',
    title: 'CSDL là bản chính, ghi được (không phải bản sao chỉ đọc / đang khôi phục)',
    gate: 'CONF-RUN', contract: 'kernel', rules: ['R-DIAG-9'], conf: [], tier: 1, enforce: 'block', weight: 2,
    async run(ctx) {
      const [r] = await ctx.db.query('SELECT pg_is_in_recovery() AS recovery');
      return { examined: 1, findings: r.recovery ? [ctx.finding(null, null, 'pg_is_in_recovery() = true: API không ghi chứng từ được', 'recovery')] : [] };
    },
  },
  // [2026-11-02 04:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — DG-MOD-1 (ADR-0011 D2, CK-7): module active bị bỏ khi nạp (hash lệch / mã không có) → đỏ; registry trống / chưa có → ghi chú
  {
    id: 'DG-MOD-1', code: 'MODULE_REGISTRY',
    title: 'Module active trong registry được API nạp ở lần khởi động gần nhất (hash khớp, mã có)',
    gate: 'CONF-RUN', contract: 'bizcity_module', rules: ['R-DIAG-9', 'STD-MOD-1'], conf: [], tier: 1, enforce: 'block', weight: 3,
    async run(ctx) {
      const [t] = await ctx.db.query(`SELECT to_regclass('public.module_registry') IS NOT NULL AS ok`);
      if (!t.ok) return { examined: 0, findings: [], notes: ['chưa có bảng module_registry (migration 0052 chưa áp)'] };
      const rows = await ctx.db.query(`SELECT key, status, last_load_result, last_load_at FROM module_registry ORDER BY key`);
      if (!rows.length) return { examined: 0, findings: [], notes: ['registry module trống — API nạp như cũ; chạy job cài đặt (setup) để ghi registry'] };
      const findings = [];
      for (const r of rows) {
        if (r.last_load_result === 'skipped_hash') findings.push(ctx.finding(null, null, `module ${r.key}: hash thư mục lệch registry → API bỏ module — dựng lại + chạy "module sync", hoặc khôi phục mã`, `hash:${r.key}`));
        else if (r.last_load_result === 'skipped_missing') findings.push(ctx.finding(null, null, `module ${r.key}: có trong registry nhưng bản dựng không có mã — gỡ khỏi registry hoặc dựng lại`, `missing:${r.key}`));
        else if (r.status === 'active' && r.last_load_at && r.last_load_result !== 'loaded') findings.push(ctx.finding(null, null, `module ${r.key}: active nhưng lần nạp gần nhất ${r.last_load_result}`, `notloaded:${r.key}`));
      }
      return { examined: rows.length, unitBy: 'key', findings };
    },
  },
];
