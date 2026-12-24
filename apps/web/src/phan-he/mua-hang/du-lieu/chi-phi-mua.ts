/**
 * CHI PHÍ MUA HÀNG ĐÃ PHÂN BỔ VÀO PHIẾU NHẬP — tính phía web cho cột "Chi phí mua hàng" / "Giá trị nhập kho" (danh sách MH11,
 * dòng hàng của phiếu). Cùng cách máy chủ ghi sổ (posting.ts spreadOverMany): mỗi chứng từ chi phí mua còn hiệu lực rải số tiền
 * chưa thuế (amount) lên các dòng hàng của các phiếu nhập nó chọn (refIds) theo tiêu thức giá trị (mặc định) hoặc số lượng.
 */
// [2026-12-13 Nguyễn Văn Thủy] UXMH — cột chi phí mua hàng, giá trị nhập kho (đóng góp)
import { allocate, computeDoc, type PDoc } from '@bizcity/mua-hang-domain';

export interface ChiPhiPhieu {
  /** Tổng chi phí mua đã phân bổ vào phiếu. */
  tong: number;
  /** Theo dòng (lineKey). */
  dong: Map<string, number>;
  /** Các chứng từ chi phí góp vào phiếu: id → số phân bổ. */
  nguon: Map<string, number>;
}

/** Chứng từ chi phí mua đã ghi sổ có chọn phiếu nhập. */
// [2026-12-23 02:10 PM Nguyễn Văn Thủy] LOI-HDSD-#9 — chỉ chứng từ chi phí đã ghi sổ mới tính vào chi phí đã phân bổ / giá trị nhập kho (nháp chưa vào sổ) (đóng góp)
export const laChiPhiMua = (d: PDoc) => d.status === 'approved' && pbCua(d).length > 0;
// [2026-12-13 Nguyễn Văn Thủy] UXMH — chứng từ mua dịch vụ, chi phí là phiếu nhập mục đích chi phí: phiếu nhập hàng được phân bổ nằm ở phanBoVao;
//   chứng từ chi phí loại cũ (kind cost) giữ refIds để xem dữ liệu cũ (đóng góp)
/** Phiếu nhập hàng mà chứng từ chi phí phân bổ vào. */
export const pbCua = (d: PDoc) => (d.kind === 'cost' ? (d.purchaseCost ? d.refIds ?? [] : []) : d.kind === 'receipt' ? d.phanBoVao ?? [] : []);
/** Thành tiền chưa thuế của chứng từ chi phí. */
export const tienChiPhi = (d: PDoc) => { if (d.kind === 'cost') return Math.round(d.amount ?? 0); try { return Math.round(computeDoc(d, []).beforeTax); } catch { /* nuot-loi: phiếu thiếu ĐVT — cộng thô SL × giá */ return Math.round((d.lines ?? []).reduce((t, l) => t + (Number(l.qty) || 0) * (Number(l.price) || 0), 0)); } };

export function chiPhiMuaTheoPhieu(docs: PDoc[]): Map<string, ChiPhiPhieu> {
  const out = new Map<string, ChiPhiPhieu>();
  const byId = new Map(docs.map((d) => [d.id, d]));
  for (const c of docs) {
    if (!laChiPhiMua(c)) continue;
    const phieu = pbCua(c).map((id) => byId.get(id)).filter((d): d is PDoc => Boolean(d) && d!.kind === 'receipt' && d!.status !== 'cancelled');
    const parts: { id: string; lineKey: string; w: number }[] = [];
    for (const r of phieu) {
      // [2026-12-13 Nguyễn Văn Thủy] UXMH — phiếu dữ liệu lạ (dòng thiếu ĐVT…) làm computeDoc lỗi thì tính theo SL × đơn giá, không làm vỡ cả danh sách (đóng góp)
      let ls: { lineKey: string; sku: string; lineType: string; qty: number; beforeTax: number }[];
      try { ls = computeDoc(r, []).lines; } catch { /* nuot-loi: phiếu dữ liệu cũ thiếu ĐVT làm bộ tính vỡ — tính thô SL × giá để màn vẫn mở */ ls = (r.lines ?? []).map((l) => ({ lineKey: l.lineKey, sku: l.sku, lineType: l.lineType, qty: Number(l.qty) || 0, beforeTax: Math.round((Number(l.qty) || 0) * (Number(l.price) || 0)) })); }
      for (const l of ls) {
        if (!l.sku || l.lineType === 'gift_consumer') continue;
        parts.push({ id: r.id, lineKey: l.lineKey, w: c.basis === 'qty' ? l.qty : l.beforeTax });
      }
    }
    if (!parts.length) continue;
    // [2026-12-13 Nguyễn Văn Thủy] UXMH — phần của từng phiếu nhập: số kế toán nhập tay (phanBoTay) hoặc tự chia theo tiêu thức; trong phiếu rải xuống từng dòng (đóng góp)
    const ids = [...new Set(parts.map((p) => p.id))];
    const tay = c.phanBoTay && ids.every((id) => c.phanBoTay![id] !== undefined) ? ids.map((id) => Math.round(c.phanBoTay![id]!)) : null;
    const phan = tay ?? allocate(tienChiPhi(c), ids.map((id) => parts.filter((p) => p.id === id).reduce((t, p) => t + p.w, 0)));
    const chia: number[] = new Array(parts.length).fill(0);
    ids.forEach((id, k) => { const idx = parts.map((p, i) => (p.id === id ? i : -1)).filter((i) => i >= 0); allocate(phan[k] ?? 0, idx.map((i) => parts[i]!.w)).forEach((a, j) => { chia[idx[j]!] = a; }); });
    parts.forEach((p, i) => {
      const x = out.get(p.id) ?? { tong: 0, dong: new Map(), nguon: new Map() };
      const a = chia[i] ?? 0;
      x.tong += a; x.dong.set(p.lineKey, (x.dong.get(p.lineKey) ?? 0) + a); x.nguon.set(c.id, (x.nguon.get(c.id) ?? 0) + a);
      out.set(p.id, x);
    });
  }
  return out;
}
