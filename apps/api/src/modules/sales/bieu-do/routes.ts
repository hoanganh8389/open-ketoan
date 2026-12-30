// @bizcity-layer D modules/ban-hang
// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — API riêng của báo cáo biểu đồ (không dùng chung route với báo cáo bảng) (đóng góp)
/**
 * GET /api/v1/bieu-do/bo-loc
 *     danh sách cho bộ lọc: các cấp cơ cấu tổ chức (Công ty → Miền → Chi nhánh → Tỉnh → Cửa hàng, theo cây DM16),
 *     mọi đơn vị (mã, tên, cấp, cấp trên), nhãn hàng có mặt hàng, cây nhóm hàng DM11.
 * GET /api/v1/bieu-do/ban-hang?ky=&den=&donVi=&nhan=&nhom=&khoi=&chiSo=&theo=
 *     ky       hom-nay | 7-ngay | 28-ngay (mặc định) | quy | nam — tính lùi từ `den` (mặc định hôm nay)
 *     donVi    mã một nút bất kỳ của cây cơ cấu (lấy cả nhánh con); bỏ trống = toàn hệ thống
 *     nhan     mã nhãn hàng · nhom mã nhóm hàng (lấy cả nhóm con)
 *     khoi     tên khối cần tính, cách nhau dấu phẩy; bỏ trống = mọi khối (xem ban-hang.ts)
 *     chiSo    khối cuaHang: doanh-thu | so-sp | lai-gop · theo  khối luanChuyen: nhom | nhan | cua-hang
 */
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sql } from 'kysely';
import { db } from '../../../db/client.js';
import { authOf, requirePermission } from '../../../core/auth.js';
import { ok } from '../../../core/http.js';
import { Errors } from '../../../core/errors.js';
import { KY_MA, so, soNgayGiua, tinhKy, traPhamVi, type Khoi, type NguCanh } from './khung.js';
import { KHOI_BAN_HANG } from './ban-hang.js';
import { thamSoChiNhanh } from '../../access/quyen-chi-nhanh.js';

const tags = ['Báo cáo biểu đồ'];
const ngay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const ma = z.string().trim().max(60).optional().transform((s) => s || undefined);
const homNay = () => { const d = new Date(Date.now() + 7 * 3_600_000); return d.toISOString().slice(0, 10); }; // giờ Việt Nam

/** Chạy các khối được hỏi song song; một khối lỗi không làm hỏng cả màn (khối đó trả { loi }). */
async function chayKhoi(bang: Record<string, Khoi>, nc: NguCanh, khoi: string | undefined) {
  const ten = khoi ? khoi.split(',').map((s) => s.trim()).filter(Boolean) : Object.keys(bang);
  const sai = ten.filter((t) => !bang[t]);
  if (sai.length) throw Errors.validation(`Không có khối: ${sai.join(', ')}`);
  const kq = await Promise.all(ten.map(async (t) => {
    try { return [t, await bang[t]!(nc)] as const; } catch (e) { nc.loi?.(t, e); return [t, { loi: 'Không tính được khối này' }] as const; }
  }));
  return Object.fromEntries(kq);
}

