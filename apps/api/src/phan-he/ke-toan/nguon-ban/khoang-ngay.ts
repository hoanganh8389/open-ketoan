// @bizcity-layer D modules/ke-toan
// [2027-01-02 05:38 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — khoảng ngày áp của nguồn bán (khoá bizcity.ke_toan.retail_sources): đọc, bật, tắt, rào bản thử
/**
 * KHOẢNG NGÀY ÁP CỦA NGUỒN BÁN (NGUON-CRM-STORE-DAY §8, §13). Lưu ở `tenants.settings.retail_sources`:
 *   { "cake": [ { "branchCode": "CN01", "from": "2027-01-05", "until": null } ] }
 * Dòng chỉ thêm hoặc đặt `until`, không xoá. Khoảng tắt trước ngày bắt đầu (`until < from`) không nhận ngày nào nhưng vẫn còn để tra.
 *
 * MỘT hàm đọc (`docKhoangNgay`) cho cả cổng ghi sổ của Kernel lẫn câu trả lời phễu: hai nơi không thể lệch nhau.
 * Đọc lấy khoá CHIA SẺ của đơn vị tới hết giao dịch, bật / tắt lấy khoá ĐỘC QUYỀN. Nhờ vậy lệnh tắt thấy mọi chứng từ đã qua cửa trước nó,
 * và chứng từ tới sau lệnh tắt thấy ngày cuối mới.
 */
import { sql, type RawBuilder } from 'kysely';
import { AppError, Errors } from '@bizcity/platform/core/errors';
import type { AuthContext } from '@bizcity/platform/core/auth';
import { writeAudit } from '@bizcity/platform/core/audit';
import { settingsToday, writeTenantSection } from '@bizcity/platform/core/settings';
import { env } from '@bizcity/platform/config/env';
import type { Db } from '@bizcity/platform/db/client';
import { registerStoreDayScope, storeDayScopeOf } from '@ketoan/kernel';

/** Khoá cấu hình (docs/contracts/bizcity-settings.registry.json); không có valueType nên đường ghi cài đặt chung từ chối, chỉ bật / tắt qua API của tệp routes.ts. */
export const RETAIL_SOURCES_KEY = 'bizcity.ke_toan.retail_sources';
const SECTION = 'retail_sources';

export interface KhoangNgay { branchCode: string; from: string; until: string | null }
type CauHinh = Record<string, KhoangNgay[]>;

/** Lý do nhìn thấy được (R-ERROR-UX), cùng chỗ với lỗi 409 của cửa nạp: `error.details.retailSource`. */
export interface LyDo { code: string; message: string; hint: string; help_code: string }
export const lyDo = (code: string, message: string, hint: string): LyDo => ({ code, message, hint, help_code: code.toLowerCase() });
const tuChoi = (r: LyDo, them: object = {}): AppError => Errors.conflict(`${r.message} (${r.code})`, { retailSource: { ...r, ...them } });

/**
 * RÀO TỚI KHI CÓ ĐỢT KHÁCH (§14). Chưa có bước xác định khách thì khách trùng dấu vẫn bị tạo thêm, nên không bật cho sổ thật.
 * Bản thử = đang chạy bộ test, hoặc bản cài có nhãn môi trường ENV_LABEL ("bản thật để trống", docs/ops/DEPLOY.md §2).
 * Bản thật quên đặt NODE_ENV rơi về 'development', nên 'development' không tính là bản thử. Gỡ rào này khi Đ4 xong.
 */
export const laBanThu = (e: { NODE_ENV: string; ENV_LABEL?: string } = env): boolean => e.NODE_ENV === 'test' || Boolean(e.ENV_LABEL?.trim());
export const CHI_BAN_THU = lyDo('RETAIL_SOURCE_TRIAL_ONLY', 'Nguồn bán không quầy chưa mở cho sổ thật: bước xác định khách chưa có',
  'Chỉ bật ở bản thử (bản cài có ENV_LABEL). Sổ thật chờ đợt khách của NGUON-CRM.');
const HONG = (nguon: string) => lyDo('RETAIL_SOURCE_CONFIG_BROKEN', `Cấu hình nguồn ${nguon} sai khuôn: chứng từ được giữ chờ, chưa ghi sổ`,
  'Báo quản trị hệ thống kiểm mục cấu hình nguồn bán; không bật, tắt khi chưa sửa.');

