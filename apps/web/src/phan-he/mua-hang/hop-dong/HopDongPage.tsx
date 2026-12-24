// [2026-11-18 12:00 AM Nguyễn Văn Thủy] Hợp đồng mua hàng (MH29) — gốc của luồng mua: hợp đồng → giá mua, chính sách → đơn đặt → nhập → hoá đơn → thanh toán (đóng góp)
/**
 * HỢP ĐỒNG MUA HÀNG (MH29). Hợp đồng là cái vỏ gom — không khai lại giá hay %:
 *   - đầu hợp đồng: số hợp đồng, nhà cung cấp, ngày ký, hiệu lực, chi nhánh áp dụng, nhãn / mặt hàng theo hợp đồng;
 *   - Giá mua: dòng giá của NCC "thuộc hợp đồng" (cùng bảng giá mua ở hồ sơ NCC);
 *   - Chính sách: chiết khấu, thưởng, quà, hạn mức, hạn thanh toán "thuộc hợp đồng" (cùng bảng chính sách MH04);
 *   - Chứng từ: đơn đặt / phiếu nhập / trả hàng / thanh toán lập theo hợp đồng; Công nợ: số dư TK 331 theo hợp đồng;
 *   - Bản scan: tệp đính kèm của hợp đồng.
 * Lưu ở Danh mục hợp đồng (loại "Nhà cung cấp hàng hoá"); sửa sau khi ký = phụ lục (Sổ chứng từ giữ từng bản).
 */
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: một màn hợp đồng cho MỌI loại (Danh mục › Hợp đồng = mọi loại, MH29 = loại mua hàng hoá); bước hiện theo cờ Loại hợp đồng (đóng góp)
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Copy, FileText, History, Info, Layers, ListChecks, Paperclip, Plus, ScanText, X } from 'lucide-react';
import { POLICY_LABEL, scopeBranches } from '@bizcity/mua-hang-domain';
import { XemCot, XemNhom, type DongXem } from '@/components/XemNhom';
import { ruleText } from '../chinh-sach/quyTac';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { nhapLoai } from '@/lib/nhapExcel';
import { GoiY } from '@/components/GoiY';
import { BaoCaoTab } from './BaoCaoTab';
import { NutNhanDienScan, TaoDoiTac, type ApDungAi } from './NhanDienScan';
import { ChiTietNhanDien } from './ChiTietNhanDien';
import { LOAI_VAN_BAN, aiApi, tepBase64, type VanBanGan } from '@/lib/ai';
import { LapTuScan } from './LapTuScan';
import { hopDongTrong } from './mau';
import { DanhMucMauDk, DieuKhoanBoSung, loiDieuKhoan } from './DieuKhoanBoSung';
import { useAuth } from '@/lib/auth';
import { DanhSachDonViCay } from '@/components/ChonDonViCay';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useWorkBranch } from '@/lib/workBranch';
import { ChiTietApDung, ttDk, type Row as DonViRow } from './ChiNhanhHopDongPage';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { Drawer, ErrorBox, Field, Loading, Modal, NumInput } from '@/components/ui';
import { DocumentSectionLayout, type NhomPhan, type PhanTaiLieu, type TrangThaiPhan } from '@/components/DocumentSectionLayout';
import { ItemPicker, PartnerPicker } from '@/components/pickers';
import { BranchMultiSelect, useBranches } from '@/components/filters';
import { api, errorText } from '@/lib/api';
import { useScreenActions } from '@/lib/screenActions';
import { CONTRACT_STATUS_LABEL, KIND_LABEL, P, STATUS_LABEL, lopBadgeHd, purchaseApi, tinhTrangHd, today, useBrands, useMuaHang, useNames, useSupplierBrands, vnd, type ContractInput, type ContractRow, type ContractStatus, type StoredDoc } from '../du-lieu';
import { BrandInput, dmy, statusBadge } from '../chung';
import { useHoiLyDo } from '@/components/HopLyDo';
import { TepDinhKem } from '../dinh-kem/TepDinhKem';
import { GiaVaChinhSach } from './GiaVaChinhSach';
import { CongNoDieuKhoan, DK_TRONG, DieuKhoanMoi, ghiDieuKhoanMoi, type DieuKhoanTam } from './CongNoDieuKhoan';
import { LichSu } from '../thanh-phan/LichSu';
import { useContractTypes, DOI_TAC_LOAI } from '@/features/catalog/hop-dong/loaiHopDong';
import { KyThanhToan } from './KyThanhToan';
import { KeHoachGiaTri } from './KeHoachGiaTri';
import { TomTatHopDong } from './TomTatHopDong'; // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — tóm tắt từ bản scan (đóng góp) // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH (đóng góp)
import { PhuLucHopDong } from './PhuLucHopDong';
import { DangKyApDung } from './DangKyApDung';
import '../mua-hang.css';
import { loaiDangDung, useLoaiThue } from '@/lib/thueGtgt';
import { ghiLoiForm } from '@/lib/kiemForm';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: danh sách hợp đồng theo bố cục chung như MH11 (ThanhDanhSach · ChipTrangThai · ngăn Bộ lọc · bảng gọn) (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang, type MucTrangThai, BangDong } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';
import { num } from '@/lib/format';

// [2026-12-22 04:10 PM Võ Hoàng] S047-19 — lát B: màu nhãn và dòng hết hiệu lực theo mã tình trạng (tinhTrangHd), không so chữ statusText (đóng góp)
const badge = (c: ContractRow) => <span className={`badge ${lopBadgeHd(tinhTrangHd(c))}`}>{c.statusText}</span>;

// [2026-11-19 12:00 AM Nguyễn Văn Thủy] embedded: danh sách hợp đồng là một thẻ của MH11 Chứng từ mua hàng (không ghi sổ) (đóng góp)
export function HopDongMuaPage({ embedded, partner, allTypes }: { embedded?: boolean; partner?: string; /** Danh mục › Hợp đồng: mọi loại hợp đồng. */ allTypes?: boolean } = {}) {
  const tt = useScreenActions('mua-hang.hop-dong');
  const [sel, setSel] = useState<ContractRow | null>(null);
  // ?ncc= (mở từ form NCC): lọc sẵn hợp đồng của NCC
  const [ncc, setNcc] = useState(partner ?? new URLSearchParams(window.location.search).get('ncc') ?? '');
  const navigate = useNavigate();
  const [find, setFind] = useState('');
  const loaiHd = useContractTypes();
  const base = allTypes ? DM_BASE : MH_BASE;
  const [loai, setLoai] = useState('');
  // [2026-11-29 10:30 PM Nguyễn Văn Thủy] HD — GĐ6.2: gộp 8 thẻ trạng thái còn 5 (Chờ xử lý = nháp + chờ duyệt; Đã đóng = thanh lý + huỷ); sắp hết hạn thành ô lọc trong Đang hiệu lực (đóng góp)
  // [2026-11-30 02:30 AM Nguyễn Văn Thủy] HD — GĐ13: thẻ theo việc cần xử lý (Nháp · Chờ duyệt · Đang hiệu lực · Sắp hết hiệu lực); đã thanh lý / huỷ xem ở Tất cả (đóng góp)
  const [the, setThe] = useState<'' | 'draft' | 'pending' | 'active' | 'soon'>('');
  const q = useQuery({ queryKey: ['mua-hang', 'contracts', allTypes ? 'all' : ''], queryFn: () => purchaseApi.contracts(undefined, allTypes ? 'all' : undefined) });
  // [2026-11-30 07:30 AM Nguyễn Văn Thủy] ô ĐƠN VỊ (thay màn MH37): chọn đơn vị → chỉ hợp đồng áp dụng cho đơn vị, cột tình trạng đăng ký của đơn vị,
  // chọn dòng → phần "Áp dụng tại đơn vị" bên dưới. Người chỉ làm ở một đơn vị thì chọn sẵn (đóng góp)
  const mine = useMyBranches();
  const cay = useCayDonVi();
  const qc2 = useQueryClient();
  const coDonVi = !allTypes && !embedded;
  const work = useWorkBranch();
  const [donVi, setDonVi] = useState(() => new URLSearchParams(window.location.search).get('donvi') ?? (mine?.length === 1 ? mine[0]! : ''));
  // Mặc định theo đơn vị đang làm việc (góc trên) — trừ khi đang làm việc ở cấp Công ty (gốc cây) thì xem toàn công ty.
  const daDatDv = useRef(Boolean(new URLSearchParams(window.location.search).get('donvi')) || mine?.length === 1);
  useEffect(() => { if (daDatDv.current || !cay.ready || !work) return; daDatDv.current = true; const u = cay.index.get(work); if (u?.parentCode) setDonVi(work); }, [cay.ready, work]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (donVi && cay.ready && cay.index.has(donVi) && !cay.index.get(donVi)?.parentCode) setDonVi(''); }, [donVi, cay.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const qDv = useQuery({ queryKey: ['mua-hang', 'branch-contracts', donVi], enabled: coDonVi && Boolean(donVi), queryFn: () => api.get<DonViRow[]>(`${P}/branch-contracts`, { branchCode: donVi, asOf: today() }) });
  const dvMap = new Map((qDv.data ?? []).map((r) => [r.code, r]));
  const theoDv = coDonVi && Boolean(donVi);
  const all = (q.data ?? []).filter((c) => !theoDv || dvMap.has(c.code));
  const tongHd = (q.data ?? []).length;
  const homNay = today();
  const sau30 = new Date(Date.now() + 37 * 86_400_000).toISOString().slice(0, 10);
  const theOf = (c: ContractRow) => (c.status === 'draft' ? 'draft' : c.status === 'pending' ? 'pending' : c.status === 'cancelled' || c.status === 'liquidated' ? 'closed' : c.endDate && c.endDate <= sau30 ? 'soon' : 'active');
  const rows = all.filter((c) => (!ncc || c.partnerCode === ncc) && (!loai || c.type === loai) && (!the || theOf(c) === the)
    && (!find || `${c.code} ${c.name} ${c.partnerCode} ${c.partnerName}`.toLowerCase().includes(find.toLowerCase())));
  const demThe = (k: typeof the) => all.filter((c) => (!loai || c.type === loai) && (!k || theOf(c) === k)).length;
  const loaiDs = loaiHd.list.filter((t) => allTypes || all.some((c) => c.type === t.code));
  const canDk = (r: ContractRow) => Boolean(loaiHd.byCode.get(r.type)?.flags.hasApplications) && r.status === 'active';
  const columns: Column<ContractRow>[] = [
    { key: 'code', header: 'Số hợp đồng', type: 'code', width: 170, bold: true, title: 'Số hợp đồng ký với nhà cung cấp — cũng là mã hợp đồng trên mọi chứng từ, bút toán' },
    ...(allTypes ? [{ key: 'type', header: 'Loại', width: 170, title: 'Loại hợp đồng (Danh mục › Loại hợp đồng)', value: (r: ContractRow) => { const t = loaiHd.byCode.get(r.type); return t ? `${t.flags.ma} · ${t.name}` : r.type; } } as Column<ContractRow>] : []),
    { hidden: true, key: 'partnerCode', header: allTypes ? 'Mã đối tác' : 'Mã nhà cung cấp', type: 'code', width: 100 },
    { key: 'partnerName', header: allTypes ? 'Đối tác' : 'Nhà cung cấp', width: 240 },
    { hidden: true, key: 'name', header: 'Tên hợp đồng', width: 240 },
    { hidden: true, key: 'signedDate', header: 'Ngày ký', width: 90, value: (r) => dmy(r.signedDate ?? undefined) },
    { hidden: true, key: 'startDate', header: 'Hiệu lực từ', width: 95, value: (r) => dmy(r.startDate ?? undefined) },
    { key: 'endDate', header: 'Hiệu lực đến', width: 100, value: (r) => dmy(r.endDate ?? undefined) || 'Không thời hạn' },
    // [2026-11-30 04:00 AM Nguyễn Văn Thủy] GĐ15 theo ảnh mẫu: cột Giá mua (đã / chưa thiết lập) — phân biệt điều kiện thực hiện với trạng thái hiệu lực (đóng góp)
    { hidden: allTypes, key: 'giaTt', header: 'Giá mua', width: 110, title: 'Tình trạng thiết lập giá mua của hợp đồng', value: (r) => (r.pricedItems ? 'Đã thiết lập' : 'Chưa thiết lập'),
      render: (r) => <span className={`badge ${r.pricedItems ? 'badge-ok' : 'badge-gray'}`} title={r.skus.length ? `${r.pricedItems}/${r.skus.length} mã có giá` : `${r.pricedItems} mã có giá`}>{r.pricedItems ? 'Đã thiết lập' : 'Chưa thiết lập'}</span> },
    ...(theoDv ? [{ key: 'dkDv', header: 'Tình trạng đăng ký', width: 150, title: 'Đăng ký thực hiện của đơn vị đang chọn (hoặc theo đơn vị cấp trên)', value: (r: ContractRow) => (dvMap.get(r.code) ? ttDk(dvMap.get(r.code)!)[0] : ''),
      render: (r: ContractRow) => { const d = dvMap.get(r.code); return d ? <span className={`badge ${ttDk(d)[1]}`}>{ttDk(d)[0]}</span> : null; } } as Column<ContractRow>] : []),
    { hidden: theoDv, key: 'dk', header: 'Tình trạng đăng ký', width: 120, title: 'Số chi nhánh đã được duyệt đăng ký / số chi nhánh trong phạm vi hợp đồng (hợp đồng áp cho mọi chi nhánh: chỉ số đã đăng ký)', value: (r) => (canDk(r) ? (r.appScope ? `${r.appApproved}/${r.appScope}` : String(r.appApproved)) : '—'),
      render: (r) => (canDk(r) ? <span title={r.appScope ? 'Đơn vị đã được duyệt đăng ký / đơn vị trong phạm vi' : 'Hợp đồng áp dụng cho mọi đơn vị — số đơn vị đã được duyệt đăng ký'}>{r.appScope ? `${r.appApproved}/${r.appScope} đơn vị` : `${r.appApproved} đơn vị`}{r.appPending ? <span className="badge badge-warn" style={{ marginLeft: 4 }} title="Đăng ký chờ duyệt">{r.appPending} chờ</span> : null}</span> : <span className="muted">—</span>) },
    { key: 'statusText', header: 'Trạng thái', width: 110, render: badge },
    { hidden: true, key: 'scope', header: 'Hàng theo hợp đồng', width: 180, title: 'Nhãn / mặt hàng ghi trong hợp đồng; trống = mọi hàng của NCC', value: (r) => [r.brandCodes.length && `${r.brandCodes.length} nhãn`, r.skus.length && `${r.skus.length} mã`].filter(Boolean).join(', ') || 'mọi hàng của NCC' },
    { hidden: true, key: 'branches', header: 'Chi nhánh', width: 120, value: (r) => (r.branchCodes.length ? r.branchCodes.join(', ') : 'mọi chi nhánh') },
    { hidden: true, key: 'prices', header: 'Giá mua', width: 80, title: 'Số mã đã có giá mua / số mã ghi trong hợp đồng (hợp đồng không ghi mã: số mã đã có giá)', value: (r) => (r.skus.length ? `${r.pricedItems}/${r.skus.length}` : r.pricedItems ? String(r.pricedItems) : '—'), render: (r) => <span className={r.pricedItems === 0 ? 'mh-warn' : ''}>{r.skus.length ? `${r.pricedItems}/${r.skus.length}` : r.pricedItems || 'chưa thiết lập'}</span> },
    { hidden: true, key: 'policies', header: 'Chính sách', type: 'number', width: 80, title: 'Số chính sách (chiết khấu, thưởng, quà, hạn mức…) thuộc hợp đồng' },
    { hidden: true, key: 'documents', header: 'Chứng từ', type: 'number', width: 75, title: 'Số chứng từ mua lập theo hợp đồng (trừ phiếu huỷ)' },
    { hidden: true, key: 'purchased', header: 'Đã mua', type: 'money', width: 120, sum: true, title: 'Tiền hàng trước thuế: phiếu nhập đã duyệt − trả hàng đã duyệt, theo hợp đồng' },
    { hidden: true, key: 'debt', header: 'Còn phải trả', type: 'money', width: 120, sum: true, title: 'Số dư Có TK 331 có mã hợp đồng (theo sổ)' },
    { hidden: true, key: 'createdBy', header: 'Người tạo', width: 110 },
    { hidden: true, key: 'createdAt', header: 'Thời gian tạo', width: 140, value: (r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('vi-VN', { hour12: false }) : '') },
    { hidden: true, key: 'updatedBy', header: 'Người sửa', width: 110, title: 'Người ghi hợp đồng lần cuối — xem đủ ở Nhật ký (bước 6 của hợp đồng)' },
    { hidden: true, key: 'updatedAt', header: 'Sửa lần cuối', width: 140, value: (r) => (r.updatedAt ? new Date(r.updatedAt).toLocaleString('vi-VN', { hour12: false }) : '') },
  ];
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thẻ trạng thái → ô ChipTrangThai; Loại hợp đồng · Nhà cung cấp vào ngăn Bộ lọc; Thêm / Nhân bản / Nhập Excel / Làm mới / Xuất Excel / Cột trên thanh chung (đóng góp)
  // [2026-12-15 10:22 AM Võ Hoàng] PHASE-047 — S047-38: Đơn vị · Trạng thái · ô Tìm vào ngăn Bộ lọc (thay nút Bỏ lọc bằng Bộ lọc mặc định); ô tích chọn dòng, Nhân bản trên thanh "Đã chọn" (đóng góp)
  const motDv = mine?.length === 1;
  const bl = useBoLoc({ loai, ncc, the, find, donVi }, (v) => { setLoai(v.loai); setNcc(v.ncc); setThe(v.the); setFind(v.find); if (v.donVi !== donVi) { setDonVi(v.donVi); setSel(null); } },
    { loai: '', ncc: '', the: '' as typeof the, find: '', donVi: motDv ? mine![0]! : '' });
  const { t } = useT();
  const ch = useChonDong(rows, (r) => r.code);
  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const [moNhap, setMoNhap] = useState(false);
  const [moMauDk, setMoMauDk] = useState(false); // [2026-12-16 Nguyễn Văn Thủy] HD-DK — danh mục mẫu điều khoản (đóng góp)
  const { can } = useAuth();
  const loaiNhap = base !== DM_BASE ? nhapLoai('hop-dong-mua') : undefined;
  const nb = useNutBang();
  const dsThe: MucTrangThai<typeof the>[] = ([['', 'Tất cả', 'Mọi hợp đồng'], ['draft', 'Nháp', 'Đang soạn, chưa gửi duyệt'], ['pending', 'Chờ duyệt', 'Đã gửi, chờ người có quyền duyệt'], ['active', 'Đang hiệu lực', 'Đã duyệt, còn hạn trên 30 ngày'], ['soon', 'Sắp hết hiệu lực', 'Hết hiệu lực trong 30 ngày tới hoặc đã hết hạn mà chưa thanh lý']] as [typeof the, string, string][])
    .map(([key, ten, title]) => ({ key, ten, title, so: demThe(key) }));
  const themHd = { key: 'hop-dong', label: 'Thêm hợp đồng', onClick: () => navigate(hopDongMoiPath(ncc || undefined, base, loai || undefined)) };
  const loaiChon = [{ code: '', ten: 'Tất cả' }, ...loaiDs.map((t) => ({ code: t.code, ten: `${t.flags.ma} · ${t.name}` }))];
  const body = (
      <div className={embedded ? '' : 'card'}>
        <ThanhDanhSach huongDan={allTypes ? 'hop-dong' : 'mua-hang-hop-dong'} thayDauTrang={!embedded} inDs={false} bang={nb}
          lamMoi={() => { void q.refetch(); if (theoDv) void qDv.refetch(); }}
          them={tt.update ? { chinh: themHd, luaChon: can('settings:write') ? [{ key: 'mau-dk', label: 'Mẫu điều khoản bổ sung', onClick: () => setMoMauDk(true) }] : [] } : undefined}
          /* [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — nhập hàng loạt hợp đồng mua từ Excel (đóng góp) */
          nhapExcel={tt.update && loaiNhap ? () => setMoNhap(true) : undefined}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: tt.update ? <>
            {/* [2026-11-19 12:00 AM Nguyễn Văn Thủy] nhân bản hợp đồng đang chọn: chép thông tin, hàng hoá, điều khoản sang hợp đồng mới (đóng góp) */}
            <button className="btn btn-sm" disabled={!mot} title={mot ? `Nhân bản hợp đồng ${mot.code}: chép thông tin, hàng hoá, điều khoản — nhập số hợp đồng mới rồi Ghi` : 'Chọn một hợp đồng để nhân bản'} onClick={() => mot && navigate(hopDongNhanBanPath(mot.code, base))}><Copy size={13} /> Nhân bản</button>
          </> : null }}
          boLoc={bl.boLoc(<>
            {coDonVi && !motDv && <div className="field"><label>Đơn vị</label>
              <DanhSachDonViCay value={bl.nhap.donVi} allowed={mine} dauDs={mine?.length ? undefined : { nhan: 'Toàn công ty', onClick: () => bl.dat('donVi', '') }} onPick={(c) => bl.dat('donVi', cay.index.get(c)?.parentCode ? c : '')} /></div>}
            <div className="field"><label>{t('ketoan:status')}</label>
              <select className="select input" value={bl.nhap.the} onChange={(e) => bl.dat('the', e.target.value as typeof the)}>{dsThe.map((m) => <option key={m.key} value={m.key} title={m.title}>{m.ten} ({m.so})</option>)}</select></div>
            <input className="input" placeholder="Tìm số hợp đồng, tên, nhà cung cấp…" value={bl.nhap.find} onChange={(e) => bl.dat('find', e.target.value)} />
            {loaiDs.length > 1 && <div className="field"><label>Loại hợp đồng</label>
              <select className="select input" value={bl.nhap.loai} onChange={(e) => bl.dat('loai', e.target.value)}>{loaiChon.map((t) => <option key={t.code} value={t.code}>{t.ten}</option>)}</select></div>}
            <div className="field"><label>{allTypes ? 'Đối tác' : 'Nhà cung cấp'}</label>
              <PartnerPicker value={bl.nhap.ncc} onChange={(c) => bl.dat('ncc', c)} kind={allTypes ? undefined : 'supplier'} placeholder={allTypes ? 'Chọn đối tác' : 'Chọn nhà cung cấp'} /></div>
          </>)} />
        {moMauDk && <DanhMucMauDk onClose={() => setMoMauDk(false)} />}
        {moNhap && loaiNhap && <NhapExcelWizard loai={loaiNhap} onClose={() => setMoNhap(false)} />}
        {theoDv && <GoiY style={{ margin: '0 12px 8px' }}>Đang xem theo đơn vị <b>{donVi} — {cay.index.get(donVi)?.name ?? ''}</b>: <b>{all.length}</b> hợp đồng đang hiệu lực áp dụng cho đơn vị{tongHd > all.length ? <> (ẩn {tongHd - all.length} hợp đồng chưa duyệt hoặc không có đơn vị này trong phạm vi áp dụng)</> : null}. Chọn một dòng để xem đăng ký, chính sách và điều kiện lập đơn mua. Bấm <b>Toàn công ty</b> để xem mọi hợp đồng.</GoiY>}
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading || (theoDv && qDv.isLoading) ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey={allTypes ? 'dm-hop-dong-chung-3' : 'mh-hop-dong-3'} rows={rows} rowKey={(r) => r.code} columns={[ch.cot, ...columns]} exportName="hop-dong-mua-hang" exportTitle="HỢP ĐỒNG MUA HÀNG"
            onSelect={setSel} onRowDoubleClick={(r) => navigate(hopDongPath(r.code, undefined, base))} footerLabel="Cộng" rowClassName={(r) => (tinhTrangHd(r) === 'expired' ? 'mh-row-warn' : r.status !== 'active' ? 'muted' : '')}
            emptyText={all.length ? 'Không có hợp đồng khớp bộ lọc' : allTypes ? 'Chưa có hợp đồng — bấm "Thêm hợp đồng"' : 'Chưa có hợp đồng mua — bấm "Thêm hợp đồng"'} />
        )}
      </div>
  );
  const dvSel = theoDv && sel ? dvMap.get(sel.code) : undefined;
  const panel = dvSel ? <ChiTietApDung key={`${donVi}|${dvSel.code}`} row={dvSel} cn={donVi} tenCn={cay.index.get(donVi)?.name ?? donVi} coSua={Boolean(tt.update)} coDuyet={Boolean(tt.approve)}
    onOpen={() => navigate(hopDongPath(dvSel.code, undefined, base))} onKhaiGia={() => navigate(`${hopDongPath(dvSel.code, 'gia', base)}&donvi=${encodeURIComponent(donVi)}`)} onOrder={() => navigate(`/mua-hang/tong-hop?moi=order&ncc=${encodeURIComponent(dvSel.partnerCode)}&hd=${encodeURIComponent(dvSel.code)}`)}
    onChanged={() => { void qc2.invalidateQueries({ queryKey: ['mua-hang', 'branch-contracts'] }); void qc2.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] }); }} /> : null;
  if (embedded) return body;
  return (
    <>
      {allTypes
        ? <PageHeader title="Hợp đồng" code="ACC25" helpKey="hop-dong" subtitle="Một danh mục cho mọi loại hợp đồng: mua, bán, dịch vụ, thuê, trưng bày, sàn TMĐT… — trường hiện theo Loại hợp đồng" />
        : <PageHeader title="Hợp đồng mua hàng" code="MH29" helpKey="mua-hang-hop-dong" subtitle="Ký hợp đồng với NCC → khai giá mua, chính sách thuộc hợp đồng → đơn đặt hàng tự lấy theo hợp đồng" />}
      {body}
      {panel}
    </>
  );
}

