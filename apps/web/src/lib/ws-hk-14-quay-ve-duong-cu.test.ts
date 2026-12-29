// [2026-12-23 11:05 AM Võ Hoàng] WS-HK — WS-HK-14 phần lane 2: quay về đường cũ (cờ tắt phiên làm việc H2) trên cùng bộ dữ liệu; phiếu dở, thẻ không mất khi bật / tắt cờ và khi đổi ngữ cảnh (đóng góp)
/**
 * WS-HK-14 (tài liệu đề xuất "Workspace Core First", chưa trên main — mã theo dõi, không phải mã UAT): quay về từng lát, đọc lại cùng
 * bộ dữ liệu ⇒ đường cũ chạy, không mất phiếu dở, thẻ, quyền hay dữ liệu nguồn. Lát được thử ở đây: H2-1 + H2-2 (`phien-lam-viec.ts`).
 *
 * Dùng mã thật của app: chủ máy (`auth.tsx`), chi nhánh đang làm (`workBranch.ts`), thanh phiếu dở (`layout/WindowDock.tsx`), thẻ
 * (`layout/TabWorkspace.tsx`), cửa phiếu dở trên máy chủ (`phieu-do-may-chu.ts` → `api.ts`). Chỉ giả: bộ nhớ trình duyệt, `fetch`
 * (máy chủ app) và đường gửi của phiên lõi. Ca cần máy chủ thật (quyền, dữ liệu nguồn trên CSDL) không nằm ở đây — xem
 * `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/ws-hk-lane-2-nghiem-thu.md`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Bộ nhớ trình duyệt, cửa sổ, fetch giả (môi trường test là node) — đặt trước khi nạp mô-đun, vì auth dọn khoá cũ ngay lúc nạp.
const { kho, mayChu } = vi.hoisted(() => {
  const tao = () => {
    const m = new Map<string, string>();
    return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) };
  };
  const kho = { local: tao(), session: tao() };
  const g = globalThis as Record<string, unknown>;
  g.localStorage = kho.local;
  g.sessionStorage = kho.session;
  const win: Record<string, unknown> = {
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true,
    location: { pathname: '/', origin: 'http://may-thu.local' },
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (h: ReturnType<typeof setTimeout>) => clearTimeout(h),
  };
  win.parent = win;
  g.window = win;
  g.document = { addEventListener: () => undefined, visibilityState: 'visible', body: { classList: { toggle: () => undefined, remove: () => undefined } } };
  /** Máy chủ app giả: mỗi lần gọi ghi lại; `treo` = giữ câu trả lời tới khi test cho về (hoặc yêu cầu bị huỷ). */
  const mayChu = {
    goi: [] as { method: string; path: string; signal: AbortSignal | undefined; body: unknown }[],
    treo: false,
    choVe: [] as (() => void)[],
  };
  g.fetch = (url: string, init: { method?: string; signal?: AbortSignal; body?: string } = {}) => {
    const path = String(url);
    mayChu.goi.push({ method: init.method ?? 'GET', path, signal: init.signal, body: init.body ? JSON.parse(init.body) : undefined });
    const tra = () => {
      const data = path.startsWith('/api/v1/me/drafts')
        ? { id: 'd-1', docType: 'stock_transfer', docRef: null, title: 'x', baseRev: null, branchId: null, warehouseId: null, version: 1, status: 'draft', handoverTo: null, handedFrom: null, updatedAt: '2026-12-23T03:00:00Z', payload: {} }
        : {};
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ ok: true, data }) };
    };
    if (!mayChu.treo) return Promise.resolve(tra());
    return new Promise((ok, loi) => {
      init.signal?.addEventListener('abort', () => loi(init.signal?.reason ?? new Error('AbortError')));
      mayChu.choVe.push(() => ok(tra()));
    });
  };
  return { kho, mayChu };
});

import { QueryClient, QueryObserver } from '@tanstack/react-query';
import type { WorkspaceTransport } from '@bizcity/web-shell/workspace-model';
import { chuCua, chuMay, datChuMay, theoDoiChuMay } from './auth';
import { workBranch } from './workBranch';
import { KHOA_TAT_PHIEN, phienLamViecBat, taoPhienLamViec, tinHieuChoYeuCau, type PhienLamViec } from './phien-lam-viec';
import { datGiu, dayHetPhieuDo, layGiu } from '@/layout/WindowDock';
import { loadTabs, luuThe } from '@/layout/TabWorkspace';

const AN = chuCua({ id: 'u-an', tenant: { id: 't-1', code: 'DV1', name: 'Đơn vị 1' } });
const MAN = '/kho/chuyen-kho';
const PHIEU = { key: 'ck:1', kind: 'chuyen-kho', tab: MAN, label: 'Phiếu chuyển dở', dirty: true, minimized: true, draft: { ghiChu: 'chuyển 5 thùng' }, at: 1 };

