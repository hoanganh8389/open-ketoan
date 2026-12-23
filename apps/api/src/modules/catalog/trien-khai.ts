// @bizcity-layer M data/masterdata
// [2026-12-23 11:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — công cụ riêng triển khai danh mục cho đơn vị mới: cấp nhóm, nạp cây nhóm, nạp mặt hàng từ tệp cũ, làm mới (xoá vĩnh viễn) (đóng góp)
/**
 * TRIỂN KHAI DANH MỤC HÀNG HOÁ (công cụ ẩn ở DM11, mở bằng mật khẩu). Mỗi bước gửi apply = false để XEM TRƯỚC thay đổi,
 * apply = true để GHI. Mọi bước hỏi mật khẩu "xoá hết danh mục" (HT13 → Công cụ & giám sát, hoặc biến môi trường
 * CATALOG_DEPLOY_PASSWORD / CATALOG_WIPE_PASSWORD) — không có mật khẩu viết sẵn trong mã.
 *
 *   GET  /api/v1/catalog/group-levels             cấp nhóm đang dùng (màn DM11 dựng số cột theo đây)
 *   POST /api/v1/catalog/deploy/unlock            { password } — kiểm mật khẩu để mở công cụ
 *   POST /api/v1/catalog/deploy/group-levels      { password, lens, names, apply }
 *   POST /api/v1/catalog/deploy/tree              { password, rows: [{ code, name }], apply } — mã đầy đủ từng nút (10, 1001, 100101…)
 *   POST /api/v1/catalog/deploy/items             { password, rows: [{ row, oldSku, barcode, name, unit, groupCode }], apply }
 *   POST /api/v1/catalog/deploy/purge             { password, items, groups, aliases, apply }
 *
 * Nút cây nạp vào item_classes (kind group) với mã nội bộ "N" + mã đầy đủ (không đụng dãy số tự cấp của màn DM11) — nạp lại
 * cùng tệp thì chỉ đổi tên nút đổi tên. Mặt hàng: mã mới = mã hoá ba cấp đầu + số thứ tự; mã hàng + mã vạch cũ vào ô Barcode
 * ("mã vạch/mã cũ") để quét hoặc gõ mã nào cũng ra; mặt hàng đã có mã cũ trong Barcode thì bỏ qua (nạp lại không nhân đôi).
 * Làm mới: xoá vĩnh viễn mặt hàng CHƯA có chứng từ / sổ / tồn (dòng bị chặn báo lại), nhóm hàng không cố định không còn
 * mặt hàng, và toàn bộ bảng nhận diện mã hàng NCC. Dòng xoá chép ra JSONL (DATA_DIR/trien-khai/<đơn vị>/<yyyy-mm>.jsonl).
 */
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { sql } from 'kysely';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { setSetting } from '@bizcity/platform/core/settings';
import { checkConfigPassword } from '@bizcity/platform/core/security/tool-password';
import { defineAction, mountActions, type ActionTx, type AnyActionDef } from '@bizcity/platform/core/actions';
import { db, type Db } from '../../db/client.js';
import { authOf, requirePermission } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { addTombstones } from './catalog.service.js';
import { importProducts, type ImportRow } from './catalog-import.js';
import { capNhomOf, doDaiCongDon, KHOA_CAP_NHOM, loiCapNhom, type CapNhom } from './cap-nhom.js';

const tags = ['Triển khai danh mục'];
const ENVS = ['CATALOG_DEPLOY_PASSWORD', 'CATALOG_WIPE_PASSWORD'] as const;
const TIEN_TO = 'N';
const TEN_MAX = 50;
const matKhau = (trx: Db, tenantId: string, password: string | undefined) => checkConfigPassword(trx, tenantId, password, 'triển khai danh mục', 'wipePassword', ENVS);

