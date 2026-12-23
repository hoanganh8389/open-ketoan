/**
 * Ô tìm chức năng trên thanh trên cùng: gõ mã ("65", "ACC65") hoặc một phần tên ("thuế ra"),
 * dùng phím ↑ ↓ để chọn, Enter để mở. Phím tắt: Ctrl + K.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import type { MenuItem } from '@ketoan/contracts';
// [2026-12-22 02:17 PM Võ Hoàng] S047-50 — lọc chức năng bằng searchMenu của lõi (nav-kit), chữ của ô qua t() (vùng khung); kết quả, thứ tự như cũ (đóng góp)
import { searchMenu, type NavGroup } from '@bizcity/web-shell/nav-kit';
import { useT } from '@bizcity/web-shell/i18n';
import { flattenMenu } from './menu';
import type { MucMenu } from './dichMenu';

// [2026-12-20 01:15 AM Võ Hoàng] PHASE-047 — I18N đợt 3b: tìm theo tên đang hiện và tên tiếng Việt gốc (menu đã dịch giữ labelGoc) (đóng góp)
/**
 * Lọc chức năng theo chữ gõ: chỉ gõ số ⇒ khớp phần số của mã; còn lại khớp mã, tên đang hiện, hoặc tên tiếng Việt gốc
 * khi menu đã dịch (người quen tên tiếng Việt vẫn tìm ra khi đang dùng tiếng Anh). Không phân biệt dấu, tối đa `toiDa` mục.
 * Bộ lọc là `searchMenu` của lõi; tên gốc đi kèm như một mục cùng đường dẫn đứng ngay sau (lõi bỏ trùng theo đường dẫn, giữ thứ tự).
 */
export function timChucNang(items: MenuItem[], text: string, toiDa = 8) {
  const ds = flattenMenu(items);
  const goc = new Map<string, string>();
  for (const m of items) for (const c of (m.children ?? []) as MucMenu[]) if (c.path && c.labelGoc && !goc.has(c.path)) goc.set(c.path, c.labelGoc);
  const nhom: NavGroup = { key: 'tim', label: '', sections: [{ items: ds.flatMap((x) => {
    const muc = { key: x.path, label: x.label, code: x.code, href: x.path };
    const g = goc.get(x.path);
    return g ? [muc, { ...muc, label: g }] : [muc];
  }) }] };
  const theoDuong = new Map(ds.map((x) => [x.path, x]));
  return searchMenu([nhom], text, toiDa).map((h) => theoDuong.get(h.href)!);
}

export function MenuSearch({ items }: { items: MenuItem[] }) {
  const navigate = useNavigate();
  const { t } = useT();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const hits = useMemo(() => timChucNang(items, text), [items, text]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); input.current?.select(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (path: string) => { navigate(path); setText(''); setOpen(false); input.current?.blur(); };

  return (
    <label className="menu-search" title={t('khung:tim.tip')}>
      <Search size={14} />
      <input
        ref={input}
        value={text}
        placeholder={t('khung:tim.goi_y')}
        aria-label={t('khung:tim.nhan')}
        // Trình duyệt hay tự điền (tên đăng nhập đã lưu…) vào ô đầu trang lúc tải → tắt tự điền, và chỉ mở danh sách khi
        // người dùng đang đứng trong ô (chữ do trình duyệt điền lúc chưa bấm vào ô thì bỏ qua).
        type="search" name="tim-chuc-nang" autoComplete="off" autoCorrect="off" spellCheck={false} data-lpignore="true" data-form-type="other"
        onChange={(e) => { if (document.activeElement !== e.currentTarget) { setText(''); return; } setText(e.target.value); setOpen(true); setIndex(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(i + 1, hits.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
          if (e.key === 'Enter' && hits[index]) go(hits[index].path);
          if (e.key === 'Escape') { setText(''); setOpen(false); }
        }}
      />
      {open && text.trim() && document.activeElement === input.current && (
        <div className="menu-search-drop">
          {hits.length === 0 && <div className="none">{t('khung:tim.khong_thay')}</div>}
          {hits.map((h, i) => (
            <button key={h.path} className={i === index ? 'active' : ''} onMouseDown={(e) => { e.preventDefault(); go(h.path); }} onMouseEnter={() => setIndex(i)}>
              <span className="code">{h.code}</span>
              <span>{h.label}</span>
              <span className="group">{h.group}</span>
            </button>
          ))}
        </div>
      )}
    </label>
  );
}
