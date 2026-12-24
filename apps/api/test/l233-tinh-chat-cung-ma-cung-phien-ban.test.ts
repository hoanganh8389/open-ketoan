// [2026-12-24 02:21 PM Johnny Chu - Chu Hoàng Anh] L-233 — test tính chất: cùng docKey + cùng version thì cửa nạp chỉ nhận đúng bản đã có (BIZCITY-DOCUMENT-v1 §7.3)
/**
 * Tính chất P-L233 (Trust Silk `trust.idempotency`, Failure Ledger `open-silk:L-233`, UAT49):
 *   với MỌI chứng từ d đã nhận ở phiên bản v và MỌI bản m gửi lại cùng docKey + cùng v:
 *     - nội dung m trùng d (kể cả khác thứ tự khoá)  ⇒ 2xx `unchanged`;
 *     - nội dung m khác d                             ⇒ 409, details.reason = VERSION_CONTENT_MISMATCH, hai băm khác nhau;
 *     - trong cả hai trường hợp, sổ không đổi: báo cáo chuyển kho của tháng giống hệt trước lần gửi lại.
 * Ca sinh bằng PRNG có hạt giống (không thêm gói): L233_SEED (mặc định 20261224), L233_CASES (mặc định 24).
 * Đỏ thì thông điệp in hạt giống + số ca + phép biến đổi để chạy lại đúng ca đó. Oracle là báo cáo sổ, không dùng hàm so của cửa nạp.
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

const SEED = Number(process.env.L233_SEED ?? 20261224);
const CASES = Number(process.env.L233_CASES ?? 24);

/** mulberry32 — PRNG nhỏ, tất định theo hạt giống. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SKUS = ['SUA', 'KEO', 'BANH', 'NUOC'];
type Doc = Record<string, unknown> & { lines: Array<Record<string, unknown>> };

function makeDoc(r: () => number, key: string): Doc {
  const n = 1 + Math.floor(r() * 3);
  const skus = [...SKUS].sort(() => r() - 0.5).slice(0, n);
  return {
    docType: 'transfer', leg: 'out', docKey: key, docNo: key, docDate: `2026-10-${String(10 + Math.floor(r() * 9)).padStart(2, '0')}`,
    branchCode: 'K1', toBranchCode: 'S1', status: 'received', description: `Điều chuyển ${key}`,
    lines: skus.map((sku, i) => ({ lineKey: `l${i + 1}`, sku, qty: 1 + Math.floor(r() * 20), amount: 0 })), totals: { total: 0 },
  };
}

/** Đảo thứ tự khoá ở mọi tầng: cùng nội dung, khác chuỗi JSON. */
function reorder(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(reorder);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).reverse().map(([k, x]) => [k, reorder(x)]));
  return v;
}

type Mutation = { name: string; same: boolean; apply: (d: Doc, r: () => number) => Doc };
const MUTATIONS: Mutation[] = [
  { name: 'gửi lại y hệt', same: true, apply: (d) => structuredClone(d) },
  { name: 'đảo thứ tự khoá', same: true, apply: (d) => reorder(structuredClone(d)) as Doc },
  { name: 'đổi số lượng một dòng', same: false, apply: (d, r) => { const x = structuredClone(d); const l = x.lines[Math.floor(r() * x.lines.length)]!; l.qty = Number(l.qty) + 1 + Math.floor(r() * 5); return x; } },
  { name: 'thêm một dòng', same: false, apply: (d) => { const x = structuredClone(d); const used = new Set(x.lines.map((l) => l.sku)); const sku = SKUS.find((s) => !used.has(s)); x.lines.push({ lineKey: `l${x.lines.length + 1}`, sku: sku ?? 'SUA', qty: 3, amount: 0 }); return x; } },
  { name: 'bỏ một dòng', same: false, apply: (d) => { const x = structuredClone(d); if (x.lines.length > 1) x.lines.pop(); else x.lines[0]!.qty = Number(x.lines[0]!.qty) + 7; return x; } },
  { name: 'đổi ngày chứng từ', same: false, apply: (d) => { const x = structuredClone(d); x.docDate = x.docDate === '2026-10-20' ? '2026-10-21' : '2026-10-20'; return x; } },
  { name: 'đổi diễn giải', same: false, apply: (d) => { const x = structuredClone(d); x.description = `${String(x.description)} (sửa)`; return x; } },
];

let a: TestCtx;
const ok = (r: { status: number; body: any }) => { expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBeLessThan(300); return r.body.data; };
const report = async () => JSON.stringify(ok(await call(a, 'GET', '/api/v1/reports/stock-transfers?from=2026-10-01&to=2026-10-31')).rows);

beforeAll(async () => {
  a = await setupTenant();
  for (const code of ['K1', 'S1']) ok(await call(a, 'POST', '/api/v1/branches', { code, name: `Nơi ${code}` }));
  for (const [w, br] of [['K1-1', 'K1'], ['S1-1', 'S1']]) ok(await call(a, 'POST', '/api/v1/warehouses', { code: w, branchCode: br, name: w, isDefault: true }));
}, 300_000);
afterAll(async () => { await a?.app.close(); });

