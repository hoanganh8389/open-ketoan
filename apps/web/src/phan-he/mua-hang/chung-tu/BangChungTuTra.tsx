// [2026-12-14 09:30 PM Nguyễn Văn Thủy] UXMH — PHIẾU TRẢ TIỀN NCC: thẻ "Chứng từ trả" thay bảng Hạch toán — từng chứng từ mua phiếu này trả
//   (như lưới Trả tiền theo hoá đơn): ngày / số chứng từ (bấm mở), hoá đơn, hạn, tổng nợ, còn nợ, số trả lần này, chiết khấu; bật "Hiển thị tài khoản"
//   thì hiện TK Nợ (phải trả) / TK Có (tiền). Đã ghi sổ: số thực trừ nợ lấy từ sổ công nợ (máy chủ); nháp: chia số trả theo thứ tự chứng từ.
//   Cột Ghi chú nhắc chứng từ đã trả hết / phiếu trả khác cùng chứng từ — chống trả trùng (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { ACC, type PDoc } from '@bizcity/mua-hang-domain';
import { api } from '@/lib/api';
import { KhongDuLieu } from '@/components/KhongDuLieu';
import { vnd, type StoredDoc } from '../du-lieu';
import { dmy } from '../chung';
import { conNoCua } from './TraTienTheoHoaDon';

interface Dong {
  id: string; kind: string; docNo: string; docDate: string; invoiceNo: string; invoiceDate: string; dueDate: string; status: string;
  tongNo: number; conNo: number; traLanNay: number; ckLanNay: number; trongPhieu: boolean; phieuKhac: { id: string; docNo: string; status: string }[];
}

const tkPhaiTra = (d?: StoredDoc) => d?.lines.find((l) => l.accounts?.payable)?.accounts?.payable || ACC.payable;
const tkTien = (v: PDoc) => {
  const cash = v.method === 'cash';
  const pick = v.moneyAccount?.trim();
  return pick && pick.startsWith(cash ? '111' : '112') ? pick : cash ? ACC.cash : ACC.bank;
};

/** Dòng chứng từ trả của phiếu nháp: chia số trả (rồi chiết khấu) theo thứ tự chứng từ đã chọn, mỗi dòng tối đa số còn nợ. */
export function dongNhap(v: PDoc, docs: StoredDoc[]): Dong[] {
  let rest = v.amount ?? 0, ck = v.ckttAmount ?? 0;
  return (v.refIds ?? []).flatMap((id) => {
    const d = docs.find((x) => x.id === id);
    if (!d) return [];
    const conNo = d.status === 'approved' ? conNoCua(d) : 0;
    const tien = Math.min(rest, conNo); rest -= tien;
    const c = Math.min(ck, Math.max(0, conNo - tien)); ck -= c;
    const hd = d.invoices?.length ? d.invoices[0] : d.invoice;
    return [{
      id: d.id, kind: d.kind, docNo: d.docNo, docDate: d.docDate, invoiceNo: hd?.no ?? '', invoiceDate: hd?.date ?? '', dueDate: d.dueDate ?? '', status: d.status,
      tongNo: Math.round(d.debt?.owed ?? 0), conNo, traLanNay: Math.round(tien), ckLanNay: Math.round(c), trongPhieu: true,
      phieuKhac: docs.filter((p) => p.kind === 'payment' && p.id !== v.id && p.status !== 'cancelled' && (p.refIds ?? []).includes(d.id)).map((p) => ({ id: p.id, docNo: p.docNo, status: p.status })),
    }];
  });
}

