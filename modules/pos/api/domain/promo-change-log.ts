/**
 * Nhật ký thay đổi chương trình khuyến mại đang chạy (phiếu NT-BH-100 D4, Hoàng chốt 07/12/2026) — hàm thuần, không đọc CSDL.
 * Mỗi dòng = một lần đổi của chương trình đã chạy: phát hành bản mới / dừng (sổ đăng ký chính sách của Core: mọi bản, người + giờ phát hành,
 * số chứng từ đã áp từng bản) hoặc sửa hạn mức / ngân sách (nhật ký promo_limit_log: cũ → mới). Trường đổi = so nội dung bản cũ với bản mới.
 * Dữ liệu có sẵn — không thêm bảng, không ghi tệp (STD-EVD-4).
 */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D4): so nội dung hai bản chương trình, dựng dòng nhật ký thay đổi (đóng góp)

export type FieldChange = { field: string; label: string; from: string; to: string };

/** Nhãn tiếng Việt của các trường hay đổi (đường dẫn đầu); trường khác hiện đường dẫn. */
const LABELS: Record<string, string> = {
  name: 'Tên', validFrom: 'Từ ngày', validTo: 'Đến ngày', effectiveFrom: 'Ngày áp', effectiveTo: 'Hết hiệu lực', branchCodes: 'Cửa hàng áp dụng',
  buy: 'Hàng mua', get: 'Quà tặng', options: 'Danh sách quà', choose: 'Số quà được chọn', qty: 'Số lượng', sku: 'Mã hàng', repeat: 'Lặp lại',
  discountPct: '% giảm', discountAmount: 'Tiền giảm', price: 'Giá', minTotal: 'Tổng đơn tối thiểu', tiers: 'Bậc', items: 'Mặt hàng', scope: 'Phạm vi',
  conditions: 'Điều kiện', channels: 'Kênh bán', priority: 'Ưu tiên', exclusive: 'Áp riêng', maxGiftQty: 'Tối đa quà / đơn', timeFrom: 'Từ giờ', timeTo: 'Đến giờ',
  weekdays: 'Ngày trong tuần', lotFilter: 'Lọc lô / HSD', note: 'Ghi chú', budget: 'Ngân sách', gift_max: 'Hạn mức SL quà', discount_qty_max: 'Hạn mức SL hàng giảm',
  giftMax: 'Hạn mức SL quà', discountQtyMax: 'Hạn mức SL hàng giảm', reason: 'Lý do',
};
const labelOf = (path: string) => path.split('.').map((p) => {
  const m = /^([^[]+)(\[\d+\])?$/.exec(p);
  return m ? `${LABELS[m[1]!] ?? m[1]}${m[2] ? ` ${Number(m[2].slice(1, -1)) + 1}` : ''}` : p;
}).join(' › ');

const show = (v: unknown): string => {
  if (v === undefined || v === null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Có' : 'Không';
  if (typeof v === 'number') return v.toLocaleString('vi-VN');
  if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v;
  return JSON.stringify(v);
};

function flatten(v: unknown, prefix: string, out: Map<string, unknown>) {
  if (Array.isArray(v)) {
    // Mảng mã (chuỗi / số): so như một giá trị (thứ tự không quan trọng); mảng đối tượng: từng phần tử.
    if (v.every((x) => typeof x !== 'object' || x === null)) { out.set(prefix, [...v].map(String).sort().join(', ')); return; }
    v.forEach((x, i) => flatten(x, `${prefix}[${i}]`, out));
    if (!v.length) out.set(prefix, '');
    return;
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>);
    if (!keys.length && prefix) out.set(prefix, '');
    for (const k of keys) flatten((v as Record<string, unknown>)[k], prefix ? `${prefix}.${k}` : k, out);
    return;
  }
  out.set(prefix, v);
}

/** Các trường khác nhau giữa hai nội dung (bỏ trường thời điểm kỹ thuật). */
export function diffParams(before: unknown, after: unknown): FieldChange[] {
  const a = new Map<string, unknown>();
  const b = new Map<string, unknown>();
  flatten(before ?? {}, '', a);
  flatten(after ?? {}, '', b);
  const out: FieldChange[] = [];
  for (const path of [...new Set([...a.keys(), ...b.keys()])].sort()) {
    if (!path || /(^|\.)(updatedAt|createdAt|hash)$/.test(path)) continue;
    const x = a.get(path);
    const y = b.get(path);
    if (JSON.stringify(x ?? null) === JSON.stringify(y ?? null)) continue;
    out.push({ field: path, label: labelOf(path), from: show(x), to: show(y) });
  }
  return out;
}

export type RegVersion = {
  version: number; effectiveFrom: string | null; effectiveTo: string | null; status: string; scope: { branchCodes?: string[] } | null;
  publishedBy: string | null; publishedAt: string; reason: string | null; applied: number;
};
export type RegPolicy = { policyId: string; policyKey: string; ruleContract: string; versions: RegVersion[] };

export type ChangeRow = {
  at: string; date: string; who: string; key: string; name: string; type: 'version' | 'stop' | 'limit';
  fromVersion: number | null; toVersion: number | null; policyId: string | null; oldApplied: number | null; changes: FieldChange[]; reason: string;
};

/** Ngày giờ Việt Nam (YYYY-MM-DD, YYYY-MM-DD HH:MM) của một thời điểm ISO. */
export function vnAt(iso: string): { date: string; at: string } {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return { date: iso.slice(0, 10), at: iso.slice(0, 16).replace('T', ' ') };
  const s = new Date(t + 7 * 3600_000).toISOString();
  return { date: s.slice(0, 10), at: `${s.slice(0, 10)} ${s.slice(11, 16)}` };
}

const STOP_RE = /ngừng|dừng/i;

/**
 * Lần phát hành bản mới của chương trình ĐÃ CHẠY: bản trước có hiệu lực từ trước (hoặc đúng) ngày phát hành bản sau. Bản đầu tiên không là "thay đổi".
 * `paramsOf(key, version)` = nội dung bản (null nếu không đọc được — vẫn hiện dòng, trường đổi trống).
 */
export function versionChanges(policies: readonly RegPolicy[], paramsOf: (key: string, version: number) => unknown, nameOf: (key: string) => string, whoOf: (actor: string | null) => string): ChangeRow[] {
  const out: ChangeRow[] = [];
  for (const p of policies) {
    const vs = [...p.versions].sort((x, y) => x.version - y.version);
    for (let i = 1; i < vs.length; i++) {
      const prev = vs[i - 1]!;
      const cur = vs[i]!;
      const when = vnAt(cur.publishedAt);
      if (prev.effectiveFrom && prev.effectiveFrom > when.date) continue; // bản trước chưa từng chạy — đổi trước ngày áp, không phải sửa chương trình đang chạy
      const before = paramsOf(p.policyKey, prev.version);
      const after = paramsOf(p.policyKey, cur.version);
      const changes = [
        ...(before !== null && after !== null ? diffParams(before, after) : []),
        ...diffParams({ branchCodes: prev.scope?.branchCodes ?? [], effectiveFrom: prev.effectiveFrom }, { branchCodes: cur.scope?.branchCodes ?? [], effectiveFrom: cur.effectiveFrom }),
      ];
      out.push({
        at: when.at, date: when.date, who: whoOf(cur.publishedBy), key: p.policyKey, name: nameOf(p.policyKey), type: STOP_RE.test(cur.reason ?? '') ? 'stop' : 'version',
        fromVersion: prev.version, toVersion: cur.version, policyId: p.policyId, oldApplied: prev.applied, changes, reason: cur.reason ?? '',
      });
    }
  }
  return out;
}

export type LimitLogRow = { key: string; source: string; old: unknown; new: unknown; note: string; actor: string; actorName: string | null; at: string };

/** Lần sửa hạn mức / ngân sách (sửa ngay khi đang chạy hoặc theo bản nháp được duyệt). */
export function limitChanges(rows: readonly LimitLogRow[], nameOf: (key: string) => string): ChangeRow[] {
  return rows.map((r) => {
    const when = vnAt(r.at);
    return {
      at: when.at, date: when.date, who: r.actorName || r.actor, key: r.key, name: nameOf(r.key), type: 'limit' as const, fromVersion: null, toVersion: null, policyId: null,
      oldApplied: null, changes: diffParams(r.old, r.new), reason: r.note,
    };
  });
}

/** Lọc kỳ (theo ngày đổi), mới nhất trước. */
export const inPeriod = (rows: readonly ChangeRow[], from: string, to: string) =>
  rows.filter((r) => r.date >= from && r.date <= to).sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key));
