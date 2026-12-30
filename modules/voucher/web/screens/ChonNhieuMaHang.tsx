// [2026-12-14 08:40 AM khanhtd] NGHIEM-THU — BH21: ô mã hàng của đợt voucher tìm như form khuyến mại BH18 — mỗi mã một ô ItemPicker
//   (gõ mã / tên, danh sách gợi ý ĐVT · tồn như phiếu bán), thêm / xoá dòng; giá trị gửi vẫn là chuỗi mã cách dấu phẩy, API không đổi (đóng góp)
/**
 * Chọn nhiều mã hàng bằng ô chọn mặt hàng chung của Core (`ItemPicker`, một mã một ô) — không dựng bộ tìm riêng.
 * `value`: mã cách nhau dấu phẩy / chấm phẩy / dấu cách (như ô gõ tay trước đây). Dán "A, B, C" vào một ô thì tách thành nhiều dòng;
 * Import Excel nhận cột mã từ Excel / tệp CSV như form khuyến mại BH18.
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
      <Field label={label} hint="Gõ mã / tên hàng để tìm, chọn trong danh sách; nhiều mã thì Import Excel">
        <ChonNhieuMaHang value={value} onChange={onChange} />
      </Field>
    </div>
  );
}

// [2026-12-14 10:05 AM khanhtd] NGHIEM-THU — BH21: ô mã hàng dựng theo đúng khuôn bảng BangDong của form khuyến mại BH18 — STT | Mã SKU | Tên sản phẩm,
//   × ẩn khi còn một dòng, "+ Thêm dòng", "Import Excel" (dán / tệp CSV, cột đầu là mã, dòng tiêu đề tự bỏ, thêm sau dòng đã có), đếm "N mã" (đóng góp)
export function ChonNhieuMaHang({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [rows, setRowsState] = useState<string[]>(() => { const c = tachMa(value); return c.length ? c : ['']; });
  const [dan, setDan] = useState<string | null>(null);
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
  const la = new Set(useMaLa(value) ?? []);
  const hang = useHangCuaMa(value);
  const soMa = rows.filter((x) => x.trim()).length;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ maxHeight: 420, overflow: 'auto', border: '1px solid var(--line, #dde3ea)', borderRadius: 6 }}>
        <table className="grid full" style={{ margin: 0 }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
            <tr><th style={{ width: 48 }} title="Số thứ tự">STT</th><th style={{ width: 220 }} title="Mã SKU">Mã SKU</th><th title="Tên sản phẩm">Tên sản phẩm</th><th style={{ width: 36 }} /></tr>
          </thead>
          <tbody>
            {rows.map((c, i) => (
              <tr key={i}>
                <td className="muted" style={{ textAlign: 'center' }}>{i + 1}</td>
                {/* Dán danh sách (≥ 2 mã) thì tách dòng ngay — không để chữ dán vào ô tìm (Tab / Enter của ItemPicker sẽ lấy dòng gợi ý đầu, mất danh sách). */}
                <td onPasteCapture={(e) => { const t = e.clipboardData.getData('text'); if (tachMa(t).length < 2) return; e.preventDefault(); datDong(i, t); }}>
                  <ItemPicker value={c} onChange={(v) => datDong(i, v)} placeholder="Mã / tên hàng…" disabled={disabled} />
                </td>
                <td><TenHang ma={c} hang={hang} la={la} trung={trungDong(rows, i)} /></td>
                <td>{rows.length > 1 && !disabled && <button type="button" className="btn btn-xs" title="Xoá dòng" aria-label={`Xoá mã hàng dòng ${i + 1}`} onClick={() => doi(rowsRef.current.filter((_, k) => k !== i))}>×</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!disabled && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={() => { const r = [...rowsRef.current, '']; rowsRef.current = r; setRowsState(r); }}>+ Thêm dòng</button>
          <button type="button" className="btn btn-sm" title="Dán từ Excel hoặc mở tệp CSV: Mã SKU" onClick={() => setDan('')}>Import Excel</button>
          <span className="muted" style={{ alignSelf: 'center' }}>{soMa} mã</span>
        </div>
      )}
      {dan !== null && <KhungImportExcel text={dan} onText={setDan} onBo={() => setDan(null)} onThem={(ds) => { doi(themTuExcel(rowsRef.current, ds)); setDan(null); }} />}
    </div>
  );
}

