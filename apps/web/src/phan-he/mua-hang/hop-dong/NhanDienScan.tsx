// [2026-11-30 11:00 AM Nguyễn Văn Thủy] HD — GĐ17: tải bản scan / ảnh / PDF hợp đồng để phần mềm nhận diện, điền sẵn thông tin.
// Giao diện có sẵn; phần nhận diện đang phát triển — bấm "Điền vào hợp đồng" báo đang phát triển (đóng góp)
import { useRef, useState } from 'react';
import { FileText, ScanText, Upload, X } from 'lucide-react';
import { Modal } from '@/components/ui';
import { GoiY } from '@/components/GoiY';

export function NutNhanDienScan() {
  const [mo, setMo] = useState(false);
  return (
    <>
      <button type="button" className="btn" title="Tải bản scan, ảnh hoặc PDF hợp đồng để tự điền thông tin" onClick={() => setMo(true)}><ScanText size={15} /> Nhận diện từ bản scan</button>
      {mo && <NhanDienScan onClose={() => setMo(false)} />}
    </>
  );
}

function NhanDienScan({ onClose }: { onClose: () => void }) {
  const [tep, setTep] = useState<File[]>([]);
  const [bao, setBao] = useState('');
  const [keo, setKeo] = useState(false);
  const chon = useRef<HTMLInputElement>(null);
  const them = (ds: FileList | null) => { if (ds) setTep((x) => [...x, ...[...ds].filter((f) => /^image\/|pdf$/i.test(f.type) || /\.(pdf|png|jpe?g|webp|tiff?)$/i.test(f.name))]); setBao(''); };
  return (
    <Modal title="Nhận diện hợp đồng từ bản scan" onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-primary" disabled={!tep.length} title={tep.length ? 'Đọc tệp và điền vào các ô hợp đồng' : 'Chọn hoặc kéo thả ít nhất một tệp scan / ảnh / PDF trước'} onClick={() => setBao('Tính năng nhận diện đang phát triển — tạm thời nhập tay các ô của hợp đồng.')}>Điền vào hợp đồng</button>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
      </>}>
      <div style={{ gridColumn: '1 / -1' }}>
        <div className={`scan-tha ${keo ? 'on' : ''}`} onClick={() => chon.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setKeo(true); }} onDragLeave={() => setKeo(false)} onDrop={(e) => { e.preventDefault(); setKeo(false); them(e.dataTransfer.files); }}>
          <Upload size={28} />
          <b>Kéo thả hoặc bấm để chọn tệp</b>
          <span className="muted">Ảnh chụp, bản scan, PDF hợp đồng</span>
          <input ref={chon} type="file" multiple hidden accept="image/*,.pdf,application/pdf" onChange={(e) => { them(e.target.files); e.target.value = ''; }} />
        </div>
        {tep.length > 0 && <ul className="scan-ds">{tep.map((f, i) => (
          <li key={`${f.name}-${i}`}><FileText size={14} /> <span>{f.name}</span> <span className="muted">{(f.size / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} KB</span>
            <button type="button" className="btn btn-xs btn-ghost" title="Bỏ tệp" onClick={() => setTep((x) => x.filter((_, j) => j !== i))}><X size={12} /></button></li>
        ))}</ul>}
        <GoiY style={{ marginTop: 10 }}>Phần mềm đọc tệp, điền sẵn số hợp đồng, nhà cung cấp, ngày ký, hiệu lực, giá trị, điều khoản — kiểm tra lại rồi Ghi.</GoiY>
        {bao && <div className="alert alert-info" style={{ marginTop: 8 }}>{bao}</div>}
      </div>
    </Modal>
  );
}
