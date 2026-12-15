// @bizcity-layer D modules/mua-hang
// [2026-12-07 Nguyễn Văn Thủy] VD — MỤC ĐÍCH MUA của phiếu nhập mua (đóng góp)
/**
 * Danh mục dùng chung: Mục đích nhập xuất (stock_purposes, hướng mua vào) — thêm / sửa ở Danh mục hoặc ACC41, không có bảng riêng.
 * [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — MỘT MỤC ĐÍCH Ở ĐẦU PHIẾU, KHÔNG CÒN MỤC ĐÍCH TỪNG DÒNG (đóng góp):
 *  - Mục đích nhập kho (Hàng hoá, NVL, CCDC nhập kho — to_stock): mọi dòng vào phân kho, Nợ TK kho theo Quy tắc hạch toán.
 *  - Mục đích không qua kho (CCDC dùng ngay, TSCĐ, chi phí chờ phân bổ) và dịch vụ (chi phí bán hàng, quản lý): không ghi kho, không cần phân kho;
 *    Nợ TK của mục đích là GỢI Ý — kế toán sửa TK Nợ từng dòng trực tiếp ở thẻ Hạch toán (`line.account`).
 */
import type { Db } from '../../db/client.js';

export interface MdDong { code: string; name: string; to_stock: boolean; account_code: string | null; is_active: boolean; direction: string; follow_up: string }

/** Mục đích mua mặc định khi phiếu để trống. */
export const MD_MAC_DINH = 'MUA-HH';

/**
 * [2026-12-09 kiennt] NT-MH-053 — CHỜ GHI TĂNG (đóng góp): mục đích TSCĐ / CCDC / chờ phân bổ chọn cách "Chờ ghi tăng" → dòng Nợ TK chờ ghi tăng
 *   (TK chi tiết đầu 2411 "Mua sắm TSCĐ" trong hệ thống tài khoản của đơn vị), KHÔNG bắt khai thẻ; người quản lý tài sản lập thẻ sau ở phân hệ Tài sản,
 *   mỗi thẻ ghi Nợ TK nguyên giá / Có TK chờ ghi tăng. Kế toán sửa TK trên dòng được, nhưng chỉ trong đầu 2411.
 */
export const DAU_TK_CHO_GHI_TANG = '2411';
/** TK chờ ghi tăng mặc định: 2411 nếu là TK chi tiết, không thì TK chi tiết nhỏ nhất đầu 2411; null = hệ thống tài khoản chưa có. */
export async function tkChoGhiTang(trx: Db, tenantId: string): Promise<string | null> {
  const rows = await trx.selectFrom('accounts').select('code').where('tenant_id', '=', tenantId).where('is_posting', '=', true)
    .where('code', 'like', `${DAU_TK_CHO_GHI_TANG}%`).orderBy('code').execute();
  return rows.find((r) => r.code === DAU_TK_CHO_GHI_TANG)?.code ?? rows[0]?.code ?? null;
}

export async function mucDichPhieu(trx: Db, tenantId: string, doc: { purposeCode?: string; cachGhiTang?: 'cho'; lines?: { account?: string; lineType?: string }[] }) {
  const code = doc.purposeCode || MD_MAC_DINH;
  const md: MdDong | undefined = await trx.selectFrom('stock_purposes').select(['code', 'name', 'to_stock', 'account_code', 'is_active', 'direction', 'follow_up'])
    .where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  const loi: string[] = [];
  // Phiếu để trống mục đích mà đơn vị chưa khai MUA-HH → coi như nhập kho (như trước), không chặn.
  if (doc.purposeCode && (!md || !md.is_active || md.direction !== 'purchase')) loi.push(`Mục đích mua ${code} không có hoặc đã ngừng dùng (Tài khoản ngầm định ACC41)`);
  const khongQuaKho = Boolean(md && md.direction === 'purchase' && md.is_active && !md.to_stock);
  if (khongQuaKho && !md!.account_code) loi.push(`Mục đích "${md!.name}" chưa khai TK Nợ (Tài khoản ngầm định ACC41)`);
  /** Loại thẻ của mục đích (CCDC / TSCĐ / chờ phân bổ); null = mục đích không theo dõi bằng thẻ. */
  const loaiThe = khongQuaKho && LOAI_THE[md!.follow_up] ? LOAI_THE[md!.follow_up]! : null;
  // [2026-12-09 kiennt] NT-MH-053 — Chờ ghi tăng chỉ có nghĩa với mục đích theo dõi bằng thẻ; mục đích khác bỏ qua lựa chọn (đóng góp)
  const choGhiTang = Boolean(loaiThe && doc.cachGhiTang === 'cho');
  const tkCho = choGhiTang ? await tkChoGhiTang(trx, tenantId) : null;
  if (choGhiTang && !tkCho) loi.push(`Chờ ghi tăng cần TK chi tiết đầu ${DAU_TK_CHO_GHI_TANG} (Mua sắm TSCĐ) trong hệ thống tài khoản — khai TK ở Danh mục tài khoản, hoặc chọn Ghi tăng ngay`);
  if (choGhiTang) {
    const sai = (doc.lines ?? []).map((l, i) => ({ l, i })).filter(({ l }) => (l.lineType ?? 'buy') === 'buy' && l.account?.trim() && !l.account.trim().startsWith(DAU_TK_CHO_GHI_TANG));
    if (sai.length) loi.push(`Chờ ghi tăng thì TK Nợ phải thuộc đầu ${DAU_TK_CHO_GHI_TANG}: dòng ${sai.map(({ i }) => i + 1).join(', ')} đang ghi ${[...new Set(sai.map(({ l }) => l.account))].join(', ')} — sửa TK, hoặc chọn Ghi tăng ngay`);
  }
  /** TK Nợ của dòng không qua kho: TK kế toán sửa trên dòng, trống = TK của mục đích (Chờ ghi tăng: TK chờ ghi tăng); undefined = dòng vào kho. */
  const tkDong = (l: { account?: string }): string | undefined => (khongQuaKho ? l.account?.trim() || (choGhiTang ? tkCho : md!.account_code) || undefined : undefined);
  /** Loại thẻ PHẢI khai trên dòng trước khi duyệt (Ghi tăng ngay); null = không bắt khai (Chờ ghi tăng, mục đích không theo dõi thẻ). */
  const theBatBuoc = choGhiTang ? null : loaiThe;
  return { md, ten: md?.name ?? code, loi, khongQuaKho, tkDong, loaiThe, choGhiTang, theBatBuoc };
}

