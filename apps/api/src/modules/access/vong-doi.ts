// @bizcity-layer P documents
// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — vòng đời chứng từ nối vào Sổ chức năng: đọc mọi *.workflow.yaml, trả JSON cho HT12 / giao diện (đóng góp)
/**
 * VÒNG ĐỜI CHỨNG TỪ = workflow của lõi (bizcity_document@1 §5, `parseWorkflow`): mỗi loại chứng từ một tệp `<tên>.workflow.yaml` cạnh mã
 * phân hệ / module — trạng thái, bước chuyển, quyền từng bước, duyệt nhiều cấp, tách người lập / duyệt, bắt lý do, chạm sổ.
 * Sổ chức năng trỏ tới bằng `"vongDoi": "<type>"`; cổng quyền kiểm mỗi bước gác bằng đúng khoá của một thao tác.
 * Tệp này chỉ ĐỌC để báo cáo (API, HT12); phân hệ vẫn chạy chuyển bằng `loadWorkflow(...).plan(...)` như cũ.
 * Hướng dẫn: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md mục "Vòng đời".
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseWorkflow, type Workflow } from '../../core/workflow.js';

/** Nơi tìm tệp vòng đời: phân hệ cũ (cạnh mã này, src hoặc dist) và module mới (modules/<key>/api). */
const GOC = [fileURLToPath(new URL('../../phan-he/', import.meta.url)), fileURLToPath(new URL('../../../../../modules/', import.meta.url))];

export interface BuocVongDoi {
  ma: string; ten: string; tu: string[]; den: string | null;
  /** Khoá quyền gác bước (theo trạng thái / theo cấp thì nhiều khoá). */
  quyen: string[];
  lyDo: boolean; capDuyet: number; ghiSo: boolean; tachNhiem: boolean | 'warn';
}
export interface VongDoi { type: string; ten: string; tep: string; trangThai: { ma: string; ten: string; nhom: string }[]; buoc: BuocVongDoi[] }

function tim(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f.startsWith('.')) continue;
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) tim(p, out); else if (f.endsWith('.workflow.yaml')) out.push(p);
  }
  return out;
}

const tomTat = (w: Workflow, tep: string): VongDoi => ({
  type: w.type, ten: w.spec.label, tep,
  trangThai: Object.entries(w.spec.states).map(([ma, s]) => ({ ma, ten: s.label, nhom: s.group })),
  buoc: Object.entries(w.spec.transitions).map(([ma, t]) => ({
    ma, ten: t.title, tu: t.from ?? Object.keys(w.spec.states), den: t.to ?? null,
    quyen: [...new Set([t.permission, ...(t.levels ?? []).map((l) => l.permission)].flatMap((p) => (p && typeof p === 'object' ? Object.values(p) : p ? [p] : [])))] as string[],
    lyDo: (t.requires ?? []).includes('reason'), capDuyet: t.levels?.length ?? 0, ghiSo: Boolean(t.ledger), tachNhiem: t.sod ?? false,
  })),
});

let cache: Map<string, VongDoi> | null = null;
/** Mọi vòng đời có trong mã, theo type (một lần mỗi tiến trình; cùng type ở src và dist chỉ lấy một). */
export function tatCaVongDoi(): Map<string, VongDoi> {
  if (cache) return cache;
  cache = new Map();
  for (const p of GOC.flatMap((g) => tim(g))) {
    const w = parseWorkflow(readFileSync(p, 'utf8'), p);
    if (!cache.has(w.type)) cache.set(w.type, tomTat(w, path.basename(p)));
  }
  return cache;
}
export const vongDoiCua = (type: string | undefined): VongDoi | undefined => (type ? tatCaVongDoi().get(type) : undefined);
