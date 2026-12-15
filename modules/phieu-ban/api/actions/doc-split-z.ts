/**
 * POST /api/v1/m/phieu-ban/docs/:id/split-z — tách dòng bỏ tích Xuất VAT (không hoá đơn) sang phiếu số + "Z", cùng khách (NT-BH-124; đường dẫn
 * giữ của TACHZ). Kết quả `{ main, z }`: `main` = phiếu chính còn dòng có Xuất VAT (null khi mọi dòng bỏ tích), `z` = phiếu số đuôi Z.
 */
// [2026-12-12 Nguyễn Văn Thủy] TACHZ — tách bill Z phiếu bán nhập tay (đóng góp)
// [2026-12-15 12:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: tách theo ô Xuất VAT của dòng (thay cột Z) (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { tachKhongXuatVat } from '../service.js';

export default defineAction({
  id: 'phieu-ban.doc.split-z', title: 'Tách hàng không xuất VAT của phiếu bán (phiếu số + Z, không hoá đơn)', tags: ['Phiếu bán nhập tay'],
  permission: 'phieu-ban:write', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND'],
  input: z.object({ id: z.string().trim().min(1).max(64) }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/docs/:id/split-z' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'phieu-ban.doc', objectId: (input) => input.id },
  handler: async (ctx, { id }) => tachKhongXuatVat(ctx, id),
});
