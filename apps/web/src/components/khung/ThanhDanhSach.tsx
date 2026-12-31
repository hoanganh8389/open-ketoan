// [2026-12-02 07:08 PM kiennt] NT-MH-039 — thanh nút chung của màn danh sách (MH11, MH17, hợp đồng…): một chỗ quy định bố cục và thứ tự nút,
//   mỗi màn chỉ khai ô lọc bên trái, nút Thêm, bảng nối với Xuất Excel / Thiết lập cột, ngăn Bộ lọc, mã hướng dẫn (đóng góp)
// [2026-12-02 07:28 PM kiennt] NT-MH-039 — thêm `nutChinh`: việc chính của màn làm việc (MH16 Lưu, MH02 Lập đơn đặt, MH19 Chốt đề nghị) (đóng góp)
// [2026-12-02 10:10 PM kiennt] NT-MH-039 — thêm `TheDanhSach`: hàng thẻ chia nhóm của màn danh sách (MH11 Tất cả · Hợp đồng · Đơn đặt hàng…, MH19 Đề xuất chuyển · Đề nghị đã chốt), đặt trên thanh nút (đóng góp)
// [2026-12-02 09:05 PM kiennt] NT-MH-039 — thêm `chiNhanh` / `ky` / `dauTrai`: ô Chi nhánh dạng cây và ô kỳ dựng sẵn, màn chỉ truyền giá trị (đóng góp)
// [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: BIZCITY-EXTENSION §3g — khuôn MH11 duy nhất: `chon` (thanh "Đã chọn N" khi tích dòng); `trai` chỉ cảnh báo động; `nutChinh` / `nutRieng` không dùng cho màn mới (đóng góp)
// [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn: không khai `bang` thì thanh nhận Xuất / Cột của lưới chính của màn (BangChinh) (đóng góp)
// [2026-12-22 11:38 AM Võ Hoàng] S047-46 — nút của thanh khai bằng `ActionDef` của lõi (`resolveActions` + `useActionRunner`: quyền, khoá có lý do, không chạy hai lần); `thaoTac` cho việc của màn (thay `nutRieng`); `can`; chữ qua t(); DOM giữ như MH11 (đóng góp)
/**
 * THANH DANH SÁCH — thanh nút một hàng đặt trên bảng danh sách (DataGrid `gon`).
 *   Trái, theo thứ tự: `chiNhanh` (ô Chi nhánh dạng cây) · `ky` (một ô lịch từ – đến)
 *     · `trai` (ô lọc khác dạng chip, nhãn nằm trong viền). Lọc phụ (vd Nhóm hàng) để trong `boLoc` (dựng bằng `useBoLoc`).
 *   Phải, thứ tự cố định: `nutChinh` (việc chính của màn: Lưu, Lập đơn đặt…) · Thêm ▾ · `nutRieng` · Làm mới · Nhập từ Excel · Xuất Excel · In danh sách · Bộ lọc · Thiết lập cột · Hướng dẫn.
 *   Màn chia nhiều nhóm / kiểu xem: hàng thẻ `TheDanhSach` đặt ngay trên thanh (như MH11), không dùng nút chuyển dạng đoạn.
 *   `thaoTac`: việc của màn không phải lập phiếu, không phải việc trên dòng (Đối chiếu…) — khai như `ActionDef` của lõi, đứng chỗ `nutRieng` cũ.
 *   Mọi nút tiện ích (Làm mới, Nhập Excel, In, Hướng dẫn) và `thaoTac` đi qua `resolveActions` + `useActionRunner` của lõi (S047-46).
 *   Nút nào không khai thì không hiện. `bang` = `useNutBang()` nối với `<DataGrid exportRef={bang.xuat} columnsRef={bang.cot} />`.
 *   `thayDauTrang` (mặc định bật): ẩn nút Làm mới / In / Hướng dẫn trùng ở đầu trang; màn đang là thẻ chọn trên thanh chức năng
 *   thì ẩn cả dòng tiêu đề (khung.css).
 */
