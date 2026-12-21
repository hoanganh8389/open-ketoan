/**
 * Khoá API cho hệ thống bên ngoài gửi chứng từ / đọc báo cáo. Khoá chỉ hiện đầy đủ một lần lúc tạo.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { api, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { DataGrid } from '@/components/DataGrid';
// [2026-12-15 11:02 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) — ThanhDanhSach thay nút ở dòng tiêu đề: Thêm ▾ (Tạo khoá · Tài liệu API) · Làm mới · Xuất · In · Cột · Hướng dẫn;
//   Thu hồi thành việc trên dòng đã tích (useChonDong); khoá mới vẫn chỉ hiện một lần như cũ (đóng góp)
import { ThanhDanhSach, useChonDong, useNutBang } from '@/components/khung';

interface ApiKey { id: string; name: string; keyPrefix: string; scopes: string[]; lastUsedAt: string | null; revokedAt: string | null; createdAt: string }
const SCOPES: [string, string][] = [['documents:write', 'Gửi chứng từ'], ['reports:read', 'Đọc báo cáo, sổ sách'], ['catalog:write', 'Tạo/sửa danh mục (chi nhánh, đối tượng)']];

export function ApiKeysPage() {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['api-keys'], queryFn: () => api.get<ApiKey[]>('/api/v1/api-keys') });
  const revoke = useMutation({ mutationFn: (id: string) => api.delete(`/api/v1/api-keys/${id}`), onSuccess: () => void qc.invalidateQueries({ queryKey: ['api-keys'] }) });

  const { t } = useT();
  const nb = useNutBang();
  const rows = q.data ?? [];
  const ch = useChonDong(rows, (k) => k.id);
  const conHieuLuc = ch.daChon.filter((k) => !k.revokedAt);
  const thuHoi = () => { for (const k of conHieuLuc) if (window.confirm(`Thu hồi khoá "${k.name}"? Hệ thống đang dùng khoá này sẽ ngừng kết nối được.`)) revoke.mutate(k.id); ch.boChon(); };

  return (
    <>
      <PageHeader title="Khoá API" code="HT02" subtitle="Cho hệ thống bán hàng và ứng dụng khác kết nối" helpKey="khoa-api" />
      {fresh && (
        <div className="alert alert-ok" style={{ marginBottom: 14 }}>
          <b>Khoá mới (chỉ hiện lần này, hãy sao chép ngay):</b>
          <div className="row" style={{ marginTop: 6 }}>
            <code className="mono" style={{ fontSize: 14 }}>{fresh}</code>
            <button className="btn btn-sm" onClick={() => void navigator.clipboard.writeText(fresh)}><Copy size={14} /> Sao chép</button>
            <button className="btn btn-sm btn-ghost" onClick={() => setFresh(null)}>Đã lưu, ẩn đi</button>
          </div>
        </div>
      )}
      <div className="card">
        <ThanhDanhSach huongDan="khoa-api" bang={nb} lamMoi={() => void q.refetch()}
          them={{ chinh: { key: 'tao', label: 'Tạo khoá', onClick: () => setCreating(true) }, luaChon: [{ key: 'tai-lieu', label: 'Tài liệu API', onClick: () => window.open('/api/docs', '_blank', 'noreferrer') }] }}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: conHieuLuc.length > 0 && <button type="button" className="btn btn-sm btn-danger" onClick={thuHoi}>{t('ketoan:action.revoke')}</button> }} />
        <ErrorBox error={q.error ? errorText(q.error) : revoke.error ? errorText(revoke.error) : null} />
        {q.isLoading ? <Loading /> : (
          <>
          {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} rowKey={(k) => k.id} storageKey="he-thong.khoa-api" footerLabel={false} emptyText="Chưa có khoá API nào" columns={[
            ch.cot,
            { key: 'name', header: 'Tên' },
            { key: 'keyPrefix', header: 'Khoá', className: 'mono', value: (k) => `${k.keyPrefix}…` },
            { key: 'scopes', header: 'Phạm vi', value: (k) => k.scopes.map((s) => SCOPES.find(([c]) => c === s)?.[1] ?? s).join(', '), render: (k) => k.scopes.map((s) => <span key={s} className="badge badge-info" style={{ marginRight: 4 }}>{SCOPES.find(([c]) => c === s)?.[1] ?? s}</span>) },
            { key: 'lastUsedAt', header: 'Dùng gần nhất', className: 'muted', render: (k) => dateTime(k.lastUsedAt) },
            { key: 'createdAt', header: 'Tạo lúc', className: 'muted', render: (k) => dateTime(k.createdAt) },
            { key: 'revokedAt', header: 'Trạng thái', value: (k) => (k.revokedAt ? 'Đã thu hồi' : 'Hiệu lực'), render: (k) => (k.revokedAt ? <span className="badge badge-gray">Đã thu hồi</span> : <span className="badge badge-ok">Hiệu lực</span>) },
          ]} />
          </>
        )}
      </div>
      {creating && <KeyForm onClose={() => setCreating(false)} onCreated={(key) => { setFresh(key); setCreating(false); }} />}
    </>
  );
}

function KeyForm({ onClose, onCreated }: { onClose: () => void; onCreated: (key: string) => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['documents:write', 'reports:read']);
  const save = useMutation({
    mutationFn: () => api.post<{ key: string }>('/api/v1/api-keys', { name, scopes }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['api-keys'] }); onCreated(r.key); },
  });
  const toggle = (s: string) => setScopes((x) => (x.includes(s) ? x.filter((y) => y !== s) : [...x, s]));
  return (
    <Modal title="Tạo khoá API" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Đóng</button><button className="btn btn-primary" disabled={save.isPending || !name || !scopes.length} title={save.isPending ? t("bang:busy") : !name ? t("bang:khoa.need_name") : !scopes.length ? t("bang:khoa.need_scope") : undefined} onClick={() => save.mutate()}>Tạo</button></>}>
      <Field label="Tên (để nhận biết)" full><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Hệ thống bán hàng" /></Field>
      <Field label="Phạm vi" full>
        {SCOPES.map(([s, l]) => <label key={s} className="checkbox"><input type="checkbox" checked={scopes.includes(s)} onChange={() => toggle(s)} /> {l}</label>)}
      </Field>
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}
