// [2026-12-02 07:30 PM Nguyễn Văn Thủy] HD — tài liệu 33: LỊCH SỬ BẢNG GIÁ MUA — bảng giá là chứng từ có phiên bản (sổ chứng từ pricing.price_list);
// mỗi lần giá đổi là một bản, chỉ thêm. Xem các bản, dòng đổi của từng bản (giá trước → sau), toàn bộ bảng giá ở một bản (đóng góp)
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { GoiY } from '@/components/GoiY';
import { api, errorText } from '@/lib/api';
import { price as donGia } from '@/lib/format';
import { P, purchaseApi } from '../du-lieu';
import { dmy } from '../chung';

interface DongBan { sku: string; unit: string; branchCode?: string; validFrom?: string; validTo?: string; price?: number | string | null; priceIncludesVat?: boolean; taxCode?: string; nccSku?: string; nccName?: string; isActive?: boolean; note?: string }
interface DongDoi { kieu: 'them' | 'bo' | 'doi'; sku: string; unit: string; branchCode: string; validFrom: string; truoc: DongBan | null; sau: DongBan | null; truong: string[] }
interface Ban { version: number; luc: string; nguoi: string; soDong: number; them: number; bo: number; doi: number }
interface DsBan { ref: string; dau: { so: string; ten: string; trangThai: string; banHienTai: number } | null; ban: Ban[] }
interface ChiTiet { version: number; luc: string; nguoi: string; dong: DongBan[]; doi: DongDoi[] }

const NHAN_TRUONG: Record<string, string> = { price: 'giá', priceIncludesVat: 'cách ghi giá', taxCode: 'thuế suất', validTo: 'hiệu lực đến', isActive: 'áp dụng', isDefaultUnit: 'ĐVT đặt hàng', nccSku: 'mã bên NCC', nccName: 'tên bên NCC', warnPct: 'ngưỡng cảnh báo', note: 'ghi chú', unit: 'ĐVT' };
const KIEU: Record<DongDoi['kieu'], [string, string]> = { them: ['Thêm', 'badge-ok'], bo: ['Bỏ', 'badge-bad'], doi: ['Đổi', 'badge-info'] };
const gia = (d: DongBan | null) => (d?.price === null || d?.price === undefined || d.price === '' ? '—' : `${donGia(Number(d.price))}${d.priceIncludesVat ? ' (gồm thuế)' : ''}`);
const luc = (s: string) => new Date(s).toLocaleString('vi-VN', { hour12: false });

/** Nút mở lịch sử bảng giá của NCC × hợp đồng ('' = giá ngoài hợp đồng). */
export function NutLichSuBangGia({ partnerCode, contractCode = '' }: { partnerCode: string; contractCode?: string }) {
  const [mo, setMo] = useState(false);
  const q = useQuery({ queryKey: ['mua-hang', 'price-list-versions', partnerCode, contractCode], queryFn: () => api.get<DsBan>(`${P}/price-lists/versions`, { partnerCode, ...(contractCode ? { contractCode } : {}) }) });
  const n = q.data?.dau?.banHienTai ?? 0;
  return (
    <>
      <button type="button" className="btn btn-sm" disabled={!n} title={n ? `Bảng giá ${contractCode ? `theo hợp đồng ${contractCode}` : 'ngoài hợp đồng'} đang ở bản ${n} — mỗi lần giá đổi là một bản, xem ai đổi, lúc nào, đổi gì` : 'Chưa có giá mua nào'} onClick={() => setMo(true)}>
        <History size={13} /> Lịch sử bảng giá{n ? ` · bản ${n}` : ''}</button>
      {mo && q.data && <LichSuBangGia ds={q.data} partnerCode={partnerCode} contractCode={contractCode} onClose={() => setMo(false)} />}
    </>
  );
}

