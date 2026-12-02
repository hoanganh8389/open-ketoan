// @bizcity-layer D modules/mua-hang
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 §3.7: màn HT21 Cấu hình AI — xem (cấu hình, lịch sử, mẫu học), sửa (cấu hình, khoá, mẫu học), nhận diện (đóng góp)
import { dangKyManHinh, type LenhGac } from '../../../modules/access/man-hinh.js';

const L = (method: LenhGac['method'], url: string): LenhGac => ({ method, url });
dangKyManHinh({
  key: 'mua-hang.ai', ma: 'HT21', nhom: 'Hệ thống', nhan: 'Cấu hình AI', duongDan: '/he-thong/ai',
  thaoTac: {
    xem: { quyen: 'mua-hang:ai-xem', nhan: 'Xem cấu hình, lịch sử nhận diện, mẫu học', loai: 'xem', lenh: [L('GET', '/api/v1/ai/cau-hinh'), L('GET', '/api/v1/ai/nhat-ky'), L('GET', '/api/v1/ai/nhat-ky/:id'), L('GET', '/api/v1/ai/mau-hoc'), L('GET', '/api/v1/ai/mau-hoc/goi-y')] },
    sua: { quyen: 'mua-hang:ai-cau-hinh', nhan: 'Sửa cấu hình, đặt khoá API, thử kết nối, mẫu học', loai: 'ghi', lenh: [L('PUT', '/api/v1/ai/cau-hinh'), L('POST', '/api/v1/ai/thu-ket-noi'), L('PUT', '/api/v1/ai/mau-hoc')] },
    nhanDien: { quyen: 'mua-hang:ai-nhan-dien', nhan: 'Nhận diện văn bản từ bản scan', loai: 'ghi', lenh: [L('GET', '/api/v1/ai/trang-thai'), L('POST', '/api/v1/ai/hop-dong/nhan-dien'), L('POST', '/api/v1/ai/nhat-ky/:id/ap-dung'), L('POST', '/api/v1/ai/hop-dong/gan')] },
  },
});
