// [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — nút Xuất / Nhập bảng kê quyền vị trí ở thẻ Danh sách vai trò: xuất Excel để tích,
//   nhập ngược xem trước từng thay đổi rồi mới ghi (cùng đường ghi với Sửa vai trò: planGrid + suaNhom, nhật ký có lý do) (đóng góp)
import { useRef, useState } from 'react';
import { DataGrid, ErrorBox, Modal, docExcel, errorText, luuExcel, useApi, useQueryClient } from '@ketoan/ui-kit';
import { COT, docBangKe, taoBangKe, type KetQuaNhap, type TepQuyen } from '../lib/bang-ke-quyen';
import { fromCoreRole, needsPassword, roleLabel, rolePath, type CoreRoleDetail, type MatrixData } from '../lib/matrix';
import { planGrid } from '../lib/grid';
import { suaNhom } from '../lib/luu-quyen';

const homNay = () => new Date().toLocaleDateString('vi-VN');
const NHAN = { 1: 'Có', 0: 'Không', '~': 'Một phần' } as const;

export function NutBangKeQuyen({ matrix }: { matrix?: MatrixData }) {
  const api = useApi();
  const qc = useQueryClient();
  const tep = useRef<HTMLInputElement>(null);
  const [kq, setKq] = useState<KetQuaNhap | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [ban, setBan] = useState(false);
  const [mk, setMk] = useState<string | null>(null);
  const [xong, setXong] = useState<string | null>(null);
  const khoa = matrix ? undefined : 'Đang tải ma trận quyền…';

  const xuat = async () => {
    if (!matrix) return;
    setLoi(null);
    try {
      const files = await api.get<TepQuyen[]>('/api/v1/permissions');
      await luuExcel(`Bang-ke-quyen-vi-tri-${homNay().replace(/\//g, '-')}.xlsx`, [taoBangKe(files, matrix, homNay())]);
    } catch (e) { setLoi(errorText(e)); }
  };
  const chonTep = async (f: File | undefined) => {
    if (!f || !matrix) return;
    setLoi(null); setXong(null);
    try {
      const [files, trang] = await Promise.all([api.get<TepQuyen[]>('/api/v1/permissions'), docExcel(f)]);
      setKq(docBangKe(trang[0]?.rows ?? [], files, matrix));
    } catch (e) { setLoi(errorText(e)); } finally { if (tep.current) tep.current.value = ''; }
  };
  const apDung = async () => {
    if (!kq || !matrix) return;
    setBan(true); setLoi(null);
    let so = 0;
    try {
      for (const v of kq.vai.filter((x) => !x.nen)) {
        const detail = fromCoreRole(await api.get<CoreRoleDetail>(rolePath(v.role.code)));
        const plan = planGrid(matrix, v.role, detail, v.want);
        if (!plan.ops.length) continue;
        await suaNhom(api, v.role.code, {
          them: plan.ops.flatMap((op) => (op.kind === 'remove' ? [] : [{ permission: op.permission, effect: op.kind }])),
          go: plan.ops.flatMap((op) => (op.kind === 'remove' ? [op.rule.id] : [])),
          reason: `Nhập bảng kê quyền vị trí (${v.doi.length} ô thay đổi)`,
        }, mk ? { confirmPassword: mk } : {});
        so++;
      }
      await qc.invalidateQueries({ queryKey: ['phan-quyen'] });
      setXong(`Đã cập nhật ${so} vai trò theo bảng kê.`); setKq(null); setMk(null);
    } catch (e) {
      const t = errorText(e);
      if (needsPassword(t) && mk === null) { setMk(''); setLoi('Có quyền nhạy cảm: nhập mật khẩu của bạn rồi bấm Áp dụng lại (vai trò đã ghi xong không ghi lại).'); }
      else setLoi(t);
      await qc.invalidateQueries({ queryKey: ['phan-quyen'] });
    } finally { setBan(false); }
  };

  const sua = kq?.vai.filter((x) => !x.nen) ?? [];
  const nen = kq?.vai.filter((x) => x.nen) ?? [];
  return (
    <>
      <button type="button" className="btn btn-sm" disabled={!!khoa} title={khoa ?? 'Tải Excel ma trận chức năng × In / Sửa / Thêm / Tìm / Xoá / Xuất / Duyệt của mọi vai trò để tích'} onClick={() => void xuat()}>Xuất bảng kê quyền</button>
      <button type="button" className="btn btn-sm" disabled={!!khoa} title={khoa ?? 'Chọn tệp bảng kê đã tích — xem trước thay đổi rồi mới ghi'} onClick={() => tep.current?.click()}>Nhập bảng kê quyền</button>
      <input ref={tep} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void chonTep(e.target.files?.[0])} />
      {loi && !kq ? <ErrorBox error={loi} /> : null}
      {xong ? <span className="muted">{xong}</span> : null}
      {kq ? (
        <Modal wide title="Nhập bảng kê quyền — xem trước" onClose={() => { setKq(null); setMk(null); setLoi(null); }} footer={<>
          {mk !== null ? <input className="input" type="password" placeholder="Mật khẩu của bạn" value={mk} onChange={(e) => setMk(e.target.value)} style={{ width: 200 }} /> : null}
          <button type="button" className="btn" onClick={() => { setKq(null); setMk(null); setLoi(null); }}>Đóng</button>
          <button type="button" className="btn btn-primary" disabled={ban || !sua.length || mk === ''} title={!sua.length ? 'Không có vai trò sửa được nào thay đổi' : mk === '' ? 'Nhập mật khẩu trước' : undefined}
            onClick={() => void apDung()}>{ban ? 'Đang ghi…' : `Áp dụng cho ${sua.length} vai trò`}</button>
        </>}>
          {loi ? <ErrorBox error={loi} /> : null}
          {!kq.vai.length ? <p>Bảng kê khớp hiện trạng — không có gì thay đổi.</p> : null}
          {sua.map((v) => (
            <details key={v.role.id} open={sua.length <= 3} style={{ marginBottom: 6 }}>
              <summary><b>{roleLabel(v.role)}</b> <code className="muted">{v.role.code}</code> — {v.doi.length} ô thay đổi</summary>
              {/* [2026-12-30 09:18 AM Nguyễn Văn Thủy] VFER-D1 — bảng thay đổi dùng DataGrid chung (SC-UI-4) (đóng góp) */}
              <DataGrid<(typeof v.doi)[number]> rows={v.doi} rowKey={(d) => d.ma + d.cot} footerLabel={false} maxHeight="none" storageKey="ht12-bang-ke-doi" columns={[
                { key: 'ma', header: 'Mã chức năng', value: (d) => d.ma, render: (d) => <code>{d.ma}</code> },
                { key: 'ten', header: 'Tên chức năng', value: (d) => d.ten },
                { key: 'cot', header: 'Việc', value: (d) => d.cot },
                { key: 'cu', header: 'Hiện tại', value: (d) => NHAN[d.cu] },
                { key: 'moi', header: 'Theo bảng kê', bold: true, value: (d) => NHAN[d.moi] },
              ]} />
            </details>
          ))}
          {nen.length ? (
            <div className="alert alert-warn" style={{ marginTop: 8 }}>
              Vai trò nền không sửa qua bảng kê ({nen.map((v) => `${roleLabel(v.role)}: ${v.doi.length} ô khác`).join('; ')}). Nhân bản vai trò đó, xuất lại bảng kê và tích ở cột của bản biến thể.
            </div>
          ) : null}
          {kq.loi.length ? <details style={{ marginTop: 8 }}><summary>{kq.loi.length} dòng / ô bỏ qua</summary><ul>{kq.loi.map((x) => <li key={x}>{x}</li>)}</ul></details> : null}
          <p className="muted" style={{ marginTop: 8 }}>Cột: {COT.join(' · ')}. Ghi theo cùng luật với Sửa vai trò: bật = gỡ Cấm / thêm Cho; tắt = gỡ Cho riêng, quyền đến từ vai trò gốc thì thêm Cấm.</p>
        </Modal>
      ) : null}
    </>
  );
}
