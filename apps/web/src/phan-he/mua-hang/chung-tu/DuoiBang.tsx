// [2026-12-13 Nguyễn Văn Thủy] UXMH — phần dưới bảng hàng theo bố cục chuẩn: bên trái nút dòng (Thêm dòng · Thêm ghi chú · Xóa hết dòng),
//   mã / đường dẫn tra cứu hoá đơn điện tử, ô đính kèm; bên phải khối tổng (tiền hàng, chiết khấu, thuế, thanh toán, chi phí mua, giá trị nhập kho) (đóng góp)
import type { ReactNode } from 'react';
import { Paperclip } from 'lucide-react';
import { num } from '@/lib/format';

export interface DongTong { nhan: string; so: number; dam?: boolean; title?: string; an?: boolean }

export function DuoiBang({ tep, readOnly, onThemDong, onThemGhiChu, onXoaHet, nutThem, maTraCuu, linkTraCuu, onTraCuu, coTraCuu, onDinhKem, soTep, tong, phu }: {
  /** Ô tệp đính kèm thật (kéo thả + danh sách); trống = nút mở hộp đính kèm. */
  tep?: ReactNode;
  readOnly: boolean;
  onThemDong?: () => void;
  onThemGhiChu?: () => void;
  onXoaHet?: () => void;
  /** Nút thêm khác (vd. Phân bổ chiết khấu). */
  nutThem?: ReactNode;
  maTraCuu?: string;
  linkTraCuu?: string;
  onTraCuu: (x: { maTraCuu?: string; linkTraCuu?: string }) => void;
  coTraCuu: boolean;
  onDinhKem: () => void;
  soTep: number;
  tong: DongTong[];
  /** Dòng nhỏ dưới khối tổng (hạn thanh toán, ứng trước…). */
  phu?: string[];
}) {
  const vnd = (n: number) => num(Math.round(n));
  return (
    <div className="db-khung">
      <div className="db-trai">
        {!readOnly && <div className="db-nut">
          {onThemDong && <button type="button" className="ct-link" onClick={onThemDong} title="Thêm một dòng trắng vào bảng — gõ mã, tên hàng ngay tại dòng (mở hộp tìm hàng: nút + Thêm hàng hoặc F3)">+ Thêm dòng</button>}
          {onThemGhiChu && <button type="button" className="ct-link" onClick={onThemGhiChu} title="Thêm một dòng chữ ghi chú vào bảng (sau dòng đang chọn) — in trên chứng từ, không tính tiền">Thêm ghi chú</button>}
          {onXoaHet && <button type="button" className="ct-link" onClick={onXoaHet} title="Xoá mọi dòng hàng và dòng ghi chú của chứng từ">Xóa hết dòng</button>}
          {nutThem}
        </div>}
        {coTraCuu && <div className="db-tra-cuu">
          <label>Mã tra cứu HĐĐT</label>
          <input className="input" value={maTraCuu ?? ''} disabled={readOnly} title={readOnly ? 'Đang xem — bấm Sửa để nhập' : undefined} placeholder="Mã tra cứu trên hoá đơn điện tử" onChange={(e) => onTraCuu({ maTraCuu: e.target.value, linkTraCuu })} />
          <label>Đường dẫn tra cứu HĐĐT</label>
          <span className="db-link">
            <input className="input" value={linkTraCuu ?? ''} disabled={readOnly} title={readOnly ? 'Đang xem — bấm Sửa để nhập' : undefined} placeholder="https://…" onChange={(e) => onTraCuu({ maTraCuu, linkTraCuu: e.target.value })} />
            {linkTraCuu && /^https?:\/\//i.test(linkTraCuu) && <a className="ct-link" href={linkTraCuu} target="_blank" rel="noreferrer" data-view-ok title="Mở trang tra cứu hoá đơn">Mở</a>}
          </span>
        </div>}
        <div className="db-tep">
          <div className="db-tep-dau"><Paperclip size={14} /> <b>Đính kèm</b>{soTep > 0 && <span className="muted"> ({soTep} tệp)</span>}</div>
          {tep ?? <button type="button" className="db-tha" data-view-ok onClick={onDinhKem} title="Tệp của chứng từ (hoá đơn, biên bản…) và tệp của nhà cung cấp">Kéo / thả tệp vào đây hoặc bấm vào đây</button>}
        </div>
      </div>
      <div className="db-phai">
        {/* [2026-12-21 08:47 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt E: khối tổng là cặp nhãn – số, không phải bảng dữ liệu → danh sách mô tả <dl>; giữ cỡ chữ, khoảng cách, dòng đậm như .db-tong (đóng góp) */}
        <dl className="db-tong" style={{ display: 'grid', gridTemplateColumns: '1fr auto', columnGap: 12, margin: 0 }}>
          {tong.filter((t) => !t.an).map((t) => {
            const st = { padding: '5px 0', margin: 0, fontWeight: t.dam ? 700 : 420 } as const;
            return <div key={t.nhan} className={t.dam ? 'dam' : undefined} title={t.title} style={{ display: 'contents' }}>
              <dt style={{ ...st, color: 'var(--c-ink)' }}>{t.nhan}</dt>
              <dd style={{ ...st, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{vnd(t.so)}</dd>
            </div>;
          })}
        </dl>
        {phu && phu.length > 0 && <div className="db-phu">{phu.map((x) => <span key={x}>{x}</span>)}</div>}
      </div>
    </div>
  );
}
