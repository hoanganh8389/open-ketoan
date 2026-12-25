// [2026-12-23 10:58 PM Võ Hoàng] H2 — test hook dùng phiên làm việc: đổi ghế ⇒ yêu cầu cũ bị cắt, câu trả lời về muộn bị bỏ, không lộ số ghế cũ; phạm vi bốn câu không gộp (WS-HK-12) (đóng góp)
import { describe, expect, it } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import type { GheDto } from './ghe';
import { khoaNguCanh, phamViCuaGhe, taoBoDoc, trangThaiPhien, tuGheLamViec, type NguonGhe } from './dung-phien-lam-viec';

const ghe = (o: Partial<GheDto> & { id: string }): GheDto => ({
  vaiTro: 'accountant', vaiTroDonVi: null, ten: null, loai: 'vai-tro', phamVi: { kieu: 'branch', ma: 'CN1', ten: null, chiNhanh: ['CN1'] },
  tuNgay: null, denNgay: null, trangThai: 'hieu-luc', lyDo: null, ...o,
});
const cho = () => new Promise((r) => setTimeout(r, 0));

/** Máy chủ giả: mỗi yêu cầu treo tới khi test trả; ghi lại tín hiệu huỷ và tham số. */
function mayChuGia() {
  const ds: { path: string; query: unknown; signal: AbortSignal | undefined; tra: (v: unknown) => void }[] = [];
  const get = (path: string, query: unknown, signal: AbortSignal | undefined) => new Promise<unknown>((ok, loi) => {
    signal?.addEventListener('abort', () => loi(signal.reason));
    ds.push({ path, query, signal, tra: ok });
  });
  return { ds, get };
}

describe('H2 · WS-HK-12 — phạm vi của ghế: bốn câu trả lời khác nhau, không gộp', () => {
  it('cả đơn vị = all; chi nhánh = some; không ghế / ghế hết hạn = empty kèm lý do; ghế vùng chưa có chi nhánh = unknown', () => {
    expect(phamViCuaGhe(ghe({ id: 'chinh', phamVi: { kieu: 'tenant', ma: null, ten: null, chiNhanh: null } })).kind).toBe('all');
    expect(phamViCuaGhe(ghe({ id: 'g1' }))).toEqual({ kind: 'some', chiNhanh: ['CN1'], lyDo: null });
    expect(phamViCuaGhe(undefined)).toEqual({ kind: 'empty', chiNhanh: [], lyDo: 'WS-NO-SEAT' });
    expect(phamViCuaGhe(ghe({ id: 'g2', trangThai: 'het-han', lyDo: 'WS-SEAT-EXPIRED' })).kind).toBe('empty');
    expect(phamViCuaGhe(ghe({ id: 'g3', phamVi: { kieu: 'org_unit', ma: 'V1', ten: null, chiNhanh: [] } }))).toEqual({ kind: 'unknown', chiNhanh: [], lyDo: 'WS-SEAT-SCOPE-UNSET' });
  });

  it('trạng thái phiên: chưa đăng nhập / đang tải / lỗi / không ghế / sẵn sàng là năm giá trị riêng', () => {
    const n = (o: Partial<NguonGhe>): NguonGhe => ({ nguon: 'app', ngoi: undefined, dangTai: false, loi: false, gheIdLoi: null, ...o });
    expect(trangThaiPhien({ coNguoi: false, nguon: n({}) })).toBe('chua-dang-nhap');
    expect(trangThaiPhien({ coNguoi: true, nguon: n({ dangTai: true }) })).toBe('dang-tai');
    expect(trangThaiPhien({ coNguoi: true, nguon: n({ loi: true }) })).toBe('loi');
    expect(trangThaiPhien({ coNguoi: true, nguon: n({}) })).toBe('khong-ghe');
    expect(trangThaiPhien({ coNguoi: true, nguon: n({ ngoi: ghe({ id: 'g1' }) }) })).toBe('san-sang');
  });
});

describe('H2 · WS-HK-12 — nguồn ghế: đọc phiên, không chọn ghế', () => {
  it('trước H2-3 (nguồn app) không gửi seat: id ghế của app không phải id ghế của lõi', () => {
    expect(tuGheLamViec({ nguon: 'app', ngoi: ghe({ id: 'chinh' }), dangTai: false, phien: null }).gheIdLoi).toBeNull();
  });
  it('H2-3 (nguồn lõi): ghế gửi đi là `current` của phiên lõi; phiên lỗi ⇒ loi', () => {
    const phien = (phase: string, current: string | null) => ({ getState: () => ({ phase, current, seats: [] }) });
    expect(tuGheLamViec({ nguon: 'loi', ngoi: ghe({ id: 's-CN1' }), dangTai: false, phien: phien('ready', 's-CN1') })).toMatchObject({ nguon: 'loi', gheIdLoi: 's-CN1', loi: false });
    expect(tuGheLamViec({ nguon: 'loi', ngoi: undefined, dangTai: false, phien: phien('error', null) }).loi).toBe(true);
  });
  it('khoá ngữ cảnh đổi khi người, chi nhánh hoặc ghế đổi', () => {
    const a = khoaNguCanh('t1:A', 'CN1', 'g1');
    expect(new Set([a, khoaNguCanh('t1:B', 'CN1', 'g1'), khoaNguCanh('t1:A', 'CN2', 'g1'), khoaNguCanh('t1:A', 'CN1', 'g2')]).size).toBe(4);
    expect(khoaNguCanh('t1:A', 'CN1', 'g1')).toBe(a);
  });
});

