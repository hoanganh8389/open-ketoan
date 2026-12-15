// [2026-11-28 Võ Hoàng] NGHIEM-THU — NT-BH-052: ACC51 / ACC54 hiện tiền vào / ra từ chứng từ bán, trả hàng, thu tiền khách… (đóng góp)
// [2026-11-30 04:35 PM khanhtd] NGHIEM-THU — NT-QUY-002: một dòng = chứng từ × chi nhánh × tài khoản tiền (khoá key), cột ngày ghi sổ + ngày chứng từ, chiều tiền (direction) cho bốn màn /nghiep-vu/phieu-*, nhãn chứng từ lỗi định khoản (đóng góp)
/**
 * Khung "Tiền từ chứng từ khác" dưới danh sách phiếu thu chi (ACC51) / tiền gửi (ACC54): đơn bán máy POS, phiếu bán BH10, phiếu trả,
 * thu tiền khách, chi trả NCC… ghi tiền ngay trong bút toán của chính chứng từ (không có phiếu thu / báo có riêng) — đọc từ sổ cái
 * qua GET /api/v1/cash-movements (số ròng theo chứng từ: dương = thu, âm = chi). Chỉ xem: bấm đúp mở chứng từ gốc.
 * Gắn ở pages.tsx dưới màn ACC51 / ACC54 (không sửa CashVouchersPage — tệp thuộc dòng giữ chỗ khác): có khoảng ngày + chi nhánh riêng,
 * mặc định theo kỳ đang nhớ (cùng kỳ danh sách phiếu mở ra).
 */
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Hoi, Loading } from '@/components/ui';
import { DocumentDetail } from '@/features/documents/DocumentDetail';
import { DateRange } from '@/components/filters';
// [2026-12-14 11:55 PM Võ Hoàng] PHASE-047 S047-30 — lọc chi nhánh bằng ScopeSelector của lõi (cây chi nhánh, chỉ Áp dụng mới lọc), cùng nghĩa giá trị với BranchSelect (đóng góp)
import { ChonPhamVi } from '@/components/khung';
import { periodFrom, today } from '@/lib/format';

export interface CashMovement {
  key: string; id: string; postingDate: string; status: string; docType: string; docNo: string; docDate: string; branchCode: string; branchName: string; partnerCode: string | null;
  partnerName: string | null; description: string | null; sourceSystem: string | null; accounts: string; thu: number; chi: number;
}

export const LOAI: Record<string, string> = {
  sale: 'Bán hàng', sale_return: 'Hàng bán trả lại', customer_payment: 'Thu tiền khách', supplier_payment: 'Trả tiền NCC', purchase: 'Mua hàng',
  purchase_return: 'Trả lại hàng mua', cash_transfer: 'Chuyển tiền', manual: 'Phiếu kế toán', stock_adjustment: 'Điều chỉnh kho',
  opening: 'Số dư đầu', manual_journal: 'Phiếu kế toán (module)', receipt: 'Phiếu thu', payment: 'Phiếu chi', bank_receipt: 'Thu tiền gửi', bank_payment: 'Uỷ nhiệm chi',
};

