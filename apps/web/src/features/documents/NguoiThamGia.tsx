// [2026-12-23 02:20 AM Nguyễn Văn Thủy] BL-25 — HT18: người tham gia chứng từ + đang chờ ai (truy trách nhiệm theo chứng từ) (đóng góp)
/**
 * Khối "Người tham gia" trong chi tiết chứng từ HT18 — đọc GET /api/v1/documents/people?docRef=.
 *   Đang chờ: bước kế tiếp + những người có quyền làm bước đó tại chi nhánh của chứng từ (theo HT12).
 *   Bảng vết: lúc · người · việc · ghi chú · nguồn (đầu phiếu / phiên bản / chữ ký / liên kết / nhật ký thao tác).
 */
import { useQuery } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { BangNho } from '@/components/khung';

interface Step { at: string; actor: string; name: string; action: string; label: string; source: 'document' | 'version' | 'signature' | 'link' | 'audit'; note?: string }
interface People { docRef: string; people: Step[]; waiting: { task: string; label: string; permission: string; branch: string; users: { userId: string; name: string; via: string }[] } | null }

export function NguoiThamGia({ docRef }: { docRef: string }) {
  const { t } = useT();
  const q = useQuery({ queryKey: ['document-people', docRef], queryFn: () => api.get<People>('/api/v1/documents/people', { docRef }) });
  const p = q.data;
  return (
    <section>
      <h3 style={{ margin: '0 0 6px', fontSize: 14 }} title={t('ketoan:sct.people_title')}>{t('ketoan:sct.people')}{p ? ` (${p.people.length})` : ''}</h3>
      {p?.waiting ? (
        <div className="text-warn" style={{ marginBottom: 6 }} title={t('ketoan:sct.waiting_title')}>
          {t('ketoan:sct.waiting')}: <b>{p.waiting.label}</b> <span className="muted mono">{p.waiting.permission} · {p.waiting.branch}</span>
          {' — '}{p.waiting.users.length ? p.waiting.users.map((u) => `${u.name} (${u.via})`).join(', ') : t('ketoan:sct.waiting_nobody')}
        </div>
      ) : null}
      {!p ? null : !p.people.length ? <div className="muted">{t('ketoan:sct.people_empty')}</div> : (
        <BangNho rows={p.people} rowKey={(s) => `${s.source}|${s.action}|${s.at}|${s.actor}`} columns={[
          { key: 'at', header: t('ketoan:sct.col_at'), title: t('ketoan:sct.col_at'), render: (s) => dateTime(s.at) },
          { key: 'name', header: t('ketoan:sct.col_who'), title: t('ketoan:sct.col_who') },
          { key: 'label', header: t('ketoan:sct.col_did'), title: t('ketoan:sct.col_did'), render: (s) => <span title={s.action}>{s.label}</span> },
          { key: 'note', header: t('ketoan:sct.col_note'), title: t('ketoan:sct.col_note'), className: 'mono muted', render: (s) => s.note ?? '' },
          { key: 'source', header: t('ketoan:sct.col_source'), title: t('ketoan:sct.col_source'), className: 'muted', render: (s) => t(`ketoan:sct.src_${s.source}`) },
        ]} />
      )}
    </section>
  );
}
