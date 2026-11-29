// [2026-11-19 Nguyễn Văn Thủy] Giá mua + chính sách cạnh nhau — dùng chung cho trang hợp đồng và thẻ "Giao dịch ngoài hợp đồng" của hồ sơ NCC (đóng góp)
/**
 * GIÁ MUA & CHÍNH SÁCH của một hợp đồng (contractCode) hoặc phần "Giao dịch ngoài hợp đồng" (contractCode = '') của một NCC.
 * Trái: bảng giá mua (BangGiaMua, lọc theo hợp đồng, chỉ thêm mã thuộc nhãn của hợp đồng).
 * Phải: mọi chính sách (PolicyBlock + PolicyForm khoá NCC, khoá hợp đồng; hiệu lực mặc định theo hợp đồng).
 * Không viết lại bảng hay form: chỉ ghép các thành phần có sẵn.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import type { Policy, PolicyKind } from '@bizcity/mua-hang-domain';
import { Loading } from '@/components/ui';
import { P, purchaseApi, useMuaHang } from '../du-lieu';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { CONTRACT_KINDS, PolicyBlock } from '../chinh-sach/PolicyBlock';
import { BangGiaMua } from '../thanh-phan/BangGiaMua';
import { CongNoDieuKhoan, DIEU_KHOAN_TT } from './CongNoDieuKhoan';

/** Chính sách mua của hợp đồng / ngoài hợp đồng: bỏ công nợ + điều khoản thanh toán (là điều khoản, khai ở khối riêng). */
const KINDS = CONTRACT_KINDS.filter((k) => !DIEU_KHOAN_TT.includes(k));

// [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11: giá NCC đã khai ngoài hợp đồng (vd ở Thêm mặt hàng) — một nút đưa vào hợp đồng, không khai lại (đóng góp)
export function DuaGiaVaoHd({ partnerCode, contractCode, onDone }: { partnerCode: string; contractCode: string; onDone: () => void }) {
  const qc = useQueryClient();
  const [bao, setBao] = useState('');
  const q = useQuery({ queryKey: ['mua-hang', 'supplier-products', partnerCode, ''], queryFn: () => purchaseApi.supplierProducts({ partnerCode, withGeneral: true }) });
  const ngoai = (q.data?.rows ?? []).filter((x) => x.partnerCode === partnerCode && !x.contractCode && x.isActive !== false);
  const ma = new Set(ngoai.map((x) => x.sku)).size;
  const dua = useMutation({
    mutationFn: () => api.post<{ moved: number; skus: string[] }>(`${P}/contracts/adopt-prices`, { code: contractCode }),
    onSuccess: (r) => { setBao(`Đã đưa ${r.moved} dòng giá (${r.skus.length} mã) vào hợp đồng ${contractCode}.`); void qc.invalidateQueries({ queryKey: ['mua-hang'] }); onDone(); },
    onError: (e) => setBao(errorText(e)),
  });
  if (!ngoai.length && !bao) return null;
  return (
    <div className="alert alert-info row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
      {ngoai.length ? <><span>NCC đã có giá <b>{ma} mã</b> khai ngoài hợp đồng (vd lúc thêm mặt hàng). Đưa vào hợp đồng <b>{contractCode}</b> để phiếu theo hợp đồng dùng luôn, không phải khai lại.</span>
        <button type="button" className="btn btn-sm btn-primary" disabled={dua.isPending} title={dua.isPending ? 'Đang đưa giá vào…' : `Gắn số hợp đồng ${contractCode} cho ${ngoai.length} dòng giá đó (giá giữ nguyên); hợp đồng có danh sách mã thì mã tự thêm vào bước Hàng hoá`} onClick={() => dua.mutate()}>Đưa {ma} mã vào hợp đồng</button></> : null}
      {bao && <span>{bao}</span>}
    </div>
  );
}