import { useState, type ReactNode } from 'react';
import { FileUp, HelpCircle, Printer, RefreshCw } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { BulkActionBar, resolveActions, useActionRunner, type ActionDef, type ResolvedAction } from '@bizcity/web-shell/list-actions';
import { HelpDrawer } from '@/components/HelpDrawer';
import { NutBang, NutBieuTuong, type useNutBang } from './HopThoaiChung';
import { OChiNhanh } from '@/components/ThanhLocChuan';
import { NutLocGon, OKyGon, type BoLocDanhSach } from './LocGon';
import { NutMenu, NutThemChungTu, type LuaChonThem } from './NutMenu';
import type { ThaoTacThanh } from '@ketoan/ui-kit';
import { useBangCuaThanh, useBangRieng } from './BangChinh';
import { ThanhTren } from './ThanhTren';
import { useQuyenMan } from '@/lib/auth';
import './khung.css';

export type { BoLocDanhSach, ThaoTacThanh };
/** Hàng thẻ chia nhóm của màn danh sách, đặt ngay trên `ThanhDanhSach` (thẻ đang chọn gạch dưới màu chủ đạo). Chỉ một thẻ thì không hiện. */
// [2026-12-02 10:25 PM kiennt] NT-MH-039 — một thẻ thì không vẽ hàng thẻ (đóng góp)
export function TheDanhSach<K extends string>({ ds, chon, onChon }: { ds: readonly (readonly [K, ReactNode])[]; chon: K; onChon: (k: K) => void }) {
  if (ds.length < 2) return null;
  return <div className="tabs" role="tablist" style={{ marginBottom: 0 }}>{ds.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={chon === k} className={`tab ${chon === k ? 'active' : ''}`} onClick={() => onChon(k)}>{l}</button>)}</div>;
}

type NguonCN = NonNullable<Parameters<typeof OChiNhanh>[0]['nguon']>;

