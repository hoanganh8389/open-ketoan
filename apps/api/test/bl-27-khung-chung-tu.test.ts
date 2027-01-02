// [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — UAT74, UAT75, UAT76 qua API thật: vùng việc (bước tiếp, ai làm được), lưu dở không đổi sổ, trao đổi không đổi trạng thái
/**
 * Khung chứng từ chung (thiết kế: docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bl-27-thiet-ke.md). Người theo vị trí nền như HT12:
 *   An  — Kế toán trưởng toàn đơn vị, lập phiếu chuyển kho nháp CN01 → SD
 *   Mai — Giám đốc chi nhánh gán tại CN01 (duyệt xuất được)
 *   Bình — Thủ kho gán tại CN01 (xem phiếu; từ 02/01/2027 CK-2DAU thủ kho được duyệt xuất ở kho mình; không có documents:read / documents:write)
 *   Lan — Quản lý shop gán tại SD (bên nhận)
 *   Tùng — Thủ kho gán tại CN02 (ngoài cả hai phía)
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, VI_TRI, type NoiGan, type TestCtx } from './helpers.js';

interface VungViec {
  docNo: string; status: string;
  buocTiep: { viec: string; ten: string; nguoiLamDuoc: { userId: string; ten: string }[]; toiLamDuoc: boolean } | null;
  lienQuan: { from: string; to: string; role: string }[];
  traoDoi: { ten: string; noiDung: string }[];
}
type Tra<T = any> = { status: number; body: { data: T; error?: { message: string } } };
let ctx: TestCtx, tenantId: string;
const tok: Record<string, string> = {}, uid: Record<string, string> = {};
const ok = <T>(r: Tra<T>) => { expect(r.status, JSON.stringify(r.body).slice(0, 500)).toBeLessThan(300); return r.body.data; };
const as = <T = any>(u: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown, h: Record<string, string> = {}) =>
  call(ctx, method as never, url, payload, { authorization: `Bearer ${tok[u]}`, ...h }) as Promise<Tra<T>>;
const vung = (u: string, ref: string) => as<VungViec>(u, 'GET', `/api/v1/chung-tu/vung-viec?docRef=${encodeURIComponent(ref)}`);
const traoDoi = (u: string, ref: string, body: string, branchCode?: string) => as(u, 'POST', '/api/v1/chung-tu/trao-doi', { docRef: ref, body, ...(branchCode ? { branchCode } : {}) });
const lap = async (u: string, qty: number, mode?: 'draft') => ok(await as<{ id: string }>(u, 'POST', '/api/v1/kho/transfers', {
  docDate: '2026-12-05', fromBranchCode: 'CN01', toBranchCode: 'SD', ...(mode ? { mode } : {}), lines: [{ lineKey: 'a', sku: 'SUA27', name: 'Sữa thử', unit: 'Hộp', qty }] }));
const conCho = async (id: string) => ok(await call<{ data: { ma: string; conCho?: number }[] }>(ctx, 'GET', `/api/v1/kho/transfers/${id}/viec`) as Tra<{ ma: string; conCho?: number }[]>).find((x) => x.ma === 'nhan')?.conCho;

/** Ảnh chụp những gì một lời trao đổi / lưu dở KHÔNG được đổi: phiếu, sổ chứng từ chung, sổ kế toán, thẻ kho. */
async function anh(id: string) {
  const one = async (q: ReturnType<typeof sql<{ v: string }>>) => (await q.execute(db)).rows[0]?.v ?? null;
  return {
    phieu: await one(sql<{ v: string }>`SELECT status || '|' || COALESCE(edited_actor, '') AS v FROM stock_transfer_docs WHERE tenant_id = ${tenantId} AND id = ${id}::bigint`),
    so: await one(sql<{ v: string }>`SELECT status || '|' || version::text AS v FROM business_documents WHERE tenant_id = ${tenantId} AND doc_ref = ${`kho.transfer:${id}`}`),
    keToan: await one(sql<{ v: string }>`SELECT count(*)::text AS v FROM accounting_events WHERE tenant_id = ${tenantId}`),
    butToan: await one(sql<{ v: string }>`SELECT count(*)::text || '|' || COALESCE(sum(debit), 0)::text AS v FROM ledger_lines WHERE tenant_id = ${tenantId}`),
    theKho: await one(sql<{ v: string }>`SELECT count(*)::text || '|' || COALESCE(sum(qty), 0)::text AS v FROM inventory_movements WHERE tenant_id = ${tenantId}`),
  };
}

