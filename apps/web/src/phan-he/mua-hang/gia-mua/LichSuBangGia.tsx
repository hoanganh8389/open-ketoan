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
import { BangNho } from '@/components/khung';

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
          <div className="lsbg-ds">
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={ds.ban} rowKey={(b) => String(b.version)} rowClassName={(b) => (b.version === chon ? 'chon' : '')} onRowClick={(b) => setChon(b.version)} columns={[
            { key: 'version', header: 'Bản', render: (b) => <><b>{b.version}</b>{b.version === ds.dau?.banHienTai && <span className="badge badge-ok" style={{ marginLeft: 4 }}>hiện hành</span>}</> },
            { key: 'luc', header: 'Lúc', value: (b) => luc(b.luc) },
            { key: 'nguoi', header: 'Người đổi' },
            { key: 'soDong', header: <span title="Số dòng giá của bảng ở bản này">Dòng</span>, title: 'Dòng', className: 'num' },
            { key: 'doi', header: <span title="So với bản trước">Thay đổi</span>, title: 'Thay đổi', value: (b) => [b.them && `+${b.them} thêm`, b.doi && `${b.doi} đổi`, b.bo && `−${b.bo} bỏ`].filter(Boolean).join(' · ') || '—' },
          ]} />
          </div>
          <div style={{ minWidth: 0 }}>
            {ct.isLoading ? <Loading /> : ct.error ? <ErrorBox error={errorText(ct.error)} /> : ct.data && <>
              <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 6 }}>
                <b>Bản {ct.data.version}</b><span className="muted">· {luc(ct.data.luc)} · {ct.data.nguoi}</span>
                <span style={{ flex: 1 }} />
                <label className="checkbox" style={{ fontSize: 12 }}><input type="checkbox" checked={toanBo} onChange={(e) => setToanBo(e.target.checked)} /> Xem toàn bộ bảng giá ở bản này</label>
              </div>
              <div className="hd-cuon-ngang">
                {toanBo
                  ? <BangNho rows={ct.data.dong} rowKey={(_d, i) => String(i)} rowClassName={(d) => (d.isActive === false ? 'muted' : '')} emptyText="Bảng giá rỗng ở bản này." columns={[
                    { key: 'sku', header: 'Mã hàng', className: 'mono' },
                    { key: 'ten', header: 'Tên hàng', value: (d) => ten.get(d.sku) ?? '' },
                    { key: 'unit', header: 'ĐVT' },
                    { key: 'branchCode', header: 'Đơn vị khai', value: (d) => d.branchCode || 'Công ty' },
                    { key: 'validFrom', header: 'Hiệu lực', value: (d) => `${d.validFrom ? dmy(d.validFrom) : '…'} → ${d.validTo ? dmy(d.validTo) : '…'}` },
                    { key: 'gia', header: 'Giá', className: 'num', render: (d) => gia(d) },
                    { key: 'taxCode', header: 'Thuế', value: (d) => d.taxCode ?? '' },
                    { key: 'note', header: 'Ghi chú', value: (d) => [d.note, d.isActive === false && 'ngừng áp dụng'].filter(Boolean).join(' · ') },
                  ]} />
                  : <BangNho rows={ct.data.doi} rowKey={(_d, i) => String(i)} emptyText="Không có dòng đổi." columns={[
                    { key: 'kieu', header: '', value: (d) => KIEU[d.kieu][0], render: (d) => <span className={`badge ${KIEU[d.kieu][1]}`}>{KIEU[d.kieu][0]}</span> },
                    { key: 'sku', header: 'Mã hàng', className: 'mono' },
                    { key: 'ten', header: 'Tên hàng', value: (d) => ten.get(d.sku) ?? '' },
                    { key: 'unit', header: 'ĐVT' },
                    { key: 'branchCode', header: 'Đơn vị khai', value: (d) => d.branchCode || 'Công ty' },
                    { key: 'validFrom', header: 'Hiệu lực từ', value: (d) => (d.validFrom ? dmy(d.validFrom) : '—') },
                    { key: 'truoc', header: 'Giá trước', className: 'num', render: (d) => (d.kieu === 'them' ? '' : gia(d.truoc)) },
                    { key: 'sau', header: 'Giá sau', className: 'num', render: (d) => (d.kieu === 'bo' ? '' : gia(d.sau)) },
                    { key: 'doiGi', header: 'Đổi gì', value: (d) => (d.kieu === 'doi' ? d.truong.map((f) => NHAN_TRUONG[f] ?? f).join(', ') : d.kieu === 'them' ? 'dòng mới' : 'xoá dòng') },
                  ]} />}
              </div>
            </>}
          </div>
        </div>
      </div>
    </Modal>
  );
}
