// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — form phiếu chuyển kho KHO01: chi nhánh đang làm việc điền sẵn, kho theo chi nhánh, tồn, gợi ý lô (đóng góp)
/**
 * Form một phiếu chuyển kho (KHO01).
 *   Đầu phiếu: chi nhánh xuất (điền sẵn chi nhánh đang làm việc) → kho xuất chỉ các kho của chi nhánh đó (mặc định kho mặc định);
 *   chi nhánh nhập → kho nhập của chi nhánh nhập (cùng chi nhánh thì tự chọn kho khác). Không có ô lý do: phiếu đi theo nghiệp vụ chuyển kho (tài khoản ở Tài khoản ngầm định ACC41).
 *   Dòng hàng: gõ mã / tên / mã vạch rồi Enter để thêm (trùng mã thì cộng số lượng); dán nhiều dòng từ Excel (Mã hàng, Số lượng,
 *   Ghi chú). Cột Tồn = tồn ở chi nhánh + kho xuất tại ngày phiếu (không tính chính phiếu này) — vượt tồn tô đỏ.
 *   Lô: thêm mã là phần mềm gợi ý lô hạn dùng sớm trước ở kho xuất (một dòng nhiều lô thì tách dòng); người lập sửa / xoá lô
 *   tuỳ ý. Để trống lô thì khi ghi phần mềm tự chọn đúng như gợi ý.
 *   Lưu = XUẤT (trừ tồn bên chuyển ngay). Khác chi nhánh: chờ thủ kho nhập xác nhận; cùng chi nhánh: nhận luôn (bỏ tích được).
 */
// [2026-12-08 kiennt] NT-KHO-009 — khung phiếu chung: hộp toàn màn (xem trước, Sửa mới sửa), Thông tin phiếu · Hàng hoá (BangDong) · Đính kèm · Lịch sử;
//   tiêu đề chỉ loại phiếu + số; hỏi / báo bằng hoiXacNhan / hoiNhap / thongBao (đóng góp)
import { laMaZ } from '@ketoan/contracts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@bizcity/web-shell/i18n';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { BranchPicker, useBranches } from '@/components/filters';
import { ItemPicker } from '@/components/pickers';
import { NumInput } from '@/components/ui';
import { PrintButton } from '@/components/print';
import { TRADE_TEMPLATES } from '@/components/phieu-hang/printTemplates';
import { ChonKho, khoCodeOf, useKho } from '@/components/phieu-hang/ChonKho';
import { DocumentGateBanner, useDocumentGate } from '@/components/PostingGate';
import { TepChungTu, docRefOf } from '@/components/dinh-kem/TepChungTu';
import { ckApi, coSuaChuaLuu, newLineKey, qtyText, statusText, toPrintDoc, viDate, type CkDoc, type CkInput, type CkLine } from './api';
import { GiaVonUocTinh } from '@/components/GiaVonUocTinh';
import { NgayInput } from '@/components/NgayInput';
import { FileUp } from 'lucide-react';
import { HopThoaiChung, NutBieuTuong } from '@/components/khung/HopThoaiChung';
import { KhungThongTin, NhomThongTin, PhanPhieu, ThanhBang } from '@/components/khung/DauPhieu';
import { BangDong } from '@/components/khung/BangDong';
import { hoiNhap, hoiXacNhan, thongBao } from '@/components/khung/HopXacNhan';
import { KhungChungTu } from '@/components/chung-tu/KhungChungTu'; // [2026-12-27 10:38 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 2: phiếu vào khung chứng từ chung (chủ chốt 27/12), dữ liệu gửi lên không đổi
// [2027-01-02 03:00 PM Nguyễn Văn Thủy] CK-2DAU — bỏ vùng "Bước tiếp theo · Trao đổi" và khối thẩm quyền chữ ký xuất ở đầu phiếu; hai thẻ Xuất / Nhập theo chi nhánh đang làm việc (đóng góp)
import { useWorkBranch } from '@/lib/workBranch';
import { num } from '@/lib/format';
import { NutMenu, type MucMenu } from '@/components/khung/NutMenu';

interface ItemRow { sku: string; name: string; unit: string }