const empty = hopDongTrong;
// [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11 "khai là dùng": ô chỉ để ghi chú (địa điểm giao, vận chuyển, phạt, lãi chậm, ghi chú đổi trả, người ký, đơn vị ký,
// người phụ trách) phần mềm không dùng → bỏ khỏi form; nội dung cũ chuyển thành dòng Điều khoản khác (lưu lần sau), không mất (đóng góp)
const ghiChuCu = (c: ContractRow): { title: string; content: string }[] => ([
  ['Người ký bên bán', c.signerSeller], ['Người ký bên mua', c.signerBuyer], ['Đơn vị ký', c.signingUnit], ['Người phụ trách', c.owner], ['Địa điểm giao hàng', c.deliveryPlace],
  ['Chi phí vận chuyển', c.freightBy === 'seller' ? 'Bên bán chịu' : c.freightBy === 'buyer' ? 'Bên mua chịu' : ''], ['Phạt vi phạm', c.penaltyPct ? `${c.penaltyPct}%` : ''],
  ['Lãi chậm thanh toán', c.lateInterestPct ? `${c.lateInterestPct}%/năm` : ''], ['Đổi trả', c.returnTerms],
] as [string, string][]).filter(([, x]) => x && x.trim()).filter(([t]) => !c.otherTerms.some((o) => o.title === t)).map(([title, content]) => ({ title, content }));
const fromRow = (c: ContractRow): ContractInput & { code: string } => ({ code: c.code, type: c.type, signingUnit: c.signingUnit, owner: c.owner, valueMode: c.valueMode, planMode: c.planMode ?? '', planValues: c.planValues ?? {}, otherTerms: [...c.otherTerms, ...ghiChuCu(c)], autoRenew: c.autoRenew, custom: c.custom,
  returnPct: c.returnPct, returnDays: c.returnDays, returnDateMin: c.returnDateMin, returnDateMax: c.returnDateMax, returnBrandPct: c.returnBrandPct ?? {}, returnQtyPct: c.returnQtyPct ?? null, deposit: c.deposit, branchCreditMax: c.branchCreditMax, txLimit: c.txLimit, renewNoticeDays: c.renewNoticeDays, name: c.name, partnerCode: c.partnerCode, status: c.status, branchCodes: c.branchCodes, brandCodes: c.brandCodes, skus: c.skus, note: c.note,
  signedDate: c.signedDate, startDate: c.startDate, endDate: c.endDate, value: c.value, pricesIncludeVat: c.pricesIncludeVat, vatRate: c.vatRate, signerSeller: c.signerSeller, signerBuyer: c.signerBuyer, deliveryPlace: c.deliveryPlace, freightBy: c.freightBy as ContractInput['freightBy'],
  // ô cũ giữ nguyên giá trị (hợp đồng đã duyệt không cho đổi các ô này ngoài phụ lục) — chỉ không hiện trên form, nội dung hiện ở Điều khoản bổ sung
  returnTerms: c.returnTerms, penaltyPct: c.penaltyPct, lateInterestPct: c.lateInterestPct, liquidatedDate: c.liquidatedDate, liquidationNote: c.liquidationNote });

/** Đường dẫn trang một hợp đồng (số hợp đồng có "/" nên để ở tham số). */
const MH_BASE = '/mua-hang/hop-dong';
const DM_BASE = '/danh-muc/hop-dong';
export const hopDongPath = (code: string, buoc?: Buoc, base = MH_BASE) => `${base}/chi-tiet?so=${encodeURIComponent(code)}${buoc ? `&buoc=${buoc}` : ''}`;
/** Nhân bản: hợp đồng mới chép từ hợp đồng <code>. */
export const hopDongNhanBanPath = (code: string, base = MH_BASE) => `${base}/chi-tiet?moi=1&nhan-ban=${encodeURIComponent(code)}`;
export const hopDongMoiPath = (ncc?: string, base = MH_BASE, loai?: string) => `${base}/chi-tiet?moi=1${ncc ? `&ncc=${encodeURIComponent(ncc)}` : ''}${loai ? `&loai=${encodeURIComponent(loai)}` : ''}`;

/** Đường dẫn cũ ?buoc= (8 bước) vẫn mở đúng thẻ mới. */
type Buoc = 'thong-tin' | 'hang-hoa' | 'dieu-khoan' | 'gia' | 'ky-tt' | 'dang-ky' | 'phu-luc' | 'scan' | 'chung-tu';
type The = 'hop-dong' | 'gia' | 'chi-nhanh' | 'thuc-hien' | 'bao-cao' | 'lich-su' | 'nhat-ky' | 'thanh-ly';
/** Màn riêng (không thuộc trang cuộn liền): mở thay trang, có nút quay lại. */
const THE_PHU = new Set<string>(['lich-su', 'nhat-ky', 'thanh-ly']);
const THE_TU_BUOC: Record<Buoc, The> = { 'thong-tin': 'hop-dong', 'dieu-khoan': 'hop-dong', scan: 'hop-dong', 'hang-hoa': 'gia', gia: 'gia', 'ky-tt': 'gia', 'dang-ky': 'chi-nhanh', 'phu-luc': 'lich-su', 'chung-tu': 'thuc-hien' };
/** Điều khoản trên form chỉ đổi bằng phụ lục sau khi duyệt (máy chủ: LOCKED_AFTER_APPROVAL). */
// [2026-11-30 08:00 AM Nguyễn Văn Thủy] hợp đồng đã duyệt: MỌI nội dung đổi qua phụ lục (không sửa đè), gồm tên, mô tả, điều khoản bổ sung, hàng hoá, phạm vi (đóng góp)
const KHOA_DUYET = ['endDate', 'value', 'valueMode', 'returnPct', 'returnDays', 'returnDateMin', 'returnDateMax', 'returnBrandPct', 'returnQtyPct', 'deposit', 'txLimit', 'autoRenew', 'renewNoticeDays', 'name', 'note', 'otherTerms', 'brandCodes', 'skus', 'branchCodes', 'pricesIncludeVat', 'vatRate'] as const;
const NHAN_KHOA: Record<string, string> = { endDate: 'Hiệu lực đến', value: 'Giá trị hợp đồng', valueMode: 'Kiểu giá trị', returnPct: 'Đổi trả tối đa %', returnDays: 'Đổi trả trong (ngày)', returnDateMin: 'Date hàng trả còn từ (ngày)', returnDateMax: 'Date hàng trả còn đến (ngày)', returnBrandPct: 'Đổi trả tối đa % theo nhãn', returnQtyPct: 'Số lượng trả tối đa % từng mã', deposit: 'Tiền đặt cọc', txLimit: 'Hạn mức mỗi giao dịch', autoRenew: 'Tự gia hạn', renewNoticeDays: 'Báo trước gia hạn (ngày)', name: 'Tên hợp đồng', note: 'Mô tả hợp đồng', otherTerms: 'Điều khoản bổ sung', brandCodes: 'Nhãn hàng theo hợp đồng', skus: 'Mặt hàng theo hợp đồng', branchCodes: 'Phạm vi áp dụng (đơn vị)', pricesIncludeVat: 'Giá ghi trên hợp đồng gồm thuế', vatRate: 'Thuế suất quy đổi %' };

// [2026-11-19 12:00 AM Nguyễn Văn Thủy] trang một hợp đồng mua — menu bước bên trái, mỗi bước một việc; thay hộp thoại nhiều thẻ (đóng góp)
/**
 * TRANG HỢP ĐỒNG MUA HÀNG (mở từ MH29, hồ sơ NCC): /mua-hang/hop-dong/chi-tiet?so=<số> | ?moi=1&ncc=<mã NCC>.
 *   1 Thông tin · 2 Hàng hoá · 3 Điều khoản · 4 Giá mua và chính sách · 5 Bản scan và thanh lý · 6 Chứng từ và công nợ.
 * Bước 1, 2, 3, 5 (phần thanh lý): xem trước, bấm Sửa → Ghi một lần. Bước 4, 6 dùng bảng có sẵn, ghi tại chỗ (cần ghi hợp đồng trước).
 */
