// Đo hành vi THẬT của vùng thẻ (TabWorkspace) và thanh phiếu dở (WindowDock) trong apps/web. Không ghi tệp nào vào apps/web, không gọi API.
// Hai thành phần trên là mã thật; chỉ các màn nghiệp vụ (../pages) được thay bằng 25 màn thử, màn /thu-0 mở một phiếu đang nhập dở.
// node do-phieu-do.mjs <node_modules có playwright>     (cần npm install ở gốc repo)
// [2026-12-21 04:07 PM Võ Hoàng] BL-26 — vùng thẻ hỏi ghế đang ngồi (react-query + người đăng nhập): phần đo thẻ dựng QueryClientProvider + AuthProvider như ứng dụng; fetch giả ngay trong trang — /auth/me trả đúng người đo, API khác 404 (không khoá thẻ nào), vẫn không gọi máy chủ (đóng góp)
// [2026-12-21 01:48 PM Võ Hoàng] BL-21 — sau BL-20 thẻ và phiếu dở theo người đăng nhập: phần đo thẻ đặt người đăng nhập (datChuMay), đọc khoá theo người; thẻ thứ 21 ghi có hỏi không, rồi chọn đóng một thẻ và đo lại (đóng góp)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const DAY = path.dirname(fileURLToPath(import.meta.url)), WEB = path.join(DAY, '../../../../apps/web');
const { chromium } = createRequire(path.resolve(process.argv[2]) + '/')('playwright');
const { createServer } = await import(pathToFileURL(path.join(fs.existsSync(path.join(WEB, 'node_modules/vite')) ? WEB : path.join(WEB, '../..'), 'node_modules/vite/dist/node/index.js')).href);
const MAN = `import { Route } from 'react-router-dom'; import { useDockWindow } from '@/layout/WindowDock';
function Phieu() { const { headRef } = useDockWindow(() => {}, true, 'mh:x', { kind: 'mh', draft: () => ({ tien: 1 }) }); return <div ref={headRef as never}>Phiếu đang nhập dở</div>; }
export const pageRoutes = <>{Array.from({ length: 25 }, (_, i) => <Route key={i} path={'/thu-' + i} element={i ? <p>màn {i}</p> : <Phieu />} />)}<Route path="/" element={<p>tổng quan</p>} /><Route path="*" element={<p>không có</p>} /></>;`;
const DO = `import { createRoot } from 'react-dom/client'; import { MemoryRouter, useNavigate } from 'react-router-dom';
import { WindowDock } from '@/layout/WindowDock'; import { TabWorkspace } from '@/layout/TabWorkspace'; import { AuthProvider, datChuMay } from '@/lib/auth'; import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const cho = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), K = 'ketoan.hop-thoai.v1', CHU = 't-do:u-do', g = window as never as Record<string, unknown>;
const con = () => (JSON.parse(localStorage.getItem(K + ':' + CHU) ?? '[]') as { key: string }[]).filter((x) => x.key === 'mh:x').length;
const the = () => (JSON.parse(localStorage.getItem('ketoan.tabs:' + CHU) ?? '[]') as { pathname: string }[]).map((t) => t.pathname);
let di: (p: string) => void; function Di() { di = useNavigate(); return null; }
void (async () => {
  const kq: Record<string, unknown> = {}, a = document.getElementById('a')!;
  localStorage.setItem(K, JSON.stringify([{ key: 'mh:1', kind: 'mh', tab: '/thu-1', label: 'Phiếu của người A', dirty: true, minimized: true, draft: { tien: 1 }, at: 1 }]));
  let r = createRoot(a); r.render(<MemoryRouter><WindowDock /></MemoryRouter>); await cho(500);
  kq.nguoiSauThayPhieuNguoiTruoc = a.textContent!.includes('Phiếu của người A'); r.unmount(); localStorage.clear(); sessionStorage.clear();
  const traVe = (ok: boolean, data: unknown) => new Response(JSON.stringify(ok ? { ok: true, data } : { ok: false, error: { code: 'NOT_FOUND', message: 'đo' } }), { status: ok ? 200 : 404, headers: { 'content-type': 'application/json' } });
  window.fetch = async (u: RequestInfo | URL) => (String(u).includes('/api/v1/auth/me') ? traVe(true, { id: 'u-do', email: 'do@may.local', fullName: 'Người đo', role: 'viewer', tenant: { id: 't-do', code: 'DO', name: 'Đo' }, permissions: [] }) : traVe(false, null));
  localStorage.setItem('ketoan.token', 'do');
  datChuMay(CHU); r = createRoot(a); r.render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AuthProvider><MemoryRouter initialEntries={['/thu-0']}><Di /><TabWorkspace menu={[]} /><WindowDock /></MemoryRouter></AuthProvider></QueryClientProvider>); await cho(900);
  for (let i = 1; i < 20; i++) { di('/thu-' + i); await cho(60); } await cho(600);
  kq.du20The = { soThe: the().length, conTheDau: the().includes('/thu-0'), phieuDoCon: con() };
  di('/thu-20'); await cho(900);
  kq.moThe21 = { hoi: Boolean(document.querySelector('[role=radiogroup]')), soThe: the().length, conTheDau: the().includes('/thu-0'), phieuDoCon: con() };
  const chon = [...document.querySelectorAll<HTMLInputElement>('[role=radiogroup] input')][1]; chon?.click(); await cho(200);
  (document.querySelector('.modal .btn-primary') as HTMLButtonElement | null)?.click(); await cho(900);
  kq.chonDongThe2 = { soThe: the().length, conTheDau: the().includes('/thu-0'), coThe21: the().includes('/thu-20'), phieuDoCon: con() };
  g.KQ = kq;
})();`;
const AO = { '/src/zz-man.tsx': MAN, '/src/zz-do.tsx': DO }, R = (p) => path.join(WEB, p).replace(/\\/g, '/');
const sv = await createServer({ root: WEB, logLevel: 'silent', server: { port: 5299, strictPort: true, host: '127.0.0.1' }, plugins: [{
  name: 'do-phieu-do', enforce: 'pre',
  resolveId(id, tu) { if (AO[id]) return R(id); if (id === '../pages' && /layout\/TabWorkspace\.tsx/.test((tu ?? '').replace(/\\/g, '/'))) return R('/src/zz-man.tsx'); },
  load(id) { const k = Object.keys(AO).find((x) => id.split('?')[0] === R(x)); return k ? AO[k] : null; },
  configureServer(s) { s.middlewares.use('/zz-do.html', async (_q, res) => { res.setHeader('content-type', 'text/html'); res.end(await s.transformIndexHtml('/zz-do.html', '<!doctype html><meta charset="utf-8"><div id="a"></div><script type="module" src="/src/zz-do.tsx"></script>')); }); },
}] });
await sv.listen();
const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', (e) => console.error('LỖI TRANG', e.message.slice(0, 300)));
try {
  for (let i = 0; i < 4; i++) { try { await p.goto('http://127.0.0.1:5299/zz-do.html'); await p.waitForFunction('window.KQ', null, { timeout: 20000 }); break; } catch (e) { if (i === 3) throw e; } }
  console.log(JSON.stringify(await p.evaluate('window.KQ'), null, 1));
} finally { await b.close(); await sv.close(); }
