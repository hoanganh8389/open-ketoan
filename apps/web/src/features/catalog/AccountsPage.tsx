/**
 * DM Tài khoản (ACC1) — hệ thống tài khoản, bố cục theo danh mục tài khoản phổ biến của phần mềm kế toán:
 *   Danh sách: Số tài khoản (cây: bấm ⊞ / ⊟ để mở / thu tài khoản con) · Tên · Tính chất · Trạng thái (Diễn giải ẩn mặc định).
 *   Tài khoản tổng hợp in đậm, ngừng sử dụng hiện mờ. Nút Cột bật thêm: TK tổng hợp, Cấp và các ô "theo dõi chi tiết".
 *   Thanh nút: Thêm · Nạp · Xuất (Excel đúng mẫu "DANH SÁCH HỆ THỐNG TÀI KHOẢN") · In · Nhập Excel; bên trái ô tìm theo số
 *   (khớp phần đầu) hoặc tên, Mở rộng / Thu gọn.
 *   [2026-11-17 kiennt] bỏ Nhân bản; Ngừng / dùng lại thành ô Trạng thái trong form sửa (vẫn hỏi xác nhận khi Ghi) (đóng góp)
 *   Form: Số TK, Tên TK, TK tổng hợp, Tính chất, Trạng thái (khi sửa), Diễn giải; Theo dõi chi tiết theo (tích = bắt buộc nhập khi hạch toán vào tài khoản);
 *   [2026-11-17 10:20 AM kiennt] NT-DM-001 — bỏ Tên tiếng Anh (D023-9, 0147) (đóng góp). Các cờ phân loại cũ không có tác dụng (TK FC, VAT, vay, luôn tăng, sổ cái, giá thành, công nợ nội bộ) không còn trên
 *   màn — dữ liệu vẫn giữ nguyên.
 * [2026-11-11 Nguyễn Văn Thủy] viết lại theo chuẩn danh mục phổ biến, đơn giản hoá (docs/cap-nhat-ux/08-dm-tai-khoan.md) (đóng góp)
 */
