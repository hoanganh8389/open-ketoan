// @bizcity-layer P documents
// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — vòng đời chứng từ khai trong Sổ chức năng (thay *.workflow.yaml): phân hệ nạp từ đây, HT12 đọc tóm tắt (đóng góp)
/**
 * VÒNG ĐỜI CHỨNG TỪ = workflow của lõi (bizcity_document@1 §5, `parseWorkflow`) khai ngay trong chức năng của Sổ chức năng
 * (`"vongDoi": { type, label, states, transitions }`) — một nơi cùng thao tác + khoá quyền gác từng bước.
 * Phân hệ nạp bằng `vongDoiTuSo('<type>')` rồi chạy `.plan(...)` như cũ. Hướng dẫn: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md mục "Vòng đời".
 */
import { parseWorkflow, type Workflow } from '../../core/workflow.js';
import { docSo, type ChucNang, type VongDoiSo } from './so-doc.js';

export interface BuocVongDoi {
  ma: string; ten: string; tu: string[]; den: string | null;
  /** Khoá quyền gác bước (theo trạng thái / theo cấp thì nhiều khoá). */
  quyen: string[];
  lyDo: boolean; capDuyet: number; ghiSo: boolean; tachNhiem: boolean | 'warn';
}
export interface VongDoi { type: string; ten: string; noi: string; trangThai: { ma: string; ten: string; nhom: string }[]; buoc: BuocVongDoi[] }

/** Đặc tả cho lõi (bỏ ghi chú của sổ — khuôn lõi chặt). */
export const dacTa = ({ ghiChu: _g, ...v }: VongDoiSo) => v;

const tomTat = (w: Workflow, noi: string): VongDoi => ({
  type: w.type, ten: w.spec.label, noi,
  trangThai: Object.entries(w.spec.states).map(([ma, s]) => ({ ma, ten: s.label, nhom: s.group })),
  buoc: Object.entries(w.spec.transitions).map(([ma, t]) => ({
    ma, ten: t.title, tu: t.from ?? Object.keys(w.spec.states), den: t.to ?? null,
    quyen: [...new Set([t.permission, ...(t.levels ?? []).map((l) => l.permission)].flatMap((p) => (p && typeof p === 'object' ? Object.values(p) : p ? [p] : [])))] as string[],
    lyDo: (t.requires ?? []).includes('reason'), capDuyet: t.levels?.length ?? 0, ghiSo: Boolean(t.ledger), tachNhiem: t.sod ?? false,
  })),
});

let cache: Map<string, { w: Workflow; c: ChucNang; noi: string }> | null = null;
function nap() {
  if (cache) return cache;
  const m = new Map<string, { w: Workflow; c: ChucNang; noi: string }>();
  for (const t of docSo()) for (const c of t.chucNang) {
    if (!c.vongDoi) continue;
    const noi = `${t.phanHe.key}.json · ${c.id}`;
    const cu = m.get(c.vongDoi.type);
    if (cu) throw new Error(`Sổ chức năng: vòng đời "${c.vongDoi.type}" khai hai nơi (${cu.noi}, ${noi})`);
    m.set(c.vongDoi.type, { w: parseWorkflow(JSON.stringify(dacTa(c.vongDoi)), noi), c, noi });
  }
  return (cache = m);
}

/** Workflow của lõi theo type — phân hệ gọi một lần lúc nạp mã. Không có thì ném (khai thiếu ở sổ). */
export function vongDoiTuSo(type: string): Workflow {
  const v = nap().get(type);
  if (!v) throw new Error(`Sổ chức năng chưa khai vòng đời "${type}" (modules/phan-quyen/so-chuc-nang)`);
  return v.w;
}
/** Tóm tắt mọi vòng đời cho API / HT12. */
export const tatCaVongDoi = () => [...nap().values()].map((v) => ({ ...tomTat(v.w, v.noi), chucNang: v.c.id }));
export const vongDoiCua = (c: ChucNang): VongDoi | null => {
  const v = c.vongDoi && nap().get(c.vongDoi.type);
  return v ? tomTat(v.w, v.noi) : null;
};
