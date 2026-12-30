// [2026-12-23 10:45 PM Võ Hoàng] H2 — kiểm thật H2-1 + H2-2 trên trình duyệt và API thật (CSDL test riêng): đổi người / chi nhánh / ghế, đăng xuất, lệnh ghi đang bay, tín hiệu người gọi, thiếu AbortSignal.any, cờ tắt, thu hồi quyền (đóng góp)
// Bấm thật app web (apps/web, vite) nối API open-ketoan thật trên CSDL test. Không giả dữ liệu, không giả API: chỉ HOÃN câu trả lời thật
// (page.route → route.fetch rồi chờ) để có "yêu cầu đang bay" đúng lúc đổi ngữ cảnh. Mã H2-E2E-n theo ca của P0.1 (ERP-10K, lane 2).
//
// Chuẩn bị (CSDL tên có chữ "test", KHÔNG dùng CSDL của bản cài):
//   cd apps/api; DATABASE_URL=…/ketoan_test_<tên> SEED_TENANT_CODE=h2e2e SEED_ADMIN_EMAIL=chu@h2.local SEED_ADMIN_PASSWORD='Thu@12345' npx tsx --conditions=development src/db/seed.ts
//   DATABASE_URL=… PORT=<api> npx tsx --conditions=development src/main-uar.ts
//   cd apps/web; API_TARGET=http://127.0.0.1:<api> npx vite --port <web>
//   (cờ tắt lúc dựng, ca 7b: thêm một vite VITE_TAT_PHIEN_LAM_VIEC=1 ở cổng khác, truyền làm đối số thứ tư)
// Chạy: [PW_CHANNEL=chrome] node kiem-h2-phien-that.mjs <thư mục có node_modules/playwright> <web url> <api url> [web url cờ tắt lúc dựng]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY = path.dirname(fileURLToPath(import.meta.url));
const [, , PW, WEB = 'http://127.0.0.1:5327', API = 'http://127.0.0.1:4197', WEB_TAT] = process.argv;
const { chromium } = createRequire(path.resolve(PW, 'x.js'))('playwright');
const DV = 'h2e2e', NGUOI = { A: ['chu@h2.local', 'Thu@12345'], B: ['b@h2.local', 'NguoiB@12345'], C: ['c@h2.local', 'NguoiC@12345'] };
const LUOT = Date.now().toString(36).toUpperCase(); // mã khách mới mỗi lượt: lượt trước để lại bản ghi không làm phép kiểm đạt giả
const MA = { bay: `KHGB${LUOT}`, chua: `KHGC${LUOT}`, thuHoi: `KHTH${LUOT}`, lamMoi: `KHLM${LUOT}` };
const HOAN = 2500; // ms hoãn câu trả lời thật
const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
const kq = [], dat = (ma, ten, ok, chi = '') => { kq.push({ ma, ten, ok: ok === 'skip' ? 'skip' : !!ok, chi: String(chi) }); console.log(ok === 'skip' ? '–' : ok ? '✓' : '✗', ma, ten, chi ? '· ' + chi : ''); };

