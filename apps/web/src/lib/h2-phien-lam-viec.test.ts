// [2026-12-23 10:20 AM Võ Hoàng] H2 — H2-1 + H2-2 (Workspace Core First): phiên lõi theo người, đổi người / chi nhánh / ghế thì huỷ yêu cầu cũ và xoá bộ nhớ đệm; cờ tắt về đường cũ (WS-HK-01, WS-HK-14) (đóng góp)
import { afterEach, describe, expect, it } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import type { WorkspaceTransport } from '@bizcity/web-shell/workspace-model';
import { taoPhienLamViec, tinHieuChoYeuCau, tinHieuPhien, type NguonNguCanh, type PhienLamViec } from './phien-lam-viec';

/** Nguồn ngữ cảnh giả: chủ máy, chi nhánh đang làm, ghế đã chọn — như auth.tsx / workBranch.ts / ghe.ts phát ra. */
function nguonGia(dau: { chu: string | null; chiNhanh: string; ghe: string } = { chu: null, chiNhanh: '', ghe: '' }) {
  const s = { ...dau };
  const ngheChu = new Set<() => void>(), ngheCn = new Set<() => void>();
  const nguon: NguonNguCanh = {
    chu: () => s.chu,
    theoDoiChu: (f) => { ngheChu.add(f); return () => { ngheChu.delete(f); }; },
    chiNhanh: () => s.chiNhanh,
    theoDoiChiNhanh: (f) => { ngheCn.add(f); return () => { ngheCn.delete(f); }; },
    ghe: () => s.ghe,
  };
  return {
    nguon,
    datChu(c: string | null) { s.chu = c; ngheChu.forEach((f) => f()); },
    datChiNhanh(c: string) { s.chiNhanh = c; ngheCn.forEach((f) => f()); },
    datGhe(g: string) { s.ghe = g; },
  };
}

/** Máy chủ giả của lõi: `core.workspace.open` trả ngay; ghi lại mọi lần gọi kèm tín hiệu huỷ. */
function transportGia() {
  const goi: { action: string; seat: string | null; signal: AbortSignal; auth?: string }[] = [];
  const transport: WorkspaceTransport = async (action, _input, o) => {
    goi.push({ action, seat: o.seat, signal: o.signal });
    return { seats: [], current: null, issue: 'no_seat', desk: null, context: { contextId: 'c1', seatEndsAt: null, asOf: '2026-12-23T03:00:00Z' } };
  };
  return { transport, goi };
}

/** Một yêu cầu dữ liệu của app đang chạy: câu trả lời do test quyết định lúc nào về (kể cả về muộn sau khi đã huỷ). */
function yeuCauTreo() {
  const ds: { signal: AbortSignal | undefined; tra: (v: string) => void }[] = [];
  const queryFn = ({ signal }: { signal: AbortSignal }) => {
    const sig = tinHieuChoYeuCau('/api/v1/kho/ton', signal);
    return new Promise<string>((ok) => { ds.push({ signal: sig, tra: ok }); });
  };
  return { ds, queryFn };
}

const cho = () => new Promise((r) => setTimeout(r, 0));

let phien: PhienLamViec | null = null;
afterEach(() => { phien?.dung(); phien = null; });

describe('H2-1 — lớp phiên dùng createWorkspaceSession của lõi', () => {
  it('WS-HK-01 đăng nhập ⇒ phiên lõi mở cho đúng người (core.workspace.open), chưa ai đăng nhập thì không gọi', async () => {
    const n = nguonGia(), t = transportGia();
    phien = taoPhienLamViec({ transport: t.transport, queryClient: new QueryClient(), nguon: n.nguon, bat: true });
    expect(phien).not.toBeNull();
    expect(t.goi).toHaveLength(0);
    n.datChu('t1:A');
    await cho();
    expect(t.goi.map((g) => g.action)).toEqual(['core.workspace.open']);
    expect(phien!.session.getState().userId).toBe('t1:A');
    n.datChu(null);
    expect(phien!.session.getState().userId).toBeNull();
    expect(t.goi[0]!.signal.aborted).toBe(true);
  });
});

