// [2026-12-12 09:00 AM Nguyễn Văn Thủy] DOITRA — kiểm soát đổi trả theo hợp đồng: tỷ lệ cả hợp đồng + từng nhãn hàng, hạn đổi trả, date hàng trả (đóng góp)
/**
 * KIỂM SOÁT ĐỔI TRẢ (yêu cầu số 12 — "1 nhãn hàng đổi trả không quá 20%", date, số lượng):
 *   - Tỷ lệ = giá trị hàng trả / giá trị hàng đã nhập THEO CÙNG HỢP ĐỒNG (phiếu đã duyệt + phiếu đang lập). Giá trị một dòng = SL × đơn giá
 *     chưa thuế, trừ CK dòng — cùng một cách tính cho cả hai phía nên tỷ lệ công bằng. Phiếu đổi hàng: dòng trả đi = trả, dòng nhận về = nhập.
 *   - Hợp đồng nhiều nhãn hàng → kiểm cả hợp đồng VÀ từng nhãn có trên phiếu (nhãn nào vượt báo nhãn đó); một nhãn → chỉ một dòng báo.
 *   - Đổi trả trong N ngày: tính từ phiếu nhập gốc sớm nhất phiếu trả tham chiếu.
 *   - Date hàng trả: còn từ (tối thiểu) … đến (tối đa) N ngày tại ngày trả; trống = không kiểm. Dòng không ghi hạn dùng thì nhắc ghi.
 *   - Luôn trả câu tóm tắt "đã trả x% / tối đa y% — còn được trả …" để người lập thấy trước khi vượt.
 */
import { TAX_RATE, type PDoc, type PLine } from './engine.js';

export interface DieuKhoanDoiTra {
  /** Đổi trả tối đa (% giá trị đã nhập). */
  returnPct?: number | null;
  /** Đổi trả trong N ngày kể từ phiếu nhập. */
  returnDays?: number | null;
  /** Date hàng trả còn tối thiểu / tối đa (ngày) tại ngày trả. */
  returnDateMin?: number | null;
  returnDateMax?: number | null;
}
type PhieuDoiTra = Pick<PDoc, 'kind' | 'docDate' | 'contractCode' | 'priceIncludesVat' | 'lines'> & { id?: string; status?: string; refIds?: string[] };
export interface KetQuaDoiTra {
  /** Câu tóm tắt mức đã dùng (hiện cho người lập), '' khi hợp đồng không khai tỷ lệ. */
  tomTat: string;
  /** Các điểm vượt điều kiện đổi trả (đưa vào quy tắc kiểm soát "doi-tra"). */
  vuot: string[];
}

const f0 = (n: number) => Math.round(n).toLocaleString('vi-VN');
const pct = (n: number) => `${(Math.round(n * 10) / 10).toLocaleString('vi-VN')}%`;
const dmy = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
const ngay = (a: string, b: string) => Math.round((Date.parse(a.slice(0, 10)) - Date.parse(b.slice(0, 10))) / 86_400_000);

/** Giá trị chưa thuế, sau CK dòng của một dòng. */
export function giaTriDong(d: Pick<PDoc, 'priceIncludesVat'>, l: PLine): number {
  const gross = l.qty * l.price;
  const ck = l.discountAmt ?? (l.discountPct ? (gross * l.discountPct) / 100 : 0);
  const sau = gross - ck;
  return d.priceIncludesVat ? sau / (1 + (TAX_RATE[l.taxCode] ?? 0) / 100) : sau;
}
/** Dòng hàng TRẢ của phiếu (phiếu trả: dòng mua; phiếu đổi: dòng trả đi). */
export const dongTra = (d: PhieuDoiTra) => d.lines.filter((l) => l.sku && (d.kind === 'return' ? l.lineType === 'buy' : d.kind === 'exchange' && l.dir === 'out'));
/** Dòng hàng NHẬP của phiếu (phiếu nhập: dòng mua; phiếu đổi: dòng nhận về). */
const dongNhap = (d: PhieuDoiTra) => d.lines.filter((l) => l.sku && (d.kind === 'receipt' ? l.lineType === 'buy' : d.kind === 'exchange' && l.dir === 'in'));

