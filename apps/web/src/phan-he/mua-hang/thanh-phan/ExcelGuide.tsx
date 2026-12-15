/**
 * Hướng dẫn cột cho mọi chức năng NHẬP EXCEL của phân hệ Mua hàng: bảng các cột (bắt buộc hay không, tên khác được chấp nhận,
 * ví dụ, ý nghĩa) + nút "Tải file mẫu" (đúng tiêu đề, có dòng ví dụ). Phần mềm nhận cột theo TÊN TIÊU ĐỀ, thứ tự cột tuỳ ý.
 */
import { useState } from 'react';
import { ChevronDown, ChevronRight, FileDown } from 'lucide-react';
import { BangNho } from '@/components/khung';

export interface GuideColumn { name: string; required?: boolean; aliases?: string; example: string | number; note: string }

// [2026-11-25 kiennt] NT-MH-006 — tuỳ chọn `mau`: tệp mẫu có sẵn dòng dữ liệu (vd mọi mặt hàng) thay dòng ví dụ (đóng góp)
export function ExcelGuide({ columns, file, sheet = 'Mau', defaultOpen = true, mau }: { columns: GuideColumn[]; file: string; sheet?: string; defaultOpen?: boolean; mau?: () => Promise<(string | number)[][]> }) {
  const [open, setOpen] = useState(defaultOpen);
  const [busy, setBusy] = useState(false);
  const template = async () => {
    setBusy(true);
    try {
      const XLSX = await import('@/lib/excelChuan').then((m) => m.xlsxChuan()); // [2026-11-11 Nguyễn Văn Thủy] xuất Excel định dạng chuẩn (đóng góp)
      const body = mau ? await mau() : [columns.map((c) => c.example)];
      const ws = XLSX.utils.aoa_to_sheet([columns.map((c) => c.name), ...body]);
      // [2026-11-25 kiennt] NT-MH-006 — dòng 1 luôn là tiêu đề cột (không để bộ định dạng tự đoán: tiêu đề "08001" trông như số,
      // dòng hàng toàn chữ bị nhận nhầm là tiêu đề); độ rộng cột theo nội dung (tên hàng dài không bị xuống dòng) (đóng góp)
      ws.headerRows = [0];
      ws['!cols'] = columns.map((c, i) => ({ wch: Math.min(60, Math.max(12, c.name.length + 4, ...body.map((r) => String(r[i] ?? '').length + 2))) }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, sheet);
      XLSX.writeFile(wb, file);
    } catch (e) {
      window.alert(`Không tạo được tệp mẫu: ${e instanceof Error ? e.message : String(e)}`);
    } finally { setBusy(false); }
  };
  return (
    <div className="mh-guide-box">
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <button type="button" className="btn btn-xs btn-ghost" onClick={() => setOpen((x) => !x)}>{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />} Hướng dẫn các cột ({columns.filter((c) => c.required).length} bắt buộc, {columns.length} cột)</button>
        <button type="button" className="btn btn-xs" disabled={busy} onClick={() => void template()}><FileDown size={13} /> {busy ? 'Đang tạo…' : 'Tải file mẫu'}</button>
        <span className="muted" style={{ fontSize: 12 }}>Phần mềm nhận cột theo tên tiêu đề (không phân biệt hoa thường, có dấu / không dấu), thứ tự cột tuỳ ý, cột khác bỏ qua.</span>
      </div>
      {open && (
        <div style={{ marginTop: 6 }}>
        {/* // [2026-12-14 05:45 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={columns} rowKey={(c) => c.name} columns={[
          { key: 'name', header: 'Cột', render: (c) => <b>{c.name}</b> },
          { key: 'required', header: 'Bắt buộc', value: (c) => (c.required ? 'bắt buộc' : 'không'), render: (c) => (c.required ? <span className="badge badge-bad">bắt buộc</span> : <span className="muted">không</span>) },
          { key: 'aliases', header: 'Tên khác được nhận', className: 'muted', render: (c) => <span style={{ fontSize: 12 }}>{c.aliases ?? ''}</span> },
          { key: 'example', header: 'Ví dụ', className: 'mono', value: (c) => String(c.example), render: (c) => String(c.example) },
          { key: 'note', header: 'Ý nghĩa', render: (c) => <span style={{ fontSize: 12.5 }}>{c.note}</span> },
        ]} />
        </div>
      )}
    </div>
  );
}