export async function bieuDoRoutes(app: FastifyInstance): Promise<void> {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const pre = requirePermission('reports:read');

  r.get('/api/v1/bieu-do/bo-loc', {
    preHandler: pre,
    schema: { tags, summary: 'Danh sách cho bộ lọc báo cáo biểu đồ: cấp cơ cấu, đơn vị, nhãn hàng, nhóm hàng' },
    handler: async (req) => {
      const t = authOf(req).tenantId;
      const [dv, nhan, nhom] = await Promise.all([
        sql<{ code: string; name: string; level_label: string | null; unit_path: string | null; unit_level: number | null; is_active: boolean }>`
          SELECT code, name, level_label, unit_path, unit_level, is_active FROM branches WHERE tenant_id = ${t}
           ORDER BY unit_path NULLS LAST, sort_order, code`.execute(db),
        sql<{ code: string; name: string; n: string }>`
          SELECT ic.code, ic.name, COUNT(p.id) AS n FROM item_classes ic JOIN products p ON p.tenant_id = ic.tenant_id AND p.brand_code = ic.code
           WHERE ic.tenant_id = ${t} AND ic.kind = 'brand' GROUP BY 1, 2 ORDER BY 2`.execute(db),
        sql<{ code: string; name: string; parent_code: string | null }>`
          SELECT code, name, parent_code FROM item_classes WHERE tenant_id = ${t} AND kind = 'group' AND is_active IS NOT FALSE ORDER BY code`.execute(db),
      ]);
      // Thứ tự cấp: theo độ sâu nhỏ nhất của mỗi nhãn cấp; cấp lá (Cửa hàng) luôn cuối.
      const sau = new Map<string, number>();
      for (const d of dv.rows) {
        const nhanCap = d.level_label || 'Đơn vị';
        const s = (d.unit_path ?? d.code).split('/').length;
        if (!sau.has(nhanCap) || s < sau.get(nhanCap)!) sau.set(nhanCap, s);
      }
      const LA = 'Cửa hàng';
      // [2026-12-15 11:40 AM Nguyễn Văn Thủy] BIEU-DO — bộ lọc theo thiết kế: chỉ ba cấp Công ty → Chi nhánh → Cửa hàng (cấp xen giữa như Miền, Tỉnh
      //   không thành ô riêng, vẫn nối tầng theo đường dẫn); cây không có đủ ba nhãn này thì giữ mọi cấp như cũ
      const CAP_CHUAN = ['Công ty', 'Chi nhánh', LA];
      const chuan = CAP_CHUAN.filter((c) => sau.has(c));
      const cap = chuan.length >= 2 ? chuan : [...sau.entries()].filter(([k]) => k !== LA).sort((a, b) => a[1] - b[1]).map(([k]) => k);
      if (chuan.length < 2 && sau.has(LA)) cap.push(LA);
      return ok({
        cap,
        donVi: dv.rows.map((d) => {
          const p = (d.unit_path ?? d.code).split('/');
          return { ma: d.code, ten: d.name, cap: d.level_label || 'Đơn vị', tren: p.length > 1 ? p[p.length - 2]! : '', duong: d.unit_path ?? d.code, dong: !d.is_active };
        }),
        nhan: nhan.rows.map((x) => ({ ma: x.code, ten: x.name, soMa: so(x.n) })),
        nhom: nhom.rows.map((x) => ({ ma: x.code, ten: x.name, tren: x.parent_code ?? '' })),
      });
    },
  });

  r.get('/api/v1/bieu-do/ban-hang', {
    preHandler: pre,
    schema: {
      tags, summary: 'Báo cáo biểu đồ bán hàng (BH29) — tốc độ bán, cửa hàng, nhãn, luân chuyển, kênh, vùng',
      querystring: z.object({ ky: z.enum(KY_MA).default('28-ngay'), tu: ngay.optional(), den: ngay.optional(), donVi: ma, chiNhanh: z.string().trim().max(8000).optional().transform((s) => s || undefined), nhan: ma, nhom: z.string().trim().max(4000).optional().transform((s) => s || undefined), khoi: z.string().max(200).optional(), chiSo: ma, theo: ma, branchCodes: thamSoChiNhanh }),
    },
    handler: async (req) => {
      const auth = authOf(req); const q = req.query;
      // [2026-12-15 11:40 AM Nguyễn Văn Thủy] BIEU-DO — kỳ 'khoang' cần từ ngày ≤ đến ngày, tối đa hai năm
      if (q.ky === 'khoang') {
        if (!q.tu) throw Errors.validation('Chọn từ ngày cho khoảng thời gian');
        const den = q.den ?? homNay();
        if (q.tu > den) throw Errors.validation('Từ ngày phải trước hoặc bằng đến ngày');
        if (soNgayGiua(q.tu, den) > 731) throw Errors.validation('Khoảng thời gian tối đa 2 năm');
      }
      const ky = tinhKy(q.ky, q.den ?? homNay(), q.tu);
      const pv = await traPhamVi(auth, q);
      // [2026-12-31 01:47 AM Nguyễn Văn Thủy] VFER-V6 — quét 403 31/12: GĐ chi nhánh phạm vi chi nhánh 403 ở BH29 vì lệnh không lọc được chi nhánh. branchCodes do tầng phạm vi
      //   tự điền = chi nhánh người xem được thấy: đơn vị / chi nhánh chọn trên màn chỉ còn phần trong phạm vi (trống = như cũ) (đóng góp)
      if (q.branchCodes?.length) {
        const trong = (await sql<{ id: string }>`SELECT id FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ANY(${q.branchCodes})`.execute(db)).rows.map((x) => x.id);
        pv.branchIds = pv.branchIds ? pv.branchIds.filter((id) => trong.includes(id)) : trong;
      }
      const nc: NguCanh = { auth, ky, pv, tuyChon: { chiSo: q.chiSo, theo: q.theo }, loi: (k, e) => req.log.error({ err: e, khoi: k }, 'bieu-do: khối lỗi') };
      return ok({
        ky,
        phamVi: { donVi: pv.donVi, nhan: pv.nhan, nhom: pv.nhom, soDonVi: pv.branchIds?.length ?? null },
        khoi: await chayKhoi(KHOI_BAN_HANG, nc, q.khoi),
      });
    },
  });
}