export function kiemDoiTra(doc: PhieuDoiTra, docs: PhieuDoiTra[], dk: DieuKhoanDoiTra, opts: { tenNhan?: (code: string) => string } = {}): KetQuaDoiTra {
  const out: KetQuaDoiTra = { tomTat: '', vuot: [] };
  const tra = dongTra(doc);
  if (!doc.contractCode || !tra.length) return out;
  const hd = doc.contractCode;
  const tenNhan = opts.tenNhan ?? ((c: string) => c);

  // 1. Tỷ lệ đổi trả: cả hợp đồng + từng nhãn hàng
  const toiDa = Number(dk.returnPct ?? 0);
  if (toiDa > 0) {
    const cungHd = docs.filter((d) => (d.contractCode ?? '') === hd && d.id !== doc.id && d.status === 'approved');
    const nhap = new Map<string, number>(); const daTra = new Map<string, number>();
    const cong = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
    for (const d of cungHd) {
      for (const l of dongNhap(d)) cong(nhap, l.brandCode ?? '', giaTriDong(d, l));
      for (const l of dongTra(d)) cong(daTra, l.brandCode ?? '', giaTriDong(d, l));
    }
    for (const l of tra) cong(daTra, l.brandCode ?? '', giaTriDong(doc, l));
    const tong = (m: Map<string, number>) => [...m.values()].reduce((t, v) => t + v, 0);
    const nhapTong = tong(nhap); const traTong = tong(daTra);
    if (nhapTong <= 0) {
      out.tomTat = `Hợp đồng ${hd}: chưa có hàng nhập đã duyệt để tính tỷ lệ đổi trả (tối đa ${pct(toiDa)})`;
    } else {
      const nhan = [...nhap.keys()].filter(Boolean);
      const theoNhan = nhan.length > 1;
      const muc = (n: number, t: number) => `${pct((t / n) * 100)} / tối đa ${pct(toiDa)} — còn được trả ${f0(Math.max(0, (n * toiDa) / 100 - t))}`;
      if (!theoNhan) {
        out.tomTat = `Đổi trả hợp đồng ${hd}: ${muc(nhapTong, traTong)}`;
        if ((traTong / nhapTong) * 100 > toiDa + 1e-9) out.vuot.push(`Trả hàng theo hợp đồng ${hd} lên ${pct((traTong / nhapTong) * 100)} giá trị đã nhập — vượt tỷ lệ đổi trả ${pct(toiDa)} (vượt ${f0(traTong - (nhapTong * toiDa) / 100)})`);
      } else {
        const nhanPhieu = [...new Set(tra.map((l) => l.brandCode ?? ''))];
        const dong = nhanPhieu.map((b) => {
          const n = nhap.get(b) ?? 0; const t = daTra.get(b) ?? 0; const ten = b ? tenNhan(b) : 'Không nhãn';
          if (n <= 0) { out.vuot.push(`Nhãn ${ten}: chưa nhập hàng theo hợp đồng ${hd} nhưng đang trả ${f0(t)}`); return `${ten} chưa nhập`; }
          if ((t / n) * 100 > toiDa + 1e-9) out.vuot.push(`Nhãn ${ten}: trả lên ${pct((t / n) * 100)} giá trị đã nhập theo hợp đồng ${hd} — vượt tỷ lệ đổi trả ${pct(toiDa)} (vượt ${f0(t - (n * toiDa) / 100)})`);
          return `${ten} ${muc(n, t)}`;
        });
        out.tomTat = `Đổi trả hợp đồng ${hd} (cả hợp đồng ${pct((traTong / nhapTong) * 100)}): ${dong.join(' · ')}`;
      }
    }
  }

  // 2. Đổi trả trong N ngày kể từ phiếu nhập gốc
  const soNgay = Number(dk.returnDays ?? 0);
  if (soNgay > 0 && doc.refIds?.length) {
    const goc = docs.filter((d) => d.id && doc.refIds!.includes(d.id) && (d.kind === 'receipt' || d.kind === 'exchange')).map((d) => d.docDate.slice(0, 10)).sort()[0];
    const qua = goc ? ngay(doc.docDate, goc) : 0;
    if (goc && qua > soNgay) out.vuot.push(`Trả hàng sau ${qua} ngày kể từ phiếu nhập ${dmy(goc)} — hợp đồng ${hd} chỉ cho đổi trả trong ${soNgay} ngày`);
  }

  // 3. Date hàng trả còn từ … đến … ngày
  const min = Number(dk.returnDateMin ?? 0); const max = Number(dk.returnDateMax ?? 0);
  if (min > 0 || max > 0) {
    const khoang = min > 0 && max > 0 ? `từ ${min} đến ${max} ngày` : min > 0 ? `ít nhất ${min} ngày` : `không quá ${max} ngày`;
    const chuaGhi = tra.filter((l) => !l.expDate);
    if (chuaGhi.length) out.vuot.push(`${chuaGhi.map((l) => l.sku).join(', ')}: chưa ghi hạn dùng — hợp đồng ${hd} chỉ nhận trả hàng còn date ${khoang}`);
    for (const l of tra.filter((x) => x.expDate)) {
      const con = ngay(l.expDate!, doc.docDate);
      if ((min > 0 && con < min) || (max > 0 && con > max)) out.vuot.push(`${l.sku}${l.lotNo ? ` (lô ${l.lotNo})` : ''}: còn ${con} ngày date (HSD ${dmy(l.expDate!)}) — hợp đồng ${hd} chỉ nhận trả hàng còn date ${khoang}`);
    }
  }
  return out;
}