export function HopDongChiTietPage() {
  // Đổi hợp đồng / sang nhân bản trên cùng trang: dựng lại từ đầu (trạng thái sửa, dữ liệu nạp).
  const [params] = useSearchParams();
  return <ChiTietHopDong key={params.get('so') ?? `moi|${params.get('nhan-ban') ?? ''}|${params.get('ncc') ?? ''}`} />;
}

function ChiTietHopDong() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const base = useLocation().pathname.startsWith(DM_BASE) ? DM_BASE : MH_BASE;
  const loaiHd = useContractTypes();
  const tt = useScreenActions('mua-hang.hop-dong');
  const qc = useQueryClient();
  const names = useNames();
  const code = params.get('so') ?? '';
  const isNew = !code;
  const the: The = (params.get('the') as The) || THE_TU_BUOC[params.get('buoc') as Buoc] || 'hop-dong';
  // [2026-12-03 09:00 AM Nguyễn Văn Thủy] HD — trang cuộn liền: chuyển phần = cuộn tới phần đó; lịch sử điều chỉnh / nhật ký / thanh lý vẫn đổi màn qua ?the= (đóng góp)
  const [denPhan, setDenPhan] = useState<{ id: string; n: number } | null>(() => (the !== 'hop-dong' && !THE_PHU.has(the) ? { id: the, n: 0 } : null));
  const setThe = (t: The) => {
    if (THE_PHU.has(t) || THE_PHU.has(the)) setParams((x) => { const n = new URLSearchParams(x); n.set('the', t); n.delete('buoc'); return n; }, { replace: true });
    if (!THE_PHU.has(t)) setDenPhan({ id: t, n: Date.now() });
  };
  // thanh thao tác (Ghi / Huỷ / Sửa…) dính trên đầu khi cuộn; menu các phần dính ngay dưới nó
  const dauRef = useRef<HTMLDivElement>(null);
  const [caoDau, setCaoDau] = useState(0);
  useEffect(() => {
    const el = dauRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setCaoDau(el.offsetHeight + 10));
    ro.observe(el);
    return () => ro.disconnect();
  });
  const [bao, setBao] = useState('');
  const [taoDt, setTaoDt] = useState(false);
  const [moDc, setMoDc] = useState(false);
  const det = useQuery({ queryKey: ['mua-hang', 'contract', code], enabled: Boolean(code), queryFn: () => purchaseApi.contract(code) });
  // số kỳ thanh toán đã lập — cho trạng thái bước Kỳ thanh toán (cùng khoá truy vấn với khối Kỳ thanh toán, không tải hai lần)
  const attQ = useQuery({ queryKey: ['mua-hang', 'att', 'contract', code], enabled: Boolean(code), queryFn: () => purchaseApi.attachments('contract', code) });
  // [2026-12-03 11:00 AM Nguyễn Văn Thủy] HD — V2: hồ sơ / nhận diện / lịch sử / nhật ký mở ở ngăn trên màn (không chen vào phần khai báo); kỳ thanh toán chưa có thì hiện trạng thái trống gọn (đóng góp)
  const [hoSo, setHoSo] = useState<'tep' | 'scan' | 'vb' | 'pl' | 'nk' | null>(null);
  const [lapTay, setLapTay] = useState(false);
  const kyQ = useQuery({ queryKey: ['contract-schedules', code], enabled: Boolean(code), queryFn: () => api.get<unknown[]>(`/api/v1/contracts/${encodeURIComponent(code)}/schedules`) });
  const [v, setV] = useState<(ContractInput & { code: string }) | null>(null);
  const [editing, setEditing] = useState(isNew);
  const [thanhLy, setThanhLy] = useState(false);
  // [2026-11-30 04:00 AM Nguyễn Văn Thủy] GĐ15 theo ảnh mẫu: thẻ Thông tin hợp đồng ở chế độ xem = nhãn – giá trị dạng chữ (XemThongTin); Điều chỉnh / Sửa mới ra form (đóng góp)
  const xemGoc = !editing && !isNew;
  useEffect(() => { if (the === 'thanh-ly') { setThe('hop-dong'); setThanhLy(true); } }, [the]); // eslint-disable-line react-hooks/exhaustive-deps
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // [2026-11-29 10:30 PM Nguyễn Văn Thủy] HD — GĐ6.2: bấm Ghi mà thiếu / sai → tô đỏ đúng ô, nhảy về bước có lỗi (thay nút Ghi mờ + câu chung) (đóng góp)
  const [daKiem, setDaKiem] = useState(false);
  // [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: kết quả AI đã điền vào form — Ghi xong thì đính kèm tệp scan + ghi nhận vào nhật ký nhận diện (đóng góp)
  const [choAi, setChoAi] = useState<ApDungAi | null>(null);
  // điều khoản thanh toán / hạn mức khai ngay lúc thêm mới — tạo chính sách sau khi hợp đồng được ghi
  const [dkMoi, setDkMoi] = useState<DieuKhoanTam>(DK_TRONG);
  const lyDo = useHoiLyDo();
  const branchList = useBranches().data ?? [];
  const cayPv = useCayDonVi();
  // Nạp lại khi đổi hợp đồng / sau khi ghi.
  const loadedFor = useRef('');
  const nhanBan = isNew ? params.get('nhan-ban') ?? '' : '';
  const goc = useQuery({ queryKey: ['mua-hang', 'contract', nhanBan], enabled: Boolean(nhanBan), queryFn: () => purchaseApi.contract(nhanBan) });
  if (isNew && !nhanBan && loadedFor.current !== 'moi') { loadedFor.current = 'moi'; setV({ ...empty(params.get('ncc') ?? '', params.get('loai') || 'goods_supplier'), status: 'draft' }); }
  // Nhân bản: chép thông tin, hàng hoá, điều khoản; số hợp đồng để trống, ngày ký / hiệu lực = hôm nay, bỏ thanh lý. Giá mua, chính sách, tệp không chép.
  if (isNew && nhanBan && goc.data && loadedFor.current !== `nb|${nhanBan}`) { loadedFor.current = `nb|${nhanBan}`; setV({ ...fromRow(goc.data.contract), code: '', name: '', signedDate: today(), startDate: today(), endDate: null, status: 'draft', liquidatedDate: null, liquidationNote: '' }); }
  if (!isNew && det.data && loadedFor.current !== `${code}|${det.dataUpdatedAt}` && !editing) { loadedFor.current = `${code}|${det.dataUpdatedAt}`; setV(fromRow(det.data.contract)); }
  const skuInfo = useQuery({ queryKey: ['mua-hang', 'lookup', (v?.skus ?? []).join(',')], enabled: Boolean(v?.skus.length), staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(v!.skus) });
  const set = (p: Partial<ContractInput & { code: string }>) => setV((x) => (x ? { ...x, ...p } : x));
  if (!v) return <><PageHeader title="Hợp đồng" code={base === DM_BASE ? 'ACC25' : 'MH29'} helpKey="mua-hang-hop-dong" />{det.error || goc.error ? <ErrorBox error={errorText(det.error ?? goc.error)} /> : <Loading />}</>;
  const c = det.data?.contract;
  const xem = xemGoc && Boolean(c);
  const loaiV = loaiHd.byCode.get(v.type);
  const co = loaiV?.flags;
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: theo nhóm nghiệp vụ của loại (Mua, có hàng hoá), không cứng mã loại (đóng góp)
  const laMua = co?.group === 'purchase' && Boolean(co?.hasItems);
  const doiTac = co?.partnerKind ?? 'supplier';
  const tenDoiTac = doiTac === 'any' ? 'đối tác' : DOI_TAC_LOAI[doiTac].toLowerCase();
  const tieuDe = loaiV ? `Hợp đồng ${loaiV.name.charAt(0).toLowerCase()}${loaiV.name.slice(1)}` : 'Hợp đồng';
  const phatLoi = (v.penaltyPct ?? 0) > 8 ? 'Phạt vi phạm tối đa 8% giá trị phần nghĩa vụ bị vi phạm (Điều 301 Luật Thương mại)' : null;
  const lechNhan = v.brandCodes.length > 0 && (skuInfo.data ?? []).some((i) => v.skus.includes(i.sku) && !v.brandCodes.includes(i.brandCode ?? ''));
  const loiO = loiHopDong(v, doiTac !== 'any' ? tenDoiTac : null);
  // [2026-12-16 Nguyễn Văn Thủy] HD-DK — điều khoản bổ sung: dòng mới / sửa thiếu tiêu đề, nội dung hoặc quá giới hạn — báo cạnh ô, không ghi (đóng góp)
  const gocDk = c ? fromRow(c).otherTerms : [];
  const loiDk = loiDieuKhoan(v.otherTerms, gocDk).list;
  const loiBuoc: [Buoc, string][] = [...Object.values(loiO).map((x) => ['thong-tin', x] as [Buoc, string]), ...loiDk.map((x) => ['dieu-khoan', x] as [Buoc, string]),
    ...(phatLoi ? [['dieu-khoan', phatLoi] as [Buoc, string]] : []), ...(lechNhan ? [['hang-hoa', 'Có mặt hàng không thuộc nhãn đã chọn — bỏ mã đó hoặc thêm nhãn'] as [Buoc, string]] : [])];
  const save = async () => {
    if (loiBuoc.length) {
      setDaKiem(true);
      setErr(`Còn ${loiBuoc.length} chỗ chưa đúng: ${loiBuoc.map(([, x]) => x).join('; ')}`);
      ghiLoiForm('purchase/contracts', loiBuoc.map(([, x]) => x), { key: v.code.trim(), code: 'FORM-THIEU' });
      // bấm Ghi mà thiếu: cuộn tới ô lỗi đầu tiên và đặt con trỏ vào đó
      setThe(THE_TU_BUOC[loiBuoc[0]![0]]);
      window.setTimeout(() => { const o = document.querySelector<HTMLElement>('.dsl .o-loi input, .dsl .o-loi select, .dsl .o-loi textarea'); if (o) { o.scrollIntoView({ block: 'center', behavior: 'smooth' }); o.focus({ preventScroll: true }); } }, 80);
      return;
    }
    setDaKiem(false);
    setBusy(true); setErr('');
    try {
      const { code: so, ...body } = v;
      await purchaseApi.saveContract(so.trim(), isNew, { ...body, ...(choAi ? { aiScan: choAi.aiScan } : {}), signedDate: body.signedDate || null, startDate: body.startDate || null, endDate: body.endDate || null, liquidatedDate: body.liquidatedDate || null });
      if (choAi) {
        const loiTep: string[] = [];
        for (const f of choAi.tep) {
          try { await purchaseApi.addAttachment({ ownerType: 'contract', ownerId: so.trim(), kind: 'hop_dong', fileName: f.name, mime: f.type, dataBase64: await tepBase64(f), note: 'Bản scan hợp đồng — nhận diện bằng AI' }); }
          catch (e) { loiTep.push(`${f.name}: ${errorText(e)}`); }
        }
        // nuot-loi: chỉ là dòng ghi nhận ở lịch sử nhận diện — hợp đồng đã ghi xong, không chặn người dùng vì dòng này
        await aiApi.apDung(choAi.aiScan.id, so.trim(), choAi.apVao, choAi.suaLai).catch(() => undefined);
        setChoAi(null);
        if (loiTep.length) setBao(`Đã ghi hợp đồng; chưa đính kèm được: ${loiTep.join('; ')} — đính kèm lại ở Hồ sơ đính kèm.`);
      }
      if (isNew) {
        const loiDk = await ghiDieuKhoanMoi(dkMoi, { partnerCode: v.partnerCode, contractCode: so.trim(), start: body.startDate || null, end: body.endDate || null, tenNcc: names.partnerName(v.partnerCode) || v.partnerCode });
        setDkMoi(DK_TRONG);
        if (loiDk.length) setBao(`Đã ghi hợp đồng; chưa tạo được ${loiDk.join('; ')} — thiết lập lại ở Điều khoản hợp đồng.`);
        void qc.invalidateQueries({ queryKey: ['mua-hang'] });
      }
      void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] });
      await qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] });
      setEditing(false);
      if (isNew) navigate(hopDongPath(so.trim(), co?.hasItems || co?.hasSchedule ? 'gia' : 'thong-tin', base), { replace: true });
    } catch (e) { setErr(errorText(e)); ghiLoiForm('purchase/contracts', [errorText(e)], { key: v.code.trim(), code: 'HD-GHI' }); } finally { setBusy(false); }
  };
  const cancel = () => { setErr(''); setBao(''); setDaKiem(false); if (isNew) navigate(-1); else { setEditing(false); if (c) setV(fromRow(c)); } };
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: Gửi duyệt · Duyệt · Từ chối · Huỷ (đóng góp)
  const chuyen = async (act: 'submit' | 'approve' | 'reject' | 'cancel') => {
    if (act === 'submit' && co?.hasSchedule && kyQ.data && !kyQ.data.length && !window.confirm('Hợp đồng chưa lập kỳ thanh toán. Vẫn gửi duyệt?')) return;
    const reason = act === 'reject' || act === 'cancel' ? await lyDo.hoi(act === 'reject' ? { title: `Từ chối hợp đồng ${code}`, label: 'Lý do từ chối', placeholder: 'Người lập sẽ thấy để sửa rồi gửi duyệt lại' } : { title: `Huỷ hợp đồng ${code}`, label: 'Lý do huỷ', note: 'Hợp đồng đã huỷ không lập chứng từ theo được nữa.' }) : '';
    if (reason === null) return;
    if (act === 'approve' && !window.confirm(`Duyệt hợp đồng ${code}? Hợp đồng chuyển sang Đang hiệu lực, lập chứng từ theo hợp đồng được.`)) return;
    setBusy(true); setErr('');
    try {
      await purchaseApi.contractAction(code, act, reason);
      void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] });
      await qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] });
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  // [2026-11-30 02:30 AM Nguyễn Văn Thủy] HD — GĐ13 (giai đoạn 2 UX): 8 bước → 3 THẺ (Hợp đồng · Giá và chính sách · Chi nhánh); phụ lục = nút Điều chỉnh
  // (sửa trên form, Ghi → bảng Trước/Sau + hiệu lực + lý do → tự lập phụ lục); chứng từ & công nợ = Xem thực hiện; nhật ký, thanh lý, lịch sử điều chỉnh ở menu ⋯ (đóng góp)
  const dieuChinh = !isNew && c?.status === 'active';
  const giaText = c ? (c.skus.length ? `${c.pricedItems}/${c.skus.length}` : String(c.pricedItems)) : '';
  const doiKhoa = c ? KHOA_DUYET.filter((k) => JSON.stringify((v as unknown as Record<string, unknown>)[k] ?? null) !== JSON.stringify((fromRow(c) as unknown as Record<string, unknown>)[k] ?? null)) : [];
  const xemPhu: Record<string, string> = { 'lich-su': 'Lịch sử điều chỉnh', 'nhat-ky': 'Nhật ký nghiệp vụ' };
  const ghi = () => { if (dieuChinh && doiKhoa.length) { if (loiBuoc.length) { void save(); return; } setMoDc(true); } else void save(); };
  const hieuLuc = c ? `${dmy(c.startDate ?? undefined) || '…'} – ${dmy(c.endDate ?? undefined) || 'không thời hạn'}` : '';
  // [2026-12-03 09:00 AM Nguyễn Văn Thủy] HD — các phần của trang hợp đồng cho khung khai báo dùng chung (DocumentSectionLayout) (đóng góp)
  const khungSua = (noiDung: ReactNode, style?: CSSProperties) => (
    <fieldset disabled={!editing} title={editing ? undefined : 'Chế độ xem — bấm Sửa / Điều chỉnh để chỉnh sửa'} className={editing ? '' : 'view-plain'} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, ...style }} onDoubleClick={() => !editing && tt.update && c?.status !== 'pending' && setEditing(true)}>{noiDung}</fieldset>);
  const canGhi = (viec: string) => (
    <div className="hd-can-ghi"><span className="muted">{viec} khai sau khi hợp đồng được ghi (số hợp đồng, {tenDoiTac}, hiệu lực).</span>
      {tt.update && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={ghi}>Ghi hợp đồng</button>}</div>);
  const kyTrong = Boolean(c && co?.hasSchedule && kyQ.data && !kyQ.data.length && !lapTay);
  const tenGia = laMua ? 'Giá và chính sách' : co?.hasItems ? 'Hàng hoá' : 'Kỳ thanh toán';
  const phanThongTin: PhanTaiLieu = {
    id: 'hop-dong', ten: 'Thông tin hợp đồng', phuDe: 'Thông tin chung, điều khoản thanh toán, đổi trả',
    tomTat: [v.code, v.partnerCode ? names.partnerName(v.partnerCode) || v.partnerCode : '', loaiV?.name ?? '', `hiệu lực ${dmy(v.startDate ?? undefined) || '…'} – ${dmy(v.endDate ?? undefined) || 'không thời hạn'}`, v.value ? `${vnd(v.value)} đ` : ''].filter(Boolean).join(' · '),
    trangThai: daKiem && loiBuoc.length ? 'loi' : !isNew || !Object.keys(loiO).length ? 'xong' : 'chua-xong',
    ghiChu: daKiem && loiBuoc.length ? loiBuoc.map(([, x]) => x).join('; ') : isNew && Object.keys(loiO).length ? `Còn thiếu: ${Object.values(loiO).join('; ')}` : undefined,
    noiDung: <>
      {xem && c ? <XemThongTin c={c} v={v} laMua={laMua} coDoiTra={laMua} />
        : khungSua(<><h4 className="mh-h4">Thông tin chung</h4>
          <ThongTinHopDong v={v} set={set} isNew={isNew} khoaNcc={Boolean(params.get('ncc'))} branchList={branchList} khoaLoai={base === MH_BASE} coDuyet={tt.approve} loi={daKiem ? loiO : undefined} trang khoaSauDuyet={dieuChinh} /></>)}
      {!xem && laMua && <>
        <h4 className="mh-h4" style={{ marginTop: 14 }}>Điều khoản hợp đồng</h4>
        {c && !isNew ? <CongNoDieuKhoan partnerCode={c.partnerCode} contractCode={code} start={c.startDate ?? undefined} end={c.endDate ?? undefined} readOnly={c.status === 'liquidated' || !tt.update} gon />
          : <DieuKhoanMoi value={dkMoi} onChange={setDkMoi} partnerCode={v.partnerCode} />}
      </>}
      {!xem && khungSua(<>
        <details className="hd-nhom" open={Boolean(v.returnPct || v.returnQtyPct || Object.keys(v.returnBrandPct ?? {}).length || v.returnDays || v.returnDateMin || v.returnDateMax || v.deposit || v.txLimit || v.autoRenew)}>
          <summary className="mh-h4" title="Căn cứ kiểm soát chứng từ trả lại hàng, theo dõi tiền đặt cọc, cảnh báo gia hạn">{laMua ? 'Điều kiện đổi trả' : 'Điều khoản khác của loại hợp đồng'}{v.returnPct || v.returnQtyPct || Object.keys(v.returnBrandPct ?? {}).length || v.returnDays ? <span className="muted" style={{ fontWeight: 400 }}> · đã thiết lập</span> : null}</summary>
          <div className="hd-grid">
            {laMua && <Field label="Đổi trả tối đa (% giá trị)" tip="Tính riêng từng nhãn: tổng tiền trả của nhãn vượt % này trên giá trị đã nhập của nhãn → cảnh báo / chặn duyệt (mức ở Cài đặt mua hàng MH12). Nhãn khác mức thì khai ở dòng Riêng từng nhãn"><NumInput value={v.returnPct ?? 0} decimals={2} onChange={(n) => set({ returnPct: n || null })} /></Field>}
            {/* [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — khống chế số lượng trả từng mã + % riêng từng nhãn (đóng góp) */}
            {laMua && <Field label="Số lượng trả tối đa (% từng mã)" tip="Tổng số lượng trả của một mã vượt % này trên số lượng đã nhập của mã đó (quy về ĐVT nhỏ nhất) → cảnh báo / chặn duyệt. Trống = không kiểm"><NumInput value={v.returnQtyPct ?? 0} decimals={2} onChange={(n) => set({ returnQtyPct: n || null })} /></Field>}
            {laMua && <Field label="Đổi trả trong (ngày)" tip="Phiếu trả hàng lập quá số ngày này kể từ phiếu nhập gốc → cảnh báo / chặn duyệt"><NumInput value={v.returnDays ?? 0} decimals={0} onChange={(n) => set({ returnDays: n || null })} /></Field>}
            {/* [2026-12-12 09:00 AM Nguyễn Văn Thủy] DOITRA — date hàng trả còn từ … đến … ngày (đóng góp) */}
            {laMua && <Field label="Date hàng trả còn (ngày)" tip="Hạn dùng còn lại của hàng trả tại ngày trả phải nằm trong khoảng này (NCC chỉ nhận hàng còn date dài: khai Từ; chỉ nhận hàng cận date: khai Đến). Trống = không kiểm"><span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><NumInput value={v.returnDateMin ?? 0} decimals={0} onChange={(n) => set({ returnDateMin: n || null })} placeholder="từ" /><span className="muted">–</span><NumInput value={v.returnDateMax ?? 0} decimals={0} onChange={(n) => set({ returnDateMax: n || null })} placeholder="đến" /></span></Field>}
            {laMua && <div className="full"><PctTheoNhan v={v} set={set} /></div>}
            {v.type === 'retail' && <Field label="Hạn mức mỗi giao dịch" tip="Đơn đặt / phiếu nhập (chưa thuế) vượt số này phải duyệt ngoại lệ (bỏ trống = không giới hạn)"><NumInput value={v.txLimit ?? 0} decimals={0} onChange={(n) => set({ txLimit: n || null })} /></Field>}
            {co?.hasDeposit && <Field label="Tiền đặt cọc" tip="Số tiền cọc theo hợp đồng — kỳ đặt cọc ở thẻ Kỳ thanh toán"><NumInput value={v.deposit ?? 0} decimals={0} onChange={(n) => set({ deposit: n || null })} /></Field>}
            {co?.hasRenewal && <>
              <Field label="Gia hạn"><label className="checkbox"><input type="checkbox" checked={v.autoRenew} onChange={(e) => set({ autoRenew: e.target.checked })} /> Tự gia hạn khi hết hạn</label></Field>
              <Field label="Báo trước (ngày)" tip="Nghiệp vụ cần xử lý báo hợp đồng sắp hết hạn trước số ngày này (trống = 30 ngày)"><NumInput value={v.renewNoticeDays ?? 0} decimals={0} onChange={(n) => set({ renewNoticeDays: n || null })} /></Field>
            </>}
          </div>
        </details>
        <details className="hd-nhom" open={v.otherTerms.length > 0}>
          <summary className="mh-h4" title="Nội dung đặc thù chưa có ô riêng (giao hàng, vận chuyển, phạt, lãi chậm trả, livestream, trưng bày…) — văn bản ghi trên hợp đồng, phần mềm không tự tính">Điều khoản bổ sung <span className="muted" style={{ fontWeight: 400 }}>({v.otherTerms.length})</span></summary>
          <div className="hd-grid"><DieuKhoanBoSung ds={v.otherTerms} onChange={(x) => set({ otherTerms: x })} goc={gocDk} daKiem={daKiem} /></div>
        </details>
      </>, { marginTop: 14 })}
      {!xem && !isNew && <div style={{ marginTop: 14 }}><h4 className="mh-h4">Hồ sơ đính kèm</h4><TepDinhKem ownerType="contract" ownerId={code} defaultKind="hop_dong" simple /></div>}
    </>,
  };
  const phanGia: PhanTaiLieu | null = co?.hasItems || co?.hasSchedule ? {
    id: 'gia', ten: tenGia, phuDe: laMua ? 'Bảng giá mua, chiết khấu, thưởng' : co?.hasItems ? 'Mặt hàng theo hợp đồng' : 'Lịch thanh toán theo kỳ', mo: isNew && (laMua || !co?.hasItems),
    ...(!laMua && !co?.hasItems && c ? { trangThai: (kyQ.data?.length ? 'xong' : 'trong') as TrangThaiPhan, moTa: kyQ.data ? (kyQ.data.length ? `${kyQ.data.length} kỳ thanh toán` : 'Chưa lập lịch thanh toán') : undefined, tomTat: kyQ.data?.length ? `${kyQ.data.length} kỳ thanh toán` : 'Chưa lập lịch thanh toán' } : {}),
    ...(laMua && c ? { trangThai: c.pricedItems > 0 ? 'xong' as const : 'trong' as const, moTa: c.skus.length ? `${giaText} mặt hàng có giá` : c.pricedItems ? `${c.pricedItems} dòng giá` : 'chưa khai giá', tomTat: c.skus.length ? `${giaText} mặt hàng có giá` : `${c.pricedItems} dòng giá` } : isNew && (laMua || !co?.hasItems) ? { moTa: 'sau khi ghi hợp đồng', trangThai: 'trong' as const } : {}),
    noiDung: <>
      {co?.hasItems && !laMua && khungSua(<><h4 className="mh-h4">Hàng hoá theo hợp đồng</h4><HangTheoHopDong v={v} set={set} /></>)}
      {c && tt.update && !editing && !kyTrong && <div>
        {det.data?.aiScan && <LapTuScan c={c} nguon={{ id: det.data.aiScan.id, ketQua: det.data.aiScan.ketQua, nhan: 'bản scan hợp đồng' }} coKy={Boolean(co?.hasSchedule)} />}
        {(det.data?.aiPhuLuc ?? []).map((p) => <LapTuScan key={p.id} c={c} nguon={{ id: p.id, ketQua: p.ketQua, nhan: `${(LOAI_VAN_BAN[p.loai] ?? 'văn bản').toLowerCase()}${p.so ? ` ${p.so}` : ''}` }} coKy={Boolean(co?.hasSchedule)} />)}
      </div>}
      {c && laMua && <GiaVaChinhSach phamVi={v.branchCodes} dau={co?.hasItems ? <HangHoaTomTat v={v} set={set} editing={editing} /> : undefined} partnerCode={c.partnerCode} contractCode={code} gomThue={c.pricesIncludeVat} brands={c.brandCodes} skus={c.skus} start={c.startDate ?? undefined} end={c.endDate ?? undefined} readOnly={c.status === 'liquidated'} />}
      {kyTrong && <div className="dsl-trong">
        <CalendarDays size={28} strokeWidth={1.5} />
        <div className="dsl-trong-ten">Chưa lập kỳ thanh toán</div>
        <div>Lập lịch thanh toán theo điều khoản hợp đồng{det.data?.aiScan ? ' — dựng sẵn từ bản scan hoặc lập thủ công' : ''}.</div>
        {tt.update && c?.status !== 'liquidated' && <div className="dsl-trong-nut">
          {c && det.data?.aiScan && <LapTuScan c={c} nguon={{ id: det.data.aiScan.id, ketQua: det.data.aiScan.ketQua, nhan: 'bản scan hợp đồng' }} coKy />}
          <button type="button" className="btn btn-sm" onClick={() => setLapTay(true)}>Lập thủ công</button>
        </div>}
      </div>}
      {c && co?.hasSchedule && !kyTrong && <div style={{ marginTop: laMua ? 14 : 0 }}><KyThanhToan batDauSua={lapTay} code={code} value={c.value} readOnly={c.status === 'liquidated' || !tt.update} hieuLuc={!['draft', 'pending', 'cancelled'].includes(c.status)} co={{ hasAcceptance: co?.hasAcceptance, hasReconcile: co?.hasReconcile, hasDeposit: co?.hasDeposit, group: co?.group }} hd={{ partnerCode: c.partnerCode, partnerName: c.partnerName, deposit: c.deposit, startDate: c.startDate, custom: c.custom }} /></div>}
      {!c && (laMua || co?.hasSchedule) && canGhi(laMua ? 'Bảng giá mua, chính sách (chiết khấu, thưởng)' : 'Kỳ thanh toán')}
    </>,
  } : null;
  // [2026-12-10 kiennt] NT-MH-056 — đổi phạm vi mà giá / chính sách của hợp đồng đã khai cho đơn vị nay ngoài phạm vi: cảnh báo, vẫn ghi (đóng góp)
  const ngoaiPhamVi = (() => {
    const gom = cayPv.phamVi(v.branchCodes);
    if (!gom || !det.data) return [];
    const dem = new Map<string, { gia: number; cs: number }>();
    const them = (b: string, k: 'gia' | 'cs') => { if (gom.includes(b)) return; const x = dem.get(b) ?? { gia: 0, cs: 0 }; x[k]++; dem.set(b, x); };
    for (const r of det.data.prices) if (r.branchCode) them(r.branchCode, 'gia');
    for (const p of det.data.policies) for (const b of scopeBranches(p.scope)) them(b, 'cs');
    return [...dem].map(([b, x]) => `${b}${cayPv.index.get(b) ? ` ${cayPv.index.get(b)!.name}` : ''} (${[x.gia && `${x.gia} dòng giá`, x.cs && `${x.cs} chính sách`].filter(Boolean).join(', ')})`);
  })();
  const phanPhamVi: PhanTaiLieu = {
    id: 'chi-nhanh', ten: 'Phạm vi áp dụng', ...(v.branchCodes.length && !isNew ? { trangThai: 'xong' as const } : {}), phuDe: 'Đơn vị được thực hiện hợp đồng', tomTat: v.branchCodes.length ? `Đơn vị thực hiện: ${v.branchCodes.join(', ')}` : 'Tất cả chi nhánh (mặc định)', moTa: v.branchCodes.length ? `${v.branchCodes.length} đơn vị` : 'Tất cả chi nhánh (mặc định)',
    ...(isNew ? { tiepTuc: tt.update ? { nhan: 'Ghi hợp đồng', onClick: ghi, chinh: true, goiY: 'Khai xong thông tin, điều khoản, phạm vi: ghi hợp đồng (trạng thái Nháp) để lập bảng giá, chính sách' } : false } : {}),
    noiDung: <>
      {khungSua(<div className="hd-grid"><BranchMultiSelect label="Đơn vị được thực hiện hợp đồng" value={v.branchCodes.join(',')} onChange={(x) => set({ branchCodes: x ? x.split(',') : [] })} branches={branchList} /></div>)}
      {ngoaiPhamVi.length > 0 && <div className="alert alert-warn" style={{ marginTop: 10 }}>Giá / chính sách đã khai cho đơn vị ngoài phạm vi áp dụng: {ngoaiPhamVi.join('; ')}. Vẫn ghi được — sửa hoặc ngừng các dòng đó ở phần Giá và chính sách nếu không còn dùng.</div>}
      {c && (co?.hasApplications
        ? <div style={{ marginTop: 14 }}><h4 className="mh-h4">Đăng ký thực hiện hợp đồng</h4><DangKyApDung contract={c} coSua={Boolean(tt.update)} coDuyet={Boolean(tt.approve)} /></div>
        : <div className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>Loại hợp đồng không yêu cầu đăng ký thực hiện: các đơn vị trong phạm vi áp dụng theo điều kiện áp dụng chung.</div>)}
    </>,
  };
  // Smart accordion: xem hợp đồng đã ghi thì phần đã hoàn thành thu gọn sẵn (còn dòng tóm tắt), phần chưa xong đầu tiên mở; tất cả đã xong thì chỉ mở phần đầu
  // [2026-12-11 08:00 AM kiennt] MH29 — thứ tự khai báo: Thông tin → Phạm vi áp dụng → Giá và chính sách (chọn đơn vị trước rồi mới khai giá cho đơn vị) (đóng góp)
  const khaiBaoDs = [phanThongTin, phanPhamVi, ...(phanGia ? [phanGia] : [])];
  const chuaXong = khaiBaoDs.find((p) => p.trangThai !== 'xong')?.id ?? khaiBaoDs[0]!.id;
  if (!isNew && !editing) for (const p of khaiBaoDs) p.thuGonSan = p.trangThai === 'xong' && p.id !== chuaXong && p.id !== denPhan?.id;
  const aiCanhBao = ((det.data?.aiScan?.ketQua.canh_bao ?? []) as { muc?: string }[]).length;
  const soTep = attQ.data?.files.length ?? 0;
  const nhomPhan: NhomPhan[] = [
    { ten: 'Khai báo hợp đồng', khaiBao: true, phan: khaiBaoDs },
    { ten: 'Theo dõi hợp đồng', phan: [
      { id: 'thuc-hien', ten: 'Thực hiện hợp đồng', phuDe: 'Chứng từ, tiến độ, công nợ theo hợp đồng', mo: isNew, luoi: true, moTa: det.data ? (det.data.documents.length ? `${det.data.documents.length} chứng từ` : 'chưa có chứng từ') : 'sau khi ghi hợp đồng',
        noiDung: det.data ? <ChungTuHopDong laMua={laMua} code={code} partnerCode={det.data.contract.partnerCode} active={det.data.contract.status === 'active'} docs={det.data.documents} start={det.data.contract.startDate ?? undefined} />
          : <div className="muted">Chứng từ, thanh toán theo hợp đồng hiện ở đây sau khi hợp đồng được ghi và duyệt.</div> },
      ...(laMua ? [{ id: 'bao-cao', ten: 'Báo cáo liên quan', phuDe: 'Theo dõi giá, chính sách, công nợ', mo: isNew, luoi: true, noiDung: c ? <BaoCaoTab code={code} partnerCode={c.partnerCode} start={c.startDate ?? undefined} /> : <div className="muted">Báo cáo thực hiện hợp đồng có sau khi hợp đồng phát sinh chứng từ.</div> }] : []),
    ] },
    ...(!isNew && c ? [{ ten: 'Hồ sơ và lịch sử', phan: [], muc: [
      { id: 'tep', ten: 'Hồ sơ đính kèm', icon: <Paperclip size={15} />, dem: soTep, onClick: () => setHoSo('tep') },
      ...(det.data?.aiScan ? [{ id: 'scan', ten: 'Kết quả nhận diện', icon: <ScanText size={15} />, canhBao: aiCanhBao, onClick: () => setHoSo('scan') }] : []),
      ...((det.data?.aiPhuLuc ?? []).length ? [{ id: 'vb', ten: 'Văn bản gắn kèm', icon: <FileText size={15} />, dem: (det.data?.aiPhuLuc ?? []).length, onClick: () => setHoSo('vb') }] : []),
      { id: 'pl', ten: 'Lịch sử điều chỉnh', icon: <History size={15} />, onClick: () => setHoSo('pl') },
      { id: 'nk', ten: 'Nhật ký thao tác', icon: <ListChecks size={15} />, onClick: () => setHoSo('nk') },
    ] }] : []),
  ];
  return (
    <>
      {lyDo.hop}
      <PageHeader title={base === DM_BASE ? 'Hợp đồng' : 'Hợp đồng mua hàng'} code={base === DM_BASE ? 'ACC25' : 'MH29'} helpKey="mua-hang-hop-dong" />
      <div ref={dauRef} className="hd-head hd-dinh">
        <button className="btn btn-sm btn-ghost" title="Quay lại" onClick={() => navigate(-1)}><ArrowLeft size={15} /></button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hd-title">{isNew ? (nhanBan ? `Hợp đồng mới — nhân bản từ ${nhanBan}` : `${tieuDe} — thêm mới`) : <><span className="mono">{code}</span>{v.partnerCode ? <> — {c?.partnerName || names.partnerName(v.partnerCode)}</> : null}</>}
            {c && <span style={{ marginLeft: 8 }}>{badge(c)}</span>}{!isNew && editing && <span className="badge badge-warn" style={{ marginLeft: 6 }}>{dieuChinh ? 'Đang điều chỉnh' : 'Đang sửa'}</span>}</div>
          {c && <div className="muted" style={{ fontSize: 12.5 }}>{loaiV?.name ?? ''} · {hieuLuc}{c.approvedBy ? ` · duyệt bởi ${c.approvedBy}` : ''}</div>}
        </div>
        {!isNew && !editing && c?.status === 'draft' && tt.update && <button className="btn btn-primary" disabled={busy} title="Gửi người có quyền duyệt; khi chờ duyệt không sửa được" onClick={() => void chuyen('submit')}>Gửi duyệt</button>}
        {!isNew && c?.status === 'pending' && tt.approve && <><button className="btn btn-primary" disabled={busy} onClick={() => void chuyen('approve')}>Duyệt</button><button className="btn" disabled={busy} title="Trả về Nháp, ghi lý do" onClick={() => void chuyen('reject')}>Từ chối</button></>}
        {tt.update && c?.status !== 'pending' && c?.status !== 'cancelled' && c?.status !== 'liquidated' && (editing
          ? <><button className="btn btn-primary" disabled={busy} title={busy ? 'Đang ghi…' : dieuChinh ? 'Ghi điều chỉnh — thay đổi điều khoản thành phụ lục chờ duyệt (Ctrl + S)' : 'Ghi hợp đồng (Ctrl + S)'} onClick={ghi}>Ghi</button><button className="btn" onClick={cancel}>Huỷ</button></>
          : <button className="btn btn-primary" title={dieuChinh ? 'Hợp đồng đã duyệt: sửa trên form, Ghi thì phần điều khoản thay đổi thành phụ lục (hiệu lực từ ngày, lý do, duyệt)' : 'Sửa hợp đồng'} onClick={() => { setEditing(true); setThe('hop-dong'); }}>{dieuChinh ? 'Điều chỉnh' : 'Sửa'}</button>)}
        {/* [2026-11-30 07:30 AM Nguyễn Văn Thủy] không menu ⋯: việc khác hiện thành nút có chữ (lịch sử điều chỉnh đã ở ngay trang thông tin) (đóng góp) */}
        {tt.update && (isNew || editing) && <NutNhanDienScan loaiHopDong={v.type} onGan={(hd, tb) => { setBao(tb); void qc.invalidateQueries({ queryKey: ['mua-hang'] }); if (isNew) navigate(hopDongPath(hd, 'gia', base)); }} onApply={(x) => { set(x.patch); setChoAi(x); if (isNew && typeof x.patch.paymentTermDays === 'number' && x.patch.paymentTermDays > 0) { const canCu = String((x.aiScan.ketQua.thanh_toan as { can_cu_han?: string } | undefined)?.can_cu_han ?? ''); setDkMoi((d) => ({ ...d, tt: d.tt ?? { basis: /hoá đơn|hoá đơn/i.test(canCu) ? 'invoice_date' : 'receipt_date', days: x.patch.paymentTermDays, workingDays: false, dayType: 'calendar' } })); } setThe('hop-dong'); setBao(`Đã điền ${x.apVao.length} mục từ bản scan — xem lại từng ô rồi bấm Ghi. Chi tiết đầy đủ và tệp scan lưu kèm khi Ghi.`); }} />}
        {!isNew && !editing && tt.update && c && c.status !== 'cancelled' && c.status !== 'liquidated' && <NutNhanDienScan loaiHopDong={v.type} ganVao={code}
          onGan={(_hd, tb) => { setBao(tb); setThe('hop-dong'); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] }); }} />}
        {!isNew && !editing && <>
          {tt.update && <button type="button" className="btn btn-ghost" title="Hợp đồng mới chép thông tin, hàng hoá, điều khoản (giá, chính sách, tệp không chép)" onClick={() => navigate(hopDongNhanBanPath(code, base))}>Nhân bản</button>}
          {tt.update && c?.status === 'active' && <button type="button" className="btn" onClick={() => setThanhLy(true)}>Thanh lý</button>}
          {tt.update && (c?.status === 'draft' || c?.status === 'pending') && <button type="button" className="btn btn-ghost" onClick={() => void chuyen('cancel')}>Huỷ hợp đồng</button>}
        </>}
      </div>
      <ErrorBox error={err || null} />
      {bao && <div className="alert alert-info" style={{ marginBottom: 8 }}>{bao}</div>}
      {/* [2026-12-02 09:00 PM Nguyễn Văn Thủy] HD — đã điền từ bản scan mà chưa có đối tác: tạo đối tác điền sẵn từ bản scan, tạo xong tự chọn (đóng góp) */}
      {isNew && choAi && !v.partnerCode && (() => { const ben = ((choAi.aiScan.ketQua.cac_ben ?? []) as { phia?: string; ten?: string }[]).find((x) => x.phia === 'doi_tac'); return ben?.ten ? (
        <div className="alert alert-warn" style={{ marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center' }}>Bản scan có đối tác <b>{ben.ten}</b> chưa có trong danh mục.
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setTaoDt(true)}>+ Tạo từ bản scan</button></div>) : null; })()}
      {taoDt && choAi && <TaoDoiTac kq={choAi.aiScan.ketQua} loai={v.type} onClose={() => setTaoDt(false)} onDone={(c) => { setTaoDt(false); set({ partnerCode: c }); void qc.invalidateQueries({ queryKey: ['partners'] }); }} />}
      {c?.status === 'pending' && <div className="alert alert-warn" style={{ marginBottom: 8 }}>Chờ duyệt — người gửi: <b>{c.submittedBy || '—'}</b>. Cần điều chỉnh: người phê duyệt chọn Từ chối.</div>}
      {c?.status === 'draft' && c.rejectReason && <div className="alert alert-bad" style={{ marginBottom: 8 }}>Bị từ chối: <b>{c.rejectReason}</b> — sửa rồi Gửi duyệt lại.</div>}
      {c?.status === 'cancelled' && <div className="alert alert-bad" style={{ marginBottom: 8 }}>Đã huỷ{c.cancelReason ? `: ${c.cancelReason}` : ''}.</div>}
      {/* [2026-12-03 09:00 AM Nguyễn Văn Thủy] HD — các bước thành menu dọc bên trái, nội dung nối liền: cuộn tới đâu bước sáng tới đó, bấm bước cuộn tới phần đó,
          không khoá bước sau (thêm mới: phần cần hợp đồng đã ghi có nút Ghi ngay tại chỗ). Lịch sử điều chỉnh / nhật ký vẫn là màn riêng (đóng góp) */}
      {/* [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — tóm tắt từ bản scan luôn ở đầu hồ sơ (không nằm trong phần có thể thu gọn) (đóng góp) */}
      {!xemPhu[the] && !editing && !isNew && det.data?.aiScan && <TomTatHopDong ai={det.data.aiScan.ketQua as Record<string, unknown>} onXem={() => setHoSo('scan')} />}
      {xemPhu[the] ? (
        <div className="card">
          <div className="row" style={{ gap: 8, alignItems: 'center', padding: '8px 12px', borderBottom: '1px solid var(--line, #e5e9f0)' }}>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setThe('hop-dong')}><ArrowLeft size={13} /> Hợp đồng</button><b>{xemPhu[the]}</b>
          </div>
          <div style={{ padding: 12 }}>
            {the === 'lich-su' && c && <PhuLucHopDong contract={c} coSua={Boolean(tt.update)} coDuyet={Boolean(tt.approve)} gon />}
            {the === 'nhat-ky' && !isNew && <LichSu contractCode={code} title="Nhật ký hợp đồng — ghi hợp đồng, giá mua, chính sách, tệp (ai làm, lúc nào, đổi gì)" empty="Chưa có thay đổi nào được ghi." />}
          </div>
        </div>
      ) : <DocumentSectionLayout key={editing ? 'sua' : 'xem'} tieuDe={isNew ? 'Quy trình lập hợp đồng' : 'Hồ sơ hợp đồng'} tren={caoDau} den={denPhan} nhom={nhomPhan} />}
      {hoSo && c && <Drawer title={{ tep: 'Hồ sơ đính kèm', scan: 'Kết quả nhận diện từ bản scan', vb: 'Văn bản gắn kèm', pl: 'Lịch sử điều chỉnh', nk: 'Nhật ký thao tác' }[hoSo] + ` — hợp đồng ${code}`} narrow={hoSo === 'tep' || hoSo === 'nk'} onClose={() => setHoSo(null)}>
        {hoSo === 'tep' && <TepDinhKem ownerType="contract" ownerId={code} defaultKind="hop_dong" simple />}
        {hoSo === 'scan' && det.data?.aiScan && <>{tt.update && <LapTuScan c={c} nguon={{ id: det.data.aiScan.id, ketQua: det.data.aiScan.ketQua, nhan: 'bản scan hợp đồng' }} coKy={Boolean(co?.hasSchedule)} />}<ChiTietNhanDien ai={det.data.aiScan} /></>}
        {hoSo === 'vb' && (det.data?.aiPhuLuc ?? []).map((p) => <details key={p.id} className="hd-nhom" open={(det.data?.aiPhuLuc ?? []).length === 1}>
          <summary className="mh-h4">{LOAI_VAN_BAN[p.loai] ?? 'Văn bản'}{p.so ? ` số ${p.so}` : ''}{p.tieuDe ? ` — ${p.tieuDe}` : ''}
            <span className="muted" style={{ fontWeight: 400 }}> · gắn {new Date(p.ganLuc).toLocaleDateString('vi-VN')} bởi {p.ganBoi}{p.phuLuc ? ` · đã lập phụ lục nháp ${p.phuLuc.so}` : ''}</span></summary>
          {p.phuLucLoi && <div className="muted" style={{ fontSize: 12 }}>Không tự lập phụ lục: {p.phuLucLoi}</div>}
          {tt.update && <LapTuScan c={c} nguon={{ id: p.id, ketQua: p.ketQua, nhan: (LOAI_VAN_BAN[p.loai] ?? 'văn bản').toLowerCase() }} coKy={Boolean(co?.hasSchedule)} />}
          <ChiTietNhanDien ai={{ id: p.id, luc: p.luc, ketQua: p.ketQua }} />
        </details>)}
        {hoSo === 'pl' && <><GoiY style={{ marginBottom: 8 }}>Muốn thay đổi hợp đồng đã duyệt: bấm <b>Điều chỉnh</b>, sửa trực tiếp nội dung rồi <b>Ghi</b> — hệ thống tự lập phụ lục, hỏi ngày áp dụng và lý do, gửi duyệt.</GoiY>
          <PhuLucHopDong contract={c} coSua={Boolean(tt.update)} coDuyet={Boolean(tt.approve)} gon /></>}
        {hoSo === 'nk' && <LichSu contractCode={code} title="" empty="Chưa có thao tác nào được ghi." />}
      </Drawer>}
      {thanhLy && c && det.data && <ThanhLyHopDong c={c} docs={det.data.documents} onClose={() => setThanhLy(false)} onDone={() => { setThanhLy(false); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] }); }} />}
      {moDc && c && <XacNhanDieuChinh code={code} doi={doiKhoa.map((k) => ({ field: k, label: NHAN_KHOA[k] ?? k, truoc: (fromRow(c) as unknown as Record<string, unknown>)[k], sau: (v as unknown as Record<string, unknown>)[k] }))}
        onClose={() => setMoDc(false)} onDone={async (no, gui) => {
          setMoDc(false);
          const conLai = { ...v }; for (const k of doiKhoa) (conLai as unknown as Record<string, unknown>)[k] = (fromRow(c) as unknown as Record<string, unknown>)[k];
          const doiKhac = JSON.stringify(conLai) !== JSON.stringify(fromRow(c));
          if (doiKhac) { const { code: so, ...body } = conLai; await purchaseApi.saveContract(so.trim(), false, { ...body, signedDate: body.signedDate || null, startDate: body.startDate || null, endDate: body.endDate || null, liquidatedDate: body.liquidatedDate || null }); }
          setEditing(false); setBao(`Đã lập điều chỉnh ${no}${gui ? ' và gửi duyệt' : ' (nháp)'} — hợp đồng áp dụng nội dung mới từ ngày áp dụng sau khi được phê duyệt. Tra cứu tại menu ⋯ › Lịch sử điều chỉnh.`);
          void qc.invalidateQueries({ queryKey: ['mua-hang'] });
        }} />}
    </>
  );
}