/** Dòng i trùng mã với một dòng phía trên (khi ghi chỉ tính một lần). */
export const trungDong = (rows: string[], i: number) => Boolean(rows[i]?.trim()) && rows.findIndex((x) => x.trim() === rows[i]!.trim()) !== i;

/** Ô "Tên sản phẩm" như BH18: tên theo danh mục, "…" khi đang tra, "Không có trong danh mục" khi mã lạ; thêm nhãn Trùng. */
function TenHang({ ma, hang, la, trung }: { ma: string; hang: { data?: { sku: string; name: string; unit?: string }[] }; la: Set<string>; trung: boolean }) {
  const k = ma.trim();
  if (!k) return null;
  const sp = hang.data?.find((x) => x.sku === k);
  const ten = sp ? `${sp.name}${sp.unit ? ` · ${sp.unit}` : ''}` : la.has(k) ? 'Không có trong danh mục' : '…';
  return (
    <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <span className={sp ? '' : 'muted'} style={{ fontSize: 12.5 }}>{ten}</span>
      {trung && <span className="badge badge-warn" title="Mã đã có ở dòng trên — khi ghi chỉ tính một lần">Trùng</span>}
    </span>
  );
}

/** Khung "Import Excel" như BH18: dán cột từ Excel hoặc mở tệp CSV — mỗi dòng một mã (cột đầu), dòng tiêu đề tự bỏ. */
function KhungImportExcel({ text, onText, onBo, onThem }: { text: string; onText: (t: string) => void; onBo: () => void; onThem: (codes: string[]) => void }) {
  const ds = docDanExcel(text);
  return (
    <div className="card card-body" style={{ display: 'grid', gap: 6 }}>
      <b>Import Excel</b>
      <span className="muted" title="Chép cột mã từ Excel rồi dán (hoặc mở tệp CSV) — mỗi dòng một mã, dòng tiêu đề tự bỏ; dòng dán thêm vào sau các dòng đã có">Cột: <b>Mã SKU</b></span>
      <input type="file" accept=".csv,.txt,.tsv" onChange={(e) => { const file = e.target.files?.[0]; if (file) void file.text().then(onText); }} />
      <textarea className="input" rows={6} value={text} onChange={(e) => onText(e.target.value)} placeholder={'900001\n900002'} />
      <div className="row" style={{ gap: 6 }}>
        <button type="button" className="btn btn-sm btn-primary" disabled={!ds.length} onClick={() => onThem(ds)}>Thêm {ds.length} dòng</button>
        <button type="button" className="btn btn-sm" onClick={onBo}>Bỏ</button>
      </div>
    </div>
  );
}

/** Đọc chữ dán từ Excel / tệp CSV như `parsePaste` của BH18: mỗi dòng một mục, cột cách tab / chấm phẩy, lấy cột đầu; dòng tiêu đề (Mã / SKU / STT) tự bỏ. */
export function docDanExcel(text: string): string[] {
  const out = String(text ?? '').split(/\r?\n/).map((r) => r.trim()).filter(Boolean).map((r) => r.split(/\t|;/).map((x) => x.trim()));
  if (out.length && out[0]![0] && /^(m[ãa]|sku|stt)/i.test(out[0]![0])) out.shift();
  return out.map((c) => c[0] ?? '').filter(Boolean);
}
/** Thêm mã nhập từ Excel vào sau các dòng đã có mã (bỏ dòng trống) — như applyPaste của BH18. */
export const themTuExcel = (rows: string[], codes: string[]) => [...rows.filter((x) => x.trim()), ...codes];
