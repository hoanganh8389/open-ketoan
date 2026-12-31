/**
 * Mật khẩu tạm cho tài khoản WordPress (POS) tạo từ hồ sơ (PHASE-044 B12 §9.4b).
 *
 * - `tempPassword()`: 12 ký tự ngẫu nhiên (crypto), đủ chữ hoa, chữ thường, chữ số; bỏ ký tự dễ nhầm khi đọc qua Zalo (0/O, 1/l/I).
 * - `wpHash()`: bản băm "portable" của phpass (`$P$`, 2^8 vòng MD5) — định dạng WordPress tự kiểm (`wp_check_password`, mọi bản 2.5 → 6.x)
 *   và tự băm lại theo kiểu mới ở lần đăng nhập đầu. open-ketoan chỉ giữ bản băm này tới khi cầu nối đặt vào WordPress; nhân viên phải đổi
 *   mật khẩu ngay ở lần đăng nhập đầu, nên bản băm yếu hơn bcrypt chỉ sống tới lúc đó.
 * Không ghi log mật khẩu hay bản băm (R-LOG-4).
 */
// [2026-12-24 01:15 PM khanhtd] PHASE-044 — B12 (S044-38): mật khẩu tạm + băm phpass của WordPress, không lưu mật khẩu thật (đóng góp)
import { createHash, randomBytes, randomInt } from 'node:crypto';

const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGIT = '23456789';

/** Mật khẩu tạm 12 ký tự, chắc chắn có ít nhất một chữ hoa, một chữ thường, một chữ số. */
export function tempPassword(length = 12): string {
  const all = LOWER + UPPER + DIGIT;
  const out = [LOWER, UPPER, DIGIT].map((s) => s[randomInt(s.length)]!);
  while (out.length < length) out.push(all[randomInt(all.length)]!);
  for (let i = out.length - 1; i > 0; i--) { const j = randomInt(i + 1); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out.join('');
}

function encode64(input: Buffer, count: number): string {
  let out = '';
  let i = 0;
  do {
    let value = input[i++]!;
    out += ITOA64[value & 0x3f];
    if (i < count) value |= input[i]! << 8;
    out += ITOA64[(value >> 6) & 0x3f];
    if (i++ >= count) break;
    if (i < count) value |= input[i]! << 16;
    out += ITOA64[(value >> 12) & 0x3f];
    if (i++ >= count) break;
    out += ITOA64[(value >> 18) & 0x3f];
  } while (i < count);
  return out;
}

/** Băm theo `setting` (`$P$` + ký tự số vòng + 8 ký tự muối) — giống PasswordHash::crypt_private của phpass. */
export function wpHashWith(password: string, setting: string): string {
  const log2 = ITOA64.indexOf(setting[3] ?? '');
  if (!setting.startsWith('$P$') || log2 < 7 || log2 > 30) throw new Error('Thiết lập băm phpass không hợp lệ');
  const salt = setting.slice(4, 12);
  if (salt.length !== 8) throw new Error('Muối băm phpass phải đủ 8 ký tự');
  const pw = Buffer.from(password, 'utf8');
  let hash = createHash('md5').update(Buffer.concat([Buffer.from(salt, 'binary'), pw])).digest();
  for (let n = 1 << log2; n > 0; n--) hash = createHash('md5').update(Buffer.concat([hash, pw])).digest();
  return setting.slice(0, 12) + encode64(hash, 16);
}

/** Bản băm WordPress (phpass portable, 2^8 vòng — đúng mức WordPress dùng) với muối ngẫu nhiên. */
export function wpHash(password: string): string {
  return wpHashWith(password, `$P$${ITOA64[8 + 5]}${encode64(randomBytes(6), 6)}`);
}
