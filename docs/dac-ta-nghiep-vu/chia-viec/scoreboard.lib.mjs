// [2026-12-24 05:17 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG — phần chấm thuần của scoreboard bốn lane (kiểm toán ERP10K 24/12 §4: G1, G3, G5)
// Không đọc đĩa, không ghi gì: scoreboard.mjs truyền nội dung tệp test vào, test gọi thẳng.

/** Mã ca nằm trong tên test: đứng riêng, không dính chữ hoặc gạch nối hai bên. */
export const coMaCa = (ten, ma) => new RegExp(`(^|[^\\w-])${ma}(?![\\w-])`).test(ten);

/** Đường dẫn tệp test tính từ gốc repo (G3); không nhận ra gốc thì giữ nguyên tên đã chuẩn hoá. */
export function duongDanTest(ten) {
  const s = String(ten ?? '').replaceAll('\\', '/');
  const m = /(?:^|\/)((?:apps|modules|packages|scripts|tests)\/.+)$/.exec(s);
  return m ? m[1] : s;
}

/** Tên các test viết `it.fails(` / `test.fails(` trong mã nguồn (tên là chuỗi viết sẵn; tên ghép bằng `${}` không nhận ra). */
export function tenItFails(nguon) {
  const out = new Set();
  for (const m of String(nguon ?? '').matchAll(/\b(?:it|test)\.fails\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    if (m[1] === '`' && m[2].includes('${')) continue;
    out.add(m[2].replace(/\\(.)/g, '$1'));
  }
  return out;
}

/**
 * Các dòng test của một báo cáo `vitest --reporter=json`.
 * G1: test viết `it.fails` luôn là ĐỎ (vitest báo `passed` khi lỗi vẫn còn); tên mang mã ca mà thiếu nhãn `[lỗ còn]` thì vào `thieuNhan`.
 * @param {object} r báo cáo vitest
 * @param {(tep: string) => string | null} docTep đọc mã nguồn tệp test theo đường dẫn từ gốc repo; null khi không có
 * @param {readonly string[]} maCa mọi mã ca đang chấm
 */
export function dongTuVitest(r, docTep, maCa) {
  const ts = [], thieuNhan = [];
  for (const f of r?.testResults ?? []) {
    const tep = duongDanTest(f.name), fails = tenItFails(docTep(tep));
    for (const a of f.assertionResults ?? []) {
      const ten = a.fullName ?? a.title ?? '', laFails = fails.has(a.title ?? '');
      if (laFails && !ten.includes('[lỗ còn]') && maCa.some((k) => coMaCa(ten, k))) thieuNhan.push(`${tep}: ${a.title}`);
      ts.push({ ten, ok: a.status === 'passed' && !laFails, chay: ['passed', 'failed'].includes(a.status), tep, laFails });
    }
  }
  return { ts, thieuNhan };
}

/**
 * Kết quả một ca từ các dòng test. undefined = báo cáo không có test nào mang mã ca (giữ kết quả cũ).
 * G5: có test mang mã ca nhưng không test nào chạy (bị bỏ qua hết) ⇒ CHUA, không giữ kết quả cũ.
 */
export function ketQuaCa(ma, ts, luc) {
  const t = ts.filter((x) => coMaCa(x.ten, ma));
  if (!t.length) return undefined;
  const chay = t.filter((x) => x.chay), bc = [...new Set(t.map((x) => x.tep))].join(', ');
  if (!chay.length) return { kq: 'CHUA', bc: `${bc} (mọi test bị bỏ qua)`, luc };
  const dat = chay.length === t.length && t.every((x) => x.ok && !x.ten.includes('[lỗ còn]'));
  return { kq: dat ? 'DAT' : 'DO', bc: t.some((x) => x.laFails) ? `${bc} (it.fails: lỗ còn)` : bc, luc };
}

// [2026-12-24 05:51 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-2 — G6 bản lõi của bằng chứng phải khớp bản app đang ghim; G2 bằng chứng ghi nơi chạy
/** Bản lõi app đang ghim, đọc từ `dependencies["@bizcity/platform"]` của package.json gốc (URL bản phát hành hoặc số bản); null khi không đọc được. */
export function banLoiGhim(pkg) {
  const v = String(pkg?.dependencies?.['@bizcity/platform'] ?? pkg?.devDependencies?.['@bizcity/platform'] ?? '');
  const m = /\/v(\d+\.\d+\.\d+(?:-[\w.]+)?)\//.exec(v) ?? /^[\^~]?(\d+\.\d+\.\d+(?:-[\w.]+)?)$/.exec(v);
  return m ? m[1] : null;
}
/** Bản lõi ghi trong nhãn nguồn `--nguon "open-silk v0.9.12 beb33911"` hoặc cột bằng chứng `lõi open-silk v0.9.12 …`; null khi không phải ca lõi. */
export function banLoiCua(chu) {
  // [2026-12-27 10:36 PM Johnny Chu - Chu Hoàng Anh] OBM-G5 — nhãn nguồn nhận cả tên mới open-backend (cùng repo lõi, đổi tên 2026-12-27)
  const m = /open-(?:silk|backend) v(\d+\.\d+\.\d+(?:-[\w.]+)?)/.exec(String(chu ?? ''));
  return m ? m[1] : null;
}
/** G6: kết quả lấy từ test của lõi ở bản khác bản đang ghim là CŨ — không tính đạt cho tới khi chạy lại. */
export const laCu = (r, ghim) => !!r && String(r.bc ?? '').startsWith('lõi ') && !!ghim && banLoiCua(r.bc) !== ghim;

// [2026-12-24 05:59 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-3 — G4 ca UAT chỉ đạt bằng test thuần là MÔ HÌNH, không tính đạt
/** Tệp test chạy qua API hoặc CSDL: nhập `pg`, `kysely`, client CSDL, helpers của test API, hoặc gọi `setupTenant(` / `.inject(`. */
export const laTichHop = (nguon) =>
  /from\s+['"](?:pg|kysely)['"]|from\s+['"][^'"]*\/(?:db\/client|helpers)(?:\.js)?['"]|\bsetupTenant\(|\.inject\(/.test(String(nguon ?? ''));

/** Tên tệp test trong cột bằng chứng (bỏ phần ghi chú trong ngoặc và đuôi "@ sha"). */
export const tepTrongBc = (bc) => String(bc ?? '').replace(/\s*\([^)]*\)/g, '').replace(/\s*@.*$/, '').split(/,\s*/).map((x) => x.trim()).filter(Boolean);

/**
 * G4: ca UAT có kết quả ĐẠT mà mọi tệp test mang mã ca đều là test thuần ⇒ true (MÔ HÌNH).
 * Bằng chứng cũ chỉ ghi tên tệp (trước G3): xét mọi tệp cùng tên có chứa mã ca.
 * null = không xét được (bằng chứng ở lõi / phase, hoặc không tìm thấy tệp): giữ kết quả.
 * @param {(ten: string) => string[]} timTep đường dẫn (từ gốc repo) của các tệp test khớp tên hoặc đường dẫn
 * @param {(tep: string) => string | null} docTep
 */
export function laMoHinh(ma, r, timTep, docTep) {
  if (!/^UAT\d+$/.test(ma) || r?.kq !== 'DAT' || /^(lõi |PHASE-)/.test(String(r.bc ?? ''))) return null;
  const tep = tepTrongBc(r.bc).flatMap(timTep).filter((t) => coMaCa(docTep(t) ?? '', ma));
  return tep.length ? !tep.some((t) => laTichHop(docTep(t))) : null;
}

// [2026-12-24 06:09 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-4 — G7 bằng chứng cũ theo tệp (STALE_EVIDENCE, TRUONG-THANH-ERP §3)
/** Đường dẫn / tên tệp viết trong backtick ở cột "Nơi sửa" của BACKLOG (bỏ mẫu có `*`). */
export const tepTrongNoiSua = (chu) => [...String(chu ?? '').matchAll(/`([^`\s]+)`/g)].map((m) => m[1]).filter((x) => !x.includes('*') && /[./]/.test(x) && /\.[a-z]+$/i.test(x));

/** "2026-12-21 07:19 PM" (giờ máy, như gio()) → Date; sai khuôn thì null. */
export function gioThanhDate(luc) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}) (AM|PM)$/.exec(String(luc ?? ''));
  if (!m) return null;
  const h = (+m[4] % 12) + (m[6] === 'PM' ? 12 : 0);
  return new Date(+m[1], +m[2] - 1, +m[3], h, +m[5]);
}

/** Commit ghi lại chính lần chạy (sửa `scoreboard-lich-su.jsonl`, trong 2 giờ sau lần chạy): mã trong đó là mã đã được chạy, không làm cũ. */
export const GHI_BANG_CHUNG_MS = 2 * 3600_000;

/**
 * G7: kết quả ĐẠT mà tệp trong phạm vi việc đổi sau lần chạy ⇒ trả danh sách tệp đã đổi (ca thành CŨ, tính CHƯA CHẠY).
 * `git.commits(tep, sha)` liệt kê commit sửa các tệp đó: có commit bằng chứng (G2) thì chỉ commit sau commit đó (null khi git không đọc được commit ⇒ xét theo giờ).
 * Bỏ commit ghi bằng chứng của chính lần chạy (GHI_BANG_CHUNG_MS).
 * null = không xét (không đạt, bằng chứng ở lõi / phase, không có tệp phạm vi, không có giờ) hoặc không có tệp nào đổi.
 * @param {{ commits: (tep: string[], sha: string | null) => { luc: Date, tep: string[], ghiBangChung: boolean }[] | null }} git
 */
export function tepDoiSau(r, tep, git) {
  if (r?.kq !== 'DAT' || /^(lõi |PHASE-)/.test(String(r.bc ?? '')) || !tep.length) return null;
  const luc = gioThanhDate(r.luc);
  if (!luc) return null;
  const theoSha = r.noi?.sha ? git.commits(tep, r.noi.sha) : null, ds = theoSha ?? git.commits(tep, null) ?? [];
  const doi = ds.filter((c) => !(c.ghiBangChung && c.luc.getTime() - luc.getTime() < GHI_BANG_CHUNG_MS) && (theoSha || c.luc.getTime() >= luc.getTime() + 60_000));
  const out = [...new Set(doi.flatMap((c) => c.tep))];
  return out.length ? out : null;
}
