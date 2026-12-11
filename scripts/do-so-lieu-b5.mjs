#!/usr/bin/env node
// [2026-12-11 06:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5 (00-DAC-TA §B5 mục 3, 6): đo số liệu trước / sau nâng cấp trên bản sao ĐÃ ẨN DANH, rồi so.
/**
 *   node scripts/do-so-lieu-b5.mjs do  <DATABASE_URL> <tệp.json>      # đo, ghi tệp
 *   node scripts/do-so-lieu-b5.mjs so  <truoc.json> <sau.json>        # so; thoát 1 khi số nghiệp vụ lệch
 *
 * Chỉ ĐỌC. Từ chối CSDL không có "ban_sao" hoặc "test" trong tên (không đo trên CSDL thật).
 * Số nghiệp vụ (phải bằng nhau): số dư sổ theo tenant × chi nhánh × tài khoản, số bút toán / dòng, tồn kho số lượng + giá trị theo tenant × mặt hàng,
 * công nợ còn lại theo tenant × tài khoản × đối tượng, hoá đơn thuế, chứng từ theo loại, outbox theo trạng thái, id lớn nhất của bảng sổ (không sinh lại id).
 * Ghi để giải trình (được đổi khi có migration chủ đích): số dòng mọi bảng, vân lược đồ, số migration đã áp.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../apps/api/package.json', import.meta.url));
const pg = require('pg');

const NGHIEP_VU = {
  so_du: `SELECT e.tenant_id::text t, l.branch_id::text b, l.account_code tk, SUM(l.debit)::text no, SUM(l.credit)::text co
            FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`,
  but_toan: `SELECT tenant_id::text t, count(*)::text n, COALESCE(SUM(total), 0)::text tong FROM ledger_entries GROUP BY 1 ORDER BY 1`,
  dong_so: `SELECT tenant_id::text t, count(*)::text n FROM ledger_lines GROUP BY 1 ORDER BY 1`,
  ton_kho: `SELECT tenant_id::text t, sku, SUM(qty)::text sl, COALESCE(SUM(amount), 0)::text gt FROM inventory_movements GROUP BY 1, 2 ORDER BY 1, 2`,
  cong_no: `SELECT tenant_id::text t, account_code tk, partner_id::text dt, side, SUM(amount)::text phat_sinh, SUM(settled_amount)::text da_tru FROM debt_items GROUP BY 1, 2, 3, 4 ORDER BY 1, 2, 3, 4`,
  hoa_don_thue: `SELECT tenant_id::text t, count(*)::text n FROM tax_invoices GROUP BY 1 ORDER BY 1`,
  chung_tu: `SELECT tenant_id::text t, doc_type loai, count(*)::text n FROM accounting_events GROUP BY 1, 2 ORDER BY 1, 2`,
  outbox: `SELECT tenant_id::text t, type, count(*)::text n, max(seq)::text seq FROM event_outbox GROUP BY 1, 2 ORDER BY 1, 2`,
  id_lon_nhat: `SELECT (SELECT max(id) FROM ledger_entries)::text but_toan, (SELECT max(id) FROM ledger_lines)::text dong, (SELECT max(id) FROM accounting_events)::text su_kien, (SELECT max(id) FROM partners)::text doi_tac`,
};

async function do_(url, out) {
  const ten = new URL(url).pathname.slice(1);
  if (!/ban_sao|test/.test(ten)) { console.error(`từ chối: ${ten} không phải bản sao (tên phải có "ban_sao" hoặc "test")`); process.exit(2); }
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query('BEGIN READ ONLY');
    const kq = { csdl: ten, luc: new Date().toISOString(), nghiep_vu: {}, giai_trinh: {} };
    for (const [k, q] of Object.entries(NGHIEP_VU)) {
      await c.query('SAVEPOINT d');
      try { kq.nghiep_vu[k] = (await c.query(q)).rows; await c.query('RELEASE SAVEPOINT d'); } catch (e) { kq.nghiep_vu[k] = { loi: e.message }; await c.query('ROLLBACK TO SAVEPOINT d'); }
    }
    const bang = (await c.query(`SELECT relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind IN ('r', 'p') AND NOT c.relispartition AND n.nspname = 'public' ORDER BY 1`)).rows.map((r) => r.relname);
    kq.giai_trinh.so_dong = {};
    for (const b of bang) kq.giai_trinh.so_dong[b] = Number((await c.query(`SELECT count(*) n FROM "${b}"`)).rows[0].n);
    const luoc = (await c.query(`SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1, 2`)).rows;
    kq.giai_trinh.van_luoc_do = createHash('sha256').update(JSON.stringify(luoc)).digest('hex');
    kq.giai_trinh.so_cot = luoc.length;
    kq.giai_trinh.migration = Number((await c.query('SELECT count(*) n FROM schema_migrations')).rows[0].n);
    await c.query('ROLLBACK');
    writeFileSync(out, `${JSON.stringify(kq, null, 1)}\n`);
    console.log(`đã đo ${ten}: ${bang.length} bảng, ${kq.giai_trinh.migration} migration → ${out}`);
  } finally { await c.end(); }
}

function so(truocF, sauF) {
  const a = JSON.parse(readFileSync(truocF, 'utf8'));
  const b = JSON.parse(readFileSync(sauF, 'utf8'));
  let lech = 0;
  for (const k of Object.keys(a.nghiep_vu)) {
    const x = JSON.stringify(a.nghiep_vu[k]);
    const y = JSON.stringify(b.nghiep_vu[k]);
    if (x === y) { console.log(`  ✓ ${k}`); continue; }
    lech += 1;
    console.log(`  ✗ ${k}\n      trước: ${x.slice(0, 400)}\n      sau:   ${y.slice(0, 400)}`);
  }
  const doi = Object.keys({ ...a.giai_trinh.so_dong, ...b.giai_trinh.so_dong })
    .filter((t) => a.giai_trinh.so_dong[t] !== b.giai_trinh.so_dong[t])
    .map((t) => `${t}: ${a.giai_trinh.so_dong[t] ?? '(chưa có)'} → ${b.giai_trinh.so_dong[t] ?? '(đã bỏ)'}`);
  console.log(`  giải trình: migration ${a.giai_trinh.migration} → ${b.giai_trinh.migration}; cột ${a.giai_trinh.so_cot} → ${b.giai_trinh.so_cot}; bảng đổi số dòng ${doi.length}`);
  for (const d of doi) console.log(`      ${d}`);
  console.log(lech ? `KHÔNG ĐẠT: ${lech} nhóm số nghiệp vụ lệch` : 'ĐẠT: số nghiệp vụ trước = sau');
  process.exit(lech ? 1 : 0);
}

const [cmd, x, y] = process.argv.slice(2);
if (cmd === 'do' && x && y) await do_(x, y);
else if (cmd === 'so' && x && y) so(x, y);
else { console.error('dùng: do <DATABASE_URL> <tệp.json> | so <truoc.json> <sau.json>'); process.exit(2); }
