// [2026-11-30 07:30 AM Nguyễn Văn Thủy] gợi ý HIỆN SẴN có icon bóng đèn (thay tooltip / dấu ⓘ nhỏ người dùng không thấy) — dùng chung toàn ERP (đóng góp)
import type { CSSProperties, ReactNode } from 'react';
import { Lightbulb } from 'lucide-react';
import './goi-y.css';

export function GoiY({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div className="goi-y" style={style}><Lightbulb size={16} /><div>{children}</div></div>;
}
