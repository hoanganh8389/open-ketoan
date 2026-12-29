// [2026-11-02 03:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-020 — S020-21: cảnh báo kiểm chuẩn theo ngày phiếu (chỉ thông tin) ở thân phiếu; lưu khi còn cảnh báo thì ghi bằng chứng (ADR-0012 T3 / T4).
/**
 * Khung form phiếu dùng chung cho mọi chứng từ lập trong phần mềm (phiếu thu chi, phiếu kế toán, phiếu kho,
 * hoá đơn bán, hàng bán trả lại…), xếp như form chứng từ của phần mềm kế toán để bàn:
 *
 *   VoucherModal  hộp phiếu: dòng tiêu đề, thanh nút (In, Xuất, Xóa + nút riêng của phiếu), chân Hủy · Ghi · Ghi và thêm,
 *                 thân phiếu, lời báo lỗi, lời báo "chỉ xem" (phiếu người khác lập, kỳ đã khoá, phiếu nhận từ hệ thống khác).
 *   L / C         nhãn và ô của lưới đầu phiếu 3 cột (lớp .vf-head-grid): L c r = nhãn cột c hàng r; C c r = ô; pair: chia đôi; wide: kéo hết hàng.
 *   useVoucherSave  luồng Ghi / Xóa chung: kiểm tra → hỏi xác nhận → gửi → làm mới danh sách → báo về màn danh sách;
 *                 kèm cảnh báo kiểm chuẩn của ngày phiếu (advisories) — lưu xong mà còn cảnh báo thì ghi một dòng bằng chứng.
 *   readOnlyReason  lý do phiếu chỉ xem (null = sửa được).
 * Sửa giao diện, lời báo, thứ tự nút ở đây là mọi phiếu đổi theo.
 */
import { SuaNhanhLoi } from '@/components/SuaNhanhLoi';
import { useKiemLoi } from '../useKiemLoi';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DockScope, MinimizeButton, useDockWindow } from '@/layout/WindowDock';
import { ChungTuChan, KhungChungTuVo } from '@/components/chung-tu/KhungChungTu'; // [2026-12-27 11:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { Download, Printer, Save, X } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useDocumentGate } from '@/components/PostingGate';
import type { Advisory } from '@/features/system/conformance';
import { useT } from '@bizcity/web-shell/i18n';
import { num } from '@/lib/format';

/** Phần chung của phiếu đã lưu (GET /api/v1/documents/:id). */
export interface SavedVoucher {
  id: string; docKey: string; docNo: string; status: string; version: number;
  canModify?: boolean; modifyBlockedReason?: string | null; createdByName?: string | null; sourceSystem?: string;
}

/** Phiếu chỉ xem vì sao (null = sửa được). external: phiếu nhận từ hệ thống khác (sửa ở nơi phát sinh). */
export function readOnlyReason(existing: SavedVoucher | undefined, opts: { external?: boolean } = {}): string | null {
  if (!existing) return null;
  if (existing.status === 'cancelled') return 'Phiếu đã xóa.';
  if (opts.external ?? (existing.sourceSystem !== undefined && existing.sourceSystem !== 'manual')) return 'Phiếu nhận từ hệ thống bán hàng: chỉ xem, sửa ở nơi phát sinh rồi gửi lại.';
  if (existing.canModify === false) return existing.modifyBlockedReason ?? `Phiếu do ${existing.createdByName ?? 'người khác'} lập. Bạn chỉ xem được; sửa / xóa cần kế toán trưởng.`;
  return null;
}

export interface ToolButton { key: string; label: ReactNode; icon?: ReactNode; onClick: () => void; disabled?: boolean; title?: string; /** Menu con (nút ▾): các lựa chọn của nút. */ menu?: { key: string; label: string; onClick: () => void }[] }

const khongDong = () => undefined;

