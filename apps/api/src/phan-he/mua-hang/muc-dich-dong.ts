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

export async function mucDichPhieu(trx: Db, tenantId: string, doc: { purposeCode?: string }) {
  const code = doc.purposeCode || MD_MAC_DINH;
  const md: MdDong | undefined = await trx.selectFrom('stock_purposes').select(['code', 'name', 'to_stock', 'account_code', 'is_active', 'direction', 'follow_up'])
    .where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  const loi: string[] = [];
  // Phiếu để trống mục đích mà đơn vị chưa khai MUA-HH → coi như nhập kho (như trước), không chặn.
  if (doc.purposeCode && (!md || !md.is_active || md.direction !== 'purchase')) loi.push(`Mục đích mua ${code} không có hoặc đã ngừng dùng (Tài khoản ngầm định ACC41)`);
  const khongQuaKho = Boolean(md && md.direction === 'purchase' && md.is_active && !md.to_stock);
  if (khongQuaKho && !md!.account_code) loi.push(`Mục đích "${md!.name}" chưa khai TK Nợ (Tài khoản ngầm định ACC41)`);
  /** TK Nợ của dòng không qua kho: TK kế toán sửa trên dòng, trống = TK của mục đích; undefined = dòng vào kho. */
  const tkDong = (l: { account?: string }): string | undefined => (khongQuaKho ? l.account?.trim() || md!.account_code || undefined : undefined);
  /** Loại thẻ phải khai trên dòng (CCDC / TSCĐ / chờ phân bổ); null = không cần thẻ. */
  const loaiThe = khongQuaKho && LOAI_THE[md!.follow_up] ? LOAI_THE[md!.follow_up]! : null;
  return { md, ten: md?.name ?? code, loi, khongQuaKho, tkDong, loaiThe };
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