/** direction: in = chỉ tiền vào (phiếu thu / báo có), out = chỉ tiền ra (phiếu chi / báo nợ), all = cả hai (màn thu chi chung). */
export function TienTuChungTu({ kind, direction = 'all' }: { kind: 'cash' | 'bank'; direction?: 'all' | 'in' | 'out' }) {
  const [from, setFrom] = useState(periodFrom());
  const [to, setTo] = useState(today());
  const [branchCodes, setBranchCodes] = useState('');
  const q = useQuery({
    queryKey: ['cash-movements', kind, direction, from, to, branchCodes],
    queryFn: () => api.get<CashMovement[]>('/api/v1/cash-movements', { kind, direction, from, to, ...(branchCodes ? { branchCodes } : {}) }),
    placeholderData: keepPreviousData,
  });
  const [mo, setMo] = useState<string | null>(null);
  const rows = q.data ?? [];
  const tk = kind === 'cash' ? '111' : '112';
  const columns: Column<CashMovement>[] = [
    { key: 'docType', header: 'Loại chứng từ', title: 'Loại chứng từ ghi tiền', width: 140, value: (r) => LOAI[r.docType] ?? r.docType },
    { key: 'postingDate', header: 'Ngày hạch toán', title: 'Ngày ghi sổ của dòng tiền — như Sổ quỹ ACC55 / Tiền gửi ACC56', type: 'date', width: 104 },
    { key: 'docDate', header: 'Ngày chứng từ', title: 'Ngày trên chứng từ gốc', type: 'date', width: 104 },
    { key: 'docNo', header: 'Số chứng từ', title: 'Số chứng từ gốc (bấm đúp để mở)', type: 'code', width: 150 },
    { key: 'description', header: 'Diễn giải', title: 'Diễn giải của chứng từ', width: 260 },
    { key: 'thu', header: kind === 'cash' ? 'Thu' : 'Tiền vào', title: `Tiền vào TK ${tk} (Nợ ròng)`, type: 'money', sum: true, width: 130 },
    { key: 'chi', header: kind === 'cash' ? 'Chi' : 'Tiền ra', title: `Tiền ra TK ${tk} (Có ròng)`, type: 'money', sum: true, width: 130 },
    { key: 'accounts', header: 'Tài khoản tiền', title: `Tài khoản ${tk}x của chứng từ`, type: 'code', width: 110 },
    { key: 'partnerCode', header: 'Đối tượng', title: 'Mã khách / NCC', type: 'code', width: 120 },
    { key: 'partnerName', header: 'Tên đối tượng', title: 'Tên khách / NCC', width: 200 },
    { key: 'branchCode', header: 'Chi nhánh', title: 'Chi nhánh của chứng từ', type: 'code', width: 100 },
    { key: 'status', header: 'Trạng thái', title: 'Chứng từ lỗi định khoản lại: sổ đang giữ bản đã ghi trước đó — mở chứng từ để sửa', width: 150, value: (r) => (r.status === 'error' ? 'Lỗi định khoản — sổ giữ bản cũ' : r.status === 'cancelled' ? 'Đã huỷ' : '') },
    { key: 'sourceSystem', header: 'Nguồn', title: 'Hệ thống lập chứng từ (máy bán, kế toán…)', width: 100, hidden: true },
  ];
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <div className="card-body" style={{ paddingBottom: 6 }}>
        {/* [2026-12-07 Nguyễn Văn Thủy] VD bước 7 — tiêu đề ngắn, giải thích vào dấu ? (đóng góp) */}
        <b>{direction === 'in' ? (kind === 'cash' ? 'Thu từ chứng từ khác' : 'Tiền vào từ chứng từ khác') : direction === 'out' ? (kind === 'cash' ? 'Chi từ chứng từ khác' : 'Tiền ra từ chứng từ khác') : kind === 'cash' ? 'Thu, chi từ chứng từ khác' : 'Tiền vào, ra từ chứng từ khác'}</b>
        <Hoi text={`Bán hàng, trả hàng, thu tiền khách… ghi tiền thẳng vào TK ${tk} trong bút toán của chính chứng từ (không có ${kind === 'cash' ? 'phiếu thu / chi' : 'giấy báo có / nợ'} riêng). Chỉ xem, đọc từ sổ cái; bấm đúp mở chứng từ.`} />
        <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <DateRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} />
          <div className="field"><label>Chi nhánh</label><ChonPhamVi value={branchCodes} onChange={setBranchCodes} /></div>
        </div>
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : (
        <DataGrid rows={rows} columns={columns} rowKey={(r) => r.key} storageKey={`tien-tu-chung-tu-${kind}-v2`} exportName={`tien-${kind}-tu-chung-tu-${from}-${to}`}
          maxHeight="320px" footerLabel="Cộng" emptyText="Không có chứng từ bán / trả / thu tiền khách ghi tiền trong khoảng này" onRowDoubleClick={(r) => setMo(r.id)} />
      )}
      {mo && <DocumentDetail id={mo} onClose={() => setMo(null)} />}
    </section>
  );
}
