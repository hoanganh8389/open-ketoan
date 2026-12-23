// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: HT21 CẤU HÌNH AI — Kết nối (nhà cung cấp, mô hình, khoá API mã hoá, giới hạn, thử kết nối) ·
// Mẫu học (dạy AI đọc đúng văn bản quen) · Lịch sử nhận diện (nhật ký JSONL: ai, lúc nào, tệp, token, đã áp vào hợp đồng nào) (đóng góp)
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, NumInput } from '@/components/ui';
import { GoiY } from '@/components/GoiY';
import { DataGrid, type Column } from '@/components/DataGrid';
import { errorText } from '@/lib/api';
import { useScreenActions } from '@/lib/screenActions';
import { LOAI_VAN_BAN, aiApi, type AiCauHinh, type DongLichSu, type GoiYMau, type MauHoc } from '@/lib/ai';
import { ChiTietNhanDien } from '@/phan-he/mua-hang/hop-dong/ChiTietNhanDien';
import '@/phan-he/mua-hang/mua-hang.css';
import { firstDayOfMonth, today } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-15 11:19 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) cho HT21 — hàng thẻ → TheDanhSach; thẻ Mẫu học, Lịch sử nhận diện có ThanhDanhSach
//   (Thêm ▾ Mẫu học · Làm mới · Xuất · In · Bộ lọc (Kết quả) · Cột · Hướng dẫn; Lịch sử: ô kỳ mặc định tháng này, trước: 30 ngày); thẻ Kết nối là form cài đặt, giữ nguyên (đóng góp)
import { BangNho, TheDanhSach, ThanhDanhSach, useBoLoc, useNutBang } from '@/components/khung';