describe('H2-2 — đổi người / chi nhánh / ghế: huỷ yêu cầu cũ, xoá bộ nhớ đệm', () => {
  it('WS-HK-01 đổi chi nhánh lúc yêu cầu cũ đang chạy ⇒ yêu cầu cũ bị huỷ, kết quả cũ về muộn không hiện', async () => {
    const n = nguonGia({ chu: 't1:A', chiNhanh: 'CN01', ghe: '' }), t = transportGia(), qc = new QueryClient();
    phien = taoPhienLamViec({ transport: t.transport, queryClient: qc, nguon: n.nguon, bat: true });
    const y = yeuCauTreo();
    const obs = new QueryObserver<string>(qc, { queryKey: ['ton'], queryFn: y.queryFn, retry: false });
    const bo = obs.subscribe(() => undefined);
    await cho();
    expect(y.ds).toHaveLength(1);
    n.datChiNhanh('CN02');
    expect(y.ds[0]!.signal?.aborted).toBe(true); // yêu cầu của CN01 bị cắt
    await cho();
    y.ds[0]!.tra('ton-CN01'); // máy chủ vẫn trả muộn
    await cho();
    expect(qc.getQueryData(['ton'])).toBeUndefined();
    expect(y.ds).toHaveLength(2); // màn đang mở hỏi lại theo chi nhánh mới
    y.ds[1]!.tra('ton-CN02');
    await cho();
    expect(qc.getQueryData(['ton'])).toBe('ton-CN02');
    bo();
  });

  it('WS-HK-01 đăng xuất xong bộ nhớ đệm rỗng (cả dữ liệu lẫn lệnh ghi)', async () => {
    const n = nguonGia({ chu: 't1:A', chiNhanh: 'CN01', ghe: '' }), t = transportGia(), qc = new QueryClient();
    phien = taoPhienLamViec({ transport: t.transport, queryClient: qc, nguon: n.nguon, bat: true });
    qc.setQueryData(['so-cai'], [{ tk: 'x' }]);
    qc.setQueryData(['khach', 'K1'], { ten: 'y' });
    n.datChu(null);
    expect(qc.getQueryCache().getAll()).toHaveLength(0);
    expect(qc.getMutationCache().getAll()).toHaveLength(0);
  });

  it('WS-HK-01 người sau không thấy dữ liệu người trước (đổi người không qua đăng xuất, vd vé SSO mới)', async () => {
    const n = nguonGia({ chu: 't1:A', chiNhanh: 'CN01', ghe: '' }), t = transportGia(), qc = new QueryClient();
    phien = taoPhienLamViec({ transport: t.transport, queryClient: qc, nguon: n.nguon, bat: true });
    qc.setQueryData(['phieu-do'], 'cua-A');
    const obs = new QueryObserver<string>(qc, { queryKey: ['dang-mo'], queryFn: async () => `cua-${n.nguon.chu()}`, retry: false });
    const bo = obs.subscribe(() => undefined);
    await cho();
    expect(qc.getQueryData(['dang-mo'])).toBe('cua-t1:A');
    n.datChu('t1:B');
    expect(qc.getQueryData(['phieu-do'])).toBeUndefined();
    expect(qc.getQueryData(['dang-mo'])).toBeUndefined();
    await cho();
    expect(qc.getQueryData(['dang-mo'])).toBe('cua-t1:B');
    expect(phien!.session.getState().userId).toBe('t1:B');
    bo();
  });

  it('WS-HK-01 đổi ghế mà giữ chi nhánh ⇒ cũng huỷ và xoá, phiên lõi mở lại', async () => {
    const n = nguonGia({ chu: 't1:A', chiNhanh: 'CN01', ghe: 'g1' }), t = transportGia(), qc = new QueryClient();
    phien = taoPhienLamViec({ transport: t.transport, queryClient: qc, nguon: n.nguon, bat: true });
    await cho();
    const truoc = tinHieuPhien();
    qc.setQueryData(['cu'], 1);
    n.datGhe('g2');
    phien!.xet();
    expect(truoc?.aborted).toBe(true);
    expect(qc.getQueryData(['cu'])).toBeUndefined();
    await cho();
    expect(t.goi.filter((g) => g.action === 'core.workspace.open')).toHaveLength(2);
    // Không đổi gì thì không xoá.
    qc.setQueryData(['moi'], 2);
    phien!.xet();
    expect(qc.getQueryData(['moi'])).toBe(2);
  });

  it('WS-HK-01 đăng nhập / làm mới / đăng xuất không gắn tín hiệu của phiên (đăng xuất phải tới được máy chủ để thu hồi phiên)', () => {
    const n = nguonGia({ chu: 't1:A', chiNhanh: '', ghe: '' }), t = transportGia();
    phien = taoPhienLamViec({ transport: t.transport, queryClient: new QueryClient(), nguon: n.nguon, bat: true });
    expect(tinHieuChoYeuCau('/api/v1/auth/logout')).toBeUndefined();
    const rieng = new AbortController();
    expect(tinHieuChoYeuCau('/api/v1/auth/me', rieng.signal)).toBe(rieng.signal);
    // Yêu cầu thường: huỷ khi phiên đổi, và vẫn huỷ được bằng tín hiệu riêng của người gọi.
    const a = tinHieuChoYeuCau('/api/v1/so-cai')!;
    const b = tinHieuChoYeuCau('/api/v1/so-cai', rieng.signal)!;
    rieng.abort();
    expect(b.aborted).toBe(true);
    expect(a.aborted).toBe(false);
    n.datChu(null);
    expect(a.aborted).toBe(true);
  });
});

