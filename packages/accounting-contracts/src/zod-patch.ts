// @bizcity-layer C contracts
// [2026-12-04 12:12 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — zod 4: `.partial()` của khuôn có `.default()` VẪN áp mặc định khi trường vắng (zod 3 thì không)
//   ⇒ PATCH chỉ gửi một trường sẽ ghi đè các trường có mặc định. patchSchema bỏ mặc định trước khi cho tuỳ chọn — đúng nghĩa zod 3.
import { z } from 'zod';

type BoMacDinh<T> = T extends z.ZodDefault<infer I> ? BoMacDinh<I> : T extends z.ZodPrefault<infer I> ? BoMacDinh<I> : T;
export type PatchShape<S extends z.ZodRawShape> = { [K in keyof S]: z.ZodOptional<BoMacDinh<S[K]>> };

/** Khuôn PATCH từ khuôn tạo: mọi trường tuỳ chọn, KHÔNG áp mặc định khi vắng. Giữ chế độ khoá lạ (strict / strip) của khuôn gốc. */
export function patchSchema<S extends z.ZodRawShape>(s: z.ZodObject<S>): z.ZodObject<PatchShape<S>> {
  const shape: Record<string, z.ZodType> = {};
  for (const [k, v] of Object.entries(s.shape)) {
    let t = v as z.ZodType;
    while (t instanceof z.ZodDefault || t instanceof z.ZodPrefault) t = t.unwrap() as z.ZodType;
    shape[k] = t.optional();
  }
  return s.extend(shape) as unknown as z.ZodObject<PatchShape<S>>;
}
