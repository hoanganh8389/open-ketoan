/**
 * PHASE-044 — kiểu giá trị của cài đặt. Khoá khai kiểu lõi không nhận ("number>=0") vẫn đọc được mặc định nhưng bấm lưu ở NSU09 thì 400,
 * nên kiểm ở đây: mọi khoá dùng kiểu lõi hiểu, và giá trị mặc định hợp lệ theo chính kiểu đó.
 */
// [2026-12-21 08:29 PM khanhtd] PHASE-044 — NSU09: chặn khai kiểu cài đặt lõi không nhận (đóng góp)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkSettingValue } from '@bizcity/platform/core/settings';
import { expect, it } from 'vitest';

type Item = { key: string; valueType: string; default: string | null };
const reg = JSON.parse(readFileSync(fileURLToPath(new URL('../settings.registry.json', import.meta.url)), 'utf8')) as { settings: Item[] };

it('mọi khoá có kiểu giá trị lõi nhận; mặc định của khoá số nguyên nằm trong khoảng', () => {
  const bad = reg.settings.filter((s) => (checkSettingValue(s.valueType, '') ?? '').includes('không nhận ra')).map((s) => `${s.key}: ${s.valueType}`);
  expect(bad).toEqual([]);
  const ints = reg.settings.filter((s) => s.valueType.startsWith('integer') && /^\d+$/.test(String(s.default ?? '')));
  expect(ints.length).toBeGreaterThan(2);
  expect(ints.filter((s) => checkSettingValue(s.valueType, Number(s.default)) !== null).map((s) => s.key)).toEqual([]);
});
