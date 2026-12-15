// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — thủ kho nhập xác nhận nhận hàng phiếu chuyển kho (đóng góp)
/**
 * Thủ kho nhập xác nhận (KHO01): mặc định nhận đủ; nhận thiếu thì sửa cột "Thực nhận" và ghi chú lý do. Xác nhận = ghi chứng từ đầu
 * nhập: tồn chi nhánh + kho nhập tăng theo số thực nhận, vào đúng các lô bên xuất đã xuất. Phần chênh còn trên tài khoản hàng đang
 * chuyển để kế toán xử lý.
 * [2026-12-10 kiennt] NT-KHO-014 — nhận thiếu: nhập ĐỦ số xuất, phần mềm lập phiếu trả nháp phần thiếu (đúng lô, hạn dùng) chuyển ngược về bên chuyển (đóng góp)
 */
// [2026-12-08 kiennt] NT-KHO-009 — hộp nhận hàng theo khung phiếu chung (toàn màn, Thông tin · Hàng hoá BangDong) (đóng góp)
import { useState } from 'react';
import { errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { NumInput } from '@/components/ui';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { KhungThongTin, NhomThongTin, PhanPhieu } from '@/components/khung/DauPhieu';
import { BangDong } from '@/components/khung/BangDong';
import { qtyText, viDate, type CkDoc } from './api';
import { NgayInput } from '@/components/NgayInput';

export function NhanHangModal({ doc, saving, error, onOk, onClose }: {
  doc: CkDoc; saving: boolean; error: unknown;
  onOk: (b: { receivedDate: string; lines: { lineKey: string; receivedQty: number }[]; note: string }) => void; onClose: () => void;
}) {
  const [date, setDate] = useState(() => (doc.receivedDate ?? (today() < doc.docDate ? doc.docDate : today())));
  const [rec, setRec] = useState<Record<string, number>>(() => Object.fromEntries(doc.lines.map((l) => [l.lineKey, l.receivedQty ?? l.qty])));
  const [note, setNote] = useState(doc.receivedNote ?? '');
  const lotsOf = (key: string) => (doc.outLots?.[key] ?? []).map((x) => `${x.lotNo || 'không số'}${x.expDate ? ` (${viDate(x.expDate)})` : ''}: ${qtyText(x.qty)}`).join(' · ');
  const total = doc.lines.reduce((s, l) => s + l.qty, 0);
  const got = doc.lines.reduce((s, l) => s + (rec[l.lineKey] ?? 0), 0);
  const over = doc.lines.filter((l) => (rec[l.lineKey] ?? 0) > l.qty);
  const short = got < total;
  type Dg = CkDoc['lines'][number];
  return (
    <HopThoaiChung toanMan phieu onClose={onClose} title={<>Nhận hàng chuyển kho <span className="mono">{doc.docNo}</span></>}
      chanTrai={<button className="btn" onClick={() => setRec(Object.fromEntries(doc.lines.map((l) => [l.lineKey, l.qty])))} title="Điền số thực nhận = số xuất cho mọi dòng">Nhận đủ</button>}
      chanPhai={<>
        <button className="btn btn-primary" disabled={saving || over.length > 0 || date < doc.docDate || (short && !note.trim())}
          title={saving ? 'Đang ghi…' : over.length ? 'Có dòng nhận nhiều hơn số xuất' : date < doc.docDate ? 'Ngày nhận trước ngày xuất' : short && !note.trim() ? 'Nhận thiếu: ghi lý do ở ô Ghi chú' : 'Cộng tồn bên nhận theo số thực nhận'}
          onClick={() => onOk({ receivedDate: date, note: note.trim(), lines: doc.lines.map((l) => ({ lineKey: l.lineKey, receivedQty: rec[l.lineKey] ?? 0 })) })}>Xác nhận nhận hàng</button>
        <button className="btn" onClick={onClose}>Đóng</button>
      </>}>
      {Boolean(error) && <div className="alert alert-bad">{errorText(error)}</div>}
      {/* [2026-12-12 11:45 AM kiennt] NT-KHO-014 — dải báo luôn chiếm chỗ (đủ / thiếu / thừa đổi chữ, không chèn thêm): gõ số ở dòng đầu không đẩy bảng
          xuống làm cú bấm kế tiếp rơi nhầm dòng; số lẻ viết kiểu Việt (9,75) (đóng góp) */}
      {over.length > 0
        ? <div className="alert alert-bad" role="status">Có {over.length} dòng thực nhận nhiều hơn số xuất — sửa lại cột Thực nhận (nhận thừa không ghi được ở phiếu này).</div>
        : short
          ? <div className="alert alert-warn" role="status">Nhận thiếu {qtyText(Math.round((total - got) * 10000) / 10000)}: kho {doc.toBranchCode} nhập đủ số xuất, phần mềm lập <b>phiếu chuyển trả nháp</b> phần thiếu
            (đúng lô, hạn dùng) về {doc.fromBranchCode}. Mở phiếu trả để duyệt xuất khi trả hàng.</div>
          : <div className="alert alert-info" role="status">Mặc định nhận đủ số xuất. Dòng nào thiếu thì sửa ô <b>Thực nhận</b> và ghi lý do ở ô Ghi chú — phần thiếu tự lập phiếu chuyển trả nháp về {doc.fromBranchCode}.</div>}
      <div className="ph-the-gop">
        <KhungThongTin tomTat={[['Phiếu', doc.docNo], ['Xuất', `${doc.fromBranchCode}${doc.fromWarehouse ? ` · ${doc.fromWarehouse}` : ''}`], ['Nhập', `${doc.toBranchCode}${doc.toWarehouse ? ` · ${doc.toWarehouse}` : ''}`], ['Ngày nhận', viDate(date)]]}>
          <NhomThongTin ten="Chuyển kho" className="nhom-ncc">
            <div className="field"><label>Xuất từ</label><input className="input mono" readOnly value={`${doc.fromBranchCode}${doc.fromWarehouse ? ` · ${doc.fromWarehouse}` : ''}`} /></div>
            <div className="field"><label>Nhập vào</label><input className="input mono" readOnly value={`${doc.toBranchCode}${doc.toWarehouse ? ` · ${doc.toWarehouse}` : ''}`} /></div>
            <div className="field span4"><label title="Nhận thiếu thì phần thiếu đi bằng phiếu chuyển trả nháp về bên chuyển">Ghi chú{short ? ' (*)' : ''}</label><input className="input" value={note} placeholder={short ? 'Nhận thiếu: thiếu do đâu' : ''} onChange={(e) => setNote(e.target.value)} /></div>
          </NhomThongTin>
          <NhomThongTin ten="Chứng từ" className="nhom-ct">
            <div className="field"><label>Ngày xuất</label><input className="input" readOnly value={viDate(doc.docDate)} /></div>
            <div className="field"><label>Ngày nhận</label><NgayInput className="input" value={date} min={doc.docDate} onChange={(e) => setDate(e.target.value)} /></div>
          </NhomThongTin>
        </KhungThongTin>
        <PhanPhieu ten="Hàng hoá" so={doc.lines.length} khongDau>
          <BangDong<Dg> rows={doc.lines} rowKey={(l) => l.lineKey} rongToiThieu={820} cot={[
            { key: 'stt', ten: '#', o: (_, i) => i + 1, cong: 'Cộng' },
            { key: 'sku', ten: 'Mã hàng', oClass: () => 'mono', o: (l) => l.sku },
            { key: 'name', ten: 'Tên hàng', o: (l) => l.name },
            { key: 'unit', ten: 'ĐVT', o: (l) => l.unit },
            { key: 'lot', ten: 'Lô đã xuất', title: 'Hàng nhận vào đúng các lô bên xuất đã xuất', rong: 200, o: (l) => lotsOf(l.lineKey) || (l.lotNo ? `${l.lotNo}${l.expDate ? ` (${viDate(l.expDate)})` : ''}` : '') },
            { key: 'qty', ten: 'Số lượng xuất', so: true, o: (l) => qtyText(l.qty), cong: qtyText(total) },
            { key: 'rec', ten: 'Thực nhận', so: true, title: 'Số thủ kho đếm được khi nhận', rong: 100, o: (l) => <NumInput value={rec[l.lineKey] ?? 0} blankZero={false} onChange={(n) => setRec((x) => ({ ...x, [l.lineKey]: n ?? 0 }))} />, cong: qtyText(got) },
            { key: 'diff', ten: 'Chênh lệch', so: true, o: (l) => { const r = rec[l.lineKey] ?? 0; return r !== l.qty ? qtyText(r - l.qty) : ''; }, cong: got !== total ? qtyText(got - total) : '' },
          ]} />
        </PhanPhieu>
      </div>
    </HopThoaiChung>
  );
}
