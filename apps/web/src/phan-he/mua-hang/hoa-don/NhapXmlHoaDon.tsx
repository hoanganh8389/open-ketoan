// [2026-11-06 10:40 PM Nguyễn Văn Thủy] MH22 — nhập nhiều hoá đơn điện tử XML kèm PDF / ZIP cùng tên, gửi từng hoá đơn một (đóng góp)
/**
 * NHẬP HOÁ ĐƠN ĐIỆN TỬ XML: chọn nhiều tệp, tệp cùng tên (bỏ đuôi _GDT, _NCC) đi với nhau thành một hoá đơn.
 * Máy chủ đọc XML, tìm hoặc tạo NCC theo MST, đính kèm tệp gốc. Mỗi hoá đơn gửi riêng: hoá đơn lỗi không ảnh hưởng hoá đơn khác.
 */
import { useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { Modal } from '@/components/ui';
import { errorText } from '@/lib/api';
import { invoiceApi, type IngestResult, type IngestStatus } from './api';
import { BangNho } from '@/components/khung';

const GIOI_HAN = 18 * 1024 * 1024;
const NHAN: Record<IngestStatus | 'error', [string, string]> = {
  saved: ['Đã nhập', 'badge-ok'], duplicate: ['Đã có', 'badge-gray'], replaced_or_cancelled: ['Bị thay thế / huỷ', 'badge-warn'],
  previously_cancelled: ['Đã huỷ trước đó', 'badge-gray'], wrong_buyer: ['Sai người mua', 'badge-bad'], partner_ambiguous: ['Trùng MST', 'badge-warn'], error: ['Lỗi', 'badge-bad'],
};
const toBase64 = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(f); });
const goc = (name: string) => name.replace(/\.[^.]+$/, '').replace(/_(GDT|NCC)(_html)?$/i, '').toLowerCase();
const duoi = (f: File) => f.name.split('.').pop()!.toLowerCase();

interface Dong { ten: string; status: IngestStatus | 'error'; text: string; r?: IngestResult }

