// [2026-11-30 04:00 AM Nguyễn Văn Thủy] GĐ15 theo ảnh mẫu (chuẩn toàn ERP): CHẾ ĐỘ XEM = nhóm "nhãn – giá trị" dạng chữ, không ô nhập bị khoá; trường trống không hiện (đóng góp)
/**
 * XemNhom: khung một nhóm thông tin (tiêu đề + nút phụ tuỳ chọn) gồm một hoặc hai cột dòng nhãn – giá trị.
 * Dòng có giá trị rỗng (null / '' / undefined) tự ẩn. Dùng chung cho mọi màn chi tiết (hợp đồng, chứng từ, danh mục).
 */
import type { ReactNode } from 'react';
import './xem-nhom.css';

export type DongXem = [string, ReactNode | null | undefined, string?];
const coGiaTri = (x: ReactNode | null | undefined) => x !== null && x !== undefined && x !== '' && x !== false;

export function XemCot({ dong }: { dong: DongXem[] }) {
  const ds = dong.filter(([, x]) => coGiaTri(x));
  if (!ds.length) return null;
  return <dl className="xem-cot">{ds.map(([nhan, x, tip]) => <div key={nhan} className="xem-dong"><dt title={tip}>{nhan}</dt><dd>{x}</dd></div>)}</dl>;
}

export function XemNhom({ tieuDe, icon, nut, children, cot, className }: { tieuDe: ReactNode; icon?: ReactNode; nut?: ReactNode; children?: ReactNode; /** Một hoặc hai cột dòng nhãn – giá trị. */ cot?: DongXem[][]; className?: string }) {
  return (
    <section className={`xem-nhom ${className ?? ''}`}>
      <div className="xem-dau">{icon}<b>{tieuDe}</b>{nut && <span className="xem-nut">{nut}</span>}</div>
      {cot && <div className={`xem-luoi ${cot.length > 1 ? 'hai' : ''}`}>{cot.map((d, i) => <XemCot key={i} dong={d} />)}</div>}
      {children}
    </section>
  );
}
