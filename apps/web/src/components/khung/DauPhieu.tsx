// [2026-12-02 09:50 PM kiennt] NT-MH-039 — tách khung đầu phiếu / thẻ phiếu / thanh nút bảng dòng của phiếu mua (MH11) thành thành phần chung,
//   để phiếu của màn khác (MH17 phiếu đăng ký max…) kế thừa đúng thiết kế phiếu MH11 (người dùng: "các nút hay bảng thì phải kế thừa thiết kế của nhau") (đóng góp)
/**
 * KHUNG PHIẾU — các khối của một phiếu toàn màn hình (dùng trong `HopThoaiChung toanMan`), theo thiết kế phiếu MH11:
 *   <KhungThongTin khoa={dangXem} tomTat={[['Số', soPhieu], ['Ngày', ngay], …]}>
 *     <NhomThongTin ten="Shop" className="nhom-ncc">…các <div className="field">…</div></NhomThongTin>
 *     <NhomThongTin ten="Chứng từ">…</NhomThongTin>
 *   </KhungThongTin>
 *   <PhanPhieu ten="Hàng hoá" so={12}>…thanh bảng + bảng dòng…</PhanPhieu>   <PhanPhieu ten="Tệp đính kèm" moSan={false}>…</PhanPhieu>
 *   <ThanhBang trai={<>+ Thêm …</>} phai={<>Nhập / Xuất Excel, Thiết lập cột (NutBieuTuong)</>} />
 *   <BangDong rows cot … />   (components/khung/BangDong — lọc theo cột: prop loc = useLocCot)
 * - `KhungThongTin`: khối "Thông tin phiếu" viền trái màu chủ đạo, nút thu / mở; thu gọn = một dòng tóm tắt các ô chính.
 *   Các nhóm xếp cạnh nhau, ngăn bằng đường kẻ dọc; khung hẹp thì xếp dọc. `khoa` = phiếu đang xem (ô hiện như chữ).
 * - `PhanPhieu` / `ThePhan` / `TieuDePhan`: mỗi phần là một thẻ như màn hợp đồng mua hàng V2 — (stt) Tên (số) · mô tả · ⌄, bấm tiêu đề ẩn / hiện.
 * - `ThanhBang`: thanh nút ngay trên bảng dòng: việc thêm dòng bên trái, nút biểu tượng 30px bên phải (bấm được cả khi đang xem).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import './khung.css';

// [2026-12-03 09:30 AM kiennt] NT-MH-041 — phiếu theo kiểu màn chi tiết hợp đồng: mỗi khối là một PHẦN có tiêu đề ▶ / ▼, bấm để ẩn / hiện,
//   các phần xếp dọc, kẻ ngang ngăn cách (thay hàng thẻ trong phiếu và khung viền "Thông tin phiếu") (đóng góp)
// [2026-12-03 06:30 PM kiennt] NT-MH-048 — phần phiếu theo màn hợp đồng mua hàng V2: mỗi phần là một THẺ viền bo góc, tiêu đề cao 46px gồm số thứ tự
//   tròn · tên đậm · câu mô tả xám (thu gọn thì thay bằng tóm tắt) · mũi tên bên phải; bấm cả dòng tiêu đề để ẩn / hiện (đóng góp)
/** Tiêu đề một phần: (stt) Tên (số) — mô tả … ⌄. Bấm cả dòng để ẩn / hiện. `phai`: tóm tắt hiện thay mô tả khi đang thu gọn. */
export function TieuDePhan({ ten, so, mo, onDoi, phai, stt, phuDe }: { ten: ReactNode; so?: ReactNode; mo: boolean; onDoi: () => void; phai?: ReactNode; stt?: ReactNode; phuDe?: ReactNode }) {
  return (
    <div className="ph-phan-dau ph-the-dau" role="button" tabIndex={0} data-view-ok aria-expanded={mo} title={mo ? 'Thu gọn phần này' : 'Mở phần này'}
      onClick={(e) => { if (!(e.target as HTMLElement).closest('a, input, select, textarea, button')) onDoi(); }}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onDoi(); } }}>
      {stt !== undefined && stt !== null && <span className="ph-the-so">{stt}</span>}
      <div className="ph-the-chu">
        <h3 className="ph-the-ten">{ten}{so !== undefined && so !== null && so !== '' ? <span className="ph-so"> ({so})</span> : null}</h3>
        {!mo && phai ? phai : phuDe ? <span className="ph-the-phu">{phuDe}</span> : null}
      </div>
      <ChevronDown size={18} className="ph-the-mui" aria-hidden />
    </div>
  );
}

/** Một thẻ phần do màn điều khiển đóng / mở (vd phiếu mua mở phần khi bấm lỗi). `hien` = false thì không vẽ (loại phiếu không có phần này). */
// [2026-12-04 kiennt] NT-MH-048 — `khongDau`: phần không có dòng tiêu đề, luôn mở (vd Hàng hoá đã gộp chung thẻ với Thông tin phiếu) (đóng góp)
export function ThePhan({ hien = true, mo, onDoi, children, khongDau, ...dau }: { hien?: boolean; ten: ReactNode; so?: ReactNode; stt?: ReactNode; phuDe?: ReactNode; tomTat?: ReactNode; mo: boolean; onDoi: () => void; children?: ReactNode;
  /** Bỏ dòng tiêu đề (không thu / phóng được), nội dung luôn hiện. */ khongDau?: boolean }) {
  if (!hien) return null;
  if (khongDau) return <section className="ph-phan ph-the khong-dau"><div className="ph-phan-than">{children}</div></section>;
  return (
    <section className={`ph-phan ph-the${mo ? '' : ' dong'}`}>
      <TieuDePhan ten={dau.ten} so={dau.so} stt={dau.stt} phuDe={dau.phuDe} phai={dau.tomTat ? <span className="ph-the-phu ph-the-tom">{dau.tomTat}</span> : undefined} mo={mo} onDoi={onDoi} />
      {mo && <div className="ph-phan-than">{children}</div>}
    </section>
  );
}

