// [2026-12-24 11:31 AM kiennt] NT-HT-007 — GĐ3: CTKM trên điện thoại — lỗi theo 4 bước, thêm mã quét vào bảng của loại, thân bản nháp, duyệt + phát hành (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { emptyFixed, emptyQty } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';
import { apTu, banCuaShop, bangCua, boDong, chuongTrinhCua, docHanMuc, dongBang, duyetPhatHanh, emptyOld, ghepHanMuc, khoangNgay, loiBuoc, maDocThem, maTrongForm, suaDong, suaDuocNhap, thanCtkm, themMaBang, tuNhap, type BanNhap, type OldForm, type SoCs } from './ctkm';

const NAY = '2026-12-24';
const MUA = { b: 'mua' } as const, QUA = { b: 'qua' } as const;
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
    f = themMaBang(f, MUA, '110011001').f;
    expect(f.ckRows).toHaveLength(5);
    expect(dongBang(f, MUA).map((x) => x.r.sku)).toEqual(['110011001']);
    expect(themMaBang(f, MUA, '110011001 ').trung).toBe(true);
    for (const s of ['A', 'B', 'C', 'D', 'E']) f = themMaBang(f, MUA, s).f;
    expect(f.ckRows).toHaveLength(6);
    let g = themMaBang(form('bxgy'), QUA, 'Q1').f;
    g = suaDong(g, QUA, 0, { qty: '2' });
    expect(g.giftRows).toEqual([{ ...emptyQty(), sku: 'Q1', qty: '2' }]);
    expect(boDong(g, QUA, 0).giftRows).toEqual([emptyQty()]);
  });
  it('một mã nhiều mức Từ SL: sửa / bỏ đúng dòng theo vị trí, không đụng dòng cùng mã', () => {
    const f = form('fixed', { fixedRows: [{ ...emptyFixed(), sku: 'A', price: '100' }, { ...emptyFixed(), sku: 'A', fromQty: '3', price: '90' }] });
    expect(suaDong(f, MUA, 1, { price: '80' }).fixedRows.map((r) => r.price)).toEqual(['100', '80']);
    expect(boDong(f, MUA, 0).fixedRows.map((r) => r.fromQty)).toEqual(['3']);
  });
  it('combo thứ hai có bảng riêng, mã trong form gom đủ mọi combo', () => {
    let f = themMaBang(form('bxgy', { moreCombos: [{ buyRows: [], giftRows: [] }] }), MUA, 'A').f;
    f = themMaBang(f, { b: 'mua', c: 1 }, 'B').f;
    f = themMaBang(f, { b: 'qua', c: 1 }, 'Q').f;
    expect(f.buyRows.map((r) => r.sku)).toEqual(['A']);
    expect(f.moreCombos[0]).toMatchObject({ buyRows: [{ sku: 'B', qty: '1' }], giftRows: [{ sku: 'Q' }] });
    expect(maTrongForm(f)).toEqual(['A', 'B', 'Q']);
  });
});

describe('NT-HT-007 GĐ3 — CTKM: lỗi theo phần của form', () => {
  it('1 mã / tên; 2 thời gian, loại đơn, kênh; 3 thông tin khách; 5 lượt mỗi khách, hạn mức; không chọn chi nhánh vẫn được (mọi chi nhánh)', () => {
    const l = loiBuoc(form('bxgy', { key: 'x', name: ' ', retail: false, dateOn: true, validFrom: '2026-12-30', validTo: '2026-12-01', branchCodes: [], khachOn: true, khachFields: [], perCustomer: 'a' }), { sl: 'x', ns: '' });
    expect(l[1]).toEqual(['ma', 'ten']);
    expect(l[2]).toEqual(['den_truoc_tu', 'loai_don']);
    expect(l[3]).toEqual(['khach']);
    expect(l[5]).toEqual(['moi_khach', 'han_muc']);
    expect(loiBuoc(form('bxgy', { branchCodes: [] }))[3]).toEqual([]);
  });
  it('4 = lỗi khuôn của loại (oldToParams), đủ hàng mua + quà thì sạch; báo cả khi phần khác còn thiếu', () => {
    expect(loiBuoc(form('bxgy', { name: '' }))[4]).toEqual(['Chưa nhập hàng mua', 'Chưa nhập quà tặng']);
    expect(loiBuoc(form('bxgy'))[4]).toEqual(['Chưa nhập hàng mua', 'Chưa nhập quà tặng']);
    let f = themMaBang(form('bxgy'), MUA, '110011001').f;
    f = themMaBang(f, QUA, '110011002').f;
    expect(loiBuoc(f)[4]).toEqual([]);
  });
});

