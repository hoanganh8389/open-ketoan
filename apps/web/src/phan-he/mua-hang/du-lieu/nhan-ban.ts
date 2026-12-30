/**
 * NHÂN BẢN CHỨNG TỪ MUA — phiếu mới (nháp) chép từ một phiếu có sẵn: NCC, chi nhánh, phân kho, mục đích, hợp đồng, cách chiết khấu,
 * dòng hàng (SL, giá, CK, thuế, TK trên dòng). Không chép: số phiếu, hoá đơn, chứng từ gốc (đơn đặt / phiếu nhập được tham chiếu),
 * số lô / hạn dùng, lịch sử ghi sổ. Ngày hạch toán = hôm nay.
 */
// [2026-12-13 Nguyễn Văn Thủy] UXMH — tiện ích Nhân bản (danh sách MH11, menu Tiện ích của phiếu) (đóng góp)
import type { PDoc } from '@bizcity/mua-hang-domain';
import { today } from './index';

export function nhanBanPhieu(d: PDoc): PDoc {
  const t = Date.now();
  const bo = new Set(['id', 'docNo', 'status', 'invoice', 'invoices', 'refIds', 'links', 'checks', 'policyTrace', 'adjust', 'adjustments', 'boGhiSo', 'daXoa',
    'override', 'outsideOrder', 'receivedDate', 'invoiceFix', 'allocation', 'rebate', 'approvedAt', 'approvedBy', 'approvedByLabel', 'createdAt', 'createdBy',
    'createdByName', 'createdByLabel', 'updatedAt', 'totals', 'ledger', 'stockReceiptKey', 'invoiceQty', 'revision']);
  const goc = Object.fromEntries(Object.entries(d as unknown as Record<string, unknown>).filter(([k]) => !bo.has(k))) as unknown as PDoc;
  return {
    ...goc,
    id: `new-${t}`, docNo: '', status: 'draft', docDate: today(),
    lines: d.lines.map((l, i) => {
      const { lotNo: _lo, expDate: _hd, refLineKey: _r, ...giu } = l as typeof l & { lotNo?: string; expDate?: string; refLineKey?: string };
      void _lo; void _hd; void _r;
      return { ...giu, lineKey: `nb${t}-${i}` };
    }),
  };
}

