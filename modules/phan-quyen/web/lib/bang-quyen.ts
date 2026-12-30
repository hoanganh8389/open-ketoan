// [2026-12-21 10:35 PM Nguyễn Văn Thủy] HT12-CHUAN — P0-5: bảng phân quyền kiểu Taxnet / ảnh 02 dựng từ khai báo chức năng (đóng góp)
/**
 * BẢNG PHÂN QUYỀN của một nhóm quyền — hàm thuần, màn chỉ vẽ.
 *
 *  - Khối = phân hệ (Kho, Quỹ, Mua hàng, Nhân sự…); riêng **Báo cáo** gom mọi báo cáo thành một cây: phân hệ → nhóm cha → báo cáo.
 *  - Dòng = nhóm quyền khai ở modules/phan-quyen/permissions (`GET /api/v1/permissions`, lib/permission-rows.tsx). Cột = 7 hành động chuẩn (COT_CHUAN), cố định mọi khối.
 *  - Ô chức năng không có thao tác đó để trống (không phải ô trống chưa cấp).
 *  - Việc riêng (Duyệt cấp 1, Nhận hàng, Nhập Excel…) = **dòng con** ngay dưới dòng chức năng, tick ở cột theo action của quyền.
 *  - Quyền có trong sổ nhưng chưa gắn chức năng nào → khối "Quyền khác" (mỗi quyền một quyền riêng) — để không mất quyền khi xem.
 */
import type { MatrixPermission } from './matrix';
import type { ManHinhDef } from './man-hinh-grid';

export interface Cot { key: string; label: string; ops: string[] }
/** Thứ tự cột chuẩn của MỌI bảng quyền (HT12, ma trận so sánh, tài liệu chuẩn). */
// [2026-12-30 02:41 PM Nguyễn Văn Thủy] APPROVAL-FLOW — 7 cột cố định cho MỌI khối (bảng thẳng hàng); action của quyền = cột (đóng góp)
export const COT_CHUAN: Cot[] = [
  { key: 'read', label: 'Xem', ops: ['read'] },
  { key: 'create', label: 'Thêm', ops: ['create'] },
  { key: 'update', label: 'Sửa', ops: ['update'] },
  { key: 'delete', label: 'Xoá', ops: ['delete'] },
  { key: 'approve', label: 'Duyệt', ops: ['approve'] },
  { key: 'print', label: 'In', ops: ['print'] },
  { key: 'export', label: 'Xuất', ops: ['export'] },
];
const OP_COT = new Map(COT_CHUAN.flatMap((c) => c.ops.map((o) => [o, c.key] as const)));

export interface QuyenRieng { p: MatrixPermission; nhan: string }
export interface Dong {
  key: string; ma: string; nhan: string; cap: number;
  /** Dòng tiêu đề nhóm (cây báo cáo): không có ô. */
  laNhom?: boolean;
  /** Dòng con (việc riêng) của dòng chức năng ngay trên — vẽ thụt vào, "– tên". */
  con?: boolean;
  /** Dòng chức năng chỉ có tên (các quyền đều là dòng con). */
  tieuDe?: boolean;
  o: Record<string, MatrixPermission>;
  rieng: QuyenRieng[];
}
export interface Khoi { key: string; nhan: string; cot: Cot[]; dong: Dong[] }

export const KHOI_BAO_CAO = 'Báo cáo';
export const KHOI_KHAC = 'Quyền khác';
/** Thứ tự khối mặc định (khi không truyền thứ tự phân hệ của sổ); khối lạ xếp sau theo tên, Báo cáo / Quyền khác cuối. */
const THU_TU = ['Danh mục', 'Kho', 'Tiền mặt', 'Tiền gửi', 'Mua hàng', 'Bán hàng', 'Kế toán', 'Tài sản', 'Thuế', 'Hệ thống'];
const xepHang = (thuTu: readonly string[]) => (s: string): number => (s === KHOI_BAO_CAO ? 900 : s === KHOI_KHAC ? 999 : thuTu.includes(s) ? thuTu.indexOf(s) : 100);

