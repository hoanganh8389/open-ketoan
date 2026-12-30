// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ1 tài liệu 30: màn Loại hợp đồng (DM19) — khuôn cấu hình: mã HD.., nhóm, đối tác, cờ (dòng hàng, giá & chính sách,
// kỳ thanh toán, cọc, gia hạn, đơn vị đăng ký áp dụng, hồ sơ nội bộ), chứng từ được sinh, trường riêng. Thêm loại mới không phải viết màn mới (đóng góp)
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: thanh nút chung danh mục CatalogToolbar (Thêm · Làm mới · Xuất · In) thay nút Thêm loại ở đầu trang (đóng góp)
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach + cột tích chọn thay CatalogToolbar (đóng góp)
import { ThanhDanhSach, useChonDong, useNutBang } from '@/components/khung';
import { CONTRACT_PARTNER_KINDS, type ContractTypeFlags } from '@ketoan/contracts';
import { api, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid } from '@/components/DataGrid';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { CO_LOAI, DOI_TAC_LOAI, NHOM_LOAI, chuanCo, useContractTypes, type LoaiHopDong } from './loaiHopDong';

type Nhap = LoaiHopDong & { isNew?: boolean };
const tick = (b: boolean | undefined) => (b ? '✓' : '');

export function LoaiHopDongPage() {
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const { list, query } = useContractTypes();
  const [mo, setMo] = useState<Nhap | null>(null);
  const nb = useNutBang();
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: bấm đúp dòng mở loại (trước: bấm một lần); Sửa là việc trên dòng đã tích (đóng góp)
  const ch = useChonDong(list, (t) => t.code);
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  return (
    <div className="page">
      <PageHeader title="Loại hợp đồng" code="DM19" helpKey="loai-hop-dong"
        subtitle="Khuôn cấu hình của từng loại hợp đồng: trường hiện trên form, chi tiết, chứng từ được sinh, đơn vị đăng ký áp dụng" />
      <div className="card">
        {/* [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-34: card + CatalogToolbar + DataGrid như các danh mục khác (đóng góp) */}
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm · Làm mới · Xuất Excel · In · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan="loai-hop-dong"
          them={{ chinh: { key: 'them', label: 'Thêm loại hợp đồng', onClick: () => setMo({ code: '', name: '', note: '', isActive: true, flags: chuanCo('other', { ma: '' }), isNew: true }) }, luaChon: [] }}
          lamMoi={() => void query.refetch()}
          bang={nb}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? 'Mở loại hợp đồng' : 'Chọn đúng một dòng để mở'} onClick={() => mot && setMo(mot)}>{canWrite ? 'Sửa' : 'Xem'}</button>
          </> }} />
        <ErrorBox error={query.error ? errorText(query.error) : null} />
        {query.isLoading ? <Loading /> : (
          <DataGrid
            gon
            columnsRef={nb.cot}
            storageKey="dm19-loai-hop-dong"
            rows={list}
            rowKey={(t) => t.code}
            exportName="loai-hop-dong"
            exportRef={nb.xuat}
            onRowDoubleClick={(t) => setMo(t)}
            columns={[
              ch.cot,
              { key: 'ma', header: 'Mã', title: 'Mã hiển thị của loại hợp đồng', type: 'code', width: 70, value: (t) => t.flags.ma },
              { key: 'name', header: 'Tên loại', title: 'Tên loại hợp đồng', width: 220 },
              { key: 'group', header: 'Nhóm', title: 'Nhóm nghiệp vụ', width: 90, value: (t) => NHOM_LOAI[t.flags.group] },
              { key: 'partner', header: 'Đối tác', title: 'Loại đối tác ký hợp đồng', width: 110, value: (t) => DOI_TAC_LOAI[t.flags.partnerKind] },
              ...CO_LOAI.map(([k, nhan, giai]) => ({ key: String(k), header: nhan, title: giai, width: 90, value: (t: LoaiHopDong) => tick(Boolean(t.flags[k])) })),
              { key: 'docs', header: 'Chứng từ được sinh', title: 'Chứng từ lập từ hợp đồng loại này', width: 260, value: (t) => t.flags.docs.join(', ') },
              { key: 'isActive', header: 'Ẩn', title: 'Loại đang ẩn (không chọn được khi thêm hợp đồng)', type: 'check', width: 50, value: (t) => !t.isActive },
            ]}
          />
        )}
      </div>
      {mo && <LoaiForm value={mo} canWrite={canWrite} lyDoGhi={qm_canWrite.lyDo('update')} onClose={() => setMo(null)} />}
    </div>
  );
}

