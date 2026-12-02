// @bizcity-layer D modules/mua-hang
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 §3.1: cấu hình AI theo đơn vị (bảng ai_cau_hinh, JSON) + khoá API mã hoá ở kho bí mật của nền
// (tenant_secrets, tên ai.api-key) — giao diện chỉ thấy "đã đặt / chưa đặt", không bao giờ thấy khoá (đóng góp)
import { sql } from 'kysely';
import { z } from 'zod';
import { secretsFor, type SecretDecl } from '@bizcity/platform/core/secrets';
import type { Db } from '../../../db/client.js';
import { Errors } from '../../../core/errors.js';
import { MUC_SUY_NGHI, NHA_CUNG_CAP, type KetNoi } from './nha-cung-cap.js';

export const cauHinhInput = z.object({
  batDat: z.boolean().default(false),
  nhaCungCap: z.enum(NHA_CUNG_CAP).default('anthropic'),
  moHinh: z.string().trim().min(1, 'Nhập tên mô hình').max(120).default('claude-opus-5-5'),
  /** Địa chỉ API (trống = mặc định của hãng). Kiểu OpenAI: vd https://api.openai.com/v1 hoặc máy chủ nội bộ. */
  diaChi: z.string().trim().max(300).refine((v) => !v || /^https?:\/\//.test(v), 'Địa chỉ API bắt đầu bằng http:// hoặc https://').default(''),
  mucSuyNghi: z.enum(MUC_SUY_NGHI).default('high'),
  /** Tối đa số lượt nhận diện mỗi tháng (kiểm soát chi phí). */
  gioiHanThang: z.number().int().min(1).max(100_000).default(300),
  /** Dung lượng tối đa một lượt (MB, mọi tệp cộng lại). */
  gioiHanMb: z.number().min(1).max(18, 'Tối đa 18 MB một lượt (giới hạn đường truyền 25 MB sau mã hoá)').default(15),
});
export type CauHinhAi = z.infer<typeof cauHinhInput>;
export const CAU_HINH_MAC_DINH: CauHinhAi = cauHinhInput.parse({});

const BI_MAT: SecretDecl[] = [{ name: 'ai.api-key', scope: 'tenant', label: 'Khoá API của nhà cung cấp AI' }];
const biMat = (trx: Db, tenantId: string, actor: string, readOnly = true) => secretsFor(trx, { tenantId, module: 'ai', actor, declared: BI_MAT, readOnly });

export async function docCauHinh(trx: Db, tenantId: string): Promise<CauHinhAi & { capNhat: { boi: string; luc: string | null } }> {
  const r = (await sql<{ data: unknown; updated_by: string; updated_at: Date }>`SELECT data, updated_by, updated_at FROM ai_cau_hinh WHERE tenant_id = ${tenantId}`.execute(trx)).rows[0];
  const ok = cauHinhInput.safeParse(r?.data ?? {});
  return { ...(ok.success ? ok.data : CAU_HINH_MAC_DINH), capNhat: { boi: r?.updated_by ?? '', luc: r ? new Date(r.updated_at).toISOString() : null } };
}

export async function trangThaiKhoa(trx: Db, tenantId: string, actor: string) {
  try { return await biMat(trx, tenantId, actor).has('ai.api-key'); } catch { return { set: false, updatedAt: null, updatedBy: null }; }
}

/** Lưu cấu hình; khoa: chuỗi mới = đặt khoá, null = xoá khoá, undefined = giữ nguyên. */
export async function luuCauHinh(trx: Db, tenantId: string, actor: string, input: CauHinhAi, khoa: string | null | undefined) {
  const cu = await docCauHinh(trx, tenantId);
  await sql`INSERT INTO ai_cau_hinh (tenant_id, data, updated_by, updated_at) VALUES (${tenantId}, ${JSON.stringify(input)}::jsonb, ${actor}, now())
    ON CONFLICT (tenant_id) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(trx);
  const s = biMat(trx, tenantId, actor, false);
  if (typeof khoa === 'string' && khoa.trim()) {
    try { await s.set('ai.api-key', khoa.trim(), { note: `${input.nhaCungCap} · ${input.moHinh}` }); } catch (e) {
      if ((e as { code?: string }).code === 'NOT_READY') throw Errors.validation('Máy chủ chưa bật mã hoá bí mật (biến BIZCITY_SECRETS_KEY) — báo quản trị máy chủ đặt khoá gốc rồi đặt lại khoá API');
      throw e;
    }
  } else if (khoa === null) await s.delete('ai.api-key');
  const { capNhat: _c, ...truoc } = cu;
  return { truoc, sau: input, doiKhoa: khoa === null ? 'xoa' : typeof khoa === 'string' && khoa.trim() ? 'dat' : 'giu' };
}

/** Cấu hình + khoá để gọi AI; chưa bật / chưa có khoá → báo rõ cách gỡ. */
export async function layKetNoi(trx: Db, tenantId: string, actor: string): Promise<{ cfg: CauHinhAi; ketNoi: KetNoi }> {
  const cfg = await docCauHinh(trx, tenantId);
  if (!cfg.batDat) throw Errors.validation('Chưa bật AI nhận diện — vào Hệ thống › Cấu hình AI (HT21) bật và đặt khoá API');
  let khoa: string | null;
  try { khoa = await biMat(trx, tenantId, actor).get('ai.api-key'); } catch (e) {
    if ((e as { code?: string }).code === 'NOT_READY') throw Errors.validation('Máy chủ chưa bật mã hoá bí mật (BIZCITY_SECRETS_KEY) — báo quản trị máy chủ');
    throw e;
  }
  if (!khoa) throw Errors.validation('Chưa đặt khoá API của nhà cung cấp AI — vào Hệ thống › Cấu hình AI (HT21)');
  return { cfg, ketNoi: { nhaCungCap: cfg.nhaCungCap, khoa, diaChi: cfg.diaChi || undefined } };
}
