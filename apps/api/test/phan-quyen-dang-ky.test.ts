// [2026-11-17 02:25 PM khanhtd] NT-HT-003 — bộ kiểm đăng ký quyền (docs/standard/DANG-KY-QUYEN.md §6): màn / thao tác / lệnh gác khai đúng, quyền có trong manifest
/**
 * Mỗi màn phân hệ đăng ký bằng `dangKyManHinh` phải:
 *   - có thao tác `xem` (menu ẩn / hiện theo quyền này);
 *   - mỗi thao tác gác bằng quyền `<module>:<chức-năng>-<việc>` đã khai ở permissions[] của manifest phân hệ (không khai → quyền rơi về quyền
 *     Core của loại thao tác, lưới HT12 không hiện, phân quyền "chỉ màn này" không làm được);
 *   - mỗi lệnh gác (`lenh`) là route có thật (method + đường dẫn mẫu của Fastify).
 * Thêm màn / thêm nghiệp vụ Thêm – Sửa – Xoá mà quên khai → test này đỏ.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { danhSachManHinh } from '../src/modules/access/man-hinh.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app?.close(); });

describe('Đăng ký quyền theo màn × thao tác', () => {
  it('có màn đã đăng ký', () => { expect(danhSachManHinh().length).toBeGreaterThan(10); });

  // [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — khuôn màn / thao tác / quyền nay kiểm ở cổng quyền (scripts/cong-quyen.mjs, test/cong-quyen.test.ts); ở đây giữ phần cần app chạy: lệnh gác là route thật (đóng góp)
  it('mỗi lệnh gác là route có thật', () => {
    const loi: string[] = [];
    for (const m of danhSachManHinh()) {
      for (const [tt, t] of Object.entries(m.thaoTac)) {
        for (const l of t.lenh ?? []) if (!app.hasRoute({ method: l.method, url: l.url })) loi.push(`${m.key}.${tt}: ${l.method} ${l.url}`);
      }
    }
    expect(loi).toEqual([]);
  });
});
