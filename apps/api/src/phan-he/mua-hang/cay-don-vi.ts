// @bizcity-layer D modules/mua-hang
// [2026-11-30 03:00 AM Nguyễn Văn Thủy] HD — GĐ14 tài liệu 31 §2.3: THỪA HƯỞNG theo cây đơn vị — phạm vi ghi đơn vị cấp trên thì đơn vị con thuộc phạm vi;
// đơn vị con chưa có đăng ký riêng dùng đăng ký đã duyệt của cấp trên gần nhất (hạn mức tính chung cả nhánh) (đóng góp)
/**
 * branchTree(): cây đơn vị (bảng branches, parent_id) — up(code) = [chính nó, cha, ông…], down(code) = chính nó + mọi đơn vị con (đệ quy).
 * inScope(list, code): danh sách phạm vi trống = mọi đơn vị; có thì đơn vị hoặc một cấp trên của nó nằm trong danh sách.
 * ownerOf(apps, code): đăng ký của chính đơn vị, không có thì của cấp trên gần nhất (inherited = true).
 */
import { sql } from 'kysely';
import type { Db } from '../../db/client.js';

export interface BranchTree { up: (code: string) => string[]; down: (code: string) => string[]; name: (code: string) => string }

export async function branchTree(trx: Db, tenantId: string): Promise<BranchTree> {
  // Đúng MỘT cây với giao diện: cơ cấu tổ chức (unit_parent_id, màn DM16). Không lấy parent_id (cửa hàng → kho tổng) — khác cây hiển thị, làm thừa hưởng sai.
  const rows = (await sql<{ id: string; code: string; name: string; parent_id: string | null }>`SELECT id::text, code, name, unit_parent_id::text AS parent_id FROM branches WHERE tenant_id = ${tenantId}`.execute(trx)).rows;
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const parent = new Map<string, string>();
  const kids = new Map<string, string[]>();
  for (const r of rows) {
    const p = r.parent_id ? byId.get(String(r.parent_id)) : undefined;
    if (!p || p.code === r.code) continue;
    parent.set(r.code, p.code);
    (kids.get(p.code) ?? kids.set(p.code, []).get(p.code)!).push(r.code);
  }
  const ten = new Map(rows.map((r) => [r.code, r.name]));
  return {
    up: (code) => { const out = [code]; let c = parent.get(code); while (c && !out.includes(c) && out.length < 30) { out.push(c); c = parent.get(c); } return out; },
    down: (code) => { const out = [code]; for (let i = 0; i < out.length && out.length < 5000; i++) for (const k of kids.get(out[i]!) ?? []) if (!out.includes(k)) out.push(k); return out; },
    name: (code) => ten.get(code) ?? code,
  };
}

/** Đơn vị thuộc phạm vi (danh sách trống = mọi đơn vị): chính nó hoặc một cấp trên có trong danh sách. Trả mã trong danh sách khớp (hoặc '' khi phạm vi trống), null = ngoài phạm vi. */
export function scopeMatch(tree: BranchTree, list: string[] | undefined | null, code: string): string | null {
  if (!list?.length) return '';
  return tree.up(code).find((c) => list.includes(c)) ?? null;
}

/** Đăng ký áp dụng cho đơn vị: của chính nó, không có thì của cấp trên gần nhất. */
export function ownerOf<T extends { branch_code: string }>(tree: BranchTree, apps: T[], code: string): { app: T; owner: string; inherited: boolean } | null {
  for (const c of tree.up(code)) {
    const app = apps.find((a) => a.branch_code === c);
    if (app) return { app, owner: c, inherited: c !== code };
  }
  return null;
}
