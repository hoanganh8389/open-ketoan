// [2026-11-09 10:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W4c (S031-30): khối Thực hiện chương trình
// [2026-11-09 02:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W4b (S031-24): tab Theo dõi thực hiện — các ô của core.policy.tracking (W4a)
import { useState } from 'react';
import { ErrorBox, Loading } from '@/components/ui';
import { errorText } from '@/lib/api';
import { pct, useTracking } from './api';
import { NgayInput } from '@/components/NgayInput';
import { BangNho } from '@/components/khung';

function Cell({ title, big, sub, children }: { title: string; big?: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="card" style={{ padding: 10 }}>
      <div className="muted" style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em' }}>{title}</div>
      {big && <div style={{ fontSize: 24, fontWeight: 700 }}>{big}</div>}
      {sub && <div className="muted" style={{ fontSize: 12 }}>{sub}</div>}
      {children}
    </div>
  );
}

export function TrackingTab() {
  const [f, setF] = useState<{ from?: string; to?: string; source?: string; owner?: string; branch?: string }>({});
  const q = useTracking(f);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value || undefined });
  return (
    <div>
      <div className="row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <label className="muted">Từ <NgayInput className="input" value={f.from ?? ''} onChange={set('from')} /></label>
        <label className="muted">Đến <NgayInput className="input" value={f.to ?? ''} onChange={set('to')} /></label>
        <input className="input" placeholder="Chi nhánh" value={f.branch ?? ''} onChange={set('branch')} style={{ width: 110 }} />
        <input className="input" placeholder="Nguồn" value={f.source ?? ''} onChange={set('source')} style={{ width: 130 }} />
        <input className="input" placeholder="Module chủ" value={f.owner ?? ''} onChange={set('owner')} style={{ width: 130 }} />
      </div>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : <Body t={q.data!} />}
    </div>
  );
}

function Body({ t }: { t: NonNullable<ReturnType<typeof useTracking>['data']> }) {
  const noData = t.pass.events === 0;
  return (
    <div>
      <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Kỳ {t.range.from} → {t.range.to} theo ngày chứng từ{noData ? ' · chưa có chứng từ nào gửi tham chiếu chính sách trong kỳ' : ''}</div>
      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', marginBottom: 10 }}>
        <Cell title="Đạt chính sách" big={pct(t.pass.rate)} sub={`${t.pass.passed}/${t.pass.events} chứng từ đạt cả ba phép kiểm`} />
        <Cell title="Chứng từ đã áp" big={String(t.applied.events)} sub={`Tổng tiền ${t.applied.total.toLocaleString('vi-VN')}`} />
        <Cell title="Lệch theo mã">
          {t.codes.length === 0 ? <div className="muted">Không có</div> : t.codes.map((c) => <div key={c.code}><span className="badge badge-warn">{c.code}</span> {c.n}</div>)}
        </Cell>
        <Cell title="Sức khoẻ sổ đăng ký" sub="Sắp hết hạn · không còn bản phát hành · khoảng trống">
          <div>Sắp hết hạn: <b>{t.health.expiringSoon.length}</b> · Không còn bản: <b>{t.health.noPublished.length}</b> · Khoảng trống: <b>{t.health.gaps.length}</b></div>
          {t.health.expiringSoon.map((x) => <div key={x.policyId} className="muted" style={{ fontSize: 12 }}>{x.policyKey} hết hạn {x.expiresOn}</div>)}
        </Cell>
      </div>
      <h3 style={{ fontSize: 14 }}>Thực hiện chương trình</h3>
      <>
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={t.program} rowKey={(p) => `${p.policyKey}-${p.version}`} emptyText={'Chưa có chứng từ nào áp chính sách trong kỳ'} columns={[
        { key: 'policyKey', header: 'Chính sách' },
        { key: 'version', header: 'Bản' },
        { key: 'orders', header: 'Chứng từ áp', className: 'num' },
        { key: 'giftsBySku', header: 'Quà đã tặng', render: (p) => p.giftsBySku.length === 0 ? <span className="muted">—</span> : p.giftsBySku.map((g) => <span key={g.sku} className="badge" style={{ marginRight: 4 }}>{g.sku} × {g.qty}</span>) },
        { key: 'mismatched', header: 'Quà lệch chính sách', className: 'num', render: (p) => p.mismatched > 0 ? <span className="badge badge-warn">{p.mismatched} ({pct(p.mismatchRate)})</span> : '0' },
        { key: 'c5', header: 'Giá trị hàng tặng', className: 'num muted', render: (p) => <span title="Giá trị cần giá vốn / giá bán của mặt hàng — chưa có nguồn thống nhất">—</span> },
      ]} />
      </>
      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Quà lấy từ chính các dòng quà trong chứng từ đã ghi sổ. Giá trị hàng tặng và so với ngân sách chương trình chưa có — hiện "—".</div>
      <h3 style={{ fontSize: 14 }}>Độ phủ theo nguồn (miền bán)</h3>
      <>
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={t.coverage} rowKey={(c) => String(c.sourceSystem)} emptyText={'Chưa có chính sách bán hiệu lực trong kỳ'} columns={[
        { key: 'sourceSystem', header: 'Nguồn' },
        { key: 'events', header: 'Chứng từ bán', className: 'num' },
        { key: 'withRefs', header: 'Có tham chiếu', className: 'num' },
        { key: 'rate', header: 'Độ phủ', className: 'num', render: (c) => pct(c.rate) },
      ]} />
      </>
      <h3 style={{ fontSize: 14 }}>Độ trễ phiên bản (nguồn bán bằng bản cũ)</h3>
      <>
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={t.stale} rowKey={(s) => `${s.source_system}-${s.policy_key}`} emptyText={'Không có nguồn nào dùng bản cũ'} columns={[
        { key: 'source_system', header: 'Nguồn' },
        { key: 'policy_key', header: 'Chính sách' },
        { key: 'stale', header: 'Chứng từ dùng bản cũ', className: 'num' },
        { key: 'last_sent', header: 'Bản cuối đã gửi', className: 'num' },
      ]} />
      </>
      <h3 style={{ fontSize: 14 }}>Dòng thời gian các bản trong kỳ</h3>
      <>
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={t.timeline} rowKey={(x) => `${x.policyId}-${x.version}`} emptyText={'Không có bản nào hiệu lực trong kỳ'} columns={[
        { key: 'policyKey', header: 'Chính sách' },
        { key: 'version', header: 'Bản' },
        { key: 'effectiveFrom', header: 'Hiệu lực', render: (x) => <>{x.effectiveFrom ?? 'từ đầu'} → {x.effectiveTo ?? 'nay'}</> },
        { key: 'status', header: 'Trạng thái', render: (x) => x.status === 'published' ? 'Đã phát hành' : 'Đã ngừng' },
      ]} />
      </>
    </div>
  );
}
