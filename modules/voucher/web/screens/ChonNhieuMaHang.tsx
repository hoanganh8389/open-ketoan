// [2026-12-14 08:40 AM khanhtd] NGHIEM-THU — BH21: ô mã hàng của đợt voucher tìm như form khuyến mại BH18 — mỗi mã một ô ItemPicker
//   (gõ mã / tên, danh sách gợi ý ĐVT · tồn như phiếu bán), thêm / xoá dòng; giá trị gửi vẫn là chuỗi mã cách dấu phẩy, API không đổi (đóng góp)
/**
 * Chọn nhiều mã hàng bằng ô chọn mặt hàng chung của Core (`ItemPicker`, một mã một ô) — không dựng bộ tìm riêng.
 * `value`: mã cách nhau dấu phẩy / chấm phẩy / dấu cách (như ô gõ tay trước đây). Dán "A, B, C" vào một ô thì tách thành nhiều dòng.
 */
import { useRef, useState } from 'react';
import { Field, ItemPicker, useApi, useQuery } from '@ketoan/ui-kit';

export const tachMa = (s: string) => s.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
/** Giá trị gửi đi từ các dòng: bỏ dòng trống, bỏ mã trùng, giữ thứ tự, nối ", ". */
export const chuoiMa = (rows: string[]) => [...new Set(rows.flatMap(tachMa))].join(', ');
/** Đặt chữ chọn / dán vào dòng i: một mã thì thay dòng đó; nhiều mã thì dòng i giữ mã đầu, các mã sau chèn ngay dưới; trống thì để dòng trống. */
export const ganMaVaoDong = (rows: string[], i: number, v: string) => { const ds = tachMa(v); return [...rows.slice(0, i), ...(ds.length ? ds : ['']), ...rows.slice(i + 1)]; };

/** Tên, ĐVT của các mã đang chọn (một lần tra cho cả ô; cùng khoá bộ đệm với useMaLa). */
function useHangCuaMa(value: string) {
  const api = useApi();
  const codes = [...new Set(tachMa(value))].sort();
  const q = useQuery({ queryKey: ['voucher', 'sp', codes.join(',')], enabled: codes.length > 0, staleTime: 60_000,
    queryFn: () => api.get<{ sku: string; name: string; unit?: string }[]>('/api/v1/products', { skus: codes.join(','), pageSize: 1000 }) });
  return { codes, data: q.data };
}
/**
 * Mã không có trong danh mục (gõ tay rồi rời ô — ItemPicker không khoá theo danh sách): tra `/api/v1/products?skus=` như màn tích điểm BH19.
 * Trả `null` khi đang tra / chưa có mã; máy chủ vẫn chặn khi Ghi ("Mã hàng không có trong danh mục").
 */
export function useMaLa(value: string): string[] | null {
  const { codes, data } = useHangCuaMa(value);
  if (!codes.length) return [];
  if (!data) return null;
  const co = new Set(data.map((x) => x.sku));
  return codes.filter((c) => !co.has(c));
}

// [2026-12-14 09:20 AM khanhtd] NGHIEM-THU — BH21: mã hàng gõ tay không có trong danh mục báo ở Trợ lý trước khi Ghi (máy chủ vẫn chặn) (đóng góp)
/** Dòng nhắc cho Trợ lý Kiểm tra của form đợt voucher: mã áp dụng (loại lần mua sau) / mã điều kiện (phát tự động) không có trong danh mục. */
export function useCanhBaoMaHang(f: { kind: string; skus: string; issueMode: string; autoSkus: string }): string[] {
  const apDung = useMaLa(f.kind === 'next_purchase' ? f.skus : '') ?? [];
  const dieuKien = useMaLa(f.issueMode === 'auto' ? f.autoSkus : '') ?? [];
  return [
    ...(apDung.length ? [`Mã hàng áp dụng không có trong danh mục: ${apDung.join(', ')} — chọn lại từ danh sách gợi ý`] : []),
    ...(dieuKien.length ? [`Điều kiện mã hàng mua không có trong danh mục: ${dieuKien.join(', ')} — chọn lại từ danh sách gợi ý`] : []),
  ];
}

