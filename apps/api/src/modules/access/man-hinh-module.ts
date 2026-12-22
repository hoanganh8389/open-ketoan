// @bizcity-layer P permissions
// [2026-11-23 09:01 AM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10f (R-SIG-1, R-SIG-7): chữ ký kiến trúc — chủ dự án duyệt tệp framework do người đóng góp tạo
// [2026-11-17 05:30 PM khanhtd] NT-HT-003 — GĐ4 (§14, H13): Core tự đăng ký màn × thao tác của module mới (manifest extensions.screens[]) vào sổ màn — module không import apps/*
// [2026-12-21 09:45 PM Nguyễn Văn Thủy] HT12-CHUAN — K2: một định dạng khai báo chức năng cho mọi phân hệ (cả phan-he/ cũ): kind, parent, inherit; màn trùng khoá → dừng khởi động (đóng góp)
/**
 * KHAI BÁO CHỨC NĂNG BẰNG MANIFEST (`extensions.screens[]` của `bizcity.module.json`) — chuẩn chung của mọi phân hệ / module
 * (docs/dac-ta-nghiep-vu/khong-gian-lam-viec/CHUAN-KHAI-BAO-CHUC-NANG.md). Lúc nạp, Core gọi `dangKyManHinh` thay phân hệ:
 *   - module mới (`modules/<key>`): mặc định KHÔNG kéo theo quyền Core (ADR-0027 D-AUTH-03);
 *   - `inherit: true`: quyền Core của loại thao tác kéo theo (xem ← documents:read, ghi / huỷ ← documents:write, xuất ← reports:read) —
 *     dùng khi khai bổ sung chức năng ĐANG CHẠY của phân hệ cũ để không ai mất quyền.
 * Màn hiện ở GET /api/v1/man-hinh và lưới HT12. Action của module vẫn gác bằng `permission` của chính nó.
 * Trả cảnh báo cho action GHI không thuộc thao tác màn nào (nút có trên màn mà HT12 không phân quyền được) — NT-HT-003 §16 câu 5.
 */
import { danhSachManHinh, dangKyManHinh, type LenhGac, type LoaiChucNang, type LoaiThaoTac } from './man-hinh.js';

// [2026-12-22 08:30 AM Nguyễn Văn Thủy] HT12-CHUAN — P0-10: thao tác khai `routes` → lệnh máy chủ gác (bị Cấm → 403) (đóng góp)
const lenhCua = (r: string): LenhGac => {
  const [method, url] = r.split(' ') as [LenhGac['method'], string];
  return { method, url };
};

export interface ScreenLike {
  key: string; code?: string; group?: string; label: string; path?: string;
  kind?: LoaiChucNang; parent?: string; inherit?: boolean;
  operations: Record<string, { permission: string; label: string; kind: LoaiThaoTac; routes?: string[] }>;
}
interface ActionLike { id: string; permission: string; effect: string }

/** Màn khai ở manifest của `manifest` (không có → mảng rỗng). */
export const screensOf = (manifest: object): ScreenLike[] =>
  (((manifest as { extensions?: unknown }).extensions as { screens?: ScreenLike[] } | undefined)?.screens ?? []);

export function dangKyManHinhModule(key: string, label: string, manifest: object, actions: readonly ActionLike[]): string[] {
  const screens = screensOf(manifest);
  // Nạp lại cùng module (dựng app nhiều lần trong một tiến trình test) thì thay; khoá đã thuộc nơi khác → lỗi.
  const chu = new Map(danhSachManHinh().map((m) => [m.key, m.module]));
  for (const s of screens) {
    if (chu.has(s.key) && chu.get(s.key) !== key) throw new Error(`Chức năng ${s.key} (module ${key}) đã đăng ký ở nơi khác — mỗi chức năng khai một lần`);
    dangKyManHinh({
      key: s.key, ma: s.code ?? s.key, nhom: s.group ?? label, nhan: s.label, duongDan: s.path ?? `/app/${key}`, khongKeoTheo: !s.inherit,
      ...(s.kind ? { loai: s.kind } : {}), ...(s.parent ? { cha: s.parent } : {}), module: key,
      thaoTac: Object.fromEntries(Object.entries(s.operations).map(([k, o]) => [k, { quyen: o.permission, nhan: o.label, loai: o.kind, ...(o.routes?.length ? { lenh: o.routes.map(lenhCua) } : {}) }])),
    });
  }
  if (!screens.length) return [];
  const perms = new Set(screens.flatMap((s) => Object.values(s.operations).map((o) => o.permission)));
  return actions
    .filter((a) => a.effect === 'write' && a.permission !== 'public' && !perms.has(a.permission))
    .map((a) => `Module ${key}: action ghi ${a.id} (quyền ${a.permission}) không thuộc thao tác màn nào — HT12 không phân quyền được nút này (khai vào extensions.screens[])`);
}
