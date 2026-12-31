// @bizcity-layer P permissions
// [2026-12-28 10:57 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — gắn đơn vị cho đường đăng nhập chạy trước khi có phiên
/**
 * Đăng nhập (mật khẩu khuôn cũ, vé SSO) chạy khi yêu cầu CHƯA có đơn vị, nhưng mã đơn vị người gọi gửi đã cho biết đơn vị nào.
 * RLS của lõi đóng khi thiếu đơn vị (0039): không gắn thì bảng users / branches trả về rỗng và mọi lần đăng nhập đều bị từ chối.
 * Hàm này chỉ mở ĐÚNG MỘT đơn vị (không dùng phạm vi hệ thống); gắn đơn vị không phải là xác thực — mật khẩu / chữ ký vé vẫn phải kiểm.
 */
import { currentRequest, withRequestContext } from '@bizcity/platform/core/request-context';

export function trongDonVi<T>(tenantId: string | number, fn: () => Promise<T>): Promise<T> {
  return withRequestContext({ ...(currentRequest() ?? { requestId: 'dang-nhap', correlationId: 'dang-nhap' }), tenantId: String(tenantId) }, fn);
}
