// [2026-12-15 12:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-22: SC-UI-5 theo chữ chốt docs/phases/PHASE-047-VIEW-FRAMEWORK/110-SC-UI-5.md (chủ dự án đề xuất 14/12, Võ Hoàng chốt #1786); Võ Hoàng soạn (R-SIG-7)
// [2026-12-15 12:30 AM Võ Hoàng] PHASE-047 — S047-22: SC-UI-5 (R-VF-4, R-VF-5, R-VF-6) theo chữ chốt docs/phases/PHASE-047-VIEW-FRAMEWORK/110-SC-UI-5.md (#1786); bộ quét là i18n-check của bizcity-platform, không viết bộ quét thứ hai (đóng góp)
/**
 * SC-UI-5 (block, ratchet nằm trong sổ nợ riêng): không thêm nợ đa ngôn ngữ.
 *   R-VF-4 — chữ người dùng đọc trong màn đi qua `t()`, không viết thẳng trong JSX.
 *   R-VF-5 — không lấy chữ đang hiển thị làm điều kiện; so bằng mã.
 *   R-VF-6 — số, tiền, ngày dùng formatter chung; không `toLocaleString` / `Intl` ở màn.
 *   R-VF-7 — ngoại lệ ghi tại dòng: `// i18n: miễn — <lý do>`.
 * Phép kiểm chạy `node ../bizcity-platform/tools/i18n-check.mjs check --repo <repo>`: chính sách `bizcity.i18n.json`, sổ nợ `tools/i18n/no.json`
 * (khoá luật + chữ, tách khỏi baseline.json — 110 §5.4). Mỗi dòng nợ MỚI là một phát hiện. Trả nợ: `debt --shrink`.
 * Thiếu công cụ / TypeScript / sổ nợ, hoặc chính sách lệch sổ: một phát hiện nói rõ, không trả rỗng (110 §5.2, §5.3).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Gốc repo chứa bộ kiểm: TypeScript cho repo mẫu (fixtures) lấy ở đây. */
const SUITE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
// [2026-12-15 01:05 AM Võ Hoàng] PHASE-047 — S047-22: hook pre-push chạy origin/main trong worktree tạm (không có ../bizcity-platform, node_modules) ⇒ tìm thêm cạnh kho git chính (git-common-dir) và BIZCITY_PLATFORM (đóng góp)
/** Thư mục chứa kho git chính (cha của `.git` chung) — worktree / bản tạm của hook vẫn chỉ về đúng bản cài dev. */
function khoChinh(root) {
  try { return path.dirname(path.resolve(root, execFileSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim())); } catch { return null; } // nuot-loi: không phải kho git — chỉ dùng các chỗ tìm khác
}

export const checks = [
  {
    id: 'SC-UI-5',
    title: 'Không thêm nợ đa ngôn ngữ: chữ màn qua t(), không so bằng chữ hiển thị, định dạng qua formatter chung (sổ nợ tools/i18n/no.json) — R-VF-4, R-VF-5, R-VF-6',
    gate: 'CONF-STATIC', contract: 'quality', rules: ['R-VF-4', 'R-VF-5', 'R-VF-6', 'R-VF-7'], tier: 1, enforce: 'block', weight: 2, targets: ['repo'],
    run(ctx) {
      const root = ctx.repo.root;
      if (!ctx.repo.exists('bizcity.i18n.json')) return { examined: 0, findings: [], notes: ['repo không khai bizcity.i18n.json — không thuộc phạm vi SC-UI-5'] };
      const chinh = khoChinh(root) ?? khoChinh(SUITE_ROOT);
      const tool = [process.env.BIZCITY_PLATFORM && path.join(process.env.BIZCITY_PLATFORM, 'tools/i18n-check.mjs'), path.resolve(root, '../bizcity-platform/tools/i18n-check.mjs'), path.resolve(SUITE_ROOT, '../bizcity-platform/tools/i18n-check.mjs'), chinh && path.resolve(chinh, '../bizcity-platform/tools/i18n-check.mjs')].filter(Boolean).find((p) => existsSync(p));
      const ts = [SUITE_ROOT, root, chinh].filter(Boolean).find((d) => existsSync(path.join(d, 'node_modules/typescript'))) ?? SUITE_ROOT;
      if (!tool) {
        return { examined: 0, findings: [ctx.finding('bizcity.i18n.json', 1, 'thiếu công cụ ../bizcity-platform/tools/i18n-check.mjs — chạy node scripts/moi-truong-dev.mjs --sua (không coi là đạt, 110 §5.2)', 'thieu-cong-cu')] };
      }
      const r = spawnSync(process.execPath, [tool, 'check', '--repo', root, '--ts', ts], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
      const tong = out.split('\n').find((l) => l.startsWith('i18n-check:')) ?? '';
      if (r.status === 0) return { examined: 1, findings: [], notes: [tong || 'i18n-check: ĐẠT'] };
      const findings = [];
      for (const l of out.split('\n')) {
        // dòng nợ mới: "  ✗ R-STD-I18N-10: I18N-TEXT-JSX apps/web/src/x.tsx:12 "chữ" — luật"
        const m = /^\s*✗ R-STD-I18N-10: (\S+) (\S+?):(\d+) (.*)$/.exec(l);
        if (m) { findings.push(ctx.finding(m[2], Number(m[3]), `${m[1]} ${m[4]} — sửa: defineMessages + t(), so bằng mã, formatter chung; chữ không dành cho người dùng ghi "// i18n: miễn — <lý do>"`, m[1])); continue; }
        const b = /^\s*[⛔✗] (\S+): (.*)$/.exec(l);
        if (b) findings.push(ctx.finding('bizcity.i18n.json', 1, `${b[1]}: ${b[2]}`, b[1]));
      }
      if (/\.\.\. và \d+ dòng nữa|… và \d+ dòng nữa/.test(out)) findings.push(ctx.finding('bizcity.i18n.json', 1, `còn nợ mới chưa liệt kê — chạy node ../bizcity-platform/tools/i18n-check.mjs check --repo . --list`, 'con-nua'));
      if (!findings.length) findings.push(ctx.finding('bizcity.i18n.json', 1, `i18n-check không đạt: ${(tong || out.trim().split('\n').pop() || 'không rõ').slice(0, 300)}`, 'khong-dat'));
      return { examined: 1, findings, notes: [tong] };
    },
  },
];