/** Nhãn hàng + mặt hàng ghi trong hợp đồng (trống cả hai = mọi hàng của NCC). Mã hàng hiện kèm nhãn của mã. */
/** Điều khoản chuẩn (khai ở một nơi): hiện ở nhóm Điều khoản hợp đồng, không lặp ở Điều khoản bổ sung. */
const DK_CHUAN = ['Địa điểm giao hàng', 'Chi phí vận chuyển', 'Lãi chậm thanh toán', 'Phạt vi phạm'];
/** Thẻ Thông tin hợp đồng — chế độ xem (ảnh mẫu): Thông tin chung · Điều khoản hợp đồng · Điều khoản bổ sung · Hồ sơ đính kèm. */
function XemThongTin({ c, v, laMua, coDoiTra }: { c: ContractRow; v: ContractInput; laMua: boolean; coDoiTra: boolean }) {
  const { data: mh } = useMuaHang();
  const loaiHd = useContractTypes();
  const loaiV = loaiHd.byCode.get(c.type);
  const dsNhanXem = useBrands();
  const tenNhanXem = (b: string) => dsNhanXem.find((x) => x.code === b)?.name ?? b;
  const cs = (mh?.policies ?? []).filter((p) => p.scope.contractCode === c.code && p.isActive && !scopeBranches(p.scope).length);
  const tt = cs.find((p) => p.kind === 'payment_term');
  const hm = cs.find((p) => p.kind === 'credit_limit');
  const dk = v.otherTerms.filter((t) => t.title.trim() || t.content.trim()); // dòng cũ thiếu nội dung vẫn hiện
  const chuan = dk.filter((t) => DK_CHUAN.includes(t.title));
  const bs = dk.filter((t) => !DK_CHUAN.includes(t.title));
  const rieng = Object.entries(c.returnBrandPct ?? {});
  const doiTra = c.returnPct || rieng.length || c.returnQtyPct || c.returnDays || c.returnDateMin || c.returnDateMax ? [c.returnPct ? `tối đa ${c.returnPct}% giá trị` : '', rieng.length ? rieng.map(([b, p]) => `${tenNhanXem(b)} ${p}%`).join(', ') : '', c.returnQtyPct ? `số lượng tối đa ${c.returnQtyPct}% từng mã` : '', c.returnDays ? `trong ${c.returnDays} ngày` : '', c.returnDateMin || c.returnDateMax ? `date còn ${c.returnDateMin && c.returnDateMax ? `${c.returnDateMin}–${c.returnDateMax}` : c.returnDateMin ? `≥ ${c.returnDateMin}` : `≤ ${c.returnDateMax}`} ngày` : ''].filter(Boolean).join(', ') : null;
  const dieuKhoan: DongXem[] = [
    ['Thời hạn thanh toán', tt ? ruleText(tt) : null], ['Hạn mức công nợ', hm ? `${vnd(Number((hm.rule as { limit?: number }).limit ?? 0))} đ` : null],
    // i18n: miễn — t.title là tiêu đề điều khoản đã lưu trong dữ liệu hợp đồng (mẫu điều khoản chuẩn DK_CHUAN), so giá trị dữ liệu, không phải chữ đang hiện
    ...chuan.map((t) => [t.title === 'Địa điểm giao hàng' ? 'Điều kiện giao nhận' : t.title, t.content] as DongXem),
    ...(coDoiTra ? [['Điều kiện đổi trả', doiTra] as DongXem] : []),
    ['Tiền đặt cọc', c.deposit ? `${vnd(c.deposit)} đ` : null], ['Hạn mức mỗi giao dịch', c.txLimit ? `${vnd(c.txLimit)} đ` : null],
    ['Gia hạn', c.autoRenew ? `Tự gia hạn${c.renewNoticeDays ? `, báo trước ${c.renewNoticeDays} ngày` : ''}` : null],
  ];
  const giua = Math.ceil(dieuKhoan.filter(([, x]) => x).length / 2);
  const coDk = dieuKhoan.filter(([, x]) => x);
  const luc = (s?: string | null) => (s ? ` · ${new Date(s).toLocaleString('vi-VN', { hour12: false })}` : '');
  // [2026-12-03 11:00 AM Nguyễn Văn Thủy] HD — V2: thông tin chung hai cột + mô tả dài thu gọn; trạng thái / phê duyệt gọn MỘT dòng; điều khoản bổ sung thu gọn (mở toàn bộ được);
  // hồ sơ đính kèm, nhận diện, lịch sử điều chỉnh, nhật ký chuyển ra nhóm "Hồ sơ và lịch sử" ở menu trái (đóng góp)
  return (
    <div>
      <XemNhom icon={<Info size={16} />} tieuDe="Thông tin chung" cot={[
        [['Số hợp đồng', <b key="s" className="mono">{c.code}</b>], ['Loại hợp đồng', loaiV?.name ?? c.type], [laMua ? 'Nhà cung cấp' : 'Đối tác', c.partnerName || c.partnerCode], ['Tên hợp đồng', c.name && c.name !== c.partnerName ? c.name : null],
          ...(loaiV?.flags.fields ?? []).map((f) => [f, c.custom[f] || null] as DongXem)],
        [['Ngày ký', dmy(c.signedDate ?? undefined)], ['Hiệu lực từ', dmy(c.startDate ?? undefined)], ['Hiệu lực đến', dmy(c.endDate ?? undefined) || 'Không thời hạn'],
          ['Giá trị hợp đồng (chưa thuế)', c.value ? `${vnd(c.value)} đ${c.valueMode === 'cap' ? ' · hạn mức cứng' : ''}` : null], ['Kế hoạch giá trị', c.value ? `${c.planMode === 'quarter' ? 'Theo quý' : 'Theo tháng'}${Object.keys(c.planValues ?? {}).length ? ' · có kỳ sửa tay' : ' · chia đều'}` : null], ['Giá ghi trên hợp đồng', c.pricesIncludeVat ? `Gồm thuế GTGT${c.vatRate ? ` ${c.vatRate}%` : ''}` : 'Chưa thuế GTGT']],
      ]}>
        <XemCot dong={[['Mô tả hợp đồng', c.note ? <MoTaDai key="m" text={c.note} /> : <span key="m" className="muted">Chưa có mô tả</span>]]} />
        <div className="hd-tt-dong" title="Trạng thái và phê duyệt — chi tiết từng lần sửa ở Nhật ký thao tác (menu trái)">
          <span className={`badge ${c.status === 'active' ? 'badge-ok' : c.status === 'pending' ? 'badge-warn' : c.status === 'draft' ? 'badge-gray' : 'badge-bad'}`}>{c.statusText}</span>
          <span>{c.approvedBy ? `Duyệt: ${c.approvedBy}${luc(c.approvedAt)}` : c.status === 'pending' ? `Chờ phê duyệt${c.submittedBy ? ` — gửi: ${c.submittedBy}${luc(c.submittedAt)}` : ''}` : c.status === 'draft' ? 'Chưa gửi duyệt' : ''}</span>
          {c.createdBy && <span className="muted">Lập: {c.createdBy}{luc(c.createdAt)}</span>}
          {c.updatedBy && <span className="muted">Sửa lần cuối: {c.updatedBy}{luc(c.updatedAt)}</span>}
          {c.rejectReason && <span className="mh-warn">Từ chối: {c.rejectReason}</span>}
          {c.cancelReason && <span className="mh-warn">Huỷ: {c.cancelReason}</span>}
        </div>
      </XemNhom>
      <XemNhom icon={<Layers size={16} />} tieuDe="Điều khoản hợp đồng" cot={coDk.length > 3 ? [coDk.slice(0, giua), coDk.slice(giua)] : [coDk]}>
        {!coDk.length && <div className="muted" style={{ fontSize: 12.5 }}>Chưa thiết lập — bấm Điều chỉnh để thiết lập thời hạn thanh toán, hạn mức công nợ.</div>}
        {bs.length > 0 && <details className="hd-nhom" style={{ marginTop: 8 }}>
          <summary className="mh-h4">Điều khoản bổ sung <span className="muted" style={{ fontWeight: 400 }}>({bs.length}) — {bs.slice(0, 3).map((x) => x.title.replace(/^Điều \d+\s*—\s*/, '')).join(', ')}{bs.length > 3 ? '…' : ''}</span></summary>
          <XemCot dong={bs.map((t) => [t.title, <span key={t.title} style={{ whiteSpace: 'pre-wrap' }}>{t.content}</span>] as DongXem)} />
        </details>}
      </XemNhom>
    </div>
  );
}