/** Ô "mã hàng" của form đợt voucher: trải hết bề ngang lưới FormGrid, nhãn + gợi ý cách dùng, bên trong là ChonNhieuMaHang. */
export function OMaHangDot({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div style={{ gridColumn: '1 / -1' }}>
      <Field label={label} hint="Gõ mã / tên hàng để tìm; dán nhiều mã cách dấu phẩy thì tự tách dòng">
        <ChonNhieuMaHang value={value} onChange={onChange} />
      </Field>
    </div>
  );
}

export function ChonNhieuMaHang({ value, onChange, disabled, themLabel = '+ Thêm mã hàng' }: {
  value: string; onChange: (v: string) => void; disabled?: boolean; themLabel?: string;
}) {
  const [rows, setRowsState] = useState<string[]>(() => { const c = tachMa(value); return c.length ? c : ['']; });
  // ItemPicker có thể gọi onChange hai lần liền (rời ô rồi chọn dòng) trước khi vẽ lại: luôn sửa trên bản dòng mới nhất, không bản trong closure.
  const rowsRef = useRef(rows);
  const sent = useRef(chuoiMa(rows));
  const doi = (next: string[]) => {
    const r = next.length ? next : [''];
    rowsRef.current = r;
    setRowsState(r);
    const v = chuoiMa(r);
    if (v !== sent.current) { sent.current = v; onChange(v); }
  };
  // Dán / gõ nhiều mã vào một ô: dòng đó giữ mã đầu, các mã sau thành dòng mới ngay dưới.
  const datDong = (i: number, v: string) => doi(ganMaVaoDong(rowsRef.current, i, v));
  const trung = (c: string, i: number) => Boolean(c) && rows.findIndex((x) => x.trim() === c.trim()) !== i;
  const la = new Set(useMaLa(value) ?? []);
  const hang = useHangCuaMa(value).data;
  const tenCua = (c: string) => hang?.find((x) => x.sku === c.trim());
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {rows.map((c, i) => (
        <div key={i} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <span className="muted" style={{ width: 22, textAlign: 'right', fontSize: 12 }}>{i + 1}</span>
          {/* Dán danh sách (≥ 2 mã) thì tách dòng ngay — không để chữ dán vào ô tìm (Tab / Enter của ItemPicker sẽ lấy dòng gợi ý đầu, mất danh sách). */}
          <div style={{ width: 240, flex: 'none' }} onPasteCapture={(e) => {
            const t = e.clipboardData.getData('text');
            if (tachMa(t).length < 2) return;
            e.preventDefault();
            datDong(i, t);
          }}>
            <ItemPicker value={c} onChange={(v) => datDong(i, v)} placeholder="Mã / tên hàng…" disabled={disabled} />
          </div>
          <span className="muted" style={{ flex: 1, minWidth: 0, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            title={tenCua(c)?.name}>{tenCua(c) ? `${tenCua(c)!.name}${tenCua(c)!.unit ? ` · ${tenCua(c)!.unit}` : ''}` : ''}</span>
          {trung(c, i) && <span className="badge badge-warn" title="Mã đã có ở dòng trên — khi ghi chỉ tính một lần">Trùng</span>}
          {la.has(c.trim()) && <span className="badge badge-bad" title="Mã không có trong danh mục mặt hàng — chọn lại từ danh sách gợi ý">Không có trong danh mục</span>}
          {!disabled && (
            <button type="button" className="btn btn-xs" title="Xoá dòng" aria-label={`Xoá mã hàng dòng ${i + 1}`}
              onClick={() => doi(rowsRef.current.filter((_, k) => k !== i))}>×</button>
          )}
        </div>
      ))}
      {!disabled && (
        <div><button type="button" className="btn btn-xs" onClick={() => { const r = [...rowsRef.current, '']; rowsRef.current = r; setRowsState(r); }}>{themLabel}</button></div>
      )}
    </div>
  );
}