const LOAI_THE: Record<string, 'tool' | 'fixed_asset' | 'prepaid'> = { tool: 'tool', fixed_asset: 'fixed_asset', prepaid: 'prepaid' };
const TEN_THE = { tool: 'thẻ CCDC', fixed_asset: 'thẻ tài sản', prepaid: 'thẻ chi phí trả trước' } as const;

/**
 * [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — KHAI THẺ NGAY TRÊN PHIẾU MUA (tài liệu 48, không có hàng chờ khai): mục đích CCDC / TSCĐ / chờ phân bổ thì
 *   mỗi dòng mua phải có thẻ (bấm + Khai trên dòng: một thẻ theo số lượng, hoặc mỗi chiếc một thẻ). Đủ thẻ, đúng loại, tổng SL thẻ = SL dòng,
 *   thẻ chưa thuộc phiếu mua khác thì mới duyệt (đóng góp)
 */
/** [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — dòng còn mã tạm hàng NCC (~NNNNNN) chưa ghép mã hàng bên mình: chặn duyệt (người dùng chốt 09/12) (đóng góp) */
export function dongChuaGhepMa(d: { lines: { sku: string; name?: string }[] }, dichVu = false): string[] {
  const ds = d.lines.map((l, i) => ({ l, i })).filter(({ l }) => l.sku?.startsWith('~'));
  return ds.length ? [`${ds.length} dòng chưa ghép mã ${dichVu ? 'dịch vụ' : 'hàng'} bên mình (${ds.slice(0, 5).map(({ l, i }) => `dòng ${i + 1} ${l.sku}${l.name ? ' ' + l.name.slice(0, 40) : ''}`).join('; ')}${ds.length > 5 ? '…' : ''}) — bấm "Ghép mã…" trên dòng để chọn mã, hoặc + để tạo mã mới`] : [];
}

export async function kiemTheDong(trx: Db, tenantId: string, d: { docNo?: string; lines: { lineKey: string; name?: string; qty: number; lineType?: string; assetCodes?: string[] }[] }, loaiThe: 'tool' | 'fixed_asset' | 'prepaid' | null): Promise<string[]> {
  if (!loaiThe) return [];
  const dong = d.lines.filter((l) => l.qty > 0 && (l.lineType ?? 'buy') === 'buy');
  const ma = [...new Set(dong.flatMap((l) => l.assetCodes ?? []))];
  const the = ma.length ? await trx.selectFrom('assets').select(['code', 'kind', 'quantity', 'source_doc_no', 'source_event_id']).where('tenant_id', '=', tenantId).where('code', 'in', ma).execute() : [];
  const by = new Map(the.map((t) => [t.code, t]));
  const loi: string[] = [];
  dong.forEach((l, i) => {
    const ten = `Dòng ${i + 1}${l.name ? ` (${l.name.slice(0, 40)})` : ''}`;
    const cs = l.assetCodes ?? [];
    if (!cs.length) { loi.push(`${ten} chưa khai ${TEN_THE[loaiThe]} — bấm + Khai trên dòng`); return; }
    const thieu = cs.filter((c) => !by.has(c));
    if (thieu.length) { loi.push(`${ten}: không có thẻ ${thieu.join(', ')}`); return; }
    const sai = cs.filter((c) => by.get(c)!.kind !== loaiThe);
    if (sai.length) loi.push(`${ten}: thẻ ${sai.join(', ')} không phải ${TEN_THE[loaiThe]}`);
    const khac = cs.filter((c) => { const t = by.get(c)!; return t.source_event_id && t.source_doc_no !== (d.docNo ?? ''); });
    if (khac.length) loi.push(`${ten}: thẻ ${khac.join(', ')} đã thuộc chứng từ mua khác`);
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — CCDC / TSCĐ: MỖI CÁI MỘT THẺ (định danh duy nhất, người dùng chốt 09/12) — mua N cái phải đủ N thẻ, mỗi thẻ SL 1 (đóng góp)
    if (loaiThe !== 'prepaid') {
      const n = Math.round(l.qty);
      if (Math.abs(n - l.qty) > 1e-6) loi.push(`${ten}: số lượng ${l.qty} không phải số nguyên — CCDC, tài sản theo dõi từng cái`);
      else if (cs.length !== n || cs.some((c) => Number(by.get(c)!.quantity) !== 1)) loi.push(`${ten}: mua ${n} cái thì phải có ${n} thẻ, mỗi thẻ một cái (đang có ${cs.length} thẻ)`);
      return;
    }
    const sl = cs.reduce((s, c) => s + Number(by.get(c)!.quantity), 0);
    if (Math.abs(sl - l.qty) > 1e-6) loi.push(`${ten}: số lượng trên thẻ ${sl} khác số lượng mua ${l.qty}`);
  });
  return loi;
}

