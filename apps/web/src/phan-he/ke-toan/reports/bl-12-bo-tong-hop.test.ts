// [2026-12-22 09:00 AM kiennt] BL-12 — phần thuần của tab Bộ tổng hợp: nút được bấm theo vai trò / trạng thái, dòng hiện, dòng bộ đơn lẻ (đóng góp)
import { describe, expect, it } from 'vitest';
import { boDonLe, dongHien, thaoTacDuoc, type BanTongHop } from './bo-tong-hop';

const ban = (x: Partial<BanTongHop> = {}): BanTongHop => ({
  id: 1, lan: 1, status: 'nhap', ok: true, totalElimination: 100, sourceChanged: false, preparer: 'Lập', preparerActor: 'user:1', approver: null, at: null, ...x,
});

describe('BL-12 — tab Bộ tổng hợp', () => {
  it('UAT62 người lập gửi được nhưng không duyệt được; người có quyền khoá kỳ duyệt / trả lại khi bộ chờ duyệt', () => {
    expect(thaoTacDuoc(ban(), { actor: 'user:1', lap: true, duyet: true })).toEqual({ gui: true, duyet: false, traLai: false });
    expect(thaoTacDuoc(ban({ status: 'cho_duyet' }), { actor: 'user:1', lap: true, duyet: true })).toEqual({ gui: false, duyet: false, traLai: true });
    expect(thaoTacDuoc(ban({ status: 'cho_duyet' }), { actor: 'user:2', lap: false, duyet: true })).toEqual({ gui: false, duyet: true, traLai: true });
    expect(thaoTacDuoc(ban({ status: 'cho_duyet' }), { actor: 'user:3', lap: true, duyet: false })).toEqual({ gui: false, duyet: false, traLai: false });
  });

  it('UAT58 bộ chưa đạt phép kiểm hoặc sổ đã đổi thì không gửi / không duyệt', () => {
    expect(thaoTacDuoc(ban({ ok: false }), { actor: 'user:1', lap: true, duyet: false }).gui).toBe(false);
    expect(thaoTacDuoc(ban({ sourceChanged: true }), { actor: 'user:1', lap: true, duyet: false }).gui).toBe(false);
    expect(thaoTacDuoc(ban({ status: 'cho_duyet', sourceChanged: true }), { actor: 'user:2', lap: false, duyet: true }).duyet).toBe(false);
    expect(thaoTacDuoc(ban({ status: 'tra_lai' }), { actor: 'user:1', lap: true, duyet: false }).gui).toBe(true);
  });

  it('UAT59 ẩn dòng không có số ở mọi cột, giữ dòng có cộng hoặc loại trừ', () => {
    const rows = [
      { code: '110', name: 'Tiền', units: { TS: 0, C1: 0 }, cong: 0, loaiTru: 400, tongHop: 400 },
      { code: '120', name: 'Đầu tư', units: { TS: 0, C1: 0 }, cong: 0, loaiTru: 0, tongHop: 0 },
      { code: '133', name: 'Phải thu nội bộ', units: { TS: 100, C1: 0 }, cong: 100, loaiTru: -100, tongHop: 0 },
    ];
    expect(dongHien(rows, true).map((r) => r.code)).toEqual(['110', '133']);
    expect(dongHien(rows, false)).toHaveLength(3);
  });

  it('UAT57 danh sách bộ đơn lẻ không lẫn các lần lập bộ tổng hợp', () => {
    const ds = [{ id: 1, reports: ['B01-DN'] }, { id: 2, reports: ['TONG-HOP'] }];
    expect(boDonLe(ds).map((x) => x.id)).toEqual([1]);
  });
});
