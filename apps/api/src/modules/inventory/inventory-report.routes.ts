// @bizcity-layer D modules/kho
// [2026-11-01 03:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — tách khỏi inventory.routes.ts (Kernel): route báo cáo kho là module kho; Kernel không import báo cáo (chuẩn bị packages/kernel, PHASES 2.3)
// [2026-11-03 06:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-024 — route đối chiếu sổ chi tiết kho ↔ sổ cái (GET /api/v1/inventory/reconcile)
// [2026-11-03 04:30 PM Nguyễn Văn Thủy] NHOM — nhập xuất tồn: lọc ?groups= (nhóm hàng, gồm nhóm con), gom theo nhóm cấp 1 / 2 / 3 (đóng góp)
/**
 * Báo cáo kho (module kho, đọc inventory_movements qua inventory-report.service.ts):
 *   GET  /api/v1/inventory/stock-movement báo cáo nhập xuất tồn theo chi nhánh, mặt hàng
 *   GET  /api/v1/inventory/stock-summary  nhập xuất tồn, mua hàng, giá vốn gom theo phân loại hàng / chi nhánh / nhà cung cấp
 *   GET  /api/v1/inventory/item-ledger    sổ chi tiết một mặt hàng
 *   GET  /api/v1/inventory/items          danh sách mặt hàng để chọn (tìm theo mã, tên)
 *   GET  /api/v1/inventory/reconcile      đối chiếu sổ chi tiết kho với số dư tài khoản hàng tồn kho tới hết kỳ
 * Lắp ở GOODS (phan-he/loi.ts) cùng inventoryRoutes của Kernel — đường dẫn API như cũ.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { maskFields } from '@bizcity/platform/core/field-mask';
import { authOf, requirePermission, type Permission } from '../../core/auth.js';
import { ok } from '../../core/http.js';
import { perm } from '../access/permissions.js';
import { inventoryReportService, STOCK_GROUPS } from './inventory-report.service.js';

// [2026-12-09 kiennt] NT-KHO-011 — ô chọn hàng (chỉ mã, tên, ĐVT, mã thuế, SỐ LƯỢNG tồn — không có giá trị) mở cho người có quyền xem nghiệp vụ kho
//   (thủ kho = vai Nhân viên) để lập phiếu kho; người khác vẫn cần reports:read như cũ (đóng góp)
const XEM_KHO = ['kho:adjustment-read', 'kho:transfer-read', 'kho:stock-count-read'];
const baoCao = requirePermission('reports:read');
const coQuyenXemKho = (req: FastifyRequest): boolean => Boolean(req.auth && XEM_KHO.some((p) => req.auth!.permissions.has(p as never)));
// [2026-12-30 09:04 PM Nguyễn Văn Thủy] VFER-V6 — ô chọn hàng của phiếu mua: bộ phận mua (không có quyền kho / reports:read) bị 403 → mở riêng ô chọn hàng cho người lập / sửa phiếu mua (đóng góp)
const LAP_MUA = ['mua-hang:document-create', 'mua-hang:document-update'];
const coQuyenChonHang = (req: FastifyRequest): boolean => coQuyenXemKho(req) || Boolean(req.auth && LAP_MUA.some((p) => req.auth!.permissions.has(p as never)));
// [2026-12-23 09:40 PM Nguyễn Văn Thủy] BL-13 — thủ kho (quyền xem nghiệp vụ kho) xem số lượng ở ACC83 / ACC82 / KHO06; giá, thành tiền, giá vốn
//   và dòng tổng tiền che ở máy chủ bằng maskFields của lõi khi thiếu kho:stock-value-read (Q-07, L3-C02) (đóng góp)
const GIA = (): Permission => perm('kho:stock-value-read');
const COT_GIA = ['openingValue', 'inValue', 'outValue', 'closingValue', 'purchaseValue', 'cogsValue', 'transferInValue', 'transferOutValue', 'internalInValue', 'internalOutValue'];
const luat = (paths: string[]): Record<string, Permission> => Object.fromEntries(paths.map((k) => [k, GIA()]));
const luatBaoCao = () => luat([...COT_GIA.map((k) => `rows.*.${k}`), ...COT_GIA.map((k) => `totals.${k}`)]);
const luatSoChiTiet = () => luat(['rows.*.inValue', 'rows.*.outValue', 'rows.*.balanceValue', 'opening.value', 'closing.value']);
/** Che cột giá theo quyền người gọi; `masked` = cột bị che (màn bỏ cột, tệp xuất không có giá). */
const cheGia = <T extends object>(req: FastifyRequest, value: T, rules: Record<string, Permission>): T & { masked: string[] } => {
  const a = authOf(req);
  const r = maskFields(value, rules, { can: (p) => a.permissions.has(p) });
  return { ...r.value, masked: r.masked };
};

