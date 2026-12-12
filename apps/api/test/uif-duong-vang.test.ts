// [2026-12-10 04:52 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-KT-2 / U6 (tài liệu 72, docs/uif/10-THIET-KE-KT-2-3-4.md §6.1): đường vàng qua cổng ghi THẬT
// [2026-12-10 05:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-U4: thêm đường vàng raw_material (ketoan.nguyen_lieu, khai ở tầng UIF), bỏ todo
/**
 * Test đường vàng (golden path) của mỗi hồ sơ vàng mà open-ketoan đã khai trong `bizcity.item-lifecycle.json`:
 * đi hết `golden_path` của hồ sơ qua `recordItemSteps` của lõi trên PostgreSQL thật (trong action ghi, có khoá idempotency),
 * mỗi bước nối chứng từ bước trước, trạng thái cuối đúng hồ sơ; cộng ca âm (nhảy cóc, thiếu chứng từ trước, loại chưa nạp).
 *
 * Phạm vi: chứng minh KHAI BÁO của app chạy được qua cổng ghi của lõi (UIF-L1, AC-5). CHƯA chứng minh nghiệp vụ của app
 * đi qua cổng — các chỗ ghi thẳng trạng thái (`bizcity.uif-no.json`) chuyển dần ở U3 (ADR-0017 K2 + K3).
 * `raw_material` (`ketoan.nguyen_lieu`) khai ở tầng UIF từ U4 (chủ dự án 10/12) — đường vàng tới `san_xuat` chạy qua cổng của lõi; module sản xuất nghiệp vụ chưa có.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { newId } from '@bizcity/contracts';
import { db } from '../src/db/client.js';
import { defineAction, runAction } from '../src/core/actions.js';
import type { AuthContext } from '../src/core/auth.js';
import { clearItemTypes, getItemType, listItemProfiles } from '@bizcity/platform/core/item-types';
import { clearItemStepEvents, listItemStepEventTypes } from '@bizcity/platform/core/item-events';
import { recordItemSteps } from '@bizcity/platform/core/item-record';
import { KHAI_BAO_LOAI, napLoaiVatPham, UIF_MODULE } from '../src/ketoan-legacy-nap.js';
import { readFileSync } from 'node:fs';
import { setupTenant, type TestCtx } from './helpers.js';

const ghiBuoc = defineAction({
  id: 'ketoan.item.step.test', title: 'Ghi bước vòng đời vật phẩm (test đường vàng)', permission: 'documents:write', effect: 'write', idempotency: 'required', sideEffects: ['documents'],
  input: z.object({ steps: z.array(z.any()).min(1).max(50) }), output: z.object({ to: z.array(z.string()) }), expose: {},
  async handler(ctx, { steps }) {
    const res = await recordItemSteps(ctx, steps);
    return { to: res.map((r) => r.to) };
  },
});

let ctx: TestCtx;
let tenantId: string;
let k = 0;
const auth = (): AuthContext => ({ tenantId, actor: 'user:test', actorName: 'Test', kind: 'user', role: null, permissions: new Set(['documents:read', 'documents:write']) });
const ghi = (steps: unknown[]) => runAction(ghiBuoc, { steps }, { auth: auth(), requestId: `uif-dv-${++k}`, idempotencyKey: `uif-dv-${tenantId}-${String(k).padStart(5, '0')}` });

/** Loại đầu tiên của app khai cho hồ sơ `profile`. */
const khai = JSON.parse(readFileSync(KHAI_BAO_LOAI, 'utf8')) as { types: { key: string; extends: string; version?: number }[] };
const loaiCua = (profile: string) => khai.types.find((t) => t.extends === profile);

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
});
afterAll(async () => { await ctx.app.close(); });
beforeEach(() => { clearItemTypes(); clearItemStepEvents(); napLoaiVatPham(); });