// ---------- dữ liệu giả trên CSDL test (gọi API thật) ----------
const goi = async (method, p, token, body) => {
  const r = await fetch(API + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(method !== 'GET' ? { 'idempotency-key': `h2e2e-${crypto.randomUUID()}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { s: r.status, b: await r.json().catch(() => null) };
};
const veCua = async (ai) => (await goi('POST', '/api/v1/auth/login', null, { tenantCode: DV, email: NGUOI[ai][0], password: NGUOI[ai][1] })).b?.data?.token;
async function dungDuLieu() {
  const A = await veCua('A');
  if (!A) throw new Error('Không đăng nhập được người A — chạy seed trước');
  await goi('POST', '/api/v1/branches', A, { code: 'CN02', name: 'Chi nhánh 02' });
  if (!(await veCua('B'))) await goi('POST', '/api/v1/users', A, { email: NGUOI.B[0], fullName: 'Người B', role: 'viewer', password: NGUOI.B[1] });
  if (!(await veCua('C'))) await goi('POST', '/api/v1/users', A, { email: NGUOI.C[0], fullName: 'Người C', role: 'chief_accountant', password: NGUOI.C[1] });
  // lượt trước dừng giữa ca 8 có thể để C ở vai chỉ xem: trả về kế toán trưởng (chỉ gửi khi khác — PATCH cùng vai hiện trả 500, xem báo cáo)
  const c = ((await goi('GET', '/api/v1/users', A)).b?.data ?? []).find((u) => u.email === NGUOI.C[0]);
  if (c && c.role !== 'chief_accountant') await goi('PATCH', `/api/v1/users/${c.id}`, A, { role: 'chief_accountant' });
  return A;
}
const coKhach = async (A, ma) => ((await goi('GET', `/api/v1/partners?q=${ma}`, A)).b?.data ?? []).some((x) => x.code === ma);

// ---------- trình duyệt ----------
const br = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}); // PW_CHANNEL=chrome: dùng Chrome của máy khi chưa tải trình duyệt của Playwright
async function mo({ initScript, web = WEB } = {}) {
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  if (initScript) await ctx.addInitScript(initScript);
  // Phân biệt lần gọi /api/v1/workspace của PHIÊN LÕI (đường gửi web-shell) với của màn Bàn làm việc (đi lib/api.ts): ghi ngăn xếp lúc gọi fetch.
  const goiPhienLoi = [];
  await ctx.exposeBinding('__h2ws', (_s, ngan) => { if (!/\/src\/lib\/api\.ts/.test(ngan)) goiPhienLoi.push(ngan); });
  await ctx.addInitScript(() => { const f = window.fetch; window.fetch = function (u, o) { if (String(u?.url ?? u).includes('/api/v1/workspace')) window.__h2ws?.(new Error().stack ?? ''); return f.call(this, u, o); }; });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  const loiJS = [], yeuCau = [];
  p.on('pageerror', (e) => loiJS.push(e.message));
  p.on('request', (r) => { if (r.url().includes('/api/')) yeuCau.push({ url: r.url(), method: r.method(), h: r.headers() }); });
  const x = {
    p, ctx, loiJS, yeuCau, goiPhienLoi,
    async dangNhap(ai) {
      await p.goto(web + '/dang-nhap');
      const o = p.locator('input.input');
      await o.nth(0).fill(DV); await o.nth(1).fill(NGUOI[ai][0]); await o.nth(2).fill(NGUOI[ai][1]);
      await p.locator('form button.btn-primary').click();
      await p.waitForURL((u) => !u.pathname.startsWith('/dang-nhap'), { timeout: 20000 });
      await p.locator('.tk-avatar').first().waitFor();
    },
    async dangXuat() { await p.locator('.tk-avatar').first().click(); await p.getByRole('menuitem', { name: /Đăng xuất/ }).click(); },
    /** Chạy trong trang với mô-đun thật của app (cùng bản vite đã nạp cho app). */
    ev: (f, a) => p.evaluate(f, a),
    /** Mọi dữ liệu đang nằm trong bộ nhớ đệm react-query của app (QueryClient thật, lấy qua cây React). */
    boNho: () => p.evaluate(() => {
      const goc = document.getElementById('root'); const k = Object.keys(goc ?? {}).find((s) => s.startsWith('__reactContainer$'));
      const st = [goc?.[k]]; let qc = null;
      while (st.length && !qc) { const n = st.pop(); if (!n) continue; const c = n.memoizedProps?.client; if (c && typeof c.getQueryCache === 'function') qc = c; else { st.push(n.sibling); st.push(n.child); } }
      return qc ? JSON.stringify(qc.getQueryCache().getAll().map((q) => [q.queryKey, q.state.data])) : null;
    }),
    /** Hoãn câu trả lời thật của các yêu cầu khớp mẫu (yêu cầu vẫn tới máy chủ ngay). */
    async hoan(mau, ms = HOAN) {
      await p.route(mau, async (route) => {
        let res; try { res = await route.fetch(); } catch { return; } // nuot-loi: trang đã đóng
        await ngu(ms);
        await route.fulfill({ response: res }).catch(() => undefined); // nuot-loi: trình duyệt đã huỷ yêu cầu — câu trả lời bị bỏ đúng ý
      });
    },
  };
  return x;
}
const dong = async (x) => { await x.p.unrouteAll({ behavior: 'ignoreErrors' }); await x.ctx.close(); };
const goiTrongTrang = `
  window.__h2 ??= {};
  // Nạp ĐÚNG bản mô-đun app đang dùng: sau khi sửa tệp, vite gắn ?t=… vào địa chỉ — nạp địa chỉ trơn là được một bản khác, trạng thái riêng.
  window.__h2url ??= (p) => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => new URL(n).pathname === p).pop() ?? p;
  window.__h2mod ??= async () => ({ api: await import(window.__h2url('/src/lib/api.ts')), wb: (await import(window.__h2url('/src/lib/workBranch.ts'))).workBranch, phien: await import(window.__h2url('/src/lib/phien-lam-viec.ts')), ghe: await import(window.__h2url('/src/lib/ghe.ts')) });
  window.__h2kq ??= (pr) => pr.then((d) => ({ ok: true, n: Array.isArray(d) ? d.length : 1, s: JSON.stringify(d).slice(0, 200) }), (e) => ({ ok: false, name: e?.name ?? '', msg: String(e?.message ?? e) }));
`;
const ganTrang = (x) => x.ev(goiTrongTrang);
async function datChiNhanh(x, cn) { await x.ev(async (c) => { const m = await window.__h2mod(); m.wb.set(c); }, cn); await ngu(300); }

const viec = [
  // (1) Đổi người dùng trên cùng máy
  async function ca1() {
    const x = await mo(); await x.dangNhap('A'); await ganTrang(x);
    await x.p.goto(WEB + '/app/phan-quyen/vai-tro'); await x.p.getByText(NGUOI.C[0]).first().waitFor();
    const truoc = (await x.boNho()) ?? '';
    await x.dangXuat(); await x.p.waitForURL(/dang-nhap/); await ngu(500);
    const luc0 = (await x.boNho()) ?? '';
    await x.dangNhap('B'); await ngu(1500);
    const sau = (await x.boNho()) ?? '', chuSau = await x.p.locator('body').innerText();
    await x.p.goto(WEB + '/app/phan-quyen/vai-tro'); await ngu(2000);
    const chuMan = await x.p.locator('body').innerText();
    dat('H2-E2E-01a', 'Người A đã xem danh sách người dùng (dữ liệu A có trong bộ nhớ đệm)', truoc.includes(NGUOI.C[0]));
    dat('H2-E2E-01b', 'Đăng xuất: bộ nhớ đệm không còn dữ liệu của A', !luc0.includes(NGUOI.C[0]), luc0.length);
    dat('H2-E2E-01c', 'Người B vào cùng máy: bộ nhớ đệm và màn không có dữ liệu của A', !sau.includes(NGUOI.C[0]) && !chuSau.includes(NGUOI.C[0]));
    dat('H2-E2E-01d', 'B mở thẳng màn người dùng (B không có quyền): không thấy dữ liệu A còn sót', !chuMan.includes(NGUOI.C[0]));
    dat('H2-E2E-01e', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
  },
  // (2) Đổi chi nhánh khi một lệnh đọc chậm đang chờ + (ghế) đổi ghế
  async function ca2() {
    const x = await mo(); await x.dangNhap('A'); await ganTrang(x); await datChiNhanh(x, 'CN01');
    await x.hoan('**/api/v1/partners?h2=cham*');
    await x.ev(async () => { const m = await window.__h2mod(); window.__h2.r = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'cham' })); });
    await ngu(400); await datChiNhanh(x, 'CN02');
    const r = await x.ev(() => window.__h2.r);
    const guiCu = x.yeuCau.find((q) => q.url.includes('h2=cham'));
    dat('H2-E2E-02a', 'Yêu cầu gửi dưới CN01 (header x-chi-nhanh)', guiCu?.h['x-chi-nhanh'] === 'CN01', guiCu?.h['x-chi-nhanh']);
    dat('H2-E2E-02b', 'Đổi sang CN02 khi đang chờ: câu trả lời CN01 về muộn không tới tay người gọi (AbortError)', !r.ok && r.name === 'AbortError', JSON.stringify(r));
    await x.ev(async () => { const m = await window.__h2mod(); window.__h2.r2 = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'moi' })); });
    const r2 = await x.ev(() => window.__h2.r2), guiMoi = x.yeuCau.find((q) => q.url.includes('h2=moi'));
    dat('H2-E2E-02c', 'Yêu cầu sau khi đổi đi dưới CN02 và nhận dữ liệu bình thường', r2.ok && guiMoi?.h['x-chi-nhanh'] === 'CN02', JSON.stringify(r2).slice(0, 120));
    // màn thật dùng react-query: mở danh mục khách hàng với câu trả lời chậm, đổi chi nhánh giữa chừng
    await x.p.unroute('**/api/v1/partners?h2=cham*');
    let soLan = 0; await x.p.route('**/api/v1/partners**', async (route) => { soLan++; let res; try { res = await route.fetch(); } catch { return; } // nuot-loi: trang đã đóng
      await ngu(soLan === 1 ? HOAN : 0); await route.fulfill({ response: res }).catch(() => undefined); }); // nuot-loi: yêu cầu đã huỷ
    await x.p.goto(WEB + '/danh-muc/khach-hang'); await ngu(600); await ganTrang(x);
    const truocDoi = x.yeuCau.length; await datChiNhanh(x, 'CN01'); await ngu(HOAN + 1500);
    const sau = x.yeuCau.slice(truocDoi).filter((q) => q.url.includes('/api/v1/partners'));
    const man = await x.p.locator('body').innerText();
    dat('H2-E2E-02d', 'Màn danh mục (react-query): đổi chi nhánh khi đang tải ⇒ hỏi lại dưới chi nhánh mới, màn vẫn có dữ liệu', sau.some((q) => q.h['x-chi-nhanh'] === 'CN01') && man.includes('KHRIENGA'), sau.map((q) => q.h['x-chi-nhanh']).join(','));
    // đổi ghế (giữ chi nhánh) khi đang chờ
    await x.hoan('**/api/v1/partners?h2=ghe*');
    await x.ev(async () => { const m = await window.__h2mod(); window.__h2.r3 = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'ghe' })); });
    await ngu(400); await x.ev(async () => { const m = await window.__h2mod(); m.ghe.nhoGheDaChon('ghe-thu-h2'); });
    const r3 = await x.ev(() => window.__h2.r3);
    dat('H2-E2E-02e', 'Đổi ghế (giữ chi nhánh) khi đang chờ: câu trả lời cũ không tới tay người gọi', !r3.ok && r3.name === 'AbortError', JSON.stringify(r3));
    dat('H2-E2E-02f', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
  },
  // (3) Đăng xuất khi đang có yêu cầu
  async function ca3() {
    const x = await mo(); await x.dangNhap('A');
    await x.hoan('**/api/v1/users**');
    await x.p.goto(WEB + '/app/phan-quyen/vai-tro'); await ngu(700); await ganTrang(x);
    await x.ev(async () => { const m = await window.__h2mod(); window.__h2.r = window.__h2kq(m.api.api.get('/api/v1/users', { h2: 'xuat' })); });
    await ngu(200); await x.dangXuat(); await x.p.waitForURL(/dang-nhap/); await ngu(HOAN + 1000);
    const bn = (await x.boNho()) ?? '', chu = await x.p.locator('body').innerText();
    let r = null; try { r = await x.ev(() => window.__h2?.r); } catch (e) { r = { trangDoi: String(e.message).slice(0, 80) }; } // nuot-loi: trang đã điều hướng — biến cũ mất là đúng
    dat('H2-E2E-03a', 'Đăng xuất khi đang tải: bộ nhớ đệm và màn đăng nhập không có dữ liệu người dùng', !bn.includes(NGUOI.C[0]) && !chu.includes(NGUOI.C[0]));
    dat('H2-E2E-03b', 'Yêu cầu đang bay không trả dữ liệu cho người gọi', !r || r.ok === false || r.trangDoi, JSON.stringify(r));
    dat('H2-E2E-03c', 'Lệnh đăng xuất vẫn tới máy chủ (đường /auth/* không bị cắt)', x.yeuCau.some((q) => q.url.includes('/api/v1/auth/logout') && q.method === 'POST'));
    dat('H2-E2E-03d', 'Không bật khay lỗi vì huỷ (không phải lỗi máy chủ)', !(await x.p.locator('.ma-tra-cuu').count()), await x.p.locator('.ma-tra-cuu').allInnerTexts().catch(() => ''));
    dat('H2-E2E-03e', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
  },
  // (4) Lệnh ghi đang bay khi đổi ngữ cảnh: tra kết quả trên máy chủ, không tự gửi lại
  async function ca4(A) {
    const x = await mo(); await x.dangNhap('A'); await ganTrang(x); await datChiNhanh(x, 'CN01');
    // 4a: yêu cầu đã tới máy chủ (máy chủ ghi), câu trả lời về muộn sau khi đổi chi nhánh
    const K = `h2e2e-ghi-${Date.now()}`;
    await x.hoan('**/api/v1/partners');
    await x.ev(async (k) => { const m = await window.__h2mod(); window.__h2.w = window.__h2kq(m.api.api.post('/api/v1/partners', { code: k.ma, name: 'Khách ghi đang bay', kind: 'customer' }, { idempotencyKey: k.k })); }, { k: K, ma: MA.bay });
    await ngu(600); await datChiNhanh(x, 'CN02');
    const w = await x.ev(() => window.__h2.w); await ngu(1500);
    const lanGui = x.yeuCau.filter((q) => q.h['idempotency-key'] === K).length;
    dat('H2-E2E-04a', 'Ghi đã tới máy chủ rồi đổi chi nhánh: người gọi nhận AbortError (không báo thành công giả)', !w.ok && w.name === 'AbortError', JSON.stringify(w));
    dat('H2-E2E-04b', 'Không tự gửi lại (đúng 1 lần gửi với khoá chống gửi lặp đó)', lanGui === 1, lanGui);
    dat('H2-E2E-04c', 'Tra máy chủ: bản ghi ĐÃ có (huỷ mạng không huỷ ghi đã tới máy chủ)', await coKhach(A, MA.bay));
    // 4b: yêu cầu bị giữ trước khi tới máy chủ, đổi chi nhánh ⇒ trình duyệt huỷ, máy chủ không nhận
    await x.p.unroute('**/api/v1/partners'); await datChiNhanh(x, 'CN01');
    const K2 = `h2e2e-ghi2-${Date.now()}`; let daChuyen = false, huy = false;
    x.p.on('requestfailed', (q) => { if (q.headers()['idempotency-key'] === K2) huy = true; });
    await x.p.route('**/api/v1/partners', async (route) => { await ngu(1500); if (huy) { await route.abort().catch(() => undefined); return; } daChuyen = true; await route.continue().catch(() => undefined); }); // nuot-loi: yêu cầu đã huỷ
    await x.ev(async (k) => { const m = await window.__h2mod(); window.__h2.w2 = window.__h2kq(m.api.api.post('/api/v1/partners', { code: k.ma, name: 'Khách ghi chưa tới', kind: 'customer' }, { idempotencyKey: k.k })); }, { k: K2, ma: MA.chua });
    await ngu(300); await datChiNhanh(x, 'CN02');
    const w2 = await x.ev(() => window.__h2.w2); await ngu(2000);
    dat('H2-E2E-04d', 'Ghi chưa tới máy chủ rồi đổi chi nhánh: người gọi nhận AbortError, máy chủ KHÔNG có bản ghi, không tự gửi lại', !w2.ok && w2.name === 'AbortError' && !(await coKhach(A, MA.chua)) && !daChuyen && x.yeuCau.filter((q) => q.h['idempotency-key'] === K2).length === 1, `${JSON.stringify(w2)} chuyen=${daChuyen} huy=${huy}`);
    await x.p.unroute('**/api/v1/partners');
    // 4c: tra kết quả bằng chính khoá cũ (cùng thân) — máy chủ phát lại, không ghi lần hai
    const tra = await x.ev(async (k) => { const r = await fetch('/api/v1/partners', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${localStorage.getItem('ketoan.token')}`, 'idempotency-key': k.k }, body: JSON.stringify({ code: k.ma, name: 'Khách ghi đang bay', kind: 'customer' }) }); const j = await r.json(); return { s: r.status, idem: j?.meta?.idempotency ?? null }; }, { k: K, ma: MA.bay });
    dat('H2-E2E-04e', 'Tra lại bằng khoá cũ (cùng thân): máy chủ phát lại kết quả đã ghi, không ghi lần hai', tra.idem === 'replayed', JSON.stringify(tra));
    // 4g: vé truy cập không còn dùng được (máy chủ trả 401) ⇒ app làm mới vé rồi gửi lại cùng khoá; đổi chi nhánh lúc đang làm mới ⇒ KHÔNG gửi lại dưới chi nhánh mới
    await datChiNhanh(x, 'CN01');
    const K3 = `h2e2e-ghi3-${Date.now()}`;
    await x.hoan('**/api/v1/auth/refresh');
    await x.ev(() => localStorage.setItem('ketoan.token', 've-khong-con-hieu-luc')); // máy chủ thật từ chối vé này (401) như vé hết hạn
    const choLamMoi = x.p.waitForRequest('**/api/v1/auth/refresh', { timeout: 8000 }).catch(() => null); // nuot-loi: không đi đường làm mới vé — ca ghi BỎ QUA bên dưới
    await x.ev(async (k) => { const m = await window.__h2mod(); window.__h2.w3 = window.__h2kq(m.api.api.post('/api/v1/partners', { code: k.ma, name: 'Khách làm mới vé', kind: 'customer' }, { idempotencyKey: k.k })); }, { k: K3, ma: MA.lamMoi });
    await choLamMoi; await ngu(200); await datChiNhanh(x, 'CN02'); // đổi đúng lúc vé đang được làm mới (401 đã về)
    const w3 = await x.ev(() => window.__h2.w3); await ngu(800);
    const gui3 = x.yeuCau.filter((q) => q.h['idempotency-key'] === K3);
    if (!x.yeuCau.some((q) => q.url.includes('/api/v1/auth/refresh'))) dat('H2-E2E-04g', 'Đang làm mới vé thì đổi chi nhánh: không gửi lại dưới chi nhánh mới', 'skip', 'app không đi đường làm mới vé (phiên cũ)');
    else dat('H2-E2E-04g', 'Đang làm mới vé (sau 401) thì đổi chi nhánh: không gửi lại lệnh ghi dưới chi nhánh mới, người gọi nhận AbortError, máy chủ không có bản ghi', gui3.length === 1 && !w3.ok && w3.name === 'AbortError' && !(await coKhach(A, MA.lamMoi)), `gửi: ${gui3.map((q) => q.h['x-chi-nhanh']).join(',')} · ${JSON.stringify(w3).slice(0, 120)}`);
    await x.p.unroute('**/api/v1/auth/refresh');
    dat('H2-E2E-04f', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
  },
  // (5) Người gọi tự truyền tín hiệu huỷ
  async function ca5() {
    const x = await mo(); await x.dangNhap('A'); await ganTrang(x); await datChiNhanh(x, 'CN01');
    await x.hoan('**/api/v1/partners?h2=goi*');
    await x.ev(async () => { const m = await window.__h2mod(); const ac = new AbortController(); window.__h2.ac = ac; window.__h2.a = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'goi1' }, ac.signal)); window.__h2.b = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'goi2' })); });
    await ngu(300); const t0 = Date.now(); await x.ev(() => window.__h2.ac.abort());
    const a = await x.ev(() => window.__h2.a), ta = Date.now() - t0, b = await x.ev(() => window.__h2.b);
    dat('H2-E2E-05a', 'Người gọi huỷ: yêu cầu của người đó dừng ngay (AbortError, không chờ câu trả lời)', !a.ok && a.name === 'AbortError' && ta < HOAN, `${JSON.stringify(a)} ${ta}ms`);
    dat('H2-E2E-05b', 'Huỷ của một người gọi không cắt yêu cầu khác của cùng ngữ cảnh', b.ok, JSON.stringify(b).slice(0, 100));
    await x.ev(async () => { const m = await window.__h2mod(); const ac = new AbortController(); window.__h2.c = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'goi3' }, ac.signal)); });
    await ngu(300); await datChiNhanh(x, 'CN02'); const c = await x.ev(() => window.__h2.c);
    dat('H2-E2E-05c', 'Có tín hiệu người gọi (chưa huỷ) mà đổi chi nhánh: vẫn bị cắt', !c.ok && c.name === 'AbortError', JSON.stringify(c));
    dat('H2-E2E-05d', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
  },
  // (6) Trình duyệt thiếu AbortSignal.any
  async function ca6() {
    const x = await mo({ initScript: () => { try { delete AbortSignal.any; } catch { /* nuot-loi */ } if (typeof AbortSignal.any === 'function') Object.defineProperty(AbortSignal, 'any', { value: undefined, configurable: true }); } });
    await x.dangNhap('A'); await ganTrang(x);
    const khong = await x.ev(() => typeof AbortSignal.any);
    dat('H2-E2E-06a', 'Giả lập trình duyệt thiếu AbortSignal.any: app vẫn đăng nhập, vẽ được màn', khong === 'undefined' && (await x.p.locator('.tk-avatar').count()) > 0, khong);
    await datChiNhanh(x, 'CN01');
    await x.hoan('**/api/v1/partners?h2=any*');
    await x.ev(async () => { const m = await window.__h2mod(); window.__h2.k = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'any1' })); const ac = new AbortController(); window.__h2.ac = ac; window.__h2.g = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'any2' }, ac.signal)); });
    await ngu(400); await datChiNhanh(x, 'CN02');
    const k = await x.ev(() => window.__h2.k), g = await x.ev(() => window.__h2.g);
    dat('H2-E2E-06b', 'Thiếu AbortSignal.any, không có tín hiệu người gọi: đổi chi nhánh vẫn cắt', !k.ok && k.name === 'AbortError', JSON.stringify(k));
    dat('H2-E2E-06c', 'Thiếu AbortSignal.any, CÓ tín hiệu người gọi (như react-query): đổi chi nhánh vẫn cắt, câu trả lời cũ không tới', !g.ok && g.name === 'AbortError', JSON.stringify(g));
    await x.hoan('**/api/v1/partners?h2=any3*');
    await x.ev(async () => { const m = await window.__h2mod(); const ac = new AbortController(); window.__h2.ac3 = ac; window.__h2.g3 = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'any3' }, ac.signal)); });
    await ngu(300); await x.ev(() => window.__h2.ac3.abort()); const g3 = await x.ev(() => window.__h2.g3);
    dat('H2-E2E-06d', 'Thiếu AbortSignal.any: người gọi tự huỷ vẫn dừng được', !g3.ok && g3.name === 'AbortError', JSON.stringify(g3));
    await x.p.goto(WEB + '/danh-muc/khach-hang'); await x.p.getByText('KHRIENGA').first().waitFor().catch(() => undefined);
    dat('H2-E2E-06e', 'Thiếu AbortSignal.any: màn danh mục vẫn tải dữ liệu', (await x.p.locator('body').innerText()).includes('KHRIENGA'));
    dat('H2-E2E-06f', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
  },
  // (7) Cờ tắt — quay về đường cũ
  async function ca7() {
    const x = await mo({ initScript: () => { localStorage.setItem('ketoan.tat-phien-lam-viec', '1'); } });
    await x.dangNhap('A'); await ganTrang(x);
    const tin = await x.ev(async () => { const m = await window.__h2mod(); return { bat: m.phien.phienLamViecBat(), tin: m.phien.tinHieuPhien() === undefined }; });
    dat('H2-E2E-07a', 'Cờ máy (localStorage) tắt: không có phiên, không tín hiệu phiên', !tin.bat && tin.tin, JSON.stringify(tin));
    dat('H2-E2E-07b', 'Cờ tắt: phiên lõi không gọi /api/v1/workspace (màn Bàn làm việc tự gọi qua lib/api.ts không tính)', !x.goiPhienLoi.length, x.goiPhienLoi.length);
    await datChiNhanh(x, 'CN01'); await x.hoan('**/api/v1/partners?h2=tat*');
    await x.ev(async () => { const m = await window.__h2mod(); window.__h2.t = window.__h2kq(m.api.api.get('/api/v1/partners', { h2: 'tat' })); });
    await ngu(400); await datChiNhanh(x, 'CN02'); const t = await x.ev(() => window.__h2.t);
    dat('H2-E2E-07c', 'Cờ tắt: đổi chi nhánh không cắt yêu cầu (hành vi như trước H2)', t.ok, JSON.stringify(t).slice(0, 100));
    await x.p.goto(WEB + '/danh-muc/khach-hang'); await x.p.getByText('KHRIENGA').first().waitFor().catch(() => undefined);
    dat('H2-E2E-07d', 'Cờ tắt: màn danh mục chạy bình thường', (await x.p.locator('body').innerText()).includes('KHRIENGA'));
    dat('H2-E2E-07e', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
    const y = await mo(); await y.dangNhap('A'); await ganTrang(y);
    const bat = await y.ev(async () => { const m = await window.__h2mod(); return m.phien.tinHieuPhien() !== undefined; });
    dat('H2-E2E-07f', 'Bỏ cờ (máy khác / tải lại không cờ): phiên bật lại, phiên lõi gọi /api/v1/workspace', bat && y.goiPhienLoi.length > 0, y.goiPhienLoi.length); await dong(y);
    if (!WEB_TAT) { dat('H2-E2E-07g', 'Cờ lúc dựng VITE_TAT_PHIEN_LAM_VIEC=1', 'skip', 'không truyền web url cờ tắt'); return; }
    const z = await mo({ web: WEB_TAT }); await z.dangNhap('A'); await ganTrang(z);
    const tz = await z.ev(async () => { const m = await window.__h2mod(); return { bat: m.phien.phienLamViecBat(), tin: m.phien.tinHieuPhien() === undefined }; });
    dat('H2-E2E-07g', 'Cờ lúc dựng VITE_TAT_PHIEN_LAM_VIEC=1: không phiên, không gọi /api/v1/workspace, app chạy', !tz.bat && tz.tin && !z.goiPhienLoi.length && !z.loiJS.length, JSON.stringify(tz)); await dong(z);
  },
  // (8) Quyền bị thu hồi khi đang mở màn ghi (WS-HK-02)
  async function ca8(A) {
    const x = await mo(); await x.dangNhap('C');
    await x.p.goto(WEB + '/danh-muc/khach-hang'); await x.p.getByText('KHRIENGA').first().waitFor().catch(() => undefined); await ganTrang(x);
    const truoc = await x.ev(async (ma) => { const m = await window.__h2mod(); return window.__h2kq(m.api.api.post('/api/v1/partners', { code: ma, name: 'Khách trước thu hồi', kind: 'customer' })); }, `KHTT${LUOT}`);
    dat('H2-E2E-08-', 'Trước khi thu hồi: C (kế toán trưởng) ghi được — để chắc lần từ chối sau là do thu hồi', truoc.ok, JSON.stringify(truoc).slice(0, 120));
    const ds = (await goi('GET', '/api/v1/users', A)).b?.data ?? [], c = ds.find((u) => u.email === NGUOI.C[0]);
    const ha = await goi('PATCH', `/api/v1/users/${c?.id}`, A, { role: 'viewer' });
    try {
    const w = await x.ev(async (ma) => { const m = await window.__h2mod(); return window.__h2kq(m.api.api.post('/api/v1/partners', { code: ma, name: 'Khách sau thu hồi', kind: 'customer' })); }, MA.thuHoi);
    dat('H2-E2E-08a', 'Thu hồi quyền (đổi vai về chỉ xem) khi màn đang mở: lệnh ghi kế tiếp bị máy chủ từ chối', ha.s < 300 && !w.ok && !(await coKhach(A, MA.thuHoi)), `${ha.s} ${JSON.stringify(w).slice(0, 160)}`);
    } finally { await goi('PATCH', `/api/v1/users/${c?.id}`, A, { role: 'chief_accountant' }); }
    dat('H2-E2E-08b', 'Không lỗi JavaScript', !x.loiJS.length, x.loiJS.join('; ')); await dong(x);
  },
];

