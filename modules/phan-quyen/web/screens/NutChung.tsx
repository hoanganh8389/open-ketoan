// [2026-12-22 08:10 PM Nguyễn Văn Thủy] HT12-CHUAN — nút Thêm ▾ (lớp CSS chung nut-tao / vf-split-menu) và cột Chức năng hàng biểu tượng ghim phải như mẫu tham khảo (đóng góp)
/** Nút dùng chung của HT12: Thêm ▾ (việc phụ vào mũi tên) và cột Chức năng (hàng biểu tượng), ghim mép phải bảng. */
import type { ReactNode } from 'react';
import type { GridColumn } from '@ketoan/ui-kit';

export interface Viec { nhan: string; onClick: () => void; an?: boolean }
/** Biểu tượng nét mảnh (kiểu lucide) cho cột Chức năng — chữ hiện khi rê chuột, đỡ rối mắt. */
const NET: Record<'xem' | 'sua' | 'chep' | 'tat', ReactNode> = {
  xem: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  sua: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
  chep: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  tat: <><path d="M12 2v10" /><path d="M18.4 6.6a9 9 0 1 1-12.8 0" /></>,
};
export interface NutIcon extends Viec { icon: keyof typeof NET }
/** Ô Chức năng: một hàng biểu tượng nhỏ (Xem / Sửa / Nhân bản / Vô hiệu), chú thích khi rê chuột. */
export function OChucNang({ ds }: { ds: NutIcon[] }): ReactNode {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      {ds.filter((v) => !v.an).map((v) => (
        <button key={v.icon} type="button" title={v.nhan} aria-label={v.nhan} onClick={v.onClick}
          style={{ border: 0, background: 'none', padding: 2, cursor: 'pointer', color: 'var(--xanh, #2457b3)', lineHeight: 0 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{NET[v.icon]}</svg>
        </button>
      ))}
    </span>
  );
}

/** Cột Chức năng ghim mép phải (bảng chung hiểu `ghim`; mặt tiền ui-kit chưa khai nên gắn qua đối tượng phụ). */
const GHIM_PHAI = { ghim: 'phai', noExport: true } as object;
export function cotChucNang<T>(render: (row: T) => ReactNode): GridColumn<T> {
  return { key: '_cn', header: 'Chức năng', width: 110, noSort: true, noFilter: true, render, ...GHIM_PHAI };
}

/** Nút làm mới (biểu tượng mũi tên vòng) — mọi thẻ của HT12 cùng một kiểu. */
// [2026-12-23 01:45 AM Nguyễn Văn Thủy] HT12-CHUAN — nút bánh răng mở hộp Cài đặt của màn (đóng góp)
export function NutCaiDat({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn btn-sm" title="Cài đặt" aria-label="Cài đặt" onClick={onClick} style={{ lineHeight: 0, padding: '5px 8px' }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </svg>
    </button>
  );
}

export function NutLamMoi({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn btn-sm" title="Làm mới" aria-label="Làm mới" onClick={onClick} style={{ lineHeight: 0, padding: '5px 8px' }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M21 3v5h-5" /><path d="M3 21v-5h5" />
      </svg>
    </button>
  );
}