import { useMemo, useRef, useState } from 'react';
import { MinusSquare, PlusSquare } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach + cột tích chọn thay CatalogToolbar; ô tìm, Mở rộng / Thu gọn, Thùng rác vào Bộ lọc (đóng góp)
import { BangDong, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { AccountPicker } from '@/components/pickers';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { OXemThungRac, useThungRacDanhSach } from './thungRacDanhSach';
import { nhapLoai } from '@/lib/nhapExcel';
import { flashSaved, savedNote, useCatalogWhy, useWarnAck, WarnAckBox, WhyPanel } from '@/components/WhyPanel';
import { CHIEU_CHI_TIET, GIAI_THICH_MUC_RANG_BUOC, MUC_RANG_BUOC, NHAN_MUC_RANG_BUOC, chieuCuaTaiKhoan, type CatalogWarnAck, type ChieuChiTiet, type MucRangBuoc, type QuyTacChiTiet } from '@ketoan/contracts';
import { useT } from '@bizcity/web-shell/i18n';

export interface Account {
  code: string; name: string; description?: string; parentCode: string | null; level: number; normalSide: string; isPosting: boolean;
  trackPartner: boolean; trackCostItem: boolean; trackDepartment: boolean; trackContract: boolean; trackEmployee: boolean; trackCase: boolean; trackProject: boolean;
  trackCapitalSource: boolean; trackCashItem: boolean; trackCashflow: boolean; trackProduct: boolean; isDebt: boolean;
  /** Mức ràng buộc từng chiều đã tích (0200); chiều không có = bắt buộc. */
  detailRule?: QuyTacChiTiet;
  isActive: boolean;
}
type Flag = 'trackPartner' | 'trackEmployee' | 'trackCostItem' | 'trackDepartment' | 'trackContract' | 'trackCase' | 'trackProject' | 'trackCapitalSource' | 'trackCashItem' | 'trackCashflow' | 'trackProduct';

export const TINH_CHAT: Record<string, string> = { debit: 'Dư Nợ', credit: 'Dư Có', both: 'Lưỡng tính' };
/** Đối tượng: "theo dõi đối tượng" và "ghi nhận công nợ" có cùng tác dụng (bắt buộc chọn đối tượng, sổ công nợ) — gộp một ô. */
const doiTuong = (a: Partial<Account>) => Boolean(a.trackPartner || a.isDebt);

/** Theo dõi chi tiết theo: [cờ, nhãn, chú thích rê chuột]. */
const THEO_DOI: [Flag, string, string][] = [
  ['trackPartner', 'Đối tượng', 'Bắt buộc chọn khách hàng / nhà cung cấp / nhân viên khi hạch toán; sổ công nợ, số dư theo từng đối tượng'],
  ['trackEmployee', 'Nhân viên', 'Bắt buộc chọn nhân viên trên dòng hạch toán'],
  ['trackCostItem', 'Khoản mục chi phí', 'Bắt buộc chọn khoản mục chi phí; báo cáo chi phí theo khoản mục'],
  ['trackDepartment', 'Bộ phận', 'Bắt buộc chọn bộ phận (đơn vị) trên dòng hạch toán'],
  ['trackContract', 'Hợp đồng', 'Bắt buộc chọn hợp đồng; lãi lỗ theo hợp đồng'],
  ['trackCase', 'Vụ việc', 'Bắt buộc chọn vụ việc / công trình'],
  ['trackProject', 'Dự án', 'Bắt buộc chọn dự án'],
  ['trackCapitalSource', 'Nguồn vốn', 'Bắt buộc chọn nguồn vốn'],
  ['trackCashItem', 'Mục thu/chi', 'Bắt buộc chọn mục thu / chi trên dòng phiếu thu, chi'],
  // [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — trước ghi "Mục thu / chi" trùng tên với dòng trên; thật ra là chỉ tiêu lưu chuyển tiền tệ (đóng góp)
  ['trackCashflow', 'Lưu chuyển tiền tệ', 'Phân loại dòng tiền theo chỉ tiêu báo cáo lưu chuyển tiền tệ (để trống thì tự xếp) — không chặn khi ghi'],
  ['trackProduct', 'Mặt hàng', 'Phân loại theo mặt hàng — không chặn khi ghi'],
];

const fold = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Xuất Excel đúng mẫu danh sách hệ thống tài khoản: tiêu đề, dòng trống, tiêu đề cột nền xám, STT. */
async function xuatExcel(rows: Account[]) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('DANH SÁCH HỆ THỐNG TÀI KHOẢN');
  // [2026-11-17 10:20 AM kiennt] NT-DM-001 — bỏ cột Tên tiếng Anh (D023-9) (đóng góp)
  ws.columns = [{ width: 6 }, { width: 21 }, { width: 40.5 }, { width: 16 }, { width: 40.5 }, { width: 19.4 }];
  ws.mergeCells('A1:F1');
  ws.getCell('A1').value = 'DANH SÁCH HỆ THỐNG TÀI KHOẢN';
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.getCell('A1').alignment = { horizontal: 'center' };
  ws.mergeCells('A2:F2');
  const head = ws.getRow(3);
  head.values = ['STT', 'Số tài khoản', 'Tên tài khoản', 'Tính chất', 'Diễn giải', 'Trạng thái'];
  const border = { top: { style: 'thin' as const }, left: { style: 'thin' as const }, bottom: { style: 'thin' as const }, right: { style: 'thin' as const } };
  head.eachCell((c) => { c.font = { bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD8D8D8' } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = border; });
  rows.forEach((a, i) => {
    const r = ws.addRow([i + 1, a.code, a.name, TINH_CHAT[a.normalSide] ?? a.normalSide, a.description ?? '', a.isActive ? 'Đang sử dụng' : 'Ngừng sử dụng']);
    r.eachCell({ includeEmpty: true }, (c) => { c.border = border; c.alignment = { vertical: 'top', wrapText: true }; });
    r.getCell(2).numFmt = '@';
    if (!a.isPosting) r.font = { bold: true };
  });
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'Danh_sach_he_thong_tai_khoan.xlsx'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// [2026-12-14 03:00 PM Nguyễn Văn Thủy] TDCT — công tắc "Theo dõi chi tiết theo tài khoản" (khoá bizcity.ketoan.track_detail): tắt = cả hệ thống
// thôi bắt chọn khoản mục / bộ phận / hợp đồng… khi hạch toán, form tài khoản ẩn mục Theo dõi chi tiết theo; cờ đã khai giữ nguyên, bật lại dùng tiếp.
export const KHOA_THEO_DOI_CHI_TIET = 'bizcity.ketoan.track_detail';
export function useTheoDoiChiTiet() {
  const q = useQuery({ queryKey: ['settings', KHOA_THEO_DOI_CHI_TIET], staleTime: 60_000,
    queryFn: () => api.get<{ value: unknown }>(`/api/v1/settings/values/${KHOA_THEO_DOI_CHI_TIET}`).then((r) => r.value).catch(() => 'on') }); // nuot-loi: chưa đọc được thì coi như bật (hành vi cũ)
  return { bat: q.data !== 'off', daDoc: q.isSuccess };
}

// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: công tắc thành hook — bật / tắt ở mũi tên Thêm, trạng thái hiện trong ngăn Bộ lọc (thanh trái chỉ cho cảnh báo động, §3g) (đóng góp)
function useCongTacTheoDoi() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const { bat, daDoc } = useTheoDoiChiTiet();
  const doi = useMutation({
    mutationFn: (moi: 'on' | 'off') => api.put(`/api/v1/settings/values/${KHOA_THEO_DOI_CHI_TIET}`, { value: moi, reason: moi === 'off' ? 'Tạm tắt theo dõi chi tiết theo tài khoản' : 'Bật lại theo dõi chi tiết theo tài khoản' }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['settings'] }); void qc.invalidateQueries({ queryKey: ['accounts'] }); },
    onError: (e) => window.alert(errorText(e)),
  });
  const bam = () => {
    const cau = bat ? 'Tắt theo dõi chi tiết theo tài khoản?\n\nCả hệ thống thôi bắt chọn khoản mục, bộ phận, hợp đồng, nhân viên… khi hạch toán. Các mục đã tích giữ nguyên, bật lại là dùng tiếp.'
      : 'Bật lại theo dõi chi tiết theo tài khoản?\n\nHạch toán vào tài khoản đã tích sẽ lại phải chọn khoản mục, bộ phận, hợp đồng… như đã khai.';
    if (window.confirm(cau)) doi.mutate(bat ? 'off' : 'on');
  };
  return { bat, daDoc, duocDoi: can('settings:write') && daDoc && !doi.isPending, bam };
}

export function AccountsPage() {
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const [editing, setEditingState] = useState<Partial<Account> & { isNew?: boolean } | null>(null);
  // Mỗi lần mở form một lượt mới (Ghi và thêm mở form trống kế tiếp).
  const [lan, setLan] = useState(0);
  const setEditing = (x: Partial<Account> & { isNew?: boolean } | null) => { if (x) setLan((n) => n + 1); setEditingState(x); };
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [nhapExcel, setNhapExcel] = useState(false);
  // Truyền exportRef riêng để lưới không hiện nút Xuất riêng — Xuất Excel của thanh xuất đúng mẫu danh sách hệ thống tài khoản.
  const exportRef = useRef<(() => void) | null>(null);
  const nb = useNutBang();
  const congTac = useCongTacTheoDoi();
  const q = useQuery({ queryKey: ['accounts', 'all'], queryFn: () => api.get<Account[]>('/api/v1/accounts', { includeInactive: true }) });

  const all = useMemo(() => [...(q.data ?? [])].sort((a, b) => a.code.localeCompare(b.code)), [q.data]);
  const filtering = Boolean(search.trim());
  // [2026-11-17 kiennt] đang lọc ở ô lọc / phễu của bảng: mở hết cây để lọc trên mọi tài khoản, không chỉ nhánh đang mở (đóng góp)
  const [locCot, setLocCot] = useState(false);
  const moCay = filtering || locCot;
  const matched = useMemo(() => {
    const k = fold(search.trim());
    return all.filter((a) => !k || fold(a.code).startsWith(k) || fold(a.name).includes(k));
  }, [all, search]);
  const children = useMemo(() => {
    const m = new Map<string, Account[]>();
    for (const a of all) if (a.parentCode) m.set(a.parentCode, [...(m.get(a.parentCode) ?? []), a]);
    return m;
  }, [all]);
  const coCon = useMemo(() => all.filter((a) => children.has(a.code)).map((a) => a.code), [all, children]);
  const moHet = open.size > 0 && open.size >= coCon.length;
  // Cây: tài khoản khớp kèm đường dẫn tài khoản cha; đang tìm / lọc thì mở sẵn các nhánh có kết quả.
  const tree = useMemo(() => {
    const byCode = new Map(all.map((a) => [a.code, a]));
    const keep = new Set<string>();
    const hit = new Set(matched.map((a) => a.code));
    for (const a of matched) { let c: string | null = a.code; while (c && !keep.has(c)) { keep.add(c); c = byCode.get(c)?.parentCode ?? null; } }
    const rows: Account[] = [];
    const walk = (list: Account[]) => { for (const a of list) { if (!keep.has(a.code)) continue; rows.push(a); if (moCay || open.has(a.code)) walk(children.get(a.code) ?? []); } };
    walk(all.filter((a) => !a.parentCode || !byCode.has(a.parentCode)));
    return { rows, path: new Set([...keep].filter((c) => !hit.has(c))) };
  }, [all, matched, children, open, moCay]);
  const toggle = (code: string) => setOpen((s) => { const n = new Set(s); if (n.has(code)) n.delete(code); else n.add(code); return n; });
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Sửa / Nhân bản / Xoá là việc trên dòng đã tích; Xoá hết = mở rộng cây, tích ô tiêu đề rồi Xoá; Thùng rác = Bộ lọc "Đã xoá" (đóng góp)
  const ch = useChonDong(tree.rows, (a) => a.code);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  const tr = useThungRacDanhSach('accounts', 'Hệ thống tài khoản');
  const bl = useBoLoc({ xem: tr.xem, search, moRong: moHet },
    (v) => { tr.setXem(v.xem); setSearch(v.search); if (v.moRong !== moHet) setOpen(v.moRong ? new Set(coCon) : new Set()); ch.boChon(); },
    { xem: 'dung' as const, search: '', moRong: false });
  nb.xuat.current = () => { if (tr.dangXoa) exportRef.current?.(); else void xuatExcel(all); };

  const columns: Column<Account>[] = [
    {
      key: 'code', header: 'Số tài khoản', type: 'code', width: 140, noSort: true, title: 'Bấm ⊞ để mở tài khoản con, ⊟ để thu lại',
      render: (a) => {
        const kids = children.get(a.code)?.length ?? 0;
        const mo = moCay || open.has(a.code);
        return (
          <span className="acc-tree" style={{ paddingLeft: (a.level - 1) * 14 }}>
            {kids ? <button className="acc-caret" title={mo ? 'Thu gọn' : `Mở ${kids} tài khoản con`} disabled={moCay} onClick={(e) => { e.stopPropagation(); toggle(a.code); }}>{mo ? <MinusSquare size={13} /> : <PlusSquare size={13} />}</button> : <span className="acc-caret-gap" />}
            <span style={a.isPosting ? undefined : { fontWeight: 600 }}>{a.code}</span>
          </span>
        );
      },
    },
    { key: 'name', header: 'Tên tài khoản', width: 360, noSort: true, bold: (a) => !a.isPosting },
    { key: 'normalSide', header: 'Tính chất', width: 100, noSort: true, value: (a) => TINH_CHAT[a.normalSide] ?? a.normalSide, title: 'Dư Nợ / Dư Có: số dư thường ở bên đó. Lưỡng tính: số dư tách Nợ / Có theo từng đối tượng (131, 331…)' },
    { key: 'description', header: 'Diễn giải', width: 220, noSort: true, hidden: true },
    { key: 'isActive', header: 'Trạng thái', width: 120, noSort: true, value: (a) => (a.isActive ? 'Đang sử dụng' : 'Ngừng sử dụng') },
    // Bật thêm ở nút Cột.
    { key: 'parentCode', header: 'TK tổng hợp', type: 'code', width: 100, hidden: true },
    { key: 'level', header: 'Cấp', type: 'number', width: 50, hidden: true },
    ...THEO_DOI.map(([k, l, t]): Column<Account> => ({ key: k, header: l, type: 'check', width: 90, hidden: true, title: `Theo dõi chi tiết theo ${l.toLowerCase()}: ${t}`, value: (a) => (k === 'trackPartner' ? doiTuong(a) : a[k]) })),
  ];

  return (
    <>
      <PageHeader title="Hệ thống tài khoản" code="ACC1" subtitle="Theo Thông tư 99/2025; tài khoản tổng hợp (có tài khoản con) in đậm, chỉ tài khoản chi tiết được ghi sổ" helpKey="tai-khoan" />
      <div className="card">
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm ▾ (bật / tắt theo dõi chi tiết) · Làm mới · Nhập Excel · Xuất Excel (đúng mẫu danh sách hệ thống tài khoản) · In · Bộ lọc · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan="tai-khoan"
          them={{
            chinh: { key: 'them', label: 'Thêm tài khoản', nut: 'update', onClick: () => setEditing({ isNew: true, normalSide: 'debit', parentCode: mot?.isActive ? mot.code : undefined }) },
            luaChon: congTac.duocDoi ? [{ key: 'theo-doi', label: congTac.bat ? 'Tắt theo dõi chi tiết theo tài khoản…' : 'Bật theo dõi chi tiết theo tài khoản…', onClick: congTac.bam }] : [],
          }}
          lamMoi={() => { void q.refetch(); void tr.refetch(); }}
          nhapExcel={() => setNhapExcel(true)}
          bang={nb}
          boLoc={bl.boLoc(<>
            <OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />
            {/* [2026-11-16 kiennt] bảng dạng cây: giữ ô tìm (lọc cột chỉ thấy dòng đang mở), bỏ chọn trạng thái — lọc ở cột (đóng góp) */}
            <div className="field"><label>Tìm</label><input className="input" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} placeholder="Tìm theo số hoặc tên tài khoản" /></div>
            <label className="checkbox" title="Mở toàn bộ cây tài khoản; bỏ tích để thu gọn về tài khoản cấp 1"><input type="checkbox" checked={bl.nhap.moRong} onChange={(e) => bl.dat('moRong', e.target.checked)} /> Mở rộng toàn bộ cây</label>
            <div className="muted" style={{ fontSize: 12 }}>{filtering ? `${matched.length} / ${all.length} tài khoản khớp` : `Tổng số: ${all.length}`}
              {congTac.daDoc ? ` · Theo dõi chi tiết theo tài khoản: ${congTac.bat ? 'đang bật' : 'đang tắt'}` : ''}</div>
          </>)}
          chon={tr.dangXoa ? tr.chon : { so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('update')} title={qm_canWrite.lyDo('update') ?? (mot ? 'Mở để sửa' : 'Chọn đúng một dòng để sửa')} onClick={() => mot && setEditing(mot)}>Sửa</button>
            {/* [2026-11-18 01:40 PM kiennt] NT-DM-006 — nút Nhân bản (đóng góp) */}
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('create')} title={qm_canWrite.lyDo('create') ?? (mot ? 'Nhân bản: thêm mục mới chép thông tin dòng đang chọn (mã để trống)' : 'Chọn đúng một dòng để nhân bản')}
              onClick={() => mot && setEditing({ ...mot, code: '', isNew: true, isActive: true })}>Nhân bản</button>
            {tr.nutXoa(ch.daChon.map((a) => ({ key: a.code, label: a.name })), ch.so === all.length, ch.boChon)}
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {tr.dangXoa ? tr.luoi({ xuat: exportRef, cot: nb.cot }) : q.isLoading ? <Loading /> : (
          <DataGrid
            gon
            columnsRef={nb.cot}
            storageKey="acc1-v4"
            onFilterChange={setLocCot}
            exportRef={exportRef}
            rows={tree.rows}
            rowKey={(a) => a.code}
            onRowDoubleClick={(a) => canWrite && setEditing(a)}
            rowClassName={(a) => [a.isActive ? '' : 'muted', tree.path.has(a.code) ? 'acc-path' : ''].join(' ')}
            footerLabel={false}
            emptyText={all.length === 0 ? 'Chưa có dữ liệu tài khoản kế toán' : 'Không tìm thấy tài khoản phù hợp'}
            columns={[ch.cot, ...columns]}
          />
        )}
      </div>
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('tai-khoan')!} onClose={() => setNhapExcel(false)} />}
      {editing && <AccountForm key={lan} value={editing} codes={all.map((a) => a.code)} onClose={() => setEditing(null)} onAddNext={(p) => setEditing({ isNew: true, normalSide: 'debit', parentCode: p })} />}
    </>
  );
}