export function ThanhDanhSach({ chiNhanh, ky, trai, nutChinh, them, nutRieng, thaoTac, lamMoi, nhapExcel, nhapThem, bang, inDs = true, mauIn, boLoc, huongDan, thayDauTrang = true, chon, can }: {
  /** Ô Chi nhánh dạng cây (giá trị + đổi, có thể kèm phân kho). */
  chiNhanh?: NguonCN;
  /** Ô kỳ: một nút mở lịch chọn khoảng từ – đến. */
  ky?: { from: string; to: string; onChange: (from: string, to: string) => void };
  /** Chỉ cảnh báo động (như MH11 "+N hạch toán ngoài kỳ") — §3g: không đặt ô lọc / ô tìm ở đây, để trong `boLoc`. */
  trai?: ReactNode;
  /** @deprecated §3g: không dùng — việc lập vào `them.luaChon`, việc trên dòng vào `chon`. Còn cho mã cũ chưa chuyển. */
  nutChinh?: ReactNode;
  /** Nút Thêm ▾: `chinh` = bấm phần chữ; `luaChon` = danh sách ở mũi tên (rỗng = không mũi tên). Không khai = không có nút. */
  them?: { chinh?: LuaChonThem; luaChon: LuaChonThem[]; /** Quyền chung cho mọi lựa chọn chưa khai `quyen` riêng — thiếu quyền thì khoá kèm lý do, không giấu. */ quyen?: string; /** Như `quyen` nhưng theo tên nút khai ở màn (`create`, `update`…). */ nut?: string };
  /** @deprecated §3g: không dùng — việc lập vào `them.luaChon`, việc trên dòng vào `chon`. Còn cho mã cũ chưa chuyển. */
  nutRieng?: ReactNode;
  /** Việc của màn (Đối chiếu…), đứng sau nút Thêm: chữ (hoặc biểu tượng nếu có `icon`), quyền `permission`, khoá kèm `disabledReason`. */
  thaoTac?: readonly ThaoTacThanh[];
  /** Hỏi quyền cho `thaoTac` và lựa chọn Thêm ▾ có `quyen` (`useAuth().can`). Không khai = không lọc. */
  can?: (quyen: string) => boolean;
  /** Làm mới số liệu. */
  lamMoi?: () => void;
  /** Mở hộp nhập từ Excel. */
  nhapExcel?: () => void;
  // [2026-12-31 10:26 AM Nguyễn Văn Thủy] MAU-2 — thêm cách nhập vào Nhập ▾ (vd mẫu theo file báo cáo kế toán gửi) (đóng góp)
  /** Cách nhập khác trong Nhập ▾ (sau Nhập từ Excel). */
  nhapThem?: readonly { key: string; label: string; onClick: () => void }[];
  /** Nối Xuất Excel / Thiết lập cột với bảng. Không khai = không có hai nút này. */
  bang?: ReturnType<typeof useNutBang>;
  /** In danh sách (mặc định có). */
  inDs?: boolean;
  /** [2026-12-30 11:04 AM Nguyễn Văn Thủy] VFER-D1 — màn có nhiều mẫu in: nút In thành "In ▾" chọn mẫu (mục đầu: In danh sách); gác quyền in như nút In (đóng góp) */
  mauIn?: { key: string; label: string; onClick: () => void }[];
  /** Nút phễu mở ngăn Bộ lọc bên phải (các ô lọc là `children`). */
  boLoc?: BoLocDanhSach;
  /** Mã hướng dẫn của màn (nút Hướng dẫn mở ngăn hướng dẫn). */
  huongDan?: string;
  /** Ẩn nút / tiêu đề trùng ở đầu trang (PageHeader). Tắt khi thanh nằm nhúng trong màn khác. */
  thayDauTrang?: boolean;
  /** Dòng đang tích (`useChonDong`): `so` > 0 thì thanh đổi thành "Đã chọn N · Bỏ chọn · `thaoTac`" như MH11 (`BulkActionBar` của lõi). */
  chon?: { so: number; boChon: () => void; thaoTac: ReactNode; /** Mã các dòng đã tích (`useChonDong().ids`); không khai thì thanh chỉ dùng số đếm. */ ids?: readonly string[] };
}) {
  const [moHd, setMoHd] = useState(false);
  const { t } = useT();
  // [2026-12-29 04:50 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — nút gác theo khai báo màn đang mở (src/screens), trang không tự tính quyền: Thêm theo `create` (không khai thì `update`),
  //   Nhập Excel theo `import`, In theo `print`, việc / lựa chọn khai `nut` lấy mã quyền của nút đó; `can` mặc định là quyền người đăng nhập (đóng góp)
  const qm = useQuyenMan();
  const hoi = can ?? qm.coMa;
  const maNut = (nut?: string) => (nut ? qm.quyen(nut) : undefined);
  // [2026-12-29 09:41 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — them.quyen áp cho lựa chọn chưa khai quyền riêng (đóng góp)
  const ganQuyen = <L extends { quyen?: string; nut?: string }>(l: L, macDinh?: string): L => ({ ...l, quyen: l.quyen ?? them?.quyen ?? maNut(l.nut ?? them?.nut ?? macDinh) });
  const themGac = them && { chinh: them.chinh && ganQuyen(them.chinh, qm.quyen('create') ? 'create' : 'update'), luaChon: them.luaChon.map((l) => ganQuyen(l)) };
  const thaoTacGac = thaoTac?.map((x) => ({ ...x, permission: x.permission ?? maNut(x.nut) }));
  // Màn không tự nối `bang`: lưới chính của màn (khung/BangChinh) tự gọn và đưa Xuất / Cột lên thanh này.
  useBangRieng(!!bang);
  const bangKhung = useBangCuaThanh(2, !!bang || !thayDauTrang);
  const nb = bang ?? bangKhung;
  const { busy, run } = useActionRunner<void>();
  // [2026-12-29 07:50 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — Nhập Excel / In luôn hiện như thanh công cụ form cũ; thiếu quyền thì khoá kèm lý do (không giấu nút) (đóng góp)
  // [2026-12-29 08:09 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — màn chưa khai nút import thì Nhập Excel theo quyền Thêm, chưa có Thêm thì theo Sửa (nhập = ghi bản ghi) (đóng góp)
  const nut = nutThanh({ thaoTac: thaoTacGac, lamMoi, nhapExcel, khoaNhap: qm.lyDo(['import', 'create', 'update'].find((k) => qm.quyen(k)) ?? 'import'), inDs, khoaIn: qm.lyDo('print'), huongDan, moHd: () => setMoHd(true) }, t);
  const daGiai = resolveActions<void>(nut.map((n) => n.def), undefined, { can: hoi, denied: t('act.denied'), unavailable: t('act.unavailable') });
  const ve = (id: string) => { const r = daGiai.find((a) => a.def.id === id); const n = nut.find((x) => x.def.id === id); return r && n ? <VeNut key={id} r={r} n={n} busy={busy} onRun={() => void run(r.def, undefined)} /> : null; };
  // [2026-12-23 10:02 AM Võ Hoàng] S047-46 — Đợt 2: thanh "Đã chọn N · Bỏ chọn · việc" = BulkActionBar của lõi 0.9.11 (nhãn, nút Bỏ chọn lớp `lk` đứng ngay sau nhãn, việc của màn là nội dung thêm); hàng của lõi `display: contents` nên bố cục như cũ (đóng góp)
  // [2026-12-30 09:38 AM Nguyễn Văn Thủy] VFER-D1 — tích dòng KHÔNG thay cả thanh nữa (mất Thêm / Lọc / ngày, bảng giật): nhóm "Đã chọn N · Bỏ chọn · việc" chen vào bên trái thanh đang có (đóng góp)
  const nhomChon = chon && chon.so > 0 ? (
    <BulkActionBar ids={chon.ids ? [...chon.ids] : Array.from({ length: chon.so }, (_, i) => String(i))} actions={[]} onSelect={(ids) => { if (!ids.length) chon.boChon(); }}
      label={t('grid.selected_sum', { count: chon.so })} clearLabel={t('ketoan:action.clear_selection')} clearFirst clearClass="lk"
      className="uxc-chon-bar ct-chon-nhom">
      {chon.thaoTac}
    </BulkActionBar>
  ) : null;
  // [2026-12-22 09:05 PM Võ Hoàng] S047-54 — vẽ qua ThanhTren (khung chung với thanh báo cáo); DOM, thứ tự nút giữ như trước (đóng góp)
  return (
    <ThanhTren lop={thayDauTrang ? 'thay-dau-trang' : undefined} o={{
      chiNhanh: chiNhanh && <OChiNhanh nguon={chiNhanh} />,
      ky: ky && <OKyGon from={ky.from} to={ky.to} onChange={ky.onChange} />,
      trai: (nhomChon || trai) && <>{nhomChon}{trai}</>,
      dau: nutChinh,
      them: (themGac || nutRieng) && <>
        {themGac && <NutThemChungTu chinh={themGac.chinh} luaChon={themGac.luaChon} can={hoi} lyDo={qm.lyDoMa} />}
        {nutRieng}
      </>,
      thaoTac: (thaoTacGac ?? []).length > 0 && <>{(thaoTacGac ?? []).map((x) => ve(`tt:${x.id}`))}</>,
      lamMoi: ve('lam-moi'),
      // [2026-12-30 09:42 AM Nguyễn Văn Thủy] VFER-D1 — Nhập ▾: danh sách cách nhập (hiện có Nhập từ Excel), chữ ngắn cho thoáng (đóng góp)
      nhapExcel: (nhapExcel || nhapThem?.length) && <NutMenu chu nhan={t('ketoan:action.import')} icon={<FileUp size={16} />} khoa={qm.lyDo(['import', 'create', 'update'].find((k) => qm.quyen(k)) ?? 'import')} muc={[...(nhapExcel ? [{ key: 'excel', label: t('ketoan:action.import_excel'), onClick: nhapExcel }] : []), ...(nhapThem ?? [])]} />,
      xuat: nb && <NutBang b={nb} cot={false} />,
      inDs: inDs && mauIn?.length ? <NutMenu chu nhan={t('ui.print')} icon={<Printer size={16} />} khoa={qm.lyDo('print')} muc={[{ key: 'ds', label: t('ketoan:action.print_list'), onClick: () => window.print() }, ...mauIn]} /> : ve('in'),
      boLoc: boLoc && <NutLocGon soLoc={boLoc.soLoc} onMo={boLoc.onMo} onLoc={boLoc.onLoc} onMacDinh={boLoc.onMacDinh}>{boLoc.children}</NutLocGon>,
      cot: nb && <NutBang b={nb} xuat={false} />,
      huongDan: ve('huong-dan'),
    }}>
      {moHd && huongDan && <HelpDrawer guideKey={huongDan} onClose={() => setMoHd(false)} />}
    </ThanhTren>
  );
}

