// [2026-12-02 07:08 PM kiennt] NT-MH-039 — thanh nút chung của màn danh sách (MH11, MH17, hợp đồng…): một chỗ quy định bố cục và thứ tự nút,
//   mỗi màn chỉ khai ô lọc bên trái, nút Thêm, bảng nối với Xuất Excel / Thiết lập cột, ngăn Bộ lọc, mã hướng dẫn (đóng góp)
// [2026-12-02 07:28 PM kiennt] NT-MH-039 — thêm `nutChinh`: việc chính của màn làm việc (MH16 Lưu, MH02 Lập đơn đặt, MH19 Chốt đề nghị) (đóng góp)
// [2026-12-02 10:10 PM kiennt] NT-MH-039 — thêm `TheDanhSach`: hàng thẻ chia nhóm của màn danh sách (MH11 Tất cả · Hợp đồng · Đơn đặt hàng…, MH19 Đề xuất chuyển · Đề nghị đã chốt), đặt trên thanh nút (đóng góp)
// [2026-12-02 09:05 PM kiennt] NT-MH-039 — thêm `chiNhanh` / `ky` / `dauTrai`: ô Chi nhánh dạng cây và ô kỳ dựng sẵn, màn chỉ truyền giá trị (đóng góp)
// [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: BIZCITY-EXTENSION §3g — khuôn MH11 duy nhất: `chon` (thanh "Đã chọn N" khi tích dòng); `trai` chỉ cảnh báo động; `nutChinh` / `nutRieng` không dùng cho màn mới (đóng góp)
/**
 * THANH DANH SÁCH — thanh nút một hàng đặt trên bảng danh sách (DataGrid `gon`).
 *   Trái, theo thứ tự: `chiNhanh` (ô Chi nhánh dạng cây) · `ky` (một ô lịch từ – đến)
 *     · `trai` (ô lọc khác dạng chip, nhãn nằm trong viền). Lọc phụ (vd Nhóm hàng) để trong `boLoc` (dựng bằng `useBoLoc`).
 *   Phải, thứ tự cố định: `nutChinh` (việc chính của màn: Lưu, Lập đơn đặt…) · Thêm ▾ · `nutRieng` · Làm mới · Nhập từ Excel · Xuất Excel · In danh sách · Bộ lọc · Thiết lập cột · Hướng dẫn.
 *   Màn chia nhiều nhóm / kiểu xem: hàng thẻ `TheDanhSach` đặt ngay trên thanh (như MH11), không dùng nút chuyển dạng đoạn.
 *   Nút nào không khai thì không hiện. `bang` = `useNutBang()` nối với `<DataGrid exportRef={bang.xuat} columnsRef={bang.cot} />`.
 *   `thayDauTrang` (mặc định bật): ẩn nút Làm mới / In / Hướng dẫn trùng ở đầu trang; màn đang là thẻ chọn trên thanh chức năng
 *   thì ẩn cả dòng tiêu đề (khung.css).
 */
import { useState, type ReactNode } from 'react';
import { FileUp, HelpCircle, Printer, RefreshCw } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { HelpDrawer } from '@/components/HelpDrawer';
import { NutBang, NutBieuTuong, type useNutBang } from './HopThoaiChung';
import { OChiNhanh } from '@/components/ThanhLocChuan';
import { NutLocGon, OKyGon, type BoLocDanhSach } from './LocGon';
import { NutThemChungTu, type LuaChonThem } from './NutMenu';
import './khung.css';

export type { BoLocDanhSach };
/** Hàng thẻ chia nhóm của màn danh sách, đặt ngay trên `ThanhDanhSach` (thẻ đang chọn gạch dưới màu chủ đạo). Chỉ một thẻ thì không hiện. */
// [2026-12-02 10:25 PM kiennt] NT-MH-039 — một thẻ thì không vẽ hàng thẻ (đóng góp)
export function TheDanhSach<K extends string>({ ds, chon, onChon }: { ds: readonly (readonly [K, ReactNode])[]; chon: K; onChon: (k: K) => void }) {
  if (ds.length < 2) return null;
  return <div className="tabs" role="tablist" style={{ marginBottom: 0 }}>{ds.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={chon === k} className={`tab ${chon === k ? 'active' : ''}`} onClick={() => onChon(k)}>{l}</button>)}</div>;
}

type NguonCN = NonNullable<Parameters<typeof OChiNhanh>[0]['nguon']>;

