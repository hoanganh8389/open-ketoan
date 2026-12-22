// @bizcity-layer P permissions
// [2026-12-22 11:30 PM Nguyễn Văn Thủy] KHUNG-ERP — sổ chức năng trung tâm + không gian làm việc của tôi + việc cần làm (đóng góp)
/**
 * SỔ CHỨC NĂNG — nơi DUY NHẤT khai: phân hệ → chức năng (màn) → thao tác → khoá quyền, kèm luật "việc cần làm".
 * Giao diện dựng từ sổ: menu trái + mục bung (phân hệ → nhom → thuTu, khu báo cáo), trang chủ phân hệ, bảng phân quyền HT12.
 * Mỗi phân hệ một tệp `so-chuc-nang/<phân hệ>.json`, sửa TAY theo quy tắc (viết MD mô tả → khai ở đây → code); không tự sinh.
 *   - `chucNang[]`: id bất biến, mã, tên, loại, module sở hữu (code), đường dẫn, thao tác → khoá quyền đang dùng, chỗ hiện (phanHe, nhom, thuTu, khu) + chỗ hiện thêm `hienO`.
 *   - `viec[]`: việc sinh từ sổ chứng từ chung — loại chứng từ × trạng thái, ai thấy (`can` = "<id chức năng>:<thao tác>"), bấm mở đâu.
 * Khoá quyền giữ nguyên khoá đang chạy (không ai mất quyền); màn đã đăng ký ở man-hinh.ts thì quyền thật lấy qua quyenThaoTac (kéo theo).
 *
 *   GET /api/v1/so-chuc-nang       toàn bộ sổ + kết quả kiểm khớp (HT12 › Sổ chức năng)
 *   GET /api/v1/khong-gian?cn=     không gian của người đăng nhập: phân hệ / chức năng được dùng ở chi nhánh cn, việc cần làm, phiếu dở của tôi
 *   registerWorkSource(...)        phân hệ đăng ký thêm nguồn việc tính riêng (vd Mua hàng: lệch giá, nợ đến hạn)
 */
import { readdirSync, readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { requireAuthenticated, requirePermission, type AuthContext } from '@bizcity/platform/core/auth';
import { ok } from '../../core/http.js';
import { Errors } from '../../core/errors.js';
import { db } from '../../db/client.js';
import { danhSachManHinh, quyenThaoTac } from './man-hinh.js';
import { biCam, quyenTheoChiNhanh } from './quyen-chi-nhanh.js';

export type LoaiCN = 'chung-tu' | 'bao-cao' | 'danh-muc' | 'tien-ich' | 'thiet-lap' | 'bieu-do';
/** Một chỗ hiện của chức năng trên menu: phân hệ → nhóm, thứ tự; khu "bao-cao" = mục báo cáo của phân hệ; duongDan = mục menu có tham số riêng. */
export interface ViTri { phanHe: string; nhom: string; thuTu: number; khu?: 'bao-cao'; duongDan?: string }
export interface ChucNang {
  id: string; ma: string; maCu: string[]; ten: string; phanHe: string; nhom: string; thuTu: number; khu?: 'bao-cao'; duongDanMenu?: string;
  /** Mở được nhưng không liệt kê ở menu (màn lập phiếu mở từ danh sách). */
  anMenu?: boolean;
  loai: LoaiCN; module: string; duongDan: string;
  thaoTac: Record<string, string>; hienO?: ViTri[]; phamVi: 'chi-nhanh' | 'toan-don-vi'; phuTrach: { nghiepVu: string; kyThuat: string };
  trangThai: string; taiLieu: string;
}
/**
 * Luật việc cần làm. Đếm từ sổ chứng từ chung (chungTu × trangThai), hoặc hỏi module qua `nguon` — đường GET của module, gọi bằng phiên của
 * người dùng (quyền + phạm vi chi nhánh do module tự thi hành), trả { so, cuNhat?, muc? }.
 */
export interface LuatViec { key: string; ten: string; chungTu: string[]; trangThai: string[]; nguon?: string; can: string; muc: 'loi' | 'canh-bao' | 'thong-tin'; moTai: string }
/** Phân hệ = một nhóm trên menu trái. the = các mục hiện thành thẻ đầu trang; rieng = lớp Phần riêng; an = không hiện ở menu trái. */
export interface PhanHe {
  key: string; ten: string; icon: string; thuTu: number; moTa: string; mau: string; module?: string; homeLabel?: string; the?: string[]; rieng?: boolean; an?: boolean;
  /** Việc chưa có màn, theo nhóm (trang Đang phát triển). */
  sapCo?: { nhom: string; ten: string[] }[];
}
interface TepSo { phanHe: PhanHe; viec: LuatViec[]; chucNang: ChucNang[] }

const THU_MUC = new URL('./so-chuc-nang/', import.meta.url);
let so: TepSo[] | null = null;
/** Đọc sổ (một lần mỗi tiến trình). */
export function docSo(): TepSo[] {
  so ??= readdirSync(THU_MUC).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(new URL(f, THU_MUC), 'utf8')) as TepSo)
    .sort((a, b) => a.phanHe.thuTu - b.phanHe.thuTu);
  return so;
}
export const tatCaChucNang = (): ChucNang[] => docSo().flatMap((t) => t.chucNang);

