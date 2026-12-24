// [2026-12-24 11:11 AM kiennt] NT-HT-007 — GĐ3: đầu màn + lời báo dùng chung cho các màn điện thoại (đóng góp)
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useWorkBranch } from '@/lib/workBranch';
import { useBranches } from '@/components/filters';
import { ApiError } from '@/lib/api';
import { GOC_DI_DONG, useChuDiDong } from './khung';

/** Tên chi nhánh đang làm (chưa tải xong thì mã). */
export function useTenCn(): { cn: string; tenCn: string } {
  const cn = useWorkBranch();
  return { cn, tenCn: useBranches().data?.find((b) => b.code === cn)?.name ?? cn };
}

/** Đầu màn: nút về (mặc định trang chủ), tiêu đề, chữ phụ bên phải (thường là chi nhánh). */
export function DauMan({ tieuDe, ve = GOC_DI_DONG, phai, children }: { tieuDe: string; ve?: string; phai?: ReactNode; children?: ReactNode }) {
  const t = useChuDiDong();
  return (
    <header className="dd-dau dd-dau-man">
      <div className="dd-dau-hang">
        <Link to={ve} className="dd-nut-nho">{ve === GOC_DI_DONG ? t('didong:xt.ve') : t('didong:chung.quay_lai')}</Link>
        <h1>{tieuDe}</h1>
        <span className="dd-nhan">{phai}</span>
      </div>
      {children}
    </header>
  );
}

/** Lỗi máy chủ trả về → câu báo (403 nói rõ không có quyền; lỗi khác lấy câu của máy chủ). */
export function useCauLoi(): (e: unknown) => string {
  const t = useChuDiDong();
  return (e) => {
    if (e instanceof ApiError) return e.status === 403 ? t('didong:chung.khong_quyen') : e.message || t('didong:chung.loi');
    return t('didong:chung.loi');
  };
}

export const laKhongQuyen = (e: unknown) => e instanceof ApiError && e.status === 403;

// [2026-12-24 11:41 AM kiennt] NT-HT-007 — GĐ3: tấm trượt từ dưới lên dùng chung cho các màn điện thoại (sửa giá, chọn NCC, thông tin phiếu, sửa dòng) (đóng góp)
/** Tấm trượt từ dưới lên, phủ mờ phía sau. Đóng bằng nút trong tấm (không đóng khi chạm nền, tránh mất số đang nhập). */
export function TamDuoi({ nhan, children }: { nhan: string; children: ReactNode }) {
  return (
    // vf-ngoai-le: app điện thoại /m có khung riêng — tấm trượt từ dưới lên vừa ngón tay; Modal / NganTruot của bản máy tính dựng cho màn rộng
    <div className="dd-tam" role="dialog" aria-modal="true" aria-label={nhan}>
      <div className="dd-tam-than">{children}</div>
    </div>
  );
}