type The = 'ket-noi' | 'mau-hoc' | 'lich-su';
const MO_HINH: Record<AiCauHinh['nhaCungCap'], [string, string][]> = {
  anthropic: [['claude-opus-5-5', 'Claude Opus 5.5 — đọc kỹ (mặc định)'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 — nhanh, rẻ hơn'], ['claude-haiku-5-5', 'Claude Haiku 5.5 — rẻ nhất'], ['claude-fable-5-2', 'Claude Fable 5.2 — mạnh nhất, đắt nhất']],
  openai: [['gpt-5', 'GPT-5'], ['gpt-5-mini', 'GPT-5 mini'], ['gemini-2.5-pro', 'Gemini 2.5 Pro (qua địa chỉ tương thích OpenAI)']],
};
const MUC: [AiCauHinh['mucSuyNghi'], string][] = [['low', 'Thấp — nhanh'], ['medium', 'Vừa'], ['high', 'Cao (khuyên dùng)'], ['xhigh', 'Rất cao'], ['max', 'Tối đa — chậm, tốn']];

export function CauHinhAiPage() {
  const [the, setThe] = useState<The>('ket-noi');
  const tt = useScreenActions('mua-hang.ai');
  return (
    <>
      <PageHeader title="Cấu hình AI" code="HT21" helpKey="he-thong-ai" />
      <div className="card">
        <TheDanhSach ds={[['ket-noi', 'Kết nối'], ['mau-hoc', 'Mẫu học'], ['lich-su', 'Lịch sử nhận diện']] as [The, string][]} chon={the} onChon={setThe} />
        <div style={{ padding: 12 }}>
          {the === 'ket-noi' && <KetNoi coSua={Boolean(tt.configUpdate)} />}
          {the === 'mau-hoc' && <MauHocTab coSua={Boolean(tt.configUpdate)} />}
          {the === 'lich-su' && <LichSuTab />}
        </div>
      </div>
    </>
  );
}

function KetNoi({ coSua }: { coSua: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ai', 'cau-hinh'], queryFn: aiApi.cauHinh });
  const [f, setF] = useState<AiCauHinh | null>(null);
  const [khoa, setKhoa] = useState('');
  const [bao, setBao] = useState('');
  const v = f ?? q.data ?? null;
  const set = (p: Partial<AiCauHinh>) => setF({ ...(v as AiCauHinh), ...p });
  const luu = useMutation({
    mutationFn: (x: { xoaKhoa?: boolean }) => aiApi.luuCauHinh({ batDat: v!.batDat, nhaCungCap: v!.nhaCungCap, moHinh: v!.moHinh, diaChi: v!.diaChi, mucSuyNghi: v!.mucSuyNghi, gioiHanThang: v!.gioiHanThang, gioiHanMb: v!.gioiHanMb }, x.xoaKhoa ? null : khoa.trim() || undefined),
    onSuccess: (r) => { setKhoa(''); setF(null); setBao(r.khoa === 'dat' ? 'Đã lưu cấu hình và khoá API (mã hoá).' : r.khoa === 'xoa' ? 'Đã xoá khoá API.' : 'Đã lưu cấu hình.'); void qc.invalidateQueries({ queryKey: ['ai'] }); },
  });
  const thu = useMutation({ mutationFn: aiApi.thuKetNoi, onSuccess: (r) => setBao(`Kết nối được: ${r.moHinh} trả lời sau ${(r.ms / 1000).toFixed(1)}s — "${r.traLoi.slice(0, 120)}"`) });
  if (!v) return q.error ? <ErrorBox error={errorText(q.error)} /> : <Loading />;
  const doc = q.data!;
  const doi = f !== null || Boolean(khoa.trim());
  return (
    <div style={{ maxWidth: 900 }}>
      <GoiY style={{ marginBottom: 10 }}>AI đọc bản scan / ảnh / PDF (hợp đồng, phụ lục, thông báo chương trình) rồi điền sẵn để bạn xem lại. Khoá API được mã hoá trên máy chủ, không ai xem lại được — chỉ đặt mới hoặc xoá.</GoiY>
      <fieldset disabled={!coSua || luu.isPending} className={coSua ? '' : 'view-plain'} style={{ border: 0, padding: 0, margin: 0 }} title={coSua ? undefined : 'Cần quyền Sửa cấu hình AI'}>
        <div className="grid">
          <Field label="Bật AI nhận diện"><label className="checkbox"><input type="checkbox" checked={v.batDat} onChange={(e) => set({ batDat: e.target.checked })} /> Cho phép dùng</label></Field>
          <Field label="Nhà cung cấp" tip="Claude: đọc thẳng PDF scan. Kiểu OpenAI: OpenAI, Gemini, máy chủ nội bộ có API tương thích">
            <select className="select input" value={v.nhaCungCap} onChange={(e) => { const nc = e.target.value as AiCauHinh['nhaCungCap']; set({ nhaCungCap: nc, moHinh: MO_HINH[nc][0]![0] }); }}>
              <option value="anthropic">Claude (Anthropic)</option><option value="openai">Kiểu OpenAI (OpenAI, Gemini, máy chủ nội bộ…)</option></select></Field>
          <Field label="Mô hình" tip="Chọn sẵn hoặc gõ tên mô hình khác">
            <input className="input" list="ai-mo-hinh" value={v.moHinh} onChange={(e) => set({ moHinh: e.target.value })} />
            <datalist id="ai-mo-hinh">{MO_HINH[v.nhaCungCap].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</datalist></Field>
          <Field label="Mức suy nghĩ" tip="Cao hơn đọc kỹ hơn nhưng chậm và tốn hơn (chỉ áp với mô hình hỗ trợ)">
            <select className="select input" value={v.mucSuyNghi} onChange={(e) => set({ mucSuyNghi: e.target.value as AiCauHinh['mucSuyNghi'] })}>{MUC.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Địa chỉ API" tip="Trống = mặc định của hãng. Kiểu OpenAI: vd https://api.openai.com/v1 hoặc địa chỉ máy chủ nội bộ">
            <input className="input" value={v.diaChi} placeholder="mặc định của hãng" onChange={(e) => set({ diaChi: e.target.value })} /></Field>
          <Field label="Khoá API" tip="Dán khoá mới để đặt / thay; để trống = giữ khoá đang có">
            <input className="input" type="password" autoComplete="new-password" value={khoa} placeholder={doc.khoa.set ? `Đã đặt${doc.khoa.updatedBy ? ` bởi ${doc.khoa.updatedBy}` : ''}${doc.khoa.updatedAt ? ` · ${new Date(doc.khoa.updatedAt).toLocaleString('vi-VN', { hour12: false })}` : ''}` : 'Chưa đặt — dán khoá vào đây'} onChange={(e) => setKhoa(e.target.value)} /></Field>
          <Field label="Giới hạn lượt / tháng" tip="Đủ lượt thì nút nhận diện báo hết — kiểm soát chi phí"><NumInput value={v.gioiHanThang} onChange={(x) => set({ gioiHanThang: Math.max(1, Math.round(x ?? 1)) })} /></Field>
          <Field label="Dung lượng tối đa / lượt (MB)" tip="Mọi tệp một lượt cộng lại; tối đa 18 MB"><NumInput value={v.gioiHanMb} onChange={(x) => set({ gioiHanMb: Math.min(18, Math.max(1, x ?? 1)) })} /></Field>
        </div>
      </fieldset>
      <div className="row" style={{ gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        {coSua && <button type="button" className="btn btn-primary" disabled={!doi || luu.isPending} title={doi ? 'Lưu cấu hình (và khoá nếu vừa dán)' : 'Chưa đổi gì'} onClick={() => luu.mutate({})}>Ghi</button>}
        {coSua && <button type="button" className="btn" disabled={doi || thu.isPending || !doc.batDat || !doc.khoa.set} title={doi ? 'Ghi trước rồi thử' : !doc.batDat || !doc.khoa.set ? 'Bật AI và đặt khoá trước' : 'Gọi AI một câu ngắn để kiểm tra khoá và mô hình'} onClick={() => thu.mutate()}>{thu.isPending ? 'Đang thử…' : 'Thử kết nối'}</button>}
        {coSua && doc.khoa.set && <button type="button" className="btn" disabled={luu.isPending} onClick={() => window.confirm('Xoá khoá API? Nhận diện sẽ ngừng cho đến khi đặt khoá mới.') && luu.mutate({ xoaKhoa: true })}>Xoá khoá API</button>}
        <span className="muted" style={{ fontSize: 12 }}>Tháng này đã dùng {doc.daDungThang}/{doc.gioiHanThang} lượt{doc.capNhat.boi ? ` · sửa lần cuối ${doc.capNhat.boi}` : ''}</span>
      </div>
      {bao && <div className="alert alert-ok" style={{ marginTop: 8 }}>{bao}</div>}
      <ErrorBox error={luu.error ? errorText(luu.error) : thu.error ? errorText(thu.error) : null} />
    </div>
  );
}

const THEM_MAU_HOC = 'Thêm mẫu học';
const MAU_MOI: MauHoc = { ten: '', phamVi: { mst: '', maDoiTac: '', loaiVanBan: '', tuKhoa: [] }, goiY: '', suaLai: [], isActive: true };
function MauHocTab({ coSua }: { coSua: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ai', 'mau-hoc'], queryFn: aiApi.mauHoc });
  const [mo, setMo] = useState<MauHoc | null>(null);
  const [xem, setXem] = useState(true);
  const luu = useMutation({ mutationFn: (m: MauHoc) => aiApi.luuMauHoc(m), onSuccess: () => { setMo(null); void qc.invalidateQueries({ queryKey: ['ai', 'mau-hoc'] }); } });
  const nb = useNutBang();
  const cols: Column<MauHoc>[] = [
    { key: 'ten', header: 'Tên mẫu', width: 260, bold: true },
    { key: 'phamVi', header: 'Áp khi', width: 260, value: (r) => [r.phamVi.mst && `MST ${r.phamVi.mst}`, r.phamVi.maDoiTac && `đối tác ${r.phamVi.maDoiTac}`, r.phamVi.loaiVanBan && (LOAI_VAN_BAN[r.phamVi.loaiVanBan] ?? r.phamVi.loaiVanBan), r.phamVi.tuKhoa.length && `có chữ: ${r.phamVi.tuKhoa.join(', ')}`].filter(Boolean).join(' · ') || 'Mọi văn bản' },
    { key: 'goiY', header: 'Gợi ý cho AI', width: 340 },
    { key: 'suaLai', header: 'Lần sửa', type: 'number', width: 80, value: (r) => r.suaLai.length },
    { key: 'soLanDung', header: 'Đã dùng', type: 'number', width: 80 },
    { key: 'isActive', header: 'Tình trạng', width: 100, value: (r) => (r.isActive ? 'Đang dùng' : 'Ngừng dùng'), render: (r) => <span className={`badge ${r.isActive ? 'badge-ok' : 'badge-gray'}`}>{r.isActive ? 'Đang dùng' : 'Ngừng dùng'}</span> },
    { key: 'updatedBy', header: 'Sửa lần cuối', width: 180, value: (r) => `${r.updatedBy ?? ''} · ${r.updatedAt ? new Date(r.updatedAt).toLocaleString('vi-VN', { hour12: false }) : ''}` },
  ];
  return (
    <>
      <ThanhDanhSach huongDan="he-thong-ai" bang={nb} lamMoi={() => void q.refetch()}
        them={coSua ? { chinh: { key: 'them-mau', label: THEM_MAU_HOC, onClick: () => { setXem(false); setMo({ ...MAU_MOI }); } }, luaChon: [] } : undefined} />
      <GoiY style={{ marginBottom: 8 }}>Mẫu học dạy AI đọc đúng văn bản quen (vd "thông báo của nhà cung cấp này là chương trình trưng bày"). Ô sửa ở hộp kết quả nhận diện được ghi lại tự động — gom ở <b>Gợi ý từ các lần sửa</b> bên dưới, bấm một lần là thành mẫu học.</GoiY>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {coSua && <GoiYTuLanSua ds={q.data ?? []} onMo={(m) => { setXem(false); setMo(m); }} />}
      {q.isLoading ? <Loading /> : <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="ht21-mau-hoc" rows={q.data ?? []} rowKey={(r) => r.id ?? r.ten} columns={cols} onRowDoubleClick={(r) => { setXem(true); setMo(r); }} rowClassName={(r) => (r.isActive ? '' : 'muted')} emptyText="Chưa có mẫu học" />}
      {mo && <SuaMauHoc m={mo} xem={xem && Boolean(mo.id)} coSua={coSua} dangLuu={luu.isPending} loi={luu.error ? errorText(luu.error) : null} onSua={() => setXem(false)} onLuu={(m) => luu.mutate(m)} onClose={() => setMo(null)} />}
    </>
  );
}

function SuaMauHoc({ m: dau, xem, coSua, dangLuu, loi, onSua, onLuu, onClose }: { m: MauHoc; xem: boolean; coSua: boolean; dangLuu: boolean; loi: string | null; onSua: () => void; onLuu: (m: MauHoc) => void; onClose: () => void }) {
  const [m, setM] = useState<MauHoc>(dau);
  const pv = (p: Partial<MauHoc['phamVi']>) => setM({ ...m, phamVi: { ...m.phamVi, ...p } });
  return (
    <Modal title={dau.id ? `Mẫu học — ${dau.ten}` : THEM_MAU_HOC} onClose={onClose} footer={<>
      {xem ? coSua && <button type="button" className="btn btn-primary" onClick={onSua}>Sửa</button>
        : <button type="button" className="btn btn-primary" disabled={dangLuu || !m.ten.trim() || (!m.goiY.trim() && !m.suaLai.length)} title={!m.ten.trim() ? 'Nhập tên mẫu' : !m.goiY.trim() && !m.suaLai.length ? 'Nhập gợi ý cho AI' : undefined} onClick={() => onLuu(m)}>Ghi</button>}
      <button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
      <fieldset disabled={xem} title={xem ? 'Chế độ xem — bấm Sửa để chỉnh mẫu học' : undefined} className={xem ? 'view-plain' : ''} style={{ border: 0, padding: 0, margin: 0, gridColumn: '1 / -1' }}>
        <div className="grid">
          <Field label="Tên mẫu" full><input className="input" value={m.ten} onChange={(e) => setM({ ...m, ten: e.target.value })} /></Field>
          <Field label="Áp khi MST đối tác" tip="Trống = mọi đối tác"><input className="input" value={m.phamVi.mst} onChange={(e) => pv({ mst: e.target.value })} /></Field>
          <Field label="Loại văn bản"><select className="select input" value={m.phamVi.loaiVanBan} onChange={(e) => pv({ loaiVanBan: e.target.value })}><option value="">Mọi loại</option>{Object.entries(LOAI_VAN_BAN).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Từ khoá trong văn bản" tip="Cách nhau dấu phẩy, vd trưng bày, 3A" full><input className="input" value={m.phamVi.tuKhoa.join(', ')} onChange={(e) => pv({ tuKhoa: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
          <Field label="Gợi ý cho AI" full><textarea className="input" rows={4} value={m.goiY} placeholder="vd Văn bản này là thông báo chương trình trưng bày; mức thưởng tính theo tháng × cửa hàng, ghi vào chuong_trinh" onChange={(e) => setM({ ...m, goiY: e.target.value })} /></Field>
          <Field label="Tình trạng"><label className="checkbox"><input type="checkbox" checked={m.isActive} onChange={(e) => setM({ ...m, isActive: e.target.checked })} /> Đang dùng</label></Field>
        </div>
      </fieldset>
      {m.suaLai.length > 0 && <div style={{ gridColumn: '1 / -1' }}><h4 className="mh-h4">Các lần sửa đã học ({m.suaLai.length})</h4>
        {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={m.suaLai} rowKey={(_x, i) => String(i)} columns={[
          { key: 'truong', header: 'Trường' },
          { key: 'aiDoc', header: 'AI đọc', className: 'muted', value: (x) => x.aiDoc || '—' },
          { key: 'dungLa', header: 'Đúng là', value: (x) => x.dungLa || '—', render: (x) => <b>{x.dungLa || '—'}</b> },
        ]} /></div>}
      <div style={{ gridColumn: '1 / -1' }}><ErrorBox error={loi} /></div>
    </Modal>
  );
}

function LichSuTab() {
  const [tu, setTu] = useState(firstDayOfMonth());
  const [den, setDen] = useState(today());
  const [trangThai, setTrangThai] = useState('');
  const q = useQuery({ queryKey: ['ai', 'lich-su', tu, den, trangThai], queryFn: () => aiApi.lichSu({ tu, den, ...(trangThai ? { trangThai } : {}) }) });
  const { t } = useT();
  const nb = useNutBang();
  const bl = useBoLoc({ trangThai }, (v) => setTrangThai(v.trangThai), { trangThai: '' });
  const [mo, setMo] = useState<DongLichSu | null>(null);
  const ct = useQuery({ queryKey: ['ai', 'chi-tiet', mo?.id], enabled: Boolean(mo && mo.trangThai === 'xong'), queryFn: () => aiApi.chiTiet(mo!.id) });
  const cols: Column<DongLichSu>[] = [
    { key: 'luc', header: 'Lúc', width: 150, value: (r) => new Date(r.luc).toLocaleString('vi-VN', { hour12: false }) },
    { key: 'nguoi', header: 'Người', width: 140 },
    { key: 'trangThai', header: 'Kết quả', width: 90, value: (r) => (r.trangThai === 'xong' ? 'Đọc được' : 'Lỗi'), render: (r) => <span className={`badge ${r.trangThai === 'xong' ? 'badge-ok' : 'badge-bad'}`} title={r.loi || undefined}>{r.trangThai === 'xong' ? 'Đọc được' : 'Lỗi'}</span> },
    { key: 'tep', header: 'Tệp', width: 220, value: (r) => r.tep.map((t) => t.ten).join(', ') },
    { key: 'loaiVanBan', header: 'Loại văn bản', width: 130, value: (r) => LOAI_VAN_BAN[r.loaiVanBan] ?? r.loaiVanBan },
    { key: 'tieuDe', header: 'Tiêu đề / lỗi', width: 280, value: (r) => r.tieuDe || r.loi },
    { key: 'doiTac', header: 'Đối tác', width: 140 },
    { key: 'canhBao', header: 'Cảnh báo', type: 'number', width: 80 },
    { key: 'apDung', header: 'Đã áp vào hợp đồng', width: 160, value: (r) => r.apDung.map((x) => x.hopDong).join(', '), render: (r) => <>{r.apDung.map((x) => <Link key={x.hopDong + x.luc} className="mono" to={`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(x.hopDong)}`} style={{ marginRight: 6 }}>{x.hopDong}</Link>)}</> },
    { key: 'dungLai', header: 'Dùng lại', type: 'number', width: 75, title: 'Số lần cùng tệp được đọc lại từ kết quả này (không tốn lượt AI)' },
    { key: 'moHinh', header: 'Mô hình', width: 140 },
    { key: 'tokenVao', header: 'Token vào', type: 'number', width: 90, sum: true },
    { key: 'tokenRa', header: 'Token ra', type: 'number', width: 90, sum: true },
    { key: 'ms', header: 'Thời gian (s)', type: 'number', width: 90, value: (r) => Math.round(r.ms / 100) / 10 },
  ];
  return (
    <>
      <ThanhDanhSach huongDan="he-thong-ai" bang={nb} lamMoi={() => void q.refetch()}
        ky={{ from: tu, to: den, onChange: (f, tt) => { setTu(f); setDen(tt); } }}
        boLoc={bl.boLoc(<div className="field"><label>{t('ketoan:field.result')}</label><select className="select input" value={bl.nhap.trangThai} onChange={(e) => bl.dat('trangThai', e.target.value)}><option value="">Mọi kết quả</option><option value="xong">Đọc được</option><option value="loi">Lỗi</option></select></div>)} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="ht21-lich-su" rows={q.data ?? []} rowKey={(r) => r.id} columns={cols} footerLabel="Cộng" onRowDoubleClick={(r) => setMo(r)} exportName="lich-su-nhan-dien-ai" exportTitle="LỊCH SỬ NHẬN DIỆN AI" emptyText="Chưa có lượt nhận diện trong khoảng này" />}
      {mo && <Modal wide title={`Lượt nhận diện — ${mo.tep.map((t) => t.ten).join(', ')}`} onClose={() => setMo(null)} footer={<button type="button" className="btn" onClick={() => setMo(null)}>Đóng</button>}>
        <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
          {mo.trangThai !== 'xong' ? <div className="alert alert-bad">{mo.loi || 'Lỗi không rõ'}</div>
            : ct.isLoading ? <Loading /> : ct.data?.ketQua ? <ChiTietNhanDien ai={{ id: mo.id, luc: mo.luc, ketQua: ct.data.ketQua }} /> : <ErrorBox error={ct.error ? errorText(ct.error) : 'Không đọc được chi tiết'} />}
        </div>
      </Modal>}
    </>
  );
}

// [2026-12-02 04:30 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2: GỢI Ý TỪ CÁC LẦN SỬA — ô người dùng sửa so với AI đọc (ghi tự động khi điền vào hợp đồng),
// gom theo đối tác × loại văn bản; bấm một lần là mở mẫu học điền sẵn (có mẫu cùng phạm vi thì cập nhật mẫu đó) (đóng góp)
function GoiYTuLanSua({ ds, onMo }: { ds: MauHoc[]; onMo: (m: MauHoc) => void }) {
  const q = useQuery({ queryKey: ['ai', 'mau-hoc', 'goi-y'], queryFn: aiApi.goiYMauHoc });
  const g = (q.data ?? []).filter((x) => x.suaLai.length);
  if (!g.length) return null;
  const mo = (x: GoiYMau) => {
    const co = x.mauCo ? ds.find((m) => m.id === x.mauCo) : undefined;
    const sua = [...(co?.suaLai ?? []), ...x.suaLai.filter((s) => !(co?.suaLai ?? []).some((c) => c.truong === s.truong && c.dungLa === s.dungLa))].slice(0, 50);
    const loai = LOAI_VAN_BAN[x.loaiVanBan] ?? 'văn bản';
    onMo(co ? { ...co, suaLai: sua } : { ...MAU_MOI, ten: `${x.doiTac || `MST ${x.mst}` || 'Văn bản'} — ${loai.toLowerCase()}`.slice(0, 120), phamVi: { mst: x.mst, maDoiTac: '', loaiVanBan: x.loaiVanBan, tuKhoa: [] },
      goiY: sua.map((s) => `"${s.truong}": AI hay đọc "${s.aiDoc}", đúng là "${s.dungLa}".`).join('\n').slice(0, 2000), suaLai: sua });
  };
  return (
    <section className="nd-khoi" style={{ marginBottom: 10 }}>
      <h4 className="mh-h4">Gợi ý từ các lần sửa <span className="muted" style={{ fontWeight: 400 }}>({g.length})</span></h4>
      {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={g} rowKey={(x) => `${x.mst}|${x.loaiVanBan}`} columns={[
        { key: 'doiTac', header: 'Đối tác', value: (x) => `${x.doiTac || '—'} ${x.mst ?? ''}`, render: (x) => <>{x.doiTac || '—'}{x.mst && <span className="muted mono"> · {x.mst}</span>}</> },
        { key: 'loaiVanBan', header: 'Loại văn bản', value: (x) => LOAI_VAN_BAN[x.loaiVanBan] ?? (x.loaiVanBan || '—') },
        { key: 'suaLai', header: 'Ô đã sửa', value: (x) => x.suaLai.map((s) => s.truong).join(', '), render: (x) => <span title={x.suaLai.map((s) => `${s.truong}: ${s.aiDoc} → ${s.dungLa}`).join('\n')}>{x.suaLai.slice(0, 3).map((s) => s.truong).join(', ')}{x.suaLai.length > 3 ? ` +${x.suaLai.length - 3}` : ''}</span> },
        { key: 'lan', header: 'Số lần', width: 70, className: 'num', render: (x) => x.lan },
        { key: 'nut', header: '', width: 150, noFilter: true, noSort: true, noExport: true, render: (x) => <button type="button" className="btn btn-xs" title={x.mauCo ? 'Đã có mẫu học cùng đối tác và loại văn bản — thêm các ô sửa này vào mẫu đó' : 'Mở mẫu học mới điền sẵn từ các lần sửa — xem rồi Ghi'} onClick={() => mo(x)}>{x.mauCo ? 'Cập nhật mẫu' : 'Tạo mẫu học'}</button> },
      ]} />
    </section>
  );
}
