// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099: BH18 còn 3 thẻ — thẻ theo quyền, địa chỉ cũ → chỗ mới, báo cáo theo quyền, nháp trong CTKM, tên thẻ kèm số chờ duyệt, chi tiết xem (đóng góp)
import { describe, expect, it } from 'vitest';
import { QUYEN_BAO_CAO, QUYEN_KIEM_SOAT, QUYEN_KM, baoCaoDuocXem, chuyenThe, diaChiViTri, moCtkmTuTongQuan, nhanTheCtkm, theDuocXem, viTriTuDiaChi } from '../web/screens/khuyen-mai/the-bh18.js';
import { demNhap, locHanMucCu } from '../web/screens/khuyen-mai/loc-chuong-trinh.js';
import { phamViCuaHang, phamViHang, thongTinChung } from '../web/screens/khuyen-mai/chi-tiet.js';
import { coTheDung, emptyFixed, emptyOld, emptyQty, formDung } from '../web/screens/khuyen-mai/old-types.js';
// [2026-12-07 01:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: ô chọn cột trái thay ô thẻ số (đóng góp)
import { mucTrangThaiCtkm, nhanMucChon } from '../web/screens/khuyen-mai/muc-chon.js';

const co = (...q: string[]) => (p: string) => q.includes(p);
const du = co(QUYEN_KM, QUYEN_BAO_CAO, QUYEN_KIEM_SOAT);