export function GiaVaChinhSach({ partnerCode, contractCode, brands, skus, start, end, readOnly, gomThue, soGia, dau }: {
  /** Số dòng giá đã có (hiện trên nút chuyển). */ soGia?: number;
  /** Dải tóm tắt hàng hoá (trang hợp đồng). */ dau?: ReactNode;
  partnerCode: string; contractCode: string; /** Hợp đồng ghi giá gồm thuế. */ gomThue?: boolean; brands?: string[]; start?: string; end?: string;
  /** Hàng hoá của hợp đồng: bảng giá / chính sách chỉ chọn được các mã này. */
  skus?: string[];
  /** Hợp đồng đã thanh lý: chỉ xem. */
  readOnly?: boolean;
}) {
  const qc = useQueryClient();
  const { data: mh, refresh } = useMuaHang();
  const [pol, setPol] = useState<Policy | null>(null);
  // [2026-11-30 03:00 AM Nguyễn Văn Thủy] GĐ14 tài liệu 31 §2.1: một bảng một lúc — Giá mua | Chính sách (đóng góp)
  const [xem, setXem] = useState<'gia' | 'cs'>('gia');
  const reload = () => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract'] }); void refresh(); };
  if (!mh) return <Loading />;
  const policies = mh.policies.filter((p) => p.scope.partnerCode === partnerCode && (p.scope.contractCode ?? '') === contractCode);
  const add = (k: PolicyKind) => setPol({ ...newPolicy(k, { partnerCode, ...(contractCode ? { contractCode } : {}) }), ...(start ? { validFrom: start } : {}), ...(end ? { validTo: end } : {}) });
  if (contractCode) return (
    <div>
      {dau}
      <div className="row" style={{ gap: 4, margin: '8px 0', alignItems: 'center' }}>
        <button type="button" className={`btn btn-sm ${xem === 'gia' ? 'btn-primary' : ''}`} onClick={() => setXem('gia')}>Giá mua{soGia !== undefined ? ` (${soGia.toLocaleString('vi-VN')})` : ''}</button>
        <button type="button" className={`btn btn-sm ${xem === 'cs' ? 'btn-primary' : ''}`} onClick={() => setXem('cs')}>Chính sách ({policies.filter((p) => KINDS.includes(p.kind)).length})</button>
        <span className="muted" style={{ fontSize: 12, marginLeft: 6 }}>{xem === 'gia' ? 'Đơn giá chưa thuế theo mã × ĐVT, tự điền vào đơn đặt hàng' : 'Chiết khấu, khuyến mại, thưởng, lô / hạn dùng — tự áp trên chứng từ'}</span>
      </div>
      {!readOnly && xem === 'gia' && <DuaGiaVaoHd partnerCode={partnerCode} contractCode={contractCode} onDone={reload} />}
      <fieldset disabled={readOnly} title={readOnly ? 'Hợp đồng đã thanh lý — chỉ xem' : undefined} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {xem === 'gia' ? <BangGiaMua partnerCode={partnerCode} contractCode={contractCode} gomThue={gomThue} brands={brands} skus={skus} data={mh} onChanged={reload} />
          : <PolicyBlock policies={policies} kinds={KINDS} onAdd={(k) => add(k)} onEdit={(p) => setPol(p)} />}
      </fieldset>
      {pol && <PolicyForm value={pol} all={mh.policies} kinds={KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); reload(); }} />}
    </div>
  );
  return (
    <div className="hd-gia-cs">
      {/* Ngoài hợp đồng: công nợ + điều khoản thanh toán chung của NCC đứng riêng, trên giá mua (hợp đồng khai ở bước Điều khoản). */}
      {!contractCode && <div style={{ gridColumn: '1 / -1' }}><CongNoDieuKhoan partnerCode={partnerCode} contractCode="" readOnly={readOnly} /></div>}
      <section className="hd-box">
        <h4 className="mh-h4">Giá mua <span className="muted" style={{ fontWeight: 400 }}>(NCC × mã × ĐVT{contractCode ? ', thuộc hợp đồng' : ''})</span></h4>
        {contractCode && !readOnly && <DuaGiaVaoHd partnerCode={partnerCode} contractCode={contractCode} onDone={reload} />}
        <fieldset disabled={readOnly} title={readOnly ? 'Hợp đồng đã thanh lý — chỉ xem' : undefined} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <BangGiaMua partnerCode={partnerCode} contractCode={contractCode} gomThue={gomThue} brands={brands} skus={skus} data={mh} onChanged={reload} />
        </fieldset>
      </section>
      <section className="hd-box">
        <h4 className="mh-h4">Chính sách mua <span className="muted" style={{ fontWeight: 400 }}>(chiết khấu, khuyến mại, thưởng, lô / hạn dùng — phiếu tự áp; công nợ &amp; hạn thanh toán khai riêng)</span></h4>
        <fieldset disabled={readOnly} title={readOnly ? 'Hợp đồng đã thanh lý — chỉ xem' : undefined} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <PolicyBlock policies={policies} kinds={KINDS} onAdd={(k) => add(k)} onEdit={(p) => setPol(p)} />
        </fieldset>
      </section>
      {pol && <PolicyForm value={pol} all={mh.policies} kinds={KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); reload(); }} />}
    </div>
  );
}