export function ThanhDanhSach({ chiNhanh, ky, trai, nutChinh, them, nutRieng, lamMoi, nhapExcel, bang, inDs = true, boLoc, huongDan, thayDauTrang = true, chon }: {
  /** Ô Chi nhánh dạng cây (giá trị + đổi, có thể kèm phân kho). */
  chiNhanh?: NguonCN;
  /** Ô kỳ: một nút mở lịch chọn khoảng từ – đến. */
  ky?: { from: string; to: string; onChange: (from: string, to: string) => void };
  /** Chỉ cảnh báo động (như MH11 "+N hạch toán ngoài kỳ") — §3g: không đặt ô lọc / ô tìm ở đây, để trong `boLoc`. */
  trai?: ReactNode;
  /** @deprecated §3g: không dùng — việc lập vào `them.luaChon`, việc trên dòng vào `chon`. Còn cho mã cũ chưa chuyển. */
  nutChinh?: ReactNode;
  /** Nút Thêm ▾: `chinh` = bấm phần chữ; `luaChon` = danh sách ở mũi tên (rỗng = không mũi tên). Không khai = không có nút. */
  them?: { chinh?: LuaChonThem; luaChon: LuaChonThem[] };
  /** @deprecated §3g: không dùng — việc lập vào `them.luaChon`, việc trên dòng vào `chon`. Còn cho mã cũ chưa chuyển. */
  nutRieng?: ReactNode;
  /** Làm mới số liệu. */
  lamMoi?: () => void;
  /** Mở hộp nhập từ Excel. */
  nhapExcel?: () => void;
  /** Nối Xuất Excel / Thiết lập cột với bảng. Không khai = không có hai nút này. */
  bang?: ReturnType<typeof useNutBang>;
  /** In danh sách (mặc định có). */
  inDs?: boolean;
  /** Nút phễu mở ngăn Bộ lọc bên phải (các ô lọc là `children`). */
  boLoc?: BoLocDanhSach;
  /** Mã hướng dẫn của màn (nút Hướng dẫn mở ngăn hướng dẫn). */
  huongDan?: string;
  /** Ẩn nút / tiêu đề trùng ở đầu trang (PageHeader). Tắt khi thanh nằm nhúng trong màn khác. */
  thayDauTrang?: boolean;
  /** Dòng đang tích (`useChonDong`): `so` > 0 thì thanh đổi thành "Đã chọn N · Bỏ chọn · `thaoTac`" như MH11. */
  chon?: { so: number; boChon: () => void; thaoTac: ReactNode };
}) {
  const [moHd, setMoHd] = useState(false);
  const { t } = useT();
  if (chon && chon.so > 0) return (
    <div className={`ct-toolbar uxc-chon-bar${thayDauTrang ? ' thay-dau-trang' : ''}`} role="toolbar">
      {/* [2026-12-15 09:05 AM Võ Hoàng] PHASE-047 — S047-37: chữ qua từ điển (grid.selected_sum của lõi, ketoan:action.clear_selection) — SC-UI-5 (đóng góp) */}
      <b>{t('grid.selected_sum', { count: chon.so })}</b>
      <button type="button" className="lk" onClick={chon.boChon}>{t('ketoan:action.clear_selection')}</button>
      {chon.thaoTac}
    </div>
  );
  return (
    <div className={`ct-toolbar${thayDauTrang ? ' thay-dau-trang' : ''}`}>
      {chiNhanh && <span className="ct-chi-nhanh"><OChiNhanh nguon={chiNhanh} /></span>}
      {ky && <OKyGon from={ky.from} to={ky.to} onChange={ky.onChange} />}
      {trai}
      <span className="ct-toolbar-phai">
        {nutChinh}
        {them && <NutThemChungTu chinh={them.chinh} luaChon={them.luaChon} />}
        {nutRieng}
        {lamMoi && <NutBieuTuong ten="Làm mới" className="btn-nap" onClick={lamMoi}><RefreshCw size={16} /></NutBieuTuong>}
        {nhapExcel && <NutBieuTuong ten="Nhập từ Excel" onClick={nhapExcel}><FileUp size={16} /></NutBieuTuong>}
        {bang && <NutBang b={bang} cot={false} />}
        {inDs && <NutBieuTuong ten="In danh sách" onClick={() => window.print()}><Printer size={16} /></NutBieuTuong>}
        {boLoc && <NutLocGon soLoc={boLoc.soLoc} onMo={boLoc.onMo} onLoc={boLoc.onLoc} onMacDinh={boLoc.onMacDinh}>{boLoc.children}</NutLocGon>}
        {bang && <NutBang b={bang} xuat={false} />}
        {huongDan && <NutBieuTuong ten="Hướng dẫn" onClick={() => setMoHd(true)}><HelpCircle size={16} /></NutBieuTuong>}
      </span>
      {moHd && huongDan && <HelpDrawer guideKey={huongDan} onClose={() => setMoHd(false)} />}
    </div>
  );
}