/** Khoá quyền thật của một thao tác: màn đã đăng ký ở man-hinh.ts → quyenThaoTac (kéo theo quyền Core); không thì khoá khai trong sổ. */
function quyenCua(cn: ChucNang, tt: string): string {
  const dk = danhSachManHinh().find((m) => m.key === cn.id);
  return dk?.thaoTac[tt] ? quyenThaoTac(cn.id, tt) : cn.thaoTac[tt]!;
}
/** Quyền tối thiểu để thấy chức năng: thao tác Xem; chưa khai Xem thì danh mục cần catalog:read, còn lại cần một thao tác bất kỳ. */
function quyenXem(cn: ChucNang): string[] {
  if (cn.thaoTac.xem) return [quyenCua(cn, 'xem')];
  const ds = Object.keys(cn.thaoTac).map((k) => quyenCua(cn, k));
  return cn.loai === 'danh-muc' ? ['catalog:read'] : ds;
}

/** Kiểm khớp sổ: id trùng, luật việc trỏ sai chức năng / thao tác, màn đã đăng ký mà sổ chưa có. Không tự sửa, chỉ báo. */
export function kiemSo(): string[] {
  const loi: string[] = [];
  const all = tatCaChucNang();
  const ids = new Map<string, number>();
  for (const c of all) ids.set(`${c.id}|${c.duongDan}`, (ids.get(`${c.id}|${c.duongDan}`) ?? 0) + 1);
  for (const [k, n] of ids) if (n > 1) loi.push(`Trùng chức năng ${k}`);
  for (const t of docSo()) for (const v of t.viec) {
    if (!v.nguon && !v.chungTu.length) loi.push(`Việc ${v.key}: thiếu chungTu hoặc nguon`);
    const [id, tt] = v.can.split(':');
    const c = all.find((x) => x.id === id);
    if (!c) loi.push(`Việc ${v.key}: không có chức năng ${id}`);
    else if (!c.thaoTac[tt!]) loi.push(`Việc ${v.key}: chức năng ${id} không có thao tác ${tt}`);
  }
  const keys = new Set(docSo().map((t) => t.phanHe.key));
  for (const c of all) for (const h of [c, ...(c.hienO ?? [])]) if (!keys.has(h.phanHe)) loi.push(`Chức năng ${c.id}: không có phân hệ ${h.phanHe}`);
  for (const t of docSo()) for (const c of t.chucNang) if (c.phanHe !== t.phanHe.key) loi.push(`Chức năng ${c.id} khai phanHe ${c.phanHe} nhưng nằm ở tệp ${t.phanHe.key}`);
  for (const m of danhSachManHinh()) if (!all.some((c) => c.id === m.key)) loi.push(`Màn ${m.key} (${m.ma}) đã đăng ký nhưng chưa có trong sổ chức năng`);
  return loi;
}

