// [2026-12-14 11:50 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-8: SC-UI-4 (R-VF-1, R-VF-2) — màn mới không tự dựng hộp thoại, không <table> thô; chữ chốt docs/phases/PHASE-047-VIEW-FRAMEWORK/70-SC-UI-4.md (#1694); Võ Hoàng soạn (R-SIG-7)
// [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 — S047-8: soạn SC-UI-4 (đóng góp)
/**
 * SC-UI-4 (ratchet): màn nghiệp vụ dùng bộ giao diện chung (View Framework), không dựng lại.
 *   R-VF-1 — không tự dựng hộp thoại: lớp `modal` / `modal-mask` / `overlay` đứng riêng, `role="dialog"`. Dùng `Modal`, `Sheet`, `Confirm`.
 *   R-VF-2 — không `<table>` thô cho danh sách / dòng dữ liệu: dùng `DataGrid`.
 *   R-VF-3 — ngoại lệ có lý do tại chỗ: `vf-ngoai-le: <lý do>` trên cùng dòng hoặc dòng ngay trên (mẫu in, tờ khai theo mẫu…).
 * Phạm vi: `.tsx` dưới apps/web/src/{phan-he,features}/** và modules/<key>/web/** — không quét components / layout / ui-kit (thư viện).
 * Mỗi tệp tối đa hai phát hiện (khoá `modal`, `table`); nợ cũ ở baseline.json, chỉ được bớt. Mẫu khớp cùng scripts/view-framework/do-view-framework.mjs.
 */
// [2026-12-14 02:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-7: câu báo chỉ đúng thành phần thay thế (BangNho, NganTruot, hoiXacNhan); Võ Hoàng soạn (R-SIG-7)
const UNDER = ['apps/web/src', 'modules'];
const SCREEN = /^(apps\/web\/src\/(phan-he|features)\/|modules\/[^/]+\/web\/)/;
const NOT = /(^|\/)(test|tests|dist|node_modules|fixtures)\/|\.test\.tsx$/;
export const MODAL_RE = /className=\{?["'`](?:[^"'`]*\s)?(?:modal|modal-mask|overlay)(?=["'`\s])|role=["']dialog["']/;
export const TABLE_RE = /<table\b/;
// [2026-12-14 12:02 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-13: ngoại lệ phải kèm lý do bằng chữ / số — trước đây `\S` khớp cả ký tự đóng chú thích nên `vf-ngoai-le: */}` vẫn qua; Võ Hoàng soạn (R-SIG-7)
const EXCEPT = /vf-ngoai-le:\s*[\p{L}\p{N}]/u;

/** Dòng (đếm từ 1) vi phạm của một mẫu trong văn bản, bỏ chỗ có `vf-ngoai-le:` trên cùng dòng hoặc dòng ngay trên. */
export function violations(text, re) {
  const lines = text.split('\n');
  const out = [];
  lines.forEach((l, i) => {
    if (re.test(l) && !EXCEPT.test(l) && !(i > 0 && EXCEPT.test(lines[i - 1]))) out.push(i + 1);
  });
  return out;
}

export const checks = [
  {
    id: 'SC-UI-4',
    title: 'Màn dùng bộ giao diện chung: không tự dựng hộp thoại, không <table> thô (ngoại lệ ghi vf-ngoai-le:) — R-VF-1, R-VF-2',
    gate: 'CONF-STATIC', contract: 'quality', rules: ['R-VF-1', 'R-VF-2'], tier: 1, enforce: 'ratchet', weight: 2, targets: ['repo'],
    run(ctx) {
      const files = ctx.repo.files({ under: UNDER, ext: ['.tsx'], not: NOT }).filter((f) => SCREEN.test(f));
      const findings = [];
      let modalFiles = 0;
      let tableFiles = 0;
      for (const f of files) {
        const text = ctx.repo.read(f) ?? '';
        const m = violations(text, MODAL_RE);
        if (m.length) {
          modalFiles++;
          findings.push(ctx.finding(f, m[0], `${m.length} chỗ tự dựng hộp thoại (dòng ${m.slice(0, 5).join(', ')}) — dùng Modal (ui), NganTruot (ngăn trượt), hoiXacNhan / thongBao (@/components/khung); module: Modal của @ketoan/ui-kit; ngoại lệ ghi "vf-ngoai-le: <lý do>" (R-VF-1)`, 'modal'));
        }
        const t = violations(text, TABLE_RE);
        if (t.length) {
          tableFiles++;
          findings.push(ctx.finding(f, t[0], `${t.length} thẻ <table> thô (dòng ${t.slice(0, 5).join(', ')}) — dùng DataGrid, bảng nhỏ trong phiếu dùng BangNho (@/components/khung); module: DataGrid của @ketoan/ui-kit; bảng in / mẫu nhà nước ghi "vf-ngoai-le: <lý do>" (R-VF-2)`, 'table'));
        }
      }
      return {
        examined: files.length,
        findings,
        metrics: { screens: files.length, modalFiles, tableFiles },
        notes: [`${files.length} màn; ${modalFiles} tệp tự dựng hộp thoại, ${tableFiles} tệp có <table> thô`],
      };
    },
  },
];
