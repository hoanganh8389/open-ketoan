// @bizcity-layer P permissions
// [2026-12-23 12:40 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — vòng đời chứng từ khai cùng nhóm quyền (modules/phan-quyen/permissions/<module>.json · groups[].workflow) (đóng góp)
/**
 * ============================================================================================================================
 * VÒNG ĐỜI CHỨNG TỪ (WORKFLOWS)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Workflow của lõi (bizcity_document@1 §5, `parseWorkflow`) khai ở `workflow` của nhóm quyền — cạnh các quyền gác từng bước.
 * Phân hệ nạp bằng `workflowOf('<type>')` rồi chạy `.plan(...)` / `.allowed(...)` như cũ.
 * Hướng dẫn: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md mục "Vòng đời".
 * ============================================================================================================================
 */
import { parseWorkflow, type Workflow } from '../../core/workflow.js';
import { permissionFiles, type WorkflowDef } from './permissions.js';

export interface WorkflowStep {
  key: string; title: string; from: string[]; to: string | null;
  /** Mã quyền gác bước (theo trạng thái / theo cấp thì nhiều mã). */
  permissions: string[];
  reason: boolean; levels: number; ledger: boolean; sod: boolean | 'warn';
}
export interface WorkflowSummary {
  type: string; label: string; module: string; group: string;
  states: { key: string; label: string; group: string }[];
  steps: WorkflowStep[];
}

/** Đặc tả cho lõi (bỏ ghi chú — khuôn lõi chặt). */
export const specOf = ({ note: _n, ...w }: WorkflowDef) => w;

const summarize = (w: Workflow, module: string, group: string): WorkflowSummary => ({
  type: w.type, label: w.spec.label, module, group,
  states: Object.entries(w.spec.states).map(([key, s]) => ({ key, label: s.label, group: s.group })),
  steps: Object.entries(w.spec.transitions).map(([key, t]) => ({
    key, title: t.title, from: t.from ?? Object.keys(w.spec.states), to: t.to ?? null,
    permissions: [...new Set([t.permission, ...(t.levels ?? []).map((l) => l.permission)].flatMap((p) => (p && typeof p === 'object' ? Object.values(p) : p ? [p] : [])))] as string[],
    reason: (t.requires ?? []).includes('reason'), levels: t.levels?.length ?? 0, ledger: Boolean(t.ledger), sod: t.sod ?? false,
  })),
});

let cache: Map<string, { w: Workflow; module: string; group: string }> | null = null;
function load() {
  if (cache) return cache;
  const m = new Map<string, { w: Workflow; module: string; group: string }>();
  for (const f of permissionFiles()) for (const g of f.groups) {
    if (!g.workflow) continue;
    const where = `${f.module}.json · ${g.key}`;
    const cur = m.get(g.workflow.type);
    if (cur) throw new Error(`Vòng đời "${g.workflow.type}" khai hai nơi (${cur.module} · ${cur.group}, ${where})`);
    m.set(g.workflow.type, { w: parseWorkflow(JSON.stringify(specOf(g.workflow)), where), module: f.module, group: g.key });
  }
  return (cache = m);
}

/** Workflow của lõi theo type — phân hệ gọi một lần lúc nạp mã. Chưa khai thì dừng khởi động. */
export function workflowOf(type: string): Workflow {
  const v = load().get(type);
  if (!v) throw new Error(`Chưa khai vòng đời "${type}" ở modules/phan-quyen/permissions`);
  return v.w;
}
/** Tóm tắt mọi vòng đời (API, HT12). */
export const allWorkflows = (): WorkflowSummary[] => [...load().values()].map((v) => summarize(v.w, v.module, v.group));
