// [2026-12-22 11:39 AM Võ Hoàng] BL-24 — test UAT68, UAT70, UAT71, UAT82 phía giao diện với máy chủ giả theo khuôn `core.draft.*` (đóng góp)
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Bộ nhớ trình duyệt giả có `length` / `key(i)` như Storage thật — đặt trước khi nạp mô-đun (auth dọn khoá cũ lúc nạp).
const { kho } = vi.hoisted(() => {
  const tao = () => {
    const m = new Map<string, string>();
    return {
      m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k),
      get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null,
    };
  };
  const kho = { local: tao(), session: tao() };
  (globalThis as Record<string, unknown>).localStorage = kho.local;
  (globalThis as Record<string, unknown>).sessionStorage = kho.session;
  const win: Record<string, unknown> = { addEventListener: () => undefined, removeEventListener: () => undefined, location: { pathname: '/' } };
  win.parent = win;
  (globalThis as Record<string, unknown>).window = win;
  (globalThis as Record<string, unknown>).document = { addEventListener: () => undefined, visibilityState: 'visible' };
  return { kho };
});

import { chayTruocKetPhien, chuCua, chuMay, datChuMay, donPhieuDoNguoiKhac, ketPhienMay } from '@/lib/auth';
import { datCuaPhieuDo, lyDoBanGiao, quyenBanGiao, type CuaPhieuDo, type PhieuDoDu, type ThanLuu } from '@/lib/phieu-do-may-chu';
import { soSanhNhanHang, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { banGiaoPhieuDo, datGiu, dayHetPhieuDo, dongBoPhieuDo, layGiu, nhanPhieuDo, phieuDuocGiao } from './WindowDock';

const nguoi = (id: string) => chuCua({ id, tenant: { id: 't-1', code: 'DV1', name: 'Đơn vị 1' } });
const AN = nguoi('11'), CUONG = nguoi('12'), BINH = nguoi('21'), DUNG = nguoi('22'), EM = nguoi('23');
const MAN = '/kho/chuyen-kho';
const phieu = (label: string, extra: Record<string, unknown> = {}) => ({ key: `ck-nhan:${label}`, kind: 'ck-nhan', tab: MAN, label, dirty: true, minimized: true, draft: { ghiChu: label }, at: 1, ...extra });
const tatCaGiaTri = () => [...kho.local.m.values(), ...kho.session.m.values()].join('\n');

/** Máy chủ giả theo khuôn `core.draft.*`: phiếu theo người đăng nhập (chủ máy), nơi không đổi, bàn giao kiểm quyền, nhận mới chuyển. */
function mayChuGia(quyen: Record<string, string[]>) {
  type Row = PhieuDoDu & { owner: string };
  const rows = new Map<string, Row>();
  let seq = 0;
  const ai = () => chuMay()!.split(':')[1]!;
  const loi = (status: number, code: string, message: string, details?: unknown) => Object.assign(new Error(message), { status, code, details });
  const head = ({ payload: _p, owner: _o, ...h }: Row) => h;
  const luu: ThanLuu[] = [];
  const cua: CuaPhieuDo = {
    mine: async () => ({ drafts: [...rows.values()].filter((r) => r.owner === ai()).map(head), incoming: [...rows.values()].filter((r) => r.handoverTo === ai()).map(head) }),
    get: async (id) => { const r = rows.get(id); if (!r || (r.owner !== ai() && r.handoverTo !== ai())) throw loi(404, 'NOT_FOUND', 'không có'); return { draft: { ...r }, sourceChanged: false }; },
    save: async (b) => {
      luu.push(b);
      if (b.id) {
        const r = rows.get(b.id);
        if (!r || r.owner !== ai()) throw loi(404, 'NOT_FOUND', 'không có');
        if (r.version !== b.expectedVersion) throw loi(409, 'CONFLICT', 'đã lưu ở nơi khác');
        if (r.branchId !== (b.branchId ?? null)) throw loi(400, 'VALIDATION_ERROR', 'nơi không đổi', { field: 'docType' });
        Object.assign(r, { title: b.title, payload: b.payload, version: r.version + 1 });
        return { ...r };
      }
      const r: Row = { id: String(++seq), owner: ai(), docType: b.docType, docRef: b.docRef ?? null, title: b.title, baseRev: b.baseRev ?? null, branchId: b.branchId ?? null,
        warehouseId: b.warehouseId ?? null, version: 1, status: 'draft', handoverTo: null, handedFrom: null, updatedAt: new Date().toISOString(), payload: b.payload };
      rows.set(r.id, r);
      return { ...r };
    },
    discard: async (id) => { const r = rows.get(id); if (!r || r.owner !== ai()) throw loi(404, 'NOT_FOUND', 'không có'); rows.delete(id); },
    handover: async (id, to, permission) => {
      const r = rows.get(id);
      if (!r || r.owner !== ai()) throw loi(404, 'NOT_FOUND', 'không có');
      if (to === ai()) throw loi(400, 'VALIDATION_ERROR', 'Không bàn giao cho chính mình', { field: 'to' });
      if (!quyen[to]?.includes(permission)) throw loi(400, 'VALIDATION_ERROR', `Người ${to} không làm được "${permission}" ở nơi của phiếu này`, { field: 'to' });
      Object.assign(r, { handoverTo: to, handedFrom: r.owner, status: 'handover', version: r.version + 1 });
      return head(r);
    },
    accept: async (id) => {
      const r = rows.get(id);
      if (!r || r.handoverTo !== ai()) throw loi(409, 'CONFLICT', 'Phiếu không chờ bạn nhận');
      Object.assign(r, { owner: ai(), handoverTo: null, status: 'draft', version: r.version + 1 });
      return { ...r };
    },
  };
  return { cua, rows, luu };
}

let mc: ReturnType<typeof mayChuGia>;
beforeEach(() => {
  datChuMay(null);
  kho.local.m.clear();
  kho.session.m.clear();
  mc = mayChuGia({ '22': ['kho:transfer-receive'], '23': [] });
  datCuaPhieuDo(mc.cua);
});

describe('BL-24 — phiếu dở theo người, không theo máy (UAT70, FR70)', () => {
  it('UAT70 An đăng xuất: phiếu dở được đẩy lên máy chủ rồi mới xoá khỏi máy; Cường vào cùng máy không thấy tên, không thấy nội dung', async () => {
    datChuMay(AN);
    datGiu(phieu('Phiếu của An'));
    await chayTruocKetPhien(); // đăng xuất: chờ đẩy hết phiếu dở lên trước
    ketPhienMay();
    expect([...mc.rows.values()].map((r) => [r.owner, r.title])).toEqual([['11', 'Phiếu của An']]);
    datChuMay(CUONG);
    donPhieuDoNguoiKhac(CUONG);
    await dongBoPhieuDo();
    expect(layGiu('ck-nhan', MAN)).toEqual([]);
    expect(tatCaGiaTri()).not.toContain('Phiếu của An');
  });

  it('UAT70 phiên của An hết hạn, không đăng xuất: Cường đăng nhập thì khoá phiếu dở của An bị xoá khỏi máy (kể cả bộ nhớ trình duyệt)', async () => {
    datChuMay(AN);
    datGiu(phieu('Phiếu của An'));
    await dayHetPhieuDo(); // còn mạng: đã đẩy lên trước khi phiên hết
    datChuMay(null); // phiên hết hạn: bỏ chủ, chưa dọn
    expect(tatCaGiaTri()).toContain('Phiếu của An');
    datChuMay(CUONG);
    donPhieuDoNguoiKhac(CUONG);
    expect(tatCaGiaTri()).not.toContain('Phiếu của An');
    expect([...kho.local.m.keys()].filter((k) => k.startsWith('ketoan.hop-thoai.v1:'))).toEqual([]);
  });

  it('UAT70 An đăng nhập ở máy khác vẫn thấy phiếu dở của mình (lấy từ máy chủ)', async () => {
    datChuMay(AN);
    datGiu(phieu('Phiếu của An'));
    await chayTruocKetPhien();
    ketPhienMay();
    kho.local.m.clear(); // máy khác
    datChuMay(AN);
    await dongBoPhieuDo();
    expect(layGiu('ck-nhan', MAN).map((x) => [x.label, x.draft])).toEqual([['Phiếu của An', { ghiChu: 'Phiếu của An' }]]);
  });

  it('UAT70 máy chủ chưa có core.draft.* (lõi cũ): phiếu dở vẫn giữ trên máy như trước, không báo lỗi', async () => {
    datCuaPhieuDo({ ...mc.cua, mine: async () => null, save: async () => { throw Object.assign(new Error('Không có'), { status: 404 }); } });
    datChuMay(AN);
    datGiu(phieu('Phiếu của An'));
    expect((await dongBoPhieuDo()).coMayChu).toBe(false);
    await dayHetPhieuDo();
    expect(layGiu('ck-nhan', MAN).map((x) => x.label)).toEqual(['Phiếu của An']);
  });
});

describe('BL-24 — phiếu dở giữ nguyên nơi của nó (UAT68, FR68)', () => {
  it('UAT68 đổi ghế rồi mở lại phiếu dở: chi nhánh, kho của phiếu không đổi, không phiếu dở nào mất', async () => {
    datChuMay(BINH);
    datGiu(phieu('Nhận kho 106', { noi: { branchId: '106', branchCode: 'K106', warehouse: 'K106-1' } }));
    datGiu(phieu('Nhận kho 106 lần 2', { noi: { branchId: '106', branchCode: 'K106' } }));
    await dayHetPhieuDo();
    // Đổi ghế sang kho 109: màn ghi lại bản giữ (gõ tiếp) với nơi đang ngồi — nơi của phiếu vẫn là kho 106.
    datGiu(phieu('Nhận kho 106', { noi: { branchId: '109', branchCode: 'K109' }, draft: { ghiChu: 'gõ tiếp' } }));
    await dayHetPhieuDo();
    const ds = layGiu('ck-nhan', MAN);
    expect(ds.map((x) => x.label).sort()).toEqual(['Nhận kho 106', 'Nhận kho 106 lần 2']);
    expect(ds.find((x) => x.label === 'Nhận kho 106')).toMatchObject({ noi: { branchId: '106', branchCode: 'K106', warehouse: 'K106-1' }, draft: { ghiChu: 'gõ tiếp' } });
    expect(mc.luu.filter((b) => b.title === 'Nhận kho 106').map((b) => b.branchId)).toEqual(['106', '106']);
    expect([...mc.rows.values()].find((r) => r.title === 'Nhận kho 106')).toMatchObject({ branchId: '106', version: 2 });
  });
});

describe('BL-24 — chứng từ gốc đã đổi thì dừng lại (UAT71, FR71)', () => {
  const doc = (pending: number, rev: string): CkDoc => ({
    id: '7', docNo: 'CK-7', docDate: '2026-12-20', fromBranchCode: 'K01', fromWarehouse: '', toBranchCode: 'K106', toWarehouse: '', note: '', status: 'receiving',
    lines: [{ lineKey: 'a', sku: 'SUA-HOP', name: 'Sữa hộp', unit: 'Hộp', qty: 10 }, { lineKey: 'b', sku: 'BANH', name: 'Bánh', unit: 'Gói', qty: 5 }],
    receipts: [{ n: 1, kind: 'receipt', docKeys: [], date: '2026-12-20', by: 'x', at: '', note: '', lines: [{ lineKey: 'a', qty: 10 - pending }, { lineKey: 'b', qty: 5 }] }],
    totalQty: 15, totalReceived: 0, short: false, rev,
  });

  it('UAT71 Lan lưu dở nhận 2 hộp, sau đó phần thiếu được duyệt: so sánh nêu đúng dòng đã đổi, khoá ghi', () => {
    const luuLuc = doc(4, '1-aaa');
    const bayGio = doc(2, '2-bbb');
    const s = soSanhNhanHang({ baseRev: luuLuc.rev!, cho: { a: 4, b: 0 }, rec: { a: 2, b: 0 } }, bayGio);
    expect(s.doi).toBe(true);
    expect(s.dong).toEqual([{ lineKey: 'a', sku: 'SUA-HOP', name: 'Sữa hộp', choLucLuu: 4, choBayGio: 2, nhapDo: 2 }]);
  });

  it('UAT71 phiếu không đổi từ lúc lưu dở: không có dòng khác, ghi được', () => {
    const d = doc(4, '1-aaa');
    expect(soSanhNhanHang({ baseRev: '1-aaa', cho: { a: 4, b: 0 }, rec: { a: 2, b: 0 } }, d)).toEqual({ doi: false, dong: [] });
  });
});

describe('BL-24 — bàn giao cho người đủ quyền (UAT82, FR82)', () => {
  it('UAT82 phiếu dở kho 106 của Bình giao được cho Dũng; Dũng nhận xong, Bình không còn thấy', async () => {
    datChuMay(BINH);
    datGiu(phieu('Phiếu dở kho 106', { noi: { branchId: '106', branchCode: 'K106' } }));
    await banGiaoPhieuDo('ck-nhan:Phiếu dở kho 106', '22');
    expect(layGiu('ck-nhan', MAN)[0]?.may?.choNhan).toBe('22'); // chưa nhận: vẫn của Bình, chờ Dũng
    await chayTruocKetPhien();
    ketPhienMay();

    datChuMay(DUNG);
    donPhieuDoNguoiKhac(DUNG);
    await dongBoPhieuDo();
    expect(phieuDuocGiao().map((x) => x.title)).toEqual(['Phiếu dở kho 106']);
    expect(layGiu('ck-nhan', MAN)).toEqual([]); // chưa bấm nhận thì chưa thành phiếu của Dũng
    await nhanPhieuDo(phieuDuocGiao()[0]!.id);
    expect(layGiu('ck-nhan', MAN).map((x) => [x.label, x.noi?.branchCode])).toEqual([['Phiếu dở kho 106', 'K106']]);
    expect(phieuDuocGiao()).toEqual([]);
    ketPhienMay();

    datChuMay(BINH);
    donPhieuDoNguoiKhac(BINH);
    await dongBoPhieuDo();
    expect(layGiu('ck-nhan', MAN)).toEqual([]);
  });

  it('UAT82 Bình đã có bản trên máy (phiên trước), Dũng nhận ở máy khác: lần đồng bộ sau Bình không còn thấy', async () => {
    datChuMay(BINH);
    datGiu(phieu('Phiếu dở kho 106'));
    await banGiaoPhieuDo('ck-nhan:Phiếu dở kho 106', '22');
    datChuMay(DUNG);
    await dongBoPhieuDo();
    await nhanPhieuDo(phieuDuocGiao()[0]!.id);
    datChuMay(BINH); // bản giữ cũ của Bình vẫn còn trên máy của Bình
    expect(layGiu('ck-nhan', MAN).map((x) => x.label)).toEqual(['Phiếu dở kho 106']);
    await dongBoPhieuDo();
    expect(layGiu('ck-nhan', MAN)).toEqual([]);
  });

  it('UAT82 giao cho người không làm được bước đó: máy chủ từ chối, câu báo nói thiếu quyền, phiếu vẫn của Bình', async () => {
    datChuMay(BINH);
    datGiu(phieu('Phiếu dở kho 106'));
    const loi = await banGiaoPhieuDo('ck-nhan:Phiếu dở kho 106', '23').then(() => null, (e: unknown) => e);
    expect(lyDoBanGiao(loi, quyenBanGiao('ck-nhan'))).toEqual({ ma: 'khong_du_quyen', quyen: 'kho:transfer-receive' });
    expect(layGiu('ck-nhan', MAN)[0]?.may?.choNhan ?? null).toBeNull();
    datChuMay(EM);
    await dongBoPhieuDo();
    expect(phieuDuocGiao()).toEqual([]);
  });
});
