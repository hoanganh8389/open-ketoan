// [2026-12-13 Nguyễn Văn Thủy] UXMH — thẻ Hóa đơn: hành trình hoá đơn của phiếu theo bước có màu (gốc → thay thế → điều chỉnh, bước nào có
//   mới tô màu) + thông tin hoá đơn đang chọn bố cục như mẫu (NCC, MST, địa chỉ, tham chiếu · ký hiệu, số, ngày hoá đơn) (đóng góp)
import type { ReactNode } from 'react';
import { invoiceKey, type DocInvoice } from '@bizcity/mua-hang-domain';

export type LoaiHd = 'goc' | 'thay-the' | 'dieu-chinh';
export interface BuocHd { key: string; loai: LoaiHd; hd?: DocInvoice; ngay?: string; tong?: number; truoc?: string; daThay: boolean; dangDung: boolean }

const TEN: Record<LoaiHd, string> = { goc: 'Hoá đơn gốc', 'thay-the': 'Hoá đơn thay thế', 'dieu-chinh': 'Hoá đơn điều chỉnh' };

/** Hoá đơn đứng trước (bị thay thế / bị điều chỉnh) của một hoá đơn. */
export const hdTruoc = (h: DocInvoice) => h.adjusts ?? /^Thay thế cho\s+(\S+)/.exec(h.note ?? '')?.[1]?.replace(/[.,;]$/, '');
export const loaiHd = (h: DocInvoice): LoaiHd => (h.adjusts ? 'dieu-chinh' : /^Thay thế cho/.test(h.note ?? '') ? 'thay-the' : 'goc');

/** Dựng chuỗi bước: hoá đơn gốc (kể cả đã bị thay, chỉ còn trong ghi chú) → thay thế → điều chỉnh. */
export function dungHanhTrinh(invs: DocInvoice[], ngoai: (key: string) => { ngay?: string; tong?: number } | undefined): BuocHd[] {
  const theoKey = new Map(invs.map((h) => [invoiceKey(h), h]));
  const truocCua = new Map<string, string>();
  for (const h of invs) { const t = hdTruoc(h); if (t) truocCua.set(invoiceKey(h), t); }
  const sau = new Map<string, string[]>();
  const tatCa = new Set<string>([...theoKey.keys(), ...truocCua.values()]);
  for (const [k, t] of truocCua) sau.set(t, [...(sau.get(t) ?? []), k]);
  const goc = [...tatCa].filter((k) => !truocCua.has(k));
  const out: BuocHd[] = [];
  const di = (k: string) => {
    if (out.some((b) => b.key === k)) return;
    const h = theoKey.get(k);
    const x = h ? undefined : ngoai(k);
    const con = sau.get(k) ?? [];
    out.push({ key: k, loai: h ? loaiHd(h) : 'goc', hd: h, ngay: h?.date ?? x?.ngay, tong: h?.total ?? x?.tong, truoc: truocCua.get(k),
      daThay: con.some((c) => theoKey.get(c) && loaiHd(theoKey.get(c)!) === 'thay-the') || !h, dangDung: false });
    con.forEach(di);
  };
  goc.forEach(di);
  for (const b of out) b.dangDung = Boolean(b.hd) && !b.daThay;
  return out;
}

export function HanhTrinhHoaDon({ buoc, chon, onChon, ghiChu }: { buoc: BuocHd[]; chon?: string; onChon: (key: string) => void; ghiChu?: ReactNode }) {
  const dmy = (d?: string) => (d ? d.split('-').reverse().join('/') : '');
  return (
    <div className="hd-buoc" role="list" aria-label="Hành trình hoá đơn">
      {buoc.map((b, i) => (
        <div key={b.key} role="listitem" className={`hd-b hd-${b.loai}${b.daThay ? ' hd-da-thay' : ''}${b.dangDung ? ' hd-dang' : ''}${chon === b.key ? ' hd-chon' : ''}`}>
          {i > 0 && <span className="hd-noi" aria-hidden />}
          <button type="button" data-view-ok disabled={!b.hd} onClick={() => onChon(b.key)} title={b.hd ? 'Xem hoá đơn này' : 'Hoá đơn cũ đã được thay — chỉ còn trong lịch sử'}>
            <span className="hd-cham">{b.dangDung ? '✓' : i + 1}</span>
            <span className="hd-chu">
              <b>{TEN[b.loai]}</b>
              <span className="mono">{b.key}</span>
              <small>{[dmy(b.ngay), b.daThay ? 'đã được thay' : b.dangDung ? 'đang hạch toán' : ''].filter(Boolean).join(' · ')}</small>
            </span>
          </button>
        </div>
      ))}
      {ghiChu && <div className="hd-ghi">{ghiChu}</div>}
    </div>
  );
}