/** Một phần của phiếu (tự giữ đóng / mở): thẻ tiêu đề + nội dung (chỉ dựng khi đang mở). Mặc định mở theo `moSan`. */
// [2026-12-05 kiennt] NT-MH-048 — `khongDau`: phần không dòng tiêu đề, luôn mở (Hàng hoá chung thẻ với Thông tin phiếu) (đóng góp)
export function PhanPhieu({ ten, so, stt, phuDe, tomTat, moSan = true, khongDau, children }: { ten: ReactNode; so?: ReactNode; stt?: ReactNode; phuDe?: ReactNode; tomTat?: ReactNode; moSan?: boolean; khongDau?: boolean; children: ReactNode }) {
  const [mo, setMo] = useState(moSan);
  return <ThePhan ten={ten} so={so} stt={stt} phuDe={phuDe} tomTat={tomTat} mo={mo} onDoi={() => setMo(!mo)} khongDau={khongDau}>{children}</ThePhan>;
}

/** Phần "Thông tin phiếu" (thường gộp chung thẻ với phần Hàng hoá trong `<div className="ph-the-gop">`): các `NhomThongTin` cạnh nhau; thu gọn thì tóm tắt các ô chính cùng dòng tiêu đề. */
// [2026-12-04 kiennt] NT-MH-048 — bỏ câu mô tả mặc định cạnh tiêu đề "Thông tin phiếu" theo người dùng (đóng góp)
export function KhungThongTin({ tomTat, khoa, phuDe, children }: {
  /** Dòng tóm tắt khi thu gọn: [nhãn, giá trị] — giá trị rỗng thì bỏ. */
  tomTat: [string, ReactNode][];
  /** Phiếu đang xem: khoá mọi ô. */
  khoa?: boolean;
  /** Câu mô tả cạnh tiêu đề khi đang mở (mặc định không có). */
  phuDe?: ReactNode;
  /** Các `NhomThongTin`. */
  children: ReactNode;
}) {
  const [mo, setMo] = useState(true);
  // [2026-12-03 09:40 PM kiennt] NT-MH-048 — sự kiện `mo-phan` (vd bấm cảnh báo cần sửa ô đầu phiếu): tự mở phần đang thu gọn (đóng góp)
  const goc = useRef<HTMLElement>(null);
  useEffect(() => { const el = goc.current; if (!el) return; const moRa = () => setMo(true); el.addEventListener('mo-phan', moRa); return () => el.removeEventListener('mo-phan', moRa); }, []);
  return (
    <section ref={goc} className={`ph-phan ph-the mh-head-khung${mo ? '' : ' gon dong'}`}>
      <TieuDePhan ten="Thông tin phiếu" phuDe={phuDe} mo={mo} onDoi={() => setMo(!mo)}
        phai={!mo && <div className="mh-head-mini">{tomTat.map(([nhan, gt]) => (gt ? <span key={nhan}><i>{nhan}</i> {gt}</span> : null))}</div>} />
      <fieldset className="ph-phan-than" disabled={khoa} title={khoa ? 'Phiếu đang xem — bấm Sửa để chỉnh' : undefined} style={{ border: 0, minWidth: 0, display: mo ? undefined : 'none' }}>
        <div className="mh-head co-nhom">{children}</div>
      </fieldset>
    </section>
  );
}

// [2026-12-03 01:50 PM kiennt] NT-MH-041 — không vẽ tên nhóm đầu khối (người dùng: bỏ chữ Nhà cung cấp, Bộ phận, Chứng từ…); `ten` chỉ còn làm nhãn trợ năng (đóng góp)
/** Một nhóm ô của đầu phiếu (các nhóm ngăn bằng đường kẻ dọc). `className`: `nhom-ncc` (rộng), `nhom-noi`, `nhom-ct`. */
export function NhomThongTin({ ten, className = '', children }: { ten: string; className?: string; children: ReactNode }) {
  return <div className={`mh-nhom ${className}`.trim()} role="group" aria-label={ten}>{children}</div>;
}

/** Thanh nút trên bảng dòng của phiếu. */
export function ThanhBang({ trai, phai }: { trai?: ReactNode; phai?: ReactNode }) {
  return (
    <div className="thanh-bang">
      {trai}
      <span className="thanh-bang-phai" data-view-ok>{phai}</span>
    </div>
  );
}

// [2026-12-08 kiennt] NT-KHO-009 — hộp CHỈ XEM gọn: thông tin phiếu là nhãn + chữ (không ô nhập), xếp hàng ngang, tự xuống dòng (đóng góp)
/** Thông tin phiếu ở chế độ chỉ xem: `o` = [nhãn, giá trị, rộng?] — `rộng` chiếm trọn một hàng (vd Chứng từ nguồn); giá trị rỗng hiện "—". */
export function ThongTinXem({ o }: { o: [string, ReactNode, boolean?][] }) {
  return (
    <dl className="tt-xem">
      {o.map(([nhan, gt, rong]) => (
        <div key={nhan} className={rong ? 'rong' : undefined}><dt>{nhan}</dt><dd title={typeof gt === 'string' ? gt : undefined}>{gt === '' || gt == null ? '—' : gt}</dd></div>
      ))}
    </dl>
  );
}