/** Mô tả dài: hiện 3 dòng, bấm Xem thêm để mở hết. */
function MoTaDai({ text }: { text: string }) {
  const [mo, setMo] = useState(false);
  const dai = text.length > 260 || text.split('\n').length > 3;
  return <span><span className={dai && !mo ? 'mo-ta-gon' : ''} style={{ whiteSpace: 'pre-wrap' }}>{text}</span>
    {dai && <button type="button" className="btn btn-xs btn-ghost" onClick={() => setMo(!mo)}>{mo ? 'Thu gọn' : 'Xem thêm'}</button>}</span>;
}


// [2026-11-30 03:00 AM Nguyễn Văn Thủy] GĐ14 tài liệu 31 §2.1: hàng hoá của hợp đồng mua gọn thành MỘT dòng tóm tắt; danh sách nhãn / mã mở trong hộp thoại (đóng góp)
function HangHoaTomTat({ v, set, editing }: { v: ContractInput; set: (p: Partial<ContractInput>) => void; editing: boolean }) {
  const brands = useBrands();
  const [mo, setMo] = useState(false);
  const ten = (b: string) => brands.find((x) => x.code === b)?.name ?? b;
  return (
    <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '6px 10px', border: '1px solid var(--line)', borderRadius: 6 }}>
      <b>Phạm vi hàng hoá:</b>
      {v.brandCodes.slice(0, 4).map((b) => <span key={b} className="mh-brand-chip" title={b}>{ten(b)}</span>)}{v.brandCodes.length > 4 && <span className="muted">+{v.brandCodes.length - 4} nhãn</span>}
      <span>{v.skus.length ? <><b>{num(v.skus.length)}</b> mã</> : v.brandCodes.length ? 'mọi mã của nhãn đã chọn' : 'mọi hàng của nhà cung cấp'}</span>
      <button type="button" className="btn btn-sm" onClick={() => setMo(true)}>Danh sách hàng hoá</button>
      {mo && <Modal wide title="Hàng hoá theo hợp đồng" onClose={() => setMo(false)} footer={<><span className="muted" style={{ marginRight: 'auto', fontSize: 12 }}>{editing ? 'Thay đổi được ghi khi bấm Ghi trên hợp đồng' : 'Chế độ xem — bấm Điều chỉnh / Sửa trên hợp đồng để thay đổi'}</span><button type="button" className="btn" onClick={() => setMo(false)}>Đóng</button></>}>
        <fieldset disabled={!editing} title={editing ? undefined : 'Chế độ xem — bấm Sửa / Điều chỉnh để đổi hàng hoá'} className="hd-hang-modal" style={{ border: 0, padding: 0, margin: 0, minWidth: 0, gridColumn: '1 / -1', width: '100%' }}><HangTheoHopDong v={v} set={set} /></fieldset>
      </Modal>}
    </div>
  );
}