let hangGhi: Promise<unknown> = Promise.resolve();
/** Chép thay đổi / dòng đã xoá ra JSONL (chỉ ghi thêm), lần lượt để dòng không chen nhau. */
function ghiNhatKy(tenantId: string, event: string, user: string, data: unknown): Promise<void> {
  const run = hangGhi.then(async () => {
    const ts = new Date().toISOString();
    const dir = path.resolve(process.env.DATA_DIR ?? './data', 'trien-khai', String(tenantId).replace(/[^0-9a-zA-Z_-]/g, ''));
    await mkdir(dir, { recursive: true });
    await appendFile(path.join(dir, `${ts.slice(0, 7)}.jsonl`), JSON.stringify({ ts, event, user, data }) + '\n', 'utf8');
  });
  // nuot-loi: hàng đợi chỉ giữ thứ tự ghi; lỗi của lượt này trả cho người gọi qua `run`
  hangGhi = run.catch(() => undefined);
  return run as Promise<void>;
}

// ── Cấp nhóm ───────────────────────────────────────────────────────────────
async function datCapNhom(trx: ActionTx, who: { tenantId: string; actor: string; can: (p: string) => boolean }, i: CapNhom & { apply: boolean }) {
  const moi: CapNhom = { lens: i.lens, names: i.names.map((x) => x.trim()) };
  const loi = loiCapNhom(moi);
  if (loi) throw Errors.validation(loi);
  const cu = await capNhomOf(trx as unknown as Db, who.tenantId);
  const nhom = await sql<{ code: string; parent_code: string | null; name: string; sku_code: string; flexible_code: boolean }>`
    SELECT code, parent_code, name, sku_code, flexible_code FROM item_classes WHERE tenant_id = ${who.tenantId} AND kind = 'group'`.execute(trx);
  const by = new Map(nhom.rows.map((r) => [r.code, r]));
  const capOf = (code: string) => { let n = 0; for (let x = by.get(code); x && n < 50; x = x.parent_code ? by.get(x.parent_code) : undefined) if (x.parent_code || !/^nhóm hàng$/i.test(x.name.trim())) n++; return n; };
  // Nhóm theo luật mã số có mã hoá lệch độ dài mới (nhóm mã linh động không tính).
  const lech = nhom.rows.filter((r) => r.sku_code && !r.flexible_code && /^[0-9A-Z]+$/.test(r.sku_code))
    .map((r) => ({ name: r.name, level: capOf(r.code), skuCode: r.sku_code }))
    .filter((r) => moi.lens[r.level - 1] !== undefined && r.skuCode.length !== moi.lens[r.level - 1]);
  if (i.apply) {
    await setSetting(trx as unknown as Db, who, KHOA_CAP_NHOM, { value: JSON.stringify(moi), reason: 'Triển khai danh mục: đổi cấp nhóm hàng' });
    await ghiNhatKy(who.tenantId, 'group-levels', who.actor, { truoc: cu, sau: moi });
  }
  return { truoc: cu, sau: moi, nhomLech: lech.length, viDuLech: lech.slice(0, 20) };
}

// ── Cây nhóm ───────────────────────────────────────────────────────────────
interface NutCay { code: string; name: string }
interface DongCay { code: string; ma: string; name: string; level: number; parent: string | null; skuCode: string; action: 'create' | 'rename' | 'same' | 'error'; ghiChu: string }

type CoSan = Map<string, { name: string; parent_code: string | null; sku_code: string }>;
interface NguCanh { cd: number[]; trongTep: Map<string, string>; coSan: CoSan }

/** Lỗi về dáng mã của một nút (ký tự, độ dài theo cấp, cấp 1 không bắt đầu bằng 0). */
function loiDangMa(ma: string, level: number, cd: number[]): string[] {
  const loi: string[] = [];
  if (!/^[0-9A-Z]+$/.test(ma)) loi.push('mã chỉ gồm chữ in hoa và số');
  if (!level) loi.push(`mã dài ${ma.length} ký tự — các cấp dài ${cd.join(' / ')}`);
  if (level === 1 && !/^[1-9]/.test(ma)) loi.push('mã cấp 1 không bắt đầu bằng 0');
  return loi;
}

function hanhDongNut(loi: string[], cu: { name: string; sku_code: string } | undefined, ten: string, skuCode: string): DongCay['action'] {
  if (loi.length) return 'error';
  if (!cu) return 'create';
  return cu.name !== ten || cu.sku_code !== skuCode ? 'rename' : 'same';
}

