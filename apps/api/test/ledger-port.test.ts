/**
 * [2026-12-05 12:10 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 đợt B bước 1 — cổng LEDGER của kế toán (@ketoan/ledger-port).
 *   Luật như ctx.ledger cũ của lõi: chỉ action ghi nộp / huỷ / đối trừ; docKey mang tiền tố module; app cấp cổng tên "ledger".
 */
import { describe, expect, it } from 'vitest';
import { hasPort } from '@bizcity/platform/core/ports';
import { LEDGER, ledgerPortFor, type LedgerBackend } from '@ketoan/ledger-port';
import { buildApp } from '../src/app.js';

const calls: string[] = [];
const fake: LedgerBackend = {
  read: async () => { calls.push('read'); return []; },
  submit: async (_tx, _a, doc) => { calls.push(`submit:${String(doc.docKey)}:${String(doc.sourceSystem)}`); return { docKey: String(doc.docKey), version: 1, status: 'posted' }; },
  cancel: async (_tx, _a, docKey) => { calls.push(`cancel:${docKey}`); return { requested: true, reversed: 0 }; },
  get: async () => null,
  allocate: async () => ({ allocated: 0 }),
};
const auth = { actor: 'u1', tenantId: '1' } as never;
const call = (effect: 'read' | 'write', actionId = 'pos.order.create') => ({ tx: {} as never, auth, tenantId: '1', actionId, effect, dryRun: false });

describe('cổng LEDGER (@ketoan/ledger-port)', () => {
  it('tên cổng "ledger" — cầu nối ctx.ledger của lõi tìm đúng tên này', () => { expect(LEDGER.name).toBe('ledger'); });

  it('nộp: gắn sourceSystem = module; docKey của module khác ⇒ chặn; action đọc ⇒ chặn', async () => {
    const p = ledgerPortFor(fake, call('write'));
    await p.submit({ docKey: 'pos:dh:1', docType: 'sale' });
    expect(calls).toContain('submit:pos:dh:1:pos');
    await expect(p.submit({ docKey: 'loyalty:x:1', docType: 'sale' })).rejects.toThrow();
    await expect(ledgerPortFor(fake, call('read')).submit({ docKey: 'pos:dh:2', docType: 'sale' })).rejects.toThrow(/Action đọc/);
  });

  it('huỷ / đối trừ chỉ trong action ghi; đọc sổ được ở action đọc', async () => {
    await expect(ledgerPortFor(fake, call('read')).cancel('pos:dh:1', 'x')).rejects.toThrow(/Action đọc/);
    await expect(ledgerPortFor(fake, call('read')).allocateDebt({ partnerCode: 'K', from: 'pos:a', to: 'pos:b', amount: 1 })).rejects.toThrow(/Action đọc/);
    expect(await ledgerPortFor(fake, call('read')).query({ to: '2026-12-31' })).toEqual([]);
  });

  it('app khởi động cấp cổng "ledger"', async () => {
    const app = await buildApp();
    expect(hasPort('ledger')).toBe(true);
    await app.close();
  });
});
