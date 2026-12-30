// [2026-12-27 12:15 PM Johnny Chu - Chu Hoàng Anh] BL-15 lát 2 — màn DM16: tab Hồ sơ theo ngày, lịch chờ áp có nút huỷ, "Chưa khai" mở thẳng TI16; khung xem trước ảnh hưởng trong hộp sửa đơn vị
/**
 * Test màn (render tĩnh, dữ liệu gieo sẵn vào QueryClient, không gọi mạng). Bằng chứng UAT25–UAT27 là test API thật
 * apps/api/test/bl-15-ho-so-don-vi.test.ts; ở đây chỉ kiểm màn hiện đúng dữ liệu API trả về.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { HoSoDonVi, type HoSo, type Lich } from './HoSoDonVi';
import { AnhHuongDoiCap, type AnhHuong } from './AnhHuongDoiCap';
import { homNay } from './du-lieu';

const ve = (n: ReactNode, gieo: (qc: QueryClient) => void) => {
  const qc = new QueryClient();
  gieo(qc);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><MemoryRouter>{n}</MemoryRouter></QueryClientProvider>);
};

const hs: HoSo = {
  code: 'TD', name: 'CH Tam Dương', ngay: homNay(),
  quanLy: { ma: 'VP', ten: 'Vĩnh Phúc', canCu: 'khai-tai-don-vi', tu: null, tuNgay: '2027-01-01' },
  giaVon: { ma: 'PT', ten: 'Phú Thọ', canCu: 'ke-thua', tu: 'PT', tuNgay: null, ghiChu: 'Nhóm giá vốn chưa lưu theo ngày: đây là giá trị hiện tại.' },
  congNo: { ma: null, ten: null, canCu: 'chua-khai', tu: null, tuNgay: null },
  thue: { mst: '0101234567-002', ma: 'VP', ten: 'Vĩnh Phúc', canCu: 'ke-thua', tu: 'VP', tuNgay: null },
};
const lich: Lich[] = [{ code: 'TD', name: 'CH Tam Dương', loai: 'cha', validFrom: '2027-02-01', moi: 'CTY', cu: 'VP', nguoi: 'Chủ đơn vị', luc: '' }];

describe('BL-15 lát 2 — DM16 hồ sơ theo ngày', () => {
  it('bốn quan hệ nói rõ căn cứ và kế thừa từ đâu; giá vốn ghi là giá trị hiện tại; công nợ chưa khai dẫn thẳng TI16', () => {
    const h = ve(<HoSoDonVi code="TD" canWrite />, (qc) => {
      qc.setQueryData(['co-cau-ho-so', 'TD', homNay()], hs);
      qc.setQueryData(['co-cau-lich', 'TD'], { rows: lich });
    });
    for (const s of ['Cấp quản lý (thuộc)', 'Khai tại đơn vị', '01/01/2027', 'Nhóm giá vốn', 'Kế thừa', 'giá trị hiện tại', 'Đơn vị công nợ nội bộ', 'Chưa khai', '0101234567-002']) expect(h, s).toContain(s);
    expect(h).toContain(`href="/app/thiet-lap/don-vi-cong-no?loc=chua-khai&amp;date=${homNay()}"`);
  });

  it('thay đổi đã lên lịch hiện ngày, từ → sang, người lên lịch; có nút huỷ khi có quyền sửa, không có khi chỉ xem', () => {
    const gieo = (qc: QueryClient) => { qc.setQueryData(['co-cau-ho-so', 'TD', homNay()], hs); qc.setQueryData(['co-cau-lich', 'TD'], { rows: lich }); };
    const sua = ve(<HoSoDonVi code="TD" canWrite />, gieo);
    for (const s of ['Thay đổi đã lên lịch', '01/02/2027', 'Đổi cấp quản lý', 'CTY', 'Chủ đơn vị', 'Huỷ lịch']) expect(sua, s).toContain(s);
    expect(ve(<HoSoDonVi code="TD" canWrite={false} />, gieo)).not.toContain('Huỷ lịch');
  });
});

describe('BL-15 lát 2 — xem trước ảnh hưởng trong hộp sửa đơn vị', () => {
  const a: AnhHuong = {
    code: 'SD', ngay: '2027-01-02',
    quanLy: { truoc: 'PT', sau: 'VP', doi: true }, giaVon: { truoc: 'CTY', sau: 'CTY', doi: false },
    congNo: { truoc: 'PT', sau: 'VP', doi: true }, mst: { truoc: '0101234567-001', sau: '0101234567-002', doi: true },
    matPhamVi: [{ userId: '1', ten: 'Quản lý vùng Phú Thọ', vaiTro: 'QL vùng', vung: 'PT' }],
    themPhamVi: [{ userId: '2', ten: 'Quản lý vùng Vĩnh Phúc', vaiTro: 'QL vùng', vung: 'VP' }],
    viecMo: [],
    hangDangDi: [{ soPhieu: 'CK-001', ngay: '2026-12-27', tu: 'K1', den: 'SD', trangThai: 'shipped', sku: 'SUA', donVi: 'Hộp', conLai: 7 }],
    coChungTu: true,
    canhBao: [{ ma: 'KT06-C08', noiDung: 'Đơn vị công nợ và MST kê khai đổi giữa kỳ (02/01/2027).' }],
  };
  it('trước → sau từng quan hệ, người mất / thêm phạm vi, số hộp đang đi, cảnh báo giữa kỳ chỉ là nhắc', () => {
    const h = ve(<AnhHuongDoiCap code="SD" parentCode="VP" validFrom="2027-01-02" />, (qc) => { qc.setQueryData<AnhHuong>(['co-cau-anh-huong', 'SD', 'VP', null, '2027-01-02'], a); }); // [2026-12-27 07:39 PM Johnny Chu - Chu Hoàng Anh] BL-15 — sửa TS2345 làm npm run build hỏng trên main
    for (const s of ['Ảnh hưởng nếu lưu, tính từ ngày 02/01/2027', 'KT06-C08', 'alert alert-warn', 'Cấp quản lý', 'không đổi', 'Quản lý vùng Phú Thọ (QL vùng @ PT)', 'Quản lý vùng Vĩnh Phúc (QL vùng @ VP)', 'CK-001 K1 → SD: 7 Hộp SUA', 'theo ngày xuất']) expect(h, s).toContain(s);
    expect(h).not.toContain('alert-bad');
  });
});