/** Nút cha phải có (trong tệp hoặc đã nạp); nút đã nạp không được đổi cha. */
function loiQuanHe(parent: string | null, cu: { parent_code: string | null } | undefined, nc: NguCanh): string[] {
  const loi: string[] = [];
  if (parent && !nc.trongTep.has(parent.slice(TIEN_TO.length)) && !nc.coSan.has(parent)) loi.push(`chưa có nút cha ${parent.slice(TIEN_TO.length)}`);
  if (cu && (cu.parent_code ?? null) !== parent) loi.push('nút đã có nhưng nằm dưới nhóm khác — làm mới nhóm hàng trước');
  return loi;
}

function xetNut(ma: string, ten: string, nc: NguCanh): DongCay {
  const level = nc.cd.indexOf(ma.length) + 1;
  const loi = loiDangMa(ma, level, nc.cd);
  const dauCha = level > 1 ? nc.cd[level - 2]! : 0;
  const parent = level > 1 ? TIEN_TO + ma.slice(0, dauCha) : null;
  const code = TIEN_TO + ma;
  const cu = nc.coSan.get(code);
  loi.push(...loiQuanHe(parent, cu, nc));
  const skuCode = level ? ma.slice(dauCha) : '';
  const action = hanhDongNut(loi, cu, ten, skuCode);
  const ghiChu = action === 'rename' ? `đang tên "${cu!.name}"` : loi.join('; ');
  return { code, ma, name: ten, level, parent, skuCode, action, ghiChu };
}

function xetCay(rows: NutCay[], cap: CapNhom, coSan: CoSan): DongCay[] {
  const trongTep = new Map<string, string>();
  for (const r of rows) if (!trongTep.has(r.code)) trongTep.set(r.code, r.name);
  const nc: NguCanh = { cd: doDaiCongDon(cap), trongTep, coSan };
  return [...trongTep].map(([ma, ten]) => xetNut(ma, ten, nc)).sort((a, b) => a.ma.localeCompare(b.ma));
}

async function napCay(trx: ActionTx, tenantId: string, actor: string, i: { rows: NutCay[]; apply: boolean }) {
  const cap = await capNhomOf(trx as unknown as Db, tenantId);
  const co = await sql<{ code: string; name: string; parent_code: string | null; sku_code: string; is_fixed: boolean }>`
    SELECT code, name, parent_code, sku_code, is_fixed FROM item_classes WHERE tenant_id = ${tenantId} AND kind = 'group'`.execute(trx);
  const coSan = new Map(co.rows.map((r) => [r.code, r]));
  const dong = xetCay(i.rows.map((r) => ({ code: r.code.trim().toUpperCase(), name: r.name.trim() })).filter((r) => r.code && r.name), cap, coSan);
  const nhomCu = co.rows.filter((r) => !r.is_fixed && !r.code.startsWith(TIEN_TO)).length;
  const dem = (a: DongCay['action']) => dong.filter((x) => x.action === a).length;
  const tom = { taoMoi: dem('create'), doiTen: dem('rename'), giuNguyen: dem('same'), loi: dem('error'), nhomCuConLai: nhomCu };
  if (i.apply) {
    if (tom.loi) throw Errors.validation(`Còn ${tom.loi} nút lỗi — sửa tệp rồi xem lại`);
    for (const d of [...dong].sort((a, b) => a.level - b.level)) {
      if (d.action === 'same') continue;
      await sql`INSERT INTO item_classes (tenant_id, kind, code, name, parent_code, sku_code, is_active, created_by, updated_by)
        VALUES (${tenantId}, 'group', ${d.code}, ${d.name}, ${d.parent}, ${d.skuCode}, true, ${actor}, ${actor})
        ON CONFLICT (tenant_id, kind, code) DO UPDATE SET name = EXCLUDED.name, sku_code = EXCLUDED.sku_code, updated_at = now(), updated_by = EXCLUDED.updated_by`.execute(trx);
    }
    await writeAudit(trx, { tenantId, actor, action: 'catalog.deploy.tree', objectType: 'item_class:group', objectId: '*', after: tom });
    await ghiNhatKy(tenantId, 'tree', actor, { ...tom, nut: dong.filter((x) => x.action !== 'same').map((x) => [x.ma, x.name]) });
  }
  return { ...tom, rows: dong };
}