// [2026-12-23 04:00 PM Nguyễn Văn Thủy] HT12-CHUAN — khối Quỹ tách Tiền mặt / Tiền gửi đúng như menu trái (đóng góp)
/** Phân hệ Quỹ đã tách hai menu Tiền mặt / Tiền gửi: màn ngân hàng (báo có, báo nợ, tiền gửi, chuyển tiền nội bộ, QR, tiền vay) về Tiền gửi, còn lại Tiền mặt. */
export const nhomMenu = (s: { nhom: string; nhan: string; duongDan?: string }): string => {
  if (s.nhom !== 'Quỹ') return s.nhom;
  return /bao-co|bao-no|tien-gui|chuyen-tien|ngan-hang|tien-vay|qr/i.test(s.duongDan ?? '') || /tiền gửi|ngân hàng|chuyển tiền|QR/i.test(s.nhan) ? 'Tiền gửi' : 'Tiền mặt';
};

/** Bỏ dấu tiếng Việt, chữ thường — tìm "chuyen kho" ra "Chuyển kho". */
export const boDau = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Chức năng là báo cáo: khai `loai: 'bao-cao'`, hoặc (khai cũ) chỉ có Xem / In / Xuất và có Xuất. */
export function laBaoCao(s: ManHinhDef & { loai?: string }): boolean {
  if (s.loai) return s.loai === 'bao-cao';
  const ks = Object.keys(s.thaoTac);
  return ks.includes('export') && ks.every((k) => ['read', 'print', 'export'].includes(k));
}

export interface TuyChon {
  q?: string;
  /** Chỉ giữ dòng có ít nhất một quyền đang có (lọc "Chỉ hiện quyền đã cấp"). */
  chiCo?: (key: string) => boolean;
  /** Thứ tự khối = thứ tự module của danh mục quyền. */
  thuTu?: readonly string[];
}