describe('NT-BH-099 — BH18 ba thẻ Tổng quan · CTKM · Báo cáo', () => {
  it('3.1 đủ quyền thấy 3 thẻ theo thứ tự; lệch chuẩn 1: không có quyền kiểm soát → không có Tổng quan, mở CTKM', () => {
    expect(theDuocXem(du).map((t) => t.label)).toEqual(['Tổng quan', 'CTKM', 'Báo cáo']);
    expect(theDuocXem(co(QUYEN_KM)).map((t) => t.key)).toEqual(['ctkm', 'bao-cao']);
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '', co(QUYEN_KM))?.the).toBe('ctkm');
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '', du)?.the).toBe('tong-quan');
  });

  it('3.2 địa chỉ cũ: kiem-soat → Tổng quan, nhap → CTKM Chờ duyệt, bao-cao → Báo cáo Theo hạn mức, bao-cao-km → Theo chương trình, BH24 → Chi phí; lệch chuẩn 3: han-muc → CTKM loại cũ', () => {
    const at = (s: string, p = '/app/pos/khuyen-mai') => viTriTuDiaChi(p, s, du);
    expect(at('?the=kiem-soat')).toEqual({ the: 'tong-quan', baoCao: null, loc: '' });
    expect(at('?the=nhap')).toEqual({ the: 'ctkm', baoCao: null, loc: 'pending' });
    expect(at('?the=km')).toEqual({ the: 'ctkm', baoCao: null, loc: '' });
    expect(at('?the=han-muc')).toEqual({ the: 'ctkm', baoCao: null, loc: 'han-muc-cu' });
    expect(at('?the=bao-cao')).toEqual({ the: 'bao-cao', baoCao: 'han-muc', loc: '' });
    expect(at('?the=bao-cao-km')).toEqual({ the: 'bao-cao', baoCao: 'theo-ct', loc: '' });
    expect(at('', '/app/pos/chi-phi-km')).toEqual({ the: 'bao-cao', baoCao: 'chi-phi-km', loc: '' });
    // tham số mới; trạng thái lạ bỏ qua; trạng thái chỉ ở thẻ CTKM
    expect(at('?the=bao-cao&bao-cao=quyet-toan-qua')).toEqual({ the: 'bao-cao', baoCao: 'quyet-toan-qua', loc: '' });
    expect(at('?the=ctkm&trang-thai=rejected')).toEqual({ the: 'ctkm', baoCao: null, loc: 'rejected' });
    expect(at('?the=ctkm&trang-thai=xoa')).toEqual({ the: 'ctkm', baoCao: null, loc: '' });
    expect(at('?the=tong-quan&trang-thai=pending')).toEqual({ the: 'tong-quan', baoCao: null, loc: '' });
  });

  it('3.8 / 3.9 báo cáo theo quyền: đủ quyền 4 báo cáo; không có pos:report thì không có Chi phí, Quyết toán quà; lệch chuẩn 2: chỉ pos:report', () => {
    expect(baoCaoDuocXem(du).map((b) => b.label)).toEqual(['Theo chương trình × cửa hàng', 'Theo hạn mức', 'Chi phí khuyến mại', 'Quyết toán quà', 'Nhật ký thay đổi CTKM']); // NT-BH-100 (D4)
    expect(baoCaoDuocXem(co(QUYEN_KM)).map((b) => b.key)).toEqual(['theo-ct', 'han-muc']);
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '?the=bao-cao&bao-cao=chi-phi-km', co(QUYEN_KM))?.baoCao).toBe('theo-ct');
    expect(theDuocXem(co(QUYEN_BAO_CAO)).map((t) => t.key)).toEqual(['bao-cao']);
  });

  it('3.4 / lệch chuẩn 4: tên thẻ kèm số chờ duyệt; đếm nháp theo trạng thái (đã duyệt chưa phát hành, đã phát hành không đếm)', () => {
    expect(nhanTheCtkm(2)).toBe('CTKM (2 chờ duyệt)');
    expect(nhanTheCtkm(0)).toBe('CTKM');
    expect(demNhap([{ status: 'pending' }, { status: 'pending' }, { status: 'draft' }, { status: 'rejected' }, { status: 'approved' }, { status: 'published' }]))
      .toEqual({ draft: 1, pending: 2, rejected: 1 });
  });

  it('3.7 chương trình có hạn mức cửa hàng cũ lọc theo kỳ + chi nhánh (cửa hàng = các cửa hàng có hạn mức)', () => {
    const p = (code: string, validFrom: string, validTo: string, shops: string[]) => ({ code, validFrom, validTo, quotas: shops.map((branchCode) => ({ branchCode })) });
    const rows = [p('A', '2026-11-01', '2026-11-30', ['CN01']), p('B', '2026-12-01', '2026-12-31', ['CN02']), p('C', '2026-12-05', '2026-12-20', ['CN01', 'CN03'])];
    expect(locHanMucCu(rows, {}).map((r) => r.code)).toEqual(['A', 'B', 'C']);
    expect(locHanMucCu(rows, { from: '2026-12-01', to: '2026-12-07' }).map((r) => r.code)).toEqual(['B', 'C']);
    expect(locHanMucCu(rows, { from: '2026-12-01', to: '2026-12-07', branches: 'CN01' }).map((r) => r.code)).toEqual(['C']);
  });

  it('3.5 chi tiết xem: thông tin chung + phạm vi cửa hàng + hàng / quà theo loại', () => {
    const f = { ...emptyOld('fixed', '2026-12-07'), key: 'TGS_1226_01', name: 'Sữa cận date', dateOn: true, validFrom: '2026-12-01', validTo: '',
      fixedRows: [{ ...emptyFixed(), sku: 'SUA330', price: '50000', hsdMode: 'days' as const, hsdValue: '30' }], branchCodes: ['CN01', 'CN02'] };
    const chung = thongTinChung(f);
    expect(chung.find((x) => x.muc === 'Loại')?.giaTri).toBe('Giảm giá cố định');
    expect(chung.find((x) => x.muc === 'Thời gian')?.giaTri).toBe('01/12/2026 → không hạn');
    expect(phamViCuaHang(f)).toBe('CN01, CN02');
    expect(phamViCuaHang({ branchCodes: [] })).toBe('Mọi cửa hàng');
    expect(phamViHang(f)[0]).toEqual({ muc: 'SUA330', giaTri: 'từ 1: giá mới 50.000đ · HSD còn ≤ N ngày: 30' });
    const g = { ...emptyOld('bxgy', '2026-12-07'), buyRows: [{ ...emptyQty(), sku: 'A', qty: '2' }], giftRows: [{ ...emptyQty(), sku: 'B', qty: '1' }] };
    expect(phamViHang(g)).toEqual([{ muc: 'Mua → tặng', giaTri: 'Mua 2 A → tặng 1 B' }]);
  });

  // [2026-12-07 01:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: CTKM chọn trạng thái ở một ô xổ xuống, số trong ngoặc; loại cũ chỉ hiện khi còn (đóng góp)
  it('B7 ô chọn Trạng thái của CTKM: đủ 8 mục + loại cũ khi còn, nhãn kèm số, màu chữ chờ duyệt / bị từ chối', () => {
    const list = mucTrangThaiCtkm({ running: 3, upcoming: 1, stopped: 2 }, { draft: 1, pending: 2, rejected: 0 }, 4);
    expect(list.map(nhanMucChon)).toEqual(['Tất cả (6)', 'Đang chạy (3)', 'Sắp chạy (1)', 'Đã ngừng (2)', 'Đã hết (0)', 'Nháp (1)', 'Chờ duyệt (2)', 'Bị từ chối (0)', 'Có hạn mức cửa hàng (4)']);
    expect(list.map((m) => m.key)).toEqual(['', 'running', 'upcoming', 'stopped', 'ended', 'draft', 'pending', 'rejected', 'han-muc-cu']);
    expect(list.find((m) => m.key === 'pending')?.tone).toBe('warn');
    expect(list.find((m) => m.key === 'rejected')?.tone).toBe('bad');
    expect(mucTrangThaiCtkm({}, { draft: 0, pending: 0, rejected: 0 }, null).map((m) => m.key)).not.toContain('han-muc-cu');
    expect(nhanMucChon({ key: 'x', label: 'Theo hạn mức' })).toBe('Theo hạn mức');
    expect(nhanMucChon({ key: 'x', label: 'Tiền giảm', count: 1250000 })).toBe('Tiền giảm (1.250.000)');
  });

  // [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: đổi thẻ giữ trạng thái từng thẻ; bấm đúp ở Tổng quan mở CTKM (đóng góp)
  it('B8 đổi thẻ giữ báo cáo đã chọn và lọc trạng thái CTKM; địa chỉ chỉ ghi phần của thẻ đang xem', () => {
    const bc = viTriTuDiaChi('/app/pos/khuyen-mai', '?the=bao-cao&bao-cao=han-muc', du)!;
    const sangCtkm = chuyenThe(bc, 'ctkm', 'theo-ct');
    expect(sangCtkm).toEqual({ the: 'ctkm', baoCao: 'han-muc', loc: '' });
    const loc = { ...sangCtkm, loc: 'pending' as const };
    expect(diaChiViTri(loc)).toBe('/app/pos/khuyen-mai?the=ctkm&trang-thai=pending');
    const sangTq = chuyenThe(loc, 'tong-quan', 'theo-ct');
    expect(diaChiViTri(sangTq)).toBe('/app/pos/khuyen-mai?the=tong-quan');
    expect(chuyenThe(sangTq, 'bao-cao', 'theo-ct')).toEqual({ the: 'bao-cao', baoCao: 'han-muc', loc: 'pending' });
    expect(chuyenThe(sangTq, 'ctkm', 'theo-ct').loc).toBe('pending');
    // Chưa chọn báo cáo nào → báo cáo mặc định (đầu tiên được xem)
    expect(chuyenThe({ the: 'ctkm', baoCao: null, loc: '' }, 'bao-cao', 'chi-phi-km')).toEqual({ the: 'bao-cao', baoCao: 'chi-phi-km', loc: '' });
    // Báo cáo Chi phí KM giữ đường BH24 khi đang xem; sang thẻ khác về đường BH18
    const cp = chuyenThe({ the: 'tong-quan', baoCao: 'chi-phi-km', loc: '' }, 'bao-cao', null);
    expect(diaChiViTri(cp)).toBe('/app/pos/chi-phi-km');
    expect(diaChiViTri(chuyenThe(cp, 'ctkm', null), '?xem=KM1')).toBe('/app/pos/khuyen-mai?xem=KM1&the=ctkm');
  });

  it('B8 bấm đúp dòng có mã chương trình ở Tổng quan → thẻ CTKM giữ lọc / báo cáo; mã trống → không đổi', () => {
    const tq = { the: 'tong-quan' as const, baoCao: 'han-muc' as const, loc: 'running' as const };
    expect(moCtkmTuTongQuan(tq, 'TGS_1226_01')).toEqual({ the: 'ctkm', baoCao: 'han-muc', loc: 'running' });
    expect(moCtkmTuTongQuan(tq, '')).toBeNull();
    expect(moCtkmTuTongQuan(tq, '  ')).toBeNull();
    expect(moCtkmTuTongQuan(tq, undefined)).toBeNull();
  });

  // [2026-12-07 04:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (6): nút Dừng thay ô tích Hủy/dừng (đóng góp)
  it('B8 (6) Dừng: bản dừng kết thúc hôm qua; nút chỉ khi sửa chương trình chưa dừng / hết', () => {
    const f = { ...emptyOld('ck', '2026-12-01'), key: 'TGS_1226_01' };
    expect(formDung(f, '2026-12-06')).toMatchObject({ dateOn: true, validFrom: '2026-12-01', validTo: '2026-12-06' });
    // Chưa chạy (Từ ngày sau hôm qua) → Từ ngày kéo về hôm qua (không Đến trước Từ)
    expect(formDung({ ...f, validFrom: '2026-12-10' }, '2026-12-06')).toMatchObject({ validFrom: '2026-12-06', validTo: '2026-12-06' });
    expect(coTheDung(f, true, '2026-12-07')).toBe(true);
    expect(coTheDung(f, false, '2026-12-07')).toBe(false);
    expect(coTheDung({ ...f, dateOn: true, validTo: '2026-12-06' }, true, '2026-12-07')).toBe(false);
    expect(coTheDung({ ...f, dateOn: true, validTo: '2026-12-07' }, true, '2026-12-07')).toBe(true);
  });
});
