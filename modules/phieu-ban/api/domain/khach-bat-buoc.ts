/**
 * Phiếu bán BH10 — chương trình khuyến mại bắt buộc thông tin khách và hạch toán thủ công (BH18, phiếu NT-BH-133). Hàm thuần.
 * - `requireCustomer` của chương trình: phiếu có dòng của chương trình mà khách (danh mục đối tượng) thiếu trường → không Ghi / Duyệt.
 *   Danh mục đối tượng không có ngày sinh → BH10 không kiểm ngày sinh (máy bán kiểm theo hồ sơ khách).
 * - `accounts` của chương trình: dòng được giảm mang TK giảm giá + phần giảm, dòng quà mang TK giá vốn quà → extra.lineAccounts của chứng từ.
 */
// [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: BH10 kiểm thông tin khách bắt buộc + TK hạch toán thủ công của chương trình (đóng góp)

export const KHACH_FIELDS = ['phone', 'name', 'address', 'taxCode', 'email', 'birthday'] as const;
export type KhachField = (typeof KHACH_FIELDS)[number];
const LABEL: Record<KhachField, string> = { phone: 'SĐT', name: 'Tên khách', address: 'Địa chỉ', taxCode: 'MST', email: 'Email', birthday: 'Ngày sinh' };
/** Trường BH10 kiểm được ở danh mục đối tượng. */
const DOC_FIELDS: readonly KhachField[] = ['phone', 'name', 'address', 'taxCode', 'email'];

type PolicyLike = { policyKey: string; params: unknown };
export type KhachDanhMuc = Partial<Record<KhachField, string | null>> | null;
export type KhachThieu = { key: string; missing: KhachField[] };

export function khachBatBuocCua(params: unknown): KhachField[] {
  const v = params && typeof params === 'object' ? (params as { requireCustomer?: unknown }).requireCustomer : undefined;
  return Array.isArray(v) ? [...new Set(v.filter((x): x is KhachField => (KHACH_FIELDS as readonly string[]).includes(String(x))))] : [];
}

/** Chương trình trên phiếu (theo dòng) còn thiếu trường khách nào. `khach` null = phiếu chưa chọn khách. */
export function khachThieuPhieu(policies: readonly PolicyLike[], lines: readonly { policyRef?: { key: string } | null }[], khach: KhachDanhMuc): KhachThieu[] {
  const keys = new Set(lines.map((l) => l.policyRef?.key).filter((k): k is string => Boolean(k)));
  return policies.filter((p) => keys.has(p.policyKey)).sort((a, b) => a.policyKey.localeCompare(b.policyKey)).flatMap((p) => {
    const missing = khachBatBuocCua(p.params).filter((f) => DOC_FIELDS.includes(f) && !String(khach?.[f] ?? '').trim());
    return missing.length ? [{ key: p.policyKey, missing }] : [];
  });
}

export function khachThieuMessage(items: readonly KhachThieu[]): string {
  return `Chương trình yêu cầu đủ thông tin khách: ${items.map((x) => `${x.key} cần ${x.missing.map((f) => LABEL[f]).join(', ')}`).join('; ')} — chọn khách / bổ sung ở danh mục đối tượng rồi lưu lại`;
}

export type PolicyAccounts = ReadonlyMap<string, { discount?: string; giftCogs?: string }>;
export function taiKhoanCuaChinhSach(policies: readonly PolicyLike[]): Map<string, { discount?: string; giftCogs?: string }> {
  const s = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : undefined);
  const out = new Map<string, { discount?: string; giftCogs?: string }>();
  for (const p of policies) {
    const a = p.params && typeof p.params === 'object' ? (p.params as { accounts?: { discount?: unknown; giftCogs?: unknown } }).accounts : undefined;
    const d = s(a?.discount), g = s(a?.giftCogs);
    if (d || g) out.set(p.policyKey, { ...(d ? { discount: d } : {}), ...(g ? { giftCogs: g } : {}) });
  }
  return out;
}

/** extra.lineAccounts của chứng từ: dòng quà của chương trình → TK giá vốn quà; dòng được giảm → TK giảm giá + tiền giảm của dòng. */
export function lineAccountsOf(lines: readonly { lineKey: string; isGift?: boolean; discount: number; policyRef?: { key: string } | null }[], acc: PolicyAccounts | undefined) {
  const out: Record<string, { discount?: string; discountAmount?: number; cogs?: string }> = {};
  for (const l of lines) {
    const a = l.policyRef?.key ? acc?.get(l.policyRef.key) : undefined;
    if (!a) continue;
    if (l.isGift) { if (a.giftCogs) out[l.lineKey] = { cogs: a.giftCogs }; }
    else if (a.discount && l.discount > 0) out[l.lineKey] = { discount: a.discount, discountAmount: l.discount };
  }
  return out;
}