// ── Nguồn việc do phân hệ tự tính ────────────────────────────────────────────────────────────────────────────────────────────
export interface ViecTinh { key: string; ten: string; so: number; muc: 'loi' | 'canh-bao' | 'thong-tin'; moTai: string; soTien?: number }
interface NguonViec { phanHe: string; /** Tính được theo phạm vi chi nhánh; false = chỉ người xem cả đơn vị thấy. */ theoChiNhanh: boolean; tinh: (tenantId: string) => Promise<ViecTinh[]> }
const nguon: NguonViec[] = [];
export function registerWorkSource(n: NguonViec): void { nguon.push(n); }

// ── Không gian của tôi ──────────────────────────────────────────────────────────────────────────────────────────────────────
async function quyenNguoi(auth: AuthContext, cn: string) {
  const q = await quyenTheoChiNhanh(auth);
  const them = new Set(cn ? q.theoChiNhanh[cn] ?? [] : []);
  const cam = cn ? q.camTheoChiNhanh[cn] ?? [] : [];
  const co = (p: string) => (auth.permissions.has(p as never) || them.has(p as never)) && !biCam(cam, p);
  // Phạm vi đọc chứng từ: null = cả đơn vị; đang làm ở một chi nhánh thì đếm việc của chi nhánh đó.
  const pham = q.rong ? [] : cn ? [cn] : q.branches;
  return { co, pham, caDonVi: !q.rong && q.branches === null };
}

const DOI_MO: Record<string, string> = {
  'purchase.order': '/mua-hang/tong-hop?loai=order', 'inventory.receipt': '/mua-hang/tong-hop?loai=receipt', 'purchase.cost': '/mua-hang/tong-hop?loai=cost',
  'inventory.issue': '/mua-hang/tong-hop?loai=issue', 'inventory.exchange': '/mua-hang/tong-hop?loai=exchange', 'finance.payment': '/mua-hang/tong-hop?loai=payment',
  'purchase.rebate': '/mua-hang/chiet-khau', 'inventory.transfer': '/kho/chuyen-kho', 'accounting.journal': '/nghiep-vu/phieu-ke-toan',
  'sales.invoice': '/app/phieu-ban/don-dat-hang', 'purchase.contract': '/mua-hang/hop-dong', 'pricing.policy': '/mua-hang/chinh-sach',
};