function HangTheoHopDong({ v, set }: { v: ContractInput; set: (p: Partial<ContractInput>) => void }) {
  const brands = useBrands();
  const nccBrands = useSupplierBrands(v.partnerCode || undefined);
  const brandName = (b: string) => brands.find((x) => x.code === b)?.name ?? b;
  const info = useQuery({ queryKey: ['mua-hang', 'lookup', v.skus.join(',')], enabled: v.skus.length > 0, staleTime: 60_000, queryFn: () => purchaseApi.lookupProducts(v.skus) });
  const prod = new Map((info.data ?? []).map((p) => [p.sku, p]));
  const [busy, setBusy] = useState('');
  const [timMa, setTimMa] = useState('');
  const [gioiHan, setGioiHan] = useState(200);
  const dsMa = v.skus.filter((s) => !timMa || `${s} ${prod.get(s)?.name ?? ''}`.toLowerCase().includes(timMa.toLowerCase()));
  const addBrandItems = async () => {
    setBusy('Đang lấy mã…');
    try {
      const lists = await Promise.all(v.brandCodes.map((b) => api.get<{ sku: string }[]>('/api/v1/products', { brand: b, status: 'active', pageSize: 5000 })));
      const add = lists.flat().map((p) => p.sku).filter((s) => !v.skus.includes(s));
      set({ skus: [...v.skus, ...add] });
      setBusy(add.length ? '' : 'Không có mã mới');
    } catch (e) { setBusy(errorText(e)); }
  };
  return (
    <fieldset className="fgroup full">
      <legend>Hàng theo hợp đồng <span className="muted" style={{ fontWeight: 400 }}>— để trống = mọi hàng của nhà cung cấp</span></legend>
      <div className="field full">
        <label>Nhãn hàng ({v.brandCodes.length})</label>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {v.brandCodes.map((b) => <span key={b} className="mh-brand-chip">{brandName(b)} <span className="mono muted">{b}</span> <button type="button" className="btn btn-xs btn-ghost" title="Bỏ nhãn này" onClick={() => set({ brandCodes: v.brandCodes.filter((x) => x !== b) })}><X size={11} /></button></span>)}
          <div style={{ width: 260 }}><BrandInput key={v.brandCodes.length} value="" brands={brands.filter((b) => !v.brandCodes.includes(b.code))} prefer={nccBrands} onChange={(b) => b && set({ brandCodes: [...v.brandCodes, b] })} /></div>
          {v.brandCodes.length > 0 && <button type="button" className="btn btn-sm" onClick={() => void addBrandItems()} title="Thêm vào danh sách mặt hàng mọi mã đang dùng của các nhãn đã chọn">Lấy mọi mã của nhãn đã chọn</button>}
          {busy && <span className="muted" style={{ fontSize: 12 }}>{busy}</span>}
        </div>
      </div>
      <div className="field full">
        <label>Mặt hàng ({v.skus.length})</label>
        <div style={{ width: 380, marginBottom: 6 }}><ItemPicker key={v.skus.length} brands={v.brandCodes} value="" onChange={(s) => s && !v.skus.includes(s) && set({ skus: [...v.skus, s] })} placeholder={v.brandCodes.length ? 'Thêm mã thuộc nhãn đã chọn: gõ mã hoặc tên' : 'Thêm mã: gõ mã hoặc tên mặt hàng'} /></div>
        {v.skus.length > 20 && <div className="row" style={{ gap: 6, marginBottom: 6, alignItems: 'center' }}><input className="input" style={{ width: 260 }} placeholder="Tìm mã / tên trong danh sách" value={timMa} onChange={(e) => { setTimMa(e.target.value); setGioiHan(200); }} /><span className="muted" style={{ fontSize: 12 }}>{num(dsMa.length)} / {num(v.skus.length)} mã</span></div>}
        {v.skus.length > 0 && (
          <div className="scroll-box" style={{ maxHeight: 420 }}>
            <BangDong
              rows={dsMa.slice(0, gioiHan)}
              rowKey={(s) => s}
              cot={[
                { key: 'stt', ten: 'STT', o: (_s, i) => i + 1 },
                { key: 'sku', ten: 'Mã hàng', oClass: () => 'mono', o: (s) => s },
                { key: 'ten', ten: 'Tên hàng', o: (s) => prod.get(s)?.name ?? '' },
                { key: 'nhan', ten: 'Nhãn hàng', title: 'Nhãn của mặt hàng theo danh mục (cây nhóm hàng)', o: (s) => { const p = prod.get(s); return <>{p?.brandCode ? `${brandName(p.brandCode)} (${p.brandCode})` : <span className="muted">chưa có nhãn</span>}{p && v.brandCodes.length > 0 && !v.brandCodes.includes(p.brandCode ?? '') && <span className="badge badge-bad" style={{ marginLeft: 6, whiteSpace: 'nowrap' }} title="Mặt hàng không thuộc nhãn đã chọn của hợp đồng — bỏ mã hoặc thêm nhãn">Khác nhãn</span>}</>; } },
                { key: 'bo', ten: '', o: (s) => <button type="button" className="btn btn-xs btn-ghost" title="Bỏ mã này" onClick={() => set({ skus: v.skus.filter((x) => x !== s) })}><X size={11} /></button> },
              ]}
            />
            {dsMa.length > gioiHan && <button type="button" className="btn btn-sm" style={{ margin: 6 }} onClick={() => setGioiHan((n) => n + 500)}>Hiện thêm ({num(dsMa.length - gioiHan)} mã)</button>}
          </div>
        )}
      </div>
    </fieldset>
  );
}