/** Bộ dữ liệu dùng chung cho mọi lượt chạy: tồn theo chi nhánh như máy chủ trả. */
const BO_DU_LIEU: Record<string, string> = { CN01: 'ton-CN01-v1', CN02: 'ton-CN02-v1' };

/** Đường gửi của phiên lõi: ghi lại action đã gọi (phiên chỉ được đọc `core.workspace.*`, không ghi gì). */
function duongGuiLoi() {
  const actions: string[] = [];
  const transport: WorkspaceTransport = async (action) => {
    actions.push(action);
    return { seats: [], current: null, issue: 'no_seat', desk: null, context: { contextId: 'c1', seatEndsAt: null, asOf: '2026-12-23T03:00:00Z' } };
  };
  return { transport, actions };
}

let gheDangChon = '';
const nguon = { chu: chuMay, theoDoiChu: theoDoiChuMay, chiNhanh: () => workBranch.get(), theoDoiChiNhanh: (f: () => void) => workBranch.subscribe(f), ghe: () => gheDangChon };
const cho = (ms = 0) => new Promise((r) => setTimeout(r, ms));

let phien: PhienLamViec | null = null;
beforeEach(() => {
  datChuMay(null);
  kho.local.m.clear();
  kho.session.m.clear();
  mayChu.goi.length = 0;
  mayChu.choVe.length = 0;
  mayChu.treo = false;
  gheDangChon = '';
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => { phien?.dung(); phien = null; vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** Vào làm: An đăng nhập ở CN01 (như AppLayout đặt khung chi nhánh theo người). */
async function anVaoCN01() {
  datChuMay(AN);
  workBranch.setScope(AN);
  workBranch.set('CN01');
  await cho();
}

/**
 * Một lượt đọc trên bộ dữ liệu: màn tồn kho đọc theo chi nhánh đang làm qua `tinHieuChoYeuCau` như `api.ts`, khoá có chi nhánh như
 * các màn đang làm trên đường cũ (màn khoá thiếu chi nhánh là lỗ hổng P1 mà H2-2 vá — ca đó ở `h2-phien-lam-viec.test.ts`).
 */
async function luotDoc(qc: QueryClient) {
  const doc = async () => {
    const cn = workBranch.get();
    const obs = new QueryObserver<string>(qc, {
      queryKey: ['ws-hk-14', 'ton', cn],
      queryFn: async ({ signal }) => { tinHieuChoYeuCau('/api/v1/kho/ton', signal); return BO_DU_LIEU[cn] ?? 'khong-co'; },
      retry: false,
    });
    const bo = obs.subscribe(() => undefined);
    await cho(); await cho();
    const v = obs.getCurrentResult().data;
    bo();
    return v;
  };
  const truoc = await doc();
  workBranch.set('CN02');
  await cho();
  const sau = await doc();
  return { truoc, sau };
}

describe('WS-HK-14 — cờ tắt phiên làm việc (lát H2-1 + H2-2)', () => {
  it('WS-HK-14 cờ đọc đúng hai nơi: mặc định bật; khoá máy "1" hoặc VITE_TAT_PHIEN_LAM_VIEC=1 thì tắt; giá trị khác không tắt', () => {
    expect(phienLamViecBat()).toBe(true);
    localStorage.setItem(KHOA_TAT_PHIEN, '0');
    expect(phienLamViecBat()).toBe(true);
    localStorage.setItem(KHOA_TAT_PHIEN, '1');
    expect(phienLamViecBat()).toBe(false);
    localStorage.removeItem(KHOA_TAT_PHIEN);
    vi.stubEnv('VITE_TAT_PHIEN_LAM_VIEC', '1');
    expect(phienLamViecBat()).toBe(false);
    vi.stubEnv('VITE_TAT_PHIEN_LAM_VIEC', 'true');
    expect(phienLamViecBat()).toBe(true);
  });

  it('WS-HK-14 đặt khoá máy rồi tạo phiên (như tải lại trang) ⇒ không tạo phiên, không gọi lõi, yêu cầu giữ đúng tín hiệu của người gọi', async () => {
    localStorage.setItem(KHOA_TAT_PHIEN, '1');
    const loi = duongGuiLoi();
    phien = taoPhienLamViec({ transport: loi.transport, queryClient: new QueryClient(), nguon });
    await anVaoCN01();
    expect(phien).toBeNull();
    expect(loi.actions).toEqual([]);
    const rieng = new AbortController();
    expect(tinHieuChoYeuCau('/api/v1/kho/ton', rieng.signal)).toBe(rieng.signal);
  });

  it('WS-HK-14 đọc lại cùng bộ dữ liệu: cờ bật và cờ tắt cho cùng kết quả theo chi nhánh (CN01 rồi CN02)', async () => {
    const ketQua: Record<'bat' | 'tat', { truoc: unknown; sau: unknown }> = { bat: { truoc: null, sau: null }, tat: { truoc: null, sau: null } };
    for (const che of ['bat', 'tat'] as const) {
      datChuMay(null);
      kho.local.m.clear();
      const loi = duongGuiLoi(), qc = new QueryClient();
      phien = taoPhienLamViec({ transport: loi.transport, queryClient: qc, nguon, bat: che === 'bat' });
      await anVaoCN01();
      ketQua[che] = await luotDoc(qc);
      phien?.dung(); phien = null;
    }
    expect(ketQua.bat).toEqual({ truoc: 'ton-CN01-v1', sau: 'ton-CN02-v1' });
    expect(ketQua.tat).toEqual({ truoc: 'ton-CN01-v1', sau: 'ton-CN02-v1' });
  });
});

describe('WS-HK-14 — không mất phiếu dở, thẻ khi bật / tắt cờ và khi đổi ngữ cảnh', () => {
  it('WS-HK-14 cờ bật, đổi chi nhánh, đổi ghế, rồi tắt cờ (gỡ phiên) ⇒ thẻ và phiếu dở trên máy còn nguyên; phiên không gọi core.draft.*', async () => {
    const loi = duongGuiLoi();
    phien = taoPhienLamViec({ transport: loi.transport, queryClient: new QueryClient(), nguon, bat: true });
    await anVaoCN01();
    luuThe([{ pathname: MAN, search: '' }]);
    datGiu(PHIEU);
    const banTruoc = { the: kho.local.getItem(`ketoan.tabs:${AN}`), phieu: kho.local.getItem(`ketoan.hop-thoai.v1:${AN}`) };
    expect(banTruoc.phieu).toContain('chuyển 5 thùng');

    workBranch.set('CN02');
    gheDangChon = 'g-ke-toan@CN02';
    phien!.xet();
    await cho();
    phien!.dung(); phien = null; // quay về đường cũ
    phien = taoPhienLamViec({ transport: loi.transport, queryClient: new QueryClient(), nguon, bat: false });
    expect(phien).toBeNull();

    expect(kho.local.getItem(`ketoan.tabs:${AN}`)).toBe(banTruoc.the);
    expect(loadTabs().map((t) => t.pathname)).toEqual([MAN]);
    expect(layGiu('chuyen-kho', MAN).map((x) => x.draft)).toEqual([{ ghiChu: 'chuyển 5 thùng' }]);
    // Phiên chỉ đọc khung bàn của lõi; không bỏ, không bàn giao, không ghi phiếu dở nào.
    expect(loi.actions.length).toBeGreaterThan(0);
    expect(loi.actions.every((a) => a === 'core.workspace.open')).toBe(true);
    expect(mayChu.goi.filter((g) => g.method === 'DELETE')).toEqual([]);
  });

  it('WS-HK-14 cờ bật: đổi chi nhánh lúc đang đẩy phiếu dở lên máy chủ ⇒ lần đẩy bị cắt nhưng phiếu còn trên máy, lần đẩy sau (đăng xuất) lên đủ', async () => {
    const loi = duongGuiLoi();
    phien = taoPhienLamViec({ transport: loi.transport, queryClient: new QueryClient(), nguon, bat: true });
    await anVaoCN01();
    datGiu(PHIEU);
    mayChu.treo = true;
    const day1 = dayHetPhieuDo();
    await cho();
    const put1 = mayChu.goi.find((g) => g.method === 'PUT' && g.path === '/api/v1/me/drafts');
    expect(put1?.signal?.aborted).toBe(false);
    workBranch.set('CN02'); // phiên xoá ngữ cảnh cũ ⇒ cắt mọi yêu cầu của app đang chạy, kể cả lần đẩy phiếu dở
    await day1;
    expect(put1?.signal?.aborted).toBe(true);
    expect(layGiu('chuyen-kho', MAN).map((x) => x.draft)).toEqual([{ ghiChu: 'chuyển 5 thùng' }]);
    expect(layGiu('chuyen-kho', MAN)[0]?.may?.daLen).not.toBe(true);

    mayChu.treo = false;
    await dayHetPhieuDo(); // đăng xuất chạy bước này trước khi dọn máy (BL-24, UAT70)
    const put2 = mayChu.goi.filter((g) => g.method === 'PUT' && g.path === '/api/v1/me/drafts').at(-1);
    expect(put2).not.toBe(put1);
    expect((put2?.body as { payload?: { draft?: unknown } })?.payload?.draft).toEqual({ ghiChu: 'chuyển 5 thùng' });
    expect(layGiu('chuyen-kho', MAN)[0]?.may?.daLen).toBe(true);
  });
});
