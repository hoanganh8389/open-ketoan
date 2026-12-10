// [2026-12-04 07:30 PM Nguyễn Văn Thủy] MH22 — kiểm chữ ký số XML hoá đơn: nguyên vẹn → hợp lệ; sửa nội dung → báo sai; đọc chứng thư (đóng góp)
// Dữ liệu: fixtures/hoa-don-ky-so-thu.xml — hoá đơn TT78 mẫu ký bằng chứng thư tự cấp (CN THU NGHIEM, UID=MST:0101234567), khoá không lưu trong repo.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kiemChuKyHoaDon } from '../src/phan-he/mua-hang/chu-ky-hoa-don.js';

const xml = readFileSync(join(__dirname, 'fixtures', 'hoa-don-ky-so-thu.xml'), 'utf8');

describe('kiểm chữ ký số hoá đơn', () => {
  it('hoá đơn nguyên vẹn: chữ ký người bán đúng, phủ phần dữ liệu hoá đơn, đọc được người ký / MST / hiệu lực', () => {
    const kq = kiemChuKyHoaDon(xml, '0101234567');
    expect(kq.loi).toBeUndefined();
    expect(kq.nguoiBan).toMatchObject({ toanVen: true, phuHoaDon: true, maSo: '0101234567', khopMaSo: true, nguoiKy: 'CONG TY TNHH THU NGHIEM KY SO' });
    expect(kq.nguoiBan!.hieuLucDen).toBeTruthy();
    expect(kq.cqt).toBeNull();
  });

  it('sửa một chữ số tiền sau khi ký → chữ ký không khớp nội dung', () => {
    const sua = xml.replace('<ThTien>1000000</ThTien>', '<ThTien>9000000</ThTien>');
    expect(sua).not.toBe(xml);
    const kq = kiemChuKyHoaDon(sua, '0101234567');
    expect(kq.nguoiBan!.toanVen).toBe(false);
    expect(kq.nguoiBan!.loaiLoi).toBe('noi_dung');
    expect(kq.nguoiBan!.lyDo).toMatch(/không khớp/i);
  });

  it('MST người bán khác MST trong chứng thư → khopMaSo false (đuôi chi nhánh được bỏ qua khi so)', () => {
    expect(kiemChuKyHoaDon(xml, '0109999999').nguoiBan!.khopMaSo).toBe(false);
    expect(kiemChuKyHoaDon(xml, '0101234567-002').nguoiBan!.khopMaSo).toBe(true);
  });

  it('XML không có phần chữ ký / không đọc được: báo lỗi, không báo hợp lệ', () => {
    expect(kiemChuKyHoaDon('<HDon><DLHDon Id="data"/></HDon>', '').loi).toMatch(/DSCKS/);
    const hong = kiemChuKyHoaDon(xml.replace(/<X509Certificate>[^<]+<\/X509Certificate>/, '<X509Certificate>khong-phai-chung-thu</X509Certificate>'), '0101234567');
    expect(hong.nguoiBan!.toanVen).toBe(false);
  });

  // [2026-12-03 05:40 PM Nguyễn Văn Thủy] MH22 — token ký DigestInfo không tham số NULL (RFC 4055 cho phép) → vẫn hợp lệ; sửa chữ ký → chu_ky_sai (đóng góp)
  it('chữ ký RSA mã DigestInfo không kèm NULL: vẫn kiểm được là hợp lệ', () => {
    const x2 = readFileSync(join(__dirname, 'fixtures', 'hoa-don-ky-so-thu-khong-null.xml'), 'utf8');
    const kq = kiemChuKyHoaDon(x2, '0101234567');
    expect(kq.phienBan).toBe(3);
    expect(kq.nguoiBan).toMatchObject({ toanVen: true, phuHoaDon: true });
    expect(kq.nguoiBan!.loaiLoi).toBeUndefined();
  });

  it('giá trị chữ ký bị đổi (nội dung nguyên vẹn) → chu_ky_sai, không phải chưa xác minh', () => {
    const sai = xml.replace(/<SignatureValue>(.)/, (_m, c: string) => `<SignatureValue>${c === 'A' ? 'B' : 'A'}`);
    const kq = kiemChuKyHoaDon(sai, '0101234567');
    expect(kq.nguoiBan!.toanVen).toBe(false);
    expect(kq.nguoiBan!.loaiLoi).toBe('chu_ky_sai');
  });
});