// [2026-11-30 07:00 AM Nguyễn Văn Thủy] GĐ15 §4.8: Thực hiện hợp đồng theo thông tin QUẢN TRỊ — chỉ tiêu lấy từ báo cáo có sẵn (MH35 thực hiện hợp đồng,
// thực hiện chính sách), không tạo số liệu tổng hợp riêng; chỉ hiện chỉ tiêu có căn cứ; chứng từ lọc theo loại, nhấp đúp mở chứng từ; bút toán công nợ thu gọn (đóng góp)
interface DongThucHien { code: string; value: number | null; ordered: number; received: number; invoiced: number; paid: number; debt: number; remainingValue: number | null; progress: number | null }
const NHOM_CT: [string, string, string[]][] = [['', 'Tất cả', []], ['order', 'Đơn đặt hàng', ['order']], ['receipt', 'Phiếu nhập mua', ['receipt', 'exchange']], ['return', 'Phiếu trả hàng', ['return']], ['payment', 'Thanh toán', ['payment', 'prepayment']]];
function ChungTuHopDong({ code, partnerCode, active, docs, start, laMua }: { code: string; partnerCode: string; active: boolean; docs: StoredDoc[]; start?: string; /** Hợp đồng mua hàng hoá: có đơn đặt hàng, báo cáo thực hiện. */ laMua: boolean }) {
  const navigate = useNavigate();
  const ky = { from: start || `${today().slice(0, 4)}-01-01`, to: today(), contractCode: code, partnerCode };
  // hợp đồng chưa đến ngày hiệu lực: không lấy số liệu (tránh khoảng từ > đến)
  const chuaHieuLuc = ky.from > ky.to;
  const th = useQuery({ queryKey: ['mua-hang', 'contract-execution', ky], retry: false, enabled: !chuaHieuLuc, queryFn: () => api.get<DongThucHien[]>(`${P}/contract-execution`, ky) });
  const cs = useQuery({ queryKey: ['mua-hang', 'policy-execution', ky], retry: false, enabled: !chuaHieuLuc && laMua, queryFn: () => api.get<{ contractCode: string; entitled: number; remaining: number }[]>(`${P}/policy-execution`, ky) });
  const r = (th.data ?? []).find((x) => x.code === code);
  const csHd = (cs.data ?? []).filter((x) => x.contractCode === code);
  const huong = csHd.reduce((t, x) => t + (x.entitled ?? 0), 0);
  const conNhan = csHd.reduce((t, x) => t + (x.remaining ?? 0), 0);
  const [nhom, setNhom] = useState('');
  const loai = NHOM_CT.find(([k]) => k === nhom)?.[2] ?? [];
  const ds = [...docs].filter((d) => !loai.length || loai.includes(d.kind)).sort((a, b) => b.docDate.localeCompare(a.docDate));
  const chiTieu: [string, number, string?][] = r ? [
    ...(r.value ? [['Giá trị hợp đồng', r.value] as [string, number]] : []),
    ['Giá trị đã thực hiện', r.received, r.value && r.progress !== null ? `${r.progress}% giá trị hợp đồng` : 'phiếu nhập − trả lại đã duyệt'],
    ...(r.value && r.remainingValue !== null ? [['Giá trị chưa thực hiện', r.remainingValue] as [string, number]] : []),
    ['Công nợ phải trả', r.debt, `đã thanh toán ${vnd(r.paid)} đ`],
    ...(csHd.length ? [['Giá trị chính sách được hưởng', huong] as [string, number], ['Giá trị ưu đãi còn phải nhận', conNhan] as [string, number]] : []),
  ] : [];
  return (
    <>
      <div className="row" style={{ gap: 6, marginBottom: 8, alignItems: 'center' }}>
        <span className="muted" style={{ fontSize: 12 }}>{chuaHieuLuc ? <>Hợp đồng chưa đến ngày hiệu lực (từ <b>{dmy(ky.from)}</b>) — chưa có số liệu thực hiện.</> : <>Số liệu từ {dmy(ky.from)} đến {dmy(ky.to)}</>}</span>
        <span style={{ flex: 1 }} />
        {laMua && <Link className="btn btn-sm" to="/mua-hang/thuc-hien-hop-dong">Báo cáo tình hình thực hiện</Link>}
        {laMua && <button type="button" className="btn btn-sm btn-primary" disabled={!active} title={active ? 'Đơn đặt hàng điền sẵn nhà cung cấp và hợp đồng; giá, chiết khấu theo hợp đồng' : 'Chỉ lập đơn theo hợp đồng đang hiệu lực'}
          onClick={() => navigate(`/mua-hang/tong-hop?moi=order&ncc=${encodeURIComponent(partnerCode)}&hd=${encodeURIComponent(code)}`)}><Plus size={13} /> Lập đơn đặt hàng</button>}
      </div>
      {chiTieu.length > 0 && <div className="kpis" style={{ marginBottom: 12 }}>{chiTieu.map(([ten, so, ghi]) => (
        <div key={ten} className="card kpi"><div className="label">{ten}</div><div className="value">{vnd(so)}</div>{ghi && <div className="muted" style={{ fontSize: 11.5 }}>{ghi}</div>}</div>))}</div>}
      {!docs.length ? <div className="muted" style={{ fontSize: 13, padding: '4px 0 8px' }}><FileText size={14} style={{ verticalAlign: -2 }} /> Chưa phát sinh chứng từ theo hợp đồng.</div> : <XemNhom icon={<FileText size={16} />} tieuDe="Chứng từ theo hợp đồng" nut={<span style={{ display: 'inline-flex', gap: 4 }}>{NHOM_CT.map(([k, l, ks]) => { const n = ks.length ? docs.filter((d) => ks.includes(d.kind)).length : docs.length; return (k && !n) ? null : <button key={k || 'all'} type="button" className={`btn btn-xs ${nhom === k ? 'btn-primary' : ''}`} onClick={() => setNhom(k)}>{l} ({n})</button>; })}</span>}>
        <BangDong
          rows={ds.slice(0, 200)}
          rowKey={(x) => String(x.id)}
          rowTitle={() => 'Nhấp đúp để mở chứng từ'}
          onRowDoubleClick={(x) => navigate(`/mua-hang/tong-hop?mo=${encodeURIComponent(x.docNo)}`)}
          trong="Không có chứng từ thuộc nhóm này."
          cot={[
            { key: 'ngay', ten: 'Ngày', o: (x) => dmy(x.docDate) },
            { key: 'so', ten: 'Số chứng từ', oClass: () => 'mono', o: (x) => x.docNo },
            { key: 'loai', ten: 'Loại', o: (x) => KIND_LABEL[x.kind] },
            { key: 'dv', ten: 'Đơn vị', o: (x) => x.branchCode },
            { key: 'tong', ten: 'Tổng tiền', so: true, o: (x) => vnd(x.totals.total) },
            { key: 'tt', ten: 'Trạng thái', o: (x) => <span className={`badge ${statusBadge(x.status)}`}>{STATUS_LABEL[x.status]}</span> },
          ]}
        />
      </XemNhom>}
      <details className="hd-nhom"><summary className="mh-h4">Bút toán công nợ theo hợp đồng</summary><CongNoHopDong code={code} from={start} /></details>
    </>
  );
}

/** Công nợ của một hợp đồng: số dư đầu, phát sinh, còn phải trả + từng bút toán. */
function CongNoHopDong({ code, from }: { code: string; from?: string }) {
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['mua-hang', 'contract-debts', code], queryFn: () => purchaseApi.contractDebts({ from: from || '2000-01-01', to: today(), contractCode: code, detail: true }) });
  if (!q.data) return q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />;
  const r = q.data.rows[0];
  return (
    <>
      <div className="row" style={{ gap: 16, marginBottom: 6, alignItems: 'center' }}>
        <span>Phát sinh nợ: <b>{vnd(r?.debit)}</b></span><span>Phát sinh có: <b>{vnd(r?.credit)}</b></span>
        <span>Còn phải trả: <b>{vnd((r?.closeCredit ?? 0) - (r?.closeDebit ?? 0))}</b></span>
        <button type="button" className="btn btn-sm" onClick={() => navigate(`/mua-hang/cong-no-hop-dong?hd=${encodeURIComponent(code)}`)}>Mở sổ công nợ theo hợp đồng (MH30)</button>
      </div>
      <BangDong
        rows={q.data.lines}
        rowKey={(_l, i) => String(i)}
        trong="Chưa có bút toán công nợ theo hợp đồng (phiếu nhập / trả tiền thuộc hợp đồng đã duyệt mới lên sổ)."
        cot={[
          { key: 'ngay', ten: 'Ngày', o: (l) => dmy(l.date) },
          { key: 'so', ten: 'Số chứng từ', oClass: () => 'mono', o: (l) => l.docNo },
          { key: 'dg', ten: 'Diễn giải', o: (l) => l.description },
          { key: 'tk', ten: 'TK', oClass: () => 'mono', o: (l) => l.account },
          { key: 'no', ten: 'Nợ', so: true, o: (l) => vnd(l.debit) },
          { key: 'co', ten: 'Có', so: true, o: (l) => vnd(l.credit) },
          { key: 'con', ten: 'Còn phải trả', so: true, o: (l) => vnd(l.balance) },
        ]}
      />
    </>
  );
}

// [2026-11-25 12:00 AM Nguyễn Văn Thủy] bộ ô Thông tin hợp đồng dùng chung: bước 1 của MH29 và hộp Thêm hợp đồng nhanh (nút + ở ô Hợp đồng của phiếu) (đóng góp)
/** Ô nhập thông tin hợp đồng: số, tên, NCC, ngày ký, hiệu lực, chi nhánh áp dụng, người ký, trạng thái, giá trị, ghi chú. */
export function ThongTinHopDong({ v, set, isNew, khoaNcc, branchList, khoaLoai, coDuyet = true, loi = {}, trang, khoaSauDuyet }: { v: ContractInput & { code: string }; set: (p: Partial<ContractInput & { code: string }>) => void; isNew: boolean; khoaNcc?: boolean; branchList: ReturnType<typeof useBranches>['data'] & object; /** MH29: chỉ hợp đồng mua hàng hoá. */ khoaLoai?: boolean; /** Có quyền duyệt: được ghi thẳng Đang hiệu lực. */ coDuyet?: boolean; /** Lỗi từng ô (sau khi bấm Ghi): viền đỏ + chữ đỏ dưới ô. */ loi?: LoiHopDong;
  /** Trang hợp đồng 3 thẻ: trạng thái theo nút (Gửi duyệt / Duyệt), chi nhánh ở thẻ Chi nhánh. */ trang?: boolean; /** Hợp đồng đã duyệt (Điều chỉnh): ngày ký, hiệu lực từ không đổi. */ khoaSauDuyet?: boolean }) {
  const names = useNames();
  const loaiHd = useContractTypes();
  const loaiV = loaiHd.byCode.get(v.type);
  const doiTac = loaiV?.flags.partnerKind ?? 'supplier';
  const nhanDoiTac = doiTac === 'any' ? 'Đối tác' : DOI_TAC_LOAI[doiTac];
  const kindPick = doiTac === 'supplier' ? 'supplier' : doiTac === 'customer' ? 'customer' : undefined;
  // giá trị gồm thuế người dùng đã gõ (giữ nguyên khi đổi thuế suất); thuế suất chọn theo danh mục loại thuế GTGT
  const [gomThue, setGomThue] = useState<number | null>(null);
  const loaiThue = useLoaiThue();
  const thueSuat = [...new Set([...loaiDangDung(loaiThue).filter((x) => x.reportGroup !== 'KCT' && x.reportGroup !== 'KKK').map((x) => Number(x.rate)), ...(v.vatRate !== null && v.vatRate !== undefined ? [v.vatRate] : [])])].sort((a, b) => a - b);
  return (
    <div className="hd-grid">
      <Field label="Loại hợp đồng (*)" tip="Khuôn của hợp đồng: quyết định các bước, trường hiện trên form (Danh mục › Loại hợp đồng). Không đổi được sau khi ghi">
        {isNew && !khoaLoai
          ? <select className="select input" value={v.type} onChange={(e) => set({ type: e.target.value, custom: {} })}>{loaiHd.active.map((t) => <option key={t.code} value={t.code}>{t.flags.ma} · {t.name}</option>)}</select>
          : <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}>{loaiV ? `${loaiV.flags.ma} · ${loaiV.name}` : v.type}</div>}
      </Field>
      <Field label="Số hợp đồng (*)" error={loi.code} tip="Số in trên hợp đồng / phụ lục, vd 05/2026/HĐMB-VC — là mã hợp đồng trên đơn đặt, phiếu nhập, bút toán; không đổi sau khi ghi">
        <input className="input mono" value={v.code} disabled={!isNew} title={isNew ? undefined : "Số hợp đồng đã lưu không đổi được — cần số khác thì Nhân bản"} autoFocus={isNew} placeholder="vd 05/2026/HĐMB-VC" onChange={(e) => set({ code: e.target.value.replace(/\s+/g, '') })} />
      </Field>
      <Field label="Tên hợp đồng" tip="Trống = tự đặt theo loại + tên đối tác"><input className="input" value={v.name} placeholder={v.partnerCode ? `${loaiV?.name ?? 'Hợp đồng'} ${names.partnerName(v.partnerCode)}` : ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label={`${nhanDoiTac}${doiTac === 'any' ? '' : ' (*)'}`} error={loi.partnerCode}>
        {isNew && !khoaNcc ? <PartnerPicker value={v.partnerCode} onChange={(p) => set({ partnerCode: p })} activeOnly kind={kindPick} addKind={kindPick ?? 'supplier'} />
          : <div className="input" style={{ background: 'var(--surface-2, #f4f6f9)' }}><b className="mono">{v.partnerCode}</b> {names.partnerName(v.partnerCode)}</div>}
      </Field>
      <Field label="Ngày ký (*)" error={loi.signedDate}><NgayInput className="input" value={v.signedDate ?? ''} disabled={khoaSauDuyet} title={khoaSauDuyet ? 'Hợp đồng đã duyệt — ngày ký không đổi' : undefined} onChange={(e) => set({ signedDate: e.target.value || null })} /></Field>
      <Field label="Hiệu lực từ (*)" error={loi.startDate}><NgayInput className="input" value={v.startDate ?? ''} disabled={khoaSauDuyet} title={khoaSauDuyet ? 'Hợp đồng đã duyệt — hiệu lực từ không đổi (gia hạn bằng Hiệu lực đến)' : undefined} onChange={(e) => set({ startDate: e.target.value || null })} /></Field>
      <Field label="Hiệu lực đến" tip="Trống = không thời hạn" error={loi.endDate}><NgayInput className="input" value={v.endDate ?? ''} onChange={(e) => set({ endDate: e.target.value || null })} /></Field>
      {!trang && <BranchMultiSelect label="Chi nhánh áp dụng" value={v.branchCodes.join(',')} onChange={(x) => set({ branchCodes: x ? x.split(',') : [] })} branches={branchList} />}
      {!trang && <Field label="Trạng thái" tip="Nháp: đang thương lượng — ghi xong bấm Gửi duyệt. Đang hiệu lực (đã duyệt): lập chứng từ theo hợp đồng được. Người có quyền duyệt ghi thẳng Đang hiệu lực được. Thanh lý ở bước Tệp, thanh lý">
        <select className="select input" value={v.status} disabled={v.status === 'liquidated' || v.status === 'pending' || v.status === 'cancelled' || (!coDuyet && v.status !== 'active')} title={v.status === 'pending' ? 'Đang chờ duyệt — dùng nút Duyệt / Từ chối' : v.status === 'cancelled' ? 'Hợp đồng đã huỷ' : v.status === 'liquidated' ? 'Hợp đồng đã thanh lý' : !coDuyet && v.status !== 'active' ? 'Hợp đồng mới ghi Nháp rồi bấm Gửi duyệt — người có quyền duyệt mới đặt Đang hiệu lực' : undefined} onChange={(e) => set({ status: e.target.value as ContractStatus })}>
          <option value="draft">Nháp</option>{(coDuyet || v.status === 'active') && <option value="active">Đang hiệu lực</option>}{v.status === 'liquidated' && <option value="liquidated">Đã thanh lý</option>}{v.status === 'pending' && <option value="pending">Chờ duyệt</option>}{v.status === 'cancelled' && <option value="cancelled">Đã huỷ</option>}
        </select>
      </Field>}
      {/* [2026-11-26 05:30 PM Nguyễn Văn Thủy] MH29 — giá chưa thuế là chuẩn: hợp đồng ghi giá gồm thuế thì khai ở đây, giá trị / bảng giá quy về chưa thuế (đóng góp) */}
      <Field label="Giá ghi trên hợp đồng" tip="Văn bản hợp đồng ghi giá gồm thuế thì chọn Gồm thuế: gõ theo giá gồm thuế, phần mềm quy về chưa thuế (giá trị theo thuế suất bên cạnh, bảng giá theo thuế suất từng mặt hàng). Mọi phiếu, báo cáo vẫn tính theo giá chưa thuế">
        <select className="select input" value={v.pricesIncludeVat ? '1' : ''} onChange={(e) => set({ pricesIncludeVat: e.target.value === '1', vatRate: e.target.value === '1' ? (v.vatRate ?? 8) : null })}>
          <option value="">Chưa thuế GTGT</option><option value="1">Gồm thuế GTGT</option>
        </select>
      </Field>
      {/* [2026-12-03 05:30 PM Nguyễn Văn Thủy] HD — #72 tab Test: thuế suất quy đổi chọn theo danh mục loại thuế (không gõ tay); đổi thuế suất GIỮ NGUYÊN
          giá trị gồm thuế người dùng đã gõ, chỉ tính lại giá trị chưa thuế = gồm thuế / (1 + thuế suất) (đóng góp) */}
      {v.pricesIncludeVat && <Field label="Thuế suất quy đổi (%)" tip="Chọn theo danh mục loại thuế GTGT — dùng quy đổi giá trị gồm thuế ↔ chưa thuế. Đổi thuế suất: giữ giá trị gồm thuế, tính lại giá trị chưa thuế">
        <select className="select input" value={String(v.vatRate ?? '')} onChange={(e) => { const r = Number(e.target.value); set({ vatRate: r, ...(gomThue ? { value: Math.round(gomThue / (1 + r / 100)) } : {}) }); }}>
          {thueSuat.map((r) => <option key={r} value={String(r)}>{r}%</option>)}
        </select></Field>}
      <Field label="Giá trị hợp đồng (chưa thuế)" tip="Tổng giá trị cam kết chưa thuế GTGT (nếu có) — Tình hình thực hiện hợp đồng (MH35) so tiến độ theo số này"><NumInput value={v.value ?? 0} decimals={0} onChange={(n) => { setGomThue(null); set({ value: n || null }); }} /></Field>
      {v.pricesIncludeVat && <Field label="Giá trị gồm thuế (quy đổi)" tip="Gõ giá trị ghi trên hợp đồng (gồm thuế) — lưu là giá trị chưa thuế; đổi thuế suất không làm đổi số này"><NumInput value={gomThue ?? (v.value ? Math.round(v.value * (1 + (v.vatRate ?? 0) / 100)) : 0)} decimals={0} onChange={(n) => { setGomThue(n || null); set({ value: n ? Math.round(n / (1 + (v.vatRate ?? 0) / 100)) : null }); }} /></Field>}
      {(v.value ?? 0) > 0 && <Field label="Kiểu giá trị" tip="Dự kiến: chứng từ vượt giá trị chỉ cảnh báo. Hạn mức cứng: chặn chứng từ làm vượt giá trị hợp đồng">
        <select className="select input" value={v.valueMode} onChange={(e) => set({ valueMode: e.target.value as ContractInput['valueMode'] })}><option value="estimate">Dự kiến (cảnh báo khi vượt)</option><option value="cap">Hạn mức cứng (chặn khi vượt)</option></select>
      </Field>}
      {/* [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — kế hoạch giá trị theo tháng / quý (đóng góp) */}
      {(v.value ?? 0) > 0 && <KeHoachGiaTri v={v} set={set} />}
      {/* [2026-11-30 05:40 AM Nguyễn Văn Thủy] mô tả hợp đồng nhiều dòng (nội dung dài: phạm vi, đối tượng, cam kết…) — cùng trường note, tối đa 5.000 ký tự (đóng góp) */}
      <Field label="Mô tả hợp đồng" full tip="Nội dung tóm tắt của hợp đồng: phạm vi, đối tượng, cam kết chính, hồ sơ kèm theo… (tối đa 5.000 ký tự)"><textarea className="input" rows={4} maxLength={5000} style={{ resize: 'vertical', minHeight: 80 }} value={v.note} placeholder="Phạm vi, đối tượng hợp đồng, cam kết chính, hồ sơ kèm theo…" onChange={(e) => set({ note: e.target.value })} /></Field>
      {(loaiV?.flags.fields ?? []).length > 0 && <>
        <div className="field-title full">Thông tin riêng — {loaiV!.name}</div>
        {loaiV!.flags.fields.map((f) => <Field key={f} label={f}><input className="input" value={v.custom[f] ?? ''} onChange={(e) => set({ custom: { ...v.custom, [f]: e.target.value } })} /></Field>)}
      </>}
    </div>
  );
}