describe('UIF — khai báo loại vật phẩm của open-ketoan (U5)', () => {
  it('nạp đủ các loại đã khai, mỗi loại trỏ đúng hồ sơ vàng, khai loại sự kiện ketoan.item.stepped', () => {
    for (const t of khai.types) expect(getItemType(t.key)?.profileId, t.key).toBe(t.extends);
    expect(listItemStepEventTypes()).toEqual([`${UIF_MODULE}.item.stepped`]);
  });

  it('thiếu tệp khai báo: không nạp gì, không dừng khởi động (cảnh báo stderr) — ảnh Docker chưa chép tệp', () => {
    clearItemTypes(); clearItemStepEvents();
    expect(napLoaiVatPham('khong-co/bizcity.item-lifecycle.json')).toEqual([]);
    expect(listItemStepEventTypes()).toEqual([]);
  });
});

describe('UIF — đường vàng qua recordItemSteps trên PostgreSQL (U6, golden path)', () => {
  // [2026-12-10 05:44 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-U4: đi đường vàng cho TỪNG loại đã khai (trước chỉ loại đầu của mỗi hồ sơ) — để mỗi loại trỏ được `tests` trung thực (UIF-AT04)
  it('mỗi hồ sơ vàng có ít nhất một loại đã khai', () => {
    for (const p of ['goods', 'service', 'consumable', 'raw_material', 'tool', 'fixed_asset']) expect(loaiCua(p), `chưa khai loại cho hồ sơ ${p}`).toBeTruthy();
  });

  for (const loai of khai.types) {
    const profile = loai.extends;
    it(`đường vàng ${loai.key} (${profile}): đi hết golden_path, mỗi bước nối chứng từ trước, trạng thái đúng hồ sơ`, async () => {
      const p = listItemProfiles().find((x) => x.id === profile)!;
      expect(p.golden_path.length, 'đường vàng không rỗng').toBeGreaterThan(1);
      const item = newId('item');
      const where = p.nature === 'service' ? { acceptance_ref: 'NT-1' } : { location: 'KHO1' };
      let prev: string | undefined;
      for (const [i, id] of p.golden_path.entries()) {
        const t = p.transitions.find((x) => x.id === id)!;
        const doc = `${UIF_MODULE}.dv${i}:${loai.key}-${k}`;
        const step = { typeKey: loai.key, typeVersion: loai.version ?? 1, transition: id, fromState: t.from, doc, ...(t.link && prev ? { prev } : {}), keys: { item_id: item, qty: '1', uom: 'cai', purpose: 'demo', ...where } };
        const res = await ghi([step]);
        expect(res.data.to, `${loai.key} › ${id}`).toEqual([t.to]);
        prev = doc;
      }
    });
  }


  it('ca âm: nhảy cóc trạng thái, thiếu chứng từ bước trước, loại chưa nạp — đều bị chặn', async () => {
    const loai = loaiCua('goods')!;
    const g = listItemProfiles().find((x) => x.id === 'goods')!;
    const keys = { item_id: newId('item'), qty: '1', uom: 'cai', purpose: 'demo', location: 'KHO1' };
    const ban = g.transitions.find((x) => x.id === 'ban')!;
    await expect(ghi([{ typeKey: loai.key, typeVersion: 1, transition: 'ban', fromState: 'new', doc: `${UIF_MODULE}.x:1`, prev: `${UIF_MODULE}.y:0`, keys }]), 'bán khi chưa nhập kho').rejects.toThrow();
    await expect(ghi([{ typeKey: loai.key, typeVersion: 1, transition: 'ban', fromState: ban.from, doc: `${UIF_MODULE}.x:2`, keys }]), 'thiếu chứng từ bước trước').rejects.toThrow(/prev/i);
    clearItemTypes();
    await expect(ghi([{ typeKey: loai.key, typeVersion: 1, transition: 'mua', fromState: 'new', doc: `${UIF_MODULE}.x:3`, keys }]), 'loại chưa nạp').rejects.toThrow();
  });
});
