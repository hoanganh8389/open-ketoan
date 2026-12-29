// [2026-12-24 05:17 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG — ca cho G1, G3, G5 của bộ sinh scoreboard (kiểm toán ERP10K 24/12 §4)
//   node --test docs/dac-ta-nghiep-vu/chia-viec/scoreboard.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coMaCa, dongTuVitest, duongDanTest, ketQuaCa, gioThanhDate, laMoHinh, laTichHop, tenItFails, tepDoiSau, tepTrongBc, tepTrongNoiSua } from './scoreboard.lib.mjs';

const NGUON = `
describe('BL-18', () => {
  it('UAT42 ghép được bill', async () => {});
  it.fails('UAT43 phí 5.000 vào chi phí (cần lane 1)', async () => {});
  test.fails("UAT44 đã có nhãn [lỗ còn]", async () => {});
  it.fails(\`UAT45 tên ghép \${x}\`, async () => {});
});`;
const bao = (tests, ten = '/w/apps/api/test/bl-18.test.ts') => ({ testResults: [{ name: ten, assertionResults: tests.map(([title, status]) => ({ title, fullName: `BL-18 ${title}`, status })) }] });
const doc = (tep) => (tep === 'apps/api/test/bl-18.test.ts' ? NGUON : null);

test('G1 it.fails mang mã ca: vitest báo passed nhưng ca là ĐỎ, thiếu nhãn thì báo', () => {
  const { ts, thieuNhan } = dongTuVitest(bao([['UAT42 ghép được bill', 'passed'], ['UAT43 phí 5.000 vào chi phí (cần lane 1)', 'passed']]), doc, ['UAT42', 'UAT43']);
  assert.equal(ketQuaCa('UAT42', ts, 't').kq, 'DAT');
  const u43 = ketQuaCa('UAT43', ts, 't');
  assert.equal(u43.kq, 'DO');
  assert.match(u43.bc, /it\.fails: lỗ còn/);
  assert.deepEqual(thieuNhan, ['apps/api/test/bl-18.test.ts: UAT43 phí 5.000 vào chi phí (cần lane 1)']);
});

test('G1 it.fails có nhãn [lỗ còn]: vẫn ĐỎ, không báo thiếu nhãn', () => {
  const { ts, thieuNhan } = dongTuVitest(bao([['UAT44 đã có nhãn [lỗ còn]', 'passed']]), doc, ['UAT44']);
  assert.equal(ketQuaCa('UAT44', ts, 't').kq, 'DO');
  assert.deepEqual(thieuNhan, []);
});

test('G1 không đọc được mã nguồn: giữ cách cũ, không đoán', () => {
  const { ts } = dongTuVitest(bao([['UAT43 phí 5.000 vào chi phí (cần lane 1)', 'passed']], '/w/apps/api/test/khac.test.ts'), doc, ['UAT43']);
  assert.equal(ketQuaCa('UAT43', ts, 't').kq, 'DAT');
});

test('tên it.fails: chuỗi viết sẵn; tên ghép ${} không nhận', () => {
  assert.deepEqual([...tenItFails(NGUON)].sort(), ['UAT43 phí 5.000 vào chi phí (cần lane 1)', 'UAT44 đã có nhãn [lỗ còn]']);
});

test('G3 đường dẫn đầy đủ từ gốc repo, cả đường Windows', () => {
  assert.equal(duongDanTest('/w/apps/api/test/bl-14-trung-tam-kiem-soat.test.ts'), 'apps/api/test/bl-14-trung-tam-kiem-soat.test.ts');
  assert.equal(duongDanTest('D:\\x\\open-ketoan\\modules\\pos\\web\\a.test.ts'), 'modules/pos/web/a.test.ts');
  const { ts } = dongTuVitest(bao([['UAT42 ghép được bill', 'passed']]), doc, ['UAT42']);
  assert.equal(ketQuaCa('UAT42', ts, 't').bc, 'apps/api/test/bl-18.test.ts');
});

test('G5 mọi test của ca bị bỏ qua ⇒ CHUA, không giữ kết quả cũ; ca không có trong báo cáo ⇒ undefined', () => {
  const { ts } = dongTuVitest(bao([['UAT42 ghép được bill', 'skipped'], ['UAT42 lần hai', 'skipped']]), doc, ['UAT42']);
  assert.equal(ketQuaCa('UAT42', ts, 't').kq, 'CHUA');
  assert.equal(ketQuaCa('UAT99', ts, 't'), undefined);
});