export type LoiHopDong = Partial<Record<'code' | 'partnerCode' | 'signedDate' | 'startDate' | 'endDate', string>>;
/** Lỗi từng ô bước Thông tin hợp đồng. tenDoiTac = null: loại hợp đồng không bắt buộc đối tác. */
export function loiHopDong(v: ContractInput & { code: string }, tenDoiTac: string | null): LoiHopDong {
  const l: LoiHopDong = {};
  if (!v.code.trim()) l.code = 'Nhập số hợp đồng';
  if (tenDoiTac && !v.partnerCode) l.partnerCode = `Chọn ${tenDoiTac}`;
  if (!v.signedDate) l.signedDate = 'Nhập ngày ký';
  if (!v.startDate) l.startDate = 'Nhập ngày hiệu lực từ';
  if (v.startDate && v.endDate && v.endDate < v.startDate) l.endDate = 'Hiệu lực đến phải sau ngày hiệu lực từ';
  return l;
}


const hienGiaTri = (k: string, x: unknown, ten: (c: string) => string = (c) => c): string => (x && typeof x === 'object' && !Array.isArray(x) ? (Object.entries(x as Record<string, number>).map(([b, n]) => `${ten(b)} ${n}%`).join(', ') || '—') : Array.isArray(x) ? (!x.length ? '—' : k === 'otherTerms' ? (x as { title: string; content: string }[]).map((t) => `${t.title}: ${t.content}`).join('; ') : x.length > 12 ? `${x.length} mã` : x.join(', ')) : x === null || x === undefined || x === '' ? '—' : typeof x === 'boolean' ? (x ? 'Có' : 'Không') : k === 'endDate' ? dmy(String(x)) : k === 'valueMode' ? (x === 'cap' ? 'Hạn mức cứng' : 'Dự kiến') : typeof x === 'number' ? num(x) : String(x));
const loaiDieuChinh = (fs: string[]) => (fs.every((f) => f === 'otherTerms') ? 'dieu-khoan' : fs.every((f) => ['endDate', 'autoRenew', 'renewNoticeDays'].includes(f)) ? 'thoi-han' : fs.every((f) => ['value', 'valueMode'].includes(f)) ? 'gia-tri' : fs.every((f) => ['returnPct', 'returnDays', 'returnDateMin', 'returnDateMax', 'returnBrandPct', 'returnQtyPct', 'deposit', 'txLimit'].includes(f)) ? 'dieu-khoan' : 'khac');
/** Hợp đồng đã duyệt bấm Điều chỉnh → Ghi: bảng Trước / Sau + hiệu lực từ + lý do → lập phụ lục (nháp hoặc gửi duyệt). */
/** [2026-12-16 Nguyễn Văn Thủy] HD-DK — điều khoản bổ sung trước / sau: chỉ dòng thêm, sửa, bỏ (theo tiêu đề) (đóng góp) */
function doiDieuKhoan(truoc: unknown, sau: unknown) {
  const a = (Array.isArray(truoc) ? truoc : []) as { title: string; content: string }[]; const b = (Array.isArray(sau) ? sau : []) as { title: string; content: string }[];
  const ds = b.filter((t) => t.title.trim() || t.content.trim()).map((t) => ({ ten: t.title.trim() || '(chưa có tiêu đề)', truoc: a.find((x) => x.title.trim() === t.title.trim())?.content.trim() ?? '', sau: t.content.trim() })).filter((x) => x.truoc !== x.sau);
  for (const x of a) if (!b.some((t) => t.title.trim() === x.title.trim())) ds.push({ ten: x.title.trim(), truoc: x.content.trim(), sau: '' });
  return ds.length ? ds : [{ ten: 'Điều khoản bổ sung', truoc: 'Thứ tự', sau: 'Đổi thứ tự' }];
}

function XacNhanDieuChinh({ code, doi, onClose, onDone }: { code: string; doi: { field: string; label: string; truoc: unknown; sau: unknown }[]; onClose: () => void; onDone: (appendixNo: string, gui: boolean) => Promise<void> }) {
  const [ngay, setNgay] = useState(today());
  const [lyDo, setLyDo] = useState('');
  const dsNhan = useBrands();
  const tenNhan = (b: string) => dsNhan.find((x) => x.code === b)?.name ?? b;
  const [daBam, setDaBam] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ghi = async (gui: boolean) => {
    setDaBam(true);
    if (!lyDo.trim() || !ngay) return;
    setBusy(true); setErr('');
    try {
      const r = await api.put<{ id: string; appendixNo: string }>(`/api/v1/purchase/contracts/appendices`, { contractCode: code, kind: loaiDieuChinh(doi.map((d) => d.field)), effectiveDate: ngay, reason: lyDo.trim(), changes: doi.map((d) => ({ field: d.field, value: (d.sau as string | number | boolean | Record<string, number> | null) ?? null })) });
      if (gui) await api.post(`/api/v1/purchase/contracts/appendices/submit`, { id: r.id });
      await onDone(r.appendixNo, gui);
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Xác nhận điều chỉnh hợp đồng ${code}`} helpKey="hop-dong-phu-luc" onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={busy} title={busy ? 'Đang ghi…' : 'Lập điều chỉnh và gửi người có quyền duyệt'} onClick={() => void ghi(true)}>Gửi duyệt</button><button className="btn" disabled={busy} title={busy ? 'Đang ghi…' : 'Lập điều chỉnh, chưa gửi duyệt'} onClick={() => void ghi(false)}>Lưu nháp</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <ErrorBox error={err || null} />
      <BangDong
        className="full"
        rows={doi.flatMap((d) => d.field === 'otherTerms'
          ? doiDieuKhoan(d.truoc, d.sau).map((x) => ({ k: `dk-${x.ten}`, ten: x.ten as ReactNode, truoc: (x.truoc || '—') as ReactNode, sau: (x.sau || 'Bỏ điều khoản') as ReactNode, dai: true }))
          : [{ k: d.field as string, ten: d.label as ReactNode, truoc: hienGiaTri(d.field, d.truoc, tenNhan) as ReactNode, sau: hienGiaTri(d.field, d.sau, tenNhan) as ReactNode, dai: false }])}
        rowKey={(x) => x.k}
        cot={[
          { key: 'nd', ten: 'Nội dung', o: (x) => x.ten },
          { key: 'truoc', ten: 'Trước', oClass: () => 'muted', o: (x) => (x.dai ? <span style={{ whiteSpace: 'pre-wrap' }}>{x.truoc}</span> : x.truoc) },
          { key: 'sau', ten: 'Sau', o: (x) => <b style={x.dai ? { whiteSpace: 'pre-wrap' } : undefined}>{x.sau}</b> },
        ]}
      />
      <Field label="Hiệu lực từ (*)" tip="Phiếu lập từ ngày này theo nội dung mới; phiếu trước đó giữ nội dung cũ" error={daBam && !ngay ? 'Chọn ngày hiệu lực' : null}><NgayInput className="input" value={ngay} onChange={(e) => setNgay(e.target.value)} /></Field>
      <Field label="Lý do điều chỉnh (*)" full error={daBam && !lyDo.trim() ? 'Nhập lý do điều chỉnh' : null}><input className="input" value={lyDo} autoFocus placeholder="vd Theo thoả thuận bổ sung với nhà cung cấp ngày …" onChange={(e) => setLyDo(e.target.value)} /></Field>
      <div className="muted full" style={{ fontSize: 12 }}>Duyệt xong mới áp vào hợp đồng. Bản phụ lục đã ký đính kèm ở Hồ sơ đính kèm.</div>
    </Modal>
  );
}

/** Hợp đồng mới để trống (ngày ký / hiệu lực = hôm nay, đang hiệu lực) — dùng cho hộp Thêm hợp đồng nhanh (khai ở ./mau). */
export { hopDongTrong };

// [2026-11-30 06:45 AM Nguyễn Văn Thủy] GĐ15 §4.10: THANH LÝ = popup xác nhận (không màn riêng chỉ có một ô tích) — liệt kê nghĩa vụ còn lại từ dữ liệu thật
// (chứng từ chưa duyệt, công nợ phải trả, chính sách thưởng / hỗ trợ cần quyết toán), ngày + nội dung thanh lý, hồ sơ đính kèm. Không mất liên kết chứng từ, công nợ (đóng góp)
const CAN_QUYET_TOAN = ['period_rebate', 'target_rebate', 'stage_rebate', 'supply_target', 'gift_budget'];
function ThanhLyHopDong({ c, docs, onClose, onDone }: { c: ContractRow; docs: StoredDoc[]; onClose: () => void; onDone: () => void }) {
  const { data: mh } = useMuaHang();
  const [ngay, setNgay] = useState(today());
  const [noiDung, setNoiDung] = useState('');
  const [daBam, setDaBam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const chuaDuyet = docs.filter((d) => d.status !== 'approved' && d.status !== 'cancelled');
  const cs = (mh?.policies ?? []).filter((p) => p.scope.contractCode === c.code && p.isActive && CAN_QUYET_TOAN.includes(p.kind));
  const nghiaVu: [string, string, number, string][] = [
    ['Chứng từ chưa duyệt', chuaDuyet.slice(0, 4).map((d) => d.docNo).join(', ') + (chuaDuyet.length > 4 ? '…' : ''), chuaDuyet.length, `${chuaDuyet.length} chứng từ`],
    ['Công nợ phải trả', '', c.debt > 0 ? 1 : 0, `${vnd(c.debt)} đ`],
    ['Chính sách thưởng, hỗ trợ cần quyết toán', cs.map((p) => POLICY_LABEL[p.kind]).join(', '), cs.length, `${cs.length} chính sách`],
  ];
  const conLai = nghiaVu.filter(([, , n]) => n > 0).length;
  const loi = daBam && !noiDung.trim() ? 'Nhập nội dung thanh lý' : null;
  const ghi = async () => {
    setDaBam(true);
    if (!noiDung.trim() || !ngay) return;
    setBusy(true); setErr('');
    try {
      const { code: so, ...body } = fromRow(c);
      await purchaseApi.saveContract(so, false, { ...body, otherTerms: c.otherTerms, status: 'liquidated', liquidatedDate: ngay, liquidationNote: noiDung.trim(), signedDate: body.signedDate || null, startDate: body.startDate || null, endDate: body.endDate || null });
      onDone();
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Thanh lý hợp đồng ${c.code}`} onClose={onClose} footer={<>
      <span className="muted" style={{ marginRight: 'auto', fontSize: 12 }}>Sau khi thanh lý không lập chứng từ mới theo hợp đồng; chứng từ, công nợ đã có giữ nguyên liên kết.</span>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void ghi()}>{busy ? 'Đang ghi…' : 'Thanh lý hợp đồng'}</button><button type="button" className="btn" onClick={onClose}>Thoát</button></>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        <ErrorBox error={err || null} />
        <BangDong
          style={{ marginBottom: 10 }}
          rows={nghiaVu}
          rowKey={([ten]) => String(ten)}
          cot={[
            { key: 'nv', ten: 'Nghĩa vụ còn lại', o: ([ten, ct]) => <>{ten}{ct && <div className="muted" style={{ fontSize: 11.5 }}>{ct}</div>}</> },
            { key: 'gt', ten: 'Giá trị', so: true, o: ([, , , gt]) => gt },
            { key: 'tt', ten: 'Tình trạng', o: ([, , n]) => <span className={`badge ${n > 0 ? 'badge-warn' : 'badge-ok'}`}>{n > 0 ? 'Chưa hoàn tất' : 'Hoàn tất'}</span> },
          ]}
        />
        <div className={`alert ${conLai ? 'alert-warn' : 'alert-ok'}`} style={{ marginBottom: 10 }}>{conLai ? `Còn ${conLai} nghĩa vụ chưa hoàn tất — vẫn thanh lý được; các khoản còn lại xử lý theo quy chế, giữ liên kết với hợp đồng.` : 'Đã hoàn tất các nghĩa vụ — đủ điều kiện thanh lý.'}</div>
        <div className="hd-grid">
          <Field label="Ngày thanh lý (*)"><NgayInput className="input" value={ngay} min={c.startDate ?? undefined} onChange={(e) => setNgay(e.target.value)} /></Field>
          <Field label="Nội dung thanh lý (*)" full error={loi}><textarea className="input" rows={3} maxLength={1000} value={noiDung} placeholder="vd Hết thời hạn hiệu lực, đã đối chiếu công nợ, quyết toán thưởng quý IV" onChange={(e) => setNoiDung(e.target.value)} /></Field>
        </div>
        <h4 className="mh-h4" style={{ marginTop: 6 }}>Hồ sơ đính kèm</h4>
        <TepDinhKem ownerType="contract" ownerId={c.code} defaultKind="hop_dong" simple />
      </div>
    </Modal>
  );
}

// [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — % đổi trả riêng từng nhãn: nhãn của hợp đồng hiện sẵn, trống = theo mức chung (đóng góp)
function PctTheoNhan({ v, set }: { v: ContractInput; set: (p: Partial<ContractInput>) => void }) {
  const brands = useBrands();
  const ten = (b: string) => brands.find((x) => x.code === b)?.name ?? b;
  const map = v.returnBrandPct ?? {};
  const ds = [...new Set([...v.brandCodes, ...Object.keys(map)])];
  const dat = (b: string, n: number) => { const m = { ...map }; if (n > 0) m[b] = n; else delete m[b]; set({ returnBrandPct: m }); };
  const chung = v.returnPct ? `${v.returnPct}%` : 'không giới hạn';
  return (
    <div className="field">
      <label title="Nhãn nào khác mức chung thì khai % riêng; để trống = theo mức chung">Đổi trả % riêng từng nhãn <span className="muted" style={{ fontWeight: 400 }}>(trống = theo mức chung: {chung})</span></label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {ds.map((b) => (
          <span key={b} className="mh-brand-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} title={b}>
            {ten(b)}
            <NumInput value={map[b] ?? 0} decimals={2} placeholder={v.returnPct ? String(v.returnPct) : ''} style={{ width: 64, height: 26 }} onChange={(n) => dat(b, n ?? 0)} /><span>%</span>
            {!v.brandCodes.includes(b) && <button type="button" className="btn btn-xs btn-ghost" title="Bỏ nhãn này" onClick={() => dat(b, 0)}><X size={11} /></button>}
          </span>
        ))}
        {!v.brandCodes.length && <div style={{ width: 220 }}><BrandInput key={ds.length} value="" brands={brands.filter((b) => !ds.includes(b.code))} onChange={(b) => b && set({ returnBrandPct: { ...map, [b]: v.returnPct || 1 } })} /></div>}
      </div>
    </div>
  );
}
