// [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — test phía web của UAT83: mỗi yêu cầu mang mã máy, mỗi lần ghi mang ghế đang ngồi (id ghế lõi), đổi ghế gọi core.workspace.switch kèm máy
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { datChuMay } from './auth';
import { gheLoiDangNgoi, ghiDoiGhe, nhoDsGhe, nhoGheDaChon, type GheDto } from './ghe';
import { HEADER_GHE_NGOI, HEADER_MAY, _quenMayTrongPhien, maMay } from './may';
import { workBranch } from './workBranch';

const ghe = (p: Partial<GheDto> & Pick<GheDto, 'id'>): GheDto => ({
  vaiTro: 'accountant', vaiTroDonVi: null, ten: null, loai: 'vai-tro', phamVi: { kieu: 'branch', ma: 'CN02', ten: 'CN Phú Thọ', chiNhanh: ['CN02'] },
  tuNgay: '2026-07-01', denNgay: null, lyDo: null, trangThai: 'hieu-luc', ...p,
});
const CHINH = ghe({ id: 'chinh', phamVi: { kieu: 'tenant', ma: null, ten: null, chiNhanh: null }, tuNgay: null, ghe: 'accountant@tenant' });
const KT_CN02 = ghe({ id: '11', ghe: 'accountant@branch:2' });
const KHONG_LOI = ghe({ id: '12', phamVi: { kieu: 'branch', ma: 'CN03', ten: 'CN Lâm Thao', chiNhanh: ['CN03'] }, ghe: null });

type Goi = { url: string; method: string; headers: Record<string, string>; body: unknown };
let goi: Goi[] = [];
// Môi trường test không có localStorage: kho giả trong bộ nhớ.
const kho = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() }; };
beforeEach(() => {
  goi = [];
  vi.stubGlobal('localStorage', kho());
  vi.stubGlobal('window', { location: { origin: 'http://may-thu.local', pathname: '/' }, isSecureContext: false, dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });
  _quenMayTrongPhien();
  datChuMay('t1:u1');
  workBranch.setScope('t1:u1');
  workBranch.set('');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    goi.push({ url, method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined });
    return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); datChuMay(null); });

describe('BL-29 — mã máy (UAT83: ở máy nào)', () => {
  it('UAT83 mã máy theo khuôn lõi, nhớ qua lần tải lại; xoá bộ nhớ thì thành máy mới', () => {
    const a = maMay();
    expect(a).toMatch(/^may-[0-9a-f]{16}$/);
    _quenMayTrongPhien();
    expect(maMay()).toBe(a);
    localStorage.clear();
    _quenMayTrongPhien();
    expect(maMay()).not.toBe(a);
  });
  it('UAT83 mã hỏng trong bộ nhớ (sai khuôn lõi) ⇒ tạo mã mới, không gửi mã hỏng', () => {
    localStorage.setItem('ketoan.may', 'có dấu cách và chữ có dấu');
    expect(maMay()).toMatch(/^may-[0-9a-f]{16}$/);
  });
});

describe('BL-29 — header gửi kèm (UAT83: với tư cách nào)', () => {
  it('UAT83 đọc chỉ mang mã máy; ghi mang thêm ghế đang ngồi = id ghế lõi theo chi nhánh đang làm', async () => {
    nhoDsGhe({ homNay: '2026-12-27', ghe: [CHINH, KT_CN02] });
    workBranch.set('CN02');
    await api.get('/api/v1/x');
    await api.post('/api/v1/y', { a: 1 });
    expect(goi[0]!.headers[HEADER_MAY]).toBe(maMay());
    expect(goi[0]!.headers[HEADER_GHE_NGOI]).toBeUndefined();
    expect(goi[1]!.headers[HEADER_MAY]).toBe(maMay());
    expect(goi[1]!.headers[HEADER_GHE_NGOI]).toBe('accountant@branch:2');
    // Không gửi header thu hẹp quyền (chủ chốt: ghi ghế, chưa thu hẹp).
    expect(goi[1]!.headers['x-bizcity-seat']).toBeUndefined();
  });
  it('UAT83 chưa chọn chi nhánh ⇒ ghế chính (toàn đơn vị); ghế không có id lõi ⇒ không gửi ghế', () => {
    nhoDsGhe({ homNay: '2026-12-27', ghe: [CHINH, KHONG_LOI] });
    expect(gheLoiDangNgoi('')).toBe('accountant@tenant');
    nhoDsGhe({ homNay: '2026-12-27', ghe: [KHONG_LOI] });
    expect(gheLoiDangNgoi('CN03')).toBeNull();
  });
  it('UAT83 danh sách ghế của người trước trên cùng máy ⇒ không gửi ghế của họ', () => {
    nhoDsGhe({ homNay: '2026-12-27', ghe: [CHINH, KT_CN02] });
    datChuMay('t1:u2');
    expect(gheLoiDangNgoi('CN02')).toBeNull();
  });
});

describe('BL-29 — đổi ghế để lại dòng nhật ký lõi (UAT83: đổi ghế)', () => {
  it('UAT83 nhớ ghế mới ⇒ gọi core.workspace.switch với id ghế lõi và mã máy', async () => {
    nhoDsGhe({ homNay: '2026-12-27', ghe: [CHINH, KT_CN02] });
    nhoGheDaChon('11');
    await vi.waitFor(() => expect(goi.length).toBe(1));
    expect(goi[0]).toMatchObject({ url: '/api/v1/workspace/switch', method: 'POST', body: { seat: 'accountant@branch:2', machine: maMay() } });
  });
  it('UAT83 ghế không có id lõi ⇒ không gọi (lõi không biết ghế đó), đổi ghế trên máy vẫn được', () => {
    nhoDsGhe({ homNay: '2026-12-27', ghe: [KHONG_LOI] });
    ghiDoiGhe('12');
    expect(goi).toHaveLength(0);
  });
});