const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function PhieuChuyenKhoForm({ value, saving, error, onSave, onClose, onReceive, onAction, batDauSua, onMoPhieu, quyen }: {
  value: CkDoc; saving: boolean; error: unknown;
  onSave: (d: CkInput, close: boolean) => void; onClose: () => void; onReceive?: () => void;
  /** Thao tác trên phiếu đã ghi (duyệt xuất, điều chỉnh, xác nhận, phiếu điện tử). */
  onAction?: (fn: () => Promise<CkDoc>) => void;
  /** [2026-12-10 kiennt] NT-KHO-013 — mở thẳng chế độ sửa (phiếu nháp lập từ đề nghị điều chuyển) (đóng góp) */
  batDauSua?: boolean;
  /** [2026-12-10 kiennt] NT-KHO-014 — mở phiếu trả / phiếu gốc (đóng góp) */
  onMoPhieu?: (id: string) => void;
  /** [2026-12-19 09:19 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-27: thao tác KHO01 người dùng được làm (useScreenActions) — ẩn nút không có quyền; máy chủ vẫn gác */
  quyen: Record<string, boolean>;
}) {
  const { t } = useT();
  const isNew = !value.id;
  // [2026-11-15 Nguyễn Văn Thủy] đã duyệt xuất / đã nhận: chỉ sửa khi đang điều chỉnh (đóng góp)
  const adj = value.adjust;
  const posted = value.status === 'shipped' || value.status === 'received';
  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (A1): phiếu đang nhận dở (receiving) chỉ xem — nhận tiếp / bỏ lần nhận cuối, không sửa, không điều chỉnh
  const readOnly = value.status === 'cancelled' || value.status === 'rejected' || value.status === 'receiving' || (posted && !adj);
  const draftLike = isNew || value.status === 'draft';
  // [2026-12-08 kiennt] NT-KHO-009 — hỏi lý do bằng hộp chung (hoiNhap), không dùng hộp của trình duyệt (đóng góp)
  const ask = (tieuDe: string, nhan = 'Lý do', min = 5) => hoiNhap({ tieuDe, nhan, toiThieu: min });
  const doAct = (fn: () => Promise<CkDoc>) => onAction?.(fn);
  const [v, setV] = useState<CkDoc>(value);
  const [receiveNow, setReceiveNow] = useState<boolean | null>(null);
  const [msg, setMsg] = useState('');
  const [paste, setPaste] = useState<string | null>(null);
  const [pickKey, setPickKey] = useState(0);
  const gate = useDocumentGate(readOnly ? undefined : v.docDate);
  const khoAll = useKho();
  const branches = useBranches().data ?? [];
  const bname = (c: string) => branches.find((b) => b.code === c)?.name ?? '';
  const set = (p: Partial<CkDoc>) => setV((x) => ({ ...x, ...p }));
  const khongHd = useQuery({ queryKey: ['kho', 'nhap-chua-hd', v.fromBranchCode], enabled: Boolean(v.fromBranchCode),
    queryFn: () => api.get<{ docNo: string; lines: { sku: string }[] }[]>('/api/v1/purchase/stock-receipts-pending', { branchCode: v.fromBranchCode }) });
  const sameBranch = Boolean(v.fromBranchCode) && v.fromBranchCode === v.toBranchCode;
  const receiving = receiveNow ?? sameBranch;
  const fromWh = khoCodeOf(khoAll, v.fromBranchCode, v.fromWarehouse);
  const toWh = khoCodeOf(khoAll, v.toBranchCode, v.toWarehouse);
  // [2027-01-02 03:00 PM Nguyễn Văn Thủy] CK-2DAU — một phiếu kiêm xuất và nhập: chi nhánh xuất thấy thẻ Xuất (kiêm xuất kho), chi nhánh nhận thấy thẻ Nhập (kiêm nhập kho);
  //   chi nhánh tổng / chưa chọn chi nhánh làm việc thấy cả hai thẻ. Tồn mỗi thẻ là tồn của chính bên đó (đóng góp)
  const cnLam = useWorkBranch();
  const laBenXuat = Boolean(cnLam) && cnLam === value.fromBranchCode;
  const laBenNhan = Boolean(cnLam) && cnLam === value.toBranchCode;
  const haiThe = !isNew && laBenXuat === laBenNhan;
  const [chonBen, setBen] = useState<'xuat' | 'nhap'>('xuat');
  // Một bên (chi nhánh xuất hoặc nhận): thẻ theo chi nhánh đang làm việc, đổi chi nhánh là đổi theo; hai thẻ thì theo thẻ đang chọn.
  const benNhap = haiThe ? chonBen === 'nhap' : !isNew && laBenNhan && !laBenXuat;


  // Tồn ở chi nhánh + kho xuất tại ngày phiếu (không tính chính phiếu này).
  const skus = useMemo(() => [...new Set(v.lines.map((l) => l.sku).filter(Boolean))].sort(), [v.lines]);
  const tonCn = benNhap ? v.toBranchCode : v.fromBranchCode;
  const tonKho = benNhap ? toWh : fromWh;
  const stockQ = useQuery({
    queryKey: ['kho-transfer-stock', tonCn, tonKho, v.docDate, skus.join(','), benNhap ? '' : value.id],
    enabled: Boolean(tonCn && v.docDate && skus.length),
    queryFn: () => ckApi.stock({ branchCode: tonCn, warehouse: tonKho, date: v.docDate, skus, exceptId: benNhap ? undefined : value.id || undefined }),
  });
  const stock = stockQ.data?.stock ?? {};
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — tồn Z (chờ hoá đơn + không hoá đơn) theo cờ dòng sổ kho của phân kho xuất; tồn có HĐ = tồn − tồn Z (đóng góp)
  const stockZ = (stockQ.data as { stockZ?: Record<string, number> } | undefined)?.stockZ ?? {};
  const zNay = v.reasonCode === 'KHONG-HD';
  const khongHdSkus = useMemo(() => { const cho = new Set((khongHd.data ?? []).flatMap((x) => x.lines.map((l) => l.sku))); return skus.filter((s) => cho.has(s)); }, [khongHd.data, skus]);
  // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — số chứng từ dự kiến hiện ngay (đổi theo Chuyển kho Z) (đóng góp)
  const laZCk = zNay || khongHdSkus.length > 0;
  const doiDaiCk = /^CK[0-9]{7,}Z?$/.test(v.docNo) && v.docNo.endsWith('Z') !== laZCk && (value.reasonCode === 'KHONG-HD') !== laZCk;
  const soDuKienQ = useQuery({ queryKey: ['kho', 'ck-so-du-kien', v.docDate, laZCk], enabled: Boolean(v.docDate) && (!v.docNo || doiDaiCk), staleTime: 10_000,
    queryFn: () => api.get<{ docNo: string }>('/api/v1/kho/transfers/so-du-kien', { docDate: v.docDate, z: laZCk ? '1' : '0' }) });
  const soDuKienCk = soDuKienQ.data?.docNo ?? '';
  // [2026-12-12 03:30 PM Nguyễn Văn Thủy] TACHZ — tồn ĐÚNG LOẠI từng dòng: phiếu Z / dòng tích Z dùng tồn Z, dòng thường dùng tồn có hoá đơn; vượt tồn tính theo loại (đóng góp)
  // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: dòng không hoá đơn = dòng bỏ tích Xuất VAT (thay cột Z) (đóng góp)
  // [2026-12-31 09:14 AM Nguyễn Văn Thủy] MA-Z — Xuất VAT theo mã hàng, không chỉnh tay (mã đuôi Z = không hoá đơn) (đóng góp)
  const loaiDong = (l: CkLine) => (zNay || khongHdSkus.includes(l.sku) || laMaZ(l.sku) ? 'z' : 'hd');
  const tonLoai = (l: CkLine) => (stock[l.sku] === undefined ? undefined : loaiDong(l) === 'z' ? stockZ[l.sku] ?? 0 : (stock[l.sku] ?? 0) - (stockZ[l.sku] ?? 0));
  const usedBySku = useMemo(() => { const m = new Map<string, number>(); for (const l of v.lines) { const k = `${l.sku}|${loaiDong(l)}`; m.set(k, round4((m.get(k) ?? 0) + (l.qty || 0))); } return m; }, [v.lines, zNay, khongHdSkus]); // eslint-disable-line react-hooks/exhaustive-deps
  const overLines = benNhap ? [] : v.lines.filter((l) => { const t = tonLoai(l); return t !== undefined && (usedBySku.get(`${l.sku}|${loaiDong(l)}`) ?? 0) > t; });
  const over = [...new Set(overLines.map((l) => `${l.sku}|${loaiDong(l)}`))];
  const overText = (k: string) => { const [sku, loai] = k.split('|'); const l = v.lines.find((x) => x.sku === sku && loaiDong(x) === loai)!; return `${sku} ${loai === 'z' ? '(Z)' : ''} cần ${qtyText(usedBySku.get(k))}, tồn ${loai === 'z' ? 'không hoá đơn' : 'có hoá đơn'} ${qtyText(tonLoai(l))}`; };
  const soDongKhongXuat = zNay ? 0 : v.lines.filter((l) => l.sku && laMaZ(l.sku)).length;
  // [2026-11-27 kiennt] NT-KHO-003 — công tắc bizcity.kho.negative_stock (HT13): block = không duyệt xuất được khi vượt tồn (máy chủ cũng
  // chặn — KHO_STOCK_SHORT); allow_warn (mặc định) = hỏi lại như cũ. Lưu nháp không trừ tồn nên vẫn ghi được (đóng góp)
  const xuatAmQ = useQuery({ queryKey: ['setting', 'bizcity.kho.negative_stock', v.docDate], staleTime: 60_000,
    queryFn: () => api.get<{ value: unknown }>('/api/v1/settings/values/bizcity.kho.negative_stock', { date: v.docDate || undefined }) });
  const chanXuatAm = xuatAmQ.data?.value === 'block';
  const vuotTon = over.map(overText).join('; ');
  const chanMsg = chanXuatAm && over.length ? `Xuất quá số tồn ở kho xuất (đơn vị đang chặn xuất âm): ${vuotTon}` : '';

  /**
   * Gợi ý lô cho các dòng chưa ghi lô tay (lô trống hoặc lô phần mềm gợi ý): gộp theo mã, hỏi tồn lô ở kho xuất (hạn sớm trước),
   * mỗi lô một dòng; phần thiếu tồn lô để trống (khi ghi phần mềm tự chọn).
   */
  const suggest = async (lines: CkLine[], only?: Set<string>) => {
    if (!v.fromBranchCode) return lines;
    const target = lines.filter((l) => l.sku && l.qty > 0 && (!l.lotNo || l.lotAuto) && (!only || only.has(l.lineKey)));
    if (!target.length) return lines;
    const items = new Map<string, number>();
    for (const l of target) items.set(l.sku, round4((items.get(l.sku) ?? 0) + l.qty));
    try {
      const res = await ckApi.suggest({ branchCode: v.fromBranchCode, warehouse: fromWh, date: v.docDate, items: [...items].map(([sku, qty]) => ({ sku, qty })), except: value.outDocKey ? [value.outDocKey] : undefined });
      let short = 0, split = 0;
      const out: CkLine[] = [];
      const done = new Set<string>();
      for (const l of lines) {
        if (!target.includes(l)) { out.push(l); continue; }
        if (done.has(l.sku)) continue;
        done.add(l.sku);
        const s = res.find((x) => x.sku === l.sku);
        const first = target.find((x) => x.sku === l.sku)!;
        const takes = (s?.lots ?? []).filter((x) => x.take > 0);
        takes.forEach((x, i) => out.push({ ...first, lineKey: i === 0 ? first.lineKey : newLineKey(), qty: x.take, lotNo: x.lotNo || undefined, expDate: x.expDate ?? undefined, lotAuto: true }));
        if (takes.length > 1) split += 1;
        if (!takes.length || (s?.shortage ?? 0) > 0) {
          short += 1;
          out.push({ ...first, lineKey: takes.length ? newLineKey() : first.lineKey, qty: takes.length ? s!.shortage : items.get(l.sku)!, lotNo: undefined, expDate: undefined, lotAuto: true });
        }
      }
      setMsg(`Đã gợi ý lô hạn dùng sớm trước ở kho xuất ${fromWh || '(mặc định)'}${split ? ` · ${split} mã lấy từ nhiều lô (đã tách dòng)` : ''}${short ? ` · ${short} dòng thiếu tồn lô để trống (khi ghi phần mềm tự chọn)` : ''}. Sửa được trước khi ghi.`);
      return out;
    } catch (e) { setMsg(`Chưa gợi ý được lô: ${errorText(e)}`); return lines; }
  };

  /** Thêm một mã (trùng mã chưa ghi lô tay thì cộng số lượng), rồi gợi ý lô cho mã đó. */
  const addSku = async (sku: string, qty = 1, note?: string, base: CkLine[] = v.lines) => {
    let info: ItemRow | undefined;
    try { info = (await api.get<ItemRow[]>('/api/v1/inventory/items', { search: sku, limit: 5 })).find((x) => x.sku === sku); } catch { /* giữ mã */ }
    const same = base.find((l) => l.sku === sku && (!l.lotNo || l.lotAuto));
    const lines = same
      ? base.map((l) => (l === same ? { ...l, qty: round4(l.qty + qty) } : l))
      : [...base, { lineKey: newLineKey(), sku, name: info?.name ?? '', unit: info?.unit ?? '', qty, note, lotAuto: true }];
    return lines;
  };
  const onPick = async (sku: string) => {
    setPickKey((k) => k + 1);
    if (!sku) return;
    const lines = await addSku(sku);
    set({ lines: await suggest(lines, new Set(lines.filter((l) => l.sku === sku).map((l) => l.lineKey))) });
  };
  const onPaste = async (text: string) => {
    let lines = v.lines;
    const bad: string[] = [];
    for (const row of text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean)) {
      const [sku, q, ...rest] = row.split(/\t|;/).map((x) => x.trim());
      const qty = Number(String(q ?? '1').replace(/\./g, '').replace(',', '.'));
      if (!sku || /^m[aã]/i.test(sku) || !(qty > 0)) { if (sku && !/^m[aã]/i.test(sku)) bad.push(row); continue; }
      lines = await addSku(sku, qty, rest.join(' ') || undefined, lines);
    }
    set({ lines: await suggest(lines) });
    setPaste(null);
    if (bad.length) setMsg(`Bỏ qua ${bad.length} dòng không đọc được: ${bad.slice(0, 3).join(' | ')}`);
  };
  const setLine = (i: number, p: Partial<CkLine>) => set({ lines: v.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const reSuggestLine = async (i: number) => { const l = v.lines[i]; if (l && l.lotAuto) set({ lines: await suggest(v.lines, new Set([l.lineKey])) }); };

  const problems = [
    !v.docDate && 'Chưa nhập ngày',
    !v.fromBranchCode && 'Chưa chọn chi nhánh xuất',
    !v.toBranchCode && 'Chưa chọn chi nhánh nhập',
    sameBranch && fromWh === toWh && 'Cùng chi nhánh thì kho xuất và kho nhập phải khác nhau',
    !v.lines.length && 'Chưa có dòng hàng',
    v.lines.some((l) => !l.sku || !(l.qty > 0)) && 'Có dòng thiếu mã hàng hoặc số lượng',
  ].filter(Boolean) as string[];

  const save = async (close: boolean, mode?: 'draft' | 'ship') => {
    const duyetXuat = draftLike && (mode ?? 'ship') === 'ship';
    if (chanMsg && duyetXuat) { await thongBao({ tieuDe: 'Chưa duyệt xuất được', noiDung: `${chanMsg}. Sửa số lượng, hoặc Lưu nháp rồi nhập / chuyển hàng vào kho xuất trước.` }); return; }
    if (over.length && !chanXuatAm && !(await hoiXacNhan({ tieuDe: 'Vượt tồn ở kho xuất', noiDung: `${over.map(overText).join('; ')}. Vẫn ghi phiếu?`, dongY: 'Vẫn ghi' }))) return;
    let tachHangKhongXuatVat = false;
    if (draftLike && soDongKhongXuat > 0) {
      tachHangKhongXuatVat = await hoiXacNhan({ tieuDe: 'Tách hàng không xuất VAT (phiếu số + Z)', noiDung: `${soDongKhongXuat} dòng bỏ tích Xuất VAT (không hoá đơn) sẽ tách sang phiếu chuyển kho Z — số = số phiếu này + "Z", cùng ngày, kho, theo dõi cùng phiếu này. Tách ngay?`, dongY: 'Tách hàng không xuất VAT', huy: 'Chưa tách' });
      if (!tachHangKhongXuatVat && duyetXuat) { await thongBao({ tieuDe: 'Chưa duyệt xuất được', noiDung: 'Còn dòng bỏ tích Xuất VAT chưa tách — chọn Tách hàng không xuất VAT, hoặc Lưu nháp để tách sau.' }); return; }
    }
    onSave({ tachHangKhongXuatVat,
      docNo: v.docNo, docDate: v.docDate, fromBranchCode: v.fromBranchCode, fromWarehouse: v.fromWarehouse, toBranchCode: v.toBranchCode, toWarehouse: v.toWarehouse,
      reasonCode: khongHdSkus.length || v.reasonCode === 'KHONG-HD' ? 'KHONG-HD' : v.reasonCode, note: v.note, lines: v.lines, receiveNow: draftLike ? receiving : undefined, mode: draftLike ? mode ?? 'ship' : undefined,
    }, close);
  };
  // [2026-12-24 04:56 PM kiennt] BL-04 — phiếu nháp đã ghi: "Duyệt xuất" không kèm ghi, vì người vừa ghi là người sửa cuối nên không tự duyệt được (đóng góp)
  const nhapDaGhi = !isNew && value.status === 'draft';
  const khongDuyet = !nhapDaGhi ? '' : value.khongDuyetXuat || (coSuaChuaLuu(value, v) ? 'Có thay đổi chưa lưu: lưu nháp rồi nhờ người khác duyệt xuất' : soDongKhongXuat > 0 ? 'Còn dòng bỏ tích Xuất VAT chưa tách: người lập bấm Sửa, Lưu nháp và chọn tách trước' : '') || problems.join('; ') || chanMsg;
  const duyetXuatNhap = async () => {
    if (over.length && !(await hoiXacNhan({ tieuDe: 'Vượt tồn ở kho xuất', noiDung: `${over.map(overText).join('; ')}. Vẫn duyệt xuất?`, dongY: 'Vẫn duyệt xuất' }))) return;
    doAct(() => ckApi.ship(value.id, receiving));
  };
  const totalQty = round4(v.lines.reduce((s, l) => s + (l.qty || 0), 0));
  const totalRec = round4(v.lines.reduce((s, l) => s + (l.actualQty ?? l.qty ?? 0), 0));
  const showRec = value.status === 'received' || value.status === 'receiving';
  const coXem = !isNew && !adj && value.status !== 'cancelled' && value.status !== 'rejected' && !(batDauSua && value.status === 'draft');
  // [2026-12-27 10:38 PM Johnny Chu - Chu Hoàng Anh] BL-27 — khung chung không tự khoá ô như hộp thoại cũ: phiếu tự giữ chế độ xem; đang xem = khoá đầu phiếu + bảng dòng, chân chỉ còn nút xem được + Sửa
  const [viewing, setViewing] = useState(coXem);
  const khoa = readOnly || viewing || benNhap;
  const nhanHang = !isNew && (value.status === 'shipped' || value.status === 'receiving') && !adj && onReceive;
  const tomTatTrangThai = draftLike ? '' : value.status === 'shipped' ? `Đã xuất ${viDate(value.docDate)}, chờ nhận` : value.status === 'receiving' ? `Đang nhận: ${value.receipts?.filter((x) => x.kind === 'receipt').length ?? 1} lần, lần cuối ${viDate(value.receivedDate)}, còn chờ ${value.pendingQty ?? ''}` : value.status === 'received' ? `Đã nhận ${viDate(value.receivedDate)}${value.receivedBy ? ` · ${value.receivedBy}` : ''}${value.receivedNote ? ` · ${value.receivedNote}` : ''}` : value.receivedNote || '';
  const duyetDieuChinh = async () => {
    if (value.einvoice) { const no = await ask(`Phiếu XK-VCNB điện tử ${value.einvoice.no} đã phát hành`, 'Số phiếu thay thế / điều chỉnh', 1); if (!no) return; doAct(() => ckApi.adjustApprove(value.id, { no, serial: value.einvoice?.serial })); }
    else doAct(() => ckApi.adjustApprove(value.id));
  };
  const huyDieuChinh = async () => { if (await hoiXacNhan({ tieuDe: 'Huỷ điều chỉnh', noiDung: 'Bỏ thay đổi, phiếu về bản đã duyệt?', dongY: 'Huỷ điều chỉnh', huy: 'Không' })) doAct(() => ckApi.adjustCancel(value.id)); };
  const ghiSoDienTu = async () => { const no = await ask('Ghi số phiếu điện tử', 'Số phiếu XK-VCNB điện tử đã phát hành', 1); if (no) doAct(() => ckApi.einvoice(value.id, { no })); };
  type Dg = CkLine;
  // [2027-01-02 03:00 PM Nguyễn Văn Thủy] CK-2DAU — thực nhận lệch số trên phiếu: nút Tiện ích tô vàng, gợi ý lập phiếu chuyển bù (dùng một lần, chung hai đầu) (đóng góp)
  const gy = value.goiYBu;
  const tomTatBu = gy ? [gy.thieu.length ? `thiếu ${gy.thieu.map((x) => `${x.sku} ${qtyText(x.qty)}`).join(', ')}` : '', gy.thua.length ? `thừa ${gy.thua.map((x) => `${x.sku} ${qtyText(x.qty)}`).join(', ')}` : ''].filter(Boolean).join('; ') : '';
  const lapPhieuBu = async () => {
    if (!gy?.dung) return;
    const noi = [gy.thieu.length ? `Thiếu: phiếu chuyển ${value.toBranchCode} → ${value.fromBranchCode} trả phần thiếu.` : '', gy.thua.length ? `Thừa: phiếu chuyển ${value.fromBranchCode} → ${value.toBranchCode} phần thừa.` : ''].filter(Boolean).join(' ');
    if (await hoiXacNhan({ tieuDe: 'Lập phiếu chuyển bù', noiDung: `${tomTatBu}. ${noi} Phiếu lập ở Nháp, nối với phiếu ${value.docNo}; lập rồi không lập lại được.`, dongY: 'Lập phiếu bù' })) doAct(() => ckApi.goiYBu(value.id));
  };
  const xemThue = async () => {
    try {
      const p = await api.get<{ cach: string; lyDo: string; chungTu: { ben: string; loai: string; branchCode: string }[] }>(`/api/v1/kho/transfers/${value.id}/thue`);
      const TEN: Record<string, string> = { 'xuat-kho-van-chuyen-noi-bo': 'Phiếu xuất kho kiêm vận chuyển nội bộ điện tử', 'nhap-kho-noi-bo': 'Nhập kho nội bộ', 'hoa-don-ban-buon': 'Hoá đơn bán buôn', 'phieu-nhap-mua': 'Phiếu nhập mua (NCC = chi nhánh xuất)' };
      await thongBao({ tieuDe: 'Sổ thuế của phiếu', noiDung: [p.lyDo, ...p.chungTu.map((c) => `${c.branchCode}: ${TEN[c.loai] ?? c.loai}`)].join('\n') });
    } catch (e) { await thongBao({ tieuDe: 'Sổ thuế của phiếu', noiDung: errorText(e) }); }
  };
  const tienIch: MucMenu[] = isNew ? [] : [
    ...(gy?.dung && quyen.receive ? [{ key: 'bu', label: 'Lập phiếu chuyển bù theo thực nhận', title: tomTatBu, onClick: () => void lapPhieuBu() }] : []),
    ...(gy?.daLap ?? []).map((x) => ({ key: `mo-${x.id}`, label: `Mở phiếu bù ${x.docNo} (${x.kind === 'thieu' ? 'trả phần thiếu' : 'chuyển phần thừa'})`, onClick: () => onMoPhieu?.(x.id) })),
    ...(value.status !== 'draft' ? [{ key: 'thue', label: 'Xem cách lên sổ thuế', onClick: () => void xemThue() }] : []),
  ];
  return (
    <KhungChungTu title={`Phiếu chuyển kho (kiêm ${benNhap ? 'nhập' : 'xuất'} kho)${v.docNo ? ` ${v.docNo}` : ' (mới)'}`} badges={!isNew ? <span className={`badge ${value.status === 'received' ? 'badge-ok' : value.status === 'draft' ? 'badge-gray' : value.status === 'cancelled' || value.status === 'rejected' ? 'badge-bad' : 'badge-warn'}`}>{statusText(value)}</span> : undefined}
      helpKey="kho-phieu-chuyen-kho" viewing={viewing && !readOnly} readOnly={readOnly} onEdit={() => setViewing(false)} onClose={onClose}
      footer={(banner) => <>
      <span className="hop-chan-trai">
        {!isNew && <span data-view-ok><PrintButton screen="KHO01" templates={TRADE_TEMPLATES.transfer!} title="In phiếu theo nội dung đã ghi (sửa xong bấm Ghi rồi mới in)" getDocs={() => [toPrintDoc(value)]} /></span>}
        {posted && !adj && <>
          {quyen.update && !value.einvoice && <button className="btn" data-view-ok disabled={saving} title={saving ? 'Đang ghi…' : 'Ghi số phiếu xuất kho kiêm vận chuyển nội bộ điện tử đã phát hành'} onClick={() => void ghiSoDienTu()}>Ghi số phiếu điện tử</button>}
        </>}
        {tienIch.length > 0 && <span data-view-ok className={gy?.dung ? 'ck-tien-ich-vang' : undefined} title={gy?.dung ? `Thực nhận lệch số trên phiếu: ${tomTatBu} — lập phiếu chuyển bù` : undefined}><NutMenu nhan="Tiện ích" muc={tienIch} /></span>}
        {adj && quyen.adjust && <button className="btn" disabled={saving} title={saving ? 'Đang ghi…' : 'Bỏ thay đổi, phiếu về bản đã duyệt; sổ không đổi'} onClick={() => void huyDieuChinh()}>Huỷ điều chỉnh</button>}
      </span>
      <span className="grow">{banner}</span>
        {nhanHang && benNhap && <button className="btn btn-primary" data-view-ok onClick={onReceive} title="Duyệt nhận: cộng tồn bên nhận đủ số trên phiếu; thực nhận chỉ ghi chú, lệch thì lập phiếu chuyển bù ở Tiện ích">Duyệt nhận</button>}
        {viewing && !readOnly && <button className="btn" data-view-ok onClick={() => setViewing(false)} title="Sửa phiếu (F2)">Sửa</button>}
        {draftLike && !readOnly && !benNhap && <>
          {!viewing && <button className={nhapDaGhi ? 'btn btn-primary' : 'btn'} disabled={saving || problems.length > 0} title={saving ? 'Đang ghi…' : problems.join('; ') || 'Lưu nháp: chưa trừ tồn, chưa vào sổ, sửa thoải mái'} onClick={() => void save(false, 'draft')}>Lưu nháp</button>}
          {quyen.approveIssue && nhapDaGhi && <button className="btn" data-view-ok disabled={saving || Boolean(khongDuyet)} title={saving ? 'Đang ghi…' : khongDuyet || 'Duyệt xuất đúng bản đã ghi: trừ tồn bên chuyển, ghi sổ đầu xuất'} onClick={() => void duyetXuatNhap()}>Duyệt xuất</button>}
          {quyen.approveIssue && isNew && <button className="btn btn-primary" disabled={saving || problems.length > 0 || Boolean(chanMsg)} title={saving ? 'Đang ghi…' : problems.join('; ') || chanMsg || 'Ghi và duyệt xuất: trừ tồn bên chuyển, ghi sổ đầu xuất (Ctrl+S)'} onClick={() => void save(false, 'ship')}>Ghi và duyệt xuất</button>}
        </>}
        {adj && <>
          <button className="btn" disabled={saving || problems.length > 0} title={saving ? 'Đang ghi…' : problems.join('; ') || 'Ghi nội dung điều chỉnh — sổ chưa đổi'} onClick={() => void save(false)}>Ghi</button>
          {quyen.receive && adj.both && !adj.confirmedBy && <button className="btn" disabled={saving} title={saving ? 'Đang ghi…' : 'Bên nhận đồng ý điều chỉnh hai đầu (phiếu đã nhận)'} onClick={() => doAct(() => ckApi.adjustConfirm(value.id))}>Bên nhận xác nhận</button>}
          {quyen.adjustApprove && <button className="btn btn-primary" disabled={saving || problems.length > 0 || (adj.both && !adj.confirmedBy)} title={saving ? 'Đang ghi…' : problems.join('; ') || (adj.both && !adj.confirmedBy ? 'Chờ bên nhận xác nhận' : 'Đảo bút toán bản đã duyệt, ghi bản điều chỉnh')} onClick={() => void duyetDieuChinh()}>Duyệt điều chỉnh</button>}
        </>}
        <button className="btn" data-view-ok onClick={onClose}>Đóng</button>
      </>}>
      <DocumentGateBanner advisories={gate.advisories} />
      {adj && <div className="alert alert-warn" title="Bút toán bản đã duyệt vẫn nằm trong sổ cho tới khi duyệt điều chỉnh">
        <b>{adj.both ? 'Đang điều chỉnh hai đầu' : 'Đang điều chỉnh phiếu đã duyệt xuất'}</b> — sổ vẫn theo bản đã duyệt; đầu nhận bị khoá nhận. Lý do: {adj.reason} · {adj.by}, {new Date(adj.at).toLocaleString('vi-VN')}
        {adj.both && <> · {adj.confirmedBy ? `Bên nhận đã xác nhận: ${adj.confirmedBy}` : 'Chờ bên nhận xác nhận'}</>}
        {value.einvoice && <> · Phiếu điện tử {value.einvoice.no} đã phát hành: khi duyệt phải ghi số phiếu thay thế / điều chỉnh</>}
      </div>}
      {nhapDaGhi && quyen.approveIssue && value.khongDuyetXuat && <div className="alert alert-warn">{value.khongDuyetXuat}.</div>}
      {msg && <div className="alert alert-ok ck-msg">{msg}</div>}
      {Boolean(error) && <div className="alert alert-bad">{errorText(error)}</div>}
      {/* [2026-12-10 kiennt] NT-KHO-014 — liên kết phiếu trả phần nhận thiếu ↔ phiếu gốc (đóng góp) */}
      {haiThe && <div className="tabs" role="tablist">
        <button type="button" role="tab" data-view-ok className={`tab ${!benNhap ? 'active' : ''}`} onClick={() => setBen('xuat')} title={`Bên xuất ${value.fromBranchCode}: duyệt xuất, tồn bên xuất`}>Xuất · {value.fromBranchCode}</button>
        <button type="button" role="tab" data-view-ok className={`tab ${benNhap ? 'active' : ''}`} onClick={() => setBen('nhap')} title={`Bên nhận ${value.toBranchCode}: duyệt nhận, tồn bên nhận`}>Nhập · {value.toBranchCode}</button>
      </div>}
      {value.returnOf && <div className="alert alert-info" role="status">Phiếu chuyển bù của phiếu <b className="mono">{value.returnOf.docNo}</b>
        {onMoPhieu && <> · <button type="button" className="btn btn-xs" data-view-ok onClick={() => onMoPhieu(value.returnOf!.id)}>Mở phiếu gốc</button></>}</div>}
      {(value.returns?.length ?? 0) > 0 && <div className="alert alert-info" role="status">Phiếu chuyển bù:
        {value.returns!.map((x) => { const k = gy?.daLap.find((y) => y.id === x.id)?.kind; return <span key={x.id}> <button type="button" className="btn btn-xs" data-view-ok title="Mở phiếu chuyển bù" disabled={!onMoPhieu} onClick={() => onMoPhieu?.(x.id)}>{x.docNo} · {k === 'thua' ? 'chuyển phần thừa' : 'trả phần thiếu'} · {x.status === 'draft' ? 'Nháp' : x.status === 'shipped' ? 'Đã xuất, chờ nhận' : 'Đã nhận'}</button></span>; })}</div>}
      {chanMsg && draftLike && !readOnly && <div className="alert alert-bad" style={{ fontSize: 12.5 }}>Chưa duyệt xuất được — {chanMsg}. Sửa số lượng, hoặc <b>Lưu nháp</b> rồi nhập / chuyển hàng vào kho xuất trước.</div>}
      <div className="ph-the-gop">
        <KhungThongTin khoa={khoa} tomTat={[['Số', v.docNo || 'phiếu mới'], ['Ngày', viDate(v.docDate)], ['Xuất', [v.fromBranchCode, fromWh].filter(Boolean).join(' · ')], ['Nhập', [v.toBranchCode, toWh].filter(Boolean).join(' · ')], ['Trạng thái', isNew ? '' : statusText(value)], ['Diễn giải', v.note]]}>
          <NhomThongTin ten="Chuyển kho" className="nhom-ncc">
            {/* [2026-12-11 Nguyễn Văn Thủy] HOADONZ — chọn ngay đầu phiếu: chuyển hàng có hoá đơn hay hàng Z (không hoá đơn, số phiếu đuôi Z dải riêng — phiếu bill Z của chuyển kho);
                hàng chưa có chứng từ mua thì phần mềm tự chọn Z (đóng góp) */}
            <div className="field"><label title={'Hàng Z = không hoá đơn: số phiếu đuôi Z (dải riêng, đồng bộ thuế loại ra), dòng hàng hai đầu mang cờ không hoá đơn để tính tồn Z.'}>Hàng chuyển</label>
              <select className="select input" disabled={readOnly || khongHdSkus.length > 0} title={khongHdSkus.length > 0 ? 'Hàng chưa có hoá đơn mua — phần mềm tự chọn hàng Z' : readOnly ? 'Phiếu đã duyệt: không đổi' : 'Chuyển hàng có hoá đơn hay hàng Z (không hoá đơn)'}
                value={khongHdSkus.length > 0 || v.reasonCode === 'KHONG-HD' ? 'z' : 'hd'} onChange={(e) => set({ reasonCode: e.target.value === 'z' ? 'KHONG-HD' : undefined })}>
                <option value="hd">Hàng có hoá đơn</option><option value="z">Hàng Z — không hoá đơn</option></select></div>
            <div className="field"><label title="Chi nhánh giao hàng — điền sẵn chi nhánh đang làm việc">Chi nhánh xuất</label><BranchPicker value={v.fromBranchCode} activeOnly onChange={(c) => set({ fromBranchCode: c, fromWarehouse: '' })} /></div>
            <div className="field"><label title="Chọn đúng chi nhánh xuất để chuyển giữa hai kho trong cùng chi nhánh">Chi nhánh nhập</label><BranchPicker value={v.toBranchCode} activeOnly onChange={(c) => set({ toBranchCode: c, toWarehouse: '' })} /></div>
            <div className="field"><label title="Chỉ các kho của chi nhánh xuất; mọi dòng xuất từ kho này">Kho xuất</label><ChonKho branchCode={v.fromBranchCode} value={v.fromWarehouse} disabled={readOnly} title={readOnly ? t("bang:khoa.view_only") : undefined} onChange={(c) => set({ fromWarehouse: c })} /></div>
            <div className="field"><label title="Chỉ các kho của chi nhánh nhập">Kho nhập</label><ChonKho branchCode={v.toBranchCode} value={v.toWarehouse} disabled={readOnly} title={readOnly ? t("bang:khoa.view_only") : undefined} avoid={sameBranch ? fromWh : undefined} onChange={(c) => set({ toWarehouse: c })} /></div>
            <div className="field span4"><label>Diễn giải</label><input className="input" value={v.note} placeholder={v.toBranchCode ? `Chuyển hàng sang ${v.toBranchCode}${bname(v.toBranchCode) ? ` — ${bname(v.toBranchCode)}` : ''}` : ''} onChange={(e) => set({ note: e.target.value })} /></div>
            {/* [2026-12-07 Nguyễn Văn Thủy] KHO — chuyển kho KHÔNG chọn lý do: hàng còn chờ hoá đơn mua (nhập trước) thì phần mềm tự đánh dấu
                "Chuyển kho không hoá đơn" theo chứng từ thực tế, đầu nhận ghi "Nhận kho không hoá đơn", theo dõi ở KHO10 (đóng góp) */}
            {khongHdSkus.length > 0 && <div className="field span4"><label title="Tự nhận ra theo phiếu nhập kho chưa có hoá đơn mua của chi nhánh xuất">Hàng chưa hoá đơn</label>
              <small className="muted" title={khongHdSkus.join(', ')}>{khongHdSkus.length} mã chưa có hoá đơn mua — phiếu ghi "Chuyển kho Z (không hoá đơn)", theo dõi ở KHO10</small></div>}
          </NhomThongTin>
          <NhomThongTin ten="Chứng từ" className="nhom-ct">
            <div className="field"><label title="Số kế tiếp của dãy (đuôi Z = chuyển kho Z, dải riêng). Số chính thức cấp lúc ghi">Số chứng từ{doiDaiCk && soDuKienCk ? <small className="muted"> → {soDuKienCk} khi ghi</small> : null}</label><input className="input mono" value={v.docNo} placeholder={soDuKienCk} onChange={(e) => set({ docNo: e.target.value.trim() })} /></div>
            <div className="field"><label title="Ngày xuất kho">Ngày chứng từ</label><NgayInput className="input" value={v.docDate} onChange={(e) => set({ docDate: e.target.value })} /></div>
            <div className="field"><label>Trạng thái</label><input className="input" readOnly title={tomTatTrangThai || undefined} value={isNew ? 'Mới' : statusText(value)} /></div>
            {value.einvoice && <div className="field"><label title="Phiếu xuất kho kiêm vận chuyển nội bộ điện tử đã phát hành">Phiếu điện tử</label><input className="input mono" readOnly value={`${value.einvoice.serial ? `${value.einvoice.serial} · ` : ''}${value.einvoice.no}`} /></div>}
            {draftLike && <div className="field"><label>&nbsp;</label><label className="row" style={{ gap: 6, fontWeight: 400 }} title="Bỏ tích: chờ thủ kho nhập xác nhận (hàng nằm ở hàng đang chuyển). Cùng chi nhánh thì mặc định nhận luôn">
              <input type="checkbox" checked={receiving} onChange={(e) => setReceiveNow(e.target.checked)} /> Nhận luôn khi ghi</label></div>}
          </NhomThongTin>
        </KhungThongTin>
        <PhanPhieu ten="Hàng hoá" so={v.lines.length} khongDau>
          <ThanhBang
            trai={!khoa && <>
              <div style={{ width: 300 }} title="Gõ mã / tên / mã vạch rồi Enter để thêm dòng; trùng mã thì cộng số lượng">
                <ItemPicker key={pickKey} stockBranch={v.fromBranchCode ?? ''} stockWarehouse={fromWh} value="" onChange={(c) => void onPick(c)} placeholder="Thêm hàng: mã / tên / mã vạch" />
              </div>
              <button type="button" className="btn btn-sm" disabled={!v.lines.length || !v.fromBranchCode} title={!v.lines.length ? 'Chưa có dòng hàng' : !v.fromBranchCode ? 'Chọn chi nhánh xuất trước' : 'Điền lô hạn dùng sớm trước ở kho xuất cho các dòng chưa ghi lô tay'} onClick={async () => set({ lines: await suggest(v.lines.map((l) => (l.lotNo && !l.lotAuto ? l : { ...l, lotAuto: true }))) })}>Gợi ý lô</button>
            </>}
            phai={!khoa && <NutBieuTuong ten="Nhập từ Excel" onClick={() => setPaste('')}><FileUp size={16} /></NutBieuTuong>} />
          <BangDong<Dg> rows={v.lines} rowKey={(l) => l.lineKey} khoa={readOnly ? (value.status === 'cancelled' ? 'Phiếu đã huỷ — không sửa được' : 'Phiếu đã ghi — bấm Lập điều chỉnh để sửa') : viewing && 'Đang xem — bấm Sửa để chỉnh'} rongToiThieu={1150} style={{ overflowX: 'auto', minWidth: 0, maxWidth: '100%' }}
            trong="Chưa có dòng hàng — gõ mã hàng ở ô Thêm hàng rồi Enter, hoặc Nhập từ Excel" cot={[
            { key: 'stt', ten: '#', o: (_, i) => i + 1, cong: String(v.lines.length) },
            { key: 'whOut', ten: 'Kho xuất', title: 'Phân kho xuất (theo đầu phiếu)', oClass: () => 'mono muted', o: () => fromWh || 'mặc định' },
            { key: 'whIn', ten: 'Kho nhập', title: 'Phân kho nhập (theo đầu phiếu)', oClass: () => 'mono muted', o: () => toWh || 'mặc định' },
            { key: 'sku', ten: 'Mã hàng', oClass: () => 'mono', o: (l) => l.sku },
            { key: 'name', ten: 'Tên hàng', rong: 200, o: (l) => l.name },
            { key: 'unit', ten: 'ĐVT', o: (l) => l.unit },
            // [2026-12-12 03:30 PM Nguyễn Văn Thủy] TACHZ — cột dòng không hoá đơn, ghi xong tách sang phiếu chuyển kho Z (đóng góp)
            // [2026-12-15 12:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: cột Z đổi thành cột "Xuất VAT" như phân hệ Mua / Bán — tích (mặc định) = hàng có hoá đơn; bỏ tích = chuyển hàng không hoá đơn
            //   (tồn Z), ghi xong tách sang phiếu số + "Z". Phiếu chuyển kho Z thì mọi dòng bỏ tích, khoá (đóng góp)
            { key: 'xuatvat', ten: t('ketoan:vat.export'), title: zNay ? t('ketoan:vat.transfer_z_all') : t('ketoan:vat.transfer_col_tip'),
              // [2027-01-02 04:50 PM Nguyễn Văn Thủy] CK-2DAU — Xuất VAT theo mã, không can thiệp: mã thường tích sẵn, mã đuôi Z không tích; vẽ ô cố định để chế độ xem vẫn thấy dấu tích (đóng góp)
              o: (l: Dg) => { const co = !(zNay || laMaZ(l.sku) || khongHdSkus.includes(l.sku)); return <span role="checkbox" aria-checked={co} aria-disabled="true" className={`ck-vat${co ? ' ck-vat-co' : ''}`}
                title={zNay ? t('ketoan:vat.transfer_z_fixed') : khongHdSkus.includes(l.sku) ? t('ketoan:vat.transfer_no_purchase_invoice') : laMaZ(l.sku) ? t('ketoan:vat.z_item_locked') : t('ketoan:vat.item_code_locked')}>{co ? '✓' : ''}</span>; } },
            { key: 'ton', ten: benNhap ? 'Tồn bên nhận' : 'Tồn', so: true, title: `Tồn ĐÚNG LOẠI của dòng ở ${tonCn || (benNhap ? 'chi nhánh nhận' : 'chi nhánh xuất')}${tonKho ? ` · ${tonKho}` : ''} ngày ${viDate(v.docDate)} (không tính phiếu này): dòng thường = tồn có hoá đơn, dòng Z = tồn không hoá đơn. Đỏ = vượt tồn`,
              oClass: (l) => (over.includes(`${l.sku}|${loaiDong(l)}`) ? 'ck-over' : undefined),
              oTitle: (l) => (stock[l.sku] === undefined ? undefined : `${loaiDong(l) === 'z' ? 'Tồn không hoá đơn (Z)' : 'Tồn có hoá đơn'}: ${qtyText(tonLoai(l))} — tổng tồn ${qtyText(stock[l.sku])} = có HĐ ${qtyText((stock[l.sku] ?? 0) - (stockZ[l.sku] ?? 0))} + Z ${qtyText(stockZ[l.sku] ?? 0)}${over.includes(`${l.sku}|${loaiDong(l)}`) ? ` · cả phiếu chuyển ${qtyText(usedBySku.get(`${l.sku}|${loaiDong(l)}`))}` : ''}`),
              o: (l) => (stockQ.isFetching && stock[l.sku] === undefined ? '…' : stock[l.sku] === undefined ? '' : qtyText(tonLoai(l))) },
            { key: 'lot', ten: 'Số lô', title: 'Phần mềm gợi ý hạn sớm trước; trống thì khi ghi tự chọn', rong: 110, o: (l, i) => <input className={`input mono ${l.lotAuto && l.lotNo ? 'ck-auto' : ''}`} value={l.lotNo ?? ''} placeholder="tự chọn" title={l.lotAuto && l.lotNo ? 'Lô phần mềm gợi ý (hạn sớm trước) — sửa được' : undefined} onChange={(e) => setLine(i, { lotNo: e.target.value.trim() || undefined, lotAuto: false })} /> },
            { key: 'exp', ten: 'Hạn dùng', rong: 120, o: (l, i) => <NgayInput className="input" value={l.expDate ?? ''} onChange={(e) => setLine(i, { expDate: e.target.value || undefined, lotAuto: false })} /> },
            { key: 'qty', ten: 'Số lượng', so: true, title: 'Số lượng xuất (đơn vị tính tồn kho)', rong: 90, o: (l, i) => <NumInput value={l.qty} onChange={(n) => setLine(i, { qty: n ?? 0 })} onBlur={() => void reSuggestLine(i)} />, cong: qtyText(totalQty) },
            { key: 'rec', ten: 'Thực nhận', so: true, title: 'Số bên nhận đếm được lúc duyệt nhận — chỉ ghi chú: tồn bên nhận cộng đủ số lượng trên phiếu; lệch thì lập phiếu chuyển bù ở Tiện ích',
              oClass: (l) => (showRec && l.actualQty !== undefined && l.actualQty !== l.qty ? 'ck-over' : undefined), o: (l) => (showRec ? qtyText(l.actualQty ?? l.qty) : ''), cong: showRec ? qtyText(totalRec) : '' },
            { key: 'gia', ten: 'Đơn giá', so: true, title: 'Đơn giá vốn đầu xuất (tháng chưa tính giá vốn thì trống)', o: (l) => (l.unitCost === undefined ? '' : num(l.unitCost)) },
            { key: 'tien', ten: 'Thành tiền', so: true, title: 'Giá trị vốn đầu xuất của dòng', o: (l) => (l.amount === undefined ? '' : num(l.amount)), cong: v.lines.some((l) => l.amount !== undefined) ? num(v.lines.reduce((t, l) => t + (l.amount ?? 0), 0)) : '' },
            { key: 'note', ten: 'Ghi chú', rong: 150, o: (l, i) => <input className="input" value={l.note ?? ''} onChange={(e) => setLine(i, { note: e.target.value || undefined })} /> },
            { key: 'xoa', ten: '', an: readOnly, o: (_, i) => <button type="button" className="btn btn-xs" title="Bỏ dòng" onClick={() => set({ lines: v.lines.filter((_, j) => j !== i) })}>×</button> },
          ]} />
          {problems.length > 0 && !khoa && <div className="muted" style={{ fontSize: 12 }}>Chưa ghi được: {problems.join(' · ')}</div>}
          {!khoa && <GiaVonUocTinh branchCode={v.fromBranchCode} date={v.docDate} lines={v.lines.map((l) => ({ sku: l.sku, qty: l.qty }))} />}
        </PhanPhieu>
      </div>
      {/* [2026-11-12 kiennt] NT-QUY-001 — đính kèm chứng từ gốc (biên bản giao nhận, lệnh điều động…) theo chứng từ đầu xuất; phiếu mới: ghi trước */}
      <PhanPhieu ten="Tệp đính kèm" moSan={false}><TepChungTu docRef={docRefOf(value.outDocKey)} defaultKind="bien_ban" /></PhanPhieu>
      {!!value.adjustments?.length && <PhanPhieu ten="Lịch sử điều chỉnh / chênh lệch" so={value.adjustments.length} moSan={false}>
        <BangDong<NonNullable<CkDoc['adjustments']>[number]> rows={value.adjustments} rowKey={(_, i) => String(i)} cot={[
          { key: 'kind', ten: 'Loại', o: (h) => (h.kind === 'chenh_lech' ? 'Biên bản chênh lệch' : h.both ? 'Điều chỉnh hai đầu' : 'Điều chỉnh đầu xuất') },
          { key: 'by', ten: 'Người lập', o: (h) => <>{h.by}<br /><small className="muted">{new Date(h.at).toLocaleString('vi-VN')}</small></> },
          { key: 'reason', ten: 'Lý do', o: (h) => h.reason },
          { key: 'ok', ten: 'Xác nhận / duyệt', o: (h) => [h.confirmedBy && `Nhận xác nhận: ${h.confirmedBy}`, h.approvedBy && `Duyệt: ${h.approvedBy}`].filter(Boolean).join(' · ') || '—' },
          { key: 'changes', ten: 'Thay đổi', o: (h) => h.changes.join('; ') || '—' },
          { key: 'einv', ten: 'Phiếu điện tử', o: (h) => (h.einvoiceOld?.no && h.einvoiceNew?.no && h.einvoiceOld.no !== h.einvoiceNew.no ? `${h.einvoiceOld.no} → ${h.einvoiceNew.no}` : h.einvoiceNew?.no ?? '—') },
        ]} />
      </PhanPhieu>}
      {paste !== null && <DanExcel onCancel={() => setPaste(null)} onOk={(t) => void onPaste(t)} />}
    </KhungChungTu>
  );
}

function DanExcel({ onOk, onCancel }: { onOk: (text: string) => void; onCancel: () => void }) {
  const [t, setT] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <HopThoaiChung hep title="Nhập dòng hàng từ Excel" onClose={onCancel} chanPhai={<><button className="btn btn-primary" disabled={!t.trim()} title={t.trim() ? undefined : 'Dán dữ liệu từ Excel trước'} onClick={() => onOk(t)}>Thêm vào phiếu</button><button className="btn" onClick={onCancel}>Huỷ</button></>}>
      <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Chép các cột <b>Mã hàng · Số lượng · Ghi chú</b> trong Excel rồi dán vào đây (dòng tiêu đề tự bỏ qua). Trùng mã thì cộng số lượng; lô tự gợi ý hạn sớm trước.</div>
      <textarea ref={ref} className="input mono" style={{ width: '100%' }} rows={12} value={t} onChange={(e) => setT(e.target.value)} placeholder={'100861009B\t12\n100021004\t6\tHàng trưng bày'} />
    </HopThoaiChung>
  );
}