test('một phần bị bỏ qua ⇒ ĐỎ (chưa chạy đủ)', () => {
  const { ts } = dongTuVitest(bao([['UAT42 ghép được bill', 'passed'], ['UAT42 lần hai', 'skipped']]), doc, ['UAT42']);
  assert.equal(ketQuaCa('UAT42', ts, 't').kq, 'DO');
});

test('mã ca đứng riêng: UAT4 không khớp UAT42, L1-C1 không khớp L1-C12', () => {
  assert.equal(coMaCa('UAT42 x', 'UAT4'), false);
  assert.equal(coMaCa('D10 (L1-C12): x', 'L1-C1'), false);
  assert.equal(coMaCa('D10 (L1-C12): x', 'L1-C12'), true);
});

// [2026-12-24 05:51 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-2 — G6
import { banLoiCua, banLoiGhim, laCu } from './scoreboard.lib.mjs';

test('G6 bản lõi đang ghim đọc từ URL bản phát hành hoặc số bản', () => {
  assert.equal(banLoiGhim({ dependencies: { '@bizcity/platform': 'https://github.com/hoanganh8389/open-silk/releases/download/v0.9.12/bizcity-platform-0.9.12.tgz' } }), '0.9.12');
  assert.equal(banLoiGhim({ dependencies: { '@bizcity/platform': '^0.10.0-rc.1' } }), '0.10.0-rc.1');
  assert.equal(banLoiGhim({}), null);
  assert.equal(banLoiCua('open-silk v0.9.12 beb33911'), '0.9.12');
  assert.equal(banLoiCua('lõi open-silk v0.9.9 (0779fc66)'), '0.9.9');
  assert.equal(banLoiCua('apps/api/test/x.test.ts'), null);
  // [2026-12-27 10:36 PM Johnny Chu - Chu Hoàng Anh] OBM-G5 — repo lõi đổi tên open-backend: URL và nhãn mới đọc như cũ
  assert.equal(banLoiGhim({ dependencies: { '@bizcity/platform': 'https://github.com/hoanganh8389/open-backend/releases/download/v0.9.18/bizcity-platform-0.9.18.tgz' } }), '0.9.18');
  assert.equal(banLoiCua('lõi open-backend v0.9.18 (abc12345)'), '0.9.18');
  assert.equal(banLoiCua('open-backends v0.9.18'), null);
});

test('G6 ca lõi chạy ở bản khác bản đang ghim là CŨ; ca của app và ca đúng bản thì không', () => {
  assert.equal(laCu({ kq: 'DAT', bc: 'lõi open-silk v0.9.9 (0779fc66)' }, '0.9.12'), true);
  assert.equal(laCu({ kq: 'DAT', bc: 'lõi open-silk v0.9.12 beb33911' }, '0.9.12'), false);
  assert.equal(laCu({ kq: 'DAT', bc: 'apps/api/test/x.test.ts' }, '0.9.12'), false);
  assert.equal(laCu({ kq: 'DAT', bc: 'lõi open-silk v0.9.9' }, null), false);
  assert.equal(laCu(undefined, '0.9.12'), false);
});

// [2026-12-24 06:00 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-3 — G4
test('G4 nhận ra test chạy qua API / CSDL', () => {
  assert.equal(laTichHop("import { call, setupTenant } from './helpers.js';"), true);
  assert.equal(laTichHop("import { db } from '../src/db/client.js';"), true);
  assert.equal(laTichHop("import pg from 'pg';"), true);
  assert.equal(laTichHop("import { cayHien } from '../web/lib/trung-tam-kiem-soat';"), false);
});
test('G4 tên tệp trong bằng chứng bỏ ngoặc và @ sha', () => {
  assert.deepEqual(tepTrongBc('apps/api/test/a.test.ts, b.test.ts (it.fails: lỗ còn) @ abc'), ['apps/api/test/a.test.ts', 'b.test.ts']);
});
test('G4 ca UAT chỉ đạt bằng test thuần là MÔ HÌNH; tên tệp trùng thì xét tệp có mã ca', () => {
  const NG = { 'apps/api/test/bl-14.test.ts': "import { setupTenant } from './helpers.js'; it('UAT99 api', ()=>{});", 'modules/x/test/bl-14.test.ts': "import { f } from '../web/lib/f'; it('UAT21 thuần', ()=>{});" };
  const tim = (t) => Object.keys(NG).filter((p) => p === t || p.endsWith('/' + t)), doc = (t) => NG[t] ?? null;
  assert.equal(laMoHinh('UAT21', { kq: 'DAT', bc: 'bl-14.test.ts' }, tim, doc), true);
  assert.equal(laMoHinh('UAT99', { kq: 'DAT', bc: 'bl-14.test.ts' }, tim, doc), false);
  assert.equal(laMoHinh('UAT21', { kq: 'DO', bc: 'bl-14.test.ts' }, tim, doc), null);
  assert.equal(laMoHinh('L1-C11', { kq: 'DAT', bc: 'bl-14.test.ts' }, tim, doc), null);
  assert.equal(laMoHinh('UAT21', { kq: 'DAT', bc: 'lõi open-silk v0.9.12 abc' }, tim, doc), null);
  assert.equal(laMoHinh('UAT21', { kq: 'DAT', bc: 'khong-co.test.ts' }, tim, doc), null);
});