function LichSuBangGia({ ds, partnerCode, contractCode, onClose }: { ds: DsBan; partnerCode: string; contractCode: string; onClose: () => void }) {
  const [chon, setChon] = useState(ds.ban[0]?.version ?? 0);
  const [toanBo, setToanBo] = useState(false);
  const ct = useQuery({ queryKey: ['mua-hang', 'price-list-version', partnerCode, contractCode, chon], enabled: chon > 0,
    queryFn: () => api.get<ChiTiet>(`${P}/price-lists/version`, { partnerCode, ...(contractCode ? { contractCode } : {}), version: chon }) });
  useEffect(() => setToanBo(false), [chon]);
  const skus = [...new Set((ct.data?.dong ?? []).map((d) => d.sku).concat((ct.data?.doi ?? []).map((d) => d.sku)))];
  const sp = useQuery({ queryKey: ['mua-hang', 'lookup', skus.join(',')], enabled: skus.length > 0, staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(skus) });
  const ten = new Map((sp.data ?? []).map((p) => [p.sku, p.name]));
  return (
    <Modal wide title={`Lịch sử bảng giá mua — ${contractCode ? `hợp đồng ${contractCode}` : `${partnerCode}, ngoài hợp đồng`}`} helpKey="bang-gia-mua-lich-su" onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        <GoiY style={{ marginBottom: 8 }}>Bảng giá là chứng từ có phiên bản: mỗi lần giá đổi (thêm, sửa, xoá dòng, nhập Excel, đưa giá vào hợp đồng) là một bản mới, bản cũ giữ nguyên để tra lại. Phiếu đã lập giữ đơn giá riêng, không đổi theo.</GoiY>
        <div className="lsbg">
          <table className="mh-mini lsbg-ds">
            <thead><tr><th>Bản</th><th>Lúc</th><th>Người đổi</th><th className="num" title="Số dòng giá của bảng ở bản này">Dòng</th><th title="So với bản trước">Thay đổi</th></tr></thead>
            <tbody>{ds.ban.map((b) => (
              <tr key={b.version} className={b.version === chon ? 'chon' : ''} style={{ cursor: 'pointer' }} onClick={() => setChon(b.version)}>
                <td><b>{b.version}</b>{b.version === ds.dau?.banHienTai && <span className="badge badge-ok" style={{ marginLeft: 4 }}>hiện hành</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{luc(b.luc)}</td><td>{b.nguoi}</td><td className="num">{b.soDong}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{[b.them && `+${b.them} thêm`, b.doi && `${b.doi} đổi`, b.bo && `−${b.bo} bỏ`].filter(Boolean).join(' · ') || '—'}</td>
              </tr>))}</tbody>
          </table>
          <div style={{ minWidth: 0 }}>
            {ct.isLoading ? <Loading /> : ct.error ? <ErrorBox error={errorText(ct.error)} /> : ct.data && <>
              <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 6 }}>
                <b>Bản {ct.data.version}</b><span className="muted">· {luc(ct.data.luc)} · {ct.data.nguoi}</span>
                <span style={{ flex: 1 }} />
                <label className="checkbox" style={{ fontSize: 12 }}><input type="checkbox" checked={toanBo} onChange={(e) => setToanBo(e.target.checked)} /> Xem toàn bộ bảng giá ở bản này</label>
              </div>
              <div className="hd-cuon-ngang">
                {toanBo
                  ? <table className="mh-mini"><thead><tr><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th><th>Đơn vị khai</th><th>Hiệu lực</th><th className="num">Giá</th><th>Thuế</th><th>Ghi chú</th></tr></thead>
                    <tbody>{ct.data.dong.map((d, i) => <tr key={i} className={d.isActive === false ? 'muted' : ''}><td className="mono">{d.sku}</td><td>{ten.get(d.sku) ?? ''}</td><td>{d.unit}</td><td>{d.branchCode || 'Công ty'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{d.validFrom ? dmy(d.validFrom) : '…'} → {d.validTo ? dmy(d.validTo) : '…'}</td><td className="num">{gia(d)}</td><td>{d.taxCode ?? ''}</td><td>{[d.note, d.isActive === false && 'ngừng áp dụng'].filter(Boolean).join(' · ')}</td></tr>)}
                      {!ct.data.dong.length && <tr><td colSpan={8} className="muted">Bảng giá rỗng ở bản này.</td></tr>}</tbody></table>
                  : <table className="mh-mini"><thead><tr><th /><th>Mã hàng</th><th>Tên hàng</th><th>ĐVT</th><th>Đơn vị khai</th><th>Hiệu lực từ</th><th className="num">Giá trước</th><th className="num">Giá sau</th><th>Đổi gì</th></tr></thead>
                    <tbody>{ct.data.doi.map((d, i) => <tr key={i}>
                      <td><span className={`badge ${KIEU[d.kieu][1]}`}>{KIEU[d.kieu][0]}</span></td><td className="mono">{d.sku}</td><td>{ten.get(d.sku) ?? ''}</td><td>{d.unit}</td><td>{d.branchCode || 'Công ty'}</td>
                      <td>{d.validFrom ? dmy(d.validFrom) : '—'}</td><td className="num">{d.kieu === 'them' ? '' : gia(d.truoc)}</td><td className="num">{d.kieu === 'bo' ? '' : gia(d.sau)}</td>
                      <td>{d.kieu === 'doi' ? d.truong.map((f) => NHAN_TRUONG[f] ?? f).join(', ') : d.kieu === 'them' ? 'dòng mới' : 'xoá dòng'}</td></tr>)}
                      {!ct.data.doi.length && <tr><td colSpan={9} className="muted">Không có dòng đổi.</td></tr>}</tbody></table>}
              </div>
            </>}
          </div>
        </div>
      </div>
    </Modal>
  );
}
