// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-13 12:48 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 G4 phần runtime: webhook ra ngoài do chính vòng sự kiện của UAR giao, ký HMAC (P09 job, P11).
/** apps.test gọi bộ giao bằng tay; ở đây không gọi gì: tiến trình UAR đã start phải tự giao. */
import { createHmac } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ServerHandle } from '@bizcity/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerAppManifests, type AppManifest } from '@bizcity/platform/core/apps';
import { createKetoanServer } from '../src/main-uar.js';
import { saleDoc, setupTenant, type TestCtx } from './helpers.js';

type Hit = { headers: IncomingHttpHeaders; body: string };
const hits: Hit[] = [];
let server: Server;
let ctx: TestCtx;
let on: ServerHandle | undefined;

const manifest = (url: string): AppManifest => ({
  contract: 'bizcity_module@1', id: 'acme.g4-webhook', key: 'g4-webhook', kind: 'app', version: '0.1.0', label: 'App thử G4', description: 'App nhận webhook (thử)',
  app: { scopes: ['documents:write', 'documents:read', 'catalog:read'], webhook: { url } },
  events: { subscribes: [{ type: 'bizcity.ledger.entry.posted', version: 1 }] },
  ui: { origin: 'https://g4.example.test', entry: '/nhung' },
});

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { hits.push({ headers: req.headers, body }); res.writeHead(200).end(); });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  registerAppManifests([manifest(`http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`)]);
  ctx = await setupTenant();
}, 120_000);
afterAll(async () => {
  await on?.close();
  await new Promise((r) => server.close(r));
});

describe('G4 · webhook trên tiến trình UAR', () => {
  it('start() ⇒ tự giao bizcity.ledger.entry.posted tới app đã kết nối, chữ ký HMAC đúng, Idempotency-Key = id sự kiện', async () => {
    const inst = await ctx.app.inject({ method: 'POST', url: '/api/v1/apps/g4-webhook/install', headers: { authorization: `Bearer ${ctx.token}` } });
    expect(inst.statusCode, inst.body).toBe(201);
    const { apiKey, webhookSecret } = inst.json().data as { apiKey: string; webhookSecret: string };
    on = await createKetoanServer({ logger: false, profile: 'dev' });
    await on.start({ port: 0, host: '127.0.0.1' });
    const no = `W${Date.now()}`; // mã riêng mỗi lượt: CSDL dùng lại có thể còn việc giao cũ ký bằng bí mật cũ
    const sent = await ctx.app.inject({ method: 'POST', url: '/api/v1/documents/submit', payload: { document: saleDoc({ docKey: `g4-webhook:CN01:${no}`, docNo: no }) } as never, headers: { 'x-api-key': apiKey } });
    expect(sent.statusCode, sent.body).toBeLessThan(300);
    const find = () => hits.find((h) => JSON.parse(h.body).subject === `g4-webhook:CN01:${no}`);
    for (const end = Date.now() + 60_000; !find() && Date.now() < end;) await new Promise((r) => setTimeout(r, 200));
    const hit = find();
    expect(hit, `không nhận được webhook; nhận ${hits.length} lượt`).toBeTruthy();
    expect(hit!.headers['idempotency-key']).toBe(JSON.parse(hit!.body).id);
    const [t, v1] = String(hit!.headers['bizcity-signature']).split(',').map((p) => p.split('=')[1]);
    expect(v1).toBe(createHmac('sha256', webhookSecret).update(`${t}.${hit!.body}`).digest('hex'));
  }, 120_000);
});