// ── Mặt hàng ───────────────────────────────────────────────────────────────
interface HangCu { row: number; oldSku: string; barcode: string; name: string; unit: string; groupCode: string }
interface DongHang { row: number; oldSku: string; sku: string; name: string; unit: string; barcode: string; groupCode: string; groupName: string; action: 'create' | 'skip' | 'error'; ghiChu: string[] }

const thuong = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** Tên quá dài → cắt; tên trùng (mặt hàng đã có hoặc dòng trước trong tệp) → thêm mã cũ ở cuối. */
function suaTen(name: string, oldSku: string, daDung: Set<string>): { ten: string; ghiChu: string[] } {
  const ghiChu: string[] = [];
  let ten = name.replace(/\s+/g, ' ').trim();
  if (ten.length > TEN_MAX) { ten = ten.slice(0, TEN_MAX).trim(); ghiChu.push(`tên cắt còn ${TEN_MAX} ký tự`); }
  if (daDung.has(thuong(ten))) {
    const duoi = ` ${oldSku.slice(-8)}`;
    ten = ten.slice(0, TEN_MAX - duoi.length).trim() + duoi;
    ghiChu.push('tên trùng — thêm mã cũ ở cuối');
  }
  daDung.add(thuong(ten));
  return { ten, ghiChu };
}

type NhomDong = { code: string; name: string; parent_code: string | null; sku_code: string };
interface NguCanhHang { byCode: Map<string, NhomDong>; maCuDaNap: Map<string, string>; tenDaDung: Set<string>; soCuoi: (prefix: string) => number }

/** Chuỗi nhóm từ cấp 1 tới nhóm (bỏ nút gốc chung "Nhóm hàng"). */
function chuoiNhom(byCode: Map<string, NhomDong>, code: string): NhomDong[] {
  const up: NhomDong[] = [];
  for (let x = byCode.get(code), n = 0; x && n < 50; x = x.parent_code ? byCode.get(x.parent_code) : undefined, n++) up.unshift(x);
  return up.filter((x) => x.parent_code || !/^nhóm hàng$/i.test(x.name.trim()));
}

function loiNhomHang(r: HangCu, g: NhomDong | undefined, ba: NhomDong[]): string[] {
  const loi: string[] = [];
  if (!r.name.trim()) loi.push('thiếu tên hàng');
  if (!g) loi.push(`chưa chọn nhóm mới cho dòng này (nhóm "${r.groupCode}" chưa có)`);
  else if (ba.length < 3) loi.push('nhóm phải từ cấp 3 trở xuống');
  else if (ba.some((x) => !x.sku_code)) loi.push('nhóm ba cấp đầu còn thiếu mã hoá');
  return loi;
}

/** Phần chung của dòng: nhóm mới, chuỗi nhóm, Barcode = mã vạch cũ / mã hàng cũ (bỏ trùng), ĐVT mặc định Cái. */
function nenHang(r: HangCu, nc: NguCanhHang) {
  const oldSku = r.oldSku.trim();
  const g = nc.byCode.get(TIEN_TO + r.groupCode.trim()) ?? nc.byCode.get(r.groupCode.trim());
  const ch = g ? chuoiNhom(nc.byCode, g.code) : [];
  const barcode = [...new Set([r.barcode.trim(), oldSku].filter(Boolean))].join('/');
  return { g, ch, base: { row: r.row, oldSku, unit: r.unit.trim() || 'Cái', barcode, groupCode: g?.code ?? r.groupCode, groupName: ch.map((x) => x.name).join(' / ') } };
}

function xetHang(r: HangCu, nc: NguCanhHang): DongHang {
  const { g, ch, base } = nenHang(r, nc);
  const oldSku = base.oldSku;
  const daCo = nc.maCuDaNap.get(oldSku.toUpperCase()) ?? nc.maCuDaNap.get(r.barcode.trim().toUpperCase() || '-');
  if (daCo) return { ...base, sku: daCo, name: r.name, action: 'skip', ghiChu: ['đã nạp (mã cũ có trong Barcode)'] };
  const ba = ch.slice(0, 3);
  const loi = loiNhomHang(r, g, ba);
  if (loi.length) return { ...base, sku: '', name: r.name, action: 'error', ghiChu: loi };
  const prefix = ba.map((x) => x.sku_code).join('');
  const n = nc.soCuoi(prefix);
  const { ten, ghiChu } = suaTen(r.name, oldSku, nc.tenDaDung);
  if (n > 999) return { ...base, sku: '', name: ten, action: 'error', ghiChu: [`đầu mã ${prefix} đã hết số thứ tự`] };
  return { ...base, sku: prefix + String(n).padStart(3, '0'), name: ten, action: 'create', ghiChu };
}

