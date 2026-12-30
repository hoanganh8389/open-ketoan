// [2026-11-25 Nguyễn Văn Thủy] NHÁP LỖI — phiếu bấm Ghi / Gửi duyệt / Duyệt (hoặc thoát khi sửa dở) mà không lưu được vào sổ: giữ nguyên nội dung
// + lỗi (mã lỗi, câu báo, mã tra cứu) ở nhật ký JSONL. MH11 hiện một dòng nhắc, mở danh sách để Mở lại phiếu (sửa rồi ghi) hoặc Bỏ (đóng góp)
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal } from '@/components/ui';
import { api } from '@/lib/api';
import { useQuyenMan } from '@/lib/auth';
// [2026-12-27 07:13 PM Võ Hoàng] PHASE-047 — VFER-017 lát 6: thời điểm dd/mm/yyyy HH:mm giờ Việt Nam (`dateTime`, Q-I18N-2) (đóng góp)
import { dateTime } from '@/lib/format';
import type { PDoc } from '@bizcity/mua-hang-domain';
import { KIND_LABEL, P } from '../du-lieu';
import { BangNho } from '@/components/khung';

export interface NhapLoiRow { key: string; ts: string; user: string; docNo: string; action: string; kind?: string; partnerCode?: string; branchCode?: string; error: { code: string; message: string; requestId?: string }; doc: PDoc }

/** Khoá nháp lỗi đang mở lại trong form: ghi được phiếu thì form tự đánh dấu nháp lỗi đó là xong. */
export const nhapLoiDangMo = new Set<string>();

export function NhapLoi({ onOpen }: { onOpen: (d: PDoc) => void }) {
  const qc = useQueryClient();
  const qm = useQuyenMan('mua-hang.chung-tu'); // [2026-12-29 06:02 PM Nguyễn Văn Thủy] VFER-G4 — Bỏ nháp lỗi: máy chủ cần document-update (đóng góp)
  const q = useQuery({ queryKey: ['mua-hang', 'nhap-loi'], queryFn: () => api.get<NhapLoiRow[]>(`${P}/save-failed`), refetchInterval: 60_000, staleTime: 20_000 });
  const [mo, setMo] = useState(false);
  const ds = q.data ?? [];
  if (!ds.length) return null;
  const bo = async (r: NhapLoiRow) => {
    if (!window.confirm(`Bỏ nháp lỗi ${r.docNo || KIND_LABEL[r.kind as PDoc['kind']] || 'phiếu'} của ${r.user}? (vẫn còn trong nhật ký để truy vết)`)) return;
    await api.post(`${P}/save-failed/done`, { key: r.key, how: 'discarded', ...(r.docNo ? { docNo: r.docNo } : {}) });
    await qc.invalidateQueries({ queryKey: ['mua-hang', 'nhap-loi'] });
  };
  return (
    <>
      <div className="alert alert-warn" style={{ margin: '0 0 8px', display: 'flex', gap: 8, alignItems: 'center' }}>
        <span><b>{ds.length} phiếu lưu bị lỗi</b> đang giữ ở Nháp lỗi — mở lại để sửa rồi ghi, hoặc báo dev theo mã tra cứu.</span>
        <button type="button" className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setMo(true)}>Xem nháp lỗi</button>
      </div>
      {mo && (
        <Modal title={`Nháp lỗi — ${ds.length} phiếu chưa lưu được`} wide onClose={() => setMo(false)} footer={<button className="btn" onClick={() => setMo(false)}>Đóng</button>}>
          <div className="full scroll-box" style={{ maxHeight: 520 }}>
            {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={ds} rowKey={(r) => r.key} columns={[
              { key: 'ts', header: 'Lúc', render: (r) => <span style={{ whiteSpace: 'nowrap' }}>{dateTime(r.ts)}</span> },
              { key: 'user', header: 'Người làm' },
              { key: 'kind', header: 'Loại', value: (r) => KIND_LABEL[r.kind as PDoc['kind']] ?? r.kind },
              { key: 'docNo', header: 'Số chứng từ', className: 'mono', render: (r) => r.docNo || <span className="muted">chưa có số</span> },
              { key: 'partnerCode', header: 'NCC', className: 'mono' },
              { key: 'branchCode', header: 'Chi nhánh', className: 'mono' },
              { key: 'action', header: 'Thao tác' },
              { key: 'error', header: 'Lỗi', width: 420, value: (r) => `${r.error.code ?? ''} ${r.error.message ?? ''}`, render: (r) => <>{r.error.code && <span className="mono mh-bad">{r.error.code} </span>}{r.error.message}</> },
              { key: 'requestId', header: 'Mã tra cứu', className: 'mono', value: (r) => r.error.requestId ?? '', render: (r) => <span style={{ fontSize: 11 }}>{r.error.requestId ? <Link to={`/dev/tra-ma?ma=${encodeURIComponent(r.error.requestId)}&at=${encodeURIComponent(r.ts)}`} target="_blank" title="Log máy chủ (Loki) của lần lưu lỗi này">{r.error.requestId}</Link> : ''}</span> },
              { key: 'nut', header: '', noFilter: true, noSort: true, noExport: true, render: (r) => (
                <span style={{ whiteSpace: 'nowrap' }}>
                  <button type="button" className="btn btn-xs btn-primary" title="Mở lại phiếu đúng như lúc lưu lỗi — sửa rồi Ghi" onClick={() => { nhapLoiDangMo.add(r.key); setMo(false); onOpen(r.doc); }}>Mở</button>{' '}
                  <button type="button" className="btn btn-xs" disabled={!!qm.lyDo('update')} title={qm.lyDo('update')} onClick={() => void bo(r)}>Bỏ</button>
                </span>
              ) },
            ]} />
          </div>
        </Modal>
      )}
    </>
  );
}
