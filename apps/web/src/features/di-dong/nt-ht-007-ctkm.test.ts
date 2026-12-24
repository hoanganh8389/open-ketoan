// [2026-12-24 11:31 AM kiennt] NT-HT-007 — GĐ3: CTKM trên điện thoại — lỗi theo 4 bước, thêm mã quét vào bảng của loại, thân bản nháp, duyệt + phát hành (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { emptyCk, emptyQty } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';
import { apTu, banCuaShop, bangCua, dongBang, duyetPhatHanh, emptyOld, loiBuoc, suaDongBang, thanCtkm, themMaBang, type BanNhap, type OldForm } from './ctkm';

const NAY = '2026-12-24';
const form = (t: OldForm['type'], x: Partial<OldForm> = {}): OldForm => ({ ...emptyOld(t, NAY), key: 'TGS_1226_01', name: 'Mua 2 tặng 1', branchCodes: ['07001'], ...x });

describe('NT-HT-007 GĐ3 — CTKM: bảng mặt hàng theo loại', () => {
  it('mỗi loại có đúng bảng của nó (voucher không có bảng hàng)', () => {
    expect(bangCua('bxgy')).toEqual(['mua', 'qua']);
    expect(bangCua('order_gift')).toEqual(['qua']);
    expect(bangCua('ck')).toEqual(['mua']);
    expect(bangCua('voucher')).toEqual([]);
  });
  it('quét mã: điền dòng trống đầu tiên, mã đã có không thêm trùng, hết dòng trống thì thêm dòng', () => {
    let f = form('ck');
    f = themMaBang(f, 'mua', '110011001', emptyCk).f;
    expect(f.ckRows).toHaveLength(5);
    expect(dongBang(f, 'mua').map((r) => r.sku)).toEqual(['110011001']);
    const lan2 = themMaBang(f, 'mua', '110011001 ', emptyCk);
    expect(lan2.trung).toBe(true);
    for (const s of ['A', 'B', 'C', 'D', 'E']) f = themMaBang(f, 'mua', s, emptyCk).f;
    expect(f.ckRows).toHaveLength(6);
    let g = themMaBang(form('bxgy'), 'qua', 'Q1', emptyQty).f;
    expect(g.giftRows.map((r) => r.sku)).toEqual(['Q1']);
    g = suaDongBang(g, 'qua', 'Q1', { qty: '2' }, emptyQty);
    expect(g.giftRows[0]!.qty).toBe('2');
    g = suaDongBang(g, 'qua', 'Q1', null, emptyQty);
    expect(g.giftRows).toEqual([emptyQty()]);
  });
});

describe('NT-HT-007 GĐ3 — CTKM: lỗi theo bước', () => {
  it('bước 1 mã / tên; bước 2 thời gian, loại đơn, kênh; bước 3 chi nhánh; bước 4 chỉ xét khi 1–3 sạch', () => {
    const l = loiBuoc(form('bxgy', { key: 'x', name: ' ', retail: false, dateOn: true, validFrom: '2026-12-30', validTo: '2026-12-01', branchCodes: [] }), false);
    expect(l[1]).toEqual(['ma', 'ten']);
    expect(l[2]).toEqual(['den_truoc_tu', 'loai_don']);
    expect(l[3]).toEqual(['chi_nhanh']);
    expect(l[4]).toEqual([]);
    expect(loiBuoc(form('bxgy', { branchCodes: [] }), true)[3]).toEqual([]);
  });
  it('bước 4 = lỗi khuôn của loại (oldToParams), đủ hàng mua + quà thì sạch', () => {
    expect(loiBuoc(form('bxgy'), false)[4]).toEqual(['Chưa nhập hàng mua', 'Chưa nhập quà tặng']);
    let f = themMaBang(form('bxgy'), 'mua', '110011001', emptyQty).f;
    f = themMaBang(f, 'qua', '110011002', emptyQty).f;
    expect(loiBuoc(f, false)[4]).toEqual([]);
  });
});

describe('NT-HT-007 GĐ3 — CTKM: thân bản nháp và phát hành', () => {
  it('thân như PolicyForm: khuôn + params, ngày áp theo Từ ngày, lý do = tên — mô tả, tất cả cửa hàng ⇒ rỗng', () => {
    let f = themMaBang(form('bxgy', { description: 'Tết', dateOn: true, validFrom: '2027-01-05' }), 'mua', '110011001', emptyQty).f;
    f = themMaBang(f, 'qua', '110011002', emptyQty).f;
    expect(apTu(f)).toBe('2027-01-05');
    const b = thanCtkm(f, false, true);
    expect(b).toMatchObject({ key: 'TGS_1226_01', ruleContract: 'sale.promo.buy_x_get_y@2', effectiveFrom: '2027-01-05', branchCodes: ['07001'], reason: 'Mua 2 tặng 1 — Tết', quota: null, submit: true });
    expect(b.params).toMatchObject({ buy: { items: [{ sku: '110011001', qty: 1 }], mode: 'each' }, get: { options: [{ sku: '110011002', qty: 1 }], choose: 1 }, repeat: true, exclusive: true });
    expect(thanCtkm(f, true, false)).toMatchObject({ branchCodes: [], submit: false });
  });
  it('bản nháp của shop: áp mọi cửa hàng hoặc có chi nhánh đang làm, mới sửa trước', () => {
    const d = (id: string, branchCodes: string[], updatedAt: string) => ({ id, branchCodes, updatedAt }) as BanNhap;
    expect(banCuaShop([d('a', ['07002'], '2'), d('b', [], '1'), d('c', ['07001'], '3')], '07001').map((x) => x.id)).toEqual(['c', 'b']);
  });
  it('duyệt + phát hành: approve → policies (phạm vi chi nhánh) → published', async () => {
    const post = vi.fn(async (url: string, _body?: unknown) => (url.endsWith('/approve') ? { id: '9', key: 'K', ruleContract: 'c', params: { a: 1 }, effectiveFrom: NAY, branchCodes: ['07001'], reason: 'R', status: 'approved' } : url === '/api/v1/policies' ? { version: 3 } : {}));
    const v = await duyetPhatHanh({ post: post as never }, { id: '9', status: 'pending' } as BanNhap);
    expect(v).toBe(3);
    expect(post.mock.calls.map((c) => c[0])).toEqual(['/api/v1/m/pos/promo/drafts/9/approve', '/api/v1/policies', '/api/v1/m/pos/promo/drafts/9/published']);
    expect(post.mock.calls[1]![1]).toEqual({ key: 'K', ruleContract: 'c', params: { a: 1 }, effectiveFrom: NAY, scope: { branchCodes: ['07001'] }, reason: 'R' });
    expect(post.mock.calls[2]![1]).toEqual({ version: 3 });
  });
});

