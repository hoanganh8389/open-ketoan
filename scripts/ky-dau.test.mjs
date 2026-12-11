// [2026-12-10 05:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-2: vỏ gọi ky-dau ↔ bản chung bizcity-platform ra cùng dòng dấu (không cần CSDL, không cần npm install)
//   node --test scripts/ky-dau.test.mjs     (đặt BIZCITY_PLATFORM_DIR nếu bizcity-platform không ở ../bizcity-platform)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { OWNER, platformTool, stampLocal } from './ky-dau.mjs';

const now = new Date('2026-12-10T10:44:00Z'); // 05:44 PM giờ Việt Nam
const FILES = ['', 'apps/api/src/a.ts', 'db/migrations/0001_a.sql', 'docs/a.md', '.github/workflows/ci.yml', 'scripts/a.sh', 'docker/api.Dockerfile'];

test('đường dự phòng giữ đúng khuôn cũ', () => {
  assert.equal(stampLocal({ code: 'P-1', desc: 'x', now }), `// [2026-12-10 05:44 PM ${OWNER}] P-1 — x`);
  assert.equal(stampLocal({ code: 'P-1', desc: 'x', file: 'a.sql', now }), `-- [2026-12-10 05:44 PM ${OWNER}] P-1 — x`);
  assert.throws(() => stampLocal({ code: 'P-1', desc: 'x', author: 'Claude', now }));
  assert.throws(() => stampLocal({ code: 'P-1', desc: '', now }));
});

const tool = platformTool();
test('bản chung và đường dự phòng ra cùng dòng cho mọi loại tệp app đang ký', { skip: fs.existsSync(tool) ? false : `chưa có bizcity-platform tools/ky-dau.mjs ở ${tool}` }, async () => {
  const { stamp } = await import(pathToFileURL(tool));
  for (const file of FILES) {
    for (const author of [OWNER, 'Nguyễn Văn A']) {
      assert.equal(stamp({ code: 'PHASE-046', desc: 'đổi gì đó', file, author, now }), stampLocal({ code: 'PHASE-046', desc: 'đổi gì đó', file, author, now }), `${file} · ${author}`);
    }
  }
  assert.throws(() => stamp({ code: 'P-1', desc: 'x', author: 'Claude', now }));
});
