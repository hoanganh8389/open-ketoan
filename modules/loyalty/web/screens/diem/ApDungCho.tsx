// [2026-11-28 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-059: ô "Áp dụng cho" — Tất cả cửa hàng / Chọn cửa hàng (tìm + tích) như BH18 (đóng góp)
// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C3 / C4): thay hai nút chọn bằng ô chọn cửa hàng dùng chung (ui-kit ChonCuaHang) — tích "Tất cả cửa hàng"
// thì mọi cửa hàng con được tích mà vẫn bỏ được từng cái; bỏ một → "Tất cả" tự bỏ; tích đủ lại → "Tất cả" tự tích. Khuôn gửi giữ nguyên (đóng góp)
/**
 * Target gửi đi như cũ: { all: true, branchCodes: [] } = mọi cửa hàng đang hoạt động lúc ghi (cửa hàng mở sau phải áp lại);
 * { all: false, branchCodes } = đúng các cửa hàng đang tích.
 */
import { ChonCuaHang } from '@bizcity/ui-kit';
import { Err } from './parts';
import type { Branch, FieldErrors, Target } from './model';

type Props = { branches: Branch[]; value: Target; onChange: (t: Target) => void; errs: FieldErrors; disabled?: boolean; name: string };

export function ApDungCho({ branches, value, onChange, errs, disabled, name }: Props) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <ChonCuaHang name={name} search branches={branches} disabled={disabled} value={{ all: value.all, codes: value.branchCodes }}
        onChange={(v) => onChange({ all: v.all, branchCodes: v.codes })} />
      <Err errs={errs} path="target" />
    </div>
  );
}