export async function soChucNangRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/so-chuc-nang', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: ['Phân quyền'], summary: 'Sổ chức năng toàn hệ thống: phân hệ, chức năng, thao tác, khoá quyền, luật việc + kết quả kiểm khớp' },
    handler: async () => ok({
      phanHe: docSo().map((t) => ({ ...t.phanHe, soChucNang: t.chucNang.length, viec: t.viec })),
      chucNang: tatCaChucNang().map((c) => ({ ...c, quyen: Object.fromEntries(Object.keys(c.thaoTac).map((k) => [k, quyenCua(c, k)])) })),
      kiem: kiemSo(),
    }),
  });

  // [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — bố cục menu dựng từ sổ: ai đăng nhập cũng đọc được (không lộ dữ liệu, chỉ chỗ đặt màn); màn có hiện hay không vẫn do quyền của menu (đóng góp)
  app.get('/api/v1/so-chuc-nang/bo-cuc', {
    preHandler: requireAuthenticated(),
    schema: { tags: ['Phân quyền'], summary: 'Bố cục từ sổ chức năng: phân hệ (nhóm menu trái) → nhóm → chức năng theo thứ tự, thao tác → khoá quyền (menu, trang phân hệ, HT12)' },
    handler: async () => ok({
      phanHe: docSo().map((t) => t.phanHe),
      chucNang: tatCaChucNang().filter((c) => c.trangThai !== 'ngung').map((c) => ({
        id: c.id, ma: c.ma, ten: c.ten, loai: c.loai, phanHe: c.phanHe, nhom: c.nhom, thuTu: c.thuTu, khu: c.khu, duongDan: c.duongDan,
        duongDanMenu: c.duongDanMenu, anMenu: c.anMenu, hienO: c.hienO,
        // Thao tác → khoá quyền thật + nhãn (nhãn của màn đã đăng ký ở man-hinh.ts nếu có): HT12 dựng bảng phân quyền từ đây.
        thaoTac: Object.fromEntries(Object.keys(c.thaoTac).map((k) => [k, { quyen: quyenCua(c, k), nhan: danhSachManHinh().find((m) => m.key === c.id)?.thaoTac[k]?.nhan ?? null }])),
      })),
    }),
  });

  app.get<{ Querystring: { cn?: string } }>('/api/v1/khong-gian', {
    preHandler: requirePermission('catalog:read'),
    schema: { tags: ['Phân quyền'], summary: 'Không gian làm việc của người đăng nhập: phân hệ, chức năng được dùng, việc cần làm, phiếu dở của tôi' },
    handler: async (req) => {
      const auth = req.auth;
      if (!auth || auth.kind !== 'user') throw Errors.unauthorized();
      const cn = typeof req.query.cn === 'string' && /^[\w.-]{1,60}$/.test(req.query.cn) ? req.query.cn : '';
      const { co, pham, caDonVi } = await quyenNguoi(auth, cn);
      const t = auth.tenantId;
      const uid = auth.actor.startsWith('user:') ? auth.actor.slice(5) : '';

      // Chức năng được dùng, theo phân hệ (vị trí chính + vị trí phụ hienO).
      const duoc = tatCaChucNang().filter((c) => c.trangThai !== 'ngung' && quyenXem(c).some(co));
      const phanHe = docSo().map((f) => {
        const ds = duoc.filter((c) => c.phanHe === f.phanHe.key || c.hienO?.some((h) => h.phanHe === f.phanHe.key));
        return { ...f.phanHe, chucNang: ds.map((c) => ({
          id: c.id, ma: c.ma, ten: c.ten, loai: c.loai, nhom: c.nhom, duongDan: c.duongDan, chinh: c.phanHe === f.phanHe.key,
          thaoTac: Object.fromEntries(Object.keys(c.thaoTac).map((k) => [k, co(quyenCua(c, k))])),
        })) };
      }).filter((p) => p.chucNang.length);

      // Việc cần làm: luật trong sổ × sổ chứng từ chung, trong phạm vi chi nhánh; chỉ việc người dùng có quyền xử lý.
      const all = tatCaChucNang();
      const luat = docSo().flatMap((f) => f.viec.map((v) => ({ ...v, phanHe: f.phanHe.key }))).filter((v) => {
        const [id, tt] = v.can.split(':');
        const c = all.find((x) => x.id === id);
        return c?.thaoTac[tt!] && co(quyenCua(c, tt!));
      });
      const viec: (ViecTinh & { phanHe: string; cuNhat?: string | null })[] = [];
      const demSo = luat.filter((v) => !v.nguon && v.chungTu.length);
      if (demSo.length && (pham === null || pham.length)) {
        const loai = [...new Set(demSo.flatMap((v) => v.chungTu))];
        const rows = (await sql<{ doc_type: string; status: string; n: string; cu: string | null }>`
          SELECT doc_type, status, count(*) AS n, min(doc_date)::text AS cu FROM business_documents
           WHERE tenant_id = ${t} AND doc_type = ANY(${loai}::text[])
             ${pham === null ? sql`` : sql`AND branch_code = ANY(${pham}::text[])`}
           GROUP BY doc_type, status`.execute(db)).rows;
        for (const v of demSo) {
          const r = rows.filter((x) => v.chungTu.includes(x.doc_type) && v.trangThai.includes(x.status));
          const n = r.reduce((s, x) => s + Number(x.n), 0);
          if (n) viec.push({ key: v.key, ten: v.ten, so: n, muc: v.muc, moTai: v.moTai, phanHe: v.phanHe, cuNhat: r.map((x) => x.cu).filter(Boolean).sort()[0] ?? null });
        }
      }
      // [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — luật có nguồn: hỏi module bằng chính phiên người dùng (đóng góp)
      for (const v of luat.filter((x) => x.nguon)) {
        try {
          const res = await app.inject({ method: 'GET', url: `${v.nguon}${v.nguon!.includes('?') ? '&' : '?'}${cn ? `branches=${encodeURIComponent(cn)}` : ''}`,
            headers: { ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}), ...(req.headers.cookie ? { cookie: req.headers.cookie } : {}) } });
          const d = (res.json() as { data?: { so?: number; cuNhat?: string | null; muc?: ViecTinh['muc'] } }).data;
          if (res.statusCode === 200 && d?.so) viec.push({ key: v.key, ten: v.ten, so: d.so, muc: d.muc ?? v.muc, moTai: v.moTai, phanHe: v.phanHe, cuNhat: d.cuNhat ?? null });
        } catch { /* module tắt / lỗi không làm hỏng cả bàn làm việc */ }
      }
      // Nguồn việc do phân hệ tự tính: chỉ hiện khi người dùng thấy được màn đích và phạm vi phù hợp.
      for (const n of nguon) {
        if (!n.theoChiNhanh && !caDonVi) continue;
        const coMan = (p: string) => duoc.some((c) => p.split('?')[0] === c.duongDan);
        try {
          for (const v of await n.tinh(t)) if (v.so && coMan(v.moTai) && !viec.some((x) => x.moTai === v.moTai)) viec.push({ ...v, phanHe: n.phanHe });
        } catch { /* nguồn lỗi không làm hỏng cả bàn làm việc */ }
      }
      const MUC = { loi: 0, 'canh-bao': 1, 'thong-tin': 2 } as const;
      viec.sort((a, b) => MUC[a.muc] - MUC[b.muc] || b.so - a.so);

      // Phiếu dở của tôi: nháp do chính tôi lập (người lập ghi mã user:<id> hoặc tên hiển thị — dữ liệu cũ lẫn hai kiểu).
      const ten = uid ? (await sql<{ full_name: string }>`SELECT full_name FROM users WHERE id = ${uid}::bigint`.execute(db)).rows[0]?.full_name ?? '' : '';
      const dangLam = (await sql<{ doc_ref: string; doc_type: string; doc_no: string; doc_date: string | null; title: string; status: string; total: string; branch_code: string; updated_at: string }>`
        SELECT doc_ref, doc_type, doc_no, doc_date::text, title, status, total::text, branch_code, updated_at::text FROM business_documents
         WHERE tenant_id = ${t} AND status IN ('draft', 'pending') AND created_by = ANY(${[`user:${uid}`, ten].filter((x) => x && x !== 'user:')}::text[])
           ${pham === null ? sql`` : sql`AND branch_code = ANY(${pham}::text[])`}
         ORDER BY updated_at DESC LIMIT 15`.execute(db)).rows
        .map((r) => ({ docRef: r.doc_ref, loai: r.doc_type, so: r.doc_no, ngay: r.doc_date, tieuDe: r.title, trangThai: r.status, tongTien: Number(r.total), chiNhanh: r.branch_code, moTai: DOI_MO[r.doc_type] ?? null }));

      return ok({ chiNhanh: cn || null, caDonVi, phanHe, viec, dangLam });
    },
  });
}
