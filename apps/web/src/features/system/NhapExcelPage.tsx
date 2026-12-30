// [2026-11-11 Nguyễn Văn Thủy] TI14 Nhập dữ liệu từ Excel: một trang cho mọi loại nhập (đóng góp)
// [2026-12-29 02:18 PM Nguyễn Văn Thủy] NHAP-DAU-KY — trang chia hai cột: trái là các bước chuyển giao đầu kỳ theo đúng thứ tự (đơn vị → kho → tài khoản → khoản mục
//   → đối tượng → hàng hoá → số dư → tồn kho) và các loại nhập khác; phải là bước đang chọn: cần chuẩn bị gì, Tải mẫu, Nhập từ tệp, Mở danh sách (đóng góp)
/**
 * Trang tập trung các loại dữ liệu nhập được từ Excel (lib/nhapExcel.ts). Bấm một loại → trình nhập 4 bước.
 * ?loai=<id> mở thẳng trình nhập của loại đó (liên kết từ chỗ khác).
 */
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FileDown, FileUp, ExternalLink } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { NhapExcelWizard, taiMau } from '@/components/NhapExcelWizard';
import { errorText } from '@/lib/api';
import { NHAP_LOAI, nhapLoai, type NhapLoai } from '@/lib/nhapExcel';
import { BangNho } from '@/components/khung';

/** Thứ tự chuyển giao đầu kỳ: loại sau dùng mã của loại trước (đơn vị, kho, tài khoản, đối tượng, hàng hoá). */
const DAU_KY: { id: string; can: string }[] = [
  { id: 'co-cau', can: 'Công ty, miền, chi nhánh, tỉnh… — nhập trước tiên, mọi loại sau đều thuộc một đơn vị.' },
  { id: 'cua-hang', can: 'Cửa hàng / chi nhánh bán hàng, mã số thuế, tên in hoá đơn.' },
  { id: 'phong-ban', can: 'Bộ phận của từng đơn vị (kế toán, kinh doanh…), bộ phận cha cùng đơn vị.' },
  { id: 'kho-co-cau', can: 'Kho của từng đơn vị: kho tổng, kho cửa hàng, kho khuyến mại…' },
  { id: 'tai-khoan', can: 'Hệ thống tài khoản: chỉ cần tài khoản chi tiết công ty mở thêm; tài khoản chuẩn đã có sẵn.' },
  { id: 'khoan-muc', can: 'Khoản mục chi phí (cây cha – con), tài khoản 641 / 642 nếu dùng để phân bổ.' },
  { id: 'nhom-doi-tuong', can: 'Nhóm khách hàng, nhóm nhà cung cấp — đối tượng mới bắt buộc có nhóm.' },
  { id: 'khach-hang', can: 'Khách hàng có số dư công nợ hoặc còn giao dịch.' },
  { id: 'nha-cung-cap', can: 'Nhà cung cấp có số dư công nợ hoặc còn giao dịch.' },
  { id: 'doi-tuong-nhan-vien', can: 'Nhân viên có số dư tạm ứng (141), phải trả (334, 3388…).' },
  { id: 'doi-tuong-noi-bo', can: 'Công ty, chi nhánh cùng hệ thống có số dư nội bộ (136, 336…).' },
  { id: 'don-vi-tinh', can: 'Tên đơn vị tính dùng cho hàng hoá (Hộp, Lon, Thùng…).' },
  { id: 'nhom-hang', can: 'Cây ngành, nhãn, nhóm hàng.' },
  { id: 'mat-hang', can: 'Hàng hoá, dịch vụ còn tồn hoặc còn kinh doanh.' },
  { id: 'so-du-tai-khoan', can: 'Dư Nợ / Dư Có từng tài khoản tại ngày chốt, công nợ ghi theo mã đối tượng; mỗi chi nhánh một phiếu.' },
  { id: 'ton-kho', can: 'Số lượng tồn từng mã × kho tại ngày chốt; tiền hàng tồn đã nằm trong số dư 156.' },
];
// [2026-12-29 02:33 PM Nguyễn Văn Thủy] NHAP-DAU-KY — tài sản, công cụ, chi phí chờ phân bổ nhập ở màn Tài sản (hộp nhập riêng của phân hệ): bước cuối trỏ thẳng sang đó (đóng góp)
const DAU_KY_TAI_SAN: { id: string; title: string; can: string; path: string }[] = [
  { id: 'ts-tscd', title: 'Tài sản cố định', path: '/tai-san/tscd', can: 'Thẻ tài sản còn dùng tại ngày chốt: nguyên giá, khấu hao luỹ kế, số tháng còn lại — khớp số dư 211, 214.' },
  { id: 'ts-ccdc', title: 'Công cụ dụng cụ', path: '/tai-san/cong-cu', can: 'Công cụ đã xuất dùng còn đang phân bổ: giá trị còn lại, số tháng còn lại — khớp số dư 242.' },
  { id: 'ts-tra-truoc', title: 'Chi phí chờ phân bổ', path: '/tai-san/chi-phi-tra-truoc', can: 'Khoản trả trước (thuê nhà, bảo hiểm…) còn phân bổ: giá trị còn lại, số tháng còn lại — khớp số dư 242.' },
];