function LoaiForm({ value, canWrite, lyDoGhi, onClose }: { value: Nhap; canWrite: boolean; lyDoGhi?: string; onClose: () => void }) {
  const qc = useQueryClient();
  const viewAgain = useViewAgain();
  const [v, setV] = useState<Nhap>(value);
  const [loi, setLoi] = useState('');
  const setCo = (p: Partial<ContractTypeFlags>) => setV((x) => ({ ...x, flags: { ...x.flags, ...p } }));
  const ds = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const ghi = useMutation({
    mutationFn: () => api.put(`/api/v1/dimensions/contract_type/${encodeURIComponent(v.code.trim())}`, { name: v.name.trim(), note: v.note, isActive: v.isActive, extra: v.flags }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['dimensions', 'contract_type'] }); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  const kiem = () => {
    if (!v.code.trim()) return 'Chưa nhập mã khoá.';
    if (!/^[a-z][a-z0-9_]{1,40}$/.test(v.code.trim())) return 'Mã khoá chỉ gồm chữ thường không dấu, số, gạch dưới (vd: thue_kho).';
    if (!v.flags.ma.trim()) return 'Chưa nhập mã hiển thị (vd HD13).';
    if (!v.name.trim()) return 'Chưa nhập tên loại.';
    return '';
  };
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} wide title={value.isNew ? 'Thêm loại hợp đồng' : `Loại hợp đồng ${v.flags.ma} — ${v.name}`} onClose={onClose} helpKey="loai-hop-dong"
      footer={<>
        {loi && <span className="mh-bad" style={{ marginRight: 'auto', fontSize: 12 }}>{loi}</span>}
        <button className="btn btn-primary" disabled={ghi.isPending || !canWrite} title={canWrite ? undefined : lyDoGhi} onClick={() => { const l = kiem(); setLoi(l); if (!l) ghi.mutate(); }}>Ghi</button>
        <button className="btn" onClick={onClose}>Thoát</button>
      </>}>
      <ErrorBox error={ghi.error ? errorText(ghi.error) : null} />
        <Field label="Mã hiển thị" tip="Mã ngắn hiện ở danh sách, vd HD01"><input className="input" value={v.flags.ma} onChange={(e) => setCo({ ma: e.target.value.toUpperCase() })} /></Field>
        <Field label="Mã khoá" tip="Mã lưu trên hợp đồng — không đổi được sau khi tạo"><input className="input" value={v.code} disabled={!value.isNew} title={value.isNew ? undefined : "Mã khoá đã lưu trên hợp đồng — không đổi được; cần mã khác thì thêm loại mới"} onChange={(e) => setV({ ...v, code: e.target.value })} /></Field>
        <Field label="Tên loại"><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Nhóm nghiệp vụ"><select className="select input" value={v.flags.group} onChange={(e) => setCo({ group: e.target.value as ContractTypeFlags['group'] })}>{Object.entries(NHOM_LOAI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>
        <Field label="Đối tác"><select className="select input" value={v.flags.partnerKind} onChange={(e) => setCo({ partnerKind: e.target.value as ContractTypeFlags['partnerKind'] })}>{CONTRACT_PARTNER_KINDS.map((k) => <option key={k} value={k}>{DOI_TAC_LOAI[k]}</option>)}</select></Field>
        <Field label="Đang dùng"><label className="checkbox"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Chọn được khi thêm hợp đồng</label></Field>
        <Field label="Hợp đồng loại này có" full>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px' }}>
            {CO_LOAI.map(([k, nhan, giai]) => <label key={String(k)} className="checkbox" title={giai}><input type="checkbox" checked={Boolean(v.flags[k])} onChange={(e) => setCo({ [k]: e.target.checked } as Partial<ContractTypeFlags>)} /> {nhan}</label>)}
          </div>
        </Field>
        <Field label="Chứng từ được sinh" full tip="Cách nhau bằng dấu phẩy"><input className="input" value={v.flags.docs.join(', ')} onChange={(e) => setCo({ docs: ds(e.target.value) })} /></Field>
        <Field label="Trường riêng" full tip="Thông tin riêng của loại này, hiện ở form hợp đồng — cách nhau bằng dấu phẩy"><input className="input" value={v.flags.fields.join(', ')} onChange={(e) => setCo({ fields: ds(e.target.value) })} /></Field>
        <Field label="Ghi chú" full><input className="input" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
    </Modal>
  );
}
