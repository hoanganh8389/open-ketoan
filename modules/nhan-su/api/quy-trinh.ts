/**
 * Cầu nối module nhan-su ↔ Workflow của lõi (năng lực documents.workflow, bizcity_document@1 §5; CANON R-WF-15 — module không tự viết
 * logic duyệt). Luồng khai ở Sổ chức năng (chức năng nhan-su.* · vongDoi); lõi (`Workflow.plan`) quyết định chuyển có hợp lệ không: trạng thái nguồn,
 * quyền, cấp duyệt, tách nhiệm người lập, bắt lý do. Action của module vẫn ghi trạng thái, khoá phiên bản, kiểm nghiệp vụ và nộp sổ.
 *
 * Phần ADAPT (tối thiểu) ở đây:
 * - Câu báo khi sai trạng thái giữ khuôn cũ của module: "<chủ thể> đang ở trạng thái "<nhãn>" — không <việc> được", details
 *   `{ cause: 'state', status }` — nhãn lấy từ vòng đời ở sổ (một nguồn).
 * - Lõi chặn tách nhiệm (sod) bằng câu chung; module gắn lại mã đã công bố (NS_BL_SOD / NS_DT_SOD — hướng dẫn, bản đồ lỗi, test).
 * - Duyệt hai cấp: bảng lương lưu cấp 1 bằng status = submitted + approved1_by → `runDoc` suy ra trạng thái `approved1` (không đổi CSDL).
 */
// [2026-12-14 03:55 PM khanhtd] PHASE-044 — Framework-First: duyệt / chốt / huỷ của bảng lương, đợt thưởng, quyết toán nghỉ việc, bảng công, đơn từ đi Workflow lõi (đóng góp)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { AppError, Errors, parseWorkflow, type ActionContext, type Workflow, type WorkflowDoc, type WorkflowStep } from '@bizcity/module-sdk';
import type { RunKind, RunRow } from './store.js';

// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — vòng đời khai ở Sổ chức năng (modules/phan-quyen/so-chuc-nang, chức năng nhan-su.* · vongDoi), không còn tệp YAML (đóng góp)
/** Sổ chức năng: modules/phan-quyen/so-chuc-nang — từ api/ (chạy mã nguồn) hoặc dist/api/ (bản dựng). */
const SO = ['../../phan-quyen/so-chuc-nang/', '../../../phan-quyen/so-chuc-nang/'].map((p) => new URL(p, import.meta.url)).find((u) => existsSync(u));
if (!SO) throw new Error('nhan-su: không thấy Sổ chức năng (modules/phan-quyen/so-chuc-nang)');
const VONG_DOI = new Map<string, Record<string, unknown>>(
  readdirSync(SO).filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .flatMap((f) => (JSON.parse(readFileSync(new URL(f, SO), 'utf8')).chucNang ?? []) as { vongDoi?: { type: string; ghiChu?: unknown } }[])
    .flatMap((c) => (c.vongDoi ? [[c.vongDoi.type, c.vongDoi] as const] : []))
    .map(([type, { ghiChu: _g, ...v }]) => [type, v]),
);
const load = (type: string) => {
  const v = VONG_DOI.get(type);
  if (!v) throw new Error(`Sổ chức năng chưa khai vòng đời "${type}"`);
  return parseWorkflow(JSON.stringify(v), `Sổ chức năng · ${type}`);
};

/** Luồng bảng lương theo loại bảng (mỗi loại một bộ quyền). */
export const RUN_FLOW: Record<RunKind, Workflow> = {
  salary: load('nhan-su.bang-luong'),
  bonus: load('nhan-su.dot-thuong'),
  termination: load('nhan-su.quyet-toan-nghi-viec'),
  contractor: load('nhan-su.chi-cong-tac-vien'), // [2026-12-18 12:05 PM khanhtd] PHASE-044 — G21 / NT-NS-011 (đóng góp)
};
export const TIMESHEET_FLOW = load('nhan-su.bang-cong');
export const REQUEST_FLOW = load('nhan-su.don-tu');
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: luồng duyệt đổi số tài khoản (đóng góp)
export const BANK_FLOW = load('nhan-su.doi-stk');
// [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: luồng lệnh chi lương duyệt hai cấp (đóng góp)
export const ORDER_FLOW = load('nhan-su.lenh-chi');

/** Bảng lương / đợt thưởng / quyết toán nghỉ việc → chứng từ cho Workflow. Người lập (tách nhiệm) = người tính lại lần cuối (D044-7). */
export function runDoc(run: RunRow): WorkflowDoc {
  return {
    id: run.id,
    status: run.status === 'submitted' && run.approved1_by ? 'approved1' : run.status,
    createdBy: run.computed_by ?? null,
    levelsRequired: run.approval_levels ?? 1,
  };
}

/** "Bảng lương kỳ 2026-11" / "Đợt thưởng kỳ …" — chủ thể trong câu báo; tên loại lấy từ `label` của YAML. */
export const runSubject = (run: RunRow) => `${RUN_FLOW[run.kind].spec.label} kỳ ${run.period}`;

/**
 * Hỏi lõi chuyển `verb` có được không. Trả bước (đích, cấp vừa duyệt, có chạm sổ không); sai trạng thái → CONFLICT theo khuôn cũ;
 * tách nhiệm → FORBIDDEN kèm mã `sodCode`. Không ghi gì vào CSDL.
 */
export function planStep(ctx: ActionContext, flow: Workflow, verb: string, doc: WorkflowDoc, o: { subject: string; reason?: string; sodCode?: string }): WorkflowStep {
  try {
    return flow.plan(verb, doc, { id: ctx.actor.id, can: (p) => ctx.can(p) }, { reason: o.reason });
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    const t = flow.transition(verb);
    if (e.code === 'CONFLICT') {
      throw Errors.conflict(`${o.subject} đang ở trạng thái "${flow.label(doc.status).toLowerCase()}" — không ${t.title.toLowerCase()} được`, { cause: 'state', status: doc.status });
    }
    if (e.code === 'FORBIDDEN' && o.sodCode && t.sod === true && doc.createdBy === ctx.actor.id) throw Errors.forbidden(`${e.message} [${o.sodCode}]`);
    throw e;
  }
}