describe('NT-HT-007 GĐ3 — CTKM: thân bản nháp và phát hành', () => {
  it('thân như PolicyForm: khuôn + params, ngày áp theo Từ ngày, lý do = tên — mô tả, không chọn chi nhánh ⇒ rỗng', () => {
    let f = themMaBang(form('bxgy', { description: 'Tết', dateOn: true, validFrom: '2027-01-05' }), MUA, '110011001').f;
    f = themMaBang(f, QUA, '110011002').f;
    expect(apTu(f)).toBe('2027-01-05');
    const b = thanCtkm(f, true);
    expect(b).toMatchObject({ key: 'TGS_1226_01', ruleContract: 'sale.promo.buy_x_get_y@2', effectiveFrom: '2027-01-05', branchCodes: ['07001'], reason: 'Mua 2 tặng 1 — Tết', quota: null, submit: true });
    expect(b.params).toMatchObject({ buy: { items: [{ sku: '110011001', qty: 1 }], mode: 'each' }, get: { options: [{ sku: '110011002', qty: 1 }], choose: 1 }, repeat: true, exclusive: true });
    expect(thanCtkm({ ...f, branchCodes: [] }, false)).toMatchObject({ branchCodes: [], submit: false });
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

// [2026-12-24 02:53 PM kiennt] NT-HT-007 — danh sách theo trạng thái, mở nháp sửa tiếp, số lẻ, chủ nhật (đóng góp)
describe('NT-HT-007 — CTKM: danh sách và sửa tiếp', () => {
  const P = 'sale.promo.buy_x_get_y@2';
  const nd = { buy: { items: [{ sku: 'A', qty: 2 }], mode: 'each' }, get: { options: [{ sku: 'A', qty: 1 }], choose: 1 }, repeat: true };
  const so = (policyKey: string, v: object): SoCs => ({ policyKey, ruleContract: P, current: 1, versions: [{ version: 1, effectiveFrom: '2026-12-01', effectiveTo: null, status: 'published', reason: `Tên ${policyKey} — ghi chú`, ...v }] });
  it('chia Đang chạy / Sắp chạy / Đã hết, lọc chi nhánh, bỏ nội dung không đọc được', () => {
    const ds = [so('CHAY', {}), so('SAP', { effectiveFrom: '2027-01-05' }), so('HET', { effectiveTo: '2026-12-10' }), so('KHAC', { scope: { branchCodes: ['07002'] } }), so('RONG', {})];
    expect(maDocThem(ds, [{ policyKey: 'CHAY', params: nd }, { policyKey: 'KHAC', params: nd }], NAY)).toEqual([{ key: 'SAP', at: '2027-01-05' }, { key: 'HET', at: '2026-12-10' }, { key: 'RONG', at: NAY }]);
    const x = chuongTrinhCua(ds, ['CHAY', 'SAP', 'HET', 'KHAC'].map((policyKey) => ({ policyKey, params: nd })), '07001', NAY);
    expect(x.map((d) => [d.key, d.nhom, d.ten])).toEqual([['SAP', 'sap', 'Tên SAP'], ['CHAY', 'chay', 'Tên CHAY'], ['HET', 'het', 'Tên HET']]);
  });
  it('nháp ghi ra rồi mở lại giữ nguyên nội dung; số lẻ không bị nhân 10', () => {
    const f = form('ck', { weekdaysOn: true, weekdays: [6, 7], ckRows: [{ sku: 'A', unitName: '', unitRatio: '', hsdMode: '', hsdValue: '', fromQty: '1', pct: '2,5', amount: '', maxDiscount: '' }] });
    const b = thanCtkm(f, false);
    expect(b.params).toMatchObject({ conditions: { weekdays: [6, 7] }, lines: [{ sku: 'A', pct: 2.5 }] });
    const d = { ...b, id: '1', status: 'draft', branchCodes: ['07001'], reason: b.reason ?? '' } as unknown as BanNhap;
    const g = tuNhap(d, NAY)!;
    expect(g.ckRows[0]!.pct).toBe('2,5');
    expect(thanCtkm(g, false).params).toEqual(b.params);
    expect([suaDuocNhap(d), suaDuocNhap({ ...d, status: 'rejected' }), suaDuocNhap({ ...d, status: 'pending' })]).toEqual([true, true, false]);
  });
  it('khoảng ngày gọn: cùng năm bỏ năm ngày đầu, khác năm giữ, không hạn', () => {
    expect(khoangNgay('2026-12-24', '2026-12-31', 'không hạn')).toBe('24/12 – 31/12/2026');
    expect(khoangNgay('2026-12-24', '2027-01-05', 'không hạn')).toBe('24/12/2026 – 05/01/2027');
    expect(khoangNgay('2026-12-20', '', 'không hạn')).toBe('20/12/2026 – không hạn');
  });
});

// [2026-12-24 05:13 PM kiennt] NT-HT-007 — hạn mức số lượng và ngân sách ghi trên điện thoại (đóng góp)
describe('NT-HT-007 — CTKM: hạn mức', () => {
  it('ghép vào hạn mức gốc: sửa mức tổng, mức riêng chi nhánh khai ở máy tính giữ nguyên', () => {
    const goc = { gift: { total: 100, perBranch: 10, branches: { '07001': 5 } }, budget: 1_000_000 } as unknown as Parameters<typeof ghepHanMuc>[0];
    expect(docHanMuc(goc, 'bxgy')).toEqual({ sl: '100', ns: '1000000' });
    expect(ghepHanMuc(goc, 'bxgy', { sl: '50', ns: '' })).toEqual({ gift: { total: 50, perBranch: 10, branches: { '07001': 5 } } });
    expect(ghepHanMuc(goc, 'bxgy', { sl: '', ns: '2000000' })).toEqual({ gift: { perBranch: 10, branches: { '07001': 5 } }, budget: 2_000_000 });
  });
  it('loại giảm giá: mức số lượng là số hàng được giảm; để trống cả hai ⇒ không gửi hạn mức', () => {
    expect(ghepHanMuc(undefined, 'ck', { sl: '20', ns: '' })).toEqual({ discountQty: { total: 20 } });
    expect(ghepHanMuc(undefined, 'ck', { sl: '', ns: '' })).toBeUndefined();
    const f = themMaBang(form('bxgy'), MUA, 'A').f;
    expect(thanCtkm(f, false, { budget: 500 }).quota).toEqual({ limits: { budget: 500 } });
    expect(thanCtkm(f, false).quota).toBeNull();
  });
});

// [2026-12-25 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-143/NT-BH-144: combo trên điện thoại — nhiều mức combo % / đ, Combo giá cố định chỉ xem (đóng góp)
describe('NT-BH-143/144 — combo trên điện thoại', () => {
  it('Combo bộ sản phẩm: nhiều mức combo, mỗi mức % hoặc đ mỗi SP, đi thẳng vào pool_combo@3', () => {
    const f = form('pool', { poolRows: [{ sku: 'A', unitName: '', unitRatio: '' }, { sku: 'B', unitName: '', unitRatio: '' }, { sku: 'C', unitName: '', unitRatio: '' }], poolOnly: 'combo',
      poolComboTiers: [{ minDistinct: '3', pct: '', amount: '5000' }, { minDistinct: '2', pct: '10', amount: '' }] });
    expect(loiBuoc(f)[4]).toEqual([]);
    const th = thanCtkm(f, true);
    expect(th.ruleContract).toBe('sale.promo.pool_combo@3');
    expect(th.params.comboTiers).toEqual([{ minDistinct: 2, pct: 10 }, { minDistinct: 3, amountPerUnit: 5000 }]);
  });
  it('Combo giá cố định: không có bảng sửa trên điện thoại, mã trong các bộ vẫn tra được tên', () => {
    expect(bangCua('combo_fixed')).toEqual([]);
    const f = form('combo_fixed', { bundles: [{ code: 'BO1', name: 'Bộ lẩu', price: '200000', maxTimes: '', rows: [{ ...emptyQty(), sku: 'BI' }, { ...emptyQty(), sku: 'THIT', unitName: 'kg', unitRatio: '1', qty: '0,5' }] }] });
    expect(maTrongForm(f)).toEqual(['BI', 'THIT']);
  });
});
