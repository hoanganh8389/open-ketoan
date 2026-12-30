// @bizcity-layer D modules/ke-toan
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chỗ cắm cổng nguồn Store Day (hợp đồng `StoreDaySourcePort` ở contract.ts)
/**
 * Lớp cung cấp nguồn (BL-08 mức quầy × ca × hình thức, lane 4; POS / sao kê, lane 3) đăng ký ở đây. CHƯA có ai đăng ký ⇒ không có lịch dự kiến
 * ⇒ nguồn "thiếu" ⇒ không đóng được ngày (U30-12: tập kỳ vọng rỗng không được tô xanh). Không có nguồn giả mặc định.
 */
import type { StoreDaySourcePort } from './contract.js';

let port: StoreDaySourcePort | undefined;
export function registerStoreDaySource(p: StoreDaySourcePort | undefined): void { port = p; }
export const storeDaySource = (): StoreDaySourcePort | undefined => port;