async function nguCanhHang(t: Db, tenantId: string): Promise<NguCanhHang> {
  const [nhom, hang] = await Promise.all([
    t.selectFrom('item_classes').select(['code', 'name', 'parent_code', 'sku_code']).where('tenant_id', '=', tenantId).where('kind', '=', 'group').execute(),
    t.selectFrom('products').select(['sku', 'name', 'barcode']).where('tenant_id', '=', tenantId).execute(),
  ]);
  const maCuDaNap = new Map<string, string>();
  for (const p of hang) for (const b of (p.barcode ?? '').split('/').map((x) => x.trim().toUpperCase()).filter(Boolean)) maCuDaNap.set(b, p.sku);
  const daCap = new Map<string, number>();
  const soCuoi = (prefix: string) => {
    const truoc = daCap.get(prefix) ?? Math.max(0, ...hang.map((p) => new RegExp(`^${prefix}([0-9]{3})$`).exec(p.sku)?.[1]).filter(Boolean).map(Number));
    daCap.set(prefix, truoc + 1);
    return truoc + 1;
  };
  return { byCode: new Map(nhom.map((g) => [g.code, g])), maCuDaNap, tenDaDung: new Set(hang.map((p) => thuong(p.name))), soCuoi };
}

interface Ai { tenantId: string; actor: string; by: string }
async function napHang(trx: ActionTx, ai: Ai, i: { rows: HangCu[]; apply: boolean }) {
  const { tenantId, actor, by } = ai;
  const nc = await nguCanhHang(trx as unknown as Db, tenantId);
  const dong = i.rows.map((r) => xetHang(r, nc));
  const tao = dong.filter((d) => d.action === 'create');
  const rows: ImportRow[] = tao.map((d) => ({ row: d.row, sku: d.sku, name: d.name, unit: d.unit, groupCode: d.groupCode, barcode: d.barcode }));
  const kq = rows.length ? await importProducts(trx, tenantId, actor, rows, !i.apply, by) : { rows: [] as { row: number; action: string; errors: string[] }[] };
  for (const x of kq.rows) if (x.action === 'error') { const d = tao.find((y) => y.row === x.row)!; d.action = 'error'; d.ghiChu.push(...x.errors); }
  const dem = (a: DongHang['action']) => dong.filter((x) => x.action === a).length;
  const tom = { taoMoi: dem('create'), boQua: dem('skip'), loi: dem('error') };
  if (i.apply) await ghiNhatKy(tenantId, 'items', actor, { ...tom, hang: dong.filter((x) => x.action === 'create').map((x) => [x.sku, x.oldSku, x.name]) });
  return { ...tom, rows: dong };
}

// ── Làm mới (xoá vĩnh viễn) ────────────────────────────────────────────────
/** Bảng nghiệp vụ trỏ tới item_id: mặt hàng có dòng ở đây thì giữ (sổ / chứng từ / tồn không xoá được). */
const BANG_CHAN: Record<string, string> = {
  ledger_lines: 'sổ cái', inventory_movements: 'phiếu nhập / xuất kho', inventory_costs: 'giá vốn', supplier_invoice_lines: 'hoá đơn nhà cung cấp', stock_levels: 'tồn kho',
  sale_program_usage: 'chương trình bán hàng', item_lots: 'lô hàng', inventory_lot_moves: 'lô hàng', item_serials: 'mã định danh (seri)',
};
/** Bảng cấu hình của mặt hàng, xoá cùng. */
const BANG_CON = ['supplier_item_aliases', 'supplier_products', 'supplier_items', 'stock_sku_settings', 'item_classification', 'item_codes'] as const;