const tags = ['Kho và giá vốn'];
const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ dạng YYYY-MM');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const branchCodes = z
  .string()
  .optional()
  .transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined));

export async function inventoryReportRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();

  r.get('/api/v1/inventory/stock-movement', {
    preHandler: async (req, reply) => (coQuyenXemKho(req) ? undefined : baoCao(req, reply)), // BL-13: thủ kho xem số lượng
    schema: { tags, summary: 'Báo cáo nhập xuất tồn', querystring: z.object({ from: date, to: date, branchCodes, warehouseCodes: branchCodes, search: z.string().optional(), groups: branchCodes }) },
    handler: async (req) => ok(cheGia(req, await inventoryReportService.stockMovement(authOf(req), req.query), luatBaoCao())),
  });

  r.get('/api/v1/inventory/stock-summary', {
    preHandler: async (req, reply) => (coQuyenXemKho(req) ? undefined : baoCao(req, reply)), // BL-13: thủ kho xem số lượng
    schema: {
      tags, summary: 'Nhập xuất tồn, mua hàng, giá vốn gom theo phân loại hàng, chi nhánh, nhà cung cấp',
      querystring: z.object({ from: date, to: date, branchCodes, warehouseCodes: branchCodes, search: z.string().optional(), groupBy: z.enum(STOCK_GROUPS).default('itemGroup'), groups: branchCodes }),
    },
    handler: async (req) => ok(cheGia(req, await inventoryReportService.stockSummary(authOf(req), req.query), luatBaoCao())),
  });

  r.get('/api/v1/inventory/item-ledger', {
    preHandler: async (req, reply) => (coQuyenXemKho(req) ? undefined : baoCao(req, reply)), // BL-13: thủ kho xem số lượng
    schema: { tags, summary: 'Sổ chi tiết hàng hoá', querystring: z.object({ sku: z.string().min(1), from: date, to: date, branchCodes, warehouseCodes: branchCodes }) },
    handler: async (req) => ok(cheGia(req, await inventoryReportService.itemLedger(authOf(req), req.query), luatSoChiTiet())),
  });

  // [2026-11-11 Nguyễn Văn Thủy] thẻ chỉ số danh mục mặt hàng: hết hàng / âm kho (đóng góp)
  r.get('/api/v1/inventory/stock-counts', {
    preHandler: requirePermission('reports:read'),
    schema: { tags, summary: 'Đếm mặt hàng còn hàng / hết hàng / âm kho (tồn hiện tại, ĐVT nhỏ nhất)', querystring: z.object({ branchCode: z.string().optional() }) },
    handler: async (req) => ok(await inventoryReportService.stockCounts(authOf(req), req.query)),
  });

  r.get('/api/v1/inventory/items', {
    preHandler: async (req, reply) => (coQuyenChonHang(req) ? undefined : baoCao(req, reply)),
    schema: { tags, summary: 'Danh sách mặt hàng để chọn', querystring: z.object({ search: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).default(50), branchCode: z.string().optional(), warehouseCode: z.string().trim().max(64).optional().describe('Tồn theo một phân kho (mã kho); trống = cả chi nhánh / mọi chi nhánh'), brands: z.string().max(4000).optional().describe('Chỉ mặt hàng thuộc các nhãn này (mã nhãn, phẩy ngăn cách)'), skus: z.string().max(40000).optional().describe('Chỉ các mã này (phẩy ngăn cách)'), groupRole: z.string().trim().max(32).optional().describe('Chỉ mặt hàng thuộc cây nhóm có vai trò này (vd service = nhóm Dịch vụ)') }) },
    handler: async (req) => ok(await inventoryReportService.items(authOf(req), req.query)),
  });

  r.get('/api/v1/inventory/reconcile', {
    preHandler: requirePermission('reports:read'),
    schema: {
      tags, summary: 'Đối chiếu sổ chi tiết kho với số dư tài khoản hàng tồn kho (theo chi nhánh, mặt hàng) tới hết kỳ',
      querystring: z.object({ period, branchCodes, search: z.string().optional() }),
    },
    handler: async (req) => ok(await inventoryReportService.reconcile(authOf(req), req.query)),
  });
}
