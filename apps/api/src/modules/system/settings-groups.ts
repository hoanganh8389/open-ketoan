// @bizcity-layer P module-sdk
// [2026-12-12 01:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5c: cài đặt theo lõi beta.21 (DOT-2 §5c) — nhóm của màn HT13 khai cho lõi, bộ action đọc / ghi lấy từ lõi
/**
 * Cài đặt đi action của lõi (`SETTINGS_ACTIONS`). App chỉ khai phần riêng:
 *   - nhóm của màn HT13 (`registerSettingsGroups`),
 *   - bốn action đọc gác `catalog:read` và đóng MCP / trợ lý (Q046-25): lõi gác `documents:read` nên vai `staff` sẽ mất đọc,
 *   - giữ khuôn cũ một bản (như Q046-13…15): khoá lạ 404 / khoá chưa đi đường chung 400 kèm lời chỉ đường; lịch sử trả thêm
 *     `{ key, versions }` cạnh `items` của lõi; căn cứ sai khuôn để `setSetting` báo bằng câu "Căn cứ của…".
 */
import { z } from 'zod';
import type { AnyActionDef } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import { registerSettingsGroups, settingsRegistry } from '@bizcity/platform/core/settings';
import { SETTINGS_ACTIONS } from '@bizcity/platform/core/settings-actions';

export type OverviewGroup = 'duyet' | 'ketoan' | 'nhaplieu' | 'he-thong';
/** Nhóm của màn HT13 theo miền của khoá (24 §4.1). Khoá miền lạ vào nhóm 'he-thong'. */
const GROUP_OF_DOMAIN: Record<string, OverviewGroup> = {
  payment: 'duyet', lock: 'duyet',
  posting: 'ketoan',
  intake: 'nhaplieu', item: 'nhaplieu',
};
export const groupOf = (key: string): OverviewGroup => GROUP_OF_DOMAIN[key.split('.')[1] ?? ''] ?? 'he-thong';

/** Khoá chứa bí mật hoặc không nên hiện giá trị: chỉ trạng thái (D030-13). */
export { isSecretSettingKey as isSecretKey } from '@bizcity/platform/core/settings-actions';

registerSettingsGroups((key) => groupOf(key));

const KEY_RE = /^bizcity\.[a-z0-9_]+(\.[a-z0-9_]+)+$/;
/** Khoá đi đường chung (có valueType) — khoá khác báo rõ "ghi qua đường riêng". */
function sharedKey(key: string): void {
  if (!KEY_RE.test(key)) throw Errors.validation(`Khoá "${key}" sai khuôn bizcity.<miền>.<khoá>`);
  const e = settingsRegistry().get(key);
  if (!e) throw Errors.notFound(`khoá cấu hình ${key}`);
  if (!e.valueType) throw Errors.validation(`Khoá "${key}" chưa đi đường chung (chưa có valueType) — dùng màn / route riêng của nó`);
}

const READS = new Set(['core.settings.values', 'core.settings.get', 'core.settings.history', 'core.settings.overview']);

function appAction(core: AnyActionDef): AnyActionDef {
  const a = READS.has(core.id)
    ? { ...core, permission: 'catalog:read', expose: { ...core.expose, mcp: false, ai: 'deny' } } as AnyActionDef
    : core;
  if (a.id === 'core.settings.values' || a.id === 'core.settings.overview') return a;
  const checked: AnyActionDef['handler'] = async (ctx, input) => {
    sharedKey((input as { key: string }).key);
    return core.handler(ctx, input);
  };
  if (a.id === 'core.settings.history') {
    const out = a.output as z.ZodObject;
    return {
      ...a,
      output: out.extend({ key: z.string(), versions: out.shape.items as z.ZodType }),
      handler: (async (ctx, input) => {
        const r = await checked(ctx, input) as { items: unknown[] };
        return { key: (input as { key: string }).key, versions: r.items, items: r.items };
      }) as AnyActionDef['handler'],
    } as AnyActionDef;
  }
  if (a.id === 'core.settings.set') {
    const input = (a.input as z.ZodObject).extend({ basis: z.record(z.string(), z.unknown()).nullable().optional() });
    return { ...a, input, handler: checked } as AnyActionDef;
  }
  return { ...a, handler: checked } as AnyActionDef;
}

export const APP_SETTINGS_ACTIONS: AnyActionDef[] = SETTINGS_ACTIONS.map(appAction);