export function AccountForm({ value, codes, onClose, onAddNext, suaNgay }: { value: Partial<Account> & { isNew?: boolean }; codes: string[]; onClose: () => void; onAddNext: (parentCode?: string) => void; /** Mở thẳng chế độ sửa (vd bấm "Sửa cấu hình tài khoản" từ một báo lỗi). */ suaNgay?: boolean }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [v, setV] = useState({ ...value, trackPartner: doiTuong(value) });
  const set = (p: Partial<Account>) => setV((x) => ({ ...x, ...p }));
  const viewAgain = useViewAgain();
  const isNew = Boolean(value.isNew);
  // Lỗi tại ô (viền đỏ): trùng số, số tài khoản con không bắt đầu bằng số tài khoản tổng hợp.
  const loiSo = !isNew || !v.code ? null
    : codes.includes(v.code) ? `Số tài khoản ${v.code} đã có`
      : !/^[0-9A-Za-z]{3,20}$/.test(v.code) ? 'Số tài khoản 3–20 ký tự chữ, số, không có khoảng trắng'
        : v.parentCode && !v.code.startsWith(v.parentCode) ? `Tài khoản con của ${v.parentCode} phải bắt đầu bằng ${v.parentCode}` : null;
  const why = useCatalogWhy('/api/v1/accounts/validate', isNew
    ? { mode: 'create', code: v.code ?? '', parentCode: v.parentCode || undefined, normalSide: v.normalSide ?? 'debit', trackPartner: Boolean(v.trackPartner), isDebt: Boolean(v.trackPartner) }
    : { mode: 'update', code: value.code ?? '', normalSide: v.normalSide, trackPartner: Boolean(v.trackPartner), isDebt: Boolean(v.trackPartner), isActive: v.isActive !== false }, Boolean(v.code && v.code.length >= 3));
  const ack = useWarnAck(why.findings);
  const themTiep = useRef(false);
  const theoDoi = useTheoDoiChiTiet();
  const save = useMutation({
    mutationFn: (warnAck?: CatalogWarnAck) => {
      const body: Record<string, unknown> = { name: v.name?.trim(), description: v.description?.trim() ?? '', normalSide: v.normalSide, warnAck };
      if (doiTT) body.isActive = v.isActive !== false;
      for (const [k] of THEO_DOI) body[k] = Boolean(v[k]);
      // công tắc tắt: không gửi cờ chiều chi tiết (máy chủ cũng bỏ qua) — giữ nguyên mục đã khai
      if (!theoDoi.bat) for (const c of CHIEU_CHI_TIET) delete body[c.flag];
      // mức chỉ lưu cho chiều đang tích; mặc định (bắt buộc) không cần gửi
      if (theoDoi.bat) body.detailRule = Object.fromEntries(CHIEU_CHI_TIET.filter((c) => v[c.flag] && v.detailRule?.[c.key] && v.detailRule[c.key] !== 'bat_buoc').map((c) => [c.key, v.detailRule![c.key]]));
      body.isDebt = Boolean(v.trackPartner);
      return isNew ? api.post('/api/v1/accounts', { ...body, code: v.code, parentCode: v.parentCode || undefined }) : api.patch(`/api/v1/accounts/${value.code}`, body);
    },
    onSuccess: () => {
      flashSaved(savedNote(why.findings));
      void qc.invalidateQueries({ queryKey: ['accounts'] });
      if (themTiep.current) onAddNext(v.parentCode || undefined); else if (isNew) onClose(); else viewAgain[1]();
    },
  });
  // Đổi trạng thái (ngừng / dùng lại) trong form: hỏi xác nhận như nút Ngừng sử dụng trước đây.
  const doiTT = !isNew && (v.isActive !== false) !== (value.isActive !== false);
  const ghi = (tiep: boolean) => {
    if (loiSo) return;
    if (doiTT && !window.confirm(v.isActive === false ? `Ngừng sử dụng tài khoản ${value.code} - ${v.name ?? value.name}? (không chọn được khi lập chứng từ mới, số liệu cũ giữ nguyên)` : `Dùng lại tài khoản ${value.code} - ${v.name ?? value.name}?`)) return;
    themTiep.current = tiep; ack.request((a) => save.mutate(a));
  };
  return (
    <Modal viewAgain={viewAgain} viewFirst={!isNew && !suaNgay}
      title={isNew ? 'Thêm tài khoản' : `Sửa tài khoản ${value.code}`}
      onClose={onClose}
      footer={<>
        {isNew && <button className="btn" disabled={save.isPending || why.blocked} title="Ghi rồi mở form trống để thêm tài khoản tiếp (cùng tài khoản tổng hợp)" onClick={() => ghi(true)}>Ghi và thêm</button>}
        <button className="btn btn-primary" disabled={save.isPending || why.blocked} title="Ctrl + S" onClick={() => ghi(false)}>{ack.label}</button>
        <button className="btn" onClick={onClose}>Thoát</button>
      </>}
    >
      <div className="tk-form">
        <Field label="Số tài khoản (*)" error={loiSo} truong="code"><input className="input mono" value={v.code ?? ''} disabled={!isNew} title={isNew ? undefined : t('bang:account.code_locked')} autoFocus={isNew} onChange={(e) => set({ code: e.target.value.trim() })} /></Field>
        <Field label="Tên tài khoản (*)" truong="name"><input className="input" value={v.name ?? ''} autoFocus={!isNew} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Tài khoản tổng hợp" truong="parentCode" tip="Tài khoản cấp trên; số tài khoản con bắt đầu bằng số tài khoản tổng hợp. Trống = tài khoản cấp 1">
          {isNew ? <AccountPicker value={v.parentCode ?? ''} onChange={(parentCode) => set({ parentCode })} placeholder="Trống = cấp 1" /> : <input className="input mono" value={v.parentCode ?? ''} disabled title={t('bang:account.parent_locked')} />}
        </Field>
        <Field label="Tính chất (*)" truong="normalSide" tip="Dư Nợ / Dư Có: số dư thường ở bên đó. Lưỡng tính: số dư tách Nợ / Có theo từng đối tượng (131, 331…)">
          <select className="select input" value={v.normalSide ?? 'debit'} onChange={(e) => set({ normalSide: e.target.value })}>
            <option value="debit">Dư Nợ</option><option value="credit">Dư Có</option><option value="both">Lưỡng tính</option>
          </select>
        </Field>
        {!isNew && (
          <Field label="Trạng thái" truong="isActive" tip="Ngừng sử dụng: không chọn được khi lập chứng từ mới, số liệu cũ giữ nguyên">
            <label className="checkbox"><input type="checkbox" checked={v.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> Đang sử dụng</label>
          </Field>
        )}
        <Field label="Diễn giải" full truong="description"><textarea className="input" rows={2} value={v.description ?? ''} onChange={(e) => set({ description: e.target.value })} placeholder="Ghi chú cách dùng tài khoản (không ảnh hưởng ghi sổ)" /></Field>
      </div>
      {theoDoi.bat && <TheoDoiChiTiet v={v} set={set} />}
      {/* [2026-11-17 10:20 AM kiennt] NT-DM-001 — bỏ khung "Tên tài khoản theo ngôn ngữ" (D023-9) (đóng góp) */}
      <WhyPanel findings={why.findings} onFix={(p) => set(p as Partial<Account>)} />
      <WarnAckBox ack={ack} />
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}

// [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — "Theo dõi chi tiết theo" có MỨC RÀNG BUỘC từng chiều: Bắt buộc / Ít nhất một trong nhóm / Không bắt buộc
// (vd phiếu thu chỉ cần bộ phận HOẶC hợp đồng — không phải tích là bắt hết). Dòng tóm tắt đọc thành câu để kế toán kiểm lại. Quy tắc dùng chung:
// @ketoan/contracts › chi-tiet-tai-khoan (máy chủ + mọi màn nhập kiểm cùng một hàm) (đóng góp)
const KHONG_MUC = new Set<Flag>(['trackCashflow', 'trackProduct']);
function TheoDoiChiTiet({ v, set }: { v: Partial<Account>; set: (p: Partial<Account>) => void }) {
  const muc = (k: ChieuChiTiet): MucRangBuoc => v.detailRule?.[k] ?? 'bat_buoc';
  const datMuc = (k: ChieuChiTiet, m: MucRangBuoc) => set({ detailRule: { ...(v.detailRule ?? {}), [k]: m } });
  const c = chieuCuaTaiKhoan(v as Record<string, unknown>);
  const ten = (ks: ChieuChiTiet[]) => ks.map((k) => CHIEU_CHI_TIET.find((x) => x.key === k)!.nhan.toLowerCase()).join(', ');
  const cau = [
    v.trackPartner ? 'luôn chọn đối tượng' : '',
    c.batBuoc.length ? `bắt buộc chọn ${ten(c.batBuoc)}` : '',
    c.motTrong.length ? `chọn ít nhất một trong: ${ten(c.motTrong)}` : '',
    c.tuyChon.length ? `có thể chọn ${ten(c.tuyChon)} (không bắt buộc)` : '',
  ].filter(Boolean);
  return (
    <fieldset className="fgroup">
      <legend title="Tích = dòng hạch toán vào tài khoản này có ô nhập thông tin đó; cột Mức quyết định có bắt buộc hay không">Theo dõi chi tiết theo</legend>
      {/* [2026-12-20 01:57 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt A: bảng thô → BangDong của bộ khung chung, ô giữ nguyên (đóng góp) */}
      <BangDong className="tk-muc-khung" rows={THEO_DOI} rowKey={([k]) => k} rowClass={([k]) => (v[k] ? 'bat' : undefined)} cot={[
        { key: 'theo-doi', ten: 'Theo dõi', o: ([k, l, tip]) => <label className="checkbox" title={tip}><input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set({ [k]: e.target.checked } as Partial<Account>)} /> {l}</label> },
        { key: 'muc', ten: <>Mức khi hạch toán <span className="hoi-nho">?</span></>, title: MUC_RANG_BUOC.map((m) => `${NHAN_MUC_RANG_BUOC[m]}: ${GIAI_THICH_MUC_RANG_BUOC[m]}`).join(' · '), o: ([k]) => {
          const chieu = CHIEU_CHI_TIET.find((x) => x.flag === k);
          return !v[k] ? <span className="muted">—</span>
            : k === 'trackPartner' ? <span className="muted" title="Tài khoản theo dõi đối tượng ghi sổ công nợ theo từng đối tượng nên luôn phải chọn">Luôn bắt buộc</span>
              : KHONG_MUC.has(k) || !chieu ? <span className="muted">Phân loại, không chặn</span>
                : <select className="select input tk-muc-chon" value={muc(chieu.key)} title={GIAI_THICH_MUC_RANG_BUOC[muc(chieu.key)]} onChange={(e) => datMuc(chieu.key, e.target.value as MucRangBuoc)}>
                  {MUC_RANG_BUOC.map((m) => <option key={m} value={m}>{NHAN_MUC_RANG_BUOC[m]}</option>)}</select>;
        } },
      ]} />
      <div className={`tk-muc-cau${cau.length ? '' : ' muted'}`}>{cau.length ? <>Khi hạch toán vào tài khoản này: <b>{cau.join('; ')}</b>.</> : 'Không tích mục nào: hạch toán không cần thông tin chi tiết.'}
        {c.motTrong.length === 0 && CHIEU_CHI_TIET.filter((x) => v[x.flag] && v.detailRule?.[x.key] === 'mot_trong').length === 1 && <span className="muted"> (nhóm "ít nhất một" chỉ có một mục nên mục đó là bắt buộc)</span>}</div>
    </fieldset>
  );
}

/** Mở form sửa một tài khoản theo số (dùng cho nút "Sửa cấu hình tài khoản" ở báo lỗi — components/SuaNhanhLoi). */
export function SuaTaiKhoanTheoSo({ code, onClose }: { code: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['accounts', 'all'], queryFn: () => api.get<Account[]>('/api/v1/accounts', { includeInactive: true }) });
  if (!q.data) return null;
  const a = q.data.find((x) => x.code === code);
  if (!a) { window.alert(`Không tìm thấy tài khoản ${code} trong danh mục`); onClose(); return null; }
  return <AccountForm value={a} codes={q.data.map((x) => x.code)} suaNgay onClose={onClose} onAddNext={onClose} />;
}
