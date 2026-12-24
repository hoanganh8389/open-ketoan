// [2026-12-22 07:40 PM Nguyễn Văn Thủy] KHUNG-ERP — dữ liệu thử cho test ghế: viết màn gọn kiểu cũ, đổi sang Screen của src/screens (đóng góp)
import type { Screen } from '../screens/types';

/** Màn viết gọn trong test: thaoTac { <nút>: { quyen, nhan, loai: xem | ghi | huy | xuat } }. */
export interface ManThu { key: string; ma: string; nhom: string; nhan: string; duongDan: string; thaoTac: Record<string, { quyen: string; nhan: string; loai: 'xem' | 'ghi' | 'huy' | 'xuat' }> }
const KIND = { xem: 'read', ghi: 'write', huy: 'cancel', xuat: 'export' } as const;
export const tuMan = (m: ManThu): Screen => ({
  id: m.key, code: m.ma, name: m.nhan, kind: 'document', area: m.nhom, section: '', order: 0, module: m.nhom, path: m.duongDan, status: 'active',
  actions: Object.fromEntries(Object.entries(m.thaoTac).map(([k, t]) => [k === 'xem' ? 'read' : k, { permission: t.quyen, label: t.nhan, kind: KIND[t.loai] }])),
});
