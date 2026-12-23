// [2026-12-21 10:12 PM Johnny Chu - Chu Hoàng Anh] TEST-NHANH — gộp gói tin tới Postgres trong Docker trên Windows
/**
 * pg gửi một truy vấn có tham số thành nhiều lần ghi nhỏ. Qua cổng chuyển tiếp của Docker Desktop, các gói nhỏ chờ xác nhận ~40 ms, nên mỗi truy vấn mất ~44 ms.
 * Gộp các lần ghi cùng một nhịp thành một gói đưa về ~1 ms. Chỉ đổi cách đóng gói, không đổi byte nào gửi đi; chỉ áp cho cổng của CSDL test, chỉ trên Windows
 * (vitest.config.ts nạp tệp này). Tắt: TEST_GOP_GOI=0.
 */
import net from 'node:net';

const url = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const port = url ? Number(url.port || 5432) : null;
const KEY = Symbol.for('ketoan.test.gop-goi');

if (port && !net.Socket.prototype[KEY]) {
  net.Socket.prototype[KEY] = true;
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function connectGop(...args) {
    const out = connect.apply(this, args); // trước khi gắn: connect() của Node đặt lại this.write
    const first = Array.isArray(args[0]) ? args[0][0] : args[0]; // net chuẩn hoá tham số thành mảng ở vài đường gọi
    if (Number(first?.port ?? first) === port && !Object.hasOwn(this, KEY)) {
      this[KEY] = true;
      const write = this.write; let waiting = false;
      this.write = function writeGop(...a) {
        if (!waiting) { waiting = true; this.cork(); process.nextTick(() => { waiting = false; this.uncork(); }); }
        return write.apply(this, a);
      };
    }
    return out;
  };
}
