// [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — máy và ghế đang ngồi gửi kèm mỗi yêu cầu để nhật ký lõi ghi "ở máy nào, với tư cách nào" (UAT83, FR83; thiết kế docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bl-29-thiet-ke.md)
/**
 * MÁY VÀ GHẾ ĐANG NGỒI cho nhật ký lõi (BL-29).
 *
 *   maMay()                  // mã máy, nhớ trên trình duyệt: `may-<16 ký tự>`; gửi ở header `x-bizcity-machine` mọi yêu cầu
 *   datCachTinhGheNgoi(f)    // lib/ghe.ts đăng ký cách tính ghế đang ngồi (tránh vòng import api.ts ↔ ghe.ts)
 *   gheNgoiChoYeuCau()       // id ghế lõi của ghế đang ngồi, hoặc null; gửi ở header `x-bizcity-sitting-seat` khi ghi
 *
 * Lõi (open-silk 0.9.17) chỉ GHI hai giá trị này vào bằng chứng của việc ghi; không dùng để cho hay chặn quyền.
 * Ghế đang ngồi không thu hẹp quyền (chủ dự án chốt 27/12: "ghi ghế, chưa thu hẹp"); header thu hẹp `x-bizcity-seat` chưa gửi.
 * Mã máy không phải định danh phần cứng: xoá dữ liệu trình duyệt thì thành máy mới. Không chứa thông tin người dùng.
 */

/** Header của lõi (`WORKSPACE_MACHINE_HEADER`, `WORKSPACE_SITTING_SEAT_HEADER` trong @bizcity/contracts). */
export const HEADER_MAY = 'x-bizcity-machine';
export const HEADER_GHE_NGOI = 'x-bizcity-sitting-seat';

const KHOA_MAY = 'ketoan.may';
/** Khuôn lõi nhận (`MACHINE_ID_PATTERN`): chữ, số và . _ : @ -, tối đa 80 ký tự. */
const KHUON_MAY = /^[A-Za-z0-9._:@-]{1,80}$/;

let mayTrongPhien: string | null = null;

function taoMa(): string {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return `may-${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`;
}

/** Mã máy: đọc từ bộ nhớ trình duyệt, chưa có thì tạo và nhớ. Trình duyệt chặn bộ nhớ ⇒ một mã cho đến khi tải lại trang. */
export function maMay(): string {
  if (mayTrongPhien) return mayTrongPhien;
  let ma: string | null = null;
  try { ma = localStorage.getItem(KHOA_MAY); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — dùng mã trong phiên */ }
  if (!ma || !KHUON_MAY.test(ma)) {
    ma = taoMa();
    try { localStorage.setItem(KHOA_MAY, ma); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ mất phần nhớ mã máy qua lần tải lại */ }
  }
  mayTrongPhien = ma;
  return ma;
}

let tinhGheNgoi: (() => string | null) | null = null;
/** lib/ghe.ts gọi một lần lúc nạp. */
export function datCachTinhGheNgoi(f: (() => string | null) | null): void { tinhGheNgoi = f; }
/** Id ghế lõi của ghế đang ngồi (null khi chưa biết danh sách ghế hoặc ghế không có id lõi). Lỗi khi tính không chặn yêu cầu. */
export function gheNgoiChoYeuCau(): string | null {
  try { return tinhGheNgoi?.() ?? null; } catch { return null; } // nuot-loi: tính ghế hỏng thì gửi yêu cầu không kèm ghế — lõi ghi "không có ghế", quyền không đổi
}

/** Header gửi kèm: mã máy mọi yêu cầu; ghế đang ngồi chỉ khi ghi. */
export function headerNhatKy(ghi: boolean): Record<string, string> {
  const h: Record<string, string> = { [HEADER_MAY]: maMay() };
  const g = ghi ? gheNgoiChoYeuCau() : null;
  if (g) h[HEADER_GHE_NGOI] = g;
  return h;
}

/** Chỉ cho test: quên mã trong phiên. */
export function _quenMayTrongPhien(): void { mayTrongPhien = null; }