/** Mặt hàng cha / mặt hàng được gộp vào của mặt hàng bị giữ cũng phải giữ (khoá ngoại tự trỏ). */
function giuCaCha(all: { item_id: string; parent_item_id: string | null; merged_into_item_id: string | null }[], chan: Map<string, string>): void {
  const chaCua = (it: (typeof all)[number]) => [it.parent_item_id, it.merged_into_item_id].filter((p): p is string => Boolean(p) && !chan.has(p!));
  for (let moi = all.filter((it) => chan.has(it.item_id)).flatMap(chaCua); moi.length; moi = all.filter((it) => moi.includes(it.item_id)).flatMap(chaCua)) {
    for (const p of moi) chan.set(p, 'mặt hàng con / gộp đang giữ');
  }
}

async function hangXoaDuoc(trx: Db, tenantId: string) {
  const all = (await sql<{ item_id: string; parent_item_id: string | null; merged_into_item_id: string | null }>`
    SELECT item_id::text, parent_item_id::text, merged_into_item_id::text FROM items WHERE tenant_id = ${tenantId}`.execute(trx)).rows;
  const chan = new Map<string, string>();
  for (const [b, ten] of Object.entries(BANG_CHAN)) {
    const r = await sql<{ id: string }>`SELECT DISTINCT item_id::text AS id FROM ${sql.table(b)} WHERE tenant_id = ${tenantId} AND item_id IS NOT NULL`.execute(trx);
    for (const x of r.rows) if (!chan.has(x.id)) chan.set(x.id, ten);
  }
  const ct = await sql<{ id: string }>`SELECT DISTINCT unnest(ARRAY[item_id, gift_item_id])::text AS id FROM sale_programs WHERE tenant_id = ${tenantId}`.execute(trx);
  for (const x of ct.rows) if (x.id && !chan.has(x.id)) chan.set(x.id, 'chương trình khuyến mại');
  giuCaCha(all, chan);
  return { xoa: all.map((x) => x.item_id).filter((id) => !chan.has(id)), chan };
}

async function xoaHang(trx: Db, tenantId: string, actor: string, ids: string[]) {
  if (!ids.length) return 0;
  const sp = (await sql<{ j: Record<string, unknown> }>`SELECT to_jsonb(p) AS j FROM products p WHERE tenant_id = ${tenantId} AND item_id::text = ANY(${ids})`.execute(trx)).rows.map((r) => r.j);
  await ghiNhatKy(tenantId, 'purge-items', actor, sp);
  const skus = sp.map((p) => String(p.sku));
  await sql`SELECT set_config('bizcity.catalog_purge', 'on', true)`.execute(trx);
  await sql`DELETE FROM product_units WHERE tenant_id = ${tenantId} AND item_id::text = ANY(${ids})`.execute(trx);
  await sql`DELETE FROM product_prices WHERE tenant_id = ${tenantId} AND item_id::text = ANY(${ids})`.execute(trx);
  await sql`DELETE FROM products WHERE tenant_id = ${tenantId} AND item_id::text = ANY(${ids})`.execute(trx);
  for (const b of BANG_CON) await sql`DELETE FROM ${sql.table(b)} WHERE tenant_id = ${tenantId} AND item_id::text = ANY(${ids})`.execute(trx);
  await sql`DELETE FROM items WHERE tenant_id = ${tenantId} AND item_id::text = ANY(${ids})`.execute(trx);
  await sql`SELECT set_config('bizcity.catalog_purge', 'off', true)`.execute(trx);
  await sql`DELETE FROM catalog_trash WHERE tenant_id = ${tenantId} AND catalog = 'products'`.execute(trx);
  await addTombstones(trx, tenantId, 'product', skus);
  return ids.length;
}

/** Nhóm không cố định không còn mặt hàng (kể cả nhánh con) — cùng ngành / nhãn sinh theo nhóm. */
async function nhomXoaDuoc(trx: Db, tenantId: string, boQuaHang: Set<string>) {
  const g = (await sql<{ code: string; parent_code: string | null; is_fixed: boolean }>`SELECT code, parent_code, is_fixed FROM item_classes WHERE tenant_id = ${tenantId} AND kind = 'group'`.execute(trx)).rows;
  const dung = (await sql<{ c: string; id: string }>`SELECT group_code AS c, item_id::text AS id FROM products WHERE tenant_id = ${tenantId} AND group_code IS NOT NULL`.execute(trx)).rows;
  const giu = new Set(g.filter((x) => x.is_fixed).map((x) => x.code));
  for (const d of dung) if (!boQuaHang.has(d.id)) giu.add(d.c);
  const cha = new Map(g.map((x) => [x.code, x.parent_code]));
  for (const c of [...giu]) for (let p = cha.get(c), n = 0; p && n < 50; p = cha.get(p), n++) giu.add(p);
  return g.map((x) => x.code).filter((c) => !giu.has(c));
}

