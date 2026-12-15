// [2026-12-04 06:00 PM Nguyễn Văn Thủy] MH22 — MẪU MẶC ĐỊNH (chỉ dùng khi hoá đơn không có PDF / bản xem cổng thuế): dựng bản thể hiện hoá đơn từ dữ liệu XML theo một khuôn chung — hoá đơn không có PDF vẫn xem được, mọi hoá đơn cùng bố cục dễ đọc (đóng góp)
/**
 * MẪU MẶC ĐỊNH của hoá đơn đầu vào (đối lại "Mẫu người bán" = PDF của bên bán):
 *   đầu        tên hoá đơn, ngày, mã cơ quan thuế · mẫu số, ký hiệu, số
 *   hai bên    người bán (tên, MST, địa chỉ) · người mua (tên, MST)
 *   bảng hàng  STT · tính chất (hàng hoá / chiết khấu / ghi chú) · tên · ĐVT · SL · đơn giá · thành tiền · thuế suất
 *   tổng hợp   theo từng thuế suất: tiền trước thuế, tiền thuế, cộng · tổng thanh toán, bằng chữ
 *   liên quan  hoá đơn thay thế / điều chỉnh: "Thay thế cho hoá đơn …" bấm mở được
 * Chỉ dựng từ dữ liệu đã lưu (XML; hoá đơn không mã: dữ liệu bảng tổng hợp), không gọi thêm nguồn ngoài. Tiêu đề theo mẫu số như
 * thông lệ; KHÔNG vẽ dấu "Ký bởi" (phần mềm chưa tự kiểm chữ ký số) — bản có chữ ký xem ở "Mẫu người bán".
 */
import type { ReactNode } from 'react';
import { invoiceNoShown, type SupplierInvoice } from '@bizcity/mua-hang-domain';
import { amountInWords } from '@/lib/docso';
import { vnd } from '../du-lieu';

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
const thue = (r: number | null | undefined, kkknt?: boolean) => (kkknt ? 'KKKNT' : r === null || r === undefined ? 'KCT' : `${r}%`);
const TEN_NHOM: Record<string, string> = { KCT: 'Không chịu thuế GTGT', KKKNT: 'Không kê khai, tính nộp thuế GTGT' };