/** Một nút của thanh: định nghĩa cho lõi (`ActionDef`) + cách vẽ giữ nhìn MH11 (biểu tượng lucide, lớp riêng, chú thích). */
type NutThanh = { def: ActionDef; icon?: ReactNode; title?: string; className?: string };
type T = ReturnType<typeof useT>['t'];

/** Nút tiện ích + việc của màn, theo thứ tự vẽ; nút không khai thì không có. */
function nutThanh(p: { thaoTac?: readonly ThaoTacThanh[]; lamMoi?: () => void; nhapExcel?: () => void; khoaNhap?: string; inDs: boolean; khoaIn?: string; huongDan?: string; moHd: () => void }, t: T): NutThanh[] {
  const tienIch = (id: string, label: string, icon: ReactNode, run: () => void, className?: string): NutThanh => ({ def: { id, label, group: 'utility', run }, icon, className });
  return [
    ...(p.thaoTac ?? []).map((x): NutThanh => ({
      def: { id: `tt:${x.id}`, label: x.label, permission: x.permission, keepWhenDenied: x.keepWhenDenied, deniedReason: x.deniedReason, disabledWhen: () => !!x.disabledReason, disabledReason: x.disabledReason, confirm: x.confirm, run: () => x.run() },
      icon: x.icon, title: x.title,
    })),
    ...(p.lamMoi ? [tienIch('lam-moi', t('ui.refresh'), <RefreshCw size={16} />, p.lamMoi, 'btn-nap')] : []),
    ...(p.nhapExcel ? [khoaNeu(tienIch('nhap-excel', t('ketoan:action.import_excel'), <FileUp size={16} />, p.nhapExcel), p.khoaNhap)] : []),
    ...(p.inDs ? [khoaNeu(tienIch('in', t('ui.print'), <Printer size={16} />, () => window.print()), p.khoaIn)] : []),
    ...(p.huongDan ? [tienIch('huong-dan', t('ui.help'), <HelpCircle size={16} />, p.moHd)] : []),
  ];
}

/** Nút tiện ích bị khoá (thiếu quyền): vẫn hiện, mờ, rê chuột ra lý do. */
const khoaNeu = (n: NutThanh, lyDo?: string): NutThanh => (lyDo ? { ...n, def: { ...n.def, disabledWhen: () => true, disabledReason: lyDo } } : n);

/** Vẽ một nút đã qua `resolveActions`: có biểu tượng thì nút biểu tượng (`NutBieuTuong`), không thì nút chữ; khoá thì nói vì sao. */
function VeNut({ r, n, busy, onRun }: { r: ResolvedAction<void>; n: NutThanh; busy: string | null; onRun: () => void }) {
  const khoa = r.disabled || (busy !== null && busy !== r.def.id);
  if (n.icon) return <NutBieuTuong ten={r.def.label} className={n.className} disabled={khoa} title={r.reason} onClick={onRun}>{n.icon}</NutBieuTuong>;
  return <button type="button" className="btn btn-sm" title={r.reason ?? n.title} disabled={khoa} onClick={onRun}>{r.def.label}</button>;
}
