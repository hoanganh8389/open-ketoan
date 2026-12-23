// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — thủ kho nhập xác nhận nhận hàng phiếu chuyển kho (đóng góp)
/**
 * Thủ kho nhập xác nhận (KHO01): mặc định nhận đủ; nhận thiếu thì sửa cột "Thực nhận" và ghi chú lý do. Xác nhận = ghi chứng từ đầu
 * nhập: tồn chi nhánh + kho nhập tăng theo số thực nhận, vào đúng các lô bên xuất đã xuất. Phần chênh còn trên tài khoản hàng đang
 * chuyển để kế toán xử lý.
 * [2026-12-10 kiennt] NT-KHO-014 — nhận thiếu: nhập ĐỦ số xuất, phần mềm lập phiếu trả nháp phần thiếu (đúng lô, hạn dùng) chuyển ngược về bên chuyển (đóng góp)
 * [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (D048-8 = A1): nhập ĐÚNG số thực nhận; nhận được nhiều lần (mặc định = số còn chờ); phần chưa nhận ở hàng đang chuyển, phiếu
 *   "Đang nhận" tới khi nhận tiếp hoặc lập biên bản. Không còn tự lập phiếu trả.
 */
// [2026-12-08 kiennt] NT-KHO-009 — hộp nhận hàng theo khung phiếu chung (toàn màn, Thông tin · Hàng hoá BangDong) (đóng góp)
import { useState } from 'react';
import { errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { NumInput } from '@/components/ui';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { KhungThongTin, NhomThongTin, PhanPhieu } from '@/components/khung/DauPhieu';
import { BangDong } from '@/components/khung/BangDong';
import { conCho, daXuLy, qtyText, soSanhNhanHang, viDate, type CkDoc, type DongGocDoi, type NhanHangDo } from './api';
import { BangNho } from '@/components/khung/BangNho';
import { NgayInput } from '@/components/NgayInput';
import { useT } from '@bizcity/web-shell/i18n';

// [2026-12-22 11:38 AM Võ Hoàng] BL-24 — UAT71 (FR71): Lưu dở (giữ số đang nhập, kèm phiên bản phiếu lúc đó); mở lại từ phiếu dở mà phiếu đã đổi thì hiện bảng so sánh,
//   khoá Xác nhận tới khi bấm "Dùng số mới"; ghi gửi `expectedRev` để máy chủ chặn khi phiếu đổi giữa chừng (đóng góp)
export function NhanHangModal({ doc, saving, error, onOk, onClose, phieuDo, onLuuDo }: {
  doc: CkDoc; saving: boolean; error: unknown;
  onOk: (b: { receivedDate: string; lines: { lineKey: string; receivedQty: number }[]; note: string; expectedRev?: string }) => void; onClose: () => void;
  /** Mở từ phiếu dở đã lưu (bản giữ `ck-nhan`). */ phieuDo?: NhanHangDo;
  /** Bấm Lưu dở: giữ số đang nhập, chưa cộng tồn, chưa vào sổ. */ onLuuDo?: (d: NhanHangDo) => void;
}) {
  const { t } = useT();
  const xuLy = daXuLy(doc);
  const cho = (l: CkDoc['lines'][number]) => Math.max(0, Math.round((l.qty - (xuLy.get(l.lineKey) ?? 0)) * 10000) / 10000);
  const tu = doc.receipts?.length ? doc.receipts[doc.receipts.length - 1]!.date : doc.docDate;
  const [date, setDate] = useState(() => phieuDo?.date || (today() < tu ? tu : today()));
  const [rec, setRec] = useState<Record<string, number>>(() => ({ ...Object.fromEntries(doc.lines.map((l) => [l.lineKey, cho(l)])), ...(phieuDo?.rec ?? {}) }));
  const [note, setNote] = useState(phieuDo?.note ?? '');
  /** Phiên bản phiếu mà số đang nhập dựa vào: lúc lưu dở, hoặc phiếu đang mở. */
  const [baseRev, setBaseRev] = useState(phieuDo?.baseRev ?? doc.rev ?? '');
  const gocDoi = phieuDo && baseRev === phieuDo.baseRev ? soSanhNhanHang(phieuDo, doc) : { doi: false, dong: [] };
  const dungSoMoi = () => { setRec(Object.fromEntries(doc.lines.map((l) => [l.lineKey, cho(l)]))); setBaseRev(doc.rev ?? ''); };
  const luuDo = () => onLuuDo?.({ docId: doc.id, baseRev, cho: gocDoi.doi && phieuDo ? phieuDo.cho : conCho(doc), rec, note, date });
  const lotsOf = (key: string) => (doc.outLots?.[key] ?? []).map((x) => `${x.lotNo || 'không số'}${x.expDate ? ` (${viDate(x.expDate)})` : ''}: ${qtyText(x.qty)}`).join(' · ');
  const total = doc.lines.reduce((s, l) => s + cho(l), 0);
  const got = doc.lines.reduce((s, l) => s + (rec[l.lineKey] ?? 0), 0);
  const over = doc.lines.filter((l) => (rec[l.lineKey] ?? 0) > cho(l) + 1e-9);
  const lanTruoc = doc.receipts?.length ?? 0;
  const short = got < total;
  type Dg = CkDoc['lines'][number];
  return (
    <HopThoaiChung toanMan phieu onClose={onClose} title={<>Nhận hàng chuyển kho <span className="mono">{doc.docNo}</span></>}
      chanTrai={<>
        <button className="btn" disabled={gocDoi.doi} onClick={() => setRec(Object.fromEntries(doc.lines.map((l) => [l.lineKey, cho(l)])))} title="Điền số thực nhận = số còn chờ cho mọi dòng">Nhận đủ</button>
        {onLuuDo && <button type="button" className="btn" disabled={saving} onClick={luuDo} title={t('phieudo:nhan.luu_do_tip')}>{t('phieudo:nhan.luu_do')}</button>}
      </>}
      chanPhai={<>
        <button className="btn btn-primary" disabled={saving || gocDoi.doi || over.length > 0 || got <= 0 || date < tu || (short && !note.trim())}
          title={saving ? 'Đang ghi…' : gocDoi.doi ? t('phieudo:nhan.goc_doi_tip') : over.length ? 'Có dòng nhận nhiều hơn số còn chờ' : got <= 0 ? 'Chưa có số thực nhận' : date < tu ? (lanTruoc ? 'Ngày nhận trước lần nhận trước' : 'Ngày nhận trước ngày xuất') : short && !note.trim() ? 'Nhận thiếu: ghi lý do ở ô Ghi chú' : 'Cộng tồn bên nhận theo số thực nhận'}
          onClick={() => onOk({ receivedDate: date, note: note.trim(), lines: doc.lines.map((l) => ({ lineKey: l.lineKey, receivedQty: rec[l.lineKey] ?? 0 })), ...(baseRev ? { expectedRev: baseRev } : {}) })}>Xác nhận nhận hàng</button>
        <button className="btn" onClick={onClose}>Đóng</button>
      </>}>
      {Boolean(error) && <div className="alert alert-bad">{errorText(error)}</div>}
      {gocDoi.doi && (
        <div className="alert alert-bad bl24-goc-doi" role="alert">
          <div>{t('phieudo:nhan.goc_doi')}</div>
          <BangNho<DongGocDoi> rows={gocDoi.dong} rowKey={(d) => d.lineKey} columns={[
            { key: 'sku', header: t('phieudo:nhan.cot_ma'), render: (d) => <span className="mono">{d.sku}</span> },
            { key: 'choLucLuu', header: t('phieudo:nhan.cot_cho_luc_luu'), type: 'number', render: (d) => qtyText(d.choLucLuu) },
            { key: 'choBayGio', header: t('phieudo:nhan.cot_cho_nay'), type: 'number', render: (d) => <b>{qtyText(d.choBayGio)}</b> },
            { key: 'nhapDo', header: t('phieudo:nhan.cot_nhap_do'), type: 'number', render: (d) => qtyText(d.nhapDo) },
          ]} />
          <button type="button" className="btn btn-sm" onClick={dungSoMoi}>{t('phieudo:nhan.dung_so_moi')}</button>
        </div>
      )}
      {phieuDo && !gocDoi.doi && <div className="alert alert-info" role="status">{t('phieudo:nhan.tu_phieu_do')}</div>}
      {/* [2026-12-12 11:45 AM kiennt] NT-KHO-014 — dải báo luôn chiếm chỗ (đủ / thiếu / thừa đổi chữ, không chèn thêm): gõ số ở dòng đầu không đẩy bảng
          xuống làm cú bấm kế tiếp rơi nhầm dòng; số lẻ viết kiểu Việt (9,75) (đóng góp) */}
      {over.length > 0
        ? <div className="alert alert-bad" role="status">Có {over.length} dòng thực nhận nhiều hơn số còn chờ — sửa lại cột Thực nhận (nhận thừa không ghi được ở phiếu này).</div>
        : short
          ? <div className="alert alert-warn" role="status">Nhận thiếu {qtyText(Math.round((total - got) * 10000) / 10000)}: kho {doc.toBranchCode} nhập đúng số thực nhận. Phần chưa nhận vẫn là
            <b> hàng đang chuyển</b>, phiếu ở trạng thái <b>Đang nhận</b> — nhận tiếp khi hàng tới, hoặc kế toán lập biên bản chênh lệch.</div>
          : <div className="alert alert-info" role="status">{lanTruoc ? `Lần nhận ${lanTruoc + 1}: mặc định nhận đủ số còn chờ.` : 'Mặc định nhận đủ số xuất.'} Dòng nào thiếu thì sửa ô <b>Thực nhận</b> và ghi lý do ở ô Ghi chú — phần thiếu chờ nhận tiếp.</div>}
      <div className="ph-the-gop">
        <KhungThongTin tomTat={[['Phiếu', doc.docNo], ['Xuất', `${doc.fromBranchCode}${doc.fromWarehouse ? ` · ${doc.fromWarehouse}` : ''}`], ['Nhập', `${doc.toBranchCode}${doc.toWarehouse ? ` · ${doc.toWarehouse}` : ''}`], ['Ngày nhận', viDate(date)]]}>
          <NhomThongTin ten="Chuyển kho" className="nhom-ncc">
            <div className="field"><label>Xuất từ</label><input className="input mono" readOnly value={`${doc.fromBranchCode}${doc.fromWarehouse ? ` · ${doc.fromWarehouse}` : ''}`} /></div>
            <div className="field"><label>Nhập vào</label><input className="input mono" readOnly value={`${doc.toBranchCode}${doc.toWarehouse ? ` · ${doc.toWarehouse}` : ''}`} /></div>
            <div className="field span4"><label title="Nhận thiếu thì phần chưa nhận vẫn là hàng đang chuyển, chờ nhận tiếp hoặc biên bản chênh lệch">Ghi chú{short ? ' (*)' : ''}</label><input className="input" value={note} placeholder={short ? 'Nhận thiếu: thiếu do đâu' : ''} onChange={(e) => setNote(e.target.value)} /></div>
          </NhomThongTin>
          <NhomThongTin ten="Chứng từ" className="nhom-ct">
            <div className="field"><label>Ngày xuất</label><input className="input" readOnly value={viDate(doc.docDate)} /></div>
            <div className="field"><label>Ngày nhận</label><NgayInput className="input" value={date} min={tu} onChange={(e) => setDate(e.target.value)} /></div>
          </NhomThongTin>
        </KhungThongTin>
        <PhanPhieu ten="Hàng hoá" so={doc.lines.length} khongDau>
          <BangDong<Dg> rows={doc.lines} rowKey={(l) => l.lineKey} rongToiThieu={820} cot={[
            { key: 'stt', ten: '#', o: (_, i) => i + 1, cong: 'Cộng' },
            { key: 'sku', ten: 'Mã hàng', oClass: () => 'mono', o: (l) => l.sku },
            { key: 'name', ten: 'Tên hàng', o: (l) => l.name },
            { key: 'unit', ten: 'ĐVT', o: (l) => l.unit },
            { key: 'lot', ten: 'Lô đã xuất', title: 'Hàng nhận vào đúng các lô bên xuất đã xuất', rong: 200, o: (l) => lotsOf(l.lineKey) || (l.lotNo ? `${l.lotNo}${l.expDate ? ` (${viDate(l.expDate)})` : ''}` : '') },
            { key: 'qty', ten: 'Số lượng xuất', so: true, o: (l) => qtyText(l.qty), cong: qtyText(doc.lines.reduce((s, l) => s + l.qty, 0)) },
            ...(lanTruoc ? [{ key: 'cho', ten: 'Còn chờ', so: true, title: 'Số xuất − các lần đã nhận / biên bản', o: (l: Dg) => qtyText(cho(l)), cong: qtyText(total) }] : []),
            { key: 'rec', ten: 'Thực nhận', so: true, title: 'Số thủ kho đếm được khi nhận', rong: 100, o: (l) => <NumInput value={rec[l.lineKey] ?? 0} blankZero={false} onChange={(n) => setRec((x) => ({ ...x, [l.lineKey]: n ?? 0 }))} />, cong: qtyText(got) },
            { key: 'diff', ten: 'Chênh lệch', so: true, o: (l) => { const r = rec[l.lineKey] ?? 0; return r !== cho(l) ? qtyText(r - cho(l)) : ''; }, cong: got !== total ? qtyText(got - total) : '' },
          ]} />
        </PhanPhieu>
      </div>
    </HopThoaiChung>
  );
}
