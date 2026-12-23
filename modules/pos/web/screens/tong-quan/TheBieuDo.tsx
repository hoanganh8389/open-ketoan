/** BH16 thẻ Tổng quan (NT-BH-083 C2): khung thẻ biểu đồ có "Xem bảng", thanh ngang, cột theo giờ — tự vẽ bằng HTML, không thêm thư viện. */
// [2026-12-03 05:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-083: thẻ biểu đồ BH16 (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState, type ReactNode } from 'react';
import { useT, Modal } from '@ketoan/ui-kit';
import { gioText, type Gio, type Thanh } from './bieu-do';

// [2026-12-14 11:40 AM Võ Hoàng] NT-BH-123: cùng màu / khung thẻ với BH29 (biến --bd-* của khung .bd; ngoài khung → màu chung) (đóng góp)
const MAU = 'var(--bd-teal, var(--brand-600, #1f66a3))';
const NEN = 'var(--bd-soft, var(--line-soft, #edf1f5))';
const TRONG = 'Chưa có doanh thu trong kỳ';

/** Một thẻ biểu đồ: tiêu đề + nút "Xem bảng" (mở bảng đầy đủ: lọc, tổng cộng, Xuất Excel). */
export function TheBieuDo({ title, hint, table, children }: { title: string; hint: string; table: ReactNode; children: ReactNode }) {
  const { t } = useT();
  const [mo, setMo] = useState(false);
  return (
    <section className="card" style={{ padding: 20, display: 'grid', gridTemplateRows: 'auto 1fr', gap: 14, minWidth: 0 }}>
      <div className="the-dau">
        {/* NT-BH-099 B8 (5): bớt chữ — giải thích ở chú thích rê chuột của tiêu đề */}
        <div className="tieu-de-the" title={hint} style={{ flex: 1, minWidth: 0, cursor: 'help' }}>{title} <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>ⓘ</span></div>
        <button type="button" className="btn" onClick={() => setMo(true)} title="Mở bảng đầy đủ (lọc, tổng cộng, Xuất Excel)">Xem bảng</button>
      </div>
      <div style={{ minWidth: 0 }}>{children}</div>
      {mo && (
        <Modal wide title={title} onClose={() => setMo(false)} footer={<button type="button" className="btn" onClick={() => setMo(false)}>{t('ui.close')}</button>}>
          <div className="full" style={{ minWidth: 0 }}>{table}</div>
        </Modal>
      )}
    </section>
  );
}

/** Thanh ngang xếp giảm: nhãn | thanh | số (+ tỷ trọng). Trỏ thanh xem đủ số. */
export function ThanhNgang({ items, money }: { items: Thanh[]; money: (n: number) => string }) {
  if (!items.length) return <div className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>{TRONG}</div>;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {items.map((x) => {
        const tip = [x.label, money(x.value), x.share !== null ? `${x.share.toLocaleString('vi-VN')} % tổng` : '', x.sub ?? ''].filter(Boolean).join(' · ');
        return (
          <div key={x.key} title={tip} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 34%) 1fr auto', gap: 8, alignItems: 'center', fontSize: 13 }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.label}</span>
            <span style={{ background: NEN, height: 12, borderRadius: 4 }}>
              <i style={{ display: 'block', height: '100%', borderRadius: 4, width: `${Math.max(1, x.width)}%`, background: MAU }} />
            </span>
            <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {money(x.value)}{x.share !== null && <span className="muted"> · {x.share.toLocaleString('vi-VN')} %</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Cột dọc doanh thu theo giờ (đủ dải giờ có bán); trỏ cột → dòng số ở trên. */
export function CotGio({ hours, money }: { hours: Gio[]; money: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...hours.map((h) => h.total));
  if (!hours.length || max <= 0) return <div className="muted" style={{ padding: '24px 0', textAlign: 'center' }}>{TRONG}</div>;
  const cur = hours.find((h) => h.hour === hover);
  const peak = hours.reduce((a, b) => (b.total > a.total ? b : a));
  return (
    <div>
      <div className="muted" style={{ fontSize: 12, height: 18 }}>
        {cur ? `${gioText(cur.hour)}: ${cur.orders} đơn · ${money(cur.total) || '0'}` : `Cao nhất ${gioText(peak.hour)}: ${money(peak.total)} — trỏ cột để xem`}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 160, borderBottom: '1px solid var(--line, #dfe5ec)' }} onMouseLeave={() => setHover(null)}>
        {hours.map((h) => (
          <div key={h.hour} onMouseEnter={() => setHover(h.hour)} title={`${gioText(h.hour)}: ${h.orders} đơn · ${money(h.total) || '0'}`}
            style={{ flex: 1, minWidth: 6, height: '100%', display: 'flex', alignItems: 'flex-end', cursor: 'default' }}>
            <i style={{ display: 'block', width: '100%', height: `${(h.total / max) * 100}%`, minHeight: h.total > 0 ? 2 : 0, background: MAU, borderRadius: '4px 4px 0 0', opacity: hover !== null && hover !== h.hour ? 0.55 : 1 }} />
          </div>
        ))}
      </div>
      <div className="muted" style={{ display: 'flex', gap: 2, fontSize: 11 }}>
        {hours.map((h, i) => <span key={h.hour} style={{ flex: 1, minWidth: 6, textAlign: 'center' }}>{hours.length <= 12 || i % 2 === 0 ? String(h.hour).padStart(2, '0') : ''}</span>)}
      </div>
    </div>
  );
}