type LuaChonMoi = { items: boolean; groups: boolean; aliases: boolean; apply: boolean };
const demNhanDien = async (t: Db, tenantId: string) => Number((await sql<{ n: string }>`SELECT count(*) AS n FROM supplier_item_aliases WHERE tenant_id = ${tenantId}`.execute(t)).rows[0]?.n ?? 0);

async function xoaNhanDien(t: Db, tenantId: string, actor: string) {
  const ds = (await sql<{ j: unknown }>`SELECT to_jsonb(a) AS j FROM supplier_item_aliases a WHERE tenant_id = ${tenantId}`.execute(t)).rows.map((r) => r.j);
  await ghiNhatKy(tenantId, 'purge-aliases', actor, ds);
  await sql`DELETE FROM supplier_item_aliases WHERE tenant_id = ${tenantId}`.execute(t);
}

async function xoaNhom(t: Db, tenantId: string, actor: string, nhom: string[]) {
  if (!nhom.length) return;
  const ds = (await sql<{ j: unknown }>`SELECT to_jsonb(c) AS j FROM item_classes c WHERE tenant_id = ${tenantId} AND kind = 'group' AND code = ANY(${nhom})`.execute(t)).rows.map((r) => r.j);
  await ghiNhatKy(tenantId, 'purge-groups', actor, ds);
  await sql`DELETE FROM item_classes WHERE tenant_id = ${tenantId} AND kind = 'group' AND code = ANY(${nhom})`.execute(t);
  await sql`DELETE FROM item_classes c WHERE c.tenant_id = ${tenantId} AND c.kind IN ('industry', 'brand') AND c.code = ANY(${nhom})
    AND NOT EXISTS (SELECT 1 FROM products p WHERE p.tenant_id = c.tenant_id AND (p.industry_code = c.code OR p.brand_code = c.code))`.execute(t);
}

/** Xem trước: đếm mặt hàng xoá / giữ (kèm ví dụ dòng giữ và lý do), nhóm xoá, dòng nhận diện NCC xoá. */
async function xemLamMoi(t: Db, tenantId: string, i: LuaChonMoi) {
  const h = await hangXoaDuoc(t, tenantId);
  const nhom = i.groups ? await nhomXoaDuoc(t, tenantId, new Set(i.items ? h.xoa : [])) : [];
  const viDuGiu = i.items ? (await sql<{ sku: string; name: string; id: string }>`SELECT sku, name, item_id::text AS id FROM products WHERE tenant_id = ${tenantId} AND item_id::text = ANY(${[...h.chan.keys()]}) ORDER BY sku LIMIT 30`.execute(t)).rows
    .map((r) => ({ sku: r.sku, name: r.name, lyDo: h.chan.get(r.id) ?? '' })) : [];
  const tom = { hangXoa: i.items ? h.xoa.length : 0, hangGiu: i.items ? h.chan.size : 0, nhomXoa: nhom.length, nhanDienXoa: i.aliases ? await demNhanDien(t, tenantId) : 0, viDuGiu };
  return { tom, hangXoa: i.items ? h.xoa : [], nhom };
}

async function lamMoi(trx: ActionTx, tenantId: string, actor: string, i: LuaChonMoi) {
  const t = trx as unknown as Db;
  const x = await xemLamMoi(t, tenantId, i);
  if (!i.apply) return x.tom;
  if (i.aliases) await xoaNhanDien(t, tenantId, actor);
  await xoaHang(t, tenantId, actor, x.hangXoa);
  await xoaNhom(t, tenantId, actor, x.nhom);
  await writeAudit(trx, { tenantId, actor, action: 'catalog.deploy.purge', objectType: 'product', objectId: '*', after: { ...x.tom, viDuGiu: undefined } });
  return x.tom;
}