export function MauMacDinh({ inv, lienQuan, tuXml }: { inv: SupplierInvoice; /** Nút mở hoá đơn liên quan (thay thế / bị thay thế). */ lienQuan?: ReactNode; /** Dữ liệu lấy từ tệp XML gốc có chữ ký số → bản xem chính thức về nội dung, không phải bản tạm. */ tuXml?: boolean }) {
  const d = (inv.data ?? {}) as { mccqt?: string; sellerAddress?: string; buyerName?: string; currency?: string; related?: { kind?: string; form?: string; series?: string; no?: string; date?: string } | null;
    discountLines?: { name: string; amount: number; taxRate: number | null }[]; noteLines?: string[]; gdt?: { tthai?: number } };
  const [y, m, dd] = inv.date.split('-');
  const dong = inv.lines;
  const ck = d.discountLines ?? [];
  // Tổng hợp theo thuế suất: hàng (trừ chiết khấu) → trước thuế, thuế.
  const nhom = new Map<string, { truoc: number; thue: number }>();
  for (const l of dong) { const k = thue(l.taxRate, l.kkknt); const c = nhom.get(k) ?? { truoc: 0, thue: 0 }; c.truoc += Number(l.amount) || 0; c.thue += Number(l.taxAmount) || 0; nhom.set(k, c); }
  for (const c of ck) { const k = thue(c.taxRate); const x = nhom.get(k) ?? { truoc: 0, thue: 0 }; x.truoc -= c.amount; nhom.set(k, x); }
  const tt = Number(d.gdt?.tthai);
  let stt = 0;
  return (
    <div className="mmd">
      {/* [2026-12-04 06:50 PM Nguyễn Văn Thủy] MH22 — bản tạm: cảnh báo rõ, chỉ tham khảo; đối chiếu / kê khai dùng bản gốc (tra cứu theo mã) (đóng góp) */}
      {tuXml ? <div className="mmd-xml">
        {/* [2026-12-03 05:50 PM Nguyễn Văn Thủy] MH22 — dựng từ XML gốc như cổng thuế: nội dung đúng XML đã ký; ghi rõ bố cục do phần mềm trình bày (đóng góp) */}
        Bản xem dựng từ <b>tệp XML gốc</b> của hoá đơn (có chữ ký số) — nội dung đúng như XML, bố cục theo mẫu chuẩn. Xem kết quả kiểm chữ ký ở thẻ <b>Kết quả kiểm tra</b>.
      </div> : <div className="mmd-canh-bao">
        <b>⚠ Bản tạm — chỉ để tham khảo.</b> Hoá đơn chưa có bản thể hiện của bên bán (PDF) hay của cổng thuế, phần mềm dựng tạm từ dữ liệu đã nhận nên có thể thiếu thông tin.
        Khi đối chiếu, kê khai hãy dùng bản gốc{d.gdt && (d as { gdt?: { maTraCuu?: string } }).gdt?.maTraCuu ? <> — mã tra cứu <b className="mono">{(d as { gdt?: { maTraCuu?: string } }).gdt!.maTraCuu}</b></> : null}
        {(() => { const u = (d as { gdt?: { linkTraCuu?: string } }).gdt?.linkTraCuu; return u && /^https?:\/\//i.test(u) ? <> tại <a href={u} target="_blank" rel="noopener noreferrer">{new URL(u).hostname}</a></> : null; })()}.
      </div>}
      <div className="mmd-giay">
        <div className="mmd-dau">
          <div className="mmd-tieu-de">
            {/* [2026-12-04 06:20 PM Nguyễn Văn Thủy] MH22 — tiêu đề theo mẫu số như thông lệ phần mềm kế toán: 1 = GTGT, 2 = bán hàng (nội dung đúng theo XML) (đóng góp) */}
            <h3>{String(inv.form ?? '').trim().startsWith('2') ? 'HOÁ ĐƠN BÁN HÀNG' : 'HOÁ ĐƠN GIÁ TRỊ GIA TĂNG'}</h3>
            <div>Ngày {dd} tháng {m} năm {y}</div>
            {d.mccqt && <div className="mmd-nho">Mã CQT: {d.mccqt}</div>}
          </div>
          <div className="mmd-so">
            <div>Mẫu số: <b>{inv.form || '—'}</b></div>
            <div>Ký hiệu: <b>{inv.series || '—'}</b></div>
            <div>Số: <b>{invoiceNoShown(inv.no)}</b></div>
          </div>
        </div>
        {(tt === 2 || tt === 3) && d.related?.no && (
          <div className="mmd-lien-quan">{tt === 3 ? 'Điều chỉnh cho' : 'Thay thế cho'} hoá đơn mẫu số {d.related.form || '—'}, ký hiệu {d.related.series || '—'}, số {d.related.no}{d.related.date ? `, ngày ${d.related.date.split('-').reverse().join('/')}` : ''}{lienQuan ? <> · {lienQuan}</> : null}</div>
        )}
        {(tt === 4 || tt === 5) && lienQuan && <div className="mmd-lien-quan">{tt === 4 ? 'Đã bị thay thế bởi' : 'Đã bị điều chỉnh bởi'}: {lienQuan}</div>}
        <div className="mmd-ben">
          <div><span className="mmd-nhan">Đơn vị bán hàng</span><b>{inv.sellerName}</b></div>
          <div><span className="mmd-nhan">Mã số thuế</span>{inv.sellerTaxCode}</div>
          {d.sellerAddress && <div><span className="mmd-nhan">Địa chỉ</span>{d.sellerAddress}</div>}
        </div>
        <div className="mmd-ben">
          <div><span className="mmd-nhan">Đơn vị mua hàng</span><b>{d.buyerName || '—'}</b></div>
          <div><span className="mmd-nhan">Mã số thuế</span>{inv.buyerTaxCode || '—'}</div>
          <div><span className="mmd-nhan">Đơn vị tiền tệ</span>{d.currency || 'VND'}</div>
        </div>
        {/* vf-ngoai-le: mẫu hiển thị hoá đơn theo hình thức hoá đơn điện tử (dòng ghi chú gộp ô, như bản in) — [2026-12-14 08:30 PM Võ Hoàng] PHASE-047 S047-16 (đóng góp) */}
        <table className="mmd-bang">
          <thead><tr><th>STT</th><th>Tính chất</th><th>Tên hàng hoá, dịch vụ</th><th>ĐVT</th><th className="num">Số lượng</th><th className="num">Đơn giá</th><th className="num">Thành tiền</th><th>Thuế suất</th></tr></thead>
          <tbody>
            {dong.map((l) => (
              <tr key={`h${l.lineNo}`}><td className="c">{++stt}</td><td>{l.isGift ? 'Khuyến mại' : l.amount < 0 ? 'Chiết khấu' : 'Hàng hoá, dịch vụ'}</td><td>{l.nccName}</td><td>{l.nccUnit}</td>
                <td className="num">{l.qty ? so(Math.abs(l.qty)) : ''}</td><td className="num">{l.price ? so(l.price) : ''}</td><td className="num">{vnd(l.amount)}</td><td className="c">{thue(l.taxRate, l.kkknt)}</td></tr>
            ))}
            {ck.map((c, k) => <tr key={`c${k}`}><td className="c">{++stt}</td><td>Chiết khấu thương mại</td><td>{c.name}</td><td /><td /><td /><td className="num">-{vnd(c.amount)}</td><td className="c">{thue(c.taxRate)}</td></tr>)}
            {(d.noteLines ?? []).map((n, k) => <tr key={`g${k}`}><td className="c">{++stt}</td><td>Ghi chú</td><td colSpan={6}>{n}</td></tr>)}
            {!dong.length && !ck.length && <tr><td colSpan={8} className="c mmd-nho">Hoá đơn không có chi tiết dòng (hoá đơn không mã theo bảng tổng hợp)</td></tr>}
          </tbody>
        </table>
        {/* vf-ngoai-le: mẫu hiển thị hoá đơn — khối tổng hợp thuế suất như bản in — [2026-12-14 08:30 PM Võ Hoàng] PHASE-047 S047-16 (đóng góp) */}
        <table className="mmd-bang mmd-tong">
          <thead><tr><th>Tổng hợp</th><th className="num">Thành tiền trước thuế</th><th className="num">Tiền thuế GTGT</th><th className="num">Cộng tiền thanh toán</th></tr></thead>
          <tbody>
            {[...nhom.entries()].map(([k, c]) => <tr key={k}><td>{TEN_NHOM[k] ?? `Thuế suất ${k}`}</td><td className="num">{vnd(c.truoc)}</td><td className="num">{vnd(c.thue)}</td><td className="num">{vnd(c.truoc + c.thue)}</td></tr>)}
            {inv.totalDiscount > 0 && <tr><td>Tổng tiền chiết khấu thương mại</td><td className="num">{vnd(inv.totalDiscount)}</td><td /><td /></tr>}
            <tr className="mmd-cong"><td><b>Tổng cộng</b></td><td className="num"><b>{vnd(inv.totalBeforeTax)}</b></td><td className="num"><b>{vnd(inv.totalTax)}</b></td><td className="num"><b>{vnd(inv.total)}</b></td></tr>
          </tbody>
        </table>
        <div className="mmd-chu">Số tiền viết bằng chữ: <i>{amountInWords(Math.round(inv.total))}</i></div>
        <div className="mmd-ky"><div><b>Người mua hàng</b><span>(Chữ ký số nếu có)</span></div><div><b>Người bán hàng</b><span>(Chữ ký điện tử, chữ ký số)</span></div></div>

      </div>
    </div>
  );
}
