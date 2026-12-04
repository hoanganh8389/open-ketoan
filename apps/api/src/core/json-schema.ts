// @bizcity-layer P actions
// [2026-10-30 12:50 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — bản công bố kiến trúc: 4 lớp hợp đồng, luật hạ tầng, checklist nhận việc.
// [2026-10-30 08:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-009 — MCP ghi: lập nháp, đề xuất huỷ, luôn chờ duyệt; ADR-0009 đề xuất.
/**
 * zod → JSON Schema (draft 2020-12, phần con đủ cho các kiểu action đang dùng; kiểu lạ → {} kèm mô tả). Dùng cho công cụ MCP
 * (inputSchema / outputSchema) và bảng Capability Contract công bố ở GET /api/v1/system/capabilities. Không cần gói ngoài.
 */
// [2026-12-04 11:10 AM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — zod 4: dùng z.toJSONSchema có sẵn (zod 4 bỏ _def.typeName mà bản cũ đọc ⇒ mọi schema sẽ ra {} không báo lỗi).
//   Phía vào (io: 'input': trường có mặc định không bắt buộc, như isOptional() cũ); kiểu không biểu diễn được (z.custom, transform) → {}.
import { z } from 'zod';

export type Json = Record<string, unknown>;
export function zodToJson(s: z.ZodType): Json {
  const { $schema: _bo, ...j } = z.toJSONSchema(s, { target: 'draft-2020-12', io: 'input', unrepresentable: 'any' }) as Json;
  return j;
}
