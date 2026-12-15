// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-13 12:48 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 G4 phần runtime: thiếu module đã khoá và migration chưa áp chặn khởi động (P12 mục 5–6).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { computeLock } from '@bizcity/server';
import { afterAll, describe, expect, it } from 'vitest';
import { createKetoanServer, ketoanUarInputs, KetoanLockError, prepareKetoanSchema } from '../src/main-uar.js';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'g4-khoi-dong-'));
afterAll(() => { rmSync(TMP, { recursive: true, force: true }); });

describe('G4 · P12 khởi động trên UAR', () => {
  it('mục 6: lock có module mà bản đang chạy không còn ⇒ production dừng UAR_LOCK_DRIFT nêu tên module', async () => {
    const inputs = await ketoanUarInputs();
    const thua = { manifest: { key: 'khong-con', version: '1.0.0' }, requires: { modules: {} }, dir: inputs.modules[0]!.dir };
    const lockFile = path.join(TMP, 'bizcity.lock.json');
    writeFileSync(lockFile, JSON.stringify(await computeLock({ ...inputs, modules: [...inputs.modules, thua] })));
    const err = await createKetoanServer({ profile: 'production', logger: false, events: false, lockFile }).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(KetoanLockError);
    expect((err as KetoanLockError).code).toBe('UAR_LOCK_DRIFT');
    expect((err as KetoanLockError).details.join(' ')).toContain('khong-con');
  }, 60_000);

  it('mục 5: còn migration chưa áp, không AUTO_MIGRATE ⇒ từ chối khởi động, nêu số tệp và tệp mới nhất', async () => {
    await expect(prepareKetoanSchema({ autoMigrate: false, pending: async () => ['9998_thu.sql', '9999_thu.sql'] }))
      .rejects.toThrow(/2 migration chưa áp.*9999_thu\.sql/);
  });
});