export function NhapExcelPage() {
  const { search } = useLocation();
  const dauKy = DAU_KY.map((b) => ({ ...b, loai: nhapLoai(b.id) })).filter((b): b is { id: string; can: string; loai: NhapLoai } => Boolean(b.loai));
  const khac = NHAP_LOAI.filter((l) => !DAU_KY.some((b) => b.id === l.id));
  const [chon, setChon] = useState<string>(() => new URLSearchParams(search).get('loai') ?? dauKy[0]?.id ?? '');
  const [mo, setMo] = useState<NhapLoai | null>(() => nhapLoai(new URLSearchParams(search).get('loai') ?? '') ?? null);
  const [loi, setLoi] = useState('');
  const loai = nhapLoai(chon);
  const buoc = dauKy.findIndex((b) => b.id === chon);
  const tongBuoc = dauKy.length + DAU_KY_TAI_SAN.length;
  const tsBuoc = DAU_KY_TAI_SAN.findIndex((b) => b.id === chon);
  const ts = DAU_KY_TAI_SAN[tsBuoc];
  const nhoms = [...new Set(khac.map((l) => l.nhom))];
  const Muc = ({ l, so }: { l: NhapLoai; so?: number }) => (
    <button type="button" className={`nx-buoc-muc${chon === l.id ? ' on' : ''}`} onClick={() => { setChon(l.id); setLoi(''); }}>
      {so !== undefined && <b>{so}</b>}<span>{l.title}</span>
    </button>
  );
  return (
    <>
      <PageHeader title="Nhập dữ liệu từ Excel" code="TI14" subtitle="Chuyển dữ liệu đầu kỳ vào phần mềm theo thứ tự các bước; mỗi bước: tải tệp mẫu → điền → nhập (kiểm từng dòng trước khi ghi)" helpKey="nhap-excel" />
      <div className="nx-trang">
        <nav className="nx-buoc-ds" aria-label="Các loại dữ liệu">
          <h4>Chuyển giao đầu kỳ</h4>
          {dauKy.map((b, i) => <Muc key={b.id} l={b.loai} so={i + 1} />)}
          {DAU_KY_TAI_SAN.map((b, i) => (
            <button key={b.id} type="button" className={`nx-buoc-muc${chon === b.id ? ' on' : ''}`} onClick={() => { setChon(b.id); setLoi(''); }}><b>{dauKy.length + i + 1}</b><span>{b.title}</span></button>
          ))}
          {nhoms.map((n) => (
            <div key={n}>
              <h4>{n === 'Chứng từ' ? 'Chứng từ' : `Khác — ${n.toLowerCase()}`}</h4>
              {khac.filter((l) => l.nhom === n).map((l) => <Muc key={l.id} l={l} />)}
            </div>
          ))}
        </nav>
        {loai && (
          <section className="card nx-buoc-ct">
            <div className="muted">{buoc >= 0 ? `Bước ${buoc + 1} / ${tongBuoc}` : loai.nhom}</div>
            <h3>{loai.title}</h3>
            {buoc >= 0 && <p>{dauKy[buoc]!.can}</p>}
            <p className="muted">{loai.desc}</p>
            <div className="nx-buoc-nut">
              <button type="button" className="btn" onClick={() => { setLoi(''); taiMau(loai).catch((e) => setLoi(errorText(e))); }}><FileDown size={15} /> Tải tệp mẫu</button>
              <button type="button" className="btn btn-primary" onClick={() => setMo(loai)}><FileUp size={15} /> Nhập từ tệp</button>
              <Link className="btn" to={loai.listPath}><ExternalLink size={15} /> Mở danh sách</Link>
            </div>
            {loi && <div className="mh-bad">{loi}</div>}
            {/* [2026-12-30 09:18 AM Nguyễn Văn Thủy] VFER-D1 — bảng cột của tệp dùng BangNho chung (SC-UI-4) (đóng góp) */}
            <BangNho<(typeof loai.fields)[number]> rows={loai.fields} rowKey={(f) => f.key} columns={[
              { key: 'header', header: 'Cột trong tệp', bold: true, value: (f) => f.header },
              { key: 'req', header: 'Bắt buộc', width: 110, value: (f) => (f.required === true ? 'Có' : f.required === 'moi' ? 'Khi thêm mới' : '') },
              { key: 'note', header: 'Cách điền', value: (f) => f.note ?? '', render: (f) => <>{f.note ?? ''}{f.example ? <span className="muted"> Ví dụ: {f.example}</span> : null}</> },
            ]} />
            {buoc >= 0 && buoc < dauKy.length - 1 && <button type="button" className="nx-buoc-tiep" onClick={() => setChon(dauKy[buoc + 1]!.id)}>Bước tiếp: {dauKy[buoc + 1]!.loai.title} →</button>}
            {buoc === dauKy.length - 1 && <button type="button" className="nx-buoc-tiep" onClick={() => setChon(DAU_KY_TAI_SAN[0]!.id)}>Bước tiếp: {DAU_KY_TAI_SAN[0]!.title} →</button>}
          </section>
        )}
        {ts && (
          <section className="card nx-buoc-ct">
            <div className="muted">Bước {dauKy.length + tsBuoc + 1} / {tongBuoc}</div>
            <h3>{ts.title}</h3>
            <p>{ts.can}</p>
            <p className="muted">Nhập ở màn {ts.title.toLowerCase()} của phân hệ Tài sản: hộp nhập có tệp mẫu, kiểm từng dòng trước khi ghi.</p>
            <div className="nx-buoc-nut">
              <Link className="btn btn-primary" to={`${ts.path}?nhap=1`}><FileUp size={15} /> Nhập từ tệp</Link>
              <Link className="btn" to={ts.path}><ExternalLink size={15} /> Mở danh sách</Link>
            </div>
            {tsBuoc < DAU_KY_TAI_SAN.length - 1 && <button type="button" className="nx-buoc-tiep" onClick={() => setChon(DAU_KY_TAI_SAN[tsBuoc + 1]!.id)}>Bước tiếp: {DAU_KY_TAI_SAN[tsBuoc + 1]!.title} →</button>}
          </section>
        )}
      </div>
      {mo && <NhapExcelWizard loai={mo} onClose={() => setMo(null)} />}
    </>
  );
}