export function BangChungTuTra({ v, docs, hienTk, readOnly, onBo, onMo }: {
  v: PDoc; docs: StoredDoc[]; hienTk: boolean; readOnly: boolean;
  onBo: (id: string) => void; onMo: (d: StoredDoc) => void;
}) {
  const daGhi = v.status === 'approved' && !v.id.startsWith('new-');
  const q = useQuery({ queryKey: ['mua-hang', 'tra-tien', v.id], enabled: daGhi, queryFn: () => api.get<{ rows: Dong[] }>(`/api/v1/purchase/tra-tien/${v.id}`) });
  const rows = daGhi ? q.data?.rows ?? [] : dongNhap(v, docs);
  const tong = (k: 'tongNo' | 'conNo' | 'traLanNay' | 'ckLanNay') => rows.reduce((s, r) => s + r[k], 0);
  const coCk = rows.some((r) => r.ckLanNay > 0) || (v.ckttAmount ?? 0) > 0;
  const traThem = Math.max(0, (v.amount ?? 0) - tong('traLanNay'));
  const ghiChu = (r: Dong): { chu: string; xau: boolean } | null => {
    if (!daGhi && r.status !== 'approved') return { chu: 'Chứng từ chưa ghi sổ — chưa có công nợ', xau: true };
    const khacGhi = r.phieuKhac.filter((p) => p.status === 'approved').map((p) => p.docNo);
    const khacNhap = r.phieuKhac.filter((p) => p.status !== 'approved').map((p) => p.docNo);
    if (!daGhi && r.conNo <= 0) return { chu: `Đã trả hết${khacGhi.length ? ` (${khacGhi.join(', ')})` : ''} — bỏ khỏi phiếu`, xau: true };
    if (khacNhap.length) return { chu: `Phiếu nháp khác cũng trả: ${khacNhap.join(', ')}`, xau: !daGhi };
    if (khacGhi.length) return { chu: `Đã trả thêm ở ${khacGhi.join(', ')}`, xau: false };
    return null;
  };
  const cot = 9 + (coCk ? 1 : 0) + (hienTk ? 2 : 0) + (readOnly ? 0 : 1);
  return (
    <div className="ctt">
      {/* vf-ngoai-le: bảng nhập trong phiếu — ô số trả sửa tại chỗ từng chứng từ, cột chiết khấu / TK bật tắt theo phiếu, chờ lưới nhập chung (VFER-005) (đóng góp) */}
      <table className="mh-mini cp-bang">
        <thead><tr>
          <th>Ngày chứng từ</th><th>Số chứng từ</th><th>Ngày hoá đơn</th><th>Số hoá đơn</th><th>Hạn thanh toán</th>
          <th className="num" title="Tổng phải trả NCC của chứng từ (công nợ TK 331)">Tổng nợ</th>
          <th className="num" title={daGhi ? 'Còn nợ sau mọi lần trả (gồm phiếu này)' : 'Còn nợ hiện tại theo sổ công nợ (chưa tính phiếu này)'}>Số còn nợ</th>
          <th className="num" title={daGhi ? 'Số phiếu này đã trừ vào nợ của chứng từ' : 'Số phiếu này sẽ trừ khi ghi sổ (chia theo thứ tự chứng từ)'}>Số trả</th>
          {coCk && <th className="num" title="Chiết khấu thanh toán được hưởng, ghi giảm nợ">Chiết khấu</th>}
          {hienTk && <th title="TK ghi Nợ — TK công nợ của chứng từ mua">TK Nợ</th>}
          {hienTk && <th title="TK ghi Có — tài khoản tiền của phiếu trả">TK Có</th>}
          <th>Ghi chú</th>
          {!readOnly && <th style={{ width: 30 }} />}
        </tr></thead>
        <tbody>
          {daGhi && q.isLoading && <tr><td colSpan={cot} className="muted">Đang lấy chứng từ đã trả…</td></tr>}
          {rows.map((r) => {
            const d = docs.find((x) => x.id === r.id);
            const g = ghiChu(r);
            return (
              <tr key={r.id} className={g?.xau ? 'mh-row-bad' : ''}>
                <td>{dmy(r.docDate)}</td>
                <td>{d ? <button type="button" className="btn btn-sm ct-link mono" data-view-ok title="Mở chứng từ mua" onClick={() => onMo(d)}>{r.docNo}</button> : <span className="mono">{r.docNo}</span>}</td>
                <td>{r.invoiceDate ? dmy(r.invoiceDate) : ''}</td><td className="mono">{r.invoiceNo}</td><td>{r.dueDate ? dmy(r.dueDate) : ''}</td>
                <td className="num">{vnd(r.tongNo)}</td><td className="num">{vnd(r.conNo)}</td><td className="num"><b>{vnd(r.traLanNay)}</b></td>
                {coCk && <td className="num">{r.ckLanNay ? vnd(r.ckLanNay) : ''}</td>}
                {hienTk && <td className="mono">{tkPhaiTra(d)}</td>}
                {hienTk && <td className="mono">{tkTien(v)}</td>}
                <td className={g?.xau ? 'mh-bad' : 'muted'}>{g?.chu ?? (r.trongPhieu ? '' : 'Trừ theo hạn sớm trước')}</td>
                {!readOnly && <td><button type="button" className="btn btn-xs" title="Bỏ chứng từ này khỏi phiếu trả" onClick={() => onBo(r.id)}>×</button></td>}
              </tr>
            );
          })}
          {!daGhi && traThem > 0.5 && (
            <tr><td colSpan={7} className="muted">{rows.length ? 'Phần còn lại — trừ vào nợ khác của NCC theo hạn sớm trước' : 'Chưa chọn chứng từ — trừ vào nợ của NCC theo hạn sớm trước'}</td>
              <td className="num"><b>{vnd(traThem)}</b></td>{coCk && <td />}{hienTk && <td className="mono">{ACC.payable}</td>}{hienTk && <td className="mono">{tkTien(v)}</td>}
              <td className={rows.length ? 'mh-bad' : 'muted'}>{rows.length ? 'Số trả lớn hơn số còn nợ — phần dư thành trả trước cho NCC' : ''}</td>{!readOnly && <td />}</tr>
          )}
          {!rows.length && !(daGhi && q.isLoading) && !(traThem > 0.5) && <tr><td colSpan={cot}><KhongDuLieu chu="Chưa chọn chứng từ mua để trả — chọn ở ô Trả cho phiếu nhập" /></td></tr>}
        </tbody>
        {rows.length > 0 && <tfoot><tr>
          <td colSpan={5}>Cộng {rows.length} chứng từ</td>
          <td className="num">{vnd(tong('tongNo'))}</td><td className="num">{vnd(tong('conNo'))}</td><td className="num">{vnd(tong('traLanNay') + (daGhi ? 0 : traThem))}</td>
          {coCk && <td className="num">{vnd(tong('ckLanNay'))}</td>}{hienTk && <td colSpan={2} />}<td />{!readOnly && <td />}
        </tr></tfoot>}
      </table>
    </div>
  );
}
