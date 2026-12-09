// @bizcity-layer P ui-kit
// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — BIZCITY-EXTENSION 1.6.0-draft §3d: ô ngày / giờ / ngày giờ dd/mm/yyyy, 24 giờ cho màn của module (đóng góp)
/**
 * Phần mở rộng 1.6.0-draft của @bizcity/ui-kit (BIZCITY-EXTENSION §3d). Chỉ có CHỮ KÝ (hợp đồng); bản thật là
 * `apps/web/src/components/NgayInput` do khung giao diện đăng ký bằng provideUiKit.
 *
 *   NgayInput      thay `<input type="date">`            — value / onChange 'yyyy-mm-dd'
 *   GioInput       thay `<input type="time">`            — value / onChange 'HH:mm' (24 giờ)
 *   NgayGioInput   thay `<input type="datetime-local">`  — value / onChange 'yyyy-mm-ddTHH:mm'
 *
 * Ô gốc của trình duyệt hiện theo ngôn ngữ máy (mm/dd/yyyy, AM/PM); các ô này luôn hiện dd/mm/yyyy, HH:mm, có lịch tiếng Việt
 * (T2 … CN). Trống = ''. `onChange` nhận `{ target: { value } }` như ô gốc; `onValueChange(v)` nhận thẳng giá trị.
 * Ngày sai / ngoài min–max: viền đỏ, không gửi giá trị. Màn của module không dùng ô gốc type="date|time|datetime-local".
 */
import type { ComponentType, InputHTMLAttributes } from 'react';

/** Sự kiện đổi giá trị — cùng dạng phần ô gốc hay dùng (`e.target.value`). */
export interface OThoiGianChangeEvent {
  target: { value: string; name: string; id: string };
  currentTarget: { value: string; name: string; id: string };
}

export interface OThoiGianProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max'> {
  /** 'yyyy-mm-dd' (ngày) · 'HH:mm' (giờ) · 'yyyy-mm-ddTHH:mm' (ngày giờ); '' = trống. */
  value?: string;
  onChange?: (e: OThoiGianChangeEvent) => void;
  onValueChange?: (value: string) => void;
  min?: string | number;
  max?: string | number;
}

export interface UiKitONgayImpl {
  NgayInput: ComponentType<OThoiGianProps>;
  GioInput: ComponentType<OThoiGianProps>;
  NgayGioInput: ComponentType<OThoiGianProps>;
}
