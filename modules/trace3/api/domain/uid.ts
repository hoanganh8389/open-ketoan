/** Luật thuần của VnUid (NT-KHO-019): sinh / kiểm mã, số lượng tối đa còn tạo được. Không chạm CSDL. */
// [2026-12-27 07:54 PM khanhtd] NGHIEM-THU — NT-KHO-019: mã VnUid, số tối đa (đóng góp)
import { randomInt } from 'node:crypto';

/**
 * Bảng chữ của mã: chữ số và phụ âm in hoa. Không nguyên âm, không D / W: máy quét gõ như bàn phím, bộ gõ Telex / VNI đang bật sẽ không ghép
 * được dấu nên mã không bị đổi. Không L (dễ nhầm số 1).
 */
export const ALPHABET = '0123456789BCFGHJKMNPQRSTVXZ';
export const PREFIX = 'T3';
const BODY = 11;
export const CODE_LENGTH = PREFIX.length + BODY + 1;

/** Trọng số nguyên tố cùng nhau với 27 (cỡ bảng chữ): sai một ký tự bất kỳ đều lộ. */
const WEIGHT = [1, 2, 4, 5, 7, 8, 10, 11, 13, 14, 16];
const checkChar = (body: string): string => {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += WEIGHT[i]! * ALPHABET.indexOf(body[i]!);
  return ALPHABET[sum % ALPHABET.length]!;
};

/** Một mã mới, ngẫu nhiên (không lộ thứ tự, không chứa thông tin hàng). `rand(n)` trả số nguyên 0…n-1. */
export function newCode(rand: (n: number) => number = randomInt): string {
  let body = '';
  for (let i = 0; i < BODY; i++) body += ALPHABET[rand(ALPHABET.length)]!;
  return PREFIX + body + checkChar(body);
}
/** `n` mã khác nhau. */
export function newCodes(n: number): string[] {
  const out = new Set<string>();
  while (out.size < n) out.add(newCode());
  return [...out];
}
/** Mã người dùng quét / gõ: bỏ khoảng trắng, gạch; viết hoa. */
export const normalizeCode = (s: string): string => s.replace(/[\s-]/g, '').toUpperCase();
/** Đúng khuôn và đúng ký tự kiểm (gõ sai một ký tự thì phát hiện được). */
export function validCode(code: string): boolean {
  if (code.length !== CODE_LENGTH || !code.startsWith(PREFIX)) return false;
  const body = code.slice(PREFIX.length, -1);
  return [...body].every((c) => ALPHABET.includes(c)) && checkChar(body) === code.at(-1);
}

const SCALE = 10_000;
/** Số lượng kho có 4 số lẻ: tính bằng số nguyên phần vạn, không cộng số thực. */
export const toInt = (n: number | string): number => Math.round(Number(n) * SCALE);
export const fromInt = (n: number): number => n / SCALE;

/** Phần của phạm vi tạo VnUid, theo đơn vị gốc. `lot` / `receipt` không có = phạm vi không giới hạn theo phần đó. */
export interface Room { stock: number; tagged: number; lot?: { stock: number; tagged: number }; receipt?: { qty: number; tagged: number } }
/** Số lượng gốc còn gắn được VnUid: nhỏ nhất trong tồn mặt hàng, tồn lô và lượng nhập của phiếu, mỗi phần trừ số đã có VnUid (TR-04). */
export function untagged(r: Room): number {
  const parts = [toInt(r.stock) - toInt(r.tagged)];
  if (r.lot) parts.push(toInt(r.lot.stock) - toInt(r.lot.tagged));
  if (r.receipt) parts.push(toInt(r.receipt.qty) - toInt(r.receipt.tagged));
  return fromInt(Math.max(0, Math.min(...parts)));
}
/** Số VnUid tối đa của một đơn vị có `ratio` đơn vị gốc. */
export const maxUids = (available: number, ratio: number): number => (ratio > 0 ? Math.floor(toInt(Math.max(0, available)) / toInt(ratio)) : 0);
