/**
 * Tệp đính kèm (hợp đồng, CO, CQ, báo giá, hoá đơn, biên bản…) của một NCC, một chứng từ hay một chính sách.
 * Kéo thả hoặc chọn tệp (tối đa 15 MB / tệp), chọn loại; nội dung lưu trên ổ dữ liệu ERP, ghi người gửi + thời gian.
 * Bấm tên tệp = xem nhanh ngay trên web (PDF, ảnh, Excel); nút tải về để mở bằng phần mềm trên máy.
 */
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Eye, Paperclip, Trash2, Upload } from 'lucide-react';
import { errorText } from '@/lib/api';
import { purchaseApi, type Attachment, type OwnerType } from '../du-lieu';
import { XemTep, canPreview } from './XemTep';
import { BangNho } from '@/components/khung';
import { dateTime, num } from '@/lib/format';

/** Cỡ tệp: số lẻ theo ngôn ngữ đang chọn (vi "1,5 MB", en "1.5 MB"). */
export const kichThuocTep = (n: number) => (n > 1024 * 1024 ? `${num(n / 1024 / 1024, 1, 1)} MB` : `${num(Math.max(1, Math.round(n / 1024)), 0)} KB`);
const toBase64 = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(f); });

// [2026-11-19 Nguyễn Văn Thủy] simple: chỉ kéo thả / chọn tệp, không chọn loại (bản scan hợp đồng) (đóng góp)
export function TepDinhKem({ ownerType, ownerId, defaultKind = 'khac', compact, simple }: { ownerType: OwnerType; ownerId: string; defaultKind?: string; compact?: boolean; /** Bỏ ô chọn loại tệp và cột Loại — mọi tệp gửi là loại mặc định. */ simple?: boolean }) {
  const q = useQuery({ queryKey: ['mua-hang', 'att', ownerType, ownerId], queryFn: () => purchaseApi.attachments(ownerType, ownerId), enabled: Boolean(ownerId) && !ownerId.startsWith('new-') });
  const [kind, setKind] = useState(defaultKind);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const input = useRef<HTMLInputElement>(null);
  if (!ownerId || ownerId.startsWith('new-')) return <div className="muted" style={{ fontSize: 12 }}>Ghi phiếu trước rồi mới gắn tệp.</div>;
  const upload = async (files: FileList | File[]) => {
    setBusy(true); setErr('');
    try {
      for (const f of [...files]) {
        if (f.size > 15 * 1024 * 1024) throw new Error(`${f.name}: quá 15 MB`);
        await purchaseApi.addAttachment({ ownerType, ownerId, kind, fileName: f.name, mime: f.type, dataBase64: await toBase64(f) });
      }
      await q.refetch();
    } catch (e) { setErr(e instanceof Error && !('code' in e) ? e.message : errorText(e)); } finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  const kinds = q.data?.kinds ?? { khac: 'Khác' };
  return (
    <div>
      <div className={`mh-drop ${drag ? 'on' : ''}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); void upload(e.dataTransfer.files); }}>
        <Upload size={18} />
        <span>{busy ? 'Đang gửi…' : 'Kéo thả tệp vào đây hoặc'}</span>
        {!simple && <select className="select input" style={{ width: 170, height: 28 }} value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(kinds).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => input.current?.click()}>Chọn tệp…</button>
        <input ref={input} type="file" multiple hidden onChange={(e) => e.target.files && void upload(e.target.files)} />
      </div>
      {err && <div className="alert alert-bad" style={{ marginTop: 6 }}>{err}</div>}
      <div style={{ marginTop: 6 }}>
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={q.data?.files ?? []} rowKey={(f) => String(f.id)} emptyText={!q.isLoading ? 'Chưa có tệp nào.' : ''} columns={[
        ...(simple ? [] : [{ key: 'kindLabel', header: 'Loại', render: (f: Attachment) => <span className="badge badge-info">{f.kindLabel}</span> }]),
        { key: 'fileName', header: 'Tệp', render: (f) => <span style={{ whiteSpace: 'nowrap' }}><button type="button" data-view-ok className="btn btn-xs btn-ghost" onClick={() => (canPreview(f) ? setPreview(f) : void purchaseApi.openAttachment(f))} title={canPreview(f) ? 'Xem nhanh trên web' : 'Tải về'}>{canPreview(f) ? <Eye size={12} /> : <Paperclip size={12} />} {f.fileName}</button>
          <button type="button" data-view-ok className="btn btn-xs btn-ghost" title="Tải về" onClick={() => void purchaseApi.openAttachment(f)}><Download size={12} /></button></span> },
        ...(compact ? [] : [
          { key: 'size', header: 'Dung lượng', className: 'num', render: (f: Attachment) => kichThuocTep(f.size) },
          { key: 'uploadedBy', header: 'Người gửi' },
          { key: 'createdAt', header: 'Thời gian', value: (f: Attachment) => dateTime(f.createdAt) },
        ]),
      ]} />
      </div>
      {preview && <XemTep file={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
