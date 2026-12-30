// [2026-12-24 10:32 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-D8 — SC-ACT-3: action ghi MỚI khai `seat:` (bánh cóc; action ghi cũ nằm trong baseline, chỉ được bớt)
/**
 * SC-ACT-3 (STD-ACT-11; YC-L1-BL23-1 D8, WSF-1 / ADR-0024): action `effect: 'write'` khai `seat: 'required'` hoặc `seat: 'optional'`.
 * Khai `seat:` thì lõi gắn ghế đang chọn vào ctx, handler lọc nơi bằng `ctx.seat.require` / `workspaceWhere`.
 * Action ghi viết trước D8 được hook `quyen-chi-nhanh` của app chặn ở một chỗ (D3) và nằm trong baseline: phát hiện cũ là
 * nợ, không chặn; action ghi MỚI không khai ghế là phát hiện mới ⇒ selfcheck đỏ, pre-push chặn. Khai ghế cho action cũ thì
 * chạy `node tests/conformance/selfcheck.mjs --update-baseline` để bớt nợ.
 */
import { actions } from './ledger-side-effects.check.mjs';

const UNDER = ['apps/api/src', 'packages/kernel/src', 'modules'];
const NOT = /(^|\/)(test|tests|dist|node_modules)\/|\.test\.tsx?$/;

export default {
  id: 'SC-ACT-3',
  title: 'Action ghi mới khai seat (ghế đang chọn quyết nơi ghi — YC-L1-BL23-1 D8)',
  gate: 'CONF-STATIC', contract: 'bizcity_action', rules: ['STD-ACT-11'], tier: 1, enforce: 'ratchet', weight: 2, targets: ['repo'],
  run(ctx) {
    const findings = []; let writes = 0; let declared = 0;
    for (const file of ctx.repo.files({ under: UNDER, ext: ['.ts', '.tsx'], not: NOT })) {
      const t = ctx.repo.read(file) ?? '';
      if (!t.includes('defineAction')) continue;
      for (const a of actions(t)) {
        if (a.effect !== 'write') continue;
        writes += 1;
        if (a.seat === 'required' || a.seat === 'optional') { declared += 1; continue; }
        const key = a.id.startsWith("?:") && a.idExpr ? a.idExpr : a.id; // khoá theo chữ của id, không theo số dòng
        const why = a.seat ? `seat: '${a.seat}' không hợp lệ` : 'chưa khai seat';
        findings.push(ctx.finding(file, a.line, `action ghi ${key} ${why} — khai seat: 'required' (ghi theo nơi của ghế) hoặc 'optional', rồi lọc nơi bằng ctx.seat.require / workspaceWhere`, `seat:${key}`));
      }
    }
    return { examined: writes, findings, metrics: { writeActions: writes, seatDeclared: declared }, notes: [`${declared}/${writes} action ghi khai seat`] };
  },
};