export function VoucherModal({ title, titleExtra, existing, readOnly, saving, onSave, onSaveNew, onPrint, printSlot, onExport, onDelete, onClose, extraButtons, error, readOnlyText, advisories, total, children, giu, chan, chip, vungViec }: {
  // [2026-12-14 11:05 PM Nguyễn Văn Thủy] CHUNG-TU — chan: chân chứng từ chung (ChanChungTu: Ghi · Ghi sổ · Bỏ ghi sổ · Xoá…) thay chân Hủy · Ghi; chip: trạng thái cạnh tiêu đề (đóng góp)
  chan?: ReactNode;
  chip?: ReactNode;
  /** [2026-12-27 11:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3: vùng việc của chứng từ (bước tiếp theo, ai làm được, trao đổi) — chỉ ở nhánh có chân chứng từ (chan) */
  vungViec?: ReactNode;
  /** Giữ phiếu đang mở qua tải lại trang / mất điện (bản nháp ở máy — xem WindowDock). */
  giu?: { key: string; kind: string; dirty?: boolean; draft: () => unknown };
  title: string;
  /** Ô đứng ngay sau tiêu đề (vd ô Loại phiếu của phiếu thu / chi). */
  titleExtra?: ReactNode;
  /** Tổng tiền của phiếu: hiện chữ lớn góc trên phải. */
  total?: number;
  existing?: SavedVoucher;
  readOnly: boolean;
  saving?: boolean;
  onSave: () => void;
  onSaveNew?: () => void;
  onPrint?: () => void;
  /** Nút In có chọn mẫu (PrintButton); thay cho onPrint. */
  printSlot?: ReactNode;
  onExport?: () => void;
  onDelete: () => void;
  onClose: () => void;
  /** Nút riêng của phiếu, đứng trước nút Đóng. */
  extraButtons?: ToolButton[];
  error?: string | null;
  readOnlyText?: string | null;
  /** Cảnh báo kiểm chuẩn của ngày phiếu (useVoucherSave) — chỉ thông tin, không chặn Ghi. */
  advisories?: Advisory[];
  children: ReactNode;
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const cancelled = existing?.status === 'cancelled';
  const dock = useDockWindow(onClose, giu?.dirty ?? false, giu?.key, giu && { kind: giu.kind, draft: giu.draft });
  // Ctrl + S = Ghi (chỉ hộp thoại trên cùng).
  const mask = useRef<HTMLDivElement>(null);
  // [2026-11-11 Nguyễn Văn Thủy] báo lỗi tại ô: Ghi / Ctrl + S mà ô bắt buộc (nhãn đỏ) còn trống → tô đỏ, chặn (đóng góp)
  const kl = useKiemLoi(readOnly);
  const klRef = useRef(kl);
  klRef.current = kl;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's' || readOnly || saving) return;
      if (mask.current !== [...document.querySelectorAll('.modal-mask:not(.is-min), .mh-sheet:not(.is-min)')].pop()) return;
      e.preventDefault();
      if (klRef.current.kiem()) onSave();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [readOnly, saving, onSave]);
  // [2026-12-15 01:00 AM Nguyễn Văn Thủy] CHUNG-TU — có chân chứng từ chung: dựng khung toàn trang như phiếu mua (vùng .uxc), tổng tiền chữ lớn bên phải tiêu đề (đóng góp)
  // [2026-12-27 11:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3: dựng trên vỏ khung chứng từ chung (KhungChungTuVo) thay vì chép DOM khung; DOM như cũ + chỗ gắn vùng việc. Bấm nền không đóng (như trước)
  if (chan) return (
    <KhungChungTuVo sheetRef={mask} lop="kct-sheet mh-sheet" minimized={dock.minimized} onMaskDown={khongDong}
      headRef={(el) => { dock.headRef.current = el; }}
      tieuDe={<>
          <h2>{title} {existing ? existing.docNo : '(mới)'}{chip}</h2>
          {titleExtra}
          <span className="cx-gian" />
          {total !== undefined && <div className="uxc-tong kct-tong"><small>{t('ketoan:amount.total')}</small><b>{num(total, 0)}</b></div>}
          {dock.top && <MinimizeButton onClick={dock.minimize} />}
          <button className="btn btn-sm btn-ghost" title="Đóng (Esc)" aria-label={t('ui.close')} onClick={onClose}><X size={16} /></button>
      </>}
      vungViec={vungViec}
      than={<div className="kct-body" ref={kl.body} {...kl.bodyProps}>
          <div className="kct-the">{children}</div>
          {error && <div className="alert alert-bad" style={{ margin: '6px 0 0' }}>{error}<SuaNhanhLoi text={error} /></div>}
          {readOnlyText && !cancelled && <div className="alert alert-warn" style={{ margin: '6px 0 0' }}>{readOnlyText}</div>}
        </div>}
      keys="F9 - Thêm nhanh khách hàng, nhà cung cấp (khi đang ở ô chọn) · Ctrl + S - Ghi · Esc - Thoát"
      chan={<ChungTuChan className="kcc-chan" {...kl.footProps}>{kl.banner}{chan}</ChungTuChan>} />
  );
  return (
    <DockScope>
    <div ref={mask} className={`modal-mask${dock.minimized ? ' is-min' : ''}`} data-bz-dialog={dock.minimized ? 'min' : 'app'} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide vf chung-tu" role="dialog" aria-modal="true">
        <div className="modal-head vf-head" ref={(el) => { dock.headRef.current = el; }}>
          <span>{title}{existing ? ` ${existing.docNo}` : ''}{cancelled ? ' (đã huỷ)' : ''}{chip}</span>
          {titleExtra}
          {total !== undefined && <span className="ct-total"><small>{t('ketoan:amount.total')}</small><b>{num(total, 0)}</b></span>}
          {dock.top && <MinimizeButton onClick={dock.minimize} />}
          <button className="btn btn-sm btn-ghost" title={t('ui.close')} onClick={onClose}><X size={16} /></button>
        </div>
        <div className="vf-toolbar">
          {printSlot ?? (onPrint && <button disabled={!existing} title={existing ? undefined : 'Ghi chứng từ trước rồi mới in'} onClick={onPrint}><Printer size={15} /> In</button>)}
          {onExport && <button onClick={onExport}><Download size={15} /> Xuất</button>}
          {extraButtons?.map((b) => <button key={b.key} disabled={b.disabled} title={b.title} onClick={b.onClick}>{b.icon}{b.label}</button>)}
        </div>
        <div className="vf-body" ref={kl.body} {...kl.bodyProps}>
          {/* [2026-11-11 Nguyễn Văn Thủy] bỏ dải cảnh báo kiểm chuẩn của NGÀY chứng từ khỏi form (không nói về phiếu đang lập; mẫu chuẩn không có) — vẫn ghi bằng chứng khi ghi phiếu (đóng góp) */}
          {children}
          {error && <div className="alert alert-bad" style={{ margin: '6px 0 0' }}>{error}<SuaNhanhLoi text={error} /></div>}
          {readOnlyText && !cancelled && <div className="alert alert-warn" style={{ margin: '6px 0 0' }}>{readOnlyText}</div>}
        </div>
        <div className="ct-keys">F9 - Thêm nhanh khách hàng, nhà cung cấp (khi đang ở ô chọn) · Ctrl + S - Ghi · Esc - Hủy</div>
        {chan ? <div {...kl.footProps}>{kl.banner}{chan}</div> : <div className="modal-foot" {...kl.footProps}>
          {kl.banner}
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className={onSaveNew ? 'btn' : 'btn btn-primary'} disabled={readOnly || saving} onClick={onSave} title="Ctrl + S"><Save size={15} /> Ghi</button>
          {onSaveNew && <button className="btn btn-primary" disabled={readOnly || saving} title={readOnly ? (readOnlyText ?? 'Chứng từ chỉ xem, không sửa được') : undefined} onClick={onSaveNew}><Save size={15} /> Ghi và thêm</button>}
        </div>}
      </div>
    </div>
    </DockScope>
  );
}

