import { useT } from '@bizcity/web-shell/i18n';
/**
 * Ô lọc riêng của các báo cáo bán hàng: loại chứng từ (bán / trả lại) và phạm vi sổ.
 */
export interface SalesFilterValue {
  from: string;
  to: string;
  branchCodes: string;
  kind: string;
  scope: string;
}

export function KindSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  return (
    <div className="field">
      <label>{t('ketoan:field.type')}</label>
      <select className="select input w-md" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="all">Bán và trả lại</option>
        <option value="sale">Chỉ bán hàng</option>
        <option value="return">Chỉ hàng trả lại</option>
      </select>
    </div>
  );
}

export function ScopeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useT();
  return (
    <div className="field">
      <label>{t('ketoan:field.scope')}</label>
      <select className="select input w-md" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="all">Tất cả chứng từ</option>
        <option value="invoiced">Có hoá đơn</option>
        <option value="internal">Chỉ nội bộ</option>
      </select>
    </div>
  );
}

/** Số lượng: tối đa 3 số lẻ, 0 để trống. */
export function Qty({ value }: { value: number }) {
  if (!value) return null;
  return <span className={value < 0 ? 'neg' : ''}>{value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}</span>;
}
