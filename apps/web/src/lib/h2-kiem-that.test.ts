// [2026-12-23 10:46 PM Võ Hoàng] H2 — hai lỗi tìm thấy khi kiểm thật H2-1 + H2-2 trên trình duyệt (H2-E2E-06c, H2-E2E-04g): test tái hiện trước khi sửa (đóng góp)
/**
 * Hai lỗ của lát H2-1 + H2-2 thấy khi bấm thật app nối API thật (`docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bang-chung/kiem-h2-phien-that.mjs`):
 *
 * - H2-E2E-06c: trình duyệt thiếu `AbortSignal.any` (Safari < 17.4, Chrome < 116) mà người gọi có tín hiệu riêng (react-query luôn truyền) ⇒
 *   `tinHieuChoYeuCau` trả nguyên tín hiệu người gọi, đổi người / chi nhánh / ghế không cắt yêu cầu, câu trả lời cũ về tới tay người gọi.
 * - H2-E2E-04g: máy chủ trả 401 (vé hết hạn) ⇒ `api.ts` làm mới vé rồi GỬI LẠI cùng khoá chống gửi lặp; đổi ngữ cảnh lúc đang làm mới thì
 *   lần gửi lại đi dưới chi nhánh / ghế mới (header `x-chi-nhanh` mới). Luật: huỷ mạng không mặc nhiên huỷ ghi đã tới máy chủ, nhưng không
 *   được gửi lại dưới ghế mới.
 *
 * Chỉ giả: bộ nhớ trình duyệt, cửa sổ, `fetch` (máy chủ app) và đường gửi của phiên lõi — môi trường test là node.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const { mayChu } = vi.hoisted(() => {
  const m = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  g.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k) };
  g.sessionStorage = g.localStorage;
  const win: Record<string, unknown> = {
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true, isSecureContext: true,
    location: { pathname: '/', origin: 'http://may-thu.local', search: '', hash: '' },
  };
  win.parent = win;
  g.window = win;
  /** Máy chủ app giả: vé `ve-cu` bị từ chối (401); làm mới vé treo tới khi test cho về. */
  const mayChu = {
    goi: [] as { method: string; path: string; h: Record<string, string> }[],
    choLamMoi: null as null | (() => void),
  };
  g.fetch = (url: string, init: { method?: string; headers?: Record<string, string>; signal?: AbortSignal } = {}) => {
    const path = String(url), h = init.headers ?? {};
    mayChu.goi.push({ method: init.method ?? 'GET', path, h });
    const json = (status: number, body: unknown) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => body });
    if (path === '/api/v1/auth/refresh') return new Promise((ok) => { mayChu.choLamMoi = () => ok(json(200, { ok: true, data: { accessToken: 've-moi' } })); });
    if (h.authorization === 'Bearer ve-cu') return Promise.resolve(json(401, { ok: false, error: { code: 'UNAUTHORIZED', message: 'Vé hết hạn' } }));
    return Promise.resolve(json(201, { ok: true, data: { id: '1' } }));
  };
  return { mayChu };
});

import { QueryClient } from '@tanstack/react-query';
import type { WorkspaceTransport } from '@bizcity/web-shell/workspace-model';
import { api, tokenStore } from './api';
import { taoPhienLamViec, thaTinHieu, tinHieuChoYeuCau, type NguonNguCanh, type PhienLamViec } from './phien-lam-viec';
import { workBranch } from './workBranch';

const cho = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const transport: WorkspaceTransport = async () => ({ seats: [], current: null, issue: 'no_seat', desk: null, context: { contextId: 'c1', seatEndsAt: null, asOf: '2026-12-23T03:00:00Z' } });

/** Ngữ cảnh: người cố định, chi nhánh lấy từ `workBranch` thật (header `x-chi-nhanh` của api.ts đọc cùng chỗ). */
const nguon: NguonNguCanh = {
  chu: () => 't1:A', theoDoiChu: () => () => undefined,
  chiNhanh: () => workBranch.get(), theoDoiChiNhanh: (f) => workBranch.subscribe(f),
  ghe: () => '',
};

let phien: PhienLamViec | null = null;
const anyGoc = AbortSignal.any;
afterEach(() => {
  phien?.dung(); phien = null;
  Object.defineProperty(AbortSignal, 'any', { value: anyGoc, configurable: true, writable: true });
});

describe('H2-E2E-06c — trình duyệt thiếu AbortSignal.any', () => {
  it('có tín hiệu người gọi: đổi ngữ cảnh vẫn cắt yêu cầu; người gọi tự huỷ vẫn cắt', async () => {
    Object.defineProperty(AbortSignal, 'any', { value: undefined, configurable: true, writable: true });
    const nguonCn = { ...nguon, chiNhanh: () => cn, theoDoiChiNhanh: (f: () => void) => { nghe = f; return () => undefined; } };
    let cn = 'CN01', nghe = () => undefined as void;
    phien = taoPhienLamViec({ transport, queryClient: new QueryClient(), nguon: nguonCn, bat: true });
    await cho();
    const cuaNguoiGoi = new AbortController();
    const s = tinHieuChoYeuCau('/api/v1/partners', cuaNguoiGoi.signal)!;
    expect(s.aborted).toBe(false);
    cn = 'CN02'; nghe();
    expect(s.aborted).toBe(true); // lỗi cũ: trả nguyên tín hiệu người gọi ⇒ không cắt

    const ac2 = new AbortController();
    const s2 = tinHieuChoYeuCau('/api/v1/partners', ac2.signal)!;
    ac2.abort();
    expect(s2.aborted).toBe(true);

    // Yêu cầu xong ⇒ gỡ người nghe khỏi tín hiệu phiên (không tích người nghe theo số yêu cầu)
    const s3 = tinHieuChoYeuCau('/api/v1/partners', new AbortController().signal)!;
    thaTinHieu(s3);
    cn = 'CN03'; nghe();
    expect(s3.aborted).toBe(false);
  });
});

describe('H2-E2E-04g — làm mới vé rồi gửi lại: không gửi dưới ngữ cảnh mới', () => {
  it('401 → đang làm mới vé thì đổi chi nhánh ⇒ không gửi lại lệnh ghi, người gọi nhận AbortError', async () => {
    workBranch.setScope('t1:A'); await cho();
    workBranch.set('CN01'); await cho();
    phien = taoPhienLamViec({ transport, queryClient: new QueryClient(), nguon, bat: true });
    await cho();
    tokenStore.set('ve-cu');
    mayChu.goi.length = 0;
    const kq = api.post('/api/v1/partners', { code: 'K1' }, { idempotencyKey: 'khoa-thu-0001' }).then(() => 'ok', (e: Error) => e.name);
    await cho(5);
    expect(mayChu.choLamMoi).not.toBeNull(); // đang làm mới vé
    workBranch.set('CN02'); await cho();
    mayChu.choLamMoi!();
    expect(await kq).toBe('AbortError');
    const ghi = mayChu.goi.filter((g) => g.path === '/api/v1/partners');
    expect(ghi.map((g) => g.h['x-chi-nhanh'])).toEqual(['CN01']); // lỗi cũ: ['CN01', 'CN02'] — gửi lại dưới chi nhánh mới
  });
});