/** Nhãn của ô đầu phiếu ở cột c (1..3), hàng r. */
export function L({ c, r, req, children }: { c: number; r: number; req?: boolean; children: ReactNode }) {
  return <label className={req ? 'req' : undefined} style={{ gridColumn: c * 2 - 1, gridRow: r }}>{children}</label>;
}
/** Ô đầu phiếu ở cột c, hàng r; pair: chia đôi; wide: kéo tới hết cột 3. */
export function C({ c, r, pair, wide, children }: { c: number; r: number; pair?: boolean; wide?: boolean; children: ReactNode }) {
  return <div className={pair ? 'vf-pair' : 'vf-cell'} style={{ gridColumn: wide ? `${c * 2} / 7` : c * 2, gridRow: r }}>{children}</div>;
}

/**
 * Luồng Ghi / Xóa chung của form phiếu.
 *   check   : kiểm tra trước khi ghi, trả lời báo (null = hợp lệ)
 *   submit  : gửi phiếu (tạo hoặc sửa), trả số phiếu
 *   confirm : câu hỏi xác nhận trước khi ghi (bỏ trống = không hỏi)
 *   invalidate: các khoá dữ liệu cần làm mới sau khi ghi / xóa (danh sách…)
 * Lỗi máy chủ có details.duplicate (trùng chứng từ): hỏi "vẫn ghi?" rồi gửi lại với force = true.
 */
