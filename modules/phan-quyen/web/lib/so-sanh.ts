// [2026-12-22 09:30 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-3: so sánh quyền nhiều nhóm / nhiều nhân viên trên cùng cây chức năng của HT12, đếm khác biệt, nguồn từng ô (ảnh 04) (đóng góp)
/**
 * Lõi thuần (không React) của thẻ "Ma trận quyền" kiểu ảnh 04:
 *   - hàng lấy từ cùng cây chức năng của bảng phân quyền (`dungBangQuyen`) → nhóm = "Khối / Chức năng", dòng = thao tác;
 *   - cột = nhóm quyền (ô theo GET /api/v1/roles/matrix) hoặc nhân viên (quyền hiệu lực GET /api/v1/users/:id/effective-permissions);
 *   - "Chỉ hiện khác nhau": bỏ dòng mà mọi cột cùng giá trị;
 *   - nguồn quyền của ô nhân viên: các nhóm của người đó Cho / Cấm đúng quyền đó.
 */
import { dungBangQuyen, type Khoi } from './bang-quyen';
import { matchPattern, type Cell, type MatrixData, type MatrixPermission } from './matrix';
import type { ManHinhDef } from './man-hinh-grid';

export interface CotSoSanh { id: string; nhan: string; tuCach: string; o: (perm: string) => Cell }
export interface DongSoSanh { p: MatrixPermission; nhan: string; o: Cell[]; khac: boolean }
export interface NhomSoSanh { key: string; nhan: string; dong: DongSoSanh[]; soKhac: number }

/** Quyền hiệu lực của một người (đúng khuôn trả về của lõi). */
export interface HieuLuc { userId: string; primaryRole: string; roles: string[]; allow: string[]; deny: string[]; permissions: string[] }

/** Ô của một nhân viên: có trong quyền hiệu lực → Có; khớp luật Cấm → Cấm; còn lại —. */
export function oNhanVien(h: HieuLuc): (perm: string) => Cell {
  const co = new Set(h.permissions);
  return (perm) => (co.has(perm) || h.permissions.some((x) => x.includes('*') && matchPattern(x, perm)) ? 'allow' : h.deny.some((x) => matchPattern(x, perm)) ? 'deny' : 'none');
}

/** Ô của một nhóm quyền theo ma trận của lõi. */
export function oNhom(m: Pick<MatrixData, 'cells'>, roleId: string): (perm: string) => Cell {
  const c = m.cells[roleId];
  return (perm) => (c?.deny.includes(perm) ? 'deny' : c?.allow.includes(perm) ? 'allow' : 'none');
}

/** Dựng bảng so sánh: nhóm theo khối / chức năng, đếm khác biệt; `chiKhac` bỏ dòng giống nhau (và nhóm rỗng). */
export function dungSoSanh(screens: readonly ManHinhDef[], perms: readonly MatrixPermission[], cot: readonly CotSoSanh[], opt: { chiKhac?: boolean; q?: string; thuTu?: readonly string[] } = {}): NhomSoSanh[] {
  const khoi: Khoi[] = dungBangQuyen(screens, perms, { q: opt.q, thuTu: opt.thuTu });
  const out: NhomSoSanh[] = [];
  for (const k of khoi) {
    const nhanCot = new Map(k.cot.flatMap((c) => c.ops.map((op) => [op, c.label] as const)));
    for (const d of k.dong) {
      if (d.laNhom) continue;
      const cap: { p: MatrixPermission; nhan: string }[] = [
        ...Object.entries(d.o).map(([op, p]) => ({ p, nhan: nhanCot.get(op) ?? op })),
        ...d.rieng.map((r) => ({ p: r.p, nhan: r.nhan || r.p.label })),
      ];
      const dong = cap.map(({ p, nhan }) => {
        const o = cot.map((c) => c.o(p.key));
        return { p, nhan, o, khac: o.some((x) => x !== o[0]) };
      });
      const soKhac = dong.filter((x) => x.khac).length;
      const hien = opt.chiKhac && cot.length > 1 ? dong.filter((x) => x.khac) : dong;
      if (hien.length) out.push({ key: `${k.key}/${d.key}`, nhan: `${k.nhan} / ${d.nhan}`, dong: hien, soKhac });
    }
  }
  return out;
}

/** Nguồn quyền của ô nhân viên: nhóm nào Cho, nhóm nào Cấm (Cấm thắng). `nhom` = ô của từng nhóm người đó có. */
export function nguonNhanVien(perm: string, nhom: readonly { nhan: string; o: (p: string) => Cell }[]): { cho: string[]; cam: string[] } {
  return {
    cho: nhom.filter((n) => n.o(perm) === 'allow').map((n) => n.nhan),
    cam: nhom.filter((n) => n.o(perm) === 'deny').map((n) => n.nhan),
  };
}

const CHU: Record<Cell, string> = { allow: 'Có', deny: 'Cấm', none: '—' };

/** Tệp CSV (UTF-8 có BOM — Excel mở đúng tiếng Việt) của bảng so sánh. */
export function csvSoSanh(nhom: readonly NhomSoSanh[], cot: readonly CotSoSanh[]): string {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const dong: string[] = [[q('Chức năng / Thao tác'), ...cot.map((c) => q(c.nhan))].join(','), [q('Tư cách'), ...cot.map((c) => q(c.tuCach))].join(',')];
  for (const n of nhom) {
    dong.push([q(n.nhan), ...cot.map(() => '')].join(','));
    for (const d of n.dong) dong.push([q(`   ${d.nhan}`), ...d.o.map((o) => q(CHU[o]))].join(','));
  }
  return `\uFEFF${dong.join('\r\n')}\r\n`;
}