// [2026-12-24 06:09 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-4 — G7
test('G7 tệp trong cột Nơi sửa: chỉ đường dẫn / tên tệp có đuôi, bỏ mẫu *', () => {
  assert.deepEqual(tepTrongNoiSua('`apps/web/src/a.ts`, `ViecPanel.tsx`. `modules/x/**`, `collectionId`'), ['apps/web/src/a.ts', 'ViecPanel.tsx']);
});
test('G7 giờ chạy đọc theo giờ máy', () => {
  assert.equal(gioThanhDate('2026-12-21 07:19 PM').getHours(), 19);
  assert.equal(gioThanhDate('2026-12-21 12:05 AM').getHours(), 0);
  assert.equal(gioThanhDate('hôm qua'), null);
});
test('G7 tệp đổi sau lần chạy ⇒ trả tệp; bỏ commit ghi chính lần chạy; có commit bằng chứng thì chỉ xét commit sau nó', () => {
  const luc = '2026-12-21 07:19 PM', c = (h, m, tep, ghi = false) => ({ luc: new Date(2026, 11, 21, h, m), tep, ghiBangChung: ghi });
  const g = (theoSha, tatCa) => ({ commits: (_t, sha) => (sha ? theoSha : tatCa) });
  assert.deepEqual(tepDoiSau({ kq: 'DAT', bc: 'x.test.ts', luc }, ['a.ts'], g(null, [c(19, 30, ['a.ts'])])), ['a.ts']);
  assert.equal(tepDoiSau({ kq: 'DAT', bc: 'x.test.ts', luc }, ['a.ts'], g(null, [c(19, 19, ['a.ts']), c(9, 0, ['a.ts'])])), null);
  assert.equal(tepDoiSau({ kq: 'DAT', bc: 'x.test.ts', luc }, ['a.ts'], g(null, [c(19, 21, ['a.ts'], true)])), null, 'commit ghi bằng chứng ngay sau lần chạy');
  assert.deepEqual(tepDoiSau({ kq: 'DAT', bc: 'x.test.ts', luc }, ['a.ts'], g(null, [c(23, 0, ['a.ts'], true)])), ['a.ts'], 'ghi bằng chứng khác, sau hơn 2 giờ');
  assert.deepEqual(tepDoiSau({ kq: 'DAT', bc: 'x.test.ts', luc, noi: { sha: 'abc' } }, ['a.ts'], g([c(9, 0, ['b.ts'])], [])), ['b.ts']);
  assert.equal(tepDoiSau({ kq: 'DAT', bc: 'x.test.ts', luc, noi: { sha: 'abc' } }, ['a.ts'], g([], [c(23, 0, ['a.ts'])])), null);
  assert.deepEqual(tepDoiSau({ kq: 'DAT', bc: 'x.test.ts', luc, noi: { sha: 'mat' } }, ['a.ts'], g(null, [c(20, 0, ['a.ts'])])), ['a.ts']);
  assert.equal(tepDoiSau({ kq: 'DO', bc: 'x.test.ts', luc }, ['a.ts'], g(null, [c(20, 0, ['a.ts'])])), null);
  assert.equal(tepDoiSau({ kq: 'DAT', bc: 'lõi open-silk v0.9.12', luc }, ['a.ts'], g(null, [c(20, 0, ['a.ts'])])), null);
});