describe('H2 · WS-HK-12 — đổi ghế: khối tải lại, yêu cầu cũ bị huỷ, không lộ số ghế cũ', () => {
  it('đổi ghế ⇒ tín hiệu của yêu cầu ghế cũ bị huỷ; khối hỏi lại bằng khoá mới', async () => {
    const may = mayChuGia();
    const bo = taoBoDoc({ khoa: khoaNguCanh('t1:A', 'CN1', 'g1'), get: may.get });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const obs = new QueryObserver(qc, { queryKey: bo.queryKey('khoi', 'k1'), queryFn: ({ signal }) => bo.doc<{ so: number }>('/api/v1/workspace/blocks/k1', { signal }) });
    const bo1 = obs.subscribe(() => undefined);
    await cho();
    expect(may.ds).toHaveLength(1);
    const cu = may.ds[0]!;
    expect(cu.signal?.aborted).toBe(false);

    bo.datKhoa(khoaNguCanh('t1:A', 'CN1', 'g2'));
    expect(cu.signal?.aborted).toBe(true);
    obs.setOptions({ queryKey: bo.queryKey('khoi', 'k1'), queryFn: ({ signal }) => bo.doc<{ so: number }>('/api/v1/workspace/blocks/k1', { signal }) });
    await cho();
    expect(may.ds).toHaveLength(2);
    expect(obs.getCurrentResult().data).toBeUndefined(); // khoá mới: chưa có số, không mượn số ghế 1
    may.ds[1]!.tra({ so: 22 });
    await cho();
    expect(obs.getCurrentResult().data).toEqual({ so: 22 });
    bo1();
  });

  it('câu trả lời của ghế cũ về muộn (máy chủ không nghe tín hiệu huỷ) bị bỏ: không bao giờ vào màn của ghế mới', async () => {
    const ds: ((v: unknown) => void)[] = [];
    const bo = taoBoDoc({ khoa: 'A|CN1|g1', get: () => new Promise((ok) => { ds.push(ok); }) }); // máy chủ "điếc": không huỷ được
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const khoaCu = bo.queryKey('khoi');
    const p = qc.fetchQuery({ queryKey: khoaCu, queryFn: ({ signal }) => bo.doc<{ so: number }>('/x', { signal }) }).catch((e: unknown) => e);
    await cho();
    bo.datKhoa('A|CN1|g2');
    ds[0]!({ so: 11 }); // số của ghế 1 về sau khi đã đổi sang ghế 2
    const kq = await p;
    expect((kq as DOMException).name).toBe('AbortError');
    expect(qc.getQueryData(khoaCu)).toBeUndefined();
    expect(qc.getQueryData(bo.queryKey('khoi'))).toBeUndefined();
  });

  it('tín hiệu của người gọi (react-query, nút Huỷ) vẫn huỷ được; cùng khoá thì không cắt gì', async () => {
    const may = mayChuGia();
    const bo = taoBoDoc({ khoa: 'A|CN1|g1', get: may.get });
    const nguoiGoi = new AbortController();
    const p = bo.doc('/x', { signal: nguoiGoi.signal }).catch((e: unknown) => e);
    bo.datKhoa('A|CN1|g1');
    expect(may.ds[0]!.signal?.aborted).toBe(false);
    nguoiGoi.abort(new DOMException('huỷ', 'AbortError'));
    expect(((await p) as DOMException).name).toBe('AbortError');
  });

  it('onDoiGhe báo (mới, cũ) khi hook báo; thôi nghe thì không báo nữa', () => {
    const bo = taoBoDoc({ khoa: 'A|CN1|g1', get: async () => null });
    const nhan: string[] = [];
    const thoi = bo.onDoiGhe((moi, cu) => nhan.push(`${cu}→${moi}`));
    bo.datKhoa('A|CN1|g2'); bo.bao('A|CN1|g2', 'A|CN1|g1');
    thoi();
    bo.bao('A|CN1|g3', 'A|CN1|g2');
    expect(nhan).toEqual(['A|CN1|g1→A|CN1|g2']);
  });

  it('gỡ (đóng màn) cắt yêu cầu đang chạy nhưng vẫn đọc tiếp được (StrictMode gắn lại)', async () => {
    const may = mayChuGia();
    const bo = taoBoDoc({ khoa: 'A|CN1|g1', get: may.get });
    const p = bo.doc('/x').catch((e: unknown) => e);
    bo.dung();
    expect(((await p) as DOMException).name).toBe('AbortError');
    const p2 = bo.doc<number>('/x');
    may.ds[1]!.tra(5);
    expect(await p2).toBe(5);
  });
});