const A = await dungDuLieu();
for (const [i, v] of viec.entries()) { try { await v(A); } catch (e) { dat(`LOI-${i + 1}`, `Ca ${i + 1} dừng giữa chừng`, false, String(e.message).split('\n').slice(0, 3).join(' ')); } }
await br.close();
const hong = kq.filter((r) => r.ok === false), bo = kq.filter((r) => r.ok === 'skip'), o = (s) => String(s).replace(/\|/g, '/').replace(/\n/g, ' ');
fs.writeFileSync(path.join(DAY, 'ket-qua-h2-phien-that.md'), `# Kết quả kiểm thật H2-1 + H2-2 (phiên làm việc)\n\nChạy lúc ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC bằng \`kiem-h2-phien-that.mjs\`: app web thật + API thật trên CSDL test, dữ liệu giả. ${kq.length - hong.length - bo.length} đạt · ${hong.length} không đạt · ${bo.length} bỏ qua (bỏ qua không phải đạt).\n\n| Mã | Phép kiểm | Kết quả |\n|---|---|---|\n${kq.map((r) => `| ${r.ma} | ${o(r.ten)} | ${r.ok === 'skip' ? 'BỎ QUA: ' + o(r.chi) : r.ok ? 'Đạt' : 'KHÔNG ĐẠT: ' + o(r.chi)} |`).join('\n')}\n`);
console.log(`${kq.length - hong.length - bo.length}/${kq.length} đạt, ${bo.length} bỏ qua`); process.exitCode = hong.length ? 1 : 0;
