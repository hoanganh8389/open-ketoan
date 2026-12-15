/**
 * Nhóm menu của phân hệ Quỹ (thanh bên trái + trang chủ phân hệ). Mục có path mở màn; mục không path = chưa làm.
 * Mã chức năng (ACC.., DM..) và khoá mục giữ nguyên (màn đã ghim không mất). Muốn nhóm hiện thêm ở phân hệ khác: thêm khoá
 * nhóm vào manifest của phân hệ đó.
 */
import type { MenuItem } from '@ketoan/contracts';

export const quyMenu: MenuItem[] = [
  // Phân hệ Quỹ: như nhóm Quỹ của HTsoft (Q1 Số dư quỹ, Q2 Chuyển tiền nội bộ, NH1 Số dư ngân hàng). Kế toán xác nhận
  // phiếu chuyển tiền ở đây; phiếu thu / chi / báo nợ / báo có và báo cáo quỹ là lối tắt (vẫn nằm ở phân hệ Kế toán).
  {
    key: 'quy-nghiep-vu',
    label: 'Nghiệp vụ quỹ',
    children: [
      // [2026-12-14 11:40 PM Nguyễn Văn Thủy] CHUNG-TU — màn gộp có thẻ: tiền mặt / tiền gửi / chuyển tiền / đề nghị chi (đóng góp)
      // [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — bỏ màn gộp Chứng từ quỹ: tiền mặt và tiền gửi tách hai nhóm như tài liệu 57 (đóng góp)
      { key: 'q-chuyen-tien', label: 'Chuyển tiền nội bộ', path: '/quy/phieu-chuyen-tien', code: 'Q2' },
      { key: 'q-thu-chi', label: 'Thu, chi tiền', path: '/quy/thu-chi', code: 'ACC51' },
      { key: 'q-thu-chi-tg', label: 'Thu, chi tiền gửi', path: '/quy/thu-chi-tien-gui', code: 'ACC54' },
      { key: 'q-phieu-thu', label: 'Phiếu thu', path: '/nghiep-vu/phieu-thu', code: 'ACC51' },
      { key: 'q-phieu-chi', label: 'Phiếu chi', path: '/nghiep-vu/phieu-chi', code: 'ACC52' },
      { key: 'q-phieu-bao-no', label: 'Uỷ nhiệm chi', path: '/nghiep-vu/phieu-bao-no', code: 'ACC53' },
      { key: 'q-phieu-bao-co', label: 'Thu tiền gửi', path: '/nghiep-vu/phieu-bao-co', code: 'ACC54' },
    ],
  },
  {
    key: 'quy-bao-cao',
    label: 'BC Quỹ & ngân hàng',
    children: [
      { key: 'q-so-du-tien', label: 'Bảng kê số dư tiền', path: '/quy/so-du-tien', code: 'ACC80' },
      { key: 'q-so-quy', label: 'BC Sổ quỹ tiền mặt', path: '/quy/so-quy-tien-mat', code: 'ACC55' },
      { key: 'q-so-tien-gui', label: 'BC Tiền gửi ngân hàng', path: '/quy/so-tien-gui', code: 'ACC56' },
      { key: 'q-nk-thu-tien', label: 'Sổ nhật ký thu tiền', path: '/quy/nhat-ky-thu-tien', code: 'ACC72' },
      { key: 'q-nk-chi-tien', label: 'Sổ nhật ký chi tiền', path: '/quy/nhat-ky-chi-tien', code: 'ACC73' },
      { key: 'q-ct-quy', label: 'Sổ kế toán chi tiết quỹ TM', path: '/quy/so-chi-tiet-quy', code: 'ACC76' },
      { key: 'q-so-du-ngan-hang', label: 'Bảng kê số dư ngân hàng', path: '/quy/so-du-ngan-hang', code: 'ACC96' },
      { key: 'q-chuyen-tien-noi-bo', label: 'Sổ chi tiết chuyển tiền nội bộ', path: '/quy/chuyen-tien-noi-bo', code: 'ACC97' },
      { key: 'q-dong-tien', label: 'Dòng tiền', path: '/quy/dong-tien', code: 'ACC98' },
    ],
  },
];
