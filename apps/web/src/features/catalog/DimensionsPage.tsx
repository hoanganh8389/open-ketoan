/**
 * Danh mục chiều phân tích dùng chung một màn: Khoản mục (ACC24), Hợp đồng (ACC25), Bộ phận (ACC26), Nhóm CCDC (ACC19),
 * Nguồn vốn (ACC20), Mục đích sử dụng (ACC21), Nhân viên (DM04), Vụ việc (DM06), Dự án (DM07).
 * Thanh nút Thêm · Sửa · Xoá · Nạp · Xuất; lưới có hàng lọc, nhóm theo cột; bấm đúp dòng để sửa.
 * Cột lưới, nhãn form theo từng danh mục (META). Mã đã dùng không xoá được: bỏ tích "Theo dõi" để ngừng.
 * Hợp đồng có thêm: loại, hợp đồng gốc, khách hàng, nhân viên, ngày ký / kết thúc, giá trị, thuế nộp thay chủ nhà, lịch thanh toán.
 */
import { useMaTrung } from '@/lib/maTrung';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { CONTRACT_TYPES, type DimensionKind } from '@ketoan/contracts';
import { useContractTypes } from './hop-dong/loaiHopDong';
import { api, errorText } from '@/lib/api';
import { money } from '@/lib/format';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach + cột tích chọn thay CatalogToolbar; "Hiện cả mục đã ẩn" và Thùng rác vào Bộ lọc (đóng góp)
import { BangDong, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { nhapLoai } from '@/lib/nhapExcel';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { OXemThungRac, useThungRacDanhSach } from './thungRacDanhSach';
import { AccountPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { useBranches } from '@/components/filters';
import { ChonSoDoToChuc } from '@/components/CayDonVi';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 06:00 PM kiennt] NT-DM-029 — khoản mục (ACC24): tài khoản chi phí 641 / 642 + loại phân bổ trực tiếp shop / chi phí chung (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';

interface Extra {
  /** [2026-11-26 10:55 AM Nguyễn Văn Thủy] HT — #60 tab Test: Loại hợp đồng = Khác thì ghi tên loại cụ thể (typeOther) (đóng góp) */
  typeOther?: string;
  type?: string; signedDate?: string; endDate?: string; value?: number; partnerCode?: string; partnerName?: string; landlordTax?: boolean; employeeCode?: string; createdBy?: string;
  /** Bộ phận, nhân viên: địa chỉ, điện thoại; nhân viên thêm di động, email, chức vụ, chi nhánh làm việc, mã phòng ban, nhóm. */
  address?: string; phone?: string; mobile?: string; email?: string; position?: string; branchCode?: string; departmentCode?: string; group?: string;
  /** Mục thu/chi: loại (thu | chi), phát sinh định kỳ hàng tháng. */
  loai?: 'thu' | 'chi'; dinhKy?: boolean;
  /** [2026-11-13 12:00 AM Nguyễn Văn Thủy] Phòng ban: nút Cơ cấu tổ chức chứa phòng ban (0131) (đóng góp) */
  orgUnitCode?: string;
  /** Khoản mục (NT-DM-029): tài khoản chi phí 641 / 642 chi tiết, loại phân bổ (direct trực tiếp shop / shared chi phí chung). */
  account?: string; allocation?: 'direct' | 'shared';
}
export interface DimRow { code: string; name: string; parentCode: string | null; note: string; isActive: boolean; extra: Extra }
type Row = DimRow;
export type DimDraft = Partial<Row> & { isNew?: boolean };
type Draft = Partial<Row> & { isNew?: boolean };
interface Schedule { seq: number; dueDate: string; amount: number; taxAmount: number; description: string; status: 'pending' | 'paid' | 'cancelled'; paidDate: string | null; paidRef: string }

const TYPE_NAME = Object.fromEntries(CONTRACT_TYPES) as Record<string, string>;
interface Meta {
  title: string; code: string; subtitle: string; helpKey: string;
  /** Tiêu đề form thêm / sửa. */
  form: string;
  /** Nhãn mã cha trên form (bỏ trống: danh mục không có cấp cha). */
  parentLabel?: string;
  /** Tiêu đề cột: mã, tên, ghi chú, mã cha. */
  cols: { code: string; name: string; note: string; parent?: string };
  /** Form có ô "Theo dõi" (đang dùng); lưới có cột "Ẩn". */
  tracked: boolean;
}
const META: Record<DimensionKind, Meta> = {
  cash_item: { title: 'Mục thu/chi', code: 'DM17', subtitle: 'Mục thu, mục chi gắn trên dòng phiếu thu / chi; báo cáo Dòng tiền gom theo mục', helpKey: 'khoan-muc-bo-phan', form: 'Mục thu/chi', parentLabel: 'Thuộc', cols: { code: 'Mã mục thu/chi', name: 'Tên mục thu/chi', note: 'Diễn giải', parent: 'Thuộc' }, tracked: true },
  cost_item: { title: 'Khoản mục', code: 'ACC24', subtitle: 'Khoản mục chi phí dùng để phân tích chi phí trên từng dòng phiếu', helpKey: 'khoan-muc-bo-phan', form: 'Khoản mục', parentLabel: 'Khoản mục cha', cols: { code: 'Mã khoản mục', name: 'Tên khoản mục', note: 'Ghi chú', parent: 'Khoản mục cha' }, tracked: true },
  department: { title: 'Bộ phận', code: 'ACC26', subtitle: 'Phòng ban, bộ phận chịu chi phí hoặc tạo doanh thu; mỗi cửa hàng một bộ phận BH + mã cửa hàng', helpKey: 'khoan-muc-bo-phan', form: 'Phòng ban/ Bộ phận', parentLabel: 'Thuộc PB', cols: { code: 'Mã PB', name: 'Tên PB', note: 'Ghi chú', parent: 'Bộ phận trực thuộc' }, tracked: true },
  employee: { title: 'Danh mục nhân viên', code: 'DM04', subtitle: 'Nhân viên phụ trách bán hàng, thu tiền: dùng cho báo cáo công nợ theo nhân viên. Nhân viên lập phiếu trên hệ thống bán hàng được tự thêm.', helpKey: 'cong-no-theo-nhan-vien', form: 'Thông tin nhân viên', cols: { code: 'Mã NV', name: 'Tên NV', note: 'Ghi chú' }, tracked: true },
  case: { title: 'Danh mục vụ việc', code: 'DM06', subtitle: 'Vụ việc cần gom doanh thu, chi phí riêng (khai trương cửa hàng, sự kiện, sửa chữa lớn…)', helpKey: 'khoan-muc-bo-phan', form: 'Vụ việc', parentLabel: 'Vụ việc cha', cols: { code: 'Mã vụ việc', name: 'Tên vụ việc', note: 'Ghi chú', parent: 'Vụ việc cha' }, tracked: true },
  project: { title: 'Danh mục dự án', code: 'DM07', subtitle: 'Dự án đầu tư, xây dựng, triển khai cần theo dõi chi phí và nguồn vốn riêng', helpKey: 'khoan-muc-bo-phan', form: 'Dự án', parentLabel: 'Dự án cha', cols: { code: 'Mã dự án', name: 'Tên dự án', note: 'Ghi chú', parent: 'Dự án cha' }, tracked: true },
  capital_source: { title: 'Nguồn vốn', code: 'ACC20', subtitle: 'Nguồn tiền dùng cho chi phí, tài sản: vốn chủ sở hữu, vốn vay, vốn tài trợ…', helpKey: 'khoan-muc-bo-phan', form: 'Nguồn vốn', cols: { code: 'Mã', name: 'Tên', note: 'Mô tả' }, tracked: false },
  tool_group: { title: 'DM Nhóm công cụ dụng cụ', code: 'ACC19', subtitle: 'Nhóm thẻ công cụ dụng cụ, chi phí chờ phân bổ để lọc, gom báo cáo phân bổ', helpKey: 'tai-san', form: 'Nhóm công cụ dụng cụ', cols: { code: 'Mã nhóm', name: 'Tên nhóm', note: 'Mô tả' }, tracked: false },
  usage_purpose: { title: 'DM Mục đích sử dụng', code: 'ACC21', subtitle: 'Mục đích sử dụng tài sản, công cụ dụng cụ (bán hàng, quản lý, cho thuê…) ghi trên thẻ', helpKey: 'tai-san', form: 'Mục đích sử dụng', cols: { code: 'Mã', name: 'Tên', note: 'Mô tả' }, tracked: false },
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — Loại hợp đồng có màn riêng (LoaiHopDongPage); mục này chỉ đủ kiểu (đóng góp)
  contract_type: { title: 'Loại hợp đồng', code: 'DM19', subtitle: 'Khuôn cấu hình của từng loại hợp đồng', helpKey: 'hop-dong', form: 'Loại hợp đồng', cols: { code: 'Mã', name: 'Tên loại', note: 'Ghi chú' }, tracked: true },
  contract: { title: 'Hợp đồng', code: 'ACC25', subtitle: 'Hợp đồng thuê nhà, tín dụng, mua tài sản, nhà cung cấp…: theo dõi doanh thu, chi phí, công nợ và lịch thanh toán theo từng hợp đồng', helpKey: 'hop-dong', form: 'Thông tin hợp đồng', parentLabel: 'HĐ gốc', cols: { code: 'Số HĐ', name: 'Tên HĐ', note: 'Ghi chú', parent: 'Mã HĐ gốc' }, tracked: true },
};

/** Xếp theo cây: cha trước, con ngay dưới (theo mã); gắn độ sâu để thụt tên. Không có cha – con thì giữ thứ tự cũ. */
function asTree(rows: Row[]): (Row & { depth: number; hasKids: boolean })[] {
  if (!rows.some((r) => r.parentCode)) return rows.map((r) => ({ ...r, depth: 0, hasKids: false }));
  const codes = new Set(rows.map((r) => r.code));
  const kids = new Map<string, Row[]>();
  for (const r of rows) { const p = r.parentCode && codes.has(r.parentCode) ? r.parentCode : ''; kids.set(p, [...(kids.get(p) ?? []), r]); }
  const out: (Row & { depth: number; hasKids: boolean })[] = [];
  const walk = (p: string, depth: number) => { for (const r of kids.get(p) ?? []) { out.push({ ...r, depth, hasKids: kids.has(r.code) }); if (depth < 12) walk(r.code, depth + 1); } };
  walk('', 0);
  return out;
}

const hiddenCol: Column<Row> = { key: 'hidden', header: 'Ẩn', type: 'check', width: 50, value: (r) => !r.isActive };

function columnsOf(kind: DimensionKind, employees: Map<string, string>, branchOf: Map<string, string> = new Map(), t: (k: string) => string = (k) => k): Column<Row>[] {
  const m = META[kind];
  const code: Column<Row> = { key: 'code', header: m.cols.code, type: 'code', width: 110 };
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] danh mục có cấp cha – con (phòng ban…): tên thụt theo cấp (đóng góp)
  const name: Column<Row> = { key: 'name', header: m.cols.name, width: 300, render: (r) => { const d = (r as Row & { depth?: number }).depth ?? 0; return <span style={{ paddingLeft: d * 18, fontWeight: d === 0 && (r as Row & { hasKids?: boolean }).hasKids ? 600 : undefined }}>{r.name}</span>; } };
  const note: Column<Row> = { key: 'note', header: m.cols.note, width: 180 };
  const parent: Column<Row> = { key: 'parentCode', header: m.cols.parent ?? 'Thuộc', type: 'code', width: 130 };
  switch (kind) {
    case 'cost_item': return [code, name,
      { key: 'account', header: t('ketoan:cost_alloc.expense_account'), type: 'code', width: 110, value: (r) => r.extra.account ?? '' },
      { key: 'allocation', header: t('ketoan:cost_alloc.alloc_type'), width: 130, value: (r) => (r.extra.allocation === 'direct' ? t('ketoan:cost_alloc.alloc_direct') : r.extra.allocation === 'shared' ? t('ketoan:cost_alloc.alloc_shared') : '') },
      note, parent, { ...hiddenCol, hidden: true }];
    case 'department': return [code, { ...name, width: 220 },
      // [2026-11-13 12:00 AM Nguyễn Văn Thủy] ánh xạ ngược: phòng ban này là của chi nhánh / shop nào (0129) (đóng góp)
      { key: 'branch', header: 'Chi nhánh', type: 'code', width: 120, title: 'Chi nhánh / shop gắn phòng ban này (đổi ở Danh mục chi nhánh)', value: (r) => branchOf.get(r.code) ?? '' },
      { key: 'address', header: 'Địa chỉ', width: 200, value: (r) => r.extra.address ?? '' }, { key: 'phone', header: 'Điện thoại', width: 110, value: (r) => r.extra.phone ?? '' }, note, hiddenCol, parent];
    case 'contract': return [
      { ...code, width: 120 }, { ...name, width: 240 },
      { key: 'partnerCode', header: 'Khách hàng', type: 'code', width: 110, value: (r) => r.extra.partnerCode ?? '' },
      { key: 'type', header: 'Loại HĐ', width: 120, value: (r) => (r.extra.type === 'other' && r.extra.typeOther ? r.extra.typeOther : TYPE_NAME[r.extra.type ?? ''] ?? '') },
      { key: 'employeeCode', header: 'Mã nhân viên', type: 'code', width: 100, value: (r) => r.extra.employeeCode ?? '' },
      { key: 'employeeName', header: 'Nhân viên', width: 150, value: (r) => employees.get(r.extra.employeeCode ?? '') ?? '' },
      parent,
      { key: 'partnerName', header: 'Tên khách hàng', width: 220, value: (r) => r.extra.partnerName ?? '' },
      { key: 'signedDate', header: 'Ngày ký', type: 'date', width: 95, value: (r) => r.extra.signedDate ?? '' },
      { key: 'createdBy', header: 'User tạo', width: 110, value: (r) => r.extra.createdBy ?? '' },
      hiddenCol,
      { key: 'endDate', header: 'Ngày kết thúc', type: 'date', width: 105, value: (r) => r.extra.endDate ?? '' },
      { key: 'value', header: 'Giá trị', type: 'money', width: 120, value: (r) => r.extra.value ?? 0 },
      note,
    ];
    case 'employee': {
      const x = (k: keyof Extra, header: string, width: number, type?: 'code', hidden?: boolean): Column<Row> => ({ key: k, header, width, type, hidden, value: (r) => String(r.extra[k] ?? '') });
      // [2026-11-16 kiennt] mặc định hiện Mã, Tên, Chức vụ, Email, Chi nhánh làm việc; Điện thoại + Di động gộp một cột Di động (ẩn) (đóng góp)
      return [
        { ...code, width: 120 }, { ...name, width: 200 }, x('position', 'Chức vụ', 140), x('email', 'Email', 170), x('branchCode', 'Chi nhánh làm việc', 130, 'code'),
        { key: 'mobile', header: 'Di động', type: 'code', width: 110, hidden: true, value: (r) => r.extra.mobile || r.extra.phone || '' },
        x('address', 'Địa chỉ', 200, undefined, true), { key: 'tracked', header: 'Theo dõi', type: 'check', width: 70, hidden: true, value: (r) => r.isActive },
        x('group', 'Nhóm NV', 120, undefined, true), { ...note, hidden: true }, x('departmentCode', 'Mã phòng ban', 110, 'code', true),
      ];
    }
    case 'cash_item': return [{ ...code, width: 140 }, { ...name, width: 360 }, { key: 'loai', header: 'Loại', width: 110, value: (r) => (r.extra.loai === 'thu' ? 'Mục thu' : r.extra.loai === 'chi' ? 'Mục chi' : '') },
      { key: 'dinhKy', header: 'Phát sinh định kỳ', type: 'check', width: 130, value: (r) => Boolean(r.extra.dinhKy) }, { ...note, width: 220 }, hiddenCol];
    case 'capital_source': case 'tool_group': case 'usage_purpose': return [code, { ...name, width: 260 }, { ...note, width: 260 }];
    default: return [code, name, ...(m.parentLabel ? [parent] : []), note, hiddenCol];
  }
}

export function DimensionsPage({ kind }: { kind: DimensionKind }) {
  const meta = META[kind];
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const [editing, setEditing] = useState<Draft | null>(null);
  // [2026-11-13 12:00 AM Nguyễn Văn Thủy] mặc định chỉ hiện mục đang dùng; mục đã ẩn xem khi cần (đóng góp)
  const [showHidden, setShowHidden] = useState(false);
  const [nhapExcel, setNhapExcel] = useState(false);
  const nb = useNutBang();
  const q = useQuery({ queryKey: ['dimensions', kind], queryFn: () => api.get<Row[]>(`/api/v1/dimensions/${kind}`) });
  const isContract = kind === 'contract';
  const employeesQ = useQuery({ queryKey: ['dimensions', 'employee'], queryFn: () => api.get<Row[]>('/api/v1/dimensions/employee'), enabled: isContract, staleTime: 60_000 });
  const employees = useMemo(() => new Map((employeesQ.data ?? []).map((e) => [e.code, e.name])), [employeesQ.data]);
  const branchesQ = useQuery({ queryKey: ['branches'], queryFn: () => api.get<{ code: string; departmentCode: string | null }[]>('/api/v1/branches'), enabled: kind === 'department', staleTime: 60_000 });
  const branchOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of branchesQ.data ?? []) if (b.departmentCode) m.set(b.departmentCode, m.has(b.departmentCode) ? `${m.get(b.departmentCode)}, ${b.code}` : b.code);
    return m;
  }, [branchesQ.data]);
  const { t } = useT();
  const columns = useMemo(() => columnsOf(kind, employees, branchOf, t), [kind, employees, branchOf, t]);
  const rows = useMemo(() => asTree(showHidden ? q.data ?? [] : (q.data ?? []).filter((r) => r.isActive)), [q.data, showHidden]);
  const soAn = (q.data ?? []).filter((r) => !r.isActive).length;
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Sửa / Nhân bản / Xoá thành việc trên dòng đã tích; Xoá hết = tích ô tiêu đề rồi Xoá; Thùng rác = Bộ lọc "Đã xoá" (đóng góp)
  const ch = useChonDong(rows, (r) => r.code);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const tr = useThungRacDanhSach(`dimensions.${kind}`, 'danh mục này');
  const bl = useBoLoc({ xem: tr.xem, showHidden }, (v) => { tr.setXem(v.xem); setShowHidden(v.showHidden); ch.boChon(); }, { xem: 'dung' as const, showHidden: false });
  return (
    <>
      <PageHeader title={meta.title} code={meta.code} subtitle={meta.subtitle} helpKey={meta.helpKey} />
      <div className="card">
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm · Làm mới · Nhập Excel (nhân viên) · Xuất Excel · In · Bộ lọc · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan={meta.helpKey}
          them={{ chinh: { key: 'them', label: `Thêm ${meta.form.toLowerCase()}`, onClick: () => setEditing({ isNew: true, isActive: true, extra: isContract ? { type: 'rent' } : {} }) }, luaChon: [] }}
          lamMoi={() => { void q.refetch(); void tr.refetch(); }}
          // [2026-11-18 10:40 AM kiennt] NT-DM-005 — nút Nhập Excel (khứ hồi với tệp Xuất) (đóng góp)
          nhapExcel={kind === 'employee' ? () => setNhapExcel(true) : undefined}
          bang={nb}
          boLoc={bl.boLoc(<>
            <OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />
            <label className="checkbox"><input type="checkbox" checked={bl.nhap.showHidden} onChange={(e) => bl.dat('showHidden', e.target.checked)} /> Hiện cả mục đã ẩn{soAn ? ` (${soAn})` : ''}</label>
          </>)}
          chon={tr.dangXoa ? tr.chon : { so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('update')} title={qm_canWrite.lyDo('update') ?? (mot ? 'Mở để sửa' : 'Chọn đúng một dòng để sửa')} onClick={() => mot && setEditing(mot)}>Sửa</button>
            {/* [2026-11-18 01:40 PM kiennt] NT-DM-006 — nút Nhân bản (đóng góp) */}
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('create')} title={qm_canWrite.lyDo('create') ?? (mot ? 'Nhân bản: thêm mục mới chép thông tin dòng đang chọn (mã để trống)' : 'Chọn đúng một dòng để nhân bản')}
              onClick={() => mot && setEditing({ ...mot, code: '', isNew: true, isActive: true })}>Nhân bản</button>
            {tr.nutXoa(ch.daChon.map((r) => ({ key: r.code, label: r.name })), ch.so === (q.data ?? []).length, ch.boChon)}
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {tr.dangXoa ? tr.luoi(nb) : q.isLoading ? <Loading /> : (
          <DataGrid
            gon
            columnsRef={nb.cot}
            storageKey={`dim2-${kind}`}
            exportName={`danh-muc-${kind}`}
            groupable
            exportRef={nb.xuat}
            rows={rows}
            rowKey={(r) => r.code}
            onRowDoubleClick={(r) => canWrite && setEditing(r)}
            rowClassName={(r) => (r.isActive ? '' : 'muted')}
            footerLabel={false}
            emptyText={(q.data ?? []).length ? undefined : 'Chưa có mã nào. Khi danh mục còn trống, phiếu nhập chưa bắt buộc chọn chiều này.'}
            columns={[ch.cot, ...columns]}
          />
        )}
      </div>
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('nhan-vien')!} onClose={() => setNhapExcel(false)} />}
      {editing && <DimensionForm kind={kind} value={editing} parents={q.data ?? []} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Sinh lịch thanh toán đều: từ ngày đầu, số kỳ, mỗi kỳ cách n tháng. */
function generate(first: string, periods: number, months: number, amount: number, tax: number): Schedule[] {
  const [y, m, d] = first.split('-').map(Number) as [number, number, number];
  return Array.from({ length: periods }, (_, i) => {
    const mm = m - 1 + i * months;
    const last = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate();
    const due = new Date(Date.UTC(y, mm, Math.min(d, last))).toISOString().slice(0, 10);
    return { seq: i + 1, dueDate: due, amount, taxAmount: tax, description: `Kỳ ${i + 1}`, status: 'pending', paidDate: null, paidRef: '' };
  });
}

export function DimensionForm({ kind, value, parents, onClose, onSaved }: { kind: DimensionKind; value: Draft; parents: Row[]; onClose: () => void; /** Ghi xong: mã vừa ghi. */ onSaved?: (code: string) => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const meta = META[kind];
  const isContract = kind === 'contract';
  const loaiHd = useContractTypes();
  const [v, setV] = useState<Draft>({ ...value, extra: { ...value.extra } });
  const set = (p: Draft) => setV((x) => ({ ...x, ...p }));
  const setExtra = (p: Extra) => setV((x) => ({ ...x, extra: { ...x.extra, ...p } }));
  const employees = useQuery({ queryKey: ['dimensions', 'employee'], queryFn: () => api.get<Row[]>('/api/v1/dimensions/employee'), enabled: kind === 'contract', staleTime: 60_000 }).data ?? [];
  const branches = useBranches().data ?? [];
  // [2026-11-17 07:29 PM kiennt] NT-DM-002 L01 — thêm mới trùng mã (cả mã trong thùng rác) thì báo, khoá Ghi; trước đây PUT ghi đè bản ghi cũ (đóng góp)
  const maTrung = useMaTrung({ isNew: value.isNew, code: value.isNew ? (v.code ?? '') : '', list: useQuery({ queryKey: ['dimensions', kind], queryFn: () => api.get<Row[]>(`/api/v1/dimensions/${kind}`), enabled: Boolean(value.isNew) }).data, catalog: `dimensions.${kind}` });
  const departments = useQuery({ queryKey: ['dimensions', 'department'], queryFn: () => api.get<Row[]>('/api/v1/dimensions/department'), enabled: kind === 'employee', staleTime: 60_000 }).data ?? [];
  const schedQ = useQuery({ queryKey: ['contract-schedules', value.code], queryFn: () => api.get<Schedule[]>(`/api/v1/contracts/${encodeURIComponent(value.code!)}/schedules`), enabled: isContract && !value.isNew });
  const [sched, setSched] = useState<Schedule[]>([]);
  const [schedDirty, setSchedDirty] = useState(false);
  useEffect(() => { if (schedQ.data) setSched(schedQ.data); }, [schedQ.data]);
  const [gen, setGen] = useState({ first: '', periods: '12', months: '1', amount: '', tax: '' });
  const code = (v.code ?? '').trim();
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: async () => {
      await api.put(`/api/v1/dimensions/${kind}/${encodeURIComponent(code)}`, { name: v.name, parentCode: v.parentCode || undefined, note: v.note ?? '', isActive: v.isActive !== false, extra: v.extra ?? {} });
      if (isContract && schedDirty) await api.put(`/api/v1/contracts/${encodeURIComponent(code)}/schedules`, { schedules: sched });
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['dimensions', kind] }); void qc.invalidateQueries({ queryKey: ['contract-schedules'] }); onSaved?.(code); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  const setRow = (i: number, p: Partial<Schedule>) => { setSched((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x))); setSchedDirty(true); };
  const n = (s: string) => Number(s.replace(/[^\d]/g, '')) || 0;
  const total = sched.filter((x) => x.status !== 'cancelled').reduce((t, x) => t + x.amount, 0);
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} wide={isContract} title={meta.form} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={save.isPending || !code || !v.name?.trim() || Boolean(maTrung) || (isContract && v.extra?.type === 'other' && !v.extra?.typeOther?.trim())} title={maTrung || (isContract && v.extra?.type === 'other' && !v.extra?.typeOther?.trim() ? 'Chọn loại Khác thì ghi Tên loại hợp đồng khác' : undefined)} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      {isContract && <div className="field-title full">Thông tin chung hợp đồng</div>}
      {kind === 'cash_item' && (
        <Field label="Loại" full>
          <div className="row" style={{ gap: 16 }}>
            {(['thu', 'chi'] as const).map((l) => <label key={l} className="checkbox"><input type="radio" checked={(v.extra?.loai ?? 'chi') === l} onChange={() => setExtra({ loai: l })} /> {l === 'thu' ? 'Mục thu' : 'Mục chi'}</label>)}
          </div>
        </Field>
      )}
      {/* [2026-11-26 12:10 PM Nguyễn Văn Thủy] HT — HT19 "Số hợp đồng không được có dấu cách" lặp: ô mã hợp đồng tự bỏ dấu cách khi gõ (như MH29) (đóng góp) */}
      <Field label="Mã (*)" error={maTrung || null} hint={isContract ? 'Số hợp đồng không có dấu cách — dùng - hoặc /' : undefined}><input className="input mono" value={v.code ?? ''} disabled={!value.isNew} title={value.isNew ? undefined : t('bang:dim.code_locked')} onChange={(e) => set({ code: isContract ? e.target.value.replace(/\s+/g, '') : e.target.value.trim() })} autoFocus /></Field>
      <Field label="Tên" full={!isContract}><input className="input" value={v.name ?? ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label={kind === 'cash_item' ? 'Diễn giải' : kind === 'cost_item' || kind === 'department' ? 'Chi chú' : 'Ghi chú'} full={!isContract}><input className="input" value={v.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></Field>
      {isContract && (
        <>
          <Field label="Ngày ký HĐ"><NgayInput className="input" value={v.extra?.signedDate ?? ''} onChange={(e) => setExtra({ signedDate: e.target.value })} /></Field>
          <Field label="Giá trị"><input className="input num" inputMode="numeric" value={v.extra?.value ? money(v.extra.value) : ''} onChange={(e) => setExtra({ value: n(e.target.value) || undefined })} /></Field>
          <Field label="Nhân viên"><ListPicker items={employees.filter((e) => e.isActive || e.code === v.extra?.employeeCode).map((e) => ({ code: e.code, name: e.name }))} value={v.extra?.employeeCode ?? ''} onChange={(employeeCode) => setExtra({ employeeCode })} placeholder={employees.length ? 'Bấm để chọn' : 'Chưa khai danh mục'} /></Field>
        </>
      )}
      {meta.parentLabel && (
        <Field label={meta.parentLabel}>
          <ListPicker items={parents.filter((p) => p.code !== v.code).map((p) => ({ code: p.code, name: p.name }))} value={v.parentCode ?? ''} onChange={(parentCode) => set({ parentCode })} placeholder="Không" />
        </Field>
      )}
      {kind === 'department' && (
        <>
          {/* [2026-11-13 12:00 AM Nguyễn Văn Thủy] phòng ban đặt ở nút Cơ cấu tổ chức (vd Kế toán dưới Công ty); phòng ban của cửa hàng tự theo cửa hàng (đóng góp) */}
          <Field label="Thuộc cơ cấu" tip="Nút trong Cơ cấu tổ chức chứa phòng ban này. Phòng ban của cửa hàng tự nằm dưới cửa hàng, không cần chọn">
            <ChonSoDoToChuc value={v.extra?.orgUnitCode || null} onChange={(c) => setExtra({ orgUnitCode: c ?? '' })} />
          </Field>
          <Field label="Địa chỉ"><input className="input" value={v.extra?.address ?? ''} onChange={(e) => setExtra({ address: e.target.value })} /></Field>
          <Field label="Điện thoại"><input className="input" value={v.extra?.phone ?? ''} onChange={(e) => setExtra({ phone: e.target.value })} /></Field>
        </>
      )}
      {kind === 'employee' && (
        <>
          <Field label="Địa chỉ" full><input className="input" value={v.extra?.address ?? ''} onChange={(e) => setExtra({ address: e.target.value })} /></Field>
          {/* Một ô Di động thay cho Điện thoại + Di động: ghi vào cả hai trường (đóng góp kiennt 2026-11-16) */}
          <Field label="Di động"><input className="input" value={v.extra?.mobile || v.extra?.phone || ''} onChange={(e) => setExtra({ mobile: e.target.value, phone: e.target.value })} /></Field>
          <Field label="Email"><input className="input" value={v.extra?.email ?? ''} onChange={(e) => setExtra({ email: e.target.value })} /></Field>
          <Field label="Chức vụ"><input className="input" value={v.extra?.position ?? ''} onChange={(e) => setExtra({ position: e.target.value })} /></Field>
          <Field label="Nhóm"><input className="input" value={v.extra?.group ?? ''} onChange={(e) => setExtra({ group: e.target.value })} /></Field>
          <Field label="Làm việc tại CN"><ListPicker items={branches.map((b) => ({ code: b.code, name: b.name }))} value={v.extra?.branchCode ?? ''} onChange={(branchCode) => setExtra({ branchCode })} placeholder="Bấm để chọn" /></Field>
          <Field label="Mã phòng ban"><ListPicker items={departments.map((d) => ({ code: d.code, name: d.name }))} value={v.extra?.departmentCode ?? ''} onChange={(departmentCode) => setExtra({ departmentCode })} placeholder="Bấm để chọn" /></Field>
        </>
      )}
      {kind === 'cost_item' && (
        <>
          <Field label={t('ketoan:cost_alloc.expense_account')} tip={t('ketoan:cost_alloc.expense_account_tip')}>
            <AccountPicker postingOnly prefixes={['641', '642']} value={v.extra?.account ?? ''} onChange={(account) => setExtra({ account, allocation: account ? v.extra?.allocation : undefined })} placeholder={t('ketoan:action.click_to_select')} />
          </Field>
          <Field label={t('ketoan:cost_alloc.alloc_type')}>
            <select className="input" value={v.extra?.allocation ?? ''} disabled={!v.extra?.account} title={!v.extra?.account ? t('ketoan:cost_alloc.tip_need_account') : undefined} onChange={(e) => setExtra({ allocation: (e.target.value || undefined) as Extra['allocation'] })}>
              <option value="">{t('ketoan:cost_alloc.alloc_choose')}</option>
              <option value="direct">{t('ketoan:cost_alloc.alloc_direct')}</option>
              <option value="shared">{t('ketoan:cost_alloc.alloc_shared')}</option>
            </select>
          </Field>
        </>
      )}
      {kind === 'cash_item' && <Field label=" " full><label className="checkbox"><input type="checkbox" checked={Boolean(v.extra?.dinhKy)} onChange={(e) => setExtra({ dinhKy: e.target.checked })} /> Là khoản phát sinh định kỳ hàng tháng</label></Field>}
      {meta.tracked && <Field label=" "><label className="checkbox"><input type="checkbox" checked={v.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> Theo dõi</label></Field>}
      {isContract && (
        <>
          <Field label="Khách hàng"><PartnerPicker value={v.extra?.partnerCode ?? ''} onChange={(partnerCode) => setExtra({ partnerCode })} /></Field>
          <Field label="Loại hợp đồng">
            <select className="select input" value={v.extra?.type ?? ''} onChange={(e) => setExtra({ type: e.target.value, ...(e.target.value !== 'other' ? { typeOther: undefined } : {}) })}>
              <option value="">— Chọn —</option>{loaiHd.list.filter((t) => t.isActive || t.code === v.extra?.type).map((t) => <option key={t.code} value={t.code}>{t.flags.ma} · {t.name}</option>)}
            </select>
          </Field>
          {v.extra?.type === 'other' && <Field label="Tên loại hợp đồng khác (*)"><input className="input" autoFocus maxLength={100} value={v.extra?.typeOther ?? ''} placeholder="vd: Hợp đồng quảng cáo" onChange={(e) => setExtra({ typeOther: e.target.value })} /></Field>}
          <Field label="Ngày kết thúc"><NgayInput className="input" value={v.extra?.endDate ?? ''} onChange={(e) => setExtra({ endDate: e.target.value })} /></Field>
          {v.extra?.type === 'rent' && (
            <Field label="Thuế chủ nhà" hint="Đơn vị kê khai, nộp thay thuế GTGT, TNCN của cá nhân cho thuê">
              <label className="checkbox"><input type="checkbox" checked={Boolean(v.extra?.landlordTax)} onChange={(e) => setExtra({ landlordTax: e.target.checked })} /> Nộp thuế thay chủ nhà</label>
            </Field>
          )}
        </>
      )}
      {isContract && (
        <div className="full">
          <div className="field-title">Thông tin thanh toán {sched.length > 0 && <span className="muted">({sched.length} kỳ, tổng {money(total)})</span>}</div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', margin: '6px 0' }}>
            <label className="sub-field"><span>Kỳ đầu đến hạn</span><NgayInput className="input" value={gen.first} onChange={(e) => setGen({ ...gen, first: e.target.value })} /></label>
            <label className="sub-field"><span>Số kỳ</span><input className="input num" style={{ width: 70 }} value={gen.periods} onChange={(e) => setGen({ ...gen, periods: e.target.value.replace(/\D/g, '') })} /></label>
            <label className="sub-field"><span>Mỗi kỳ (tháng)</span><input className="input num" style={{ width: 70 }} value={gen.months} onChange={(e) => setGen({ ...gen, months: e.target.value.replace(/\D/g, '') })} /></label>
            <label className="sub-field"><span>Số tiền mỗi kỳ</span><input className="input num" style={{ width: 140 }} value={gen.amount ? money(n(gen.amount)) : ''} onChange={(e) => setGen({ ...gen, amount: e.target.value })} /></label>
            <label className="sub-field"><span>Thuế nộp thay mỗi kỳ</span><input className="input num" style={{ width: 130 }} value={gen.tax ? money(n(gen.tax)) : ''} onChange={(e) => setGen({ ...gen, tax: e.target.value })} /></label>
            <button type="button" className="btn" disabled={!gen.first || !n(gen.periods) || !n(gen.amount)} title={!gen.first || !n(gen.periods) || !n(gen.amount) ? t('bang:schedule.gen_need') : undefined}
              onClick={() => { if (sched.some((x) => x.status === 'paid') && !window.confirm('Lịch hiện có kỳ đã trả. Sinh lại sẽ thay toàn bộ lịch. Tiếp tục?')) return; setSched(generate(gen.first, n(gen.periods), Math.max(1, n(gen.months)), n(gen.amount), n(gen.tax))); setSchedDirty(true); }}>
              Sinh lịch
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { const last = sched[sched.length - 1]; setSched([...sched, { seq: (last?.seq ?? 0) + 1, dueDate: last?.dueDate ?? '', amount: last?.amount ?? 0, taxAmount: last?.taxAmount ?? 0, description: '', status: 'pending', paidDate: null, paidRef: '' }]); setSchedDirty(true); }}>
              <Plus size={14} /> Thêm kỳ
            </button>
          </div>
          {sched.length > 0 && (
            // [2026-12-20 01:57 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt A: bảng thô → BangDong của bộ khung chung, ô giữ nguyên; ô số phiếu bị khoá nói lý do (SC-UI-1) (đóng góp)
            <BangDong style={{ maxHeight: 280, overflow: 'auto' }} rows={sched} rowKey={(_, i) => String(i)} cot={[
              { key: 'ky', ten: 'Kỳ', so: true, o: (x) => x.seq },
              { key: 'han', ten: 'Ngày đến hạn', o: (x, i) => <NgayInput className="input" value={x.dueDate} onChange={(e) => setRow(i, { dueDate: e.target.value })} /> },
              { key: 'tien', ten: 'Số tiền', so: true, o: (x, i) => <input className="input num" style={{ width: 130 }} value={money(x.amount, { blankZero: false })} onChange={(e) => setRow(i, { amount: n(e.target.value) })} /> },
              { key: 'thue', ten: 'Thuế nộp thay', so: true, o: (x, i) => <input className="input num" style={{ width: 120 }} value={money(x.taxAmount)} onChange={(e) => setRow(i, { taxAmount: n(e.target.value) })} /> },
              { key: 'dien-giai', ten: 'Diễn giải', o: (x, i) => <input className="input" value={x.description} onChange={(e) => setRow(i, { description: e.target.value })} /> },
              { key: 'trang-thai', ten: 'Trạng thái', o: (x, i) => (
                <select className="select input" value={x.status} onChange={(e) => setRow(i, { status: e.target.value as Schedule['status'], paidDate: e.target.value === 'paid' ? new Date().toISOString().slice(0, 10) : null })}>
                  <option value="pending">Chưa trả</option><option value="paid">Đã trả</option><option value="cancelled">Huỷ</option>
                </select>
              ) },
              { key: 'so-phieu', ten: 'Số phiếu đã trả', o: (x, i) => <input className="input" style={{ width: 130 }} value={x.paidRef} disabled={x.status !== 'paid'} title={x.status !== 'paid' ? t('bang:schedule.paid_only') : undefined} onChange={(e) => setRow(i, { paidRef: e.target.value })} /> },
              { key: 'xoa', ten: '', o: (_, i) => <button type="button" className="btn btn-sm btn-ghost" title="Xoá kỳ" onClick={() => { setSched((xs) => xs.filter((_, j) => j !== i)); setSchedDirty(true); }}><Trash2 size={14} /></button> },
            ]} />
          )}
          <div className="muted" style={{ marginTop: 4 }}>Các kỳ chưa trả hiện ở màn <b>Lịch thanh toán hợp đồng</b> (nhắc hạn). Bấm Ghi để lưu cả hợp đồng và lịch.</div>
        </div>
      )}
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}