export function useVoucherSave<T extends { docNo: string; status?: string }>({ existing, check, submit, confirm, invalidate, onSaved, onClose, docDate, docType }: {
  existing?: SavedVoucher;
  check: () => string | null;
  submit: (force: boolean) => Promise<T>;
  confirm?: string;
  invalidate: QueryKey[];
  /** status: trạng thái sau khi ghi ('posted' đã ghi sổ, 'pending' chờ duyệt ở ACC14). */
  onSaved: (docNo: string, docDate: string, addNew: boolean, status?: string) => void;
  onClose: () => void;
  docDate: string;
  /** Loại chứng từ — ghi vào bằng chứng khi lưu lúc còn cảnh báo kiểm chuẩn. */
  docType?: string;
}) {
  const qc = useQueryClient();
  const gate = useDocumentGate(docDate);
  const [problem, setProblem] = useState<string | null>(null);
  // Làm mới cả các ô số tổng đầu trang (tồn quỹ, số dư tiền gửi…) — kpi.
  const refresh = () => { for (const k of [...invalidate, ['document'], ['kpi']]) void qc.invalidateQueries({ queryKey: k }); };
  const save = useMutation({ mutationFn: ({ force }: { addNew: boolean; force: boolean }) => submit(force) });
  const remove = useMutation({ mutationFn: (reason: string) => api.post('/api/v1/documents/cancel', { docKey: existing!.docKey, reason }) });
  const run = (addNew: boolean, force = false) => {
    save.mutate({ addNew, force }, {
      onSuccess: (r) => { refresh(); gate.acknowledge({ docType: docType ?? 'voucher', docDate, docNo: r.docNo, docKey: existing?.docKey }); onSaved(r.docNo, docDate, addNew, r.status); },
      onError: (e) => {
        const dup = (e as { details?: { duplicate?: boolean } }).details?.duplicate;
        if (dup && window.confirm(`${errorText(e)}\n\nVẫn ghi phiếu này?`)) { save.reset(); run(addNew, true); }
      },
    });
  };
  const doSave = (addNew: boolean) => {
    const msg = check();
    setProblem(msg);
    if (msg) return;
    if (confirm && !window.confirm(confirm)) return;
    run(addNew);
  };
  const doDelete = () => {
    if (!existing) return setProblem('Bạn chưa lưu lại phiếu');
    if (!window.confirm(`Bạn có chắc chắn muốn xóa phiếu ${existing.docNo} không?`)) return;
    const reason = window.prompt('Lý do xóa phiếu (bút toán được ghi số âm để đảo):');
    if (reason) remove.mutate(reason, { onSuccess: () => { refresh(); onClose(); } });
  };
  const error = problem ?? (save.error ? errorText(save.error) : remove.error ? errorText(remove.error) : null);
  return { doSave, doDelete, saving: save.isPending || remove.isPending, error, setProblem, advisories: gate.advisories };
}
// [2026-12-11 11:54 PM Johnny Chu - Chu Hoàng Anh] UI-1-THANH-PHAN — R-BLOCK-1: nút bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