// [2026-12-03 06:40 PM Nguyễn Văn Thủy] MH22 — PDF / ảnh không có XML đi kèm: chuyển sang AI đọc (khi đã bật Cấu hình AI), không bỏ rơi tệp (đóng góp)
export function NhapXmlHoaDon({ onClose, onDone, aiDung, onDocAi }: { onClose: () => void; onDone: () => void; aiDung?: boolean; onDocAi?: (files: File[]) => void }) {
  const [rows, setRows] = useState<Dong[]>([]);
  const [busy, setBusy] = useState('');
  const [thieu, setThieu] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const pick = async (list: File[]) => {
    const nhom = new Map<string, File[]>();
    for (const f of list) nhom.set(goc(f.name), [...(nhom.get(goc(f.name)) ?? []), f]);
    const out: Dong[] = [];
    const khongXml: File[] = [];
    let i = 0;
    const nhomXml = [...nhom.values()].filter((g) => g.some((f) => duoi(f) === 'xml') || (khongXml.push(...g.filter((f) => duoi(f) !== 'zip')), false));
    setThieu(khongXml);
    setRows([]);
    for (const g of nhomXml) {
      i += 1;
      const xml = g.find((f) => duoi(f) === 'xml')!;
      setBusy(`Đang nhập ${i}/${nhomXml.length}…`);
      try {
        if (g.reduce((s, f) => s + f.size, 0) > GIOI_HAN) throw new Error('Tệp của hoá đơn này vượt 18 MB');
        const files = await Promise.all(g.filter((f) => f !== xml).map(async (f) => ({
          fileName: f.name, mime: f.type || 'application/octet-stream', kind: duoi(f) === 'pdf' ? 'hoa_don' as const : 'khac' as const, dataBase64: await toBase64(f),
        })));
        const r = await invoiceApi.ingestXml({ fileName: xml.name, xmlBase64: await toBase64(xml), files });
        out.push({ ten: r.label, status: r.status, text: [r.message, ...r.warnings].join('. '), r });
      } catch (e) {
        out.push({ ten: xml.name, status: 'error', text: e instanceof Error && !('code' in e) ? e.message : errorText(e) });
      }
      setRows([...out]);
    }
    setBusy('');
    if (input.current) input.current.value = '';
    if (out.some((x) => x.status === 'saved' || x.status === 'duplicate')) onDone();
    // Chỉ có PDF / ảnh (NCC gửi email, cổng thuế chưa có): AI đọc luôn khi không có XML nào để nhập.
    if (khongXml.length && !nhomXml.length && aiDung && onDocAi) onDocAi(khongXml);
  };

  const dem = (s: Dong['status']) => rows.filter((x) => x.status === s).length;
  return (
    <Modal wide title="Nhập hoá đơn điện tử XML" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full">
        <div className="row" style={{ gap: 8, alignItems: 'center' }}>
          <button className="btn" disabled={Boolean(busy)} title="Chọn cùng lúc XML, PDF, ZIP. Tệp cùng tên được đính vào cùng một hoá đơn" onClick={() => input.current?.click()}><FileUp size={14} /> {busy || 'Chọn tệp XML, PDF, ZIP…'}</button>
          <input ref={input} type="file" hidden multiple accept=".xml,.pdf,.zip,.png,.jpg,.jpeg,.webp" onChange={(e) => e.target.files?.length && void pick([...e.target.files])} />
          {!!rows.length && !busy && <span style={{ fontSize: 13 }}>Đã nhập {dem('saved')} · Đã có {dem('duplicate')} · Lỗi {dem('error')}</span>}
        </div>
        {!!thieu.length && <div className="alert alert-warn" style={{ marginTop: 6 }} title={thieu.map((f) => f.name).join('\n')}>
          {thieu.length} tệp không có XML đi kèm: {thieu.slice(0, 3).map((f) => f.name).join(', ')}{thieu.length > 3 ? '…' : ''}.{' '}
          {aiDung && onDocAi ? <button type="button" className="btn btn-sm btn-primary" onClick={() => onDocAi(thieu)}>Đọc {thieu.length} tệp bằng AI</button>
            : <span>Bật AI ở Hệ thống › Cấu hình AI (HT21) để phần mềm tự đọc PDF / ảnh.</span>}
        </div>}
        {!!rows.length && (
          <div style={{ marginTop: 8 }}>
          {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={rows} rowKey={(_x, k) => String(k)} columns={[
            { key: 'ten', header: 'Hoá đơn', title: 'Ký hiệu và số hoá đơn, hoặc tên tệp nếu chưa đọc được', className: 'mono' },
            { key: 'status', header: 'Kết quả', title: 'Kết quả nhập hoá đơn này', value: (x) => NHAN[x.status][0], render: (x) => <span className={`badge ${NHAN[x.status][1]}`}>{NHAN[x.status][0]}</span> },
            { key: 'partnerCode', header: 'NCC', title: 'Mã nhà cung cấp, tìm theo mã số thuế người bán', className: 'mono', value: (x) => x.r?.partnerCode ?? '' },
            { key: 'lines', header: 'Dòng', title: 'Số dòng hàng đã lưu', className: 'num', value: (x) => x.r?.lines, render: (x) => x.r?.lines },
            { key: 'unmatched', header: 'Chưa nhận diện', title: 'Số dòng chưa biết là mã nào bên mình: mở hoá đơn để chọn', className: 'num', value: (x) => x.r?.unmatched, render: (x) => x.r?.unmatched || '' },
            { key: 'attached', header: 'Tệp mới', title: 'Số tệp mới đính vào hoá đơn lần này', className: 'num', value: (x) => x.r?.attached, render: (x) => x.r?.attached || '' },
            { key: 'text', header: 'Ghi chú', title: 'Giải thích chi tiết' },
          ]} />
          </div>
        )}
      </div>
    </Modal>
  );
}
