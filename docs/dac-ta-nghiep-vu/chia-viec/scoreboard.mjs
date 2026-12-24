// Sinh SCOREBOARD.md (bốn lane) từ lane-*.md và kết quả test. Cách chấm theo R-FLOW-11: 40% bước + 60% ca nghiệm thu.
//   node scoreboard.mjs                                in tóm tắt, không ghi
//   node scoreboard.mjs --lane 2                       việc làm được ngay của lane, theo thứ tự
//   node scoreboard.mjs --viec BL-20                   đề bài của một việc
//   node scoreboard.mjs --report r.json --write        nạp báo cáo `vitest run --reporter=json --outputFile=r.json` rồi ghi
//   node scoreboard.mjs --junit l.xml --nguon "open-silk abc1234" [--tru L1-C14] --write   nạp báo cáo `node --test --test-reporter=junit` của lõi (ca đạt bằng test của lõi); có thể đi cùng --report
// [2026-12-22 08:42 PM Johnny Chu - Chu Hoàng Anh] L1-NT — ca lane 1 đạt bằng test của lõi được nạp qua --junit, cột báo cáo ghi rõ "lõi …"
//   node scoreboard.mjs --check                        thoát 1 khi checklist sai hoặc SCOREBOARD.md cũ hơn dữ liệu
// Test được nhận theo mã ca trong tên, vd it('UAT34 nguồn trả 403…'). Mọi test mang mã đó phải đạt. Ca còn lỗi viết it.fails thì thêm "[lỗ còn]" vào tên: tính là ĐỎ.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gio } from '../../../tests/conformance/checks/flow/scoreboard.lib.mjs';
import { execFileSync } from 'node:child_process';
import { banLoiCua, banLoiGhim, coMaCa, dongTuVitest, ketQuaCa, laCu, laMoHinh, tepDoiSau, tepTrongBc, tepTrongNoiSua } from './scoreboard.lib.mjs';
const DAY = path.dirname(fileURLToPath(import.meta.url)), PH = path.join(DAY, '../../phases'), ROOT = path.join(DAY, '../../..');
// [2026-12-24 05:51 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-2 — G6 bản lõi app đang ghim (package.json gốc): ca lõi ở bản khác là CŨ
const GHIM = banLoiGhim(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')));
const co = (k) => process.argv.includes(k), arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const doc = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n'), sach = (s) => s.replace(/<!--[\s\S]*?-->/g, '').trim(), loi = [];
const phase = (ma) => path.join(PH, fs.readdirSync(PH).find((d) => d.startsWith(ma + '-')) ?? loi.push('không thấy ' + ma));
const o = (d) => d.split('|').slice(1, -1).map(sach);

// 63 ca UAT lấy chữ từ ghi-chu.js của hai bộ tài liệu, không chép lại ở đây
await import('../van-hanh-chuoi/prototype/js/ghi-chu.js'); await import('../khong-gian-lam-viec/prototype/js/ghi-chu.js');
const CA = {}; for (const g of Object.values({ ...globalThis.GC, ...globalThis.GCW })) for (const b of g.ba) CA[b[3].replace('FR', 'UAT')] = { ten: b[2], nguon: 'test' };

const ttPhase = (ma, viec) => { const d = doc(path.join(phase(ma), '40-MASTER-CHECKLIST.md')).split('\n').find((x) => new RegExp(`^\\| ${viec} \\|`).test(x)); if (!d) { loi.push(`${ma} không có ${viec}`); return '☐'; } return /[✅🟡⛔⏸☐]/u.exec(o(d).at(-1))?.[0] ?? '☐'; };
const LANE = fs.readdirSync(DAY).filter((f) => /^lane-\d-.*\.md$/.test(f)).sort().map((tep) => {
  const l = { tep, so: +tep[5], ten: '', nhom: [] }; let bang = '';
  for (const d of doc(path.join(DAY, tep)).split('\n')) {
    if (d.startsWith('# ')) l.ten = d.slice(2);
    if (d.startsWith('**Làm trước:**')) l.truoc = d.match(/(BL-\d+|S\d{3}-\w+|L\d-\d+)/g) ?? [];
    if (d.startsWith('## ')) { bang = d.slice(3); if (/^[A-Z]\. /.test(bang)) { const [ten, ts = ''] = bang.split(' · '); l.nhom.push({ ten, ts: /^\d+%$/.test(ts) ? parseInt(ts) : null, ghi: ts, viec: [] }); } }
    const c = o(d); if (!/^\|/.test(d) || /^(Mã|Ca|-+)$/.test(c[0])) continue;
    if (bang.startsWith('Ca nghiệm thu')) { CA[c[0]] = { ten: c[1], nguon: c[2] }; continue; }
    if (c.length !== 5) { loi.push(`${tep}: dòng ${c[0]} phải có 5 cột`); continue; }
    const t = /^theo (PHASE-\d+)(?: · (\S+))?$/.exec(c[4]), tt = t ? ttPhase(t[1], t[2] ?? c[0]) : c[4];
    if (!['☐', '🟡', '✅', '⛔', '⏸'].includes(tt)) loi.push(`${c[0]}: trạng thái "${tt}" không hợp lệ`);
    l.nhom.at(-1).viec.push({ ma: c[0], ten: c[1], cho: c[2], ca: c[3] === '—' ? [] : c[3].split(/, */), tt });
  }
  return l;
});
const VIEC = LANE.flatMap((l) => l.nhom.flatMap((n) => n.viec.map((v) => Object.assign(v, { lane: l.so })))), tim = new Map(VIEC.map((v) => [v.ma, v]));
const trung = (a) => a.filter((x, i) => a.indexOf(x) !== i), moiCa = VIEC.flatMap((v) => v.ca);
for (const x of trung(VIEC.map((v) => v.ma))) loi.push('việc có hai chỗ: ' + x); for (const x of trung(moiCa)) loi.push('ca có hai chỗ: ' + x);
for (const x of moiCa) if (!CA[x]) loi.push('ca không có nội dung: ' + x); for (const x of Object.keys(CA)) if (!moiCa.includes(x)) loi.push('ca chưa giao cho việc nào: ' + x);
for (const m of new Set(doc(path.join(DAY, '../van-hanh-chuoi/BACKLOG.md')).match(/^\| BL-\d+(?= \|)/gm).map((x) => x.slice(2)))) if (!tim.has(m)) loi.push('việc trong BACKLOG chưa có lane: ' + m);
const MA = /^(BL-\d+|S\d{3}-\w+|L\d-\d+)$/;
for (const v of VIEC) { const p = v.cho === '—' ? [] : v.cho.split(/, */); for (const x of p) if (MA.test(x) && !tim.has(x)) loi.push(`${v.ma} chờ ${x} không có trong lane nào`); v.con = p.filter((x) => !MA.test(x) || tim.get(x)?.tt !== '✅'); }
const di = (v, duong = []) => { if (duong.includes(v.ma)) { loi.push('chờ vòng tròn: ' + [...duong, v.ma].join(' → ')); return; } v.cho.split(/, */).forEach((x) => tim.has(x) && di(tim.get(x), [...duong, v.ma])); }; VIEC.forEach((v) => di(v));
if (loi.length) { console.error([...new Set(loi)].join('\n')); process.exit(1); }

// kết quả ca: báo cáo mới > kết quả lần trước > nguồn ở phase; chưa từng có là CHƯA CHẠY
const LS = path.join(DAY, 'scoreboard-lich-su.jsonl'), ls = fs.existsSync(LS) ? doc(LS).split('\n').filter(Boolean).map((x) => JSON.parse(x)) : [], KQ = { ...(ls.at(-1)?.ket_qua ?? {}) };
for (const [k, c] of Object.entries(CA)) { const m = /^(PHASE-\d+) · (\S+)$/.exec(c.nguon); if (m) { const r = JSON.parse(doc(path.join(phase(m[1]), 'scoreboard-lich-su.jsonl')).trim().split('\n').at(-1)).ket_qua[m[2]]; if (r && r.kq !== 'CHUA') KQ[k] = { kq: r.kq, bc: c.nguon, luc: r.luc }; } }
if (arg('--report') || arg('--junit')) {
  const r = arg('--report') ? JSON.parse(doc(arg('--report'))) : null, luc = gio(r ? new Date(r.startTime) : new Date());
  // [2026-12-24 05:17 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG — G1 it.fails mang mã ca là ĐỎ (đọc mã nguồn tệp test), G3 đường dẫn đầy đủ
  const { ts, thieuNhan } = dongTuVitest(r, (tep) => { try { return doc(path.join(ROOT, tep)); } catch { return null; } }, Object.keys(CA));
  if (thieuNhan.length) console.error(['it.fails mang mã ca nhưng thiếu nhãn "[lỗ còn]" trong tên — đã tính ĐỎ; thêm nhãn để bảng đọc rõ:', ...thieuNhan.map((x) => '  ' + x)].join('\n'));
  if (arg('--junit')) {
    if (!arg('--nguon')) { console.error('--junit cần --nguon "<repo> <commit>" để ghi ca đạt ở đâu'); process.exit(1); }
    // [2026-12-24 05:51 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-2 — G6 không nạp ca lõi chạy ở bản khác bản app đang ghim
    if (banLoiCua(arg('--nguon')) !== GHIM) { console.error(`--nguon ghi lõi v${banLoiCua(arg('--nguon')) ?? '?'} nhưng app đang ghim v${GHIM ?? '?'} — chạy test lõi ở đúng bản đang ghim rồi nạp lại`); process.exit(1); }
    const tru = new Set((arg('--tru') ?? '').split(',').filter(Boolean)); // ca mà test của lõi mới phủ một phần: không nạp, giữ kết quả cũ
    const xe = (x) => x.replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    for (const m of doc(arg('--junit')).matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const ten = /\bname="([^"]*)"/.exec(m[1]), than = m[3] ?? '', bo = /<skipped\b/.test(than);
      if (ten && ![...tru].some((k) => coMaCa(ten[1], k))) ts.push({ ten: xe(ten[1]), ok: !bo && !/<(failure|error)\b/.test(than), chay: !bo, tep: 'lõi ' + arg('--nguon'), laFails: false });
    }
  }
  // [2026-12-24 05:17 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG — G5 mọi test của ca bị bỏ qua ⇒ CHƯA CHẠY (không giữ kết quả cũ)
  // [2026-12-24 05:51 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-2 — G2 mỗi kết quả mới ghi nơi chạy: commit, nhánh, cây sạch hay bẩn, bản lõi đang ghim
  const git = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return ''; } };
  const noi = { sha: git('rev-parse', '--short=9', 'HEAD') || null, nhanh: git('branch', '--show-current') || null, sach: git('status', '--porcelain', '--untracked-files=no') === '', loi: GHIM };
  for (const k of Object.keys(CA)) { const x = ketQuaCa(k, ts, luc); if (x) KQ[k] = { ...x, noi }; }
}
// [2026-12-24 06:00 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-3 — G4 ca UAT chỉ đạt bằng test thuần (mọi tệp test mang mã ca không chạy qua API / CSDL) là MÔ HÌNH, không tính đạt
const TEP = []; const quet = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { if (['node_modules', 'dist', '.git'].includes(e.name)) continue; const p = d + '/' + e.name; if (e.isDirectory()) quet(p); else if (/\.test\.tsx?$/.test(e.name)) TEP.push(p); } };
for (const d of ['apps', 'modules', 'packages', 'tests']) if (fs.existsSync(path.join(ROOT, d))) quet(d);
const nguonTep = new Map(), docNguon = (t) => { if (!nguonTep.has(t)) { try { nguonTep.set(t, doc(path.join(ROOT, t))); } catch { nguonTep.set(t, null); } } return nguonTep.get(t); };
const MO_HINH = new Set(Object.keys(CA).filter((c) => laMoHinh(c, KQ[c], (t) => TEP.filter((p) => p === t || p.endsWith('/' + t)), docNguon)));
// [2026-12-24 06:09 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-4 — G7 kết quả đạt mà tệp trong phạm vi việc (cột Nơi sửa của BACKLOG + tệp test bằng chứng có mã ca) đổi sau lần chạy ⇒ CŨ, tính chưa chạy
const chayGit = (...a) => { try { return execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
const MOI_TEP = (chayGit('ls-files') ?? '').split('\n').filter(Boolean), giai = (t) => MOI_TEP.filter((p) => p === t || p.endsWith('/' + t));
const NOI_SUA = Object.fromEntries(doc(path.join(DAY, '../van-hanh-chuoi/BACKLOG.md')).split('\n').filter((d) => /^\| BL-\d+ \|/.test(d)).map((d) => [o(d)[0], d.split('|')[3] ?? '']));
const VIEC_CUA = Object.fromEntries(VIEC.flatMap((v) => v.ca.map((c) => [c, v.ma])));
const LS7 = 'docs/dac-ta-nghiep-vu/chia-viec/scoreboard-lich-su.jsonl', GHI_BC = new Set((chayGit('log', '--format=%H', '--', LS7) ?? '').split('\n').filter(Boolean)), DS7 = new Map();
const GIT7 = { commits: (tep, sha) => {
  const k = (sha ?? '') + '|' + tep.join('|'); if (DS7.has(k)) return DS7.get(k);
  const x = chayGit('log', '--format=@%H %aI', '--name-only', ...(sha ? [sha + '..HEAD'] : []), '--', ...tep);
  const ds = x === null ? null : x.split('\n@').map((k2) => k2.replace(/^@/, '').split('\n').filter(Boolean)).filter((d) => d.length).map(([dau, ...ten]) => { const [h, d] = dau.split(' '); return { luc: new Date(d), tep: ten, ghiBangChung: GHI_BC.has(h) }; });
  DS7.set(k, ds); return ds;
} };
const CU_TEP = new Map(Object.keys(CA).flatMap((c) => {
  const r = KQ[c]; if (!r || MO_HINH.has(c)) return [];
  const tep = [...new Set([...tepTrongNoiSua(NOI_SUA[VIEC_CUA[c]]).flatMap(giai), ...tepTrongBc(r.bc).flatMap((t) => TEP.filter((p) => p === t || p.endsWith('/' + t))).filter((t) => coMaCa(docNguon(t) ?? '', c))])];
  const d = tepDoiSau(r, tep, GIT7); return d ? [[c, d]] : [];
}));
const D = { '✅': 1, '🟡': 0.5, '☐': 0, '⛔': 0 }, dem = (a, f) => a.filter(f).length, kq = (c) => (laCu(KQ[c], GHIM) ? 'CHUA' : MO_HINH.has(c) ? 'MOHINH' : CU_TEP.has(c) ? 'CHUA' : KQ[c]?.kq ?? 'CHUA'); // [2026-12-24 05:51 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-2 — ca CŨ (G6) không tính đạt
const cham = (vs) => { const b = vs.filter((v) => v.tt !== '⏸'), c = b.flatMap((v) => v.ca), fb = b.length ? b.reduce((s, v) => s + D[v.tt], 0) / b.length : 0; return { diem: 100 * (c.length ? 0.4 * fb + 0.6 * dem(c, (x) => kq(x) === 'DAT') / c.length : fb), b, c }; };
const tron = (x) => String(Math.round(x * 10) / 10).replace('.', ','), sanSang = (v) => v.tt === '☐' && !v.con.length;
const BLg = Object.fromEntries(doc(path.join(DAY, '../van-hanh-chuoi/BACKLOG.md')).split('\n').filter((d) => /^\| BL-\d+ \|/.test(d)).map((d) => [o(d)[0], o(d)]));
const deBai = (v) => { const b = BLg[v.ma], l = LANE.find((x) => x.so === v.lane); return [`${v.ma} · lane ${v.lane} · ${v.tt}`, `Việc: ${b?.[1] ?? v.ten}`, ...(b ? [`Nơi sửa: ${b[2]}`, `Xong khi: ${b[3]}`] : []), `Còn chờ: ${v.con.map((x) => tim.has(x) ? `${x} (lane ${tim.get(x).lane}, ${tim.get(x).ten})` : x).join('; ') || 'không'}`, 'Ca nghiệm thu:', ...(v.ca.length ? v.ca.map((c) => `  ${c} [${{ DAT: 'đạt', DO: 'ĐỎ', CHUA: 'chưa chạy', MOHINH: 'mô hình: chỉ test thuần, cần test qua API / CSDL' }[kq(c)]}] ${CA[c].ten}`) : ['  theo checklist của phase hoặc trang lane']), `Trang lane: docs/dac-ta-nghiep-vu/chia-viec/${l.tep}`, 'Cách làm: docs/dac-ta-nghiep-vu/chia-viec/CACH-LAM.md'].join('\n'); };
if (arg('--viec')) { const v = tim.get(arg('--viec')); console.log(v ? deBai(v) : 'Không có việc ' + arg('--viec')); process.exit(v ? 0 : 1); }
if (arg('--lane')) {
  const l = LANE.find((x) => x.so === +arg('--lane')); if (!l) { console.error('Không có lane ' + arg('--lane')); process.exit(1); }
  const vs = l.nhom.flatMap((n) => n.viec), hang = (v) => { const i = (l.truoc ?? []).indexOf(v.ma); return i < 0 ? 99 : i; }, dl = vs.filter((v) => v.tt === '🟡'), ng = vs.filter(sanSang).sort((a, b) => hang(a) - hang(b));
  console.log([l.ten, '', 'Đang làm: ' + (dl.map((v) => v.ma + ' ' + v.ten).join('; ') || 'không'), 'Làm được ngay, theo thứ tự:', ...ng.map((v, i) => `  ${i + 1}. ${v.ma} ${v.ten}`), '', ...(ng[0] ? ['Đề bài của việc đầu tiên', deBai(ng[0])] : ['Không còn việc nào làm được ngay; xem cột "Còn chờ" ở SCOREBOARD.md'])].join('\n')); process.exit(0);
}
const L = ['# Scoreboard bốn lane', '', '<!-- Tệp SINH TỰ ĐỘNG: node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --write. Không sửa tay: sửa lane-*.md hoặc nạp báo cáo test rồi chạy lại. -->', '', 'Điểm = 40% bước (✅ 1 · 🟡 0,5 · ☐ ⛔ 0 · ⏸ không tính) + 60% ca nghiệm thu. Ca chưa chạy, ca mô hình (chỉ test thuần) và ca có bằng chứng cũ (tệp trong phạm vi việc đổi sau lần chạy) tính 0. Cách dùng: [README](README.md).', '', '## Tổng quan', '', '| Lane | Điểm / 100 | Xong / việc | Đang làm | Ca đạt / đỏ / mô hình / chưa chạy | Làm được ngay | Đánh giá |', '|---|---:|---:|---:|---:|---|---|'], ghi = {}, chi = [];
for (const l of LANE) {
  const vs = l.nhom.flatMap((n) => n.viec), t = cham(vs), W = l.nhom.filter((n) => n.ts), w = W.reduce((s, n) => s + n.ts, 0);
  const diem = w ? W.reduce((s, n) => s + n.ts * cham(n.viec).diem, 0) / w : t.diem, do_ = t.c.filter((c) => kq(c) === 'DO'), xong = t.b.every((v) => v.tt === '✅') && t.c.every((c) => kq(c) === 'DAT');
  const ngay = vs.filter(sanSang).map((v) => v.ma), lam = dem(t.b, (v) => v.tt === '🟡'), lech = t.b.filter((v) => v.tt === '✅' && v.ca.some((c) => kq(c) !== 'DAT')).map((v) => v.ma);
  const dg = xong ? 'Hoàn tất' : lech.length ? `Ghi xong nhưng ca chưa đạt: ${lech.join(', ')}` : do_.length ? `Có ca đỏ: ${do_.join(', ')}` : lam ? 'Đang chạy' : ngay.length ? 'Chưa bắt đầu' : 'Bị chặn';
  ghi[l.so] = +tron(diem).replace(',', '.');
  L.push(`| [${l.ten.replace(/^Lane (\d) · /, '$1 · ').split(':')[0]}](${l.tep}) | **${tron(diem)}** | ${dem(t.b, (v) => v.tt === '✅')} / ${t.b.length} | ${lam} | ${dem(t.c, (c) => kq(c) === 'DAT')} / ${do_.length} / ${dem(t.c, (c) => kq(c) === 'MOHINH')} / ${dem(t.c, (c) => kq(c) === 'CHUA')} | ${ngay.join(', ') || '—'} | ${dg} |`);
  chi.push(`## ${l.ten}`, '', ...(w ? [`Điểm lane tính theo tỷ trọng đã giao (${w}% dự án); đóng góp hiện tại ${tron(diem * w / 100)}% dự án. Nhóm chưa có tỷ trọng không vào điểm.`, ''] : []), '| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |', '|---|---|---:|---:|---:|', ...l.nhom.map((n) => { const c = cham(n.viec); return `| ${n.ten} | ${n.ghi || 'chưa giao'} | ${tron(c.diem)} | ${dem(c.b, (v) => v.tt === '✅')} / ${c.b.length} | ${dem(c.c, (x) => kq(x) === 'DAT')} / ${c.c.length} |`; }), '', '| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |', '|---|---|---|---|', ...vs.map((v) => `| ${v.ma} | ${v.tt} | ${v.con.map((x) => tim.has(x) && tim.get(x).lane !== l.so ? `**${x}** (lane ${tim.get(x).lane})` : x).join(', ') || '—'} | ${v.ca.map((c) => `${c} ${{ DAT: 'đạt', DO: '**đỏ**', CHUA: 'chưa chạy', MOHINH: 'mô hình' }[kq(c)]}`).join(', ') || '—'} |`), '');
}
const cho = VIEC.map((v) => ({ v, n: VIEC.filter((x) => x.lane !== v.lane && x.con.includes(v.ma)) })).filter((x) => x.n.length).sort((a, b) => b.n.length - a.n.length);
L.push('', '## Việc đang chặn lane khác', '', 'Làm trước những việc ở đầu bảng.', '', '| Việc | Của lane | Đang chặn |', '|---|---:|---|', ...cho.map(({ v, n }) => `| ${v.ma} | ${v.lane} | ${n.map((x) => `${x.ma} (lane ${x.lane})`).join(', ')} |`), '', ...chi);
// [2026-12-24 05:51 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-2 — nhãn kết quả: CHƯA CHẠY (G5) và CŨ (G6) không in là ĐỎ; bằng chứng kèm commit (G2)
const nhanKq = (k, r) => (laCu(r, GHIM) ? `**CŨ** (lõi v${banLoiCua(r.bc)}, app ghim v${GHIM})` : MO_HINH.has(k) ? '**MÔ HÌNH** (chỉ test thuần)' : CU_TEP.has(k) ? `**CŨ** (đổi sau lần chạy: ${CU_TEP.get(k).slice(0, 3).map((t) => t.split('/').pop()).join(', ')}${CU_TEP.get(k).length > 3 ? ', …' : ''})` : r.kq === 'DAT' ? 'ĐẠT' : r.kq === 'CHUA' ? 'CHƯA CHẠY' : '**ĐỎ**');
const chay = Object.entries(KQ).filter(([k]) => CA[k]); L.push('## Ca đã có kết quả', '', ...(chay.length ? ['| Ca | Kết quả | Bằng chứng | Lúc chạy |', '|---|---|---|---|', ...chay.map(([k, r]) => `| ${k} | ${nhanKq(k, r)} | ${r.bc}${r.noi?.sha ? ` @ ${r.noi.sha}${r.noi.sach ? '' : ' (cây bẩn)'}` : ''} | ${r.luc} |`)] : ['Chưa có ca nào.']), '');
const ban = { diem: ghi, ket_qua: KQ }, khac = JSON.stringify(ban) !== JSON.stringify({ diem: ls.at(-1)?.diem, ket_qua: ls.at(-1)?.ket_qua }); if (khac) ls.push({ luc: gio(new Date()), ...ban });
const MD = path.join(DAY, 'SCOREBOARD.md'), than = L.join('\n'), md = `${than}\n## Lịch sử\n\n| Lúc | ${LANE.map((l) => 'Lane ' + l.so).join(' | ')} |\n|---|${LANE.map(() => '---:|').join('')}\n${ls.slice(-10).map((x) => `| ${x.luc} | ${LANE.map((l) => tron(x.diem[l.so] ?? 0)).join(' | ')} |`).join('\n')}\n`;
console.log(LANE.map((l) => `lane ${l.so}: ${ghi[l.so]}`).join(' · '), `· ${VIEC.length} việc · ${moiCa.length} ca`);
if (co('--write')) { fs.writeFileSync(MD, md); fs.writeFileSync(LS, ls.map((x) => JSON.stringify(x)).join('\n') + '\n'); }
if (co('--check') && (!fs.existsSync(MD) || doc(MD).split('\n## Lịch sử')[0] !== than)) { console.error('SCOREBOARD.md cũ hơn dữ liệu: chạy lại với --write'); process.exit(1); }