const NGAY = /^\d{4}-\d{2}-\d{2}$/;
/** Ngày có thật trên lịch (2027-02-30 là sai). */
export const laNgay = (v: unknown): v is string => typeof v === 'string' && NGAY.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const ngaySau = (v: string): string => new Date(Date.parse(`${v}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const lonNhat = (...v: (string | null | undefined)[]): string => v.filter((x): x is string => Boolean(x)).sort().at(-1)!;

const dongDung = (w: unknown): w is KhoangNgay => {
  const x = w as KhoangNgay | null;
  return Boolean(x && typeof x === 'object' && typeof x.branchCode === 'string' && x.branchCode && laNgay(x.from) && (x.until === null || laNgay(x.until)));
};
/** Khoảng có ít nhất một ngày. */
const coNgay = (w: KhoangNgay): boolean => w.until === null || w.from <= w.until;

/** Cả mục cấu hình; undefined = chưa có mục. Sai khuôn ⇒ ném lỗi, không đoán. */
function kiemKhuon(raw: unknown, nguon: string): KhoangNgay[] | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('retail_sources không phải đối tượng');
  const ds = (raw as Record<string, unknown>)[nguon];
  if (ds === undefined) return undefined;
  if (!Array.isArray(ds) || !ds.every(dongDung)) throw new Error(`retail_sources.${nguon} sai khuôn`);
  return ds;
}

async function docMuc(trx: Db, tenantId: string): Promise<unknown> {
  const t = (await sql<{ s: Record<string, unknown> | null }>`SELECT settings AS s FROM tenants WHERE id = ${tenantId}`.execute(trx)).rows[0];
  if (!t) throw new Error('Không đọc được đơn vị');
  return t.s?.[SECTION];
}
const khoa = (tenantId: string) => sql`hashtextextended(${`${RETAIL_SOURCES_KEY}:${tenantId}`}, 0)`;

/** Hàm đọc cho cổng ghi sổ (và cho phễu, qua cổng). null = nguồn chưa bật. Sai khuôn ⇒ ném lỗi, Kernel giữ chứng từ lại. */
export async function docKhoangNgay(trx: Db, tenantId: string, nguon: string): Promise<KhoangNgay[] | null> {
  if (!laBanThu()) return null;
  await sql`SELECT pg_advisory_xact_lock_shared(${khoa(tenantId)})`.execute(trx);
  const ds = kiemKhuon(await docMuc(trx, tenantId), nguon)?.filter(coNgay);
  return ds?.length ? ds.map(({ branchCode, from, until }) => ({ branchCode, from, until })) : null;
}

/** Đăng ký một lần khi nạp tệp, không theo từng lần dựng app: bộ test đợt 1 tự thay hàm đọc sau khi nạp. */
export const NGUON_KHONG_QUAY = ['cake'] as const;
for (const nguon of NGUON_KHONG_QUAY) registerStoreDayScope(nguon, (trx, tenantId) => docKhoangNgay(trx, tenantId, nguon));

// ─── Bật, tắt ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface LenhBat { source: string; branchCode: string; from?: string; reason: string }
export interface LenhTat { source: string; branchCode: string; until?: string; reason: string }

/** Nơi người gọi được bật / tắt: `branches` = mã chi nhánh (null = mọi nơi), `where` = điều kiện ghế trên cột `branches.id` (workspaceWhere của lõi). */
export interface NoiGhi { branches: readonly string[] | null; where: RawBuilder<unknown> }

/** Giữ khoá độc quyền rồi đọc bản mới nhất. Nguồn lạ, chi nhánh ngoài phạm vi hoặc không có ⇒ từ chối trước khi đọc cấu hình. */
async function moDeGhi(trx: Db, auth: AuthContext, noi: NoiGhi, i: { source: string; branchCode: string }): Promise<{ muc: CauHinh; ds: KhoangNgay[]; cua: KhoangNgay[] }> {
  if (!(NGUON_KHONG_QUAY as readonly string[]).includes(i.source)) throw Errors.validation(`Không có nguồn bán "${i.source}" để bật, tắt`, { field: 'source' });
  const b = (await sql<{ duoc: boolean }>`SELECT coalesce((${noi.where}), false) AS duoc FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${i.branchCode}`.execute(trx)).rows[0];
  if ((noi.branches && !noi.branches.includes(i.branchCode)) || (b && !b.duoc)) throw Errors.forbidden(`Bạn không có quyền bật, tắt nguồn bán ở chi nhánh ${i.branchCode} (BRANCH_OUT_OF_SCOPE)`);
  if (!b) throw Errors.validation(`Không có chi nhánh ${i.branchCode}`, { field: 'branchCode' });
  await sql`SELECT pg_advisory_xact_lock(${khoa(auth.tenantId)})`.execute(trx);
  const raw = await docMuc(trx, auth.tenantId);
  let ds: KhoangNgay[] | undefined;
  try { ds = kiemKhuon(raw, i.source); } catch {
    // nuot-loi: lỗi khuôn được nói lại bằng mã RETAIL_SOURCE_CONFIG_BROKEN; không ghi đè cấu hình hỏng
    throw tuChoi(HONG(i.source));
  }
  ds ??= [];
  return { muc: (raw as CauHinh | undefined) ?? {}, ds, cua: ds.filter((w) => w.branchCode === i.branchCode) };
}

async function ghi(trx: Db, auth: AuthContext, viec: 'enable' | 'disable', i: LenhBat | LenhTat, muc: CauHinh, truoc: KhoangNgay[], ds: KhoangNgay[]): Promise<void> {
  const cua = (x: KhoangNgay[]) => x.filter((w) => w.branchCode === i.branchCode);
  await writeTenantSection(trx, auth.tenantId, SECTION, { ...muc, [i.source]: ds });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `settings.retail-source.${viec}`, objectType: 'tenant', objectId: auth.tenantId,
    before: { source: i.source, branchCode: i.branchCode, windows: cua(truoc) }, after: { source: i.source, branchCode: i.branchCode, windows: cua(ds), reason: i.reason } });
}

/** Bật: thêm một khoảng. Sớm nhất hôm nay (giờ Việt Nam) và sau ngày cuối của khoảng trước; không nêu ngày ⇒ ngày mai. Đang bật ⇒ không đổi gì. */
export async function batNguon(trx: Db, auth: AuthContext, noi: NoiGhi, i: LenhBat): Promise<boolean> {
  if (!laBanThu()) throw tuChoi(CHI_BAN_THU);
  const { muc, ds, cua } = await moDeGhi(trx, auth, noi, i);
  const nay = settingsToday();
  const dangMo = cua.find((w) => w.until === null);
  if (dangMo) {
    if (!i.from || i.from === dangMo.from) return false;
    throw tuChoi(lyDo('RETAIL_SOURCE_ALREADY_ON', `Nguồn ${i.source} đã bật ở chi nhánh ${i.branchCode} từ ${dangMo.from}`, 'Muốn đổi ngày bắt đầu: tắt khoảng đang bật rồi bật lại.'), { from: dangMo.from });
  }
  const cuoi = lonNhat('0000-00-00', ...cua.filter(coNgay).map((w) => w.until));
  const somNhat = lonNhat(nay, cuoi === '0000-00-00' ? null : ngaySau(cuoi));
  const from = i.from ?? lonNhat(ngaySau(nay), somNhat);
  if (from < nay) throw Errors.validation(`Ngày bắt đầu sớm nhất là hôm nay (${nay}): không kéo dữ liệu cũ`, { field: 'from', earliest: nay });
  if (from < somNhat) throw tuChoi(lyDo('RETAIL_SOURCE_WINDOW_OVERLAP', `Chi nhánh ${i.branchCode} còn nhận tới ${cuoi} theo khoảng trước`, `Chọn ngày bắt đầu từ ${somNhat}.`), { earliest: somNhat });
  await ghi(trx, auth, 'enable', i, muc, ds, [...ds, { branchCode: i.branchCode, from, until: null }]);
  return true;
}

/**
 * Tắt: đặt ngày cuối cho khoảng mới nhất còn hiệu lực; không xoá dòng, không đụng chứng từ nào. Ngày cuối không sớm hơn hôm nay và ngày chứng từ
 * lớn nhất đã nhận (§13 bước 1). Không nêu ngày ⇒ đúng mốc đó. Khoảng chưa tới ngày bắt đầu mà chưa nhận gì thì hết hiệu lực luôn.
 * Không bị rào bản thử chặn: dừng nhận luôn phải làm được.
 */
export async function tatNguon(trx: Db, auth: AuthContext, noi: NoiGhi, i: LenhTat): Promise<boolean> {
  const { muc, ds } = await moDeGhi(trx, auth, noi, i);
  const nay = settingsToday();
  const vt = ds.map((w) => w.branchCode === i.branchCode && coNgay(w) && (w.until === null || w.until >= nay)).lastIndexOf(true);
  if (vt < 0) throw tuChoi(lyDo('RETAIL_SOURCE_NOT_ON', `Nguồn ${i.source} không bật ở chi nhánh ${i.branchCode}`, 'Không có gì để tắt; xem lại chi nhánh.'));
  const w = ds[vt]!;
  const daNhan = (await storeDayScopeOf(trx, auth.tenantId, i.source))?.docs.find((d) => d.branchCode === i.branchCode)?.lastDate;
  const somNhat = lonNhat(nay, daNhan);
  if (i.until && i.until < somNhat) {
    throw tuChoi(lyDo('RETAIL_SOURCE_UNTIL_TOO_EARLY', `Ngày cuối sớm nhất là ${somNhat}${daNhan && daNhan > nay ? ': đã nhận chứng từ tới ngày đó' : ' (hôm nay)'}`, `Chọn ngày cuối từ ${somNhat}, hoặc huỷ chứng từ của ngày sau rồi tắt lại.`), { earliest: somNhat });
  }
  const until = i.until ?? (w.until ? lonNhat(w.until, somNhat) : somNhat);
  if (w.until === until) return false;
  await ghi(trx, auth, 'disable', i, muc, ds, ds.map((x, n) => (n === vt ? { ...x, until } : x)));
  return true;
}

// ─── Phễu ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Pheu {
  source: string; funnel: 'active' | 'closing' | 'off'; holds: string[]; branches: string[]; since: string | null; windows: KhoangNgay[];
  /** Mã lý do khi không `active`; câu chữ ở `reasonDetail`. */
  reason: string | null; reasonDetail: Omit<LyDo, 'code'> | null;
}

/**
 * Trả lời phễu (§8). Loại giữ, khoảng ngày và chứng từ còn chờ lấy từ chính cổng (`storeDayScopeOf` của nguồn), không đọc cấu hình lần hai.
 * Không có số đơn, số tiền, tên khách trong câu trả lời.
 */
export async function hoiPheu(trx: Db, tenantId: string, nguon: string): Promise<Pheu> {
  const s = await storeDayScopeOf(trx, tenantId, nguon);
  const tra = (funnel: Pheu['funnel'], windows: KhoangNgay[], r: LyDo | null): Pheu => ({
    source: nguon, funnel, holds: s ? [...s.holds] : [], branches: [...new Set(windows.map((w) => w.branchCode))], since: windows.length ? windows.map((w) => w.from).sort()[0]! : null,
    windows, reason: r?.code ?? null, reasonDetail: r ? { message: r.message, hint: r.hint, help_code: r.help_code } : null,
  });
  if (!s) return tra('off', [], lyDo('RETAIL_SOURCE_UNKNOWN', `Kế toán không giữ sổ theo nguồn "${nguon}"`, 'Kiểm lại mã nguồn; nguồn này không có phễu để hỏi.'));
  if (!laBanThu()) return tra('off', [], CHI_BAN_THU);
  if (s.broken) return tra('off', [], HONG(nguon));
  const ds = s.windows ?? [];
  if (ds.some((w) => w.until === null)) return tra('active', ds, null);
  const nay = settingsToday();
  if (ds.some((w) => w.until! >= nay) || s.docs.some((d) => d.waiting > 0)) {
    return tra('closing', ds, lyDo('RETAIL_SOURCE_CLOSING', `Nguồn ${nguon} đã hẹn ngày tắt, còn ngày phải đóng`, 'Không gửi chứng từ có ngày sau ngày cuối của chi nhánh; Kế toán đóng và chuyển sổ nốt các ngày còn chờ.'));
  }
  return tra('off', ds, lyDo('RETAIL_SOURCE_OFF', `Nguồn ${nguon} chưa bật ở đơn vị này`, 'Quản trị Kế toán bật nguồn cho đúng chi nhánh rồi hỏi lại.'));
}
