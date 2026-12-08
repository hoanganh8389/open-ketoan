// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: mở chứng từ kế toán theo mã nguồn (docKey) — cùng modal BH01 (Chứng từ · Bút toán · Nhật ký định khoản) (đóng góp)
/**
 * Màn nào có danh sách phiếu (BH10, BH11, BH13, trả hàng máy bán, xuất điều chỉnh…) chỉ cần mã chứng từ nguồn (docKey) là mở được
 * đúng modal chứng từ của sổ chi tiết bán hàng BH01 (DocumentDetail): kế toán xem bút toán, nhật ký định khoản ở mọi màn.
 * Tra chứng từ bằng GET /api/v1/documents?search=<docKey> (khớp đúng doc_key). Chưa có (phiếu còn nháp, chưa gửi sổ, hoặc người dùng
 * không có quyền xem loại chứng từ này) → báo rõ, không lỗi.
 */
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { Drawer, ErrorBox, Loading } from '@/components/ui';
import { DocumentDetail } from './DocumentDetail';

export async function timChungTuTheoKhoa(docKey: string): Promise<string | null> {
  const res = await api.getPage<{ id: string; docKey: string }[]>('/api/v1/documents', { search: docKey, pageSize: 5 });
  const hit = (res.data ?? []).find((x) => x.docKey === docKey);
  return hit ? String(hit.id) : null;
}

export function ChungTuTheoKhoa({ docKey, onClose, actions, title }: { docKey: string; onClose: () => void; actions?: ReactNode; title?: string }) {
  const q = useQuery({ queryKey: ['document-by-key', docKey], queryFn: () => timChungTuTheoKhoa(docKey) });
  if (q.data) return <DocumentDetail id={q.data} onClose={onClose} actions={actions} />;
  return (
    <Drawer title={title ?? 'Chứng từ'} onClose={onClose}>
      {q.isLoading && <Loading />}
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isSuccess && (
        <>
          <div className="muted" style={{ marginBottom: 8 }}>Phiếu chưa có chứng từ trong sổ kế toán (còn nháp, chưa gửi sổ, hoặc bạn không có quyền xem loại chứng từ này) — chưa có bút toán.</div>
          {actions && <div className="row" style={{ gap: 8 }}>{actions}</div>}
        </>
      )}
    </Drawer>
  );
}
