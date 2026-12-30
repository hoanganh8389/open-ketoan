// [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4c (S048-13c): hộp thoại biên bản chênh lệch cho phần còn chờ (17 §2.4)
/**
 * Biên bản chênh lệch (KHO01): đóng phần còn chờ của phiếu chuyển kho theo năm nguyên nhân. Bên xuất giao thiếu / hàng quay về:
 * ghi lại đầu xuất trừ phần đó. Mất trên đường / quy trách nhiệm / hao hụt định mức: bắt buộc chọn Mục đích xuất (chiều giảm) — tài khoản
 * đối ứng do kế toán khai ở danh mục Mục đích xuất. Mỗi dòng một nguyên nhân; muốn chia một dòng cho hai nguyên nhân thì lập hai biên bản.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { NumInput } from '@/components/ui';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { KhungThongTin, NhomThongTin, PhanPhieu } from '@/components/khung/DauPhieu';
import { BangDong } from '@/components/khung/BangDong';
import { NgayInput } from '@/components/NgayInput';
import { daXuLy, qtyText, viDate, SETTLE_CAUSE_TEXT, type CkDoc, type CkSettleCause, type CkSettleInput } from './api';

const CAN_MUC_DICH: CkSettleCause[] = ['transit_loss', 'liable', 'norm_loss'];

export function BienBanModal({ doc, saving, error, onOk, onClose }: {
  doc: CkDoc; saving: boolean; error: unknown; onOk: (b: CkSettleInput) => void; onClose: () => void;
}) {
  const xuLy = daXuLy(doc);
  const cho = (l: CkDoc['lines'][number]) => Math.max(0, Math.round((l.qty - (xuLy.get(l.lineKey) ?? 0)) * 10000) / 10000);
  const dong = doc.lines.filter((l) => cho(l) > 0);
  const tu = doc.receipts?.length ? doc.receipts[doc.receipts.length - 1]!.date : doc.docDate;
  const [date, setDate] = useState(() => (today() < tu ? tu : today()));
  const [note, setNote] = useState('');
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(dong.map((l) => [l.lineKey, cho(l)])));
  const [cause, setCause] = useState<Record<string, CkSettleCause>>(() => Object.fromEntries(dong.map((l) => [l.lineKey, 'transit_loss' as CkSettleCause])));
  const [md, setMd] = useState<Record<string, string>>({});
  const mdQ = useQuery({ queryKey: ['posting-purposes'], staleTime: 60_000, queryFn: () => api.get<{ code: string; name: string; direction: string; isActive: boolean }[]>('/api/v1/posting/purposes') });
  const mucDich = (mdQ.data ?? []).filter((x) => x.isActive && (x.direction === 'decrease' || x.direction === 'both'));
  const co = dong.filter((l) => (qty[l.lineKey] ?? 0) > 0);
  const over = co.filter((l) => (qty[l.lineKey] ?? 0) > cho(l) + 1e-9);
  const thieuMd = co.filter((l) => CAN_MUC_DICH.includes(cause[l.lineKey]!) && !md[l.lineKey]);
  const ly = !co.length ? 'Chưa có số lập biên bản' : over.length ? 'Có dòng vượt số còn chờ' : thieuMd.length ? 'Chọn Mục đích xuất cho dòng mất / quy trách nhiệm / hao hụt'
    : note.trim().length < 5 ? 'Ghi nội dung biên bản (ít nhất 5 ký tự)' : date < tu ? 'Ngày biên bản trước lần nhận / ngày xuất' : '';
  type Dg = CkDoc['lines'][number];
  return (
    <HopThoaiChung toanMan phieu onClose={onClose} title={<>Biên bản chênh lệch phiếu <span className="mono">{doc.docNo}</span></>}
      chanPhai={<>
        <button className="btn btn-primary" disabled={saving || Boolean(ly)} title={saving ? 'Đang ghi…' : ly || 'Đóng phần còn chờ theo nguyên nhân đã chọn'}
          onClick={() => onOk({ date, note: note.trim(), lines: co.map((l) => ({ lineKey: l.lineKey, qty: qty[l.lineKey] ?? 0, cause: cause[l.lineKey]!, ...(CAN_MUC_DICH.includes(cause[l.lineKey]!) ? { purposeCode: md[l.lineKey] } : {}) })) })}>Lập biên bản</button>
        <button className="btn" onClick={onClose}>Đóng</button>
      </>}>
      {Boolean(error) && <div className="alert alert-bad">{errorText(error)}</div>}
      {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
      <div className="ph-the-gop">
        <KhungThongTin tomTat={[['Phiếu', doc.docNo], ['Xuất', doc.fromBranchCode], ['Nhập', doc.toBranchCode], ['Ngày', viDate(date)]]}>
          <NhomThongTin ten="Biên bản" className="nhom-ncc">
            <div className="field span4"><label title="Nội dung biên bản: ai lập, chênh lệch do đâu">Nội dung (*)</label><input className="input" value={note} placeholder="Ví dụ: xe 2 vỡ 2 lon, có biên bản của tài xế" onChange={(e) => setNote(e.target.value)} /></div>
          </NhomThongTin>
          <NhomThongTin ten="Chứng từ" className="nhom-ct">
            <div className="field"><label>Ngày xuất</label><input className="input" readOnly value={viDate(doc.docDate)} /></div>
            <div className="field"><label>Ngày biên bản</label><NgayInput className="input" value={date} min={tu} onChange={(e) => setDate(e.target.value)} /></div>
          </NhomThongTin>
        </KhungThongTin>
        <PhanPhieu ten="Phần còn chờ" so={dong.length} khongDau>
          <BangDong<Dg> rows={dong} rowKey={(l) => l.lineKey} rongToiThieu={900} cot={[
            { key: 'stt', ten: '#', o: (_, i) => i + 1 },
            { key: 'sku', ten: 'Mã hàng', oClass: () => 'mono', o: (l) => l.sku },
            { key: 'name', ten: 'Tên hàng', o: (l) => l.name },
            { key: 'cho', ten: 'Còn chờ', so: true, o: (l) => qtyText(cho(l)) },
            { key: 'qty', ten: 'Số biên bản', so: true, rong: 100, title: 'Không vượt số còn chờ; 0 = dòng không lập', o: (l) => <NumInput value={qty[l.lineKey] ?? 0} blankZero={false} onChange={(n) => setQty((x) => ({ ...x, [l.lineKey]: n ?? 0 }))} /> },
            { key: 'cause', ten: 'Nguyên nhân', rong: 190, o: (l) => (
              <select className="select input" value={cause[l.lineKey]} onChange={(e) => setCause((x) => ({ ...x, [l.lineKey]: e.target.value as CkSettleCause }))}>
                {(Object.keys(SETTLE_CAUSE_TEXT) as CkSettleCause[]).map((k) => <option key={k} value={k}>{SETTLE_CAUSE_TEXT[k]}</option>)}
              </select>) },
            { key: 'md', ten: 'Mục đích xuất', rong: 200, title: 'Bắt buộc với mất / quy trách nhiệm / hao hụt; tài khoản đối ứng khai ở danh mục Mục đích xuất', o: (l) => (
              CAN_MUC_DICH.includes(cause[l.lineKey]!)
                ? <select className="select input" value={md[l.lineKey] ?? ''} onChange={(e) => setMd((x) => ({ ...x, [l.lineKey]: e.target.value }))}>
                    <option value="">— chọn —</option>
                    {mucDich.map((m) => <option key={m.code} value={m.code}>{m.code} · {m.name}</option>)}
                  </select>
                : <span className="muted">trả về kho xuất</span>) },
          ]} />
        </PhanPhieu>
      </div>
    </HopThoaiChung>
  );
}