describe(`P-L233 — cùng mã + cùng phiên bản: chỉ nhận đúng bản đã có (hạt giống ${SEED}, ${CASES} ca)`, () => {
  it('mọi ca sinh ra giữ tính chất; sổ không đổi sau lần gửi lại', async () => {
    const r = prng(SEED);
    const seen = new Set<string>();
    for (let i = 0; i < CASES; i++) {
      const m = MUTATIONS[i % MUTATIONS.length]!;
      const where = `hạt giống ${SEED}, ca ${i}, phép "${m.name}" — chạy lại: L233_SEED=${SEED} L233_CASES=${i + 1}`;
      const d = makeDoc(r, `P233-${SEED}-${i}`);
      ok(await call(a, 'POST', '/api/v1/documents', d));
      const before = await report();
      const res = await call(a, 'POST', '/api/v1/documents', m.apply(d, r));
      if (m.same) {
        expect(res.status, where).toBeLessThan(300);
        expect(res.body.data.status, where).toBe('unchanged');
      } else {
        expect(res.status, where).toBe(409);
        const det = res.body.error?.details ?? {};
        expect(det.reason, where).toBe('VERSION_CONTENT_MISMATCH');
        expect(det.existingHash, where).not.toBe(det.incomingHash);
      }
      expect(await report(), `${where}: sổ phải không đổi`).toBe(before);
      seen.add(m.name);
    }
    expect(seen.size, 'mỗi phép biến đổi phải được chạy ít nhất một lần').toBe(Math.min(CASES, MUTATIONS.length));
  }, 600_000);
});

// [2026-12-24 05:15 PM Johnny Chu - Chu Hoàng Anh] L-233 Wave A — tính chất ở cửa nội bộ (postDocumentIn): `post` một mình không còn ghi đè; `force` ghi đè thì để lại dấu vết
/**
 * Tính chất P-L233A (BIZCITY-DOCUMENT-v1 §7.3), gọi thẳng postDocumentIn như các phân hệ nội bộ (HTTP không gửi được post / force):
 *   - `{ post }` + nội dung khác  ⇒ ném CONFLICT, details.reason = VERSION_CONTENT_MISMATCH, sổ không đổi;
 *   - `{ post }` + nội dung trùng ⇒ không lỗi;
 *   - `{ post, force }` + nội dung khác ⇒ nhận, đúng MỘT dòng posting_log mang `core.documents.overwrite-same-version` với hai băm khác nhau;
 *   - `{ post, force }` + nội dung trùng ⇒ nhận, không dòng dấu vết nào.
 * Oracle: báo cáo sổ + đếm dòng posting_log, không dùng hàm so của cửa nạp. Dữ liệu giả lập.
 */
const NOTE = 'core.documents.overwrite-same-version';
describe(`P-L233A — cửa nội bộ: post không ghi đè, force để dấu vết (hạt giống ${SEED}, ${CASES} ca)`, () => {
  it('mọi ca sinh ra giữ tính chất', async () => {
    const { db } = await import('../src/db/client.js');
    const { postDocumentIn } = await import('../src/kernel/public.js');
    const { withRequestContext } = await import('@bizcity/platform/core/request-context');
    const { ingestDocumentSchema } = await import('@ketoan/contracts');
    const tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', a.tenantCode).executeTakeFirstOrThrow()).id);
    const auth = { tenantId, actor: 'system:l233a', actorName: 'Thử L-233A', kind: 'user', role: 'owner', permissions: new Set(['documents:write', 'documents:read']) } as never;
    const inner = (doc: unknown, opts: Record<string, boolean>) => withRequestContext({ requestId: `l233a-${Math.random().toString(36).slice(2, 9)}`, correlationId: 'l233a', tenantId },
      () => db.transaction().execute((trx) => postDocumentIn(trx, auth, ingestDocumentSchema.parse(doc), opts)));
    const notes = async (key: string) => (await db.selectFrom('posting_log as p').innerJoin('accounting_events as e', 'e.id', 'p.event_id')
      .select('p.message').where('e.tenant_id', '=', tenantId).where('e.doc_key', '=', key).execute())
      .map((x) => String(x.message ?? '')).filter((m) => m.startsWith(NOTE));
    const r = prng(SEED + 1);
    const seen = new Set<string>();
    for (let i = 0; i < CASES; i++) {
      const m = MUTATIONS[i % MUTATIONS.length]!;
      for (const force of [false, true]) {
        const key = `P233A-${SEED}-${i}-${force ? 'f' : 'p'}`;
        const where = `hạt giống ${SEED}, ca ${i}, phép "${m.name}", ${force ? 'post+force' : 'post'} — chạy lại: L233_SEED=${SEED} L233_CASES=${i + 1}`;
        const d = makeDoc(r, key);
        ok(await call(a, 'POST', '/api/v1/documents', d));
        const before = await report();
        let err: any = null;
        try { await inner(m.apply(d, r), force ? { post: true, force: true } : { post: true }); } catch (e) { err = e; }
        const got = await notes(key);
        if (!force && !m.same) {
          expect(err?.code, where).toBe('CONFLICT');
          expect(err?.details?.reason, where).toBe('VERSION_CONTENT_MISMATCH');
          expect(await report(), `${where}: sổ phải không đổi`).toBe(before);
          expect(got, where).toEqual([]);
        } else {
          expect(err, `${where}: ${err?.message ?? ''}`).toBeNull();
          if (force && !m.same) {
            expect(got.length, `${where}: đúng một dòng dấu vết`).toBe(1);
            const [, h1, , h2] = got[0]!.split(' ');
            expect(h1 && h2 && h1 !== h2, `${where}: hai băm khác nhau — ${got[0]!}`).toBe(true);
          } else expect(got, `${where}: không có dấu vết khi nội dung trùng`).toEqual([]);
        }
        seen.add(`${m.same ? 'same' : 'diff'}-${force}`);
      }
    }
    expect(seen.size, 'đủ bốn ô: trùng / khác × post / force').toBe(4);
  }, 900_000);
});
