// [2026-12-24 11:11 AM kiennt] NT-HT-007 — GĐ3: đầu màn + lời báo dùng chung cho các màn điện thoại (đóng góp)
import { Fragment, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useWorkBranch } from '@/lib/workBranch';
import { useBranches } from '@/components/filters';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { ApiError } from '@/lib/api';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { HinhVe } from './HinhVe';

/** Tên chi nhánh đang làm (chưa tải xong thì mã). */
export function useTenCn(): { cn: string; tenCn: string } {
  const cn = useWorkBranch();
  return { cn, tenCn: useBranches().data?.find((b) => b.code === cn)?.name ?? cn };
}

// [2026-12-24 02:37 PM kiennt] NT-HT-007 — đầu màn theo bản vẽ: nút về hình mũi tên, tên màn bên trái, dòng phụ dưới tên, bên phải là nút / nhãn (đóng góp)
/** Tên chi nhánh theo mã (không có tên thì trả mã). */
export function useTenChiNhanh(): (ma: string) => string {
  const ds = useBranches().data;
  return (ma) => ds?.find((b) => b.code === ma)?.name ?? ma;
}

// [2026-12-24 05:02 PM kiennt] NT-HT-007 — mở phiếu từ "Chờ bạn xử lý" thì nút về trở lại trang chủ (đóng góp)
/** Trạng thái gắn vào đường dẫn khi mở một màn từ trang chủ: nút về trở lại trang chủ thay vì danh sách. */
export const TU_TRANG_CHU = { ve: GOC_DI_DONG };

/** Chi nhánh được làm việc: gán tại chi nhánh thì chỉ các chi nhánh đó, không giới hạn thì mọi chi nhánh đang dùng. */
export function useChiNhanhCuaToi() {
  const all = useBranches();
  const mine = useMyBranches();
  return { ds: (all.data ?? []).filter((b) => b.isActive && (!mine || mine.includes(b.code))), dangTai: all.isLoading };
}

/** Đầu màn: nút về (mặc định trang chủ), tên màn, dòng phụ, phần bên phải (nút, nhãn trạng thái). */
export function DauMan({ tieuDe, phu, ve: veGoc = GOC_DI_DONG, onVe, phai, children }: { tieuDe: string; phu?: ReactNode; ve?: string; onVe?: () => void; phai?: ReactNode; children?: ReactNode }) {
  const t = useChuDiDong();
  const ve = (useLocation().state as { ve?: string } | null)?.ve ?? veGoc;
  const nhan = !onVe && ve === GOC_DI_DONG ? t('didong:xt.ve') : t('didong:chung.quay_lai');
  return (
    <header className="dd-dau">
      <div className="dd-dau-hang">
        {onVe
          ? <button type="button" className="dd-ve" aria-label={nhan} title={nhan} onClick={onVe}><HinhVe k="ve" net={2.2} /></button>
          : <Link to={ve} className="dd-ve" aria-label={nhan} title={nhan}><HinhVe k="ve" net={2.2} /></Link>}
        <div className="dd-dau-ten"><h1>{tieuDe}</h1>{phu && <span>{phu}</span>}</div>
        {phai && <span className="dd-dau-phai">{phai}</span>}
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

/** Nơi đi → nơi đến. */
export function Tuyen({ tu, den }: { tu: string; den: string }) {
  return <div className="dd-tuyen"><b>{tu}</b><HinhVe k="mui-ten" co={16} /><b>{den}</b></div>;
}

/** Bảng nhãn – nội dung của phần đầu phiếu; dòng không có nội dung thì bỏ. */
export function BangTin({ dong }: { dong: [string, ReactNode][] }) {
  return (
    <dl className="dd-tt-bang">
      {dong.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
    </dl>
  );
}

/** Màn chỉ có đầu + câu báo (đang tải / lỗi). */
export function ManCho({ tieuDe, ve, loi }: { tieuDe: string; ve?: string; loi?: string }) {
  const t = useChuDiDong();
  return (
    <div className="dd-trang">
      <DauMan tieuDe={tieuDe} ve={ve} />
      <main className="dd-than">{loi ? <div className="dd-bao dd-bao-loi">{loi}</div> : <div className="dd-tai">{t('didong:dang_tai')}</div>}</main>
    </div>
  );
}