// ── Đường gọi ──────────────────────────────────────────────────────────────
const password = z.string().max(200).optional();
const actorOf = (ctx: { legacyAuth: { actorName?: string; actor: string } }) => ctx.legacyAuth.actorName || ctx.legacyAuth.actor;
type Ctx = { data: { tx: ActionTx }; tenant: { id: string }; legacyAuth: { actorName?: string; actor: string }; can: (p: never) => boolean };
const coMatKhau = async (ctx: Ctx, pw: string | undefined) => matKhau(ctx.data.tx as unknown as Db, ctx.tenant.id, pw);
interface Buoc { id: string; title: string; input: z.ZodObject; handler: (ctx: Ctx, i: never) => Promise<unknown> }
const moi = ({ id, title, input, handler }: Buoc): AnyActionDef => defineAction({
  id: `core.catalog.deploy.${id}`, title, tags, permission: 'settings:write', effect: 'write', sideEffects: ['masterdata'], idempotency: 'natural',
  input, output: z.any(), expose: { http: { method: 'POST', path: `/api/v1/catalog/deploy/${id}`, bodyLimit: 20 * 1024 * 1024 }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'catalog_deploy', objectId: () => id },
  handler: async (ctx, i) => { await coMatKhau(ctx as unknown as Ctx, (i as { password?: string }).password); return handler(ctx as unknown as Ctx, i as never); },
}) as AnyActionDef;

const actions: AnyActionDef[] = [
  moi({ id: 'unlock', title: 'Mở công cụ triển khai danh mục (kiểm mật khẩu)', input: z.object({ password }), handler: async () => ({ ok: true }) }),
  moi({
    id: 'group-levels', title: 'Đặt số cấp nhóm hàng và ký tự mã hoá từng cấp',
    input: z.object({ password, lens: z.array(z.number().int()).min(1).max(8), names: z.array(z.string().max(60)).min(1).max(8), apply: z.boolean() }),
    handler: (ctx, i: CapNhom & { apply: boolean }) => datCapNhom(ctx.data.tx, { tenantId: ctx.tenant.id, actor: actorOf(ctx), can: (p) => ctx.can(p as never) }, i),
  }),
  moi({
    id: 'tree', title: 'Nạp cây nhóm hàng (mã đầy đủ từng nút)',
    input: z.object({ password, rows: z.array(z.object({ code: z.string().max(40), name: z.string().max(200) })).max(20000), apply: z.boolean() }),
    handler: (ctx, i: { rows: NutCay[]; apply: boolean }) => napCay(ctx.data.tx, ctx.tenant.id, actorOf(ctx), i),
  }),
  moi({
    id: 'items', title: 'Nạp mặt hàng từ tệp phần mềm cũ (mã cũ vào Barcode)',
    input: z.object({ password, rows: z.array(z.object({ row: z.number().int(), oldSku: z.string().max(64), barcode: z.string().max(200), name: z.string().max(300), unit: z.string().max(32), groupCode: z.string().max(40) })).max(20000), apply: z.boolean() }),
    handler: (ctx, i: { rows: HangCu[]; apply: boolean }) => napHang(ctx.data.tx, { tenantId: ctx.tenant.id, actor: actorOf(ctx), by: ctx.legacyAuth.actor }, i),
  }),
  moi({
    id: 'purge', title: 'Làm mới danh mục: xoá vĩnh viễn mặt hàng chưa dùng, nhóm hàng, bảng nhận diện mã NCC',
    input: z.object({ password, items: z.boolean(), groups: z.boolean(), aliases: z.boolean(), apply: z.boolean() }),
    handler: (ctx, i: LuaChonMoi) => lamMoi(ctx.data.tx, ctx.tenant.id, actorOf(ctx), i),
  }),
];

export async function trienKhaiRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  r.get('/api/v1/catalog/group-levels', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags, summary: 'Cấp nhóm hàng của đơn vị: ký tự mã hoá và tên từng cấp' },
    handler: async (req) => ok(await capNhomOf(db, authOf(req).tenantId)),
  });
  mountActions(app, actions);
}