export function dungBangQuyen(screens: readonly (ManHinhDef & { loai?: string; cha?: string; con?: boolean; tieuDe?: boolean })[], perms: readonly MatrixPermission[], opt: TuyChon = {}): Khoi[] {
  const rank = xepHang(opt.thuTu ?? THU_TU);
  const byKey = new Map(perms.map((p) => [p.key, p]));
  const used = new Set<string>();
  const khoi = new Map<string, { dong: Dong[]; nhanh: Map<string, Dong[]> }>();
  const lay = (k: string) => khoi.get(k) ?? khoi.set(k, { dong: [], nhanh: new Map() }).get(k)!;

  for (const s of screens) {
    const d: Dong = { key: s.key, ma: s.ma, nhan: s.nhan, cap: 0, o: {}, rieng: [], ...(s.con ? { con: true } : {}), ...(s.tieuDe ? { tieuDe: true } : {}) };
    for (const [tt, t] of Object.entries(s.thaoTac)) {
      const p = byKey.get(t.quyen);
      if (!p || used.has(p.key)) continue;
      used.add(p.key);
      const c = OP_COT.get(tt);
      if (c && !d.o[c]) d.o[c] = p; else d.rieng.push({ p, nhan: t.nhan });
    }
    if (!Object.keys(d.o).length && !d.rieng.length && !d.tieuDe) continue;
    if (laBaoCao(s)) {
      // Cây báo cáo: phân hệ → nhóm cha → báo cáo
      const nhanh = `${nhomMenu(s)}${s.cha ? `/${s.cha}` : ''}`;
      const k = lay(KHOI_BAO_CAO);
      k.nhanh.set(nhanh, [...(k.nhanh.get(nhanh) ?? []), d]);
    } else lay(nhomMenu(s)).dong.push(d);
  }
  // Quyền chưa gắn chức năng
  for (const p of perms) {
    if (used.has(p.key)) continue;
    lay(KHOI_KHAC).dong.push({ key: `p:${p.key}`, ma: '', nhan: p.label, cap: 0, o: {}, rieng: [{ p, nhan: '' }] });
  }

  const q = boDau(opt.q?.trim() ?? '');
  const khop = (d: Dong): boolean => {
    const keys = [...Object.values(d.o), ...d.rieng.map((r) => r.p)];
    if (opt.chiCo && !keys.some((p) => opt.chiCo!(p.key))) return false;
    if (!q) return true;
    return boDau(`${d.ma} ${d.nhan}`).includes(q) || d.rieng.some((r) => boDau(r.nhan).includes(q)) || keys.some((p) => p.key.includes(q));
  };

  /** Giữ dòng con khi cha khớp, giữ dòng chỉ-tên khi còn dòng con khớp. */
  const loc = (ds: Dong[]): Dong[] => {
    const out: Dong[] = [];
    let cha: Dong | null = null; let chaKhop = false; let chaDaVao = false;
    for (const d of ds) {
      if (!d.con) { cha = d; chaKhop = d.tieuDe ? !!q && !opt.chiCo && boDau(`${d.ma} ${d.nhan}`).includes(q) : khop(d); chaDaVao = false; if (chaKhop) { out.push(d); chaDaVao = true; } continue; }
      if (chaKhop || khop(d)) { if (cha && !chaDaVao) { out.push(cha); chaDaVao = true; } out.push(d); }
    }
    return out;
  };
  const out: Khoi[] = [];
  for (const [nhan, k] of khoi) {
    let dong = loc(k.dong);
    if (nhan === KHOI_BAO_CAO) {
      // dựng cây: dòng nhóm theo từng cấp của đường nhánh
      dong = [];
      const daCo = new Set<string>();
      for (const [nhanh, ds] of [...k.nhanh].sort(([a], [b]) => rank(a.split('/')[0]!) - rank(b.split('/')[0]!) || a.localeCompare(b))) {
        const con = loc(ds);
        if (!con.length) continue;
        const cap = nhanh.split('/');
        cap.forEach((ten, i) => {
          const path = cap.slice(0, i + 1).join('/');
          if (daCo.has(path)) return;
          daCo.add(path);
          dong.push({ key: `nhom:${path}`, ma: '', nhan: ten, cap: i, laNhom: true, o: {}, rieng: [] });
        });
        dong.push(...con.map((d) => ({ ...d, cap: cap.length + (d.con ? 1 : 0) })));
      }
    }
    if (!dong.some((d) => !d.laNhom)) continue;
    out.push({ key: nhan, nhan, cot: COT_CHUAN, dong });
  }
  return out.sort((a, b) => rank(a.nhan) - rank(b.nhan) || a.nhan.localeCompare(b.nhan));
}

// [2026-12-22 11:45 PM Nguyễn Văn Thủy] HT12-CHUAN — làm đơn giản: không phân quyền nhạy cảm trên màn, chọn nhanh tick đủ mọi quyền (đóng góp)
/** Mọi khoá quyền của một dòng / khối / cột (chọn nhanh tick đủ). */
export const khoaDong = (d: Dong): string[] => [...Object.values(d.o), ...d.rieng.map((r) => r.p)].map((p) => p.key);
export const khoaKhoi = (k: Khoi): string[] => k.dong.flatMap((d) => khoaDong(d));
export const khoaCot = (k: Khoi, cot: string): string[] => k.dong.flatMap((d) => (d.o[cot] ? [d.o[cot]!.key] : []));

/** Trạng thái chọn của một nhóm khoá: 'het' / 'mot-phan' / 'khong'. */
export function trangThai(keys: readonly string[], on: (k: string) => boolean): 'het' | 'mot-phan' | 'khong' {
  if (!keys.length) return 'khong';
  const n = keys.filter(on).length;
  return n === 0 ? 'khong' : n === keys.length ? 'het' : 'mot-phan';
}
