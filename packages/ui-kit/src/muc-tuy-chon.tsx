// @bizcity-layer P ui-kit
// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C2): mục tuỳ chọn có ô tích dùng chung BH18 / BH19 / BH21 — ô của mục LUÔN HIỆN, xám và không nhập
// được tới khi tích; bấm vào vùng chưa mở thì ô tích của mục nháy đỏ ~1 giây kèm chữ "Tích để dùng"; bỏ tích thì xám lại. Giá trị có gửi đi hay không
// vẫn do hàm dựng tham số của màn quyết định (cờ đang tích) — component chỉ là giao diện. Style nội tuyến, không thêm tệp CSS (đóng góp)
/**
 *   <MucTuyChon label="Chỉ áp dụng trong khung giờ" checked={f.timeOn} onChange={(v) => set({ timeOn: v })} hint="Cả ngày.">
 *     <Lbl label="Từ giờ">…</Lbl><Lbl label="Đến giờ">…</Lbl>
 *   </MucTuyChon>
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export interface MucTuyChonProps {
  label: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  /** Gợi ý khi rê chuột lên ô tích. */
  title?: string;
  /** Câu nhỏ dưới mục khi CHƯA tích (vd "Cả ngày."). */
  hint?: ReactNode;
  /** Khoá cả ô tích (vd chỉ xem). */
  disabled?: boolean;
  /** Bố cục vùng ô của mục (mặc định lưới dọc, khoảng cách 6). */
  bodyStyle?: CSSProperties;
}

/** Số nhịp nháy (đỏ / thường xen kẽ) và độ dài mỗi nhịp — tổng ~1 giây. */
export const NHAY_NHIP = 6;
export const NHAY_MS = 165;

/** Nhịp thứ n (đếm ngược từ NHAY_NHIP) có tô đỏ không — thuần để test. */
export function nhayDo(n: number): boolean {
  return n > 0 && n % 2 === 0;
}

const DO = 'var(--bad, #dc2626)';

export function MucTuyChon({ label, checked, onChange, children, title, hint, disabled, bodyStyle }: MucTuyChonProps) {
  const [nhay, setNhay] = useState(0);
  const o = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!nhay) return undefined;
    const t = window.setTimeout(() => setNhay((n) => Math.max(0, n - 1)), NHAY_MS);
    return () => window.clearTimeout(t);
  }, [nhay]);
  // tích thì thôi nháy
  useEffect(() => { if (checked) setNhay(0); }, [checked]);
  const bao = () => { setNhay(NHAY_NHIP); o.current?.focus({ preventScroll: true }); };
  const red = nhayDo(nhay);
  const khoa = !checked || Boolean(disabled);
  return (
    <div style={{ display: 'grid', gap: 6, alignContent: 'start', minWidth: 0 }}>
      <label className="checkbox" title={title}
        style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifySelf: 'start', padding: '1px 5px', margin: '0 -5px', borderRadius: 5,
          outline: `2px solid ${red ? DO : 'transparent'}`, color: red ? DO : undefined, background: red ? 'rgba(220, 38, 38, .07)' : undefined, transition: 'outline-color .08s, color .08s' }}>
        <input ref={o} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /> {label}
        {nhay > 0 && <span role="status" style={{ fontSize: 11.5, fontWeight: 600, color: DO }}>Tích để dùng</span>}
      </label>
      <div style={{ position: 'relative', minWidth: 0 }}>
        <fieldset disabled={khoa} aria-disabled={khoa}
          style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'grid', gap: 6, opacity: khoa ? 0.55 : 1, filter: khoa ? 'grayscale(1)' : undefined, ...bodyStyle }}>
          {children}
        </fieldset>
        {/* lớp phủ vùng chưa mở: bấm vào thì báo ô tích (ô bị khoá không nhận sự kiện chuột ở mọi trình duyệt) */}
        {!checked && !disabled && <div aria-hidden="true" title="Tích ô phía trên để dùng" onMouseDown={(e) => { e.preventDefault(); bao(); }}
          style={{ position: 'absolute', inset: 0, cursor: 'not-allowed' }} />}
      </div>
      {!checked && hint ? <span className="muted" style={{ fontSize: 12 }}>{hint}</span> : null}
    </div>
  );
}
