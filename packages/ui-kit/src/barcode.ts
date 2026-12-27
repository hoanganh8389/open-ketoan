// @bizcity-layer P ui-kit
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: 1.12.0-draft §3j — kiểu của mã vạch SVG cho tem in từ màn module (đóng góp)
/**
 * Mã vạch SVG cho mẫu in của module (BIZCITY-EXTENSION §3j). Bản thật là `Barcode` của khung (13 số đúng chữ số kiểm tra → EAN-13, còn lại → Code 128),
 * module không mang bộ mã hoá thứ hai. Kiểu dáng viết trong style của thẻ nên chép HTML sang cửa sổ in vẫn đúng.
 */
import type { ComponentType } from 'react';

export interface BarcodeProps {
  value: string;
  /** Chiều cao vạch (mm). */
  height?: number;
  /** Độ rộng cả mã (CSS, vd "100%", "60mm"). */
  width?: string;
  /** In mã bằng chữ dưới vạch (mặc định có). */
  showText?: boolean;
}
export interface UiKitBarcodeImpl {
  /** §3j: mã vạch của khung; khung chưa có → chỉ hiện mã bằng chữ. */
  Barcode?: ComponentType<BarcodeProps>;
}