describe('WS-HK-14 — cờ tắt: đường cũ chạy y nguyên', () => {
  it('WS-HK-14 cờ tắt ⇒ không tạo phiên, không gắn tín hiệu, đổi chi nhánh / người không xoá gì (như trước H2)', async () => {
    const n = nguonGia({ chu: 't1:A', chiNhanh: 'CN01', ghe: '' }), t = transportGia(), qc = new QueryClient();
    phien = taoPhienLamViec({ transport: t.transport, queryClient: qc, nguon: n.nguon, bat: false });
    expect(phien).toBeNull();
    expect(tinHieuPhien()).toBeUndefined();
    const rieng = new AbortController();
    expect(tinHieuChoYeuCau('/api/v1/so-cai', rieng.signal)).toBe(rieng.signal);
    expect(tinHieuChoYeuCau('/api/v1/so-cai')).toBeUndefined();
    const y = yeuCauTreo();
    const obs = new QueryObserver<string>(qc, { queryKey: ['ton'], queryFn: y.queryFn, retry: false });
    const bo = obs.subscribe(() => undefined);
    await cho();
    n.datChiNhanh('CN02');
    y.ds[0]!.tra('ton-CN01');
    await cho();
    expect(qc.getQueryData(['ton'])).toBe('ton-CN01'); // lỗ hổng P2 cũ: kết quả của chi nhánh trước vẫn hiện
    n.datChu(null);
    expect(qc.getQueryData(['ton'])).toBe('ton-CN01'); // lỗ hổng P1 cũ: đăng xuất không xoá bộ nhớ đệm
    expect(t.goi).toHaveLength(0);
    bo();
  });

  it('WS-HK-14 bật lại sau khi tắt: phiên mới chạy đúng, tắt (dung) thì trả về đường cũ', async () => {
    const n = nguonGia({ chu: 't1:A', chiNhanh: 'CN01', ghe: '' }), t = transportGia();
    const p = taoPhienLamViec({ transport: t.transport, queryClient: new QueryClient(), nguon: n.nguon, bat: true })!;
    expect(tinHieuPhien()).toBeDefined();
    await cho();
    const soLan = t.goi.length;
    p.dung();
    expect(tinHieuPhien()).toBeUndefined();
    n.datChiNhanh('CN09');
    n.datChu('t1:B');
    await cho();
    expect(t.goi).toHaveLength(soLan); // đã gỡ: không còn nghe người / chi nhánh
  });
});