async function nguoi(key: string, ten: string, viTri: string, scope: NoiGan) {
  const email = `${key}.bl27@example.test`;
  const u = (await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/users', { email, fullName: ten, role: 'staff', password: 'KhungChungTu@123' })).body.data;
  uid[key] = String(u.id);
  const g = await ganViTri(ctx, uid[key]!, viTri, scope);
  expect(g.status, JSON.stringify(g.body).slice(0, 400)).toBeLessThan(300);
  tok[key] = (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'KhungChungTu@123' } })).json().data.token;
}
const chiNhanh = async (code: string) => String((await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(db)).rows[0]!.id);

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const code of ['SD', 'CN02']) ok(await call(ctx, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` }) as Tra);
  for (const w of [{ code: 'CN01-K', branchCode: 'CN01', name: 'Kho CN01', isDefault: true }, { code: 'SD-1', branchCode: 'SD', name: 'Kho cửa hàng', isDefault: true }, { code: 'CN02-K', branchCode: 'CN02', name: 'Kho CN02', isDefault: true }]) {
    ok(await call(ctx, 'POST', '/api/v1/warehouses', w) as Tra);
  }
  ok(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NK-BL27', branchCode: 'CN01', docNo: 'NK-BL27', docDate: '2026-12-01', partner: { code: 'NCC-BL27', name: 'NCC BL-27' },
    lines: [{ lineKey: 'l1', sku: 'SUA27', name: 'Sữa thử', unit: 'Hộp', qty: 100, amountBeforeTax: 10_000_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 10_000_000, tax: 0, total: 10_000_000 },
  }) as Tra);
  const [cn01, sd, cn02] = [await chiNhanh('CN01'), await chiNhanh('SD'), await chiNhanh('CN02')];
  await nguoi('an', 'An Kế Toán Trưởng', VI_TRI.keToanTruong, { type: 'tenant' });
  await nguoi('mai', 'Mai Giám Đốc', VI_TRI.gdcn, { type: 'branch', id: cn01 });
  await nguoi('binh', 'Bình Thủ Kho', VI_TRI.thuKho, { type: 'branch', id: cn01 });
  await nguoi('lan', 'Lan Cửa Hàng', VI_TRI.quanLyShop, { type: 'branch', id: sd });
  await nguoi('tung', 'Tùng Kho CN02', VI_TRI.thuKho, { type: 'branch', id: cn02 });
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-27 — khung chứng từ chung', () => {
  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — thủ kho (Bình) nay có quyền duyệt xuất ở kho mình: có trong danh sách, làm được (đóng góp)
  it('UAT74 phiếu chờ duyệt xuất: Bình (thủ kho) và Mai thấy đang chờ duyệt, làm được; người lập không có trong danh sách', async () => {
    const p = await lap('an', 2, 'draft');
    const ref = `kho.transfer:${p.id}`;
    const b = ok(await vung('binh', ref));
    expect(b.buocTiep?.viec).toBe('kho.transfer-pending');
    expect(b.buocTiep?.ten).toMatch(/chờ duyệt/i);
    const ten = b.buocTiep!.nguoiLamDuoc.map((x) => x.ten);
    expect(ten).toContain('Mai Giám Đốc');
    expect(ten).not.toContain('An Kế Toán Trưởng'); // người lập không tự duyệt (BL-04)
    expect(ten).toContain('Bình Thủ Kho');
    expect(b.buocTiep!.toiLamDuoc).toBe(true);
    const m = ok(await vung('mai', ref));
    expect(m.buocTiep!.toiLamDuoc).toBe(true);
    // Mai duyệt xuất (Bình cũng được — thẩm quyền theo giá trị vẫn gác ở máy chủ)
    ok(await as('mai', 'POST', `/api/v1/kho/transfers/${p.id}/ship`, {}));
    const sau = ok(await vung('binh', ref));
    expect(sau.buocTiep?.viec).toBe('kho.transfer-in-transit');
  });

  it('UAT74 người ngoài cả hai phía (Tùng, CN02) không đọc được vùng việc; phiếu lạ 404', async () => {
    const p = await lap('an', 1, 'draft');
    expect((await vung('tung', `kho.transfer:${p.id}`)).status).toBe(403);
    expect((await vung('binh', 'kho.transfer:999999999')).status).toBe(404);
  });

  it('UAT76 Bình gửi trao đổi (@nhắc): trạng thái phiếu, sổ chứng từ, sổ kế toán, thẻ kho không đổi; lời nhắn hiện cho người xem phiếu', async () => {
    const p = await lap('an', 2, 'draft');
    const ref = `kho.transfer:${p.id}`;
    const truoc = await anh(p.id);
    const r = ok(await traoDoi('binh', ref, 'Nhờ @Mai duyệt giúp, cửa hàng đang hết sữa', 'CN01'));
    expect(r.ok).toBe(true);
    expect(await anh(p.id)).toEqual(truoc);
    for (const u of ['mai', 'lan']) {
      const v = ok(await vung(u, ref));
      expect(v.traoDoi).toEqual([expect.objectContaining({ ten: 'Bình Thủ Kho', noiDung: 'Nhờ @Mai duyệt giúp, cửa hàng đang hết sữa' })]);
      expect(v.status).toBe(truoc.so!.split('|')[0]);
    }
    // Lan (bên nhận, SD) cũng gửi được từ phía của mình
    ok(await traoDoi('lan', ref, 'Cửa hàng chờ hàng', 'SD'));
    expect(ok(await vung('binh', ref)).traoDoi.map((x) => x.ten)).toEqual(['Bình Thủ Kho', 'Lan Cửa Hàng']);
    expect(await anh(p.id)).toEqual(truoc);
  });

  it('UAT76 trao đổi bị chặn ở máy chủ: rỗng 400, người ngoài phạm vi 403, nêu chi nhánh không phải phía của phiếu 403', async () => {
    const p = await lap('an', 1, 'draft');
    const ref = `kho.transfer:${p.id}`;
    expect((await traoDoi('binh', ref, '   ')).status).toBe(400);
    expect((await traoDoi('tung', ref, 'Xin xem phiếu', 'CN02')).status).toBe(403);
    expect((await traoDoi('tung', ref, 'Xin xem phiếu')).status).toBe(403);
    expect(ok(await vung('an', ref)).traoDoi).toEqual([]);
  });

  // [2027-01-02 04:20 PM Nguyễn Văn Thủy] CK-2DAU — bỏ: duyệt nhận nay cộng đủ số trên phiếu (không nhận từng phần, không biên bản chênh lệch); thực nhận chỉ ghi chú, lệch thì phiếu chuyển bù (đóng góp)
  it.skip('UAT75 Lan lưu dở 2 hộp: số chờ nhận, M01 hàng đi đường, M09 tồn kho nhận, sổ không đổi; nhận chính thức 2 thì chờ giảm đúng 2', async () => {
    const p = await lap('an', 5);
    const ref = `kho.transfer:${p.id}`;
    const m01 = async () => ok(await call(ctx, 'GET', '/api/v1/reports/stock-transfers?from=2026-12-01&to=2026-12-31&status=pending') as Tra<{ totals: unknown }>).totals;
    const m09 = async () => ok(await call(ctx, 'GET', '/api/v1/kho/transfers/stock?branchCode=SD&skus=SUA27&date=2026-12-31') as Tra);
    const [cho0, m010, m090, anh0] = [await conCho(p.id), await m01(), await m09(), await anh(p.id)];
    expect(cho0).toBe(5);
    const nhap = ok(await as<{ id: string; version: number }>('lan', 'PUT', '/api/v1/me/drafts', {
      docType: 'kho.transfer', docRef: ref, title: `Nhận dở ${p.id}`, payload: { receivedDate: '2026-12-06', lines: [{ lineKey: 'a', receivedQty: 2 }] },
    }));
    expect(nhap.id).toBeTruthy();
    expect(await conCho(p.id)).toBe(cho0);
    expect(await m01()).toEqual(m010);
    expect(await m09()).toEqual(m090);
    expect(await anh(p.id)).toEqual(anh0);
    ok(await as('lan', 'POST', `/api/v1/kho/transfers/${p.id}/receive`, { receivedDate: '2026-12-06', lines: [{ lineKey: 'a', receivedQty: 2 }], note: 'Nhận 2 hộp' }));
    expect(await conCho(p.id)).toBe(cho0! - 2);
  });

  // [2026-12-27 11:23 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3: UAT73 phần máy chủ — một API khung cho ba loại chứng từ (màn: bl-27-khung-ba-phieu.test.tsx)
  it('UAT73 ba loại chứng từ (chuyển kho, phiếu nhập mua MH11, phiếu thu) đi qua cùng một khung: cùng API vùng việc, cùng bộ trường, trao đổi được trên cả ba', async () => {
    const ck = await lap('an', 1, 'draft');
    ok(await call(ctx, 'PUT', '/api/v1/partners/NCC-BL27-MH', { name: 'NCC MH11 BL-27', kind: 'supplier' }) as Tra);
    const pm = await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', outsideOrder: { reason: 'Phép thử BL-27' }, docDate: '2026-12-05', branchCode: 'CN01', partnerCode: 'NCC-BL27-MH', priceIncludesVat: false,
      lines: [{ lineKey: 'm1', sku: 'SUA27', name: 'Sữa thử', unit: 'Hộp', qty: 3, price: 100000, taxCode: 'V08', lineType: 'buy', lotNo: 'L27', expDate: '2028-01-01' }] });
    expect(pm.status, JSON.stringify(pm.body).slice(0, 400)).toBe(201);
    const pt = await call<{ data: { id: string } }>(ctx, 'POST', '/api/v1/vouchers', { docType: 'receipt', branchCode: 'CN01', docDate: '2026-12-05', description: 'Thu tiền thử BL-27', lines: [{ debitAccount: '1111', creditAccount: '5158', amount: 1000 }] });
    expect(pt.status, JSON.stringify(pt.body).slice(0, 400)).toBeLessThan(300);
    const refs = { chuyenKho: `kho.transfer:${ck.id}`, mua: `mua-hang.document:${pm.body.data.id}`, thu: `quy.receipt:${pt.body.data.id}` };
    const loai: Record<string, RegExp> = { chuyenKho: /^inventory\.transfer$/, mua: /^(inventory|purchase)\./, thu: /^finance\.receipt$/ };
    for (const [k, ref] of Object.entries(refs)) {
      const v = ok(await vung('an', ref)) as VungViec & { docRef: string; docType: string; branchCode: string | null };
      expect(Object.keys(v).sort(), k).toEqual(['branchCode', 'buocTiep', 'docNo', 'docRef', 'docType', 'lienQuan', 'status', 'traoDoi']);
      expect(v.docRef).toBe(ref);
      expect(v.docType, k).toMatch(loai[k]!);
      expect(v.status, k).toMatch(/\S/);
      ok(await traoDoi('an', ref, `Kiểm khung chung — ${k}`));
      expect(ok(await vung('an', ref)).traoDoi.map((x) => x.noiDung), k).toContain(`Kiểm khung chung — ${k}`);
    }
    // Phiếu nhập mua (loại inventory.receipt theo 0166) gác bằng quyền xem phiếu mua, không bằng documents:read của lõi
    // (thủ kho Bình không có documents:read — trước lát 3 bị 403 ở đây)
    expect(ok(await vung('binh', refs.mua)).docType).toBe('inventory.receipt');
  });
});
