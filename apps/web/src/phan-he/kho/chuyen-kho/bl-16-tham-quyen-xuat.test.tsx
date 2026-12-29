// [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2: khối Thẩm quyền duyệt xuất trên phiếu chuyển kho
/**
 * Test màn (render tĩnh, dữ liệu gieo sẵn vào QueryClient, không gọi mạng). Bằng chứng UAT28, UAT29, UAT31, UAT32 là test API thật
 * apps/api/test/bl-16-tham-quyen-xuat.test.ts; ở đây chỉ kiểm màn nói đúng điều API trả về.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThamQuyenXuat, ketLuan, type ThamQuyen } from './ThamQuyenXuat';
import { installUiKit } from '@/lib/uiKitHost';
import { HanMucUyQuyen, coHan, type LanGan } from '../../../../../../modules/phan-quyen/web/uy-quyen/HanMucUyQuyen';

const ve = (status: string, t: ThamQuyen) => {
  const qc = new QueryClient();
  qc.setQueryData(['ck-tham-quyen', '7', null], t);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><ThamQuyenXuat id="7" status={status} /></QueryClientProvider>);
};
const goc: ThamQuyen = {
  quyen: 'kho:transfer-approve-issue', giaTri: 60_000_000, dongChuaGia: 0, skuChuaGia: [],
  giaiThich: { duoc: false, lyDo: 'AUTHZ-CONDITION', dieuKienTruot: { condition: 'amount_max', need: 50_000_000, have: 60_000_000 },
    buoc: [{ ok: true, step: 'catalog' }, { ok: true, step: 'assignments' }, { ok: false, step: 'condition' }] },
  nguoiDuyetDuoc: [{ id: '3', ten: 'Minh Giám Đốc' }], chuKyXuat: null,
};

describe('BL-16 lát 2 — Thẩm quyền duyệt xuất trên phiếu', () => {
  it('UAT28 phiếu nháp vượt hạn mức: nêu giá trị ước tính, hạn mức và người duyệt được, không hiện mã kỹ thuật', () => {
    const h = ve('draft', goc);
    for (const s of ['Thẩm quyền duyệt xuất', '60.000.000 đ', 'giá vốn bình quân gần nhất', 'vượt hạn mức duyệt 50.000.000 đ', 'Minh Giám Đốc', 'Vì sao?']) expect(h, s).toContain(s);
    expect(h).not.toContain('AUTHZ-');
  });

  it('được duyệt: không nêu người khác; dòng chưa có giá vốn thì nhắc hạn mức chưa xét đủ', () => {
    const h = ve('draft', { ...goc, giaTri: 0, dongChuaGia: 1, skuChuaGia: ['HANG-MOI'], giaiThich: { duoc: true, lyDo: 'AUTHZ-ALLOW', dieuKienTruot: null, buoc: [] } });
    expect(h).toContain('Duyệt xuất được phiếu này.');
    expect(h).toContain('1 dòng chưa có giá vốn (HANG-MOI)');
    expect(h).not.toContain('Người duyệt được');
  });

  it('UAT29 ngoài kho được giao: câu kết luận nói đúng bước', () => {
    expect(ketLuan({ ...goc, giaiThich: { duoc: false, lyDo: 'AUTHZ-NO-ALLOW', dieuKienTruot: null, buoc: [] } })).toMatch(/không có quyền duyệt xuất/);
    expect(ketLuan({ ...goc, giaiThich: { duoc: false, lyDo: 'AUTHZ-NO-ASSIGNMENT', dieuKienTruot: null, buoc: [] } })).toMatch(/chứa chi nhánh, kho xuất/);
  });

  it('UAT32 phiếu đã xuất: lúc ký "Đúng thẩm quyền", hôm nay "Không còn quyền" và giải thích chữ ký vẫn đúng; phiếu cũ "Không kết luận được"', () => {
    const ck = { nguoi: 'Bình Kho 106', luc: '2026-12-18T03:00:00.000Z', lucKy: 'dung' as const, lucKyNhan: 'Đúng thẩm quyền', phanCong: { role: 'vitri_giam_doc_chi_nhanh', amountMax: 50_000_000 }, buoc: [{ ok: true, step: 'allow' }], homNay: { conQuyen: false, lyDo: 'Không còn quyền' } };
    const h = ve('shipped', { ...goc, chuKyXuat: ck });
    for (const s of ['Thẩm quyền chữ ký xuất', 'Bình Kho 106', '18/12/2026', 'Đúng thẩm quyền', 'Không còn quyền', 'Chữ ký vẫn đúng', 'hạn mức duyệt 50.000.000 đ']) expect(h, s).toContain(s);
    expect(h).not.toContain('Thẩm quyền duyệt xuất');
    const cu = ve('shipped', { ...goc, chuKyXuat: { ...ck, lucKy: 'khong-ket-luan', lucKyNhan: 'Không kết luận được', phanCong: null, buoc: [], homNay: { conQuyen: true, lyDo: 'Còn quyền' } } });
    expect(cu).toContain('Không kết luận được');
    expect(cu).toContain('không kết luận đúng hay sai');
  });
});

// [2026-12-27 01:28 PM Johnny Chu - Chu Hoàng Anh] BL-16 — lát 2 phần B: mục hạn mức / uỷ quyền có hạn trong hộp Tài khoản (HT12)
describe('BL-16 lát 2 — Hạn mức duyệt và uỷ quyền có hạn (hộp Tài khoản)', () => {
  const lan = (x: Partial<LanGan>): LanGan => ({ id: '1', role: 'gd-cn', tenantRoleId: null, scopeType: 'branch', scopeId: '2', active: true, validFrom: '2026-12-01', validTo: null, ...x });
  const veHM = (ds: LanGan[]) => {
    installUiKit();
    const qc = new QueryClient();
    qc.setQueryData(['phan-quyen', 'lan-gan', '9'], { assignments: ds });
    qc.setQueryData(['phan-quyen', 'roles'], [{ id: '5', code: 'gd-cn', label: 'Giám đốc chi nhánh', isActive: true }]);
    qc.setQueryData(['phan-quyen', 'branches'], [{ id: '2', code: 'CN01', name: 'Chi nhánh 1' }]);
    qc.setQueryData(['phan-quyen', 'warehouses'], [{ id: '8', code: '106', name: 'Kho 106' }]);
    return renderToStaticMarkup(<QueryClientProvider client={qc}><HanMucUyQuyen userId="9" /></QueryClientProvider>);
  };

  it('chỉ liệt kê lần gán còn hiệu lực có hạn mức hoặc giờ hết', () => {
    expect(coHan(lan({ amountMax: 50_000_000 }))).toBe(true);
    expect(coHan(lan({ validUntil: '2026-12-27T10:00:00.000Z' }))).toBe(true);
    expect(coHan(lan({}))).toBe(false);
    expect(coHan(lan({ amountMax: 1, active: false }))).toBe(false);
  });

  it('UAT28 / UAT31: hiện vai trò, nơi, hạn mức bằng đồng, giờ hết theo giờ Việt Nam, có nút Thu hồi', () => {
    const h = veHM([lan({ amountMax: 50_000_000 }), lan({ id: '2', scopeType: 'warehouse', scopeId: '8', amountMax: null, validUntil: '2026-12-27T10:00:00.000Z' }), lan({ id: '3' })]);
    for (const s of ['Hạn mức duyệt và uỷ quyền có hạn', 'Giám đốc chi nhánh', 'CN01', '50.000.000 đ', '106', 'Không giới hạn', '17:00', 'Thu hồi', 'Hiệu lực đến']) expect(h, s).toContain(s);
    expect(h.match(/Thu hồi/g)).toHaveLength(2);
  });

  it('chưa có dòng nào: nói rõ, vẫn có ô giao', () => {
    const h = veHM([lan({})]);
    expect(h).toContain('Chưa có phân công nào có hạn mức hoặc giờ hết.');
    expect(h).toContain('Hạn mức duyệt (đ)');
  });
});
